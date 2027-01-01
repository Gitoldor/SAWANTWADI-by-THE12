(function(){
"use strict";
if(window.Sho1re1WalletPicker)return;
const API="https://sho1re1-payments.onrender.com";
const STYLE="./wallet-picker.css?v=20270101walletdrawer1";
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
   const visual=make("div","swp-card");visual.dataset.cardTheme="classic";
   const top=make("div","swp-card-top"),identity=make("div","swp-owner");
   const avatarWrap=make("span","swp-avatar-wrap");
   if(avatar){const img=make("img","swp-avatar");img.src=avatar;img.alt="";img.referrerPolicy="no-referrer";img.addEventListener("error",()=>{img.remove();avatarWrap.textContent=(owner||"S").slice(0,1).toUpperCase()});avatarWrap.append(img)}
   else avatarWrap.textContent=(owner||"S").slice(0,1).toUpperCase();
   const copy=make("span","swp-owner-copy"),ownerLabel=make("small","","WALLET OWNER"),ownerName=make("strong","",owner);
   copy.append(ownerLabel,ownerName);identity.append(avatarWrap,copy);
   const pill=make("span","swp-pill",card.isPrimary?"MAIN CARD":String(card.label||"DOTS CARD").toUpperCase());top.append(identity,pill);
   const idBlock=make("div","swp-id-block"),idLabel=make("small","","WALLET ID"),idValue=make("strong","",String(card.walletId));
   idBlock.append(idLabel,idValue);
   const balance=make("div","swp-balance"),balanceLabel=make("small","","AVAILABLE BALANCE"),balanceLine=make("div","swp-balance-line"),balanceValue=make("strong","",money(card.balance)),unit=make("span","","Dots");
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