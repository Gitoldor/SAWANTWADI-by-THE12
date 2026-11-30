/* Sho1re1 Multiplayer — optional live layer; leaves the existing map and vehicle logic intact. */
(() => {
  'use strict';
  if (window.__sho1re1MultiplayerLoaded) return;
  window.__sho1re1MultiplayerLoaded = true;
  const API = 'https://sho1re1-multiplayer.sho1re1.workers.dev';
  let socket=null, roomId='', playerId='', clientId='', sendTimer=0, reconnectTimer=0, reconnectAttempts=0, connectGeneration=0, intentionalClose=false, localName='', remote=new Map(), markerLayer=null, lastSentState=null, lastSentAt=0, geoWatchId=null, footPosition=null, walkMode=false, walkPosition=null, walkX=0, walkY=0, walkTimer=0;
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
    #sho-walk-pad{position:fixed;left:22px;bottom:calc(28px + env(safe-area-inset-bottom));z-index:1000008;width:124px;height:124px;border-radius:50%;background:rgba(255,255,255,.78);border:1px solid rgba(0,0,0,.18);box-shadow:0 8px 28px rgba(0,0,0,.2);backdrop-filter:blur(12px);touch-action:none;display:none;align-items:center;justify-content:center;user-select:none}
    #sho-walk-pad.active{display:flex}
    #sho-walk-stick{width:48px;height:48px;border-radius:50%;background:#111;box-shadow:0 3px 12px rgba(0,0,0,.3);transform:translate(0,0);pointer-events:none}
    #sho-walk-exit{position:fixed;left:22px;bottom:calc(164px + env(safe-area-inset-bottom));z-index:1000008;display:none;border:0;border-radius:12px;background:#111;color:#fff;padding:10px 14px;font:800 11px Inter,system-ui,sans-serif}
    #sho-walk-exit.active{display:block}
  `;
  document.head.appendChild(css);
  const launch=document.createElement('button');launch.id='sho-mp-launch';launch.type='button';launch.setAttribute('aria-label','Multiplayer');launch.title='Multiplayer';launch.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
  const modal=document.createElement('div');modal.id='sho-mp-modal';
  modal.innerHTML='<section id="sho-mp-card"><h2>Multiplayer</h2><p>Create a private server and share its link. Friends open the same app, enter a name and join your live map.</p><input id="sho-mp-name" maxlength="24" autocomplete="nickname" placeholder="Your player name"><button class="sho-mp-action" id="sho-mp-create">CREATE SERVER</button><button class="sho-mp-action sho-mp-secondary" id="sho-mp-join">JOIN SERVER</button><button class="sho-mp-action sho-mp-secondary" id="sho-mp-walk">START WALK MODE</button><div id="sho-mp-share"></div><div id="sho-mp-status"></div><button class="sho-mp-action sho-mp-secondary" id="sho-mp-close">CLOSE</button></section>';
  launch.hidden = true;
  css.textContent += '\n    #sho-mp-launch[hidden]{display:none!important}\n  ';
  document.body.append(launch,modal);
  const walkPad=document.createElement('div');walkPad.id='sho-walk-pad';walkPad.innerHTML='<div id="sho-walk-stick"></div>';
  const walkExit=document.createElement('button');walkExit.id='sho-walk-exit';walkExit.type='button';walkExit.textContent='EXIT WALK';document.body.append(walkPad,walkExit);
  const $=id=>document.getElementById(id);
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
    if(walkMode&&walkPosition)return {...walkPosition,vehicle:'person',mode:'walking'};
    return footPosition;
  }
  function startLocationSharing(){
    if(!navigator.geolocation){status('Connected · this browser does not support location sharing.');return;}
    if(geoWatchId!==null)return;
    try{
      geoWatchId=navigator.geolocation.watchPosition(pos=>{
        const c=pos&&pos.coords;if(!c||!Number.isFinite(c.latitude)||!Number.isFinite(c.longitude))return;
        footPosition={lat:c.latitude,lng:c.longitude,heading:Number.isFinite(c.heading)?c.heading:0,speed:0,vehicle:'person',mode:'walking'};
      },err=>{
        const messages={1:'Location permission denied · allow location to appear on the map.',2:'Location unavailable · checking again…',3:'Location timed out · checking again…'};
        status('Connected · '+(messages[err&&err.code]||'Waiting for location permission.'));
      },{enableHighAccuracy:false,maximumAge:3000,timeout:15000});
    }catch(_){status('Connected · location sharing could not start.');}
  }
  function startWalkMode(){
    if(walkMode)return;
    const m=getMap(),start=footPosition||(m&&m.getCenter?m.getCenter():null);
    if(!start){status('Map is not ready yet.');return;}
    walkPosition={lat:Number(start.lat),lng:Number(start.lng),heading:0,speed:0,vehicle:'person',mode:'walking'};
    walkMode=true;
    if(geoWatchId!==null&&navigator.geolocation)try{navigator.geolocation.clearWatch(geoWatchId)}catch(_){}
    geoWatchId=null;footPosition=null;
    walkPad.classList.add('active');walkExit.classList.add('active');close();
    status('Walk mode active · move with the joystick.');
  }
  function stopWalkMode(){
    walkMode=false;walkX=0;walkY=0;clearInterval(walkTimer);walkTimer=0;
    walkPad.classList.remove('active');walkExit.classList.remove('active');
    const stick=document.getElementById('sho-walk-stick');if(stick)stick.style.transform='translate(0,0)';
    if(socket&&socket.readyState===WebSocket.OPEN)startLocationSharing();
  }
  function moveWalk(){
    if(!walkMode||!walkPosition)return;
    const magnitude=Math.hypot(walkX,walkY);if(magnitude<.12)return;
    const m=getMap();if(!m)return;
    const heading=(Math.atan2(walkX,-walkY)*180/Math.PI+360)%360;
    const distance=1.45*.05*Math.min(1,magnitude),rad=heading*Math.PI/180;
    const lat=walkPosition.lat+Math.cos(rad)*distance/111320;
    const lngScale=Math.max(.15,Math.cos(walkPosition.lat*Math.PI/180));
    let lng=walkPosition.lng+Math.sin(rad)*distance/(111320*lngScale);
    if(lng>180)lng-=360;if(lng< -180)lng+=360;
    walkPosition={lat:Math.max(-85,Math.min(85,lat)),lng,heading,speed:1.45,vehicle:'person',mode:'walking'};
    if(m.panTo)m.panTo([walkPosition.lat,walkPosition.lng],{animate:false});
  }
  function stopLocationSharing(){
    if(geoWatchId!==null&&navigator.geolocation)try{navigator.geolocation.clearWatch(geoWatchId)}catch(_){}
    geoWatchId=null;footPosition=null;
  }
  function sendState(){
    if(!socket||socket.readyState!==WebSocket.OPEN)return;
    const s=currentState();if(!s||!Number.isFinite(Number(s.lat))||!Number.isFinite(Number(s.lng)))return;

    const now=Date.now();
    if(lastSentState){
      const lat=Number(s.lat),lng=Number(s.lng),oldLat=Number(lastSentState.lat),oldLng=Number(lastSentState.lng);
      const meters=Math.hypot((lat-oldLat)*111320,(lng-oldLng)*111320*Math.cos(lat*Math.PI/180));
      const heading=Number(s.heading)||0,oldHeading=Number(lastSentState.heading)||0;
      const headingChange=Math.abs(((heading-oldHeading+540)%360)-180);
      const vehicleChanged=s.vehicle!==lastSentState.vehicle;
      // Keep smooth live updates while moving, but do not broadcast the same
      // stationary position ten times per second. Send a 1s heartbeat instead.
      if(meters<1.25&&headingChange<3&&!vehicleChanged&&now-lastSentAt<2000)return;
    }

    socket.send(JSON.stringify({type:'state',state:s}));
    lastSentState={...s};
    lastSentAt=now;
  }
  function iconFor(p){
    const plane=p.vehicle==='plane',person=p.vehicle==='person';
    const svg=person?'<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="11" r="6" fill="#111" stroke="#fff" stroke-width="1.5"/><path d="M9 35v-5c0-7 4-11 11-11s11 4 11 11v5Z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>':plane?'<svg viewBox="0 0 24 40" aria-hidden="true"><path d="M12 1 15 14 22 20 22 24 14 22 14 35 18 38 18 40 12 38 6 40 6 38 10 35 10 22 2 24 2 20 9 14Z" fill="#111" stroke="#fff" stroke-width="1.2"/></svg>':'<svg viewBox="0 0 24 40" aria-hidden="true"><path d="M7 2 Q12 -1 17 2 L21 10 L22 30 Q22 37 12 38 Q2 37 2 30 L3 10Z" fill="#111" stroke="#fff" stroke-width="1.4"/><path d="M6 10 Q12 7 18 10 L18 17 L6 17Z" fill="#b9d7e8"/><path d="M6 25 L18 25 L18 31 Q12 34 6 31Z" fill="#555"/></svg>';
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
      existing.marker.setLatLng([lat,lng]);
      if(existing.visualKey!==visualKey){
        existing.marker.setIcon(iconFor({...p,lat,lng,heading}));
        existing.visualKey=visualKey;
      }
    } else {
      const marker=L.marker([lat,lng],{icon:iconFor({...p,lat,lng,heading}),interactive:false,zIndexOffset:8000}).addTo(markerLayer);
      remote.set(p.id,{marker,visualKey,lastSnapAt:Date.now()});
    }
  }
  function removePlayer(id){const entry=remote.get(id);if(entry){markerLayer.removeLayer(entry.marker||entry);remote.delete(id);}}
  function handleMessage(event){
    let data;try{data=JSON.parse(event.data)}catch(_){return;}
    if(data.type==='welcome'){playerId=data.playerId;const fresh=new Set((data.players||[]).map(p=>p&&p.id).filter(Boolean));remote.forEach((entry,id)=>{if(!fresh.has(id))removePlayer(id);});(data.players||[]).forEach(updatePlayer);status('Connected · sharing your location.');}
    if(data.type==='join')status((data.player&&data.player.name||'A player')+' joined.');
    if(data.type==='state')updatePlayer(data.player);
    if(data.type==='leave')removePlayer(data.id);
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
      reconnectAttempts=0;clearTimeout(reconnectTimer);lastSentState=null;lastSentAt=0;
      launch.title='Connected to multiplayer';launch.setAttribute('aria-label','Connected to multiplayer');
      status('Connected · sharing your location with this server.');
      if(!walkMode)startLocationSharing();
      clearInterval(sendTimer);sendTimer=setInterval(sendState,250);
      $('sho-mp-share').style.display='block';
    });
    ws.addEventListener('message',event=>{if(generation===connectGeneration&&socket===ws)handleMessage(event);});
    ws.addEventListener('close',()=>{
      if(generation!==connectGeneration||socket!==ws)return;
      clearInterval(sendTimer);socket=null;lastSentState=null;lastSentAt=0;
      launch.title='Multiplayer';launch.setAttribute('aria-label','Multiplayer');
      if(!intentionalClose)scheduleReconnect(generation);
    });
    ws.addEventListener('error',()=>{if(generation===connectGeneration&&socket===ws)status('Connection interrupted · retrying…');});
  }
  function scheduleReconnect(generation){
    if(intentionalClose||generation!==connectGeneration||!roomId)return;
    clearTimeout(reconnectTimer);
    const delay=Math.min(15000,800*Math.pow(2,Math.min(reconnectAttempts++,4)))+Math.floor(Math.random()*350);
    status('Connection lost · reconnecting in '+Math.ceil(delay/1000)+'s…');
    reconnectTimer=setTimeout(()=>openSocket(generation),delay);
  }
  function disconnect(manual=true){
    intentionalClose=manual;connectGeneration++;clearTimeout(reconnectTimer);clearInterval(sendTimer);
    const old=socket;socket=null;if(old)try{old.close(1000,'Client disconnect')}catch(_){}
    lastSentState=null;lastSentAt=0;stopLocationSharing();stopWalkMode();
    remote.forEach(entry=>markerLayer&&markerLayer.removeLayer(entry.marker||entry));remote.clear();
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
      const url=new URL(location.href);url.searchParams.set('server',data.roomId);
      $('sho-mp-share').style.display='block';$('sho-mp-share').innerHTML='<strong>INVITE LINK</strong><br>'+escapeHtml(url.href)+'<br><button class="sho-mp-action" id="sho-mp-copy">COPY INVITE LINK</button>';
      $('sho-mp-copy').onclick=()=>{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(url.href).then(()=>status('Invite link copied.')).catch(()=>status('Copy failed; select the link above.'));};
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
  $('sho-mp-walk').addEventListener('click',startWalkMode);
  walkExit.addEventListener('click',stopWalkMode);
  const updateWalkPad=e=>{const r=walkPad.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),limit=39,len=Math.hypot(dx,dy),scale=len>limit?limit/len:1;walkX=dx/limit;walkY=dy/limit;document.getElementById('sho-walk-stick').style.transform='translate('+dx*scale+'px,'+dy*scale+'px)'};
  walkPad.addEventListener('pointerdown',e=>{if(!walkMode)return;walkPad.setPointerCapture(e.pointerId);updateWalkPad(e);if(!walkTimer)walkTimer=setInterval(moveWalk,50)});
  walkPad.addEventListener('pointermove',e=>{if(walkPad.hasPointerCapture(e.pointerId))updateWalkPad(e)});
  const releaseWalk=()=>{walkX=0;walkY=0;document.getElementById('sho-walk-stick').style.transform='translate(0,0)';clearInterval(walkTimer);walkTimer=0};
  walkPad.addEventListener('pointerup',releaseWalk);walkPad.addEventListener('pointercancel',releaseWalk);
  const invite=new URL(location.href).searchParams.get('server');
  if(invite){open();status('Invite detected · enter your name to join.');$('sho-mp-create').style.display='none';$('sho-mp-join').textContent='JOIN THIS SERVER';}
  window.addEventListener('online',()=>{if(roomId&&!socket)scheduleReconnect(connectGeneration);});
  window.addEventListener('offline',()=>{if(roomId)status('Offline · waiting for connection…');});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&roomId&&!socket)scheduleReconnect(connectGeneration);});
  window.addEventListener('pagehide',()=>disconnect(true));
  function setAccess(enabled){
    launch.hidden = enabled !== true;
    if(!enabled){close();disconnect(true);launch.title='Multiplayer';launch.setAttribute('aria-label','Multiplayer');}
    else if(invite){open();status('MAX invite detected · enter your name to join.');}
  }
  window.Sho1re1Multiplayer={open,join,setAccess,disconnect:()=>disconnect(true),startWalkMode,stopWalkMode,isWalking:()=>walkMode};
})();