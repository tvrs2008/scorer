// Keeps the notebook working offline. Stores only the app's own files, never poems.
// Raise the number whenever any file here changes, so phones pick up the new version.
const CACHE = 'poet-v1';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'sound.js', 'store.js', 'forms.js', 'prompts.js', 'words.txt', 'calls.json', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('poet-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (e.request.url.endsWith('/calls.json')) { // open calls go stale, so try the network first
      try {
        const r = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(5000) });
        if (r.ok) { await c.put('calls.json', r.clone()); return r; }
      } catch {}
    }
    return await c.match(e.request, { ignoreSearch: true }) || fetch(e.request);
  })());
});
