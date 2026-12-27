/* Sho1re1 PRO — single shared membership checker for every paid feature. */
(function (root) {
  "use strict";
  if (root.Sho1re1Pro) return;

  const API = "https://sawantwadi-read-api.onrender.com/pro-status";
  const CACHE_MS = 10000;
  let cached = null;
  let cachedPlanId = null;
  let cachedFeatures = [];
  let cachedExpiresAt = 0;
  let expiryTimer = null;
  let cachedIdentity = null;
  let checkedAt = 0;
  let pending = null;
  let pendingIdentity = null;
  const listeners = new Set();

  function authContext() {
    try {
      if (root.Sho1re1Auth) return { auth: root.Sho1re1Auth, storage: root.localStorage };
      if (root.parent && root.parent !== root && root.parent.Sho1re1Auth) {
        return { auth: root.parent.Sho1re1Auth, storage: root.parent.localStorage };
      }
    } catch (_) {}
    return { auth: null, storage: root.localStorage };
  }

  function getUser(ctx) {
    try {
      const user = ctx.auth && ctx.auth.getUser && ctx.auth.getUser();
      if (user && user.email) return user;
    } catch (_) {}
    try {
      const user = JSON.parse(ctx.storage.getItem("sho1re1_google_profile_v1") || "null");
      return user && user.email ? user : null;
    } catch (_) { return null; }
  }

  function currentIdentity() {
    const ctx = authContext();
    const user = getUser(ctx);
    return user && user.email ? String(user.sub || user.email).trim().toLowerCase() : null;
  }

  function scheduleExpiryCheck() {
    if (expiryTimer) root.clearTimeout(expiryTimer);
    expiryTimer = null;
    if (!cached || !cachedExpiresAt) return;
    const remaining = cachedExpiresAt - Date.now();
    if (remaining <= 0) {
      check(true);
      return;
    }
    expiryTimer = root.setTimeout(function () {
      if (Date.now() < cachedExpiresAt) scheduleExpiryCheck();
      else check(true);
    }, Math.min(remaining + 500, 2147480000));
  }

  function publish(active, planId, identity, features, expiresAt) {
    cached = active === true;
    cachedPlanId = cached ? (typeof planId === "string" ? planId : null) : null;
    cachedFeatures = cached && Array.isArray(features) ? features.map(String) : [];
    cachedExpiresAt = cached && expiresAt ? Date.parse(expiresAt) || 0 : 0;
    cachedIdentity = identity || null;
    checkedAt = Date.now();
    try {
      const user = getUser(authContext());
      if (user && user.email) {
        root.localStorage.setItem("sho1re1_verified_membership_v1", JSON.stringify({
          email: String(user.email).trim().toLowerCase(),
          planId: cachedPlanId,
          active: cached === true,
          expiresAt: expiresAt || null,
          checkedAt: checkedAt
        }));
      } else {
        root.localStorage.removeItem("sho1re1_verified_membership_v1");
      }
    } catch (_) {}
    scheduleExpiryCheck();
    listeners.forEach(function (fn) { try { fn(cached); } catch (_) {} });
    try { root.dispatchEvent(new CustomEvent("sho1re1:prochange", { detail: { active: cached } })); } catch (_) {}
    return cached;
  }

  function check(force) {
    const ctx = authContext();
    const user = getUser(ctx);
    const identity = user && user.email ? String(user.sub || user.email).trim().toLowerCase() : null;
    if (pending) {
      if (pendingIdentity === identity) return pending;
      return pending.then(function () { return check(true); }, function () { return check(true); });
    }
    if (!force && cached !== null && cachedIdentity === identity && Date.now() - checkedAt < CACHE_MS) {
      return Promise.resolve(cached);
    }
    if (!user) return Promise.resolve(publish(false, null, null));

    let sessionToken = "";
    try { sessionToken = ctx.auth && ctx.auth.getSessionToken ? ctx.auth.getSessionToken() : ""; } catch (_) {}
    let credential = "";
    let sessionPromise = null;
    if (sessionToken) {
      sessionPromise = Promise.resolve(sessionToken);
    } else if (ctx.auth && typeof ctx.auth.ensureSessionToken === "function") {
      sessionPromise = ctx.auth.ensureSessionToken();
    } else {
      try { credential = ctx.auth && ctx.auth.getCredential ? ctx.auth.getCredential() : ""; } catch (_) {}
      if (!credential) return Promise.resolve(publish(false, null, identity));
      sessionPromise = fetch(API.replace("/pro-status", "/auth-session"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: credential }),
        cache: "no-store"
      }).then(function (response) {
        if (!response.ok) throw new Error("Could not create persistent sign-in");
        return response.json();
      }).then(function (result) {
        if (!result || result.success !== true || !result.sessionToken) throw new Error("Invalid persistent sign-in response");
        if (ctx.auth && ctx.auth.setSessionToken) ctx.auth.setSessionToken(result.sessionToken, result.expiresAt);
        return result.sessionToken;
      });
    }

    const requestedEmail = String(user.email || "").trim().toLowerCase();
    const requestedIdentity = String(user.sub || requestedEmail);
    const requestIdentityKey = requestedIdentity.trim().toLowerCase();

    pendingIdentity = requestIdentityKey;
    pending = sessionPromise.then(function (token) {
      return fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: requestedEmail, sessionToken: token }),
        cache: "no-store"
      });
    }).then(function (response) {
      if (!response.ok) throw new Error("PRO membership check failed");
      return response.json();
    }).then(function (result) {
      const latest = authContext();
      const latestUser = getUser(latest);
      const latestIdentity = latestUser && String(latestUser.sub || String(latestUser.email || "").trim().toLowerCase());
      if (!latestUser || String(latestUser.email || "").trim().toLowerCase() !== requestedEmail || latestIdentity !== requestedIdentity) {
        return publish(false, null, null);
      }
      return publish(result && result.success === true && result.active === true, result && result.planId, requestIdentityKey, result && result.features, result && result.expiresAt);
    }).catch(function () {
      return publish(false, null, requestIdentityKey, []);
    }).finally(function () {
      if (pendingIdentity === requestIdentityKey) {
        pending = null;
        pendingIdentity = null;
      }
    });

    return pending;
  }

  function onChange(callback) {
    if (typeof callback !== "function") return function () {};
    listeners.add(callback);
    if (cached !== null) {
      try { callback(cached); } catch (_) {}
    }
    return function () { listeners.delete(callback); };
  }

  root.Sho1re1Pro = {
    check: function () { return check(false); },
    refresh: function () { return check(true); },
    onChange: onChange,
    getCached: function () { return cached === true && cachedIdentity === currentIdentity(); },
    getPlanId: function () { return cachedIdentity === currentIdentity() ? cachedPlanId : null; },
    hasFeature: function (feature) { return cached === true && cachedIdentity === currentIdentity() && cachedFeatures.includes(String(feature)); },
    getFeatures: function () { return cached === true && cachedIdentity === currentIdentity() ? cachedFeatures.slice() : []; }
  };

  // All feature modules receive the same result when identity or credentials change.
  root.addEventListener("sho1re1:authchange", function () { check(true); });
  root.addEventListener("sho1re1:credential", function () { check(true); });
  root.addEventListener("storage", function (event) {
    if (!event.key || event.key === "sho1re1_google_profile_v1") check(true);
  });
  root.addEventListener("focus", function () { check(true); });
})(window);
