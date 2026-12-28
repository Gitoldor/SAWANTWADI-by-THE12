/* THE12 account experience — keeps the existing Sho1re1 Google auth service. */
(function(){
  "use strict";
  const root=document.getElementById("sho-account-root");
  if(!root)return;
  const topBack=document.querySelector(".account-topbar .account-back");
  function goBack(){
    // Return to the page that opened Account and request it afresh.
    // This preserves the back destination while avoiding a stale cached page.
    const previous=document.referrer;
    if(previous){
      try{
        const target=new URL(previous,window.location.href);
        if(target.origin===window.location.origin){
          window.location.replace(target.href);
          return;
        }
      }catch(_){}
    }
    if(window.history.length>1)window.history.back();
    else window.location.reload();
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
    // Stronger haptic for the Google login button area; keep it separate from the menu tap.
    mount.setAttribute("data-no-tactile-feedback","");
    mount.addEventListener("pointerdown",event=>{
      if(event.pointerType==="touch"&&navigator.vibrate){try{navigator.vibrate(180)}catch(_){}}
    },{passive:true});
    const show=()=>{if(!mount.isConnected)return;if(auth.isGoogleReady&&auth.isGoogleReady()){if(googleTimer)clearInterval(googleTimer);googleTimer=null;note.hidden=true;auth.renderButton(mount);return}if(++tries>=60){clearInterval(googleTimer);googleTimer=null;note.textContent="Please try again."}};
    show();if(!auth.isGoogleReady||!auth.isGoogleReady()){if(googleTimer)clearInterval(googleTimer);googleTimer=setInterval(show,250)}
  }
  function signedIn(auth,user){
    if(googleTimer){clearInterval(googleTimer);googleTimer=null}
    const name=user.displayName||user.googleName||"Member",email=user.email||"";
    root.innerHTML=`
      <section class="account-strip">
        <button type="button" id="sho-account-exit" class="account-exit" aria-label="Go back" title="Go back"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>
        <h1 class="account-section-title">Account</h1>
        <div class="account-profile-row">
          ${avatar(user)}
          <div class="account-identity">
            <span class="account-name">${esc(name)}</span>
            <span class="account-email">${esc(email)}</span>
          </div>
        </div>
      </section>
      <button type="button" id="sho-account-signout" class="account-signout-button">${icon("logout")}<span>Log out</span></button>`;
    busy(false);
    root.querySelector("#sho-account-exit").addEventListener("click",goBack);
    root.querySelector("#sho-account-signout").addEventListener("click",event=>{
      const button=event.currentTarget;if(button.disabled)return;
      button.disabled=true;button.setAttribute("aria-busy","true");
      try{auth.signOut()}catch(error){button.disabled=false;button.removeAttribute("aria-busy");console.error("Sho1re1 sign out failed.",error)}
    });
    const photo=root.querySelector(".account-avatar");
    if(photo&&photo.tagName==="IMG")photo.addEventListener("error",()=>{
      const el=document.createElement("span");el.className="account-avatar account-avatar-fallback";
      el.textContent=initial(user);photo.replaceWith(el)
    },{once:true});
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