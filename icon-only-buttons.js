(() => {
  "use strict";

  const ICONS = {
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.4m-6.6 7 6.6 4.4"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    edit: '<path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z"/>',
    logout: '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5"/><path d="M5 17v3h14v-3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    folderPlus: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3z"/><path d="M12 10v6m-3-3h6"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/>',
    refresh: '<path d="M20 7v5h-5"/><path d="M20 12a8 8 0 1 0 2 5"/>',
    car: '<path d="m5 11 2-5h10l2 5"/><path d="M3 11h18v7H3z"/><path d="M6 18v2m12-2v2M6 14h.01M18 14h.01"/>',
    exit: '<path d="M10 17l5-5-5-5m5 5H3"/><path d="M13 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
    server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6"/>',
    users: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v1"/>',
    userPlus: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1m4-13v6m-3-3h6"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.1 0l3-3A5 5 0 0 0 13 2.9l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 21.1l1.7-1.7"/>',
    crown: '<path d="m2 8 5 4 5-7 5 7 5-4-2 12H4L2 8Z"/><path d="M4 20h16"/>',
    briefcase: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18m-11 0v2h4v-2"/>',
    plane: '<path d="m2 16 20-8-7 14-3-6-10 0Z"/><path d="m12 16 3-8"/>',
    planeDown: '<path d="M2 12 22 5l-7 16-3-7-10-2Z"/><path d="M12 14v7m-3-3 3 3 3-3"/>',
    unlock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.7-1.5"/>',
    wrench: '<path d="M14 6a5 5 0 0 0-6 6l-5 5a2 2 0 0 0 3 3l5-5a5 5 0 0 0 6-6l-3 3-3-3 3-3Z"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
    rotate: '<path d="M20 7v5h-5"/><path d="M20 12a8 8 0 1 0 1 4"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
  };

  function iconFor(label) {
    const value = label.toLowerCase().replace(/\\s+/g, " ").trim();
    if (/^(×|✕|✖|\+|＋|−|-)$/u.test(value)) return null;
    if (/cancel|close|dismiss/.test(value)) return "close";
    if (/back|previous/.test(value)) return "back";
    if (/share/.test(value)) return "share";
    if (/copy/.test(value)) return "copy";
    if (/install/.test(value)) return "download";
    if (/sign out|log ?out/.test(value)) return "logout";
    if (/start drive|drive/.test(value)) return "car";
    if (/exit vehicle|exit drive/.test(value)) return "exit";
    if (/create server/.test(value)) return "server";
    if (/join server|join this server/.test(value)) return "userPlus";
    if (/choose.*business|business.*choose/.test(value)) return "briefcase";
    if (/choose|pro|\bmax\b/.test(value)) return "crown";
    if (/land at airport|land/.test(value)) return "planeDown";
    if (/^fly|flying/.test(value)) return "plane";
    if (/unlock/.test(value)) return "unlock";
    if (/maintain/.test(value)) return "wrench";
    if (/retry|refresh/.test(value)) return "refresh";
    if (/remove|delete/.test(value)) return "trash";
    if (/edit|update name/.test(value)) return "edit";
    if (/new folder|create custom folder|new/.test(value)) return "folderPlus";
    if (/save|saved|apply|confirm|done|installed/.test(value)) return "check";
    if (/search/.test(value)) return "search";
    if (/explore|click me/.test(value)) return "compass";
    if (/gyro|rotate/.test(value)) return "rotate";
    if (/join/.test(value)) return "users";
    if (/open|continue|next/.test(value)) return "arrow";
    return "more";
  }

  function convert(button) {
    if (!(button instanceof HTMLButtonElement)) return;
    if (button.disabled && !button.textContent.trim()) return;
    if (button.querySelector("svg, img, canvas, video")) return;

    const label = (button.textContent || "").replace(/\\s+/g, " ").trim();
    if (!label) return;
    const icon = iconFor(label);
    if (!icon) return;

    const aria = button.getAttribute("aria-label");
    if (!aria) button.setAttribute("aria-label", label);
    if (!button.hasAttribute("title")) button.setAttribute("title", label);

    button.dataset.shoIconOnly = "true";
    button.dataset.shoIconLabel = label;
    button.classList.add("sho-icon-only-control");
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      ICONS[icon] +
      '</g></svg><span class="sho-icon-only-label">' + label.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") + '</span>';
  }

  function scan(root) {
    if (root instanceof HTMLButtonElement) convert(root);
    if (root && root.querySelectorAll) root.querySelectorAll("button").forEach(convert);
  }

  function init() {
    const style = document.createElement("style");
    style.id = "sho-icon-only-button-style";
    style.textContent = [
      ".sho-icon-only-control{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:0!important;}",
      ".sho-icon-only-control>svg{display:block;width:20px;height:20px;flex:0 0 20px;pointer-events:none;}",
      ".sho-icon-only-control>.sho-icon-only-label{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important;}"
    ].join("");
    (document.head || document.documentElement).appendChild(style);

    scan(document);
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "childList") {
          const parentButton = record.target instanceof Element && record.target.closest("button");
          if (parentButton) convert(parentButton);
          record.addedNodes.forEach(node => {
            if (node.nodeType === 1) scan(node);
          });
        } else if (record.type === "characterData") {
          const button = record.target.parentElement && record.target.parentElement.closest("button");
          if (button) convert(button);
        }
      }
    });
    observer.observe(document.documentElement, {subtree:true, childList:true, characterData:true});
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, {once:true});
  } else {
    init();
  }
})();