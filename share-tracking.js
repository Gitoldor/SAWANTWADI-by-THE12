/* Sho1re1 shared-link activity. Lightweight, read-only tracking. */
(() => {
  "use strict";
  if (window.Sho1re1ShareTracking) return;

  const API = "https://sawantwadi-read-api.onrender.com";
  const SHARE_PARAM = "share_id";
  let visitPromise = null;

  async function authPayload(allowSessionRefresh = true) {
    const auth = window.Sho1re1Auth;
    const user = auth && auth.getUser ? auth.getUser() : null;
    if (!user) return {};
    let sessionToken = "";
    let credential = "";
    try {
      sessionToken = auth.getSessionToken ? auth.getSessionToken() : "";
      if (!sessionToken && allowSessionRefresh && typeof auth.ensureSessionToken === "function") {
        sessionToken = await auth.ensureSessionToken();
      }
      if (!sessionToken && allowSessionRefresh && auth.getCredential) credential = auth.getCredential() || "";
    } catch (_) {}
    const payload = {};
    if (sessionToken) payload.sessionToken = sessionToken;
    else if (credential) payload.credential = credential;
    if (user.displayName || user.googleName) payload.visitorName = String(user.displayName || user.googleName).slice(0, 48);
    if (user.picture) payload.visitorPhoto = user.picture;
    return payload;
  }

  async function post(body) {
    const response = await fetch(API + "/share-activity", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.error || "Share activity unavailable");
    return data;
  }

  async function createShareLink(options) {
    const original = options && options.url ? String(options.url) : "";
    if (!original) return original;
    try {
      const auth = await authPayload();
      if (!auth.sessionToken && !auth.credential) return original;
      const data = await post({
        ...auth,
        action: "create",
        contentType: options.contentType,
        contentId: String(options.contentId || ""),
        title: String(options.title || "Shared item").slice(0, 200),
        image: String(options.image || "").slice(0, 1500)
      });
      const url = new URL(original, location.href);
      url.searchParams.set(SHARE_PARAM, data.shareId);
      return url.toString();
    } catch (error) {
      console.warn("Sho1re1 share tracking unavailable; sharing the normal link.", error);
      return original;
    }
  }

  function recordCurrentVisit() {
    if (visitPromise) return visitPromise;
    const shareId = new URLSearchParams(location.search).get(SHARE_PARAM);
    if (!shareId) return Promise.resolve(null);
    visitPromise = (async () => {
      try {
        const auth = await authPayload(false);
        return await post({ ...auth, action: "visit", shareId });
      } catch (error) {
        console.warn("Sho1re1 could not record this share open.", error);
        return null;
      }
    })();
    return visitPromise;
  }

  async function request(action, extra) {
    const auth = await authPayload();
    if (!auth.sessionToken && !auth.credential) throw new Error("Sign in to view shared activity.");
    return post({ ...auth, action, ...(extra || {}) });
  }

  window.Sho1re1ShareTracking = {
    createShareLink,
    recordCurrentVisit,
    list: () => request("list"),
    detail: visitorEmail => request("detail", { visitorEmail })
  };

  // This script is loaded after google-login.js on map and saved pages.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", recordCurrentVisit, { once: true });
  } else {
    recordCurrentVisit();
  }
})();
