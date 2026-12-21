/* Sho1re1 Multiplayer — optional live layer; leaves the existing map and vehicle logic intact. */
(() => {
  'use strict';
  if (window.__sho1re1MultiplayerLoaded) return;
  window.__sho1re1MultiplayerLoaded = true;
  const API = 'https://sho1re1-multiplayer.sho1re1.workers.dev';
  let socket=null, roomId='', playerId='', clientId='', sendTimer=0, reconnectTimer=0, reconnectAttempts=0, connectGeneration=0, intentionalClose=false, localName='', remote=new Map(), markerLayer=null, shootPane=null, latestGpsPosition=null, lastSentState=null, lastSentAt=0, geoWatchId=null, footPosition=null, manualMovement=false, shootMarker=null, defendMarker=null, ownHealth=10, defenseTaps=0, attackVisibleUntil=0, combatTargetId='', combatHits=0, combatLockUntil=0;
  const css = document.createElement('style');
  css.textContent = `
    #sho-mp-launch{position:fixed;top:calc(56.25vw - 58px + env(safe-area-inset-top));right:15px;z-index:1000006;width:58px;height:58px;padding:0;border:0;border-radius:24px;background:rgba(255,255,255,.92);color:#111;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 16px 40px rgba(0,0,0,.28),0 4px 10px rgba(0,0,0,.10);display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;transition:transform .42s cubic-bezier(.16,1.5,.3,1),background .25s ease,box-shadow .3s ease;will-change:transform}
    #sho-mp-launch:hover{transform:translateY(-4px) scale(1.045);box-shadow:0 20px 45px rgba(0,0,0,.30),0 5px 12px rgba(0,0,0,.12)}
    #sho-mp-launch:active{transform:scale(.78) rotate(-3deg);transition-duration:.12s}
    #sho-mp-launch svg{width:24px;height:24px;display:block;stroke:#111;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}    #sho-mp-modal{position:fixed;inset:0;z-index:1000010;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.58);backdrop-filter:blur(9px);font-family:Inter,system-ui,sans-serif}
    #sho-mp-modal.open{display:flex}
    #sho-mp-card{width:min(370px,100%);padding:22px;border-radius:25px;background:#fff;color:#111;box-shadow:0 24px 80px rgba(0,0,0,.3)}
    #sho-mp-card h2{font-size:20px;font-weight:800;margin:0 0 6px}
    #sho-mp-card p{font-size:12px;line-height:1.5;color:#666;margin:0 0 16px}
    #sho-mp-name{width:100%;height:46px;padding:0 14px;border:1px solid #ddd;border-radius:13px;font:600 14px Inter,system-ui,sans-serif;outline:none;margin:0 0 12px}
    .sho-mp-action{width:100%;height:44px;border:0;border-radius:13px;background:#111;color:#fff;font:800 12px Inter,system-ui,sans-serif;margin-top:8px}
    .sho-mp-secondary{background:#f0f0f0;color:#111}
    #sho-mp-status{font-size:11px;color:#666;margin-top:12px;min-height:16px}
    #sho-mp-share{display:none;margin-top:12px;padding:12px;border-radius:13px;background:#f4f4f4;overflow-wrap:anywhere;font-size:11px;color:#333}
    .sho-mp-player{position:absolute;left:0;top:43px;width:112px;box-sizing:border-box;background:rgba(255,255,255,.96);border:1px solid rgba(0,0,0,.18);border-radius:12px;padding:4px 7px;box-shadow:0 3px 12px rgba(0,0,0,.2);white-space:nowrap;font:800 10px Inter,system-ui,sans-serif;color:#111;text-align:center}
    .sho-mp-car{position:absolute;left:42px;top:1px;width:28px;height:42px;display:grid;place-items:center;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45));transform-origin:50% 50%}
    .sho-mp-car svg{width:26px;height:40px;display:block}
    .sho1re1-shoot-pane .leaflet-marker-icon{pointer-events:auto!important;z-index:2147483000!important}
    .sho-mp-shoot{position:relative;z-index:2147483000;width:94px;height:54px;border:1px solid rgba(255,255,255,.88);border-radius:18px;background:rgba(15,18,23,.94);color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.18);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:900 13px Inter,system-ui,sans-serif;letter-spacing:.12em;cursor:pointer;pointer-events:auto;touch-action:manipulation;user-select:none;-webkit-tap-highlight-color:transparent}
    .sho-mp-shoot svg{width:19px;height:19px;stroke:#fff;fill:none;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
    .sho-mp-shoot:active{transform:scale(.9);background:#1769e0}
    .sho-mp-shoot small{font:750 9px Inter,system-ui,sans-serif;letter-spacing:.08em;color:#cbd5e1}
    .sho-mp-defend-wrap{width:124px;display:flex;flex-direction:column;align-items:center;gap:5px;pointer-events:auto}
    .sho-mp-health{padding:4px 9px;border:1px solid rgba(255,255,255,.9);border-radius:9px;background:rgba(15,18,23,.94);color:#fff;box-shadow:0 4px 12px rgba(0,0,0,.28);font:850 10px Inter,system-ui,sans-serif;letter-spacing:.08em;white-space:nowrap}
    .sho-mp-defend{width:112px;height:48px;border:1px solid rgba(255,255,255,.9);border-radius:15px;background:rgba(15,18,23,.96);color:#fff;box-shadow:0 7px 20px rgba(0,0,0,.34);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:900 13px Inter,system-ui,sans-serif;letter-spacing:.12em;cursor:pointer;pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
    .sho-mp-defend:active{transform:scale(.92);background:#16734b}
    .sho-mp-defend small{font:750 9px Inter,system-ui,sans-serif;letter-spacing:.07em;color:#d1fae5}
  `;
  document.head.appendChild(css);
  const launch=document.createElement('button');launch.id='sho-mp-launch';launch.type='button';launch.setAttribute('aria-label','Multiplayer');launch.title='Multiplayer';launch.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
  const modal=document.createElement('div');modal.id='sho-mp-modal';
  modal.innerHTML='<section id="sho-mp-card"><h2>Multiplayer</h2><p>Create a private server and share its link. Friends open the same app, enter a name and join your live map.</p><input id="sho-mp-name" maxlength="24" autocomplete="nickname" placeholder="Your player name"><button class="sho-mp-action" id="sho-mp-create">CREATE SERVER</button><button class="sho-mp-action sho-mp-secondary" id="sho-mp-join">JOIN SERVER</button><div id="sho-mp-share"></div><div id="sho-mp-status"></div><button class="sho-mp-action sho-mp-secondary" id="sho-mp-close">CLOSE</button></section>';
  launch.hidden = true;
  css.textContent += '\n    #sho-mp-launch[hidden]{display:none!important}\n  ';
  document.body.append(launch,modal);

  const $=id=>document.getElementById(id);
  const open3d=document.createElement('button');open3d.id='sho-mp-3d';open3d.className='sho-mp-action';open3d.textContent='OPEN MULTIPLAYER GAME';open3d.style.display='none';open3d.addEventListener('click',()=>{if(!roomId)return;const url=new URL('./multiplayer-game.html',location.href);url.searchParams.set('server',roomId);url.searchParams.set('name',localName||localStorage.getItem('sho1re1_mp_name')||'Player');url.searchParams.set('v','20261201splitworld2');location.href=url.href;});document.getElementById('sho-mp-card').appendChild(open3d);
  const openFlight=document.createElement('button');openFlight.id='sho-mp-flight';openFlight.className='sho-mp-action';openFlight.textContent='OPEN FIGHTER JET SIMULATOR';openFlight.style.display='none';openFlight.addEventListener('click',()=>{
    if(!roomId)return;const url=new URL('./flight-simulator.html',location.href);url.searchParams.set('server',roomId);url.searchParams.set('name',localName||localStorage.getItem('sho1re1_mp_name')||'Pilot');
    const pos=latestGpsPosition||(window.Sho1re1MyLocation&&window.Sho1re1MyLocation.getLocation&&window.Sho1re1MyLocation.getLocation());
    if(pos&&Number.isFinite(Number(pos.lat))&&Number.isFinite(Number(pos.lng))){url.searchParams.set('lat',Number(pos.lat).toFixed(6));url.searchParams.set('lng',Number(pos.lng).toFixed(6))}
    url.searchParams.set('v','20261202aero16');location.href=url.href;
  });document.getElementById('sho-mp-card').appendChild(openFlight);
  const status=t=>{$('sho-mp-status').textContent=t};
  function getClientId(){try{let id=localStorage.getItem('sho1re1_mp_client_id');if(!/^[a-f0-9-]{36}$/i.test(id||'')){id=crypto.randomUUID();localStorage.setItem('sho1re1_mp_client_id',id);}return id;}catch(_){return crypto.randomUUID();}}
  function open(){modal.classList.add('open');$('sho-mp-name').value=localStorage.getItem('sho1re1_mp_name')||'';}
  function close(){modal.classList.remove('open');}
  function safeName(){const n=$('sho-mp-name').value.trim().slice(0,24);if(!n){status('Enter a player name first.');return '';}localName=n;try{localStorage.setItem('sho1re1_mp_name',n)}catch(_){}return n;}
  function getMap(){try{return typeof map!=='undefined'?map:window.map||null}catch(_){return window.map||null}}
  function currentState(){
    const plane=window.Sho1re1Plane;
    if(plane&&plane.isActive&&plane.isActive()&&plane.getMultiplayerState)return plane.getMultiplayerState();
    const drive=window.Sho1re1Drive;
    if(drive&&drive.isActive&&drive.isActive()&&drive.getMultiplayerState)return drive.getMultiplayerState();
    return footPosition;
  }
  function startLocationSharing(){
    if(!navigator.geolocation){status('Connected · this browser does not support location sharing.');return;}
    if(geoWatchId!==null)return;
    try{
      geoWatchId=navigator.geolocation.watchPosition(pos=>{
        const c=pos&&pos.coords;if(!c||!Number.isFinite(c.latitude)||!Number.isFinite(c.longitude))return;
        latestGpsPosition={lat:c.latitude,lng:c.longitude,heading:Number.isFinite(c.heading)?c.heading:0,updatedAt:Date.now()};
        footPosition={lat:c.latitude,lng:c.longitude,heading:latestGpsPosition.heading,speed:0,vehicle:'person',mode:'walking'};
      },err=>{
        const messages={1:'Location permission denied · allow location to appear on the map.',2:'Location unavailable · checking again…',3:'Location timed out · checking again…'};
        status('Connected · '+(messages[err&&err.code]||'Waiting for location permission.'));
      },{enableHighAccuracy:false,maximumAge:3000,timeout:15000});
    }catch(_){status('Connected · location sharing could not start.');}
  }
  function stopLocationSharing(){
    if(geoWatchId!==null&&navigator.geolocation)try{navigator.geolocation.clearWatch(geoWatchId)}catch(_){}
    geoWatchId=null;footPosition=null;latestGpsPosition=null;
  }
  function sendState(){
    if(!socket||socket.readyState!==WebSocket.OPEN)return;
    const base=currentState();if(!base||!Number.isFinite(Number(base.lat))||!Number.isFinite(Number(base.lng)))return;
    const gps=latestGpsPosition||(window.Sho1re1MyLocation&&window.Sho1re1MyLocation.getLocation&&window.Sho1re1MyLocation.getLocation());
    const s={...base,...(gps&&Number.isFinite(Number(gps.lat))&&Number.isFinite(Number(gps.lng))?{gpsLat:Number(gps.lat),gpsLng:Number(gps.lng),gpsHeading:Number(gps.heading)||0}:{})};

    renderShootButton();renderDefenseButton();
    const now=Date.now();
    if(lastSentState){
      const lat=Number(s.lat),lng=Number(s.lng),oldLat=Number(lastSentState.lat),oldLng=Number(lastSentState.lng);
      const meters=Math.hypot((lat-oldLat)*111320,(lng-oldLng)*111320*Math.cos(lat*Math.PI/180));
      const heading=Number(s.heading)||0,oldHeading=Number(lastSentState.heading)||0;
      const headingChange=Math.abs(((heading-oldHeading+540)%360)-180);
      const vehicleChanged=s.vehicle!==lastSentState.vehicle;
      const gpsChanged=Number.isFinite(s.gpsLat)&&Number.isFinite(s.gpsLng)&&(!Number.isFinite(lastSentState.gpsLat)||Math.hypot((s.gpsLat-lastSentState.gpsLat)*111320,(s.gpsLng-lastSentState.gpsLng)*111320*Math.cos(s.gpsLat*Math.PI/180))>2);
      // Keep smooth live updates while moving, but do not broadcast the same
      // stationary position ten times per second. Send a 1s heartbeat instead.
      if(meters<1.25&&headingChange<3&&!vehicleChanged&&!gpsChanged&&now-lastSentAt<2000)return;
    }

    socket.send(JSON.stringify({type:'state',state:s}));
    lastSentState={...s};
    lastSentAt=now;
  }
  function metersBetween(a,b){
    if(!a||!b)return Infinity;
    const world=window.Sho1re1World;
    if(world&&world.distance)return world.distance(L.latLng(a.lat,a.lng),L.latLng(b.lat,b.lng));
    const rad=Math.PI/180,dLat=(b.lat-a.lat)*rad,dLng=(b.lng-a.lng)*rad,lat1=a.lat*rad,lat2=b.lat*rad;
    const h=Math.sin(dLat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLng/2)**2;
    return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
  }
  function nearestCombatTarget(own){
    let best=null,bestDistance=350;
    remote.forEach((entry,id)=>{
      const p=entry&&entry.player;
      if(!p)return;
      const d=metersBetween(own,p);
      if(d<=bestDistance){best={id,player:p,distance:d};bestDistance=d;}
    });
    return best;
  }
  function removeShootButton(){
    if(shootMarker&&markerLayer)markerLayer.removeLayer(shootMarker);
    shootMarker=null;combatTargetId='';combatHits=0;combatLockUntil=0;
  }
  function renderShootButton(){
    const plane=window.Sho1re1Plane,own=currentState();
    if(!socket||socket.readyState!==WebSocket.OPEN||!plane||!plane.isActive||!plane.isActive()||!own||own.vehicle!=="plane"||own.mode!=="free"){
      if(shootMarker)removeShootButton();
      return;
    }
    const target=nearestCombatTarget(own);
    if(!target){if(shootMarker)removeShootButton();return;}
    if(!shootMarker){
      const html='<button type="button" class="sho-mp-shoot" aria-label="Shoot nearby player"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/></svg><span>SHOOT</span><small>10 HITS</small></button>';
      const m=getMap();if(m&&!shootPane){shootPane=m.getPane('sho1re1ShootPane')||m.createPane('sho1re1ShootPane');shootPane.style.zIndex='1000';shootPane.style.pointerEvents='none';shootPane.classList.add('sho1re1-shoot-pane');}
      shootMarker=L.marker([own.lat,own.lng],{pane:'sho1re1ShootPane',icon:L.divIcon({className:'sho1re1-shoot-icon',html,iconSize:[94,58],iconAnchor:[47,68]}),interactive:true,zIndexOffset:2147483000}).addTo(markerLayer);
      shootMarker.on('click',e=>{
        if(e.originalEvent){e.originalEvent.preventDefault();e.originalEvent.stopPropagation();}
        const now=Date.now();
        if(!combatTargetId||now>combatLockUntil||!remote.has(combatTargetId)){
          const latest=nearestCombatTarget(currentState());
          if(!latest){status('NO PLAYER IN RANGE');return;}
          combatTargetId=latest.id;combatHits=0;
        }
        combatLockUntil=now+5000;
        fireAt(combatTargetId);
      });
    }
    shootMarker.setLatLng([own.lat,own.lng]);
    const el=shootMarker.getElement(),button=el&&el.querySelector('.sho-mp-shoot');
    if(button){
      const small=button.querySelector('small');
      if(small)small.textContent=combatHits?combatHits+'/10 HITS':'10 HITS';
    }
  }
  function renderDefenseButton(){
    const own=currentState();
    // Only show the defense control for a short window after an actual incoming hit.
    if(!socket||socket.readyState!==WebSocket.OPEN||Date.now()>attackVisibleUntil||!own||!Number.isFinite(Number(own.lat))||!Number.isFinite(Number(own.lng))){
      if(defendMarker&&markerLayer)markerLayer.removeLayer(defendMarker);defendMarker=null;return;
    }
    if(!defendMarker){
      const html='<div class="sho-mp-defend-wrap"><div class="sho-mp-health">HEALTH 10/10</div><button type="button" class="sho-mp-defend" aria-label="Defend yourself"><span>DEFEND</span><small>0/10 TAPS</small></button></div>';
      const map=getMap();if(map&&!shootPane){shootPane=map.getPane('sho1re1ShootPane')||map.createPane('sho1re1ShootPane');shootPane.style.zIndex='1000';shootPane.style.pointerEvents='none';shootPane.classList.add('sho1re1-shoot-pane');}
      defendMarker=L.marker([own.lat,own.lng],{pane:'sho1re1ShootPane',icon:L.divIcon({className:'sho1re1-defend-icon',html,iconSize:[124,88],iconAnchor:[62,100]}),interactive:true,zIndexOffset:2147483001}).addTo(markerLayer);
      defendMarker.on('click',e=>{
        if(e.originalEvent){e.originalEvent.preventDefault();e.originalEvent.stopPropagation();}
        if(!socket||socket.readyState!==WebSocket.OPEN)return;
        socket.send(JSON.stringify({type:'defend'}));
      });
    }
    defendMarker.setLatLng([own.lat,own.lng]);
    const el=defendMarker.getElement();
    const health=el&&el.querySelector('.sho-mp-health'),small=el&&el.querySelector('.sho-mp-defend small');
    if(health)health.textContent='HEALTH '+ownHealth+'/10';
    if(small)small.textContent=defenseTaps+'/10 TAPS';
  }
  function fireAt(targetId){
    const plane=window.Sho1re1Plane,own=currentState(),target=remote.get(targetId);
    if(!socket||socket.readyState!==WebSocket.OPEN||!plane||!plane.isActive||!plane.isActive()||!own||own.vehicle!=="plane"||own.mode!=="free")return;
    if(!target||!target.player){combatTargetId='';combatHits=0;status("TARGET LOST · SELECT A NEARBY PLAYER");return;}
    if(metersBetween(own,target.player)>350){combatTargetId='';combatHits=0;status("CLOSE IN · PLAYER OUT OF RANGE");return;}
    socket.send(JSON.stringify({type:"combat-hit",targetId}));
  }
  function iconFor(p){
    const plane=p.vehicle==='plane',person=p.vehicle==='person';
    const svg=person?'<svg class="sho-mp-human" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="6.5" r="4.8" fill="#111" stroke="#fff" stroke-width="1.5"/><path d="M16 13.5Q20 11.5 24 13.5L26 24 23.5 26 22.5 20 22.5 29 26 37 22.5 38 20 31 17.5 38 14 37 17.5 29 17.5 20 16.5 26 14 24Z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/><path d="M16 15 9 23 6.5 21.5 13.5 13.5M24 15 30.5 23 33.5 21.5 26.5 13.5" fill="none" stroke="#111" stroke-width="3.4" stroke-linecap="round"/><path d="M16 15 9 23 6.5 21.5 13.5 13.5M24 15 30.5 23 33.5 21.5 26.5 13.5" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/></svg>':plane?'<svg viewBox="0 0 24 40" aria-hidden="true"><path d="M12 1 15 14 22 20 22 24 14 22 14 35 18 38 18 40 12 38 6 40 6 38 10 35 10 22 2 24 2 20 9 14Z" fill="#111" stroke="#fff" stroke-width="1.2"/></svg>':'<svg viewBox="0 0 24 40" aria-hidden="true"><path d="M7 2 Q12 -1 17 2 L21 10 L22 30 Q22 37 12 38 Q2 37 2 30 L3 10Z" fill="#111" stroke="#fff" stroke-width="1.4"/><path d="M6 10 Q12 7 18 10 L18 17 L6 17Z" fill="#b9d7e8"/><path d="M6 25 L18 25 L18 31 Q12 34 6 31Z" fill="#555"/></svg>';
    return L.divIcon({className:'',html:'<div style="position:relative;width:112px;height:65px"><div class="sho-mp-car" style="transform:rotate('+Number(p.heading||0)+'deg)">'+svg+'</div><div class="sho-mp-player">'+escapeHtml(p.name)+' · '+escapeHtml(person?'on foot':p.vehicle||'car')+'</div></div>',iconSize:[112,65],iconAnchor:[56,23]});
  }
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function updatePlayer(p){
    if(!p||!p.id||p.id===playerId)return;
    const rawLat=Number(p.lat),rawLng=Number(p.lng);
    if(!Number.isFinite(rawLat)||!Number.isFinite(rawLng)||Math.abs(rawLat)>90||Math.abs(rawLng)>180)return;
    let lat=rawLat,lng=rawLng,heading=Number(p.heading)||0;
    const existing=remote.get(p.id);
    // Road snapping is comparatively expensive: do it on first sight and at
    // most once per second, not for every network packet.
    if(p.vehicle!=='plane'&&p.vehicle!=='person'&&(!existing||Date.now()-(existing.lastSnapAt||0)>1000)){
      const drive=window.Sho1re1Drive;
      if(drive&&typeof drive.snapMultiplayerPosition==='function'){
        const snapped=drive.snapMultiplayerPosition(lat,lng,heading);
        if(snapped){lat=snapped.lat;lng=snapped.lng;heading=snapped.heading;}
      }
      if(existing)existing.lastSnapAt=Date.now();
    }
    const visualKey=[p.name,p.vehicle||'car',Math.round(heading/5)].join('|');
    if(existing){
      existing.marker.setLatLng([lat,lng]);existing.player={...p,lat,lng,heading};
      if(existing.visualKey!==visualKey){
        existing.marker.setIcon(iconFor({...p,lat,lng,heading}));
        existing.visualKey=visualKey;
      }
    } else {
      const marker=L.marker([lat,lng],{icon:iconFor({...p,lat,lng,heading}),interactive:true,zIndexOffset:8000}).addTo(markerLayer);
      marker.on("click",()=>{});
      remote.set(p.id,{marker,visualKey,lastSnapAt:Date.now(),player:{...p,lat,lng,heading}});
    }
  }
  function removePlayer(id){const entry=remote.get(id);if(entry){markerLayer.removeLayer(entry.marker||entry);remote.delete(id);}}
  function handleMessage(event){
    let data;try{data=JSON.parse(event.data)}catch(_){return;}
    if(data.type==='welcome'){playerId=data.playerId;const fresh=new Set((data.players||[]).map(p=>p&&p.id).filter(Boolean));remote.forEach((entry,id)=>{if(!fresh.has(id))removePlayer(id);});(data.players||[]).forEach(updatePlayer);status('Connected · sharing your location.');}
    if(data.type==='join')status((data.player&&data.player.name||'A player')+' joined.');
    if(data.type==='state')updatePlayer(data.player);
    if(data.type==='incoming-attack'){attackVisibleUntil=Date.now()+8000;ownHealth=Math.max(0,Math.min(10,Number(data.health)||0));defenseTaps=Math.max(0,Math.min(10,Number(data.defenseTaps)||0));renderDefenseButton();status('UNDER ATTACK · HEALTH '+ownHealth+'/10 · DEFEND!');}
    if(data.type==='defense-progress'){defenseTaps=Math.max(0,Math.min(10,Number(data.taps)||0));renderDefenseButton();}
    if(data.type==='defense-success'){ownHealth=10;defenseTaps=0;attackVisibleUntil=0;renderDefenseButton();status('DEFENSE SUCCESSFUL · ATTACK BLOCKED');}
    if(data.type==='combat-blocked'){if(data.targetId===combatTargetId){combatHits=0;combatLockUntil=0;}status('TARGET DEFENDED · ATTACK RESET');renderShootButton();}
    if(data.type==='combat-progress'&&data.hits){combatHits=data.hits;status('COMBAT · '+data.hits+'/10 HITS');renderShootButton();}
    if(data.type==='combat-confirmed'){combatHits=0;combatTargetId='';combatLockUntil=0;status('TARGET DOWN · PLAYER RESPAWNED ON FOOT');renderShootButton();}
    if(data.type==='shot-down'){
      ownHealth=10;defenseTaps=0;attackVisibleUntil=0;if(defendMarker&&markerLayer)markerLayer.removeLayer(defendMarker);defendMarker=null;removeShootButton();
      const localGps=latestGpsPosition||(window.Sho1re1MyLocation&&window.Sho1re1MyLocation.getLocation&&window.Sho1re1MyLocation.getLocation());
      const lat=localGps&&Number.isFinite(Number(localGps.lat))?Number(localGps.lat):Number(data.respawnLat);
      const lng=localGps&&Number.isFinite(Number(localGps.lng))?Number(localGps.lng):Number(data.respawnLng);
      const heading=Number(localGps&&localGps.heading||data.respawnHeading)||0;
      const plane=window.Sho1re1Plane,drive=window.Sho1re1Drive;
      if(Number.isFinite(lat)&&Number.isFinite(lng)){
        if(plane&&plane.isActive&&plane.isActive()&&plane.takeDown)plane.takeDown({lat,lng,heading});
        else if(drive&&drive.respawnOnFoot)drive.respawnOnFoot(lat,lng,heading);
      }
      status('YOU WERE HIT · RESPAWNED AT LIVE GPS · WALK MODE');
    }
    if(data.type==='leave')removePlayer(data.id);
  }
  function startStateUpdates(){
    if(document.hidden||!socket||socket.readyState!==WebSocket.OPEN)return;
    clearInterval(sendTimer);
    sendTimer=setInterval(sendState,250);
  }

  function connect(id,name){
    if(!id||!name)return;
    if(!markerLayer){const m=getMap();if(m&&window.L)markerLayer=L.layerGroup().addTo(m);}
    intentionalClose=true;clearTimeout(reconnectTimer);clearInterval(sendTimer);
    if(socket){const old=socket;socket=null;try{old.close(1000,'Replacing connection')}catch(_){}}
    intentionalClose=false;roomId=id;localName=name;clientId=getClientId();reconnectAttempts=0;
    openSocket(++connectGeneration);
  }
  function openSocket(generation){
    if(!roomId||!localName||generation!==connectGeneration)return;
    status(reconnectAttempts?'Reconnecting…':'Connecting to server…');
    let ws;
    try{ws=new WebSocket(API.replace(/^http/,'ws')+'/api/rooms/'+encodeURIComponent(roomId)+'/ws?name='+encodeURIComponent(localName)+'&clientId='+encodeURIComponent(clientId));}
    catch(_){scheduleReconnect(generation);return;}
    socket=ws;
    ws.addEventListener('open',()=>{
      if(generation!==connectGeneration||socket!==ws){ws.close();return;}
      reconnectAttempts=0;clearTimeout(reconnectTimer);lastSentState=null;lastSentAt=0;open3d.style.display='block';openFlight.style.display='block';
      launch.title='Connected to multiplayer';launch.setAttribute('aria-label','Connected to multiplayer');
      status('Connected · sharing your location with this server.');
      startLocationSharing();
      startStateUpdates();
      $('sho-mp-share').style.display='block';
    });
    ws.addEventListener('message',event=>{if(generation===connectGeneration&&socket===ws)handleMessage(event);});
    ws.addEventListener('close',()=>{
      if(generation!==connectGeneration||socket!==ws)return;
      clearInterval(sendTimer);socket=null;lastSentState=null;lastSentAt=0;
      launch.title='Multiplayer';launch.setAttribute('aria-label','Multiplayer');openFlight.style.display='none';open3d.style.display='none';
      if(!intentionalClose)scheduleReconnect(generation);
    });
    ws.addEventListener('error',()=>{if(generation===connectGeneration&&socket===ws)status('Connection interrupted · retrying…');});
  }
  function scheduleReconnect(generation){
    if(document.hidden||intentionalClose||generation!==connectGeneration||!roomId)return;
    clearTimeout(reconnectTimer);
    const delay=Math.min(15000,800*Math.pow(2,Math.min(reconnectAttempts++,4)))+Math.floor(Math.random()*350);
    status('Connection lost · reconnecting in '+Math.ceil(delay/1000)+'s…');
    reconnectTimer=setTimeout(()=>openSocket(generation),delay);
  }
  function disconnect(manual=true){
    intentionalClose=manual;connectGeneration++;clearTimeout(reconnectTimer);clearInterval(sendTimer);
    const old=socket;socket=null;if(old)try{old.close(1000,'Client disconnect')}catch(_){}
    lastSentState=null;lastSentAt=0;stopLocationSharing();
    remote.forEach(entry=>markerLayer&&markerLayer.removeLayer(entry.marker||entry));remote.clear();if(defendMarker&&markerLayer)markerLayer.removeLayer(defendMarker);defendMarker=null;removeShootButton();
    if(manual){roomId='';playerId='';status('Disconnected.');}
  }
  async function create(){
    const name=safeName();if(!name)return;
    $('sho-mp-create').disabled=true;status('Creating private server…');
    try{
      const auth=window.Sho1re1Auth;
      const sessionToken=auth&&typeof auth.getSessionToken==='function'?auth.getSessionToken():'';
      const credential=!sessionToken&&auth&&typeof auth.getCredential==='function'?auth.getCredential():'';
      if(!sessionToken&&!credential)throw new Error('Sign in with your MAX account first.');
      const r=await fetch(API+'/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionToken,credential})});
      const data=await r.json();if(!r.ok||!data.roomId)throw new Error(data.error||'Could not create server');
      const url=new URL(location.href);
      ['post','collection','notification','short','video','id','profile','loc','t','i','v','dm_note','by','byAvatar','server'].forEach(key=>url.searchParams.delete(key));
      url.searchParams.set('server',data.roomId);
      $('sho-mp-share').style.display='block';$('sho-mp-share').innerHTML='<strong>INVITE LINK</strong><br><span id="sho-mp-invite-url">'+escapeHtml(url.href)+'</span><br><button class="sho-mp-action" id="sho-mp-copy">COPY INVITE LINK</button>';
      $('sho-mp-copy').onclick=async()=>{
        const composer=window.Sho1re1ShareMessage;
        const customMessage=composer?await composer.ask():'';
        if(customMessage===null)return;
        const inviteUrl=composer?composer.decorateUrl(url.href,customMessage):url.href;
        const inviteLabel=$('sho-mp-invite-url');
        if(inviteLabel)inviteLabel.textContent=inviteUrl;
        if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(inviteUrl).then(()=>status('Invite link copied.')).catch(()=>status('Copy failed; select the link above.'));
        else status('Copy failed; select the link above.');
      };
      connect(data.roomId,name);
      history.replaceState({},'',url.href);
    }catch(e){status(e.message||'Could not create server.');}
    finally{$('sho-mp-create').disabled=false;}
  }
  function join(){
    const name=safeName();if(!name)return;
    const id=new URL(location.href).searchParams.get('server')||roomId;
    if(!id){status('Open an invite link or create a server first.');return;}
    connect(id,name);
  }
  launch.addEventListener('click',open);
  $('sho-mp-close').addEventListener('click',close);
  $('sho-mp-create').addEventListener('click',create);
  $('sho-mp-join').addEventListener('click',join);
  const invite=new URL(location.href).searchParams.get('server');
  if(invite){open();status('Invite detected · enter your name to join.');$('sho-mp-create').style.display='none';$('sho-mp-join').textContent='JOIN THIS SERVER';}
  window.addEventListener('online',()=>{if(roomId&&!socket)scheduleReconnect(connectGeneration);});
  window.addEventListener('offline',()=>{if(roomId)status('Offline · waiting for connection…');});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      clearInterval(sendTimer);
      sendTimer=0;
      clearTimeout(reconnectTimer);
      reconnectTimer=0;
      return;
    }
    if(roomId&&socket&&socket.readyState===WebSocket.OPEN){
      startStateUpdates();
    }else if(roomId){
      if(socket&&socket.readyState===WebSocket.CLOSED)socket=null;
      if(!socket)scheduleReconnect(connectGeneration);
    }
  });
  window.addEventListener('pagehide',()=>disconnect(true));
  function setAccess(enabled){
    launch.hidden = enabled !== true;
    if(!enabled){close();disconnect(true);launch.title='Multiplayer';launch.setAttribute('aria-label','Multiplayer');}
    else if(invite){open();status('MAX invite detected · enter your name to join.');}
  }
  function setManualMovement(enabled){manualMovement=enabled===true;if(manualMovement)stopLocationSharing();else if(socket&&socket.readyState===WebSocket.OPEN)startLocationSharing();}
  window.Sho1re1Multiplayer={open,join,setAccess,disconnect:()=>disconnect(true),setManualMovement};
})();