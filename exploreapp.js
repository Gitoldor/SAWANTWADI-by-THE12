/* Sawantwadi side-handle navigation */
(function () {
  "use strict";

  const ROOT_ID = "the12-side-handle";
  if (document.getElementById(ROOT_ID)) return;

  const style = document.createElement("style");
  style.textContent = `
    #${ROOT_ID} {
      position: fixed;
      z-index: 1000000000001;
      left: 0;
      top: 50%;
      transform: translate3d(0,-50%,0);
      width: 30px;
      height: 76px;
      padding: 0;
      border: 1px solid rgba(255,255,255,.22);
      border-left: 0;
      border-radius: 0 17px 17px 0;
      background: rgba(15,15,15,.82);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 5px 22px rgba(0,0,0,.24);
      -webkit-backdrop-filter: blur(16px);
      backdrop-filter: blur(16px);
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
      transition:
        left .58s cubic-bezier(.16,1,.3,1),
        width .28s ease,
        height .28s ease,
        background .25s ease,
        border-radius .58s cubic-bezier(.16,1,.3,1);
      cursor: pointer;
      outline: none;
    }
    #${ROOT_ID} svg {
      width: 17px;
      height: 17px;
      display: block;
      transition: transform .4s cubic-bezier(.16,1.2,.3,1);
    }
    #${ROOT_ID}:active { width: 36px; background: rgba(0,0,0,.96); }
    body.drawer-open #${ROOT_ID} {
      left: calc(70vw - 1px);
      border-left: 1px solid rgba(255,255,255,.22);
      border-right: 0;
      border-radius: 17px 0 0 17px;
    }
    body.drawer-open #${ROOT_ID} svg { transform: rotate(180deg); }
    @media (prefers-reduced-motion: reduce) {
      #${ROOT_ID}, #${ROOT_ID} svg { transition: none; }
    }
  `;
  document.head.appendChild(style);

  const button = document.createElement("button");
  button.id = ROOT_ID;
  button.type = "button";
  button.setAttribute("aria-label", "Open navigation menu");
  button.setAttribute("aria-expanded", "false");
  button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 5 7 7-7 7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function setOpen(open) {
    document.body.classList.toggle("drawer-open", open);
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
  }

  button.addEventListener("click", function () {
    setOpen(!document.body.classList.contains("drawer-open"));
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && document.body.classList.contains("drawer-open")) {
      setOpen(false);
    }
  });

  document.body.appendChild(button);
})();
