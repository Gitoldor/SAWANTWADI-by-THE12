(function(){
"use strict";
if(window.Sho1re1WalletPicker)return;
const API="https://sho1re1-payments.onrender.com";
const STYLE="./wallet-picker.css?v=20270101walletdrawer3";
if(!document.querySelector('link[data-wallet-picker-style]')){
 const link=document.createElement("link");link.rel="stylesheet";link.href=STYLE;link.dataset.walletPickerStyle="1";document.head.appendChild(link);
}
const $=id=>document.getElementById(id);
function getUser(){try{return window.Sho1re1Auth?.getUser?.()||JSON.parse(localStorage.getItem("sho1re1_google_profile_v1")||"null")}catch(_){return null}}
function profileFor(u){try{return window.Sho1re1Profiles?.read?.(u.email)||null}catch(_){return null}}
async function authBody(){
 const u=getUser(),a=window.Sho1re1Auth;
 if(!u||!u.email)throw new Error("Sign in with Google to choose a wallet card.");
 if(!a)throw new Error("Your Google sign-in is still loading.");
 const sessionToken=typeof a.ensureSessionToken==="function"?await a.ensureSessionToken():(a.getSessionToken?.()||"");
 if(!sessionToken)throw new Error("Your Google session needs refreshing. Sign in again.");
 let credential="";try{credential=a.getCredential?.()||""}catch(_){}
 return {user:u,body:{email:u.email,sub:u.sub||"",name:u.displayName||u.googleName||u.name||"",sessionToken,credential:credential||undefined}};
}
function make(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el}
function money(n){return (Number(n)||0).toLocaleString("en-IN")}
function closeSheet(sheet,finish,value){
 if(!sheet||sheet.dataset.closing==="1")return;sheet.dataset.closing="1";sheet.classList.remove("is-open");
 setTimeout(()=>{sheet.remove();document.body.style.overflow=sheet.dataset.oldOverflow||"";document.removeEventListener("keydown",sheet._keyHandler);finish(value)},220);
}
async function choose(options){
 options=options||{};
 const amount=Number(options.amount||0),reason=String(options.reason||"Payment").slice(0,90);
 if(!Number.isSafeInteger(amount)||amount<0)throw new Error("Invalid Dots amount.");
 if(document.querySelector(".swp-overlay"))throw new Error("Wallet selector is already open.");
 const {user,body}=await authBody();
 const response=await fetch(API+"/api/wallet/cards",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(body),cache:"no-store"});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||!data.success||!Array.isArray(data.cards)||!data.cards.length)throw new Error(data.error||"Your wallet cards could not be loaded.");
 const cards=data.cards.filter(c=>c&&c.walletId);
 if(!cards.length)throw new Error("No wallet cards are linked to this Google account.");
 // Themes are stored by the wallet-themes endpoint, not reliably in /wallet/cards.
 // Load the saved theme for each wallet ID so every card gets its own applied artwork.
 const builtinThemes={
  midnight:{name:"Midnight",image:"https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1000&q=85"},
  ocean:{name:"Ocean",image:"https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1000&q=85"},
  sunset:{name:"Sunset",image:"https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1000&q=85"},
  forest:{name:"Forest",image:"https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1000&q=85"},
  mountain:{name:"Mountain",image:"https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1000&q=85"},
  marble:{name:"Marble",image:"https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1000&q=85"},
  city:{name:"City Lights",image:"https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1000&q=85"},
  nebula:{name:"Nebula",image:"https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1000&q=85"},
  gold:{name:"Gold",image:"https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1000&q=85"},
  aurora:{name:"Aurora",image:"https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1000&q=85"}
 };
 await Promise.all(cards.map(async card=>{
  try{
   const themeResponse=await fetch(API+"/api/wallet/themes",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({...body,walletId:String(card.walletId),action:"state"}),cache:"no-store"});
   const themeData=await themeResponse.json().catch(()=>({}));
   if(!themeResponse.ok||!themeData.success)return;
   const themeId=String(themeData.appliedTheme||"classic").toLowerCase();
   const community=Array.isArray(themeData.communityThemes)?themeData.communityThemes:[];
   const theme=community.find(item=>String(item.id||"").toLowerCase()===themeId)||builtinThemes[themeId]||null;
   card.themeId=themeId;
   card.themeImage=String(theme?.image||"");
   card.theme=theme||null;
  }catch(_){}
 }));
 const profile=profileFor(user),owner=String(profile?.name||user.displayName||user.googleName||user.name||user.email.split("@")[0]);
 const avatar=String(profile?.pfp||user.picture||"");
 return await new Promise(resolve=>{
  const overlay=make("div","swp-overlay"),panel=make("section","swp-panel");
  overlay.setAttribute("role","presentation");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label","Choose a wallet card");
  overlay.dataset.oldOverflow=document.body.style.overflow;document.body.style.overflow="hidden";
  const handle=make("div","swp-handle");
  const header=make("header","swp-header"),heading=make("div","swp-heading"),eyebrow=make("small","", "PAY WITH DOTS"),title=make("h2","","Wallet"),close=make("button","swp-close","×");
  close.type="button";close.setAttribute("aria-label","Close wallet selector");heading.append(eyebrow,title);header.append(heading,close);
  const summary=make("div","swp-summary"),label=make("span","",""+reason),cost=make("strong","",amount?amount.toLocaleString("en-IN")+" Dots":"Choose a card");summary.append(label,cost);
  const track=make("div","swp-carousel");track.setAttribute("aria-label","Your wallet cards");
  let selected=cards.find(c=>String(c.walletId)===String(options.walletId))||cards[0];
  const optionsById=new Map();
  cards.forEach((card,index)=>{
   const choice=make("button","swp-option");choice.type="button";choice.dataset.walletId=String(card.walletId);
   choice.setAttribute("aria-pressed",String(String(card.walletId)===String(selected.walletId)));
   const visual=make("div","swp-card coin-balance-card");
   const themeImages={
    midnight:"https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1000&q=85",
    ocean:"https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1000&q=85",
    sunset:"https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1000&q=85",
    forest:"https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1000&q=85",
    mountain:"https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1000&q=85",
    marble:"https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1000&q=85",
    city:"https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1000&q=85",
    nebula:"https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1000&q=85",
    gold:"https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1000&q=85",
    aurora:"https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1000&q=85"
   };
   const themeObject=card.theme&&typeof card.theme==="object"?card.theme:null;
   const themeId=String(card.themeId||card.appliedTheme||themeObject?.id||card.theme||"classic").toLowerCase();
   const themeImage=String(card.themeImage||card.appliedThemeImage||themeObject?.image||card.themeData?.image||themeImages[themeId]||"");
   visual.dataset.cardTheme=themeId;
   if(themeImage){
    visual.style.setProperty("background-image",'url("'+themeImage.replace(/["\\\\]/g,"%22")+'")',"important");
    visual.style.setProperty("background-size","cover","important");
    visual.style.setProperty("background-position","center","important");
   }
   const top=make("div","coin-wallet-card-top swp-card-top"),identity=make("div","coin-wallet-owner swp-owner");
   const avatarWrap=make("span","coin-wallet-avatar-wrap swp-avatar-wrap");
   if(avatar){const img=make("img","coin-wallet-avatar swp-avatar");img.src=avatar;img.alt="";img.referrerPolicy="no-referrer";img.addEventListener("error",()=>{img.remove();avatarWrap.textContent=(owner||"S").slice(0,1).toUpperCase()});avatarWrap.append(img)}
   else avatarWrap.textContent=(owner||"S").slice(0,1).toUpperCase();
   const copy=make("span","coin-wallet-owner-copy swp-owner-copy"),ownerLabel=make("small","","WALLET OWNER"),ownerName=make("strong","",owner);
   copy.append(ownerLabel,ownerName);identity.append(avatarWrap,copy);top.append(identity);
   const idBlock=make("div","coin-wallet-id-block swp-id-block");
   const simChip=make("span","coin-wallet-id-chip","");simChip.setAttribute("role","img");simChip.setAttribute("aria-label","SIM-style wallet ID chip");
   simChip.innerHTML='<svg viewBox="0 0 48 36" aria-hidden="true"><rect x="1.5" y="1.5" width="45" height="33" rx="6"/><path d="M16 2v32M32 2v32M2 12h44M2 24h44"/><rect x="17" y="13" width="14" height="10" rx="2"/></svg>';
   const idControls=make("div","swp-id-controls");
   const idValue=make("strong","swp-wallet-id-value",String(card.walletId));idValue.hidden=true;
   const revealId=make("button","swp-id-reveal","");
   revealId.type="button";revealId.setAttribute("aria-label","Show wallet ID");revealId.title="Show wallet ID";
   revealId.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.6"/></svg>';
   revealId.addEventListener("click",e=>{e.stopPropagation();const shown=!idValue.hidden;idValue.hidden=shown;revealId.setAttribute("aria-label",shown?"Show wallet ID":"Hide wallet ID");revealId.title=shown?"Show wallet ID":"Hide wallet ID";revealId.classList.toggle("is-visible",!shown)});
   idControls.append(idValue,revealId);idBlock.append(simChip,idControls);
   const balance=make("div","coin-wallet-balance swp-balance"),balanceLabel=make("span","coin-wallet-balance-label","AVAILABLE BALANCE"),balanceLine=make("div","coin-wallet-balance-line swp-balance-line"),balanceValue=make("strong","",money(card.balance)),unit=make("span","coin-wallet-balance-unit","Dots");
   balanceLine.append(balanceValue,unit);balance.append(balanceLabel,balanceLine);
   visual.append(top,idBlock,balance);
   const footer=make("div","swp-option-footer"),cardName=make("span","",card.isPrimary?"Primary wallet":String(card.label||"Dots card")),cardBalance=make("strong","",money(card.balance)+" Dots");
   footer.append(cardName,cardBalance);choice.append(visual,footer);
   choice.addEventListener("click",()=>{selected=card;refreshSelection();});
   optionsById.set(String(card.walletId),choice);track.append(choice);
  });
  const foot=make("footer","swp-footer"),notice=make("p","swp-notice","Choose the card you want to use for this purchase."),continueBtn=make("button","swp-continue","Use this card");
  continueBtn.type="button";foot.append(notice,continueBtn);
  panel.append(handle,header,summary,track,foot);overlay.append(panel);document.body.append(overlay);
  const finish=value=>resolve(value);
  const refreshSelection=()=>{
   for(const [id,el] of optionsById){const active=id===String(selected.walletId);el.classList.toggle("is-selected",active);el.setAttribute("aria-pressed",String(active))}
   const balance=Number(selected.balance)||0,short=balance<amount;
   notice.textContent=short?"This card needs "+money(amount-balance)+" more Dots. Choose another card.":"Selected · "+(selected.isPrimary?"Main card":String(selected.label||"Dots card"))+" · "+money(balance)+" Dots available.";
   notice.classList.toggle("is-short",short);continueBtn.disabled=short;continueBtn.textContent=amount?"Use this card · "+amount.toLocaleString("en-IN")+" Dots":"Use this card";
  };
  refreshSelection();
  const keyHandler=e=>{if(e.key==="Escape"){e.preventDefault();closeSheet(overlay,finish,null)}};
  overlay._keyHandler=keyHandler;document.addEventListener("keydown",keyHandler);
  overlay.addEventListener("click",e=>{if(e.target===overlay)closeSheet(overlay,finish,null)});
  close.addEventListener("click",()=>closeSheet(overlay,finish,null));
  continueBtn.addEventListener("click",()=>{if(continueBtn.disabled)return;try{localStorage.setItem("sho1re1_wallet_active_card_v1:"+String(user.email).toLowerCase(),String(selected.walletId))}catch(_){}closeSheet(overlay,finish,{walletId:String(selected.walletId),balance:Number(selected.balance)||0,card:selected})});
  requestAnimationFrame(()=>{overlay.classList.add("is-open");const selectedNode=optionsById.get(String(selected.walletId));if(selectedNode)selectedNode.scrollIntoView({block:"nearest"});close.focus()});
 });
}
window.Sho1re1WalletPicker={choose};
})();