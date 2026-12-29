"use strict";
self.addEventListener("push",event=>{
  let data={};
  try{data=event.data?event.data.json():{}}catch(_){data={body:event.data?event.data.text():""}}
  const title=String(data.title||"Dots transaction");
  const follower=!!(data.data&&data.data.type==="new-follower");
  const followedPost=!!(data.data&&data.data.type==="followed-post");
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
    ...(follower||followedPost?{}:{actions:[{action:"open-wallet",title:"View wallet"}]}),
    data:{url:String(data.data&&data.data.url||(follower?"/user-profile.html":(followedPost?"/":"/wallet.html")))}
  };
  event.waitUntil(self.registration.showNotification(title,options));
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
