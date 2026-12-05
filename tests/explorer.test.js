"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const X=require("../explorer-core"),Core=require("../ride-core");
const scale=180/(Math.PI*6371000),base=Date.UTC(2025,0,1),day=86400000;
function line(x,y,dx,dy,count){
  return Array.from({length:count+1},(_,i)=>[x+i*dx,y+i*dy]);
}
function ride(id,d,coords,accuracy=4){
  const start=base+d*day,points=coords.map(([x,y],i)=>({lat:y*scale,lon:x*scale,t:start+2000*i,accuracy}));
  return {id,name:id,status:"completed",analysisVersion:Core.CURRENT,startedAt:start,endedAt:points.at(-1).t,points};
}
const straight=line(0,0,5,0,80);
const near=(x,y,e=.2)=>assert.ok(Math.abs(x-y)<=e,`${x} versus ${y} ±${e}`);
const build=async rides=>(await X.build(rides)).network;
const visible=(n,...ids)=>X.sections(n,new Set(ids.length?ids:n.rides.map((r,i)=>i)));
const length=sections=>sections.reduce((sum,x)=>sum+x.m,0);

test("identical, noisy and reversed observations support the same undirected corridor",async()=>{
  const noisy=straight.map(([x,y],i)=>[x,y+1.3*Math.sin(i*.35)]);
  const n=await build([ride("a",0,straight),ride("b",1,noisy),ride("c",2,straight.toReversed())]);
  near(n.rides[0].growth,400);near(n.rides[1].growth,0,1);near(n.rides[2].known,400,.2);
  const s=visible(n);near(length(s),400,1);near(length(s.filter(x=>x.count===3)),400,2);
  console.log("Noisy repeat: false new length",n.rides[1].growth.toFixed(3),"m; unresolved",n.rides[1].uncertain.toFixed(3),"m");
  for(const r of n.rides)near(r.total,r.fresh+r.known+r.uncertain);
  assert.ok(s.every(x=>x.first<=x.last && x.count>=x.rides.length));
});
test("parallel ways, close ambiguity, crossing and branching have known lengths",async()=>{
  const main=ride("main",0,straight);
  const parallel=await build([main,ride("parallel",1,line(0,10,5,0,80))]);
  near(parallel.rides[1].known,0);near(length(visible(parallel)),800);
  const close=await build([main,ride("unresolved",1,line(0,4,5,0,80))]);
  near(close.rides[1].uncertain,400);near(close.rides[1].known,0);
  const cross=await build([main,ride("cross",1,line(200,-200,0,5,80))]);near(length(visible(cross)),800);
  const branch=await build([main,ride("fork",1,[...straight.slice(20,41),...line(200,0,0,5,20).slice(1)])]);
  near(branch.rides[1].known,100,1.5);near(branch.rides[1].growth,100,1.5);
  console.log("400 m reference: parallel false merges",parallel.rides[1].known.toFixed(2),"m; crossing",cross.rides[1].known.toFixed(2),"m");
});
test("partial overlap clips visits at the actual boundaries and preserves dates",async()=>{
  const n=await build([ride("a",0,straight),ride("b",1,line(2,0,5,0,47).toReversed())]);
  const s=visible(n),filtered=visible(n,1);
  near(length(s.filter(x=>x.count===2)),235);
  near(length(filtered),235);assert.ok(filtered.every(x=>!x.fresh && x.count===1 && x.rides[0]===1));
  assert.ok(s.filter(x=>x.count===2).every(x=>x.first<base+day && x.last>=base+day));
});
test("loop and return in a single ride count separate traversals; interruptions never create a road",async()=>{
  const loop=[...line(0,0,5,0,20),...line(100,0,0,5,20).slice(1),...line(100,100,-5,0,20).slice(1),...line(0,100,0,-5,20).slice(1)];
  const n=await build([ride("loop",0,[...loop,...loop.slice(1)])]);near(length(visible(n)),400,1);near(n.rides[0].known,400,1);
  const thereBack=await build([ride("return",0,[...straight,...straight.toReversed().slice(1)])]);
  near(length(visible(thereBack).filter(x=>x.count===2)),400);
  const gap=ride("gap",0,[...line(0,0,5,0,10),...line(550,0,5,0,10)]);
  gap.points.slice(11).forEach(p=>p.t+=60000);gap.endedAt+=60000;
  const split=await build([gap]);near(split.rides[0].total,100);assert.equal(split.rides[0].tracks.length,2);
});
test("poor accuracy stays unresolved; archived legacy rides and duplicate import copies",async()=>{
  const a=ride("a",0,straight),bad=ride("bad",1,straight,35);
  const n=await build([bad,{...a,id:"import",importedFromId:"a"},a,{...a,status:"paused"},{...a,activityType:"running"}]);
  assert.equal(n.rides.length,2);assert.equal(n.duplicates,1);near(n.rides[1].uncertain,400);
  const old={...a};delete old.analysisVersion;delete old.status;
  const unknown=await build([{...old,points:old.points.map(({accuracy,...p})=>p)}]);assert.ok(unknown.edges.every(e=>e.missing));
});
test("append, older import, deletion and changed source reproduce full rebuilds without mutating rides",async()=>{
  const rides=[ride("a",0,straight),ride("b",2,line(0,0,0,5,50))],saved=JSON.stringify(rides);
  const first=await build(rides.slice(0,1));
  const append=await X.build(rides,first);
  assert.equal(append.processed,1);assert.deepEqual(append.network,await build(rides));
  assert.equal((await X.build(rides,append.network)).processed,0);
  const older=[...rides,ride("earlier",1,line(30,0,0,5,20))];
  const insert=await X.build(older,append.network);assert.equal(insert.processed,3);assert.deepEqual(insert.network,await build(older));
  const del=await X.build(rides.slice(1),insert.network);assert.deepEqual(del.network,await build(rides.slice(1)));
  const changed=[{...rides[0],pauseIntervals:[{start:base,end:base+160000}]}];
  const update=await X.build(changed,first);assert.deepEqual(update.network,await build(changed));
  assert.equal(JSON.stringify(rides),saved);
});
test("spatial scaling on 32,080 synthetic points",async()=>{
  const rides=Array.from({length:80},(_,i)=>ride("trip"+i,i,line(0,Math.floor(i/4)*20,5,0,400)));
  const t=performance.now(),n=await build(rides),built=performance.now(),s=visible(n);
  near(length(s),40000,1);near(length(s.filter(x=>x.count===4)),40000,1);
  console.log("32080 points:",Math.round(built-t),"ms build,",Math.round(performance.now()-built),"ms sections,",n.edges.length,"canonical edges,",JSON.stringify(n).length,"JSON characters");
});

test("oblique junction, uncertain inner parallel, and longitude wrap",async()=>{
  const main=ride("a",0,straight);
  const angled=ride("angled",1,line(200,0,5,2,45));
  const result=await build([main,angled]);near(result.rides[1].known,0);assert.ok(result.rides[1].uncertain>0);
  const dateline={...main,points:main.points.map(p=>({...p,lon:(179.999+p.lon+540)%360-180}))};
  const n=await build([dateline,{...dateline,id:"b",startedAt:base+day,endedAt:dateline.endedAt+day,points:dateline.points.map(p=>({...p,t:p.t+day}))}]);
  near(length(visible(n)),400,.2);near(n.rides[1].known,400,.2);
});

test("accuracy thresholds distinguish repeated offsets, ambiguity and separate parallel corridors",async()=>{
  const a=ride("a",0,straight);
  for(const [offset,expected] of [[2.3,"known"],[4,"uncertain"],[7,"fresh"]]){
    const n=await build([a,ride("b",1,line(0,offset,5,0,80))]);
    near(n.rides[1][expected],400);
  }
  const n=await build([a,ride("b",1,straight)]);
  assert.equal(X.coverage(visible(n)),X.coverage(visible(n,0)));
  assert.ok(X.coverage(visible(n))>=2);
});

test("collinear hairpins preserve the three passages over the shared five metres",async()=>{
  const n=await build([ride("fold",0,[0,10,5,15,20].map(x=>[x,0]))]);
  const s=visible(n);
  console.log("Fold: unique, repeated, three-pass metres",length(s),n.rides[0].known,length(s.filter(p=>p.count===3)));
  near(length(s),20);near(n.rides[0].known,10);
  near(length(s.filter(p=>p.count===3)),5);
});

test("reported uncertainty can explain an 8 m displacement without confirming a parallel way",async()=>{
  const a=ride("a",0,straight,11.9);
  for(const [offset,expected] of [[8,"uncertain"],[25,"fresh"]]){
    const n=await build([a,ride("b",1,line(0,offset,5,0,80).toReversed(),11.9)]);
    console.log("Offset",offset,"new/known/unresolved",n.rides[1].growth,n.rides[1].known,n.rides[1].uncertain);
    near(n.rides[1][expected],400);
  }
});

test("legacy export and raw capture of the same fixes count once even with missing metadata",async()=>{
  const Source=require("../gps-source");
  const a=ride("a",0,straight);
  const observations=a.points.map((p,i)=>Source.capture({timestamp:p.t,coords:{latitude:p.lat,longitude:p.lon,
    accuracy:p.accuracy,speed:2.5}},i,p.t));
  observations.splice(9,0,structuredClone(observations[8]));
  observations.forEach((o,i)=>o.sequence=i);
  const recent={...a,rawCapture:{format:1,legacyPointCount:0,observations}};
  const old={...a,id:"copy",importedFromId:"a",points:a.points.map(({accuracy,...p})=>p)};
  delete old.analysisVersion;
  const n=await build([old,recent]);
  console.log("Cross-format rides, maximum traversals",n.rides.length,Math.max(...visible(n).map(s=>s.count)));
  assert.equal(n.rides.length,1);near(length(visible(n).filter(s=>s.count===1)),400);
  const changed=structuredClone(recent);changed.rawCapture.observations.forEach(o=>o.gps.accuracy=31);
  const update=await X.build([old,changed],n);assert.equal(update.processed,1);
  near(update.network.rides[0].uncertain,400);
  assert.deepEqual(update.network,await build([old,changed]));
  const promoted=await X.build([old],update.network);
  assert.deepEqual(promoted.network,await build([old]));
  assert.equal(promoted.network.rides[0].id,"copy");near(promoted.network.rides[0].growth,400);
  const resumed=structuredClone(recent);
  resumed.rawCapture.legacyPointCount=4;
  resumed.rawCapture.observations=resumed.rawCapture.observations.slice(4);
  resumed.rawCapture.observations.forEach((o,i)=>o.sequence=i);
  const mixed=await build([resumed,old]);
  assert.equal(mixed.duplicates,1);near(length(visible(mixed).filter(s=>s.count===1)),400);
});

test("partial discovery and later traversal use measured changes of speed",async()=>{
  const a=ride("vary",0,line(0,0,4,0,6));
  const times=[0,1,2,5,8,11,14];a.points.forEach((p,i)=>p.t=base+times[i]*1000);a.endedAt=a.points.at(-1).t;
  const b=ride("partial",1,line(8,0,4,0,4));
  const n=await build([a,b]);
  const partial=visible(n,1).sort((a,b)=>a.a[1]-b.a[1])[0];
  console.log("Discovery of 8 m boundary, seconds",(partial.discovery-base)/1000);
  near(partial.discovery-base,2000,1);
  // A separate reference edge traversed with a speed change must retain its internal visit times.
  const ref=ride("ref",-1,[[0,0],[10,0]]);
  const varying=ride("vary",0,[[0,0],[4,0],[10,0]]);
  varying.points[1].t=base+1000;varying.points[2].t=varying.endedAt=base+9000;
  const cut=ride("cut",1,[[4,0],[10,0]]);
  const all=visible(await build([ref,varying,cut]),1,2);
  near(all.find(s=>s.count===2).first-base,1000,1);
  const reverse=ride("back",0,[[10,0],[4,0],[0,0]]);
  reverse.points[1].t=base+2000;reverse.points[2].t=reverse.endedAt=base+9000;
  const overlap=visible(await build([ref,reverse,ride("cut",1,[[0,0],[4,0]])]),1,2);
  near(overlap.find(s=>s.count===2).first-base,2000,1);
});

test("lateral tolerance cuts a gradual departure at the actual crossing",async()=>{
  const a=ride("reference",0,straight);
  const b=ride("departure",1,[[43,2.1],[51,3.3]]);
  const n=await build([a,b]);
  const expected=Math.hypot(8,1.2)*(2.6-2.1)/(3.3-2.1);
  console.log("Inside secure lateral tolerance (expected/actual)",expected,n.rides[1].known);
  near(n.rides[1].known,expected,.01);
  near(n.rides[1].uncertain,n.rides[1].total-expected,.01);
});

test("one-second synthetic ride with stationary drift, accuracy tails and a reception gap",async()=>{
  const Analytics=require("../analytics-core"),Diagnostics=require("../diagnostics-core");
  const count=3973,xy=[],reference=[];
  let x=0;
  for(let i=0;i<count;i++){
    const stopped=i>=1600 && i<1800;
    if(i && !stopped)x+=2.5;
    reference.push([x,0]);
    xy.push([x,8*Math.sin(x/170)+(stopped?1.2*Math.sin(i):0)]);
  }
  const clean=ride("baseline",0,reference,11.9),trace=ride("test",1,xy);
  trace.points.forEach((p,i)=>{
    const rank=i*331%count;
    p.accuracy=rank===count-1?111.52:rank/count>=.948?26.22:rank/count>.65?17:11.9;
    p.t=trace.startedAt+1000*i+(i>=3000?64000:0);
    p.speed=i>=1600 && i<1800?0:i===1200?24.44/3.6:2.5;
  });
  trace.endedAt=trace.points.at(-1).t;
  const {network:n}=await X.build([clean,trace]);
  const previous=Core.analyze(trace,{version:"web-2.1"}),current=Core.analyze(trace);
  for(const key of ["distanceM","movingSeconds","elevationGain","elevationLoss","maxSpeed"])
    near(current[key],previous[key],1e-8);
  console.log("3973-fix version comparison:",current.distanceM,current.movingSeconds,current.maxSpeed);
  const r=n.rides[1],diag=Diagnostics.open(trace),summary=Analytics.aggregate([{calc:Core.analyze(trace)}]);
  console.log("3973 synthetic fixes; true unique, measured unique, repeat gained, confirmed repeated, unresolved, accepted metres",
    x,length(visible(n)),r.growth,r.known,r.uncertain,r.total);
  near(r.total,summary.distanceM,1e-5);near(r.total,diag.analysis.distanceM,1e-5);
  near(r.total,r.fresh+r.known+r.uncertain,.001);near(r.growth,0,.01);
  assert.ok(r.known>0 && r.uncertain>0);
  assert.equal(diag.stats.accuracyMedian,11.9);near(Core.quantile(trace.points.map(p=>p.accuracy),.95),26.22,.001);
  near(Math.max(...diag.rows.map(s=>s.rawKmh)),24.44,.001);
  assert.equal(diag.stats.intervalMin,1);assert.equal(Math.max(...trace.points.map(p=>p.accuracy)),111.52);
  assert.equal(diag.rows[3000].reason,"gap");
  assert.ok(diag.rows.slice(1601,1800).every(p=>p.acceptedDistanceM===null));
  near(length(visible(n)),x,.05);

});

test("dashboard selection matches Explorer identity including unrelated rides with the same start",async()=>{
  const baseRide=ride("original",0,line(0,0,6,0,10));
  const copy={...baseRide,id:"copy",importedFromId:"original"};
  const distinct=ride("other",0,line(0,100,6,0,10));
  const singleton=ride("single",1,line(0,0,6,0,10));
  const records=[singleton,copy,distinct,baseRide,{...singleton,id:"pending",status:"paused"},
    {...distinct,id:"legacy-run",activityType:"running"}];
  const canonical=(await X.representatives(records)).items.map(item=>item.ride.id).sort();
  const selected=await X.summaryRides(records);
  assert.deepEqual(selected.map(r=>r.id).sort(),canonical);
  assert.deepEqual(selected.map(r=>r.id),["single","other","original"]);
});
