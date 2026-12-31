import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPlaybackClock, DAY_RATES, DEFAULT_DAY_RATE } from '../../public/projects/oahu-flow-lab/playback-clock.js';
import { readTrip, tripURL, serviceDay, dateForDay } from '../../public/projects/oahu-flow-lab/trip-context.js';
import { buildStudy, masksFor } from '../../public/projects/oahu-flow-lab/motion-model.js';
import { loadIsland } from '../../public/projects/oahu-flow-lab/motion-traffic.js';
import { createCarFlowModel } from '../../public/projects/oahu-flow-lab/car-flow.js';
import { serviceTraffic } from '../../public/projects/oahu-flow-lab/rail-traffic.js';
import { buildBusIntegrationStudy } from '../../public/projects/oahu-flow-lab/bus-integration-model.js';
import { normalizeFare } from '../../public/projects/oahu-flow-lab/fare-policy.js';

test('All simulation speed pickers match the shared clock and start at 100×', () => {
  assert.deepEqual(DAY_RATES, [10, 100, 300]);
  assert.equal(DEFAULT_DAY_RATE, 100);
  assert.equal(createPlaybackClock().rate, DEFAULT_DAY_RATE);
  for (const page of ['index', 'transit']) {
    const html = readFileSync(new URL(`../../public/projects/oahu-flow-lab/${page}.html`, import.meta.url), 'utf8');
    const menus = [...html.matchAll(/<select[^>]* id="(?:day-speed|car-speed|rate)"[^>]*>(.*?)<\/select>/gs)];
    assert.equal(menus.length, 2);
    for (const [, menu] of menus) {
      const options = [...menu.matchAll(/<option value="(\d+)"( selected)?>/g)];
      assert.deepEqual(options.map(m => Number(m[1])), DAY_RATES);
      assert.deepEqual(options.filter(m => m[2]).map(m => Number(m[1])), [DEFAULT_DAY_RATE]);
    }
  }
});

test('Switching between today and the design preserves a midnight trip and omits private edits', t => {
  globalThis.location = { href: 'https://example.org/projects/oahu-flow-lab/' };
  t.after(() => { delete globalThis.location; });
  const trip = {time:0, date:'2026-12-12', corridor:'west', weight:1, rate:300};
  const link = new URL(tripURL('transit.html','compare',{...trip, name:'private', demand:120}));
  assert.equal(link.hash, '#compare');
  assert.deepEqual([...link.searchParams.keys()].sort(), Object.keys(trip).sort());
  assert.deepEqual(readTrip(link.search), trip);
  assert.equal(serviceDay(trip.date), 'saturday');
  assert.equal(dateForDay(trip.date, 'saturday'), trip.date);
  assert.equal(serviceDay(dateForDay(trip.date, 'sunday')), 'sunday');
});

test('Malformed map links cannot inject options or leave the clock outside the day', () => {
  assert.deepEqual(readTrip('?time=90000&date=2026-02-30&corridor=unknown&rate=200&weight=-1'),
    {time:86399, date:null, corridor:null, rate:null, weight:null});
  assert.equal(readTrip('?time=-500').time, 0);
  assert.equal(readTrip('').time, null);
  for(const rate of [1,60,150])assert.equal(readTrip('?rate='+rate).rate,null);
  assert.equal(readTrip('?time=5400.8').time, 5400);
});

test('Today and Compare have the same current traffic estimates for weekday and weekend trips', async t => {
  const root = new URL('../../public/projects/oahu-flow-lab/', import.meta.url);
  t.mock.method(globalThis, 'fetch', async path => ({
    ok:true, json:() => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
  }));
  const island = await loadIsland();
  const flow = createCarFlowModel(island.model);
  for (const [dayType,now,weight] of [['weekday',27000,5],['saturday',64320,20]]) {
    const current = buildBusIntegrationStudy({plan:{dayType}, farePlan:normalizeFare()}).current.result;
    const hour = Math.floor(now / 60) / 60;
    const mask = masksFor(island.roads, current.config.catchmentKm);
    const home = serviceTraffic(island.model, flow,
      {hour, dayType, markerWeight:weight, demand:100, corridor:'west', scenarioFactor:1},
      current, mask(current,hour));
    const study = buildStudy({}, dayType);
    const pair = island.snapshot({now, dayType, weight, plan:'draft', entry:{},
      reference:study.current.result, result:study.coordinated.result});
    assert.ok(home.cars.summary.carsOnRoad > 0);
    assert.equal(pair.baseline.cars.summary.carsOnRoad, home.cars.summary.carsOnRoad);
    assert.deepEqual(pair.baseline.summary, home.summary);
  }
});
