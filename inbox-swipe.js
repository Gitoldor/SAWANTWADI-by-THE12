/* Sho1re1 Inbox — finger-controlled page-level swipe navigation. */
(function(){
 'use strict';
 if(window.__sho1re1InboxEdgeLoaded)return;
 window.__sho1re1InboxEdgeLoaded=true;
 let start=null,overlay=null,frame=null,progress=0;
 const style=document.createElement('style');
 style.textContent=`
  body > :not(#s1-inbox-overlay):not(.left-drawer){transition:transform .58s cubic-bezier(.22,.72,.18,1)}
  body > :not(#s1-inbox-overlay):not(.left-drawer){transform:translate3d(var(--s1-page-x,0px),0,0)}
  body.s1-inbox-dragging > :not(#s1-inbox-overlay):not(.left-drawer){transition:none!important}
  #s1-inbox-overlay{position:fixed;inset:0 auto 0 0;width:100vw;height:100dvh;z-index:2147483000;background:#fff;transform:translate3d(var(--s1-inbox-x,100vw),0,0);visibility:hidden;transition:transform .58s cubic-bezier(.22,.72,.18,1),visibility .58s;will-change:transform;overflow:hidden}
  #s1-inbox-overlay.open{visibility:visible}
  body.s1-inbox-dragging #s1-inbox-overlay{transition:none!important;visibility:visible}
  #s1-inbox-frame{width:100%;height:100%;border:0;display:block;background:#fff}\n  @media(prefers-reduced-motion:reduce){body > :not(#s1-inbox-overlay):not(.left-drawer),#s1-inbox-overlay{transition-duration:.01ms}}
 `;
 document.head.appendChild(style);
 function build(){
  if(overlay)return;
  overlay=document.createElement('div');overlay.id='s1-inbox-overlay';
  frame=document.createElement('iframe');frame.id='s1-inbox-frame';frame.title='Sawantwadi Inbox';frame.src='./inbox.html';
  overlay.appendChild(frame);document.body.appendChild(overlay);
  frame.addEventListener('load',()=>{
   try{
    const doc=frame.contentDocument;
    const edge=doc.createElement('div');
    edge.id='s1-inbox-return-edge';
    edge.setAttribute('aria-hidden','true');
    edge.style.cssText='position:fixed;left:0;top:0;bottom:0;width:38px;z-index:2147483647;background:transparent;touch-action:pan-y;pointer-events:auto;';
    doc.body.appendChild(edge);
    let drag=null;
    edge.addEventListener('pointerdown',e=>{
     if(!e.isPrimary||e.button!==0)return;
     drag={id:e.pointerId,x:e.clientX,y:e.clientY,axis:null};
     try{edge.setPointerCapture(e.pointerId)}catch(_){}
    });
    edge.addEventListener('pointermove',e=>{
     if(!drag||e.pointerId!==drag.id)return;
     const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
     if(!drag.axis&&Math.max(Math.abs(dx),Math.abs(dy))>7)drag.axis=Math.abs(dx)>Math.abs(dy)*1.1?'x':'y';
     if(drag.axis==='x'&&e.cancelable)e.preventDefault();
    });
    edge.addEventListener('pointerup',e=>{
     if(!drag||e.pointerId!==drag.id)return;
     const d=drag;drag=null;
     if(d.axis==='x'&&e.clientX-d.x>65)window.parent.postMessage({type:'sho1re1-inbox-swipe-close'},'*');
    });
    const cancel=()=>{drag=null};
    edge.addEventListener('pointercancel',cancel);
    edge.addEventListener('lostpointercapture',cancel);
   }catch(_){/* Same-origin iframe normally permits gesture binding. */}
  });
 }
 function paint(p){
  progress=Math.max(0,Math.min(1,p));
  const w=window.innerWidth;
  document.body.style.setProperty('--s1-page-x',(-w*progress)+'px');
  document.body.style.setProperty('--s1-inbox-x',(w*(1-progress))+'px');
  if(progress>0.001)build();
  if(overlay)overlay.classList.toggle('open',progress>0.001);
 }
 function settle(open){
  document.body.classList.remove('s1-inbox-dragging');
  if(open){build();document.body.classList.add('sho1re1-inbox-open');paint(1)}
  else{
   document.body.classList.remove('sho1re1-inbox-open');
   paint(0);
  }
 }
 function openInbox(){settle(true)}
 function closeInbox(){if(overlay||progress>0)settle(false)}
 document.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||(e.pointerType==='mouse'&&e.button!==0))return;
  const isOpen=progress>0.5;
  if(isOpen){if(e.clientX>96)return}
  else{
   if(e.clientX<window.innerWidth-96)return;
   /* The Explore bar sits above the map; allow the edge gesture to start on it too. */
   const allowedControl=e.target.closest('#inbox-explore-bar,#filterContainer,.filter-container,.search-chip-wrapper,.search-chip-input,.search-toggle-btn,.s1trigger,.sho1re1-ai-button,[data-multiplayer-button],[data-ai-button]');
   if(!allowedControl&&e.target.closest('button,a,input,textarea,select,.leaflet-control,.leaflet-marker-icon,.leaflet-popup'))return;
  }
  /* Keep the map's own left-edge drawer gesture from claiming Inbox's return swipe. */
  e.stopPropagation();
  start={x:e.clientX,y:e.clientY,lastX:e.clientX,lastT:performance.now(),velocity:0,id:e.pointerId,wasOpen:isOpen,axis:null};
 },{capture:true,passive:true});
 document.addEventListener('pointermove',e=>{
  if(!start||e.pointerId!==start.id)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  if(!start.axis){
   if(Math.abs(dx)<7&&Math.abs(dy)<7)return;
   start.axis=Math.abs(dx)>Math.abs(dy)*1.15?'x':'y';
   if(start.axis==='x')document.body.classList.add('s1-inbox-dragging');
  }
  if(start.axis!=='x')return;
  const now=performance.now(),dt=Math.max(1,now-start.lastT);
  start.velocity=(e.clientX-start.lastX)/dt;
  start.lastX=e.clientX;start.lastT=now;
  const base=start.wasOpen?1:0;
  paint(base-dx/window.innerWidth);
  if(e.cancelable)e.preventDefault();
 },{capture:true,passive:false});
 function finish(e,cancelled){
  if(!start||e.pointerId!==start.id)return;
  const s=start;start=null;
  if(s.axis!=='x'){document.body.classList.remove('s1-inbox-dragging');return}
  const shouldOpen=cancelled?s.wasOpen:(progress>0.42||s.velocity<-0.45);
  settle(shouldOpen);
 }
 document.addEventListener('pointerup',e=>finish(e,false),{capture:true,passive:true});
 document.addEventListener('pointercancel',e=>finish(e,true),{capture:true,passive:true});
 window.addEventListener('message',e=>{if(e.source===frame?.contentWindow&&e.data?.type==='sho1re1-inbox-swipe-close')closeInbox()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeInbox()});
})();