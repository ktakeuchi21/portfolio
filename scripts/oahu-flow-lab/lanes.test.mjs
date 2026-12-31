import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LANES,laneRules,laneHours,laneOpen,laneSnapshot,laneMatches,normalizeLanes,eligibleShare} from '../../public/projects/oahu-flow-lab/special-lanes.js';
import {simulate} from '../../public/projects/oahu-flow-lab/model.js';
import {evaluateRoad,createRoadModel} from '../../public/projects/oahu-flow-lab/island-model.js';
import {buildStudy} from '../../public/projects/oahu-flow-lab/motion-model.js';
import {networkReductionAt} from '../../public/projects/oahu-flow-lab/rail-traffic.js';
import {laneReturns} from '../../public/projects/oahu-flow-lab/lane-panel.js';

const rules=laneRules();
const closure={zipper:{enabled:false}};
const at=(hour,plan={},day)=>laneSnapshot(laneRules(plan),hour,day);
const count=(hour,day)=>Object.keys(at(hour,{},day).active).length;
test('13 special-use operations follow weekday start and end minutes',()=>{
  assert.equal(LANES.length,13);
  assert.deepEqual([4.25,4.5,5,5.5,7.5,8,8.5,9,12,15,15.5,17,18,18.5,19].map(h=>count(h)),
    [0,1,4,8,9,7,6,0,0,2,4,4,3,2,0]);
  for(const {id,start,end} of LANES){
    assert.equal(laneOpen(rules,id,(start-1)/60),false,id);
    assert.equal(laneOpen(rules,id,start/60),true,id);
    assert.equal(laneOpen(rules,id,end/60),false,id);
    for(const day of ['saturday','sunday','weekend']){
      assert.equal(laneOpen(rules,id,start/60,day),false);
      assert.equal(laneHours(rules,id,day),null);
    }
  }
});
test('Nimitz can operate only during the zipper overlap and inherits stricter occupancy',()=>{
  const later={zipper:{start:360,end:600,minimum:3}};
  assert.deepEqual(laneHours(laneRules(later),'nimitz'),[360,540]);
  assert.equal(laneHours(laneRules(closure),'nimitz'),null);
  assert.equal(at(5.75,later).factors.nimitz[0],1);
  assert.equal(at(7,closure).factors.nimitz[0],1);
  assert.ok(at(7,later).factors.nimitz[0]<at(7).factors.nimitz[0]);
  assert.ok(eligibleShare(3)<eligibleShare(2));
  assert.ok(eligibleShare(2,1.45)>eligibleShare(2,1.25));
  assert.equal(eligibleShare(1),1);
});
test('saved changes are sparse, bounded and resettable',()=>{
  assert.deepEqual(normalizeLanes(rules),{});
  assert.deepEqual(normalizeLanes({unknown:{enabled:true},h1e:{start:900,end:500},waiawa:null}),{});
  const plan=normalizeLanes({waimalu:{minimum:20,units:40,start:-5,end:2000}});
  assert.deepEqual(plan.waimalu,{enabled:true,minimum:4,units:2,start:0,end:1440});
  assert.deepEqual(normalizeLanes(JSON.parse(JSON.stringify(plan))),plan);
});
test('directional capacity changes with lanes, reservation rules and reverse traffic',()=>{
  const am=at(7).factors,pm=at(17).factors;
  assert.ok(am.waimalu[0]>at(7,closure).factors.waimalu[0]);
  assert.ok(am.kualakai[0]>1);
  assert.equal(at(7,{kualakai:{enabled:false}}).factors.kualakai[0],1);
  assert.ok(am.h2[0]<1);
  assert.equal(am.h2[1],1);
  assert.equal(pm.h2[0],1);
  assert.ok(pm.h2[1]<1);
  assert.equal(at(17,{h2n:{enabled:false}}).factors.h2[1],1);
  assert.ok(pm.waimalu[1]>at(17,{waimalu:{enabled:false}}).factors.waimalu[1]);
  assert.ok(pm.farrington[0]<1&&pm.farrington[1]>1);
  assert.ok(am.kahekili[0]>1&&am.kahekili[1]<1);
  assert.ok(at(19.25,{waimalu:{end:1200,units:2}}).factors.waimalu[1]>1);
  for(const pair of Object.values(at(17,{},'saturday').factors))assert.deepEqual(pair,[1,1]);
});
test('all special-use operations reach mapped roads, including the H-201 mainline',()=>{
  const {roads}=createRoadModel(JSON.parse(readFileSync(new URL('../../public/projects/oahu-flow-lab/data/roads.geojson',import.meta.url))));
  for(const l of LANES){
    const links=roads.filter(r=>laneMatches(r.laneLink,l.id));
    assert.ok(links.length>0,l.id);
    assert.ok(links.every(r=>r.modeled&&!/RAMP/.test(r.name)),l.id);
  }
  const two=roads.find(r=>r.laneLink?.key==='farrington'&&evaluateRoad(r,{hour:17}).directions);
  const capacities=Object.values(evaluateRoad(two,{hour:17}).directions).map(s=>s.capacityFactor);
  assert.ok(Math.min(...capacities)<1&&Math.max(...capacities)>1);
  assert.equal(evaluateRoad(two,{hour:17,lanePlan:{farrington:{enabled:false}}}).capacityFactor,1);
});
test('corridor closure uses the shared schedule, including the end of operations',()=>{
  for(const corridor of ['west','ewa','coast']){
    const drive=(hour,zipper,dayType='weekday')=>simulate({hour,zipper,corridor,dayType}).roadTime;
    assert.ok(drive(7.5,false)>drive(7.5,true));
    assert.equal(drive(9,false),drive(9,true));
    assert.equal(drive(7.5,false,'weekend'),drive(7.5,true,'weekend'));
  }
});
test('the reference stays fixed while lane changes affect rail, driving, time and net benefits',()=>{
  const input={farePlan:{policy:'holo'}};
  const normal=buildStudy(input),changed=buildStudy({...input,lanePlan:closure});
  const a=normal.selected.result,b=changed.selected.result,today=normal.current.result;
  assert.equal(today.design.carTrips,changed.current.result.design.carTrips);
  assert.deepEqual(changed.current.result.lanePlan,{});
  assert.equal(a.costs.capexTotal,b.costs.capexTotal);
  for(const h of [5.25,9,17])assert.ok(Math.abs(networkReductionAt(h,a)-networkReductionAt(h,b))<1e-10,h);
  assert.notEqual(networkReductionAt(7.5,a),networkReductionAt(7.5,b));
  const delta=laneReturns(today,a,b);
  assert.ok(delta.rail>0&&delta.cars<0&&delta.driverHours<0&&delta.timeAndDriving<0);
  assert.equal(delta.unpriced,true);
  const priced=laneReturns(today,a,b,{capital:1,annual:0.1});
  assert.equal(priced.unpriced,false);
  assert.ok(Math.abs((delta.net-priced.net)-(1e6+1e5*(1-1.07**-30)/.07))<1);
  const unchanged=laneReturns(today,a,a,{capital:1,annual:1});
  assert.equal(unchanged.net,0);
  const current=buildStudy({...input,busPlan:{scenario:'current'},lanePlan:closure});
  assert.equal(current.current.result.design.carTrips,today.design.carTrips);
  assert.notEqual(current.selected.result.design.carTrips,today.design.carTrips);
});

test('a quarter-hour edit leaves earlier periods and weekend results unchanged',()=>{
  const common={farePlan:{policy:'holo'}};
  const edited={...common,lanePlan:{waimalu:{start:915},zipper:{start:375}}};
  const norm=buildStudy(common).selected.result,changed=buildStudy(edited).selected.result;
  for(const h of [5.25,6.25,15.25,17,18.75]){
    assert.ok(Math.abs(networkReductionAt(h,norm)-networkReductionAt(h,changed))<1e-10,h);
  }
  for(const h of [5.5,6.24,15.24])assert.notEqual(networkReductionAt(h,norm),networkReductionAt(h,changed));
  const weekend=buildStudy(common,'saturday'),alt=buildStudy(edited,'saturday');
  const value=laneReturns(weekend.current.result,weekend.selected.result,alt.selected.result);
  assert.equal(value.rail,0);
  assert.equal(value.cars,0);
  assert.equal(value.driverHours,0);
  assert.equal(value.net,0);
});
