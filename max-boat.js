/* Sho1re1 MAX free boat — OSM mapped sea and rivers only. */
(() => {
'use strict';
if(window.__sho1re1MaxBoatLoaded)return;
let mapRef;try{mapRef=map}catch(_){}if(!mapRef||!window.L)return;
window.__sho1re1MaxBoatLoaded=true;
const API=['https://ovp.dresel.systems/api-as/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass.private.coffee/api/interpreter','https://overpass-api.de/api/interpreter'],RADIUS=35000;
let active=false,loading=false,selecting=false,raf=0,last=0,marker=null,controls=null,input=null,point=null,heading=0,speed=35,rivers=[],coasts=[],lastMsg=0,riverGuide=null,lastGuideAt=0;
const style=document.createElement('style');
style.textContent='#sho1re1-drive-ui #sho1re1-boat-controls{position:absolute;left:16px;bottom:calc(110px + env(safe-area-inset-bottom));display:flex;gap:8px;pointer-events:auto;z-index:5}#sho1re1-drive-ui #sho1re1-boat-speed{width:112px;height:42px;padding:0 12px;border:1px solid rgba(0,0,0,.12);border-radius:14px;background:rgba(255,255,255,.97);color:#111;font:750 13px Inter,system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.14)}#sho1re1-drive-ui #sho1re1-boat-controls:before{content:"BOAT SPEED · KM/H";position:absolute;left:2px;bottom:48px;color:#fff;text-shadow:0 1px 5px #000;font:800 9px Inter,system-ui,sans-serif;letter-spacing:.08em}#sho1re1-drive-ui #sho1re1-boat-controls[hidden]{display:none}body.sho1re1-boat-mode #sho1re1-joy-base:before{content:"SAIL"}body.sho1re1-boat-mode #sho1re1-speed-gears,body.sho1re1-boat-mode #sho1re1-uturn{display:none!important}.sho1re1-boat-icon{width:42px;height:42px;display:grid;place-items:center;filter:drop-shadow(0 2px 4px rgba(0,0,0,.38))}.sho1re1-boat-icon svg{width:40px;height:40px}';
document.head.appendChild(style);
const rad=d=>d*Math.PI/180;
function bearing(a,b){const r=Math.PI/180,y=Math.sin((b.lng-a.lng)*r)*Math.cos(b.lat*r),x=Math.cos(a.lat*r)*Math.sin(b.lat*r)-Math.sin(a.lat*r)*Math.cos(b.lat*r)*Math.cos((b.lng-a.lng)*r);return(Math.atan2(y,x)*180/Math.PI+360)%360}
function dest(p,b,m){const R=6378137,br=rad(b),lat=rad(p.lat),lng=rad(p.lng),d=m/R,la=Math.asin(Math.sin(lat)*Math.cos(d)+Math.cos(lat)*Math.sin(d)*Math.cos(br)),ln=lng+Math.atan2(Math.sin(br)*Math.sin(d)*Math.cos(lat),Math.cos(d)-Math.sin(lat)*Math.sin(la));return L.latLng(la*180/Math.PI,ln*180/Math.PI)}
function proj(p,a,b){const c=Math.cos(rad(p.lat)),xy=q=>({x:(q.lng-p.lng)*111320*c,y:(q.lat-p.lat)*110540}),A=xy(a),B=xy(b),dx=B.x-A.x,dy=B.y-A.y,den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,-(A.x*dx+A.y*dy)/den)):0,x=A.x+t*dx,y=A.y+t*dy;return{point:L.latLng(p.lat+y/110540,p.lng+x/(111320*c)),distance:Math.hypot(x,y),side:dx*(-A.y)-dy*(-A.x),bearing:bearing(a,b)}}
function nearest(p,lines){let best=null;for(const line of lines)for(let i=1;i<line.length;i++){const v=proj(p,line[i-1],line[i]);if(!best||v.distance<best.distance)best=v}return best}
function water(p){const r=nearest(p,rivers);if(r&&r.distance<170)return true;const c=nearest(p,coasts);return!!(c&&c.side<0)}
async function load(center){
 const key='sho1re1_boat_water_v4_'+center.lat.toFixed(2)+'_'+center.lng.toFixed(2);
 try{const v=JSON.parse(localStorage.getItem(key)||'null');if(v&&Date.now()-v.t<21600000&&Array.isArray(v.e))return v.e}catch(_){}
 const dy=RADIUS/110540,dx=RADIUS/(111320*Math.max(.15,Math.cos(rad(center.lat)))),south=center.lat-dy,west=center.lng-dx,north=center.lat+dy,east=center.lng+dx;
 const q='[out:json][timeout:22];(way('+south+','+west+','+north+','+east+')["waterway"="river"];way('+south+','+west+','+north+','+east+')["natural"="coastline"];);out geom;';
 let err;
 for(const url of API){
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),26000);
  try{
   const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:'data='+encodeURIComponent(q),signal:ctl.signal,cache:'no-store'});
   if(!res.ok)throw Error('Water map HTTP '+res.status);
   const data=await res.json();
   if(!Array.isArray(data.elements))throw Error('Invalid water map response');
   try{localStorage.setItem(key,JSON.stringify({t:Date.now(),e:data.elements}))}catch(_){}
   return data.elements;
  }catch(e){err=e}finally{clearTimeout(timer)}
 }
 throw Error('Water map unavailable: '+(err&&err.message?err.message:'all map servers failed'));
}
function parse(elements){rivers=[];coasts=[];for(const e of elements){if(e.type!=='way'||!Array.isArray(e.geometry)||e.geometry.length<2)continue;const pts=e.geometry.map(p=>L.latLng(+p.lat,+p.lon)),t=e.tags||{};if(t.natural==='coastline')coasts.push(pts);else if(t.waterway==='river')rivers.push(pts)}}
function spawn(center){
 let best=null;const add=(p,kind)=>{if(!p||!water(p))return;const d=mapRef.distance(center,p);if(!best||d<best.d)best={p,d,kind}};
 const r=nearest(center,rivers);if(r&&r.distance<RADIUS)add(r.point,'RIVER');
 const c=nearest(center,coasts);if(c&&c.distance<RADIUS)add(dest(c.point,(c.bearing+90)%360,45),'SEA');
 return best;
}
function status(s){const d=window.Sho1re1Drive;if(d&&d.setStatus)d.setStatus(s)}
function ui(){if(controls)return;const d=window.Sho1re1Drive,host=d&&d.getUI&&d.getUI();if(!host)throw Error('Start MAX Drive first');controls=document.createElement('div');controls.id='sho1re1-boat-controls';controls.hidden=true;controls.innerHTML='<input id="sho1re1-boat-speed" type="number" min="0.1" step="any" value="35" aria-label="Boat speed in kilometres per hour">';host.appendChild(controls);input=controls.querySelector('input');input.addEventListener('change',()=>{const v=+input.value;if(Number.isFinite(v)&&v>0)speed=v;else input.value=speed})}
function updateRiverGuide(now){
 if(now-lastGuideAt<700)return;lastGuideAt=now;
 let best=null;
 for(const line of rivers)for(let i=1;i<line.length;i++){
  const v=proj(point,line[i-1],line[i]);
  if(!best||v.distance<best.distance)best={...v,line,index:i};
 }
 let coords=[];
 if(best&&best.distance<260){
  const forward=((best.bearing-heading+540)%360)-180;
  const dir=Math.abs(forward)<=90?1:-1;
  coords.push([best.point.lat,best.point.lng]);
  let walked=0,idx=dir===1?best.index:best.index-1;
  while(idx>=0&&idx<best.line.length&&walked<1100){
   const p=best.line[idx];coords.push([p.lat,p.lng]);
   if(coords.length>1)walked+=mapRef.distance(coords[coords.length-2],coords[coords.length-1]);
   idx+=dir;
  }
 }
 if(coords.length>1){
  if(!riverGuide)riverGuide=L.polyline(coords,{color:'#65e7ff',weight:9,opacity:.28,lineCap:'round',lineJoin:'round',interactive:false}).addTo(mapRef);
  riverGuide.setLatLngs(coords);riverGuide.setStyle({opacity:.34});
  riverGuide.bringToFront();
 }else if(riverGuide){mapRef.removeLayer(riverGuide);riverGuide=null}
}
function draw(){if(!marker){const html='<div class="sho1re1-boat-icon"><svg viewBox="0 0 48 48"><path d="M7 27h34l-5 10H15z" fill="#111" stroke="#fff" stroke-width="1.8"/><path d="M13 25 17 17h14l5 8" fill="#e9f5ff" stroke="#111" stroke-width="1.7"/><path d="M24 5v12M18 17h12" stroke="#111" stroke-width="2"/><path d="M5 41q5-3 10 0t10 0 10 0 8 0" fill="none" stroke="#168bd2" stroke-width="2"/></svg></div>';marker=L.marker(point,{icon:L.divIcon({className:'',html,iconSize:[42,42],iconAnchor:[21,21]}),interactive:false,zIndexOffset:15000}).addTo(mapRef)}if(!mapRef.hasLayer(marker))marker.addTo(mapRef);marker.setLatLng(point);marker.setZIndexOffset(15000);const el=marker.getElement(),inner=el&&el.querySelector('.sho1re1-boat-icon');if(inner)inner.style.transform='rotate('+heading+'deg)'}
function turn(target,limit){const d=((target-heading+540)%360)-180;heading=(heading+Math.max(-limit,Math.min(limit,d))+360)%360}
function removePlacement(){if(selecting){mapRef.off('click',placeBoat);selecting=false}}
function placeBoat(event){
 if(!selecting||!event||!event.latlng)return;
 const target=L.latLng(event.latlng.lat,event.latlng.lng);
 if(!water(target)){status('NOT VALID WATER · TAP THE SEA OR A RIVER, NOT A LAKE');return}
 removePlacement();point=target;const r=nearest(point,rivers),c=nearest(point,coasts);heading=r&&r.distance<170?r.bearing:c&&c.distance<500?(c.bearing+90)%360:0;
 speed=35;input.value='35';active=true;controls.hidden=false;document.body.classList.add('sho1re1-boat-mode');if(window.Sho1re1Drive&&window.Sho1re1Drive.setVehicleMode)window.Sho1re1Drive.setVehicleMode('boat');draw();mapRef.setView(point,Math.max(14,mapRef.getZoom()),{animate:false});status('BOAT SPAWNED AT YOUR SELECTED '+(r&&r.distance<170?'RIVER':'SEA')+' LOCATION · HOLD JOYSTICK UP TO SAIL');last=0;raf=requestAnimationFrame(frame);
}
function start(){
 if(active||loading||selecting)return;const d=window.Sho1re1Drive;if(!d||!d.isActive||!d.isActive()){status('START MAX DRIVE FIRST');return}
 if(window.Sho1re1Plane&&window.Sho1re1Plane.isActive&&window.Sho1re1Plane.isActive()&&window.Sho1re1Plane.stop()===false){status('LAND THE PLANE BEFORE SWITCHING TO THE BOAT');return}
 if(window.Sho1re1Train&&window.Sho1re1Train.isActive&&window.Sho1re1Train.isActive())window.Sho1re1Train.stop();
 ui();loading=true;status('LOADING SEA & RIVER MAP…');const center=mapRef.getCenter();
 load(center).then(data=>{if(!loading)return;parse(data);if(!rivers.length&&!coasts.length)throw Error('No mapped sea or river data found nearby');loading=false;selecting=true;mapRef.on('click',placeBoat);status('TAP YOUR CHOSEN SEA OR RIVER LOCATION TO SPAWN THE BOAT · LAKES NOT ALLOWED')}).catch(e=>{loading=false;status(e.message||'WATER MAP SEARCH FAILED')});
}
function frame(now){if(!active)return;if(last&&now-last<1000/30){raf=requestAnimationFrame(frame);return}const dt=last?Math.min(.05,(now-last)/1000):0;last=now;const d=window.Sho1re1Drive,j=d&&d.getJoystick?d.getJoystick():{x:0,y:0,active:false};if(j.active){const throttle=Math.max(0,Math.min(1,-j.y));if(throttle>.05){const r=nearest(point,rivers);if(r&&r.distance<115){const diff=((r.bearing-heading+540)%360)-180,tangent=Math.abs(diff)<90?r.bearing:(r.bearing+180)%360;turn((tangent+j.x*38+360)%360,95*dt)}else heading=(heading+j.x*58*dt+360)%360;const next=dest(point,heading,speed/3.6*throttle*dt);if(water(next)){point=next;if(now-lastMsg>2500){status(r&&r.distance<115?'CONNECTED RIVER · SAILING':'OPEN WATER · SAILING');lastMsg=now}}else if(now-lastMsg>1200){status('WATER EDGE · TURN BACK TOWARD OPEN WATER');lastMsg=now}}else if(Math.abs(j.x)>.08)heading=(heading+j.x*58*dt+360)%360}updateRiverGuide(now);draw();mapRef.panTo(point,{animate:false});raf=requestAnimationFrame(frame)}
function stop(){removePlacement();if(loading){loading=false;status('BOAT SEARCH CANCELLED')}if(!active){if(controls)controls.hidden=true;return true}active=false;cancelAnimationFrame(raf);raf=0;last=0;if(marker){mapRef.removeLayer(marker);marker=null}if(riverGuide){mapRef.removeLayer(riverGuide);riverGuide=null}if(controls)controls.hidden=true;document.body.classList.remove('sho1re1-boat-mode');if(window.Sho1re1Drive&&window.Sho1re1Drive.setVehicleMode)window.Sho1re1Drive.setVehicleMode('car');return true}
window.Sho1re1Boat={start,stop,isActive:()=>active||loading,getMarker:()=>marker};
})();