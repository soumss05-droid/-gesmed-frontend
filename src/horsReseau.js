// SYGIMS - fonctionnement hors reseau : file d'attente des dispensations
// et copie locale de la liste des produits.
// Les donnees restent sur l'appareil (localStorage) jusqu'a l'envoi reussi.

const CLE_FILE = "SYGIMS_file_dispensations";
const CLE_CATALOGUE = "SYGIMS_cache_produits";

export const MESSAGE_MISE_EN_FILE =
  "Pas de r\u00e9seau : la dispensation est enregistr\u00e9e sur cet appareil et sera envoy\u00e9e automatiquement au retour du r\u00e9seau.";

export const MESSAGE_ECHEC_FILE =
  "La dispensation n'a pas pu \u00eatre gard\u00e9e sur cet appareil (m\u00e9moire pleine). Rien n'a \u00e9t\u00e9 enregistr\u00e9 : r\u00e9essayez avec le r\u00e9seau.";

let synchroEnCours = false;

export function cleUtilisateur(session) {
  const u = session && session.utilisateur ? session.utilisateur : {};
  return String(u.id || u.identifiant || u.nomComplet || "inconnu");
}

function lire(cle, defaut) {
  try {
    const brut = localStorage.getItem(cle);
    return brut ? JSON.parse(brut) : defaut;
  } catch (e) {
    return defaut;
  }
}

function ecrire(cle, valeur) {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
    return true;
  } catch (e) {
    return false;
  }
}

function toutes() {
  const t = lire(CLE_FILE, []);
  return Array.isArray(t) ? t : [];
}

export function nouvelIdentifiant() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
}

export function lireFile(session) {
  const cle = cleUtilisateur(session);
  return toutes().filter((o) => o.utilisateur === cle);
}

// Retourne la file de l'utilisateur, ou null si l'appareil n'a pas pu la garder.
export function ajouterALaFile(session, operation) {
  const t = toutes();
  t.push({
    ...operation,
    utilisateur: cleUtilisateur(session),
    statut: "EN_ATTENTE",
    ajouteLe: new Date().toISOString(),
  });
  return ecrire(CLE_FILE, t) ? lireFile(session) : null;
}

export function supprimerDeLaFile(session, clientId) {
  const cle = cleUtilisateur(session);
  const t = toutes().filter((o) => !(o.utilisateur === cle && o.clientId === clientId));
  ecrire(CLE_FILE, t);
  return lireFile(session);
}

function retirer(cle, clientId) {
  const t = toutes().filter((o) => !(o.utilisateur === cle && o.clientId === clientId));
  ecrire(CLE_FILE, t);
}

function marquerRejetee(cle, clientId, motif) {
  const t = toutes().map((o) =>
    o.utilisateur === cle && o.clientId === clientId ? { ...o, statut: "REJETEE", motif } : o
  );
  ecrire(CLE_FILE, t);
}

// Envoie, dans l'ordre, les dispensations en attente de cet utilisateur.
// - envoi reussi (ou deja enregistre cote serveur) : retiree de la file
// - pas de reseau, session expiree ou erreur serveur : on s'arrete, tout reste en file
// - refus du serveur (stock insuffisant, code invalide...) : marquee REJETEE avec le motif
export async function synchroniser(session, apiUrl) {
  const resultat = { envoyees: 0, message: null, file: lireFile(session) };
  if (synchroEnCours) return resultat;
  const token = localStorage.getItem("SYGIMS_token");
  if (!token) return resultat;
  const cle = cleUtilisateur(session);

  synchroEnCours = true;
  try {
    for (const op of resultat.file) {
      if (op.statut === "REJETEE") continue;
      let res;
      try {
        res = await fetch(apiUrl + "/stocks/dispensation/panier", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({
            clientId: op.clientId,
            lignes: op.lignes,
            typeBeneficiaire: op.typeBeneficiaire,
            beneficiaire: op.beneficiaire,
            dateDispensation: op.dateDispensation,
          }),
        });
      } catch (e) {
        break;
      }
      if (res.ok) {
        retirer(cle, op.clientId);
        resultat.envoyees += 1;
        continue;
      }
      if (res.status === 401 || res.status === 403 || res.status >= 500) break;
      let data = null;
      try {
        data = await res.json();
      } catch (e) {
        data = null;
      }
      marquerRejetee(cle, op.clientId, data && data.erreur ? data.erreur : "Refus\u00e9e par le serveur.");
    }
  } finally {
    synchroEnCours = false;
  }

  resultat.file = lireFile(session);
  if (resultat.envoyees > 0) {
    resultat.message =
      resultat.envoyees > 1
        ? resultat.envoyees + " dispensations enregistr\u00e9es hors r\u00e9seau ont \u00e9t\u00e9 envoy\u00e9es."
        : "1 dispensation enregistr\u00e9e hors r\u00e9seau a \u00e9t\u00e9 envoy\u00e9e.";
  }
  return resultat;
}

// Copie locale de la liste des produits, par utilisateur.
export function sauverCatalogue(session, liste) {
  ecrire(CLE_CATALOGUE + ":" + cleUtilisateur(session), { date: new Date().toISOString(), liste });
}

export function lireCatalogue(session) {
  const c = lire(CLE_CATALOGUE + ":" + cleUtilisateur(session), null);
  return c && Array.isArray(c.liste) ? c : null;
}