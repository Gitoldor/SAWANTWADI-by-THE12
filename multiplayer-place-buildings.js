/* Procedural 3D landmark buildings used instead of floating map pins. */
(() => {
  'use strict';
  if (window.__sho1re1PlaceBuildings) return;
  window.__sho1re1PlaceBuildings = true;
  let ctx = null;
  const materials = {};
  function mat(key,color,roughness=.82) {
    if (!materials[key]) materials[key] = new ctx.THREE.MeshStandardMaterial({color,roughness,metalness:0});
    return materials[key];
  }
  function box(g,w,h,d,m,x,y,z) {
    const mesh = new ctx.THREE.Mesh(new ctx.THREE.BoxGeometry(w,h,d),m);
    mesh.position.set(x,y,z); mesh.castShadow=false; mesh.receiveShadow=true; g.add(mesh); return mesh;
  }
  function build(p) {
    const T=ctx.THREE, g=new T.Group();
    const text=((p.title||p.name||'')+' '+(p.type||p.subtype||'')).toLowerCase();
    const shop=/shop|market|store|restaurant|hotel|cafe|business|commercial|bakery/.test(text);
    const landmark=/temple|church|mosque|fort|palace|museum|school|college|hospital|station|landmark/.test(text);
    const h=landmark?12:shop?8.5:7;
    const wall=mat(shop?'shopwall':'wall',shop?0xd8c7a9:landmark?0xc9c4b9:0xd2d5d2);
    const roof=mat('roof',shop?0x596d72:landmark?0x8d5140:0x687780);
    const glass=mat('glass',0x477b91,.32), trim=mat('trim',0xf0e8d8), door=mat('door',0x594b3c);
    const sign=mat('sign',0x1b5268,.55), ground=mat('plinth',0x6f7777);
    box(g,11,.65,9,ground,0,.32,0);
    box(g,9,h,7.2,wall,0,.65+h/2,0);
    // Distinct roof silhouettes help landmarks read as buildings at game-camera distance.
    if (landmark) {
      const cap=new T.Mesh(new T.ConeGeometry(6.2,4.5,4),roof);cap.position.set(0,.65+h+2.1,0);cap.rotation.y=Math.PI/4;g.add(cap);
    } else {
      box(g,9.5,.55,7.7,roof,0,.65+h+.27,0);
      if (!shop) box(g,9.25,.35,7.45,trim,0,.82,0);
    }
    // Front facade faces the default map camera; windows and a visible entrance give scale.
    for (const x of [-2.8,0,2.8]) {
      box(g,1.35,1.65,.12,glass,x,2.35,3.67);
      box(g,1.5,.12,.16,trim,x,3.2,3.7);
      box(g,.12,1.8,.16,trim,x-0.75,2.35,3.7);
      box(g,.12,1.8,.16,trim,x+0.75,2.35,3.7);
    }
    box(g,1.35,2.65,.18,door,0,1.98,3.72);
    if (shop) {
      box(g,6.8,.8,.28,sign,0,h-1.0,3.8);
      box(g,7.1,.18,1.0,roof,0,h-1.75,4.05);
    } else {
      // Side windows make the object legible when approached from another direction.
      for (const z of [-2,0,2]) box(g,.12,1.5,1.2,glass,4.57,2.7,z);
    }
    if (landmark) {
      box(g,1.3,2.5,1.3,trim,0,h+1.25,0);
      const spire=new T.Mesh(new T.ConeGeometry(.85,2.8,8),roof);spire.position.y=h+3.9;g.add(spire);
    }
    g.position.copy(ctx.localPoint(Number(p.lat),Number(p.lng)));
    g.position.y=ctx.sampleHeight(Number(p.lat),Number(p.lng));
    g.add(ctx.labelSprite(p.title||p.name||p.type||'PLACE'));
    g.children[g.children.length-1].position.y=h+5.2;
    g.userData.place=p;
    return g;
  }
  window.Sho1re1PlaceBuildings = {
    init: c => {ctx=c;},
    render: items => {
      if (!ctx) return;
      ctx.clearGroup(ctx.group);
      for (const p of items||[]) {
        if (!Number.isFinite(Number(p.lat))||!Number.isFinite(Number(p.lng))) continue;
        const pos=ctx.localPoint(Number(p.lat),Number(p.lng));
        if (Math.hypot(pos.x,pos.z)>8500) continue;
        ctx.group.add(build(p));
      }
    }
  };
})();