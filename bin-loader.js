/* THE12 / Sawantwadi — loads feature scripts unless listed in bin.js. */
(() => {
  'use strict';
  const blocked = Array.isArray(window.BIN) ? window.BIN : [];
  const featureFiles = ['wallet.js', 'transactions.js'];

  featureFiles.forEach(file => {
    if (blocked.includes(file)) {
      console.info('[BIN] Feature blocked:', file);
      return;
    }

    const script = document.createElement('script');
    script.src = './' + file;
    script.defer = true;
    script.dataset.binFeature = file;
    document.body.appendChild(script);
  });
})();
