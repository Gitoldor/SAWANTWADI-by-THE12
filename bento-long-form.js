(function () {
  "use strict";

  var core = window.Sho1re1LongFormCore;
  var feed = document.getElementById("videoFeed");
  var loading = document.getElementById("videoLoading");
  var empty = document.getElementById("videoEmpty");
  var count = document.getElementById("videoCount");
  var searchWrap = document.getElementById("searchWrap");
  var searchInput = document.getElementById("videoSearch");
  var searchToggle = document.getElementById("searchToggle");
  var videos = [];

  if (!core || !feed || !loading || !empty || !count) return;

  function safeImage(value) {
    return core.safeVideoUrl(value, document.baseURI);
  }

  function durationText(item) {
    var value = item && (
      item.duration_label || item.durationLabel ||
      item.duration_text || item.durationText ||
      item.duration
    );
    if (value === undefined || value === null || String(value).trim() === "") return "";
    if (typeof value === "number" || /^\d+(\.\d+)?$/.test(String(value).trim())) {
      var seconds = Math.max(0, Math.floor(Number(value)));
      var hours = Math.floor(seconds / 3600);
      var minutes = Math.floor((seconds % 3600) / 60);
      var remaining = seconds % 60;
      return hours
        ? hours + ":" + String(minutes).padStart(2, "0") + ":" + String(remaining).padStart(2, "0")
        : minutes + ":" + String(remaining).padStart(2, "0");
    }
    return String(value).trim();
  }

  function appendPlayMark(container) {
    var play = document.createElement("span");
    play.className = "video-play";
    play.setAttribute("aria-hidden", "true");
    play.innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor"><path d="M8 5.7c0-.8.9-1.3 1.6-.9l9.2 6.1a1.3 1.3 0 0 1 0 2.2l-9.2 6.1c-.7.5-1.6 0-1.6-.9V5.7Z"/></svg>';
    container.appendChild(play);
  }

  function makeThumbnail(item, videoUrl, index) {
    var thumbnail = document.createElement(videoUrl ? "a" : "div");
    thumbnail.className = videoUrl ? "video-thumbnail-link" : "video-thumbnail-static";
    if (videoUrl) {
      thumbnail.href = videoUrl;
      thumbnail.target = "_blank";
      thumbnail.rel = "noopener noreferrer";
      thumbnail.setAttribute("aria-label", "Play " + String(item.title || "video"));
    }

    var imageUrl = safeImage(item.thumbnail || item.image || item.cover || item.poster);
    if (imageUrl) {
      var image = document.createElement("img");
      image.src = imageUrl;
      image.alt = "";
      image.loading = index < 2 ? "eager" : "lazy";
      image.decoding = "async";
      image.fetchPriority = index < 2 ? "high" : "low";
      thumbnail.appendChild(image);
    } else {
      var fallback = document.createElement("span");
      fallback.className = "thumbnail-fallback";
      fallback.innerHTML = '<svg viewBox="0 0 48 48" width="42" height="42" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="9" width="38" height="30" rx="6"/><path d="m21 18 10 6-10 6z"/></svg>';
      thumbnail.appendChild(fallback);
    }

    if (videoUrl) appendPlayMark(thumbnail);
    var duration = durationText(item);
    if (duration) {
      var durationBadge = document.createElement("span");
      durationBadge.className = "video-duration";
      durationBadge.textContent = duration;
      thumbnail.appendChild(durationBadge);
    }
    return thumbnail;
  }

  function makeAvatar(creator, value) {
    var avatarUrl = safeImage(value);
    if (avatarUrl) {
      var image = document.createElement("img");
      image.className = "creator-avatar";
      image.src = avatarUrl;
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      return image;
    }
    var fallback = document.createElement("span");
    fallback.className = "creator-fallback";
    if (creator) {
      var initials = String(creator).trim().split(/\s+/)
        .slice(0, 2).map(function (part) { return part.charAt(0); }).join("").toUpperCase();
      fallback.textContent = initials || "C";
    } else {
      fallback.innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/></svg>';
    }
    return fallback;
  }

  function closeMenus(except) {
    Array.prototype.forEach.call(feed.querySelectorAll(".video-menu-wrap"), function (wrap) {
      if (wrap === except) return;
      var button = wrap.querySelector(".menu-button");
      var menu = wrap.querySelector(".video-menu");
      if (button) button.setAttribute("aria-expanded", "false");
      if (menu) menu.hidden = true;
    });
  }

  function copyText(value) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(value);
    }
    return new Promise(function (resolve, reject) {
      var field = document.createElement("textarea");
      field.value = value;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      var copied = false;
      try { copied = document.execCommand("copy"); } catch (_) {}
      field.remove();
      if (copied) resolve();
      else reject(new Error("Clipboard unavailable"));
    });
  }

  function makeMenu(videoUrl) {
    var wrap = document.createElement("div");
    wrap.className = "video-menu-wrap";

    var button = document.createElement("button");
    button.className = "menu-button";
    button.type = "button";
    button.setAttribute("aria-label", "Video options");
    button.setAttribute("aria-expanded", "false");
    button.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg>';

    var menu = document.createElement("div");
    menu.className = "video-menu";
    menu.hidden = true;

    if (videoUrl) {
      var open = document.createElement("a");
      open.href = videoUrl;
      open.target = "_blank";
      open.rel = "noopener noreferrer";
      open.textContent = "Open video";
      menu.appendChild(open);
    }

    var copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copy link";
    copy.disabled = !videoUrl;
    copy.addEventListener("click", function () {
      if (!videoUrl) return;
      copyText(videoUrl).then(function () {
        copy.textContent = "Copied";
      }).catch(function () {
        copy.textContent = "Could not copy";
      }).then(function () {
        window.setTimeout(function () {
          copy.textContent = "Copy link";
          menu.hidden = true;
          button.setAttribute("aria-expanded", "false");
        }, 1300);
      });
    });
    menu.appendChild(copy);

    button.addEventListener("click", function (event) {
      event.stopPropagation();
      var shouldOpen = menu.hidden;
      closeMenus(wrap);
      menu.hidden = !shouldOpen;
      button.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
    });
    menu.addEventListener("click", function (event) { event.stopPropagation(); });
    wrap.append(button, menu);
    return wrap;
  }

  function makeCard(item, index) {
    var card = document.createElement("article");
    card.className = "video-card";

    var videoUrl = core.safeVideoUrl(
      item.url || item.href || item.link || item.video_url || item.videoUrl,
      document.baseURI
    );
    var title = String(item.title || item.caption || "Untitled video");
    var sourceCreator = String(item.creator || "").trim();
    var creator = sourceCreator && sourceCreator.toLowerCase() !== "creator" ? sourceCreator : "";
    var topic = String(item.topic || item.category || "").trim();
    var creatorAvatar = item.creatorAvatar || item.creator_avatar || item.avatar || item.avatar_url || "";
    var searchable = [
      title, creator, topic, item.description, item.caption, item.tags
    ].filter(Boolean).join(" ").toLocaleLowerCase();
    card.dataset.searchText = searchable;

    card.appendChild(makeThumbnail(item, videoUrl, index));
    if(item&&item.product_title&&item.product_image&&item.product_link){
      var productButton=document.createElement("button");productButton.type="button";productButton.className="sho1re1-product-button";productButton.setAttribute("aria-label","View attached product");productButton.title="View product";
      productButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h12l1 14H5L6 7Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
      productButton.addEventListener("click",function(event){event.preventDefault();event.stopPropagation();if(window.Sho1re1OpenProductPopup)window.Sho1re1OpenProductPopup({title:item.product_title,image:item.product_image,link:item.product_link,products:item.products||item.products_json});});
      card.appendChild(productButton);
    }

    var info = document.createElement("div");
    info.className = "video-info";
    info.appendChild(makeAvatar(creator, creatorAvatar));

    var copy = document.createElement("div");
    copy.className = "video-copy";
    if (videoUrl) {
      var titleLink = document.createElement("a");
      titleLink.className = "video-title";
      titleLink.href = videoUrl;
      titleLink.target = "_blank";
      titleLink.rel = "noopener noreferrer";
      titleLink.textContent = title;
      copy.appendChild(titleLink);
    } else {
      var titleText = document.createElement("h2");
      titleText.className = "video-title";
      titleText.textContent = title;
      copy.appendChild(titleText);
    }

    var secondaryLabel = creator || topic;
    if (secondaryLabel) {
      var creatorName = document.createElement("span");
      creatorName.className = creator ? "video-creator" : "video-topic";
      creatorName.textContent = secondaryLabel;
      copy.appendChild(creatorName);
    }

    var meta = core.getVideoMeta(item);
    if (meta.length) {
      var metaText = document.createElement("span");
      metaText.className = "video-meta";
      metaText.textContent = meta.join(" · ");
      copy.appendChild(metaText);
    }

    info.append(copy, makeMenu(videoUrl));
    card.appendChild(info);
    return card;
  }

  function applySearch() {
    var query = String(searchInput && searchInput.value || "").trim().toLocaleLowerCase();
    var cards = Array.prototype.slice.call(feed.querySelectorAll(".video-card"));
    var visible = 0;
    cards.forEach(function (card) {
      var matches = !query || String(card.dataset.searchText || "").indexOf(query) !== -1;
      card.hidden = !matches;
      if (matches) visible++;
    });

    count.textContent = query
      ? visible + " of " + videos.length + " videos"
      : videos.length + (videos.length === 1 ? " video" : " videos");
    empty.textContent = query
      ? "No matching videos found."
      : "No long-form videos are available right now.";
    empty.hidden = visible > 0;
  }

  function finishLoading() {
    window.requestAnimationFrame(function () {
      loading.hidden = true;
    });
  }

  function render(items) {
    videos = core.getVideos(items);
    var fragment = document.createDocumentFragment();
    videos.forEach(function (item, index) {
      fragment.appendChild(makeCard(item, index));
    });
    feed.replaceChildren(fragment);
    applySearch();
    finishLoading();
  }

  document.getElementById("backButton").addEventListener("click", function () {
    if (window.history.length > 1) window.history.back();
    else window.location.href = "./bento-layout.html";
  });

  searchToggle.addEventListener("click", function () {
    var opening = searchWrap.hidden;
    searchWrap.hidden = !opening;
    searchToggle.setAttribute("aria-expanded", opening ? "true" : "false");
    if (opening) {
      window.requestAnimationFrame(function () { searchInput.focus(); });
    } else {
      searchInput.value = "";
      applySearch();
    }
  });

  if (searchInput) {
    searchInput.addEventListener("input", applySearch);
    searchInput.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        searchInput.value = "";
        searchWrap.hidden = true;
        searchToggle.setAttribute("aria-expanded", "false");
        applySearch();
        searchToggle.focus();
      }
    });
  }

  document.addEventListener("click", function () { closeMenus(); });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeMenus();
  });

  var ready = window.Sho1re1MediaReady;
  if (ready && typeof ready.then === "function") {
    ready.then(function (items) {
      render(Array.isArray(items) ? items : window.Sho1re1MediaItems);
    }).catch(function () {
      render([]);
    });
  } else if (Array.isArray(window.Sho1re1MediaItems)) {
    render(window.Sho1re1MediaItems);
  } else {
    window.addEventListener("Sho1re1MediaReady", function () {
      render(window.Sho1re1MediaItems || []);
    }, { once: true });
  }
})();
