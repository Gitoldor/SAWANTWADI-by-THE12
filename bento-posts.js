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
  const savedItemsById = new Map();
  let savedDbPromise = null;
  let parentRequestCounter = 0;
  const viewObservers = [];

  function savedItemId(item) {
    const raw = item && (item.id ?? item.post_id ?? item.postId ?? item._id ?? item.link ?? item.title);
    return raw == null ? "" : String(raw).trim();
  }

  function openSavedDatabase() {
    if (savedDbPromise) return savedDbPromise;
    savedDbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error("Saved posts are unavailable in this browser."));
        return;
      }
      const request = window.indexedDB.open("Sho1re1DB_v4", 1);
      request.onupgradeneeded = function (event) {
        const database = event.target.result;
        if (!database.objectStoreNames.contains("saved_places")) {
          database.createObjectStore("saved_places", { keyPath: "id" });
        }
        if (!database.objectStoreNames.contains("custom_folders")) {
          database.createObjectStore("custom_folders", { keyPath: "name" });
        }
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () {
        savedDbPromise = null;
        reject(request.error || new Error("Could not open saved posts."));
      };
    });
    return savedDbPromise;
  }

  async function readSavedItems() {
    const database = await openSavedDatabase();
    return new Promise(function (resolve, reject) {
      const request = database.transaction("saved_places", "readonly")
        .objectStore("saved_places").getAll();
      request.onsuccess = function () { resolve(request.result || []); };
      request.onerror = function () { reject(request.error); };
    });
  }

  async function writeSavedItem(item) {
    const database = await openSavedDatabase();
    return new Promise(function (resolve, reject) {
      const transaction = database.transaction("saved_places", "readwrite");
      transaction.objectStore("saved_places").put(item);
      transaction.oncomplete = resolve;
      transaction.onerror = function () { reject(transaction.error); };
      transaction.onabort = function () { reject(transaction.error || new Error("Save was cancelled.")); };
    });
  }

  async function deleteSavedItem(id) {
    const database = await openSavedDatabase();
    return new Promise(function (resolve, reject) {
      const transaction = database.transaction("saved_places", "readwrite");
      transaction.objectStore("saved_places").delete(id);
      transaction.oncomplete = resolve;
      transaction.onerror = function () { reject(transaction.error); };
      transaction.onabort = function () { reject(transaction.error || new Error("Remove was cancelled.")); };
    });
  }

  function paintSaveButton(button, saved) {
    button.classList.toggle("is-saved", !!saved);
    button.setAttribute("aria-pressed", String(!!saved));
    button.setAttribute("aria-label", saved ? "Remove saved post" : "Save post");
    button.title = saved ? "Saved" : "Save";
  }

  function requestParentMessage(message, expectedType, timeoutMs) {
    if (window.parent === window || !window.parent) return Promise.resolve(null);
    return new Promise(function (resolve) {
      const requestId = "bento-" + (++parentRequestCounter);
      let settled = false;
      const finish = function (value) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        resolve(value);
      };
      const onMessage = function (event) {
        if (event.source !== window.parent || event.origin !== window.location.origin) return;
        const data = event.data || {};
        if (data.type !== expectedType || data.requestId !== requestId) return;
        finish(data);
      };
      const timer = setTimeout(function () { finish(null); }, timeoutMs || 1200);
      window.addEventListener("message", onMessage);
      window.parent.postMessage(Object.assign({}, message, { requestId: requestId }), window.location.origin);
    });
  }

  async function requestParentSave(id) {
    if (window.parent === window) return null;
    return new Promise(function (resolve) {
      let settled = false;
      const finish = function (value) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        resolve(value);
      };
      const onMessage = function (event) {
        if (event.source !== window.parent || event.origin !== window.location.origin) return;
        const data = event.data || {};
        if (data.type !== "sho-bento-save-result" || String(data.id) !== id) return;
        finish(data);
      };
      const timer = setTimeout(function () { finish(null); }, 7500);
      window.addEventListener("message", onMessage);
      window.parent.postMessage({ type: "sho-bento-save-request", id: id }, window.location.origin);
    });
  }

  async function refreshSavedState() {
    try {
      const items = await readSavedItems();
      savedItemsById.clear();
      items.forEach(function (item) {
        const id = savedItemId(item);
        if (id) savedItemsById.set(id, item);
      });
      const buttons = Array.from(list.querySelectorAll(".sho-bento-post-save"));
      const parentState = await requestParentMessage({
        type: "sho-bento-save-state-query",
        ids: buttons.map(function (button) { return button.dataset.saveId; })
      }, "sho-bento-save-state-result", 900);
      buttons.forEach(function (button) {
        const id = button.dataset.saveId;
        const saved = parentState && Object.prototype.hasOwnProperty.call(parentState.states || {}, id)
          ? !!parentState.states[id]
          : savedItemsById.has(id);
        paintSaveButton(button, saved);
      });
    } catch (error) {
      console.warn("Bento saved state could not be loaded:", error);
    }
  }

  function sharePost(item) {
    const id = savedItemId(item);
    if (!id) return Promise.resolve(false);
    const shareLink = new URL("./index.html", window.location.href);
    shareLink.searchParams.set("post", id);
    const owner = window.parent && window.parent !== window ? window.parent : window;
    const helper = owner.Sho1re1SharedBy || window.Sho1re1SharedBy;
    const sharedBy = helper && typeof helper.getName === "function" ? helper.getName() : "";
    const avatar = helper && typeof helper.getPicture === "function" ? helper.getPicture() : "";
    if (sharedBy) shareLink.searchParams.set("by", sharedBy);
    if (sharedBy && avatar) shareLink.searchParams.set("byAvatar", avatar);
    const note = sharedBy && helper && typeof helper.getMessage === "function" ? helper.getMessage() : "";
    if (note === null) return Promise.resolve(false);
    if (note) shareLink.searchParams.set("note", note);
    const url = shareLink.toString();
    const title = String(item && (item.title || item.name) || "Shared post");
    const shareNavigator = owner.navigator || window.navigator;
    if (typeof shareNavigator.share === "function") {
      // Call immediately from the click handler so the browser's user
      // activation is still valid, even when this page is embedded.
      try {
        return shareNavigator.share.call(shareNavigator, {
          title,
          text: "Check out this post",
          url
        }).then(
          () => true,
          error => {
            if (error && error.name === "AbortError") return false;
            return copyShareLink(url, owner);
          }
        );
      } catch (error) {
        if (error && error.name === "AbortError") return Promise.resolve(false);
        return copyShareLink(url, owner);
      }
    }
    return copyShareLink(url, owner);
  }

  function copyShareLink(url, owner) {
    const candidates = [];
    if (owner && owner.navigator && owner.navigator.clipboard) {
      candidates.push(owner.navigator.clipboard);
    }
    if (window.navigator && window.navigator.clipboard &&
        (!candidates.length || candidates[0] !== window.navigator.clipboard)) {
      candidates.push(window.navigator.clipboard);
    }
    const clipboard = candidates.find(function (candidate) {
      return candidate && typeof candidate.writeText === "function";
    });
    if (clipboard) {
      try {
        return clipboard.writeText.call(clipboard, url).then(
          () => { showActionToast("Link copied!"); return true; },
          () => { window.prompt("Copy this post link:", url); return false; }
        );
      } catch (_) {
        window.prompt("Copy this post link:", url);
        return Promise.resolve(false);
      }
    }
    window.prompt("Copy this post link:", url);
    return Promise.resolve(false);
  }

  function showActionToast(message) {
    let toast = document.getElementById("bentoActionToast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "bentoActionToast";
      toast.className = "bento-action-toast";
      toast.setAttribute("role", "status");
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () {
      toast.classList.remove("is-visible");
    }, 1700);
  }

  function makeActionButton(className, label, svg) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.innerHTML = svg;
    return button;
  }

  function moveCardActionBars() {
    list.querySelectorAll(".sho-bento-post").forEach(function (card) {
      const media = card.querySelector(".sho-bento-post-media");
      const captionRow = card.querySelector(".sho-bento-post-caption-row");
      const actions = card.querySelector(".sho-bento-post-actions");
      if (!media || !captionRow || !actions) return;

      // Keep actions outside portrait/reel media, but overlay them on
      // landscape/long-form media. Square cards retain the grid-mode behavior.
      const isVertical = card.classList.contains("sho-bento-post--reel");
      const isHorizontal = card.classList.contains("sho-bento-post--long");
      const target = isVertical
        ? captionRow
        : isHorizontal
          ? media
          : (twoColumnMode ? media : captionRow);
      if (actions.parentElement === target) return;
      const before = actions.getBoundingClientRect();
      target.appendChild(actions);
      const after = actions.getBoundingClientRect();
      const dx = before.left - after.left;
      const dy = before.top - after.top;
      if (!dx && !dy) return;
      const reduceMotion = window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduceMotion || typeof actions.animate !== "function") return;
      try {
        actions.animate([
          { transform: "translate3d(" + dx + "px," + dy + "px,0) scale(.92)", opacity: .65 },
          { transform: "translate3d(0,0,0) scale(1)", opacity: 1 }
        ], {
          duration: 360,
          easing: "cubic-bezier(.16,1,.3,1)"
        });
      } catch (_) {}
    });
  }

  function applyGridMode() {
    list.classList.toggle("is-two-column", twoColumnMode);
    loading.classList.toggle("is-two-column", twoColumnMode);
    gridToggle.textContent = twoColumnMode ? "Show 1×" : "Show 2×";
    gridToggle.setAttribute("aria-pressed", String(twoColumnMode));
    gridToggle.setAttribute(
      "aria-label",
      twoColumnMode ? "Switch to one-column grid" : "Switch to two-column grid"
    );
    moveCardActionBars();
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

  function cancelGridFlipAnimations() {
    if (gridFlipFrame) {
      cancelAnimationFrame(gridFlipFrame);
      gridFlipFrame = 0;
    }
    gridFlipAnimations.forEach(function (animation) {
      try { animation.cancel(); } catch (_) {}
    });
    gridFlipAnimations.clear();
  }

  function animateGridModeChange() {
    // Keep the live, on-screen position when the user taps again mid-motion.
    const origins = captureVisibleCardOrigins();
    const triggerRect = gridToggle.getBoundingClientRect();
    const triggerX = triggerRect.left + triggerRect.width / 2;
    const triggerY = triggerRect.top + triggerRect.height / 2;
    cancelGridFlipAnimations();

    twoColumnMode = !twoColumnMode;
    applyGridMode();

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
  window.addEventListener("focus", refreshSavedState);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) refreshSavedState();
  }, { passive: true });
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

  function makeCard(item, index) {
    const kind = cardKind(item);
    const title = String(item && item.title || item && item.name || "Untitled");
    const imageUrl = safeUrl(item && (
      item.thumbnail || item.thumbnail_url || item.thumbnailUrl ||
      item.image || item.image_url || item.imageUrl ||
      item.cover || item.cover_url || item.coverUrl || item.poster
    ));
    const link = safeUrl(item && item.link);
    const id = savedItemId(item);
    // Analytics must use the canonical database post ID, not a display/save ID
    // that may be prefixed for legacy media feeds.
    const analyticsId = String(item && (item.analyticsPostId || item.id) || id || "").trim();
    const card = document.createElement("article");
    card.className = "sho-bento-post sho-bento-post--" + kind;
    card.tabIndex = link ? 0 : -1;
    if (link) card.setAttribute("role", "link");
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

    card.addEventListener("click", function (event) {
      if (event.target.closest(".sho-bento-post-actions")) return;
      if (link) window.open(link, "_top");
    });
    card.addEventListener("keydown", function (event) {
      if (!link || event.target !== card || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      window.open(link, "_top");
    });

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

    if(item&&item.product_title&&item.product_image&&item.product_link){
      const productButton=makeActionButton("sho1re1-product-button","View attached product",'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h12l1 14H5L6 7Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>');
      productButton.addEventListener("click",function(event){event.preventDefault();event.stopPropagation();if(window.Sho1re1OpenProductPopup)window.Sho1re1OpenProductPopup({title:item.product_title,image:item.product_image,link:item.product_link,products:item.products||item.products_json});});
      media.appendChild(productButton);
    }

    const actions = document.createElement("span");
    actions.className = "sho-bento-post-actions";
    let statsNode = null;
    const saveButton = makeActionButton(
      "sho-bento-post-action sho-bento-post-save",
      "Save post",
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3H7c-1.1 0-2 .9-2 2v18l5-3 5 3V5c0-1.1-.9-2-2-2z"/></svg>'
    );
    saveButton.dataset.saveId = id;
    saveButton.disabled = !id;
    paintSaveButton(saveButton, !!id && savedItemsById.has(id));
    saveButton.addEventListener("click", async function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (!id || saveButton.disabled) return;
      saveButton.disabled = true;
      saveButton.setAttribute("aria-busy", "true");
      try {
        const parentResult = await requestParentSave(id);
        if (parentResult && parentResult.available) {
          paintSaveButton(saveButton, !!parentResult.saved);
          if (parentResult.saved) {
            const existing = savedItemsById.get(id);
            if (!existing) savedItemsById.set(id, Object.assign({}, item, {
              id: item.id != null ? item.id : id,
              folders: ["Default"]
            }));
          } else {
            savedItemsById.delete(id);
          }
        } else {
          const existing = savedItemsById.get(id);
          if (existing) {
            await deleteSavedItem(existing.id);
            savedItemsById.delete(id);
            paintSaveButton(saveButton, false);
          } else {
            const saved = Object.assign({}, item, {
              id: item.id != null ? item.id : id,
              folders: ["Default"]
            });
            await writeSavedItem(saved);
            savedItemsById.set(id, saved);
            paintSaveButton(saveButton, true);
          }
        }
      } catch (error) {
        console.error("Bento save action failed:", error);
        showActionToast("Couldn't update saved posts");
      } finally {
        saveButton.disabled = false;
        saveButton.removeAttribute("aria-busy");
      }
    });


    const likeButton = makeActionButton(
      "sho-bento-post-action sho-bento-post-like",
      "Like post",
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 5.1-8.8 11-8.8 11s-8.8-5.9-8.8-11A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 8.8 2.4Z"/></svg>'
    );
    likeButton.dataset.analyticsPostId=analyticsId;
    const initialLikes = Number(item && (item.likes ?? item.like_count) || 0);
    likeButton.setAttribute("aria-label", "Like post · " + initialLikes);
    likeButton.title = initialLikes.toLocaleString() + " likes";
    likeButton.dataset.count=String(initialLikes);
    likeButton.addEventListener("click", async function(event){
      event.preventDefault(); event.stopPropagation();
      if(!window.Sho1re1PostAnalytics){showActionToast("Analytics did not load");return;}
      likeButton.disabled=true;
      try{
        const data=await window.Sho1re1PostAnalytics.track(analyticsId,likeButton.classList.contains("is-liked")?"unlike":"like");
        likeButton.classList.toggle("is-liked",!!Number(data.liked));
        likeButton.setAttribute("aria-label",(Number(data.liked)?"Unlike":"Like")+" post · "+Number(data.likes||0));
        likeButton.title=Number(data.likes||0).toLocaleString()+" likes";
        likeButton.dataset.count=String(data.likes||0);
        if(statsNode)statsNode.textContent=Number(data.views||0).toLocaleString()+" views · "+Number(data.likes||0).toLocaleString()+" likes · "+Number(data.shares||0).toLocaleString()+" shares";
      }catch(error){showActionToast("Couldn't update like");}
      finally{likeButton.disabled=false;}
    });

    const shareButton = makeActionButton(
      "sho-bento-post-action sho-bento-post-share",
      "Share post",
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>'
    );
    shareButton.disabled = !id;
    shareButton.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();

      // Share analytics are click-based: count the tap on this existing
      // card button, regardless of whether the system share sheet is later
      // completed or dismissed.
      const analytics=window.Sho1re1PostAnalytics;
      if(analytics&&typeof analytics.track==="function"){
        analytics.track(analyticsId,"share").then(data=>{
          if(statsNode)statsNode.textContent=Number(data.views||0).toLocaleString()+" views · "+Number(data.likes||0).toLocaleString()+" likes · "+Number(data.shares||0).toLocaleString()+" shares";
        }).catch(error=>{
          console.error("Post share click analytics failed", {postId:id,error:error&&error.message});
          showActionToast("Share count couldn't update");
        });
      }else{
        showActionToast("Share analytics did not load");
      }

      try{
        Promise.resolve(sharePost(item)).catch(error=>{
          console.error("Post share action failed",error);
          showActionToast("Couldn't share this post");
        });
      }catch(error){
        console.error("Post share action failed",error);
        showActionToast("Couldn't share this post");
      }
    });
    actions.append(likeButton, saveButton, shareButton);

    const captionRow = document.createElement("div");
    captionRow.className = "sho-bento-post-caption-row";
    const caption = document.createElement("span");
    caption.className = "sho-bento-post-caption";
    caption.textContent = title;
    captionRow.append(caption, actions);

    media.appendChild(actions);
    card.append(media, captionRow);
    card.dataset.bentoIndex = String(index);
    card.dataset.postId = id;
    const analytics=window.Sho1re1PostAnalytics;
    if(analytics&&id){
      statsNode=document.createElement("span");
      statsNode.className="sho-bento-post-stats";
      statsNode.textContent=Number(item.views||item.view_count||0).toLocaleString()+" views · "+initialLikes.toLocaleString()+" likes · "+Number(item.shares||item.share_count||0).toLocaleString()+" shares";
      captionRow.appendChild(statsNode);
      const observer=analytics.observe(card,analyticsId,data=>{
        statsNode.textContent=Number(data.views||0).toLocaleString()+" views · "+Number(data.likes||0).toLocaleString()+" likes · "+Number(data.shares||0).toLocaleString()+" shares";
      });
      if(observer)viewObservers.push(observer);
    }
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
    // Keep one randomized baseline so loading interests never reshuffles the
    // feed. Matching posts receive the same strong boost as the map carousel.
    const baseline = shuffle(items.slice());

    function render(interests) {
      const ranking = window.Sho1re1RecommendationRanking ||
        (window.parent && window.parent.Sho1re1RecommendationRanking);
      const ordered = interests && interests.length && ranking
        ? ranking.rank(baseline, interests)
        : baseline.slice();

      if (!ordered.length) {
        empty.hidden = false;
        empty.style.display = "block";
        count.textContent = "0 posts";
        applySearch(activeQuery);
        loading.hidden = true;
        loading.style.display = "none";
        return;
      }

      viewObservers.splice(0).forEach(observer => observer.disconnect());
      const fragment = document.createDocumentFragment();
      ordered.forEach((item, index) => fragment.appendChild(makeCard(item, index)));
      list.replaceChildren(fragment);
      moveCardActionBars();
      applySearch(activeQuery);
      refreshSavedState();

      requestAnimationFrame(function () {
        loading.hidden = true;
        loading.style.display = "none";
      });
    }

    // Render immediately; recommendations must never delay the feed.
    render([]);
    const profile = window.Sho1re1RecommendationProfile ||
      (window.parent && window.parent.Sho1re1RecommendationProfile);
    if (profile && typeof profile.load === "function") {
      profile.load().then(function (interests) {
        if (Array.isArray(interests) && interests.length) render(interests);
      });
    }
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

        // Use a random real database item as each Explore bento category
        // thumbnail. Reuse the data already loaded for the feed.
        function bentoImage(item) {
          const raw = item && (
            item.thumbnail || item.thumbnail_url || item.thumbnailUrl ||
            item.image || item.image_url || item.imageUrl ||
            item.cover || item.cover_url || item.coverUrl || item.poster
          );
          return safeUrl(raw);
        }
        function randomWithImage(items) {
          const candidates = (items || []).filter(function (item) {
            return !!bentoImage(item);
          });
          return candidates.length
            ? candidates[Math.floor(Math.random() * candidates.length)]
            : null;
        }
        function setBentoThumbnail(selector, item) {
          if (!item) return;
          const tile = document.querySelector(selector);
          const image = tile && tile.querySelector("img");
          const url = bentoImage(item);
          if (!image || !url) return;
          image.src = url;
          image.removeAttribute("srcset");
        }
        function mediaType(item) {
          return String(
            item && (item.contentKind || item.content_kind || item.type || item.subtype) || ""
          ).toLowerCase().replace(/[\\s-]+/g, "_");
        }

        const shorts = media.filter(function (item) {
          return ["short", "shorts", "reel"].includes(mediaType(item));
        });
        const longForms = media.filter(function (item) {
          return ["long_form", "video", "longform"].includes(mediaType(item));
        });
        const posts = media.filter(function (item) {
          return ["post", "posts"].includes(mediaType(item));
        });

        setBentoThumbnail(".tile--shorts", randomWithImage(shorts));
        setBentoThumbnail(".tile--places", randomWithImage(places));
        setBentoThumbnail(".tile--square-top", randomWithImage(posts));
        setBentoThumbnail(".tile--longform", randomWithImage(longForms));
        setBentoThumbnail(".tile--square-bottom", randomWithImage(posts));

        finish(places.concat(media));
      });
    })
    .catch(function (error) {
      console.warn("Sawantwadi Bento posts could not be loaded:", error);
      finish([]);
    });
})();