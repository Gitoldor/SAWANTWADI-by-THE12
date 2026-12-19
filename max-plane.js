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
  let active = false, raf = 0, lastFrame = 0, planeMarker = null, landPromptMarker = null;
  let hasTakenOff = false, hasLanded = false, lastProximityCheck = 0, landingRequestBusy = false;
  let airportLayer = null, routeLine = null, controls = null, speedInput = null, landButton = null;
  let runways = [], currentRunway = null, route = [], routeIndex = 0;
  let stage = 'idle', point = null, heading = 0, speedKmh = 360, altitude = 0, takeoffElapsed = 0, landingDeadline = 0;
  let backgroundStartedAt = 0;
  let joystick = {x:0,y:0,active:false}, lastAirportFetch = 0, runwayFetchPromise = null;

  const css = document.createElement('style');
  css.textContent = `
    #sho1re1-drive-ui #sho1re1-plane-controls{position:absolute;left:16px;bottom:calc(110px + env(safe-area-inset-bottom));display:flex;align-items:center;gap:8px;pointer-events:auto;z-index:5}
    #sho1re1-drive-ui #sho1re1-plane-speed{box-sizing:border-box;width:112px;height:42px;padding:0 12px;border:1px solid rgba(0,0,0,.12);border-radius:14px;background:rgba(255,255,255,.97);color:#111;font:750 13px Inter,system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.14);pointer-events:auto}
    #sho1re1-drive-ui #sho1re1-plane-controls:before{content:'FLIGHT SPEED · KM/H';position:absolute;left:2px;bottom:48px;color:#fff;text-shadow:0 1px 5px #000;font:800 9px Inter,system-ui,sans-serif;letter-spacing:.08em;white-space:nowrap;pointer-events:none}
    #sho1re1-drive-ui #sho1re1-plane-controls[hidden]{display:none}
    .sho1re1-plane-land-prompt{width:108px;height:34px;border:1px solid rgba(0,0,0,.12);border-radius:999px;background:rgba(255,255,255,.98);color:#111;font:850 10px Inter,system-ui,sans-serif;letter-spacing:.04em;box-shadow:0 6px 20px rgba(0,0,0,.28);pointer-events:auto;cursor:pointer}
    body.sho1re1-plane-mode #sho1re1-joy-base:before{content:'FLY'}
    body.sho1re1-plane-mode #sho1re1-speed-gears,body.sho1re1-plane-mode #sho1re1-uturn{display:none!important}
    .sho1re1-plane-icon{width:38px;height:38px;display:grid;place-items:center;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));transform-origin:50% 50%}
    .sho1re1-plane-icon svg{width:34px;height:34px;overflow:visible}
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
    const world=window.Sho1re1World;
    if(world&&world.distanceToSegment)return world.distanceToSegment(p,a,b);
    const cos=Math.cos(rad(p.lat)),xy=q=>({x:(q.lng-p.lng)*111320*cos,y:(q.lat-p.lat)*110540});
    const A=xy(a),B=xy(b),dx=B.x-A.x,dy=B.y-A.y,den=dx*dx+dy*dy;
    const t=den?Math.max(0,Math.min(1,-(A.x*dx+A.y*dy)/den)):0;
    return Math.hypot(A.x+t*dx,A.y+t*dy);
  }
  function worldDistance(a,b){
    const world=window.Sho1re1World;
    return world&&world.distance?world.distance(a,b):mapRef.distance(a,b);
  }
  function visualPoint(p){
    const world=window.Sho1re1World;
    return world&&world.nearestCopy?world.nearestCopy(p):p;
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
  function setStatus(s){const drive=window.Sho1re1Drive;if(drive&&drive.setStatus)drive.setStatus(s)}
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
    return airports.filter(a=>worldDistance(center,L.latLng(a.lat,a.lng))<=RUNWAY_RADIUS);
  }
  async function fetchRunways(center,force=false){
    if(!force&&Date.now()-lastAirportFetch<30000&&runways.length)return runways;
    if(runwayFetchPromise)return runwayFetchPromise;
    lastAirportFetch=Date.now();

    // Multiple plane/airport actions can request the same dataset at once.
    // Share one in-flight fetch rather than duplicating dozens of pagination calls.
    runwayFetchPromise=(async function(){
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
        L.polyline(window.Sho1re1World?window.Sho1re1World.unwrapPath(r.points):r.points,{color:'#17a7e8',weight:3,opacity:.7,dashArray:'7 8',interactive:false}).addTo(airportLayer);
      });
      airportLayer.addTo(mapRef);
      return found;
    })();

    try {
      return await runwayFetchPromise;
    } finally {
      runwayFetchPromise=null;
    }
  }
  function ensureUI(){
    if(controls)return;
    const drive=window.Sho1re1Drive;
    const host=drive&&drive.getUI?drive.getUI():document.querySelector('#sho1re1-drive-ui');
    if(!host)throw new Error('Start MAX Drive before selecting the plane');
    controls=document.createElement('div');controls.id='sho1re1-plane-controls';controls.hidden=true;
    controls.innerHTML='<input id="sho1re1-plane-speed" type="number" min="0.1" step="any" value="360" aria-label="Flight speed in km/h">';
    host.appendChild(controls);
    speedInput=controls.querySelector('#sho1re1-plane-speed');landButton=null;
    speedInput.addEventListener('change',()=>{const v=Number(speedInput.value);if(Number.isFinite(v)&&v>0)speedKmh=v;else speedInput.value=String(speedKmh)});
  }
  function drawPlane(){
    if(!planeMarker){
      const html='<div class="sho1re1-plane-icon"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 2 29 19 44 28 44 33 29 29 27 43 33 46 33 49 24 46 15 49 15 46 21 43 19 29 4 33 4 28 19 19Z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg></div>';
      planeMarker=L.marker(visualPoint(point),{icon:L.divIcon({className:'',html,iconSize:[38,38],iconAnchor:[19,19]}),interactive:false,zIndexOffset:15000}).addTo(mapRef);
    }
    if(!mapRef.hasLayer(planeMarker))planeMarker.addTo(mapRef);
    planeMarker.setZIndexOffset(15000);
    planeMarker.setOpacity(1);
    planeMarker.setLatLng(visualPoint(point));
    const el=planeMarker.getElement();if(el){const inner=el.querySelector('.sho1re1-plane-icon');if(inner)inner.style.transform='rotate('+heading+'deg)'}
  }
  function setRoute(points,kind){
    route=window.Sho1re1World?window.Sho1re1World.unwrapPath(points):points.map(p=>L.latLng(p.lat,p.lng));routeIndex=0;
    if(routeLine)mapRef.removeLayer(routeLine);
    routeLine=L.polyline(route,{color:kind==='landing'?'#19a66a':'#078cff',weight:5,opacity:.9,dashArray:'9 7',interactive:false}).addTo(mapRef);
  }
  function followRoute(dt,metersPerSecond){
    if(route.length<2)return false;
    let remaining=metersPerSecond*dt;
    while(remaining>0&&routeIndex<route.length-1){
      const a=point,b=route[routeIndex+1],d=worldDistance(a,b);
      if(d<.5){routeIndex++;continue}
      if(remaining>=d){point=b;remaining-=d;routeIndex++}
      else{const t=remaining/d;point=L.latLng(a.lat+(b.lat-a.lat)*t,a.lng+(b.lng-a.lng)*t);remaining=0}
      heading=bearing(a,b);
    }
    return routeIndex>=route.length-1;
  }
  function remainingRouteDistance(){
    if(route.length<2||routeIndex>=route.length-1)return 0;
    let distance=worldDistance(point,route[routeIndex+1]);
    for(let i=routeIndex+1;i<route.length-1;i++)distance+=worldDistance(route[i],route[i+1]);
    return distance;
  }
  function runwayTakeoffPath(r,origin){
    const pts=r.points.slice();
    const first=pts[0],last=pts[pts.length-1];
    if(worldDistance(origin||point,first)>worldDistance(origin||point,last))pts.reverse();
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
    if(!active||stage!=='free'||landingRequestBusy)return;
    landingRequestBusy=true;
    setStatus('CHECKING NEAREST AIRPORT RUNWAY…');
    try{
      const list=await fetchRunways(point,true),near=nearestRunway(point,list);
      if(!near)throw new Error('No mapped airport runway found');
      if(near.distance>1000)throw new Error('FLY CLOSER TO AN AIRPORT · LANDING PROMPT APPEARS WITHIN 1 KM');
      if(landPromptMarker){mapRef.removeLayer(landPromptMarker);landPromptMarker=null}
      let pts=near.runway.points.slice();
      const first=pts[0],last=pts[pts.length-1];
      if(worldDistance(point,first)>worldDistance(point,last))pts.reverse();
      const threshold=pts[0],far=pts[pts.length-1],dir=bearing(threshold,far);
      const approach=destination(threshold,(dir+180)%360,5000);
      const mid=destination(threshold,(dir+180)%360,1800);
      currentRunway=near.runway;stage='landing';altitude=Math.max(500,altitude);
      point=destination(approach,dir,0);heading=dir;
      setRoute([approach,mid,threshold,...pts.slice(1)],'landing');
      point=approach;landingDeadline=performance.now()+15000;mapRef.panTo(visualPoint(point),{animate:false});
      setStatus('AIRPORT APPROACH LOCKED · ALIGNING WITH RUNWAY');
    }catch(err){setStatus(err.message||'NO AIRPORT RUNWAY AVAILABLE')}
    finally{landingRequestBusy=false}
  }
  async function start(){
    if(active)return;
    const drive=window.Sho1re1Drive;
    if(!drive||!drive.isActive||!drive.isActive()){setStatus('START MAX DRIVE FIRST');return}

    ensureUI();active=true;hasTakenOff=false;hasLanded=false;lastProximityCheck=0;landingRequestBusy=false;controls.hidden=false;document.body.classList.add('sho1re1-plane-mode');stage='loading';setStatus('SEARCHING FOR NEAREST AIRPORT…');
    try{
      const rawCenter=mapRef.getCenter(),center=window.Sho1re1World?window.Sho1re1World.canonical(rawCenter):rawCenter,list=await fetchRunways(center,true),near=nearestRunway(center,list);
      if(!near)throw new Error('No mapped airport runway found within 150 km');
      currentRunway=near.runway;
      const path=runwayTakeoffPath(currentRunway,center);
      point=path.points[0];heading=path.heading;altitude=0;takeoffElapsed=0;speedKmh=360;
      speedInput.value=String(speedKmh);
      setRoute(path.points,'takeoff');stage='grounded';takeoffElapsed=0;
      drawPlane();if(window.Sho1re1Drive&&window.Sho1re1Drive.setVehicleMode)window.Sho1re1Drive.setVehicleMode('plane');mapRef.setView(visualPoint(point),Math.max(14,mapRef.getZoom()),{animate:false});
      setStatus('PARKED ON RUNWAY · HOLD JOYSTICK UP TO ACCELERATE');
      lastFrame=0;raf=requestAnimationFrame(frame);
    }catch(err){setStatus(err.message||'AIRPORT SEARCH FAILED');stage='error';}
  }
  async function refreshLandingPrompt(){
    if(!active||stage!=='free'||landingRequestBusy)return;
    try{
      const list=await fetchRunways(point,true),near=nearestRunway(point,list);
      if(!active||stage!=='free')return;
      if(near&&near.distance<=1000){
        if(!landPromptMarker){
          const html='<button type="button" class="sho1re1-plane-land-prompt">LAND AT AIRPORT</button>';
          landPromptMarker=L.marker(visualPoint(point),{icon:L.divIcon({className:'',html,iconSize:[108,34],iconAnchor:[54,58]}),interactive:true,zIndexOffset:12000}).addTo(mapRef);
          landPromptMarker.on('click',e=>{if(e.originalEvent){e.originalEvent.preventDefault();e.originalEvent.stopPropagation()}beginLanding()});
        }else landPromptMarker.setLatLng(visualPoint(point));
        setStatus('AIRPORT NEARBY · LAND BUTTON ABOVE PLANE');
      }else if(landPromptMarker){mapRef.removeLayer(landPromptMarker);landPromptMarker=null}
    }catch(_){
      if(landPromptMarker){mapRef.removeLayer(landPromptMarker);landPromptMarker=null}
    }
  }
  function frame(now){
    if(!active)return;
    if(document.hidden){raf=0;lastFrame=0;return;}
    if(lastFrame&&now-lastFrame<1000/30){raf=requestAnimationFrame(frame);return}
    const dt=lastFrame?Math.min(.05,(now-lastFrame)/1000):0;lastFrame=now;
    if(stage==='grounded'){
      const drive=window.Sho1re1Drive,joystick=drive&&drive.getJoystick?drive.getJoystick():{x:0,y:0,active:false};
      if(joystick.active&&joystick.y<-.35){
        takeoffElapsed+=dt;
        const runwaySpeed=Math.min(75,takeoffElapsed*9.5);
        const reachedRunwayEnd=followRoute(dt,runwaySpeed);
        const remaining=Math.max(0,15-takeoffElapsed);
        setStatus('TAKEOFF RUN · HOLD UP · '+remaining.toFixed(1)+'s');
        if(reachedRunwayEnd||takeoffElapsed>=14.5){
          hasLanded=false;
          stage='free';route=[];
          if(routeLine){mapRef.removeLayer(routeLine);routeLine=null}
          altitude=300;
          hasTakenOff=true;
          setStatus('AIRBORNE · FREE FLIGHT ENABLED');
        }
      }else if(takeoffElapsed===0){
        setStatus('PARKED ON RUNWAY · HOLD JOYSTICK UP TO ACCELERATE');
      }else{
        setStatus('TAKEOFF PAUSED · HOLD JOYSTICK UP TO CONTINUE');
      }
    }else if(stage==='landing'){
      const remainingMs=landingDeadline-performance.now();
      const remainingMeters=remainingRouteDistance();
      const landingSpeed=remainingMs<=0?remainingMeters/Math.max(dt,.001):remainingMeters/Math.max(.001,remainingMs/1000);
      if(followRoute(dt,landingSpeed)){
        landingDeadline=0;
        stage='grounded';altitude=0;hasLanded=true;route=[];if(routeLine){mapRef.removeLayer(routeLine);routeLine=null}
        const takeoffPath=runwayTakeoffPath(currentRunway,point);
        point=takeoffPath.points[0];heading=takeoffPath.heading;setRoute(takeoffPath.points,'takeoff');
        takeoffElapsed=0;
        setStatus('LANDED · HOLD JOYSTICK UP TO START TAKEOFF');
      }
    }else if(stage==='free'){
      if(now-lastProximityCheck>12000){lastProximityCheck=now;refreshLandingPrompt()}
      const drive=window.Sho1re1Drive,joystick=drive&&drive.getJoystick?drive.getJoystick():{x:0,y:0,active:false};
      const turn=joystick.x;
      heading=(heading+turn*42*dt+360)%360;
      const forward=Math.max(.15,Math.min(1.8,1-joystick.y*.55));
      const m=speedKmh/3.6*forward*dt;
      point=window.Sho1re1World?window.Sho1re1World.move(point,heading,m):destination(point,heading,m);
      altitude=Math.max(300,Math.min(12000,altitude+(-joystick.y)*85*dt));
    }
    if(point){drawPlane();if(landPromptMarker)landPromptMarker.setLatLng(visualPoint(point));mapRef.panTo(visualPoint(point),{animate:false})}
    raf=requestAnimationFrame(frame);
  }
  function takeDown(respawnAt){
    if(!active||!point)return false;
    const ownPoint=window.Sho1re1World?window.Sho1re1World.canonical(point):point;
    const downPoint=respawnAt&&Number.isFinite(Number(respawnAt.lat))&&Number.isFinite(Number(respawnAt.lng))?{lat:Number(respawnAt.lat),lng:Number(respawnAt.lng)}:ownPoint;
    const downHeading=respawnAt&&Number.isFinite(Number(respawnAt.heading))?Number(respawnAt.heading):heading;
    active=false;cancelAnimationFrame(raf);raf=0;lastFrame=0;stage='shot-down';
    if(planeMarker){mapRef.removeLayer(planeMarker);planeMarker=null}
    if(landPromptMarker){mapRef.removeLayer(landPromptMarker);landPromptMarker=null}
    if(routeLine){mapRef.removeLayer(routeLine);routeLine=null}
    if(airportLayer){mapRef.removeLayer(airportLayer);airportLayer=null}
    if(controls){controls.hidden=true;controls.remove();controls=null;speedInput=null;landButton=null}
    document.body.classList.remove('sho1re1-plane-mode');
    const drive=window.Sho1re1Drive;
    if(drive&&drive.respawnOnFoot)drive.respawnOnFoot(downPoint.lat,downPoint.lng,downHeading);
    return true;
  }
  function stop(){
    if(!active)return true;
    if(hasTakenOff&&!hasLanded){setStatus('LAND AT AN AIRPORT BEFORE EXITING THE PLANE');return false;}
    active=false;cancelAnimationFrame(raf);raf=0;lastFrame=0;stage='idle';joystick={x:0,y:0,active:false};
    if(planeMarker){mapRef.removeLayer(planeMarker);planeMarker=null}
    if(landPromptMarker){mapRef.removeLayer(landPromptMarker);landPromptMarker=null}
    if(routeLine){mapRef.removeLayer(routeLine);routeLine=null}
    if(airportLayer){mapRef.removeLayer(airportLayer);airportLayer=null}
    if(controls){controls.hidden=true;controls.remove();controls=null;speedInput=null;landButton=null}
    document.body.classList.remove('sho1re1-plane-mode');
    if(window.Sho1re1Drive&&window.Sho1re1Drive.setVehicleMode)window.Sho1re1Drive.setVehicleMode('car');
    return true;
  }
  function handleBackgroundVisibility(){
    if(document.hidden){
      if(!backgroundStartedAt)backgroundStartedAt=performance.now();
      if(raf)cancelAnimationFrame(raf);
      raf=0;
      lastFrame=0;
      return;
    }
    if(backgroundStartedAt){
      const pausedFor=Math.max(0,performance.now()-backgroundStartedAt);
      if(landingDeadline>0)landingDeadline+=pausedFor;
      backgroundStartedAt=0;
    }
    lastFrame=0;
    if(active&&!raf)raf=requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange',handleBackgroundVisibility,{passive:true});
  window.addEventListener('pageshow',handleBackgroundVisibility,{passive:true});

  window.Sho1re1Plane={start,stop,takeDown,isActive:()=>active,canExit:()=>!active||!hasTakenOff||hasLanded,getMarker:()=>planeMarker,getMultiplayerState:()=>{const p=point&&window.Sho1re1World?window.Sho1re1World.canonical(point):point;return {lat:p&&p.lat,lng:p&&p.lng,heading,speed:speedKmh,vehicle:"plane",mode:stage||"flight"}}};
})();