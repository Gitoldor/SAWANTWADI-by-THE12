(function () {
  "use strict";

  // THE12 page palettes: each route owns one hue family, with all UI accents
  // derived from that hue. Existing layout, content and interaction logic stay untouched.
  const palettes = {
    "index.html": ["emerald", "#087f5b", "#e7f5ef", "#ccebdd", "#075c43", "#f4fbf7"],
    "explore.html": ["teal", "#087f8c", "#e5f5f6", "#c8e9eb", "#075d65", "#f3fbfb"],
    "menu.html": ["blue", "#2864c8", "#eaf1ff", "#d5e2ff", "#194a9b", "#f5f8ff"],
    "news.html": ["coral", "#d6534d", "#fff0ed", "#f8d7d2", "#a73531", "#fff8f6"],
    "media.html": ["red", "#e04444", "#fff0f0", "#f8d5d5", "#a92d2d", "#fff8f8"],
    "media-shorts.html": ["orange", "#d96a18", "#fff1e5", "#f7dcc5", "#98450c", "#fff9f3"],
    "media-playlists.html": ["amber", "#a96b08", "#fff6df", "#f0e1b9", "#76500b", "#fffcf3"],
    "media-history.html": ["gold", "#9b7912", "#faf5df", "#eee4b6", "#6f570c", "#fdfbf2"],
    "media-short-player.html": ["tangerine", "#d65a20", "#fff0e8", "#f6d6c7", "#9c3d13", "#fff8f4"],
    "studio.html": ["violet", "#7652bd", "#f2edff", "#ded4f6", "#563894", "#faf8ff"],
    "account.html": ["purple", "#8050a8", "#f4edfa", "#e2d3ef", "#5d367f", "#fbf8fd"],
    "saved.html": ["indigo", "#4e58b8", "#eff0ff", "#d9dcf7", "#363f91", "#f8f8ff"],
    "pro.html": ["royal", "#3268d5", "#edf3ff", "#d4e2ff", "#204a9e", "#f7f9ff"],
    "pro-share.html": ["cyan", "#087e9b", "#e6f7fb", "#ccebf2", "#07596e", "#f4fcfe"],
    "welcome.html": ["rose", "#c34f7b", "#fff0f5", "#f3d5e1", "#8f3156", "#fff8fa"],
    "bento-layout.html": ["pink", "#bd4e91", "#fff0f8", "#f2d5e7", "#8b3269", "#fff8fc"],
    "flight-lab.html": ["sky", "#267bbd", "#eaf5ff", "#d1e8fa", "#195787", "#f6fbff"],
    "flight-simulator.html": ["navy", "#385b91", "#edf2fa", "#d6e0f0", "#263f68", "#f8faff"],
    "3d-world.html": ["lime", "#658b24", "#f2f8e7", "#dcebc2", "#496719", "#fafdf5"],
    "max-3d-mode.html": ["slate", "#526a83", "#edf2f7", "#d8e1ea", "#354a60", "#f8fafc"],
    "multiplayer-game.html": ["electric", "#5b55c8", "#f0efff", "#dcd9fa", "#3e3992", "#faf9ff"],
    "nofeature.html": ["stone", "#77736b", "#f2f0eb", "#e2dfd7", "#514d46", "#faf9f6"],
    "y.html": ["mint", "#299b83", "#e9f8f3", "#cdeee3", "#176c59", "#f6fcf9"]
  };

  const file = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  const palette = palettes[file] || palettes["index.html"];
  const [name, accent, tint, soft, deep, wash] = palette;
  const root = document.documentElement;
  root.dataset.shoPalette = name;
  root.style.setProperty("--sho-accent", accent);
  root.style.setProperty("--sho-tint", tint);
  root.style.setProperty("--sho-soft", soft);
  root.style.setProperty("--sho-deep", deep);
  root.style.setProperty("--sho-wash", wash);

  const css = `
    :root {
      --sho-accent: ${accent};
      --sho-tint: ${tint};
      --sho-soft: ${soft};
      --sho-deep: ${deep};
      --sho-wash: ${wash};
      --sho-accent-rgb: ${accent};
    }

    /* Menu page: make its blue identity visible across the full canvas. */
    ${file === "menu.html" ? `
      html, body { background: #f5faf6 !important; }
      body { background-image: linear-gradient(180deg, #f5faf6 0%, #f7fbf8 48%, #fbfdfb 100%) !important; }
      .community-header { background: linear-gradient(180deg, rgba(40,100,200,.10), transparent) !important; }
      .list-item { background-color: rgba(40,100,200,.045); border: 1px solid rgba(40,100,200,.09); }
      .list-item:active { background-color: #d5e2ff !important; }
      .feed-icon { background: #d5e2ff; }
      .feed-icon svg { stroke: #194a9b; }
    ` : ""}
    /* Give every page a clearly visible identity while retaining its layout. */
    /* Main controls now visibly use this page's colour family. */
    :is(button, .btn, .button, .primary-btn, .action-button):not(.search-toggle-btn):not([class*="media"]):not([class*="player"]) {
      background-color: color-mix(in srgb, ${accent} 13%, #ffffff);
      color: ${deep};
      border: 1px solid color-mix(in srgb, ${accent} 34%, #ffffff);
    }
    :is(button, .btn, .button, .primary-btn, .action-button):not(.search-toggle-btn):not([class*="media"]):not([class*="player"]):active {
      background-color: color-mix(in srgb, ${accent} 24%, #ffffff);
    }
    :is(.card, .menu-card, .feature-card, .plan-card, .tool-card, .option-card) {
      border-color: color-mix(in srgb, ${accent} 20%, transparent);
    }
    :is(.card, .menu-card, .feature-card, .plan-card, .tool-card, .option-card) :is(.icon, .icon-wrap, .icon-wrapper) {
      color: ${accent};
      background-color: ${tint};
    }
    :is(button, [role="button"], .btn, .button, .action-button, .icon-button) {
      accent-color: ${accent};
      -webkit-tap-highlight-color: ${tint};
    }
    :is(button, [role="button"], .btn, .button):not(.map-style-btn):not(.saved-posts-btn):not(.search-toggle-btn):not([class*="media"]):not([class*="player"]) {
      border-color: color-mix(in srgb, ${accent} 30%, transparent);
    }
    :is(.active, .selected, [aria-current="page"], [aria-selected="true"]) {
      --sho-state-accent: ${accent};
    }
    :is(.active, .selected, [aria-current="page"], [aria-selected="true"]):is(a,button,[role="button"],.nav-chip,.filter-chip,.tab,.category) {
      background-color: ${accent} !important;
      border-color: ${accent} !important;
      color: #fff !important;
    }
    :is(.nav-chip, .filter-chip, .tab, .category):not(.active) {
      border-color: color-mix(in srgb, ${accent} 24%, transparent);
    }
    :is(.section-label, .eyebrow, .muted-accent, .section-title, .page-kicker) {
      color: ${accent};
    }
    :is(input, textarea, select):focus-visible {
      outline-color: ${accent};
      border-color: ${accent};
    }
    :is(.icon-button, .action-button, .back-button):focus-visible {
      outline: 2px solid ${accent};
      outline-offset: 3px;
    }
    :is(.icon-button, .action-button, .back-button, .map-style-btn, .saved-posts-btn) {
      box-shadow: 0 5px 18px color-mix(in srgb, ${accent} 18%, transparent);
    }
    :is(.list-item, .menu-item, .setting-item, .feed-item, .option-card, .feature-card, .plan-card, .tool-card) {
      --sho-item-tint: ${tint};
    }
    :is(.list-item, .menu-item, .setting-item, .feed-item, .option-card, .feature-card, .plan-card, .tool-card):focus-visible,
    :is(.list-item, .menu-item, .setting-item, .feed-item, .option-card, .feature-card, .plan-card, .tool-card):active {
      background-color: ${tint};
    }
    :is(svg [stroke="currentColor"], svg [fill="currentColor"]) {
      color: ${accent};
    }
    @media (prefers-reduced-motion: no-preference) {
      :is(button, [role="button"], .nav-chip, .filter-chip, .icon-button, .action-button, .back-button) {
        transition-property: color, background-color, border-color, box-shadow, transform;
      }
    }
  `;
  const style = document.createElement("style");
  style.id = "the12-page-palette";
  style.textContent = css;
  (document.head || document.documentElement).appendChild(style);

  // One device-wide appearance preference shared by every same-origin page and iframe.
  const THEME_KEY = "sho1re1_appearance_v1";
  const darkCss = `
    :root[data-sho-theme="dark"] {
      color-scheme: dark;
      --sho-bg: #101113;
      --sho-surface: #191a1d;
      --sho-surface-2: #222428;
      --sho-text: #f2f2f3;
      --sho-muted: #a0a1a6;
      --sho-border: #303237;
    }
    :root[data-sho-theme="dark"] body,
    :root[data-sho-theme="dark"] body:not([class*="map"]) {
      background-color: var(--sho-bg) !important;
      color: var(--sho-text) !important;
    }
    :root[data-sho-theme="dark"] :is(main, section, header, footer, nav, aside, article, .page, .shell, .container, .content, .settings-page, .account-shell, .account-content, .coin-shell, .app-container, .bento-page, .feed-container, .drawer-content) {
      color: var(--sho-text);
    }
    :root[data-sho-theme="dark"] :is(.card, .menu-card, .feature-card, .plan-card, .tool-card, .option-card, .list-item, .menu-item, .setting-item, .feed-item, .activity, .activity-row, .share-note-box, .share-message-box, .coin-balance-card, .coin-section, .account-card, .modal, .sheet, .drawer, .panel, .settings-panel) {
      background-color: var(--sho-surface) !important;
      color: var(--sho-text) !important;
      border-color: var(--sho-border) !important;
      box-shadow: none;
    }
    :root[data-sho-theme="dark"] :is(h1,h2,h3,h4,h5,h6,p,span,label,small,strong,b,li,a,button) {
      text-shadow: none;
    }
    :root[data-sho-theme="dark"] :is(.setting-title, .settings-title, .page-title, .account-top-context, .coin-topbar, .setting-copy, .feed-title, .card-title, .post-title, .share-activity-title) {
      color: var(--sho-text) !important;
    }
    :root[data-sho-theme="dark"] :is(.setting-description, .settings-section-label, .muted, .muted-text, .text-muted, .description, .subtitle, small, .account-muted, .coin-account, .coin-footer) {
      color: var(--sho-muted) !important;
    }
    :root[data-sho-theme="dark"] :is(input, textarea, select, .search-input, [contenteditable="true"]) {
      background-color: var(--sho-surface-2) !important;
      color: var(--sho-text) !important;
      border-color: var(--sho-border) !important;
      color-scheme: dark;
    }
    :root[data-sho-theme="dark"] :is(input,textarea,select)::placeholder {
      color: #85878d !important;
    }
    :root[data-sho-theme="dark"] :is(button, .btn, .button, .primary-btn, .action-button, .back-link, .setting-icon, .icon-button) {
      background-color: var(--sho-surface-2);
      color: var(--sho-text);
      border-color: var(--sho-border);
    }
    :root[data-sho-theme="dark"] :is(.setting-icon svg, .back-link svg, .setting-chevron svg) {
      stroke: currentColor;
    }
    :root[data-sho-theme="dark"] :is(hr, .divider, .separator) {
      border-color: var(--sho-border) !important;
      background-color: var(--sho-border) !important;
    }
    :root[data-sho-theme="dark"] :is(.toast, .popover, .dropdown, .context-menu, .notification-drawer, .bottom-sheet) {
      background-color: #202125 !important;
      color: var(--sho-text) !important;
      border-color: var(--sho-border) !important;
    }
    :root[data-sho-theme="dark"] :is(.map-control, .map-button, .map-style-btn, .saved-posts-btn, .recenter-btn, .drive-control, .explore-control, .notification-button) {
      background-color: rgba(28,29,32,.94) !important;
      color: #f5f5f5 !important;
      border-color: #45464b !important;
    }
    :root[data-sho-theme="dark"] :is(.map-control, .map-button, .map-style-btn, .saved-posts-btn, .recenter-btn, .drive-control, .explore-control, .notification-button) svg {
      color: #f5f5f5 !important;
    }
    :root[data-sho-theme="dark"] :is(.skeleton, .skeleton-line, .loading-placeholder) {
      background-color: #282a2e !important;
    }
    :root[data-sho-theme="dark"] .setting-item:active,
    :root[data-sho-theme="dark"] .list-item:active {
      background-color: #292b30 !important;
    }
    :root[data-sho-theme="dark"] img,
    :root[data-sho-theme="dark"] video,
    :root[data-sho-theme="dark"] canvas,
    :root[data-sho-theme="dark"] iframe {
      color-scheme: normal;
    }
  `;
  const themeStyle = document.createElement("style");
  themeStyle.id = "the12-dark-theme";
  themeStyle.textContent = darkCss;
  (document.head || document.documentElement).appendChild(themeStyle);

  function applyAppearance(value) {
    const mode = value === "dark" ? "dark" : "light";
    root.dataset.shoTheme = mode;
    root.style.colorScheme = mode;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", mode === "dark" ? "#101113" : "#ffffff");
    document.dispatchEvent(new CustomEvent("sho1re1:appearance-changed", { detail: { mode } }));
  }
  function readAppearance() {
    try { return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light"; }
    catch (_) { return "light"; }
  }
  applyAppearance(readAppearance());
  window.Sho1re1Appearance = {
    get: readAppearance,
    set: function (mode) {
      const next = mode === "dark" ? "dark" : "light";
      try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
      applyAppearance(next);
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: "sho1re1:appearance-changed", mode: next }, location.origin);
        }
      } catch (_) {}
      return next;
    }
  };
  window.addEventListener("storage", function (event) {
    if (event.key === THEME_KEY) applyAppearance(event.newValue === "dark" ? "dark" : "light");
  });
  window.addEventListener("message", function (event) {
    if (event.origin !== location.origin || !event.data || event.data.type !== "sho1re1:appearance-changed") return;
    applyAppearance(event.data.mode === "dark" ? "dark" : "light");
  });

})();