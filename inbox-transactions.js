(() => {
 "use strict";
 const list=document.getElementById("peopleList");
 if(!list)return;
 let activeEmail="",lastItems=[],syncing=false,lastSyncAt=0;
 const $=id=>document.getElementById(id);
 const node=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
 function user(){try{return window.Sho1re1Auth?.getUser?.()||JSON.parse(localStorage.getItem("sho1re1_google_profile_v1")||"null")}catch(_){return null}}
 function date(value){const n=Number(value),d=new Date(n&&n<1e12?n*1000:n||value);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat(undefined,{day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit"}).format(d):""}
 function classify(item){const k=String(item.kind||"").toLowerCase(),note=String(item.note||"").toLowerCase(),delta=Number(item.delta)||0;if(k==="transfer_tax"||note.includes("tax"))return["Transfer tax","tax"];if(k==="transfer_in"||note.includes("received from"))return["Dots received","received"];if(k==="transfer_out"||note.includes("sent to"))return["Dots sent","sent"];return delta>=0?["Dots added","received"]:["Dots deducted","sent"]}
 function party(item){const match=String(item.note||"").match(/(?:sent to|received from)\s+(.+)$/i);return match?match[1]:""}
 function ensureGroup(){
  let group=$("inboxDotsTransactions");
  if(group)return group;
  group=node("section","inbox-group inbox-transactions-group");group.id="inboxDotsTransactions";
  const toggle=node("button","post inbox-group-toggle inbox-group-toggle--transactions");toggle.type="button";toggle.setAttribute("aria-expanded","false");
  const icon=node("span","post-image inbox-group-icon inbox-transactions-icon","D"),copy=node("span","post-info");
  copy.append(node("span","username","Dots transactions"),node("span","caption","Saved on this device"));
  const trailing=node("span","post-trailing");trailing.append(node("span","post-count","0 records"),node("span","inbox-group-chevron","›"));toggle.append(icon,copy,trailing);
  const wrap=node("div","inbox-group-items"),inner=node("div","inbox-group-items-inner");inner.id="inboxDotsTransactionsList";wrap.append(inner);
  toggle.addEventListener("click",()=>{const open=group.classList.toggle("is-open");toggle.setAttribute("aria-expanded",String(open))});
  group.append(toggle,wrap);
  const notifications=$("inboxNotificationsList")?.closest(".inbox-group");
  if(notifications)notifications.after(group);else list.append(group);
  return group;
 }
 function render(items){
  const group=ensureGroup(),inner=$("inboxDotsTransactionsList");inner.replaceChildren();
  const rows=(Array.isArray(items)?items:[]).slice().sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0));
  group.querySelector(".post-count").textContent=rows.length+(rows.length===1?" record":" records");
  if(!rows.length)inner.append(node("div","empty","No Dots transactions saved for this account yet."));
  rows.slice(0,30).forEach(item=>{
   const amount=Number(item.delta)||0,[label,kind]=classify(item),card=node("article","inbox-transaction-card inbox-transaction-card--"+kind),main=node("div","inbox-transaction-main");
   main.append(node("div","inbox-transaction-title",label),node("div","inbox-transaction-note",party(item)||String(item.note||"Wallet activity")),node("div","inbox-transaction-date",date(item.createdAt)));
   card.append(main,node("div","inbox-transaction-amount",(amount>0?"+":"")+amount.toLocaleString()+" Dots"));inner.append(card);
  });
  if(rows.length>30)inner.append(node("div","inbox-transaction-more","Showing the latest 30 transactions."));
 }
 async function drawLocal(){
  const u=user(),email=u?.email?String(u.email).trim().toLowerCase():"";
  if(!email){$("inboxDotsTransactions")?.remove();activeEmail="";lastItems=[];return}
  activeEmail=email;
  const db=window.Sho1re1DotsActivity;
  if(!db){render([]);return}
  try{const items=await db.read(email);if(activeEmail!==email)return;lastItems=items;render(items)}
  catch(error){console.warn("Could not read local Dots activity:",error);render(lastItems)}
 }
 async function syncIncoming(){
  const u=user(),email=u?.email?String(u.email).trim().toLowerCase():"";
  if(!email||syncing||Date.now()-lastSyncAt<15000)return;
  const db=window.Sho1re1DotsActivity;
  if(!db)return;
  syncing=true;lastSyncAt=Date.now();
  try{
   const auth=window.Sho1re1Auth;
   const sessionToken=auth?.ensureSessionToken?await auth.ensureSessionToken():(auth?.getSessionToken?auth.getSessionToken():"");
   if(!sessionToken)return;
   let credential="";try{credential=auth?.getCredential?.()||""}catch(_){}
   const response=await fetch("https://sho1re1-payments.onrender.com/api/coins",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({email:u.email,sub:u.sub||"",name:u.displayName||u.googleName||"",sessionToken,credential:credential||undefined}),cache:"no-store"});
   const data=await response.json();
   if(!response.ok||!data.success)throw new Error(data.error||"Wallet activity sync failed.");
   if(activeEmail!==email)return;
   await db.save(email,Array.isArray(data.transactions)?data.transactions:[]);
   await drawLocal();
  }catch(error){console.warn("Incoming Dots activity sync skipped:",error)}
  finally{syncing=false}
 }
 drawLocal();
 window.addEventListener("sho1re1:dots-activity-updated",event=>{const u=user();if(u?.email&&(!event.detail?.email||event.detail.email===String(u.email).toLowerCase()))drawLocal()});
 window.addEventListener("sho1re1:authchange",()=>{drawLocal();syncIncoming()});
 window.addEventListener("sho1re1:credential",()=>{drawLocal();syncIncoming()});
 window.addEventListener("pageshow",()=>{drawLocal();syncIncoming()});
 window.addEventListener("focus",()=>{drawLocal();syncIncoming()});
 document.addEventListener("visibilitychange",()=>{if(!document.hidden){drawLocal();syncIncoming()}});
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{drawLocal();syncIncoming()},{once:true});
 else syncIncoming();
 new MutationObserver(()=>{if(activeEmail&&!$("inboxDotsTransactions"))render(lastItems)}).observe(list,{childList:true});
})();