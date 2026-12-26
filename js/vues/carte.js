// Carte Leaflet : lieux numérotés par jour, tracés schématiques, repli en liste.
import * as M from '../model.js';
import { html, ico, brut, heure, dateLongue, duree, prix, prixMode, segments, rangeeJours, classeJour, choix, MODES, ouvrirFeuille, message, badge } from '../ui.js';

export const titre = 'Carte';

const vue = { jour: '', type: '', liste: false };
let L = null;
let carte = null;
let calques = null;
let moi = null;
let tuilesVues = 0;
let tuilesRatees = 0;

// Un style par mode. « double » dessine un filet clair au centre, comme une voie de métro.
const STYLES = {
  bateau: { weight: 5, dashArray: '0.1 10' },
  tram: { weight: 5 },
  metro: { weight: 8, double: true },
  metrobus: { weight: 5, dashArray: '18 7' },
  bus: { weight: 5, dashArray: '10 9' },
  taxi: { weight: 4, dashArray: '16 8 1 8' },
  funiculaire: { weight: 3 },
  telepherique: { weight: 3 },
  marche: { weight: 3, dashArray: '0.1 6' },
  inconnu: { weight: 2, dashArray: '4 6' },
};

// ---------- Ce qu'il faut montrer ----------

/** « 2, 3, 6 » devient « 2-3, 6 ». */
function plages(n) {
  const r = [];
  for (const x of n) { const d = r.at(-1); if (d && d[1] === x - 1) d[1] = x; else r.push([x, x]); }
  return r.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(', ');
}

function selection() {
  const { jours, lieux } = M.donnees();
  const affiches = jours.filter((j) => !vue.jour || j.date === vue.jour);
  const visites = new Map();
  const traces = [];
  const passages = new Set();
  let precedent = null;
  for (const j of affiches) {
    M.etapesDu(j.date).forEach((e, i) => {
      const l = M.lieu(e.lieu);
      const t = M.trajet(e);
      if (l) {
        if (!visites.has(l.id)) visites.set(l.id, []);
        visites.get(l.id).push({ jour: j.date, numero: i + 1, e, t });
      }
      if (t) for (const s of t.choisi.segments) {
        const points = [s.de, ...(s.via ?? []), s.vers].map(M.lieu);
        points.forEach((p) => passages.add(p.id));
        traces.push({ jour: j.date, mode: s.mode, points });
      } else if (l && precedent && precedent.id !== l.id) traces.push({ jour: j.date, mode: 'inconnu', points: [precedent, l] });
      if (l) precedent = l;
    });
  }
  const liste = lieux.filter((l) => (!vue.type || l.type === vue.type)
    && (visites.has(l.id) || passages.has(l.id) || (!vue.jour && !l.arret)));
  return { liste, visites, traces };
}

/** Points du tracé. Les bateaux suivent l'eau, grâce aux points de passage de trip.json. */
function parcours(t) {
  const [a, b] = [t.points[0], t.points.at(-1)];
  const ends = t.points.map((p) => [p.lat, p.lon]);
  if (t.mode !== 'bateau') return ends;
  const eau = M.donnees().tracesBateau.points;
  const proche = (l) => eau.reduce((m, p, i) => {
    const d = (p[0] - l.lat) ** 2 + ((p[1] - l.lon) * 0.75) ** 2;
    return d < m.d ? { d, i } : m;
  }, { d: Infinity, i: 0 }).i;
  const [i, j] = [proche(a), proche(b)];
  const milieu = i <= j ? eau.slice(i, j + 1) : eau.slice(j, i + 1).reverse();
  return [ends[0], ...milieu, ends.at(-1)];
}

// ---------- Écran ----------

const icones = { monument: 'monument', mosquee: 'mosquee', marche: 'marche_lieu', quartier: 'quartier', cafe: 'cafe', transport: 'transport', hotel: 'hotel' };

function listeLieux({ liste, visites }) {
  if (!liste.length) return html`<p class="carte">Aucun lieu de ce type ce jour-là.</p>`;
  return html`<ul class="carte liste-lieux">${liste.map((l) => html`<li><button data-action="ouvrir-lieu" data-id="${l.id}">
    ${ico(icones[l.type], 24)}<span><b>${l.nom}</b><span class="passages">${groupes(visites.get(l.id) ?? []).map((g) => html`<span class="puce ${classeJour(g.jour)}">${g.texte}</span>`)}</span></span></button></li>`)}</ul>`;
}

const groupes = (v) => {
  const jours = [...new Set(v.map((x) => x.jour))];
  return jours.map((jour) => {
    const n = plages(v.filter((x) => x.jour === jour).map((x) => x.numero));
    return { jour, n, texte: `${jour.slice(8)}/${jour.slice(5, 7)} : étape ${n}` };
  });
};

const echantillon = (mode) => {
  const s = STYLES[mode];
  return brut(`<svg width="46" height="12" viewBox="0 0 46 12" aria-hidden="true"><line x1="4" y1="6" x2="42" y2="6" stroke="currentColor" stroke-width="${s.weight}" stroke-linecap="round" ${s.dashArray ? `stroke-dasharray="${s.dashArray}"` : ''}/>${s.double ? '<line x1="4" y1="6" x2="42" y2="6" stroke="var(--carte)" stroke-width="3" stroke-linecap="round"/>' : ''}</svg>`);
};

export function rendre() {
  const s = selection();
  const incertains = s.liste.filter((l) => l.position === 'a_verifier');
  const modes = Object.keys(MODES).filter((m) => s.traces.some((t) => t.mode === m));
  return html`<div class="page page-carte ${vue.liste && 'en-liste'}">
    <h1 class="sr">Carte</h1>
    ${rangeeJours(vue.jour, 'carte-jour', true)}
    <div class="carte-filtres">
      <label><span class="sr">Type de lieu</span><select data-change="carte-type" id="carte-type">${choix([['', 'Tous les types'], ...M.donnees().typesLieux.map((t) => [t.id, t.nom])], vue.type)}</select></label>
      <button class="btn" data-action="carte-liste" aria-pressed="${String(vue.liste)}">${ico(vue.liste ? 'carte' : 'liste', 20)}${vue.liste ? 'Carte' : 'Liste'}</button>
    </div>
    <p class="alerte" id="carte-avis" hidden></p>
    <div id="carte-zone"><div id="carte" role="application" aria-label="Carte des lieux"></div>
      <button class="btn btn-localiser" data-action="localiser">${ico('localiser', 20)}Me localiser</button></div>
    <div id="carte-liste">${listeLieux(s)}</div>
    <section class="carte legende"><p>Tracés schématiques : ils ne suivent pas les rues ni les rails.</p>
      <ul>${modes.map((m) => html`<li>${echantillon(m)}${MODES[m]}</li>`)}</ul>
      ${incertains.length > 0 && html`<p>${badge('a_verifier', 'position à vérifier')} ${incertains.map((l) => l.nom).join(', ')}. Le bouton « Itinéraire » cherche le lieu par son nom.</p>`}</section>
  </div>`;
}

export async function monter() {
  try {
    if (!L) { await import('../vendor/leaflet/leaflet.js'); L = window.L; }
  } catch (e) {
    console.warn('Leaflet indisponible', e);
    return sansCarte("La carte n'a pas pu se charger. Voici la liste des lieux.");
  }
  const zone = document.getElementById('carte');
  if (!zone || carte) return;
  tuilesVues = tuilesRatees = 0;
  carte = L.map(zone, { zoomControl: false, zoomSnap: 0.5, center: [41.03, 28.97], zoom: 12 });
  L.control.zoom({ position: 'topright', zoomInTitle: 'Zoomer', zoomOutTitle: 'Dézoomer' }).addTo(carte);
  carte.attributionControl.setPrefix(false);
  // crossOrigin : permet au service worker de garder les tuiles vues sans gonfler le quota.
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, crossOrigin: true,
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).on('tileload', () => { tuilesVues += 1; avisTuiles(); }).on('tileerror', () => { tuilesRatees += 1; avisTuiles(); }).addTo(carte);
  calques = L.layerGroup().addTo(carte);
  dessiner(true);
}

export function demonter() {
  carte?.remove();
  carte = calques = moi = null;
}

function sansCarte(texte) {
  const page = document.querySelector('.page-carte');
  if (!page) return;
  page.classList.add('sans-carte');
  avis(texte);
}
function avis(texte) {
  const a = document.getElementById('carte-avis');
  if (!a) return;
  a.hidden = !texte;
  if (texte) a.innerHTML = html`${ico('alerte', 20)}<span>${texte}</span>`.s;
}
function avisTuiles() {
  const page = document.querySelector('.page-carte');
  if (!page) return;
  const aucune = tuilesVues === 0 && tuilesRatees > 0;
  page.classList.toggle('sans-fond', aucune);
  avis(aucune ? 'Fond de carte indisponible. Les points restent affichés, et la liste des lieux est plus bas.'
    : tuilesRatees > 0 ? 'Une partie du fond de carte manque : hors connexion, seules les zones déjà vues s\'affichent.' : '');
}

function dessiner(cadrer) {
  const s = selection();
  calques.clearLayers();
  const couleur = (date) => getComputedStyle(document.documentElement).getPropertyValue(`--${classeJour(date)}`).trim();
  const papier = getComputedStyle(document.documentElement).getPropertyValue('--carte').trim();
  for (const t of s.traces) {
    const { double, ...style } = STYLES[t.mode];
    const pts = parcours(t);
    const o = { interactive: false, lineCap: 'round', lineJoin: 'round' };
    L.polyline(pts, { ...o, color: papier, weight: style.weight + 4, opacity: 0.75 }).addTo(calques);
    L.polyline(pts, { ...o, color: couleur(t.jour), ...style }).addTo(calques);
    if (double) L.polyline(pts, { ...o, color: papier, weight: 3 }).addTo(calques);
  }
  for (const l of s.liste) {
    const g = groupes(s.visites.get(l.id) ?? []);
    const pastilles = l.type === 'hotel' && !vue.jour ? html`<span class="pin pin-hotel">${ico('hotel', 20)}</span>`
      : g.length ? html`<span class="pins">${g.slice(0, 3).map((x) => html`<span class="pin ${classeJour(x.jour)}">${x.n}</span>`)}</span>`
        : html`<span class="pin-arret"></span>`;
    L.marker([l.lat, l.lon], {
      icon: L.divIcon({ className: 'pin-zone', html: pastilles.s, iconSize: [44, 44] }),
      title: l.nom, alt: l.nom, zIndexOffset: g.length ? 500 : 0,
    }).on('click', () => ouvrirLieu(l.id)).addTo(calques);
  }
  if (cadrer) {
    // En vue d'ensemble, l'aéroport (à 30 km) écraserait tout le reste.
    const aeroport = M.lieu('@aeroport').id;
    const pts = s.liste.filter((l) => vue.jour || l.id !== aeroport).filter((l) => l.id !== 'a_gayrettepe' || vue.jour).map((l) => [l.lat, l.lon]);
    carte.invalidateSize();
    if (pts.length) carte.fitBounds(pts, { padding: [28, 28], maxZoom: 16 });
  }
}

/** Après un changement d'état : on redessine sans recréer la carte. */
export function maj() {
  if (carte) dessiner(false);
  const s = document.getElementById('carte-liste');
  if (s) s.innerHTML = listeLieux(selection()).s;
}

function changer(cle, valeur) {
  vue[cle] = valeur;
  const page = document.querySelector('.page-carte');
  const garde = document.getElementById('carte-zone');
  const classes = ['sans-carte', 'sans-fond'].filter((c) => page.classList.contains(c));
  const ancienAvis = document.getElementById('carte-avis');
  // On repeint tout sauf la zone de la carte, gardée telle quelle.
  const neuf = document.createElement('div');
  neuf.innerHTML = rendre().s;
  neuf.querySelector('#carte-zone').replaceWith(garde);
  neuf.querySelector('#carte-avis').replaceWith(ancienAvis);
  neuf.firstElementChild.classList.add(...classes);
  page.replaceWith(neuf.firstElementChild);
  if (carte) { carte.invalidateSize(); dessiner(cle !== 'liste'); }
}

export const actions = {
  'carte-jour': (id) => { changer('jour', id); focaliser(`[data-action="carte-jour"][data-id="${id}"]`); },
  'carte-type': (_, el) => { changer('type', el.value); focaliser('#carte-type'); },
  'carte-liste': () => { changer('liste', !vue.liste); focaliser('[data-action="carte-liste"]'); },
  'ouvrir-lieu': (id) => ouvrirLieu(id),
  localiser,
};
const focaliser = (s) => document.querySelector(s)?.focus({ preventScroll: true });

function localiser() {
  if (!carte) return;
  if (!navigator.geolocation) return message("Ce navigateur ne permet pas la localisation.");
  message('Recherche de votre position…');
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    if (!carte) return;
    moi?.remove();
    const p = [coords.latitude, coords.longitude];
    moi = L.layerGroup([
      L.circle(p, { radius: coords.accuracy, className: 'moi-halo', interactive: false }),
      L.circleMarker(p, { radius: 9, className: 'moi', interactive: false }),
    ]).addTo(carte);
    carte.setView(p, Math.max(carte.getZoom(), 15));
    message(`Vous êtes ici, à ${Math.round(coords.accuracy)} m près.`);
  }, (e) => message(e.code === 1 ? "Localisation refusée. Autorisez-la dans les réglages du navigateur." : "Position introuvable. Réessayez à l'extérieur."),
  { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
}

function ouvrirLieu(id) {
  const l = M.lieu(id);
  ouvrirFeuille(l.nom, () => {
    const v = (selection().visites.get(id) ?? []);
    return html`
      ${l.adresse && html`<p>${l.adresse}</p>`}
      ${l.position === 'a_verifier' && html`<p>${badge('a_verifier', 'position à vérifier')}</p>`}
      ${v.length === 0 && html`<p>${l.arret ? 'Point de passage de vos trajets.' : 'Point de correspondance : aucune étape ici.'}</p>`}
      ${v.map(({ jour, numero, e, t }) => html`<section class="visite ${classeJour(jour)}">
        <p class="sur-titre"><span class="puce ${classeJour(jour)}">${numero}</span> ${dateLongue(jour)}, ${e.libelleHeure ?? heure(e.heure)}</p>
        <h3>${e.titre}</h3>
        ${e.prix && html`<p>${prix(e.prix)}</p>`}
        ${t && html`<div class="trajet-bloc"><h4>${ico(t.choisi.principal, 22)}Pour venir : ${t.choisi.nom}</h4>
          <p>Partir à ${heure(t.quitter)} · ${duree(t.choisi.duree)} · ${prixMode(t.choisi)} ${badge(t.choisi.statut)}</p>${segments(t.choisi, t.quitterInstant)}
          ${t.modes.length > 1 && html`<button class="btn" data-action="ouvrir-trajet" data-id="${e.id}">Autre transport</button>`}</div>`}
      </section>`)}
      <a class="btn btn-plein btn-large" href="${M.lienItineraire(l)}" target="_blank" rel="noopener">${ico('itineraire', 20)}Itinéraire</a>`;
  });
}
