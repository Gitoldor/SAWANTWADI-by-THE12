/* THE12: individual menu visibility and ordering editor. */
(() => {
  'use strict';
  const KEY='the12-menu-list-layout-v1';
  const DB='the12-device-settings', STORE='settings', DBKEY='menu-list-layout';
  const editing=new URLSearchParams(location.search).get('menuUiEdit')==='1';
  const href=a=>a.getAttribute('href')||'';
  const title=a=>(a.querySelector('.item-title')?.textContent||a.getAttribute('aria-label')||href(a)||'Menu item').trim();
  let layout={order:{},hidden:[]}, groups=[];
  const stableKey=(parent,items)=>{
    if(parent.id)return 'id:'+parent.id;
    const cls=String(parent.className||'').trim().replace(/\s+/g,'.');
    // Multiple menu sections share .list-group. Identify each by its full set
    // of destination links, not its current position or DOM order.
    const links=items.map(href).filter(Boolean).sort();
    return 'group:'+cls+':'+links.join('|');
  };
  function collect(){
    groups=[];
    const parents=[];
    document.querySelectorAll('.list-item').forEach(a=>{
      if(href(a)==='account.html')return; // Account card is a separate fixed dock, not a reorderable menu row.
      if(a.parentElement&&!parents.includes(a.parentElement))parents.push(a.parentElement);
    });
    parents.forEach(parent=>{
      const items=Array.from(parent.children).filter(el=>el.matches?.('.list-item')&&href(el)!=='account.html');
      if(!items.length)return;
      groups.push({key:stableKey(parent,items),parent,items});
    });
    return groups.length;
  }
  function openDB(){
    return new Promise((resolve,reject)=>{
      if(!window.indexedDB)return reject(new Error('Device storage unavailable'));
      const req=indexedDB.open(DB,1);
      req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE)};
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
          const tx=db.transaction(STORE,'readonly'),req=tx.objectStore(STORE).get(DBKEY);
          req.onsuccess=()=>resolve(req.result||{order:{},hidden:[]});
          req.onerror=()=>reject(req.error);
          tx.onabort=()=>reject(tx.error);
        });
      }finally{db.close()}
    }catch(_){
      try{layout=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(__){layout={}}
    }
    if(!layout.order||typeof layout.order!=='object')layout.order={};
    if(!Array.isArray(layout.hidden))layout.hidden=[];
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
      }finally{db.close()}
    }catch(_){
      try{localStorage.setItem(KEY,JSON.stringify(layout))}
      catch(e){throw new Error('Could not save on this device: '+(e?.message||'storage blocked'))}
    }
  }
  function orderedItems(group){
    const map=new Map(group.items.map(item=>[href(item),item]));
    const saved=layout.order[group.key]||[];
    const result=saved.map(key=>map.get(key)).filter(Boolean);
    group.items.forEach(item=>{if(!result.includes(item))result.push(item)});
    layout.order[group.key]=result.map(href);
    return result;
  }
  function apply(){
    let css=document.getElementById('the12-menu-layout-apply-style');
    if(!css){css=document.createElement('style');css.id='the12-menu-layout-apply-style';document.head.appendChild(css)}
    css.textContent='.menu-layout-hidden{display:none!important}';
    groups.forEach(group=>{
      const ordered=orderedItems(group);
      ordered.forEach(item=>{
        const isHidden=layout.hidden.includes(href(item));
        item.hidden=false;
        item.classList.toggle('menu-layout-hidden',!editing&&isHidden);
        item.classList.toggle('menu-hidden-item',editing&&isHidden);
        group.parent.appendChild(item);
      });
    });
  }
  function hideAccountEverywhere(){
    const hideIn=doc=>{
      if(!doc)return;
      doc.querySelectorAll('.menu-account-dock,a.list-item[href="account.html"]').forEach(node=>{
        node.style.setProperty('display','none','important');
        node.setAttribute('aria-hidden','true');
      });
    };
    hideIn(document);
    try{if(window.parent&&window.parent!==window)hideIn(window.parent.document)}catch(_){}
  }
  function buildEditor(){
    hideAccountEverywhere();
    const observer=new MutationObserver(hideAccountEverywhere);
    observer.observe(document.documentElement,{childList:true,subtree:true});
    try{if(window.parent&&window.parent!==window)observer.observe(window.parent.document.documentElement,{childList:true,subtree:true})}catch(_){}
    const style=document.createElement('style');
    style.textContent=`
      html.menu-layout-editing .menu-account-dock,html.menu-layout-editing a.list-item[href='account.html']{display:none!important} body.menu-layout-editing{padding-top:66px!important;padding-bottom:24px!important}
      .menu-layout-hidden{display:none!important}
      .menu-edit-row{touch-action:none!important;}
      #menu-edit-toolbar{position:fixed;top:env(safe-area-inset-top,0px);left:0;right:0;z-index:2147483647;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;background:rgba(255,255,255,.97);border-bottom:1px solid rgba(0,0,0,.07);backdrop-filter:blur(12px)}
      #menu-edit-toolbar strong{font-size:15px;letter-spacing:-.3px}
      #menu-edit-toolbar small{display:block;color:#888;font-size:11px;margin-top:2px}
      #menu-edit-toolbar button{border:0;border-radius:13px;padding:10px 16px;font:700 13px Manrope,sans-serif;background:#111;color:#fff}
      #menu-edit-toolbar button.back{background:#f1f1f1;color:#111}
      .menu-edit-row{position:relative!important;touch-action:pan-y;user-select:none;-webkit-user-select:none;padding-right:54px!important}
      .menu-edit-row.menu-dragging{z-index:20!important;opacity:.55!important;background:#ededed!important;transform:scale(.985)!important}
      .menu-edit-row.menu-hidden-item{opacity:.38!important}
      .menu-edit-visibility{position:absolute;right:7px;top:50%;transform:translateY(-50%);width:36px;height:36px;border:0;border-radius:12px;background:#f1f1f1;color:#111;font-size:17px;display:grid;place-items:center;z-index:3}
      .menu-edit-visibility[aria-pressed="false"]{color:#999;background:#e7e7e7}
      .menu-edit-visibility svg{width:19px;height:19px;pointer-events:none}
      .menu-edit-hint{font-size:11px;color:#888;padding:8px 16px 12px}
    `;
    document.head.appendChild(style);
    document.body.classList.add('menu-layout-editing');
    document.documentElement.classList.add('menu-layout-editing');
    const toolbar=document.createElement('div');toolbar.id='menu-edit-toolbar';
    toolbar.innerHTML='<div><strong>Edit menu</strong><small>Hold any item and drag it up or down</small></div><div style="display:flex;align-items:center;gap:8px"><button class="back" type="button">Back</button><button class="save" type="button">Save</button></div>';
    document.body.appendChild(toolbar);
    toolbar.querySelector('.back').addEventListener('click',()=>location.replace('settings.html'));
    const saveButton=toolbar.querySelector('.save');

    function syncOrder(group){
      layout.order[group.key]=Array.from(group.parent.children).filter(el=>el.matches?.('.list-item')&&href(el)!=='account.html').map(href);
    }
    function attachGroup(group){
      group.items.forEach(item=>{
        item.classList.add('menu-edit-row');
        item.draggable=false;
        const key=href(item);
        const hidden=layout.hidden.includes(key);
        item.classList.toggle('menu-hidden-item',hidden);
        const toggle=document.createElement('button');
        toggle.type='button';toggle.className='menu-edit-visibility';
        toggle.setAttribute('aria-label',hidden?'Show item':'Hide item');
        toggle.setAttribute('aria-pressed',String(!hidden));
        toggle.innerHTML=hidden?'◌':'✓';
        toggle.addEventListener('pointerdown',event=>event.stopPropagation());
        toggle.addEventListener('click',event=>{
          event.preventDefault();event.stopPropagation();
          const isHidden=layout.hidden.includes(key);
          layout.hidden=isHidden?layout.hidden.filter(x=>x!==key):Array.from(new Set([...layout.hidden,key]));
          item.classList.toggle('menu-hidden-item',!isHidden);
          toggle.setAttribute('aria-pressed',String(isHidden));
          toggle.setAttribute('aria-label',isHidden?'Hide item':'Show item');
          toggle.textContent=isHidden?'✓':'◌';
        });
        item.appendChild(toggle);
        let holdTimer=null,dragging=false,pointerId=null,lastY=0,suppressClick=false;
        const clearHold=()=>{if(holdTimer){clearTimeout(holdTimer);holdTimer=null}};
        item.addEventListener('pointerdown',event=>{
          if(event.target.closest('.menu-edit-visibility'))return;
          if(event.pointerType==='mouse'&&event.button!==0)return;
          pointerId=event.pointerId;lastY=event.clientY;item._pressY=event.clientY;dragging=false;
          clearHold();
          holdTimer=setTimeout(()=>{
            dragging=true;item.classList.add('menu-dragging');
            try{item.setPointerCapture(pointerId)}catch(_){}
            if(navigator.vibrate)try{navigator.vibrate(18)}catch(_){}
          },260);
        });
        item.addEventListener('pointermove',event=>{
          if(pointerId!==event.pointerId)return;
          lastY=event.clientY;
          if(!dragging){
            if(Math.abs(event.clientY-(item._pressY??event.clientY))>10)clearHold();
            return;
          }
          event.preventDefault();
          const siblings=Array.from(group.parent.children).filter(el=>el!==item&&el.matches?.('.list-item'));
          const target=siblings.find(el=>{
            const rect=el.getBoundingClientRect();
            return event.clientY<rect.top+rect.height/2;
          });
          if(target)group.parent.insertBefore(item,target);
          else group.parent.appendChild(item);
        },{passive:false});
        item.addEventListener('pointerup',event=>{
          if(pointerId!==event.pointerId)return;
          clearHold();
          if(dragging){item.classList.remove('menu-dragging');syncOrder(group);suppressClick=true;setTimeout(()=>{suppressClick=false},350)}
          pointerId=null;dragging=false;
        });
        item.addEventListener('pointercancel',()=>{clearHold();item.classList.remove('menu-dragging');pointerId=null;dragging=false});
        item.addEventListener('click',event=>{
          if(suppressClick||dragging||item.classList.contains('menu-dragging')){event.preventDefault();event.stopPropagation()}
        },true);
      });
    }
    groups.forEach(attachGroup);
    saveButton.addEventListener('click',async()=>{
      saveButton.disabled=true;saveButton.textContent='Saving…';
      groups.forEach(syncOrder);
      try{await save();location.replace('./menu.html?v=20261228menuapply2')}
      catch(error){saveButton.disabled=false;saveButton.textContent=error.message||'Save failed'}
    });
  }
  async function start(){
    // Wait until DOM-ready renderers (including the Suggested feed renderer)
    // have had a chance to insert their menu rows before reading/applying layout.
    if(document.readyState==='loading'){
      await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
    }
    let previous=-1,stable=0;
    for(let attempt=0;attempt<30;attempt++){
      const count=document.querySelectorAll('.list-item').length;
      stable=count===previous?stable+1:0;previous=count;
      if(stable>=4&&count>0)break;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    collect();
    await load();
    apply();
    if(editing)buildEditor();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
