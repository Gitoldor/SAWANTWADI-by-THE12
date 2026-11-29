/* Remove the retired offline-cache feature from devices that previously installed it. */
(function () {
  "use strict";
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistrations().then(function (registrations) {
      registrations.forEach(function (registration) {
        var scriptURL = registration.active && registration.active.scriptURL ||
          registration.waiting && registration.waiting.scriptURL ||
          registration.installing && registration.installing.scriptURL || "";
        if (scriptURL.indexOf("/service-worker.js") !== -1) {
          registration.unregister();
        }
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
