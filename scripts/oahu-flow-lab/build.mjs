// Generate the small, offline case study from the same physical lines, OD demand,
// service windows and capacity assignment as the designer. Node 24, no packages.
// python3 scripts/oahu-flow-lab/sources.py ../atlas-review/return-sources --download
// node scripts/oahu-flow-lab/build.mjs ../atlas-review/return-sources
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {buildStudy,gains} from '../../public/projects/oahu-flow-lab/motion-model.js';
import {simulateRailNetwork,previewTransitJourney,accessTimes} from '../../public/projects/oahu-flow-lab/rail-network-model.js';
import {distanceKm,stationAccessAllowed} from '../../public/projects/oahu-flow-lab/rail-model.js';
import {applyIncrementalCapital} from '../../public/projects/oahu-flow-lab/bus-integration-model.js';
import {CASE_STUDY_BASELINE as baseline} from '../../public/projects/oahu-flow-lab/case-study-model.js';

const sum=(rows,fn=x=>x)=>rows.reduce((a,row,i)=>a+fn(row,i),0);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-4,`${a} vs ${b}`);
const src=JSON.parse(readFileSync(join(process.argv[2],'access.json')));
const places=Object.fromEntries(Object.entries(src).map(([k,rows])=>[k,rows.map(([lat,lon,n,retail])=>({lat,lon,n,retail}))]));
const study=buildStudy(),active=study.current.lines,proposal=study.coordinated.lines;
const sky=active.find(l=>l.id==='current-skyline');
const northBus=['northShoreExpress','koolauloaExpress'];
const ewa=['ewaHonoluluFerry','ewaFerryBus','honoluluFerryBus'];
const hickam=['iroquoisFerry','hickamRail'];
const select=(...ids)=>proposal.filter(l=>ids.includes(l.id));
const plus=(...ids)=>[...select(...ids),...active];
const scenarios={
  current:active,
  buses:[sky,...proposal.filter(l=>l.id.startsWith('current-bus-')||l.id.startsWith('connector-')||northBus.includes(l.id))],
  ewa:plus(...ewa), hickam:plus(...hickam),
  east:[...select('eastWest'),...active.filter(l=>l!==sky)],
  north:plus('northShore'), windward:plus('windward'),
  retained:study.retained.lines, full:proposal,
};
function simulate(lines,current=false,onAllocation){
  // Prepared service lines carry the train and platform constraints. Using the
  // original Skyline line on non-East–West builds keeps its existing capacity.
  const result=simulateRailNetwork({lines,config:{catchmentKm:study.plan.walkCatchmentKm},markets:study.markets,
    existingTransitShare:study.plan.existingTransitShare,accessMode:'walk',onAllocation,farePlan:{policy:'holo'},
    transferLinks:current?study.current.transferLinks:study.coordinated.transferLinks});
  assert.ok(result.lineResults.every(l=>l.valid&&l.enabled&&!l.serviceBlocked));
  return result;
}
const ids=Object.keys(scenarios);
const runs={};
for(const [key,lines] of Object.entries(scenarios)){
  const trips=new Map(), byLine=new Map(lines.map(l=>[l.id,l]));
  assert.equal(byLine.size,lines.length);
  const onAllocation=(id,rev,start,end,existing,switched,path,first)=>{
    const {accessMinutes,walkMinutes,transferBufferMinutes,waitMinutes,rideMinutes,boardingMinutes}=path.breakdown;
    const walk=accessMinutes+walkMinutes, outside=walk+waitMinutes+transferBufferMinutes;
    close(path.railMinutes,rideMinutes+boardingMinutes+outside);
    const k=id+Number(rev);
    if(!trips.has(k))trips.set(k,[]);
    trips.get(k).push({start,end,existing,switched,minutes:path.railMinutes,walk,outside,wait:waitMinutes,cut:Math.max(0,first-5)});
  };
  const result=simulate(lines,key==='current',onAllocation);
  const allocations=[...trips.values()].flat();
  close(sum(allocations,t=>t.existing),result.design.existingTransitPassengerTrips);
  close(sum(allocations,t=>t.switched),result.design.newTransitPassengerTrips);
  runs[key]={trips,result};
}
// Compare the three main corridors on identical bus networks. The 3 low bits
// select East–West, Haleʻiwa and Windward. Bit 3 selects the bus redesign.
// Keep these partial builds separate from the eight complete investments.
const railIds=['eastWest','northShore','windward'];
const existing={0:'current',1:'east',2:'north',4:'windward',8:'buses'};
const trials=Array.from({length:16},(_,mask)=>{
  if(existing[mask]) return runs[existing[mask]];
  // East–West serves Skyline's stations. Never run a duplicate Skyline.
  const included=railIds.filter((_,i)=>mask&(1<<i));
  const service=(mask&8?scenarios.buses:active).filter(l=>!(mask&1)||l.id!==sky.id);
  return {result:simulate([...select(...included),...service])};
});
applyIncrementalCapital([...new Set([...Object.values(runs),...trials])],study.data);
const base=runs.current.result;
// Project the map once and share segment geometry between all the trips.
function project({lat,lon}) {return [Math.round((lon+158.3)*947),Math.round((21.74-lat)*1018)]}
function simplify(pts){
  const chosen=[];
  for (const [x,y] of pts){
    const p=chosen.at(-1);
    if (!p||Math.hypot(p[0]-x,p[1]-y)>=1.4) chosen.push([x,y]);
  }
  if (chosen.at(-1)?.join()!==pts.at(-1)?.join()) chosen.push(pts.at(-1));
  return chosen;
}
const coast=JSON.parse(readFileSync(new URL('../../public/projects/oahu-flow-lab/data/geography.geojson',import.meta.url)));
const island=coast.features.flatMap(f=>f.geometry.coordinates.map(r=>simplify(r.map(([lon,lat])=>project({lat,lon})))));
const segments=[],byPath=new Map();
function trace(leg,line){
  const path=[...line.legPaths[leg.index]];
  if (leg.reverse) path.reverse();
  const points=simplify(path.map(project)),key=JSON.stringify(points);
  if(!byPath.has(key)){byPath.set(key,segments.length);segments.push({mode:line.mode,points});}
  return byPath.get(key);
}
const markets=base.markets.map(m=>({id:m.id,start:project(m.origin),end:project(m.destination),from:m.origin.name,to:m.destination.id==='downtown'?'Downtown Honolulu':m.destination.name,
  downtown:m.destination.id==='downtown',km:m.roadKm,drive:m.amDrive,returnDrive:m.pmDrive}));
const origins=base.markets.filter(m=>m.destination.id==='downtown');
const dest=[...new Map(base.markets.map(m=>[m.destination.id,m.destination])).values()];
const business=dest.filter(p=>!['hickam','makalapa'].includes(p.id));
const settings={demand:baseline.demandPersonTrips,days:baseline.demandDays,operations:baseline.operatingDays,perKm:baseline.drivingCostPerKm};
const limits=[30,45,60,75,90];
const results={};
const tally=(rows,mins,weights=x=>x.n)=>limits.map(t=>sum(rows,(row,i)=>mins[i]<=t?weights(row):0));
function access(result){
  // Include nearby destinations that people can simply walk to without boarding.
  const transit=[7.5,17.5,21.5].map(h=>accessTimes(result,h));
  const walk=(a,b)=>{const km=distanceKm(a,b);return km<=result.config.catchmentKm&&stationAccessAllowed(a,b)&&stationAccessAllowed(b,a)?km/result.config.walkSpeedKmh*60:Infinity};
  function journeys(anchor,points,inbound){
    const pm=[],late=[];
    for(const p of points){
      const [a,b]=inbound?[p,anchor]:[anchor,p],direct=walk(a,b);
      const out=transit[0](a,b);
      pm.push(Math.min(direct,Math.max(out,transit[1](b,a))));
      late.push(Math.min(direct,Math.max(out,transit[2](b,a))));
    }
    return [pm,late];
  }
  const access=origins.map(({origin})=>{
    const jobs=journeys(origin,places.work,false);
    const schools=journeys(origin,places.schools,false);
    const hospitals=journeys(origin,places.hospitals,false);
    return jobs.map((mins,i)=>({
      jobs:tally(places.work,mins),retail:tally(places.work,mins,x=>x.retail),
      schools:tally(places.schools,schools[i],()=>1),hospitals:tally(places.hospitals,hospitals[i],()=>1)
    }));
  });
  const workers=business.map(place=>journeys(place,places.home,true).map(mins=>tally(places.home,mins)));
  return {access,workers};
}
const names={
  eastWest:'East–West',northShore:'Haleʻiwa rail',windward:'Windward rail',hickamRail:'Hickam rail',
  iroquoisFerry:'Hickam ferry',ewaHonoluluFerry:'ʻEwa ferry',ewaFerryBus:'ʻEwa bus',honoluluFerryBus:'Honolulu bus',
  northShoreExpress:'North Shore express',koolauloaExpress:'Koʻolauloa express',
};
function preview(result,origin,destination,hour){
  const j=previewTransitJourney({result,origin,destination,hour,includeSegments:true});
  if(!j)return null;
  const line=id=>result.lineResults.find(l=>l.id===id);
  const first=line(j.lineIds[0]).config.headwayMinutes/2;
  return {rides:j.legs.map(({mode,lineId,offset,km})=>({mode,lineId,offset,km})),path:hour===7.5?j.segments.map(leg=>trace(leg,line(leg.lineId))):undefined,minutes:j.railMinutes,cut:Math.max(first-5,0),wait:j.breakdown.waitMinutes,walk:j.breakdown.walkMinutes+j.breakdown.accessMinutes,
    lines:j.lineIds.map(id=>names[id]??(line(id).mode==='bus'?'Bus ':'')+line(id).shortName).join(' → '),ferry:j.lineIds.some(id=>line(id).mode==='ferry')};
}
function usage(r,mode){return sum(r.lineResults.filter(l=>l.mode===mode),l=>l.operations.trainKmPerYear)}
const fields=['hours','walk','wait','cut','outside'];
function benefit(a,b) {
  const g=gains(a.result,b.result,'all',settings.days,settings.perKm);
  const totals=()=>({hours:0,walk:0,wait:0,cut:0,outside:0});
  const riders=totals(),drivers=totals();
  const accumulate=(t,v,n)=>{for(const k of fields)t[k]+=v[k==='hours'?'minutes':k]*n*settings.days/60};
  let matched=0,slower=0;
  for(const [i,m] of a.result.markets.entries()){
    const other=b.result.markets[i];assert.equal(m.id,other.id);
    let driverDelta=m.carPersonMinutes-other.carPersonMinutes;
    drivers.hours+=driverDelta*settings.days/60;
    for(const rev of [0,1]){
      const k=m.id+rev, before=a.trips.get(k)||[],after=b.trips.get(k)||[];
      for (const u of before){accumulate(drivers,u,u.switched);driverDelta+=u.switched*u.minutes}
      for (const v of after){accumulate(drivers,v,-v.switched);driverDelta-=v.switched*v.minutes}
      // Population overlap, never a claim to identify individual passengers.
      for(const u of before)for(const v of after){
        const overlap=Math.min(u.end,v.end)-Math.max(u.start,v.start);
        if(overlap<=0)continue;
        const n=overlap*Math.min(u.existing/(u.end-u.start),v.existing/(v.end-v.start));
        matched+=n;accumulate(riders,u,n);accumulate(riders,v,-n);
      }
    }
    if(driverDelta<-.01)slower++;
  }
  close(g.hours,drivers.hours);
  const current=a.result.design,next=b.result.design;
  const vkm=current.carVehicleKm-next.carVehicleKm;
  const reuse=b.result.lineResults.some(l=>l.id==='eastWest')&&!a.result.lineResults.some(l=>l.id==='eastWest')?reusable:0;
  return {drivers,riders,matched,slower,receipts:b.result.fares.annual-a.result.fares.annual,
    baseReceipts:a.result.fares.annual,designReceipts:b.result.fares.annual,
    baseOperating:a.result.costs.annualOperating,designOperating:b.result.costs.annualOperating,carTrips:g.vehicles,capital:g.investment,annual:g.operations,reuse,
    gained:next.existingTransitPassengerTrips-matched,lost:current.existingTransitPassengerTrips-matched,
    passengers:next.railPassengerTrips-current.railPassengerTrips,carKm:vkm*settings.days,
    busKm:usage(b.result,'bus')-usage(a.result,'bus'),railKm:usage(b.result,'rail')-usage(a.result,'rail'),ferryKm:usage(b.result,'ferry')-usage(a.result,'ferry')};
}
const ew=runs.full.result.lineResults.find(l=>l.id==='eastWest'),original=base.lineResults.find(l=>l.id===sky.id);
const ix=ew.stations.findIndex(s=>s.id===original.stations[0].id);
for(const [i,s] of original.stations.entries()){
  assert.equal(s.id,ew.stations[ix+i].id);
  if(i<original.legKm.length)close(original.legKm[i],ew.legKm[ix+i]);
}
const reusable=(sum(original.legKm)*ew.config.guidewayCostPerKm+original.stations.length*ew.config.stationCost)*(1+ew.config.contingency);
for(const key of ids){
  const run=runs[key],r=run.result;
  const am=accessTimes(r,7.5),pm=accessTimes(r,17.5);
  const trips=r.markets.map(({origin,destination})=>{
    const out=preview(r,origin,destination,7.5),back=preview(r,destination,origin,17.5);
    if(out)close(am(origin,destination),out.minutes);
    else assert.equal(am(origin,destination),Infinity);
    if(back)close(pm(destination,origin),back.minutes);
    return [out,back];
  });
  const impact=benefit(runs.current,run);
  const {access:reach,workers}=access(r);
  assert.ok(workers[0][0][2]>0&&reach[1][0].jobs[2]>0);
  results[key]={trips,reach,workers,impact};
  console.log(key,Math.round(impact.carTrips),Math.round(impact.capital/1e6),Math.round(impact.annual/1e6),Math.round(impact.drivers.hours),Math.round(impact.riders.hours),Math.round(impact.passengers),reach[1][0].jobs[2],workers[0][0][2]);
}
const all=results.full.impact;
close(all.capital,baseline.incrementalCapital);close(all.annual,baseline.incrementalAnnualOperating);
close(all.drivers.hours,baseline.annualDriverHoursSaved);close(all.riders.hours,536605.78214);
close(all.carKm*settings.perKm,baseline.annualVariableDrivingSavings);
const data={island,segments,settings,limits,markets,employers:business.map(p=>p.name),results,connectorChange:benefit(runs.retained,runs.full)};
const target=new URL('../../public/projects/oahu-flow-lab/data/case-comparison.js',import.meta.url);
const payload=JSON.stringify(data,(k,v)=>typeof v==='number'?Number(v.toFixed(6)):v);
writeFileSync(target,'// Generated by scripts/oahu-flow-lab/build.mjs. Aggregates only.\nexport default '+payload+';\n');

const geometry=[...railIds,sky.id].map(id=>{
  const line=(id===sky.id?base:runs.full.result).lineResults.find(l=>l.id===id);
  return {id,stops:line.stations.map(project),points:simplify(line.legPaths.flat().map(project))};
});
const combinations=trials.map(({result:r},mask)=>{
  const g=gains(base,r,'all',settings.days,settings.perKm);
  const linked=sum(r.markets,m=>sum(m.paths,p=>
    new Set(p.lineIds.filter(id=>railIds.includes(id))).size>1?p.railPassengerTrips:0));
  const mililani=base.markets.find(m=>m.id==='mililani-downtown');
  const journey=previewTransitJourney({result:r,origin:mililani.origin,destination:mililani.destination,hour:7.5});
  const row={cars:g.vehicles,capital:g.investment,annual:g.operations,linked,minutes:journey?.railMinutes??null};
  if(existing[mask]){
    const reference=results[existing[mask]].impact;
    close(row.cars,reference.carTrips);
    close(row.capital,reference.capital);
    close(row.annual,reference.annual);
  }
  console.log('rail',mask,...Object.values(row).map(v=>Math.round(v)));
  return row;
});
const railTarget=new URL('case-lines.js',target);
writeFileSync(railTarget,'// Generated by scripts/oahu-flow-lab/build.mjs. See railIds for bit order.\nexport default '+JSON.stringify({geometry,combinations},(k,v)=>typeof v==='number'?Number(v.toFixed(6)):v)+';\n');
