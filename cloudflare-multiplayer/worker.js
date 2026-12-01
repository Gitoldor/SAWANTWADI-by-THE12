const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type","Cache-Control":"no-store"};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}});}
function validClient(id){return /^[a-f0-9-]{36}$/i.test(id);}
export class Room{
 constructor(ctx,env){this.ctx=ctx;this.env=env;this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS room_meta (id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL)");}
 async fetch(request){
  const url=new URL(request.url);
  if(request.method==="POST"&&url.pathname==="/create"){this.ctx.storage.sql.exec("INSERT OR IGNORE INTO room_meta (id, created_at) VALUES (1, ?)",Date.now());return json({ok:true});}
  if(request.method==="GET"&&url.pathname==="/connect"){
   if(request.headers.get("Upgrade")!=="websocket")return json({error:"WebSocket upgrade required"},426);
   if(!this.ctx.storage.sql.exec("SELECT created_at FROM room_meta WHERE id=1").toArray().length)return json({error:"Room does not exist"},404);
   const name=String(url.searchParams.get("name")||"Player").trim().slice(0,24)||"Player",clientId=String(url.searchParams.get("clientId")||"");
   if(!validClient(clientId))return json({error:"Invalid player identity"},400);
   const peers=this.ctx.getWebSockets();
   for(const old of peers){try{if(old.deserializeAttachment()?.clientId===clientId)old.close(4001,"Replaced by reconnect");}catch(_){}}
   const active=this.ctx.getWebSockets().filter(ws=>{try{return ws.deserializeAttachment()?.clientId!==clientId;}catch(_){return false;}});
   const unique=new Set();for(const ws of active){try{const a=ws.deserializeAttachment()||{};if(a.clientId)unique.add(a.clientId);}catch(_){}}
   if(unique.size>=30)return json({error:"Server is full (30 players maximum)"},429);
   const pair=new WebSocketPair(),client=pair[0],server=pair[1],playerId=clientId;
   this.ctx.acceptWebSocket(server);server.serializeAttachment({playerId,clientId,name,lastMessageAt:0,state:null});
   const players=this.ctx.getWebSockets().filter(ws=>ws!==server).map(ws=>{try{const a=ws.deserializeAttachment();return a&&a.clientId!==clientId&&a.state?{...a.state,id:a.playerId,name:a.name}:null;}catch(_){return null;}}).filter(Boolean);
   server.send(JSON.stringify({type:"welcome",playerId,players}));this.broadcast({type:"join",player:{id:playerId,name}},server);
   return new Response(null,{status:101,webSocket:client});
  }
  return json({error:"Not found"},404);
 }
 broadcast(payload,except=null){const data=JSON.stringify(payload);for(const ws of this.ctx.getWebSockets()){if(ws===except)continue;try{ws.send(data);}catch(_){}}}
 webSocketMessage(ws,message){
  let data;try{data=JSON.parse(message);}catch(_){return;}const a=ws.deserializeAttachment()||{},now=Date.now();
  if(data.type==="heartbeat"){a.lastMessageAt=now;ws.serializeAttachment(a);return;}if(data.type==="defend"){if(now-(a.lastActionAt||0)<110)return;a.lastActionAt=now;const s=a.state;if(!s||now-(s.updatedAt||0)>3000)return;const taps=a.defenseTaps&&now-a.defenseAt<8000?a.defenseTaps+1:1;a.defenseTaps=taps;a.defenseAt=now;if(taps>=10){a.defenseTaps=0;a.health=10;for(const peer of this.ctx.getWebSockets()){if(peer===ws)continue;try{const other=peer.deserializeAttachment()||{};if(other.combatHits&&other.combatHits[a.playerId]){other.combatHits[a.playerId]={count:0,at:now};peer.serializeAttachment(other);peer.send(JSON.stringify({type:"combat-blocked",targetId:a.playerId}));}}catch(_){}}ws.send(JSON.stringify({type:"defense-success",health:10,taps:0}));}else{ws.send(JSON.stringify({type:"defense-progress",taps,health:Number.isFinite(a.health)?a.health:10}));}ws.serializeAttachment(a);return;}if(data.type==="combat-hit"){if(now-(a.lastMessageAt||0)<110)return;a.lastMessageAt=now;const targetId=String(data.targetId||"");if(!validClient(targetId)||targetId===a.playerId)return;const target=this.ctx.getWebSockets().find(peer=>{try{return peer.deserializeAttachment()?.playerId===targetId;}catch(_){return false;}});if(!target)return;const victim=target.deserializeAttachment()||{},attackerState=a.state,victimState=victim.state;if(!attackerState||!victimState||now-(attackerState.updatedAt||0)>3000||now-(victimState.updatedAt||0)>3000)return;if(attackerState.vehicle!=="plane"||attackerState.mode!=="free")return;const rad=Math.PI/180,lat1=attackerState.lat*rad,lat2=victimState.lat*rad,dLat=(victimState.lat-attackerState.lat)*rad,dLng=(victimState.lng-attackerState.lng)*rad,h=Math.sin(dLat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLng/2)**2,distance=6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));if(distance>350)return;const health=Math.max(0,(Number.isFinite(victim.health)?victim.health:10)-1);victim.health=health;target.serializeAttachment(victim);target.send(JSON.stringify({type:"incoming-attack",health,defenseTaps:Number(victim.defenseTaps)||0,by:a.playerId}));const old=a.combatHits&&a.combatHits[targetId],hits=old&&now-old.at<5000?old.count+1:1;a.combatHits={...(a.combatHits||{}),[targetId]:{count:hits,at:now}};ws.serializeAttachment(a);ws.send(JSON.stringify({type:"combat-progress",targetId,hits,health,required:10}));if(health<=0||hits>=10){target.send(JSON.stringify({type:"shot-down",by:a.playerId,respawnLat:Number.isFinite(victimState.gpsLat)?victimState.gpsLat:victimState.lat,respawnLng:Number.isFinite(victimState.gpsLng)?victimState.gpsLng:victimState.lng,respawnHeading:Number(victimState.gpsHeading)||0}));ws.send(JSON.stringify({type:"combat-confirmed",targetId}));a.combatHits[targetId]={count:0,at:now};victim.health=10;victim.defenseTaps=0;target.serializeAttachment(victim);ws.serializeAttachment(a);}return;}if(data.type!=="state"||now-(a.lastMessageAt||0)<110)return;
  const s=data.state||{},lat=Number(s.lat),lng=Number(s.lng),heading=Number(s.heading)||0,speed=Number(s.speed)||0;
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return;
  const gpsLat=Number(s.gpsLat),gpsLng=Number(s.gpsLng),gpsValid=Number.isFinite(gpsLat)&&Number.isFinite(gpsLng)&&Math.abs(gpsLat)<=90&&Math.abs(gpsLng)<=180;const state={id:a.playerId,name:a.name,lat,lng,health:Number.isFinite(a.health)?a.health:10,...(gpsValid?{gpsLat,gpsLng,gpsHeading:Number(s.gpsHeading)||0}:{}),heading:((heading%360)+360)%360,speed:Math.max(0,Math.min(2000,speed)),vehicle:String(s.vehicle||"car").slice(0,32),mode:String(s.mode||"driving").slice(0,16),updatedAt:now};
  a.lastMessageAt=now;a.state=state;ws.serializeAttachment(a);this.broadcast({type:"state",player:state});
 }
 webSocketClose(ws){const a=ws.deserializeAttachment()||{},replacement=this.ctx.getWebSockets().some(other=>{if(other===ws)return false;try{return other.deserializeAttachment()?.clientId===a.clientId;}catch(_){return false;}});if(!replacement&&a.playerId)this.broadcast({type:"leave",id:a.playerId});}
 webSocketError(ws){try{ws.close(1011,"Connection error");}catch(_){}}
}
export default{async fetch(request,env){
 const url=new URL(request.url);
 if(request.method==="GET"&&url.pathname==="/health")return json({ok:true,service:"Sho1re1 Multiplayer"});
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(request.method==="POST"&&url.pathname==="/api/rooms"){
  let body;try{const raw=await request.text();if(raw.length>5000)return json({error:"Request too large"},413);body=JSON.parse(raw||"{}");}catch(_){return json({error:"Valid membership credentials required"},400);}
  if((typeof body.sessionToken!=="string"||!body.sessionToken)&&(typeof body.credential!=="string"||!body.credential))return json({error:"Sign in with an active MAX account to create a server"},401);
  let membership;try{const check=await fetch("https://sawantwadi-read-api.onrender.com/pro-status",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionToken:typeof body.sessionToken==="string"?body.sessionToken:"",credential:typeof body.credential==="string"?body.credential:""}),cache:"no-store"});membership=await check.json();if(!check.ok||membership.success!==true||membership.active!==true||!["MAX_30D","BUSINESS_MAX"].includes(String(membership.planId||"").trim().toUpperCase()))return json({error:"An active MAX membership is required to create a server"},403);}catch(_){return json({error:"Could not verify MAX membership right now"},503);}
  const id=crypto.randomUUID(),stub=env.ROOMS.get(env.ROOMS.idFromName(id)),response=await stub.fetch("https://room/create",{method:"POST"});if(!response.ok)return json({error:"Could not create room"},500);return json({roomId:id});
 }
 const match=url.pathname.match(/^\/api\/rooms\/([a-f0-9-]{36})\/ws$/i);
 if(match&&request.method==="GET"){if(request.headers.get("Upgrade")!=="websocket")return json({error:"WebSocket upgrade required"},426);const stub=env.ROOMS.get(env.ROOMS.idFromName(match[1])),target=new URL("https://room/connect");target.searchParams.set("name",String(url.searchParams.get("name")||"Player").slice(0,24));target.searchParams.set("clientId",String(url.searchParams.get("clientId")||""));return stub.fetch(new Request(target.toString(),{method:"GET",headers:request.headers}));}
 return json({error:"Not found"},404);
}};