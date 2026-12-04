
    document.addEventListener("DOMContentLoaded", async () => {
      await window.Sho1re1MediaReady;
      const feed = document.getElementById("history-feed");

      // Extract YouTube Thumbnail from URL
      function getThumbnailFromUrl(urlString, preferredThumbnail) {
        if (preferredThumbnail) return preferredThumbnail;
        if (!urlString) return 'https://picsum.photos/400/225';
        try {
          const url = new URL(urlString, window.location.href);
          const host = url.hostname.replace(/^www\./, '').toLowerCase();
          let id = '';
          if (host === 'youtu.be') id = url.pathname.split('/').filter(Boolean)[0] || '';
          else if (host.endsWith('youtube.com') || host === 'youtube-nocookie.com') {
            id = url.searchParams.get('v') || '';
            if (!id) {
              const parts = url.pathname.split('/').filter(Boolean);
              const marker = parts.findIndex(part => ['shorts', 'embed', 'live'].includes(part));
              if (marker >= 0) id = parts[marker + 1] || '';
            }
          }
          if (id) return `https://img.youtube.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
        } catch (_) {}
        return 'https://picsum.photos/400/225';
      }

      // Read IndexedDB helper
      function fetchViewedLogs() {
        return new Promise((resolve) => {
          const request = indexedDB.open("AnalyticsDB", 4);
          
          request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains("interactions")) {
              db.createObjectStore("interactions", { keyPath: "id", autoIncrement: true });
            }
            if (!db.objectStoreNames.contains("bookmarks")) {
              db.createObjectStore("bookmarks", { keyPath: "mediaId" });
            }
          };

          request.onsuccess = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains("interactions")) {
              resolve([]);
              return;
            }
            const tx = db.transaction("interactions", "readonly");
            const store = tx.objectStore("interactions");
            const getAll = store.getAll();

            getAll.onsuccess = () => {
              // Filter only 'view' interaction records
              const views = getAll.result.filter(record => {
                const type = String(record.type || '').toLowerCase();
                // Home and Playlists record card activations as "click";
                // Shorts players record actual impressions as "view".
                return type === 'view' || type === 'click';
              });
              resolve(views);
            };
            getAll.onerror = () => resolve([]);
          };

          request.onerror = () => resolve([]);
        });
      }

      async function fetchSavedBookmarkIds() {
        return new Promise(resolve => {
          const request = indexedDB.open("AnalyticsDB", 4);
          request.onsuccess = event => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains("bookmarks")) {
              db.close();
              resolve([]);
              return;
            }
            const tx = db.transaction("bookmarks", "readonly");
            const getAll = tx.objectStore("bookmarks").getAll();
            getAll.onsuccess = () => {
              resolve((getAll.result || []).map(row => String(row.mediaId)));
              db.close();
            };
            getAll.onerror = () => { resolve([]); db.close(); };
          };
          request.onerror = () => resolve([]);
        });
      }

      async function toggleHistoryBookmark(mediaId) {
        return new Promise((resolve, reject) => {
          const request = indexedDB.open("AnalyticsDB", 4);
          request.onsuccess = event => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains("bookmarks")) {
              db.close();
              reject(new Error("Bookmarks store is unavailable."));
              return;
            }
            const tx = db.transaction("bookmarks", "readwrite");
            const store = tx.objectStore("bookmarks");
            const check = store.get(String(mediaId));
            let saved = false;
            check.onsuccess = () => {
              if (check.result) {
                store.delete(String(mediaId));
                saved = false;
              } else {
                store.put({ mediaId: String(mediaId), timestamp: new Date().toISOString() });
                saved = true;
              }
            };
            tx.oncomplete = () => { db.close(); resolve(saved); };
            tx.onerror = () => { db.close(); reject(tx.error || new Error("Could not save bookmark.")); };
            tx.onabort = () => { db.close(); reject(tx.error || new Error("Bookmark update was cancelled.")); };
          };
          request.onerror = () => reject(request.error || new Error("Could not open bookmarks."));
        });
      }

      let savedIds = new Set();

      function createVideoCard(item) {
        const isSaved = savedIds.has(String(item.id));
        const card = document.createElement('div');
        card.className = 'video-card';
        card.innerHTML = `
          <div class="video-thumbnail-box" style="background-image: url('${getThumbnailFromUrl(item.url, item.thumbnail)}')">
            <button class="save-btn ${isSaved ? 'saved' : ''}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2">
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
              </svg>
            </button>
          </div>
          <div class="video-meta">
            <div class="channel-avatar" style="background-image: url('${item.creatorAvatar || 'https://picsum.photos/40/40'}')"></div>
            <div class="video-details">
              <span class="video-title">${item.title}</span>
              <span class="video-subtext">${item.creator} • Viewed in History</span>
            </div>
          </div>
        `;

        const saveButton = card.querySelector(".save-btn");
        if (saveButton) {
          saveButton.addEventListener("click", async event => {
            event.preventDefault();
            event.stopPropagation();
            try {
              const saved = await toggleHistoryBookmark(item.id);
              if (saved) savedIds.add(String(item.id));
              else savedIds.delete(String(item.id));
              saveButton.classList.toggle("saved", saved);
              const svg = saveButton.querySelector("svg");
              if (svg) svg.setAttribute("fill", saved ? "currentColor" : "none");
            } catch (error) {
              console.warn("[Media History] Could not update bookmark:", error);
            }
          });
        }

        card.addEventListener("click", event => {
          if (event.target.closest(".save-btn")) return;
          if (item.url) window.location.href = item.url;
        });

        return card;
      }

      function createShortsGridSection(shortsChunk) {
        const section = document.createElement('div');
        section.innerHTML = `
          <div class="shorts-section-title">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="#FF0000"><path d="M17.77 10.32l-1.2-.5L18 8.6a3.6 3.6 0 00-1.87-6.75 3.58 3.58 0 00-1.63.4l-6.8 3.88a3.6 3.6 0 001.27 6.75l1.2.5L8 14.6a3.6 3.6 0 001.87 6.75c.56 0 1.1-.14 1.63-.4l6.8-3.88a3.6 3.6 0 00-1.27-6.75z"/></svg>
            <span>Shorts History</span>
          </div>
        `;

        const grid = document.createElement('div');
        grid.className = 'shorts-grid';

        shortsChunk.forEach(item => {
          const shortCard = document.createElement('a');
          shortCard.href = `media-short-player.html?id=${encodeURIComponent(item.id)}`;
          shortCard.className = 'short-card';
          shortCard.style.backgroundImage = `url('${getThumbnailFromUrl(item.url, item.thumbnail)}')`;
          shortCard.innerHTML = `<div class="card-bottom">${item.title}</div>`;
          grid.appendChild(shortCard);
        });

        section.appendChild(grid);
        return section;
      }

      // Fetch logs and render views
      const [viewLogs, bookmarkIds] = await Promise.all([
        fetchViewedLogs(),
        fetchSavedBookmarkIds()
      ]);
      savedIds = new Set(bookmarkIds);

      if (!viewLogs.length) {
        feed.innerHTML = `
          <div class="empty-state">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
            <p>No watch history found yet.</p>
          </div>
        `;
        return;
      }

      // Map unique media objects maintaining reverse chronological order
      const visitedMediaIds = [...new Set(viewLogs.map(log => log.mediaId || log.targetId || log.id).reverse())];
      const viewedItems = visitedMediaIds
        .map(id => mediaData.find(m => String(m.id) === String(id)))
        .filter(Boolean);

      const videos = viewedItems.filter(item => item.type === "video");
      const shorts = viewedItems.filter(item => item.type === "shorts");

      // Render items in homepage layout style
      videos.forEach(video => {
        feed.appendChild(createVideoCard(video));
      });

      if (shorts.length > 0) {
        feed.appendChild(createShortsGridSection(shorts));
      }
    });
  