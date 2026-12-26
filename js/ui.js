// Briques d'interface : gabarits échappés, formats français, feuille du bas, messages.
import { icone } from './icons.js';
import * as M from './model.js';
import * as H from './horaires.js';

// ---------- Gabarits ----------

class Brut { constructor(s) { this.s = s; } toString() { return this.s; } }
export const brut = (s) => new Brut(s);
const echapper = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function rendre(v) {
  if (v === null || v === undefined || v === false || v === true) return '';
  if (Array.isArray(v)) return v.map(rendre).join('');
  return v instanceof Brut ? v.s : echapper(v);
}

/** html`...` : toute valeur insérée est échappée, sauf un autre html`...`. */
export const html = (morceaux, ...valeurs) =>
  new Brut(morceaux.reduce((r, m, i) => r + m + (i < valeurs.length ? rendre(valeurs[i]) : ''), ''));

export const ico = (nom, taille) => brut(icone(nom, taille));

// ---------- Formats ----------

const nombre = (x, min, max) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: min, maximumFractionDigits: max }).format(x);
function montantCourt(x) {
  const v = Math.abs(x) < 0.005 ? 0 : x;
  if (Math.abs(v) >= 1000 || Math.abs(v - Math.round(v)) < 0.005) return nombre(Math.round(v), 0, 0);
  return nombre(v, 2, 2);
}
export const eur = (x) => `${Math.abs(x) >= 100 ? nombre(Math.round(x), 0, 0) : montantCourt(x)}\u00a0€`;
export const lira = (x) => `${montantCourt(x)}\u00a0₺`;
export const argent = (x, devise) => (devise === 'EUR' ? eur(x) : lira(x));
export const heure = (hhmm) => hhmm.replace(':', 'h');
export function duree(min) {
  if (min === null || min === undefined) return '';
  if (min < 60) return `${min}\u00a0min`;
  const m = min % 60;
  return `${Math.floor(min / 60)}\u00a0h${m ? `\u00a0${String(m).padStart(2, '0')}` : ''}`;
}
const fmtDate = (date, options) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options }).format(new Date(`${date}T12:00:00Z`));
export const dateLongue = (d) => fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }).replace(' 1 ', ' 1er ');
export const dateCourte = (d) => fmtDate(d, { weekday: 'short', day: '2-digit', month: '2-digit' });
export const jourSemaine = (d) => fmtDate(d, { weekday: 'short' });
export const jourMois = (d) => String(Number(d.slice(8)));

/** Lit « 12,50 » ou « 1 200 ». Rend null si ce n'est pas un nombre positif. */
export function lireNombre(s) {
  const t = String(s ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

// ---------- Éléments partagés ----------

const STATUTS = {
  verifie: { nom: 'vérifié', icone: 'coche' },
  estime: { nom: 'estimé', icone: null },
  a_verifier: { nom: 'à vérifier', icone: 'alerte' },
};
export const badge = (statut, texte) => {
  const s = STATUTS[statut];
  return s ? html`<span class="badge badge-${statut}">${s.icone && ico(s.icone, 16)}${texte ?? s.nom}</span>` : '';
};

/** Prix d'une étape, d'une option ou d'un poste : total pour 2, puis prix d'origine. */
export function prix(p) {
  if (!p) return '';
  const n = M.donnees().config.voyageurs;
  if (p.montant === null) return html`<span class="prix">Prix inconnu ${badge(p.statut)}</span>`;
  if (p.montant === 0) return html`<span class="prix"><b>Gratuit</b> ${badge(p.statut)}</span>`;
  const c = M.cout(p);
  const origine = p.par === 'personne' ? `${argent(p.montant, p.devise)}/pers.` : p.devise === 'TRY' ? lira(p.montant) : null;
  return html`<span class="prix">${p.aPartirDe && 'dès '}<b>${eur(c.eur)}</b> pour ${n}${origine && html` <span class="doux">(${origine})</span>`} ${badge(p.statut)}</span>`;
}

export const MODES = {
  marche: 'Marche', bateau: 'Bateau', tram: 'Tram', metro: 'Métro', metrobus: 'Metrobüs', bus: 'Bus',
  taxi: 'Taxi', funiculaire: 'Funiculaire', telepherique: 'Téléphérique',
};

export function prixMode(m) {
  if (m.gratuit) return html`<b>Gratuit</b>`;
  if (m.inconnu) return html`<b>${m.livres ? `${eur(m.eur)} + ?` : 'Prix inconnu'}</b>`;
  return html`<b>${eur(m.eur)}</b> <span class="doux">(${lira(m.livres)})</span>`;
}

// ---------- Lignes ----------

/** Pastille de ligne, aux couleurs du réseau. */
export const pastille = (id) => {
  const c = H.ligne(id)?.couleur;
  return html`<span class="pastille" ${c && html`style="background:${c};color:${H.encreSur(c)}"`}>${id}</span>`;
};

/** Bouton qui ouvre les horaires d'une ligne. Le contexte présélectionne arrêt, direction et heure. */
export const boutonLigne = (id, { de, vers, instant } = {}) => (H.ligne(id)
  ? html`<button class="btn btn-ligne" data-action="ouvrir-ligne" data-id="${id}" data-de="${de}" data-vers="${vers}" data-instant="${instant}">${pastille(id)}Horaires</button>`
  : pastille(id));

/** Ligne utile pendant une étape, comme le M2 pour İstiklal. */
export const boutonLigneEtape = (e) => e.ligne && boutonLigne(e.ligne.id, { ...e.ligne, instant: M.debutEtape(e) });

function prochains(s, instant) {
  const l = H.ligne(s.ligne);
  const t = l?.tableaux[H.rangTableau(l, s.de, s.vers)];
  if (!t) return '';
  const boucle = H.boucleA(t, instant);
  if (boucle) return html`<span>Un bus toutes les ${boucle}</span>`;
  const p = H.passages(t, instant);
  if (H.tropLoin(p, instant)) return html`<span class="alerte">Aucun départ dans les 2 h${p.length > 0 && `. Prochain à ${heure(p[0].heure)}`}</span>`;
  return html`<span>${t.decalage ? 'Passages vers' : 'Départs'} <b>${p.map((x) => heure(x.heure)).join(', ')}</b></span>`;
}

/** Détail d'un trajet, tronçon par tronçon, avec les prochains départs de chaque ligne. */
export function segments(m, debut) {
  let t = debut;
  return html`<ol class="segments">${m.segments.map((s) => {
    const arrivee = t;
    t += (s.attente ?? 0) + s.duree;
    return html`<li><span class="seg-ico">${ico(s.mode, 22)}</span><div class="seg-corps">
      <span><b>${s.ligne ? MODES[s.mode] : s.mode === 'marche' ? 'À pied' : MODES[s.mode]}</b> → ${M.lieu(s.vers).nom}</span>
      <span class="doux">${duree(s.duree)}${s.attente && `, plus ${duree(s.attente)} d'attente`}${s.note && `. ${s.note}`}</span>
      ${s.ligne && prochains(s, arrivee)}
      ${s.ligne && boutonLigne(s.ligne, { de: s.de, vers: s.vers, instant: Math.round(arrivee) })}</div></li>`;
  })}</ol>`;
}

/** Lien Google Maps vers le lieu d'une étape. */
export function boutonItineraire(e, classe = 'btn') {
  const l = M.lieu(e.lieu) ?? { maps: `${e.titre}, Istanbul` };
  const principal = M.trajet(e)?.choisi.principal;
  const mode = principal === 'marche' ? 'walking' : principal === 'taxi' ? 'driving' : 'transit';
  return html`<a class="${classe}" href="${M.lienItineraire(l, mode)}" target="_blank" rel="noopener">${ico('itineraire', 20)}Itinéraire</a>`;
}

/** Tableau comparatif des modes d'un trajet, à choix unique. */
export const comparaison = (e, t) => html`
  <fieldset class="modes"><legend class="sr">Mode pour ${t.de} vers ${t.vers}</legend>
  ${t.modes.map((m) => html`
    <label class="mode ${m === t.choisi && 'mode-choisi'}">
      <input type="radio" name="mode-${e.id}" value="${m.id}" data-change="mode" data-id="${e.id}" ${m === t.choisi && brut('checked')}>
      <span class="mode-corps">
        <span class="mode-tete"><span class="mode-nom">${ico(m.principal, 22)}${m.nom}</span><span class="mode-duree">${duree(m.duree)}</span></span>
        <span class="mode-prix">${prixMode(m)} ${badge(m.statut)}</span>
        ${m.fourchette && html`<span class="doux">Estimation : ${lira(Math.round(m.fourchette.bas))} à ${lira(Math.round(m.fourchette.haut))}</span>`}
        ${m === t.conseil && html`<span class="conseil">${ico('etoile', 18)}Conseillé</span>`}
        ${m.notes.map((n) => html`<span class="doux">${n}</span>`)}
      </span>
    </label>`)}
  </fieldset>
  <h3>${t.choisi.nom}, étape par étape</h3>
  <p>Partir à ${heure(t.quitter)}, arrivée vers ${heure(t.arrivee)} · ${duree(t.choisi.duree)}</p>
  ${t.sansBateau && html`<p class="alerte">${ico('alerte', 20)}<span>Aucun bateau à cette heure-là. Choisir un autre moyen.</span></p>`}
  ${segments(t.choisi, t.quitterInstant)}`;

export const classeJour = (date) => {
  const j = M.jour(date);
  return j ? `j${M.donnees().jours.indexOf(j)}` : 'j-aucun';
};

/** Rangée de jours : onglets du programme, filtre de la carte. */
export const rangeeJours = (actif, action, tous = false) => html`
  <div class="jours ${tous && 'jours-tous'}" role="group" aria-label="Choisir un jour">
    ${tous && html`<button class="jour-btn" data-action="${action}" data-id="" aria-pressed="${String(!actif)}"><span>Tous</span></button>`}
    ${M.donnees().jours.map((j) => html`
      <button class="jour-btn ${classeJour(j.date)}" data-action="${action}" data-id="${j.date}" aria-pressed="${String(actif === j.date)}" aria-label="${dateLongue(j.date)}, ${j.titre}">
        <span>${jourSemaine(j.date).replace('.', '')}</span><b>${jourMois(j.date)}</b>
      </button>`)}
  </div>`;

export const champ = (libelle, controle, aide) => html`<label class="champ"><span>${libelle}</span>${controle}${aide && html`<span class="doux">${aide}</span>`}</label>`;
export const choix = (options, valeur) => options.map(([v, n]) => html`<option value="${v}" ${v === valeur && brut('selected')}>${n}</option>`);

// ---------- Feuille du bas ----------

const feuille = () => document.getElementById('feuille');
let contenuFeuille = null;
let dessous = []; // feuilles à retrouver en revenant en arrière

/** contenu : fonction, rappelée quand l'état change (sauf fige: true, pour les formulaires).
    empiler : garde la feuille déjà ouverte, que « Retour » fait réapparaître. */
export function ouvrirFeuille(titre, contenu, { fige = false, empiler = false } = {}) {
  if (empiler && feuille().open) dessous.push({ ...contenuFeuille, defilement: feuille().querySelector('.feuille-corps').scrollTop });
  else dessous = [];
  contenuFeuille = { titre, contenu, fige };
  peindreFeuille();
  const d = feuille();
  if (!d.open) d.showModal();
  d.querySelector('.feuille-corps').scrollTop = 0;
  if (dessous.length) d.querySelector('[data-action="fermer-feuille"]').focus();
}

function peindreFeuille() {
  const { titre, contenu } = contenuFeuille;
  feuille().innerHTML = html`
    <div class="feuille-tete"><h2 id="feuille-titre">${titre}</h2>
      ${dessous.length > 0
    ? html`<button class="btn" data-action="fermer-feuille">Retour</button>`
    : html`<button class="btn-ico" data-action="fermer-feuille" aria-label="Fermer">${ico('fermer')}</button>`}</div>
    <div class="feuille-corps">${contenu()}</div>`.s;
}

export function rafraichirFeuille() {
  if (feuille().open && !contenuFeuille.fige) garderFocus(feuille(), peindreFeuille);
}
export function fermerFeuille() { dessous = []; if (feuille().open) feuille().close(); }

/** Revient à la feuille du dessous, ou ferme s'il n'y en a pas. */
export function reculerFeuille() {
  if (!dessous.length) return fermerFeuille();
  contenuFeuille = dessous.pop();
  peindreFeuille();
  feuille().querySelector('.feuille-corps').scrollTop = contenuFeuille.defilement;
  feuille().querySelector('[data-action="fermer-feuille"]').focus({ preventScroll: true });
}

/** Repeint sans perdre l'élément actif au clavier ni les volets ouverts. */
export function garderFocus(racine, peindre) {
  const a = racine.contains(document.activeElement) ? document.activeElement : null;
  const cle = a && ['data-action', 'data-change', 'data-id', 'name', 'value', 'id']
    .filter((k) => a.hasAttribute(k)).map((k) => `[${k}="${CSS.escape(a.getAttribute(k))}"]`).join('');
  const ouverts = [...racine.querySelectorAll('details[id][open]')].map((d) => d.id);
  peindre();
  ouverts.forEach((id) => { const d = document.getElementById(id); if (d) d.open = true; });
  if (cle) racine.querySelector(cle)?.focus({ preventScroll: true });
}

// ---------- Messages ----------

let minuterie;
export function message(texte, action) {
  const z = document.getElementById('message');
  z.innerHTML = html`<p>${texte}</p>${action && html`<button class="btn btn-clair">${action.nom}</button>`}`.s;
  z.hidden = false;
  if (action) z.querySelector('button').onclick = () => { z.hidden = true; action.faire(); };
  clearTimeout(minuterie);
  minuterie = setTimeout(() => { z.hidden = true; }, action ? 8000 : 4000);
}
