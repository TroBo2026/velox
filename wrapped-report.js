/* Shared calendar, ride and network contract for both Wrapped experiences. */
(function(root,factory){
  if(typeof module==="object" && module.exports)
    module.exports=factory(require("./ride-core"),require("./analytics-core"),require("./explorer-core"));
  else root.VELOXReport=factory(root.VELOXCore,root.VELOXAnalytics,root.VELOXExplorer);
})(typeof self!=="undefined"?self:this,function(Core,Analytics,Explorer){
  "use strict";
  const VERSION=1;
  function compact(ride){
    const c=Core.analyze(ride);
    return {ride:{id:ride.id,name:ride.name||"Fahrradtour",startedAt:ride.startedAt},
      calc:{distanceM:c.distanceM,movingSeconds:c.movingSeconds,elevationGain:c.elevationGain,
        elevationLoss:c.elevationLoss,scan:{acceptedIntervals:c.scan.acceptedIntervals},
        elevationProfile:{coveredM:c.elevationProfile.coveredM}},version:c.algorithmVersion};
  }
  async function prepare(rides,cached){
    const net=cached??(await Explorer.build(rides)).network;
    const byId=new Map(rides.map(r=>[r.id,r]));
    const entries=net.rides.map((r,index)=>({...compact(byId.get(r.id)),index}));
    return {entries,net};
  }
  function annualStatus(year,now){
    if(year<now.getFullYear())return "final";
    return year===now.getFullYear() && now.getMonth()===11?"preview":"locked";
  }
  function tomorrow(now){return +new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);}
  function dayNumber(time){
    const d=new Date(time);
    return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
  }
  function previousRange(range){
    if(!range || !Number.isFinite(range.start) || !Number.isFinite(range.end) || range.start>=range.end)return null;
    const days=dayNumber(range.end)-dayNumber(range.start);
    const start=new Date(range.start);
    start.setDate(start.getDate()-days);
    return {start:+start,end:range.start};
  }
  function rangeFor(unit,date,end,now){
    const r=Analytics.period(date,unit,end);
    if(!r)return null;
    return {start:r.start,end:Math.min(r.end,tomorrow(now))};
  }
  function selected(model,range){
    return model.entries.filter(e=>e.ride.startedAt>=range.start && e.ride.startedAt<range.end);
  }
  const summary=Analytics.aggregate;
  function report(model,range,unit){
    const entries=selected(model,range),stats=summary(entries);
    const ids=new Set(entries.map(e=>e.index)),sections=Explorer.sections(model.net,ids);
    const months=new Map(),bars=new Map(),rides=[],unresolved=[];
    const net={fresh:0,known:0,uncertain:0,growth:0,unique:0,maxCount:0,frequentM:0};
    const weekdays=Array(7).fill(0);
    let longest=null;
    for(const entry of entries){
      const {ride,calc,index}=entry,row=model.net.rides[index],day=Analytics.dateKey(new Date(ride.startedAt));
      const tour={...ride,distance:calc.scan.acceptedIntervals?calc.distanceM:null};
      rides.push(tour);weekdays[(new Date(ride.startedAt).getDay()+6)%7]++;
      if(tour.distance>0 && (!longest || tour.distance>longest.distance))longest=tour;
      for(const key of ["fresh","known","uncertain","growth"])net[key]+=row[key];
      for(const s of row.unresolved)unresolved.push({a:s.a,b:s.b,ride:ride.id});
      const month=day.slice(0,7);
      if(tour.distance!==null)months.set(month,(months.get(month)??0)+tour.distance);
      const key=unit==="day"?day:month;
      const bin=bars.get(key)??{key,count:0,distance:null,growth:0};
      bin.count++;if(tour.distance!==null)bin.distance=(bin.distance??0)+tour.distance;
      bin.growth+=row.growth;bars.set(key,bin);
    }
    const map=sections.map(s=>{
      net.unique+=s.m;net.maxCount=Math.max(net.maxCount,s.count);
      return {a:s.a,b:s.b,count:s.count,fresh:s.fresh,discovery:s.discovery,m:s.m,rides:s.rides.map(i=>model.net.rides[i].id)};
    });
    if(net.maxCount>1)for(const s of sections)if(s.count===net.maxCount)net.frequentM+=s.m;
    const maxMonth=Array.from(months.values()).reduce((a,b)=>Math.max(a,b),0);
    const active=Array.from(months).filter(([,m])=>maxMonth>0 && Math.abs(m-maxMonth)<1e-6).map(([m])=>m);
    const classified=net.fresh+net.known;
    let type=null;
    if(entries.length>=2 && classified>0 && net.uncertain<=classified){
      const share=net.fresh/classified;
      type=share>=.6?"Spurensuche":share<=.4?"Wiedersehen":"Wechselspiel";
    }
    let cumulative=0;
    for(const bin of bars.values()){cumulative+=bin.growth;bin.cumulative=cumulative;}
    return {stats,net,map,unresolved,bars:[...bars.values()],weekdays,active,rides,longest,type,
      versions:[...new Set(entries.map(e=>e.version))],first:rides[0]??null,
      milestone:[100,50,25,10,5,1].find(n=>rides.length>=n)??null};
  }
  function live(model,query,now=new Date()){
    const range=rangeFor(query.unit,query.date,query.end,now);
    if(!range)return null;
    const prior=previousRange(range);
    return {...report(model,range,range.end-range.start<=32*86400000?"day":"month"),range,
      prior:prior?{range:prior,stats:summary(selected(model,prior))}:null};
  }
  function annual(model,year,now=new Date()){
    const status=annualStatus(year,now);
    if(status==="locked")return null;
    const start=+new Date(year,0,1),end=status==="final"?+new Date(year+1,0,1):tomorrow(now);
    const history=new Map();
    for(const entry of model.entries){
      const t=entry.ride.startedAt,y=new Date(t).getFullYear();
      if(y>=year || (status==="preview" && t>=+new Date(y,now.getMonth(),now.getDate()+1)))continue;
      if(!history.has(y))history.set(y,[]);history.get(y).push(entry);
    }
    const prior=summary(history.get(year-1)??[]);
    const comparison=[...history].map(([year,entries])=>({year,stats:summary(entries)})).filter(item=>item.stats.positioned).reverse();
    return {...report(model,{start,end},"month"),year,status,prior,comparison,asOf:+now,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,
      reportVersion:VERSION,explorerVersion:model.net.version};
  }
  // Sole transfer boundary for PNG. Text labels for types are assigned internally.
  function card(r){
    return {year:r.year,preview:r.status==="preview",count:r.stats.count,totalM:r.stats.distanceM,
      longestM:r.longest?.distance??null,activeMonths:r.active.map(k=>Number(k.slice(5))-1),
      gainM:r.stats.gainM,growth:r.stats.positioned?r.net.growth:null,type:r.type};
  }
  return {VERSION,prepare,annualStatus,previousRange,live,annual,card};
});
