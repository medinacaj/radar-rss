// Lectura sin conexión: siempre se intenta la red primero; la copia solo se usa si falla.
const CACHE = 'radar-v2-1';
const SHELL = ['./', 'styles.css', 'app.js', 'base.js', 'historia.js', 'portada.js', 'agenda.js', 'ajustes.js', 'icono.svg', 'fonts/inter-latin-variable.woff2'];
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)));
});
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('radar-') && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  url.search = ''; url.hash = ''; // Una sola copia por archivo, sin importar su versión.
  event.respondWith((async () => {
    try {
      const reply = await fetch(event.request);
      if (reply.ok) { const copy = reply.clone(); event.waitUntil(caches.open(CACHE).then(cache => cache.put(url.href, copy)).catch(() => {})); }
      return reply;
    } catch (error) {
      const copy = await caches.match(url.href) || (event.request.mode === 'navigate' && await caches.match(self.registration.scope));
      if (copy) return copy;
      throw error;
    }
  })());
});
