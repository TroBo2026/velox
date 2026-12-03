/* Shared by the app and the Explorer worker. Both stores change atomically. */
(function(root){
  "use strict";
  function upgrade(db){
    if(!db.objectStoreNames.contains("rides"))db.createObjectStore("rides",{keyPath:"id"});
    if(!db.objectStoreNames.contains("explorer"))db.createObjectStore("explorer");
  }
  function changed(tx,erase){
    const store=tx.objectStore("explorer"),read=store.get("revision");
    read.onsuccess=()=>store.put((read.result??0)+1,"revision");
    if(erase)store.delete("network");
  }
  function eraseAnnual(tx,start){
    // A prior ride can affect all later discoveries. Include the earliest possible local year.
    const year=Number.isFinite(start)?new Date(start-14*3600000).getUTCFullYear():0;
    tx.objectStore("explorer").delete(IDBKeyRange.bound(["annual",year],["annual",Infinity]));
  }
  root.VELOXStorage={version:2,upgrade,changed,eraseAnnual};
})(typeof self!=="undefined"?self:this);
