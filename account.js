/* THE12 account experience — keeps the existing Sho1re1 Google auth service. */
(function(){
  "use strict";
  const root=document.getElementById("sho-account-root");
  if(!root)return;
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
    const show=()=>{if(!mount.isConnected)return;if(auth.isGoogleReady&&auth.isGoogleReady()){if(googleTimer)clearInterval(googleTimer);googleTimer=null;note.hidden=true;auth.renderButton(mount);return}if(++tries>=60){clearInterval(googleTimer);googleTimer=null;note.textContent="Please try again."}};
    show();if(!auth.isGoogleReady||!auth.isGoogleReady()){if(googleTimer)clearInterval(googleTimer);googleTimer=setInterval(show,250)}
  }
  function signedIn(auth,user){
    if(googleTimer){clearInterval(googleTimer);googleTimer=null}
    const name=user.displayName||user.googleName||"Member",saved=user.displayName||"",email=user.email||"";
    root.innerHTML=`
      <section class="account-profile-card">
        <h1 class="account-page-title">Account</h1>
        <div class="account-profile-top">
          <div class="account-avatar-wrap">${avatar(user)}</div>
          <div class="account-profile-copy"><h2 data-preview-name>${esc(name)}</h2><p>${esc(email)}</p></div>
        </div>
      </section>
      <section class="account-section">
        <div class="account-section-head"><h3>Name</h3></div>
        <form id="sho-account-name-form" class="account-edit-card">
          <div class="account-input-wrap"><input id="sho-account-name" name="displayName" maxlength="32" autocomplete="nickname" required value="${esc(saved)}" placeholder="Display name"></div>
          <div class="account-edit-actions"><button class="account-save-button" type="submit">Save changes</button></div>
          <p class="account-save-feedback" role="status" aria-live="polite"></p>
        </form>
      </section>
      <button type="button" id="sho-account-signout" class="account-signout-button">${icon("logout")} Sign out</button>`;
    busy(false);
    const form=root.querySelector("#sho-account-name-form"),input=root.querySelector("#sho-account-name"),feedback=root.querySelector(".account-save-feedback");
    const preview=root.querySelector("[data-preview-name]"),save=form.querySelector('[type="submit"]');
    input.addEventListener("input",()=>{const v=input.value.trim().replace(/\s+/g," ");preview.textContent=v||name;});
    form.addEventListener("submit",e=>{e.preventDefault();const v=input.value.trim().replace(/\s+/g," ");if(!v){feedback.textContent="Enter a name first.";input.focus();return}if(v.length>32){feedback.textContent="Use 32 characters or fewer.";return}save.disabled=true;const ok=auth.setDisplayName(v);save.disabled=false;const f=root.querySelector(".account-save-feedback");if(f)f.textContent=ok?"Your name has been saved.":"Could not save your name. Try again.";});
    root.querySelector("#sho-account-signout").addEventListener("click",event=>{const button=event.currentTarget;if(button.disabled)return;button.disabled=true;button.setAttribute("aria-busy","true");try{auth.signOut()}catch(error){button.disabled=false;button.removeAttribute("aria-busy");console.error("Sho1re1 sign out failed.",error)}});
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
  
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();