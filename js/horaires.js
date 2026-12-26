// Horaires des lignes (data/horaires.json) : quel tableau, quel jour, quels prochains passages.
import * as M from './model.js';

let H = null;
let parId = new Map();

export function initialiser(donnees) {
  H = M.typographier(donnees);
  parId = new Map(H.lignes.map((l) => [l.id, l]));
}
export const disponibles = () => H !== null;
export const donnees = () => H;
export const ligne = (id) => parId.get(id) ?? null;

/** Texte noir ou blanc sur la couleur de la ligne : le plus lisible des deux. */
export function encreSur(couleur) {
  const [r, v, b] = [1, 3, 5].map((i) => parseInt(couleur.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const clarte = 0.2126 * r + 0.7152 * v + 0.0722 * b;
  return 1.05 / (clarte + 0.05) >= (clarte + 0.05) / 0.05 ? '#ffffff' : '#000000';
}

// ---------- Jours ----------

const jourSemaine = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();

/** 'semaine', 'samedi' ou 'dimanche'. Les jours du voyage sont fixés dans horaires.json (férié du 01/01). */
export const typeJour = (date) => H.jours[date] ?? { 0: 'dimanche', 6: 'samedi' }[jourSemaine(date)] ?? 'semaine';
export const alerteJour = (date) => H.alertes[date] ?? null;

// ---------- Tableaux ----------

/** Rang du tableau qui va d'un lieu à un autre, ou -1. */
export const rangTableau = (l, de, vers) => l.tableaux.findIndex((t) => t.lieux.includes(de) && (!vers || t.dessert.includes(vers)));

// Avant 4 h du matin, un départ appartient à la soirée de la veille.
const minutes = (hhmm) => { const m = M.enMinutes(hhmm); return m < 240 ? m + 1440 : m; };

/** Départs d'un type de jour, en minutes. Après minuit : au-delà de 1440. */
export const departs = (t, type) => t.horaires[type].split(' ').map((h) => minutes(h) + (t.decalage ?? 0));

/** Métro de nuit, seulement les nuits du vendredi et du samedi. */
function departsNuit(t, date) {
  const nuit = { 5: 'vendredi', 6: 'samedi' }[jourSemaine(date)];
  return t.nuit?.[nuit]?.split(' ').map((h) => M.enMinutes(h) + 1440) ?? [];
}

const departsDate = (t, date) => [...departs(t, typeJour(date)), ...departsNuit(t, date)];

/** En journée, certains bus tournent en boucle : İETT ne publie alors qu'une fréquence. */
export function boucleA(t, instant) {
  const date = M.dateDe(instant);
  const b = t.boucle?.[typeJour(date)];
  const m = instant - M.instant(date, '00:00');
  return b && m > M.enMinutes(b[0]) && m < M.enMinutes(b[1]) - 15 ? b[2] : null;
}

/** Prochains passages à partir d'un instant : [{ instant, heure }]. */
export function passages(t, instant, combien = 3) {
  const date = M.dateDe(instant);
  const base = M.instant(date, '00:00');
  return [-1, 0, 1]
    .flatMap((j) => departsDate(t, M.dateDe(base + j * 1440)).map((m) => base + j * 1440 + m))
    .filter((i) => i >= Math.floor(instant)).sort((a, b) => a - b).slice(0, combien)
    .map((i) => ({ instant: i, heure: M.enHeure(i) }));
}

/** Vrai si aucun départ n'est publié dans les deux heures : le suivant est loin, souvent le lendemain. */
export const tropLoin = (p, instant) => !p.length || p[0].instant - instant > 120;

/** Écart moyen entre deux départs, de 10h à 17h, en minutes. */
export function frequence(t, type) {
  const d = departs(t, type).filter((m) => m >= 600 && m <= 1020);
  return d.length >= 4 ? Math.round((d.at(-1) - d[0]) / (d.length - 1)) : null;
}

/** Départs rangés par heure, pour l'affichage en grille : [['09', ['01', '06', …]], …]. */
export function grille(t, type) {
  const r = new Map();
  for (const m of departs(t, type)) {
    const [h, mn] = M.enHeure(m).split(':');
    if (!r.has(h)) r.set(h, []);
    r.get(h).push(mn);
  }
  return [...r];
}
