/* THE12 Map UI control arranger.
   A one-finger double tap toggles edit mode for map controls only.
   Navigation dock/container controls are deliberately excluded. */
(() => {
  'use strict';
  if (window.__the12MapUIArrangeLoaded) return;
  window.__the12MapUIArrangeLoaded = true;

  const KEY = 'the12-map-ui-positions-v1';
  const SELECTOR = [
    '#savedFilterBtn', '#toggleBtn', '.sho1re1-ai-button', '.s1trigger',
    '#sho1re1-drive-button',
    '#sho1re1-drive-ui #sho1re1-map-skin-button',
    '#sho1re1-garage-button', '#sho1re1-exit-vehicle', '#sho1re1-uturn',
    '#sho1re1-speed-gears', '#sho1re1-joy-base', '#sho-mp-launch'
  ].join(',');
  const activePointers = new Map();
  let tapStart = null;
  let lastTapAt = 0;
  let lastTapPoint = null;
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
    @keyframes the12MapUiWiggle { from { rotate:-1deg; } to { rotate:1deg; } }
    @media(prefers-reduced-motion:reduce) {
      body.the12-map-ui-edit .the12-map-ui-arrange-target { animation:none; }
    }
  `;
  document.head.appendChild(style);

  const hint = document.createElement('div');
  hint.id = 'the12-map-ui-edit-hint';
  hint.textContent = 'MAP UI EDIT · DRAG CONTROLS';
  document.body.appendChild(hint);

  function allTargets() {
    return Array.from(document.querySelectorAll(SELECTOR))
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
    if (editMode) {
      registerTargets();
      document.body.classList.add('the12-map-ui-arranged');
      hint.textContent = 'MAP UI EDIT · DRAG CONTROLS';
    } else {
      drag = null;
      hint.textContent = '';
    }
  }


  document.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointers.size === 1) {
      tapStart = { id: event.pointerId, x: event.clientX, y: event.clientY, at: Date.now(), moved: false };
    } else {
      tapStart = null;
    }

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
    const point = activePointers.get(event.pointerId);
    if (point) {
      point.x = event.clientX; point.y = event.clientY;
      if (tapStart && tapStart.id === event.pointerId &&
          Math.hypot(event.clientX-tapStart.x, event.clientY-tapStart.y) > 14) tapStart.moved = true;
    }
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
    activePointers.delete(event.pointerId);
    const tap = tapStart && tapStart.id === event.pointerId ? tapStart : null;
    tapStart = null;
    if (tap && !tap.moved && Date.now()-tap.at < 280 && activePointers.size === 0 &&
        !(drag && drag.pointerId === event.pointerId)) {
      const now = Date.now();
      const closeToLast = lastTapPoint && Math.hypot(tap.x-lastTapPoint.x, tap.y-lastTapPoint.y) < 48;
      if (now-lastTapAt < 360 && closeToLast) {
        lastTapAt = 0;
        lastTapPoint = null;
        setEditMode(!editMode);
        if (navigator.vibrate) { try { navigator.vibrate(22); } catch (_) {} }
      } else {
        lastTapAt = now;
        lastTapPoint = { x: tap.x, y: tap.y };
      }
    } else if (activePointers.size === 0) {
      lastTapAt = 0;
      lastTapPoint = null;
    }
    if (drag && drag.pointerId === event.pointerId) {
      const el = drag.el;
      if (drag.moved) {
        const rect = el.getBoundingClientRect();
        const x = Math.max(0, Math.min(1, (rect.left+rect.width/2)/innerWidth));
        const y = Math.max(0, Math.min(1, (rect.top+rect.height/2)/innerHeight));
        positions[el.dataset.the12MapUiId] = { x, y };
        el.style.setProperty('--the12-map-x', (x*100)+'%');
        el.style.setProperty('--the12-map-y', (y*100)+'%');
        try { localStorage.setItem(KEY, JSON.stringify(positions)); } catch (_) {}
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

  document.addEventListener('click', event => {
    if (Date.now() < suppressClickUntil) {
      const target = event.target instanceof Element ? event.target.closest('.the12-map-ui-arrange-target') : null;
      if (target) { event.preventDefault(); event.stopImmediatePropagation(); }
    }
  }, true);

  const observer = new MutationObserver(registerTargets);
  observer.observe(document.body, { childList: true, subtree: true });
  registerTargets();
  window.addEventListener('resize', () => {
    // Percentage-based saved positions stay in the same relative screen area.
    registerTargets();
  }, { passive: true });
})();
