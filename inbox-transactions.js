(() => {
  "use strict";
  const API="https://sho1re1-payments.onrender.com";
  const CACHE="sho1re1_inbox_dots_transactions_v1:";
  const list=document.getElementById("peopleList");
  if(!list)return;
  let activeEmail="",loading=false;
  const $=id=>document.getElementById(id);
  function user(){try{return window.Sho1re1Auth?.getUser?.()||JSON.parse(localStorage.getItem("sho1re1_google_profile_v1")||"null")}catch(_){return null}}
  async function token(){const a=window.Sho1re1Auth;if(!a)throw Error("Sign-in service unavailable.");const t=a.ensureSessionToken?await a.ensureSessionToken():(a.getSessionToken?a.getSessionToken():"");if(!t)throw Error("Please confirm your Google sign-in.");return t}
  function node(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
  function date(v){const n=Number(v),d=new Date(n&&n<1e12?n*1000:n||v);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat(undefined,{day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit"}).format(d):""}
  function kind(item){const note=String(item.note||"").toLowerCase(),delta=Number(item.delta)||0;if(note.includes("tax"))return["Transfer tax","tax"];if(note.includes("received")||note.includes("credit")||note.includes("top-up")||note.includes("topup"))return["Dots received","received"];if(note.includes("sent to"))return["Dots sent","sent"];return delta>=0?["Dots added","received"]:["Dots deducted","sent"]}
  function party(item){const m=String(item.note||"").match(/(?:sent to|received from)\s+(.+)$/i);return m?m[1]:""}
  function render(items){
    let group=$("inboxDotsTransactions");
    if(!group){
      group=node("section","inbox-group inbox-transactions-group");group.id="inboxDotsTransactions";
      const toggle=node("button","post inbox-group-toggle inbox-group-toggle--transactions");toggle.type="button";toggle.setAttribute("aria-expanded","false");
      const icon=node("span","post-image inbox-group-icon inbox-transactions-icon","D");
      const copy=node("span","post-info");copy.append(node("span","username","Dots transactions"),node("span","caption","Your wallet activity"));
      const trailing=node("span","post-trailing");trailing.append(node("span","post-count","0 records"),node("span","inbox-group-chevron","›"));toggle.append(icon,copy,trailing);
      const wrap=node("div","inbox-group-items"),inner=node("div","inbox-group-items-inner");inner.id="inboxDotsTransactionsList";wrap.append(inner);
      toggle.addEventListener("click",()=>{const open=group.classList.toggle("is-open");toggle.setAttribute("aria-expanded",String(open))});group.append(toggle,wrap);
    }
    const inner=$("inboxDotsTransactionsList");inner.replaceChildren();
    const rows=(Array.isArray(items)?items:[]).slice().sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0));
    group.querySelector(".post-count").textContent=rows.length+(rows.length===1?" record":" records");
    if(!rows.length)inner.append(node("div","empty","No Dots transactions yet."));
    rows.slice(0,20).forEach(item=>{
      const amount=Number(item.delta)||0,[label,type]=kind(item),card=node("article","inbox-transaction-card inbox-transaction-card--"+type);
      const main=node("div","inbox-transaction-main");main.append(node("div","inbox-transaction-title",label),node("div","inbox-transaction-note",party(item)||String(item.note||"Wallet activity")),node("div","inbox-transaction-date",date(item.createdAt||item.timestamp||item.date)));
      card.append(main,node("div","inbox-transaction-amount",(amount>0?"+":"")+amount.toLocaleString()+" Dots"));inner.append(card);
    });
    if(rows.length>20)inner.append(node("div","inbox-transaction-more","Showing the latest 20 transactions."));
    const notifications=$("inboxNotificationsList")?.closest(".inbox-group");
    if(notifications)notifications.after(group);else if(!group.isConnected)list.append(group);
  }
  async function load(force){
    const u=user(),email=u?.email?String(u.email).trim().toLowerCase():"";
    if(!email){$("inboxDotsTransactions")?.remove();activeEmail="";return}
    if(loading)return;
    const key=CACHE+email,stamp=Number(sessionStorage.getItem(key+":time")||0);
    let cached=null;try{cached=JSON.parse(localStorage.getItem(key)||"null")}catch(_){}
    if(cached&&Array.isArray(cached.transactions))render(cached.transactions);
    if(!force&&email===activeEmail&&Date.now()-stamp<60000)return;
    loading=true;activeEmail=email;
    try{
      const auth=window.Sho1re1Auth;let credential="";try{credential=auth?.getCredential?.()||""}catch(_){}
      const response=await fetch(API+"/api/coins",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({email:u.email,sub:u.sub||"",name:u.displayName||u.googleName||"",sessionToken:await token(),credential:credential||undefined}),cache:"no-store"});
      const data=await response.json();if(!response.ok||!data.success)throw Error(data.error||"Wallet activity unavailable.");
      if(activeEmail!==email)return;
      const transactions=Array.isArray(data.transactions)?data.transactions:[];
      localStorage.setItem(key,JSON.stringify({transactions,savedAt:Date.now()}));sessionStorage.setItem(key+":time",String(Date.now()));render(transactions);
    }catch(error){
      if(!$("inboxDotsTransactions")){render([]);const first=$("inboxDotsTransactionsList")?.firstChild;if(first)first.textContent="Could not load transactions. Open Wallet to retry."}
      console.warn("Inbox Dots transactions could not refresh.",error);
    }finally{loading=false}
  }
  new MutationObserver(()=>{if(!$("inboxDotsTransactions")){const u=user();if(u?.email)load(false)}}).observe(list,{childList:true});
  window.addEventListener("sho1re1:authchange",()=>load(true));
  window.addEventListener("sho1re1:credential",()=>load(true));
  window.addEventListener("pageshow",()=>load(false));
  window.addEventListener("focus",()=>load(true));
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>load(false),{once:true});else load(false);
})();