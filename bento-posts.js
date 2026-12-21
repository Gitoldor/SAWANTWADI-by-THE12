/* Sawantwadi Bento database feed
   Uses the same places + media D1 loaders as the map, then independently
   shuffles the combined feed for a fresh order each time this page opens. */
(function () {
  "use strict";

  const list = document.getElementById("bentoPostsList");
  const loading = document.getElementById("bentoPostsLoading");
  const empty = document.getElementById("bentoPostsEmpty");
  const count = document.getElementById("bentoPostsCount");
  const gridToggle = document.getElementById("bentoGridToggle");
  if (!list || !loading || !empty || !count || !gridToggle) return;

  let twoColumnMode = false;
  let gridFlipFrame = 0;
  const gridFlipAnimations = new Set();
  const gridFlipActionAnimations = new Set();

  function applyGridMode() {
    list.classList.toggle("is-two-column", twoColumnMode);
    loading.classList.toggle("is-two-column", twoColumnMode);
    gridToggle.textContent = twoColumnMode ? "Show 1×" : "Show 2×";
    gridToggle.setAttribute("aria-pressed", String(twoColumnMode));
    gridToggle.setAttribute(
      "aria-label",
      twoColumnMode ? "Switch to one-column grid" : "Switch to two-column grid"
    );
  }

  function captureVisibleCardOrigins() {
    const origins = new Map();
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    list.querySelectorAll(".sho-bento-post:not([hidden])").forEach(function (card) {
      if (card.style.display === "none") return;
      const rect = card.getBoundingClientRect();
      // Cards well outside the viewport change layout instantly. This keeps
      // long feeds light and makes the visible movement feel intentional.
      if (!rect.width || !rect.height ||
          rect.bottom < -220 || rect.top > viewportHeight + 220) return;
      origins.set(card, {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height
      });
    });
    return origins;
  }

  function clearFlipStyling(card, animation) {
    card.style.willChange = "";
    card.style.zIndex = "";
    gridFlipAnimations.delete(animation);
  }

  function captureActionOrigins() {
    const origins = new Map();
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    list.querySelectorAll(".sho-bento-post-actions").forEach(function (actions) {
      const card = actions.closest(".sho-bento-post");
      const rect = actions.getBoundingClientRect();
      const cardRect = card ? card.getBoundingClientRect() : { left: 0, top: 0 };
      // Keep coordinates relative to the card so the action animation composes
      // with the card's own FLIP transform instead of double-translating it.
      if (!rect.width || !rect.height ||
          rect.bottom < -220 || rect.top > viewportHeight + 220) return;
      origins.set(actions, {
        left: rect.left - cardRect.left,
        top: rect.top - cardRect.top,
        screenTop: rect.top,
        width: rect.width,
        height: rect.height
      });
    });
    return origins;
  }

  function moveCardActionsForGridMode(origins) {
    const reduceMotion = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    list.querySelectorAll(".sho-bento-post").forEach(function (card) {
      const actions = card.querySelector(".sho-bento-post-actions");
      const destination = twoColumnMode
        ? card.querySelector(".sho-bento-post-media")
        : card.querySelector(".sho-bento-post-caption-row");
      if (!actions || !destination || actions.parentElement === destination) return;

      const cardBefore = card.getBoundingClientRect();
      const current = actions.getBoundingClientRect();
      const start = origins && origins.get(actions)
        ? origins.get(actions)
        : {
            left: current.left - cardBefore.left,
            top: current.top - cardBefore.top,
            screenTop: current.top,
            width: current.width,
            height: current.height
          };
      destination.appendChild(actions);
      const target = actions.getBoundingClientRect();
      const cardAfter = card.getBoundingClientRect();
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
      const screenTop = start.screenTop === undefined ? start.top + cardBefore.top : start.screenTop;
      const nearViewport = screenTop + start.height >= -220 && screenTop <= viewportHeight + 220;
      if (reduceMotion || document.hidden || !nearViewport ||
          !start.width || !start.height || !target.width || !target.height) return;

      const dx = start.left - (target.left - cardAfter.left);
      const dy = start.top - (target.top - cardAfter.top);
      const sx = start.width / target.width;
      const sy = start.height / target.height;
      if (!Number.isFinite(sx) || !Number.isFinite(sy)) return;

      let animation;
      try {
        animation = actions.animate([
          {
            transformOrigin: "top left",
            transform: "translate3d(" + dx.toFixed(2) + "px," +
              dy.toFixed(2) + "px,0) scale(" + sx.toFixed(4) + "," +
              sy.toFixed(4) + ")"
          },
          {
            transformOrigin: "top left",
            transform: "translate3d(0,0,0) scale(1,1)"
          }
        ], {
          duration: 470,
          easing: "cubic-bezier(.16,1,.3,1)",
          fill: "both"
        });
      } catch (_) {
        return;
      }

      gridFlipActionAnimations.add(animation);
      let cleaned = false;
      function cleanup() {
        if (cleaned) return;
        cleaned = true;
        gridFlipActionAnimations.delete(animation);
      }
      animation.addEventListener("finish", function () {
        cleanup();
        try { animation.cancel(); } catch (_) {}
      }, { once: true });
      animation.addEventListener("cancel", cleanup, { once: true });
    });
  }

  function cancelGridFlipAnimations() {
    if (gridFlipFrame) {
      cancelAnimationFrame(gridFlipFrame);
      gridFlipFrame = 0;
    }
    gridFlipAnimations.forEach(function (animation) {
      try { animation.cancel(); } catch (_) {}
    });
    gridFlipAnimations.clear();
    gridFlipActionAnimations.forEach(function (animation) {
      try { animation.cancel(); } catch (_) {}
    });
    gridFlipActionAnimations.clear();
  }

  function animateGridModeChange() {
    // Keep the live, on-screen position when the user taps again mid-motion.
    const origins = captureVisibleCardOrigins();
    const actionOrigins = captureActionOrigins();
    const triggerRect = gridToggle.getBoundingClientRect();
    const triggerX = triggerRect.left + triggerRect.width / 2;
    const triggerY = triggerRect.top + triggerRect.height / 2;
    cancelGridFlipAnimations();

    twoColumnMode = !twoColumnMode;
    applyGridMode();
    moveCardActionsForGridMode(actionOrigins);

    const reduceMotion = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || document.hidden || !origins.size) return;

    gridFlipFrame = requestAnimationFrame(function () {
      gridFlipFrame = 0;
      if (document.hidden || !list.isConnected) return;

      // When entering 2×, items that now occupy the right column may
      // have been far below the viewport in 1× mode. Fade that column in
      // separately so those cards never appear all at once.
      if (twoColumnMode) {
        const listRect = list.getBoundingClientRect();
        const rightColumnEdge = listRect.left + listRect.width * 0.5;
        const enteringCards = Array.from(
          list.querySelectorAll(".sho-bento-post:not([hidden])")
        ).filter(function (card) {
          if (card.style.display === "none") return false;
          const rect = card.getBoundingClientRect();
          return rect.width && rect.height &&
            rect.right > 0 &&
            rect.left < (window.innerWidth || document.documentElement.clientWidth) &&
            rect.bottom > 0 &&
            rect.top < (window.innerHeight || document.documentElement.clientHeight) &&
            rect.left >= rightColumnEdge - 3;
        });

        enteringCards.forEach(function (card, index) {
          let fade;
          const cardRect = card.getBoundingClientRect();
          const listRight = list.getBoundingClientRect().right;
          // Travel starts at the card's own right-side origin and eases
          // inward. The distance is based on its position in the feed,
          // keeping the entrance proportional on narrow and wide screens.
          const fromRight = Math.max(
            16,
            Math.min(46, (listRight - cardRect.left) * 0.16)
          );
          try {
            fade = card.animate([
              {
                opacity: 0,
                transform: "translate3d(" + fromRight.toFixed(1) + "px,0,0) scale(.975)",
                transformOrigin: "right center"
              },
              {
                opacity: 1,
                transform: "translate3d(0,0,0) scale(1)",
                transformOrigin: "right center"
              }
            ], {
              duration: 430,
              delay: Math.min(index * 42, 210),
              easing: "cubic-bezier(.16,1,.3,1)",
              fill: "both"
            });
          } catch (_) {
            return;
          }
          gridFlipAnimations.add(fade);
          let fadeCleaned = false;
          function cleanFade() {
            if (fadeCleaned) return;
            fadeCleaned = true;
            gridFlipAnimations.delete(fade);
          }
          fade.addEventListener("finish", function () {
            cleanFade();
            try { fade.cancel(); } catch (_) {}
          }, { once: true });
          fade.addEventListener("cancel", cleanFade, { once: true });
        });
      }

      let order = 0;
      origins.forEach(function (origin, card) {
        if (!card.isConnected || card.hidden || card.style.display === "none") return;
        const target = card.getBoundingClientRect();
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
        if (!target.width || !target.height ||
            target.bottom < -220 || target.top > viewportHeight + 220) return;

        const dx = origin.left - target.left;
        const dy = origin.top - target.top;
        const scaleX = origin.width / target.width;
        const scaleY = origin.height / target.height;
        if (!Number.isFinite(scaleX) || !Number.isFinite(scaleY)) return;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1 &&
            Math.abs(scaleX - 1) < .01 && Math.abs(scaleY - 1) < .01) return;

        // Pivot toward the card's previous position, instead of making every
        // card grow from its top-left corner. Adjust translation so its first
        // frame still matches the exact old screen rectangle.
        const oldCenterX = origin.left + origin.width / 2;
        const oldCenterY = origin.top + origin.height / 2;
        const newCenterX = target.left + target.width / 2;
        const newCenterY = target.top + target.height / 2;
        const pivotX = Math.abs(oldCenterX - newCenterX) < 2
          ? .5 : (oldCenterX < newCenterX ? 0 : 1);
        const pivotY = Math.abs(oldCenterY - newCenterY) < 2
          ? .5 : (oldCenterY < newCenterY ? 0 : 1);
        const translateX = dx - pivotX * target.width * (1 - scaleX);
        const translateY = dy - pivotY * target.height * (1 - scaleY);
        const pivot = (pivotX * 100) + "% " + (pivotY * 100) + "%";

        const travel = Math.hypot(dx, dy);
        const duration = Math.max(390, Math.min(560, 390 + travel * .16));
        const distanceFromTrigger = Math.hypot(
          oldCenterX - triggerX,
          oldCenterY - triggerY
        );
        const delay = Math.min(82, distanceFromTrigger * .075);

        card.style.willChange = "transform";
        // Earlier cards sit above later ones while their paths cross.
        card.style.zIndex = String(1000 - order++);
        let animation;
        try {
          animation = card.animate([
            {
              transformOrigin: pivot,
              transform: "translate3d(" + translateX.toFixed(2) + "px," +
                translateY.toFixed(2) + "px,0) scale(" +
                scaleX.toFixed(4) + "," + scaleY.toFixed(4) + ")"
            },
            {
              transformOrigin: pivot,
              transform: "translate3d(0,0,0) scale(1,1)"
            }
          ], {
            duration: duration,
            delay: delay,
            easing: "cubic-bezier(.16,1,.3,1)",
            fill: "both"
          });
        } catch (_) {
          card.style.willChange = "";
          card.style.zIndex = "";
          return;
        }

        gridFlipAnimations.add(animation);
        let cleaned = false;
        function cleanup() {
          if (cleaned) return;
          cleaned = true;
          clearFlipStyling(card, animation);
        }
        animation.addEventListener("finish", function () {
          cleanup();
          try { animation.cancel(); } catch (_) {}
        }, { once: true });
        animation.addEventListener("cancel", cleanup, { once: true });
      });
    });
  }

  gridToggle.addEventListener("click", animateGridModeChange);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) cancelGridFlipAnimations();
  }, { passive: true });
  window.addEventListener("resize", cancelGridFlipAnimations, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", cancelGridFlipAnimations, { passive: true });
  }
  applyGridMode();

  function safeUrl(value) {
    try {
      const url = new URL(String(value || ""), document.baseURI);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch (_) {
      return "";
    }
  }

  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function cardKind(item) {
    const kind = String(item && item.contentKind || "").toLowerCase();
    if (kind === "reel" || kind === "short" || kind === "shorts") return "reel";
    if (kind === "long_form" || kind === "long-form" || kind === "video") return "long";
    if (kind === "post") return "post";
    return "place";
  }

  function actionOwner() {
    try {
      if (window.parent && window.parent !== window && window.parent.document) {
        return window.parent;
      }
    } catch (_) {}
    return window;
  }

  let standaloneSavedDbPromise = null;

  function openStandaloneSavedDb() {
    if (standaloneSavedDbPromise) return standaloneSavedDbPromise;
    standaloneSavedDbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error("Saved posts are unavailable in this browser."));
        return;
      }
      const request = window.indexedDB.open("Sho1re1DB_v4", 1);
      request.onupgradeneeded = function (event) {
        const db = event.target.result;
        if (!db.objectStoreNames.contains("saved_places")) {
          db.createObjectStore("saved_places", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("custom_folders")) {
          db.createObjectStore("custom_folders", { keyPath: "name" });
        }
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () {
        standaloneSavedDbPromise = null;
        reject(request.error || new Error("Could not open saved posts."));
      };
    });
    return standaloneSavedDbPromise;
  }

  async function readStandaloneSaved(item) {
    const db = await openStandaloneSavedDb();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction("saved_places", "readonly");
      const request = tx.objectStore("saved_places").get(item.id);
      request.onsuccess = function () { resolve(!!request.result); };
      request.onerror = function () { reject(request.error); };
    });
  }

  async function toggleStandaloneSaved(button, item) {
    const db = await openStandaloneSavedDb();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction("saved_places", "readwrite");
      const store = tx.objectStore("saved_places");
      const request = store.get(item.id);
      let saved = false;
      request.onsuccess = function () {
        saved = !request.result;
        if (saved) {
          const copy = Object.assign({}, item, {
            folders: Array.isArray(item.folders) && item.folders.length
              ? item.folders : ["Default"]
          });
          store.put(copy);
        } else {
          store.delete(item.id);
        }
      };
      tx.oncomplete = function () {
        button.classList.toggle("is-saved", saved);
        button.setAttribute("aria-pressed", String(saved));
        resolve(saved);
      };
      tx.onerror = function () { reject(tx.error || request.error); };
    });
  }

  function setupStandaloneSave(button, item) {
    button.disabled = true;
    button.addEventListener("click", async function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (button.dataset.busy === "true") return;
      button.dataset.busy = "true";
      button.disabled = true;
      try {
        await toggleStandaloneSaved(button, item);
      } catch (error) {
        console.error("Bento save failed:", error);
        window.alert((error && error.message) || "Could not update saved posts.");
      } finally {
        button.dataset.busy = "false";
        button.disabled = false;
      }
    });
    readStandaloneSaved(item).then(function (saved) {
      button.classList.toggle("is-saved", saved);
      button.setAttribute("aria-pressed", String(saved));
      button.disabled = false;
    }).catch(function (error) {
      console.warn("Bento saved state could not be read:", error);
      button.disabled = false;
    });
  }

  function setupBentoSave(button, item) {
    const owner = actionOwner();
    const actions = owner && owner.Sho1re1CardActions;
    if (!actions || typeof actions.setupSave !== "function") {
      setupStandaloneSave(button, item);
      return;
    }

    button.disabled = true;
    const ready = owner.Sho1re1CardActionsReady || actions.ready || Promise.resolve();
    Promise.resolve(ready).then(function () {
      button.classList.toggle("is-saved", !!actions.isSaved(item));
      button.setAttribute("aria-pressed", String(!!actions.isSaved(item)));
      actions.setupSave(button, item);
      button.disabled = false;
    }).catch(function (error) {
      console.warn("Map save controls are unavailable; using local save:", error);
      setupStandaloneSave(button, item);
    });
  }

  function fallbackSharePost(item) {
    const owner = actionOwner();
    const rawId = item && (item.id ?? item.post_id ?? item.postId ?? item._id);
    if (rawId === undefined || rawId === null || String(rawId).trim() === "") {
      return Promise.reject(new Error("Post ID not found"));
    }

    const url = new URL("./index.html", window.location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("post", String(rawId));
    const helper = owner && owner.Sho1re1SharedBy;
    const sharedBy = helper && typeof helper.getName === "function" ? helper.getName() : "";
    const avatar = helper && typeof helper.getPicture === "function" ? helper.getPicture() : "";
    if (sharedBy) url.searchParams.set("by", sharedBy);
    if (sharedBy && avatar) url.searchParams.set("byAvatar", avatar);
    if (sharedBy && helper && typeof helper.getMessage === "function") {
      const note = helper.getMessage();
      if (note === null) return Promise.resolve();
      if (note) url.searchParams.set("note", note);
    }

    const title = String(item.title || item.name || "Shared post");
    if (window.navigator.share) {
      return window.navigator.share({
        title: title,
        text: "Check out this post",
        url: url.toString()
      }).catch(function (error) {
        if (error && error.name === "AbortError") return;
        return copyShareUrl(url.toString());
      });
    }
    return copyShareUrl(url.toString());
  }

  function copyShareUrl(url) {
    if (window.navigator.clipboard && window.navigator.clipboard.writeText) {
      return window.navigator.clipboard.writeText(url).then(function () {
        showShareToast("Link copied!");
      });
    }
    window.prompt("Copy this post link:", url);
    return Promise.resolve();
  }

  function showShareToast(message) {
    let toast = document.getElementById("sho-bento-share-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "sho-bento-share-toast";
      toast.setAttribute("role", "status");
      toast.style.cssText = "position:fixed;left:50%;bottom:20px;z-index:1000000;transform:translateX(-50%);padding:10px 15px;border-radius:999px;background:#171717;color:#fff;font:600 12px Inter,system-ui;box-shadow:0 7px 22px rgba(0,0,0,.18);";
      document.body.appendChild(toast);
    }
    toast.textContent = message;
  }

  function shareBentoPost(item) {
    const owner = actionOwner();
    if (owner && typeof owner.Sho1re1SharePost === "function") {
      return owner.Sho1re1SharePost(item);
    }
    return fallbackSharePost(item);
  }

  function makeActionButton(className, label, iconMarkup) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "sho-bento-post-action " + className;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.innerHTML = iconMarkup;
    return button;
  }

  function makeCard(item, index) {
    const kind = cardKind(item);
    const title = String(item && item.title || item && item.name || "Untitled");
    const imageUrl = safeUrl(item && (
      item.thumbnail || item.thumbnail_url || item.thumbnailUrl ||
      item.image || item.image_url || item.imageUrl ||
      item.cover || item.cover_url || item.coverUrl || item.poster
    ));
    const link = safeUrl(item && item.link);
    const rawId = item && (
      item.id ?? item.post_id ?? item.postId ?? item.sourceId ?? item.link ?? item.title
    );
    if (item && (item.id === undefined || item.id === null || String(item.id).trim() === "")) {
      item.id = rawId == null ? "bento_" + index + "_" + title : String(rawId);
    } else if (item) {
      item.id = String(item.id);
    }

    const card = document.createElement("article");
    card.className = "sho-bento-post sho-bento-post--" + kind;
    card.setAttribute("aria-label", title);
    card.dataset.searchText = [
      title,
      item && item.name,
      item && item.topic,
      item && item.type,
      item && item.subtype,
      item && item.description,
      item && item.caption,
      item && item.contentKind
    ].filter(Boolean).join(" ").toLocaleLowerCase();

    if (link) {
      card.setAttribute("role", "link");
      card.tabIndex = 0;
      const navigate = function () {
        try { window.top.location.href = link; }
        catch (_) { window.location.href = link; }
      };
      card.addEventListener("click", function (event) {
        if (event.target.closest && event.target.closest(".sho-bento-post-action")) return;
        navigate();
      });
      card.addEventListener("keydown", function (event) {
        if (event.target !== card || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        navigate();
      });
    }

    const media = document.createElement("span");
    media.className = "sho-bento-post-media";
    if (imageUrl) {
      const image = document.createElement("img");
      image.src = imageUrl;
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      image.fetchPriority = "low";
      media.appendChild(image);
    }

    const captionRow = document.createElement("div");
    captionRow.className = "sho-bento-post-caption-row";
    const caption = document.createElement("span");
    caption.className = "sho-bento-post-caption";
    caption.textContent = title;

    const actions = document.createElement("div");
    actions.className = "sho-bento-post-actions";

    const shareButton = makeActionButton(
      "sho-bento-share-btn",
      "Share " + title,
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.6 6.6-4.2M8.7 13.4l6.6 4.2"/></svg>'
    );
    shareButton.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      try {
        const result = shareBentoPost(item);
        if (result && typeof result.catch === "function") {
          result.catch(function (error) { console.warn("Bento share failed:", error); });
        }
      } catch (error) {
        console.warn("Bento share failed:", error);
      }
    });

    const saveButton = makeActionButton(
      "sho-bento-save-btn",
      "Save " + title,
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3H7c-1.1 0-2 .9-2 2v16l5-2.7L12 17l5 2V5c0-1.1-.9-2-2-2z"/></svg>'
    );
    saveButton.setAttribute("aria-pressed", "false");
    setupBentoSave(saveButton, item);

    actions.append(shareButton, saveButton);
    captionRow.append(caption, actions);
    card.append(media, captionRow);

    card.dataset.bentoIndex = String(index);
    return card;
  }

  let activeQuery = "";

  function applySearch(query) {
    activeQuery = String(query || "").trim().toLocaleLowerCase();
    const cards = Array.from(list.querySelectorAll(".sho-bento-post"));
    let visible = 0;
    cards.forEach(function (card) {
      const searchable = String(card.dataset.searchText || card.getAttribute("aria-label") || "")
        .toLocaleLowerCase();
      const matches = !activeQuery || searchable.includes(activeQuery);
      card.hidden = !matches;
      card.style.display = matches ? "" : "none";
      if (matches) visible++;
    });
    const hasQuery = activeQuery.length > 0;
    count.textContent = hasQuery
      ? visible + " of " + cards.length + " posts"
      : cards.length + (cards.length === 1 ? " post" : " posts");
    empty.textContent = hasQuery ? "No matching posts found." : "No posts are available right now.";
    empty.hidden = visible > 0;
    empty.style.display = visible > 0 ? "none" : "block";
  }

  // The parent Explore dock sends focus and search updates. Search stays
  // local to the already-loaded From Sawantwadi posts; no extra DB request.
  window.addEventListener("message", function (event) {
    if (event.source !== window.parent || event.origin !== window.location.origin) return;
    const message = event.data || {};
    if (message.type === "sho-bento-search-state") {
      document.body.classList.toggle("sho-bento-search-focus", !!message.active);
      if (!message.active) applySearch("");
    } else if (message.type === "sho-bento-search-query") {
      applySearch(message.query);
    }
  });

  function finish(items) {
    const randomized = shuffle(items.slice());
    if (!randomized.length) {
      empty.hidden = false;
      empty.style.display = "block";
      count.textContent = "0 posts";
      applySearch(activeQuery);
      // Keep the skeleton up until the empty state is ready to replace it.
      loading.hidden = true;
      loading.style.display = "none";
      return;
    }

    const fragment = document.createDocumentFragment();
    randomized.forEach((item, index) => fragment.appendChild(makeCard(item, index)));
    list.replaceChildren(fragment);
    moveCardActionsForGridMode();
    applySearch(activeQuery);

    // Let the browser commit the complete post list before removing its
    // skeleton. The CSS grid rule is also overridden for the hidden state.
    requestAnimationFrame(function () {
      loading.hidden = true;
      loading.style.display = "none";
    });
  }

  function loadLocalDataScript() {
    return new Promise(function (resolve, reject) {
      const script = document.createElement("script");
      script.src = "./app.js?v=20261220bentodata2";
      script.onload = resolve;
      script.onerror = function () { reject(new Error("Database loader could not be loaded")); };
      document.head.appendChild(script);
    }).then(function () { return window; });
  }

  function findDataOwner() {
    try {
      if (window.parent && window.parent !== window && window.parent.Sho1re1DataReady) {
        return Promise.resolve(window.parent);
      }
    } catch (_) {}
    if (window.Sho1re1DataReady) return Promise.resolve(window);
    return loadLocalDataScript();
  }

  findDataOwner()
    .then(function (source) {
      return Promise.resolve(source.Sho1re1DataReady).then(function () {
        const places = Array.isArray(source.Sho1re1Places) ? source.Sho1re1Places.slice() : [];
        const media = typeof source.Sho1re1GetMediaItems === "function"
          ? source.Sho1re1GetMediaItems()
          : (Array.isArray(source.Sho1re1MediaItems) ? source.Sho1re1MediaItems : []);
        finish(places.concat(media));
      });
    })
    .catch(function (error) {
      console.warn("Sawantwadi Bento posts could not be loaded:", error);
      finish([]);
    });
})();