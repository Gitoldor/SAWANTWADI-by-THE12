/* Sho1re1 menu account card — live profile from the parent app session. */
(function () {
  "use strict";

  function mountAccountDock() {
    const accountLink = document.querySelector('.list-item[href="account.html"]');
    if (!accountLink || accountLink.dataset.accountDockReady === "1") return;

    const icon = accountLink.querySelector(".feed-icon");
    const oldTitle = accountLink.querySelector(".item-title");
    if (!icon || !oldTitle) return;

    const style = document.createElement("style");
    style.textContent = `
      body { padding-bottom: calc(104px + env(safe-area-inset-bottom, 0px)) !important; }
      .menu-account-dock {
        position:fixed; left:0; right:0; bottom:0; z-index:2147483000;
        padding:10px 14px calc(10px + env(safe-area-inset-bottom, 0px));
        background:transparent;
        -webkit-backdrop-filter:none;
        backdrop-filter:none;
        border-top:0;
        box-shadow:none;
      }
      .menu-account-dock .list-item {
        display:flex; align-items:center; gap:12px;
        width:100%; min-height:68px; margin:0; padding:9px 12px;
        border:1px solid rgba(0,0,0,.07); border-radius:18px;
        background:#f5f5f5 !important; background-color:#f5f5f5 !important; color:#111; opacity:1; transform:none;
        animation:none; box-shadow:0 0 0 1px rgba(255,255,255,1), 0 3px 12px rgba(255,255,255,.95), 0 8px 22px rgba(0,0,0,.10);
        text-decoration:none; -webkit-tap-highlight-color:transparent;
      }
      .menu-account-dock .feed-icon {
        display:flex; align-items:center; justify-content:center;
        flex:0 0 48px; width:48px; height:48px; overflow:hidden;
        border-radius:14px; background:#f4f4f4;
        border:1px solid rgba(0,0,0,.06);
      }
      .menu-account-dock .feed-icon img {
        display:block; width:100%; height:100%; object-fit:cover;
        border-radius:13px;
      }
      .menu-account-dock .account-avatar-fallback {
        display:flex; align-items:center; justify-content:center;
        width:100%; height:100%; font-size:19px; font-weight:800;
        color:#111; letter-spacing:-.5px;
      }
      .menu-account-dock .account-copy {
        display:flex; flex:1 1 auto; flex-direction:column;
        justify-content:center; min-width:0; gap:4px;
      }
      .menu-account-dock .account-primary {
        display:block; overflow:hidden; text-overflow:ellipsis;
        white-space:nowrap; color:#111; font-size:13px;
        line-height:1.2; font-weight:800; letter-spacing:-.2px;
      }
      .menu-account-dock .account-secondary {
        display:block; overflow:hidden; text-overflow:ellipsis;
        white-space:nowrap; color:#777; font-size:10.5px;
        line-height:1.25; font-weight:600;
      }
      .menu-account-dock .account-chevron {
        flex:0 0 18px; width:18px; height:18px; color:#333;
      }
      .menu-account-dock .list-item:active {
        background:#ededed !important; background-color:#ededed !important; transform:scale(.99);
      }
      .menu-account-dock .list-item:focus-visible {
        outline:2px solid #aaa; outline-offset:3px;
      }
      @media(prefers-reduced-motion:reduce) {
        .menu-account-dock .list-item { transition:none!important; }
      }
    `;
    document.head.appendChild(style);

    icon.replaceChildren();
    icon.classList.add("account-avatar");
    const fallback = document.createElement("span");
    fallback.className = "account-avatar-fallback";
    fallback.textContent = "G";
    icon.appendChild(fallback);

    const copy = document.createElement("span");
    copy.className = "account-copy";
    const title = document.createElement("span");
    title.className = "account-primary";
    title.textContent = "Sign in with Google";
    const secondary = document.createElement("span");
    secondary.className = "account-secondary";
    secondary.textContent = "Your Sho1re1 account";
    copy.append(title, secondary);
    oldTitle.replaceWith(copy);

    const chevron = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    chevron.setAttribute("viewBox", "0 0 24 24");
    chevron.setAttribute("fill", "none");
    chevron.setAttribute("stroke", "currentColor");
    chevron.setAttribute("stroke-width", "1.8");
    chevron.setAttribute("stroke-linecap", "round");
    chevron.setAttribute("stroke-linejoin", "round");
    chevron.classList.add("account-chevron");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "m9 18 6-6-6-6");
    chevron.appendChild(path);
    accountLink.appendChild(chevron);

    // Give this dock button its own subtle tap haptic. Exclude it from the
    // page-wide feedback handler so one tap never produces a double vibration.
    accountLink.setAttribute("data-no-tactile-feedback", "");
    accountLink.addEventListener("pointerdown", event => {
      if (event.pointerType === "touch" && navigator.vibrate) {
        try { navigator.vibrate([400, 100, 400, 100, 400]); } catch (_) {}
      }
    }, { passive:true });
    accountLink.dataset.accountDockReady = "1";
    accountLink.setAttribute("aria-label", "Sign in with Google");
    const dock = document.createElement("div");
    dock.className = "menu-account-dock";
    dock.setAttribute("role", "navigation");
    dock.setAttribute("aria-label", "Account");
    dock.appendChild(accountLink);
    document.documentElement.appendChild(dock);

    function getParentWindow() {
      try { return window.parent && window.parent !== window ? window.parent : window; }
      catch (_) { return window; }
    }

    function readUser() {
      const host = getParentWindow();
      try {
        if (host.Sho1re1Auth && typeof host.Sho1re1Auth.getUser === "function") {
          return host.Sho1re1Auth.getUser();
        }
      } catch (_) {}
      try {
        const raw = host.localStorage.getItem("sho1re1_google_profile_v1");
        const user = raw ? JSON.parse(raw) : null;
        return user && user.sub ? user : null;
      } catch (_) { return null; }
    }

    function paint(user) {
      const signedIn = !!(user && user.email);
      const displayName = signedIn
        ? (user.displayName || user.googleName || "Google account")
        : "Sign in with Google";
      title.textContent = displayName;
      secondary.textContent = signedIn ? user.email : "Your Sho1re1 account";
      icon.replaceChildren();

      if (signedIn && typeof user.picture === "string" && user.picture.trim()) {
        const img = document.createElement("img");
        img.alt = "";
        img.referrerPolicy = "no-referrer";
        img.loading = "lazy";
        img.src = user.picture;
        img.addEventListener("error", () => {
          if (img.parentNode) img.remove();
          const letter = document.createElement("span");
          letter.className = "account-avatar-fallback";
          letter.textContent = (displayName || user.email || "G").trim().charAt(0).toUpperCase();
          icon.appendChild(letter);
        }, { once:true });
        icon.appendChild(img);
      } else {
        const letter = document.createElement("span");
        letter.className = "account-avatar-fallback";
        letter.textContent = signedIn
          ? (displayName || user.email || "G").trim().charAt(0).toUpperCase()
          : "G";
        icon.appendChild(letter);
      }

      accountLink.setAttribute("aria-label", signedIn
        ? "Google account for " + user.email
        : "Sign in with Google");
    }

    function connect() {
      const host = getParentWindow();
      paint(readUser());
      try {
        const auth = host.Sho1re1Auth;
        if (auth && typeof auth.onChange === "function" && !accountLink.dataset.authBound) {
          auth.onChange(paint);
          accountLink.dataset.authBound = "1";
        }
      } catch (_) {}
    }

    connect();
    window.addEventListener("focus", connect);
    window.addEventListener("pageshow", connect);
    try {
      const host = getParentWindow();
      host.addEventListener("sho1re1:authchange", event => {
        paint(event.detail && event.detail.user ? event.detail.user : readUser());
      });
      host.addEventListener("storage", event => {
        if (event.key === "sho1re1_google_profile_v1") connect();
      });
    } catch (_) {}

    // The parent auth script is deferred; wait briefly for its API to appear.
    let attempts = 0;
    const retry = () => {
      connect();
      if (attempts++ < 40 && !accountLink.dataset.authBound) {
        window.setTimeout(retry, 250);
      }
    };
    if (!accountLink.dataset.authBound) window.setTimeout(retry, 0);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountAccountDock, { once:true });
  } else {
    mountAccountDock();
  }
})();