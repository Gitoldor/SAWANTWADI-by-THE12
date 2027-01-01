(function(){"use strict";const API="https://sho1re1-payments.onrender.com",PENDING="sho1re1_coin_pending_v1",WEEKLY_PENDING="sho1re1_dots_weekly_pending_v1";const $=id=>document.getElementById(id);const walletBack=document.querySelector(".coin-topbar .coin-back");if(walletBack)walletBack.addEventListener("click",event=>{event.preventDefault();let target=new URL("index.html",location.href);try{if(document.referrer){const ref=new URL(document.referrer,location.href);if(ref.origin===location.origin){target=new URL("index.html",ref);target.search=ref.search;target.hash=ref.hash}}}catch(_){}location.assign(target.href)});let activeEmail="",loading=false,verifying=false,walletId="",walletBalance=0,walletBalanceKnown=false,balanceVisible=false,walletCards=[],activeCardIndex=0,cardSwipeStartX=0,cardSwipeStartY=0;function say(t){const el=$("coin-message");if(!el)return;el.textContent=t||"";el.classList.toggle("is-visible",!!t);el.setAttribute("aria-live","polite")}function auth(){return window.Sho1re1Auth||null}function user(){try{return auth()&&auth().getUser?auth().getUser():JSON.parse(localStorage.getItem("sho1re1_google_profile_v1")||"null")}catch(_){return null}}async function token(){const a=auth();if(!a)throw new Error("Google sign-in is still loading.");let t=a.ensureSessionToken?await a.ensureSessionToken():(a.getSessionToken?a.getSessionToken():"");if(!t)throw new Error("Please confirm your Google sign-in and try again.");return t}function bodyFor(u,t,selectedWalletId=walletId,includeWallet=true){const a=auth();let credential="";try{credential=a&&a.getCredential?a.getCredential():""}catch(_){}return{email:u.email,sub:u.sub||"",name:u.displayName||u.googleName||"",sessionToken:t,credential:credential||undefined,...(includeWallet&&selectedWalletId?{walletId:selectedWalletId}:{})}}function renderAccount(){
 const u=user(),avatar=$("coin-wallet-avatar"),fallback=$("coin-wallet-avatar-fallback"),owner=$("coin-wallet-owner-name");
 const signedIn=!!(u&&u.email);
 if(!signedIn){
   if(avatar){avatar.removeAttribute("src");avatar.hidden=true}
   if(fallback){fallback.textContent="S";fallback.hidden=false}
   if(owner)owner.textContent="Sawantwadi user";
   return;
 }
 let cached=null;
 try{cached=window.Sho1re1Profiles&&window.Sho1re1Profiles.read?window.Sho1re1Profiles.read(u.email):null}catch(_){}
 const displayName=String(cached&&cached.name||u.displayName||u.googleName||u.name||u.email.split("@")[0]).trim();
 const picture=String(cached&&cached.pfp||u.picture||"").trim();
 if(owner)owner.textContent=displayName||"Sawantwadi user";
 if(avatar){
   if(!avatar.dataset.fallbackBound){
     avatar.addEventListener("error",()=>{avatar.hidden=true;if(fallback)fallback.hidden=false});
     avatar.dataset.fallbackBound="1";
   }
   if(picture){
     if(avatar.src!==picture)avatar.src=picture;
     avatar.hidden=false;
     if(fallback)fallback.hidden=true;
   }else{
     avatar.removeAttribute("src");
     avatar.hidden=true;
     if(fallback)fallback.hidden=false;
   }
   avatar.alt="";
 }
 if(fallback)fallback.textContent=(displayName||"S").trim().slice(0,1).toUpperCase();
}
function renderWalletBalance(){
 const node=$("coin-balance"),toggle=$("coin-balance-toggle");
 if(node){
   const shown=walletBalanceKnown&&balanceVisible;
   node.textContent=shown?walletBalance.toLocaleString("en-IN"):"••••••";
   node.setAttribute("aria-label",shown?"Dots balance "+walletBalance.toLocaleString("en-IN"):"Hidden Dots balance");
 }
 if(toggle){
   toggle.setAttribute("aria-pressed",String(!!balanceVisible));
   toggle.setAttribute("aria-label",balanceVisible?"Hide balance":"Show balance");
   toggle.title=balanceVisible?"Hide balance":"Show balance";
   toggle.innerHTML=balanceVisible
     ?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"></path><circle cx="12" cy="12" r="2.7"></circle></svg>'
     :'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"></path><circle cx="12" cy="12" r="2.7"></circle><path d="m4 4 16 16"></path></svg>';
 }
}

const WALLET_THEMES=[
{id:"midnight",name:"Midnight",price:15,image:"https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1000&q=85"},
{id:"ocean",name:"Ocean",price:20,image:"https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1000&q=85"},
{id:"sunset",name:"Sunset",price:20,image:"https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1000&q=85"},
{id:"forest",name:"Forest",price:25,image:"https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1000&q=85"},
{id:"mountain",name:"Mountain",price:25,image:"https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1000&q=85"},
{id:"marble",name:"Marble",price:30,image:"https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1000&q=85"},
{id:"city",name:"City Lights",price:30,image:"https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1000&q=85"},
{id:"nebula",name:"Nebula",price:35,image:"https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1000&q=85"},
{id:"gold",name:"Gold",price:40,image:"https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1000&q=85"},
{id:"aurora",name:"Aurora",price:40,image:"https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1000&q=85"}
];
let walletThemeState={unlocked:[],appliedTheme:"classic",balance:0};let walletCommunityThemes=[];let walletThemePreviewActive=false;
let walletThemeScan=0;
function setWalletCardTone(card,tone){card.dataset.cardTone=tone;card.style.setProperty("--wallet-card-ink",tone==="light"?"#171719":"#fff");card.style.setProperty("--wallet-card-muted",tone==="light"?"rgba(20,20,22,.72)":"rgba(255,255,255,.82)");card.style.setProperty("--wallet-card-control-bg",tone==="light"?"rgba(255,255,255,.78)":"rgba(0,0,0,.22)");}
function inspectWalletThemeImage(card,theme){const scan=++walletThemeScan;setWalletCardTone(card,"dark");const img=new Image();img.crossOrigin="anonymous";img.onload=()=>{if(scan!==walletThemeScan||card.dataset.cardTheme!==theme.id)return;try{const canvas=document.createElement("canvas");canvas.width=32;canvas.height=32;const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(img,0,0,32,32);const pixels=ctx.getImageData(0,0,32,32).data;let total=0,count=0;for(let i=0;i<pixels.length;i+=16){const a=pixels[i+3]/255;if(a<.15)continue;const r=pixels[i]/255,g=pixels[i+1]/255,b=pixels[i+2]/255;const linear=v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);total+=(.2126*linear(r)+.7152*linear(g)+.0722*linear(b))*a;count+=a;}setWalletCardTone(card,count&&total/count>.48?"light":"dark");}catch(_){setWalletCardTone(card,"dark");}};img.onerror=()=>{if(scan===walletThemeScan)setWalletCardTone(card,"dark")};img.src=theme.image;}
function applyWalletCardTheme(themeId){const card=document.querySelector(".coin-balance-card");if(!card)return;const theme=WALLET_THEMES.find(item=>item.id===themeId)||walletCommunityThemes.find(item=>item.id===themeId);card.dataset.cardTheme=theme?themeId:"classic";if(theme){card.style.setProperty("background-image","url("+JSON.stringify(theme.image)+")","important");card.style.setProperty("background-size","cover","important");card.style.setProperty("background-position","center","important");inspectWalletThemeImage(card,theme);}else{walletThemeScan++;card.style.removeProperty("background-image");card.style.removeProperty("background-size");card.style.removeProperty("background-position");card.dataset.cardTone="light";card.style.removeProperty("--wallet-card-ink");card.style.removeProperty("--wallet-card-muted");card.style.removeProperty("--wallet-card-control-bg");}}
async function walletThemeRequest(action="state",themeId="",extra={}){const u=user();if(!u||!u.email)throw new Error("Sign in with Google to manage card themes.");const sessionToken=await token();const r=await fetch(API+"/api/wallet/themes",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),action,themeId,...extra}),cache:"no-store"});const d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw new Error(d.error||"Card themes could not be loaded.");walletThemeState={unlocked:Array.isArray(d.unlocked)?d.unlocked:[],appliedTheme:String(d.appliedTheme||"classic"),balance:Number(d.balance)||0};walletCommunityThemes=Array.isArray(d.communityThemes)?d.communityThemes:[];walletThemePreviewActive=false;applyWalletCardTheme(walletThemeState.appliedTheme);renderWalletCommunityCarousel();return d;}
function renderWalletThemeGrid(){const grid=$("coin-theme-grid");if(!grid)return;grid.replaceChildren();const classic=document.createElement("article");classic.className="coin-theme-item";const cp=document.createElement("div");cp.className="coin-theme-preview";cp.style.background="linear-gradient(135deg,#f3f3f1,#d8d8d4)";const cc=document.createElement("div");cc.className="coin-theme-item-copy";const cn=document.createElement("strong");cn.textContent="Classic";const cr=document.createElement("small");cr.textContent="Free";const cb=document.createElement("button");cb.type="button";cb.textContent=walletThemeState.appliedTheme==="classic"?"Applied":"Apply";cb.disabled=walletThemeState.appliedTheme==="classic";cb.addEventListener("click",()=>setWalletTheme("classic"));cc.append(cn,cr,cb);classic.append(cp,cc);grid.appendChild(classic);WALLET_THEMES.forEach(theme=>{const owned=walletThemeState.unlocked.includes(theme.id),applied=walletThemeState.appliedTheme===theme.id;const item=document.createElement("article");item.className="coin-theme-item";const preview=document.createElement("div");preview.className="coin-theme-preview";preview.style.backgroundImage='url("'+theme.image+'")';const copy=document.createElement("div");copy.className="coin-theme-item-copy";const name=document.createElement("strong");name.textContent=theme.name;const price=document.createElement("small");price.textContent=owned?"Unlocked":theme.price+" Dots";const button=document.createElement("button");button.type="button";button.textContent=applied?"Applied":owned?"Apply":"Buy · "+theme.price+" Dots";button.disabled=applied;button.addEventListener("click",()=>owned?setWalletTheme(theme.id):buyWalletTheme(theme.id));copy.append(name,price,button);item.append(preview,copy);grid.appendChild(item);});}
function renderWalletCommunityCarousel(){
 const track=$("coin-community-theme-track");if(!track)return;track.replaceChildren();
 const currentId=walletThemeState.appliedTheme||"classic";
 const themes=[
  ...WALLET_THEMES.map(theme=>({...theme,priceDots:Number(theme.price||0),kind:"built-in"})),
  ...walletCommunityThemes.map(theme=>({...theme,priceDots:Number(theme.priceDots||0),kind:"community"}))
 ];
 const unique=themes.filter((theme,index,array)=>theme&&theme.id&&theme.image&&array.findIndex(item=>item.id===theme.id)===index);
 unique.forEach(theme=>{
  const applied=theme.id===currentId;
  const owned=theme.kind==="built-in"||walletThemeState.unlocked.includes(theme.id);
  const item=document.createElement("article");item.className="coin-community-theme-item"+(applied?" coin-community-theme-current":"");
  const preview=document.createElement("button");preview.type="button";preview.className="coin-community-theme-image-button";preview.setAttribute("aria-label","Preview "+String(theme.name||"theme"));preview.style.backgroundImage="url("+JSON.stringify(theme.image)+")";
  preview.addEventListener("click",()=>previewCommunityTheme(theme));
  const name=document.createElement("strong");name.textContent=String(theme.name||"Theme");
  const price=document.createElement("small");price.textContent=applied?"Currently applied":owned?"Unlocked":Number(theme.priceDots)+" Dots";
  const action=document.createElement("button");action.type="button";action.className="coin-community-theme-action";
  action.textContent=applied?"Applied":owned?"Apply":"Buy · "+Number(theme.priceDots)+" Dots";
  action.disabled=applied;
  action.addEventListener("click",()=>{if(owned)setWalletTheme(theme.id);else if(theme.kind==="community")buyCommunityWalletTheme(theme);else buyWalletTheme(theme.id);});
  item.append(preview,name,price,action);track.appendChild(item);
 });
}

async function chooseDotsWallet(amount,reason){
 if(!window.Sho1re1WalletPicker)throw new Error("Wallet selector is unavailable. Refresh and try again.");
 const choice=await window.Sho1re1WalletPicker.choose({amount,reason,walletId});
 if(!choice)return null;
 walletId=choice.walletId;
 const index=walletCards.findIndex(card=>String(card.walletId)===String(walletId));
 if(index>=0)activeCardIndex=index;
 const u=user();if(u&&u.email)localStorage.setItem("sho1re1_wallet_active_card_v1:"+String(u.email).toLowerCase(),walletId);
 return choice;
}
async function buyCommunityWalletTheme(theme){
 const m=$("coin-theme-message");if(!theme||!theme.id)return;
 if(m)m.textContent="Choose a wallet card…";
 try{
  const choice=await chooseDotsWallet(Number(theme.priceDots)||0,"Buy "+String(theme.name||"community theme"));
  if(!choice){if(m)m.textContent="Purchase cancelled.";return;}
  if(m)m.textContent="Buying "+String(theme.name)+"…";
  const result=await walletThemeRequest("buy",theme.id,{walletId:choice.walletId});
  walletBalance=Number(result.balance);walletBalanceKnown=Number.isFinite(walletBalance);renderWalletBalance();
  await walletThemeRequest("apply",theme.id,{walletId:choice.walletId});
  renderWalletCommunityCarousel();
  if(m)m.textContent=String(theme.name)+" purchased. Creator received "+Number(theme.priceDots)+" Dots.";
  await load();
 }catch(error){if(m)m.textContent=error.message||"Theme purchase failed.";}
}
function previewCommunityTheme(theme){
 const card=document.querySelector(".coin-balance-card");if(!card||!theme||!/^https:\/\//i.test(String(theme.image||"")))return;
 walletThemePreviewActive=true;card.dataset.cardTheme="community-preview";card.style.setProperty("background-image","url("+JSON.stringify(theme.image)+")","important");card.style.setProperty("background-size","cover","important");card.style.setProperty("background-position","center","important");setWalletCardTone(card,"dark");
 const m=$("coin-theme-message");if(m)m.textContent="Previewing "+String(theme.name||"community theme")+".";
}
function resetCommunityThemePreview(){walletThemePreviewActive=false;applyWalletCardTheme(walletThemeState.appliedTheme);const m=$("coin-theme-message");if(m)m.textContent="Your saved theme is back.";}
async function loadWalletThemes(){try{await walletThemeRequest("state");renderWalletCommunityCarousel();startWalletThemeAutoShowcase();}catch(error){const m=$("coin-theme-message");if(m)m.textContent=error.message||"Themes unavailable.";}}
async function setWalletTheme(themeId){const m=$("coin-theme-message");if(m)m.textContent="Saving your card theme…";try{await walletThemeRequest("apply",themeId);renderWalletCommunityCarousel();if(m)m.textContent="Card theme synced to your account.";}catch(error){if(m)m.textContent=error.message||"Theme could not be applied.";}}
async function buyWalletTheme(themeId){const theme=WALLET_THEMES.find(item=>item.id===themeId);if(!theme)return;const m=$("coin-theme-message");if(m)m.textContent="Choose a wallet card…";try{const choice=await chooseDotsWallet(Number(theme.price)||0,"Buy "+theme.name+" card theme");if(!choice){if(m)m.textContent="Purchase cancelled.";return;}if(m)m.textContent="Purchasing "+theme.name+"…";const d=await walletThemeRequest("buy",themeId,{walletId:choice.walletId});walletBalance=Number(d.balance);walletBalanceKnown=Number.isFinite(walletBalance);renderWalletBalance();await walletThemeRequest("state");renderWalletThemeGrid();if(m)m.textContent=theme.name+" unlocked. Apply it whenever you like.";await load();}catch(error){if(m)m.textContent=error.message||"Theme purchase failed.";}}

const communityThemeToggle=$("coin-community-theme-toggle"),communityThemePanel=$("coin-community-theme-panel");
if(communityThemeToggle&&communityThemePanel)communityThemeToggle.addEventListener("click",async()=>{
 const open=communityThemePanel.hidden;communityThemePanel.hidden=!open;communityThemeToggle.setAttribute("aria-expanded",String(open));
 const label=communityThemeToggle.querySelector("span");if(label)label.textContent=open?"Hide themes":"Try a new theme";
 if(open){await loadWalletThemes();}
 else if(walletThemePreviewActive)resetCommunityThemePreview();
});


function renderWalletId(){
 const node=$("coin-wallet-id"),copy=$("coin-wallet-copy");
 if(node){node.setAttribute("aria-label",walletId?"Wallet ID "+walletId:"Wallet ID loading");node.title=walletId?"Wallet ID "+walletId:"Wallet ID loading";}
 if(copy){copy.disabled=!walletId;copy.title=walletId?"Copy wallet ID "+walletId:"Copy wallet ID";copy.setAttribute("aria-label",walletId?"Copy wallet ID "+walletId:"Copy wallet ID");}
}
function legacyCopyText(value){
 const field=document.createElement("textarea");
 field.value=value;
 field.setAttribute("readonly","");
 field.style.position="fixed";
 field.style.opacity="0";
 field.style.pointerEvents="none";
 document.body.appendChild(field);
 field.select();
 let ok=false;
 try{ok=document.execCommand("copy")}catch(_){}
 field.remove();
 return ok;
}
const balanceToggle=$("coin-balance-toggle");
if(balanceToggle)balanceToggle.addEventListener("click",()=>{
 if(!walletBalanceKnown){say("Your balance is still loading.");return}
 balanceVisible=!balanceVisible;
 renderWalletBalance();
});
const walletCopyButton=$("coin-wallet-copy");
if(walletCopyButton)walletCopyButton.addEventListener("click",async()=>{
 if(!walletId){say("Your wallet ID is still loading.");return}
 try{
   if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(walletId);
   else if(!legacyCopyText(walletId))throw new Error("Copy isn't available in this browser.");
   say("Wallet ID copied.");
 }catch(_){
   if(legacyCopyText(walletId))say("Wallet ID copied.");
   else say("Couldn't copy the wallet ID. Please select it and copy manually.");
 }
});
renderWalletBalance();
renderWalletId();
let lastTransactions=[];function renderHistory(items){lastTransactions=Array.isArray(items)?items:[];const box=$("coin-history"),section=$("coin-history-section");if(!box)return;box.replaceChildren();if(section)section.classList.remove("coin-history-empty","transaction-credit","transaction-debit");if(!lastTransactions.length){const e=document.createElement("div");e.className="coin-empty";e.textContent="No transactions yet.";box.appendChild(e);if(section)section.classList.add("coin-history-empty");return}const item=lastTransactions[0],amount=Number(item.delta)||0;if(section)section.classList.add(amount<0?"transaction-debit":amount>0?"transaction-credit":"coin-history-neutral");const row=document.createElement("div");row.className="coin-history-row "+(amount<0?"is-debit":amount>0?"is-credit":"");const copy=document.createElement("div");copy.className="coin-history-copy";const title=document.createElement("div");title.className="coin-history-title";const note=String(item.note||"Dots activity");const transfer=note.match(/^(Dots\s+(?:sent\s+to|received\s+from))\s+(.+)$/i);if(transfer){const action=document.createElement("span");action.className="coin-history-action";action.textContent=transfer[1];const email=document.createElement("span");email.className="coin-history-email";email.textContent=transfer[2];title.append(action,document.createTextNode(" "),email)}else{title.textContent=note}const date=document.createElement("div");date.className="coin-history-date";date.textContent=item.createdAt?new Date(item.createdAt*1000).toLocaleString():"";copy.append(title,date);const delta=document.createElement("div");delta.className="coin-history-delta "+(amount>=0?"plus":"");delta.textContent=(amount>0?"+":"")+amount.toLocaleString();row.append(copy,delta);box.appendChild(row)}const walletCardDataCache=new Map(),walletCardDataPending=new Map();
async function fetchWalletCardData(u,sessionToken,id){
 const key=String(id);
 if(walletCardDataCache.has(key))return walletCardDataCache.get(key);
 if(walletCardDataPending.has(key))return walletCardDataPending.get(key);
 const request=(async()=>{const r=await fetch(API+"/api/coins",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(bodyFor(u,sessionToken,key)),cache:"no-store"});const d=await r.json();if(!r.ok||!d.success)throw new Error(d.error||"Wallet couldn't be loaded.");const cardIndex=walletCards.findIndex(item=>String(item.walletId)===key);if(cardIndex>=activeCardIndex&&cardIndex<activeCardIndex+3)walletCardDataCache.set(key,d);return d;})().finally(()=>walletCardDataPending.delete(key));
 walletCardDataPending.set(key,request);return request;
}
function prefetchWalletCards(u,sessionToken,startIndex){
 const ids=walletCards.slice(startIndex,startIndex+3).map(item=>String(item.walletId||"")).filter(Boolean);
 for(const key of walletCardDataCache.keys())if(!ids.includes(key))walletCardDataCache.delete(key);
 ids.forEach(id=>{if(!walletCardDataCache.has(id)&&!walletCardDataPending.has(id))fetchWalletCardData(u,sessionToken,id).catch(()=>{});});
}
async function load(){
 renderAccount();
 if(loading)return;
 loading=true;
 $("coin-history").classList.add("coin-history-loading");
 const u=user();
 if(!u||!u.email){
   activeEmail="";
   walletId="";
   walletBalance=0;
   walletBalanceKnown=false;
   balanceVisible=false;
   renderWalletId();
   renderWalletBalance();
   $("coin-account").textContent="Not signed in";
   $("coin-signin").hidden=false;
   renderHistory([]);
   $("coin-history").classList.remove("coin-history-loading");
   const a=auth();
   if(a&&a.renderButton)a.renderButton($("coin-signin").querySelector("[data-sho-google-button]"));
   document.querySelectorAll("[data-pack]").forEach(b=>{b.disabled=true;b.textContent="Unavailable"});
   loading=false;
   return;
 }
 const email=String(u.email).trim().toLowerCase();
 if(activeEmail&&activeEmail!==email){
   walletCardDataCache.clear();walletCardDataPending.clear();
   walletId="";
   walletBalance=0;
   walletBalanceKnown=false;
   balanceVisible=false;
   renderWalletId();
   renderWalletBalance();
 }
 activeEmail=email;
 $("coin-signin").hidden=true;
 $("coin-account").textContent=email;
 say("Loading your wallet…");
 try{
   const sessionToken=await token();
   const cardsResponse=await fetch(API+"/api/wallet/cards",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(bodyFor(u,sessionToken,"",false)),cache:"no-store"});
   const cardsData=await cardsResponse.json().catch(()=>({}));
   if(!cardsResponse.ok||!cardsData.success)throw new Error(cardsData.error||"Wallet cards couldn't be loaded.");
   walletCards=Array.isArray(cardsData.cards)?cardsData.cards:[];
   const savedCard=localStorage.getItem("sho1re1_wallet_active_card_v1:"+email);
   let selectedIndex=walletCards.findIndex(card=>String(card.walletId)===String(savedCard));
   if(selectedIndex<0)selectedIndex=0;
   activeCardIndex=selectedIndex;
   walletId=String(walletCards[activeCardIndex]?.walletId||"");
   renderWalletCardNav();
   const d=await fetchWalletCardData(u,sessionToken,walletId);
   prefetchWalletCards(u,sessionToken,activeCardIndex);
   if(activeEmail!==email)return;
   walletBalance=Number(d.balance||0);
   walletBalanceKnown=Number.isFinite(walletBalance);
   walletId=String(d.walletId||"").trim();
   renderWalletBalance();
   renderWalletId();
   renderHistory(d.transactions||[]);
   loadWalletThemes();
   $("coin-history").classList.remove("coin-history-loading");
   renderWeeklyStatus(d.weeklyPackage);
   const customTopupButton=$("coin-custom-open");if(customTopupButton)customTopupButton.disabled=!d.topupsEnabled;
   $("coin-topup-note").textContent=d.topupsEnabled?"Choose a pack to add coins to this Google account.":"Top-ups are paused for now. Your existing Dots balance remains available.";
   document.querySelectorAll("[data-pack]").forEach(b=>{
     b.disabled=!d.topupsEnabled;
     b.textContent=({mini25:"₹4.38",quick50:"₹8.75",small75:"₹13.13",starter:"₹17.50",plus:"₹96.25",value:"₹210.00",big:"₹437.50",mega:"₹1,137.50",ultimate:"₹2,450.00"})[b.dataset.pack]||"Buy";
   });
   say("");
 }catch(e){
   walletBalanceKnown=false;
   walletId="";
   renderWalletBalance();
   renderWalletId();
   renderHistory([]);
   $("coin-history").classList.remove("coin-history-loading");
   say(e.message||"Wallet unavailable. Try again.");
 }finally{loading=false}
}
function renderWalletCardNav(){}
let walletThemeSwipeSlides=[],walletThemeSwipeIndex=-1,walletThemeSwipeReady=false,walletThemeSwipeLoading=false,walletThemeAutoStarted=false,walletThemeAutoRunning=false;
function buildWalletThemeSwipeSlides(){
 const currentId=walletThemeState.appliedTheme||"classic";
 // The showcase must use only active community themes returned by the database.
 const all=walletCommunityThemes.filter((theme,index,array)=>theme&&theme.id&&theme.id!==currentId&&/^https:\/\//i.test(String(theme.image||""))&&array.findIndex(item=>item.id===theme.id)===index);
 for(let i=all.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[all[i],all[j]]=[all[j],all[i]];}
 const current=WALLET_THEMES.find(theme=>theme.id===currentId)||walletCommunityThemes.find(theme=>theme.id===currentId)||{id:"classic",name:"Classic",image:""};
 walletThemeSwipeSlides=[...all.slice(0,3),current];
 walletThemeSwipeReady=true;
}
function showWalletThemeSwipeSlide(index){
 const card=document.querySelector(".coin-balance-card");
 if(!card||index<0||index>=walletThemeSwipeSlides.length)return;
 walletThemeSwipeIndex=index;
 const prompt=card.querySelector(".wallet-theme-slide-prompt");
 if(prompt){
  prompt.classList.remove("is-popping","is-applied");
  void prompt.offsetWidth;
  prompt.classList.add(index===walletThemeSwipeSlides.length-1?"is-applied":"is-popping");
 }
 const theme=walletThemeSwipeSlides[index];
 card.querySelectorAll(".wallet-theme-slide-next").forEach(layer=>layer.remove());
 const oldLayer=card.querySelector(".wallet-theme-swipe-layer");
 const next=document.createElement("div");
 next.className="wallet-theme-swipe-layer wallet-theme-slide-next";
 next.setAttribute("aria-hidden","true");
 if(theme&&theme.image)next.style.backgroundImage="url("+JSON.stringify(theme.image)+")";
 else next.style.background="linear-gradient(135deg,#f7f7f7 0%,#eeeeef 100%)";
 // Put the incoming layer AFTER the outgoing layer in DOM order.
 // Equal z-index layers paint in DOM order; inserting before the old layer hid every next theme.
 card.appendChild(next);
 card.dataset.cardTheme=theme&&theme.id?theme.id:"classic";
 card.dataset.walletThemeSwipe="preview";
 if(theme&&theme.image)inspectWalletThemeImage(card,theme);
 else setWalletCardTone(card,"light");
 // Force layout, then slide the new theme over the current card background.
 void next.offsetWidth;
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(!next.isConnected)return;
  next.classList.add("wallet-theme-slide-active");
  if(oldLayer&&oldLayer.isConnected)oldLayer.classList.add("wallet-theme-slide-out");
 }));
 let finished=false;
 const finish=()=>{
  if(finished||!next.isConnected)return;
  finished=true;
  if(oldLayer&&oldLayer.parentNode===card)oldLayer.remove();
  if(index===walletThemeSwipeSlides.length-1){
   next.remove();
   delete card.dataset.walletThemeSwipe;
   applyWalletCardTheme(walletThemeState.appliedTheme);
  }else{
   next.classList.remove("wallet-theme-slide-next","wallet-theme-slide-active");
   next.classList.add("wallet-theme-swipe-layer");
  }
 };
 next.addEventListener("transitionend",event=>{if(event.target===next&&event.propertyName==="transform")finish();},{once:true});
 setTimeout(finish,500);
}
async function startWalletThemeAutoShowcase(){
 if(walletThemeAutoStarted||walletThemeAutoRunning)return;
 walletThemeAutoRunning=true;
 try{
  if(!walletThemeSwipeReady)buildWalletThemeSwipeSlides();
  if(walletThemeSwipeSlides.length<2)return;
  walletThemeAutoStarted=true;
  await new Promise(resolve=>setTimeout(resolve,900));
  for(let i=0;i<walletThemeSwipeSlides.length;i++){
   if(document.hidden)await new Promise(resolve=>{const onVisible=()=>{if(!document.hidden){document.removeEventListener("visibilitychange",onVisible);resolve();}};document.addEventListener("visibilitychange",onVisible);});
   showWalletThemeSwipeSlide(i);
   await new Promise(resolve=>setTimeout(resolve,1550));
  }
 }catch(error){walletThemeAutoStarted=false;say(error.message||"Themes could not be loaded.");}
 finally{walletThemeAutoRunning=false;}
}
async function advanceWalletThemeSwipe(){
 if(walletThemeSwipeLoading)return;
 walletThemeSwipeLoading=true;
 try{
  if(!walletThemeSwipeReady){
   await walletThemeRequest("state");
   buildWalletThemeSwipeSlides();
  }
  if(walletThemeSwipeSlides.length>1){
   const first=walletThemeSwipeSlides[0];
   if(first&&first.image){
    await new Promise(resolve=>{
     const image=new Image();let done=false;
     const finish=()=>{if(done)return;done=true;resolve();};
     image.onload=finish;image.onerror=finish;image.src=first.image;
     setTimeout(finish,3500);
    });
   }
   showWalletThemeSwipeSlide(0);
  }
 }catch(error){say(error.message||"Themes could not be loaded.");}
 finally{walletThemeSwipeLoading=false;}
}
function leaveWalletThemeSwipe(){
 walletThemeSwipeIndex=-1;
 const card=document.querySelector(".coin-balance-card");
 if(card){
  card.querySelectorAll(".wallet-theme-swipe-layer,.wallet-theme-slide-next").forEach(layer=>layer.remove());
  delete card.dataset.walletThemeSwipe;
  applyWalletCardTheme(walletThemeState.appliedTheme);
 }
}
function showWalletCardCreateStatus(message,state="working",hideAfter=0){const card=document.querySelector(".coin-balance-card"),cue=card&&card.querySelector(".wallet-create-card-prompt");if(!cue)return;cue.textContent=message;cue.classList.remove("is-visible","is-working","is-success","is-error");cue.classList.add("is-visible","is-"+state);if(hideAfter)setTimeout(()=>{if(cue.textContent===message){cue.classList.remove("is-visible","is-working","is-success","is-error");cue.textContent="Create new card";}},hideAfter);}
async function createWalletCard(){const u=user();if(!u||!u.email){say("Sign in first.");showWalletCardCreateStatus("Sign in first","error",3500);return}say("Creating your new Dots card…");showWalletCardCreateStatus("Creating card…","working");try{const sessionToken=await token();const r=await fetch(API+"/api/wallet/cards",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken,"",false),action:"create"}),cache:"no-store"});const d=await r.json().catch(()=>({}));if(!r.ok||!d.success||!d.card)throw new Error(d.error||"Could not create the new card.");walletCards=Array.isArray(d.cards)?d.cards:walletCards;const idx=walletCards.findIndex(card=>card.walletId===d.card.walletId);activeCardIndex=idx>=0?idx:walletCards.length-1;walletId=String(d.card.walletId);walletCardDataCache.delete(walletId);localStorage.setItem("sho1re1_wallet_active_card_v1:"+String(u.email).toLowerCase(),walletId);const card=document.querySelector(".coin-balance-card");if(card){card.classList.remove("wallet-card-enter","wallet-card-create-enter");void card.offsetWidth;card.classList.add("wallet-card-create-enter");}renderWalletCardNav();await load();say("New card created with 100 Dots.");showWalletCardCreateStatus("Card created · +100 Dots","success",4200);}catch(e){const message=e.message||"Could not create the new card.";say(message);showWalletCardCreateStatus(message,"error",6000);}}
async function switchWalletCard(index,direction="next"){if(index<0||index>=walletCards.length||index===activeCardIndex)return;const u=user();if(!u)return;const card=document.querySelector(".coin-balance-card");if(card){card.style.transition="";card.style.transform="";card.style.opacity="";card.classList.remove("wallet-card-dragging","wallet-card-enter","wallet-card-create-enter","wallet-card-nav-enter","wallet-card-nav-exit");void card.offsetWidth;card.classList.add("wallet-card-nav-exit");await new Promise(resolve=>setTimeout(resolve,150));card.classList.remove("wallet-card-nav-exit");}activeCardIndex=index;walletId=String(walletCards[index].walletId);localStorage.setItem("sho1re1_wallet_active_card_v1:"+String(u.email).toLowerCase(),walletId);renderWalletCardNav();try{await load();}catch(_){}if(card){card.style.transition="";card.style.transform="";card.style.opacity="";void card.offsetWidth;card.classList.add("wallet-card-nav-enter");setTimeout(()=>{card.classList.remove("wallet-card-nav-enter");card.style.transition="";card.style.transform="";card.style.opacity="";},480);}}


async function openMyWalletCardsDrawer(){
 if(document.querySelector(".wallet-cards-drawer"))return;
 const u=user();if(!u||!u.email){say("Sign in first.");return}
 const sessionToken=await token();
 const source=document.querySelector(".coin-balance-card");if(!source)return;
 const overlay=document.createElement("div");overlay.className="wallet-cards-drawer";overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","Choose a wallet card");
 const track=document.createElement("div");track.className="wallet-cards-drawer-track";
 const oldOverflow=document.body.style.overflow;document.body.style.overflow="hidden";
 let closed=false;
 const finish=()=>{if(closed)return;closed=true;overlay.classList.remove("is-open");setTimeout(()=>{overlay.remove();document.body.style.overflow=oldOverflow;document.removeEventListener("keydown",onKey)},230)};
 const onKey=e=>{if(e.key==="Escape")finish()};
 for(let index=0;index<walletCards.length;index++){
  const item=walletCards[index],id=String(item.walletId||"");if(!id)continue;
  let data=null,cardThemeId="classic",cardTheme=null;
  try{data=await fetchWalletCardData(u,sessionToken,id)}catch(_){}
  try{const themeResponse=await fetch(API+"/api/wallet/themes",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken,id),action:"state"}),cache:"no-store"});const themeData=await themeResponse.json();if(themeResponse.ok&&themeData.success){cardThemeId=String(themeData.appliedTheme||"classic");cardTheme=WALLET_THEMES.find(theme=>theme.id===cardThemeId)||((themeData.communityThemes||[]).find(theme=>theme.id===cardThemeId)||null);}}catch(_){}
  const choice=document.createElement("button");choice.type="button";choice.className="wallet-cards-drawer-option"+(index===activeCardIndex?" is-current":"");choice.setAttribute("aria-label",(item.isPrimary?"Primary wallet":"Wallet card "+(index+1))+", "+(Number(data?.balance??item.balance)||0).toLocaleString("en-IN")+" Dots");
  const visual=source.cloneNode(true);visual.classList.remove("wallet-card-dragging","wallet-card-nav-enter","wallet-card-nav-exit","wallet-card-create-enter","wallet-card-create-held");const sourceStyle=getComputedStyle(source);visual.removeAttribute("style");visual.dataset.walletId=id;visual.dataset.cardTheme=cardThemeId;visual.dataset.cardTone=source.dataset.cardTone||"light";if(cardTheme&&cardTheme.image){visual.style.setProperty("background-image","url("+JSON.stringify(cardTheme.image)+")","important");visual.style.setProperty("background-size","cover","important");visual.style.setProperty("background-position","center","important");}else{visual.style.removeProperty("background-image");visual.style.removeProperty("background-size");visual.style.removeProperty("background-position");}["--wallet-card-ink","--wallet-card-muted","--wallet-card-control-bg"].forEach(name=>{const value=sourceStyle.getPropertyValue(name);if(value)visual.style.setProperty(name,value)});
  visual.querySelectorAll(".wallet-theme-slide-prompt,.wallet-create-card-prompt,.wallet-theme-swipe-layer,.wallet-theme-slide-next").forEach(node=>node.remove());
  const balance=visual.querySelector(".coin-wallet-balance-line strong");if(balance)balance.textContent=(Number(data?.balance??item.balance)||0).toLocaleString("en-IN");
  const idChip=visual.querySelector(".coin-wallet-id-chip");if(idChip){idChip.setAttribute("aria-label","Wallet ID "+id);idChip.title="Wallet ID "+id}
  const copy=visual.querySelector("#coin-wallet-copy");if(copy){copy.disabled=false;copy.addEventListener("click",e=>{e.stopPropagation();if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(id).then(()=>say("Wallet ID copied.")).catch(()=>say("Couldn't copy wallet ID."));else if(legacyCopyText(id))say("Wallet ID copied.");else say("Couldn't copy wallet ID.")})}
  const toggle=visual.querySelector("#coin-balance-toggle");if(toggle){toggle.disabled=true;toggle.setAttribute("aria-label","Balance shown in card preview");}
  visual.querySelectorAll("[id]").forEach(node=>node.removeAttribute("id"));
  choice.append(visual);
  choice.addEventListener("click",async()=>{finish();if(index!==activeCardIndex)await switchWalletCard(index,"drawer")});
  track.append(choice);
 }
 overlay.append(track);document.body.append(overlay);overlay.addEventListener("click",e=>{if(e.target===overlay)finish()});
 document.addEventListener("keydown",onKey);requestAnimationFrame(()=>overlay.classList.add("is-open"));
}

const swipeCard=document.querySelector(".coin-balance-card");
if(swipeCard){
 let startX=0,startY=0,dragging=false,axis="",pointerId=null,createBusy=false,createPanel=null,sendCue=null,receiveCue=null,longPressTimer=null,longPressOpened=false,suppressPickerClick=false;
 const makeCue=(kind,label)=>{const node=document.createElement("div");node.className="wallet-swipe-action wallet-swipe-"+kind;node.innerHTML='<span class="wallet-swipe-action-icon" aria-hidden="true">' +(kind==="send"?'<svg viewBox="0 0 24 24"><path d="M7 17 17 7M7 7h10v10"/></svg>':'<svg viewBox="0 0 24 24"><path d="M17 7 7 17M7 7v10h10"/></svg>')+'</span><strong>'+label+'</strong>';swipeCard.insertAdjacentElement("beforebegin",node);return node;};
 sendCue=makeCue("send","Send");receiveCue=makeCue("receive","Receive");
 const positionSwipeCues=()=>{const shell=swipeCard.offsetParent||document.querySelector(".coin-shell");if(!shell)return;const cardRect=swipeCard.getBoundingClientRect(),shellRect=shell.getBoundingClientRect(),mid=cardRect.top-shellRect.top+cardRect.height/2;sendCue.style.top=mid+"px";receiveCue.style.top=mid+"px";};
 positionSwipeCues();window.addEventListener("resize",positionSwipeCues,{passive:true});
 const resetCue=()=>{sendCue.style.setProperty("--cue-progress",0);receiveCue.style.setProperty("--cue-progress",0);};
 const clearCreatePanel=()=>{if(createPanel){createPanel.remove();createPanel=null;}swipeCard.classList.remove("wallet-card-create-held");};
 const returnCard=()=>{swipeCard.style.transition="transform .32s cubic-bezier(.2,.8,.2,1),opacity .25s ease";swipeCard.style.transform="";swipeCard.style.opacity="";setTimeout(()=>{swipeCard.style.transition="";clearCreatePanel();},350);};
 const showCreateChoices=()=>{if(createPanel)return;createPanel=document.createElement("div");createPanel.className="wallet-card-create-choice";createPanel.innerHTML='<span class="wallet-card-create-question">Create another card?</span><div class="wallet-card-create-actions"><button type="button" class="wallet-card-create-cancel">Cancel</button><button type="button" class="wallet-card-create-confirm">Create</button></div>';swipeCard.insertAdjacentElement("beforebegin",createPanel);createPanel.querySelector(".wallet-card-create-cancel").addEventListener("click",returnCard);createPanel.querySelector(".wallet-card-create-confirm").addEventListener("click",async()=>{if(createBusy)return;createBusy=true;const button=createPanel.querySelector(".wallet-card-create-confirm");button.disabled=true;button.textContent="Creating…";swipeCard.style.transition="transform .24s ease,opacity .24s ease";swipeCard.style.transform="";swipeCard.style.opacity="";setTimeout(()=>{swipeCard.style.transition="";clearCreatePanel();},260);try{await createWalletCard();}finally{createBusy=false;}});swipeCard.classList.add("wallet-card-create-held");};
 swipeCard.addEventListener("pointerdown",event=>{if(event.pointerType!=="touch"&&event.pointerType!=="pen")return;if(createPanel||event.target.closest("button,a,input,select,textarea,[role=button]"))return;startX=event.clientX;startY=event.clientY;dragging=false;axis="";longPressOpened=false;suppressPickerClick=false;pointerId=event.pointerId;clearTimeout(longPressTimer);longPressTimer=setTimeout(()=>{if(pointerId===event.pointerId&&!dragging){longPressOpened=true;suppressPickerClick=true;pointerId=null;swipeCard.classList.remove("wallet-card-dragging");swipeCard.style.transition="";swipeCard.style.transform="";swipeCard.style.opacity="";openMyWalletCardsDrawer().catch(error=>say(error.message||"Your cards could not be opened."));}},560);},{passive:true});
 // A normal tap also opens the card-only selector; swipes and card controls keep their existing actions.
 swipeCard.addEventListener("click",event=>{if(event.target.closest("button,a,input,select,textarea,[role=button]"))return;if(suppressPickerClick){suppressPickerClick=false;event.preventDefault();event.stopPropagation();return;}openMyWalletCardsDrawer().catch(error=>say(error.message||"Your cards could not be opened."));});
 swipeCard.addEventListener("pointermove",event=>{if(pointerId===null||event.pointerId!==pointerId)return;const dx=event.clientX-startX,dy=event.clientY-startY;if(Math.abs(dx)>12||Math.abs(dy)>12){clearTimeout(longPressTimer);suppressPickerClick=true;}if(!axis){if(Math.abs(dx)<8&&Math.abs(dy)<8)return;axis=Math.abs(dy)>Math.abs(dx)*1.12?"vertical":"horizontal";dragging=true;swipeCard.classList.add("wallet-card-dragging");}if(!dragging)return;if(axis==="horizontal"){event.preventDefault();const limit=Math.max(80,window.innerWidth*.25),offset=Math.max(-limit,Math.min(limit,dx)),progress=Math.abs(offset)/limit;swipeCard.style.transform="translate3d("+offset+"px,0,0) scale("+(1-progress*.018)+")";swipeCard.style.opacity=String(1-progress*.035);sendCue.style.setProperty("--cue-progress",offset<0?progress:0);receiveCue.style.setProperty("--cue-progress",offset>0?progress:0);}else{event.preventDefault();const offset=Math.max(-112,Math.min(150,dy*.68));swipeCard.style.transform="translate3d(0,"+offset+"px,0) scale("+(1-Math.min(Math.abs(offset),150)/150*.018)+")";swipeCard.style.opacity=String(1-Math.min(Math.abs(offset),150)/150*.08);}},{passive:false});
 const finish=event=>{if(pointerId===null||event.pointerId!==pointerId)return;clearTimeout(longPressTimer);const dx=event.clientX-startX,dy=event.clientY-startY,completedAxis=axis,wasDragging=dragging;pointerId=null;dragging=false;axis="";swipeCard.classList.remove("wallet-card-dragging");if(!wasDragging)return;if(completedAxis==="horizontal"){const threshold=Math.max(65,window.innerWidth*.12),kind=dx<0?"send":"receive";resetCue();if(Math.abs(dx)>=threshold){swipeCard.style.transition="transform .24s cubic-bezier(.2,.8,.2,1),opacity .2s ease";swipeCard.style.transform="";swipeCard.style.opacity="";setTimeout(()=>{swipeCard.style.transition="";if(kind==="send")openShare();else openRequest();},130);}else returnCard();return;}if(completedAxis!=="vertical")return;if(dy>0&&dy>=55){const heldOffset=Math.max(38,Math.min(150,dy*.68));swipeCard.style.transition="none";swipeCard.style.transform="translate3d(0,"+heldOffset+"px,0) scale("+(1-Math.min(heldOffset,150)/150*.018)+")";swipeCard.style.opacity=String(1-Math.min(heldOffset,150)/150*.08);showCreateChoices();}else if(dy<0&&Math.abs(dy)>=55&&walletCards.length>1){switchWalletCard((activeCardIndex+1)%walletCards.length,"next");}else returnCard();};
 swipeCard.addEventListener("pointerup",finish,{passive:true});swipeCard.addEventListener("pointercancel",()=>{clearTimeout(longPressTimer);if(pointerId!==null){pointerId=null;dragging=false;axis="";swipeCard.classList.remove("wallet-card-dragging");resetCue();returnCard();}},{passive:true});
}
async function startTopup(packId,openQrPage=false,customDots=null){const u=user();if(!u||!u.email){say("Sign in with Google before topping up.");return}const buttons=[...document.querySelectorAll("[data-pack]")];buttons.forEach(b=>b.disabled=true);let paymentTab=null;if(!openQrPage){try{paymentTab=window.open("about:blank","_blank");if(paymentTab)paymentTab.document.title="Opening UPI app…"}catch(_){}}say("Creating a secure top-up order…");try{const sessionToken=await token();const r=await fetch(API+"/api/coins/orders",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),packId,...(customDots===null?{}:{customDots})}),cache:"no-store"});const d=await r.json();if(!r.ok||!d.success||!d.order)throw new Error(d.error||"Could not create the top-up order.");const upiIntent=String(d.order.upiIntent||"").trim(),checkoutUrl=String(d.order.checkoutUrl||"").trim();const isUpiIntent=/^(?:upi|intent):\/\//i.test(upiIntent);const target=openQrPage?checkoutUrl:(isUpiIntent?upiIntent:checkoutUrl);if(!target)throw new Error(openQrPage?"The order QR page is unavailable for this package.":"The gateway did not return a payment link.");localStorage.setItem(PENDING,JSON.stringify({orderId:d.order.orderId,email:String(u.email).toLowerCase(),walletId}));if(paymentTab&&!paymentTab.closed){paymentTab.location.replace(target)}else{location.assign(target)}}catch(e){if(paymentTab&&!paymentTab.closed)paymentTab.close();say(e.message||"Top-up could not start.");buttons.forEach(b=>b.disabled=false);load()}}async function verifyPending(){if(verifying)return;let p;try{p=JSON.parse(localStorage.getItem(PENDING)||"null")}catch(_){p=null}const u=user();if(!p||!u||String(u.email).toLowerCase()!==p.email)return;verifying=true;try{const sessionToken=await token();const r=await fetch(API+"/api/coins/verify",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken,p.walletId||walletId),orderId:p.orderId}),cache:"no-store"});const d=await r.json();if(r.ok&&d.status==="paid"){localStorage.removeItem(PENDING);say("Top-up confirmed. Your Dots have been added.");await load()}else if(!r.ok){say(d.error||"Couldn't verify the payment yet.")}}catch(e){say(e.message||"Payment verification will retry when you return.")}finally{verifying=false}}
function renderWeeklyStatus(item){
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
async function startMonthlyPackage(packageId,openQrPage=false){
const u=user();if(!u||!u.email){say("Sign in with Google before buying a monthly package.");return}
const buttons=[...document.querySelectorAll("[data-weekly-pack]")];buttons.forEach(b=>b.disabled=true);
let paymentTab=null;
if(!openQrPage){try{paymentTab=window.open("about:blank","_blank");if(paymentTab)paymentTab.document.title="Opening UPI app…";}catch(_){}}
say("Creating your 30-day Dots package order…");
try{
const sessionToken=await token();
const r=await fetch(API+"/api/dots/packages/orders",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),packageId}),cache:"no-store"});
const d=await r.json();if(!r.ok||!d.success||!d.order)throw new Error(d.error||"Could not create the monthly package order.");
const upiIntent=String(d.order.upiIntent||"").trim(),checkoutUrl=String(d.order.checkoutUrl||"").trim();
const isUpiIntent=/^(?:upi|intent):\/\//i.test(upiIntent)
const target=openQrPage?checkoutUrl:(isUpiIntent?upiIntent:checkoutUrl);
if(!target)throw new Error(openQrPage?"The order QR page is unavailable for this package.":"The gateway did not return a payment link.");
localStorage.setItem(WEEKLY_PENDING,JSON.stringify({type:"monthly",orderId:d.order.orderId,email:String(u.email).toLowerCase(),walletId}));
if(paymentTab&&!paymentTab.closed)paymentTab.location.replace(target);else location.assign(target);
}catch(e){if(paymentTab&&!paymentTab.closed)paymentTab.close();say(e.message||"Monthly package checkout could not start.");loadMonthlyPackages();}
}
let verifyingWeekly=false,lastWeeklyVerify=0;
async function verifyWeeklyPending(){
if(verifyingWeekly||Date.now()-lastWeeklyVerify<12000)return;
let p;try{p=JSON.parse(localStorage.getItem(WEEKLY_PENDING)||"null")}catch(_){p=null}
const u=user();if(!p||!u||String(u.email).toLowerCase()!==p.email)return;
verifyingWeekly=true;lastWeeklyVerify=Date.now();
try{
const sessionToken=await token();
const r=await fetch(API+"/api/dots/packages/verify",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken,p.walletId||walletId),orderId:p.orderId}),cache:"no-store"});
const d=await r.json();
if(r.ok&&d.status==="paid"){localStorage.removeItem(WEEKLY_PENDING);say("Monthly package confirmed. "+Number(d.dotsAdded||0).toLocaleString()+" Dots added to this card's balance.");await load();await loadMonthlyPackages();}
else if(!r.ok)say(d.error||"Monthly package payment is not verified yet.");
}catch(e){say(e.message||"Payment verification will retry when you return.");}
finally{verifyingWeekly=false;}
}

const shareModal=$("coin-share-modal"),shareAmount=$("coin-share-amount"),shareIdentifier=$("coin-share-identifier"),shareEmail=$("coin-share-email"),shareWalletId=$("coin-share-wallet-id"),shareWalletField=$("coin-share-wallet-field"),shareEmailField=$("coin-share-email-field"),shareModeId=$("coin-share-mode-id"),shareModeEmail=$("coin-share-mode-email"),shareFind=$("coin-share-find"),shareMatch=$("coin-share-match"),shareSelect=$("coin-share-select"),shareConfirm=$("coin-share-confirm"),sharePay=$("coin-share-pay"),shareMessage=$("coin-share-message"),shareBiometricNote=$("coin-share-biometric-note");
const requestModal=$("coin-request-modal"),requestAmount=$("coin-request-amount"),requestResult=$("coin-request-result"),requestMessage=$("coin-request-message");let requestAutoConfirm=false,requestLinkHandled=false;
let shareRecipient="",shareRecipientProfile=null,shareRequestedAmount=0,shareTransferId="",shareBiometricSupported=false,shareBiometricReady=false,shareBiometricChecking=false,shareForceRegistration=false,shareLookupKey="",shareRecipientMode="wallet";
let transferSuccessAudio=null;
function prepareTransferSuccessAudio(){
 try{
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)return;
  if(!transferSuccessAudio)transferSuccessAudio=new AudioContextClass();
  if(transferSuccessAudio.state==="suspended")transferSuccessAudio.resume().catch(()=>{});
 }catch(_){}
}
function playTransferSuccessSound(){
 const ctx=transferSuccessAudio;if(!ctx)return;
 try{
  if(ctx.state==="suspended")ctx.resume().catch(()=>{});
  const now=ctx.currentTime;
  const master=ctx.createGain();master.gain.setValueAtTime(0.0001,now);master.gain.exponentialRampToValueAtTime(0.48,now+0.035);master.gain.exponentialRampToValueAtTime(0.0001,now+1.35);master.connect(ctx.destination);
  const notes=[{f:523.25,t:0,d:.42},{f:659.25,t:.09,d:.48},{f:783.99,t:.18,d:.62},{f:1046.5,t:.32,d:.78}];
  notes.forEach(n=>{const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type="sine";osc.frequency.setValueAtTime(n.f,now+n.t);gain.gain.setValueAtTime(.0001,now+n.t);gain.gain.exponentialRampToValueAtTime(.72,now+n.t+.025);gain.gain.exponentialRampToValueAtTime(.0001,now+n.t+n.d);osc.connect(gain);gain.connect(master);osc.start(now+n.t);osc.stop(now+n.t+n.d+.03);});
  const sparkle=ctx.createOscillator(),sparkleGain=ctx.createGain();sparkle.type="triangle";sparkle.frequency.setValueAtTime(1567.98,now+.38);sparkleGain.gain.setValueAtTime(.0001,now+.38);sparkleGain.gain.exponentialRampToValueAtTime(.22,now+.42);sparkleGain.gain.exponentialRampToValueAtTime(.0001,now+1.05);sparkle.connect(sparkleGain);sparkleGain.connect(master);sparkle.start(now+.38);sparkle.stop(now+1.08);
 }catch(_){}
}
function setShareRecipientMode(mode){shareRecipientMode=mode==="email"?"email":"wallet";const byId=shareRecipientMode==="wallet";if(shareWalletField)shareWalletField.hidden=!byId;if(shareEmailField)shareEmailField.hidden=byId;if(shareModeId)shareModeId.setAttribute("aria-pressed",String(byId));if(shareModeEmail)shareModeEmail.setAttribute("aria-pressed",String(!byId));}
function resetShare(){shareAmount.value="";shareRequestedAmount=0;if(shareIdentifier)shareIdentifier.value="";if(shareEmail)shareEmail.value="";if(shareWalletId)shareWalletId.value="";setShareRecipientMode("wallet");updateShareEstimate();shareRecipient="";shareRecipientProfile=null;shareTransferId="";shareLookupKey="";shareMatch.hidden=true;shareConfirm.hidden=true;shareMessage.textContent="";shareBiometricSupported=false;shareBiometricReady=false;shareBiometricChecking=false;shareForceRegistration=false;shareBiometricNote.textContent="Use your phone\'s fingerprint or screen lock to approve this transfer.";sharePay.disabled=true;sharePay.textContent="Check phone security";shareFind.disabled=false;$("coin-share-step-find").hidden=false}
let walletQrScannerStream=null,walletQrScannerFrame=0,walletQrScannerBusy=false;
function walletCardLink(){const url=new URL(location.href);url.search="";url.hash="";url.searchParams.set("dotsPay",String(walletId||"").trim().toUpperCase());return url.toString()}
function renderWalletReceiveQr(){
 const node=$("wallet-receive-qr"),caption=$("wallet-receive-qr-caption");if(!node)return;
 node.innerHTML="";
 const id=String(walletId||"").trim().toUpperCase();
 if(!/^SW[A-F0-9]{20}$/.test(id)){if(caption)caption.textContent="Your active card is still loading.";return}
 const link=walletCardLink();if(caption)caption.textContent="Scan to open your active card";
 if(window.QRCode){new QRCode(node,{text:link,width:158,height:158,colorDark:"#111111",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});}
 else{node.textContent="QR generator unavailable. Refresh and try again."}
}
function stopWalletQrScanner(){
 if(walletQrScannerFrame)cancelAnimationFrame(walletQrScannerFrame);walletQrScannerFrame=0;
 if(walletQrScannerStream){walletQrScannerStream.getTracks().forEach(track=>track.stop());walletQrScannerStream=null}
 const video=$("wallet-send-camera"),frame=video&&video.closest(".wallet-scan-frame");
 if(video){video.pause();video.srcObject=null}
 if(frame)frame.classList.remove("is-active");
 walletQrScannerBusy=false;
}
async function startWalletQrScanner(){
 const video=$("wallet-send-camera"),status=$("wallet-scan-status"),button=$("wallet-scan-start"),frame=video&&video.closest(".wallet-scan-frame");
 if(!video||!status||!button)return;
 if(!("BarcodeDetector"in window)){status.textContent="QR scanning is not supported in this browser. Open this wallet in Chrome.";return}
 try{
  button.disabled=true;status.textContent="Requesting camera access…";
  const detector=new BarcodeDetector({formats:["qr_code"]});
  walletQrScannerStream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}}});
  video.srcObject=walletQrScannerStream;await video.play();if(frame)frame.classList.add("is-active");
  status.textContent="Point the camera at a QR code.";
  const scan=async()=>{
   if(!walletQrScannerStream||shareModal.hidden)return;
   if(!walletQrScannerBusy&&video.readyState>=2){
    walletQrScannerBusy=true;
    try{
     const codes=await detector.detect(video),value=codes&&codes[0]&&String(codes[0].rawValue||"").trim();
     if(value){stopWalletQrScanner();status.textContent="QR found. Opening…";routeWalletScannedQr(value);return}
    }catch(_){}
    walletQrScannerBusy=false;
   }
   if(walletQrScannerStream)walletQrScannerFrame=requestAnimationFrame(scan);
  };
  walletQrScannerFrame=requestAnimationFrame(scan);
 }catch(error){
  stopWalletQrScanner();status.textContent=error&&error.name==="NotAllowedError"?"Camera permission denied. Allow camera access and try again.":"Could not start the camera. Check browser permissions.";
 }finally{button.disabled=false}
}
function routeWalletScannedQr(value){
 let target;try{target=new URL(value,location.href)}catch(_){target=null}
 if(target&&/^https?:$/.test(target.protocol)){location.assign(target.href);return}
 const id=String(value||"").trim().toUpperCase();
 if(/^SW[A-F0-9]{20}$/.test(id)){
  shareIdentifier.value=id;$("wallet-scan-status").textContent="Wallet ID detected. Tap Search account below.";
  shareIdentifier.focus();return;
 }
 $("wallet-scan-status").textContent="QR scanned, but it is not a web link or Sawantwadi wallet ID.";
}
$("wallet-scan-start").addEventListener("click",startWalletQrScanner);
function openShare(){resetShare();shareModal.hidden=false;stopWalletQrScanner();const status=$("wallet-scan-status");if(status)status.textContent="Camera starts when you tap Open scanner.";setTimeout(()=>{if(shareIdentifier)shareIdentifier.focus()},30)}
function openRequest(){requestAmount.value="";requestResult.hidden=true;$("coin-request-form").hidden=false;requestMessage.textContent="";requestModal.hidden=false;renderWalletReceiveQr();setTimeout(()=>requestAmount.focus(),30)}
function closeRequest(){requestModal.hidden=true}

$("coin-request-close").addEventListener("click",closeRequest);
requestModal.addEventListener("click",e=>{if(e.target===requestModal)closeRequest()});
const REQUEST_LINK_MASK="sw12-dots-link";
function encodeRequest(payload){
 const bytes=new TextEncoder().encode(JSON.stringify(payload)),key=new TextEncoder().encode(REQUEST_LINK_MASK);
 let binary="";for(let i=0;i<bytes.length;i++)binary+=String.fromCharCode(bytes[i]^key[i%key.length]);
 return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function decodeRequest(value){
 const b64=value.replace(/-/g,"+").replace(/_/g,"/"),binary=atob(b64+"=".repeat((4-b64.length%4)%4));
 const key=new TextEncoder().encode(REQUEST_LINK_MASK),bytes=Uint8Array.from(binary,(c,i)=>c.charCodeAt(0)^key[i%key.length]);
 return JSON.parse(new TextDecoder().decode(bytes));
}
$("coin-request-create").addEventListener("click",()=>{
 const amount=Number(requestAmount.value),id=String(walletId||"").trim().toUpperCase(),u=user();
 if(!u||!u.email){requestMessage.textContent="Sign in before creating a receive link.";return}
 if(!/^SW[A-F0-9]{20}$/.test(id)){requestMessage.textContent="Your wallet ID is still loading. Try again in a moment.";return}
 if(!Number.isSafeInteger(amount)||amount<1||amount>1000000){requestMessage.textContent="Enter an amount from 1 to 1,000,000 Dots.";return}
 const payload={v:2,walletId:id,amount};
 const url=new URL(location.href);url.searchParams.set("dotsRequest",encodeRequest(payload));
 $("coin-request-link").textContent=url.toString();requestResult.hidden=false;$("coin-request-form").hidden=true;requestMessage.textContent="Receive link created on this device. No request record was saved.";
});
$("coin-request-copy").addEventListener("click",async()=>{
 const value=$("coin-request-link").textContent;
 try{await navigator.clipboard.writeText(value);requestMessage.textContent="Request link copied."}
 catch(_){requestMessage.textContent="Copy isn't available here. Press and hold the link to copy it."}
});
function processDotsPayLink(){
 const params=new URLSearchParams(location.search),id=String(params.get("dotsPay")||"").trim().toUpperCase();
 if(!/^SW[A-F0-9]{20}$/.test(id))return;
 const own=String(walletId||"").trim().toUpperCase();if(own&&id===own)return;
 openShare();shareIdentifier.value=id;shareMessage.textContent="Wallet card detected. Tap Search account.";
}
function processDotsRequest(){
 if(requestLinkHandled)return;
 const params=new URLSearchParams(location.search),raw=params.get("dotsRequest");if(!raw)return;
 let payload;try{payload=decodeRequest(raw)}catch(_){requestLinkHandled=true;say("This Dots receive link is invalid.");return}
 const validAmount=payload&&Number.isSafeInteger(payload.amount)&&payload.amount>=1&&payload.amount<=1000000;
 const isWalletLink=payload&&payload.v===2&&typeof payload.walletId==="string"&&/^SW[A-F0-9]{20}$/i.test(payload.walletId);
 const isLegacyLink=payload&&payload.v===1&&typeof payload.email==="string"&&/^[^\s@]+@gmail\.com$/i.test(payload.email);
 if(!validAmount||(!isWalletLink&&!isLegacyLink)){requestLinkHandled=true;say("This Dots receive link is invalid.");return}
 const u=user();if(!u||!u.email)return;
 requestLinkHandled=true;openShare();shareRequestedAmount=payload.amount;
 if(isWalletLink){
   setShareRecipientMode("wallet");shareIdentifier.value=payload.walletId.trim().toUpperCase();
 }else{
   setShareRecipientMode("email");shareIdentifier.value=payload.email.trim().toLowerCase();
 }
 setTimeout(()=>shareFind.click(),80);
}
function closeShare(){stopWalletQrScanner();shareModal.hidden=true;resetShare()}
if(shareModeId)shareModeId.addEventListener("click",()=>setShareRecipientMode("wallet"));if(shareModeEmail)shareModeEmail.addEventListener("click",()=>setShareRecipientMode("email"));$("coin-share-close").addEventListener("click",closeShare);
shareModal.addEventListener("click",e=>{if(e.target===shareModal)closeShare()});
shareFind.addEventListener("click",async()=>{
 const u=user(),identifier=String(shareIdentifier&&shareIdentifier.value||"").trim();
 const isWalletId=/^SW[A-F0-9]{20}$/i.test(identifier),isEmail=/^[^\s@]+@gmail\.com$/i.test(identifier);
 if(!isWalletId&&!isEmail){shareMessage.textContent="Enter a Gmail address or a valid Sawantwadi wallet ID.";return}
 if(!u||!u.email){shareMessage.textContent="Sign in first.";return}
 shareFind.disabled=true;shareMessage.textContent="Searching…";
 try{
  const sessionToken=await token(),lookupBody=isWalletId?{recipientWalletId:identifier.toUpperCase()}:{recipientEmail:identifier.toLowerCase()};
  const r=await fetch(API+"/api/dots/transfer/lookup",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),...lookupBody}),cache:"no-store"}),d=await r.json();
  if(!r.ok||!d.success)throw new Error(d.error||"Could not find this account.");
  if(!d.found)throw new Error(isWalletId?"No Sawantwadi wallet matches that ID.":"This Gmail is not registered in Sawantwadi.");
  if(String(d.walletId||"")===String(walletId||""))throw new Error("You cannot send Dots to your own wallet.");
  shareRecipient=d.email;shareRecipientProfile={name:d.displayName||d.name||d.profileName||"",pfp:d.pfp||d.avatar||d.picture||d.photoURL||d.profileImage||"",email:d.displayEmail||d.email};
  shareMessage.textContent="";shareSelect.click();
 }catch(e){shareLookupKey="";shareMessage.textContent=e.message||"Account lookup failed."}finally{shareFind.disabled=false}
});
function maybeAutoShareLookup(){
 if(!shareIdentifier)return;
 const value=String(shareIdentifier.value||"").trim(),valid=/^SW[A-F0-9]{20}$/i.test(value)||/^[^\s@]+@gmail\.com$/i.test(value),key=value.toLowerCase();
 if(valid&&!shareFind.disabled&&shareLookupKey!==key){shareLookupKey=key;shareFind.click();}
}
if(shareIdentifier)shareIdentifier.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();shareFind.click();}});
if(shareIdentifier)shareIdentifier.addEventListener("input",()=>{shareLookupKey="";});
shareAmount.addEventListener("input",()=>{updateShareEstimate();updateSharePayState();});
function shareCost(amount){const tax=amount>100?Math.ceil(amount*0.03):0;return{tax,total:amount+tax}}
function updateShareEstimate(){
 const amount=Number(shareAmount.value),valid=Number.isSafeInteger(amount)&&amount>0&&amount<=1000000;
 const estimate=$("coin-share-estimate");if(!estimate)return;
 estimate.hidden=!shareAmount.value;
 if(!valid){$("coin-share-estimate-tax").textContent="—";$("coin-share-estimate-total").textContent="Enter a valid amount";return}
 const cost=shareCost(amount);$("coin-share-estimate-tax").textContent=cost.tax.toLocaleString()+" Dots";
 $("coin-share-estimate-total").textContent=cost.total.toLocaleString()+" Dots";
}
function updateSharePayState(){
 const amount=Number(shareAmount.value),valid=Number.isSafeInteger(amount)&&amount>0&&amount<=1000000;
 const cost=valid?shareCost(amount):{tax:0,total:0};
 const balance=walletBalanceKnown?walletBalance:NaN;
 const enough=Number.isFinite(balance)&&balance>=cost.total;
 sharePay.disabled=!shareBiometricSupported||shareBiometricChecking||!enough||!valid;
 const remaining=$("coin-share-remaining");
 if(valid&&Number.isFinite(balance)){
   if(!enough){remaining.textContent="You need "+(cost.total-balance).toLocaleString()+" more Dots to make this transfer.";remaining.classList.add("is-short");}
   else{remaining.textContent="Balance after transfer: "+(balance-cost.total).toLocaleString()+" Dots";remaining.classList.remove("is-short");}
 }else{remaining.textContent="";remaining.classList.remove("is-short")}
 const action=shareForceRegistration||!shareBiometricReady?"Set up & send":"Send";
 sharePay.textContent=valid?action+" "+amount.toLocaleString()+" Dots":"Enter an amount";
}
shareAmount.addEventListener("input",()=>{updateShareEstimate();updateSharePayState();});
shareSelect.addEventListener("click",()=>{
 if(!shareRecipient)return;
 $("coin-share-step-find").hidden=true;shareMatch.hidden=true;shareConfirm.hidden=false;
 const profile=shareRecipientProfile||{},cached=window.Sho1re1Profiles&&window.Sho1re1Profiles.read?window.Sho1re1Profiles.read(shareRecipient):null;
 const name=String(profile.name||(cached&&cached.name)||shareRecipient.split("@")[0]).trim(),picture=String(profile.pfp||(cached&&cached.pfp)||"").trim();
 $("coin-share-recipient").textContent=name||"Sawantwadi user";$("coin-share-recipient-email").textContent=shareRecipient;
 const pfp=$("coin-share-recipient-pfp"),fallback=$("coin-share-recipient-fallback");
 if(pfp){pfp.hidden=!picture;pfp.onerror=()=>{pfp.hidden=true;if(fallback)fallback.hidden=false};if(picture)pfp.src=picture;else pfp.removeAttribute("src");}
 if(fallback){fallback.textContent=(name||"S").slice(0,1).toUpperCase();fallback.hidden=!!picture;}
 shareAmount.value=shareRequestedAmount?String(shareRequestedAmount):"";updateShareEstimate();shareMessage.textContent="";
 shareBiometricNote.textContent="Checking this phone for secure biometric verification…";updateSharePayState();refreshShareBiometricStatus();
});
function fromBase64Url(value){
 const text=String(value||"").replace(/-/g,"+").replace(/_/g,"/");
 const raw=atob(text+"=".repeat((4-text.length%4)%4));
 return Uint8Array.from(raw,char=>char.charCodeAt(0));
}
function toBase64Url(buffer){
 const bytes=new Uint8Array(buffer);let binary="";for(let i=0;i<bytes.length;i++)binary+=String.fromCharCode(bytes[i]);
 return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function creationOptionsFromJSON(options){
 return {...options,challenge:fromBase64Url(options.challenge),user:{...options.user,id:fromBase64Url(options.user.id)},excludeCredentials:(options.excludeCredentials||[]).map(item=>({...item,id:fromBase64Url(item.id)}))};
}
function requestOptionsFromJSON(options){
 return {...options,challenge:fromBase64Url(options.challenge),allowCredentials:(options.allowCredentials||[]).map(item=>({...item,id:fromBase64Url(item.id)}))};
}
function serializeWebAuthnCredential(credential,registration){
 const response=credential.response,packed={clientDataJSON:toBase64Url(response.clientDataJSON)};
 if(registration){
   packed.attestationObject=toBase64Url(response.attestationObject);
   if(typeof response.getTransports==="function")packed.transports=response.getTransports();
 }else{
   packed.authenticatorData=toBase64Url(response.authenticatorData);
   packed.signature=toBase64Url(response.signature);
   packed.userHandle=response.userHandle?toBase64Url(response.userHandle):null;
 }
 return {id:credential.id,rawId:toBase64Url(credential.rawId),type:credential.type,response:packed,clientExtensionResults:credential.getClientExtensionResults?credential.getClientExtensionResults():{},authenticatorAttachment:credential.authenticatorAttachment||null};
}
async function shareWebAuthnRequest(path,payload={}){
 const u=user();if(!u||!u.email)throw new Error("Sign in with Google first.");
 const sessionToken=await token();
 const r=await fetch(API+path,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),...payload}),cache:"no-store"});
 const d=await r.json().catch(()=>({}));
 if(!r.ok||!d.success)throw new Error(d.error||"Phone verification could not be completed.");
 return d;
}
async function refreshShareBiometricStatus(){
 shareBiometricChecking=true;shareBiometricSupported=false;shareBiometricReady=false;shareForceRegistration=false;
 shareBiometricNote.textContent="Checking this phone for biometric security…";updateSharePayState();
 try{
   if(!window.isSecureContext||!window.PublicKeyCredential||!navigator.credentials||typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable!=="function")throw new Error("This browser does not support phone biometric approval. Open Sawantwadi in Chrome on a device with screen lock enabled.");
   const available=await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
   if(!available)throw new Error("No phone fingerprint or secure screen-lock authenticator is available on this device.");
   shareBiometricSupported=true;
   const status=await shareWebAuthnRequest("/api/dots/webauthn/status");
   shareBiometricReady=!!status.hasPasskey;
   shareBiometricNote.textContent=shareBiometricReady?"Your phone will confirm before Dots are sent. Your fingerprint stays on this device.":"First transfer on this phone? Set up takes a moment, then your phone confirms the payment.";
 }catch(error){
   shareBiometricSupported=false;shareBiometricNote.textContent=error.message||"Phone biometric verification is unavailable.";
 }finally{shareBiometricChecking=false;updateSharePayState();}
}
async function registerSharePasskey(){
 shareBiometricChecking=true;sharePay.disabled=true;shareMessage.textContent="Setting up phone verification…";
 try{
   const setup=await shareWebAuthnRequest("/api/dots/webauthn/register/options");
   const credential=await navigator.credentials.create({publicKey:creationOptionsFromJSON(setup.options)});
   if(!credential)throw new Error("Phone setup was cancelled. No Dots were sent.");
   await shareWebAuthnRequest("/api/dots/webauthn/register/verify",{challengeId:setup.challengeId,webauthnRegistration:serializeWebAuthnCredential(credential,true)});
   shareBiometricReady=true;shareForceRegistration=false;
   shareBiometricNote.textContent="Phone verified. Approve the transfer on your phone.";
   shareMessage.textContent="Confirm this transfer on your phone…";
 }finally{shareBiometricChecking=false;updateSharePayState();}
}
async function sendDotsWithPhoneApproval(){
 const u=user(),amount=Number(shareAmount.value);
 if(!u||!shareRecipient||!Number.isSafeInteger(amount)||amount<1||amount>1000000)return;
 if(!shareTransferId)shareTransferId=crypto.randomUUID();
 shareBiometricChecking=true;sharePay.disabled=true;shareMessage.textContent="Confirm with your phone…";
 try{
   const authOptions=await shareWebAuthnRequest("/api/dots/transfer/auth-options",{recipientEmail:shareRecipient,amount,transferId:shareTransferId});
   const assertion=await navigator.credentials.get({publicKey:requestOptionsFromJSON(authOptions.options)});
   if(!assertion)throw new Error("Phone verification was cancelled. No Dots were sent.");
   shareMessage.textContent="Verifying approval and sending Dots…";
   const result=await shareWebAuthnRequest("/api/dots/transfer",{recipientEmail:shareRecipient,amount,transferId:shareTransferId,webauthnChallengeId:authOptions.challengeId,webauthnResponse:serializeWebAuthnCredential(assertion,false)});
   shareMessage.textContent="";
   playTransferSuccessSound();
   const successOverlay=$("coin-transfer-success");if(successOverlay){successOverlay.hidden=false;successOverlay.setAttribute("aria-hidden","false");}
   shareTransferId="";walletBalance=Number(result.senderBalance);walletBalanceKnown=Number.isFinite(walletBalance);renderWalletBalance();await load();
   setTimeout(()=>{if(successOverlay){successOverlay.hidden=true;successOverlay.setAttribute("aria-hidden","true");}closeShare();},1600);
 }catch(error){
   if(error&&error.name==="NotAllowedError"){
     shareForceRegistration=true;shareBiometricReady=false;
     shareBiometricNote.textContent="No Dots were sent. This phone may not have the saved passkey. Set up phone verification on this device to continue.";
   }
   throw error;
 }finally{shareBiometricChecking=false;updateSharePayState();}
}
sharePay.addEventListener("click",async()=>{
 const u=user(),amount=Number(shareAmount.value);
 if(!u||!shareRecipient||!Number.isSafeInteger(amount)||amount<1||amount>1000000||!shareBiometricSupported||shareBiometricChecking)return;
 prepareTransferSuccessAudio();
 try{
   if(!shareBiometricReady||shareForceRegistration)await registerSharePasskey();
   await sendDotsWithPhoneApproval();
 }catch(error){shareMessage.textContent=error.message||"Phone approval failed. No Dots were sent.";updateSharePayState();}
});

const dotsPushButton=$("coin-dots-push-toggle"),dotsPushStatus=$("coin-push-status");
const DOTS_PUSH_PREF="sho1re1_dots_push_enabled_v1";
const DOTS_PUSH_SCOPE=new URL("/",location.origin).href;
function setDotsPushUI(enabled,message){if(dotsPushButton){dotsPushButton.disabled=false;dotsPushButton.textContent=enabled?"Turn off":"Turn on";}if(dotsPushStatus)dotsPushStatus.textContent=message||(enabled?"Alerts are on for Dots sent and received.":"Get alerts when Dots are sent or received.");}
async function dotsPushRequest(path,payload){const u=user();if(!u||!u.email)throw new Error("Sign in with Google first.");const sessionToken=await token();const r=await fetch(API+path,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...bodyFor(u,sessionToken),...payload}),cache:"no-store"});const d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw new Error(d.error||"Dots alerts could not be updated.");return d;}
async function getDotsPushRegistration(createIfMissing){
 let reg=await navigator.serviceWorker.getRegistration(DOTS_PUSH_SCOPE);
 if(!reg&&createIfMissing)reg=await navigator.serviceWorker.register("/dots-push-sw.js",{scope:DOTS_PUSH_SCOPE,updateViaCache:"none"});
 if(createIfMissing){try{if(reg)await reg.update();}catch(_){}await navigator.serviceWorker.ready;reg=await navigator.serviceWorker.getRegistration(DOTS_PUSH_SCOPE)||reg;}
 if(reg&&reg.active){try{const prefs=JSON.parse(localStorage.getItem("sho1re1_notification_preferences_v1")||"{}");reg.active.postMessage({type:"sho1re1-notification-preferences",preferences:prefs});}catch(_){}}
 return reg;
}
function decodeDotsPushKey(value){const padded=value+"=".repeat((4-value.length%4)%4);const raw=atob(padded.replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(raw,c=>c.charCodeAt(0));}
async function getDotsPushPublicKey(){const r=await fetch(API+"/api/dots/push/public-key",{headers:{"Accept":"application/json"},cache:"no-store"});const d=await r.json();if(!r.ok||!d.success||!d.publicKey)throw new Error(d.error||"Dots alerts are not configured yet.");return decodeDotsPushKey(d.publicKey);}
async function refreshDotsPushUI(){
 if(!dotsPushButton)return;
 if(!("serviceWorker"in navigator)||!("PushManager"in window)||!("Notification"in window)){dotsPushButton.disabled=true;dotsPushButton.textContent="Unavailable";if(dotsPushStatus)dotsPushStatus.textContent="Push alerts are not supported by this browser.";return;}
 const u=user();if(!u||!u.email){dotsPushButton.disabled=true;dotsPushButton.textContent="Sign in";if(dotsPushStatus)dotsPushStatus.textContent="Sign in to manage Dots alerts.";return;}
 try{
   let reg=await getDotsPushRegistration(false);
   let sub=reg?await reg.pushManager.getSubscription():null;
   let savedPreference=localStorage.getItem(DOTS_PUSH_PREF)==="1";
   if(!sub&&!savedPreference&&Notification.permission==="granted"){
     try{const previous=await dotsPushRequest("/api/dots/push/status",{});savedPreference=!!previous.enabled;if(savedPreference)localStorage.setItem(DOTS_PUSH_PREF,"1");}catch(_){}
   }
   if(!sub&&savedPreference&&Notification.permission==="granted"){
     reg=reg||await getDotsPushRegistration(true);
     if(reg){sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:await getDotsPushPublicKey()});}
   }
   if(!sub){setDotsPushUI(false,savedPreference?"Your alerts need restoring. Tap Turn on to reconnect this device.":undefined);return;}
   localStorage.setItem(DOTS_PUSH_PREF,"1");
   try{await dotsPushRequest("/api/dots/push/subscribe",{subscription:sub.toJSON()});}
   catch(_){setDotsPushUI(true,"Alerts are saved on this device. Reconnect to sync them with your account.");return;}
   setDotsPushUI(true,"Alerts are on for Dots sent and received.");
 }catch(_){setDotsPushUI(false,localStorage.getItem(DOTS_PUSH_PREF)==="1"?"Your Dots alert connection needs restoring. Tap Turn on to reconnect.":"Push alert status could not be checked.");}
}
async function toggleDotsPush(){
 if(!dotsPushButton)return;
 const u=user();if(!u||!u.email){say("Sign in with Google to enable Dots alerts.");return;}
 dotsPushButton.disabled=true;dotsPushButton.textContent="Please wait…";
 try{
   if(Notification.permission==="denied")throw new Error("Notifications are blocked in your browser settings. Allow them for Sawantwadi, then try again.");
   if(Notification.permission!=="granted"){const permission=await Notification.requestPermission();if(permission!=="granted")throw new Error("Notification permission was not granted.");}
   const reg=await getDotsPushRegistration(true);
   if(!reg)throw new Error("This device could not register Dots alerts.");
   let sub=await reg.pushManager.getSubscription();
   if(sub){
     await dotsPushRequest("/api/dots/push/unsubscribe",{endpoint:sub.endpoint});
     await sub.unsubscribe();
     localStorage.removeItem(DOTS_PUSH_PREF);
     localStorage.setItem("sho1re1_push_optout_v1","1");
     setDotsPushUI(false,"Dots transaction alerts are off.");
     return;
   }
   sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:await getDotsPushPublicKey()});
   localStorage.setItem(DOTS_PUSH_PREF,"1");
   localStorage.removeItem("sho1re1_push_optout_v1");
   await dotsPushRequest("/api/dots/push/subscribe",{subscription:sub.toJSON()});
   setDotsPushUI(true,"Alerts are on for Dots sent and received.");
 }catch(e){setDotsPushUI(false,e.message||"Dots alerts could not be enabled.");}
 finally{dotsPushButton.disabled=false;}
}
function bindPurchaseLongPress(button,onLongPress){
 let holdTimer=0,suppressClick=false,suppressTimer=0;
 const clearHold=()=>{if(holdTimer){clearTimeout(holdTimer);holdTimer=0}};
 button.addEventListener("pointerdown",event=>{
  if(button.disabled||event.isPrimary===false||(event.pointerType==="mouse"&&event.button!==0))return;
  clearHold();
  holdTimer=setTimeout(()=>{
   holdTimer=0;
   if(button.disabled)return;
   suppressClick=true;
   clearTimeout(suppressTimer);
   suppressTimer=setTimeout(()=>{suppressClick=false},1800);
   onLongPress();
  },550);
 },{passive:true});
 ["pointerup","pointercancel","pointerleave"].forEach(type=>button.addEventListener(type,clearHold,{passive:true}));
 button.addEventListener("click",event=>{
  if(!suppressClick)return;
  suppressClick=false;
  clearTimeout(suppressTimer);
  event.preventDefault();
  event.stopImmediatePropagation();
 },true);
 button.addEventListener("contextmenu",event=>{event.preventDefault();if(suppressClick)event.stopImmediatePropagation()});
}
const customTopupModal=$("coin-custom-modal"),customTopupInput=$("coin-custom-amount"),customTopupDots=$("coin-custom-dots"),customTopupCreate=$("coin-custom-create"),customTopupMessage=$("coin-custom-message");
function updateCustomTopupPreview(){const raw=String(customTopupInput&&customTopupInput.value||"").trim();const dots=Number(raw);const valid=/^\d+$/.test(raw)&&Number.isSafeInteger(dots)&&dots>=1&&dots<=3125;const paise=Math.round(dots*17.5);if(customTopupDots)customTopupDots.textContent=valid?"₹"+(paise/100).toFixed(2):"—";if(customTopupCreate)customTopupCreate.disabled=!valid;}
function closeCustomTopup(){if(!customTopupModal)return;customTopupModal.hidden=true;customTopupModal.setAttribute("aria-hidden","true");}
function openCustomTopup(){if(!customTopupModal)return;customTopupModal.hidden=false;customTopupModal.setAttribute("aria-hidden","false");if(customTopupMessage)customTopupMessage.textContent="";if(customTopupInput){customTopupInput.value="";updateCustomTopupPreview();setTimeout(()=>customTopupInput.focus(),80);}}
$("coin-custom-open")?.addEventListener("click",openCustomTopup);
$("coin-custom-close")?.addEventListener("click",closeCustomTopup);
customTopupModal?.addEventListener("click",e=>{if(e.target===customTopupModal)closeCustomTopup();});
customTopupInput?.addEventListener("input",updateCustomTopupPreview);
customTopupCreate?.addEventListener("click",async()=>{const dots=Number(customTopupInput.value);if(!Number.isSafeInteger(dots)||dots<1||dots>3125){updateCustomTopupPreview();return;}customTopupCreate.disabled=true;if(customTopupMessage)customTopupMessage.textContent="Creating your FamGateway payment order…";try{await startTopup("custom",false,dots);}finally{customTopupCreate.disabled=false;}});
if(dotsPushButton)dotsPushButton.addEventListener("click",toggleDotsPush);
document.querySelectorAll("[data-pack]").forEach(b=>{
 bindPurchaseLongPress(b,()=>startTopup(b.dataset.pack,true));
 b.addEventListener("click",()=>{if(!b.disabled)startTopup(b.dataset.pack,false)});
});
document.querySelectorAll("[data-weekly-pack]").forEach(b=>{
 bindPurchaseLongPress(b,()=>startMonthlyPackage(b.dataset.weeklyPack,true));
 b.addEventListener("click",()=>{if(!b.disabled)startMonthlyPackage(b.dataset.weeklyPack,false)});
});window.addEventListener("sho1re1:authchange",()=>{renderAccount();load();loadMonthlyPackages();refreshDotsPushUI();processDotsRequest();});processDotsRequest();processDotsPayLink();window.addEventListener("sho1re1:credential",()=>{renderAccount();load();loadMonthlyPackages();refreshDotsPushUI();processDotsRequest();});window.addEventListener("pageshow",()=>{load();loadMonthlyPackages();verifyPending();verifyWeeklyPending();processDotsRequest();processDotsPayLink()});window.addEventListener("focus",()=>{verifyPending();verifyWeeklyPending()});document.addEventListener("visibilitychange",()=>{if(!document.hidden){verifyPending();verifyWeeklyPending()}});setInterval(()=>{if(!document.hidden){verifyPending();verifyWeeklyPending()}},6000);if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{load();loadMonthlyPackages();verifyPending();verifyWeeklyPending();refreshDotsPushUI()},{once:true});else{load();loadMonthlyPackages();verifyPending();verifyWeeklyPending();refreshDotsPushUI()}})();