// AD-VENTURE service worker: precaches the whole game so it works offline.
// tools/build-web.js replaces __BUILD__ with a hash of all files and __FILES__ with the file list,
// so every deploy that changes anything gets a new cache name -> the new version installs and the old
// cache is deleted. (When served straight from the repo, the placeholders stay and the cache is "dev".)
'use strict';
const BUILD = "1a4ea78ebd";
const FILES = ["./","index.html","manifest.webmanifest","src/ball-gen.js","src/ball.js","src/bolt-gen.js","src/bolt-mix.js","src/bolt.js","src/bridge-gen.js","src/bridge.js","src/crowd-gen.js","src/crowd.js","src/doodle-levels.js","src/doodle-sim.js","src/doodle.js","src/fx.js","src/hole-gen.js","src/hole.js","src/jam-gen.js","src/jam.js","src/knife-gen.js","src/knife.js","src/main.js","src/merge-sim.js","src/merge.js","src/meta.js","src/music.js","src/park-gen.js","src/park.js","src/pin-levels.js","src/pin-sim.js","src/pin-water.js","src/pin.js","src/pin2-levels.js","src/pwa.js","src/rope-levels.js","src/rope-sim.js","src/rope.js","src/runner-gen.js","src/runner.js","src/screw-gen.js","src/screw.js","src/sort-gen.js","src/sort.js","src/stack-gen.js","src/stack.js","src/three.min.js","src/timber-econ.js","src/timber-extra.js","src/timber-meta.js","src/timber-music.js","src/timber.js","src/timber3d.js","src/tower-gen.js","src/tower.js","src/updater.js","src/util.js","assets/apple-touch-icon-152.png","assets/apple-touch-icon-167.png","assets/apple-touch-icon.png","assets/icon-192.png","assets/icon-32.png","assets/icon-512.png","assets/pwa-192.png","assets/pwa-512.png","assets/pwa-maskable-512.png"];
const CACHE = 'adventure-' + BUILD;

self.addEventListener('install', e => {
  const list = Array.isArray(FILES) ? FILES : [];
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(list.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('adventure-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// a version left waiting (e.g. its install finished while skipWaiting was not reached) can be told to take over
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('index.html') : Response.error()));
    })
  );
});
