/* Sawantwadi Bento database feed
   Uses the same places + media D1 loaders as the map, then independently
   shuffles the combined feed for a fresh order each time this page opens. */
(function () {
  "use strict";

  const list = document.getElementById("bentoPostsList");
  const loading = document.getElementById("bentoPostsLoading");
  const empty = document.getElementById("bentoPostsEmpty");
  const count = document.getElementById("bentoPostsCount");
  if (!list || !loading || !empty || !count) return;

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
    const imageUrl = safeUrl(item && item.image);
    const link = safeUrl(item && item.link);
    const card = document.createElement(link ? "a" : "article");
    card.className = "sho-bento-post sho-bento-post--" + kind;
    if (link) {
      card.href = link;
      card.target = "_top";
      card.rel = "noopener";
    }
    card.setAttribute("aria-label", title);

    if (imageUrl) {
      const image = document.createElement("img");
      image.src = imageUrl;
      image.alt = title;
      image.loading = "lazy";
      image.decoding = "async";
      image.fetchPriority = "low";
      card.appendChild(image);
    }

    if (kind === "place" || kind === "post") {
      const copy = document.createElement("span");
      copy.className = "sho-bento-post-copy";
      const titleNode = document.createElement("span");
      titleNode.className = "sho-bento-post-title";
      titleNode.textContent = title;
      const typeNode = document.createElement("span");
      typeNode.className = "sho-bento-post-type";
      typeNode.textContent = String(item && item.subtype || item && item.type || (kind === "post" ? "Post" : "Place"));
      copy.append(titleNode, typeNode);
      card.appendChild(copy);
    }

    card.dataset.bentoIndex = String(index);
    return card;
  }

  function finish(items) {
    loading.hidden = true;
    const randomized = shuffle(items.slice());
    if (!randomized.length) {
      empty.hidden = false;
      count.textContent = "0 posts";
      return;
    }
    const fragment = document.createDocumentFragment();
    randomized.forEach((item, index) => fragment.appendChild(makeCard(item, index)));
    list.replaceChildren(fragment);
    count.textContent = randomized.length + (randomized.length === 1 ? " post" : " posts");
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