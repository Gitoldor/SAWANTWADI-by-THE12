(function (root) {
  'use strict';
  var owner = root;
  try { if (root.parent && root.parent !== root && root.parent.document) owner = root.parent; } catch (_) {}
  if (owner.Sho1re1RecommendationProfile) {
    root.Sho1re1RecommendationProfile = owner.Sho1re1RecommendationProfile;
    return;
  }
  var API = 'https://sawantwadi-read-api.onrender.com/recommendation-profile';
  var CACHE_KEY = '__sho1re1RecommendationProfilePromise';
  function getAuth() { return owner.Sho1re1Auth || root.Sho1re1Auth || null; }
  function waitForAuth() {
    var existing = getAuth();
    if (existing) return Promise.resolve(existing);
    return new Promise(function (resolve) {
      var settled = false;
      function finish() {
        if (settled) return;
        var auth = getAuth();
        if (!auth) return;
        settled = true;
        owner.removeEventListener('sho1re1:authchange', finish);
        owner.removeEventListener('sho1re1:guestchange', finish);
        root.removeEventListener('sho1re1:authchange', finish);
        root.removeEventListener('sho1re1:guestchange', finish);
        resolve(auth);
      }
      owner.addEventListener('sho1re1:authchange', finish);
      owner.addEventListener('sho1re1:guestchange', finish);
      root.addEventListener('sho1re1:authchange', finish);
      root.addEventListener('sho1re1:guestchange', finish);
      root.setTimeout(function () {
        if (settled) return;
        settled = true;
        resolve(getAuth());
      }, 10000);
    });
  }
  async function authBody(auth) {
    var body = {};
    try { if (auth.getSessionToken) body.sessionToken = auth.getSessionToken() || ''; } catch (_) {}
    try { if (auth.getGuestSessionToken) body.guestSessionToken = auth.getGuestSessionToken() || ''; } catch (_) {}
    if (!body.sessionToken && !body.guestSessionToken) {
      var identity = null;
      try { identity = auth.getIdentity && auth.getIdentity(); } catch (_) {}
      try {
        if (identity && identity.type === 'google' && auth.ensureSessionToken) await auth.ensureSessionToken();
        else if (auth.ensureGuestSession) await auth.ensureGuestSession();
      } catch (_) {}
      try { if (auth.getSessionToken) body.sessionToken = auth.getSessionToken() || ''; } catch (_) {}
      try { if (auth.getGuestSessionToken) body.guestSessionToken = auth.getGuestSessionToken() || ''; } catch (_) {}
    }
    if (!body.sessionToken && !body.guestSessionToken) {
      try { if (auth.getCredential) body.credential = auth.getCredential() || ''; } catch (_) {}
    }
    return body;
  }
  function load() {
    if (owner[CACHE_KEY]) return owner[CACHE_KEY];
    owner[CACHE_KEY] = waitForAuth().then(async function (auth) {
      if (!auth) return [];
      var body = await authBody(auth);
      if (!body.sessionToken && !body.guestSessionToken && !body.credential) return [];
      var response = await root.fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store'
      });
      var data = await response.json().catch(function () { return {}; });
      if (!response.ok || !data.success || !Array.isArray(data.hashtags)) return [];
      return data.hashtags;
    }).catch(function (error) {
      console.warn('[Sho1re1 Recommendations] Could not load interests; using GPS/random order.', error);
      return [];
    });
    return owner[CACHE_KEY];
  }
  var api = { load: load };
  owner.Sho1re1RecommendationProfile = api;
  root.Sho1re1RecommendationProfile = api;
})(window);
