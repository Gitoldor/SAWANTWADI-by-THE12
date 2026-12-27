(function(root){
  "use strict";
  const API="https://sawantwadi-read-api.onrender.com";
  const KEY="sho1re1_analytics_visitor_v1";
  const owner=(function(){try{return root.parent&&root.parent!==root?root.parent:root;}catch(_){return root;}})();
  const cryptoApi=root.crypto||owner.crypto||null;
  function randomId(prefix){
    try{if(cryptoApi&&typeof cryptoApi.randomUUID==="function")return cryptoApi.randomUUID();}catch(_){}
    return prefix+Date.now().toString(36)+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2);
  }
  let visitorId="";
  try{
    const storage=owner.localStorage||root.localStorage;
    visitorId=storage.getItem(KEY)||"";
    if(!visitorId){visitorId=randomId("v");storage.setItem(KEY,visitorId);}
  }catch(_){visitorId=randomId("v");}
  function eventId(){return randomId("e");}
  async function send(payload){
    let lastError;
    for(let attempt=0;attempt<2;attempt++){
      try{
        const response=await root.fetch(API+"/post-analytics",{
          method:"POST",
          headers:{"Content-Type":"application/json","Accept":"application/json"},
          body:JSON.stringify(payload),
          cache:"no-store",
          keepalive:true
        });
        const data=await response.json().catch(()=>({}));
        if(!response.ok||!data.success)throw new Error(data.error||("Analytics request failed ("+response.status+")"));
        return data;
      }catch(error){
        lastError=error;
        if(attempt===0)await new Promise(resolve=>setTimeout(resolve,350));
      }
    }
    throw lastError||new Error("Analytics update failed");
  }
  async function track(postId,action){
    if(!postId)throw new Error("Post ID is missing");
    let auth={};
    try{
      const api=owner.Sho1re1Auth||root.Sho1re1Auth;
      if(api&&typeof api.getSessionToken==="function")auth.sessionToken=api.getSessionToken()||"";
      if(api&&typeof api.getCredential==="function")auth.credential=api.getCredential()||"";
      if(api&&typeof api.getGuestSessionToken==="function")auth.guestSessionToken=api.getGuestSessionToken()||"";
    }catch(_){}
    return send(Object.assign({postId:String(postId),visitorId,action,eventId:eventId()},auth));
  }
  function applyLikeState(button,data){
    if(!button||!data)return;
    const liked=!!Number(data.liked);
    const likes=Number(data.likes)||0;
    button.classList.toggle("is-liked",liked);
    button.setAttribute("aria-pressed",String(liked));
    button.setAttribute("aria-label",(liked?"Unlike":"Like")+" post · "+likes.toLocaleString());
    button.title=likes.toLocaleString()+" likes";
    button.dataset.count=String(likes);
    const card=button.closest(".sho-bento-post,.video-card,.short-card,.card");
    const stats=card&&card.querySelector(".sho-bento-post-stats,.media-analytics-counts,.card-analytics-counts");
    if(stats)stats.textContent=Number(data.views||0).toLocaleString()+" views · "+likes.toLocaleString()+" likes · "+Number(data.shares||0).toLocaleString()+" shares";
  }
  function syncLikeButton(button,postId){
    if(!button||!postId||button.dataset.likeStateLoading==="1"||button.dataset.likeStateLoaded==="1")return;
    button.dataset.likeStateLoading="1";
    track(postId,"counts").then(function(data){
      applyLikeState(button,data);
      button.dataset.likeStateLoading="0";
      button.dataset.likeStateLoaded="1";
    }).catch(function(error){
      button.dataset.likeStateLoading="0";
      const attempts=Number(button.dataset.likeStateAttempts||0)+1;
      button.dataset.likeStateAttempts=String(attempts);
      if(attempts<3&&button.isConnected)setTimeout(function(){syncLikeButton(button,postId);},700*attempts);
      else console.warn("Post like state could not be restored",{postId,error:error&&error.message});
    });
  }
  function findPostId(button){
    const card=button.closest("[data-analytics-post-id],[data-analytics-id],[data-post-id],[data-id]");
    if(!card)return "";
    return String(button.dataset.analyticsPostId||card.dataset.analyticsPostId||card.dataset.analyticsId||card.dataset.postId||card.dataset.id||"").trim();
  }
  function scanLikeButtons(node){
    if(!node||node.nodeType!==1)return;
    const buttons=[];
    if(node.matches&&node.matches(".post-like-btn,.sho-bento-post-like,.card-like-btn"))buttons.push(node);
    if(node.querySelectorAll)buttons.push.apply(buttons,node.querySelectorAll(".post-like-btn,.sho-bento-post-like,.card-like-btn"));
    buttons.forEach(function(button){
      if(button.dataset.likeStateLoaded==="1"||button.dataset.likeStateLoading==="1")return;
      const postId=findPostId(button);
      if(postId)syncLikeButton(button,postId);
    });
  }
  function startLikeStateRestoration(){
    scanLikeButtons(root.document.documentElement);
    if(typeof root.MutationObserver==="function"){
      const observer=new root.MutationObserver(function(records){
        records.forEach(function(record){record.addedNodes.forEach(scanLikeButtons);});
      });
      observer.observe(root.document.documentElement,{childList:true,subtree:true});
    }
  }
  if(root.document.readyState==="loading")root.document.addEventListener("DOMContentLoaded",startLikeStateRestoration,{once:true});
  else startLikeStateRestoration();

  const activeViewChecks=new Set();
  let viewCheckTimer=null;
  let viewCheckFrame=0;
  function checkVisibleViews(){
    if(root.document.visibilityState==="hidden")return;
    activeViewChecks.forEach(function(entry){
      if(entry.recorded||!entry.element.isConnected)return;
      const rect=entry.element.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      let bounds={left:0,top:0,right:root.innerWidth||root.document.documentElement.clientWidth,bottom:root.innerHeight||root.document.documentElement.clientHeight};
      // Respect clipping from scrollable/hidden ancestors inside the card feed.
      let node=entry.element.parentElement;
      while(node&&node!==root.document.documentElement){
        const style=root.getComputedStyle(node);
        if(/hidden|clip|auto|scroll/.test(style.overflow+style.overflowX+style.overflowY)){
          const clip=node.getBoundingClientRect();
          bounds.left=Math.max(bounds.left,clip.left);
          bounds.top=Math.max(bounds.top,clip.top);
          bounds.right=Math.min(bounds.right,clip.right);
          bounds.bottom=Math.min(bounds.bottom,clip.bottom);
        }
        node=node.parentElement;
      }
      let card={left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom};
      // Convert the card rectangle into the parent page's coordinates too.
      // This prevents counting a card that is inside an iframe but clipped
      // outside the actual visible Explore area.
      try{
        const frameElement=root.frameElement;
        if(frameElement&&owner!==root){
          const fr=frameElement.getBoundingClientRect();
          const ph=owner.innerHeight||owner.document.documentElement.clientHeight;
          const pw=owner.innerWidth||owner.document.documentElement.clientWidth;
          card={left:fr.left+rect.left,top:fr.top+rect.top,right:fr.left+rect.right,bottom:fr.top+rect.bottom};
          bounds={left:Math.max(0,fr.left),top:Math.max(0,fr.top),right:Math.min(pw,fr.right),bottom:Math.min(ph,fr.bottom)};
          let parentNode=frameElement.parentElement;
          while(parentNode&&parentNode!==owner.document.documentElement){
            const ps=owner.getComputedStyle(parentNode);
            if(/hidden|clip|auto|scroll/.test(ps.overflow+ps.overflowX+ps.overflowY)){
              const pr=parentNode.getBoundingClientRect();
              bounds.left=Math.max(bounds.left,pr.left);
              bounds.top=Math.max(bounds.top,pr.top);
              bounds.right=Math.min(bounds.right,pr.right);
              bounds.bottom=Math.min(bounds.bottom,pr.bottom);
            }
            parentNode=parentNode.parentElement;
          }
        }
      }catch(_){}
      const visibleWidth=Math.max(0,Math.min(card.right,bounds.right)-Math.max(card.left,bounds.left));
      const visibleHeight=Math.max(0,Math.min(card.bottom,bounds.bottom)-Math.max(card.top,bounds.top));
      if(visibleWidth>=Math.min(40,rect.width*.2)&&visibleHeight>=Math.min(80,rect.height*.2)){
        entry.recorded=true;
        activeViewChecks.delete(entry);
        track(entry.postId,"view").then(data=>{
          if(data&&entry.onCounts)entry.onCounts(data);
        }).catch(error=>{
          entry.attempts+=1;
          console.warn("Post view analytics failed",{postId:entry.postId,attempt:entry.attempts,error:error&&error.message});
          // A temporary API/cold-start failure must not permanently consume
          // this card's one view opportunity.
          if(entry.attempts<3&&entry.element.isConnected){
            entry.recorded=false;
            activeViewChecks.add(entry);
            if(!viewCheckTimer)viewCheckTimer=root.setInterval(checkVisibleViews,700);
          }
        });
      }
    });
    if(!activeViewChecks.size&&viewCheckTimer){
      root.clearInterval(viewCheckTimer);
      viewCheckTimer=null;
    }
  }
  function scheduleViewCheck(){
    if(viewCheckFrame)return;
    viewCheckFrame=root.requestAnimationFrame(function(){
      viewCheckFrame=0;
      checkVisibleViews();
    });
  }
  function observe(element,postId,onCounts){
    if(!element||!postId)return null;
    const entry={element,postId:String(postId),onCounts,recorded:false,attempts:0};
    activeViewChecks.add(entry);
    if(!viewCheckTimer)viewCheckTimer=root.setInterval(checkVisibleViews,700);
    root.addEventListener("scroll",scheduleViewCheck,{passive:true,capture:true});
    root.addEventListener("resize",scheduleViewCheck,{passive:true});
    root.addEventListener("pageshow",scheduleViewCheck);
    root.document.addEventListener("visibilitychange",scheduleViewCheck);
    try{if(owner!==root)owner.addEventListener("scroll",scheduleViewCheck,{passive:true,capture:true});}catch(_){}
    scheduleViewCheck();
    return {
      disconnect:function(){
        activeViewChecks.delete(entry);
        if(!activeViewChecks.size&&viewCheckTimer){
          root.clearInterval(viewCheckTimer);
          viewCheckTimer=null;
        }
        root.removeEventListener("scroll",scheduleViewCheck,true);
        root.removeEventListener("resize",scheduleViewCheck);
        root.removeEventListener("pageshow",scheduleViewCheck);
        root.document.removeEventListener("visibilitychange",scheduleViewCheck);
        try{if(owner!==root)owner.removeEventListener("scroll",scheduleViewCheck,true);}catch(_){}
      }
    };
  }
  root.Sho1re1PostAnalytics={track,observe,visitorId,syncLikeButton,applyLikeState};
})(window);
