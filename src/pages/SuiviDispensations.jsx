import { useEffect, useMemo, useState } from "react";
import "./EnregistrerDispensation.css";
import BoutonsExport from "../components/BoutonsExport";
import { useLangue, SelecteurLangue } from "../i18n.jsx";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

const LIBELLES_TYPE = {
  PATIENT: "Patient",
  LABORATOIRE: "Laboratoire",
  MATERNITE: "Maternit\u00e9",
  SERVICE: "Autre service",
  AUTRE: "Autre",
};

const LIGNES_PAR_PAGE = 25;

const PROGRAMMES = [
  { cle: "VIH", label: "VIH" },
  { cle: "HEP", label: "H\u00e9patites" },
  { cle: "TB", label: "Tuberculose" },
  { cle: "PALU", label: "Paludisme" },
  { cle: "IO", label: "Infections opportunistes" },
  { cle: "AUTRES", label: "Autres produits" },
];

function programmeDe(categorie) {
  const c = String(categorie || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (c.startsWith("arv") || c.startsWith("tests rapides")) return "VIH";
  if (c.startsWith("hepatites")) return "HEP";
  if (c.startsWith("tb") || c.startsWith("cartouches")) return "TB";
  if (c.startsWith("paludisme")) return "PALU";
  if (c.startsWith("io -") || c.startsWith("io ")) return "IO";
  return "AUTRES";
}

function patientAvecCode(l) {
  return l.typeBeneficiaire === "PATIENT" && /^\d{3,15}$/.test(String(l.beneficiaire || ""));
}

function patientSansCode(l) {
  return l.typeBeneficiaire === "PATIENT" && !patientAvecCode(l);
}

function celluleCsv(v) {
  const s = String(v === null || v === undefined ? "" : v);
  return '"' + s.replace(/"/g, '""') + '"';
}

// Champ de saisie avec suggestions : on tape quelques lettres, la liste se
// reduit aux noms correspondants. Le choix n'est pris en compte que lorsque
// le texte correspond exactement a un nom de la liste.
function ChampRecherche({ libelle, options, onChoix, placeholder, idListe, tr }) {
  const [texte, setTexte] = useState("");
  const [choisi, setChoisi] = useState(false);

  function changer(valeur) {
    setTexte(valeur);
    const t = valeur.trim().toLowerCase();
    const trouve = t ? options.find((o) => o.nom.toLowerCase() === t) : null;
    setChoisi(Boolean(trouve));
    onChoix(trouve ? trouve.id : "");
  }

  return (
    <label className="inventaire-champ-inline">
      {libelle}
      <input
        type="search"
        list={idListe}
        value={texte}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => changer(e.target.value)}
      />
      <datalist id={idListe}>
        {options.map((o) => (
          <option key={o.id} value={o.nom} />
        ))}
      </datalist>
      {texte.trim() !== "" && !choisi && (
        <small>{tr("Choisissez un nom dans la liste propos\u00e9e.")}</small>
      )}
    </label>
  );
}

export default function SuiviDispensations({ onRetour }) {
  const { t: tr, dir } = useLangue();
  const [dateDebut, setDateDebut] = useState("");
  const [dateFin, setDateFin] = useState("");
  const [drsId, setDrsId] = useState("");
  const [moughataaId, setMoughataaId] = useState("");
  const [etablissementId, setEtablissementId] = useState("");
  const [rapport, setRapport] = useState(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [page, setPage] = useState(0);

  const [filtreType, setFiltreType] = useState("");
  const [filtreCode, setFiltreCode] = useState("");
  const [recherche, setRecherche] = useState("");
  const [filtreProgramme, setFiltreProgramme] = useState("");
  const [filtreProduit, setFiltreProduit] = useState("");

  async function charger() {
    setChargement(true);
    setErreur(null);
    try {
      const token = localStorage.getItem("SYGIMS_token");
      const params = new URLSearchParams();
      if (dateDebut) params.set("dateDebut", dateDebut);
      if (dateFin) params.set("dateFin", dateFin);
      if (etablissementId) params.set("etablissementId", etablissementId);
      else if (moughataaId) params.set("moughataaId", moughataaId);
      else if (drsId) params.set("drsId", drsId);
      const res = await fetch(API_URL + "/stocks/dispensation/rapport?" + params.toString(), {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erreur || "Impossible de charger le rapport de dispensation.");
      setRapport(data);
      setPage(0);
    } catch (err) {
      setErreur(tr(err.message || "Connexion instable, r\u00e9essayez."));
    } finally {
      setChargement(false);
    }
  }

  useEffect(() => {
    charger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lignes = rapport ? rapport.lignes : [];
  const regions = rapport && rapport.regions ? rapport.regions : [];
  const toutesMoughataas = rapport && rapport.moughataas ? rapport.moughataas : [];
  const toutesFosa = rapport && rapport.etablissements ? rapport.etablissements : [];

  const moughataasOptions = useMemo(
    () => toutesMoughataas.filter((m) => !drsId || m.drsId === drsId).map((m) => ({ id: m.id, nom: m.nom })),
    [toutesMoughataas, drsId]
  );
  const fosaOptions = useMemo(
    () =>
      toutesFosa
        .filter((f) => (!drsId || f.drsId === drsId) && (!moughataaId || f.moughataaId === moughataaId))
        .map((f) => ({ id: f.id, nom: f.nom })),
    [toutesFosa, drsId, moughataaId]
  );

  const typesPresents = useMemo(
    () => Array.from(new Set(lignes.map((l) => l.typeBeneficiaire).filter(Boolean))),
    [lignes]
  );
  const programmesPresents = useMemo(
    () => PROGRAMMES.filter((g) => lignes.some((l) => programmeDe(l.categorie) === g.cle)),
    [lignes]
  );
  const produitsPresents = useMemo(() => {
    const noms = new Set();
    for (const l of lignes) {
      if (l.produit && (!filtreProgramme || programmeDe(l.categorie) === filtreProgramme)) noms.add(l.produit);
    }
    return Array.from(noms).sort((a, b) => String(a).localeCompare(String(b), "fr"));
  }, [lignes, filtreProgramme]);

  const lignesFiltrees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    const qp = filtreProduit.trim().toLowerCase();
    return lignes.filter((l) => {
      if (filtreType && l.typeBeneficiaire !== filtreType) return false;
      if (filtreCode === "avec" && !patientAvecCode(l)) return false;
      if (filtreCode === "sans" && !patientSansCode(l)) return false;
      if (filtreProgramme && programmeDe(l.categorie) !== filtreProgramme) return false;
      if (qp && !String(l.produit || "").toLowerCase().includes(qp)) return false;
      if (q) {
        const texte = [l.beneficiaire, l.produit, l.enregistrePar, l.etablissement].join(" ").toLowerCase();
        if (!texte.includes(q)) return false;
      }
      return true;
    });
  }, [lignes, filtreType, filtreCode, recherche, filtreProgramme, filtreProduit]);

  const quantiteFiltree = useMemo(() => lignesFiltrees.reduce((s, l) => s + (Number(l.quantite) || 0), 0), [lignesFiltrees]);
  const totalPages = Math.max(1, Math.ceil(lignesFiltrees.length / LIGNES_PAR_PAGE));
  const lignesPage = useMemo(
    () => lignesFiltrees.slice(page * LIGNES_PAR_PAGE, page * LIGNES_PAR_PAGE + LIGNES_PAR_PAGE),
    [lignesFiltrees, page]
  );

  const filtreActif = filtreType || filtreCode || recherche || filtreProgramme || filtreProduit;

  function reinitialiserFiltres() {
    setFiltreType("");
    setFiltreCode("");
    setRecherche("");
    setFiltreProgramme("");
    setFiltreProduit("");
    setPage(0);
  }

  function exporterCsv() {
    const entetes = ["Date", "Formation sanitaire", "Produit", "Quantit\u00e9", "Type", "B\u00e9n\u00e9ficiaire / code", "Enregistr\u00e9 par"];
    const rows = lignesFiltrees.map((l) => [
      new Date(l.date).toLocaleDateString("fr-FR"),
      l.etablissement,
      l.produit,
      l.quantite,
      LIBELLES_TYPE[l.typeBeneficiaire] || l.typeBeneficiaire,
      l.beneficiaire,
      l.enregistrePar,
    ]);
    const texte = [entetes].concat(rows).map((r) => r.map(celluleCsv).join(";")).join("\r\n");
    const blob = new Blob(["\ufeff" + texte], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "suivi-dispensations-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <div dir={dir} className="dispensation-page dispensation-page-large">
      <header className="dispensation-header">
        <button className="dispensation-retour" onClick={onRetour}>{tr("\u2190 Retour")}</button>
        <h1>{tr("Suivi des dispensations")}</h1>
        <SelecteurLangue />
      </header>

      <section className="inventaire-carte">
        <p className="inventaire-sous-titre-carte">
          {tr("Consultez les dispensations des formations sanitaires de votre p\u00e9rim\u00e8tre : choisissez une r\u00e9gion, une moughataa ou une formation sanitaire, puis filtrez par type de b\u00e9n\u00e9ficiaire (patient, laboratoire, maternit\u00e9), par code patient, par programme ou par produit.")}
        </p>

        <div className="inventaire-rapport-controles">
          <label className="inventaire-champ-inline">
            {tr("Du")}
            <input type="date" value={dateDebut} onChange={(e) => setDateDebut(e.target.value)} />
          </label>
          <label className="inventaire-champ-inline">
            {tr("Au")}
            <input type="date" value={dateFin} onChange={(e) => setDateFin(e.target.value)} />
          </label>

          {regions.length > 1 && (
            <label className="inventaire-champ-inline">
              {tr("R\u00e9gion")}
              <select
                value={drsId}
                onChange={(e) => {
                  setDrsId(e.target.value);
                  setMoughataaId("");
                  setEtablissementId("");
                }}
              >
                <option value="">{tr("Toutes")}</option>
                {regions.map((r) => (
                  <option key={r.id} value={r.id}>{r.nom}</option>
                ))}
              </select>
            </label>
          )}

          {toutesMoughataas.length > 1 && (
            <ChampRecherche
              key={"mo-" + drsId}
              libelle={tr("Moughataa")}
              options={moughataasOptions}
              placeholder={tr("Tapez le nom...")}
              idListe="liste-moughataas"
              tr={tr}
              onChoix={(id) => {
                setMoughataaId(id);
                setEtablissementId("");
              }}
            />
          )}

          <ChampRecherche
            key={"fo-" + drsId + "-" + moughataaId}
            libelle={tr("Formation sanitaire")}
            options={fosaOptions}
            placeholder={tr("Tapez le nom...")}
            idListe="liste-fosa"
            tr={tr}
            onChoix={(id) => setEtablissementId(id)}
          />

          <button type="button" className="inventaire-bouton-secondaire" onClick={charger} disabled={chargement}>
            {chargement ? "..." : tr("G\u00e9n\u00e9rer le rapport")}
          </button>
        </div>

        {erreur && <p className="inventaire-erreur" role="alert">{erreur}</p>}
        {rapport && rapport.tronque && (
          <p className="inventaire-erreur" role="alert">
            {tr("Trop de lignes : seules les plus r\u00e9centes sont affich\u00e9es. Restreignez la p\u00e9riode ou choisissez une zone plus petite.")}
          </p>
        )}

        {rapport && lignes.length > 0 && (
          <div className="inventaire-rapport-controles no-print">
            <label className="inventaire-champ-inline">
              {tr("Type")}
              <select value={filtreType} onChange={(e) => { setFiltreType(e.target.value); setPage(0); }}>
                <option value="">{tr("Tous")}</option>
                {typesPresents.map((t) => (
                  <option key={t} value={t}>{tr(LIBELLES_TYPE[t] || t)}</option>
                ))}
              </select>
            </label>
            <label className="inventaire-champ-inline">
              {tr("Code patient")}
              <select value={filtreCode} onChange={(e) => { setFiltreCode(e.target.value); setPage(0); }}>
                <option value="">{tr("Tous")}</option>
                <option value="avec">{tr("Patients avec code")}</option>
                <option value="sans">{tr("Patients sans code")}</option>
              </select>
            </label>
            <label className="inventaire-champ-inline">
              {tr("Programme")}
              <select value={filtreProgramme} onChange={(e) => { setFiltreProgramme(e.target.value); setPage(0); }}>
                <option value="">{tr("Tous")}</option>
                {programmesPresents.map((g) => (
                  <option key={g.cle} value={g.cle}>{g.label}</option>
                ))}
              </select>
            </label>
            <label className="inventaire-champ-inline">
              {tr("Produit")}
              <input
                type="search"
                list="liste-produits"
                value={filtreProduit}
                placeholder={tr("Tapez le nom du produit...")}
                autoComplete="off"
                onChange={(e) => { setFiltreProduit(e.target.value); setPage(0); }}
              />
              <datalist id="liste-produits">
                {produitsPresents.map((nom) => (
                  <option key={nom} value={nom} />
                ))}
              </datalist>
            </label>
            <label className="inventaire-champ-inline">
              {tr("Recherche")}
              <input
                type="search"
                value={recherche}
                placeholder={tr("Code, agent...")}
                onChange={(e) => { setRecherche(e.target.value); setPage(0); }}
              />
            </label>
            {filtreActif && (
              <button type="button" className="inventaire-bouton-secondaire" onClick={reinitialiserFiltres}>
                {tr("R\u00e9initialiser")}
              </button>
            )}
            <span>{lignesFiltrees.length} / {lignes.length} {tr("lignes")} &mdash; {tr("quantit\u00e9 totale")} : {quantiteFiltree}</span>
          </div>
        )}

        {rapport && (
          <>
            <div id="suivi-dispensations" className="zone-imprimable">
              <div className="inventaire-rapport-entete">
                <h3>{tr("Suivi des dispensations")}</h3>
                <p>
                  <strong>{rapport.etablissement}</strong>
                  {" \u2014 "}
                  {rapport.periode.dateDebut || rapport.periode.dateFin
                    ? tr("du") + " " + (rapport.periode.dateDebut || "\u2014") + " " + tr("au") + " " + (rapport.periode.dateFin || "\u2014")
                    : tr("tout l'historique")}
                </p>
                <p className="inventaire-rapport-entete-genere">
                  {tr("G\u00e9n\u00e9r\u00e9 le")} {new Date().toLocaleDateString("fr-FR")}
                </p>
              </div>

              {lignesFiltrees.length === 0 ? (
                <p className="inventaire-vide">{tr("Aucune dispensation pour ces crit\u00e8res.")}</p>
              ) : (
                <div className="inventaire-rapport-detail">
                  <div className="inventaire-table-scroll inventaire-rapport-table-scroll">
                    <table className="inventaire-table inventaire-table-rapport">
                      <thead>
                        <tr>
                          <th>{tr("Date")}</th>
                          <th>{tr("Formation sanitaire")}</th>
                          <th>{tr("Produit")}</th>
                          <th>{tr("Quantit\u00e9")}</th>
                          <th>{tr("Type")}</th>
                          <th>{tr("B\u00e9n\u00e9ficiaire / code")}</th>
                          <th>{tr("Enregistr\u00e9 par")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lignesPage.map((l, index) => (
                          <tr key={l.id} className={index % 2 === 1 ? "inventaire-ligne-alternee" : undefined}>
                            <td>{new Date(l.date).toLocaleDateString("fr-FR")}</td>
                            <td>{l.etablissement}</td>
                            <td>{l.produit}</td>
                            <td>{l.quantite}</td>
                            <td>{tr(LIBELLES_TYPE[l.typeBeneficiaire] || l.typeBeneficiaire)}</td>
                            <td>{l.beneficiaire}</td>
                            <td>{l.enregistrePar}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {totalPages > 1 && (
                    <div className="inventaire-pagination no-print">
                      <button type="button" className="inventaire-bouton-secondaire" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>
                        {tr("\u2190 Pr\u00e9c\u00e9dent")}
                      </button>
                      <span>{tr("Page")} {page + 1} / {totalPages}</span>
                      <button type="button" className="inventaire-bouton-secondaire" onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}>
                        {tr("Suivant \u2192")}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="inventaire-rapport-controles no-print">
              <button type="button" className="inventaire-bouton-secondaire" onClick={exporterCsv} disabled={lignesFiltrees.length === 0}>
                {tr("Exporter en CSV (toutes les lignes filtr\u00e9es)")}
              </button>
            </div>
            <BoutonsExport cibleId="suivi-dispensations" nomFichier="suivi-dispensations" />
          </>
        )}
      </section>
    </div>
  );
}