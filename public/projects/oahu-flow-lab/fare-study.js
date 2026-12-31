import {normalizeFare,policyFor,POLICIES,commutePrice,rideTaps,fareExpenses} from './fare-policy.js?v=5.9.0';
import {setupGrowth,serviceForFares,designWithFrequency} from './growth-model.js?v=5.9.0';
import {simulateRailNetwork,previewTransitJourney} from './rail-network-model.js?v=5.9.0';
import {applyIncrementalCapital} from './bus-integration-model.js?v=5.9.0';
import {BUS_INTEGRATION_DATA} from './bus-integration-data.js?v=5.5.2';
import {evaluateNetwork} from './island-model.js?v=5.7.0';
import {networkReductionAt} from './rail-traffic.js?v=5.7.0';
import {masksFor} from './motion-model.js?v=5.9.0';

const sum=xs=>xs.reduce((a,b)=>a+b,0);
const ratio=(x,y)=>y>0?x/y:null;
const PV=(r,n)=>r?(1-(1+r)**-n)/r:n;
export function budget(result){
 const f=result.fares,receipts=f?.annual||0;
 const {operating,admin,extra}=fareExpenses(result.costs.annualScheduled??result.costs.annualOperating,f?.plan);
 return {admin,extra,operating,receipts,net:operating-receipts,
  subsidy:Math.max(0,operating-receipts),recovery:ratio(receipts,operating),
  perRide:ratio(operating-receipts,result.design.railPassengerTrips*result.config.demandDays),
  publicCost:result.costs.annualizedCapital+operating-receipts};
}
const delayCost=km=>km*.147/1.609344; // USDOT FY 2026, table A-14, urban.
const safetyCost=km=>km*.019/1.609344;
const noiseCost=km=>km*.0021/1.609344;
function totals(r){
 const {design:d,config:c}=r;
 // Door-to-door time of people who could have driven, including all
 // transit legs. No implicit time benefit for an unserved existing rider.
 const minutes=sum(r.markets.map(m=>m.driverCohortMinutes));
 const peak=r.lineResults.filter(l=>l.enabled&&l.valid&&!l.serviceBlocked).sort((a,b)=>b.design.peakPotentialUtilization-a.design.peakPotentialUtilization)[0];
 return {trips:d.railPassengerTrips,fromCars:d.newTransitPassengerTrips,existing:d.existingTransitPassengerTrips,
  unserved:d.existingTransitUnservedPeople,missed:d.capacityUnservedPeople,
  cars:d.carTrips,km:d.carVehicleKm,minutes,peak:d.peakPotentialUtilization,
  line:peak?.id.startsWith('current-bus-')?'TheBus '+peak.shortName:peak?.name||'—',
  fareLoss:r.fares.existingLost,cohorts:r.fares.cohorts,price:ratio(r.fares.daily,d.railPassengerTrips),
  hours:r.hourly.map(x=>({trips:x.railPassengerTrips,cars:x.carTrips,missed:x.capacityUnservedPeople})),
  days:c.demandDays,capital:r.costs.capexTotal,budget:budget(r)};
}
// Compare only passengers who can make the same trip under both timetables.
// A rider left behind must never register as a time saving. These cells are
// local to a run and do not travel back from the worker.
function trackRiders(store){
 return (id,reverse,start,end,carried,_new,path)=>{
  if(carried>0)store.set(JSON.stringify([id,reverse,start,end]),{carried,minutes:path.railMinutes});
 };
}
function matchedHours(before,after){
 let minutes=0;
 for(const [key,a]of before){
  const b=after.get(key);
  if(b)minutes+=Math.min(a.carried,b.carried)*(a.minutes-b.minutes);
 }
 return minutes/60;
}

export function comparePolicy(ref,row,config,o,{existingHours=0,annualFleet=0}={}){
 const days=config.demandDays;
 const fewerCars=ref.cars-row.cars,km=(ref.km-row.km)*days;
 const hours=(ref.minutes-row.minutes)*days/60;
 const driverCost=km*config.drivingCostPerKm;
 const lostRides=(row.unserved-ref.unserved)*days;
 const budgetChange=row.budget.net-ref.budget.net+annualFleet;
 const operations=row.budget.operating-ref.budget.operating;
 const collection=row.budget.admin-ref.budget.admin;
 const extra=row.budget.extra-ref.budget.extra;
 const departures=operations+collection-extra;
 const investment=extra+departures+annualFleet;
 // Signed, incremental spillover only. No inferred sales, fare revenue
 // or time value in this term. Lost journeys reverse the assumed effect.
 const business=(row.trips-ref.trips)*days*(o.businessValue??0);
 const items={business,driving:driverCost,time:hours*o.hourValue,riderTime:existingHours*o.hourValue,
  congestion:delayCost(km),crashes:safetyCost(km),noise:noiseCost(km),
  access:-lostRides*o.accessValue,collection,extra:-extra,departures:-departures,fleet:-annualFleet};
 const value=sum(Object.values(items));
 const factor=PV(config.discountRate,config.assetLifeYears);
 // Fares are transfers. Count only changes in real resources in social value.
 return {items,value,annualTravel:value+operations+annualFleet,hoursSaved:hours+existingHours,kmAvoided:km,lostRides,fewerCars,budgetChange,
  socialPerDollar:ratio(value,budgetChange),
  receiptsChange:row.budget.receipts-ref.budget.receipts,
  netPresentValue:value*factor,publicPV:-budgetChange*factor,
  netPerAddedRide:ratio(budgetChange,(row.trips-ref.trips)*days),
  socialReturn:ratio(value,investment),
  publicReturn:ratio(-budgetChange,investment)};
}
export function localPrice(example,plan,id,days,parking,group=1){
 if(!example)return null;
 const base=policyFor(plan,'holo');
 const quote=(journey,fare)=>commutePrice(journey[0]&&rideTaps(journey[0],450),journey[1]&&rideTaps(journey[1],1050),fare,id,days);
 const offered=quote(example.legs,plan),same=quote(example.legs,base),today=quote(example.current,base);
 const car=(example.carCost*2+parking)*days;
 return {offered,same,today,car,group,vsHolo:offered?(same.monthly-offered.monthly)*group:null,savings:offered?car-offered.monthly*group:null,roi:offered?ratio(car-offered.monthly*group,offered.monthly*group):null};
}
export function householdQuote(report,home,key=report.plan.policy){
 const example=report.examples.find(e=>String(e.id)===String(home.route));
 return localPrice(example,policyFor(report.plan,key),home.card,home.commutes,home.parking,home.people);
}
function examplesFor(r,reference){
 const pair=(market,result)=>[false,true].map(rev=>{
  if(!result)return null;
  const a=market.origin,b=market.destination;
  const trip=previewTransitJourney({result,origin:rev?b:a,destination:rev?a:b,hour:rev?17.5:7.5});
  return trip?.legs.map(l=>({mode:l.mode,lineId:l.lineId,km:l.km,offset:l.offset,
   label:result.lineResults.find(s=>s.id===l.lineId)?.name||l.lineId}))||null;
 });
 return r.markets.map(m=>({id:m.id,name:m.origin.name+' → '+m.destination.name,carCost:m.roadKm*r.config.drivingCostPerKm,
  legs:pair(m,r),current:pair(m,reference)}));
}
function congestionFor(roads,ref,dayType,scale){
 const mask=masksFor(roads.roads,ref.config.catchmentKm);
 // Same geometry and timetable for all policies. Reuse the corridor mask so
 // changes in fare response never add or remove a whole road corridor.
 const periods=[7.5,17].map(hour=>({hour,proximity:mask(ref,hour)}));
 return result=>periods.map(({hour,proximity})=>{
  const share=networkReductionAt(hour,result);
  const factors=proximity.map(weight=>1-share*weight);
  const {summary}=evaluateNetwork(roads,{hour,dayType,lanePlan:result.lanePlan,occupancy:result.config.carOccupancy,demand:100*scale,demandFactors:factors});
  return {hour,congested:summary.congestedKm,modeled:summary.modeledKm};
 });
}
export function fareStudy({plan={},draft={},growth={},roads=null,includeExamples=true}={}){
 const o=normalizeFare(plan);
 const selected={...growth,network:growth.network||'draft',year:growth.year||2025};
 const todayOnly=selected.network==='today';
 if(todayOnly)draft={busPlan:{scenario:'current'}};
 const {design,reference,demand,context}=setupGrowth(todayOnly?{...selected,network:'draft'}:selected,draft);
 if(todayOnly)demand.settings.network='today';
 const dayType=selected.network==='draft'?draft.busPlan?.dayType||'weekday':'weekday';
 const today=reference?simulateRailNetwork({...reference,farePlan:policyFor(o,'holo')}):null;
 const referenceRiders=new Map();
 const evaluate=policy=>simulateRailNetwork({...design,farePlan:policyFor(o,policy),
  onAllocation:policy==='holo'?trackRiders(referenceRiders):undefined});
 const base=evaluate('holo');
 const blocked=base.railService?.checks.filter(c=>c.status==='blocked').map(c=>c.message)||[];
 if(blocked.length||!base.valid||!base.lineResults.some(l=>l.enabled&&l.valid&&!l.serviceBlocked&&l.operations.passengerCapacityPerHour>0))
  throw new Error(blocked[0]||'Enable service on at least one valid line before testing fares.');
 if(!base.design.railPassengerTrips)throw new Error('No transit journeys could be served. Check coverage, demand and service times in Transit.');
 if(today)applyIncrementalCapital([{result:today},{result:base}],BUS_INTEGRATION_DATA);
 const ref=totals(base),current=today?totals(today):null;
 const congestion=roads?congestionFor(roads,base,dayType,demand.baseline?demand.amount/demand.baseline:1):null;
 const cases={};
 for(const key of Object.keys(POLICIES)){
  const r=key==='holo'?base:evaluate(key);
  if(key!=='holo')r.costs={...r.costs,capexTotal:base.costs.capexTotal,annualizedCapital:base.costs.annualizedCapital};
  const row=key==='holo'?ref:totals(r);
  if(congestion)row.road=congestion(r);
  cases[key]={...row,...comparePolicy(ref,row,base.config,o)};
 }
 // Sensitivity runs vary only the response coefficient. A zero response must
 // change the funding ledger without creating time or vehicle savings.
 const sensitivity=[...new Set([0,.1,.2,.4,o.response])].sort((a,b)=>a-b).map(response=>{
  let r=cases.free;
  if(response!==o.response){
   const test=totals(simulateRailNetwork({...design,farePlan:{...policyFor(o,'free'),response}}));
   r={...test,...comparePolicy(ref,test,base.config,o)};
  }
  return {response,trips:r.trips,fewerCars:r.fewerCars,peak:r.peak,value:r.value,missed:r.missed};
 });
 const service=cases.free.peak>1?serviceForFares({...design,farePlan:policyFor(o,'free')}):null;
 if(service?.changes.length){
  const updates=new Map(service.changes.map(l=>[l.id,l.after]));
  const adjusted=designWithFrequency(design,updates);
  // Incremental vehicles cost money even on existing routes whose original
  // fleets are sunk costs. Never re-charge the existing fleet or the track.
  const fleet=sum(service.changes.map(change=>{
   const line=base.lineResults.find(l=>l.id===change.id);
   return Math.max(0,change.vehicles)*line.config.trainCost;
  }))*(1+base.config.contingency);
  const annualFleet=fleet/PV(base.config.discountRate,base.config.assetLifeYears);
  service.fleet=fleet;service.annualFleet=annualFleet;
  for(const policy of ['holo','free']){
   const riders=new Map();
   const plan=policyFor(o,policy);
   // An entered service allowance covers the modeled departures first.
   // Carry any excess as other service expenses, once.
   if(policy==='free')plan.extra=Math.max(0,o.extra-Math.max(0,service.extraCost)/1e6);
   const r=simulateRailNetwork({...adjusted,farePlan:plan,onAllocation:trackRiders(riders)});
   r.costs={...r.costs,capexTotal:ref.capital+fleet,annualizedCapital:base.costs.annualizedCapital+annualFleet};
   const row=totals(r);
   if(congestion)row.road=congestion(r);
   const existingHours=matchedHours(referenceRiders,riders)*base.config.demandDays;
   service[policy]={...row,...comparePolicy(ref,row,base.config,o,{existingHours,annualFleet})};
  }
 }
 const examples=includeExamples?examplesFor(base,today):[];
 return {cases,current,examples,sensitivity,service,plan:o,dayType,context,amount:demand.amount,settings:demand.settings,operatingDays:base.config.operatingDays,
  days:base.config.demandDays,discount:base.config.discountRate,years:base.config.assetLifeYears,
  railLines:base.lineResults.filter(l=>l.mode==='rail'&&l.enabled).map(l=>[l.id,l.name])};
}
export function fareCsv(report,home=null){
 const {plan:o,cases,settings:s}=report;
 const records=[['Policy','Daily journeys','Existing rider trips','Trips from driving','Daily cars','Cars avoided vs HOLO','Trips denied for capacity','Peak %','Most crowded service','AM congested km','PM congested km','Receipts USD/year','Operations USD/year','Operating funding gap USD/year','Fare recovery %','Additional funding vs HOLO USD/year','Household car costs avoided USD/year','Driver time change USD/year','Congestion USD/year','External crashes USD/year','Noise USD/year','Access USD/year','Collection USD/year','Extra service USD/year','Net social USD/year','Social PV USD','Government PV USD','Existing rider trips unserved','Operating subsidy USD/year','Operating gap per journey USD','Social gain per extra public dollar','Fiscal change USD/year','Social return on additional service','Public return on additional service','Net business effect USD/year']];
 for(const [k,r]of Object.entries(cases)){
  const i=r.items;
  records.push([POLICIES[k],r.trips,r.existing,r.fromCars,r.cars,r.fewerCars,r.missed,100*r.peak,r.line,...(r.road?.map(p=>p.congested)??['','']),r.budget.receipts,r.budget.operating,r.budget.net,r.budget.recovery===null?'':100*r.budget.recovery,r.budgetChange,i.driving,i.time,i.congestion,i.crashes,i.noise,i.access,i.collection,i.extra,r.value,r.netPresentValue,r.publicPV,r.unserved,r.budget.subsidy,r.budget.perRide,r.socialPerDollar,-r.budgetChange,r.socialReturn,r.publicReturn,i.business]);
 }
 records.push([],['Network',report.context],['Sample',report.amount],['Days of demand',report.days],['Operating days',report.operatingDays],['Real discount',report.discount],['Years',report.years],['Comparison','Same routes and hours with HOLO'],['Network scenario',s.network],['Population',s.population],['Year',s.year],['Distribution',s.pattern],['Travel index',s.trips],['Peak reweighting %',s.peak]);
 for(const [k,v]of Object.entries(o))if(k!=='mix')records.push([k,v]);
 records.push([],['Rider group','Mix weight','Policy','Daily journeys','Existing riders','From driving','Annual receipts','Annual supplements']);
 for(const [k,r]of Object.entries(cases))for(const [id,g]of Object.entries(r.cohorts))records.push([id,o.mix[id],POLICIES[k],g.trips,g.existing,g.fromCars,g.fares*report.days,g.extras*report.days]);
 records.push([],['Free sensitivity','Journeys/day','Cars avoided/day','Peak %','Trips denied/day','Net social USD/year']);
 for(const x of report.sensitivity)records.push([x.response,x.trips,x.fewerCars,x.peak*100,x.missed,x.value]);
 if(home){
  const example=report.examples.find(e=>String(e.id)===String(home.route));
  records.push([],['Household',example?.name],['Rider card',home.card],['Travel days/month',home.commutes],['Travelers',home.people],['Parking USD/day',home.parking],
   ['Policy','Car USD/month','Fare before caps USD/month','Day cap saved USD/month','Month cap saved USD/month','Monthly cap reached on travel day','Supplements included USD/month','Fare USD/month','Savings vs HOLO USD/month','Savings vs driving USD/month','Return on fares','Transfers on first day per traveler']);
  for(const key of Object.keys(cases)){
   const h=householdQuote(report,home,key),p=h?.offered,n=home.people;
   records.push(!p?[POLICIES[key],h?.car,'No return pair']:[POLICIES[key],h.car,p.beforeCaps*n,p.daySavings*n,p.monthSavings*n,p.capDay,p.supplements*n,p.monthly*n,h.vsHolo,h.savings,h.roi,p.rows.filter(t=>t.transfer).length]);
  }
 }
 const t=report.service;
 if(t){
  records.push([],['Free frequency trial outside fixed timetable','Operating cost change USD/year','Peak %','Trips denied/day','Transit journeys/day'],['100% target',t.extraCost,t.after==null?'':100*t.after,t.denied,t.riders],['Service','Average minutes before','Minutes after','Additional fleet']);
  for(const l of t.changes)records.push([l.name,l.before,l.after,l.vehicles]);
  for(const w of t.warnings)records.push(['Constraint',w]);
  if(t.free){
   records.push([],['Service comparison vs original HOLO','Daily journeys','Daily cars','Daily missed journeys','Peak %','Receipts USD/year','Service cost incl. allowance USD/year','Additional fleet upfront USD','Additional fleet USD/year','Additional funding USD/year','Existing rider time USD/year','Net business effect USD/year','Net social USD/year','Government PV USD','Social PV USD']);
   for(const [label,x,changed]of [['HOLO',cases.holo,false],['Fare-free',cases.free,false],['HOLO + departures',t.holo,true],['Fare-free + departures',t.free,true]]){
    records.push([label,x.trips,x.cars,x.missed,100*x.peak,x.budget.receipts,x.budget.operating,changed?t.fleet:0,changed?t.annualFleet:0,x.budgetChange,x.items.riderTime,x.items.business,x.value,x.publicPV,x.netPresentValue]);
   }
   records.push(['Fare-free vs HOLO at increased frequency','Funding change USD/year','Net social change USD/year'],['Matched departures',t.free.budgetChange-t.holo.budgetChange,t.free.value-t.holo.value]);
  }
 }
 const cell=v=>Number.isFinite(v)?Number(v.toFixed(5)):'"'+String(v??'').replace(/^\s*[=+\-@]/,"'$&").replaceAll('"','""')+'"';
 return '\ufeff'+records.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
