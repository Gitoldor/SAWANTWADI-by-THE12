/* Sho1re1 Inbox — page-level right-edge swipe navigation. */
(function(){
 'use strict';
 if(window.__sho1re1InboxEdgeLoaded)return;
 window.__sho1re1InboxEdgeLoaded=true;
 let start=null,overlay=null,frame=null;
 const style=document.createElement('style');
 style.textContent=`
  body > :not(#s1-inbox-overlay){transition:transform .68s cubic-bezier(.22,.72,.18,1)}
  body.sho1re1-inbox-open > :not(#s1-inbox-overlay){transform:translate3d(-100vw,0,0)!important;will-change:transform}
  #s1-inbox-overlay{position:fixed;inset:0 0 0 100vw;width:100vw;height:100dvh;z-index:2147483000;background:#fff;transform:translate3d(0,0,0);visibility:hidden;transition:transform .68s cubic-bezier(.22,.72,.18,1),visibility .68s;will-change:transform;overflow:hidden}
  #s1-inbox-overlay.open{transform:translate3d(-100vw,0,0);visibility:visible}
  #s1-inbox-frame{width:100%;height:100%;border:0;display:block;background:#fff}
  #s1-inbox-close{position:absolute;z-index:2;top:calc(env(safe-area-inset-top) + 8px);right:14px;width:38px;height:38px;border:0;border-radius:50%;background:#ffffffdf;color:#111;font:400 27px/1 Inter,system-ui;box-shadow:0 2px 12px #00000012}
  @media(prefers-reduced-motion:reduce){#appWrapper,#s1-inbox-overlay{transition-duration:.01ms}}
 `;
 document.head.appendChild(style);
 function build(){
  if(overlay)return;
  overlay=document.createElement('div');overlay.id='s1-inbox-overlay';
  frame=document.createElement('iframe');frame.id='s1-inbox-frame';frame.title='Sawantwadi Inbox';frame.src='./inbox.html';
  const close=document.createElement('button');close.id='s1-inbox-close';close.type='button';close.setAttribute('aria-label','Close Inbox');close.textContent='×';close.addEventListener('click',closeInbox);
  overlay.appendChild(frame);overlay.appendChild(close);document.body.appendChild(overlay);
 }
 function openInbox(){build();document.body.classList.add('sho1re1-inbox-open');requestAnimationFrame(()=>overlay.classList.add('open'))}
 function closeInbox(){if(!overlay)return;overlay.classList.remove('open');document.body.classList.remove('sho1re1-inbox-open')}
 document.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||(e.pointerType==='mouse'&&e.button!==0))return;
  const isOpen=!!(overlay&&overlay.classList.contains('open'));
  if(isOpen){if(e.clientX>96)return;start={x:e.clientX,y:e.clientY,id:e.pointerId,closing:true};return}
  if(e.clientX<window.innerWidth-96)return;
  if(e.target.closest('button,a,input,textarea,select,.leaflet-control,.leaflet-marker-icon,.leaflet-popup'))return;
  start={x:e.clientX,y:e.clientY,id:e.pointerId,closing:false};
 },{capture:true,passive:true});
 document.addEventListener('pointerup',e=>{
  if(!start||e.pointerId!==start.id)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y,closing=start.closing;start=null;
  if(Math.abs(dx)<=Math.abs(dy)*1.15)return;
  if(!closing&&dx<-48)openInbox();
  if(closing&&dx>48)closeInbox();
 },{capture:true,passive:true});
 document.addEventListener('pointercancel',()=>start=null,{capture:true,passive:true});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeInbox()});
})();