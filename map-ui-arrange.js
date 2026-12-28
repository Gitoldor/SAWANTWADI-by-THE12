/* THE12 Map UI control arranger.
   Settings → Buttons opens the map with edit mode enabled.
   Navigation dock/container controls are deliberately excluded. */
(() => {
  'use strict';
  if (window.__the12MapUIArrangeLoaded) return;
  window.__the12MapUIArrangeLoaded = true;

  const KEY = 'the12-map-ui-positions-v1';
  const searchParams = new URLSearchParams(window.location.search);
  const settingsButtonEditor = searchParams.get('mapUiEdit') === '1';
  const settingsMode = searchParams.get('mapUiMode') === 'drive' ? 'drive' : (searchParams.get('mapUiMode') === 'cards' ? 'cards' : 'map');
  if (settingsMode === 'cards') return; // Dedicated 1:1 card-corner editor handles this mode.
  const MODE_SELECTOR = (settingsMode === 'drive' ? [
    '#sho1re1-drive-ui #sho1re1-map-skin-button',
    '#sho1re1-garage-button', '#sho1re1-exit-vehicle', '#sho1re1-uturn',
    '#sho1re1-speed-gears > button', '#sho1re1-joy-base', '#sho-mp-launch'
  ] : [
    '#savedFilterBtn', '#toggleBtn', '.sho1re1-ai-button', '.s1trigger',
    '#sho1re1-explore-left-button', '#sho1re1-explore-right-button',
    '#sho1re1-drive-button'
  ]).join(',');
  const ALL_SELECTOR = [
    '#savedFilterBtn', '#toggleBtn', '.sho1re1-ai-button', '.s1trigger',
    '#sho1re1-explore-left-button', '#sho1re1-explore-right-button',
    '#sho1re1-drive-button', '#sho1re1-drive-ui #sho1re1-map-skin-button',
    '#sho1re1-garage-button', '#sho1re1-exit-vehicle', '#sho1re1-uturn',
    '#sho1re1-speed-gears > button', '#sho1re1-joy-base', '#sho-mp-launch'
  ].join(',');
  let editMode = false;
  let drag = null;
  let suppressClickUntil = 0;
  let positions = {};

  try { positions = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (_) {}

  const style = document.createElement('style');
  style.textContent = `
    .the12-map-ui-arrange-target { --the12-map-x: 50%; --the12-map-y: 50%; }
    body.the12-map-ui-arranged .the12-map-ui-arrange-target {
      position: fixed !important;
      left: var(--the12-map-x) !important;
      top: var(--the12-map-y) !important;
      right: auto !important;
      bottom: auto !important;
      transform: translate(-50%,-50%) !important;
      z-index: 1000005 !important;
    }
    body.the12-map-ui-edit .the12-map-ui-arrange-target {
      outline: 2px dashed rgba(25,105,255,.9) !important;
      outline-offset: 5px !important;
      box-shadow: 0 0 0 5px rgba(25,105,255,.12), 0 8px 25px rgba(0,0,0,.2) !important;
      touch-action: none !important;
      cursor: grab !important;
      animation: the12MapUiWiggle .22s ease-in-out infinite alternate;
    }
    body.the12-map-ui-edit .the12-map-ui-arrange-target:active { cursor: grabbing !important; }
    #the12-map-ui-edit-hint {
      position: fixed; z-index: 1000015; left: 50%;
      top: max(12px, env(safe-area-inset-top));
      transform: translateX(-50%); padding: 9px 14px;
      border: 1px solid rgba(0,0,0,.08); border-radius: 999px;
      background: rgba(255,255,255,.94); color: #111;
      box-shadow: 0 6px 22px rgba(0,0,0,.16);
      font: 800 10px/1 Inter,system-ui,sans-serif; letter-spacing: .07em;
      pointer-events: none; opacity: 0; transition: opacity .18s ease;
      white-space: nowrap;
    }
    body.the12-map-ui-edit #the12-map-ui-edit-hint { opacity: 1; }
    #the12-map-ui-save {
      position: fixed; z-index: 1000020;
      top: max(12px, env(safe-area-inset-top));
      left: max(12px, env(safe-area-inset-left));
      min-width: 76px; min-height: 42px; padding: 0 17px;
      border: 1px solid rgba(0,0,0,.08); border-radius: 14px;
      background: rgba(255,255,255,.97); color: #111;
      box-shadow: 0 6px 22px rgba(0,0,0,.16);
      font: 700 14px/1 Inter,system-ui,sans-serif;
      cursor: pointer; -webkit-tap-highlight-color: transparent;
      transition: transform .18s ease, box-shadow .18s ease;
    }
    #the12-map-ui-save:active { transform: scale(.94); }
    #the12-map-ui-save:disabled { opacity: .65; cursor: wait; }
    @keyframes the12MapUiWiggle { from { rotate:-1deg; } to { rotate:1deg; } }
    @media(prefers-reduced-motion:reduce) {
      body.the12-map-ui-edit .the12-map-ui-arrange-target { animation:none; }
    }
  `;
  document.head.appendChild(style);

  const hint = document.createElement('div');
  hint.id = 'the12-map-ui-edit-hint';
  hint.textContent = (settingsMode === 'drive' ? 'DRIVE MODE' : 'MAP') + ' · DRAG CONTROLS';
  document.body.appendChild(hint);

  let saveButton = null;
  if (settingsButtonEditor) {
    saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.id = 'the12-map-ui-save';
    saveButton.textContent = 'Save';
    saveButton.hidden = true;
    saveButton.setAttribute('aria-label', 'Save button positions');
    document.body.appendChild(saveButton);
  }

  function allTargets() {
    return Array.from(document.querySelectorAll(editMode ? MODE_SELECTOR : ALL_SELECTOR))
      .filter(el => el instanceof HTMLElement && el.isConnected && el.getClientRects().length > 0 &&
        !el.closest('#sho1re1-garage-panel,#sho1re1-speed-popup,.explore-nav,.explore-dock'));
  }

  function applySavedPosition(el) {
    const id = el.id || (el.classList.contains('sho1re1-ai-button') ? 'ai' :
      el.classList.contains('s1trigger') ? 'notifications' : '');
    if (!id) return;
    const p = positions[id];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    el.classList.add('the12-map-ui-arrange-target');
    el.style.setProperty('--the12-map-x', (p.x * 100) + '%');
    el.style.setProperty('--the12-map-y', (p.y * 100) + '%');
    document.body.classList.add('the12-map-ui-arranged');
  }

  function registerTargets() {
    if (settingsMode === 'drive' && editMode) {
      const driveUI = document.getElementById('sho1re1-drive-ui') ||
        (window.Sho1re1Drive && window.Sho1re1Drive.getUI && window.Sho1re1Drive.getUI());
      if (driveUI) {
        driveUI.hidden = false;
        driveUI.style.removeProperty('display');
        driveUI.style.removeProperty('visibility');
        driveUI.style.setProperty('z-index', '1000008', 'important');
      }
    }
    // The recenter control is fixed in its original position and never arranged.
    document.querySelectorAll('#map .sho-map-recenter-control').forEach(el => {
      el.classList.remove('the12-map-ui-arrange-target');
      el.removeAttribute('data-the12-map-ui-id');
      el.style.removeProperty('--the12-map-x');
      el.style.removeProperty('--the12-map-y');
    });
    allTargets().forEach(el => {
      const id = el.id || (el.classList.contains('sho1re1-ai-button') ? 'ai' :
        el.classList.contains('s1trigger') ? 'notifications' : '');
      if (!id) return;
      el.dataset.the12MapUiId = id;
      if (editMode && !positions[id]) {
        const rect = el.getBoundingClientRect();
        positions[id] = { x: (rect.left + rect.width/2) / innerWidth, y: (rect.top + rect.height/2) / innerHeight };
      }
      if (positions[id]) applySavedPosition(el);
    });
    if (Object.keys(positions).length) document.body.classList.add('the12-map-ui-arranged');
  }

  function setEditMode(value) {
    editMode = !!value;
    document.body.classList.toggle('the12-map-ui-edit', editMode);
    if (settingsMode === 'drive') {
      const driveUI = document.getElementById('sho1re1-drive-ui') ||
        (window.Sho1re1Drive && window.Sho1re1Drive.getUI && window.Sho1re1Drive.getUI());
      if (driveUI) {
        driveUI.hidden = !editMode;
        if (editMode) {
          driveUI.style.removeProperty('display');
          driveUI.style.removeProperty('visibility');
          driveUI.style.setProperty('z-index', '1000008', 'important');
        }
      }
    }
    if (editMode) {
      registerTargets();
      document.body.classList.add('the12-map-ui-arranged');
      hint.textContent = (settingsMode === 'drive' ? 'DRIVE MODE' : 'MAP') + ' · DRAG CONTROLS';
    } else {
      drag = null;
      hint.textContent = '';
    }
  }


  document.addEventListener('pointerdown', event => {
    if (!editMode) return;
    const target = event.target instanceof Element ? event.target.closest('.the12-map-ui-arrange-target') : null;
    if (!target || !target.dataset.the12MapUiId) return;
    const rect = target.getBoundingClientRect();
    drag = {
      el: target, pointerId: event.pointerId,
      startX: event.clientX, startY: event.clientY, startedAt: Date.now(),
      dx: event.clientX - (rect.left + rect.width/2),
      dy: event.clientY - (rect.top + rect.height/2),
      moved: false, started: false
    };
    // In arrange mode, don't let button-specific pointer/touch handlers
    // start long-press actions. A normal click is still allowed on release.
    event.stopImmediatePropagation();
  }, { capture: true, passive: false });

  document.addEventListener('pointermove', event => {
    if (!editMode || !drag || drag.pointerId !== event.pointerId) return;
    if (!drag.started) {
      if (Date.now() - drag.startedAt < 250 || Math.hypot(event.clientX-drag.startX, event.clientY-drag.startY) < 14) return;
      drag.started = true;
      drag.moved = true;
      try { drag.el.setPointerCapture(event.pointerId); } catch (_) {}
    }
    event.preventDefault();
    const el = drag.el, rect = el.getBoundingClientRect();
    const x = Math.max(12 + rect.width/2, Math.min(innerWidth-12-rect.width/2, event.clientX-drag.dx));
    const y = Math.max(12 + rect.height/2, Math.min(innerHeight-12-rect.height/2, event.clientY-drag.dy));
    const grid = 8;
    const sx = Math.round(x/grid)*grid, sy = Math.round(y/grid)*grid;
    el.style.setProperty('--the12-map-x', sx+'px');
    el.style.setProperty('--the12-map-y', sy+'px');
    drag.moved = true;
  }, { capture: true, passive: false });

  function finishPointer(event) {
    if (drag && drag.pointerId === event.pointerId) {
      const el = drag.el;
      if (drag.moved) {
        const rect = el.getBoundingClientRect();
        const x = Math.max(0, Math.min(1, (rect.left+rect.width/2)/innerWidth));
        const y = Math.max(0, Math.min(1, (rect.top+rect.height/2)/innerHeight));
        positions[el.dataset.the12MapUiId] = { x, y };
        el.style.setProperty('--the12-map-x', (x*100)+'%');
        el.style.setProperty('--the12-map-y', (y*100)+'%');
        // Keep this as a draft. The Settings editor commits only when Save is pressed.
        suppressClickUntil = Date.now()+450;
      }
      drag = null;
    }
  }
  document.addEventListener('pointerup', finishPointer, true);
  document.addEventListener('pointercancel', finishPointer, true);
  document.addEventListener('contextmenu', event => {
    if (!editMode) return;
    const target = event.target instanceof Element ? event.target.closest('.the12-map-ui-arrange-target') : null;
    if (target) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);

  // Prevent a moved control from firing its normal click action on drag release.
  document.addEventListener('click', event => {
    const target = event.target instanceof Element
      ? event.target.closest('.the12-map-ui-arrange-target')
      : null;
    if (!target) return;
    if (editMode || Date.now() < suppressClickUntil) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  async function launchFullDriveMode(pro) {
    // The Drive scripts are lazy-loaded after MAX verification. Explicitly
    // request that load here; the background loader may still be running.
    if (typeof window.Sho1re1EnsureDriveLoaded === 'function') {
      await window.Sho1re1EnsureDriveLoaded();
    }
    let drive = window.Sho1re1Drive;
    if (!drive || typeof drive.startFromLauncher !== 'function') {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          window.removeEventListener('sho1re1:drive-ready', ready);
          reject(new Error('Drive module did not load.'));
        }, 25000);
        function ready() {
          clearTimeout(timeout);
          window.removeEventListener('sho1re1:drive-ready', ready);
          resolve();
        }
        window.addEventListener('sho1re1:drive-ready', ready, { once: true });
        drive = window.Sho1re1Drive;
        if (drive && typeof drive.startFromLauncher === 'function') {
          clearTimeout(timeout);
          window.removeEventListener('sho1re1:drive-ready', ready);
          resolve();
        }
      });
      drive = window.Sho1re1Drive;
    }
    if (!drive || typeof drive.startFromLauncher !== 'function') throw new Error('Drive launcher unavailable.');
    await drive.startFromLauncher();
    const started = await new Promise((resolve, reject) => {
      const began = Date.now();
      const poll = () => {
        if (window.Sho1re1Drive && window.Sho1re1Drive.isActive()) return resolve(true);
        if (Date.now() - began > 120000) return reject(new Error('Drive did not finish starting.'));
        setTimeout(poll, 150);
      };
      poll();
    });
    if (!started) throw new Error('Drive did not start.');
  }

  function saveAndReturnToSettings() {
    if (!settingsButtonEditor || !saveButton) return;
    registerTargets();
    saveButton.disabled = true;
    try {
      localStorage.setItem(KEY, JSON.stringify(positions));
      window.location.replace('./settings.html');
    } catch (_) {
      saveButton.disabled = false;
      saveButton.textContent = 'Retry save';
      saveButton.setAttribute('aria-label', 'Retry saving button positions');
      hint.textContent = 'SAVE FAILED · TAP RETRY SAVE';
    }
  }

  if (saveButton) {
    saveButton.addEventListener('click', saveAndReturnToSettings);
  }

  const observer = new MutationObserver(registerTargets);
  observer.observe(document.body, { childList: true, subtree: true });
  registerTargets();
  if (settingsButtonEditor) {
    const pro = window.Sho1re1Pro;
    if (pro && typeof pro.check === 'function') {
      pro.check().then(async active => {
        const plan = String(pro.getPlanId() || '').toUpperCase();
        const allowed = active === true && (settingsMode === 'drive' ? (plan.includes('MAX') || (pro.hasFeature && pro.hasFeature('max_drive'))) : (plan.includes('PRO') || plan.includes('MAX')));
        if (!allowed) {
          window.location.replace('./settings.html?locked=1');
          return;
        }
        if (settingsMode === 'drive') {
          hint.textContent = 'STARTING DRIVE MODE…';
          try {
            await launchFullDriveMode(pro);
            if (saveButton) saveButton.hidden = false;
            setEditMode(true);
          } catch (error) {
            console.warn('Drive button editor could not start Drive mode:', error);
            hint.textContent = 'DRIVE COULD NOT START · RETURN TO SETTINGS';
            hint.style.pointerEvents = 'auto';
            hint.style.cursor = 'pointer';
            hint.style.top = 'max(64px, calc(env(safe-area-inset-top) + 52px))';
            hint.addEventListener('click', () => window.location.replace('./settings.html'), { once: true });
          }
        } else {
          if (saveButton) saveButton.hidden = false;
          hint.textContent = 'MAP · DRAG CONTROLS';
          setEditMode(true);
        }
      }).catch(() => window.location.replace('./settings.html?locked=1'));
    } else {
      window.location.replace('./settings.html?locked=1');
    }
  }
  // Browsers may restore this page from the back/forward cache. Clear the
  // temporary editor state before leaving so returning to the map is normal.
  window.addEventListener('pagehide', () => {
    setEditMode(false);
    drag = null;
    if (saveButton) saveButton.hidden = true;
    if (hint) hint.textContent = '';
    // Remove the one-time editor launch flag from this history entry.
    // Otherwise a restored/reloaded editor URL immediately enables edit mode again.
    try {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('mapUiEdit');
      cleanUrl.searchParams.delete('mapUiMode');
      window.history.replaceState(window.history.state, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    } catch (_) {}
  });

  window.addEventListener('resize', () => {
    // Percentage-based saved positions stay in the same relative screen area.
    registerTargets();
  }, { passive: true });
})();
