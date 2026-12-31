import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fareLedger,commutePrice,normalizeFare,createFareModel,policyFor,BASE_FARE,RIDERS} from '../../public/projects/oahu-flow-lab/fare-policy.js';
import {fareStudy,budget,localPrice,fareCsv,householdQuote,comparePolicy} from '../../public/projects/oahu-flow-lab/fare-study.js';
import {createRoadModel} from '../../public/projects/oahu-flow-lab/island-model.js';
import {buildStudy} from '../../public/projects/oahu-flow-lab/motion-model.js';
import {laneReturns} from '../../public/projects/oahu-flow-lab/lane-panel.js';
import {data,estimate,household} from '../../public/projects/oahu-flow-lab/case-impact.js';

const close=(a,b,t=1e-5)=>assert.ok(Math.abs(a-b)<t,`${a} differs from ${b}`);
const tap=(minute,mode='bus',km=5,lineId='eastWest')=>({minute,mode,km,lineId});
const out=[tap(420),tap(465,'rail')],back=[tap(990,'rail'),tap(1060)];
test('HOLO anchors transfers to the first tap, including bus to train, with a partial last fare at the daily cap',()=>{
 const a=fareLedger([tap(420),tap(539,'rail'),tap(540),tap(655),tap(660,'rail'),tap(860)]);
 assert.deepEqual(a.taps.map(t=>t.paid),[3,0,3,0,1.5,0]);
 assert.equal(a.transfers,2);
 assert.equal(a.windows,4);
 assert.equal(a.total,7.5);
 assert.equal(fareLedger(out,{policy:'holo',transfer:0,dayCap:1}).total,3);
 assert.equal(fareLedger(out,{policy:'custom',transfer:0}).total,6);
 assert.equal(fareLedger(out,{policy:'custom',transfer:46}).total,3);
 assert.equal(fareLedger(out,{policy:'custom',transfer:45}).total,6);
});
test('service day turns over at 3am and does not clear a monthly balance',()=>{
 const days=Array.from({length:16},(_,i)=>[tap(i*1440+420),tap(i*1440+990)]).flat().map(t=>({...t,month:6}));
 assert.equal(fareLedger(days).total,90);
 assert.equal(fareLedger([...days,{...tap(31*1440+420),month:7}]).total,93);
 const late=fareLedger([tap(420),tap(990),tap(1200),tap(1619),tap(1620)],{policy:'custom',transfer:0});
 assert.deepEqual(late.taps.map(t=>t.paid),[3,3,1.5,0,3]);
});
test('20 round trips use the correct rider card and cap, including transfers',()=>{
 const expected={adult:90,youth:45,senior:20,reduced:20,low:20,student:0,visitor:90,nonresident:50};
 for(const k of Object.keys(RIDERS)){
  const q=commutePrice(out,back,{},k);
  assert.equal(q.monthly,expected[k]);
  assert.equal(commutePrice(out,back,{policy:'custom'},k).monthly,q.monthly);
  assert.equal(commutePrice(out,back,{policy:'free'},k).monthly,0);
 }
 assert.equal(commutePrice(out,back,{}).saved,30);
 assert.equal(commutePrice(out,back,{},'adult',2).monthly,12);
 assert.equal(commutePrice(out,null,{}),null);
 assert.equal(commutePrice(out,back,{policy:'resident'},'adult').monthly,45);
 assert.equal(commutePrice(out,back,{policy:'resident'},'visitor').monthly,135);
 assert.equal(commutePrice(out,back,{policy:'custom',monthCap:0}).monthly,0);
});
test('distance fare accumulates across modes, rounds once, bands reset only on a new window',()=>{
 const taps=[tap(450,'bus',4),tap(480,'rail',6),tap(500,'bus',.1),tap(590,'rail',10)];
 assert.deepEqual(fareLedger(taps,{policy:'zones'}).taps.map(t=>t.paid),[1.5,0,1.5,1.5]);
 assert.deepEqual(fareLedger(taps,{policy:'distance'}).taps.map(t=>t.paid),[1.9,.6,.01,2.5]);
 assert.equal(fareLedger([tap(450,'rail',330)],{policy:'distance'}).total,7.5);
});
test('premium rail charges once per window on the designated line, ferry ticket cannot extend the bus pass',()=>{
 const a=[tap(450),tap(465,'rail',3,'other'),tap(485,'rail'),tap(506,'rail'),tap(525,'ferry'),tap(570)];
 const p={policy:'premium'};
 assert.deepEqual(fareLedger(a,p).taps.map(t=>t.paid),[3,0,2,0,4,3]);
 assert.equal(fareLedger(a,p,'student').total,6);
 assert.equal(fareLedger(a,{...p,policy:'free',ferryRule:'separate'}).total,0);
 const ferry=[tap(450),tap(520,'ferry'),tap(570,'rail')];
 const ticket={policy:'custom',ferry:6,ferryRule:'separate'};
 assert.equal(fareLedger(ferry,ticket).total,12);
 assert.equal(fareLedger([tap(450,'ferry'),tap(470)],ticket).total,9);
 assert.equal(commutePrice([tap(450),tap(480,'ferry')],[tap(990,'ferry'),tap(1010)],ticket).monthly,330);
 assert.equal(fareLedger(ferry,policyFor(ticket,'holo')).total,6);
});
test('cohort weights normalize and denied boardings produce no receipts',()=>{
 const o=normalizeFare({policy:'unsupported',response:-1,transfer:1e7,days:NaN,mix:Object.fromEntries(Object.keys(RIDERS).map(k=>[k,0]))});
 assert.equal(o.policy,'holo');assert.equal(o.mix.adult,100);assert.equal(o.transfer,240);assert.equal(o.response,0);
 const market={legs:[{mode:'bus',offset:0,km:5}],potentialShare:.3,ceiling:.5,coverage:.9};
 const model=createFareModel({...o,occasional:0});
 model.record(market,100,100,.5);
 const r=model.finish(250);
 close(r.cohorts.adult.trips,60);close(r.daily,60*2.25);close(r.annual,60*2.25*250);
 assert.equal(createFareModel({policy:'free',response:0}).quote(market).driver,.3);
 assert.ok(createFareModel({policy:'free'}).quote(market).driver>.3);
 assert.ok(createFareModel({policy:'free',response:1}).quote(market).driver<=.5);
 assert.ok(createFareModel({policy:'premium'}).quote({...market,legs:[{mode:'rail',lineId:'eastWest'}]}).retained<.9);
});
const roads=createRoadModel(JSON.parse(readFileSync(new URL('../../public/projects/oahu-flow-lab/data/roads.geojson',import.meta.url))));
const report=fareStudy({roads});
test('policy comparison reconciles day, hour, rider group, capacity and fiscal ledgers',()=>{
 const {holo,free,premium,custom}=report.cases;
 assert.equal(report.amount,60000);
 assert.equal(Object.keys(report.cases).length,7);
 for(const r of Object.values(report.cases)){
  const sum=(xs,k)=>xs.reduce((a,x)=>a+x[k],0);
  close(r.trips,r.fromCars+r.existing);
  close(sum(r.hours,'trips'),r.trips);
  close(sum(r.hours,'missed'),r.missed);
  close(sum(r.hours,'cars'),r.cars);
  close(sum(Object.values(r.cohorts),'trips'),r.trips);
  close(sum(Object.values(r.cohorts),'fares')*r.days,r.budget.receipts);
  close(r.value,Object.values(r.items).reduce((a,b)=>a+b,0));
  close(r.budgetChange,r.budget.operating-holo.budget.operating-r.receiptsChange);
  close(r.capital,holo.capital);
  close(r.budget.operating,holo.budget.operating);
  close(r.fewerCars,(r.fromCars-holo.fromCars)/1.25);
 }
 close(holo.value,0);close(custom.trips,holo.trips);close(custom.budget.receipts,holo.budget.receipts);
 assert.ok(free.trips>holo.trips&&free.cars<holo.cars&&free.peak>1&&free.missed>0);
 assert.ok(free.road[0].congested<holo.road[0].congested);
 assert.equal(free.budget.receipts,0);
 assert.ok(free.value>0&&free.budgetChange>0&&free.socialReturn===null);
 assert.ok(premium.fareLoss>0&&premium.trips<holo.trips);
 const csv=fareCsv(report);assert.ok(csv.includes('Government PV USD'));assert.ok(csv.includes('Current HOLO'));assert.doesNotMatch(csv,/Infinity|undefined|NaN/);
});
test('free fares with fixed demand are a fiscal transfer, collection and extra service are real costs',()=>{
 const r=fareStudy({plan:{response:0,collection:1,extra:4},includeExamples:false});
 const {holo,free,premium}=r.cases;
 close(free.trips,holo.trips);close(free.annualTravel,0);
 close(free.value,-3e6);close(free.budgetChange,3e6+holo.budget.receipts);
 close(free.socialReturn,-.75);close(premium.value,0);
 assert.ok(premium.budgetChange<0);
 assert.equal(budget({costs:{annualOperating:500,annualizedCapital:0},design:{railPassengerTrips:0},config:{demandDays:1},fares:{annual:0,plan:{...BASE_FARE,policy:'free',collection:1}}}).perRide,null);
});
test('household quote compares distinct round trips and shares car expenses across the party',()=>{
 const e=report.examples.find(x=>x.name==='Kapolei → Downtown');
 const h=localPrice(e,{policy:'free'},'adult',20,5,2);
 assert.equal(h.same.monthly,90);assert.equal(h.offered.monthly,0);assert.equal(h.savings,h.car);assert.equal(h.roi,null);
 assert.equal(localPrice(e,{},'youth',20,5,2).savings,h.car-90);
 assert.equal(localPrice({...e,legs:[null,null]},BASE_FARE,'adult',20,0).savings,null);
});
test('a draft using current infrastructure can change prices without changing the HOLO comparison',()=>{
 const draft={busPlan:{scenario:'current'},farePlan:{policy:'free'}};
 const s=buildStudy(draft);
 assert.equal(s.selected.result.fares.policy,'free');assert.equal(s.current.result.fares.policy,'holo');
 assert.ok(s.selected.result.design.carTrips<s.current.result.design.carTrips);
 const f=fareStudy({draft,includeExamples:false});
 close(f.cases.holo.trips,s.current.result.design.railPassengerTrips);
 close(f.cases.free.trips,s.selected.result.design.railPassengerTrips);
 close(f.cases.free.capital,0);
});
test('case study uses fare changes for funding only and caps household travel',()=>{
 const a=data.results.full.impact;
 close(a.receipts,a.designReceipts-a.baseReceipts);
 const h=estimate(a,{useLedger:true}),m=estimate(a,{useLedger:false,revenue:0});
 close(h.npv,m.npv);close(h.fares,a.receipts);
 close(h.publicPV-m.publicPV,h.receiptsShare*h.pvCosts);
 close(m.publicPV,-m.pvCosts);close(m.funding-h.funding,a.receipts);
 const idx=data.results.full.trips.findIndex(t=>t.every(Boolean));
 assert.ok(household('full',idx,{rider:'adult'}).fare<=90);
 assert.ok(household('full',idx,{rider:'senior'}).fare<=20);
 assert.equal(household('full',idx,{policy:'free'}).fare,0);
});

test('fare-free service test meets the capacity goal without silently changing the policy table',()=>{
 const t=report.service;
 assert.ok(t.originalPeak>1&&t.after<1&&t.denied===0);
 close(t.originalPeak,report.cases.free.peak);
 close(t.originalCost,report.cases.holo.budget.operating);
 assert.ok(t.extraCost>0&&t.changes[0].id==='current-bus-E');
 close(report.sensitivity[0].value,0);
 close(report.sensitivity.find(x=>x.response===.2).value,report.cases.free.value);
 assert.ok(report.sensitivity.at(-1).fewerCars>report.cases.free.fewerCars);
});
test('alternative demand years and networks keep a matched fare benchmark',()=>{
 const r=fareStudy({growth:{network:'balanced',year:2050},includeExamples:false});
 assert.equal(r.amount,64333);assert.equal(r.settings.year,2050);
 assert.equal(r.settings.network,'balanced');
 assert.ok(r.cases.free.trips>r.cases.holo.trips);
 close(r.cases.free.budgetChange,r.cases.holo.budget.receipts);
 close(r.cases.custom.value,0);
 const now=fareStudy({growth:{network:'today'},includeExamples:false});
 close(now.cases.holo.trips,now.current.trips);
 close(now.cases.holo.capital,0);
 assert.equal(now.settings.network,'today');
 // The existing fleet is already purchased. Only vehicles added by this
 // frequency test are charged, even though the lines exist today.
 const trial=now.service;
 assert.ok(trial.vehicleChange>0&&trial.fleet>0&&trial.annualFleet>0);
 close(trial.free.capital,trial.fleet);
 close(trial.free.budgetChange,trial.extraCost+trial.annualFleet+now.cases.holo.budget.receipts);
 close(trial.free.items.fleet,-trial.annualFleet);
 close(trial.annualFleet*(1-(1+now.discount)**-now.years)/now.discount,trial.fleet);
});
test('fastest example itineraries preserve real boarding offsets, prices and distance through a ferry transfer',()=>{
 const a=report.examples.find(x=>x.name==='Iroquois Point → Downtown');
 assert.ok(a.legs[0].some(x=>x.mode==='ferry'));
 assert.ok(a.legs[0].every((l,i,legs)=>l.km>0&&l.offset>(legs[i-1]?.offset??0)));
 const p=localPrice(a,{policy:'premium',railLine:'all'},'adult',20,0);
 assert.ok(p.offered.monthly>p.same.monthly);
 assert.ok(p.offered.rows.some(t=>t.mode==='ferry'&&t.extra===4));
 assert.equal(p.offered.rows.filter(t=>t.mode==='rail'&&t.extra>0).length,2);
 close(p.offered.monthly,330);
});

test('monthly breakdown reconciles both caps, transfer windows and uncapped supplements in cents',()=>{
 const capped=commutePrice(out,back,{},'adult',20);
 assert.deepEqual([capped.beforeCaps,capped.daySavings,capped.monthSavings,capped.capDay,capped.monthly],[120,0,30,15,90]);
 assert.equal(commutePrice(out,back,{},'adult',14).capDay,null);
 const p=commutePrice([...out,tap(690,'ferry')],back,{policy:'premium'},'adult',20);
 assert.ok(p.daySavings>0&&p.monthSavings>0);
 assert.equal(p.capDay,12);
 assert.equal(p.supplements,160);
 assert.equal(p.monthly,90+p.supplements);
 close(p.beforeCaps-p.daySavings-p.monthSavings,p.monthly);
 assert.equal(commutePrice(out,back,{policy:'free'}).capDay,null);
 assert.equal(commutePrice(out,back,{},'nonresident',31).capDay,null);
 assert.equal(commutePrice(out,back,{},'student',31).capDay,null);
});

test('household comparison exports the selected rider, party, parking and the same three returns',()=>{
 const home={route:'kapolei-downtown',commutes:20,people:2,card:'youth',parking:7};
 const h=householdQuote(report,home,'free');
 const flat=householdQuote(report,home,'holo');
 close(h.vsHolo,90);close(flat.savings+90,h.savings);
 close(flat.roi,flat.savings/90);
 const csv=fareCsv(report,home);
 assert.match(csv,/"Household","Kapolei → Downtown"/);
 assert.match(csv,/"Rider card","youth"/);
 assert.match(csv,/"Current HOLO",[\d.]+,120,0,30,15,0,90,0,/);
 assert.match(csv,/Operating subsidy USD\/year/);
 assert.match(csv,/Social gain per extra public dollar/);
 assert.match(csv,/"Matched departures"/);
 assert.doesNotMatch(csv,/undefined|Infinity|NaN/);
 assert.equal(householdQuote(report,{...home,route:'missing'},'holo'),null);
});

test('matched paid and free timetables include actual service costs and time for returning riders',()=>{
 const {service:t,cases:{holo:b,free:f}}=report;
 assert.equal(Object.keys(report.cases).length,7);
 close(t.free.trips,t.riders);close(t.free.missed,t.denied);close(t.free.peak,t.after);
 assert.ok(t.free.trips>f.trips&&t.holo.trips>b.trips);
 for(const row of [t.free,t.holo]){
  close(row.budget.operating,b.budget.operating+t.extraCost);
  close(row.items.departures,-t.extraCost);
  close(row.value,row.annualTravel-t.extraCost-t.annualFleet);
  close(row.budgetChange,t.extraCost+t.annualFleet-row.receiptsChange);
  close(row.socialPerDollar,row.value/row.budgetChange);
  assert.ok(row.items.riderTime>0);
 }
 close(t.free.budgetChange-t.holo.budgetChange,t.holo.budget.receipts);
 close(t.free.value-t.holo.value,t.free.annualTravel-t.holo.annualTravel);
 assert.equal(b.socialPerDollar,null);
});

test('business effects default to zero and apply only to net added journeys, without changing public receipts',()=>{
 const b=report.cases.holo;
 const config={demandDays:report.days,assetLifeYears:report.years,discountRate:report.discount,drivingCostPerKm:.24};
 for(const r of [b,report.cases.free,report.cases.premium]){
  close(r.items.business,0);
  const x=comparePolicy(b,r,config,{...report.plan,businessValue:1.25});
  close(x.items.business,(r.trips-b.trips)*report.days*1.25);
  close(x.value-r.value,x.items.business);
  close(x.budgetChange,r.budgetChange);close(x.publicPV,r.publicPV);
 }
});

test('service allowance covers extra departures once and applied cost reaches the project return',()=>{
 const plan={policy:'free',extra:2,collection:1,hourValue:12.5};
 const r=fareStudy({plan,includeExamples:false});
 const t=r.service;
 assert.ok(t.extraCost>0&&t.extraCost<2e6);
 close(t.free.budget.operating,r.cases.holo.budget.operating+1e6);
 close(t.free.budget.extra,2e6-t.extraCost);
 close(t.free.value,t.free.annualTravel-1e6-t.annualFleet);
 close(t.free.budgetChange,r.cases.holo.budget.receipts+1e6+t.annualFleet);
 const study=buildStudy({farePlan:plan});
 const selected=study.selected.result,today=study.current.result;
 close(selected.costs.annualOperating,selected.costs.annualScheduled+1e6);
 close(budget(selected).operating,selected.costs.annualOperating);
 close(study.selected.deltaVsCurrent.annualOperating,selected.costs.annualOperating-today.costs.annualOperating);
 const roi=laneReturns(today,selected,selected).next;
 close(roi.options.valueOfTime,12.5);
 close(roi.annualOperatingCost,selected.costs.annualOperating-today.costs.annualOperating);
 const current=buildStudy({busPlan:{scenario:'current'},farePlan:plan});
 close(current.selected.deltaVsCurrent.annualOperating,1e6);
 close(current.current.result.costs.annualOperating,current.current.result.costs.annualScheduled);
});
