// PWA glue: registers the service worker (http/https only; not in the exe/APK) and keeps it fresh.
'use strict';
(function () {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(reg => {
      // an installed iPhone app can stay open for days: look for a new version whenever it comes back to the front
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => { /* offline mode is a bonus, never an error */ });
    // ask Safari not to evict the saved game
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  });
})();
