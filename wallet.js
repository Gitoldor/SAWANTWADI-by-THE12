(function(){"use strict";const API="https://sho1re1-payments.onrender.com",PENDING="sho1re1_coin_pending_v1",WEEKLY_PENDING="sho1re1_dots_weekly_pending_v1";const $=id=>document.getElementById(id);let activeEmail="",loading=false,verifying=false;function say(t){$("coin-message").textContent=t||""}function auth(){return window.Sho1re1Auth||null}function user(){try{return auth()&&auth().getUser?auth().getUser():JSON.parse(localStorage.getItem("sho1re1_google_profile_v1")||"null")}catch(_){return null}}async function token(){const a=auth();if(!a)throw new Error("Google sign-in is still loading.");let t=a.getSessionToken?a.getSessionToken():"";if(!t&&a.ensureSessionToken)t=await a.ensureSessionToken();if(!t)throw new Error("Please confirm your Google sign-in and try again.");return t}function bodyFor(u,t){return{email:u.email,sub:u.sub||"",name:u.displayName||u.googleName||"",sessionToken:t}}function renderHistory(items){const box=$("coin-history");box.replaceChildren();if(!items||!items.length){const e=document.createElement("div");e.className="coin-empty";e.textContent="No transactions yet. Your coin activity will appear here.";box.appendChild(e);return}items.forEach(item=>{const row=document.createElement("div");row.className="coin-history-row";const copy=document.createElement("div");copy.className="coin-history-copy";const title=document.createElement("div");title.className="coin-history-title";title.textContent=item.note||"Dots activity";const date=document.createElement("div");date.className="coin-history-date";date.textContent=item.createdAt?new Date(item.createdAt*1000).toLocaleString():"";copy.append(title,date);const delta=document.createElement("div");delta.className="coin-history-delta "+(Number(item.delta)>=0?"plus":"");delta.textContent=(Number(item.delta)>0?"+":"")+Number(item.delta).toLocaleString();row.append(copy,delta);box.appendChild(row)})}async function load(){if(loading)return;loading=true;const u=user();if(!u||!u.email){activeEmail="";$("coin-balance").textContent="—";$("coin-account").textContent="Not signed in";$("coin-signin").hidden=false;renderHistory([]);const a=auth();if(a&&a.renderButton)a.renderButton($("coin-signin").querySelector("[data-sho-google-button]"));document.querySelectorAll("[data-pack]").forEach(b=>{b.disabled=true;b.textContent="Unavailable"});loading=false;return}const email=String(u.email).trim().toLowerCase();activeEmail=email;$("coin-signin").hidden=true;$("coin-account").textContent=email;$("coin-balance").textContent="…";say("Loading your wallet…");try{const sessionToken=await token();const r=await fetch(API+"/api/coins",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(bodyFor(u,sessionToken)),cache:"no-store"});const d=await r.json();if(!r.ok||!d.success)throw new Error(d.error||"Wallet couldn't be loaded.");if(activeEmail!==email)return;$("coin-balance").textContent=Number(d.balance||0).toLocaleString();renderHistory(d.transactions||[]);renderWeeklyStatus(d.weeklyPackage);$("coin-topup-state").textContent=d.topupsEnabled?"Available":"Paused";$("coin-topup-note").textContent=d.topupsEnabled?"Choose a pack to add coins to this Google account.":"Top-ups are paused for now. Your existing Dot balance remains available.";document.querySelectorAll("[data-pack]").forEach(b=>{b.disabled=!d.topupsEnabled;b.textContent=({starter:"₹10.00",plus:"₹50.00",value:"₹100.00"})[b.dataset.pack]||"Buy"});say("")}catch(e){$("coin-balance").textContent="—";renderHistory([]);say(e.message||"Wallet unavailable. Try again.")}finally{loading=false}}async function startTopup(packId){const u=user();if(!u||!u.email){say("Sign in with Google before topping up.");return}const buttons=[...document.querySelectorAll("[data-pack]")];buttons.forEach(b=>b.disabled=true);say("Creating a secure top-up order…");try{const sessionToken=await token();const r=await fetch(API+"/api/coins/orders",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),packId}),cache:"no-store"});const d=await r.json();if(!r.ok||!d.success||!d.order)throw new Error(d.error||"Could not create the top-up order.");localStorage.setItem(PENDING,JSON.stringify({orderId:d.order.orderId,email:String(u.email).toLowerCase()}));const target=d.order.upiIntent||d.order.checkoutUrl;if(!target)throw new Error("The gateway did not return a payment link.");location.href=target}catch(e){say(e.message||"Top-up could not start.");buttons.forEach(b=>b.disabled=false);load()}}async function verifyPending(){if(verifying)return;let p;try{p=JSON.parse(localStorage.getItem(PENDING)||"null")}catch(_){p=null}const u=user();if(!p||!u||String(u.email).toLowerCase()!==p.email)return;verifying=true;try{const sessionToken=await token();const r=await fetch(API+"/api/coins/verify",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),orderId:p.orderId}),cache:"no-store"});const d=await r.json();if(r.ok&&d.status==="paid"){localStorage.removeItem(PENDING);say("Top-up confirmed. Your Dots have been added.");await load()}else if(!r.ok){say(d.error||"Couldn't verify the payment yet.")}}catch(e){say(e.message||"Payment verification will retry when you return.")}finally{verifying=false}}async function createRedeemLink(){const u=user(),input=$("coin-withdraw-amount"),button=$("coin-withdraw-create"),amount=Number(input.value);if(!u||!u.email){say("Sign in with Google first.");return}if(!Number.isSafeInteger(amount)||amount<10||amount>1000000){say("Enter at least 10 Dots.");return}button.disabled=true;button.textContent="Creating…";say("Checking your balance…");try{const sessionToken=await token(),r=await fetch(API+"/api/coins/withdrawals",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),coins:amount}),cache:"no-store"}),d=await r.json();if(!r.ok||!d.success||!d.withdrawal)throw new Error(d.error||"Could not create redeem link.");$("coin-withdraw-link").value=d.withdrawal.redeemUrl;$("coin-withdraw-result").hidden=false;input.value="";say(amount.toLocaleString()+" Dots reserved. Your redeem link is ready.");await load()}catch(e){say(e.message||"Could not create redeem link.")}finally{button.disabled=false;button.textContent="Create secure link"}}function renderWeeklyStatus(item){
const box=$("coin-weekly-status"),copy=$("coin-weekly-status-copy"),cancel=$("coin-weekly-cancel");if(!box||!copy)return;
if(!item){box.hidden=true;copy.textContent="";if(cancel)cancel.hidden=true;return}
const status=String(item.status||"").toLowerCase(),expiry=Number(item.expiresAt)||0;
const hasAccess=expiry*1000>Date.now()&&["active","pending","halted","paused"].includes(status);
const setupPending=["created","authenticated"].includes(status);
if(!hasAccess&&!setupPending){box.hidden=true;copy.textContent="";if(cancel)cancel.hidden=true;return}
const date=expiry?new Date(expiry*1000).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"}):"awaiting first payment";
const name=String(item.packageId||"").replace("dots_","").toUpperCase();
box.hidden=false;
if(status==="authenticated")copy.textContent="Your weekly AutoPay mandate is approved. Waiting for the first successful weekly charge before adding Dots to your main balance.";
else if(setupPending)copy.textContent="Weekly AutoPay setup: "+name+". Approve the mandate in your UPI app. Dots will be added to your main balance after the first successful weekly charge.";
else if(item.cancelAtCycleEnd)copy.textContent="Weekly AutoPay cancellation is scheduled. Your "+Number(item.dotsPerWeek||0).toLocaleString()+" Dots package stays active until "+date+". No further weekly charges are planned.";
else if(status==="halted"||status==="pending")copy.textContent="Your "+name+" package is active until "+date+". The payment provider needs a successful renewal to continue refills.";
else copy.textContent="Active weekly package: "+name+" · "+Number(item.dotsPerWeek||0).toLocaleString()+" Dots after each successful weekly charge. Access until "+date+"."+(item.autoRenew?" Weekly AutoPay is ON.":"");
if(cancel){cancel.hidden=!(item.autoRenew&&!item.cancelAtCycleEnd);cancel.disabled=false;cancel.textContent="Cancel weekly AutoPay";}
}
async function loadWeeklyPackages(){
const buttons=[...document.querySelectorAll("[data-weekly-pack]")];
try{
const r=await fetch(API+"/api/dots/packages",{headers:{"Accept":"application/json"},cache:"no-store"}),d=await r.json();
if(!r.ok||!d.success)throw new Error(d.error||"Weekly packages unavailable.");
const u=user();
buttons.forEach(b=>{
const p=(d.packages||[]).find(x=>x.id===b.dataset.weeklyPack);
const available=!!(p&&p.available&&u&&u.email);
b.disabled=!available;
b.dataset.weeklyBilling=d.autoDebitSupported?"autopay":"manual";
b.textContent=p&&p.available?"₹"+Number(p.priceInr).toFixed(2)+" / week":(p&&p.priceInr>0?"Unavailable":"Price pending");
});
$("coin-weekly-note").textContent=d.autoDebitSupported
?"Weekly UPI AutoPay: approve the mandate once. Each successful weekly charge adds the package Dots to your main balance and renews its exclusive features. You can cancel future renewals anytime."
:"Weekly package payments are currently manual. Each successful weekly renewal adds the package Dots to your main balance and unlocks features for 7 days.";
}catch(e){
buttons.forEach(b=>{b.disabled=true;b.textContent="Unavailable"});
$("coin-weekly-note").textContent="Weekly packages could not be loaded. Your existing Dots balance is safe.";
}
}
async function startWeeklyPackage(packageId){
const u=user();if(!u||!u.email){say("Sign in with Google before buying a weekly package.");return}
const clicked=[...document.querySelectorAll("[data-weekly-pack]")].find(b=>b.dataset.weeklyPack===packageId);
const useAutoPay=!!(clicked&&clicked.dataset.weeklyBilling==="autopay");
const buttons=[...document.querySelectorAll("[data-weekly-pack]")];buttons.forEach(b=>b.disabled=true);
say(useAutoPay?"Preparing your weekly AutoPay mandate…":"Creating your weekly Dots payment…");
try{
const sessionToken=await token();
if(useAutoPay){
const r=await fetch(API+"/api/dots/packages/subscriptions",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),packageId}),cache:"no-store"});
const d=await r.json();if(!r.ok||!d.success||!d.subscription)throw new Error(d.error||"Could not create the weekly AutoPay subscription.");
localStorage.setItem(WEEKLY_PENDING,JSON.stringify({type:"autopay",subscriptionId:d.subscription.id,email:String(u.email).toLowerCase()}));
if(!d.subscription.approvalUrl)throw new Error("The payment provider did not return the mandate approval link.");
location.href=d.subscription.approvalUrl;
return;
}
const r=await fetch(API+"/api/dots/packages/orders",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),packageId}),cache:"no-store"});
const d=await r.json();if(!r.ok||!d.success||!d.order)throw new Error(d.error||"Could not create the weekly package order.");
localStorage.setItem(WEEKLY_PENDING,JSON.stringify({type:"manual",orderId:d.order.orderId,email:String(u.email).toLowerCase()}));
const target=d.order.upiIntent||d.order.checkoutUrl;if(!target)throw new Error("The gateway did not return a payment link.");
location.href=target;
}catch(e){say(e.message||"Weekly package checkout could not start.");loadWeeklyPackages();}
}
let verifyingWeekly=false,lastWeeklyVerify=0;
async function verifyWeeklyPending(){
if(verifyingWeekly||Date.now()-lastWeeklyVerify<12000)return;
let p;try{p=JSON.parse(localStorage.getItem(WEEKLY_PENDING)||"null")}catch(_){p=null}
const u=user();if(!p||!u||String(u.email).toLowerCase()!==p.email)return;
verifyingWeekly=true;lastWeeklyVerify=Date.now();
try{
const sessionToken=await token();
if(p.type==="autopay"){
const r=await fetch(API+"/api/dots/packages/subscriptions/verify",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),subscriptionId:p.subscriptionId}),cache:"no-store"});
const d=await r.json();
if(r.ok&&d.status==="active"){localStorage.removeItem(WEEKLY_PENDING);say("Weekly AutoPay is active. Your first Dots refill is in your main balance; each successful weekly charge adds the next refill.");await load();await loadWeeklyPackages();}
else if(r.ok&&["cancelled","completed","halted"].includes(String(d.status))){localStorage.removeItem(WEEKLY_PENDING);say(d.status==="halted"?"The payment provider paused weekly AutoPay. Your already-paid Dots package remains active until its expiry; future refills are paused.":"Weekly AutoPay has ended. Your remaining Dots balance stays yours.");await load();await loadWeeklyPackages();}
else if(!r.ok)say(d.error||"Weekly AutoPay status is still being confirmed.");
}else{
const r=await fetch(API+"/api/dots/packages/verify",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),orderId:p.orderId}),cache:"no-store"});
const d=await r.json();
if(r.ok&&d.status==="paid"){localStorage.removeItem(WEEKLY_PENDING);say("Weekly package confirmed. "+Number(d.dotsAdded||0).toLocaleString()+" Dots added to your main balance.");await load();await loadWeeklyPackages();}
else if(!r.ok)say(d.error||"Weekly package payment is not verified yet.");
}
}catch(e){say(e.message||"Weekly payment verification will retry when you return.");}
finally{verifyingWeekly=false;}
}
async function cancelWeeklyAutoPay(){
const u=user(),button=$("coin-weekly-cancel");if(!u||!u.email){say("Sign in with Google first.");return}
if(button){button.disabled=true;button.textContent="Cancelling…"}
try{
const sessionToken=await token(),r=await fetch(API+"/api/dots/packages/cancel",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(bodyFor(u,sessionToken)),cache:"no-store"}),d=await r.json();
if(!r.ok||!d.success)throw new Error(d.error||"Could not cancel weekly AutoPay.");
say("Weekly AutoPay is cancelled after the current paid week. Your remaining access stays active.");
await load();
}catch(e){say(e.message||"Could not cancel weekly AutoPay.")}
finally{if(button){button.disabled=false;button.textContent="Cancel weekly AutoPay"}}
}
document.querySelectorAll("[data-pack]").forEach(b=>b.addEventListener("click",()=>{if(!b.disabled)startTopup(b.dataset.pack)}));
document.querySelectorAll("[data-weekly-pack]").forEach(b=>b.addEventListener("click",()=>{if(!b.disabled)startWeeklyPackage(b.dataset.weeklyPack)}));$("coin-withdraw-create").addEventListener("click",createRedeemLink);$("coin-weekly-cancel").addEventListener("click",cancelWeeklyAutoPay);$("coin-withdraw-copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("coin-withdraw-link").value);say("Redeem link copied.")}catch(_){$("coin-withdraw-link").select();say("Select and copy the link.")}});window.addEventListener("sho1re1:authchange",()=>{load();loadWeeklyPackages();});window.addEventListener("sho1re1:credential",()=>{load();loadWeeklyPackages();});window.addEventListener("pageshow",()=>{load();loadWeeklyPackages();verifyPending();verifyWeeklyPending()});window.addEventListener("focus",()=>{verifyPending();verifyWeeklyPending()});document.addEventListener("visibilitychange",()=>{if(!document.hidden){verifyPending();verifyWeeklyPending()}});setInterval(()=>{if(!document.hidden){verifyPending();verifyWeeklyPending()}},6000);if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{load();loadWeeklyPackages();verifyPending();verifyWeeklyPending()},{once:true});else{load();loadWeeklyPackages();verifyPending();verifyWeeklyPending()}})();