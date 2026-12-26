// Newest files first, saved copies when offline.
const CACHE = 'musiofile-5', FILES = ['./', 'index.html', 'style.css', 'config.js', 'db.js', 'app.js', 'vendor/nostr-tools.js', 'manifest.webmanifest', 'icons/192.png'];
addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'no-cache'})))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('musiofile-') && x !== CACHE).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // no-cache: ask GitHub whether the file changed, so updates show at once
  e.respondWith(fetch(e.request.url, {cache: 'no-cache'}).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then(k => k.put(e.request, c))) } return r }).catch(async () => (await caches.match(e.request, {ignoreSearch: true})) || Response.error()));
});
