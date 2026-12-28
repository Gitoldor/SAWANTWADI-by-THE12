/* Sho1re1 shared-by attribution helper.
   Adds a short visual attribution to supported shared links. */
(() => {
  'use strict';
  const STORAGE_KEY = 'sho1re1_google_profile_v1';
  function readIdentity() {
    try {
      const authUser = window.Sho1re1Auth && typeof window.Sho1re1Auth.getUser === 'function'
        ? window.Sho1re1Auth.getUser() : null;
      const localUser = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      const user = authUser && authUser.email ? authUser : localUser;
      const email = String(user && user.email || '').trim().toLowerCase();
      let profile = null;
      try {
        profile = email && window.Sho1re1Profiles && typeof window.Sho1re1Profiles.read === 'function'
          ? window.Sho1re1Profiles.read(email) : null;
      } catch (_) {}
      return { user: user || null, profile: profile || null };
    } catch (_) { return { user: null, profile: null }; }
  }
  function getName() {
    const identity = readIdentity();
    const value = identity.profile && identity.profile.name ||
      identity.user && (identity.user.displayName || identity.user.googleName) || '';
    return String(value).trim().replace(/\s+/g, ' ').slice(0, 32);
  }
  function getPicture() {
    try {
      const identity = readIdentity();
      const picture = identity.profile && identity.profile.pfp ||
        identity.user && identity.user.picture || '';
      const url = new URL(String(picture || ''));
      return url.protocol === 'https:' && url.href.length <= 2048 ? url.href : '';
    } catch (_) { return ''; }
  }
  function getMessage() {
    const value = window.prompt('Add a note (optional, up to 180 characters):', '');
    if (value === null) return null;
    return String(value).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 180);
  }
  function show(value) {
    const name = String(value || '').trim().replace(/\s+/g, ' ').slice(0, 32);
    if (!name || !document.body) return;
    const old = document.getElementById('s1-shared-by-flash');
    if (old) old.remove();
    const overlay = document.createElement('div');
    overlay.id = 's1-shared-by-flash';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-live', 'polite');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:28px;background:rgba(8,9,12,.94);color:#fff;text-align:center;font-family:Inter,system-ui,-apple-system,sans-serif;opacity:0;transition:opacity .16s ease;pointer-events:none;';
    const label = document.createElement('div');
    label.textContent = 'Shared by';
    label.style.cssText = 'font-size:clamp(20px,5vw,30px);font-weight:700;letter-spacing:.02em;opacity:.78;margin-bottom:12px;';
    const nameLine = document.createElement('div');
    nameLine.textContent = name;
    nameLine.style.cssText = 'max-width:100%;overflow-wrap:anywhere;font-size:clamp(38px,11vw,76px);line-height:1.04;font-weight:900;letter-spacing:-.055em;';
    overlay.append(label, nameLine);
    document.body.appendChild(overlay);
    requestAnimationFrame(() => { overlay.style.opacity = '1'; });
    setTimeout(() => {
      overlay.style.opacity = '0';
      setTimeout(() => overlay.remove(), 180);
    }, 1000);
  }
  window.Sho1re1SharedBy = { getName, getPicture, getMessage, show };
})();
