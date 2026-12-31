import {xy,dist,clamp,scheduleTrip,ridePosition,movement} from './motion-model.js?v=5.7.0';

export const nice=c=>({sky10046:'UH West Oʻahu',sky10044:'West Loch',sky10056:'Leeward CC',sky10031:'Lagoon Drive',sky10033:'Makalapa',sky10032:'Airport',sky10030:'Kalihi TC',sky10043:'Waipahu TC',downtown:'Downtown',kapolei:'Kapolei', 'hickam-terminal':'Hickam', 'iroquois-terminal':'Iroquois Point','aloha-tower-ferry':'Aloha Tower'})[c?.id]||c?.name||'';
export function departures(r){
  if(r.timetable)return [...r.timetable.keys()];
  const times=[];
  if(!(r.interval>0))return times;
  for(let t=r.start;t<r.end&&t+r.span<86400;t+=r.interval)times.push(t);
  return times;
}
export function servicesAt(routes,t){
  const active=[];
  for(const service of routes){
    for(const start of departures(service)){
      if(start>t)break;
      const route=scheduleTrip(service,start),age=t-start;
      if(age>route.span)continue;
      const p=ridePosition(route,age),a=route.calls[p.i],b=route.calls[p.i+1];
      active.push({service,route,start,p,progress:p.i+(p.t??clamp((age-a.depart)/(b.arrive-a.depart||1),0,1))});
    }
  }
  return active;
}
export function findRun(service,stop,time,margin=0){
  const times=departures(service);
  for(const start of times){
    const route=scheduleTrip(service,start),call=route.calls.find(c=>c.id===stop);
    if(call&&start+call.depart>=time+margin)return {start,departure:start+call.depart,route,call};
  }
  return null;
}
export function exits(routes,at,from,time,walk=180){
  return routes.filter(r=>r.l.id!==from&&r.calls.slice(0,-1).some(c=>c.id===at)).map(r=>{
    const first=findRun(r,at,time),next=findRun(r,at,time,walk);
    return {line:r.l.name,mode:r.l.mode,to:nice(r.calls.at(-1)),missed:!!first&&first.departure<time+walk,next};
  });
}
// A separate stopping pattern for the diagram and the run it opens. Keep the
// same running times on every link. Only skipped dwell is credited.
export function limited(r,interchanges){
  if(r.timetable||r.calls.length<4||r.l.mode!=='rail')return r;
  const calls=[],legs=[];
  let skip=0;
  for(const [i,c] of r.calls.entries()){
    if(i===0||i===r.calls.length-1||(r.reverse?r.calls.length-1-i:i)%3===0||interchanges.has(c.id)){
      calls.push({...c,arrive:c.arrive-skip,depart:c.depart-skip});
    }else skip+=c.depart-c.arrive;
  }
  if(!skip)return r;
  for(let i=1;i<calls.length;i++){
    const parts=r.legs.slice(r.calls.findIndex(c=>c.id===calls[i-1].id),r.calls.findIndex(c=>c.id===calls[i].id));
    let length=0;
    const points=[],distances=[];
    for(const part of parts){
      for(let j=points.length?1:0;j<part.points.length;j++){points.push(part.points[j]);distances.push(length+part.distances[j])}
      length+=part.length;
    }
    legs.push({points,distances,length});
  }
  return {...r,express:true,calls,legs,span:r.span-skip,saved:skip};
}
export function stoppingPattern(routes,express){
  if(!express)return routes;
  const counts=new Map();
  for(const r of routes.filter(r=>!r.reverse))for(const c of r.calls)counts.set(c.id,1+(counts.get(c.id)||0));
  const hubs=new Set([...counts].filter(([,n])=>n>1).map(([id])=>id));
  return routes.map(r=>limited(r,hubs));
}
export function loadAt(route,call,hour){
  const l=route.l,h=Math.floor(hour)%24,i=l.stations.findIndex(c=>c.id===call.id),index=route.reverse?i-1:i;
  const seg=l.segmentLoads[index],prefix=route.reverse?'hourlyReverse':'hourlyForward';
  const riders=seg?.[prefix+'Passengers']?.[h]||0;
  const potential=seg?.[prefix+'Potential']?.[h]||riders;
  return {riders,potential,load:riders/(seg?.hourlyCapacity?.[h]||1)};
}
export function platformInputs(route,stop,now){
  const i=route.calls.findIndex(c=>c.id===stop),h=Math.floor(now/3600);
  const entering=i>0?loadAt(route,route.calls[i-1],h).riders:0,out=loadAt(route,route.calls[i],h);
  // Reconstruct turnover from adjacent hourly segment loads. Alight at
  // least the reduction in load and turn over a fifth of through traffic.
  const alight=Math.max(0,entering-out.riders)+.20*Math.min(entering,out.riders);
  return {demand:Math.max(0,out.potential-entering+alight),incoming:entering,alight,
    capacity:Math.floor(route.l.operations.usablePassengersPerTrain||route.l.config.capacity)};
}
// Fixed boarding batches including passengers with no room on a previous
// train. Same result on seek as on continuous playback.
export function queueAt(params,headway,seconds){
  const gap=headway*60,arrivals=Math.floor(params.demand*seconds/3600);
  const incoming=Math.min(params.capacity,Math.round(params.incoming*gap/3600));
  const alight=Math.min(incoming,Math.round(params.alight*gap/3600));
  const room=params.capacity-incoming+alight;
  let boarded=0,left=0,lastBatch=0;
  for(let t=gap;t<=seconds;t+=gap){
    const available=Math.floor(params.demand*t/3600)-boarded;
    lastBatch=Math.min(room,available);
    left=available-lastBatch;boarded+=lastBatch;
  }
  return {incoming,alight,room,arrivals,boarded,left,lastBatch,queue:arrivals-boarded,
    trains:Math.floor(seconds/gap),until:gap-seconds%gap,gap};
}

export const purposes={all:'All trips',work:'Work',school:'School',shopping:'Shopping',tourism:'Visitors',recreation:'Recreation'};
export function purposeWeights(row,hour,weekday=true){
  const places=[row.a.id,row.b.id],has=(...ids)=>ids.some(x=>places.includes(x));
  const peak=(h,w)=>Math.exp(-.5*((hour-h)/w)**2);
  const weights={
    work:(weekday?1:.35)*(1+4*peak(7,1.7)+3.7*peak(17,1.8))*(has('downtown','pearlharbor','hickam')?2:1),
    school:(weekday?1:.05)*(.05+1.8*peak(7,1)+2.4*peak(15,1))*(has('uh')?4:1),
    shopping:(.05+peak(12,2.8)+.5*peak(18,2))*(has('alamoana','aiea','kapolei')?3:1),
    tourism:(.16+.45*peak(11,4))*(has('waikiki','haleiwa','airport','kailua')?5:1),
    recreation:(weekday?1:2)*(.12+peak(18,2)+.5*peak(10,2))
  };
  const sum=Object.values(weights).reduce((a,b)=>a+b,0);
  return Object.fromEntries(Object.entries(weights).map(([k,v])=>[k,v/sum]));
}
export function tripsByPurpose(result,hour,purpose,weekday){
  return movement(result,hour).map(row=>({...row,n:row.n*(purpose==='all'?1:purposeWeights(row,Math.floor(hour),weekday)[purpose])}));
}
export function growth(year,intensity,protect){
  const share=protect||year<0?0:(year===0?.10:year===5?.35:year===10?.6:1)*intensity/100;
  const blocks=Math.round(28*share),homes=blocks*18;
  return {blocks,homes,shops:blocks*2,parking:Math.max(0,560-blocks*16),trees:blocks*5,
    cycleKm:blocks*.1,paths:blocks*.14,price:Math.round(100+share*14),risk:share>.65?'High':share>.25?'Moderate':share?'Low':'Unchanged'};
}
export const weatherNames={clear:'Clear',cloud:'Cloud cover',rain:'Rain'};
export const scenarios={
  h1:{name:'H-1 shutdown',road:/H1 FWY/,at:[-157.975,21.393],radius:3.3},
  coast:{name:'Farrington collision',road:/FARRINGTON HWY/,at:[-158.141,21.375],radius:3},
  pali:{name:'Pali Highway closure',road:/PALI HWY/,at:[-157.795,21.367],radius:3},
  wave:{name:'Tsunami evacuation demand',coast:true,demand:1.65},
  storm:{name:'Hurricane preparation',demand:1.4,speed:.58},
  outage:{name:'Network rail outage',rail:true},
  fuel:{name:'Fuel shortage',demand:1.35,speed:.8}
};
export function exposure(event,roads){
  const spec=scenarios[event],hits=new Set();
  if(spec.road){
    const center=xy({lon:spec.at[0],lat:spec.at[1]});
    roads.forEach((r,i)=>{if(spec.road.test(r.name)&&dist(center,r.pt)<spec.radius)hits.add(i)});
  }
  return hits;
}
export function scenicNote(route,p){
  const a=route.calls[p.i],b=route.calls[p.i+1],ids=[a.id,b.id];
  if(route.l.mode==='ferry')return route.l.id==='iroquoisFerry'?'Pearl Harbor entrance':'South shore · Honolulu Harbor';
  const names=[['upperkalihi','Koʻolau Range'],['kaneohe','Windward coast'],['haleiwa','North Shore fields'],['dole-plantation','Central plateau'],['makaha','Waiʻanae coastline'],['koolina','Leeward coast'],['sky10032','Airport district'],['sky10033','Pearl Harbor'],['hawaiikai','Maunalua Bay'],['downtown','Honolulu skyline'],['sky10047','ʻEwa Plain']];
  return names.find(([key])=>ids.includes(key))?.[1]||nice(a)+' → '+nice(b);
}
