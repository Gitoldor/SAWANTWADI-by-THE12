/* Remove the retired offline-cache feature from devices that previously installed it. */
(function () {
  "use strict";
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistrations().then(function (registrations) {
      registrations.forEach(async function (registration) {
        var workerURLs = [
          registration.active && registration.active.scriptURL,
          registration.waiting && registration.waiting.scriptURL,
          registration.installing && registration.installing.scriptURL
        ].filter(Boolean);
        var hasPushSubscription = false;
        try { hasPushSubscription = !!(await registration.pushManager.getSubscription()); } catch (_) {}
        var hasDotsPushWorker = workerURLs.some(function (url) { return url.indexOf("/dots-push-sw.js") !== -1; });
        var hasLegacyWorker = workerURLs.some(function (url) { return url.indexOf("/service-worker.js") !== -1; });
        if (hasLegacyWorker && !hasDotsPushWorker && !hasPushSubscription) registration.unregister();
      });
    }).catch(function () {});
  }
  if ("caches" in window) {
    caches.keys().then(function (names) {
      return Promise.all(names.filter(function (name) {
        return name.indexOf("sawantwadi-static-") === 0;
      }).map(function (name) { return caches.delete(name); }));
    }).catch(function () {});
  }
})();
