import {laneRules,laneHours,laneSnapshot} from './special-lanes.js?v=5.7.0';
import {clamp,xy,dist} from './motion-model.js?v=5.7.0';
import {CAR_FLOW_ASSUMPTIONS} from './car-flow.js?v=5.7.0';

export const events={
  crash:{name:'Two lanes closed on H-1',place:'H-1 east · ʻAiea',mode:'road',lon:-157.943,lat:21.389,alternative:'Kamehameha Hwy',capacity:.33,diversion:.26},
  zipper:{name:'Zipper lane unavailable',place:'H-1 east · Waipahu',mode:'road',lon:-157.988,lat:21.394,alternative:'Farrington Hwy',capacity:1,diversion:.18},
  rain:{name:'Heavy rain',place:'H-1 · Pearl City',mode:'road',lon:-157.962,lat:21.395,alternative:'Kamehameha Hwy',capacity:.58,diversion:.08},
  rail:{name:'Train breakdown',place:'Pearl Highlands',mode:'rail',lon:-157.979855,lat:21.39669,alternative:'Parallel buses',capacity:0,diversion:.5},
  crowd:{name:'Stadium concert ends',place:'Aloha Stadium',mode:'road',lon:-157.929,lat:21.373,alternative:'Moanalua Fwy',capacity:.9,diversion:.32},
  ferry:{name:'Express ferry suspended',place:'Iroquois Point',mode:'ferry',lon:-157.971847,lat:21.328477,alternative:'ʻEwa feeder bus',capacity:0,diversion:.6},
};
export function detourRoad(r,event){
  return ({crash:/KAMEHAMEHA|KAM HWY/,zipper:/FARRINGTON/,rain:/KAMEHAMEHA|KAM HWY/,crowd:/MOANALUA/})[event]?.test(r.name);
}
export function affected(r,e){
  return r.modeled&&r.name.includes('H1 FWY')&&(e==='rain'||e==='crowd'||!r.name.startsWith('W'));
}
export function testEvent(id,start,duration,roads,traffic,result,dayType='weekday',ferryLoad=60,volume=100){
  const e={...events[id]},center=xy(e),local=roads.map((r,i)=>({r,i,d:dist(center,xy({lon:r.center[0],lat:r.center[1]}))})).filter(p=>p.d<7&&p.r.modeled).sort((a,b)=>a.d-b.d);
  const main=local.filter(p=>affected(p.r,id)),alt=local.filter(p=>detourRoad(p.r,id));
  const road=e.mode==='road',hour=Math.floor(start/3600),line=result.lineResults.find(l=>l.id==='ewaHonoluluFerry');
  const rules=laneRules(result?.lanePlan);
  const window=laneHours(rules,'zipper',dayType);
  if(id==='zipper'){
    const at=plan=>laneSnapshot(plan,start/3600,dayType,result?.config?.carOccupancy).factors.waiawa[0];
    e.capacity=at({...rules,zipper:{...rules.zipper,enabled:false}})/at(rules);
  }
  const eligible=id!=='zipper'||Boolean(window&&start>=window[0]*60&&start<window[1]*60);
  const onLine=s=>id==='rail'?[s.fromStationId,s.toStationId].includes('sky10053'):s.lineId===line?.id;
  const loads=result.segmentLoads.filter(s=>{
    const line=result.lineResults[s.lineIndex];
    return onLine(s)&&line?.mode===e.mode&&start>=line.operations.serviceStartHour*3600&&start<line.operations.serviceEndHour*3600;
  });
  const service=Math.max(0,...loads.map(s=>s.hourlyCapacity[hour]));
  const ridership=Math.max(0,...loads.map(s=>Math.max(s.hourlyForwardPassengers[hour],s.hourlyReversePassengers[hour])));
  // Limit alternative traffic to available room on one representative receiving road.
  const rates=new Map();
  for(const stream of traffic.cars.streams){
    const i=stream.roadIndex;
    rates.set(i,Math.max(rates.get(i)||0,stream.demandedCarsPerHour));
  }
  const peak=Math.max(0,...main.slice(0,6).map(p=>rates.get(p.i)||0));
  const receiving=alt.find(p=>rates.has(p.i));
  const spare=receiving?Math.max(0,CAR_FLOW_ASSUMPTIONS[receiving.r.roadClass].lanesPerDirection*1450-rates.get(receiving.i)):0;
  const relief=road?spare:id==='rail'?360:90;
  const capacity=road?5100:service;
  const demand=road?peak*clamp(volume,50,200)/100:id==='ferry'?service*clamp(ferryLoad,0,100)/100:ridership;
  const unit=road?'cars':'riders';
  let queue=0,diverted=0,departed=0,arrived=0,minutes=0,peakQueue=0;
  const available=eligible&&capacity>0&&demand>.01;
  const disruptive=t=>available&&t<duration&&(id!=='zipper'||start+t*60<window[1]*60);
  const every=[{t:0,queue,diverted,departed,arrived,minutes,peakQueue,active:disruptive(0),alternate:0,served:0,limit:capacity*(disruptive(0)?e.capacity:1)/60}];
  // Minute by minute, arrivals join the previous queue. Only the portion
  // accepted by an alternate service leaves the primary route before service.
  for(let t=0;t<duration+180;t++){
    const active=disruptive(t);
    const inflow=(demand+(id==='crowd'&&active?5800*Math.exp(-t/30):0))/60;
    const limit=capacity*(active?e.capacity:1)/60;
    const alternate=active?Math.min(relief/60,inflow*e.diversion,Math.max(0,queue+inflow-limit)):0;
    const served=Math.min(queue+inflow-alternate,limit);
    queue=Math.max(0,queue+inflow-alternate-served);minutes+=queue;
    arrived+=inflow;diverted+=alternate;departed+=served;peakQueue=Math.max(peakQueue,queue);
    every.push({queue,arrived,diverted,departed,peakQueue,minutes,active:disruptive(t+1),alternate,served,limit,t:t+1});
    if(!disruptive(t+1)&&queue<.01)break;
  }
  return {id,e,roads,center,every,unit,road,main,alt,capacity,demand,relief,duration,start,eligible,available};
}
// Queue propagates upstream at 120 cars per lane-km, then recedes.
export function incidentFactor(test,row,r){
  if(!row||!test.available||!test.road)return 1;
  const [x,y]=r.pt;
  const d=Math.hypot(x-test.center[0],y-test.center[1]);
  if(test.id==='rain'&&row.active&&!affected(r,test.id))return .72;
  if(detourRoad(r,test.id)&&d<6)return 1-.38*row.alternate*60/(test.relief||1);
  if(!affected(r,test.id)||x>test.center[0]+.6)return 1;
  const tail=row.queue/360;
  return d<.75+tail?clamp((row.active?test.e.capacity:1)/(1+tail*.55),.09,1):1;
}
