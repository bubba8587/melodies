// Melodies: offline-first service worker
const CACHE = 'melodies-v19';

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/data.js',
  './js/engine.js',
  './js/ai.js',
  './js/audio.js',
  './js/ui.js',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/hero_banner.jpg',
  './assets/spirit_aura.jpg',
  './assets/biome_water.jpg',
  './assets/biome_forest.jpg',
  './assets/biome_field.jpg',
  './assets/biome_mountain.jpg',
  './assets/biome_village.jpg',
  './assets/animals/alligator.jpg',
  './assets/animals/badger.jpg',
  './assets/animals/bat.jpg',
  './assets/animals/bear.jpg',
  './assets/animals/bee.jpg',
  './assets/animals/boar.jpg',
  './assets/animals/cat.jpg',
  './assets/animals/crow.jpg',
  './assets/animals/deer.jpg',
  './assets/animals/duck.jpg',
  './assets/animals/eagle.jpg',
  './assets/animals/firefly.jpg',
  './assets/animals/flamingo.jpg',
  './assets/animals/fox.jpg',
  './assets/animals/frog.jpg',
  './assets/animals/goat.jpg',
  './assets/animals/hedgehog.jpg',
  './assets/animals/hummingbird.jpg',
  './assets/animals/kangaroo.jpg',
  './assets/animals/kingfisher.jpg',
  './assets/animals/koala.jpg',
  './assets/animals/ladybug.jpg',
  './assets/animals/macaque.jpg',
  './assets/animals/marmot.jpg',
  './assets/animals/meerkat.jpg',
  './assets/animals/mouse.jpg',
  './assets/animals/octopus.jpg',
  './assets/animals/otter.jpg',
  './assets/animals/owl.jpg',
  './assets/animals/parrot.jpg',
  './assets/animals/peacock.jpg',
  './assets/animals/penguin.jpg',
  './assets/animals/phoenix.jpg',
  './assets/animals/platypus.jpg',
  './assets/animals/puma.jpg',
  './assets/animals/rabbit.jpg',
  './assets/animals/raccoon.jpg',
  './assets/animals/ray.jpg',
  './assets/animals/red_panda.jpg',
  './assets/animals/sloth.jpg',
  './assets/animals/snow_owl.jpg',
  './assets/animals/squirrel.jpg',
  './assets/animals/stork.jpg',
  './assets/animals/whisper.jpg',
  './assets/animals/wolf.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isLocal = url.origin === self.location.origin;
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';

  if (!isLocal && !isFont) return;

  // Cache-first with background refresh for local files and Google Fonts
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req).then((res) => {
        if (res && (res.status === 200 || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => cached);

      return cached || fetchPromise;
    })
  );
});
