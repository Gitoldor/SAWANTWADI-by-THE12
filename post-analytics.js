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
          cache:"no-store"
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
    const payload=Object.assign({postId:String(postId),visitorId,action,eventId:eventId()},auth);
    return send(payload);
  }
  function observe(element,postId,onCounts){
    if(!element||!postId||!("IntersectionObserver" in root))return null;
    let inside=false;
    const observer=new root.IntersectionObserver(entries=>entries.forEach(entry=>{
      if(entry.target!==element)return;
      if(entry.isIntersecting&&!inside){
        inside=true;
        track(postId,"view").then(data=>{if(data&&onCounts)onCounts(data);}).catch(error=>{
          console.warn("Post view analytics failed",{postId,error:error&&error.message});
        });
      }else if(!entry.isIntersecting)inside=false;
    }),{threshold:0.15});
    observer.observe(element);
    return observer;
  }
  root.Sho1re1PostAnalytics={track,observe,visitorId};
})(window);
