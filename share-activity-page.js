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
    return "Shared a notification";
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

    const avatar = document.createElement("span");
    avatar.className = "avatar";
    avatar.textContent = initials(person.name);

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

  function iconFor(type) {
    if (type === "post") return '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h5"/></svg>';
    if (type === "collection") return '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
    return '<svg viewBox="0 0 24 24"><path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/></svg>';
  }

  function loadPreview(item, previewArea, message) {
    document.querySelectorAll(".embedded-content").forEach(frame => frame.remove());
    document.querySelectorAll(".preview-area").forEach(area => {
      area.classList.remove("has-preview");
      const action = area.querySelector(".view-link");
      if (action) action.classList.remove("hidden");
    });
    document.querySelectorAll(".message-bubble").forEach(bubble => bubble.classList.remove("selected"));

    const action = previewArea.querySelector(".view-link");
    if (action) action.classList.add("hidden");
    previewArea.classList.add("has-preview");
    if (message) message.classList.add("selected");

    const frame = document.createElement("iframe");
    frame.className = "embedded-content";
    frame.title = "Shared " + item.type;
    frame.loading = "lazy";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.src = item.href;
    previewArea.appendChild(frame);
  }

  function renderMessage(item, index) {
    const row = document.createElement("article");
    row.className = "message-row";

    const avatar = document.createElement("span");
    avatar.className = "avatar message-avatar";
    avatar.textContent = initials(activeName);
    avatar.setAttribute("aria-hidden", "true");

    const bubble = document.createElement("div");
    bubble.className = "message-bubble";

    const meta = document.createElement("div");
    meta.className = "message-meta";
    const kind = document.createElement("span");
    kind.className = "message-kind";
    kind.textContent = shareLabel(item.type);
    const time = document.createElement("span");
    time.className = "message-time";
    time.textContent = fullTime(item.lastOpened);
    meta.append(kind, time);

    const card = document.createElement("div");
    card.className = "shared-card";

    const cardHead = document.createElement("div");
    cardHead.className = "shared-card-head";
    const typeIcon = document.createElement("span");
    typeIcon.className = "type-icon";
    typeIcon.innerHTML = iconFor(item.type);
    const cardCopy = document.createElement("span");
    cardCopy.className = "shared-card-copy";
    const title = document.createElement("span");
    title.className = "shared-card-title";
    title.textContent = item.type === "post" ? "Shared post" : item.type === "collection" ? "Shared collection" : "Shared notification";
    const id = document.createElement("span");
    id.className = "shared-card-id";
    id.textContent = item.type === "collection" ? "Collection" : String(item.contentId || "");
    cardCopy.append(title, id);
    cardHead.append(typeIcon, cardCopy);

    const preview = document.createElement("div");
    preview.className = "preview-area";
    const action = document.createElement("button");
    action.className = "view-link";
    action.type = "button";
    action.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg><span>View shared ' + (item.type === "post" ? "post" : item.type === "collection" ? "collection" : "link") + "</span>";
    action.addEventListener("click", () => loadPreview(item, preview, bubble));
    preview.appendChild(action);

    const foot = document.createElement("div");
    foot.className = "shared-card-foot";
    const opened = document.createElement("span");
    opened.className = "opened-count";
    opened.textContent = (Number(item.openCount) || 1) > 1 ? "Opened " + item.openCount + " times" : "Shared with you";
    const original = document.createElement("a");
    original.className = "open-original";
    original.href = item.href;
    original.target = "_blank";
    original.rel = "noopener";
    original.textContent = "Open full page";
    foot.append(opened, original);

    card.append(cardHead, preview, foot);
    bubble.append(meta, card);
    row.append(avatar, bubble);
    row.dataset.messageIndex = String(index);
    return { row, preview, bubble };
  }

  function openConversation(name, key) {
    activeName = name;
    activeKey = key;
    const items = activity.getConversation(name).slice().reverse();

    inboxView.classList.add("hidden");
    conversationView.classList.remove("hidden");
    $("heading").textContent = name;
    $("subtitle").textContent = "Shared with you";
    $("threadAvatar").textContent = initials(name);
    $("threadAvatar").classList.remove("hidden");
    $("searchFocus").classList.add("hidden");

    const thread = $("threadItems");
    thread.replaceChildren();
    if (!items.length) {
      showEmpty(thread, "No shared links", "When this person shares something with you, it will appear here.");
      return;
    }

    let latestPreview = null;
    let latestBubble = null;
    let latestItem = null;
    items.forEach((item, index) => {
      const message = renderMessage(item, index);
      thread.appendChild(message.row);
      if (index === items.length - 1) {
        latestPreview = message.preview;
        latestBubble = message.bubble;
        latestItem = item;
      }
    });
    if (latestPreview && latestItem) {
      loadPreview(latestItem, latestPreview, latestBubble);
      requestAnimationFrame(() => {
        conversationView.scrollIntoView({ block: "start" });
        window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
      });
    }
  }

  function back() {
    if (!conversationView.classList.contains("hidden")) {
      conversationView.classList.add("hidden");
      inboxView.classList.remove("hidden");
      $("heading").textContent = "Shared activity";
      $("subtitle").textContent = "Posts and links shared with you";
      $("threadAvatar").classList.add("hidden");
      $("threadAvatar").textContent = "";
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