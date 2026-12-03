/* Fixed Login / Account action for the Sawantwadi menu.
   Moves the existing link out of the scrolling list without changing its URL or auth flow. */
(function () {
  "use strict";

  function mountAccountDock() {
    const accountLink = document.querySelector(
      '.list-item[href="account.html"]'
    );
    if (!accountLink || accountLink.dataset.fixedDocked === "true") return;

    const dock = document.createElement("div");
    dock.className = "menu-account-dock";
    dock.setAttribute("role", "navigation");
    dock.setAttribute("aria-label", "Account");

    const style = document.createElement("style");
    style.textContent = `
      body {
        padding-bottom: calc(112px + env(safe-area-inset-bottom, 0px)) !important;
      }
      .menu-account-dock {
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 2147483000;
        padding: 10px 16px calc(10px + env(safe-area-inset-bottom, 0px));
        background: rgba(252, 252, 252, .94);
        -webkit-backdrop-filter: blur(18px) saturate(1.35);
        backdrop-filter: blur(18px) saturate(1.35);
        border-top: 1px solid rgba(0, 0, 0, .07);
        box-shadow: 0 -8px 24px rgba(0, 0, 0, .06);
      }
      .menu-account-dock .list-item {
        min-height: 58px;
        margin: 0;
        padding: 6px 10px;
        border-radius: 16px;
        background: rgba(255, 255, 255, .96);
        opacity: 1;
        transform: none;
        animation: none;
        box-shadow: 0 2px 12px rgba(0, 0, 0, .045);
      }
      .menu-account-dock .list-item:active {
        background: #f1f1f1;
      }
      @media (prefers-reduced-motion: reduce) {
        .menu-account-dock .list-item { transition: none !important; }
      }
    `;
    document.head.appendChild(style);

    accountLink.dataset.fixedDocked = "true";
    dock.appendChild(accountLink);
    document.documentElement.appendChild(dock);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountAccountDock, { once: true });
  } else {
    mountAccountDock();
  }
})();
