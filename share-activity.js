(() => {
  "use strict";
  const tracking = window.Sho1re1ShareTracking;
  const $ = id => document.getElementById(id);
  const listView = $("listView");
  const detailView = $("detailView");
  const visitorList = $("visitorList");
  const activityList = $("activityList");
  const safeDate = value => {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "Recently";
    return new Intl.DateTimeFormat(undefined, { day:"numeric", month:"short", year:"numeric", hour:"numeric", minute:"2-digit" }).format(date);
  };
  const initials = name => String(name || "?").trim().slice(0,1).toUpperCase();
  function avatarNode(name, photo) {
    if (photo && /^https:\/\//i.test(photo)) {
      const img = document.createElement("img");
      img.className = "avatar";
      img.src = photo;
      img.alt = "";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      img.onerror = () => { img.replaceWith(fallbackAvatar(name)); };
      return img;
    }
    return fallbackAvatar(name);
  }
  function fallbackAvatar(name) {
    const node = document.createElement("div");
    node.className = "avatar avatar-fallback";
    node.textContent = initials(name);
    return node;
  }
  function showError(container, title, message) {
    container.innerHTML = "";
    const box = document.createElement("div");
    box.className = "empty";
    const strong = document.createElement("strong");
    strong.textContent = title;
    const copy = document.createElement("span");
    copy.textContent = message;
    box.append(strong, copy);
    container.appendChild(box);
  }
  async function loadList() {
    if (!tracking) return showError(visitorList, "Activity unavailable", "Refresh the page and try again.");
    try {
      const data = await tracking.list();
      $("anonymousCount").textContent = String(data.anonymousOpens || 0);
      $("anonymousWrap").classList.toggle("hidden", !(data.anonymousOpens > 0));
      visitorList.innerHTML = "";
      if (!data.visitors || !data.visitors.length) {
        showError(visitorList, "No named visitors yet", "When someone signed in opens one of your newly shared links, they'll appear here.");
        return;
      }
      data.visitors.forEach(visitor => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "visitor";
        button.appendChild(avatarNode(visitor.visitor_name, visitor.visitor_photo));
        const main = document.createElement("span");
        main.className = "visitor-main";
        const name = document.createElement("span");
        name.className = "visitor-name";
        name.textContent = visitor.visitor_name || "Sho1re1 member";
        const meta = document.createElement("span");
        meta.className = "visitor-meta";
        meta.textContent = "Last opened " + safeDate(visitor.last_opened);
        main.append(name, meta);
        const count = document.createElement("span");
        count.className = "visitor-count";
        count.textContent = (visitor.shared_count || 0) + " links";
        button.append(main, count);
        button.addEventListener("click", () => openDetail(visitor));
        visitorList.appendChild(button);
      });
    } catch (error) {
      showError(visitorList, "Sign in to view activity", error.message || "Your share activity is private to your account.");
    }
  }
  async function openDetail(visitor) {
    listView.classList.add("hidden");
    detailView.classList.remove("hidden");
    $("pageHeading").textContent = "Activity";
    $("pageSubheading").textContent = "Shared links opened by this person";
    $("detailName").textContent = visitor.visitor_name || "Sho1re1 member";
    activityList.innerHTML = '<div class="loading">Loading activity…</div>';
    try {
      const data = await tracking.detail(visitor.visitor_email);
      activityList.innerHTML = "";
      if (!data.items || !data.items.length) {
        showError(activityList, "Nothing to show", "No shared links were found for this visitor.");
        return;
      }
      data.items.forEach(item => {
        const row = document.createElement("article");
        row.className = "activity-row";
        const preview = document.createElement("div");
        preview.className = "preview";
        if (item.image && /^https:\/\//i.test(item.image)) {
          const image = document.createElement("img");
          image.className = "preview-image";
          image.src = item.image;
          image.alt = "";
          image.loading = "lazy";
          image.referrerPolicy = "no-referrer";
          preview.appendChild(image);
        }
        const copy = document.createElement("div");
        copy.className = "preview-copy";
        const type = document.createElement("div");
        type.className = "preview-type";
        type.textContent = String(item.content_type || "shared item").replaceAll("_"," ");
        const title = document.createElement("div");
        title.className = "preview-title";
        title.textContent = item.title || "Shared item";
        const id = document.createElement("div");
        id.className = "preview-id";
        id.textContent = "Shared " + safeDate(item.created_at);
        copy.append(type, title, id);
        preview.appendChild(copy);
        const info = document.createElement("div");
        info.className = "visit-info";
        const firstLabel = document.createElement("div");
        firstLabel.className = "visit-label";
        firstLabel.textContent = "First opened";
        const firstValue = document.createElement("div");
        firstValue.className = "visit-value";
        firstValue.textContent = safeDate(item.first_opened);
        const lastLabel = document.createElement("div");
        lastLabel.className = "visit-label";
        lastLabel.textContent = "Last opened · " + (item.open_count || 1) + " opens";
        const lastValue = document.createElement("div");
        lastValue.className = "visit-value";
        lastValue.textContent = safeDate(item.last_opened);
        info.append(firstLabel, firstValue, lastLabel, lastValue);
        row.append(preview, info);
        activityList.appendChild(row);
      });
    } catch (error) {
      showError(activityList, "Couldn't load this activity", error.message || "Try again.");
    }
  }
  function backToList() {
    detailView.classList.add("hidden");
    listView.classList.remove("hidden");
    $("pageHeading").textContent = "Shared activity";
    $("pageSubheading").textContent = "See who opened the links you shared";
  }
  $("detailBack").addEventListener("click", backToList);
  $("pageBack").addEventListener("click", () => {
    if (!detailView.classList.contains("hidden")) backToList();
    else if (history.length > 1) history.back();
    else location.href = "index.html";
  });
  loadList();
})();
