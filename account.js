/* THE12 account experience — keeps the existing Sho1re1 Google auth service. */
(function(){
  "use strict";
  const root=document.getElementById("sho-account-root");
  if(!root)return;
  let googleTimer=null,unsubscribe=null,lastState="";
  const paths={
    mail:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
    user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.2 3.2-5 7-5s6.2 1.8 7 5"/>',
    shield:'<path d="M12 3 19 6v5c0 4.6-2.8 7.8-7 10-4.2-2.2-7-5.4-7-10V6l7-3Z"/><path d="m9 12 2 2 4-4"/>',
    logout:'<path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
    edit:'<path d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z"/>'
  };
  const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(paths[n]||"")+'</svg>';
  const esc=v=>String(v||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const initial=u=>String((u&&(u.displayName||u.googleName||u.email))||"T").trim().charAt(0).toUpperCase()||"T";
  function avatar(u){const p=u&&typeof u.picture==="string"?u.picture.trim():"";return p?'<img class="account-avatar" src="'+esc(p)+'" alt="" referrerpolicy="no-referrer">':'<span class="account-avatar account-avatar-fallback" aria-hidden="true">'+esc(initial(u))+'</span>'}
  function busy(v){root.setAttribute("aria-busy",v?"true":"false")}
  function loading(msg){root.innerHTML='<div class="account-loading"><span class="account-loader"></span><p>'+esc(msg||"Loading account")+'</p></div>';busy(true)}
  function greeting(){const h=new Date().getHours();return h<12?"GOOD MORNING":h<17?"GOOD AFTERNOON":"GOOD EVENING"}
  function signedOut(auth){
    root.innerHTML='<section class="account-welcome"><div class="account-welcome-mark">12</div><h2>Welcome back.</h2><p class="account-description">Sign in once to use your profile and contributions across THE12.</p><div class="account-google-wrap"><div class="sho-google-button" data-sho-google-button></div><p class="account-google-loading">Connecting to Google…</p></div><p class="account-privacy-note">'+icon("shield")+' Secure sign-in with Google</p></section><a class="account-back-link" href="index.html">← Back to exploring</a>';
    busy(false);
    const mount=root.querySelector("[data-sho-google-button]"),note=root.querySelector(".account-google-loading");let tries=0;
    const show=()=>{if(!mount.isConnected)return;if(auth.isGoogleReady&&auth.isGoogleReady()){if(googleTimer)clearInterval(googleTimer);googleTimer=null;note.hidden=true;auth.renderButton(mount);return}if(++tries>=60){clearInterval(googleTimer);googleTimer=null;note.textContent="Google sign-in is taking longer than expected. Refresh to try again."}};
    show();if(!auth.isGoogleReady||!auth.isGoogleReady()){if(googleTimer)clearInterval(googleTimer);googleTimer=setInterval(show,250)}
  }
  function signedIn(auth,user){
    if(googleTimer){clearInterval(googleTimer);googleTimer=null}
    const name=user.displayName||user.googleName||"THE12 member",saved=user.displayName||"",email=user.email||"Google account";
    root.innerHTML=`
      <section class="account-profile-card">
        <div class="account-profile-top">
          <div class="account-avatar-wrap">${avatar(user)}</div>
          <div class="account-profile-copy"><p class="account-profile-label">${greeting()}</p><h2 data-preview-name>${esc(name)}</h2><p>${esc(email)}</p></div>
        </div>
        <div class="account-profile-bottom"><span>THE12 profile</span><strong>PERSONAL ACCOUNT</strong></div>
      </section>
      <section class="account-section">
        <div class="account-section-head"><h3>Personal details</h3><span>VISIBLE ON YOUR PROFILE</span></div>
        <form id="sho-account-name-form" class="account-edit-card">
          <div class="account-edit-head"><strong>Display name</strong><button type="button" id="account-reset-name">Reset</button></div>
          <label for="sho-account-name">Your name</label>
          <div class="account-input-wrap"><input id="sho-account-name" name="displayName" maxlength="32" autocomplete="nickname" required value="${esc(saved)}" placeholder="Add a display name"></div>
          <p class="account-field-help">This is the name shown with your posts and contributions.</p>
          <div class="account-edit-actions"><button class="account-save-button" type="submit">Save changes</button></div>
          <p class="account-save-feedback" role="status" aria-live="polite"></p>
        </form>
      </section>
      <section class="account-section">
        <div class="account-section-head"><h3>Sign-in method</h3><span>GOOGLE</span></div>
        <div class="account-setting-row"><span class="account-setting-icon">${icon("mail")}</span><div class="account-setting-copy"><strong>Email address</strong><span>${esc(email)}</span></div><button type="button" class="account-row-action" id="account-copy-email" aria-label="Copy email">↗</button></div>
        <p class="account-info-note">Your email is managed by Google and cannot be changed here. Your profile details are saved on this device.</p>
      </section>
      <button type="button" id="sho-account-signout" class="account-signout-button">${icon("logout")} Sign out of this device</button>`;
    busy(false);
    const form=root.querySelector("#sho-account-name-form"),input=root.querySelector("#sho-account-name"),feedback=root.querySelector(".account-save-feedback");
    const preview=root.querySelector("[data-preview-name]"),save=form.querySelector('[type="submit"]');
    input.addEventListener("input",()=>{const v=input.value.trim().replace(/\s+/g," ");preview.textContent=v||name;});
    root.querySelector("#account-reset-name").addEventListener("click",()=>{input.value=saved;preview.textContent=name;feedback.textContent="Name reset.";});
    form.addEventListener("submit",e=>{e.preventDefault();const v=input.value.trim().replace(/\s+/g," ");if(!v){feedback.textContent="Enter a name first.";input.focus();return}if(v.length>32){feedback.textContent="Use 32 characters or fewer.";return}save.disabled=true;const ok=auth.setDisplayName(v);save.disabled=false;const f=root.querySelector(".account-save-feedback");if(f)f.textContent=ok?"Your name has been saved.":"Could not save your name. Try again.";});
    root.querySelector("#account-copy-email").addEventListener("click",async e=>{const b=e.currentTarget;try{await navigator.clipboard.writeText(email);b.textContent="✓";b.setAttribute("aria-label","Email copied")}catch(_){b.setAttribute("aria-label","Copy unavailable")}});
    root.querySelector("#sho-account-signout").addEventListener("click",()=>{if(!window.confirm("Sign out of this device?"))return;auth.signOut();lastState="";render()});
    const photo=root.querySelector(".account-avatar");if(photo&&photo.tagName==="IMG")photo.addEventListener("error",()=>{const el=document.createElement("span");el.className="account-avatar account-avatar-fallback";el.textContent=initial(user);photo.replaceWith(el)},{once:true});
  }
  function render(){
    const auth=window.Sho1re1Auth;if(!auth){loading("Starting account service");return}
    const user=auth.getUser?auth.getUser():null;
    const state=user&&user.email?"in:"+user.email+":"+(user.displayName||""):"out";
    if(state===lastState&&root.dataset.rendered==="1")return;
    lastState=state;root.dataset.rendered="1";
    if(user&&user.email)signedIn(auth,user);else signedOut(auth);
  }
  function start(){
    if(window.Sho1re1Auth){render();if(!unsubscribe&&window.Sho1re1Auth.onChange)unsubscribe=window.Sho1re1Auth.onChange(()=>{lastState="";render()});return}
    loading("Starting account service");let n=0;const t=setInterval(()=>{if(window.Sho1re1Auth){clearInterval(t);start()}else if(++n>=60){clearInterval(t);root.innerHTML='<div class="account-error"><h2>Account unavailable</h2><p>We could not start sign-in. Check your connection and refresh.</p><button class="account-save-button" id="account-retry" type="button">Try again</button></div>';root.querySelector("#account-retry").addEventListener("click",()=>location.reload());busy(false)}},250);
  }
  const refresh=document.getElementById("account-top-action");if(refresh)refresh.addEventListener("click",()=>{lastState="";render();refresh.style.transform="rotate(180deg)";setTimeout(()=>refresh.style.transform="",300)});
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();