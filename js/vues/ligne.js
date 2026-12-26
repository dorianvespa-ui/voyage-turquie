// Cadre d'une ligne : prochains passages, tableau complet, stations, sources.
import * as M from '../model.js';
import * as H from '../horaires.js';
import { html, brut, ico, heure, duree, dateLongue, lira, badge, champ, choix, pastille, ouvrirFeuille, rafraichirFeuille, MODES } from '../ui.js';

let vue = null; // { id, rang, type, instant, trajet }

/** contexte : { de, vers, instant } venus d'un trajet du programme, tous facultatifs. */
export function ouvrir(id, { de, vers, instant } = {}) {
  const l = H.ligne(id);
  if (!l) return;
  const trouve = de ? H.rangTableau(l, de, vers) : -1;
  const t = instant ? Number(instant) : null;
  const repere = t ?? (M.phase() === 'pendant' ? M.maintenant() : M.instant(M.donnees().config.debut, '18:00'));
  vue = { id, rang: Math.max(0, trouve), instant: t, type: H.typeJour(M.dateDe(repere)) };
  ouvrirFeuille(l.titre, contenu, { empiler: true });
}

export const changements = {
  'ligne-tableau': (el) => { vue.rang = Number(el.value); rafraichirFeuille(); },
  'ligne-jour': (el) => { vue.type = el.value; rafraichirFeuille(); },
};

const liste = (p, instant) => (H.tropLoin(p, instant) ? html`<p>Aucun départ dans les 2 h.${p.length > 0 && html` Prochain à <b>${heure(p[0].heure)}</b>.`}</p>` : html`<p class="passages-suivants">${p.map((x) => html`<b>${heure(x.heure)}</b>`)}</p>`);

function prochains(t) {
  const blocs = [];
  const bloc = (titre, instant) => {
    const boucle = H.boucleA(t, instant);
    blocs.push(html`<div class="resultat"><span>${titre}</span>
      ${boucle ? html`<b>Toutes les ${boucle}</b><span>Heures non publiées à cet arrêt en journée.</span>` : liste(H.passages(t, instant, 4), instant)}
      ${t.decalage && html`<span class="doux">Heures estimées</span>`}</div>`);
  };
  if (vue.instant) bloc(`Pour votre trajet, ${dateLongue(M.dateDe(vue.instant))} dès ${heure(M.enHeure(vue.instant))}`, vue.instant);
  if (M.phase() === 'pendant' && !(vue.instant && Math.abs(vue.instant - M.maintenant()) < 10)) bloc('Maintenant', M.maintenant());
  return blocs;
}

function tableau(l) {
  const t = l.tableaux[vue.rang];
  const { types } = H.donnees();
  const nomType = types.find(([k]) => k === vue.type)[1];
  const d = H.departs(t, vue.type);
  const freq = H.frequence(t, vue.type);
  const boucle = t.boucle?.[vue.type];
  const nuit = t.nuit?.[{ semaine: 'vendredi', samedi: 'samedi' }[vue.type]];
  return html`
    ${l.tableaux.length > 1
    ? champ('Arrêt et direction', html`<select data-change="ligne-tableau" name="tableau">${l.tableaux.map((x, i) => html`<option value="${i}" ${i === vue.rang && brut('selected')}>${x.arret} → ${x.vers}</option>`)}</select>`)
    : html`<p><b>${t.arret} → ${t.vers}</b></p>`}
    ${prochains(t)}
    <div class="segmente segmente-3" role="radiogroup" aria-label="Type de jour">${types.map(([v, n]) => html`
      <label><input type="radio" name="type-jour" value="${v}" data-change="ligne-jour" ${v === vue.type && brut('checked')}><span>${n}</span></label>`)}</div>
    <dl class="chiffres chiffres-3">
      <div><dt>Premier</dt><dd>${heure(M.enHeure(d[0]))}</dd></div>
      <div><dt>Dernier</dt><dd>${heure(M.enHeure(d.at(-1)))}</dd></div>
      ${freq && html`<div><dt>10h à 17h</dt><dd>~${duree(freq)}</dd></div>`}</dl>
    ${boucle && html`<p class="alerte alerte-douce">${ico('infos', 20)}<span>De ${heure(boucle[0])} à ${heure(boucle[1])} : un bus toutes les ${boucle[2]}, sans heure publiée.</span></p>`}
    <table class="grille"><caption>${t.decalage ? 'Passages estimés' : 'Départs'}, ${nomType.toLowerCase()}</caption>
      <thead><tr><th scope="col">Heure</th><th scope="col">Minutes</th></tr></thead>
      <tbody>${H.grille(t, vue.type).map(([h, m]) => html`<tr><th scope="row">${Number(h)}h</th><td>${m.map((x) => html`<span>${x}</span>`)}</td></tr>`)}</tbody></table>
    ${nuit && html`<div><h3>Métro de nuit, ${vue.type === 'samedi' ? 'nuit de samedi à dimanche' : 'nuit de vendredi à samedi seulement'}</h3>
      <p>${nuit.split(' ').map(heure).join(', ')}</p></div>`}
    ${t.note && html`<p class="note">${t.note}</p>`}`;
}

function prixLigne(l) {
  if (l.prixTexte) return l.prixTexte;
  const t = M.donnees().tarifs.find((x) => x.id === l.tarif);
  if (!t) return null;
  return html`${t.min ? `${lira(t.min)} à ${lira(t.max)}` : lira(t.montant)} par personne ${badge(t.statut)}`;
}

function contenu() {
  const l = H.ligne(vue.id);
  const alerteDate = vue.instant ? H.alerteJour(M.dateDe(vue.instant)) : M.phase() === 'pendant' ? H.alerteJour(M.aujourdhui()) : null;
  const prix = prixLigne(l);
  const fait = (nom, valeur) => valeur && html`<div><dt>${nom}</dt><dd>${valeur}</dd></div>`;
  return html`
    <p class="ligne-tete">${pastille(l.id)}<span>${MODES[l.mode]} · ${l.parcours}</span></p>
    <p>${l.usage}</p>
    ${l.alerte && html`<p class="alerte">${ico('alerte', 20)}<span>${l.alerte}</span></p>`}
    ${alerteDate && html`<p class="alerte alerte-douce">${ico('infos', 20)}<span>${alerteDate}</span></p>`}
    ${l.tableaux.length ? tableau(l) : html`<div class="resultat">${l.amplitudes.map(([jour, a, b, note]) => html`
      <span>${jour}</span><b>${b ? `${heure(a)} à ${heure(b)}` : a}</b>${note && html`<span>${note}</span>`}`)}</div>`}
    <dl class="faits">
      ${fait('Durée', l.duree)}
      ${fait('Prix', prix)}
      ${fait('Correspondances', l.correspondances)}
      ${fait('Arrêts', l.stations.join(' · '))}
    </dl>
    ${(l.notes ?? []).map((n) => html`<p class="note">${n}</p>`)}
    <p class="doux">${badge(l.statut, l.texteStatut)} Relevé le ${dateLongue(l.source.releve)}. Un retard ou un avis de dernière minute n'apparaît pas ici.</p>
    <div class="rangee">${[...(l.liens ?? []), l.source].map((x) => html`<a class="btn btn-long" href="${x.url}" target="_blank" rel="noopener">${x === l.source ? `Source : ${x.nom}` : x.nom}${ico('externe', 18)}</a>`)}</div>`;
}
