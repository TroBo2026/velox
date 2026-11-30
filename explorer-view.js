/* Offline canvas map, timeline and local network inspection. */
(()=>{
  "use strict";
  const $=id=>document.getElementById("xp-"+id);
  const km=m=>(m/1000).toLocaleString("de-DE",{maximumFractionDigits:2})+" km";
  const date=t=>new Date(t).toLocaleDateString("de-DE"),stamp=t=>new Date(t).toLocaleString("de-DE");
  const node=(tag,content)=>{const n=document.createElement(tag);n.textContent=content;return n;};
  let channel;
  try{channel=new BroadcastChannel("velox-archive-changed");}catch{/* Visibility refresh remains available. */}
  let worker=null,session=null,active=false,openTour;
  function release(){
    worker?.terminate();worker=null;
    session?.abort();session=null;
    for(const id of ["info","metrics","bars","tour","date-label","legend"])$(id).replaceChildren();
    const map=$("map");map.width=map.width;
  }
  function leave(){active=false;release();}
  function load(force){
    release();
    $("status").textContent="Das persönliche Netz wird lokal ausgewertet …";
    let current;
    try{current=new Worker("./explorer-worker.js");}
    catch{$("status").textContent="Der Browser kann den lokalen Rechenworker nicht starten.";return;}
    worker=current;
    worker.onerror=()=>{if(current!==worker)return;$("status").textContent="Der Explorer konnte nicht geladen werden. Bitte erneut berechnen.";};
    worker.onmessage=({data})=>{
      if(worker!==current || !active)return;
      current.terminate();worker=null;
      if(data.error){$("status").textContent=data.error;return;}
      $("status").textContent="Ausgewertete Fahrten: "+data.network.rides.length+" · Übersprungene Kopien: "+data.network.duplicates+" · "+
        (data.saved?"lokal gespeichert":"für diese Sitzung berechnet, Gerätespeicher voll");
      mount(data.network);
    };
    worker.postMessage({force});
  }
  function changed(){channel?.postMessage("changed");if(active)load(false);}
  if(channel)channel.onmessage=()=>{if(active)load(false);};
  document.addEventListener("visibilitychange",()=>{if(active && !document.hidden && !channel)load(false);});
  function open(callback){
    openTour=callback;active=true;
    $("rebuild").onclick=()=>load(true);
    load(false);
  }
  const colors={network:"#69e1ce",known:"#79a7da",fresh:"#ffc47f",uncertain:"#e395cb",missing:"#c5a981",track:"#8da9bf"};
  const legends={network:"Türkis · gewertete, einzigartige Geometrie",tracks:"Blau · gewertete Bewegungsintervalle aller ausgewählten Fahrten",
    novel:"Gold · neu   Türkis · neu und mehrfach befahren   Blau · zuvor bekannt",
    count:"Türkis bis Gold · zunehmende Befahrungshäufigkeit",heat:"Helle, breite Linien · häufig befahrene Wege",
    age:"Blau · früher entdeckt   Gold · später entdeckt",quality:"Türkis · zugeordnet   Sand · Genauigkeit teilweise unbekannt   Rosa · ungeklärte Strecke"};
  function mount(net){
    session=new AbortController();
    const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:session.signal});
    const A=window.VELOXAnalytics,map=$("map"),ctx=map.getContext("2d");
    let selected=[],parts=[],uncertain=[],unknownPaths=[],chosen=-1,paths=[],frame=0,width=1,height=1;
    let earliest=0,latest=0,layerCache=null;
    let origin=[0,0],cos=1,cx=0,cy=0,zoom=1,scale=1,drag=null,moved=false;
    const range=$("time"),tour=$("tour");
    range.max=Math.max(0,net.rides.length-1);range.value=range.max;range.disabled=!net.rides.length;
    tour.replaceChildren(new Option("Alle Touren","all"),...net.rides.map((r,i)=>new Option(r.name+" · "+date(r.start),String(i))));
    $("date").value=A.dateKey(new Date(net.rides.at(-1)?.start??Date.now()));$("end").value=$("date").value;
    function local(p){return [(((p[1]-origin[1]+540)%360)-180)*cos,p[0]-origin[0]];}
    const screen=p=>[width/2+(p[0]-cx)*scale*zoom,height/2-(p[1]-cy)*scale*zoom];
    function schedule(){
      if(!frame)frame=requestAnimationFrame(()=>{frame=0;paint();});
    }
    function fit(){
      let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
      const first=parts[0]?.a??net.rides[selected[0]]?.tracks[0]?.[0]??[0,0];
      origin=first;cos=Math.max(.001,Math.cos(first[0]*Math.PI/180));
      function expand(p){
        const [x,y]=local(p);
        xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);
      }
      for(const i of selected)for(const track of net.rides[i].tracks)for(const p of track)expand(p);
      if(!Number.isFinite(xmin)){xmin=ymin=-.001;xmax=ymax=.001;}
      cx=(xmin+xmax)/2;cy=(ymin+ymax)/2;zoom=1;
      width=map.clientWidth;height=map.clientHeight;
      scale=Math.max(1,Math.min((width-36)/Math.max(.00005,xmax-xmin),(height-40)/Math.max(.00005,ymax-ymin)));
      paths=parts.map(s=>[local(s.a),local(s.b)]);unknownPaths=uncertain.map(s=>[local(s.a),local(s.b)]);layerCache=null;
      schedule();
    }
    function paint(){
      const dpr=Math.min(2,devicePixelRatio||1);
      if(map.width!==Math.round(width*dpr) || map.height!==Math.round(height*dpr)){map.width=Math.round(width*dpr);map.height=Math.round(height*dpr);}
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle="#0a1924";ctx.fillRect(0,0,width,height);
      ctx.strokeStyle="#192d39";ctx.lineWidth=1;ctx.beginPath();
      for(let x=0;x<width;x+=40){ctx.moveTo(x,0);ctx.lineTo(x,height);}
      for(let y=0;y<height;y+=40){ctx.moveTo(0,y);ctx.lineTo(width,y);}ctx.stroke();
      const layer=$("layer").value;
      if(layerCache?.layer!==layer){
        const batches=new Map();
        function add(points,color,weight){
          const key=color+"/"+weight;
          if(!batches.has(key))batches.set(key,{path:new Path2D(),color,weight});
          const path=batches.get(key).path;
          points.forEach((p,i)=>{if(i)path.lineTo(p[0],p[1]);else path.moveTo(p[0],p[1]);});
        }
        if(layer==="tracks"){
          for(const i of selected)for(const track of net.rides[i].tracks)add(track.map(local),colors.track,2);
        }else{
          parts.forEach((s,i)=>{
            const strength=Math.min(1,Math.log2(s.count)/4);
            let color=colors.network,w=3;
            if(layer==="novel")color=s.fresh?(s.count>1?colors.network:colors.fresh):colors.known;
            if(layer==="age")color="hsl("+Math.round(204-165*Math.min(1,Math.max(0,(s.discovery-earliest)/Math.max(1,latest-earliest))))+" 75% 70%)";
            if(layer==="count" || layer==="heat"){color="hsl("+Math.round(170-130*strength)+" 82% 65%)";w=2+(layer==="heat"?11:4)*strength;}
            if(layer==="quality" && s.missing)color=colors.missing;
            add(paths[i],color,w);
          });
          if(layer==="quality")for(const path of unknownPaths)add(path,colors.uncertain,4);
        }
        layerCache={layer,batches};
      }
      // Paths stay in local coordinates; panning and zooming only change the transform.
      ctx.save();ctx.translate(width/2,height/2);ctx.scale(scale*zoom,-scale*zoom);ctx.translate(-cx,-cy);
      ctx.lineCap="round";ctx.lineJoin="round";
      for(const {path,color,weight} of layerCache.batches.values()){
        ctx.strokeStyle=color;ctx.lineWidth=weight/(scale*zoom);ctx.stroke(path);
      }
      ctx.restore();
      if(chosen>=0){
        const [a,b]=(paths[chosen]??unknownPaths[chosen-parts.length]).map(screen);
        ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle="white";ctx.lineWidth=5;ctx.stroke();
      }
      if(!parts.length && !(uncertain.length && (layer==="quality" || layer==="tracks"))){ctx.fillStyle="#d1e3e4";ctx.font="13px sans-serif";
        ctx.fillText(selected.length?"Keine zugeordneten Wege in der Auswahl":"Keine Fahrten in der Auswahl",12,22);}
      if(paths.length || unknownPaths.length){
        const metresPerPixel=111194.93/(scale*zoom),target=metresPerPixel*70;
        const base=10**Math.floor(Math.log10(target)),step=target/base>=5?5:target/base>=2?2:1;
        const metres=step*base,pixels=metres/metresPerPixel;
        ctx.strokeStyle="#e0eff2";ctx.fillStyle="#e0eff2";ctx.lineWidth=2;ctx.font="12px system-ui";
        ctx.beginPath();ctx.moveTo(12,height-12);ctx.lineTo(12+pixels,height-12);ctx.stroke();
        ctx.fillText(metres>=1000?km(metres):metres.toLocaleString("de-DE")+" m",12,height-19);
        ctx.fillText("N ↑",width-34,21);
      }
      $("legend").textContent=legends[layer];
    }
    function inspect(i){
      chosen=i;
      const host=$("info");host.replaceChildren();
      if(i>=0){
        const unknown=i>=parts.length,s=unknown?uncertain[i-parts.length]:parts[i];$("section").value=i;
        if(unknown){
          host.append(node("strong","Ungeklärtes Wegstück · "+s.m.toLocaleString("de-DE",{maximumFractionDigits:1})+" m"),node("p",s.reason+" · "+stamp(s.from)));
        }else
        host.append(node("strong","Abschnitt "+(i+1)+" · "+s.m.toLocaleString("de-DE",{maximumFractionDigits:1})+" m"),
          node("p",s.count+" Befahrungen in der Auswahl · "+stamp(s.first)+" – "+stamp(s.last)),
          node("p","Erste Zuordnung im Netz · "+stamp(s.discovery)+" · "+(s.missing?"Positionsgenauigkeit teilweise unbekannt":"geometrisch zugeordnet")));
        for(const r of unknown?[s.r]:s.rides){
          const btn=node("button",net.rides[r].name);btn.className="map-tool-button";btn.onclick=()=>openTour(net.rides[r].id);host.append(btn);
        }
      }
      schedule();
    }
    function chart(){
      const host=$("bars"),group=$("group").value,kind=$("chart").value,bins=new Map();
      if(kind==="count"){
        for(const s of parts)bins.set(s.count,(bins.get(s.count)??0)+s.m);
      }else{
        let cumulative=0;
        for(const i of selected){
          const r=net.rides[i],day=A.dateKey(new Date(r.start)),key=group==="tour"?i:group==="month"?day.slice(0,7):day.slice(0,4);
          cumulative+=r.growth;
          if(kind==="growth")bins.set(key,cumulative);
          else bins.set(key,(bins.get(key)??0)+(kind==="fresh"?r.fresh:net.edgesFirst[i]));
        }
      }
      $("group").disabled=kind==="count";
      const rows=[...bins],max=rows.reduce((n,[,v])=>Math.max(v,n),0);
      if(kind==="count")rows.sort((a,b)=>a[0]-b[0]);
      host.replaceChildren();
      const status=node("p",rows.length?"":"Keine Werte im Zeitraum.");status.setAttribute("role","status");
      const list=node("div","");list.className="analytics-bars";
      for(const [key,v] of rows){
        const label=kind==="count"?key+"× befahren":group==="tour"?net.rides[key].name:String(key);
        const value=kind==="discovery"?v+" neue Teilstücke":km(v);
        const button=node("button","");button.className="analytics-bar";
        const bar=node("i",""),fill=node("b","");fill.style.width=(max?v/max*100:0)+"%";bar.append(fill);
        button.append(node("span",label),bar,node("strong",value));
        button.onclick=()=>{status.textContent=label+" · "+value;
          if(kind==="count"){const i=parts.findIndex(s=>s.count===key);inspect(i);}
          else if(group==="tour"){tour.value=String(key);update();}
        };
        list.append(button);
      }
      host.append(list,status);
    }
    net.edgesFirst=Array(net.rides.length).fill(0);
    for(const e of net.edges)net.edgesFirst[e.visits[0].r]++;
    function selectLayer(){
      const count=parts.length+($("layer").value==="quality"?unknownPaths.length:0);
      $("section").max=Math.max(0,count-1);$("section").disabled=!count;$("section").value=0;inspect(-1);
    }
    function update(){
      const unit=$("period").value,period=A.period($("date").value,unit,$("end").value);
      $("date-field").hidden=unit==="all";$("end-field").hidden=unit!=="custom";
      const until=Number(range.value);
      $("date-label").textContent=net.rides[until]?date(net.rides[until].start)+" · "+net.rides[until].name:"–";
      selected=[];
      net.rides.forEach((r,i)=>{if(period && i<=until && r.start>=period.start && r.start<period.end && (tour.value==="all" || Number(tour.value)===i))selected.push(i);});
      parts=window.VELOXExplorer.sections(net,new Set(selected));chosen=-1;
      uncertain=selected.flatMap(r=>net.rides[r].unresolved.map(s=>({...s,r})));
      const cells=window.VELOXExplorer.coverage(parts),totals={total:0,fresh:0,known:0,uncertain:0};
      let unique=0;earliest=Infinity;latest=-Infinity;
      for(const s of parts){unique+=s.m;earliest=Math.min(earliest,s.discovery);latest=Math.max(latest,s.discovery);}
      for(const i of selected)for(const key of Object.keys(totals))totals[key]+=net.rides[i][key];
      const host=$("metrics");host.replaceChildren();
      for(const [label,value] of [["Gewertete Fahrtstrecke",km(totals.total)],["Einzigartige Wege",km(unique)],["Neu befahren",km(totals.fresh)],
        ["Wiederholt befahren",km(totals.known)],["Unklare Zuordnung",km(totals.uncertain)],["Berührte 250-m-Raumzellen",String(cells)]]){
        const card=node("article","");card.className="vx-pro-card";card.append(node("span",label),node("strong",value));host.append(card);
      }
      fit();selectLayer();chart();
      if(!period)$("info").textContent="Bitte gültige Datumsgrenzen wählen.";
    }
    for(const field of ["period","date","end","tour"])on($(field),"change",update);
    on(range,"input",update);on($("layer"),"change",selectLayer);
    on($("group"),"change",chart);on($("chart"),"change",chart);
    on($("section"),"input",()=>inspect(Number($("section").value)));
    on($("section"),"focus",()=>{if(!$("section").disabled)inspect(Number($("section").value));});
    const resizeZoom=factor=>{zoom=Math.max(.5,Math.min(1024,zoom*factor));schedule();};
    on($("in"),"click",()=>resizeZoom(1.7));on($("out"),"click",()=>resizeZoom(1/1.7));on($("fit"),"click",fit);
    on(map,"pointerdown",e=>{drag=[e.clientX,e.clientY];moved=false;map.setPointerCapture(e.pointerId);});
    on(map,"pointermove",e=>{
      if(!drag)return;
      const dx=e.clientX-drag[0],dy=e.clientY-drag[1];
      if(!moved && Math.hypot(dx,dy)<3)return;
      moved=true;cx-=dx/(scale*zoom);cy+=dy/(scale*zoom);drag=[e.clientX,e.clientY];schedule();
    });
    on(map,"pointercancel",()=>{drag=null;});
    on(map,"pointerup",e=>{
      if(!drag)return;drag=null;if(moved)return;
      const box=map.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;
      let hit=-1,best=14;
      const pick=$("layer").value==="quality"?paths.concat(unknownPaths):paths;
      pick.forEach(([a,b],i)=>{
        const p=screen(a),q=screen(b),dx=q[0]-p[0],dy=q[1]-p[1];
        const t=Math.max(0,Math.min(1,((x-p[0])*dx+(y-p[1])*dy)/(dx*dx+dy*dy||1)));
        const d=Math.hypot(x-p[0]-t*dx,y-p[1]-t*dy);if(d<best){best=d;hit=i;}
      });
      inspect(hit);
    });
    const observer=new ResizeObserver(fit);observer.observe(map);
    session.signal.addEventListener("abort",()=>{observer.disconnect();cancelAnimationFrame(frame);});
    update();
  }
  window.VELOXExplorerView={open,leave,changed};
})();
