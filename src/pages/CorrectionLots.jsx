import { useEffect, useState } from "react";
import "./AnnulationsAValider.css";
import "./CorrectionLots.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

function versChampDate(valeur) {
  if (!valeur) return "";
  return String(valeur).slice(0, 10);
}

function afficherDate(valeur) {
  if (!valeur) return "";
  return new Date(valeur).toLocaleDateString("fr-FR");
}

export default function CorrectionLots({ onRetour }) {
  const [lots, setLots] = useState([]);
  const [recherche, setRecherche] = useState("");
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState(null);
  const [message, setMessage] = useState(null);
  const [ouvert, setOuvert] = useState(null);
  const [numero, setNumero] = useState("");
  const [peremption, setPeremption] = useState("");
  const [motif, setMotif] = useState("");
  const [enCours, setEnCours] = useState(false);

  async function charger() {
    setChargement(true);
    setErreur(null);
    try {
      const token = localStorage.getItem("SYGIMS_token");
      const res = await fetch(API_URL + "/stocks/lots/corrigibles", {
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
    charger();
  }, []);

  function ouvrirFormulaire(lot) {
    setOuvert(lot.id);
    setNumero(lot.numeroLot || "");
    setPeremption(versChampDate(lot.datePeremption));
    setMotif("");
    setErreur(null);
    setMessage(null);
  }

  function fermerFormulaire() {
    setOuvert(null);
  }

  async function enregistrer(lot) {
    setErreur(null);
    setMessage(null);
    const corps = { motif: motif.trim() };
    if (numero.trim() !== (lot.numeroLot || "")) corps.numeroLot = numero.trim();
    if (peremption && peremption !== versChampDate(lot.datePeremption)) corps.datePeremption = peremption;

    if (corps.numeroLot === undefined && corps.datePeremption === undefined) {
      setErreur("Aucune modification : changez le num\u00e9ro de lot et/ou la date de p\u00e9remption.");
      return;
    }
    if (corps.motif.length < 5) {
      setErreur("Le motif est obligatoire (5 caract\u00e8res minimum).");
      return;
    }
    if (!window.confirm("Confirmer la correction de ce lot ? Elle sera enregistr\u00e9e avec une trace et notifi\u00e9e.")) return;

    setEnCours(true);
    try {
      const token = localStorage.getItem("SYGIMS_token");
      const res = await fetch(API_URL + "/stocks/lots/" + lot.id + "/corriger", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify(corps),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erreur || "La correction a \u00e9chou\u00e9.");
      setMessage("Correction enregistr\u00e9e.");
      setOuvert(null);
      await charger();
    } catch (err) {
      setErreur(err.message || "Connexion instable, r\u00e9essayez.");
    } finally {
      setEnCours(false);
    }
  }

  const terme = recherche.trim().toLowerCase();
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
        <h1>{"Corriger une saisie de lot"}</h1>
      </div>

      <p className="annul-info">
        {"Vous pouvez corriger le num\u00e9ro ou la date de p\u00e9remption d'un lot saisi manuellement et jamais utilis\u00e9 dans un bordereau de livraison ou une demande de destruction. Chaque correction est enregistr\u00e9e avec une trace et notifi\u00e9e. Pour augmenter une quantit\u00e9, ajoutez une nouvelle entr\u00e9e sur le m\u00eame lot."}
      </p>

      {erreur && <div className="annul-erreur">{erreur}</div>}
      {message && <div className="annul-message">{message}</div>}

      <div className="corr-recherche">
        <input
          type="text"
          placeholder={"Rechercher un produit ou un num\u00e9ro de lot"}
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
        />
      </div>

      {chargement && <div className="annul-vide">{"Chargement..."}</div>}
      {!chargement && lotsAffiches.length === 0 && (
        <div className="annul-vide">{"Aucun lot corrigible trouv\u00e9."}</div>
      )}

      {lotsAffiches.map((l) => (
        <div className="annul-carte" key={l.id}>
          <div className="annul-carte__entete">
            <strong>{l.produit}</strong>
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
                {"Corriger"}
              </button>
            </div>
          )}

          {ouvert === l.id && (
            <div className="corr-formulaire">
              <label className="annul-label">
                {"Nouveau num\u00e9ro de lot"}
                <input type="text" value={numero} onChange={(e) => setNumero(e.target.value)} />
              </label>
              <label className="annul-label">
                {"Nouvelle date de p\u00e9remption"}
                <input type="date" value={peremption} onChange={(e) => setPeremption(e.target.value)} />
              </label>
              <label className="annul-label">
                {"Motif de la correction (obligatoire)"}
                <textarea rows={2} value={motif} onChange={(e) => setMotif(e.target.value)} />
              </label>
              <div className="annul-actions">
                <button className="annul-bouton annul-bouton--refuser" disabled={enCours} onClick={fermerFormulaire}>
                  {"Annuler"}
                </button>
                <button className="annul-bouton" disabled={enCours} onClick={() => enregistrer(l)}>
                  {enCours ? "Enregistrement..." : "Enregistrer la correction"}
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
