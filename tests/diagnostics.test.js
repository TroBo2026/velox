"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const Core=require("../ride-core"), Source=require("../gps-source"), D=require("../diagnostics-core");
const fixtures=require("./fixtures/fahrtuebersicht.json").rides;
const base=1700000000000;
function ride(times,offsets){
  const observations=times.map((s,i)=>Source.capture({timestamp:s===null?null:base+s*1000,coords:{
    latitude:0,longitude:offsets[i]*180/(Math.PI*6371000),altitude:i===1?null:100+i,accuracy:10,
    speed:i===1?null:5,heading:0,altitudeAccuracy:3}},i,base+(i+1)*1000,null));
  return {id:"synthetic",status:"completed",startedAt:base-1000,endedAt:base+150000,
    points:observations.map(Source.project).filter(Core.validPoint),rawCapture:{format:1,legacyPointCount:0,observations}};
}
test("raw index, duplicates, fixtures, speed and altitude have traceable origins",()=>{
  const r=ride([0,1,1,2,null,50,51],[0,5,5,10,12,14,19]);
  const d=D.open(r);
  assert.equal(d.rows.length,7);
  assert.deepEqual(d.rows.map(e=>e.pointIndex),[0,1,null,2,3,4,5]);
  assert.equal(d.rows[2].reason,"duplicate");
  assert.equal(d.rows[1].heightM,null);
  assert.equal(d.rows[1].filteredHeightM,null);
  assert.equal(d.rows[1].rawKmh,null);
  assert.ok(Math.abs(d.rows[1].filteredKmh-18)<1e-5);
  assert.equal(d.rows[4].time,null);
  assert.equal(d.stats.heights,6);
  assert.equal(d.stats.accuracyMedian,10);
  assert.equal(d.rows.at(-1).cumulativeM,d.analysis.distanceM);
  assert.equal(D.open(fixtures[1]).rows[0].source,"legacy");
  assert.equal(D.open({}).stats.intervalMean,null);
  assert.equal(D.open({points:[null]}).rows[0].status,"rejected");
});
test("lab compares identical inputs and confines parameters to one run",()=>{
  const r=ride([0,1,11,12],[0,5,55,60]),before=JSON.stringify(r);
  r.points[1]={...r.points[1],lon:90}; // historical representation differs from raw
  const old=D.open(r,Core.LEGACY),normal=D.open(r),tight=D.open(r,Core.CURRENT,{maxGapSeconds:5,maxHorizontalAccuracyM:80});
  assert.equal(old.analysis.distanceM,normal.analysis.distanceM);
  assert.ok(tight.analysis.distanceM<normal.analysis.distanceM);
  assert.equal(tight.stats.gaps,1);
  assert.deepEqual(D.open(r).stats,normal.stats);
  assert.throws(()=>D.open(r,Core.CURRENT,{maxGapSeconds:0,maxHorizontalAccuracyM:5}));
  assert.equal(JSON.stringify(r.rawCapture),JSON.stringify(JSON.parse(before).rawCapture));
});
test("wall clock replay distinguishes pauses, gaps, stops and unobserved time",()=>{
  const r=ride([0,1,12,60,61,80,81],[0,5,5,100,105,120,125]);
  r.pauseIntervals=[{startedAt:base+63000,endedAt:base+75000}];
  const d=D.open(r);
  assert.equal(D.atTime(d,base-500).row,null);
  assert.equal(D.atTime(d,base+10000).row.i,1);
  assert.equal(d.rows[2].stopId,1);
  assert.equal(D.atTime(d,base+35000).state,"gap");
  assert.equal(D.atTime(d,base+65000).state,"pause");
  assert.equal(D.atTime(d,base+77000).state,"unknown");
  assert.equal(D.atTime(d,base+100000).state,"unknown");
  assert.equal(D.atTime(d,base+61000).row.i,4);
  assert.equal(d.stats.gapSeconds,48);
});
test("local formats preserve provenance and never bridge disconnected segments",()=>{
  const r=ride([0,1,2,60,61],[0,5,10,20,25]),d=D.open(r);
  const json=JSON.parse(D.exportFile(d,"json"));
  assert.deepEqual(json.ride,r);assert.deepEqual(json.parameters,D.defaults);
  assert.equal(json.rows.length,5);
  const csv=D.exportFile(d,"csv").split("\r\n");
  assert.equal(csv.length,6);assert.ok(csv.every(line=>line.split(",").length===csv[0].split(",").length));
  const gpx=D.exportFile(d,"gpx");assert.equal(gpx.match(/<trkseg>/g).length,2);
  assert.equal(gpx.match(/<trkpt /g).length,5);
  assert.throws(()=>D.exportFile(d,"html"));
});
test("10000-point preparation and deterministic seeks",()=>{
  const times=Array.from({length:10000},(_,i)=>i),r=ride(times,times.map(t=>3*t));
  const start=performance.now(),d=D.open(r),elapsed=performance.now()-start;
  const from=performance.now();
  for(let i=0;i<10000;i++)assert.equal(D.atTime(d,base+i*1000).row.i,i);
  console.log("Diagnostics, 10000 points: prepare",Math.round(elapsed),"ms; 10000 seeks",Math.round(performance.now()-from),"ms");
});

test("replay tests the cursor instant at both manual pause boundaries",()=>{
  const r=ride([0,1,80,81],[0,5,400,405]);
  for(const pause of [{start:base+63000,end:base+75000},{startedAt:base+63000,endedAt:base+75000}]){
    const d=D.open({...r,pauseIntervals:[pause]});
    assert.equal(D.atTime(d,base+62999.5).state,"unknown");
    assert.equal(D.atTime(d,base+63000).state,"pause");
    assert.equal(D.atTime(d,base+74999.5).state,"pause");
    assert.equal(D.atTime(d,base+75000).state,"unknown");
    assert.equal(d.rows[2].reason,"pause");
    assert.equal(D.atTime(d,base+80000).state,"unknown");
  }
});

test("revision 2 fixture reproduces the exported trial and its independent distance and time balances",()=>{
  const sample=require("./fixtures/diagnostics-synthetic.json");
  const d=D.open(sample.ride,sample.version,sample.parameters);
  const exported=JSON.parse(D.exportFile(d,"json"));
  // Different JavaScript engines may round intermediate trigonometric results differently.
  const normalized=obj=>JSON.parse(JSON.stringify(obj,(_,v)=>typeof v==="number"?Number(v.toPrecision(13)):v));
  assert.deepEqual(normalized(exported),normalized(sample));
  const {rows,trackSegments,summary,stops,gaps,metrics,stats}=exported;
  assert.equal(sample.revision,2);
  assert.equal(stats.rejected,3);
  assert.equal(stats.total,stats.anchors+stats.accepted+stats.rejected);
  assert.deepEqual(trackSegments,[[0,1,3],[4,5],[7,8,9,10,11]]);
  const distance=rows.reduce((sum,r)=>sum+(r.acceptedDistanceM??0),0);
  assert.ok(Math.abs(distance-196)<1e-8 && Math.abs(summary.distanceM-distance)<1e-8);
  assert.equal(stops[0].fromRow,3);
  assert.equal(stops[0].toRow,4);
  assert.deepEqual([gaps[0].fromRow,gaps[0].toRow,gaps[0].durationS],[6,7,45]);
  assert.equal(rows[2].rawHeightState,"reported");
  assert.equal(rows[2].reason,"duplicate");
  assert.equal(rows[2].pointIndex,null);
  assert.equal(rows[3].rawHeightState,"missing");
  const t=metrics.time;
  assert.deepEqual([t.totalSeconds,t.movingSeconds,t.stoppedGpsSeconds,t.gapSeconds,t.pauseSeconds,t.unknownSeconds],
    [115,49,12,45,5,4]);
  assert.equal(t.totalSeconds,t.movingSeconds+t.stoppedGpsSeconds+t.gapSeconds+t.pauseSeconds+t.unknownSeconds);
  assert.equal(metrics.speed.zones.at(-1).max,null);
  assert.ok(metrics.elevation.samples.length && metrics.terrain.gradeSeries.length);
  assert.equal(metrics.kilometers[0].complete,false);
});

test("old and mixed-source exports retain the stored version, unavailable sources and unlocated pauses",()=>{
  const old={points:[{lat:0,lon:0,t:base}],startedAt:base,endedAt:base+15000,pausedMs:4000};
  const exported=JSON.parse(D.exportFile(D.open(old),"json"));
  assert.deepEqual(exported.ride,old);
  assert.equal(exported.activeVersion,Core.LEGACY);
  assert.equal(exported.version,Core.CURRENT);
  assert.equal(exported.metrics.time.unlocatedPauseSeconds,4);
  assert.deepEqual(exported.trackSegments,[]);
  assert.equal(exported.metrics.elevation.gain,null);
  assert.equal(exported.metrics.speed.maxSpeed,null);
  assert.equal(exported.rows[0].rawHeightState,"legacy-unknown");
  const mixed=ride([1,2],[5,10]);
  mixed.points.unshift(old.points[0]);
  mixed.rawCapture.legacyPointCount=1;
  mixed.rawCapture.observations[0].nativeSample={altitudeM:44,pressureKPa:100,timestamp:base+1000,accuracyM:1};
  mixed.rawCapture.observations[0].gps.altitude="NaN";
  const trial=JSON.parse(D.exportFile(D.open(mixed,Core.LEGACY),"json"));
  assert.deepEqual(trial.ride,mixed);
  assert.equal(trial.rows[1].heightM,null);
  assert.equal(trial.rows[1].inputHeightM,44);
  assert.equal(trial.rows[1].inputHeightSource,"barometer");
  assert.equal(trial.metrics.quality,null);
});

test("product inspector follows stored legacy points, shares the calculation and preserves the lab reference",()=>{
  const ride={points:[{lat:0,lon:0,t:1000,accuracy:4,speed:2},{lat:0,lon:.00004,t:2000,accuracy:4,speed:2}],
    rawCapture:{format:1,legacyPointCount:0,observations:[]},startedAt:1000,endedAt:2000};
  const calc=Core.analyze(ride,{version:Core.LEGACY});
  const data=D.inspectActivity(ride,calc,[]);
  assert.equal(data.analysis,calc);assert.equal(data.timed.length,2);
  assert.equal(data.rows[1].source,"legacy");assert.equal(data.rows[1].cumulativeM,calc.distanceM);
  assert.equal(D.open(ride,Core.LEGACY).timed.length,0);
});
