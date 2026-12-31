import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  REVIEW,
  packages,
  matchingPackage,
  draftScreen,
  canApply,
  packageLines,
  preview,
  accessRows,
  carbonBalance,
} from '../../public/projects/oahu-flow-lab/impact-model.js';
import { PROPOSED_NETWORK as lines } from '../../public/projects/oahu-flow-lab/rail-network.js';
import { buildStudy } from '../../public/projects/oahu-flow-lab/motion-model.js';
import { lineLegPaths } from '../../public/projects/oahu-flow-lab/transit-route-geometry.js';
import { REVISED_PATHS, IMPACT } from '../../public/projects/oahu-flow-lab/data/growth-corridors.js';
import { setupGrowth } from '../../public/projects/oahu-flow-lab/growth-model.js';

const app = new URL('../../public/projects/oahu-flow-lab/', import.meta.url);
const match = (a, b, e = 0.0051) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const { original, balanced } = REVIEW.presets;
test('Screening covers the full audit. Matched footprints move in and out of each distance band', () => {
  assert.equal(packages.length, 12);
  assert.equal(Object.keys(REVIEW.rail).length, 26);
  assert.equal(Object.values(REVIEW.pins).filter((q) => q.type.includes('Rail')).length, 26);
  assert.equal(Object.values(REVIEW.other).filter((q) => q.mode === 'bus').length, 16);
  assert.equal(Object.values(REVIEW.other).filter((q) => q.mode === 'ferry').length, 2);
  assert.equal(REVIEW.other.makakilo.b[0].res, 10);
  assert.equal(balanced.edits.length, 18);
  assert.deepEqual(
    [original, balanced].map((q) => [
      q.m,
      q.b[2].res,
      q.b[2].all,
      q.context,
      q.business[2],
      q.business[4],
      q.z.wet,
      q.z.parks2,
      q.z.ag,
    ]),
    [
      [94322, 1244, 1540, 7331, 272, 1261, 2678, 2380, 7086],
      [106273, 489, 654, 7328, 132, 1820, 245, 0, 173],
    ],
  );
  for (const k of packages) {
    const q = REVIEW.presets[k];
    if (k !== 'original') {
      q.near.forEach(([gone, kept, added], i) => {
        assert.equal(gone + kept, original.b[i].res, k);
        assert.equal(added + kept, q.b[i].res, k);
      });
      assert.equal(q.move[1] + q.move[2], q.context, k);
      assert.equal(q.move[1] + q.move[0], original.context, k);
    }
    assert.equal(q.business.length, 5);
    assert.ok(q.b.every((s, i) => s.all >= q.business[i] && s.all >= s.res));
  }
  const csv = readFileSync(new URL('data/route-review.csv', app), 'utf8');
  assert.match(csv, /business_within_100m/);
  assert.match(csv, /8108\.65/);
  assert.match(csv, /7681\.31/);
  assert.equal(csv.trim().split('\n').length, 116);
  for (const id of ['base', ...Object.keys(REVIEW.zones).filter((k) => k !== 'off')]) {
    const layer = JSON.parse(readFileSync(new URL('data/impact-' + id + '.json', app)));
    assert.ok(id === 'base' ? layer.density.length > 0 : layer.startsWith('M'), id);
  }
});
test('Every network option matches the rerun with current lanes, including deferrals, costs and original restoration', () => {
  const start = JSON.stringify(lines);
  let current = lines;
  for (const key of packages) {
    const run = preview({ lines: current }, key),
      q = REVIEW.presets[key];
    assert.ok(run.compatible && !run.blocked, key);
    assert.equal(matchingPackage(run.lines), key);
    assert.equal(matchingPackage(JSON.parse(JSON.stringify(run.lines))), key);
    assert.deepEqual(
      run.lines
        .filter((l) => !l.enabled)
        .map((l) => l.id)
        .sort(),
      [...q.remove].sort(),
    );
    match(run.trips, q.effect.cars);
    match(run.capital / 1e6, q.effect.cap);
    match(run.operating / 1e6, q.effect.op);
    current = run.lines;
  }
  assert.equal(JSON.stringify(lines), start);
  assert.equal(matchingPackage(current), 'original');
});
test('Edited stop indexes are distinct from the 13-stop operating Skyline spine. Shared tracks reverse without extra capital', () => {
  const run = preview({ lines }, 'balanced');
  for (const [key, paths] of Object.entries(REVISED_PATHS)) {
    const route = run.result.lineResults.find((l) => l.id === key);
    for (const [index, p] of Object.entries(paths)) {
      assert.deepEqual(
        route.legPaths[index].map((v) => [v.lon, v.lat]),
        p,
      );
    }
  }
  const east = run.result.lineResults.find((l) => l.id === 'eastWest');
  assert.equal(east.retainedOperatingStationIds.length, 13);
  const actual = buildStudy({ lines: run.lines }).selected.result;
  match(actual.costs.capexTotal, run.capital);
  match(actual.design.carTrips, run.result.design.carTrips);
  assert.equal(lineLegPaths(run.lines[0])[15].length, east.legPaths[19].length);
  assert.ok(run.trips / original.effect.cars > 0.94 && run.trips / original.effect.cars < 0.95);
});
test('Service settings, day, lanes and fares survive. Unrelated buses and edited geometry are protected', () => {
  const copy = structuredClone(lines);
  copy[0].config.headwayMinutes = 7;
  copy.find((l) => l.id === 'northShoreExpress').enabled = false;
  const settings = {
    lines: copy,
    busPlan: { scenario: 'retained', dayType: 'sunday' },
    farePlan: { policy: 'free' },
    lanePlan: { zipper: { enabled: false } },
  };
  const run = preview(settings, 'balanced');
  assert.equal(run.plan.dayType, 'sunday');
  assert.equal(run.plan.scenario, 'retained');
  assert.equal(run.lines[0].config.headwayMinutes, 7);
  assert.equal(run.lines.find((l) => l.id === 'northShoreExpress').enabled, false);
  assert.equal(run.result.fares.policy, 'free');
  const expected = buildStudy({ ...settings, lines: run.lines }, 'sunday').retained.result;
  match(expected.design.carTrips, run.result.design.carTrips);
  const closure = preview({ lines, lanePlan: settings.lanePlan }, 'balanced');
  assert.notEqual(closure.trips.toFixed(2), balanced.effect.cars.toFixed(2));
  const changed = structuredClone(run.lines);
  changed[0].legPaths[0][1].lat += 0.01;
  assert.equal(matchingPackage(changed), null);
  assert.equal(canApply(changed), false);
  assert.equal(preview({ lines: changed }, 'original').compatible, false);
  assert.throws(() => packageLines(changed, 'balanced'), /edited stops/);
  copy[0].stations[1].lon += 0.0001;
  assert.equal(canApply(copy), false);
  assert.equal(draftScreen({ lines: copy }), null);
  assert.equal(draftScreen({ lines, busPlan: { scenario: 'current' } }), null);
  assert.equal(preview({ lines, railServicePlan: { trainCars: 6 } }, 'balanced').blocked, true);
});
test('Growth inherits the exact matched draft. Missing access is explicit even where other trips get faster', () => {
  for (const key of Object.keys(IMPACT)) {
    const design = { lines: packageLines(lines, key) };
    assert.deepEqual(draftScreen(design), IMPACT[key]);
  }
  const draft = { lines: packageLines(lines, 'balanced') };
  assert.deepEqual(setupGrowth({ network: 'draft' }, draft).impact, IMPACT.balanced);
  const a = preview({ lines }, 'original'),
    b = preview({ lines }, 'phased');
  const rows = accessRows(a.current, a.result, b.result);
  assert.equal(rows.length, a.current.markets.length);
  assert.ok(rows.some((q) => q.lost || q.delta > 1));
  const item = {
    id: 'trip',
    origin: { name: 'A' },
    destination: { name: 'B' },
    railPassengerTrips: 1,
    railMinutes: 12,
    existingTransitUnservedPeople: 0,
  };
  const served = { markets: [item] };
  const [lost] = accessRows(served, served, {
    markets: [{ ...item, railPassengerTrips: 0, existingTransitUnservedPeople: 1 }],
  });
  assert.equal(lost.lost, true);
  assert.equal(lost.after, null);
  assert.equal(lost.unserved, 1);
});
test('Carbon requires both inventory inputs and keeps construction separate from annual service changes', () => {
  const base = { years: 30, days: 250, grams: 400 };
  const check = (o) => carbonBalance(1609.344, { ...base, ...o });
  match(check({}).gross, 100);
  assert.equal(check({ construction: 0 }).balance, null);
  assert.equal(check({ operations: 0 }).balance, null);
  match(check({ operations: 20, construction: 800 }).balance, 1600);
  match(check({ operations: 20, construction: 800 }).payback, 10);
  assert.equal(check({ operations: 120, construction: 100 }).payback, null);
  assert.equal(check({ operations: 120, construction: 100 }).balance, -700);
  assert.equal(check({ construction: -1, operations: 0 }).balance, null);
  assert.equal(check({ days: 0 }), null);
});
