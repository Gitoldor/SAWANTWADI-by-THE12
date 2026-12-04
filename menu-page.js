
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

;


/* =========================================================
   SHO1RE1 MENU PIXEL GLASS
   ---------------------------------------------------------
   REAL STRUCTURE:

        ACTUAL MENU CONTENT
                 ↓
        CAPTURED INTO BUFFER
                 ↓
        DOWNSAMPLED
                 ↓
        REFRACTED / PIXELATED
                 ↓
        PIXEL GLASS CANVAS
                 ↓
        REAL IMAGE ON TOP
========================================================= */

(function(){

"use strict";


/* =========================================================
   ELEMENTS
========================================================= */

const canvas =
  document.getElementById(
    "pixelGlass"
  );


const header =
  document.querySelector(
    ".community-header"
  );


const image =
  document.querySelector(
    ".community-image-layer img"
  );


const content =
  document.querySelectorAll(
    ".section-header,.list-group"
  );


if(
  !canvas ||
  !header ||
  !image
){
  return;
}


const ctx =
  canvas.getContext(
    "2d",
    {
      alpha:true,
      desynchronized:true
    }
  );


/* =========================================================
   OFFSCREEN CANVASES
========================================================= */


/*
  Captured page.
*/

let capturedCanvas =
  null;


/*
  Small pixel buffer.

  This is the important part from
  your Pixel Glass chat.

  REAL CONTENT
       ↓
  SMALL BUFFER
       ↓
  CHUNKY PIXELS
*/

const pixelCanvas =
  document.createElement(
    "canvas"
  );


const pixelCtx =
  pixelCanvas.getContext(
    "2d",
    {
      alpha:true
    }
  );


/* =========================================================
   VARIABLES
========================================================= */

let W = 0;
let H = 0;
let DPR = 1;

let captureBusy =
  false;

let captureTimer =
  null;

let animationFrame =
  null;


/* =========================================================
   PHYSICS
========================================================= */

let lastScroll =
  window.scrollY;

let velocity =
  0;

let targetVelocity =
  0;

let imageY =
  0;

let imageScale =
  1;

let pixelY =
  0;

let contentY =
  0;

let contentScale =
  1;


const MAX_VELOCITY =
  35;


/* =========================================================
   LERP
========================================================= */

function lerp(
  a,
  b,
  amount
){

  return (
    a +
    (b-a) *
    amount
  );

}


/* =========================================================
   CLAMP
========================================================= */

function clamp(
  value,
  min,
  max
){

  return Math.max(
    min,
    Math.min(
      max,
      value
    )
  );

}


/* =========================================================
   RESIZE
========================================================= */

function resize(){

  DPR =
    Math.min(
      window.devicePixelRatio || 1,
      1.5
    );


  const rect =
    header.getBoundingClientRect();


  W =
    Math.max(
      1,
      Math.round(
        rect.width * DPR
      )
    );


  H =
    Math.max(
      1,
      Math.round(
        rect.height * DPR
      )
    );


  canvas.width =
    W;


  canvas.height =
    H;


  canvas.style.width =
    rect.width + "px";


  canvas.style.height =
    rect.height + "px";


  /*
    Small buffer.

    7px-ish visible pixels.
  */

  const pixelSize =
    window.innerWidth < 600
      ? 7
      : 8;


  pixelCanvas.width =
    Math.max(
      1,
      Math.round(
        W /
        (pixelSize * DPR)
      )
    );


  pixelCanvas.height =
    Math.max(
      1,
      Math.round(
        H /
        (pixelSize * DPR)
      )
    );


  pixelCtx.imageSmoothingEnabled =
    false;


  ctx.imageSmoothingEnabled =
    false;

}


resize();


window.addEventListener(
  "resize",
  () => {

    resize();

    requestCapture();

  },
  {
    passive:true
  }
);


/* =========================================================
   HIDE GLASS WHILE CAPTURING
   ---------------------------------------------------------
   Otherwise the canvas would capture itself.
========================================================= */

function setGlassVisible(
  visible
){

  canvas.style.visibility =
    visible
      ? "visible"
      : "hidden";

}


/* =========================================================
   CAPTURE ACTUAL CONTENT
========================================================= */

async function capturePage(){

  if(
    captureBusy ||
    typeof html2canvas !==
      "function"
  ){

    return;
  }


  captureBusy =
    true;


  /*
    Hide our own glass first.

    The image is also hidden so the
    captured source contains ONLY the
    content behind the glass.
  */

  const oldCanvasVisibility =
    canvas.style.visibility;

  const oldImageVisibility =
    image.style.visibility;


  canvas.style.visibility =
    "hidden";


  image.style.visibility =
    "hidden";


  try{

    capturedCanvas =
      await html2canvas(
        document.body,
        {

          /*
            We need the real page.
          */

          backgroundColor:
            "#fcfcfc",

          /*
            Low scale keeps this light
            enough for mobile.
          */

          scale:
            Math.min(
              window.devicePixelRatio || 1,
              .75
            ),

          /*
            Do not include our glass/image
            in the source.
          */

          ignoreElements:
            element => {

              return (
                element === canvas ||
                element === header
              );

          },

          /*
            Don't animate the screenshot.
          */

          useCORS:true,

          allowTaint:true,

          logging:false

        }
      );

  }
  catch(error){

    /*
      Keep normal page working if
      screenshot capture fails.
    */

    capturedCanvas =
      null;

  }


  canvas.style.visibility =
    oldCanvasVisibility ||
    "visible";


  image.style.visibility =
    oldImageVisibility ||
    "visible";


  captureBusy =
    false;


  drawGlass();

}


/* =========================================================
   CAPTURE SCHEDULER
========================================================= */

function requestCapture(){

  clearTimeout(
    captureTimer
  );


  captureTimer =
    setTimeout(
      capturePage,
      90
    );

}


/* =========================================================
   INITIAL CAPTURE
========================================================= */

if(
  typeof html2canvas ===
  "function"
){

  requestCapture();

}


/* =========================================================
   ROUNDED RECT
========================================================= */

function roundedRect(
  context,
  x,
  y,
  w,
  h,
  r
){

  r =
    Math.min(
      r,
      w/2,
      h/2
    );


  context.beginPath();


  context.moveTo(
    x+r,
    y
  );


  context.lineTo(
    x+w-r,
    y
  );


  context.quadraticCurveTo(
    x+w,
    y,
    x+w,
    y+r
  );


  context.lineTo(
    x+w,
    y+h-r
  );


  context.quadraticCurveTo(
    x+w,
    y+h,
    x+w-r,
    y+h
  );


  context.lineTo(
    x+r,
    y+h
  );


  context.quadraticCurveTo(
    x,
    y+h,
    x,
    y+h-r
  );


  context.lineTo(
    x,
    y+r
  );


  context.quadraticCurveTo(
    x,
    y,
    x+r,
    y
  );


  context.closePath();

}


/* =========================================================
   DRAW ACTUAL PIXEL GLASS
========================================================= */

function drawGlass(){

  ctx.clearRect(
    0,
    0,
    W,
    H
  );


  if(!capturedCanvas){

    return;

  }


  /*
    -------------------------------------------------------
    IMPORTANT

    The captured page is in DOCUMENT coordinates.

    The header is sticky.

    Therefore we sample the section of the
    page that is physically underneath the
    sticky image right now.
    -------------------------------------------------------
  */


  const scroll =
    window.scrollY;


  const headerRect =
    header.getBoundingClientRect();


  /*
    Document Y underneath the header.
  */

  const sourceY =
    scroll;


  const sourceX =
    0;


  const sourceW =
    Math.min(
      capturedCanvas.width,
      Math.max(
        1,
        Math.round(
          window.innerWidth *
          Math.min(
            window.devicePixelRatio || 1,
            .75
          )
        )
      )
    );


  const sourceH =
    Math.min(
      capturedCanvas.height,
      Math.max(
        1,
        Math.round(
          headerRect.height *
          Math.min(
            window.devicePixelRatio || 1,
            .75
          )
        )
      )
    );


  /*
    -------------------------------------------------------
    PIXELATE THE REAL CONTENT
    -------------------------------------------------------
  */


  const pixelW =
    pixelCanvas.width;


  const pixelH =
    pixelCanvas.height;


  pixelCtx.clearRect(
    0,
    0,
    pixelW,
    pixelH
  );


  pixelCtx.imageSmoothingEnabled =
    false;


  /*
    Draw actual menu content
    into tiny buffer.

    THIS is the same concept
    as the text-card pixel glass.
  */

  pixelCtx.drawImage(

    capturedCanvas,

    sourceX,
    sourceY,

    sourceW,
    sourceH,

    0,
    0,

    pixelW,
    pixelH

  );


  /*
    Clear output.
  */

  ctx.clearRect(
    0,
    0,
    W,
    H
  );


  /*
    -------------------------------------------------------
    REFRACTION PHYSICS
    -------------------------------------------------------
  */

  const v =
    clamp(
      velocity,
      -MAX_VELOCITY,
      MAX_VELOCITY
    );


  const abs =
    Math.abs(v);


  /*
    Pixel glass shifts opposite
    the image very slightly.
  */

  const refractX =
    v * .16;


  const refractY =
    v * .10;


  /*
    Draw only inside the exact
    image-sized rounded/rect area.
  */

  ctx.save();


  /*
    Image is rectangular, so use
    almost-zero radius.

    Change to 18 if your image
    itself has rounded corners.
  */

  roundedRect(
    ctx,
    0,
    0,
    W,
    H,
    0
  );


  ctx.clip();


  /*
    -------------------------------------------------------
    THE ACTUAL PIXELATED CONTENT
    -------------------------------------------------------
  */

  ctx.imageSmoothingEnabled =
    false;


  ctx.globalAlpha =
    .98;


  ctx.drawImage(

    pixelCanvas,

    refractX,
    refractY,

    W,
    H

  );


  /*
    -------------------------------------------------------
    SUBTLE GLASS LIGHT
    -------------------------------------------------------
  */

  ctx.globalAlpha =
    .12;


  const light =
    ctx.createLinearGradient(
      0,
      0,
      W,
      H
    );


  light.addColorStop(
    0,
    "rgba(255,255,255,.22)"
  );


  light.addColorStop(
    .28,
    "rgba(255,255,255,.035)"
  );


  light.addColorStop(
    .7,
    "rgba(255,255,255,.015)"
  );


  light.addColorStop(
    1,
    "rgba(255,255,255,.08)"
  );


  ctx.fillStyle =
    light;


  ctx.fillRect(
    0,
    0,
    W,
    H
  );


  /*
    -------------------------------------------------------
    MOVING SPECULAR EDGE
    -------------------------------------------------------
  */

  ctx.globalAlpha =
    .20 +
    abs * .004;


  const edge =
    ctx.createLinearGradient(
      0,
      0,
      W,
      0
    );


  edge.addColorStop(
    0,
    "rgba(255,255,255,0)"
  );


  edge.addColorStop(
    .45,
    "rgba(255,255,255,.12)"
  );


  edge.addColorStop(
    .55,
    "rgba(255,255,255,.04)"
  );


  edge.addColorStop(
    1,
    "rgba(255,255,255,0)"
  );


  ctx.fillStyle =
    edge;


  ctx.fillRect(
    0,
    0,
    W,
    H
  );


  ctx.restore();


  /*
    -------------------------------------------------------
    VERY SUBTLE BORDER
    -------------------------------------------------------
  */

  ctx.save();


  ctx.strokeStyle =
    "rgba(255,255,255,.14)";


  ctx.lineWidth =
    DPR;


  roundedRect(
    ctx,
    .5 * DPR,
    .5 * DPR,
    W - DPR,
    H - DPR,
    1
  );


  ctx.stroke();


  ctx.restore();

}


/* =========================================================
   SCROLL
========================================================= */

function onScroll(){

  const current =
    window.scrollY;


  const delta =
    current -
    lastScroll;


  lastScroll =
    current;


  targetVelocity =
    clamp(
      delta,
      -MAX_VELOCITY,
      MAX_VELOCITY
    );


  /*
    Capture the new content position
    shortly after the scroll.
  */

  requestCapture();


  if(!animationFrame){

    animationFrame =
      requestAnimationFrame(
        animate
      );

  }

}


window.addEventListener(
  "scroll",
  onScroll,
  {
    passive:true
  }
);


/* =========================================================
   ANIMATION
========================================================= */

function animate(){

  animationFrame =
    null;


  /*
    Smooth velocity.
  */

  velocity =
    lerp(
      velocity,
      targetVelocity,
      .20
    );


  targetVelocity *=
    .78;


  const v =
    clamp(
      velocity,
      -MAX_VELOCITY,
      MAX_VELOCITY
    );


  const abs =
    Math.abs(v);


  /* =====================================================
     IMAGE
  ====================================================== */

  const targetImageY =
    -v * .22;


  const targetImageScale =
    1 +
    abs * .0018;


  imageY =
    lerp(
      imageY,
      targetImageY,
      .18
    );


  imageScale =
    lerp(
      imageScale,
      targetImageScale,
      .18
    );


  image.style.transform =
    `
      translate3d(
        0,
        ${imageY.toFixed(2)}px,
        0
      )
      scale(
        ${imageScale.toFixed(4)}
      )
    `;


  /* =====================================================
     PIXEL GLASS

     Slightly different movement from
     image = physical refraction feeling.
  ====================================================== */

  const targetPixelY =
    -v * .10;


  pixelY =
    lerp(
      pixelY,
      targetPixelY,
      .20
    );


  canvas.style.transform =
    `
      translate3d(
        0,
        ${pixelY.toFixed(2)}px,
        0
      )
    `;


  /* =====================================================
     CONTENT

     Content physically swipes underneath.
  ====================================================== */

  const targetContentY =
    v * .055;


  const targetContentScale =
    1 -
    abs * .0003;


  contentY =
    lerp(
      contentY,
      targetContentY,
      .16
    );


  contentScale =
    lerp(
      contentScale,
      targetContentScale,
      .16
    );


  content.forEach(
    element => {

      element.style.transform =
        `
          translate3d(
            0,
            ${contentY.toFixed(2)}px,
            0
          )
          scale(
            ${contentScale.toFixed(4)}
          )
        `;

    }
  );


  /*
    Redraw pixel refraction
    immediately for the smooth
    physical movement.
  */

  drawGlass();


  if(
    Math.abs(velocity) > .03 ||
    Math.abs(targetVelocity) > .03
  ){

    animationFrame =
      requestAnimationFrame(
        animate
      );

  }

}


/* =========================================================
   START
========================================================= */

requestAnimationFrame(
  () => {

    resize();

    drawGlass();

    requestCapture();

  }
);


/* =========================================================
   EVENT-DRIVEN CAPTURE REFRESH
   ---------------------------------------------------------
   DOM screenshots are expensive on mobile.
   Capture on meaningful page events instead
   of repeatedly screenshotting every 500ms.
========================================================= */

window.addEventListener(
  "load",
  requestCapture,
  { once:true }
);

window.addEventListener(
  "pageshow",
  requestCapture
);


/* =========================================================
   CLEANUP
========================================================= */

window.addEventListener(
  "pagehide",
  () => {

    if(animationFrame){

      cancelAnimationFrame(
        animationFrame
      );

      animationFrame =
        null;

    }


    clearTimeout(
      captureTimer
    );

  }
);

})();
