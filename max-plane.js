/* Sho1re1 MAX free plane — airport-only runway takeoff and landing. */
(() => {
  'use strict';
  if (window.__sho1re1MaxPlaneLoaded) return;
  let mapRef;
  try { mapRef = map; } catch (_) {}
  if (!mapRef || !window.L) return;
  window.__sho1re1MaxPlaneLoaded = true;

  const AIRPORTS_API_INDIA_URL = 'https://airportsapi.com/api/countries/IN/airports';
  const OURAIRPORTS_RUNWAYS_URL = 'https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/runways.csv';
  const RUNWAY_CACHE_NAME = 'sho1re1-airportroutes-runways-v2';
  const RUNWAY_RADIUS = 150000;
  let allAirportRunways = null;
  let active = false, raf = 0, lastFrame = 0, planeMarker = null;
  let airportLayer = null, routeLine = null, ui = null, status = null;
  let runways = [], currentRunway = null, route = [], routeIndex = 0;
  let stage = 'idle', point = null, heading = 0, speedKmh = 360, altitude = 0, takeoffElapsed = 0;
  let joystick = {x:0,y:0,active:false}, lastAirportFetch = 0;

  const css = document.createElement('style');
  css.textContent = `
    #sho1re1-plane-ui{position:fixed;inset:0;z-index:1000005;pointer-events:none;color:#111;font-family:Inter,system-ui,sans-serif}
    #sho1re1-plane-status{position:absolute;top:calc(72px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);max-width:calc(100vw - 30px);padding:9px 14px;border:1px solid rgba(0,0,0,.1);border-radius:999px;background:rgba(255,255,255,.95);box-shadow:0 7px 22px rgba(0,0,0,.16);font-size:10px;font-weight:800;letter-spacing:.035em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #sho1re1-plane-joy{position:absolute;right:16px;bottom:calc(24px + env(safe-area-inset-bottom));width:138px;height:138px;border-radius:50%;border:1px solid rgba(0,0,0,.14);background:radial-gradient(circle at 35% 28%,#fff,rgba(235,237,240,.94));box-shadow:0 12px 32px rgba(0,0,0,.2);pointer-events:auto;touch-action:none}
    #sho1re1-plane-joy:after{content:'FLY';position:absolute;inset:0;display:grid;place-items:center;color:rgba(0,0,0,.35);font-size:10px;font-weight:900;letter-spacing:.15em;pointer-events:none}
    #sho1re1-plane-knob{position:absolute;left:50%;top:50%;width:54px;height:54px;transform:translate(-50%,-50%);border-radius:50%;border:1px solid rgba(0,0,0,.12);background:linear-gradient(145deg,#fff,#e8eaed);box-shadow:0 4px 13px rgba(0,0,0,.2);pointer-events:none}
    #sho1re1-plane-actions{position:absolute;left:14px;right:166px;bottom:calc(30px + env(safe-area-inset-bottom));display:flex;flex-wrap:wrap;gap:7px;pointer-events:auto}
    #sho1re1-plane-actions button{min-height:38px;padding:0 13px;border:1px solid rgba(0,0,0,.12);border-radius:999px;background:rgba(255,255,255,.96);color:#111;font:800 10px Inter,system-ui,sans-serif;box-shadow:0 5px 16px rgba(0,0,0,.15);touch-action:manipulation}
    #sho1re1-plane-speed{position:absolute;left:14px;bottom:calc(82px + env(safe-area-inset-bottom));width:132px;height:38px;padding:0 10px;border:1px solid rgba(0,0,0,.12);border-radius:12px;background:rgba(255,255,255,.96);color:#111;font:700 12px Inter,system-ui,sans-serif;pointer-events:auto}
    #sho1re1-plane-exit{position:absolute;top:calc(16px + env(safe-area-inset-top));right:14px;width:36px;height:36px;border:1px solid rgba(0,0,0,.1);border-radius:50%;background:#fff;color:#111;font-size:18px;pointer-events:auto}
    .sho1re1-plane-icon{width:38px;height:38px;display:grid;place-items:center;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));transform-origin:50% 50%}
    .sho1re1-plane-icon svg{width:34px;height:34px;overflow:visible}
    #sho1re1-plane-ui[hidden]{display:none}
    @media(max-width:380px){#sho1re1-plane-joy{width:124px;height:124px;right:12px}#sho1re1-plane-actions{right:146px}}
  `;
  document.head.appendChild(css);

  const rad = d => d * Math.PI / 180;
  function bearing(a,b){
    const r=Math.PI/180,y=Math.sin((b.lng-a.lng)*r)*Math.cos(b.lat*r);
    const x=Math.cos(a.lat*r)*Math.sin(b.lat*r)-Math.sin(a.lat*r)*Math.cos(b.lat*r)*Math.cos((b.lng-a.lng)*r);
    return (Math.atan2(y,x)*180/Math.PI+360)%360;
  }
  function destination(p,b,m){
    const R=6378137,br=rad(b),lat=rad(p.lat),lng=rad(p.lng),d=m/R;
    const lat2=Math.asin(Math.sin(lat)*Math.cos(d)+Math.cos(lat)*Math.sin(d)*Math.cos(br));
    const lng2=lng+Math.atan2(Math.sin(br)*Math.sin(d)*Math.cos(lat),Math.cos(d)-Math.sin(lat)*Math.sin(lat2));
    return L.latLng(lat2*180/Math.PI,lng2*180/Math.PI);
  }
  function lineDistance(p,a,b){
    const cos=Math.cos(rad(p.lat)),xy=q=>({x:(q.lng-p.lng)*111320*cos,y:(q.lat-p.lat)*110540});
    const A=xy(a),B=xy(b),dx=B.x-A.x,dy=B.y-A.y,den=dx*dx+dy*dy;
    const t=den?Math.max(0,Math.min(1,-(A.x*dx+A.y*dy)/den)):0;
    return Math.hypot(A.x+t*dx,A.y+t*dy);
  }
  function nearestRunway(p,list){
    let best=null,distance=Infinity;
    for(const r of list){
      for(let i=1;i<r.points.length;i++){
        const d=lineDistance(p,r.points[i-1],r.points[i]);
        if(d<distance){distance=d;best={runway:r,index:i,distance:d};}
      }
    }
    return best;
  }
  function setStatus(s){if(status)status.textContent=s}
  function parseCSV(text){
    const rows=[];let row=[],field='',quoted=false;
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(quoted){
        if(ch==='"'&&text[i+1]==='"'){field+='"';i++}
        else if(ch==='"')quoted=false;
        else field+=ch;
      }else if(ch==='"')quoted=true;
      else if(ch===','){row.push(field);field=''}
      else if(ch==='\n'){row.push(field.replace(/\r$/,''));rows.push(row);row=[];field=''}
      else field+=ch;
    }
    if(field.length||row.length){row.push(field.replace(/\r$/,''));rows.push(row)}
    if(!rows.length)return [];
    const headers=rows.shift().map(x=>x.trim());
    return rows.map(values=>{const item={};headers.forEach((h,i)=>item[h]=(values[i]||'').trim());return item});
  }
  async function loadAirportRunwayData(){
    if(allAirportRunways)return allAirportRunways;
    const url=OURAIRPORTS_RUNWAYS_URL;
    let response=null;
    if(window.caches){
      try{
        const cachedAt=Number(localStorage.getItem('sho1re1_ourairports_cache_time')||0);
        if(Date.now()-cachedAt<86400000){
          const cache=await caches.open(RUNWAY_CACHE_NAME);
          response=await cache.match(url);
        }
      }catch(_){}
    }
    if(!response){
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
      try{
        response=await fetch(url,{mode:'cors',cache:'force-cache',signal:controller.signal});
        if(!response.ok)throw new Error('OurAirports HTTP '+response.status);
        if(window.caches){try{const cache=await caches.open(RUNWAY_CACHE_NAME);await cache.put(url,response.clone());localStorage.setItem('sho1re1_ourairports_cache_time',String(Date.now()))}catch(_){}}
      }finally{clearTimeout(timer)}
    }
    const csv=await response.text();
    const records=parseCSV(csv);
    if(!records.length||!('airport_ident'in records[0])||!('le_latitude_deg'in records[0]))throw new Error('OurAirports runway dataset format is invalid');
    allAirportRunways=records.filter(r=>r.closed!=='1'&&r.airport_ident&&r.le_latitude_deg&&r.le_longitude_deg&&r.he_latitude_deg&&r.he_longitude_deg)
      .map(r=>({
        id:r.id,airportId:r.airport_ref,airportIdent:r.airport_ident,
        name:r.airport_ident+' · RWY '+(r.le_ident||'?')+'/'+(r.he_ident||'?'),
        ref:r.airport_ident,surface:r.surface||'',
        lengthFt:Number(r.length_ft)||0,
        points:[L.latLng(Number(r.le_latitude_deg),Number(r.le_longitude_deg)),L.latLng(Number(r.he_latitude_deg),Number(r.he_longitude_deg))]
      })).filter(r=>r.points.every(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)));
    if(!allAirportRunways.length)throw new Error('OurAirports contains no usable runway records');
    return allAirportRunways;
  }
  async function fetchAirportRoutes(center){
    const cacheKey='sho1re1_airportsapi_india_v1';
    let airports=null;
    try{
      const saved=localStorage.getItem(cacheKey);
      if(saved){
        const parsed=JSON.parse(saved);
        if(parsed&&Date.now()-parsed.savedAt<86400000&&Array.isArray(parsed.airports))airports=parsed.airports;
      }
    }catch(_){}
    if(!airports){
      const collected=[];
      let next=AIRPORTS_API_INDIA_URL,pages=0;
      while(next&&pages<40){
        const response=await fetch(next,{mode:'cors',cache:'no-store'});
        if(!response.ok)throw new Error('AirportsAPI HTTP '+response.status);
        const payload=await response.json();
        const records=Array.isArray(payload.data)?payload.data:[];
        records.forEach(record=>{
          const p=record.attributes||record;
          const type=String(p.type||'').toLowerCase();
          if(!['large_airport','medium_airport','small_airport'].includes(type))return;
          const ident=String(p.icao_code||p.gps_code||p.code||'').trim().toUpperCase();
          const lat=Number(p.latitude),lng=Number(p.longitude);
          if(!ident||!Number.isFinite(lat)||!Number.isFinite(lng))return;
          collected.push({ident,name:p.name||ident,lat,lng,type});
        });
        next=payload.links&&payload.links.next?payload.links.next:null;
        pages++;
      }
      if(!collected.length)throw new Error('AirportsAPI returned no usable Indian airports');
      airports=collected;
      try{localStorage.setItem(cacheKey,JSON.stringify({savedAt:Date.now(),airports}))}catch(_){}
    }
    return airports.filter(a=>mapRef.distance(center,L.latLng(a.lat,a.lng))<=RUNWAY_RADIUS);
  }
  async function fetchRunways(center,force=false){
    if(!force&&Date.now()-lastAirportFetch<30000&&runways.length)return runways;
    lastAirportFetch=Date.now();
    const [all,airports]=await Promise.all([loadAirportRunwayData(),fetchAirportRoutes(center)]);
    const byIdent=new Map();
    airports.forEach(a=>{byIdent.set(a.ident,a);});
    const found=all.filter(r=>byIdent.has(r.airportIdent)).map(r=>{
      const airport=byIdent.get(r.airportIdent);
      return {...r,airportName:airport.name,airportLat:airport.lat,airportLng:airport.lng};
    });
    if(!found.length)throw new Error('AirportsAPI found nearby airports, but no matching runway geometry was available');
    runways=found;
    if(airportLayer)mapRef.removeLayer(airportLayer);
    airportLayer=L.layerGroup();
    found.forEach(r=>{
      L.polyline(r.points,{color:'#17a7e8',weight:3,opacity:.7,dashArray:'7 8',interactive:false}).addTo(airportLayer);
    });
    airportLayer.addTo(mapRef);
    return found;
  }
  function ensureUI(){
    if(ui)return;
    ui=document.createElement('div');ui.id='sho1re1-plane-ui';ui.hidden=true;
    ui.innerHTML='<div id="sho1re1-plane-status">PREPARING AIRPORT</div><input id="sho1re1-plane-speed" type="number" min="0.1" step="any" value="360" aria-label="Flight speed in km/h"><div id="sho1re1-plane-actions"><button type="button" data-land>LAND AT AIRPORT</button></div><div id="sho1re1-plane-joy"><div id="sho1re1-plane-knob"></div></div><button id="sho1re1-plane-exit" type="button" aria-label="Exit plane">×</button>';
    document.body.appendChild(ui);status=ui.querySelector('#sho1re1-plane-status');
    const joy=ui.querySelector('#sho1re1-plane-joy'),knob=ui.querySelector('#sho1re1-plane-knob'),speed=ui.querySelector('#sho1re1-plane-speed');
    const actions=ui.querySelector('#sho1re1-plane-actions');
    speed.addEventListener('change',()=>{const v=Number(speed.value);if(Number.isFinite(v)&&v>0)speedKmh=v;else speed.value=String(speedKmh)});
    const move=e=>{if(!joystick.active)return;const r=joy.getBoundingClientRect(),max=r.width*.31;let dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),m=Math.hypot(dx,dy)||1;if(m>max){dx=dx/m*max;dy=dy/m*max}joystick.x=dx/max;joystick.y=dy/max;knob.style.left='calc(50% + '+dx+'px)';knob.style.top='calc(50% + '+dy+'px)'};
    joy.addEventListener('pointerdown',e=>{e.preventDefault();joystick.active=true;try{joy.setPointerCapture(e.pointerId)}catch(_){}move(e)});
    joy.addEventListener('pointermove',move);
    const end=()=>{joystick.active=false;joystick.x=joystick.y=0;knob.style.left='50%';knob.style.top='50%'};
    ['pointerup','pointercancel','lostpointercapture'].forEach(n=>joy.addEventListener(n,end));
    actions.querySelector('[data-land]').addEventListener('click',beginLanding);
    ui.querySelector('#sho1re1-plane-exit').addEventListener('click',stop);
  }
  function drawPlane(){
    if(!planeMarker){
      const html='<div class="sho1re1-plane-icon"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 2 29 19 44 28 44 33 29 29 27 43 33 46 33 49 24 46 15 49 15 46 21 43 19 29 4 33 4 28 19 19Z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg></div>';
      planeMarker=L.marker(point,{icon:L.divIcon({className:'',html,iconSize:[38,38],iconAnchor:[19,19]}),interactive:false,zIndexOffset:10000}).addTo(mapRef);
    }
    planeMarker.setLatLng(point);
    const el=planeMarker.getElement();if(el){const inner=el.querySelector('.sho1re1-plane-icon');if(inner)inner.style.transform='rotate('+heading+'deg)'}
  }
  function setRoute(points,kind){
    route=points.map(p=>L.latLng(p.lat,p.lng));routeIndex=0;
    if(routeLine)mapRef.removeLayer(routeLine);
    routeLine=L.polyline(route,{color:kind==='landing'?'#19a66a':'#078cff',weight:5,opacity:.9,dashArray:'9 7',interactive:false}).addTo(mapRef);
  }
  function followRoute(dt,metersPerSecond){
    if(route.length<2)return false;
    let remaining=metersPerSecond*dt;
    while(remaining>0&&routeIndex<route.length-1){
      const a=point,b=route[routeIndex+1],d=mapRef.distance(a,b);
      if(d<.5){routeIndex++;continue}
      if(remaining>=d){point=b;remaining-=d;routeIndex++}
      else{const t=remaining/d;point=L.latLng(a.lat+(b.lat-a.lat)*t,a.lng+(b.lng-a.lng)*t);remaining=0}
      heading=bearing(a,b);
    }
    return routeIndex>=route.length-1;
  }
  function runwayTakeoffPath(r,origin){
    const pts=r.points.slice();
    const first=pts[0],last=pts[pts.length-1];
    if(mapRef.distance(origin||point,first)>mapRef.distance(origin||point,last))pts.reverse();
    const start=pts[0],end=pts[pts.length-1],dir=bearing(start,end);
    const climb=destination(end,dir,4500);
    return {points:[...pts,climb],heading:dir};
  }
  async function beginTakeoff(){
    if(!active||stage!=='grounded'||!currentRunway)return;
    const path=runwayTakeoffPath(currentRunway);
    point=path.points[0];heading=path.heading;altitude=0;takeoffElapsed=0;
    setRoute(path.points,'takeoff');
    setStatus('HOLD JOYSTICK UP TO ACCELERATE · TAKEOFF WITHIN 15 SECONDS');
  }
  async function beginLanding(){
    if(!active||stage!=='free')return;
    setStatus('FINDING NEAREST AIRPORT RUNWAY…');
    try{
      const list=await fetchRunways(point,true),near=nearestRunway(point,list);
      if(!near)throw new Error('No mapped airport runway found');
      let pts=near.runway.points.slice();
      const first=pts[0],last=pts[pts.length-1];
      if(mapRef.distance(point,first)>mapRef.distance(point,last))pts.reverse();
      const threshold=pts[0],far=pts[pts.length-1],dir=bearing(threshold,far);
      const approach=destination(threshold,(dir+180)%360,5000);
      const mid=destination(threshold,(dir+180)%360,1800);
      currentRunway=near.runway;stage='landing';altitude=Math.max(500,altitude);
      point=destination(approach,dir,0);heading=dir;
      setRoute([approach,mid,threshold,...pts.slice(1)],'landing');
      point=approach;mapRef.panTo(point,{animate:false});
      setStatus('AIRPORT APPROACH LOCKED · ALIGNING WITH RUNWAY');
    }catch(err){setStatus(err.message||'NO AIRPORT RUNWAY AVAILABLE')}
  }
  async function start(){
    if(active)return;
    ensureUI();active=true;ui.hidden=false;stage='loading';setStatus('SEARCHING FOR NEAREST AIRPORT…');
    if(window.Sho1re1Drive&&window.Sho1re1Drive.isActive())window.Sho1re1Drive.stop();
    try{
      const center=mapRef.getCenter(),list=await fetchRunways(center,true),near=nearestRunway(center,list);
      if(!near)throw new Error('No mapped airport runway found within 150 km');
      currentRunway=near.runway;
      const path=runwayTakeoffPath(currentRunway,center);
      point=path.points[0];heading=path.heading;altitude=0;takeoffElapsed=0;speedKmh=360;
      ui.querySelector('#sho1re1-plane-speed').value=String(speedKmh);
      setRoute(path.points,'takeoff');stage='grounded';takeoffElapsed=0;
      drawPlane();mapRef.setView(point,Math.max(14,mapRef.getZoom()),{animate:false});
      setStatus('PARKED ON RUNWAY · HOLD JOYSTICK UP TO ACCELERATE');
      lastFrame=0;raf=requestAnimationFrame(frame);
    }catch(err){setStatus(err.message||'AIRPORT SEARCH FAILED');stage='error';}
  }
  function frame(now){
    if(!active)return;
    if(lastFrame&&now-lastFrame<1000/30){raf=requestAnimationFrame(frame);return}
    const dt=lastFrame?Math.min(.05,(now-lastFrame)/1000):0;lastFrame=now;
    if(stage==='grounded'){
      if(joystick.active&&joystick.y<-.35){
        takeoffElapsed+=dt;
        const runwaySpeed=Math.min(75,takeoffElapsed*9.5);
        const reachedRunwayEnd=followRoute(dt,runwaySpeed);
        const remaining=Math.max(0,15-takeoffElapsed);
        setStatus('TAKEOFF RUN · HOLD UP · '+remaining.toFixed(1)+'s');
        if(reachedRunwayEnd||takeoffElapsed>=14.5){
          stage='free';route=[];
          if(routeLine){mapRef.removeLayer(routeLine);routeLine=null}
          altitude=300;
          setStatus('AIRBORNE · FREE FLIGHT ENABLED');
        }
      }else if(takeoffElapsed===0){
        setStatus('PARKED ON RUNWAY · HOLD JOYSTICK UP TO ACCELERATE');
      }else{
        setStatus('TAKEOFF PAUSED · HOLD JOYSTICK UP TO CONTINUE');
      }
    }else if(stage==='landing'){
      if(followRoute(dt,Math.max(48,Math.min(85,speedKmh/3.6)))){
        stage='grounded';altitude=0;route=[];if(routeLine){mapRef.removeLayer(routeLine);routeLine=null}
        const takeoffPath=runwayTakeoffPath(currentRunway,point);
        point=takeoffPath.points[0];heading=takeoffPath.heading;setRoute(takeoffPath.points,'takeoff');
        takeoffElapsed=0;
        setStatus('LANDED · HOLD JOYSTICK UP TO START TAKEOFF');
      }
    }else if(stage==='free'){
      const turn=joystick.x;
      heading=(heading+turn*42*dt+360)%360;
      const forward=Math.max(.15,Math.min(1.8,1-joystick.y*.55));
      const m=speedKmh/3.6*forward*dt;
      point=destination(point,heading,m);
      altitude=Math.max(300,Math.min(12000,altitude+(-joystick.y)*85*dt));
    }
    if(point){drawPlane();mapRef.panTo(point,{animate:false})}
    raf=requestAnimationFrame(frame);
  }
  function stop(){
    if(!active)return;
    active=false;cancelAnimationFrame(raf);raf=0;lastFrame=0;stage='idle';joystick={x:0,y:0,active:false};
    if(planeMarker){mapRef.removeLayer(planeMarker);planeMarker=null}
    if(routeLine){mapRef.removeLayer(routeLine);routeLine=null}
    if(airportLayer){mapRef.removeLayer(airportLayer);airportLayer=null}
    if(ui)ui.hidden=true;
    if(window.Sho1re1Drive&&window.Sho1re1Drive.isActive&&window.Sho1re1Drive.isActive()===false){
      // Return to the normal map; the MAX Drive entry button remains available.
    }
  }
  window.Sho1re1Plane={start,stop,isActive:()=>active};
})();