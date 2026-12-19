(function () {
  "use strict";

  const API = "https://sho1re1-payments.onrender.com";
  const DONE_PREFIX = "sho1re1_app_open_reward_v1:";
  const STYLE_ID = "sho1re1-open-reward-style";
  let inFlightEmail = "";

  function signedInUser() {
    try {
      const auth = window.Sho1re1Auth;
      return auth && typeof auth.getUser === "function" ? auth.getUser() : null;
    } catch (_) {
      return null;
    }
  }

  function showRewardToast(remainingToday) {
    const old = document.getElementById("sho1re1-open-reward-toast");
    if (old) old.remove();

    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = `
        #sho1re1-open-reward-toast {
          position: fixed;
          z-index: 2147483000;
          top: calc(env(safe-area-inset-top, 0px) + 16px);
          left: 50%;
          display: flex;
          align-items: center;
          gap: 11px;
          width: max-content;
          max-width: calc(100vw - 32px);
          padding: 11px 16px 11px 11px;
          border: 1px solid rgba(0,0,0,.06);
          border-radius: 18px;
          background: rgba(255,255,255,.96);
          color: #111;
          box-shadow: 0 12px 36px rgba(0,0,0,.18);
          font-family: Inter, system-ui, sans-serif;
          opacity: 0;
          transform: translate(-50%, -12px) scale(.97);
          animation: shoOpenRewardIn .32s cubic-bezier(.2,.8,.2,1) forwards;
          pointer-events: none;
        }
        #sho1re1-open-reward-toast .sho-open-reward-mark {
          display: grid;
          place-items: center;
          width: 34px;
          height: 34px;
          flex: 0 0 34px;
          border-radius: 12px;
          background: #111;
          color: #fff;
          font-size: 16px;
          font-weight: 700;
        }
        #sho1re1-open-reward-toast strong {
          display: block;
          font-size: 14px;
          line-height: 1.25;
          font-weight: 700;
        }
        #sho1re1-open-reward-toast small {
          display: block;
          margin-top: 2px;
          color: #777;
          font-size: 11px;
          line-height: 1.3;
          font-weight: 500;
        }
        @keyframes shoOpenRewardIn {
          to { opacity: 1; transform: translate(-50%, 0) scale(1); }
        }
        @media (prefers-reduced-motion: reduce) {
          #sho1re1-open-reward-toast { animation: none; opacity: 1; transform: translate(-50%, 0); }
        }
      `;
      document.head.appendChild(style);
    }

    const toast = document.createElement("div");
    toast.id = "sho1re1-open-reward-toast";
    toast.setAttribute("role", "status");
    const mark = document.createElement("span");
    mark.className = "sho-open-reward-mark";
    mark.textContent = "S";
    const copy = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = "+10 S-Coins";
    const detail = document.createElement("small");
    detail.textContent = remainingToday > 0
      ? "App opening bonus · " + remainingToday + " left today"
      : "You've collected all 10 opening bonuses today";
    copy.append(title, detail);
    toast.append(mark, copy);
    document.body.appendChild(toast);

    window.setTimeout(() => {
      toast.style.transition = "opacity .22s ease, transform .22s ease";
      toast.style.opacity = "0";
      toast.style.transform = "translate(-50%, -8px) scale(.98)";
      window.setTimeout(() => toast.remove(), 240);
    }, 3600);
  }

  async function claimForThisLaunch() {
    const user = signedInUser();
    if (!user || !user.email) return;

    const email = String(user.email).trim().toLowerCase();
    if (!email || inFlightEmail === email) return;

    const marker = DONE_PREFIX + email;
    try {
      if (sessionStorage.getItem(marker) === "1") return;
    } catch (_) {}

    inFlightEmail = email;
    try {
      const auth = window.Sho1re1Auth;
      let sessionToken = auth && auth.getSessionToken ? auth.getSessionToken() : "";
      if (!sessionToken && auth && typeof auth.ensureSessionToken === "function") {
        sessionToken = await auth.ensureSessionToken();
      }
      if (!sessionToken) return;

      const response = await fetch(API + "/api/coins/app-open", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({
          email: email,
          sub: user.sub || "",
          name: user.displayName || user.googleName || "",
          sessionToken: sessionToken
        }),
        cache: "no-store"
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success !== true) {
        throw new Error(result.error || "Opening bonus could not be checked.");
      }

      try { sessionStorage.setItem(marker, "1"); } catch (_) {}
      if (result.awarded) {
        showRewardToast(Math.max(0, Number(result.remainingToday) || 0));
        window.dispatchEvent(new CustomEvent("sho1re1:appopenreward", { detail: result }));
      }
    } catch (error) {
      console.warn("Sho1re1 app-open reward was not claimed:", error);
    } finally {
      inFlightEmail = "";
    }
  }

  window.addEventListener("sho1re1:authchange", claimForThisLaunch);
  window.addEventListener("pageshow", claimForThisLaunch);
  window.addEventListener("online", claimForThisLaunch);
  window.addEventListener("focus", claimForThisLaunch);

  // google-login.js runs before this deferred script, so also check the
  // saved account immediately rather than waiting for another auth event.
  claimForThisLaunch();
})();
