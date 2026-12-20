(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.Sho1re1LongFormCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function getVideos(items) {
    if (!Array.isArray(items)) return [];
    return items.filter(function (item) {
      return item && String(item.type || "").toLowerCase() === "video";
    });
  }

  function firstValue(item, keys) {
    for (var i = 0; i < keys.length; i++) {
      var value = item && item[keys[i]];
      if (value !== undefined && value !== null && String(value).trim() !== "") {
        return value;
      }
    }
    return null;
  }

  function formatViews(value) {
    if (typeof value === "number" || (typeof value === "string" && /^\d+(\.\d+)?$/.test(value.trim()))) {
      var number = Number(value);
      if (!Number.isFinite(number) || number < 0) return "";
      return new Intl.NumberFormat("en", {
        notation: "compact",
        maximumFractionDigits: 1
      }).format(number) + " views";
    }
    var label = String(value || "").trim();
    if (!label) return "";
    return /views?$/i.test(label) ? label : label + " views";
  }

  function formatAge(value, now) {
    var date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    var current = now instanceof Date ? now.getTime() : Date.now();
    var elapsed = Math.max(0, current - date.getTime());
    var units = [
      { name: "year", ms: 365 * 24 * 60 * 60 * 1000 },
      { name: "month", ms: 30 * 24 * 60 * 60 * 1000 },
      { name: "week", ms: 7 * 24 * 60 * 60 * 1000 },
      { name: "day", ms: 24 * 60 * 60 * 1000 },
      { name: "hour", ms: 60 * 60 * 1000 },
      { name: "minute", ms: 60 * 1000 }
    ];
    for (var i = 0; i < units.length; i++) {
      if (elapsed >= units[i].ms) {
        var count = Math.floor(elapsed / units[i].ms);
        return count + " " + units[i].name + (count === 1 ? "" : "s") + " ago";
      }
    }
    return "just now";
  }

  function getVideoMeta(item, now) {
    var result = [];
    var views = firstValue(item, [
      "views", "view_count", "viewCount", "views_count", "viewsCount"
    ]);
    var viewLabel = views === null ? "" : formatViews(views);
    if (viewLabel) result.push(viewLabel);

    var published = firstValue(item, [
      "published_at", "publishedAt", "created_at", "createdAt",
      "uploaded_at", "uploadedAt", "createdOn", "date"
    ]);
    var ageLabel = published === null ? "" : formatAge(published, now);
    if (ageLabel) result.push(ageLabel);
    return result;
  }

  function safeVideoUrl(value, base) {
    if (value === undefined || value === null || String(value).trim() === "") return "";
    try {
      var url = new URL(String(value).trim(), base || "https://sawantwadi.local/");
      if (url.protocol !== "http:" && url.protocol !== "https:") return "";
      return url.href;
    } catch (_) {
      return "";
    }
  }

  return {
    getVideos: getVideos,
    getVideoMeta: getVideoMeta,
    safeVideoUrl: safeVideoUrl
  };
});
