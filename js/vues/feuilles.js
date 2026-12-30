// Feuilles partagées par plusieurs écrans : trajet, étape, dépense.
import * as S from '../store.js';
import * as M from '../model.js';
import { html, brut, ico, champ, choix, comparaison, ouvrirFeuille, fermerFeuille, message, lireNombre, dateCourte, eur, lira } from '../ui.js';

const jours = () => M.donnees().jours.map((j) => [j.date, `${dateCourte(j.date)}, ${j.titre}`]);
const enTexte = (n) => (n === null || n === undefined ? '' : String(n).replace('.', ','));
const erreur = (form, texte) => {
  const z = form.querySelector('.erreur');
  z.textContent = texte;
  z.hidden = false;
  z.scrollIntoView({ block: 'nearest' });
};
const choixDevise = (devise) => html`
  <div class="segmente" role="radiogroup" aria-label="Devise">
    <label><input type="radio" name="devise" value="TRY" ${devise !== 'EUR' && brut('checked')}><span>₺</span></label>
    <label><input type="radio" name="devise" value="EUR" ${devise === 'EUR' && brut('checked')}><span>€</span></label>
  </div>`;

// ---------- Trajet ----------

export function ouvrirTrajet(id) {
  const t = M.trajet(M.etape(id));
  ouvrirFeuille(`${t.de} → ${t.vers}`, () => {
    const e = M.etape(id);
    const tr = e && M.trajet(e);
    return tr ? html`${comparaison(e, tr)}<p class="doux">Durées estimées. Le mode choisi compte dans le budget.</p>` : '';
  });
}

// ---------- Étape ----------

const TYPES = [['visite', 'Visite'], ['repas', 'Repas'], ['balade', 'Balade'], ['repos', 'Repos'], ['evenement', 'Événement'], ['vol', 'Vol']];

export function ouvrirEtape(id, date) {
  const e = id ? M.etape(id) : { jour: date, heure: '12:00', duree: 60, type: 'visite', lieu: null, categorie: 'autre', prix: null };
  const p = e.prix;
  const t = id && M.trajet(e);
  const modifiee = id && M.origine(id) && S.lire().etapes[id];
  ouvrirFeuille(id ? 'Modifier ou déplacer' : 'Ajouter une étape', () => html`
    <form data-submit="etape" data-id="${id ?? ''}" class="formulaire" novalidate>
      ${champ('Titre', html`<input name="titre" value="${e.titre ?? ''}" required maxlength="200" autocomplete="off">`)}
      <fieldset class="bloc"><legend>Quand</legend>
        ${champ('Jour', html`<select name="jour">${choix(jours(), e.jour)}</select>`)}
        <div class="deux">
          ${champ('Heure', html`<input type="time" name="heure" value="${e.heure}" required>`)}
          ${champ('Durée (min)', html`<input name="duree" inputmode="numeric" value="${enTexte(e.duree)}">`)}
        </div>
        ${e.fixe && html`<p class="doux">Heure fixe dans le programme d'origine.</p>`}
        <label class="case"><input type="checkbox" name="nuit" ${e.nuit && brut('checked')}><span>Après minuit, dans la nuit de ce jour</span></label>
        ${id && html`<label class="case"><input type="checkbox" name="suite"><span>Décaler aussi la suite de la journée, sauf heures fixes</span></label>`}
      </fieldset>
      <fieldset class="bloc"><legend>Où</legend>
        ${champ('Lieu', html`<select name="lieu"><option value="">Autre lieu (cherché par son titre)</option>${choix(M.donnees().lieux.filter((l) => !l.arret).map((l) => [l.id, l.nom]), M.lieu(e.lieu)?.id)}</select>`)}
        ${champ("Trajet d'arrivée", html`<select name="trajet">
          ${t && html`<option value="garder" selected>${t.de} → ${t.vers} (actuel)</option>`}
          <option value="">Aucun, sur place</option>
          ${choix(M.toutesLiaisons().map((l) => [l.valeur, l.nom]))}</select>`)}
      </fieldset>
      <fieldset class="bloc"><legend>Prix</legend>
        <div class="deux">
          ${champ('Montant', html`<input name="montant" inputmode="decimal" value="${enTexte(p?.montant)}" placeholder="Aucun">`)}
          <div class="champ"><span>Devise</span>${choixDevise(p?.devise ?? 'TRY')}</div>
        </div>
        <div class="deux">
          ${champ('Prix', html`<select name="par">${choix([['groupe', 'pour 2'], ['personne', 'par pers.']], p?.par ?? 'groupe')}</select>`)}
          ${champ('Fiabilité', html`<select name="statut">${choix([['verifie', 'vérifié'], ['estime', 'estimé'], ['a_verifier', 'à vérifier']], p?.statut ?? 'estime')}</select>`)}
        </div>
        <div class="deux">
          ${champ('Catégorie', html`<select name="categorie">${choix(M.donnees().categories.map((c) => [c.id, c.nom]), e.categorie ?? 'autre')}</select>`)}
          ${champ('Type', html`<select name="type">${choix(TYPES, e.type)}</select>`)}
        </div>
      </fieldset>
      ${champ('Note', html`<textarea name="note" rows="3" maxlength="2000">${e.note ?? ''}</textarea>`)}
      <p class="erreur" role="alert" hidden></p>
      <button class="btn btn-plein" type="submit">Enregistrer</button>
      ${id && html`<div class="rangee">
        ${modifiee && html`<button type="button" class="btn" data-action="retablir-etape" data-id="${id}">${ico('annuler', 20)}Version d'origine</button>`}
        <button type="button" class="btn btn-danger" data-action="supprimer-etape" data-id="${id}">${ico('supprimer', 20)}Supprimer</button></div>`}
    </form>`, { fige: true });
}

/** Ne garde que ce qui diffère de trip.json : une correction du fichier reste ainsi visible. */
function garderDifferences(e, base) {
  if (!base) return e;
  const forme = (v) => JSON.stringify(v || null);
  return Object.fromEntries(Object.entries(e).filter(([k, v]) => forme(v) !== forme(base[k])));
}

export function enregistrerEtape(form) {
  const f = new FormData(form);
  const id = form.dataset.id || null;
  const titre = f.get('titre').trim();
  if (!titre) return erreur(form, 'Donnez un titre à cette étape.');
  if (!f.get('heure')) return erreur(form, "Indiquez l'heure.");
  const lireOuVide = (k) => (f.get(k).trim() ? lireNombre(f.get(k)) : undefined);
  const montant = lireOuVide('montant');
  const dureeLue = lireOuVide('duree');
  if (montant === null) return erreur(form, 'Le montant doit être un nombre, par exemple 12,50.');
  if (dureeLue === null) return erreur(form, 'La durée doit être un nombre de minutes, par exemple 90.');

  const avant = id ? M.etape(id) : null;
  const n = {
    titre,
    jour: f.get('jour'),
    heure: f.get('heure'),
    nuit: f.has('nuit'),
    duree: dureeLue ?? null,
    type: f.get('type'),
    categorie: f.get('categorie'),
    note: f.get('note').trim(),
    prix: montant === undefined
      ? (avant?.prix?.montant === null ? avant.prix : null)
      : { montant, devise: f.get('devise'), par: f.get('par'), statut: f.get('statut') },
  };
  // Le lieu « @aeroport » reste un alias tant qu'on ne choisit pas un autre lieu.
  const lieuAvant = avant && M.lieu(avant.lieu)?.id;
  n.lieu = avant && (f.get('lieu') || undefined) === lieuAvant ? avant.lieu : f.get('lieu') || null;

  const delta = avant ? M.enMinutes(n.heure) + (n.nuit ? 1440 : 0) - M.enMinutes(avant.heure) - (avant.nuit ? 1440 : 0) : 0;
  if (delta) n.libelleHeure = null;
  const choixTrajet = f.get('trajet');
  if (choixTrajet === 'garder') n.trajet = delta ? M.decaler(avant, delta).trajet ?? avant.trajet : avant.trajet;
  else if (!choixTrajet) n.trajet = null;
  else {
    const [liaison, sens] = choixTrajet.split('|');
    n.trajet = { liaison, sens, mode: M.donnees().liaisons.find((l) => l.id === liaison).modes[0].id };
  }

  const suivantes = avant && delta && f.has('suite')
    ? M.etapesDu(avant.jour).filter((e) => e.id !== id && !e.fixe && M.debutEtape(e) > M.debutEtape(avant)) : [];
  const annuler = S.pointDeRetour();
  const cle = id ?? S.nouvelId('e');
  const prixChange = JSON.stringify(n.prix) !== JSON.stringify(avant?.prix ?? null);
  const c = M.cout(n.prix);
  S.modifier((s) => {
    if (!id) n.ajout = true;
    if (choixTrajet !== 'garder') delete s.modes[cle];
    s.etapes[cle] = garderDifferences({ ...s.etapes[cle], ...n }, id && M.origine(id));
    if (!Object.keys(s.etapes[cle]).length) delete s.etapes[cle];
    // La dépense déjà notée pour cette étape suit son prix et son nouveau titre.
    const liees = avant ? M.depensesDe(avant, s.depenses) : [];
    liees.forEach((d) => { d.etape = cle; });
    if (prixChange && c.montant > 0 && liees.length === 1 && M.estFait(avant)) Object.assign(liees[0], { montant: c.montant, devise: c.devise });
    suivantes.forEach((e) => { s.etapes[e.id] = { ...s.etapes[e.id], ...M.decaler(e, delta) }; });
  });
  fermerFeuille();
  const ou = !prixChange || !c.eur ? '' : M.estFait(M.etape(cle)) ? ` ${eur(c.eur)} comptés dans Dépensé.` : ` ${eur(c.eur)} dans Prévu. Cochez « Fait » pour les compter dans Dépensé.`;
  message(`${id ? 'Étape enregistrée.' : 'Étape ajoutée.'}${ou}`, { nom: 'Annuler', faire: annuler });
}

export function supprimerEtape(id) {
  const annuler = S.pointDeRetour();
  S.modifier((s) => {
    s.supprimees[id] = true;
    if (s.etapes[id]?.ajout) delete s.etapes[id];
  });
  fermerFeuille();
  message('Étape supprimée, avec son trajet.', { nom: 'Annuler', faire: annuler });
}

export function retablirEtape(id) {
  const annuler = S.pointDeRetour();
  S.modifier((s) => { delete s.etapes[id]; delete s.modes[id]; delete s.supprimees[id]; });
  fermerFeuille();
  message("Étape remise comme à l'origine.", { nom: 'Annuler', faire: annuler });
}

// ---------- Dépense ----------

export function formulaireDepense(d = {}) {
  const auj = M.phase() === 'pendant' ? M.aujourdhui() : '';
  return html`
    <form data-submit="depense" class="formulaire" novalidate>
      <div class="deux">
        ${champ('Montant pour 2', html`<input name="montant" inputmode="decimal" data-saisie="conversion" value="${enTexte(d.montant)}" autocomplete="off" placeholder="0">`)}
        <div class="champ"><span>Devise</span>${choixDevise(d.devise ?? 'TRY')}</div>
      </div>
      <input type="hidden" name="etape" value="${d.etape ?? ''}">
      <p class="doux conversion" aria-live="polite"></p>
      <div class="deux">
        ${champ('Catégorie', html`<select name="categorie">${choix(M.donnees().categories.map((c) => [c.id, c.nom]), d.categorie ?? 'repas')}</select>`)}
        ${champ('Jour', html`<select name="date">${choix([['', 'Hors jour'], ...M.donnees().jours.map((j) => [j.date, dateCourte(j.date)])], d.date ?? auj)}</select>`)}
      </div>
      ${champ('Libellé (facultatif)', html`<input name="note" maxlength="200" value="${d.note ?? ''}" autocomplete="off">`)}
      <p class="erreur" role="alert" hidden></p>
      <button class="btn btn-plein" type="submit">${ico('plus', 20)}Ajouter la dépense</button>
    </form>`;
}

export function ouvrirDepense(d) {
  ouvrirFeuille('Noter une dépense', () => formulaireDepense(d), { fige: true });
}

/** Dépense préremplie avec le prix prévu d'une étape. */
export function depenseDepuisEtape(id) {
  const e = M.etape(id);
  const c = M.cout(e.prix);
  ouvrirDepense({ montant: c.montant ? Math.round(c.montant * 100) / 100 : undefined, devise: c.devise, categorie: e.categorie, date: e.jour, note: e.titre, etape: id });
}

export function afficherConversion(form) {
  const m = lireNombre(form.montant.value);
  const devise = new FormData(form).get('devise');
  form.querySelector('.conversion').textContent = !m ? '' : devise === 'TRY' ? `Soit ${eur(M.versEur(m, 'TRY'))}` : `Soit ${lira(M.versTry(m, 'EUR'))}`;
}

export function enregistrerDepense(form) {
  const f = new FormData(form);
  const montant = lireNombre(f.get('montant'));
  if (!montant) return erreur(form, 'Entrez un montant supérieur à zéro, par exemple 340 ou 12,50.');
  const d = { id: S.nouvelId('d'), montant, devise: f.get('devise'), categorie: f.get('categorie'), date: f.get('date') || null, note: f.get('note').trim(), etape: f.get('etape') || undefined };
  const annuler = S.pointDeRetour();
  S.modifier((s) => { s.depenses.push(d); });
  fermerFeuille();
  message(`Dépense ajoutée : ${d.devise === 'EUR' ? eur(montant) : lira(montant)}.`, { nom: 'Annuler', faire: annuler });
}
