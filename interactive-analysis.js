/* Read-only chart session. The canonical selection is a sensor timestamp, even on a distance axis. */
(()=>{
  "use strict";
  const W=window.VELOXWindow,C=window.VELOXCharts,A=window.VELOXAnalytics;
  const finite=Number.isFinite;
  const formats=[0,1,2].map(maximumFractionDigits=>new Intl.NumberFormat("de-DE",{maximumFractionDigits}));
  const num=(v,u="",digits=1)=>finite(v)?formats[digits].format(v)+" "+u:"–";
  const meta={
    speed:["Fahrtempo","km/h","#357fd1","Positionsintervalle · Median"],
    height:["Höhe","m","#159d87","Höhenprofil"],grade:["Steigung","%","#198d75","Höhenprofil · Abschnitt"],
    hill:["Anstieg / Abfahrt","m","#159d87","Höhenprofil"],distance:["Strecke","km","#397ac1","Gewertete Positionen"],
    gain:["Höhengewinn","m","#159d87","Höhenprofil · Hysterese"],accuracy:["GPS-Genauigkeit","m","#c57b22","GPS-Genauigkeitsradius"],
    sensor:["Gerätetempo","km/h","#807aa7","Gemeldetes Gerätetempo"],position:["Positionstempo","km/h","#86919c","Positionsabstand / Zeit"],
    rawHeight:["Quellhöhe","m","#86919c","Gespeicherte Höhenmessung"]
  };
  const labels={gap:"GPS-Lücke",pause:"Manuelle Pause",moving:"Bewegung",stopped:"Stillstand",anchor:"Segmentbeginn",
    jump:"Positionssprung",speed:"Unplausibles Positionstempo","speed-unconfirmed":"Gerätetempo bestätigt den Positionssprung nicht",
    "vertical-conflict":"Widersprüchliche Höhenbewegung","uncertain-return":"Unsichere Rückkehr","stationary-drift":"Stillstandsdrift",
    accuracy:"Ungenaue Position",clock:"Uhrsprung",duplicate:"Doppelter Fix",rejected:"Verworfen","sensor-still":"Gerät meldet Stillstand"};
  const words=k=>labels[k]??k??"–";
  function mount(host,ride,c,detail,diagnostic,onMap,onLayer){
    const $=id=>host.querySelector("#ax-"+id);
    const model=A.segmentIndex(ride,c,detail),start=model.start;
    const cache=new Map(),panels=new Map(),ranges=new Map();
    const plot=$("plot");
    plot.insertAdjacentHTML("beforebegin",`
      <div id="ax-toolbar" class="ax-toolbar">
        <div class="ax-window-heading"><span>Sichtbarer Abschnitt</span><strong id="ax-range"></strong></div>
        <div class="ax-zoom-group" role="group" aria-label="Diagrammzoom">
          <button type="button" id="ax-minus" aria-label="Verkleinern">−</button>
          <select id="ax-zoom" aria-label="Zoomstufe"><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option><option value="8">8×</option></select>
          <button type="button" id="ax-plus" aria-label="Vergrößern">+</button>
        </div>
      </div>`);
    plot.insertAdjacentHTML("afterend",`<div id="ax-tools" class="ax-tools">
      <div class="ax-mini" id="ax-mini">
        <svg aria-hidden="true" viewBox="0 0 300 36" preserveAspectRatio="none"></svg><i aria-hidden="true"></i>
        <input id="ax-pan" type="range" min="0" max="100" step="any" value="0" aria-label="Sichtbaren Abschnitt verschieben">
      </div>
      <div class="ax-overview-footer"><span id="ax-extent"></span><div class="ax-actions">
        <button type="button" id="ax-reset">Gesamtansicht</button><button type="button" id="ax-full" aria-pressed="false">Vollbild</button>
      </div></div>
      <div id="ax-band-legend" class="ax-band-legend"></div>
      <details><summary>Profile und Bedienung</summary><div id="ax-sources" class="ax-options"></div>
        <label><input id="ax-linked" type="checkbox" checked> Ausschnitt und Messpunkt koppeln</label>
        <p class="small-note">Zwei Finger zoomen. Ziehe die Kurve oder das markierte Fenster in der Übersicht, um den Ausschnitt zu verschieben. Ein Tipp wählt einen Messpunkt. Doppeltippen zeigt die ganze Tour. Am Desktop zoomt das Mausrad im fokussierten Diagramm.</p></details>
      </div><div id="ax-stack"></div><div id="ax-analysis-tools">
      <details><summary>Abschnitt analysieren</summary><div class="analytics-controls"><label><span id="ax-from-label">Von</span><input aria-describedby="ax-basis" inputmode="decimal" id="ax-from" type="number" step="any"></label>
      <label><span id="ax-to-label">Bis</span><input aria-describedby="ax-basis" inputmode="decimal" id="ax-to" type="number" step="any"></label></div><p id="ax-basis" class="small-note"></p>
      <div class="ax-actions"><button id="ax-apply">Abschnitt markieren</button><button id="ax-visible">Sichtfenster verwenden</button><button id="ax-clear">Auswahl löschen</button></div>
      <div id="ax-result" role="status"></div></details>
      <details id="ax-inspector"><summary>Messpunkt und Wiedergabe</summary><div class="ax-actions"><button id="ax-play">Abspielen</button>
      <label>Tempo <select id="ax-rate"><option>1</option><option>2</option><option>4</option><option>16</option></select> ×</label></div>
      <label>Position <input type="range" id="ax-clock" min="0" value="0" step="0.1"></label>
      <label>Ereignis <select id="ax-event"><option value="">Ereignis auswählen</option></select></label>
      <output id="ax-point" aria-live="off"></output></details>
      <label>Kartenfarbe <select id="ax-layer"><option value="">Route</option><option value="speed">Tempo</option><option value="height">Höhe</option><option value="grade">Steigung</option><option value="accuracy">GPS-Genauigkeit</option></select></label><small id="ax-legend"></small>
      </div>`);
    const external=new Map();
    const allPanels=()=>[...panels.values(),...external.values()];
    const main={box:plot,key:"main"};
    panels.set("main",main);
    let primary="speed",time=false,hill=0,frame=0,playing=0,last=0,stamp=null,selection=null,active=true;
    let domain=[0,1],minimum=1,miniKey="",eventsBuilt=false,resizeWidth=0;
    const choices=["speed","height","grade","accuracy","sensor","position","rawHeight"];
    function prefs(){
      try{return JSON.parse(localStorage.getItem("velox-chart-preferences"))||{};}catch{return {};}
    }
    const stored=prefs();
    const settings=stored && typeof stored==="object" && !Array.isArray(stored)?stored:{};
    const save=()=>{try{localStorage.setItem("velox-chart-preferences",JSON.stringify(settings));}catch{/* Storage optional. */}};
    const order=Array.isArray(settings.order)?settings.order.filter((k,i,a)=>choices.includes(k)&&a.indexOf(k)===i):[];
    for(const k of choices)if(!order.includes(k))order.push(k);
    const favorites=new Set(Array.isArray(settings.favorites)?settings.favorites.filter(k=>choices.includes(k)):[]);
    function sources(){
      const nodes=order.map((k,i)=>{
        const row=document.createElement("div"),label=document.createElement("label"),check=document.createElement("input"),up=document.createElement("button");
        check.type="checkbox";check.checked=favorites.has(k);label.append(check," "+meta[k][0]);
        check.onchange=()=>{if(check.checked)favorites.add(k);else favorites.delete(k);settings.favorites=[...favorites];save();layout();render();};
        up.textContent="↑";up.disabled=i===0;up.setAttribute("aria-label",meta[k][0]+" nach oben");
        up.onclick=()=>{[order[i-1],order[i]]=[order[i],order[i-1]];settings.order=order;save();sources();layout();render();};
        row.append(label,up);return row;
      });
      $("sources").replaceChildren(...nodes);
    }
    function rowsFor(kind){
      const key=[kind,time,kind==="hill"?hill:""].join("/");
      if(cache.has(key))return cache.get(key);
      const field={accuracy:"accuracyM",sensor:"rawKmh",position:"positionKmh",rawHeight:"heightM"}[kind];
      let points;
      if(field){
        let run=0;points=[];
        for(const r of diagnostic().timed){
          if(!finite(r[field]) || (kind==="accuracy" && r[field]<0)){run++;continue;}
          const split=r.status==="rejected" || r.status==="anchor" || r.reason==="pause";
          if(split)run++;
          points.push({...r,y:r[field],distanceM:r.cumulativeM,segment:run});
          if(split)run++;
        }
      }else{
        points=A.profile(c,kind==="hill"?"height":kind);
        if(kind==="hill"){
          const h=detail.hills[hill];
          points=h?points.filter(r=>r.segment===h.segment && r.distanceM>=h.startM-1e-5 && r.distanceM<=h.endM+1e-5):[];
        }
      }
      const rows=points.filter(p=>finite(p.time)&&finite(p.distanceM)&&finite(p.y))
        .map(p=>({...p,x:time?(p.time-start)/1000:p.distanceM})).sort((a,b)=>a.x-b.x);
      cache.set(key,rows);return rows;
    }
    function sourceAt(t){
      const rows=diagnostic().timed;
      return rows[W.bound(rows,t,"time",true)-1];
    }
    const distanceAt=model.distanceAt;
    const xAt=t=>time?(t-start)/1000:distanceAt(t);
    const breaks=[];
    const addBreak=(a,b,type)=>{
      if(!finite(a)||!finite(b)||b<=a)return;
      const prev=breaks.at(-1),toM=distanceAt(b);
      if(prev && prev.type===type && prev.toS===(a-start)/1000){prev.toS=(b-start)/1000;prev.toM=toM;return;}
      breaks.push({fromS:(a-start)/1000,toS:(b-start)/1000,fromM:distanceAt(a),toM,type});
    };
    for(let i=1;i<c.points.length;i++){
      const cls=c.scan.cls[i],a=c.points[i-1]?.t,b=c.points[i]?.t;
      if(cls?.kind==="gap" && cls.reason!=="clock")addBreak(a,b,cls.reason==="pause"?"unknown":cls.reason==="gap"?"gap":"unknown");
    }
    for(const pause of window.VELOXCore.ridePauses(ride)??[]){
      addBreak(Math.max(start,pause.start??pause.startedAt),Math.min(model.end,pause.end??pause.endedAt??model.end),"pause");
    }
    breaks.sort((a,b)=>a.fromS-b.fromS);
    // Pause boundaries may be nested inside rejected intervals. Prefix maxima make lower-bound searches safe.
    let maxS=-Infinity,maxM=-Infinity;
    for(const v of breaks){v.searchS=maxS=Math.max(maxS,v.toS);v.searchM=maxM=Math.max(maxM,v.toM);}
    const rangeKey=p=>($("linked").checked?"shared":p.key)+"/"+time;
    const range=p=>ranges.get(rangeKey(p))??domain;
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;render();});};
    function move(p,width,anchor,fraction){
      ranges.set(rangeKey(p),W.windowAt(domain,width,anchor,fraction,minimum));
      schedule();
    }
    function cursor(p,t){
      const chart=p.chart;if(!chart?.showAt)return;
      const rows=chart.rows,first=rows[0],end=rows.at(-1),x=xAt(t);
      if(x<first.x-1e-7 || x>end.x+1e-7){chart.hide(false);return;}
      const i=W.bound(rows,x),left=rows[Math.max(0,i-1)],right=rows[Math.min(rows.length-1,i)];
      if(left.segment!==right.segment && left.x<x && x<right.x){chart.hide(false);return;}
      // Distinct times may share a distance while stationary.
      const index=W.bound(rows,t,"time");
      if(index>0 && index<rows.length && rows[index-1].segment!==rows[index].segment && rows[index-1].time<t && t<rows[index].time){chart.hide(false);return;}
      if(index<rows.length && rows[index].time===t){chart.showAt(index,false,false);return;}
      chart.showAt(C.nearestIndex(rows,x),false,false);
    }
    function inspect(t,state){
      const r=sourceAt(t);
      $("clock").value=(t-start)/1000;
      if(!$("inspector").open)return;
      $("point").textContent=r?"Messpunkt "+(r.i+1)+" · "+num((r.time-start)/1000,"s")+" · "+num(r.cumulativeM,"m")+
        " · "+(r.source==="gps"?"GPS-Original":"Gespeicherter Altpunkt")+" · ±"+num(r.accuracyM,"m")+" · Intervall "+num(r.deltaS,"s")+
        " · Vertikal ±"+num(r.verticalAccuracyM,"m")+" · Quellhöhe "+num(r.heightM,"m")+" · Gerät / Position / Profil "+[r.rawKmh,r.positionKmh,r.filteredKmh].map(v=>num(v,"km/h")).join(" / ")+
        " · "+words(state??r.reason)+" · "+c.algorithmVersion:"Keine zeitlich zuordenbare Messung.";
    }
    function select(p,r){
      if(!r)return;
      pause();stamp=r.time;p.stamp=stamp;onMap(r);
      if($("linked").checked)for(const other of allPanels())if(other!==p && (!other.config || other.visible))cursor(other,stamp);
      inspect(stamp);
    }
    function attach(p){
      W.attach(p.box,{enabled:()=>active || !!p.config,range:()=>range(p),move:(...args)=>move(p,...args),
        reset:()=>{ranges.delete(rangeKey(p));schedule();},
        pick:f=>{const [a,b]=range(p),rows=p.chart?.rows;if(rows?.length)p.chart.showAt(C.nearestIndex(rows,a+f*(b-a)),true);}});
    }
    attach(main);
    function layout(){
      for(const [k,p] of panels)if(k!=="main" && (!favorites.has(k)||k===primary)){p.section.remove();panels.delete(k);}
      for(const k of order){
        if(!favorites.has(k)||k===primary)continue;
        if(!panels.has(k)){
          const section=document.createElement("section"),title=document.createElement("h4"),box=document.createElement("div");
          title.textContent=meta[k][0];box.className="vx-plot ax-gesture";section.append(title,box);
          const p={key:k,box,section};panels.set(k,p);attach(p);
        }
        $("stack").append(panels.get(k).section);
      }
    }
    const fmtX=v=>time?num(v,"s"):num(v,"m");
    function draw(p){
      const kind=p.kind??(p===main?primary:p.key),[title,unit,color,source]=meta[kind],rows=rowsFor(kind),[a,b]=range(p);
      const visible=rows.slice(W.bound(rows,a),W.bound(rows,b,"x",true));
      const bands=[];
      const first=W.bound(breaks,a,time?"searchS":"searchM");
      for(let i=first;i<breaks.length;i++){
        const step=breaks[i],from=time?step.fromS:step.fromM,to=time?step.toS:step.toM;
        if(from>b)break;
        bands.push({from,to,type:step.type});
      }
      if(selection)bands.push({from:xAt(selection[0]),to:xAt(selection[1]),type:"selection"});
      p.box.dataset.rangeStart=String(a);p.box.dataset.rangeEnd=String(b);
      const config=p.config;
      if(config?.bands)for(const band of config.bands)bands.push({...band,
        from:time?(model.timeAt(band.from,"start")-start)/1000:band.from,to:time?(model.timeAt(band.to,"end")-start)/1000:band.to});
      const colorAt=config?.colorAt && kind==="height"?(a,b)=>config.colorAt({...a,x:a.distanceM},{...b,x:b.distanceM}):
        config?.colorAt??(()=>color);
      const hadFocus=p.box.contains(document.activeElement);
      const fine=time?b-a<=120:b-a<=1000;
      p.chart=C.profileChart(p.box,{...config,validRows:true,rows:visible,xMin:a,xMax:b,axisScale:fine?1:time?60:1000,axisUnit:fine?(time?"s":"m"):(time?"min":"km"),
        yTitle:title+" · "+unit,unit,ariaLabel:title,colorAt,areaColor:color,bands,keepSelection:true,managedPointers:true,
        tooltip:r=>{const raw=sourceAt(r.time);return [["Zeit · Distanz",num((r.time-start)/1000,"s")+" · "+num(r.distanceM,"m")],
          [title,num(r.y,unit)],[source,raw?.time===r.time?words(raw.reason):"Profil · "+({high:"hohe",medium:"mittlere",low:"geringe",unrated:"unbekannte"}[c.elevationQuality]??"unbekannte")+" Qualität"]];},
        onHover:r=>select(p,r),emptyText:"Keine Werte im Ausschnitt."});
      if(hadFocus)p.box.querySelector("svg")?.focus({preventScroll:true});
      const t=$("linked").checked?stamp:p.stamp;if(t!=null)cursor(p,t);
    }
    function rangeText(a,b){
      if(!time){
        if(b-a<=1000)return formats[b-a<10?1:0].format(a)+" – "+num(b,"m",b-a<10?1:0);
        return formats[2].format(a/1000)+" – "+num(b/1000,"km",2);
      }
      if(b-a<10)return formats[1].format(a)+" – "+num(b,"s",1);
      const clock=value=>{
        const sec=Math.round(value),hh=Math.floor(sec/3600),mm=Math.floor(sec/60)%60;
        return (b>=3600?hh+":"+String(mm).padStart(2,"0"):mm)+":"+String(sec%60).padStart(2,"0");
      };
      return clock(a)+" – "+clock(b)+(b>=3600?" h":" min");
    }
    function overview(){
      const rows=rowsFor(primary),mini=$("mini"),[a,b]=range(main),span=domain[1]-domain[0];
      const key=[primary,time,hill,domain[0],domain[1]].join("/");
      if(key!==miniKey){
        miniKey=key;
        host.style.setProperty("--ax-series",meta[primary][2]);
        $("extent").textContent="Übersicht · "+rangeText(domain[0],domain[1]);
        const legend=$("band-legend"),types=new Set(breaks.map(v=>v.type));
        legend.replaceChildren();
        for(const [type,label] of [["pause","Pause"],["gap","GPS-Lücke"],["unknown","Ungeklärt"]]){
          if(types.has(type)){const tag=document.createElement("span");tag.className="ax-key-"+type;tag.textContent=label;legend.append(tag);}
        }
        const selected=document.createElement("span");selected.className="ax-key-selection";selected.textContent="Ausgewählter Abschnitt";legend.append(selected);
        const points=C.thin(rows,200);let lo=Infinity,hi=-Infinity;
        for(const p of points){lo=Math.min(lo,p.y);hi=Math.max(hi,p.y);}
        const d=points.map((p,i)=>(i && p.segment===points[i-1].segment?"L":"M")+
          (300*(p.x-domain[0])/span).toFixed(2)+" "+(32-28*(p.y-lo)/(hi-lo||1)).toFixed(2)).join(" ");
        mini.querySelector("svg").innerHTML='<path fill="none" stroke="currentColor" d="'+d+'"/>';
      }
      const box=mini.querySelector("i");box.style.left=(100*(a-domain[0])/span)+"%";box.style.width=(100*(b-a)/span)+"%";
      $("band-legend").querySelector(".ax-key-selection").hidden=!selection;
      const rangeLabel=rangeText(a,b);
      $("range").textContent=rangeLabel;$("pan").setAttribute("aria-valuetext",rangeLabel);
      $("reset").disabled=b-a>=span-1e-8;
      $("pan").disabled=b-a>=span-1e-8;
      $("pan").value=span>b-a?100*(a-domain[0])/(span-(b-a)):0;
      const zoom=span/(b-a),preset=[1,2,4,8].find(v=>Math.abs(v-zoom)<.00001);
      $("zoom").value=preset?String(preset):"custom";
      $("zoom").querySelector('[value="custom"]').textContent=num(zoom,"×",2);
      $("minus").disabled=zoom<=1.00001;$("plus").disabled=b-a<=minimum+1e-8;
    }
    function render(){
      if(active){for(const p of panels.values())draw(p);overview();}
      for(const p of external.values())if(p.visible)draw(p);
    }
    function configure(mode,isTime,h,bar){
      active=!bar;
      for(const id of ["toolbar","tools","stack","analysis-tools"])$(id).hidden=bar;
      plot.classList.toggle("ax-gesture",!bar);
      if(bar){pause();return;}
      const axisChange=time!==isTime;
      primary=mode;time=isTime;hill=h;
      const total=time?c.totalSeconds:c.distanceM,rows=rowsFor(primary);
      domain=[0,Math.max(1,total)];
      if(primary==="hill" && rows.length>1)domain=[rows[0].x,Math.max(rows[0].x+1,rows.at(-1).x)];
      const length=domain[1]-domain[0];
      minimum=Math.min(length,Math.max(.1,length/Math.max(1,c.points.length-1)));
      for(const [key,r] of ranges)if(key.endsWith("/"+time))ranges.set(key,W.windowAt(domain,r[1]-r[0],r[0],0,minimum));
      if(axisChange || !$("from").value){$("from").value=domain[0];$("to").value=Number(domain[1].toFixed(3));}
      const unit=time?"s":"m";
      $("from-label").textContent="Von ("+unit+")";$("to-label").textContent="Bis ("+unit+")";
      $("basis").textContent="Ab Tourstart · verfügbar bis "+fmtX(time?c.totalSeconds:c.distanceM)+".";
      for(const field of [$("from"),$("to")]){field.min=0;field.max=String(time?c.totalSeconds:c.distanceM);}
      layout();render();
    }
    function changeZoom(factor){
      const [a,b]=range(main);move(main,(b-a)*factor,(a+b)/2,.5);
    }
    $("plus").onclick=()=>changeZoom(.5);$("minus").onclick=()=>changeZoom(2);
    $("reset").onclick=()=>{ranges.delete(rangeKey(main));schedule();};
    $("zoom").append(new Option("Individuell","custom"));$("zoom").lastChild.disabled=true;
    $("zoom").onchange=()=>{
      const [a,b]=range(main);move(main,(domain[1]-domain[0])/Number($("zoom").value),(a+b)/2,.5);
    };
    $("pan").oninput=()=>{const [a,b]=range(main),span=b-a;move(main,span,domain[0]+(domain[1]-domain[0]-span)*Number($("pan").value)/100,0);};
    $("linked").onchange=()=>{
      const shared="shared/"+time;
      if($("linked").checked)ranges.set(shared,ranges.get("main/"+time)??domain);
      else for(const p of allPanels()){ranges.set(rangeKey(p),ranges.get(shared)??domain);p.stamp=stamp;}
      render();
    };
    let drag=null;
    const mini=$("mini");
    const miniX=e=>domain[0]+(domain[1]-domain[0])*(e.clientX-mini.getBoundingClientRect().left)/mini.clientWidth;
    mini.onpointerdown=e=>{
      const [a,b]=range(main),v=miniX(e);drag={id:e.pointerId,span:b-a,f:v>=a&&v<=b?(v-a)/(b-a):.5};
      mini.setPointerCapture(e.pointerId);move(main,drag.span,v,drag.f);
    };
    mini.onpointermove=e=>{if(drag?.id===e.pointerId)move(main,drag.span,miniX(e),drag.f);};
    mini.onlostpointercapture=mini.onpointercancel=mini.onpointerup=()=>{drag=null;};
    function updateLayer(){onLayer?.($("layer").value,selection,$("legend"),rowsFor);}
    $("layer").onchange=updateLayer;
    function apply(a,b){
      const max=time?c.totalSeconds:c.distanceM;
      if(!finite(a)||!finite(b)||a<0||b<=a||b>max+.00051){
        $("result").textContent="Gültige Grenzen zwischen 0 und "+fmtX(max)+" wählen.";return;
      }
      b=Math.min(b,max);
      selection=time?[start+a*1000,start+b*1000]:[model.timeAt(a,"start"),model.timeAt(b,"end")];
      const s=model.summary(...selection),timed=diagnostic().timed;
      const first=W.bound(timed,selection[0],"time"),end=W.bound(timed,selection[1],"time",selection[1]===model.end);
      let rejected=0,accurate=0;
      for(let i=first;i<end;i++){
        if(timed[i].status==="rejected")rejected++;
        if(finite(timed[i].accuracyM) && timed[i].accuracyM>=0)accurate++;
      }
      const metrics=document.createElement("dl");metrics.className="ax-segment-metrics";
      const items=[["Strecke",num(s.distance,"m")],["Gesamtzeit",num(s.seconds,"s")],["In Bewegung",num(s.moving,"s")],
        ["Ø in Bewegung",num(s.speed,"km/h")],["Aufstieg",num(s.gain,"m")],["Abstieg",num(s.loss,"m")],
        ["Stopps im Abschnitt",s.stops],["Stillstand",num(s.stopped,"s")],["Pause",num(s.pause,"s")],
        ["GPS-Lücke",num(s.gap,"s")],["Ungeklärte Zeit",num(s.unknown,"s")]];
      for(const [label,value] of items){
        const cell=document.createElement("div"),name=document.createElement("dt"),measure=document.createElement("dd");
        name.textContent=label;measure.textContent=value;cell.append(name,measure);metrics.append(cell);
      }
      const quality=document.createElement("p");quality.className="small-note";
      quality.textContent=(end-first)+" Messpunkte im Abschnitt · "+rejected+" verworfen · "+accurate+" mit Genauigkeitsangabe.";
      $("result").replaceChildren(metrics,quality);
      updateLayer();schedule();
    }
    $("apply").onclick=()=>apply($("from").valueAsNumber,$("to").valueAsNumber);
    $("visible").onclick=()=>{const [a,b]=range(main);$("from").value=a;$("to").value=b;apply(a,b);};
    $("clear").onclick=()=>{selection=null;$("result").textContent="";updateLayer();schedule();};
    function pause(){if(playing)cancelAnimationFrame(playing);playing=0;last=0;$("play").textContent="Abspielen";}
    function seek(t){
      stamp=Math.max(start,Math.min(model.end,t));main.stamp=stamp;
      const {row,state}=window.VELOXDiagnostics.atTime(diagnostic(),stamp);
      const missing=!row || stamp!==row.time && !["moving","stopped","short-step","slow-step","sensor-still"].includes(state);
      onMap(missing?null:row);inspect(stamp,state);
      const x=xAt(stamp),[a,b]=range(main);
      if(x>=domain[0] && x<=domain[1] && (x<a || x>b))move(main,b-a,x,.5);
      for(const p of allPanels()){
        if(p.config && !p.visible || p!==main && !$("linked").checked)continue;
        if(missing)p.chart?.hide(false);else cursor(p,stamp);
      }
    }
    function tick(now){
      if(!last)last=now;
      if(now-last>=100){seek((stamp??start)+(now-last)*Number($("rate").value));last=now;}
      if(stamp>=model.end)pause();else playing=requestAnimationFrame(tick);
    }
    $("clock").max=c.totalSeconds;
    $("clock").oninput=()=>{pause();seek(start+1000*Number($("clock").value));};
    $("play").disabled=c.totalSeconds<=0;
    $("play").onclick=()=>{
      if(playing){pause();return;}
      if(stamp==null||stamp>=model.end)seek(start);
      $("play").textContent="Pause";playing=requestAnimationFrame(tick);
    };
    $("inspector").ontoggle=()=>{
      if(!$("inspector").open){pause();return;}
      inspect(stamp??start);
      if(eventsBuilt)return;eventsBuilt=true;
      const events=detail.hills.filter(h=>h.direction===1).map(h=>[h.startMs,"Anstieg · "+num(h.gainM,"m")]);
      for(const s of detail.stops)events.push([s.startMs,"Stopp · "+num(s.durationS,"s")]);
      for(const r of diagnostic().timed)if(["gap","speed","jump","speed-unconfirmed","vertical-conflict","uncertain-return"].includes(r.reason))
        events.push([r.time,words(r.reason)+(r.gapS?" · "+num(r.gapS,"s"):"")]);
      for(const [t,label] of events.sort((a,b)=>a[0]-b[0]))$("event").add(new Option(num((t-start)/1000,"s")+" · "+label,String(t)));
    };
    $("event").onchange=()=>{if($("event").value){pause();seek(Number($("event").value));}};
    function fullscreen(value){
      host.classList.toggle("ax-fullscreen",value);$("full").textContent=value?"Vollbild schließen":"Vollbild";
      $("full").setAttribute("aria-pressed",String(value));schedule();
    }
    $("full").onclick=()=>fullscreen(!host.classList.contains("ax-fullscreen"));
    const escape=e=>{
      if(!host.classList.contains("ax-fullscreen"))return;
      if(e.key==="Escape"){fullscreen(false);$("full").focus();return;}
      if(e.key!=="Tab")return;
      const controls=[...host.querySelectorAll("button:not(:disabled), select:not(:disabled), input:not(:disabled), summary, [tabindex='0']")].filter(el=>el.getClientRects().length);
      const first=controls[0],last=controls.at(-1);
      if(e.shiftKey && document.activeElement===first){e.preventDefault();last?.focus();}
      if(!e.shiftKey && document.activeElement===last){e.preventDefault();first?.focus();}
    };
    const visibility=()=>{if(document.hidden)pause();};
    document.addEventListener("keydown",escape);document.addEventListener("visibilitychange",visibility);
    const resize=new ResizeObserver(()=>{if(host.clientWidth!==resizeWidth){resizeWidth=host.clientWidth;schedule();}});
    resize.observe(mini);sources();plot.classList.add("ax-gesture");
    const visible=new IntersectionObserver(entries=>{
      for(const entry of entries){
        const p=external.get(entry.target.id);if(!p)continue;
        p.visible=entry.isIntersecting;if(p.visible)schedule();
      }
    },{rootMargin:"80px"});
    function register(kind,box,config){
      if(!box)return false;
      const p={kind,box,config,key:box.id,visible:false};
      external.set(box.id,p);box.classList.add("ax-gesture");attach(p);visible.observe(box);
      // Reserve the chart's height until its first visible frame.
      box.style.minHeight=config.height+"px";return true;
    }
    return {configure,register,seek(t){pause();seek(t);},dispose(){
      pause();cancelAnimationFrame(frame);active=false;resize.disconnect();visible.disconnect();
      document.removeEventListener("keydown",escape);document.removeEventListener("visibilitychange",visibility);host.classList.remove("ax-fullscreen");
    }};
  }
  function comparison(host,columns){
    if(!host.querySelector("table"))return;
    const parent=host.closest("details"),details=document.createElement(parent?"section":"details");
    details.innerHTML='<summary>Tourenprofile vergleichen</summary><div class="analytics-controls"><label>Achse<select><option value="distance">Distanz ab Start (km)</option><option value="time">Zeit ab Start (min)</option></select></label><label>Messwert<select><option value="speed">Fahrtempo (km/h)</option><option value="height">Höhe (m)</option><option value="grade">Steigung (%)</option></select></label></div><div class="ax-actions"><button>Vergrößern</button><button>Gesamtansicht</button></div><div class="ax-comparison"></div>';
    if(parent)details.querySelector("summary").remove();
    host.append(details);
    const disclosure=parent??details;
    const [axis,metric]=details.querySelectorAll("select"),[plus,reset]=details.querySelectorAll("button");
    const box=details.querySelector(".ax-comparison"),panes=[];
    let full=[0,1],range=full,minSpan=1,yMin=0,yMax=1,frame=0;
    function move(width,anchor,f){range=W.windowAt(full,width,anchor,f,minSpan);schedule();}
    function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(details.isConnected && disclosure.open)draw();});}
    function draw(){
      for(const pane of panes){
        const {box,rows}=pane,kind=metric.value,[title,unit,color]=meta[kind],time=axis.value==="time";
        const slice=rows.slice(W.bound(rows,range[0]),W.bound(rows,range[1],"x",true));
        pane.chart=C.profileChart(box,{validRows:true,rows:slice,xMin:range[0],xMax:range[1],yMin,yMax,axisScale:time?60:1000,axisUnit:time?"min":"km",
          yTitle:title+" · "+unit,unit,colorAt:()=>color,keepSelection:true,managedPointers:true,
          tooltip:r=>[[title,num(r.y,unit)],[time?"Zeit":"Distanz",time?num(r.x,"s"):num(r.x,"m")]],
          onHover:r=>{if(!r)return;for(const p of panes)if(p!==pane){
            const rs=p.chart?.rows;if(!rs?.length)continue;
            const i=W.bound(rs,r.x),a=rs[Math.max(0,i-1)],b=rs[i];
            if(b && (b.x===r.x || (a.x<=r.x && a.segment===b.segment)))p.chart.showAt(C.nearestIndex(rs,r.x),false,false);else p.chart.hide(false);
          }}});
      }
    }
    function prepare(){
      box.replaceChildren();panes.length=0;let extent=1,count=1;
      yMin=Infinity;yMax=-Infinity;
      for(const {ride,calc} of columns){
        const c=calc.engine,origin=ride.startedAt??c.points[0]?.t,time=axis.value==="time";
        const rows=A.profile(c,metric.value).map(r=>({...r,x:time?(r.time-origin)/1000:r.distanceM})).filter(r=>finite(r.x)&&finite(r.y)).sort((a,b)=>a.x-b.x);
        for(const r of rows){yMin=Math.min(yMin,r.y);yMax=Math.max(yMax,r.y);}
        count=Math.max(count,rows.length);extent=Math.max(extent,time?c.totalSeconds:c.distanceM);
        const title=document.createElement("h4"),plot=document.createElement("div");title.textContent=ride.name||"Tour";plot.className="vx-plot ax-gesture";box.append(title,plot);
        const pane={box:plot,rows};panes.push(pane);
        W.attach(plot,{enabled:()=>disclosure.open,range:()=>range,move,reset:()=>{range=full;schedule();},pick:f=>{
          const rs=pane.chart?.rows;if(rs?.length)pane.chart.showAt(C.nearestIndex(rs,range[0]+f*(range[1]-range[0])),true);
        }});
      }
      full=[0,extent];range=full;minSpan=extent/Math.max(1,count-1);draw();
    }
    plus.onclick=()=>move((range[1]-range[0])/2,(range[0]+range[1])/2,.5);
    reset.onclick=()=>{range=full;draw();};
    disclosure.ontoggle=()=>{if(details.isConnected && disclosure.open)prepare();};
    if(disclosure.open)prepare();
    axis.onchange=metric.onchange=prepare;
  }
  window.VELOXInteractive={mount,comparison};
})();
