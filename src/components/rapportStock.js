import { jsPDF } from "jspdf";
import * as XLSX from "xlsx";
import enteteUrl from "../assets/entete-ministere.png";
import piedUrl from "../assets/pied-ministere.png";

const REPUBLIQUE = "République Islamique de Mauritanie";
const DEVISE = "Honneur - Fraternité - Justice";
const MINISTERE = "Ministère de la Santé";
const SYSTEME = "SYGIMS - Gestion des médicaments et des intrants";

const COULEURS = {
  encre: [17, 24, 39],
  gris: [107, 114, 128],
  filet: [209, 213, 219],
  entete: [15, 76, 64],
  zebre: [243, 244, 246],
  total: [229, 231, 235],
  perime: { fond: [254, 226, 226], texte: [153, 27, 27] },
  proche: { fond: [254, 243, 199], texte: [146, 64, 14] },
  ok: { fond: [220, 252, 231], texte: [22, 101, 52] },
};

// Remplace les caracteres que les polices standard du PDF ne savent pas dessiner.
function net(valeur) {
  return String(valeur == null ? "" : valeur)
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u202f\u00a0]/g, " ")
    .replace(/\u2264/g, "<=");
}

function texteDeCellule(brut) {
  if (brut && typeof brut === "object" && !(brut instanceof Date)) return brut.texte;
  return brut;
}

function chargerImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function genererRapportPdf({ titre, perimetre, dateEdition, indicateurs, sections, nomFichier }) {
  const [imgEntete, imgPied] = await Promise.all([chargerImage(enteteUrl), chargerImage(piedUrl)]);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const L = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 15;
  const util = L - 2 * M;
  const bas = H - 25;
  const dateLongue = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  let y = 0;

  function enteteComplet() {
    if (imgEntete) {
      const h = (util * imgEntete.naturalHeight) / imgEntete.naturalWidth;
      doc.addImage(imgEntete, "PNG", M, 8, util, h);
      y = 8 + h + 7;
    } else {
      doc.setTextColor(...COULEURS.encre);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(net(REPUBLIQUE.toUpperCase()), L - M, 14, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.text(net(DEVISE), L - M, 19, { align: "right" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(net(MINISTERE), M, 24);
      y = 36;
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...COULEURS.encre);
    doc.text(net("Nouakchott, le " + dateLongue), L - M, y, { align: "right" });
    y += 14;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13.5);
    doc.setTextColor(...COULEURS.encre);
    const lignesTitre = doc.splitTextToSize(net(String(titre).toUpperCase()), util);
    doc.text(lignesTitre, L / 2, y, { align: "center" });
    y += lignesTitre.length * 6 + 2;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...COULEURS.gris);
    const lignesPerimetre = doc.splitTextToSize(net("Périmètre : " + perimetre), util);
    doc.text(lignesPerimetre, M, y);
    y += lignesPerimetre.length * 4.5 + 5;
  }

  function enteteCourant() {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...COULEURS.gris);
    doc.text(net(MINISTERE + "  |  " + titre), M, 10);
    doc.setDrawColor(...COULEURS.filet);
    doc.line(M, 12, L - M, 12);
    y = 18;
  }

  function nouvellePage() {
    doc.addPage();
    enteteCourant();
  }

  function bandeauIndicateurs() {
    if (!indicateurs || indicateurs.length === 0) return;
    const parRang = 3;
    const ecart = 4;
    const w = (util - ecart * (parRang - 1)) / parRang;
    const h = 16;
    indicateurs.forEach((ind, i) => {
      const x = M + (i % parRang) * (w + ecart);
      const yy = y + Math.floor(i / parRang) * (h + 3);
      doc.setDrawColor(...COULEURS.filet);
      doc.roundedRect(x, yy, w, h, 2, 2, "S");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...COULEURS.gris);
      doc.text(doc.splitTextToSize(net(ind.libelle), w - 6)[0], x + 3, yy + 5.3);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      const couleur =
        ind.ton === "danger" ? COULEURS.perime.texte : ind.ton === "alerte" ? COULEURS.proche.texte : COULEURS.encre;
      doc.setTextColor(...couleur);
      doc.text(net(ind.valeur), x + 3, yy + 12.8);
    });
    const rangs = Math.ceil(indicateurs.length / parRang);
    y += rangs * (h + 3) + 5;
  }

  function tableau(section) {
    const colonnes = section.colonnes;
    const poidsTotal = colonnes.reduce((s, c) => s + (c.poids || 1), 0);
    const largeurs = colonnes.map((c) => (util * (c.poids || 1)) / poidsTotal);
    const pad = 1.8;

    if (y + 26 > bas) nouvellePage();
    if (section.titre) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(...COULEURS.encre);
      doc.text(net(section.titre), M, y);
      y += 5;
    }

    function ligneEntete() {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      const lignesEntete = colonnes.map((c, i) => doc.splitTextToSize(net(c.libelle), largeurs[i] - 2 * pad));
      const nb = Math.max(...lignesEntete.map((l) => l.length));
      const h = Math.max(7.5, nb * 3.6 + 3.4);
      doc.setFillColor(...COULEURS.entete);
      doc.rect(M, y, util, h, "F");
      doc.setTextColor(255, 255, 255);
      let x = M;
      colonnes.forEach((c, i) => {
        if (c.align === "right") doc.text(lignesEntete[i], x + largeurs[i] - pad, y + 4.9, { align: "right" });
        else doc.text(lignesEntete[i], x + pad, y + 4.9);
        x += largeurs[i];
      });
      y += h;
    }

    function ligneDonnees(ligne, index, estTotal) {
      doc.setFont("helvetica", estTotal ? "bold" : "normal");
      doc.setFontSize(8);
      const cellules = colonnes.map((c, i) => {
        const brut = ligne[c.cle];
        const statut = brut && typeof brut === "object" && !(brut instanceof Date) ? brut.statut : null;
        const texte = net(texteDeCellule(brut));
        return { texte, statut, lignes: doc.splitTextToSize(texte, largeurs[i] - 2 * pad) };
      });
      const nb = Math.max(...cellules.map((c) => c.lignes.length));
      const h = Math.max(7, nb * 3.6 + 3.4);
      if (y + h > bas) {
        nouvellePage();
        ligneEntete();
        doc.setFont("helvetica", estTotal ? "bold" : "normal");
        doc.setFontSize(8);
      }
      if (estTotal) {
        doc.setFillColor(...COULEURS.total);
        doc.rect(M, y, util, h, "F");
      } else if (index % 2 === 1) {
        doc.setFillColor(...COULEURS.zebre);
        doc.rect(M, y, util, h, "F");
      }
      doc.setTextColor(...COULEURS.encre);
      let x = M;
      cellules.forEach((c, i) => {
        const col = colonnes[i];
        if (c.statut && COULEURS[c.statut]) {
          const w = Math.min(largeurs[i] - 2 * pad, doc.getTextWidth(c.texte) + 4.5);
          doc.setFillColor(...COULEURS[c.statut].fond);
          doc.roundedRect(x + pad, y + (h - 5) / 2, w, 5, 2.5, 2.5, "F");
          doc.setTextColor(...COULEURS[c.statut].texte);
          doc.text(c.texte, x + pad + 2.2, y + h / 2 + 1);
          doc.setTextColor(...COULEURS.encre);
        } else if (col.align === "right") {
          doc.text(c.lignes, x + largeurs[i] - pad, y + 4.7, { align: "right" });
        } else {
          doc.text(c.lignes, x + pad, y + 4.7);
        }
        x += largeurs[i];
      });
      doc.setDrawColor(...COULEURS.filet);
      doc.line(M, y + h, M + util, y + h);
      y += h;
    }

    if (!section.lignes || section.lignes.length === 0) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(9.5);
      doc.setTextColor(...COULEURS.gris);
      doc.text(net("Aucune donnée dans ce périmètre."), M, y + 4);
      y += 10;
      return;
    }

    ligneEntete();
    section.lignes.forEach((ligne, index) => ligneDonnees(ligne, index, false));
    if (section.pied) ligneDonnees(section.pied, 0, true);
    y += 8;
  }

  enteteComplet();
  bandeauIndicateurs();
  sections.forEach((section) => tableau(section));

  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.3);
    doc.line(M, H - 20, L - M, H - 20);
    doc.setLineWidth(0.2);
    if (imgPied) {
      const w = 62;
      const h = (w * imgPied.naturalHeight) / imgPied.naturalWidth;
      doc.addImage(imgPied, "PNG", (L - w) / 2, H - 19, w, h);
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...COULEURS.encre);
      doc.text("Nouakchott - Mauritanie   www.sante.gov.mr", L / 2, H - 14, { align: "center" });
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COULEURS.gris);
    doc.text(net("SYGIMS - Édité le " + dateEdition), M, H - 6);
    doc.text(`Page ${p} / ${total}`, L - M, H - 6, { align: "right" });
  }

  doc.save(nomFichier + ".pdf");
}

function nomFeuille(titre, dejaPris) {
  let nom = String(titre || "Feuille").replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Feuille";
  let essai = nom;
  let n = 2;
  while (dejaPris.has(essai)) {
    const suffixe = " (" + n + ")";
    essai = nom.slice(0, 31 - suffixe.length) + suffixe;
    n += 1;
  }
  dejaPris.add(essai);
  return essai;
}

export function genererRapportExcel({ titre, perimetre, dateEdition, indicateurs, sections, nomFichier }) {
  const classeur = XLSX.utils.book_new();
  const noms = new Set();

  const synthese = [
    [REPUBLIQUE],
    [DEVISE],
    [MINISTERE],
    [SYSTEME],
    [],
    [titre],
    ["Périmètre : " + perimetre],
    ["Édité le " + dateEdition],
    [],
  ];
  if (indicateurs && indicateurs.length > 0) {
    synthese.push(["Indicateur", "Valeur"]);
    indicateurs.forEach((i) => synthese.push([i.libelle, i.brut !== undefined ? i.brut : i.valeur]));
  }
  const feuilleSynthese = XLSX.utils.aoa_to_sheet(synthese);
  feuilleSynthese["!cols"] = [{ wch: 46 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(classeur, feuilleSynthese, nomFeuille("Synthèse", noms));

  sections.forEach((section) => {
    const colonnes = section.colonnes;
    const entete = colonnes.map((c) => c.libelle);
    const donnees = (section.lignes || []).map((ligne) =>
      colonnes.map((c) => {
        const brut = ligne[c.cle];
        if (brut && typeof brut === "object" && !(brut instanceof Date)) {
          return brut.brut !== undefined ? brut.brut : brut.texte;
        }
        return brut == null ? "" : brut;
      })
    );
    const lignesFeuille = [
      [MINISTERE + " - " + (section.titre || titre)],
      ["Périmètre : " + perimetre],
      ["Édité le " + dateEdition],
      [],
      entete,
      ...donnees,
    ];
    if (section.pied) {
      lignesFeuille.push(
        colonnes.map((c) => {
          const brut = section.pied[c.cle];
          return brut == null ? "" : texteDeCellule(brut);
        })
      );
    }
    const feuille = XLSX.utils.aoa_to_sheet(lignesFeuille, { cellDates: true });

    Object.keys(feuille).forEach((adresse) => {
      if (adresse[0] !== "!" && feuille[adresse].t === "d") feuille[adresse].z = "dd/mm/yyyy";
    });

    feuille["!cols"] = colonnes.map((c, i) => {
      let max = String(c.libelle).length;
      donnees.forEach((ligne) => {
        const v = ligne[i];
        const longueur = v instanceof Date ? 10 : String(v == null ? "" : v).length;
        if (longueur > max) max = longueur;
      });
      return { wch: Math.min(60, max + 3) };
    });

    if (donnees.length > 0) {
      feuille["!autofilter"] = {
        ref: XLSX.utils.encode_range({ s: { r: 4, c: 0 }, e: { r: 4 + donnees.length, c: colonnes.length - 1 } }),
      };
    }
    XLSX.utils.book_append_sheet(classeur, feuille, nomFeuille(section.titre, noms));
  });

  XLSX.writeFile(classeur, nomFichier + ".xlsx");
}