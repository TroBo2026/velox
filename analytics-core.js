/* Archive and activity analytics derived from the selected calculation version. */
(function(root,factory){
  if(typeof module==="object" && module.exports) module.exports=factory(require("./ride-core"),require("./elevation-core"));
  else root.VELOXAnalytics=factory(root.VELOXCore,root.VELOXElevation);
})(typeof self==="undefined"?this:self,function(Core,Elevation){
  "use strict";
  const finite=Number.isFinite;
  // Highest lower bound sustained across a continuous window of at least 5 s and 3 fixes' intervals.
  function supportedSpeed(intervals){
    let start=0,seconds=0,best=null,head=0,queue=[];
    intervals.forEach((step,i)=>{
      const prev=intervals[i-1];
      if(prev && (step.run!==prev.run || step.fromIndex!==prev.toIndex)){
        start=i;seconds=0;head=0;queue=[];
      }
      seconds+=step.durationS;
      while(queue.length>head && intervals[queue.at(-1)].speedKmh>=step.speedKmh)queue.pop();
      queue.push(i);
      while(i-start>=3 && seconds-intervals[start].durationS>=5){
        seconds-=intervals[start++].durationS;
        if(queue[head]<start)head++;
      }
      if(i-start>=2 && seconds>=5)best=Math.max(best??0,intervals[queue[head]].speedKmh);
    });
    return best;
  }

  function hills(calc){
    const result=[],samples=calc.elevationProfile.samples;
    const segments=new Map();
    for(const sample of samples){
      if(!segments.has(sample.segment))segments.set(sample.segment,[]);
      segments.get(sample.segment).push(sample);
    }
    // Section boundaries lie on consecutive resampled steps. Use their actual times.
    function timeAt(list,distance){
      let lo=0,hi=list.length-1;
      while(lo<hi){const mid=(lo+hi)>>>1;if(list[mid].distanceM<distance)lo=mid+1;else hi=mid;}
      const b=list[lo],a=list[Math.max(0,lo-1)];
      if(a.distanceM===b.distanceM)return b.time;
      const fraction=Math.max(0,Math.min(1,(distance-a.distanceM)/(b.distanceM-a.distanceM)));
      return a.time+(b.time-a.time)*fraction;
    }
    let group=[];
    function finish(){
      if(!group.length)return;
      for(const direction of [1,-1]){
        const sections=[];
        Core.gradeStats(direction===1?group:group.map(p=>({...p,grade:-p.grade})),sections);
        for(const section of sections){
          const list=segments.get(section.segment);
          const startMs=timeAt(list,section.startM),endMs=timeAt(list,section.endM);
          const seconds=(endMs-startMs)/1000;
          result.push({...section,direction,startMs,endMs,seconds:seconds>0?seconds:null,
            vam:direction===1 && seconds>0?section.gainM*3600/seconds:null});
        }
      }
      group=[];
    }
    for(const step of calc.gradeSeries){
      const prev=group.at(-1);
      if(prev && (prev.segment!==step.segment || Math.abs(step.endM-step.weightM-prev.endM)>1e-5))finish();
      group.push(step);
    }
    finish();
    return result.sort((a,b)=>a.startM-b.startM);
  }
  function activity(c,events){
    const stops=events??[];
    if(!events)Core.stopStats(c.points,c.scan.cls,null,stops); // manual pauses already break classified intervals
    const split=Core.splits(c.intervals,1000);
    const full=split.filter(s=>s.complete);
    let variation=null;
    if(full.length>=2){
      const mean=full.reduce((sum,s)=>sum+s.movingSeconds,0)/full.length;
      variation=Math.sqrt(full.reduce((sum,s)=>sum+(s.movingSeconds-mean)**2,0)/full.length)/mean*100;
    }
    const endDistance=c.straightDistanceM;
    const loop=endDistance!==null && c.distanceM>=500?endDistance<=Math.min(100,.05*c.distanceM):null;
    const covered=c.elevationProfile.coveredM>0;
    const terrainMeans={up:0,down:0},weights={up:0,down:0};
    for(const step of c.gradeSeries){
      const key=step.grade>=Core.GRADE.flatPct?"up":step.grade<=-Core.GRADE.flatPct?"down":null;
      if(key){terrainMeans[key]+=step.grade*step.weightM;weights[key]+=step.weightM;}
    }
    return {supportedKmh:supportedSpeed(c.intervals),paceSeconds:c.distanceM?c.movingSeconds*1000/c.distanceM:null,
      variation,loop,detour:endDistance>0?c.distanceM/endDistance:null,
      meanStopSeconds:c.stops.count?c.stops.totalSeconds/c.stops.count:null,
      stops:stops.map(s=>({...s,startMs:c.points[s.fromIndex].t,endMs:c.points[s.toIndex].t})),
      hills:covered?hills(c):[],split,upGrade:weights.up?terrainMeans.up/weights.up:null,
      downGrade:weights.down?terrainMeans.down/weights.down:null};
  }

  function profile(c,kind){
    if(kind==="speed"){
      let segment=0;
      return Core.speedProfile(c).map((r,i)=>{
        const it=c.intervals[i],prev=c.intervals[i-1];
        if(prev && (prev.toIndex!==it.fromIndex || prev.run!==it.run))segment++;
        return {...r,distanceM:r.x,time:it.to.t,segment};
      });
    }
    if(kind==="distance"){
      const rows=[];let distanceM=0,segment=0,prev;
      for(const it of c.intervals){
        if(!prev || prev.toIndex!==it.fromIndex || prev.run!==it.run){
          segment++;
          rows.push({...it.from,distanceM,y:distanceM/1000,time:it.from.t,segment});
        }
        distanceM+=it.distanceM;
        rows.push({...it.to,distanceM,y:distanceM/1000,time:it.to.t,segment});
        prev=it;
      }
      return rows;
    }
    const samples=c.elevationProfile.samples;
    if(kind==="grade"){
      const rows=[];let j=0,segment=0,prev;
      for(const it of c.gradeSeries){
        while(j<samples.length && (samples[j].segment!==it.segment || samples[j].distanceM<it.endM))j++;
        if(!prev || prev.segment!==it.segment || Math.abs(it.endM-it.weightM-prev.endM)>1e-5)segment++;
        rows.push({...it,distanceM:it.endM,y:it.grade,segment,lat:samples[j]?.lat,lon:samples[j]?.lon});
        prev=it;
      }
      return rows;
    }
    if(kind==="gain"){
      if(!c.elevationProfile.coveredM)return [];
      const rows=[];let gain=0;
      for(let i=0;i<samples.length;){
        let j=i+1;
        while(j<samples.length && samples[j].segment===samples[i].segment)j++;
        const part=samples.slice(i,j);
        const result=Elevation.zigzag(part.map(p=>p.elevationM),c.elevationProfile.climbThresholdM,
          (k,localGain)=>rows.push({...part[k],y:gain+localGain}));
        gain+=result.gain;i=j;
      }
      return rows;
    }
    return samples.map(p=>({...p,y:p.elevationM}));
  }

  // Attribute existing engine increments to the interval in which they were confirmed.
  function segmentIndex(ride,c,detail){
    const start=finite(ride.startedAt)?ride.startedAt:c.points.find(p=>finite(p?.t))?.t??0;
    const end=start+c.totalSeconds*1000,steps=[];
    let meters=0;
    for(const it of c.intervals){
      steps.push({start:it.from.t,end:it.to.t,left:meters,right:meters+it.distanceM});
      meters+=it.distanceM;
    }
    function timeAt(m,side){
      if(!steps.length)return side==="end"?end:start;
      if(side==="start" && m<=0)return start;
      if(side==="end" && m>=meters)return end;
      let lo=0,hi=steps.length-1;
      while(lo<hi){
        const mid=(lo+hi)>>>1;
        if(steps[mid].right<m)lo=mid+1;else hi=mid;
      }
      const s=steps[lo],fraction=Math.max(0,Math.min(1,(m-s.left)/(s.right-s.left)));
      return s.start+fraction*(s.end-s.start);
    }
    function distanceAt(t){
      let lo=0,hi=steps.length;
      while(lo<hi){
        const mid=(lo+hi)>>>1;
        if(steps[mid].end<t)lo=mid+1;else hi=mid;
      }
      const s=steps[lo];
      if(!s)return meters;
      if(t<=s.start)return s.left;
      return s.left+(s.right-s.left)*(t-s.start)/(s.end-s.start);
    }
    const heights=[],samples=c.elevationProfile.samples;
    for(let i=0;i<samples.length;){
      let j=i+1;
      while(j<samples.length && samples[j].segment===samples[i].segment)j++;
      const part=samples.slice(i,j);
      let prevGain=0,prevLoss=0;
      Elevation.zigzag(part.map(p=>p.elevationM),c.elevationProfile.climbThresholdM,(k,gain,loss)=>{
        if(k)heights.push({a:part[k-1].time,b:part[k].time,gain:gain-prevGain,loss:loss-prevLoss});
        prevGain=gain;prevLoss=loss;
      });
      i=j;
    }
    function summary(a,b){
      const overlap=(x,y)=>Math.max(0,Math.min(y,b)-Math.max(x,a));
      let moving=0,distance=0,stopped=0,gap=0,gain=0,loss=0,height=false;
      for(const s of steps){
        const ms=overlap(s.start,s.end);
        if(ms){moving+=ms/1000;distance+=(s.right-s.left)*ms/(s.end-s.start);}
      }
      c.scan.cls.forEach((v,i)=>{
        if(!v || !i)return;
        if(v.kind==="stopped")stopped+=overlap(c.points[i-1].t,c.points[i].t)/1000;
        if(v.reason==="gap")gap+=overlap(c.points[i-1].t,c.points[i].t)/1000;
      });
      for(const h of heights){
        const ms=overlap(h.a,h.b);
        if(ms){height=true;gain+=h.gain*ms/(h.b-h.a);loss+=h.loss*ms/(h.b-h.a);}
      }
      const full=a===start && b===end;
      const pause=c.unlocatedPauseSeconds>0?(full?c.pauseSeconds:null):Core.locatedPauseMs(a,b,Core.ridePauses(ride))/1000;
      const seconds=(b-a)/1000,rest=seconds-moving-stopped-gap-(pause??0);
      return {seconds,moving,distance,stopped,gap,pause,unknown:pause!==null && rest>=-1e-6?Math.max(0,rest):null,
        speed:moving?distance/moving*3.6:null,gain:height?gain:null,loss:height?loss:null,
        stops:detail.stops.filter(s=>overlap(s.startMs,s.endMs)>0).length};
    }
    return {start,end,timeAt,distanceAt,summary};
  }

  function dateKey(date){
    return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
  }
  function localDate(key){
    if(typeof key!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(key))return null;
    const date=new Date(key+"T00:00:00");
    return finite(date.getTime()) && dateKey(date)===key?date:null;
  }
  function period(key,unit,endKey){
    if(unit==="all")return {start:-Infinity,end:Infinity};
    const start=localDate(key);
    if(!start)return null;
    if(unit==="week")start.setDate(start.getDate()-(start.getDay()+6)%7);
    if(unit==="month")start.setDate(1);
    if(unit==="year")start.setMonth(0,1);
    const end=unit==="custom"?localDate(endKey):new Date(start);
    if(!end || end<start)return null;
    if(unit==="year")end.setFullYear(end.getFullYear()+1);
    else if(unit==="month")end.setMonth(end.getMonth()+1);
    else end.setDate(end.getDate()+(unit==="week"?7:1));
    return {start:+start,end:+end};
  }
  function aggregate(entries){
    let distanceM=0,movingSeconds=0,gainM=0,lossM=0,covered=0,positioned=0;
    for(const {calc:c} of entries){
      if(c.scan.acceptedIntervals){positioned++;distanceM+=c.distanceM;movingSeconds+=c.movingSeconds;}
      if(c.elevationProfile.coveredM>0){covered++;gainM+=c.elevationGain;lossM+=c.elevationLoss;}
    }
    return {count:entries.length,covered,positioned,distanceM:positioned?distanceM:null,
      lossM:covered?lossM:null,movingSeconds:positioned?movingSeconds:null,gainM:covered?gainM:null,
      averageKmh:movingSeconds?distanceM/movingSeconds*3.6:null,averageDistanceM:positioned?distanceM/positioned:null};
  }
  function calendar(entries,range,unit){
    if(!range)return {entries:[],buckets:[],summary:aggregate([])};
    const selected=entries.filter(({ride})=>finite(ride.startedAt)&&localDate(dateKey(new Date(ride.startedAt)))&&ride.startedAt>=range.start && ride.startedAt<range.end);
    const groups=new Map();
    for(const entry of selected){
      const day=dateKey(new Date(entry.ride.startedAt));
      const key=dateKey(new Date(period(day,unit).start));
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(entry);
    }
    return {entries:selected,summary:aggregate(selected),buckets:[...groups.keys()].sort().map(key=>({key,...aggregate(groups.get(key))}))};
  }
  return {activity,profile,segmentIndex,supportedSpeed,period,dateKey,calendar,aggregate};
});
