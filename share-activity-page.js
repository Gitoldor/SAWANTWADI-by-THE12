(() => {
  "use strict";
  const activity = window.Sho1re1LocalShareActivity;
  const $ = id => document.getElementById(id);
  const peopleView = $("peopleView");
  const conversationView = $("conversationView");
  let activeName = "";
  let activeKey = "";

  function dateLabel(value) {
    const date = new Date(Number(value));
    if (!Number.isFinite(date.getTime())) return "Opened recently";
    return new Intl.DateTimeFormat(undefined, { day:"numeric", month:"short", hour:"numeric", minute:"2-digit" }).format(date);
  }

  function showEmpty(container, title, message) {
    container.replaceChildren();
    const box = document.createElement("div");
    box.className = "empty";
    const strong = document.createElement("strong");
    strong.textContent = title;
    const copy = document.createElement("span");
    copy.textContent = message;
    box.append(strong, copy);
    container.appendChild(box);
  }

  function renderPeople() {
    const list = activity.list();
    const container = $("peopleList");
    container.replaceChildren();
    if (!list.length) {
      showEmpty(container, "Nothing here yet", "Open a link shared by someone. Their name and the shared post will be saved here on this device.");
      return;
    }
    list.forEach(person => {
      const button = document.createElement("button");
      button.className = "person";
      button.type = "button";
      const avatar = document.createElement("span");
      avatar.className = "avatar";
      avatar.textContent = String(person.name || "?").trim().slice(0,1).toUpperCase();
      const copy = document.createElement("span");
      copy.className = "person-copy";
      const name = document.createElement("span");
      name.className = "person-name";
      name.textContent = person.name;
      const meta = document.createElement("span");
      meta.className = "person-meta";
      meta.textContent = "Last shared link opened " + dateLabel(person.lastOpened);
      copy.append(name, meta);
      const count = document.createElement("span");
      count.className = "count";
      count.textContent = person.count + (person.count === 1 ? " link" : " links");
      button.append(avatar, copy, count);
      button.addEventListener("click", () => openConversation(person.name, person.key));
      container.appendChild(button);
    });
  }

  function renderThreadItem(item, index) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "shared-item" + (index === 0 ? " active" : "");
    const icon = document.createElement("span");
    icon.className = "item-icon";
    icon.innerHTML = item.type === "post"
      ? '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h5"/></svg>'
      : item.type === "collection"
        ? '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
        : '<svg viewBox="0 0 24 24"><path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/></svg>';
    const copy = document.createElement("span");
    copy.className = "item-copy";
    const title = document.createElement("span");
    title.className = "item-title";
    title.textContent = item.type === "post" ? "Post · " + item.contentId : item.type === "collection" ? "Collection" : "Notification · " + item.contentId;
    const time = document.createElement("span");
    time.className = "item-time";
    time.textContent = dateLabel(item.lastOpened);
    copy.append(title, time);
    const opens = document.createElement("span");
    opens.className = "item-opens";
    opens.textContent = item.openCount + " opens";
    button.append(icon, copy, opens);
    button.addEventListener("click", () => {
      document.querySelectorAll(".shared-item").forEach(node => node.classList.remove("active"));
      button.classList.add("active");
      showSharedItem(item);
    });
    return button;
  }

  function showSharedItem(item) {
    const pane = $("previewPane");
    pane.replaceChildren();
    const frame = document.createElement("iframe");
    frame.title = "Shared " + item.type;
    frame.loading = "lazy";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.src = item.href;
    pane.appendChild(frame);
  }

  function openConversation(name, key) {
    activeName = name;
    activeKey = key;
    const items = activity.getConversation(name);
    peopleView.classList.add("hidden");
    conversationView.classList.remove("hidden");
    $("heading").textContent = name;
    $("subtitle").textContent = "Shared with you";
    $("threadName").textContent = name;
    const thread = $("threadItems");
    thread.replaceChildren();
    if (!items.length) {
      showEmpty(thread, "No shared links", "This conversation is empty.");
      return;
    }
    items.forEach((item, index) => thread.appendChild(renderThreadItem(item, index)));
    showSharedItem(items[0]);
  }

  function back() {
    if (!conversationView.classList.contains("hidden")) {
      conversationView.classList.add("hidden");
      peopleView.classList.remove("hidden");
      $("heading").textContent = "Shared activity";
      $("subtitle").textContent = "Links you've opened, saved on this device";
      activeName = "";
      activeKey = "";
    } else if (history.length > 1) {
      history.back();
    } else {
      location.href = "index.html";
    }
  }

  $("backButton").addEventListener("click", back);
  renderPeople();
})();