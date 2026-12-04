/* Loads the MAX Drive experience only after the shared membership checker confirms a MAX plan. */
(() => {
  'use strict';
  if (window.__sho1re1MaxFeatureLoader) return;
  window.__sho1re1MaxFeatureLoader = true;
  let loading = false;
  let loaded = false;

  function isMax() {
    const access = window.Sho1re1Pro;
    return !!(access && access.getCached() === true &&
      ['MAX_30D', 'BUSINESS_MAX'].includes(String(access.getPlanId() || '').trim().toUpperCase()));
  }

  function addScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-max-feature="' + src + '"]');
      if (existing) {
        if (existing.dataset.loaded === '1') return resolve();
        existing.addEventListener('load', resolve, { once: true });
        existing.addEventListener('error', reject, { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.dataset.maxFeature = src;
      script.onload = () => { script.dataset.loaded = '1'; resolve(); };
      script.onerror = () => reject(new Error('Could not load MAX feature: ' + src));
      document.body.appendChild(script);
    });
  }

  async function sync() {
    if (!isMax()) {
      if (window.Sho1re1Multiplayer && window.Sho1re1Multiplayer.setAccess) window.Sho1re1Multiplayer.setAccess(false);
      if (window.Sho1re1Drive && window.Sho1re1Drive.stop) window.Sho1re1Drive.stop();
      return;
    }
    if (loaded) {
      if (window.Sho1re1Multiplayer && window.Sho1re1Multiplayer.setAccess) window.Sho1re1Multiplayer.setAccess(true);
      return;
    }
    if (loading) return;
    loading = true;
    try {
      // Marker Studio is MAX-only; keep its code off the initial bundle for
      // free and PRO visitors, then restyle a GPS marker that already exists.
      try {
        await addScript('./marker-customizer.js?v=20261204maxlazy1');
        if (!isMax()) return;
        if (window.Sho1re1MyLocation && window.Sho1re1MyLocation.refreshMarker) {
          window.Sho1re1MyLocation.refreshMarker();
        }
      } catch (markerError) {
        console.warn('MAX Marker Studio could not be initialized:', markerError);
      }

      // Load only the lightweight feature modules here. Large MapLibre
      // libraries and road-cache reads begin when the user actually starts Drive.
      await addScript('./max-road-map-openfreemap.js?v=20261128instant2');
      if (!isMax()) return;
      await addScript('./max-road-graph.js?v=20261128curvefix1');
      if (!isMax()) return;
      await addScript('./max-drive-osrm.js?v=20261201gpsrespawn1');
      if (!isMax()) return;
      await addScript('./max-plane.js?v=20261201gpsrespawn1');
      if (!isMax()) return;
      await addScript('./multiplayer.js?v=20261204background2');
      if (!isMax()) return;
      if (window.Sho1re1Multiplayer && window.Sho1re1Multiplayer.setAccess) window.Sho1re1Multiplayer.setAccess(true);
      loaded = true;
    } catch (error) {
      console.warn('MAX Drive could not be initialized:', error);
    } finally {
      loading = false;
    }
  }

  const access = window.Sho1re1Pro;
  if (!access) return;
  access.onChange(sync);
  access.check().then(sync).catch(() => {});
  window.addEventListener('sho1re1:prochange', sync);
})();
