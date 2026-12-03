/* Private Live dashboard, annual story and isolated PNG canvas. */
(()=>{
  "use strict";
  const $=id=>document.getElementById(id);
  const number=(v,d=1)=>v==null?"–":v.toLocaleString("de-DE",{maximumFractionDigits:d});
  const km=m=>m==null?"–":number(m/1000,2)+" km";
  const metres=m=>m==null?"–":number(m,0)+" m";
  const duration=s=>s==null?"–":s<60?number(s,0)+" s":s<3600?Math.floor(s/60)+" min":Math.floor(s/3600)+" h "+Math.floor(s%3600/60)+" min";
  const monthName=i=>new Date(2000,i,1).toLocaleDateString("de-DE",{month:"long"});
  const month=k=>new Date(k+"-01T12:00:00").toLocaleDateString("de-DE",{month:"long",year:"numeric"});
  const day=t=>new Date(t).toLocaleDateString("de-DE");
  const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;};
  function button(text,click,icon){
    const b=node("button",text);b.type="button";b.onclick=click;
    if(icon){
      const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),use=document.createElementNS(ns,"use");
      svg.setAttribute("class","ui-icon");svg.setAttribute("aria-hidden","true");use.setAttribute("href","#wr-"+icon);svg.append(use);b.prepend(svg);
    }return b;
  }
  function section(title){const el=node("section",null,"wr-block");el.append(node("h3",title));return el;}
  const hueFor=(year,count)=>(year*47+count*13)%360;
  function topography(host,seed){
    const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
    svg.setAttribute("class","wr-topo");svg.setAttribute("aria-hidden","true");svg.setAttribute("viewBox","-130 -100 260 200");
    for(let i=1;i<=16;i++){
      const path=document.createElementNS(ns,"path"),points=[];
      for(let j=0;j<90;j++){const a=j*Math.PI/45,r=i*8*(1+.13*Math.sin(3*a+seed)+.08*Math.sin(5*a));
        points.push((j?"L":"M")+(r*Math.cos(a)).toFixed(1)+" "+(.77*r*Math.sin(a)).toFixed(1));}
      path.setAttribute("d",points.join(" ")+"Z");svg.append(path);
    }host.prepend(svg);
  }
  function contours(ctx,w,h,seed){
    ctx.save();ctx.translate(w*.89,h*.27);ctx.strokeStyle="#68cebc55";ctx.lineWidth=2;
    for(let i=1;i<=16;i++){ctx.beginPath();
      for(let j=0;j<=96;j++){
        const a=j*Math.PI/48,r=(i+1)*11*(1+.12*Math.sin(3*a+seed)+.08*Math.cos(5*a));
        const x=Math.cos(a)*r,y=Math.sin(a)*r*.77;j?ctx.lineTo(x,y):ctx.moveTo(x,y);
      }ctx.closePath();ctx.stroke();
    }ctx.restore();
  }
  // Nur diese vier Jahreskennzahlen gelangen auf die neu gezeichnete Fläche.
  function preview({year,totalM,longestM,activeMonths,preview:provisional,type,count,growth},collectible=false){
    const dialog=$("wrappedPreview"),canvas=$("wrappedCanvas"),ctx=canvas.getContext("2d");
    if(!ctx)return;
    const months=activeMonths.map(monthName);
    const lines=[];
    ctx.font="bold 46px system-ui";
    for(const month of months){
      const last=lines.length-1;
      if(last>=0&&ctx.measureText(lines[last]+", "+month).width<922)lines[last]+=", "+month;
      else lines.push(month);
    }
    canvas.height=750+60*Math.max(1,lines.length);
    ctx.fillStyle="#102332";ctx.fillRect(0,0,canvas.width,canvas.height);
    const write=(value,y,size,color,weight)=>{
      ctx.font=weight+" "+size+"px system-ui";ctx.fillStyle=color;ctx.fillText(value,64,y,952);
    };
    write(provisional?"VELOX   /   JAHRESVORSCHAU":"VELOX   /   WRAPPED ANNUAL",96,38,"#6bdfce",700);
    write(String(year),235,126,"#ffffff",800);
    ctx.fillStyle="#6bdfce";ctx.fillRect(64,282,96,8);
    if(collectible){
      contours(ctx,canvas.width,canvas.height,year);
      write(type||"Mein Tourenjahr",390,72,"#f0e2b9",800);
      write(count+" Touren",515,60,"#ffffff",700);
      write(km(growth)+" Netzwachstum",650,48,"#6bdfce",650);
    }else{
    write("Gesamtstrecke",375,34,"#b6c8d4",500);write(km(totalM),452,68,"#ffffff",750);
    write("Längste Fahrt",542,34,"#b6c8d4",500);write(km(longestM),612,60,"#ffffff",750);
    write(months.length>1?"Aktivste Monate":"Aktivster Monat",702,34,"#b6c8d4",500);
    (lines.length?lines:["–"]).forEach((line,i)=>write(line,766+i*60,46,"#ffffff",700));
    }
    const save=$("wrappedSave"),share=$("wrappedShare"),status=$("wrappedExportStatus");
    const token={};dialog.previewToken=token;
    save.hidden=true;share.hidden=true;status.textContent="PNG wird erstellt …";
    dialog.showModal();
    canvas.toBlob(blob=>{
      if(!dialog.open||dialog.previewToken!==token)return;
      if(!blob){status.textContent="PNG konnte nicht erstellt werden.";return;}
      const name="velox-"+(provisional?"vorschau-":"wrapped-")+year+(collectible?"-sammelkarte":"")+".png",url=URL.createObjectURL(blob);
      save.href=url;save.download=name;save.hidden=false;status.textContent="";
      const file=new File([blob],name,{type:"image/png"});
      const payload={files:[file]};
      share.hidden=!(navigator.canShare&&navigator.canShare(payload));
      share.onclick=async()=>{
        try{await navigator.share(payload);}
        catch(error){if(error.name!=="AbortError")status.textContent="Teilen fehlgeschlagen. Du kannst das PNG speichern.";}
      };
      dialog.addEventListener("close",()=>{URL.revokeObjectURL(url);save.removeAttribute("href");share.onclick=null;},{once:true});
    },"image/png");
  }

  let worker=null,local=null,session=0,last=0,mode="live",year=null,archive=null,callbacks=null,timer=null;
  let dayTimer=null;
  let annualResult=null,playing=false,position=0,slides=[],opener=null;
  function halt(){clearTimeout(timer);timer=null;playing=false;}
  function leave(){
    session++;last++;clearTimeout(dayTimer);halt();worker?.terminate();worker=null;local?.close();local=null;
    for(const id of ["wr-story","wrappedPreview"])if($(id).open)$(id).close();
    callbacks=null;annualResult=null;archive=null;slides=[];
    $("yearContent").replaceChildren();$("wrappedContent").replaceChildren();
  }
  function appearance(){
    let theme=$("page-wrapped").dataset.theme||"system";try{theme=localStorage.getItem("velox-wrapped-theme")||theme;}catch{}
    $("page-wrapped").dataset.theme=theme;
    $("wr-theme").textContent="Darstellung · "+({light:"Hell",dark:"Dunkel",system:"System"}[theme]||"System");
    $("wr-theme").onclick=()=>{const next={system:"light",light:"dark",dark:"system"}[theme];
      try{localStorage.setItem("velox-wrapped-theme",next);}catch{}
      $("page-wrapped").dataset.theme=next;appearance();
    };
  }
  function request(op,extra={}){
    const msg={op,id:++last,...extra},epoch=session;
    if(worker){worker.postMessage(msg);return;}
    const current=local;
    Promise.resolve().then(()=>op==="init"?current.init():op==="live"?current.live(msg.query):current.annual(msg.year,msg.rebuild))
      .then(value=>{if(epoch===session)receive({...msg,value});})
      .catch(()=>{if(epoch===session)receive({...msg,error:"Lokale Auswertung fehlgeschlagen."});});
  }
  function receive({op,id,value,error}){
    if(id!==last || !callbacks)return;
    if(error){$("wr-status").textContent=error;return;}
    if(op==="init"){
      archive=value;
      const now=new Date(),available=value.years.filter(y=>y<=now.getFullYear());
      const years=[...new Set([now.getFullYear(),...available])];
      if(!years.includes(year))year=available.find(y=>VELOXReport.annualStatus(y,now)!=="locked")??years[0];
      $("wrappedYear").replaceChildren(...years.map(y=>new Option(String(y),y)));$("wrappedYear").value=String(year);
      const details=$("wrappedContent").closest("details");
      const current=session;const fill=()=>{if(details.open && callbacks && current===session)callbacks.records(archive.ids,()=>current===session);};details.ontoggle=fill;fill();
      update();return;
    }
    $("wr-status").textContent="";
    if(op==="live"){showLive(value);return;}
    if(value.reload){callbacks.refresh();return;}
    annualResult=value;showAnnual(value);
  }
  function update(rebuild=false){
    if(!archive)return;
    halt();const isLive=mode==="live";
    $("wr-live").setAttribute("aria-pressed",isLive);$("wr-annual").setAttribute("aria-pressed",!isLive);
    $("wr-filters").hidden=!isLive;$("wr-year-label").hidden=isLive;
    const unit=$("wr-period").value;
    $("wr-start-label").hidden=unit==="all";$("wr-end-label").hidden=unit!=="custom";
    $("yearContent").replaceChildren();$("wr-status").textContent="Wird lokal ausgewertet …";
    request(isLive?"live":"annual",isLive?{query:{unit,date:$("wr-start").value,end:$("wr-end").value}}:{year,rebuild});
  }
  function render(options){
    leave();callbacks=options;const epoch=session;
    const now=new Date(),today=VELOXAnalytics.dateKey(now);
    $("wr-start").value||=today;$("wr-end").value||=today;
    if(!window.Worker)local=VELOXWrappedSession();else{
      worker=new Worker("./wrapped-worker.js");worker.onmessage=e=>{if(epoch===session)receive(e.data);};
      worker.onerror=()=>{if(epoch===session)$("wr-status").textContent="Der lokale Rechenworker konnte nicht geladen werden.";};
    }
    const midnight=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
    dayTimer=setTimeout(()=>callbacks?.refresh(),+midnight-now+80);
    appearance();$("wr-live").onclick=()=>{mode="live";update();};$("wr-annual").onclick=()=>{mode="annual";update();};
    for(const id of ["wr-start","wr-end","wr-period"])$(id).onchange=()=>update();
    $("wrappedYear").onchange=()=>{year=Number($("wrappedYear").value);update();};
    $("wr-status").textContent="Lokales Archiv wird gelesen …";request("init");
  }
  let channel;
  try{channel=new BroadcastChannel("velox-archive-changed");channel.onmessage=()=>callbacks?.refresh();}catch{}
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){if(playing){halt();paintStory();}}
    else if(callbacks && !channel)callbacks.refresh();
  });
  function metrics(rows){
    const list=node("dl",null,"wr-metrics");
    for(const [label,value] of rows){const cell=node("div");cell.append(node("dt",label),node("dd",value));list.append(cell);}
    return list;
  }
  function quality(r){
    return r.stats.positioned+" von "+r.stats.count+" Touren mit gewerteten Intervallen · "+r.stats.covered+
      " mit auswertbarem Höhenverlauf. Ungeklärte Wege: "+km(r.net.uncertain)+".";
  }
  function showLive(r){
    const host=$("yearContent");host.replaceChildren();
    if(!r){host.append(node("p","Bitte einen gültigen Datumsbereich wählen."));return;}
    const hero=node("header",null,"wr-hero");hero.append(node("span","Wrapped Live","wr-kicker"),node("h2",km(r.stats.distanceM)),
      node("p",r.stats.count+(r.stats.count===1?" abgeschlossene Tour":" abgeschlossene Touren")+" · "+duration(r.stats.movingSeconds)+" in Bewegung"));topography(hero,r.stats.count);host.append(hero);
    if(!r.stats.count){
      host.append(node("p","Keine abgeschlossenen Touren im gewählten Zeitraum."));
      if(r.prior?.stats.count)host.append(node("p","Vorheriger Zeitraum · "+r.prior.stats.count+" Touren · "+km(r.prior.stats.distanceM)));
      return;
    }
    const routeKm=value=>km(r.stats.positioned?value:null);
    host.append(metrics([["Aufstieg",metres(r.stats.gainM)],["Abstieg",metres(r.stats.lossM)],["Ø Tourenlänge",km(r.stats.averageDistanceM)],
      ["Ø in Bewegung",r.stats.averageKmh==null?"–":number(r.stats.averageKmh)+" km/h"],["Neu befahren",routeKm(r.net.fresh)],
      ["Wiederholt",routeKm(r.net.known)],["Ungeklärt",routeKm(r.net.uncertain)],["Netzwachstum",routeKm(r.net.growth)]]));
    const prior=section("Vorheriger Zeitraum");
    if(r.prior){const {range,stats}=r.prior;
      prior.append(node("p",day(range.start)+" – "+day(range.end-1)+" · "+stats.count+" Touren · "+km(stats.distanceM)+
        (r.stats.distanceM!=null && stats.distanceM!=null?" · Veränderung "+km(r.stats.distanceM-stats.distanceM):"")));
    }else prior.append(node("p","Für das gesamte Archiv gibt es keinen vorherigen Zeitraum."));
    host.append(prior);
    const chart=section("Dein Verlauf"),choice=node("select");choice.setAttribute("aria-label","Diagrammkennzahl");
    for(const [k,l] of [["distance","Gefahrene Strecke"],["count","Tourenzahl"],["weekday","Touren je Wochentag"],["cumulative","Netzwachstum seit Zeitraumstart"]])choice.add(new Option(l,k));
    const bars=node("div",null,"wr-bars"),info=node("p");info.setAttribute("role","status");
    function plot(){
      bars.replaceChildren();info.textContent="";const field=choice.value;
      const bins=field==="weekday"?r.weekdays.map((weekday,i)=>({key:["Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag","Sonntag"][i],weekday})):r.bars;
      const max=bins.reduce((n,b)=>Math.max(n,b[field]??0),0);
      for(const row of bins){
        const value=field==="count" || field==="weekday"?row[field]+" Touren":km(row[field]);
        const b=button(row.key+" · "+value,()=>{info.textContent=field==="weekday"?row.key+" · "+value:row.key+" · "+row.count+" Touren · "+km(row.distance)+" gefahren · "+km(row.growth)+" neue Netzlänge";});
        b.style.setProperty("--fill",100*(row[field]??0)/(max||1)+"%");bars.append(b);
      }
    }
    choice.onchange=plot;plot();chart.append(choice,bars,info);host.append(chart);
    const map=section("Deine Wege"),mapHost=node("div");map.append(node("p",km(r.net.unique)+" einzigartige Wege"+
      (r.net.maxCount>1?" · "+km(r.net.frequentM)+" davon "+r.net.maxCount+"× befahren":"")),mapHost);host.append(map);
    VELOXWrappedMap.mount(mapHost,r,callbacks.detail);
    const detail=section("Touren und Meilensteine");
    if(r.longest)detail.append(button("Längste Tour · "+r.longest.name+" · "+km(r.longest.distance),()=>callbacks.detail(r.longest.id),"route"));
    if(r.active.length)detail.append(node("p","Am meisten gefahren · "+r.active.map(month).join(", ")));
    if(r.milestone){const tour=r.rides[r.milestone-1];detail.append(node("p","Tour "+r.milestone+" im Zeitraum · "+day(tour.startedAt)));}
    const list=node("details");list.append(node("summary","Einzelne Touren"));
    for(const t of r.rides)list.append(button(t.name+" · "+km(t.distance),()=>callbacks.detail(t.id)));
    detail.append(list,node("p",quality(r)+" "+archive.duplicates+(archive.duplicates===1?" Importkopie":" Importkopien")+" im Archiv übersprungen."));host.append(detail);
  }
  function showAnnual(value){
    const host=$("yearContent");host.replaceChildren();
    if(!value.report){host.append(node("h2","Annual "+year),node("p","Die freiwillige Jahresvorschau öffnet am 1. Dezember. Wrapped Live ist jederzeit verfügbar."));return;}
    const r=value.report,preview=r.status==="preview",hero=node("header",null,"wr-hero wr-annual-hero");
    hero.style.setProperty("--ink-hue",hueFor(year,r.stats.count));
    hero.append(node("span",preview?"Jahresvorschau · Stand "+day(r.asOf):"Jahresrückblick","wr-kicker"),node("h2",String(year)),
      node("p",r.stats.count+" Touren · "+km(r.stats.distanceM)));
    topography(hero,r.stats.count);host.append(hero);
    if(!r.stats.count){host.append(node("p","Für dieses Jahr fehlen abgeschlossene Fahrradtouren."));return;}
    const start=button(preview?"Vorschau starten":"Mein Jahr ansehen",()=>startStory(start),"play");hero.append(start);
    const controls=node("div",null,"wr-tools");
    controls.append(button("Jahresgrafik",()=>previewCard(r,false),"download"),button("Sammelkarte",()=>previewCard(r,true),"layers"));
    host.append(controls);
    if(!preview){
      const history=section("Lokales Jahresarchiv");
      history.append(node("p",(value.stored?"Archiviert":"Nur für diese Sitzung")+ " · "+day(r.asOf)+" · Archivstand "+r.revision+
        " · Wrapped "+r.reportVersion+" / Explorer "+r.explorerVersion+" · "+r.zone));
      if(r.revision!==value.revision)history.append(node("p","Das Tourenarchiv hat sich seit dieser Fassung geändert."));
      if(value.previous)history.append(node("p","Vorherige Berechnung · Stand "+value.previous.revision+" · "+value.previous.count+" Touren · "+km(value.previous.distanceM)+" · Netzwachstum "+km(value.previous.growth)));
      history.append(button("Aus Archiv neu berechnen",()=>update(true),"rotate-ccw"));host.append(history);
    }
    host.append(node("p",quality(r)),button("Jahr in der persönlichen Routenkarte öffnen",()=>callbacks.streets(r),"route"));
  }
  function previewCard(r,collectible){preview(VELOXReport.card(r),collectible);}
  function chapters(r){
    const s=r.stats,n=r.net,items=[];
    const add=(title,value,why,extra)=>items.push({title,value,why,extra});
    add("Dein Jahr in Bewegung",s.count+" Touren","Abgeschlossene Fahrradaktivitäten nach lokalem Startdatum. Identische Importkopien zählen einmal.");
    if(r.first)add("So begann dein Jahr",r.first.name,day(r.first.startedAt)+" · Erste archivierte Tour im Zeitraum.");
    if(s.distanceM!=null)add("Kilometer für Kilometer",km(s.distanceM),"Summe der akzeptierten GPS-Bewegungsintervalle in der gespeicherten Rechenversion.");
    if(s.movingSeconds!=null)add("Deine Zeit unterwegs",duration(s.movingSeconds),"Summierte Dauer gewerteter Bewegungsintervalle.");
    if(s.covered)add("Dein Höhenprofil",metres(s.gainM)+" bergauf",metres(s.lossM)+" bergab · "+s.covered+" Touren mit zusammenhängenden Höhenmessungen.");
    if(r.longest)add("Deine längste Tour",km(r.longest.distance),r.longest.name+" · Größte gewertete Distanz im Jahr.");
    if(n.maxCount>1)add("Hier kamst du wieder vorbei",n.maxCount+"×",km(n.frequentM)+" der ausgewählten Wege erreichen diese Zahl bestätigter Durchgänge.");
    if(n.growth>0)add("Deine neuen Entdeckungen",km(n.growth),"Geometrische Länge der erstmals im Archiv zugeordneten Wege. "+km(n.uncertain)+" Fahrstrecke blieben ungeklärt.");
    if(r.active.length)add("Dein aktivster Monat",r.active.map(month).join(" · "),"Ausgewählt nach gewerteter Distanz. Gleichstände bleiben sichtbar.");
    if(n.growth>0)add("Dein Netz wächst",km(n.growth),"Die Zeitleiste zeigt neue Referenzabschnitte bis zum gewählten Monat.","map");
    if(r.type)add("Dein Explorer-Typ",r.type,"Anteil neuer Fahrmeter unter den eindeutig zugeordneten Metern: "+number(100*n.fresh/(n.fresh+n.known),0)+" %. Mindestens zwei Touren, mindestens die Hälfte der Strecke zugeordnet.");
    if(r.comparison.length && s.positioned)add("Time Machine",km(s.distanceM-r.comparison[0].stats.distanceM),"Differenz der gewerteten Strecke im Vergleichsjahr. Die Vorschau vergleicht dieselben Kalendertage.","history");
    const title={Spurensuche:"Das Jahr der neuen Wege",Wiedersehen:"Das Jahr der vertrauten Wege",Wechselspiel:"Das Jahr der Abwechslung"}[r.type]??"Mein Tourenjahr";
    add(title,String(r.year),"Deine persönliche Jahreskarte · "+s.count+" Touren","card");
    return items;
  }
  function startStory(start){
    opener=start;position=0;slides=chapters(annualResult.report);halt();
    const dialog=$("wr-story");dialog.showModal();dialog.onclose=()=>{halt();opener?.focus();};paintStory();
  }
  function go(i){position=Math.max(0,Math.min(slides.length-1,i));if(position===slides.length-1)halt();paintStory();}
  function paintStory(){
    clearTimeout(timer);
    const dialog=$("wr-story");if(!dialog.open || !annualResult)return;
    const r=annualResult.report,slide=slides[position],stage=$("wr-stage");stage.replaceChildren();
    dialog.style.setProperty("--ink-hue",(hueFor(r.year,r.stats.count)+position*17)%360);
    const top=node("header",null,"wr-tools");top.append(node("strong","VELOX / ANNUAL "+r.year+(r.status==="preview"?" · Vorschau":"")),
      button("Schließen",()=>dialog.close(),"x"));
    const progress=node("div",null,"wr-progress");
    progress.setAttribute("aria-label","Kapitel "+(position+1)+" von "+slides.length);
    for(let i=0;i<slides.length;i++){const tick=node("i");if(i<=position)tick.className="read";progress.append(tick);}
    const body=node("article",null,"wr-reveal");
    body.append(node("p",slide.title,"wr-story-title"),node("h2",slide.value));
    const details=node("details");details.append(node("summary","Hinter der Zahl"),node("p",slide.why));
    details.ontoggle=()=>{if(details.open && playing){halt();play.textContent="Abspielen";}};body.append(details);
    if(slide.extra==="map"){
      const map=node("div");body.append(map);VELOXWrappedMap.mount(map,r,id=>{dialog.close();callbacks.detail(id);},true);
    }
    if(slide.extra==="history"){
      const years=node("select");years.setAttribute("aria-label","Vergleichsjahr");
      for(const row of r.comparison)years.add(new Option(String(row.year),String(row.year)));
      const info=node("p");const compare=()=>{const row=r.comparison[years.selectedIndex];
        body.querySelector("h2").textContent=km(r.stats.distanceM-row.stats.distanceM);
        info.textContent=row.year+" · "+km(row.stats.distanceM)+" · "+row.stats.count+" Touren";};
      body.append(years,info);years.onchange=compare;compare();
    }
    if(slide.extra==="card")body.append(button("Sammelkarte ansehen",()=>previewCard(r,true),"layers"));
    const controls=node("footer",null,"wr-tools");
    const back=button("Zurück",()=>go(position-1),"chevron-left"),next=button("Weiter",()=>go(position+1),"chevron-right");
    back.disabled=position===0;next.disabled=position===slides.length-1;
    const play=button(playing?"Pause":"Abspielen",()=>{playing=!playing;if(playing && position===slides.length-1)position=0;paintStory();},playing?"pause":"play");
    const jump=node("select");jump.setAttribute("aria-label","Kapitel wählen");
    slides.forEach((s,i)=>jump.add(new Option((i+1)+" / "+slides.length+" · "+s.title,i)));
    jump.value=String(position);jump.onchange=()=>go(Number(jump.value));
    controls.append(back,play,next,button("Von vorn",()=>{halt();go(0);},"rotate-ccw"),jump);
    topography(body,r.year+position);stage.append(top,progress,body,controls);top.lastChild.focus({preventScroll:true});
    dialog.onkeydown=e=>{
      if(["INPUT","SELECT","SUMMARY"].includes(e.target.tagName) || e.altKey || e.ctrlKey)return;
      if(e.key==="ArrowRight" || e.key==="ArrowLeft"){e.preventDefault();go(position+(e.key==="ArrowRight"?1:-1));}
    };
    let touch=null;body.ontouchstart=e=>{touch=e.target.closest("button,input,select,summary,svg")?null:e.touches[0];};
    body.ontouchend=e=>{if(!touch)return;const dx=e.changedTouches[0].clientX-touch.clientX,dy=e.changedTouches[0].clientY-touch.clientY;
      if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(dy)*1.5)go(position+(dx<0?1:-1));touch=null;};
    if(playing)timer=setTimeout(()=>go(position+1),9000);
  }
  window.VELOXYearView={render,leave};
})();
