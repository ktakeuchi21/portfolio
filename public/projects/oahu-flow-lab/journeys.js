import {drive,transitReach} from './motion-routing.js?v=5.7.0';
import {xy,clamp,dist,clock,fmt} from './motion-model.js?v=5.7.0';
import {stationAccessAllowed} from './rail-model.js?v=5.7.0';
import {scenarios,exposure} from './voyage-model.js?v=5.7.0';

function destination(graph,t,place){
  let best=Infinity,node=null;
  const target=xy(place);
  for(const n of graph.nodes){
    if(!n.local||!Number.isFinite(t[n.id]))continue;
    const d=dist(n.p,target);
    if(d<.7&&t[n.id]+d*800<best){best=t[n.id]+d*800;node=n}
  }
  return {best,node};
}
function legGeometry(leg,g){
  const trip=leg.service;
  const a=g.pts[leg.from],b=g.pts[leg.to];
  if(trip.l){
    const start=trip.seq.indexOf(leg.from),end=trip.seq.indexOf(leg.to,start+1);
    return [a,...trip.legs.slice(start,end).flatMap(l=>l.points.map(xy)),b];
  }
  const stops=g.data.stopPatterns[g.data.patterns[trip.patternId].stopPatternId];
  const offsets=g.data.shapeDistances[trip.shapeId],line=g.data.shapes[trip.shapeId];
  if(!line||!offsets)return stops.slice(leg.board,leg.exit+1).map(c=>g.pts[g.stops.findIndex(s=>s.id===c[0])]).filter(Boolean);
  const start=stops[leg.board][1],end=stops[leg.exit][1],pts=[a];
  for(let i=0;i<line.length;i++){
    if(offsets[i]<=start)continue;
    if(offsets[i]>=end)break;
    const p=xy({lon:line[i][0],lat:line[i][1]});
    if(dist(pts.at(-1),p)>.025)pts.push(p);
  }
  return [...pts,b];
}
export function doorTrip(graph,service,market,snapshot,date,start,parking=5){
  const {origin,destination:end}=market,home=xy(origin),office=xy(end);
  const road=drive(graph,origin,snapshot,{trace:true,limit:10800,timesOnly:true});
  const {node,best}=destination(graph,road.t,end);
  const car=[],transit=[];
  const push=(a,mode,label,from,to,path)=>{
    if(to<=from+1e-8)return;
    let length=0;
    const distances=path.map((p,i)=>{if(i)length+=dist(p,path[i-1]);return length});
    a.push({mode,label,from,to,path,distances,length});
  };
  let km=0;
  if(node){
    const points=[];
    for(let i=node.id;i>=0;i=road.prev[i])points.push([...graph.nodes[i].p,road.t[i]]);
    points.reverse();
    push(car,'walk','Walk to car',0,points[0][2],[home,points[0]]);
    // Divide the trip at turns. Treat a small part of each slower link
    // as stopped time, preserving the total cost from the road graph.
    for(let j=1;j<points.length;j++){
      const a=points[j-1],b=points[j],length=dist(a,b),dt=b[2]-a[2];km+=length;
      const signal=j%5===0&&dt>=5?Math.min(23,Math.max(0,dt-length*70)*.65):0;
      push(car,'car','Driving',a[2],b[2]-signal,[a,b]);
      push(car,'wait','At the light',b[2]-signal,b[2],[b,b]);
    }
    push(car,'park','Find parking',road.t[node.id],road.t[node.id]+parking*60,[node.p,node.p]);
    push(car,'walk','Walk to destination',road.t[node.id]+parking*60,best+parking*60,[node.p,office]);
  }
  const reach=transitReach(service,origin,date,start,{limit:10800,trace:true});
  let winner=null,duration=Infinity;
  for(const [i,leg] of reach.paths.entries()){
    if(!leg)continue;
    const d=dist(service.pts[i],office),total=leg.arrival-start+d*3600/reach.walkKmh;
    if(d<=reach.walkKm&&total<duration&&stationAccessAllowed(end,service.stops[i])&&stationAccessAllowed(service.stops[i],end)){
      winner=leg;duration=total;
    }
  }
  const stages=[];
  for(let leg=winner;leg;leg=leg.previous)stages.unshift(leg);
  let prev=home,t=0;
  for(const leg of stages){
    const a=service.pts[leg.from],b=service.pts[leg.to],depart=leg.depart-start;
    const walk=Math.min(depart-t,dist(prev,a)*3600/reach.walkKmh);
    const fixed=leg.service.l,gt=fixed?null:service.data.routes.find(r=>r.id===leg.service.routeId);
    const mode=fixed?.mode||(gt?.type===3?'bus':'rail');
    push(transit,'walk',t?'Transfer':'Walk to stop',t,t+walk,[prev,a]);
    push(transit,'wait','Wait for '+mode,t+walk,depart,[a,a]);
    const path=legGeometry(leg,service);
    push(transit,mode,fixed?.name||(mode==='bus'?'Bus '+gt?.shortName:'Skyline'),depart,leg.arrival-start,path.length?path:[a,b]);
    if(transit.at(-1)?.mode===mode){
      Object.assign(transit.at(-1),{
        lineId:fixed?.id||'current-'+mode+'-'+(gt?.shortName||''),
        board:service.stops[leg.from].name,alight:service.stops[leg.to].name,
        route:fixed?.shortName || gt?.shortName || ''
      });
    }
    prev=b;t=leg.arrival-start;
  }
  if(winner)push(transit,'walk','Walk to destination',t,duration,[prev,office]);
  return {car,transit,km,home,office,market,driveTime:car.at(-1)?.to,transitTime:transit.at(-1)?.to};
}

export const color={walk:'#94af8e',car:'#f6ac62',wait:'#f7d37a',park:'#cb927c',rail:'#a9acff',bus:'#60d7fa',ferry:'#4fddc4'};
function fit(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,k=Math.min(devicePixelRatio,2);
  if(!w||!h)return null;
  if(canvas.width!==Math.round(w*k)||canvas.height!==Math.round(h*k)){canvas.width=w*k;canvas.height=h*k}
  const g=canvas.getContext('2d');g.setTransform(k,0,0,k,0,0);
  g.clearRect(0,0,w,h);
  return {g,w,h};
}
const markerShapes={
  car:'M-7 3V0L-5-1-3-5H3L5-1 7 0V3Z M-5-1H5M-5 3V5M5 3V5M-5 1H-4M4 1H5',
  bus:'M-5 4V-4Q-5-6-3-6H3Q5-6 5-4V4Z M-5 0H5M-3 4V6M3 4V6M-3 2H-2M2 2H3',
  rail:'M-5 3V-4Q-5-6 0-6Q5-6 5-4V3Z M-5-1H5M-3 3L-5 6M3 3L5 6M-3 1H-2M2 1H3',
  walk:'M0-6A1 1 0 1 0 2-6A1 1 0 1 0 0-6 M-5 0L-3-3H0L3 0H5M0-3L-1 1-4 6M-1 1L2 3 3 6',
  wait:'M0-6A6 6 0 1 0 0 6A6 6 0 1 0 0-6M0-3V0L3 2',
  park:'M-3 6V-6H1Q5-6 5-2Q5 1 1 1H-3',
  ferry:'M-5 4L-7-1 0-3 7-1 5 4M-4-2V-5H4V-2M-6 6L-3 5 0 6 3 5 6 6',
  arrived:'M-6 0L-2 4 6-5'
};
const icons=new Map();
function tripMarker(g,mode,x,y){
  const key=mode||'arrived';
  if(!icons.has(key))icons.set(key,new Path2D(markerShapes[key]));
  g.save();g.translate(x,y);
  g.shadowColor='#071e2899';g.shadowBlur=6;
  g.beginPath();g.arc(0,0,12,0,Math.PI*2);g.fillStyle=color[mode]||'#7ae6c4';g.fill();
  g.shadowBlur=0;g.strokeStyle='#fff';g.lineWidth=1.6;g.stroke();
  g.strokeStyle='#092c34';g.lineJoin='round';g.lineCap='round';g.stroke(icons.get(key));g.restore();
}
export function renderTrip(canvas,data,age,base,start){
  const view=fit(canvas);if(!view)return;
  const {g,w,h}=view;
  const vertical=w<680;
  const W=vertical?w:w/2,H=vertical?h/2:h;
  const pts=[data.home,data.office,...data.car.flatMap(p=>p.path),...data.transit.flatMap(p=>p.path)];
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),dx=Math.max(...xs)-x,dy=Math.max(...ys)-y;
  const scale=Math.min((W-55)/(dx||1),(H-134)/(dy||1));
  const pos=p=>[W/2+(p[0]-x-dx/2)*scale,H/2+4+(p[1]-y-dy/2)*scale];
  const write=(s,u,v,size,c='#fff',align='left',max=W-38)=>{
    g.fillStyle=c;g.font='600 '+size+'px system-ui';g.textAlign=align;g.fillText(s,u,v,max);
  };
  function dot(p,r,c){g.beginPath();g.arc(...pos(p),r,0,Math.PI*2);g.fillStyle=c;g.fill()}
  [data.car,data.transit].forEach((row,i)=>{
    g.save();g.translate(vertical?0:i*W,vertical?i*H:0);
    g.beginPath();g.rect(0,0,W-1,H-1);g.clip();
    g.fillStyle='#0c2c39';g.fillRect(0,0,W,H);
    g.globalAlpha=.47;g.drawImage(base,...pos([-35.224,-28.912]),70.448*scale,57.824*scale);g.globalAlpha=1;
    const shade=g.createLinearGradient(0,0,0,H);
    for(const [p,a] of [[0,.92],[.3,.12],[.65,.15],[1,.96]])shade.addColorStop(p,'rgba(5,30,40,'+a+')');
    g.fillStyle=shade;g.fillRect(0,0,W,H);
    write(i?'Transit':'Driving',17,27,13,i?'#b3e8fc':'#ffe2a0');
    const total=row.at(-1)?.to;
    if(!total){write('No route in this window',18,H-26,14);g.restore();return}
    write(Math.ceil(total/60)+' min  ·  '+clock(start+Math.ceil(total/60)*60),17,51,vertical?16:21);
    let marker=data.home,phase='Arrived',mode=null;
    for(const part of row){
      const c=color[part.mode];
      g.beginPath();part.path.forEach(p=>g.lineTo(...pos(p)));
      g.lineWidth=3;g.strokeStyle=c;g.globalAlpha=age>=part.from?1:.47;g.stroke();g.globalAlpha=1;
      g.fillStyle=c;g.fillRect(17+(W-34)*part.from/total,H-21,(W-34)*(part.to-part.from)/total+.35,6);
      if(age>=part.from&&age<part.to){
        const d=(age-part.from)/(part.to-part.from)*part.length;
        let j=0;
        while(j+2<part.path.length&&part.distances[j+1]<d)j++;
        const a=part.path[j],b=part.path[j+1]||a,f=(d-part.distances[j])/(part.distances[j+1]-part.distances[j]||1);
        marker=[0,1].map(k=>a[k]+(b[k]-a[k])*f);phase=part.label;mode=part.mode;
      }
    }
    if(age>=total)marker=data.office;
    for(const [p,name] of [[data.home,data.market.origin.name],[data.office,data.market.destination.name]]){
      dot(p,5,'#fff');dot(p,3,'#123748');const [u,v]=pos(p);write(name,clamp(u,59,W-59),v<85?v+25:v-18,11,'#fff','center',112);
    }
    tripMarker(g,mode,...pos(marker));
    g.fillStyle='#fff';g.fillRect(15+(W-34)*Math.min(1,age/total),H-26,4,16);
    write(phase,17,H-35,14);
    g.restore();
  });
}
// Re-run network travel times for each origin instead of drawing a radius
// around the incident. Compare options with the same trip and time of day.
export function resilience(graph,snapshot,markets,event,level,now,roads,withTransit){
  const e=scenarios[event],closed=exposure(event,roads);
  const targets=markets.filter(m=>m.destination.id==='downtown'&&!m.origin.id.startsWith('neighborhood-'));
  const rows=[];
  for(const m of targets){
    const {origin,destination:end}=m;
    const normal=drive(graph,origin,snapshot,{limit:14400,timesOnly:true});
    const base=destination(graph,normal.t,end).best;
    if(!Number.isFinite(base))continue;
    const near=['waianae','ewa','iroquois','haleiwa','kailua','kahuku','laie','hauula','kaaawa','sunset','waimea','hawaiikai'].includes(origin.id);
    const scale=e.coast&&!near?1:e.demand||1;
    const speedFactor=clamp((e.speed||1)/(1+(scale-1)*level/65),.16,1);
    const blocked=closed.size||speedFactor!==1?drive(graph,origin,snapshot,{limit:14400,timesOnly:true,closed,speedFactor}):normal;
    const delay=e.rail?Math.min(.65,m.railPassengerTrips/(m.demandPeople||1)*level/100):0;
    const road=destination(graph,blocked.t,end).best*(1+delay);
    const options=m.paths.filter(p=>p.lineIds.every(id=>{
      const l=withTransit.get(id);
      return l&&!(e.rail&&l.mode==='rail')&&now>=l.operations.serviceStartHour*3600&&now<l.operations.serviceEndHour*3600;
    }));
    const alt=Math.min(...options.map(p=>{
      const bus=p.lineIds.some(id=>withTransit.get(id).mode==='bus');
      if(e.coast||event==='storm')return p.railMinutes*60*(bus?1/speedFactor:1.2);
      if(bus&&closed.size&&road>base+60)return p.railMinutes*60*road/base;
      return p.railMinutes*60;
    }));
    rows.push({origin,base,road,alt,usual:Math.min(base, ...m.paths.filter(p=>p.lineIds.every(id=>{
      const l=withTransit.get(id);return l&&now>=l.operations.serviceStartHour*3600&&now<l.operations.serviceEndHour*3600;
    })).map(p=>p.railMinutes*60))});
  }
  return {rows,closed,links:[...closed].map(i=>roads[i])};
}
export function disruptionScene(canvas,test,base,startTime,duration,elapsed,useTransit){
  const view=fit(canvas);if(!view)return;
  const {g,w,h}=view,active=elapsed<duration*60,strength=active?1:clamp(1-(elapsed-duration*60)/1800,0,1);
  const projection=Math.min((w-32)/65,(h-60)/55);
  const pos=([x,y])=>[w/2+projection*x,h/2+projection*y];
  const center=pos(xy({lat:21.306523,lon:-157.863335}));
  g.fillStyle='#0d3449';g.fillRect(0,0,w,h);
  g.globalAlpha=.72;g.drawImage(base,...pos([-35.224,-28.912]),70.448*projection,57.824*projection);g.globalAlpha=1;
  const ranked=test.rows.map(r=>{
    const before=useTransit?r.usual:r.base,peak=useTransit?Math.min(r.road,r.alt):r.road;
    const time=strength===0?before:before+(peak-before)*strength;
    return {...r,before,time,extra:time-before};
  }).sort((a,b)=>b.extra-a.extra);
  g.lineCap='round';
  for(const r of ranked){
    const [x,y]=pos(xy(r.origin)),c=r.time>5400?'#ff7863':r.extra>=600?'#ffca75':'#7fe3c7';
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x,center[1],...center);
    g.strokeStyle=c+'74';g.lineWidth=1.7;g.stroke();
    const u=(elapsed/60*.3)%1;
    if(Number.isFinite(r.time)){
      g.fillStyle=c;g.beginPath();g.arc(x+(center[0]-x)*u*u,center[1]+(y-center[1])*(1-u)**2,2.8,0,Math.PI*2);g.fill();
    }
    g.fillStyle=c;g.beginPath();g.arc(x,y,5,0,Math.PI*2);g.fill();
  }
  g.font='600 11px system-ui';g.textAlign='center';g.fillStyle='#fff';g.shadowColor='#103543';g.shadowBlur=4;
  const seen=[];
  for(const r of ranked){
    const [x,y]=pos(xy(r.origin));
    if(!seen.some(([a,b])=>Math.abs(a-x)<76&&Math.abs(b-y)<16)){
      g.fillText(r.origin.name,x,y-10);seen.push([x,y]);
    }
  }
  g.fillText('Downtown',center[0],center[1]+17);
  if(active&&test.closed.size){
    g.strokeStyle='#ff513d';g.lineWidth=4;
    for(const r of test.links)for(const path of r.xy){
      g.beginPath();for(const p of path)g.lineTo(...pos(p));g.stroke();
    }
  }
  g.shadowBlur=0;return ranked;
}
