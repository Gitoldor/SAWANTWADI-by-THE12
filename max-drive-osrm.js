/* Sho1re1 MAX Drive — OpenFreeMap visual basemap + Valhalla road-following movement.
   MAX-only module. Uses the existing Leaflet map; does not alter post/place/GPS markers. */
(() => {
  'use strict';
  if (window.__sho1re1MaxDriveLoaded) return;
  let mapRef;
  try { mapRef = map; } catch (_) {}
  if (!mapRef || !window.L) return;

  let SPEED_MPS = 15; // live speed; gear taps adjust without a fixed upper limit
  let activeVehicle={id:'on_foot',name:'On Foot',speedKmh:5,price:0,maintenanceUntil:Infinity};
  let maintenanceExpiredShown=false;
  const ROUTE_LOOKAHEAD_METERS = 1800;
  const ROUTER = 'https://valhalla1.openstreetmap.de';
  let lastValhallaRequestAt=0, valhallaQueue=Promise.resolve();
  let active=false, loading=false, car=null, routeLine=null, raf=0;
  let ui=null, driveButton=null, joystickBase=null, joystickKnob=null, status=null, garagePanel=null, exitVehicleButton=null, branchLines=[], branchFetchKey='', branchFetchBusy=false, branchFetchVersion=0, speedFlashTimer=0, lastJunctionRefresh=0;
  let joystick={x:0,y:0,active:false};
  let joystickHeadingBase=0;
  let routePoints=[], routeLengths=[], routeDistance=0, routeTotal=0, routeSegmentIndex=0, routeSegmentStart=0;
  let lastFrame=0, lastRouteAt=0, lastHeading=null, currentPoint=null, currentHeading=0, routeBusy=false, routeSteps=[], routeTurnShown=null;
  let roadMapEnabled=false, lastCameraBearing=null, rotationWrapper=null, cameraAngle=0;
  let townRoadLayer=null,townRoadLoadStarted=false,branchRenderer=null;
  let mapInteractionState=null, lastSteerRouteAt=0, selectedBranch=null, selectedBranchLine=null, selectedBranchCommit=false;
  let junctionOptions=[], junctionRouteDistance=Infinity, waitingForJunctionChoice=false;
  let committedJunctionNodeId=null, committedJunctionPoint=null;
  let townRoadGeometry=[];
  let driveRevision=0, driveFacingBack=false, uTurnButton=null,vehicleMode='car',pendingRespawnPoint=null;
  let lastVisualPoint=null,lastVisualHeading=NaN,experiencePaused=false;
  let backgroundPaused=!!document.hidden;

  const style=document.createElement('style');
  style.textContent=`
    /* Sho1re1's native white-glass control language: restrained, rounded,
       black typography, soft shadows and the same Inter type system. */
    #sho1re1-drive-button{display:none!important;
      position:fixed;left:auto;right:18px;top:auto;bottom:calc(22px + env(safe-area-inset-bottom));
      transform:translateY(10px) scale(.96);z-index:1000002;
      border:1px solid rgba(0,0,0,.10);border-radius:999px;padding:13px 24px;
      background:rgba(255,255,255,.94);color:#111;
      font:800 13px Inter,system-ui,sans-serif;letter-spacing:.045em;
      box-shadow:0 10px 28px rgba(0,0,0,.20),inset 0 1px 0 rgba(255,255,255,.9);
      backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
      opacity:0;pointer-events:none;
      transition:opacity .24s ease,transform .42s cubic-bezier(.22,1,.36,1),box-shadow .2s ease;
      cursor:pointer;touch-action:manipulation;
    }
    body:not(.sho-map-only) #sho1re1-drive-button{
      opacity:1;pointer-events:auto;transform:translateY(0) scale(1)
    }
    body.sho-map-only #sho1re1-drive-button{
      opacity:1;pointer-events:auto;transform:translateY(0) scale(1)
    }
    #sho1re1-drive-button:active{transform:translateY(1px) scale(.96);box-shadow:0 4px 12px rgba(0,0,0,.16)}
    #sho1re1-drive-ui #sho1re1-map-skin-button{
      position:absolute;right:15px;bottom:calc(245px + env(safe-area-inset-bottom));
      z-index:8;width:58px;height:58px;min-height:58px;padding:0;
      border:0;border-radius:24px;background:rgba(255,255,255,.92);
      box-shadow:0 16px 40px rgba(0,0,0,.24),0 4px 10px rgba(0,0,0,.10);
      display:flex;align-items:center;justify-content:center;
      pointer-events:auto;touch-action:manipulation;
      transition:transform .42s cubic-bezier(.16,1.5,.3,1),background .25s ease,box-shadow .3s ease
    }
    #sho1re1-drive-ui #sho1re1-map-skin-button .map-icon{pointer-events:none}
    #sho1re1-drive-ui #sho1re1-map-skin-button:active{background:rgba(255,255,255,.92);color:#111;transform:scale(.92)}
    #sho1re1-drive-ui{
      position:fixed;inset:0;z-index:1000003;pointer-events:none;
      font-family:Inter,system-ui,sans-serif;color:#111
    }
    #sho1re1-drive-status{display:none!important}
    .sho1re1-drive-marker-instructions{
      width:150px!important;max-width:calc(100vw - 42px)!important;padding:7px 11px!important;
      border:1px solid rgba(0,0,0,.12)!important;border-radius:14px!important;
      background:rgba(255,255,255,.96)!important;color:#111!important;
      box-shadow:0 6px 20px rgba(0,0,0,.22)!important;
      font:800 10px/1.35 Inter,system-ui,sans-serif!important;
      white-space:normal!important;text-align:center;pointer-events:none
    }
    .sho1re1-drive-marker-instructions:before{display:none!important}
    #sho1re1-joy-base{
      position:absolute;right:14px;bottom:calc(110px + env(safe-area-inset-bottom));
      width:142px;height:142px;border-radius:50%;
      border:1px solid rgba(0,0,0,.14);
      background:radial-gradient(circle at 35% 28%,rgba(255,255,255,.98),rgba(255,255,255,.84) 62%,rgba(235,237,240,.94));
      box-shadow:0 12px 32px rgba(0,0,0,.20),inset 0 1px 2px rgba(255,255,255,.95);
      backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
      pointer-events:auto;touch-action:none;cursor:grab
    }
    #sho1re1-joy-base:active{cursor:grabbing}
    #sho1re1-joy-base:before{
      content:'DRIVE';position:absolute;inset:0;display:grid;place-items:center;
      color:rgba(0,0,0,.34);font-size:10px;font-weight:800;letter-spacing:.16em;
      pointer-events:none
    }
    #sho1re1-drive-ui.sho1re1-walking #sho1re1-joy-base:before{content:'WALK'}
    #sho1re1-drive-ui.sho1re1-walking #sho1re1-speed-gears,
    #sho1re1-drive-ui.sho1re1-walking #sho1re1-exit-vehicle,
    #sho1re1-drive-ui.sho1re1-walking #sho1re1-uturn{display:none!important}
    #sho1re1-exit-vehicle{position:absolute;right:18px;bottom:calc(265px + env(safe-area-inset-bottom));min-height:42px;padding:0 15px;border-radius:14px;font-size:10px;letter-spacing:.04em;pointer-events:auto;z-index:7}
    #sho1re1-joy-knob{
      position:absolute;left:50%;top:50%;width:56px;height:56px;
      transform:translate(-50%,-50%);border-radius:50%;
      border:1px solid rgba(0,0,0,.12);
      background:linear-gradient(145deg,#fff,#e8eaed);
      box-shadow:0 4px 13px rgba(0,0,0,.20),inset 0 1px 1px #fff;
      pointer-events:none;will-change:left,top
    }
    #sho1re1-speed-gears{
      position:absolute;left:16px;bottom:calc(110px + env(safe-area-inset-bottom));
      display:flex;gap:9px;pointer-events:auto;z-index:5
    }
    #sho1re1-drive-ui button{
      color:#111;background:rgba(255,255,255,.94);
      border:1px solid rgba(0,0,0,.12);
      box-shadow:0 5px 16px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.95);
      font-family:Inter,system-ui,sans-serif;font-weight:800;
      backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
      cursor:pointer;touch-action:manipulation;
      transition:background .16s ease,transform .16s ease,box-shadow .16s ease
    }
    #sho1re1-drive-ui button:active{
      background:#111;color:#fff;transform:scale(.95);
      box-shadow:0 2px 8px rgba(0,0,0,.16)
    }
    #sho1re1-garage-button{position:absolute;left:16px;bottom:calc(165px + env(safe-area-inset-bottom));width:42px;height:42px;padding:0;border-radius:14px;font-size:0;pointer-events:auto;z-index:6;display:grid;place-items:center}
    #sho1re1-garage-button svg{width:21px;height:21px;display:block}
    #sho1re1-garage-panel{position:absolute;left:14px;bottom:calc(382px + env(safe-area-inset-bottom));width:min(350px,calc(100vw - 28px));max-height:min(62vh,520px);overflow:auto;padding:14px;border:1px solid rgba(0,0,0,.1);border-radius:22px;background:rgba(255,255,255,.97);box-shadow:0 18px 55px rgba(0,0,0,.24);pointer-events:auto;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px)}
    #sho1re1-garage-panel[hidden]{display:none}
    #sho1re1-garage-panel h3{margin:0 0 5px;font:800 16px Inter,system-ui,sans-serif}
    #sho1re1-garage-panel p{margin:0 0 12px;color:#666;font:500 10px/1.5 Inter,system-ui,sans-serif}
    .sho1re1-garage-car{display:flex;align-items:center;gap:10px;padding:11px 0;border-top:1px solid rgba(0,0,0,.07)}
    .sho1re1-garage-car-info{min-width:0;flex:1}
    .sho1re1-garage-car-info strong{display:block;font:800 12px Inter,system-ui,sans-serif}
    .sho1re1-garage-car-info small{display:block;margin-top:3px;color:#777;font:600 9px Inter,system-ui,sans-serif}
    .sho1re1-garage-car button{min-width:86px;height:34px;padding:0 10px;border-radius:12px;font-size:10px}
    #sho1re1-garage-close{float:right;width:30px;height:30px;border-radius:50%;font-size:16px}
    #sho1re1-uturn{
      position:absolute;right:112px;bottom:calc(265px + env(safe-area-inset-bottom));
      width:42px;height:42px;padding:0;border-radius:14px;
      font-size:0;pointer-events:auto;display:grid;place-items:center;z-index:8
    }
    #sho1re1-uturn svg{width:21px;height:21px;display:block}
    #sho1re1-uturn[data-reversed="true"]{
      background:#111;color:#fff;border-color:#111;
      box-shadow:0 0 0 2px rgba(255,255,255,.72),0 5px 16px rgba(0,0,0,.2)
    }
    .sho1re1-gear{
      width:40px;height:34px;border-radius:13px;font-size:17px
    }
    #sho1re1-speed-popup{
      position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);
      width:min(310px,calc(100vw - 42px));padding:19px;border-radius:22px;
      border:1px solid rgba(0,0,0,.1);background:rgba(255,255,255,.97);
      box-shadow:0 18px 55px rgba(0,0,0,.24),inset 0 1px 0 #fff;
      color:#111;pointer-events:auto;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px)
    }
    #sho1re1-speed-popup[hidden]{display:none}
    #sho1re1-speed-popup h3{margin:0 0 6px;font:800 15px Inter,system-ui,sans-serif}
    #sho1re1-speed-popup p{margin:0 0 14px;color:#666;font:500 11px Inter,system-ui,sans-serif}
    #sho1re1-speed-value{
      box-sizing:border-box;width:100%;height:48px;padding:0 13px;
      border:1px solid rgba(0,0,0,.16);border-radius:13px;background:#f7f7f8;
      color:#111;font:700 17px Inter,system-ui,sans-serif;outline:none
    }
    #sho1re1-speed-value:focus{border-color:#111;box-shadow:0 0 0 3px rgba(0,0,0,.07)}
    #sho1re1-speed-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}
    #sho1re1-speed-actions button{min-width:82px;height:38px;border-radius:12px;font-size:12px}
    #sho1re1-speed-actions [data-speed-cancel]{background:#f0f0f1!important;color:#222!important;box-shadow:none!important}
    #sho1re1-drive-ui[hidden]{display:none}
    @media(max-width:380px){
      #sho1re1-joy-base{width:128px;height:128px;right:12px;bottom:calc(110px + env(safe-area-inset-bottom))}
      #sho1re1-speed-gears{left:12px;bottom:calc(110px + env(safe-area-inset-bottom))}
      #sho1re1-uturn{right:104px;bottom:calc(250px + env(safe-area-inset-bottom))}
      #sho1re1-garage-button{left:12px;bottom:calc(165px + env(safe-area-inset-bottom))}
      #sho1re1-joy-knob{width:52px;height:52px}
    }
    @media(prefers-reduced-motion:reduce){
      #sho1re1-drive-ui button,#sho1re1-drive-button{transition:none}
    }
    body.sho1re1-driving .leaflet-control-container{display:none!important}
  `;
  style.textContent+=`
    /* Garage redesign: compact mobile-first vehicle collection sheet. */
    #sho1re1-garage-panel{
      position:fixed;left:50%;right:auto;bottom:calc(12px + env(safe-area-inset-bottom));
      transform:translateX(-50%);width:min(520px,calc(100vw - 20px));
      max-height:min(76dvh,680px);display:flex;flex-direction:column;gap:0;
      overflow:hidden;padding:10px 14px 14px;border:1px solid rgba(0,0,0,.08);
      border-radius:28px;background:rgba(250,250,251,.97);
      box-shadow:0 24px 70px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.95);
      backdrop-filter:blur(24px) saturate(1.35);-webkit-backdrop-filter:blur(24px) saturate(1.35);
      z-index:1000010;box-sizing:border-box
    }
    #sho1re1-garage-panel[hidden]{display:none}
    .sho1re1-garage-handle{width:38px;height:4px;border-radius:9px;background:#d5d5d8;margin:0 auto 13px;flex:none}
    .sho1re1-garage-header{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:0 2px 12px;flex:none}
    .sho1re1-garage-header small{display:block;color:#85858b;font:800 9px Inter,system-ui,sans-serif;letter-spacing:.14em}
    #sho1re1-garage-panel h3{margin:5px 0 3px;color:#111;font:800 23px/1.1 Inter,system-ui,sans-serif;letter-spacing:-.045em}
    #sho1re1-garage-panel .sho1re1-garage-header p{margin:0;color:#777;font:500 11px Inter,system-ui,sans-serif}
    #sho1re1-garage-close{float:none;flex:none;width:34px;height:34px;border:1px solid rgba(0,0,0,.08);border-radius:50%;background:#fff;color:#222;font-size:20px;box-shadow:0 3px 10px rgba(0,0,0,.06)}
    .sho1re1-garage-note{flex:none;padding:9px 11px;margin:0 0 9px;border-radius:12px;background:#f0f0f2;color:#68686e;font:600 9px/1.4 Inter,system-ui,sans-serif}
    .sho1re1-garage-note span{padding:0 4px;color:#b0b0b5}
    #sho1re1-garage-list{overflow:auto;overscroll-behavior:contain;min-height:0;padding:0 1px 3px;scrollbar-width:thin}
    .sho1re1-garage-car{display:flex;align-items:center;gap:11px;padding:10px;margin:0 0 8px;border:1px solid rgba(0,0,0,.065);border-radius:18px;background:rgba(255,255,255,.88);box-shadow:0 3px 12px rgba(0,0,0,.035)}
    .sho1re1-garage-vehicle-art{width:54px;height:54px;flex:none;display:grid;place-items:center;border-radius:15px;background:linear-gradient(145deg,#f1f2f4,#e5e6e9);color:#292a2d}
    .sho1re1-garage-vehicle-art svg{width:34px;height:34px;stroke:currentColor;fill:none;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round}
    .sho1re1-garage-car-info{min-width:0;flex:1}
    .sho1re1-garage-car-info strong{display:block;color:#171719;font:800 12px Inter,system-ui,sans-serif}
    .sho1re1-garage-car-info small{display:block;margin-top:5px;color:#777;font:600 9px/1.35 Inter,system-ui,sans-serif}
    .sho1re1-garage-state{display:inline-flex;align-items:center;margin-top:5px;padding:3px 7px;border-radius:20px;background:#f0f0f2;color:#626268;font:800 8px Inter,system-ui,sans-serif;letter-spacing:.04em}
    .sho1re1-garage-state.is-ready{background:#eaf4ed;color:#287443}
    .sho1re1-garage-state.is-expired{background:#f8eeee;color:#a14c4c}
    .sho1re1-garage-car button{min-width:76px;height:35px;padding:0 10px;border:0;border-radius:12px;background:#111;color:#fff;font:800 9px Inter,system-ui,sans-serif;white-space:nowrap;box-shadow:0 4px 10px rgba(0,0,0,.12)}
    .sho1re1-garage-car button:active{transform:scale(.96)}
    @media(max-width:380px){#sho1re1-garage-panel{width:calc(100vw - 14px);bottom:calc(7px + env(safe-area-inset-bottom));padding:9px 11px 11px;border-radius:24px}.sho1re1-garage-vehicle-art{width:47px;height:47px}.sho1re1-garage-car{gap:8px;padding:8px}.sho1re1-garage-car button{min-width:68px;padding:0 8px}}
    @media(prefers-reduced-motion:reduce){.sho1re1-garage-car button{transition:none}}
  `;
  document.head.appendChild(style);

  function hasMaxAccess(){
    const a=window.Sho1re1Pro;
    const plan=String(a&&a.getPlanId?a.getPlanId()||'':'').trim().toUpperCase();
    const feature=!!(a&&typeof a.hasFeature==='function'&&a.hasFeature('max_drive'));
    return !!(a&&a.getCached()===true&&(plan.includes('MAX')||feature));
  }
  function setStatus(v){
    if(status)status.textContent=String(v||'');
    let marker=null;
    try{if(window.Sho1re1Plane&&window.Sho1re1Plane.isActive&&window.Sho1re1Plane.isActive()&&window.Sho1re1Plane.getMarker)marker=window.Sho1re1Plane.getMarker()}catch(_){}
    marker=marker||car;
    if(!marker)return;
    const message=String(v||'');
    try{
      if(marker.getTooltip())marker.setTooltipContent(message);
      else marker.bindTooltip(message,{permanent:true,direction:'top',offset:[0,-28],className:'sho1re1-drive-marker-instructions',opacity:.98});
      if(!marker.isTooltipOpen())marker.openTooltip();
    }catch(_){}
  }
  function junctionGraphReady(){
    const graph=window.Sho1re1RoadGraph;
    if(!graph||!currentPoint)return false;
    try{return typeof graph.hasCoverage==='function'&&graph.hasCoverage(currentPoint)}catch(_){return false}
  }
  function simplifyTownLine(coords,toleranceMeters=1.25){
    if(!Array.isArray(coords)||coords.length<3)return coords;
    const cos=Math.cos(Number(coords[0][0])*Math.PI/180);
    const xy=p=>({x:Number(p[1])*111320*cos,y:Number(p[0])*110540});
    const points=coords.map(xy),keep=new Uint8Array(coords.length);
    keep[0]=1;keep[coords.length-1]=1;
    const stack=[[0,coords.length-1]],limit=toleranceMeters*toleranceMeters;
    while(stack.length){
      const pair=stack.pop(),first=pair[0],last=pair[1],a=points[first],b=points[last];
      const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy;
      let best=limit,index=-1;
      for(let i=first+1;i<last;i++){
        const p=points[i],t=den?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/den)):0;
        const ex=p.x-(a.x+t*dx),ey=p.y-(a.y+t*dy),sq=ex*ex+ey*ey;
        if(sq>best){best=sq;index=i;}
      }
      if(index!==-1){keep[index]=1;stack.push([first,index],[index,last]);}
    }
    const result=[];
    for(let i=0;i<coords.length;i++)if(keep[i])result.push(coords[i]);
    return result;
  }
  function isWithinSawantwadi(point){
    if(!point)return false;
    const p=window.Sho1re1World&&window.Sho1re1World.canonical
      ?window.Sho1re1World.canonical(point):point;
    return !!p&&p.lat>=15.82&&p.lat<=16.00&&p.lng>=73.73&&p.lng<=73.92;
  }
  function drawTownRoadLayer(lines){
    if(!Array.isArray(lines)||!lines.length)return false;
    if(townRoadLayer&&mapRef.hasLayer(townRoadLayer))mapRef.removeLayer(townRoadLayer);
    townRoadGeometry=lines;
    // Keep the town roads above the MapLibre GL basemap instead of sharing
    // Leaflet's default overlay pane, where the GL canvas can cover them.
    const paneName='sho1re1TownRoadsPane';
    const pane=mapRef.getPane(paneName)||mapRef.createPane(paneName);
    pane.style.zIndex='650';
    pane.style.pointerEvents='auto';
    // Keep the original OSM geometry for accurate tap-to-road snapping,
    // but draw a lightly simplified copy to reduce Canvas vertices.
    const world=window.Sho1re1World;
    const reference=mapRef.getCenter();
    const displayLines=lines.map(line=>{
      const path=world&&world.unwrapPath
        ?world.unwrapPath(line,reference).map(p=>[p.lat,p.lng])
        :line;
      return simplifyTownLine(path,3.0);
    }).filter(line=>line.length>1);
    const renderer=L.canvas({pane:paneName});
    // Render the existing highlighted road geometry as a compact asphalt
    // surface with a subtle edge and broken white centre markings.
    // Keep the original geometry and the asphalt stroke interactive so
    // road snapping and tap-to-drive continue to use the same coordinates.
    const roadEdge=L.polyline(displayLines,{
      pane:paneName,renderer,color:'#111315',weight:10,opacity:.98,
      lineCap:'round',lineJoin:'round',interactive:false,smoothFactor:1.4
    }).addTo(mapRef);
    const asphalt=L.polyline(displayLines,{
      pane:paneName,renderer,color:'#292c30',weight:7,opacity:1,
      lineCap:'round',lineJoin:'round',interactive:true,bubblingMouseEvents:false,smoothFactor:1.4
    }).addTo(mapRef);
    const centreMarks=L.polyline(displayLines,{
      pane:paneName,renderer,color:'#f5f5f3',weight:1.15,opacity:.92,
      dashArray:'7 9',dashOffset:'0',lineCap:'butt',lineJoin:'round',
      interactive:false,smoothFactor:1.4
    }).addTo(mapRef);
    townRoadLayer=L.layerGroup([roadEdge,asphalt,centreMarks]).addTo(mapRef);
    asphalt.on('click',e=>{
      if(!active||!e.latlng)return;
      if(e.originalEvent)L.DomEvent.stopPropagation(e.originalEvent);
      jumpCarToRoad(e.latlng);
    });
    townRoadLayer.bringToFront();
    return true;
  }
  function nearestTownRoadSegment(point,preferredHeading=currentHeading){
    if(!point||!townRoadGeometry.length)return null;
    const cos=Math.cos(point.lat*Math.PI/180),world=window.Sho1re1World;
    const toXY=p=>{
      const raw={lat:Number(p[0]),lng:Number(p[1])};
      const near=world&&world.nearestCopy?world.nearestCopy(raw,point):raw;
      return {x:(near.lng-point.lng)*111320*cos,y:(near.lat-point.lat)*110540};
    };
    let best=null,bestSq=Infinity;
    for(const line of townRoadGeometry){
      if(!Array.isArray(line)||line.length<2)continue;
      for(let i=1;i<line.length;i++){
        const a=line[i-1],b=line[i];
        if(!a||!b)continue;
        const A=toXY(a),B=toXY(b),dx=B.x-A.x,dy=B.y-A.y;
        const denom=dx*dx+dy*dy;
        if(denom<.01)continue;
        const t=Math.max(0,Math.min(1,(-(A.x*dx+A.y*dy))/denom));
        const x=A.x+t*dx,y=A.y+t*dy,sq=x*x+y*y;
        if(sq>=bestSq)continue;
        const near=L.latLng(
          point.lat+(A.y+dy*t)/110540,
          point.lng+(A.x+dx*t)/(111320*cos)
        );
        bestSq=sq;
        best={point:near,distance:Math.sqrt(sq),bearing:bearing(
          L.latLng(Number(a[0]),Number(a[1])),
          L.latLng(Number(b[0]),Number(b[1]))
        )};
      }
    }
    if(!best)return null;
    const reverse=(best.bearing+180)%360;
    best.heading=angleDifference(best.bearing,preferredHeading)<=angleDifference(reverse,preferredHeading)
      ?best.bearing:reverse;
    return best;
  }
  async function jumpCarToRoad(point){
    if(!active||!point)return false;
    const revision=++driveRevision;
    const target=L.latLng(point.lat,point.lng);
    const road=nearestTownRoadSegment(target);
    const hasTownRoad=!!(road&&road.distance<65);
    const snapOrigin=hasTownRoad?road.point:target;
    const preferredHeading=hasTownRoad?road.heading:null;
    clearRoute();
    routeBusy=false;
    joyEnd();
    lastHeading=null;lastRouteAt=0;lastSteerRouteAt=0;
    committedJunctionNodeId=null;committedJunctionPoint=null;
    selectedBranch=null;selectedBranchLine=null;selectedBranchCommit=false;
    waitingForJunctionChoice=false;
    setStatus('FINDING THE ROAD YOU TAPPED…');
    try{
      // A town-overlay tap uses its exact OSM segment and a gentle heading
      // constraint. Everywhere else, Valhalla searches all road directions.
      let snapped;
      try{
        snapped=await snapToRoad(snapOrigin,preferredHeading,55);
        const maxDistance=hasTownRoad?45:85;
        if(snapped.distance>maxDistance)throw new Error('Nearest drivable road is too far from the selected point');
      }catch(err){
        // If the global router has a small gap in its data, preserve a road
        // selected directly on the precise Sawantwadi OSM overlay.
        if(!hasTownRoad)throw err;
        snapped={point:snapOrigin,distance:road.distance,heading:road.heading};
      }
      if(!active||revision!==driveRevision)return false;
      currentPoint=snapped.point;
      currentHeading=snapped.heading;
      lastVisualPoint=null;lastVisualHeading=NaN;
      setCar(currentPoint,currentHeading);
      mapRef.panTo(currentPoint,{animate:false});
      setStatus('CAR PICKED UP · PUSH DRIVE TO MOVE');
    }catch(err){
      if(!active||revision!==driveRevision)return;
      console.warn('MAX tapped-road snap:',err);
      setStatus('NO DRIVABLE ROAD FOUND · TAP CLOSER TO A ROAD');
      return false;
    }
    if(!active||revision!==driveRevision)return false;
    const graph=window.Sho1re1RoadGraph;
    if(graph&&graph.refresh){
      graph.refresh(currentPoint).then(()=>{
        if(active&&revision===driveRevision)refreshJunctionChoices();
      }).catch(err=>console.warn('MAX tapped-road junction refresh:',err));
    }else refreshJunctionChoices();
    return true;
  }
  let garageCars={},ownedCars=[],garageBalance=0;
  const GARAGE_API='https://sho1re1-payments.onrender.com/api/garage';
  const GARAGE_CACHE_KEY='sho1re1_garage_cloud_cache_v2';
  let garageRefreshPromise=null,garageLastSync=0;
  function buildUI(){
    if(ui)return;
    driveButton=document.createElement('button');driveButton.id='sho1re1-drive-button';driveButton.type='button';driveButton.textContent='START DRIVE';driveButton.hidden=true;document.body.appendChild(driveButton);
    driveButton.hidden=true;driveButton.setAttribute('aria-hidden','true');driveButton.tabIndex=-1;
    document.addEventListener('click',event=>{
      const launcher=event.target instanceof Element?event.target.closest('#sho1re1-explore-left-button'):null;
      if(!launcher||active||loading)return;
      // Do not reject a tap just because the cached MAX flag is stale.
      // startFromDriveButton refreshes access before changing the map layout.
      event.preventDefault();event.stopPropagation();
      startFromDriveButton().catch(error=>console.warn('MAX Drive launch failed:',error));
    },true);
    ui=document.createElement('div');ui.id='sho1re1-drive-ui';ui.hidden=true;
    ui.innerHTML='<div id="sho1re1-drive-status">READY</div><button id="sho1re1-map-skin-button" class="map-style-btn" type="button" title="Toggle Map Style" aria-label="Toggle map style" aria-pressed="false"><div class="map-icon"></div></button><button id="sho1re1-garage-button" type="button" aria-label="Open garage"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5V21H3z"/><path d="M8 21v-7h8v7M8 10h8"/></svg></button><button id="sho1re1-exit-vehicle" type="button">EXIT VEHICLE</button><section id="sho1re1-garage-panel" hidden><div class="sho1re1-garage-handle"></div><header class="sho1re1-garage-header"><div><small>MAX DRIVE · COLLECTION</small><h3>Your Garage</h3><p>Pick a ride and get moving.</p></div><button id="sho1re1-garage-close" type="button" aria-label="Close garage">×</button></header><div class="sho1re1-garage-note">Free rides are always available <span>·</span> Paid vehicles include 30-day maintenance</div><div id="sho1re1-garage-balance" style="padding:0 2px 10px;color:#555;font:700 11px Inter,system-ui,sans-serif">Dot balance: —</div><div id="sho1re1-garage-list">Loading garage…</div></section><button id="sho1re1-uturn" type="button" data-reversed="false" aria-label="Turn the car around" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-2"/></svg></button><div id="sho1re1-speed-gears"><button class="sho1re1-gear" type="button" data-gear="up" aria-label="Increase speed">＋</button><button class="sho1re1-gear" type="button" data-gear="down" aria-label="Decrease speed">−</button></div><section id="sho1re1-speed-popup" hidden role="dialog" aria-modal="true" aria-labelledby="sho1re1-speed-title"><h3 id="sho1re1-speed-title">Set custom speed</h3><p>Enter a speed in km/h.</p><input id="sho1re1-speed-value" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="e.g. 25"><div id="sho1re1-speed-actions"><button type="button" data-speed-cancel>Cancel</button><button type="button" data-speed-apply>Apply</button></div></section><div id="sho1re1-joy-base" aria-label="Driving joystick"><div id="sho1re1-joy-knob"></div></div>';
    document.body.appendChild(ui);
    const mapSkinButton=ui.querySelector('#sho1re1-map-skin-button');
    let mapSkinHoldTimer=0,mapSkinHoldTriggered=false,mapSkinPointerDown=false;
    const cancelMapSkinHold=()=>{clearTimeout(mapSkinHoldTimer);mapSkinHoldTimer=0;mapSkinPointerDown=false;};
    mapSkinButton.addEventListener('pointerdown',event=>{
      if(event.pointerType==='mouse'&&event.button!==0)return;
      mapSkinPointerDown=true;mapSkinHoldTriggered=false;clearTimeout(mapSkinHoldTimer);
      mapSkinHoldTimer=setTimeout(()=>{
        if(!mapSkinPointerDown)return;
        mapSkinHoldTriggered=true;
        if(window.Sho1re1MapSkin&&window.Sho1re1MapSkin.toggleBlank3D){
          window.Sho1re1MapSkin.toggleBlank3D();
          mapSkinButton.setAttribute('aria-pressed',String(mapSkinButton.getAttribute('aria-pressed')!=='true'));
        }
      },600);
    });
    ['pointerup','pointercancel','pointerleave'].forEach(type=>mapSkinButton.addEventListener(type,cancelMapSkinHold));
    mapSkinButton.addEventListener('click',()=>{
      if(mapSkinHoldTriggered){mapSkinHoldTriggered=false;return;}
      if(window.Sho1re1MapSkin&&window.Sho1re1MapSkin.cycle)window.Sho1re1MapSkin.cycle();
    });
    status=ui.querySelector('#sho1re1-drive-status');joystickBase=ui.querySelector('#sho1re1-joy-base');joystickKnob=ui.querySelector('#sho1re1-joy-knob');uTurnButton=ui.querySelector('#sho1re1-uturn');uTurnButton.addEventListener('click',toggleUTurn);
    const garageButton=ui.querySelector('#sho1re1-garage-button'),garageList=ui.querySelector('#sho1re1-garage-list');garagePanel=ui.querySelector('#sho1re1-garage-panel');exitVehicleButton=ui.querySelector('#sho1re1-exit-vehicle');
    const garageAuthPayload=()=>new Promise((resolve,reject)=>{
      const auth=window.Sho1re1Auth;let user=null,sessionToken='',credential='';
      try{user=auth&&auth.getUser?auth.getUser():null;sessionToken=auth&&auth.getSessionToken?auth.getSessionToken():''}catch(_){}
      if(!user||!user.email)return reject(new Error('Sign in with Google to use your cloud garage.'));
      const identity={email:String(user.email).trim().toLowerCase(),sub:String(user.sub||''),name:String(user.displayName||user.googleName||user.email.split('@')[0])};
      if(sessionToken)return resolve({...identity,sessionToken});
      const finishWithCredential=async value=>{
        if(!value)throw new Error('Google sign-in could not be refreshed.');
        try{
          const response=await fetch('https://sawantwadi-read-api.onrender.com/auth-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential:value}),cache:'no-store'});
          const result=await response.json().catch(()=>({}));
          if(response.ok&&result.success===true&&result.sessionToken){
            try{if(auth&&auth.setSessionToken)auth.setSessionToken(result.sessionToken,result.expiresAt)}catch(_){}
            return {...identity,sessionToken:result.sessionToken};
          }
        }catch(_){}
        return {...identity,credential:value};
      };
      try{credential=auth&&auth.getCredential?auth.getCredential():''}catch(_){}
      if(credential)return finishWithCredential(credential).then(resolve,reject);
      if(!auth||typeof auth.requestCredential!=='function')return reject(new Error('Your saved sign-in needs refreshing. Please try again.'));
      let done=false;const finish=value=>{if(done)return;done=true;clearTimeout(timer);finishWithCredential(value).then(resolve,reject)};
      const timer=setTimeout(()=>finish(''),12000);try{auth.requestCredential(value=>finish(value||''))}catch(_){finish('')}
    });
    async function garageRequest(path,body={}){
      const auth=await garageAuthPayload(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
      try{
        const response=await fetch(GARAGE_API+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,...auth}),cache:'no-store',signal:controller.signal});
        const data=await response.json().catch(()=>({}));
        if(!response.ok||!data.success)throw new Error(data.error||(response.status===503?'Garage server is waking up. Try again shortly.':'Garage request failed'));
        return data;
      }catch(err){if(err.name==='AbortError')throw new Error('Garage server took too long to respond. Your saved garage is still available; tap to retry.');throw err}
      finally{clearTimeout(timer)}
    }
    const garageDate=s=>new Date(s*1000).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
    function renderGarage(){
      const now=Math.floor(Date.now()/1000);
      const free=[
        {id:'free_scooty',name:'Free Scooty',speed:70,price:0},
        {id:'free_car',name:'Free Car',speed:120,price:0},
        {id:'free_plane',name:'Free Plane',speed:0,price:0}
      ];
      const paid=Object.entries(garageCars).map(([id,v])=>({id,name:v.name,speed:v.speedKmh,price:v.amount}));
      garageList.innerHTML='';
      [...free,...paid].forEach(v=>{
        const owned=ownedCars.find(x=>x.vehicleId===v.id);
        const maintained=!!owned&&Number(owned.maintenanceUntil)>now;
        const selected=activeVehicle.id===v.id;
        const row=document.createElement('article');row.className='sho1re1-garage-car';
        const art=document.createElement('div');art.className='sho1re1-garage-vehicle-art';
        const plane=v.id==='free_plane',scooty=v.id.includes('scooty');
        art.innerHTML=plane
          ?'<svg viewBox="0 0 48 48" aria-hidden="true"><path d="m5 27 16-5 7-15 4 1-2 14 11 4c2 1 2 3 0 4l-12-1-6 12-3-1 1-12-13 2-3-3Z"/><path d="m21 22 4-1"/></svg>'
          :scooty
            ?'<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="13" cy="34" r="6"/><circle cx="36" cy="34" r="6"/><path d="m13 34 7-13h9l7 13M20 21l-3-5h-5m17 5-3 8H19m8-8h7l3 5"/></svg>'
            :'<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 29 11 18c1-3 3-4 6-4h15c3 0 5 2 6 5l3 10v6h-4a5 5 0 0 0-10 0H21a5 5 0 0 0-10 0H7v-6Z"/><path d="M13 25h23M17 18l-2 7m17-7 3 7"/><circle cx="16" cy="35" r="3"/><circle cx="29" cy="35" r="3"/></svg>';
        const info=document.createElement('div');info.className='sho1re1-garage-car-info';
        const title=document.createElement('strong');title.textContent=v.name;
        const meta=document.createElement('small');
        meta.textContent=plane?'Airport takeoff & landing only':(v.price===0?'Free · up to '+v.speed+' km/h':(owned?'Unlocked · '+v.price+' Dots / 30 days':v.price+' Dots unlock · '+v.price+' Dots / 30 days · '+v.speed+' km/h'));
        const state=document.createElement('span');state.className='sho1re1-garage-state';
        if(plane){state.textContent=window.Sho1re1Plane&&window.Sho1re1Plane.isActive()?'IN FLIGHT':'AIRCRAFT';}
        else if(v.price===0){state.textContent=selected?'CURRENT RIDE':'READY';if(!selected)state.classList.add('is-ready');}
        else if(!owned){state.textContent='LOCKED';}
        else if(!maintained){state.textContent='MAINTENANCE DUE';state.classList.add('is-expired');}
        else{state.textContent=selected?'CURRENT RIDE':'READY TO SPAWN';state.classList.add('is-ready');}
        info.append(title,meta,state);
        const action=document.createElement('button');action.type='button';
        if(plane){action.textContent=window.Sho1re1Plane&&window.Sho1re1Plane.isActive()?'FLYING':'FLY';action.addEventListener('click',()=>{garagePanel.hidden=true;if(window.Sho1re1Plane)window.Sho1re1Plane.start();else setStatus('PLANE MODULE NOT READY · REOPEN MAX DRIVE')});}
        else if(v.price===0){action.textContent=selected?'SELECTED':'USE';action.addEventListener('click',()=>selectVehicle(v,Infinity));}
        else if(!owned){action.textContent='UNLOCK · '+v.price+' SC';action.addEventListener('click',()=>buyGarageVehicle(v,'unlock'));}
        else if(!maintained){action.textContent='RENEW · '+v.price+' SC';action.addEventListener('click',()=>buyGarageVehicle(v,'maintenance'));}
        else{action.textContent=selected?'SELECTED':'SPAWN';action.addEventListener('click',()=>selectVehicle(v,owned.maintenanceUntil));}
        row.append(art,info,action);garageList.appendChild(row);
      });
    }
    function loadGarageCache(){
      try{
        const raw=localStorage.getItem(GARAGE_CACHE_KEY);if(!raw)return false;
        const saved=JSON.parse(raw);const email=String(window.Sho1re1Auth?.getUser?.()?.email||'').trim().toLowerCase();
        if(!saved||saved.email!==email||!saved.data)return false;
        garageCars=saved.data.cars||{};ownedCars=Array.isArray(saved.data.owned)?saved.data.owned:[];garageBalance=Number(saved.data.balance)||garageBalance;
        const selected=ownedCars.find(x=>x.vehicleId===localStorage.getItem('sho1re1_garage_selected_v1')&&x.active);
        if(selected&&garageCars[selected.vehicleId]&&(!active||!isWalkingMode())){const v=garageCars[selected.vehicleId];activeVehicle={id:selected.vehicleId,name:v.name,speedKmh:v.speedKmh,price:v.amount}}
        renderGarage();const balanceLabel=ui&&ui.querySelector('#sho1re1-garage-balance');if(balanceLabel)balanceLabel.textContent='Dot balance: '+garageBalance.toLocaleString('en-IN');return true;
      }catch(_){return false}
    }
    async function refreshGarage(force=false){
      if(garageRefreshPromise)return garageRefreshPromise;
      if(!force&&Date.now()-garageLastSync<15000&&loadGarageCache())return;
      const hasCache=loadGarageCache();
      if(!hasCache)garageList.textContent='Connecting to cloud garage…';
      else{const hint=document.createElement('small');hint.textContent='Refreshing cloud garage…';hint.style.cssText='display:block;padding:6px 0;color:#888;font:600 10px Inter,system-ui,sans-serif';garageList.appendChild(hint)}
      garageRefreshPromise=(async()=>{
        try{
          const data=await garageRequest('');garageCars=data.cars||{};ownedCars=data.owned||[];garageBalance=Number(data.balance)||0;garageLastSync=Date.now();
          try{const email=String(window.Sho1re1Auth?.getUser?.()?.email||'').trim().toLowerCase();localStorage.setItem(GARAGE_CACHE_KEY,JSON.stringify({email,savedAt:garageLastSync,data:{cars:garageCars,owned:ownedCars,balance:garageBalance}}))}catch(_){}
          const saved=localStorage.getItem('sho1re1_garage_selected_v1'),selected=ownedCars.find(x=>x.vehicleId===saved&&x.active);
          if(selected&&garageCars[saved]){const v=garageCars[saved];activeVehicle={id:saved,name:v.name,speedKmh:v.speedKmh,price:v.amount}}
          renderGarage();const balanceLabel=ui&&ui.querySelector('#sho1re1-garage-balance');if(balanceLabel)balanceLabel.textContent='Dot balance: '+garageBalance.toLocaleString('en-IN');
        }catch(err){
          if(!hasCache){garageCars={};ownedCars=[];renderGarage()}
          const note=document.createElement('small');note.textContent=(hasCache?'Cloud sync delayed · showing saved garage. ':'Cloud garage unavailable. ')+(err.message||'Please retry.');note.style.cssText='display:block;padding:8px 0;color:#777;font:600 10px Inter,system-ui,sans-serif';
          const retry=document.createElement('button');retry.type='button';retry.textContent='RETRY';retry.style.cssText='margin:4px 0;padding:7px 12px;border-radius:9px';retry.addEventListener('click',()=>{garageLastSync=0;refreshGarage(true)});
          garageList.prepend(note);garageList.appendChild(retry);
        }finally{garageRefreshPromise=null}
      })();
      return garageRefreshPromise;
    }
    async function buyGarageVehicle(vehicle,action){
      const buttons=garageList.querySelectorAll('button');buttons.forEach(button=>button.disabled=true);
      try{
        if(!window.Sho1re1WalletPicker)throw new Error('Wallet selector is unavailable. Refresh and try again.');
        const walletChoice=await window.Sho1re1WalletPicker.choose({amount:Number(vehicle.price)||0,reason:(action==='unlock'?'Unlock ':'Renew ')+vehicle.name});
        if(!walletChoice){setStatus('PURCHASE CANCELLED');return;}
        const result=await garageRequest('/coin-purchase',{vehicleId:vehicle.id,action,walletId:walletChoice.walletId});
        garageBalance=Number(result.balance)||0;
        await refreshGarage(true);
        const balanceLabel=ui&&ui.querySelector('#sho1re1-garage-balance');
        if(balanceLabel)balanceLabel.textContent='Dot balance: '+garageBalance.toLocaleString('en-IN');
        setStatus(action==='unlock'?'CAR UNLOCKED · '+result.coinsSpent+' S-COINS SPENT':'MAINTENANCE RENEWED · '+result.coinsSpent+' S-COINS SPENT');
      }catch(err){setStatus(err.message||'S-COIN PURCHASE FAILED')}
      finally{buttons.forEach(button=>button.disabled=false)}
    }
    async function selectVehicle(v,until){
      if(v.price>0&&Number(until)<=Math.floor(Date.now()/1000)){setStatus('MAINTENANCE REQUIRED · PAY TO DRIVE THIS CAR');return}
      const returningFromPlane=!!(window.Sho1re1Plane&&window.Sho1re1Plane.isActive&&window.Sho1re1Plane.isActive());
      if(returningFromPlane&&window.Sho1re1Plane.stop()===false)return;
      const wasWalking=isWalkingMode(),previousVehicle=activeVehicle;
      activeVehicle={id:v.id,name:v.name,speedKmh:v.speed,price:v.price,maintenanceUntil:Number(until)};
      maintenanceExpiredShown=false;
      if(ui)ui.classList.remove('sho1re1-walking');
      if(wasWalking&&currentPoint){
        clearRoute();lastHeading=null;lastRouteAt=0;lastSteerRouteAt=0;
        const roadFound=await jumpCarToRoad(currentPoint);
        if(!roadFound){activeVehicle=previousVehicle;if(ui)ui.classList.add('sho1re1-walking');setCar(currentPoint,currentHeading);setStatus('WALK CLOSER TO A ROAD TO PICK UP THIS VEHICLE');garagePanel.hidden=true;return;}
      }
      localStorage.setItem('sho1re1_garage_selected_v1',v.id);
      SPEED_MPS=Math.min(Math.max(SPEED_MPS,8),v.speed/3.6);
      if(currentPoint){
        // Plane flight temporarily pauses the car simulation; it must not
        // discard its route, junction state, position, or marker. Put the
        // map back over that exact saved car position when switching back.
        setCar(currentPoint,currentHeading);
        if(returningFromPlane){
          lastVisualPoint=L.latLng(currentPoint.lat,currentPoint.lng);
          lastVisualHeading=currentHeading;
          mapRef.stop();
          mapRef.setView(currentPoint,Math.max(17,mapRef.getZoom()),{animate:false});
          if(window.Sho1re1RoadMap&&window.Sho1re1RoadMap.setCamera)
            window.Sho1re1RoadMap.setCamera(cameraAngle,42);
        }
      }
      garagePanel.hidden=true;
      if(exitVehicleButton)exitVehicleButton.hidden=false;
      setStatus(((returningFromPlane)?'CAR RESTORED · ':'')+v.name.toUpperCase()+' SELECTED · MAX '+v.speed+' KM/H');
      flashSpeed();
    }
    function exitVehicle(){
      if(!active||isWalkingMode()||!currentPoint)return;
      joyEnd();driveRevision++;routeBusy=false;clearRoute();clearTurnCard();
      lastHeading=null;lastRouteAt=0;lastSteerRouteAt=0;selectedBranch=null;waitingForJunctionChoice=false;
      activeVehicle={id:'on_foot',name:'On Foot',speedKmh:5,price:0,maintenanceUntil:Infinity};
      maintenanceExpiredShown=false;SPEED_MPS=5/3.6;
      if(ui)ui.classList.add('sho1re1-walking');
      if(exitVehicleButton)exitVehicleButton.hidden=true;
      const garagePanelEl=ui&&ui.querySelector('#sho1re1-garage-panel');if(garagePanelEl)garagePanelEl.hidden=true;
      setCar(currentPoint,currentHeading);
      lastVisualPoint=L.latLng(currentPoint.lat,currentPoint.lng);lastVisualHeading=currentHeading;
      if(roadMapEnabled&&window.Sho1re1RoadMap)window.Sho1re1RoadMap.setCamera(currentHeading,42);
      setStatus('ON FOOT · WALK FREELY · OPEN GARAGE TO ENTER A VEHICLE');
    }
    exitVehicleButton.addEventListener('click',exitVehicle);
    exitVehicleButton.hidden=true;
    garageButton.addEventListener('click',()=>{garagePanel.hidden=!garagePanel.hidden;if(!garagePanel.hidden){loadGarageCache();refreshGarage()}});
    ui.querySelector('#sho1re1-garage-close').addEventListener('click',()=>garagePanel.hidden=true);
    window.addEventListener('focus',()=>{if(active&&!garagePanel.hidden&&Date.now()-garageLastSync>30000)refreshGarage(true)});
    driveButton.hidden=true;
    joystickBase.addEventListener('pointerdown',joyStart);joystickBase.addEventListener('pointermove',joyMove);joystickBase.addEventListener('pointerup',joyEnd);joystickBase.addEventListener('pointercancel',joyEnd);joystickBase.addEventListener('lostpointercapture',joyEnd);
    const gearPanel=ui.querySelector('#sho1re1-speed-gears');
    const plusButton=gearPanel.querySelector('[data-gear="up"]');
    const speedPopup=ui.querySelector('#sho1re1-speed-popup');
    const speedInput=ui.querySelector('#sho1re1-speed-value');
    let holdTimer=0,suppressGearClick=false;
    const closeSpeedPopup=()=>{speedPopup.hidden=true;};
    const openSpeedPopup=()=>{
      speedInput.value=String(Math.round(SPEED_MPS*3.6*10)/10);
      speedPopup.hidden=false;
      speedInput.focus();
      speedInput.select();
    };
    const cancelHold=()=>{if(holdTimer){clearTimeout(holdTimer);holdTimer=0;}};
    plusButton.addEventListener('pointerdown',e=>{
      if(e.pointerType==='mouse'&&e.button!==0)return;
      cancelHold();suppressGearClick=false;
      holdTimer=setTimeout(()=>{holdTimer=0;suppressGearClick=true;openSpeedPopup();},550);
    });
    ['pointerup','pointercancel','pointerleave'].forEach(name=>plusButton.addEventListener(name,cancelHold));
    plusButton.addEventListener('contextmenu',e=>e.preventDefault());
    speedPopup.querySelector('[data-speed-cancel]').addEventListener('click',closeSpeedPopup);
    speedPopup.querySelector('[data-speed-apply]').addEventListener('click',()=>{
      const raw=speedInput.value.trim();
      const value=Number(raw);
      if(!raw||!Number.isFinite(value)||value<=0){speedInput.setCustomValidity('Enter a finite number greater than zero.');speedInput.reportValidity();return;}
      speedInput.setCustomValidity('');
      SPEED_MPS=Math.min(value/3.6,(activeVehicle.speedKmh||120)/3.6);
      closeSpeedPopup();
      flashSpeed();
    });
    speedInput.addEventListener('keydown',e=>{
      if(e.key==='Enter'){e.preventDefault();speedPopup.querySelector('[data-speed-apply]').click();}
      if(e.key==='Escape'){e.preventDefault();closeSpeedPopup();}
    });
    gearPanel.addEventListener('click',e=>{
      const b=e.target.closest('[data-gear]');if(!b)return;
      if(b.dataset.gear==='up'&&suppressGearClick){suppressGearClick=false;return;}
      SPEED_MPS=Math.min((activeVehicle.speedKmh||120)/3.6,Math.max(1,SPEED_MPS+(b.dataset.gear==='up'?2:-2)));flashSpeed();
    });
    let touchY=null;
    ui.addEventListener('touchstart',e=>{if(e.target.closest('#sho1re1-joy-base,#sho1re1-speed-gears'))return;if(e.touches.length===1&&e.touches[0].clientY<75)touchY=e.touches[0].clientY},{passive:true});
    ui.addEventListener('touchend',e=>{if(touchY===null)return;const y=e.changedTouches[0].clientY;if(y-touchY>105)stop();touchY=null},{passive:true});
    window.addEventListener('keydown',e=>{if(active&&e.key==='Escape')stop()});
  }
  function placeDriveButtonAboveRecenter(){
    if(!driveButton||!document.body.classList.contains('sho-map-only')||active)return;
    const recenter=document.querySelector('#map .sho-map-recenter-control')||
      document.getElementById('sho1re1-recenter-button');
    if(!recenter)return;
    const r=recenter.getBoundingClientRect();
    const current=driveButton.getBoundingClientRect();
    const h=current.height||48;
    const w=driveButton.offsetWidth||150;
    const left=Math.max(8,Math.min(window.innerWidth-w-8,r.left+(r.width-w)/2));
    const top=Math.max(8,r.top-h-8);
    // FLIP the button from its original bottom position to the final slot.
    // Keeping the visual offset in transform makes the move one continuous
    // glide instead of an abrupt top/left reposition.
    const dx=current.width?current.left-left:0;
    const dy=current.height?current.top-top:0;
    driveButton.style.left=left+'px';
    driveButton.style.right='auto';
    driveButton.style.top=top+'px';
    driveButton.style.bottom='auto';
    driveButton.style.transform='translate('+dx+'px,'+dy+'px)';
    void driveButton.offsetWidth;
    requestAnimationFrame(()=>{
      if(!driveButton||active||!document.body.classList.contains('sho-map-only'))return;
      driveButton.style.transform='translate(0,0)';
    });
  }
  function syncVisibility(){
    if(!driveButton)return;
    const body=document.body;
    const transitioning=body.classList.contains('sho-explore-expanded')||
      body.classList.contains('sho-explore-dragging')||
      body.classList.contains('sho-map-only-dragging');
    const show=false;
    driveButton.hidden=true;
    driveButton.style.display='none';
    driveButton.style.opacity='0';
    driveButton.style.pointerEvents='none';
    driveButton.setAttribute('aria-hidden','true');
    if(show){
      if(body.classList.contains('sho-map-only')){
        // Preserve the familiar raised position when the user entered map-only manually.
        requestAnimationFrame(()=>requestAnimationFrame(placeDriveButtonAboveRecenter));
        const recenter=document.querySelector('#map .sho-map-recenter-control')||
          document.getElementById('sho1re1-recenter-button');
        if(recenter&&!recenter.__shoDrivePositionHook){
          recenter.__shoDrivePositionHook=true;
          recenter.addEventListener('transitionend',e=>{
            if(e.propertyName==='transform')placeDriveButtonAboveRecenter();
          });
        }
        clearTimeout(syncVisibility._settle);
        syncVisibility._settle=setTimeout(placeDriveButtonAboveRecenter,1550);
      }
    }else{
      clearTimeout(syncVisibility._settle);
      driveButton.style.left='auto';
      driveButton.style.right='18px';
      driveButton.style.top='auto';
      driveButton.style.bottom='calc(22px + env(safe-area-inset-bottom))';
      driveButton.style.transform='translateY(10px) scale(.96)';
    }
  }
  window.addEventListener('resize',()=>{syncVisibility();placeDriveButtonAboveRecenter()},{passive:true});
  function toggleUTurn(){
    if(!active||!currentPoint)return;
    driveFacingBack=!driveFacingBack;
    driveRevision++;routeBusy=false;
    clearRoute();
    lastHeading=null;lastRouteAt=0;lastSteerRouteAt=0;
    selectedBranch=null;selectedBranchLine=null;selectedBranchCommit=false;
    waitingForJunctionChoice=false;
    currentHeading=(currentHeading+180)%360;
    joyEnd();
    if(uTurnButton){
      uTurnButton.dataset.reversed=driveFacingBack?'true':'false';
      uTurnButton.setAttribute('aria-pressed',driveFacingBack?'true':'false');
      uTurnButton.innerHTML=driveFacingBack?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 10 5 5-5 5"/><path d="M20 15H10a6 6 0 0 1 0-12h2"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-2"/></svg>';
    }
    setCar(currentPoint,currentHeading);
    lastVisualPoint=L.latLng(currentPoint.lat,currentPoint.lng);lastVisualHeading=currentHeading;
    if(roadMapEnabled&&window.Sho1re1RoadMap)window.Sho1re1RoadMap.setCamera(currentHeading,42);
    setStatus(driveFacingBack?'FACING BACK · DRIVE IN THIS DIRECTION':'FACING FORWARD · DRIVE IN THIS DIRECTION');
    refreshJunctionChoices();
  }
  function joyStart(e){e.preventDefault();joystickHeadingBase=currentHeading;joystick.active=true;try{joystickBase.setPointerCapture(e.pointerId)}catch(_){}joyMove(e)}
  function joyMove(e){
    if(!joystick.active)return;
    const r=joystickBase.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,max=r.width*.31;
    let dx=e.clientX-cx,dy=e.clientY-cy,mag=Math.hypot(dx,dy)||1;if(mag>max){dx=dx/mag*max;dy=dy/mag*max}
    joystick.x=dx/max;joystick.y=dy/max;joystickKnob.style.left='calc(50% + '+dx+'px)';joystickKnob.style.top='calc(50% + '+dy+'px)';
  }
  function joyEnd(){joystick.active=false;joystick.x=0;joystick.y=0;if(joystickKnob){joystickKnob.style.left='50%';joystickKnob.style.top='50%'}}
  function bearing(a,b){
    const r=Math.PI/180,y=Math.sin((b.lng-a.lng)*r)*Math.cos(b.lat*r);
    const x=Math.cos(a.lat*r)*Math.sin(b.lat*r)-Math.sin(a.lat*r)*Math.cos(b.lat*r)*Math.cos((b.lng-a.lng)*r);
    return (Math.atan2(y,x)*180/Math.PI+360)%360;
  }
  function destination(p,bearingDeg,meters){
    const R=6378137,br=bearingDeg*Math.PI/180,lat=p.lat*Math.PI/180,lng=p.lng*Math.PI/180,d=meters/R;
    const lat2=Math.asin(Math.sin(lat)*Math.cos(d)+Math.cos(lat)*Math.sin(d)*Math.cos(br));
    const lng2=lng+Math.atan2(Math.sin(br)*Math.sin(d)*Math.cos(lat),Math.cos(d)-Math.sin(lat)*Math.sin(lat2));
    return L.latLng(lat2*180/Math.PI,lng2*180/Math.PI);
  }
  async function valhallaPost(path,payload){
    const run=async()=>{
      const wait=Math.max(0,1100-(Date.now()-lastValhallaRequestAt));
      if(wait)await new Promise(resolve=>setTimeout(resolve,wait));
      lastValhallaRequestAt=Date.now();
      const response=await fetch(ROUTER+path,{
        method:'POST',mode:'cors',cache:'no-store',
        headers:{'Content-Type':'application/json','X-Client-Id':'sho1re1-the12.github.io'},
        body:JSON.stringify(payload)
      });
      const raw=await response.text();
      let data;try{data=JSON.parse(raw)}catch(_){throw new Error('Valhalla returned an unreadable response (HTTP '+response.status+')')}
      if(!response.ok)throw new Error((data.error||data.message||'Valhalla HTTP '+response.status));
      if(data.error)throw new Error(data.error);
      return data;
    };
    const task=valhallaQueue.then(run,run);
    valhallaQueue=task.catch(()=>{});
    return task;
  }
  async function valhallaRoute(points,options){
    const locations=points.map((p,index)=>{
      const extra=options&&options[index]||{};
      return Object.assign({lat:p.lat,lon:p.lng,type:index===0||index===points.length-1?'break':'through'},extra);
    });
    const data=await valhallaPost('/route',{
      locations,costing:'auto',units:'kilometers',format:'osrm',
      shape_format:'geojson',directions_type:'instructions',
      alternates:points.length===2?0:0
    });
    if(data.code&&data.code!=='Ok')throw new Error(data.message||data.code);
    if(!data.routes||!data.routes.length)throw new Error('Valhalla found no drivable route');
    return data;
  }
  async function snapToRoad(p,preferredHeading=null,headingTolerance=55){
    const location={lat:p.lat,lon:p.lng};
    // General map taps deliberately have no heading filter. This allows a
    // user to select a road running in any direction, not just the car's
    // current heading. Local Sawantwadi overlay taps may pass a known heading.
    if(Number.isFinite(preferredHeading)){
      location.heading=(preferredHeading+360)%360;
      location.heading_tolerance=headingTolerance;
    }
    const data=await valhallaPost('/locate',{locations:[location],costing:'auto',verbose:true});
    const first=Array.isArray(data)?data[0]:null;
    const edges=first&&Array.isArray(first.edges)?first.edges:[];
    const candidates=edges.map(edge=>{
      const lat=Number(edge.correlated_lat),lon=Number(edge.correlated_lon);
      if(!Number.isFinite(lat)||!Number.isFinite(lon))return null;
      const point=L.latLng(lat,lon);
      const distance=Number.isFinite(Number(edge.distance))?Number(edge.distance):mapRef.distance(p,point);
      const edgeHeading=Number(edge.heading);
      return {point,distance,heading:Number.isFinite(edgeHeading)?edgeHeading:null};
    }).filter(Boolean);
    // Some Valhalla builds also expose the best correlation on the top-level
    // object. Retain that fallback for non-verbose-compatible responses.
    if(!candidates.length&&first&&Number.isFinite(Number(first.correlated_lat))&&Number.isFinite(Number(first.correlated_lon))){
      const point=L.latLng(Number(first.correlated_lat),Number(first.correlated_lon));
      candidates.push({point,distance:mapRef.distance(p,point),heading:null});
    }
    if(!candidates.length)throw new Error('Valhalla could not find a drivable road at this point');
    candidates.sort((a,b)=>a.distance-b.distance);
    const closestDistance=candidates[0].distance;
    const tied=candidates.filter(item=>item.distance<=closestDistance+3);
    const reference=Number.isFinite(preferredHeading)?preferredHeading:currentHeading;
    tied.sort((a,b)=>{
      const ah=a.heading===null?Infinity:angleDifference(a.heading,reference);
      const bh=b.heading===null?Infinity:angleDifference(b.heading,reference);
      return ah-bh;
    });
    const chosen=tied[0];
    let heading=reference;
    if(chosen.heading!==null){
      const reverse=(chosen.heading+180)%360;
      heading=angleDifference(reverse,reference)<angleDifference(chosen.heading,reference)?reverse:chosen.heading;
    }
    return {point:chosen.point,distance:chosen.distance,heading};
  }
  function beginMapRotation(){
    if(rotationWrapper)return;
    const pane=mapRef.getPane('mapPane');if(!pane)return;
    rotationWrapper=document.createElement('div');
    rotationWrapper.className='sho1re1-map-rotation-wrapper';
    const size=mapRef.getSize();Object.assign(rotationWrapper.style,{position:'absolute',left:'0',top:'0',width:size.x+'px',height:size.y+'px',transformOrigin:'50% 50%',willChange:'transform',transition:'transform 260ms cubic-bezier(.22,.75,.25,1)'});
    const children=Array.from(pane.children);
    pane.appendChild(rotationWrapper);
    children.forEach(child=>rotationWrapper.appendChild(child));
  }
  function rotateMapTo(heading){
    if(rotationWrapper){const delta=((heading-cameraAngle+540)%360)-180;cameraAngle+=delta;rotationWrapper.style.transform='rotate('+(-cameraAngle)+'deg)';}
  }
  function endMapRotation(){
    if(!rotationWrapper)return;
    const pane=mapRef.getPane('mapPane');
    while(rotationWrapper.firstChild)pane.appendChild(rotationWrapper.firstChild);
    rotationWrapper.remove();rotationWrapper=null;
  }
  function vehicleMarkerIcon(){
    const walker=activeVehicle&&activeVehicle.id==='on_foot';
    const scooter=activeVehicle&&activeVehicle.id==='free_scooty';
    const html=walker
      ?'<div style="width:38px;height:58px;display:grid;place-items:center;filter:drop-shadow(0 4px 6px #0008)"><svg viewBox="0 0 40 58" width="38" height="54" aria-label="Person walking"><circle cx="20" cy="10" r="6" fill="#17191d" stroke="#fff" stroke-width="1.5"/><path d="M13 19Q20 16 27 19L29 35 25 37 24 28 23 43 31 53 26 56 18 46 14 56 9 54 14 41 15 29 12 37 7 35Z" fill="#078cff" stroke="#17191d" stroke-width="1.8" stroke-linejoin="round"/><path d="m13 22-7 11M27 22l7 11" fill="none" stroke="#17191d" stroke-width="3" stroke-linecap="round"/></svg></div>'
      :scooter
      ?'<div style="width:38px;height:58px;transform:rotate(0deg);transform-origin:50% 50%;transition:transform 180ms ease;filter:drop-shadow(0 4px 5px #0008)"><svg viewBox="0 0 38 58" width="38" height="58" aria-label="Scooter"><ellipse cx="19" cy="49" rx="5" ry="7" fill="#17191d"/><ellipse cx="19" cy="9" rx="4.5" ry="6.5" fill="#17191d"/><path d="M12 12L8 8M26 12L30 8" stroke="#17191d" stroke-width="2.2" stroke-linecap="round"/><path d="M8 8H30" stroke="#17191d" stroke-width="3.2" stroke-linecap="round"/><path d="M13 16Q19 12 25 16L27 29Q27 35 23 39L24 44H14L15 39Q11 35 11 29Z" fill="#f7f8fa" stroke="#17191d" stroke-width="1.8"/><path d="M14 17Q19 14 24 17L24 25H14Z" fill="#078cff" stroke="#17191d" stroke-width="1.2"/><path d="M14 29H24L22 36H16Z" fill="#252a31"/><path d="M15 39H23" stroke="#17191d" stroke-width="2.8" stroke-linecap="round"/><path d="M15 45L13 48M23 45L25 48" stroke="#17191d" stroke-width="2" stroke-linecap="round"/><circle cx="19" cy="12" r="2" fill="#fff"/><path d="M15 3H23" stroke="#f7d66b" stroke-width="2.5" stroke-linecap="round"/></svg></div>'
      :'<div style="width:34px;height:52px;transform:rotate(0deg);transition:transform 180ms ease;filter:drop-shadow(0 5px 7px #0009)"><svg viewBox="0 0 34 52" width="34" height="52"><path d="M8 3Q17 -1 26 3L31 14V43Q31 49 25 49H9Q3 49 3 43V14Z" fill="#f8fafc" stroke="#17191d" stroke-width="2"/><path d="M8 13Q17 8 26 13L28 26H6Z" fill="#536579"/><path d="M7 34H27V43H7Z" fill="#b8c5d3"/><rect x="0" y="15" width="4" height="10" rx="2" fill="#17191d"/><rect x="30" y="15" width="4" height="10" rx="2" fill="#17191d"/></svg></div>';
    return L.divIcon({className:'sho1re1-drive-car',html,iconSize:[42,58],iconAnchor:[21,29]});
  }
  function isWalkingMode(){return !!(activeVehicle&&activeVehicle.id==='on_foot');}
  function setCar(p,angle){
    const paneName='sho1re1DriveMarkerPane';
    let pane=mapRef.getPane(paneName);
    if(!pane){pane=mapRef.createPane(paneName);pane.style.zIndex='700';pane.style.pointerEvents='none';}
    if(!car){
      car=L.marker(p,{pane:paneName,icon:vehicleMarkerIcon(),zIndexOffset:5000,interactive:false});
      car._shoVehicleId=activeVehicle&&activeVehicle.id;
    }else{
      car.setLatLng(p);
      const vehicleId=activeVehicle&&activeVehicle.id;
      if(car._shoVehicleId!==vehicleId){car.setIcon(vehicleMarkerIcon());car._shoVehicleId=vehicleId;}
    }
    if(!mapRef.hasLayer(car))car.addTo(mapRef);
    const el=car.getElement(),body=el&&el.querySelector('div');
    if(body)body.style.transform='rotate('+(Number(angle)||0)+'deg)';
  }
  function clearTurnCard(){
    selectedBranch=null;selectedBranchLine=null;selectedBranchCommit=false;
    junctionOptions=[];junctionRouteDistance=Infinity;waitingForJunctionChoice=false;
    branchFetchVersion++;branchFetchBusy=false;branchFetchKey='';
    branchLines.forEach(line=>{if(mapRef.hasLayer(line))mapRef.removeLayer(line)});
    branchLines=[];
  }
  function flashSpeed(){
    if(!car)return;
    const label=Math.round(SPEED_MPS*3.6)+' km/h';
    const icon=L.divIcon({className:'',html:'<div style="padding:4px 7px;border-radius:8px;background:#101820ed;color:white;font:800 12px Inter,system-ui;white-space:nowrap;box-shadow:0 3px 12px #0008">'+label+'</div>',iconSize:[72,24],iconAnchor:[36,30]});
    if(car._speedFlash){car._speedFlash.setIcon(icon);car._speedFlash.setLatLng(currentPoint)}
    else car._speedFlash=L.marker(currentPoint,{icon,interactive:false,zIndexOffset:9000}).addTo(mapRef);
    clearTimeout(speedFlashTimer);speedFlashTimer=setTimeout(()=>{if(car&&car._speedFlash){mapRef.removeLayer(car._speedFlash);car._speedFlash=null}},900);
  }
  function clearRoute(){
    routePoints=[];routeLengths=[];routeDistance=0;routeTotal=0;routeSegmentIndex=0;routeSegmentStart=0;routeSteps=[];clearTurnCard();
    if(routeLine){mapRef.removeLayer(routeLine);routeLine=null}
  }
  function setRoute(coords,steps){
    clearRoute();routePoints=coords.map(c=>L.latLng(c[1],c[0]));routeSteps=steps||[];
    for(let i=1;i<routePoints.length;i++){const segment=mapRef.distance(routePoints[i-1],routePoints[i]);routeLengths.push(segment);routeTotal+=segment}routeSegmentIndex=0;routeSegmentStart=0
    if(routePoints.length<2||routeTotal<2)throw new Error('Valhalla returned an unusable road route');
    currentHeading=bearing(routePoints[0],routePoints[1]);
    routeLine=L.polyline(routePoints,{color:'#27a7ff',weight:5,opacity:.78,lineCap:'round',lineJoin:'round',interactive:false}).addTo(mapRef);
  }
  function pointAt(distance){
    const d=Math.max(0,Math.min(routeTotal,distance));
    // routeDistance only moves forward; reuse the current segment instead
    // of scanning all earlier route geometry on every frame.
    while(routeSegmentIndex<routeLengths.length-1&&
      d>routeSegmentStart+routeLengths[routeSegmentIndex]){
      routeSegmentStart+=routeLengths[routeSegmentIndex];
      routeSegmentIndex++;
    }
    const i=routeSegmentIndex,seg=routeLengths[i]||0;
    const t=seg?Math.max(0,Math.min(1,(d-routeSegmentStart)/seg)):0;
    const a=routePoints[i],b=routePoints[Math.min(i+1,routePoints.length-1)];
    return {point:L.latLng(a.lat+(b.lat-a.lat)*t,a.lng+(b.lng-a.lng)*t),angle:bearing(a,b)};
  }
  function distanceAlongRouteTo(target,tolerance=42){
    if(routePoints.length<2||routeLengths.length!==routePoints.length-1)return Infinity;
    const cos=Math.cos(target.lat*Math.PI/180);
    const xy=p=>({x:(p.lng-target.lng)*111320*cos,y:(p.lat-target.lat)*110540});
    let walked=0,bestCross=Infinity,bestAlong=Infinity;
    for(let i=0;i<routeLengths.length;i++){
      const len=routeLengths[i],end=walked+len;
      if(end>=routeDistance&&len>0){
        const a=xy(routePoints[i]),b=xy(routePoints[i+1]),dx=b.x-a.x,dy=b.y-a.y;
        const minT=Math.max(0,(routeDistance-walked)/len);
        if(minT<=1){
          const rawT=(-(a.x*dx+a.y*dy)/(dx*dx+dy*dy));
          const t=Math.max(minT,Math.min(1,rawT));
          const cross=Math.hypot(a.x+dx*t,a.y+dy*t);
          const along=Math.max(0,walked+len*t-routeDistance);
          if(cross<bestCross){bestCross=cross;bestAlong=along;}
        }
      }
      walked=end;
    }
    return bestCross<=tolerance?bestAlong:Infinity;
  }
  let graphRefreshPending=false;
  async function fetchBranchHighlights(found){
    if(!found.length)return;
    const signature=found.map(x=>x.key).sort().join('|');
    if(signature===branchFetchKey||branchFetchBusy)return;
    branchFetchBusy=true;branchFetchKey=signature;
    const version=++branchFetchVersion,graph=window.Sho1re1RoadGraph;
    // Draw from the exact OSM edges already loaded; no extra Valhalla preview
    // requests, no nearest-road ambiguity, and no missing branch due to routing.
    const results=found.map(item=>{
      const points=graph&&graph.getBranchPath?graph.getBranchPath(item,720):[];
      return points.length>1?{item,coords:points}:null;
    });
    if(version!==branchFetchVersion||!active){branchFetchBusy=false;return}
    branchLines.forEach(line=>{if(mapRef.hasLayer(line))mapRef.removeLayer(line)});branchLines=[];
    results.filter(Boolean).forEach(({item,coords})=>{
      const line=L.polyline(coords.map(p=>[p.lat,p.lng]),{
        color:'#078cff',weight:13,opacity:.96,lineCap:'round',lineJoin:'round',
        interactive:true,bubblingMouseEvents:false,renderer:(branchRenderer||(branchRenderer=L.canvas()))
      }).addTo(mapRef);
      line._shoBranch=item;
      line.on('click',e=>{if(e.originalEvent){e.originalEvent.preventDefault();e.originalEvent.stopPropagation()}chooseTurn(item.bearing,item.point,item)});
      line.bindTooltip('TAP TO SELECT THIS ROAD',{sticky:true,direction:'top'});
      branchLines.push(line);
    });
    branchFetchBusy=false;
    if(branchLines.length)setStatus(waitingForJunctionChoice?'JUNCTION AHEAD · CAR PAUSED · TAP A BLUE ROAD':'TAP A BLUE ROAD TO TAKE IT');
    else setStatus('JUNCTION FOUND · LOADING ROAD CONNECTIONS…');
  }
  function refreshJunctionChoices(){
    if(!currentPoint||!window.Sho1re1RoadGraph)return;
    const graph=window.Sho1re1RoadGraph;
    if(committedJunctionPoint&&distanceAlongRouteTo(committedJunctionPoint,85)===Infinity){
      committedJunctionNodeId=null;committedJunctionPoint=null;
    }
    const detected=graph.getBranches(currentPoint,680,currentHeading);
    const found=committedJunctionNodeId===null?detected:detected.filter(item=>String(item.nodeId)!==String(committedJunctionNodeId));
    junctionOptions=found.slice();
    junctionRouteDistance=Infinity;
    if(routePoints.length>1){
      found.forEach(item=>{
        const along=distanceAlongRouteTo(item.point);
        if(along<junctionRouteDistance)junctionRouteDistance=along;
      });
    }
    if(!graphRefreshPending){
      graphRefreshPending=true;
      graph.refresh(currentPoint).then(updated=>{graphRefreshPending=false;if(active&&updated)refreshJunctionChoices()})
        .catch(err=>{graphRefreshPending=false;console.warn('MAX road graph refresh:',err)});
    }
    if(found.length){
      fetchBranchHighlights(found);
    }else {
      if(!branchFetchBusy&&branchFetchKey){
      branchFetchVersion++;branchFetchKey='';
      branchLines.forEach(line=>{if(mapRef.hasLayer(line))mapRef.removeLayer(line)});branchLines=[];
      }
    }
  }
  function angleDifference(a,b){return Math.abs(((a-b+540)%360)-180)}
  async function chooseTurn(heading,junctionPoint,branch){
    if(!active||routeBusy||!currentPoint)return;
    const revision=driveRevision;
    routeBusy=true;setStatus('LOCKING SELECTED ROAD…');
    try{
      const turnPoint=junctionPoint||currentPoint;
      const chosen=Math.round((heading+360)%360);
      // Force the route through the selected junction and onto the chosen arm.
      // Valhalla's intermediate "through" location prevents a U-turn there.
      const graph=window.Sho1re1RoadGraph;
      const preview=branch&&graph&&graph.getBranchPath?graph.getBranchPath(branch,720):[];
      const aim=preview.length>1?L.latLng(preview[preview.length-1].lat,preview[preview.length-1].lng):destination(turnPoint,heading,ROUTE_LOOKAHEAD_METERS);
      const endpointHeading=preview.length>1?bearing(
        L.latLng(preview[preview.length-2].lat,preview[preview.length-2].lng),aim
      ):heading;
      const data=await valhallaRoute([currentPoint,turnPoint,aim],[
        {heading:currentHeading,heading_tolerance:45},
        {heading:chosen,heading_tolerance:18,type:'through'},
        {heading:endpointHeading,heading_tolerance:30}
      ]);
      if(!active||revision!==driveRevision)return;
      // Inspect each valid path at the
      // selected junction and choose the route that actually exits along
      // the tapped OSM branch (rather than blindly taking routes[0]).
      const candidates=data.routes||[];
      let selected=null,selectedScore=Infinity;
      for(const candidate of candidates){
        const geometry=candidate.geometry&&candidate.geometry.coordinates;
        if(!geometry||geometry.length<3)continue;
        let junctionIndex=0,best=Infinity;
        for(let i=0;i<geometry.length;i++){
          const p=L.latLng(geometry[i][1],geometry[i][0]),dist=mapRef.distance(p,turnPoint);
          if(dist<best){best=dist;junctionIndex=i}
        }
        if(best>45||junctionIndex>=geometry.length-1)continue;
        // Measure the outgoing direction over a useful distance. The first
        // geometry segment can be tiny/noisy on curved roads and at snapped nodes.
        let sampleIndex=junctionIndex+1;
        while(sampleIndex<geometry.length-1&&
          mapRef.distance(
            L.latLng(geometry[junctionIndex][1],geometry[junctionIndex][0]),
            L.latLng(geometry[sampleIndex][1],geometry[sampleIndex][0])
          )<22)sampleIndex++;
        const sample=L.latLng(geometry[sampleIndex][1],geometry[sampleIndex][0]);
        const actual=bearing(turnPoint,sample);
        const deviation=angleDifference(actual,heading);
        if(deviation<selectedScore){selectedScore=deviation;selected={route:candidate,geometry};}
      }
      if(!selected)throw new Error('Router could not reach the selected junction');
      if(selectedScore>72)throw new Error('Router did not follow the selected road ('+Math.round(selectedScore)+'° off)');
      setRoute(selected.geometry,selected.route.legs&&selected.route.legs[0]&&selected.route.legs[0].steps);
      committedJunctionNodeId=branch&&branch.nodeId!==undefined?String(branch.nodeId):null;
      committedJunctionPoint=branch?turnPoint:null;
      refreshJunctionChoices();
      setStatus('SELECTED ROAD LOCKED · KEEP DRIVING');
    }catch(err){
      selectedBranchCommit=false;
      setStatus('COULD NOT LOCK THAT ROAD · TRY THE BLUE LINE');
      console.warn('MAX Valhalla turn selection:',err);
    }finally{if(revision===driveRevision)routeBusy=false}
  }
  async function requestRoute(force){
    if(!active||routeBusy||!joystick.active||waitingForJunctionChoice)return;
    // Valhalla route generation is independent of OSM junction discovery.
    // Missing junction coverage must never prevent a normal road route.
    const now=Date.now();if(!force&&now-lastRouteAt<1100)return;
    const throttle=Math.max(0,Math.min(1,-joystick.y));if(throttle<.16)return;
    const heading=(currentHeading+joystick.x*82+360)%360;
    if(!force&&lastHeading!==null&&Math.abs(((heading-lastHeading+540)%360)-180)<24&&routeDistance<routeTotal-45)return;
    const revision=driveRevision;
    routeBusy=true;lastRouteAt=now;lastHeading=heading;
    try{
      const from=currentPoint,aim=destination(from,heading,ROUTE_LOOKAHEAD_METERS);
      const data=await valhallaRoute([from,aim],[
        {heading:currentHeading,heading_tolerance:30},
        {heading:heading,heading_tolerance:45}
      ]);
      if(!active||revision!==driveRevision)return;
      const route=data.routes&&data.routes[0],coords=route&&route.geometry&&route.geometry.coordinates;
      if(!coords||coords.length<2)throw new Error('No connected road route in that direction');
      setRoute(coords,route.legs&&route.legs[0]&&route.legs[0].steps);refreshJunctionChoices();setStatus('ROAD NETWORK · '+Math.round(route.distance)+' M AHEAD');
    }catch(err){setStatus('NO ROAD THAT WAY · STEER AGAIN');console.warn('MAX Valhalla route:',err)}
    finally{if(revision===driveRevision)routeBusy=false}
  }
  function frame(now){
    if(experiencePaused||backgroundPaused||document.hidden){raf=0;return;}
    if(!active)return;
    if((window.Sho1re1Plane&&window.Sho1re1Plane.isActive&&window.Sho1re1Plane.isActive())){
      raf=requestAnimationFrame(frame);return;
    }
    // Cap expensive map/route work to 30 updates per second on mobile.
    // This is still smooth motion, while avoiding 60+ full map redraw cycles.
    if(lastFrame&&now-lastFrame<1000/30){raf=requestAnimationFrame(frame);return}
    if(!lastFrame)lastFrame=now;
    const dt=Math.min(.05,(now-lastFrame)/1000);lastFrame=now;
    if(activeVehicle.price>0&&Number(activeVehicle.maintenanceUntil)<=Math.floor(Date.now()/1000)){
      if(!maintenanceExpiredShown){joyEnd();clearRoute();setStatus('MAINTENANCE EXPIRED · PAY TO DRIVE THIS CAR');maintenanceExpiredShown=true;}
      raf=requestAnimationFrame(frame);return;
    }
    if(isWalkingMode()){
      const amount=Math.min(1,Math.hypot(joystick.x,joystick.y));
      if(amount>.12&&currentPoint){
        const offset=Math.atan2(joystick.x,-joystick.y)*180/Math.PI;
        const direction=(joystickHeadingBase+offset+360)%360;
        currentPoint=destination(currentPoint,direction,(5/3.6)*amount*dt);
        if(angleDifference(currentHeading,direction)>1.5)currentHeading=direction;
        if(roadMapEnabled&&window.Sho1re1RoadMap&&(lastCameraBearing===null||angleDifference(lastCameraBearing,currentHeading)>4)){
          window.Sho1re1RoadMap.setCamera(currentHeading,42);lastCameraBearing=currentHeading;
        }
      }
    }else{
      const throttle=Math.max(0,Math.min(1,-joystick.y));
      if(!selectedBranch&&junctionOptions.length&&junctionRouteDistance<=42&&!waitingForJunctionChoice){
        waitingForJunctionChoice=true;
        setStatus('JUNCTION AHEAD · CAR PAUSED · CHOOSE A BLUE ROAD');
      }
      if(selectedBranch&&throttle>.35&&!selectedBranchCommit&&!routeBusy){selectedBranchCommit=true;const chosen=selectedBranch;chooseTurn(chosen.bearing,chosen.point,chosen);}
      if(!selectedBranch&&!waitingForJunctionChoice&&throttle>.16&&routePoints.length>1&&!routeBusy){
        routeDistance=Math.min(routeTotal,routeDistance+Math.min(SPEED_MPS,(activeVehicle.speedKmh||120)/3.6)*throttle*dt);
        const at=pointAt(routeDistance);currentPoint=at.point;currentHeading=at.angle;
        if(now-lastJunctionRefresh>300){refreshJunctionChoices();lastJunctionRefresh=now;}
        if(routeDistance>=routeTotal-8){clearRoute();setStatus('LOADING ROAD AHEAD…');requestRoute(true)}
      }else if(!selectedBranch&&!waitingForJunctionChoice&&throttle>.16&&routePoints.length===0&&!routeBusy){requestRoute(true)}
      if(!selectedBranch&&!waitingForJunctionChoice&&throttle>.16&&Math.abs(joystick.x)>.34&&routePoints.length>1&&!routeBusy&&now-lastSteerRouteAt>950){lastSteerRouteAt=now;clearRoute();requestRoute(true)}
    }
    // Avoid repeatedly asking Leaflet to redraw an unchanged map while
    // the joystick is idle. During movement, keep the same per-frame follow.
    if(currentPoint&&(!lastVisualPoint||
      Math.pow(currentPoint.lat-lastVisualPoint.lat,2)+
      Math.pow(currentPoint.lng-lastVisualPoint.lng,2)>2.5e-11||
      angleDifference(lastVisualHeading,currentHeading)>.25)){
      mapRef.panTo(currentPoint,{animate:false});
      setCar(currentPoint,currentHeading);
      lastVisualPoint=L.latLng(currentPoint.lat,currentPoint.lng);
      lastVisualHeading=currentHeading;
    }
    raf=requestAnimationFrame(frame);
  }
  function handleBackgroundVisibility(){
    backgroundPaused=!!document.hidden;
    if(backgroundPaused){
      joyEnd();
      if(raf)cancelAnimationFrame(raf);
      raf=0;
      lastFrame=0;
      return;
    }
    lastFrame=0;
    if(active&&!loading&&!experiencePaused&&!raf)raf=requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange',handleBackgroundVisibility,{passive:true});
  window.addEventListener('pageshow',handleBackgroundVisibility,{passive:true});

  function lockMapInteractions(){
    if(mapInteractionState)return;
    mapInteractionState={dragging:!!(mapRef.dragging&&mapRef.dragging.enabled&&mapRef.dragging.enabled())};
    if(mapRef.dragging&&mapRef.dragging.disable)mapRef.dragging.disable();
  }
  function restoreMapInteractions(){
    if(!mapInteractionState)return;
    if(mapInteractionState.dragging&&mapRef.dragging&&mapRef.dragging.enable)mapRef.dragging.enable();
    mapInteractionState=null;
  }
  function hideGpsMarker(){
    if(window.Sho1re1MyLocation&&window.Sho1re1MyLocation.setDriveHidden){
      window.Sho1re1MyLocation.setDriveHidden(true);
      return;
    }
    document.querySelectorAll('.sho1re1-live-user-marker,.sho1re1-user-accuracy').forEach(el=>{el.dataset.driveHidden='1';el.style.opacity='0'});
  }
  function restoreGpsMarker(){
    if(window.Sho1re1MyLocation&&window.Sho1re1MyLocation.setDriveHidden)
      window.Sho1re1MyLocation.setDriveHidden(false);
    document.querySelectorAll('[data-drive-hidden="1"]').forEach(el=>{el.style.opacity='';delete el.dataset.driveHidden});
  }
  function restoreDriveControlPresentation(){
    if(!ui)return;
    // Map-only swipe deliberately fades and translates these controls away.
    // Drive is the exception: restore their presentation when Drive opens.
    const controls=ui.querySelectorAll(
      '#sho1re1-map-skin-button,#sho1re1-garage-button,#sho1re1-exit-vehicle,'+
      '#sho1re1-uturn,#sho1re1-speed-gears,#sho1re1-joy-base'
    );
    controls.forEach(control=>{
      control.style.removeProperty('transform');
      control.style.removeProperty('opacity');
      control.style.removeProperty('visibility');
      control.style.setProperty('pointer-events','auto','important');
    });
    ui.style.removeProperty('opacity');
    ui.style.removeProperty('visibility');
    ui.style.setProperty('z-index','1000008','important');
  }
  async function startFromDriveButton(){
    if(active||loading)return;
    // Refresh MAX access before animating the normal map away. A stale cached
    // value must never make the visible Drive button appear dead.
    if(!hasMaxAccess()){
      const access=window.Sho1re1Pro;
      try{if(access&&typeof access.refresh==='function')await access.refresh()}catch(error){
        console.warn('MAX Drive access refresh:',error);
        return;
      }
      if(!hasMaxAccess())return;
    }
    const prepare=window.Sho1re1PrepareDriveLayout;
    if(typeof prepare==='function')await prepare();
    else{
      document.body.classList.remove('sho-explore-expanded','sho-explore-dragging','sho-map-only-dragging');
      document.body.classList.add('sho-map-only');
      try{if(mapRef.dragging&&mapRef.dragging.disable)mapRef.dragging.disable()}catch(_){}
    }
    // Do not keep the global launcher locked while optional road-graph
    // preloads finish. start() sets its own loading guard synchronously and
    // continues in the background; stop() clears that guard on exit.
    void start();
  }
  async function start(spawnPoint){
    if(active||loading)return;
    loading=true;buildUI();ui.hidden=false;ui.removeAttribute('hidden');ui.style.removeProperty('display');ui.style.removeProperty('pointer-events');
    restoreDriveControlPresentation();
    setStatus('VERIFYING MAX ACCESS…');
    if(!hasMaxAccess()){
      const access=window.Sho1re1Pro;
      try{
        if(access&&typeof access.refresh==='function')await access.refresh();
      }catch(err){
        loading=false;
        if(ui)ui.hidden=true;
        setStatus('MAX ACCESS CHECK FAILED · TRY AGAIN');
        console.warn('MAX Drive access refresh:',err);
        syncVisibility();
        return;
      }
      if(!hasMaxAccess()){loading=false;ui.hidden=true;syncVisibility();return}
    }
    // Do not download MapLibre or query the road graph until MAX access is confirmed.
    const graph=window.Sho1re1RoadGraph;
    const graphWarm=graph&&graph.preload?graph.preload().catch(()=>null):Promise.resolve(null);
    const roadMap=window.Sho1re1RoadMap;
    const mapWarm=roadMap&&roadMap.preload?roadMap.preload().then(()=>({ok:true})).catch(error=>({error})):Promise.resolve({ok:true});
    setStatus('LOADING ROAD MAP…');
    const [mapResult]=await Promise.all([mapWarm,graphWarm]);
    if(mapResult.error){failStart('MAP LAYER FAILED',mapResult.error);return}
    try{
      if(roadMap){await roadMap.enable(mapRef);roadMapEnabled=true}
      else throw new Error('OpenFreeMap layer plugin is missing');
    }catch(err){failStart('MAP LAYER FAILED',err);return}
    try{
      // Drive mode is map-based now: never request or imitate device GPS.
      // Start at the current map centre; the user chooses any blue road.
      activeVehicle={id:'on_foot',name:'On Foot',speedKmh:5,price:0,maintenanceUntil:Infinity};maintenanceExpiredShown=false;
      SPEED_MPS=Math.min(SPEED_MPS,120/3.6);
      const spawn=spawnPoint||pendingRespawnPoint;pendingRespawnPoint=null;
      currentPoint=spawn&&Number.isFinite(Number(spawn.lat))&&Number.isFinite(Number(spawn.lng))?L.latLng(Number(spawn.lat),Number(spawn.lng)):mapRef.getCenter();
      currentHeading=spawn&&Number.isFinite(Number(spawn.heading))?Number(spawn.heading):0;driveFacingBack=false;
      lastVisualPoint=null;lastVisualHeading=NaN;
      joystickHeadingBase=currentHeading;
      if(uTurnButton){uTurnButton.dataset.reversed='false';uTurnButton.setAttribute('aria-pressed','false');uTurnButton.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-2"/></svg>';}
      active=true;loading=false;ui.hidden=false;ui.classList.add('sho1re1-walking');if(exitVehicleButton)exitVehicleButton.hidden=true;
      hideGpsMarker();
      if(window.Sho1re1Multiplayer&&window.Sho1re1Multiplayer.setManualMovement)window.Sho1re1Multiplayer.setManualMovement(true);
      if(roadMap){roadMap.setCamera(0,42);lastCameraBearing=0;}
      cameraAngle=0;mapRef.setView(currentPoint,Math.max(17,mapRef.getZoom()),{animate:false});
      setCar(currentPoint,currentHeading);
      lastVisualPoint=null;lastVisualHeading=NaN;
      lockMapInteractions();
      document.body.classList.add('sho1re1-driving');
      setStatus('WALK MODE · USE THE JOYSTICK · OPEN GARAGE TO PICK UP A VEHICLE');
      if(graph){
        // The full-town blue overlay is an optional local enhancement only.
        // The map-tap snap and live junction graph work at any map location.
        if(isWithinSawantwadi(currentPoint)){
          const cachedTown=graph.getTownRoadLines();
          if(cachedTown&&cachedTown.length)drawTownRoadLayer(cachedTown);
          if(!townRoadLoadStarted){
            townRoadLoadStarted=true;
            graph.loadTown(currentPoint).then(()=>{
              if(!active)return;
              const lines=graph.getTownRoadLines();
              if(lines&&lines.length)drawTownRoadLayer(lines);
              setStatus(isWalkingMode()?'WALK MODE · OPEN GARAGE TO PICK UP A VEHICLE':'SAWANTWADI BLUE ROADS READY · TAP ANY MAP ROAD');
            }).catch(err=>{
              townRoadLoadStarted=false;
              console.warn('MAX Sawantwadi road overlay:',err);
              if(active)setStatus(isWalkingMode()?'WALK MODE · OPEN GARAGE TO PICK UP A VEHICLE':'MAP ROAD SNAP READY · TAP ANY ROAD');
            });
          }
        }else{
          setStatus('WALK MODE · USE THE JOYSTICK · OPEN GARAGE TO PICK UP A VEHICLE');
        }
        graph.refresh(currentPoint).then(()=>{
          if(!active)return;
          refreshJunctionChoices();
        }).catch(err=>{
          console.warn('MAX initial junction graph:',err);
          if(active)setStatus('MAP ROAD SNAP READY · JUNCTION DATA UNAVAILABLE');
        });
      }
      lastFrame=0;raf=requestAnimationFrame(frame);
    }catch(err){failStart('DRIVE MODE FAILED',err)}
  }
  function failStart(label, err){
    loading=false;
    if(err)console.warn('MAX Drive start:',err);
    // Once Drive has entered its active state, never hide the controls because
    // an optional camera/road-graph enhancement failed during startup.
    if(active){
      if(ui)ui.hidden=false;
      document.body.classList.add('sho1re1-driving');
      setStatus('DRIVE ACTIVE · SOME MAP ENHANCEMENTS UNAVAILABLE');
      if(!raf) { lastFrame=0; raf=requestAnimationFrame(frame); }
      return;
    }
    setStatus(label);
    if(roadMapEnabled&&window.Sho1re1RoadMap) {
      try { window.Sho1re1RoadMap.disable(mapRef); } catch (_) {}
    }
    roadMapEnabled=false;
    restoreMapInteractions();
    document.body.classList.remove('sho1re1-driving');
    if(ui)ui.hidden=true;
    syncVisibility();
  }
  function setVehicleMode(mode){
 vehicleMode=mode==='plane'?'plane':'car';
 const visible=vehicleMode==='car';
 const toggle=(layer,show)=>{if(!layer)return;if(show){if(!mapRef.hasLayer(layer))layer.addTo(mapRef)}else if(mapRef.hasLayer(layer))mapRef.removeLayer(layer)};
 toggle(routeLine,visible);
 toggle(townRoadLayer,visible);
 branchLines.forEach(layer=>toggle(layer,visible));
 if(selectedBranchLine)toggle(selectedBranchLine,visible);
 if(car){if(visible){if(!mapRef.hasLayer(car))car.addTo(mapRef);if(car._speedFlash&&!mapRef.hasLayer(car._speedFlash))car._speedFlash.addTo(mapRef)}else{if(mapRef.hasLayer(car))mapRef.removeLayer(car);if(car._speedFlash&&mapRef.hasLayer(car._speedFlash))mapRef.removeLayer(car._speedFlash)}}
 if(visible&&routeLine)routeLine.bringToFront();
}
  function respawnOnFoot(lat,lng,heading){
    if(!Number.isFinite(Number(lat))||!Number.isFinite(Number(lng)))return false;
    if(!active){pendingRespawnPoint={lat:Number(lat),lng:Number(lng),heading:Number(heading)||0};if(!loading)start(pendingRespawnPoint);return true;}
    driveRevision++;routeBusy=false;clearRoute();clearTurnCard();
    activeVehicle={id:'on_foot',name:'On Foot',speedKmh:5,price:0,maintenanceUntil:Infinity};
    vehicleMode='car';currentPoint=L.latLng(Number(lat),Number(lng));currentHeading=Number(heading)||0;
    driveFacingBack=false;lastVisualPoint=null;lastVisualHeading=NaN;
    if(exitVehicleButton)exitVehicleButton.hidden=true;
    if(garagePanel)garagePanel.hidden=true;
    if(car){if(car._speedFlash&&mapRef.hasLayer(car._speedFlash))mapRef.removeLayer(car._speedFlash);if(mapRef.hasLayer(car))mapRef.removeLayer(car);car=null;}
    setCar(currentPoint,currentHeading);if(car&&!mapRef.hasLayer(car))car.addTo(mapRef);mapRef.panTo(currentPoint,{animate:false});
    if(ui){ui.hidden=false;ui.classList.add('sho1re1-walking');}
    if(window.Sho1re1Multiplayer&&window.Sho1re1Multiplayer.setManualMovement)window.Sho1re1Multiplayer.setManualMovement(true);
    setStatus('SHOT DOWN · WALK MODE · RESPAWNED AT LIVE GPS');
    lastFrame=0;if(!raf)raf=requestAnimationFrame(frame);
    return true;
  }
  function stop(){
    if(window.Sho1re1Plane&&window.Sho1re1Plane.isActive&&window.Sho1re1Plane.isActive()){
      const planeStopped=window.Sho1re1Plane.stop();
      if(planeStopped===false)return false;
    }
    driveRevision++;routeBusy=false;driveFacingBack=false;
    townRoadLoadStarted=false;
    if(uTurnButton){uTurnButton.dataset.reversed='false';uTurnButton.setAttribute('aria-pressed','false');uTurnButton.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-2"/></svg>';}
    active=false;loading=false;experiencePaused=false;vehicleMode='car';cancelAnimationFrame(raf);raf=0;lastFrame=0;lastVisualPoint=null;lastVisualHeading=NaN;joyEnd();
    if(exitVehicleButton)exitVehicleButton.hidden=true;
    if(garagePanel)garagePanel.hidden=true;
    const speedPopup=ui&&ui.querySelector('#sho1re1-speed-popup');if(speedPopup)speedPopup.hidden=true;
    if(ui){
      ui.classList.remove('sho1re1-walking');
      ui.hidden=true;
      ui.setAttribute('hidden','');
      ui.style.setProperty('display','none','important');
      ui.style.setProperty('pointer-events','none','important');
    }
    if(window.Sho1re1Multiplayer&&window.Sho1re1Multiplayer.setManualMovement)window.Sho1re1Multiplayer.setManualMovement(false);

    // Remove every layer in the dedicated Drive marker pane as well as the
    // cached player marker. This catches orphaned walk markers left by a
    // vehicle switch or an interrupted animation.
    if(car){
      if(car._speedFlash&&mapRef.hasLayer(car._speedFlash))mapRef.removeLayer(car._speedFlash);
      if(mapRef.hasLayer(car))mapRef.removeLayer(car);
      car=null;
    }
    const drivePane=mapRef.getPane('sho1re1DriveMarkerPane');
    if(drivePane){
      mapRef.eachLayer(layer=>{
        if(layer&&layer.options&&layer.options.pane==='sho1re1DriveMarkerPane'&&mapRef.hasLayer(layer)){
          try{mapRef.removeLayer(layer)}catch(_){}
        }
      });
      drivePane.replaceChildren();
    }
    clearRoute();clearTurnCard();if(townRoadLayer&&mapRef.hasLayer(townRoadLayer))mapRef.removeLayer(townRoadLayer);townRoadLayer=null;restoreGpsMarker();
    committedJunctionNodeId=null;committedJunctionPoint=null;
    mapRef.stop();endMapRotation();cameraAngle=0;if(roadMapEnabled&&window.Sho1re1RoadMap){window.Sho1re1RoadMap.resetCamera();window.Sho1re1RoadMap.disable(mapRef)}roadMapEnabled=false;lastCameraBearing=null;
    restoreMapInteractions();
    document.body.classList.remove('sho1re1-driving','sho1re1-walking');
    document.body.classList.remove('sho-map-only');
    if(ui){ui.hidden=true;ui.setAttribute('hidden','');ui.style.setProperty('display','none','important');}
    syncVisibility();
    // Every stop path must return the app to its interactive normal map.
    if (typeof window.Sho1re1RestoreNormalMapUI === 'function') {
      window.Sho1re1RestoreNormalMapUI();
    }
    return true;
  }
  mapRef.on('click',e=>{
    if(!active||isWalkingMode()||!e||!e.latlng||(window.Sho1re1Plane&&window.Sho1re1Plane.isActive&&window.Sho1re1Plane.isActive()))return;
    jumpCarToRoad(e.latlng);
  });
  buildUI();
  const observer=new MutationObserver(()=>{
    if(active&&!document.body.classList.contains('sho-map-only')){
      const stopped=stop();
      if(stopped===false)document.body.classList.add('sho-map-only');
    }
    syncVisibility();
  });
  observer.observe(document.body,{attributes:true,attributeFilter:['class']});syncVisibility();
  const access=window.Sho1re1Pro;if(access){access.onChange(()=>{if(active&&!hasMaxAccess())stop();syncVisibility()});access.check().then(syncVisibility)}
  window.addEventListener('sho1re1:prochange',()=>{if(active&&!hasMaxAccess())stop();syncVisibility()});
  window.addEventListener('pagehide',stop);
  window.Sho1re1Drive={start,stop,startFromLauncher:startFromDriveButton,isActive:()=>active,isBackgroundPaused:()=>backgroundPaused,pauseFor3D:()=>{if(!active||experiencePaused)return;experiencePaused=true;joyEnd();cancelAnimationFrame(raf);raf=0;},resumeFrom3D:()=>{if(!active||!experiencePaused)return;experiencePaused=false;lastFrame=0;if(!backgroundPaused&&!document.hidden)raf=requestAnimationFrame(frame);},setVehicleMode,respawnOnFoot,getJoystick:()=>({x:joystick.x,y:joystick.y,active:joystick.active}),setStatus,getUI:()=>ui,getMultiplayerState:()=>({lat:currentPoint&&currentPoint.lat,lng:currentPoint&&currentPoint.lng,heading:currentHeading,speed:isWalkingMode()?5:(activeVehicle&&activeVehicle.speedKmh||0),vehicle:isWalkingMode()?'person':(activeVehicle&&activeVehicle.name||'car'),mode:isWalkingMode()?'walking':'driving'}),snapMultiplayerPosition:(lat,lng,heading)=>{const p=L.latLng(Number(lat),Number(lng));if(!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||!townRoadGeometry.length)return null;const road=nearestTownRoadSegment(p,Number(heading)||0);if(!road||road.distance>18)return null;return {lat:road.point.lat,lng:road.point.lng,heading:road.heading};}};
window.dispatchEvent(new Event('sho1re1:drive-ready'));
})();
