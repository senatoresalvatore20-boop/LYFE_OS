// Service worker di LifeOS: rende l'app utilizzabile offline.
// Strategia: tutto dalla cache (veloce e offline in palestra). Gli aggiornamenti arrivano
// quando cambia VERSIONE: la nuova versione si scarica in background e si attiva
// solo quando tocchi "Aggiorna". I dati (IndexedDB) non passano mai da qui.

const VERSIONE = '1.3.0'; // deve essere uguale a js/versione.js
const CACHE = 'lifeos-' + VERSIONE;

const FILE = [
  './',
  'index.html',
  'manifest.json',
  'css/app.css',
  'js/app.js',
  'js/versione.js',
  'js/util.js',
  'js/db.js',
  'js/store.js',
  'js/scheda.js',
  'js/progressione.js',
  'js/calcoli.js',
  'js/parser-salute.js',
  'js/grafici.js',
  'js/report.js',
  'js/backup.js',
  'js/demo.js',
  'js/timer.js',
  'js/guida.js',
  'js/dieta.js',
  'js/viste/oggi.js',
  'js/viste/palestra.js',
  'js/viste/dieta.js',
  'js/viste/corpo.js',
  'js/viste/salute.js',
  'js/viste/report.js',
  'js/viste/impostazioni.js',
  'data/scheda-2027-a.json',
  'data/dieta.txt',
  'icons/icon.svg',
  'icons/favicon-32.png',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(FILE.map(f => new Request(f, { cache: 'reload' }))))
  );
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const chiavi = await caches.keys();
    await Promise.all(chiavi.filter(k => k.startsWith('lifeos-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

// "Aggiorna" nell'app manda questo messaggio
self.addEventListener('message', e => {
  if (e.data === 'ATTIVA') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      const pagina = await cache.match('index.html');
      if (pagina) return pagina;
    }
    const trovato = await cache.match(req, { ignoreSearch: true });
    if (trovato) return trovato;
    try {
      return await fetch(req);
    } catch (err) {
      if (req.mode === 'navigate') {
        const pagina = await cache.match('index.html');
        if (pagina) return pagina;
      }
      throw err;
    }
  })());
});
