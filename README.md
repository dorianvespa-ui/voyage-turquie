# Istanbul 2026

Programme, carte, transports et budget de notre voyage, du 29/12/2026 au 03/01/2027. Site statique en HTML, CSS et JavaScript, sans compilation ni compte.

## Lancer en local

```bash
python3 -m http.server 8000
```

Ouvrir ensuite <http://localhost:8000>. Ouvrir `index.html` d'un double-clic ne marche pas : les modules JavaScript demandent un serveur.

Pour essayer une autre date (heure d'Istanbul) : <http://localhost:8000/?date=2026-12-31T18:00>.

## Mettre en ligne avec GitHub Pages

1. Fusionner la branche dans `main`.
2. Sur GitHub : **Settings › Pages › Deploy from a branch**, choisir `main` et `/ (root)`, puis **Save**.
3. Après une ou deux minutes, ouvrir l'adresse indiquée sur chaque téléphone.
4. Installer l'app : sur iPhone, Safari, **Partager › Sur l'écran d'accueil** ; sur Android, Chrome, **⋮ › Installer l'application**.
5. Ouvrir une fois l'app installée avec une connexion. Elle marche ensuite sans réseau.

Sur iPhone, installer l'app avant de noter des dépenses : Safari et l'app installée ne partagent pas leurs données.

Le dépôt et le site sont publics : les dates et l'adresse de l'hôtel sont lisibles par tous. Le suivi (dépenses, coches) reste sur chaque téléphone.

## Changer une donnée

Le programme, les prix et les trajets sont dans `data/trip.json`, les horaires des lignes dans `data/horaires.json`. L'app prend la nouvelle version dès la prochaine ouverture avec connexion.

| Pour changer | Où |
|---|---|
| Un tarif de transport | `tarifs` |
| Le prix ou l'heure d'une étape | `jours › etapes` |
| Les modes d'un trajet | `liaisons › modes` |
| Le taux de départ, les repères du budget | `config` |
| Une option | `options` |
| Les horaires d'une ligne | `horaires.json` : `lignes › tableaux` |

Un prix s'écrit dans sa devise d'origine :

```json
{ "montant": 340, "devise": "TRY", "par": "personne", "statut": "a_verifier" }
```

- `devise` : `TRY` ou `EUR`
- `par` : `personne` ou `groupe`
- `statut` : `verifie`, `estime` ou `a_verifier`
- `montant` : `null` si le prix est inconnu ; il est alors signalé et non compté

Dans `horaires.json`, chaque ligne a un ou plusieurs tableaux (un arrêt, une direction) :

- `horaires` : les départs `semaine`, `samedi` et `dimanche`, séparés par des espaces. Avant 04:00, un départ appartient à la soirée de la veille.
- `decalage` : minutes à ajouter quand les heures sont celles du terminus et non de l'arrêt.
- `boucle` : période sans heure publiée, avec sa fréquence.
- `lieux` et `dessert` : les `id` de lieux de `trip.json` qui relient le tableau aux trajets.
- `jours` et `alertes`, en tête de fichier : type de jour et avertissement de chaque date du voyage.

Un trajet pointe vers une ligne par `ligne` (`"M2"`, `"50E"`…). `attente` compte les minutes d'attente.

**Si l'aéroport n'est pas IST** : ajouter le bon aéroport dans `lieux`, mettre son `id` dans `config.aeroport.lieu`, puis revoir les modes et les prix de la liaison `aeroport-hotel`.

## Passer le suivi d'un téléphone à l'autre

**Infos › Exporter** sur le premier, puis **Infos › Importer** sur le second. « Réunir » garde les dépenses des deux ; « Remplacer » efface le suivi du téléphone.

## Budget

**Prévu** additionne les prix du programme. **Dépensé** additionne les dépenses notées et les prix saisis dans les étapes cochées « Fait ». Une étape qui a déjà sa dépense notée n'est comptée qu'une fois.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `js/app.js` | Démarrage, navigation, actions |
| `js/model.js` | Dates d'Istanbul, prix, trajets, budget |
| `js/horaires.js` | Lecture des horaires, prochains passages |
| `js/store.js` | Suivi dans `localStorage`, export, import |
| `js/ui.js`, `js/icons.js` | Éléments d'interface |
| `js/vues/` | Un fichier par écran, plus les formulaires (`feuilles.js`) et le cadre d'une ligne (`ligne.js`) |
| `sw.js` | Mode hors connexion. Ajouter tout nouveau fichier à sa liste `FICHIERS` |

Les tuiles de carte viennent d'OpenStreetMap et ne sont gardées qu'une fois vues (500 au plus).

Bibliothèques incluses : Leaflet 1.9.4 (BSD-2), icônes Lucide (ISC), police Figtree (OFL).
