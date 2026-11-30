"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const Core=require("../ride-core"),A=require("../analytics-core");
const base=Date.UTC(2024,0,1),longitude=m=>m*180/(6371000*Math.PI);
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} differs from ${b}`);
function ride(steps,opts={}){
  const points=steps.map(([sec,m,alt])=>({t:base+1000*sec,lat:0,lon:longitude(m),accuracy:5,alt,altAccuracy:3}));
  return {id:"synthetic",startedAt:points[0]?.t,endedAt:points.at(-1)?.t,points,...opts};
}
test("supported peak needs elapsed time, three consecutive intervals and sustained speed",()=>{
  function steps(speeds,dt=1){return speeds.map((speedKmh,i)=>({speedKmh,durationS:dt,fromIndex:i,toIndex:i+1,run:0}));}
  assert.equal(A.supportedSpeed(steps([10,10,70,10,10,10])),10);
  assert.equal(A.supportedSpeed(steps([30,30,30])),null);
  assert.equal(A.supportedSpeed(steps([30,30],20)),null);
  assert.equal(A.supportedSpeed(steps([10,20,21,22],2)),20);
  const broken=steps([30,30,30,30,30,30]);broken.slice(3).forEach(s=>s.run++);
  assert.equal(A.supportedSpeed(broken),null);
});
test("full kilometer pace variation, round-trip geometry and incomplete series",()=>{
  const steps=Array.from({length:241},(_,i)=>[i*2,10*(i<=120?i:240-i)]);
  const c=Core.analyze(ride(steps)),d=A.activity(c);
  near(d.paceSeconds,200);near(d.variation,0);
  assert.equal(d.loop,true);assert.equal(d.detour,null);
  assert.equal(d.split.at(-1).complete,false);
  const empty=A.activity(Core.analyze({points:[]}));
  for(const key of ["paceSeconds","variation","loop","detour","meanStopSeconds","supportedKmh","upGrade","downGrade"])assert.equal(empty[key],null);
  assert.deepEqual(empty.hills,[]);
  const short=A.activity(Core.analyze(ride([[0,0],[5,15],[15,15]])));
  assert.equal(short.meanStopSeconds,10);assert.equal(short.stops[0].startMs,base+5000);
});
test("both hill directions, VAM, weighted grade and cumulative gain agree with the active engine",()=>{
  const steps=Array.from({length:241},(_,i)=>[i*2,5*i,100+Math.min(i,240-i)*.4]);
  const r=ride(steps),before=JSON.stringify(r);
  for(const version of [Core.CURRENT,Core.LEGACY]){
    const c=Core.analyze(r,{version}),d=A.activity(c);
    assert.deepEqual(d.hills.map(s=>s.direction),[1,-1]);
    const [up,down]=d.hills;
    assert.ok(up.seconds>0 && up.gainM>8 && down.seconds>0 && down.gainM>8);
    near(up.vam,up.gainM*3600/up.seconds);assert.equal(down.vam,null);
    near(up.distanceM,c.longestClimb.distanceM);
    assert.ok(d.upGrade>0 && d.downGrade<0);
    near(A.profile(c,"gain").at(-1).y,c.elevationGain);
    near(A.profile(c,"distance").at(-1).y,c.distanceM/1000);
    assert.ok(A.profile(c,"grade").every(p=>Number.isFinite(p.lon)));
  }
  assert.equal(JSON.stringify(r),before);
});
test("clock gaps and missing heights separate tracks, climbs and chart lines",()=>{
  const steps=Array.from({length:90},(_,i)=>[i+(i>=40?60:0),5*i,i===65?null:100+i*.5]);
  const c=Core.analyze(ride(steps));
  for(const kind of ["speed","distance","grade","gain","height"]){
    const rows=A.profile(c,kind);
    assert.ok(new Set(rows.map(r=>r.segment)).size>=2,kind);
    assert.ok(rows.every((r,i)=>!i || r.segment!==rows[i-1].segment || r.time-rows[i-1].time<60000),kind);
  }
  assert.ok(A.activity(c).hills.every(h=>h.endMs<=base+39000 || h.startMs>=base+100000));
  assert.equal(A.activity(c).loop,null);
  assert.deepEqual(A.profile(Core.analyze(ride([[0,0],[2,10]])),"gain"),[]);
});
test("local calendar weeks, leap days, inclusive custom end and DST",()=>{
  const original=process.env.TZ;
  try{
    process.env.TZ="Europe/Berlin";
    const day=A.period("2024-03-31","day");assert.equal(day.end-day.start,23*3600000);
    const autumn=A.period("2024-10-27","day");assert.equal(autumn.end-autumn.start,25*3600000);
    assert.equal(A.dateKey(new Date(A.period("2025-01-01","week").start)),"2024-12-30");
    assert.equal(A.dateKey(new Date(A.period("2024-02-29","month").end)),"2024-03-01");
    assert.equal(A.dateKey(new Date(A.period("2024-02-29","year").end)),"2025-01-01");
    assert.deepEqual(A.period("2024-03-31","custom","2024-03-31"),day);
    assert.equal(A.period("2024-03-01","custom","2024-02-29"),null);
    assert.equal(A.period("2025-02-29","day"),null);
  }finally{if(original===undefined)delete process.env.TZ;else process.env.TZ=original;}
});
test("archive means use summed denominators, selected start days and measured coverage",()=>{
  const start=A.period("2024-06-01","day").start,end=A.period("2024-06-02","day").end;
  const one=Core.analyze(ride([[0,0,0],[10,50,0]])),two=Core.analyze(ride([[0,0],[20,20]]));
  const entries=[{ride:{startedAt:start},calc:one},{ride:{startedAt:end-1},calc:two},{ride:{startedAt:end},calc:one},
    {ride:{startedAt:start},calc:Core.analyze({})}];
  const x=A.calendar(entries,{start,end},"day");
  assert.equal(x.summary.count,3);assert.equal(x.summary.positioned,2);assert.equal(x.summary.covered,1);
  near(x.summary.averageKmh,70*3.6/30);near(x.summary.averageDistanceM,35);
  assert.equal(x.summary.gainM,0);assert.equal(x.buckets[1].gainM,null);assert.equal(x.buckets.length,2);
  assert.equal(A.aggregate([]).distanceM,null);
});
test("large synthetic track, independent analytics cost and segmented profile endpoints",()=>{
  const steps=Array.from({length:20000},(_,i)=>[i,3*i,100+10*Math.sin(i/200)]);
  const t=performance.now(),c=Core.analyze(ride(steps)),prepared=performance.now();
  const d=A.activity(c),profile=A.profile(c,"speed"),end=performance.now();
  assert.equal(profile.length,19999);near(profile.at(-1).distanceM,c.distanceM);assert.ok(d.hills.length>0);
  console.log("20000 synthetic points: core",Math.round(prepared-t),"ms; analytics + speed profile",Math.round(end-prepared),"ms");
});
