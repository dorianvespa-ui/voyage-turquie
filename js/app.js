// Démarrage, navigation et actions communes.
import * as S from './store.js';
import * as M from './model.js';
import * as H from './horaires.js';
import { html, ico, garderFocus, rafraichirFeuille, fermerFeuille, reculerFeuille, ouvrirFeuille, message, eur, lireNombre } from './ui.js';
import * as F from './vues/feuilles.js';
import * as ligne from './vues/ligne.js';
import * as aujourdhui from './vues/aujourdhui.js';
import * as programme from './vues/programme.js';
import * as carte from './vues/carte.js';
import * as transports from './vues/transports.js';
import * as budget from './vues/budget.js';
import * as infos from './vues/infos.js';

const VUES = { aujourdhui, programme, carte, transports, budget, infos };
const ICONES = { transports: 'transport' };
const $ = (id) => document.getElementById(id);
let active = null;

// ---------- Navigation ----------

function route() {
  const [nom, param] = location.hash.slice(1).split('/');
  return { nom: Object.hasOwn(VUES, nom) ? nom : 'aujourdhui', param };
}

function peindreVue() {
  const { nom, param } = route();
  $('vue').innerHTML = VUES[nom].rendre(param).s;
}

function naviguer() {
  const { nom } = route();
  const change = active !== nom;
  if (active) VUES[active].demonter?.();
  active = nom;
  fermerFeuille();
  peindreVue();
  VUES[nom].monter?.();
  document.title = `${VUES[nom].titre} · ${M.donnees().config.titre}`;
  document.querySelectorAll('#nav a').forEach((a) => {
    if (a.hash === `#${nom}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  appliquerTheme();
  glisserGoutte();
  window.scrollTo(0, 0);
  if (change) $('vue').focus({ preventScroll: true });
}

/** La goutte de verre de la barre rejoint l'onglet choisi. */
function glisserGoutte() {
  const a = document.querySelector('#nav [aria-current]');
  const g = document.querySelector('.goutte');
  g.style.setProperty('--x', `${a.offsetLeft}px`);
  g.style.setProperty('--l', `${a.offsetWidth}px`);
}

function actualiser() {
  appliquerTheme();
  if (VUES[active].maj) VUES[active].maj();
  else garderFocus($('vue'), peindreVue);
  rafraichirFeuille();
  if (S.enErreur()) message("Le suivi n'a pas pu être enregistré sur ce téléphone. Exportez-le depuis Infos.");
}

function appliquerTheme() {
  const t = S.lire().theme;
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  const fond = getComputedStyle(document.documentElement).getPropertyValue(active === 'aujourdhui' ? '--ciel' : '--fond').trim();
  document.querySelector('meta[name="theme-color"]').content = fond;
}

/** Couleurs des jours, lues dans trip.json. */
function poserCouleurs() {
  const { jours } = M.donnees();
  const vars = (theme) => jours.map((j, i) => `--j${i}:${j.couleur[theme]}`).join(';');
  const style = document.createElement('style');
  style.textContent = `:root{${vars('clair')}}
@media (prefers-color-scheme: dark){:root:not([data-theme='clair']){${vars('sombre')}}}
:root[data-theme='sombre']{${vars('sombre')}}`;
  document.head.append(style);
}

// ---------- Actions ----------

function cocherFait(id, fait) {
  S.modifier((s) => { s.faits[id] = fait; });
  const e = M.etape(id);
  const c = M.cout(e?.prix);
  if (fait && M.estPayee(e)) {
    message(`C'est fait. ${eur(c.eur)} comptés dans Dépensé.`, { nom: 'Annuler', faire: () => S.modifier((s) => { s.faits[id] = false; }) });
  } else if (fait && c.eur > 0 && !M.remplaceePar(id) && !M.depensesDe(e).length) {
    message(`C'est fait. Prix prévu : ${eur(c.eur)}.`, { nom: 'Noter la dépense', faire: () => F.depenseDepuisEtape(id) });
  } else if (fait) {
    message("C'est fait.", { nom: 'Annuler', faire: () => S.modifier((s) => { s.faits[id] = false; }) });
  }
}

async function exporter() {
  const contenu = S.exporter();
  const nom = `istanbul-2026-${M.aujourdhui()}`;
  // Sur téléphone : menu de partage. Certains navigateurs refusent .json mais acceptent .txt.
  if (navigator.canShare && matchMedia('(pointer: coarse)').matches) {
    for (const [ext, type] of [['json', 'application/json'], ['txt', 'text/plain']]) {
      const files = [new File([contenu], `${nom}.${ext}`, { type })];
      if (!navigator.canShare({ files })) continue;
      try { await navigator.share({ files, title: 'Suivi Istanbul 2026' }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenu], { type: 'application/json' }));
  a.download = `${nom}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  message('Fichier exporté.');
}

let importEnAttente = null;
async function importer(champ) {
  const fichier = champ.files[0];
  champ.value = '';
  if (!fichier) return;
  try {
    importEnAttente = S.lireExport(await fichier.text());
  } catch (e) {
    ouvrirFeuille('Import impossible', () => html`<p>${e.message}</p><p>Choisissez le fichier créé par le bouton « Exporter » de l'autre téléphone.</p>`);
    return;
  }
  const { etat, exporteLe } = importEnAttente;
  const quand = Date.parse(exporteLe) ? new Date(exporteLe).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : 'date inconnue';
  const nb = etat.depenses.length;
  ouvrirFeuille('Importer un suivi', () => html`
    <p>Fichier exporté le ${quand}. Il contient ${nb} dépense${nb > 1 ? 's' : ''}.</p>
    <button class="btn btn-plein btn-large" data-action="import-fusionner">Réunir les deux suivis</button>
    <p class="doux">Garde les dépenses des deux téléphones, sans doublon. Si une même donnée diffère, le fichier l'emporte.</p>
    <button class="btn btn-large" data-action="import-remplacer">Remplacer le suivi de ce téléphone</button>
    <p class="doux">Le suivi actuel est effacé, puis remplacé par celui du fichier.</p>`);
}

function finirImport(faire) {
  const annuler = S.pointDeRetour();
  faire(importEnAttente.etat);
  importEnAttente = null;
  fermerFeuille();
  message('Suivi importé.', { nom: 'Annuler', faire: annuler });
}

const actions = {
  'fermer-feuille': reculerFeuille,
  'ouvrir-ligne': (id, el) => ligne.ouvrir(id, el.dataset),
  'voir-jour': (id) => { history.replaceState(null, '', `#programme/${id}`); garderFocus($('vue'), peindreVue); window.scrollTo(0, 0); },
  'aller-a': (id) => $(id).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }),
  'ouvrir-trajet': (id) => F.ouvrirTrajet(id),
  'ajouter-etape': (id) => F.ouvrirEtape(null, id),
  'modifier-etape': (id) => F.ouvrirEtape(id),
  'supprimer-etape': (id) => F.supprimerEtape(id),
  'retablir-etape': (id) => F.retablirEtape(id),
  'nouvelle-depense': () => F.ouvrirDepense(),
  fait: (id) => cocherFait(id, true),
  'supprimer-depense': (id) => {
    const annuler = S.pointDeRetour();
    S.modifier((s) => { s.depenses = s.depenses.filter((d) => d.id !== id); s.depensesSupprimees[id] = true; });
    message('Dépense supprimée.', { nom: 'Annuler', faire: annuler });
  },
  'taux-origine': () => { S.modifier((s) => { s.taux = null; }); message('Taux de départ rétabli.'); },
  exporter,
  'import-fusionner': () => finirImport(S.fusionner),
  'import-remplacer': () => finirImport(S.remplacer),
  'demander-effacer': () => ouvrirFeuille('Tout effacer ?', () => html`
    <p>Vos dépenses, vos coches et vos modifications seront effacées de ce téléphone. Exportez-les d'abord si vous voulez les garder.</p>
    <button class="btn btn-danger btn-large" data-action="effacer">${ico('supprimer', 20)}Tout effacer</button>
    <button class="btn btn-large" data-action="fermer-feuille">Garder mon suivi</button>`),
  effacer: () => {
    const annuler = S.pointDeRetour();
    S.toutEffacer(); fermerFeuille(); message('Suivi effacé.', { nom: 'Annuler', faire: annuler });
  },
  ...carte.actions,
};

const changements = {
  fait: (el) => cocherFait(el.dataset.id, el.checked),
  mode: (el) => {
    S.modifier((s) => { s.modes[el.dataset.id] = el.value; });
    message(`Budget prévu : ${eur(M.budget().prevu)}.`);
  },
  option: (el) => {
    S.modifier((s) => { s.options[el.dataset.id] = el.checked; });
    message(`Budget prévu : ${eur(M.budget().prevu)}.`);
  },
  reserve: (el) => S.modifier((s) => { s.reserves[el.dataset.id] = el.checked; }),
  verifie: (el) => S.modifier((s) => { s.verifies[el.dataset.id] = el.checked; }),
  theme: (el) => S.modifier((s) => { s.theme = el.value; }),
  ...ligne.changements,
  importer,
  'carte-type': (el) => carte.actions['carte-type'](null, el),
};

const envois = {
  rien: () => {},
  etape: F.enregistrerEtape,
  depense: F.enregistrerDepense,
  taux: (form) => {
    const t = lireNombre(form.taux.value);
    if (!t) { const z = form.querySelector('.erreur'); z.textContent = 'Entrez un taux supérieur à zéro, par exemple 55 ou 54,8.'; z.hidden = false; return; }
    S.modifier((s) => { s.taux = t === M.donnees().config.taux.tryParEur ? null : t; });
    message(`Taux appliqué. Budget prévu : ${eur(M.budget().prevu)}.`);
  },
};

function brancher() {
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-action]');
    if (el) actions[el.dataset.action]?.(el.dataset.id, el);
    else if (ev.target === $('feuille')) fermerFeuille(); // toucher à côté
  });
  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.dataset.change) changements[el.dataset.change]?.(el);
    if (el.name === 'devise' && el.form.querySelector('.conversion')) F.afficherConversion(el.form);
  });
  document.addEventListener('input', (ev) => {
    const el = ev.target;
    if (el.dataset.saisie === 'conversion') F.afficherConversion(el.form);
    if (el.dataset.saisie === 'taxi') $('taxi-resultat').innerHTML = transports.resultatTaxi(el.form.km.value, el.form.vehicule.value).s;
  });
  document.addEventListener('submit', (ev) => {
    ev.preventDefault();
    envois[ev.target.dataset.submit]?.(ev.target);
  });
  window.addEventListener('hashchange', naviguer);
  window.addEventListener('resize', glisserGoutte);
  document.fonts?.ready.then(glisserGoutte);
  // Touche Échap ou geste retour : une feuille à la fois.
  $('feuille').addEventListener('cancel', (ev) => { ev.preventDefault(); reculerFeuille(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', actualiser);
  S.surChangement(actualiser);

  // L'écran du jour suit l'heure.
  const horloge = () => { if (active === 'aujourdhui' && !document.hidden) garderFocus($('vue'), peindreVue); };
  setInterval(horloge, 30_000);
  document.addEventListener('visibilitychange', horloge);
}

// ---------- Démarrage ----------

async function demarrer() {
  try {
    const r = await fetch('data/trip.json');
    if (!r.ok) throw new Error(`trip.json : erreur ${r.status}`);
    M.initialiser(await r.json());
  } catch (e) {
    console.error(e);
    $('vue').innerHTML = html`<div class="page"><section class="carte"><h1>Le programme n'a pas pu se charger</h1>
      <p>Ouvrez l'app une première fois avec une connexion. Si vous venez de modifier data/trip.json, vérifiez les virgules et les guillemets.</p>
      <p class="doux">${e.message}</p></section></div>`.s;
    return;
  }
  // Sans les horaires, le reste de l'app doit continuer à marcher.
  try {
    const r = await fetch('data/horaires.json');
    if (!r.ok) throw new Error(`horaires.json : erreur ${r.status}`);
    H.initialiser(await r.json());
  } catch (e) { console.warn('Horaires indisponibles', e); }
  const date = new URLSearchParams(location.search).get('date');
  if (date && M.simulerDate(date)) $('test').hidden = false;

  $('nav').innerHTML = Object.entries(VUES).map(([id, v]) => html`<a href="#${id}">${ico(ICONES[id] ?? id)}<span>${v.court ?? v.titre}</span></a>`.s).join('') + '<span class="goutte" aria-hidden="true"></span>';
  poserCouleurs();
  appliquerTheme();
  brancher();
  naviguer();
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Mode hors connexion indisponible', e));
}

demarrer();
