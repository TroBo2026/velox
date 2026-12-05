/* Read-only diagnostics. A session owns its drawing surfaces, listeners and replay clock. */
(()=>{
  "use strict";
  const D=window.VELOXDiagnostics, Core=window.VELOXCore;
  const $=id=>document.getElementById("diag-"+id);
  const fmt=(n,unit="",digits=1)=>Number.isFinite(n)?n.toLocaleString("de-DE",{maximumFractionDigits:digits})+(unit?" "+unit:""):"–";
  const stamp=t=>Number.isFinite(t)&&Number.isFinite(new Date(t).getTime())?new Date(t).toISOString():"–";
  const words={moving:"Bewegung",stopped:"Stillstand",anchor:"Segmentbeginn",rejected:"Verworfen",
    duplicate:"Doppelter Fix",coordinates:"Ungültige Koordinaten",timestamp:"Ungültige Sensorzeit",clock:"Uhrsprung",
    gap:"GPS-Zeitlücke",jump:"Positionssprung",accuracy:"Ungeeignete Genauigkeit",speed:"Unplausibles Tempo",
    pause:"Manuelle Pause","vertical-conflict":"Höhe ändert sich bei unsicherer Horizontalbewegung","uncertain-return":"GPS-Rückkehr ohne Tempomessung","speed-unconfirmed":"Positionsgeschwindigkeit nicht bestätigt","stationary-drift":"Stationäres Rückkehrmuster","sensor-still":"Gerät meldet Stillstand",
    "short-step":"Schritt unter Mindestdistanz","slow-step":"Tempo unter Bewegungsgrenze","segment-start":"Segmentbeginn",
    invalid:"Ungültiges Punktpaar",unknown:"Ungeklärte Zeit",used:"Höhenwert verwendet",unavailable:"Höhenwert fehlt",
    stationary:"Stillstandsprobe","invalid-position":"Ungültige Position","altitude-spike":"Höhenspitze",
    "invalid-height-or-accuracy":"Höhe oder Höhengenauigkeit unbrauchbar"};
  const layers=[
    ["raw","Quellspur","#a5b0be"],["track","Gewertete Strecke","#40d9c8"],["accepted","Akzeptiert","#63bffc"],
    ["rejected","Verworfen","#fa806d"],["stops","Stopps","#f5c35b"],["pauses","Pausengrenzen","#de9cf3"],
    ["gaps","Lückengrenzen","#f09f58"],["low","Ungenau (>20 m)","#c5a692"],["outliers","Sprünge / Tempospitzen","#ffb1b1"]
  ];
  const series=[
    ["accuracyM","Positionsgenauigkeit","m"],["deltaS","Messintervall","s"],["histogram","Messintervallverteilung",""],["rawKmh","Gerätetempo","km/h"],
    ["filteredKmh","Gefiltertes Tempo","km/h"],["heightM","Quellhöhe","m"],["filteredHeightM","Geglättete Höhe","m"],
    ["coverage","Abdeckung Höhe und Tempo","von 2"],["decision","Filterentscheidung",""],["gapS","GPS-Lücken","s"],
    ["timeParts","Zeitverteilung","s"],["cumulativeM","Gewertete Distanz","m"]
  ];
  function list(id,pairs){
    const nodes=pairs.flatMap(([label,value])=>{
      const dt=document.createElement("dt"),dd=document.createElement("dd");
      dt.textContent=label;dd.textContent=value;return [dt,dd];
    });
    $(id).replaceChildren(...nodes);
  }
  function extent(values){
    let min=Infinity,max=-Infinity;
    for(const v of values)if(Number.isFinite(v)){min=Math.min(min,v);max=Math.max(max,v);}
    return min===Infinity?[0,1]:[min,max];
  }
  function surface(canvas){
    const rect=canvas.getBoundingClientRect(), w=Math.max(1,rect.width), h=Math.max(1,rect.height);
    const dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    const ctx=canvas.getContext("2d");
    ctx.setTransform(dpr,0,0,dpr,0,0);
    return {ctx,w,h};
  }
  function dot(ctx,x,y,r,color){
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
  }
  function snapshot(canvas){
    const copy=document.createElement("canvas");
    copy.width=canvas.width;copy.height=canvas.height;copy.getContext("2d").drawImage(canvas,0,0);
    return copy;
  }
  let clean=null;
  function leave(){if(clean)clean();clean=null;}
  function open(ride,download,back){
    leave();
    const controller=new AbortController();
    const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:controller.signal});
    const reference=D.open(ride);
    let model=reference,index=0,time=model.start,frame=0,lastFrame=null,disposed=false;
    let mapCache,chartCache,screen=[],mapSize,chartSize,chartX,chartPick,chartValue;
    let mapFocus=null,chartFocus=0;
    if(model.rows[0]?.time>0)time=model.rows[0].time;
    const enabled=new Set(["raw","track","rejected","stops","pauses","gaps"]);
    $("ride").textContent=ride.name||"Fahrradtour";
    $("layers").replaceChildren();
    for(const [key,label,color] of layers){
      const entry=document.createElement("label"),box=document.createElement("input");
      box.type="checkbox";box.checked=enabled.has(key);entry.style.borderBottom="2px solid "+color;
      entry.append(box," "+label);$("layers").append(entry);
      on(box,"change",()=>{if(box.checked)enabled.add(key);else enabled.delete(key);drawMap();mark();});
    }
    $("series").replaceChildren(...series.map(([key,label])=>new Option(label,key)));
    $("version").value=Core.CURRENT;$("accuracy").value=D.defaults.maxHorizontalAccuracyM;
    $("gap").value=D.defaults.maxGapSeconds;$("window").value="1";$("map-zoom").value="1";$("rate").value="1";
    const row=()=>model.rows[index];
    function drawMap(){
      const {ctx,w,h}=mapSize=surface($("map"));
      const points=model.rows.filter(D.coordinate);
      if(!points.length){ctx.fillStyle="#d2dfe5";ctx.fillText("Keine gültigen Koordinaten",12,22);screen=[];mapCache=snapshot($("map"));return;}
      const origin=points[0].lon;
      const localLon=p=>((p.lon-origin+540)%360)-180;
      const [y0,y1]=extent(points.map(p=>p.lat)),[x0,x1]=extent(points.map(localLon));
      const cos=Math.max(.001,Math.cos((y0+y1)/2*Math.PI/180));
      const zoom=Number($("map-zoom").value);
      const scale=zoom*Math.min((w-28)/Math.max(.00001,(x1-x0)*cos),(h-28)/Math.max(.00001,y1-y0));
      const cx=zoom>1&&mapFocus?localLon(mapFocus):(x0+x1)/2,cy=zoom>1&&mapFocus?mapFocus.lat:(y0+y1)/2;
      screen=model.rows.map(r=>D.coordinate(r)?[w/2+(localLon(r)-cx)*cos*scale,h/2-(r.lat-cy)*scale]:null);
      function line(a,b){
        if(a&&b){ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);}
      }
      if(enabled.has("raw")){
        ctx.strokeStyle=layers[0][2];ctx.lineWidth=1;ctx.beginPath();
        for(let i=1;i<screen.length;i++){
          const p=model.rows[i];
          if(p.deltaS>0&&p.deltaS<=model.parameters.maxGapSeconds&&p.reason!=="pause")line(screen[i-1],screen[i]);
        }
        ctx.stroke();
      }
      if(enabled.has("track")){
        ctx.strokeStyle=layers[1][2];ctx.lineWidth=3;ctx.beginPath();
        for(const seg of D.segments(model))for(let i=1;i<seg.length;i++)line(screen[seg[i-1].i],screen[seg[i].i]);
        ctx.stroke();
      }
      for(const p of model.rows){
        const xy=screen[p.i];if(!xy)continue;
        const next=model.rows[p.i+1];
        const tests=[p.status==="moving"||p.status==="stopped",p.status==="rejected",p.stopId!==null,
          p.reason==="pause"||next?.reason==="pause",p.reason==="gap"||next?.reason==="gap",p.accuracyM>20,p.reason==="jump"||p.reason==="speed"];
        tests.forEach((matches,i)=>{if(matches&&enabled.has(layers[i+2][0]))dot(ctx,...xy,i<2?2:3.5,layers[i+2][2]);});
      }
      mapCache=snapshot($("map"));
    }
    function timeParts(){
      const a=model.analysis;
      return [["Bewegt",a.movingSeconds,"moving"],["Stand",a.stoppedGpsSeconds,"stopped"],["Lücke",a.gapSeconds,"gap"],
        ["Pause",a.pauseSeconds,"pause"],["Rest",a.unknownSeconds,"unknown"]];
    }
    function drawChart(){
      const {ctx,w,h}=chartSize=surface($("chart")),key=$("series").value;
      ctx.fillStyle="#d2dfe5";ctx.font="12px sans-serif";chartX=null;
      if(key==="timeParts" && model.analysis.unknownSeconds===null){
        ctx.fillText("Widersprüchliche Zeitbilanz",8,22);
        chartValue=()=>"Zeitanteile nicht eindeutig";chartPick=()=>-1;
      }else if(key==="timeParts"||key==="histogram"){
        const histogram=key==="histogram";
        const parts=histogram?model.stats.intervalBins.map((n,i)=>[["≤1 s","1–2 s","2–5 s","5–30 s",">30 s"][i],n]):timeParts(), max=Math.max(1,...parts.map(p=>p[1]||0));
        parts.forEach(([label,v],i)=>{
          const x=i*w/5,bh=(h-52)*(v||0)/max;
          ctx.fillStyle=layers[i+1][2];ctx.fillRect(x+5,h-24-bh,w/5-10,bh);
          ctx.fillStyle="#d2dfe5";ctx.fillText(fmt(v,histogram?"":"s"),x+4,h-30-bh);ctx.fillText(label,x+4,h-6);
        });
        chartValue=i=>parts[i]?parts[i][0]+" · "+fmt(parts[i][1],histogram?"Intervalle":"s"):"";
        chartPick=x=>Math.min(4,Math.max(0,Math.floor(x/w*5)));
      }else{
        const count=model.rows.length,span=Math.min(count,Math.max(2,Math.ceil(count/Number($("window").value))));
        const first=Math.max(0,Math.min(count-span,chartFocus-Math.floor(span/2))),last=first+span-1;
        const statuses=["anchor","moving","stopped","rejected"];
        const get=r=>key==="decision"?statuses.indexOf(r.status):r[key];
        const values=model.rows.slice(first,last+1).map(get),[min,max]=extent(values);
        chartX=i=>12+(w-24)*(i-first)/Math.max(1,span-1);
        chartPick=x=>Math.max(first,Math.min(last,Math.round((x-12)/(w-24)*Math.max(1,span-1))+first));
        const unit=series.find(s=>s[0]===key)[2];
        chartValue=i=>!model.rows[i]?"–":key==="decision"?words[model.rows[i].reason]:fmt(get(model.rows[i]),unit);
        ctx.strokeStyle="#41d7c7";ctx.lineWidth=1.5;ctx.beginPath();
        let previous=false;
        values.forEach((v,k)=>{
          if(!Number.isFinite(v)){previous=false;return;}
          const p=model.rows[first+k],x=chartX(p.i),y=22+(h-48)*(max===min?.5:(max-v)/(max-min));
          if(previous&&p.deltaS>0&&p.deltaS<=model.parameters.maxGapSeconds&&p.status!=="rejected"&&p.reason!=="pause")ctx.lineTo(x,y);
          else ctx.moveTo(x,y);
          ctx.fillStyle="#68e2d6";ctx.fillRect(x-1,y-1,2.5,2.5);previous=p.status!=="rejected";
        });
        ctx.stroke();ctx.fillStyle="#d2dfe5";
        ctx.fillText(!values.some(Number.isFinite)?"Keine Messwerte":key==="decision"?"0 Anker · 1 Fahrt · 2 Stand · 3 Verworfen":fmt(min,unit)+" – "+fmt(max,unit),8,14);
        ctx.fillText(count?"Punkte "+(first+1)+" – "+(last+1):"Keine Messpunkte",8,h-5);
      }
      chartCache=snapshot($("chart"));
    }
    function mark(){
      const m=mapSize,c=chartSize,p=row();
      m.ctx.clearRect(0,0,m.w,m.h);c.ctx.clearRect(0,0,c.w,c.h);
      m.ctx.drawImage(mapCache,0,0,m.w,m.h);c.ctx.drawImage(chartCache,0,0,c.w,c.h);
      const xy=p&&screen[p.i];
      if(xy){m.ctx.strokeStyle="#fff";m.ctx.lineWidth=2;m.ctx.beginPath();m.ctx.arc(...xy,7,0,Math.PI*2);m.ctx.stroke();}
      if(p&&chartX){const x=chartX(p.i);c.ctx.strokeStyle="#fff";c.ctx.beginPath();c.ctx.moveTo(x,18);c.ctx.lineTo(x,c.h-20);c.ctx.stroke();}
    }
    function inspect(state){
      const p=row();$("index").value=p?p.i+1:"";$("time").value=time-model.start;
      const cursorLabel=p && !Number.isFinite(p.time)?"Punkt ohne Sensorzeit":fmt((time-model.start)/1000,"s");
      $("clock").textContent=cursorLabel+" · "+(words[state]??state??"–");
      if($("source").open)showOriginal();
      $("chart-label").textContent=$("series").value==="histogram"?"Anzahl positiver Zeitabstände":$("series").value==="timeParts"?"Zeitanteile der gesamten Fahrt":p?"Punkt "+(p.i+1)+" · "+(chartValue(p.i)??"–"):"Keine Messpunkte";
      list("point",p?[["Quelle",p.source==="gps"?"GPS-Original":"Gespeicherter Altpunkt"],["Sensorzeit (UTC)",stamp(p.time)],
        ["Empfang (UTC)",stamp(p.receivedAt)],["Breite / Länge",fmt(p.lat,"°",6)+" / "+fmt(p.lon,"°",6)],
        ["Genauigkeit horizontal / vertikal",fmt(p.accuracyM,"m")+" / "+fmt(p.verticalAccuracyM,"m")],["Richtung",fmt(p.heading,"°")],
        ["Quellhöhe / geglättet",fmt(p.heightM,"m")+" / "+fmt(p.filteredHeightM,"m")],["Höhenquelle",p.heightSource],
        ["Höhenentscheidung",words[p.heightStatus]??p.heightStatus??"–"],["Gerät / Position / gefiltert",[p.rawKmh,p.positionKmh,p.filteredKmh].map(n=>fmt(n,"km/h")).join(" / ")],
        ["Zeit / Abstand zum Vorpunkt",fmt(p.deltaS,"s",3)+" / "+fmt(p.stepM,"m")],["Gewertete Distanz",fmt(p.cumulativeM,"m")],
        ["Entscheidung",words[p.reason]??p.reason],["Stopp",p.stopId??"–"]]:[]);
      const xy=p&&screen[p.i];
      if(xy && Number($("map-zoom").value)>1 &&
         (xy[0]<6 || xy[0]>mapSize.w-6 || xy[1]<6 || xy[1]>mapSize.h-6)){
        mapFocus=p;drawMap();
      }
      mark();
    }
    function showOriginal(){
      const p=row(),raw=ride.rawCapture;
      const source=p && (p.source==="gps"?raw.observations[p.i-raw.legacyPointCount]:ride.points[p.i]);
      $("original").textContent=source?JSON.stringify(source,null,2):"–";
    }
    on($("source"),"toggle",()=>{if($("source").open)showOriginal();});
    function pause(){
      if(frame)cancelAnimationFrame(frame);frame=0;lastFrame=null;$("play").textContent="Abspielen";
    }
    function select(i){
      pause();if(!model.rows.length)return;
      index=Math.max(0,Math.min(model.rows.length-1,i));
      if(Number.isFinite(row().time))time=Math.min(model.end,Math.max(model.start,row().time));
      if(chartX && (chartX(index)<0 || chartX(index)>chartSize.w)){chartFocus=index;drawChart();}
      inspect(row().reason);
    }
    function seek(t){
      time=Math.max(model.start,Math.min(model.end,t));
      const current=D.atTime(model,time),i=current.row?.i??-1;
      if(i!==index){
        index=i;
        if(chartX&&(chartX(i)<0||chartX(i)>chartSize.w)){chartFocus=i;drawChart();}
      }
      inspect(current.state);
    }
    function tick(now){
      if(disposed)return;
      if(lastFrame===null)lastFrame=now;
      // Rendering is capped at 10 Hz. The clock always advances by elapsed wall time.
      if(now-lastFrame>=100){const delta=now-lastFrame;lastFrame=now;seek(time+delta*Number($("rate").value));}
      if(time>=model.end){pause();return;}
      frame=requestAnimationFrame(tick);
    }
    function render(){
      const s=model.stats,a=model.analysis;
      $("active").textContent="Versuch: "+model.version+" · Lücke "+model.parameters.maxGapSeconds+" s · Genauigkeit "+model.parameters.maxHorizontalAccuracyM+" m";
      list("stats",[["Beobachtungen",s.total],["Akzeptiert / Anker / verworfen",[s.accepted,s.anchors,s.rejected].join(" / ")],
        ["Quellhöhe / Tempo vorhanden",[s.heights,s.speeds].map(n=>s.total?fmt(100*n/s.total,"%"):"–").join(" / ")],
        ["Anteil verworfen",s.total?fmt(100*s.rejected/s.total,"%"):"–"],["Verwertbare Profilhöhen",a.elevationProfile.validCount],["GPS-Genauigkeit Ø / Median",fmt(s.accuracyMean,"m")+" / "+fmt(s.accuracyMedian,"m")],
        ["Messintervall min / Ø / max",[s.intervalMin,s.intervalMean,s.intervalMax].map(v=>fmt(v,"s",3)).join(" / ")],
        ["GPS-Lücken",s.gaps+" · "+fmt(s.gapSeconds,"s")],["Unlokalisierte Pausenzeit",fmt(a.unlocatedPauseSeconds,"s")]]);
      list("reasons",Object.entries(s.reasons).map(([key,n])=>[words[key]??key,n]));
      const measures=[["Distanz",m=>fmt(m.analysis.distanceM,"m")],["Höchstes Intervalltempo",m=>m.analysis.movingSeconds?fmt(m.analysis.maxSpeed,"km/h"):"–"],
        ["Höhengewinn",m=>m.analysis.elevationProfile.coveredM?fmt(m.analysis.elevationGain,"m"):"–"],["Max. Steigung",m=>fmt(m.analysis.gradeMax,"%")],
        ["Stopps",m=>fmt(m.analysis.stops.count)],["Akzeptiert / verworfen",m=>m.stats.accepted+" / "+m.stats.rejected]];
      $("comparison").innerHTML="<tr><th>Messwert</th><th>Referenz</th><th>Versuch</th></tr>"+measures.map(([label,get])=>"<tr><th>"+label+"</th><td>"+get(reference)+"</td><td>"+get(model)+"</td></tr>").join("");
      $("time").max=Math.max(0,model.end-model.start);$("index").max=model.rows.length;
      $("play").disabled=!model.timed.length||model.end<=model.start;
      drawMap();drawChart();inspect(row()?.reason);
    }
    on($("form"),"submit",e=>{
      e.preventDefault();pause();
      model=D.open(ride,$("version").value,{maxGapSeconds:$("gap").valueAsNumber,maxHorizontalAccuracyM:$("accuracy").valueAsNumber});
      render();
    });
    on($("play"),"click",()=>{if(frame){pause();return;}if(time>=model.end)seek(model.start);$("play").textContent="Pause";frame=requestAnimationFrame(tick);});
    on($("time"),"input",()=>{pause();seek(model.start+$("time").valueAsNumber);});
    on($("index"),"change",()=>{if(Number.isInteger($("index").valueAsNumber))select($("index").valueAsNumber-1);});
    on($("prev"),"click",()=>select(index-1));on($("next"),"click",()=>select(index+1));
    function nearest(x,y){
      let best=-1,bestDistance=24**2;
      screen.forEach((xy,i)=>{if(xy){const d=(xy[0]-x)**2+(xy[1]-y)**2;if(d<=bestDistance){bestDistance=d;best=i;}}});
      return best;
    }
    on($("map"),"click",e=>{const i=nearest(e.offsetX,e.offsetY);if(i>=0)select(i);});
    on($("map"),"pointermove",e=>{const i=nearest(e.offsetX,e.offsetY);$("map").title=i<0?"":"Punkt "+(i+1)+" · "+words[model.rows[i].reason];});
    on($("map-zoom"),"change",()=>{mapFocus=D.coordinate(row())?row():null;drawMap();mark();});
    on($("chart"),"pointermove",e=>{$("chart").title=chartValue(chartPick(e.offsetX))??"–";});
    on($("chart"),"click",e=>{
      const i=chartPick(e.offsetX);
      if($("series").value==="histogram"){
        const limits=[0,1,2,5,30,Infinity];
        const match=model.rows.find(r=>r.deltaS>limits[i]&&r.deltaS<=limits[i+1]);
        if(match)select(match.i);
        $("chart-label").textContent=chartValue(i);return;
      }
      if($("series").value!=="timeParts"){select(i);return;}
      if(i<0)return;
      const [label,v,key]=timeParts()[i];
      const match=model.rows.find(p=>p.reason===key||p.status===key);
      if(match)select(match.i);
      $("chart-label").textContent=label+" · "+fmt(v,"s");
    });
    for(const id of ["window","series"])on($(id),"change",()=>{chartFocus=Math.max(index,0);drawChart();inspect(row()?.reason);});
    on($("back"),"click",back);
    document.querySelectorAll("[data-diag-file]").forEach(btn=>on(btn,"click",()=>{
      const ext=btn.dataset.diagFile,types={csv:"text/csv",json:"application/json",gpx:"application/gpx+xml"};
      download("velox-diagnose."+ext,D.exportFile(model,ext),types[ext]);
    }));
    on(document,"visibilitychange",()=>{if(document.hidden)pause();});
    const observer=new ResizeObserver(()=>{if(!disposed){drawMap();drawChart();mark();}});
    observer.observe($("map"));observer.observe($("chart"));
    clean=()=>{
      disposed=true;pause();observer.disconnect();controller.abort();
      for(const id of ["point","stats","ride","clock","original","reasons","comparison","chart-label","active"])$(id).replaceChildren();
      for(const id of ["map","chart"])$(id).width=1;
      $("source").open=false;
    };
    render();
  }
  window.VELOXDiagView={open,leave};
})();
