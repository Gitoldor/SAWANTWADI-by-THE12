/* Sawantwadi account screen. Uses the existing Sho1re1 Google auth session. */
(function () {
  "use strict";

  const root = document.getElementById("sho-account-root");
  if (!root) return;

  let googleButtonTimer = null;
  let authUnsubscribe = null;
  let lastRenderState = "";

  const icon = (name) => {
    const paths = {
      mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
      user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.2 3.2-5 7-5s6.2 1.8 7 5"/>',
      shield: '<path d="M12 3 19 6v5c0 4.6-2.8 7.8-7 10-4.2-2.2-7-5.4-7-10V6l7-3Z"/><path d="m9 12 2 2 4-4"/>',
      arrow: '<path d="m9 18 6-6-6-6"/>',
      logout: '<path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>'
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (paths[name] || "") + '</svg>';
  };

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, c => ({
      "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
    }[c]));
  }

  function getInitial(user) {
    const label = user && (user.displayName || user.googleName || user.email);
    return String(label || "S").trim().charAt(0).toUpperCase() || "S";
  }

  function avatarMarkup(user, sizeClass) {
    const picture = user && typeof user.picture === "string" ? user.picture.trim() : "";
    if (picture) {
      return '<img class="account-avatar ' + sizeClass + '" src="' + escapeHtml(picture) + '" alt="" referrerpolicy="no-referrer">';
    }
    return '<span class="account-avatar account-avatar-fallback ' + sizeClass + '" aria-hidden="true">' + escapeHtml(getInitial(user)) + '</span>';
  }

  function setBusy(busy) {
    root.setAttribute("aria-busy", busy ? "true" : "false");
  }

  function renderLoading(message) {
    root.innerHTML = '<div class="account-loading"><span class="account-loader" aria-hidden="true"></span><p>' + escapeHtml(message || "Preparing your account") + '</p></div>';
    setBusy(true);
  }

  function getGreeting() {
    const hour = new Date().getHours();
    return hour < 12 ? "GOOD MORNING" : hour < 17 ? "GOOD AFTERNOON" : "GOOD EVENING";
  }

  function renderSignedOut(auth) {
    root.innerHTML = `
      <section class="account-panel account-welcome">
        <div class="account-panel-body">
          
          <h2>Sign in</h2>
          <p class="account-description">Use your Google account to continue.</p>
          <div class="account-google-wrap"><div data-sho-google-button class="sho-google-button"></div><p class="account-google-loading">Connecting to Google…</p></div>
          <p class="account-privacy-note">${icon("shield")} Your account is protected by Google.</p>
        </div>
      </section>
      <a class="account-back-link" href="index.html">${icon("arrow")} Back to exploring</a>
    `;
    setBusy(false);

    const mount = root.querySelector("[data-sho-google-button]");
    const loading = root.querySelector(".account-google-loading");
    let attempts = 0;
    const showGoogle = () => {
      if (!mount.isConnected) return;
      if (auth.isGoogleReady && auth.isGoogleReady()) {
        if (googleButtonTimer) clearInterval(googleButtonTimer);
        googleButtonTimer = null;
        loading.hidden = true;
        auth.renderButton(mount);
        return;
      }
      attempts++;
      if (attempts >= 60) {
        if (googleButtonTimer) clearInterval(googleButtonTimer);
        googleButtonTimer = null;
        loading.textContent = "Google sign-in is taking longer than expected. Refresh to try again.";
      }
    };
    showGoogle();
    if (!auth.isGoogleReady || !auth.isGoogleReady()) {
      if (googleButtonTimer) clearInterval(googleButtonTimer);
      googleButtonTimer = setInterval(showGoogle, 250);
    }
  }

  function renderSignedIn(auth, user) {
    if (googleButtonTimer) {
      clearInterval(googleButtonTimer);
      googleButtonTimer = null;
    }
    const displayName = user.displayName || user.googleName || "Sho1re1 member";
    const savedName = user.displayName || "";
    const email = user.email || "Google account";
    root.innerHTML = `
      <section class="account-panel account-identity account-motion-card">
        <div class="account-identity-main">
          <div class="account-avatar-stage">${avatarMarkup(user, "account-avatar-large")}<span class="account-avatar-glint" aria-hidden="true"></span></div>
          <div class="account-identity-copy">
            <p class="account-greeting">${getGreeting()}</p>
            <h2 data-live-name>${escapeHtml(displayName)}</h2>
            <p class="account-email">${escapeHtml(email)}</p>
          </div>
        </div>
        <div class="account-identity-foot">
          <span class="account-identity-symbol">${icon("user")}</span>
          <span>Personal profile</span>
          <span class="account-foot-arrow">${icon("arrow")}</span>
        </div>
      </section>

      <section class="account-section">
        <div class="account-section-heading">
          <div><h3>Profile name</h3></div>
        </div>
        <form id="sho-account-name-form" class="account-panel account-edit-panel">
          <label for="sho-account-name">Display name</label>
          <div class="account-input-wrap">${icon("user")}<input id="sho-account-name" name="displayName" maxlength="32" autocomplete="nickname" required value="${escapeHtml(savedName)}" placeholder="Add a display name"></div>
          <p class="account-field-help">This is the name shown with your posts and contributions.</p>
          <button type="submit" class="account-save-button">Save changes <span>${icon("arrow")}</span></button>
          <p class="account-save-feedback" role="status" aria-live="polite"></p>
        </form>
      </section>

      <section class="account-section">
        <div class="account-section-heading"><div><h3>Google account</h3></div></div>
        <div class="account-panel account-detail-panel">
          <div class="account-detail-icon">${icon("mail")}</div>
          <div class="account-detail-copy"><strong>Email address</strong><span>${escapeHtml(email)}</span></div>
          <button type="button" class="account-copy-email" aria-label="Copy email address" title="Copy email">${icon("mail")}</button>
        </div>
        <p class="account-section-note">Your email comes from Google sign-in and cannot be edited here.</p>
      </section>

      <section class="account-section account-device-section">
        <div class="account-section-heading"><div><h3></h3></div></div>
        <div class="account-panel account-device-panel">
          <div class="account-device-dot"></div>
          <div><strong>Saved on this device</strong><p>Your profile details are saved on this device.</p></div>
        </div>
      </section>

      <section class="account-actions">
        <button type="button" id="sho-account-signout" class="account-signout-button">${icon("logout")} Sign out</button>
      </section>
    `;
    setBusy(false);

    const form = root.querySelector("#sho-account-name-form");
    const input = root.querySelector("#sho-account-name");
    const saveButton = form.querySelector("button[type=submit]");
    const feedback = form.querySelector(".account-save-feedback");
    const motionCard = root.querySelector(".account-identity-main");
    if (motionCard && window.matchMedia("(hover:hover) and (pointer:fine)").matches) {
      motionCard.addEventListener("pointermove", event => {
        const bounds = motionCard.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width - .5;
        const y = (event.clientY - bounds.top) / bounds.height - .5;
        motionCard.style.setProperty("--account-tilt-x", (x * 2.2).toFixed(2) + "deg");
        motionCard.style.setProperty("--account-tilt-y", (y * -2.2).toFixed(2) + "deg");
      });
      motionCard.addEventListener("pointerleave", () => {
        motionCard.style.setProperty("--account-tilt-x", "0deg");
        motionCard.style.setProperty("--account-tilt-y", "0deg");
      });
    }
    const liveName = root.querySelector("[data-live-name]");
    input.addEventListener("input", () => {
      const preview = input.value.trim().replace(/\\s+/g, " ");
      if (liveName) liveName.textContent = preview || displayName;
      root.classList.toggle("account-editing", preview !== savedName);
    });

    const copyButton = root.querySelector(".account-copy-email");
    if (copyButton) copyButton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(email);
        copyButton.classList.add("is-copied");
        copyButton.setAttribute("aria-label", "Email copied");
        window.setTimeout(() => {
          copyButton.classList.remove("is-copied");
          copyButton.setAttribute("aria-label", "Copy email address");
        }, 1400);
      } catch (_) {
        copyButton.setAttribute("aria-label", "Copy unavailable");
      }
    });

    form.addEventListener("submit", event => {
      event.preventDefault();
      const value = input.value.trim().replace(/\s+/g, " ");
      if (!value) {
        feedback.textContent = "Enter a display name first.";
        input.focus();
        return;
      }
      if (value.length > 32) {
        feedback.textContent = "Keep your display name to 32 characters or fewer.";
        input.focus();
        return;
      }
      saveButton.disabled = true;
      const saved = auth.setDisplayName(value);
      saveButton.disabled = false;
      if (saved) {
        // setDisplayName notifies auth listeners synchronously and may redraw this form.
        const currentFeedback = root.querySelector(".account-save-feedback");
        const currentButton = root.querySelector("#sho-account-name-form button[type=submit]");
        if (currentFeedback) currentFeedback.textContent = "Your display name has been saved.";
        if (currentButton) {
          currentButton.classList.add("is-saved");
          window.setTimeout(() => currentButton.classList.remove("is-saved"), 1300);
        }
      } else {
        const currentFeedback = root.querySelector(".account-save-feedback");
        if (currentFeedback) currentFeedback.textContent = "Could not save your name. Please try again.";
      }
    });

    root.querySelector("#sho-account-signout").addEventListener("click", () => {
      if (!window.confirm("Sign out?")) return;
      auth.signOut();
      render();
    });

    const photo = root.querySelector(".account-avatar-large");
    if (photo && photo.tagName === "IMG") {
      photo.addEventListener("error", () => {
        const fallback = document.createElement("span");
        fallback.className = "account-avatar account-avatar-fallback account-avatar-large";
        fallback.textContent = getInitial(user);
        photo.replaceWith(fallback);
      }, { once:true });
    }
  }

  function render() {
    const auth = window.Sho1re1Auth;
    if (!auth) {
      renderLoading("Account service is starting");
      return;
    }
    const user = auth.getUser ? auth.getUser() : null;
    const state = user && user.email ? "signed-in:" + user.email + ":" + (user.displayName || "") : "signed-out";
    if (state === lastRenderState && root.dataset.rendered === "1") return;
    lastRenderState = state;
    root.dataset.rendered = "1";
    if (user && user.email) renderSignedIn(auth, user);
    else renderSignedOut(auth);
  }

  function start() {
    if (window.Sho1re1Auth) {
      render();
      if (!authUnsubscribe && window.Sho1re1Auth.onChange) {
        authUnsubscribe = window.Sho1re1Auth.onChange(() => {
          lastRenderState = "";
          render();
        });
      }
      return;
    }
    renderLoading("Preparing your account");
    let attempts = 0;
    const wait = setInterval(() => {
      attempts++;
      if (window.Sho1re1Auth) {
        clearInterval(wait);
        start();
      } else if (attempts >= 60) {
        clearInterval(wait);
        root.innerHTML = '<div class="account-panel account-error"><h2>Account unavailable</h2><p>We could not start the sign-in service. Check your connection and refresh the page.</p><button type="button" id="account-retry" class="account-save-button">Try again</button></div>';
        root.querySelector("#account-retry").addEventListener("click", () => location.reload());
        setBusy(false);
      }
    }, 250);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once:true });
  } else {
    start();
  }
})();