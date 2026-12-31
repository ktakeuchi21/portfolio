// node --test scripts/oahu-flow-lab/growth.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {AREAS,OPTIONS,POPULATION,normalizeGrowth,demandFor,setupGrowth,runGrowth,testService,scaleCheck} from '../../public/projects/oahu-flow-lab/growth-model.js';
import {simulateRailNetwork} from '../../public/projects/oahu-flow-lab/rail-network-model.js';
import {PROPOSED_NETWORK} from '../../public/projects/oahu-flow-lab/rail-network.js';
const sum=a=>a.reduce((x,y)=>x+y,0);
const near=(x,y,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol,`${x} differs from ${y}`);
const initial=setupGrowth({year:2025});
const markets=initial.demand.markets;

test('2025 keeps the original sample, assigns every origin once and conserves existing riders',()=>{
 assert.equal(markets.length,54);
 for(const market of markets)assert.equal(AREAS.filter(a=>a.origins.includes(market.origin.id)).length,1);
 for(const g of initial.demand.groups)near(g.future,g.base);
 assert.equal(initial.demand.amount,60000);
 assert.equal(initial.design.existingTransitShare,.2);
 assert.equal(initial.design.markets,initial.reference.markets);
 assert.equal(initial.design.hourlyProfile,initial.reference.hourlyProfile);
 assert.equal(initial.design.config.demandTrips,initial.reference.config.demandTrips);
});
test('regional weights, stronger ʻEwa growth and uniform growth redistribute the same total',()=>{
 for(const [y,total] of Object.entries({2025:60000,2030:62725,2040:64003,2050:64333})){
  for(const pattern of ['uniform','regional','west']){
   const d=demandFor({year:+y,pattern},markets);
   assert.equal(d.amount,total);near(sum(d.groups.map(a=>a.future)),total);
   near(sum(d.groups.map(a=>a.base)),60000);
   if(pattern==='uniform')for(const g of d.groups)near(g.future/total,g.base/60000);
  }
 }
 const ewa=pattern=>demandFor({pattern},markets).groups[0].future;
 assert.ok(ewa('west')>ewa('regional')&&ewa('regional')>ewa('uniform'));
 const test=demandFor({population:988703,pattern:'uniform'},markets);
 assert.equal(test.amount,60000);
});
test('peak weighting conserves one day, trips per person change the total, and oversized samples fail visibly',()=>{
 const ref=demandFor({},markets),peak=demandFor({peak:35},markets);
 near(sum(peak.profile),1);
 assert.equal(peak.amount,ref.amount);assert.ok(peak.peakShare>ref.peakShare);
 assert.equal(demandFor({peak:35,trips:120},markets).amount,77200);
 assert.deepEqual(normalizeGrowth({year:1990,trips:NaN,pattern:'bad',network:'n/a'}),OPTIONS);
 assert.throws(()=>demandFor({population:1500000},markets,500000),/500,000/);
 assert.throws(()=>demandFor({},[{weight:1,origin:{id:'unknown'}}]),/Missing planning area/);
});
test('original, revised and two phases reproduce the reviewed 2025 routes without mutating physical inputs',()=>{
 const before=JSON.stringify(PROPOSED_NETWORK);
 for(const [network,avoided] of Object.entries({original:8108.65,balanced:7681.31,phased:6513.11,inland:6067.05})){
  const {model,current,impact}=runGrowth({year:2025,network},{},false);
  assert.equal(model.valid,true);near(current.cars-model.cars,avoided,.03);
  for(const l of model.lines)assert.ok(!impact.remove.includes(l.id));
  assert.equal(model.lines.some(l=>l.id==='ewaHonoluluFerry'),network!=='inland');
  assert.equal(impact.critical===0,['phased','inland'].includes(network));
 }
 assert.equal(before,JSON.stringify(PROPOSED_NETWORK));
});
test('hourly, directional and partial service intervals agree with the highest requested load',()=>{
 const {model:m,amount}=runGrowth();
 near(sum(m.byHour.map(h=>h.demand)),amount);
 near(sum(m.byHour.map(h=>h.car)),m.cars);
 near(sum(m.byHour.map(h=>h.riders)),m.riders);
 near(sum(m.groups.map(g=>g.car)),m.cars);
 near(sum(m.groups.map(g=>g.transit)),m.riders);
 near(m.riders-m.switches+m.unservedExisting,.2*amount);
 near(m.cars*m.carOccupancy+m.switches,.8*amount);
 assert.equal(m.lines[0].id,'current-bus-E');
 assert.ok(m.lines[0].end-m.lines[0].start<1);
 for(const l of m.lines){
  near(l.ratio,Math.max(...l.hours));
  near(l.ratio,l.demand/l.capacity);
  assert.ok(l.carried<=l.capacity+1e-6);
  if(l.start!==null)near(l.ratio,l.sections[l.index][Math.floor(l.start)]);
 }
 assert.equal(m.denied,0);assert.ok(m.unservedExisting>4000);
});
test('a malformed optional profile preserves normal demand. A single busy hour still conserves trips',()=>{
 const base=simulateRailNetwork(initial.design);
 for(const hourlyProfile of [Array(24).fill(0),Array(23).fill(1),Array(24).fill(NaN)]){
  const r=simulateRailNetwork({...initial.design,hourlyProfile});
  near(r.design.carTrips,base.design.carTrips);
 }
 const hourlyProfile=Array(24).fill(0);hourlyProfile[7]=100;
 let busiest=0;
 const single=simulateRailNetwork({...initial.design,hourlyProfile,onSegmentLoad:p=>{
  busiest=Math.max(busiest,p.potentialUtilization);
  assert.ok(p.start>=7&&p.end<=8&&p.end>p.start);
  near(p.potentialUtilization,p.potential/p.capacity);
  assert.ok(p.carried<=p.capacity+1e-6);
 }});
 assert.ok(busiest>1);near(single.hourly[7].demandPeople,60000);
 assert.ok(single.design.capacityUnservedPeople>0);
});
test('draft honors service case, handles no buses, and rejects unworkable platforms or disabled service',()=>{
 const opts={network:'draft'};
 const same=runGrowth(opts,{busPlan:{scenario:'current',dayType:'sunday'}},false);
 near(same.current.cars,same.model.cars);
 assert.match(same.context,/sunday/);assert.equal(same.impact,null);
 const direct=runGrowth(opts,{busStudyEnabled:false,lines:[],config:{carOccupancy:2}},false);
 near(direct.current.cars,direct.amount/2);assert.equal(direct.model.valid,false);
 const blocked=runGrowth(opts,{railServicePlan:{trainCars:6}},false);
 assert.equal(blocked.model.valid,false);
 assert.ok(blocked.model.blocked.length);
 assert.equal(testService(blocked).trial,null);
});
test('manual changes adjust schedule-based routes and respect minimum headways without editing the baseline',()=>{
 const base=runGrowth({trips:120,peak:35},{},false);
 assert.ok(base.model.worst>1&&base.model.denied>0);
 const manual=testService(base,{}, {'current-bus-E':9,'current-bus-42':19,'connector-401':15});
 assert.equal(manual.changes.length,3);
 assert.ok(manual.trial.worst<=.85);
 assert.equal(manual.trial.denied,0);
 assert.equal(base.model.lines[0].headway,41.188);
 const low=testService(base,{}, {'current-bus-E':1});
 assert.equal(low.changes[0].after,3);
});
test('rechecking a smaller phase picks up crowding on the Koʻolauloa bus and preserves rail checks',()=>{
 const base=runGrowth({network:'phased'},{},false);
 assert.equal(base.model.lines[0].id,'koolauloaExpress');
 const fix=testService(base);
 assert.ok(fix.trial.valid&&fix.trial.worst<=.85&&fix.trial.denied<base.model.denied);
 assert.equal(fix.trial.fleet.bus-base.model.fleet.bus,8);
 assert.equal(fix.trial.fleet.rail,base.model.fleet.rail);
});
test('one constant plan survives six independent runs and matches independent manual changes',()=>{
 const result=scaleCheck();
 assert.equal(result.rows.length,6);
 assert.equal(result.sensitivity.length,3);
 assert.ok(result.sensitivity.every(r=>r.after>result.target/100&&r.after<1&&r.afterDenied===0));
 near(Math.max(...result.sensitivity.map(r=>r.after)),.9956851,.00001);
 assert.equal(result.achieved,true);
 assert.equal(sum(result.lines.map(l=>l.added)),27);
 assert.ok(result.op>14e6&&result.op<15e6);
 const manual=Object.fromEntries(result.lines.map(l=>[l.id,l.after]));
 for(const r of result.rows){
  const example=runGrowth(r.options,{},false);
  const check=testService(example,{},manual);
  near(check.trial.worst,r.after);
  near(check.trial.cost-example.model.cost,result.op);
  assert.ok(r.after<=result.target/100&&r.afterDenied<=r.denied);
  near(check.trial.unservedExisting,r.afterUnserved);
 }
 assert.equal(result.rows.at(-1).options.population,POPULATION[2050]);
});

test('expanded service handles compounded stress while measuring remaining access gaps',()=>{
 const expanded=scaleCheck({}, {},true);
 assert.equal(expanded.rows.length,9);
 assert.equal(expanded.sensitivity.length,0);
 assert.ok(expanded.rows.every(r=>r.after<=.85 && r.afterDenied===0));
 assert.ok(expanded.rows.some(r=>r.options.population===1200000&&r.afterUnserved>0));
 assert.ok(expanded.rows.some(r=>r.options.pattern==='uniform'&&r.options.peak===35));
 const ordinary=expanded.rows.find(r=>r.name==='2050');
 near(sum(expanded.access.map(a=>a.demand)),ordinary.trips*.2);
 near(sum(expanded.access.map(a=>a.after)),ordinary.afterUnserved);
 near(sum(expanded.access.map(a=>a.before)),ordinary.unserved);
 assert.equal(expanded.access[0].name,'Kapolei');
 assert.ok(expanded.access.some(a=>a.change>0)&&expanded.access.some(a=>a.change<0));
 assert.equal(sum(expanded.lines.map(l=>l.added)),39);
 assert.ok(expanded.op>21e6&&expanded.op<22e6);
});
