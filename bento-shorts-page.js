


    /* =========================================================
       CONFIGURATION
    ========================================================= */

    const CONFIG = {

      viewportId:
        "shortsViewport",

      shortType:
        "shorts",

      deepLinkParameter:
        "short",

      activeStorageKey:
        "bento-shorts-active-id",

      indexStorageKey:
        "bento-shorts-active-index",

      orderStorageKey:
        "bento-shorts-feed-order",

      scrollSettleDelay:
        90,

      minimumSwipeDistance:
        42,

      swipeVelocity:
        0.22,

      swipeLockDuration:
        420

    };


    /* =========================================================
       INDEXEDDB
    ========================================================= */

    const DB_NAME =
      "ShortsAppDB";


    const DB_VERSION =
      1;


    const STORE_NAME =
      "saved_shorts";

    // The original 67 app supplied logInteraction() from data.js.
    // The integrated adapter only loads Media data, so define the
    // AnalyticsDB writer here to preserve Shorts watch history.
    async function logInteraction(mediaId, type) {
      let db = null;
      try {
        db = await new Promise((resolve, reject) => {
          const request = indexedDB.open("AnalyticsDB", 4);
          request.onupgradeneeded = event => {
            const analyticsDB = event.target.result;
            if (!analyticsDB.objectStoreNames.contains("interactions")) {
              analyticsDB.createObjectStore("interactions", {
                keyPath: "id",
                autoIncrement: true
              });
            }
            if (!analyticsDB.objectStoreNames.contains("bookmarks")) {
              analyticsDB.createObjectStore("bookmarks", {
                keyPath: "mediaId"
              });
            }
          };
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error || new Error("Could not open AnalyticsDB."));
          request.onblocked = () => reject(new Error("AnalyticsDB upgrade is blocked."));
        });

        await new Promise((resolve, reject) => {
          const tx = db.transaction("interactions", "readwrite");
          tx.objectStore("interactions").add({
            mediaId: String(mediaId),
            type: String(type || "view"),
            timestamp: new Date().toISOString()
          });
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error || new Error("Could not log media interaction."));
          tx.onabort = () => reject(tx.error || new Error("Media interaction was cancelled."));
        });
      } catch (error) {
        console.warn("[Media Shorts] Could not log watch history:", error);
      } finally {
        if (db) db.close();
      }
    }


    function openDB() {

      return new Promise(

        (resolve, reject) => {

          const request =
            indexedDB.open(
              DB_NAME,
              DB_VERSION
            );


          request.onupgradeneeded =
            event => {

              const db =
                event.target.result;


              if (

                !db.objectStoreNames
                  .contains(STORE_NAME)

              ) {

                db.createObjectStore(

                  STORE_NAME,

                  {
                    keyPath: "id"
                  }

                );

              }

            };


          request.onsuccess =
            () => {

              resolve(
                request.result
              );

            };


          request.onerror =
            event => {

              reject(
                event.target.error
              );

            };

        }

      );

    }


    async function saveShortToDB(item) {

      const db =
        await openDB();


      return new Promise(

        (resolve, reject) => {

          const transaction =
            db.transaction(

              STORE_NAME,

              "readwrite"

            );


          const store =
            transaction.objectStore(
              STORE_NAME
            );


          const request =
            store.put({

              ...item,

              savedAt:
                Date.now()

            });


          request.onsuccess =
            () => resolve();


          request.onerror =
            event =>

              reject(
                event.target.error
              );

        }

      );

    }


    async function removeShortFromDB(id) {

      const db =
        await openDB();


      return new Promise(

        (resolve, reject) => {

          const transaction =
            db.transaction(

              STORE_NAME,

              "readwrite"

            );


          const store =
            transaction.objectStore(
              STORE_NAME
            );


          const request =
            store.delete(id);


          request.onsuccess =
            () => resolve();


          request.onerror =
            event =>

              reject(
                event.target.error
              );

        }

      );

    }


    async function isShortSaved(id) {

      const db =
        await openDB();


      return new Promise(

        resolve => {

          const transaction =
            db.transaction(

              STORE_NAME,

              "readonly"

            );


          const store =
            transaction.objectStore(
              STORE_NAME
            );


          const request =
            store.get(id);


          request.onsuccess =
            () =>

              resolve(
                !!request.result
              );


          request.onerror =
            () => resolve(false);

        }

      );

    }


    /* =========================================================
       APPLICATION STATE
    ========================================================= */

    let viewport =
      null;


    let feed =
      [];


    let currentIndex =
      0;


    let activeSlide =
      null;


    let activeIframe =
      null;

    let activePlayer = null;
    let activePlayerReady = false;
    let pendingPlaybackDesired = null;
    let youtubeApiPromise = null;
    let activePlaybackIsPlaying = false;
    let lastTouchEndAt = 0;
    let gesturePreview = null;
    let gesturePreviewImage = null;
    let gesturePreviewDirection = 0;


    let topSpacer =
      null;


    let bottomSpacer =
      null;


    let scrollTimer =
      null;


    let resizeTimer =
      null;


    let touchStartY =
      0;

    let touchStartX =
      0;

    let touchStartTime =
      0;

    let swipeLockedUntil =
      0;

    let activeTouchId =
      null;

    let swipeGestureActive = false;


    let isProgrammaticScroll =
      false;


    let isRendering =
      false;


    let lastViewId =
      null;


    let suspendedIndex =
      null;


    /* =========================================================
       DATA EXTRACTION

       data.js stays untouched.
    ========================================================= */

    function getShortsData() {

      if (
        typeof mediaData ===
        "undefined"
      ) {

        return [];

      }


      if (
        !Array.isArray(mediaData)
      ) {

        return [];

      }


      return mediaData.filter(

        item =>

          item

          &&

          item.type ===
          CONFIG.shortType

      );

    }


    /* =========================================================
       FREEZE FEED ORDER

       Prevents feed jumping around.
    ========================================================= */

    function getFrozenSessionFeed() {

      const shorts =
        getShortsData();


      if (!shorts.length) {

        return [];

      }


      /*
        Keep original data.js order.

        No unnecessary cloning
        of every object.
      */

      return shorts;

    }


    /* =========================================================
       DEEP LINK

       shorts2.html?id=s3
    ========================================================= */

    function getRequestedId() {

      try {

        const parameters =
          new URLSearchParams(
            window.location.search
          );


        return parameters.get(
          CONFIG.deepLinkParameter
        );

      }

      catch (error) {

        return null;

      }

    }


    /* =========================================================
       INITIAL INDEX
    ========================================================= */

    function getInitialIndex() {

      if (!feed.length) {

        return 0;

      }


      /*
        URL has highest priority.
      */

      const requestedId =
        getRequestedId();


      if (requestedId) {

        const requestedIndex =
          feed.findIndex(

            item =>

              item.id ===
              requestedId

          );


        if (
          requestedIndex >= 0
        ) {

          return requestedIndex;

        }

      }


      /*
        Restore active Short.
      */

      try {

        const savedId =
          sessionStorage.getItem(
            CONFIG.activeStorageKey
          );


        if (savedId) {

          const savedIndex =
            feed.findIndex(

              item =>

                item.id ===
                savedId

            );


          if (
            savedIndex >= 0
          ) {

            return savedIndex;

          }

        }

      }

      catch (error) {}


      return 0;

    }


    /* =========================================================
       VIEWPORT HEIGHT
    ========================================================= */

    function getViewportHeight() {

      return (

        viewport?.clientHeight

        ||

        window.innerHeight

        ||

        1

      );

    }


    /* =========================================================
       VIRTUAL SPACER
    ========================================================= */

    function createSpacer() {

      const spacer =
        document.createElement(
          "div"
        );


      spacer.className =
        "virtual-spacer";


      spacer.setAttribute(
        "aria-hidden",
        "true"
      );


      return spacer;

    }


    /* =========================================================
       UPDATE VIRTUAL SPACERS
    ========================================================= */

    function updateVirtualSpacers() {

      if (
        !topSpacer ||
        !bottomSpacer
      ) {
        return;
      }


      const height =
        getViewportHeight();


      /*
        Space representing all Shorts
        before the current Short.
      */

      topSpacer.style.height =

        (currentIndex * height)

        + "px";


      /*
        Space representing all Shorts
        after the current Short.
      */

      bottomSpacer.style.height =

        (
          Math.max(
            0,
            feed.length - currentIndex - 1
          )

          * height
        )

        + "px";

    }


    /* =========================================================
       YOUTUBE ID EXTRACTION
    ========================================================= */

    function extractYouTubeId(url) {

      if (!url) {
        return "";
      }


      try {

        const parsed =
          new URL(url);


        /* youtube.com/shorts/VIDEO_ID */

        if (
          parsed.pathname.includes("/shorts/")
        ) {

          return parsed.pathname
            .split("/shorts/")[1]
            .split("/")[0];

        }


        /* youtube.com/watch?v=VIDEO_ID */

        const videoId =
          parsed.searchParams.get("v");


        if (videoId) {

          return videoId;

        }


        /* youtu.be/VIDEO_ID */

        const parts =
          parsed.pathname
            .split("/")
            .filter(Boolean);


        return (
          parts[parts.length - 1]
          ||
          ""
        );

      }

      catch (error) {

        const parts =
          String(url)
            .split("?")[0]
            .split("#")[0]
            .split("/")
            .filter(Boolean);


        return (
          parts[parts.length - 1]
          ||
          ""
        );

      }

    }


    /* =========================================================
       EMBED URL

       autoplay = 0
       mute = 0

       The Short waits for the user
       to press YouTube's native play button.
    ========================================================= */

    function getEmbedURL(item) {

      const videoId =
        extractYouTubeId(item.url);


      if (!videoId) {
        return "";
      }


      const parameters =
        new URLSearchParams({

          autoplay: "0",

          mute: "0",

          loop: "1",

          playlist: videoId,

          controls: "1",

          modestbranding: "1",

          rel: "0",

          playsinline: "1",

          enablejsapi: "1",

          origin: window.location.origin

        });


      return (

        "https://www.youtube.com/embed/"

        +

        encodeURIComponent(videoId)

        +

        "?"

        +

        parameters.toString()

      );

    }


    function ensureGesturePreview() {
      if (gesturePreview?.isConnected) return;

      const app = viewport?.closest(".app-container") || viewport?.parentElement;
      if (!app) return;

      gesturePreview = document.createElement("div");
      gesturePreview.className = "short-gesture-preview";
      Object.assign(gesturePreview.style, {
        position: "absolute",
        inset: "0",
        zIndex: "1",
        background: "#000",
        overflow: "hidden",
        opacity: "0",
        pointerEvents: "none",
        transform: "translate3d(0,100%,0)",
        willChange: "transform, opacity"
      });

      gesturePreviewImage = document.createElement("img");
      gesturePreviewImage.alt = "";
      Object.assign(gesturePreviewImage.style, {
        display: "block",
        width: "100%",
        height: "100%",
        objectFit: "cover",
        objectPosition: "center",
        pointerEvents: "none"
      });
      gesturePreview.appendChild(gesturePreviewImage);
      app.appendChild(gesturePreview);
    }


    function prepareGesturePreview(item, direction) {
      ensureGesturePreview();
      if (!gesturePreview) return;

      gesturePreviewDirection = direction;
      const height = getViewportHeight();
      const thumbnail = String(item?.thumbnail || item?.image || "");
      gesturePreviewImage.src =
        /^https?:\/\//i.test(thumbnail) ? thumbnail : "";

      gesturePreview.style.transition = "none";
      gesturePreview.style.opacity = thumbnail ? "1" : "0";
      gesturePreview.style.transform =
        "translate3d(0," + (direction * height) + "px,0)";
    }


    function setGesturePreviewPosition(direction, deltaY) {
      if (!gesturePreview) return;
      const height = getViewportHeight();
      // Next Short starts below; previous Short starts above. Both follow
      // the same finger displacement, exactly like a vertical pager.
      const offset = direction * height - deltaY;
      gesturePreview.style.transform =
        "translate3d(0," + offset + "px,0)";
    }


    function hideGesturePreview(animate) {
      if (!gesturePreview) return;
      const direction = gesturePreviewDirection || 1;
      gesturePreview.style.transition = animate
        ? "transform 210ms cubic-bezier(.22,.8,.24,1), opacity 180ms ease"
        : "none";
      gesturePreview.style.transform =
        "translate3d(0," + (direction * getViewportHeight()) + "px,0)";
      gesturePreview.style.opacity = "0";
    }


    /* =========================================================
       YOUTUBE IFRAME API
    ========================================================= */

    function loadYouTubePlayerAPI() {
      if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
      if (youtubeApiPromise) return youtubeApiPromise;

      youtubeApiPromise = new Promise((resolve, reject) => {
        let settled = false;
        let timeoutId = null;
        const finish = error => {
          if (settled) return;
          settled = true;
          if (timeoutId) clearTimeout(timeoutId);
          if (error) reject(error);
          else resolve(window.YT);
        };

        const previousReady = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = function () {
          if (typeof previousReady === "function") {
            try { previousReady(); } catch (error) {}
          }
          finish(window.YT && window.YT.Player
            ? null
            : new Error("YouTube Player API did not initialize."));
        };

        timeoutId = window.setTimeout(
          () => finish(new Error("YouTube Player API timed out.")),
          15000
        );

        let script = document.querySelector(
          'script[src="https://www.youtube.com/iframe_api"]'
        );
        if (!script) {
          script = document.createElement("script");
          script.src = "https://www.youtube.com/iframe_api";
          script.async = true;
          script.onerror = () => finish(
            new Error("Could not load YouTube Player API.")
          );
          document.head.appendChild(script);
        } else {
          script.addEventListener("error", () => finish(
            new Error("Could not load YouTube Player API.")
          ), { once: true });
        }
      });

      return youtubeApiPromise;
    }


    function updatePlaybackHint() {
      const hint = activeSlide?.querySelector(".short-playback-hint");
      if (hint) hint.style.opacity = activePlaybackIsPlaying ? "0" : "1";
    }


    function toggleActivePlayback() {
      if (!activePlayer || !activePlayerReady) {
        pendingPlaybackDesired =
          pendingPlaybackDesired === null ? true : !pendingPlaybackDesired;
        return;
      }

      try {
        const state = activePlayer.getPlayerState();
        const isPlaying =
          state === window.YT.PlayerState.PLAYING ||
          state === window.YT.PlayerState.BUFFERING;

        // The first tap turns sound on for muted autoplay. Later taps
        // keep the familiar play/pause behavior.
        if (isPlaying && activePlayer.isMuted()) {
          activePlayer.unMute();
          return;
        }

        if (isPlaying) activePlayer.pauseVideo();
        else {
          if (activePlayer.isMuted()) activePlayer.unMute();
          activePlayer.playVideo();
        }
      } catch (error) {
        console.warn("[Bento Shorts] Playback control unavailable:", error);
      }
    }


    function connectYouTubePlayer(playerHost, item) {
      const expectedSlide = activeSlide;
      const videoId = extractYouTubeId(item?.url);

      if (!playerHost || !videoId) {
        console.warn("[Bento Shorts] Missing player host or YouTube video ID.");
        return;
      }

      loadYouTubePlayerAPI().then(YT => {
        if (
          !playerHost.isConnected ||
          activeSlide !== expectedSlide ||
          !expectedSlide?.isConnected
        ) return;

        activePlayer = new YT.Player(playerHost, {
          height: "100%",
          width: "100%",
          videoId,
          playerVars: {
            autoplay: 1,
            mute: 1,
            controls: 0,
            loop: 1,
            playlist: videoId,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin
          },
          events: {
            onReady(event) {
              // YT.Player replaces the host DIV with its own iframe.
              // Check the slide identity, not the now-replaced host node.
              if (
                activeSlide !== expectedSlide ||
                !expectedSlide.isConnected ||
                feed[currentIndex]?.id !== item.id
              ) {
                try { event.target.destroy(); } catch (error) {}
                return;
              }

              activePlayer = event.target;
              activeIframe = event.target.getIframe();

              // The API creates this iframe itself, so apply the
              // required referrer policy to the generated element too.
              if (activeIframe) {
                activeIframe.referrerPolicy = "strict-origin-when-cross-origin";
                activeIframe.setAttribute(
                  "referrerpolicy",
                  "strict-origin-when-cross-origin"
                );
                activeIframe.allow =
                  "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
                activeIframe.allowFullscreen = true;
                activeIframe.title = item.title || "Short video";
              }

              activePlayerReady = true;

              // Start muted so mobile browsers allow Reels-style autoplay.
              try {
                activePlayer.mute();
                activePlayer.playVideo();
              } catch (error) {}

              if (pendingPlaybackDesired !== null) {
                const shouldPlay = pendingPlaybackDesired;
                pendingPlaybackDesired = null;
                if (shouldPlay) activePlayer.playVideo();
                else activePlayer.pauseVideo();
              }
              updatePlaybackHint();
            },

            onStateChange(event) {
              if (
                activeSlide !== expectedSlide ||
                event.target !== activePlayer
              ) return;

              activePlaybackIsPlaying =
                event.data === YT.PlayerState.PLAYING ||
                event.data === YT.PlayerState.BUFFERING;
              updatePlaybackHint();
            },

            onError(event) {
              if (activeSlide !== expectedSlide) return;
              console.warn(
                "[Bento Shorts] YouTube player error:",
                event.data
              );

              const failedFrame = event.target?.getIframe?.();
              if (failedFrame?.isConnected) activeIframe = failedFrame;
              showNativeYouTubeFallback(
                failedFrame?.isConnected ? failedFrame : playerHost,
                item,
                expectedSlide
              );
            }
          }
        });
      }).catch(error => {
        youtubeApiPromise = null;
        console.warn(
          "[Bento Shorts] YouTube Player API unavailable; using native controls:",
          error
        );
        showNativeYouTubeFallback(playerHost, item, expectedSlide);
      });
    }


    function showNativeYouTubeFallback(playerHost, item, expectedSlide) {
      if (
        activeSlide !== expectedSlide ||
        !expectedSlide?.isConnected
      ) return;

      const fallbackTarget =
        playerHost?.isConnected
          ? playerHost
          : activeIframe?.isConnected
            ? activeIframe
            : expectedSlide.querySelector(".short-embed-frame");

      if (!fallbackTarget?.isConnected) return;

      const fallbackFrame = document.createElement("iframe");
      fallbackFrame.className = "short-embed-frame";
      fallbackFrame.title = item.title || "Short video";
      fallbackFrame.allow =
        "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      fallbackFrame.allowFullscreen = true;
      fallbackFrame.referrerPolicy = "strict-origin-when-cross-origin";
      fallbackFrame.setAttribute(
        "referrerpolicy",
        "strict-origin-when-cross-origin"
      );
      fallbackFrame.src = getEmbedURL(item);
      fallbackFrame.style.width = "100%";
      fallbackFrame.style.height = "100%";

      fallbackTarget.replaceWith(fallbackFrame);
      activeIframe = fallbackFrame;
      activePlayer = null;
      activePlayerReady = false;

      // Native controls are exposed only when the API fallback is active.
      const gestureLayer = expectedSlide.querySelector(".short-gesture-layer");
      if (gestureLayer) gestureLayer.style.pointerEvents = "none";
      const hint = expectedSlide.querySelector(".short-playback-hint");
      if (hint) hint.style.display = "none";
    }


    /* =========================================================
       HARD KILL OLD SHORT

       Completely removes:

       - Old Short
       - Old iframe
       - YouTube embed

       It does not remain in the DOM.
    ========================================================= */

    function destroyActiveShort() {

      const oldSlide =
        activeSlide;


      const oldIframe =
        activeIframe;


      activeSlide =
        null;

      if (activePlayer) {
        try { activePlayer.destroy(); } catch (error) {}
      }
      activePlayer = null;
      activePlayerReady = false;
      pendingPlaybackDesired = null;
      activePlaybackIsPlaying = false;

      activeIframe =
        null;


      /* Kill iframe first */

      if (oldIframe) {

        try {

          oldIframe.src =
            "about:blank";

        }

        catch (error) {}


        try {

          oldIframe.removeAttribute(
            "src"
          );

        }

        catch (error) {}


        try {

          oldIframe.remove();

        }

        catch (error) {}

      }


      /* Kill entire slide */

      if (oldSlide) {

        try {

          oldSlide.replaceChildren();

        }

        catch (error) {}


        try {

          oldSlide.remove();

        }

        catch (error) {}

      }


      /*
        Safety cleanup.

        Guarantees that no old
        Short remains in the DOM.
      */

      if (viewport) {

        const remainingSlides =
          viewport.querySelectorAll(
            ".short-slide"
          );


        remainingSlides.forEach(

          slide => {

            const iframe =
              slide.querySelector(
                "iframe"
              );


            if (iframe) {

              try {

                iframe.src =
                  "about:blank";

              }

              catch (error) {}


              try {

                iframe.remove();

              }

              catch (error) {}

            }


            try {

              slide.remove();

            }

            catch (error) {}

          }

        );

      }

    }


    /* =========================================================
       SAVE SESSION STATE
    ========================================================= */

    function saveCurrentState() {

      const item =
        feed[currentIndex];


      if (!item) {
        return;
      }


      try {

        sessionStorage.setItem(

          CONFIG.activeStorageKey,

          item.id

        );


        sessionStorage.setItem(

          CONFIG.indexStorageKey,

          String(currentIndex)

        );

      }

      catch (error) {}

    }


    /* =========================================================
       CREATE ACTIVE SHORT

       This is the ONLY place
       where a Short is created.

       Result:

       ONE SHORT
       ONE IFRAME
    ========================================================= */

    function createActiveShort(item) {

      const slide =
        document.createElement(
          "section"
        );


      slide.className =
        "short-slide";


      slide.dataset.id =
        item.id;


      /* =======================================================
         YOUTUBE IFRAME
      ======================================================= */

      const playerHost =
        document.createElement("div");

      playerHost.className = "short-embed-frame";
      playerHost.setAttribute("aria-label", item.title || "Short video");
      playerHost.style.width = "100%";
      playerHost.style.height = "100%";

      /*
        The official YouTube IFrame API replaces this host with its
        generated iframe. connectYouTubePlayer() stores that real iframe
        after onReady, so cleanup always targets the live player.
      */
      slide.appendChild(playerHost);

      // Full-screen gesture surface, like a normal vertical Reel feed.
      // Existing actions and caption sit above this layer.
      const gestureLayer = document.createElement("div");
      gestureLayer.className = "short-gesture-layer";
      gestureLayer.setAttribute("aria-label", "Swipe up or down to change video");
      Object.assign(gestureLayer.style, {
        position: "absolute",
        inset: "0",
        zIndex: "18",
        background: "transparent",
        touchAction: "none",
        pointerEvents: "auto"
      });

      const playbackHint = document.createElement("div");
      playbackHint.className = "short-playback-hint";
      playbackHint.setAttribute("aria-hidden", "true");
      playbackHint.innerHTML = `
        <svg viewBox="0 0 24 24" width="30" height="30" fill="white" aria-hidden="true">
          <path d="M8 5.8c0-.8.9-1.3 1.6-.9l9.2 6.1c.6.4.6 1.3 0 1.7l-9.2 6.1c-.7.4-1.6-.1-1.6-.9V5.8z"/>
        </svg>
      `;
      Object.assign(playbackHint.style, {
        position: "absolute",
        left: "50%",
        top: "50%",
        width: "68px",
        height: "68px",
        marginLeft: "-34px",
        marginTop: "-34px",
        borderRadius: "50%",
        background: "rgba(0,0,0,.48)",
        display: "grid",
        placeItems: "center",
        pointerEvents: "none",
        opacity: "1",
        transition: "opacity 160ms ease",
        zIndex: "1"
      });
      gestureLayer.appendChild(playbackHint);
      gestureLayer.addEventListener("click", () => {
        if (Date.now() - lastTouchEndAt > 500) toggleActivePlayback();
      });
      slide.appendChild(gestureLayer);


      /* =======================================================
         ACTIONS BAR
      ======================================================= */

      const actions =
        document.createElement(
          "aside"
        );


      actions.className =
        "actions-bar";


      actions.innerHTML = `

        <button
          class="action-btn"
          type="button"
        >

          <div class="action-icon-wrapper">

            <svg viewBox="0 0 24 24">

              <path d="
                M1 21h4V9H1v12zm22-11
                c0-1.1-.9-2-2-2h-6.31
                l.95-4.57.03-.32
                c0-.41-.17-.79-.44-1.06
                L14.17 1 7.58 7.59
                C7.22 7.95 7 8.45 7 9
                v10c0 1.1.9 2 2 2h9
                c.83 0 1.54-.5 1.84-1.22
                l3.02-7.05
                c.09-.23.14-.47.14-.73
                v-2z
              "/>

            </svg>

          </div>

          <span>
            Like
          </span>

        </button>


        <button
          class="action-btn save-btn"
          type="button"
          data-id="${item.id}"
        >

          <div class="action-icon-wrapper">

            <svg viewBox="0 0 24 24">

              <path d="
                M17 3H7
                c-1.1 0-1.99.9-1.99 2
                L5 21l7-3 7 3V5
                c0-1.1-.9-2-2-2z
              "/>

            </svg>

          </div>

          <span class="save-text">
            Save
          </span>

        </button>


        <a
          href="${item.url}"
          target="_blank"
          rel="noopener noreferrer"
          class="action-btn"
        >

          <div class="action-icon-wrapper">

            <svg viewBox="0 0 24 24">

              <path d="
                M14 9v-4l7 7-7 7v-4.1
                c-5 0-8.5 1.6-11 5.1
                1-5 4-10 11-11z
              "/>

            </svg>

          </div>

          <span>
            Open
          </span>

        </a>

      `;


      if(item&&item.product_title&&item.product_image&&item.product_link){
        const productButton=document.createElement("button");
        productButton.type="button";productButton.className="action-btn product-shop-btn";productButton.setAttribute("aria-label","View attached product");productButton.title="View product";
        productButton.innerHTML='<div class="action-icon-wrapper"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6 7h12l1 14H5L6 7Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg></div><span>Product</span>';
        productButton.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();if(window.Sho1re1OpenProductPopup)window.Sho1re1OpenProductPopup({title:item.product_title,image:item.product_image,link:item.product_link,products:item.products||item.products_json});});
        actions.appendChild(productButton);
      }
      slide.appendChild(
        actions
      );


      /* =======================================================
         BOTTOM INFORMATION
      ======================================================= */

      const information =
        document.createElement(
          "div"
        );


      information.className =
        "bottom-info";


      information.innerHTML = `

        <div class="creator-profile">

          <div class="creator-avatar"></div>


          <span class="creator-handle">

            ${item.creator || ""}

          </span>


          <button
            class="subscribe-btn"
            type="button"
          >

            Subscribe

          </button>

        </div>


        <p class="short-caption">

          ${item.title || ""}

        </p>

      `;


      const avatar =
        information.querySelector(
          ".creator-avatar"
        );


      if (avatar) {

        const avatarURL =

          item.creatorAvatar

          ||

          "https://picsum.photos/40/40";


        avatar.style.backgroundImage =

          `url("${avatarURL}")`;

      }


      slide.appendChild(
        information
      );


      /* =======================================================
         SAVE BUTTON
      ======================================================= */

      const saveBtn =
        slide.querySelector(
          ".save-btn"
        );


      const saveText =
        slide.querySelector(
          ".save-text"
        );


      /*
        Check whether this Short
        was previously saved.
      */

      isShortSaved(item.id)

        .then(

          saved => {

            if (

              saved

              &&

              slide.isConnected

            ) {

              saveBtn.classList.add(
                "saved"
              );


              saveText.textContent =
                "Saved";

            }

          }

        )

        .catch(
          () => {}
        );


      /* =======================================================
         LONG PRESS
      ======================================================= */

      let pressTimer =
        null;


      let isLongPressAction =
        false;


      const startPress =
        () => {

          isLongPressAction =
            false;


          if (pressTimer) {

            clearTimeout(
              pressTimer
            );

          }


          pressTimer =
            setTimeout(

              () => {

                isLongPressAction =
                  true;


                window.location.href =
                  "media-playlists.html";

              },

              400

            );

        };


      const cancelPress =
        () => {

          if (pressTimer) {

            clearTimeout(
              pressTimer
            );


            pressTimer =
              null;

          }

        };


      saveBtn.addEventListener(

        "mousedown",

        startPress

      );


      saveBtn.addEventListener(

        "touchstart",

        startPress,

        {
          passive: true
        }

      );


      saveBtn.addEventListener(

        "mousemove",

        cancelPress

      );


      saveBtn.addEventListener(

        "touchmove",

        cancelPress,

        {
          passive: true
        }

      );


      saveBtn.addEventListener(

        "mouseup",

        cancelPress

      );


      saveBtn.addEventListener(

        "mouseleave",

        cancelPress

      );


      saveBtn.addEventListener(

        "touchend",

        cancelPress

      );


      /* =======================================================
         NORMAL SAVE CLICK
      ======================================================= */

      saveBtn.addEventListener(

        "click",

        async event => {

          event.preventDefault();

          event.stopPropagation();


          if (isLongPressAction) {

            isLongPressAction =
              false;

            return;

          }


          const currentlySaved =

            saveBtn.classList.contains(
              "saved"
            );


          try {

            if (currentlySaved) {

              await removeShortFromDB(
                item.id
              );


              saveBtn.classList.remove(
                "saved"
              );


              saveText.textContent =
                "Save";

            }

            else {

              await saveShortToDB(
                item
              );


              saveBtn.classList.add(
                "saved"
              );


              saveText.textContent =
                "Saved";

            }

          }

          catch (error) {

            console.error(
              error
            );

          }


          isLongPressAction =
            false;

        }

      );


      return {

        slide,

        iframe: playerHost

      };

    }


    /* =========================================================
       ACTIVATE SHORT

       1. Hard kill old Short
       2. Update virtual spacers
       3. Create ONE new Short
       4. Insert into DOM

       Result:
       ONE SHORT + ONE IFRAME
    ========================================================= */

    function activateShort(
      targetIndex,
      options = {}
    ) {

      if (

        !viewport

        ||

        !feed.length

      ) {
        return;
      }


      targetIndex =
        Math.max(

          0,

          Math.min(

            feed.length - 1,

            targetIndex

          )

        );


      if (isRendering) {
        return;
      }


      /*
        Already active.
      */

      if (

        activeSlide

        &&

        activeSlide.isConnected

        &&

        currentIndex === targetIndex

        &&

        !options.force

      ) {

        return;

      }


      isRendering =
        true;


      /* Hard kill previous Short */

      destroyActiveShort();


      currentIndex =
        targetIndex;


      /* Resize empty virtual areas */

      updateVirtualSpacers();


      const item =
        feed[currentIndex];


      if (!item) {

        isRendering =
          false;

        return;

      }


      /*
        Create exactly ONE Short.
      */

      const created =
        createActiveShort(
          item
        );


      activeSlide =
        created.slide;
      activeSlide.style.zIndex = "2";


      activeIframe =
        created.iframe;

      activePlayer = null;
      activePlayerReady = false;
      pendingPlaybackDesired = null;
      activePlaybackIsPlaying = false;

      const enteringSlide = activeSlide;
      if (options.swipeDirection) {
        enteringSlide.style.transition = "none";
        enteringSlide.style.transform =
          "translate3d(0," +
          (options.swipeDirection * getViewportHeight()) +
          "px,0)";
        enteringSlide.style.opacity = "0.9";
      }


      /*
        Insert active Short
        between top and bottom spacers.
      */

      viewport.insertBefore(

        activeSlide,

        bottomSpacer

      );

      connectYouTubePlayer(activeIframe, item);
      updatePlaybackHint();

      if (options.swipeDirection) {
        requestAnimationFrame(() => {
          if (!enteringSlide.isConnected) return;
          enteringSlide.style.transition =
            "transform 270ms cubic-bezier(.22,.8,.24,1), opacity 240ms ease";
          enteringSlide.style.transform = "translate3d(0,0,0)";
          enteringSlide.style.opacity = "1";
          window.setTimeout(() => {
            if (enteringSlide.isConnected) {
              enteringSlide.style.transition = "";
              enteringSlide.style.transform = "";
              enteringSlide.style.opacity = "";
            }
          }, 290);
        });
        window.setTimeout(() => hideGesturePreview(false), 320);
      } else {
        hideGesturePreview(false);
      }


      saveCurrentState();


      /* =======================================================
         VIEW LOGGING
      ======================================================= */

      if (

        lastViewId !== item.id

      ) {

        lastViewId =
          item.id;


        if (

          typeof logInteraction ===
          "function"

        ) {

          queueMicrotask(

            () => {

              logInteraction(

                item.id,

                "view"

              );

            }

          );

        }

      }


      /* =======================================================
         SCROLL POSITION
      ======================================================= */

      if (!options.keepScroll) {

        const height =
          getViewportHeight();


        isProgrammaticScroll =
          true;


        viewport.scrollTop =

          currentIndex * height;


        requestAnimationFrame(

          () => {

            isProgrammaticScroll =
              false;

          }

        );

      }


      requestAnimationFrame(

        () => {

          isRendering =
            false;

        }

      );

    }


    /* =========================================================
       GET INDEX FROM SCROLL
    ========================================================= */

    function getIndexFromScroll() {

      const height =
        getViewportHeight();


      const index =

        viewport.scrollTop / height;


      return Math.max(

        0,

        Math.min(

          feed.length - 1,

          Math.round(index)

        )

      );

    }


    /* =========================================================
       SETTLE SCROLL

       Determines which virtual Short
       the user has reached.
    ========================================================= */

    function settleScroll() {

      if (

        isProgrammaticScroll

        ||

        !feed.length

      ) {

        return;

      }


      const targetIndex =
        getIndexFromScroll();


      if (

        targetIndex !== currentIndex

      ) {

        activateShort(
          targetIndex
        );

      }

      else {

        const height =
          getViewportHeight();


        isProgrammaticScroll =
          true;


        viewport.scrollTo({

          top:
            currentIndex * height,

          behavior:
            "smooth"

        });


        setTimeout(

          () => {

            isProgrammaticScroll =
              false;

          },

          250

        );

      }

    }


    /* =========================================================
       SCROLL EVENT
    ========================================================= */

    function onScroll() {

      if (isProgrammaticScroll) {
        return;
      }


      clearTimeout(
        scrollTimer
      );


      scrollTimer =
        setTimeout(

          settleScroll,

          CONFIG.scrollSettleDelay

        );

    }


    /* =========================================================
       TOUCH NAVIGATION
    ========================================================= */

    function onTouchStart(event) {
      if (!event.touches.length || Date.now() < swipeLockedUntil) return;

      const target = event.target;
      if (target?.closest?.("button, a")) {
        activeTouchId = null;
        return;
      }

      if (!target?.closest?.(".short-gesture-layer")) {
        activeTouchId = null;
        return;
      }

      const touch = event.touches[0];
      touchStartY = touch.clientY;
      touchStartX = touch.clientX;
      touchStartTime = performance.now();
      activeTouchId = touch.identifier;
      swipeGestureActive = true;
      gesturePreviewDirection = 0;
      hideGesturePreview(false);

      if (activeSlide) {
        activeSlide.style.transition = "none";
        activeSlide.style.transform = "translate3d(0,0,0)";
      }
    }


    function onTouchMove(event) {
      if (!swipeGestureActive || activeTouchId === null) return;
      const touch = Array.from(event.touches).find(
        item => item.identifier === activeTouchId
      );
      if (!touch) return;

      const deltaY = touchStartY - touch.clientY;
      const deltaX = touchStartX - touch.clientX;

      if (Math.abs(deltaY) < 6 || Math.abs(deltaX) > Math.abs(deltaY) * 1.05) return;

      const direction = deltaY > 0 ? 1 : -1;
      const canMove = direction > 0
        ? currentIndex < feed.length - 1
        : currentIndex > 0;

      if (canMove) {
        const nextItem = feed[currentIndex + direction];
        if (gesturePreviewDirection !== direction || !gesturePreview) {
          prepareGesturePreview(nextItem, direction);
        }
        setGesturePreviewPosition(direction, deltaY);
      } else {
        hideGesturePreview(false);
      }

      const resistance = canMove ? 1 : 0.28;
      const offset = Math.max(
        -getViewportHeight(),
        Math.min(getViewportHeight(), deltaY * resistance)
      );

      if (activeSlide) {
        activeSlide.style.transform = "translate3d(0," + (-offset) + "px,0)";
      }
      if (event.cancelable) event.preventDefault();
    }


    function settleSwipePreview(commit, direction) {
      if (!activeSlide) return;
      activeSlide.style.transition =
        "transform 210ms cubic-bezier(.22,.8,.24,1), opacity 180ms ease";
      activeSlide.style.transform = commit
        ? "translate3d(0," + (direction * -getViewportHeight()) + "px,0)"
        : "translate3d(0,0,0)";
      activeSlide.style.opacity = commit ? "0.94" : "1";

      if (gesturePreview) {
        gesturePreview.style.transition =
          "transform 210ms cubic-bezier(.22,.8,.24,1), opacity 180ms ease";
        gesturePreview.style.transform = commit
          ? "translate3d(0,0,0)"
          : "translate3d(0," + (gesturePreviewDirection * getViewportHeight()) + "px,0)";
        gesturePreview.style.opacity = commit ? "1" : "0";
      }

      if (!commit) {
        window.setTimeout(() => {
          if (activeSlide) {
            activeSlide.style.transition = "";
            activeSlide.style.transform = "";
            activeSlide.style.opacity = "";
          }
        }, 230);
      }
    }


    function onTouchEnd(event) {
      if (activeTouchId === null || !event.changedTouches.length) {
        activeTouchId = null;
        swipeGestureActive = false;
        return;
      }

      const touch = Array.from(event.changedTouches).find(
        item => item.identifier === activeTouchId
      );
      activeTouchId = null;
      swipeGestureActive = false;
      if (!touch) {
        settleSwipePreview(false, 0);
        return;
      }

      lastTouchEndAt = Date.now();

      const deltaY = touchStartY - touch.clientY;
      const deltaX = touchStartX - touch.clientX;
      const elapsed = Math.max(1, performance.now() - touchStartTime);
      const distance = Math.abs(deltaY);
      const velocity = distance / elapsed;
      const height = getViewportHeight();

      if (distance < 12 && Math.abs(deltaX) < 14) {
        toggleActivePlayback();
        hideGesturePreview(false);
        return;
      }

      const threshold = Math.max(64, height * 0.11);
      const verticalIntent = Math.abs(deltaY) > Math.abs(deltaX) * 1.08;
      const flick = velocity >= 0.45 && distance >= 34;
      const commit = verticalIntent && (distance >= threshold || flick);

      if (!commit) {
        settleSwipePreview(false, 0);
        return;
      }

      const direction = deltaY > 0 ? 1 : -1;
      const canMove = direction > 0
        ? currentIndex < feed.length - 1
        : currentIndex > 0;

      if (!canMove) {
        settleSwipePreview(false, 0);
        return;
      }

      swipeLockedUntil = Date.now() + 240;
      settleSwipePreview(true, direction);
      const nextIndex = currentIndex + direction;
      window.setTimeout(() => {
        activateShort(nextIndex, { swipeDirection: direction });
      }, 185);
    }

    function onTouchCancel() {
      activeTouchId = null;
      swipeGestureActive = false;
      settleSwipePreview(false, 0);
    }


    /* =========================================================
       NEXT SHORT
    ========================================================= */

    function goNext() {

      if (

        currentIndex >=
        feed.length - 1

      ) {
        return;
      }


      activateShort(
        currentIndex + 1
      );

    }


    /* =========================================================
       PREVIOUS SHORT
    ========================================================= */

    function goPrevious() {

      if (currentIndex <= 0) {
        return;
      }


      activateShort(
        currentIndex - 1
      );

    }


    /* =========================================================
       MOUSE WHEEL NAVIGATION
    ========================================================= */

    let wheelLocked =
      false;


    function onWheel(event) {

      if (wheelLocked) {
        return;
      }


      if (

        Math.abs(event.deltaY)

        <

        20

      ) {
        return;
      }


      wheelLocked =
        true;


      if (event.deltaY > 0) {

        goNext();

      }

      else {

        goPrevious();

      }


      setTimeout(

        () => {

          wheelLocked =
            false;

        },

        350

      );

    }


    /* =========================================================
       KEYBOARD NAVIGATION
    ========================================================= */

    function onKeyDown(event) {

      if (

        event.key === "ArrowDown"

        ||

        event.key === "PageDown"

      ) {

        event.preventDefault();

        goNext();

      }


      if (

        event.key === "ArrowUp"

        ||

        event.key === "PageUp"

      ) {

        event.preventDefault();

        goPrevious();

      }

    }


    /* =========================================================
       BACKGROUND HARD KILL

       When the browser/tab is hidden:

       - iframe is destroyed
       - Short is removed

       This stops the embedded
       YouTube player from remaining
       active in the background.

       When the user returns:

       - only the current Short
         is recreated.
    ========================================================= */

    function suspendShort() {

      if (!activeSlide) {
        return;
      }


      suspendedIndex =
        currentIndex;


      destroyActiveShort();

    }


    /* =========================================================
       RESUME SHORT
    ========================================================= */

    function resumeShort() {

      if (
        suspendedIndex === null
      ) {
        return;
      }


      const restoreIndex =
        suspendedIndex;


      suspendedIndex =
        null;


      activateShort(

        restoreIndex,

        {
          force: true
        }

      );

    }


    /* =========================================================
       PAGE VISIBILITY
    ========================================================= */

    function onVisibilityChange() {

      if (document.hidden) {

        suspendShort();

      }

      else {

        resumeShort();

      }

    }


    /* =========================================================
       RESIZE OPTIMIZATION
    ========================================================= */

    function onResize() {

      clearTimeout(
        resizeTimer
      );


      resizeTimer =
        setTimeout(

          () => {

            if (!viewport) {
              return;
            }


            updateVirtualSpacers();


            /*
              Keep the current
              virtual Short aligned
              with the viewport.
            */

            isProgrammaticScroll =
              true;


            viewport.scrollTop =

              currentIndex *

              getViewportHeight();


            requestAnimationFrame(

              () => {

                isProgrammaticScroll =
                  false;

              }

            );

          },

          100

        );

    }


    /* =========================================================
       ORIENTATION CHANGE
    ========================================================= */

    function onOrientationChange() {

      setTimeout(

        onResize,

        150

      );

    }


    /* =========================================================
       INITIALIZE VIRTUAL FEED

       The initial DOM contains:

       1. Top spacer
       2. Active Short
       3. Bottom spacer

       Only ONE actual Short
       exists in the DOM.
    ========================================================= */

    function initializeVirtualFeed() {

      if (!viewport) {
        return;
      }


      /*
        Remove everything currently
        inside the Shorts viewport.

        This removes the old system
        where every Short was
        inserted into the DOM.
      */

      viewport.replaceChildren();


      topSpacer =
        createSpacer();


      bottomSpacer =
        createSpacer();


      viewport.appendChild(
        topSpacer
      );


      viewport.appendChild(
        bottomSpacer
      );

    }


    /* =========================================================
       CLEANUP
    ========================================================= */

    function cleanup() {

      clearTimeout(
        scrollTimer
      );


      clearTimeout(
        resizeTimer
      );


      /*
        Save position before
        the page is destroyed.
      */

      saveCurrentState();


      /*
        Hard kill YouTube iframe.
      */

      destroyActiveShort();


      /*
        Remove references.
      */

      activeSlide =
        null;


      activeIframe =
        null;

    }


    /* =========================================================
       START APPLICATION
    ========================================================= */

    async function startShorts() {
      await window.Sho1re1MediaReady;

      viewport =
        document.getElementById(
          CONFIG.viewportId
        );


      if (!viewport) {

        console.warn(

          "Shorts viewport not found."

        );

        return;

      }


      /* =======================================================
         GET SHORTS FROM data.js

         data.js remains untouched.

         The entire mediaData array
         can remain exactly as it is.
      ======================================================= */

      feed =
        getFrozenSessionFeed();


      if (!feed.length) {

        console.warn(

          "No Shorts found in mediaData."

        );

        return;

      }


      /* =======================================================
         CREATE VIRTUAL STRUCTURE
      ======================================================= */

      initializeVirtualFeed();


      /*
        Determine which Short
        should be shown first.

        URL shared Short has
        highest priority.
      */

      currentIndex =
        getInitialIndex();


      /*
        Set virtual spacer sizes.
      */

      updateVirtualSpacers();


      /*
        Create exactly ONE Short.
      */

      requestAnimationFrame(

        () => {

          activateShort(

            currentIndex,

            {
              force: true
            }

          );

        }

      );


      /* =======================================================
         SCROLL LISTENER
      ======================================================= */

      viewport.addEventListener(

        "scroll",

        onScroll,

        {
          passive: true
        }

      );


      /* =======================================================
         TOUCH LISTENERS
      ======================================================= */

      viewport.addEventListener(

        "touchstart",

        onTouchStart,

        {
          passive: true
        }

      );


      viewport.addEventListener(
        "touchmove",
        onTouchMove,
        { passive: false }
      );

      viewport.addEventListener(
        "touchend",
        onTouchEnd,
        { passive: true }
      );

      viewport.addEventListener(
        "touchcancel",
        onTouchCancel,
        { passive: true }
      );


      /* =======================================================
         WHEEL LISTENER
      ======================================================= */

      viewport.addEventListener(

        "wheel",

        onWheel,

        {
          passive: true
        }

      );


      /* =======================================================
         KEYBOARD LISTENER
      ======================================================= */

      document.addEventListener(

        "keydown",

        onKeyDown

      );


      /* =======================================================
         BACKGROUND LISTENER
      ======================================================= */

      document.addEventListener(

        "visibilitychange",

        onVisibilityChange

      );


      /* =======================================================
         RESIZE LISTENER
      ======================================================= */

      window.addEventListener(

        "resize",

        onResize,

        {
          passive: true
        }

      );


      window.addEventListener(

        "orientationchange",

        onOrientationChange,

        {
          passive: true
        }

      );


      /* =======================================================
         PAGE EXIT

         pagehide is preferred because
         it also works better with
         mobile browser navigation.
      ======================================================= */

      window.addEventListener(

        "pagehide",

        cleanup,

        {
          passive: true
        }

      );

    }


    /* =========================================================
       DOM READY
    ========================================================= */

    if (

      document.readyState ===
      "loading"

    ) {

      document.addEventListener(

        "DOMContentLoaded",

        startShorts,

        {
          once: true
        }

      );

    }

    else {

      startShorts();

    }


    /* =========================================================
       PERFORMANCE DEBUG API

       Optional console commands:


       ShortPerformance.next()

       ShortPerformance.previous()

       ShortPerformance.goToId("s5")

       ShortPerformance.getState()


       IMPORTANT:

       domShorts should normally be:

       1

       domIframes should normally be:

       1


       This confirms that:

       - Only one Short exists.
       - Only one YouTube iframe exists.
       - Other Shorts are NOT
         hidden in the DOM.
    ========================================================= */

    window.ShortPerformance = {


      /* =====================================================
         NEXT
      ===================================================== */

      next() {

        goNext();

      },


      /* =====================================================
         PREVIOUS
      ===================================================== */

      previous() {

        goPrevious();

      },


      /* =====================================================
         GO TO SPECIFIC ID
      ===================================================== */

      goToId(id) {

        const index =
          feed.findIndex(

            item =>

              item.id === id

          );


        if (index >= 0) {

          activateShort(
            index
          );

        }

      },


      /* =====================================================
         CURRENT STATE
      ===================================================== */

      getState() {

        return {

          activeId:

            feed[currentIndex]?.id

            ||

            null,


          currentIndex:


            currentIndex,


          totalShorts:


            feed.length,


          /*
            Actual Short elements
            currently inside DOM.
          */

          domShorts:

            viewport

              ?.querySelectorAll(
                ".short-slide"
              )

              .length

            ||

            0,


          /*
            Actual YouTube players
            currently inside DOM.
          */

          domIframes:

            viewport

              ?.querySelectorAll(
                "iframe"
              )

              .length

            ||

            0,


          /*
            Whether browser page
            is currently hidden.
          */

          pageHidden:

            document.hidden

        };

      },


      /* =====================================================
         FORCE DESTROY
      ===================================================== */

      destroy() {

        cleanup();

      }

    };


    /* =========================================================
       FINAL OPTIMIZATION NOTES

       THIS SYSTEM ENSURES:

       ✓ Only ONE Short is rendered.

       ✓ Only ONE YouTube iframe exists.

       ✓ Previous iframe is hard killed.

       ✓ Previous iframe src becomes
         about:blank before removal.

       ✓ Previous Short is removed.

       ✓ Other Shorts are never inserted
         into the DOM.

       ✓ Virtual spacers simulate the
         full scrollable feed.

       ✓ Scrolling changes the active
         Short dynamically.

       ✓ Background tabs hard kill
         the active iframe.

       ✓ Returning recreates only
         the current Short.

       ✓ data.js remains unchanged.

       ✓ Shared links can start from
         a specific Short.

       ✓ Saved Shorts logic remains
         compatible with IndexedDB.

       ✓ Session position is preserved.

       ========================================================= */


  