// PWA glue: registers the service worker (http/https only; not in the exe/APK) and keeps it fresh.
'use strict';
(function () {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  window.addEventListener('load', () => {
    // A new version: sw.js installs it in the background and takes over (skipWaiting + claim), but this page
    // still runs the old files, so the Home screen offers "New version ready · Reload" (src/updater.js).
    const hadController = !!navigator.serviceWorker.controller;
    const ready = () => { if (window.Updater) window.Updater.webReady(); };
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) ready(); });
    navigator.serviceWorker.register('sw.js').then(reg => {
      if (reg.waiting && hadController) reg.waiting.postMessage('skipWaiting'); // the prompt shows once it has taken over
      // an installed iPhone app can stay open for days: look for a new version whenever it comes back to the front
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => { /* offline mode is a bonus, never an error */ });
    // ask Safari not to evict the saved game
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  });
})();
