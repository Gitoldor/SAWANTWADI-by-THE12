/* Sho1re1 MAX free boat — OSM mapped sea, rivers and lakes. */
(() => {
'use strict';
if(window.__sho1re1MaxBoatLoaded)return;
let mapRef;try{mapRef=map}catch(_){}if(!mapRef||!window.L)return;
window.__sho1re1MaxBoatLoaded=true;
const API=['https://ovp.dresel.systems/api-as/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass.private.coffee/api/interpreter','https://overpass-api.de/api/interpreter'],RADIUS=35000;
let active=false,loading=false,raf=0,last=0,marker=null,controls=null,input=null,point=null,heading=0,speed=35,polygons=[],rivers=[],coasts=[],lastMsg=0;
const style=document.createElement('style');
style.textContent='#sho1re1-drive-ui #sho1re1-boat-controls{position:absolute;left:16px;bottom:calc(110px + env(safe-area-inset-bottom));display:flex;gap:8px;pointer-events:auto;z-index:5}#sho1re1-drive-ui #sho1re1-boat-speed{width:112px;height:42px;padding:0 12px;border:1px solid rgba(0,0,0,.12);border-radius:14px;background:rgba(255,255,255,.97);color:#111;font:750 13px Inter,system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.14)}#sho1re1-drive-ui #sho1re1-boat-controls:before{content:"BOAT SPEED · KM/H";position:absolute;left:2px;bottom:48px;color:#fff;text-shadow:0 1px 5px #000;font:800 9px Inter,system-ui,sans-serif;letter-spacing:.08em}#sho1re1-drive-ui #sho1re1-boat-controls[hidden]{display:none}body.sho1re1-boat-mode #sho1re1-joy-base:before{content:"SAIL"}body.sho1re1-boat-mode #sho1re1-speed-gears,body.sho1re1-boat-mode #sho1re1-uturn{display:none!important}.sho1re1-boat-icon{width:42px;height:42px;display:grid;place-items:center;filter:drop-shadow(0 2px 4px rgba(0,0,0,.38))}.sho1re1-boat-icon svg{width:40px;height:40px}';
document.head.appendChild(style);
const rad=d=>d*Math.PI/180;
function bearing(a,b){const r=Math.PI/180,y=Math.sin((b.lng-a.lng)*r)*Math.cos(b.lat*r),x=Math.cos(a.lat*r)*Math.sin(b.lat*r)-Math.sin(a.lat*r)*Math.cos(b.lat*r)*Math.cos((b.lng-a.lng)*r);return(Math.atan2(y,x)*180/Math.PI+360)%360}
function dest(p,b,m){const R=6378137,br=rad(b),lat=rad(p.lat),lng=rad(p.lng),d=m/R,la=Math.asin(Math.sin(lat)*Math.cos(d)+Math.cos(lat)*Math.sin(d)*Math.cos(br)),ln=lng+Math.atan2(Math.sin(br)*Math.sin(d)*Math.cos(lat),Math.cos(d)-Math.sin(lat)*Math.sin(la));return L.latLng(la*180/Math.PI,ln*180/Math.PI)}
function proj(p,a,b){const c=Math.cos(rad(p.lat)),xy=q=>({x:(q.lng-p.lng)*111320*c,y:(q.lat-p.lat)*110540}),A=xy(a),B=xy(b),dx=B.x-A.x,dy=B.y-A.y,den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,-(A.x*dx+A.y*dy)/den)):0,x=A.x+t*dx,y=A.y+t*dy;return{point:L.latLng(p.lat+y/110540,p.lng+x/(111320*c)),distance:Math.hypot(x,y),side:dx*(-A.y)-dy*(-A.x),bearing:bearing(a,b)}}
function nearest(p,lines){let best=null;for(const line of lines)for(let i=1;i<line.length;i++){const v=proj(p,line[i-1],line[i]);if(!best||v.distance<best.distance)best=v}return best}
function inside(p,poly){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.lat>p.lat)!==(b.lat>p.lat)&&p.lng<(b.lng-a.lng)*(p.lat-a.lat)/(b.lat-a.lat)+a.lng)yes=!yes}return yes}
function water(p){if(polygons.some(x=>inside(p,x)))return true;const r=nearest(p,rivers);if(r&&r.distance<170)return true;const c=nearest(p,coasts);return!!(c&&c.side<0)}
async function load(center){
 const key='sho1re1_boat_water_v2_'+center.lat.toFixed(2)+'_'+center.lng.toFixed(2);
 try{const v=JSON.parse(localStorage.getItem(key)||'null');if(v&&Date.now()-v.t<21600000&&Array.isArray(v.e))return v.e}catch(_){}
 const dy=RADIUS/110540,dx=RADIUS/(111320*Math.max(.15,Math.cos(rad(center.lat)))),south=center.lat-dy,west=center.lng-dx,north=center.lat+dy,east=center.lng+dx;
 const q='[out:json][timeout:22];(way('+south+','+west+','+north+','+east+')["natural"="water"];way('+south+','+west+','+north+','+east+')["waterway"="riverbank"];way('+south+','+west+','+north+','+east+')["waterway"~"^(river|canal|stream|tidal_channel)$"];way('+south+','+west+','+north+','+east+')["natural"="coastline"];);out geom;';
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
function parse(elements){polygons=[];rivers=[];coasts=[];for(const e of elements){if(e.type!=='way'||!Array.isArray(e.geometry)||e.geometry.length<2)continue;const pts=e.geometry.map(p=>L.latLng(+p.lat,+p.lon)),t=e.tags||{};if((t.natural==='water'||t.waterway==='riverbank')&&pts.length>3&&mapRef.distance(pts[0],pts[pts.length-1])<30)polygons.push(pts);else if(t.natural==='coastline')coasts.push(pts);else if(['river','canal','stream','tidal_channel'].includes(t.waterway))rivers.push(pts)}}
function spawn(center){
 let best=null;const add=(p,kind)=>{if(!p||!water(p))return;const d=mapRef.distance(center,p);if(!best||d<best.d)best={p,d,kind}};
 for(const poly of polygons){if(inside(center,poly)){add(center,'WATER BODY');continue}let edge=null;for(let i=1;i<poly.length;i++){const v=proj(center,poly[i-1],poly[i]);if(!edge||v.distance<edge.distance)edge=v}if(edge){const c=L.latLng(poly.reduce((a,p)=>a+p.lat,0)/poly.length,poly.reduce((a,p)=>a+p.lng,0)/poly.length),dist=Math.max(30,mapRef.distance(edge.point,c));for(let m=20;m<=220;m+=20){const f=Math.min(1,m/dist),p=L.latLng(edge.point.lat+(c.lat-edge.point.lat)*f,edge.point.lng+(c.lng-edge.point.lng)*f);if(inside(p,poly)){add(p,'WATER BODY');break}}}}
 const r=nearest(center,rivers);if(r&&r.distance<RADIUS)add(r.point,'RIVER / CANAL');
 const c=nearest(center,coasts);if(c&&c.distance<RADIUS)add(dest(c.point,(c.bearing+90)%360,45),'SEA');
 return best;
}
function status(s){const d=window.Sho1re1Drive;if(d&&d.setStatus)d.setStatus(s)}
function ui(){if(controls)return;const d=window.Sho1re1Drive,host=d&&d.getUI&&d.getUI();if(!host)throw Error('Start MAX Drive first');controls=document.createElement('div');controls.id='sho1re1-boat-controls';controls.hidden=true;controls.innerHTML='<input id="sho1re1-boat-speed" type="number" min="0.1" step="any" value="35" aria-label="Boat speed in kilometres per hour">';host.appendChild(controls);input=controls.querySelector('input');input.addEventListener('change',()=>{const v=+input.value;if(Number.isFinite(v)&&v>0)speed=v;else input.value=speed})}
function draw(){if(!marker){const html='<div class="sho1re1-boat-icon"><svg viewBox="0 0 48 48"><path d="M7 27h34l-5 10H15z" fill="#111" stroke="#fff" stroke-width="1.8"/><path d="M13 25 17 17h14l5 8" fill="#e9f5ff" stroke="#111" stroke-width="1.7"/><path d="M24 5v12M18 17h12" stroke="#111" stroke-width="2"/><path d="M5 41q5-3 10 0t10 0 10 0 8 0" fill="none" stroke="#168bd2" stroke-width="2"/></svg></div>';marker=L.marker(point,{icon:L.divIcon({className:'',html,iconSize:[42,42],iconAnchor:[21,21]}),interactive:false,zIndexOffset:15000}).addTo(mapRef)}if(!mapRef.hasLayer(marker))marker.addTo(mapRef);marker.setLatLng(point);marker.setZIndexOffset(15000);const el=marker.getElement(),inner=el&&el.querySelector('.sho1re1-boat-icon');if(inner)inner.style.transform='rotate('+heading+'deg)'}
function turn(target,limit){const d=((target-heading+540)%360)-180;heading=(heading+Math.max(-limit,Math.min(limit,d))+360)%360}
function start(){
 if(active||loading)return;const d=window.Sho1re1Drive;if(!d||!d.isActive||!d.isActive()){status('START MAX DRIVE FIRST');return}
 if(window.Sho1re1Plane&&window.Sho1re1Plane.isActive&&window.Sho1re1Plane.isActive()&&window.Sho1re1Plane.stop()===false){status('LAND THE PLANE BEFORE SWITCHING TO THE BOAT');return}
 ui();loading=true;status('SEARCHING FOR NEAREST WATER BODY…');const center=mapRef.getCenter();
 load(center).then(data=>{if(!loading)return;parse(data);if(!polygons.length&&!rivers.length&&!coasts.length)throw Error('No mapped water found nearby');const v=spawn(center);if(!v)throw Error('No mapped sea, river or lake within 50 km');point=v.p;heading=0;speed=35;input.value='35';active=true;loading=false;controls.hidden=false;document.body.classList.add('sho1re1-boat-mode');draw();mapRef.setView(point,Math.max(14,mapRef.getZoom()),{animate:false});status('BOAT SPAWNED ON '+v.kind+' · HOLD JOYSTICK UP TO SAIL');last=0;raf=requestAnimationFrame(frame)}).catch(e=>{loading=false;status(e.message||'WATER MAP SEARCH FAILED')});
}
function frame(now){if(!active)return;if(last&&now-last<1000/30){raf=requestAnimationFrame(frame);return}const dt=last?Math.min(.05,(now-last)/1000):0;last=now;const d=window.Sho1re1Drive,j=d&&d.getJoystick?d.getJoystick():{x:0,y:0,active:false};if(j.active){const throttle=Math.max(0,Math.min(1,-j.y));if(throttle>.05){const r=nearest(point,rivers);if(r&&r.distance<115){const diff=((r.bearing-heading+540)%360)-180,tangent=Math.abs(diff)<90?r.bearing:(r.bearing+180)%360;turn((tangent+j.x*38+360)%360,95*dt)}else heading=(heading+j.x*58*dt+360)%360;const next=dest(point,heading,speed/3.6*throttle*dt);if(water(next)){point=next;if(now-lastMsg>2500){status(r&&r.distance<115?'CONNECTED RIVER · SAILING':'OPEN WATER · SAILING');lastMsg=now}}else if(now-lastMsg>1200){status('WATER EDGE · TURN BACK TOWARD OPEN WATER');lastMsg=now}}else if(Math.abs(j.x)>.08)heading=(heading+j.x*58*dt+360)%360}draw();mapRef.panTo(point,{animate:false});raf=requestAnimationFrame(frame)}
function stop(){if(loading){loading=false;status('BOAT SEARCH CANCELLED')}if(!active){if(controls)controls.hidden=true;return true}active=false;cancelAnimationFrame(raf);raf=0;last=0;if(marker){mapRef.removeLayer(marker);marker=null}if(controls)controls.hidden=true;document.body.classList.remove('sho1re1-boat-mode');return true}
window.Sho1re1Boat={start,stop,isActive:()=>active||loading,getMarker:()=>marker};
})();