import * as S from '../store.js';
import * as M from '../model.js';
import { html, brut, ico, badge } from '../ui.js';
import { reservationUtile } from './aujourdhui.js';

export const titre = 'Infos';

const caseListe = (x, genre, coche, extra) => html`<li><label class="case">
  <input type="checkbox" data-change="${genre}" data-id="${x.id}" ${coche && brut('checked')}><span>${x.texte}${extra}</span></label>
  ${x.lien && html`<a class="lien-externe" href="${x.lien}" target="_blank" rel="noopener">${new URL(x.lien).hostname.replace('www.', '')}${ico('externe', 18)}</a>`}</li>`;

export function rendre() {
  const { infos, config } = M.donnees();
  const s = S.lire();
  const hotel = M.lieu('hotel');
  const reserver = infos.aReserver.filter(reservationUtile);
  const reste = (l, etat) => l.filter((x) => !etat[x.id]).length;
  return html`<div class="page">
    <header class="jour-tete"><h1>Infos</h1></header>
    <section class="carte"><h2>${ico('hotel')}Hôtel</h2><p><b>${hotel.nom}</b><br>${hotel.adresse}</p>
      <a class="btn" href="${M.lienItineraire(hotel)}" target="_blank" rel="noopener">${ico('itineraire', 20)}Itinéraire</a></section>

    <section class="carte"><h2>${ico('calendrier')}À réserver</h2><p class="doux">${reste(reserver, s.reserves)} sur ${reserver.length} à faire</p>
      <ul class="liste-cases">${reserver.map((r) => caseListe(r, 'reserve', s.reserves[r.id], html`<br><span class="doux">${r.quand}</span>`))}</ul></section>

    <section class="carte"><h2>${ico('alerte')}À vérifier</h2><p class="doux">${reste(infos.aVerifier, s.verifies)} sur ${infos.aVerifier.length} à faire</p>
      <ul class="liste-cases">${infos.aVerifier.map((v) => caseListe(v, 'verifie', s.verifies[v.id]))}</ul></section>

    ${infos.sections.map((x) => html`<section class="carte"><h2>${ico(x.icone)}${x.titre}</h2>
      <ul class="puces">${x.points.map((p) => html`<li>${p}</li>`)}</ul>
      ${x.liens && html`<div class="rangee">${x.liens.map((l) => html`<a class="btn" href="${l.url}" target="_blank" rel="noopener">${l.nom}${ico('externe', 18)}</a>`)}</div>`}</section>`)}

    <section class="carte"><h2>${ico('partager')}Passer le suivi sur l'autre téléphone</h2>
      <p>Envoyez le fichier depuis ce téléphone, puis importez-le sur l'autre. Le suivi reste sinon sur chaque appareil.</p>
      <div class="rangee"><button class="btn btn-plein" data-action="exporter">${ico('exporter', 20)}Exporter</button>
        <label class="btn btn-fichier">${ico('importer', 20)}Importer<input type="file" id="fichier-import" class="sr" accept=".json,.txt,application/json,text/plain" data-change="importer"></label></div></section>

    <section class="carte"><h2>${ico('aujourdhui')}Affichage</h2>
      <div class="segmente segmente-3" role="radiogroup" aria-label="Thème">${[['auto', 'Auto'], ['clair', 'Clair'], ['sombre', 'Sombre']].map(([v, n]) => html`
        <label><input type="radio" name="theme" value="${v}" data-change="theme" ${s.theme === v && brut('checked')}><span>${n}</span></label>`)}</div></section>

    <section class="carte"><h2>${ico('infos')}Fiabilité des prix</h2>
      <p>${badge('verifie')} relevé et confirmé.</p><p>${badge('estime')} ordre de grandeur.</p><p>${badge('a_verifier')} donnée incertaine ou manquante.</p>
      <p class="doux">${config.aeroport.note}</p></section>

    <section class="carte"><h2>Remettre à zéro</h2><p>Efface les dépenses, les coches et vos modifications sur ce téléphone.</p>
      <button class="btn btn-danger" data-action="demander-effacer">${ico('supprimer', 20)}Tout effacer</button></section>
    <p class="doux centre">Carte : contributeurs OpenStreetMap et Leaflet. Icônes : Lucide.</p></div>`;
}
