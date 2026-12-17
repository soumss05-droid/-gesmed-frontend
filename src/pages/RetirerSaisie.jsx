import { useEffect, useState } from "react";
import "./AnnulationsAValider.css";
import "./CorrectionLots.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

function afficherDate(valeur) {
  if (!valeur) return "";
  return new Date(valeur).toLocaleDateString("fr-FR");
}

export default function RetirerSaisie({ onRetour }) {
  const [lots, setLots] = useState([]);
  const [filtre, setFiltre] = useState("");
  const [etablissement, setEtablissement] = useState("");
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState(null);
  const [message, setMessage] = useState(null);
  const [ouvert, setOuvert] = useState(null);
  const [quantite, setQuantite] = useState("");
  const [motif, setMotif] = useState("");
  const [enCours, setEnCours] = useState(false);

  async function charger(nomEtablissement) {
    setChargement(true);
    setErreur(null);
    try {
      const token = localStorage.getItem("SYGIMS_token");
      const q = nomEtablissement && nomEtablissement.trim() ? "?q=" + encodeURIComponent(nomEtablissement.trim()) : "";
      const res = await fetch(API_URL + "/stocks/lots/retirables" + q, {
        headers: { Authorization: "Bearer " + token },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erreur || "Impossible de charger les lots.");
      setLots(data);
    } catch (err) {
      setErreur(err.message || "Connexion instable, r\u00e9essayez.");
    } finally {
      setChargement(false);
    }
  }

  useEffect(() => {
    charger("");
  }, []);

  function ouvrirFormulaire(lot) {
    setOuvert(lot.id);
    setQuantite(String(lot.quantite));
    setMotif("");
    setErreur(null);
    setMessage(null);
  }

  async function retirer(lot) {
    setErreur(null);
    setMessage(null);
    const q = Number(quantite);
    if (!Number.isInteger(q) || q <= 0) {
      setErreur("La quantit\u00e9 \u00e0 retirer doit \u00eatre un nombre entier positif.");
      return;
    }
    if (q > lot.quantite) {
      setErreur("La quantit\u00e9 d\u00e9passe le stock restant du lot (" + lot.quantite + ").");
      return;
    }
    if (motif.trim().length < 5) {
      setErreur("Le motif est obligatoire (5 caract\u00e8res minimum).");
      return;
    }
    const texte =
      "Retirer " + q + " unit\u00e9(s) de \u00ab " + lot.produit + " \u00bb (lot " + lot.numeroLot + ") \u00e0 " + lot.etablissement +
      " ? Le retrait sera enregistr\u00e9 avec une trace et notifi\u00e9.";
    if (!window.confirm(texte)) return;

    setEnCours(true);
    try {
      const token = localStorage.getItem("SYGIMS_token");
      const res = await fetch(API_URL + "/stocks/lots/" + lot.id + "/retirer", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ quantite: q, motif: motif.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erreur || "Le retrait a \u00e9chou\u00e9.");
      setMessage("Retrait enregistr\u00e9 : " + data.quantiteRetiree + " retir\u00e9(s), " + data.quantiteRestante + " restant(s).");
      setOuvert(null);
      await charger(etablissement);
    } catch (err) {
      setErreur(err.message || "Connexion instable, r\u00e9essayez.");
    } finally {
      setEnCours(false);
    }
  }

  const terme = filtre.trim().toLowerCase();
  const lotsAffiches = lots.filter((l) => {
    if (!terme) return true;
    return (
      String(l.numeroLot || "").toLowerCase().includes(terme) ||
      String(l.produit || "").toLowerCase().includes(terme)
    );
  });

  return (
    <div className="annul-page">
      <div className="annul-header">
        <button className="annul-retour" onClick={onRetour}>
          {"\u2190 Retour"}
        </button>
        <h1>{"Retirer une saisie faite par erreur"}</h1>
      </div>

      <p className="annul-info">
        {"Retirez tout ou partie d'un lot saisi manuellement par erreur (par exemple un mauvais produit). Le stock est r\u00e9duit, le retrait est enregistr\u00e9 avec le motif et les responsables sont inform\u00e9s. Ensuite, l'unit\u00e9 ressaisit le bon produit par la saisie initiale de stock."}
      </p>

      {erreur && <div className="annul-erreur">{erreur}</div>}
      {message && <div className="annul-message">{message}</div>}

      <div className="corr-recherche">
        <input
          type="text"
          placeholder={"\u00c9tablissement (par exemple SOS)"}
          value={etablissement}
          onChange={(e) => setEtablissement(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") charger(etablissement);
          }}
        />
        <button className="annul-bouton" onClick={() => charger(etablissement)}>
          {"Chercher"}
        </button>
      </div>
      <div className="corr-recherche">
        <input
          type="text"
          placeholder={"Filtrer par produit ou num\u00e9ro de lot"}
          value={filtre}
          onChange={(e) => setFiltre(e.target.value)}
        />
      </div>

      {chargement && <div className="annul-vide">{"Chargement..."}</div>}
      {!chargement && lotsAffiches.length === 0 && (
        <div className="annul-vide">{"Aucun lot retirable trouv\u00e9."}</div>
      )}

      {lotsAffiches.map((l) => (
        <div className="annul-carte" key={l.id}>
          <div className="annul-carte__entete">
            <strong>{l.produit}</strong>
            <span>{" \u2014 " + (l.etablissement || "")}</span>
          </div>
          <div className="annul-details">
            <div>
              <span className="annul-etiquette">{"Num\u00e9ro de lot"}</span>
              <span>{l.numeroLot}</span>
            </div>
            <div>
              <span className="annul-etiquette">{"P\u00e9remption"}</span>
              <span>{afficherDate(l.datePeremption)}</span>
            </div>
            <div>
              <span className="annul-etiquette">{"Quantit\u00e9"}</span>
              <span>{l.quantite}</span>
            </div>
            <div>
              <span className="annul-etiquette">{"Saisi le"}</span>
              <span>{afficherDate(l.dateReception)}</span>
            </div>
          </div>

          {ouvert !== l.id && (
            <div className="annul-actions">
              <button className="annul-bouton" onClick={() => ouvrirFormulaire(l)}>
                {"Retirer"}
              </button>
            </div>
          )}

          {ouvert === l.id && (
            <div className="corr-formulaire">
              <label className="annul-label">
                {"Quantit\u00e9 \u00e0 retirer (maximum " + l.quantite + ")"}
                <input type="number" min="1" max={l.quantite} value={quantite} onChange={(e) => setQuantite(e.target.value)} />
              </label>
              <label className="annul-label">
                {"Motif du retrait (obligatoire)"}
                <textarea rows={2} value={motif} onChange={(e) => setMotif(e.target.value)} />
              </label>
              <div className="annul-actions">
                <button className="annul-bouton annul-bouton--refuser" disabled={enCours} onClick={() => setOuvert(null)}>
                  {"Annuler"}
                </button>
                <button className="annul-bouton" disabled={enCours} onClick={() => retirer(l)}>
                  {enCours ? "Enregistrement..." : "Confirmer le retrait"}
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
