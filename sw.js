// AD-VENTURE service worker: precaches the whole game so it works offline.
// tools/build-web.js replaces __BUILD__ with a hash of all files and __FILES__ with the file list,
// so every deploy that changes anything gets a new cache name -> the new version installs and the old
// cache is deleted. (When served straight from the repo, the placeholders stay and the cache is "dev".)
'use strict';
const BUILD = '__BUILD__';
const FILES = '__FILES__'; // replaced by a JSON array at build time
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
