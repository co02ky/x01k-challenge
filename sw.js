// X01k-Challenge – Service Worker
// Liefert die App aus dem Cache (offline) und holt im Hintergrund neue Versionen.
// Ist eine neue index.html da, zeigt die App oben „Neue Version verfügbar – tippen zum Aktualisieren“.
// Für eine neue index.html muss hier nichts geändert werden. CACHE nur hochzählen,
// wenn sich Icons, Schriften oder die Liste FILES ändern.
const CACHE = 'x01k-v30';
const FILES = [
  './', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  './fonts/barlow-latin-400-normal.woff2', './fonts/barlow-latin-500-normal.woff2', './fonts/barlow-latin-600-normal.woff2',
  './fonts/barlow-condensed-latin-500-normal.woff2', './fonts/barlow-condensed-latin-600-normal.woff2', './fonts/barlow-condensed-latin-700-normal.woff2'
];
const PAGE = new URL('./', self.registration.scope).href;
const INDEX = new URL('./index.html', self.registration.scope).href;

self.addEventListener('install', e => {
  // cache: 'reload' umgeht den HTTP-Cache, damit wirklich die neuen Dateien gespeichert werden
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Alle offenen App-Fenster über eine neue Version informieren
async function notify() {
  const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  cs.forEach(c => c.postMessage({ type: 'update' }));
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const isPage = req.mode === 'navigate' || url.href.split(/[?#]/)[0] === PAGE || url.href.split(/[?#]/)[0] === INDEX;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const old = hit && isPage ? hit.clone() : null;
    const net = fetch(req).then(async res => {
      if (!res || !res.ok) return res;
      if (old) {
        // Seite: nur bei geändertem Inhalt speichern (unter beiden Adressen) und Bescheid geben
        const fresh = res.clone();
        if ((await old.text()) !== (await res.clone().text())) {
          await Promise.all([PAGE, INDEX].map(k => c.put(k, fresh.clone())));
          await notify();
        }
      } else await c.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || (req.mode === 'navigate' ? c.match(INDEX) : Response.error());
  }));
});
