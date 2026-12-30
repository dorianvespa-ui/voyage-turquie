import * as S from '../store.js';
import * as M from '../model.js';
import { html, brut, ico, eur, argent, prix, dateCourte, champ, badge } from '../ui.js';
import { formulaireDepense } from './feuilles.js';

export const titre = 'Budget';

function jauge(b) {
  const reperes = M.donnees().config.budget.reperesEur;
  const [bas, haut] = [reperes[0], reperes.at(-1)];
  const max = Math.max(haut * 1.15, b.prevu * 1.05, b.depense * 1.05);
  const pc = (x) => `${Math.min(100, (x / max) * 100).toFixed(2)}%`;
  const niveau = b.depense > haut ? 'haut' : b.depense > bas ? 'moyen' : 'bas';
  const texte = b.prevu > haut ? `Le prévu dépasse ${eur(haut)} de ${eur(b.prevu - haut)}.`
    : b.prevu >= bas ? `Le prévu tient dans la fourchette de ${bas} à ${eur(haut)}.` : `Le prévu est sous ${eur(bas)}.`;
  return html`
    <figure class="jauge" role="img" aria-label="Dépensé ${eur(b.depense)}, prévu ${eur(b.prevu)}, repères à ${reperes.map(eur).join(' et ')}">
      <div class="jauge-etiquettes jauge-haut"><span class="jauge-prevu" style="left:${pc(b.prevu)}">prévu</span></div>
      <div class="jauge-piste">
        <div class="jauge-plein jauge-${niveau}" style="width:${pc(b.depense)}"></div>
        ${reperes.map((r) => html`<i class="jauge-repere" style="left:${pc(r)}"></i>`)}
        <i class="jauge-curseur" style="left:${pc(b.prevu)}"></i>
      </div>
      <div class="jauge-etiquettes">${reperes.map((r) => html`<span style="left:${pc(r)}">${eur(r)}</span>`)}</div>
    </figure>
    <p>${texte}</p>
    ${b.depense > haut && html`<p class="alerte">${ico('alerte', 20)}<span>Dépenses au-dessus de ${eur(haut)}.</span></p>`}`;
}

const tableau = (legende, lignes) => html`
  <div class="carte"><table class="tableau-budget"><caption>${legende}</caption>
    <thead><tr><th scope="col">${legende === 'Par jour' ? 'Jour' : 'Poste'}</th><th scope="col">Prévu</th><th scope="col">Dépensé</th><th scope="col">Reste</th></tr></thead>
    <tbody>${lignes.map((l) => html`<tr><th scope="row">${l.nom}</th><td>${eur(Math.round(l.prevu))}</td><td>${eur(Math.round(l.depense))}</td><td class="${l.restant < -0.5 && 'negatif'}">${eur(Math.round(l.restant))}</td></tr>`)}</tbody></table></div>`;

export function rendre() {
  const b = M.budget();
  const s = S.lire();
  const { options, categories, config } = M.donnees();
  const nomCategorie = (id) => categories.find((c) => c.id === id)?.nom ?? 'Autres';
  const depenses = [...b.depenses].reverse();
  return html`<div class="page">
    <header class="jour-tete"><h1>Budget</h1><p>Pour ${config.voyageurs}, sur place</p></header>
    <section class="carte">
      <dl class="chiffres chiffres-3">
        <div><dt>Prévu</dt><dd id="total-prevu">${eur(b.prevu)}</dd></div>
        <div><dt>Dépensé</dt><dd id="total-depense">${eur(b.depense)}</dd></div>
        <div><dt>${b.restant < 0 ? 'Dépassement' : 'Restant'}</dt><dd id="total-restant" class="${b.restant < 0 && 'negatif'}">${eur(Math.abs(b.restant))}</dd></div></dl>
      ${jauge(b)}
      ${b.inconnus.length > 0 && html`<p class="alerte">${ico('alerte', 20)}<span>Prix inconnu, non compté : ${b.inconnus.map((x) => x.nom).join(', ')}.</span></p>`}
    </section>

    <h2 class="section">Noter une dépense</h2>
    <div class="carte">${formulaireDepense()}</div>

    <h2 class="section">Options</h2>
    <ul class="carte liste-options">${options.map((o) => html`<li><label class="case">
      <input type="checkbox" data-change="option" data-id="${o.id}" ${s.options[o.id] && brut('checked')}>
      <span><b>${o.nom}</b><br>${prix(o.prix)}${o.note && html`<br><span class="doux">${o.note}</span>`}</span></label></li>`)}</ul>

    <h2 class="section">Détail</h2>
    ${tableau('Par catégorie', b.parCategorie.filter((c) => c.prevu || c.depense))}
    ${tableau('Par jour', b.parJour.map((j) => ({ ...j, nom: j.date ? dateCourte(j.date) : j.titre })))}

    <p class="doux">« Hors jour » : Istanbulkart et dépenses faites avant ou après le voyage.</p>

    <h2 class="section">Dépenses notées</h2>
    ${depenses.length === 0 ? html`<p class="carte">Aucune dépense pour l'instant. Utilisez le formulaire ci-dessus, ou mettez un prix dans une étape cochée « Fait ».</p>` : html`
    <ul class="carte liste-depenses">${depenses.map((d) => html`<li>
      <span><b>${argent(d.montant, d.devise)}</b>${d.devise === 'TRY' && html` <span class="doux">(${eur(M.versEur(d.montant, 'TRY'))})</span>`}<br>${d.note || nomCategorie(d.categorie)}<br><span class="doux">${d.date ? dateCourte(d.date) : 'Hors jour'}${d.note && ` · ${nomCategorie(d.categorie)}`}</span></span>
      ${d.deEtape ? html`<button class="btn-ico" data-action="modifier-etape" data-id="${d.etape}" aria-label="Modifier l'étape ${d.note}">${ico('modifier', 22)}</button>`
      : html`<button class="btn-ico" data-action="supprimer-depense" data-id="${d.id}" aria-label="Supprimer la dépense ${argent(d.montant, d.devise)}">${ico('supprimer', 22)}</button>`}</li>`)}</ul>`}

    <h2 class="section">Taux de change</h2>
    <form class="carte formulaire" data-submit="taux" novalidate>
      ${champ('1 € en livres turques', html`<input name="taux" inputmode="decimal" value="${String(M.taux()).replace('.', ',')}" autocomplete="off">`, s.taux ? `Valeur de départ : ${config.taux.tryParEur} ₺.` : `Relevé le ${config.taux.releve.split('-').reverse().join('/')}.`)}
      <p class="erreur" role="alert" hidden></p>
      <div class="rangee"><button class="btn btn-plein" type="submit">Appliquer</button>
      ${s.taux && html`<button class="btn" type="button" data-action="taux-origine">Revenir à ${config.taux.tryParEur} ₺</button>`}</div>
    </form></div>`;
}
