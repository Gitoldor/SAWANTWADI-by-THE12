(() => {
  "use strict";

  const activity = window.Sho1re1LocalShareActivity;
  const $ = id => document.getElementById(id);
  const inboxView = $("inboxView");
  const conversationView = $("conversationView");
  const peopleList = $("peopleList");
  const searchInput = $("searchInput");
  if (!activity || !inboxView || !conversationView || !peopleList || !searchInput) {
    console.warn("Inbox activity could not initialize: a required element is missing.");
    return;
  }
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
    if (!toElement || motionReduced() || typeof toElement.animate !== "function") return null;
    return toElement.animate([
      { opacity: 0, transform: "translate3d(0,0,0) scale(.88)" },
      { opacity: 1, transform: "translate3d(0,0,0) scale(1)" }
    ], { duration: 170, easing: "cubic-bezier(.2,.75,.25,1)" });
  }

  function animateViewTransition(fromView, toView, direction) {
    fromView.classList.add("hidden");
    toView.classList.remove("hidden");
    if (motionReduced() || typeof toView.animate !== "function") return Promise.resolve();

    const offsetX = direction === "forward" ? 24 : -20;
    const animation = toView.animate([
      { opacity: 0, transform: "translate3d(" + offsetX + "px,0,0)" },
      { opacity: 1, transform: "translate3d(0,0,0)" }
    ], { duration: 210, easing: "cubic-bezier(.22,.72,.2,1)" });
    return animation.finished.catch(() => {});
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
    Array.from(container.querySelectorAll(".message-row")).slice(0, 3).forEach((row, index) => {
      if (typeof row.animate !== "function") return;
      row.animate([
        { opacity: 0, transform: "translate3d(0,8px,0)" },
        { opacity: 1, transform: "translate3d(0,0,0)" }
      ], {
        duration: 180, delay: index * 20,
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
    animateSearchIcon(button, opening);

    if (opening) panel.classList.remove("hidden");
    if (motionReduced() || typeof panel.animate !== "function") {
      if (!opening) panel.classList.add("hidden");
      return null;
    }

    const animation = panel.animate(
      opening
        ? [
            { opacity: 0, transform: "translate3d(0,-3px,0) scaleX(.96)" },
            { opacity: 1, transform: "translate3d(0,0,0) scaleX(1)" }
          ]
        : [
            { opacity: 1, transform: "translate3d(0,0,0) scaleX(1)" },
            { opacity: 0, transform: "translate3d(0,-2px,0) scaleX(.96)" }
          ],
      { duration: 180, easing: "cubic-bezier(.2,.7,.25,1)" }
    );
    if (!opening) {
      animation.addEventListener("finish", () => {
        if (token === searchPanelToken) panel.classList.add("hidden");
      }, { once: true });
    }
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
    contentFeed = readCachedFeed();
    contentReadyPromise = Promise.resolve(contentFeed);
    return contentReadyPromise;
  }

  function showEmpty(container, title, message) {
    container.replaceChildren();
    const state = document.createElement("div");
    state.className = "empty empty-state";
    state.style.display = "block";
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
    const viewed = activity.getConversationState
      ? activity.getConversationState(person.name) : { lastViewedAt: 0 };
    const lastViewedAt = Number(viewed.lastViewedAt || 0);
    const hasUnread = recentItems.some(item => Number(item.firstOpened) > lastViewedAt);
    const recent = hasUnread
      ? recentItems.find(item => Number(item.firstOpened) <= lastViewedAt)
      : recentItems[0];
    const row = document.createElement("button");
    row.type = "button";
    row.className = "post";
    row.dataset.personKey = person.key;

    const avatar = makeAvatar(person.name, person.avatar, "person-avatar post-avatar post-image");
    const copy = document.createElement("span");
    copy.className = "post-info";

    const name = document.createElement("span");
    name.className = "username";
    name.textContent = person.name;
    const chevron = document.createElement("span");
    chevron.className = "chevron";
    chevron.textContent = "›";
    name.appendChild(chevron);

    const preview = document.createElement("span");
    preview.className = "caption";
    if (hasUnread) {
      preview.textContent = "Unread activity above";
    } else if (recent) {
      preview.textContent = recent.type === "message"
        ? (recent.message || "Sent a message")
        : recent.type === "location"
          ? shareLabel(recent.type) + (recent.locationTitle ? " · " + recent.locationTitle : "")
          : shareLabel(recent.type) + (recent.type === "post" ? " · " + recent.contentId : "");
    } else {
      preview.textContent = "Shared something with you";
    }
    copy.append(name, preview);

    const trailing = document.createElement("span");
    trailing.className = "post-trailing";
    const time = document.createElement("span");
    time.className = "post-time";
    time.textContent = relativeTime(person.lastOpened);
    const count = document.createElement("span");
    count.className = "post-count";
    count.textContent = person.count + (person.count === 1 ? " item" : " items");
    trailing.append(time, count);

    row.dataset.search = [
      person.name, recent && recent.message, recent && recent.note,
      recent && recent.locationTitle, recent && recent.contentId,
      recent && shareLabel(recent.type)
    ].filter(Boolean).join(" ");
    row.append(avatar, copy, trailing);
    row.addEventListener("click", () => openConversation(person.name, person.key, row));
    return row;
  }

  function unreadItemsFor(person) {
    const viewed = activity.getConversationState
      ? activity.getConversationState(person.name) : { lastViewedAt: 0 };
    return activity.getConversation(person.name).filter(item =>
      Number(item.firstOpened) > Number(viewed.lastViewedAt || 0)
    );
  }

  function unreadRow(person, item) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "post post--compact" + (item.type === "notification" ? " inbox-notification-row" : "");
    row.dataset.personKey = person.key;
    const avatar = makeAvatar(person.name, item.sharerAvatar || person.avatar,
      "person-avatar post-avatar post-image");
    const copy = document.createElement("span");
    copy.className = "post-info";
    const name = document.createElement("span");
    name.className = "username";
    name.textContent = person.name;
    const preview = document.createElement("span");
    preview.className = "caption";
    const detail = item.type === "message" ? (item.message || "New message") :
      item.type === "location" ? (item.locationTitle || "Shared a location") :
      item.type === "post" ? (item.contentId || "Shared a post") :
      item.type === "notification" ? (item.message || item.title || item.note || item.contentId || "New notification") :
      shareLabel(item.type);
    preview.textContent = displayKind(item) + " · " + detail;
    copy.append(name, preview);
    const trailing = document.createElement("span");
    trailing.className = "post-trailing";
    const time = document.createElement("span");
    time.className = "post-time";
    time.textContent = relativeTime(item.lastOpened || item.firstOpened);
    trailing.appendChild(time);
    row.dataset.search = [person.name, detail, displayKind(item)].join(" ");
    if (item.type === "notification") {
      const card = document.createElement("span");
      card.className = "inbox-notification-card";
      const cardTop = document.createElement("span");
      cardTop.className = "inbox-notification-card-top";
      const cardKind = document.createElement("span");
      cardKind.className = "inbox-notification-card-kind";
      cardKind.textContent = "Notification";
      const cardTime = document.createElement("span");
      cardTime.className = "post-time";
      cardTime.textContent = relativeTime(item.lastOpened || item.firstOpened);
      cardTop.append(cardKind, cardTime);
      const cardTitle = document.createElement("span");
      cardTitle.className = "inbox-notification-card-title";
      cardTitle.textContent = item.title || item.message || "New notification";
      const cardBody = document.createElement("span");
      cardBody.className = "inbox-notification-card-body";
      cardBody.textContent = item.note || item.message || item.contentId || "Open to view this notification";
      card.append(cardTop, cardTitle, cardBody);
      row.replaceChildren(avatar, card);
    } else {
      row.append(avatar, copy, trailing);
    }
    row.addEventListener("click", () => openConversation(person.name, person.key, row));
    return row;
  }

  function makeUnreadGroup(title, kind, entries) {
    const group = document.createElement("section");
    group.className = "inbox-group";
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "post inbox-group-toggle inbox-group-toggle--" + kind;
    toggle.setAttribute("aria-expanded", "false");

    const icon = document.createElement("span");
    icon.className = "post-image inbox-group-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = kind === "messages"
      ? '<svg viewBox="0 0 24 24"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-5.5A7.5 7.5 0 1 1 20 11.5Z"/><path d="M8 11h8M8 14h5"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/></svg>';

    const copy = document.createElement("span");
    copy.className = "post-info";
    const heading = document.createElement("span");
    heading.className = "username";
    heading.textContent = title;
    const subline = document.createElement("span");
    subline.className = "caption";
    subline.textContent = kind === "messages" ? "Unread shared activity" : "Unread notifications";
    copy.append(heading, subline);

    const trailing = document.createElement("span");
    trailing.className = "post-trailing";
    const count = document.createElement("span");
    count.className = "post-count";
    count.textContent = entries.length + (entries.length === 1 ? " new" : " new");
    const chevron = document.createElement("span");
    chevron.className = "inbox-group-chevron";
    chevron.textContent = "›";
    trailing.append(count, chevron);
    toggle.append(icon, copy, trailing);

    const items = document.createElement("div");
    items.className = "inbox-group-items";
    const inner = document.createElement("div");
    inner.className = "inbox-group-items-inner";
    if (kind === "notifications") {
      inner.id = "inboxNotificationsList";
      const loading = document.createElement("div"); loading.className = "empty"; loading.textContent = "Loading notifications…"; inner.appendChild(loading);
    } else if (entries.length) entries.forEach(entry => inner.appendChild(unreadRow(entry.person, entry.item)));
    else {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "Nothing new here.";
      inner.appendChild(empty);
    }
    items.appendChild(inner);
    toggle.addEventListener("click", () => {
      const open = group.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    group.append(toggle, items);
    window.setTimeout(() => {
      if (group.isConnected) group.classList.add("is-condensed");
    }, 3000);
    return group;
  }

  function renderPeople() {
    const people = activity.list();
    peopleList.replaceChildren();
    const messages = [];
    const notifications = [];
    people.forEach(person => {
      unreadItemsFor(person).forEach(item => {
        const entry = { person, item };
        if (item.type !== "notification") messages.push(entry);
      });
    });
    const newestFirst = (a, b) =>
      Number(b.item.firstOpened || b.item.lastOpened) - Number(a.item.firstOpened || a.item.lastOpened);
    messages.sort(newestFirst);
    notifications.sort(newestFirst);

    peopleList.appendChild(makeUnreadGroup("New shares", "messages", messages));
    peopleList.appendChild(makeUnreadGroup("Notifications", "notifications", []));
    window.dispatchEvent(new Event("sho1re1:inbox-notifications-ready"));

    const normalPeople = people.filter(person => {
      const viewed = activity.getConversationState
        ? activity.getConversationState(person.name) : { lastViewedAt: 0 };
      const lastViewedAt = Number(viewed.lastViewedAt || 0);
      const hasUnread = activity.getConversation(person.name).some(item =>
        Number(item.firstOpened) > lastViewedAt
      );
      return !hasUnread;
    });
    if (!normalPeople.length) {
      if (!people.length) {
        const empty = document.createElement("div");
        empty.className = "empty empty-state";
        empty.textContent = "When you open a link shared by someone, their conversation will appear here.";
        peopleList.appendChild(empty);
      }
      return;
    }
    normalPeople.forEach(person => peopleList.appendChild(personRow(person)));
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
  conversationView.addEventListener("scroll", () => {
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
    document.body.classList.add("conversation-open");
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
      animateHeaderCopy("Inbox", "Shared links and activity");
      $("searchFocus").classList.remove("hidden");
      $("searchFocus").setAttribute("aria-label", "Search shared activity");
      $("threadSearchPanel").classList.add("hidden");
      $("threadSearchInput").value = "";
      resetSearchIcon($("searchFocus"));
      conversationItems = [];
      activeName = "";
      activeKey = "";
      document.body.classList.remove("conversation-open");
      renderPeople();
      searchInput.dispatchEvent(new Event("input", { bubbles: true }));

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
  renderPeople();

  const incoming = new URL(location.href);
  const incomingName = String(incoming.searchParams.get("by") || "").trim();
  const isSharedActivity = ["post", "message", "loc", "collection", "notification"]
    .some(parameter => incoming.searchParams.has(parameter));
  if (isSharedActivity && incomingName) {
    const person = activity.list().find(entry =>
      entry.key === incomingName.trim().toLocaleLowerCase()
    );
    if (person) openConversation(person.name, person.key);
  }
})();