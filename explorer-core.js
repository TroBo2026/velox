/* Local network of observed travel corridors. Geographic input stays in the browser. */
(function(root,build){
  if(typeof module==="object" && module.exports)module.exports=build(require("./ride-core"),require("./wrapped-core"));
  else root.VELOXExplorer=build(root.VELOXCore,root.VELOXWrapped);
})(typeof self==="undefined"?this:self,function(Core,Geo){
  "use strict";
  const VERSION=2,CELL=24,EPS=1e-7,cosLimit=Math.cos(28*Math.PI/180),strongCos=Math.cos(12*Math.PI/180);
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const sub=(a,b)=>a.map((v,k)=>v-b[k]);
  const mix=(a,b,t)=>a+(b-a)*t;
  function between(a,b,t){
    const [lat,lon]=Geo.coordinate({from:a,to:b},t);
    return {lat,lon,t:mix(a.t,b.t,t)};
  }
  const coord=p=>[p.lat,p.lon];
  function geometry(a,b){
    const origin=Geo.xyz(a),delta=sub(Geo.xyz(b),origin),length=Math.hypot(...delta);
    return {origin,length,unit:delta.map(v=>v/length)};
  }
  // Simplify short continuous runs, retaining reversals and measured changes of speed.
  function pieces(points,consume){
    if(points.length<2)return;
    const vectors=points.map(entry=>Geo.xyz(entry.p));
    function emit(i,j){
      const a=points[i],b=points[j],length=b.m-a.m;
      const chord=sub(vectors[j],vectors[i]),squared=dot(chord,chord);
      let worst=1,turn=-1;
      for(let k=i+1;k<j;k++){
        const point=points[k],here=vectors[k];
        if(dot(sub(here,vectors[k-1]),sub(vectors[k+1],here))<0){
          turn=k;break;
        }
        const linearTime=mix(a.p.t,b.p.t,(point.m-a.m)/length);
        const offset=sub(here,vectors[i]);
        const f=squared?Math.max(0,Math.min(1,dot(offset,chord)/squared)):0;
        const deviation=Math.hypot(...offset.map((v,axis)=>v-f*chord[axis]));
        const d=Math.max(deviation/1.25,Math.abs(point.p.t-linearTime)/250);
        if(d>worst){worst=d;turn=k;}
      }
      if(turn>=0){emit(i,turn);emit(turn,j);return;}
      let accuracy=0,missing=false;
      for(let k=i;k<=j;k++){
        const value=points[k].p.accuracy;
        if(!Number.isFinite(value) || value<0)missing=true;
        else accuracy=Math.max(accuracy,value);
      }
      const n=Math.max(1,Math.ceil(length/10));
      for(let k=0;k<n;k++)consume(between(a.p,b.p,k/n),between(a.p,b.p,(k+1)/n),length/n,accuracy,missing);
    }
    emit(0,points.length-1);
  }
  function bucket(point){return point.map(v=>Math.floor(v/CELL));}
  function indexEdge(index,id,e){
    const center=e.origin.map((v,i)=>v+.5*e.length*e.unit[i]),key=bucket(center).join(",");
    if(!index.has(key))index.set(key,[]);
    index.get(key).push(id);
  }
  function candidates(index,edges,g,accuracy,missing){
    const center=g.origin.map((v,i)=>v+.5*g.length*g.unit[i]),[x,y,z]=bucket(center),out=[];
    for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++)for(let k=z-1;k<=z+1;k++){
      const ids=index.get(i+","+j+","+k);
      if(!ids)continue;
      for(const id of ids){
        const e=edges[id],along=dot(g.unit,e.unit);
        if(Math.abs(along)<cosLimit)continue;
        const offset=sub(g.origin,e.origin),u=dot(offset,e.unit)/e.length,du=along*g.length/e.length;
        const t0=-u/du,t1=(1-u)/du;
        const lo=Math.max(0,Math.min(t0,t1)),hi=Math.min(1,Math.max(t0,t1));
        if(hi-lo<EPS)continue;
        const normal=offset.map((v,k)=>v-u*e.length*e.unit[k]);
        const slope=g.unit.map((v,k)=>g.length*(v-along*e.unit[k]));
        const lateral=t=>Math.hypot(...normal.map((v,k)=>v+t*slope[k]));
        const left=lateral(lo),right=lateral(hi);
        // Intersect the interval with the cylinder about the reference axis.
        // Squared lateral distance is quadratic along the observed segment.
        function inside(radius){
          if(Math.max(left,right)<=radius)return [lo,hi];
          const rate=dot(slope,slope);
          if(rate<1e-16)return null;
          const center=-dot(normal,slope)/rate;
          const closest=lateral(Math.max(lo,Math.min(hi,center)));
          if(closest>radius)return null;
          const half=Math.sqrt(Math.max(0,radius**2-lateral(center)**2)/rate);
          const start=Math.max(lo,center-half),end=Math.min(hi,center+half);
          return end-start>EPS?[start,end]:null;
        }
        const tolerance=missing||e.missing?2:Math.min(3.5,Math.max(2,Math.min(accuracy,e.accuracy)*.65));
        const margin=missing||e.missing?tolerance+3:
          Math.max(tolerance+3,Math.min(20,Math.hypot(accuracy,e.accuracy)));
        const outer=inside(margin);
        if(!outer)continue;
        const inner=Math.abs(along)>=strongCos?inside(tolerance):null;
        function add(start,end,strong){
          if(end-start>EPS)out.push({lo:start,hi:end,u,du,distance:Math.max(lateral(start),lateral(end)),id,strong});
        }
        if(inner){
          add(outer[0],inner[0],false);add(inner[0],inner[1],true);add(inner[1],outer[1],false);
        }else add(outer[0],outer[1],false);
      }
    }
    return out;
  }
  async function digest(data){
    const hash=await globalThis.crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(data)));
    return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("");
  }
  function signaturePoint(p){
    return [p?.t,p?.lat,p?.lon,p?.accuracy,p?.speed];
  }
  async function identity(ride){
    const raw=ride.rawCapture;
    const prefix=raw?ride.points.slice(0,raw.legacyPointCount):ride.points;
    const stream=prefix.map(signaturePoint);
    const locations=[];
    let latest=-Infinity;
    function retain(t,lat,lon){
      if(t>latest && Core.validPoint({t,lat,lon})){locations.push([t,lat,lon]);latest=t;}
    }
    for(const p of prefix)if(p)retain(p.t,p.lat,p.lon);
    for(const o of raw?.observations??[]){
      const g=o.gps;
      stream.push([o.timestamp,g.latitude,g.longitude,g.accuracy,g.speed]);
      // Mirror the recorder's compatibility projection for first-generation backups.
      retain(Number.isFinite(o.timestamp) && o.timestamp>0?o.timestamp:o.receivedAt,g.latitude,g.longitude);
    }
    const source=await digest([ride.startedAt,locations,locations.length?null:ride.importedFromId??ride.id]);
    const version=Core.versionOf(ride);
    const key=await digest([source,version,Core.ridePauses(ride),ride.endedAt,
      version===Core.LEGACY && raw?ride.points.map(signaturePoint):stream]);
    return {ride,source,key};
  }
  // A visit may cross a reference edge at several speeds. Only store extra knots
  // where adjacent linear time maps differ; uniform passages keep two endpoints.
  function extendVisit(v,lower,upper,end,missing,pos){
    const from=v.dir>0?v.hi:v.lo,to=v.dir>0?upper:lower;
    if(v.dir*(to-from)>EPS){
      const last=v.knots?.at(-1)??[v.dir>0?v.lo:v.hi,v.start];
      const estimate=mix(last[1],end,(from-last[0])/(to-last[0]));
      if(Math.abs(estimate-v.end)>1)(v.knots??=[]).push([from,v.end]);
    }
    v.lo=Math.min(v.lo,lower);v.hi=Math.max(v.hi,upper);
    v.end=end;v.missing ||= missing;v.pos=pos;
  }
  function visitTime(v,u){
    let x=v.dir>0?v.lo:v.hi,t=v.start;
    const finish=v.dir>0?v.hi:v.lo;
    for(const [next,time] of v.knots??[]){
      if(v.dir*(u-next)<=0)return mix(t,time,(u-x)/(next-x));
      x=next;t=time;
    }
    return mix(t,v.end,(u-x)/(finish-x));
  }
  function append(network,index,item){
    const {ride,source,key}=item,r=network.rides.length;
    const row={id:ride.id,name:ride.name||"Fahrradtour",start:ride.startedAt,source,key,total:0,fresh:0,known:0,uncertain:0,growth:0,tracks:[],unresolved:[]};
    network.rides.push(row);
    let pos=0,chain=0,previousMatch=null;
    function consume(a,b,m,accuracy,missing){
      const g=geometry(a,b);
      row.total+=m;
      const options=g.length>.01 && accuracy<=20?candidates(index,network.edges,g,accuracy,missing):[];
      const bounds=[...new Set([0,1,...options.flatMap(o=>[o.lo,o.hi])])].sort((x,y)=>x-y);
      for(let j=1;j<bounds.length;j++){
        const lo=bounds[j-1],hi=bounds[j],mid=(lo+hi)/2;
        if(hi-lo<EPS)continue;
        const arc=m*(hi-lo),start=between(a,b,lo),end=between(a,b,hi);
        const valid=options.filter(o=>o.lo<=mid && mid<=o.hi).sort((x,y)=>x.distance-y.distance);
        const best=valid[0];
        // Consecutive matches must meet along the represented geometry. A sudden lateral
        // switch to a different nearby carriageway has insufficient continuity evidence.
        const anchor=best && network.edges[best.id];
        const projected=t=>anchor.origin.map((v,k)=>v+(best.u+t*best.du)*anchor.length*anchor.unit[k]);
        const discontinuity=best && previousMatch && Math.hypot(...sub(projected(lo),previousMatch))>3;
        const uncertain=discontinuity || accuracy>20 || g.length<.01 || (best && (!best.strong ||
          (valid[1] && valid[1].distance-best.distance<1)));
        if(uncertain){
          let reason="Mehrere mögliche Wege oder unsichere Überlappung";
          if(accuracy>20)reason="Gemeldete Positionsgenauigkeit über 20 m";
          else if(g.length<.01)reason="Keine verwertbare Richtung";
          else if(discontinuity)reason="Unterbrochene Anschlussgeometrie";
          previousMatch=null;row.uncertain+=arc;
          row.unresolved.push({a:coord(start),b:coord(end),m:arc,from:start.t,to:end.t,reason});continue;
        }
        if(!best){
          previousMatch=null;
          const geom=geometry(start,end);
          if(geom.length<.001){row.uncertain+=arc;continue;}
          const e={a:coord(start),b:coord(end),...geom,accuracy,missing,visits:[]};
          indexEdge(index,network.edges.length,e);
          network.edges.push(e);
          e.visits.push({r,lo:0,hi:1,start:start.t,end:end.t,dir:1,missing,chain,pos:pos+hi*m});
          row.fresh+=arc;row.growth+=geom.length;
        }else{
          previousMatch=projected(hi);
          const e=network.edges[best.id],u0=Math.max(0,Math.min(1,best.u+lo*best.du)),u1=Math.max(0,Math.min(1,best.u+hi*best.du));
          const lower=Math.min(u0,u1),upper=Math.max(u0,u1),dir=Math.sign(best.du),prev=e.visits.at(-1);
          if(prev.r===r && prev.dir===dir && prev.chain===chain && Math.abs(prev.pos-pos-lo*m)<.01){
            extendVisit(prev,lower,upper,end.t,missing,pos+hi*m);
          }else e.visits.push({r,lo:lower,hi:upper,start:start.t,end:end.t,dir,missing,chain,pos:pos+hi*m});
          row.known+=arc;
        }
      }
      pos+=m;
    }
    let block=[],previous=null,track,priorQuality;
    for(const it of Core.scanRide(ride).scan.intervals){
      const quality=[it.from,it.to].some(p=>p.accuracy>20)?"low":[it.from,it.to].every(p=>Number.isFinite(p.accuracy))?"reported":"unknown";
      if(!previous || previous.toIndex!==it.fromIndex || previous.run!==it.run){
        pieces(block,consume);previousMatch=null;chain++;block=[{p:it.from,m:0}];
        track=[coord(it.from)];row.tracks.push(track);
      }else if(quality!==priorQuality){pieces(block,consume);block=[{p:it.from,m:0}];}
      priorQuality=quality;
      track.push(coord(it.to));
      const last=block.at(-1);
      block.push({p:it.to,m:last.m+it.distanceM});
      if(block.at(-1).m>=32){pieces(block,consume);block=[{p:it.to,m:0}];}
      previous=it;
    }
    pieces(block,consume);
  }
  async function representatives(rides){
    const sorted=rides.filter(r=>Geo.rideYear(r)!==null && Array.isArray(r.points)).sort((a,b)=>
      a.startedAt-b.startedAt || Number(!!a.importedFromId)-Number(!!b.importedFromId) || (String(a.id)<String(b.id)?-1:String(a.id)>String(b.id)?1:0));
    const items=[],seen=new Set();
    for(const ride of sorted){
      const item=await identity(ride);
      if(!seen.has(item.source)){items.push(item);seen.add(item.source);}
    }
    return {items,duplicates:sorted.length-items.length};
  }
  // The source identity includes startedAt. Only ties require hashing for archive totals.
  async function summaryRides(rides){
    const eligible=rides.filter(r=>Geo.rideYear(r)!==null && Array.isArray(r.points));
    const starts=new Set(),ties=new Set();
    for(const r of eligible){
      if(starts.has(r.startedAt))ties.add(r.startedAt);
      starts.add(r.startedAt);
    }
    if(!ties.size)return eligible;
    const grouped=await representatives(eligible.filter(r=>ties.has(r.startedAt)));
    const chosen=new Set(grouped.items.map(item=>item.ride));
    return eligible.filter(r=>!ties.has(r.startedAt)||chosen.has(r));
  }
  async function build(rides,cached){
    const {items,duplicates}=await representatives(rides);
    const reuse=cached?.version===VERSION && cached.rides.length<=items.length && cached.rides.every((r,i)=>r.key===items[i].key && r.id===items[i].ride.id);
    const network=reuse?cached:{version:VERSION,rides:[],edges:[]};
    const count=network.rides.length,index=new Map();
    if(count<items.length){
      network.edges.forEach((e,id)=>indexEdge(index,id,e));
      for(const item of items.slice(count))append(network,index,item);
    }
    for(let i=0;i<count;i++)network.rides[i].name=items[i].ride.name||"Fahrradtour";
    network.duplicates=duplicates;
    return {network,processed:items.length-count};
  }

  // Split a representative edge at actual visit boundaries for frequency and period queries.
  function sections(network,selected){
    const out=[];
    network.edges.forEach((e,id)=>{
      const visits=e.visits.filter(v=>selected.has(v.r));
      if(!visits.length)return;
      const event=new Map();
      function boundary(u){if(!event.has(u))event.set(u,{add:[],remove:[]});return event.get(u);}
      for(const v of visits){boundary(v.lo).add.push(v);boundary(v.hi).remove.push(v);}
      const cuts=[...event.keys()].sort((a,b)=>a-b),active=new Set();
      for(let i=0;i<cuts.length-1;i++){
        const lo=cuts[i],hi=cuts[i+1],ev=event.get(lo);
        ev.remove.forEach(v=>active.delete(v));ev.add.forEach(v=>active.add(v));
        if(!active.size || hi-lo<EPS)continue;
        const a={lat:e.a[0],lon:e.a[1]},b={lat:e.b[0],lon:e.b[1]};
        let first=Infinity,last=-Infinity,missing=e.missing;
        const ids=new Set();
        for(const v of active){
          missing ||= v.missing;
          const begin=visitTime(v,lo),end=visitTime(v,hi);
          first=Math.min(first,begin,end);last=Math.max(last,begin,end);ids.add(v.r);
        }
        out.push({id,lo,hi,a:coord(between(a,b,lo)),b:coord(between(a,b,hi)),m:e.length*(hi-lo),
          count:active.size,rides:[...ids],first,last,discovery:visitTime(e.visits[0],lo),
          fresh:selected.has(e.visits[0].r),missing});
      }
    });
    return out;
  }
  function coverage(sections){
    const cells=new Set();
    for(const s of sections){
      const vectors=[s.a,s.b].map(([lat,lon])=>Geo.xyz({lat,lon}).map(x=>x/250));
      const [a,b]=vectors,cuts=[0,1];
      for(let k=0;k<3;k++){
        const low=Math.min(a[k],b[k]),high=Math.max(a[k],b[k]);
        for(let plane=Math.floor(low)+1;plane<high;plane++)cuts.push((plane-a[k])/(b[k]-a[k]));
      }
      cuts.sort((x,y)=>x-y);
      for(let i=1;i<cuts.length;i++){
        if(cuts[i]===cuts[i-1])continue;
        const t=(cuts[i]+cuts[i-1])/2;
        cells.add(a.map((v,k)=>Math.floor(mix(v,b[k],t))).join(","));
      }
    }
    return cells.size;
  }
  return {VERSION,build,representatives,summaryRides,sections,coverage};
});
