/* Load notification sharing only when the notification drawer is used. */
(() => {
  'use strict';
  let loading = null;
  let loaded = false;

  function loadNotificationShare() {
    if (loaded) return Promise.resolve();
    if (loading) return loading;

    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = './notification-share.js?v=20261221note1';
      script.async = true;
      script.onload = () => {
        loaded = true;
        resolve();
      };
      script.onerror = () => {
        loading = null;
        console.warn('Notification sharing could not be loaded.');
        reject(new Error('Notification sharing failed to load'));
      };
      document.head.appendChild(script);
    });

    return loading;
  }

  // notification.js exposes its opener only after the async data load.
  // Listen for the actual open event so sharing is initialized reliably.
  document.addEventListener('sho1re1:notifications-open', () => {
    loadNotificationShare().catch(() => {});
  });

  const openNotifications = window.Sho1re1OpenNotifications;
  if (typeof openNotifications === 'function') {
    window.Sho1re1OpenNotifications = function (...args) {
      loadNotificationShare().catch(() => {});
      return openNotifications.apply(this, args);
    };
  }

  // Notification deep links must initialize immediately so the requested
  // notification can still open and highlight itself on page entry.
  if (new URLSearchParams(location.search).has('notification')) {
    loadNotificationShare().catch(() => {});
  }
})();
