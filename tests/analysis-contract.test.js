/* VELOX ANALYZE contract regressions — node tests/analysis-contract.test.js */
"use strict";
const assert = require("node:assert/strict");
const Core = require("../ride-core.js");

const base = 1_700_000_000_000;
const latitude = 51;
const metersPerLongitudeDegree = 6_371_000 * Math.PI / 180 * Math.cos(latitude * Math.PI / 180);
const point = (seconds, distanceM) => ({
  lat: latitude,
  lon: 13 + distanceM / metersPerLongitudeDegree,
  t: base + seconds * 1000,
  accuracy: 5,
  alt: 200 + distanceM * 0.05,
  altAccuracy: 5,
  altSource: "gps"
});

// 50 m steady riding, 10 s stationary, 10 m riding, a 40 s GPS gap,
// then 10 m steady riding. All moving intervals are 5 m/s (18 km/h).
const ride = {
  id: "analysis-contract-fixture",
  startedAt: base,
  endedAt: base + 64_000,
  pausedMs: 0,
  status: "completed",
  points: [
    ...Array.from({ length: 11 }, (_, i) => point(i, i * 5)),
    point(20, 50),
    point(21, 55),
    point(22, 60),
    point(62, 65),
    point(63, 70),
    point(64, 75)
  ]
};
const rawBefore = JSON.stringify(ride);
const result = Core.analyze(ride);
const near = (actual, expected, tolerance, label) => {
  assert.ok(Math.abs(actual - expected) <= tolerance,
    label + ": expected " + expected + " ± " + tolerance + ", got " + actual);
};

near(result.distanceM, 70, 0.05, "distance includes only 14 moving intervals");
near(result.movingSeconds, 14, 1e-9, "moving time");
near(result.elapsedSeconds, 64, 1e-9, "elapsed time");
near(result.stoppedGpsSeconds, 10, 1e-9, "GPS-recognized stationary time");
near(result.gapSeconds, 40, 1e-9, "GPS gap time");
near(result.stoppedSeconds, 50, 1e-9, "combined non-moving time");
near(result.averageSpeed, 18, 0.02, "moving average speed");
near(result.overallAverage, 3.9375, 0.02, "overall average speed");

const zoneSeconds = result.speedZones.reduce((sum, zone) => sum + zone.seconds, 0);
near(zoneSeconds, result.movingSeconds, 1e-9, "speed zones partition moving time");
assert.equal(result.scan.hasGapBetween, true, "internal GPS gap is detected");
assert.equal(result.routeStraightness, null, "route straightness is withheld across an internal gap");
assert.equal(JSON.stringify(ride), rawBefore, "analysis leaves source ride data unchanged");

const invalidPointRide = {...ride, points: [
  {lat: 51, lon: 13, t: 1000},
  {lat: 51, lon: 13.0001, t: 2000},
  {lat: 91, lon: 13, t: 3000},
  {lat: 51, lon: 13.001, t: 4000},
  {lat: 51, lon: 13.0011, t: 5000}
]};
const invalidPointResult = Core.analyze(invalidPointRide);
assert.equal(invalidPointResult.scan.intervals.length, 2);
assert.equal(invalidPointResult.scan.rejected.invalid, 1);
assert.equal(invalidPointResult.routeStraightness, null, "invalid coordinates split the route");

const pausedRide = {
  startedAt: 1000, endedAt: 6000, pausedMs: 2000,
  points: [
    {lat: 51, lon: 13, t: 1000},
    {lat: 51, lon: 13.0001, t: 2000},
    {lat: 51, lon: 13.0003, t: 5000},
    {lat: 51, lon: 13.0004, t: 6000}
  ]
};
const currentPause = Core.analyze({...pausedRide, pauseIntervals:[{startedAt:2500, endedAt:4500}]});
const legacyPause = Core.analyze({...pausedRide, pauses:[{start:2500, end:4500}]});
assert.equal(currentPause.rejected.pause, 1);
assert.equal(legacyPause.rejected.pause, 1);
assert.equal(currentPause.movingSeconds, 2);
assert.equal(legacyPause.distanceM, currentPause.distanceM);
assert.equal(legacyPause.routeStraightness, null);
for (const length of [0,-1,NaN,Infinity,0.00001]) {
  assert.deepEqual(Core.splits(currentPause.intervals,length),[]);
}


// Segment durations are exact here so this tests interpolation independently of geodesy.
const legs = (pairs) => pairs.map(([distanceM, durationS], i) =>
  ({distanceM, durationS, fromIndex: i, toIndex: i + 1, run: 0}));
const steady = Array(9).fill([120, 12]);
assert.equal(Core.fastestKilometer(legs(steady)), 100);
for (const variable of [
  [[100, 20], ...Array(8).fill([120, 12])],
  [...Array(8).fill([120, 12]), [100, 20]]
]) {
  near(Core.fastestKilometer(legs(variable)), 104, 1e-8, "partial slower interval");
}
assert.equal(Core.fastestKilometer(legs(Array(10).fill([100, 10]))), 100);
assert.equal(Core.fastestKilometer(legs([[999.99, 100]])), null);
assert.equal(Core.splits(legs([[999.5,100]]), 1000)[0].complete, false);
const trailing = [[100, 20], ...Array(9).fill([100, 10]), [20, 2], [30, 3]];
assert.equal(Core.fastestKilometer(legs(trailing)), 105);
const clockRide = {startedAt:base, endedAt:base+16000,
  points:[0,10,5,15,16].map(t => point(t, t*3))};
assert.equal(Core.analyze(clockRide).movingSeconds, 11, "replayed time cannot count twice");
const interrupted = legs(steady);
interrupted[4].fromIndex += 1;
assert.equal(Core.fastestKilometer(interrupted), null);
const sample = (distanceM, segment = 0) => ({distanceM, segment, elevationM: distanceM / 10});
assert.deepEqual(Core.gradeSeries([sample(0), sample(49.99)]), []);
assert.equal(Core.gradeSeries([sample(0), sample(50)])[0].grade, 10);
assert.deepEqual(Core.gradeSeries([sample(0), sample(100, 1)]), []);
assert.equal(result.unknownSeconds, 0);
assert.equal(currentPause.pauseSeconds, 2);
assert.equal(currentPause.unknownSeconds, 1);
const spikeRide = {points:[0,5,10,22,27,32].map((meters, i)=>point(i, meters))};
const spike = Core.analyze(spikeRide);
near(spike.maxSpeed, 43.2, 0.001, "single accepted interval can set maximum");
near(spike.medianSpeed, 18, 0.001, "median interval speed");
for (const [actual, expected] of [[spike.p90Speed,33.12],[spike.p95Speed,38.16],[spike.p99Speed,42.192]]) {
  near(actual, expected, 0.001, "linearly interpolated percentile");
}
assert.equal(Core.analyze({points:[]}).p99Speed, null);
assert.equal(Core.analyze({points:[point(0,0), {...point(1,5),alt:null}]}).climbPerHour, null);
const flat = Core.analyze({points:Array.from({length:6}, (_,i)=>({...point(i,5*i),alt:200}))});
assert.equal(flat.climbPerHour, 0);
assert.equal(flat.gradeSamples, 0);
const delayed = Core.analyze({...ride, startedAt: base - 10_000});
assert.equal(delayed.unknownSeconds, 10);
const invalidFuture = Core.analyze({points:[point(0,0), {...point(100_000,0), lat:95}, point(1,5), point(2,10)]});
assert.equal(invalidFuture.movingSeconds, 1, "invalid fix does not poison later timestamps");
const resumedLegacy = Core.analyze({startedAt:base, status:"paused", pauseStarted:base+12000,
  pausedMs:3000, pauseIntervals:[{startedAt:base+12000,endedAt:null}]}, {now:base+20000});
assert.equal(resumedLegacy.pauseSeconds, 11);
assert.equal(resumedLegacy.unlocatedPauseSeconds, 3);
const conflict = Core.analyze({...ride, pausedMs: 60_000});
assert.equal(conflict.unknownSeconds, null, "aggregate pause conflicts with observed intervals");
const legacyTotal = Core.analyze({startedAt:base, endedAt:base+5013000, pausedMs:600000,
  points:Array.from({length:3029}, (_, i)=>point(i, i*3))});
assert.equal(legacyTotal.movingSeconds, 3028);
assert.equal(legacyTotal.stoppedSeconds, 1385);
assert.equal(legacyTotal.pauseSeconds, 600);
assert.equal(legacyTotal.unlocatedPauseSeconds, 600);
assert.equal(legacyTotal.totalSeconds, 5013);

console.log("VELOX ANALYZE contract: all checks passed");
