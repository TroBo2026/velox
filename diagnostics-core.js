/* Local inspection of a saved observation stream. Both lab runs use the same inputs. */
(function(root,factory){
  if(typeof module==="object" && module.exports) module.exports=factory(require("./ride-core"),require("./gps-source"),require("./analytics-core"));
  else root.VELOXDiagnostics=factory(root.VELOXCore,root.VELOXSource,root.VELOXAnalytics);
})(typeof self==="undefined"?this:self,function(Core,Source,Analytics){
  "use strict";
  const finite=Number.isFinite;
  const defaults=Object.freeze({maxGapSeconds:Core.FILTERS.maxGapSeconds,maxHorizontalAccuracyM:Core.FILTERS.maxHorizontalAccuracyM});
  const coordinate=p=>p && finite(p.lat) && Math.abs(p.lat)<=90 && finite(p.lon) && Math.abs(p.lon)<=180;
  const value=v=>finite(v)?v:null;

  function open(ride,version=Core.CURRENT,parameters=defaults){
    const raw=ride.rawCapture,{inputs,prefix}=sourceInputs(ride,raw);
    const stopEvents=[], heights=[];
    const analysis=Core.experiment({...ride,points:inputs},version,parameters,{
      stopEvents,onSmoothed:(index,m)=>{heights[index]=m;}
    });
    return inspect(ride,raw,inputs,prefix,analysis,parameters,stopEvents,heights);
  }
  function sourceInputs(ride,raw){
    const stored=Array.isArray(ride.points)?ride.points:[];
    const prefix=raw?raw.legacyPointCount:stored.length;
    return {prefix,inputs:raw?stored.slice(0,prefix).concat(raw.observations.map(Source.project)):stored};
  }
  // An archived product view must inspect the same inputs as its saved calculation.
  // Legacy calculations use stored points even when a separate raw stream is available.
  function inspectActivity(ride,analysis,stopEvents){
    const raw=analysis.decisions?ride.rawCapture:null,{inputs,prefix}=sourceInputs(ride,raw);
    return inspect(ride,raw,inputs,prefix,analysis,defaults,stopEvents,[]);
  }
  function inspect(ride,raw,inputs,prefix,analysis,parameters,stopEvents,heights){
    const version=analysis.algorithmVersion;
    const speeds=Core.speedProfile(analysis), byPoint=new Map();
    analysis.intervals.forEach((it,i)=>byPoint.set(it.toIndex,{...it,filteredKmh:speeds[i].y}));
    const stopIds=[];
    stopEvents.forEach((event,i)=>{
      for(let j=event.fromIndex+1;j<=event.toIndex;j++) stopIds[j]=i+1;
    });
    let cumulativeM=0;
    const rows=inputs.map((input,i)=>{
      const p=input??{};
      const d=analysis.decisions?.[i], j=d?d.pointIndex:i;
      const interval=analysis.scan.cls[j], moving=byPoint.get(j), previous=inputs[i-1];
      const gps=i>=prefix?raw.observations[i-prefix]:null;
      const status=d?.status ?? (!Core.validPoint(p) || interval?.kind==="gap"?"rejected":interval?.kind??"anchor");
      const reason=d?.reason ?? (Core.validPoint(p)? interval?.reason??interval?.kind??"segment-start":"invalid");
      const time=gps?value(gps.timestamp):value(p.t);
      const prevTime=i>0 && i-1>=prefix?raw.observations[i-1-prefix].timestamp:previous?.t;
      const deltaS=finite(time)&&finite(prevTime)?(time-prevTime)/1000:null;
      const stepM=coordinate(p)&&coordinate(previous)?Core.haversine(previous,p):null;
      if(moving)cumulativeM+=moving.distanceM;
      const rawSpeed=gps?gps.gps.speed:p.speed, rawHeight=gps?gps.gps.altitude:p.alt;
      return {i,pointIndex:j??null,source:gps?"gps":"legacy",time,receivedAt:gps?.receivedAt??null,
        lat:value(p.lat),lon:value(p.lon),accuracyM:value(p.accuracy),verticalAccuracyM:value(gps?gps.gps.altitudeAccuracy:p.altAccuracy),
        heading:value(gps?gps.gps.heading:p.heading),heightM:value(rawHeight),heightSource:gps?"gps":p.altSource??"legacy",
        rawKmh:finite(rawSpeed)&&rawSpeed>=0?rawSpeed*3.6:null,filteredHeightM:heights[j]??null,
        deltaS,stepM,positionKmh:deltaS>0&&finite(stepM)?stepM/deltaS*3.6:null,filteredKmh:moving?.filteredKmh??null,
        status,reason,heightStatus:d?.heightStatus??null,rawHeightState:d?.rawHeight??null,
        inputHeightM:value(p.alt),inputHeightAccuracyM:value(p.altAccuracy),inputHeightSource:p.altSource??null,
        acceptedDistanceM:moving?.distanceM??null,acceptedDurationS:moving?.durationS??null,
        cumulativeM,stopId:stopIds[j]??null,
        fromPoint:moving?.fromIndex??null,gapS:reason==="gap"?interval.durationS:null,
        coverage:Number(finite(rawHeight))+Number(finite(rawSpeed)&&rawSpeed>=0)};
    });
    // Preserve original order for inspection. Bad clocks never rewind the replay.
    const timed=[];
    for(const row of rows) if(row.time>0 && (!timed.length || row.time>=timed.at(-1).time)) timed.push(row);
    const start=Math.min(ride.startedAt??Infinity,timed[0]?.time??Infinity);
    const end=Math.max(ride.endedAt??-Infinity,timed.at(-1)?.time??-Infinity);
    const stats=statistics(rows);
    return {ride,version,parameters:{...parameters},analysis,rows,timed,stopEvents,stats,
      start:finite(start)?start:0,end:finite(end)?end:finite(start)?start:0};
  }
  function statistics(rows){
    const intervals=[],accuracy=[], reasons={};
    let heights=0,speeds=0,rejected=0,accepted=0,gaps=0,gapSeconds=0;
    for(const r of rows){
      if(r.deltaS>0)intervals.push(r.deltaS);
      if(r.accuracyM!==null && r.accuracyM>=0)accuracy.push(r.accuracyM);
      if(r.heightM!==null)heights++;
      if(r.rawKmh!==null)speeds++;
      if(r.status==="rejected")rejected++;
      if(r.status==="moving"||r.status==="stopped")accepted++;
      if(r.gapS!==null){gaps++;gapSeconds+=r.gapS;}
      reasons[r.reason]=(reasons[r.reason]||0)+1;
    }
    const intervalBins=[0,0,0,0,0];
    for(const dt of intervals)intervalBins[dt<=1?0:dt<=2?1:dt<=5?2:dt<=30?3:4]++;
    const mean=xs=>xs.length?xs.reduce((s,n)=>s+n,0)/xs.length:null;
    return {intervalBins,total:rows.length,accepted,rejected,anchors:rows.length-accepted-rejected,heights,speeds,gaps,gapSeconds,reasons,
      intervalMin:intervals.length?intervals.reduce((a,b)=>Math.min(a,b)):null,
      intervalMean:mean(intervals),intervalMax:intervals.length?intervals.reduce((a,b)=>Math.max(a,b)):null,
      accuracyMean:mean(accuracy),accuracyMedian:Core.quantile(accuracy,.5)};
  }
  function atTime(model,t){
    const timeline=model.timed;
    let lo=0,hi=timeline.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(timeline[mid].time<=t)lo=mid+1;else hi=mid;}
    const row=timeline[lo-1]??null,next=timeline[lo];
    // A fix rejected because its incoming interval crossed a pause is not itself a pause.
    let state=row?.reason==="pause"?"unknown":row?.reason??"unknown";
    if(Core.overlapsPause(t,undefined,Core.ridePauses(model.ride)))state="pause";
    else if(row && next && t>row.time && t<next.time){
      // No position is interpolated. Classify the interval leading to the next fix.
      state=next.reason==="pause"?"unknown":next.reason;
    }
    else if(!next && t>row?.time)state="unknown";
    return {row,state};
  }
  function segments(model){
    const rowsByPoint=new Map(model.rows.filter(r=>r.pointIndex!==null).map(r=>[r.pointIndex,r]));
    const out=[]; let previous=null;
    for(const row of model.rows){
      if(row.fromPoint===null)continue;
      const from=rowsByPoint.get(row.fromPoint);
      if(previous!==from)out.push([from]);
      out.at(-1).push(row);previous=row;
    }
    return out;
  }
  function exportJson(model){
    const {ride,version,parameters,rows,stats,analysis:a}=model;
    const byPoint=new Map(rows.filter(r=>r.pointIndex!==null).map(r=>[r.pointIndex,r]));
    function bounds(first,last){
      const from=byPoint.get(first),to=byPoint.get(last);
      return {fromRow:from.i,toRow:to.i,startMs:from.time,endMs:to.time};
    }
    const {split,stops:events,...activity}=Analytics.activity(a,model.stopEvents);
    const stops=events.map(e=>({...e,...bounds(e.fromIndex,e.toIndex)}));
    const gaps=rows.filter(r=>r.gapS!==null).map(r=>({...bounds(r.pointIndex-1,r.pointIndex),durationS:r.gapS}));
    const trackSegments=segments(model).map(segment=>segment.map(r=>r.i));
    const pick=keys=>Object.fromEntries(keys.map(key=>[key,a[key]]));
    const metrics={
      activity,
      time:pick(["totalSeconds","elapsedSeconds","pauseSeconds","unlocatedPauseSeconds","movingSeconds",
        "stoppedSeconds","stoppedGpsSeconds","gapSeconds","unknownSeconds","movingRatio"]),
      speed:{...pick(["medianSpeed","p90Speed","p95Speed","p99Speed","fastestKilometerSeconds"]),
        averageSpeed:a.movingSeconds?a.averageSpeed:null,overallAverage:a.elapsedSeconds?a.overallAverage:null,
        maxSpeed:a.movingSeconds?a.maxSpeed:null,zones:a.speedZones.map(z=>({...z,max:value(z.max)}))},
      elevation:{...a.elevationProfile,gain:a.elevationProfile.coveredM>0?a.elevationGain:null,
        loss:a.elevationProfile.coveredM>0?a.elevationLoss:null,
        ...pick(["netElevationChange","elevationRange","climbPerHour"])},
      terrain:{gradeBands:Core.gradeBands(a.gradeSeries),...pick(["gradeAverage","gradeMin","gradeMax","gradeSeries","gradeDistanceM","gradeTerrain","gradeDistribution","longestClimb"])},
      geography:pick(["maxFromStartM","straightDistanceM","routeStraightness"]),
      intervalQuality:Core.intervalQuality(a),intervalRejections:a.rejected,stopStatistics:a.stops,kilometers:split,quality:a.quality
    };
    return JSON.stringify({format:"velox-diagnostics",schema:1,revision:2,activeVersion:Core.versionOf(ride),
      version,parameters,ride,rows,stats,stops,summary:Core.summary(a),trackSegments,gaps,metrics},null,2);
  }
  function exportFile(model,format){
    const {version,parameters,rows}=model;
    if(format==="json") return exportJson(model);
    if(format==="gpx"){
      const tracks=segments(model).map(seg=>"<trkseg>"+seg.map(r=>{
        const date=new Date(r.time);
        const time=finite(date.valueOf())?"<time>"+date.toISOString()+"</time>":"";
        return '<trkpt lat="'+r.lat+'" lon="'+r.lon+'">'+time+"</trkpt>";
      }).join("")+"</trkseg>").join("");
      return '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="VELOX" xmlns="http://www.topografix.com/GPX/1/1"><trk>'+tracks+'</trk></gpx>';
    }
    if(format!=="csv")throw new RangeError("Unbekanntes Exportformat.");
    const fields=["i","source","time","receivedAt","lat","lon","accuracyM","verticalAccuracyM","heading","heightM","filteredHeightM","rawKmh","positionKmh","filteredKmh","deltaS","stepM","cumulativeM","status","reason","heightStatus","stopId","gapS"];
    return [["version","maxGapSeconds","maxHorizontalAccuracyM",...fields].join(","),
      ...rows.map(r=>[version,parameters.maxGapSeconds,parameters.maxHorizontalAccuracyM,...fields.map(k=>r[k]??"")].join(","))].join("\r\n");
  }
  return {open,inspectActivity,atTime,segments,exportFile,defaults,coordinate};
});
