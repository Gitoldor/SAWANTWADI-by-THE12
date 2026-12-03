/* Fixed account dock with live Google identity from the parent app session. */
(function () {
  "use strict";

  function mountAccountDock() {
    const accountLink = document.querySelector('.list-item[href="account.html"]');
    if (!accountLink || accountLink.dataset.fixedDocked === "true") return;

    const dock = document.createElement("div");
    dock.className = "menu-account-dock";
    dock.setAttribute("role", "navigation");
    dock.setAttribute("aria-label", "Google account");

    const style = document.createElement("style");
    style.textContent = `
      body { padding-bottom: calc(112px + env(safe-area-inset-bottom, 0px)) !important; }
      .menu-account-dock {
        position:fixed; left:0; right:0; bottom:0; z-index:2147483000;
        padding:10px 16px calc(10px + env(safe-area-inset-bottom, 0px));
        background:rgba(252,252,252,.94);
        -webkit-backdrop-filter:blur(18px) saturate(1.35);
        backdrop-filter:blur(18px) saturate(1.35);
        border-top:1px solid rgba(0,0,0,.07);
        box-shadow:0 -8px 24px rgba(0,0,0,.06);
      }
      .menu-account-dock .list-item {
        min-height:66px; margin:0; padding:7px 10px; border-radius:17px;
        background:rgba(255,255,255,.97); opacity:1; transform:none;
        animation:none; box-shadow:0 2px 12px rgba(0,0,0,.045);
      }
      .menu-account-dock .feed-icon {
        width:46px;height:46px;overflow:hidden;border-radius:50%;
        background:#f0f1f3;border:1px solid rgba(0,0,0,.06);
      }
      .menu-account-dock .feed-icon img {
        width:100%;height:100%;display:block;object-fit:cover;border-radius:13px;
      }
      .menu-account-dock .account-copy { min-width:0;display:flex;flex-direction:column;gap:4px; }
      .menu-account-dock .account-primary {
        display:block;max-width:calc(70vw - 112px);overflow:hidden;text-overflow:ellipsis;
        white-space:nowrap;font-size:14px;font-weight:750;letter-spacing:-.2px;color:#111;
      }
      .menu-account-dock .account-secondary {
        display:block;max-width:calc(70vw - 112px);overflow:hidden;text-overflow:ellipsis;
        white-space:nowrap;font-size:11px;font-weight:550;color:#858991;
      }
      .menu-account-dock .account-check {
        margin-left:auto;flex:none;color:#26965b;font-size:11px;font-weight:750;
      }
      .menu-account-dock .list-item:active { background:#f1f1f1; }
      @media(prefers-reduced-motion:reduce){.menu-account-dock .list-item{transition:none!important}}
    `;
    document.head.appendChild(style);

    const icon = accountLink.querySelector(".feed-icon");
    const title = accountLink.querySelector(".item-title");
    if (!icon || !title) return;

    icon.innerHTML = '<span class="account-avatar-fallback" aria-hidden="true" style="font-size:19px;font-weight:800;color:#42464d">G</span>';
    title.textContent = "Sign in with Google";
    title.classList.add("account-primary");
    const copy = document.createElement("span");
    copy.className = "account-copy";
    title.replaceWith(copy);
    copy.appendChild(title);
    const secondary = document.createElement("span");
    secondary.className = "account-secondary";
    secondary.textContent = "Your Sho1re1 account";
    copy.appendChild(secondary);
    const check = document.createElement("span");
    check.className = "account-check";
    accountLink.appendChild(check);

    accountLink.dataset.fixedDocked = "true";
    dock.appendChild(accountLink);
    document.documentElement.appendChild(dock);

    function readAuth() {
      try {
        return (window.parent && window.parent.Sho1re1Auth) || window.Sho1re1Auth || null;
      } catch (_) { return window.Sho1re1Auth || null; }
    }
    function paint(user) {
      const signedIn = !!(user && user.email);
      title.textContent = signedIn
        ? (user.displayName || user.googleName || "Google account")
        : "Sign in with Google";
      secondary.textContent = signedIn ? user.email : "Your Sho1re1 account";
      check.textContent = signedIn ? "✓ CONNECTED" : "";
      icon.replaceChildren();
      if (signedIn && user.picture) {
        const img = document.createElement("img");
        img.src = user.picture;
        img.alt = "";
        img.referrerPolicy = "no-referrer";
        img.onerror = () => {
          img.remove();
          const fallback = document.createElement("span");
          fallback.textContent = (user.displayName || user.googleName || user.email || "G").slice(0,1).toUpperCase();
          fallback.style.cssText = "font-size:19px;font-weight:800;color:#42464d";
          icon.appendChild(fallback);
        };
        icon.appendChild(img);
      } else {
        const fallback = document.createElement("span");
        fallback.textContent = signedIn
          ? (user.displayName || user.googleName || user.email || "G").slice(0,1).toUpperCase()
          : "G";
        fallback.style.cssText = "font-size:19px;font-weight:800;color:#42464d";
        icon.appendChild(fallback);
      }
      accountLink.setAttribute("aria-label", signedIn
        ? "Google account: " + user.email
        : "Sign in with Google");
    }
    function connect() {
      const auth = readAuth();
      if (!auth) return false;
      try {
        paint(auth.getUser ? auth.getUser() : null);
        if (auth.onChange && !accountLink.dataset.authBound) {
          auth.onChange(paint);
          accountLink.dataset.authBound = "true";
        }
        return true;
      } catch (_) { return false; }
    }
    connect();
    window.addEventListener("focus", connect);
    window.addEventListener("pageshow", connect);
    try {
      if (window.parent && window.parent !== window) {
        window.parent.addEventListener("sho1re1:authchange", event => {
          paint(event.detail && event.detail.user || null);
          connect();
        });
      }
    } catch (_) {}
    // The parent auth script is deferred; retry briefly until it exposes its API.
    let attempts = 0;
    const retry = () => {
      if (connect() || ++attempts >= 40) return;
      setTimeout(retry, 250);
    };
    if (!readAuth()) setTimeout(retry, 0);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountAccountDock, { once:true });
  } else {
    mountAccountDock();
  }
})();
