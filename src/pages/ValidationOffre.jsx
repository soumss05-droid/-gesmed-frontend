import { useEffect, useMemo, useState } from "react";
import "./AdminPanel.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

function jeton() {
  return localStorage.getItem("SYGIMS_token") || localStorage.getItem("gesmed_token");
}

const COULEURS = { EN_ATTENTE: "#9a5b00", VALIDE: "#1f7a3d", CORRIGE: "#b3261e" };
const LIBELLES = {
  EN_ATTENTE: "En attente de validation",
  VALIDE: "Validé",
  CORRIGE: "Corrigé",
};

const GRILLE = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) 150px",
  alignItems: "center",
  columnGap: "16px",
  textAlign: "left",
  padding: "10px 0",
  borderBottom: "1px solid #e2e2e2",
};

function styleChoix(actif, couleur) {
  return {
    flex: "0 0 71px",
    width: "71px",
    padding: "8px 0",
    textAlign: "center",
    borderRadius: "6px",
    border: "1px solid " + couleur,
    background: actif ? couleur : "transparent",
    color: actif ? "#fff" : couleur,
    fontWeight: 600,
    cursor: "pointer",
  };
}

// Ecran de validation de l'offre de services : le responsable d'une Unite
// confirme ou corrige les reponses de son propre etablissement.
export default function ValidationOffre({ onRetour }) {
  const [liste, setListe] = useState(null);
  const [fosaId, setFosaId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [decisions, setDecisions] = useState({});
  const [chargement, setChargement] = useState(true);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState(null);
  const [erreur, setErreur] = useState(null);

  async function appel(chemin, options) {
    const res = await fetch(API_URL + chemin, {
      cache: "no-store",
      ...(options || {}),
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + jeton() },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.erreur || "Une erreur est survenue.");
    return data;
  }

  async function chargerListe() {
    setChargement(true);
    setErreur(null);
    try {
      const data = await appel("/offre-validation/fosas");
      setListe(data);
      if (data.fosas.length === 1) setFosaId(data.fosas[0].id);
    } catch (err) {
      setErreur(err.message || "Connexion instable, réessayez.");
    } finally {
      setChargement(false);
    }
  }

  async function chargerDetail(id) {
    setChargement(true);
    setErreur(null);
    try {
      const data = await appel("/offre-validation/fosas/" + id + "/services");
      setDetail(data);
      setDecisions({});
    } catch (err) {
      setErreur(err.message || "Connexion instable, réessayez.");
    } finally {
      setChargement(false);
    }
  }

  useEffect(() => {
    chargerListe();
  }, []);

  useEffect(() => {
    if (fosaId) chargerDetail(fosaId);
    else setDetail(null);
  }, [fosaId]);

  const groupes = useMemo(() => {
    if (!detail) return [];
    const ordre = [];
    const parNom = {};
    for (const s of detail.services) {
      const nom = s.groupe || "Autres";
      if (!parNom[nom]) {
        parNom[nom] = [];
        ordre.push(nom);
      }
      parNom[nom].push(s);
    }
    return ordre.map((nom) => ({ nom, services: parNom[nom] }));
  }, [detail]);

  function valeurCourante(s) {
    if (decisions[s.serviceId] !== undefined) return decisions[s.serviceId];
    return s.officiel !== null && s.officiel !== undefined ? s.officiel : s.declare;
  }

  function choisir(serviceId, valeur) {
    setMessage(null);
    setDecisions((d) => ({ ...d, [serviceId]: valeur }));
  }

  const aTraiter = detail ? detail.services.filter((s) => s.renseigne && s.statut === "EN_ATTENTE") : [];
  const nbDecisions = Object.keys(decisions).length;

  // Validation en un clic : confirme toutes les reponses en attente telles que declarees
  // (en gardant les corrections deja choisies a l'ecran), puis enregistre.
  function validerEtEnregistrerTout() {
    if (aTraiter.length === 0) return;
    if (!window.confirm("Valider les " + aTraiter.length + " r\u00e9ponse(s) en attente telles que d\u00e9clar\u00e9es par l'\u00e9tablissement ?")) return;
    const suite = { ...decisions };
    for (const s of aTraiter) {
      if (suite[s.serviceId] === undefined) suite[s.serviceId] = s.declare;
    }
    setDecisions(suite);
    enregistrer(suite);
  }

  function validerToutesEnAttente() {
    setMessage(null);
    setDecisions((d) => {
      const suite = { ...d };
      for (const s of aTraiter) {
        if (suite[s.serviceId] === undefined) suite[s.serviceId] = s.declare;
      }
      return suite;
    });
  }

  async function enregistrer(decisionsForcees) {
    const source = decisionsForcees || decisions;
    const liste_decisions = Object.keys(source).map((id) => ({ serviceId: id, valeur: source[id] }));
    if (liste_decisions.length === 0) {
      setMessage("Aucune décision à enregistrer.");
      return;
    }
    setEnCours(true);
    setMessage(null);
    setErreur(null);
    try {
      await appel("/offre-validation/fosas/" + fosaId + "/services", {
        method: "PUT",
        body: JSON.stringify({ decisions: liste_decisions }),
      });
      setMessage("Décisions enregistrées.");
      await chargerDetail(fosaId);
    } catch (err) {
      setErreur(err.message || "Connexion instable, réessayez.");
    } finally {
      setEnCours(false);
    }
  }

  const peutChoisirEtablissement = liste && liste.fosas.length > 1;

  function retourArriere() {
    if (fosaId && peutChoisirEtablissement) {
      setFosaId(null);
      setMessage(null);
    } else if (onRetour) {
      onRetour();
    }
  }

  return (
    <div style={{ maxWidth: "900px", margin: "0 auto", padding: "16px" }}>
      <button type="button" onClick={retourArriere}>
        ← Retour
      </button>
      <h1>Valider l'offre de services</h1>

      {chargement && <p>Chargement…</p>}
      {erreur && <p role="alert" style={{ color: "#b3261e", fontWeight: 600 }}>{erreur}</p>}
      {message && <p style={{ color: "#1f7a3d", fontWeight: 600 }}>{message}</p>}

      {!chargement && liste && !fosaId && (
        <div>
          <p>
            {liste.fosas.length === 0
              ? "Aucun établissement à valider."
              : "Choisissez l'établissement dont vous validez l'offre de services."}
          </p>
          {liste.fosas.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFosaId(f.id)}
              style={{ display: "block", width: "100%", textAlign: "left", padding: "10px 12px", margin: "6px 0" }}
            >
              <strong>{f.nom}</strong>
              <small style={{ display: "block", opacity: 0.7 }}>
                {f.enAttente} en attente · {f.valides} validé(s) · {f.corriges} corrigé(s)
              </small>
            </button>
          ))}
        </div>
      )}

      {!chargement && detail && fosaId && (
        <div>
          <h2>{detail.fosa.nom}</h2>
          <p style={{ opacity: 0.8 }}>
            Pour chaque service, confirmez la réponse déclarée ou corrigez-la. Votre décision fixe la
            valeur officielle, la seule comptée dans les indicateurs.
          </p>

          <button type="button" onClick={validerEtEnregistrerTout} disabled={aTraiter.length === 0 || enCours}>
            {"Valider toutes les r\u00e9ponses en attente (" + aTraiter.length + ")"}
          </button>

          {groupes.map((g) => (
            <div key={g.nom} style={{ marginTop: "20px" }}>
              <h3>{g.nom}</h3>
              {g.services.map((s) => {
                const courant = valeurCourante(s);
                const statut = s.statut ? LIBELLES[s.statut] : null;
                return (
                  <div key={s.serviceId} style={GRILLE}>
                    <div>
                      {s.nom}
                      {s.renseigne ? (
                        <small style={{ display: "block", opacity: 0.8 }}>
                          Déclaré : {s.declare ? "Oui" : "Non"}
                          {statut && (
                            <span style={{ color: COULEURS[s.statut], fontWeight: 600 }}> — {statut}</span>
                          )}
                        </small>
                      ) : (
                        <small style={{ display: "block", opacity: 0.6 }}>Pas encore renseigné par l'établissement</small>
                      )}
                    </div>
                    {s.renseigne ? (
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button type="button" style={styleChoix(courant === true, "#1f7a3d")} onClick={() => choisir(s.serviceId, true)}>
                          Oui
                        </button>
                        <button type="button" style={styleChoix(courant === false, "#b3261e")} onClick={() => choisir(s.serviceId, false)}>
                          Non
                        </button>
                      </div>
                    ) : (
                      <div />
                    )}
                  </div>
                );
              })}
            </div>
          ))}

          <div style={{ marginTop: "24px" }}>
            <button type="button" onClick={() => enregistrer()} disabled={enCours || nbDecisions === 0}>
              {enCours ? "Enregistrement…" : "Enregistrer mes décisions (" + nbDecisions + ")"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
