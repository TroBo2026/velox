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
