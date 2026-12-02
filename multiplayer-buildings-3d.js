/* Real OSM building footprints extruded into the Sawantwadi multiplayer world. */
(() => {
  'use strict';
  if (window.__sho1re1Buildings3D) return;
  window.__sho1re1Buildings3D = true;
  let ctx = null, lastCenter = null, busy = false, lastLoaded = 0, count = 0;
  const ENDPOINTS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
  ];
  const rad = n => n * Math.PI / 180;
  const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
  function clear() {
    while (ctx.group.children.length) {
      const o = ctx.group.children.pop();
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material.dispose();
      }
      ctx.group.remove(o);
    }
  }
  function heightFor(tags) {
    const raw = String(tags.height || '').match(/[0-9]+(?:\\.[0-9]+)?/);
    const levels = Number(tags['building:levels']) || Number(tags['building:levels:underground']) || 0;
    const value = raw ? Number(raw[0]) : levels ? levels * 3.15 : 6.5;
    return clamp(value, 3.2, 55);
  }
  function makeBuilding(el, materialCache) {
    const geom = el.geometry;
    if (!Array.isArray(geom) || geom.length < 4) return null;
    const tags = el.tags || {}, points = [];
    for (const p of geom) {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
      const v = ctx.localPoint(p.lat,p.lon);
      if (Math.hypot(v.x,v.z) > 3100) return null;
      points.push([v.x,-v.z]);
    }
    if (points.length < 4) return null;
    if (Math.hypot(points[0][0]-points[points.length-1][0],points[0][1]-points[points.length-1][1]) < .05) points.pop();
    if (points.length < 3) return null;
    const shape = new ctx.THREE.Shape();
    shape.moveTo(points[0][0],points[0][1]);
    for (let i=1;i<points.length;i++) shape.lineTo(points[i][0],points[i][1]);
    shape.closePath();
    const h = heightFor(tags);
    let kind = 'other';
    if (/retail|commercial|yes|supermarket|warehouse|industrial/.test(String(tags.building||'')) || tags.shop || tags.amenity === 'marketplace') kind = 'shop';
    else if (/house|residential|apartments|detached|terrace/.test(String(tags.building||''))) kind = 'home';
    const color = kind === 'shop' ? 0xc5b8a2 : kind === 'home' ? 0xc9c5bb : 0xb8c1c7;
    const key = kind + ':' + color;
    if (!materialCache.has(key)) materialCache.set(key,new ctx.THREE.MeshStandardMaterial({color,roughness:.92,metalness:0}));
    const geometry = new ctx.THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,curveSegments:1,steps:1});
    geometry.rotateX(-Math.PI/2);
    geometry.computeVertexNormals();
    const mesh = new ctx.THREE.Mesh(geometry,materialCache.get(key));
    const center = el.center || geom[Math.floor(geom.length/2)];
    mesh.position.y = ctx.sampleHeight(center.lat,center.lon);
    mesh.userData.osmBuildingId = el.id;
    mesh.userData.name = tags.name || tags['name:en'] || tags.shop || '';
    mesh.userData.buildingType = kind;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    return mesh;
  }
  async function fetchBuildings(center) {
    const south=center.lat-.018, north=center.lat+.018, west=center.lng-.018, east=center.lng+.018;
    const query='[out:json][timeout:25];way["building"]('+south+','+west+','+north+','+east+');out body geom;'; 
    let lastError;
    for (const endpoint of ENDPOINTS) {
      const ctl = new AbortController(), timer = setTimeout(()=>ctl.abort(),28000);
      try {
        const response = await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:'data='+encodeURIComponent(query),signal:ctl.signal,cache:'no-store'});
        if (!response.ok) throw new Error('Overpass HTTP '+response.status);
        const data = await response.json();
        if (!Array.isArray(data.elements)) throw new Error('Invalid OSM building data');
        return data.elements;
      } catch (e) { lastError=e; }
      finally { clearTimeout(timer); }
    }
    throw lastError || new Error('OSM building data unavailable');
  }
  async function redraw(force) {
    if (!ctx || busy) return;
    const center=ctx.getAnchor();
    if (!force && lastCenter && Math.hypot((center.lat-lastCenter.lat)*110540,(center.lng-lastCenter.lng)*107000)<550 && Date.now()-lastLoaded<90000) return;
    busy=true;
    try {
      const elements=await fetchBuildings(center);
      const now=ctx.getAnchor();
      if (Math.hypot((now.lat-center.lat)*110540,(now.lng-center.lng)*107000)>450) return;
      clear();
      const materials=new Map(), seen=new Set();
      let built=0;
      for (const el of elements) {
        if (built>=1050 || seen.has(el.id)) continue;
        seen.add(el.id);
        const mesh=makeBuilding(el,materials);
        if (!mesh) continue;
        ctx.group.add(mesh); built++;
      }
      // Materials are shared by the generated meshes; dispose them only when the whole layer is cleared.
      count=built; lastCenter=center; lastLoaded=Date.now();
      if (ctx.notify) ctx.notify('Real OSM buildings loaded · '+count.toLocaleString()+' footprints');
    } catch (e) {
      console.warn('Sawantwadi 3D buildings:',e);
      if (!count && ctx.notify) ctx.notify('Building footprints unavailable · retry when connected');
    } finally { busy=false; }
  }
  window.Sho1re1Buildings3D = {
    init: context => { ctx=context; return redraw(true); },
    redraw: () => redraw(false),
    refresh: () => redraw(true),
    stats: () => ({buildings:count,lastLoaded})
  };
})();