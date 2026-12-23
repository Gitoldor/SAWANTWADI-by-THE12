(function () {
  "use strict";

  if (document.getElementById("custom-explore-bar-root")) return;

  /* =========================================
     CONFIG
  ========================================= */

  const config = {
    text: "Search posts...",
    width: "210px",
    height: "55px",
    bottom: "15px",
    left: "12px",
    zIndex: "999999",
    backgroundColor: "#ffffff",
    textColor: "#111111",

    tabs: {
      map: {
        title: "Map View",
        url: "index.html",
        desc: "Live Tracking"
      },
      explore: {
        title: "Explore",
        url: "nofeature.html",
        desc: "Discover Content"
      },
      studio: {
        title: "Studio",
        url: "studio.html"
      },
      media: {
        title: "Media",
        url: "https://gitoldor.github.io/SAWANTWADI-by-THE12/media.html"
      },
      inbox: {
        title: "Inbox",
        url: "nofeature.html"
      },
     }
  };


  /* =========================================
     ICONS
  ========================================= */

  function icon(type) {

    const icons = {

      map: `
        <svg viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="2">
          <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/>
          <line x1="8" y1="2" x2="8" y2="18"/>
          <line x1="16" y1="6" x2="16" y2="22"/>
        </svg>
      `,

      explore: `
        <svg viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"/>
          <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>
        </svg>
      `,

      media: `
        <svg viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="2">
          <rect x="2" y="2" width="20" height="20" rx="10"/>
          <polygon points="10 8 16 12 10 16"/>
        </svg>
      `,

      inbox: `
        <svg viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="2">
          <polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/>
          <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>
        </svg>
      `,

      studio: `
        <svg viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 20h4l10.8-10.8a2.1 2.1 0 0 0-4-4L4 16v4z"/>
          <path d="m13.5 6.5 4 4"/>
          <path d="M12 20h8"/>
        </svg>
      `
    };

    return icons[type] || icons.square;
  }


  /* =========================================
     CREATE ROOT
  ========================================= */

  const root = document.createElement("div");

  root.id = "custom-explore-bar-root";


  root.innerHTML = `

    <div class="explore-wrapper">

      <button class="toggle-arrow-btn"
      aria-label="Toggle navigation">

        <svg viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5">

          <polyline points="9 18 15 12 9 6"/>

        </svg>

      </button>


      <div class="explore-bar-container">


        <div class="explore-bar-inner">

          <svg class="search-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2">

            <circle cx="11" cy="11" r="7"/>

            <line
            x1="16"
            y1="16"
            x2="21"
            y2="21"/>

          </svg>


          <input
          type="text"
          autocomplete="off"
          placeholder="${config.text}">

        </div>



        <div class="explore-dropdown">
          <div class="edit-mode-label">EDIT MODE · Drag buttons to rearrange</div>


          <div class="navigation-grid">


            <!-- MAP -->

            <a href="${config.tabs.map.url}"
            class="nav-tile tile-map">

              <div class="tile-icon">

                ${icon("map")}

              </div>

              <div>

                <div class="tile-title hero-title">

                  ${config.tabs.map.title}

                </div>

                <div class="tile-desc">

                  ${config.tabs.map.desc}

                </div>

              </div>

              <span class="badge-main">

                Main

              </span>

            </a>



            <!-- EXPLORE -->

            <a href="${config.tabs.explore.url}"
            class="nav-tile tile-explore">

              <div class="tile-icon">

                ${icon("explore")}

              </div>

              <div>

                <div class="tile-title hero-title">

                  ${config.tabs.explore.title}

                </div>

                <div class="tile-desc">

                  ${config.tabs.explore.desc}

                </div>

              </div>

            </a>



            <!-- STUDIO — PAID ACCOUNTS ONLY -->

            <a href="${config.tabs.studio.url}"
            target="_top"
            class="nav-tile tile-studio"
            id="sho1re1StudioTab"
            aria-label="Open Studio"
            style="display:none">

              <div class="tile-icon">

                ${icon("studio")}

              </div>

              <div class="tile-title">

                ${config.tabs.studio.title}

              </div>

            </a>



            <!-- MEDIA -->

            <a href="${config.tabs.media.url}"
            class="nav-tile tile-media">

              <div class="tile-icon">

                ${icon("media")}

              </div>

              <div class="tile-title">

                ${config.tabs.media.title}

              </div>

            </a>



            <!-- INBOX -->

            <a href="${config.tabs.inbox.url}"
            class="nav-tile tile-inbox">

              <div class="tile-icon">

                ${icon("inbox")}

              </div>

              <div class="tile-title">

                ${config.tabs.inbox.title}

              </div>

            </a>



          </div>

        </div>

      </div>

    </div>



    <style>


      /* =========================================
         ROOT
      ========================================= */

  #custom-explore-bar-root {

  position: fixed;

  left: 50%;

  bottom: ${config.bottom};

  transform: translateX(-50%);

  z-index: ${config.zIndex};

  font-family:
    -apple-system,
    BlinkMacSystemFont,
    "Segoe UI",
    sans-serif;

  animation:
    exploreEnter .7s
    cubic-bezier(.16,1,.3,1)
    both;

}

@keyframes exploreEnter {

  from {

    opacity: 0;

    transform:
      translateX(-50%)
      translateY(50px)
      scale(.85);

  }

  to {

    opacity: 1;

    transform:
      translateX(-50%)
      translateY(0)
      scale(1);

  }

}


      /* =========================================
         WRAPPER
      ========================================= */

      #custom-explore-bar-root
      .explore-wrapper {

        position: relative;

        display: flex;

        align-items: center;

      }



      /* Side buttons flanking the Explore search bar */
      #sho1re1-explore-side-buttons .explore-side-button {
        position: absolute;
        bottom: 15px;
        top: auto;
        width: 58px;
        height: 58px;
        padding: 0;
        border: 0 !important;
        border-radius: 24px;
        background: rgba(255,255,255,.92);
        -webkit-backdrop-filter: blur(10px);
        backdrop-filter: blur(10px);
        box-shadow: 0 8px 22px rgba(0,0,0,.16), 0 2px 6px rgba(0,0,0,.07);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transform: translateX(-50%);
        transition: left .32s cubic-bezier(.2,.7,.25,1), transform .18s ease, box-shadow .18s ease;
        -webkit-tap-highlight-color: transparent;
      }
      #sho1re1-explore-side-buttons .explore-side-button svg {
        width: 25px;
        height: 25px;
        fill: none;
        stroke: #20242b;
        stroke-width: 1.7;
        stroke-linecap: round;
        stroke-linejoin: round;
        animation: none;
        transition: transform .18s ease, opacity .18s ease;
      }
      #sho1re1-explore-side-buttons .explore-side-right svg { animation-delay: -1.6s; }
      #sho1re1-explore-side-buttons .explore-side-button:active svg { transform: scale(.82) rotate(-10deg); }
      @keyframes exploreIconFloat {
        0%, 100% { transform: translateY(0) rotate(0); }
        50% { transform: translateY(-2px) rotate(4deg); }
      }
      @media (prefers-reduced-motion: reduce) {
        #sho1re1-explore-side-buttons .explore-side-button svg { animation: none; }
      }
      #sho1re1-explore-side-buttons .explore-side-left { left: calc(50% - 146px); }
      #sho1re1-explore-side-buttons .explore-side-right { left: calc(50% + 146px); }
      #sho1re1-explore-side-buttons.explore-is-minimized .explore-side-left { left: calc(50% - 43px); }
      #sho1re1-explore-side-buttons.explore-is-minimized .explore-side-right { left: calc(50% + 43px); }

      /* While searching, the two flanking buttons travel out through
         their own edges as the text field expands across the screen. */
      #sho1re1-explore-side-buttons .explore-side-button {
        transition:
          left .68s cubic-bezier(.22,.78,.24,1),
          opacity .42s ease,
          transform .18s ease,
          box-shadow .18s ease;
      }
      body.explore-search-active #sho1re1-explore-side-buttons .explore-side-left {
        left: -50px;
        opacity: 0;
        pointer-events: none;
      }
      body.explore-search-active #sho1re1-explore-side-buttons .explore-side-right {
        left: calc(100% + 50px);
        opacity: 0;
        pointer-events: none;
      }

      /* Search hides the map controls, while the two flanking buttons
         now slide outward as the search field grows to near full width. */

      #sho1re1-explore-side-buttons .explore-side-button:active {
        transform: translateX(-50%) scale(.88);
      }

      /* =========================================
         TOGGLE
      ========================================= */

      #custom-explore-bar-root
      .toggle-arrow-btn {

        position: absolute;

        left: -14px;

        z-index: 10;

        width: 28px;

        height: 28px;

        border: 0 !important;

        border-radius: 50%;

        background: rgba(255,255,255,.62);

        -webkit-backdrop-filter: blur(18px) saturate(160%);
        backdrop-filter: blur(18px) saturate(160%);

        color: #555;

        cursor: pointer;

        display: flex;

        align-items: center;

        justify-content: center;

        box-shadow:
          0 4px 12px
          rgba(0,0,0,.12);

        transition:
          transform .45s cubic-bezier(.16,1,.3,1),
          box-shadow .3s ease;

      }


      #custom-explore-bar-root
      .toggle-arrow-btn svg {

        width: 14px;

        height: 14px;

      }


      #custom-explore-bar-root
      .toggle-arrow-btn:hover {

        transform:
          scale(1.1);

        box-shadow:
          0 7px 18px
          rgba(0,0,0,.16);

      }



      /* =========================================
         BAR
      ========================================= */

      #custom-explore-bar-root
      .explore-bar-container {

        position: relative;

      }


      #custom-explore-bar-root
      .explore-bar-inner {

        width: ${config.width};

        height: ${config.height};

        display: flex;

        align-items: center;

        gap: 12px;

        padding:
          0 18px
          0 22px;

        box-sizing: border-box;

        overflow: hidden;

        border-radius: 999px;

        background: #ffffff;

        -webkit-backdrop-filter: none;
        backdrop-filter: none;

        border: 0 !important;

        box-shadow:
          0 6px 20px
          rgba(0,0,0,.10);

        transition:
          width .55s cubic-bezier(.16,1,.3,1),
          padding .55s cubic-bezier(.16,1,.3,1),
          opacity .35s ease,
          transform .35s ease,
          box-shadow .35s ease,
          background 1s ease,
          backdrop-filter 1s ease,
          -webkit-backdrop-filter 1s ease;

      }



      /* Search transforms the compact pill into a nearly edge-to-edge field. */
      body.explore-search-active #custom-explore-bar-root .explore-bar-inner {
        width: calc(100vw - 24px);
        max-width: calc(100vw - 24px);
        padding-left: 20px;
        padding-right: 20px;
      }
      body.explore-search-active #custom-explore-bar-root .toggle-arrow-btn {
        opacity: 0;
        pointer-events: none;
        transform: translateX(-12px) scale(.8);
      }

      #custom-explore-bar-root.bar-glass-ready .explore-bar-inner {
        background: rgba(255,255,255,.58);
        -webkit-backdrop-filter: blur(24px) saturate(165%);
        backdrop-filter: blur(24px) saturate(165%);
      }


      /* =========================================
         BAR OPEN
      ========================================= */

      #custom-explore-bar-root
      .explore-bar-container.is-open
      .explore-bar-inner {

        transform:
          translateY(-2px)
          scale(1.02);

        box-shadow:
          0 12px 30px
          rgba(0,0,0,.14);

      }



      /* =========================================
         SEARCH ICON
      ========================================= */

      #custom-explore-bar-root
      .search-icon {

        width: 20px;

        height: 20px;

        flex-shrink: 0;

        color: #555;

        transition:
          transform .5s cubic-bezier(.16,1,.3,1);

      }


      #custom-explore-bar-root
      .is-open
      .search-icon {

        transform:
          rotate(-10deg)
          scale(1.12);

      }



      /* =========================================
         INPUT
      ========================================= */

      #custom-explore-bar-root
      input,
      #custom-explore-bar-root input:focus,
      #custom-explore-bar-root input:active,
      #custom-explore-bar-root input:hover {

        width: 100%;
        height: 100%;
        min-width: 0;
        border: 0 !important;
        outline: 0 !important;
        box-shadow: none !important;
        background: transparent !important;
        background-image: none !important;
        appearance: none;
        -webkit-appearance: none;
        text-decoration: none !important;
        color: ${config.textColor};
        font-size: 15px;
        font-weight: 600;

      }


      #custom-explore-bar-root
      input::placeholder {

        color: #999;

      }



      /* =========================================
         DROPDOWN
      ========================================= */

      #custom-explore-bar-root
      .explore-dropdown {

        position: absolute;

        left: 50%;

        bottom:
          calc(${config.height} + 14px);

        width: 360px;

        padding: 14px;

        box-sizing: border-box;

        border-radius: 30px;

        background: #ffffff;

        -webkit-backdrop-filter: none;
        backdrop-filter: none;

        border: 0 !important;

        box-shadow:
          0 25px 60px
          rgba(0,0,0,.10);

        opacity: 0;

        visibility: hidden;

        pointer-events: none;

        transform:
          translateX(-50%)
          translateY(25px)
          scale(.92);

        transform-origin:
          bottom center;

        transition:
          opacity .25s ease,
          transform .55s cubic-bezier(.16,1,.3,1),
          visibility .25s;

      }



      /* =========================================
         DROPDOWN OPEN
      ========================================= */

      #custom-explore-bar-root
      .is-open
      .explore-dropdown {

        opacity: 1;

        visibility: visible;

        pointer-events: auto;

        transform:
          translateX(-50%)
          translateY(0)
          scale(1);

      }



      /* =========================================
         GRID
      ========================================= */

      #custom-explore-bar-root
      .navigation-grid {

        display: grid;

        grid-template-columns:
          repeat(4,1fr);

        gap: 10px;

      }



      /* =========================================
         TILE
      ========================================= */

      #custom-explore-bar-root
      .nav-tile {

        position: relative;

        min-height: 70px;

        padding: 12px;

        box-sizing: border-box;

        display: flex;

        flex-direction: column;

        justify-content: center;

        text-decoration: none;

        color: #111;

        background: #f1f3f6;

        -webkit-backdrop-filter: none;
        backdrop-filter: none;

        border: 1px solid rgba(20,30,50,.06) !important;

        border-radius: 22px;

        opacity: 0;

        transform:
          translateY(20px)
          scale(.9);

        transition:
          opacity .35s ease,
          transform .55s cubic-bezier(.16,1,.3,1),
          box-shadow .25s ease,
          border-color .25s ease;

      }



      /* =========================================
         TILE OPEN
      ========================================= */

      #custom-explore-bar-root
      .is-open
      .nav-tile {

        opacity: 1;

        transform:
          translateY(0)
          scale(1);

      }


      #custom-explore-bar-root
      .is-open
      .nav-tile:nth-child(1) {

        transition-delay: .03s;

      }


      #custom-explore-bar-root
      .is-open
      .nav-tile:nth-child(2) {

        transition-delay: .08s;

      }


      #custom-explore-bar-root
      .is-open
      .nav-tile:nth-child(3) {

        transition-delay: .13s;

      }


      #custom-explore-bar-root
      .is-open
      .nav-tile:nth-child(4) {

        transition-delay: .18s;

      }


      #custom-explore-bar-root
      .is-open
      .nav-tile:nth-child(5) {

        transition-delay: .23s;

      }


      #custom-explore-bar-root
      .is-open
      .nav-tile:nth-child(6) {

        transition-delay: .28s;

      }


      #custom-explore-bar-root
      .is-open
      .nav-tile:nth-child(7) {

        transition-delay: .33s;

      }



      /* =========================================
         TILE HOVER
      ========================================= */

      #custom-explore-bar-root
      .nav-tile:hover {

        transform:
          translateY(-5px)
          scale(1.03);

        z-index: 5;

        box-shadow:
          0 12px 25px
          rgba(0,0,0,.12);

      }



      /* =========================================
         ICON
      ========================================= */

      #custom-explore-bar-root
      .tile-icon {

        width: 22px;

        height: 22px;

        margin-bottom: 6px;

        display: flex;

        color: #444;

        transition:
          transform .4s cubic-bezier(.16,1,.3,1);

      }


      #custom-explore-bar-root .tile-studio .tile-icon { color: #7c3aed; }
      #custom-explore-bar-root .tile-media .tile-icon { color: #087f5b; }
      #custom-explore-bar-root .tile-inbox .tile-icon { color: #c05b12; }

      #custom-explore-bar-root
      .tile-icon svg {

        width: 100%;

        height: 100%;

      }


      #custom-explore-bar-root
      .nav-tile:hover
      .tile-icon {

        transform:
          rotate(-8deg)
          scale(1.15);

      }



      /* =========================================
         MAP
      ========================================= */

      #custom-explore-bar-root
      .tile-map {

        grid-column: span 2;

        grid-row: span 2;

        min-height: 110px;

        background: #e9eef5;

        color: #172235;

        border: 1px solid rgba(55,75,105,.10) !important;

        border-radius: 26px;

        justify-content:
          space-between;

      }


      #custom-explore-bar-root
      .tile-map
      .tile-icon {

        color: #111;

      }


      #custom-explore-bar-root
      .tile-map
      .tile-desc {

        color: #666;

      }



      /* =========================================
         EXPLORE
      ========================================= */

      #custom-explore-bar-root
      .tile-explore {

        grid-column: span 2;

        grid-row: span 2;

        min-height: 110px;

        background: #e7efff;

        border: 1px solid rgba(37,99,235,.12) !important;

        border-radius: 26px;

        justify-content:
          space-between;

      }


      #custom-explore-bar-root
      .tile-explore
      .tile-icon {

        color: #2563eb;

      }


      #custom-explore-bar-root
      .tile-explore
      .tile-desc {

        color: #4b5563;

      }



      /* =========================================
         BADGE
      ========================================= */

      #custom-explore-bar-root
      .badge-main {

        position: absolute;

        top: 10px;

        right: 10px;

        padding:
          3px 8px;

        font-size: 9px;

        font-weight: 700;

        text-transform:
          uppercase;

        border-radius: 999px;

        color: white;

        background:
          rgba(255,255,255,.15);

      }



      /* =========================================
         FIXED TILE POSITIONS
         Preserve the original live-tab locations.
      ========================================= */

      #custom-explore-bar-root .tile-map {
        grid-column: 1 / span 2;
        grid-row: 1 / span 2;
      }

      #custom-explore-bar-root .tile-explore {
        grid-column: 3 / span 2;
        grid-row: 1 / span 2;
      }

      #custom-explore-bar-root .tile-studio {
        grid-column: 1;
        grid-row: 3;
        align-items: center;
        text-align: center;
        background: #f0eaff;
        border: 1px solid rgba(124,58,237,.12) !important;
      }

      #custom-explore-bar-root .tile-media {
        grid-column: 2;
        grid-row: 3;
        background: #e6f6f0;
        border: 1px solid rgba(16,120,85,.12) !important;
      }

      #custom-explore-bar-root .tile-inbox {
        grid-column: 3;
        grid-row: 3;
        background: #fff1e3;
        border: 1px solid rgba(180,95,25,.12) !important;
      }



      /* =========================================
         TEXT
      ========================================= */

      #custom-explore-bar-root
      .tile-title {

        font-size: 12px;

        font-weight: 600;

      }


      #custom-explore-bar-root
      .hero-title {

        font-size: 15px;

        font-weight: 700;

      }


      #custom-explore-bar-root
      .tile-desc {

        margin-top: 2px;

        font-size: 10px;

        color: #666;

      }



      /* =========================================
         SEARCH FILTER
      ========================================= */

      #custom-explore-bar-root
      .nav-tile.is-dimmed {

        opacity: .2 !important;

        transform:
          scale(.94) !important;

        filter:
          grayscale(1);

      }


      #custom-explore-bar-root
      .nav-tile.is-best-match {

        opacity: 1 !important;

        border: 0 !important;

        transform:
          translateY(-4px)
          scale(1.04) !important;

        z-index: 10;

        box-shadow:
          0 15px 30px
          rgba(0,0,0,.14);

      }



      /* =========================================
         HIDDEN BAR
      ========================================= */

      #custom-explore-bar-root
      .explore-wrapper.is-hidden
      .explore-bar-inner {

        width: 0;

        padding-left: 0;

        padding-right: 0;

        opacity: 0;

        transform:
          scale(.8);

        pointer-events: none;

        border-color:
          transparent;

        box-shadow: none;

      }


      #custom-explore-bar-root
      .explore-wrapper.is-hidden
      .toggle-arrow-btn {

        transform:
          rotate(180deg);

      }



      /* =========================================
         MOBILE
      ========================================= */

      @media (max-width: 500px) {



        

        #custom-explore-bar-root
        .explore-dropdown {

          width:
            calc(100vw - 30px);

        }

      }

    
      /* EDIT MODE + GRID PLACEMENT */
      #custom-explore-bar-root .navigation-grid {
        grid-template-columns: repeat(4, minmax(0, 1fr));
        grid-auto-rows: 70px;
        grid-auto-flow: dense;
        gap: 10px;
      }
      #custom-explore-bar-root .nav-tile {
        grid-column: auto !important;
        grid-row: auto !important;
        min-width: 0;
        touch-action: pan-y;
        user-select: none;
        -webkit-user-select: none;
      }
      #custom-explore-bar-root .tile-map,
      #custom-explore-bar-root .tile-explore {
        grid-column: span 2 !important;
        grid-row: span 2 !important;
        min-height: 150px;
      }
      #custom-explore-bar-root.edit-mode .nav-tile {
        touch-action: none;
        cursor: grab;
        outline: 2px dashed rgba(45,95,180,.42);
        outline-offset: -3px;
        animation: editWiggle .22s ease-in-out infinite alternate;
        transition: opacity .15s ease, transform .15s ease, box-shadow .15s ease;
      }
      #custom-explore-bar-root.edit-mode .nav-tile.is-being-dragged {
        cursor: grabbing;
        opacity: .55 !important;
        transform: scale(.94) !important;
        outline: 2px solid rgba(37,99,235,.9);
        z-index: 20;
      }
      #custom-explore-bar-root .edit-mode-label {
        display: none;
        position: absolute;
        left: 50%;
        bottom: calc(100% + 8px);
        transform: translateX(-50%);
        padding: 6px 12px;
        border-radius: 999px;
        background: rgba(20,25,35,.88);
        color: white;
        font-size: 11px;
        font-weight: 650;
        white-space: nowrap;
        pointer-events: none;
      }
      #custom-explore-bar-root.edit-mode .edit-mode-label { display: block; }
      #custom-explore-bar-root.edit-mode .nav-tile:hover { transform: none; }
      @keyframes editWiggle { from { rotate: -.35deg; } to { rotate: .35deg; } }

      /* Search layout: FLIP animates the real elements between their resting positions. */
      .filter-container,
      .carousel {
        transition: none !important;
        will-change: transform;
      }
      body.explore-search-active .filter-container {
        bottom: var(--explore-search-filter-bottom, 82px) !important;
      }
      body.explore-search-active .carousel {
        bottom: var(--explore-search-cards-bottom, 126px) !important;
      }
      @media (prefers-reduced-motion: reduce) {
        .filter-container, .carousel { will-change: auto; }
      }

    </style>

  `;


/* =========================================
     MOUNT
  ========================================= */

  const sideButtonsRoot = document.createElement("div");
  sideButtonsRoot.id = "sho1re1-explore-side-buttons";
  sideButtonsRoot.innerHTML = `
    <button class="explore-side-button explore-side-left" id="sho1re1-explore-left-button" type="button" aria-label="Start Drive" title="Start Drive">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16.5 6.4 10a2 2 0 0 1 2-1.5h7.2a2 2 0 0 1 2 1.5l1.4 6.5"/><path d="M4 16.5h16v2a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-2Z"/><path d="M7 16.5h.01M17 16.5h.01M7 12h10"/></svg>
    </button>
    <button class="explore-side-button explore-side-right" id="sho1re1-explore-right-button" type="button" aria-label="Explore right button">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2.4 5.2-5.2 2.4 2.4-5.2 5.2-2.4Z"/></svg>
    </button>
  `;
  sideButtonsRoot.style.cssText = "position:fixed;inset:0;z-index:1000000;pointer-events:none;";

  function mount() {
    document.body.appendChild(root);
    document.body.appendChild(sideButtonsRoot);
    sideButtonsRoot.querySelectorAll("button").forEach(button => {
      button.style.pointerEvents = "auto";
    });
  }


  if (document.body) {

    mount();

  } else {

    document.addEventListener(
      "DOMContentLoaded",
      mount,
      { once: true }
    );

  }


  // Keep the bar solid white briefly, then return to its glass appearance.
  setTimeout(function () {
    root.classList.add("bar-glass-ready");
  }, 1000);


  /* =========================================
     PAID-ONLY STUDIO TAB
     menu.html runs in an iframe, so read the
     signed-in profile from the same-origin parent.
  ========================================= */

(function showPaidStudioTab(){
    const tab = document.getElementById("sho1re1StudioTab");
    if (!tab) return;

    function paint(paid){
      tab.style.display = paid ? "flex" : "none";
      tab.setAttribute("aria-hidden", paid ? "false" : "true");
    }

    function refresh(){
      const pro = window.parent && window.parent.Sho1re1Pro;
      if (!pro) { paint(false); return; }
      pro.check().then(paint);
    }

    const pro = window.parent && window.parent.Sho1re1Pro;
    if (pro) pro.onChange(paint);
    refresh();
    try {
      window.parent.addEventListener("sho1re1:authchange", refresh);
      window.parent.addEventListener("sho1re1:credential", refresh);
      window.parent.addEventListener("storage", refresh);
    } catch (_) {}
  })();


  /* =========================================
     ELEMENTS
  ========================================= */

  const wrapper =
    root.querySelector(".explore-wrapper");

  const toggle =
    root.querySelector(".toggle-arrow-btn");

  const bar =
    root.querySelector(".explore-bar-container");

  const input =
    root.querySelector("input");

  const tiles =
    Array.from(
      root.querySelectorAll(".nav-tile")
    );


  /* =========================================
     OPEN / CLOSE
  ========================================= */

  function openMenu() {

    if (
      !wrapper.classList.contains("is-hidden")
    ) {

      bar.classList.add("is-open");

    }

  }


  function closeMenu() {

    bar.classList.remove("is-open");

  }


  /* =========================================
     TOGGLE
  ========================================= */

  toggle.addEventListener("click", function (e) {

    e.stopPropagation();

    wrapper.classList.toggle("is-hidden");
    sideButtonsRoot.classList.toggle("explore-is-minimized", wrapper.classList.contains("is-hidden"));

    if (
      wrapper.classList.contains("is-hidden")
    ) {

      closeMenu();

      input.blur();

    }

  });


  /* =========================================
     INPUT
  ========================================= */

  input.addEventListener(
    "focus",
    openMenu
  );

  input.addEventListener(
    "click",
    openMenu
  );


  /* =========================================
     SEARCH
  ========================================= */

  let bestMatch = null;


  function score(text, query) {

    text = text.toLowerCase();

    query = query.toLowerCase();

    if (text === query) return 1;

    if (text.startsWith(query)) return 0.8;

    if (text.includes(query)) return 0.6;

    return 0;

  }


  // Keep the same 12px gap between each visible layer in the search stack.
  const SEARCH_STACK_GAP = 12;
  let searchStackFrame = 0;

  function updateSearchStackSpacing() {
    if (!document.body.classList.contains("explore-search-active")) return;

    const cards = document.getElementById("carousel");
    const filters = document.getElementById("filterContainer");
    const barInner = root.querySelector(".explore-bar-inner");
    if (!cards || !filters || !barInner) return;

    // Measure the actual visible bar and filter heights after the browser lays them out.
    const barRect = barInner.getBoundingClientRect();
    const filterRect = filters.getBoundingClientRect();
    const viewportHeight = document.documentElement.clientHeight;

    const filterBottom = Math.max(
      0,
      viewportHeight - barRect.top + SEARCH_STACK_GAP
    );
    const cardsBottom = filterBottom + filterRect.height + SEARCH_STACK_GAP;

    document.body.style.setProperty(
      "--explore-search-filter-bottom",
      filterBottom + "px"
    );
    document.body.style.setProperty(
      "--explore-search-cards-bottom",
      cardsBottom + "px"
    );
  }

  function scheduleSearchStackSpacing() {
    if (searchStackFrame) cancelAnimationFrame(searchStackFrame);
    searchStackFrame = requestAnimationFrame(() => {
      searchStackFrame = 0;
      updateSearchStackSpacing();
    });
  }

  window.addEventListener("resize", scheduleSearchStackSpacing, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", scheduleSearchStackSpacing, { passive: true });
  }

  // Recalculate if the cards or filter row changes size (orientation, content, or text scaling).
  if (typeof ResizeObserver !== "undefined") {
    const searchStackObserver = new ResizeObserver(scheduleSearchStackSpacing);
    const observeSearchStack = () => {
      const cards = document.getElementById("carousel");
      const filters = document.getElementById("filterContainer");
      if (cards) searchStackObserver.observe(cards);
      if (filters) searchStackObserver.observe(filters);
    };
    observeSearchStack();
  }

  // When typing starts, slide the map controls away from the Explore bar.
  // Controls below the bar move down; controls on either side move outward.
  // The two dedicated buttons beside the bar are intentionally excluded.
  const SEARCH_EXIT_CONTROLS = [
    '.sho1re1-ai-button', '.saved-posts-btn', '.map-style-btn', '.s1trigger',
    '#savedFilterBtn', '#toggleBtn', '#sho-mp-launch', '#sho1re1-map-skin-button',
    '#sho1re1-garage-button', '#sho1re1-exit-vehicle', '#sho1re1-uturn',
    '#sho1re1-speed-gears', '#sho1re1-joy-base'
  ].join(',');

  const searchControlAnimations = new Map();
  function animateSearchControls(hide) {
    const bar = root.querySelector('.explore-wrapper');
    const barRect = bar ? bar.getBoundingClientRect() : null;
    const reducedMotion = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    document.querySelectorAll(SEARCH_EXIT_CONTROLS).forEach(el => {
      if (!(el instanceof HTMLElement) || !el.isConnected) return;
      const previous = searchControlAnimations.get(el);
      // Read the in-flight visual position before cancelling so a quick
      // clear/retype reverses smoothly from wherever the button currently is.
      const currentTranslate = getComputedStyle(el).translate;
      const currentOpacity = getComputedStyle(el).opacity;
      const fromTranslate = currentTranslate === "none" ? "0px 0px" : currentTranslate;
      if (previous) previous.cancel();
      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const belowBar = !!barRect && centerY > (barRect.top + barRect.height / 2);
      const shiftX = belowBar ? 0 : (centerX < window.innerWidth / 2
        ? -(window.innerWidth + rect.width + 36)
        : (window.innerWidth + rect.width + 36));
      const shiftY = belowBar ? (window.innerHeight + rect.height + 36) : 0;

      if (reducedMotion) {
        el.style.translate = hide ? shiftX + "px " + shiftY + "px" : "0px 0px";
        el.style.opacity = hide ? "0" : "";
        el.style.pointerEvents = hide ? "none" : "";
        return;
      }

      if (hide) el.style.pointerEvents = "none";
      else el.style.pointerEvents = "";

      const animation = el.animate([
        { translate: fromTranslate, opacity: Number(currentOpacity) },
        { translate: hide ? shiftX + "px " + shiftY + "px" : "0px 0px",
          opacity: hide ? 0 : 1 }
      ], {
        duration: 680,
        easing: "cubic-bezier(.22,.78,.24,1)",
        fill: "forwards"
      });
      searchControlAnimations.set(el, animation);
      animation.onfinish = () => {
        if (searchControlAnimations.get(el) !== animation) return;
        if (!hide) {
          animation.cancel();
          el.style.removeProperty("translate");
          el.style.removeProperty("opacity");
          el.style.removeProperty("pointer-events");
        }
        searchControlAnimations.delete(el);
      };
    });
  }

  // FLIP animation keeps the search layout in motion instead of teleporting.
  const searchLayoutMotions = new WeakMap();
  function setSearchLayout(active) {
    const body = document.body;
    const wasActive = body.classList.contains("explore-search-active");
    if (wasActive === active) return;

    const targets = [
      { element: document.getElementById("carousel"), delay: 0 },
      { element: document.getElementById("filterContainer"), delay: 55 }
    ].filter(item => item.element);
    const before = targets.map(item => ({
      ...item,
      rect: item.element.getBoundingClientRect()
    }));

    animateSearchControls(active);
    body.classList.toggle("explore-search-active", active);
    if (active) scheduleSearchStackSpacing();
    else {
      body.style.removeProperty("--explore-search-filter-bottom");
      body.style.removeProperty("--explore-search-cards-bottom");
    }

    requestAnimationFrame(() => {
      if (active) scheduleSearchStackSpacing();
      before.forEach(item => {
        const element = item.element;
        const after = element.getBoundingClientRect();
        const deltaY = item.rect.top - after.top;
        const previous = searchLayoutMotions.get(element);
        if (previous) previous.cancel();

        if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          searchLayoutMotions.delete(element);
          return;
        }
        if (Math.abs(deltaY) < 1) return;

        const animation = element.animate([
          { transform: "translate3d(0," + deltaY + "px,0)", opacity: .96 },
          { transform: "translate3d(0,0,0)", opacity: 1 }
        ], {
          duration: 620,
          delay: item.delay,
          easing: "cubic-bezier(.22,.78,.24,1)",
          fill: "none"
        });
        searchLayoutMotions.set(element, animation);
        animation.onfinish = () => {
          if (searchLayoutMotions.get(element) === animation) searchLayoutMotions.delete(element);
        };
      });
    });
  }

  input.addEventListener("input", function () {
    const query = input.value.trim();

    // Only rearrange the lower map controls after actual text entry.
    // The Explore bar itself stays fixed in its normal position.
    setSearchLayout(query.length > 0);

    // Filter the posts already loaded on the map; do not make another request.
    closeMenu();
    const mapSearch = document.getElementById("searchInput");
    const mapSearchChip = document.getElementById("searchChipWrapper");

    if (mapSearch) {
      if (mapSearchChip) mapSearchChip.style.display = "none";
      mapSearch.value = query;
      mapSearch.dispatchEvent(new Event("input", { bubbles: true }));
    }

    bestMatch = null;
    tiles.forEach(function (tile) {
      tile.classList.remove("is-dimmed", "is-best-match");
    });
  });


  /* =========================================
     ENTER
  ========================================= */

  input.addEventListener(
    "keydown",
    function (e) {

      if (e.key === "Enter") {
        e.preventDefault();
        closeMenu();
        input.blur();
      }


      if (e.key === "Escape") {

        closeMenu();

        input.blur();

      }

    }
  );



  /* Random database thumbnails for Explore's bento navigation cards. */
  (function addBentoTileThumbnails() {
    const thumbStyle = document.createElement("style");
    thumbStyle.textContent = `
      #custom-explore-bar-root .nav-tile { overflow:hidden; isolation:isolate; }
      #custom-explore-bar-root .nav-tile .sho-tile-thumb {
        position:absolute; inset:0; z-index:-2; width:100%; height:100%;
        object-fit:cover; opacity:.76; pointer-events:none;
      }
      #custom-explore-bar-root .nav-tile::before {
        content:""; position:absolute; inset:0; z-index:-1; pointer-events:none;
        background:linear-gradient(115deg,rgba(0,0,0,.54),rgba(0,0,0,.16) 75%);
      }
      #custom-explore-bar-root .nav-tile,
      #custom-explore-bar-root .nav-tile .tile-title,
      #custom-explore-bar-root .nav-tile .tile-desc,
      #custom-explore-bar-root .nav-tile .tile-icon,
      #custom-explore-bar-root .nav-tile .badge-main { color:#fff; }
      #custom-explore-bar-root .nav-tile .tile-icon { filter:drop-shadow(0 1px 4px rgba(0,0,0,.35)); }
      #custom-explore-bar-root .nav-tile .tile-title,
      #custom-explore-bar-root .nav-tile .tile-desc { text-shadow:0 1px 5px rgba(0,0,0,.48); }
      #custom-explore-bar-root .nav-tile .badge-main { background:rgba(0,0,0,.28); }
    `;
    document.head.appendChild(thumbStyle);

    function imageOf(item) {
      if (!item) return "";
      const raw = item.thumbnail || item.thumbnail_url || item.thumbnailUrl ||
        item.image || item.image_url || item.imageUrl || item.cover ||
        item.cover_url || item.coverUrl || item.poster;
      try {
        const url = new URL(String(raw || ""), document.baseURI);
        return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
      } catch (_) { return ""; }
    }
    function pick(items) {
      const candidates = (items || []).filter(item => imageOf(item));
      return candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : null;
    }
    function put(tile, item) {
      if (!tile || !item) return;
      const src = imageOf(item);
      if (!src) return;
      const img = document.createElement("img");
      img.className = "sho-tile-thumb";
      img.src = src;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.fetchPriority = "low";
      tile.prepend(img);
    }
    const owner = window.parent && window.parent !== window &&
      window.parent.Sho1re1DataReady ? window.parent : window;
    const ready = owner.Sho1re1DataReady;
    if (!ready) return;
    Promise.resolve(ready).then(function () {
      const places = Array.isArray(owner.Sho1re1GetPlaces && owner.Sho1re1GetPlaces())
        ? owner.Sho1re1GetPlaces() : (owner.Sho1re1Places || []);
      const media = typeof owner.Sho1re1GetMediaItems === "function"
        ? owner.Sho1re1GetMediaItems() : (owner.Sho1re1MediaItems || []);
      const posts = media.filter(item => {
        const kind = String(item.contentKind || item.content_kind || item.type || "").toLowerCase();
        return kind === "post" || kind === "posts";
      });
      const videos = media.filter(item => {
        const kind = String(item.contentKind || item.content_kind || item.type || "").toLowerCase();
        return ["reel","short","shorts","video","long_form","long-form"].includes(kind);
      });
      put(root.querySelector(".tile-map"), pick(places));
      put(root.querySelector(".tile-explore"), pick(posts.length ? posts : media));
      put(root.querySelector(".tile-studio"), pick(posts.length ? posts : media));
      put(root.querySelector(".tile-media"), pick(videos.length ? videos : media));
    }).catch(function (error) {
      console.warn("Explore bento thumbnails could not be loaded:", error);
    });
  })();

  /* THREE-FINGER EDIT MODE + GRID DRAG */
  const EDIT_ORDER_KEY = "the12-explore-button-order-v1";
  const grid = root.querySelector(".navigation-grid");
  let editMode = false;
  let draggedTile = null;
  let longHoldTimer = null;
  const holdStartPoints = new Map();
  let suppressTileClickUntil = 0;

  function saveTileOrder() {
    try {
      localStorage.setItem(EDIT_ORDER_KEY, JSON.stringify(
        Array.from(grid.querySelectorAll(".nav-tile")).map(el => el.classList[1])
      ));
    } catch (_) {}
  }

  function restoreTileOrder() {
    try {
      const order = JSON.parse(localStorage.getItem(EDIT_ORDER_KEY) || "[]");
      order.forEach(cls => {
        const tile = Array.from(grid.querySelectorAll(".nav-tile"))
          .find(el => el.classList.contains(cls));
        if (tile) grid.appendChild(tile);
      });
    } catch (_) {}
  }

  function setEditMode(enabled) {
    editMode = enabled;
    root.classList.toggle("edit-mode", enabled);
    if (draggedTile) {
      draggedTile.classList.remove("is-being-dragged");
      draggedTile = null;
    }
    closeMenu();
    if (enabled) openMenu();
  }

  restoreTileOrder();

  function clearHoldTimer() {
    if (longHoldTimer) clearTimeout(longHoldTimer);
    longHoldTimer = null;
  }

  function startThreeFingerHold() {
    clearHoldTimer();
    if (holdStartPoints.size !== 3) return;
    const initial = Array.from(holdStartPoints.entries()).map(([id, p]) => [id, p.x, p.y]);
    longHoldTimer = setTimeout(() => {
      if (holdStartPoints.size !== 3) return;
      const stable = initial.every(([id, x, y]) => {
        const p = holdStartPoints.get(id);
        return p && Math.hypot(p.x - x, p.y - y) <= 10;
      });
      if (!stable) return;
      suppressTileClickUntil = Date.now() + 900;
      setEditMode(!editMode);
    }, 1000);
  }

  document.addEventListener("pointerdown", function(e) {
    if (e.pointerType !== "touch") return;
    holdStartPoints.set(e.pointerId, {x:e.clientX, y:e.clientY});
    if (holdStartPoints.size === 3) startThreeFingerHold();
    else if (holdStartPoints.size > 3) clearHoldTimer();
  }, {passive:true});

  document.addEventListener("pointermove", function(e) {
    const p = holdStartPoints.get(e.pointerId);
    if (p && Math.hypot(e.clientX-p.x, e.clientY-p.y) > 10) clearHoldTimer();
    if (!editMode || !draggedTile) return;
    e.preventDefault();
    const over = document.elementFromPoint(e.clientX,e.clientY);
    const target = over && over.closest && over.closest("#custom-explore-bar-root .nav-tile");
    if (!target || target === draggedTile || target.parentElement !== grid) return;
    const rect = target.getBoundingClientRect();
    const sameRow = e.clientY >= rect.top && e.clientY <= rect.bottom;
    const before = sameRow ? e.clientX < rect.left + rect.width/2 : e.clientY < rect.top + rect.height/2;
    grid.insertBefore(draggedTile, before ? target : target.nextSibling);
  }, {passive:false});

  function finishPointer(e) {
    holdStartPoints.delete(e.pointerId);
    if (holdStartPoints.size !== 3) clearHoldTimer();
    if (draggedTile) {
      draggedTile.classList.remove("is-being-dragged");
      draggedTile = null;
      saveTileOrder();
    }
  }
  document.addEventListener("pointerup", finishPointer, {passive:true});
  document.addEventListener("pointercancel", finishPointer, {passive:true});

  grid.addEventListener("pointerdown", function(e) {
    if (!editMode || (e.pointerType === "touch" && holdStartPoints.size === 3)) return;
    const tile = e.target.closest(".nav-tile");
    if (!tile) return;
    e.preventDefault();
    draggedTile = tile;
    tile.classList.add("is-being-dragged");
  });

  grid.addEventListener("click", function(e) {
    if (editMode || Date.now() < suppressTileClickUntil) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  /* =========================================
     OUTSIDE CLICK
  ========================================= */

  document.addEventListener(
    "click",
    function (e) {

      if (!root.contains(e.target)) {

        closeMenu();

      }

    }
  );

})();