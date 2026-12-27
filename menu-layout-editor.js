/* THE12: menu ordering and visibility editor.
   Reorders real menu rows across the full menu. Account dock remains separate. */
(() => {
  'use strict';
  const KEY='the12-menu-list-layout-v1';
  const DB='the12-device-settings', STORE='settings', DBKEY='menu-list-layout';
  const editing=new URLSearchParams(location.search).get('menuUiEdit')==='1';
  const SELECTOR='.list-item:not([href="account.html"])';
  const href=item=>item.getAttribute('href')||'';
  const label=item=>(item.querySelector('.item-title')?.textContent||item.getAttribute('aria-label')||href(item)||'Menu item').trim();
  let layout={order:[],hidden:[]};

  function getItems(){
    const items=Array.from(document.querySelectorAll(SELECTOR));
    const duplicateCounts=new Map();
    items.forEach(item=>{
      const base=item.id ? 'id:'+item.id : 'item:'+href(item)+'|'+label(item).toLowerCase();
      const count=duplicateCounts.get(base)||0;
      duplicateCounts.set(base,count+1);
      item.dataset.menuLayoutKey=count ? base+'#'+count : base;
      item.classList.add('menu-layout-row');
      if(item.parentElement?.classList.contains('list-group')) {
        item.parentElement.classList.add('menu-layout-group-slot');
      }
    });
    return items;
  }

  function openDB(){
    return new Promise((resolve,reject)=>{
      if(!window.indexedDB)return reject(new Error('Device storage unavailable'));
      const req=indexedDB.open(DB,1);
      req.onupgradeneeded=()=>{
        if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE);
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error||new Error('Could not open device storage'));
      req.onblocked=()=>reject(new Error('Close other Sawantwadi tabs, then retry.'));
    });
  }

  async function load(){
    try{
      const db=await openDB();
      try{
        layout=await new Promise((resolve,reject)=>{
          const tx=db.transaction(STORE,'readonly');
          const req=tx.objectStore(STORE).get(DBKEY);
          req.onsuccess=()=>resolve(req.result||{order:[],hidden:[]});
          req.onerror=()=>reject(req.error);
          tx.onabort=()=>reject(tx.error||new Error('Could not read menu settings'));
        });
      }finally{db.close();}
    }catch(_){
      try{layout=JSON.parse(localStorage.getItem(KEY)||'{}')||{};}
      catch(__){layout={order:[],hidden:[]};}
    }
    migrateLayout(getItems());
  }

  function migrateLayout(items){
    const keys=items.map(item=>item.dataset.menuLayoutKey);
    const byHref=new Map();
    items.forEach(item=>{
      const url=href(item);
      if(!byHref.has(url))byHref.set(url,[]);
      byHref.get(url).push(item.dataset.menuLayoutKey);
    });

    let savedOrder=Array.isArray(layout.order)?layout.order:[];
    if(!Array.isArray(layout.order)&&layout.order&&typeof layout.order==='object'){
      savedOrder=Object.values(layout.order).flat().filter(value=>typeof value==='string');
    }
    const migrated=[];
    savedOrder.forEach(value=>{
      if(keys.includes(value)){
        if(!migrated.includes(value))migrated.push(value);
        return;
      }
      const candidates=byHref.get(value)||[];
      const next=candidates.find(key=>!migrated.includes(key));
      if(next)migrated.push(next);
    });
    keys.forEach(key=>{if(!migrated.includes(key))migrated.push(key);});
    layout.order=migrated;

    const oldHidden=Array.isArray(layout.hidden)?layout.hidden:[];
    const hidden=new Set();
    oldHidden.forEach(value=>{
      if(keys.includes(value)){hidden.add(value);return;}
      (byHref.get(value)||[]).forEach(key=>hidden.add(key));
    });
    layout.hidden=Array.from(hidden);
  }

  async function save(){
    try{
      const db=await openDB();
      try{
        await new Promise((resolve,reject)=>{
          const tx=db.transaction(STORE,'readwrite');
          tx.objectStore(STORE).put(layout,DBKEY);
          tx.oncomplete=resolve;
          tx.onerror=()=>reject(tx.error||new Error('Save failed'));
          tx.onabort=()=>reject(tx.error||new Error('Save cancelled'));
        });
      }finally{db.close();}
    }catch(_){
      try{localStorage.setItem(KEY,JSON.stringify(layout));}
      catch(error){throw new Error('Could not save on this device: '+(error?.message||'storage blocked'));}
    }
  }

  function applyLayout(){
    const items=getItems();
    const byKey=new Map(items.map(item=>[item.dataset.menuLayoutKey,item]));
    const ordered=[];
    layout.order.forEach(key=>{const item=byKey.get(key);if(item&&!ordered.includes(item))ordered.push(item);});
    items.forEach(item=>{if(!ordered.includes(item))ordered.push(item);});

    // Save each original visual slot, then place the saved sequence into those
    // slots. This lets rows move between separate menu sections without
    // destroying the existing section headings or wrappers.
    const slots=items.map(item=>{
      const marker=document.createComment('menu-layout-slot');
      item.parentNode.insertBefore(marker,item);
      item.remove();
      return marker;
    });
    ordered.forEach((item,index)=>{
      const marker=slots[index];
      if(marker?.parentNode)marker.parentNode.insertBefore(item,marker);
      marker?.remove();
    });

    const hidden=new Set(layout.hidden);
    ordered.forEach(item=>{
      const isHidden=hidden.has(item.dataset.menuLayoutKey);
      item.classList.toggle('menu-layout-hidden',!editing&&isHidden);
      item.classList.toggle('menu-hidden-item',editing&&isHidden);
      item.hidden=false;
    });

    document.querySelectorAll('.menu-layout-group-slot').forEach(group=>{
      const hasVisible=Array.from(group.children).some(child=>
        child.matches?.('.list-item')&&!child.classList.contains('menu-layout-hidden')
      );
      group.classList.toggle('menu-layout-empty',!hasVisible);
    });
  }

  function buildEditor(){
    const style=document.createElement('style');
    style.textContent=`
      html.menu-layout-editing .menu-account-dock,
      html.menu-layout-editing a.list-item[href='account.html']{display:none!important}
      body.menu-layout-editing{padding-top:66px!important;padding-bottom:24px!important}
      .menu-layout-hidden,.menu-layout-empty{display:none!important}
      #otherFeedsList .other-feed-item{display:flex!important}
      .menu-layout-row{position:relative!important;user-select:none!important;-webkit-user-select:none!important;-webkit-user-drag:none!important;transition:transform .22s cubic-bezier(.2,.75,.25,1),opacity .2s ease,background-color .2s ease;will-change:transform;}
      .menu-layout-row.menu-dragging{transition:opacity .15s ease,background-color .15s ease,transform .15s ease;box-shadow:0 10px 28px rgba(0,0,0,.10);border-radius:16px}
      .menu-drag-grip{transition:background-color .18s ease,transform .18s cubic-bezier(.2,.75,.25,1)}
      .menu-drag-grip:active{transform:scale(.92)}
      .menu-edit-visibility{transition:background-color .2s ease,color .2s ease,transform .2s cubic-bezier(.2,.75,.25,1)}
      #menu-edit-toolbar{animation:menuToolbarIn .28s cubic-bezier(.2,.75,.25,1) both}
      @keyframes menuToolbarIn{from{opacity:0;transform:translateY(-12px)}to{opacity:1;transform:translateY(0)}}
      @media(prefers-reduced-motion:reduce){.menu-layout-row,.menu-drag-grip,.menu-edit-visibility,#menu-edit-toolbar{animation:none!important;transition:none!important}}
      .menu-layout-row.menu-dragging{z-index:1000!important;opacity:.58!important;background:#ededed!important;transform:scale(.985)!important}
      .menu-layout-row.menu-hidden-item{opacity:.38!important}
      .menu-drag-grip{flex:0 0 30px;width:30px;height:38px;margin-left:auto;border:0;border-radius:11px;background:#f0f0f0;color:#555;display:grid;place-items:center;font-size:20px;line-height:1;touch-action:none!important;cursor:grab}
      .menu-drag-grip:active{background:#e4e4e4;cursor:grabbing}
      .menu-edit-visibility{flex:0 0 36px;width:36px;height:36px;border:0;border-radius:11px;background:#f0f0f0;color:#111;font-size:16px;display:grid;place-items:center;margin-left:5px}
      .menu-edit-visibility[aria-pressed="false"]{color:#999;background:#e7e7e7}
      .menu-layout-row{padding-right:6px!important}
      #menu-edit-toolbar{position:fixed;top:env(safe-area-inset-top,0px);left:0;right:0;z-index:2147483647;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;background:rgba(255,255,255,.97);border-bottom:1px solid rgba(0,0,0,.07);backdrop-filter:blur(12px)}
      #menu-edit-toolbar strong{font-size:15px;letter-spacing:-.3px}
      #menu-edit-toolbar small{display:block;color:#888;font-size:11px;margin-top:2px}
      #menu-edit-toolbar button{border:0;border-radius:13px;padding:10px 16px;font:700 13px Manrope,sans-serif;background:#111;color:#fff}
      #menu-edit-toolbar button.back{background:#f1f1f1;color:#111}
    `;
    document.head.appendChild(style);
    document.body.classList.add('menu-layout-editing');
    document.documentElement.classList.add('menu-layout-editing');

    const toolbar=document.createElement('div');
    toolbar.id='menu-edit-toolbar';
    toolbar.innerHTML='<div><strong>Edit menu</strong><small>Hold the grip and drag any item up or down</small></div><div style="display:flex;align-items:center;gap:8px"><button class="back" type="button">Back</button><button class="save" type="button">Save</button></div>';
    document.body.appendChild(toolbar);
    toolbar.querySelector('.back').addEventListener('click',()=>location.replace('settings.html'));
    const saveButton=toolbar.querySelector('.save');

    const rows=getItems();
    rows.forEach(item=>{
      const key=item.dataset.menuLayoutKey;
      const hidden=layout.hidden.includes(key);
      item.classList.add('menu-edit-row');
      const grip=document.createElement('button');
      grip.type='button';
      grip.className='menu-drag-grip';
      grip.textContent='⠿';
      grip.setAttribute('aria-label','Hold and drag '+label(item));
      grip.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();});
      const toggle=document.createElement('button');
      toggle.type='button';
      toggle.className='menu-edit-visibility';
      toggle.textContent=hidden?'◌':'✓';
      toggle.setAttribute('aria-label',hidden?'Show '+label(item):'Hide '+label(item));
      toggle.setAttribute('aria-pressed',String(!hidden));
      toggle.addEventListener('pointerdown',event=>event.stopPropagation());
      toggle.addEventListener('click',event=>{
        event.preventDefault();event.stopPropagation();
        const currentlyHidden=layout.hidden.includes(key);
        if(item.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
          item.animate([{opacity:1,transform:'scale(1)'},{opacity:.55,transform:'scale(.985)'},{opacity:1,transform:'scale(1)'}],{duration:240,easing:'cubic-bezier(.2,.75,.25,1)'});
        }

        layout.hidden=currentlyHidden?layout.hidden.filter(value=>value!==key):[...layout.hidden,key];
        item.classList.toggle('menu-hidden-item',!currentlyHidden);
        toggle.textContent=currentlyHidden?'✓':'◌';
        toggle.setAttribute('aria-pressed',String(currentlyHidden));
        toggle.setAttribute('aria-label',currentlyHidden?'Hide '+label(item):'Show '+label(item));
      });
      item.append(grip,toggle);
    });

    let active=null;
    let clickBlockUntil=0;
    function finishDrag(pointerId){
      if(!active||active.pointerId!==pointerId)return;
      clearTimeout(active.timer);
      if(active.dragging){
        active.item.classList.remove('menu-dragging');
        layout.order=getItems().map(item=>item.dataset.menuLayoutKey);
        clickBlockUntil=Date.now()+450;
      }
      active=null;
    }

    document.addEventListener('pointerdown',event=>{
      const grip=event.target.closest?.('.menu-drag-grip');
      if(!grip||event.button!==undefined&&event.button!==0)return;
      const item=grip.closest('.menu-edit-row');
      if(!item)return;
      event.preventDefault();
      event.stopPropagation();
      active={item,grip,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,dragging:false,timer:null};
      active.timer=setTimeout(()=>{
        if(!active||active.item!==item)return;
        active.dragging=true;
        item.classList.add('menu-dragging');
        try{grip.setPointerCapture(event.pointerId);}catch(_){}
        if(navigator.vibrate)try{navigator.vibrate(18);}catch(_){}
      },180);
    },true);

    document.addEventListener('pointermove',event=>{
      if(!active||event.pointerId!==active.pointerId)return;
      if(!active.dragging){
        if(Math.abs(event.clientX-active.startX)>12||Math.abs(event.clientY-active.startY)>12){
          clearTimeout(active.timer);
          active=null;
        }
        return;
      }
      event.preventDefault();
      const candidates=getItems().filter(item=>item!==active.item&&!item.classList.contains('menu-layout-hidden'));
      const before=new Map(candidates.map(item=>[item,item.getBoundingClientRect()]));
      if(!candidates.length)return;
      let target=null,bestDistance=Infinity,placeBefore=true;
      candidates.forEach(candidate=>{
        const rect=candidate.getBoundingClientRect();
        const center=rect.top+rect.height/2;
        const distance=Math.abs(event.clientY-center);
        if(distance<bestDistance){bestDistance=distance;target=candidate;placeBefore=event.clientY<center;}
      });
      if(!target)return;
      let changed=false;
      if(placeBefore){
        if(active.item!==target.previousElementSibling){target.parentNode.insertBefore(active.item,target);changed=true;}
      }else if(active.item!==target.nextElementSibling){
        target.insertAdjacentElement('afterend',active.item);changed=true;
      }
      if(changed&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        candidates.forEach(item=>{
          const old=before.get(item),now=item.getBoundingClientRect();
          if(!old)return;
          const dx=old.left-now.left,dy=old.top-now.top;
          if(Math.abs(dx)+Math.abs(dy)>1){
            item.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],{duration:210,easing:'cubic-bezier(.2,.75,.25,1)'});
          }
        });
      }
    },{capture:true,passive:false});

    document.addEventListener('pointerup',event=>finishDrag(event.pointerId),true);
    document.addEventListener('pointercancel',event=>finishDrag(event.pointerId),true);
    document.addEventListener('click',event=>{
      if(Date.now()<clickBlockUntil){
        const row=event.target.closest?.('.menu-edit-row');
        if(row){event.preventDefault();event.stopPropagation();}
      }
    },true);

    saveButton.addEventListener('click',async()=>{
      saveButton.disabled=true;
      saveButton.textContent='Saving…';
      layout.order=getItems().map(item=>item.dataset.menuLayoutKey);
      try{
        await save();
        location.replace('./menu.html?v=20261228menudraggrip1');
      }catch(error){
        saveButton.disabled=false;
        saveButton.textContent='Save';
        const hint=toolbar.querySelector('small');
        if(hint)hint.textContent=error.message||'Could not save. Try again.';
      }
    });
  }

  async function start(){
    if(document.readyState==='loading'){
      await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
    }
    let previous=-1,stable=0;
    for(let attempt=0;attempt<35;attempt++){
      const count=document.querySelectorAll('.list-item').length;
      stable=count===previous?stable+1:0;
      previous=count;
      if(stable>=4&&count>0)break;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    await load();
    applyLayout();
    if(editing)buildEditor();
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
