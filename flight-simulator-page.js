
(()=>{'use strict';
const $=id=>document.getElementById(id),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const EARTH=40075016.686,DEM_Z=12,TILE=256;
let scene,renderer,camera,clock,terrainMesh,plane,propeller,worldGroup,textureCanvas,demCanvas,demData,demSize=0,runwayLength=1800,runwayWidth=45,runwayHeading=0,runwayCenter={x:0,z:0},airportInfo=null;
let origin={lat:15.91,lng:73.82,x:0,z:0,tileX:0,tileY:0,fracX:0,fracY:0,tileSize:0};
let sim={x:0,y:0,z:0,yaw:0,pitch:0,roll:0,speed:0,vx:0,vy:0,vz:0,throttle:.58,engineRPM:.58,brake:false,flaps:1,gearDown:true,vs:0,stall:false,onGround:true,cameraMode:0,gLoad:1,pitchRate:0,rollRate:0,yawRate:0,aoa:0,lift:0,mach:0,fuelKg:3200,trim:0,autopilot:false,targetAltitude:900,targetHeading:0,windX:2.5,windZ:-4};
let stick={x:0,y:0,active:false,pointer:null},rudderInput=0,lastFrame=0,noticeTimer=0,worldReady=false,buildingsReady=false,shadowDisc;
let waterborne=false,freeCamera={yaw:0,pitch:.28,distance:82,dragging:false,lastX:0,lastY:0};
let controlModel={gear:null,flapL:null,flapR:null,aileronL:null,aileronR:null,elevator:null,rudder:null};
let checkpoints=[],checkpointIndex=0,checkpointScore=0,paused=false,crashed=false,runwayY=0,runwayStart={x:0,z:0},gameTime=0,mpRoom='',mpName='Pilot',mpSocket=null,mpPlayerId='',mpRemotes=new Map(),mpReconnectTimer=0,mpLastSent=0;
const v3=(x,y,z)=>new THREE.Vector3(x,y,z),MP_API='https://sho1re1-multiplayer.sho1re1.workers.dev';
function notice(msg){$('notice').textContent=msg;$('notice').classList.add('show');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').classList.remove('show'),2300)}
function mercator(lat,lng,z){const n=Math.pow(2,z),x=(lng+180)/360*n,rad=lat*Math.PI/180,y=(1-Math.asinh(Math.tan(rad))/Math.PI)/2*n;return{x,y,n}}
function tileLat(y,z){return Math.atan(Math.sinh(Math.PI*(1-2*y/Math.pow(2,z))))*180/Math.PI}
function initializeOrigin(lat,lng){const p=mercator(lat,lng,DEM_Z),tx=Math.floor(p.x),ty=Math.floor(p.y);origin.tileX=tx;origin.tileY=ty;origin.fracX=p.x-tx;origin.fracY=p.y-ty;origin.lng=(tx+.5)/p.n*360-180;origin.lat=tileLat(ty+.5,DEM_Z);origin.tileSize=EARTH/p.n*Math.cos(origin.lat*Math.PI/180);sim.x=(lng-origin.lng)*111320*Math.cos(origin.lat*Math.PI/180);sim.z=(origin.lat-lat)*111320}
function worldFromLngLat(lat,lng){return{x:(lng-origin.lng)*111320*Math.cos(origin.lat*Math.PI/180),z:(origin.lat-lat)*111320}}


function mpClientId(){try{let id=localStorage.getItem('sho1re1_mp_client_id');if(!/^[a-f0-9-]{36}$/i.test(id||'')){id=crypto.randomUUID();localStorage.setItem('sho1re1_mp_client_id',id)}return id}catch(_){return crypto.randomUUID()}}
function remoteJet(name){const g=new THREE.Group(),mat=new THREE.MeshStandardMaterial({color:0x8995a1,metalness:.45,roughness:.5}),glass=new THREE.MeshStandardMaterial({color:0x1b4964,metalness:.4,roughness:.12});const body=new THREE.Mesh(new THREE.CylinderGeometry(.55,.7,11,10),mat);body.rotation.x=Math.PI/2;body.position.z=.2;g.add(body);const nose=new THREE.Mesh(new THREE.ConeGeometry(.55,3.5,10),mat);nose.rotation.x=-Math.PI/2;nose.position.z=-7;g.add(nose);for(const side of [-1,1]){const sh=new THREE.Shape();sh.moveTo(side*.5,-2);sh.lineTo(side*7.5,3);sh.lineTo(side*6,4.5);sh.lineTo(side*.5,1.8);sh.closePath();const w=new THREE.Mesh(new THREE.ShapeGeometry(sh),mat);w.rotation.x=Math.PI/2;w.position.y=-.1;g.add(w)}const canopy=new THREE.Mesh(new THREE.SphereGeometry(1,10,8),glass);canopy.scale.set(.45,.42,1.8);canopy.position.set(0,.55,-2.4);g.add(canopy);const c=document.createElement('canvas');c.width=256;c.height=64;const ctx=c.getContext('2d');ctx.fillStyle='#08121ddd';ctx.beginPath();ctx.roundRect(2,3,252,58,14);ctx.fill();ctx.fillStyle='#fff';ctx.font='bold 22px Inter';ctx.textAlign='center';ctx.fillText(String(name||'PILOT').slice(0,20),128,40);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const label=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));label.scale.set(25,6,1);label.position.y=6;g.add(label);return g}
function removeRemote(id){const p=mpRemotes.get(id);if(p){scene.remove(p.group);mpRemotes.delete(id)}}
function addRemote(player){if(!player||!player.id||player.id===mpPlayerId||!Number.isFinite(Number(player.lat))||!Number.isFinite(Number(player.lng)))return;if(player.vehicle!=='plane'&&player.aircraft!=='fighter'){removeRemote(player.id);return}let entry=mpRemotes.get(player.id);if(!entry){entry={group:remoteJet(player.name),state:player};scene.add(entry.group);mpRemotes.set(player.id,entry)}entry.state=player}
function updateRemoteJets(){mpRemotes.forEach(entry=>{const p=entry.state,pos=worldFromLngLat(Number(p.lat),Number(p.lng));entry.group.position.set(pos.x,elevationAt(pos.x,pos.z)+(Number(p.altitude)||0),pos.z);entry.group.rotation.order='YXZ';entry.group.rotation.set(Number(p.pitch)||0,-(Number(p.heading)||0)*Math.PI/180,Number(p.roll)||0)})}
function connectMultiplayer(){
 if(!mpRoom){$('networkStatus').textContent='SERVER REQUIRED · OPEN FROM MAIN MAP';return}
 if(mpSocket&&[WebSocket.OPEN,WebSocket.CONNECTING].includes(mpSocket.readyState))return;
 const url=MP_API+'/api/rooms/'+encodeURIComponent(mpRoom)+'/ws?name='+encodeURIComponent(mpName)+'&clientId='+encodeURIComponent(mpClientId());
 try{mpSocket=new WebSocket(url)}catch(_){$('networkStatus').textContent='SERVER CONNECTION FAILED';return}
 const ws=mpSocket;ws.addEventListener('open',()=>{$('networkStatus').textContent='MULTIPLAYER · CONNECTED';mpLastSent=0});
 ws.addEventListener('message',e=>{let d;try{d=JSON.parse(e.data)}catch(_){return}if(d.type==='welcome'){mpPlayerId=d.playerId;(d.players||[]).forEach(addRemote);$('networkStatus').textContent='MULTIPLAYER · '+(d.players||[]).length+' PILOTS'}else if(d.type==='state')addRemote(d.player);else if(d.type==='join'&&d.player)addRemote(d.player);else if(d.type==='leave')removeRemote(d.id)});
 ws.addEventListener('close',()=>{if(mpSocket!==ws)return;mpSocket=null;$('networkStatus').textContent='MULTIPLAYER · RECONNECTING';clearTimeout(mpReconnectTimer);mpReconnectTimer=setTimeout(connectMultiplayer,2400)});
 ws.addEventListener('error',()=>{$('networkStatus').textContent='MULTIPLAYER · CONNECTION ISSUE'})
}
function sendMultiplayerState(){
 if(!mpSocket||mpSocket.readyState!==WebSocket.OPEN||!worldReady)return;const now=performance.now();if(now-mpLastSent<180)return;mpLastSent=now;
 const lat=origin.lat-sim.z/111320,lng=origin.lng+sim.x/(111320*Math.cos(origin.lat*Math.PI/180));
 const state={lat,lng,heading:(-sim.yaw*180/Math.PI+360)%360,speed:sim.speed*3.6,vehicle:'plane',mode:'free',aircraft:'fighter',altitude:Math.max(0,sim.y-runwayY),pitch:sim.pitch,roll:sim.roll,verticalSpeed:sim.vs,throttle:sim.throttle,flaps:sim.flaps,gearDown:sim.gearDown,onGround:sim.onGround,stall:sim.stall};
 try{mpSocket.send(JSON.stringify({type:'state',state}))}catch(_){}
}

function haversine(a,b){const r=Math.PI/180,dl=(b.lat-a.lat)*r,dg=(b.lng-a.lng)*r,h=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dg/2)**2;return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h))}
function bearingBetween(a,b){const r=Math.PI/180,la=a.lat*r,lb=b.lat*r,dl=(b.lng-a.lng)*r,y=Math.sin(dl)*Math.cos(lb),x=Math.cos(la)*Math.sin(lb)-Math.sin(la)*Math.cos(lb)*Math.cos(dl);return(Math.atan2(y,x)*180/Math.PI+360)%360}
function midpointAlong(points){let lengths=[],total=0;for(let i=1;i<points.length;i++){const d=haversine(points[i-1],points[i]);lengths.push(d);total+=d}let target=total/2;for(let i=1;i<points.length;i++){const d=lengths[i-1];if(target<=d){const t=d?target/d:0;return{lat:points[i-1].lat+(points[i].lat-points[i-1].lat)*t,lng:points[i-1].lng+(points[i].lng-points[i-1].lng)*t}}target-=d}return points[Math.floor(points.length/2)]}
function parseCSVLine(line){
 const out=[];let value='',quoted=false;
 for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(quoted&&line[i+1]==='"'){value+='"';i++}else quoted=!quoted}else if(c===','&&!quoted){out.push(value);value=''}else value+=c}
 out.push(value);return out
}
function openAirportCache(){
 return new Promise(resolve=>{try{const req=indexedDB.open('sho1re1-airport-data',1);req.onupgradeneeded=()=>req.result.createObjectStore('datasets');req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null)}catch(_){resolve(null)}})
}
async function getRunwayDataset(){
 const db=await openAirportCache(),key='ourairports-runways-v1';
 if(db){const cached=await new Promise(resolve=>{try{const q=db.transaction('datasets').objectStore('datasets').get(key);q.onsuccess=()=>resolve(q.result||null);q.onerror=()=>resolve(null)}catch(_){resolve(null)}});if(cached&&Date.now()-cached.savedAt<7*86400000)return cached.csv}
 const urls=['https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/runways.csv','https://cdn.jsdelivr.net/gh/davidmegginson/ourairports-data@main/runways.csv','https://ourairports.com/data/runways.csv'];
 let csv='',failure=null;
 for(const url of urls){try{const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(35000)});if(!response.ok)throw new Error('HTTP '+response.status);csv=await response.text();if(csv.length<10000||!csv.slice(0,500).includes('le_latitude_deg')||!csv.slice(0,500).includes('he_latitude_deg'))throw new Error('Airport dataset response was invalid or incomplete');break}catch(e){failure=e}}
 if(!csv)throw new Error('OurAirports runway database could not be reached. '+(failure&&failure.message||''));
 if(db)try{const tx=db.transaction('datasets','readwrite');tx.objectStore('datasets').put({csv,savedAt:Date.now()},key)}catch(_){}
 return csv
}
async function findNearbyRunways(lat,lng){
 const csv=await getRunwayDataset(),lines=csv.split(/\r?\n/),headers=parseCSVLine(lines.shift()||''),idx=Object.fromEntries(headers.map((h,i)=>[h,i])),out=[];
 const get=(row,key)=>row[idx[key]]||'';
 for(const line of lines){
  if(!line)continue;const row=parseCSVLine(line),closed=get(row,'closed'),surface=get(row,'surface').toUpperCase(),length=Number(get(row,'length_ft'))*.3048,width=Number(get(row,'width_ft'))*.3048;
  if(closed==='1'||!['ASP','CON','BIT','TAR','PEM','MAC'].includes(surface)||!Number.isFinite(length)||length<1500)continue;
  const le={lat:Number(get(row,'le_latitude_deg')),lng:Number(get(row,'le_longitude_deg'))},he={lat:Number(get(row,'he_latitude_deg')),lng:Number(get(row,'he_longitude_deg'))};
  if(!Number.isFinite(le.lat)||!Number.isFinite(le.lng)||!Number.isFinite(he.lat)||!Number.isFinite(he.lng))continue;
  const measured=haversine(le,he);if(measured<1200||measured>length*1.35)continue;
  const center={lat:(le.lat+he.lat)/2,lng:(le.lng+he.lng)/2},distance=haversine({lat,lng},center);if(distance>90000)continue;
  const headingRaw=get(row,'le_heading_degT'),trueHeading=headingRaw===''?NaN:Number(headingRaw),heading=-(Number.isFinite(trueHeading)?trueHeading:bearingBetween(le,he))*Math.PI/180;
  out.push({id:get(row,'id'),airport:get(row,'airport_ident')||'UNKNOWN',name:(get(row,'airport_ident')||'AIRPORT')+' · RWY '+(get(row,'le_ident')||'')+'/'+(get(row,'he_ident')||''),le,he,lat:center.lat,lng:center.lng,length,width:clamp(width||45,25,90),heading,distance,surface,leElevation:Number(get(row,'le_elevation_ft'))*.3048,heElevation:Number(get(row,'he_elevation_ft'))*.3048,source:'OurAirports'});
 }
 out.sort((a,b)=>a.distance-b.distance||b.length-a.length);
 const unique=new Set();return out.filter(r=>{const k=r.airport+'|'+r.id;if(unique.has(k))return false;unique.add(k);return true})
}
function checkRunwayFlatness(candidate,cx,cz){
 const h=candidate.heading,L=candidate.length,heights=[];for(let i=0;i<=20;i++){const t=(i/20-.5)*L*.82,x=cx-Math.sin(h)*t,z=cz-Math.cos(h)*t;heights.push(elevationAt(x,z))}
 const slope=Math.abs(heights[20]-heights[0])/(L*.82),start=heights[0],end=heights[20];let residual=0;
 for(let i=0;i<heights.length;i++){const expected=start+(end-start)*i/20;residual=Math.max(residual,Math.abs(heights[i]-expected))}
 const range=Math.max(...heights)-Math.min(...heights);return{ok:slope<=.04&&residual<=15&&range<=Math.max(28,L*.03),slope,residual,range}
}

function imageLoad(url){return new Promise((resolve,reject)=>{const im=new Image();im.crossOrigin='anonymous';im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Tile unavailable'));im.src=url})}
async function buildTileCanvas(kind){
 const baseX=origin.tileX,baseY=origin.tileY;
 if(kind==='dem'){
  const size=3*TILE,canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#808080';ctx.fillRect(0,0,size,size);
  let successes=0;const jobs=[];
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const x=baseX+dx,y=baseY+dy,url='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+DEM_Z+'/'+x+'/'+y+'.png';jobs.push(imageLoad(url).then(im=>{ctx.drawImage(im,(dx+1)*TILE,(dy+1)*TILE,TILE,TILE);successes++}).catch(()=>{}))}
  await Promise.all(jobs);if(successes===0)throw new Error('dem tiles unavailable');return canvas;
 }
 // Keep the same geographic coverage while fetching real high-zoom map pixels.
 const maxTexture=renderer&&renderer.capabilities?renderer.capabilities.maxTextureSize:2048;
 const mobile=innerWidth<900||/Android|iPhone|iPad/i.test(navigator.userAgent),memory=navigator.deviceMemory||4;const levels=!mobile&&memory>=8&&maxTexture>=4096?2:1,scale=1<<levels,zoom=DEM_Z+levels,side=3*scale,size=side*TILE;
 const canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#87977d';ctx.fillRect(0,0,size,size);
 const startX=(baseX-1)*scale,startY=(baseY-1)*scale,tasks=[];
 for(let iy=0;iy<side;iy++)for(let ix=0;ix<side;ix++)tasks.push({x:startX+ix,y:startY+iy,px:ix*TILE,py:iy*TILE});
 let successes=0,next=0;
 async function worker(){while(next<tasks.length){const t=tasks[next++],urls=['https://tile.opentopomap.org/'+zoom+'/'+t.x+'/'+t.y+'.png','https://tile.openstreetmap.org/'+zoom+'/'+t.x+'/'+t.y+'.png'];for(const url of urls){try{const im=await imageLoad(url);ctx.drawImage(im,t.px,t.py,TILE,TILE);successes++;break}catch(_){}}}}
 const concurrency=mobile?3:Math.min(6,navigator.hardwareConcurrency||4);await Promise.all(Array.from({length:Math.min(concurrency,tasks.length)},()=>worker()));
 if(successes===0)throw new Error('map tiles unavailable');
 $('loadSub').textContent='High-detail terrain · zoom '+zoom+' · '+successes+'/'+tasks.length+' tiles';
 return canvas;
}
function makeHighQualityTerrainTexture(base){
 const ctx=base.getContext('2d'),size=base.width,scale=size/1536;
 ctx.save();ctx.globalCompositeOperation='soft-light';let seed=9137;
 const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
 for(let i=0;i<2600;i++){const x=rand()*size,y=rand()*size,r=(5+rand()*34)*scale;ctx.fillStyle=rand()>.52?'rgba(40,76,43,.24)':'rgba(190,174,119,.19)';ctx.beginPath();ctx.ellipse(x,y,r*(.7+rand()),r*(.35+rand()*.8),rand()*Math.PI,0,Math.PI*2);ctx.fill()}
 ctx.restore();return base;
}
function fallbackHeight(x,z){return 45+20*Math.sin(x*.00055)*Math.cos(z*.00045)+8*Math.sin((x+z)*.0012)}
function readHeightAtPixel(px,py){if(!demData)return fallbackHeight((px/768-.5)*origin.tileSize*3,(py/768-.5)*origin.tileSize*3);const x=clamp(Math.round(px),0,demSize-1),y=clamp(Math.round(py),0,demSize-1),i=(y*demSize+x)*4;return demData[i]*256+demData[i+1]+demData[i+2]/256-32768}
function elevationAt(x,z){const px=384+x/(origin.tileSize*3)*768,py=384+z/(origin.tileSize*3)*768;return readHeightAtPixel(px,py)}
function makeFallbackTexture(){const c=document.createElement('canvas');c.width=768;c.height=768;const x=c.getContext('2d');x.fillStyle='#71896a';x.fillRect(0,0,768,768);for(let i=0;i<1200;i++){const px=Math.random()*768,py=Math.random()*768,r=2+Math.random()*16;x.fillStyle=Math.random()>.5?'rgba(53,83,55,.12)':'rgba(184,172,126,.10)';x.beginPath();x.arc(px,py,r,0,Math.PI*2);x.fill()}x.strokeStyle='rgba(228,217,181,.7)';x.lineWidth=4;x.beginPath();x.moveTo(40,550);x.bezierCurveTo(200,500,270,360,410,390);x.bezierCurveTo(540,420,580,180,740,120);x.stroke();return c}
function makeTerrain(texture){const lowPower=(navigator.deviceMemory||4)<=4||innerWidth<600,seg=lowPower?150:innerWidth<1000?210:270,span=origin.tileSize*3,positions=[],uvs=[],indices=[];for(let j=0;j<=seg;j++){for(let i=0;i<=seg;i++){const x=(i/seg-.5)*span,z=(j/seg-.5)*span,y=elevationAt(x,z);positions.push(x,y,z);uvs.push(i/seg,1-j/seg)}}
for(let j=0;j<seg;j++)for(let i=0;i<seg;i++){const a=j*(seg+1)+i,b=a+1,c=a+seg+1,d=c+1;indices.push(a,c,b,b,c,d)}
const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeVertexNormals();
const tex=new THREE.CanvasTexture(texture);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=true;tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;
const mat=new THREE.MeshStandardMaterial({map:tex,roughness:1,metalness:0});terrainMesh=new THREE.Mesh(g,mat);terrainMesh.receiveShadow=true;worldGroup.add(terrainMesh)}
function makePlane(){
 const group=new THREE.Group();group.rotation.order='YXZ';
 const skin=new THREE.MeshStandardMaterial({color:0x7d8791,metalness:.58,roughness:.42}),edge=new THREE.MeshStandardMaterial({color:0x303a45,metalness:.55,roughness:.38}),canopy=new THREE.MeshStandardMaterial({color:0x183e59,metalness:.5,roughness:.12,transparent:true,opacity:.9}),hot=new THREE.MeshStandardMaterial({color:0xff8b32,emissive:0xff4b12,emissiveIntensity:1.6,metalness:.15,roughness:.25}),rubber=new THREE.MeshStandardMaterial({color:0x10151b,roughness:.92});
 function part(parent,geo,mat,pos,rot){const o=new THREE.Mesh(geo,mat);o.position.set(...pos);if(rot)o.rotation.set(...rot);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}
 const body=part(group,new THREE.CylinderGeometry(.72,.9,13.5,16,1),skin,[0,0,.45],[Math.PI/2,0,0]);
 part(group,new THREE.ConeGeometry(.72,4.2,16),skin,[0,0,-8.35],[-Math.PI/2,0,0]);
 part(group,new THREE.CylinderGeometry(.82,.58,2.1,16),edge,[0,0,7.4],[Math.PI/2,0,0]);
 part(group,new THREE.CylinderGeometry(.52,.34,.55,16),hot,[0,0,8.72],[Math.PI/2,0,0]);
 const flame=part(group,new THREE.ConeGeometry(.34,2.8,12),hot,[0,0,10.25],[Math.PI/2,0,0]);flame.visible=false;group.userData.afterburner=flame;
 const canopyMesh=part(group,new THREE.SphereGeometry(1,18,12),canopy,[0,.68,-2.65]);canopyMesh.scale.set(.63,.62,2.35);
 for(const side of [-1,1]){
  const shape=new THREE.Shape();shape.moveTo(side*.72,-2.4);shape.lineTo(side*10.2,3.5);shape.lineTo(side*8.1,5.15);shape.lineTo(side*.82,2.25);shape.closePath();
  const wing=new THREE.Mesh(new THREE.ShapeGeometry(shape),skin);wing.rotation.x=Math.PI/2;wing.position.y=-.12;wing.castShadow=true;group.add(wing);
  const intake=part(group,new THREE.BoxGeometry(.8,1.15,2.2),edge,[side*1.08,-.18,1.65]);intake.rotation.z=side*-.12;
 }
 part(group,new THREE.BoxGeometry(.3,2.8,2.5),skin,[0,1.35,5.45],[.28,0,0]);
 part(group,new THREE.BoxGeometry(5.8,.18,1.8),skin,[0,.08,5.1]);
 controlModel.aileronL=new THREE.Group();controlModel.aileronL.position.set(-6.7,-.12,2.7);group.add(controlModel.aileronL);part(controlModel.aileronL,new THREE.BoxGeometry(3.2,.12,1.15),edge,[0,0,.15]);
 controlModel.aileronR=new THREE.Group();controlModel.aileronR.position.set(6.7,-.12,2.7);group.add(controlModel.aileronR);part(controlModel.aileronR,new THREE.BoxGeometry(3.2,.12,1.15),edge,[0,0,.15]);
 controlModel.flapL=new THREE.Group();controlModel.flapL.position.set(-4.2,-.1,1.9);group.add(controlModel.flapL);part(controlModel.flapL,new THREE.BoxGeometry(2.6,.12,1.25),edge,[0,0,.3]);
 controlModel.flapR=new THREE.Group();controlModel.flapR.position.set(4.2,-.1,1.9);group.add(controlModel.flapR);part(controlModel.flapR,new THREE.BoxGeometry(2.6,.12,1.25),edge,[0,0,.3]);
 controlModel.elevator=new THREE.Group();controlModel.elevator.position.set(0,.1,5.9);group.add(controlModel.elevator);part(controlModel.elevator,new THREE.BoxGeometry(4.5,.14,1.1),edge,[0,0,.15]);
 controlModel.rudder=new THREE.Group();controlModel.rudder.position.set(0,1.6,5.35);group.add(controlModel.rudder);part(controlModel.rudder,new THREE.BoxGeometry(.14,2.1,1.25),edge,[0,.45,.35]);
 controlModel.gear=new THREE.Group();group.add(controlModel.gear);
 for(const x of [-2.25,2.25]){part(controlModel.gear,new THREE.CylinderGeometry(.12,.12,1.2,10),edge,[x,-.78,1.2],[0,0,Math.PI/2]);part(controlModel.gear,new THREE.CylinderGeometry(.43,.43,.2,12),rubber,[x,-1.38,1.2],[0,0,Math.PI/2])}
 part(controlModel.gear,new THREE.CylinderGeometry(.12,.12,1.05,10),edge,[0,-.72,-6.0]);part(controlModel.gear,new THREE.CylinderGeometry(.34,.34,.18,12),rubber,[0,-1.23,-6.0],[0,0,Math.PI/2]);
 plane=group;scene.add(plane)
}
let cloudGroup;
function makeClouds(){cloudGroup=new THREE.Group();const cloudMat=new THREE.MeshStandardMaterial({color:0xf3f7fb,transparent:true,opacity:.7,roughness:1,depthWrite:false}),geo=new THREE.SphereGeometry(1,7,5),count=64,clouds=new THREE.InstancedMesh(geo,cloudMat,count),dummy=new THREE.Object3D();for(let i=0;i<count;i++){const cx=(Math.random()-.5)*origin.tileSize*2.8,cz=(Math.random()-.5)*origin.tileSize*2.8,cy=850+Math.random()*1100;dummy.position.set(cx+(Math.random()-.5)*95,cy+(Math.random()-.5)*18,cz+(Math.random()-.5)*70);dummy.scale.set(34+Math.random()*34,14+Math.random()*10,28+Math.random()*32);dummy.rotation.y=Math.random()*Math.PI;dummy.updateMatrix();clouds.setMatrixAt(i,dummy.matrix)}clouds.instanceMatrix.needsUpdate=true;cloudGroup.add(clouds);scene.add(cloudGroup)}
function makeRunway(centerX,centerZ,length,width,heading){
 runwayCenter={x:centerX,z:centerZ};runwayLength=length;runwayWidth=width;runwayHeading=heading;
 const g=new THREE.Group();g.position.set(centerX,0,centerZ);g.rotation.y=heading;runwayY=elevationAt(centerX,centerZ);
 const asphalt=new THREE.MeshStandardMaterial({color:0x343b42,roughness:.95}),mark=new THREE.MeshStandardMaterial({color:0xf1f0df,roughness:.8}),lightMat=new THREE.MeshBasicMaterial({color:0x9ce6ff});
 const slab=new THREE.Mesh(new THREE.BoxGeometry(width,1.15,length),asphalt);slab.position.y=runwayY-.5;slab.receiveShadow=true;g.add(slab);
 for(let z=-length/2+65;z<length/2-45;z+=Math.max(38,length/22)){const dash=new THREE.Mesh(new THREE.BoxGeometry(.65,.05,Math.min(24,length/30)),mark);dash.position.set(0,runwayY+.12,z);g.add(dash)}
 for(const side of [-1,1]){const stripe=new THREE.Mesh(new THREE.BoxGeometry(1.25,.05,length-70),mark);stripe.position.set(side*(width/2-3),runwayY+.13,0);g.add(stripe);for(let z=-length/2+18;z<length/2-10;z+=38){const light=new THREE.Mesh(new THREE.SphereGeometry(.62,6,5),lightMat);light.position.set(side*(width/2+3),runwayY+.25,z);g.add(light)}}
 for(const end of [-1,1])for(let i=0;i<8;i++){const bar=new THREE.Mesh(new THREE.BoxGeometry(1.8,.05,14),mark);bar.position.set((i-3.5)*width/10,runwayY+.15,end*(length/2-24));g.add(bar)}
 worldGroup.add(g);const spawnOffset=Math.max(0,length/2-120);
 runwayStart={x:centerX+Math.sin(heading)*spawnOffset,z:centerZ+Math.cos(heading)*spawnOffset}
}
function makeVegetation(){
 const treeGeo=new THREE.ConeGeometry(1,2,5),trunkGeo=new THREE.CylinderGeometry(.18,.28,1,5),green=new THREE.MeshStandardMaterial({color:0x47734c,roughness:1}),trunk=new THREE.MeshStandardMaterial({color:0x5b4732,roughness:1}),tops=new THREE.InstancedMesh(treeGeo,green,430),stems=new THREE.InstancedMesh(trunkGeo,trunk,430),dummy=new THREE.Object3D();let n=0;
 for(let i=0;i<430;i++){const x=(Math.random()-.5)*origin.tileSize*2.7,z=(Math.random()-.5)*origin.tileSize*2.7,dx=x-runwayCenter.x,dz=z-runwayCenter.z,localX=dx*Math.cos(runwayHeading)-dz*Math.sin(runwayHeading),localZ=dx*Math.sin(runwayHeading)+dz*Math.cos(runwayHeading);if(Math.abs(localX)<runwayWidth/2+110&&Math.abs(localZ)<runwayLength/2+100)continue;const ground=elevationAt(x,z),height=7+Math.random()*12,r=2.5+Math.random()*3;dummy.position.set(x,ground+height*.55,z);dummy.scale.set(r,height*.55,r);dummy.rotation.y=Math.random()*6.28;dummy.updateMatrix();tops.setMatrixAt(n,dummy.matrix);dummy.position.set(x,ground+height*.16,z);dummy.scale.set(.7,height*.32,.7);dummy.updateMatrix();stems.setMatrixAt(n,dummy.matrix);n++}
 tops.count=n;stems.count=n;tops.instanceMatrix.needsUpdate=true;stems.instanceMatrix.needsUpdate=true;worldGroup.add(tops,stems)
}
function makeCourse(){
 checkpoints=[];const sx=runwayStart.x,sz=runwayStart.z,h=runwayHeading,localDefs=[[0,-1450,185],[850,-2250,235],[1650,-1200,205],[900,100,175],[-250,350,145]],defs=localDefs.map(([x,z,y])=>[sx+x*Math.cos(h)+z*Math.sin(h),sz-x*Math.sin(h)+z*Math.cos(h),y]),colors=[0x79e4ff,0xffd16b,0x79e4ff,0xffd16b,0x79e4ff],group=new THREE.Group();
 for(let i=0;i<defs.length;i++){const [x,z,agl]=defs[i],y=elevationAt(x,z)+agl,material=new THREE.MeshStandardMaterial({color:colors[i],emissive:colors[i],emissiveIntensity:.8,roughness:.3,metalness:.1}),ring=new THREE.Mesh(new THREE.TorusGeometry(42,3.2,10,40),material);ring.position.set(x,y,z);if(i<defs.length-1){const dx=defs[i+1][0]-x,dz=defs[i+1][1]-z;ring.rotation.y=Math.atan2(dx,dz)}group.add(ring);checkpoints.push({x,y,z,ring,material})}
 scene.add(group);checkpointIndex=0;if(checkpoints[0])checkpoints[0].material.emissiveIntensity=1.6;updateMission()
}
function updateMission(){if(!checkpoints.length)return;const p=plane?plane.position:{x:runwayStart.x,y:runwayY,z:runwayStart.z},gate=checkpoints[checkpointIndex],d=Math.hypot(gate.x-p.x,gate.y-p.y,gate.z-p.z);$('mission').textContent='FLIGHT COURSE · GATE '+(checkpointIndex+1)+'/'+checkpoints.length+' · '+(d>1000?(d/1000).toFixed(1)+' KM':Math.round(d)+' M')+' · '+checkpointScore+' XP'}
function checkCourse(){if(!checkpoints.length)return;const gate=checkpoints[checkpointIndex],d=Math.hypot(gate.x-plane.position.x,gate.y-plane.position.y,gate.z-plane.position.z);if(d<62){gate.material.emissiveIntensity=.15;checkpointScore+=100;checkpointIndex++;if(checkpointIndex>=checkpoints.length){checkpointIndex=0;checkpointScore+=500;notice('COURSE COMPLETE · +600 XP')}else notice('CHECKPOINT '+checkpointIndex+' CLEARED · +100 XP');checkpoints[checkpointIndex].material.emissiveIntensity=1.5;updateMission()}else if(gate.material.emissiveIntensity!==1.5)gate.material.emissiveIntensity=.8+Math.sin(gameTime*3)*.35}
function setFlaps(value){if(value>sim.flaps&&sim.speed>115){notice('FLAP OVERSPEED · REDUCE BELOW 415 KM/H');return}sim.flaps=value;$('flaps').querySelector('span').textContent=sim.flaps===0?'UP':sim.flaps===1?'10°':'25°';if(controlModel.flapL){controlModel.flapL.rotation.x=-.12*sim.flaps;controlModel.flapR.rotation.x=-.12*sim.flaps}}
function setGear(down){sim.gearDown=down;if(controlModel.gear)controlModel.gear.visible=down;$('gear').querySelector('span').textContent=down?'DOWN':'UP'}
function toggleGear(){if(sim.onGround&&sim.gearDown){notice('Landing gear stays down on the runway');return}if(!sim.onGround&&sim.speed>125&&sim.gearDown){notice('GEAR OVERSPEED · REDUCE BELOW 450 KM/H');return}setGear(!sim.gearDown);notice('Landing gear '+(sim.gearDown?'down':'retracted'))}
function crash(title,detail){if(crashed)return;crashed=true;paused=true;$('crashTitle').textContent=title;$('crashText').textContent=detail;$('continueFloat').hidden=true;$('crash').hidden=false;document.body.classList.add('paused')}
function waterLanding(){waterborne=true;paused=true;sim.y=3.8;sim.vy=0;sim.vs=0;sim.vx*=.12;sim.vz*=.12;$('crashTitle').textContent='WATER LANDING';$('crashText').textContent='The aircraft is floating on the water. Continue floating or restart the flight.';$('continueFloat').hidden=false;$('crash').hidden=false;document.body.classList.add('paused');notice('WATER CONTACT · AIRCRAFT FLOATING')}
function restartFlight(){crashed=false;waterborne=false;paused=false;gameTime=0;checkpointIndex=0;checkpointScore=0;checkpoints.forEach((g,i)=>g.material.emissiveIntensity=i===0?1.5:.8);document.body.classList.remove('paused');$('crash').hidden=true;sim.x=runwayStart.x;sim.y=runwayY+2.1;sim.z=runwayStart.z;sim.yaw=runwayHeading;sim.pitch=0;sim.roll=0;sim.pitchRate=0;sim.rollRate=0;sim.yawRate=0;sim.aoa=0;sim.lift=0;sim.speed=0;sim.vx=0;sim.vy=0;sim.vz=0;sim.vs=0;sim.trim=0;sim.throttle=1;sim.engineRPM=.58;sim.fuelKg=3200;sim.onGround=true;sim.brake=false;sim.stall=false;sim.gLoad=1;sim.autopilot=false;sim.targetAltitude=900;sim.targetHeading=runwayHeading;rudderInput=0;stick.x=0;stick.y=0;stick.active=false;stick.pointer=null;$('knob').style.left='50%';$('knob').style.top='50%';$('autopilot').querySelector('span').textContent='OFF';setFlaps(1);setGear(true);plane.position.set(runwayStart.x,sim.y,runwayStart.z);plane.rotation.set(0,runwayHeading,0,'YXZ');$('throttle').value=100;$('throttleValue').textContent='100%';$('brake').querySelector('span').textContent='OFF';$('pause').textContent='PAUSE';notice('Full afterburner · assisted rotation near 235 km/h')}
async function loadBuildings(){const lat=origin.lat+(-sim.z/111320),lng=origin.lng+sim.x/(111320*Math.cos(origin.lat*Math.PI/180)),south=lat-.018,north=lat+.018,west=lng-.018,east=lng+.018;
const q='[out:json][timeout:12];way["building"]('+south+','+west+','+north+','+east+');out center tags;';
try{const res=await fetch('https://overpass-api.de/api/interpreter?data='+encodeURIComponent(q),{signal:AbortSignal.timeout(14000)});if(!res.ok)throw new Error('building service unavailable');const data=await res.json(),elements=(data.elements||[]).slice(0,260),mat=new THREE.MeshStandardMaterial({color:0xb7c2c9,roughness:.94}),geo=new THREE.BoxGeometry(1,1,1),mesh=new THREE.InstancedMesh(geo,mat,Math.max(1,elements.length)),dummy=new THREE.Object3D();let count=0;
for(const el of elements){if(!el.center)continue;const p=worldFromLngLat(el.center.lat,el.center.lon);if(Math.abs(p.x)>origin.tileSize*1.4||Math.abs(p.z)>origin.tileSize*1.4||(Math.abs(p.x-runwayStart.x)<34&&p.z<runwayStart.z+24&&p.z>runwayStart.z-710))continue;const tags=el.tags||{},levels=parseFloat(tags['building:levels'])||0,tagH=parseFloat(tags.height)||0,h=clamp(tagH||levels*3||5+Math.random()*8,3,48),w=8+Math.random()*12,d=7+Math.random()*12;dummy.position.set(p.x,elevationAt(p.x,p.z)+h/2,p.z);dummy.scale.set(w,h,d);dummy.rotation.set(0,Math.random()*.35,0);dummy.updateMatrix();mesh.setMatrixAt(count,dummy.matrix);mesh.setColorAt(count,new THREE.Color().setHSL(.53+Math.random()*.05,.08,.56+Math.random()*.16));count++}
mesh.count=count;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere();worldGroup.add(mesh);buildingsReady=true;notice('Local 3D buildings loaded')}
catch(e){console.warn('3D building data unavailable:',e);notice('Flying over terrain · detailed buildings unavailable')}}

let waterMesh=null,waterUniforms=null;
function makeOcean(){
 const span=origin.tileSize*3;
 const geometry=new THREE.PlaneGeometry(span,span,128,128);
 const material=new THREE.MeshPhysicalMaterial({color:0x287f9e,metalness:.12,roughness:.22,clearcoat:.9,clearcoatRoughness:.16,reflectivity:.65});
 material.onBeforeCompile=shader=>{
  shader.uniforms.uOceanTime={value:0};waterUniforms=shader.uniforms;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uOceanTime;');
  shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
   float wx=position.x; float wz=position.y;
   float d1=0.010*cos(wx*0.010+uOceanTime*1.15)*sin(wz*0.008-uOceanTime*.72);
   float d2=0.007*cos((wx+wz)*0.017-uOceanTime*1.55);
   objectNormal=normalize(vec3(-d1,-d2,1.0));`);
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   float waveA=1.05*sin(wx*0.010+uOceanTime*1.15)*sin(wz*0.008-uOceanTime*.72);
   float waveB=.48*sin((wx+wz)*0.017-uOceanTime*1.55);
   float waveC=.22*sin(wz*.031+uOceanTime*1.9);
   transformed.z += waveA+waveB+waveC;`);
 };
 const mesh=new THREE.Mesh(geometry,material);
 mesh.rotation.x=-Math.PI/2;mesh.position.set(0,.25,0);mesh.frustumCulled=false;
 mesh.renderOrder=0;scene.add(mesh);waterMesh=mesh;
}
function updateOcean(time){if(waterUniforms&&waterUniforms.uOceanTime)waterUniforms.uOceanTime.value=time}

function createScene(){scene=new THREE.Scene();scene.background=new THREE.Color(0x88b8da);scene.fog=new THREE.FogExp2(0x9bbbd0,.000012);camera=new THREE.PerspectiveCamera(67,innerWidth/innerHeight,.2,65000);camera.position.set(0,170,215);
renderer=new THREE.WebGLRenderer({canvas:$('sim'),antialias:false,alpha:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,(innerWidth<900||(navigator.deviceMemory||4)<=4)?1.15:1.5));renderer.setSize(innerWidth,innerHeight,false);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
scene.add(new THREE.HemisphereLight(0xd9edff,0x59664d,1.5));const sun=new THREE.DirectionalLight(0xfff0d5,2.1);sun.position.set(-5000,9000,4000);scene.add(sun);worldGroup=new THREE.Group();scene.add(worldGroup);clock=new THREE.Clock();
const floor=new THREE.Mesh(new THREE.PlaneGeometry(90000,90000),new THREE.MeshBasicMaterial({color:0x8ba77a}));floor.rotation.x=-Math.PI/2;floor.position.y=-45;scene.add(floor);makeOcean();
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio||1,(innerWidth<900||(navigator.deviceMemory||4)<=4)?1.15:1.5));renderer.setSize(innerWidth,innerHeight,false)})}
function cameraUpdate(dt){if(sim.cameraMode===3){const cp=Math.cos(freeCamera.pitch),sp=Math.sin(freeCamera.pitch),sy=Math.sin(freeCamera.yaw),cy=Math.cos(freeCamera.yaw);const offset=v3(sy*cp*freeCamera.distance,sp*freeCamera.distance,cy*cp*freeCamera.distance);const desired=plane.position.clone().add(offset);camera.position.lerp(desired,1-Math.exp(-dt*5));camera.lookAt(plane.position.clone().add(v3(0,2,0)));return}if(sim.cameraMode===1){const pos=plane.position.clone().add(v3(0,1.2,-1.1).applyEuler(plane.rotation));camera.position.lerp(pos,.42);camera.quaternion.slerp(plane.quaternion,.42);return}
const offset=sim.cameraMode===2?v3(-38,22,62):v3(0,13,48),desired=plane.position.clone().add(offset.applyEuler(plane.rotation));camera.position.lerp(desired,1-Math.exp(-dt*(sim.cameraMode===2?1.8:2.8)));const fwd=v3(-Math.sin(sim.yaw)*Math.cos(sim.pitch),Math.sin(sim.pitch),-Math.cos(sim.yaw)*Math.cos(sim.pitch));camera.lookAt(plane.position.clone().add(fwd.multiplyScalar(sim.cameraMode===2?32:22)).add(v3(0,2,0)))}
function assistedTakeoff(reason='ASSISTED TAKEOFF'){
  if(!sim.onGround||!plane)return;
  const ground=elevationAt(sim.x,sim.z),dir=v3(-Math.sin(runwayHeading),0,-Math.cos(runwayHeading));
  const launchSpeed=Math.max(65,Math.hypot(sim.vx,sim.vz));
  sim.vx=dir.x*launchSpeed;sim.vz=dir.z*launchSpeed;sim.vy=8.5;sim.vs=8.5;
  sim.onGround=false;sim.stall=false;sim.pitch=Math.max(sim.pitch,.20);sim.pitchRate=Math.max(sim.pitchRate,.12);
  sim.y=ground+4.5;sim.speed=launchSpeed;plane.position.set(sim.x,sim.y,sim.z);plane.rotation.set(sim.pitch,sim.yaw,sim.roll,'YXZ');
  updateHUD(ground);notice(reason+' · AIRBORNE');
 }
 function updatePhysics(dt){
 gameTime+=dt;
 if(waterborne){sim.vx*=Math.max(0,1-dt*.9);sim.vz*=Math.max(0,1-dt*.9);sim.x+=sim.vx*dt;sim.z+=sim.vz*dt;sim.y=3.8+Math.sin(gameTime*1.35)*.16;sim.pitch*=Math.max(0,1-dt*1.4);sim.roll*=Math.max(0,1-dt*1.8);sim.yaw+=sim.yawRate*dt*.25;plane.position.set(sim.x,sim.y,sim.z);plane.rotation.set(sim.pitch,sim.yaw,sim.roll,'YXZ');sim.speed=Math.hypot(sim.vx,sim.vz);updateHUD(elevationAt(sim.x,sim.z));cameraUpdate(dt);return}
 const oldSpeed=sim.speed;
 let elevator=clamp(-stick.y+sim.trim,-1,1),aileron=clamp(-stick.x,-1,1),rudder=clamp(rudderInput,-1,1);
 // Assisted fighter handling: joystick position sets a predictable target
 // bank and pitch. Active rate damping stops runaway rotation and makes
 // the aircraft follow the pilot's hand accurately.
 if(!sim.autopilot&&!sim.onGround){
  const targetBank=clamp(-stick.x*1.12,-1.18,1.18);
  const targetPitch=clamp(.035-stick.y*.40,-.40,.44);
  aileron=clamp((targetBank-sim.roll)*2.15-sim.rollRate*1.35,-.96,.96);
  elevator=clamp((targetPitch-sim.pitch)*2.35-sim.pitchRate*1.45+sim.trim*.18,-.88,.88);
 }
 if(sim.autopilot&&!sim.onGround){
  if(Math.abs(stick.x)>.18||Math.abs(stick.y)>.18||Math.abs(rudderInput)>.18){sim.autopilot=false;$('autopilot').querySelector('span').textContent='OFF';notice('AUTOPILOT DISCONNECTED · PILOT INPUT')}
  else{
   const hdgErr=Math.atan2(Math.sin(sim.targetHeading-sim.yaw),Math.cos(sim.targetHeading-sim.yaw));
   const altErr=sim.targetAltitude-sim.y;
   const desiredBank=clamp(hdgErr*1.15,-.42,.42);
   aileron=clamp((desiredBank-sim.roll)*2.1-sim.rollRate*.95,-.72,.72);
   const desiredPitch=clamp(altErr*.00055-sim.vs*.027,-.20,.20);
   elevator=clamp((desiredPitch-sim.pitch)*2.5-sim.pitchRate*1.15,-.7,.7);
  }
 }
 // Takeoff rotation assistance: once at takeoff power and speed, smoothly raise the nose to a safe rotation attitude.
 if(sim.onGround&&sim.throttle>.85&&sim.speed>48){
  const rotationCommand=clamp((.20-sim.pitch)*3.6,0,.72);
  elevator=Math.max(elevator,rotationCommand);
 }
 const atmosphereAlt=Math.max(0,sim.y-runwayY),rho=1.225*Math.exp(-atmosphereAlt/8500),windX=sim.windX+Math.sin(gameTime*.21)*.9,windZ=sim.windZ+Math.cos(gameTime*.17)*.7;
 const wind=v3(windX,Math.sin(gameTime*1.7)*.45,windZ),velocity=v3(sim.vx,sim.vy,sim.vz),airVelocity=velocity.clone().sub(wind);
 const attitude=new THREE.Euler(sim.pitch,sim.yaw,sim.roll,'YXZ'),qtn=new THREE.Quaternion().setFromEuler(attitude);
 const forward=v3(0,0,-1).applyQuaternion(qtn).normalize(),right=v3(1,0,0).applyQuaternion(qtn).normalize(),up=v3(0,1,0).applyQuaternion(qtn).normalize();
 let airspeed=airVelocity.length();sim.speed=airspeed;
 const forwardAir=airVelocity.dot(forward),verticalAir=airVelocity.dot(up),sideAir=airVelocity.dot(right);
 sim.aoa=-Math.atan2(verticalAir,Math.max(1,forwardAir));
 const beta=Math.atan2(sideAir,Math.max(1,forwardAir)),q=.5*rho*airspeed*airspeed;
 const authority=clamp(q/5200,.055,1.35),flapCL=sim.flaps===1?.28:sim.flaps===2?.58:0,gearDrag=sim.gearDown&&!sim.onGround?.018:0,brakeDrag=sim.brake&&!sim.onGround?.075:0;
 const targetRPM=clamp(sim.throttle,0,1),spoolRate=targetRPM>sim.engineRPM?1.15:1.55;
 sim.engineRPM+=(targetRPM-sim.engineRPM)*Math.min(1,spoolRate*dt);
 const afterburner=sim.throttle>.92&&!sim.onGround,thrust=sim.fuelKg>0?(sim.engineRPM*.92+.08)*(afterburner?168000:122000):0;
 const mach=airspeed/Math.max(285,340-Math.max(0,atmosphereAlt-11000)*.0025);sim.mach=mach;
 const stallAlpha=clamp(.265-sim.flaps*.018,.205,.265),alphaRatio=sim.aoa/stallAlpha;
 let cl=clamp(.18+5.15*sim.aoa+flapCL,-1.15,1.55);
 const stallBlend=clamp((Math.abs(sim.aoa)-stallAlpha+.035)/.09,0,1);
 if(Math.abs(sim.aoa)>stallAlpha)cl=clamp(cl*(1-stallBlend*.68),-.55,1.05);
 const cd0=.021+gearDrag+brakeDrag+sim.flaps*.012+(afterburner?.002:0);
 const induced=.075*cl*cl,compressibility=mach>.78?Math.pow((mach-.78)/.22,2)*.16:0;
 const cd=cd0+induced+compressibility;
 const dragMagnitude=q*27.87*cd;
 const groundEffect=(sim.onGround||atmosphereAlt<15)?1.22:1;const liftMagnitude=q*27.87*cl*groundEffect;
 let liftDirection=up.clone().addScaledVector(airVelocity.clone().normalize(),-up.dot(airVelocity.clone().normalize()));
 if(liftDirection.lengthSq()<.001)liftDirection.copy(up);liftDirection.normalize();
 const thrustForce=forward.clone().multiplyScalar(thrust);
 const dragForce=airspeed>0.1?airVelocity.clone().normalize().multiplyScalar(-dragMagnitude):v3(0,0,0);
 const liftForce=liftDirection.multiplyScalar(liftMagnitude);
 const sideForce=right.clone().multiplyScalar(-q*27.87*1.15*beta);
 const gravity=v3(0,-9.80665*(9500+sim.fuelKg),0);
 const totalForce=thrustForce.add(dragForce).add(liftForce).add(sideForce).add(gravity);
 const mass=9500+sim.fuelKg;
 let accel=totalForce.multiplyScalar(1/mass);
 if(sim.onGround){accel.y=0;accel.x-=sim.vx*.10;accel.z-=sim.vz*.10;if(sim.brake){accel.x-=sim.vx*.75;accel.z-=sim.vz*.75}}
 sim.vx+=accel.x*dt;sim.vy+=accel.y*dt;sim.vz+=accel.z*dt;
 if(sim.onGround){sim.vy=0;const horizontalSpeed=Math.hypot(sim.vx,sim.vz);if(horizontalSpeed>1){const direction=v3(-Math.sin(sim.yaw),0,-Math.cos(sim.yaw));const along=sim.vx*direction.x+sim.vz*direction.z;sim.vx=direction.x*along;sim.vz=direction.z*along}}
 sim.speed=Math.hypot(sim.vx-wind.x,sim.vy-wind.y,sim.vz-wind.z);
 const flightPath=Math.atan2(sim.vy-wind.y,Math.max(1,Math.hypot(sim.vx-wind.x,sim.vz-wind.z)));
 sim.aoa=sim.pitch-flightPath;
 const buffet=clamp((Math.abs(sim.aoa)-stallAlpha+.015)/.09,0,1);
 sim.stall=!sim.onGround&&(sim.speed<66-sim.flaps*5||Math.abs(sim.aoa)>stallAlpha);
 const controlScale=clamp(authority*(1+clamp(sim.speed/200,0,.65)),.22,2.35);
 // Fighter response: the stick commands a target attitude with stronger authority.
 // Rate damping keeps fast manoeuvres precise without allowing runaway rotation.
 const pitchAccel=elevator*1.45*controlScale-sim.pitchRate*2.25;
 const rollAccel=aileron*2.55*controlScale-sim.rollRate*2.65;
 const coordinatedYaw=sim.speed>12?9.80665*Math.tan(sim.roll)/sim.speed:0;
 const rudderTurnRate=rudder*clamp(sim.speed/90,.45,1)*1.05;
  const yawAccel=(coordinatedYaw+rudderTurnRate-sim.yawRate)*4.2-beta*1.1;
 sim.pitchRate=clamp(sim.pitchRate+pitchAccel*dt,-1.30,1.30);
 sim.rollRate=clamp(sim.rollRate+rollAccel*dt,-1.95,1.95);
 if(sim.onGround){
  // Crosswind creates sideslip, but must not yaw the aircraft while it is parked or rolling straight.
  // Keep the nose aligned with the runway until airborne; deliberate rudder input remains available for steering.
  sim.yawRate=clamp(rudder*0.12*controlScale,-0.16,0.16);
 }else{
  sim.yawRate=clamp(sim.yawRate+yawAccel*dt,-2.35,2.35);
 }
 sim.pitch=clamp(sim.pitch+sim.pitchRate*dt,-1.22,1.22);
 sim.roll=clamp(sim.roll+sim.rollRate*dt,-1.55,1.55);
 sim.yaw+=sim.yawRate*dt;
 if(sim.onGround){
  // Hard-lock heading to the runway: no crosswind drift, yaw integration or idle rudder can steer the parked/rolling jet.
  sim.yaw=runwayHeading;
  sim.yawRate=0;
  sim.pitch=clamp(sim.pitch,-.055,.34);
  sim.roll*=Math.max(0,1-dt*2.8);
  sim.pitchRate*=Math.max(0,1-dt*1.1);
 }
 const fuelFlow=.42+sim.engineRPM*2.6+(afterburner?3.4:0);sim.fuelKg=Math.max(0,sim.fuelKg-fuelFlow*dt);
 if(sim.fuelKg<=0){sim.engineRPM=Math.max(0,sim.engineRPM-dt*.08);if(sim.engineRPM<.02)notice('FUEL EXHAUSTED · ENGINE FLAMEOUT')}
 sim.vs=sim.vy;
 sim.x+=sim.vx*dt;sim.z+=sim.vz*dt;
 const ground=elevationAt(sim.x,sim.z),agl=sim.y-ground;
 if(sim.onGround){
  sim.y=ground+2.1;sim.vy=0;sim.vs=0;
  const runwaySpeed=Math.hypot(sim.vx,sim.vz);
  // Reliable assisted takeoff: use actual ground-roll speed, not an aerodynamic lift estimate that can trap the jet at runway height.
  if(sim.throttle>=.70&&(runwaySpeed>=45||gameTime>=4))assistedTakeoff();
 }else{
  sim.y+=sim.vy*dt;
  const newGround=elevationAt(sim.x,sim.z),newAgl=sim.y-newGround;
  if(newGround<1.5&&sim.y<=4.2&&sim.vy<0){waterLanding();plane.position.set(sim.x,sim.y,sim.z);plane.rotation.set(sim.pitch,sim.yaw,sim.roll,'YXZ');cameraUpdate(dt);updateHUD(newGround);return}
  if(newAgl<18&&sim.gearDown&&sim.speed>65&&sim.vy<0)sim.vy+=Math.min(2.2,(18-newAgl)*.2)*dt;
  if(newAgl<3.5&&sim.vy<0){
   const safe=sim.gearDown&&sim.speed>=62&&sim.speed<=112&&Math.abs(sim.vy)<7&&sim.pitch>-.13&&sim.pitch<.32&&Math.abs(sim.roll)<.25;
   if(safe){sim.onGround=true;sim.y=newGround+2.1;sim.vy=0;sim.vs=0;sim.vx*=.88;sim.vz*=.88;sim.pitch=Math.max(0,sim.pitch);sim.pitchRate=0;sim.rollRate=0;notice('SAFE LANDING · RUNWAY ROLL')}
   else if(newAgl<1.5)crash(!sim.gearDown?'GEAR-UP LANDING':Math.abs(sim.roll)>.25?'WINGTIP STRIKE':'HARD LANDING',!sim.gearDown?'Landing gear was retracted at touchdown.':Math.abs(sim.roll)>.25?'Excessive bank angle at touchdown.':'Excessive descent rate, speed or landing attitude.')
  }
 }
 if(sim.stall&&!sim.onGround){sim.pitchRate-=.28*dt;sim.vy-=Math.max(1.4,(66-sim.speed)*.12)*dt;if(Math.abs(sim.aoa)>stallAlpha+.12)sim.rollRate+=Math.sin(gameTime*18)*.16*dt}
 sim.gLoad=clamp(liftMagnitude*Math.cos(sim.roll)/(mass*9.80665),-2,10);
 plane.position.set(sim.x,sim.y,sim.z);plane.rotation.set(sim.pitch,sim.yaw,sim.roll,'YXZ');
 if(plane.userData.afterburner)plane.userData.afterburner.visible=afterburner;
 if(controlModel.aileronL){controlModel.aileronL.rotation.z=aileron*.18;controlModel.aileronR.rotation.z=-aileron*.18;controlModel.elevator.rotation.x=-elevator*.28;controlModel.rudder.rotation.y=clamp(-sim.yawRate*.1,-.25,.25);controlModel.gear.visible=sim.gearDown;controlModel.flapL.rotation.x=-.1*sim.flaps;controlModel.flapR.rotation.x=-.1*sim.flaps}
 if(checkpoints.length&&!sim.onGround)checkCourse();updateHUD(ground);cameraUpdate(dt)
}
function updateHUD(ground){const agl=Math.max(0,plane.position.y-ground),kmh=sim.speed*3.6,hdg=(-sim.yaw*180/Math.PI+360)%360;$('alt').textContent=Math.round(agl).toLocaleString('en-IN');$('speed').textContent=Math.round(kmh);$('heading').textContent=String(Math.round(hdg)).padStart(3,'0')+'°';$('vsi').textContent=(sim.vs>=0?'+':'')+sim.vs.toFixed(1);$('throttleValue').textContent=Math.round(sim.throttle*100)+'%';$('mach').textContent=sim.mach.toFixed(2);$('aoa').textContent=(sim.aoa*180/Math.PI).toFixed(1)+'°';$('gload').textContent=sim.gLoad.toFixed(1);$('fuel').textContent=Math.round(sim.fuelKg/3200*100)+'%';$('rpm').textContent=Math.round(sim.engineRPM*100)+'%';$('wind').textContent=Math.round(Math.hypot(sim.windX,sim.windZ))+' M/S';$('trim').textContent=(sim.trim>=0?'+':'')+Math.round(sim.trim*100);$('status').textContent=sim.stall?'STALL · LOWER NOSE':sim.onGround?'RUNWAY · '+Math.round(kmh)+' KM/H · PITCH '+(sim.pitch*180/Math.PI).toFixed(0)+'°':sim.brake?'AIR BRAKE · DEPLOYED':sim.autopilot?'AUTOPILOT · ALT '+Math.round(sim.targetAltitude)+' M':'AIRBORNE · '+sim.gLoad.toFixed(1)+' G';$('status').style.color=sim.stall?'#ff9d85':'#fff';if(checkpoints.length)updateMission()}

function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);if(plane&&worldReady){if(!paused&&!crashed)updatePhysics(dt);sendMultiplayerState();updateRemoteJets();updateOcean(gameTime);renderer.render(scene,camera)}}
function setupControls(){
  const leftBase=$('stick'),leftKnob=$('knob'),rightBase=$('stickRight'),rightKnob=$('knobRight');
  const bindAxis=(base,knob,axis)=>{
   const state={active:false,pointer:null};
   function update(e){
    const r=base.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),max=r.width*.32;
    const raw=axis==='y'?dy:dx,offset=clamp(raw,-max,max),value=clamp(offset/max,-1,1);
    if(axis==='y')stick.y=value;else stick.x=value;
    knob.style.left=axis==='x'?'calc(50% + '+offset+'px)':'50%';
    knob.style.top=axis==='y'?'calc(50% + '+offset+'px)':'50%';
   }
   function release(){if(axis==='y')stick.y=0;else stick.x=0;state.active=false;state.pointer=null;knob.style.left='50%';knob.style.top='50%'}
   base.addEventListener('pointerdown',e=>{e.preventDefault();state.active=true;state.pointer=e.pointerId;base.setPointerCapture(e.pointerId);update(e)});
   base.addEventListener('pointermove',e=>{if(state.active&&e.pointerId===state.pointer)update(e)});
   ['pointerup','pointercancel','lostpointercapture'].forEach(type=>base.addEventListener(type,release));
  };
  bindAxis(leftBase,leftKnob,'y');bindAxis(rightBase,rightKnob,'x');
  $('throttle').addEventListener('input',e=>sim.throttle=Number(e.target.value)/100);
$('moreControls').addEventListener('click',()=>{
 const panel=$('advancedControls'),open=panel.hidden;
 panel.hidden=!open;$('moreControls').setAttribute('aria-expanded',String(open));
 $('moreControls').innerHTML=open?'LESS CONTROLS <span>−</span>':'MORE CONTROLS <span>＋</span>';
});
const rudderDown=(value)=>{rudderInput=value};['rudderLeft','rudderRight'].forEach((id,index)=>{const b=$(id),value=index===0?-1:1;b.addEventListener('pointerdown',e=>{e.preventDefault();rudderDown(value);try{b.setPointerCapture(e.pointerId)}catch(_){}});['pointerup','pointercancel','lostpointercapture'].forEach(type=>b.addEventListener(type,()=>rudderDown(0)))});
$('brake').addEventListener('click',()=>{sim.brake=!sim.brake;$('brake').querySelector('span').textContent=sim.brake?'ON':'OFF'});
$('flaps').addEventListener('click',()=>{setFlaps((sim.flaps+1)%3);notice('Flaps '+(sim.flaps===0?'retracted':sim.flaps===1?'10 degrees':'25 degrees'))});
$('gear').addEventListener('click',toggleGear);
$('level').addEventListener('click',()=>{sim.roll=0;sim.pitch=0;sim.rollRate=0;sim.pitchRate=0;sim.yawRate=0;stick.x=0;stick.y=0;$('knob').style.left='50%';$('knob').style.top='50%';$('knobRight').style.left='50%';$('knobRight').style.top='50%';notice('Wings level · attitude stabilized')});
$('autopilot').addEventListener('click',()=>{if(sim.onGround){notice('Autopilot available after takeoff');return}sim.autopilot=!sim.autopilot;if(sim.autopilot){sim.targetAltitude=sim.y;sim.targetHeading=sim.yaw;notice('Autopilot engaged · altitude and heading hold')}else notice('Autopilot disconnected');$('autopilot').querySelector('span').textContent=sim.autopilot?'ON':'OFF'});
$('cam').addEventListener('click',()=>{sim.cameraMode=(sim.cameraMode+1)%4;$('cam').querySelector('span').textContent=['CHASE','COCKPIT','SIDE','FREE'][sim.cameraMode];notice(['Chase camera','Cockpit camera','Cinematic side camera','Free camera · drag to look around'][sim.cameraMode])});
$('continueFloat').addEventListener('click',()=>{waterborne=true;paused=false;$('crash').hidden=true;document.body.classList.remove('paused');$('pause').textContent='PAUSE';notice('FLOATING ON WATER · RESTART ANYTIME')});
$('sim').addEventListener('pointerdown',e=>{if(sim.cameraMode!==3||!worldReady)return;freeCamera.dragging=true;freeCamera.lastX=e.clientX;freeCamera.lastY=e.clientY;try{$('sim').setPointerCapture(e.pointerId)}catch(_){}});
$('sim').addEventListener('pointermove',e=>{if(!freeCamera.dragging||sim.cameraMode!==3)return;const dx=e.clientX-freeCamera.lastX,dy=e.clientY-freeCamera.lastY;freeCamera.lastX=e.clientX;freeCamera.lastY=e.clientY;freeCamera.yaw-=dx*.008;freeCamera.pitch=clamp(freeCamera.pitch+dy*.006,-.22,1.18)});
const stopFreeLook=()=>{freeCamera.dragging=false};$('sim').addEventListener('pointerup',stopFreeLook);$('sim').addEventListener('pointercancel',stopFreeLook);
$('pause').addEventListener('click',()=>{if(crashed)return;paused=!paused;document.body.classList.toggle('paused',paused);$('pause').textContent=paused?'RESUME':'PAUSE';});
$('restart').addEventListener('click',restartFlight);$('exit').addEventListener('click',()=>{const u=new URL('./multiplayer-game.html',location.href);if(mpRoom)u.searchParams.set('server',mpRoom);u.searchParams.set('name',mpName);location.href=u.href;});
$('gps').addEventListener('click',()=>{if(!navigator.geolocation){notice('GPS unavailable');return}notice('Finding nearby airports…');navigator.geolocation.getCurrentPosition(p=>{const u=new URL(location.href);u.searchParams.set('lat',p.coords.latitude.toFixed(6));u.searchParams.set('lng',p.coords.longitude.toFixed(6));location.replace(u.href)},()=>notice('GPS permission or signal unavailable'),{enableHighAccuracy:true,timeout:12000,maximumAge:10000})});
window.addEventListener('keydown',e=>{if(e.key==='ArrowUp'||e.key==='w')stick.y=-1;if(e.key==='ArrowDown'||e.key==='s')stick.y=1;if(e.key==='ArrowLeft'||e.key==='a')stick.x=-1;if(e.key==='ArrowRight'||e.key==='d')stick.x=1;if(e.key==='Shift')sim.throttle=clamp(sim.throttle+.01,0,1);if(e.key==='Control')sim.throttle=clamp(sim.throttle-.01,0,1);if(e.key.toLowerCase()==='f')setFlaps((sim.flaps+1)%3);if(e.key.toLowerCase()==='g')toggleGear();if(e.key.toLowerCase()==='c')$('cam').click();if(e.key.toLowerCase()==='p')$('autopilot').click();if(e.key==='[')sim.trim=clamp(sim.trim-.01,-.2,.2);if(e.key===']')sim.trim=clamp(sim.trim+.01,-.2,.2);if(e.key.toLowerCase()==='q')rudderInput=-1;if(e.key.toLowerCase()==='e')rudderInput=1;if(e.key==='Escape')$('pause').click();$('throttle').value=Math.round(sim.throttle*100)});
window.addEventListener('keyup',e=>{if(['ArrowUp','w','ArrowDown','s'].includes(e.key))stick.y=0;if(['ArrowLeft','a','ArrowRight','d'].includes(e.key))stick.x=0;if(['q','e'].includes(e.key.toLowerCase()))rudderInput=0})}
async function initialize(){if(!window.THREE){$('loadTitle').textContent='3D ENGINE FAILED';$('loadSub').textContent='Check your connection and reload';return}
const params=new URLSearchParams(location.search),qlat=Number(params.get('lat')),qlng=Number(params.get('lng'));
 if(params.has('lat')&&params.has('lng')&&Number.isFinite(qlat)&&Number.isFinite(qlng)&&Math.abs(qlat)<=90&&Math.abs(qlng)<=180){origin.lat=qlat;origin.lng=qlng}
 mpRoom=params.get('server')||'';mpName=(params.get('name')||localStorage.getItem('sho1re1_mp_name')||'Pilot').slice(0,24);
 createScene();setupControls();$('loadSub').textContent='Loading OurAirports global runway database';
 const reference={lat:origin.lat,lng:origin.lng},candidates=await findNearbyRunways(reference.lat,reference.lng);
 if(!candidates.length)throw new Error('No suitable paved airport runway found within 90 km. No aircraft was spawned.');
 let selected=null,demMap=null;
 for(const candidate of candidates.slice(0,30)){
  initializeOrigin(candidate.lat,candidate.lng);
  try{demMap=await buildTileCanvas('dem');demSize=demMap.width;demData=demMap.getContext('2d',{willReadFrequently:true}).getImageData(0,0,demSize,demSize).data}catch(_){continue}
  const flat=checkRunwayFlatness(candidate,sim.x,sim.z);if(flat.ok){selected={...candidate,centerX:sim.x,centerZ:sim.z,flat};break}
 }
 if(!selected)throw new Error('Nearby runways were found, but none passed the flat-runway terrain check. No aircraft was spawned.');
 airportInfo=selected;runwayHeading=selected.heading;runwayLength=selected.length;runwayWidth=selected.width;
 $('loadSub').textContent='Preparing '+(selected.airport||'airport')+' · '+(selected.name||'runway');
 const mapCanvas=await buildTileCanvas('map');textureCanvas=makeHighQualityTerrainTexture(mapCanvas);demCanvas=demMap;
 makeTerrain(textureCanvas);makeRunway(selected.centerX,selected.centerZ,selected.length,selected.width,selected.heading);
 makeVegetation();makePlane();makeClouds();
 sim.x=runwayStart.x;sim.z=runwayStart.z;sim.y=runwayY+2.1;sim.yaw=runwayHeading;sim.pitch=0;sim.roll=0;sim.speed=0;sim.vx=0;sim.vy=0;sim.vz=0;sim.throttle=1;sim.engineRPM=.58;sim.fuelKg=3200;sim.vs=0;sim.onGround=true;sim.stall=false;sim.autopilot=false;sim.targetAltitude=900;sim.targetHeading=runwayHeading;
 plane.position.set(sim.x,sim.y,sim.z);plane.rotation.set(0,runwayHeading,0,'YXZ');
 makeCourse();setFlaps(1);setGear(true);$('throttle').value=100;$('throttleValue').textContent='100%';worldReady=true;setTimeout(()=>{if(sim.onGround&&!paused&&!crashed)assistedTakeoff('TAKEOFF WATCHDOG')},2800);
 $('mission').textContent=(selected.name||selected.airport+' RUNWAY')+' · '+(selected.length/1000).toFixed(2)+' KM · '+selected.surface+' · OURAIRPORTS · FLATNESS VERIFIED';
 $('networkStatus').textContent=mpRoom?'CONNECTING TO SERVER…':'OPEN FROM MAIN MAP SERVER';
 $('loading').classList.add('hide');setTimeout(()=>$('loading').remove(),550);
 notice('Full afterburner · assisted rotation near 235 km/h');loadBuildings();connectMultiplayer();animate()}
window.addEventListener('pagehide',()=>{clearTimeout(mpReconnectTimer);if(mpSocket)mpSocket.close()});
initialize().catch(e=>{console.error(e);$('loadTitle').textContent='AIRPORT UNAVAILABLE';$('loadSub').textContent=e.message||'No suitable flat airport found';$('networkStatus').textContent='NO AIRCRAFT SPAWNED';});
})();
