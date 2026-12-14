/* THE12 — compact right-side navigation dock */
(function () {
  "use strict";

  if (document.getElementById("the12-side-dock")) return;

  const links = [
    { label: "Explore", href: "index.html", icon: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/><path d="M9 21v-7h6v7"/>' },
    { label: "Updates", href: "news.html", icon: '<path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>' },
    { label: "Saved", href: "saved.html", icon: '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"/>' },
    { label: "Account", href: "account.html", icon: '<circle cx="12" cy="8" r="3.5"/><path d="M5 21a7 7 0 0 1 14 0"/>' }
  ];

  const style = document.createElement("style");
  style.id = "the12-side-dock-style";
  style.textContent = `
    #the12-side-dock {
      position: fixed;
      right: max(7px, env(safe-area-inset-right));
      top: 50%;
      transform: translateY(-50%);
      z-index: 999999;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 5px;
      padding: 7px 5px;
      border: 1px solid rgba(255,255,255,.62);
      border-radius: 24px;
      background: rgba(250,250,250,.78);
      -webkit-backdrop-filter: blur(18px) saturate(1.35);
      backdrop-filter: blur(18px) saturate(1.35);
      box-shadow: 0 5px 22px rgba(0,0,0,.16), inset 0 1px 0 rgba(255,255,255,.8);
      -webkit-tap-highlight-color: transparent;
    }
    #the12-side-dock a {
      width: 39px;
      height: 39px;
      display: grid;
      place-items: center;
      color: #171717;
      border-radius: 15px;
      text-decoration: none;
      transition: background .18s ease, transform .18s ease;
    }
    #the12-side-dock a:active {
      transform: scale(.86);
      background: rgba(0,0,0,.09);
    }
    #the12-side-dock svg {
      width: 20px;
      height: 20px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    @media (prefers-reduced-motion: reduce) {
      #the12-side-dock a { transition: none; }
    }
  `;
  document.head.appendChild(style);

  const dock = document.createElement("nav");
  dock.id = "the12-side-dock";
  dock.setAttribute("aria-label", "Main navigation");

  links.forEach(function (item) {
    const link = document.createElement("a");
    link.href = item.href;
    link.setAttribute("aria-label", item.label);
    link.title = item.label;
    link.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + item.icon + '</svg>';
    dock.appendChild(link);
  });

  document.body.appendChild(dock);
})();
