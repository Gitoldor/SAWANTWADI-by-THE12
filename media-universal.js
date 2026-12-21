/* ============================================================
   UNIVERSAL.JS

   SUPPORTS:
   ------------------------------------------------------------
   SHORTS:
     .short-slide
     .actions-bar
     index.html?short=s1

   NORMAL VIDEOS:
     .video-card
     .video-thumbnail-box
     index.html?video=v1

   FEATURES:
   ------------------------------------------------------------
   ✓ Share button on every Short
   ✓ Share button on every normal video card
   ✓ Dynamic/infinite-scroll cards supported
   ✓ No duplicate buttons
   ✓ Native mobile share
   ✓ Clipboard fallback
   ✓ Lightweight MutationObserver
   ✓ Existing Save button untouched
   ============================================================ */

(function () {

  "use strict";


  /* ==========================================================
     CONFIG
  ========================================================== */

  const SHARE_PAGE =
    "media.html";


  /* ==========================================================
     SHORTS CONFIG
  ========================================================== */

  const SHORT_SELECTOR =
    ".short-slide";

  const SHORT_ACTIONS_SELECTOR =
    ".actions-bar";

  const SHORT_SHARE_CLASS =
    "universal-short-share-btn";

  const SHORT_PARAMETER =
    "short";


  /* ==========================================================
     VIDEO CONFIG
  ========================================================== */

  const VIDEO_CARD_SELECTOR =
    ".video-card";

  const VIDEO_THUMBNAIL_SELECTOR =
    ".video-thumbnail-box";

  const VIDEO_SHARE_CLASS =
    "universal-video-share-btn";

  const VIDEO_PARAMETER =
    "video";


  /* ==========================================================
     SHARE ICON
  ========================================================== */

  function getShareIcon() {

    return `

      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
      >

        <path
          d="
            M18 8
            a3 3 0 1 0-2.82-4
            c0 .15.01.3.04.44
            L8.91 7.56
            A3 3 0 0 0 6 7
            a3 3 0 1 0 2.91 4.44
            l6.31 3.12
            A3 3 0 0 0 15 15
            a3 3 0 1 0 .22 1.56
            l-6.31-3.12
            A3 3 0 1 0 6 17
            a3 3 0 1 0 2.91-4.44
            l6.31-3.12
            A3 3 0 0 0 18 8z
          "
          fill="currentColor"
        ></path>

      </svg>

    `;

  }


  /* ==========================================================
     GLOBAL STYLES
  ========================================================== */

  function injectStyles() {

    if (
      document.getElementById(
        "universal-share-styles"
      )
    ) {

      return;

    }


    const style =
      document.createElement("style");


    style.id =
      "universal-share-styles";


    style.textContent = `

      /* ======================================================
         SHORT SHARE BUTTON
      ====================================================== */

      .universal-short-share-btn {

        display: flex !important;

        flex-direction: column !important;

        align-items: center !important;

        justify-content: center !important;

        gap: 4px !important;

        background: none !important;

        border: none !important;

        color: #ffffff !important;

        font-size: 11px !important;

        font-weight: 500 !important;

        cursor: pointer !important;

        padding: 0 !important;

        margin: 0 !important;

        font-family: inherit !important;

        -webkit-tap-highlight-color:
          transparent !important;

        touch-action:
          manipulation !important;

      }


      .universal-short-share-btn
      .universal-share-icon-wrapper {

        width: 44px !important;

        height: 44px !important;

        border-radius: 50% !important;

        background:
          rgba(33,33,33,.6) !important;

        backdrop-filter:
          blur(10px) !important;

        -webkit-backdrop-filter:
          blur(10px) !important;

        display: flex !important;

        align-items: center !important;

        justify-content: center !important;

        transition:
          transform .15s ease,
          background .15s ease !important;

      }


      .universal-short-share-btn svg {

        width: 22px !important;

        height: 22px !important;

        fill: #ffffff !important;

        color: #ffffff !important;

        pointer-events: none !important;

      }


      .universal-short-share-btn:active
      .universal-share-icon-wrapper {

        transform:
          scale(.88);

      }


      .universal-short-share-btn
      .universal-share-label {

        color: #ffffff !important;

        font-size: 11px !important;

        line-height: 1 !important;

        pointer-events: none !important;

      }


      /* ======================================================
         NORMAL VIDEO SHARE BUTTON
      ====================================================== */

      .video-thumbnail-box {

        position: relative !important;

      }


      .universal-video-share-btn {

        position: absolute !important;

        top: 48px !important;

        right: 8px !important;

        width: 32px !important;

        height: 32px !important;

        display: flex !important;

        align-items: center !important;

        justify-content: center !important;

        padding: 0 !important;

        margin: 0 !important;

        border: none !important;

        border-radius: 50% !important;

        background:
          rgba(0,0,0,.6) !important;

        backdrop-filter:
          blur(4px) !important;

        -webkit-backdrop-filter:
          blur(4px) !important;

        color: #ffffff !important;

        cursor: pointer !important;

        z-index: 20 !important;

        -webkit-tap-highlight-color:
          transparent !important;

        touch-action:
          manipulation !important;

        transition:
          transform .15s ease,
          background .2s ease !important;

      }


      .universal-video-share-btn:active {

        transform:
          scale(.9) !important;

      }


      .universal-video-share-btn svg {

        width: 16px !important;

        height: 16px !important;

        fill: currentColor !important;

        color: currentColor !important;

        pointer-events: none !important;

      }


      /* ======================================================
         TOAST
      ====================================================== */

      .universal-share-toast {

        position: fixed;

        left: 50%;

        bottom: 28px;

        transform:
          translateX(-50%);

        background:
          rgba(20,20,20,.92);

        color:
          #ffffff;

        padding:
          10px 16px;

        border-radius:
          20px;

        font-size:
          13px;

        font-family:
          -apple-system,
          BlinkMacSystemFont,
          "Segoe UI",
          Roboto,
          sans-serif;

        z-index:
          2147483647;

        pointer-events:
          none;

        opacity:
          0;

        transition:
          opacity .2s ease;

      }

    `;


    document.head.appendChild(style);

  }


  /* ==========================================================
     DATABASE
  ========================================================== */

  function getMediaDatabase() {

    const database = [];

    const seen = new Set();


    const sources = [];


    if (
      Array.isArray(
        window.allMediaData
      )
    ) {

      sources.push(
        window.allMediaData
      );

    }


    if (
      Array.isArray(
        window.mediaData
      )
    ) {

      sources.push(
        window.mediaData
      );

    }


    sources.forEach(function (source) {

      source.forEach(function (item) {

        if (
          !item ||
          !item.id
        ) {

          return;

        }


        const id =
          String(item.id);


        if (
          seen.has(id)
        ) {

          return;

        }


        seen.add(id);


        database.push(item);

      });

    });


    return database;

  }


  /* ==========================================================
     FIND MEDIA
  ========================================================== */

  function findMediaById(
    id,
    type
  ) {

    if (!id) {
      return null;
    }


    const database =
      getMediaDatabase();


    return (
      database.find(function (item) {

        return (
          String(item.id) ===
          String(id) &&
          item.type === type
        );

      })
      ||
      null
    );

  }


  /* ==========================================================
     CREATE SHARE URL
  ========================================================== */

  function createShareURL(
    parameter,
    id,
    message
  ) {

    const url =
      new URL(
        window.location.href
      );


    url.pathname =
      url.pathname.replace(
        /[^/]*$/,
        SHARE_PAGE
      );


    url.search = "";

    url.hash = "";


    url.searchParams.set(
      parameter,
      id
    );


    const baseUrl = url.toString();
    const composer = window.Sho1re1ShareMessage;
    return composer ? composer.decorateUrl(baseUrl, message) : baseUrl;

  }


  /* ==========================================================
     TOAST
  ========================================================== */

  function showShareMessage(
    message
  ) {

    let toast =
      document.querySelector(
        ".universal-share-toast"
      );


    if (!toast) {

      toast =
        document.createElement(
          "div"
        );


      toast.className =
        "universal-share-toast";


      document.body.appendChild(
        toast
      );

    }


    toast.textContent =
      message;


    toast.style.opacity =
      "1";


    clearTimeout(
      toast._hideTimer
    );


    toast._hideTimer =
      setTimeout(function () {

        toast.style.opacity =
          "0";

      }, 1500);

  }


  /* ==========================================================
     GENERIC SHARE
  ========================================================== */

  async function performShare(
    item,
    parameter,
    fallbackTitle
  ) {

    if (
      !item ||
      !item.id
    ) {

      return;

    }


    const composer = window.Sho1re1ShareMessage;
    const customMessage = composer ? await composer.ask() : "";
    if (customMessage === null) return;

    const shareURL =
      createShareURL(
        parameter,
        item.id,
        customMessage
      );


    const shareData = {

      title:
        item.title ||
        fallbackTitle,

      text:
        item.title ||
        fallbackTitle,

      url:
        shareURL

    };


    /* ======================================================
       NATIVE ANDROID / IOS SHARE
    ====================================================== */

    if (
      navigator.share
    ) {

      try {

        await navigator.share(
          shareData
        );

        return;

      }

      catch (error) {

        /*
          User cancelled sharing.
        */

        if (
          error &&
          error.name === "AbortError"
        ) {

          return;

        }

      }

    }


    /* ======================================================
       CLIPBOARD
    ====================================================== */

    try {

      await navigator.clipboard.writeText(
        shareURL
      );


      showShareMessage(
        "Link copied!"
      );


      return;

    }

    catch (error) {}


    /* ======================================================
       FINAL FALLBACK
    ====================================================== */

    window.prompt(
      "Copy this link:",
      shareURL
    );

  }


  /* ==========================================================
     SHORT SHARE BUTTON
  ========================================================== */

  function createShortShareButton() {

    const button =
      document.createElement(
        "button"
      );


    button.type =
      "button";


    button.className =
      SHORT_SHARE_CLASS;


    button.setAttribute(
      "aria-label",
      "Share Short"
    );


    button.setAttribute(
      "title",
      "Share Short"
    );


    button.innerHTML = `

      <div
        class="universal-share-icon-wrapper"
      >

        ${getShareIcon()}

      </div>


      <span
        class="universal-share-label"
      >
        Share
      </span>

    `;


    return button;

  }


  /* ==========================================================
     INSTALL SHORT SHARE
  ========================================================== */

  function installShortShare(
    slide
  ) {

    if (
      !slide ||
      !slide.matches ||
      !slide.matches(
        SHORT_SELECTOR
      )
    ) {

      return;

    }


    const id =
      slide.getAttribute(
        "data-id"
      );


    if (!id) {
      return;
    }


    const actions =
      slide.querySelector(
        SHORT_ACTIONS_SELECTOR
      );


    if (!actions) {
      return;
    }


    if (
      actions.querySelector(
        "." +
        SHORT_SHARE_CLASS
      )
    ) {

      return;

    }


    const item =
      findMediaById(
        id,
        "shorts"
      );


    if (!item) {
      return;
    }


    const button =
      createShortShareButton();


    button.dataset.shortId =
      String(id);


    const openButton =
      Array.from(
        actions.children
      ).find(function (
        element
      ) {

        return (
          element.tagName ===
          "A"
        );

      });


    if (openButton) {

      actions.insertBefore(
        button,
        openButton
      );

    }

    else {

      actions.appendChild(
        button
      );

    }

  }


  /* ==========================================================
     NORMAL VIDEO SHARE BUTTON
  ========================================================== */

  function createVideoShareButton() {

    const button =
      document.createElement(
        "button"
      );


    button.type =
      "button";


    button.className =
      VIDEO_SHARE_CLASS;


    button.setAttribute(
      "aria-label",
      "Share Video"
    );


    button.setAttribute(
      "title",
      "Share Video"
    );


    button.innerHTML =
      getShareIcon();


    return button;

  }


  /* ==========================================================
     INSTALL VIDEO SHARE
  ========================================================== */

  function installVideoShare(
    card
  ) {

    if (
      !card ||
      !card.matches ||
      !card.matches(
        VIDEO_CARD_SELECTOR
      )
    ) {

      return;

    }


    const id =
      card.getAttribute(
        "data-id"
      );


    if (!id) {
      return;
    }


    const thumbnail =
      card.querySelector(
        VIDEO_THUMBNAIL_SELECTOR
      );


    if (!thumbnail) {
      return;
    }


    /*
      Prevent duplicate buttons.
    */

    if (
      thumbnail.querySelector(
        "." +
        VIDEO_SHARE_CLASS
      )
    ) {

      return;

    }


    /*
      Make sure this ID exists
      in mediaData.
    */

    const item =
      findMediaById(
        id,
        "video"
      );


    if (!item) {

      /*
        If the card exists but the
        database is still loading,
        observer will get another
        chance when the card changes.
      */

      return;

    }


    const button =
      createVideoShareButton();


    button.dataset.videoId =
      String(id);


    thumbnail.appendChild(
      button
    );

  }


  /* ==========================================================
     INSTALL EVERYTHING CURRENTLY ON SCREEN
  ========================================================== */

  function installCurrentCards() {

    document
      .querySelectorAll(
        SHORT_SELECTOR
      )
      .forEach(
        installShortShare
      );


    document
      .querySelectorAll(
        VIDEO_CARD_SELECTOR
      )
      .forEach(
        installVideoShare
      );

  }


  /* ==========================================================
     CLICK HANDLER
     
     ONE GLOBAL HANDLER.
     
     Works even if cards are destroyed
     and recreated.
  ========================================================== */

  document.addEventListener(

    "click",

    async function (event) {

      /* ======================================================
         SHORT
      ====================================================== */

      const shortButton =
        event.target.closest(
          "." +
          SHORT_SHARE_CLASS
        );


      if (shortButton) {

        event.preventDefault();

        event.stopPropagation();

        if (
          event.stopImmediatePropagation
        ) {

          event.stopImmediatePropagation();

        }


        const id =
          shortButton.dataset.shortId;


        if (!id) {
          return;
        }


        const item =
          findMediaById(
            id,
            "shorts"
          );


        if (!item) {
          return;
        }


        await performShare(
          item,
          SHORT_PARAMETER,
          "Shared Short"
        );


        return;

      }


      /* ======================================================
         NORMAL VIDEO
      ====================================================== */

      const videoButton =
        event.target.closest(
          "." +
          VIDEO_SHARE_CLASS
        );


      if (!videoButton) {
        return;
      }


      event.preventDefault();

      event.stopPropagation();

      if (
        event.stopImmediatePropagation
      ) {

        event.stopImmediatePropagation();

      }


      const id =
        videoButton.dataset.videoId;


      if (!id) {
        return;
      }


      const item =
        findMediaById(
          id,
          "video"
        );


      if (!item) {
        return;
      }


      await performShare(
        item,
        VIDEO_PARAMETER,
        "Shared Video"
      );

    },

    true

  );


  /* ==========================================================
     MUTATION OBSERVER
     
     Handles:
       infinite scroll
       dynamically created cards
       recreated Shorts
  ========================================================== */

  function startObserver() {

    // Only watch the feed that receives dynamically rendered media cards.
    // Observing document.body makes unrelated page mutations rescan this module.
    const root = document.querySelector("#content-area");
    if (!root) {
      return;
    }


    const observer =
      new MutationObserver(
        function (mutations) {

          mutations.forEach(
            function (mutation) {

              mutation.addedNodes.forEach(
                function (node) {

                  if (
                    node.nodeType !== 1
                  ) {

                    return;

                  }


                  /* ==========================================
                     NEW SHORT
                  ========================================== */

                  if (
                    node.matches &&
                    node.matches(
                      SHORT_SELECTOR
                    )
                  ) {

                    installShortShare(
                      node
                    );

                  }


                  /* ==========================================
                     NEW VIDEO CARD
                  ========================================== */

                  if (
                    node.matches &&
                    node.matches(
                      VIDEO_CARD_SELECTOR
                    )
                  ) {

                    installVideoShare(
                      node
                    );

                  }


                  /* ==========================================
                     PARENT CONTAINER
                     
                     May contain several cards.
                  ========================================== */

                                    if (
                    node.querySelectorAll
                  ) {

                    node
                      .querySelectorAll(
                        ".short-slide"
                      )
                      .forEach(
                        installShortShare
                      );

                    node
                      .querySelectorAll(
                        ".video-card"
                      )
                      .forEach(
                        installVideoShare
                      );
                  }

                }
              );
            }
          );
        }
      );

    observer.observe(
      root,
      {
        childList: true,
        subtree: true
      }
    );

    installCurrentCards();

  }


  /* =========================================================
     START
  ========================================================= */

  if (
    document.readyState ===
    "loading"
  ) {

    document.addEventListener(
      "DOMContentLoaded",
      startUniversal,
      {
        once: true
      }
    );

  }
  else {

    startUniversal();

  }


})();