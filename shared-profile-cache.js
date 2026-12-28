/* Local cache for the signed-in user's own database profile only. */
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
  root.Sho1re1Profiles={read:read,write:write};
})(window);
