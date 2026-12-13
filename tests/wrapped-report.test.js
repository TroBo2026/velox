"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const R=require("../wrapped-report"),C=require("../ride-core"),A=require("../analytics-core"),X=require("../explorer-core");
const date=(y,m,d)=>new Date(y,m-1,d,12),scale=180/(6371000*Math.PI);
function ride(id,time,y=0,count=81){
  const startedAt=+time;
  const points=Array.from({length:count},(_,i)=>({lat:y*scale,lon:i*5*scale,t:startedAt+2000*i,accuracy:4}));
  return {id,name:"Privater Tourname "+id,startedAt,endedAt:points.at(-1)?.t??startedAt,points,status:"completed",analysisVersion:C.CURRENT};
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<.01,a+" versus "+b);
test("calendar eligibility, leap day, equal-length civil windows across clock changes",()=>{
  assert.equal(R.annualStatus(2024,date(2024,11,30)),"locked");assert.equal(R.annualStatus(2024,date(2024,12,1)),"preview");
  assert.equal(R.annualStatus(2024,date(2025,1,1)),"final");
  const leap=A.period("2024-02-29","month"),previous=R.previousRange(leap);
  assert.equal(A.dateKey(new Date(previous.start)),"2024-01-03");
  const dst=A.period("2025-03-30","custom","2025-03-31");
  assert.equal(A.dateKey(new Date(R.previousRange(dst).start)),"2025-03-28");
});
test("shared summaries, duplicates, holes, personal types, frequency, snapshots and privacy boundary",async()=>{
  const first=ride("a",date(2024,12,31)),a=ride("b",date(2025,1,1)),b=ride("c",date(2025,12,31));
  const poor=ride("weak",date(2025,4,1),20);poor.points.forEach(p=>p.accuracy=31);
  const missing=ride("empty",date(2025,7,1),0,0);
  const rides=[a,b,first,poor,missing,{...a,id:"duplicate",importedFromId:a.id},{...a,status:"recording"}];
  const before=JSON.stringify(rides),model=await R.prepare(rides);
  const annual=R.annual(model,2025,date(2026,1,1));
  assert.equal(annual.stats.count,4);assert.equal(annual.stats.positioned,3);assert.equal(annual.stats.gainM,null);
  assert.equal(annual.stats.lossM,null);near(annual.net.known,800);near(annual.net.uncertain,400);
  near(annual.net.frequentM,400);assert.equal(annual.net.maxCount,2);assert.equal(annual.type,"Wiedersehen");
  assert.equal(annual.prior.count,1);assert.equal(annual.first.id,"b");assert.equal(annual.longest.id,"b");
  const expected=A.aggregate([a,b,poor,missing].map(r=>({calc:C.analyze(r)})));
  assert.deepEqual(annual.stats,expected);
  const live=R.live(model,{unit:"year",date:"2025-06-01"},date(2026,1,1));
  assert.deepEqual(live.stats,annual.stats);assert.deepEqual(live.map,annual.map);
  const card=R.card(annual);
  assert.deepEqual(Object.keys(card).sort(),["activeMonths","count","gainM","growth","longestM","preview","totalM","type","year"].sort());
  assert.ok(!JSON.stringify(card).includes("Privater"));assert.equal(before,JSON.stringify(rides));
  const preview=R.annual(model,2025,date(2025,12,1));
  assert.equal(preview.stats.count,3);assert.equal(preview.prior.count,0);assert.equal(R.card(preview).preview,true);
  const removed=R.annual(await R.prepare([a]),2025,date(2026,1,1));
  assert.equal(removed.type,null);near(removed.net.fresh,400);
});
test("empty, one ride, missing measurements, year boundary and calendar trends",async()=>{
  const model=await R.prepare([]);
  assert.equal(R.annual(model,2025,date(2025,11,1)),null);
  const empty=R.live(model,{unit:"all"},date(2025,1,1));
  assert.equal(empty.stats.count,0);assert.equal(empty.stats.distanceM,null);assert.equal(empty.prior,null);
  assert.equal(R.live(model,{unit:"custom",date:"2024-02-30",end:"2024-02-28"}),null);
  const r=ride("leap",date(2024,2,29)),only=await R.prepare([r]);
  const live=R.live(only,{unit:"custom",date:"2024-02-29",end:"2024-02-29"},date(2024,3,1));
  assert.equal(live.bars[0].key,"2024-02-29");near(live.bars[0].cumulative,400);assert.equal(live.milestone,1);
  const blank=R.annual(await R.prepare([ride("no sensors",date(2024,1,1),0,1)]),2024,date(2025,1,1));
  assert.equal(blank.stats.averageKmh,null);assert.equal(blank.longest,null);assert.deepEqual(blank.active,[]);
});
test("80-ride archive reconciles Explorer and Analytics after replay",async()=>{
  const rides=Array.from({length:80},(_,i)=>ride("r"+i,date(2024,1,i+1),Math.floor(i/4)*24,401));
  const t=performance.now(),model=await R.prepare(rides),built=performance.now();
  const report=R.annual(model,2024,date(2025,1,1)),end=performance.now();
  near(report.net.unique,40000);near(report.stats.distanceM,160000);near(report.net.known,120000);
  near(report.bars.at(-1).cumulative,40000);assert.equal(report.net.maxCount,4);
  const cached=await R.prepare(rides,model.net);assert.deepEqual(report.stats,R.annual(cached,2024,date(2025,1,1)).stats);
  assert.equal(model.net.version,X.VERSION);
  console.log("32080 synthetic fixes: cold model",Math.round(built-t),"ms; annual report",Math.round(end-built),"ms; report bytes",Buffer.byteLength(JSON.stringify(report)));
});

test("fused intervals agree in Analytics, Explorer and both Wrapped reports",async()=>{
  const r=ride("fusion",date(2025,5,4),0,5);
  r.points.forEach((p,i)=>{p.t=r.startedAt+i*1000;p.speed=i===2?0:5;});
  r.endedAt=r.points.at(-1).t;
  const model=await R.prepare([r]),summary=A.aggregate([{calc:C.analyze(r)}]);
  const live=R.live(model,{unit:"year",date:"2025-05-04"},date(2026,1,1));
  assert.deepEqual(live.stats,summary);
  assert.deepEqual(R.annual(model,2025,date(2026,1,1)).stats,summary);
  near(summary.distanceM,20);near(model.net.rides[0].total,summary.distanceM);
  assert.equal(summary.movingSeconds,4);
});

test("web-2.3 excludes the same excursion from Explorer, Analytics and both Wrapped periods",async()=>{
  const r=ride("excursion",date(2025,5,4),0,7);
  [0,5,10,35,10,15,20].forEach((x,i)=>{
    r.points[i].lon=x*scale;
    r.points[i].t=r.startedAt+i*1000;
    r.points[i].speed=[5,5,2,2,2,5,5][i];
  });
  r.endedAt=r.points.at(-1).t;
  const model=await R.prepare([r]),summary=A.aggregate([{calc:C.analyze(r)}]);
  near(summary.distanceM,20);near(model.net.rides[0].total,summary.distanceM);
  assert.deepEqual(R.live(model,{unit:"year",date:"2025-05-04"},date(2026,1,1)).stats,summary);
  assert.deepEqual(R.annual(model,2025,date(2026,1,1)).stats,summary);
});
