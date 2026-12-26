(function(){
  "use strict";let overlay=null;
  function safeUrl(value){try{const url=new URL(String(value||""));return url.protocol==="https:"?url.href:"";}catch(_){return "";}}
  function close(){if(!overlay)return;overlay.classList.remove("is-open");document.body.style.overflow="";setTimeout(()=>{if(overlay&&!overlay.classList.contains("is-open"))overlay.hidden=true;},180);}
  function ensure(){if(overlay)return overlay;const style=document.createElement("style");style.textContent=`.sho1re1-product-popup{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:20px;background:#0008;backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);opacity:0;transition:opacity .18s ease}.sho1re1-product-popup[hidden]{display:none}.sho1re1-product-popup.is-open{opacity:1}.sho1re1-product-sheet{position:relative;width:min(100%,340px);padding:14px;border-radius:20px;background:#fff;color:#171717;box-shadow:0 18px 60px #0003;transform:translateY(8px) scale(.98);transition:transform .18s ease}.sho1re1-product-popup.is-open .sho1re1-product-sheet{transform:none}.sho1re1-product-close{position:absolute;top:9px;right:9px;width:32px;height:32px;border:0;border-radius:50%;background:#ffffffed;color:#222;font-size:20px;z-index:1}.sho1re1-product-photo{display:block;width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:13px;background:#f2f2f2}.sho1re1-product-title{margin:13px 2px 11px;font:650 15px/1.35 Inter,system-ui,sans-serif}.sho1re1-product-open{display:flex;align-items:center;justify-content:center;height:44px;border-radius:12px;background:#171717;color:#fff;text-decoration:none;font:650 12px Inter,system-ui,sans-serif}.sho1re1-product-button,.sho1re1-product-marker-button{display:grid;place-items:center;width:34px;height:34px;padding:0;border:0;border-radius:50%;background:#fff;color:#171717;box-shadow:0 2px 10px #0002;cursor:pointer}.sho1re1-product-button{position:absolute;top:10px;right:10px;z-index:8}.sho1re1-product-button svg,.sho1re1-product-marker-button svg{width:18px;height:18px}.custom-marker{position:relative}.sho1re1-product-marker-button{position:absolute;top:5px;right:5px;z-index:20;width:29px;height:29px;border:1px solid #eee}

/* Card controls: shrink only the painted circle and icon, never the button box. */
#carousel .card-save-btn,
#carousel .universal-share-btn,
#carousel .card-like-btn,
#carousel .sho1re1-product-button,
.sho-bento-post-media .sho1re1-product-button,
.video-card > .sho1re1-product-button,
.sho-bento-post-actions .sho-bento-post-action{
  isolation:isolate;
  outline:none!important;
  -webkit-tap-highlight-color:transparent;
  background:transparent!important;
  backdrop-filter:none!important;
  -webkit-backdrop-filter:none!important;
  box-shadow:none!important;
  transform:none!important;
}
#carousel .card-like-btn{position:relative;}
.sho-bento-post-actions .sho-bento-post-action{position:relative;}
#carousel .card-save-btn::before,
#carousel .universal-share-btn::before,
#carousel .card-like-btn::before,
#carousel .sho1re1-product-button::before,
.sho-bento-post-media .sho1re1-product-button::before,
.video-card > .sho1re1-product-button::before,
.sho-bento-post-actions .sho-bento-post-action::before{
  content:"";
  position:absolute;
  left:50%;
  top:50%;
  width:80%;
  height:80%;
  z-index:0;
  pointer-events:none;
  border-radius:50%;
  transform:translate(-50%,-50%);
  transition:transform .18s ease,background-color .18s ease;
  box-shadow:0 2px 8px #0002;
}
#carousel .card-save-btn::before,
#carousel .universal-share-btn::before,
#carousel .card-like-btn::before,
.sho-bento-post-actions .sho-bento-post-action::before{background:rgba(0,0,0,.68);}
#carousel .card-save-btn.is-saved::before,
.sho-bento-post-actions .sho-bento-post-save.is-saved::before{background:rgba(255,255,255,.96);}
#carousel .card-like-btn.is-liked::before{background:#fff;}
.sho-bento-post-actions .sho-bento-post-like.is-liked::before{background:#f3e8ed;}
#carousel .sho1re1-product-button::before,
.sho-bento-post-media .sho1re1-product-button::before,
.video-card > .sho1re1-product-button::before{background:#fff;}
#carousel .universal-share-btn svg{width:16px;height:16px;}
#carousel .card-save-btn svg,
#carousel .universal-share-btn svg,
#carousel .card-like-btn svg,
#carousel .sho1re1-product-button svg,
.sho-bento-post-media .sho1re1-product-button svg,
.video-card > .sho1re1-product-button svg,
.sho-bento-post-actions .sho-bento-post-action svg{
  position:relative;
  z-index:1;
  transform:scale(.76);
}
#carousel .card-save-btn:hover::before,
#carousel .universal-share-btn:hover::before,
#carousel .card-like-btn:hover::before,
#carousel .sho1re1-product-button:hover::before,
.sho-bento-post-media .sho1re1-product-button:hover::before,
.video-card > .sho1re1-product-button:hover::before,
.sho-bento-post-actions .sho-bento-post-action:hover::before{
  transform:translate(-50%,-50%) scale(1.08);
}
#carousel .card-save-btn:active::before,
#carousel .universal-share-btn:active::before,
#carousel .card-like-btn:active::before,
#carousel .sho1re1-product-button:active::before,
.sho-bento-post-media .sho1re1-product-button:active::before,
.video-card > .sho1re1-product-button:active::before,
.sho-bento-post-actions .sho-bento-post-action:active::before{
  transform:translate(-50%,-50%) scale(.92);
}
#carousel .card-save-btn:focus,
#carousel .card-save-btn:focus-visible,
#carousel .universal-share-btn:focus,
#carousel .universal-share-btn:focus-visible,
#carousel .card-like-btn:focus,
#carousel .card-like-btn:focus-visible,
#carousel .sho1re1-product-button:focus,
#carousel .sho1re1-product-button:focus-visible,
.sho-bento-post-actions .sho-bento-post-action:focus,
.sho-bento-post-actions .sho-bento-post-action:focus-visible,
.sho-bento-post-media .sho1re1-product-button:focus,
.sho-bento-post-media .sho1re1-product-button:focus-visible,
.video-card > .sho1re1-product-button:focus,
.video-card > .sho1re1-product-button:focus-visible{
  outline:none!important;
  box-shadow:none!important;
}
`;document.head.appendChild(style);overlay=document.createElement("div");overlay.className="sho1re1-product-popup";overlay.hidden=true;overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","Attached product");const sheet=document.createElement("section");sheet.className="sho1re1-product-sheet";const closeButton=document.createElement("button");closeButton.type="button";closeButton.className="sho1re1-product-close";closeButton.setAttribute("aria-label","Close");closeButton.textContent="×";const image=document.createElement("img");image.className="sho1re1-product-photo";image.alt="";const title=document.createElement("h2");title.className="sho1re1-product-title";const link=document.createElement("a");link.className="sho1re1-product-open";link.target="_blank";link.rel="noopener noreferrer";link.textContent="View product";sheet.append(closeButton,image,title,link);overlay.appendChild(sheet);document.body.appendChild(overlay);closeButton.addEventListener("click",close);overlay.addEventListener("click",event=>{if(event.target===overlay)close();});document.addEventListener("keydown",event=>{if(event.key==="Escape"&&overlay&&!overlay.hidden)close();});return overlay;}
  ensure();
  window.Sho1re1OpenProductPopup=function(product){const title=String(product&&product.title||"").trim(),imageUrl=safeUrl(product&&product.image),pageUrl=safeUrl(product&&product.link);if(!title||!imageUrl||!pageUrl)return;const root=ensure(),sheet=root.querySelector(".sho1re1-product-sheet"),image=sheet.querySelector("img"),heading=sheet.querySelector("h2"),link=sheet.querySelector("a");image.src=imageUrl;heading.textContent=title;link.href=pageUrl;root.hidden=false;document.body.style.overflow="hidden";requestAnimationFrame(()=>root.classList.add("is-open"));};
})();