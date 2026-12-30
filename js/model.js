// Calculs : dates d'Istanbul, prix, trajets, budget. Aucun accès au DOM.
import { lire } from './store.js';
import * as H from './horaires.js';

let trip;
let lieux, tarifs, liaisons;

/** Espaces insécables devant « : ; ? ! » et dans les guillemets, pour tous les textes du fichier. */
export function typographier(x) {
  if (typeof x === 'string') return x.replace(/ ([:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
  if (Array.isArray(x)) return x.map(typographier);
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typographier(v)]));
  return x;
}

export function initialiser(donnees) {
  trip = typographier(donnees);
  lieux = new Map(trip.lieux.map((l) => [l.id, l]));
  tarifs = new Map(trip.tarifs.map((t) => [t.id, t]));
  liaisons = new Map(trip.liaisons.map((l) => [l.id, l]));
}
export const donnees = () => trip;

// ---------- Dates ----------
// « Heure murale » : un instant est un nombre de minutes, lu comme si Istanbul était en UTC.

const MIN = 60_000;
let decalageTest = 0;

/** Pour essayer l'app à une autre date : ?date=2026-12-31T18:00 (heure d'Istanbul). */
export function simulerDate(iso) {
  const t = Date.parse(`${iso.length === 10 ? `${iso}T12:00` : iso}:00Z`);
  if (Number.isNaN(t)) return false;
  decalageTest = t / MIN - (Date.now() / MIN + trip.config.decalageUtcHeures * 60);
  return true;
}
export const dateSimulee = () => decalageTest !== 0;

export const maintenant = () => Date.now() / MIN + trip.config.decalageUtcHeures * 60 + decalageTest;
export const dateDe = (minutes) => new Date(minutes * MIN).toISOString().slice(0, 10);
export const aujourdhui = () => dateDe(maintenant());
const minuit = (date) => Date.parse(`${date}T00:00:00Z`) / MIN;
export const enMinutes = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const enHeure = (minutes) => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** 'avant', 'pendant' ou 'apres' le voyage. */
export function phase() {
  const d = aujourdhui();
  if (d < trip.config.debut) return 'avant';
  return d > trip.config.fin ? 'apres' : 'pendant';
}

/** Instant d'une étape ou d'un départ. « nuit » : après minuit, mais rattaché au jour précédent. */
export const instant = (date, heure, nuit) => minuit(date) + enMinutes(heure) + (nuit ? 1440 : 0);
export const debutEtape = (e) => instant(e.jour, e.heure, e.nuit);
export const finEtape = (e) => debutEtape(e) + (e.duree ?? 0);

// ---------- Lieux ----------

export function lieu(id) {
  if (id === '@aeroport') id = trip.config.aeroport.lieu;
  return lieux.get(id) ?? null;
}

export function lienItineraire(l, mode = 'transit') {
  const p = new URLSearchParams({ api: '1', destination: l.maps ?? `${l.lat},${l.lon}`, travelmode: mode });
  return `https://www.google.com/maps/dir/?${p}`;
}

// ---------- Prix ----------

export const taux = () => lire().taux ?? trip.config.taux.tryParEur;
export const versEur = (montant, devise) => (devise === 'EUR' ? montant : montant / taux());
export const versTry = (montant, devise) => (devise === 'TRY' ? montant : montant * taux());

const GRAVITE = { verifie: 0, estime: 1, a_verifier: 2 };
const pire = (statuts) => statuts.reduce((a, b) => (GRAVITE[b] > GRAVITE[a] ? b : a), 'verifie');

/** Coût pour le groupe, dans la devise d'origine et en euros. */
export function cout(prix) {
  if (!prix) return { eur: 0, montant: 0, devise: 'TRY', inconnu: false, statut: null };
  if (prix.montant === null) return { eur: 0, montant: null, devise: prix.devise, inconnu: true, statut: prix.statut };
  const montant = prix.montant * (prix.par === 'personne' ? trip.config.voyageurs : 1);
  return { eur: versEur(montant, prix.devise), montant, devise: prix.devise, inconnu: false, statut: prix.statut };
}

export function prixTaxi(km, idVehicule = 'jaune') {
  const v = trip.taxi.vehicules.find((x) => x.id === idVehicule);
  const bas = Math.max(v.minimum, v.base + v.parKm * km);
  return { bas, haut: bas * trip.taxi.majorationHaute };
}

export function prixPoste(p) { return p.prix ?? tarifs.get(p.tarif); }

function prixSegment(s) {
  if (s.prix) return s.prix;
  if (s.tarif) return tarifs.get(s.tarif);
  if (s.km != null) return { montant: prixTaxi(s.km).bas, devise: 'TRY', par: 'groupe', statut: trip.taxi.statut };
  return null;
}

function detaillerMode(m, inverse, notes) {
  let segments = m.segments.map((s) => (inverse ? { ...s, de: s.vers, vers: s.de, via: s.via && [...s.via].reverse() } : s));
  if (inverse) segments = segments.reverse();
  const couts = segments.map((s) => cout(prixSegment(s)));
  const payants = couts.filter((c) => c.statut);
  const taxi = segments.find((s) => s.mode === 'taxi');
  return {
    id: m.id,
    nom: m.nom,
    notes: [m.note, notes?.[m.id]].filter(Boolean),
    segments: segments.map((s, i) => ({ ...s, cout: couts[i] })),
    lignes: [...new Set(segments.map((s) => s.ligne).filter(Boolean))],
    duree: total(segments),
    eur: couts.reduce((t, c) => t + c.eur, 0),
    livres: couts.reduce((t, c) => t + (c.inconnu ? 0 : versTry(c.montant, c.devise)), 0),
    inconnu: couts.some((c) => c.inconnu),
    gratuit: payants.length === 0,
    statut: payants.length ? pire(payants.map((c) => c.statut)) : null,
    fourchette: taxi?.km != null ? prixTaxi(taxi.km) : null,
    principal: (segments.find((s) => s.mode !== 'marche') ?? segments[0]).mode,
  };
}

const total = (segments) => segments.reduce((t, s) => t + (s.attente ?? 0) + (s.duree ?? 0), 0);

/** Les bateaux sont rares : on part pour un vrai bateau, le dernier qui arrive à l'heure (10 min de marge). */
function calerSurBateau(m, but) {
  const i = m.segments.findIndex((s) => s.mode === 'bateau' && s.ligne);
  if (i < 0 || !H.disponibles()) return null;
  const s = m.segments[i];
  const l = H.ligne(s.ligne);
  const t = l?.tableaux[H.rangTableau(l, s.de, s.vers)];
  if (!t) return null;
  const limite = but - total(m.segments.slice(i)) + 10;
  const bateau = H.passages(t, limite - 100, 20).filter((p) => p.instant <= limite).at(-1);
  return bateau ? { quitter: bateau.instant - total(m.segments.slice(0, i)) } : { aucun: true };
}

/** Trajet d'arrivée d'une étape : modes possibles, mode conseillé, mode choisi. */
export function trajet(e) {
  const t = e.trajet;
  const l = t && liaisons.get(t.liaison);
  if (!l) return null;
  const inverse = t.sens === 'retour';
  // Certains itinéraires n'existent que dans un sens : le 50E ne dessert pas le métro Haliç au retour.
  const modes = l.modes.filter((m) => !m.sens || (m.sens === 'retour') === inverse).map((m) => detaillerMode(m, inverse, t.notesModes));
  const conseil = modes.find((m) => m.id === t.mode) ?? modes[0];
  const choisi = modes.find((m) => m.id === lire().modes[e.id]) ?? conseil;
  // L'heure de départ de trip.json vaut pour le mode conseillé. Pour un autre mode,
  // on la déduit de l'heure de l'étape et de la durée estimée.
  const prevu = Boolean(t.depart) && choisi === conseil;
  const marche = choisi.segments.length > 1 && choisi.segments[0].mode === 'marche' ? choisi.segments[0].duree : 0;
  const cale = prevu ? null : calerSurBateau(choisi, debutEtape(e));
  const quitterInstant = cale?.quitter ?? (prevu
    ? instant(e.jour, t.depart, t.nuit) - marche
    : Math.floor((debutEtape(e) - choisi.duree) / 5) * 5);
  return {
    modes, conseil, choisi,
    categorie: l.categorie,
    de: inverse ? l.nomB : l.nomA,
    vers: inverse ? l.nomA : l.nomB,
    depart: prevu ? t.depart : null,
    quitter: enHeure(quitterInstant),
    quitterInstant,
    arrivee: enHeure(quitterInstant + choisi.duree),
    sansBateau: Boolean(cale?.aucun),
    aVerifier: prevu && t.horaireStatut === 'a_verifier',
  };
}

export const toutesLiaisons = () => trip.liaisons.flatMap((l) => [
  { valeur: `${l.id}|aller`, nom: `${l.nomA} → ${l.nomB}` },
  { valeur: `${l.id}|retour`, nom: `${l.nomB} → ${l.nomA}` },
]);

// ---------- Étapes ----------

/** Toutes les étapes (trip.json + modifications), triées par heure. */
export function etapes() {
  const s = lire();
  const liste = [];
  for (const j of trip.jours) for (const e of j.etapes) {
    if (!s.supprimees[e.id]) liste.push({ jour: j.date, ...e, ...s.etapes[e.id], id: e.id });
  }
  for (const [id, e] of Object.entries(s.etapes)) {
    if (e.ajout && !s.supprimees[id]) liste.push({ type: 'visite', duree: null, ...e, id });
  }
  const datesConnues = new Set(trip.jours.map((j) => j.date));
  return liste.filter((e) => datesConnues.has(e.jour)).sort((a, b) => debutEtape(a) - debutEtape(b));
}

export const etape = (id) => etapes().find((e) => e.id === id) ?? null;
export const etapesDu = (date) => etapes().filter((e) => e.jour === date);
export const jour = (date) => trip.jours.find((j) => j.date === date) ?? null;
/** Étape telle qu'écrite dans trip.json, ou null si elle a été ajoutée dans l'app. */
export function origine(id) {
  for (const j of trip.jours) for (const e of j.etapes) if (e.id === id) return { jour: j.date, categorie: 'autre', ...e };
  return null;
}
export const supprimeesDorigine = () =>
  trip.jours.flatMap((j) => j.etapes.filter((e) => lire().supprimees[e.id]).map((e) => ({ ...e, jour: j.date })));

/** Option active qui remplace cette étape (la croisière du réveillon remplace le dîner). */
export const remplaceePar = (id) =>
  trip.options.find((o) => lire().options[o.id] && o.remplace?.includes(id)) ?? null;

/** Coche du téléphone, sinon celle de trip.json (« fait »). */
export const estFait = (e) => lire().faits[e.id] ?? Boolean(e.fait);

/** Étape en cours et prochaine étape, d'après l'heure d'Istanbul. */
export function reperes() {
  const t = maintenant();
  const liste = etapes().filter((e) => !remplaceePar(e.id));
  const enCours = liste.filter((e) => !estFait(e) && debutEtape(e) <= t && t < finEtape(e)).at(-1) ?? null;
  const prochaine = liste.find((e) => !estFait(e) && debutEtape(e) > t) ?? null;
  return { enCours, prochaine };
}

/** Décale une étape et son trajet de « delta » minutes, sans changer de jour. */
export function decaler(e, delta) {
  const glisser = (heure, nuit) => {
    const m = Math.min(Math.max(enMinutes(heure) + (nuit ? 1440 : 0) + delta, 0), 2879);
    return { heure: enHeure(m), nuit: m >= 1440 };
  };
  const r = { ...glisser(e.heure, e.nuit), libelleHeure: null };
  if (e.trajet?.depart) {
    const d = glisser(e.trajet.depart, e.trajet.nuit);
    r.trajet = { ...e.trajet, depart: d.heure, nuit: d.nuit };
  }
  return r;
}

// ---------- Budget ----------

/** Dépenses notées pour une étape. Les plus anciennes n'ont pas son id, mais son titre et son jour. */
export const depensesDe = (e, depenses = lire().depenses) =>
  depenses.filter((d) => (d.etape ? d.etape === e.id : d.note === e.titre && d.date === e.jour));

/** Prix saisi dans une étape faite : payé, sauf si une dépense est déjà notée pour elle. */
export const estPayee = (e) =>
  estFait(e) && lire().etapes[e.id]?.prix?.montant > 0 && !remplaceePar(e.id) && !depensesDe(e).length;

export function budget() {
  const s = lire();
  const lignes = [];
  const ajouter = (nom, categorie, date, c) => {
    if (c.eur || c.inconnu) lignes.push({ nom, categorie, date, eur: c.eur, inconnu: c.inconnu });
  };
  for (const e of etapes()) {
    if (e.prix && !remplaceePar(e.id)) ajouter(e.titre, e.categorie ?? 'autre', e.jour, cout(e.prix));
    const t = trajet(e);
    if (t) ajouter(`${t.de} → ${t.vers}`, t.categorie, e.jour, t.choisi);
  }
  for (const p of trip.postes) ajouter(p.nom, p.categorie, null, cout(prixPoste(p)));
  for (const o of trip.options) if (s.options[o.id]) ajouter(o.nom, o.categorie, o.jour, cout(o.prix));

  const payees = etapes().filter(estPayee).map((e) => {
    const { montant, devise } = cout(e.prix);
    return { deEtape: true, etape: e.id, date: e.jour, montant, devise, categorie: e.categorie ?? 'autre', note: e.titre };
  });
  const depenses = [...s.depenses, ...payees].map((d) => ({ ...d, eur: versEur(d.montant, d.devise) }));
  const somme = (l) => l.reduce((t, x) => t + x.eur, 0);
  const datesVoyage = new Set(trip.jours.map((j) => j.date));
  const croiser = (cle, valeur) => {
    const prevu = somme(lignes.filter((x) => x[cle] === valeur));
    const depense = somme(depenses.filter((x) => (cle === 'date' && !datesVoyage.has(x.date) ? null : x[cle]) === valeur));
    return { prevu, depense, restant: prevu - depense };
  };
  const prevu = somme(lignes);
  const depense = somme(depenses);
  return {
    lignes, depenses, prevu, depense,
    restant: prevu - depense,
    inconnus: lignes.filter((l) => l.inconnu),
    parCategorie: trip.categories.map((c) => ({ ...c, ...croiser('categorie', c.id) })),
    parJour: [...trip.jours.map((j) => ({ date: j.date, titre: j.titre, ...croiser('date', j.date) })),
      { date: null, titre: 'Hors jour', ...croiser('date', null) }],
  };
}
