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
  function observe(element,postId,onCounts){
    if(!element||!postId)return null;
    let recorded=false;
    let observer=null;
    let frame=0;
    function recordIfVisible(){
      if(recorded||!element.isConnected||root.document.visibilityState==="hidden")return;
      const rect=element.getBoundingClientRect();
      const vh=root.innerHeight||root.document.documentElement.clientHeight||0;
      const vw=root.innerWidth||root.document.documentElement.clientWidth||0;
      const visibleHeight=Math.max(0,Math.min(rect.bottom,vh)-Math.max(rect.top,0));
      const visibleWidth=Math.max(0,Math.min(rect.right,vw)-Math.max(rect.left,0));
      // If embedded, also ensure the iframe itself is actually on screen
      // in the top-level page, not merely inside its own viewport.
      let frameVisible=true;
      try{
        const frameElement=root.frameElement;
        if(frameElement&&owner!==root){
          const fr=frameElement.getBoundingClientRect();
          const ph=owner.innerHeight||owner.document.documentElement.clientHeight||0;
          const pw=owner.innerWidth||owner.document.documentElement.clientWidth||0;
          frameVisible=fr.bottom>0&&fr.top<ph&&fr.right>0&&fr.left<pw;
        }
      }catch(_){}
      if(frameVisible&&visibleWidth>0&&visibleHeight>=Math.min(80,rect.height*.2)){
        recorded=true;
        track(postId,"view").then(data=>{if(data&&onCounts)onCounts(data);}).catch(error=>{
          console.warn("Post view analytics failed",{postId,error:error&&error.message});
        });
      }
    }
    function scheduleCheck(){
      if(frame)return;
      frame=root.requestAnimationFrame(function(){frame=0;recordIfVisible();});
    }
    if("IntersectionObserver" in root){
      observer=new root.IntersectionObserver(entries=>{
        entries.forEach(entry=>{
          if(entry.target===element&&entry.isIntersecting)recordIfVisible();
        });
      },{threshold:0,rootMargin:"0px"});
      observer.observe(element);
    }
    root.addEventListener("scroll",scheduleCheck,{passive:true});
    root.addEventListener("resize",scheduleCheck,{passive:true});
    root.addEventListener("pageshow",scheduleCheck);
    try{
      if(owner!==root)owner.addEventListener("scroll",scheduleCheck,{passive:true,capture:true});
    }catch(_){}
    scheduleCheck();
    return {
      disconnect:function(){
        if(observer)observer.disconnect();
        root.removeEventListener("scroll",scheduleCheck);
        root.removeEventListener("resize",scheduleCheck);
        root.removeEventListener("pageshow",scheduleCheck);
        try{if(owner!==root)owner.removeEventListener("scroll",scheduleCheck,true);}catch(_){}
        if(frame)root.cancelAnimationFrame(frame);
      }
    };
  }
  root.Sho1re1PostAnalytics={track,observe,visitorId};
})(window);
