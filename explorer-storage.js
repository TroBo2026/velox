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
  root.VELOXStorage={version:2,upgrade,changed};
})(typeof self!=="undefined"?self:this);
