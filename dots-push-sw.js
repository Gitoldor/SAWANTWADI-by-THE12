"use strict";
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
const PREF_DB="sho1re1-notification-settings";
function readNotificationPrefs(){
  return new Promise(resolve=>{
    try{
      const request=indexedDB.open(PREF_DB,1);
      request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains("prefs"))request.result.createObjectStore("prefs");};
      request.onsuccess=()=>{
        const db=request.result;
        if(!db.objectStoreNames.contains("prefs")){db.close();resolve({});return;}
        const tx=db.transaction("prefs","readonly"),get=tx.objectStore("prefs").get("current");
        get.onsuccess=()=>{resolve(get.result&&typeof get.result==="object"?get.result:{});db.close();};
        get.onerror=()=>{resolve({});db.close();};
      };
      request.onerror=()=>resolve({});
    }catch(_){resolve({});}
  });
}
self.addEventListener("message",event=>{
  const msg=event.data||{};
  if(msg.type!=="sho1re1-notification-preferences")return;
  event.waitUntil(new Promise(resolve=>{
    try{
      const request=indexedDB.open(PREF_DB,1);
      request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains("prefs"))request.result.createObjectStore("prefs");};
      request.onsuccess=()=>{
        const db=request.result,tx=db.transaction("prefs","readwrite");
        tx.objectStore("prefs").put(msg.preferences||{},"current");
        tx.oncomplete=()=>{db.close();if(event.ports&&event.ports[0])event.ports[0].postMessage({success:true});resolve();};
        tx.onerror=()=>{db.close();if(event.ports&&event.ports[0])event.ports[0].postMessage({success:false});resolve();};
      };
      request.onerror=()=>resolve();
    }catch(_){resolve();}
  }));
});
self.addEventListener("push",event=>{
  event.waitUntil((async()=>{
    let data={};
    try{data=event.data?event.data.json():{}}catch(_){data={body:event.data?event.data.text():""}}
    const type=String(data.data&&data.data.type||data.type||"dots-transaction").toLowerCase();
    const prefs=await readNotificationPrefs();
    const follower=["new-follower","new_follower","follow"].includes(type);
    const followedPost=["followed-post","followed_post","new-followed-post"].includes(type);
    const announcement=["announcement","app-announcement","sawantwadi-announcement"].includes(type);
    const enabled=follower?prefs.followers!==false:
      followedPost?prefs.followedPosts!==false:
      announcement?prefs.announcements!==false:
      prefs.dots!==false;
    if(!enabled)return;
    const title=String(data.title|| (announcement?"Sawantwadi update":"Dots transaction"));
    const appIcon="https://i.ibb.co/1tSKsPXB/SAWANT-WADI-20260916-010211-0000.png";
    const eventImage=(follower?data.icon:(followedPost?(data.image||data.icon):""))?String(follower?data.icon:(data.image||data.icon)):"";
    const options={
      body:String(data.body||"Your Dots wallet has been updated."),
      icon:eventImage||appIcon,
      badge:appIcon,
      ...(eventImage?{image:eventImage}:{}),
      tag:String(data.tag||"sawantwadi-dots"),
      renotify:false,
      silent:false,
      vibrate:[80,40,80],
      ...(follower||followedPost||announcement?{}:{actions:[{action:"open-wallet",title:"View wallet"}]}),
      data:{url:String(data.data&&data.data.url||(follower?"/user-profile.html":(followedPost?"/":(announcement?"/index.html":"/wallet.html"))))}
    };
    await self.registration.showNotification(title,options);
  })());
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const target=new URL(event.notification.data&&event.notification.data.url||"/wallet.html",self.location.origin);
  if(event.action && event.action!=="open-wallet")return;
  if(target.origin!==self.location.origin)target.href=new URL("/wallet.html",self.location.origin).href;
  event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
    for(const client of list){if("focus"in client){if("navigate"in client)client.navigate(target.href);return client.focus();}}
    return clients.openWindow(target.href);
  }));
});
