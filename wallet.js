(function(){"use strict";const API="https://sho1re1-payments.onrender.com",PENDING="sho1re1_coin_pending_v1",WEEKLY_PENDING="sho1re1_dots_weekly_pending_v1";const $=id=>document.getElementById(id);let activeEmail="",loading=false,verifying=false;function say(t){$("coin-message").textContent=t||""}function auth(){return window.Sho1re1Auth||null}function user(){try{return auth()&&auth().getUser?auth().getUser():JSON.parse(localStorage.getItem("sho1re1_google_profile_v1")||"null")}catch(_){return null}}async function token(){const a=auth();if(!a)throw new Error("Google sign-in is still loading.");let t=a.ensureSessionToken?await a.ensureSessionToken():(a.getSessionToken?a.getSessionToken():"");if(!t)throw new Error("Please confirm your Google sign-in and try again.");return t}function bodyFor(u,t){const a=auth();let credential="";try{credential=a&&a.getCredential?a.getCredential():""}catch(_){}return{email:u.email,sub:u.sub||"",name:u.displayName||u.googleName||"",sessionToken:t,credential:credential||undefined}}function renderHistory(items){const box=$("coin-history");box.replaceChildren();if(!items||!items.length){const e=document.createElement("div");e.className="coin-empty";e.textContent="No transactions yet. Your coin activity will appear here.";box.appendChild(e);return}items.forEach(item=>{const row=document.createElement("div");row.className="coin-history-row";const copy=document.createElement("div");copy.className="coin-history-copy";const title=document.createElement("div");title.className="coin-history-title";title.textContent=item.note||"Dots activity";const date=document.createElement("div");date.className="coin-history-date";date.textContent=item.createdAt?new Date(item.createdAt*1000).toLocaleString():"";copy.append(title,date);const delta=document.createElement("div");delta.className="coin-history-delta "+(Number(item.delta)>=0?"plus":"");delta.textContent=(Number(item.delta)>0?"+":"")+Number(item.delta).toLocaleString();row.append(copy,delta);box.appendChild(row)})}async function load(){if(loading)return;loading=true;const u=user();if(!u||!u.email){activeEmail="";$("coin-balance").textContent="—";$("coin-account").textContent="Not signed in";$("coin-signin").hidden=false;renderHistory([]);const a=auth();if(a&&a.renderButton)a.renderButton($("coin-signin").querySelector("[data-sho-google-button]"));document.querySelectorAll("[data-pack]").forEach(b=>{b.disabled=true;b.textContent="Unavailable"});loading=false;return}const email=String(u.email).trim().toLowerCase();activeEmail=email;$("coin-signin").hidden=true;$("coin-account").textContent=email;$("coin-balance").textContent="…";say("Loading your wallet…");try{const sessionToken=await token();const r=await fetch(API+"/api/coins",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(bodyFor(u,sessionToken)),cache:"no-store"});const d=await r.json();if(!r.ok||!d.success)throw new Error(d.error||"Wallet couldn't be loaded.");if(activeEmail!==email)return;$("coin-balance").textContent=Number(d.balance||0).toLocaleString();renderHistory(d.transactions||[]);renderWeeklyStatus(d.weeklyPackage);$("coin-topup-state").textContent=d.topupsEnabled?"Available":"Paused";$("coin-topup-note").textContent=d.topupsEnabled?"Choose a pack to add coins to this Google account.":"Top-ups are paused for now. Your existing Dot balance remains available.";document.querySelectorAll("[data-pack]").forEach(b=>{b.disabled=!d.topupsEnabled;b.textContent=({starter:"₹10.00",plus:"₹50.00",value:"₹100.00",big:"₹200.00",mega:"₹500.00",ultimate:"₹1,000.00"})[b.dataset.pack]||"Buy"});say("")}catch(e){$("coin-balance").textContent="—";renderHistory([]);say(e.message||"Wallet unavailable. Try again.")}finally{loading=false}}async function startTopup(packId){const u=user();if(!u||!u.email){say("Sign in with Google before topping up.");return}const buttons=[...document.querySelectorAll("[data-pack]")];buttons.forEach(b=>b.disabled=true);say("Creating a secure top-up order…");try{const sessionToken=await token();const r=await fetch(API+"/api/coins/orders",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),packId}),cache:"no-store"});const d=await r.json();if(!r.ok||!d.success||!d.order)throw new Error(d.error||"Could not create the top-up order.");localStorage.setItem(PENDING,JSON.stringify({orderId:d.order.orderId,email:String(u.email).toLowerCase()}));const target=d.order.upiIntent||d.order.checkoutUrl;if(!target)throw new Error("The gateway did not return a payment link.");location.href=target}catch(e){say(e.message||"Top-up could not start.");buttons.forEach(b=>b.disabled=false);load()}}async function verifyPending(){if(verifying)return;let p;try{p=JSON.parse(localStorage.getItem(PENDING)||"null")}catch(_){p=null}const u=user();if(!p||!u||String(u.email).toLowerCase()!==p.email)return;verifying=true;try{const sessionToken=await token();const r=await fetch(API+"/api/coins/verify",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),orderId:p.orderId}),cache:"no-store"});const d=await r.json();if(r.ok&&d.status==="paid"){localStorage.removeItem(PENDING);say("Top-up confirmed. Your Dots have been added.");await load()}else if(!r.ok){say(d.error||"Couldn't verify the payment yet.")}}catch(e){say(e.message||"Payment verification will retry when you return.")}finally{verifying=false}}function renderWeeklyStatus(item){
const box=$("coin-weekly-status"),copy=$("coin-weekly-status-copy");if(!box||!copy)return;
if(!item||!item.active){box.hidden=true;copy.textContent="";return}
const expiry=Number(item.expiresAt)||0,next=Number(item.nextCreditAt)||0;
const date=expiry?new Date(expiry*1000).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"}):"";
const nextDate=next?new Date(next*1000).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"}):"";
const name=String(item.packageId||"").replace("dots_","₹").toUpperCase();
box.hidden=false;
copy.textContent="Active monthly package "+name+". "+Number(item.dotsPerWeek||0).toLocaleString()+" Dots are credited every 7 days. "+(nextDate?"Next credit: "+nextDate+". ":"")+"Package expires: "+date+". No weekly payment or automatic renewal.";
}
async function loadMonthlyPackages(){
const buttons=[...document.querySelectorAll("[data-weekly-pack]")];
try{
const r=await fetch(API+"/api/dots/packages",{headers:{"Accept":"application/json"},cache:"no-store"}),d=await r.json();
if(!r.ok||!d.success)throw new Error(d.error||"Monthly packages unavailable.");
const u=user();
buttons.forEach(b=>{
const p=(d.packages||[]).find(x=>x.id===b.dataset.weeklyPack);
const available=!!(p&&p.available&&u&&u.email);
b.disabled=!available;
b.textContent=p&&p.available?"₹"+Number(p.priceInr).toFixed(0)+" / month":(p&&p.priceInr>0?"Unavailable":"Price pending");
});
$("coin-weekly-note").textContent="One payment covers 30 days. Dots are credited immediately, then every 7 days. No weekly payment and no automatic renewal.";
}catch(e){
buttons.forEach(b=>{b.disabled=true;b.textContent="Unavailable"});
$("coin-weekly-note").textContent="Monthly packages could not be loaded. Your existing Dots balance is safe.";
}
}
async function startMonthlyPackage(packageId){
const u=user();if(!u||!u.email){say("Sign in with Google before buying a monthly package.");return}
const buttons=[...document.querySelectorAll("[data-weekly-pack]")];buttons.forEach(b=>b.disabled=true);
say("Creating your 30-day Dots package order…");
try{
const sessionToken=await token();
const r=await fetch(API+"/api/dots/packages/orders",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),packageId}),cache:"no-store"});
const d=await r.json();if(!r.ok||!d.success||!d.order)throw new Error(d.error||"Could not create the monthly package order.");
localStorage.setItem(WEEKLY_PENDING,JSON.stringify({type:"monthly",orderId:d.order.orderId,email:String(u.email).toLowerCase()}));
const target=d.order.upiIntent||d.order.checkoutUrl;if(!target)throw new Error("The gateway did not return a payment link.");
location.href=target;
}catch(e){say(e.message||"Monthly package checkout could not start.");loadMonthlyPackages();}
}
let verifyingWeekly=false,lastWeeklyVerify=0;
async function verifyWeeklyPending(){
if(verifyingWeekly||Date.now()-lastWeeklyVerify<12000)return;
let p;try{p=JSON.parse(localStorage.getItem(WEEKLY_PENDING)||"null")}catch(_){p=null}
const u=user();if(!p||!u||String(u.email).toLowerCase()!==p.email)return;
verifyingWeekly=true;lastWeeklyVerify=Date.now();
try{
const sessionToken=await token();
const r=await fetch(API+"/api/dots/packages/verify",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),orderId:p.orderId}),cache:"no-store"});
const d=await r.json();
if(r.ok&&d.status==="paid"){localStorage.removeItem(WEEKLY_PENDING);say("Monthly package confirmed. "+Number(d.dotsAdded||0).toLocaleString()+" Dots added to your main balance.");await load();await loadMonthlyPackages();}
else if(!r.ok)say(d.error||"Monthly package payment is not verified yet.");
}catch(e){say(e.message||"Payment verification will retry when you return.");}
finally{verifyingWeekly=false;}
}
document.querySelectorAll("[data-pack]").forEach(b=>b.addEventListener("click",()=>{if(!b.disabled)startTopup(b.dataset.pack)}));
document.querySelectorAll("[data-weekly-pack]").forEach(b=>b.addEventListener("click",()=>{if(!b.disabled)startMonthlyPackage(b.dataset.weeklyPack)}));window.addEventListener("sho1re1:authchange",()=>{load();loadMonthlyPackages();});window.addEventListener("sho1re1:credential",()=>{load();loadMonthlyPackages();});window.addEventListener("pageshow",()=>{load();loadMonthlyPackages();verifyPending();verifyWeeklyPending()});window.addEventListener("focus",()=>{verifyPending();verifyWeeklyPending()});document.addEventListener("visibilitychange",()=>{if(!document.hidden){verifyPending();verifyWeeklyPending()}});setInterval(()=>{if(!document.hidden){verifyPending();verifyWeeklyPending()}},6000);if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{load();loadMonthlyPackages();verifyPending();verifyWeeklyPending()},{once:true});else{load();loadMonthlyPackages();verifyPending();verifyWeeklyPending()}})();