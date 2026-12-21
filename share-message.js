/* Sho1re1 optional message composer for all share actions.
   The note is encoded in the link and rendered only in Shared Activity. */
(() => {
  "use strict";

  const MAX_LENGTH = 180;
  const NOTE_PARAM = "dm_note";
  const STYLE_ID = "sho1re1-share-message-style";

  function normalize(value) {
    return Array.from(String(value == null ? "" : value).trim())
      .slice(0, MAX_LENGTH)
      .join("");
  }

  function decorateUrl(value, message) {
    const url = new URL(String(value || ""), location.href);
    const attribution = window.Sho1re1SharedBy;
    let name = "";
    let picture = "";

    try {
      name = attribution && typeof attribution.getName === "function"
        ? String(attribution.getName() || "").trim().replace(/\s+/g, " ").slice(0, 32)
        : "";
      picture = attribution && typeof attribution.getPicture === "function"
        ? String(attribution.getPicture() || "")
        : "";
    } catch (_) {}

    if (name) {
      url.searchParams.set("by", name);
      try {
        const avatarUrl = new URL(picture);
        if (avatarUrl.protocol === "https:" && avatarUrl.href.length <= 2048) {
          url.searchParams.set("byAvatar", avatarUrl.href);
        } else {
          url.searchParams.delete("byAvatar");
        }
      } catch (_) {
        url.searchParams.delete("byAvatar");
      }
    } else {
      url.searchParams.delete("by");
      url.searchParams.delete("byAvatar");
    }

    const note = name ? normalize(message) : "";
    if (note) url.searchParams.set(NOTE_PARAM, note);
    else url.searchParams.delete(NOTE_PARAM);

    return url.toString();
  }

  function addStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .s1-share-message-overlay{
        position:fixed;inset:0;z-index:2147483647;display:flex;align-items:flex-end;
        justify-content:center;padding:16px;background:rgba(0,0,0,.42);
        -webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);
        font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
      }
      .s1-share-message-sheet{
        width:min(100%,440px);padding:19px 17px calc(16px + env(safe-area-inset-bottom));
        border:1px solid rgba(0,0,0,.06);border-radius:22px;background:#fff;color:#171717;
        box-shadow:0 18px 55px rgba(0,0,0,.20);animation:s1ShareMessageIn .2s cubic-bezier(.2,.8,.2,1);
      }
      .s1-share-message-title{margin:0;font-size:16px;line-height:1.25;font-weight:700;letter-spacing:-.25px}
      .s1-share-message-hint{margin:5px 0 13px;color:#85858b;font-size:11px;line-height:1.4}
      .s1-share-message-input{
        display:block;width:100%;min-height:92px;max-height:150px;resize:vertical;
        box-sizing:border-box;padding:12px;border:1px solid #e5e5e7;border-radius:13px;
        outline:none;background:#f8f8f9;color:#202024;font:400 13px/1.5 Inter,-apple-system,sans-serif;
        user-select:text;-webkit-user-select:text;
      }
      .s1-share-message-input:focus{border-color:#b7b7bd;background:#fff}
      .s1-share-message-count{margin:7px 2px 13px;text-align:right;color:#99999f;font-size:10px;font-variant-numeric:tabular-nums}
      .s1-share-message-actions{display:flex;gap:9px}
      .s1-share-message-actions button{
        min-height:43px;flex:1;border:0;border-radius:12px;padding:9px 13px;
        font:600 12px Inter,-apple-system,sans-serif;cursor:pointer;
        -webkit-tap-highlight-color:transparent;
      }
      .s1-share-message-cancel{background:#f1f1f2;color:#343439}
      .s1-share-message-continue{background:#171717;color:#fff}
      .s1-share-message-actions button:active{transform:scale(.985);opacity:.84}
      @keyframes s1ShareMessageIn{from{transform:translateY(14px);opacity:.6}to{transform:translateY(0);opacity:1}}
      @media(prefers-reduced-motion:reduce){.s1-share-message-sheet{animation:none}}
    `;
    document.head.appendChild(style);
  }

  function ask() {
    const attribution = window.Sho1re1SharedBy;
    const sharerName = attribution && typeof attribution.getName === "function"
      ? String(attribution.getName() || "").trim()
      : "";
    if (!sharerName) return Promise.resolve("");
    if (typeof document === "undefined" || !document.body) return Promise.resolve(null);
    addStyles();

    return new Promise(resolve => {
      const overlay = document.createElement("div");
      overlay.className = "s1-share-message-overlay";
      const sheet = document.createElement("section");
      sheet.className = "s1-share-message-sheet";
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-modal", "true");
      sheet.setAttribute("aria-labelledby", "s1-share-message-title");

      const title = document.createElement("h2");
      title.className = "s1-share-message-title";
      title.id = "s1-share-message-title";
      title.textContent = "Add a message";

      const hint = document.createElement("p");
      hint.className = "s1-share-message-hint";
      hint.textContent = "Optional note · up to 180 characters";

      const input = document.createElement("textarea");
      input.className = "s1-share-message-input";
      input.placeholder = "Write something...";
      input.setAttribute("aria-label", "Optional message");
      input.maxLength = MAX_LENGTH * 2;
      input.autocomplete = "off";
      input.spellcheck = true;

      const count = document.createElement("div");
      count.className = "s1-share-message-count";
      count.textContent = "0/180";

      const actions = document.createElement("div");
      actions.className = "s1-share-message-actions";
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "s1-share-message-cancel";
      cancel.textContent = "Cancel";
      const proceed = document.createElement("button");
      proceed.type = "button";
      proceed.className = "s1-share-message-continue";
      proceed.textContent = "Continue";

      let finished = false;
      function finish(value) {
        if (finished) return;
        finished = true;
        document.removeEventListener("keydown", onKeyDown);
        overlay.remove();
        resolve(value);
      }
      function onKeyDown(event) {
        if (event.key === "Escape") {
          event.preventDefault();
          finish(null);
        }
      }

      input.addEventListener("input", () => {
        const normalized = normalize(input.value);
        if (input.value !== normalized) input.value = normalized;
        count.textContent = Array.from(normalized).length + "/" + MAX_LENGTH;
      });
      cancel.addEventListener("click", () => finish(null));
      proceed.addEventListener("click", () => finish(normalize(input.value)));
      overlay.addEventListener("click", event => {
        if (event.target === overlay) finish(null);
      });

      actions.append(cancel, proceed);
      sheet.append(title, hint, input, count, actions);
      overlay.appendChild(sheet);
      document.body.appendChild(overlay);
      document.addEventListener("keydown", onKeyDown);
      input.focus();
    });
  }

  window.Sho1re1ShareMessage = {
    MAX_LENGTH,
    normalize,
    decorateUrl,
    ask,
    noteParameter: NOTE_PARAM
  };
})();
