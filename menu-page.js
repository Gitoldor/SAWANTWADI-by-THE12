
(function () {
  "use strict";

  function renderSuggested() {
    const list = document.getElementById("suggestedList");
    if (!list) return;

    const data = Array.isArray(window.exploreData)
      ? window.exploreData
      : [];

    const items = data
      .filter(item => item && typeof item === "object")
      .slice(0, 3);

    const fragment = document.createDocumentFragment();

    items.forEach((item, index) => {
      const link = document.createElement("a");
      link.className = "list-item";
      link.href = "explore.html";
      link.style.animationDelay = `${0.12 + index * 0.06}s`;

      const icon = document.createElement("div");
      icon.className = "icon-wrapper";

      const img = document.createElement("img");
      img.className = "community-image";
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";

      if (typeof item.image === "string" && item.image.trim()) {
        try {
          const imageURL = new URL(item.image.trim(), document.baseURI);

          if (
            imageURL.protocol === "https:" ||
            imageURL.protocol === "http:"
          ) {
            img.src = imageURL.href;
          }
        } catch (error) {
          console.warn("Invalid suggested image URL:", error);
        }
      }

      img.addEventListener("error", function () {
        img.removeAttribute("src");
      }, { once: true });

      icon.appendChild(img);

      const title = document.createElement("span");
      title.className = "item-title";
      title.textContent =
        typeof item.title === "string" && item.title.trim()
          ? item.title.trim()
          : "Community";

      link.appendChild(icon);
      link.appendChild(title);
      fragment.appendChild(link);
    });

    list.replaceChildren(fragment);
  }

  function start() {
    if (Array.isArray(window.exploreData)) {
      renderSuggested();
      return;
    }

    const exploreScript = document.querySelector(
      'script[src$="explore.js"]'
    );

    if (exploreScript) {
      exploreScript.addEventListener("load", renderSuggested, {
        once: true
      });
      exploreScript.addEventListener("error", function () {
        console.error("Could not load explore.js");
      }, { once: true });
    } else {
      console.error(
        "explore.js must be loaded before the Suggested renderer."
      );
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, {
      once: true
    });
  } else {
    start();
  }
})();
