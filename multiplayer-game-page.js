
(()=>{
'use strict';
const $=id=>document.getElementById(id),API='https://sho1re1-multiplayer.sho1re1.workers.dev',DATA='https://sawantwadi-read-api.onrender.com',ROUTER='https://valhalla1.openstreetmap.de';
const R=6378137,P=2*Math.PI*R,Z=15,N=1<<Z,TILE=P/N,DEFAULT={lat:15.9041,lng:73.8219};
const params=new URLSearchParams(location.search),room=params.get('server')||'',name=(params.get('name')||localStorage.getItem('sho1re1_mp_name')||'Pilot').slice(0,24);
let routeCoords=[],anchor={...DEFAULT},anchorXY=null,anchorTile={x:0,y:0},local={lat:DEFAULT.lat,lng:DEFAULT.lng,heading:0,speed:0,vehicle:'person',mode:'walking'},manual=false,gpsWatch=null,ws=null,playerId='',players=new Map(),placeItems=[],selected=null,routeGroup=null,routeManeuvers=[],maneuverIndex=0,routeStarted=false,follow=true,cameraYaw=0,cameraPitch=.38,cameraDistance=62,stick={x:0,y:0,active:false},lastSend=0,lastState=null,lastFrame=0,toastTimer=0,tileGroup=null,buildingGroup=null,markerGroup=null,actorGroup=null,tiles=new Map(),tileGeneration=0,lastBuildKey='',lastWorldRefresh=0,groundHeight=0,airMode={altitude:65,pitch:0,roll:0,speed:115};
const renderer=new THREE.WebGLRenderer({canvas:$('world'),antialias:innerWidth>600,alpha:false,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=false;renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x9db6c7);scene.fog=new THREE.Fog(0x9db6c7,900,4800);
const camera=new THREE.PerspectiveCamera(54,innerWidth/innerHeight,.5,14000);camera.position.set(0,70,100);
scene.add(new THREE.HemisphereLight(0xd9edff,0x4c5947,2.0));const sun=new THREE.DirectionalLight(0xfff2dc,2.1);sun.position.set(-500,900,-300);scene.add(sun);
tileGroup=new THREE.Group();buildingGroup=new THREE.Group();markerGroup=new THREE.Group();actorGroup=new THREE.Group();scene.add(tileGroup,buildingGroup,markerGroup,actorGroup);
const v=(x,y,z)=>new THREE.Vector3(x,y,z),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function project(lat,lng){const d=Math.PI/180,la=clamp(lat,-89.999,89.999)*d;return{x:R*lng*d,y:R*Math.log(Math.tan(Math.PI/4+la/2))}}
function wrap(x){return((x+P/2)%P+P)%P-P/2}
function nearest(x,ref){return x+Math.round((ref-x)/P)*P}
function localPoint(lat,lng){const q=project(lat,lng),s=Math.cos(anchor.lat*Math.PI/180);return v((nearest(q.x,anchorXY.x)-anchorXY.x)*s,0,-(nearest(q.y,anchorXY.y)-anchorXY.y)*s)}
function tileCoords(lat,lng){const q=project(lat,lng);return{x:Math.floor((q.x+P/2)/TILE),y:Math.floor((P/2-q.y)/TILE)}}
function tileUrl(x,y){const m=n=>((n%N)+N)%N;return'https://tile.openstreetmap.org/'+Z+'/'+m(x)+'/'+m(y)+'.png'}
function terrariumUrl(x,y){const m=n=>((n%N)+N)%N;return'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+Z+'/'+m(x)+'/'+m(y)+'.png'}
function image(url){return new Promise((resolve,reject)=>{const im=new Image();im.crossOrigin='anonymous';im.onload=()=>resolve(im);im.onerror=reject;im.src=url})}
function heightFrom(data,i){return data[i]*256+data[i+1]+data[i+2]/256-32768}
async function loadTile(tx,ty,generation){
 const key=tx+':'+ty;if(tiles.has(key))return tiles.get(key);
 const item={height:0,data:null,mesh:null};tiles.set(key,item);
 try{
  const pair=await Promise.all([image(tileUrl(tx,ty)),image(terrariumUrl(tx,ty))]);if(generation!==tileGeneration)return null;
  const mapTexture=new THREE.Texture(pair[0]);mapTexture.colorSpace=THREE.SRGBColorSpace;mapTexture.needsUpdate=true;mapTexture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  const cv=document.createElement('canvas');cv.width=pair[1].naturalWidth;cv.height=pair[1].naturalHeight;const cx=cv.getContext('2d',{willReadFrequently:true});cx.drawImage(pair[1],0,0);const raw=cx.getImageData(0,0,cv.width,cv.height).data;item.data=raw;item.width=cv.width;item.height=cv.height;
  const geo=new THREE.BufferGeometry(),segments=18,positions=[],uvs=[],indices=[];
  const centerX=(tx+.5)*TILE-P/2,centerY=P/2-(ty+.5)*TILE,s=Math.cos(anchor.lat*Math.PI/180),size=TILE*s;
  for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){const u=i/segments,w=j/segments,px=(u-.5)*size,pz=(w-.5)*size,ix=Math.min(cv.width-1,Math.floor(u*(cv.width-1))),iy=Math.min(cv.height-1,Math.floor(w*(cv.height-1))),k=(iy*cv.width+ix)*4,hh=heightFrom(raw,k);positions.push(px,hh,pz);uvs.push(u,1-w)}
  for(let j=0;j<segments;j++)for(let i=0;i<segments;i++){const a=j*(segments+1)+i,b=a+1,c=a+segments+1,d=c+1;indices.push(a,c,b,b,c,d)}
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geo.setIndex(indices);geo.computeVertexNormals();
  const mat=new THREE.MeshStandardMaterial({map:mapTexture,roughness:1,metalness:0});const mesh=new THREE.Mesh(geo,mat);mesh.position.set((nearest(centerX,anchorXY.x)-anchorXY.x)*s,0,-(nearest(centerY,anchorXY.y)-anchorXY.y)*s);mesh.receiveShadow=true;tileGroup.add(mesh);item.mesh=mesh;item.center={x:centerX,y:centerY};item.texture=mapTexture;
 }catch(e){tiles.delete(key)}
 return item
}
function sampleHeight(lat,lng){const tc=tileCoords(lat,lng),item=tiles.get(tc.x+':'+tc.y);if(!item||!item.data)return 0;const q=project(lat,lng),u=((q.x+P/2)/TILE)-tc.x,w=((P/2-q.y)/TILE)-tc.y,ix=clamp(Math.floor(u*(item.width-1)),0,item.width-1),iy=clamp(Math.floor(w*(item.height-1)),0,item.height-1);return heightFrom(item.data,(iy*item.width+ix)*4)}
function sampleTerrainSurfaceHeight(lat,lng){const tc=tileCoords(lat,lng),item=tiles.get(tc.x+':'+tc.y);if(!item||!item.data)return 0;const q=project(lat,lng),u=clamp(((q.x+P/2)/TILE)-tc.x,0,1),w=clamp(((P/2-q.y)/TILE)-tc.y,0,1),segments=18,gx=u*segments,gz=w*segments,ix=Math.min(segments-1,Math.floor(gx)),iz=Math.min(segments-1,Math.floor(gz)),fx=gx-ix,fz=gz-iz;const heightAt=(x,z)=>{const px=Math.min(item.width-1,Math.floor((x/segments)*(item.width-1))),py=Math.min(item.height-1,Math.floor((z/segments)*(item.height-1)));return heightFrom(item.data,(py*item.width+px)*4)};const a=heightAt(ix,iz),b=heightAt(ix+1,iz),c=heightAt(ix,iz+1),d=heightAt(ix+1,iz+1);return fx+fz<=1?a*(1-fx-fz)+b*fx+c*fz:b*(1-fz)+c*(1-fx)+d*(fx+fz-1)}
function clearGroup(group){while(group.children.length){const o=group.children.pop();if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose()}group.remove(o)}}
async function rebuildTiles(){const tc=tileCoords(anchor.lat,anchor.lng),key=tc.x+':'+tc.y;if(key===lastBuildKey)return;lastBuildKey=key;const gen=++tileGeneration;clearGroup(tileGroup);tiles.clear();const jobs=[];for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)jobs.push(loadTile(tc.x+x,tc.y+y,gen));await Promise.all(jobs);if(gen!==tileGeneration)return;groundHeight=sampleHeight(anchor.lat,anchor.lng);localActor.position.y=groundHeight+(local.mode==='free'?65:1.5);repositionActors();repositionPlaces();drawRoute();if(window.Sho1re1Roads3D)window.Sho1re1Roads3D.redraw();$('status').textContent='3D WORLD · TERRAIN LOADED'}
function actorModel(vehicle){const g=new THREE.Group(),dark=new THREE.MeshStandardMaterial({color:0x17202a,roughness:.65}),white=new THREE.MeshStandardMaterial({color:0xe9eef2,roughness:.5}),accent=new THREE.MeshStandardMaterial({color:0x1696b7,roughness:.4}),glass=new THREE.MeshStandardMaterial({color:0x5b9ab4,roughness:.2,metalness:.1});
const box=(w,h,d,mat,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=true;g.add(m);return m};
if(vehicle==='person'){const head=new THREE.Mesh(new THREE.SphereGeometry(.45,10,8),white);head.position.y=2.4;g.add(head);box(.8,1.3,.45,dark,0,1.45,0);box(.25,1,.28,white,-.23,.42,0);box(.25,1,.28,white,.23,.42,0)}
else if(vehicle==='plane'){
 const fuselage=new THREE.Mesh(new THREE.CylinderGeometry(.52,.68,8,14),white);fuselage.rotation.x=Math.PI/2;fuselage.position.set(0,1.2,.1);g.add(fuselage);
 const nose=new THREE.Mesh(new THREE.ConeGeometry(.53,2.1,14),accent);nose.rotation.x=-Math.PI/2;nose.position.set(0,1.2,-4.9);g.add(nose);
 box(12,.2,1.8,accent,0,1.15,-.35);box(3.4,.16,1.15,white,0,1.18,3.65);box(.2,1.45,1.05,accent,0,1.85,3.75);
 const cockpit=new THREE.Mesh(new THREE.SphereGeometry(.78,12,9),glass);cockpit.scale.set(.72,.65,1.55);cockpit.position.set(0,1.8,-1.65);g.add(cockpit);
 const propeller=new THREE.Group();propeller.position.set(0,1.2,-6.05);const bladeMat=new THREE.MeshStandardMaterial({color:0x18212b,roughness:.45});const bladeA=new THREE.Mesh(new THREE.BoxGeometry(.16,2.5,.12),bladeMat),bladeB=new THREE.Mesh(new THREE.BoxGeometry(.16,2.5,.12),bladeMat);bladeB.rotation.z=Math.PI/2;propeller.add(bladeA,bladeB);g.add(propeller);
 const surfaces={propeller,gear:new THREE.Group(),aileronL:new THREE.Group(),aileronR:new THREE.Group(),elevator:new THREE.Group(),rudder:new THREE.Group(),flapL:new THREE.Group(),flapR:new THREE.Group()};
 surfaces.aileronL.position.set(-4,1.12,.35);surfaces.aileronR.position.set(4,1.12,.35);surfaces.elevator.position.set(0,1.16,3.7);surfaces.rudder.position.set(0,1.8,3.7);surfaces.flapL.position.set(-2.7,1.1,.65);surfaces.flapR.position.set(2.7,1.1,.65);
 for(const [group,w,d,mat] of [[surfaces.aileronL,3,.8,white],[surfaces.aileronR,3,.8,white],[surfaces.elevator,3,.75,accent],[surfaces.rudder,.12,1.4,accent],[surfaces.flapL,2.2,.85,accent],[surfaces.flapR,2.2,.85,accent]]){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,.12,d),mat);mesh.position.z=.2;group.add(mesh);g.add(group)}
 for(const x of [-2.7,2.7]){const leg=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,1.1,8),dark);leg.position.set(x,.45,.55);surfaces.gear.add(leg);const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.2,12),dark);wheel.rotation.z=Math.PI/2;wheel.position.set(x,.0,.55);surfaces.gear.add(wheel)}
 const tailLeg=new THREE.Mesh(new THREE.CylinderGeometry(.1,.1,.8,8),dark);tailLeg.position.set(0,.5,3.7);surfaces.gear.add(tailLeg);g.add(surfaces.gear);
 surfaces.aileronL.rotation.z=0;g.userData.flightSurfaces=surfaces;
}
else{box(2.2,.85,4,accent,0,1,0);box(1.7,.75,1.8,glass,0,1.75,-.35);for(const x of [-.9,.9])for(const z of [-1.25,1.25]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.36,.36,.22,10),dark);w.rotation.z=Math.PI/2;w.position.set(x,.55,z);g.add(w)}}
g.userData.vehicle=vehicle;return g}
const localActor=actorModel('person');actorGroup.add(localActor);
function labelSprite(text){const c=document.createElement('canvas');c.width=256;c.height=64;const x=c.getContext('2d');x.fillStyle='rgba(7,13,20,.82)';x.beginPath();x.roundRect(3,5,250,54,16);x.fill();x.fillStyle='#fff';x.font='bold 22px Inter';x.textAlign='center';x.fillText(String(text).slice(0,22),128,40);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthWrite:false}));s.scale.set(26,6.5,1);s.position.y=5;return s}
function repositionActors(){
 localActor.position.copy(localPoint(local.lat,local.lng));
 localActor.position.y=sampleHeight(local.lat,local.lng)+(local.mode==='free'?airMode.altitude:1.5);
 localActor.rotation.order='YXZ';
 localActor.rotation.set(local.mode==='free'?airMode.pitch:0,local.heading*Math.PI/180,local.mode==='free'?airMode.roll:0);
 players.forEach(p=>{
  p.group.position.copy(localPoint(p.state.lat,p.state.lng));
  p.group.position.y=sampleHeight(p.state.lat,p.state.lng)+(Number(p.state.altitude)||1.5);
  p.group.rotation.order='YXZ';
  p.group.rotation.set(Number(p.state.pitch)||0,(Number(p.state.heading)||0)*Math.PI/180,Number(p.state.roll)||0)
 })
}
function setLocalVehicle(vehicle){const next=actorModel(vehicle);localActor.clear();next.children.forEach(c=>localActor.add(c));localActor.userData.vehicle=vehicle;localActor.userData.flightSurfaces=next.userData.flightSurfaces||null;local.vehicle=vehicle;repositionActors()}
function addPlayer(p){if(!p||!p.id||p.id===playerId||!Number.isFinite(Number(p.lat))||!Number.isFinite(Number(p.lng)))return;let entry=players.get(p.id);if(!entry){const group=actorModel(p.vehicle==='person'?'person':p.vehicle==='plane'?'plane':'car');const label=labelSprite(p.name||'PLAYER');group.add(label);actorGroup.add(group);entry={group,state:p};players.set(p.id,entry)}entry.state=p;const vehicle=p.vehicle==='person'?'person':p.vehicle==='plane'?'plane':'car';if(entry.group.userData.vehicle!==vehicle){actorGroup.remove(entry.group);entry.group=actorModel(vehicle);entry.group.add(labelSprite(p.name||'PLAYER'));actorGroup.add(entry.group)}}
function repositionPlaces(){if(window.Sho1re1PlaceBuildings)window.Sho1re1PlaceBuildings.render(placeItems);else clearGroup(markerGroup)}
async function loadPlaces(){try{const [a,b]=await Promise.all([fetch(DATA+'/places').then(r=>r.json()),fetch(DATA+'/media').then(r=>r.json())]);const places=a&&Array.isArray(a.places)?a.places:[],media=b?([].concat(b.posts||[],b.reels||[],b.long_forms||[])):[];const now=new Date(),active=p=>{const plan=String(p.plan||'FREE').toUpperCase();if(plan==='FREE'||plan==='PREMIUM')return true;if(plan==='PRO')return now.getHours()>=14&&now.getHours()<15;return false};placeItems=places.concat(media).filter(p=>active(p)&&Number.isFinite(Number(p.lat))&&Number.isFinite(Number(p.lng)));repositionPlaces()}catch(e){toast('Some map content could not be loaded')}}
async function loadBuildings(){if(window.Sho1re1Buildings3D)window.Sho1re1Buildings3D.redraw()}
function refreshWorld(){const tc=tileCoords(anchor.lat,anchor.lng),key=tc.x+':'+tc.y;if(key!==lastBuildKey){rebuildTiles();loadBuildings();repositionActors();repositionPlaces();drawRoute()}}
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2100)}
function destinationPoint(lat,lng,bearing,distance){const d=distance/R,br=bearing*Math.PI/180,la=lat*Math.PI/180,lo=lng*Math.PI/180,nla=Math.asin(Math.sin(la)*Math.cos(d)+Math.cos(la)*Math.sin(d)*Math.cos(br)),nlo=lo+Math.atan2(Math.sin(br)*Math.sin(d)*Math.cos(la),Math.cos(d)-Math.sin(la)*Math.sin(nla));return{lat:nla*180/Math.PI,lng:((nlo*180/Math.PI+540)%360)-180}}
function stepMovement(dt){
 if(local.mode==='free'){
  const sx=stick.active?stick.x:0,sy=stick.active?stick.y:0;
  airMode.roll+=(clamp(-sx*.62,-.72,.72)-airMode.roll)*Math.min(1,dt*2.5);
  airMode.pitch+=(clamp(-sy*.28,-.35,.35)-airMode.pitch)*Math.min(1,dt*2.0);
  local.heading=(local.heading+Math.tan(airMode.roll)*30*dt+360)%360;
  airMode.altitude=clamp(airMode.altitude-sy*20*dt,20,1800);
  local.speed=airMode.speed;manual=true;
  const next=destinationPoint(local.lat,local.lng,local.heading,local.speed/3.6*dt);
  local.lat=next.lat;local.lng=next.lng;
  const p=localPoint(local.lat,local.lng);
  if(Math.hypot(p.x,p.z)>TILE*.42){anchor={lat:local.lat,lng:local.lng};anchorXY=project(anchor.lat,anchor.lng);lastBuildKey='';refreshWorld()}
  return;
 }
 if(!stick.active||Math.hypot(stick.x,stick.y)<.08){if(manual)local.speed=0;return}
 manual=true;const maxSpeed=local.mode==='driving'?65:5;local.speed=maxSpeed*Math.hypot(stick.x,stick.y);
 local.heading=(local.heading+stick.x*95*dt+360)%360;
 const direction=local.heading+(stick.y<0?0:180),dist=local.speed/3.6*Math.abs(stick.y)*dt;
 const next=destinationPoint(local.lat,local.lng,direction,dist);
 if(local.mode==='driving'&&window.Sho1re1Roads3D){
  const road=window.Sho1re1Roads3D.snap(next.lat,next.lng,local.heading);
  if(road){local.lat=road.lat;local.lng=road.lng;const turn=((road.heading-local.heading+540)%360)-180;local.heading=(local.heading+turn*.18+360)%360;}
  else{local.lat=next.lat;local.lng=next.lng;}
 }else{local.lat=next.lat;local.lng=next.lng;}
 local.vehicle=local.mode==='driving'?'car':'person';
 if(localActor.userData.vehicle!==local.vehicle)setLocalVehicle(local.vehicle);
 const p=localPoint(local.lat,local.lng);
 if(Math.hypot(p.x,p.z)>TILE*.42){anchor={lat:local.lat,lng:local.lng};anchorXY=project(anchor.lat,anchor.lng);lastBuildKey='';refreshWorld()}
}
function setMode(mode){
 local.mode=['driving','free'].includes(mode)?mode:'walking';
 local.vehicle=local.mode==='driving'?'car':local.mode==='free'?'plane':'person';
 if(local.mode==='free'){
  airMode.altitude=Math.max(65,airMode.altitude||65);airMode.pitch=0;airMode.roll=0;local.speed=airMode.speed;
 }else{
  airMode.pitch=0;airMode.roll=0;local.speed=0;
 }
 setLocalVehicle(local.vehicle);
 document.body.classList.toggle('air-mode',local.mode==='free');
 document.querySelectorAll('.mode').forEach(b=>b.classList.toggle('active',b.dataset.mode===local.mode));
 $('status').textContent=local.mode==='free'?'MULTIPLAYER FLIGHT · ARCADE CONTROLS':local.mode==='driving'?'DRIVING · 3D WORLD':'WALKING · 3D WORLD';
}
function updateCamera(dt){
 const yaw=follow?local.heading*Math.PI/180:cameraYaw,pitch=follow?.42:cameraPitch,distance=cameraDistance;
 const target=localActor.position.clone().add(v(0,4,0)),offset=v(-Math.sin(yaw)*distance*Math.cos(pitch),distance*Math.sin(pitch),Math.cos(yaw)*distance*Math.cos(pitch));
 camera.position.lerp(target.clone().add(offset),1-Math.exp(-dt*4));camera.lookAt(target)
}
function updateHud(){
 const speed=local.speed||0;
 $('speed').textContent=Math.round(speed);
 $('heading').textContent=String(Math.round(local.heading)).padStart(3,'0')+'°';
 $('alt').textContent=Math.round(sampleHeight(local.lat,local.lng)+(local.mode==='free'?airMode.altitude:0));
}
function encodeState(){
 if(!ws||ws.readyState!==WebSocket.OPEN)return;
 const now=Date.now();if(now-lastSend<220)return;
 const s={lat:local.lat,lng:local.lng,heading:local.heading,speed:local.speed,vehicle:local.vehicle,mode:local.mode,
  ...(local.mode==='free'?{altitude:airMode.altitude,pitch:airMode.pitch,roll:airMode.roll,verticalSpeed:0}: {})};
 if(lastState&&Math.abs(s.lat-lastState.lat)<.000001&&Math.abs(s.lng-lastState.lng)<.000001&&Math.abs(s.heading-lastState.heading)<2&&s.vehicle===lastState.vehicle&&s.mode===lastState.mode&&Math.abs(s.speed-lastState.speed)<1&&Math.abs((s.altitude||0)-(lastState.altitude||0))<2&&Math.abs((s.pitch||0)-(lastState.pitch||0))<.04&&Math.abs((s.roll||0)-(lastState.roll||0))<.04&&now-lastSend<1700)return;
 ws.send(JSON.stringify({type:'state',state:s}));lastState=s;lastSend=now
}
function connect(){if(!room){$('status').textContent='SOLO WORLD · OPEN FROM MULTIPLAYER SERVER';return}const url=API.replace(/^http/,'ws')+'/api/rooms/'+encodeURIComponent(room)+'/ws?name='+encodeURIComponent(name)+'&clientId='+encodeURIComponent(getClientId());try{ws=new WebSocket(url)}catch(e){$('status').textContent='MULTIPLAYER UNAVAILABLE';return}ws.addEventListener('open',()=>{$('status').textContent='MULTIPLAYER · CONNECTED';toast('Joined the same live multiplayer server')});ws.addEventListener('message',e=>{let d;try{d=JSON.parse(e.data)}catch(_){return}if(d.type==='welcome'){playerId=d.playerId;(d.players||[]).forEach(addPlayer);$('status').textContent='MULTIPLAYER · '+(d.players||[]).length+' PLAYERS'}if(d.type==='state')addPlayer(d.player);if(d.type==='leave'){const p=players.get(d.id);if(p){actorGroup.remove(p.group);players.delete(d.id)}}if(d.type==='join')toast((d.player&&d.player.name||'Player')+' joined')});ws.addEventListener('close',()=>{$('status').textContent='MULTIPLAYER · RECONNECTING';setTimeout(()=>{if(room&&!ws)connect()},2500);ws=null})}
function getClientId(){try{let id=localStorage.getItem('sho1re1_mp_client_id');if(!/^[a-f0-9-]{36}$/i.test(id||'')){id=crypto.randomUUID();localStorage.setItem('sho1re1_mp_client_id',id)}return id}catch(_){return crypto.randomUUID()}}
async function navigateTo(place){selected=place;const from={lat:local.lat,lng:local.lng},to={lat:Number(place.lat),lng:Number(place.lng)};$('status').textContent='CALCULATING ROAD ROUTE';try{const r=await fetch(ROUTER+'/route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({locations:[{lat:from.lat,lon:from.lng,type:'break'},{lat:to.lat,lon:to.lng,type:'break'}],costing:'auto',units:'kilometers',format:'osrm',shape_format:'geojson',directions_type:'instructions'})});const d=await r.json();if(!r.ok||!d.routes||!d.routes.length)throw new Error(d.error||'No route');if(routeGroup)scene.remove(routeGroup);routeGroup=new THREE.Group();routeCoords=d.routes[0].geometry.coordinates;drawRoute();routeManeuvers=d.routes[0].legs&&d.routes[0].legs[0]?d.routes[0].legs[0].steps||[]:[];maneuverIndex=0;$('turnCard').style.display='block';$('turnText').textContent='ROUTE READY · '+(place.title||'DESTINATION');$('turnDistance').textContent=(d.routes[0].distance/1000).toFixed(1)+' KM · '+Math.round(d.routes[0].duration/60)+' MIN';$('navPanel').classList.remove('open');$('placeCard').style.display='none';$('status').textContent='NAVIGATION ACTIVE';follow=true;toast('Route loaded · follow the blue 3D road line')}catch(e){$('status').textContent='ROUTE UNAVAILABLE';toast(e.message||'Could not calculate route')}}
function drawRoute(){if(routeGroup)scene.remove(routeGroup);routeGroup=null;if(!routeCoords.length)return;routeGroup=new THREE.Group();const points=routeCoords.map(c=>{const p=localPoint(c[1],c[0]);return v(p.x,sampleHeight(c[1],c[0])+5,p.z)}),geo=new THREE.BufferGeometry().setFromPoints(points),line=new THREE.Line(geo,new THREE.LineBasicMaterial({color:0x31b9ff,linewidth:4}));routeGroup.add(line);scene.add(routeGroup)}
function showPlace(p){selected=p;$('placeImage').src=p.image||'';$('placeTitle').textContent=p.title||p.name||'Place';$('placeType').textContent=(p.type||p.contentKind||p.subtype||'MAP LOCATION');$('placeCard').style.display='flex'}
function setup(){const base=$('stick'),knob=$('knob');function move(e){const r=base.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),m=r.width*.32,l=Math.hypot(dx,dy),k=l>m?m/l:1;stick.x=clamp(dx*k/m,-1,1);stick.y=clamp(dy*k/m,-1,1);knob.style.left='calc(50% + '+dx*k+'px)';knob.style.top='calc(50% + '+dy*k+'px)'}function release(){stick.active=false;stick.x=0;stick.y=0;knob.style.left='50%';knob.style.top='50%'}base.addEventListener('pointerdown',e=>{stick.active=true;base.setPointerCapture(e.pointerId);move(e)});base.addEventListener('pointermove',e=>{if(stick.active)move(e)});base.addEventListener('pointerup',release);base.addEventListener('pointercancel',release);
document.querySelectorAll('.mode').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
$('navToggle').onclick=()=>{$('navPanel').classList.toggle('open');$('destination').focus()};$('closeNav').onclick=()=>$('navPanel').classList.remove('open');$('routeBtn').onclick=()=>selected&&navigateTo(selected);
$('destination').addEventListener('input',()=>{const q=$('destination').value.trim().toLowerCase(),list=placeItems.filter(p=>(p.title||'').toLowerCase().includes(q)||(p.type||'').toLowerCase().includes(q)).slice(0,12);$('results').innerHTML='';list.forEach(p=>{const b=document.createElement('button');b.className='result';b.innerHTML='<img src="'+(p.image||'')+'" alt=""><span>'+escapeHtml(p.title||p.type||'Place')+'<small>'+escapeHtml(p.type||p.contentKind||'Location')+'</small></span>';b.onclick=()=>showPlace(p);$('results').appendChild(b)})});
$('gps').onclick=()=>{if(!navigator.geolocation)return toast('GPS unavailable');navigator.geolocation.getCurrentPosition(p=>{manual=false;local.lat=p.coords.latitude;local.lng=p.coords.longitude;local.heading=Number(p.coords.heading)||local.heading;anchor={lat:local.lat,lng:local.lng};anchorXY=project(anchor.lat,anchor.lng);lastBuildKey='';refreshWorld();toast('GPS position restored')},()=>toast('GPS permission or signal unavailable'),{enableHighAccuracy:true,timeout:12000,maximumAge:10000})};
$('camera').onclick=()=>{follow=!follow;$('camera').textContent=follow?'CAMERA · FOLLOW':'CAMERA · FREE';toast(follow?'Following player':'Free camera')};
$('zoomIn').onclick=()=>cameraDistance=clamp(cameraDistance-12,25,150);$('zoomOut').onclick=()=>cameraDistance=clamp(cameraDistance+12,25,150);
$('back').onclick=()=>{if(window.parent!==window){window.parent.postMessage({type:'sho1re1:max3d-exit'},location.origin);return;}location.href='index.html'+(room?'?server='+encodeURIComponent(room):'')};
let drag=null;const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();$('world').addEventListener('pointerdown',e=>{if(e.target!==$('world'))return;drag={x:e.clientX,y:e.clientY,yaw:cameraYaw,pitch:cameraPitch}});$('world').addEventListener('pointermove',e=>{if(!drag)return;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5){cameraYaw=drag.yaw+(e.clientX-drag.x)*.008;cameraPitch=clamp(drag.pitch+(e.clientY-drag.y)*.004,.12,1.05);follow=false;$('camera').textContent='CAMERA · FREE'}});$('world').addEventListener('pointerup',e=>{if(!drag)return;const moved=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);if(moved<7){pointer.x=e.clientX/innerWidth*2-1;pointer.y=-(e.clientY/innerHeight)*2+1;raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObjects(markerGroup.children,true);let obj=hits.length?hits[0].object:null;while(obj&&!obj.userData.place)obj=obj.parent;if(obj&&obj.userData.place)showPlace(obj.userData.place)}drag=null});$('world').addEventListener('pointercancel',()=>drag=null);
$('flightSimLink').onclick=()=>{
 const u=new URL('./flight-simulator.html',location.href);
 u.searchParams.set('lat',Number(local.lat).toFixed(6));
 u.searchParams.set('lng',Number(local.lng).toFixed(6));
 if(room)u.searchParams.set('server',room);
 u.searchParams.set('name',name);
 u.searchParams.set('v','20261202ourairports1');
 location.href=u.href;
};

}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function startGps(){if(!navigator.geolocation)return;gpsWatch=navigator.geolocation.watchPosition(p=>{if(manual)return;local.lat=p.coords.latitude;local.lng=p.coords.longitude;if(Number.isFinite(p.coords.heading)&&p.coords.heading>=0)local.heading=p.coords.heading;if(Number.isFinite(p.coords.speed))local.speed=Math.max(0,p.coords.speed*3.6);if(!anchorXY||Math.hypot(localPoint(local.lat,local.lng).x,localPoint(local.lat,local.lng).z)>TILE*.42){anchor={lat:local.lat,lng:local.lng};anchorXY=project(anchor.lat,anchor.lng);lastBuildKey='';refreshWorld()}else repositionActors()},()=>{}, {enableHighAccuracy:true,maximumAge:3000,timeout:12000})}
function animate(t){
 requestAnimationFrame(animate);
 const dt=Math.min(.04,(t-lastFrame)/1000||.016);lastFrame=t;
 stepMovement(dt);repositionActors();updateCamera(dt);updateHud();encodeState();renderer.render(scene,camera)
}
async function init(){anchorXY=project(anchor.lat,anchor.lng);anchorTile=tileCoords(anchor.lat,anchor.lng);local.lat=anchor.lat;local.lng=anchor.lng;setup();if(window.Sho1re1PlaceBuildings)window.Sho1re1PlaceBuildings.init({THREE,group:markerGroup,localPoint,sampleHeight,labelSprite,clearGroup});await rebuildTiles();if(window.Sho1re1Roads3D)window.Sho1re1Roads3D.init({THREE,scene,localPoint,sampleHeight,sampleTerrainSurfaceHeight,getAnchor:()=>anchor,notify:toast});if(window.Sho1re1Buildings3D)window.Sho1re1Buildings3D.init({THREE,scene,group:buildingGroup,localPoint,sampleHeight,getAnchor:()=>anchor,notify:toast});await loadPlaces();loadBuildings();startGps();connect();$('loading').style.display='none';animate(0)}
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5))});
window.addEventListener('pagehide',()=>{if(gpsWatch!==null)navigator.geolocation.clearWatch(gpsWatch);if(ws)ws.close()});
init().catch(e=>{console.error(e);$('loading').innerHTML='<div class="loadbox">WORLD FAILED TO LOAD<br><small>Check connection and reload</small></div>'});
})();
