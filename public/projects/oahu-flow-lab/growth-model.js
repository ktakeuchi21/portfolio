// Flow Lab demand and capacity sensitivity. The county series sets trip totals.
// Planning-area trends change the mixture of origins within this same sample.
import {SYNTHETIC_HOURLY_PROFILE, SYNTHETIC_MARKETS} from './rail-model.js?v=5.7.0';
import {simulateRailNetwork} from './rail-network-model.js?v=5.9.0';
import {normalizeRailServicePlan} from './rail-service-model.js?v=5.7.0';
import {buildBusIntegrationStudy} from './bus-integration-model.js?v=5.9.0';
import {PROPOSED_NETWORK} from './rail-network.js?v=5.7.0';
import {EWA_FERRY_TRANSFER_LINKS} from './ewa-ferry.js?v=3.11.3';
import {lineLegPaths} from './transit-route-geometry.js?v=3.13.0';
import {draftScreen} from './impact-model.js?v=5.9.0';
import {IMPACT,REVISED_PATHS} from './data/growth-corridors.js?v=5.2.0';

import {OPTIONS,NETWORKS,POPULATION} from './growth-inputs.js?v=5.2.0';
export {OPTIONS,NETWORKS,POPULATION};
export const AREAS=[
 ['ewa','ʻEwa / Kapolei',42,'kapolei eastKapolei ewa iroquois neighborhood-411 neighborhood-415 neighborhood-47'],
 ['urban','Urban Honolulu / Pearl City',5,'downtown kalihi pearlcity aiea neighborhood-6 neighborhood-8'],
 ['west','Waiʻanae',-4,'waianae makaha neighborhood-401 neighborhood-makaha'],
 ['central','Central Oʻahu',-12,'waipahu wahiawa mililani neighborhood-501 neighborhood-512'],
 ['north','North Shore',-14,'haleiwa sunset waimea'],
 ['loa','Koʻolau Loa',-5,'kahuku laie hauula kaaawa'],
 ['poko','Koʻolau Poko',-11,'kaneohe kailua kahaluu neighborhood-651 neighborhood-673'],
 ['east','East Honolulu',10,'hawaiikai neighborhood-23']
].map(([id,name,rate,list])=>({id,name,rate,origins:list.split(' ')}));
const areaMap=new Map(AREAS.flatMap(a=>a.origins.map(o=>[o,a])));
const bound=(n,l,h,def)=>Number.isFinite(n)?Math.min(h,Math.max(l,n)):def;
const sum=list=>list.reduce((s,v)=>s+v,0);
const hours=()=>Array(24).fill(0);
export const peakHour=h=>(h>=6&&h<9)||(h>=15&&h<19);
export function normalizeGrowth(input={}){
 const year=Object.hasOwn(POPULATION,input.year)?+input.year:OPTIONS.year;
 return {year,population:Math.round(bound(input.population,800000,1500000,POPULATION[year])),
  pattern:['uniform','regional','west'].includes(input.pattern)?input.pattern:OPTIONS.pattern,
  trips:bound(input.trips,75,150,100),peak:bound(input.peak,0,60,0),
  network:Object.hasOwn(NETWORKS,input.network)?input.network:OPTIONS.network,
  target:bound(input.target,70,100,85)};
}
export function demandFor(inputs,source,baseline=60000){
 const o=normalizeGrowth(inputs);
 const amount=Math.round(baseline*o.population/POPULATION[2025]*o.trips/100);
 if(amount>500000)throw new RangeError('This combination exceeds the simulator limit of 500,000 trips. Lower trips per resident or the design’s base demand.');
 const groups=AREAS.map(a=>({id:a.id,name:a.name,rate:a.rate,base:0,future:0}));
 const total=sum(source.map(m=>m.weight));
 const byId=new Map(groups.map(a=>[a.id,a]));
 const markets=source.map(m=>{
  const a=areaMap.get(m.origin.id);
  if(!a)throw new Error('Missing planning area for '+m.origin.id);
  const group=byId.get(a.id);
  group.base+=baseline*m.weight/total;
  // Scale relative to an interpolated 2025 index inside each 2022–2050
  // forecast. This avoids applying three years of past growth a second time.
  let factor=1;
  if(o.pattern==='regional')factor=(1+a.rate/100*(o.year-2022)/28)/(1+a.rate/100*3/28);
  if(o.pattern==='west' && a.id==='ewa')factor=1+.75*(o.year-2025)/25;
  const weight=m.weight*factor;
  group.future+=weight;
  return {...m,weight};
 });
 const weights=sum(markets.map(m=>m.weight));
 for(const g of groups)g.future=amount*g.future/weights;
 const raw=SYNTHETIC_HOURLY_PROFILE.map((w,h)=>peakHour(h)?w*(1+o.peak/100):w);
 const mass=sum(raw),profile=raw.map(w=>w/mass);
 return {settings:o,amount,markets,groups,profile,peakShare:sum(profile.filter((_,h)=>peakHour(h))),baseline};
}

function corridorLines(lines,key){
 if(key==='original'||key==='draft')return lines;
 const skip=new Set(IMPACT[key].remove);
 return lines.filter(l=>!skip.has(l.id)).map(l=>{
  const paths=REVISED_PATHS[l.id];
  if(!paths)return l;
  const legPaths=lineLegPaths(l).map((old,i)=>paths[i]?.map(([lon,lat])=>({lon,lat}))||old);
  const updated={...l,legPaths};
  if(lineLegPaths(updated).some((v,i)=>v.length!==legPaths[i].length))throw new Error('The station list changed. Verify the reviewed corridors before testing them again.');
  return updated;
 });
}
export function setupGrowth(input={},draft={}){
 const o=normalizeGrowth(input),useDraft=o.network==='draft';
 const config=useDraft?{...draft.config}:{};
 const plan=normalizeRailServicePlan(useDraft?draft.railServicePlan:{});
 const study=buildBusIntegrationStudy({lines:useDraft&&draft.lines?draft.lines:PROPOSED_NETWORK,
  plan:useDraft?draft.busPlan:{},railServicePlan:plan,config,
  transferLinks:useDraft&&draft.transferLinks?draft.transferLinks:EWA_FERRY_TRANSFER_LINKS});
 const direct=useDraft&&draft.busStudyEnabled===false;
 const chosen=useDraft?study.selected:study.coordinated;
 const lines=direct?(draft.lines??PROPOSED_NETWORK):corridorLines(chosen.physicalLines,o.network);
 const markets=direct?SYNTHETIC_MARKETS:study.markets;
 const demand=demandFor(o,markets,study.current.result.config.demandTrips);
 const common={dayType:study.plan.dayType,markets:demand.markets,config:{...config,demandTrips:demand.amount,...(!direct?{catchmentKm:study.plan.walkCatchmentKm}:{})},
  existingTransitShare:direct?0:study.plan.existingTransitShare,accessMode:direct?'mixed':'walk',hourlyProfile:demand.profile};
 const reference=direct?null:{...common,lines:study.current.physicalLines,transferLinks:study.current.transferLinks};
 return {demand,reference,design:{...common,lines,lanePlan:useDraft?draft.lanePlan:undefined,farePlan:useDraft?draft.farePlan:null,railServicePlan:!direct&&chosen.id==='current'?null:plan,
    transferLinks:direct?draft.transferLinks:chosen.transferLinks},
  context:direct?'Your lines · road-only reference':(useDraft?chosen.label:'Coordinated buses')+' · '+study.plan.dayType,
  impact:useDraft?draftScreen(draft):IMPACT[o.network]||null};
}

function serviceName(l){
 if(l.id.startsWith('current-bus-'))return 'TheBus '+l.shortName;
 if(l.id.startsWith('connector-'))return l.name.split(' · coordinated')[0].replace(' · new neighborhood shuttle','')+' · '+l.shortName;
 return l.name;
}
function evaluate(params,withPaths=true){
 const peaks=new Map();
 const result=simulateRailNetwork({...params,onSegmentLoad(edge){
  let line=peaks.get(edge.lineIndex);
  if(!line)peaks.set(edge.lineIndex,line={hours:hours(),sections:[],top:null});
  const h=Math.floor(edge.start);
  line.hours[h]=Math.max(line.hours[h],edge.potentialUtilization);
  if(withPaths){
   const times=line.sections[edge.segmentIndex]??=hours();
   times[h]=Math.max(times[h],edge.potentialUtilization);
  }
  if(!line.top||edge.potentialUtilization>line.top.potentialUtilization)line.top=edge;
 }});
 const active=result.lineResults.map((l,i)=>{
  if(!l.enabled||!l.valid||!l.operations.passengerCapacityPerHour||l.serviceBlocked)return null;
  const t=peaks.get(i),peak=t?.top,d=peak?.direction||0,index=peak?.segmentIndex||0;
  const duration=peak?peak.end-peak.start:1;
  const path=withPaths?l.legPaths.map(leg=>leg.map(({lon,lat})=>[lon,lat])):null;
  return {id:l.id,name:serviceName(l),mode:l.mode,ratio:peak?.potentialUtilization||0,hours:t?.hours||hours(),
   start:peak?.start??null,end:peak?.end??null,from:l.stations[index+d].name,to:l.stations[index+1-d].name,
   demand:(peak?.potential||0)/duration,capacity:l.operations.passengerCapacityPerHour,
   carried:(peak?.carried||0)/duration,boardings:l.passengerBoardings,
   index,sections:withPaths?t?.sections:null,headway:l.config.headwayMinutes,vehicles:l.operations.trainsRequired,path};
 }).filter(Boolean).sort((a,b)=>b.ratio-a.ratio||b.boardings-a.boardings);
 const modeKeys=['bus','rail','ferry'];
 const fleet=Object.fromEntries(modeKeys.map(m=>[m,sum(active.filter(l=>l.mode===m).map(l=>l.vehicles))]));
 const blocked=result.railService?.checks.filter(c=>c.status==='blocked').map(c=>c.message)??[];
 const groups=AREAS.map(a=>{const list=result.markets.filter(m=>areaMap.get(m.origin.id)===a);
  return {id:a.id,car:sum(list.map(m=>m.carTrips)),denied:sum(list.map(m=>m.capacityUnservedPeople)),transit:sum(list.map(m=>m.railPassengerTrips))}});
 const d=result.design;
 const origins=new Map();
 for(const m of result.markets){
  const id=m.origin.id;
  if(!origins.has(id))origins.set(id,{id,name:m.origin.name,demand:0,unserved:0});
  const row=origins.get(id);
  row.demand+=m.existingTransitDemandPeople;
  row.unserved+=m.existingTransitUnservedPeople;
 }
 return {lines:active,fleet,blocked,groups,origins:[...origins.values()],valid:result.valid&&!!active.length&&!blocked.length,
  carOccupancy:result.config.carOccupancy,worst:active[0]?.ratio||0,cars:d.carTrips,riders:d.railPassengerTrips,switches:d.newTransitPassengerTrips,
  denied:d.capacityUnservedPeople,closed:d.offHoursUnservedPeople,unservedExisting:d.existingTransitUnservedPeople,
  cost:result.costs.annualOperating,scheduled:result.costs.annualScheduled,vehicleKm:d.carVehicleKm,
  byHour:result.hourly.map(x=>({car:x.carTrips,riders:x.railPassengerTrips,denied:x.capacityUnservedPeople,demand:x.demandPeople}))};
}

export function runGrowth(input={},draft={},withPaths=true){
 const setup=setupGrowth(input,draft),{reference,design,context,impact,demand}=setup;
 const model=evaluate(design,withPaths);
 const current=reference?evaluate(reference,false):{cars:demand.amount/model.carOccupancy,cost:0,lines:[],groups:[],byHour:[]};
 const {settings,baseline,amount,groups,peakShare}=demand;
 return {model,current,context,impact,settings,baseline,amount,groups,peakShare};
}

function revisedFrequency(l,updates){
 const next=updates.get(l.id);
 if(!next)return l;
 const config={...l.config,headwayMinutes:next};
 if(!l.serviceProfile)return {...l,config};
 // A published profile overrides the nominal headway in simulateRailDesign.
 return {...l,config,serviceProfile:{...l.serviceProfile,headwayMinutes:next,departures:[],scheduleEdited:true}};
}
export function designWithFrequency(design,updates){
 const lines=design.lines.map(l=>revisedFrequency(l,updates));
 let railServicePlan=design.railServicePlan;
 if(railServicePlan){
  const serviceOverrides={...railServicePlan.serviceOverrides};
  for(const l of lines)if(l.mode==='rail'&&updates.has(l.id))serviceOverrides[l.id]={headwayMinutes:updates.get(l.id)};
  railServicePlan={...railServicePlan,serviceOverrides};
 }
 return {...design,lines,railServicePlan};
}
function runChanges(design,updates){
 return evaluate(designWithFrequency(design,updates),false);
}
export function testService(report,draft={},manual=null){
 const {design}=setupGrowth(report.settings,draft);
 return fitFrequency(design,report.model,report.settings.target/100,manual);
}
// Price the same service before and after a frequency test, separately from
// the seven fixed-timetable scenarios.
export function serviceForFares(design){
 const original=evaluate(design,false);
 const {trial,changes,warnings}=fitFrequency(design,original,1,null);
 return {changes,warnings,after:trial?.worst??null,denied:trial?.denied??null,
  vehicleChange:changes.reduce((n,l)=>n+l.vehicles,0),extraCost:trial?trial.scheduled-original.scheduled:null,
  riders:trial?.riders??null,originalCost:original.scheduled,originalPeak:original.worst};
}
function fitFrequency(design,initial,target,manual){
 let updates=new Map();
 const warnings=[];
 let last=initial;
 const min={rail:3,bus:3,ferry:5};
 if(!last.valid)return {trial:null,changes:[],warnings:['Resolve the unavailable lines in Transit before testing service.']};
 if(manual){
  for(const l of initial.lines){
   if(!Object.hasOwn(manual,l.id))continue;
   const headway=bound(manual[l.id],min[l.mode],l.mode==='ferry'?120:l.mode==='rail'?30:60,l.headway);
   if(headway<l.headway)updates.set(l.id,headway);
  }
  if(updates.size)last=runChanges(design,updates);
 }else{
  // Use a limited number of rounds since shorter waits also change route choice.
  let best=initial,bestUpdates=new Map();
  for(let i=0;i<8;i++){
   const proposed=new Map(updates);
   for(const l of last.lines){
    if(l.ratio<=target+1e-7)continue;
    const next=Math.max(min[l.mode],Math.floor(l.headway*target/l.ratio));
    if(next<l.headway-1e-7)proposed.set(l.id,next);
   }
   if([...proposed].every(([k,h])=>updates.get(k)===h))break;
   const candidate=runChanges(design,proposed);
   if(!candidate.valid){
    warnings.push(...candidate.blocked);
    break;
   }
   updates=proposed;
   last=candidate;
   // Changes in which route is attractive can increase pressure. Don't
   // present a run that creates new unmet demand as a recommended fix.
   if(candidate.denied<=best.denied+1e-7 &&
      (candidate.denied<best.denied-1e-7 || candidate.worst<best.worst-1e-7)){
    best=candidate;bestUpdates=proposed;
   }
   if(candidate.worst<=target+1e-7)break;
  }
  last=best;updates=bestUpdates;
 }
 if(!last.valid)return {trial:null,changes:[],warnings:last.blocked};
 const changes=last.lines.flatMap(l=>{
  const old=initial.lines.find(q=>q.id===l.id);
  return old&&l.headway<old.headway-1e-7?[{id:l.id,name:l.name,mode:l.mode,before:old.headway,after:l.headway,vehicles:l.vehicles-old.vehicles,prior:old.ratio,ratio:l.ratio}]:[];
 });
 if(last.worst>target+1e-7)warnings.push('Some sections still exceed the load target. Check the remaining bottlenecks and service constraints.');
 return {trial:last===initial?{...initial,lines:initial.lines.map(({path,sections,...l})=>l)}:last,changes,warnings};
}

// Keep the exact same service package across test years. Re-running route choice
// is essential because faster service can draw additional riders onto a line.
export function scaleCheck(input={},draft={},expanded=false){
 const o=normalizeGrowth(input);
 const standard=year=>({...o,year,population:POPULATION[year],trips:100,peak:0});
 const cases=Object.keys(POPULATION).map(year=>({name:String(year),options:standard(Number(year))}));
 const add=(name,options)=>{
  if(!cases.some(c=>['year','pattern','population','peak','trips'].every(k=>options[k]===c.options[k])))cases.push({name,options});
 };
 const busy={...standard(2050),trips:120,peak:35};
 add('2050 · even growth',{...standard(2050),pattern:'uniform'});
 add('2050 · busy commute',busy);
 add('Your settings',o);
 // These independent tests measure where the first plan stops working.
 // Include them in the schedule search only when explicitly requested.
 const coreCount=cases.length;
 add('Busy · even growth',{...busy,pattern:'uniform'});
 add('Busy · more in ʻEwa',{...busy,pattern:'west'});
 add('Busy · regional growth',{...busy,pattern:'regional'});
 add('Busy · 1.2M residents',{...busy,pattern:'regional',population:1200000});
 const size=expanded?cases.length:coreCount;
 const allDemand=cases.map(c=>setupGrowth(c.options,draft));
 const demand=allDemand.slice(0,size);
 const original=allDemand.map(q=>evaluate(q.design,false));
 const initial=original.slice(0,size);
 if(original.some(m=>!m.valid))return {warning:'Check blocked or unavailable services in the designer first.'};
 const target=o.target/100;
 const maxLoad=runs=>Math.max(...runs.map(r=>r.worst));
 const denied=runs=>sum(runs.map(r=>r.denied));
 const proposed=new Map();
 let runs=initial,best=initial,changes=new Map(),blocked='';
 for(let n=0;n<7&&maxLoad(runs)>target+1e-7;n++){
  const updates=new Map();
  for(const run of runs)for(const l of run.lines){
   if(l.ratio<=target+1e-7)continue;
   const headway=Math.max(l.mode==='ferry'?5:3,Math.floor(l.headway*target/l.ratio));
   if(headway<l.headway-1e-7)updates.set(l.id,Math.min(updates.get(l.id)??Infinity,headway));
  }
  if(!updates.size)break;
  for(const [k,v]of updates)proposed.set(k,v);
  runs=demand.map(q=>runChanges(q.design,proposed));
  const invalid=runs.find(r=>!r.valid);
  if(invalid){blocked=invalid.blocked.join(' ');break}
  if(runs.every((r,i)=>r.denied<=initial[i].denied+1e-7)&&
     (denied(runs)<denied(best)-1e-7||denied(runs)<=denied(best)+1e-7&&maxLoad(runs)<maxLoad(best)-1e-7)){
    best=runs;changes=new Map(proposed);
  }
 }
 const lines=best[0].lines.filter(l=>changes.has(l.id)).map(l=>{
  const prior=initial[0].lines.find(p=>p.id===l.id);
  return {id:l.id,name:l.name,before:prior.headway,after:l.headway,added:l.vehicles-prior.vehicles,mode:l.mode};
 });
 const final=best.concat(allDemand.slice(size).map((q,i)=>changes.size?runChanges(q.design,changes):original[size+i]));
 const results=cases.map(({name,options},i)=>{
  const before=original[i],after=final[i];
  return {name,options,trips:allDemand[i].demand.amount,peak:before.worst,first:before.lines[0].name,
   rail:before.lines.find(l=>l.mode==='rail')?.ratio??null,denied:before.denied,after:after.worst,
   carTrips:before.cars,afterCarTrips:after.cars,riders:before.riders,afterRiders:after.riders,
   unserved:before.unservedExisting,afterUnserved:after.unservedExisting,
   afterDenied:after.denied,afterFirst:after.lines[0].name};
 });
 // Recheck the same 2050 markets under existing service. The shortfall is
 // a distance-weighted measure, not an observed count of stranded passengers.
 const yearIndex=cases.findIndex(c=>c.name==='2050');
 const reference=allDemand[yearIndex].reference;
 const current=reference?evaluate(reference,false):null;
 const access=(current?.origins||[]).filter(a=>a.demand>0).map(a=>{
  const before=original[yearIndex].origins.find(b=>b.id===a.id).unserved;
  const after=final[yearIndex].origins.find(b=>b.id===a.id).unserved;
  return {id:a.id,name:a.name,demand:a.demand,current:a.unserved,before,after,change:after-a.unserved};
 }).sort((a,b)=>b.after-a.after);
 return {access,rows:results.slice(0,size),sensitivity:results.slice(size),expanded,coreCount,lines,
  impact:demand[0].impact,op:best[0].cost-initial[0].cost,
  achieved:maxLoad(best)<=target+1e-7,warning:blocked,target:o.target};
}
