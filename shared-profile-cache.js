/* Shared local cache for database-backed author profiles. */
(function(root){
  "use strict";
  var PREFIX="sho1re1_profile_cache_v2:";
  function key(email){return PREFIX+String(email||"").trim().toLowerCase();}
  function read(email){
    try{var raw=localStorage.getItem(key(email));if(!raw)return null;var p=JSON.parse(raw);return p&&typeof p==="object"?{name:String(p.name||""),pfp:String(p.pfp||""),version:Number(p.version)||0}:null;}catch(_){return null;}
  }
  function write(email,profile){
    if(!email||!profile)return null;
    var value={name:String(profile.name||""),pfp:String(profile.pfp||""),version:Number(profile.version)||0};
    try{localStorage.setItem(key(email),JSON.stringify(value));}catch(_){}
    return value;
  }
  function rememberRows(rows){
    if(!Array.isArray(rows))return rows;
    rows.forEach(function(row){
      if(!row||!row.email)return;
      var name=String(row.author_name||row.creator||"");
      var pfp=String(row.author_picture||row.creatorAvatar||"");
      if(!name&&!pfp)return;
      var version=Number(row.author_profile_updated_at)||0;
      var saved=read(row.email);
      if(!saved||version>saved.version||(!saved.name&&!saved.pfp))write(row.email,{name:name||saved&&saved.name,pfp:pfp||saved&&saved.pfp,version:version});
    });
    return rows.map(apply);
  }
  function apply(row){
    if(!row||!row.email)return row;
    var saved=read(row.email);if(!saved)return row;
    var version=Number(row.author_profile_updated_at)||0;
    if(version>saved.version){
      var name=String(row.author_name||"");
      var pfp=String(row.author_picture||"");
      if(name||pfp)saved=write(row.email,{name:name||saved.name,pfp:pfp||saved.pfp,version:version})||saved;
    }
    if(version<=saved.version){
      var copy=Object.assign({},row);
      if(saved.name){copy.author_name=saved.name;copy.creator=saved.name;}
      if(saved.pfp){copy.author_picture=saved.pfp;copy.creatorAvatar=saved.pfp;}
      return copy;
    }
    return row;
  }
  root.Sho1re1Profiles={read:read,write:write,rememberRows:rememberRows,apply:apply};
})(window);
