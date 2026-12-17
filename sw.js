// Service worker for the web version only (the Android app loads files from inside the APK).
// Network first, so updates show at once; falls back to the cache when offline.
const CACHE = 'thrive360-v8';
const SHELL = ['./', './index.html', './css/app.css', './js/app.js', './js/rules.js', './js/reps.js', './js/store.js', './js/api.js', './js/native.js', './js/steps.js', './js/pose.js', './js/run.js', './js/webrun.js', './js/icons.js', './js/game.js', './js/avatar.js', './js/monsters.js', './js/help.js', './js/maxout.js', './js/nutrition.js', './js/routine.js', './js/slash.js', './js/foodart.js', './js/config.js', './vendor/fonts/rajdhani-500.woff2', './vendor/fonts/rajdhani-600.woff2', './vendor/fonts/rajdhani-700.woff2', './manifest.webmanifest', './icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.includes('/android/')) return; // Android app updates are never cached here
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request)),
  );
});
