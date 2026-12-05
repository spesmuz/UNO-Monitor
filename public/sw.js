// UNO pulti — service worker: iPhone bosh ekranidagi ilova bitta bosishda ochilishi uchun.
// ngrok bepul tarifi brauzerga har safar "Visit Site" ogohlantirish sahifasini ko'rsatadi.
// Bu yerda barcha so'rovlarga "ngrok-skip-browser-warning" sarlavhasi qo'shiladi — ogohlantirish chiqmaydi.
'use strict';

const CACHE = 'uno-pult-v2';
const SHELL = ['/control', '/common.js', '/qrcode.js', '/manifest.json', '/apple-touch-icon.png', '/icon-192.png'];
const SKIP = { 'ngrok-skip-browser-warning': '1' };

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { headers: SKIP })).catch(() => {})))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

function withSkip(req) {
  const h = new Headers(req.headers);
  h.set('ngrok-skip-browser-warning', '1');
  return h;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || req.method !== 'GET') return;
  if ((url.pathname === '/display' && !url.searchParams.has('preview')) || url.searchParams.get('role') === 'display') return; // zaldagi ekranga tegmaymiz // POST'larga sarlavhani sahifaning o'zi qo'shadi

  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(url.href, { headers: withSkip(req), credentials: 'same-origin', redirect: 'follow' });
        // Safari service worker'dan yo'naltirilgan javobni qabul qilmaydi — yangi manzilga qayta yo'naltiramiz
        if (res.redirected) return Response.redirect(res.url, 302);
        if (res.ok && url.pathname === '/control') caches.open(CACHE).then((c) => c.put('/control', res.clone())).catch(() => {});
        return res;
      } catch (err) {
        const cached = await caches.match(url.pathname === '/' ? '/control' : url.pathname);
        return cached || new Response('<meta charset="utf-8"><body style="font:18px system-ui;padding:30px;background:#0b0906;color:#f4ecdb">Kompyuter bilan aloqa yo‘q. Zaldagi kompyuter yoqiq va UNO Monitor ishlayotganini tekshiring.', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  // Qolgan GET so'rovlar (API, rasmlar, jonli yangilanishlar oqimi) — sarlavha bilan
  // Rasm/video so'rovlari "no-cors" rejimida keladi va ularga sarlavha qo'shib bo'lmaydi — o'z manzilimiz bo'lgani uchun same-origin qilib qayta yaratamiz
  const fresh = new Request(url.href, { method: 'GET', headers: withSkip(req), mode: 'same-origin', credentials: 'same-origin', cache: req.cache === 'only-if-cached' ? 'default' : req.cache });
  e.respondWith(fetch(fresh).catch(() => caches.match(url.pathname).then((r) => r || Response.error())));
});
