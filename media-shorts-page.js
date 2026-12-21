

  (() => {

    "use strict";


    /* =========================================================
       CONFIGURATION
    ========================================================= */

    const CONFIG = {

      viewportId:
        "shortsViewport",

      orderStorageKey:
        "frozen_shorts_order",

      activeStorageKey:
        "frozen_active_short_id",

      indexStorageKey:
        "frozen_active_short_index",

      scrollStorageKey:
        "frozen_scroll_top",

      deepLinkParameter:
        "short",

      scrollSettleDelay:
        120,

      minimumSwipeDistance:
        40

    };


    /* =========================================================
       STATE
    ========================================================= */

    let viewport = null;


    /*

      FEED EXISTS ONLY AS JAVASCRIPT METADATA.

      This does NOT create:

      - DOM elements
      - iframes
      - images
      - videos

    */

    let feed = [];


    let currentIndex = 0;


    /*

      ONLY THESE TWO MEDIA REFERENCES
      ARE ALLOWED AT ONE TIME.

    */

    let activeSlide = null;

    let activeIframe = null;


    let topSpacer = null;

    let bottomSpacer = null;


    let scrollTimer = null;

    let resizeTimer = null;


    let isRendering = false;

    let isProgrammaticScroll = false;


    let touchStartY = 0;


    let lastViewId = null;


    let databasePromise = null;


    /* =========================================================
       INDEXEDDB

       DATABASE CONNECTION IS REUSED.

       It is NOT reopened repeatedly.
    ========================================================= */

    function getDB() {


      if (databasePromise) {

        return databasePromise;

      }


      databasePromise =
        new Promise(
          (resolve, reject) => {


            let request;


            try {

              request =
                indexedDB.open(
                  "AnalyticsDB",
                  4
                );

            }

            catch (error) {

              reject(error);

              return;

            }


            request.onupgradeneeded =
              event => {


                const db =
                  event.target.result;


                if (
                  !db.objectStoreNames.contains(
                    "interactions"
                  )
                ) {

                  db.createObjectStore(
                    "interactions",
                    {
                      keyPath: "id",
                      autoIncrement: true
                    }
                  );

                }


                if (
                  !db.objectStoreNames.contains(
                    "bookmarks"
                  )
                ) {

                  db.createObjectStore(
                    "bookmarks",
                    {
                      keyPath: "mediaId"
                    }
                  );

                }


              };


            request.onsuccess =
              event => {


                const db =
                  event.target.result;


                db.onversionchange =
                  () => {

                    db.close();

                    databasePromise = null;

                  };


                resolve(db);

              };


            request.onerror =
              () => {

                databasePromise = null;

                reject(request.error);

              };


          }
        );


      return databasePromise;


    }


    /* =========================================================
       LOG INTERACTION
    ========================================================= */

    async function logInteraction(
      mediaId,
      type
    ) {


      try {


        const db =
          await getDB();


        const transaction =
          db.transaction(
            "interactions",
            "readwrite"
          );


        const store =
          transaction.objectStore(
            "interactions"
          );


        store.add({

          mediaId,

          type,

          timestamp:
            new Date().toISOString()

        });


      }

      catch (error) {

        /*
          Analytics must NEVER break
          the Shorts experience.
        */

      }


    }


    /* =========================================================
       BOOKMARK STATE
    ========================================================= */

    async function isShortSaved(
      id
    ) {


      try {


        const db =
          await getDB();


        return new Promise(
          resolve => {


            const transaction =
              db.transaction(
                "bookmarks",
                "readonly"
              );


            const store =
              transaction.objectStore(
                "bookmarks"
              );


            const request =
              store.get(id);


            request.onsuccess =
              () => {

                resolve(
                  Boolean(
                    request.result
                  )
                );

              };


            request.onerror =
              () => {

                resolve(false);

              };


          }
        );


      }

      catch (error) {

        return false;

      }


    }


    /* =========================================================
       UPDATE SAVE BUTTON

       Only searches inside the ACTIVE Short.
    ========================================================= */

    function updateShortBookmarkUI(
      id,
      isSaved
    ) {


      if (!activeSlide) {

        return;

      }


      if (
        activeSlide.dataset.id !== id
      ) {

        return;

      }


      const button =
        activeSlide.querySelector(
          ".save-btn"
        );


      if (!button) {

        return;

      }


      button.classList.toggle(
        "saved",
        isSaved
      );


      const text =
        button.querySelector(
          ".save-text"
        );


      if (text) {

        text.textContent =
          isSaved
            ? "Saved"
            : "Save";

      }


    }


    /* =========================================================
       TOGGLE SAVE
    ========================================================= */

    async function toggleSaveShort(
      id
    ) {


      try {


        const db =
          await getDB();


        await new Promise(
          (resolve, reject) => {


            const transaction =
              db.transaction(
                "bookmarks",
                "readwrite"
              );


            const store =
              transaction.objectStore(
                "bookmarks"
              );


            const request =
              store.get(id);


            request.onsuccess =
              () => {


                if (
                  request.result
                ) {

                  store.delete(id);

                }

                else {

                  store.put({

                    mediaId: id,

                    savedAt:
                      new Date()
                        .toISOString()

                  });

                }


              };


            transaction.oncomplete =
              resolve;


            transaction.onerror =
              () => {

                reject(
                  transaction.error
                );

              };


          }
        );


        const saved =
          await isShortSaved(id);


        updateShortBookmarkUI(
          id,
          saved
        );


      }

      catch (error) {

        console.warn(
          "Bookmark operation failed"
        );

      }


    }


    /* =========================================================
       SHUFFLE

       FISHER-YATES
    ========================================================= */

    function shuffleArray(
      array
    ) {


      const result =
        array.slice();


      for (
        let i =
          result.length - 1;

        i > 0;

        i--
      ) {


        const j =
          Math.floor(
            Math.random() *
            (i + 1)
          );


        [
          result[i],
          result[j]
        ] =
        [
          result[j],
          result[i]
        ];


      }


      return result;


    }


    /* =========================================================
       GET SHORT METADATA

       IMPORTANT:

       This ONLY reads JavaScript objects.

       No DOM is created.
       No YouTube is contacted.
    ========================================================= */

    function getShortsData() {


      if (
        !Array.isArray(
          window.mediaData
        )
      ) {

        return [];

      }


      return window.mediaData.filter(
        item => {

          return (
            item &&
            item.type === "shorts"
          );

        }
      );


    }


    /* =========================================================
       FROZEN SESSION FEED
    ========================================================= */

    function getFrozenSessionFeed() {

      const shorts =
        getShortsData();


      if (!shorts.length) {

        return [];

      }


      const savedOrder =
        sessionStorage.getItem(
          CONFIG.orderStorageKey
        );


      if (savedOrder) {

        try {

          const ids =
            JSON.parse(
              savedOrder
            );


          if (Array.isArray(ids)) {

            const byId =
              new Map();


            shorts.forEach(
              item => {

                byId.set(
                  item.id,
                  item
                );

              }
            );


            const reconstructed =
              ids
                .map(
                  id =>
                    byId.get(id)
                )
                .filter(Boolean);


            if (
              reconstructed.length ===
              shorts.length
            ) {

              return reconstructed;

            }

          }

        }

        catch (error) {

          /*
            Broken session data.

            A new feed will be created.
          */

        }

      }


      const shuffled =
        shuffleArray(shorts);


      try {

        sessionStorage.setItem(

          CONFIG.orderStorageKey,

          JSON.stringify(
            shuffled.map(
              item => item.id
            )
          )

        );

      }

      catch (error) {}


      return shuffled;

    }


    /* =========================================================
       URL DEEP LINK

       shorts.html?short=s11
    ========================================================= */

    function getRequestedShortId() {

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
        1. Shared URL has priority.
      */

      const requestedId =
        getRequestedShortId();


      if (requestedId) {

        const requestedIndex =
          feed.findIndex(
            item =>
              item.id ===
              requestedId
          );


        if (requestedIndex >= 0) {

          return requestedIndex;

        }

      }


      /*
        2. Restore active Short.
      */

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


        if (savedIndex >= 0) {

          return savedIndex;

        }

      }


      /*
        3. Restore index.
      */

      const storedIndex =
        Number(
          sessionStorage.getItem(
            CONFIG.indexStorageKey
          )
        );


      if (

        Number.isFinite(
          storedIndex
        )

        &&

        storedIndex >= 0

        &&

        storedIndex <
          feed.length

      ) {

        return storedIndex;

      }


      /*
        4. Default.
      */

      return 0;

    }


    /* =========================================================
       ESCAPE HTML
    ========================================================= */

    function escapeHTML(value) {

      return String(
        value ?? ""
      )

      .replace(
        /&/g,
        "&amp;"
      )

      .replace(
        /</g,
        "&lt;"
      )

      .replace(
        />/g,
        "&gt;"
      )

      .replace(
        /"/g,
        "&quot;"
      )

      .replace(
        /'/g,
        "&#039;"
      );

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


        /*
          youtube.com/shorts/ID
        */

        if (
          parsed.pathname.includes(
            "/shorts/"
          )
        ) {

          return parsed.pathname

            .split("/shorts/")[1]

            .split("/")[0];

        }


        /*
          youtube.com/embed/ID
        */

        if (
          parsed.pathname.includes(
            "/embed/"
          )
        ) {

          return parsed.pathname

            .split("/embed/")[1]

            .split("/")[0];

        }


        /*
          youtube.com/watch?v=ID
        */

        const videoParameter =
          parsed.searchParams.get(
            "v"
          );


        if (videoParameter) {

          return videoParameter;

        }


        /*
          youtu.be/ID
        */

        const pieces =
          parsed.pathname
            .split("/")
            .filter(Boolean);


        return (

          pieces[
            pieces.length - 1
          ]

          ||

          ""

        );

      }

      catch (error) {

        const clean =
          String(url)
            .split("?")[0]
            .split("#")[0];


        const pieces =
          clean
            .split("/")
            .filter(Boolean);


        return (

          pieces[
            pieces.length - 1
          ]

          ||

          ""

        );

      }

    }


    /* =========================================================
       CREATE YOUTUBE EMBED URL
    ========================================================= */

    function getEmbedURL(item) {

      const videoId =
        extractYouTubeId(
          item.url
        );


      if (!videoId) {

        return "";

      }


      const parameters =
        new URLSearchParams({

          autoplay: "0",

          mute: "0",

          loop: "1",

          playlist:
            videoId,

          controls: "0",

          modestbranding: "0",

          rel: "0",

          playsinline: "1"

        });


      return (

        "https://www.youtube.com/embed/"

        +

        encodeURIComponent(
          videoId
        )

        +

        "?"

        +

        parameters.toString()

      );

    }


    /* =========================================================
       CREATE VIRTUAL SPACER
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
       GET VIEWPORT HEIGHT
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
       UPDATE VIRTUAL SPACERS
    ========================================================= */

    function updateVirtualSpacers() {

      if (

        !topSpacer

        ||

        !bottomSpacer

      ) {

        return;

      }


      const height =
        getViewportHeight();


      topSpacer.style.height =

        (
          currentIndex *
          height
        )

        +

        "px";


      bottomSpacer.style.height =

        (

          Math.max(

            0,

            feed.length

            -

            currentIndex

            -

            1

          )

          *

          height

        )

        +

        "px";

    }


    /* =========================================================
       HARD KILL ACTIVE SHORT

       The old Short is completely removed.

       It is NOT hidden.

       It does NOT remain in the DOM.
    ========================================================= */

    function destroyActiveShort() {

      const oldSlide =
        activeSlide;


      const oldIframe =
        activeIframe;


      /*
        Release references.
      */

      activeSlide = null;

      activeIframe = null;


      /*
        Destroy iframe.
      */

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


      /*
        Destroy complete Short.
      */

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
        Defensive cleanup.

        There should never be
        more than one Short.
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


            slide.remove();

          }
        );

      }

    }


    /* =========================================================
       SHARE URL
    ========================================================= */

    function buildShareURL(id) {

      const url =
        new URL(
          window.location.href
        );


      /*
        Remove old parameters.
      */

      url.search = "";


      /*
        Add Short ID.
      */

      url.searchParams.set(
        CONFIG.deepLinkParameter,
        id
      );


      url.hash = "";


      return url.toString();

    }


    /* =========================================================
       SHARE SHORT
    ========================================================= */

    async function shareShort(
      item,
      button
    ) {

      const composer = window.Sho1re1ShareMessage;
      const customMessage = composer ? await composer.ask() : "";
      if (customMessage === null) return;

      const baseUrl = buildShareURL(item.id);
      const url = composer ? composer.decorateUrl(baseUrl, customMessage) : baseUrl;


      /*
        Native mobile sharing.
      */

      if (navigator.share) {

        try {

          await navigator.share({

            title:
              item.title ||
              "Check out this Short",

            text:
              "Check out this Short",

            url

          });


          return;

        }

        catch (error) {

          /*
            User cancelled sharing.
          */

          if (
            error.name ===
            "AbortError"
          ) {

            return;

          }

        }

      }


      /*
        Clipboard fallback.
      */

      try {

        if (

          navigator.clipboard

          &&

          navigator.clipboard.writeText

        ) {

          await navigator.clipboard
            .writeText(url);


          const text =
            button?.querySelector(
              ".share-text"
            );


          if (text) {

            const original =
              text.textContent;


            text.textContent =
              "Copied!";


            setTimeout(
              () => {

                if (
                  button?.isConnected
                ) {

                  text.textContent =
                    original;

                }

              },
              1500
            );

          }


          return;

        }

      }

      catch (error) {}


      /*
        Final fallback.
      */

      window.prompt(
        "Copy this Short link:",
        url
      );

    }


    /* =========================================================
       CREATE ACTIVE SHORT

       EXACTLY ONE SHORT
       AND ONE IFRAME.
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
         CREATE IFRAME
      ======================================================= */

      const iframe =
        document.createElement(
          "iframe"
        );


      iframe.className =
        "short-embed-frame";


      iframe.title =
        item.title ||
        "Short video";


      iframe.allow =

        "accelerometer; "

        +

        "autoplay; "

        +

        "clipboard-write; "

        +

        "encrypted-media; "

        +

        "gyroscope; "

        +

        "picture-in-picture";


      iframe.allowFullscreen =
        true;


      iframe.referrerPolicy =
        "strict-origin-when-cross-origin";


      const embedURL =
        getEmbedURL(item);


      /*
        YouTube data begins loading
        ONLY here.
      */

      if (embedURL) {

        iframe.src =
          embedURL;

      }


      slide.appendChild(
        iframe
      );


      /* =======================================================
         ACTION BAR
      ======================================================= */

      const actions =
        document.createElement(
          "aside"
        );


      actions.className =
        "actions-bar";


      actions.innerHTML = `

        <button
          class="action-btn like-btn"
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

          <span>Like</span>

        </button>


        <button
          class="action-btn save-btn"
          type="button"
          data-id="${escapeHTML(item.id)}"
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


        <button
          class="action-btn share-btn"
          type="button"
        >

          <div class="action-icon-wrapper">

            <svg viewBox="0 0 24 24">

              <path d="
                M18 16.08
                c-.76 0-1.44.3-1.96.77
                L8.91 12.7
                c.05-.23.09-.46.09-.7
                s-.03-.47-.09-.7
                l7.05-4.11
                A2.99 2.99 0 0 0 18 7.91
                a3 3 0 1 0-2.96-3.5
                L8 8.52
                A3 3 0 1 0 8 15.48
                l7.05 4.11
                A3 3 0 1 0 18 16.08z
              "/>

            </svg>

          </div>

          <span class="share-text">
            Share
          </span>

        </button>


        <a
          href="${escapeHTML(item.url || "#")}"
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


      const creator =
        escapeHTML(
          item.creator || ""
        );


      const title =
        escapeHTML(
          item.title || ""
        );


      information.innerHTML = `

        <div class="creator-profile">

          <div class="creator-avatar"></div>


          <span class="creator-handle">

            ${creator}

          </span>


          <button
            class="subscribe-btn"
            type="button"
          >

            Subscribe

          </button>

        </div>


        <p class="short-caption">

          ${title}

        </p>

      `;


      /*
        Avatar exists only for
        the current Short.
      */

      const avatar =
        information.querySelector(
          ".creator-avatar"
        );


      if (

        avatar

        &&

        item.creatorAvatar

      ) {

        avatar.style.backgroundImage =

          `url("${item.creatorAvatar}")`;

      }


      slide.appendChild(
        information
      );


      /* =======================================================
         SAVE EVENT
      ======================================================= */

      const saveButton =
        slide.querySelector(
          ".save-btn"
        );


      if (saveButton) {

        saveButton.addEventListener(

          "click",

          event => {

            event.preventDefault();

            event.stopPropagation();


            toggleSaveShort(
              item.id
            );

          }

        );

      }


      /* =======================================================
         SHARE EVENT
      ======================================================= */

      const shareButton =
        slide.querySelector(
          ".share-btn"
        );


      if (shareButton) {

        shareButton.addEventListener(

          "click",

          event => {

            event.preventDefault();

            event.stopPropagation();


            shareShort(
              item,
              shareButton
            );

          }

        );

      }


      /* =======================================================
         LIKE EVENT
      ======================================================= */

      const likeButton =
        slide.querySelector(
          ".like-btn"
        );


      if (likeButton) {

        likeButton.addEventListener(

          "click",

          () => {

            logInteraction(
              item.id,
              "like"
            );

          }

        );

      }


      /*
        Check bookmark state only
        for active Short.
      */

      isShortSaved(
        item.id
      )

      .then(
        saved => {

          if (

            activeSlide === slide

            &&

            slide.isConnected

          ) {

            updateShortBookmarkUI(
              item.id,
              saved
            );

          }

        }
      );


      return {

        slide,

        iframe

      };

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


        sessionStorage.setItem(
          CONFIG.scrollStorageKey,
          String(viewport.scrollTop)
        );

      }

      catch (error) {}

    }


    /* =========================================================
       ACTIVATE SHORT

       IMPORTANT:

       1. Destroy old Short completely
       2. Update index
       3. Update virtual spacers
       4. Create ONE new Short

       Result:

       ONLY ONE .short-slide
       ONLY ONE iframe
    ========================================================= */

    function activateShort(
      targetIndex,
      options = {}
    ) {

      if (
        !viewport ||
        !feed.length
      ) {

        return;

      }


      targetIndex = Math.max(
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
        Do nothing if this Short
        is already active.
      */

      if (

        activeSlide &&

        currentIndex === targetIndex &&

        activeSlide.isConnected &&

        !options.force

      ) {

        return;

      }


      isRendering = true;


      /*
        HARD KILL OLD SHORT FIRST.
      */

      destroyActiveShort();


      currentIndex =
        targetIndex;


      updateVirtualSpacers();


      const item =
        feed[currentIndex];


      if (!item) {

        isRendering = false;

        return;

      }


      /*
        Create exactly ONE Short.
      */

      const created =
        createActiveShort(item);


      activeSlide =
        created.slide;


      activeIframe =
        created.iframe;


      /*
        DOM STRUCTURE:

        topSpacer

        activeSlide

        bottomSpacer
      */

      viewport.insertBefore(
        activeSlide,
        bottomSpacer
      );


      saveCurrentState();


      /*
        Log view.
      */

      if (
        lastViewId !== item.id
      ) {

        lastViewId =
          item.id;


        queueMicrotask(
          () => {

            logInteraction(
              item.id,
              "view"
            );

          }
        );

      }


      /*
        Move viewport to the
        correct virtual position.
      */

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

          isRendering = false;

        }
      );

    }


    /* =========================================================
       GET INDEX FROM VIRTUAL SCROLL
    ========================================================= */

    function getIndexFromScroll() {

      if (!viewport) {

        return currentIndex;

      }


      const height =
        getViewportHeight();


      const rawIndex =
        viewport.scrollTop / height;


      return Math.max(
        0,

        Math.min(
          feed.length - 1,

          Math.round(rawIndex)
        )
      );

    }


    /* =========================================================
       SETTLE SCROLL

       After scrolling stops:

       1. Find nearest Short index
       2. Destroy old Short
       3. Create requested Short
    ========================================================= */

    function settleScroll() {

      if (

        !viewport ||

        isProgrammaticScroll ||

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

        /*
          Snap exactly to current Short.
        */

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
          300
        );

      }


      saveCurrentState();

    }


    /* =========================================================
       SCROLL HANDLER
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

      if (!event.touches.length) {

        return;

      }


      touchStartY =
        event.touches[0].clientY;

    }


    function onTouchEnd(event) {

      if (
        !event.changedTouches.length
      ) {

        return;

      }


      const endY =
        event.changedTouches[0].clientY;


      const difference =
        touchStartY - endY;


      /*
        Ignore tiny movements.
      */

      if (

        Math.abs(difference) <

        CONFIG.minimumSwipeDistance

      ) {

        return;

      }


      /*
        Swipe UP.
      */

      if (difference > 0) {

        goNext();

      }

      /*
        Swipe DOWN.
      */

      else {

        goPrevious();

      }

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
       KEYBOARD NAVIGATION
    ========================================================= */

    function onKeyDown(event) {

      if (

        event.key === "ArrowDown" ||

        event.key === "PageDown"

      ) {

        event.preventDefault();

        goNext();

      }


      if (

        event.key === "ArrowUp" ||

        event.key === "PageUp"

      ) {

        event.preventDefault();

        goPrevious();

      }

    }


    /* =========================================================
       WHEEL NAVIGATION
    ========================================================= */

    let wheelLocked =
      false;


    function onWheel(event) {

      if (wheelLocked) {

        return;

      }


      if (
        Math.abs(event.deltaY) < 20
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
       RESIZE OPTIMIZATION
    ========================================================= */

    function onResize() {

      clearTimeout(
        resizeTimer
      );


      resizeTimer =
        setTimeout(
          () => {

            updateVirtualSpacers();


            if (viewport) {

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

            }

          },
          100
        );

    }


    /* =========================================================
       BACKGROUND OPTIMIZATION

       When the tab/app goes into
       the background:

       The current YouTube iframe
       is completely destroyed.

       When returning:

       ONLY the current Short
       is recreated.
    ========================================================= */

    let suspendedIndex =
      null;


    function suspendCurrentShort() {

      if (!activeSlide) {

        return;

      }


      suspendedIndex =
        currentIndex;


      destroyActiveShort();

    }


    function resumeCurrentShort() {

      if (
        suspendedIndex === null
      ) {

        return;

      }


      const indexToRestore =
        suspendedIndex;


      suspendedIndex =
        null;


      activateShort(
        indexToRestore,
        {
          force: true
        }
      );

    }


    function onVisibilityChange() {

      if (document.hidden) {

        suspendCurrentShort();

      }

      else {

        resumeCurrentShort();

      }

    }


    /* =========================================================
       PAGE CLEANUP
    ========================================================= */

    function cleanupPage() {

      clearTimeout(
        scrollTimer
      );


      clearTimeout(
        resizeTimer
      );


      saveCurrentState();


      /*
        Hard kill current Short
        and iframe.
      */

      destroyActiveShort();

    }


    /* =========================================================
       CREATE VIRTUAL FEED STRUCTURE

       Initially the DOM contains:

       topSpacer
       bottomSpacer

       ZERO Shorts.

       The active Short is then
       inserted between them.
    ========================================================= */

    function initializeVirtualFeed() {

      /*
        Remove anything already
        inside the viewport.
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
       MEDIA DATA CHANGE HANDLER

       Optional support for data.js
       changes.
    ========================================================= */

    function onMediaDataChanged() {

      const previousId =
        feed[currentIndex]?.id;


      feed =
        getFrozenSessionFeed();


      if (!feed.length) {

        destroyActiveShort();

        return;

      }


      let newIndex =
        feed.findIndex(
          item =>
            item.id === previousId
        );


      if (newIndex < 0) {

        newIndex = 0;

      }


      activateShort(
        newIndex,
        {
          force: true
        }
      );

    }


    /* =========================================================
       PUBLIC API

       Optional controls from other
       JavaScript files.
    ========================================================= */

    window.ShortPerformance = {


      next() {

        goNext();

      },


      previous() {

        goPrevious();

      },


      goToIndex(index) {

        activateShort(index);

      },


      goToId(id) {

        const foundIndex =
          feed.findIndex(
            item =>
              item.id === id
          );


        if (foundIndex >= 0) {

          activateShort(
            foundIndex
          );

        }

      },


      getState() {

        return {

          activeId:

            feed[currentIndex]?.id

            ||

            null,


          currentIndex,


          totalShorts:
            feed.length,


          /*
            DEBUG:

            Normal values:

            domShorts: 1
            domIframes: 1
          */

          domShorts:

            viewport
              ?.querySelectorAll(
                ".short-slide"
              )
              .length

            ||

            0,


          domIframes:

            viewport
              ?.querySelectorAll(
                "iframe"
              )
              .length

            ||

            0

        };

      },


      destroy() {

        cleanupPage();

      }

    };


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

        return;

      }


      /*
        Read Shorts metadata
        from data.js.

        This DOES NOT create
        all Shorts in the DOM.
      */

      feed =
        getFrozenSessionFeed();


      if (!feed.length) {

        console.warn(
          "No Shorts found in mediaData"
        );

        return;

      }


      /*
        Create only two lightweight
        virtual spacers.
      */

      initializeVirtualFeed();


      /*
        Determine starting Short.

        Priority:

        1. ?short=s11
        2. Saved session Short
        3. Saved session index
        4. First Short
      */

      currentIndex =
        getInitialIndex();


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
         EVENT LISTENERS
      ======================================================= */


      viewport.addEventListener(

        "scroll",

        onScroll,

        {
          passive: true
        }

      );


      viewport.addEventListener(

        "touchstart",

        onTouchStart,

        {
          passive: true
        }

      );


      viewport.addEventListener(

        "touchend",

        onTouchEnd,

        {
          passive: true
        }

      );


      viewport.addEventListener(

        "wheel",

        onWheel,

        {
          passive: true
        }

      );


      document.addEventListener(

        "keydown",

        onKeyDown

      );


      document.addEventListener(

        "visibilitychange",

        onVisibilityChange,

        {
          passive: true
        }

      );


      window.addEventListener(

        "resize",

        onResize,

        {
          passive: true
        }

      );


      window.addEventListener(

        "pagehide",

        cleanupPage,

        {
          passive: true
        }

      );


      /*
        Optional event from
        another script/data.js.
      */

      window.addEventListener(

        "MediaVisibilityChanged",

        onMediaDataChanged,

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


  })();

  