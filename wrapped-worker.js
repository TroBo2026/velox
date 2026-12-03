importScripts("./gps-source.js","./elevation-core.js","./ride-core.js","./analytics-core.js",
  "./wrapped-core.js","./explorer-core.js","./explorer-storage.js","./wrapped-report.js","./wrapped-session.js");
const session=VELOXWrappedSession();
self.onmessage=async({data})=>{
  try{
    let value;
    if(data.op==="init")value=await session.init();
    else if(data.op==="live")value=session.live(data.query);
    else value=await session.annual(data.year,data.rebuild);
    self.postMessage({id:data.id,op:data.op,value});
  }catch{self.postMessage({id:data.id,error:"Die lokale Auswertung ist fehlgeschlagen. Bitte erneut öffnen."});}
};
