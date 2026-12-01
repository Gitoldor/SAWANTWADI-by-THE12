const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store"
};
function json(data, status=200) {
  return new Response(JSON.stringify(data), {status, headers:{...cors,"Content-Type":"application/json"}});
}
function validRoom(id) { return /^[a-f0-9-]{36}$/i.test(id); }

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS room_meta (id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL)");
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/create") {
      this.ctx.storage.sql.exec("INSERT OR IGNORE INTO room_meta (id, created_at) VALUES (1, ?)", Date.now());
      return json({ok:true});
    }
    if (request.method === "GET" && url.pathname === "/connect") {
      if (request.headers.get("Upgrade") !== "websocket") return json({error:"WebSocket upgrade required"},426);
      const meta = this.ctx.storage.sql.exec("SELECT created_at FROM room_meta WHERE id=1").toArray();
      if (!meta.length) return json({error:"Room does not exist"},404);
      const name = String(url.searchParams.get("name") || "Player").trim().slice(0,24) || "Player";
      const peers = this.ctx.getWebSockets();
      if (peers.length >= 30) return json({error:"Server is full (30 players maximum)"},429);
      const pair = new WebSocketPair();
      const client = pair[0], server = pair[1];
      const playerId = crypto.randomUUID();
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({playerId,name,lastMessageAt:0,state:null,combatHits:{}});
      server.send(JSON.stringify({type:"welcome",playerId,players:peers.map(ws=>{const a=ws.deserializeAttachment();return a?{...a,...(a.state||{}),id:a.playerId}:null}).filter(Boolean)}));
      this.broadcast({type:"join",player:{id:playerId,name}},server);
      return new Response(null,{status:101,webSocket:client});
    }
    return json({error:"Not found"},404);
  }
  broadcast(payload, except=null) {
    const data=JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      try { ws.send(data); } catch (_) {}
    }
  }
  webSocketMessage(ws, message) {
    let data;
    try { data=JSON.parse(message); } catch (_) { return; }
    const attachment=ws.deserializeAttachment() || {};
    const now=Date.now();
    if (now-(attachment.lastMessageAt||0)<70) return;
    attachment.lastMessageAt=now;
    ws.serializeAttachment(attachment);
    if(data.type==="combat-hit"){
      const targetId=String(data.targetId||"");
      if(!/^[a-f0-9-]{36}$/i.test(targetId)||targetId===attachment.playerId)return;
      const peers=this.ctx.getWebSockets();
      const target=peers.find(peer=>{const a=peer.deserializeAttachment()||{};return a.playerId===targetId;});
      if(!target)return;
      const victim=target.deserializeAttachment()||{},attackerState=attachment.state,victimState=victim.state;
      if(!attackerState||!victimState||now-(attackerState.updatedAt||0)>3000||now-(victimState.updatedAt||0)>3000)return;
      if(attackerState.vehicle!=="plane"||victimState.vehicle!=="plane"||attackerState.mode!=="free"||victimState.mode!=="free")return;
      const rad=Math.PI/180,lat1=attackerState.lat*rad,lat2=victimState.lat*rad;
      const dLat=(victimState.lat-attackerState.lat)*rad,dLng=(victimState.lng-attackerState.lng)*rad;
      const h=Math.sin(dLat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLng/2)**2;
      const distance=6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
      if(distance>350)return;
      const key=targetId,previous=attachment.combatHits&&attachment.combatHits[key];
      const hits=previous&&now-previous.at<5000?previous.count+1:1;
      attachment.combatHits={...(attachment.combatHits||{}),[key]:{count:hits,at:now}};
      ws.serializeAttachment(attachment);
      ws.send(JSON.stringify({type:"combat-progress",targetId,hits,required:10}));
      if(hits>=10){
        target.send(JSON.stringify({type:"shot-down",by:attachment.playerId}));
        ws.send(JSON.stringify({type:"combat-confirmed",targetId}));
        attachment.combatHits[key]={count:0,at:now};
        ws.serializeAttachment(attachment);
      }
      return;
    }
    if (data.type !== "state") return;
    const s=data.state || {};
    const lat=Number(s.lat), lng=Number(s.lng), heading=Number(s.heading)||0, speed=Number(s.speed)||0;
    if (!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180) return;
    const state={
      id:attachment.playerId,name:attachment.name,
      lat,lng,heading:((heading%360)+360)%360,
      speed:Math.max(0,Math.min(2000,speed)),
      vehicle:String(s.vehicle||"car").slice(0,32),
      mode:String(s.mode||"driving").slice(0,16),
      updatedAt:now
    };
    attachment.state=state;ws.serializeAttachment(attachment);
    this.broadcast({type:"state",player:state});
  }
  webSocketClose(ws) {
    const a=ws.deserializeAttachment() || {};
    this.broadcast({type:"leave",id:a.playerId});
  }
  webSocketError(ws) {
    try { ws.close(1011,"Connection error"); } catch (_) {}
  }
}

export default {
  async fetch(request, env) {
    const url=new URL(request.url);
    if(request.method==="GET" && url.pathname==="/health") return json({ok:true,service:"Sho1re1 Multiplayer"});
    if(request.method==="OPTIONS") return new Response(null,{status:204,headers:cors});
    if(request.method==="POST" && url.pathname==="/api/rooms") {
      let body;
      try {
        const raw=await request.text();
        if(raw.length>5000) return json({error:"Request too large"},413);
        body=JSON.parse(raw||"{}");
      } catch (_) {
        return json({error:"Valid membership credentials required"},400);
      }
      if((typeof body.sessionToken!=="string"||!body.sessionToken) &&
         (typeof body.credential!=="string"||!body.credential)) {
        return json({error:"Sign in with an active MAX account to create a server"},401);
      }
      let membership;
      try {
        const check=await fetch("https://sawantwadi-read-api.onrender.com/pro-status",{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            sessionToken:typeof body.sessionToken==="string"?body.sessionToken:"",
            credential:typeof body.credential==="string"?body.credential:""
          }),
          cache:"no-store"
        });
        membership=await check.json();
        if(!check.ok || membership.success!==true || membership.active!==true ||
           !["MAX_30D","BUSINESS_MAX"].includes(String(membership.planId||"").trim().toUpperCase())) {
          return json({error:"An active MAX membership is required to create a server"},403);
        }
      } catch (_) {
        return json({error:"Could not verify MAX membership right now"},503);
      }
      const id=crypto.randomUUID();
      const stub=env.ROOMS.get(env.ROOMS.idFromName(id));
      const response=await stub.fetch("https://room/create",{method:"POST"});
      if(!response.ok) return json({error:"Could not create room"},500);
      return json({roomId:id});
    }
    const match=url.pathname.match(/^\/api\/rooms\/([a-f0-9-]{36})\/ws$/i);
    if(match && request.method==="GET") {
      if(request.headers.get("Upgrade")!=="websocket") return json({error:"WebSocket upgrade required"},426);
      const id=match[1];
      const stub=env.ROOMS.get(env.ROOMS.idFromName(id));
      const target=new URL("https://room/connect");
      target.searchParams.set("name",String(url.searchParams.get("name")||"Player").slice(0,24));
      return stub.fetch(new Request(target.toString(),{method:"GET",headers:request.headers}));
    }
    return json({error:"Not found"},404);
  }
};