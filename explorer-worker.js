importScripts("./gps-source.js","./elevation-core.js","./ride-core.js","./wrapped-core.js","./explorer-core.js","./explorer-storage.js");
"use strict";
function request(req){
  return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
}
function finished(tx){
  return new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||new Error("Speichervorgang abgebrochen."));});
}
async function load(db,force){
  for(;;){
    const tx=db.transaction(["rides","explorer"]),store=tx.objectStore("explorer");
    const [revision,prior]=await Promise.all([request(store.get("revision")),request(store.get("network"))]);
    if(!force && prior?.network.version===VELOXExplorer.VERSION && prior.revision===revision)
      return {network:prior.network,processed:0,saved:true};
    const rides=await request(tx.objectStore("rides").getAll());
    const built=await VELOXExplorer.build(rides,force?null:prior?.network);
    const write=db.transaction("explorer","readwrite"),done=finished(write),target=write.objectStore("explorer");
    const actual=await request(target.get("revision"));
    if(actual!==revision){await done;continue;}
    target.put({revision,network:built.network},"network");
    try{await done;}catch(error){
      if(error.name==="QuotaExceededError")return {...built,saved:false};
      throw error;
    }
    return {...built,saved:true};
  }
}
self.onmessage=async({data})=>{
  let db;
  try{
    const open=indexedDB.open("velox-local",VELOXStorage.version);
    open.onupgradeneeded=()=>VELOXStorage.upgrade(open.result);
    db=await request(open);
    db.onversionchange=()=>db.close();
    self.postMessage(await load(db,data.force));
  }catch{self.postMessage({error:"Das lokale Netz konnte nicht geladen werden. Bitte erneut versuchen."});}
  finally{db?.close();}
};
