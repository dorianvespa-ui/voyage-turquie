import * as S from '../store.js';
import * as M from '../model.js';
import { html, ico, boutonLigneEtape, eur, heure, duree, dateLongue, prix, prixMode, segments, boutonItineraire, classeJour, badge } from '../ui.js';

export const titre = "Aujourd'hui";
export const court = 'Jour';

const entete = (sur, grand, sous) => html`
  <section class="hero"><div class="hero-verre">
    <p class="hero-sur">${sur}</p>
    <h1 class="hero-grand">${grand}</h1>
    ${sous && html`<p class="hero-sous">${sous}</p>`}
  </div></section>`;

function compteARebours(cible) {
  const m = Math.max(0, Math.ceil(cible - M.maintenant()));
  const j = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (j >= 1) return `${j} jour${j > 1 ? 's' : ''}${h ? ` et ${h} h` : ''}`;
  return h ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${m} min`;
}

const dans = (instant) => {
  const m = Math.round(instant - M.maintenant());
  if (m < 0) return null;
  return m < 1 ? 'maintenant' : m < 1440 ? `dans ${duree(m)}` : null;
};

function carteEtape(e, intitule) {
  const t = M.trajet(e);
  const quand = e.nuit ? 'cette nuit' : e.jour !== M.aujourdhui() ? dateLongue(e.jour) : null;
  const depart = t && t.quitterInstant >= M.maintenant() ? dans(t.quitterInstant) : null;
  return html`
    <section class="carte carte-etape ${classeJour(e.jour)}">
      <p class="sur-titre">${intitule}${quand && ` · ${quand}`}</p>
      <h2>${e.titre}</h2>
      <p class="etape-meta"><b class="etape-heure">${e.libelleHeure ?? heure(e.heure)}</b>${e.duree && ` · ${duree(e.duree)}`} ${e.horaireStatut && badge(e.horaireStatut, 'horaire à vérifier')}</p>
      ${e.prix && html`<p>${prix(e.prix)}</p>`}
      ${e.alerte && html`<p class="alerte">${ico('alerte', 20)}<span>${e.alerte}</span></p>`}
      ${t && html`<div class="trajet-bloc">
        <h3>${ico(t.choisi.principal, 22)}${t.choisi.nom}</h3>
        <p><b>Partir à ${heure(t.quitter)}</b>${depart && ` (${depart})`}${t.depart && t.depart !== t.quitter && html`, départ à ${heure(t.depart)}`} · ${duree(t.choisi.duree)} · ${prixMode(t.choisi)}</p>
        ${t.aVerifier && html`<p>${badge('a_verifier', 'horaire à vérifier')}</p>`}
        ${segments(t.choisi, t.quitterInstant)}
      </div>`}
      ${e.note && html`<p class="note">${e.note}</p>`}
      <div class="rangee">${boutonItineraire(e, 'btn btn-plein')}${boutonLigneEtape(e)}
        ${t && t.modes.length > 1 && html`<button class="btn" data-action="ouvrir-trajet" data-id="${e.id}">Autre transport</button>`}
        <button class="btn" data-action="fait" data-id="${e.id}">${ico('coche', 20)}Fait</button></div>
    </section>`;
}

function depensesDuJour(date) {
  const b = M.budget();
  const j = b.parJour.find((x) => x.date === date);
  const liste = b.depenses.filter((d) => d.date === date);
  return html`
    <section class="carte">
      <h2>Dépenses du jour</h2>
      <dl class="chiffres"><div><dt>Dépensé</dt><dd>${eur(j.depense)}</dd></div><div><dt>Prévu</dt><dd>${eur(j.prevu)}</dd></div></dl>
      ${liste.length === 0 && html`<p class="doux">Rien de noté pour ce jour.</p>`}
      <button class="btn btn-large" data-action="nouvelle-depense">${ico('plus', 20)}Noter une dépense</button>
    </section>`;
}

function aReserver() {
  const s = S.lire();
  const reste = M.donnees().infos.aReserver.filter((r) => reservationUtile(r) && !s.reserves[r.id]);
  if (!reste.length) return '';
  return html`<section class="carte"><h2>Encore à réserver</h2>
    <ul class="puces">${reste.map((r) => html`<li>${r.texte}<br><span class="doux">${r.quand}</span></li>`)}</ul>
    <a class="btn btn-large" href="#infos">Voir la liste</a></section>`;
}
export const reservationUtile = (r) => {
  const o = S.lire().options;
  return (!r.option || o[r.option]) && (!r.saufOption || !o[r.saufOption]);
};

export function rendre() {
  const phase = M.phase();
  const date = M.aujourdhui();
  const { enCours, prochaine } = M.reperes();

  if (phase === 'avant') {
    const premiere = M.etapes()[0];
    const cible = premiere ? M.debutEtape(premiere) : M.instant(M.donnees().config.debut, '00:00');
    return html`
      ${entete(dateLongue(date), compteARebours(cible), premiere && `avant : ${premiere.titre.toLowerCase()}, ${dateLongue(premiere.jour)} à ${heure(premiere.heure)}`)}
      <div class="page">${aReserver()}
      ${prochaine && carteEtape(prochaine, 'Première étape')}
      <a class="btn btn-large" href="#programme">Voir le programme</a></div>`;
  }

  if (phase === 'apres') {
    const b = M.budget();
    return html`
      ${entete(dateLongue(date), 'Voyage terminé', `Du ${dateLongue(M.donnees().config.debut)} au ${dateLongue(M.donnees().config.fin)}`)}
      <div class="page"><section class="carte"><h2>Bilan</h2>
        <dl class="chiffres"><div><dt>Dépensé</dt><dd>${eur(b.depense)}</dd></div><div><dt>Prévu</dt><dd>${eur(b.prevu)}</dd></div></dl>
        <a class="btn btn-large" href="#budget">Voir le budget</a></section></div>`;
  }

  const j = M.jour(date);
  const n = M.donnees().jours.indexOf(j) + 1;
  return html`
    ${entete(`Jour ${n} sur ${M.donnees().jours.length}`, dateLongue(date), j.titre)}
    <div class="page">
      ${enCours && carteEtape(enCours, 'En ce moment')}
      ${prochaine ? carteEtape(prochaine, 'Prochaine étape') : !enCours && html`<section class="carte"><h2>Plus rien de prévu</h2><p>Toutes les étapes sont passées ou cochées.</p></section>`}
      ${depensesDuJour(date)}
      <a class="btn btn-large" href="#programme/${date}">Voir toute la journée</a>
    </div>`;
}
