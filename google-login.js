/* Sho1re1 Google sign-in — client-side profile and session credential layer. */
(function () {
  "use strict";
  if (window.Sho1re1Auth) return;

  const CLIENT_ID = "89011073863-98b4vrionc2nvimj6ffec9b99qi6qjdt.apps.googleusercontent.com";
  const STORAGE_KEY = "sho1re1_google_profile_v1";
  const CREDENTIAL_STORAGE_KEY = "sho1re1_google_credential_session_v1";
  const APP_SESSION_KEY = "sho1re1_persistent_session_v1";
  const APP_SESSION_API = "https://sawantwadi-read-api.onrender.com/auth-session";
  const GUEST_CHOICE_KEY = "sho1re1_guest_explore_v1";
  let user = readUser();
  let credential = readSessionCredential();
  let ready = false;
  let pendingCredentialRequest = false;
  const credentialWaiters = new Set();
  let waitingForName = false;
  const listeners = new Set();

  function readUser() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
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
      const saved = JSON.parse(localStorage.getItem(APP_SESSION_KEY) || "null");
      if (!saved || typeof saved.token !== "string" || Number(saved.exp) * 1000 <= Date.now()) {
        localStorage.removeItem(APP_SESSION_KEY);
        return "";
      }
      return saved.token;
    } catch (_) { return ""; }
  }
  function saveAppSession(token, exp) {
    try {
      if (!token || Number(exp) * 1000 <= Date.now()) return;
      localStorage.setItem(APP_SESSION_KEY, JSON.stringify({ token, exp: Number(exp) }));
    } catch (_) {}
  }
  // Create one 30-day signed app session and share the request across every feature.
  let persistentSessionPromise = null;
  function ensureSessionToken() {
    const saved = readAppSession();
    if (saved) return Promise.resolve(saved);
    if (persistentSessionPromise) return persistentSessionPromise;

    const credentialPromise = credential
      ? Promise.resolve(credential)
      : new Promise(resolve => {
          if (!user) return resolve("");
          requestCredential(value => resolve(value || ""));
        });

    persistentSessionPromise = credentialPromise.then(token => {
      if (!token) throw new Error("Google sign-in is required to restore this session.");
      const claims = decodeCredential(token);
      const current = readUser();
      if (!claims || !claims.sub || !claims.email || !current || current.sub !== claims.sub) {
        throw new Error("The saved Google account could not be verified.");
      }
      return fetch(APP_SESSION_API, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ credential: token }),
        cache: "no-store"
      }).then(async response => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok || result.success !== true || !result.sessionToken || !Number(result.expiresAt)) {
          throw new Error(result.error || "Could not create a persistent app session.");
        }
        const latest = readUser();
        if (!latest || latest.sub !== claims.sub) throw new Error("The signed-in account changed.");
        saveAppSession(result.sessionToken, result.expiresAt);
        return readAppSession() || result.sessionToken;
      });
    }).finally(() => { persistentSessionPromise = null; });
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
      if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
      else localStorage.removeItem(STORAGE_KEY);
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
    try { localStorage.removeItem(GUEST_CHOICE_KEY); } catch (_) {}
    credentialWaiters.forEach(fn => { try { fn(credential); } catch (_) {} });
    credentialWaiters.clear();
    window.dispatchEvent(new CustomEvent("sho1re1:credential", { detail: { email: data.email || "" } }));
    const previous = readUser();
    if (previous && previous.sub !== data.sub) {
      persistentSessionPromise = null;
      try {
        localStorage.removeItem(APP_SESSION_KEY);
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
    ensureSessionToken().catch(error => console.warn("Could not restore the persistent Sho1re1 session yet.", error));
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
  function showWelcome() {
    let choseGuest = false;
    try { choseGuest = localStorage.getItem(GUEST_CHOICE_KEY) === "1"; } catch (_) {}
    if (user || choseGuest || document.getElementById("sho-login-overlay")) return;
    const overlay = document.createElement("div");
    overlay.id = "sho-login-overlay";
    overlay.className = "sho-auth-overlay";
    overlay.innerHTML = `
      <div class="sho-login-video" aria-hidden="true">
        <iframe
          src="https://www.youtube-nocookie.com/embed/q7W8Y5oVJI4?autoplay=1&mute=1&controls=0&loop=1&playlist=q7W8Y5oVJI4&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&disablekb=1&fs=0"
          title="Cinematic coastal background"
          tabindex="-1"
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerpolicy="strict-origin-when-cross-origin">
        </iframe>
      </div>
      <div class="sho-login-shade" aria-hidden="true"></div>
      <div class="sho-login-orbit" aria-hidden="true"><span></span><i></i></div>
      <section class="sho-login-content" role="dialog" aria-modal="true" aria-labelledby="sho-login-title">
        <div class="sho-login-spacer"></div>
        <div class="sho-login-intro">
          <p class="sho-login-kicker"><span></span> DISCOVER. CONNECT. BELONG.</p>
          <h2 id="sho-login-title">Your world.<br><em>In motion.</em></h2>
          <p class="sho-login-copy">The places, people and moments that make it yours.</p>
        </div>
        <div class="sho-login-panel">
          <div class="sho-login-panel-head">
            <div><strong>Step into Sho1re1</strong><small>Your place is waiting.</small></div>
            <div class="sho-login-arrow">↗</div>
          </div>
          <div data-sho-google-button class="sho-google-button sho-login-google"></div>
          <button type="button" class="sho-auth-later sho-login-later">Explore without an account <span>→</span></button>
        </div>
        <p class="sho-login-footnote">MADE FOR THE WORLD AROUND YOU</p>
      </section>`;
    document.body.appendChild(overlay);
    renderButton(overlay.querySelector("[data-sho-google-button]"));
    overlay.querySelector(".sho-auth-later").addEventListener("click", () => {
      try { localStorage.setItem(GUEST_CHOICE_KEY, "1"); } catch (_) {}
      closeWelcome();
    });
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
      localStorage.removeItem(GUEST_CHOICE_KEY);
    } catch (_) {}
    saveUser(null);
  }
  function setDisplayName(name) {
    const clean = String(name || "").trim().replace(/\s+/g, " ").slice(0, 32);
    if (!user || !clean) return false;
    saveUser({ ...user, displayName: clean });
    return true;
  }
  window.Sho1re1Auth = {
    getUser: () => user ? { ...user } : null,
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
  // Notify page features after the saved localStorage profile is restored.
  // Several feature scripts run before this deferred auth script.
  window.dispatchEvent(new CustomEvent("sho1re1:authchange", { detail: { user } }));
  const isAccountPage = /(?:^|\/)account\.html$/.test(location.pathname);
  if (!isAccountPage && !user) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showWelcome, { once: true });
    else showWelcome();
  }
})();