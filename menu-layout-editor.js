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
    return 'group:'+cls+':'+(href(items[0])||title(items[0]));
  };
  function collect(){
    groups=[];
    const parents=[];
    document.querySelectorAll('.list-item').forEach(a=>{
      if(a.parentElement&&!parents.includes(a.parentElement))parents.push(a.parentElement);
    });
    parents.forEach(parent=>{
      const items=Array.from(parent.children).filter(el=>el.matches?.('.list-item'));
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
    groups.forEach(group=>{
      const ordered=orderedItems(group);
      ordered.forEach(item=>{item.hidden=layout.hidden.includes(href(item));group.parent.appendChild(item)});
    });
  }
  function buildEditor(){
    const style=document.createElement('style');
    style.textContent=`
      #the12-menu-editor{position:fixed;inset:0;z-index:2147483647;background:rgba(255,255,255,.985);color:#111;font-family:Manrope,-apple-system,BlinkMacSystemFont,sans-serif;display:flex;flex-direction:column;padding:calc(18px + env(safe-area-inset-top)) 18px calc(18px + env(safe-area-inset-bottom));}
      #the12-menu-editor .head{display:flex;align-items:center;justify-content:space-between;gap:12px}
      #the12-menu-editor h2{font-size:24px;letter-spacing:-.8px;margin:0}
      #the12-menu-editor .hint{font-size:12px;color:#85858a;line-height:1.5;margin:9px 0 15px}
      #the12-menu-editor .rows{overflow-y:auto;min-height:0;flex:1}
      #the12-menu-editor .section{font-size:11px;text-transform:uppercase;letter-spacing:.09em;color:#999;font-weight:800;margin:18px 0 9px}
      #the12-menu-editor .entry{display:flex;align-items:center;gap:9px;min-height:58px;padding:8px 10px;border-radius:15px;background:#f5f5f5;margin-bottom:7px}
      #the12-menu-editor .name{flex:1;min-width:0;font-size:14px;font-weight:700}
      #the12-menu-editor .move{width:38px;height:38px;border:0;border-radius:12px;background:#fff;color:#111;font-size:19px}
      #the12-menu-editor .move:disabled{opacity:.25}
      #the12-menu-editor .visibility{width:21px;height:21px;accent-color:#111}
      #the12-menu-editor .footer{display:flex;gap:10px;padding-top:12px}
      #the12-menu-editor .footer button{flex:1;height:49px;border:0;border-radius:15px;font:700 14px Manrope,sans-serif;background:#eee;color:#111}
      #the12-menu-editor #menu-layout-save{background:#111;color:#fff}
    `;
    document.head.appendChild(style);
    const root=document.createElement('section');root.id='the12-menu-editor';
    root.innerHTML='<div class="head"><h2>Edit menu</h2><span style="font-size:11px;color:#888">INDIVIDUAL ITEMS</span></div><p class="hint">Turn each item on or off, or use the arrows to change its position. Changes apply to the menu when you save.</p><div class="rows"></div><div class="footer"><button type="button" id="menu-layout-cancel">Back</button><button type="button" id="menu-layout-save">Save</button></div>';
    document.body.appendChild(root);
    const rows=root.querySelector('.rows');
    function render(){
      rows.replaceChildren();
      groups.forEach((group,index)=>{
        const heading=document.createElement('div');heading.className='section';heading.textContent=group.parent.id==='otherFeedsList'?'Other feeds':group.parent.id==='suggestedList'?'Suggested':'Menu section '+(index+1);
        rows.appendChild(heading);
        const items=orderedItems(group);
        items.forEach((item,i)=>{
          const row=document.createElement('div');row.className='entry';
          const name=document.createElement('span');name.className='name';name.textContent=title(item);
          const up=document.createElement('button');up.type='button';up.className='move';up.textContent='↑';up.disabled=i===0;up.setAttribute('aria-label','Move '+title(item)+' up');
          const down=document.createElement('button');down.type='button';down.className='move';down.textContent='↓';down.disabled=i===items.length-1;down.setAttribute('aria-label','Move '+title(item)+' down');
          const check=document.createElement('input');check.type='checkbox';check.className='visibility';check.checked=!layout.hidden.includes(href(item));check.setAttribute('aria-label','Show '+title(item));
          check.addEventListener('change',()=>{const key=href(item);layout.hidden=check.checked?layout.hidden.filter(x=>x!==key):Array.from(new Set([...layout.hidden,key]));});
          const move=delta=>{
            const next=i+delta;if(next<0||next>=items.length)return;
            [items[i],items[next]]=[items[next],items[i]];
            layout.order[group.key]=items.map(href);
            render();
          };
          up.addEventListener('click',()=>move(-1));down.addEventListener('click',()=>move(1));
          row.append(name,up,down,check);rows.appendChild(row);
        });
      });
      if(!groups.length){const empty=document.createElement('p');empty.className='hint';empty.textContent='No menu items were found. Reload the menu and try again.';rows.appendChild(empty)}
    }
    render();
    root.querySelector('#menu-layout-cancel').addEventListener('click',()=>location.replace('settings.html'));
    root.querySelector('#menu-layout-save').addEventListener('click',async event=>{
      const button=event.currentTarget;button.disabled=true;button.textContent='Saving…';
      try{await save();location.replace('menu.html')}
      catch(error){button.disabled=false;button.textContent='Save';root.querySelector('.hint').textContent=error.message||'Could not save. Try again.'}
    });
  }
  async function start(){
    if(editing){
      // Menu content can be inserted by the feed renderer after the initial HTML.
      for(let attempt=0;attempt<30&&!collect();attempt++)await new Promise(resolve=>setTimeout(resolve,100));
    }else collect();
    await load();
    apply();
    if(editing)buildEditor();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
