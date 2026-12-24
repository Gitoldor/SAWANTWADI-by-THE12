/* ============================================================
   FULL-BLEED AUTO PHOTO SWIPE
   File: photoSwipe.js
   ============================================================ */

(function () {

  const CONFIG = {

    // First four slides are available to everyone.
    images: [
      "https://i.ibb.co/WN8t0hQc/1000001402-removebg-preview.png",
      "https://i.ibb.co/WN8t0hQc/1000001402-removebg-preview.png",
      "https://i.ibb.co/WN8t0hQc/1000001402-removebg-preview.png",
      "https://i.ibb.co/WN8t0hQc/1000001402-removebg-preview.png"
    ],

    // Fifth slide is appended only after the same verified PRO access check
    // used by the location-customization feature succeeds.
    proImage: "https://i.ibb.co/Zp8VjjXV/1000014335-removebg-preview.png",

    // MAX members see this image in place of the standard PRO fifth slide.
    maxImage: "https://i.ibb.co/S7XQstn1/1000014686-removebg-preview.png",

    // The MAX-only 3D reveal artwork.
    max3DImage: "https://basepic.com/g7XNWCqX/1000016260.png",

    // 9:16 portrait
    width: "100%",
    height: "56.25vw",

    // Keep at top of page
    top: "0px",

    // Each image stays visible for 1 second
    displayTime: 1000,

    // Swipe speed
    swipeDuration: 600
  };


  /* ==========================================================
     CLEAN OLD INSTANCE
     ========================================================== */

  document.getElementById("photoSwipePlugin")?.remove();
  document.getElementById("photoSwipePluginStyle")?.remove();


  /* ==========================================================
     STYLE
     ========================================================== */

  const style = document.createElement("style");

  style.id = "photoSwipePluginStyle";

  style.textContent = `

    #photoSwipePlugin {
      position: fixed;
      left: 0;
      top: ${CONFIG.top};

      width: ${CONFIG.width};
      height: ${CONFIG.height};

      overflow: hidden;

      margin: 0;
      padding: 0;

      background: transparent;

      z-index: 999999;

      pointer-events: none;
    }


    #photoSwipeTrack {

      position: absolute;

      left: 0;
      top: 0;

      width: 100%;

      height: auto;

      margin: 0;
      padding: 0;

      will-change: transform;
    }


    .photoSwipeImage {

      display: block;

      position: relative;

      width: 100%;
      height: ${CONFIG.height};

      margin: 0;
      padding: 0;

      border: 0;

      object-fit: cover;
      object-position: center;

      user-select: none;
      -webkit-user-select: none;

      -webkit-user-drag: none;

      pointer-events: none;
    }

    .photoSwipeImage.proShareSlide,
    .photoSwipeImage.max3DTrigger {
      pointer-events: auto;
      cursor: grab;
      touch-action: none;
    }


  `;

  document.head.appendChild(style);


  /* ==========================================================
     CONTAINER
     ========================================================== */

  const container = document.createElement("div");

  container.id = "photoSwipePlugin";


  const track = document.createElement("div");

  track.id = "photoSwipeTrack";


  container.appendChild(track);

  document.body.appendChild(container);


  /* ==========================================================
     CREATE IMAGES
     ========================================================== */

  const imageElements = [];

  CONFIG.images.forEach((src, index) => {

    const img = document.createElement("img");

    img.className = "photoSwipeImage";

    img.src = src;

    img.alt = "";

    img.draggable = false;

    img.decoding = "async";

    /*
      Every image is stacked vertically.

      Image 1 = visible
      Image 2 = completely below
      Image 3 = below image 2
      etc.
    */

    track.appendChild(img);

    imageElements.push(img);

  });


  /* ==========================================================
     PRO ACCESS
     ========================================================== */

  function hasProAccess() {
    const pro = window.Sho1re1Pro;
    return pro ? pro.check() : Promise.resolve(false);
  }

  /* ==========================================================
     START
     ========================================================== */

  let current = 0;
  // Stop autoplay on the last slide available to the current plan.
  let automaticStopIndex = imageElements.length - 1;

  let autoplayTimer = null;

  function scheduleNextSlide(delay = CONFIG.displayTime) {
    clearTimeout(autoplayTimer);
    autoplayTimer = setTimeout(showNext, delay);
  }

  function moveToNextSlide(manual3DEntry = false) {
    if (!imageElements.length) return false;

    // MAX autoplay pauses on its special slide, but a deliberate upward
    // gesture must be allowed to advance from that slide to the 3D artwork.
    if (current >= automaticStopIndex && !manual3DEntry) return false;
    if (current >= imageElements.length - 1) return false;
    else {
      current++;
    }

    const offset = current * imageElements[0].offsetHeight;
    track.style.transition = `transform ${CONFIG.swipeDuration}ms cubic-bezier(.22,1,.36,1)`;
    track.style.transform = `translate3d(0, -${offset}px, 0)`;
    return true;
  }

  function showNext() {
    if (document.hidden) {
      scheduleNextSlide(CONFIG.displayTime);
      return;
    }
    if (current >= automaticStopIndex) return;
    if (moveToNextSlide()) scheduleNextSlide();
  }

  // Resume the repeating sequence after the app returns to the foreground.
  document.addEventListener("visibilitychange", function () {
    clearTimeout(autoplayTimer);
    if (!document.hidden && swipeStarted && current < automaticStopIndex) {
      scheduleNextSlide(CONFIG.displayTime);
    }
  });

  /* ==========================================================
     FIRST FOUR SLIDES ARE SHOWN TO EVERYONE.
     THE FIFTH SLIDE IS ADDED ONLY FOR VERIFIED PRO ACCOUNTS.
     ========================================================== */

  let proSlideAdded = false;
  let swipeStarted = false;

  function addProSlide() {
    if (proSlideAdded || track.querySelector(".proShareSlide")) return;
    const wasAtEnd = current >= imageElements.length - 1;
    proSlideAdded = true;
    const img = document.createElement("img");
    img.className = "photoSwipeImage proShareSlide";
    const planId = window.Sho1re1Pro && window.Sho1re1Pro.getPlanId ? window.Sho1re1Pro.getPlanId() : null;
    const isMax = ["MAX_30D", "BUSINESS_MAX"].includes(String(planId || "").trim().toUpperCase());
    img.src = isMax ? CONFIG.maxImage : CONFIG.proImage;
    img.alt = isMax ? "Sho1re1 MAX" : "Share your Sho1re1 PRO profile";
    img.draggable = false;
    img.decoding = "async";
    if (!isMax) {
      img.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopPropagation();
        window.location.href = new URL("pro-share.html", window.location.href).href;
      });
    }
    track.appendChild(img);
    imageElements.push(img);
    // PRO and MAX users also stop on their final available artwork.
    automaticStopIndex = imageElements.length - 1;

    if (isMax) {
      img.classList.add("max3DTrigger");
      // Stop the automatic sequence on the MAX artwork. Its matching 3D
      // artwork waits immediately below until the member swipes upward.
      automaticStopIndex = imageElements.length - 1;

      const max3D = document.createElement("img");
      max3D.className = "photoSwipeImage max3DTrigger";
      max3D.src = CONFIG.max3DImage;
      max3D.alt = "Sho1re1 MAX 3D mode";
      max3D.draggable = false;
      max3D.decoding = "async";
      track.appendChild(max3D);
      imageElements.push(max3D);

      let startY = 0;
      let startX = 0;
      let entryAllowedAtTouchStart = false;
      let revealed = false;
      let returnStart = null;
      function isCarouselDocked() {
        const body = document.body;
        return !body.classList.contains("sho-explore-expanded") &&
          !body.classList.contains("sho-map-only") &&
          !body.classList.contains("sho-explore-dragging") &&
          !body.classList.contains("sho-map-only-dragging");
      }

      function returnToNormalMaxSlide() {
        track.style.transition = `transform ${CONFIG.swipeDuration}ms cubic-bezier(.22,1,.36,1)`;
        current = imageElements.indexOf(img);
        const offset = current * imageElements[0].offsetHeight;
        track.style.transform = `translate3d(0, -${offset}px, 0)`;
        revealed = false;
      }

      function isVerticalSwipe(start, end, direction) {
        if (!start || !end) return false;
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        return direction === "up"
          ? dy < -48 && Math.abs(dy) > Math.abs(dx) * 1.2
          : dy > 48 && dy > Math.abs(dx) * 1.2;
      }

      img.addEventListener("touchstart", event => {
        if (event.touches.length !== 1) { entryAllowedAtTouchStart = false; return; }
        entryAllowedAtTouchStart = isCarouselDocked();
        startY = event.touches[0].clientY;
        startX = event.touches[0].clientX;
      }, { passive: true });
      img.addEventListener("touchend", event => {
        if (revealed || !entryAllowedAtTouchStart || !event.changedTouches.length) return;
        entryAllowedAtTouchStart = false;
        const touch = event.changedTouches[0];
        if (!isVerticalSwipe({x:startX,y:startY},{x:touch.clientX,y:touch.clientY},"up")) return;
        event.preventDefault();
        if (!isCarouselDocked() || !window.Sho1re1MapSkin ||
            typeof window.Sho1re1MapSkin.enter3DExperience !== "function") return;

        // This is a user-triggered transition, so bypass MAX's autoplay stop
        // index and move from the MAX artwork to the following 3D artwork.
        if (!moveToNextSlide(true)) return;
        revealed = true;
        window.Sho1re1MapSkin.enter3DExperience();
      }, { passive: false });

      // The 3D PhotoSwipe slide itself also supports a downward return gesture.
      // This is separate from the embedded 3D page's own swipe-to-exit message.
      max3D.addEventListener("touchstart", event => {
        if (event.touches.length !== 1) { returnStart = null; return; }
        returnStart = {x:event.touches[0].clientX,y:event.touches[0].clientY};
      }, { passive: true });
      max3D.addEventListener("touchend", event => {
        if (!event.changedTouches.length || !returnStart) return;
        const touch = event.changedTouches[0];
        const shouldReturn = isVerticalSwipe(returnStart,{x:touch.clientX,y:touch.clientY},"down");
        returnStart = null;
        if (shouldReturn) {
          event.preventDefault();
          if (window.Sho1re1MapSkin && typeof window.Sho1re1MapSkin.exit3DExperience === "function") {
            window.Sho1re1MapSkin.exit3DExperience();
          }
          returnToNormalMaxSlide();
        }
      }, { passive: false });

      max3D.addEventListener("pointerdown", event => {
        if (event.isPrimary === false) return;
        returnStart = {x:event.clientX,y:event.clientY};
      }, { passive: true });
      max3D.addEventListener("pointerup", event => {
        const start = returnStart;
        returnStart = null;
        if (isVerticalSwipe(start,{x:event.clientX,y:event.clientY},"down")) {
          if (window.Sho1re1MapSkin && typeof window.Sho1re1MapSkin.exit3DExperience === "function") {
            window.Sho1re1MapSkin.exit3DExperience();
          }
          returnToNormalMaxSlide();
        }
      }, { passive: true });

      // Exit messages from the embedded 3D page restore the same normal MAX slide.
      window.addEventListener("sho1re1:max3d-exit", returnToNormalMaxSlide);
    }

    if (swipeStarted && wasAtEnd) scheduleNextSlide(40);
  }

  function refreshProSlide() {
    hasProAccess().then(function (allowed) {
      if (allowed) addProSlide();
      if (!swipeStarted) {
        swipeStarted = true;
        // Image 1 is already visible. Start the first swipe after its display time.
        scheduleNextSlide(CONFIG.displayTime);
      }
    });
  }

  // The Google ID token can expire while the local profile remains saved.
  // Re-check after the auth layer silently refreshes that token.
  if (window.Sho1re1Pro) window.Sho1re1Pro.onChange(function (allowed) { if (allowed) addProSlide(); });
  refreshProSlide();


})();