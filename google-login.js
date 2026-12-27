/* Sho1re1 Google sign-in — client-side profile and session credential layer. */
(function () {
  "use strict";
  if (window.Sho1re1Auth) return;

  const CLIENT_ID = "89011073863-98b4vrionc2nvimj6ffec9b99qi6qjdt.apps.googleusercontent.com";
  const STORAGE_KEY = "sho1re1_google_profile_v1";
  const CREDENTIAL_STORAGE_KEY = "sho1re1_google_credential_session_v1";
  const APP_SESSION_KEY = "sho1re1_persistent_session_v1";
  const APP_SESSION_CHECK_KEY = "sho1re1_session_checked_this_open_v1";
  const APP_SESSION_API = "https://sawantwadi-read-api.onrender.com/auth-session";
  const GUEST_SESSION_API = "https://sawantwadi-read-api.onrender.com/guest-session";
  const GUEST_SESSION_KEY = "sho1re1_guest_session_v1";
  const GUEST_SESSION_BACKUP_KEY = "sho1re1_guest_session_backup_v1";
  let user = readUser();
  let credential = readSessionCredential();
  let ready = false;
  let pendingCredentialRequest = false;
  const credentialWaiters = new Set();
  let waitingForName = false;
  let guestSessionPromise = null;
  let registrationPromise = null;
  let registeredSessionToken = "";
  const listeners = new Set();

  const PROFILE_COOKIE = "sho1re1_profile_backup";
  const SESSION_COOKIE = "sho1re1_session_backup";
  function readCookie(name) {
    try {
      const prefix = name + "=";
      const part = document.cookie.split(";").map(v => v.trim()).find(v => v.indexOf(prefix) === 0);
      return part ? decodeURIComponent(part.slice(prefix.length)) : "";
    } catch (_) { return ""; }
  }
  function writeCookie(name, value, maxAge) {
    try {
      document.cookie = name + "=" + encodeURIComponent(value) +
        "; Max-Age=" + Math.max(0, Number(maxAge) || 0) +
        "; Path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
    } catch (_) {}
  }
  function clearCookie(name) { writeCookie(name, "", 0); }
  function readUser() {
    try {
      let value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!value || !value.sub) {
        value = JSON.parse(readCookie(PROFILE_COOKIE) || "null");
        if (value && value.sub) {
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); } catch (_) {}
        }
      }
      return value && value.sub ? value : null;
    } catch (_) { return null; }
  }

  // Keep the Google ID token only in this browser tab's session storage so
  // verified PRO checks still work after a page refresh. The server validates
  // the token and its expiry on every access check.
  function readSessionCredential() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(CREDENTIAL_STORAGE_KEY) || "null");
      if (!saved || typeof saved.token !== "string" || !saved.token || Number(saved.exp) * 1000 <= Date.now()) {
        sessionStorage.removeItem(CREDENTIAL_STORAGE_KEY);
        return "";
      }
      return saved.token;
    } catch (_) { return ""; }
  }
  function readAppSession() {
    try {
      let saved = JSON.parse(localStorage.getItem(APP_SESSION_KEY) || "null");
      if (!saved || typeof saved.token !== "string") {
        saved = JSON.parse(readCookie(SESSION_COOKIE) || "null");
        if (saved && saved.token) {
          try { localStorage.setItem(APP_SESSION_KEY, JSON.stringify(saved)); } catch (_) {}
        }
      }
      if (!saved || typeof saved.token !== "string" || Number(saved.exp) * 1000 <= Date.now()) {
        localStorage.removeItem(APP_SESSION_KEY);
        clearCookie(SESSION_COOKIE);
        return "";
      }
      return saved.token;
    } catch (_) { return ""; }
  }
  function readSessionCheck(token) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(APP_SESSION_CHECK_KEY) || "null");
      return !!(saved && token && saved.token === token && user &&
        saved.sub === user.sub);
    } catch (_) { return false; }
  }
  function saveSessionCheck(token) {
    try {
      if (token && user && user.sub) {
        sessionStorage.setItem(APP_SESSION_CHECK_KEY, JSON.stringify({
          token,
          sub: user.sub
        }));
      }
    } catch (_) {}
  }
  function clearSessionCheck() {
    try { sessionStorage.removeItem(APP_SESSION_CHECK_KEY); } catch (_) {}
  }
  function saveAppSession(token, exp) {
    try {
      if (!token || Number(exp) * 1000 <= Date.now()) return;
      const saved = JSON.stringify({ token, exp: Number(exp) });
      try { localStorage.setItem(APP_SESSION_KEY, saved); } catch (_) {}
      writeCookie(SESSION_COOKIE, saved, Number(exp) - Math.floor(Date.now() / 1000));
    } catch (_) {}
  }

  // A guest receives a six-digit server identity. The signed token proves
  // that this tab owns it; the six digits alone are never treated as a password.
  function readGuestSession() {
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(GUEST_SESSION_KEY) || "null"); } catch (_) {}
    if (!saved) {
      try { saved = JSON.parse(localStorage.getItem(GUEST_SESSION_BACKUP_KEY) || "null"); } catch (_) {}
    }
    if (!saved || !/^\d{6}$/.test(String(saved.guestCode || "")) ||
        typeof saved.token !== "string" || !saved.token ||
        Number(saved.exp) * 1000 <= Date.now()) {
      try {
        sessionStorage.removeItem(GUEST_SESSION_KEY);
        localStorage.removeItem(GUEST_SESSION_BACKUP_KEY);
      } catch (_) {}
      return null;
    }
    const normalized = {
      guestCode: String(saved.guestCode),
      token: saved.token,
      exp: Number(saved.exp)
    };
    try {
      sessionStorage.setItem(GUEST_SESSION_KEY, JSON.stringify(normalized));
      localStorage.setItem(GUEST_SESSION_BACKUP_KEY, JSON.stringify(normalized));
    } catch (_) {}
    return normalized;
  }
  function saveGuestSession(result) {
    try {
      if (!result || !/^\d{6}$/.test(String(result.guestCode || "")) ||
          typeof result.guestSessionToken !== "string" || !result.guestSessionToken ||
          Number(result.expiresAt) * 1000 <= Date.now()) return;
      const saved = JSON.stringify({
        guestCode: String(result.guestCode),
        token: result.guestSessionToken,
        exp: Number(result.expiresAt)
      });
      sessionStorage.setItem(GUEST_SESSION_KEY, saved);
      localStorage.setItem(GUEST_SESSION_BACKUP_KEY, saved);
    } catch (_) {}
  }
  function clearGuestSession() {
    try {
      sessionStorage.removeItem(GUEST_SESSION_KEY);
      localStorage.removeItem(GUEST_SESSION_BACKUP_KEY);
    } catch (_) {}
  }
  function ensureGuestSession(force) {
    if (user && !force) return Promise.resolve(readGuestSession());
    if (guestSessionPromise) return guestSessionPromise;
    const saved = readGuestSession();
    guestSessionPromise = fetch(GUEST_SESSION_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ guestSessionToken: saved ? saved.token : "" }),
      cache: "no-store"
    }).then(async response => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success !== true ||
          !/^\d{6}$/.test(String(result.guestCode || "")) ||
          !result.guestSessionToken || !Number(result.expiresAt)) {
        throw new Error(result.error || "Could not create a guest session.");
      }
      saveGuestSession(result);
      const guest = readGuestSession();
      window.dispatchEvent(new CustomEvent("sho1re1:guestchange", {
        detail: { guestCode: guest && guest.guestCode }
      }));
      return guest;
    }).finally(() => { guestSessionPromise = null; });
    return guestSessionPromise;
  }

  // Register an older saved Google session too. If this tab still has a
  // guest, the server upgrades that guest row to the verified Gmail.
  function registerGoogleSession(token) {
    if (!token) return Promise.reject(new Error("A signed app session is required."));
    if (registeredSessionToken === token) return Promise.resolve(token);
    if (registrationPromise) return registrationPromise;
    const expectedEmail = String(user && user.email || "").trim().toLowerCase();
    const guest = readGuestSession();
    registrationPromise = fetch(APP_SESSION_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({
        sessionToken: token,
        guestSessionToken: guest ? guest.token : ""
      }),
      cache: "no-store"
    }).then(async response => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success !== true || !result.sessionToken || !Number(result.expiresAt)) {
        throw new Error(result.error || "Could not register this account.");
      }
      const latest = readUser();
      if (!latest || String(latest.email || "").trim().toLowerCase() !== expectedEmail) {
        throw new Error("The signed-in account changed.");
      }
      saveAppSession(result.sessionToken, result.expiresAt);
      saveSessionCheck(result.sessionToken);
      const currentGuest = readGuestSession();
      if (guest && currentGuest && currentGuest.token === guest.token) {
        clearGuestSession();
        window.dispatchEvent(new CustomEvent("sho1re1:guestchange", { detail: { guestCode: null } }));
      }
      registeredSessionToken = result.sessionToken;
      return readAppSession() || result.sessionToken;
    }).finally(() => { registrationPromise = null; });
    return registrationPromise;
  }

  // Keep the saved app session healthy. If the server no longer accepts an
  // older token, recover it with a fresh Google credential instead of looping
  // on the same rejected token forever.
  let persistentSessionPromise = null;
  function createSessionFromCredential(token) {
    const claims = decodeCredential(token);
    const current = readUser();
    if (!claims || !claims.sub || !claims.email || !current || current.sub !== claims.sub) {
      throw new Error("The saved Google account could not be verified.");
    }
    const guest = readGuestSession();
    return fetch(APP_SESSION_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({
        credential: token,
        guestSessionToken: guest ? guest.token : ""
      }),
      cache: "no-store"
    }).then(async response => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success !== true || !result.sessionToken || !Number(result.expiresAt)) {
        throw new Error(result.error || "Could not create a persistent app session.");
      }
      const latest = readUser();
      if (!latest || latest.sub !== claims.sub) throw new Error("The signed-in account changed.");
      saveAppSession(result.sessionToken, result.expiresAt);
      saveSessionCheck(result.sessionToken);
      registeredSessionToken = result.sessionToken;
      const currentGuest = readGuestSession();
      if (guest && currentGuest && currentGuest.token === guest.token) {
        clearGuestSession();
        window.dispatchEvent(new CustomEvent("sho1re1:guestchange", { detail: { guestCode: null } }));
      }
      return readAppSession() || result.sessionToken;
    });
  }
  function getFreshGoogleCredential() {
    const current = credential && decodeCredential(credential);
    if (current && Number(current.exp) * 1000 > Date.now()) return Promise.resolve(credential);
    return new Promise(resolve => requestCredential(value => resolve(value || "")));
  }
  function ensureSessionToken() {
    if (persistentSessionPromise) return persistentSessionPromise;
    const saved = readAppSession();
    if (saved && !user) return Promise.resolve(saved);
    if (saved && user && readSessionCheck(saved)) return Promise.resolve(saved);
    const recover = () => getFreshGoogleCredential().then(token => {
      if (!token) throw new Error("Google sign-in is required to restore this session.");
      return createSessionFromCredential(token);
    });
    if (saved && user) {
      persistentSessionPromise = registerGoogleSession(saved).catch(error => {
        console.warn("The saved Sho1re1 session was rejected; refreshing it securely.", error);
        try { localStorage.removeItem(APP_SESSION_KEY); } catch (_) {}
        registeredSessionToken = "";
        return recover();
      }).finally(() => { persistentSessionPromise = null; });
      return persistentSessionPromise;
    }
    persistentSessionPromise = recover().finally(() => { persistentSessionPromise = null; });
    return persistentSessionPromise;
  }

  // Sho1re1 uses a signed, expiring app session after the first Google verification.
  function saveSessionCredential(token, data) {
    try {
      const exp = Number(data && data.exp) || 0;
      if (!token || exp * 1000 <= Date.now()) {
        sessionStorage.removeItem(CREDENTIAL_STORAGE_KEY);
        return;
      }
      sessionStorage.setItem(CREDENTIAL_STORAGE_KEY, JSON.stringify({ token: token, exp: exp }));
    } catch (_) {}
  }

  function saveUser(next) {
    user = next;
    try {
      if (user) {
        const saved = JSON.stringify(user);
        try { localStorage.setItem(STORAGE_KEY, saved); } catch (_) {}
        writeCookie(PROFILE_COOKIE, saved, 30 * 24 * 60 * 60);
      } else {
        try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
        clearCookie(PROFILE_COOKIE);
      }
    } catch (error) { console.warn("Could not save Sho1re1 profile locally.", error); }
    notify();
  }
  function notify() {
    listeners.forEach(fn => { try { fn(user); } catch (e) { console.error(e); } });
    window.dispatchEvent(new CustomEvent("sho1re1:authchange", { detail: { user } }));
  }
  function decodeCredential(token) {
    try {
      const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(decodeURIComponent(Array.prototype.map.call(atob(part), c =>
        "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2)).join("")));
    } catch (error) {
      console.error("Could not read Google sign-in profile.", error);
      return null;
    }
  }
  function onCredential(response) {
    credential = response.credential || "";
    pendingCredentialRequest = false;
    const data = decodeCredential(credential);
    if (!data || !data.sub) { credential = ""; return; }
    saveSessionCredential(credential, data);
    credentialWaiters.forEach(fn => { try { fn(credential); } catch (_) {} });
    credentialWaiters.clear();
    window.dispatchEvent(new CustomEvent("sho1re1:credential", { detail: { email: data.email || "" } }));
    const previous = readUser();
    if (previous && previous.sub !== data.sub) {
      persistentSessionPromise = null;
      registeredSessionToken = "";
      registrationPromise = null;
      try {
        localStorage.removeItem(APP_SESSION_KEY);
        clearSessionCheck();
      } catch (_) {}
    }
    const returningProfile = previous && previous.sub === data.sub && previous.displayName;
    saveUser({
      sub: data.sub,
      email: data.email || "",
      googleName: data.name || "",
      picture: data.picture || "",
      displayName: returningProfile ? previous.displayName : "",
      signedInAt: Date.now()
    });
    // Reuse an already-created guest identity, including one still being requested
    // during the first page load. Do not create a throwaway guest just because Google
    // was selected before the guest request finished.
    const guestReady = guestSessionPromise
      ? guestSessionPromise.catch(error => {
          console.warn("Existing guest session could not be restored before Google sign-in.", error);
          return readGuestSession();
        })
      : Promise.resolve(readGuestSession());
    guestReady.then(() => ensureSessionToken()).catch(error =>
      console.warn("Could not restore the persistent Sho1re1 session yet.", error)
    );
    closeCredentialRefresh();
    if (!returningProfile) promptName();
    else closeWelcome();
  }
  function loadGoogle() {
    if (window.google && google.accounts && google.accounts.id) {
      initializeGoogle();
      return;
    }
    if (document.querySelector('script[data-sho1re1-gsi]')) return;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.dataset.sho1re1Gsi = "true";
    script.onload = initializeGoogle;
    script.onerror = () => {
      document.querySelectorAll(".sho-google-loading").forEach(el => {
        el.textContent = "Google sign-in couldn't load. Check your connection and try again.";
      });
    };
    document.head.appendChild(script);
  }
  function initializeGoogle() {
    if (ready || !window.google || !google.accounts || !google.accounts.id) return;
    google.accounts.id.initialize({
      client_id: CLIENT_ID,
      callback: onCredential,
      auto_select: !/(?:^|\/)account\.html$/.test(location.pathname),
      cancel_on_tap_outside: true
    });
    const shouldPromptForCredential = pendingCredentialRequest;
    ready = true;
    pendingCredentialRequest = false;
    document.querySelectorAll("[data-sho-google-button]").forEach(renderButton);
    if (shouldPromptForCredential && user) {
      // Complete any credential refresh that was requested before Google finished loading.
      startCredentialPrompt();
    } else if (user && !readAppSession()) {
      // Repair older saved profiles that do not yet have the persistent 30-day session.
      ensureSessionToken().catch(error => console.warn("Could not restore the persistent Sho1re1 session yet.", error));
    }

  }
  function renderButton(target) {
    if (!target) return;
    if (!ready) { target.innerHTML = '<span class="sho-google-loading">Preparing secure Google sign-in…</span>'; return; }
    target.innerHTML = "";
    google.accounts.id.renderButton(target, {
      type: "standard", theme: "outline", size: "large",
      shape: "pill", text: "continue_with", width: Math.min(320, Math.max(220, target.clientWidth || 280))
    });
  }
  function closeWelcome() {
    const overlay = document.getElementById("sho-login-overlay");
    if (overlay) overlay.remove();
  }
  function closeCredentialRefresh() {
    const overlay = document.getElementById("sho-credential-refresh-overlay");
    if (overlay) overlay.remove();
  }
  function showCredentialRefresh(message) {
    if (!user || document.getElementById("sho-credential-refresh-overlay")) return;
    const overlay = document.createElement("div");
    overlay.id = "sho-credential-refresh-overlay";
    overlay.className = "sho-auth-overlay";
    overlay.innerHTML = `
      <section class="sho-auth-dialog" role="dialog" aria-modal="true" aria-labelledby="sho-credential-refresh-title">
        <button class="sho-auth-close" type="button" aria-label="Close">×</button>
        <div class="sho-auth-mark">S</div>
        <p class="sho-auth-kicker">SECURE ACCOUNT CHECK</p>
        <h2 id="sho-credential-refresh-title">Confirm your Google account</h2>
        <p class="sho-auth-copy">${message || "Your Sho1re1 profile is still saved. Confirm your Google account once to restore Pro access."}</p>
        <div data-sho-google-button class="sho-google-button"></div>
        <p class="sho-auth-footnote">You won't lose your profile or need to buy Pro again.</p>
      </section>`;
    document.body.appendChild(overlay);
    overlay.querySelector(".sho-auth-close").addEventListener("click", closeCredentialRefresh);
    renderButton(overlay.querySelector("[data-sho-google-button]"));
  }
  function startCredentialPrompt() {
    // A valid Sho1re1 app session already proves this browser has a signed-in account.
    // Do not ask the user to confirm Google again while that session is active.
    if (readAppSession()) {
      pendingCredentialRequest = false;
      closeCredentialRefresh();
      return;
    }
    if (!ready || !user || !google.accounts || !google.accounts.id) {
      pendingCredentialRequest = false;
      showCredentialRefresh("Google sign-in is still loading. Please try again in a moment.");
      return;
    }
    try {
      google.accounts.id.prompt(function (notification) {
        if (!notification) return;
        const unavailable =
          notification.isNotDisplayed && notification.isNotDisplayed() ||
          notification.isSkippedMoment && notification.isSkippedMoment() ||
          notification.isDismissedMoment && notification.isDismissedMoment();
        if (unavailable) {
          pendingCredentialRequest = false;
          showCredentialRefresh();
        }
      });
    } catch (_) {
      pendingCredentialRequest = false;
      showCredentialRefresh();
    }
  }
  function promptName() {
    const existing = document.getElementById("sho-name-overlay");
    if (existing) return;
    const overlay = document.createElement("div");
    overlay.id = "sho-name-overlay";
    overlay.className = "sho-auth-overlay";
    overlay.innerHTML = `
      <section class="sho-auth-dialog" role="dialog" aria-modal="true" aria-labelledby="sho-name-title">
        <button class="sho-auth-close" type="button" aria-label="Close">×</button>
        <div class="sho-name-landscape" aria-hidden="true">
          <div class="sho-name-sun"></div><div class="sho-name-ridge sho-name-ridge-back"></div>
          <div class="sho-name-ridge sho-name-ridge-front"></div><div class="sho-name-water"></div>
          <span class="sho-name-coordinate">15.63° N&nbsp; / &nbsp;73.82° E</span>
          <span class="sho-name-place">SAWANTWADI · KONKAN</span>
        </div>
        <p class="sho-auth-kicker sho-name-kicker">YOUR STORY STARTS HERE</p>
        <h2 id="sho-name-title">What should we call you?</h2>
        <p class="sho-auth-copy">Give your place in Sho1re1 a name to remember.</p>
        <form id="sho-name-form">
          <input id="sho-display-name" maxlength="32" autocomplete="nickname" required placeholder="Your display name">
          <button class="sho-auth-primary" type="submit">Save my name</button>
        </form>
      </section>`;
    document.body.appendChild(overlay);
    const input = overlay.querySelector("#sho-display-name");
    input.value = user ? (user.displayName || user.googleName || "") : "";
    overlay.querySelector(".sho-auth-close").addEventListener("click", () => overlay.remove());
    overlay.querySelector("#sho-name-form").addEventListener("submit", event => {
      event.preventDefault();
      const name = input.value.trim().replace(/\s+/g, " ");
      if (!name || !user) return;
      saveUser({ ...user, displayName: name });
      overlay.remove();
      closeWelcome();
    });
    setTimeout(() => input.focus(), 80);
  }
  function signOut() {
    // Disable automatic Google account selection before clearing the local profile.
    if (ready && google.accounts.id.disableAutoSelect) google.accounts.id.disableAutoSelect();
    credential = "";
    persistentSessionPromise = null;
    try {
      sessionStorage.removeItem(CREDENTIAL_STORAGE_KEY);
      localStorage.removeItem(APP_SESSION_KEY);
      localStorage.removeItem("sho1re1_app_session_v1");
      clearCookie(SESSION_COOKIE);
      clearCookie(PROFILE_COOKIE);
      clearSessionCheck();
    } catch (_) {}
    clearGuestSession();
    registeredSessionToken = "";
    registrationPromise = null;
    saveUser(null);
    ensureGuestSession(true).catch(error =>
      console.warn("Guest session could not be started after sign-out.", error)
    );
  }
  function setDisplayName(name) {
    const clean = String(name || "").trim().replace(/\s+/g, " ").slice(0, 32);
    if (!user || !clean) return false;
    saveUser({ ...user, displayName: clean });
    return true;
  }
  window.Sho1re1Auth = {
    getUser: () => user ? { ...user } : null,
    getGuest: () => {
      const guest = readGuestSession();
      return guest ? { guestCode: guest.guestCode } : null;
    },
    getIdentity: () => user && user.email
      ? { type: "google", email: user.email, sub: user.sub || "" }
      : (() => {
          const guest = readGuestSession();
          return guest ? { type: "guest", guestCode: guest.guestCode } : null;
        })(),
    getGuestSessionToken: () => {
      const guest = readGuestSession();
      return guest ? guest.token : "";
    },
    ensureGuestSession: () => ensureGuestSession(false),
    getCredential: () => {
      if (credential) {
        const data = decodeCredential(credential);
        if (!data || Number(data.exp) * 1000 <= Date.now()) {
          credential = "";
          try { sessionStorage.removeItem(CREDENTIAL_STORAGE_KEY); } catch (_) {}
        }
      }
      // Feature gates call this getter. If the saved profile remains but its
      // short-lived Google token expired, automatically request a fresh token.
      if (!credential && user) window.Sho1re1Auth.requestCredential();
      return credential;
    },
    getSessionToken: () => readAppSession(),
    setSessionToken: (token, exp) => saveAppSession(token, exp),
    ensureSessionToken,
    requestCredential(callback) {
      if (credential) {
        const data = decodeCredential(credential);
        if (data && Number(data.exp) * 1000 > Date.now()) {
          if (typeof callback === "function") callback(credential);
          return;
        }
        credential = "";
        try { sessionStorage.removeItem(CREDENTIAL_STORAGE_KEY); } catch (_) {}
      }
      if (typeof callback === "function") credentialWaiters.add(callback);
      if (pendingCredentialRequest) return;
      pendingCredentialRequest = true;
      if (!ready) {
        loadGoogle();
        return;
      }
      // Ask Google Identity Services to silently reselect the browser's
      // existing Google account when possible; this avoids a repeated login.
      startCredentialPrompt();
    },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    renderButton,
    promptName,
    setDisplayName,
    signOut,
    isGoogleReady: () => ready
  };

  loadGoogle();
  // Restore the saved Google profile, or quietly create a guest identity.
  // The app itself is never blocked behind a sign-in screen.
  window.dispatchEvent(new CustomEvent("sho1re1:authchange", { detail: { user } }));
  if (!user) {
    ensureGuestSession().catch(error =>
      console.warn("Guest access could not be initialized yet.", error)
    );
  } else if (readAppSession()) {
    // Run the full recovery path at startup. A rejected/expired saved session
    // must be renewed here too, not merely logged and left broken until a page
    // feature happens to request authentication.
    ensureSessionToken().catch(error =>
      console.warn("Saved account session could not be restored yet.", error)
    );
  }
})();