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
    if (type === "collection") return "Shared a collection";
    if (type === "location") return "Shared a location";
    if (type === "profile") return "Shared a profile";
    if (type === "invite") return "Shared a multiplayer invite";
    return "Shared a notification";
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
    const keys = ["sho1re1_d1_places_cache_v1", "sho1re1_d1_media_cache_v1", "sho1re1_media_hub_feed_v2"];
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

  function loadMediaFeed() {
    if (window.Sho1re1MediaReady && typeof window.Sho1re1MediaReady.then === "function") {
      return Promise.resolve(window.Sho1re1MediaReady).then(items => normalizeFeed(
        Array.isArray(items) ? items : (window.Sho1re1MediaItems || [])
      ));
    }
    return new Promise(resolve => {
      const existing = document.querySelector('script[data-shared-media-data]');
      const finish = () => Promise.resolve(window.Sho1re1MediaReady || window.Sho1re1MediaItems || [])
        .then(items => resolve(normalizeFeed(Array.isArray(items) ? items : [])))
        .catch(() => resolve([]));
      if (existing) {
        existing.addEventListener("load", finish, { once: true });
        existing.addEventListener("error", () => resolve([]), { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = "./media-data.js?v=20261202media3";
      script.dataset.sharedMediaData = "true";
      script.onload = finish;
      script.onerror = () => resolve([]);
      document.head.appendChild(script);
    });
  }

  function finishContentFeed(places) {
    const existingMedia = typeof window.Sho1re1GetMediaItems === "function"
      ? window.Sho1re1GetMediaItems()
      : (Array.isArray(window.Sho1re1MediaItems) ? window.Sho1re1MediaItems : []);
    return loadMediaFeed().then(media => {
      contentFeed = normalizeFeed((Array.isArray(places) ? places : []).concat(existingMedia, media));
      return contentFeed;
    });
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
        return window.Sho1re1DataReady.then(() => finishContentFeed(window.Sho1re1Places || []));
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
      }).then(() => finishContentFeed(window.Sho1re1Places || []));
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
    preview.textContent = recent
      ? shareLabel(recent.type) + (recent.type === "post" ? " · " + recent.contentId : "")
      : "Shared something with you";
    copy.append(line, preview);

    const trailing = document.createElement("span");
    trailing.className = "person-trailing";
    const count = document.createElement("span");
    count.className = "link-count";
    count.textContent = person.count + (person.count === 1 ? " link" : " links");
    const arrow = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    arrow.setAttribute("viewBox", "0 0 24 24");
    arrow.setAttribute("class", "person-arrow");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "m9 18 6-6-6-6");
    arrow.appendChild(path);
    trailing.append(count, arrow);

    row.append(avatar, copy, trailing);
    row.addEventListener("click", () => openConversation(person.name, person.key));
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

  function getPostKind(post, item) {
    const raw = String(post && (
      post.contentKind || post.content_kind || post.mediaType ||
      post.media_type || post.type || post.kind || post.subtype
    ) || "").toLowerCase().replace(/[\s-]+/g, "_");
    if (raw.includes("short") || raw.includes("reel")) return "short";
    if (raw.includes("long_form") || raw.includes("video")) return "long";
    try {
      const url = new URL(String(item && item.href || ""), document.baseURI);
      if (url.searchParams.has("short") || (url.pathname.toLowerCase().endsWith("/media-short-player.html") && url.searchParams.has("id"))) return "short";
      if (url.searchParams.has("video")) return "long";
    } catch (_) {}
    return "post";
  }

  function openOriginalPost(item) {
    const href = safeUrl(item.href);
    return href || location.origin + "/";
  }

  function buildPostPreview(item) {
    const post = findSharedContent(item);
    const kind = getPostKind(post, item);
    const preview = document.createElement("a");
    preview.className = "post-preview-link post-preview-link--" + kind;
    preview.href = openOriginalPost(item);
    preview.target = "_blank";
    preview.rel = "noopener";

    const imageUrl = getPostImage(post);
    const media = document.createElement("span");
    media.className = "post-preview-media post-preview-media--" + kind;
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
    const labels = {
      collection: "Shared collection",
      notification: "Shared notification",
      location: "Shared location",
      profile: "Shared profile",
      invite: "Multiplayer invite"
    };
    title.textContent = labels[item.type] || "Shared link";
    const id = document.createElement("div");
    id.className = "shared-card-id";
    id.textContent = item.type === "collection" ? "Collection"
      : item.type === "profile" ? "Profile page"
      : item.type === "invite" ? "Private server"
      : String(item.contentId || "");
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
    const actions = {
      collection: "View collection",
      notification: "Open notification",
      location: "View location",
      profile: "View profile",
      invite: "Join server"
    };
    link.textContent = actions[item.type] || "Open";
    footer.append(note, link);
    card.append(head, footer);
    return card;
  }

  function buildMessageNote(message) {
    const value = String(message || "");
    if (!value) return null;
    const note = document.createElement("div");
    note.className = "message-note";
    note.textContent = value;
    return note;
  }

  function renderMessage(item, index) {
    const row = document.createElement("article");
    row.className = "message-row";

    const avatar = makeAvatar(activeName, item.sharerAvatar, "message-avatar");
    const content = document.createElement("div");
    content.className = "message-content";

    if (item.type === "post") {
      content.appendChild(buildPostPreview(item));
    } else {
      const meta = document.createElement("div");
      meta.className = "message-meta";
      const kind = document.createElement("span");
      kind.className = "message-kind";
      kind.textContent = shareLabel(item.type);
      const time = document.createElement("span");
      time.className = "message-time";
      time.textContent = fullTime(item.lastOpened);
      meta.append(kind, time);
      content.append(meta, buildGenericPreview(item));
    }

    const messageNote = buildMessageNote(item.message);
    if (messageNote) content.appendChild(messageNote);

    row.append(avatar, content);
    row.dataset.messageIndex = String(index);
    return row;
  }

  function renderConversationItems(items) {
    const thread = $("threadItems");
    thread.replaceChildren();
    items.forEach((item, index) => thread.appendChild(renderMessage(item, index)));
  }

  function openConversation(name, key) {
    activeName = name;
    activeKey = key;
    const items = activity.getConversation(name).slice().reverse();

    inboxView.classList.add("hidden");
    conversationView.classList.remove("hidden");
    $("heading").textContent = name;
    $("subtitle").textContent = "Shared with you";
    setAvatar($("threadAvatar"), name, items[0] && items[0].sharerAvatar);
    $("threadAvatar").classList.remove("hidden");
    $("searchFocus").classList.add("hidden");

    if (!items.length) {
      showEmpty($("threadItems"), "No shared links", "When this person shares something with you, it will appear here.");
      return;
    }

    renderConversationItems(items);
    if (items.some(item => item.type === "post")) {
      loadContentFeed().then(() => {
        if (activeKey !== key || !activeName) return;
        renderConversationItems(items);
      });
    }
    requestAnimationFrame(() => {
      conversationView.scrollIntoView({ block: "start" });
    });
  }

  function back() {
    if (!conversationView.classList.contains("hidden")) {
      conversationView.classList.add("hidden");
      inboxView.classList.remove("hidden");
      $("heading").textContent = "Shared activity";
      $("subtitle").textContent = "Posts and links shared with you";
      $("threadAvatar").classList.add("hidden");
      $("threadAvatar").replaceChildren();
      $("searchFocus").classList.remove("hidden");
      activeName = "";
      activeKey = "";
      renderPeople();
      return;
    }
    if (history.length > 1) history.back();
    else location.href = "index.html";
  }

  $("backButton").addEventListener("click", back);
  $("searchFocus").addEventListener("click", () => {
    searchInput.focus();
    searchInput.scrollIntoView({ block: "center", behavior: "smooth" });
  });
  searchInput.addEventListener("input", renderPeople);
  renderPeople();
})();