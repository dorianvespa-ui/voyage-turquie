import * as M from '../model.js';
import * as H from '../horaires.js';
import { html, ico, pastille, boutonLigne, eur, lira, heure, duree, dateLongue, prixMode, comparaison, badge, champ, choix, lireNombre, classeJour } from '../ui.js';

export const titre = 'Transports';
export const court = 'Trajets';

function carteTrajet(e) {
  const t = M.trajet(e);
  return html`
    <details class="carte volet ${classeJour(e.jour)}" id="trajet-${e.id}">
      <summary><span class="volet-corps"><b class="volet-titre">${t.de} → ${t.vers}</b>
        <span class="trajet-nom">${ico(t.choisi.principal, 22)}${t.choisi.nom}</span>
        ${t.choisi.lignes.length > 0 && html`<span class="pastilles">${t.choisi.lignes.map(pastille)}</span>`}
        <span>${heure(t.depart ?? t.quitter)} · ${duree(t.choisi.duree)} · ${prixMode(t.choisi)}</span></span>${ico('chevron')}</summary>
      ${comparaison(e, t)}
    </details>`;
}

const GROUPES = [
  ['Métro', ['metro']], ['Tram et funiculaire', ['tram', 'funiculaire']], ['Bus et metrobüs', ['bus', 'metrobus']], ['Bateau', ['bateau']],
];

function presDeLHotel() {
  const p = M.donnees().proximite;
  return html`<div class="carte"><h2>${ico('metro')}${p.titre}</h2>
    <p class="reponse">${p.reponse}</p><p>${p.texte}</p>
    <ul class="proches">${p.arrets.map((a) => html`<li><b>${a.nom}</b><span class="doux">${a.distance} · ${a.temps}</span>
      <span class="rangee">${a.lignes.map((l) => boutonLigne(l))}</span></li>`)}</ul>
    <p class="doux">${p.note}</p></div>`;
}

const listeLignes = () => (H.disponibles() ? GROUPES.map(([nom, modes]) => html`
  <h3 class="section">${nom}</h3>
  <ul class="carte liste-lignes">${H.donnees().lignes.filter((l) => modes.includes(l.mode)).map((l) => html`
    <li><button data-action="ouvrir-ligne" data-id="${l.id}"><span class="lg-tete">${pastille(l.id)}<span>${l.parcours}</span>${ico('fleche', 20)}</span>
      <span class="doux">${l.usage}</span></button></li>`)}</ul>`) : html`<p class="carte">Les horaires n'ont pas pu se charger. Rouvrez l'app avec une connexion.</p>`);

export function rendre() {
  const { taxi, tarifs, jours, config } = M.donnees();
  const n = config.voyageurs;
  const total = M.budget().parCategorie.filter((c) => ['aeroport', 'transport'].includes(c.id)).reduce((s, c) => s + c.prevu, 0);
  return html`<div class="page">
    <header class="jour-tete"><h1>Transports</h1><p>${eur(total)} prévus pour ${n}, taxis d'aéroport et Istanbulkart compris</p></header>
    <nav class="sommaire" aria-label="Dans cette page">
      <button class="btn" data-action="aller-a" data-id="s-lignes">Lignes</button>
      <button class="btn" data-action="aller-a" data-id="s-trajets">Trajets</button>
      <button class="btn" data-action="aller-a" data-id="s-taxi">Taxi</button>
      <button class="btn" data-action="aller-a" data-id="s-tarifs">Tarifs</button></nav>

    <section id="s-metro">${presDeLHotel()}</section>

    <section id="s-lignes"><h2 class="section">Lignes et horaires</h2>
      <p class="doux">Touchez une ligne pour ouvrir ses horaires, ses arrêts et son prix.</p>
      ${listeLignes()}
    </section>

    <section id="s-trajets"><h2 class="section">Trajets du programme</h2>
      <p class="doux">Touchez un trajet pour le détail, les horaires et les autres moyens. Le mode choisi compte dans le budget. Durées estimées, attente comprise. Le kilométrage des taxis est estimé à vol d'oiseau, puis majoré de moitié.</p>
      ${jours.map((j) => {
        const liste = M.etapesDu(j.date).filter((e) => (M.trajet(e)?.modes.length ?? 0) > 1);
        return liste.length > 0 && html`<h3 class="jour-inter ${classeJour(j.date)}">${dateLongue(j.date)}</h3>${liste.map(carteTrajet)}`;
      })}
    </section>

    <section id="s-taxi"><h2 class="section">Calculer un taxi ou un Uber</h2>
      <form class="carte formulaire" data-submit="rien" data-saisie-form="taxi">
        <div class="formulaire">
          ${champ('Distance (km)', html`<input name="km" id="taxi-km" inputmode="decimal" data-saisie="taxi" value="6" autocomplete="off">`)}
          ${champ('Véhicule', html`<select name="vehicule" data-saisie="taxi">${choix(taxi.vehicules.map((v) => [v.id, v.nom]), 'jaune')}</select>`)}
        </div>
        <output id="taxi-resultat" class="resultat">${resultatTaxi('6', 'jaune')}</output>
        <a class="btn btn-large" href="${taxi.lienUber}" target="_blank" rel="noopener">${ico('externe', 20)}Ouvrir l'app Uber</a>
        ${taxi.notes.map((t) => html`<p class="doux">${t}</p>`)}
      </form>
      <div class="carte"><h3>Barème des taxis</h3><table><thead><tr><th scope="col">Véhicule</th><th scope="col">Départ</th><th scope="col">Par km</th><th scope="col">Mini</th></tr></thead>
        <tbody>${taxi.vehicules.map((v) => html`<tr><th scope="row">${v.nom}</th><td>${lira(v.base)}</td><td>${lira(v.parKm)}</td><td>${lira(v.minimum)}</td></tr>`)}</tbody></table></div>
    </section>

    <section id="s-tarifs"><h2 class="section">Grille des tarifs</h2>
      <p class="doux">Prix par personne avec Istanbulkart, sauf mention contraire.</p>
      <ul class="carte liste-tarifs">${tarifs.map((t) => {
        const c = M.cout(t);
        return html`<li><b>${t.nom}</b>
          <span>${t.montant === null ? 'Prix inconnu' : t.min ? `${lira(t.min)} à ${lira(t.max)}` : lira(t.montant)}${t.par === 'personne' && t.montant !== null && !t.min && html`<span class="doux">, soit ${eur(c.eur)} pour ${n}</span>`} ${badge(t.statut)}</span>
          ${t.note && html`<span class="doux">${t.note}</span>`}</li>`;
      })}</ul>
    </section></div>`;
}

export function resultatTaxi(saisie, vehicule) {
  const km = lireNombre(saisie);
  if (!km) return html`<span class="doux">Entrez une distance, par exemple 6 ou 7,5.</span>`;
  const { bas, haut } = M.prixTaxi(km, vehicule);
  return html`<b>${lira(Math.round(bas))} à ${lira(Math.round(haut))}</b><span>${eur(M.versEur(bas, 'TRY'))} à ${eur(M.versEur(haut, 'TRY'))} par véhicule ${badge('estime', 'estimation')}</span>`;
}
