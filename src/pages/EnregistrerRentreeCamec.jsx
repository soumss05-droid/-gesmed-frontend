import { useEffect, useRef, useState } from "react";
import "./EnregistrerRentreeCamec.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

const champVide = {
  produitId: "",
  numeroLot: "",
  datePeremption: "",
  quantite: "",
  dateReception: new Date().toISOString().slice(0, 10),
  fournisseur: "",
  prixUnitaire: "",
  note: "",
};

// Rôles pour qui cet écran reste la "rentrée CAMEC" classique — tous les
// autres (GAS_MOUGHATAA, GESTIONNAIRE_DRS, FORMATION_SANITAIRE) l'utilisent
// pour leur SAISIE INITIALE de stock, qui sera ensuite verrouillée via le
// système de verrouillage (voir Verrouillage.jsx / verrouillage.controller.js).
const ROLES_RENTREE_CAMEC = ["GESTIONNAIRE_CAMEC", "ADMIN"];

// Tri alphabétique des produits (sans tenir compte des accents ni des majuscules).
function comparerProduits(a, b) {
  return String(a.nom || "").localeCompare(String(b.nom || ""), "fr", { sensitivity: "base" });
}

// Pour la recherche : sans accents ni majuscules.
function normaliser(texte) {
  return String(texte || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export default function EnregistrerRentreeCamec({ session, onRetour }) {
  const role = session?.utilisateur?.role;
  const estSaisieInitiale = role && !ROLES_RENTREE_CAMEC.includes(role);
  const saisieALaCamec = role === "GAS_PROGRAMME_NATIONAL" || role === "AUDITEUR";
  const titre = saisieALaCamec ? "Saisie initiale de stock \u2014 CAMEC" : estSaisieInitiale ? "Saisie initiale de stock" : "Rentrée de produits — CAMEC";

  const [produits, setProduits] = useState([]);
  const [programmes, setProgrammes] = useState([]);
  const [chargementProduits, setChargementProduits] = useState(true);
  const [erreur, setErreur] = useState(null);
  const [message, setMessage] = useState(null);
  const [enCours, setEnCours] = useState(false);

  const [form, setForm] = useState(champVide);
  const [erreursChamps, setErreursChamps] = useState({});

  const [filtreProgramme, setFiltreProgramme] = useState("");
  const [filtreCategorie, setFiltreCategorie] = useState("");
  const [rechercheProduit, setRechercheProduit] = useState("");

  const [afficherNouveauProduit, setAfficherNouveauProduit] = useState(false);
  const [nouveauProduit, setNouveauProduit] = useState({
    nom: "",
    forme: "",
    unite: "",
    programmeId: "",
  });
  const [erreurNouveauProduit, setErreurNouveauProduit] = useState(null);
  const [creationEnCours, setCreationEnCours] = useState(false);
  const [suggestionsLots, setSuggestionsLots] = useState([]);
  const minuterieLots = useRef(null);

  async function chargerProduits() {
    setChargementProduits(true);
    try {
      const token = localStorage.getItem("SYGIMS_token");
      const res = await fetch(`${API_URL}/produits`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erreur || "Impossible de charger les produits.");
      setProduits(data);
    } catch (err) {
      setErreur(err.message || "Connexion instable, réessayez.");
    } finally {
      setChargementProduits(false);
    }
  }

  async function chargerProgrammes() {
    try {
      const token = localStorage.getItem("SYGIMS_token");
      const res = await fetch(`${API_URL}/produits/programmes`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) setProgrammes(data);
    } catch {
      // silencieux : le sélecteur restera vide, l'erreur apparaîtra
      // naturellement si l'utilisateur tente de créer un produit sans
      // programme disponible
    }
  }

  useEffect(() => {
    chargerProduits();
    chargerProgrammes();
  }, []);

  // Saisie du numero de lot : majuscules, espaces nettoyes, suggestions des lots deja connus.
  function saisirNumeroLot(valeur) {
    const maj = valeur.toUpperCase().replace(/\s+/g, " ").replace(/^\s+/, "");
    majChamp("numeroLot", maj);
    clearTimeout(minuterieLots.current);
    if (maj.trim().length < 2) {
      setSuggestionsLots([]);
      return;
    }
    minuterieLots.current = setTimeout(async () => {
      try {
        const token = localStorage.getItem("SYGIMS_token");
        const res = await fetch(API_URL + "/stocks/lots-connus?q=" + encodeURIComponent(maj.trim()), {
          headers: { Authorization: "Bearer " + token },
        });
        const data = await res.json();
        setSuggestionsLots(res.ok && Array.isArray(data) ? data : []);
      } catch (err) {
        setSuggestionsLots([]);
      }
    }, 250);
  }

  // Choix d'un lot deja connu : reprend le numero, le produit et la date de peremption.
  function choisirLotConnu(lot) {
    setForm((prev) => ({
      ...prev,
      numeroLot: lot.numeroLot,
      produitId: lot.produitId,
      datePeremption: lot.datePeremption,
    }));
    setErreursChamps((e) => ({ ...e, numeroLot: undefined, produitId: undefined, datePeremption: undefined }));
    setSuggestionsLots([]);
  }

  function majChamp(champ, valeur) {
    setForm((prev) => ({ ...prev, [champ]: valeur }));
    setErreursChamps((e) => ({ ...e, [champ]: undefined }));
  }

  function majNouveauProduit(champ, valeur) {
    setNouveauProduit((prev) => ({ ...prev, [champ]: valeur }));
  }

  function validerChamps() {
    const e = {};
    if (!form.produitId) e.produitId = "Choisis un produit.";
    if (!form.numeroLot.trim()) e.numeroLot = "Le numéro de lot est requis.";
    if (!form.datePeremption) e.datePeremption = "La date de péremption est requise.";
    if (!form.quantite || Number(form.quantite) <= 0) e.quantite = "Indique une quantité supérieure à 0.";
    if (!form.dateReception) e.dateReception = "La date de réception est requise.";
    // Le prix doit être renseigné ; 0 reste valide (produit reçu en don, par exemple).
    if (String(form.prixUnitaire).trim() === "" || !Number.isFinite(Number(form.prixUnitaire)) || Number(form.prixUnitaire) < 0) {
      e.prixUnitaire = "Indique le prix unitaire (0 si gratuit).";
    }
    return e;
  }

  // Détection de produits au nom proche déjà existants, pour éviter les
  // doublons de catalogue sans bloquer la création (certains cas — formes
  // différentes du même principe actif — restent légitimes).
  function nomsSimilaires(nom) {
    const saisie = nom.trim().toLowerCase();
    if (saisie.length < 3) return [];
    return produits.filter((p) => {
      const existant = p.nom.trim().toLowerCase();
      return existant.includes(saisie) || saisie.includes(existant);
    });
  }

  async function creerNouveauProduit(e) {
    e.preventDefault();
    setErreurNouveauProduit(null);
    setMessage(null);

    if (!nouveauProduit.nom.trim() || !nouveauProduit.programmeId) {
      setErreurNouveauProduit("Nom et programme sont requis.");
      return;
    }

    setCreationEnCours(true);
    try {
      const token = localStorage.getItem("SYGIMS_token");
      const res = await fetch(`${API_URL}/produits`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          nom: nouveauProduit.nom.trim(),
          forme: nouveauProduit.forme || undefined,
          unite: nouveauProduit.unite || undefined,
          programmeId: nouveauProduit.programmeId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erreur || "La création du produit a échoué.");

      setProduits((prev) => [...prev, { ...data, programmeId: data.programmeId ?? nouveauProduit.programmeId }]);
      majChamp("produitId", data.id);
      setAfficherNouveauProduit(false);
      setNouveauProduit({ nom: "", forme: "", unite: "", programmeId: "" });
      setMessage("Produit créé et sélectionné.");
    } catch (err) {
      setErreurNouveauProduit(err.message || "Connexion instable, réessayez.");
    } finally {
      setCreationEnCours(false);
    }
  }

  async function enregistrerRentree(e) {
    e.preventDefault();
    setErreur(null);
    setMessage(null);

    const erreursTrouvees = validerChamps();
    setErreursChamps(erreursTrouvees);
    if (Object.keys(erreursTrouvees).length > 0) return;

    setEnCours(true);
    try {
      const token = localStorage.getItem("SYGIMS_token");
      const res = await fetch(`${API_URL}/stocks/entree`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          produitId: form.produitId,
          numeroLot: form.numeroLot.trim(),
          datePeremption: form.datePeremption,
          quantite: Number(form.quantite),
          dateReception: form.dateReception,
          fournisseur: form.fournisseur || undefined,
          prixUnitaire: Number(form.prixUnitaire),
          note: form.note || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erreur || "L'enregistrement de la rentrée a échoué.");

      const produit = produits.find((p) => p.id === form.produitId);
      setMessage(
        `Rentrée enregistrée : lot ${form.numeroLot.trim()} (${form.quantite} unité(s) de ${produit?.nom ?? "ce produit"}).`
      );
      setForm(champVide);
      setErreursChamps({});
    } catch (err) {
      setErreur(err.message || "Connexion instable, réessayez.");
    } finally {
      setEnCours(false);
    }
  }

  const similaires = nomsSimilaires(nouveauProduit.nom);

  // Produits proposés dans la liste : filtre par programme et recherche par
  // nom. Le produit déjà choisi reste toujours présent pour ne pas perdre la
  // sélection quand on change de filtre.
  // Categories proposees dans le filtre : celles du programme choisi (ou de tous).
  const categoriesDisponibles = Array.from(
    new Set(
      produits
        .filter((p) => !filtreProgramme || p.programmeId === filtreProgramme)
        .map((p) => p.categorie)
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b, "fr"));

  const termeProduit = normaliser(rechercheProduit.trim());
  const produitsFiltres = produits.filter((p) => {
    if (p.id === form.produitId) return true;
    if (filtreProgramme && p.programmeId !== filtreProgramme) return false;
    if (filtreCategorie && (p.categorie || "") !== filtreCategorie) return false;
    if (termeProduit && !normaliser(`${p.nom} ${p.forme || ""}`).includes(termeProduit)) return false;
    return true;
  });

  // Produits regroupés par programme pour la liste déroulante. Les produits
  // dont le programme est inconnu vont dans "Autres produits" ; si aucun
  // programme n'est reconnu, la liste reste plate comme avant.
  const groupesProduits = programmes
    .flatMap((prog) => {
      const duProgramme = produitsFiltres.filter((p) => p.programmeId === prog.id).sort(comparerProduits);
      const categories = Array.from(new Set(duProgramme.map((p) => p.categorie || ""))).sort((a, b) => {
        if (a === "") return 1;
        if (b === "") return -1;
        return a.localeCompare(b, "fr");
      });
      return categories.map((cat) => ({
        id: prog.id + "|" + cat,
        nom: cat ? prog.nom + " — " + cat : prog.nom,
        items: duProgramme.filter((p) => (p.categorie || "") === cat),
      }));
    })
    .filter((g) => g.items.length > 0);
  const produitsSansGroupe = produitsFiltres
    .filter((p) => !programmes.some((prog) => prog.id === p.programmeId))
    .sort(comparerProduits);

  function optionProduit(p) {
    return (
      <option key={p.id} value={p.id}>
        {p.nom} {p.forme ? `— ${p.forme}` : ""}
      </option>
    );
  }

  return (
    <div className="rentree-page">
      <header className="rentree-header">
        <button className="rentree-retour" onClick={onRetour}>← Retour</button>
        <h1>{titre}</h1>
      </header>

      {saisieALaCamec && (
        <p className="rentree-note-saisie-initiale">
          {"Cette saisie enregistre le stock initial de la CAMEC."}
          {role === "GAS_PROGRAMME_NATIONAL" ? " Seuls les produits de votre programme sont accept\u00e9s." : ""}
        </p>
      )}
      {estSaisieInitiale && !saisieALaCamec && (
        <p className="rentree-note-saisie-initiale">
          Cette saisie sert à initialiser le stock de ton établissement. Une fois la dotation de départ terminée,
          ta zone pourra être verrouillée : les entrées suivantes passeront alors par le circuit réquisition / bordereau de livraison.
        </p>
      )}

      {erreur && <p className="rentree-erreur" role="alert">{erreur}</p>}
      {message && <p className="rentree-message">{message}</p>}

      {chargementProduits ? (
        <p>Chargement des produits...</p>
      ) : (
        <form className="rentree-formulaire" onSubmit={enregistrerRentree}>
          <div className="rentree-champ">
            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginBottom: "8px" }}>
              <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                <label>Programme</label>
                <select
                  value={filtreProgramme}
                  onChange={(e) => {
                    setFiltreProgramme(e.target.value);
                    setFiltreCategorie("");
                  }}
                  aria-label="Filtrer les produits par programme"
                >
                  <option value="">Tous les programmes</option>
                  {programmes.map((prog) => (
                    <option key={prog.id} value={prog.id}>{prog.nom}</option>
                  ))}
                </select>
              </div>
              <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                <label>Catégorie</label>
                <select
                  value={filtreCategorie}
                  onChange={(e) => setFiltreCategorie(e.target.value)}
                  aria-label="Filtrer les produits par catégorie"
                >
                  <option value="">Toutes les catégories</option>
                  {categoriesDisponibles.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                <label>Rechercher un produit</label>
                <input
                  type="search"
                  name="recherche-produit"
                  autoComplete="off"
                  placeholder="ex. tdr, arte..."
                  value={rechercheProduit}
                  onChange={(e) => setRechercheProduit(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.preventDefault();
                  }}
                />
              </div>
            </div>

            <label>
              Produit <span className="rentree-obligatoire">*</span>
            </label>
            <select
              value={form.produitId}
              onChange={(e) => majChamp("produitId", e.target.value)}
              className={erreursChamps.produitId ? "rentree-input-erreur" : ""}
            >
              <option value="">-- Sélectionner un produit --</option>
              {produitsFiltres.length === 0 && <option disabled>Aucun produit ne correspond</option>}
              {groupesProduits.length === 0
                ? produitsSansGroupe.map(optionProduit)
                : (
                  <>
                    {groupesProduits.map((g) => (
                      <optgroup key={g.id} label={g.nom}>
                        {g.items.map(optionProduit)}
                      </optgroup>
                    ))}
                    {produitsSansGroupe.length > 0 && (
                      <optgroup label="Autres produits">
                        {produitsSansGroupe.map(optionProduit)}
                      </optgroup>
                    )}
                  </>
                )}
            </select>
            <small style={{ display: "block", marginTop: "4px" }}>
              {produitsFiltres.length} produit(s) affiché(s) sur {produits.length}
            </small>
            {erreursChamps.produitId && <p className="rentree-erreur-champ">{erreursChamps.produitId}</p>}

            <button
              type="button"
              className="rentree-lien-nouveau-produit"
              style={estSaisieInitiale ? { display: "none" } : undefined}
              onClick={() => setAfficherNouveauProduit((v) => !v)}
            >
              {afficherNouveauProduit ? "Annuler la création" : "Produit introuvable ? + Créer un nouveau produit"}
            </button>
          </div>

          {afficherNouveauProduit && (
            <div className="rentree-panneau-nouveau-produit">
              <h2>Créer un nouveau produit</h2>
              {erreurNouveauProduit && <p className="rentree-erreur-champ">{erreurNouveauProduit}</p>}
              <div className="rentree-grille">
                <div className="rentree-champ">
                  <label>Nom <span className="rentree-obligatoire">*</span></label>
                  <input
                    type="text"
                    value={nouveauProduit.nom}
                    onChange={(e) => majNouveauProduit("nom", e.target.value)}
                    placeholder="ex. Doliprane 500mg"
                  />
                  {similaires.length > 0 && (
                    <p className="rentree-erreur-champ">
                      ⚠ Produit(s) proche(s) déjà existant(s) : {similaires.map((p) => p.nom).join(", ")}
                    </p>
                  )}
                </div>
                <div className="rentree-champ">
                  <label>Programme <span className="rentree-obligatoire">*</span></label>
                  <select
                    value={nouveauProduit.programmeId}
                    onChange={(e) => majNouveauProduit("programmeId", e.target.value)}
                  >
                    <option value="">-- Sélectionner un programme --</option>
                    {programmes.map((prog) => (
                      <option key={prog.id} value={prog.id}>{prog.nom}</option>
                    ))}
                  </select>
                </div>
                <div className="rentree-champ">
                  <label>Forme</label>
                  <input
                    type="text"
                    value={nouveauProduit.forme}
                    onChange={(e) => majNouveauProduit("forme", e.target.value)}
                    placeholder="ex. Comprimé, Sirop..."
                  />
                </div>
                <div className="rentree-champ">
                  <label>Unité</label>
                  <input
                    type="text"
                    value={nouveauProduit.unite}
                    onChange={(e) => majNouveauProduit("unite", e.target.value)}
                    placeholder="ex. boîte, flacon..."
                  />
                </div>
              </div>
              <div className="rentree-actions">
                <button
                  type="button"
                  className="rentree-bouton"
                  disabled={creationEnCours || !nouveauProduit.nom.trim() || !nouveauProduit.programmeId}
                  onClick={creerNouveauProduit}
                >
                  {creationEnCours ? "Création..." : "Créer le produit"}
                </button>
              </div>
            </div>
          )}

          <div className="rentree-grille">
            <div className="rentree-champ">
              <label>
                Numéro de lot <span className="rentree-obligatoire">*</span>
              </label>
              <input
                type="text"
                value={form.numeroLot}
                onChange={(e) => saisirNumeroLot(e.target.value)}
                autoComplete="off"
                placeholder="ex. L-2026-0913"
                className={erreursChamps.numeroLot ? "rentree-input-erreur" : ""}
              />
              {form.numeroLot.trim().length >= 2 && suggestionsLots.length > 0 && (
                <ul
                  style={{
                    listStyle: "none",
                    margin: "4px 0 0",
                    padding: 0,
                    border: "1px solid #cbd5d1",
                    borderRadius: 6,
                    background: "#fff",
                    maxHeight: 220,
                    overflowY: "auto",
                  }}
                >
                  <li style={{ padding: "6px 10px", fontSize: 12, color: "#4b5b57", background: "#f1f5f4" }}>
                    {"Lots d\u00e9j\u00e0 connus \u2014 cliquez pour reprendre le produit et la p\u00e9remption"}
                  </li>
                  {suggestionsLots.map((l) => (
                    <li key={l.numeroLot + "|" + l.produitId}>
                      <button
                        type="button"
                        onClick={() => choisirLotConnu(l)}
                        style={{
                          display: "block",
                          width: "100%",
                          textAlign: "left",
                          padding: "8px 10px",
                          border: "none",
                          background: "transparent",
                          cursor: "pointer",
                          fontSize: 14,
                        }}
                      >
                        <strong>{l.numeroLot}</strong>
                        {" \u2014 "}
                        {l.produitNom}
                        {" \u2014 p\u00e9remption "}
                        {l.datePeremption.split("-").reverse().join("/")}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {erreursChamps.numeroLot && <p className="rentree-erreur-champ">{erreursChamps.numeroLot}</p>}
            </div>

            <div className="rentree-champ">
              <label>
                Date de péremption <span className="rentree-obligatoire">*</span>
              </label>
              <input
                type="date"
                value={form.datePeremption}
                onChange={(e) => majChamp("datePeremption", e.target.value)}
                className={erreursChamps.datePeremption ? "rentree-input-erreur" : ""}
              />
              {erreursChamps.datePeremption && (
                <p className="rentree-erreur-champ">{erreursChamps.datePeremption}</p>
              )}
            </div>

            <div className="rentree-champ">
              <label>
                Quantité reçue <span className="rentree-obligatoire">*</span>
              </label>
              <input
                type="number"
                min="1"
                value={form.quantite}
                onChange={(e) => majChamp("quantite", e.target.value)}
                placeholder="ex. 500"
                className={erreursChamps.quantite ? "rentree-input-erreur" : ""}
              />
              {erreursChamps.quantite && <p className="rentree-erreur-champ">{erreursChamps.quantite}</p>}
            </div>

            <div className="rentree-champ">
              <label>
                Date de réception <span className="rentree-obligatoire">*</span>
              </label>
              <input
                type="date"
                value={form.dateReception}
                onChange={(e) => majChamp("dateReception", e.target.value)}
                className={erreursChamps.dateReception ? "rentree-input-erreur" : ""}
              />
              {erreursChamps.dateReception && (
                <p className="rentree-erreur-champ">{erreursChamps.dateReception}</p>
              )}
            </div>

            <div className="rentree-champ">
              <label>Fournisseur</label>
              <input
                type="text"
                value={form.fournisseur}
                onChange={(e) => majChamp("fournisseur", e.target.value)}
                placeholder="Optionnel"
              />
            </div>

            <div className="rentree-champ">
              <label>
                Prix unitaire (MRU) <span className="rentree-obligatoire">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.prixUnitaire}
                onChange={(e) => majChamp("prixUnitaire", e.target.value)}
                placeholder="ex. 1500 (0 si gratuit)"
                className={erreursChamps.prixUnitaire ? "rentree-input-erreur" : ""}
              />
              {erreursChamps.prixUnitaire && <p className="rentree-erreur-champ">{erreursChamps.prixUnitaire}</p>}
            </div>
          </div>

          <div className="rentree-champ">
            <label>Note</label>
            <textarea
              value={form.note}
              onChange={(e) => majChamp("note", e.target.value)}
              placeholder="Optionnel — commentaire sur cette réception"
              rows={3}
            />
          </div>

          <div className="rentree-actions">
            <button
              type="button"
              className="rentree-bouton-secondaire"
              onClick={() => {
                setForm(champVide);
                setErreursChamps({});
              }}
            >
              Réinitialiser
            </button>
            <button type="submit" className="rentree-bouton" disabled={enCours}>
              {enCours ? "..." : "Enregistrer le lot"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}