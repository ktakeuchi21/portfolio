import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareLines,
  corridors,
  fitsBudget,
  highlights,
  residentJourney,
} from '../../public/projects/oahu-flow-lab/case-decisions.js';
import {
  data,
  options,
  residents,
  settings,
  trip,
} from '../../public/projects/oahu-flow-lab/town-model.js?v=5.7.1';
import { portrait } from '../../public/projects/oahu-flow-lab/town-portrait.js?v=5.10.0';
import rail from '../../public/projects/oahu-flow-lab/data/case-lines.js?v=5.10.0';

test('All six case study examples match Town Hall under all eight investments, including missing trips', () => {
  assert.equal(new Set(highlights).size, 6);
  assert.equal(residents.filter((r) => portrait(r).includes('th-portrait')).length, residents.length);
  for (const r of highlights) {
    assert.ok(residents.includes(r));
    for (const key of Object.keys(options)) {
      const t = trip(r.market, key, settings(r).way);
      const a = residentJourney(r, key),
        b = residentJourney(r, key, true);
      assert.deepEqual(a.a, t.a);
      assert.deepEqual(a.b, t.b);
      assert.equal(a.after, t.after);
      assert.equal(b.now, a.now);
      assert.equal(b.after, t.b ? t.after + 15 : null);
      assert.ok(b.outcome.length > 0);
    }
  }
  const person = (id) => highlights.find((r) => r.id === id);
  assert.match(residentJourney(person('mia'), 'full').outcome, /24 min late/);
  assert.match(residentJourney(person('mia'), 'full', true).outcome, /39 min late/);
  assert.equal(residentJourney(person('ed'), 'full').now, null);
  assert.equal(residentJourney(person('ed'), 'full').mode, 'drive');
  assert.equal(residentJourney(person('ed'), 'buses').after, null);
  assert.equal(residentJourney(person('ren'), 'full').mode, 'drive');
});

test('Network runs preserve the original investment, service and trip baselines', () => {
  assert.equal(rail.combinations.length, 16);
  assert.deepEqual(
    rail.geometry.map((g) => g.id),
    ['eastWest', 'northShore', 'windward', 'current-skyline'],
  );
  const common = rail.geometry[3].stops;
  assert.equal(common.length, 13);
  assert.deepEqual(rail.geometry[0].stops.slice(7, 20), common);
  assert.deepEqual(rail.geometry[1].stops.at(-1), common[6]);
  for (const [key, mask] of Object.entries({ current: 0, east: 1, north: 2, windward: 4, buses: 8 })) {
    const row = compareLines(mask),
      { carTrips, capital, annual } = data.results[key].impact;
    assert.deepEqual([row.cars, row.capital, row.annual], [carTrips, capital, annual]);
    const m = data.markets.findIndex((x) => x.id === 'mililani-downtown');
    assert.equal(row.minutes, data.results[key].trips[m][0].minutes);
    assert.equal(row.linked, 0);
  }
});
test('A fixed bus gain counts once for each rail combination, even when gains overlap', () => {
  for (const bus of [0, 8]) {
    const base = rail.combinations[bus];
    for (let selection = 0; selection < 8; selection++) {
      const v = compareLines(bus | selection);
      const singles = corridors.filter((c) => selection & c.bit).map((c) => rail.combinations[bus | c.bit]);
      const separate = singles.reduce((s, c) => s + c.cars, 0) - base.cars * (singles.length - 1);
      assert.ok(Math.abs(v.sum - separate) < 1e-6);
      assert.ok(Math.abs(v.difference - (v.cars - separate)) < 1e-6);
      assert.ok(v.minutes > 0 && v.cars >= 0 && v.annual >= 0 && v.capital >= 0);
      if (singles.length < 2) assert.ok(Math.abs(v.difference) < 1e-6);
    }
  }
  assert.equal(Math.round(compareLines(3).difference), 1223);
  assert.equal(Math.round(compareLines(5).difference), -303);
  assert.equal(Math.round(compareLines(11).difference), 907);
  assert.equal(Math.round(compareLines(3).minutes), 47);
  assert.ok(compareLines(3).linked > 0);
});
test('Priority screen enforces two separate limits and changes the decision with the goal', () => {
  assert.equal(fitsBudget(150, 50, 'cars').length, 2);
  assert.equal(fitsBudget(150, 50, 'cars')[0].id, 'buses');
  assert.equal(fitsBudget(150, 50, 'ratio')[0].id, 'buses');
  assert.equal(fitsBudget(150, 50, 'retain')[0].id, 'ewa');
  assert.equal(fitsBudget(150, 25, 'cars')[0].id, 'ewa');
  assert.equal(fitsBudget(100, 25, 'cars').length, 0);
  assert.equal(fitsBudget(0, 0, 'cars').length, 0);
  assert.equal(fitsBudget(35000, 470, 'cars')[0].id, 'full');
  assert.equal(fitsBudget(35000, 470, 'retain')[0].id, 'hickam');
  assert.equal(fitsBudget(NaN, 1, 'cars'), null);
  assert.equal(fitsBudget(200, -5, 'cars'), null);
});
