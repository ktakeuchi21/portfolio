import {xy,geo,clamp,dist,fmt} from './motion-model.js?v=5.7.0';
import {paint,carsAt} from './motion-traffic.js?v=5.7.0';
import {lineLegPaths} from './transit-route-geometry.js?v=3.13.0';
import {MARKET_CENTERS as places} from './rail-model.js?v=5.7.0';

export const reachColors=['#6de2ab','#61c8ff','#bf97fa','#ffbc71'];
const labelIds=['downtown','kapolei','haleiwa','kaneohe','waianae','kahuku','wahiawa','hawaiikai','mililani','ewa','laie','kailua','waipahu','aiea','airport','waikiki','makaha','pearlHighlands','iroquois','uh'];
const ink='#102e3a';
export function map2D(canvas,base,data,onPick){
  const ctx=canvas.getContext('2d'),ground=document.createElement('canvas'),bg=ground.getContext('2d');
  let w=1,h=1,s=1,dpr=1,x=0,y=0,z=1,cache='',drag=null,mid=0;
  const pointers=new Map();let pinch=0;
  const position=([a,b])=>[w/2+(a-x)*s,h/2+(b-y)*s];
  const world=(u,v)=>[x+(u-w/2)/s,y+(v-h/2)/s];
  const imagePath=new Path2D(),major=new Path2D(),freeway=new Path2D();
  for(const r of data.roads){
    const path=r.roadClass==='motorway'?freeway:r.major?major:imagePath;
    for(const line of r.xy){path.moveTo(...line[0]);for(let i=1;i<line.length;i++)path.lineTo(...line[i])}
  }
  function background(){
    const key=[w,h,dpr,s,x,y].join();
    if(key===cache)return;
    cache=key;ground.width=w*dpr;ground.height=h*dpr;
    bg.setTransform(dpr,0,0,dpr,0,0);
    bg.fillStyle='#0b2839';bg.fillRect(0,0,w,h);
    bg.save();bg.translate(w/2-x*s,h/2-y*s);bg.scale(s,s);
    const dx=.34*103.6,dy=.26*111.2;
    bg.fillStyle='#0d3d56';bg.fillRect(-160,-160,320,320);bg.globalAlpha=.55;bg.drawImage(base,-dx,-dy,dx*2,dy*2);
    bg.globalAlpha=1;bg.fillStyle='rgba(6,30,43,.34)';bg.fillRect(-160,-160,320,320);
    for(const [p,t,c] of [[imagePath,.55,'#b1c6c34d'],[major,1.16,'#ccd7c899'],[freeway,2.25,'#dce7d4ae']]){
      bg.lineWidth=t/s;bg.strokeStyle=c;bg.stroke(p);
    }
    bg.restore();
    const fade=bg.createRadialGradient(w/2,h/2,h*.24,w/2,h/2,Math.max(w,h)*.65);
    fade.addColorStop(0,'#04192800');fade.addColorStop(1,'#031b2959');bg.fillStyle=fade;bg.fillRect(0,0,w,h);
  }
  function resize(){
    w=canvas.clientWidth||1;h=canvas.clientHeight||1;dpr=Math.min(2,devicePixelRatio||1);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    s=z*Math.min(w/69,h/57);
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  function text(value,u,v,size=12,align='center',color='#fff'){
    ctx.save();ctx.font='600 '+size+'px system-ui';ctx.fillStyle=color;ctx.textAlign=align;
    ctx.shadowColor='#001322';ctx.shadowBlur=5;ctx.shadowOffsetY=1;
    ctx.fillText(value,u,v);ctx.restore();
  }
  function path(points,color,width=1.4,dash=[]){
    ctx.setLineDash(dash);ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;
    points.forEach((p,i)=>{const [u,v]=position(p);if(i)ctx.lineTo(u,v);else ctx.moveTo(u,v)});
    ctx.stroke();ctx.setLineDash([]);
  }
  function dot(u,v,r,fill){
    ctx.fillStyle=fill;ctx.beginPath();ctx.arc(u,v,r,0,Math.PI*2);ctx.fill();
  }
  function labels(){
    const seen=[];
    for(const id of labelIds){
      const p=places[id],[u,v]=position(xy(p));
      if(u<37||u>w-37||v<50||v>h-15)continue;
      if(seen.some(([a,b])=>Math.abs(a-u)<82&&Math.abs(b-v)<32))continue;
      text(id==='downtown'?'Honolulu':p.name,u,v-9,id==='downtown'?14:11);seen.push([u,v]);
    }
  }
  function services(state,design){
    const r=design?state.result:state.reference;
    for(const l of r.lineResults){
      if(!l.valid||l.enabled===false||l.serviceBlocked||!l.operations?.operatingTrains||l.id.startsWith('current-bus-'))continue;
      for(const leg of lineLegPaths(l))path(leg.map(xy),paint[l.mode]+(l.mode==='bus'?'79':'da'),l.mode==='bus'?1:1.85,l.mode==='ferry'?[4,4]:[]);
      if(l.mode!=='bus')for(const st of l.stations){
        const [u,v]=position(xy(st));dot(u,v,2.5,ink);dot(u,v,1.65,paint[l.mode]);
      }
    }
    if(design&&state.entry.roadProjects?.makakilo?.enabled&&state.plan!=='current')path(data.projects.features[0].geometry.coordinates.map(([lon,lat])=>xy({lon,lat})),'#f3dcac',2);
  }
  function traffic(state,design,incident){
    const side=design?state.pair.design:state.pair.baseline;
    services(state,design);
    carsAt(side,state.now,(p,level,alpha,stream)=>{
      const [u,v]=position(xy(p));
      if(u<0||v<0||u>w||v>h)return;
      ctx.globalAlpha=alpha*.93;
      dot(u,v,clamp(s*.052,.94,3)*(stream.lengthKm<.15?.8:1),paint[level]);
    },incident?.test,incident?.row);
    ctx.globalAlpha=1;
    for(const p of data.vehicles(state,design)){
      if(incident?.row.active&&((incident.test.id==='ferry'&&p.route?.l.id==='ewaHonoluluFerry')||
        (incident.test.id==='rail'&&p.mode==='rail'&&dist(xy(p),incident.test.center)<3)))continue;
      const [u,v]=position(xy(p));
      if(u<0||v<0||u>w||v>h)continue;
      ctx.save();ctx.translate(u,v);ctx.rotate(p.angle);
      const length=p.mode==='rail'?11:p.mode==='ferry'?13:5;
      ctx.fillStyle=paint[p.mode];ctx.strokeStyle=ink;ctx.lineWidth=.8;
      ctx.beginPath();ctx.roundRect(-length/2,-2.5,length,5,1.7);ctx.stroke();ctx.fill();
      if(length>7){ctx.fillStyle=ink;ctx.fillRect(1,-1.2,2,2.4)}
      ctx.restore();
    }
  }
  function flows(state){
    const rows=state.arcs,phase=state.now/1200;
    ctx.lineCap='round';
    for(const {a,b,n,mode} of rows){
      if(n<.08)continue;
      const [u,v]=position(xy(a)),[i,j]=position(xy(b)),dx=i-u,dy=j-v;
      const bend=({bus:.17,rail:.105,car:.045,ferry:.235})[mode];
      const A=(u+i)/2+dy*bend,B=(v+j)/2-dx*bend;
      const color=paint[mode];
      ctx.beginPath();ctx.moveTo(u,v);ctx.quadraticCurveTo(A,B,i,j);
      ctx.lineWidth=clamp(.43+Math.sqrt(n)*.29,.6,8);ctx.strokeStyle=color;
      ctx.globalAlpha=clamp(n/110,.16,.58);ctx.stroke();
      const count=Math.max(1,Math.ceil(n/12));
      ctx.globalAlpha=clamp(n/12,.4,1);
      for(let q=0;q<count;q++){
        const t=(phase+(q+.5)/count+.25*(a.lon+159))%1,k=1-t;
        const cx=k*k*u+2*k*t*A+t*t*i,cy=k*k*v+2*k*t*B+t*t*j;
        if(q%5!==0){
          dot(cx,cy,1.85,color);dot(cx,cy,.81,'#fff');continue;
        }
        const theta=Math.atan2(k*(B-v)+t*(j-B),k*(A-u)+t*(i-A));
        ctx.fillStyle=color;ctx.beginPath();
        for(const a of [0,2.5,-2.5]){
          const size=a===0?5:3.5;
          ctx.lineTo(cx+size*Math.cos(theta+a),cy+size*Math.sin(theta+a));
        }ctx.closePath();ctx.fill();
      }
    }
    ctx.globalAlpha=1;
  }
  function reach(state){
    const {area,budget}=state;
    const cutoff=Math.min(budget,(performance.now()-area.since)/17);
    ctx.save();
    for(let band=3;band>=0;band--){
      const max=Math.min(cutoff,15*(band+1))*60;
      if(max<=band*900)continue;
      ctx.fillStyle=reachColors[band];ctx.beginPath();
      for(const p of area.points){
        if(p[2]>max)continue;
        const [u,v]=position(p),r=Math.max(1.6,Math.min(area.mode==='drive'?.27:.58,(max-p[2])/800)*s);
        ctx.moveTo(u+r,v);ctx.arc(u,v,r,0,2*Math.PI);
      }
      ctx.globalAlpha=.62;ctx.fill();
    }
    ctx.restore();
    const [u,v]=position(xy(state.origin));dot(u,v,9,'#f7f5e9');dot(u,v,5,ink);
  }
  function incident(state){
    const {test,row}=state.incident;
    traffic(state,true,state.incident);
    if(!test.available)return;
    const [u,v]=position(test.center);
    const color=row.active?'#ff735d':row.queue?'#ffcb73':'#83e99b';
    if(test.road){
      for(const {r,d} of test.main){
        if(d<.75+row.queue/360&&r.pt[0]<test.center[0]+.6)path(r.xy[0],color+'af',5);
      }
    }
    // March the detour along the receiving streets. The dash density
    // responds to the number accepted on the alternate route per minute.
    const alt=Math.max(row.alternate,test.every[row.t+1]?.alternate||0);
    if(alt>0){
      const gap=clamp(100/Math.sqrt(alt),14,55);
      const altLine=pts=>{
        const line=pts[0][0]>pts.at(-1)[0]?pts.slice().reverse():pts;
        path(line,'#197381a6',4);
        ctx.lineDashOffset=-state.stressElapsed*s*.008;
        path(line,'#93eeff',3,[7,gap]);
        ctx.lineDashOffset=0;
      };
      if(test.road){
        for(const {r} of test.alt)for(const line of r.xy)altLine(line);
      }else altLine([test.center,xy(test.id==='rail'?places.aiea:places.ewa)]);
    }
    dot(u,v,15+Math.sqrt(row.queue)*.65,color+'45');dot(u,v,9,ink);dot(u,v,6,color);
    const title=row.active?'Disruption':row.queue?'Clearing':'Clear';
    text(title+(row.queue>.5?' · '+fmt(Math.round(row.queue))+' '+test.unit:''),u,v-22,13);
  }
  function draw(state){
    if(!canvas.clientWidth)return;
    resize();background();
    ctx.drawImage(ground,0,0,w,h);
    if(state.view==='compare'){
      mid=state.split*w;
      for(const design of [false,true]){
        ctx.save();ctx.beginPath();ctx.rect(design?mid:0,0,design?w-mid:mid,h);ctx.clip();traffic(state,design);ctx.restore();
      }
    }else if(state.view==='flows')flows(state);
    else if(state.view==='reach'&&state.area)reach(state);
    else if(state.view==='stress'&&state.incident)incident(state);
    else traffic(state,true);
    if(state.labels)labels();
  }
  function frame(point,zoom=1){[x,y]=point||[0,0];z=zoom;resize()}
  function fitArea(area,budget,[a,b]){
    resize();
    let left=a-1,right=a+1,top=b-1,bottom=b+1;
    for(const [u,v,sec] of area.points){
      if(sec>budget*60)continue;
      left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v);
    }
    const scale=Math.min((w-100)/(right-left+2),(h-100)/(bottom-top+2));
    const level=clamp(scale/Math.min(w/69,h/57),.85,5);
    frame([(left+right)/2+13/scale,(top+bottom)/2+7/scale],level);
  }
  function zoom(factor,u=w/2,v=h/2){
    const before=world(u,v);z=clamp(z*factor,.8,22);resize();
    const after=world(u,v);x+=before[0]-after[0];y+=before[1]-after[1];
    onPick();
  }
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0019),e.offsetX,e.offsetY)},{passive:false});
  const separation=()=>dist(...Array.from(pointers.values()).slice(0,2));
  canvas.addEventListener('pointerdown',e=>{
    pointers.set(e.pointerId,[e.clientX,e.clientY]);
    canvas.setPointerCapture(e.pointerId);
    if(pointers.size>1){pinch=separation();drag=null;return}
    drag={u:e.clientX,v:e.clientY,x,y};
  });
  canvas.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,[e.clientX,e.clientY]);
    if(pointers.size>=2){
      const d=separation(),rect=canvas.getBoundingClientRect();
      const [a,b]=pointers.values();
      if(d&&pinch)zoom(d/pinch,(a[0]+b[0])/2-rect.left,(a[1]+b[1])/2-rect.top);
      pinch=d;return;
    }
    if(!drag)return;
    x=clamp(drag.x-(e.clientX-drag.u)/s,-34,34);y=clamp(drag.y-(e.clientY-drag.v)/s,-28,28);onPick();
  });
  function release(e){
    if(e.type==='pointerup'&&drag&&Math.hypot(e.clientX-drag.u,e.clientY-drag.v)<4){
      onPick(geo(world(e.offsetX,e.offsetY)),30/s);
    }
    pointers.delete(e.pointerId);drag=null;pinch=0;
  }
  canvas.addEventListener('pointerup',release);
  canvas.addEventListener('pointercancel',release);
  return {draw,frame,zoom,fitArea};
}
