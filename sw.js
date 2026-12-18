// Service worker leży w katalogu głównym, bo domyślnie obejmuje tylko
// swój katalog i podkatalogi.

// Prefiks odróżnia nasze cache od cache innych projektów w tej samej domenie
// (na GitHub Pages wszystkie projekty użytkownika mają wspólną domenę).
const CACHE_PREFIX = 'password-generator-';
// Wersję trzeba podnieść przy każdej zmianie plików aplikacji.
const CACHE_NAME = `${CACHE_PREFIX}v2`;

// Ścieżki są względne wobec położenia sw.js.
const APP_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/app.js',
  './js/generator.js',
  './js/settings.js',
  './js/pwa.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' omija pamięć HTTP przeglądarki. Bez tego nowa wersja
  // cache mogłaby zostać wypełniona starymi plikami.
  const requests = APP_FILES.map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(requests)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ),
    ),
  );
});

// Strona wysyła tę wiadomość po kliknięciu „Odśwież”.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(respond(request));
});

async function respond(request) {
  // Szukamy tylko we własnym cache. Samo caches.match() przeszukałoby też
  // cache innych aplikacji z tej domeny.
  const cache = await caches.open(CACHE_NAME);

  if (request.mode === 'navigate') {
    // Parametry w adresie (np. ?source=pwa) nie zmieniają treści strony.
    const cachedPage = await cache.match(request, { ignoreSearch: true });
    if (cachedPage) return cachedPage;
    try {
      return await fetch(request);
    } catch {
      // Offline: dowolna nawigacja w zakresie aplikacji dostaje zapisaną stronę.
      return cache.match('./index.html');
    }
  }

  // Cache first: pliki aplikacji są w cache od instalacji, sieć jest awaryjna.
  const cached = await cache.match(request);
  return cached || fetch(request);
}
