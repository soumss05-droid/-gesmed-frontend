import "./DashboardDispensation.css";
import { useEffect, useState } from "react";
import "./Dashboard.css";
import { useLangue, SelecteurLangue } from "../i18n.jsx";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

const LIBELLES_ROLE = {
  ADMIN: "Administrateur",
  GESTIONNAIRE_CAMEC: "Gestionnaire CAMEC",
  GAS_PROGRAMME_NATIONAL: "Agent GAS Programme national",
  GESTIONNAIRE_DRS: "SAMEC Régional",
  DIRECTEUR_DRS: "DRS",
  GAS_MOUGHATAA: "Agent SASSM",
  MEDECIN_CHEF_MOUGHATAA: "Médecin Chef de Moughataa",
  FORMATION_SANITAIRE: "Agent formation sanitaire",
  RESPONSABLE_FORMATION_SANITAIRE: "Responsable de formation sanitaire",
  MEDECIN_CHEF_CENTRE: "M\u00e9decin chef de centre",
  AUDITEUR: "Auditeur",
};

const TOUS_LES_ROLES = [
  "ADMIN",
  "GESTIONNAIRE_CAMEC",
  "GAS_PROGRAMME_NATIONAL",
  "GESTIONNAIRE_DRS",
  "DIRECTEUR_DRS",
  "GAS_MOUGHATAA",
  "MEDECIN_CHEF_MOUGHATAA",
  "FORMATION_SANITAIRE",
  "AUDITEUR",
];

const ROLES_AVEC_STOCK = ["GESTIONNAIRE_CAMEC", "GESTIONNAIRE_DRS", "GAS_MOUGHATAA", "FORMATION_SANITAIRE"];

const SECTIONS_PAR_ROLE = {
  ADMIN: [
    { titre: "Établissements actifs", valeur: "—", description: "Tous niveaux confondus" },
    { titre: "Alertes de rupture", valeur: "—", description: "Tous établissements confondus" },
    { titre: "Réquisitions en cours", valeur: "—", description: "Tous circuits confondus" },
  ],
  GESTIONNAIRE_CAMEC: [
    { titre: "Produits suivis", valeur: "—", description: "Niveau de stock central actuel" },
    { titre: "Réquisitions validées à livrer", valeur: "—", description: "En attente d'expédition" },
    { titre: "BL envoyés", valeur: "—", description: "En attente de confirmation de réception" },
  ],
  GAS_PROGRAMME_NATIONAL: [
    { titre: "Réquisitions à valider", valeur: "—", description: "En attente de ton niveau" },
    { titre: "SAMEC Régionaux coordonnés", valeur: "—", description: "Établissements sous ta supervision" },
    { titre: "Écarts signalés", valeur: "—", description: "En attente de décision" },
  ],
  GESTIONNAIRE_DRS: [
    { titre: "Produits suivis", valeur: "—", description: "Niveau de stock actuel" },
    { titre: "Réquisitions à traiter", valeur: "—", description: "SASSM rattachés" },
    { titre: "Alertes seuils", valeur: "—", description: "Ruptures et surstocks" },
  ],
  DIRECTEUR_DRS: [
    { titre: "Vue régionale", valeur: "—", description: "Consultation, sans validation" },
  ],
  MEDECIN_CHEF_MOUGHATAA: [
    { titre: "Vue de la Moughataa", valeur: "—", description: "Consultation, sans validation" },
  ],
  GAS_MOUGHATAA: [
    { titre: "Produits suivis", valeur: "—", description: "Niveau de stock actuel" },
    { titre: "Réquisitions à valider", valeur: "—", description: "Formations sanitaires rattachées" },
    { titre: "Bordereaux à confirmer", valeur: "—", description: "Réceptions en attente" },
  ],
  FORMATION_SANITAIRE: [
    { titre: "Produits suivis", valeur: "—", description: "Par produit et par lot" },
    { titre: "Alertes de rupture", valeur: "—", description: "Ruptures et sous-seuils" },
    { titre: "Prochaine péremption", valeur: "—", description: "Méthode FEFO" },
  ],
  AUDITEUR: [
    { titre: "Vue globale", valeur: "—", description: "Tous établissements et circuits" },
    { titre: "Écarts en attente", valeur: "—", description: "Déblocages possibles" },
  ],
};

// Nom du produit lisible, que le champ soit une chaîne (cas de /stocks) ou
// un objet imbriqué { id, nom } (cas d'autres endpoints comme /admin/stocks)
// — évite tout crash React ("Objects are not valid as a React child") si la
// forme de la réponse venait à changer.
function nomProduit(produit) {
  return (typeof produit === "object" && produit !== null ? produit.nom : produit) ?? "—";
}

function calculerValeursStock(stocks) {
  const nombreProduits = stocks.length;
  const nombreAlertes = stocks.filter((s) => s.statut === "RUPTURE" || s.statut === "SOUS_SEUIL").length;

  let prochaineLotLabel = "Aucun lot";
  let prochaineDate = null;
  for (const stock of stocks) {
    for (const lot of stock.lots) {
      const date = new Date(lot.datePeremption);
      if (!prochaineDate || date < prochaineDate) {
        prochaineDate = date;
        prochaineLotLabel = nomProduit(stock.produit);
      }
    }
  }

  let prochaineValeur = "—";
  if (prochaineDate) {
    const jours = Math.ceil((prochaineDate - new Date()) / (1000 * 60 * 60 * 24));
    prochaineValeur = jours >= 0 ? `${jours} j` : "Expiré";
  }

  return { nombreProduits, nombreAlertes, prochaineLotLabel, prochaineValeur };
}

// ---------------------------------------------------------------------------
// Petites icônes SVG monochromes, sans dépendance externe.
// ---------------------------------------------------------------------------
const tracesIcones = {
  plus: "M12 5v14M5 12h14",
  liste: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  boite: "M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8",
  camion: "M3 7h11v8H3zM14 10h4l3 3v2h-7zM6 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z",
  cloche: "M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0",
  graphique: "M3 3v18h18M7 15l4-4 3 3 5-6",
  reglage: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1-1.6 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z",
  document: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6zM14 2v6h6M9 13h6M9 17h6",
  personnes: "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75",
  chariot: "M9 22a1 1 0 100-2 1 1 0 000 2zM20 22a1 1 0 100-2 1 1 0 000 2zM1 1h4l2.7 13.4a2 2 0 002 1.6h9.7a2 2 0 002-1.6L23 6H6",
  balance: "M12 3v18M5 7l-3 7a3 3 0 006 0zM19 7l-3 7a3 3 0 006 0zM5 7h14M12 3l-4 4h8z",
  loupe: "M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35",
  cadenas: "M5 11V7a7 7 0 0114 0v4M5 11h14v10H5zM12 15v3",
};

function Icone({ nom }) {
  const trace = tracesIcones[nom];
  if (!trace) return null;
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={trace} />
    </svg>
  );
}

export default function Dashboard({
  session,
  onLogout,
  onNouvelleRequisition,
  onValidationRequisitions,
  onAnnulationsAValider, onCorrectionLots, onRetirerSaisie,
  onStockReseau,
  onDispensation,
  onReception,
  onRentreeCamec,
  onInventairePhysique,
  onReapprovisionnement,
  onNotifications,
  onSuiviRequisitions,
  onAdmin,
  onRapports,
  onEcarts,
  onRechercheDossier,
  onVerrouillage,
  onEquipe,
  onJournalEquipe,
  onChangerMotDePasse,
  onMesServices,
  onValidationOffre,
  onCouvertureOffre, // couverture offre
  onExpeditionsAxes, // expeditions axes
  onMonAxe, // mon axe
  onConfigurationOffre, // config offre
  onCarteStock, // carte stock
  onSuiviDispensations, // suivi dispensations
  onDestructions,
}) {
  const { utilisateur } = session;
  const { t, dir } = useLangue();
  // Traduit la valeur d'une carte : "5 j" garde le nombre et traduit l'unite.
  const traduireValeur = (v) => {
    if (typeof v !== "string") return v;
    if (/^\d+ j$/.test(v)) return v.slice(0, -2) + " " + t("j");
    return t(v);
  };
  const programmeCoord = (() => {
  if (utilisateur.role !== "GAS_PROGRAMME_NATIONAL" || !utilisateur.etablissement) return null;
  const n = utilisateur.etablissement.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (n.includes("tubercul")) return "PNLTL";
  if (n.includes("palud")) return "PNLP";
  if (n.includes("reproduction") || /\bsr\b/.test(n)) return "PNSR";
  if (n.includes("sida") || n.includes("hepat")) return "PNLS";
  return null;
})();
const libelleRole = programmeCoord ? t("Coordinateur") + " " + programmeCoord : t(LIBELLES_ROLE[utilisateur.role] || utilisateur.role);
  const [sections, setSections] = useState(SECTIONS_PAR_ROLE[utilisateur.role] || []);
  const [chargement, setChargement] = useState(
    ROLES_AVEC_STOCK.includes(utilisateur.role) ||
      utilisateur.role === "ADMIN" ||
      utilisateur.role === "DIRECTEUR_DRS" ||
      utilisateur.role === "GAS_PROGRAMME_NATIONAL"
  );

  useEffect(() => {
    const token = localStorage.getItem("SYGIMS_token");

    async function chargerStocks() {
      try {
        const res = await fetch(`${API_URL}/stocks`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw new Error("Impossible de charger les stocks.");
        const stocks = await res.json();

        const { nombreProduits, nombreAlertes, prochaineLotLabel, prochaineValeur } = calculerValeursStock(stocks);
        const base = SECTIONS_PAR_ROLE[utilisateur.role].map((s) => ({ ...s }));

        base[0].valeur = String(nombreProduits);
        if (utilisateur.role === "FORMATION_SANITAIRE") {
          base[1].valeur = String(nombreAlertes);
          base[2].valeur = prochaineValeur;
          base[2].description = prochaineLotLabel !== "Aucun lot" ? prochaineLotLabel : base[2].description;
        }
        if (utilisateur.role === "GESTIONNAIRE_DRS") {
          base[2].valeur = String(nombreAlertes);
          try {
            const resAValider = await fetch(`${API_URL}/requisitions/a-valider`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (resAValider.ok) base[1].valeur = String((await resAValider.json()).length);
          } catch {
            // Reste à "—" si l'appel échoue — pas bloquant pour le reste de l'écran.
          }
        }
        if (utilisateur.role === "GESTIONNAIRE_CAMEC") {
          try {
            const resEnvoyes = await fetch(`${API_URL}/distribution/envoyes/en-attente`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (resEnvoyes.ok) base[2].valeur = String((await resEnvoyes.json()).total);
          } catch {
            // Reste a un tiret si l'appel echoue : pas bloquant pour le reste de l'ecran.
          }
          try {
            const resAValider = await fetch(`${API_URL}/requisitions/a-valider`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (resAValider.ok) base[1].valeur = String((await resAValider.json()).length);
          } catch {
            // Reste à "—" si l'appel échoue — pas bloquant pour le reste de l'écran.
          }
        }
        if (utilisateur.role === "GAS_MOUGHATAA") {
          try {
            const [resAValider, resReception] = await Promise.all([
              fetch(`${API_URL}/requisitions/a-valider`, { headers: { Authorization: `Bearer ${token}` } }),
              fetch(`${API_URL}/distribution/reception/en-attente`, { headers: { Authorization: `Bearer ${token}` } }),
            ]);
            if (resAValider.ok) base[1].valeur = String((await resAValider.json()).length);
            if (resReception.ok) base[2].valeur = String((await resReception.json()).length);
          } catch {
            // Reste à "—" si l'appel échoue — pas bloquant pour le reste de l'écran.
          }
        }
        setSections(base);
      } catch (erreur) {
        console.error(erreur);
      } finally {
        setChargement(false);
      }
    }

    async function chargerKpisAdmin() {
      try {
        const [resKpis, resEtabs] = await Promise.all([
          fetch(`${API_URL}/rapports/tableau-de-bord`, { headers: { Authorization: `Bearer ${token}` } }),
          fetch(`${API_URL}/admin/etablissements`, { headers: { Authorization: `Bearer ${token}` } }),
        ]);
        const base = SECTIONS_PAR_ROLE.ADMIN.map((s) => ({ ...s }));
        if (resEtabs.ok) {
          const etabs = await resEtabs.json();
          base[0].valeur = String(etabs.filter((e) => e.actif).length);
        }
        if (resKpis.ok) {
          const kpis = await resKpis.json();
          base[1].valeur = String(kpis.ruptures);
          base[2].valeur = String(kpis.requisitionsEnAttente);
        }
        setSections(base);
      } catch (erreur) {
        console.error(erreur);
      } finally {
        setChargement(false);
      }
    }

    async function chargerKpisGasProgramme() {
      try {
        const [resAValider, resReseau, resEcartsBl, resEcartsInv] = await Promise.all([
          fetch(`${API_URL}/requisitions/a-valider`, { headers: { Authorization: `Bearer ${token}` } }),
          fetch(`${API_URL}/stocks/reseau`, { headers: { Authorization: `Bearer ${token}` } }),
          fetch(`${API_URL}/ecarts/en-attente`, { headers: { Authorization: `Bearer ${token}` } }),
          fetch(`${API_URL}/inventaires/ecarts-en-attente`, { headers: { Authorization: `Bearer ${token}` } }),
        ]);
        const base = SECTIONS_PAR_ROLE.GAS_PROGRAMME_NATIONAL.map((s) => ({ ...s }));
        if (resAValider.ok) base[0].valeur = String((await resAValider.json()).length);
        if (resReseau.ok) base[1].valeur = String((await resReseau.json()).length);
        if (resEcartsBl.ok && resEcartsInv.ok) {
          const totalEcarts = (await resEcartsBl.json()).length + (await resEcartsInv.json()).length;
          base[2].valeur = String(totalEcarts);
        }
        setSections(base);
      } catch (erreur) {
        console.error(erreur);
      } finally {
        setChargement(false);
      }
    }

    async function chargerKpisDrs() {
      try {
        const res = await fetch(`${API_URL}/stocks/reseau`, { headers: { Authorization: `Bearer ${token}` } });
        const base = SECTIONS_PAR_ROLE.DIRECTEUR_DRS.map((s) => ({ ...s }));
        if (res.ok) {
          const reseau = await res.json();
          base[0].valeur = String(reseau.length);
          base[0].description = "Établissements suivis dans ta wilaya";
        }
        setSections(base);
      } catch (erreur) {
        console.error(erreur);
      } finally {
        setChargement(false);
      }
    }

    if (ROLES_AVEC_STOCK.includes(utilisateur.role)) chargerStocks();
    else if (utilisateur.role === "ADMIN") chargerKpisAdmin();
    else if (utilisateur.role === "GAS_PROGRAMME_NATIONAL") chargerKpisGasProgramme();
    else if (utilisateur.role === "DIRECTEUR_DRS") chargerKpisDrs();
    else setChargement(false);
  }, [utilisateur.role]);

  const peutSuivreRequisitions = ["FORMATION_SANITAIRE", "GAS_MOUGHATAA", "GESTIONNAIRE_DRS"].includes(utilisateur.role);

  // -------------------------------------------------------------------------
  // Cible de navigation pour chaque carte (même ordre que SECTIONS_PAR_ROLE),
  // quand un écran existant correspond clairement à cette carte. `null`
  // laisse la carte non cliquable plutôt que de pointer vers un écran qui ne
  // correspond pas vraiment à l'information affichée.
  // -------------------------------------------------------------------------
  const ciblesCartes = {
    ADMIN: [onAdmin, onRapports, onRapports],
    GESTIONNAIRE_CAMEC: [onStockReseau, onValidationRequisitions, null],
    GAS_PROGRAMME_NATIONAL: [onValidationRequisitions, onStockReseau, onEcarts],
    GESTIONNAIRE_DRS: [onStockReseau, onValidationRequisitions, onStockReseau],
    DIRECTEUR_DRS: [onStockReseau],
    MEDECIN_CHEF_MOUGHATAA: [onStockReseau],
    GAS_MOUGHATAA: [onStockReseau, onValidationRequisitions, onReception],
    FORMATION_SANITAIRE: [onInventairePhysique, onInventairePhysique, onInventairePhysique],
    AUDITEUR: [onRapports, onEcarts],
  };
  const estDrsNouakchott = utilisateur.role === "GESTIONNAIRE_DRS" && /nouakchott/i.test(String(utilisateur.etablissement || ""));
  const ciblesRole = estDrsNouakchott ? [onStockReseau, null, onStockReseau] : (ciblesCartes[utilisateur.role] || []);

  // -------------------------------------------------------------------------
  // Actions regroupées par catégorie — chaque bouton ne s'affiche que si son
  // rôle y a accès, exactement comme avant, mais organisées visuellement.
  // -------------------------------------------------------------------------
  const categoriesBrutes = [
    {
      titre: "Réquisitions",
      actions: [
        { roles: ["FORMATION_SANITAIRE"], icone: "plus", libelle: "Nouvelle réquisition", onClick: onNouvelleRequisition },
        { roles: ["GAS_MOUGHATAA", "GESTIONNAIRE_DRS", "GAS_PROGRAMME_NATIONAL", "RESPONSABLE_FORMATION_SANITAIRE", "MEDECIN_CHEF_CENTRE"], icone: "liste", libelle: "Réquisitions à valider", onClick: onValidationRequisitions },
        { roles: ["GESTIONNAIRE_CAMEC", ...(utilisateur.etablissement === "CAMEC central" ? ["AUDITEUR"] : [])], icone: "liste", libelle: "Réquisitions à livrer", onClick: onValidationRequisitions },
        { roles: ["GESTIONNAIRE_CAMEC", "GAS_PROGRAMME_NATIONAL", "AUDITEUR"], icone: "camion", libelle: "Expéditions par axe", onClick: onExpeditionsAxes },
        { roles: ["GESTIONNAIRE_DRS", "DIRECTEUR_DRS"], icone: "camion", libelle: "Mon axe de livraison", onClick: onMonAxe },
        { roles: ["GAS_MOUGHATAA", "MEDECIN_CHEF_MOUGHATAA", "ADMIN", "MEDECIN_CHEF_CENTRE", "RESPONSABLE_FORMATION_SANITAIRE"], icone: "liste", libelle: "Annulations \u00e0 valider", onClick: onAnnulationsAValider },
    { roles: ["GESTIONNAIRE_CAMEC", "GAS_MOUGHATAA", "GESTIONNAIRE_DRS", "FORMATION_SANITAIRE", "GAS_PROGRAMME_NATIONAL"], icone: "liste", libelle: "Corriger une saisie de lot", onClick: onCorrectionLots },
        { roles: ["ADMIN", "MEDECIN_CHEF_MOUGHATAA"], icone: "liste", libelle: "Retirer une saisie faite par erreur", onClick: onRetirerSaisie },
        { roles: ["GAS_MOUGHATAA", "GESTIONNAIRE_DRS"], icone: "chariot", libelle: "Commander un réapprovisionnement", onClick: onReapprovisionnement },
        { roles: peutSuivreRequisitions ? [utilisateur.role] : [], icone: "document", libelle: "Suivi de mes réquisitions", onClick: onSuiviRequisitions },
        { roles: TOUS_LES_ROLES, icone: "loupe", libelle: "Rechercher un dossier", onClick: onRechercheDossier },
      ],
    },
    {
      titre: "Stock",
      actions: [
        { roles: ["GESTIONNAIRE_CAMEC", "GAS_PROGRAMME_NATIONAL", "GESTIONNAIRE_DRS", "GAS_MOUGHATAA", "DIRECTEUR_DRS", "MEDECIN_CHEF_MOUGHATAA", "FORMATION_SANITAIRE", "RESPONSABLE_FORMATION_SANITAIRE", "MEDECIN_CHEF_CENTRE", "AUDITEUR"], icone: "boite", libelle: "Stock du réseau", onClick: onStockReseau },
        { roles: ["GAS_PROGRAMME_NATIONAL", "ADMIN", "GESTIONNAIRE_DRS", "DIRECTEUR_DRS", "GAS_MOUGHATAA", "MEDECIN_CHEF_MOUGHATAA"], icone: "graphique", libelle: "Carte des services", onClick: onCarteStock },
    { roles: ["ADMIN", "GAS_PROGRAMME_NATIONAL", "DIRECTEUR_DRS", "MEDECIN_CHEF_MOUGHATAA"], icone: "liste", libelle: "Suivi des dispensations", onClick: onSuiviDispensations }, // suivi dispensations
        { roles: ["GESTIONNAIRE_CAMEC", "ADMIN"], icone: "camion", libelle: "Rentrée des produits", onClick: onRentreeCamec },
        { roles: ["GAS_MOUGHATAA", "GESTIONNAIRE_DRS", "FORMATION_SANITAIRE", "GAS_PROGRAMME_NATIONAL", "AUDITEUR"], icone: "camion", libelle: "Saisie initiale de stock", onClick: onRentreeCamec },
        { roles: ["GESTIONNAIRE_CAMEC", "GESTIONNAIRE_DRS", "GAS_MOUGHATAA", "FORMATION_SANITAIRE"], icone: "liste", libelle: "Inventaire physique", onClick: onInventairePhysique },
        { roles: ["GESTIONNAIRE_CAMEC", "GAS_PROGRAMME_NATIONAL", "GESTIONNAIRE_DRS", "GAS_MOUGHATAA", "FORMATION_SANITAIRE", "ADMIN"], icone: "liste", libelle: "Destructions", onClick: onDestructions },
        // L'action Dispensation (formation sanitaire) est affichee en grande carte en haut du tableau de bord.
        { roles: ["RESPONSABLE_FORMATION_SANITAIRE", "MEDECIN_CHEF_CENTRE"], icone: "camion", libelle: "Bordereaux en attente (consultation)", onClick: onReception },
        { roles: ["FORMATION_SANITAIRE", "GAS_MOUGHATAA", "GESTIONNAIRE_DRS"], icone: "camion", libelle: "Bordereaux à confirmer", onClick: onReception },
        { roles: ["GAS_PROGRAMME_NATIONAL", "AUDITEUR"], icone: "balance", libelle: "Écarts en attente", onClick: onEcarts },
        { roles: ["GAS_MOUGHATAA", "GESTIONNAIRE_DRS", "DIRECTEUR_DRS", "GAS_PROGRAMME_NATIONAL"], icone: "cadenas", libelle: "Verrouiller ma zone", onClick: onVerrouillage },
      ],
    },
    {
      titre: "Offre de service",
      actions: [
        { roles: ["FORMATION_SANITAIRE"], icone: "liste", libelle: "Mes services", onClick: onMesServices },
        { roles: ["RESPONSABLE_FORMATION_SANITAIRE", "MEDECIN_CHEF_MOUGHATAA"], icone: "liste", libelle: "Valider l'offre de services", onClick: onValidationOffre },
        { roles: ["ADMIN", "AUDITEUR", "GAS_PROGRAMME_NATIONAL", "GESTIONNAIRE_DRS", "DIRECTEUR_DRS", "GAS_MOUGHATAA", "MEDECIN_CHEF_MOUGHATAA"], icone: "liste", libelle: "Couverture de l'offre", onClick: onCouvertureOffre }, // couverture offre
        { roles: ["ADMIN", "GAS_PROGRAMME_NATIONAL"], icone: "reglage", libelle: "Configuration de l'offre", onClick: onConfigurationOffre }, // config offre
      ],
    },
    {
      titre: "Compte",
      actions: [
        { roles: utilisateur.role !== "ADMIN" ? [utilisateur.role] : [], icone: "cloche", libelle: "Notifications", onClick: onNotifications },
        { roles: ["ADMIN"], icone: "reglage", libelle: "Administration", onClick: onAdmin },
        { roles: ["ADMIN"], icone: "personnes", libelle: "Activité des DRS", onClick: onJournalEquipe },
        { roles: ["GESTIONNAIRE_DRS"], icone: "personnes", libelle: "Mon équipe", onClick: onEquipe },
        { roles: [utilisateur.role], icone: "graphique", libelle: "Rapports", onClick: onRapports },
        { roles: [utilisateur.role], icone: "cadenas", libelle: "Changer mon mot de passe", onClick: onChangerMotDePasse },
      ],
    },
  ];

  // Depots DRS de Nouakchott : pas de stock, visibilite de la zone seulement.
  const actionsMasqueesDrsNkt = new Set([
    onValidationRequisitions, onMonAxe, onReapprovisionnement, onCorrectionLots,
    onRentreeCamec, onInventairePhysique, onDestructions, onReception, onSuiviRequisitions,
  ]);
  const categories = estDrsNouakchott
    ? categoriesBrutes.map((c) => ({ ...c, actions: c.actions.filter((a) => !actionsMasqueesDrsNkt.has(a.onClick)) }))
    : categoriesBrutes;

  return (
    <div className="dashboard" dir={dir}>
      <header className="dashboard-header">
        <span className="dashboard-header__brand">SYGIMS</span>
        <div className="dashboard-header__user">
          <div className="dashboard-header__identity">
            <span className="dashboard-header__nom">{utilisateur.nomComplet}</span>
            <span className="dashboard-header__role">
              {utilisateur.etablissement ? `${libelleRole} — ${utilisateur.etablissement}` : libelleRole}
            </span>
          </div>
          <SelecteurLangue />
          <button className="dashboard-header__logout" onClick={onLogout}>{t("Déconnexion")}</button>
        </div>
      </header>

      <main className="dashboard-main">
        {!chargement && <h1>{t("Tableau de bord")}</h1>}
        {!chargement && <p className="dashboard-main__subtitle">{t("Vue adaptée à ton rôle :")} {libelleRole}.</p>}

        {chargement ? (
          <p className="dashboard-main__vide">{t("Chargement des données...")}</p>
        ) : (
          <div className="dashboard-grid">
            {sections.map((section, index) => {
              const cible = ciblesRole[index];
              const Composant = cible ? "button" : "div";
              return (
                <Composant
                  className={`dashboard-card${cible ? " dashboard-card--cliquable" : ""}`}
                  key={section.titre}
                  onClick={cible || undefined}
                >
                  <span className="dashboard-card__valeur">{traduireValeur(section.valeur)}</span>
                  <span className="dashboard-card__titre">{t(section.titre)}</span>
                  <span className="dashboard-card__description">{t(section.description)}</span>
                </Composant>
              );
            })}
          </div>
        )}

        {!chargement && utilisateur.role === "FORMATION_SANITAIRE" && (
          <button type="button" className="dashboard-dispensation-hero" onClick={onDispensation}>
            <span className="dashboard-dispensation-hero__icone"><Icone nom="plus" /></span>
            <span className="dashboard-dispensation-hero__texte">
              <span className="dashboard-dispensation-hero__titre">{t("Nouvelle dispensation")}</span>
              <span className="dashboard-dispensation-hero__sous-titre">{t("Enregistrer ce que vous donnez aujourd'hui")}</span>
            </span>
          </button>
        )}
        {!chargement && categories.map((cat) => {
          const actionsVisibles = cat.actions.filter((a) => a.roles.includes(utilisateur.role));
          if (actionsVisibles.length === 0) return null;
          return (
            <section className="dashboard-categorie" key={cat.titre}>
              <h2 className="dashboard-categorie__titre">{t(cat.titre)}</h2>
              <div className="dashboard-categorie__actions">
                {actionsVisibles.map((a) => (
                  <button key={a.libelle} className="dashboard-bouton-action" onClick={a.onClick}>
                    <Icone nom={a.icone} />
                    {t(a.libelle)}
                  </button>
                ))}
              </div>
            </section>
          );
        })}

        {!chargement && sections.length === 0 && utilisateur.role !== "RESPONSABLE_FORMATION_SANITAIRE" && utilisateur.role !== "MEDECIN_CHEF_CENTRE" && (
          <p className="dashboard-main__vide">{t("Aucun contenu défini pour ce rôle pour l'instant.")}</p>
        )}
      </main>
    </div>
  );
}