/* Loads the MAX Drive experience only after the shared membership checker confirms a MAX plan. */
(() => {
  'use strict';
  if (window.__sho1re1MaxFeatureLoader) return;
  window.__sho1re1MaxFeatureLoader = true;
  let loading = false;
  let loaded = false;
  let markerCustomizerPromise = null;

  function isMax() {
    const access = window.Sho1re1Pro;
    const plan = String(access && access.getPlanId ? access.getPlanId() || '' : '').trim().toUpperCase();
    return !!(access && access.getCached() === true && plan.includes('MAX'));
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

  function ensureMarkerCustomizer() {
    if (!isMax()) return Promise.resolve(false);
    if (window.Sho1re1MarkerCustomizer) return Promise.resolve(true);
    if (markerCustomizerPromise) return markerCustomizerPromise;

    markerCustomizerPromise = addScript('./marker-customizer.js?v=20261204maxlazy1')
      .then(() => {
        if (window.Sho1re1MyLocation && window.Sho1re1MyLocation.refreshMarker) {
          window.Sho1re1MyLocation.refreshMarker();
        }
        return !!window.Sho1re1MarkerCustomizer;
      })
      .catch(error => {
        markerCustomizerPromise = null;
        console.warn('MAX Marker Studio could not be initialized:', error);
        return false;
      });

    return markerCustomizerPromise;
  }

  window.Sho1re1EnsureMarkerCustomizer = ensureMarkerCustomizer;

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
      // Marker Studio is MAX-only; free and PRO visitors never download it.
      await ensureMarkerCustomizer();
      if (!isMax()) return;

      // Load only the lightweight feature modules here. Large MapLibre
      // libraries and road-cache reads begin when the user actually starts Drive.
      await addScript('./max-road-map-openfreemap.js?v=20261128instant2');
      if (!isMax()) return;
      await addScript('./max-road-graph.js?v=20261128curvefix1');
      if (!isMax()) return;
      await addScript('./max-drive-osrm.js?v=20261217controlrestore1');
      if (!isMax()) return;
      await addScript('./max-plane.js?v=20261201gpsrespawn1');
      if (!isMax()) return;
      await addScript('./multiplayer.js?v=20261204background3');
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
