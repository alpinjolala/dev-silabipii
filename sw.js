/**
 * sw.js — Service Worker SILabIPII v2.3.0
 * Hanya meng-cache aset statis lokal; API Google Apps Script TIDAK PERNAH di-cache SW!
 */
const CACHE_NAME = 'silabipii-static-v2.3.0';
const ASSETS = [
  './',
  './index.html',
  './css/style.css?v=2.3.0',
  './js/config.js?v=2.3.0',
  './js/turbo-api.js?v=2.3.0',
  './js/struk-engine.js?v=2.3.0',
  './js/app-core.js?v=2.3.0',
  './js/app-modules.js?v=2.3.0',
  './manifest.json'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = e.request.url;
  // Aturan gas-scale-turbo2: API GAS & Google OAuth TIDAK PERNAH di-cache SW!
  if (e.request.method !== 'GET' || url.includes('script.google.com') || url.includes('googleapis.com') || url.includes('accounts.google.com')) {
    return;
  }
  e.respondWith(
    caches.match(e.request).then((cached) => {
      const net = fetch(e.request).then((resp) => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, clone));
        }
        return resp;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
