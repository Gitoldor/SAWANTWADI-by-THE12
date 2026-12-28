/* Sho1re1 Media feed adapter: live Sho1re1 long-form and Shorts data. */
(function (root) {
  "use strict";
  if (root.Sho1re1MediaReady) return;

  var API = "https://sawantwadi-read-api.onrender.com";
  var CACHE_KEY = "sho1re1_media_hub_feed_v5";
  var CACHE_TIME_KEY = "sho1re1_media_hub_feed_time_v5";
  var CACHE_TTL = 120000;

  var cached = null;
  try {
    var raw = localStorage.getItem(CACHE_KEY);
    var when = Number(localStorage.getItem(CACHE_TIME_KEY) || 0);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) cached = { items: parsed, fresh: when > 0 && Date.now() - when < CACHE_TTL };
    }
  } catch (_) {}

  root.allMediaData = [];
  root.mediaData = [];
  function publish(items) {
    if (root.Sho1re1Profiles) items = root.Sho1re1Profiles.rememberRows(items);
    root.allMediaData = items.slice();
    root.mediaData = items.slice();
    root.Sho1re1MediaItems = items.slice();
    root.dispatchEvent(new CustomEvent("Sho1re1MediaReady", { detail: { count: items.length } }));
    return items;
  }
  function firstValue(row, keys, fallback) {
    for (var i = 0; i < keys.length; i++) {
      var value = row && row[keys[i]];
      if (value !== undefined && value !== null && String(value).trim() !== "") return value;
    }
    return fallback || "";
  }
  function normalize(row, kind, index) {
    row = row && typeof row === "object" ? row : {};
    var url = firstValue(row, [
      "url", "link", "video_url", "videoUrl", "media_url", "mediaUrl",
      "youtube_url", "youtubeUrl", "embed_url", "embedUrl",
      "source_url", "sourceUrl", "file_url", "fileUrl"
    ]);
    var id = firstValue(row, ["id", "short_id", "shortId", "post_id", "postId", "media_id", "mediaId"], url || (kind + "_" + index));
    var thumbnail = firstValue(row, [
      "thumbnail", "thumbnail_url", "thumbnailUrl", "image", "image_url",
      "imageUrl", "cover", "cover_url", "coverUrl", "poster"
    ]);
    var creator = firstValue(row, [
      "creator", "creator_name", "creatorName", "author", "author_name",
      "authorName", "username", "user_name", "displayName", "name"
    ], "Creator");
    var creatorAvatar = firstValue(row, [
      "author_picture", "creatorAvatar", "creator_avatar", "creatorAvatarUrl",
      "avatar", "avatar_url", "avatarUrl", "profile_image", "profileImage"
    ]);
    var title = firstValue(row, ["title", "caption", "description", "name"], "Untitled");
    return Object.assign({}, row, {
      id: String(id),
      type: kind === "long_form" ? "video" : "shorts",
      title: String(title),
      creator: String(creator),
      creatorAvatar: String(creatorAvatar || ""),
      url: String(url || ""),
      href: String(url || ""),
      thumbnail: String(thumbnail || ""),
      image: String(thumbnail || "")
    });
  }
  function firstNonEmptyArray(payload, keys) {
    var empty = [];
    for (var i = 0; i < keys.length; i++) {
      var candidate = payload && payload[keys[i]];
      if (!Array.isArray(candidate)) continue;
      if (candidate.length) return candidate;
      empty = candidate;
    }
    return empty;
  }
  function rowsFrom(payload) {
    var longForms = firstNonEmptyArray(payload, ["long_forms", "longForms"]);
    // Prefer the dedicated Shorts collection, but keep older reel feeds
    // visible when the API returns an empty Shorts array during migration.
    var shortRows = firstNonEmptyArray(payload, ["shorts", "short_forms", "short_videos", "reels"]);
    var videos = longForms.map(function (row, i) { return normalize(row, "long_form", i); });
    var shorts = shortRows.map(function (row, i) { return normalize(row, "shorts", i); });
    return videos.concat(shorts);
  }
  function fetchFeed() {
    return fetch(API + "/media", {
      method: "GET",
      headers: { "Accept": "application/json" },
      cache: "no-store"
    }).then(function (response) {
      if (!response.ok) throw new Error("Sho1re1 media API returned HTTP " + response.status);
      return response.json();
    }).then(function (payload) {
      if (!payload || payload.success !== true) throw new Error("Invalid Sho1re1 media response");
      var items = rowsFrom(payload);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(items));
        localStorage.setItem(CACHE_TIME_KEY, String(Date.now()));
      } catch (_) {}
      return publish(items);
    });
  }

  if (cached && cached.fresh) {
    root.Sho1re1MediaReady = Promise.resolve(publish(cached.items));
  } else {
    root.Sho1re1MediaReady = fetchFeed().catch(function (error) {
      console.error("[Sho1re1 Media] Live feed could not load:", error);
      if (cached && Array.isArray(cached.items)) return publish(cached.items);
      return publish([]);
    });
  }
})(window);
