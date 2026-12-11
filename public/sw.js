// UNO pulti — service worker.
// 1) ngrok bepul tarifi brauzerga "Visit Site" ogohlantirish sahifasini ko'rsatadi —
//    bu yerda barcha so'rovlarga "ngrok-skip-browser-warning" sarlavhasi qo'shiladi, ogohlantirish chiqmaydi.
// 2) Pult sahifasi va uning fayllari telefonda saqlanadi: ilova bosilganda darhol ochiladi,
//    yangi versiya esa orqa fonda yuklab olinadi (o'zgargan bo'lsa, sahifa o'zi yangilanadi).
'use strict';

const CACHE = 'uno-pult-v4';
const SKIP = { 'ngrok-skip-browser-warning': '1' };
// Telefonda saqlanadigan fayllar (sahifa ochilishi uchun keraklilari)
const SHELL = ['/control', '/display.html?preview=1', '/common.js', '/qrcode.js', '/manifest.json', '/apple-touch-icon.png', '/icon-192.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) =>
    fetch(u, { headers: SKIP, credentials: 'same-origin' }).then((r) => (r.ok && !r.redirected ? c.put(u, r) : null)).catch(() => {})))));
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

const OFFLINE = '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<body style="font:18px system-ui;padding:30px;background:#0b0906;color:#f4ecdb">Kompyuter bilan aloqa yo‘q. Zaldagi kompyuter yoqiq va UNO Monitor ishlayotganini tekshiring.' +
  '<p><a href="/control" style="color:#e2c98a">Qayta urinish</a></p>';

// Saqlangan nusxa kaliti (faqat pult qobig'i uchun)
function shellKey(url) {
  if (url.pathname === '/control' || url.pathname === '/control.html' || url.pathname === '/') return '/control';
  if ((url.pathname === '/display.html' || url.pathname === '/display') && url.searchParams.has('preview') && !url.searchParams.has('t')) return '/display.html?preview=1';
  if (['/common.js', '/qrcode.js', '/manifest.json', '/apple-touch-icon.png', '/icon-192.png'].includes(url.pathname)) return url.pathname;
  return '';
}

// Tarmoqdan olib, saqlab qo'yamiz; sahifa (control) o'zgargan bo'lsa ochiq oynalarga "yangilandi" deymiz
async function refresh(key, url, mode) {
  const res = await fetch(url, { headers: SKIP, credentials: 'same-origin', redirect: 'follow' });
  // Login sahifasiga yo'naltirilsa (sessiya tugagan) — saqlanmaydi, foydalanuvchini login'ga olib boramiz
  if (res.redirected || !res.ok) return res;
  const c = await caches.open(CACHE);
  if (key === '/control') {
    const old = await c.match(key);
    const [a, b] = [old ? await old.clone().text() : '', await res.clone().text()];
    await c.put(key, res.clone());
    if (old && a !== b) (await self.clients.matchAll({ type: 'window' })).forEach((cl) => cl.postMessage({ uno: 'updated' }));
  } else {
    await c.put(key, res.clone());
  }
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || req.method !== 'GET') return; // POST'larga sarlavhani sahifaning o'zi qo'shadi
  // Sahifa sarlavhani o'zi qo'shgan so'rovlar (API, jonli oqim) — service worker'siz, to'g'ridan-to'g'ri (tezroq va uzilmaydi)
  if (req.headers.get('ngrok-skip-browser-warning')) return;
  if ((url.pathname === '/display' && !url.searchParams.has('preview')) || url.searchParams.get('role') === 'display') return; // zaldagi ekranga tegmaymiz

  const key = shellKey(url);
  if (key) {
    // Saqlangan nusxa bo'lsa — darhol beramiz, orqa fonda yangilaymiz
    e.respondWith((async () => {
      const cached = await caches.match(key);
      const fresh = refresh(key, url.href).catch(() => null);
      if (cached) { e.waitUntil(fresh); return cached; }
      const res = await fresh;
      if (res && res.redirected && req.mode === 'navigate') return Response.redirect(res.url, 302);
      return res || new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    })());
    return;
  }

  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(url.href, { headers: withSkip(req), credentials: 'same-origin', redirect: 'follow' });
        // Safari service worker'dan yo'naltirilgan javobni qabul qilmaydi — yangi manzilga qayta yo'naltiramiz
        if (res.redirected) return Response.redirect(res.url, 302);
        return res;
      } catch (err) {
        return new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  // Qolgan GET so'rovlar (API, rasmlar, jonli yangilanishlar oqimi) — sarlavha bilan
  // Rasm/video so'rovlari "no-cors" rejimida keladi va ularga sarlavha qo'shib bo'lmaydi — o'z manzilimiz bo'lgani uchun same-origin qilib qayta yaratamiz
  const fresh = new Request(url.href, { method: 'GET', headers: withSkip(req), mode: 'same-origin', credentials: 'same-origin', cache: req.cache === 'only-if-cached' ? 'default' : req.cache });
  e.respondWith(fetch(fresh).catch(() => Response.error()));
});
