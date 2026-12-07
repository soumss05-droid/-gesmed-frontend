import { useEffect, useState } from "react";

// Bandeau "Hors reseau" : etat du reseau, copie locale des produits,
// dispensations en attente d'envoi et dispensations refusees par le serveur.
export default function FileHorsReseau({ file, message, synchro, catalogueDuCache, onSynchroniser, onSupprimer, tr }) {
  const [enLigne, setEnLigne] = useState(typeof navigator === "undefined" ? true : navigator.onLine);

  useEffect(() => {
    const haut = () => setEnLigne(true);
    const bas = () => setEnLigne(false);
    window.addEventListener("online", haut);
    window.addEventListener("offline", bas);
    return () => {
      window.removeEventListener("online", haut);
      window.removeEventListener("offline", bas);
    };
  }, []);

  const enAttente = file.filter((o) => o.statut !== "REJETEE");
  const rejetees = file.filter((o) => o.statut === "REJETEE");

  if (enLigne && !message && !catalogueDuCache && file.length === 0) return null;

  const boite = {
    border: "1px solid #b45309",
    background: "#fffbeb",
    color: "#78350f",
    borderRadius: 8,
    padding: "10px 12px",
    margin: "10px 0",
    fontSize: "0.92rem",
    lineHeight: 1.4,
  };
  const boiteRefus = { ...boite, border: "1px solid #b91c1c", background: "#fef2f2", color: "#7f1d1d" };
  const boiteOk = { ...boite, border: "1px solid #15803d", background: "#f0fdf4", color: "#14532d" };
  const bouton = {
    marginTop: 6,
    marginRight: 8,
    padding: "6px 10px",
    borderRadius: 6,
    border: "1px solid currentColor",
    background: "transparent",
    color: "inherit",
    cursor: "pointer",
  };

  function libelle(o) {
    const produits = (o.resume || []).map((r) => r.quantite + " x " + r.nom).join(", ");
    const quand = o.dateDispensation ? new Date(o.dateDispensation).toLocaleString("fr-FR") : "";
    return quand + " - " + (o.beneficiaire || "Sans code") + " - " + produits;
  }

  return (
    <div>
      {!enLigne && (
        <div style={boite} role="status">
          <strong>{tr("Hors r\u00e9seau")}</strong>
          {" : "}
          {tr("vous pouvez continuer \u00e0 enregistrer des dispensations, elles seront envoy\u00e9es au retour du r\u00e9seau.")}
        </div>
      )}

      {catalogueDuCache && (
        <div style={boite} role="status">
          {tr("Liste des produits enregistr\u00e9e sur cet appareil le ")}
          {new Date(catalogueDuCache).toLocaleString("fr-FR")}
          {tr(". Les stocks ne sont pas v\u00e9rifi\u00e9s hors r\u00e9seau.")}
        </div>
      )}

      {message && (
        <div style={boiteOk} role="status">
          {tr(message)}
        </div>
      )}

      {enAttente.length > 0 && (
        <div style={boite} role="status">
          <strong>
            {tr("En attente d'envoi")}
            {" : "}
            {enAttente.length}
          </strong>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {enAttente.map((o) => (
              <li key={o.clientId}>
                {libelle(o)}{" "}
                <button type="button" style={{ ...bouton, marginTop: 0 }} onClick={() => onSupprimer(o.clientId)}>
                  {tr("Supprimer")}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" style={bouton} onClick={onSynchroniser} disabled={synchro || !enLigne}>
            {synchro ? tr("Envoi\u2026") : tr("Envoyer maintenant")}
          </button>
        </div>
      )}

      {rejetees.length > 0 && (
        <div style={boiteRefus} role="alert">
          <strong>{tr("Refus\u00e9es par le serveur (non enregistr\u00e9es, \u00e0 refaire)")}</strong>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {rejetees.map((o) => (
              <li key={o.clientId}>
                {libelle(o)}
                <br />
                <em>{o.motif}</em>{" "}
                <button type="button" style={{ ...bouton, marginTop: 0 }} onClick={() => onSupprimer(o.clientId)}>
                  {tr("Supprimer")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}