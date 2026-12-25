(function(root){
  "use strict";
  const API="https://sawantwadi-read-api.onrender.com";
  const KEY="sho1re1_analytics_visitor_v1";
  let visitorId="";
  try{
    visitorId=localStorage.getItem(KEY)||"";
    if(!visitorId){visitorId=crypto.randomUUID?crypto.randomUUID():("v"+Date.now().toString(36)+Math.random().toString(36).slice(2));localStorage.setItem(KEY,visitorId);}
  }catch(_){visitorId="v"+Date.now().toString(36);}
  function eventId(){return crypto.randomUUID?crypto.randomUUID():("e"+Date.now().toString(36)+Math.random().toString(36).slice(2));}
  async function track(postId,action){
    if(!postId)return null;
    let auth={};
    try{
      const api=root.Sho1re1Auth;
      if(api&&typeof api.getSessionToken==="function")auth.sessionToken=api.getSessionToken()||"";
      if(api&&typeof api.getCredential==="function")auth.credential=api.getCredential()||"";
      if(api&&typeof api.getGuestSessionToken==="function")auth.guestSessionToken=api.getGuestSessionToken()||"";
    }catch(_){}
    const response=await fetch(API+"/post-analytics",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(Object.assign({postId:String(postId),visitorId,action,eventId:eventId()},auth)),cache:"no-store"});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data.success)throw new Error(data.error||"Analytics update failed");
    return data;
  }
  function observe(element,postId,onCounts){
    if(!element||!postId||!("IntersectionObserver" in root))return null;
    let inside=false;
    const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
      if(entry.target!==element)return;
      if(entry.isIntersecting&&!inside){inside=true;track(postId,"view").then(data=>{if(data&&onCounts)onCounts(data);}).catch(()=>{});}
      else if(!entry.isIntersecting)inside=false;
    }),{threshold:0.5});
    observer.observe(element);
    return observer;
  }
  root.Sho1re1PostAnalytics={track,observe,visitorId};
})(window);
