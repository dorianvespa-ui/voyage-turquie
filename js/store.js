// État personnel (coches, modes choisis, dépenses, modifications), gardé dans localStorage.
// trip.json n'est jamais modifié : cet état vient se poser par-dessus.

const CLE = 'istanbul-2026';
const APP = 'istanbul-2026';
const SCHEMA = 1;

const vide = () => ({
  taux: null,        // remplace le taux de trip.json
  theme: 'auto',
  etapes: {},        // id -> champs modifiés, ou étape complète si ajout: true
  supprimees: {},    // id -> true
  faits: {},         // id -> booléen
  modes: {},         // id d'étape -> id du mode choisi
  options: {},       // id -> booléen
  verifies: {},      // id -> booléen
  reserves: {},      // id -> booléen
  depenses: [],      // { id, date, montant, devise, categorie, note, etape }
  depensesSupprimees: {}, // id -> true, pour qu'une fusion ne les fasse pas revenir
});

let etat = vide(); // relu depuis le téléphone en fin de fichier
const abonnes = new Set();
let erreurStockage = null;

function charger() {
  try {
    const brut = localStorage.getItem(CLE);
    return brut ? normaliser(JSON.parse(brut).etat) : vide();
  } catch (e) {
    console.warn('Suivi illisible, départ à vide', e);
    return vide();
  }
}

function emballer() {
  return { app: APP, schema: SCHEMA, exporteLe: new Date().toISOString(), etat };
}

function enregistrer() {
  try {
    localStorage.setItem(CLE, JSON.stringify(emballer()));
    erreurStockage = null;
  } catch (e) {
    erreurStockage = e;
  }
}

export const lire = () => etat;
export const enErreur = () => erreurStockage;
export const surChangement = (f) => { abonnes.add(f); };

function publier() {
  enregistrer();
  abonnes.forEach((f) => f());
}

/** Modifie l'état : la fonction reçoit une copie qu'elle peut changer librement. */
export function modifier(f) {
  const copie = structuredClone(etat);
  f(copie);
  etat = copie;
  publier();
}

/** Rend une fonction qui rétablit l'état tel qu'il est maintenant (pour « Annuler »). */
export function pointDeRetour() {
  const avant = etat;
  return () => { etat = avant; publier(); };
}

export const nouvelId = (prefixe) =>
  `${prefixe}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// Une autre fenêtre de l'app a écrit : on relit.
window.addEventListener('storage', (e) => {
  if (e.key === CLE) { etat = charger(); abonnes.forEach((f) => f()); }
});

// ---------- Contrôle des données lues ou importées ----------

const estObjet = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const texte = (x, max = 500) => (typeof x === 'string' ? x.slice(0, max) : undefined);
const nombre = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
const parmi = (x, choix) => (choix.includes(x) ? x : undefined);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
const CLE_SURE = (k) => !['__proto__', 'constructor', 'prototype'].includes(k);

function table(x, f) {
  const r = {};
  if (estObjet(x)) for (const [k, v] of Object.entries(x)) {
    const n = f(v);
    if (n !== undefined && CLE_SURE(k)) r[k] = n;
  }
  return r;
}

const booleens = (x) => table(x, (v) => (typeof v === 'boolean' ? v : undefined));

function prixPropre(p) {
  if (p === null) return null;
  if (!estObjet(p)) return undefined;
  const montant = p.montant === null ? null : nombre(p.montant);
  if (montant === undefined || montant < 0) return undefined;
  return {
    montant,
    devise: parmi(p.devise, ['TRY', 'EUR']) ?? 'TRY',
    par: parmi(p.par, ['personne', 'groupe']) ?? 'groupe',
    statut: parmi(p.statut, ['verifie', 'estime', 'a_verifier']) ?? 'a_verifier',
  };
}

function etapePropre(e) {
  if (!estObjet(e)) return undefined;
  const r = {};
  const poser = (k, v) => { if (v !== undefined) r[k] = v; };
  if (e.ajout === true) r.ajout = true;
  poser('jour', DATE.test(e.jour) ? e.jour : undefined);
  poser('heure', HEURE.test(e.heure) ? e.heure : undefined);
  poser('nuit', typeof e.nuit === 'boolean' ? e.nuit : undefined);
  poser('duree', e.duree === null ? null : nombre(e.duree));
  poser('titre', texte(e.titre, 200));
  poser('note', texte(e.note, 2000));
  poser('type', texte(e.type, 30));
  poser('categorie', texte(e.categorie, 30));
  poser('lieu', e.lieu === null ? null : texte(e.lieu, 60));
  poser('libelleHeure', e.libelleHeure === null ? null : texte(e.libelleHeure, 40));
  poser('prix', prixPropre(e.prix));
  if (e.trajet === null) r.trajet = null;
  else if (estObjet(e.trajet)) {
    const t = {};
    t.liaison = texte(e.trajet.liaison, 60);
    if (e.trajet.sens === 'retour') t.sens = 'retour';
    if (HEURE.test(e.trajet.depart)) t.depart = e.trajet.depart;
    if (typeof e.trajet.nuit === 'boolean') t.nuit = e.trajet.nuit;
    if (texte(e.trajet.mode)) t.mode = texte(e.trajet.mode, 60);
    if (e.trajet.horaireStatut === 'a_verifier') t.horaireStatut = 'a_verifier';
    if (estObjet(e.trajet.notesModes)) t.notesModes = table(e.trajet.notesModes, (v) => texte(v));
    if (t.liaison) r.trajet = t;
  }
  if (r.ajout && !(r.jour && r.heure && r.titre)) return undefined;
  return r;
}

function depensePropre(d) {
  if (!estObjet(d)) return null;
  const montant = nombre(d.montant);
  const id = texte(d.id, 60);
  if (!id || montant === undefined || montant <= 0) return null;
  return {
    id,
    montant,
    date: DATE.test(d.date) ? d.date : null,
    devise: parmi(d.devise, ['TRY', 'EUR']) ?? 'TRY',
    categorie: texte(d.categorie, 30) ?? 'autre',
    note: texte(d.note, 200) ?? '',
    etape: texte(d.etape, 60) || undefined,
  };
}

function normaliser(x) {
  if (!estObjet(x)) return vide();
  return {
    taux: nombre(x.taux) > 0 ? x.taux : null,
    theme: parmi(x.theme, ['auto', 'clair', 'sombre']) ?? 'auto',
    etapes: table(x.etapes, etapePropre),
    supprimees: booleens(x.supprimees),
    faits: booleens(x.faits),
    modes: table(x.modes, (v) => texte(v, 60)),
    options: booleens(x.options),
    verifies: booleens(x.verifies),
    reserves: booleens(x.reserves),
    depenses: Array.isArray(x.depenses) ? x.depenses.map(depensePropre).filter(Boolean) : [],
    depensesSupprimees: booleens(x.depensesSupprimees),
  };
}

// ---------- Export et import ----------

export const exporter = () => JSON.stringify(emballer(), null, 2);

/** Lit un fichier exporté. Lève une erreur lisible s'il n'est pas utilisable. */
export function lireExport(contenu) {
  let x;
  try { x = JSON.parse(contenu); } catch { throw new Error("Ce fichier n'est pas du JSON valide."); }
  if (!estObjet(x) || x.app !== APP || !estObjet(x.etat)) {
    throw new Error("Ce fichier n'est pas un export de cette app.");
  }
  if (x.schema > SCHEMA) throw new Error("Ce fichier vient d'une version plus récente de l'app. Rechargez l'app, puis réessayez.");
  return { etat: normaliser(x.etat), exporteLe: x.exporteLe };
}

export function remplacer(nouveau) { etat = nouveau; publier(); }

/** Réunit les deux suivis. En cas de désaccord sur une même donnée, le fichier importé l'emporte. */
export function fusionner(autre) {
  modifier((e) => {
    if (autre.taux) e.taux = autre.taux;
    for (const k of ['etapes', 'supprimees', 'faits', 'modes', 'options', 'verifies', 'reserves', 'depensesSupprimees']) {
      Object.assign(e[k], autre[k]);
    }
    const parId = new Map(e.depenses.map((d) => [d.id, d]));
    autre.depenses.forEach((d) => parId.set(d.id, d));
    e.depenses = [...parId.values()].filter((d) => !e.depensesSupprimees[d.id]);
  });
}

export function toutEffacer() {
  const theme = etat.theme;
  etat = { ...vide(), theme };
  publier();
}

// En dernier : charger() a besoin de tout ce qui précède.
etat = charger();
