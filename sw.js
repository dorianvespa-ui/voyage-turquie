// Hors connexion : l'app est gardée en entier, les tuiles seulement si elles ont été vues.
const APP = 'istanbul-app-v2';
const TUILES = 'istanbul-tuiles-v1';
const MAX_TUILES = 500;
const DONNEES = ['data/trip.json', 'data/horaires.json'];

const FICHIERS = [
  './', 'css/app.css', 'css/frise.svg', ...DONNEES, 'manifest.webmanifest',
  'js/app.js', 'js/store.js', 'js/model.js', 'js/horaires.js', 'js/ui.js', 'js/icons.js',
  'js/vues/aujourdhui.js', 'js/vues/programme.js', 'js/vues/carte.js', 'js/vues/transports.js',
  'js/vues/budget.js', 'js/vues/infos.js', 'js/vues/feuilles.js', 'js/vues/ligne.js',
  'js/vendor/leaflet/leaflet.js', 'js/vendor/leaflet/leaflet.css',
  'fonts/barlow-latin-400-normal.woff2', 'fonts/barlow-latin-ext-400-normal.woff2',
  'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-latin-ext-600-normal.woff2',
  'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-ext-600-normal.woff2',
  'fonts/barlow-condensed-latin-700-normal.woff2', 'fonts/barlow-condensed-latin-ext-700-normal.woff2',
  'icons/icone.svg', 'icons/icone-180.png', 'icons/icone-192.png', 'icons/icone-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP)
    .then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((noms) => Promise.all(noms.filter((n) => n.startsWith('istanbul-') && n !== APP && n !== TUILES).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.hostname === 'tile.openstreetmap.org') return e.respondWith(tuile(e));
  if (url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  const fichierDonnees = DONNEES.find((f) => url.pathname.endsWith(f));
  if (fichierDonnees) e.respondWith(donnees(request, fichierDonnees));
  else e.respondWith(fichier(e));
});

async function rafraichir(cle, requete) {
  const r = await fetch(requete, { cache: 'no-cache' });
  if (r.ok) (await caches.open(APP)).put(cle, r.clone());
  return r;
}

// Prix, programme et horaires : le réseau d'abord, pour voir une correction tout de suite.
// Sans réponse en 2,5 s, la copie gardée prend le relais.
async function donnees(request, cle) {
  const garde = await caches.match(request, { cacheName: APP, ignoreSearch: true });
  const reseau = rafraichir(cle, request);
  if (!garde) return reseau;
  const attente = new Promise((ok) => { setTimeout(() => ok(garde), 2500); });
  return Promise.race([reseau.then((r) => (r.ok ? r : garde)).catch(() => garde), attente]);
}

// Le reste : la copie gardée tout de suite, puis mise à jour pour la prochaine ouverture.
async function fichier(e) {
  const cle = e.request.mode === 'navigate' ? './' : e.request;
  const garde = await caches.match(cle, { cacheName: APP, ignoreSearch: true });
  const reseau = rafraichir(cle, e.request.mode === 'navigate' ? './' : e.request);
  if (!garde) return reseau;
  e.waitUntil(reseau.catch(() => {}));
  return garde;
}

// Tuiles déjà vues uniquement : aucun préchargement, conformément aux règles d'OpenStreetMap.
async function tuile(e) {
  const cache = await caches.open(TUILES);
  const garde = await cache.match(e.request);
  const reseau = fetch(e.request).then(async (r) => {
    if (r.ok) {
      await cache.put(e.request, r.clone());
      const cles = await cache.keys();
      await Promise.all(cles.slice(0, Math.max(0, cles.length - MAX_TUILES)).map((k) => cache.delete(k)));
    }
    return r;
  });
  if (!garde) return reseau;
  e.waitUntil(reseau.catch(() => {}));
  return garde;
}
