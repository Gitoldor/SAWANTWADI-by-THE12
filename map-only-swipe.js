/* Sho1re1: map-only swipe mode.
   Gestures are bound only to overlay UI, never Leaflet's map. */
(() => {
  'use strict';

  if (window.__sho1re1MapOnlySwipeLoaded) return;
  window.__sho1re1MapOnlySwipeLoaded = true;

  const style = document.createElement('style');
  style.id = 'sho1re1-map-only-swipe-style';
  style.textContent = `
    :root {
      --sho-map-slide-duration: .52s;
      --sho-map-slide-ease: cubic-bezier(.22,.78,.25,1);
    }

    /* Keep transitions active in BOTH directions: entering and restoring map-only mode. */
    #carousel,
    #filterContainer {
      transition:
        transform var(--sho-map-slide-duration) var(--sho-map-slide-ease),
        opacity var(--sho-map-slide-duration) var(--sho-map-slide-ease) !important;
      /* Transitions are composited when active; avoid pinning large UI layers. */
    }
    body.sho-map-only #carousel,
    body.sho-map-only #filterContainer {
      transform: translate3d(0, calc(100vh + 80px), 0) !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }

    /* Recenter follows the card rail, but its travel is capped above Explore. */
    #map .sho-map-recenter-control {
      transition:
        transform var(--sho-map-slide-duration) var(--sho-map-slide-ease) !important;
    }
    body.sho-map-only #map .sho-map-recenter-control {
      transform: translate3d(0, var(--sho-map-recenter-shift, 205px), 0) !important;
      pointer-events: auto !important;
      z-index: 999999 !important;
    }

    /* Side controls move horizontally, in sync with the cards moving down. */
    .sho1re1-ai-button,
    .saved-posts-btn,
    .map-style-btn,
    .s1trigger {
      transition:
        transform var(--sho-map-slide-duration) var(--sho-map-slide-ease),
        opacity var(--sho-map-slide-duration) var(--sho-map-slide-ease) !important;
      /* Keep controls in normal compositing until a transition occurs. */
    }

    /* Let the shared swipe transition own the AI button's transform. */
    .sho1re1-ai-button {
      animation-fill-mode: none !important;
    }

    /* The small Updates hint belongs to the notification trigger. */
    .s1hint {
      transition: opacity var(--sho-map-slide-duration) var(--sho-map-slide-ease) !important;
    }
    /* Direction and travel are applied by JS from each control's live
       edited screen position. CSS only disables interaction in map-only mode. */
    body.sho-map-only .sho1re1-ai-button,
    body.sho-map-only .saved-posts-btn,
    body.sho-map-only .map-style-btn,
    body.sho-map-only .s1trigger,
    body.sho-map-only #savedFilterBtn,
    body.sho-map-only #toggleBtn,
    body.sho-map-only #sho1re1-explore-left-button,
    body.sho-map-only #sho1re1-explore-right-button,
    body.sho-map-only #sho-mp-launch,
    body.sho-map-only #sho1re1-map-skin-button,
    body.sho-map-only #sho1re1-garage-button,
    body.sho-map-only #sho1re1-exit-vehicle,
    body.sho-map-only #sho1re1-uturn,
    body.sho-map-only #sho1re1-speed-gears,
    body.sho-map-only #sho1re1-joy-base {
      pointer-events: none !important;
    }

    body.sho-map-only .s1hint {
      opacity: 0 !important;
      pointer-events: none !important;
    }

    #sho-map-restore-handle {
      position: fixed;
      z-index: 1000001;
      left: 50%;
      right: auto;
      bottom: max(8px, env(safe-area-inset-bottom));
      width: 64px;
      height: 32px;
      transform: translate3d(-50%, 18px, 0);
      border: 0;
      border-radius: 0;
      background: transparent !important;
      background-color: transparent !important;
      color: transparent !important;
      border: 0 !important;
      outline: 0 !important;
      box-shadow: none !important;
      filter: none !important;
      -webkit-backdrop-filter: none !important;
      backdrop-filter: none !important;
      opacity: 0;
      pointer-events: none;
      transition:
        transform var(--sho-map-slide-duration) var(--sho-map-slide-ease),
        opacity var(--sho-map-slide-duration) var(--sho-map-slide-ease);
      touch-action: none;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      padding-bottom: max(18px, env(safe-area-inset-bottom));
      box-sizing: border-box;
    }
    #sho-map-restore-handle::before {
      content: '';
      width: 42px;
      height: 4px;
      border-radius: 8px;
      background: rgba(0,0,0,.42);
      box-shadow: 0 1px 5px rgba(255,255,255,.55);
    }
    body.sho-map-only #sho-map-restore-handle {
      transform: translate3d(-50%, 0, 0);
      opacity: 1;
      pointer-events: auto;
    }

    /* While the cards are being pulled down, every map control follows the
       same finger progress instead of waiting for the map-only snap. */
    body.sho-drive-exit-dragging #sho1re1-drive-ui #sho1re1-map-skin-button,
    body.sho-drive-exit-dragging #sho1re1-drive-ui #sho1re1-garage-button,
    body.sho-drive-exit-dragging #sho1re1-drive-ui #sho1re1-exit-vehicle,
    body.sho-drive-exit-dragging #sho1re1-drive-ui #sho1re1-uturn,
    body.sho-drive-exit-dragging #sho1re1-drive-ui #sho1re1-speed-gears,
    body.sho-drive-exit-dragging #sho1re1-drive-ui #sho1re1-joy-base {
      transition: none !important;
    }

    body.sho-map-only-dragging #carousel,
    body.sho-map-only-dragging #filterContainer,
    body.sho-map-only-dragging .sho1re1-ai-button,
    body.sho-map-only-dragging .saved-posts-btn,
    body.sho-map-only-dragging .map-style-btn,
    body.sho-map-only-dragging .s1trigger,
    body.sho-map-only-dragging .s1hint,
    body.sho-map-only-dragging #savedFilterBtn,
    body.sho-map-only-dragging #toggleBtn,
    body.sho-map-only-dragging #sho1re1-explore-left-button,
    body.sho-map-only-dragging #sho1re1-explore-right-button,
    body.sho-map-only-dragging #sho-mp-launch,
    body.sho-map-only-dragging #sho1re1-drive-button,
    body.sho-map-only-dragging #sho1re1-map-skin-button,
    body.sho-map-only-dragging #sho1re1-garage-button,
    body.sho-map-only-dragging #sho1re1-exit-vehicle,
    body.sho-map-only-dragging #sho1re1-uturn,
    body.sho-map-only-dragging #sho1re1-speed-gears,
    body.sho-map-only-dragging #sho1re1-joy-base,
    body.sho-map-only-dragging #map .sho-map-recenter-control,
    body.sho-map-only-dragging #sho-map-restore-handle {
      transition: none !important;
    }

    /* Drive starts in map-only mode, so the real carousel is off-screen and
       cannot receive a swipe. Reuse its former bottom-screen footprint as a
       transparent swipe surface. Drive's own controls sit above this layer. */
    body.sho-map-only.sho1re1-driving #sho-map-restore-handle {
      left: 50%;
      right: auto;
      bottom: max(8px, env(safe-area-inset-bottom));
      width: 64px;
      height: 32px;
      transform: translate3d(-50%, 0, 0);
      border: 0;
      border-radius: 0;
      background: transparent !important;
      background-color: transparent !important;
      color: transparent !important;
      box-shadow: none !important;
      filter: none !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      opacity: 1;
      pointer-events: auto;
      touch-action: none;
      z-index: 1000001;
    }
    body.sho-map-only.sho1re1-driving #sho-map-restore-handle::before {
      position: absolute;
      left: 50%;
      bottom: max(14px, env(safe-area-inset-bottom));
      transform: translateX(-50%);
    }

    body:not(.sho-map-only) #sho-map-restore-handle { display: none; }

    /* Full-screen Explore expansion: white surface covers the map and captures
       input while the card rail moves to the top edge. */
    #sho-explore-whiteout {
      position: fixed;
      inset: 0;
      z-index: 9001;
      background: #fff;
      opacity: 0;
      pointer-events: none;
      overflow: hidden;
      transition: opacity .52s cubic-bezier(.22,1,.36,1);
    }
    #sho-explore-focus-label {
      position: absolute;
      z-index: 2;
      top: 0;
      left: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100vw;
      height: 72px;
      color: #111;
      font-family: 'Anton', Impact, 'Arial Narrow', sans-serif;
      font-size: clamp(30px, 9vw, 48px);
      font-weight: 400;
      letter-spacing: .055em;
      line-height: 1;
      white-space: nowrap;
      opacity: 0;
      transform: translate3d(0,-72px,0);
      pointer-events: none;
      will-change: transform, opacity;
    }
    #sho-explore-account-button {
      position: absolute;
      z-index: 3;
      top: 15px;
      right: 16px;
      display: flex;
      width: 42px;
      height: 42px;
      align-items: center;
      justify-content: center;
      border: 1px solid rgba(0,0,0,.07);
      border-radius: 15px;
      background: rgba(255,255,255,.92);
      color: #171717;
      box-shadow: 0 4px 14px rgba(0,0,0,.10);
      text-decoration: none;
      opacity: 0;
      transform: translate3d(0,-72px,0);
      pointer-events: none;
      -webkit-tap-highlight-color: transparent;
      transition: background .2s ease, transform .12s ease;
    }
    #sho-explore-account-button svg {
      width: 22px;
      height: 22px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    #sho-explore-account-button:active { transform: translate3d(0,0,0) scale(.91); }

    #sho-explore-bento-embed {
      position: absolute;
      top: 240px;
      left: 0;
      display: block;
      width: 100%;
      height: calc(100% - 240px);
      border: 0;
      background: transparent;
      pointer-events: none;
      overflow: hidden;
    }
    body.sho-explore-expanded #sho-explore-bento-embed {
      pointer-events: auto;
    }
    body.sho-explore-expanded #sho-explore-whiteout {
      opacity: 1;
      pointer-events: auto;
    }
    /* Second Explore stage: isolate the centered card and dock it at the
       upper-left while the remaining rail fades away. */
    body.sho-explore-focus #carousel {
      scroll-snap-type: none !important;
      scroll-behavior: auto !important;
      overflow-anchor: none !important;
    }
    body.sho-explore-focus #carousel .card {
      transition: none !important;
      will-change: transform, opacity;
    }
    body.sho-explore-focus #carousel .card.sho-explore-focus-card {
      position: relative;
      z-index: 9004 !important;
      transform-origin: top left !important;
      pointer-events: auto !important;
    }
    body.sho-explore-focus #carousel .card:not(.sho-explore-focus-card) {
      pointer-events: none !important;
    }
    body.sho-explore-expanded #map {
      pointer-events: none !important;
      visibility: hidden !important;
    }
    #carousel {
      transition:
        transform .64s cubic-bezier(.22,1,.36,1),
        opacity .46s cubic-bezier(.22,1,.36,1),
        height .64s cubic-bezier(.22,1,.36,1) !important;
    }
    body.sho-explore-expanded #carousel {
      /* Keep the carousel's original 240px viewport so the full card row
         remains visible above the bento content. */
      position: fixed !important;
      top: auto !important;
      bottom: -5px !important;
      left: 0 !important;
      right: 0 !important;
      transform: translate3d(0, calc(-100vh + 245px), 0) !important;
      z-index: 9005 !important;
      isolation: isolate;
      touch-action: pan-x;
      overscroll-behavior: contain;
    }
    body.sho-explore-expanded #filterContainer,
    body.sho-explore-expanded .saved-posts-btn,
    body.sho-explore-expanded .map-style-btn,
    body.sho-explore-expanded .sho1re1-ai-button,
    body.sho-explore-expanded .s1trigger,
    body.sho-explore-expanded .s1hint,
    body.sho-explore-expanded #map .sho-map-recenter-control {
      opacity: 0 !important;
      pointer-events: none !important;
    }
    body.sho-explore-expanded #sho-explore-whiteout {
      cursor: default;
      touch-action: none;
      -webkit-user-select: none;
      user-select: none;
    }

    /* Header art and multiplayer launcher travel with the same drag progress
       as the Explore rail, then return with it when pulled down. */
    /* PhotoSwipe is the full-bleed brand artwork at the top of the map. */
    #photoSwipePlugin {
      transition: transform .64s cubic-bezier(.22,1,.36,1), opacity .46s cubic-bezier(.22,1,.36,1) !important;
    }
    #sho-mp-launch {
      transition: transform .58s cubic-bezier(.16,1,.3,1), opacity .42s ease !important;
    }
    body.sho-explore-expanded #photoSwipePlugin {
      transform: translate3d(0,-100%,0) !important;
      opacity: 0 !important;
    }
    body.sho-explore-expanded #sho-mp-launch {
      opacity: 0 !important;
      pointer-events: none !important;
    }

    /* Search focus: move the carousel rail away and give the From Sawantwadi
       feed the full page, directly below the floating search field. */
    body.sho-dock-search-focus #carousel {
      transform: translate3d(0,calc(-100vh - 260px),0) !important;
      opacity: 0 !important;
      pointer-events: none !important;
      transition:
        transform .58s cubic-bezier(.22,.78,.24,1),
        opacity .42s ease !important;
    }
    body.sho-dock-search-focus #sho-explore-bento-embed {
      pointer-events: auto !important;
    }
    /* The whiteout is only a full-screen interaction layer. In search focus,
       its opaque white fill creates the unwanted wide slab behind the
       floating search pill. Keep the layer and its hit-testing, but let the
       page beneath show through around the pill. */
    body.sho-dock-search-focus #sho-explore-whiteout {
      /* Keep one seamless white page surface so the hidden map/PhotoSwipe
         cannot bleed through as a black rectangle. This is the page canvas,
         not a separate search-bar panel; the search pill remains its own
         elevated control. */
      background: #fff !important;
    }
    body.sho-dock-search-focus #photoSwipePlugin,
    body.sho-dock-search-focus #map {
      visibility: hidden !important;
    }

    body.sho-explore-dragging #carousel,
    body.sho-explore-dragging #sho-explore-whiteout,
    body.sho-explore-dragging #photoSwipePlugin,
    body.sho-explore-dragging #sho-mp-launch,
    body.sho-explore-dragging #savedFilterBtn,
    body.sho-explore-dragging #toggleBtn,
    body.sho-explore-dragging #sho1re1-explore-left-button,
    body.sho-explore-dragging #sho1re1-explore-right-button,
    body.sho-explore-dragging #sho1re1-drive-button,
    body.sho-explore-dragging #sho1re1-map-skin-button,
    body.sho-explore-dragging #sho1re1-garage-button,
    body.sho-explore-dragging #sho1re1-exit-vehicle,
    body.sho-explore-dragging #sho1re1-uturn,
    body.sho-explore-dragging #sho1re1-speed-gears,
    body.sho-explore-dragging #sho1re1-joy-base,
    body.sho-explore-dragging .sho1re1-ai-button,
    body.sho-explore-dragging .saved-posts-btn,
    body.sho-explore-dragging .map-style-btn,
    body.sho-explore-dragging .s1trigger,
    body.sho-explore-dragging .s1hint,
    body.sho-explore-dragging #filterContainer {
      transition: none !important;
    }
    /* The map remains interactive during the first part of the drag.
       JS adds this lock only after the Explore transition crosses its threshold. */
    body.sho-explore-dragging.sho-explore-map-locked #map {
      pointer-events: none !important;
    }
    @media (prefers-reduced-motion: reduce) {
      #sho-explore-whiteout,
      #carousel {
        transition-duration: .01ms !important;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      body.sho-map-only #carousel,
      body.sho-map-only #filterContainer,
      body.sho-map-only .saved-posts-btn,
      body.sho-map-only .map-style-btn,
      body.sho-map-only .sho1re1-ai-button,
      body.sho-map-only .s1trigger,
      body.sho-map-only .s1hint,
      body.sho-map-only #map .sho-map-recenter-control,
      #sho-map-restore-handle {
        transition-duration: .01ms !important;
      }
    }
  `;
  if (!document.querySelector('link[data-sho-anton-font]')) {
    const antonFont = document.createElement('link');
    antonFont.rel = 'stylesheet';
    antonFont.href = 'https://fonts.googleapis.com/css2?family=Anton&display=swap';
    antonFont.setAttribute('data-sho-anton-font', 'true');
    document.head.appendChild(antonFont);
  }
  document.head.appendChild(style);

  // Use a neutral gesture surface, not a native button: global button
  // styling can paint this full-width bottom swipe area as a white panel.
  const restore = document.createElement('div');
  restore.id = 'sho-map-restore-handle';
  restore.setAttribute('role', 'button');
  restore.setAttribute('tabindex', '0');
  restore.setAttribute('aria-label', 'Show map cards and controls');
  restore.title = 'Swipe up to show places';
  document.body.appendChild(restore);

  const exploreWhiteout = document.createElement('div');
  exploreWhiteout.id = 'sho-explore-whiteout';
  exploreWhiteout.setAttribute('aria-hidden', 'true');
  // Keep the white layer inside the app wrapper's stacking context. A body-level
  // overlay at z-index 9000 would sit above the entire wrapper (z-index 100),
  // so the carousel's z-index could never raise it above that overlay.
  const appWrapper = document.getElementById('appWrapper');
  (appWrapper || document.body).appendChild(exploreWhiteout);

  // Full-bleed transparent bento content sits directly below the fixed card rail.
  const bentoEmbed = document.createElement('iframe');
  bentoEmbed.id = 'sho-explore-bento-embed';
  // Do not download the Bento feed, category art or its data script while
  // Explore is completely off-screen. The first real Explore expansion loads it.
  bentoEmbed.dataset.src = './bento-layout.html?v=20261220bentoshortsnew1';
  bentoEmbed.title = 'Explore bento cards';
  bentoEmbed.loading = 'lazy';
  bentoEmbed.setAttribute('aria-hidden', 'true');
  function ensureExploreBentoLoaded() {
    if (bentoEmbed.dataset.loaded === '1') return;
    bentoEmbed.dataset.loaded = '1';
    bentoEmbed.src = bentoEmbed.dataset.src;
  }
  bentoEmbed.setAttribute('allowtransparency', 'true');
  bentoEmbed.setAttribute('scrolling', 'auto');
  exploreWhiteout.appendChild(bentoEmbed);

  // EXPLORE wordmark follows the selected card's exact shrink-and-dock progress.
  const exploreFocusLabel = document.createElement('div');
  exploreFocusLabel.id = 'sho-explore-focus-label';
  exploreFocusLabel.textContent = 'EXPLORE';
  exploreWhiteout.appendChild(exploreFocusLabel);

  // Account action follows the Explore wordmark's exact reveal progress.
  const exploreAccountButton = document.createElement('a');
  exploreAccountButton.id = 'sho-explore-account-button';
  exploreAccountButton.href = './account.html';
  exploreAccountButton.target = '_top';
  exploreAccountButton.setAttribute('aria-label', 'Open account');
  exploreAccountButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"></circle><path d="M5 20c.8-3.2 3.4-5 7-5s6.2 1.8 7 5"></path></svg>';
  exploreWhiteout.appendChild(exploreAccountButton);

  let exploreFocusProgress = 0;
  let exploreFocusStartProgress = 0;
  let exploreFocusAnimationFrame = 0;
  let exploreFocusCard = null;
  let exploreFocusRailTop = null;

  function stopExploreFocusSettle() {
    if (exploreFocusAnimationFrame) {
      cancelAnimationFrame(exploreFocusAnimationFrame);
      exploreFocusAnimationFrame = 0;
    }
  }

  // Once the finger lifts, finish the card's move + shrink as one uninterrupted
  // motion. Never leave it parked at an arbitrary in-between progress value.
  function settleExploreFocus(target) {
    stopExploreFocusSettle();
    const from = exploreFocusProgress;
    const to = Math.max(0, Math.min(1, target));
    if (Math.abs(to - from) < 0.001) {
      paintExploreFocus(to);
      return;
    }
    const duration = Math.max(300, Math.min(460, 420 * Math.abs(to - from)));
    const started = performance.now();

    function frame(now) {
      const linear = Math.min(1, (now - started) / duration);
      // A slightly softer ease-out avoids the abrupt final snap on docking.
      const eased = linear * linear * linear * (linear * (linear * 6 - 15) + 10);
      paintExploreFocus(from + (to - from) * eased);
      if (linear < 1) {
        exploreFocusAnimationFrame = requestAnimationFrame(frame);
      } else {
        exploreFocusAnimationFrame = 0;
        paintExploreFocus(to);
      }
    }
    exploreFocusAnimationFrame = requestAnimationFrame(frame);
  }
  let exploreFocusBaseRect = null;
  let exploreFocusHapticSent = false;
  const exploreFocusTravel = 260;

  function getCenteredExploreCard() {
    const carousel = document.getElementById('carousel');
    if (!carousel) return null;
    const cards = Array.from(carousel.querySelectorAll('.card'));
    if (!cards.length) return null;

    const rail = carousel.getBoundingClientRect();
    const center = rail.left + rail.width / 2;
    let nearest = null;
    let nearestDistance = Infinity;

    // Measure every card in the actual scroll viewport. This deliberately
    // ignores the first DOM card and also works when the rail is mid-scroll.
    cards.forEach(card => {
      const rect = card.getBoundingClientRect();
      if (rect.width <= 0 || rect.right <= rail.left || rect.left >= rail.right) return;
      const distance = Math.abs((rect.left + rect.width / 2) - center);
      if (distance < nearestDistance) {
        nearest = card;
        nearestDistance = distance;
      }
    });
    return nearest || cards[0];
  }

  function rememberExploreCardStyles(card) {
    if (card.__shoExploreSavedStyles) return;
    const computed = getComputedStyle(card);
    const names = ['transform', 'transform-origin', 'opacity', 'z-index',
      'pointer-events', 'animation', 'transition', 'position', 'left', 'top'];
    const inline = {};
    names.forEach(name => {
      inline[name] = {
        value: card.style.getPropertyValue(name),
        priority: card.style.getPropertyPriority(name)
      };
    });
    card.__shoExploreSavedStyles = {
      inline,
      computedTransform: computed.transform,
      computedTransformOrigin: computed.transformOrigin,
      ariaHidden: card.getAttribute('aria-hidden'),
      inert: !!card.inert
    };
  }

  function restoreExploreCardStyles(card) {
    const saved = card.__shoExploreSavedStyles;
    card.classList.remove('sho-explore-focus-card');
    if (saved) {
      Object.keys(saved.inline).forEach(name => {
        const entry = saved.inline[name];
        if (entry.value) card.style.setProperty(name, entry.value, entry.priority);
        else card.style.removeProperty(name);
      });
      if (saved.ariaHidden === null) card.removeAttribute('aria-hidden');
      else card.setAttribute('aria-hidden', saved.ariaHidden);
      card.inert = saved.inert;
      delete card.__shoExploreSavedStyles;
    } else {
      ['transform', 'opacity', 'z-index', 'transform-origin', 'pointer-events',
        'animation', 'transition', 'position', 'left', 'top'].forEach(name => card.style.removeProperty(name));
      card.removeAttribute('aria-hidden');
    }
    delete card.__shoExploreFocusRect;
  }

  function clearExploreFocusStyles() {
    document.querySelectorAll('#carousel .card').forEach(restoreExploreCardStyles);
    exploreFocusLabel.style.transform = 'translate3d(0,-72px,0)';
    exploreFocusLabel.style.opacity = '0';
    exploreAccountButton.style.transform = 'translate3d(0,-72px,0)';
    exploreAccountButton.style.opacity = '0';
    exploreAccountButton.style.pointerEvents = 'none';
    exploreFocusCard = null;
    exploreFocusBaseRect = null;
    exploreFocusRailTop = null;
  }

  // Anchor the bento iframe to the real on-screen bottom edge of the
  // moving carousel/card. Measuring the rendered element avoids guessed
  // pixel offsets that drift when card size, safe areas or viewport change.
  function syncExploreBentoPosition(useFocusedCard) {
    const bento = document.getElementById('sho-explore-bento-embed');
    const carousel = document.getElementById('carousel');
    if (!bento || !carousel) return;
    // Follow the actual card while it docks toward the upper-left. When
    // focus is not active, follow the full carousel rail as usual.
    // In Bento search mode, start the feed immediately below the floating
    // search pill. Measure the pill's live visual edge so its origin-aware
    // entrance animation and safe-area positioning stay in sync.
    const floatingSearch = document.querySelector('body > .sho-explore-dock-search');
    let edge = document.body.classList.contains('sho-dock-search-focus')
      ? (floatingSearch ? floatingSearch.getBoundingClientRect().bottom : 190)
      : carousel.getBoundingClientRect().bottom;
    if (!document.body.classList.contains('sho-dock-search-focus') &&
        useFocusedCard && exploreFocusCard && carousel.contains(exploreFocusCard)) {
      edge = exploreFocusCard.getBoundingClientRect().bottom;
    }
    const top = Math.max(0, Math.min(window.innerHeight, edge + 8));
    bento.style.setProperty('top', top + 'px', 'important');
    bento.style.setProperty('height', Math.max(0, window.innerHeight - top) + 'px', 'important');
  }

  // Follow CSS-settled rail motion as well as finger-driven motion. The
  // carousel transitions for a short time after pointer-up, so keep measuring
  // its rendered edge until that transition has completed.
  function trackExploreBentoDuringSettle() {
    const started = performance.now();
    function frame(now) {
      // The rail itself has a 580ms CSS transition. Keep recomputing the
      // focused card's vertical compensation until that movement has ended;
      // otherwise a fast flick can finish the card animation before the rail,
      // letting the selected card drift above the viewport.
      if (exploreFocusProgress > 0.001) {
        paintExploreFocus(exploreFocusProgress);
      } else {
        syncExploreBentoPosition(false);
      }
      if (now - started < 850) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function paintExploreFocus(progress) {
    const previousProgress = exploreFocusProgress;
    exploreFocusProgress = Math.max(0, Math.min(1, progress));
    const p = exploreFocusProgress;
    const carousel = document.getElementById('carousel');
    if (!carousel) return;

    // Resolve a fresh target whenever a new focus animation begins. This lets
    // every currently centered carousel item dock correctly after horizontal
    // scrolling instead of reusing the first card from an earlier gesture.
    if (p > 0.001 && previousProgress <= 0.001) {
      exploreFocusCard = getCenteredExploreCard();
      exploreFocusRailTop = carousel.getBoundingClientRect().top;
      carousel.querySelectorAll('.card').forEach(card => {
        delete card.__shoExploreFocusRect;
      });
    }
    if (!exploreFocusCard || !carousel.contains(exploreFocusCard)) {
      exploreFocusCard = getCenteredExploreCard();
    }
    if (!exploreFocusCard) return;
    document.body.classList.toggle('sho-explore-focus', p > 0.001);
    exploreFocusLabel.style.transform = 'translate3d(0,' + (-72 * (1 - p)) + 'px,0)';
    exploreFocusLabel.style.opacity = String(p);
    exploreAccountButton.style.transform = 'translate3d(0,' + (-72 * (1 - p)) + 'px,0)';
    exploreAccountButton.style.opacity = String(p);
    exploreAccountButton.style.pointerEvents = p > 0.92 ? 'auto' : 'none';
    const cards = Array.from(carousel.querySelectorAll('.card'));
    const baseRects = cards.map(card => {
      const saved = card.__shoExploreFocusRect;
      if (saved) return saved;
      const r = card.getBoundingClientRect();
      const value = { left: r.left, top: r.top, width: r.width, height: r.height };
      card.__shoExploreFocusRect = value;
      return value;
    });
    const selectedIndex = Math.max(0, cards.indexOf(exploreFocusCard));
    const selectedRect = baseRects[selectedIndex];
    const targetLeft = 16;
    const targetTop = 16;
    // The selected card docks at the upper-left while side cards move away
    // in their respective directions, fade out, and become inert.
    const targetWidth = 56;
    cards.forEach((card, cardIndex) => {
      rememberExploreCardStyles(card);
      const isSelected = card === exploreFocusCard;
      card.classList.toggle('sho-explore-focus-card', isSelected);
      if (isSelected) {
        const rect = baseRects[cardIndex];
        const cardScale = rect.width > 0 ? targetWidth / rect.width : 0.21;
        const currentScale = 1 + (cardScale - 1) * p;
        const dx = targetLeft - rect.left;
        const railRect = carousel.getBoundingClientRect();
        const railShift = exploreFocusRailTop === null ? 0 : railRect.top - exploreFocusRailTop;
        const dy = targetTop - rect.top - railShift;
        // Translate the card from its measured viewport position into the
        // fixed upper-left target. Use transform translation so scrolling,
        // flex positioning and carousel snap cannot cancel the movement.
        const targetX = railRect.left + targetLeft;
        card.style.setProperty('transform-origin', 'top left', 'important');
        card.style.setProperty('animation', 'none', 'important');
        card.style.setProperty('transition', 'none', 'important');
        card.style.setProperty('transform',
          'translate3d(' + ((targetX - rect.left) * p) + 'px,' +
          (dy * p) + 'px,0) scale(' + currentScale + ')', 'important');
        card.style.setProperty('opacity', '1', 'important');
        card.style.setProperty('z-index', '9004', 'important');
        card.style.setProperty('pointer-events', 'auto', 'important');
        card.setAttribute('aria-hidden', 'false');
        card.inert = false;
      } else {
        // Side cards leave in the direction of their position relative to
        // the selected card, shrinking and fading fully out as they travel.
        const saved = card.__shoExploreSavedStyles;
        const rect = baseRects[cardIndex];
        const baseTransform = saved && saved.computedTransform !== 'none'
          ? saved.computedTransform : '';
        const cardScale = rect && rect.width > 0 ? targetWidth / rect.width : 0.21;
        const currentScale = 1 + (cardScale - 1) * p;
        const exitsLeft = cardIndex < selectedIndex;
        const travel = rect
          ? (exitsLeft
              ? rect.left + rect.width + 36
              : window.innerWidth - rect.left + 36)
          : window.innerWidth;
        const direction = exitsLeft ? -1 : 1;
        card.style.setProperty('transform',
          'translate3d(' + (direction * travel * p) + 'px,0,0) scale(' + currentScale + ')' +
          (baseTransform ? ' ' + baseTransform : ''), 'important');
        card.style.setProperty('transform-origin', exitsLeft ? 'top right' : 'top left', 'important');
        card.style.setProperty('animation', 'none', 'important');
        card.style.setProperty('transition', 'none', 'important');
        card.style.setProperty('opacity', String(Math.max(0, 1 - p)), 'important');
        card.style.setProperty('z-index', '1', 'important');
        card.style.setProperty('pointer-events', 'none', 'important');
        card.setAttribute('aria-hidden', 'true');
        card.inert = true;
      }
    });
    if (p > 0 && !exploreFocusHapticSent && navigator.vibrate) {
      navigator.vibrate(12);
      exploreFocusHapticSent = true;
    }
    syncExploreBentoPosition(p > 0.001);
    if (p <= 0.001) {
      document.body.classList.remove('sho-explore-focus');
      clearExploreFocusStyles();
      exploreFocusHapticSent = false;
    }
  }

  let exploreProgress = 0;
  let exploreStartProgress = 0;
  let exploreStartTime = 0;
  let exploreLastY = 0;
  let exploreVelocity = 0;
  let exploreGestureAxis = null;
  let mapOnlyDragProgress = 0;
  let mapOnlyDragActive = false;

  // Cache each control's unanimated screen position and original transform for
  // one gesture. The side is recalculated after the user repositions a button.
  let exploreExitMetrics = new WeakMap();
  function resetExploreExitMetrics() {
    exploreExitMetrics = new WeakMap();
  }
  const EXITING_CONTROLS = [
    '.sho1re1-ai-button', '.saved-posts-btn', '.map-style-btn', '.s1trigger',
    '#savedFilterBtn', '#toggleBtn',
    '#sho1re1-explore-left-button', '#sho1re1-explore-right-button',
    '#sho-mp-launch', '#sho1re1-map-skin-button',
    '#sho1re1-garage-button', '#sho1re1-exit-vehicle', '#sho1re1-uturn',
    '#sho1re1-speed-gears', '#sho1re1-joy-base'
  ].join(',');
  function paintExitingControls(progress) {
    document.querySelectorAll(EXITING_CONTROLS).forEach(el => {
      let metrics = exploreExitMetrics.get(el);
      if (!metrics) {
        const rect = el.getBoundingClientRect();
        const computed = getComputedStyle(el).transform;
        const exploreBar = document.querySelector('#custom-explore-bar-root .explore-wrapper');
        const barRect = exploreBar ? exploreBar.getBoundingClientRect() : null;
        // Controls below the Explore bar's horizontal centre leave downward.
        // All other controls leave horizontally, toward their current side.
        const belowExploreBar = !!barRect &&
          (rect.top + rect.height / 2) > (barRect.top + barRect.height / 2);
        metrics = {
          width: rect.width,
          height: rect.height,
          axis: belowExploreBar ? 'y' : 'x',
          direction: belowExploreBar ? 1 :
            ((rect.left + rect.width / 2) < (window.innerWidth / 2) ? -1 : 1),
          baseTransform: computed && computed !== 'none' ? computed : ''
        };
        exploreExitMetrics.set(el, metrics);
      }
      const distance = metrics.axis === 'y'
        ? window.innerHeight + metrics.height + 24
        : window.innerWidth + metrics.width + 24;
      const x = metrics.axis === 'x' ? metrics.direction * distance * progress : 0;
      const y = metrics.axis === 'y' ? distance * progress : 0;
      el.style.setProperty(
        'transform',
        'translate3d(' + x + 'px,' + y + 'px,0)' +
          (metrics.baseTransform ? ' ' + metrics.baseTransform : ''),
        'important'
      );
      el.style.setProperty('opacity', String(1 - progress), 'important');
    });
  }

  const DRIVE_EXIT_CONTROLS = [
    '#sho1re1-map-skin-button', '#sho1re1-garage-button',
    '#sho1re1-exit-vehicle', '#sho1re1-uturn',
    '#sho1re1-speed-gears', '#sho1re1-joy-base'
  ].join(',');
  let driveExitGesture = null;
  let driveExitMetrics = new WeakMap();

  function beginDriveExitGesture(x, y, source, pointerId) {
    if (driveExitGesture) return;
    driveExitGesture = {
      x, y, lastX: x, lastY: y, source, pointerId,
      axis: null, recognized: false, progress: 0
    };
    driveExitMetrics = new WeakMap();
  }

  function paintDriveExitProgress(progress) {
    const p = Math.max(0, Math.min(1, progress));
    if (p > 0) document.body.classList.add('sho-drive-exit-dragging');
    document.querySelectorAll(DRIVE_EXIT_CONTROLS).forEach(el => {
      let metrics = driveExitMetrics.get(el);
      if (!metrics) {
        const rect = el.getBoundingClientRect();
        const computed = getComputedStyle(el);
        metrics = {
          side: rect.left + rect.width / 2 < window.innerWidth / 2 ? -1 : 1,
          width: rect.width,
          baseTransform: computed.transform,
          baseOpacity: computed.opacity
        };
        driveExitMetrics.set(el, metrics);
      }
      const distance = window.innerWidth + metrics.width + 28;
      const x = metrics.side * distance * p;
      const base = metrics.baseTransform && metrics.baseTransform !== 'none'
        ? ' ' + metrics.baseTransform : '';
      el.style.setProperty('transform', 'translate3d(' + x + 'px,0,0)' + base, 'important');
      el.style.setProperty('opacity', String(Number(metrics.baseOpacity) * (1 - p)), 'important');
    });
  }

  function updateDriveExitGesture(x, y) {
    const gesture = driveExitGesture;
    if (!gesture) return false;
    const dx = x - gesture.x;
    const dy = y - gesture.y;
    if (!gesture.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 8) {
      gesture.axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'horizontal' : 'vertical';
    }
    if (gesture.axis !== 'vertical') return false;
    if (dy < -8) gesture.recognized = true;
    if (!gesture.recognized) return false;
    gesture.lastX = x;
    gesture.lastY = y;
    gesture.progress = Math.max(0, Math.min(1, -dy / 280));
    paintDriveExitProgress(gesture.progress);
    return true;
  }

  async function finishDriveExitGesture(x, y) {
    const gesture = driveExitGesture;
    if (!gesture) return;
    if (Number.isFinite(x) && Number.isFinite(y)) updateDriveExitGesture(x, y);
    driveExitGesture = null;
    const dx = (Number.isFinite(x) ? x : gesture.lastX) - gesture.x;
    const dy = (Number.isFinite(y) ? y : gesture.lastY) - gesture.y;
    const commit = gesture.recognized && dy < -70 && Math.abs(dy) > Math.abs(dx) * 1.2;
    const jobs = [];
    const animations = [];
    document.querySelectorAll(DRIVE_EXIT_CONTROLS).forEach(el => {
      const metrics = driveExitMetrics.get(el);
      if (!metrics) return;
      const current = getComputedStyle(el);
      const fromTransform = current.transform === 'none' ? 'translate3d(0,0,0)' : current.transform;
      const fromOpacity = current.opacity;
      const distance = window.innerWidth + metrics.width + 28;
      const base = metrics.baseTransform && metrics.baseTransform !== 'none'
        ? ' ' + metrics.baseTransform : '';
      const endTransform = commit
        ? 'translate3d(' + (metrics.side * distance) + 'px,0,0)' + base
        : (metrics.baseTransform && metrics.baseTransform !== 'none' ? metrics.baseTransform : 'translate3d(0,0,0)');
      const animation = el.animate([
        { transform: fromTransform, opacity: fromOpacity },
        { transform: endTransform, opacity: commit ? 0 : metrics.baseOpacity }
      ], {
        duration: commit ? 145 : 190,
        easing: commit ? 'cubic-bezier(.22,.72,.18,1)' : 'cubic-bezier(.2,.8,.2,1)',
        fill: 'forwards'
      });
      animations.push(animation);
      jobs.push(animation.finished.catch(() => {}));
    });
    if (jobs.length) await Promise.all(jobs);
    animations.forEach(animation => { try { animation.cancel(); } catch (_) {} });
    document.body.classList.remove('sho-drive-exit-dragging');
    if (commit) {
      if (!restoreCardsAndExitDrive()) {
        document.querySelectorAll(DRIVE_EXIT_CONTROLS).forEach(el => {
          el.style.removeProperty('transform');
          el.style.removeProperty('opacity');
        });
      }
    } else {
      document.querySelectorAll(DRIVE_EXIT_CONTROLS).forEach(el => {
        el.style.removeProperty('transform');
        el.style.removeProperty('opacity');
      });
    }
    driveExitMetrics = new WeakMap();
  }

  function paintMapOnlyProgress(progress) {
    mapOnlyDragProgress = Math.max(0, Math.min(1, progress));
    const p = mapOnlyDragProgress;
    const down = window.innerHeight + 80;
    const carousel = document.getElementById('carousel');
    const filters = document.getElementById('filterContainer');
    if (carousel) carousel.style.setProperty('transform', 'translate3d(0,' + (down * p) + 'px,0)', 'important');
    if (filters) filters.style.setProperty('transform', 'translate3d(0,' + (down * p) + 'px,0)', 'important');
    paintExitingControls(p);
    const hint = document.querySelector('.s1hint');
    if (hint) hint.style.setProperty('opacity', String(1-p), 'important');
    const recenter = document.querySelector('#map .sho-map-recenter-control');
    if (recenter) {
      const bar = document.querySelector('#custom-explore-bar-root .explore-wrapper');
      const recenterRect = recenter.getBoundingClientRect();
      const matrix = getComputedStyle(recenter).transform;
      let currentY = 0;
      if (matrix && matrix !== 'none') {
        const match3d = matrix.match(/^matrix3d\\((.+)\\)$/);
        const match2d = matrix.match(/^matrix\\((.+)\\)$/);
        if (match3d) currentY = Number(match3d[1].split(',')[13]) || 0;
        else if (match2d) currentY = Number(match2d[1].split(',')[5]) || 0;
      }
      const baseBottom = recenterRect.bottom - currentY;
      const barTop = bar ? bar.getBoundingClientRect().top : window.innerHeight - 72;
      const safeTravel = Math.max(0, Math.min(205, barTop - 12 - baseBottom));
      recenter.style.setProperty('--sho-map-recenter-shift', safeTravel + 'px');
      recenter.style.setProperty('transform', 'translate3d(0,' + (safeTravel*p) + 'px,0)', 'important');
    }
    restore.style.setProperty('transform', 'translate3d(0,' + (18*(1-p)) + 'px,0)', 'important');
    restore.style.setProperty('opacity', String(p), 'important');
  }

  function finishMapOnlyDrag(enterMapOnly) {
    // A pull-down can begin while Explore's expanded whiteout is still active.
    // Clearing only the overlay's inline opacity is insufficient because the
    // .sho-explore-expanded CSS rule forces it back to fully opaque. Close the
    // Explore state first so the white interaction layer cannot remain stuck.
    if (document.body.classList.contains('sho-explore-expanded') ||
        document.body.classList.contains('sho-explore-focus') ||
        document.body.classList.contains('sho-dock-search-focus')) {
      setExploreExpanded(false);
    }
    document.body.classList.remove('sho-map-only-dragging');
    ['#carousel','#filterContainer',EXITING_CONTROLS,'.s1hint','#map .sho-map-recenter-control'].forEach(selector => {
      document.querySelectorAll(selector).forEach(el => {
        el.style.removeProperty('transform');
        el.style.removeProperty('opacity');
      });
    });
    restore.style.removeProperty('transform');
    restore.style.removeProperty('opacity');

    // Explore's expanded/focus stage can leave its whiteout and focus label
    // active if Drive was launched while that transition was interrupted.
    exploreWhiteout.style.removeProperty('opacity');
    exploreWhiteout.style.removeProperty('pointer-events');
    exploreFocusLabel.style.removeProperty('transform');
    exploreFocusLabel.style.removeProperty('opacity');
    clearExploreFocusStyles();
    resetExploreExitMetrics();
    document.body.classList.toggle('sho-map-only', !!enterMapOnly);
    mapOnlyDragProgress = enterMapOnly ? 1 : 0;
    mapOnlyDragActive = false;
    if (enterMapOnly) paintMapOnlyProgress(1);
  }

  // Shared entry point for one-tap Drive launch. Reuse the same complete
  // map-only transition as a deliberate carousel pull, including side controls.
  window.Sho1re1PrepareDriveLayout = async function () {
    stopExploreFocusSettle();
    const body = document.body;
    body.classList.remove('sho-explore-dragging');
    const launcher = document.getElementById('sho1re1-explore-left-button');
    const origin = launcher ? launcher.getBoundingClientRect() : null;
    const ox = origin ? origin.left + origin.width / 2 : window.innerWidth - 44;
    const oy = origin ? origin.top + origin.height / 2 : window.innerHeight - 44;
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      if (body.classList.contains('sho-explore-expanded')) setExploreExpanded(false);
      finishMapOnlyDrag(true);
      const mapRoot = document.getElementById('map');
      if (mapRoot) mapRoot.setAttribute('aria-hidden', 'false');
      if (window.Sho1re1Map && typeof window.Sho1re1Map.dragging?.disable === 'function') window.Sho1re1Map.dragging.disable();
      return true;
    }


    // Animate the actual UI layers toward the Drive icon before switching
    // to map-only mode. Each element calculates its own travel from its
    // current screen position, so the motion feels anchored to the tap.
    const selectors = [
      '#carousel', '#filterContainer',
      '.sho1re1-ai-button', '.saved-posts-btn', '.map-style-btn',
      '.s1trigger', '#savedFilterBtn', '#toggleBtn',
      '#sho1re1-explore-right-button', '#sho-mp-launch',
      '.s1hint', '#map .sho-map-recenter-control'
    ];
    const targets = [];
    selectors.forEach(selector => document.querySelectorAll(selector).forEach(el => {
      if (!el || el === launcher || el.dataset.shoDriveAnimating === '1') return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      el.dataset.shoDriveAnimating = '1';
      const dx = ox - (rect.left + rect.width / 2);
      const dy = oy - (rect.top + rect.height / 2);
      const from = getComputedStyle(el).transform;
      const anim = el.animate([
        { transform: from === 'none' ? 'translate3d(0,0,0) scale(1)' : from, opacity: getComputedStyle(el).opacity },
        { transform: 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(.16)', opacity: 0 }
      ], {
        duration: 430,
        delay: Math.min(targets.length * 14, 105),
        easing: 'cubic-bezier(.22,.72,.18,1)',
        fill: 'forwards'
      });
      targets.push(anim.finished.catch(() => {}));
      // Keep the marker until the post-transition cleanup below. Removing
      // it on finish made cleanup miss this element, leaving the WAAPI
      // fill:forwards transform/opacity permanently applied after Drive.
      anim.onfinish = () => {};
      anim.oncancel = () => { delete el.dataset.shoDriveAnimating; };
    }));

    if (targets.length) await Promise.all(targets);
    if (body.classList.contains('sho-explore-expanded')) setExploreExpanded(false);
    finishMapOnlyDrag(true);
    const mapRoot = document.getElementById('map');
    if (mapRoot) mapRoot.setAttribute('aria-hidden', 'false');
    if (window.Sho1re1Map && typeof window.Sho1re1Map.dragging?.disable === 'function') {
      window.Sho1re1Map.dragging.disable();
    }
    // Remove finished animation effects after map-only CSS has taken over.
    document.querySelectorAll('[data-sho-drive-animating="1"]').forEach(el => {
      if (el.getAnimations) el.getAnimations().forEach(anim => anim.cancel());
      delete el.dataset.shoDriveAnimating;
    });
    return true;
  };

  function paintExploreProgress(progress) {
    exploreProgress = Math.max(0, Math.min(1, progress));
    if (typeof window.Sho1re1SetExploreDockProgress === 'function') {
      window.Sho1re1SetExploreDockProgress(exploreProgress);
    }
    const carousel = document.getElementById('carousel');
    const travel = Math.max(1, window.innerHeight - 245);
    if (carousel) {
      carousel.style.setProperty('transform', 'translate3d(0,' + (-travel * exploreProgress) + 'px,0)', 'important');
    }
    // Keep the embed attached to the moving rail: it rises from below the
    // screen to the rail's lower edge instead of remaining parked at 240px.
    const bento = document.getElementById('sho-explore-bento-embed');
    syncExploreBentoPosition(false);
    // The top brand artwork is the PhotoSwipe full-bleed slideshow.
    const photoSwipe = document.getElementById('photoSwipePlugin');
    if (photoSwipe) {
      const photoSwipeTravel = photoSwipe.offsetHeight || (window.innerWidth * 0.5625);
      photoSwipe.style.setProperty('transform', 'translate3d(0,' + (-photoSwipeTravel * exploreProgress) + 'px,0)', 'important');
      photoSwipe.style.setProperty('opacity', String(1 - exploreProgress), 'important');
    }
    // Every movable control exits toward the side where it is currently placed.
    paintExitingControls(exploreProgress);
    const hint = document.querySelector('.s1hint');
    if (hint) hint.style.setProperty('opacity', String(1 - exploreProgress), 'important');

    exploreWhiteout.style.opacity = String(exploreProgress);
    // Don't steal map input at the start of a gesture. Lock both the map and
    // overlay only after a meaningful portion of the transition has completed.
    const mapInteractionThreshold = 1; // Lock the map only at exactly 100% Explore progress.
    const mapLocked = exploreProgress >= mapInteractionThreshold;
    document.body.classList.toggle('sho-explore-map-locked', mapLocked);
    exploreWhiteout.style.pointerEvents = mapLocked ? 'auto' : 'none';
  }

  function setExploreExpanded(expanded) {
    document.body.classList.remove('sho-explore-dragging', 'sho-explore-map-locked');
    if (!expanded) {
      stopExploreFocusSettle();
      document.body.classList.remove('sho-explore-focus', 'sho-dock-search-focus');
      exploreFocusProgress = 0;
      exploreFocusHapticSent = false;
      clearExploreFocusStyles();
      // Restore the category tiles and clear the Bento-only search when the
      // focused search view is dismissed.
      const bentoFrame = document.getElementById('sho-explore-bento-embed');
      if (bentoFrame && bentoFrame.contentWindow) {
        const resetMessage = { type: 'sho-bento-search-state', active: false, query: '' };
        try { bentoFrame.contentWindow.postMessage(resetMessage, location.origin); } catch (_) {}
        bentoFrame.addEventListener('load', function () {
          try { bentoFrame.contentWindow.postMessage(resetMessage, location.origin); } catch (_) {}
        }, { once: true });
      }
      window.dispatchEvent(new CustomEvent('sho1re1-search-focus-change', { detail: { active: false } }));
    }
    document.body.classList.toggle('sho-explore-expanded', !!expanded);
    if (expanded) {
      ensureExploreBentoLoaded();
      bentoEmbed.setAttribute('aria-hidden', 'false');
    } else {
      bentoEmbed.setAttribute('aria-hidden', 'true');
    }
    if (typeof window.Sho1re1SetExploreDockProgress === 'function') {
      window.Sho1re1SetExploreDockProgress(expanded ? 1 : 0);
    }
    // Do not clear the measured iframe position here: that was resetting it
    // to the static 240px CSS offset at the end of every gesture.
    syncExploreBentoPosition(exploreFocusProgress > 0.001);
    trackExploreBentoDuringSettle();
    const carousel = document.getElementById('carousel');
    if (carousel) {
      carousel.style.removeProperty('transform');
      carousel.style.removeProperty('opacity');
    }
    const filters = document.getElementById('filterContainer');
    if (filters) {
      filters.style.removeProperty('transform');
      filters.style.removeProperty('opacity');
    }
    const photoSwipe = document.getElementById('photoSwipePlugin');
    if (photoSwipe) {
      photoSwipe.style.removeProperty('transform');
      photoSwipe.style.removeProperty('opacity');
    }
    const multiplayer = document.getElementById('sho-mp-launch');
    if (multiplayer) {
      multiplayer.style.removeProperty('transform');
      multiplayer.style.removeProperty('opacity');
    }
    document.querySelectorAll(EXITING_CONTROLS + ', .s1hint').forEach(el => {
      el.style.removeProperty('transform');
      el.style.removeProperty('opacity');
    });
    resetExploreExitMetrics();
    if (expanded) paintExitingControls(1);
    exploreWhiteout.style.opacity = '';
    exploreWhiteout.style.pointerEvents = '';
    exploreProgress = expanded ? 1 : 0;
    const mapRoot = document.getElementById('map');
    if (mapRoot) mapRoot.setAttribute('aria-hidden', expanded ? 'true' : 'false');
    // Leaflet can retain a pressed/dragging state if a gesture is interrupted.
    if (expanded && window.Sho1re1Map && typeof window.Sho1re1Map.dragging?.disable === 'function') {
      window.Sho1re1Map.dragging.disable();
    }
    if (!expanded && window.Sho1re1Map && typeof window.Sho1re1Map.dragging?.enable === 'function') {
      window.Sho1re1Map.dragging.enable();
    }
  }

  // Open the Bento feed as a dedicated search surface from the dock search bar.
  // The category grid is tucked away and the From Sawantwadi feed rises below
  // the search field. The feed itself receives search queries from the parent.
  window.Sho1re1EnterDockSearchFocus = function () {
    const body = document.body;
    // Search focus is a layer above the already-expanded dock. Do not call
    // setExploreExpanded(true) here: that would reset the underlying carousel
    // state and make clearing the search close the entire Explore surface.
    if (body.classList.contains('sho-map-only') ||
        !body.classList.contains('sho-explore-expanded')) return false;
    body.classList.add('sho-dock-search-focus');
    window.dispatchEvent(new CustomEvent('sho1re1-search-focus-change', { detail: { active: true } }));

    const bentoFrame = document.getElementById('sho-explore-bento-embed');
    const sendBentoFocusState = function () {
      if (!bentoFrame || !bentoFrame.contentWindow) return;
      try {
        bentoFrame.contentWindow.postMessage(
          { type: 'sho-bento-search-state', active: true },
          location.origin
        );
        const searchInput = document.querySelector('#custom-explore-bar-root .sho-explore-dock-search input');
        bentoFrame.contentWindow.postMessage(
          { type: 'sho-bento-search-query', query: searchInput ? searchInput.value : '' },
          location.origin
        );
      } catch (_) {}
    };
    if (bentoFrame && bentoFrame.contentWindow) {
      sendBentoFocusState();
      bentoFrame.addEventListener('load', sendBentoFocusState, { once: true });
    }
    syncExploreBentoPosition(false);
    return true;
  };

  window.Sho1re1ExitDockSearchFocus = function () {
    const body = document.body;
    if (!body.classList.contains('sho-dock-search-focus')) return false;

    // Leave the main Explore dock open. Only reverse the search-focus layer,
    // restore Bento categories, and bring the carousel back to its docked rail.
    body.classList.remove('sho-dock-search-focus');
    const bentoFrame = document.getElementById('sho-explore-bento-embed');
    if (bentoFrame && bentoFrame.contentWindow) {
      try {
        bentoFrame.contentWindow.postMessage(
          { type: 'sho-bento-search-state', active: false, query: '' },
          location.origin
        );
      } catch (_) {}
    }
    window.dispatchEvent(new CustomEvent('sho1re1-search-focus-change', { detail: { active: false } }));
    // The carousel is still returning from its off-screen search-focus
    // position. Keep measuring the Bento iframe through that 580ms transition
    // so it settles back below the restored carousel instead of staying
    // incorrectly stretched across the whole screen.
    syncExploreBentoPosition(false);
    trackExploreBentoDuringSettle();
    return true;
  };

  // my-location.js creates Recenter inside #map. Tag only that exact control;
  // no map panes, markers, or Leaflet gesture handlers are modified.
  function tagRecenter() {
    const mapRoot = document.getElementById('map');
    if (!mapRoot) return;
    mapRoot.querySelectorAll('button').forEach(button => {
      if (/recenter|locating/i.test(button.textContent || '')) {
        button.classList.add('sho-map-recenter-control');
      }
    });
  }
  tagRecenter();
  const observer = new MutationObserver(tagRecenter);
  observer.observe(document.getElementById('map') || document.body, {
    childList: true,
    subtree: true,
    characterData: true
  });

  let startX = 0;
  let startY = 0;
  let active = false;
  let trackingRestore = false;
  let pointerId = null;
  let startedInCarousel = false;

  const OVERLAY_SELECTOR = [
    '#carousel', '#filterContainer'
  ].join(',');

  function inOverlay(target) {
    if (!(target instanceof Element)) return false;
    if (document.body.classList.contains('sho-explore-expanded') &&
        target.closest('#sho-explore-whiteout')) return true;
    return !!target.closest(OVERLAY_SELECTOR);
  }

  function onPointerDown(event) {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;

    const onRestore = event.target === restore || restore.contains(event.target);
    const drive = window.Sho1re1Drive;
    const driving = !!(drive && drive.isActive && drive.isActive());
    const mapOnly = document.body.classList.contains('sho-map-only');
    const driveControl = event.target instanceof Element &&
      event.target.closest('#sho1re1-drive-ui, #sho1re1-drive-button');

    // Keep the original map-only gesture contract: the hidden carousel is
    // represented by the full-width restore surface at the bottom. A pull
    // beginning there restores cards and exits Drive; map/joystick gestures
    // elsewhere are not reinterpreted as carousel gestures.
    if (driving || mapOnly) {
      if (!mapOnly || !onRestore || driveControl) return;
    } else {
      if (!inOverlay(event.target)) return;
      // Outside Drive, keep buttons, links, inputs and page-edge gestures native.
      if (event.target.closest('button, input, textarea, select, a, .swipe-zone')) return;
      if (!document.body.classList.contains('sho-explore-expanded') &&
          (event.clientY < window.innerHeight * .14 || event.clientY > window.innerHeight * .92)) return;
    }

    stopExploreFocusSettle();
    // Expanded/map-only controls are already translated off-screen. Keep the
    // original-position measurements from the gesture that hid them.
    if (!document.body.classList.contains('sho-explore-expanded') &&
        !document.body.classList.contains('sho-map-only')) resetExploreExitMetrics();
    startX = event.clientX;
    startY = event.clientY;
    startedInCarousel = !!(event.target instanceof Element && event.target.closest('#carousel'));
    active = true;
    trackingRestore = onRestore;
    pointerId = event.pointerId;
    if (driving && mapOnly && onRestore) {
      beginDriveExitGesture(event.clientX, event.clientY, 'pointer', event.pointerId);
    }
    const isExpanded = document.body.classList.contains('sho-explore-expanded');
    exploreStartProgress = isExpanded ? 1 : 0;
    exploreProgress = exploreStartProgress;
    exploreFocusStartProgress = isExpanded ? exploreFocusProgress : 0;
    if (isExpanded && !exploreFocusCard) exploreFocusCard = getCenteredExploreCard();
    exploreFocusHapticSent = exploreFocusStartProgress > 0;
    exploreStartTime = performance.now();
    exploreLastY = event.clientY;
    exploreVelocity = 0;
    exploreGestureAxis = null;
    mapOnlyDragActive = false;
    mapOnlyDragProgress = 0;
    if (!trackingRestore && !document.body.classList.contains('sho-map-only')) {
      document.body.classList.add('sho-explore-dragging');
    }
  }

  function onPointerMove(event) {
    if (!active || event.pointerId !== pointerId) return;
    if (driveExitGesture && driveExitGesture.source === 'pointer') {
      if (updateDriveExitGesture(event.clientX, event.clientY) && event.cancelable) event.preventDefault();
      return;
    }
    if (trackingRestore || document.body.classList.contains('sho-map-only')) return;
    const dy = event.clientY - startY;
    const dx = event.clientX - startX;
    if (!exploreGestureAxis && Math.max(Math.abs(dx), Math.abs(dy)) > 8) {
      exploreGestureAxis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'horizontal' : 'vertical';
    }
    // Preserve native horizontal card scrolling; only a vertical gesture
    // is allowed to move the whole Explore surface.
    if (exploreGestureAxis === 'horizontal') return;
    if (exploreGestureAxis !== 'vertical') return;
    if (event.cancelable) event.preventDefault();

    // Explore has two stages. Stage one reveals the white surface and lifts
    // the carousel. Continuing the same upward drag crosses a haptic threshold
    // and docks the centered card at the upper-left as the other cards fade.
    const isExpandedNow = document.body.classList.contains('sho-explore-expanded');
    if (isExpandedNow) {
      paintExploreFocus(exploreFocusStartProgress - dy / exploreFocusTravel);
      // The dock reverses from its current size as the expanded surface is
      // pulled down, staying anchored to the bar's original screen position.
      const revealTravel = Math.max(1, window.innerHeight - 245);
      if (typeof window.Sho1re1SetExploreDockProgress === 'function') {
        window.Sho1re1SetExploreDockProgress(1 - Math.max(0, Math.min(1, Math.max(0, dy) / revealTravel)));
      }
      // Pulling the expanded rail down brings every control back from the
      // same side it exited, using its saved pre-animation screen position.
      paintExitingControls(Math.max(0, Math.min(1, 1 - Math.max(0, dy) / revealTravel)));
    } else if (!document.body.classList.contains('sho-map-only') && dy > 0) {
      if (!mapOnlyDragActive) {
        mapOnlyDragActive = true;
        document.body.classList.remove('sho-explore-dragging');
        document.body.classList.add('sho-map-only-dragging');
      }
      paintMapOnlyProgress(dy / Math.max(1, window.innerHeight + 80));
    } else if (mapOnlyDragActive) {
      paintMapOnlyProgress(0);
    } else {
      const travel = Math.max(1, window.innerHeight - 245);
      const totalUp = Math.max(0, -dy);
      const stageOne = Math.min(1, totalUp / travel);
      const stageTwo = Math.max(0, (totalUp - travel) / exploreFocusTravel);
      paintExploreProgress(stageOne);
      if (stageTwo > 0) paintExploreFocus(stageTwo);
      else if (exploreFocusProgress > 0) paintExploreFocus(0);
    }
    const now = performance.now();
    const dt = Math.max(1, now - exploreStartTime);
    exploreVelocity = (event.clientY - exploreLastY) / dt;
    exploreLastY = event.clientY;
    exploreStartTime = now;
  }

  // One authoritative recovery path for every way Drive can stop.
  // Reuse Explore's own reset routine so its progress and card styles are reset.
  function restoreNormalMapUI() {
    const body = document.body;

    // Close a real 3D session through its owner first, then also clear orphaned
    // 3D state. The 3D isolation CSS hides every appWrapper child (including
    // the carousel and normal controls), so removing only Drive classes is not
    // enough when that state was left behind.
    if (body.classList.contains('sho-max-3d-experience') &&
        typeof window.Sho1re1ExitMax3DExperience === 'function') {
      try { window.Sho1re1ExitMax3DExperience(); } catch (error) {
        console.warn('Could not close suspended 3D view:', error);
      }
    }
    body.classList.remove('sho-max-3d-experience', 'sho-max-3d-landscape');
    const stale3DOverlay = document.getElementById('sho-max-3d-experience');
    if (stale3DOverlay) stale3DOverlay.remove();
    const stale3DStyle = document.getElementById('sho-max-3d-isolation-style');
    if (stale3DStyle) stale3DStyle.remove();
    const photoSwipe = document.getElementById('photoSwipePlugin');
    if (photoSwipe) {
      photoSwipe.removeAttribute('inert');
      photoSwipe.removeAttribute('aria-hidden');
    }

    body.classList.remove(
      'sho-map-only', 'sho-map-only-dragging', 'sho-drive-exit-dragging',
      'sho1re1-driving', 'sho1re1-walking',
      'sho-explore-expanded', 'sho-explore-focus',
      'sho-explore-dragging', 'sho-explore-map-locked'
    );

    stopExploreFocusSettle();
    setExploreExpanded(false);
    exploreProgress = 0;
    exploreStartProgress = 0;
    exploreFocusProgress = 0;
    exploreFocusStartProgress = 0;
    mapOnlyDragProgress = 0;
    mapOnlyDragActive = false;
    driveExitGesture = null;
    body.classList.remove(
      'sho-map-only', 'sho-map-only-dragging', 'sho-drive-exit-dragging',
      'sho1re1-driving', 'sho1re1-walking',
      'sho-explore-expanded', 'sho-explore-focus',
      'sho-explore-dragging', 'sho-explore-map-locked',
      'sho-max-3d-experience', 'sho-max-3d-landscape'
    );

    const carousel = document.getElementById('carousel');
    if (carousel) {
      carousel.hidden = false;
      carousel.removeAttribute('hidden');
      ['display', 'position', 'top', 'right', 'bottom', 'left', 'height',
        'transform', 'opacity', 'visibility', 'pointer-events', 'z-index']
        .forEach(property => carousel.style.removeProperty(property));
    }

    const filters = document.getElementById('filterContainer');
    if (filters) {
      filters.hidden = false;
      filters.removeAttribute('hidden');
      ['display', 'transform', 'opacity', 'visibility', 'pointer-events']
        .forEach(property => filters.style.removeProperty(property));
    }

    const normalControls = [
      EXITING_CONTROLS,
      '.sho1re1-ai-button', '.saved-posts-btn', '.map-style-btn', '.s1trigger',
      '.s1hint', '#savedFilterBtn', '#toggleBtn',
      '#sho1re1-explore-left-button', '#sho1re1-explore-right-button',
      '#sho-mp-launch', '#map .sho-map-recenter-control'
    ].join(',');
    document.querySelectorAll(normalControls).forEach(el => {
      ['transform', 'opacity', 'visibility', 'pointer-events']
        .forEach(property => el.style.removeProperty(property));
    });

    const mapRoot = document.getElementById('map');
    if (mapRoot) {
      mapRoot.setAttribute('aria-hidden', 'false');
      mapRoot.style.removeProperty('display');
      mapRoot.style.removeProperty('visibility');
      mapRoot.style.removeProperty('pointer-events');
    }
    const appWrapper = document.getElementById('appWrapper');
    if (appWrapper) {
      appWrapper.style.removeProperty('visibility');
      appWrapper.style.removeProperty('opacity');
      appWrapper.style.removeProperty('pointer-events');
    }

    exploreWhiteout.style.removeProperty('opacity');
    exploreWhiteout.style.removeProperty('pointer-events');
    exploreFocusLabel.style.transform = 'translate3d(0,-72px,0)';
    exploreFocusLabel.style.opacity = '0';

    restore.style.removeProperty('display');
    restore.style.removeProperty('transform');
    restore.style.removeProperty('opacity');
    restore.style.removeProperty('pointer-events');
    resetExploreExitMetrics();

    // Use the actual Leaflet map instance exposed by main-map-app.js.
    try {
      if (window.Sho1re1Map && window.Sho1re1Map.dragging &&
          typeof window.Sho1re1Map.dragging.enable === 'function') {
        window.Sho1re1Map.dragging.enable();
      }
      if (window.Sho1re1Map && typeof window.Sho1re1Map.invalidateSize === 'function') {
        requestAnimationFrame(() => window.Sho1re1Map.invalidateSize({ pan: false }));
      }
    } catch (_) {}
  }

  window.Sho1re1RestoreNormalMapUI = restoreNormalMapUI;

  function restoreCardsAndExitDrive() {
    const drive = window.Sho1re1Drive;
    const wasDriving = !!(drive && drive.isActive && drive.isActive());
    // A plane in flight deliberately refuses to exit until it lands. Never
    // restore the normal map UI while Drive/Plane is still active.
    if (wasDriving && drive.stop) {
      if (drive.stop() === false) return false;
      // Drive.stop() now owns the single full UI reset.
    } else {
      restoreNormalMapUI();
    }

    if (wasDriving) {
      // Let the restored controls settle before returning the live GPS marker.
      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          if (typeof window.Sho1re1LocateMe === 'function') window.Sho1re1LocateMe();
        }, 100);
      });
    }
    return true;
  }

  function onPointerUp(event) {
    if (!active || event.pointerId !== pointerId) return;
    if (driveExitGesture && driveExitGesture.source === 'pointer') {
      active = false;
      trackingRestore = false;
      pointerId = null;
      finishDriveExitGesture(event.clientX, event.clientY);
      return;
    }
    active = false;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    pointerId = null;

    startedInCarousel = false;

    const expanded = document.body.classList.contains('sho-explore-expanded');
    if (expanded) {
      document.body.classList.remove('sho-explore-dragging');
      const nextFocus = Math.max(0, Math.min(1,
        exploreFocusStartProgress - dy / exploreFocusTravel));
      if (dy > 0 && nextFocus <= 0.001 && dy > (exploreFocusStartProgress * exploreFocusTravel + 55)) {
        settleExploreFocus(0);
        setExploreExpanded(false);
      } else if (dy > 75 && exploreFocusStartProgress <= 0.001) {
        setExploreExpanded(false);
      } else {
        // A deliberate upward continuation completes the dock. A downward
        // reversal either returns to the normal carousel or completes the dock;
        // it never freezes halfway through the combined move-and-shrink.
        const deliberateDock = nextFocus >= 0.42 || (dy < -115 && exploreVelocity < -0.72);
        const settleTo = deliberateDock ? 1 : 0;
        settleExploreFocus(settleTo);
        // If the pull did not close Explore, return controls to their fully
        // hidden state rather than leaving them part-way through the fade.
        paintExitingControls(1);
        if (typeof window.Sho1re1SetExploreDockProgress === 'function') {
          window.Sho1re1SetExploreDockProgress(1);
        }
      }
      active = false;
      pointerId = null;
      return;
    }
    if (mapOnlyDragActive) {
      const travel = Math.max(1, window.innerHeight + 80);
      paintMapOnlyProgress(dy / travel);
      const enterMapOnly = (exploreVelocity > 0.55) || (exploreVelocity >= -0.12 && mapOnlyDragProgress > 0.24);
      finishMapOnlyDrag(enterMapOnly);
      return;
    }
    if (!trackingRestore && !document.body.classList.contains('sho-map-only') &&
        (expanded || exploreProgress > 0 || dy < 0)) {
      // Include the final pointer position even if Android skipped the last move
      // event. This makes a slow pull-down dismiss based on actual drag distance.
      const travel = Math.max(1, window.innerHeight - 245);
      const totalUp = Math.max(0, -dy);
      const stageOne = Math.min(1, totalUp / travel);
      const stageTwo = Math.max(0, (totalUp - travel) / exploreFocusTravel);
      paintExploreProgress(stageOne);
      if (stageTwo > 0) paintExploreFocus(stageTwo);
      const fastUp = exploreVelocity < -0.72;
      const fastDown = exploreVelocity > 0.72;
      // Use the last real move sample for flick velocity. Pointer-up often
      // arrives a few milliseconds later with no movement (or a tiny jitter),
      // which must not erase the velocity of a deliberate downward throw.
      // A deliberate downward travel also closes without requiring a full pull.
      const downwardTravel = dy / travel;
      const shouldExpand = (!fastDown && downwardTravel < 0.28 && exploreProgress > 0.72) ||
        (totalUp > Math.max(150, travel * 0.22) && fastUp);
      // A decisive upward flick is a complete Explore command: finish both
      // stages in this same gesture instead of stopping at the rail stage.
      // Slow, deliberate drags retain the progressive two-stage interaction.
      const dockThresholdReached = stageTwo >= 0.42 && totalUp >= travel + 105;
      const completeOnFlick = exploreVelocity < -1.15 && totalUp > Math.max(240, travel * 0.38);
      const focusTarget = (dockThresholdReached || completeOnFlick) ? 1 : 0;
      document.body.classList.remove('sho-explore-dragging');
      setExploreExpanded(shouldExpand);
      if (shouldExpand && focusTarget > 0) {
        exploreFocusCard = exploreFocusCard || getCenteredExploreCard();
        paintExploreFocus(focusTarget);
        settleExploreFocus(1);
      } else if (!shouldExpand) {
        settleExploreFocus(0);
      }
      return;
    }

    if (Math.abs(dy) < 75 || Math.abs(dy) < Math.abs(dx) * 1.35) {
      document.body.classList.remove('sho-explore-dragging');
      if (typeof window.Sho1re1SetExploreDockProgress === 'function') {
        window.Sho1re1SetExploreDockProgress(0);
      }
      return;
    }

    if (expanded) {
      if (dy > 0) setExploreExpanded(false);
      return;
    }

    if (!trackingRestore && dy < -75 && !document.body.classList.contains('sho-map-only')) {
      setExploreExpanded(true);
      return;
    }

    if (trackingRestore && dy < 0) {
      restoreCardsAndExitDrive();
    } else if (!trackingRestore && dy < -75) {
      const drive = window.Sho1re1Drive;
      if (drive && drive.isActive && drive.isActive()) {
        restoreCardsAndExitDrive();
      }
    } else if (!trackingRestore && dy > 0) {
      document.body.classList.add('sho-map-only');
    }
  }

  function cancelPointer() {
    if (driveExitGesture && driveExitGesture.source === 'pointer') {
      active = false;
      trackingRestore = false;
      pointerId = null;
      finishDriveExitGesture(driveExitGesture.x, driveExitGesture.y);
      return;
    }
    if (mapOnlyDragActive) {
      finishMapOnlyDrag(mapOnlyDragProgress > 0.24);
    }
    if (active && !trackingRestore && !document.body.classList.contains('sho-map-only')) {
      // If Android cancels the pointer mid-gesture, settle to the nearest stable
      // state based on the current progress, then clear every transient layer.
      document.body.classList.remove('sho-explore-dragging');
      setExploreExpanded(exploreProgress > 0.5);
    }
    active = false;
    trackingRestore = false;
    pointerId = null;
    exploreGestureAxis = null;
    exploreVelocity = 0;
    exploreStartProgress = exploreProgress;
  }

  document.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
  document.addEventListener('pointermove', onPointerMove, { passive: false, capture: true });
  document.addEventListener('pointerup', onPointerUp, { passive: true, capture: true });
  document.addEventListener('pointercancel', cancelPointer, { passive: true, capture: true });

  // Touch fallback for Android WebViews: animate the controls continuously
  // with the upward finger movement, then finish the same gesture as Pointer Events.
  let driveTouchStart = null;
  document.addEventListener('touchstart', event => {
    if (!event.touches || event.touches.length !== 1) { driveTouchStart = null; return; }
    const drive = window.Sho1re1Drive;
    if (!drive || !drive.isActive || !drive.isActive()) { driveTouchStart = null; return; }
    const target = event.target;
    if (!(target instanceof Element)) { driveTouchStart = null; return; }
    const onRestoreSurface = target === restore || restore.contains(target);
    if (!onRestoreSurface && target.closest('#sho1re1-drive-ui, #sho1re1-drive-button, #sho1re1-garage-panel, button, input, textarea, select, a')) {
      driveTouchStart = null; return;
    }
    if (!onRestoreSurface) { driveTouchStart = null; return; }
    const touch = event.touches[0];
    driveTouchStart = { x: touch.clientX, y: touch.clientY };
    if (!driveExitGesture) beginDriveExitGesture(touch.clientX, touch.clientY, 'touch', null);
  }, { passive: true, capture: true });
  document.addEventListener('touchmove', event => {
    if (!driveTouchStart || !event.touches || !event.touches.length) return;
    const touch = event.touches[0];
    if (updateDriveExitGesture(touch.clientX, touch.clientY) && event.cancelable) event.preventDefault();
  }, { passive: false, capture: true });
  document.addEventListener('touchend', event => {
    if (!driveTouchStart || !event.changedTouches || !event.changedTouches.length) return;
    const touch = event.changedTouches[0];
    driveTouchStart = null;
    if (driveExitGesture && driveExitGesture.source === 'touch') {
      finishDriveExitGesture(touch.clientX, touch.clientY);
    }
  }, { passive: true, capture: true });
  document.addEventListener('touchcancel', () => {
    driveTouchStart = null;
    if (driveExitGesture && driveExitGesture.source === 'touch') {
      finishDriveExitGesture(driveExitGesture.x, driveExitGesture.y);
    }
  }, { passive: true, capture: true });

  restore.addEventListener('click', event => {
    const drive = window.Sho1re1Drive;
    const wideDriveSurface = !!(drive && drive.isActive && drive.isActive() &&
      document.body.classList.contains('sho-map-only'));
    // In Drive mode the transparent 240px surface is for swipes only.
    // Keep a tap on the small visible bottom handle as the explicit fallback.
    if (wideDriveSurface && event.clientY < window.innerHeight - 52) return;
    restoreCardsAndExitDrive();
  });
})();