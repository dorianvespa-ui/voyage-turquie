import * as S from '../store.js';
import * as M from '../model.js';
import { html, brut, ico, pastille, boutonLigneEtape, eur, heure, duree, dateLongue, prix, prixMode, boutonItineraire, rangeeJours, classeJour, badge } from '../ui.js';

export const titre = 'Programme';
export const court = 'Étapes';

export function jourAffiche(param) {
  if (M.jour(param)) return param;
  const auj = M.aujourdhui();
  return M.jour(auj) ? auj : M.donnees().jours[0].date;
}

function blocTrajet(e, t) {
  const seul = t.modes.length === 1;
  const corps = html`
    <span class="trajet-nom">${ico(t.choisi.principal, 22)}<b>${t.choisi.nom}</b></span>
    ${t.choisi.lignes.length > 0 && html`<span class="pastilles">${t.choisi.lignes.map(pastille)}</span>`}
    <span>${t.depart ? `Départ ${heure(t.depart)}` : `Partir vers ${heure(t.quitter)}`} · ${duree(t.choisi.duree)} · ${prixMode(t.choisi)}</span>
    <span class="badges">${badge(t.choisi.statut)} ${t.aVerifier && badge('a_verifier', 'horaire à vérifier')}</span>`;
  return html`<li class="frise-trajet trace-${t.choisi.principal}">
    <span class="rail" aria-hidden="true"></span>
    ${seul ? html`<div class="trajet-btn">${corps}</div>`
    : html`<button class="trajet-btn trajet-actif" data-action="ouvrir-trajet" data-id="${e.id}">${corps}<span class="lien">${t.choisi.lignes.length ? 'Horaires et autres transports' : 'Comparer les transports'}</span></button>`}
  </li>`;
}

function blocEtape(e, numero, enCours) {
  const fait = Boolean(S.lire().faits[e.id]);
  const remplace = M.remplaceePar(e.id);
  const t = M.trajet(e);
  return html`
    ${t && blocTrajet(e, t)}
    <li class="frise-etape ${fait && 'est-fait'} ${enCours && 'en-cours'}" id="etape-${e.id}">
      <span class="rail" aria-hidden="true"><span class="station">${fait ? ico('coche', 18) : numero}</span></span>
      <div class="etape-corps">
        <p class="etape-meta"><b class="etape-heure">${e.libelleHeure ?? heure(e.heure)}</b>${e.nuit && ' (nuit)'}${e.duree && ` · ${duree(e.duree)}`}
          ${e.fixe && html`<span class="badge">fixe</span>`} ${e.horaireStatut && badge(e.horaireStatut, 'horaire à vérifier')} ${enCours && html`<span class="badge badge-plein">en cours</span>`}</p>
        <h2>${e.titre}</h2>
        ${remplace ? html`<p class="note">Remplacé par l'option « ${remplace.nom} ». Son prix n'est plus compté.</p>` : e.prix && html`<p>${prix(e.prix)}</p>`}
        ${e.alerte && html`<p class="alerte">${ico('alerte', 20)}<span>${e.alerte}</span></p>`}
        ${e.note && html`<p class="note">${e.note}</p>`}
        <div class="rangee">
          <label class="btn btn-case"><input type="checkbox" data-change="fait" data-id="${e.id}" ${fait && brut('checked')}>Fait</label>
          ${boutonItineraire(e)}
          ${boutonLigneEtape(e)}
          <button class="btn-ico" data-action="modifier-etape" data-id="${e.id}" aria-label="Modifier ou déplacer : ${e.titre}">${ico('modifier', 22)}</button>
        </div>
      </div>
    </li>`;
}

export function rendre(param) {
  const date = jourAffiche(param);
  const j = M.jour(date);
  const liste = M.etapesDu(date);
  const b = M.budget().parJour.find((x) => x.date === date);
  const { enCours } = M.reperes();
  const options = M.donnees().options.filter((o) => o.jour === date && S.lire().options[o.id]);
  const supprimees = M.supprimeesDorigine().filter((e) => e.jour === date);
  return html`
    <div class="collant">${rangeeJours(date, 'voir-jour')}</div>
    <div class="page ${classeJour(date)}">
      <header class="jour-tete"><h1>${j.titre}</h1><p>${dateLongue(date)} · ${eur(b.prevu)} prévus</p></header>
      ${liste.length === 0 && html`<p class="carte">Aucune étape ce jour. Ajoutez-en une ci-dessous.</p>`}
      <ol class="frise-jour">${liste.map((e, i) => blocEtape(e, i + 1, enCours?.id === e.id))}</ol>
      ${options.length > 0 && html`<section class="carte"><h2>Options activées</h2>${options.map((o) => html`<p><b>${o.nom}</b><br>${prix(o.prix)}</p>`)}</section>`}
      <button class="btn btn-large btn-plein" data-action="ajouter-etape" data-id="${date}">${ico('plus', 20)}Ajouter une étape</button>
      ${supprimees.length > 0 && html`<section class="carte"><h2>Étapes supprimées</h2>${supprimees.map((e) => html`
        <div class="ligne"><span>${e.titre}</span><button class="btn" data-action="retablir-etape" data-id="${e.id}">Rétablir</button></div>`)}</section>`}
    </div>`;
}
