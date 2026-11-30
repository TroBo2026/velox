/* Read-only drill-down in the activity archive. Native controls also work offline. */
(()=>{
  "use strict";
  const A=window.VELOXAnalytics,Charts=window.VELOXCharts;
  const number=(n,unit="",digits=1)=>Number.isFinite(n)?n.toLocaleString("de-DE",{maximumFractionDigits:digits})+(unit?" "+unit:""):"–";
  function duration(s){
    if(!Number.isFinite(s))return "–";
    const seconds=Math.round(s);
    return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")+" min";
  }
  const modes={
    speed:["Geschwindigkeitsprofil","km/h"],height:["Höhenprofil","m"],grade:["Steigungsprofil","%"],
    distance:["Streckendistanz","km"],gain:["Höhengewinn","m"],hill:["Einzelner Anstieg / Abfahrt","m"],
    accuracy:["GPS-Genauigkeit","m"],zones:["Geschwindigkeitsverteilung","s"],times:["Zeitverteilung","s"],
    stops:["Stopp-Zeitachse","s"],splits:["Kilometervergleich","km/h"],coverage:["Messwertabdeckung","%"],
    intervals:["Messintervalle","Messungen"]
  };
  function detail(host,ride,c,onHover){
    if(!host)return;
    const extra=A.activity(c),cache=new Map(),axes=new Map();
    let diagnostics;
    const diagnostic=()=>diagnostics??=window.VELOXDiagnostics.open(ride,c.algorithmVersion);
    const start=Number.isFinite(ride.startedAt)?ride.startedAt:c.points.find(p=>Number.isFinite(p?.t))?.t??0;
    const controls='<div class="analytics-controls"><label>Diagramm<select id="ax-mode">'+Object.entries(modes).map(([k,[label]])=>'<option value="'+k+'">'+label+'</option>').join("")+'</select></label>'+
      '<label id="ax-hill-field" hidden>Abschnitt<select id="ax-hill">'+extra.hills.map((h,i)=>'<option value="'+i+'">'+(h.direction>0?"Anstieg":"Abfahrt")+' · '+number(h.startM/1000,"km",2)+'</option>').join("")+'</select></label>'+
      '<label id="ax-axis-field">Achse<select id="ax-axis"><option value="distance">Distanz</option><option value="time">Zeit</option></select></label>'+
      '<label id="ax-zoom-field">Zoom<select id="ax-zoom"><option value="1">Gesamt</option><option value="2">2×</option><option value="4">4×</option><option value="8">8×</option></select></label>'+
      '<label id="ax-pan-field" hidden>Ausschnitt verschieben<input id="ax-pan" type="range" min="0" max="100" value="0"></label></div>';
    host.innerHTML='<h3>Aktivitätsanalyse</h3>'+controls+'<p class="small-note" id="ax-info"></p><div id="ax-plot" class="vx-plot"></div>'+
      '<details class="analytics-facts"><summary>Erweiterte Kennzahlen</summary><dl id="ax-facts"></dl></details>';
    const el=id=>host.querySelector("#ax-"+id);
    if(!el("mode"))return;
    const climbs=extra.hills.filter(h=>h.direction===1),longest=climbs.reduce((a,b)=>!a||a.distanceM<b.distanceM?b:a,null);
    const facts=[
      ["Fahrtempo, über mehrere Intervalle bestätigt",number(extra.supportedKmh,"km/h")],["Durchschnittspace (Bewegung)",duration(extra.paceSeconds)+(extra.paceSeconds===null?"":"/km")],
      ["Schnellster voller Kilometer",duration(c.fastestKilometerSeconds)],["Tempostreuung voller Kilometer",number(extra.variation,"%")],
      ["P90 / P95 / P99 (km/h)",[c.p90Speed,c.p95Speed,c.p99Speed].map(n=>number(n)).join(" / ")],
      ["Stopps / Ø Dauer / längster",number(c.stops.count)+" / "+duration(extra.meanStopSeconds)+" / "+duration(c.stops.longestSeconds)],
      ["Ø Steigung bergauf / bergab",number(extra.upGrade,"%")+" / "+number(extra.downGrade,"%")],
      ["Anstiege / Abfahrten",c.gradeSamples?climbs.length+" / "+(extra.hills.length-climbs.length):"–"],
      ["Längster Anstieg",longest?number(longest.distanceM,"m",0)+" · "+number(longest.gainM,"Hm",0):"–"],
      ["Strecke / Luftlinie",number(extra.detour,"×",2)],["Start und Ziel nahe beieinander",extra.loop===null?"Unbestimmt":extra.loop?"Ja · mögliche Rundfahrt":"Nein"]
    ];
    el("facts").innerHTML=facts.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join("");
    el("facts").insertAdjacentHTML("afterend",'<p class="small-note">Bestätigtes Fahrtempo ist das höchste durchgehend gestützte Intervalltempo über mindestens fünf Sekunden und drei aufeinanderfolgende Intervalle. Die Streuung beschreibt die Zeiten voller Kilometer. GPS und Höhenmodell begrenzen die Aussagekraft.</p>');
    function drawBars(items,unit){
      const max=items.reduce((n,x)=>Math.max(n,x.value??0),0);
      const box=el("plot");box.innerHTML=items.length?'<div class="analytics-bars">'+items.map((x,i)=>
        '<button class="analytics-bar" type="button" data-i="'+i+'"><span>'+x.label+'</span><i aria-hidden="true"><b style="width:'+(max && Number.isFinite(x.value)?x.value/max*100:0)+'%"></b></i><strong>'+number(x.value,unit)+'</strong></button>').join("")+'</div>':'<div class="empty-state">Keine auswertbaren Beobachtungen.</div>';
      box.onclick=e=>{
        const button=e.target.closest("[data-i]");if(!button)return;
        const item=items[Number(button.dataset.i)];
        el("info").textContent=item.label+" · "+number(item.value,unit)+(item.note?" · "+item.note:"");
        onHover(item.point??null);
      };
    }
    function draw(){
      const mode=el("mode").value,unit=modes[mode][1],zoom=Number(el("zoom").value);
      const bar=["stops","zones","times","splits","coverage","intervals"].includes(mode);
      el("axis-field").hidden=bar||mode==="accuracy";el("zoom-field").hidden=bar;
      el("hill-field").hidden=mode!=="hill";el("pan-field").hidden=bar||zoom===1;
      el("info").textContent="";el("plot").onclick=null;onHover(null);
      if(mode==="zones")return drawBars(c.speedZones.map(z=>({label:z.label,value:z.seconds})),unit);
      if(mode==="times"){
        if(c.unknownSeconds===null){el("info").textContent="Die gespeicherten Zeiten erlauben keine eindeutige Aufteilung.";return drawBars([],unit);}
        return drawBars([["Bewegung",c.movingSeconds],["GPS-Stillstand",c.stoppedGpsSeconds],["Manuelle Pause",c.pauseSeconds],["GPS-Lücke",c.gapSeconds],["Ungeklärt",c.unknownSeconds]].map(([label,value])=>({label,value})),unit);
      }
      if(mode==="splits")return drawBars(extra.split.map(s=>({label:"Abschnitt "+s.number+(s.complete?"":" · Rest"),value:s.averageSpeed,note:duration(s.movingSeconds)+" · "+number(s.distanceM,"m",0)})),unit);
      if(mode==="stops"){
        drawBars(extra.stops.map((s,i)=>({label:"Stopp "+(i+1)+" · ab "+duration((s.startMs-start)/1000),value:s.durationS,point:c.points[s.fromIndex]})),unit);
        if(c.totalSeconds>0 && extra.stops.length){
          el("plot").insertAdjacentHTML("afterbegin",'<div class="analytics-timeline" role="img" aria-label="Lage der Stopps zwischen Fahrtbeginn und Ende">'+
            extra.stops.map(s=>'<i style="left:'+Math.max(0,(s.startMs-start)/10/c.totalSeconds)+'%;width:'+100*s.durationS/c.totalSeconds+'%"></i>').join("")+'</div>');
        }
        return;
      }
      if(mode==="coverage" || mode==="intervals"){
        const s=diagnostic().stats;
        const items=mode==="coverage"?[["Quellhöhe",s.heights],["Gerätetempo",s.speeds]].map(([label,n])=>({label,value:s.total?100*n/s.total:null,note:n+" von "+s.total+" Quellen"})):
          s.intervalBins.map((value,i)=>({label:["Bis 1 s",">1 bis 2 s",">2 bis 5 s",">5 bis 30 s","Über 30 s"][i],value}));
        return drawBars(items,unit);
      }
      const kind=mode==="hill"?"height":mode;
      if(!cache.has(kind)){
        if(kind==="accuracy"){
          let segment=0;
          const points=[];
          for(const r of diagnostic().rows){
            if(r.accuracyM===null || r.accuracyM<0 || !Number.isFinite(r.time)){segment++;continue;}
            if(r.status==="rejected")segment++;
            points.push({...r,y:r.accuracyM,segment});
            if(r.status==="rejected")segment++;
          }
          cache.set(kind,points);
        }else cache.set(kind,A.profile(c,kind));
      }
      const hillIndex=Number(el("hill").value);
      let points=cache.get(kind);
      if(mode==="hill"){
        const h=extra.hills[hillIndex];

        if(h)el("info").textContent=number(h.distanceM,"m",0)+" · "+number(h.direction*h.gainM,"Hm",0)+" · "+duration(h.seconds)+(h.vam!==null?" · VAM "+number(h.vam,"m/h",0):"");
      }
      const time=mode==="accuracy" || el("axis").value==="time";
      const axisKey=[mode,mode==="hill"?hillIndex:"",time].join("/");
      if(!axes.has(axisKey)){
        if(mode==="hill"){
          const h=extra.hills[hillIndex];
          points=h?points.filter(p=>p.segment===h.segment && p.distanceM>=h.startM-1e-5 && p.distanceM<=h.endM+1e-5):[];
        }
        const projected=points.map(p=>({...p,x:time?(p.time-start)/1000:p.distanceM})).filter(r=>Number.isFinite(r.x));
        if(time)projected.sort((a,b)=>a.x-b.x);
        axes.set(axisKey,projected);
      }
      let rows=axes.get(axisKey);
      const min=rows[0]?.x??0,max=rows.at(-1)?.x??min+1,span=(max-min)/zoom;
      const from=min+(max-min-span)*Number(el("pan").value)/100;
      const to=from+span;
      if(zoom>1)rows=rows.filter(r=>r.x>=from && r.x<=to);
      Charts.profileChart(el("plot"),{rows,xMin:from,xMax:to,axisScale:time?60:1000,axisUnit:time?"min":"km",
        yTitle:unit,unit,ariaLabel:modes[mode][0],keepSelection:true,onHover,
        tooltip:r=>[[time?"Zeit":"Distanz",time?duration(r.x):number(r.x/1000,"km",2)],[modes[mode][0],number(r.y,unit)]],
        emptyText:"Für diesen Ausschnitt liegen keine auswertbaren Werte vor."});
    }
    for(const id of ["mode","axis","zoom","hill"])el(id).onchange=draw;
    el("pan").oninput=draw;
    draw();
  }
  window.VELOXAnalyticsView={detail};
})();
