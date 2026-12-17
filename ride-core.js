/* VELOX Ride Core 1.0 — eine gemeinsame, testbare Rechenlogik für Distanz, Zeiten, Tempo,
   Höhenprofil, Steigungen, Anstiege, Stopps und Splits. Browser: window.VELOXCore, Node: module.exports. */
(function (root, factory) {
  const elevation = (typeof module === "object" && module.exports) ? require("./elevation-core.js") : root.VELOXElevation;
  const source = typeof module === "object" && module.exports ? require("./gps-source.js") : root.VELOXSource;
  const api = factory(elevation, source);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.VELOXCore = api;
})(typeof self !== "undefined" ? self : this, function createCore(elevation, source, lab) {
  "use strict";
  const finite = Number.isFinite;
  const FILTERS = Object.freeze({
    minDistanceM: 0.8, maxDistanceM: 150, maxGapSeconds: lab?.maxGapSeconds ?? 30, minMovingSpeedKmh: 1.5,
    maxSpeedKmh: 100, maxHorizontalAccuracyM: lab?.maxHorizontalAccuracyM ?? 80, stationaryDopplerMps: 0.3, dopplerNoiseMaxKmh: 20
  });
  const GRADE = Object.freeze({ baseM: 50, flatPct: 1.5, maxAbsPct: 35, climbMergeM: 100, climbMinDistanceM: 150, climbMinGainM: 8 });

  function haversine(a, b) {
    const R = 6371000, rad = (d) => d * Math.PI / 180;
    const lat1 = rad(a.lat), lat2 = rad(b.lat), dLat = lat2 - lat1, dLon = rad(b.lon - a.lon);
    const v = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(v), Math.sqrt(Math.max(0, 1 - v)));
  }
  const validPoint = (p) => !!p && finite(p.lat) && p.lat >= -90 && p.lat <= 90 &&
    finite(p.lon) && p.lon >= -180 && p.lon <= 180 && finite(p.t);

  /* Jedes Intervall zwischen zwei GPS-Punkten ist genau eins von:
     gap     – nicht verwertbar (Lücke, Sprung, schlechte Genauigkeit …): zählt weder Strecke noch Fahrzeit
     stopped – Stillstand / GPS-Rauschen: zählt Zeit als Standzeit, aber keine Strecke
     moving  – gültige Fahrt */
  function classify(prev, cur, useDoppler, version) {
    if (!validPoint(prev) || !validPoint(cur)) return { kind: "gap", reason: "invalid", durationS: 0 };
    const durationS = (cur.t - prev.t) / 1000;
    if (!finite(durationS) || durationS <= 0) return { kind: "gap", reason: "clock", durationS: 0 };
    if (durationS > FILTERS.maxGapSeconds) return { kind: "gap", reason: "gap", durationS };
    if ((adaptiveSpeed(version) || version === V2) && [prev,cur].some(p=>p.accuracy != null && !finite(p.accuracy))) {
      return {kind:"gap", reason:"accuracy", durationS};
    }
    const acc = [prev.accuracy, cur.accuracy].filter(finite);
    if (acc.some((v) => v < 0 || v > FILTERS.maxHorizontalAccuracyM)) return { kind: "gap", reason: "accuracy", durationS };
    const distanceM = haversine(prev, cur);
    if (!finite(distanceM) || distanceM > FILTERS.maxDistanceM) return { kind: "gap", reason: "jump", durationS };
    const speedKmh = distanceM / durationS * 3.6;
    if (!finite(speedKmh) || (!adaptiveSpeed(version) && speedKmh > FILTERS.maxSpeedKmh)) return { kind: "gap", reason: "speed", durationS };
    // Doppler-Stillstand nur bei plausibel kleinem Positionstempo (GPS-Rauschen) und wenn Doppler-Werte verlässlich sind.
    const dopplerStill = useDoppler !== false && finite(cur.speed) && cur.speed >= 0 &&
      cur.speed < FILTERS.stationaryDopplerMps && speedKmh < FILTERS.dopplerNoiseMaxKmh;
    const moving = distanceM >= FILTERS.minDistanceM && speedKmh >= FILTERS.minMovingSpeedKmh && !dopplerStill;
    if ((adaptiveSpeed(version) || version === V2) && !moving) {
      const reason = dopplerStill ? "sensor-still" : distanceM < FILTERS.minDistanceM ? "short-step" : "slow-step";
      return {kind:"stopped", reason, distanceM, durationS, speedKmh};
    }
    return { kind: moving ? "moving" : "stopped", distanceM, durationS, speedKmh };
  }

  const ridePauses = (ride) => ride?.pauseIntervals ?? ride?.pauses;
  function overlapsPause(start, end, pauses) {
    return Array.isArray(pauses) && pauses.some((pause) => {
      const pauseStart = pause && (finite(pause.start) ? pause.start : pause.startedAt);
      const pauseEnd = pause && (finite(pause.end) ? pause.end : pause.endedAt);
      if (!finite(pauseStart)) return false;
      const until = finite(pauseEnd) ? pauseEnd : Infinity;
      // An omitted end queries the replay cursor as an instant on [start, end).
      if (end === undefined) return pauseStart <= start && start < until;
      return Math.max(start, pauseStart) < Math.min(end, until);
    });
  }

  const LEGACY = "web-0.13.1", V2 = "web-2.0", V21 = "web-2.1", V22 = "web-2.2", CURRENT = "web-2.3";
  const DRIFT_CAP_M = 20;
  const adaptiveMotion = version => version === V22 || version === CURRENT;
  const adaptiveSpeed = version => version === V21 || adaptiveMotion(version);
  function versionOf(ride) {
    return ride?.analysisVersion ?? LEGACY;
  }
  function prepare(ride, version) {
    if (!adaptiveSpeed(version) && version !== V2 && version !== LEGACY) throw new Error("Unbekannte Berechnungsversion.");
    const stored = Array.isArray(ride?.points) ? ride.points : [];
    const raw = ride?.rawCapture;
    if (version === LEGACY) return {points:stored};
    const prefix = raw ? raw.legacyPointCount : stored.length;
    const inputs = raw ? stored.slice(0,prefix).concat(raw.observations.map(source.project)) : stored;
    const points = [], indices = [], decisions = [];
    let previous;
    for (const [i, point] of inputs.entries()) {
      const duplicate = validPoint(point) && validPoint(previous) && point.t === previous.t &&
        point.lat === previous.lat && point.lon === previous.lon;
      const gps = i < prefix ? null : raw.observations[i-prefix].gps;
      const rawHeight = gps === null ? "legacy-unknown" : gps.altitude === null ? "missing" :
        finite(gps.altitude) && gps.altitude >= -1000 && gps.altitude <= 10000 ? "reported" : "invalid";
      decisions.push({source:i < prefix ? "legacy" : "gps", index:i < prefix ? i : i-prefix, rawHeight,
        status:duplicate ? "rejected" : "anchor", reason:duplicate ? "duplicate" : "segment-start"});
      if (!duplicate) {
        indices.push(i);
        points.push(point);
      }
      previous = point;
    }
    return {points, indices, decisions};
  }
  function scanRide(ride, version = versionOf(ride), pauses = ridePauses(ride)) {
    const input = prepare(ride, version);
    const result = scan(input.points, pauses, version);
    if (input.decisions) {
      input.indices.forEach((index,i) => {
        const decision = input.decisions[index], interval = result.cls[i], point = input.points[i];
        if (!validPoint(point)) {
          decision.status = "rejected";
          decision.reason = finite(point?.t) ? "coordinates" : "timestamp";
        } else if (interval) {
          decision.status = interval.kind === "gap" ? "rejected" : interval.kind;
          decision.reason = interval.reason || interval.kind;
        }
        decision.accuracyM = finite(point?.accuracy) && point.accuracy >= 0 ? point.accuracy : null;
        decision.pointIndex = i;
      });
    }
    return {points:input.points, scan:result, decisions:input.decisions};
  }
  // Require local return evidence before extending the sensor's stationary veto.
  // Poor accuracy alone must never erase a short ride or a sustained straight line.
  function localReturn(a,b,c,pauses,unmeasured=false) {
    const eligible=p=>validPoint(p) && finite(p.accuracy) && p.accuracy>0 &&
      (unmeasured ? p.speed==null && p.accuracy>DRIFT_CAP_M :
        finite(p.speed) && p.speed>=0 && p.speed<FILTERS.stationaryDopplerMps);
    if(!eligible(a)||!eligible(b)||!eligible(c)||overlapsPause(a.t,c.t,pauses))return false;
    const first=classify(a,b,false),second=classify(b,c,false);
    if(first.kind!=="moving" || second.kind!=="moving")return false;
    const radius=Math.min(DRIFT_CAP_M,a.accuracy,b.accuracy,c.accuracy);
    return Math.max(first.distanceM,second.distanceM)<=radius &&
      haversine(a,c)<=Math.min(first.distanceM,second.distanceM)/3;
  }
  // Two same-direction changes above the vertical error with little resolved horizontal travel.
  function verticalConflict(a,b,c,pauses){
    const usable=p=>validPoint(p) && finite(p.accuracy) && p.accuracy>DRIFT_CAP_M &&
      finite(p.alt) && p.alt>=-1000 && p.alt<=10000 && finite(p.altAccuracy) && p.altAccuracy>0 && p.altAccuracy<=35 &&
      (p.speed==null || (finite(p.speed) && p.speed>=0 && p.speed<FILTERS.stationaryDopplerMps));
    if(!usable(a)||!usable(b)||!usable(c)||overlapsPause(a.t,c.t,pauses))return false;
    const rise=b.alt-a.alt, next=c.alt-b.alt;
    if(rise*next<=0)return false;
    function verticalStep(from,to,dz){
      const step=classify(from,to,false,CURRENT);
      return step.kind!=="gap" && Math.abs(dz)>from.altAccuracy+to.altAccuracy &&
        Math.abs(dz)>2*step.distanceM && step.distanceM<Math.min(from.accuracy,to.accuracy);
    }
    return verticalStep(a,b,rise) && verticalStep(b,c,next);
  }
  // Adjacent steps must continue in roughly the same direction at a comparable pace.
  // Distances on the sphere also work at a longitude wrap or near a pole.
  function supportsStep(a,b,c,pauses){
    if(!validPoint(a)||!validPoint(b)||!validPoint(c)||overlapsPause(a.t,c.t,pauses))return false;
    const first=classify(a,b,false,CURRENT),second=classify(b,c,false,CURRENT);
    if(first.kind!=="moving"||second.kind!=="moving")return false;
    const lower=Math.min(first.speedKmh,second.speedKmh),upper=Math.max(first.speedKmh,second.speedKmh);
    return lower>=0.65*upper && haversine(a,c)>=0.85*(first.distanceM+second.distanceM);
  }
  function matchesSensor(point,kmh){
    return finite(point?.speed) && point.speed>=0 &&
      Math.abs(point.speed*3.6-kmh)<=Math.max(2,0.25*kmh);
  }
  // A contradictory round trip with reported low speeds on all three fixes.
  function unsupportedExcursion(a, b, c, pauses) {
    if (![a,b,c].every(p => validPoint(p) && finite(p.accuracy) && p.accuracy > 0 &&
          finite(p.speed) && p.speed >= 0) || overlapsPause(a.t,c.t,pauses)) return false;
    const out = classify(a,b,false,CURRENT), back = classify(b,c,false,CURRENT);
    if (out.kind !== "moving" || back.kind !== "moving") return false;
    const shorter = Math.min(out.distanceM,back.distanceM);
    const net = haversine(a,c);
    const reported = Math.max(a.speed,b.speed,c.speed);
    return net <= Math.min(shorter/5,a.accuracy,c.accuracy) &&
      Math.min(out.speedKmh,back.speedKmh) > 2*reported*3.6+2 &&
      // Require a substantial excursion relative to the uncertainty at both ends.
      shorter > 2*Math.max(a.accuracy,c.accuracy);
  }
  function assessedInterval(points,i,pauses,useDoppler,version){
    const a=points[i-1],b=points[i],prior=points[i-2],next=points[i+1];
    const c=classify(a,b,useDoppler,version);
    if(adaptiveMotion(version) && c.reason==="sensor-still" && b.speed===0 && a.speed>0 && a.accuracy>0 && b.accuracy>0 &&
        Math.max(a.accuracy,b.accuracy)<=DRIFT_CAP_M && matchesSensor(a,c.speedKmh) &&
        next?.speed>0 && matchesSensor(next,c.speedKmh) && supportsStep(a,b,next,pauses)){
      return classify(a,b,false,version);
    }
    if(adaptiveMotion(version) && c.kind!=="gap" && (verticalConflict(prior,a,b,pauses) || verticalConflict(a,b,next,pauses))){
      return {...c,kind:"gap",reason:"vertical-conflict"};
    }
    if(c.kind!=="moving" || (!adaptiveSpeed(version) && version!==V2))return c;
    const imprecise=finite(a.accuracy) && finite(b.accuracy) &&
      Math.max(a.accuracy,b.accuracy)>20 && c.distanceM<=a.accuracy+b.accuracy;
    if((useDoppler || (adaptiveSpeed(version) && imprecise)) &&
        (localReturn(prior,a,b,pauses) || localReturn(a,b,next,pauses))){
      return {...c,kind:"stopped",reason:"stationary-drift"};
    }
    if(adaptiveMotion(version) && imprecise && (localReturn(prior,a,b,pauses,true) || localReturn(a,b,next,pauses,true))){
      return {...c,kind:"gap",reason:"uncertain-return"};
    }
    if (version === CURRENT && finite(a.speed) && finite(b.speed) &&
        2*Math.max(a.speed,b.speed)*3.6+2 < c.speedKmh &&
        (unsupportedExcursion(prior,a,b,pauses) || unsupportedExcursion(a,b,next,pauses))) {
      return {...c,kind:"gap",reason:"speed-unconfirmed"};
    }
    if(version===V2)return c;
    // A pair of independently timed low reports can contradict a positional peak.
    const muchSlower=p=>finite(p.speed) && p.speed>=0 && 2*p.speed*3.6+2<c.speedKmh;
    if(!imprecise && c.speedKmh<=FILTERS.maxSpeedKmh)return c;
    const acquisition=!validPoint(prior) || classify(prior,a,false,CURRENT).kind==="gap" || overlapsPause(prior.t,a.t,pauses);
    const weak=imprecise && ((muchSlower(a) && muchSlower(b)) || acquisition);
    if((weak || c.speedKmh>FILTERS.maxSpeedKmh) && !(matchesSensor(a,c.speedKmh) && matchesSensor(b,c.speedKmh)) &&
        !supportsStep(prior,a,b,pauses) && !supportsStep(a,b,next,pauses)){
      return {...c,kind:"gap",reason:"speed-unconfirmed"};
    }
    return c;
  }
  function scan(points, pauses, version = LEGACY) {
    const cls = new Array(points.length).fill(null), intervals = [], speedValues = [];
    const rejected = { invalid: 0, clock: 0, gap: 0, jump: 0, speed: 0, accuracy: 0, pause: 0 };
    let run = 0, distanceM = 0, movingSeconds = 0, gapSeconds = 0, stoppedGpsSeconds = 0, acceptedIntervals = 0;
    // Liefert das Gerät nie eine Doppler-Geschwindigkeit ≥ 1 m/s, sind die Werte (z. B. dauerhaft 0) nicht vertrauenswürdig.
    const dopplerUsable = points.some((p) => p && finite(p.speed) && p.speed >= 1);
    let latestTime = -Infinity;
    for (let i = 0; i < points.length; i++) {
      if (!validPoint(points[i])) { rejected.invalid++; run++; continue; }
      const previousLatest = latestTime;
      latestTime = Math.max(latestTime, points[i].t);
      if (i === 0 || !validPoint(points[i - 1])) continue;
      if (points[i].t <= previousLatest || points[i - 1].t < previousLatest) {
        cls[i] = { kind: "gap", reason: "clock", durationS: 0 };
        rejected.clock++;
        run++;
        continue;
      }
      if (overlapsPause(points[i - 1].t, points[i].t, pauses)) {
        const pauseGap = { kind: "gap", reason: "pause", durationS: 0 };
        cls[i] = pauseGap;
        rejected.pause++;
        run++;
        continue;
      }
      const c = assessedInterval(points,i,pauses,dopplerUsable,version);
      cls[i] = c;
      if (c.kind === "gap") {
        rejected[c.reason] = (rejected[c.reason] || 0) + 1;
        if (c.reason === "gap") gapSeconds += c.durationS;
        run++;
        continue;
      }
      acceptedIntervals++;
      if (c.kind === "stopped") { stoppedGpsSeconds += c.durationS; continue; }
      intervals.push({ distanceM: c.distanceM, durationS: c.durationS, speedKmh: c.speedKmh,
        from: points[i - 1], to: points[i], fromIndex: i - 1, toIndex: i, run });
      distanceM += c.distanceM; movingSeconds += c.durationS; speedValues.push(c.speedKmh);
    }
    const hasGapBetween = intervals.length > 1 && intervals[0].run !== intervals[intervals.length - 1].run;
    return { cls, intervals, speedValues, rejected, distanceM, movingSeconds, gapSeconds,
      stoppedGpsSeconds, acceptedIntervals, intervalCount: Math.max(0, points.length - 1), hasGapBetween };
  }

  /* Rohhöhen für die Höhen-Engine. Stillstands-Samples werden ausgelassen (stehende GPS-Höhe
     ist nur Rauschen), echte Lücken beginnen ein neues Segment. */
  function buildElevation(points, cls, heightStatus, onSmoothed, version) {
    const raw = [];
    let distance = 0, segment = 0;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (heightStatus) heightStatus[i] = "invalid-position";
      if (!validPoint(p)) { segment++; continue; }
      if (i > 0 && cls[i]) {
        const c = cls[i];
        if (c.kind === "gap") segment++;
        else if (c.kind === "moving") distance += c.distanceM;
        else { if (heightStatus) heightStatus[i] = "stationary"; continue; }
      }
      const hasAcc = p.altAccuracy !== undefined && p.altAccuracy !== null;
      const acc = finite(p.altAccuracy) ? p.altAccuracy : null;
      const ok = finite(p.alt) && p.alt >= -1000 && p.alt <= 10000 && (!hasAcc || (acc !== null && acc >= 0 && acc <= 35));
      // Missing or unreliable altitude is a real profile break: never interpolate across it.
      if (!ok) {
        if (heightStatus) heightStatus[i] = p.alt == null ? "unavailable" : "invalid-height-or-accuracy";
        segment++;
        continue;
      }
      if (heightStatus) heightStatus[i] = "used";
      raw.push({ pointIndex:i, distanceM: distance, altitude: p.alt, time: p.t, segment, accuracy: acc,
        source: p.altSource || "gps", lat: p.lat, lon: p.lon });
    }
    const processed = elevation.process(raw, {adaptive:version === CURRENT, onSmoothed, onSpike:heightStatus ? p=>{heightStatus[p.pointIndex]="altitude-spike";} : undefined});
    return {
      samples: processed.samples, coveredM: processed.coveredM, gain: processed.gain, loss: processed.loss, distanceM: distance,
      validCount: processed.validCount, totalCount: points.length, minimum: processed.min, maximum: processed.max,
      medianAccuracy: processed.medianAccuracy, missingAccuracyCount: processed.missingAccuracyCount, quality: processed.quality, spikesRejected: processed.spikesRejected,
      climbThresholdM: processed.climbThresholdM, barometerCount: processed.barometerCount, stepM: processed.stepM
    };
  }

  /* Steigung je Profilpunkt über mindestens 50 m Basis (nachlaufend), zugeordnet zur Mitte der Basis. */
  function gradeSeries(samples) {
    const items = [];
    for (let i = 1; i < samples.length; i++) {
      const b = samples[i], prev = samples[i - 1];
      if (prev.segment !== b.segment) continue;
      let j = i - 1;
      while (j > 0 && samples[j - 1].segment === b.segment && b.distanceM - samples[j].distanceM < GRADE.baseM) j--;
      const a = samples[j], span = b.distanceM - a.distanceM;
      if (span < GRADE.baseM) continue;
      const grade = (b.elevationM - a.elevationM) / span * 100;
      if (!finite(grade) || Math.abs(grade) > GRADE.maxAbsPct) continue;
      items.push({ distanceM: (a.distanceM + b.distanceM) / 2, endM: b.distanceM, weightM: b.distanceM - prev.distanceM,
        grade, elevationM: b.elevationM, time: b.time, segment: b.segment });
    }
    return items;
  }

  function gradeStats(items, sections) {
    const terrain = { uphill: 0, flat: 0, downhill: 0 };
    let weighted = 0, total = 0, max = null, min = null;
    let climb = null, pending = 0, best = null;
    const finish = () => {
      if (climb && climb.distanceM >= GRADE.climbMinDistanceM && climb.gainM >= GRADE.climbMinGainM) {
        const section = { ...climb, averageGrade: climb.gainM / climb.distanceM * 100 };
        if (sections) sections.push(section);
        if (!best || section.distanceM > best.distanceM) best = section;
      }
      climb = null; pending = 0;
    };
    for (const it of items) {
      if (!(it.weightM > 0)) continue;
      weighted += it.grade * it.weightM; total += it.weightM;
      if (max === null || it.grade > max) max = it.grade;
      if (min === null || it.grade < min) min = it.grade;
      if (it.grade >= GRADE.flatPct) terrain.uphill += it.weightM;
      else if (it.grade <= -GRADE.flatPct) terrain.downhill += it.weightM;
      else terrain.flat += it.weightM;
      if (climb && it.segment !== climb.segment) finish();
      if (it.grade >= GRADE.flatPct) {
        if (!climb) climb = { segment: it.segment, distanceM: 0, gainM: 0, maxGrade: 0, startM: it.endM - it.weightM, endM: it.endM };
        climb.distanceM += pending + it.weightM; pending = 0;
        climb.gainM += it.grade / 100 * it.weightM;
        climb.maxGrade = Math.max(climb.maxGrade, it.grade); climb.endM = it.endM;
      } else if (climb) {
        pending += it.weightM;
        if (pending > GRADE.climbMergeM || it.grade < -3) finish();
      }
    }
    finish();
    return {
      average: total ? weighted / total : null, max, min, distanceM: total, terrain, longestClimb: best,
      distribution: total ? { uphill: terrain.uphill / total * 100, flat: terrain.flat / total * 100, downhill: terrain.downhill / total * 100 } : null
    };
  }

  function quantile(values, q) {
    return sortedQuantile(values.slice().sort((a, b) => a - b), q);
  }
  function sortedQuantile(s, q) {
    if (!s.length) return null;
    const pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return s[lo] + (s[hi] - s[lo]) * (pos - lo);
  }

  function fastestKilometer(intervals) {
    let best = Infinity, distance = 0, seconds = 0, start = 0;
    for (let i = 0; i < intervals.length; i++) {
      const tail = intervals[i];
      if (i && (tail.fromIndex !== intervals[i - 1].toIndex || tail.run !== intervals[i - 1].run)) {
        distance = 0;
        seconds = 0;
        start = i;
      }
      distance += tail.distanceM;
      seconds += tail.durationS;
      // Duration varies linearly until either edge of the window crosses a fix.
      // Check each start fix whose 1000 m endpoint lies inside the new interval,
      // then the window ending exactly at the new fix. Keep its partial head.
      while (distance >= 1000) {
        const excess = distance - 1000;
        if (excess <= tail.distanceM) {
          best = Math.min(best, seconds - excess / tail.distanceM * tail.durationS);
        }
        const head = intervals[start];
        if (excess < head.distanceM) {
          best = Math.min(best, seconds - excess / head.distanceM * head.durationS);
          break;
        }
        distance -= head.distanceM;
        seconds -= head.durationS;
        start++;
      }
    }
    return finite(best) ? best : null;
  }

  /* Stopps: zusammenhängende Stillstands-Intervalle ab 10 s; Pausen der App beenden einen Stopp. */
  function stopStats(points, cls, pauses, events) {
    let count = 0, total = 0, longest = 0, current = 0, valid = 0, first, last;
    const finish = () => {
      if (current >= 10) {
        count++;
        total += current;
        longest = Math.max(longest, current);
        if (events) events.push({fromIndex:first, toIndex:last, durationS:current});
      }
      current = 0;
    };
    for (let i = 1; i < points.length; i++) {
      const c = cls[i];
      if (!c) { finish(); continue; }
      if (c.kind === "gap" || overlapsPause(points[i - 1].t, points[i].t, pauses)) { finish(); continue; }
      valid++;
      if (c.kind === "stopped") {
        if (!current) first=i-1;
        last=i; current+=c.durationS;
      } else finish();
    }
    finish();
    return valid ? { count, longestSeconds: longest, totalSeconds: total } : { count: null, longestSeconds: null, totalSeconds: null };
  }

  /* Splits über die kumulierte gültige Fahrstrecke (ein Split = genau splitM Meter, der letzte ggf. kürzer). */
  function splits(intervals, splitM) {
    if (!finite(splitM) || splitM < 1) return [];
    const out = new Map();
    let cursor = 0;
    for (const seg of intervals) {
      let rem = seg.distanceM;
      while (rem > 1e-4) {
        const idx = Math.floor((cursor + 1e-6) / splitM), offset = cursor - idx * splitM;
        const portion = Math.min(rem, splitM - offset), time = seg.durationS * portion / seg.distanceM;
        let s = out.get(idx);
        if (!s) { s = { number: idx + 1, distanceM: 0, movingSeconds: 0 }; out.set(idx, s); }
        s.distanceM += portion; s.movingSeconds += time; cursor += portion; rem -= portion;
      }
    }
    return Array.from(out.values()).map((s) => ({ ...s, complete: s.distanceM >= splitM - 1e-6,
      averageSpeed: s.movingSeconds > 0 ? s.distanceM / s.movingSeconds * 3.6 : 0 }));
  }

  const ZONES = [{ label: "0–10 km/h", min: 0, max: 10 }, { label: "10–20 km/h", min: 10, max: 20 },
    { label: "20–30 km/h", min: 20, max: 30 }, { label: "Über 30 km/h", min: 30, max: Infinity }];

  function locatedPauseMs(start,end,pauses){
    if(!Array.isArray(pauses))return 0;
    const ranges=pauses.map(p=>[p?.start??p?.startedAt,p?.end??p?.endedAt??end])
      .filter(([a,b])=>finite(a)&&finite(b)&&b>a).sort((a,b)=>a[0]-b[0]);
    let until=start,total=0;
    for(const [a,b] of ranges){
      const stop=Math.min(end,b);
      total+=Math.max(0,stop-Math.max(until,a));
      until=Math.max(until,stop);
    }
    return total;
  }

  function analyze(ride, options) {
    const opts = options || {};
    const algorithmVersion = opts.version ?? versionOf(ride);
    const pauses = opts.pauses ?? ridePauses(ride);
    const {points, scan:s, decisions} = scanRide(ride, algorithmVersion, pauses);
    const heightStatus = decisions ? [] : null;
    const profile = buildElevation(points, s.cls, heightStatus, opts.onSmoothed, algorithmVersion);
    if (decisions) {
      for (const d of decisions) d.heightStatus = heightStatus[d.pointIndex] ?? "duplicate";
    }
    const series = gradeSeries(profile.samples);
    const grades = gradeStats(series);

    const last = points[points.length - 1];
    const start = finite(ride && ride.startedAt) ? ride.startedAt : (points[0] && points[0].t) || 0;
    const end = finite(ride && ride.endedAt) ? ride.endedAt : finite(opts.now) ? opts.now : finite(last?.t) ? last.t : start;
    const totalSeconds = Math.max(0, (end - start) / 1000);
    const locatedSeconds = locatedPauseMs(start, end, pauses) / 1000;
    const recordedSeconds = finite(ride?.pausedMs) ? Math.min(totalSeconds, ride.pausedMs / 1000) : 0;
    // pausedMs contains completed pauses. A recovered legacy ride can also have
    // an open pause while earlier pause boundaries are unavailable.
    let recordedWithOpen = recordedSeconds;
    if (ride?.status === "paused" && finite(ride.pauseStarted)) {
      recordedWithOpen += Math.max(0, (end - Math.max(start, ride.pauseStarted)) / 1000);
    }
    const pauseSeconds = Math.min(totalSeconds, Math.max(locatedSeconds, recordedWithOpen));
    const unlocatedPauseSeconds = pauseSeconds - locatedSeconds;
    const elapsedSeconds = finite(opts.elapsedSeconds) ? opts.elapsedSeconds : totalSeconds - pauseSeconds;
    const movingSeconds = s.movingSeconds;
    const stoppedSeconds = Math.max(0, elapsedSeconds - movingSeconds);

    const remaining = elapsedSeconds - movingSeconds - s.stoppedGpsSeconds - s.gapSeconds;
    // Legacy aggregate pauses can overlap observed GPS time without locatable boundaries.
    const unknownSeconds = remaining < -1e-6 ? null : Math.max(0, remaining);
    const zones = ZONES.map((z) => ({ ...z, seconds: 0 }));
    for (const it of s.intervals) {
      const z = zones.find((x) => it.speedKmh >= x.min && it.speedKmh < x.max);
      if (z) z.seconds += it.durationS;
    }
    const speeds = s.speedValues.slice().sort((a,b) => a-b);
    const samples = profile.samples;
    const net = samples.length > 1 ? samples[samples.length - 1].elevationM - samples[0].elevationM : null;

    let maxFromStartM = null, straightDistanceM = null, routeStraightness = null;
    if (s.intervals.length) {
      const origin = s.intervals[0].from;
      maxFromStartM = s.intervals.reduce((m, it) => Math.max(m, haversine(origin, it.to)), 0);
      if (!s.hasGapBetween && s.distanceM > 0) {
        straightDistanceM = haversine(origin, s.intervals[s.intervals.length - 1].to);
        routeStraightness = Math.min(100, straightDistanceM / s.distanceM * 100);
      }
    }
    return {
      algorithmVersion, decisions, quality:decisions ? pointQuality(decisions) : null,
      points, intervals: s.intervals, scan: s, distanceM: s.distanceM,
      totalSeconds, pauseSeconds, unlocatedPauseSeconds, elapsedSeconds, movingSeconds, stoppedSeconds, unknownSeconds,
      movingRatio: elapsedSeconds > 0 ? Math.min(1, movingSeconds / elapsedSeconds) : null,
      averageSpeed: movingSeconds > 0 ? s.distanceM / movingSeconds * 3.6 : 0,
      overallAverage: elapsedSeconds > 0 ? s.distanceM / elapsedSeconds * 3.6 : 0,
      maxSpeed: s.speedValues.reduce((m, v) => Math.max(m, v), 0),
      medianSpeed: sortedQuantile(speeds, 0.5), p90Speed: sortedQuantile(speeds, 0.90),
      p95Speed: sortedQuantile(speeds, 0.95), p99Speed: sortedQuantile(speeds, 0.99),
      speedZones: zones, fastestKilometerSeconds: fastestKilometer(s.intervals),
      elevationProfile: profile, elevationGain: profile.gain, elevationLoss: profile.loss,
      elevationMin: profile.minimum, elevationMax: profile.maximum,
      elevationRange: profile.minimum === null ? null : profile.maximum - profile.minimum,
      netElevationChange: net, elevationQuality: profile.quality, elevationAccuracy: profile.medianAccuracy,
      gradeSeries: series, gradeAverage: grades.average, gradeMax: grades.max, gradeMin: grades.min,
      gradeSamples: series.length, gradeDistribution: grades.distribution, gradeTerrain: grades.terrain,
      gradeDistanceM: grades.distanceM, longestClimb: grades.longestClimb,
      /* Höhengewinn je Fahrstunde (kein klassisches VAM, das nur Anstiege zählt). */
      climbPerHour: movingSeconds > 0 && profile.coveredM > 0 ? profile.gain / (movingSeconds / 3600) : null,
      maxFromStartM, straightDistanceM, routeStraightness,
      stops: stopStats(points, s.cls, pauses, opts.stopEvents),
      rejected: s.rejected, gapSeconds: s.gapSeconds, stoppedGpsSeconds: s.stoppedGpsSeconds
    };
  }

  function speedProfile(c){
    const runs=new Map();let distance=0, segment=0, previous;
    c.intervals.forEach(it=>{
      distance+=it.distanceM;
      if(previous && (previous.run!==it.run || (c.algorithmVersion!==LEGACY && previous.toIndex!==it.fromIndex)))segment++;
      if(!runs.has(segment))runs.set(segment,[]);
      runs.get(segment).push({x:distance,speed:it.speedKmh,run:segment,lat:it.to.lat,lon:it.to.lon});
      previous=it;
    });
    const out=[];
    runs.forEach(list=>list.forEach((s,i)=>{
      const w=list.slice(Math.max(0,i-2),Math.min(list.length,i+3)).map(v=>v.speed).sort((a,b)=>a-b);
      out.push({x:s.x,y:w[Math.floor(w.length/2)],segment:s.run,lat:s.lat,lon:s.lon});
    }));
    return out.sort((a,b)=>a.x-b.x);
  }
  function pointQuality(decisions) {
    const counts = {anchor:0, moving:0, stopped:0, rejected:0};
    const reasons = {};
    for (const decision of decisions) {
      counts[decision.status]++;
      reasons[decision.reason] = (reasons[decision.reason] || 0) + 1;
    }
    const total = decisions.length;
    return {counts, reasons, total, usableFraction:total ? (counts.moving + counts.stopped) / total : null};
  }

  const GRADE_BANDS = [
    { label: "Starke Abfahrt (< −6 %)", min: -35, max: -6 },
    { label: "Leichte Abfahrt (−6 bis −2 %)", min: -6, max: -2 },
    { label: "Flach (−2 bis +2 %)", min: -2, max: 2 },
    { label: "Leichter Anstieg (+2 bis +6 %)", min: 2, max: 6 },
    { label: "Steiler Anstieg (> +6 %)", min: 6, max: 35 }
  ];
  function gradeBands(series) {
    const gradeBands = GRADE_BANDS.map((band) => ({ ...band, distance: 0 }));
    series.forEach((item) => {
      const band = gradeBands.find((b) => item.grade >= b.min && (item.grade < b.max || (b.max === 35 && item.grade <= 35)));
      if (band) band.distance += item.weightM;
    });
    return gradeBands;
  }
  function intervalQuality(c) {
    const intervalCount = c.scan.intervalCount;
    const acceptedIntervalCount = c.scan.acceptedIntervals;
    const acceptedRatio = intervalCount ? acceptedIntervalCount / intervalCount : 0;
    const accuracyValues = c.points.map((point) => point && point.accuracy).filter((value) => Number.isFinite(value) && value >= 0);
    const goodAccuracyRatio = accuracyValues.length
      ? accuracyValues.filter((value) => value <= 20).length / accuracyValues.length
      : null;
    const acceptedSegments = c.intervals.length;
    let quality = "Nicht ausreichend";
    if (acceptedRatio >= 0.8 && goodAccuracyRatio !== null && goodAccuracyRatio >= 0.7) quality = "Gut";
    else if (acceptedRatio >= 0.6 && (goodAccuracyRatio === null || goodAccuracyRatio >= 0.4)) quality = "Mittel";
    else if (acceptedSegments > 0) quality = "Eingeschränkt";

    return {intervalCount,acceptedIntervalCount,acceptedRatio,goodAccuracyRatio,acceptedSegments,quality};
  }
  function summary(result) {
    return {version:result.algorithmVersion, distanceM:result.distanceM, movingSeconds:result.movingSeconds,
      maxSpeed:result.movingSeconds ? result.maxSpeed : null, stops:result.stops.count,
      gain:result.elevationProfile.coveredM > 0 ? result.elevationGain : null,
      rejected:result.quality?.counts.rejected ?? null};
  }
  function validMetadata(ride) {
    const known = v => v === LEGACY || v === V2 || adaptiveSpeed(v);
    const change = ride.analysisChange;
    return known(versionOf(ride)) && source.validCapture(ride.rawCapture,ride.points?.length) &&
      (ride.analysisRevision === undefined || (Number.isSafeInteger(ride.analysisRevision) && ride.analysisRevision >= 0)) &&
      (!change || (known(change.before?.version) && change.after?.version === versionOf(ride)));
  }
  function experiment(ride, version, parameters, observations) {
    const {maxGapSeconds, maxHorizontalAccuracyM} = parameters;
    if (!finite(maxGapSeconds) || maxGapSeconds < 1 || maxGapSeconds > 180 ||
        !finite(maxHorizontalAccuracyM) || maxHorizontalAccuracyM < 1 || maxHorizontalAccuracyM > 200) {
      throw new RangeError("Lücke 1–180 s und Genauigkeit 1–200 m wählen.");
    }
    const engine = createCore(elevation, source, {maxGapSeconds,maxHorizontalAccuracyM});
    return engine.analyze(ride,{...observations,version});
  }
  return { locatedPauseMs, assessedInterval, adaptiveSpeed, matchesSensor, gradeBands, intervalQuality, experiment, summary, validMetadata, LEGACY, CURRENT, versionOf, scanRide, speedProfile, FILTERS, GRADE, haversine, validPoint, classify, ridePauses, overlapsPause, scan, buildElevation, gradeSeries, gradeStats,
    fastestKilometer, stopStats, splits, analyze, calcRide: analyze, quantile };
});
