
let resolveCardActionsReady;
window.Sho1re1CardActionsReady = new Promise(resolve => {
  resolveCardActionsReady = resolve;
});

/* =========================
FLOATING SAVE BUTTON (CLICK & LONG-CLICK)
========================= */
let savedBtnTimer = null;
let savedBtnLongPress = false;

savedFilterBtn.addEventListener('pointerdown', () => {
  savedBtnLongPress = false;
  savedBtnTimer = setTimeout(() => {
    savedBtnLongPress = true;
    openFolderPage(true);
  }, 450);
});

savedFilterBtn.addEventListener('pointerup', () => clearTimeout(savedBtnTimer));
savedFilterBtn.addEventListener('pointercancel', () => clearTimeout(savedBtnTimer));

savedFilterBtn.onclick = () => {
  if (savedBtnLongPress) return;
  
  if (showOnlySaved && selectedViewFolder === 'Default') {
    showOnlySaved = false;
    selectedViewFolder = 'ALL';
    savedFilterBtn.classList.remove('active');
  } else {
    showOnlySaved = true;
    selectedViewFolder = 'Default';
    savedFilterBtn.classList.add('active');
  }
  applyFilters();
};

/* =========================
CARD SAVE INTERACTIONS
========================= */
let cloudSavedIds = new Set();
let maxCloudSaveActive = false;
let maxCloudSaveInitPromise = Promise.resolve();

async function loadMaxCloudSavedPosts() {
  // This function is called by an inline script while the document is still parsing.
  // Deferred scripts (google-login.js and cloud-saves.js) execute only after parsing.
  // Wait for DOMContentLoaded so the MAX cloud module and auth module are available.
  if (!window.Sho1re1CloudSaves && document.readyState === 'loading') {
    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  }
  if (!window.Sho1re1CloudSaves) {
    console.error('MAX Cloud Saves module did not load; refusing to fall back silently.');
    return;
  }
  try {
    const ids = await window.Sho1re1CloudSaves.list();
    maxCloudSaveActive = true;
    cloudSavedIds = new Set(ids.map(String));
    const liveById = new Map(rawPlaces.map(item => [String(item.id), item]));
    cloudSavedIds.forEach(id => {
      const place = liveById.get(id);
      if (!place) return;
      const existing = savedPlacesMap.get(place.id);
      savedPlacesMap.set(place.id, {
        place: place,
        folders: existing && existing.folders ? existing.folders : ['Default'],
        cloud: true
      });
    });
  } catch (error) {
    maxCloudSaveActive = false;
    if (error && error.status !== 401 && error.status !== 403) {
      console.warn('MAX Cloud Saves could not be loaded:', error.message || error);
    }
  }
}

function setupCardSave(btn, place) {
  let timer = null;
  let isLongPress = false;
  let busy = false;
  btn.setAttribute('aria-pressed', String(btn.classList.contains('is-saved')));

  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    isLongPress = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      isLongPress = true;
      openFolderPage(false, place);
    }, 450);
  });

  const cancelLongPress = (e) => {
    if (e) e.stopPropagation();
    clearTimeout(timer);
    timer = null;
  };
  btn.addEventListener('pointerup', cancelLongPress);
  btn.addEventListener('pointercancel', cancelLongPress);
  btn.addEventListener('pointerleave', cancelLongPress);

  btn.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isLongPress) {
      isLongPress = false;
      return;
    }
    if (busy) return;
    busy = true;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');

    try {
      // Wait for initial local DB reconciliation, but never let a rejected
      // initial cloud lookup disable the ordinary save button.
      try { await maxCloudSaveInitPromise; } catch (initError) {
        console.warn('Cloud save initialisation failed; using local save:', initError);
        maxCloudSaveActive = false;
      }

      const rawId = place && (place.id ?? place.post_id ?? place.postId ?? place.link ?? place.title);
      const id = rawId == null ? '' : String(rawId).trim();
      const existing = savedPlacesMap.get(place.id);

      if (maxCloudSaveActive && window.Sho1re1CloudSaves && id) {
        const localItems = await getSavedPlacesFromDB();
        const localItem = localItems.find(item => String(item.id) === id);
        const isCloudSaved = cloudSavedIds.has(id);
        const isLocallySaved = !!localItem;

        if (isCloudSaved || isLocallySaved) {
          if (isCloudSaved) {
            await window.Sho1re1CloudSaves.remove(id);
            cloudSavedIds.delete(id);
          }
          if (isLocallySaved) await removePlaceFromDB(localItem.id);
          savedPlacesMap.delete(place.id);
          btn.classList.remove('is-saved');
          btn.setAttribute('aria-pressed', 'false');
        } else {
          await window.Sho1re1CloudSaves.save(id);
          cloudSavedIds.add(id);
          savedPlacesMap.set(place.id, { place, folders: ['Default'], cloud: true });
          btn.classList.add('is-saved');
          btn.setAttribute('aria-pressed', 'true');
        }
      } else if (existing) {
        await removePlaceFromDB(place.id);
        savedPlacesMap.delete(place.id);
        btn.classList.remove('is-saved');
        btn.setAttribute('aria-pressed', 'false');
      } else {
        await savePlaceToDB(place, ['Default']);
        savedPlacesMap.set(place.id, { place, folders: ['Default'] });
        btn.classList.add('is-saved');
        btn.setAttribute('aria-pressed', 'true');
      }

      if (showOnlySaved) applyFilters();
    } catch (error) {
      console.error('Save button action failed:', error);
      alert((error && error.message) || 'Could not save this post. Please try again.');
    } finally {
      busy = false;
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
    }
  });
}

// Expose the same save state and long-press/save behavior to the Bento iframe.
// The iframe uses this bridge instead of creating a second save implementation.
window.Sho1re1CardActions = {
  setupSave: setupCardSave,
  isSaved: function (place) {
    return !!place && savedPlacesMap.has(place.id);
  },
  ready: window.Sho1re1CardActionsReady
};

/* =========================
FULL-PAGE FOLDER OVERLAY LOGIC
========================= */
function openFolderPage(viewMode, place = null) {
  isFolderViewMode = viewMode;
  targetSavePlace = place;
  folderPageHeaderTitle.textContent = viewMode ? "Select Folder to View" : "Save to Folders";
  renderFolderGrid();
  folderPageOverlay.classList.add('active');
}

function closeFolderPage() {
  folderPageOverlay.classList.remove('active');
  targetSavePlace = null;
}

folderPageCloseBtn.onclick = closeFolderPage;

function renderFolderGrid() {
  getFoldersFromDB().then(folders => {
    folderGrid.innerHTML = '';
    
    if (isFolderViewMode) {
      const allSavedCount = savedPlacesMap.size;
      const isSelected = selectedViewFolder === 'ALL';
      const allCard = createFolderCardHTML({ name: "All Saved", cover: "" }, allSavedCount, isSelected, true);
      allCard.onclick = () => {
        selectedViewFolder = 'ALL';
        showOnlySaved = true;
        savedFilterBtn.classList.add('active');
        applyFilters();
        closeFolderPage();
      };
      folderGrid.appendChild(allCard);
    }

    folders.forEach(folderObj => {
      let count = 0;
      let isSelected = false;

      savedPlacesMap.forEach(item => {
        if (item.folders && item.folders.includes(folderObj.name)) count++;
      });

      if (isFolderViewMode) {
        isSelected = selectedViewFolder === folderObj.name;
      } else if (targetSavePlace && savedPlacesMap.has(targetSavePlace.id)) {
        const item = savedPlacesMap.get(targetSavePlace.id);
        isSelected = item.folders.includes(folderObj.name);
      }

      const card = createFolderCardHTML(folderObj, count, isSelected, false);

      card.onclick = (e) => {
        if (e.target.closest('.folder-edit-btn')) return;

        if (isFolderViewMode) {
          selectedViewFolder = folderObj.name;
          showOnlySaved = true;
          savedFilterBtn.classList.add('active');
          applyFilters();
          closeFolderPage();
        } else if (targetSavePlace) {
          let currentFolders = savedPlacesMap.has(targetSavePlace.id) ? 
            [...savedPlacesMap.get(targetSavePlace.id).folders] : [];

          if (currentFolders.includes(folderObj.name)) {
            currentFolders = currentFolders.filter(f => f !== folderObj.name);
          } else {
            currentFolders.push(folderObj.name);
          }

          if (currentFolders.length === 0) {
            removePlaceFromDB(targetSavePlace.id).then(() => {
              savedPlacesMap.delete(targetSavePlace.id);
              renderFolderGrid();
              applyFilters();
            });
          } else {
            savePlaceToDB(targetSavePlace, currentFolders).then(() => {
              savedPlacesMap.set(targetSavePlace.id, { place: targetSavePlace, folders: currentFolders });
              renderFolderGrid();
              applyFilters();
            });
          }
        }
      };

      folderGrid.appendChild(card);
    });
  });
}

function createFolderCardHTML(folderObj, count, isSelected, isSpecialAll = false) {
  const card = document.createElement('div');
  card.className = `folder-card ${isSelected ? 'selected' : ''}`;
  
  const coverUrl = folderObj.cover || '';
  const bgImgHTML = coverUrl ? `<img src="${coverUrl}" class="folder-card-bg" alt="" />` : '';

  card.innerHTML = `
    ${bgImgHTML}
    <div class="folder-card-content">
      <div class="folder-card-top">
        <div class="folder-card-icon">
          <svg viewBox="0 0 24 24"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>
        </div>
        ${!isSpecialAll && folderObj.name !== 'Default' ? `
          <button class="folder-edit-btn" title="Edit Folder">
            <svg viewBox="0 0 24 24"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
          </button>
        ` : `<div class="folder-card-check"><svg viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg></div>`}
      </div>
      <div class="folder-card-info">
        <div class="folder-card-name">${folderObj.name}</div>
        <div class="folder-card-count">${count} ${count === 1 ? 'item' : 'items'}</div>
      </div>
    </div>
  `;

  const editBtn = card.querySelector('.folder-edit-btn');
  if (editBtn) {
    editBtn.onclick = (e) => {
      e.stopPropagation();
      openEditFolderModal(folderObj);
    };
  }

  return card;
}

/* EDIT & CREATE FOLDER MODAL LOGIC */
fabNewFolderBtn.onclick = () => {
  editingFolderOldName = null;
  modalDialogTitle.textContent = "Create Custom Folder";
  createFolderNameInput.value = '';
  createFolderCoverInput.value = '';
  currentBase64Cover = '';
  coverPreviewBox.innerHTML = '<span>Cover Preview</span>';
  createFolderDialog.classList.add('active');
};

function openEditFolderModal(folderObj) {
  editingFolderOldName = folderObj.name;
  modalDialogTitle.textContent = "Edit Folder";
  createFolderNameInput.value = folderObj.name;
  createFolderCoverInput.value = folderObj.cover || '';
  currentBase64Cover = folderObj.cover || '';

  if (currentBase64Cover) {
    coverPreviewBox.innerHTML = `<img src="${currentBase64Cover}" alt="" />`;
  } else {
    coverPreviewBox.innerHTML = '<span>Cover Preview</span>';
  }
  createFolderDialog.classList.add('active');
}

coverFileInput.onchange = (e) => {
  const file = e.target.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = (evt) => {
      currentBase64Cover = evt.target.result;
      coverPreviewBox.innerHTML = `<img src="${currentBase64Cover}" alt="" />`;
    };
    reader.readAsDataURL(file);
  }
};

createFolderCoverInput.oninput = (e) => {
  const url = e.target.value.trim();
  if (url) {
    currentBase64Cover = url;
    coverPreviewBox.innerHTML = `<img src="${url}" alt="" />`;
  }
};

cancelFolderCreation.onclick = () => createFolderDialog.classList.remove('active');

confirmFolderCreation.onclick = () => {
  const name = createFolderNameInput.value.trim();
  if (!name) return;

  const folderObj = {
    name: name,
    cover: currentBase64Cover || createFolderCoverInput.value.trim()
  };

  saveFolderToDB(folderObj, editingFolderOldName).then(() => {
    createFolderDialog.classList.remove('active');
    getSavedPlacesFromDB().then(savedItems => {
      savedPlacesMap = new Map(savedItems.map(item => [item.id, { place: item, folders: item.folders || ['Default'] }]));
      renderFolderGrid();
      applyFilters();
    });
  });
};

/* =========================
MARKER CLUSTER & FILTERS
========================= */
const clusterLayer = L.markerClusterGroup({
  showCoverageOnHover: false,
  zoomToBoundsOnClick: false,
  spiderfyOnMaxZoom: true,
  spiderfyDistanceMultiplier: 1.5,
  disableClusteringAtZoom: 17,
  maxClusterRadius: 75,
  iconCreateFunction: (cluster) => {
    const total = cluster.getChildCount();
    const images = cluster.getAllChildMarkers().slice(0, 3).map(m => {
      const imageUrl = sho1re1SafeImageUrl(m.options.place && m.options.place.image);
      return imageUrl
        ? '<div class="cluster-card"><img src="' + sho1re1EscapeAttribute(imageUrl) + '" loading="lazy" decoding="async" fetchpriority="low" alt=""></div>'
        : '<div class="cluster-card"></div>';
    }).join('');
    return L.divIcon({
      html: `<div class="cluster-wrap"><div class="cluster-count">${total > 9 ? '10+' : total}</div>${images}</div>`,
      className: '',
      iconSize: [140, 90],
      iconAnchor: [70, 45]
    });
  }
});
map.addLayer(clusterLayer);

// A cluster tap expands to the closest useful zoom instead of stopping at
// the cluster plugin's default zoom level.
clusterLayer.on('clusterclick', (event) => {
  const bounds = event.layer.getBounds();
  if (bounds && bounds.isValid()) {
    map.fitBounds(bounds, {
      padding: [80, 80],
      maxZoom: 19,
      animate: true
    });
  }
});

function setActive(index){
  if(activeIndex === index) return;
  const previousCard = cardRefs[activeIndex];
  if(previousCard){
    const previousPreview = previousCard.querySelector('.sho1re1-card-preview');
    if(previousPreview){
      if(window.Sho1re1StopYouTubePreview) window.Sho1re1StopYouTubePreview();
      previousPreview.remove();
    }
  }
  if(cardRefs[activeIndex]) cardRefs[activeIndex].classList.remove('active');
  const oldMarker = markerMap.get(activeIndex);
  if(oldMarker && oldMarker.getElement()) {
    const el = oldMarker.getElement().querySelector('.custom-marker');
    if(el) el.classList.remove('active');
  }

  activeIndex = index;

  if(cardRefs[index]) cardRefs[index].classList.add('active');
  const newMarker = markerMap.get(index);
  if(newMarker && newMarker.getElement()) {
    const el = newMarker.getElement().querySelector('.custom-marker');
    if(el) el.classList.add('active');
  }
}

function buildFilterChips() {
  const types = ['All', ...new Set(rawPlaces.map(p => p.type).filter(Boolean))];
  filterContainer.innerHTML = '';
  filterContainer.appendChild(searchChipWrapper);
  
  types.forEach(type => {
    const chip = document.createElement('div');
    chip.className = `filter-chip ${type === selectedFilter ? 'active' : ''}`;
    chip.textContent = type;
    chip.onclick = () => {
      selectedFilter = type;
      document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      applyFilters();
    };
    filterContainer.appendChild(chip);
  });
}

searchBtn.onclick = () => {
  searchChipWrapper.classList.toggle('expanded');
  if (searchChipWrapper.classList.contains('expanded')) {
    searchInput.focus();
  } else {
    searchQuery = '';
    searchInput.value = '';
    applyFilters();
  }
};

let searchFilterTimer = null;
searchInput.oninput = (e) => {
  searchQuery = e.target.value.toLowerCase().trim();
  clearTimeout(searchFilterTimer);
  // Filtering rebuilds cards and clustered markers; coalesce rapid keystrokes.
  searchFilterTimer = setTimeout(applyFilters, searchQuery ? 110 : 0);
};

function applyFilters() {
  activePlaces = rawPlaces.filter(place => {
    const savedData = savedPlacesMap.get(place.id);

    if (showOnlySaved) {
      if (!savedData) return false;
      if (selectedViewFolder !== 'ALL' && !savedData.folders.includes(selectedViewFolder)) return false;
    }

    const matchesFilter = selectedFilter === 'All' || place.type === selectedFilter;
    const searchableText = [
      place.title, place.type, place.subtype, place.location,
      place.address, place.description, place.story, place.category,
      place.tags, place.name
    ].flat().filter(Boolean).join(" ").toLowerCase();
    const matchesSearch = !searchQuery || searchableText.includes(searchQuery);
    return matchesFilter && matchesSearch;
  });
  renderMapAndCarousel();
}

// Remove saved records whose post IDs no longer exist in the current app.js dataset.
// This runs before saved folders/counts/filters are built, so stale posts disappear everywhere.
function reconcileSavedPostsWithLiveData() {
  return new Promise((resolve, reject) => {
    if (!db || !Array.isArray(rawPlaces)) return resolve([]);
    const liveIds = new Set(rawPlaces.map(place => String(place.id)));
    const tx = db.transaction(STORE_PLACES, 'readwrite');
    const store = tx.objectStore(STORE_PLACES);
    const request = store.getAll();

    request.onsuccess = () => {
      const stored = request.result || [];
      const valid = [];
      stored.forEach(item => {
        if (liveIds.has(String(item.id))) {
          valid.push(item);
        } else {
          store.delete(item.id);
        }
      });
      tx.oncomplete = () => resolve(valid);
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

// Wait for Cloudflare D1 before building map cards.
window.Sho1re1DataReady.then(() => {
  rawPlaces = (window.Sho1re1Places || []).concat(typeof window.Sho1re1GetMediaItems === "function" ? window.Sho1re1GetMediaItems() : []);
  // Assign stable IDs only after async D1 data has arrived. The earlier
  // normalization ran while rawPlaces was still empty, leaving save buttons
  // with undefined IDs and causing the API's "Valid post ID required" error.
  rawPlaces.forEach((item, index) => {
    if (item.id === undefined || item.id === null || String(item.id).trim() === '') {
      item.id = item.post_id || item.postId || item.sourceId || item.link ||
        item.title || `content_${index}_${item.lat ?? ''}_${item.lng ?? ''}`;
    }
    item.id = String(item.id);
  });
  return initDB();
}).then(() => {
  reconcileSavedPostsWithLiveData().then(savedItems => {
    savedPlacesMap = new Map(savedItems.map(item => [item.id, { place: item, folders: item.folders || ['Default'] }]));
    maxCloudSaveInitPromise = loadMaxCloudSavedPosts();
    return maxCloudSaveInitPromise;
  }).catch(error => {
    console.error('Could not reconcile saved posts:', error);
    return getSavedPlacesFromDB().then(savedItems => {
      savedPlacesMap = new Map(savedItems.map(item => [item.id, { place: item, folders: item.folders || ['Default'] }]));
      maxCloudSaveInitPromise = loadMaxCloudSavedPosts();
      return maxCloudSaveInitPromise;
    });
  }).finally(() => {
    buildFilterChips();
    applyFilters();
    if (typeof resolveCardActionsReady === 'function') resolveCardActionsReady();
  });
}).catch(error => {
  console.error('Sho1re1 D1 initialization failed:', error);
  rawPlaces = [];
  buildFilterChips();
  applyFilters();
  if (typeof resolveCardActionsReady === 'function') resolveCardActionsReady();
});
