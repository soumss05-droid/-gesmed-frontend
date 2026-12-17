import { useEffect, useRef, useState } from "react";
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
const TYPES = ["PATIENT", "LABORATOIRE", "MATERNITE", "SERVICE", "AUTRE"];

const LIGNES_PAR_PAGE = 25;
const LIGNES_MAX_EXPORT = 20000;
const LIGNES_MAX_IMPRESSION = 1000;

const PROGRAMMES = [
  { cle: "VIH", label: "VIH" },
  { cle: "HEP", label: "H\u00e9patites" },
  { cle: "TB", label: "Tuberculose" },
  { cle: "PALU", label: "Paludisme" },
  { cle: "IO", label: "Infections opportunistes" },
  { cle: "AUTRES", label: "Autres produits" },
];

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

  // Dates : appliquees avec le bouton "Generer le rapport". La zone (region, moughataa, formation) recharge seule.
  const [dateDebut, setDateDebut] = useState("");
  const [dateFin, setDateFin] = useState("");
  const [drsId, setDrsId] = useState("");
  const [moughataaId, setMoughataaId] = useState("");
  const [etablissementId, setEtablissementId] = useState("");

  // Filtres : appliques automatiquement (les textes apres une courte pause).
  const [filtreType, setFiltreType] = useState("");
  const [filtreCode, setFiltreCode] = useState("");
  const [filtreProgramme, setFiltreProgramme] = useState("");
  const [produitSaisi, setProduitSaisi] = useState("");
  const [produitApplique, setProduitApplique] = useState("");
  const [rechercheSaisie, setRechercheSaisie] = useState("");
  const [rechercheApplique, setRechercheApplique] = useState("");

  const [rapport, setRapport] = useState(null);
  const [chargement, setChargement] = useState(false);
  const [exportEnCours, setExportEnCours] = useState(false);
  const [modeComplet, setModeComplet] = useState(false);
  const [selection, setSelection] = useState({});
  const [erreur, setErreur] = useState(null);
  const compteur = useRef(0);

  function construireParams(pageNum, taille) {
    const params = new URLSearchParams();
    if (dateDebut) params.set("dateDebut", dateDebut);
    if (dateFin) params.set("dateFin", dateFin);
    if (etablissementId) params.set("etablissementId", etablissementId);
    else if (moughataaId) params.set("moughataaId", moughataaId);
    else if (drsId) params.set("drsId", drsId);
    if (filtreType) params.set("type", filtreType);
    if (filtreCode) params.set("code", filtreCode);
    if (filtreProgramme) params.set("programme", filtreProgramme);
    if (produitApplique.trim()) params.set("produit", produitApplique.trim());
    if (rechercheApplique.trim()) params.set("recherche", rechercheApplique.trim());
    params.set("page", String(pageNum));
    params.set("taille", String(taille));
    return params;
  }

  async function appeler(pageNum, taille) {
    const token = localStorage.getItem("SYGIMS_token");
    const res = await fetch(API_URL + "/stocks/dispensation/rapport?" + construireParams(pageNum, taille).toString(), {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.erreur || "Impossible de charger le rapport de dispensation.");
    return data;
  }

  async function charger(pageNum, complet = modeComplet) {
    const numero = ++compteur.current;
    setChargement(true);
    setErreur(null);
    try {
      const data = await appeler(pageNum, complet ? LIGNES_MAX_IMPRESSION : LIGNES_PAR_PAGE);
      if (numero !== compteur.current) return;
      setRapport(data);
    } catch (err) {
      if (numero !== compteur.current) return;
      setErreur(tr(err.message || "Connexion instable, r\u00e9essayez."));
    } finally {
      if (numero === compteur.current) setChargement(false);
    }
  }

  // Courte pause apres la frappe avant d'interroger le serveur.
  useEffect(() => {
    const t = setTimeout(() => setProduitApplique(produitSaisi), 400);
    return () => clearTimeout(t);
  }, [produitSaisi]);
  useEffect(() => {
    const t = setTimeout(() => setRechercheApplique(rechercheSaisie), 400);
    return () => clearTimeout(t);
  }, [rechercheSaisie]);

  // Chargement initial et a chaque changement de filtre (retour a la page 1).
  useEffect(() => {
    charger(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtreType, filtreCode, filtreProgramme, produitApplique, rechercheApplique, drsId, moughataaId, etablissementId]);

  const lignes = rapport ? rapport.lignes : [];
  const pagination = rapport && rapport.pagination ? rapport.pagination : { page: 1, pages: 1, total: 0 };
  const regions = rapport && rapport.regions ? rapport.regions : [];
  const toutesMoughataas = rapport && rapport.moughataas ? rapport.moughataas : [];
  const toutesFosa = rapport && rapport.etablissements ? rapport.etablissements : [];
  const nomsProduits = rapport && rapport.produits ? rapport.produits : [];

  const moughataasOptions = toutesMoughataas
    .filter((m) => !drsId || m.drsId === drsId)
    .map((m) => ({ id: m.id, nom: m.nom }));
  const fosaOptions = toutesFosa
    .filter((f) => (!drsId || f.drsId === drsId) && (!moughataaId || f.moughataaId === moughataaId))
    .map((f) => ({ id: f.id, nom: f.nom }));

  const filtreActif = filtreType || filtreCode || filtreProgramme || produitSaisi || rechercheSaisie;

  function reinitialiserFiltres() {
    setFiltreType("");
    setFiltreCode("");
    setFiltreProgramme("");
    setProduitSaisi("");
    setProduitApplique("");
    setRechercheSaisie("");
    setRechercheApplique("");
  }

  const nbSelectionnees = lignes.filter((l) => selection[l.id]).length;
  const selectionActive = nbSelectionnees > 0;

  function basculerLigne(id) {
    setSelection((s) => {
      const n = { ...s };
      if (n[id]) delete n[id];
      else n[id] = true;
      return n;
    });
  }

  function basculerTout(coche) {
    setSelection((s) => {
      const n = { ...s };
      for (const l of lignes) {
        if (coche) n[l.id] = true;
        else delete n[l.id];
      }
      return n;
    });
  }

  async function exporterCsv() {
    setExportEnCours(true);
    setErreur(null);
    try {
      const data = await appeler(1, LIGNES_MAX_EXPORT);
      const entetes = ["Date", "Formation sanitaire", "Produit", "Quantit\u00e9", "Type", "B\u00e9n\u00e9ficiaire / code", "Enregistr\u00e9 par"];
      const rows = data.lignes.map((l) => [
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
      if (data.pagination && data.pagination.total > LIGNES_MAX_EXPORT) {
        setErreur(tr("Export limit\u00e9 aux 20 000 lignes les plus r\u00e9centes : restreignez la p\u00e9riode ou la zone."));
      }
    } catch (err) {
      setErreur(tr(err.message || "Connexion instable, r\u00e9essayez."));
    } finally {
      setExportEnCours(false);
    }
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

          <button type="button" className="inventaire-bouton-secondaire" onClick={() => charger(1)} disabled={chargement}>
            {chargement ? "..." : tr("G\u00e9n\u00e9rer le rapport")}
          </button>
        </div>

        {erreur && <p className="inventaire-erreur" role="alert">{erreur}</p>}

        {rapport && (
          <div className="inventaire-rapport-controles no-print">
            <label className="inventaire-champ-inline">
              {tr("Type")}
              <select value={filtreType} onChange={(e) => setFiltreType(e.target.value)}>
                <option value="">{tr("Tous")}</option>
                {TYPES.map((t) => (
                  <option key={t} value={t}>{tr(LIBELLES_TYPE[t] || t)}</option>
                ))}
              </select>
            </label>
            <label className="inventaire-champ-inline">
              {tr("Code patient")}
              <select value={filtreCode} onChange={(e) => setFiltreCode(e.target.value)}>
                <option value="">{tr("Tous")}</option>
                <option value="avec">{tr("Patients avec code")}</option>
                <option value="sans">{tr("Patients sans code")}</option>
              </select>
            </label>
            <label className="inventaire-champ-inline">
              {tr("Programme")}
              <select value={filtreProgramme} onChange={(e) => setFiltreProgramme(e.target.value)}>
                <option value="">{tr("Tous")}</option>
                {PROGRAMMES.map((g) => (
                  <option key={g.cle} value={g.cle}>{g.label}</option>
                ))}
              </select>
            </label>
            <label className="inventaire-champ-inline">
              {tr("Produit")}
              <input
                type="search"
                list="liste-produits"
                value={produitSaisi}
                placeholder={tr("Tapez le nom du produit...")}
                autoComplete="off"
                onChange={(e) => setProduitSaisi(e.target.value)}
              />
              <datalist id="liste-produits">
                {nomsProduits.map((nom) => (
                  <option key={nom} value={nom} />
                ))}
              </datalist>
            </label>
            <label className="inventaire-champ-inline">
              {tr("Recherche")}
              <input
                type="search"
                value={rechercheSaisie}
                placeholder={tr("Code, agent...")}
                onChange={(e) => setRechercheSaisie(e.target.value)}
              />
            </label>
            {filtreActif && (
              <button type="button" className="inventaire-bouton-secondaire" onClick={reinitialiserFiltres}>
                {tr("R\u00e9initialiser")}
              </button>
            )}
            <span>
              {pagination.total} {tr("lignes")} &mdash; {tr("quantit\u00e9 totale")} : {rapport.totalQuantite}
            </span>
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

              {pagination.total === 0 ? (
                <p className="inventaire-vide">{tr("Aucune dispensation pour ces crit\u00e8res.")}</p>
              ) : (
                <div className="inventaire-rapport-detail">
                  <div className="inventaire-table-scroll inventaire-rapport-table-scroll">
                    <table className="inventaire-table inventaire-table-rapport">
                      <thead>
                        <tr>
                          <th className="no-print">
                            <input
                              type="checkbox"
                              aria-label={tr("Tout s\u00e9lectionner")}
                              checked={lignes.length > 0 && lignes.every((l) => selection[l.id])}
                              onChange={(e) => basculerTout(e.target.checked)}
                            />
                          </th>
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
                        {lignes.map((l, index) => (
                          <tr
                            key={l.id}
                            className={[index % 2 === 1 ? "inventaire-ligne-alternee" : "", selectionActive && !selection[l.id] ? "no-print" : ""].join(" ").trim() || undefined}
                          >
                            <td className="no-print">
                              <input
                                type="checkbox"
                                checked={Boolean(selection[l.id])}
                                onChange={() => basculerLigne(l.id)}
                                aria-label={tr("S\u00e9lectionner la ligne")}
                              />
                            </td>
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

                  {!modeComplet && pagination.pages > 1 && (
                    <div className="inventaire-pagination no-print">
                      <button
                        type="button"
                        className="inventaire-bouton-secondaire"
                        onClick={() => charger(pagination.page - 1)}
                        disabled={chargement || pagination.page <= 1}
                      >
                        {tr("\u2190 Pr\u00e9c\u00e9dent")}
                      </button>
                      <span>{tr("Page")} {pagination.page} / {pagination.pages}</span>
                      <button
                        type="button"
                        className="inventaire-bouton-secondaire"
                        onClick={() => charger(pagination.page + 1)}
                        disabled={chargement || pagination.page >= pagination.pages}
                      >
                        {tr("Suivant \u2192")}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="inventaire-rapport-controles no-print">
              <button
                type="button"
                className="inventaire-bouton-secondaire"
                onClick={exporterCsv}
                disabled={exportEnCours || pagination.total === 0}
              >
                {exportEnCours ? "..." : tr("Exporter en CSV (toutes les lignes filtr\u00e9es)")}
              </button>
            </div>
            <div className="inventaire-rapport-controles no-print">
              {!modeComplet ? (
                <button
                  type="button"
                  className="inventaire-bouton-secondaire"
                  onClick={() => { setModeComplet(true); charger(1, true); }}
                  disabled={chargement || pagination.total === 0}
                >
                  {tr("Afficher toutes les lignes")}
                </button>
              ) : (
                <button
                  type="button"
                  className="inventaire-bouton-secondaire"
                  onClick={() => { setModeComplet(false); charger(1, false); }}
                  disabled={chargement}
                >
                  {tr("Revenir \u00e0 l'affichage par pages")}
                </button>
              )}
              {selectionActive && (
                <>
                  <span>{nbSelectionnees} {tr("ligne(s) s\u00e9lectionn\u00e9e(s) : seules ces lignes seront imprim\u00e9es ou export\u00e9es.")}</span>
                  <button type="button" className="inventaire-bouton-secondaire" onClick={() => setSelection({})}>
                    {tr("Tout d\u00e9s\u00e9lectionner")}
                  </button>
                </>
              )}
              {modeComplet && pagination.total > LIGNES_MAX_IMPRESSION && (
                <span>{tr("Seules les 1000 premi\u00e8res lignes sont affich\u00e9es : affinez les filtres ou utilisez l'export CSV.")}</span>
              )}
            </div>
            <BoutonsExport cibleId="suivi-dispensations" nomFichier="suivi-dispensations" />
          </>
        )}
      </section>
    </div>
  );
}