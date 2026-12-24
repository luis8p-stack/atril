// Atril · service worker: funciona sin conexión y recibe PDFs desde el menú Compartir.
const VERSION = 'atril-2.3';
const SHARED = 'atril-compartido';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== SHARED).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === 'POST' && url.pathname.endsWith('/compartir')) { e.respondWith(receiveShare(req)); return; }
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') { e.respondWith(page(req)); return; }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req)));
});

// Con internet trae la versión más nueva (y la guarda); sin internet, la guardada.
async function page(req) {
  const cache = await caches.open(VERSION);
  try {
    const net = await Promise.race([
      fetch(req),
      new Promise((_, rej) => setTimeout(() => rej(new Error('lento')), 5000)),
    ]);
    if (net && net.ok) cache.put('./index.html', net.clone());
    return net;
  } catch {
    return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
  }
}

// "Compartir → Atril": guarda el PDF y abre la app para que lo lea.
async function receiveShare(req) {
  try {
    const form = await req.formData();
    const file = form.getAll('pdf').find((f) => f && f.size);
    if (file) {
      const c = await caches.open(SHARED);
      await c.put('./archivo-compartido', new Response(file, {
        headers: { 'Content-Type': 'application/pdf', 'X-Nombre': encodeURIComponent(file.name || 'compartido.pdf') },
      }));
    }
  } catch { /* sin archivo */ }
  return Response.redirect(new URL('./?compartido=1', self.registration.scope).href, 303);
}
