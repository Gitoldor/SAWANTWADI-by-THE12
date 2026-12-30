/* THE12 account experience — keeps the existing Sho1re1 Google auth service. */
(function(){
  "use strict";
  const root=document.getElementById("sho-account-root");
  if(!root)return;
  const topBack=document.querySelector(".account-topbar .account-back");
  function goBack(){
    // Always return to the main app page. Reusing the referrer's query and
    // hash keeps URL-based app state, while assigning the URL forces a fresh load.
    let target=new URL("index.html",window.location.href);
    try{
      const previous=document.referrer;
      if(previous){
        const ref=new URL(previous,window.location.href);
        if(ref.origin===window.location.origin){
          target=new URL("index.html",ref);
          target.search=ref.search;
          target.hash=ref.hash;
        }
      }
    }catch(_){}
    window.location.assign(target.href);
  }
  if(topBack)topBack.addEventListener("click",event=>{event.preventDefault();goBack()});
  let googleTimer=null,unsubscribe=null,lastState="";
  const paths={logout:'<path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>'};
  const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(paths[n]||"")+'</svg>';
  const esc=v=>String(v||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const initial=u=>String((u&&(u.displayName||u.googleName||u.email))||"T").trim().charAt(0).toUpperCase()||"T";
  function avatar(u){const p=u&&typeof u.picture==="string"?u.picture.trim():"";return p?'<img class="account-avatar" src="'+esc(p)+'" alt="" referrerpolicy="no-referrer">':'<span class="account-avatar account-avatar-fallback" aria-hidden="true">'+esc(initial(u))+'</span>'}
  function busy(v){root.setAttribute("aria-busy",v?"true":"false")}
  function loading(msg){root.innerHTML='<div class="account-loading"><span class="account-loader"></span><p>'+esc(msg||"Loading account")+'</p></div>';busy(true)}
  function signedOut(auth){
    root.innerHTML='<section class="account-welcome"><div class="sho-google-button" data-sho-google-button></div><p class="account-google-loading">Connecting…</p></section>';
    busy(false);
    const mount=root.querySelector("[data-sho-google-button]"),note=root.querySelector(".account-google-loading");let tries=0;
    mount.setAttribute("data-no-tactile-feedback","");
    mount.addEventListener("pointerdown",event=>{
      if(event.pointerType==="touch"&&navigator.vibrate){try{navigator.vibrate(180)}catch(_){}}
    },{passive:true});
    const show=()=>{if(!mount.isConnected)return;if(auth.isGoogleReady&&auth.isGoogleReady()){if(googleTimer)clearInterval(googleTimer);googleTimer=null;note.hidden=true;auth.renderButton(mount);return}if(++tries>=60){clearInterval(googleTimer);googleTimer=null;note.textContent="Please try again."}};
    show();if(!auth.isGoogleReady||!auth.isGoogleReady()){if(googleTimer)clearInterval(googleTimer);googleTimer=setInterval(show,250)}
  }
  const PROFILE_CACHE_PREFIX="sho1re1_profile_cache_v1:";
  const PROFILE_CACHE_V3_PREFIX="sho1re1_profile_cache_v3:";
  const PROFILE_API="https://sawantwadi-read-api.onrender.com";
  function profileCacheKey(email){return PROFILE_CACHE_V3_PREFIX+String(email||"").trim().toLowerCase()}
  function readProfileCache(email){
    const normalized=String(email||"").trim().toLowerCase();
    if(!normalized)return null;
    // Read the direct Account cache first. This is the canonical per-user copy.
    try{const raw=localStorage.getItem(profileCacheKey(normalized));if(raw){const p=JSON.parse(raw);if(p&&typeof p==="object"&&(String(p.name||"").trim()||String(p.pfp||"").trim()))return {name:String(p.name||""),pfp:String(p.pfp||""),version:Number(p.version)||0,savedAt:Number(p.savedAt)||0}}}catch(_){}
    try{const shared=window.Sho1re1Profiles&&window.Sho1re1Profiles.read(normalized);if(shared){writeProfileCache(normalized,shared);return shared}}catch(_){}
    try{const raw=localStorage.getItem(PROFILE_CACHE_PREFIX+normalized);if(raw){const p=JSON.parse(raw);if(p&&typeof p==="object"&&(String(p.name||"").trim()||String(p.pfp||"").trim())){const value={name:String(p.name||""),pfp:String(p.pfp||""),version:Number(p.version)||0};writeProfileCache(normalized,value);return value}}}catch(_){}
    return null;
  }
  function writeProfileCache(email,profile){
    const normalized=String(email||"").trim().toLowerCase();
    if(!normalized||!profile)return false;
    let value={name:String(profile.name||"").trim(),pfp:String(profile.pfp||"").trim(),version:Number(profile.version)||0,savedAt:Date.now()};
    // Let the shared cache merge incomplete responses before writing the canonical v3 copy.
    try{
      if(window.Sho1re1Profiles&&typeof window.Sho1re1Profiles.write==="function"){
        value=window.Sho1re1Profiles.write(normalized,value)||value;
      }
    }catch(_){}
    let stored=false;
    try{
      const key=profileCacheKey(normalized);
      localStorage.setItem(key,JSON.stringify(value));
      const check=JSON.parse(localStorage.getItem(key)||"null");
      stored=!!(check&&(check.name||check.pfp));
    }catch(error){console.warn("Direct profile cache write failed.",error)}
    try{localStorage.setItem(PROFILE_CACHE_PREFIX+normalized,JSON.stringify(value))}catch(_){}
    return stored;
  }
  async function fetchServerProfile(auth){
    if(!auth||typeof auth.ensureSessionToken!=="function")throw new Error("Session unavailable");
    const token=await auth.ensureSessionToken();
    const response=await fetch(PROFILE_API+"/profile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"get",sessionToken:token})});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data.success)throw new Error(data.error||"Profile unavailable");
    return data.profile||{};
  }
  function signedIn(auth,user,profile){
    if(googleTimer){clearInterval(googleTimer);googleTimer=null}
    const name=profile.name||user.displayName||user.googleName||"Member",email=user.email||"";
    const profileUser=Object.assign({},user,{displayName:name,picture:profile.pfp||user.picture||""});
    root.innerHTML=`
      <section class="account-strip">
        <button type="button" id="sho-account-exit" class="account-exit" aria-label="Go back" title="Go back"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>
        <h1 class="account-section-title">Account</h1>
        <div class="account-profile-row">
          ${avatar(profileUser)}
          <div class="account-identity">
            <span class="account-name">${esc(name)}</span>
            <span class="account-email">${esc(email)}</span>
          </div>
        </div>
        <div class="account-follow-stats" aria-label="Followers and following">
          <button type="button" id="accountFollowers"><strong>0</strong><span>Followers</span></button>
          <button type="button" id="accountFollowing"><strong>0</strong><span>Following</span></button>
        </div>
        <div class="account-follow-modal" id="accountFollowModal" hidden>
          <section class="account-follow-sheet" role="dialog" aria-modal="true" aria-labelledby="accountFollowTitle">
            <header><strong id="accountFollowTitle">Followers</strong><button type="button" id="accountFollowClose" aria-label="Close">×</button></header>
            <div id="accountFollowList"><p>Loading…</p></div>
          </section>
        </div>
        <button type="button" class="account-profile-edit-toggle" id="sho-profile-edit-toggle">Edit profile</button>
        <section class="account-profile-editor" id="sho-profile-editor" hidden>
          <div class="account-editor-heading"><span class="account-editor-title">Edit your profile</span><span class="account-editor-subtitle">Make it yours</span></div>
          <input id="sho-profile-photo" type="file" accept="image/*" hidden>
          <button type="button" class="account-photo-picker" id="sho-profile-photo-button" aria-label="Choose a profile photo">
            <span class="account-photo-picker-avatar">${avatar(profileUser)}</span>
            <span class="account-photo-picker-copy"><strong>Profile photo</strong><small>Tap to choose a new picture</small></span>
            <span class="account-photo-picker-action">Change</span>
          </button>
          <label class="account-profile-label" for="sho-profile-name">Display name</label>
          <input class="account-profile-name" id="sho-profile-name" type="text" maxlength="32" autocomplete="name" placeholder="Your name" value="${esc(name)}">
          <div class="account-profile-edit-actions">
            <button type="button" class="account-profile-cancel" id="sho-profile-cancel">Cancel</button>
            <button type="button" class="account-profile-save" id="sho-profile-save">Save changes</button>
          </div>
          <p class="account-profile-status" id="sho-profile-status" aria-live="polite"></p>
        </section>
      </section>
      <button type="button" id="sho-account-signout" class="account-signout-button">${icon("logout")}<span>Log out</span></button>`;
    busy(false);
    root.querySelector("#sho-account-exit").addEventListener("click",goBack);
    const ownFollowers=root.querySelector("#accountFollowers");
    const ownFollowing=root.querySelector("#accountFollowing");
    const followModal=root.querySelector("#accountFollowModal");
    const followTitle=root.querySelector("#accountFollowTitle");
    const followList=root.querySelector("#accountFollowList");
    const closeFollow=root.querySelector("#accountFollowClose");
    async function ownFollowRequest(action,listType){
      const token=auth.getSessionToken?auth.getSessionToken():"";
      const response=await fetch(PROFILE_API+"/follow",{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify({action,targetEmail:email,sessionToken:token||"",listType:listType||""})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||!data.success)throw new Error(data.error||"Follow data unavailable");
      return data;
    }
    ownFollowRequest("status").then(data=>{
      ownFollowers.querySelector("strong").textContent=Number(data.stats.followers||0).toLocaleString();
      ownFollowing.querySelector("strong").textContent=Number(data.stats.following||0).toLocaleString();
    }).catch(()=>{});
    async function showOwnFollowList(type){
      followModal.hidden=false;
      followTitle.textContent=type==="following"?"Following":"Followers";
      followList.textContent="Loading…";
      try{
        const data=await ownFollowRequest("list",type);
        followList.replaceChildren();
        if(!data.users.length){const empty=document.createElement("p");empty.className="account-follow-empty";empty.textContent=type==="following"?"Not following anyone yet.":"No followers yet.";followList.appendChild(empty);return}
        for(const person of data.users){
          const row=document.createElement("div");row.className="account-follow-person";
          const photo=String(person.pfp||"");
          if(photo&&/^https:\/\//i.test(photo)){const img=document.createElement("img");img.src=photo;img.alt="";img.loading="lazy";row.appendChild(img)}
          else{const initials=document.createElement("span");initials.className="account-follow-fallback";initials.textContent=String(person.name||"S").charAt(0).toUpperCase();row.appendChild(initials)}
          const name=document.createElement("span");name.textContent=String(person.name||"Sawantwadi user");row.appendChild(name);followList.appendChild(row);
        }
      }catch(_){followList.textContent="Couldn't load this list. Try again."}
    }
    ownFollowers.addEventListener("click",()=>showOwnFollowList("followers"));
    ownFollowing.addEventListener("click",()=>showOwnFollowList("following"));
    closeFollow.addEventListener("click",()=>{followModal.hidden=true});
    followModal.addEventListener("click",event=>{if(event.target===followModal)followModal.hidden=true});

    const editToggle=root.querySelector("#sho-profile-edit-toggle");
    const editor=root.querySelector("#sho-profile-editor");
    const profileName=root.querySelector("#sho-profile-name");
    const photoInput=root.querySelector("#sho-profile-photo");
    const photoButton=root.querySelector("#sho-profile-photo-button");
    const profileSave=root.querySelector("#sho-profile-save");
    const profileStatus=root.querySelector("#sho-profile-status");
    const currentPhoto=root.querySelector(".account-profile-row .account-avatar");
    let savedPfp=String(profile.pfp||"");
    const cancelEdit=root.querySelector("#sho-profile-cancel");
    const originalName=name;
    function closeEditor(){
      editor.hidden=true;editToggle.textContent="Edit profile";
      profileName.value=originalName;photoInput.value="";profileStatus.textContent="";
      const live=root.querySelector(".account-profile-row .account-avatar");
      if(live){
        if(savedPfp){if(live.tagName!=="IMG"){const img=document.createElement("img");img.className="account-avatar";img.alt="";img.referrerPolicy="no-referrer";live.replaceWith(img)}const img=root.querySelector(".account-profile-row .account-avatar");img.src=savedPfp}
        else if(live.tagName==="IMG"){const span=document.createElement("span");span.className="account-avatar account-avatar-fallback";span.textContent=initial(profileUser);live.replaceWith(span)}
      }
      const picker=root.querySelector(".account-photo-picker-avatar");if(picker)picker.innerHTML=avatar(profileUser);
    }
    editToggle.addEventListener("click",()=>{
      editor.hidden=!editor.hidden;
      editToggle.textContent=editor.hidden?"Edit profile":"Close editor";
      if(!editor.hidden){profileName.value=name;profileStatus.textContent="";profileName.focus({preventScroll:true})}
    });
    cancelEdit.addEventListener("click",closeEditor);
    photoButton.addEventListener("click",()=>photoInput.click());
    photoInput.addEventListener("change",()=>{
      const file=photoInput.files&&photoInput.files[0];if(!file)return;
      if(file.size>16*1024*1024){profileStatus.textContent="Choose an image smaller than 16 MB.";photoInput.value="";return}
      const preview=URL.createObjectURL(file);
      let image=root.querySelector(".account-profile-row .account-avatar");
      if(!image||image.tagName!=="IMG"){
        const replacement=document.createElement("img");replacement.className="account-avatar";replacement.alt="";replacement.referrerPolicy="no-referrer";
        if(image)image.replaceWith(replacement);image=replacement;
      }
      image.src=preview;
      const picker=root.querySelector(".account-photo-picker-avatar");if(picker)picker.innerHTML='<img class="account-avatar" src="'+esc(preview)+'" alt="">';
      profileStatus.textContent="New photo selected. Save to publish it.";
    });
    profileSave.addEventListener("click",async()=>{
      const nextName=String(profileName.value||"").trim().replace(/\\s+/g," ");
      if(!nextName){profileStatus.textContent="Enter your profile name first.";return}
      profileSave.disabled=true;profileStatus.textContent="Saving profile…";
      try{
        if(typeof auth.ensureSessionToken!=="function")throw new Error("Sign in with Google again.");
        const token=await auth.ensureSessionToken();
        let pfp=savedPfp;
        const file=photoInput.files&&photoInput.files[0];
        if(file){
          const bytes=new Uint8Array(await file.arrayBuffer());let binary="";for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
          const upload=await fetch("https://sho1re1-payments.onrender.com/api/images/upload",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({email,sessionToken:token,sub:user.sub||"",name:user.displayName||user.googleName||"",fileName:file.name||"profile-image",mimeType:file.type,imageBase64:btoa(binary)})});
          const result=await upload.json().catch(()=>({}));
          if(!upload.ok||!result.success||!result.image||!result.image.image_url)throw new Error(result.error||"Photo upload failed.");
          pfp=result.image.image_url;
        }
        const response=await fetch(PROFILE_API+"/profile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"save",sessionToken:token,name:nextName,pfp})});
        const data=await response.json().catch(()=>({}));
        if(!response.ok||!data.success)throw new Error(data.error||"Could not save profile.");
        const saved={name:String(data.profile&&data.profile.name||nextName),pfp:String(data.profile&&data.profile.pfp||pfp),version:Number(data.profile&&data.profile.version)||Math.floor(Date.now()/1000)};
        writeProfileCache(email,saved);savedPfp=saved.pfp;
        const updatedUser=Object.assign({},user,{displayName:saved.name,picture:saved.pfp||user.picture||""});
        signedIn(auth,updatedUser,saved);
      }catch(error){profileStatus.textContent=error.message||"Could not save profile.";profileSave.disabled=false}
    });
    root.querySelector("#sho-account-signout").addEventListener("click",event=>{
      const button=event.currentTarget;if(button.disabled)return;
      button.disabled=true;button.setAttribute("aria-busy","true");
      try{auth.signOut()}catch(error){button.disabled=false;button.removeAttribute("aria-busy");console.error("Sho1re1 sign out failed.",error)}
    });
    const photo=root.querySelector(".account-avatar");
    if(photo&&photo.tagName==="IMG")photo.addEventListener("error",()=>{
      const el=document.createElement("span");el.className="account-avatar account-avatar-fallback";
      el.textContent=initial(profileUser);photo.replaceWith(el)
    },{once:true});
  }
  let profileLoadEmail="";
  async function renderSignedIn(auth,user){
    const email=String(user.email||"").trim(),fallback={name:user.displayName||user.googleName||"Member",pfp:""};
    const cached=readProfileCache(email);
    // Paint from local storage immediately; the server is only consulted
    // once when this account has no profile cached on this device.
    signedIn(auth,user,cached||fallback);
    if(cached||profileLoadEmail===email.toLowerCase())return;
    profileLoadEmail=email.toLowerCase();
    try{
      const serverProfile=await fetchServerProfile(auth);
      const profile={name:String(serverProfile.name||fallback.name),pfp:String(serverProfile.pfp||""),version:Number(serverProfile.version)||0};
      const cacheStored=writeProfileCache(email,profile);
      if(!cacheStored)console.warn("Database profile was fetched but could not be persisted to this device.");
      if(window.Sho1re1Auth&&window.Sho1re1Auth.getUser){
        const current=window.Sho1re1Auth.getUser();
        if(current&&String(current.email||"").toLowerCase()===email.toLowerCase())signedIn(auth,current,profile);
      }
    }catch(error){console.warn("Could not refresh account profile.",error)}
  }
  function render(){
    const auth=window.Sho1re1Auth;if(!auth){loading("Starting account service");return}
    const user=auth.getUser?auth.getUser():null;
    const state=user&&user.email?"in:"+user.email+":"+(user.displayName||""):"out";
    if(state===lastState&&root.dataset.rendered==="1")return;
    lastState=state;root.dataset.rendered="1";
    if(user&&user.email)renderSignedIn(auth,user);else{profileLoadEmail="";signedOut(auth);}
  }
  function start(){
    if(window.Sho1re1Auth){render();if(!unsubscribe&&window.Sho1re1Auth.onChange)unsubscribe=window.Sho1re1Auth.onChange(()=>{lastState="";render()});return}
    loading("Starting account service");let n=0;const t=setInterval(()=>{if(window.Sho1re1Auth){clearInterval(t);start()}else if(++n>=60){clearInterval(t);root.innerHTML='<div class="account-error"><h2>Account unavailable</h2><p>We could not start sign-in. Check your connection and refresh.</p><button class="account-save-button" id="account-retry" type="button">Try again</button></div>';root.querySelector("#account-retry").addEventListener("click",()=>location.reload());busy(false)}},250);
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();