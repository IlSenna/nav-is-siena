/* NAV IS Siena - service worker
   - uso offline: l'app resta in cache dopo il primo avvio con rete
   - aggiornamenti: a ogni avvio l'app cerca la versione nuova (rete prima, cache solo se manca la rete o è lenta)
   Questo file di solito non va mai modificato: gli aggiornamenti dell'app si fanno cambiando index.html. */
const CACHE = 'navis-cache-v1';
const KEY = self.registration.scope;   // chiave della pagina principale in cache

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    try{ const c = await caches.open(CACHE); await c.add(new Request(KEY, { cache: 'reload' })); }catch(err){}
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n !== CACHE).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;                      // niente cache per lo script Google e altri siti
  if (req.mode === 'navigate'){ e.respondWith(pageNetworkFirst(req)); return; }
  if (/\.(png|jpe?g|webp|svg|ico|woff2?|ttf|json|webmanifest)$/i.test(url.pathname)){ e.respondWith(assetSWR(req)); }
});

async function pageNetworkFirst(req){
  const cache = await caches.open(CACHE);
  try{
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);   // rete lenta: parte subito la copia salvata
    const res = await fetch(KEY, { cache: 'no-cache', signal: ctl.signal });
    clearTimeout(t);
    if (res && res.ok){ cache.put(KEY, res.clone()); return res; }
  }catch(err){}
  return (await cache.match(KEY)) || new Response('Nessuna connessione e app non ancora salvata sul telefono.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

async function assetSWR(req){
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  const net = fetch(req).then(res => { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await net) || new Response('', { status: 504 });
}
