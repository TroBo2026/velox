"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../ride-core.js");
const Source = require("../gps-source.js");
const Wrapped = require("../wrapped-core.js");
const base = Date.UTC(2025,6,10);
const degrees = 180 / (Math.PI * 6371000);
function gps(i, x, y, fields={}) {
  return Source.capture({timestamp:base+i*1000,coords:{latitude:y*degrees,longitude:x*degrees,
    accuracy:12, altitude:100, altitudeAccuracy:5, speed:0, heading:null,...fields}},i,base+i*1000+10,null);
}
function ride(observations) {
  observations=observations.map((o,sequence)=>({...o,sequence}));
  return {id:"synthetic",startedAt:base, endedAt:observations.at(-1).receivedAt, status:"completed",
    analysisVersion:Core.CURRENT, points:observations.map(Source.project).filter(Core.validPoint),
    rawCapture:{format:1,legacyPointCount:0,observations}};
}
test("JSON-v1 retains GPS, negative reports, absent heading and independent native observation",()=>{
  const native={altitudeM:110,accuracyM:1,pressureKPa:98,timestamp:base};
  const observation=Source.capture({timestamp:base,coords:{latitude:0,longitude:0,altitude:100,
    altitudeAccuracy:3,speed:-1,heading:NaN}},0,base+10,native);
  native.altitudeM=999;
  const original=JSON.stringify(observation);
  const projected=Source.project(JSON.parse(original));
  assert.equal(observation.nativeSample.altitudeM,110);
  assert.equal(projected.alt,109);
  assert.equal(observation.gps.altitude,100);
  assert.equal(observation.gps.heading,"NaN");
  assert.equal(observation.gps.accuracy,null);
  assert.equal(observation.gps.speed,-1);
  assert.equal(JSON.stringify(observation),original);
});
test("v2 rejects stationary returns without removing straight movement, corners or slow climbing",()=>{
  const observations=[gps(0,-5,0,{speed:5}), gps(1,0,0), gps(2,8,0), gps(3,0,0),gps(4,8,0),gps(5,0,0)];
  const record=ride(observations);
  const legacy=Core.analyze(record,{version:Core.LEGACY}), current=Core.analyze(record);
  assert.ok(Math.abs(legacy.distanceM-current.distanceM-32)<1e-6);
  assert.equal(current.quality.reasons["stationary-drift"],4);
  const route=ride([gps(0,0,0,{speed:6}),gps(1,8,0),gps(2,16,0),gps(3,24,0),gps(4,24,8,{speed:8}),
    gps(5,24,0,{speed:8}),gps(6,25,0,{speed:1}),gps(7,26,0,{speed:1})]);
  assert.ok(Math.abs(Core.analyze(route).distanceM-42)<1e-5);
  const year=Wrapped.analyzeYear([record],2025);
  assert.equal(year.card.totalM,current.distanceM);
});
test("decisions cover duplicates, bad clocks, invalid positions, accuracy, jumps, gaps and missing altitude",()=>{
  const observations=[gps(0,0,0),gps(1,5,0,{speed:5}),gps(1,5,0,{speed:5}),gps(3,6,0),gps(4,7,0),
    gps(5,8,0,{accuracy:90}),gps(6,9,0),gps(7,1000,0),gps(8,1005,0),gps(50,1010,0,{altitude:null})];
  observations.forEach((o,i)=>o.sequence=i);
  observations[3].timestamp=null;
  observations[4].gps.latitude=91;
  const record=ride(observations), before=JSON.stringify(record), result=Core.analyze(record);
  assert.equal(result.quality.total,10);
  for(const reason of ["duplicate","timestamp","coordinates","accuracy","jump","gap"])assert.ok(result.quality.reasons[reason],reason);
  assert.equal(result.decisions[2].index,2);
  assert.equal(result.gapSeconds,42);
  assert.equal(result.points.at(-1).alt,null);
  assert.equal(result.decisions.at(-1).rawHeight,"missing");
  assert.equal(result.decisions.at(-1).heightStatus,"unavailable");
  assert.deepEqual(result,Core.analyze(JSON.parse(before)));
  assert.equal(JSON.stringify(record),before);
});
test("mixed recovered ride, legacy replay and metadata validation",()=>{
  const r=ride([gps(2,10,0,{speed:5}),gps(3,15,0,{speed:5})]);
  r.points.unshift(Source.project(gps(0,0,0)),Source.project(gps(1,5,0)));
  r.rawCapture.legacyPointCount=2;
  assert.deepEqual(Core.analyze(r).decisions.map(d=>d.source),["legacy","legacy","gps","gps"]);
  const old={points:r.points,startedAt:r.startedAt,endedAt:r.endedAt};
  assert.equal(Core.analyze(old).algorithmVersion,Core.LEGACY);
  assert.equal(Core.analyze(old,{version:Core.CURRENT}).decisions.length,4);
  assert.ok(Core.validMetadata(r));
  assert.equal(Core.validMetadata({...r,analysisVersion:"future"}),false);
  assert.equal(Core.validMetadata({...r,rawCapture:{format:7}}),false);
  assert.throws(()=>Core.analyze(r,{version:"future"}));
});
test("vertical spike is traceable to its raw sequence, sensor values survive smoothing",()=>{
  const observations=Array.from({length:20},(_,i)=>gps(i,i*5,0,{altitude:i===10?170:100,speed:5}));
  const record=ride(observations), result=Core.analyze(record);
  assert.equal(result.decisions[10].heightStatus,"altitude-spike");
  assert.equal(result.elevationProfile.spikesRejected,1);
  assert.equal(record.rawCapture.observations[10].gps.altitude,170);
  assert.equal(result.elevationGain,0);
  const rows=Core.speedProfile(result);
  assert.ok(rows.every(row=>Math.abs(row.y-18)<0.001));
});
test("10000-fix deterministic replay benchmark",()=>{
  const r=ride(Array.from({length:10000},(_,i)=>gps(i,i*3,0,{speed:3,altitude:i%91===0?null:100+5*Math.sin(i/30)})));
  let times=[];
  for(let i=0;i<5;i++){
    const start=performance.now(), result=Core.analyze(r);
    times.push(performance.now()-start);
    assert.equal(result.quality.total,10000);
    assert.ok(Math.abs(result.distanceM-29997)<0.001);
  }
  console.log("10000 GPS fixes, five analyses (ms):",times.map(Math.round).join(", "),"; JSON bytes:",Buffer.byteLength(JSON.stringify(r)));
});

test("pre-ride synthetic weak fixes: unconfirmed speed, stationary return and genuine motion",()=>{
  const step=43.86/3.6;
  const trace=(xs,speeds,accuracy=35)=>ride(xs.map((x,i)=>gps(i,x,0,{accuracy:i===0?accuracy-1:accuracy,speed:speeds[i]})));
  const single=trace([0,step],[0,0]), before=JSON.stringify(single);
  const old=Core.analyze(single,{version:"web-2.0"}), fresh=Core.analyze(single);
  assert.ok(Math.abs(old.maxSpeed-43.86)<1e-8);
  assert.equal(fresh.intervals.length,0);
  assert.equal(fresh.decisions[1].reason,"speed-unconfirmed");
  assert.equal(fresh.stoppedGpsSeconds,0);
  assert.equal(JSON.stringify(single),before);
  const drift=Core.analyze(trace([0,step,0],[0,0,0]));
  assert.equal(drift.stoppedGpsSeconds,2);
  assert.equal(drift.distanceM,0);
  const direction=Core.analyze(trace([0,step,2*step,3*step],[0,0,0,0]));
  assert.ok(Math.abs(direction.distanceM-3*step)<1e-7);
  for(const speed of [step,32]){
    const fast=Core.analyze(trace([0,speed,2*speed],[speed,speed,speed],5));
    assert.ok(Math.abs(fast.maxSpeed-speed*3.6)<1e-7);
  }
  const lowReports=trace([0,5,5,5+step],[5,5,1,1]);
  assert.equal(Core.analyze(lowReports).decisions[3].reason,"speed-unconfirmed");
  // Three seconds at the same apparent speed exceed either individual radius.
  const slowerSampling=ride([gps(0,0,0,{accuracy:34}),gps(3,3*step,0,{accuracy:35})]);
  assert.equal(Core.analyze(slowerSampling).decisions[1].reason,"speed-unconfirmed");
  const poorStart=Core.analyze(trace([0,step],[null,null]));
  assert.equal(poorStart.decisions[1].reason,"speed-unconfirmed");
  const acquired=Core.analyze(trace([0,step,2*step],[null,null,null]));
  assert.ok(Math.abs(acquired.distanceM-2*step)<1e-7);
  const interrupted=trace([0,step,2*step],[0,0,0]);
  interrupted.pauseIntervals=[{startedAt:base+1000,endedAt:base+2000}];
  assert.equal(Core.analyze(interrupted).intervals.length,0);
});
