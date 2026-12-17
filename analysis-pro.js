/* VELOX Pro Analysis 0.9.0 — read-only ride analytics
   Rechnet mit demselben Kern (ride-core.js) wie Tourdetail und Wrapped, damit alle Zahlen übereinstimmen. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const fmt = (value, digits = 1) => Number(value || 0).toLocaleString("de-DE", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
  const fmtTime = (seconds) => {
    const total = Math.max(0, Math.floor(seconds || 0));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const remainder = total % 60;
    return [hours, minutes, remainder].map((part) => String(part).padStart(2, "0")).join(":");
  };
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  function analyzeRide(ride, splitKm, cached) {
    const Core = window.VELOXCore;
    if (!Core) throw new Error("Rechenkern (ride-core.js) nicht geladen.");
    const c = cached ?? Core.analyze(ride);
    const points = c.points;
    const e = c.elevationProfile;

    const gradeBands = Core.gradeBands(c.gradeSeries);
    const speedZones = c.speedZones;
    const splitLengthM = Math.max(500, (Number(splitKm) || 5) * 1000);
    const splits = Core.splits(c.intervals, splitLengthM);

    const {intervalCount,acceptedIntervalCount,acceptedRatio,goodAccuracyRatio,acceptedSegments,quality}=Core.intervalQuality(c);

    return {
      ride,
      points,
      distanceM: c.distanceM,
      movingSeconds: c.movingSeconds,
      totalSeconds: c.totalSeconds,
      pauseSeconds: c.pauseSeconds,
      unknownSeconds: c.unknownSeconds,
      elapsedSeconds: c.elapsedSeconds,
      stoppedSeconds: c.stoppedSeconds,
      stoppedGpsSeconds: c.stoppedGpsSeconds,
      gapSeconds: c.gapSeconds,
      averageSpeed: c.averageSpeed,
      overallAverage: c.overallAverage,
      maxSpeed: c.maxSpeed,
      p90Speed: c.p90Speed,
      p95Speed: c.p95Speed,
      p99Speed: c.p99Speed,
      medianSpeed: c.medianSpeed,
      speedZones,
      elevation: {
        coveredM:e.coveredM, samples: e.samples, gain: e.gain, loss: e.loss, min: e.minimum, max: e.maximum,
        medianAccuracy: e.medianAccuracy, validCount: e.validCount, totalPoints: points.length,
        averageGrade: c.gradeAverage, gradeBands, gradeDistance: c.gradeDistanceM,
        quality: e.quality, spikesRejected: e.spikesRejected || 0
      },
      splits,
      quality,
      acceptedSegments,
      acceptedIntervalCount,
      intervalCount,
      acceptedRatio,
      rejected: c.rejected,
      goodAccuracyRatio
    };
  }
  function dateLabel(timestamp) {
    return Number.isFinite(timestamp)
      ? new Date(timestamp).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" })
      : "Unbekanntes Datum";
  }
  function card(label, value, note) {
    return '<article class="vx-pro-card"><span>' + label + '</span><strong>' + value + '</strong><small>' + (note || "") + '</small></article>';
  }
  function progressRow(label, value, total, note) {
    const percent = total > 0 ? Math.max(0, Math.min(100, value / total * 100)) : 0;
    return '<div class="vx-pro-bar-row"><div><span>' + label + '</span><strong>' + fmt(value / 60, 1) + ' min · ' + fmt(percent, 0) + ' %</strong></div><div class="vx-pro-track"><i style="width:' + percent + '%"></i></div>' + (note ? '<small>' + note + '</small>' : '') + '</div>';
  }
  function renderSingle(result, splitKm) {
    const e = result.elevation;
    const qualityNote = result.goodAccuracyRatio === null
      ? "GPS-Genauigkeit wurde vom Gerät nicht für alle Punkte gemeldet."
      : fmt(result.goodAccuracyRatio * 100, 0) + " % der gemeldeten Positionsgenauigkeiten liegen bei höchstens 20 m.";
    const cards = [
      card("Strecke", result.acceptedIntervalCount ? fmt(result.distanceM / 1000) + " km" : "–", result.acceptedSegments + " Bewegungsabschnitte"),
      card("Bewegungszeit", result.acceptedIntervalCount ? fmtTime(result.movingSeconds) : "–", "Nur gültige Fahrintervalle"),
      card("Aufzeichnungsdauer", fmtTime(result.totalSeconds), "Einschließlich manueller Pausen"),
      card("Manuelle Pausen", fmtTime(result.pauseSeconds), "Gespeicherte Pausendauer"),
      card("Dauer ohne manuelle Pausen", fmtTime(result.elapsedSeconds), "Bezug für den Aktivitätsdurchschnitt"),
      card("Stand- / Lückenzeit", result.unknownSeconds === null ? "–" : fmtTime(result.stoppedSeconds), result.unknownSeconds === null ? "Widersprüchliche Zeitangaben" : "GPS-Stillstand, GPS-Lücken und übrige Zeit ohne Bewegung"),
      card("Ø während der Fahrt", result.movingSeconds ? fmt(result.averageSpeed) + " km/h" : "–", "Distanz ÷ Bewegungszeit"),
      card("Ø ohne manuelle Pausen", result.elapsedSeconds && result.acceptedIntervalCount ? fmt(result.overallAverage) + " km/h" : "–", "Distanz ÷ Dauer ohne Pausen"),
      card("Höchstes Intervalltempo", result.movingSeconds ? fmt(result.maxSpeed) + " km/h" : "–", "Größter akzeptierter Wert aus Position und Zeit"),
      card("Tempo P90 / P95 / P99", result.p95Speed === null ? "–" : [result.p90Speed, result.p95Speed, result.p99Speed].map(v => fmt(v)).join(" / ") + " km/h", "Perzentile der akzeptierten Bewegungsintervalle"),
      card("Aufstieg / Abstieg", e.coveredM ? "+" + Math.round(e.gain) + " / −" + Math.round(e.loss) + " m" : "–", e.validCount + " gültige Höhenpunkte"),
      card("Höchster / tiefster Punkt", e.max === null ? "–" : Math.round(e.max) + " / " + Math.round(e.min) + " m", "Aus geglätteten GPS-Höhenwerten"),
      card("Höhenqualität", e.quality==="high"?"Hoch":e.quality==="medium"?"Mittel":e.quality==="low"?"Begrenzt":"Nicht bewertet",
        e.medianAccuracy===null?"Keine verlässliche vertikale Genauigkeit gemeldet.": "Median der gemeldeten vertikalen Ungenauigkeit: "+fmt(e.medianAccuracy)+" m"),
      card("Ø Steigung", e.averageGrade === null ? "–" : fmt(e.averageGrade) + " %", "Steigung über mindestens 50 m Strecke"),
      card("Höhen-Ausreißer", String(e.spikesRejected||0), "Robust erkannte GPS-Höhenspitzen ausgelassen")
    ].join("");
    const zoneRows = result.speedZones.map((zone) =>
      progressRow(zone.label, zone.seconds, result.movingSeconds, "Anteil an der erkannten Bewegungszeit")
    ).join("");
    const gradeTotal = e.gradeDistance || e.gradeBands.reduce((sum, band) => sum + band.distance, 0);
    const gradeColors = ["#5799df", "#79a9d0", "#9aaab5", "#d99b78", "#df7774"];
    const gradeRows = e.gradeBands.map((band, index) => {
      const percent = gradeTotal > 0 ? band.distance / gradeTotal * 100 : 0;
      return '<div class="vx-pro-grade-item"><div class="vx-pro-grade-row"><span>' + band.label +
        '</span><strong>' + fmt(band.distance / 1000, 2) + ' km · ' + fmt(percent, 0) + ' %</strong></div>' +
        '<div class="vx-pro-grade-track"><i style="width:' + Math.max(0, Math.min(100, percent)).toFixed(2) +
        '%;background:' + gradeColors[index] + '"></i></div></div>';
    }).join("");
    const splitRows = result.splits.length
      ? result.splits.map((split) =>
        '<tr><td>' + split.number + (split.complete ? '' : ' (Rest)') + '</td><td>' + fmt(split.distanceM / 1000, 2) + ' km</td><td>' +
        fmtTime(split.movingSeconds) + '</td><td>' + fmt(split.averageSpeed) + ' km/h</td></tr>'
      ).join("")
      : '<tr><td colspan="4">Nicht genügend gültige GPS-Daten für Splits.</td></tr>';
    const rejected = result.rejected;
    const rejectionRows = [
      ["Zeitstempel ungültig", rejected.clock],
      ["GPS-Lücke über 30 Sekunden", rejected.gap],
      ["Positionssprung über 150 m", rejected.jump],
      ["Unplausibles Tempo über 100 km/h", rejected.speed],
      ["Positionsgenauigkeit schlechter als 80 m", rejected.accuracy],
      ["Ungültiger GPS-Punkt", rejected.invalid]
    ].map((row) => '<div class="vx-pro-audit-row"><span>' + row[0] + '</span><strong>' + row[1] + '</strong></div>').join("");
    return '<div class="vx-pro-cards">' + cards + '</div>' +
      '<div class="vx-pro-columns"><section class="vx-pro-subpanel"><h4>Tempoverteilung</h4>' + zoneRows +
      '</section><section class="vx-pro-subpanel"><h4>Steigungsverteilung</h4>' + gradeRows +
      '<p class="vx-pro-note">Aus GPS-Höhenwerten; ohne echte Höhenmessdaten werden keine Steigungen ergänzt.</p></section></div>' +
      '<section class="vx-pro-subpanel"><div class="vx-pro-heading-row"><h4>' + fmt(splitKm, 0) + '-km-Splits</h4><span>Bewegungszeit je Abschnitt, fortlaufend über die gültige Strecke</span></div>' +
      '<div class="vx-pro-table-wrap"><table class="vx-pro-table"><thead><tr><th>Split</th><th>Distanz</th><th>Zeit</th><th>Ø Tempo</th></tr></thead><tbody>' + splitRows +
      '</tbody></table></div></section>' +
      '<section class="vx-pro-subpanel"><h4>GPS-Datenprüfung</h4><div class="vx-pro-quality"><strong>' + result.quality +
      '</strong><span>' + fmt(result.acceptedRatio * 100, 0) + ' % der Zeit-/Punktintervalle akzeptiert · ' + qualityNote +
      '</span></div><div class="vx-pro-audit-grid">' + rejectionRows + '</div><p class="vx-pro-note">' +
      result.acceptedIntervalCount + ' gültige Intervalle von ' + result.intervalCount + '. GPS-Lücken: ' +
      fmt(result.gapSeconds / 60, 1) + ' min. Erkannte Standzeit aus kurzen GPS-Schritten: ' +
      fmt(result.stoppedGpsSeconds / 60, 1) + ' min.</p></section>';
  }
  function renderArchive(entries) {
    const total = window.VELOXAnalytics.aggregate(entries);
    const elapsed = entries.reduce((sum, entry) => sum + entry.calc.elapsedSeconds, 0);
    const loss = total.lossM;
    function highest(key, eligible) {
      return entries.reduce((best,entry) => eligible(entry.calc) && (!best || entry.calc[key] > best.calc[key]) ? entry : best, null);
    }
    const longest = highest("distanceM", c => c.distanceM > 0);
    const fastest = highest("averageSpeed", c => c.movingSeconds > 0);
    const climbing = highest("elevationGain", c => c.elevationProfile.coveredM > 0);
    const records = [
      ["Längste Tour", longest, longest ? fmt(longest.calc.distanceM / 1000) + " km" : "–"],
      ["Höchster Aufstieg", climbing, climbing ? "+" + Math.round(climbing.calc.elevationGain) + " m" : "–"],
      ["Höchstes Ø-Fahrtempo", fastest, fastest ? fmt(fastest.calc.averageSpeed) + " km/h" : "–"]
    ].map((row) => '<div class="vx-pro-record"><span>' + row[0] + '</span><strong>' + row[2] +
      '</strong><small>' + (row[1] ? escapeHtml(row[1].ride.name || "Fahrradtour") + " · " + dateLabel(row[1].ride.startedAt) : "Noch keine Tour") +
      '</small></div>').join("");
    return '<div class="vx-pro-cards">' +
      card("Touren", total.count, "Lokal gespeicherte Fahrten") +
      card("Gesamtdistanz", display(total.distanceM,"distanceM"), "Nur plausible GPS-Abschnitte") +
      card("Bewegungszeit", total.positioned ? fmtTime(total.movingSeconds) : "–", "Summe der erkannten Fahrintervalle") +
      card("Aufstieg / Abstieg", total.covered ? "+" + Math.round(total.gainM) + " / −" + Math.round(loss) + " m" : "–", "Gefilterte GPS-Höhenwerte") +
      card("Ø Fahrtempo", display(total.averageKmh,"averageKmh"), "Gesamtdistanz ÷ Bewegungszeit") +
      card("Dauer ohne manuelle Pausen", fmtTime(elapsed), "Pausen abgezogen") +
      '</div><section class="vx-pro-subpanel"><h4>Deine Archiv-Rekorde</h4><div class="vx-pro-record-grid">' + records +
      '</div></section><p class="vx-pro-note">Die Summe umfasst die abgeschlossenen Touren im gewählten Zeitraum. Fehlende oder unplausible GPS-Abschnitte werden nicht als Strecke gezählt.</p>';
  }
  const fields={
    distanceM:["Distanz",1000,"km"],gainM:["Höhengewinn",1,"m"],movingSeconds:["Bewegungszeit",60,"min"],
    averageKmh:["Ø Fahrtempo",1,"km/h"],count:["Fahrten",1,""]
  };
  function display(value,field){
    const [,scale,unit]=fields[field];
    return Number.isFinite(value)?fmt(value/scale,field==="count"||field==="gainM"?0:1)+" "+unit:"–";
  }
  function bars(host,items,field,onPick){
    const max=items.reduce((n,item)=>Math.max(n,item.value??0),0);
    host.innerHTML=items.length?'<div class="analytics-bars">'+items.map((item,i)=>
      '<button type="button" class="analytics-bar" data-bar="'+i+'"><span>'+escapeHtml(item.label)+'</span><i aria-hidden="true"><b style="width:'+
      (max && Number.isFinite(item.value)?Math.max(0,item.value/max*100):0)+'%"></b></i><strong>'+display(item.value,field)+'</strong></button>').join("")+
      '</div><p class="small-note" role="status"></p>':'<p class="empty-state">Keine abgeschlossenen Fahrten in diesem Zeitraum.</p>';
    host.onclick=event=>{
      const target=event.target.closest("[data-bar]");
      if(!target)return;
      const item=items[Number(target.dataset.bar)];
      host.querySelector('[role="status"]').textContent=item.label+" · "+fields[field][0]+" "+display(item.value,field)+" · "+item.note;
      if(onPick)onPick(item);
    };
  }

  function dashboard(entries,openDetail,refresh,compare){
    const A=window.VELOXAnalytics,period=$("analyticsPeriod"),start=$("analyticsStart"),end=$("analyticsEnd");
    const select=$("vxProRide"),advanced=$("analyticsAdvanced");
    if(!start.value)start.value=A.dateKey(new Date(entries[0]?.ride.startedAt??Date.now()));
    if(!end.value)end.value=start.value;
    let visible=[];
    function selected(){return visible.find(entry=>String(entry.ride.id)===select.value);}
    function showAdvanced(){
      const current=selected(),split=Number($("vxProSplit").value)||5;
      $("analyticsOpen").disabled=!current;
      if(!advanced.open)return;
      const host=$("vxProResult");
      if(current)host.innerHTML=renderSingle(analyzeRide(current.ride,split,current.calc),split);
      else if(visible.length)host.innerHTML=renderArchive(visible);
      else host.textContent="Keine auswertbaren Fahrten.";
    }
    function render(){
      const unit=period.value||"all",group=$("analyticsGroup").value||"month",field=$("analyticsMetric").value||"distanceM";
      $("analyticsStartField").hidden=unit==="all";$("analyticsEndField").hidden=unit!=="custom";
      const range=A.period(start.value,unit,end.value);
      $("analyticsPaging").hidden=unit==="all" || !range;
      function shift(direction){
        const first=new Date(range.start),after=new Date(range.end);
        if(unit==="year")first.setFullYear(first.getFullYear()+direction);
        else if(unit==="month")first.setMonth(first.getMonth()+direction);
        else{
          const civil=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate());
          const days=Math.round((civil(after)-civil(first))/86400000);
          first.setDate(first.getDate()+direction*days);
          if(unit==="custom"){after.setDate(after.getDate()+direction*days-1);end.value=A.dateKey(after);}
        }
        start.value=A.dateKey(first);render();
      }
      $("analyticsPrev").onclick=()=>shift(-1);$("analyticsNext").onclick=()=>shift(1);
      const {entries:filtered,buckets,summary:s}=A.calendar(entries,range,group);
      visible=filtered;
      $("analyticsSummary").innerHTML=range?'<div class="analytics-kpis">'+
        card("Gewertete Strecke",display(s.distanceM,"distanceM"),s.positioned+" von "+s.count+" Touren mit gültigen Intervallen")+
        card("In Bewegung",display(s.movingSeconds,"movingSeconds"),"Ø "+display(s.averageKmh,"averageKmh"))+
        card("Höhengewinn",display(s.gainM,"gainM"),s.covered+" von "+s.count+" Touren mit Höhenstrecke")+
        '</div>':'<p role="alert">Bitte einen gültigen Zeitraum mit Ende ab dem Beginn wählen.</p>';
      const label={day:"Tag",week:"Woche ab",month:"Monat",year:"Jahr"}[group];
      bars($("analyticsHistory"),buckets.map(b=>({label:label+" "+(group==="month"?b.key.slice(0,7):group==="year"?b.key.slice(0,4):b.key),
        value:b[field],note:b.count+" Fahrten, "+b.covered+" mit Höhenstrecke"})),field);
      const previous=select.value;
      const options=visible.map(({ride})=>
        '<option value="'+escapeHtml(ride.id)+'">'+escapeHtml(ride.name||"Fahrradtour")+" · "+dateLabel(ride.startedAt)+'</option>').join("");
      select.innerHTML='<option value="">Zeitraum gesamt</option>'+options;
      if(visible.some(({ride})=>String(ride.id)===previous))select.value=previous;
      for(const [i,id] of ["analyticsA","analyticsB"].entries()){
        const choice=$(id),old=choice.value;
        choice.innerHTML=options;
        if(visible.some(e=>String(e.ride.id)===old))choice.value=old;
        else choice.selectedIndex=Math.min(i,visible.length-1);
      }
      const showPair=()=>{
        const pair=[$("analyticsA").value,$("analyticsB").value];
        const rides=[...new Set(pair)].map(id=>visible.find(e=>String(e.ride.id)===id)?.ride).filter(Boolean);
        compare(rides,$("analyticsPair"));
      };
      $("analyticsA").onchange=$("analyticsB").onchange=showPair;
      showPair();
      bars($("analyticsCompare"),visible.map(entry=>({id:entry.ride.id,label:entry.ride.name||"Fahrradtour",value:A.aggregate([entry])[field],
        note:dateLabel(entry.ride.startedAt)})),field,item=>{select.value=String(item.id);showAdvanced();});
      showAdvanced();
    }
    for(const id of ["analyticsPeriod","analyticsStart","analyticsEnd","analyticsGroup","analyticsMetric"])$(id).onchange=render;
    select.onchange=$("vxProSplit").onchange=advanced.ontoggle=showAdvanced;
    $("analyticsOpen").onclick=()=>{const entry=selected();if(entry)openDetail(entry.ride.id);};
    $("vxProRefresh").onclick=refresh;
    render();
  }
  window.VELOXProAnalysis=Object.freeze({version:"0.16.0",analyzeRide,dashboard});
})();
