/* Sho1re1 local share activity.
   Records links opened on THIS device only. No API, network calls or account sync. */
(() => {
  "use strict";

  const STORAGE_KEY = "sho1re1_shared_activity_v1";
  const MAX_ITEMS = 150;

  function cleanName(value) {
    return String(value || "")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 64);
  }

  function cleanMessage(value) {
    return Array.from(String(value || "").trim()).slice(0, 180).join("");
  }

  function cleanAvatar(value) {
    try {
      const url = new URL(String(value || ""));
      return url.protocol === "https:" && url.href.length <= 2048 ? url.href : "";
    } catch (_) {
      return "";
    }
  }

  function readStore(storage = localStorage) {
    try {
      const parsed = JSON.parse(storage.getItem(STORAGE_KEY) || '{"version":1,"items":[]}');
      return parsed && Array.isArray(parsed.items) ? parsed : { version: 1, items: [] };
    } catch (_) {
      return { version: 1, items: [] };
    }
  }

  function writeStore(data, storage = localStorage) {
    try {
      data.items = data.items.slice(-MAX_ITEMS);
      storage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (_) {
      return false;
    }
  }

  function parseSharedLink(value) {
    let url;
    try { url = new URL(String(value || ""), location.href); }
    catch (_) { return null; }

    const sharerName = cleanName(url.searchParams.get("by"));
    if (!sharerName) return null;
    const sharerAvatar = cleanAvatar(url.searchParams.get("byAvatar"));

    const message = cleanMessage(url.searchParams.get("dm_note"));
    let type = "";
    let contentId = "";
    if (url.searchParams.has("post")) {
      type = "post";
      contentId = url.searchParams.get("post") || "";
    } else if (url.searchParams.has("collection")) {
      type = "collection";
      contentId = url.searchParams.get("collection") || "";
    } else if (url.searchParams.has("notification")) {
      type = "notification";
      contentId = url.searchParams.get("notification") || "";
    } else if (url.searchParams.has("short")) {
      type = "post";
      contentId = url.searchParams.get("short") || "";
    } else if (url.searchParams.has("video")) {
      type = "post";
      contentId = url.searchParams.get("video") || "";
    } else if (url.pathname.toLowerCase().endsWith("/media-short-player.html") && url.searchParams.has("id")) {
      type = "post";
      contentId = url.searchParams.get("id") || "";
    } else if (url.searchParams.has("loc")) {
      type = "location";
      contentId = url.searchParams.get("loc") || "";
    } else if (url.searchParams.has("profile")) {
      type = "profile";
      contentId = url.searchParams.get("profile") || "";
    } else if (url.searchParams.has("server")) {
      type = "invite";
      contentId = url.searchParams.get("server") || "";
    }
    if (!type || !contentId) return null;

    url.searchParams.delete("by");
    url.searchParams.delete("byAvatar");
    url.searchParams.delete("dm_note");
    return {
      sharerName,
      sharerAvatar,
      sharerKey: sharerName.toLocaleLowerCase(),
      type,
      contentId: String(contentId).slice(0, 4096),
      message,
      href: url.pathname + url.search + url.hash
    };
  }

  function record(value = location.href, openedAt = Date.now(), storage = localStorage) {
    const shared = parseSharedLink(value);
    if (!shared) return null;

    const data = readStore(storage);
    const baseKey = shared.sharerKey + "|" + shared.type + "|" + shared.contentId;
    const key = shared.message ? baseKey + "|note:" + encodeURIComponent(shared.message) : baseKey;
    let item = data.items.find(entry => entry.key === key);
    if (item) {
      item.lastOpened = Number(openedAt) || Date.now();
      item.openCount = (Number(item.openCount) || 1) + 1;
      item.sharerName = shared.sharerName;
      if (shared.sharerAvatar) item.sharerAvatar = shared.sharerAvatar;
      item.message = shared.message;
      item.href = shared.href;
    } else {
      item = {
        key,
        sharerName: shared.sharerName,
        sharerAvatar: shared.sharerAvatar,
        sharerKey: shared.sharerKey,
        type: shared.type,
        contentId: shared.contentId,
        message: shared.message,
        href: shared.href,
        firstOpened: Number(openedAt) || Date.now(),
        lastOpened: Number(openedAt) || Date.now(),
        openCount: 1
      };
      data.items.push(item);
    }
    writeStore(data, storage);
    return { ...item };
  }

  function getConversation(name, storage = localStorage) {
    const key = cleanName(name).toLocaleLowerCase();
    return readStore(storage).items
      .filter(item => item.sharerKey === key)
      .sort((a, b) => Number(b.lastOpened) - Number(a.lastOpened))
      .map(item => ({ ...item }));
  }

  function list(storage = localStorage) {
    const groups = new Map();
    readStore(storage).items.forEach(item => {
      let group = groups.get(item.sharerKey);
      if (!group) {
        group = { name: item.sharerName, avatar: item.sharerAvatar || "", key: item.sharerKey, count: 0, opens: 0, lastOpened: 0 };
        groups.set(item.sharerKey, group);
      }
      group.count += 1;
      group.opens += Number(item.openCount) || 1;
      const itemLastOpened = Number(item.lastOpened) || 0;
      if (itemLastOpened >= group.lastOpened) {
        group.name = item.sharerName;
        if (item.sharerAvatar) group.avatar = item.sharerAvatar;
      }
      group.lastOpened = Math.max(group.lastOpened, itemLastOpened);
    });
    return Array.from(groups.values()).sort((a, b) => b.lastOpened - a.lastOpened);
  }

  function clear(storage = localStorage) {
    try { storage.removeItem(STORAGE_KEY); return true; }
    catch (_) { return false; }
  }

  function removeMessageFromAddressBar() {
    try {
      const url = new URL(location.href);
      if (!url.searchParams.has("dm_note")) return;
      url.searchParams.delete("dm_note");
      if (typeof history !== "undefined" && history && typeof history.replaceState === "function") {
        history.replaceState(history.state || null, "", url.pathname + url.search + url.hash);
      }
    } catch (_) {}
  }

  window.Sho1re1LocalShareActivity = { record, list, getConversation, clear, storageKey: STORAGE_KEY };
  record(location.href);
  removeMessageFromAddressBar();
})();
