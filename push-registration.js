(function () {
  "use strict";
  if (window.__Sho1re1PushSetupBooted) return;
  window.__Sho1re1PushSetupBooted = true;

  const API = "https://sho1re1-payments.onrender.com";
  const PREF_KEY = "sho1re1_dots_push_enabled_v1";
  const OPTOUT_KEY = "sho1re1_push_optout_v1";
  const DISMISS_KEY = "sho1re1_push_prompt_dismissed_until_v1";
  let busy = false;
  let banner = null;
  let messageNode = null;
  let enableButton = null;

  function getAuth() {
    return window.Sho1re1Auth || null;
  }

  function getUser() {
    try {
      const auth = getAuth();
      const current = auth && typeof auth.getUser === "function" ? auth.getUser() : null;
      if (current && current.email) return current;
      const cached = JSON.parse(localStorage.getItem("sho1re1_google_profile_v1") || "null");
      return cached && cached.email ? cached : null;
    } catch (_) {
      return null;
    }
  }

  async function getSessionToken() {
    const auth = getAuth();
    if (!auth) throw new Error("Your sign-in is still loading.");
    let value = auth.getSessionToken ? auth.getSessionToken() : "";
    if (!value && typeof auth.ensureSessionToken === "function") {
      value = await auth.ensureSessionToken();
    }
    if (!value) throw new Error("Please sign in again to enable alerts.");
    return value;
  }

  async function authBody(user) {
    const auth = getAuth();
    let credential = "";
    try {
      credential = auth && typeof auth.getCredential === "function" ? auth.getCredential() : "";
    } catch (_) {}
    return {
      email: String(user.email).trim().toLowerCase(),
      sub: user.sub || "",
      name: user.displayName || user.googleName || user.name || "",
      sessionToken: await getSessionToken(),
      credential: credential || undefined
    };
  }

  function decodePublicKey(value) {
    const padded = value + "=".repeat((4 - value.length % 4) % 4);
    const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(raw, character => character.charCodeAt(0));
  }

  async function getPublicKey() {
    const response = await fetch(API + "/api/dots/push/public-key", {
      headers: { "Accept": "application/json" },
      cache: "no-store"
    });
    const data = await response.json();
    if (!response.ok || !data.success || !data.publicKey) {
      throw new Error(data.error || "Push alerts are not configured.");
    }
    return decodePublicKey(data.publicKey);
  }

  async function getPushRegistration() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      throw new Error("This browser does not support push alerts.");
    }
    let registration = await navigator.serviceWorker.getRegistration("/");
    if (!registration) {
      registration = await navigator.serviceWorker.register("/dots-push-sw.js", {
        scope: "/",
        updateViaCache: "none"
      });
    }
    try { await registration.update(); } catch (_) {}
    await navigator.serviceWorker.ready;
    registration = await navigator.serviceWorker.getRegistration("/") || registration;
    try {
      const prefs = JSON.parse(localStorage.getItem("sho1re1_notification_preferences_v1") || "{}");
      if (registration.active) registration.active.postMessage({ type:"sho1re1-notification-preferences", preferences:prefs });
    } catch (_) {}
    return registration;
  }

  async function isRegisteredOnServer(user) {
    const response = await fetch(API + "/api/dots/push/status", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(await authBody(user)),
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.error || "Could not check alert connection.");
    return data.enabled === true;
  }

  async function syncSubscription(user, forceRenew) {
    if (!("Notification" in window) || Notification.permission !== "granted") {
      throw new Error("Allow notifications to continue.");
    }
    const registration = await getPushRegistration();
    let subscription = await registration.pushManager.getSubscription();
    if (forceRenew && subscription) {
      try { await subscription.unsubscribe(); } catch (_) {}
      subscription = null;
    }
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: await getPublicKey()
      });
    }
    const response = await fetch(API + "/api/dots/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({
        ...await authBody(user),
        subscription: subscription.toJSON()
      }),
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) {
      throw new Error(data.error || "This device could not be connected to push alerts.");
    }
    localStorage.setItem(PREF_KEY, "1");
    return true;
  }

  function removeBanner() {
    if (banner) banner.remove();
    banner = null;
    messageNode = null;
    enableButton = null;
  }

  function createBanner() {
    if (banner || !document.body) return;
    const styleId = "sho1re1-push-setup-style";
    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = `
        .sw12-push-setup{position:fixed;z-index:2147483000;left:50%;bottom:calc(88px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(420px,calc(100vw - 28px));padding:14px 15px;border:1px solid #e7e7e7;border-radius:19px;background:#fff;color:#111;box-shadow:0 12px 38px #0002;font:14px/1.35 Inter,system-ui,sans-serif;display:flex;align-items:center;gap:12px}
        .sw12-push-copy{min-width:0;flex:1}.sw12-push-title{font-weight:750;font-size:14px;margin-bottom:3px}.sw12-push-message{font-size:12px;color:#555}.sw12-push-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}
        .sw12-push-enable{border:0;border-radius:12px;background:#111;color:#fff;padding:10px 13px;font:650 12px Inter,system-ui,sans-serif}.sw12-push-dismiss{border:0;background:transparent;color:#555;padding:7px 2px;font:600 11px Inter,system-ui,sans-serif}
        .sw12-push-enable:disabled{opacity:.55}
        @media(prefers-reduced-motion:no-preference){.sw12-push-setup{animation:sw12pushin .25s ease-out both}@keyframes sw12pushin{from{opacity:0;translate:0 8px}to{opacity:1;translate:0 0}}}
      `;
      document.head.appendChild(style);
    }
    banner = document.createElement("section");
    banner.className = "sw12-push-setup";
    banner.setAttribute("aria-label", "Follower notification setup");
    const copy = document.createElement("div");
    copy.className = "sw12-push-copy";
    const title = document.createElement("div");
    title.className = "sw12-push-title";
    title.textContent = "Follower alerts";
    messageNode = document.createElement("div");
    messageNode.className = "sw12-push-message";
    messageNode.textContent = "Know when someone follows you, even while the app is closed.";
    copy.append(title, messageNode);
    const actions = document.createElement("div");
    actions.className = "sw12-push-actions";
    enableButton = document.createElement("button");
    enableButton.type = "button";
    enableButton.className = "sw12-push-enable";
    enableButton.textContent = Notification.permission === "granted" ? "Connect" : "Enable";
    enableButton.addEventListener("click", enableFromGesture);
    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "sw12-push-dismiss";
    dismiss.textContent = "Not now";
    dismiss.addEventListener("click", () => {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + 12 * 60 * 60 * 1000));
      removeBanner();
    });
    actions.append(enableButton, dismiss);
    banner.append(copy, actions);
    document.body.appendChild(banner);
  }

  async function enableFromGesture() {
    if (busy) return;
    busy = true;
    if (enableButton) {
      enableButton.disabled = true;
      enableButton.textContent = "Please wait";
    }
    try {
      if (!("Notification" in window)) throw new Error("Push notifications are not supported here.");
      if (Notification.permission === "denied") {
        throw new Error("Notifications are blocked in browser settings. Allow them for Sawantwadi first.");
      }
      if (Notification.permission !== "granted") {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") throw new Error("Notification permission was not granted.");
      }
      const user = getUser();
      if (!user || !user.email) throw new Error("Sign in with Google first.");
      await syncSubscription(user, true);
      localStorage.removeItem(OPTOUT_KEY);
      removeBanner();
    } catch (error) {
      if (messageNode) messageNode.textContent = error && error.message ? error.message : "Alerts could not be enabled. Try again.";
      if (enableButton) {
        enableButton.disabled = false;
        enableButton.textContent = Notification.permission === "granted" ? "Retry" : "Enable";
      }
    } finally {
      busy = false;
    }
  }

  async function boot() {
    if (busy) return;
    const user = getUser();
    if (!user || !user.email) {
      removeBanner();
      return;
    }
    if (!("Notification" in window) || !("PushManager" in window) || !("serviceWorker" in navigator)) return;
    if (localStorage.getItem(OPTOUT_KEY) === "1") {
      removeBanner();
      return;
    }
    if (Notification.permission === "granted") {
      if (busy) return;
      busy = true;
      try {
        let serverHasSubscription = null;
        try {
          serverHasSubscription = await isRegisteredOnServer(user);
        } catch (statusError) {
          console.warn("Sawantwadi push connection check failed:", statusError && statusError.message ? statusError.message : statusError);
        }
        await syncSubscription(user, serverHasSubscription === false);
        removeBanner();
      } catch (error) {
        console.warn("Sawantwadi push subscription sync failed:", error && error.message ? error.message : error);
        createBanner();
        if (messageNode) messageNode.textContent = "Alerts need reconnecting. Tap Connect to retry.";
        if (enableButton) enableButton.textContent = "Connect";
      } finally {
        busy = false;
      }
      return;
    }
    if (Notification.permission === "default") {
      const dismissedUntil = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (dismissedUntil > Date.now()) return;
      createBanner();
    }
  }

  window.addEventListener("sho1re1:authchange", boot);
  window.addEventListener("sho1re1:credential", boot);
  window.addEventListener("pageshow", boot);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
