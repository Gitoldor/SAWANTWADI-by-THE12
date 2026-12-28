/* Shared local cache for database profiles, keyed by the user's stable email identity. */
(function(root){
  "use strict";
  var V3="sho1re1_profile_cache_v3:";
  var V2="sho1re1_profile_cache_v2:";
  var V1="sho1re1_profile_cache_v1:";
  function normalized(identity){return String(identity||"").trim().toLowerCase();}
  function keys(identity){
    var id=normalized(identity);
    return id?[V3+id,V2+id,V1+id]:[];
  }
  function unpack(raw){
    try{
      var p=JSON.parse(raw);
      if(!p||typeof p!=="object"||Array.isArray(p))return null;
      var value={
        name:String(p.name||"").trim(),
        pfp:String(p.pfp||"").trim(),
        version:Number(p.version)||0,
        savedAt:Number(p.savedAt)||0
      };
      return value.name||value.pfp?value:null;
    }catch(_){return null;}
  }
  function read(identity){
    var list=keys(identity);
    for(var i=0;i<list.length;i++){
      try{
        var raw=localStorage.getItem(list[i]);
        if(!raw)continue;
        var value=unpack(raw);
        if(!value)continue;
        // Migrate older copies forward so every page reads the same latest key.
        if(i>0){
          try{
            if(!value.savedAt)value.savedAt=Date.now();
            localStorage.setItem(list[0],JSON.stringify(value));
          }catch(_){}
        }
        return value;
      }catch(_){}
    }
    return null;
  }
  function write(identity,profile){
    var id=normalized(identity);
    if(!id||!profile||typeof profile!=="object")return null;
    var previous=read(id)||{name:"",pfp:"",version:0,savedAt:0};
    var nextVersion=Number(profile.version)||0;
    var previousVersion=Number(previous.version)||0;
    var isOlder=!!(nextVersion&&previousVersion&&nextVersion<previousVersion);
    var value=isOlder?previous:{
      // An incomplete response must never erase a good name or photo already saved.
      name:String(profile.name||"").trim()||previous.name,
      pfp:String(profile.pfp||"").trim()||previous.pfp,
      version:nextVersion||previousVersion,
      savedAt:Date.now()
    };
    var payload=JSON.stringify(value);
    try{localStorage.setItem(V3+id,payload);}catch(_){}
    // Keep v2 in sync for older app modules that still read the previous key.
    try{localStorage.setItem(V2+id,payload);}catch(_){}
    return value;
  }
  function clear(identity){
    var list=keys(identity);
    for(var i=0;i<list.length;i++){try{localStorage.removeItem(list[i]);}catch(_){}}
  }
  root.Sho1re1Profiles={read:read,write:write,clear:clear,key:function(identity){var id=normalized(identity);return id?V3+id:"";}};
})(window);
