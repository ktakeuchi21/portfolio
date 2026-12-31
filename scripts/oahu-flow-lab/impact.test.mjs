import test from 'node:test';
import assert from 'node:assert/strict';
import {data, options, origins, estimate, household, reach, miles} from '../../public/projects/oahu-flow-lab/case-impact.js';
import {CASE_STUDY_BASELINE as base, evaluateCaseStudyROI} from '../../public/projects/oahu-flow-lab/case-study-model.js';

const {full, retained, buses}=data.results;
const impact=full.impact;
const close=(a,b,tolerance=.0001)=>assert.ok(Math.abs(a-b)<tolerance,`${a} differs from ${b}`);
const trip=id=>data.markets.findIndex(m=>m.id===id);

test('original calculation reproduces the saved comparison under changed costs and discounting',()=>{
  for(const [rate,cost,hour,realization] of [[.07,1,20.1,1],[.05,1.5,28,.5],[.03,.8,0,1.5]]){
    const original=evaluateCaseStudyROI({discountRate:rate,costMultiplier:cost,valueOfTime:hour,benefitRealization:realization});
    const q=estimate(impact,{rate,cost,hour,realization,scope:'original',timed:true,waiting:2,reuse:1});
    close(q.pvCosts,original.presentValueCosts,.01);
    close(q.pvBenefits,original.presentValueBenefits,.01);
    close(q.ratio,original.benefitCostRatio,1e-9);
    assert.deepEqual(Object.keys(q.items),['driving','driverTime']);
  }
});

test('expanded benefits value matched riders once and include extra road costs',()=>{
  const q=estimate(impact);
  close(impact.matched+impact.lost,base.current.existingTransitJourneys);
  close(impact.matched+impact.gained,base.proposed.existingTransitJourneys);
  close(q.items.riderTime,impact.riders.hours*20.1);
  close(q.items.safety,miles(impact.carKm)*.019-miles(impact.busKm)*.017);
  close(q.benefit,Object.values(q.items).reduce((a,b)=>a+b));
  close(q.benefit,40885700.47,.1);
  close(q.npv,q.pvBenefits-q.pvCosts);
  const none=estimate(impact,{realization:0});
  assert.ok(none.benefit<0);
  close(none.benefit,-miles(impact.busKm)*(.367+.017+.0465));
  close(estimate(impact,{realization:0,road:'off'}).benefit,0);
});

test('fare receipts change the operating funding gap only',()=>{
  const q=estimate(impact),paid=estimate(impact,{revenue:1.5});
  close(paid.fares,impact.passengers*data.settings.days*1.5);
  close(q.funding-paid.funding,paid.fares);
  for(const k of ['npv','benefit','ratio','pvCosts'])assert.equal(q[k],paid[k]);
});

test('reuse removes capital once and only on East–West designs',()=>{
  for(const k of Object.keys(options)){
    const x=data.results[k].impact,q=estimate(x,{cost:1.3,reuse:1});
    close(q.credit,['east','retained','full'].includes(k)?impact.reuse:0);
    close(q.capital,(x.capital-q.credit)*1.3);
    close(q.operating,x.annual*1.3);
    assert.ok(q.capital>=0);
  }
});

test('shorter first waits affect both scenarios and negative time values remain negative',()=>{
  const {drivers,riders}=impact;
  const q=estimate(impact,{waiting:2,timed:true,hour:30});
  close(q.items.driverTime,30*(drivers.hours+drivers.outside-2*drivers.cut));
  close(q.items.riderTime,30*(riders.hours+riders.outside-2*riders.cut));
  assert.ok(q.items.driverTime<0);
  close(estimate(impact,{hour:0}).items.driverTime,0);
});

test('standalone comparisons and the additional bus package use the right baselines',()=>{
  assert.equal(Object.keys(options).length,8);
  for(const k of ['carTrips','busKm','carKm','annual','capital','passengers']){
    close(impact[k]-retained.impact[k],data.connectorChange[k]);
  }
  const projects=Object.keys(options).map(k=>data.results[k].impact);
  close(Math.max(...projects.map(x=>x.carTrips)),impact.carTrips);
  close(Math.max(...projects.map(x=>estimate(x).ratio)),estimate(buses.impact).ratio);
  close(impact.carTrips,base.dailyCarTripsAvoided);
});

test('households pay the monthly cap, retain negative savings and need service both ways',()=>{
  const i=trip('kapolei-downtown'),q=household('full',i);
  assert.equal(q.fare,90);
  close(q.cash,206.75,.02);
  close(q.minutes,20*(q.market.drive+q.market.returnDrive-q.b[0].minutes-q.b[1].minutes));
  const short=household('full',i,{days:2,mode:'transit',cap:5});
  assert.equal(short.costA,12);
  assert.equal(short.fare,5);
  assert.equal(short.cash,7);
  assert.ok(household('full',i,{miss:15}).minutes<0);
  assert.ok(household('full',i,{rate:0}).cash<0);
  const ferry=household('ewa',trip('iroquois-downtown'),{mode:'transit'});
  assert.ok(ferry.ferry);
  assert.equal(ferry.minutes,null);
  assert.equal(ferry.cash,null);
});

test('access is based on two trips and respects returning after evening service changes',()=>{
  const i=origins.findIndex(m=>m.id==='kapolei-downtown');
  const {a,b}=reach('full',i,0,60),late=reach('full',i,0,60,true);
  assert.deepEqual([a.jobs,b.jobs,b.schools,b.hospitals],[20309,134163,25,1]);
  assert.deepEqual([late.b.jobs,late.b.workers],[133772,130915]);
  assert.ok(late.b.workers<b.workers);
  assert.equal(b.served.length,17);
  assert.equal(reach('full',i,0,60,false,true).b.served.length,18);
});

test('all design snapshots have complete access windows, route references and nonnegative times',()=>{
  const counts=series=>{
    assert.equal(series.length,data.limits.length);
    series.forEach((x,i)=>assert.ok(Number.isInteger(x)&&x>=(series[i-1]??0)));
  };
  for(const r of Object.values(data.results)){
    assert.equal(r.reach.length,origins.length);
    assert.equal(r.workers.length,data.employers.length);
    for(const p of [...r.reach,...r.workers])assert.equal(p.length,2);
    for(const profile of r.reach.flat()){
      for(const k of ['jobs','retail','schools','hospitals'])counts(profile[k]);
      profile.retail.forEach((x,i)=>assert.ok(x<=profile.jobs[i]));
    }
    r.workers.flat().forEach(counts);
    assert.equal(r.trips.length,54);
    for(const pair of r.trips){
      assert.equal(pair.length,2);
      for(const j of pair.filter(Boolean)){
        assert.ok(j.minutes+.0001>=j.wait+j.walk&&j.wait+.0001>=j.cut&&j.cut>=0);
      }
      if(pair[0])for(const i of pair[0].path)assert.ok(data.segments[i]?.points.length>=2);
    }
  }
});
