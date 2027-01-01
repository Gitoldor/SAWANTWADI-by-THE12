/* ============================================================
   SAWANTWADI DIGITAL
   RANDOM UI CARD ORDER
   + PLAN VISIBILITY
   + POST EXPIRY
   ============================================================ */


/* ============================================================
   PLAN SETTINGS
   ============================================================ */

window.Sho1re1Settings = {

  FREE: {
    enabled: true
  },

  PRO: {
    enabled: true,
    startHour: 14,
    endHour: 15
  },

  PREMIUM: {
    enabled: true
  }

};

 /* ============================================================
    D1 DATA SOURCE
    ============================================================ */
window.Sho1re1DataAPI = "https://sawantwadi-read-api.onrender.com";
window.Sho1re1Places = [];
window.Sho1re1OriginalPlaces = [];
window.Sho1re1VisiblePlaces = [];

function Sho1re1RandomShuffle(array) {
  for (var i=array.length-1;i>0;i--) {
    var random=Math.floor(Math.random()*(i+1));
    var temp=array[i]; array[i]=array[random]; array[random]=temp;
  }
  return array;
}

function Sho1re1IsActive(plan) {
  plan=String(plan||"FREE").toUpperCase();
  var rule=window.Sho1re1Settings[plan];
  if(!rule||rule.enabled!==true)return false;
  if(plan==="FREE"||plan==="PREMIUM")return true;
  if(plan==="PRO") {
    var hour=new Date().getHours(),start=rule.startHour,end=rule.endHour;
    if(start<end)return hour>=start&&hour<end;
    if(start>end)return hour>=start||hour<end;
    return true;
  }
  return false;
}

function Sho1re1BuildDatabase() {
  var visible=[];
  for(var i=0;i<window.Sho1re1Places.length;i++) {
    var place=window.Sho1re1Places[i];
    if(Sho1re1IsActive(place.plan))visible.push(place);
  }
  window.Sho1re1VisiblePlaces=visible;
}

window.Sho1re1GetPlaces=function(){return window.Sho1re1VisiblePlaces||[];};

window.Sho1re1MediaItems = [];

/* Short-lived public-data snapshots avoid repeating API reads on every
   reopen while still refreshing automatically after two minutes. This is
   data caching only; it does not register a service worker or add offline UI. */
var SHO1RE1_DATA_CACHE_TTL = 120000;

function Sho1re1ReadSnapshot(key, timeKey) {
  try {
    var raw = localStorage.getItem(key);
    if (!raw) return null;
    var items = JSON.parse(raw);
    if (!Array.isArray(items)) return null;
    var savedAt = Number(localStorage.getItem(timeKey) || 0);
    return {
      items: items,
      fresh: savedAt > 0 && Date.now() >= savedAt && (Date.now() - savedAt) < SHO1RE1_DATA_CACHE_TTL
    };
  } catch (_) {
    return null;
  }
}

function Sho1re1WriteSnapshot(key, timeKey, items) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
    localStorage.setItem(timeKey, String(Date.now()));
  } catch (_) {}
}

var SHO1RE1_DATA_REQUEST_TIMEOUT_MS = 25000;

function Sho1re1FetchJSON(path, label) {
  var controller = typeof AbortController === "function" ? new AbortController() : null;
  var timeoutId = null;
  var options = {
    method: "GET",
    headers: { "Accept": "application/json" },
    cache: "no-store"
  };
  if (controller) options.signal = controller.signal;

  var timeout = new Promise(function(_, reject) {
    timeoutId = setTimeout(function() {
      if (controller) controller.abort();
      reject(new Error("D1 " + label + " request timed out after " +
        SHO1RE1_DATA_REQUEST_TIMEOUT_MS + "ms"));
    }, SHO1RE1_DATA_REQUEST_TIMEOUT_MS);
  });

  return Promise.race([
    fetch(window.Sho1re1DataAPI + path, options),
    timeout
  ]).then(function(response) {
    if (!response.ok) throw new Error("D1 " + label + " API returned HTTP " + response.status);
    return response.json();
  }).finally(function() {
    if (timeoutId !== null) clearTimeout(timeoutId);
  });
}

function Sho1re1FetchPlaces() {
  return Sho1re1FetchJSON("/places", "places").then(function(payload) {
    if (!payload || payload.success !== true || !Array.isArray(payload.places)) {
      throw new Error("Invalid D1 places response");
    }
    Sho1re1WriteSnapshot("sho1re1_d1_places_cache_v3", "sho1re1_d1_places_cache_time_v3", payload.places);
    return payload.places;
  });
}

function Sho1re1FetchMedia() {
  return Sho1re1FetchJSON("/media", "media").then(function(payload) {
    if (!payload || payload.success !== true) throw new Error("Invalid D1 media response");
    var items = []
      .concat(Array.isArray(payload.posts) ? payload.posts : [])
      .concat(Array.isArray(payload.reels) ? payload.reels : [])
      .concat(Array.isArray(payload.long_forms) ? payload.long_forms : []);
    Sho1re1WriteSnapshot("sho1re1_d1_media_cache_v4", "sho1re1_d1_media_cache_time_v4", items);
    return items;
  });
}

function Sho1re1LoadResource(snapshot, request, label) {
  // Always render an existing local snapshot first, even when it is older
  // than the freshness window. A slow or sleeping API must not hold the map
  // behind a network request when this device already has usable data.
  if (snapshot) {
    if (!snapshot.fresh) {
      // Refresh the saved copy in the background for the next launch.
      // Do not make the initial app render wait for this request.
      request().catch(function(error) {
        console.warn("Sho1re1 " + label + " background refresh failed; keeping the saved snapshot.", error);
      });
    }
    return Promise.resolve({
      items: snapshot.items,
      stale: !snapshot.fresh,
      error: null
    });
  }

  // First visit / cleared storage: there is no local snapshot to render yet.
  return request().then(function(items) {
    return { items: items, stale: false, error: null };
  }).catch(function(error) {
    // A failed media request must never discard successfully loaded places,
    // and a failed places request must never discard media.
    console.warn("Sho1re1 " + label + " could not be loaded; continuing without that resource.", error);
    return { items: [], stale: true, error: error };
  });
}

function Sho1re1LoadMedia() {
  var snapshot = Sho1re1ReadSnapshot("sho1re1_d1_media_cache_v4", "sho1re1_d1_media_cache_time_v4");
  return Sho1re1LoadResource(snapshot, Sho1re1FetchMedia, "media").then(function(result) {
    window.Sho1re1MediaItems = Sho1re1RandomShuffle(result.items.slice());
    window.Sho1re1MediaOffline = result.stale;
    return window.Sho1re1MediaItems;
  });
}

window.Sho1re1GetMediaItems = function() {
  return (window.Sho1re1MediaItems || []).filter(function(item) {
    return Sho1re1IsActive(item.plan);
  });
};

function Sho1re1VisibilityKey(items) {
  return (items || []).map(function(place) {
    return String(place.id == null ? "" : place.id);
  }).join("\u001f");
}

function Sho1re1RefreshVisibility() {
  var before = Sho1re1VisibilityKey(window.Sho1re1VisiblePlaces);
  Sho1re1BuildDatabase();
  var after = Sho1re1VisibilityKey(window.Sho1re1VisiblePlaces);
  if (before !== after) window.dispatchEvent(new Event("Sho1re1VisibilityChanged"));
}

function Sho1re1ScheduleVisibilityRefresh() {
  clearTimeout(window.__sho1re1VisibilityTimer);
  var hasTimedPlans = (window.Sho1re1Places || []).some(function(place) {
    return String(place.plan || "FREE").toUpperCase() === "PRO";
  });
  if (!hasTimedPlans) return;

  // Visibility rules use local hours, so recompute at the next hour boundary
  // instead of scanning the complete places list every 30 seconds.
  var now = new Date();
  var next = new Date(now.getTime());
  next.setMinutes(0, 0, 50);
  next.setHours(next.getHours() + 1);
  var delay = Math.max(1000, next.getTime() - now.getTime());
  window.__sho1re1VisibilityTimer = setTimeout(function() {
    Sho1re1RefreshVisibility();
    Sho1re1ScheduleVisibilityRefresh();
  }, delay);
}

var sho1re1PlacesSnapshot = Sho1re1ReadSnapshot(
  "sho1re1_d1_places_cache_v3",
  "sho1re1_d1_places_cache_time_v3"
);
var sho1re1MediaSnapshot = Sho1re1ReadSnapshot(
  "sho1re1_d1_media_cache_v4",
  "sho1re1_d1_media_cache_time_v4"
);

function Sho1re1PublishLoadedData(placesResult, mediaResult, mapIndexMode) {
  window.Sho1re1MapIndexMode = mapIndexMode === true;
  window.Sho1re1OriginalPlaces = placesResult.items.slice();
  window.Sho1re1Places = Sho1re1RandomShuffle(placesResult.items.slice());
  window.Sho1re1MediaItems = Sho1re1RandomShuffle(mediaResult.items.slice());
  window.Sho1re1DataOffline = !!placesResult.stale;
  window.Sho1re1MediaOffline = !!mediaResult.stale;
  window.Sho1re1DataErrors = {};
  if (placesResult.error) window.Sho1re1DataErrors.places = placesResult.error;
  if (mediaResult.error) window.Sho1re1DataErrors.media = mediaResult.error;
  window.Sho1re1DataError = Object.keys(window.Sho1re1DataErrors).length
    ? window.Sho1re1DataErrors : null;
  Sho1re1BuildDatabase();
  Sho1re1ScheduleVisibilityRefresh();
  if (window.Sho1re1DataError) window.dispatchEvent(new Event("Sho1re1DataError"));
  window.dispatchEvent(new Event("Sho1re1DataLoaded"));
  return window.Sho1re1Places;
}

function Sho1re1FetchMapIndex() {
  return Sho1re1FetchJSON("/map-index", "map index").then(function(payload) {
    if (!payload || payload.success !== true || !Array.isArray(payload.items)) {
      throw new Error("Invalid D1 map index response");
    }
    Sho1re1WriteSnapshot("sho1re1_d1_map_index_cache_v1", "sho1re1_d1_map_index_time_v1", payload.items);
    return payload.items;
  });
}

// Fetch only the full rows needed for one carousel window (maximum 10).
window.Sho1re1FetchFeedByIds = function(ids) {
  var clean = Array.from(new Set((Array.isArray(ids) ? ids : []).map(function(id) {
    return String(id == null ? "" : id).trim();
  }).filter(Boolean)));
  if (!clean.length || clean.length > 10) {
    return Promise.reject(new Error("Feed batches must contain between 1 and 10 post IDs."));
  }
  return Sho1re1FetchJSON("/feed-by-ids?ids=" + encodeURIComponent(clean.join(",")), "feed batch")
    .then(function(payload) {
      if (!payload || payload.success !== true || !Array.isArray(payload.items)) {
        throw new Error("Invalid D1 feed batch response");
      }
      return payload.items;
    });
};

function Sho1re1LoadLegacyFullData() {
  return Promise.all([
    Sho1re1LoadResource(sho1re1PlacesSnapshot, Sho1re1FetchPlaces, "places"),
    Sho1re1LoadResource(sho1re1MediaSnapshot, Sho1re1FetchMedia, "media")
  ]).then(function(results) {
    return {
      places: results[0],
      media: results[1],
      mapIndexMode: false
    };
  });
}

var sho1re1MapIndexSnapshot = Sho1re1ReadSnapshot(
  "sho1re1_d1_map_index_cache_v1",
  "sho1re1_d1_map_index_time_v1"
);
var isSho1re1MainMapPage = !!document.getElementById("map");

function Sho1re1LoadMapPageData() {
  if (sho1re1MapIndexSnapshot) {
    if (!sho1re1MapIndexSnapshot.fresh) {
      Sho1re1FetchMapIndex().catch(function(error) {
        console.warn("Sho1re1 map index background refresh failed; keeping the saved index.", error);
      });
    }
    return Promise.resolve({
      items: sho1re1MapIndexSnapshot.items,
      stale: !sho1re1MapIndexSnapshot.fresh,
      error: null,
      mapIndexMode: true
    });
  }

  return Sho1re1FetchMapIndex().then(function(items) {
    return { items: items, stale: false, error: null, mapIndexMode: true };
  }).catch(function(error) {
    // Older deployments may not have the new batched endpoints yet. Keep the
    // existing all-at-once loader as a safe compatibility fallback.
    console.warn("Sho1re1 map index unavailable; falling back to the existing data routes.", error);
    return Sho1re1LoadLegacyFullData();
  });
}

window.Sho1re1DataReady = (isSho1re1MainMapPage
  ? Sho1re1LoadMapPageData().then(function(result) {
      if (result.mapIndexMode) {
        var items = result.items || [];
        var places = items.filter(function(item) { return !item.contentKind; });
        var media = items.filter(function(item) { return !!item.contentKind; });
        window.Sho1re1AllMapItems = items.slice();
        return Sho1re1PublishLoadedData(
          { items: places, stale: result.stale, error: result.error },
          { items: media, stale: result.stale, error: result.error },
          true
        );
      }
      return Sho1re1PublishLoadedData(result.places, result.media, false);
    })
  : Sho1re1LoadLegacyFullData().then(function(result) {
      return Sho1re1PublishLoadedData(result.places, result.media, false);
    })
).catch(function(error) {
  console.error("Sho1re1 data initialization failed:", error);
  window.Sho1re1Places = [];
  window.Sho1re1OriginalPlaces = [];
  window.Sho1re1VisiblePlaces = [];
  window.Sho1re1MediaItems = [];
  window.Sho1re1AllMapItems = [];
  window.Sho1re1DataError = error;
  window.dispatchEvent(new Event("Sho1re1DataError"));
  window.dispatchEvent(new Event("Sho1re1DataLoaded"));
  return [];
});

document.addEventListener("visibilitychange", function() {
  if (document.visibilityState === "visible") {
    Sho1re1RefreshVisibility();
    Sho1re1ScheduleVisibilityRefresh();
  }
});

/* ============================================================
   COMMUNITY STORY MARKERS
   Separate from Sho1re1Places, exactly as before.
   ============================================================ */
window.Sho1re1LocalMarkers = [
  {
    id: "maps-milestone-selfie-point",
    title: "Sawantwadi Selfie Point",
    category: "Community landmark",
    story: "This landmark name edit was made by a Sho1re1 creator and later reached 20,000+ Google Maps views.",
    lat: 15.90618,
    lng: 73.82129,
    coordinatesApproximate: true,
    source: "Google Maps contribution milestone email, September 2026",
    link: "https://www.google.com/maps/place/Sawantwadi+Selfie+Point/"
  }
];
