/* THE12 menu list editor: reorder and show/hide individual menu entries. */
(() => {
  'use strict';
  const KEY='the12-menu-list-layout-v1';
  const DB='the12-device-settings', STORE='settings', DBKEY='menu-list-layout';
  const params=new URLSearchParams(location.search);
  const editing=params.get('menuUiEdit')==='1';
  const safeHref=a=>a.getAttribute('href')||'';
  let layout={order:{},hidden:[]};
  const groups=[];
  function groupKey(parent,index){
    if(parent.id)return 'id:'+parent.id;
    const cls=String(parent.className||'').trim().replace(/\s+/g,'.');
    return 'group:'+index+':'+cls;
  }
  function collect(){
    const parents=[];
    document.querySelectorAll('.list-item').forEach(a=>{
      if(!a.parentElement)return;
      if(!parents.includes(a.parentElement))parents.push(a.parentElement);
    });
    parents.forEach((parent,index)=>{
      const items=Array.from(parent.children).filter(el=>el.matches&&el.matches('.list-item'));
      if(!items.length)return;
      const key=groupKey(parent,index);
      parent.dataset.the12MenuGroup=key;
      groups.push({key,parent,items});
    });
  }
  function openDB(){
    return new Promise((resolve,reject)=>{
      if(!('indexedDB' in window))return reject(new Error('IndexedDB unavailable'));
      const req=indexedDB.open(DB,1);
      req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE)};
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error||new Error('Storage unavailable'));
      req.onblocked=()=>reject(new Error('Close other Sawantwadi tabs and retry.'));
    });
  }
  async function load(){
    try{
      const db=await openDB();
      const value=await new Promise((resolve,reject)=>{
        const tx=db.transaction(STORE,'readonly'),req=tx.objectStore(STORE).get(DBKEY);
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>reject(req.error);
        tx.oncomplete=()=>db.close();
      });
      if(value&&typeof value==='object'){layout=value;return}
    }catch(_){}
    try{layout=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(_){layout={}}
    if(!layout.order)layout.order={};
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
      catch(e){throw new Error('This device blocked saving. '+(e&&e.message||''))}
    }
  }
  function apply(){
    groups.forEach(({key,parent,items})=>{
      const saved=Array.isArray(layout.order[key])?layout.order[key]:[];
      const map=new Map(items.map(item=>[safeHref(item),item]));
      const ordered=saved.map(h=>map.get(h)).filter(Boolean);
      items.forEach(item=>{if(!ordered.includes(item))ordered.push(item)});
      const first=items[0];
      const fragment=document.createDocumentFragment();
      ordered.forEach(item=>{
        item.hidden=layout.hidden.includes(safeHref(item));
        fragment.appendChild(item);
      });
      parent.insertBefore(fragment,first);
    });
  }
  function titleOf(a){
    const title=a.querySelector('.item-title');
    return (title&&title.textContent||a.getAttribute('aria-label')||safeHref(a)||'Menu item').trim();
  }
  function editor(){
    const style=document.createElement('style');
    style.textContent=`
      #the12-menu-editor{position:fixed;inset:auto 10px calc(10px + env(safe-area-inset-bottom));max-height:72vh;z-index:2147483001;background:rgba(255,255,255,.98);color:#111;font-family:Manrope,-apple-system,sans-serif;display:flex;flex-direction:column;padding:18px;border:1px solid rgba(0,0,0,.07);border-radius:24px;box-shadow:0 12px 50px rgba(0,0,0,.16);}
      #the12-menu-editor .head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px}
      #the12-menu-editor h2{font-size:23px;letter-spacing:-.7px;margin:0}
      #the12-menu-editor p{font-size:12px;color:#85858a;line-height:1.45;margin:0 0 18px}
      #the12-menu-editor .rows{overflow:auto;min-height:0;flex:1}
      #the12-menu-editor .group-title{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#999;font-weight:800;margin:16px 0 8px}
      #the12-menu-editor .entry{display:flex;align-items:center;gap:10px;min-height:58px;padding:8px 10px;border-radius:15px;background:#f6f6f6;margin-bottom:7px}
      #the12-menu-editor .name{flex:1;min-width:0;font-size:14px;font-weight:700}
      #the12-menu-editor .move{width:34px;height:34px;border:0;border-radius:11px;background:#fff;color:#111;font-size:17px}
      #the12-menu-editor .visibility{width:20px;height:20px;accent-color:#111}
      #the12-menu-editor .foot{display:flex;gap:10px;padding-top:12px}
      #the12-menu-editor .foot button{flex:1;height:48px;border:0;border-radius:15px;font:700 14px Manrope,sans-serif;background:#eee;color:#111}
      #the12-menu-editor #menu-layout-save{background:#111;color:#fff}
      #the12-menu-editor button:disabled{opacity:.4}
    `;
    document.head.appendChild(style);
    const root=document.createElement('section');root.id='the12-menu-editor';
    root.innerHTML='<div class="head"><h2>Edit menu list</h2><span style="font-size:11px;color:#888">ON / OFF · ORDER</span></div><p>Choose which items appear and change their order. Your other menu sections stay as they are.</p><div class="rows"></div><div class="foot"><button id="menu-layout-cancel">Back</button><button id="menu-layout-save">Save</button></div>';
    document.body.appendChild(root);
    const rows=root.querySelector('.rows');
    groups.forEach((group,index)=>{
      const heading=document.createElement('div');heading.className='group-title';heading.textContent='Menu section '+(index+1);rows.appendChild(heading);
      const saved=Array.isArray(layout.order[group.key])?layout.order[group.key]:[];
      const byHref=new Map(group.items.map(a=>[safeHref(a),a]));
      const ordered=saved.map(h=>byHref.get(h)).filter(Boolean);
      group.items.forEach(a=>{if(!ordered.includes(a))ordered.push(a)});
      layout.order[group.key]=ordered.map(safeHref);
      ordered.forEach((item,i)=>{
        const row=document.createElement('div');row.className='entry';
        const name=document.createElement('span');name.className='name';name.textContent=titleOf(item);
        const up=document.createElement('button');up.className='move';up.type='button';up.textContent='↑';up.disabled=i===0;up.setAttribute('aria-label','Move '+titleOf(item)+' up');
        const down=document.createElement('button');down.className='move';down.type='button';down.textContent='↓';down.disabled=i===ordered.length-1;down.setAttribute('aria-label','Move '+titleOf(item)+' down');
        const visible=document.createElement('input');visible.className='visibility';visible.type='checkbox';visible.checked=!layout.hidden.includes(safeHref(item));visible.setAttribute('aria-label','Show '+titleOf(item));
        visible.addEventListener('change',()=>{const href=safeHref(item);layout.hidden=visible.checked?layout.hidden.filter(x=>x!==href):Array.from(new Set([...layout.hidden,href]));});
        const move=delta=>{const next=i+delta;if(next<0||next>=ordered.length)return;[ordered[i],ordered[next]]=[ordered[next],ordered[i]];layout.order[group.key]=ordered.map(safeHref);renderRows();};
        up.addEventListener('click',()=>move(-1));down.addEventListener('click',()=>move(1));
        row.append(name,up,down,visible);rows.appendChild(row);
      });
    });
    function renderRows(){
      rows.replaceChildren();
      editorRows();
    }
    function editorRows(){
      // Rebuild rows from the updated order without changing the saved visibility choices.
      groups.forEach((group,index)=>{
        const heading=document.createElement('div');heading.className='group-title';heading.textContent='Menu section '+(index+1);rows.appendChild(heading);
        const byHref=new Map(group.items.map(a=>[safeHref(a),a]));
        const ordered=(layout.order[group.key]||[]).map(h=>byHref.get(h)).filter(Boolean);
        ordered.forEach((item,i)=>{
          const row=document.createElement('div');row.className='entry';
          const name=document.createElement('span');name.className='name';name.textContent=titleOf(item);
          const up=document.createElement('button');up.className='move';up.type='button';up.textContent='↑';up.disabled=i===0;
          const down=document.createElement('button');down.className='move';down.type='button';down.textContent='↓';down.disabled=i===ordered.length-1;
          const visible=document.createElement('input');visible.className='visibility';visible.type='checkbox';visible.checked=!layout.hidden.includes(safeHref(item));
          visible.addEventListener('change',()=>{const href=safeHref(item);layout.hidden=visible.checked?layout.hidden.filter(x=>x!==href):Array.from(new Set([...layout.hidden,href]));});
          const move=delta=>{const next=i+delta;if(next<0||next>=ordered.length)return;[ordered[i],ordered[next]]=[ordered[next],ordered[i]];layout.order[group.key]=ordered.map(safeHref);renderRows();};
          up.addEventListener('click',()=>move(-1));down.addEventListener('click',()=>move(1));
          row.append(name,up,down,visible);rows.appendChild(row);
        });
      });
    }
    // Rebuild once with the shared renderer; avoids stale button positions after each move.
    renderRows();
    root.querySelector('#menu-layout-cancel').addEventListener('click',()=>location.replace('settings.html'));
    root.querySelector('#menu-layout-save').addEventListener('click',async e=>{
      const button=e.currentTarget;button.disabled=true;button.textContent='Saving…';
      try{await save();location.replace('menu.html')}
      catch(error){button.disabled=false;button.textContent='Save';root.querySelector('p').textContent=error.message||'Could not save this menu layout.'}
    });
  }
  async function start(){
    collect();
    await load();
    apply();
    if(editing)editor();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
