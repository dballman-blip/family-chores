// Family Chores service worker. Bump VERSION (and APP_VERSION in index.html) on each release.
const VERSION = 'fc-v4';
const SHELL = ['./', './index.html', './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png'];

// Same-origin manifest with this family's start_url. A blob: manifest can't carry an
// https start_url (it would be cross-origin), and a fixed "./" drops ?family= on install.
function manifestFor(u) {
  const fid = u.searchParams.get('family');
  const valid = fid && /^[A-Za-z0-9]{20,64}$/.test(fid);
  const base = new URL('./', u);
  base.search = ''; base.hash = '';
  const start = new URL(base.href);
  if (valid) start.searchParams.set('family', fid);
  const manifest = {
    name: 'Ballman Family Chores', short_name: 'Chores', id: base.href,
    start_url: start.href, scope: base.href, display: 'standalone',
    background_color: '#fff4e6', theme_color: '#fff4e6',
    icons: [
      {src: new URL('icon-192.png', base).href, sizes: '192x192', type: 'image/png', purpose: 'any maskable'},
      {src: new URL('icon-512.png', base).href, sizes: '512x512', type: 'image/png', purpose: 'any maskable'}
    ]
  };
  return new Response(JSON.stringify(manifest), {headers: {'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-store'}});
}

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin && u.pathname.endsWith('/manifest.json') && (u.searchParams.has('family') || u.searchParams.has('sw'))) {
    e.respondWith(manifestFor(u));
    return;
  }
  if (u.origin === location.origin) {            // app shell: network first, cache fallback. ignoreSearch keeps ?family= working offline.
    e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(VERSION).then(ca => ca.put(r, c)); } return res; })
      .catch(() => caches.match(r, {ignoreSearch: true}).then(m => m || caches.match('./index.html'))));
  } else if (u.hostname === 'cdn.jsdelivr.net' && u.pathname.startsWith('/npm/')) {   // pinned libraries (supabase-js, QR): cache first so the app opens offline
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { const c = res.clone(); caches.open(VERSION).then(ca => ca.put(r, c)); return res; })));
  } // everything else (Supabase API / realtime traffic) passes through untouched
});
