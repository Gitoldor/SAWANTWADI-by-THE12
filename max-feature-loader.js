/* Loads the MAX Drive experience only after the shared membership checker confirms a MAX plan. */
(() => {
  'use strict';
  if (window.__sho1re1MaxFeatureLoader) return;
  window.__sho1re1MaxFeatureLoader = true;
  let loading = false;
  let loaded = false;
  let markerCustomizerPromise = null;

  function hasFeature(name) {
    const access = window.Sho1re1Pro;
    return !!(access && access.getCached() === true && access.hasFeature && access.hasFeature(name));
  }
  function isMax() {
    const access = window.Sho1re1Pro;
    const plan = String(access && access.getPlanId ? access.getPlanId() || '' : '').trim().toUpperCase();
    return !!(access && access.getCached() === true && (plan.includes('MAX') || hasFeature('max_drive')));
  }

  function addScript(src) {
    return new Promise((resolve, reject) => {
      let existing = document.querySelector('script[data-max-feature="' + src + '"]');
      if (existing && existing.dataset.loaded === '1') return resolve();
      // A script element left behind by an earlier network error will never
      // emit another load/error event. Remove it and retry instead of waiting
      // forever on a dead element.
      if (existing && existing.dataset.loaded !== '1' &&
          (existing.dataset.failed === '1' || existing.dataset.loading !== '1')) {
        // Also recover script tags created by older loader versions, which
        // did not record a loading state and may already have errored.
        existing.remove();
        existing = null;
      }
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => {
          existing.dataset.loading = '0';
          existing.dataset.failed = '1';
          reject(new Error('Could not load MAX feature: ' + src));
        }, { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.dataset.maxFeature = src;
      script.dataset.loading = '1';
      script.onload = () => { script.dataset.loading = '0'; script.dataset.loaded = '1'; resolve(); };
      script.onerror = () => {
        script.dataset.loading = '0';
        script.dataset.failed = '1';
        reject(new Error('Could not load MAX feature: ' + src));
      };
      document.body.appendChild(script);
    });
  }

  function ensureMarkerCustomizer() {
    if (!isMax() && !hasFeature('marker_studio')) return Promise.resolve(false);
    if (window.Sho1re1MarkerCustomizer) return Promise.resolve(true);
    if (markerCustomizerPromise) return markerCustomizerPromise;

    markerCustomizerPromise = addScript('./marker-customizer.js?v=20261225weeklydots1')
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

  // Keep the Explore Drive icon functional while MAX modules are lazy-loading.
  let driveLaunchPending = false;

  function waitForDriveModule() {
    if (window.Sho1re1Drive && typeof window.Sho1re1Drive.startFromLauncher === 'function') {
      return Promise.resolve(window.Sho1re1Drive);
    }
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        window.removeEventListener('sho1re1:drive-ready', onReady);
        reject(new Error('MAX Drive module did not become ready.'));
      }, 20000);
      function onReady() {
        clearTimeout(timeout);
        if (window.Sho1re1Drive && typeof window.Sho1re1Drive.startFromLauncher === 'function') {
          resolve(window.Sho1re1Drive);
        } else {
          reject(new Error('MAX Drive loaded without its launcher.'));
        }
      }
      window.addEventListener('sho1re1:drive-ready', onReady, { once: true });
      if (window.Sho1re1Drive && typeof window.Sho1re1Drive.startFromLauncher === 'function') {
        window.removeEventListener('sho1re1:drive-ready', onReady);
        clearTimeout(timeout);
        resolve(window.Sho1re1Drive);
      }
    });
  }

  async function launchDriveFromExplore(launcher) {
    if (driveLaunchPending) return;
    driveLaunchPending = true;
    if (launcher) {
      launcher.setAttribute('aria-busy', 'true');
      launcher.dataset.driveLaunchState = 'loading';
    }
    try {
      const access = window.Sho1re1Pro;
      if (!access) throw new Error('Membership checker is not ready.');
      // Keep a recently verified MAX cache usable offline/under a
      // transient API failure. Refresh only when the current identity has
      // no valid cached MAX entitlement.
      if (!isMax()) await access.refresh();
      if (!isMax()) {
        if (launcher) {
          launcher.dataset.driveLaunchState = 'locked';
          launcher.title = 'MAX access is required for Drive';
        }
        throw new Error('This account does not currently have MAX access.');
      }
      await sync();
      const drive = await waitForDriveModule();
      await drive.startFromLauncher();
      if (launcher) {
        launcher.dataset.driveLaunchState = 'ready';
        launcher.title = 'Drive';
      }
    } catch (error) {
      if (launcher) {
        launcher.dataset.driveLaunchState = 'error';
        launcher.title = 'Drive could not start — tap to retry';
      }
      console.warn('MAX Drive launcher:', error);
    } finally {
      if (launcher) launcher.removeAttribute('aria-busy');
      driveLaunchPending = false;
    }
  }

  function interceptDriveLauncher(event) {
    const launcher = event.target instanceof Element
      ? event.target.closest('#sho1re1-explore-left-button') : null;
    if (!launcher) return;
    // Map UI edit mode owns pointer-up so button dragging remains functional.
    if (document.body.classList.contains('the12-map-ui-edit')) return;
    if (event.type === 'pointerup' && event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    launchDriveFromExplore(launcher);
  }
  // Pointer-up covers Android WebViews that occasionally fail to synthesize
  // click after a transformed/animated control. Click remains the fallback.
  document.addEventListener('pointerup', interceptDriveLauncher, false);
  document.addEventListener('click', interceptDriveLauncher, true);


  async function sync() {
    // Marker Studio is also included in the 159-Dot weekly package.
    if (hasFeature('marker_studio')) await ensureMarkerCustomizer();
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
      await addScript('./max-drive-osrm.js?v=20261227driveaccessfix1');
      if (!isMax()) return;
      await addScript('./max-plane.js?v=20261220offscreenpause1');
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

  // Explicit entry point for Settings → Drive button arrangement.
  // It waits for the lazy-loaded Drive module instead of assuming the
  // background membership check has already finished loading it.
  window.Sho1re1EnsureDriveLoaded = async function () {
    const access = window.Sho1re1Pro;
    if (!access) throw new Error('Membership checker is not ready.');
    if (!isMax()) await access.refresh();
    if (!isMax()) throw new Error('MAX access is required for Drive mode.');
    await sync();
    return await waitForDriveModule();
  };

  const access = window.Sho1re1Pro;
  if (!access) return;
  access.onChange(sync);
  access.check().then(sync).catch(() => {});
  window.addEventListener('sho1re1:prochange', sync);
})();
