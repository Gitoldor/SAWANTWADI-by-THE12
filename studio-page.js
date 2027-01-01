(function () {
  "use strict";
  const API = "https://sawantwadi-read-api.onrender.com";
  const THEME_API = "https://sho1re1-payments.onrender.com";
  const BATCH_SIZE = 8;
  const SKELETON_COUNT = 6;
  const root = document.getElementById("studio-posts");
  const account = document.getElementById("studio-account");
  const count = document.getElementById("studio-count");
  const publishForm = document.getElementById("studio-publish-form");
  const publishButton = document.getElementById("studio-publish");
  const publishStatus = document.getElementById("studio-publish-status");
  const postPublisher = document.getElementById("studio-post-publisher");
  const themePublisher = document.getElementById("studio-theme-publisher");
  const postModeButton = document.getElementById("studio-post-mode");
  const themeModeButton = document.getElementById("studio-theme-mode");
  const themeForm = document.getElementById("studio-theme-form");
  const themeNameInput = document.getElementById("studio-theme-name");
  const themeImageInput = document.getElementById("studio-theme-image");
  const themePriceInput = document.getElementById("studio-theme-price");
  const themeSubmitButton = document.getElementById("studio-theme-submit");
  const themeStatus = document.getElementById("studio-theme-status");
  const studioFormHeading = document.getElementById("studio-form-heading");
  const latitudeInput = document.getElementById("studio-lat");
  const longitudeInput = document.getElementById("studio-lng");
  const locationButton = document.getElementById("studio-get-location");
  const mapElement = document.getElementById("studio-location-map");
  let locationMap = null;
  let locationMarker = null;

  function setStudioMode(mode) {
    const showTheme = mode === "theme";
    if (postPublisher) postPublisher.hidden = showTheme;
    if (themePublisher) themePublisher.hidden = !showTheme;
    if (postModeButton) postModeButton.setAttribute("aria-pressed", String(!showTheme));
    if (themeModeButton) themeModeButton.setAttribute("aria-pressed", String(showTheme));
    if (studioFormHeading) studioFormHeading.textContent = showTheme ? "Wallet theme" : "Create";
  }
  if (postModeButton) postModeButton.addEventListener("click", () => setStudioMode("post"));
  if (themeModeButton) themeModeButton.addEventListener("click", () => setStudioMode("theme"));
  setStudioMode("post");

  if (themeForm) themeForm.addEventListener("submit", async function(event) {
    event.preventDefault();
    const user = savedUser();
    const file = themeImageInput && themeImageInput.files && themeImageInput.files[0];
    const themeName = String(themeNameInput && themeNameInput.value || "").trim();
    const priceDots = Math.floor(Number(themePriceInput && themePriceInput.value));
    if (!user || !user.email) { if (themeStatus) themeStatus.textContent = "Sign in with Google before uploading a theme."; return; }
    if (themeName.length < 2 || themeName.length > 32) { if (themeStatus) themeStatus.textContent = "Theme names must be 2–32 characters."; return; }
    if (!Number.isSafeInteger(priceDots) || priceDots < 1 || priceDots > 100000) { if (themeStatus) themeStatus.textContent = "Set a price from 1 to 100000 Dots."; return; }
    if (!file) { if (themeStatus) themeStatus.textContent = "Choose a background image to upload."; return; }
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type || "") || file.size < 1 || file.size > 8 * 1024 * 1024) {
      if (themeStatus) themeStatus.textContent = "Use a JPG, PNG or WebP image up to 8 MB.";
      return;
    }
    const auth = window.Sho1re1Auth;
    if (!auth || typeof auth.ensureSessionToken !== "function") { if (themeStatus) themeStatus.textContent = "Your sign-in is still loading. Try again."; return; }
    if (themeSubmitButton) themeSubmitButton.disabled = true;
    if (themeStatus) themeStatus.textContent = "Choose a wallet card for the 10-Dot listing fee…";
    try {
      if (!window.Sho1re1WalletPicker) throw new Error("Wallet selector is unavailable. Refresh and try again.");
      const walletChoice = await window.Sho1re1WalletPicker.choose({amount:10,reason:"Wallet theme listing fee"});
      if (!walletChoice) { if (themeStatus) themeStatus.textContent = "Theme listing cancelled."; return; }
      if (themeStatus) themeStatus.textContent = "Uploading image to BasePic…";
      const sessionToken = await auth.ensureSessionToken();
      if (!sessionToken) throw new Error("Your Google session needs refreshing. Sign in again.");
      const imageUrl = await uploadImageToImgBB(file,sessionToken);
      if (!imageUrl || !imageUrl.startsWith("https://")) throw new Error("BasePic returned an invalid image URL.");
      if (themeStatus) themeStatus.textContent = "Saving your theme…";
      const response = await fetch(THEME_API + "/api/wallet/themes", {
        method:"POST",
        headers:{"Content-Type":"application/json","Accept":"application/json"},
        body:JSON.stringify({
          email:user.email,
          sub:user.sub || "",
          name:user.displayName || user.googleName || user.name || user.email.split("@")[0],
          sessionToken,
          walletId:walletChoice.walletId,
          action:"submit",
          themeName,
          priceDots,
          imageUrl
        }),
        cache:"no-store"
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success !== true) throw new Error(result.error || "Your theme could not be saved.");
      themeForm.reset();
      if (themeStatus) themeStatus.textContent = "Theme listed for "+priceDots+" Dots. 10 Dots listing fee paid.";
    } catch (error) {
      if (themeStatus) themeStatus.textContent = error.message || "Theme upload failed. Try again.";
    } finally {
      if (themeSubmitButton) themeSubmitButton.disabled = false;
    }
  });


  function setMapLocation(lat, lng) {
    latitudeInput.value = Number(lat.toFixed(7));
    longitudeInput.value = Number(lng.toFixed(7));
    if (locationMap && window.L) {
      const point = [lat, lng];
      if (!locationMarker) {
        locationMarker = L.marker(point, { draggable: true }).addTo(locationMap);
        locationMarker.on("dragend", function () {
          const moved = locationMarker.getLatLng();
          latitudeInput.value = Number(moved.lat.toFixed(7));
          longitudeInput.value = Number(moved.lng.toFixed(7));
        });
      } else {
        locationMarker.setLatLng(point);
      }
    }
  }

  function clearMapLocation() {
    if (locationMarker && locationMap) locationMap.removeLayer(locationMarker);
    locationMarker = null;
    latitudeInput.value = "";
    longitudeInput.value = "";
  }

  function initializeLocationMap() {
    if (!mapElement || !window.L || locationMap) return;
    locationMap = L.map(mapElement, { zoomControl: true, scrollWheelZoom: false })
      .setView([16.0, 73.75], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap"
    }).addTo(locationMap);
    locationMap.on("click", function (event) {
      setMapLocation(event.latlng.lat, event.latlng.lng);
    });
  }

  [latitudeInput, longitudeInput].forEach(function (input) {
    input.addEventListener("change", function () {
      const lat = Number(latitudeInput.value);
      const lng = Number(longitudeInput.value);
      if (latitudeInput.value.trim() && longitudeInput.value.trim() &&
          Number.isFinite(lat) && Number.isFinite(lng) &&
          lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        setMapLocation(lat, lng);
        if (locationMap) locationMap.panTo([lat, lng]);
      }
    });
  });
  let requestId = 0;
  let ownedPosts = [];
  let nextIndex = 0;
  let batchObserver = null;
  let loadingBatch = false;

  function savedUser() {
    try {
      const auth = window.Sho1re1Auth;
      const user = auth && typeof auth.getUser === "function" ? auth.getUser() : null;
      if (user && user.email) return user;
    } catch (_) {}
    try {
      const user = JSON.parse(localStorage.getItem("sho1re1_google_profile_v1") || "null");
      return user && user.email ? user : null;
    } catch (_) { return null; }
  }

  const PROFILE_CACHE_PREFIX = "sho1re1_profile_cache_v1:";
  function cachedProfile(email) {
    try {
      const shared = window.Sho1re1Profiles && window.Sho1re1Profiles.read(email);
      if (shared) return shared;
      const raw = localStorage.getItem(PROFILE_CACHE_PREFIX + String(email || "").trim().toLowerCase());
      const profile = raw ? JSON.parse(raw) : null;
      return profile && typeof profile === "object" ? profile : null;
    } catch (_) { return null; }
  }

  function renderAccount() {
    const user = savedUser();
    const profile = user && user.email ? cachedProfile(user.email) : null;
    const strip = document.getElementById("studio-account-strip");
    const avatar = document.getElementById("studio-account-avatar");
    const name = document.getElementById("studio-account-name");
    const email = document.getElementById("studio-account-email");
    if (!strip || !avatar || !name || !email) return;
    const signedIn = !!(user && user.email);
    strip.hidden = !signedIn;
    if (!signedIn) {
      avatar.removeAttribute("src"); avatar.hidden = true;
      name.textContent = ""; email.textContent = ""; return;
    }
    name.textContent = String(profile && profile.name || user.displayName || user.googleName || user.name || user.email.split("@")[0]).trim();
    email.textContent = user.email;
    const picture = String(profile && profile.pfp || user.picture || "").trim();
    if (picture) { avatar.src = picture; avatar.hidden = false; }
    else { avatar.removeAttribute("src"); avatar.hidden = true; }
    avatar.alt = "";
  }

  function state(title, message) {
    root.replaceChildren();
    const box = document.createElement("div");
    box.className = "state";
    if (title) {
      const strong = document.createElement("strong");
      strong.textContent = title;
      box.appendChild(strong);
    }
    if (message) box.appendChild(document.createTextNode(message));
    root.appendChild(box);
    count.textContent = "";
  }

  function showSkeletons() {
    root.replaceChildren();
    for (let i = 0; i < SKELETON_COUNT; i++) {
      const card = document.createElement("div");
      card.className = "skeleton-card";
      const image = document.createElement("div");
      image.className = "skeleton-block skeleton-image";
      const line = document.createElement("div");
      line.className = "skeleton-block skeleton-line";
      const shortLine = document.createElement("div");
      shortLine.className = "skeleton-block skeleton-line short";
      card.append(image, line, shortLine);
      root.appendChild(card);
    }
  }

  function postKind(post) {
    const kind = String(post.content_kind || post.contentKind || post.kind || post.type || "").toLowerCase();
    if (kind.includes("reel")) return "Reel";
    if (kind.includes("long")) return "Long form";
    if (kind.includes("place")) return "Place";
    return "Post";
  }

  function safeUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    try {
      const url = new URL(raw, location.href);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch (_) { return ""; }
  }

  async function uploadImageToImgBB(file,sessionToken) {
    const currentUser=savedUser();
    if(!currentUser||!currentUser.email) throw new Error("Sign in with Google before uploading.");
    if(!file||file.size<1||file.size>8*1024*1024) throw new Error("Image must be 8 MB or smaller.");
    const bytes=new Uint8Array(await file.arrayBuffer());let binary="";
    for(let i=0;i<bytes.length;i+=0x8000) binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
    const response=await fetch(THEME_API+"/api/images/upload",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({email:currentUser.email,sessionToken,sub:currentUser.sub||"",name:currentUser.displayName||currentUser.googleName||"",fileName:file.name||"sawantwadi-image",mimeType:file.type,imageBase64:btoa(binary)}),cache:"no-store"});
    const result=await response.json().catch(()=>({}));
    if(!response.ok||result.success!==true||!result.image||!result.image.image_url) throw new Error(result.error||"ImgBB image upload failed.");
    return safeUrl(result.image.image_url);
  }

  function createCard(post) {
    const card = document.createElement("a");
    card.className = "post-card";
    const target = safeUrl(post.link);
    card.href = target || "#";
    if (target) {
      card.target = "_blank";
      card.rel = "noopener noreferrer";
    } else {
      card.setAttribute("aria-disabled", "true");
      card.addEventListener("click", event => event.preventDefault());
    }

    const wrap = document.createElement("div");
    const kindValue = String(post.content_kind || post.contentKind || post.kind || post.type || "").toLowerCase();
    const ratioClass = kindValue.includes("reel") ? "post-card--reel" : kindValue.includes("long") ? "post-card--long-form" : kindValue.includes("place") ? "post-card--place" : "post-card--post";
    card.classList.add(ratioClass);
    wrap.className = "post-image-wrap";
    const imageUrl = safeUrl(post.image);
    if (imageUrl) {
      wrap.classList.add("is-loading");
      const image = document.createElement("img");
      image.className = "post-image";
      image.loading = "lazy";
      image.decoding = "async";
      image.alt = String(post.title || "Post");
      image.onload = function () {
        image.classList.add("is-ready");
        wrap.classList.remove("is-loading");
      };
      image.onerror = function () {
        image.remove();
        wrap.classList.remove("is-loading");
      };
      image.src = imageUrl;
      if (image.complete && image.naturalWidth) {
        image.classList.add("is-ready");
        wrap.classList.remove("is-loading");
      }
      wrap.appendChild(image);
    }
    const kind = document.createElement("span");
    kind.className = "post-kind";
    kind.textContent = postKind(post);
    wrap.appendChild(kind);

    const title = document.createElement("span");
    title.className = "post-title";
    title.textContent = String(post.title || "Untitled");
    const analytics=document.createElement("span");
    analytics.className="post-analytics-summary";
    analytics.textContent=Number(post.views||0).toLocaleString()+" views · "+Number(post.likes||0).toLocaleString()+" likes · "+Number(post.shares||0).toLocaleString()+" shares";
    card.append(wrap, title, analytics);
    return card;
  }

  function appendBatch() {
    if (loadingBatch || nextIndex >= ownedPosts.length) return;
    loadingBatch = true;
    if (batchObserver) batchObserver.disconnect();
    const oldSentinel = root.querySelector(".batch-sentinel");
    if (oldSentinel) oldSentinel.remove();

    const end = Math.min(nextIndex + BATCH_SIZE, ownedPosts.length);
    const fragment = document.createDocumentFragment();
    for (; nextIndex < end; nextIndex++) {
      fragment.appendChild(createCard(ownedPosts[nextIndex]));
    }
    root.appendChild(fragment);

    if (nextIndex < ownedPosts.length) {
      const sentinel = document.createElement("div");
      sentinel.className = "batch-sentinel";
      sentinel.setAttribute("aria-hidden", "true");
      root.appendChild(sentinel);
      if ("IntersectionObserver" in window) {
        batchObserver = new IntersectionObserver(entries => {
          if (entries.some(entry => entry.isIntersecting)) appendBatch();
        }, { root: null, rootMargin: "500px 0px", threshold: 0 });
        batchObserver.observe(sentinel);
      } else {
        const onScroll = () => {
          if (sentinel.isConnected && sentinel.getBoundingClientRect().top < window.innerHeight + 500) {
            window.removeEventListener("scroll", onScroll);
            appendBatch();
          }
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();
      }
    }
    loadingBatch = false;
  }

  function render(posts, email) {
    ownedPosts = posts.filter(post =>
      String(post.email || "").trim().toLowerCase() === email
    );
    ownedPosts.sort((a, b) => {
      const da = Date.parse(a.createdOn || a.created_at || 0) || 0;
      const db = Date.parse(b.createdOn || b.created_at || 0) || 0;
      return db - da;
    });
    root.replaceChildren();
    nextIndex = 0;
    loadingBatch = false;
    if (batchObserver) batchObserver.disconnect();
    count.textContent = String(ownedPosts.length);
    if (!ownedPosts.length) {
      state("No posts yet", "Posts published with this Google account will appear here.");
      return;
    }
    appendBatch();
  }

  async function load() {
    renderAccount();
    const user = savedUser();
    const email = String(user && user.email || "").trim().toLowerCase();
    const thisRequest = ++requestId;
    ownedPosts = [];
    nextIndex = 0;
    loadingBatch = false;
    if (batchObserver) batchObserver.disconnect();
    if (!email) {
      if (account) account.textContent = "No saved Google account";
      state("Sign in first", "Sign in to Sho1re1 with Google, then reopen Studio.");
      return;
    }
    if (account) account.textContent = email;
    showSkeletons();
    try {
      const response = await fetch(API + "/posts-by-email?email=" + encodeURIComponent(email), {
        method: "GET",
        headers: { "Accept": "application/json" },
        cache: "no-store"
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const data = await response.json();
      if (thisRequest !== requestId) return;
      const rows = Array.isArray(data.posts) ? data.posts : Array.isArray(data.places) ? data.places : [];
      render(rows, email);
    } catch (error) {
      if (thisRequest !== requestId) return;
      console.warn("Studio posts could not be loaded.", error);
      state("Couldn't load posts", "Check your connection and try again.");
    }
  }

  document.querySelector(".close").addEventListener("click", function () {
    if (window.parent !== window) window.parent.postMessage({ type: "sho1re1:close-studio" }, location.origin);
    else if (history.length > 1) history.back();
    else location.href = "index.html";
  });

  const studioOverlay = document.getElementById("studio-publish-overlay");
  const openStudioForm = document.getElementById("studio-open-form");
  const closeStudioForm = document.getElementById("studio-close-form");
  function setStudioFormOpen(open) {
    if (!studioOverlay) return;
    studioOverlay.classList.toggle("is-open", open);
    studioOverlay.setAttribute("aria-hidden", open ? "false" : "true");
    document.body.classList.toggle("studio-form-open", open);
    if (open) {
      window.setTimeout(function () {
        if (locationMap) locationMap.invalidateSize();
        const firstField = document.getElementById("studio-title");
        if (firstField) firstField.focus({ preventScroll: true });
      }, 260);
    } else if (openStudioForm) {
      openStudioForm.focus({ preventScroll: true });
    }
  }
  if (openStudioForm) openStudioForm.addEventListener("click", function () { setStudioFormOpen(true); });
  if (closeStudioForm) closeStudioForm.addEventListener("click", function () { setStudioFormOpen(false); });
  if (studioOverlay) studioOverlay.addEventListener("click", function (event) {
    if (event.target === studioOverlay) setStudioFormOpen(false);
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && studioOverlay && studioOverlay.classList.contains("is-open")) {
      setStudioFormOpen(false);
    }
  });

  const kindSelect=document.getElementById("studio-kind");
  const topicInput=document.getElementById("studio-topic");
  const hashtagsInput=document.getElementById("studio-hashtags");
  const hashtagsField=document.getElementById("studio-hashtags-field");
  const placeFields=document.getElementById("studio-place-fields");
  const placeTypeInput=document.getElementById("studio-place-type");
  const placeSubtypeInput=document.getElementById("studio-place-subtype");
  const imageInput=document.getElementById("studio-image");
  const linkInput=document.getElementById("studio-link");
  const videoInput=document.getElementById("studio-video-file");
  const videoUploadField=document.getElementById("studio-video-upload-field");
  let selectedVideoFile=null;
  if(videoInput)videoInput.addEventListener("change",function(){selectedVideoFile=videoInput.files&&videoInput.files[0]?videoInput.files[0]:null;if(selectedVideoFile)linkInput.value="";});
  const productSection=document.getElementById("studio-product-section"),productPaywall=document.getElementById("studio-product-paywall"),productFields=document.getElementById("studio-product-fields"),productUnlock=document.getElementById("studio-product-unlock"),productList=document.getElementById("studio-product-list"),productAdd=document.getElementById("studio-product-add");
  const MAX_PRODUCTS=10;
  function addProductRow(){
    if(!productList||productList.children.length>=MAX_PRODUCTS)return;
    const card=document.createElement("div");card.className="product-item";
    const head=document.createElement("div");head.className="product-item-head";
    const name=document.createElement("span");name.className="product-item-name";
    const remove=document.createElement("button");remove.type="button";remove.className="product-item-remove";remove.textContent="Remove";
    remove.addEventListener("click",function(){card.remove();renumberProducts();});
    head.append(name,remove);
    const specs=[["Product title","text",100,"e.g. Handmade Konkani masala"],["Product image","file",0,""],["Product page link","url",2048,"https://…"]];
    const inputs=[];
    specs.forEach(function(spec){
      const label=document.createElement("label");label.className="field";
      const caption=document.createElement("span");caption.className="field-label";caption.textContent=spec[0];
      const input=document.createElement("input");input.type=spec[1];if(spec[2])input.maxLength=spec[2];input.placeholder=spec[3];input.autocomplete="off";
      if(spec[1]==="file"){input.accept="image/*";input.setAttribute("aria-label","Choose product image");}
      if(spec[1]==="url")input.inputMode="url";
      label.append(caption,input);card.appendChild(label);inputs.push(input);
    });
    card._productInputs=inputs;card.insertBefore(head,card.firstChild);productList.appendChild(card);renumberProducts();
  }
  function renumberProducts(){
    Array.from(productList.children).forEach(function(card,index){
      const label=card.querySelector(".product-item-name");if(label)label.textContent="PRODUCT "+(index+1);
    });
    if(productAdd)productAdd.hidden=productList.children.length>=MAX_PRODUCTS;
  }
  function collectProducts(){
    return Array.from(productList.children).map(function(card){
      const inputs=card._productInputs||[];
      return {title:(inputs[0]?.value||"").trim(),imageFile:inputs[1]?.files?.[0]||null,link:(inputs[2]?.value||"").trim()};
    });
  }
  let pendingPublishId="";
  let productFeatureReady=false;
  let businessPlanReady=false;
  let businessPlanActive=false;
  const placeOption=kindSelect.querySelector('option[value="place"]');
  const placePlanNote=document.getElementById("studio-place-plan-note");

  function updatePlacePlanOption(){
    const allowed=businessPlanReady&&businessPlanActive;
    if(placeOption){
      placeOption.disabled=!allowed;
      placeOption.textContent=allowed?"Place":"Place · Business plan";
    }
    if(placePlanNote)placePlanNote.hidden=allowed;
    if(!allowed&&kindSelect.value==="place"){
      kindSelect.value="post";
      publishStatus.textContent=businessPlanReady?"Adding a place requires an active Business plan.":"Checking your Business plan…";
    }
  }

  async function refreshBusinessPlanAccess(){
    businessPlanReady=false;
    businessPlanActive=false;
    updatePlacePlanOption();
    const auth=window.Sho1re1Auth;
    try{
      if(!auth||typeof auth.ensureSessionToken!=="function")throw new Error("Sign in required");
      const sessionToken=await auth.ensureSessionToken();
      if(!sessionToken)throw new Error("Sign in required");
      const response=await fetch(API+"/pro-status",{
        method:"POST",
        headers:{"Content-Type":"application/json","Accept":"application/json"},
        body:JSON.stringify({sessionToken}),
        cache:"no-store"
      });
      const info=await response.json().catch(()=>({}));
      if(!response.ok||info.success!==true)throw new Error(info.error||"Plan check failed");
      businessPlanActive=info.businessActive===true;
    }catch(_){
      businessPlanActive=false;
    }finally{
      businessPlanReady=true;
      updatePlacePlanOption();
      updatePublisherFields();
    }
  }

  function updatePublisherFields(){
    updatePlacePlanOption();
    const isPlace=kindSelect.value==="place";
    placeFields.hidden=!isPlace;
    productSection.hidden=isPlace||!productFeatureReady;
    if(isPlace){productPaywall.hidden=false;productFields.hidden=true;productList.replaceChildren();renumberProducts();}
    linkInput.placeholder=isPlace?"Google Maps or website link":"Paste a YouTube or BasePic link";
    linkInput.required=isPlace;
    if(videoUploadField)videoUploadField.hidden=isPlace;
    if(videoInput&&isPlace){videoInput.value="";selectedVideoFile=null;}
    placeTypeInput.required=isPlace;
    placeSubtypeInput.required=isPlace;
    latitudeInput.required=isPlace;
    longitudeInput.required=isPlace;
    if(isPlace && !topicInput.value.trim()) topicInput.placeholder="Topic (e.g. Nature, Shopping, Heritage)";
  }
  kindSelect.addEventListener("change",updatePublisherFields);
  productUnlock.addEventListener("click",function(){productPaywall.hidden=true;productFields.hidden=false;if(!productList.children.length)addProductRow();});
  productAdd.addEventListener("click",addProductRow);
  updatePublisherFields();
  fetch(API+"/health",{cache:"no-store",headers:{"Accept":"application/json"}}).then(function(response){return response.ok?response.json():null;}).then(function(info){
    if(info&&info.features&&info.features.productAttachments===true){productFeatureReady=true;updatePublisherFields();}
    if(info&&info.features&&info.features.hashtags===true&&hashtagsField){hashtagsField.hidden=false;}
  }).catch(function(){});

  if (publishForm) publishForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const auth=window.Sho1re1Auth;
    const user=savedUser();
    if(!auth || !user || !user.email) {
      publishStatus.textContent="Sign in with Google before publishing.";
      return;
    }
    const contentKind=kindSelect.value;
    if(contentKind==="place"&&(!businessPlanReady||!businessPlanActive)){
      publishStatus.textContent="Adding a place requires an active Business plan.";
      return;
    }
    const title=document.getElementById("studio-title").value.trim();
    const topic=topicInput.value.trim();
    const hashtags=hashtagsInput.value.trim();
    let link=safeUrl(linkInput.value);
    const videoFile=contentKind!=="place"?selectedVideoFile:null;
    let videoThumbnail="";
    const latText=latitudeInput.value.trim();
    const lngText=longitudeInput.value.trim();
    const lat=latText===""?null:Number(latText);
    const lng=lngText===""?null:Number(lngText);
    const image=contentKind==="place"?safeUrl(imageInput.value):null;
    const rawProducts=contentKind!=="place"?collectProducts():[];
    const products=rawProducts.filter(function(product){return product.title||product.imageFile||product.link;});
    const hasAnyProduct=products.length>0;
    const hasInvalidProduct=products.some(function(product){return !product.title||!product.imageFile||!product.link||!safeUrl(product.link);});
    const hasProduct=hasAnyProduct&&!hasInvalidProduct;
    const type=placeTypeInput.value.trim();
    const subtype=placeSubtypeInput.value.trim();
    if(!title || !topic || (!link&&!videoFile)) {
      publishStatus.textContent="Add a title, topic and either a media link or video file."; 
      return;
    }
    if(contentKind==="place" && (!image || !type || !subtype)) {
      publishStatus.textContent="Add the place type, subtype and image URL.";
      return;
    }
    if(hasInvalidProduct){publishStatus.textContent="Choose an image and complete every product title and page link, or remove that product.";return;}
    if(products.length>MAX_PRODUCTS){publishStatus.textContent="Add up to 10 products per post.";return;}
    if(hasProduct&&contentKind==="place"){publishStatus.textContent="Product attachments are available on Posts, Reels and Long-form videos.";return;}
    if((lat===null)!==(lng===null) || (contentKind==="place" && (lat===null||lng===null)) ||
       (lat!==null && (!Number.isFinite(lat)||lat < -90||lat > 90)) ||
       (lng!==null && (!Number.isFinite(lng)||lng < -180||lng > 180))) {
      publishStatus.textContent=contentKind==="place"?"A place needs valid latitude and longitude.":"Enter both valid coordinates, or leave both empty.";
      return;
    }
    publishButton.disabled=true;
    publishStatus.textContent=hasProduct?"Publishing · "+(products.length*10)+" Dots will be charged…":"Publishing…";
    try {
      const sessionToken=await auth.ensureSessionToken();
      if(!sessionToken) throw new Error("Your Google session needs refreshing. Sign in again.");
      const sharedBy=window.Sho1re1SharedBy;
      const authorPicture=sharedBy&&typeof sharedBy.getPicture==="function"?String(sharedBy.getPicture()||""):"";
      if(videoFile){
        if(videoFile.size<1||videoFile.size>100*1024*1024)throw new Error("Videos must be 100 MB or smaller.");
        publishStatus.textContent="Uploading video to FileDitch…";
        const fileName=videoFile.name||"studio-video.mp4";
        const uploadUrl=API+"/video-upload?filename="+encodeURIComponent(fileName);
        let uploadResponse;
        try {
          uploadResponse=await fetch(uploadUrl,{
            method:"POST",
            headers:{"Content-Type":videoFile.type||"application/octet-stream","Accept":"application/json"},
            body:videoFile,
            cache:"no-store"
          });
        } catch (_) {
          throw new Error("Sawantwadi could not receive the video. Check your connection and try again.");
        }
        const uploadedVideo=await uploadResponse.json().catch(()=>({}));
        if(!uploadResponse.ok||uploadedVideo.success!==true||!uploadedVideo.url) {
          throw new Error(uploadedVideo.error||"Video upload failed (HTTP "+uploadResponse.status+").");
        }
        link=safeUrl(uploadedVideo.url);
        videoThumbnail="";
        if(!link)throw new Error("FileDitch returned an invalid video URL.");
      }
      for(let i=0;i<products.length;i++){
        publishStatus.textContent="Uploading product image "+(i+1)+" of "+products.length+"…";
        const uploadedImage=await uploadImageToImgBB(products[i].imageFile,sessionToken);
        products[i]={title:products[i].title,image:uploadedImage,link:safeUrl(products[i].link)};
        if(!products[i].image)throw new Error("ImgBB returned an invalid product image URL.");
      }
      if(!pendingPublishId)pendingPublishId=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():("studio-"+Date.now()+"-"+Math.random().toString(36).slice(2));
      const response=await fetch(API+"/studio/publish",{
        method:"POST",
        headers:{"Content-Type":"application/json","Accept":"application/json"},
        body:JSON.stringify({sessionToken,requestId:pendingPublishId,contentKind,title,topic,hashtags,link,lat,lng,image,type,subtype,authorPicture,videoThumbnail,products:hasProduct?products:[]}),
        cache:"no-store"
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok || result.success!==true) throw new Error(result.error||"Could not publish this item.");
      publishForm.reset();
      selectedVideoFile=null;
      pendingPublishId="";
      clearMapLocation();
      productList.replaceChildren();productPaywall.hidden=false;productFields.hidden=true;
      updatePublisherFields();
      publishStatus.textContent=hasProduct?"Published successfully · "+(products.length*10)+" Dots spent.":"Published successfully.";
      await load();
    } catch(error) {
      publishStatus.textContent=error.message||"Could not publish. Try again.";
    } finally {
      publishButton.disabled=false;
    }
  });

  if (locationButton) locationButton.addEventListener("click", function () {
    if (!navigator.geolocation) {
      publishStatus.textContent="Location is not available on this device.";
      return;
    }
    locationButton.disabled=true;
    publishStatus.textContent="Getting your location…";
    navigator.geolocation.getCurrentPosition(function (position) {
      setMapLocation(position.coords.latitude, position.coords.longitude);
      if (locationMap) locationMap.setView([position.coords.latitude, position.coords.longitude], 16);
      publishStatus.textContent="Location added.";
      locationButton.disabled=false;
    }, function () {
      publishStatus.textContent="Could not get location. Allow location access or enter coordinates manually.";
      locationButton.disabled=false;
    }, {enableHighAccuracy:true,timeout:12000,maximumAge:60000});
  });

  function start() {
    initializeLocationMap();
    if (!window.Sho1re1Auth) {
      let tries = 0;
      const timer = setInterval(function () {
        if (window.Sho1re1Auth || ++tries > 80) {
          clearInterval(timer);
          load();
          refreshBusinessPlanAccess();
        }
      }, 100);
      return;
    }
    load();
    refreshBusinessPlanAccess();
    if (window.Sho1re1Auth.onChange) window.Sho1re1Auth.onChange(function(){load();refreshBusinessPlanAccess();});
    window.addEventListener("sho1re1:authchange", function(){load();refreshBusinessPlanAccess();});
  }

  start();
})();