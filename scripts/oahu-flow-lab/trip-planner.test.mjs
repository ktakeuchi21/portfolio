import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localIndex, places, examples } from '../../public/projects/oahu-flow-lab/trip-places.js';
import { createTripRouter } from '../../public/projects/oahu-flow-lab/trip-engine.js';
import { loadIsland } from '../../public/projects/oahu-flow-lab/motion-traffic.js';
import { buildStudy } from '../../public/projects/oahu-flow-lab/motion-model.js';
import { serviceDay } from '../../public/projects/oahu-flow-lab/trip-context.js';
const root = new URL('../../public/projects/oahu-flow-lab/', import.meta.url);
const json = (file) => JSON.parse(readFileSync(new URL(file, root), 'utf8'));
const pin = (id) => places.find((p) => p.id === id);

test('Search Oʻahu by local names, station, stop number, district addresses and ZIP', () => {
  const index = localIndex();
  assert.equal(index.search('Honolulu, HI')[0].id, 'downtown');
  assert.equal(index.search('HNL')[0].id, 'airport');
  assert.equal(index.search('Kāneʻohe')[0].id, index.search('kaneohe')[0].id);
  assert.equal(index.search('Ewa Beach')[0].id, 'ewa');
  assert.equal(index.search("Hale'iwa")[0].id, 'haleiwa');
  assert.equal(index.search('Waikiki')[0].id, 'waikiki');
  assert.equal(index.search('San Diego').length, 0);
  const gt = json('data/transit.json');
  index.addStops(gt.stops, json('data/station-studies.json').stations);
  assert.equal(index.search('Stop ' + gt.stops[0].id)[0].id, 'gt-' + gt.stops[0].id);
  assert.equal(index.search('Makaha station')[0].kind, 'Station');
  assert.equal(index.hasAddresses, false);
  const addresses = json('data/trip-addresses.json');
  assert.ok(addresses.records > 200000);
  index.addAddresses(addresses);
  for (const text of [
    '1000 Kamokila Boulevard, Kapolei',
    '530 South King Street, Honolulu, HI 96813',
    '1450 Ala Moana Blvd #3',
    '200 Rodgers Blvd, Honolulu HI 96819',
    '64-1550 Kamehameha Highway',
    '91-01001 Farrington Hwy',
    '2424 Kalākaua Ave',
  ]) {
    const first = index.search(text)[0];
    assert.equal(first?.kind, 'Address', text);
    assert.ok(first.lat > 21.24 && first.lat < 21.74 && first.lon > -158.29 && first.lon < -157.62);
    assert.equal(index.search(first.name)[0].id, first.id);
  }
  assert.equal(index.search('530 S King St 96707').length, 0);
  assert.equal(index.search('99991 Xyznowhere Rd').length, 0);
  assert.equal(index.search('1000 Kamokila Blvd, Honolulu').length, 0);
});

test('Planner compares matched stops and departure times against current service and an edited design', async (t) => {
  t.mock.method(globalThis, 'fetch', async (file) => ({ ok: true, json: () => json(file) }));
  const island = await loadIsland(),
    route = createTripRouter(island);
  const study = buildStudy(),
    reference = study.current.result,
    settings = study.plan;
  const scenario = { result: study.coordinated.result, reference, settings };
  const date = '2026-12-07',
    time = 27000;
  const trip = (start, end) => ({ origin: pin(start), destination: pin(end), date, time });
  const pair = island.snapshot({
    now: time,
    dayType: serviceDay(date),
    weight: 20,
    reference,
    entry: {},
    result: scenario.result,
    plan: 'draft',
  });
  for (const [from, to] of examples) {
    const market = trip(from, to);
    const { today, design } = route(market, scenario);
    const home = route(market, { current: pair.baseline.roads });
    assert.ok(today.driveTime > 600 && today.driveTime < 10800);
    assert.ok(today.transitTime > 0 && today.transitTime < 10800);
    assert.equal(today.driveTime, home.today.driveTime);
    assert.equal(today.transitTime, home.today.transitTime);
    assert.equal(home.design, undefined);
    assert.equal(design.market, market);
    assert.equal(today.market, market);
    for (const result of [design, today]) {
      assert.ok(result.car.some((l) => l.mode === 'car'));
      assert.equal(
        result.car.find((l) => l.mode === 'park').to - result.car.find((l) => l.mode === 'park').from,
        300,
      );
      assert.ok(result.transit.some((l) => l.board && l.alight && l.lineId));
      assert.ok(result.transit.every((l) => l.path.every(([x, y]) => Number.isFinite(x + y))));
    }
  }
  const airport = trip('airport', 'waikiki');
  const before = route(airport, scenario);
  assert.ok(before.design.transitTime < before.today.transitTime);
  const noChanges = route(airport, { ...scenario, result: reference });
  assert.equal(noChanges.design.driveTime, noChanges.today.driveTime);
  assert.equal(noChanges.design.transitTime, noChanges.today.transitTime);
  const afternoon = route({ ...airport, time: 60600 }, scenario);
  assert.notEqual(before.today.driveTime, afternoon.today.driveTime);
  // A traveler leaving a minute earlier can catch the very same departure.
  const earlier = route({ ...airport, time: airport.time - 60 }, scenario);
  assert.equal(earlier.today.transitTime, before.today.transitTime + 60);
  const missing = route({ ...airport, destination: { name: 'Off island', lat: 21.25, lon: -158.1 } }, scenario);
  for (const side of [missing.today, missing.design]) {
    assert.equal(side.driveTime, undefined);
    assert.equal(side.transitTime, undefined);
  }
  assert.throws(() => route(trip('kailua', 'kailua'), scenario), /different places/);
});
