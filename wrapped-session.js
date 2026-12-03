/* Per-view IndexedDB session shared by worker and main-thread fallback. */
(function(root){
  "use strict";
  root.VELOXWrappedSession=function(){
    const result=req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    const complete=tx=>new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});
    let db,model,revision;
    async function init(){
      const open=indexedDB.open("velox-local",VELOXStorage.version);
      open.onupgradeneeded=()=>VELOXStorage.upgrade(open.result);
      db=await result(open);db.onversionchange=()=>db.close();
      const tx=db.transaction(["rides","explorer"]),store=tx.objectStore("explorer");
      const [rides,rev,cache]=await Promise.all([result(tx.objectStore("rides").getAll()),result(store.get("revision")),result(store.get("network"))]);
      revision=rev??0;
      model=await VELOXReport.prepare(rides,cache && cache.revision===rev && cache.network.version===VELOXExplorer.VERSION?cache.network:null);
      return {years:[...new Set(model.entries.map(e=>new Date(e.ride.startedAt).getFullYear()))].sort((a,b)=>b-a),
        ids:model.entries.map(e=>e.ride.id),duplicates:model.net.duplicates};
    }
    async function annual(year,rebuild){
      const now=new Date(),key=["annual",year],status=VELOXReport.annualStatus(year,now);
      if(status==="locked")return {report:null};
      const old=await result(db.transaction("explorer").objectStore("explorer").get(key));
      if(old && !rebuild && status==="final")return {report:old.current,previous:old.previous,stored:true,revision};
      const report=VELOXReport.annual(model,year,now);
      report.revision=revision;
      if(status!=="final" || !report.stats.count)return {report,stored:false,revision};
      const tx=db.transaction("explorer","readwrite"),store=tx.objectStore("explorer"),done=complete(tx);
      const [actual,saved]=await Promise.all([result(store.get("revision")),result(store.get(key))]);
      if((actual??0)!==revision){await done;return {reload:true};}
      const oldReport=saved?.current;
      const previous=oldReport?{asOf:oldReport.asOf,revision:oldReport.revision,
        distanceM:oldReport.stats.distanceM,count:oldReport.stats.count,growth:oldReport.net.growth}:null;
      store.put({current:report,previous},key);
      try{await done;}catch(e){if(e?.name==="QuotaExceededError")return {report,stored:false,revision};throw e;}
      return {report,previous,stored:true,revision};
    }
    return {init,annual,live:query=>VELOXReport.live(model,query),close:()=>db?.close()};
  };
})(typeof self!=="undefined"?self:this);
