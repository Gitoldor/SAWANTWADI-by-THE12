
  /* MATCHING MAP DB CONFIG */
  const DB_NAME = 'Sho1re1DB_v4';
  const STORE_PLACES = 'saved_places';
  const STORE_FOLDERS = 'custom_folders';
  let db = null;

  let allSavedPlaces = [];
  let allFolders = [];
  let currentEditingFolder = null;
  let activeCoverBase64 = '';
  let maxCloudItems = [];
  let maxCloudEnabled = false;

  // Open IndexedDB Connection
  function initDB() {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = (e) => {
      const dbInstance = e.target.result;
      if (!dbInstance.objectStoreNames.contains(STORE_PLACES)) {
        dbInstance.createObjectStore(STORE_PLACES, { keyPath: 'id' });
      }
      if (!dbInstance.objectStoreNames.contains(STORE_FOLDERS)) {
        dbInstance.createObjectStore(STORE_FOLDERS, { keyPath: 'name' });
      }
    };

    request.onsuccess = (e) => {
      db = e.target.result;
      loadDataFromDB();
    };

    request.onerror = (e) => {
      console.error("Database connection error:", e.target.error);
    };
  }

  // Load Saved Places & Custom Folders
  function loadDataFromDB() {
    if (!db) return;

    const tx = db.transaction([STORE_PLACES, STORE_FOLDERS], 'readwrite');
    const placeStore = tx.objectStore(STORE_PLACES);
    const folderStore = tx.objectStore(STORE_FOLDERS);

    const placesReq = placeStore.getAll();
    const foldersReq = folderStore.getAll();
    let liveIds = null;

    // Places and media share the same saved_places store.
    // Include posts, reels and long-form media or this page would delete valid media saves.
    if (Array.isArray(window.Sho1re1Places)) {
      const liveItems = window.Sho1re1Places.slice();
      if (typeof window.Sho1re1GetMediaItems === 'function') {
        liveItems.push(...window.Sho1re1GetMediaItems());
      }
      liveIds = new Set(liveItems.filter(post => post && post.id != null).map(post => String(post.id)));
    }

    placesReq.onsuccess = () => {
      const stored = placesReq.result || [];
      if (liveIds) {
        stored.forEach(place => {
          if (!liveIds.has(String(place.id))) {
            placeStore.delete(place.id);
          }
        });
        allSavedPlaces = stored.filter(place => liveIds.has(String(place.id)));
      } else {
        // If the source list failed to load, keep saved data rather than deleting it.
        allSavedPlaces = stored;
      }
    };

    tx.oncomplete = () => {
      allFolders = foldersReq.result || [];

      if (!allFolders.some(f => f.name === 'Default')) {
        allFolders.unshift({ name: 'Default', cover: '' });
      }

      renderFolderGrid();
      loadMaxCloudFolder();
    };
  }

  async function loadMaxCloudFolder() {
    if (!window.Sho1re1CloudSaves) return;
    try {
      const ids = await window.Sho1re1CloudSaves.list();
      const wanted = new Set(ids.map(String));
      const liveItems = (window.Sho1re1Places || []).slice();
      if (typeof window.Sho1re1GetMediaItems === 'function') {
        liveItems.push(...window.Sho1re1GetMediaItems());
      }
      maxCloudItems = liveItems.filter(item => item && wanted.has(String(item.id)));
      maxCloudEnabled = true;
      renderFolderGrid();
    } catch (error) {
      maxCloudEnabled = false;
      if (error && error.status !== 401 && error.status !== 403) {
        console.warn('MAX Cloud Saves could not be loaded:', error.message || error);
      }
      renderFolderGrid();
    }
  }

  // Render 2x2 Folder Grid
  function renderFolderGrid() {
    const grid = document.getElementById('foldersGrid');
    grid.innerHTML = '';

    if (maxCloudEnabled) {
      const cloudCard = document.createElement('div');
      cloudCard.className = 'folder-card';
      cloudCard.onclick = () => openFolder('MAX Cloud Saves', maxCloudItems);
      const cover = maxCloudItems[0] && maxCloudItems[0].image
        ? '<img src="' + maxCloudItems[0].image + '" class="folder-card-bg" alt="" loading="lazy" decoding="async" />'
        : '';
      cloudCard.innerHTML = cover + `
        <div class="folder-card-content">
          <div class="folder-card-top">
            <div class="folder-card-icon"><svg viewBox="0 0 24 24"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v3h16v-3"/></svg></div>
          </div>
          <div class="folder-card-info">
            <div class="folder-card-name">MAX Cloud Saves</div>
            <div class="folder-card-count">${maxCloudItems.length} saved ${maxCloudItems.length === 1 ? 'post' : 'posts'} · synced to your Gmail</div>
          </div>
        </div>`;
      grid.appendChild(cloudCard);
    }

    allFolders.forEach(folderObj => {
      const matchingItems = allSavedPlaces.filter(place => 
        place.folders && place.folders.includes(folderObj.name)
      );

      const card = document.createElement('div');
      card.className = 'folder-card';
      card.onclick = () => openFolder(folderObj.name, matchingItems);

      const coverUrl = folderObj.cover || (matchingItems[0] ? matchingItems[0].image : '');
      const bgImgHTML = coverUrl ? `<img src="${coverUrl}" class="folder-card-bg" alt="" loading="lazy" decoding="async" />` : '';

      card.innerHTML = `
        ${bgImgHTML}
        <div class="folder-card-content">
          <div class="folder-card-top">
            <div class="folder-card-icon">
              <svg viewBox="0 0 24 24"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>
            </div>
            <button class="edit-folder-btn" onclick="event.stopPropagation(); openFolderModal('${folderObj.name}')">
              <svg viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
          </div>
          <div class="folder-card-info">
            <div class="folder-card-name">${folderObj.name}</div>
            <div class="folder-card-count">${matchingItems.length} ${matchingItems.length === 1 ? 'item' : 'items'}</div>
          </div>
        </div>
      `;
      grid.appendChild(card);
    });
  }

  let currentFolderName = null;
  let currentFolderItems = [];
  let sharedCollectionMode = false;

  // Create a portable link containing post IDs, not local IndexedDB data.
  // Anyone opening it resolves those IDs against the current public app.js dataset.
  async function shareCurrentFolder() {
    if (!currentFolderName || !currentFolderItems.length) {
      alert('This collection has no posts to share yet.');
      return;
    }

    const shareComposer = window.Sho1re1ShareMessage;
    const customMessage = shareComposer ? await shareComposer.ask() : "";
    if (customMessage === null) return;

    const payload = {
      v: 1,
      title: currentFolderName,
      ids: currentFolderItems.map(place => String(place.id))
    };
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))))
      .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '');
    const url = new URL('index.html', window.location.href);
    url.search = '';
    url.searchParams.set('collection', encoded);
    const sharedBy = window.Sho1re1SharedBy && window.Sho1re1SharedBy.getName
      ? window.Sho1re1SharedBy.getName()
      : '';
    if (sharedBy) url.searchParams.set('by', sharedBy);
    const sharedAvatar = window.Sho1re1SharedBy && window.Sho1re1SharedBy.getPicture
      ? window.Sho1re1SharedBy.getPicture()
      : '';
    if (sharedBy && sharedAvatar) url.searchParams.set('byAvatar', sharedAvatar);
    const shareUrl = shareComposer
      ? shareComposer.decorateUrl(url.toString(), customMessage)
      : url.toString();

    if (navigator.share) {
      navigator.share({ title: currentFolderName + ' · Sho1re1', text: 'Check out this Sho1re1 collection', url: shareUrl })
        .catch(error => {
          if (error && error.name !== 'AbortError') copyCollectionLink(shareUrl);
        });
    } else {
      copyCollectionLink(shareUrl);
    }
  }

  function copyCollectionLink(url) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        () => alert('Collection link copied!'),
        () => prompt('Copy your collection link:', url)
      );
    } else {
      prompt('Copy your collection link:', url);
    }
  }

  function loadSharedCollection() {
    const encoded = new URLSearchParams(window.location.search).get('collection');
    if (!encoded || !Array.isArray(window.Sho1re1Places)) return false;

    try {
      const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
      const json = decodeURIComponent(escape(atob(normalized)));
      const payload = JSON.parse(json);
      if (!payload || payload.v !== 1 || !Array.isArray(payload.ids)) throw new Error('Invalid collection');

      const wanted = new Set(payload.ids.map(String));
      const liveItems = window.Sho1re1Places.slice();
      if (typeof window.Sho1re1GetMediaItems === 'function') {
        liveItems.push(...window.Sho1re1GetMediaItems());
      }
      const items = liveItems.filter(item => item && wanted.has(String(item.id)));
      sharedCollectionMode = true;
      document.getElementById('foldersGrid').style.display = 'none';
      document.getElementById('actionBtn').style.display = 'none';
      document.getElementById('shareFolderBtn').style.display = 'none';
      document.getElementById('pageTitle').innerText = payload.title || 'Shared Collection';
      document.getElementById('backBtn').onclick = () => {
        window.location.href = 'saved.html';
      };
      openFolder(payload.title || 'Shared Collection', items);
      return true;
    } catch (error) {
      console.warn('Shared collection link is invalid:', error);
      document.getElementById('pageTitle').innerText = 'Collection unavailable';
      document.getElementById('foldersGrid').style.display = 'none';
      document.getElementById('postsFeed').style.display = 'grid';
      document.getElementById('postsFeed').innerHTML = '<div class="empty-state">This collection link is invalid or outdated.</div>';
      document.getElementById('actionBtn').style.display = 'none';
      return true;
    }
  }

  // Open Selected Folder & Render 2x2 Full Image Posts
  function openFolder(folderName, items) {
    currentFolderName = folderName;
    currentFolderItems = items.slice();
    document.getElementById('shareFolderBtn').style.display =
      (!sharedCollectionMode && items.length) ? 'inline-block' : 'none';
    document.getElementById('foldersGrid').style.display = 'none';
    document.getElementById('postsFeed').style.display = 'grid';
    document.getElementById('actionBtn').style.display = 'none';
    document.getElementById('pageTitle').innerText = folderName;

    const feed = document.getElementById('postsFeed');
    feed.innerHTML = '';

    if (items.length === 0) {
      feed.innerHTML = '<div class="empty-state">No saved items in this folder.</div>';
      return;
    }

    items.forEach(place => {
      const card = document.createElement('div');
      card.className = 'place-card-full';
      
      const imgHTML = place.image ? `<img src="${place.image}" alt="${place.title || place.name || 'Place'}" loading="lazy" decoding="async" />` : '';
      const typeHTML = place.type ? `<div class="place-type-overlay">${place.type}</div>` : '';

      card.innerHTML = `
        ${imgHTML}
        <div class="place-overlay-info">
          <div class="place-title-overlay">${place.title || place.name || place.id || 'Saved Place'}</div>
          ${typeHTML}
        </div>
      `;
      if (folderName === 'MAX Cloud Saves') {
        if (place.link) {
          card.style.cursor = 'pointer';
          card.onclick = () => { window.location.href = place.link; };
        }
        const remove = document.createElement('button');
        remove.className = 'cloud-remove-btn';
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.style.cssText = 'position:absolute;top:10px;right:10px;z-index:4;border:0;border-radius:999px;padding:7px 11px;background:rgba(255,255,255,.94);color:#111;font:700 11px Inter,sans-serif;';
        remove.onclick = async (event) => {
          event.stopPropagation();
          try {
            await window.Sho1re1CloudSaves.remove(String(place.id));
            maxCloudItems = maxCloudItems.filter(item => String(item.id) !== String(place.id));
            openFolder('MAX Cloud Saves', maxCloudItems);
          } catch (error) {
            alert(error.message || 'Could not remove this cloud save.');
          }
        };
        card.appendChild(remove);
      }
      feed.appendChild(card);
    });
  }

  // Handle Local File Selection & Convert to Base64
  function handleImageSelection(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      activeCoverBase64 = e.target.result;
      const preview = document.getElementById('uploadPreview');
      preview.src = activeCoverBase64;
      preview.style.display = 'block';
      document.getElementById('uploadText').style.display = 'none';
    };
    reader.readAsDataURL(file);
  }

  // Modal Functions for Creating/Editing Folders
  function openFolderModal(folderName = null) {
    currentEditingFolder = folderName;
    const modal = document.getElementById('folderModal');
    const heading = document.getElementById('modalHeading');
    const nameInput = document.getElementById('modalFolderName');
    const preview = document.getElementById('uploadPreview');
    const uploadText = document.getElementById('uploadText');

    document.getElementById('coverFileInput').value = '';

    if (folderName) {
      const folderObj = allFolders.find(f => f.name === folderName);
      heading.innerText = 'Edit Folder';
      nameInput.value = folderObj ? folderObj.name : folderName;
      activeCoverBase64 = folderObj ? (folderObj.cover || '') : '';
    } else {
      heading.innerText = 'New Folder';
      nameInput.value = '';
      activeCoverBase64 = '';
    }

    if (activeCoverBase64) {
      preview.src = activeCoverBase64;
      preview.style.display = 'block';
      uploadText.style.display = 'none';
    } else {
      preview.style.display = 'none';
      uploadText.style.display = 'block';
    }

    modal.style.display = 'flex';
  }

  function closeFolderModal() {
    document.getElementById('folderModal').style.display = 'none';
  }

  function saveFolderModal() {
    const nameInput = document.getElementById('modalFolderName').value.trim();

    if (!nameInput) return;

    if (db) {
      const tx = db.transaction(STORE_FOLDERS, 'readwrite');
      const store = tx.objectStore(STORE_FOLDERS);

      if (currentEditingFolder && currentEditingFolder !== nameInput) {
        store.delete(currentEditingFolder);
      }

      store.put({
        name: nameInput,
        cover: activeCoverBase64
      });

      tx.oncomplete = () => {
        closeFolderModal();
        loadDataFromDB();
      };
    }
  }

  // Smart back navigation handler
  function handleBackNavigation() {
    const postsFeed = document.getElementById('postsFeed');
    if (postsFeed.style.display === 'grid') {
      showFolderGrid();
    } else {
      window.location.href = 'index.html';
    }
  }

  // Return to 2x2 Folder View
  function showFolderGrid() {
    document.getElementById('postsFeed').style.display = 'none';
    document.getElementById('foldersGrid').style.display = 'grid';
    document.getElementById('actionBtn').style.display = 'block';
    document.getElementById('pageTitle').innerText = 'Saved';
    loadDataFromDB();
  }

  // Initialize shared links without touching the viewer's private IndexedDB.
  // Normal saved collections continue to load from the owner's local database.
  window.addEventListener('DOMContentLoaded', () => {
    Promise.resolve(window.Sho1re1DataReady).then(() => {
      if (!loadSharedCollection()) initDB();
    });
  });
