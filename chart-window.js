/* A viewport in axis units. Pointer capture stays on the stable plot host during redraws. */
(function(root){
  "use strict";
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  function bound(rows,x,key="x",upper=false){
    let lo=0,hi=rows.length;
    while(lo<hi){
      const mid=lo+Math.floor((hi-lo)/2),v=rows[mid][key];
      if(v<x || (upper && v===x))lo=mid+1;else hi=mid;
    }
    return lo;
  }
  function windowAt(domain,width,anchor,fraction,minSpan){
    const total=domain[1]-domain[0],span=clamp(width,Math.min(total,minSpan),total);
    const left=clamp(anchor-span*fraction,domain[0],domain[1]-span);
    return [left,left+span];
  }
  function attach(host,api){
    const fingers=new Map();
    let base=null,used=false,lastTap=null;
    function fraction(x){
      const rect=host.getBoundingClientRect(),width=Math.max(240,Math.min(640,host.clientWidth||640));
      return clamp(((x-rect.left)/rect.width*width-46)/(width-62),0,1);
    }
    function geometry(){
      const [a,b]=[...fingers.values()];
      return {middle:fraction(b?(a.x+b.x)/2:a.x),spread:b?Math.max(4,Math.hypot(a.x-b.x,a.y-b.y)):1};
    }
    function begin(){
      const [a,b]=api.range(),g=geometry();
      base={...g,span:b-a,anchor:a+g.middle*(b-a)};
    }
    host.onpointerdown=e=>{
      if(e.button!==0 || !api.enabled() || fingers.size>=2)return;
      fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY});
      host.setPointerCapture(e.pointerId);
      used=fingers.size===2;
      if(used)lastTap=null;
      begin();
    };
    host.onpointermove=e=>{
      const p=fingers.get(e.pointerId);if(!p)return;
      p.x=e.clientX;p.y=e.clientY;
      if(!used && Math.hypot(p.x-p.startX,p.y-p.startY)<5)return;
      used=true;lastTap=null;
      const g=geometry();
      api.move(base.span*base.spread/g.spread,base.anchor,g.middle);
    };
    host.onpointerup=e=>{
      if(!fingers.has(e.pointerId))return;
      fingers.delete(e.pointerId);
      if(!used){
        const now=performance.now(),f=fraction(e.clientX);
        if(lastTap && now-lastTap.t<330 && Math.abs(e.clientX-lastTap.x)<22 && Math.abs(e.clientY-lastTap.y)<22){
          api.reset();lastTap=null;
        }else{api.pick(f);lastTap={t:now,x:e.clientX,y:e.clientY};}
      }
      if(fingers.size){used=true;begin();}
    };
    host.onlostpointercapture=host.onpointercancel=e=>{
      if(!fingers.delete(e.pointerId))return;
      used=true;lastTap=null;if(fingers.size)begin();
    };
    host.addEventListener("wheel",e=>{
      if(!api.enabled())return;
      // Plain vertical trackpad scrolling remains available. Focus or Ctrl enables wheel zoom.
      if(!e.ctrlKey && !host.contains(document.activeElement) && !e.shiftKey && Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;
      e.preventDefault();
      const f=fraction(e.clientX),[lo,hi]=api.range(),span=hi-lo,unit=e.deltaMode===1?16:e.deltaMode===2?host.clientHeight:1;
      if(!e.ctrlKey && (e.shiftKey || Math.abs(e.deltaX)>Math.abs(e.deltaY))){
        api.move(span,lo+(e.deltaX||e.deltaY)*unit/Math.max(1,host.clientWidth)*span,0);
      }else api.move(span*Math.exp(clamp(e.deltaY*unit*.006,-2,2)),lo+span*f,f);
    },{passive:false});
  }
  root.VELOXWindow={bound,windowAt,attach};
})(typeof self==="undefined"?this:self);
