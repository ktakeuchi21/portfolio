import {xy,dist,nextRun} from './motion-model.js?v=5.7.0';
import {shiftDate,tripsForDate,tripTimeRange} from './transit-engine.js?v=3.17.0';
import {stationAccessAllowed} from './rail-model.js?v=5.7.0';

// Edges follow HoLIS centerline endpoints. Never join intersecting grade
// separations by proximity. Multiple local starts allow for divided streets.
export function driveGraph(roads){
  const nodes=[],keys=new Map(),links=[];
  function vertex(p){
    const key=p.join();
    if(keys.has(key))return keys.get(key);
    const id=nodes.length;nodes.push({p:xy({lon:p[0],lat:p[1]}),edges:[],id,local:false});keys.set(key,id);return id;
  }
  roads.forEach((r,i)=>{
    const direction=r.feature.properties.oneway;
    // Mixed-owner arterial segments connect several otherwise severed
    // public corridors. Keep explicit access restrictions and one-way flags.
    const connector=r.owner==='VARIOUS'&&r.feature.properties.routing!=='no'&&
      ['primary','secondary','trunk','motorway','motorway_link'].includes(r.roadClass);
    if((!r.modeled&&!connector)||!['yes','no','-1'].includes(direction))return;
    for(const line of r.lines){
      let a=vertex(line[0]),d=0;
      for(let j=1;j<line.length;j++){
        d+=dist(xy({lon:line[j][0],lat:line[j][1]}),xy({lon:line[j-1][0],lat:line[j-1][1]}));
        if(d<.16&&j<line.length-1)continue;
        const b=vertex(line[j]);
        if(!r.roadClass.startsWith('motorway'))nodes[a].local=nodes[b].local=true;
        if(direction!=='-1')nodes[a].edges.push({to:b,d,i,direction:1});
        if(direction!=='yes')nodes[b].edges.push({to:a,d,i,direction:-1});
        links.push([a,b,i]);d=0;a=b;
      }
    }
  });
  return {nodes,links};
}
export function drive(graph,origin,snapshot,options={}){
  const {limit=3600,closed,speedFactor=1,trace=false}=options;
  const prev=trace?new Int32Array(graph.nodes.length).fill(-1):null;
  const {nodes,links}=graph,t=new Float64Array(nodes.length).fill(Infinity);
  const heap=[];
  function offer(id,v,from=-1){
    if(v>=t[id]||v>limit)return;
    if(prev)prev[id]=from;
    t[id]=v;
    let pos=heap.length;while(pos>0&&heap[(pos-1)>>1][0]>v){heap[pos]=heap[(pos-1)>>1];pos=(pos-1)>>1}
    heap[pos]=[v,id];
  }
  const start=xy(origin);
  let min=Infinity;
  for(const n of nodes)if(n.local)min=Math.min(min,dist(start,n.p));
  for(const n of nodes)if(n.local){
    const d=dist(start,n.p);if(d<=Math.min(.8,min+.19))offer(n.id,d*800);
  }
  while(heap.length){
    const [cost,id]=heap[0],v=heap.pop();
    if(heap.length){
      let pos=0;
      while(pos*2+1<heap.length){
        let j=pos*2+1;if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;
        if(heap[j][0]>=v[0])break;
        heap[pos]=heap[j];pos=j;
      }
      heap[pos]=v;
    }
    if(cost!==t[id])continue;
    for(const e of nodes[id].edges){
      if(closed?.has(e.i))continue;
      const link=snapshot.segments[e.i];
      const mph=(link.directions?.[e.direction]?.speed??link.speed??25)*speedFactor;
      if(mph>0)offer(e.to,cost+e.d*3600/(mph*1.609344),id);
    }
  }
  if(options.timesOnly)return {t,prev};
  return {points:nodes.map((n,i)=>[...n.p,t[i]]).filter(p=>p[2]<=3600),links,t,min};
}
const walk=(a,b)=>stationAccessAllowed(a,b)&&stationAccessAllowed(b,a);
export function accessGraph(data,lines=[],transfers=[],walkKmh=4.5,walkKm=.8,overrides={},proposalsOnly=false){
  const stops=proposalsOnly?[]:data.stops.map(s=>({...s})),index=new Map(stops.map((s,i)=>[s.id,i]));
  const ids=new Map();
  const callIndex=s=>{
    if(!index.has(s.id)){index.set(s.id,stops.length);stops.push(s)}
    return index.get(s.id);
  };
  const planned=lines.map(r=>({...r,seq:r.calls.map(callIndex)}));
  const suppressed=new Set(proposalsOnly?data.routes.map(r=>String(r.id)):[]);
  for(const r of lines){
    if(r.l.mode==='rail'&&r.calls.some(s=>s.id==='sky10047')&&r.calls.some(s=>s.id==='sky10030'))suppressed.add('181');
    if(r.l.id.startsWith('connector-'))for(const id of r.l.gtfs?.routeIds||[])suppressed.add(String(id));
  }
  const buckets=new Map(),foot=stops.map(()=>[]),pts=stops.map(xy);
  const key=(x,y)=>Math.floor(x*2)*1000+Math.floor(y*2);
  for(const [i,[x,y]] of pts.entries()){
    const k=key(x,y);
    for(const dx of [-1000,0,1000])for(const dy of [-1,0,1]){
      for(const j of buckets.get(k+dx+dy)||[]){
        const d=dist(pts[i],pts[j]);
        if(d>.36||!walk(stops[i],stops[j]))continue;
        const source=overrides[stops[i].id]||overrides[stops[j].id]||{};
        const sec=(source.walkMinutes??d*60/walkKmh)*60+(source.bufferMinutes??1.5)*60;
        foot[i].push([j,sec]);foot[j].push([i,sec]);
      }
    }
    if(!buckets.has(k))buckets.set(k,[]);
    buckets.get(k).push(i);
  }
  for(const link of transfers){
    const i=index.get(link.fromStationId),j=index.get(link.toStationId);if(i==null||j==null)continue;
    for(const [a,b] of [[i,j],[j,i]]){
      foot[a]=foot[a].filter(e=>e[0]!==b);
      if(link.enabled!==false)foot[a].push([b,60*(link.walkMinutes+(link.bufferMinutes||0))]);
    }
  }
  data.stopPatterns.forEach((p,i)=>ids.set(i,p.map(s=>index.get(s[0]))));
  return {data,stops,pts,ids,planned,foot,suppressed,walkKmh,walkKm,overrides};
}
// Round-based earliest-arrival scan on the schedule. Each round boards one
// additional vehicle. Walking after alighting is bounded to one transfer.
export function transitReach(g,origin,date,time,options={}){
  const {limit=3600,trace=false}=options;
  const {data,stops,pts,ids,planned,foot,suppressed,walkKmh,walkKm,overrides}=g;
  const end=time+limit,source=xy(origin),active=[];
  for(const offset of (time+limit>=86400?[-1,0,1]:[-1,0])){
    for(const trip of tripsForDate(shiftDate(date,offset),data)){
      if(suppressed.has(String(trip.routeId)))continue;
      const [s,e]=tripTimeRange(trip,data),delta=offset*86400;
      if(s+delta>end||e+delta<time)continue;
      const pat=data.patterns[trip.patternId],seq=ids.get(pat.stopPatternId);
      active.push({seq,trip,code:data.stopPatterns[pat.stopPatternId],start:trip.startTime+delta,a:pat.arrivals,d:pat.departures||pat.arrivals});
    }
  }
  const arrivals=new Float64Array(stops.length).fill(Infinity),ready=arrivals.slice();
  for(let i=0;i<stops.length;i++){
    const d=dist(source,pts[i]);
    if(d<=walkKm&&walk(origin,stops[i]))arrivals[i]=ready[i]=time+3600*d/walkKmh;
  }
  const paths=trace?Array(stops.length).fill(null):null,boardPaths=trace?paths.slice():null;
  for(let round=0;round<4;round++){
    const changed=new Set();
    function reached(i,v,from,depart,service,board,exit){
      if(v>end||v>=arrivals[i])return;
      arrivals[i]=v;changed.add(i);
      if(trace)paths[i]={from,to:i,depart,arrival:v,service,board,exit,previous:boardPaths[from]};
    }
    for(const {seq,code,start,a,d,trip} of active){
      let boarded=-1;
      for(let j=0;j<seq.length;j++){
        if(boarded>=0&&code[j][3]!==1)reached(seq[j],start+a[j],seq[boarded],start+d[boarded],trip,boarded,j);
        if(boarded<0&&code[j][2]!==1&&ready[seq[j]]<=start+d[j])boarded=j;
      }
    }
    for(const route of planned){
      let run=Infinity,from,depart;
      route.calls.forEach((call,i)=>{
        const id=route.seq[i];reached(id,run+call.arrive,from,depart,route);
        if(ready[id]<end){
          const candidate=nextRun(route,ready[id]-call.depart)??Infinity;
          if(candidate<run){run=candidate;from=id;depart=run+call.depart}
        }
      });
    }
    if(!changed.size)break;
    for(const i of changed){
      const t=arrivals[i];
      const custom=overrides[stops[i].id];
      function relax(j,d){
        if(ready[j]<=t+d)return;
        ready[j]=t+d;
        if(trace)boardPaths[j]=paths[i];
      }
      relax(i,60*((custom?.walkMinutes||0)+(custom?.bufferMinutes??1.5)));
      for(const [j,d] of foot[i])relax(j,d);
    }
  }
  return {walkKm,walkKmh,paths,points:pts.map((p,i)=>[...p,arrivals[i]-time,stops[i]]).filter(p=>p[2]<=limit),t:arrivals};
}
export function reachPlaces(reach,places,minutes,mode){
  return places.map(p=>{
    const pos=xy(p);
    let best=Infinity;
    for(const v of reach.points){
      const d=dist(pos,v);
      if(d<=(mode==='drive'?.35:reach.walkKm??.8)&&(!v[3]||walk(v[3],p)))best=Math.min(best,v[2]+d*3600/(reach.walkKmh||4.5));
    }
    return {...p,minutes:best/60};
  }).filter(p=>p.minutes<=minutes).sort((a,b)=>a.minutes-b.minutes);
}
