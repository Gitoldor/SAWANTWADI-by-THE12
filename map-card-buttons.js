/* THE12 map carousel card-button corner editor.
   Uses a real carousel card as the 1:1 preview. Button positions are restricted
   to four fixed corners, each exactly 14px from the card edges. */
(() => {
  'use strict';
  const KEY = 'the12-map-card-button-corners-v1';
  const params = new URLSearchParams(location.search);
  const editing = params.get('mapUiEdit') === '1' && params.get('mapUiMode') === 'cards';
  const CORNERS = ['top-left','top-right','bottom-left','bottom-right'];
  const SELECTOR = '.card-save-btn,.card-like-btn,.universal-share-btn,.sho1re1-product-button,.product-shop-btn';
  let layout = {};
  const DB_NAME = 'the12-device-settings';
  const STORE_NAME = 'settings';
  const DB_KEY = 'map-card-button-corners';

  function openSettingsDB() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('Device storage is unavailable.'));
      let settled = false;
      const request = indexedDB.open(DB_NAME, 1);
      const timer = setTimeout(() => {
        if (!settled) { settled = true; reject(new Error('Device storage is taking too long to open.')); }
      }, 6000);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => {
        if (settled) { request.result.close(); return; }
        settled = true; clearTimeout(timer); resolve(request.result);
      };
      request.onerror = () => {
        if (settled) return;
        settled = true; clearTimeout(timer); reject(request.error || new Error('Could not open device storage.'));
      };
      request.onblocked = () => {
        if (settled) return;
        settled = true; clearTimeout(timer); reject(new Error('Device storage is blocked by another app tab. Close other Sawantwadi tabs and retry.'));
      };
    });
  }

  async function readLayout() {
    try {
      const db = await openSettingsDB();
      const value = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const request = tx.objectStore(STORE_NAME).get(DB_KEY);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Could not read saved layout.'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => { db.close(); reject(tx.error || new Error('Could not read saved layout.')); };
      });
      if (value && typeof value === 'object') { layout = value; return; }
    } catch (_) {
      // Older browsers and private modes may block IndexedDB; try the small local fallback.
    }
    try { layout = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }
    catch (_) { layout = {}; }
  }

  async function writeLayout(value) {
    try {
      const db = await openSettingsDB();
      try {
        await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(value, DB_KEY);
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error || new Error('Device storage could not save the layout.'));
          tx.onabort = () => reject(tx.error || new Error('Device storage cancelled the save.'));
        });
      } finally {
        db.close();
      }
      return;
    } catch (indexedError) {
      try {
        localStorage.setItem(KEY, JSON.stringify(value));
        return;
      } catch (localError) {
        throw new Error('This browser blocked both device storage options. ' + (localError && localError.message ? localError.message : 'Check browser storage permissions.'));
      }
    }
  }

  const layoutReady = readLayout();
  const cornerStyle = (el, corner) => {
    el.style.setProperty('position','absolute','important');
    el.style.setProperty('top',corner.startsWith('top')?'14px':'auto','important');
    el.style.setProperty('bottom',corner.startsWith('bottom')?'14px':'auto','important');
    el.style.setProperty('left',corner.endsWith('left')?'14px':'auto','important');
    el.style.setProperty('right',corner.endsWith('right')?'14px':'auto','important');
    el.style.setProperty('margin','0','important');
    el.style.setProperty('transform','none','important');
    el.style.setProperty('z-index','20','important');
  };
  function applyCard(card) {
    if (!card || !card.matches('.card')) return;
    const analytics = card.querySelector('.sho1re1-card-analytics');
    if (analytics) {
      analytics.style.setProperty('position','static','important');
      analytics.style.setProperty('display','contents','important');
    }
    const buttons = Array.from(card.querySelectorAll(SELECTOR));
    buttons.forEach((button,index) => {
      const key = button.classList.contains('card-save-btn') ? 'save' :
        button.classList.contains('card-like-btn') ? 'like' :
        button.classList.contains('universal-share-btn') ? 'share' : 'product';
      const fallback = key === 'save' ? 'top-left' : key === 'like' ? 'top-right' :
        key === 'share' ? 'bottom-right' : 'bottom-left';
      cornerStyle(button, CORNERS.includes(layout[key]) ? layout[key] : fallback);
    });
  }
  function applyAll(root=document) {
    root.querySelectorAll('#carousel .card').forEach(applyCard);
  }
  if (!editing) {
    layoutReady.then(() => {
      applyAll();
      new MutationObserver(() => applyAll()).observe(document.getElementById('carousel') || document.body,{childList:true,subtree:true});
    });
    return;
  }

  const css = document.createElement('style');
  css.textContent = `
    #the12-card-corner-editor{position:fixed;inset:0;z-index:2147483000;background:rgba(248,248,248,.97);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:72px 18px 28px;font-family:Inter,-apple-system,sans-serif;color:#111}
    #the12-card-corner-editor .topbar{position:absolute;top:max(14px,env(safe-area-inset-top));left:14px;right:14px;display:flex;align-items:center;justify-content:space-between}
    #the12-card-corner-editor button{font:600 14px Inter,-apple-system,sans-serif;border:0;border-radius:13px;padding:12px 17px;background:#eee;color:#111}
    #the12-card-corner-editor #save{background:#111;color:#fff}
    #the12-card-corner-editor .heading{font-size:18px;font-weight:750;letter-spacing:-.5px;margin:0 0 8px}
    #the12-card-corner-editor .sub{font-size:12px;color:#777;text-align:center;line-height:1.5;margin:0 0 24px;max-width:280px}
    #the12-card-corner-editor .preview{width:200px;height:200px;position:relative;flex:none;overflow:hidden;border-radius:34px;box-shadow:0 12px 36px rgba(0,0,0,.14);touch-action:none}
    #the12-card-corner-editor .preview>.card{position:absolute!important;inset:0!important;width:200px!important;height:200px!important;min-width:200px!important;max-width:200px!important;margin:0!important;transform:none!important;border-radius:34px!important}
    #the12-card-corner-editor .preview .card-overlay{pointer-events:none}
    #the12-card-corner-editor .preview [data-corner-key]{touch-action:none;outline:2px solid rgba(25,105,255,.9);outline-offset:3px;cursor:grab}
    #the12-card-corner-editor .preview [data-corner-key]:active{cursor:grabbing}
    #the12-card-corner-editor .legend{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:22px;max-width:280px}
    #the12-card-corner-editor .legend span{font-size:10px;color:#555;background:#eee;border-radius:99px;padding:7px 10px}
  `;
  document.head.appendChild(css);
  const root=document.createElement('section');
  root.id='the12-card-corner-editor';
  root.innerHTML='<div class="topbar"><button id="cancel" type="button">Back</button><button id="save" type="button">Save</button></div><h2 class="heading">Card button layout</h2><p class="sub">Drag each button to a corner. It will snap to the exact 14px edge gap.</p><div class="preview" id="preview"></div><div class="legend" id="legend"></div>';
  document.body.appendChild(root);
  const preview=root.querySelector('#preview');
  const legend=root.querySelector('#legend');
  let sourceCard=null;
  let attempts=0;
  function mount() {
    sourceCard=document.querySelector('#carousel .card');
    if (!sourceCard) {
      if (++attempts<100) return setTimeout(mount,250);
      root.querySelector('.sub').textContent='No carousel card is available yet. Please return and try again.';
      return;
    }
    const clone=sourceCard.cloneNode(true);
    clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
    clone.querySelectorAll('.sho1re1-card-preview').forEach(el=>el.remove());
    preview.appendChild(clone);
    const analytics=clone.querySelector('.sho1re1-card-analytics');
    if(analytics){analytics.style.setProperty('position','static','important');analytics.style.setProperty('display','contents','important');}
    const buttons=Array.from(clone.querySelectorAll(SELECTOR));
    const used=new Set();
    buttons.forEach(button=>{
      const key=button.classList.contains('card-save-btn')?'save':button.classList.contains('card-like-btn')?'like':button.classList.contains('universal-share-btn')?'share':'product';
      const fallback=key==='save'?'top-left':key==='like'?'top-right':key==='share'?'bottom-right':'bottom-left';
      const corner=CORNERS.includes(layout[key])?layout[key]:fallback;
      layout[key]=corner; used.add(corner);
      button.dataset.cornerKey=key;
      cornerStyle(button,corner);
      const label=key==='save'?'Save':key==='like'?'Like':key==='share'?'Share':'Shopping';
      const chip=document.createElement('span');chip.textContent=label+' · '+corner.replace('-',' ');chip.dataset.label=key;legend.appendChild(chip);
      let pointer=null;
      button.addEventListener('pointerdown',event=>{event.preventDefault();event.stopPropagation();pointer=event.pointerId;button.setPointerCapture(pointer);});
      button.addEventListener('pointerup',event=>{
        if(pointer!==event.pointerId)return;
        pointer=null;
        const rect=preview.getBoundingClientRect();
        const x=event.clientX-rect.left,y=event.clientY-rect.top;
        const options=[{name:'top-left',x:0,y:0},{name:'top-right',x:200,y:0},{name:'bottom-left',x:0,y:200},{name:'bottom-right',x:200,y:200}];
        options.sort((a,b)=>Math.hypot(x-a.x,y-a.y)-Math.hypot(x-b.x,y-b.y));
        let chosen=options.find(item=>!Array.from(preview.querySelectorAll('[data-corner-key]')).some(other=>other!==button&&layout[other.dataset.cornerKey]===item.name));
        if(!chosen)chosen=options[0];
        layout[key]=chosen.name; cornerStyle(button,chosen.name);
        const text=legend.querySelector('[data-label="'+key+'"]');if(text)text.textContent=label+' · '+chosen.name.replace('-',' ');
      });
    });
    if(!buttons.length)root.querySelector('.sub').textContent='This card has no available action buttons to arrange.';
  }
  layoutReady.then(mount).catch(() => {
    root.querySelector('.sub').textContent = 'Could not load this device’s saved layout. You can still arrange and try saving again.';
    mount();
  });
  root.querySelector('#cancel').addEventListener('click',()=>location.replace('./settings.html'));
  root.querySelector('#save').addEventListener('click', async event => {
    const saveButton = event.currentTarget;
    saveButton.disabled = true;
    saveButton.textContent = 'Saving…';
    try {
      await writeLayout(layout);
      location.replace('./settings.html');
    } catch (error) {
      saveButton.disabled = false;
      saveButton.textContent = 'Save';
      root.querySelector('.sub').textContent = error && error.message ? error.message : 'Could not save on this device. Your existing app data has not been deleted.';
    }
  });
})();
