import { useMemo, useState } from "react";
import { genererRapportPdf, genererRapportExcel } from "./rapportStock";
import "./AdminStocks.css";

const JOUR_MS = 24 * 60 * 60 * 1000;
const SEUIL_PROCHE = 90;
const VIDE = [];

function debutDuJour() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function formaterDate(valeur) {
  if (!valeur) return "—";
  const d = new Date(valeur);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formaterNombre(n) {
  return Number(n || 0).toLocaleString("fr-FR");
}

function joursRestants(valeur, aujourdhui) {
  const d = new Date(valeur);
  if (Number.isNaN(d.getTime())) return null;
  return Math.floor((d.getTime() - aujourdhui.getTime()) / JOUR_MS);
}

function statutDuLot(jours) {
  if (jours === null) return "inconnu";
  if (jours < 0) return "perime";
  if (jours <= SEUIL_PROCHE) return "proche";
  return "ok";
}

function Badge({ jours, statut }) {
  if (statut === "perime") {
    return <span className="as-badge as-badge-perime">Périmé depuis {Math.abs(jours)} j</span>;
  }
  if (statut === "proche") {
    return (
      <span className="as-badge as-badge-proche">
        {jours === 0 ? "Expire aujourd'hui" : `Dans ${jours} j`}
      </span>
    );
  }
  if (statut === "ok") {
    return <span className="as-badge as-badge-ok">Valide</span>;
  }
  return <span className="as-badge">—</span>;
}

function Carte({ titre, valeur, detail, ton }) {
  return (
    <div className={"as-carte" + (ton ? " as-carte-" + ton : "")}>
      <div className="as-carte-titre">{titre}</div>
      <div className="as-carte-valeur">{valeur}</div>
      {detail ? <div className="as-carte-detail">{detail}</div> : null}
    </div>
  );
}

function EnteteTri({ cle, libelle, tri, onTri, numerique }) {
  const actif = tri.cle === cle;
  return (
    <th
      className={"as-th-tri" + (numerique ? " as-num" : "")}
      onClick={() => onTri(cle)}
      aria-sort={actif ? (tri.sens === "asc" ? "ascending" : "descending") : "none"}
    >
      {libelle}
      <span className="no-print as-fleche">{actif ? (tri.sens === "asc" ? " ▲" : " ▼") : ""}</span>
    </th>
  );
}

export default function AdminStocks({
  lots = VIDE,
  produits = VIDE,
  drsListe = VIDE,
  moughataas = VIDE,
  etablissements = VIDE,
  libelleNiveau = {},
  reconcilierStocksLots,
  reconciliationEnCours,
  reconciliationResultat,
}) {
  const [sousOnglet, setSousOnglet] = useState("apercu");
  const [fProduit, setFProduit] = useState("");
  const [fNiveau, setFNiveau] = useState("");
  const [fDrs, setFDrs] = useState("");
  const [fMoughataa, setFMoughataa] = useState("");
  const [fFosa, setFFosa] = useState("");
  const [fDateDebut, setFDateDebut] = useState("");
  const [fDateFin, setFDateFin] = useState("");
  const [tri, setTri] = useState({ cle: "peremption", sens: "asc" });

  const aujourdhui = useMemo(() => debutDuJour(), []);
  const nomNiveau = (type) => libelleNiveau[type] || type || "—";
  const drsDuLot = (l) => l.etablissement?.drs?.nom || l.etablissement?.moughataa?.drs?.nom || "";

  const lotsPerimetre = useMemo(() => {
    return lots
      .filter((l) => !fProduit || l.produitId === fProduit)
      .filter((l) => !fNiveau || l.etablissement?.type === fNiveau)
      .filter((l) => !fDrs || (l.etablissement?.drs?.nom || l.etablissement?.moughataa?.drs?.nom || "") === fDrs)
      .filter((l) => !fMoughataa || l.etablissement?.moughataa?.nom === fMoughataa)
      .filter((l) => !fFosa || l.etablissement?.id === fFosa)
      .map((l) => {
        const jours = joursRestants(l.datePeremption, aujourdhui);
        return { ...l, jours, statut: statutDuLot(jours) };
      });
  }, [lots, fProduit, fNiveau, fDrs, fMoughataa, fFosa, aujourdhui]);

  const lotsDetail = useMemo(() => {
    const debut = fDateDebut ? new Date(fDateDebut) : null;
    const fin = fDateFin ? new Date(fDateFin + "T23:59:59") : null;
    const filtres = lotsPerimetre.filter((l) => {
      const d = new Date(l.datePeremption);
      return (!debut || d >= debut) && (!fin || d <= fin);
    });
    const valeursTri = {
      produit: (l) => l.produit?.nom || "",
      etablissement: (l) => l.etablissement?.nom || "",
      niveau: (l) => libelleNiveau[l.etablissement?.type] || l.etablissement?.type || "",
      numeroLot: (l) => String(l.numeroLot || ""),
      peremption: (l) => new Date(l.datePeremption).getTime(),
      quantite: (l) => Number(l.quantite) || 0,
    };
    const lire = valeursTri[tri.cle] || valeursTri.peremption;
    const sens = tri.sens === "asc" ? 1 : -1;
    return [...filtres].sort((a, b) => {
      const va = lire(a);
      const vb = lire(b);
      if (typeof va === "string") return sens * va.localeCompare(vb, "fr");
      return sens * (va - vb);
    });
  }, [lotsPerimetre, fDateDebut, fDateFin, tri, libelleNiveau]);

  const alertes = useMemo(
    () =>
      lotsPerimetre
        .filter((l) => l.statut === "perime" || l.statut === "proche")
        .sort((a, b) => a.jours - b.jours),
    [lotsPerimetre]
  );

  const indicateurs = useMemo(() => {
    const produitsSet = new Set();
    const structuresSet = new Set();
    let quantite = 0;
    let perimes = 0;
    let proches = 0;
    lotsPerimetre.forEach((l) => {
      produitsSet.add(l.produitId);
      structuresSet.add(l.etablissement?.id);
      quantite += Number(l.quantite) || 0;
      if (l.statut === "perime") perimes += 1;
      if (l.statut === "proche") proches += 1;
    });
    return {
      produits: produitsSet.size,
      structures: structuresSet.size,
      lots: lotsPerimetre.length,
      quantite,
      perimes,
      proches,
    };
  }, [lotsPerimetre]);

  const parNiveau = useMemo(() => {
    const m = new Map();
    lotsPerimetre.forEach((l) => {
      const type = l.etablissement?.type || "AUTRE";
      if (!m.has(type)) m.set(type, { type, lots: 0, structures: new Set(), produits: new Set(), quantite: 0 });
      const g = m.get(type);
      g.lots += 1;
      g.structures.add(l.etablissement?.id);
      g.produits.add(l.produitId);
      g.quantite += Number(l.quantite) || 0;
    });
    return [...m.values()]
      .map((g) => ({ ...g, structures: g.structures.size, produits: g.produits.size }))
      .sort((a, b) => b.quantite - a.quantite);
  }, [lotsPerimetre]);

  const parProduit = useMemo(() => {
    const m = new Map();
    lotsPerimetre.forEach((l) => {
      const id = l.produitId;
      if (!m.has(id)) {
        m.set(id, { id, nom: l.produit?.nom || "—", lots: 0, structures: new Set(), quantite: 0, prochaine: null });
      }
      const g = m.get(id);
      g.lots += 1;
      g.structures.add(l.etablissement?.id);
      g.quantite += Number(l.quantite) || 0;
      const t = new Date(l.datePeremption).getTime();
      if (!Number.isNaN(t) && (g.prochaine === null || t < g.prochaine)) g.prochaine = t;
    });
    return [...m.values()]
      .map((g) => ({ ...g, structures: g.structures.size }))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  }, [lotsPerimetre]);

  const niveauxDisponibles = useMemo(() => {
    const types = new Set();
    lots.forEach((l) => {
      if (l.etablissement?.type) types.add(l.etablissement.type);
    });
    return [...types];
  }, [lots]);

  function changerTri(cle) {
    setTri((t) => (t.cle === cle ? { cle, sens: t.sens === "asc" ? "desc" : "asc" } : { cle, sens: "asc" }));
  }

  function reinitialiserFiltres() {
    setFProduit("");
    setFNiveau("");
    setFDrs("");
    setFMoughataa("");
    setFFosa("");
    setFDateDebut("");
    setFDateFin("");
  }

  const filtresActifs = Boolean(fProduit || fNiveau || fDrs || fMoughataa || fFosa || fDateDebut || fDateFin);
  const produitNom = produits.find((p) => p.id === fProduit)?.nom;
  const fosaNom = etablissements.find((x) => x.id === fFosa)?.nom;
  const perimetre =
    [produitNom, fNiveau ? nomNiveau(fNiveau) : "", fDrs, fMoughataa, fosaNom].filter(Boolean).join(" · ") ||
    "Tout le réseau";
  const dateDuJour = new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const dateIso = new Date().toISOString().slice(0, 10);

  const barreFiltres = (
    <div className="as-filtres no-print">
      <div className="as-champ as-champ-large">
        <label>Produit</label>
        <select value={fProduit} onChange={(e) => setFProduit(e.target.value)}>
          <option value="">Tous les produits</option>
          {produits.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nom}
            </option>
          ))}
        </select>
      </div>
      <div className="as-champ">
        <label>Niveau</label>
        <select value={fNiveau} onChange={(e) => setFNiveau(e.target.value)}>
          <option value="">Tous les niveaux</option>
          {niveauxDisponibles.map((t) => (
            <option key={t} value={t}>
              {nomNiveau(t)}
            </option>
          ))}
        </select>
      </div>
      <div className="as-champ">
        <label>Wilaya</label>
        <select
          value={fDrs}
          onChange={(e) => {
            setFDrs(e.target.value);
            setFMoughataa("");
            setFFosa("");
          }}
        >
          <option value="">Toutes les wilayas</option>
          {drsListe.map((d) => (
            <option key={d.id} value={d.nom}>
              {d.nom}
            </option>
          ))}
        </select>
      </div>
      <div className="as-champ">
        <label>Moughataa</label>
        <select
          value={fMoughataa}
          onChange={(e) => {
            setFMoughataa(e.target.value);
            setFFosa("");
          }}
        >
          <option value="">Toutes les moughataas</option>
          {moughataas
            .filter((m) => !fDrs || m.drs?.nom === fDrs)
            .map((m) => (
              <option key={m.id} value={m.nom}>
                {m.nom}
              </option>
            ))}
        </select>
      </div>
      <div className="as-champ">
        <label>GAS / Formation sanitaire</label>
        <select value={fFosa} onChange={(e) => setFFosa(e.target.value)} disabled={!fMoughataa}>
          <option value="">{fMoughataa ? "Toutes les structures" : "Choisir d'abord une moughataa"}</option>
          {etablissements
            .filter(
              (x) =>
                (x.type === "FORMATION_SANITAIRE" || x.type === "GAS_MOUGHATAA") && x.moughataa?.nom === fMoughataa
            )
            .sort(
              (a, b) =>
                (a.type === "GAS_MOUGHATAA" ? 0 : 1) - (b.type === "GAS_MOUGHATAA" ? 0 : 1) ||
                String(a.nom).localeCompare(String(b.nom))
            )
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.type === "GAS_MOUGHATAA" ? x.nom + " (GAS)" : x.nom}
              </option>
            ))}
        </select>
      </div>
      {sousOnglet === "lots" && (
        <>
          <div className="as-champ">
            <label>Péremption du</label>
            <input type="date" value={fDateDebut} onChange={(e) => setFDateDebut(e.target.value)} />
          </div>
          <div className="as-champ">
            <label>Péremption au</label>
            <input type="date" value={fDateFin} onChange={(e) => setFDateFin(e.target.value)} />
          </div>
        </>
      )}
      <div className="as-champ as-champ-action">
        <button type="button" className="as-bouton-discret" onClick={reinitialiserFiltres} disabled={!filtresActifs}>
          Réinitialiser les filtres
        </button>
      </div>
    </div>
  );

  function entetePerimetre(titre) {
    return (
      <>
        <h3 className="as-titre-zone">{titre}</h3>
        <p className="as-sous-titre">
          Édité le {dateDuJour} — Périmètre : {perimetre}
        </p>
      </>
    );
  }

  const totalDetail = lotsDetail.reduce((s, l) => s + (Number(l.quantite) || 0), 0);
  const [exportEnCours, setExportEnCours] = useState(false);

  function construireRapport() {
    const base = { perimetre, dateEdition: dateDuJour, nomFichier: "stock-" + sousOnglet + "-" + dateIso };

    const texteDelai = (l) => {
      if (l.statut === "perime") return "P\u00e9rim\u00e9 depuis " + Math.abs(l.jours) + " j";
      if (l.statut === "proche") return l.jours === 0 ? "Expire aujourd'hui" : "Dans " + l.jours + " j";
      if (l.statut === "ok") return "Valide";
      return "-";
    };
    const celluleDelai = (l) => ({ texte: texteDelai(l), statut: l.statut === "inconnu" ? null : l.statut });
    const cellulePeremption = (valeur) => {
      const d = new Date(valeur);
      return Number.isNaN(d.getTime()) ? "-" : { texte: formaterDate(valeur), brut: d };
    };

    const colonnesLot = [
      { libelle: "Produit", cle: "produit", poids: 4 },
      { libelle: "\u00c9tablissement", cle: "etablissement", poids: 2.8 },
      { libelle: "Niveau", cle: "niveau", poids: 2 },
      { libelle: "N\u00b0 de lot", cle: "numeroLot", poids: 2.2 },
      { libelle: "P\u00e9remption", cle: "peremption", poids: 2 },
      { libelle: "D\u00e9lai", cle: "delai", poids: 2.6 },
      { libelle: "Quantit\u00e9", cle: "quantite", poids: 1.4, align: "right" },
    ];
    const ligneLot = (l) => ({
      produit: l.produit?.nom || "-",
      etablissement: l.etablissement?.nom || "-",
      niveau: nomNiveau(l.etablissement?.type),
      numeroLot: l.numeroLot,
      peremption: cellulePeremption(l.datePeremption),
      delai: celluleDelai(l),
      quantite: Number(l.quantite) || 0,
    });

    if (sousOnglet === "lots") {
      return {
        ...base,
        titre: "Stock du r\u00e9seau - d\u00e9tail par lot",
        sections: [
          {
            titre: "D\u00e9tail par lot",
            colonnes: colonnesLot,
            lignes: lotsDetail.map(ligneLot),
            pied: { produit: "Total", quantite: totalDetail },
          },
        ],
      };
    }

    if (sousOnglet === "alertes") {
      return {
        ...base,
        titre: "Stock du r\u00e9seau - alertes de p\u00e9remption",
        sections: [
          {
            titre: "Lots p\u00e9rim\u00e9s ou proches de la p\u00e9remption",
            colonnes: colonnesLot,
            lignes: alertes.map(ligneLot),
          },
        ],
      };
    }

    const indicateursRapport = [
      { libelle: "Produits en stock", valeur: formaterNombre(indicateurs.produits), brut: indicateurs.produits },
      { libelle: "Structures avec stock", valeur: formaterNombre(indicateurs.structures), brut: indicateurs.structures },
      { libelle: "Lots", valeur: formaterNombre(indicateurs.lots), brut: indicateurs.lots },
      { libelle: "Quantit\u00e9 totale", valeur: formaterNombre(indicateurs.quantite), brut: indicateurs.quantite },
      {
        libelle: "Lots p\u00e9rim\u00e9s",
        valeur: formaterNombre(indicateurs.perimes),
        brut: indicateurs.perimes,
        ton: indicateurs.perimes > 0 ? "danger" : "",
      },
      {
        libelle: "Lots \u00e0 moins de " + SEUIL_PROCHE + " jours",
        valeur: formaterNombre(indicateurs.proches),
        brut: indicateurs.proches,
        ton: indicateurs.proches > 0 ? "alerte" : "",
      },
    ];
    return {
      ...base,
      titre: "Stock du r\u00e9seau - vue d'ensemble",
      indicateurs: indicateursRapport,
      sections: [
        {
          titre: "Stock par niveau",
          colonnes: [
            { libelle: "Niveau", cle: "niveau", poids: 3 },
            { libelle: "Structures", cle: "structures", poids: 1.4, align: "right" },
            { libelle: "Produits", cle: "produits", poids: 1.4, align: "right" },
            { libelle: "Lots", cle: "lots", poids: 1, align: "right" },
            { libelle: "Quantit\u00e9", cle: "quantite", poids: 1.4, align: "right" },
          ],
          lignes: parNiveau.map((g) => ({
            niveau: nomNiveau(g.type),
            structures: g.structures,
            produits: g.produits,
            lots: g.lots,
            quantite: g.quantite,
          })),
        },
        {
          titre: "Stock par produit",
          colonnes: [
            { libelle: "Produit", cle: "produit", poids: 5 },
            { libelle: "Structures", cle: "structures", poids: 1.4, align: "right" },
            { libelle: "Lots", cle: "lots", poids: 1, align: "right" },
            { libelle: "Quantit\u00e9", cle: "quantite", poids: 1.4, align: "right" },
            { libelle: "Premi\u00e8re p\u00e9remption", cle: "premiere", poids: 2.2 },
          ],
          lignes: parProduit.map((g) => ({
            produit: g.nom,
            structures: g.structures,
            lots: g.lots,
            quantite: g.quantite,
            premiere: g.prochaine === null ? "-" : { texte: formaterDate(g.prochaine), brut: new Date(g.prochaine) },
          })),
        },
      ],
    };
  }

  async function exporterPdf() {
    setExportEnCours(true);
    try {
      await genererRapportPdf(construireRapport());
    } catch (e) {
      window.alert("Impossible de g\u00e9n\u00e9rer le PDF : " + (e && e.message ? e.message : e));
    } finally {
      setExportEnCours(false);
    }
  }

  function exporterExcel() {
    try {
      genererRapportExcel(construireRapport());
    } catch (e) {
      window.alert("Impossible de g\u00e9n\u00e9rer le fichier Excel : " + (e && e.message ? e.message : e));
    }
  }

  return (
    <div className="as-racine">
      <div className="as-sousonglets no-print" role="tablist">
        {[
          ["apercu", "Vue d'ensemble"],
          ["lots", "Détail par lot"],
          ["alertes", "Alertes" + (indicateurs.perimes + indicateurs.proches > 0 ? " (" + (indicateurs.perimes + indicateurs.proches) + ")" : "")],
          ["outils", "Outils"],
        ].map(([cle, libelle]) => (
          <button
            key={cle}
            type="button"
            role="tab"
            aria-selected={sousOnglet === cle}
            className="as-sousonglet"
            onClick={() => setSousOnglet(cle)}
          >
            {libelle}
          </button>
        ))}
      </div>

      {sousOnglet !== "outils" && barreFiltres}

      {sousOnglet !== "outils" && (
        <div className="as-barre-export">
          <span className="as-compteur no-print">
            {sousOnglet === "lots"
              ? `${lotsDetail.length} lot(s) affiché(s)`
              : sousOnglet === "alertes"
              ? `${alertes.length} lot(s) en alerte`
              : `${indicateurs.lots} lot(s) dans le périmètre`}
            {filtresActifs ? " — filtres actifs" : " — tout le réseau"}
          </span>
          <div className="as-exports no-print">
            <button type="button" className="as-bouton-export" onClick={exporterPdf} disabled={exportEnCours}>
              {exportEnCours ? "G\u00e9n\u00e9ration..." : "Rapport PDF"}
            </button>
            <button type="button" className="as-bouton-export" onClick={exporterExcel}>
              Excel (.xlsx)
            </button>
          </div>
        </div>
      )}

      {sousOnglet === "apercu" && (
        <div id="export-stock-admin" className="as-zone">
          {entetePerimetre("Stock du réseau — vue d'ensemble")}
          <div className="as-cartes">
            <Carte titre="Produits en stock" valeur={formaterNombre(indicateurs.produits)} />
            <Carte titre="Structures avec stock" valeur={formaterNombre(indicateurs.structures)} />
            <Carte titre="Lots" valeur={formaterNombre(indicateurs.lots)} />
            <Carte titre="Quantité totale" valeur={formaterNombre(indicateurs.quantite)} detail="unités, tous produits confondus" />
            <Carte
              titre="Lots périmés"
              valeur={formaterNombre(indicateurs.perimes)}
              ton={indicateurs.perimes > 0 ? "danger" : ""}
            />
            <Carte
              titre={"Lots à moins de " + SEUIL_PROCHE + " jours"}
              valeur={formaterNombre(indicateurs.proches)}
              ton={indicateurs.proches > 0 ? "alerte" : ""}
            />
          </div>

          <h4 className="as-titre-tableau">Stock par niveau</h4>
          {parNiveau.length === 0 ? (
            <p className="as-vide">Aucun stock dans ce périmètre.</p>
          ) : (
            <div className="as-defilement">
              <table className="as-table">
                <thead>
                  <tr>
                    <th>Niveau</th>
                    <th className="as-num">Structures</th>
                    <th className="as-num">Produits</th>
                    <th className="as-num">Lots</th>
                    <th className="as-num">Quantité</th>
                  </tr>
                </thead>
                <tbody>
                  {parNiveau.map((g) => (
                    <tr key={g.type}>
                      <td>{nomNiveau(g.type)}</td>
                      <td className="as-num">{g.structures}</td>
                      <td className="as-num">{g.produits}</td>
                      <td className="as-num">{g.lots}</td>
                      <td className="as-num">{g.quantite}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h4 className="as-titre-tableau">Stock par produit</h4>
          {parProduit.length === 0 ? (
            <p className="as-vide">Aucun stock dans ce périmètre.</p>
          ) : (
            <div className="as-defilement">
              <table className="as-table">
                <thead>
                  <tr>
                    <th>Produit</th>
                    <th className="as-num">Structures</th>
                    <th className="as-num">Lots</th>
                    <th className="as-num">Quantité</th>
                    <th>Première péremption</th>
                  </tr>
                </thead>
                <tbody>
                  {parProduit.map((g) => (
                    <tr key={g.id}>
                      <td>{g.nom}</td>
                      <td className="as-num">{g.structures}</td>
                      <td className="as-num">{g.lots}</td>
                      <td className="as-num">{g.quantite}</td>
                      <td>{formaterDate(g.prochaine)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {sousOnglet === "lots" && (
        <div id="export-stock-admin" className="as-zone">
          {entetePerimetre("Stock du réseau — détail par lot")}
          {lotsDetail.length === 0 ? (
            <p className="as-vide">Aucun lot ne correspond à ces filtres.</p>
          ) : (
            <div className="as-defilement">
              <table className="as-table">
                <thead>
                  <tr>
                    <EnteteTri cle="produit" libelle="Produit" tri={tri} onTri={changerTri} />
                    <EnteteTri cle="etablissement" libelle="Établissement" tri={tri} onTri={changerTri} />
                    <EnteteTri cle="niveau" libelle="Niveau" tri={tri} onTri={changerTri} />
                    <EnteteTri cle="numeroLot" libelle="N° de lot" tri={tri} onTri={changerTri} />
                    <EnteteTri cle="peremption" libelle="Péremption" tri={tri} onTri={changerTri} />
                    <th>Délai</th>
                    <EnteteTri cle="quantite" libelle="Quantité" tri={tri} onTri={changerTri} numerique />
                  </tr>
                </thead>
                <tbody>
                  {lotsDetail.map((l) => (
                    <tr key={l.id}>
                      <td>{l.produit?.nom || "—"}</td>
                      <td>{l.etablissement?.nom || "—"}</td>
                      <td>{nomNiveau(l.etablissement?.type)}</td>
                      <td>{l.numeroLot}</td>
                      <td>{formaterDate(l.datePeremption)}</td>
                      <td>
                        <Badge jours={l.jours} statut={l.statut} />
                      </td>
                      <td className="as-num">{l.quantite}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={6}>Total</td>
                    <td className="as-num">{totalDetail}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {sousOnglet === "alertes" && (
        <div id="export-stock-admin" className="as-zone">
          {entetePerimetre("Stock du réseau — alertes de péremption")}
          {alertes.length === 0 ? (
            <p className="as-vide">Aucun lot périmé ni proche de la péremption dans ce périmètre.</p>
          ) : (
            <div className="as-defilement">
              <table className="as-table">
                <thead>
                  <tr>
                    <th>Statut</th>
                    <th>Produit</th>
                    <th>Établissement</th>
                    <th>Niveau</th>
                    <th>N° de lot</th>
                    <th>Péremption</th>
                    <th className="as-num">Quantité</th>
                  </tr>
                </thead>
                <tbody>
                  {alertes.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <Badge jours={l.jours} statut={l.statut} />
                      </td>
                      <td>{l.produit?.nom || "—"}</td>
                      <td>{l.etablissement?.nom || "—"}</td>
                      <td>{nomNiveau(l.etablissement?.type)}</td>
                      <td>{l.numeroLot}</td>
                      <td>{formaterDate(l.datePeremption)}</td>
                      <td className="as-num">{l.quantite}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="as-note">
            Les ruptures et les surstocks relèvent de chaque structure (page « Stock du réseau »). Cette vue
            signale uniquement les lots périmés ou à moins de {SEUIL_PROCHE} jours de la péremption.
          </p>
        </div>
      )}

      {sousOnglet === "outils" && (
        <section className="as-outil">
          <h3 className="as-titre-zone">Réconcilier stocks / lots</h3>
          <p>
            Recale la quantité théorique de chaque stock sur la somme réelle de ses lots. À lancer uniquement si des
            produits affichent un stock sans numéro de lot ni péremption.
          </p>
          <p className="as-avertissement">
            Cette opération modifie des quantités dans la base. Une confirmation vous sera demandée avant de
            commencer.
          </p>
          <button
            type="button"
            className="as-bouton-danger"
            onClick={reconcilierStocksLots}
            disabled={reconciliationEnCours}
          >
            {reconciliationEnCours ? "Réconciliation en cours..." : "Lancer la réconciliation"}
          </button>
          {reconciliationResultat &&
            (reconciliationResultat.length === 0 ? (
              <p className="as-message-ok">Aucun écart détecté : tous les stocks sont déjà cohérents avec leurs lots.</p>
            ) : (
              <div className="as-defilement">
                <table className="as-table">
                  <thead>
                    <tr>
                      <th>Établissement</th>
                      <th>Produit</th>
                      <th className="as-num">Avant</th>
                      <th className="as-num">Après (réel)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reconciliationResultat.map((d, i) => (
                      <tr key={i}>
                        <td>{d.etablissement || "—"}</td>
                        <td>{d.produit || "—"}</td>
                        <td className="as-num">{d.avant}</td>
                        <td className="as-num">{d.apres}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
        </section>
      )}
    </div>
  );
}