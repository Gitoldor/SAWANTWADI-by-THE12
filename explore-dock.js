/* Sho1re1 Explore dock
   The live Explore bar morphs into a floating icon dock as the cards rise.
   Progress is supplied by map-only-swipe.js so the motion follows the finger. */
(() => {
  "use strict";
  if (window.__shoExploreDockLoaded) return;
  window.__shoExploreDockLoaded = true;

  const root = document.getElementById("custom-explore-bar-root");
  if (!root) return;
  const wrapper = root.querySelector(".explore-wrapper");
  const bar = root.querySelector(".explore-bar-container");
  const inner = root.querySelector(".explore-bar-inner");
  const input = inner && inner.querySelector("input");
  const searchIcon = inner && inner.querySelector(".search-icon");
  const toggle = wrapper && wrapper.querySelector(".toggle-arrow-btn");
  if (!wrapper || !bar || !inner) return;

  const style = document.createElement("style");
  style.id = "sho-explore-dock-style";
  style.textContent = `
    #custom-explore-bar-root {
      transition:
        width .48s cubic-bezier(.22,.78,.24,1),
        translate .46s cubic-bezier(.22,.78,.24,1) !important;
      transform-origin: 50% 100%;
      box-sizing: border-box;
    }
    #custom-explore-bar-root .explore-wrapper,
    #custom-explore-bar-root .explore-bar-container {
      box-sizing: border-box;
      min-width: 0;
      transition: width .48s cubic-bezier(.22,.78,.24,1) !important;
    }
    #custom-explore-bar-root .explore-bar-inner {
      position: relative;
      box-sizing: border-box;
      transition:
        width .48s cubic-bezier(.22,.78,.24,1),
        border-radius .42s cubic-bezier(.22,.78,.24,1),
        background-color .38s ease,
        box-shadow .42s cubic-bezier(.22,.78,.24,1),
        backdrop-filter .38s ease,
        -webkit-backdrop-filter .38s ease !important;
    }
    #custom-explore-bar-root .search-icon,
    #custom-explore-bar-root .explore-bar-inner input,
    #custom-explore-bar-root .toggle-arrow-btn {
      transition: opacity .2s ease, transform .28s cubic-bezier(.22,.78,.24,1) !important;
    }
    /* The whole bar gets a soft jelly-like settle when it becomes or leaves
       the dock. The animation pauses during the finger-following part. */
    #custom-explore-bar-root.sho-explore-dock-active {
      animation: shoDockShellBubbleIn .72s cubic-bezier(.22,.78,.24,1) both;
    }
    #custom-explore-bar-root.sho-explore-dock-exit {
      animation: shoDockShellBubbleOut .66s cubic-bezier(.22,.78,.24,1) both;
    }
    @keyframes shoDockShellBubbleIn {
      0%   { scale: 1 1; }
      34%  { scale: 1.026 .955; }
      58%  { scale: .989 1.032; }
      78%  { scale: 1.009 .991; }
      100% { scale: 1 1; }
    }
    @keyframes shoDockShellBubbleOut {
      0%   { scale: 1 1; }
      22%  { scale: 1.009 .991; }
      42%  { scale: .989 1.032; }
      66%  { scale: 1.026 .955; }
      100% { scale: 1 1; }
    }
    /* A second, working search pill emerges from the dock as it forms. */
    #custom-explore-bar-root .sho-explore-dock-search {
      position: absolute;
      left: 50%;
      bottom: calc(100% + 10px);
      z-index: 8;
      height: 55px;
      box-sizing: border-box;
      transform: translate3d(-50%, 65px, 0) scale(.88);
      transform-origin: 50% 100%;
      opacity: 0;
      pointer-events: none;
      transition:
        opacity .24s ease,
        transform .58s cubic-bezier(.34,1.56,.64,1) !important;
    }
    body.sho-explore-dragging #custom-explore-bar-root .sho-explore-dock-search {
      transition: none !important;
    }
    #custom-explore-bar-root.sho-dock-search-focus .sho-explore-dock-search {
      z-index: 2147483647;
      opacity: 1 !important;
      pointer-events: auto !important;
      box-shadow: 0 8px 28px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.045);
    }
    #custom-explore-bar-root .sho-explore-search-close {
      display: none;
      flex: 0 0 28px;
      width: 28px;
      height: 28px;
      padding: 0;
      margin-left: 2px;
      align-items: center;
      justify-content: center;
      border: 0;
      border-radius: 50%;
      background: #f1f1f1;
      color: #555;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }
    #custom-explore-bar-root .sho-explore-search-close svg {
      width: 15px;
      height: 15px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
    }
    #custom-explore-bar-root.sho-dock-search-focus .sho-explore-search-close {
      display: flex;
    }
    #custom-explore-bar-root.sho-dock-search-focus .sho-explore-dock-search input {
      flex: 1 1 auto;
      width: 0;
      min-width: 0;
      padding-right: 0;
    }

    /* Remove the shared pill only while the five-button dock is expanded.
       At rest, preserve the original Explore bar's pill styling. */
    #custom-explore-bar-root.sho-explore-dock-active .explore-wrapper,
    #custom-explore-bar-root.sho-explore-dock-active .explore-bar-container,
    #custom-explore-bar-root.sho-explore-dock-active .explore-bar-inner {
      background: transparent !important;
      background-color: transparent !important;
      box-shadow: none !important;
      border-color: transparent !important;
      -webkit-backdrop-filter: none !important;
      backdrop-filter: none !important;
    }
    #custom-explore-bar-root.sho-explore-dock-active .explore-wrapper::before,
    #custom-explore-bar-root.sho-explore-dock-active .explore-wrapper::after,
    #custom-explore-bar-root.sho-explore-dock-active .explore-bar-container::before,
    #custom-explore-bar-root.sho-explore-dock-active .explore-bar-container::after,
    #custom-explore-bar-root.sho-explore-dock-active .explore-bar-inner::before,
    #custom-explore-bar-root.sho-explore-dock-active .explore-bar-inner::after {
      content: none !important;
      display: none !important;
      background: transparent !important;
      box-shadow: none !important;
    }
    #custom-explore-bar-root .sho-explore-dock-nav {
      position: absolute;
      inset: 3px 8px 5px;
      z-index: 2147483000;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      opacity: 1;
      transform: none;
      pointer-events: none;
      transition: none !important;
    }
    #custom-explore-bar-root .sho-explore-dock-link {
      flex: 0 1 54px;
      width: 54px;
      min-width: 0;
      height: 54px;
      padding: 0;
      border: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 18px;
      color: #171717;
      background: rgba(255,255,255,.97);
      box-shadow: 0 8px 22px rgba(0,0,0,.16), 0 2px 6px rgba(0,0,0,.07);
      text-decoration: none;
      -webkit-tap-highlight-color: transparent;
      opacity: 0;
      transform: translate3d(0,14px,0) scale(.58);
      transition: none !important;
      transform-origin: center;
    }
    #custom-explore-bar-root.sho-explore-dock-active .sho-explore-dock-link {
      will-change: transform, opacity;
    }
    #custom-explore-bar-root .sho-explore-dock-link:nth-child(2) { animation-delay: .035s; }
    #custom-explore-bar-root .sho-explore-dock-link:nth-child(3) { animation-delay: .07s; }
    #custom-explore-bar-root .sho-explore-dock-link:nth-child(4) { animation-delay: .105s; }
    #custom-explore-bar-root .sho-explore-dock-link:nth-child(5) { animation-delay: .14s; }
    #custom-explore-bar-root .sho-explore-dock-link:active {
      background: #f0f0f0;
      border-radius: 20px;
      transform: scale(.88) translateY(2px);
      box-shadow: 0 3px 9px rgba(0,0,0,.12);
    }
    #custom-explore-bar-root .sho-explore-dock-link svg {
      transition: transform .4s cubic-bezier(.22,1.5,.36,1);
    }
    #custom-explore-bar-root .sho-explore-dock-link:active svg {
      transform: scale(.82) rotate(-7deg);
    }
    @keyframes shoDockBubbleIn {
      0% { opacity: 0; transform: translateY(10px) scale(.68); }
      68% { opacity: 1; transform: translateY(-2px) scale(1.12); }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }
    #custom-explore-bar-root .sho-explore-dock-link svg {
      display: block;
      width: 22px;
      height: 22px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    #custom-explore-bar-root.sho-explore-dock-active .explore-dropdown {
      opacity: 0 !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }
    body.sho-explore-dragging #custom-explore-bar-root {
      animation-play-state: paused !important;
    }
    body.sho-explore-dragging #custom-explore-bar-root,
    body.sho-explore-dragging #custom-explore-bar-root .explore-wrapper,
    body.sho-explore-dragging #custom-explore-bar-root .explore-bar-container,
    body.sho-explore-dragging #custom-explore-bar-root .explore-bar-inner,
    body.sho-explore-dragging #custom-explore-bar-root .sho-explore-dock-nav,
    body.sho-explore-dragging #custom-explore-bar-root .sho-explore-dock-link {
      transition: none !important;
      animation-play-state: paused !important;
    }
    body.sho-explore-dragging #custom-explore-bar-root.sho-explore-dock-exit {
      animation-play-state: paused !important;
    }
    body.sho-explore-dragging #custom-explore-bar-root .search-icon,
    body.sho-explore-dragging #custom-explore-bar-root input,
    body.sho-explore-dragging #custom-explore-bar-root .toggle-arrow-btn {
      transition: none !important;
    }
    @media (prefers-reduced-motion: reduce) {
      #custom-explore-bar-root,
      #custom-explore-bar-root *,
      #custom-explore-bar-root .explore-bar-inner {
        transition-duration: .01ms !important;
      }
      #custom-explore-bar-root .sho-explore-dock-link,
      #custom-explore-bar-root.sho-explore-dock-active,
      #custom-explore-bar-root.sho-explore-dock-exit {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);

  // The search twin lives directly under body so the dock's transformed
  // root cannot trap it or draw a panel behind it while it floats upward.
  const floatingSearchStyle = document.createElement("style");
  floatingSearchStyle.id = "sho-explore-floating-search-style";
  floatingSearchStyle.textContent = `
    /* Keep the search as a visible floating pill above the Bento feed.
       The page backdrop stays absent; only this search control has a shell. */
    body > .sho-explore-dock-search {
      position: fixed !important;
      left: 50%;
      top: 0;
      z-index: 2147483647 !important;
      display: flex;
      align-items: center;
      gap: 12px;
      height: 55px;
      box-sizing: border-box;
      padding: 0 12px 0 20px;
      overflow: hidden;
      border: 0 !important;
      border-radius: 999px !important;
      background: #fff !important;
      background-color: #fff !important;
      -webkit-backdrop-filter: none !important;
      backdrop-filter: none !important;
      color: #171717;
      box-shadow: 0 7px 24px rgba(0,0,0,.13), 0 2px 7px rgba(0,0,0,.055) !important;
      transform: translate3d(-50%,65px,0) scale(.88);
      transform-origin: 50% 50%;
      opacity: 0;
      pointer-events: none;
      transition:
        left .44s cubic-bezier(.22,.78,.24,1),
        top .44s cubic-bezier(.22,.78,.24,1),
        width .44s cubic-bezier(.22,.78,.24,1),
        opacity .24s ease,
        transform .44s cubic-bezier(.22,.78,.24,1) !important;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      isolation: isolate;
    }
    body > .sho-explore-dock-search::before,
    body > .sho-explore-dock-search::after {
      content: none !important;
      display: none !important;
    }
    body > .sho-explore-dock-search .sho-dock-search-icon {
      display: block;
      width: 20px;
      height: 20px;
      flex: 0 0 20px;
      color: #222;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      pointer-events: none;
    }
    body > .sho-explore-dock-search input,
    body > .sho-explore-dock-search input:focus,
    body > .sho-explore-dock-search input:active {
      flex: 1 1 auto;
      width: 0;
      min-width: 0;
      height: 100%;
      margin: 0;
      padding: 0;
      border: 0 !important;
      outline: 0 !important;
      box-shadow: none !important;
      background: transparent !important;
      color: #171717;
      text-shadow: none;
      font: 500 15px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      appearance: none;
      -webkit-appearance: none;
    }
    body > .sho-explore-dock-search input::placeholder {
      color: rgba(35,35,35,.68);
      opacity: 1;
    }
    body > .sho-explore-dock-search .sho-explore-search-close {
      display: none;
      flex: 0 0 28px;
      width: 28px;
      height: 28px;
      padding: 0;
      margin-left: 2px;
      align-items: center;
      justify-content: center;
      border: 0 !important;
      border-radius: 50%;
      background: #f1f1f1 !important;
      box-shadow: none !important;
      color: #555;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }
    body > .sho-explore-dock-search .sho-explore-search-close svg {
      width: 15px;
      height: 15px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
    }
    body.sho-dock-search-focus .sho-explore-dock-search {
      opacity: 1 !important;
      pointer-events: auto !important;
      z-index: 2147483647 !important;
      background: #fff !important;
      border-radius: 999px !important;
      box-shadow: 0 7px 24px rgba(0,0,0,.13), 0 2px 7px rgba(0,0,0,.055) !important;
    }
    body.sho-dock-search-focus .sho-explore-dock-search .sho-explore-search-close {
      display: flex;
    }
    body.sho-dock-search-focus .sho-explore-dock-search input {
      padding-right: 0;
    }
    body.sho-explore-dragging .sho-explore-dock-search {
      transition: none !important;
    }
    @media (prefers-reduced-motion: reduce) {
      .sho-explore-dock-search {
        transition-duration: .01ms !important;
      }
    }
  `;
  document.head.appendChild(floatingSearchStyle);

  const dock = document.createElement("nav");
  dock.className = "sho-explore-dock-nav";
  dock.setAttribute("aria-label", "Main navigation dock");
  const sourceSelectors = [".tile-map", ".tile-explore", ".tile-studio", ".tile-media", ".tile-inbox"];
  const sourceTiles = sourceSelectors.map(selector => root.querySelector(selector)).filter(Boolean);
  sourceTiles.forEach((source, index) => {
    const link = document.createElement("button");
    link.type = "button";
    link.className = "sho-explore-dock-link";
    link.setAttribute("aria-label",
      (source.querySelector(".tile-title")?.textContent || source.textContent || "Open").trim());
    link.title = link.getAttribute("aria-label");
    const svg = source.querySelector(".tile-icon svg");
    if (svg) link.appendChild(svg.cloneNode(true));
    link.addEventListener("click", event => {
      event.preventDefault();
      if (source && typeof source.click === "function") source.click();
    });
    const syncVisibility = () => {
      link.hidden = source.style.display === "none" || source.getAttribute("aria-hidden") === "true";
    };
    syncVisibility();
    const observer = new MutationObserver(syncVisibility);
    observer.observe(source, {attributes:true,attributeFilter:["style","aria-hidden"]});
    link.style.setProperty("--sho-dock-index", String(index));
    dock.appendChild(link);
  });
  inner.appendChild(dock);

  // A twin of the original Explore bar rises out of the dock. In focus mode
  // it controls the From Sawantwadi Bento feed, not the map's card carousel.
  const floatingSearch = inner.cloneNode(true);
  // Keep the floating search out of the original Explore bar's selector and
  // event namespace. It is a Bento-feed search, not a card-rail search.
  floatingSearch.classList.remove("explore-bar-inner");
  floatingSearch.classList.add("sho-explore-dock-search");
  floatingSearch.dataset.searchScope = "bento-posts";
  floatingSearch.setAttribute("role", "search");
  floatingSearch.setAttribute("aria-label", "Search From Sawantwadi");
  const floatingDock = floatingSearch.querySelector(".sho-explore-dock-nav");
  if (floatingDock) floatingDock.remove();
  const floatingIcon = floatingSearch.querySelector(".search-icon");
  if (floatingIcon) {
    floatingIcon.classList.remove("search-icon");
    floatingIcon.classList.add("sho-dock-search-icon");
  }
  const floatingInput = floatingSearch.querySelector("input");
  if (floatingInput) {
    floatingInput.value = "";
    floatingInput.setAttribute("aria-label", "Search From Sawantwadi posts");
    floatingInput.dataset.searchScope = "bento-posts";
    floatingInput.removeAttribute("id");
    floatingInput.removeAttribute("name");
    floatingInput.removeAttribute("form");
    floatingInput.autocomplete = "off";
  }
  const closeSearch = document.createElement("button");
  closeSearch.type = "button";
  closeSearch.className = "sho-explore-search-close";
  closeSearch.setAttribute("aria-label", "Close search");
  closeSearch.title = "Close search";
  closeSearch.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  floatingSearch.appendChild(closeSearch);
  floatingSearch.setAttribute("aria-hidden", "true");
  document.body.appendChild(floatingSearch);

  let current = 0;
  root.addEventListener("animationend", event => {
    if (event.target === root && event.animationName === "shoDockShellBubbleOut") {
      root.classList.remove("sho-explore-dock-exit");
    }
  });
  function apply(progress) {
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    const wasOpen = current > 0.015;

    // Capture the real source pill before resizing the dock. The portal search
    // uses these screen coordinates, so its movement starts at the exact
    // visual origin rather than an offset inside a transformed parent.
    const sourceRect = inner.getBoundingClientRect();
    current = p;
    const maxWidth = Math.max(186, window.innerWidth - 24);
    const baseWidth = document.body.classList.contains("explore-search-active")
      ? maxWidth : 210;
    const width = baseWidth + (maxWidth - baseWidth) * p;

    if (p <= 0.001) {
      root.style.removeProperty("left");
      root.style.removeProperty("right");
      root.style.removeProperty("margin-left");
      root.style.removeProperty("transform");
      [root, wrapper, bar, inner].forEach(el => {
        el.style.removeProperty("width");
        el.style.removeProperty("height");
        el.style.removeProperty("background");
        el.style.removeProperty("background-color");
        el.style.removeProperty("box-shadow");
        el.style.removeProperty("border");
      });
      inner.style.removeProperty("max-width");
      inner.style.removeProperty("border-radius");
      inner.style.removeProperty("background");
      inner.style.removeProperty("background-color");
      inner.style.removeProperty("background-color");
      inner.style.removeProperty("backdrop-filter");
      inner.style.removeProperty("-webkit-backdrop-filter");
      inner.style.removeProperty("box-shadow");
    } else {
      // Keep the dock anchored to the viewport centre while its width changes.
      // Do not inherit horizontal offsets from the moving carousel/map layers.
      root.style.left = "50%";
      root.style.right = "auto";
      root.style.marginLeft = "0";
      root.style.transform = "translate3d(-50%,0,0)";
      const widthValue = width.toFixed(2) + "px";
      const dockHeight = (55 + 7*p).toFixed(2) + "px";
      [root, wrapper, bar, inner].forEach(el => {
        el.style.height = dockHeight;
        el.style.background = "transparent";
        el.style.backgroundColor = "transparent";
        el.style.boxShadow = "none";
        el.style.border = "0";
      });
      root.style.width = widthValue;
      wrapper.style.width = widthValue;
      bar.style.width = widthValue;
      inner.style.width = widthValue;
      inner.style.maxWidth = "calc(100vw - 24px)";
      inner.style.borderRadius = "0px";
      // Remove the shared bar/container plate as it breaks into individual
      // floating controls; keep the geometry only as an invisible anchor.
      inner.style.backgroundColor = "transparent";
      inner.style.backdropFilter = "none";
      inner.style.webkitBackdropFilter = "none";
      inner.style.boxShadow = "none";

      // Hide the original Explore pill only while the five standalone
      // squaricles are expanded. It returns when the carousel closes.
      [root, wrapper, bar, inner].forEach(el => {
        el.style.setProperty("background", "transparent", "important");
        el.style.setProperty("background-color", "transparent", "important");
        el.style.setProperty("box-shadow", "none", "important");
        el.style.setProperty("border", "0", "important");
        el.style.setProperty("backdrop-filter", "none", "important");
        el.style.setProperty("-webkit-backdrop-filter", "none", "important");
      });
    }
    root.style.translate = "0 " + (-5*p).toFixed(2) + "px";

    const searchFocus = root.classList.contains("sho-dock-search-focus");
    const viewportTop = window.visualViewport
      ? window.visualViewport.offsetTop : 0;

    if (searchFocus) {
      floatingSearch.style.position = "fixed";
      floatingSearch.style.left = "12px";
      floatingSearch.style.top = Math.max(12, viewportTop + 12).toFixed(2) + "px";
      floatingSearch.style.bottom = "auto";
      floatingSearch.style.width = maxWidth.toFixed(2) + "px";
      floatingSearch.style.height = "55px";
      floatingSearch.style.maxWidth = "calc(100vw - 24px)";
      floatingSearch.style.transform = "translate3d(0,0,0) scale(1)";
      floatingSearch.style.opacity = "1";
      floatingSearch.style.pointerEvents = "auto";
      floatingSearch.style.zIndex = "2147483647";
      floatingSearch.setAttribute("aria-hidden", "false");
      if (floatingInput) floatingInput.tabIndex = 0;
    } else {
      const reveal = Math.max(0, Math.min(1, (p - .24) / .76));
      const dockRect = root.getBoundingClientRect();
      const targetWidth = baseWidth;
      const targetLeft = dockRect.left + (dockRect.width - targetWidth) / 2;
      const targetTop = dockRect.top - 65;
      const searchWidth = sourceRect.width + (targetWidth - sourceRect.width) * reveal;
      const searchTop = sourceRect.top + (targetTop - sourceRect.top) * reveal;

      floatingSearch.style.position = "fixed";
      // Grow around the viewport centre instead of interpolating a drifting
      // left edge from a moving carousel coordinate.
      floatingSearch.style.left = "50%";
      floatingSearch.style.top = searchTop.toFixed(2) + "px";
      floatingSearch.style.bottom = "auto";
      floatingSearch.style.width = Math.max(1, searchWidth).toFixed(2) + "px";
      floatingSearch.style.height = "55px";
      floatingSearch.style.maxWidth = "calc(100vw - 24px)";
      floatingSearch.style.transform =
        "translate3d(-50%,0,0) scale(" + (.88 + .12*reveal).toFixed(3) + ")";
      floatingSearch.style.opacity = String(reveal);
      floatingSearch.style.pointerEvents =
        reveal > .98 && !document.body.classList.contains("sho-explore-dragging")
          ? "auto" : "none";
      floatingSearch.style.zIndex = "2147483647";
      floatingSearch.setAttribute("aria-hidden", reveal > .98 ? "false" : "true");
      if (floatingInput) floatingInput.tabIndex = reveal > .98 ? 0 : -1;
    }

    const contentOpacity = Math.max(0, 1 - p * 1.35);
    if (p <= 0.001) {
      [searchIcon, input, toggle].filter(Boolean).forEach(el => {
        el.style.removeProperty("opacity");
        el.style.removeProperty("pointer-events");
        el.style.removeProperty("transform");
      });
    } else {
      if (searchIcon) {
        searchIcon.style.opacity = String(contentOpacity);
        searchIcon.style.transform = "scale(" + (1 - .12*p) + ")";
        searchIcon.style.pointerEvents = p > .75 ? "none" : "";
      }
      if (input) {
        input.style.opacity = String(contentOpacity);
        input.style.pointerEvents = p > .75 ? "none" : "";
        input.style.transform = "translateX(" + (-5*p).toFixed(1) + "px)";
      }
      if (toggle) {
        toggle.style.opacity = String(contentOpacity);
        toggle.style.pointerEvents = p > .75 ? "none" : "";
        toggle.style.transform =
          "translateX(" + (-12*p).toFixed(1) + "px) scale(" + (1 - .15*p) + ")";
      }
    }

    // The bar visually splits into five separate buttons. Each button
    // follows the finger's progress with a staggered, spring-like pop.
    dock.style.opacity = "1";
    dock.style.transform = "none";
    const dockButtons = Array.from(dock.children);
    dockButtons.forEach((button, index) => {
      const stagger = index * .055;
      const reveal = Math.max(0, Math.min(1, (p - stagger) / Math.max(.18, 1 - stagger)));
      const scale = .58 + .42 * reveal + .13 * Math.sin(Math.PI * reveal) * reveal;
      const lift = 14 * (1 - reveal) - 3 * Math.sin(Math.PI * reveal) * reveal;
      button.style.opacity = String(reveal);
      button.style.transform = "translate3d(0," + lift.toFixed(2) + "px,0) scale(" + scale.toFixed(3) + ")";
      button.style.pointerEvents = reveal > .96 && !document.body.classList.contains("sho-explore-dragging") ? "auto" : "none";
    });
    // The nav is only a layout layer, never a full-width hit target.
    // Individual buttons receive pointer events only when visibly revealed.
    dock.style.pointerEvents = "none";

    if (p > .015) {
      root.classList.remove("sho-explore-dock-exit");
      root.classList.add("sho-explore-dock-active");
    } else {
      root.classList.remove("sho-explore-dock-active");
      if (wasOpen) root.classList.add("sho-explore-dock-exit");
    }
  }
  function sendBentoSearch(query) {
    const frame = document.getElementById("sho-explore-bento-embed");
    if (!frame || !frame.contentWindow) return;
    try {
      frame.contentWindow.postMessage({
        type: "sho-bento-search-query",
        query: String(query || "")
      }, location.origin);
    } catch (_) {}
  }

  function openDockSearchFocus() {
    if (root.classList.contains("sho-dock-search-focus")) {
      if (floatingInput) floatingInput.focus({ preventScroll: true });
      return;
    }
    if (current < .94 || !floatingInput) return;

    // Freeze the pill at its exact viewport rectangle, then animate those
    // same screen coordinates to the top. This is a real FLIP-style lift:
    // no parent-relative offsets, no jump when the search focus layer opens.
    const startRect = floatingSearch.getBoundingClientRect();
    floatingSearch.style.position = "fixed";
    floatingSearch.style.left = startRect.left.toFixed(2) + "px";
    floatingSearch.style.top = startRect.top.toFixed(2) + "px";
    floatingSearch.style.bottom = "auto";
    floatingSearch.style.width = startRect.width.toFixed(2) + "px";
    floatingSearch.style.height = startRect.height.toFixed(2) + "px";
    floatingSearch.style.maxWidth = "calc(100vw - 24px)";
    floatingSearch.style.transform = "translate3d(0,0,0) scale(1)";
    floatingSearch.style.transformOrigin = "50% 50%";
    floatingSearch.style.transition = "none";
    floatingSearch.style.opacity = "1";
    floatingSearch.style.pointerEvents = "auto";
    floatingSearch.style.zIndex = "2147483647";
    void floatingSearch.offsetHeight;

    const opened = typeof window.Sho1re1EnterDockSearchFocus === "function"
      ? window.Sho1re1EnterDockSearchFocus()
      : false;
    if (!opened) {
      floatingSearch.style.removeProperty("transition");
      apply(current);
      return;
    }

    root.classList.add("sho-dock-search-focus");
    requestAnimationFrame(() => {
      const safeTop = window.visualViewport
        ? window.visualViewport.offsetTop + 12 : 12;
      floatingSearch.style.transition =
        "left .72s cubic-bezier(.34,1.56,.64,1), top .72s cubic-bezier(.34,1.56,.64,1), " +
        "width .58s cubic-bezier(.22,.78,.24,1), box-shadow .35s ease";
      floatingSearch.style.left = "12px";
      floatingSearch.style.top = Math.max(12, safeTop).toFixed(2) + "px";
      floatingSearch.style.width = Math.max(186, window.innerWidth - 24).toFixed(2) + "px";
      // A quick lift, tiny overshoot, and soft settle make the pill feel
      // spring-loaded while its position and width move to the top.
      if (floatingSearch._shoLiftAnimation) floatingSearch._shoLiftAnimation.cancel();
      floatingSearch._shoLiftAnimation = floatingSearch.animate([
        { transform: "translate3d(0,0,0) scale(1)", offset: 0 },
        { transform: "translate3d(0,-11px,0) scale(1.035)", offset: .62 },
        { transform: "translate3d(0,2px,0) scale(.992)", offset: .84 },
        { transform: "translate3d(0,0,0) scale(1)", offset: 1 }
      ], { duration: 760, easing: "cubic-bezier(.22,.78,.24,1)" });
      floatingSearch._shoLiftAnimation.onfinish = () => {
        floatingSearch._shoLiftAnimation = null;
        floatingSearch.style.transform = "translate3d(0,0,0) scale(1)";
      };
      sendBentoSearch(floatingInput.value);
    });
    window.setTimeout(() => {
      if (root.classList.contains("sho-dock-search-focus")) {
        floatingInput.focus({ preventScroll: true });
      }
    }, 660);
  }
  function syncSearchFocusState(active) {
    root.classList.toggle("sho-dock-search-focus", !!active);
    if (active) {
      floatingSearch.style.position = "fixed";
      floatingSearch.style.zIndex = "2147483647";
      floatingSearch.style.opacity = "1";
      floatingSearch.style.pointerEvents = "auto";
      floatingSearch.setAttribute("aria-hidden", "false");
      if (floatingInput) floatingInput.tabIndex = 0;
      return;
    }
    if (floatingInput) floatingInput.blur();
    if (floatingSearch._shoLiftAnimation) {
      floatingSearch._shoLiftAnimation.cancel();
      floatingSearch._shoLiftAnimation = null;
    }
    floatingSearch.style.removeProperty("transition");
    if (current > .001) apply(current);
    else apply(0);
  }
  if (floatingInput) {
    // Stop bubbling/delegated listeners from treating this as the original
    // Explore input. The only search destination below is the Bento iframe.
    ["input", "beforeinput", "change", "keydown", "keyup", "keypress", "click", "focus"].forEach(type => {
      floatingInput.addEventListener(type, event => event.stopPropagation());
    });
    floatingInput.addEventListener("input", () => {
      const query = floatingInput.value;
      sendBentoSearch(query);

      // Keep the original Explore search fully functional as well: mirror
      // the floating field into the real Explore input so its existing map
      // filtering, search layout, clear/reset and loaded-post logic all run.
      if (input && input.value !== query) {
        input.value = query;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }

      // Enter focus mode only after the user actually types something.
      // Removing the last character reverses the feed and returns the bar
      // to its dock position automatically.
      if (query.trim().length > 0) {
        if (!root.classList.contains("sho-dock-search-focus")) {
          openDockSearchFocus();
        }
      } else if (root.classList.contains("sho-dock-search-focus")) {
        if (typeof window.Sho1re1ExitDockSearchFocus === "function") {
          window.Sho1re1ExitDockSearchFocus();
        }
      }
    });
    floatingInput.addEventListener("keydown", event => {
      event.stopPropagation();
      if (event.key === "Escape") {
        event.preventDefault();
        floatingInput.value = "";
        floatingInput.dispatchEvent(new Event("input"));
      } else if (event.key === "Enter") {
        event.preventDefault();
        floatingInput.blur();
      }
    });
  }
  closeSearch.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    if (floatingInput) {
      floatingInput.value = "";
      floatingInput.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (typeof window.Sho1re1ExitDockSearchFocus === "function") {
      window.Sho1re1ExitDockSearchFocus();
    }
  });
  window.addEventListener("sho1re1-search-focus-change", event => {
    syncSearchFocusState(!!(event.detail && event.detail.active));
  });
  window.addEventListener("resize", () => {
    if (!root.classList.contains("sho-dock-search-focus")) {
      apply(current);
      return;
    }
    floatingSearch.style.position = "fixed";
    floatingSearch.style.left = "12px";
    const safeTop = window.visualViewport
      ? window.visualViewport.offsetTop + 12 : 12;
    floatingSearch.style.top = Math.max(12, safeTop).toFixed(2) + "px";
    floatingSearch.style.width = Math.max(186, window.innerWidth - 24).toFixed(2) + "px";
  }, { passive: true });

  window.Sho1re1SetExploreDockProgress = apply;
  window.addEventListener("resize", () => apply(current), {passive:true});
  apply(0);
})();