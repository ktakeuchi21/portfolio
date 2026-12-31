import test from 'node:test';
import assert from 'node:assert/strict';
import { BUS_INTEGRATION_DATA as timetable } from '../../public/projects/oahu-flow-lab/bus-integration-data.js';
import { buildBusIntegrationStudy } from '../../public/projects/oahu-flow-lab/bus-integration-model.js';
import { PROPOSED_NETWORK as lines } from '../../public/projects/oahu-flow-lab/rail-network.js';
import { EWA_FERRY_TRANSFER_LINKS as transferLinks } from '../../public/projects/oahu-flow-lab/ewa-ferry.js';
import { normalizeRailServicePlan } from '../../public/projects/oahu-flow-lab/rail-service-model.js';
import { simulateRailDesign } from '../../public/projects/oahu-flow-lab/rail-model.js';
import { simulateRailNetwork } from '../../public/projects/oahu-flow-lab/rail-network-model.js';

const north = lines.find(line => line.id === 'northShore');
const bus = name => timetable.currentServices.find(line => line.shortName === name);
const design = (vehicleId, stations) => simulateRailDesign({vehicleId, stations, skipDemand:true});
const elapsed = (line, day, from, to) => {
  const ids = line.gtfs.stopIds;
  const i = ids.indexOf(from), j = ids.indexOf(to);
  assert.ok(i >= 0 && j > i);
  return line.serviceProfiles[day].segmentMinutes.slice(i,j).reduce((a,b) => a + b,0);
};

test('Stop checks stay separate from service warnings on all nine sample networks', () => {
  for (const dayType of ['weekday','saturday','sunday']) {
    const study = buildBusIntegrationStudy({lines, transferLinks, plan:{dayType}, railServicePlan:normalizeRailServicePlan({})});
    for (const {id, result} of study.cases) {
      assert.equal(result.metadata.dayType, dayType);
      assert.deepEqual(result.stopChecks, [], dayType+' '+id);
      assert.doesNotMatch(result.warnings.join(' '), /station-to-station|150 m|10 km/i);
    }
    if (dayType === 'weekday') {
      assert.match(study.current.result.warnings.join(' '), /capacity/);
      assert.deepEqual(study.coordinated.result.warnings, []);
    }
  }
});

test('Haleʻiwa to Dole uses geographic spacing, preserving the alignment allowance for operations', () => {
  const result = simulateRailDesign({...north, skipDemand:true});
  assert.equal(result.spacingKm[0].toFixed(2), '9.78');
  assert.equal(result.legKm[0].toFixed(2), '11.25');
  assert.deepEqual(result.stopChecks, []);
  const edited = structuredClone(north);
  edited.stations.splice(1,1);
  const {stopChecks} = simulateRailNetwork({lines:[edited]});
  assert.equal(stopChecks.length, 1);
  const [gap] = stopChecks;
  assert.deepEqual([gap.lineId,gap.fromId,gap.toId,gap.code,gap.km.toFixed(2)],
    ['northShore','haleiwa','whitmore','gap','12.09']);
  edited.enabled = false;
  assert.deepEqual(simulateRailNetwork({lines:[edited]}).stopChecks, []);
});

test('Express legs and ferry crossings are distinct from local service gaps. Repeated stops always fail.', () => {
  const [a,,b] = north.stations;
  const near = {...a, id:'near', lat:a.lat+0.0012};
  assert.equal(design('hitachi-honolulu',[a,near,b]).stopChecks[0].code, 'close');
  assert.equal(design('concept-bus',[a,b]).stopChecks[0].code, 'gap');
  for (const id of ['concept-express-bus','concept-ferry','concept-express-ferry']) {
    assert.deepEqual(design(id,[a,b]).stopChecks, []);
  }
  for (const id of ['hitachi-honolulu','concept-bus','concept-express-bus','concept-express-ferry']) {
    for (const repeated of [{...a,id:'copy'}, {...near,id:a.id}]) {
      const result = design(id,[a,repeated,b]);
      assert.equal(result.valid, false);
      assert.equal(result.stopChecks[0].code, 'duplicate');
    }
  }
});

test('Restored calls maintain stop order and elapsed times including tied Bishop Street arrivals', () => {
  for (const [route,stops] of [['52',['2188','2189','2215']],['60',['1765','4618','4619','4804','1603']],
    ['60',['835','1280','425']],['67',['835','1280','425']]]) {
    const line = bus(route);
    const i = line.gtfs.stopIds.indexOf(stops[0]);
    assert.deepEqual(line.stations.slice(i,i+stops.length).map(s => String(s.gtfsStopId)), stops);
  }
  for (const line of timetable.currentServices) {
    for (const profile of Object.values(line.serviceProfiles)) {
      if (profile.unavailable) continue;
      assert.equal(profile.segmentMinutes.length, line.stations.length - 1);
      assert.ok(profile.segmentMinutes.every(t => t > 0.1), line.shortName);
    }
  }
  assert.equal(elapsed(bus('52'),'weekday','2188','2215'), 13);
  assert.equal(elapsed(bus('60'),'weekday','1765','1603'), 19);
  assert.equal(elapsed(bus('60'),'weekday','835','425'), 14);
  assert.equal(elapsed(bus('67'),'sunday','835','425'), 13);
  const first = elapsed(bus('60'),'weekday','835','1280');
  assert.ok(first > 0 && first < 1);
});
