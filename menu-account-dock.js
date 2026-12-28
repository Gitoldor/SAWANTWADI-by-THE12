/* Sho1re1 menu account card — live profile from the parent app session. */
(function () {
  "use strict";

  function mountAccountDock() {
    // The account dock belongs only to the normal menu, never the menu editor.
    if (new URLSearchParams(location.search).get("menuUiEdit") === "1") return;
    const accountLink = document.querySelector('.list-item[href="account.html"]');
    if (!accountLink || accountLink.dataset.accountDockReady === "1") return;

    const icon = accountLink.querySelector(".feed-icon");
    const oldTitle = accountLink.querySelector(".item-title");
    if (!icon || !oldTitle) return;

    const style = document.createElement("style");
    style.textContent = `
      body { padding-bottom: calc(112px + env(safe-area-inset-bottom, 0px)) !important; }
      .menu-account-dock { position:fixed !important; left:0 !important; right:0 !important; bottom:0 !important; z-index:2147483000 !important; width:100% !important; max-width:560px !important; margin:0 auto !important; padding:8px 26px calc(12px + env(safe-area-inset-bottom, 0px)) !important; background:transparent !important; border:0 !important; box-shadow:none !important; box-sizing:border-box !important; display:block !important; overflow:visible !important; }
      .menu-account-dock .list-item { display:flex !important; align-items:center !important; gap:16px !important; width:100% !important; min-width:0 !important; height:88px !important; min-height:88px !important; margin:0 !important; padding:10px 16px !important; box-sizing:border-box !important; border:1px solid rgba(0,0,0,.08) !important; border-radius:24px !important; background:#f5f5f5 !important; color:#111 !important; opacity:1 !important; transform:none !important; animation:none !important; overflow:hidden !important; box-shadow:0 0 0 1px rgba(255,255,255,.95), 0 8px 28px rgba(0,0,0,.08) !important; text-decoration:none !important; -webkit-tap-highlight-color:transparent; }
      .menu-account-dock .feed-icon { display:flex !important; align-items:center !important; justify-content:center !important; flex:0 0 62px !important; width:62px !important; height:62px !important; min-width:62px !important; min-height:62px !important; max-width:62px !important; max-height:62px !important; padding:0 !important; margin:0 !important; overflow:hidden !important; border-radius:24px !important; background:#e9e9e9 !important; border:0 !important; }
      .menu-account-dock .feed-icon img { display:block !important; width:100% !important; height:100% !important; max-width:none !important; object-fit:cover !important; border-radius:24px !important; }
      .menu-account-dock .account-avatar-fallback { display:flex; align-items:center; justify-content:center; width:100%; height:100%; font-size:30px; font-weight:800; color:#111; letter-spacing:-.5px; }
      .menu-account-dock .account-copy { display:flex !important; flex:1 1 auto !important; flex-direction:column !important; justify-content:center !important; min-width:0 !important; gap:7px !important; }
      .menu-account-dock .account-primary { display:block !important; overflow:hidden !important; text-overflow:ellipsis !important; white-space:nowrap !important; color:#111 !important; font-size:16px !important; line-height:1.2 !important; font-weight:800 !important; letter-spacing:-.3px !important; }
      .menu-account-dock .account-secondary { display:block !important; overflow:hidden !important; text-overflow:ellipsis !important; white-space:nowrap !important; color:#777 !important; font-size:12px !important; line-height:1.25 !important; font-weight:600 !important; }
      .menu-account-dock .account-chevron { flex:0 0 22px !important; width:22px !important; height:22px !important; color:#333 !important; }
      .menu-account-dock .list-item:active { background:#ededed !important; transform:scale(.99) !important; }
      .menu-account-dock .list-item:focus-visible { outline:2px solid #aaa; outline-offset:3px; }
      @media(max-width:380px) { .menu-account-dock { padding-left:16px !important; padding-right:16px !important; } .menu-account-dock .list-item { gap:12px !important; padding:9px 12px !important; } .menu-account-dock .feed-icon { flex-basis:56px !important; width:56px !important; height:56px !important; min-width:56px !important; min-height:56px !important; } .menu-account-dock .account-primary { font-size:15px !important; } .menu-account-dock .account-secondary { font-size:11px !important; } }
      @media(prefers-reduced-motion:reduce) { .menu-account-dock .list-item { transition:none!important; } }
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
        try { navigator.vibrate(30); } catch (_) {}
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

    const PROFILE_CACHE_PREFIX = "sho1re1_profile_cache_v1:";
    const PROFILE_CACHE_V2_PREFIX = "sho1re1_profile_cache_v2:";
    const PROFILE_CACHE_V3_PREFIX = "sho1re1_profile_cache_v3:";
    function readCachedProfile(email) {
      const normalized = String(email || "").trim().toLowerCase();
      if (!normalized) return null;
      const host = getParentWindow();
      try {
        const shared = host.Sho1re1Profiles && typeof host.Sho1re1Profiles.read === "function"
          ? host.Sho1re1Profiles.read(normalized) : null;
        if (shared && (shared.name || shared.pfp)) return shared;
      } catch (_) {}
      const storage = hostStorage();
      for (const prefix of [PROFILE_CACHE_V3_PREFIX, PROFILE_CACHE_V2_PREFIX, PROFILE_CACHE_PREFIX]) {
        try {
          const raw = storage.getItem(prefix + normalized);
          if (!raw) continue;
          const profile = JSON.parse(raw);
          if (profile && typeof profile === "object" && (String(profile.name || "").trim() || String(profile.pfp || "").trim())) return profile;
        } catch (_) {}
      }
      return null;
    }
    function hostStorage() {
      try { return getParentWindow().localStorage; } catch (_) { return localStorage; }
    }

    function paint(user) {
      const signedIn = !!(user && user.email);
      const cachedProfile = signedIn ? readCachedProfile(user.email) : null;
      const displayName = signedIn
        ? (cachedProfile && cachedProfile.name || user.displayName || user.googleName || "Google account")
        : "Sign in with Google";
      const profilePicture = signedIn
        ? (cachedProfile && cachedProfile.pfp || user.picture || "")
        : "";
      title.textContent = displayName;
      secondary.textContent = signedIn ? user.email : "Your Sho1re1 account";
      icon.replaceChildren();

      if (signedIn && typeof profilePicture === "string" && profilePicture.trim()) {
        const img = document.createElement("img");
        img.alt = "";
        img.referrerPolicy = "no-referrer";
        img.loading = "lazy";
        img.src = profilePicture;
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
        if (event.key === "sho1re1_google_profile_v1" ||
            (event.key && (event.key.startsWith(PROFILE_CACHE_V3_PREFIX) ||
              event.key.startsWith(PROFILE_CACHE_V2_PREFIX) ||
              event.key.startsWith(PROFILE_CACHE_PREFIX)))) connect();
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