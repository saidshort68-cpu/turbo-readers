// Fonctionne hors connexion : réseau d'abord, copie locale sinon.
// La bêta a son propre cache : elle ne mélange jamais ses fichiers avec ceux de la vraie version.
const CACHE = (/beta/i.test(location.pathname) ? 'turbo-beta-' : 'turbo-') + 'v15';
const FILES = ['./','index.html','style.css','content.js','app.js','school.js','learn.js','fr.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch:true })));
});
