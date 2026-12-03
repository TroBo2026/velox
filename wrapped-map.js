/* Private cartography. Paths are grouped by style, selection uses the same projection. */
(()=>{
  "use strict";
  const ns="http://www.w3.org/2000/svg";
  function mount(host,report,onRide,annual=false){
    host.replaceChildren();
    const parts=report.map.concat(report.unresolved.map(s=>({...s,unknown:true,rides:[s.ride]})));
    if(!parts.length){host.textContent="Für diese Auswahl fehlen gewertete Strecken.";return;}
    const controls=document.createElement("div");controls.className="wr-tools";
    const layer=document.createElement("select");layer.setAttribute("aria-label","Kartenebene");
    for(const [key,name] of [["all","Alle Wege"],["new","Neue Wege"],["hot","Häufigste Wege"],["unknown","Ungeklärte Wege"]])
      layer.add(new Option(name,key));
    if(!annual)controls.append(layer);
    const svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 640 256");
    svg.setAttribute("aria-label","Persönliches Streckennetz");svg.setAttribute("role","img");
    svg.classList.add("wr-map");
    const detail=document.createElement("div");detail.className="wr-map-detail";
    const byId=new Map(report.rides.map(r=>[r.id,r]));
    const [lat,lon]=parts[0].a,cos=Math.max(.001,Math.cos(lat*Math.PI/180));
    const project=p=>[(((p[1]-lon+540)%360)-180)*cos,lat-p[0]];
    let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
    const projected=parts.map(s=>{
      const a=project(s.a),b=project(s.b);
      for(const [x,y] of [a,b]){xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);}
      return {s,a,b};
    });
    const scale=Math.min(580/Math.max(1e-6,xmax-xmin),208/Math.max(1e-6,ymax-ymin));
    const point=([x,y])=>[320+(x-(xmin+xmax)/2)*scale,128+(y-(ymin+ymax)/2)*scale];
    for(const p of projected){p.a=point(p.a);p.b=point(p.b);}
    let zoom=1,cx=320,cy=128,visible=[],index=0;
    const pick=document.createElement("input");pick.type="range";pick.min=0;pick.setAttribute("aria-label","Wegabschnitt auswählen");
    function inspect(i){
      index=i;pick.value=String(i);detail.replaceChildren();
      const p=visible[i];if(!p)return;
      const s=p.s;detail.append(document.createTextNode(s.unknown?"Zuordnung ungeklärt · ":s.count+"× befahren · "));
      for(const id of s.rides){
        const ride=byId.get(id);if(!ride)continue;
        const btn=document.createElement("button");btn.type="button";btn.textContent=ride.name;
        btn.onclick=()=>onRide(id);detail.append(btn);
      }
    }
    const month=document.createElement("input");month.type="range";month.min=1;month.max=12;month.value=12;
    month.setAttribute("aria-label","Entdeckungen bis Monat");
    const cutoff=document.createElement("output");
    const timeline=document.createElement("label");
    if(annual){layer.value="new";timeline.append("Entdeckungen bis ",cutoff,month);}
    function frame(){svg.setAttribute("viewBox",[cx-320/zoom,cy-128/zoom,640/zoom,256/zoom].join(" "));}
    function draw(){
      svg.replaceChildren();detail.replaceChildren();const groups=new Map();
      const until=+new Date(report.year,Number(month.value),1);
      cutoff.textContent=new Date(2000,Number(month.value)-1,1).toLocaleString("de-DE",{month:"long"});
      visible=projected.filter(({s})=>{
        if(annual && s.fresh && s.discovery>=until)return false;
        if(layer.value==="new")return s.fresh;
        if(layer.value==="hot")return s.count>1 && s.count===report.net.maxCount;
        if(layer.value==="unknown")return s.unknown;
        return true;
      });
      for(const {a,b,s} of visible){
        const key=s.unknown?"unknown":s.count>1?"hot":s.fresh?"fresh":"known";
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push("M"+a.map(v=>v.toFixed(2)).join(" ")+"L"+b.map(v=>v.toFixed(2)).join(" "));
      }
      for(const [key,d] of groups){const path=document.createElementNS(ns,"path");path.setAttribute("class","wr-line "+key);
        if(annual)path.setAttribute("pathLength","1");path.setAttribute("d",d.join(" "));svg.append(path);}
      pick.max=Math.max(0,visible.length-1);pick.disabled=!visible.length;pick.value=0;index=0;
      detail.textContent=visible.length?"Abschnitt auf der Karte oder mit dem Regler wählen.":"Keine Abschnitte auf dieser Ebene.";
    }
    for(const [label,factor] of [["Vergrößern",2],["Verkleinern",.5],["Einpassen",0]]){
      const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=()=>{
        zoom=factor?Math.max(1,Math.min(16,zoom*factor)):1;
        if(zoom===1){cx=320;cy=128;}else if(visible[index]){const {a,b}=visible[index];cx=(a[0]+b[0])/2;cy=(a[1]+b[1])/2;}frame();
      };controls.append(b);
    }
    svg.onclick=e=>{
      const matrix=svg.getScreenCTM();if(!matrix)return;
      const pos=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
      let best=16/matrix.a,hit=-1;
      visible.forEach(({a,b},i)=>{const dx=b[0]-a[0],dy=b[1]-a[1];
        const f=Math.min(1,Math.max(0,((pos.x-a[0])*dx+(pos.y-a[1])*dy)/(dx*dx+dy*dy||1)));
        const d=Math.hypot(pos.x-a[0]-dx*f,pos.y-a[1]-dy*f);if(d<best){best=d;hit=i;}
      });if(hit>=0)inspect(hit);
    };
    layer.onchange=draw;month.oninput=draw;pick.oninput=()=>inspect(Number(pick.value));
    host.append(controls);if(annual)host.append(timeline);host.append(svg,pick,detail);draw();
  }
  window.VELOXWrappedMap={mount};
})();
