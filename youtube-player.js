/* Sho1re1 YouTube player
 * Loads the official YouTube IFrame Player API only when a video is opened.
 */
(function () {
  "use strict";

  var apiPromise = null;
  var player = null;
  var overlay = null;
  var previewPlayer = null;
  var previewHost = null;
  var genericPreviewNode = null;
  var genericPlayerNode = null;

  function safeMediaUrl(value) {
    try {
      var url = new URL(String(value || "").trim(), window.location.href);
      if (url.protocol !== "https:" && url.protocol !== "http:") return "";
      return url.href;
    } catch (_) { return ""; }
  }

  function isDirectVideo(value) {
    var url = safeMediaUrl(value);
    return !!url && /\.(mp4|webm|ogv|ogg|m4v)(?:$|[?#])/i.test(url);
  }

  function getVideoId(value) {
    var raw = String(value || "").trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
    try {
      var url = new URL(raw, window.location.href);
      var host = url.hostname.replace(/^www\./, "").toLowerCase();
      if (host === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] || "";
      if (host.endsWith("youtube.com") || host === "youtube-nocookie.com") {
        if (url.searchParams.get("v")) return url.searchParams.get("v");
        var parts = url.pathname.split("/").filter(Boolean);
        var marker = parts.findIndex(function (part) {
          return part === "shorts" || part === "embed" || part === "live";
        });
        if (marker >= 0) return parts[marker + 1] || "";
      }
    } catch (_) {}
    return "";
  }

  function loadApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (apiPromise) return apiPromise;
    apiPromise = new Promise(function (resolve, reject) {
      var previous = window.onYouTubeIframeAPIReady;
      var timeout = setTimeout(function () {
        reject(new Error("YouTube player API timed out"));
      }, 15000);
      window.onYouTubeIframeAPIReady = function () {
        clearTimeout(timeout);
        if (typeof previous === "function") {
          try { previous(); } catch (_) {}
        }
        resolve();
      };
      if (!document.querySelector('script[data-sho1re1-youtube-api]')) {
        var script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        script.dataset.sho1re1YoutubeApi = "true";
        script.onerror = function () {
          clearTimeout(timeout);
          reject(new Error("Could not load YouTube player API"));
        };
        document.head.appendChild(script);
      }
    }).catch(function (error) {
      apiPromise = null;
      throw error;
    });
    return apiPromise;
  }

  function ensureOverlay() {
    if (overlay) return overlay;
    var style = document.createElement("style");
    style.textContent = [
      "#sho1re1-youtube-overlay{position:fixed;inset:0;z-index:2147483000;background:#080808;display:none;align-items:flex-start;justify-content:center;padding:0;overflow:auto;}",
      "#sho1re1-youtube-overlay.is-open{display:flex;}",
      "#sho1re1-youtube-shell{position:relative;flex:0 0 auto;width:min(100%,900px);margin:0 auto;min-height:100vh;background:#101010;color:#fff;overflow:hidden;opacity:0;transform:translate(34vw,0) scale(.72);transform-origin:center center;border-radius:18px;box-shadow:0 24px 80px rgba(0,0,0,.55);transition:transform .85s cubic-bezier(.2,.8,.2,1),opacity .25s ease,border-radius .65s ease,width .75s ease;}",
      "#sho1re1-youtube-overlay.is-open #sho1re1-youtube-shell{opacity:1;transform:translate(0,0) scale(.72);}",
      "#sho1re1-youtube-overlay.is-expanded #sho1re1-youtube-shell{transform:translate(0,0) scale(1);border-radius:0;width:min(100%,980px);}",
      "#sho1re1-youtube-shell.is-vertical{width:min(100%,420px);}",
      "#sho1re1-youtube-player{width:100%;aspect-ratio:16/9;background:#000;}",
      "#sho1re1-youtube-shell.is-vertical #sho1re1-youtube-player{width:100%;aspect-ratio:9/16;max-height:76vh;}",
      "#sho1re1-youtube-player iframe,#sho1re1-youtube-player video{display:block;width:100%;height:100%;border:0;background:#000;}",
      "#sho1re1-youtube-info{padding:16px 18px 28px;font:500 15px/1.45 Inter,system-ui,sans-serif;background:#101010;}",
      "#sho1re1-youtube-title{font-size:18px;font-weight:700;margin:0 48px 10px 0;}",
      "#sho1re1-youtube-channel{color:#aaa;font-size:13px;margin-bottom:14px;}",
      "#sho1re1-youtube-actions{display:flex;gap:10px;flex-wrap:wrap;color:#ddd;font-size:13px;}",
      "#sho1re1-youtube-actions span{padding:9px 13px;background:#242424;border-radius:22px;}",
      ".card .sho1re1-card-preview{position:absolute;inset:0;z-index:2;background:#000;overflow:hidden;border-radius:inherit;}",
      ".card .sho1re1-card-preview video,.card .sho1re1-card-preview iframe{display:block;width:100%;height:100%;border:0;object-fit:cover;background:#000;}",
      ".card .sho1re1-card-preview .sho1re1-inline-youtube{width:100%;height:100%;pointer-events:none;}",
      ".card .sho1re1-card-preview iframe{width:100%;height:100%;object-fit:cover;}",
      "#sho1re1-youtube-close{position:absolute;right:10px;top:10px;z-index:3;width:42px;height:42px;border:0;border-radius:50%;background:rgba(20,20,20,.8);color:#fff;font-size:27px;line-height:1;cursor:pointer;}",
      "@media(max-width:600px){#sho1re1-youtube-overlay{padding:10px;}#sho1re1-youtube-shell{width:100%;}#sho1re1-youtube-shell.is-vertical{width:min(88vw,420px);height:min(82vh,740px);}}"
    ].join("");
    document.head.appendChild(style);
    overlay = document.createElement("div");
    overlay.id = "sho1re1-youtube-overlay";
    overlay.innerHTML = '<div id="sho1re1-youtube-shell"><button id="sho1re1-youtube-close" type="button" aria-label="Close video">×</button><div id="sho1re1-youtube-player"></div><div id="sho1re1-youtube-info"><div id="sho1re1-youtube-title"></div><div id="sho1re1-youtube-channel">Sho1re1 · Video</div><div id="sho1re1-youtube-actions"><span>♡ Like</span><span>↗ Share</span><span>＋ Save</span></div></div></div>';
    document.body.appendChild(overlay);
    overlay.addEventListener("click", function (event) {
      if (event.target === overlay || event.target.id === "sho1re1-youtube-close") close();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") close();
    });
    return overlay;
  }

  function close() {
    if (player && typeof player.destroy === "function") {
      try { player.destroy(); } catch (_) {}
    }
    player = null;
    if (genericPlayerNode) {
      try { genericPlayerNode.pause && genericPlayerNode.pause(); } catch (_) {}
      genericPlayerNode = null;
    }
    if (overlay) {
      overlay.classList.remove("is-open","is-expanded");
      window.clearTimeout(overlay.expandTimer);
      var shell = overlay.querySelector("#sho1re1-youtube-shell");
      if (shell) shell.classList.remove("is-vertical");
      var target = overlay.querySelector("#sho1re1-youtube-player");
      if (target) target.innerHTML = "";
    }
  }


  function stopPreview() {
    if (previewPlayer && typeof previewPlayer.destroy === "function") {
      try { previewPlayer.destroy(); } catch (_) {}
    }
    previewPlayer = null;
    if (genericPreviewNode) {
      try { genericPreviewNode.pause && genericPreviewNode.pause(); } catch (_) {}
      genericPreviewNode = null;
    }
    if (previewHost) {
      previewHost.innerHTML = "";
      previewHost.classList.remove("is-playing");
    }
    previewHost = null;
  }

  window.Sho1re1StopYouTubePreview = stopPreview;

  window.Sho1re1PreviewYouTube = function (url, host) {
    var videoId = getVideoId(url);
    var safeUrl = safeMediaUrl(url);
    if (!host || (!videoId && !safeUrl)) return false;
    if (previewHost === host && (previewPlayer || genericPreviewNode)) return true;
    stopPreview();
    previewHost = host;
    host.classList.add("is-playing");

    if (videoId) {
      host.innerHTML = '<div class="sho1re1-inline-youtube"></div>';
      var target = host.firstElementChild;
      loadApi().then(function () {
        if (previewHost !== host || !host.isConnected) return;
        previewPlayer = new window.YT.Player(target, {
          videoId: videoId,
          width: "100%",
          height: "100%",
          playerVars: { autoplay: 1, controls: 0, disablekb: 1, playsinline: 1, rel: 0, modestbranding: 1, mute: 1 },
          events: { onReady: function (event) { event.target.mute(); event.target.playVideo(); } }
        });
      }).catch(function (error) {
        console.warn("[Sho1re1 YouTube] Muted preview could not start:", error);
      });
      return true;
    }

    if (isDirectVideo(safeUrl)) {
      var video = document.createElement("video");
      video.src = safeUrl;
      video.autoplay = true;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "none";
      genericPreviewNode = video;
      host.replaceChildren(video);
      var playAttempt = video.play();
      if (playAttempt && playAttempt.catch) playAttempt.catch(function () {});
    } else {
      var frameUrl = new URL(safeUrl);
      frameUrl.searchParams.set("autoplay", "1");
      frameUrl.searchParams.set("mute", "1");
      var frame = document.createElement("iframe");
      frame.src = frameUrl.href;
      frame.title = "Media preview";
      frame.loading = "lazy";
      frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.setAttribute("allowfullscreen", "");
      genericPreviewNode = frame;
      host.replaceChildren(frame);
    }
    return true;
  };

  window.Sho1re1PlayYouTube = function (url, title, contentKind) {
    stopPreview();
    var videoId = getVideoId(url);
    var safeUrl = safeMediaUrl(url);
    if (!videoId && !safeUrl) {
      console.warn("[Sho1re1 Media] Unsupported or invalid media URL:", url);
      return false;
    }
    var root = ensureOverlay();
    var shell = root.querySelector("#sho1re1-youtube-shell");
    var target = root.querySelector("#sho1re1-youtube-player");
    shell.classList.toggle("is-vertical", contentKind === "reel");
    root.classList.remove("is-expanded");
    root.classList.add("is-open");
    root.querySelector("#sho1re1-youtube-title").textContent = title || "Now playing";
    target.innerHTML = "";
    window.clearTimeout(overlay.expandTimer);
    overlay.expandTimer = window.setTimeout(function(){ if(root.classList.contains("is-open")) root.classList.add("is-expanded"); },1000);

    if (videoId) {
      loadApi().then(function () {
        if (!root.classList.contains("is-open")) return;
        player = new window.YT.Player(target, {
          videoId: videoId,
          width: "100%",
          height: "100%",
          playerVars: { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1 },
          events: {
            onReady: function (event) { event.target.playVideo(); },
            onError: function (event) { console.warn("[Sho1re1 YouTube] Playback error:", event.data); }
          }
        });
      }).catch(function (error) {
        console.error("[Sho1re1 YouTube] Player could not start:", error);
      });
      return true;
    }

    if (isDirectVideo(safeUrl)) {
      var video = document.createElement("video");
      video.src = safeUrl;
      video.controls = true;
      video.autoplay = true;
      video.playsInline = true;
      video.preload = "metadata";
      genericPlayerNode = video;
      target.appendChild(video);
      var playAttempt = video.play();
      if (playAttempt && playAttempt.catch) playAttempt.catch(function () {});
    } else {
      var frame = document.createElement("iframe");
      frame.src = safeUrl;
      frame.title = title || "Embedded video";
      frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.setAttribute("allowfullscreen", "");
      genericPlayerNode = frame;
      target.appendChild(frame);
    }
    return true;
  };

  // Stop background playback when the app is hidden to save CPU, battery and data.
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      stopPreview();
      if (player && typeof player.pauseVideo === "function") {
        try { player.pauseVideo(); } catch (_) {}
      }
    }
  });

  window.Sho1re1CloseYouTube = close;
})();