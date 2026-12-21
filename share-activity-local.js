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
    return String(value || "")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 180);
  }

  function cleanAvatar(value) {
    try {
      const url = new URL(String(value || ""));
      return url.protocol === "https:" && url.href.length <= 2048 ? url.href : "";
    } catch (_) {
      return "";
    }
  }


  function cleanLocationCoordinates(value) {
    const parts = String(value || "").split(",");
    if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) return "";
    const lat = Number(parts[0]);
    const lng = Number(parts[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) ||
        Math.abs(lat) > 90 || Math.abs(lng) > 180) return "";
    return lat.toFixed(6) + "," + lng.toFixed(6);
  }

  function cleanLocationTitle(value) {
    return String(value || "").split("").filter(character => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    }).join("").trim().slice(0, 70);
  }

  function cleanMediaUrl(value) {
    try {
      const url = new URL(String(value || ""));
      return (url.protocol === "https:" || url.protocol === "http:") && url.href.length <= 2048
        ? url.href : "";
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
    const note = String(url.searchParams.get("note") || "")
      .replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180);
    const message = cleanMessage(url.searchParams.get("message"));
    const locationCoordinates = cleanLocationCoordinates(url.searchParams.get("loc"));
    const locationTitle = cleanLocationTitle(url.searchParams.get("t"));
    const locationImage = cleanMediaUrl(url.searchParams.get("i"));
    const locationVideo = cleanMediaUrl(url.searchParams.get("v"));

    let type = "";
    let contentId = "";
    if (locationCoordinates) {
      type = "location";
      contentId = locationCoordinates;
    } else if (url.searchParams.has("post")) {
      type = "post";
      contentId = url.searchParams.get("post") || "";
    } else if (url.searchParams.has("collection")) {
      type = "collection";
      contentId = url.searchParams.get("collection") || "";
    } else if (url.searchParams.has("notification")) {
      type = "notification";
      contentId = url.searchParams.get("notification") || "";
    } else if (message) {
      type = "message";
      contentId = message;
    }
    if (!type || !contentId) return null;

    url.searchParams.delete("by");
    url.searchParams.delete("byAvatar");
    url.searchParams.delete("note");
    url.searchParams.delete("message");
    if (type === "location") {
      url.searchParams.delete("post");
      url.searchParams.delete("collection");
      url.searchParams.delete("notification");
    }
    return {
      sharerName,
      note,
      message,
      locationTitle,
      locationImage,
      locationVideo,
      sharerAvatar,
      sharerKey: sharerName.toLocaleLowerCase(),
      type,
      contentId: String(contentId).slice(0, 4096),
      href: url.pathname + url.search + url.hash
    };
  }

  function record(value = location.href, openedAt = Date.now(), storage = localStorage) {
    const shared = parseSharedLink(value);
    if (!shared) return null;

    const data = readStore(storage);
    const key = shared.sharerKey + "|" + shared.type + "|" + shared.contentId;
    let item = data.items.find(entry => entry.key === key);
    if (item) {
      item.lastOpened = Number(openedAt) || Date.now();
      item.openCount = (Number(item.openCount) || 1) + 1;
      item.sharerName = shared.sharerName;
      if (shared.sharerAvatar) item.sharerAvatar = shared.sharerAvatar;
      item.note = shared.note;
      item.message = shared.message;
      item.locationTitle = shared.locationTitle;
      item.locationImage = shared.locationImage;
      item.locationVideo = shared.locationVideo;
      item.href = shared.href;
    } else {
      item = {
        key,
        sharerName: shared.sharerName,
        sharerAvatar: shared.sharerAvatar,
        note: shared.note,
        message: shared.message,
        locationTitle: shared.locationTitle,
        locationImage: shared.locationImage,
        locationVideo: shared.locationVideo,
        sharerKey: shared.sharerKey,
        type: shared.type,
        contentId: shared.contentId,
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

  function getConversationState(name, storage = localStorage) {
    const key = cleanName(name).toLocaleLowerCase();
    const data = readStore(storage);
    const states = data.conversationStates && typeof data.conversationStates === "object"
      ? data.conversationStates : {};
    const state = states[key] && typeof states[key] === "object" ? states[key] : {};
    return {
      lastViewedAt: Number(state.lastViewedAt) || 0,
      lastViewedItemKey: String(state.lastViewedItemKey || "")
    };
  }

  function setConversationState(name, state, storage = localStorage) {
    const key = cleanName(name).toLocaleLowerCase();
    if (!key) return false;
    const data = readStore(storage);
    if (!data.conversationStates || typeof data.conversationStates !== "object") {
      data.conversationStates = {};
    }
    data.conversationStates[key] = {
      lastViewedAt: Math.max(0, Number(state && state.lastViewedAt) || 0),
      lastViewedItemKey: String(state && state.lastViewedItemKey || "").slice(0, 512)
    };
    return writeStore(data, storage);
  }

  function clear(storage = localStorage) {
    try { storage.removeItem(STORAGE_KEY); return true; }
    catch (_) { return false; }
  }

  window.Sho1re1LocalShareActivity = { record, list, getConversation, getConversationState, setConversationState, clear, storageKey: STORAGE_KEY };
  record(location.href);
})();
