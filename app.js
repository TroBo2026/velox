/* VELOX 0.20.0 — local-first cycling tracker */
(() => {
  "use strict";
  if(!window.VELOXCore||!window.VELOXCharts){
    const toast=document.getElementById("toast");
    if(toast){toast.textContent="VELOX konnte nicht vollständig geladen werden. Bitte die Seite neu laden.";toast.classList.add("show");}
    return;
  }
  const DB_NAME = "velox-local";
  const DB_VERSION = window.VELOXStorage.version;
  const STORE = "rides";
  const APP_VERSION = "0.20.0";
  const Core = window.VELOXCore;
  const Charts = window.VELOXCharts;
  const $ = (id) => document.getElementById(id);
  let db;
  let currentPage = "home";
  let activeRide = null;
  let watchId = null;
  let watchGeneration = 0;
  let timerId = null;
  let liveMetricsCache = null;
  let liveMetricsRideId = null;
  let liveCalcAt = 0;
  let liveDirty = false;
  let liveDrawAt = 0;
  let liveMap = null;
  let liveLines = [];
  let liveMarker = null;
  let followLive = true;
  let detailMap = null;
  let detailHoverMarker = null;
  let detailRows = [];
  let lastDetailRide = null;
  let localDetailId=null;
  let detailSegments = [];
  let offlineProjection = null;
  let selectedSpeedRow = null;
  let leafletLoadPromise = null;
  let personalMap = null;
  let personalLines = new Map();
  let personalRidesCache = [];
  let personalHeatLayer = null;
  let wrappedMapSelection=null;
  let personalHeatVisible = false;
  const personalVisibility = new Map();
  const routeColor = "#3d5ded";
  const mapColors = [routeColor,"#a85512","#9836b3","#bd354e","#16746a","#71631c","#1680ac","#a34269"];
  let toastTimer = null;
  let saveQueue = Promise.resolve();
  let wakeLock = null;
  let pointsSincePersist = 0;
  let lastPersistAt = 0;
  const calcCache = new Map();
  let dopplerSeen = false;

  const fmt = (n, digits=1) => Number(n || 0).toLocaleString("de-DE",{minimumFractionDigits:digits,maximumFractionDigits:digits});
  const fmtTime = (seconds) => {
    const s=Math.max(0,Math.floor(seconds||0)),h=Math.floor(s/3600),m=Math.floor((s%3600)/60),r=s%60;
    return [h,m,r].map(v=>String(v).padStart(2,"0")).join(":");
  };
  const haversine = Core.haversine;
  const validRidePoint = Core.validPoint;
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  const showToast = (msg) => {
    const el=$("toast");el.textContent=msg;el.classList.add("show");
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3200);
  };
  function lastValid(points){
    for(let i=points.length-1;i>=0;i--)if(validRidePoint(points[i]))return points[i];
    return null;
  }

  /* ---------- Dialoge (ersetzen prompt/confirm/alert) ---------- */
  function openSheet({title,body,actions}){
    return new Promise(resolve=>{
      const dlg=document.createElement("dialog");
      dlg.className="vx-sheet";
      dlg.innerHTML='<form method="dialog"><h3>'+escapeHtml(title)+'</h3><div class="vx-sheet-body">'+body+'</div><div class="vx-sheet-actions">'+
        actions.map(a=>'<button type="submit" value="'+a.id+'" class="'+(a.primary?"primary-button":"secondary-button")+'"'+(a.skip?" formnovalidate":"")+'>'+escapeHtml(a.label)+'</button>').join("")+'</div></form>';
      document.body.appendChild(dlg);
      dlg.addEventListener("close",()=>{
        const values={};
        try{new FormData(dlg.querySelector("form")).forEach((v,k)=>{values[k]=v;});}catch{}
        const action=dlg.returnValue||"cancel";
        dlg.remove();resolve({action,values});
      });
      if(typeof dlg.showModal==="function")dlg.showModal();else dlg.setAttribute("open","");
    });
  }

  /* ---------- Datenbank ---------- */
  function openDB(){
    return new Promise((resolve,reject)=>{
      if(!("indexedDB" in window)){reject(new Error("Dieser Browser unterstützt keine lokale Datenbank."));return;}
      const req=indexedDB.open(DB_NAME,DB_VERSION);
      req.onupgradeneeded=()=>window.VELOXStorage.upgrade(req.result);
      req.onblocked=()=>showToast("Bitte ältere VELOX-Tabs schließen, damit das Archiv geöffnet werden kann.");
      req.onsuccess=()=>{const database=req.result;database.onversionchange=()=>database.close();resolve(database);};req.onerror=()=>reject(req.error);
    });
  }
  function dbRequest(mode,action,value){
    return new Promise((resolve,reject)=>{
      const dirty=action==="delete" || action==="clear" || (action==="put" && value.status==="completed");
      const tx=db.transaction(dirty?[STORE,"explorer"]:STORE,mode),store=tx.objectStore(STORE);
      if(dirty)window.VELOXStorage.changed(tx,action==="delete" || action==="clear");
      let req,result,settled=false;
      if(action==="all")req=store.getAll();
      if(action==="get")req=store.get(value);
      if(action==="put")req=store.put(value);
      if(action==="add")req=store.add(value);
      if(action==="delete" || action==="clear"){
        req=action==="clear"?store.getAll():store.get(value);
        req.onsuccess=()=>{
          const records=action==="clear"?req.result:[req.result];
          if(records.some(r=>r && (r.status==="recording" || r.status==="paused"))){
            fail(new Error("Beende zuerst die aktive Tour."));tx.abort();return;
          }
          if(action==="clear"){window.VELOXStorage.eraseAnnual(tx);store.clear();}
          else if(req.result){window.VELOXStorage.eraseAnnual(tx,req.result.startedAt);store.delete(value);}
        };
      }
      const fail=error=>{if(!settled){settled=true;reject(error||new Error("IndexedDB-Transaktion fehlgeschlagen."));}};
      if(!req.onsuccess)req.onsuccess=()=>{result=req.result;};
      req.onerror=()=>fail(req.error);
      tx.oncomplete=()=>{if(!settled){settled=true;if(dirty)window.VELOXExplorerView?.changed();resolve(result);}};
      tx.onerror=()=>fail(tx.error);
      tx.onabort=()=>fail(tx.error||new Error("IndexedDB-Transaktion abgebrochen."));
    });
  }
  // Compare and write in a single transaction. A stale tab cannot resurrect a
  // deleted ride or replace an edit made after the preview was opened.
  function editArchivedRide(expected, changes) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction([STORE,"explorer"],"readwrite"), store=tx.objectStore(STORE);
      let conflict=false;
      const read=store.get(expected.id);
      read.onsuccess=()=>{
        if(!read.result || JSON.stringify(read.result)!==JSON.stringify(expected)){
          conflict=true;
          tx.abort();
          return;
        }
        window.VELOXStorage.changed(tx,true);
        store.put({...read.result,...changes});
      };
      tx.oncomplete=()=>{window.VELOXExplorerView?.changed();resolve();};
      tx.onabort=()=>reject(new Error(conflict?"Die Fahrt wurde zwischenzeitlich geändert oder gelöscht.":"Änderung konnte nicht gespeichert werden."));
      // onabort reports the final outcome, including errors from the derived store.
    });
  }
  function dbAddMany(records){
    return new Promise((resolve,reject)=>{
      if(!records.length){resolve();return;}
      const tx=db.transaction([STORE,"explorer"],"readwrite"),store=tx.objectStore(STORE);
      window.VELOXStorage.changed(tx,false);
      records.forEach(record=>store.add(record));
      tx.oncomplete=()=>{window.VELOXExplorerView?.changed();resolve();};
      tx.onerror=()=>reject(tx.error||new Error("Import-Transaktion fehlgeschlagen."));
      tx.onabort=()=>reject(tx.error||new Error("Import-Transaktion abgebrochen."));
    });
  }
  function persistActiveRide(){
    if(!db||!activeRide)return Promise.resolve();
    const ride=activeRide, pending=pointsSincePersist;
    pointsSincePersist=0;lastPersistAt=Date.now();
    const snapshot=JSON.parse(JSON.stringify(ride));
    saveQueue=saveQueue.catch(()=>{}).then(()=>dbRequest("readwrite","put",snapshot)).catch(error=>{
      if(activeRide===ride)pointsSincePersist=Math.max(pointsSincePersist,pending);
      throw error;
    });
    return saveQueue;
  }
  // Legacy-Laufdatensätze bleiben lokal erhalten, werden aber nicht mehr in VELOX angezeigt.
  const allRides=async()=>((await dbRequest("readonly","all"))||[]).filter(ride=>ride?.activityType!=="running").sort((a,b)=>b.startedAt-a.startedAt);
  const activeSeconds=(ride)=>Math.max(0,((ride.endedAt||Date.now())-ride.startedAt-(ride.pausedMs||0)-(ride.status==="paused"?Date.now()-(ride.pauseStarted||Date.now()):0))/1000);

  /* ---------- Berechnung: dünner Wrapper um den gemeinsamen Kern (ride-core.js) ---------- */
  function speedZoneStats(intervals){
    const zones=[{key:"slow",label:"Unter 15 km/h",seconds:0},{key:"medium",label:"15–25 km/h",seconds:0},{key:"fast",label:"Über 25 km/h",seconds:0}];
    intervals.forEach(item=>{const zone=item.speedKmh<15?zones[0]:item.speedKmh<=25?zones[1]:zones[2];zone.seconds+=item.durationS;});
    const total=zones.reduce((sum,zone)=>sum+zone.seconds,0);
    zones.forEach(zone=>zone.percent=total?zone.seconds/total*100:0);return zones;
  }
  function computeRide(ride){
    const engine=Core.calcRide(ride,{
      now:ride===activeRide?Date.now():undefined
    });
    const c={...engine,engine};
    c.speedZones=speedZoneStats(c.intervals);
    c.movingRatio=c.movingRatio===null?0:c.movingRatio*100;
    c.medianSpeed=c.medianSpeed||0;
    const t=c.gradeTerrain,total=c.gradeDistanceM;
    c.gradeDistribution=[{key:"uphill",label:"Anstieg",distanceM:t.uphill},{key:"flat",label:"Flach",distanceM:t.flat},{key:"downhill",label:"Gefälle",distanceM:t.downhill}]
      .map(item=>({...item,percent:total?item.distanceM/total*100:0}));
    return c;
  }
  function calcRide(ride){
    if(ride===activeRide)return computeRide(ride);
    const key=[Core.versionOf(ride),ride.analysisRevision,ride.points?.length,ride.endedAt,ride.pausedMs,ride.status].join("|"),hit=calcCache.get(ride.id);
    if(hit&&hit.key===key)return hit.value;
    const value=computeRide(ride);
    if(calcCache.size>400)calcCache.clear();
    calcCache.set(ride.id,{key,value});
    return value;
  }
  function currentGrade(c){
    const items=c.gradeSeries;
    if(!items.length)return null;
    const last=items[items.length-1];
    return Date.now()-last.time>90000?null:last.grade;
  }

  /* ---------- Wrapped ---------- */
  function wrappedDate(ride){return new Date(ride.startedAt).toLocaleDateString("de-DE",{day:"2-digit",month:"long",year:"numeric"});}
  function wrappedRecord(label,entry,value){
    if(!entry)return "";
    return '<article class="wrapped-record"><span>'+label+'</span><strong>'+value+'</strong><small>'+escapeHtml(entry.ride.name||"Fahrradtour")+'</small><small>'+wrappedDate(entry.ride)+'</small></article>';
  }
  function wrappedBar(label,percent,value,key){
    const width=Math.max(0,Math.min(100,Number(percent)||0));
    return '<div class="wrapped-bar-row"><div><span>'+label+'</span><strong>'+value+'</strong></div><div class="wrapped-bar-track"><i class="wrapped-bar-'+key+'" style="width:'+width.toFixed(2)+'%"></i></div></div>';
  }
  function metric(label,value){return '<article class="metric-card"><span>'+label+'</span><strong>'+value+'</strong></article>';}
  function renderRideBreakdowns(c){
    const terrain=c.gradeSamples?(c.gradeDistribution||[]).map(x=>wrappedBar(x.label,x.percent,fmt(x.distanceM/1000,2)+" km",x.key)).join(""):"";
    const speed=c.movingSeconds?(c.speedZones||[]).map(x=>wrappedBar(x.label,x.percent,fmtTime(x.seconds),x.key)).join(""):"";
    return '<div class="panel wrapped-breakdown"><span class="eyebrow">GELÄNDE</span><h3>Steigungsverteilung</h3>'+
      (terrain||'<p class="small-note">Keine auswertbaren GPS-Höhenabschnitte.</p>')+
      '<p class="small-note">Anstieg ab +1,5 %, Gefälle unter −1,5 %; Steigung über mindestens 50 m Strecke aus geglätteten Höhenwerten.</p>'+
      '<span class="eyebrow">FAHRTEMPO</span><h3>Geschwindigkeitszonen</h3>'+
      (speed||'<p class="small-note">Keine gültigen Bewegungsintervalle.</p>')+
      '<p class="small-note">Zeitanteile aus den gleichen GPS-Intervallen wie Distanz und Bewegungszeit.</p></div>';
  }
  function renderWrapped(rides){
    const host=$("wrappedContent");if(!host)return;
    if(!rides.length){host.innerHTML='<div class="empty-state">Noch keine gespeicherten Fahrradtouren. Nach deiner ersten Tour erstellt VELOX hier automatisch deinen persönlichen Wrapped-Rückblick.</div>';return;}
    const entries=rides.map(ride=>({ride,calc:calcRide(ride)}));
    const terrain={uphill:0,flat:0,downhill:0},speed=[0,0,0];
    entries.forEach(({calc})=>{(calc.gradeDistribution||[]).forEach(x=>terrain[x.key]+=x.distanceM);(calc.speedZones||[]).forEach((x,i)=>speed[i]+=x.seconds);});
    const terrainTotal=terrain.uphill+terrain.flat+terrain.downhill,speedTotal=speed.reduce((sum,x)=>sum+x,0);
    const vamEntries=entries.filter(x=>x.calc.climbPerHour!==null),vamMovingSeconds=vamEntries.reduce((sum,x)=>sum+x.calc.movingSeconds,0),vamGain=vamEntries.reduce((sum,x)=>sum+x.calc.elevationGain,0);
    const pick=(get,valid=()=>true)=>entries.filter(x=>valid(x.calc)).reduce((best,x)=>!best||get(x.calc)>get(best.calc)?x:best,null);
    const longest=pick(c=>c.distanceM,c=>c.distanceM>0),mostClimb=pick(c=>c.elevationGain,c=>c.elevationProfile.validCount>=2);
    const fastestAvg=pick(c=>c.averageSpeed,c=>c.movingSeconds>0),topSpeed=pick(c=>c.maxSpeed,c=>c.maxSpeed>0);
    const longestTime=pick(c=>c.movingSeconds,c=>c.movingSeconds>0),highPoint=pick(c=>c.elevationMax,c=>c.elevationMax!==null),bestVam=pick(c=>c.climbPerHour,c=>c.movingSeconds>0&&c.elevationGain>0);
    const climb=entries.filter(x=>x.calc.longestClimb).reduce((best,x)=>!best||x.calc.longestClimb.distanceM>best.calc.longestClimb.distanceM?x:best,null);
    const fastestKm=entries.filter(x=>x.calc.fastestKilometerSeconds!==null).reduce((best,x)=>!best||x.calc.fastestKilometerSeconds<best.calc.fastestKilometerSeconds?x:best,null);
    const records=[
      wrappedRecord("Längste Fahrradtour",longest,fmt((longest?.calc.distanceM||0)/1000,2)+" km"),
      wrappedRecord("Meiste Höhenmeter bei einer Tour",mostClimb,"+"+Math.round(mostClimb?.calc.elevationGain||0)+" m"),
      wrappedRecord("Längster zusammenhängender Anstieg",climb,climb?fmt(climb.calc.longestClimb.distanceM/1000,2)+" km · +"+Math.round(climb.calc.longestClimb.gainM)+" m · "+fmt(climb.calc.longestClimb.averageGrade)+" %":""),
      wrappedRecord("Höchste Durchschnittsgeschwindigkeit",fastestAvg,fastestAvg?fmt(fastestAvg.calc.averageSpeed)+" km/h":""),
      wrappedRecord("Höchstes Intervalltempo",topSpeed,topSpeed?fmt(topSpeed.calc.maxSpeed)+" km/h":""),
      wrappedRecord("Längste Bewegungszeit",longestTime,fmtTime(longestTime?.calc.movingSeconds||0)),
      wrappedRecord("Höchster aufgezeichneter Punkt",highPoint,highPoint?Math.round(highPoint.calc.elevationMax)+" m":""),
      wrappedRecord("Schnellster voller Kilometer",fastestKm,fastestKm?fmtTime(fastestKm.calc.fastestKilometerSeconds):""),
      wrappedRecord("Höhengewinn je Bewegungsstunde",bestVam,Math.round(bestVam?.calc.climbPerHour||0)+" m/h")
    ].filter(Boolean).join("");
    const terrainBars=terrainTotal?[
      wrappedBar("Anstieg",terrain.uphill/terrainTotal*100,fmt(terrain.uphill/1000,1)+" km","uphill"),
      wrappedBar("Flach",terrain.flat/terrainTotal*100,fmt(terrain.flat/1000,1)+" km","flat"),
      wrappedBar("Gefälle",terrain.downhill/terrainTotal*100,fmt(terrain.downhill/1000,1)+" km","downhill")
    ].join(""):'<p class="small-note">Keine auswertbaren GPS-Höhenabschnitte.</p>';
    const speedBars=speedTotal?speed.map((seconds,i)=>wrappedBar(["Unter 15 km/h","15–25 km/h","Über 25 km/h"][i],seconds/speedTotal*100,fmtTime(seconds),["slow","medium","fast"][i])).join(""):'<p class="small-note">Keine gültigen Bewegungsintervalle für die Tempoverteilung.</p>';
    host.innerHTML='<section class="wrapped-hero"><span class="eyebrow">DEIN VELOX WRAPPED</span><h2>Deine Kilometer. Deine Höhenmeter. Deine Geschichte.</h2>'+
      '<div class="wrapped-story-grid"><div><span>Deine längste Tour</span><strong>'+(longest?fmt(longest.calc.distanceM/1000,2)+" km":"Noch keine auswertbare Strecke")+'</strong></div><div><span>Dein schnellster voller Kilometer</span><strong>'+(fastestKm?fmtTime(fastestKm.calc.fastestKilometerSeconds):"Noch nicht ermittelt")+'</strong></div><div><span>Dein längster Anstieg</span><strong>'+(climb?fmt(climb.calc.longestClimb.distanceM/1000,2)+" km · +"+Math.round(climb.calc.longestClimb.gainM)+" m":"Noch kein zusammenhängender Anstieg")+'</strong></div></div>'+
      '<p class="wrapped-hero-note">Jede Zahl entsteht neu aus deinem lokalen Fahrradtourenarchiv. Tempo und Distanz nutzen akzeptierte GPS-Abschnitte; fehlende oder unplausible Messpunkte werden nicht künstlich ergänzt.</p></section>'+
      '<div class="metric-grid wrapped-kpis">'+metric("Höhengewinn je Bewegungsstunde",vamMovingSeconds?Math.round(vamGain/(vamMovingSeconds/3600))+" m/h":"–")+'</div>'+
      '<section class="panel wrapped-panel"><span class="eyebrow">DEINE BESTLEISTUNGEN</span><h3>Persönliche Rekorde</h3><div class="wrapped-record-grid">'+(records||'<p class="small-note">Noch keine Rekorde berechenbar.</p>')+'</div></section>'+
      '<section class="panel wrapped-panel"><span class="eyebrow">DEIN GELÄNDEPROFIL</span><h3>Gelände-Verteilung</h3>'+terrainBars+'<p class="wrapped-context">'+(terrainTotal?fmt(terrainTotal/1000,2)+' km auswertbare Steigungsabschnitte bilden die Grundlage dieser Verteilung.':'Für diese Verteilung liegen keine ausreichend verlässlichen Höhenabschnitte vor.')+'</p><h3>Geschwindigkeitszonen</h3>'+speedBars+'<p class="wrapped-context">'+(speedTotal?fmtTime(speedTotal)+' erkannte Bewegungszeit bilden die Grundlage der Tempoanteile.':'Für die Tempoverteilung liegen keine gültigen Bewegungsintervalle vor.')+'</p><p class="wrapped-context">„Höhengewinn je Bewegungsstunde“ teilt den gesamten Aufstieg durch die Bewegungszeit und nutzt nur Touren mit auswertbarem Höhenverlauf.</p></section>'+
      '<p class="wrapped-refresh-note">Dein Rückblick wird beim Öffnen und nach jeder gespeicherten oder importierten Fahrradtour frisch aus dem lokalen Archiv berechnet.</p>';
  }
  /* ---------- Navigation, Karten ---------- */
  let diagnosticParent="settings";
  let archiveLimit=40;
  function setPage(page,parent){
    if(currentPage==="wrapped"&&page!=="wrapped")window.VELOXYearView.leave();
    if(currentPage==="detail" && page!=="detail")window.VELOXAnalyticsView?.leave();
    if(currentPage==="diagnostics"&&page!=="diagnostics")window.VELOXDiagView.leave();
    if(currentPage==="explorer" && page!=="explorer")window.VELOXExplorerView.leave();
    if(currentPage==="explorer" && page!=="explorer" && wrappedMapSelection){
      wrappedMapSelection=null;$("mapDateFilter").value="all";$("personalBase").open=false;
      $("wrappedMapOption")?.remove();
    }
    currentPage=page;
    document.querySelectorAll(".page").forEach(el=>el.classList.toggle("active",el.id==="page-"+page));
    const navPage=({wrapped:"home",stats:parent||"home",detail:"rides",diagnostics:diagnosticParent})[page]||page;
    document.querySelectorAll(".nav-item").forEach(el=>{
      const selected=el.dataset.page===navPage;
      el.classList.toggle("selected",selected);
      if(selected)el.setAttribute("aria-current","page");else el.removeAttribute("aria-current");
    });
    const heading=$("page-"+page).querySelector("h1");
    if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
    if(page==="home"||page==="rides"||page==="stats"||page==="wrapped")refresh();
    if(page==="explorer")window.VELOXExplorerView.open(id=>{localDetailId=id;openDetail(id);});
    if(page==="settings" && $("diagnosticTools").open)refresh();
    if(page==="track"){ensureTrackMap();setTimeout(()=>{if(liveMap)liveMap.invalidateSize();},180);}
    if(page==="explorer" && $("personalBase")?.open)setTimeout(()=>renderPersonalMap(),180);
    window.scrollTo({top:0,behavior:"instant"});
  }
  document.addEventListener("click",e=>{
    const nav=e.target.closest("[data-page]");
    if(nav){e.preventDefault();setPage(nav.dataset.page);}
  });
  function renderOfflineRoute(elementId,segments){
    const host=$(elementId);if(!host)return;
    const all=segments.flat();
    if(!all.length){
      host.innerHTML='<div class="offline-map-empty">'+(elementId==="liveMap"?"GPS wird gesucht.":"Keine zusammenhängenden GPS-Punkte vorhanden.")+'</div>';
      return;
    }
    let minLat=Infinity,maxLat=-Infinity,minLon=Infinity,maxLon=-Infinity;
    all.forEach(p=>{minLat=Math.min(minLat,p.lat);maxLat=Math.max(maxLat,p.lat);minLon=Math.min(minLon,p.lon);maxLon=Math.max(maxLon,p.lon);});
    const latSpan=Math.max(0.00005,maxLat-minLat),lonSpan=Math.max(0.00005,maxLon-minLon);
    const pad=24,width=640,height=320,innerW=width-pad*2,innerH=height-pad*2;
    const cos=Math.max(.15,Math.cos(((minLat+maxLat)/2)*Math.PI/180));
    const ratio=lonSpan*cos/latSpan;
    let plotW=innerW,plotH=innerH;
    if(ratio>innerW/innerH)plotH=innerW/ratio;else plotW=innerH*ratio;
    const offsetX=pad+(innerW-plotW)/2,offsetY=pad+(innerH-plotH)/2;
    const project=p=>[offsetX+((p.lon-minLon)/lonSpan)*plotW,offsetY+(1-(p.lat-minLat)/latSpan)*plotH];
    const grid=[];
    for(let i=1;i<5;i++){
      const x=pad+innerW*i/5,y=pad+innerH*i/5;
      grid.push('<line x1="'+x+'" y1="'+pad+'" x2="'+x+'" y2="'+(height-pad)+'"/><line x1="'+pad+'" y1="'+y+'" x2="'+(width-pad)+'" y2="'+y+'"/>');
    }
    const paths=segments.map(segment=>segment.length>1?'<polyline points="'+segment.map(p=>project(p).join(",")).join(" ")+'"/>':"").join("");
    const a=project(all[0]),b=project(all[all.length-1]);
    host.innerHTML='<div class="offline-map-wrap"><svg class="offline-route-svg" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="Offline-Streckenansicht der aufgezeichneten GPS-Route">'+
      '<g class="offline-map-grid">'+grid.join("")+'</g><g class="offline-route-outline">'+paths+'</g><g class="offline-route-lines">'+paths+'</g>'+
      '<circle class="offline-route-start" cx="'+a[0]+'" cy="'+a[1]+'" r="7"/><circle class="offline-route-end" cx="'+b[0]+'" cy="'+b[1]+'" r="7"/>'+
      (elementId==="detailMap"?'<circle class="offline-selection" visibility="hidden" r="10"/>':"")+'</svg>'+
      '<span class="offline-map-caption">Offline-Streckenansicht · '+all.length+' GPS-Punkte</span></div>';
    return project;
  }
  function addRouteLine(map,coords,color=routeColor){
    const outline=L.polyline(coords,{color:"#fff",weight:9,interactive:false}).addTo(map);
    const line=L.polyline(coords,{color,weight:5,interactive:false}).addTo(map);
    return [outline,line];
  }
  function initMap(elementId,center=[51.05,13.74],options={}){
    if(!window.L)return null;
    const host=$(elementId);if(!host)return null;
    host.innerHTML="";
    const map=L.map(host,{zoomControl:true,attributionControl:true,...options}).setView(center,13);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
    return map;
  }
  function setFollow(value){
    followLive=!!value;
    const button=$("mapFollow");
    if(button){button.classList.toggle("active",followLive);button.setAttribute("aria-pressed",String(followLive));button.textContent=followLive?"Folgen: an":"Folgen: aus";}
  }
  function attachLiveMap(){
    if(liveMap&&!liveMap.__veloxFollow){liveMap.__veloxFollow=true;liveMap.on("dragstart",()=>setFollow(false));}
  }
  function drawLive(points,force=false){
    if(!navigator.onLine&&liveMap){liveMap.remove();liveMap=null;liveLines=[];liveMarker=null;}
    const now=Date.now(),redraw=force||now-liveDrawAt>=3000;
    if(!liveMap){if(redraw){liveDrawAt=now;renderOfflineRoute("liveMap",validRouteSegments(points,Core.ridePauses(activeRide)));}return;}
    if(redraw){
      liveDrawAt=now;
      liveLines.forEach(line=>liveMap.removeLayer(line));
      liveLines=[];
      validRouteSegments(points,Core.ridePauses(activeRide)).forEach(segment=>{
        const coords=segment.map(point=>[point.lat,point.lon]);
        if(coords.length>1)liveLines.push(...addRouteLine(liveMap,coords));
      });
    }
    const last=lastValid(points);
    if(last){
      const coordinate=[last.lat,last.lon];
      if(liveMarker)liveMarker.setLatLng(coordinate);
      else liveMarker=L.circleMarker(coordinate,{radius:7,color:"#fff",weight:3,fillColor:routeColor,fillOpacity:1}).addTo(liveMap);
      if(followLive)liveMap.setView(coordinate,Math.max(liveMap.getZoom(),15),{animate:false});
    }
  }
  function ensureLeaflet(){
    if(window.L)return Promise.resolve(true);
    if(leafletLoadPromise)return leafletLoadPromise;
    leafletLoadPromise=new Promise(resolve=>{
      let css=document.querySelector('link[data-velox-leaflet]');
      if(!css){css=document.createElement("link");css.rel="stylesheet";css.href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";css.dataset.veloxLeaflet="true";document.head.appendChild(css);}
      const script=document.createElement("script");
      script.src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.onload=()=>resolve(!!window.L);
      script.onerror=()=>resolve(false);
      document.head.appendChild(script);
    }).finally(()=>{if(!window.L)leafletLoadPromise=null;});
    return leafletLoadPromise;
  }
  async function ensureTrackMap(){
    const points=activeRide&&Array.isArray(activeRide.points)?activeRide.points:[];
    if(!navigator.onLine){if(!liveMap)renderOfflineRoute("liveMap",validRouteSegments(points,Core.ridePauses(activeRide)));return;}
    const loaded=await ensureLeaflet();
    if(!loaded){if(!liveMap)renderOfflineRoute("liveMap",validRouteSegments(points,Core.ridePauses(activeRide)));return;}
    if(!liveMap){
      const last=lastValid(points);
      liveMap=initMap("liveMap",last?[last.lat,last.lon]:[51.05,13.74]);
    }
    if(liveMap){attachLiveMap();liveLines=[];liveMarker=null;drawLive(points,true);setTimeout(()=>liveMap&&liveMap.invalidateSize(),100);}
  }
  // Dieselben bewerteten Intervalle wie im Tempoprofil, einschließlich GPS-Stillstand.
  function analyzedRouteSegments(c){
    const segments=[];
    c.scan.cls.forEach((interval,i)=>{
      if(!interval||interval.kind==="gap")return;
      const previous=c.points[i-1],segment=segments.at(-1);
      if(segment&&segment.at(-1)===previous)segment.push(c.points[i]);
      else segments.push([previous,c.points[i]]);
    });
    return segments;
  }
  // Optional overlay on the existing local or tile-backed map. Each run stays inside accepted GPS intervals.
  let analysisPaths=[],analysisLayer=null;
  function paintAnalysisPaths(){
    if(analysisLayer){analysisLayer.remove();analysisLayer=null;}
    const svg=$("detailMap")?.querySelector(".offline-route-svg");
    svg?.querySelector(".analysis-lines")?.remove();
    if(!analysisPaths.length)return;
    if(svg && offlineProjection){
      const ns="http://www.w3.org/2000/svg",group=document.createElementNS(ns,"g");
      group.setAttribute("class","analysis-lines");
      for(const path of analysisPaths){
        const line=document.createElementNS(ns,"polyline");
        line.setAttribute("points",path.points.map(p=>offlineProjection(p).join(",")).join(" "));
        line.setAttribute("fill","none");line.setAttribute("stroke",path.color);line.setAttribute("stroke-width","5");
        group.append(line);
      }
      svg.insertBefore(group,svg.querySelector(".offline-route-start"));
    }else if(detailMap){
      analysisLayer=L.layerGroup().addTo(detailMap);
      for(const path of analysisPaths)L.polyline(path.points.map(p=>[p.lat,p.lon]),{color:path.color,weight:6,interactive:false}).addTo(analysisLayer);
    }
  }
  function analysisMap(c,kind,selection,legend){
    const layers={
      speed:[15,25,"km/h",["#86c4fb","#3981ce","#2453a2"]],
      height:[200,500,"m",["#8bdbc4","#279e88","#126458"]],
      grade:[-1.5,1.5,"%",["#4a95c8","#8997a2","#cd7736"]],
      accuracy:[10,25,"m",["#eac77a","#ce842a","#a14526"]]
    };
    analysisPaths=[];
    if(!kind && !selection){legend.textContent="";paintAnalysisPaths();return;}
    const spec=layers[kind];
    legend.textContent=spec?"Hell / mittel / dunkel: unter "+spec[0]+", bis "+spec[1]+", darüber ("+spec[2]+"). Grau: ohne Wert.":"Markierter Abschnitt";
    if(kind==="grade")legend.textContent="Blau unter −1,5 %, Grau bis +1,5 %, Orange darüber. Ohne Wert hellgrau.";
    const samples=c.elevationProfile.samples,grades=c.gradeSeries;
    let dist=0,previous=null,si=0,gi=0;
    for(const it of c.intervals){
      dist+=it.distanceM;
      while(si<samples.length && samples[si].distanceM<dist-1e-5)si++;
      while(gi<grades.length && grades[gi].endM<dist-1e-5)gi++;
      if(selection && (it.to.t<=selection[0] || it.from.t>=selection[1])){previous=null;continue;}
      let value=null;
      if(kind==="speed")value=it.speedKmh;
      if(kind==="accuracy")value=it.to.accuracy;
      if(kind==="grade" && grades[gi] && dist>=grades[gi].endM-grades[gi].weightM-1e-5)value=grades[gi].grade;
      if(kind==="height" && samples[si] && (Math.abs(dist-samples[si].distanceM)<1e-5 ||
        (si && samples[si].segment===samples[si-1].segment && it.to.t>=samples[si-1].time && it.to.t<=samples[si].time)))value=samples[si].elevationM;
      const color=spec?Number.isFinite(value)?spec[3][value<spec[0]?0:value<=spec[1]?1:2]:"#a4a9ae":"#ac58c6";
      function point(t){
        if(t<=it.from.t)return it.from;if(t>=it.to.t)return it.to;
        const f=(t-it.from.t)/(it.to.t-it.from.t),delta=((it.to.lon-it.from.lon+540)%360)-180;
        return {lat:it.from.lat+(it.to.lat-it.from.lat)*f,lon:((it.from.lon+delta*f+540)%360)-180};
      }
      const a=selection?point(selection[0]):it.from,b=selection?point(selection[1]):it.to;
      const last=analysisPaths.at(-1);
      if(last && previous===it.from && last.color===color)last.points.push(b);
      else analysisPaths.push({color,points:[a,b]});
      previous=it.to;
    }
    paintAnalysisPaths();
  }

  function drawDetailMap(){
    if(detailMap){detailMap.remove();detailMap=null;detailHoverMarker=null;}
    offlineProjection=null;
    const routeSegments=detailSegments,first=routeSegments[0]?.[0];
    if(first&&localDetailId!==lastDetailRide?.id&&navigator.onLine&&window.L)detailMap=initMap("detailMap",[first.lat,first.lon]);
    if(!detailMap){
      offlineProjection=renderOfflineRoute("detailMap",routeSegments);
      const svg=$("detailMap")?.querySelector(".offline-route-svg");
      if(svg && offlineProjection)svg.onclick=e=>{
        const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
        selectMapFix(point.x,point.y,offlineProjection,18*640/svg.clientWidth);
      };
      paintAnalysisPaths();setDetailHover(selectedSpeedRow);
      return;
    }
    const bounds=[];
    routeSegments.forEach((segment,index)=>{
      const coords=segment.map(p=>[p.lat,p.lon]);
      addRouteLine(detailMap,coords);
      coords.forEach(point=>bounds.push(point));
      if(index===0)L.circleMarker([segment[0].lat,segment[0].lon],{radius:6,color:"#fff",weight:2,fillColor:routeColor,fillOpacity:1}).addTo(detailMap).bindPopup("Start des aufgezeichneten Abschnitts");
    });
    const last=routeSegments[routeSegments.length-1].at(-1);
    L.circleMarker([last.lat,last.lon],{radius:6,color:"#07131f",weight:2,fillColor:"#d9b879",fillOpacity:1}).addTo(detailMap).bindPopup("Ende des aufgezeichneten Abschnitts");
    paintAnalysisPaths();
    detailMap.on("click",e=>selectMapFix(e.containerPoint.x,e.containerPoint.y,p=>{
      const xy=detailMap.latLngToContainerPoint([p.lat,p.lon]);return [xy.x,xy.y];
    },18));
    detailMap.fitBounds(bounds,{padding:[20,20],maxZoom:18});
    setDetailHover(selectedSpeedRow);
    setTimeout(()=>detailMap&&detailMap.invalidateSize(),80);
  }
  function selectMapFix(x,y,project,tolerance){
    let best=null,limit=tolerance*tolerance;
    for(const segment of detailSegments)for(const p of segment){
      const [px,py]=project(p),d=(px-x)**2+(py-y)**2;
      if(d<limit){best=p;limit=d;}
    }
    if(best)window.VELOXAnalyticsView?.seek(best.t);
  }
  async function restoreOnlineMaps(){
    if(!navigator.onLine)return;
    if(currentPage==="track")await ensureTrackMap();
    if(currentPage==="detail"&&lastDetailRide&&window.L)drawDetailMap();
  }
  function setDetailHover(row){
    if(row&&(!Number.isFinite(row.lat)||!Number.isFinite(row.lon)))row=null;
    if(offlineProjection){
      const marker=$("detailMap").querySelector(".offline-selection");
      if(!marker)return;
      marker.setAttribute("visibility",row?"visible":"hidden");
      if(row){
        const [x,y]=offlineProjection(row);
        marker.setAttribute("cx",x);
        marker.setAttribute("cy",y);
      }
      return;
    }
    if(!detailMap)return;
    if(!row){if(detailHoverMarker){detailMap.removeLayer(detailHoverMarker);detailHoverMarker=null;}return;}
    if(!detailMap.getBounds().contains([row.lat,row.lon]))detailMap.panTo([row.lat,row.lon],{animate:false});
    if(detailHoverMarker)detailHoverMarker.setLatLng([row.lat,row.lon]);
    else detailHoverMarker=L.circleMarker([row.lat,row.lon],{radius:8,color:"#ffffff",weight:3,fillColor:"#e7bd75",fillOpacity:1,className:"detail-selection",interactive:false}).addTo(detailMap);
  }

  /* ---------- Listen, Statistik ---------- */
  function lastBackupAt(){try{return Number(localStorage.getItem("velox-last-backup"))||0;}catch{return 0;}}
  function updateBackupHint(rideCount){
    const el=$("backupHint");if(!el)return;
    const last=lastBackupAt(),stale=!last||Date.now()-last>14*86400000;
    if(rideCount>0&&stale){
      el.hidden=false;
      el.innerHTML='<div><strong>'+(last?"Letzte Sicherung vor "+Math.floor((Date.now()-last)/86400000)+" Tagen.":"Noch keine Sicherung vorhanden.")+'</strong><span>Deine Aktivitäten liegen nur auf diesem Gerät. Eine Sicherung schützt sie vor Datenverlust.</span></div><button class="secondary-button compact" type="button" id="backupHintButton">Jetzt sichern</button>';
      $("backupHintButton").addEventListener("click",exportBackup);
    }else{el.hidden=true;el.innerHTML="";}
  }
  let refreshRevision=0;
  async function refresh(){
    const revision=++refreshRevision;
    if(currentPage==="wrapped"){
      window.VELOXYearView.render({
        detail:id=>{localDetailId=id;openDetail(id);},
        streets:report=>{
          wrappedMapSelection={ids:new Set(report.rides.map(r=>r.id)),fresh:report.map.filter(s=>s.fresh)};
          $("wrappedMapOption")?.remove();
          const option=new Option("Wrapped "+report.year,"wrapped");option.id="wrappedMapOption";
          $("mapDateFilter").add(option);$("mapDateFilter").value="wrapped";$("personalBase").open=false;
          setPage("explorer");$("personalBase").scrollIntoView({block:"center"});
        },
        records:async(ids,stillCurrent)=>{
          const accepted=new Set(ids),rides=await allRides();
          if(stillCurrent())renderWrapped(rides.filter(r=>accepted.has(r.id)));
        },refresh
      });
      return;
    }
    if(!["settings","home","stats","rides"].includes(currentPage))return;
    if(currentPage==="settings" && !$("diagnosticTools").open)return;
    const rides=await allRides();
    if(revision!==refreshRevision)return;
    if(currentPage==="settings"){
      if($("diagnosticTools").open)renderDiagnosticTools(rides);
      return;
    }
    const showArchive=()=>{
      renderRideList($("allRides"),rides.slice(0,archiveLimit));
      $("moreRides").hidden=archiveLimit>=rides.length;
    };
    if(currentPage==="rides"){
      showArchive();
      $("moreRides").onclick=()=>{archiveLimit+=40;showArchive();};
      return;
    }
    if(currentPage!=="home" && currentPage!=="stats")return;
    const canonical=await window.VELOXExplorer.summaryRides(rides);
    if(revision!==refreshRevision || (currentPage!=="home" && currentPage!=="stats"))return;
    const entries=canonical.map(ride=>({ride,calc:calcRide(ride).engine}));
    const summary=window.VELOXAnalytics.aggregate(entries);
    $("totalDistance").innerHTML=summary.positioned?fmt(summary.distanceM/1000)+" <small>km</small>":"–";
    $("totalTime").innerHTML=summary.positioned?fmt(summary.movingSeconds/3600)+" <small>h</small>":"–";
    $("totalElevation").innerHTML=summary.covered?Math.round(summary.gainM)+" <small>m</small>":"–";
    $("totalRides").textContent=summary.count;
    $("statsDistance").innerHTML=summary.positioned?fmt(summary.distanceM/1000)+" <small>km</small>":"–";
    $("statsTime").innerHTML=summary.positioned?fmt(summary.movingSeconds/3600)+" <small>h</small>":"–";
    $("statsElevation").innerHTML=summary.covered?Math.round(summary.gainM)+" <small>m</small>":"–";
    $("statsAverageDistance").innerHTML=summary.positioned?fmt(summary.averageDistanceM/1000)+" <small>km</small>":"–";
    renderRideList($("recentRides"),rides.slice(0,3));
    renderRideComparison(entries.slice(0,3).map(e=>e.ride));
    updateBackupHint(rides.length);
    if(currentPage==="stats")window.VELOXProAnalysis?.dashboard(entries,openDetail,refresh,renderRideComparison);

  }
  function hasElevationSpan(profile){
    return profile.samples.some((sample,i,rows)=>i>0&&sample.segment===rows[i-1].segment&&sample.distanceM>rows[i-1].distanceM);
  }
  function renderRideComparison(rides,host=$("rideComparison")){
    if(!host)return;
    if(rides.length<2){host.innerHTML='<p class="small-note">Mindestens zwei gespeicherte Aktivitäten erforderlich. Deine Aktivitäten bleiben lokal auf diesem Gerät.</p>';return;}
    const columns=rides.map(ride=>({ride,calc:calcRide(ride)}));
    const rows=[
      ["Distanz",c=>c.scan.acceptedIntervals?fmt(c.distanceM/1000)+" km":"–"],
      ["Bewegungszeit",c=>c.scan.acceptedIntervals?fmtTime(c.movingSeconds):"–"],
      ["Ø Geschwindigkeit",c=>c.movingSeconds?fmt(c.averageSpeed)+" km/h":"–"],
      ["Höchstes Intervalltempo",c=>c.movingSeconds?fmt(c.maxSpeed)+" km/h":"–"],
      ["Aufstieg",c=>hasElevationSpan(c.elevationProfile)?Math.round(c.elevationGain)+" m":"–"],
      ["Abstieg",c=>hasElevationSpan(c.elevationProfile)?Math.round(c.elevationLoss)+" m":"–"],
      ["Höchster Punkt",c=>c.elevationMax===null?"–":Math.round(c.elevationMax)+" m"],
      ["Ø Steigung",c=>c.gradeSamples?fmt(c.gradeAverage)+" %":"–"]
    ];
    const header='<div class="comparison-scroll"><table class="comparison-table"><thead><tr><th>Messwert</th>'+columns.map(({ride})=>'<th>'+escapeHtml(ride.name||'Fahrradtour')+' · '+escapeHtml(new Date(ride.startedAt).toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"}))+'</th>').join("")+'</tr></thead><tbody>';
    const body=rows.map(([label,format])=>'<tr><th>'+label+'</th>'+columns.map(({ride,calc})=>'<td>'+format(calc,ride)+'</td>').join("")+'</tr>').join("");
    host.innerHTML=header+body+'</tbody></table></div><p class="small-note">Verglichen werden '+columns.length+' gespeicherten Aktivitäten. Nur tatsächlich vorhandene GPS-Daten werden berücksichtigt.</p>';
    window.VELOXInteractive?.comparison(host,columns);
  }
  function selectedMapRides(){
    const filter=$("mapDateFilter")?.value||"all",now=Date.now();
    if(filter==="wrapped" && wrappedMapSelection)return personalRidesCache.filter(r=>wrappedMapSelection.ids.has(r.id));
    const cutoff=filter==="30"?now-30*86400000:filter==="90"?now-90*86400000:filter==="year"?now-365*86400000:0;
    return personalRidesCache.filter(ride=>!cutoff||ride.startedAt>=cutoff);
  }
  function renderMapRideFilters(rides){
    const host=$("personalRideFilters");if(!host)return;
    if(!rides.length){host.innerHTML='<p class="map-filter-empty">Keine Aktivitäten im gewählten Zeitraum.</p>';return;}
    host.innerHTML=rides.map(ride=>{
      const id=String(ride.id),checked=personalVisibility.get(id)!==false,color=mapColors[personalRidesCache.indexOf(ride)%mapColors.length];
      const date=new Date(ride.startedAt).toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"2-digit"});
      return '<label class="map-ride-toggle"><input type="checkbox" data-map-ride="'+escapeHtml(id)+'" '+(checked?'checked':'')+'><span class="map-ride-swatch" style="--ride-color:'+color+'"></span><span class="map-ride-name">'+escapeHtml(ride.name||"Fahrradtour")+'</span><small>'+date+'</small></label>';
    }).join("");
    host.querySelectorAll("[data-map-ride]").forEach(input=>input.addEventListener("change",()=>{
      personalVisibility.set(input.dataset.mapRide,input.checked);
      updatePersonalMapLayers();
    }));
  }
  function updatePersonalMapLayers(){
    if(!personalMap)return;
    personalLines.forEach(layers=>layers.forEach(layer=>personalMap.removeLayer(layer)));
    personalLines.clear();
    if(personalHeatLayer){personalMap.removeLayer(personalHeatLayer);personalHeatLayer=null;}
    const rides=selectedMapRides().filter(ride=>personalVisibility.get(String(ride.id))!==false);
    const bounds=[];
    rides.forEach(ride=>{
      const segments=validRouteSegments(Array.isArray(ride.points)?ride.points:[],Core.ridePauses(ride));
      const color=mapColors[personalRidesCache.indexOf(ride)%mapColors.length];
      const layers=[];
      segments.forEach(segment=>{
        if(segment.length<2)return;
        const coords=segment.map(point=>[point.lat,point.lon]);
        layers.push(...addRouteLine(personalMap,coords,color));
        coords.forEach(point=>bounds.push(point));
      });
      personalLines.set(String(ride.id),layers);
    });
    if($("mapDateFilter").value==="wrapped" && wrappedMapSelection){
      const ids=new Set(rides.map(r=>r.id));
      const fresh=wrappedMapSelection.fresh.filter(s=>s.rides.some(id=>ids.has(id))).map(s=>[s.a,s.b]);
      if(fresh.length)personalLines.set(Symbol(),[L.polyline(fresh,{color:"#55d9ad",weight:5}).addTo(personalMap)]);
    }
    if(personalHeatVisible&&rides.length){
      const cells=new Map();
      rides.forEach(ride=>{
        const touched=new Set();
        validRouteSegments(Array.isArray(ride.points)?ride.points:[],Core.ridePauses(ride)).flat().forEach(point=>{
          const key=Math.round(point.lat/0.0005)+":"+Math.round(point.lon/0.0005);
          if(touched.has(key))return;
          touched.add(key);
          let cell=cells.get(key);
          if(!cell){cell={lat:0,lon:0,count:0};cells.set(key,cell);}
          cell.lat+=point.lat;cell.lon+=point.lon;cell.count++;
        });
      });
      personalHeatLayer=L.layerGroup();
      cells.forEach(cell=>{
        if(cell.count<2)return;
        const strength=Math.min(1,cell.count/8),color=cell.count>=8?"#ff775f":cell.count>=4?"#f4bd65":"#5bd6c5";
        L.circleMarker([cell.lat/cell.count,cell.lon/cell.count],{radius:5+strength*10,stroke:false,fillColor:color,fillOpacity:.12+strength*.38,interactive:false}).addTo(personalHeatLayer);
      });
      personalHeatLayer.addTo(personalMap);
    }
    if(bounds.length)personalMap.fitBounds(L.latLngBounds(bounds),{padding:[24,24],maxZoom:15});
    const heatButton=$("mapHeatToggle");
    if(heatButton){heatButton.classList.toggle("active",personalHeatVisible);heatButton.setAttribute("aria-pressed",String(personalHeatVisible));}
  }
  async function renderPersonalMap(){
    personalRidesCache=await allRides();
    if(currentPage!=="explorer" || !$("personalBase").open)return;
    const points=personalRidesCache.flatMap(ride=>validRouteSegments(Array.isArray(ride.points)?ride.points:[],Core.ridePauses(ride)).flat());
    const box=$("personalMap");
    if(!points.length){
      if(personalMap){personalMap.remove();personalMap=null;}
      personalLines.clear();personalHeatLayer=null;
      box.innerHTML='<div class="empty-state">Noch keine GPS-Strecken vorhanden.</div>';
      return;
    }
    if(!window.L){
      box.innerHTML='<div class="empty-state">Kartenbibliothek nicht geladen. Bitte Internetverbindung prüfen.</div>';
      if(navigator.onLine)ensureLeaflet().then(ok=>{if(ok&&currentPage==="explorer")renderPersonalMap();});
      return;
    }
    if(!personalMap){box.innerHTML="";personalMap=initMap("personalMap",[points[0].lat,points[0].lon],{preferCanvas:true});}
    if(!personalMap)return;
    renderMapRideFilters(selectedMapRides());
    updatePersonalMapLayers();
    setTimeout(()=>personalMap.invalidateSize(),80);
  }
  function fitPersonalMap(){
    if(!personalMap)return;
    const points=[];
    personalLines.forEach(layers=>layers.forEach(line=>line.getLatLngs().forEach(point=>points.push(point))));
    if(points.length)personalMap.fitBounds(L.latLngBounds(points),{padding:[24,24],maxZoom:15});
  }
  function renderRideList(container,rides){
    if(!rides.length){container.innerHTML='<div class="empty-state">Noch keine Fahrradtouren gespeichert.</div>';return;}
    container.innerHTML=rides.map(r=>{
      const c=calcRide(r),date=new Date(r.startedAt).toLocaleDateString("de-DE",{dateStyle:"medium"}),start=new Date(r.startedAt).toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"}),end=Number.isFinite(r.endedAt)?new Date(r.endedAt).toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"}):"–";
      const average=c.movingSeconds?fmt(c.averageSpeed)+" km/h Ø":"Ø-Tempo –";
      return '<button class="ride-card" data-ride="'+escapeHtml(r.id)+'"><div><h3>'+escapeHtml(r.name||"Fahrradtour")+'</h3><p><span class="activity-tag">Radfahren</span> · '+date+' · '+start+'–'+end+' Uhr · '+(c.scan.acceptedIntervals?fmt(c.movingSeconds/60,0)+' min':'Fahrzeit –')+' · '+average+'</p></div><div class="ride-distance">'+(c.scan.acceptedIntervals?fmt(c.distanceM/1000)+' <small>km</small>':'–')+'</div></button>';
    }).join("");
    container.querySelectorAll("[data-ride]").forEach((el,index)=>el.addEventListener("click",()=>openDetail(rides[index].id)));
  }
  function validRouteSegments(points,pauses,includeSingletons=false){
    const segments=[];let current=[];
    for(let i=0;i<points.length;i++){
      const point=points[i];
      if(!validRidePoint(point)){if(current.length>(includeSingletons?0:1))segments.push(current);current=[];continue;}
      if(!current.length){current=[point];continue;}
      const previous=points[i-1],dt=(point.t-previous.t)/1000,d=haversine(previous,point);
      // Kartenansicht ist toleranter als die Messwert-Analyse; lange Ausfälle bleiben getrennt.
      const valid=validRidePoint(previous)&&Number.isFinite(dt)&&dt>0&&dt<=180&&
        Number.isFinite(d)&&d>=0.1&&d<=300&&d/dt*3.6<=180&&!Core.overlapsPause(previous.t,point.t,pauses);
      if(valid)current.push(point);
      else{if(current.length>(includeSingletons?0:1))segments.push(current);current=[point];}
    }
    if(current.length>(includeSingletons?0:1))segments.push(current);
    return segments;
  }

  /* ---------- Aufzeichnung ---------- */
  async function acquireWakeLock(){
    const status=$("sensorWakeStatus");
    try{
      if(!("wakeLock" in navigator)){if(status)status.textContent="Vom Browser nicht unterstützt";return;}
      if(wakeLock||document.visibilityState!=="visible")return;
      wakeLock=await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release",()=>{wakeLock=null;if(status&&activeRide&&activeRide.status==="recording")status.textContent="Freigegeben – wird erneut angefordert";});
      if(status)status.textContent="Bildschirm bleibt an";
    }catch(error){
      console.warn("Wake Lock nicht verfügbar:",error);
      if(status)status.textContent="Nicht verfügbar (Energiesparmodus?)";
    }
  }
  function releaseWakeLock(){
    if(wakeLock){wakeLock.release().catch(()=>{});wakeLock=null;}
    const status=$("sensorWakeStatus");if(status)status.textContent="Nicht aktiv";
  }
  function stopWatching(){
    watchGeneration++;
    if(watchId!==null)navigator.geolocation.clearWatch(watchId);
    watchId=null;
  }
  function startWatching(){
    // iOS Safari kann den Geolocation-Watcher nach einem App-Wechsel aussetzen.
    // Vor einem Neustart den alten Watcher sicher entfernen, damit nie zwei parallel laufen.
    stopWatching();
    const generation=watchGeneration;
    try{
      watchId=navigator.geolocation.watchPosition(
        pos=>{if(generation===watchGeneration)return onPosition(pos,generation);},
        err=>{if(generation===watchGeneration)onGeoError(err);},
        {enableHighAccuracy:true,maximumAge:1000,timeout:20000}
      );
    }catch(error){
      console.error("GPS-Watcher konnte nicht gestartet werden:",error);
      $("trackingStatus").textContent="GPS konnte nicht gestartet werden – Standortfreigabe prüfen";
      showToast("GPS konnte nicht gestartet werden. Bitte Standortfreigabe prüfen.");
    }
  }
  // The browser releases the lock when its document closes, including after a crash.
  let releaseRecording=null;
  let openingRecording=false;
  function claimRecording(){
    if(!navigator.locks)return Promise.resolve(()=>{});
    return new Promise((resolve,reject)=>{
      navigator.locks.request("velox-recording",{ifAvailable:true},lock=>{
        if(!lock){resolve(null);return;}
        return new Promise(release=>resolve(release));
      }).catch(reject);
    });
  }
  async function openRecording(create){
    if(activeRide){if(create)setPage("track");return;}
    if(openingRecording)return;
    openingRecording=true;
    let release;
    try{
      release=await claimRecording();
      if(!release){if(create)showToast("Die Aufzeichnung ist in einem anderen VELOX-Fenster geöffnet.");return;}
      const restored=await recoverUnfinishedRide();
      if(create && !restored)await startRide();
      if(activeRide)releaseRecording=release;
    }finally{
      if(releaseRecording!==release)release?.();
      openingRecording=false;
    }
  }
  async function startRide(){
    if(!navigator.geolocation){showToast("GPS wird von diesem Browser nicht unterstützt.");return;}
    if(!window.isSecureContext){showToast("GPS benötigt eine sichere HTTPS-Verbindung.");return;}
    if(activeRide){setPage("track");return;}
    const activityType="cycling";
    activeRide={id:"ride-"+(globalThis.crypto.randomUUID?.()||Date.now()),activityType,name:"Fahrradtour",startedAt:Date.now(),endedAt:null,pausedMs:0,pauseIntervals:[],points:[],rawCapture:{format:1,legacyPointCount:0,observations:[]},analysisVersion:Core.CURRENT,status:"recording"};
    liveMetricsCache=null;liveMetricsRideId=null;liveDirty=false;pointsSincePersist=0;lastPersistAt=Date.now();dopplerSeen=false;
    syncTrackStartButton();
    try{await dbRequest("readwrite","add",activeRide);}catch(e){activeRide=null;syncTrackStartButton();showToast("Lokale Speicherung nicht verfügbar.");return;}
    $("pauseRide").disabled=false;$("stopRide").disabled=false;$("pauseRide").textContent="Pause";
    $("stopRide").textContent="Fahrt beenden";
    $("trackingStatus").textContent="GPS wird gesucht …";$("trackingDot").style.background="#d9b879";
    liveMap=liveMap||initMap("liveMap");liveLines=[];liveMarker=null;
    setFollow(true);attachLiveMap();
    setPage("track");
    startWatching();
    acquireWakeLock();
    updateLive(true);
    scheduleLiveClock();
    if(navigator.onLine&&!window.L)ensureLeaflet().then(restoreOnlineMaps);
  }
  async function onPosition(pos,generation){
    if(!activeRide||activeRide.status!=="recording")return;
    const c=pos.coords, receivedAt=Date.now();
    const timestamp=Number.isFinite(pos.timestamp)&&pos.timestamp>0?pos.timestamp:receivedAt;
    const native=window.VELOXSensors?.getFreshNativeSample(timestamp);
    // An unfinished v1 ride may resume after the app update.
    const raw=activeRide.rawCapture??={format:1,legacyPointCount:activeRide.points.length,observations:[]};
    const observation=window.VELOXSource.capture(pos,raw.observations.length,receivedAt,native);
    raw.observations.push(observation);
    const point=window.VELOXSource.project(observation);
    // Keep the historical point representation for older readers and GPX.
    point.t=timestamp;
    point.speed=Number.isFinite(point.speed)&&point.speed>=0?point.speed:null;
    point.accuracy=Number.isFinite(point.accuracy)?point.accuracy:null;
    const prev=activeRide.points.at(-1);
    const retained=Core.validPoint(point)&&(!prev||timestamp>prev.t);
    if(retained){
      activeRide.points.push(point);
      if(point.speed!==null&&point.speed>=1)dopplerSeen=true;
    }
    liveDirty=true;pointsSincePersist++;
    // Häufige, gebündelte Checkpoints begrenzen den möglichen Datenverlust bei iOS-Safari-Unterbrechungen.
    if(raw.observations.length===1||pointsSincePersist>=3||Date.now()-lastPersistAt>=3000){
      try{await persistActiveRide();}catch(error){
        console.error("GPS-Punkte konnten nicht dauerhaft gespeichert werden:",error);
        if(generation===watchGeneration)$("trackingStatus").textContent="Speicherfehler – Tourdaten prüfen";
        showToast("Lokales Speichern fehlgeschlagen.");return;
      }
    }
    if(generation!==watchGeneration||!retained)return;
    $("trackingStatus").textContent="Aufzeichnung läuft";$("trackingDot").style.background="var(--teal)";
    $("gpsAccuracy").textContent=Number.isFinite(c.accuracy)?"GPS ±"+Math.round(c.accuracy)+" m":"GPS-Genauigkeit nicht gemeldet";
    updateSensorStatus(point);drawLive(activeRide.points);updateLive(false);
  }
  function updateSensorStatus(point){
    const source=point&&point.altSource||"gps";
    const gps=$("sensorGpsStatus"),barometer=$("sensorBarometerStatus"),sourceLabel=$("sensorAltitudeSource");
    if(gps)gps.textContent=Number.isFinite(point&&point.alt)?"GPS-Höhe verfügbar":"GPS-Höhe nicht verfügbar";
    if(barometer)barometer.textContent=source.includes("barometer")?"Barometer verbunden":"In dieser Web-App nicht verfügbar";
    if(sourceLabel)sourceLabel.textContent=source==="gps+barometer"?"GPS + Barometer":source==="barometer"?"Barometer":"GPS";
  }
  function onGeoError(err){
    const messages={1:"Standortzugriff verweigert. Bitte in den iOS-Einstellungen erlauben.",2:"GPS-Position nicht verfügbar.",3:"GPS-Zeitüberschreitung. Suche läuft weiter."};
    $("trackingStatus").textContent=messages[err.code]||"GPS-Fehler";
    showToast(messages[err.code]||"GPS-Fehler");
  }
  function currentSpeed(points){
    const last=points.at(-1),previous=points.at(-2);
    if(!last || activeRide.status!=="recording")return null;
    const age=Date.now()-last.t;
    if(age<0 || age>Core.FILTERS.maxGapSeconds*1000 || last.t<(activeRide.pauseIntervals?.at(-1)?.endedAt||0))return null;
    if(previous && !Core.overlapsPause(previous.t,last.t,Core.ridePauses(activeRide))){
      const version=Core.versionOf(activeRide);
      const interval=Core.assessedInterval(points,points.length-1,Core.ridePauses(activeRide),dopplerSeen,version);
      if(Core.adaptiveSpeed(version)){
        if(interval.kind==="gap")return null;
        if(interval.kind==="stopped")return 0;
        return age<10000 && Core.matchesSensor(last,interval.speedKmh)?last.speed*3.6:interval.speedKmh;
      }
      if(interval.kind==="gap")return null;
      if(age>=10000 || !dopplerSeen || !Number.isFinite(last.speed))return interval.kind==="moving"?interval.speedKmh:0;
    }
    if(Core.adaptiveSpeed(Core.versionOf(activeRide)))return null;
    const measured=last.speed;
    return age<10000 && (last.accuracy==null || (last.accuracy>=0 && last.accuracy<=Core.FILTERS.maxHorizontalAccuracyM)) && Number.isFinite(measured) &&
      measured>=0 && measured*3.6<=Core.FILTERS.maxSpeedKmh?measured*3.6:null;
  }
  function updateLive(force=false){
    if(!activeRide)return;
    const now=Date.now();
    if(force||!liveMetricsCache||liveMetricsRideId!==activeRide.id||(liveDirty&&now-liveCalcAt>=2500)){
      liveMetricsCache=calcRide(activeRide);liveMetricsRideId=activeRide.id;liveCalcAt=now;liveDirty=false;
    }
    const c=liveMetricsCache,elapsed=activeSeconds(activeRide);
    $("liveDistance").textContent=fmt(c.distanceM/1000,2);
    const speed=currentSpeed(activeRide.points);
    $("liveSpeedLabel").textContent="Geschwindigkeit";
    $("liveAverageLabel").textContent="Ø Geschwindigkeit";
    $("liveDurationLabel").textContent="Zeit ohne Pause";
    $("liveMovingRatioLabel").textContent="Fahranteil";
    $("liveSpeed").innerHTML=(speed===null?"–":fmt(speed))+" <small>km/h</small>";
    $("liveDuration").textContent=fmtTime(elapsed);
    $("liveElevation").innerHTML=(c.elevationProfile.coveredM>0?Math.round(c.elevationGain):"–")+' <small>m</small>';
    $("liveAverage").innerHTML=(c.movingSeconds?fmt(c.averageSpeed):"–")+' <small>km/h</small>';
    const last=activeRide.points[activeRide.points.length-1],elevation=c.elevationProfile;
    $("liveAltitude").innerHTML=last&&Number.isFinite(last.alt)?Math.round(last.alt)+' <small>m</small>':'– <small>m</small>';
    const liveGrade=currentGrade(c);
    $("liveGrade").innerHTML=liveGrade===null?'– <small>%</small>':fmt(liveGrade)+' <small>%</small>';
    $("liveMovingRatio").innerHTML=fmt(elapsed?Math.min(100,c.movingSeconds/elapsed*100):0,0)+' <small>%</small>';
    $("liveAltitudeQuality").textContent=elevation.quality==="high"?"Gut":elevation.quality==="medium"?"Mittel":elevation.quality==="unrated"?"Nicht bewertet":"Begrenzt";
    updateSensorStatus(last);
  }
  function flushPendingFixes(){
    if(activeRide?.status!=="recording" || !pointsSincePersist)return;
    const ride=activeRide;
    persistActiveRide().catch(()=>{
      if(activeRide===ride)$("trackingStatus").textContent="Speicherfehler – Tourdaten prüfen";
    });
  }
  function scheduleLiveClock(){
    if(timerId!==null)clearTimeout(timerId);
    const tick=()=>{
      if(!activeRide){timerId=null;return;}
      if(Date.now()-lastPersistAt>=3000)flushPendingFixes();
      updateLive(false);
      timerId=setTimeout(tick,Math.max(25,1000-(Date.now()%1000)));
    };
    timerId=setTimeout(tick,Math.max(25,1000-(Date.now()%1000)));
  }
  function syncTrackStartButton(){
    $("homeTrackLabel").textContent=activeRide?"Zur Fahrt":"Tour starten";
    const button=$("trackStartRide");
    if(button){
      button.hidden=!!activeRide;
      const label=button.querySelector("[data-start-label]");
      if(label)label.textContent="Fahrt starten";
    }
    const title=$("trackPageTitle"),eyebrow=$("trackPageEyebrow"),intro=$("trackModeDescription");
    if(title)title.textContent="Deine Fahrt";
    if(eyebrow)eyebrow.textContent="RAD-AUFZEICHNUNG";
    if(intro)intro.textContent="GPS-Aufzeichnung mit Geschwindigkeit, Fahrzeit und Höhenprofil.";
    const ratioTile=$("liveMovingRatioTile");if(ratioTile)ratioTile.hidden=false;
    const mapCaption=$("liveMapCaption");if(mapCaption)mapCaption.textContent="GPS-STRECKENVERLAUF";
  }
  async function pauseRide(){
    if(!activeRide||activeRide.status==="completed")return;
    if(activeRide.status==="recording"){
      const pauseAt=Date.now();
      if(!Array.isArray(activeRide.pauseIntervals))activeRide.pauseIntervals=[];
      activeRide.pauseIntervals.push({startedAt:pauseAt,endedAt:null});
      activeRide.status="paused";activeRide.pauseStarted=pauseAt;
      stopWatching();
      releaseWakeLock();
      $("pauseRide").textContent="Fortsetzen";$("trackingStatus").textContent="Pausiert";
    }else{
      const resumedAt=Date.now(),lastPause=Array.isArray(activeRide.pauseIntervals)?activeRide.pauseIntervals[activeRide.pauseIntervals.length-1]:null;
      if(lastPause&&lastPause.endedAt===null)lastPause.endedAt=resumedAt;
      activeRide.pausedMs=(activeRide.pausedMs||0)+(resumedAt-(activeRide.pauseStarted||resumedAt));
      delete activeRide.pauseStarted;activeRide.status="recording";
      startWatching();acquireWakeLock();
      $("pauseRide").textContent="Pause";$("trackingStatus").textContent="Aufzeichnung läuft";
    }
    try{await persistActiveRide();}catch(error){console.error(error);showToast("Speichern fehlgeschlagen.");}
    updateLive(true);
  }

  /* ---------- Wetter ---------- */
  function weatherDescription(code){
    if([0].includes(code))return "Sonnig / klar";
    if([1,2].includes(code))return "Leicht bewölkt";
    if([3].includes(code))return "Bewölkt";
    if([45,48].includes(code))return "Nebel";
    if([51,53,55,56,57].includes(code))return "Nieselregen";
    if([61,63,65,66,67,80,81,82].includes(code))return "Regen";
    if([71,73,75,77,85,86].includes(code))return "Schnee";
    if([95,96,99].includes(code))return "Gewitter";
    return "Wetterlage nicht eindeutig";
  }
  async function fetchRideWeather(ride){
    const points=Array.isArray(ride.points)?ride.points.filter(validRidePoint):[];
    if(!points.length||!navigator.onLine||!window.fetch)return null;
    const middle=ride.startedAt+((ride.endedAt||Date.now())-ride.startedAt)/2;
    const target=points.reduce((best,p)=>Math.abs(p.t-middle)<Math.abs(best.t-middle)?p:best,points[0]);
    const ageDays=(Date.now()-middle)/86400000,recent=ageDays<=7;
    const params=new URLSearchParams({latitude:target.lat.toFixed(2),longitude:target.lon.toFixed(2),hourly:"temperature_2m,precipitation,weather_code,cloud_cover",timezone:"UTC"});
    let url;
    if(recent){params.set("past_days","7");params.set("forecast_days","1");url="https://api.open-meteo.com/v1/forecast?"+params;}
    else{const day=new Date(middle).toISOString().slice(0,10);params.set("start_date",day);params.set("end_date",day);url="https://archive-api.open-meteo.com/v1/archive?"+params;}
    const response=await fetch(url,{signal:AbortSignal.timeout(6500)});
    if(!response.ok)throw new Error("Wetterdienst antwortet nicht");
    const data=await response.json(),times=data.hourly&&data.hourly.time;
    if(!Array.isArray(times)||!times.length)return null;
    let index=0,bestDelta=Infinity;
    times.forEach((time,i)=>{const delta=Math.abs(new Date(time+"Z").getTime()-middle);if(delta<bestDelta){bestDelta=delta;index=i;}});
    if(bestDelta>2*3600000)return null;
    const temp=data.hourly.temperature_2m?.[index],code=data.hourly.weather_code?.[index];
    if(!Number.isFinite(temp)||!Number.isFinite(code))return null;
    return {condition:weatherDescription(code),weatherCode:code,temperatureC:temp,precipitationMm:Number.isFinite(data.hourly.precipitation?.[index])?data.hourly.precipitation[index]:null,cloudCoverPct:Number.isFinite(data.hourly.cloud_cover?.[index])?data.hourly.cloud_cover[index]:null,source:"open-meteo",sourceLabel:"Open-Meteo (Wetterdaten zur Aktivität)",sampledAt:times[index],fetchedAt:Date.now()};
  }
  async function collectManualWeather(){
    const options=["Sonnig","Leicht bewölkt","Bewölkt","Nebel","Nieselregen","Regen","Schnee","Gewitter","Wechselhaft"];
    const result=await openSheet({
      title:"Wetter eintragen",
      body:'<label class="vx-field">Wetter<select name="condition">'+options.map(o=>'<option>'+o+'</option>').join("")+'</select></label>'+
        '<label class="vx-field">Temperatur in °C (optional)<input name="temperature" type="number" inputmode="decimal" step="any" min="-30" max="55" placeholder="z. B. 18"></label>',
      actions:[{id:"save",label:"Speichern",primary:true},{id:"skip",label:"Überspringen",skip:true}]
    });
    if(result.action!=="save")return {condition:"Nicht angegeben",source:"user-skipped",sourceLabel:"Keine Wetterangabe"};
    const raw=String(result.values.temperature||"").replace(",","."),value=raw===""?NaN:Number(raw);
    return {condition:String(result.values.condition||"Nicht angegeben").slice(0,100),temperatureC:Number.isFinite(value)&&value>=-30&&value<=55?value:null,source:"user-estimate",sourceLabel:"Manuell angegeben",fetchedAt:Date.now()};
  }
  async function collectRideWeather(ride){
    const first=await openSheet({
      title:"Wetter zur Aktivität",
      body:'<p>Soll VELOX das Wetter automatisch ermitteln? Dafür sendet die App das Aktivitätsdatum und eine ungefähre GPS-Position an den kostenlosen Dienst Open-Meteo. Alternativ kannst du Wetter und Temperatur selbst eintragen.</p>',
      actions:[{id:"auto",label:"Automatisch ermitteln",primary:true},{id:"manual",label:"Selbst eintragen"},{id:"skip",label:"Überspringen",skip:true}]
    });
    if(first.action==="auto"){
      try{const weather=await fetchRideWeather(ride);if(weather)return weather;}catch(error){console.warn("Wetterabfrage nicht verfügbar:",error);}
      showToast("Automatisches Wetter nicht verfügbar – bitte selbst eintragen.");
    }else if(first.action!=="manual"){
      return {condition:"Nicht angegeben",source:"user-skipped",sourceLabel:"Keine Wetterangabe"};
    }
    return await collectManualWeather();
  }
  async function stopRide(){
    if(!activeRide)return;
    $("stopRide").disabled=true;
    const confirmStop=await openSheet({
      title:"Fahrradtour beenden?",
      body:'<p>Die Aufzeichnung wird beendet und lokal gespeichert.</p>',
      actions:[{id:"stop",label:"Beenden und speichern",primary:true},{id:"cancel",label:"Weiter fahren",skip:true}]
    });
    if(confirmStop.action!=="stop"||!activeRide){$("stopRide").disabled=!activeRide;return;}
    if(activeRide.status==="paused"){
      const resumedAt=Date.now(),lastPause=Array.isArray(activeRide.pauseIntervals)?activeRide.pauseIntervals[activeRide.pauseIntervals.length-1]:null;
      if(lastPause&&lastPause.endedAt===null)lastPause.endedAt=resumedAt;
      activeRide.pausedMs=(activeRide.pausedMs||0)+(resumedAt-(activeRide.pauseStarted||resumedAt));
      delete activeRide.pauseStarted;
    }
    stopWatching();
    if(timerId!==null)clearTimeout(timerId);timerId=null;
    releaseWakeLock();
    activeRide.status="completed";activeRide.endedAt??=Date.now();
    const c=calcRide(activeRide);
    $("stopRide").disabled=true;$("pauseRide").disabled=true;
    $("trackingStatus").textContent="Aktivität wird lokal gesichert …";
    try{
      await persistActiveRide();
    }catch(error){
      console.error(error);
      showToast("Speichern fehlgeschlagen. Bitte VELOX geöffnet lassen und erneut versuchen.");
      $("stopRide").disabled=false;
      return;
    }
    $("trackingStatus").textContent="Fahrt gespeichert · Wetter ergänzen";
    let weatherSaved=true;
    try{
      const weather=await collectRideWeather(activeRide);
      await editArchivedRide(activeRide,{weather});
    }catch(error){
      console.warn("Wetter konnte nicht ergänzt werden:",error);
      weatherSaved=false;
    }
    const savedId=activeRide.id;
    activeRide=null;releaseRecording?.();releaseRecording=null;calcCache.clear();
    liveMetricsCache=null;liveMetricsRideId=null;syncTrackStartButton();
    $("trackingStatus").textContent="Aktivität gespeichert";$("trackingDot").style.background="var(--teal)";
    showToast(!weatherSaved?"Wetterangabe konnte nicht ergänzt werden.":c.distanceM>0?"Aktivität lokal gespeichert.":"Aktivität ohne ausreichende GPS-Daten gespeichert.");
    await refresh();await openDetail(savedId);
  }

  /* ---------- Tourdetail & Grafiken ---------- */
  function showDiagnostics(ride,parent,target,back){
    diagnosticParent=parent;
    setPage("diagnostics");
    window.VELOXDiagView.open(ride,downloadFile,back);
    if(target){$(target).focus();$(target).scrollIntoView({block:"center"});}
  }
  $("tourCompare").onclick=()=>{
    setPage("stats","rides");
    $("tourComparison").open=true;
    $("tourComparison").querySelector("summary").focus();
  };
  $("diagnosticTools").addEventListener("toggle",()=>{
    if($("diagnosticTools").open)refresh();
  });
  function renderDiagnosticTools(archive){
    const rides=archive.filter(r=>window.VELOXWrapped.rideYear(r)!==null);
    const ids=rides.map(r=>r.id);
    const select=$("toolRide");
    const previous=select.value;
    select.replaceChildren();
    for(const ride of rides)select.add(new Option((ride.name||"Fahrradtour")+" · "+new Date(ride.startedAt).toLocaleDateString("de-DE"),ride.id));
    if(!rides.length)select.add(new Option("Keine abgeschlossene Tour",""));
    else if(ids.some(id=>String(id)===previous))select.value=previous;
    for(const [id,target] of [["toolDiagnostics",null],["toolLab","diag-version"]]){
      $(id).disabled=!rides.length;
      $(id).onclick=async()=>{
        const selected=ids[select.selectedIndex];
        const ride=selected!=null && await dbRequest("readonly","get",selected);
        if(!ride){showToast("Diese Tour ist nicht mehr im Archiv.");return;}
        showDiagnostics(ride,"settings",target,()=>{setPage("settings");$(id).focus();});
      };
    }
  }
  async function openDetail(id){
    const r=await dbRequest("readonly","get",id);if(!r||r.activityType==="running")return;
    if(localDetailId!==r.id)localDetailId=null;
    lastDetailRide=r;
    const archived=r.status!=="recording"&&r.status!=="paused"&&r.id!==activeRide?.id;
    const c=calcRide(r),stops=c.stops,date=new Date(r.startedAt).toLocaleDateString("de-DE",{weekday:"long",day:"numeric",month:"long",year:"numeric"}),startTime=new Date(r.startedAt).toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit",second:"2-digit"}),endTime=Number.isFinite(r.endedAt)?new Date(r.endedAt).toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit",second:"2-digit"}):"–",weather=r.weather||null;
    selectedSpeedRow=null;
    detailSegments=analyzedRouteSegments(c);
    const hasGps=c.scan.acceptedIntervals>0;
    const hasDuration=Number.isFinite(r.startedAt)&&Number.isFinite(r.endedAt)&&r.endedAt>=r.startedAt;
    const duration=hasDuration?fmtTime((r.endedAt-r.startedAt)/1000):"–";
    detailRows=c.elevationProfile.samples.map(s=>({x:s.distanceM,y:s.elevationM,segment:s.segment,lat:s.lat,lon:s.lon}));
    const hasHeightSpan=hasElevationSpan(c.elevationProfile);
    const elevationCards=
      metric("Aufstieg",hasHeightSpan?Math.round(c.elevationGain)+" m":"–")+metric("Abstieg",hasHeightSpan?Math.round(c.elevationLoss)+" m":"–")+
      metric("Höchster Punkt",c.elevationMax===null?"–":Math.round(c.elevationMax)+" m")+
      metric("Tiefster Punkt",c.elevationMin===null?"–":Math.round(c.elevationMin)+" m")+
      metric("Höhenbereich",c.elevationRange===null?"–":Math.round(c.elevationRange)+" m")+
      metric("Netto-Höhenänderung",!hasHeightSpan||c.netElevationChange===null?"–":(c.netElevationChange>=0?"+":"")+Math.round(c.netElevationChange)+" m")+
      metric("Ø Steigung",c.gradeSamples?fmt(c.gradeAverage)+" %":"–")+
      metric("Max. Steigung",c.gradeSamples?fmt(Math.max(0,c.gradeMax))+" %":"–")+
      metric("Steilste Abfahrt",c.gradeSamples?fmt(Math.abs(Math.min(0,c.gradeMin)))+" %":"–")+
      metric("Längster Anstieg",c.longestClimb?fmt(c.longestClimb.distanceM/1000,2)+" km / +"+Math.round(c.longestClimb.gainM)+" m":"–")+
      metric("Höhengewinn je Bewegungsstunde",c.climbPerHour!==null?Math.round(c.climbPerHour)+" m/h":"–");
    const routeCards=
      metric("Max. vom Start",c.maxFromStartM===null?"–":fmt(c.maxFromStartM/1000,2)+" km")+
      metric("Luftlinie Start–Ziel",c.straightDistanceM===null?"–":fmt(c.straightDistanceM/1000,2)+" km")+
      metric("Strecken-Geradlinigkeit",c.routeStraightness===null?"–":fmt(c.routeStraightness,0)+" %");
    const timeCards=
      metric("Fahrzeit in Bewegung",hasGps?fmtTime(c.movingSeconds):"–")+
      metric("Dauer ohne manuelle Pausen",hasDuration?fmtTime(c.elapsedSeconds):"–")+
      metric("Stand- und Lückenzeit",hasDuration&&c.unknownSeconds!==null?fmtTime(c.stoppedSeconds):"–")+
      metric("Bewegungsanteil",hasGps&&hasDuration&&c.unknownSeconds!==null&&c.elapsedSeconds>0?fmt(c.movingRatio,0)+" %":"–")+
      metric("Schnellster voller Kilometer",c.fastestKilometerSeconds===null?"Kein zusammenhängender Kilometer":fmtTime(c.fastestKilometerSeconds))+
      metric("Erkannte Stopps",stops.count===null?"–":String(stops.count))+
      metric("Längster Stopp",stops.longestSeconds===null?"–":fmtTime(stops.longestSeconds));
    const speedCards=metric("Ø Geschwindigkeit",c.movingSeconds?fmt(c.averageSpeed)+" km/h":"–")+metric("Höchstes Intervalltempo",c.movingSeconds?fmt(c.maxSpeed)+" km/h":"–")+metric("Geschwindigkeits-Median",c.movingSeconds?fmt(c.medianSpeed)+" km/h":"–");
    const gpsQuality=!c.elevationProfile.validCount?"Keine Höhenmessung":c.elevationQuality==="high"?"Gut":c.elevationQuality==="medium"?"Mittel":"Eingeschränkt";
    const profile=c.elevationProfile;
    const accuracyNote=Number.isFinite(c.elevationAccuracy)
      ? "Median der gemeldeten vertikalen Genauigkeit ±"+fmt(c.elevationAccuracy)+" m"+(profile.missingAccuracyCount?" · "+profile.missingAccuracyCount+" Höhenpunkte mit unbekannter Genauigkeit":"")
      : "Vertikale Genauigkeit unbekannt";
    const autoWeather=weather&&weather.source&&String(weather.source).startsWith("open-meteo");
    $("rideDetail").innerHTML=
      '<div class="detail-header"><span class="eyebrow">'+"FAHRRADTOUR"+'</span><h1>'+escapeHtml(r.name||"Fahrradtour")+'</h1><p class="muted">'+date+'</p></div>'+
      (archived?'<button class="secondary-button" id="tourReplay">Replay ansehen</button>':'')+
      '<section class="ride-summary" aria-label="Fahrtübersicht">'+
      metric("Strecke",hasGps?fmt(c.distanceM/1000,2)+" km":"–")+
      metric("Fahrtdauer",duration)+metric("Ø in Bewegung",c.movingSeconds?fmt(c.averageSpeed)+" km/h":"–")+'</section>'+
      '<section class="detail-route-section"><div class="detail-section-heading"><span class="eyebrow">DEINE STRECKE</span></div><div class="detail-map detail-map-primary" id="detailMap" role="img" aria-label="Karte der aufgezeichneten Strecke"></div><div class="detail-route-legend"><span>● Start</span><span>● Ziel</span><span>'+detailSegments.length+' GPS-Abschnitte</span></div>'+
      (localDetailId===r.id?'<button class="map-tool-button" id="detailLoadTiles">Straßenkarte laden · Ausschnitt an OpenStreetMap senden</button>':'')+'</section>'+
      '<section class="panel detail-panel" id="activityAnalytics" aria-label="Interaktive Aktivitätsanalyse"></section>'+
      '<section class="detail-section"><div class="panel detail-panel"><span class="eyebrow">'+"FAHRTEMPO"+'</span><h3>'+"Geschwindigkeit über die Strecke"+'</h3><div class="chart-box" id="speedChart"></div><div class="metric-grid detail-metrics">'+speedCards+'</div></div></section>'+
      '<section class="detail-section"><div class="panel detail-panel weather-panel"><span class="eyebrow">WETTER WÄHREND DIESER AKTIVITÄT</span><h3>'+(weather?escapeHtml(weather.condition||"Wetter erfasst"):"Keine Wetterangabe")+'</h3><div class="metric-grid detail-metrics">'+metric("Temperatur",weather&&Number.isFinite(weather.temperatureC)?fmt(weather.temperatureC,1)+" °C":"–")+metric("Niederschlag",weather&&Number.isFinite(weather.precipitationMm)?fmt(weather.precipitationMm,1)+" mm":"Nicht verfügbar")+metric("Bewölkung",weather&&Number.isFinite(weather.cloudCoverPct)?fmt(weather.cloudCoverPct,0)+" %":"Nicht verfügbar")+metric("Quelle",weather?escapeHtml(weather.sourceLabel||"Fahrerangabe"):"Keine Angabe")+'</div><p>'+(autoWeather?"Wetterdaten am nächstgelegenen Stundenwert und an einer repräsentativen GPS-Position der Aktivität.":"Wetterangabe für diese Aktivität; Temperatur ist eine ungefähre Angabe.")+'</p></div></section>'+
      '<section class="detail-section"><div class="panel detail-panel"><span class="eyebrow">HÖHENPROFIL</span><h3>Höhenverlauf</h3><div class="chart-box" id="elevationChart"></div><p>Profilabdeckung: '+(c.distanceM?fmt(100*c.elevationProfile.coveredM/c.distanceM,0)+" % der gewerteten Strecke":"–")+'. GPS-Höhenqualität: '+gpsQuality+' · '+accuracyNote+'. Höhenmeter werden gefiltert und nicht als Barometer-Messung ausgegeben.</p></div></section>'+
      '<section class="detail-section panel detail-panel"><h3>Tempo je Streckenabschnitt</h3><label class="split-control" for="rideSplitLength">Abschnittslänge <select id="rideSplitLength"><option value="1000">1 km</option><option value="5000">5 km</option><option value="10000">10 km</option></select></label><div id="rideSplitChart"></div></section>'+
      '<section class="detail-section"><div class="panel detail-panel"><span class="eyebrow">GELÄNDE</span><h3>Steigungsprofil</h3><div class="chart-box" id="gradeChart"></div><div class="metric-grid detail-metrics">'+elevationCards+'</div>'+renderRideBreakdowns(c)+'</div></section>'+
      '<section class="detail-section"><div class="panel detail-panel"><span class="eyebrow">ROUTE</span><h3>Entfernung und Streckenform</h3><div class="metric-grid detail-metrics">'+routeCards+'</div><p>Geradlinigkeit wird nur angezeigt, wenn die Route ohne GPS-Lücken aufgezeichnet wurde. Bei einer Rundtour liegt sie naturgemäß nahe 0 %.</p></div></section>'+
      '<section class="detail-section"><div class="panel detail-panel"><span class="eyebrow">ZEIT & AUFZEICHNUNG</span><h3>Bewegungs- und Standzeiten</h3><div class="ride-time-strip"><div><span>START</span><strong>'+startTime+' Uhr</strong></div><div><span>ENDE</span><strong>'+endTime+' Uhr</strong></div></div>'+(hasDuration?renderTimeDistribution(c):"")+'<div class="metric-grid detail-metrics">'+timeCards+'</div><p>Bewegungszeit wird aus akzeptierten GPS-Intervallen berechnet. Ein Stopp zählt ab 10 Sekunden Stillstand (unter 1,5 km/h oder laut GPS-Geschwindigkeit stehend); GPS-Lücken werden nicht als Stopp gewertet, sind aber in der Stand- und Lückenzeit enthalten. Die Erkennung ist eine GPS-Näherung.</p></div></section>'+
      '<details class="panel more-info"><summary>Datenquellen und Sensorstatus</summary><div class="more-info-body"><div class="detail-source-list"><div><span>GPS-Positionen</span><strong>'+r.points.length+' gespeicherte Streckenpunkte</strong></div><div><span>GPS-Höhe</span><strong>'+c.elevationProfile.validCount+' verwertbare Höhenpunkte</strong></div><div><span>Barometer</span><strong>'+(c.elevationProfile.barometerCount?c.elevationProfile.barometerCount+" Höhenpunkte mit Barometerdaten":"Keine Barometerdaten")+'</strong></div><div><span>Kompass / Magnetometer</span><strong>Nicht in dieser PWA-Aufzeichnung gespeichert</strong></div><div><span>Gyroskop / Beschleunigung</span><strong>Nicht in dieser PWA-Aufzeichnung gespeichert</strong></div><div><span>Herzfrequenz / Leistung / Kadenz</span><strong>Keine Datenquelle vorhanden</strong></div></div><p>Das iPhone XR besitzt zusätzliche Sensorhardware. Safari/PWA kann sie jedoch nicht wie eine native iOS-App vollständig über Core Motion auslesen. VELOX zeigt daher nur Daten, die wirklich in dieser Tour gespeichert wurden.</p></div></details>'+
      (archived?'<section class="panel detail-section"><h3>Lokale Auswertung</h3><p>Aktive Berechnung: '+Core.versionOf(r)+'. '+sourceNote(r)+'</p>'+
      '<button class="secondary-button" id="openDiagnostics">Diagnosezentrum öffnen</button> <button class="secondary-button" id="previewAnalysis">Neuberechnung vergleichen</button> '+
      (r.analysisChange?'<button class="secondary-button" id="undoAnalysis">Letzte Übernahme rückgängig machen</button>':'')+
      '<div id="analysisPreview" aria-live="polite"></div></section>':'')+
      '<div class="tracking-actions"><button class="secondary-button" id="renameRide">Umbenennen</button><button class="secondary-button" id="exportGpx">GPX exportieren</button><button class="danger-outline" id="deleteRide">Aktivität löschen</button></div>';
    setPage("detail");
    analysisPaths=[];drawDetailMap();
    if(localDetailId===r.id)$("detailLoadTiles").onclick=async()=>{
      if(!navigator.onLine){showToast("Die Straßenkarte benötigt eine Internetverbindung.");return;}
      const available=await ensureLeaflet();
      if(available && currentPage==="detail" && lastDetailRide===r){
        localDetailId=null;$("detailLoadTiles").hidden=true;drawDetailMap();
      }
    };
    window.VELOXAnalyticsView?.detail($("activityAnalytics"),r,c.engine,setDetailHover,(kind,selection,legend)=>analysisMap(c.engine,kind,selection,legend));
    renderElevation(c,hasHeightSpan);
    renderSpeedProfile(c);
    renderGradeProfile(c);
    if(localDetailId!==r.id&&navigator.onLine&&!window.L)ensureLeaflet().then(restoreOnlineMaps);
    renderSplitChart(c,1000);
    $("rideSplitLength").addEventListener("change",event=>renderSplitChart(c,Number(event.target.value)));
    if(archived){
      $("openDiagnostics").onclick=()=>showDiagnostics(r,"settings",null,()=>openDetail(r.id));
      $("tourReplay").onclick=()=>showDiagnostics(r,"rides","diag-play",()=>openDetail(r.id));
    }
    if(archived)$("previewAnalysis").onclick=()=>previewAnalysis(r);
    if(archived&&r.analysisChange)$("undoAnalysis").onclick=()=>saveAnalysis(r,{analysisVersion:r.analysisChange.before.version,analysisChange:null});
    $("exportGpx").onclick=()=>exportGPX(r);
    $("renameRide").onclick=async()=>{
      const result=await openSheet({title:"Fahrradtour umbenennen",body:'<label class="vx-field">Name<input name="name" type="text" maxlength="80" required value="'+escapeHtml(r.name||"Fahrradtour")+'"></label>',actions:[{id:"save",label:"Speichern",primary:true},{id:"cancel",label:"Abbrechen",skip:true}]});
      const name=String(result.values.name||"").trim().slice(0,80);
      if(result.action!=="save"||!name)return;
      try{await editArchivedRide(r,{name});calcCache.clear();showToast("Name gespeichert.");await openDetail(id);}catch(error){console.error(error);showToast("Umbenennen fehlgeschlagen.");}
    };
    $("deleteRide").onclick=async()=>{
      const result=await openSheet({title:"Aktivität löschen?",body:'<p>Diese Aktivität wird dauerhaft von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.</p>',actions:[{id:"delete",label:"Endgültig löschen",primary:true},{id:"cancel",label:"Abbrechen",skip:true}]});
      if(result.action!=="delete")return;
      try{await dbRequest("readwrite","delete",r.id);calcCache.clear();showToast("Aktivität gelöscht.");setPage("rides");}
      catch(error){showToast(error.message||"Löschen fehlgeschlagen.");}
    };
  }
  function sourceNote(ride){
    const raw=ride.rawCapture;
    if(!raw)return "Ältere Fahrt: Nur gespeicherte Streckenpunkte sind verfügbar.";
    return raw.observations.length+" GPS-Beobachtungen im Original."+
      (raw.legacyPointCount?" Für "+raw.legacyPointCount+" ältere Punkte fehlen ursprüngliche Beobachtungen.":"");
  }
  async function saveAnalysis(ride,changes){
    try{
      await editArchivedRide(ride,{...changes,analysisRevision:(ride.analysisRevision||0)+1});
      calcCache.clear();
      await refresh();
      await openDetail(ride.id);
    }catch(error){showToast(error.message||"Speichern fehlgeschlagen.");}
  }
  function previewAnalysis(ride){
    const before=Core.summary(Core.analyze(ride));
    const after=Core.summary(Core.analyze(ride,{version:Core.CURRENT}));
    const rows=[
      ["Distanz",v=>fmt(v.distanceM,1)+" m"],
      ["Bewegungszeit",v=>fmtTime(v.movingSeconds)],
      ["Höchstes Intervalltempo",v=>v.maxSpeed===null?"–":fmt(v.maxSpeed)+" km/h"],
      ["Stopps",v=>v.stops??"–"],
      ["Höhengewinn",v=>v.gain===null?"–":fmt(v.gain,0)+" m"]
    ];
    const changed=before.version!==after.version;
    $("analysisPreview").innerHTML='<table><caption>Vorschau auf diesem Gerät</caption><thead><tr><th>Messwert</th><th>Aktiv · '+before.version+'</th><th>Vorschau · '+after.version+'</th></tr></thead><tbody>'+
      rows.map(([label,format])=>'<tr><th>'+label+'</th><td>'+format(before)+'</td><td>'+format(after)+'</td></tr>').join("")+
      '</tbody></table><p>'+after.rejected+' verworfene Beobachtungen. '+sourceNote(ride)+'</p>'+
      (changed?'<button class="primary-button" id="applyAnalysis">Diese Auswertung übernehmen</button>':'<p>Die aktuelle Version ist bereits aktiv.</p>');
    if(changed)$("applyAnalysis").onclick=()=>saveAnalysis(ride,{analysisVersion:after.version,analysisChange:{before,after}});
  }
  const nearRow=(rows,x,tolerance)=>{
    if(!rows.length)return null;
    const row=rows[Charts.nearestIndex(rows,x)];
    return Math.abs(row.x-x)<=tolerance?row:null;
  };
  const gradeRowsOf=(c)=>c.gradeSeries.map(g=>({x:g.distanceM,y:g.grade,segment:g.segment,elevationM:g.elevationM}));
  const gradeLabel=(g)=>(g>=0?"+":"−")+fmt(Math.abs(g),1)+" %";
  function detailProfile(kind,box,config){
    if(!window.VELOXAnalyticsView?.register(kind,box,config))Charts.profileChart(box,config);
  }
  function renderElevation(c,hasHeightSpan){
    const box=$("elevationChart");if(!box)return;
    const p=c.elevationProfile,gradeRows=gradeRowsOf(c);
    if(!hasHeightSpan){
      box.innerHTML='<div class="empty-state">Nicht genügend verlässliche GPS-Höhenpunkte für ein Profil vorhanden.</div>';
      return;
    }
    const climb=c.longestClimb;
    box.innerHTML='<div class="elevation-summary"><span class="elevation-stat">Aufstieg <strong>+'+Math.round(p.gain)+' m</strong></span><span class="elevation-stat">Abstieg <strong>−'+Math.round(p.loss)+' m</strong></span><span class="elevation-stat">Höhenbereich <strong>'+Math.round(p.minimum)+'–'+Math.round(p.maximum)+' m</strong></span></div>'+
      '<div class="vx-plot" id="elevationPlot"></div>'+
      '<div class="grade-profile-legend"><span><i class="grade-up"></i>Anstieg</span><span><i class="grade-flat"></i>Flach</span><span><i class="grade-down"></i>Gefälle</span><span class="legend-context">Farbe = Steigung</span></div>'+
      '<p class="elevation-footnote">Höhenprofil aus '+p.validCount+' von '+p.totalCount+' GPS-Punkten, über Strecke geglättet und alle '+p.stepM+' m abgetastet. Aufstieg und Abstieg zählen erst ab '+fmt(p.climbThresholdM,1)+' m echter Höhenänderung, damit GPS-Rauschen nicht als Höhenmeter zählt. Tippen wählt die Position auf der Karte. Zwei Finger zoomen, horizontales Ziehen verschiebt den Ausschnitt.</p>';
    detailProfile("height",$("elevationPlot"),{
      rows:detailRows,xMax:Math.max(1,p.distanceM),yTitle:"Höhe (m)",unit:"m",height:210,extremes:true,minPad:4,
      bands:climb?[{from:climb.startM,to:climb.endM,label:"Längster Anstieg"}]:[],
      colorAt:(a,b)=>{const g=nearRow(gradeRows,(a.x+b.x)/2,60);return g?Charts.gradeColor(g.y):"#8fa6b8";},
      tooltip:(row)=>{const g=nearRow(gradeRows,row.x,60);return [["Distanz",fmt(row.x/1000,2)+" km"],["Höhe",Math.round(row.y)+" m"],["Steigung",g?gradeLabel(g.y):"–"]];},
      onHover:row=>setDetailHover(row||selectedSpeedRow),
      ariaLabel:"Höhenprofil über "+fmt(p.distanceM/1000,1)+" Kilometer, Höhenbereich "+Math.round(p.minimum)+" bis "+Math.round(p.maximum)+" Meter."
    });
  }
  function renderGradeProfile(c){
    const box=$("gradeChart");if(!box)return;
    const rows=gradeRowsOf(c);
    if(!Charts||rows.length<2){
      box.innerHTML='<div class="empty-state">Für die Steigungsanalyse liegen nicht genügend verlässliche Höhenabschnitte vor.</div>';
      return;
    }
    const limit=Math.max(4,Math.ceil(rows.reduce((max,row)=>Math.max(max,Math.abs(row.y)),0)/2)*2);
    box.innerHTML='<div class="elevation-summary"><span class="elevation-stat">Ø Steigung <strong>'+fmt(c.gradeAverage)+' %</strong></span><span class="elevation-stat">Max. Anstieg <strong>+'+fmt(Math.max(0,c.gradeMax))+' %</strong></span><span class="elevation-stat">Max. Gefälle <strong>'+fmt(Math.abs(Math.min(0,c.gradeMin)))+' %</strong></span></div>'+
      '<div class="vx-plot" id="gradePlot"></div>'+
      '<div class="grade-profile-legend"><span><i class="grade-up"></i>Anstieg</span><span><i class="grade-flat"></i>Flach</span><span><i class="grade-down"></i>Gefälle</span></div>'+
      '<p class="elevation-footnote">Steigung = Höhenunterschied über mindestens 50 m Strecke aus geglätteten GPS-Höhen. Kurze Spitzen sind GPS-Näherungen, keine vermessenen Straßensteigungen. GPS-Lücken bleiben getrennt.</p>';
    detailProfile("grade",$("gradePlot"),{
      rows,xMax:Math.max(1,c.elevationProfile.distanceM),yTitle:"Steigung (%)",height:170,baseline:"zero",yMin:-limit,yMax:limit,
      yFormat:(v)=>fmt(v,0),
      colorAt:(a,b)=>Charts.gradeColor((a.y+b.y)/2),
      tooltip:(row)=>[["Distanz",fmt(row.x/1000,2)+" km"],["Steigung",gradeLabel(row.y)],["Höhe",Math.round(row.elevationM)+" m"]],
      onHover:row=>setDetailHover(row?nearRow(detailRows,row.x,60):selectedSpeedRow),
      ariaLabel:"Steigungsprofil, durchschnittlich "+fmt(c.gradeAverage)+" Prozent."
    });
  }
  function renderSpeedProfile(c){
    const box=$("speedChart");if(!box)return;
    const rows=Core.speedProfile(c);
    if(!rows.length){box.innerHTML='<div class="empty-state">Nicht genügend verlässliche GPS-Punkte für ein Geschwindigkeitsprofil vorhanden.</div>';return;}
    const sorted=rows.map(r=>r.y).sort((x,y)=>x-y),lo=sorted[Math.floor((sorted.length-1)*.1)]||0,hi=sorted[Math.floor((sorted.length-1)*.9)]||1;
    const color=v=>{const t=hi>lo?Math.max(0,Math.min(1,(v-lo)/(hi-lo))):.5;return "hsl("+(8+214*t).toFixed(0)+" 72% 62%)";};
    const gaps=new Set(rows.map(r=>r.segment)).size-1;
    box.innerHTML='<p class="speed-help">Tippe auf die Kurve, um die Stelle auf der Karte zu markieren.</p>'+
      '<div class="vx-plot" id="speedPlot"></div><p class="elevation-footnote">Die gestrichelte Linie zeigt dein Ø-Tempo in Bewegung. Die Kurve glättet bis zu fünf benachbarte Fahrintervalle.'+
      (gaps?' Unterbrechungen trennen die Kurve.':'')+'</p>';
    detailProfile("speed",$("speedPlot"),{rows,xMax:c.distanceM,yTitle:"km/h",unit:"km/h",height:180,yMin:0,snapMin:true,minPad:2,reference:c.averageSpeed,colorAt:(x,y)=>color((x.y+y.y)/2),
      tooltip:row=>[["Strecke",fmt(row.x/1000,2)+" km"],["Tempo",fmt(row.y)+" km/h"]],
      keepSelection:true,onHover:row=>{selectedSpeedRow=row;setDetailHover(row);},ariaLabel:"Geschwindigkeitsprofil, durchschnittlich "+fmt(c.averageSpeed)+" Kilometer pro Stunde."});
  }
  function renderSplitChart(c,length){
    const box=$("rideSplitChart");
    const splits=Core.splits(c.intervals,[1000,5000,10000].includes(length)?length:1000);
    if(!splits.length){
      $("rideSplitLength").disabled=true;
      box.innerHTML='<p class="empty-state">Keine auswertbaren Bewegungsabschnitte.</p>';
      return;
    }
    const max=splits.reduce((value,split)=>Math.max(value,split.averageSpeed),1);
    box.innerHTML='<ol class="split-chart" aria-label="Durchschnittstempo während der Bewegung je Abschnitt">'+splits.map(split=>
      '<li class="split-row"><span>Abschnitt '+split.number+' <small>'+fmt(split.distanceM/1000,2)+' km'+(split.complete?'':' · Rest')+'</small></span>'+
      '<span class="split-track" aria-hidden="true"><i style="width:'+split.averageSpeed/max*100+'%"></i></span>'+
      '<strong>'+fmt(split.averageSpeed)+' km/h</strong></li>'
    ).join("")+'</ol>';
  }
  function renderTimeDistribution(c){
    const totalSeconds=c.totalSeconds;
    if(!totalSeconds)return "";
    if(c.unknownSeconds===null)return "<p>Die gespeicherten GPS- und Pausenzeiten ergeben keine eindeutige Zeitaufteilung.</p>";
    const parts=[
      {label:"Bewegung",seconds:c.movingSeconds,key:"moving"},
      {label:"GPS-Stillstand",seconds:c.stoppedGpsSeconds,key:"standing"},
      {label:"GPS-Lücken über 30 s",seconds:c.gapSeconds,key:"gap"},
      {label:"Nicht zugeordnet",seconds:c.unknownSeconds,key:"unknown"},
      {label:"Manuell pausiert",seconds:c.pauseSeconds,key:"paused"}
    ];
    return '<div class="ride-time-bar" aria-hidden="true">'+parts.map(part=>
      '<i class="ride-time-'+part.key+'" style="width:'+part.seconds/totalSeconds*100+'%"></i>'
    ).join("")+'</div><ul class="ride-time-labels">'+parts.map(part=>
      '<li><i class="ride-time-'+part.key+'" aria-hidden="true"></i>'+part.label+' <strong>'+fmtTime(part.seconds)+'</strong></li>'
    ).join("")+'</ul><p>Die gesamte Fahrtdauer umfasst auch manuelle Pausen. Nicht zugeordnete Zeit umfasst etwa das Warten auf den ersten GPS-Punkt oder verworfene Messintervalle.</p>'+(c.unlocatedPauseSeconds>0?'<p>Für einen Teil der Pausendauer fehlen Start- und Endzeit. Ihre Zuordnung zu GPS-Intervallen ist unsicher.</p>':'');
  }
  /* ---------- Export / Import ---------- */
  function exportGPX(r){
    const pts=Array.isArray(r.points)?r.points:[],segments=validRouteSegments(pts,Core.ridePauses(r),true);
    if(!segments.length){showToast("Keine gültigen GPS-Punkte zum Export vorhanden.");return;}
    const esc=s=>String(s).replace(/[<>&'"]/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;","'":"&apos;",'"':"&quot;"}[c]));
    const trk=segments.map(segment=>'<trkseg>'+segment.map(p=>'<trkpt lat="'+p.lat+'" lon="'+p.lon+'">'+(Number.isFinite(p.alt)?'<ele>'+p.alt+'</ele>':'')+'<time>'+new Date(p.t).toISOString()+'</time></trkpt>').join("")+'</trkseg>').join("");
    downloadFile("velox-"+r.id+".gpx",'<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="VELOX" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>'+esc(r.name||"VELOX Aktivität")+'</name>'+trk+'</trk></gpx>',"application/gpx+xml");
  }
  function downloadFile(name,content,type){
    const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function exportBackup(){
    if(activeRide && activeRide.status!=="completed"){
      try{await persistActiveRide();}catch{
        showToast("Aktuelle Messpunkte konnten nicht gesichert werden. Bitte erneut exportieren.");return;
      }
    }
    const rides=await dbRequest("readonly","all");
    downloadFile("velox-backup-"+new Date().toISOString().slice(0,10)+".json",JSON.stringify({app:"VELOX",version:1,exportedAt:new Date().toISOString(),rides},null,2),"application/json");
    try{localStorage.setItem("velox-last-backup",String(Date.now()));}catch{}
    updateBackupHint(rides.length);
    showToast("Sicherung erstellt.");
  }
  function validImportedRide(ride){
    const optionalFinite=value=>value===undefined||value===null||Number.isFinite(value);
    return ride&&typeof ride==="object"&&ride.id!==undefined&&ride.id!==null&&String(ride.id).trim()!==""&&
      Number.isFinite(ride.startedAt)&&optionalFinite(ride.endedAt)&&optionalFinite(ride.pausedMs)&&optionalFinite(ride.pauseStarted)&&
      Core.validMetadata(ride)&&Array.isArray(ride.points)&&ride.points.every(point=>point&&Number.isFinite(point.lat)&&point.lat>=-90&&point.lat<=90&&
        Number.isFinite(point.lon)&&point.lon>=-180&&point.lon<=180&&Number.isFinite(point.t)&&
        ["alt","altAccuracy","pressureKPa","accuracy","speed"].every(key=>optionalFinite(point[key])));
  }
  async function importBackup(file){
    try{
      const data=JSON.parse(await file.text());
      if(data.app!=="VELOX"||!Array.isArray(data.rides))throw new Error("Ungültige VELOX-Sicherung");
      if(data.version!==1)throw new Error("Nicht unterstützte VELOX-Sicherungsversion");
      const existing=await dbRequest("readonly","all");
      const usedIds=new Set(existing.map(ride=>String(ride.id)));
      const imported=[];let remapped=0,skipped=0;
      data.rides.forEach((source,index)=>{
        if(!validImportedRide(source)){skipped++;return;}
        const originalId=String(source.id);let id=originalId;
        if(usedIds.has(id)){
          const base=originalId+"-import-"+Date.now()+"-"+index;
          id=base;let suffix=1;
          while(usedIds.has(id))id=base+"-"+suffix++;
          remapped++;
        }
        usedIds.add(id);
        const ride={...source,id,points:source.points.map(point=>({...point}))};
        if(id!==originalId)ride.importedFromId=originalId;
        imported.push(ride);
      });
      await dbAddMany(imported);
      calcCache.clear();
      await refresh();
      const parts=[imported.length+" Aktivität(en) hinzugefügt."];
      if(remapped)parts.push(remapped+" doppelte ID(s) angepasst");
      if(skipped)parts.push(skipped+" ungültige Aktivitäten übersprungen");
      showToast(parts.join(" "));
    }catch(e){
      console.error(e);showToast("Import fehlgeschlagen. Vorhandene Touren wurden nicht überschrieben.");
    }
  }

  /* ---------- Start & Ereignisse ---------- */
  $("personalBase")?.addEventListener("toggle",()=>{if($("personalBase").open)renderPersonalMap();});
  $("mapDateFilter")?.addEventListener("change",()=>{renderMapRideFilters(selectedMapRides());updatePersonalMapLayers();});
  $("mapFit")?.addEventListener("click",fitPersonalMap);
  $("mapHeatToggle")?.addEventListener("click",()=>{personalHeatVisible=!personalHeatVisible;updatePersonalMapLayers();});
  $("mapFollow")?.addEventListener("click",()=>{
    setFollow(!followLive);
    const last=activeRide&&lastValid(activeRide.points);
    if(followLive&&liveMap&&last)liveMap.setView([last.lat,last.lon],Math.max(liveMap.getZoom(),15));
  });
  $("startRide")?.addEventListener("click",()=>setPage("track"));
  $("trackStartRide")?.addEventListener("click",()=>openRecording(true).catch(()=>showToast("Aufzeichnung konnte nicht geöffnet werden.")));
  document.addEventListener("visibilitychange",()=>{
    if(!activeRide||activeRide.status==="completed")return;
    if(document.visibilityState==="hidden"){
      // Letzten Stand sichern, bevor iOS den Tab möglicherweise anhält.
      persistActiveRide().catch(error=>console.error("Checkpoint fehlgeschlagen:",error));
    }else{
      if(activeRide.status==="recording"){
        // Nach Rückkehr aus Sperrbildschirm/App-Wechsel den iOS-GPS-Watcher neu abonnieren.
        startWatching();
        acquireWakeLock();
        $("trackingStatus").textContent="GPS-Verbindung wird aktualisiert …";
      }
      updateLive(true);scheduleLiveClock();
    }
  });
  window.addEventListener("pageshow",()=>{
    if(activeRide&&activeRide.status==="recording"&&document.visibilityState==="visible"){
      startWatching();acquireWakeLock();
    }
  });
  window.addEventListener("pagehide",()=>{
    if(activeRide && activeRide.status!=="completed")persistActiveRide().catch(error=>console.error("Letzter Checkpoint fehlgeschlagen:",error));
  });
  $("pauseRide").addEventListener("click",pauseRide);
  $("stopRide").addEventListener("click",stopRide);
  $("exportBackup").addEventListener("click",exportBackup);
  $("importBackup").addEventListener("click",()=>$("backupFile").click());
  $("backupFile").addEventListener("change",e=>{const file=e.target.files[0];e.target.value="";if(file)return importBackup(file);});
  $("deleteAll").addEventListener("click",async()=>{
    if(activeRide){showToast("Beende zuerst die aktive Tour.");return;}
    const result=await openSheet({title:"Alle Aktivitäten löschen?",body:'<p>Alle lokal gespeicherten VELOX-Aktivitäten werden unwiderruflich von diesem Gerät entfernt. Erstelle vorher eine Sicherung, wenn du die Daten behalten möchtest.</p>',actions:[{id:"delete",label:"Alles löschen",primary:true},{id:"cancel",label:"Abbrechen",skip:true}]});
    if(result.action!=="delete")return;
    if(activeRide){showToast("Beende zuerst die aktive Tour.");return;}
    try{
      await dbRequest("readwrite","clear");
      calcCache.clear();
      await refresh();
      showToast("Alle lokalen Tourdaten gelöscht.");
    }catch(error){console.error(error);showToast(error.message||"Tourarchiv konnte nicht aktualisiert werden.");}
  });
  $("installHint").addEventListener("click",()=>showToast('Safari: Teilen → „Zum Home-Bildschirm“ hinzufügen.'));
  async function recoverUnfinishedRide(){
    const rides=await allRides();
    const unfinished=rides.find(ride=>!ride.endedAt&&(ride.status==="recording"||ride.status==="paused"));
    if(!unfinished)return;
    const now=Date.now(),lastPoint=unfinished.points?.length?unfinished.points[unfinished.points.length-1].t:unfinished.startedAt;
    if(!Array.isArray(unfinished.pauseIntervals))unfinished.pauseIntervals=[];
    if(unfinished.status==="recording"){
      const gapStart=Number.isFinite(lastPoint)?lastPoint:now;
      if(now>gapStart){unfinished.pausedMs=(unfinished.pausedMs||0)+(now-gapStart);unfinished.pauseIntervals.push({startedAt:gapStart,endedAt:now});}
    }else if(unfinished.pauseStarted&&now>unfinished.pauseStarted){
      unfinished.pausedMs=(unfinished.pausedMs||0)+(now-unfinished.pauseStarted);
      const openPause=unfinished.pauseIntervals[unfinished.pauseIntervals.length-1];
      if(openPause&&openPause.endedAt===null)openPause.endedAt=now;
    }
    unfinished.status="paused";unfinished.pauseStarted=now;
    dopplerSeen=(unfinished.points||[]).some(p=>p&&Number.isFinite(p.speed)&&p.speed>=1);
    unfinished.pauseIntervals.push({startedAt:now,endedAt:null});
    activeRide=unfinished;

    await persistActiveRide();syncTrackStartButton();
    $("pauseRide").disabled=false;$("stopRide").disabled=false;$("pauseRide").textContent="Fortsetzen";
    $("trackingStatus").textContent="Unterbrochene Aktivität wiederhergestellt · pausiert";$("trackingDot").style.background="#d9b879";
    setPage("track");drawLive(activeRide.points,true);updateLive(true);
    showToast("Eine nicht abgeschlossene Aktivität wurde wiederhergestellt.");
    return true;
  }
  function setStorageStatus(ok){
    const el=$("storageStatus");if(!el)return;
    el.textContent=ok===true?"Dauerhafter Speicher: aktiv – der Browser räumt deine Aktivitäten nicht von selbst auf."
      :ok===false?"Dauerhafter Speicher: vom Browser nicht zugesagt. Bitte regelmäßig eine Sicherung exportieren."
      :"Dauerhafter Speicher: wird von diesem Browser nicht unterstützt. Bitte regelmäßig eine Sicherung exportieren.";
  }
  async function requestPersistentStorage(){
    try{
      if(!(navigator.storage&&navigator.storage.persist)){setStorageStatus(null);return;}
      const already=navigator.storage.persisted?await navigator.storage.persisted():false;
      setStorageStatus(already||await navigator.storage.persist());
    }catch{setStorageStatus(null);}
  }
  async function init(){
    try{db=await openDB();await openRecording(false);await refresh();}
    catch(e){showToast("Lokale Datenbank konnte nicht geöffnet werden.");console.error(e);}
    requestPersistentStorage();
    if("serviceWorker" in navigator&&location.protocol.startsWith("http"))navigator.serviceWorker.register("./sw.js").catch(()=>{});
    if(navigator.onLine && currentPage==="track")ensureTrackMap();
    else renderOfflineRoute("liveMap",[]);
    window.addEventListener("online",()=>{
      if(activeRide&&$("trackingStatus"))$("trackingStatus").textContent="Verbindung wieder da · GPS-Aufzeichnung läuft lokal weiter";
      if(currentPage==="detail" && localDetailId!==lastDetailRide?.id)ensureLeaflet().then(restoreOnlineMaps);
      else if(currentPage==="track")ensureTrackMap();
    });
    window.addEventListener("offline",()=>{
      flushPendingFixes();
      if(currentPage==="detail"&&detailMap)drawDetailMap();
      if(activeRide&&$("trackingStatus"))$("trackingStatus").textContent="Offline · GPS-Aufzeichnung wird lokal gespeichert";
    });
    updateSensorStatus(null);
    syncTrackStartButton();
    setFollow(true);
    if(window.VELOXSensors)window.VELOXSensors.subscribe(()=>{if(activeRide&&activeRide.status==="recording")$("trackingStatus").textContent="Barometerdaten empfangen";});
  }
  window.VELOXApp=Object.freeze({version:APP_VERSION});
  init();
})();
