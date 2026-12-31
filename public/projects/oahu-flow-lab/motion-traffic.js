import {createCarFlowModel,carPosition} from './car-flow.js?v=5.7.0';
import {createRoadModel} from './island-model.js?v=5.7.0';
import {evaluateRailTraffic} from './rail-traffic.js?v=5.7.0';
import {prepareRoadProjects} from './road-project-model.js?v=5.7.0';
import {activeTrips,vehiclePosition} from './transit-engine.js?v=3.17.0';
import {masksFor,xy,runsAt} from './motion-model.js?v=5.7.0';
import {incidentFactor} from './motion-stress.js?v=5.7.0';
export const paint={car:'#eead61',bus:'#54ceff',rail:'#ebbeff',ferry:'#46efe1',free:'#72e398',slow:'#ffd26b',heavy:'#ff6954',severe:'#ff385f'};
const get=async path=>{
  const r=await fetch('data/'+path);if(!r.ok)throw Error('Could not load '+path);return r.json();
};
export async function loadIsland(){
  const [geo,gt,study,projects]=await Promise.all(['roads.geojson','transit.json','station-studies.json','road-projects.json'].map(get));
  const model=createRoadModel(geo),flow=createCarFlowModel(model);
  const context=prepareRoadProjects(model,flow,projects);
  const roads=model.roads;
  for(const r of roads){
    r.xy=r.lines.map(line=>line.map(([lon,lat])=>xy({lon,lat})));
    r.major=['motorway','trunk','primary'].includes(r.roadClass);
    r.pt=xy({lon:r.center[0],lat:r.center[1]});
  }
  let last='',pair,masks=masksFor(roads),radius=3,prior;
  const stationData=new Map(study.stations.map(s=>[s.id,s]));
  function snapshot(state,force=false){
    const {now,reference,result,dayType,entry}=state;
    if(radius!==(result.config.catchmentKm||3)){
      radius=result.config.catchmentKm||3;masks=masksFor(roads,radius);
    }
    const hour=Math.floor(now/60)/60;
    const key=[Math.floor(now/60),dayType,state.plan,state.weight].join('|');
    if(key===last&&prior===result&&!force)return pair;
    const hasRoad=entry.roadProjects?.makakilo?.enabled&&state.plan!=='current';
    const next=evaluateRailTraffic({roadModel:model,flowModel:flow,hour,markerWeight:state.weight,result,proximity:masks(result,hour),
      baselineResult:reference,baselineProximity:masks(reference,hour),dayType,
      ...(hasRoad?{roadProjects:entry.roadProjects,roadProjectsContext:context}:{} )});
    for(const side of ['baseline','design']){
      const old=pair?.[side]?.cars,prev=old?.offsets;
      const c=next[side].cars;
      c.offsets=new Float64Array(c.streams.length);
      c.frozen=now;
      if(prev&&!force&&Math.abs(now-old.frozen)<360)c.streams.forEach((s,i)=>{
        const p=old.streams[i];
        if(p?.id===s.id)c.offsets[i]=(prev[i]+(now-old.frozen)/3600*p.speedKph*p.direction/p.lengthKm)%1;
      });
    }
    prior=result;last=key;pair=next;return pair;
  }
  let tripList=[],lastTrip='',transitTypes=new Map(gt.routes.map(r=>[r.id,Number(r.type)===3?'bus':'rail']));
  function vehicles(state,design){
    if(!design&&state.entry.busStudyEnabled===false)return [];
    const {now,date}=state,key=date+'-'+Math.floor(now);
    if(lastTrip!==key){lastTrip=key;tripList=activeTrips(date,now,gt)}
    const vehicles=[];
    for(const run of tripList){
      if(design&&(state.entry.busStudyEnabled===false||state.suppressed.has(String(run.trip.routeId))))continue;
      const p=vehiclePosition(run.trip,now-run.serviceDayOffset*86400,gt);
      if(!p)continue;
      vehicles.push({...p,tripId:run.trip.id,angle:(p.bearing-90)*Math.PI/180,mode:transitTypes.get(run.trip.routeId)});
    }
    if(design)vehicles.push(...runsAt(state.routes,now));
    return vehicles;
  }
  return {model,flow,context,roads,gt,snapshot,vehicles,stationData,projects};
}
export function carsAt(side,now,fn,test,row){
  const c=side.cars,t=(now-c.frozen)/3600;
  // Integrate changes in speed so a growing queue never rewinds a dot.
  const motion=test?(test.motion??=new Map()):null;
  for(const m of c.markers){
    const s=c.streams[m.streamIndex];
    const v=test&&s.roadIndex<test.roads.length?incidentFactor(test,row,test.roads[s.roadIndex]):1;
    let phaseStart=c.offsets[m.streamIndex];
    if(motion){
      let sample=motion.get(s.id);
      if(!sample||now<sample.now||now-sample.now>120){
        sample={now,pos:phaseStart+t*v*s.direction*s.speedKph/s.lengthKm};
        motion.set(s.id,sample);
      }else if(now>sample.now){
        sample.pos=(sample.pos+(now-sample.now)*sample.rate)%1;sample.now=now;
      }
      sample.rate=v*s.direction*s.speedKph/(3600*s.lengthKm);
      phaseStart=sample.pos;
    }
    const time=motion?0:t;
    const p=carPosition(s,m.phase+phaseStart,time);
    if(!p)continue;
    const phase=((m.phase+phaseStart+time*s.direction*s.speedKph/s.lengthKm)%1+1)%1;
    fn(p,v<.5?'severe':v<.82?'heavy':s.congestionLevel,Math.min(1,phase*12,(1-phase)*12),s);
  }
}
