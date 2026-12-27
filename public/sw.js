const C = 'kb-v1';
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(['/', '/manifest.webmanifest']))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
// network first; if offline, serve the last cached page and scorecard (/state)
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (!['/', '/manifest.webmanifest', '/api/matches/demo/state', '/api/matches/demo/summary'].includes(u.pathname) && !u.pathname.startsWith('/icon')) return;
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
