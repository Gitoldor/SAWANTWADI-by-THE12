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
    "y.html": ["mint", "#299b83", "#e9f8f3", "#cdeee3", "#176c59", "#f6fcf9"],
    "wallet.html": ["monochrome", "#171719", "#f2f2f3", "#e5e5e7", "#171719", "#fafafa"]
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

    /* Interactive controls use a neutral palette; page content keeps its own colors. */
    :is(button, input[type="button"], input[type="submit"], input[type="reset"],
        input[type="checkbox"], input[type="radio"], [role="button"], .btn, .button,
        .primary-btn, .action-button, .icon-button, .back-button, .nav-chip,
        .filter-chip, .tab, .category, .map-style-btn, .saved-posts-btn) {
      background: #ffffff !important;
      color: #171719 !important;
      border-color: #e5e5e7 !important;
      accent-color: #171719 !important;
      -webkit-tap-highlight-color: rgba(0,0,0,.08) !important;
      box-shadow: 0 4px 14px rgba(0,0,0,.08) !important;
    }
    :is(button, a, [role="button"], .nav-chip, .filter-chip, .tab, .category):is(.active, .selected, [aria-current="page"], [aria-selected="true"]) {
      background: #171719 !important;
      border-color: #171719 !important;
      color: #ffffff !important;
    }
    :is(button, [role="button"], .btn, .button, .action-button, .icon-button,
        .back-button, .nav-chip, .filter-chip, .tab, .category):is(:hover, :active) {
      background: #f2f2f3 !important;
      color: #171719 !important;
      border-color: #d8d8dc !important;
    }
    :is(button, [role="button"], .btn, .button, .action-button, .icon-button,
        .back-button, .nav-chip, .filter-chip, .tab, .category):is(.active, .selected, [aria-current="page"], [aria-selected="true"]):is(:hover, :active) {
      background: #e5e5e7 !important;
      color: #171719 !important;
      border-color: #d8d8dc !important;
    }
    :is(button, [role="button"], .btn, .button, .action-button, .icon-button,
        .back-button, .nav-chip, .filter-chip, .tab, .category)
        :is(svg, .icon, .icon-wrap, .icon-wrapper, .inbox-group-icon) {
      color: #171719 !important;
      background-color: #f2f2f3 !important;
    }
    :is(input, textarea, select):focus-visible {
      outline-color: #8e8e93 !important;
      border-color: #8e8e93 !important;
      box-shadow: 0 0 0 3px rgba(0,0,0,.08) !important;
    }
  `;
  const style = document.createElement("style");
  style.id = "the12-page-palette";
  style.textContent = css;
  (document.head || document.documentElement).appendChild(style);
})();
