import {tripsForDate,vehiclePosition} from './transit-engine.js?v=3.17.0';
import {PROPOSED_NETWORK} from './rail-network.js?v=3.17.0';
import {EWA_FERRY_TRANSFER_LINKS} from './ewa-ferry.js?v=3.11.3';
import {buildBusIntegrationStudy} from './bus-integration-model.js?v=4.1.0';
import {normalizeRailServicePlan} from './rail-service-model.js?v=3.17.0';
import {lineLegPaths,preparePath,pointAlongPath} from './transit-route-geometry.js?v=3.13.0';
import {simulate,PRESETS,CORRIDORS} from './model.js';
import {networkReductionAt} from './rail-traffic.js?v=3.16.0';
import {simulateRailNetwork} from './rail-network-model.js?v=4.1.0';

export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const xy=p=>[(p.lon+157.96)*103.6,(21.48-p.lat)*111.2];
export const geo=([x,y])=>({lon:x/103.6-157.96,lat:21.48-y/111.2});
export const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export const usable=l=>l.valid && l.enabled!==false && !l.serviceBlocked && !l.blocked && l.operations?.operatingTrains>0;
export const extras=r=>r.lineResults.filter(l=>usable(l)&&!l.id.startsWith('current-bus-')&&l.id!=='current-skyline');
export const fmt=(x,d=0)=>x.toLocaleString('en-US',{maximumFractionDigits:d});
export const money=n=>(n<0?'−':'')+'$'+(Math.abs(n)>=1e9?fmt(Math.abs(n)/1e9,2)+'B':Math.abs(n)>=1e6?fmt(Math.abs(n)/1e6,1)+'M':fmt(Math.abs(n)));
export function clock(seconds,precise=false){
  const t=Math.floor(seconds),h=Math.floor(t/3600)%24;
  return (h%12||12)+':'+String(Math.floor(t/60)%60).padStart(2,'0')+(precise?':'+String(t%60).padStart(2,'0'):'')+(h<12?' am':' pm');
}
export function buildStudy(entry={},dayType='weekday'){
  const inputs={lines:entry.lines||PROPOSED_NETWORK,transferLinks:entry.transferLinks||EWA_FERRY_TRANSFER_LINKS,config:entry.config||{},plan:{...entry.busPlan,dayType},railServicePlan:normalizeRailServicePlan(entry.railServicePlan)};
  const study=buildBusIntegrationStudy(inputs);
  if(entry.busStudyEnabled===false){
    const result=simulateRailNetwork(inputs);
    const baseline=simulateRailNetwork({lines:[],config:inputs.config});
    return {...study,current:{...study.current,result:baseline},coordinated:{...study.coordinated,result}};
  }
  return study;
}
// Direction-specific stop calls, including dwell and single-vehicle alternation.
export function timetables(result){
  return extras(result).flatMap(l=>{
    const tracks=lineLegPaths(l);
    return [false,true].map(reverse=>{
      const path=reverse?tracks.slice().reverse().map(row=>row.slice().reverse()):tracks;
      const stops=reverse?l.stations.slice().reverse():l.stations;
      const minutes=reverse?l.legMinutes.slice().reverse():l.legMinutes;
      const interval=l.config.headwayMinutes*60;
      const offset=(l.departureOffsetsMinutes?.[reverse?'reverse':'forward']??(reverse&&l.operations.operatingTrains===1?interval/120:0))*60;
      const start=l.operations.serviceStartHour*3600+offset,end=l.operations.serviceEndHour*3600;
      let t=0;
      const calls=stops.map((s,i)=>{
        const arrive=t;
        if(i>0&&i<stops.length-1)t+=l.config.dwellSeconds;
        const depart=t;
        if(i<minutes.length)t+=minutes[i]*60;
        return {...s,arrive,depart};
      });
      return {l,reverse,calls,legs:path.map(preparePath),start,end,interval,span:t};
    });
  });
}
// Follow the very same full-length Skyline trip seen on the service map.
// Short turns still appear in map playback and in travel-time searches.
export function skylineRuns(reference,gt,date,stationData){
  const ref=reference.lineResults.find(l=>l.id==='current-skyline');
  if(!ref)return [];
  const l={...ref,id:'skyline',name:'Skyline',stations:ref.stations.map(st=>({...st,
    name:stationData.get(st.id)?.name||st.name.replace(/ STATION$/,'').toLowerCase().replace(/(^| )\w/g,c=>c.toUpperCase())}))};
  const trips=tripsForDate(date,gt).filter(t=>String(t.routeId)==='181').sort((a,b)=>a.startTime-b.startTime);
  return timetables({lineResults:[l]}).map(r=>{
    const timetable=new Map();
    for(const trip of trips){
      const pattern=gt.patterns[trip.patternId],stops=gt.stopPatterns[pattern.stopPatternId];
      if(stops.length!==r.calls.length||!stops.every(([id],i)=>r.calls[i].id==='sky'+id))continue;
      if(trip.startTime+pattern.arrivals.at(-1)>86399)continue;
      timetable.set(trip.startTime,{pattern,trip,gt});
    }
    if(timetable.size)Object.assign(r,{timetable,start:timetable.keys().next().value});
    return r;
  }).filter(r=>r.timetable);
}
export function scheduleTrip(route,start){
  const run=route.timetable?.get(start);
  if(!run)return route;
  const {pattern}=run;
  const calls=route.calls.map((c,i)=>({...c,arrive:pattern.arrivals[i],depart:(pattern.departures||pattern.arrivals)[i]}));
  return {...route,run,calls,span:calls.at(-1).arrive};
}
export function nextRun(route,t){
  if(route.timetable)return Array.from(route.timetable.keys()).find(v=>v>=t)??null;
  const d=route.start+Math.max(0,Math.ceil((t-route.start)/route.interval))*route.interval;
  return d<route.end?d:null;
}
export function ridePosition(route,age){
  const {calls,legs}=route;
  let i=0;
  while(i<calls.length-2&&calls[i+1].arrive<=age)i++;
  if(route.run){
    const {gt,trip}=route.run;
    const pos=vehiclePosition(trip,trip.startTime+clamp(age,0,route.span),gt);
    if(pos)return {...pos,i,angle:(pos.bearing-90)*Math.PI/180,stopped:age<calls[i].depart||age>=route.span};
  }
  const elapsed=age-calls[i].depart,duration=calls[i+1].arrive-calls[i].depart||1;
  const u=clamp(elapsed/duration,0,1);
  // Trapezoidal speed curve preserves each planned arrival and dwell.
  const speed=route.l.config.speedKmh/3.6,acc=route.l.config.accelerationMps2||1;
  const ramp=route.l.mode==='rail'?clamp(speed/acc/duration,.018,.5):0;
  const t=u<ramp?u*u/(2*ramp*(1-ramp)):u>1-ramp?1-(1-u)**2/(2*ramp*(1-ramp)):(u-ramp/2)/(1-ramp);
  const p=pointAlongPath(legs[i],t),a=xy(pointAlongPath(legs[i],Math.max(0,t-.005))),b=xy(pointAlongPath(legs[i],Math.min(1,t+.005)));
  return {...p,i,t,angle:Math.atan2(b[1]-a[1],b[0]-a[0]),stopped:age<calls[i].depart||age>=route.span};
}
export function runsAt(routes,seconds){
  const active=[];
  for(const route of routes){
    let start=nextRun(route,seconds-route.span);
    if(start==null)continue;
    for(;start<=seconds&&start<route.end;start+=route.interval){
      active.push({...ridePosition(route,seconds-start),route,start,mode:route.l.mode});
    }
  }
  return active;
}
// Reproduce the designer's strongest nearby corridor mask. Test road centers
// only in the catchment of each line segment. Cache the sparse index per line.
export function masksFor(roads,radius=3){
  const bins=new Map(),cache=new WeakMap(),bin=1;
  const point=roads.map((r,i)=>{
    const p=xy({lon:r.center[0],lat:r.center[1]});
    const k=Math.floor(p[0]/bin)*1000+Math.floor(p[1]/bin);
    if(r.modeled){if(!bins.has(k))bins.set(k,[]);bins.get(k).push(i)}
    return p;
  });
  function mask(line){
    if(cache.has(line))return cache.get(line);
    const values=new Float32Array(roads.length);
    for(const points of lineLegPaths(line))for(let j=1;j<points.length;j++){
      const [x,y]=xy(points[j-1]),[u,v]=xy(points[j]),dx=u-x,dy=v-y;
      for(let a=Math.floor((Math.min(x,u)-radius)/bin);a<=(Math.max(x,u)+radius)/bin;a++){
        for(let b=Math.floor((Math.min(y,v)-radius)/bin);b<=(Math.max(y,v)+radius)/bin;b++){
          for(const i of bins.get(a*1000+b)||[]){
            const X=point[i][0]-x,Y=point[i][1]-y,t=clamp((X*dx+Y*dy)/(dx*dx+dy*dy||1),0,1);
            values[i]=Math.max(values[i],1-Math.sqrt((X-t*dx)**2+(Y-t*dy)**2)/radius);
          }
        }
      }
    }
    cache.set(line,values);return values;
  }
  const combined=new WeakMap();
  return (r,hour)=>{
    const active=r.lineResults.filter(l=>usable(l)&&networkReductionAt(hour,l,r)>0);
    const key=active.map(l=>l.id).join('|');
    if(combined.get(r)?.key===key)return combined.get(r).data;
    const data=new Float32Array(roads.length);
    for(const line of active){const arr=mask(line);for(let i=0;i<data.length;i++)data[i]=Math.max(data[i],arr[i])}
    combined.set(r,{key,data});return data;
  };
}
export {PRESETS,CORRIDORS};
export function corridorStudy(preset,corridor,hour,custom={},weekday=true){
  const chosen=preset==='explorer'?custom:PRESETS[preset];
  const baseline=simulate({...PRESETS.baseline,corridor,hour,demand:chosen.demand,zipper:weekday});
  const scenario=simulate({...chosen,corridor,hour,zipper:chosen.zipper&&weekday});
  const active=s=>s.modes.filter(m=>m.time>0);
  const rows=active(scenario).map(m=>{
    const b=baseline.modes.find(v=>v.id===m.id);
    return {...m,delta:m.time-b.time,from:b.people,queue:m.people-m.served,oldQueue:b.people-b.served};
  });
  return {rows,baseline,scenario,chosen};
}
export function gains(current,proposal,origin,days,rate){
  const totals=result=>result.markets.reduce((s,m)=>{
    if(origin!=='all'&&origin!==m.origin.id)return s;
    const minutes=m.paths.reduce((n,p)=>n+p.newTransitPassengerTrips*p.railMinutes,0);
    s.minutes+=(m.driverDemandPeople-m.newTransitPassengerTrips)*m.carMinutes+minutes;
    s.km+=m.carTrips*m.roadKm;
    s.cars+=m.carTrips;s.trips+=m.driverDemandPeople;
    return s;
  },{minutes:0,km:0,cars:0,trips:0});
  const a=totals(current),b=totals(proposal);
  return {hours:(a.minutes-b.minutes)/60*days,cost:(a.km-b.km)*days*rate,vehicles:a.cars-b.cars,trips:a.trips,
    investment:proposal.costs.capexTotal-current.costs.capexTotal,operations:proposal.costs.annualOperating-current.costs.annualOperating};
}
// Each transit itinerary contributes once, including transfers.
export function movement(result,hour){
  const out=[];
  for(const m of result.markets){
    const [toward,away]=m.movements[Math.floor(hour)];
    for(const [a,b,mix] of [[m.origin,m.destination,toward],[m.destination,m.origin,away]]){
      for(const [mode,n] of Object.entries(mix))if(n>0)out.push({a,b,mode,n});
    }
  }
  return out;
}
