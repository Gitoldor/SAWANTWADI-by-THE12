/* Local Dots activity: one IndexedDB store, with each transaction payload encoded before storage. */
(() => {
  "use strict";
  const DB_NAME = "sho1re1_dots_activity";
  const DB_VERSION = 1;
  const STORE = "records";
  const MASK = "sw12-local-dots-record-v1";
  let dbPromise;

  function encode(value) {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    const key = new TextEncoder().encode(MASK);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i] ^ key[i % key.length]);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }
  function decode(value) {
    const raw = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(raw + "=".repeat((4 - raw.length % 4) % 4));
    const key = new TextEncoder().encode(MASK);
    const bytes = Uint8Array.from(binary, (ch, i) => ch.charCodeAt(0) ^ key[i % key.length]);
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) return reject(new Error("IndexedDB is unavailable."));
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: "id" });
          store.createIndex("email", "email", { unique: false });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open local Dots storage."));
      request.onblocked = () => reject(new Error("Local Dots storage is busy."));
    });
    return dbPromise;
  }
  function hash(value) {
    let h = 2166136261;
    for (let i = 0; i < value.length; i++) { h ^= value.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }
  function normalize(item) {
    return {
      delta: Number(item && item.delta) || 0,
      kind: String(item && item.kind || ""),
      note: String(item && item.note || "Dots activity").slice(0, 240),
      createdAt: Number(item && (item.createdAt || item.created_at)) || Date.now()
    };
  }
  async function save(emailValue, items) {
    const email = String(emailValue || "").trim().toLowerCase();
    if (!email || !Array.isArray(items) || !items.length) return 0;
    const db = await openDB();
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const occurrences = new Map();
    let saved = 0;
    for (const source of items) {
      const item = normalize(source);
      const signature = [email, item.kind, item.delta, item.note, item.createdAt].join("|");
      const occurrence = occurrences.get(signature) || 0;
      occurrences.set(signature, occurrence + 1);
      const suppliedId = String(source && (source.id || source.transactionId || source.transferId) || "");
      const id = email + "|" + (suppliedId ? hash(suppliedId) : hash(signature + "|" + occurrence));
      store.put({ id, email, createdAt: item.createdAt, encoded: encode(item) });
      saved++;
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error("Could not save local Dots activity."));
      tx.onabort = () => reject(tx.error || new Error("Local Dots save was cancelled."));
    });
    window.dispatchEvent(new CustomEvent("sho1re1:dots-activity-updated", { detail: { email } }));
    return saved;
  }
  async function read(emailValue) {
    const email = String(emailValue || "").trim().toLowerCase();
    if (!email) return [];
    // One-time import of activity saved by the previous localStorage version.
    try {
      const marker = "sho1re1_dots_activity_migrated_v1:" + email;
      if (localStorage.getItem(marker) !== "1") {
        localStorage.setItem(marker, "1");
        const legacy = JSON.parse(localStorage.getItem("sho1re1_dots_activity_v1:" + email) || "null");
        if (legacy && Array.isArray(legacy.transactions) && legacy.transactions.length) {
          await save(email, legacy.transactions);
        }
      }
    } catch (_) {}
    const db = await openDB();
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).index("email").getAll(IDBKeyRange.only(email));
    const rows = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error("Could not read local Dots activity."));
    });
    return rows.map(row => {
      try { return { ...decode(row.encoded), createdAt: row.createdAt }; }
      catch (_) { return null; }
    }).filter(Boolean).sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
  }
  window.Sho1re1DotsActivity = { save, read, databaseName: DB_NAME };
})();