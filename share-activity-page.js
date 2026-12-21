(() => {
  "use strict";

  const activity = window.Sho1re1LocalShareActivity;
  const $ = id => document.getElementById(id);
  const inboxView = $("inboxView");
  const conversationView = $("conversationView");
  const peopleList = $("peopleList");
  const searchInput = $("searchInput");
  let activeName = "";
  let activeKey = "";
  let contentFeed = [];
  let contentReadyPromise = null;
  let conversationItems = [];
  let inboxScrollY = 0;
  let navigationBusy = false;
  let searchIconToken = 0;
  let searchPanelToken = 0;
  let headerCopyToken = 0;

  function initials(value) {
    const words = String(value || "").trim().split(/\s+/).filter(Boolean);
    return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || "?").slice(0, 2)).toUpperCase();
  }

  function relativeTime(value) {
    const time = Number(value);
    if (!Number.isFinite(time) || !time) return "";
    const delta = Math.max(0, Date.now() - time);
    const minutes = Math.floor(delta / 60000);
    if (minutes < 1) return "now";
    if (minutes < 60) return minutes + "m";
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + "h";
    const days = Math.floor(hours / 24);
    if (days < 7) return days + "d";
    return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" }).format(new Date(time));
  }

  function fullTime(value) {
    const date = new Date(Number(value));
    if (!Number.isFinite(date.getTime())) return "Opened recently";
    return new Intl.DateTimeFormat(undefined, {
      day: "numeric", month: "short", hour: "numeric", minute: "2-digit"
    }).format(date);
  }

  function shareLabel(type) {
    if (type === "post") return "Shared a post";
    if (type === "location") return "Shared a location";
    if (type === "collection") return "Shared a collection";
    if (type === "message") return "Sent a message";
    return "Shared a notification";
  }

  function motionReduced() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function animateSharedAvatar(fromElement, toElement) {
    if (!fromElement || !toElement || motionReduced() ||
        typeof fromElement.cloneNode !== "function" || typeof fromElement.animate !== "function") return null;
    const from = fromElement.getBoundingClientRect();
    const to = toElement.getBoundingClientRect();
    if (!from.width || !from.height || !to.width || !to.height) return null;

    const clone = fromElement.cloneNode(true);
    clone.removeAttribute("id");
    clone.setAttribute("aria-hidden", "true");
    Object.assign(clone.style, {
      position: "fixed", left: from.left + "px", top: from.top + "px",
      width: from.width + "px", height: from.height + "px", margin: "0",
      zIndex: "40", pointerEvents: "none", transformOrigin: "top left",
      borderRadius: "50%", overflow: "hidden", willChange: "transform"
    });
    document.body.appendChild(clone);

    const fromOpacity = fromElement.style.opacity;
    const toOpacity = toElement.style.opacity;
    fromElement.style.opacity = "0";
    toElement.style.opacity = "0";

    const animation = clone.animate([
      { transform: "translate3d(0,0,0) scale(1,1)" },
      {
        transform: "translate3d(" + (to.left - from.left) + "px," +
          (to.top - from.top) + "px,0) scale(" +
          (to.width / from.width) + "," + (to.height / from.height) + ")"
      }
    ], { duration: 440, easing: "cubic-bezier(.2,.78,.22,1)" });

    const cleanup = () => {
      clone.remove();
      fromElement.style.opacity = fromOpacity;
      toElement.style.opacity = toOpacity;
    };
    animation.addEventListener("finish", cleanup, { once: true });
    animation.addEventListener("cancel", cleanup, { once: true });
    return animation;
  }

  function animateViewTransition(fromView, toView, direction) {
    if (motionReduced() || typeof fromView.animate !== "function") {
      fromView.classList.add("hidden");
      toView.classList.remove("hidden");
      return Promise.resolve();
    }
    const rect = fromView.getBoundingClientRect();
    const savedStyle = {
      position: fromView.style.position, top: fromView.style.top,
      left: fromView.style.left, width: fromView.style.width,
      height: fromView.style.height, margin: fromView.style.margin,
      zIndex: fromView.style.zIndex, pointerEvents: fromView.style.pointerEvents
    };
    Object.assign(fromView.style, {
      position: "fixed", top: rect.top + "px", left: rect.left + "px",
      width: rect.width + "px", height: rect.height + "px",
      margin: "0", zIndex: "4", pointerEvents: "none"
    });
    toView.classList.remove("hidden");

    const forward = direction === "forward";
    const exitX = forward ? -18 : 18;
    const enterX = forward ? 22 : -22;
    const outgoing = fromView.animate([
      { opacity: 1, transform: "translate3d(0,0,0) scale(1)" },
      { opacity: 0, transform: "translate3d(" + exitX + "px,0,0) scale(.99)" }
    ], { duration: 330, easing: "cubic-bezier(.4,0,.2,1)" });
    const incoming = toView.animate([
      { opacity: 0, transform: "translate3d(" + enterX + "px,0,0) scale(.99)" },
      { opacity: 1, transform: "translate3d(0,0,0) scale(1)" }
    ], { duration: 390, easing: "cubic-bezier(.18,.72,.2,1)" });

    return Promise.all([outgoing.finished.catch(() => {}), incoming.finished.catch(() => {})]).then(() => {
      fromView.classList.add("hidden");
      Object.assign(fromView.style, savedStyle);
    });
  }

  function animateHeaderCopy(title, subtitle) {
    const copy = document.querySelector(".topbar-copy");
    const token = ++headerCopyToken;
    const update = () => {
      $("heading").textContent = title;
      $("subtitle").textContent = subtitle;
    };
    if (motionReduced() || !copy || typeof copy.animate !== "function") {
      update();
      return;
    }
    const outgoing = copy.animate([
      { opacity: 1, transform: "translateY(0)" },
      { opacity: 0, transform: "translateY(-5px)" }
    ], { duration: 105, easing: "ease-in" });
    outgoing.finished.then(() => {
      if (token !== headerCopyToken) return;
      update();
      copy.animate([
        { opacity: 0, transform: "translateY(5px)" },
        { opacity: 1, transform: "translateY(0)" }
      ], { duration: 190, easing: "cubic-bezier(.2,.8,.2,1)" });
    }, () => {});
  }

  function animateMessageEntrance(container) {
    if (!container || motionReduced()) return;
    Array.from(container.querySelectorAll(".message-row")).slice(0, 8).forEach((row, index) => {
      if (typeof row.animate !== "function") return;
      row.animate([
        { opacity: 0, transform: "translate3d(0,12px,0) scale(.99)" },
        { opacity: 1, transform: "translate3d(0,0,0) scale(1)" }
      ], {
        duration: 340, delay: Math.min(index, 6) * 34,
        easing: "cubic-bezier(.2,.72,.22,1)"
      });
    });
  }

  function animateSearchIcon(button, opening) {
    const icon = button && button.querySelector("svg");
    if (!icon) return;
    const searchMarkup = '<circle cx="10.8" cy="10.8" r="6.6"></circle><path d="m16 16 4.2 4.2"></path>';
    const closeMarkup = '<path d="M6 6l12 12M18 6 6 18"></path>';
    const token = ++searchIconToken;
    if (typeof icon.getAnimations === "function") icon.getAnimations().forEach(animation => animation.cancel());
    const markup = opening ? closeMarkup : searchMarkup;
    if (motionReduced() || typeof icon.animate !== "function") {
      icon.innerHTML = markup;
      return;
    }
    const swap = () => {
      if (token !== searchIconToken) return;
      icon.innerHTML = markup;
      icon.animate([
        { opacity: 0, transform: "rotate(-35deg) scale(.72)" },
        { opacity: 1, transform: "rotate(0deg) scale(1)" }
      ], { duration: 150, easing: "cubic-bezier(.2,.8,.2,1)" });
    };
    const fade = icon.animate([
      { opacity: 1, transform: "rotate(0deg) scale(1)" },
      { opacity: 0, transform: "rotate(35deg) scale(.72)" }
    ], { duration: 105, easing: "ease-in" });
    fade.finished.then(swap, swap);
  }

  function resetSearchIcon(button) {
    searchIconToken += 1;
    const icon = button && button.querySelector("svg");
    if (icon && typeof icon.getAnimations === "function") icon.getAnimations().forEach(animation => animation.cancel());
    if (icon) icon.innerHTML = '<circle cx="10.8" cy="10.8" r="6.6"></circle><path d="m16 16 4.2 4.2"></path>';
  }

  function animateSearchPanel(panel, button, opening) {
    const token = ++searchPanelToken;
    const input = panel.querySelector("input");
    if (opening) {
      animateSearchIcon(button, true);
      panel.classList.remove("hidden");
      if (motionReduced() || typeof panel.animate !== "function") return null;
      const fullWidth = panel.getBoundingClientRect().width;
      panel.style.width = "52px";
      panel.style.marginLeft = "auto";
      panel.style.overflow = "hidden";
      input.style.opacity = "0";
      const animation = panel.animate([
        { width: "52px", opacity: .82, transform: "translateY(-5px)" },
        { width: fullWidth + "px", opacity: 1, transform: "translateY(0)" }
      ], { duration: 330, easing: "cubic-bezier(.18,.75,.22,1)" });
      animation.addEventListener("finish", () => {
        if (token !== searchPanelToken) return;
        panel.style.width = "";
        panel.style.marginLeft = "";
        panel.style.overflow = "";
        input.style.opacity = "";
      }, { once: true });
      return animation;
    }

    animateSearchIcon(button, false);
    if (motionReduced() || typeof panel.animate !== "function") {
      panel.classList.add("hidden");
      return null;
    }
    const fullWidth = panel.getBoundingClientRect().width;
    panel.style.width = fullWidth + "px";
    panel.style.marginLeft = "auto";
    panel.style.overflow = "hidden";
    input.style.opacity = "0";
    const animation = panel.animate([
      { width: fullWidth + "px", opacity: 1, transform: "translateY(0)" },
      { width: "52px", opacity: .82, transform: "translateY(-4px)" }
    ], { duration: 250, easing: "cubic-bezier(.4,0,.2,1)" });
    animation.addEventListener("finish", () => {
      if (token !== searchPanelToken) return;
      panel.classList.add("hidden");
      panel.style.width = "";
      panel.style.marginLeft = "";
      panel.style.overflow = "";
      input.style.opacity = "";
    }, { once: true });
    return animation;
  }

  function safeUrl(value) {
    try {
      const url = new URL(String(value || ""), document.baseURI);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch (_) {
      return "";
    }
  }

  function setAvatar(element, name, imageUrl) {
    element.replaceChildren();
    element.classList.remove("has-photo");
    const src = safeUrl(imageUrl);
    if (!src) {
      element.textContent = initials(name);
      return;
    }
    const image = document.createElement("img");
    image.src = src;
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    image.addEventListener("error", () => {
      element.classList.remove("has-photo");
      element.textContent = initials(name);
    }, { once: true });
    element.classList.add("has-photo");
    element.appendChild(image);
  }

  function makeAvatar(name, imageUrl, extraClass) {
    const avatar = document.createElement("span");
    avatar.className = "avatar" + (extraClass ? " " + extraClass : "");
    avatar.setAttribute("aria-hidden", "true");
    setAvatar(avatar, name, imageUrl);
    return avatar;
  }

  function normalizeFeed(items) {
    return (Array.isArray(items) ? items : []).map((item, index) => {
      if (!item || typeof item !== "object") return null;
      const copy = { ...item };
      if (copy.id === undefined || copy.id === null || String(copy.id).trim() === "") {
        copy.id = copy.post_id || copy.postId || copy.sourceId || copy.link ||
          copy.title || ("content_" + index + "_" + (copy.lat ?? "") + "_" + (copy.lng ?? ""));
      }
      return copy;
    }).filter(Boolean);
  }

  function readCachedFeed() {
    const keys = ["sho1re1_d1_places_cache_v1", "sho1re1_d1_media_cache_v1"];
    const cached = [];
    keys.forEach(key => {
      try {
        const items = JSON.parse(localStorage.getItem(key) || "[]");
        if (Array.isArray(items)) cached.push(...items);
      } catch (_) {}
    });
    return normalizeFeed(cached);
  }

  function findSharedContent(item) {
    const id = String(item && item.contentId || "");
    if (!id) return null;
    return contentFeed.find(post => {
      const postId = post.id ?? post.post_id ?? post.postId ?? post._id ?? post.sourceId ?? post.link;
      return postId != null && String(postId) === id;
    }) || null;
  }

  function loadContentFeed() {
    if (contentReadyPromise) return contentReadyPromise;
    contentReadyPromise = Promise.resolve().then(() => {
      const cached = readCachedFeed();
      contentFeed = cached;
      const savedPosts = activity.list().flatMap(person =>
        activity.getConversation(person.name).filter(entry => entry.type === "post")
      );
      const allPostsCached = savedPosts.length > 0 &&
        savedPosts.every(entry => !!findSharedContent(entry));
      if (allPostsCached) return cached;

      if (window.Sho1re1DataReady) {
        return window.Sho1re1DataReady.then(() => {
          const places = Array.isArray(window.Sho1re1Places) ? window.Sho1re1Places : [];
          const media = typeof window.Sho1re1GetMediaItems === "function"
            ? window.Sho1re1GetMediaItems()
            : (Array.isArray(window.Sho1re1MediaItems) ? window.Sho1re1MediaItems : []);
          contentFeed = normalizeFeed(places.concat(media));
          return contentFeed;
        });
      }

      return new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-shared-post-data]');
        if (existing) {
          existing.addEventListener("load", resolve, { once: true });
          existing.addEventListener("error", reject, { once: true });
          return;
        }
        const script = document.createElement("script");
        script.src = "./app.js?v=20261220bentodata2";
        script.dataset.sharedPostData = "true";
        script.onload = resolve;
        script.onerror = () => reject(new Error("Shared post data could not be loaded"));
        document.head.appendChild(script);
      }).then(() => {
        if (!window.Sho1re1DataReady) throw new Error("Shared post data did not initialize");
        return window.Sho1re1DataReady;
      }).then(() => {
        const places = Array.isArray(window.Sho1re1Places) ? window.Sho1re1Places : [];
        const media = typeof window.Sho1re1GetMediaItems === "function"
          ? window.Sho1re1GetMediaItems()
          : (Array.isArray(window.Sho1re1MediaItems) ? window.Sho1re1MediaItems : []);
        contentFeed = normalizeFeed(places.concat(media));
        return contentFeed;
      });
    }).catch(error => {
      console.warn("Shared post previews could not be hydrated:", error);
      return contentFeed;
    });
    return contentReadyPromise;
  }

  function showEmpty(container, title, message) {
    container.replaceChildren();
    const state = document.createElement("div");
    state.className = "empty-state";
    const icon = document.createElement("div");
    icon.className = "empty-icon";
    icon.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v9a2.5 2.5 0 0 1-2.5 2.5H10l-5 4v-4.5A2.5 2.5 0 0 1 4 14z"/><path d="M8 8h8M8 12h5"/></svg>';
    const heading = document.createElement("div");
    heading.className = "empty-title";
    heading.textContent = title;
    const copy = document.createElement("div");
    copy.className = "empty-copy";
    copy.textContent = message;
    state.append(icon, heading, copy);
    container.appendChild(state);
  }

  function personRow(person) {
    const recentItems = activity.getConversation(person.name);
    const recent = recentItems[0];
    const row = document.createElement("button");
    row.type = "button";
    row.className = "person";
    row.dataset.personKey = person.key;

    const avatar = makeAvatar(person.name, person.avatar, "person-avatar");

    const copy = document.createElement("span");
    copy.className = "person-copy";
    const line = document.createElement("span");
    line.className = "person-line";
    const name = document.createElement("span");
    name.className = "person-name";
    name.textContent = person.name;
    const time = document.createElement("span");
    time.className = "person-time";
    time.textContent = relativeTime(person.lastOpened);
    line.append(name, time);

    const preview = document.createElement("span");
    preview.className = "person-preview";
    const viewed = activity.getConversationState
      ? activity.getConversationState(person.name) : { lastViewedAt: 0 };
    const unseen = recentItems.filter(item =>
      Number(item.firstOpened) > Number(viewed.lastViewedAt || 0)
    );
    const newestUnseen = unseen[0];
    if (newestUnseen) {
      const newLabel = document.createElement("strong");
      newLabel.className = "person-new-label";
      newLabel.textContent = "New " + displayKind(newestUnseen);
      preview.appendChild(newLabel);
      if (newestUnseen.type === "message" && newestUnseen.message) {
        preview.appendChild(document.createTextNode(" · " + newestUnseen.message));
      } else if (newestUnseen.type === "location" && newestUnseen.locationTitle) {
        preview.appendChild(document.createTextNode(" · " + newestUnseen.locationTitle));
      } else if (newestUnseen.type === "post" && newestUnseen.contentId) {
        preview.appendChild(document.createTextNode(" · " + newestUnseen.contentId));
      }
    } else {
      preview.textContent = recent
        ? (recent.type === "message"
            ? recent.message || "Sent a message"
            : recent.type === "location"
              ? shareLabel(recent.type) + (recent.locationTitle ? " · " + recent.locationTitle : "")
              : shareLabel(recent.type) + (recent.type === "post" ? " · " + recent.contentId : ""))
        : "Shared something with you";
    }
    copy.append(line, preview);

    const trailing = document.createElement("span");
    trailing.className = "person-trailing";
    const count = document.createElement("span");
    count.className = "link-count";
    count.textContent = person.count + (person.count === 1 ? " item" : " items");
    const arrow = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    arrow.setAttribute("viewBox", "0 0 24 24");
    arrow.setAttribute("class", "person-arrow");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "m9 18 6-6-6-6");
    arrow.appendChild(path);
    trailing.append(count, arrow);

    row.append(avatar, copy, trailing);
    row.addEventListener("click", () => openConversation(person.name, person.key, row));
    return row;
  }

  function renderPeople() {
    const query = String(searchInput.value || "").trim().toLocaleLowerCase();
    const people = activity.list().filter(person => person.name.toLocaleLowerCase().includes(query));
    peopleList.replaceChildren();
    if (!people.length) {
      showEmpty(
        peopleList,
        query ? "No results" : "Nothing here yet",
        query ? "Try another name." : "When you open a link shared by someone, their conversation will appear here."
      );
      return;
    }
    people.forEach(person => peopleList.appendChild(personRow(person)));
  }

  function getPostTitle(post) {
    return String(post && (post.title || post.name || post.caption) || "Shared post");
  }

  function getPostImage(post) {
    return safeUrl(post && (
      post.thumbnail || post.thumbnail_url || post.thumbnailUrl ||
      post.image || post.image_url || post.imageUrl ||
      post.cover || post.cover_url || post.coverUrl || post.poster
    ));
  }

  function getPostKind(post) {
    const raw = String(post && (
      post.contentKind || post.content_kind || post.mediaType ||
      post.media_type || post.type || post.kind || post.subtype
    ) || "").toLowerCase().replace(/[\\s-]+/g, "_");
    if (raw.includes("reel")) return "reel";
    if (raw.includes("short")) return "short";
    if (raw.includes("long_form") || raw.includes("video")) return "video";
    return "post";
  }

  function displayKind(item) {
    if (item.type === "message") return "Message";
    if (item.type === "location") return "Location";
    if (item.type === "post") {
      const kind = getPostKind(findSharedContent(item));
      return kind === "reel" ? "Reel" : kind === "short" ? "Short" :
        kind === "video" ? "Video" : "Post";
    }
    return item.type === "collection" ? "Collection" : "Notification";
  }

  function openOriginalPost(item) {
    const href = safeUrl(item.href);
    return href || location.origin + "/";
  }

  function buildPostPreview(item) {
    const post = findSharedContent(item);
    const kind = getPostKind(post);
    const mediaKind = kind === "video" || kind === "long" ? "long" :
      kind === "reel" || kind === "short" ? "short" : "post";
    const preview = document.createElement("a");
    preview.className = "post-preview-link post-preview-link--" + mediaKind;
    preview.href = openOriginalPost(item);
    preview.target = "_blank";
    preview.rel = "noopener";

    const imageUrl = getPostImage(post);
    const media = document.createElement("span");
    media.className = "post-preview-media post-preview-media--" + mediaKind;
    if (imageUrl) {
      const image = document.createElement("img");
      image.src = imageUrl;
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      image.referrerPolicy = "no-referrer";
      media.appendChild(image);
    } else {
      const placeholder = document.createElement("span");
      placeholder.className = "post-preview-placeholder";
      placeholder.textContent = "Post";
      media.appendChild(placeholder);
    }

    const title = document.createElement("div");
    title.className = "post-preview-title";
    title.textContent = getPostTitle(post) === "Shared post"
      ? "Post · " + item.contentId
      : getPostTitle(post);

    preview.append(media, title);
    preview.setAttribute("aria-label", "Shared post: " + title.textContent);
    return preview;
  }


  function buildLocationPreview(item) {
    const parts = String(item && item.contentId || "").split(",");
    const lat = Number(parts[0]);
    const lng = Number(parts[1]);
    const preview = document.createElement("a");
    preview.className = "location-preview";
    preview.href = openOriginalPost(item);
    preview.target = "_blank";
    preview.rel = "noopener";
    preview.setAttribute("aria-label", "Open shared location: " +
      (item.locationTitle || "Shared spot"));

    const map = document.createElement("span");
    map.className = "location-map-preview";
    map.setAttribute("role", "img");
    map.setAttribute("aria-label", "Map with a pin at " +
      lat.toFixed(6) + ", " + lng.toFixed(6));

    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      const zoom = 15;
      const tileCount = Math.pow(2, zoom);
      const tileLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
      const radians = tileLat * Math.PI / 180;
      const x = ((lng + 180) / 360) * tileCount;
      const y = ((1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2) * tileCount;
      const tileX = Math.floor(x - 0.5);
      const tileY = Math.max(0, Math.min(tileCount - 2, Math.floor(y - 0.5)));
      const markerX = (x - tileX) * 256;
      const markerY = (y - tileY) * 256;

      const tiles = document.createElement("span");
      tiles.className = "location-map-tiles";
      tiles.style.left = "50%";
      tiles.style.top = "50%";
      tiles.style.transform = "translate(" + (-markerX) + "px," + (-markerY) + "px)";
      for (let row = 0; row < 2; row += 1) {
        for (let column = 0; column < 2; column += 1) {
          const image = document.createElement("img");
          const wrappedX = ((tileX + column) % tileCount + tileCount) % tileCount;
          image.src = "https://tile.openstreetmap.org/" + zoom + "/" +
            wrappedX + "/" + (tileY + row) + ".png";
          image.alt = "";
          image.loading = "lazy";
          image.decoding = "async";
          image.draggable = false;
          image.style.left = (column * 256) + "px";
          image.style.top = (row * 256) + "px";
          image.addEventListener("error", () => { image.style.display = "none"; }, { once: true });
          tiles.appendChild(image);
        }
      }
      map.appendChild(tiles);
    }

    const pin = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    pin.setAttribute("viewBox", "0 0 32 40");
    pin.setAttribute("class", "location-map-pin");
    pin.setAttribute("aria-hidden", "true");
    const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
    shape.setAttribute("d", "M16 39S29 25.8 29 16A13 13 0 1 0 3 16C3 25.8 16 39 16 39Z");
    shape.setAttribute("fill", "#171717");
    shape.setAttribute("stroke", "#fff");
    shape.setAttribute("stroke-width", "1.5");
    const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    dot.setAttribute("cx", "16");
    dot.setAttribute("cy", "16");
    dot.setAttribute("r", "4.5");
    dot.setAttribute("fill", "#fff");
    pin.append(shape, dot);

    const attribution = document.createElement("span");
    attribution.className = "location-map-attribution";
    attribution.textContent = "© OpenStreetMap contributors";
    map.append(pin, attribution);

    const title = document.createElement("div");
    title.className = "location-preview-title";
    title.textContent = item.locationTitle || "Shared spot";
    const coordinates = document.createElement("div");
    coordinates.className = "location-preview-coordinates";
    coordinates.textContent = Number.isFinite(lat) && Number.isFinite(lng)
      ? lat.toFixed(5) + ", " + lng.toFixed(5)
      : "Location";

    preview.append(map, title, coordinates);
    return preview;
  }

  function buildGenericPreview(item) {
    const card = document.createElement("div");
    card.className = "shared-card";
    const head = document.createElement("div");
    head.className = "shared-card-head";
    const icon = document.createElement("span");
    icon.className = "type-icon";
    icon.innerHTML = item.type === "collection"
      ? '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/></svg>';
    const copy = document.createElement("div");
    copy.className = "shared-card-copy";
    const title = document.createElement("div");
    title.className = "shared-card-title";
    title.textContent = item.type === "collection" ? "Shared collection" : "Shared notification";
    const id = document.createElement("div");
    id.className = "shared-card-id";
    id.textContent = String(item.contentId || "");
    copy.append(title, id);
    head.append(icon, copy);
    const footer = document.createElement("div");
    footer.className = "shared-card-foot";
    const note = document.createElement("span");
    note.className = "opened-count";
    note.textContent = "Shared with you";
    const link = document.createElement("a");
    link.className = "open-original";
    link.href = openOriginalPost(item);
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = item.type === "collection" ? "View collection" : "Open";
    footer.append(note, link);
    card.append(head, footer);
    return card;
  }

  function buildShareNote(item) {
    const note = String(item && item.note || "").trim().slice(0, 180);
    if (!note) return null;
    const box = document.createElement("div");
    box.className = "share-note-box";
    box.textContent = note;
    box.setAttribute("role", "note");
    return box;
  }

  function renderMessage(item, index) {
    const row = document.createElement("article");
    row.className = "message-row";
    row.dataset.itemKey = String(item.key || "");
    row.dataset.messageIndex = String(index);

    const avatar = makeAvatar(activeName, item.sharerAvatar, "message-avatar");
    const content = document.createElement("div");
    content.className = "message-content";

    const meta = document.createElement("div");
    meta.className = "message-meta";
    const kind = document.createElement("span");
    kind.className = "message-kind";
    kind.textContent = displayKind(item);
    const time = document.createElement("span");
    time.className = "message-time";
    time.textContent = fullTime(item.lastOpened);
    meta.append(kind, time);
    content.appendChild(meta);

    if (item.type === "message") {
      const messageBox = document.createElement("div");
      messageBox.className = "share-message-box";
      messageBox.textContent = item.message || "";
      content.appendChild(messageBox);
    } else if (item.type === "location") {
      content.appendChild(buildLocationPreview(item));
    } else if (item.type === "post") {
      content.appendChild(buildPostPreview(item));
    } else {
      content.appendChild(buildGenericPreview(item));
    }

    const note = buildShareNote(item);
    if (note) content.appendChild(note);

    row.append(avatar, content);
    return row;
  }

  function filterConversationItems(items, query) {
    const needle = String(query || "").trim().toLocaleLowerCase();
    if (!needle) return items.slice();
    return items.filter(item => {
      const post = item.type === "post" ? findSharedContent(item) : null;
      const searchable = [
        item.message, item.note, item.locationTitle, item.contentId,
        item.type, displayKind(item), getPostTitle(post),
        post && (post.caption || post.name || post.description)
      ].filter(Boolean).join(" ").toLocaleLowerCase();
      return searchable.includes(needle);
    });
  }

  function renderConversationItems(items) {
    const thread = $("threadItems");
    thread.replaceChildren();
    if (!items.length) {
      showEmpty(thread, "No matches", "Try another word or clear your search.");
      return;
    }
    items.forEach((item, index) => {
      thread.appendChild(renderMessage(item, index));
    });
  }

  function saveViewedPosition() {
    if (!activeName || !activity.setConversationState || $("threadSearchInput").value.trim()) return;
    const rows = Array.from($("threadItems").querySelectorAll(".message-row"));
    if (!rows.length) return;
    const anchor = rows.reduce((best, row) => {
      const rect = row.getBoundingClientRect();
      if (rect.top <= Math.min(window.innerHeight * 0.48, 360)) return row;
      return best;
    }, rows[0]);
    const anchorItem = activity.getConversation(activeName)
      .find(item => item.key === anchor.dataset.itemKey);
    const previousState = activity.getConversationState(activeName);
    activity.setConversationState(activeName, {
      lastViewedAt: Math.max(previousState.lastViewedAt,
        Number(anchorItem && anchorItem.firstOpened) || Date.now()),
      lastViewedItemKey: anchor.dataset.itemKey || ""
    });
  }

  let positionSaveQueued = false;
  window.addEventListener("scroll", () => {
    if (!activeName || positionSaveQueued) return;
    positionSaveQueued = true;
    requestAnimationFrame(() => {
      positionSaveQueued = false;
      saveViewedPosition();
    });
  }, { passive: true });

  function openConversation(name, key, originElement) {
    if (navigationBusy) return;
    navigationBusy = true;
    if (originElement) inboxScrollY = window.scrollY || 0;
    activeName = name;
    activeKey = key;
    const items = activity.getConversation(name).slice().reverse();
    conversationItems = items;
    const saved = activity.getConversationState
      ? activity.getConversationState(name) : { lastViewedAt: 0, lastViewedItemKey: "" };

    animateHeaderCopy(name, "Shared with you");
    setAvatar($("threadAvatar"), name, items[0] && items[0].sharerAvatar);
    $("threadAvatar").classList.remove("hidden");
    const viewMotion = animateViewTransition(inboxView, conversationView, "forward");
    const avatarMotion = originElement
      ? animateSharedAvatar(originElement.querySelector(".person-avatar"), $("threadAvatar")) : null;
    $("searchFocus").classList.remove("hidden");
    $("searchFocus").setAttribute("aria-label", "Search this chat");
    $("threadSearchPanel").classList.add("hidden");
    $("threadSearchInput").value = "";

    if (!items.length) {
      showEmpty($("threadItems"), "No shared links", "When this person shares something with you, it will appear here.");
      Promise.all([viewMotion, avatarMotion ? avatarMotion.finished.catch(() => {}) : Promise.resolve()])
        .then(() => { navigationBusy = false; });
      return;
    }

    const unseen = saved.lastViewedAt
      ? items.filter(item => Number(item.firstOpened) > saved.lastViewedAt)
      : [items[items.length - 1]];
    const target = unseen.length
      ? unseen[0]
      : (items.find(item => item.key === saved.lastViewedItemKey) || items[items.length - 1]);
    renderConversationItems(items);
    animateMessageEntrance($("threadItems"));
    Promise.all([viewMotion, avatarMotion ? avatarMotion.finished.catch(() => {}) : Promise.resolve()])
      .then(() => {
        navigationBusy = false;
        requestAnimationFrame(scrollToTarget);
      });

    const scrollToTarget = () => {
      const row = Array.from($("threadItems").querySelectorAll(".message-row"))
        .find(element => element.dataset.itemKey === target.key);
      if (row) row.scrollIntoView({ block: "start" });
      if (activity.setConversationState) {
        activity.setConversationState(name, {
          lastViewedAt: Math.max(saved.lastViewedAt, Number(target.firstOpened) || Date.now()),
          lastViewedItemKey: target.key
        });
      }
    };

    if (items.some(item => item.type === "post")) {
      loadContentFeed().then(() => {
        if (activeKey !== key || !activeName) return;
        renderConversationItems(filterConversationItems(conversationItems, $("threadSearchInput").value));
        animateMessageEntrance($("threadItems"));
        requestAnimationFrame(scrollToTarget);
      });
    }
  }

  function back() {
    if (!conversationView.classList.contains("hidden")) {
      if (navigationBusy) return;
      navigationBusy = true;
      saveViewedPosition();
      const threadAvatar = $("threadAvatar");
      const returnKey = activeKey;
      animateHeaderCopy("Shared activity", "Posts and links shared with you");
      $("searchFocus").classList.remove("hidden");
      $("searchFocus").setAttribute("aria-label", "Search shared activity");
      $("threadSearchPanel").classList.add("hidden");
      $("threadSearchInput").value = "";
      resetSearchIcon($("searchFocus"));
      conversationItems = [];
      activeName = "";
      activeKey = "";
      renderPeople();

      const viewMotion = animateViewTransition(conversationView, inboxView, "back");
      window.scrollTo(0, inboxScrollY);
      const returnRow = Array.from(peopleList.children)
          .find(row => row.dataset.personKey === returnKey);
      const returnAvatar = returnRow && returnRow.querySelector(".person-avatar");
      const avatarMotion = animateSharedAvatar(threadAvatar, returnAvatar);
      threadAvatar.classList.add("hidden");
      Promise.all([viewMotion, avatarMotion ? avatarMotion.finished.catch(() => {}) : Promise.resolve()])
        .then(() => {
          navigationBusy = false;
          threadAvatar.replaceChildren();
        });
      return;
    }
    if (history.length > 1) history.back();
    else location.href = "index.html";
  }

  $("backButton").addEventListener("click", back);
  $("searchFocus").addEventListener("click", () => {
    if (!conversationView.classList.contains("hidden")) {
      const panel = $("threadSearchPanel");
      const searchButton = $("searchFocus");
      const opening = panel.classList.contains("hidden");
      animateSearchPanel(panel, searchButton, opening);
      searchButton.setAttribute("aria-label", opening ? "Close chat search" : "Search this chat");
      if (opening) {
        $("threadSearchInput").focus();
      } else {
        $("threadSearchInput").value = "";
        renderConversationItems(conversationItems);
      }
      return;
    }
    searchInput.focus();
    searchInput.scrollIntoView({ block: "center", behavior: "smooth" });
  });
  $("threadSearchInput").addEventListener("input", () => {
    renderConversationItems(filterConversationItems(conversationItems, $("threadSearchInput").value));
  });
  searchInput.addEventListener("input", renderPeople);
  renderPeople();

  const incoming = new URL(location.href);
  const incomingName = String(incoming.searchParams.get("by") || "").trim();
  if (incoming.searchParams.has("message") && incomingName) {
    const person = activity.list().find(entry =>
      entry.key === incomingName.trim().toLocaleLowerCase()
    );
    if (person) openConversation(person.name, person.key);
  }
})();