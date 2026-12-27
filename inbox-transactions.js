(() => {
 "use strict";
 const API="https://sho1re1-payments.onrender.com",list=document.getElementById("peopleList");
 if(!list)return;
 let activeEmail="",loading=false;
 const $=id=>document.getElementById(id),keyFor=email=>"sho1re1_dots_activity_v1:"+email;
 function user(){try{return window.Sho1re1Auth?.getUser?.()||JSON.parse(localStorage.getItem("sho1re1_google_profile_v1")||"null")}catch(_){return null}}
 async function token(){const a=window.Sho1re1Auth;if(!a)throw Error("Sign-in service unavailable.");const t=a.ensureSessionToken?await a.ensureSessionToken():(a.getSessionToken?a.getSessionToken():"");if(!t)throw Error("Please confirm your Google sign-in.");return t}
 function node(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
 function date(v){const n=Number(v),d=new Date(n&&n<1e12?n*1000:n||v);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat(undefined,{day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit"}).format(d):""}
 function type(item){const k=String(item.kind||"").toLowerCase(),note=String(item.note||"").toLowerCase(),delta=Number(item.delta)||0;if(k==="transfer_tax"||note.includes("tax"))return["Transfer tax","tax"];if(k==="transfer_in"||note.includes("received from"))return["Dots received","received"];if(k==="transfer_out"||note.includes("sent to"))return["Dots sent","sent"];return delta>=0?["Dots added","received"]:["Dots deducted","sent"]}
 function party(item){const m=String(item.note||"").match(/(?:sent to|received from)\s+(.+)$/i);return m?m[1]:""}
 function readLocal(email){try{const data=JSON.parse(localStorage.getItem(keyFor(email))||"null");return data&&Array.isArray(data.transactions)?data.transactions:[]}catch(_){return[]}}
 function render(items){
  let group=$("inboxDotsTransactions");
  if(!group){
   group=node("section","inbox-group inbox-transactions-group");group.id="inboxDotsTransactions";
   const toggle=node("button","post inbox-group-toggle inbox-group-toggle--transactions");toggle.type="button";toggle.setAttribute("aria-expanded","false");
   const icon=node("span","post-image inbox-group-icon inbox-transactions-icon","D"),copy=node("span","post-info");
   copy.append(node("span","username","Dots transactions"),node("span","caption","Saved wallet activity"));
   const trailing=node("span","post-trailing");trailing.append(node("span","post-count","0 records"),node("span","inbox-group-chevron","›"));toggle.append(icon,copy,trailing);
   const wrap=node("div","inbox-group-items"),inner=node("div","inbox-group-items-inner");inner.id="inboxDotsTransactionsList";wrap.append(inner);
   toggle.addEventListener("click",()=>{const open=group.classList.toggle("is-open");toggle.setAttribute("aria-expanded",String(open))});group.append(toggle,wrap);
  }
  const inner=$("inboxDotsTransactionsList");inner.replaceChildren();
  const rows=(Array.isArray(items)?items:[]).slice().sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0));
  group.querySelector(".post-count").textContent=rows.length+(rows.length===1?" record":" records");
  if(!rows.length)inner.append(node("div","empty","No Dots transactions recorded on this device yet."));
  rows.slice(0,30).forEach(item=>{
   const amount=Number(item.delta)||0,[label,kind]=type(item),card=node("article","inbox-transaction-card inbox-transaction-card--"+kind),main=node("div","inbox-transaction-main");
   main.append(node("div","inbox-transaction-title",label),node("div","inbox-transaction-note",party(item)||String(item.note||"Wallet activity")),node("div","inbox-transaction-date",date(item.createdAt)));
   card.append(main,node("div","inbox-transaction-amount",(amount>0?"+":"")+amount.toLocaleString()+" Dots"));inner.append(card);
  });
  if(rows.length>30)inner.append(node("div","inbox-transaction-more","Showing the latest 30 transactions."));
  const notifications=$("inboxNotificationsList")?.closest(".inbox-group");
  if(notifications)notifications.after(group);else if(!group.isConnected)list.append(group);
 }
 function drawLocal(){const u=user(),email=u?.email?String(u.email).trim().toLowerCase():"";if(!email){$("inboxDotsTransactions")?.remove();activeEmail="";return}activeEmail=email;render(readLocal(email))}
 async function syncToLocal(){
  const u=user(),email=u?.email?String(u.email).trim().toLowerCase():"";if(!email||loading)return;
  loading=true;
  try{
   const a=window.Sho1re1Auth;let credential="";try{credential=a?.getCredential?.()||""}catch(_){}
   const response=await fetch(API+"/api/coins",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({email:u.email,sub:u.sub||"",name:u.displayName||u.googleName||"",sessionToken:await token(),credential:credential||undefined}),cache:"no-store"});
   const data=await response.json();if(!response.ok||!data.success)throw Error(data.error||"Wallet activity could not sync.");
   if(activeEmail!==email)return;
   const transactions=(Array.isArray(data.transactions)?data.transactions:[]).map(x=>({delta:Number(x.delta)||0,kind:String(x.kind||""),note:String(x.note||""),createdAt:Number(x.createdAt||0)}));
   localStorage.setItem(keyFor(email),JSON.stringify({email,transactions,savedAt:Date.now()}));
   window.dispatchEvent(new CustomEvent("sho1re1:dots-activity-updated",{detail:{email}}));
   render(readLocal(email));
  }catch(e){console.warn("Inbox local Dots activity sync skipped:",e)}
  finally{loading=false}
 }
 drawLocal();
 new MutationObserver(()=>{if(!$("inboxDotsTransactions"))drawLocal()}).observe(list,{childList:true});
 window.addEventListener("sho1re1:dots-activity-updated",e=>{const u=user();if(u?.email&&(!e.detail?.email||e.detail.email===String(u.email).toLowerCase()))drawLocal()});
 window.addEventListener("storage",e=>{const u=user();if(u?.email&&e.key===keyFor(String(u.email).toLowerCase()))drawLocal()});
 window.addEventListener("sho1re1:authchange",()=>{drawLocal();syncToLocal()});
 window.addEventListener("sho1re1:credential",()=>{drawLocal();syncToLocal()});
 window.addEventListener("pageshow",()=>{drawLocal();syncToLocal()});
 window.addEventListener("focus",syncToLocal);
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",syncToLocal,{once:true});else syncToLocal();
})();