import { REVIEW } from './data/impact-review.js?v=5.8.0';
import { REVISED_PATHS } from './data/growth-corridors.js?v=5.2.0';
import { PROPOSED_NETWORK } from './rail-network.js?v=5.7.0';
import { lineLegPaths } from './transit-route-geometry.js?v=3.6.0';
import { buildBusIntegrationStudy } from './bus-integration-model.js?v=5.9.0';
import { normalizeRailServicePlan } from './rail-service-model.js?v=5.7.0';
import { EWA_FERRY_TRANSFER_LINKS } from './ewa-ferry.js?v=3.11.3';
import { normalizeFare } from './fare-policy.js?v=5.9.0';
export { REVIEW };
export const packages = Object.keys(REVIEW.presets);
const rail = PROPOSED_NETWORK.filter((l) => l.mode === 'rail');
const affected = new Set([...rail.map((l) => l.id), ...packages.flatMap((k) => REVIEW.presets[k].remove)]);
const original = (id) => PROPOSED_NETWORK.find((l) => l.id === id);
const close = (s, t) => s && t && Math.abs(s.lon - t.lon) < 1e-8 && Math.abs(s.lat - t.lat) < 1e-8;
const sameShape = (a, b) =>
  a?.mode === b.mode &&
  a.stations.length === b.stations.length &&
  a.stations.every((s, i) => s.id === b.stations[i].id && close(s, b.stations[i])) &&
  lineLegPaths(a).every(
    (p, i) => p.length === b.legPaths[i].length && p.every((s, j) => close(s, b.legPaths[i][j])),
  );

// The bus study inserts four existing Skyline stops. Attach the audit paths by
// endpoint, never by the index in the unexpanded editing list.
function reviewedShapes(key) {
  const { edits, remove } = REVIEW.presets[key];
  const byEnds = new Map();
  for (const id of edits) {
    const [a, b] = REVIEW.rail[id].ends;
    const [, line, index] = id.match(/^([a-zA-Z]+)(\d+)$/);
    const path = REVISED_PATHS[line][index].map(([lon, lat]) => ({ lon, lat }));
    byEnds.set(a + '|' + b, path);
    if (id === 'eastWest19') byEnds.set(b + '|' + a, [...path].reverse());
  }
  const matched = new Set();
  const shapes = PROPOSED_NETWORK.filter((l) => affected.has(l.id)).map((l) => {
    const stations =
      key === 'deferWest' && l.id === 'eastWest'
        ? l.stations.slice(4)
        : key === 'holdKailua' && l.id === 'windward'
          ? l.stations.slice(0, -1)
          : l.stations;
    const legPaths = lineLegPaths({ ...l, stations }).map((old, i) => {
      const pair = stations[i].id + '|' + stations[i + 1].id;
      if (!byEnds.has(pair)) return old;
      matched.add(pair);
      return byEnds.get(pair);
    });
    const next = { ...l, enabled: !remove.includes(l.id), stations, legPaths };
    if (lineLegPaths(next).some((p, i) => p.length !== legPaths[i].length))
      throw Error('Review route endpoints before applying this option.');
    return next;
  });
  if (matched.size !== byEnds.size) throw Error('The reviewed station list has changed.');
  return shapes;
}
const sets = new Map(packages.map((key) => [key, reviewedShapes(key)]));
export function matchingPackage(lines) {
  if (!Array.isArray(lines) || lines.filter((l) => l.mode === 'rail').length !== rail.length) return null;
  for (const [key, shapes] of sets) {
    if (
      shapes.every((shape) => {
        const line = lines.find((l) => l.id === shape.id);
        return line && (line.enabled !== false) === shape.enabled && sameShape(line, shape);
      })
    )
      return key;
  }
  return null;
}
export function draftScreen(draft) {
  if (!draft || draft.busStudyEnabled === false || draft.busPlan?.scenario === 'current') return null;
  const id = matchingPackage(draft.lines);
  if (!id) return null;
  const q = REVIEW.presets[id];
  return { res: q.b[2].res, near: q.context, wet: q.z.wet, critical: q.z.critical, remove: q.remove };
}
export function canApply(lines) {
  return (
    Array.isArray(lines) &&
    lines.filter((l) => l.mode === 'rail').length === rail.length &&
    [...affected].every((id) => {
      const line = lines.find((l) => l.id === id);
      return (
        line &&
        [...sets.values()].some((shapes) =>
          sameShape(
            line,
            shapes.find((s) => s.id === id),
          ),
        )
      );
    })
  );
}
export function packageLines(lines, key) {
  if (!sets.has(key) || !canApply(lines))
    throw Error('Save edited stops and restore the proposed network before applying a reviewed route.');
  const shapes = sets.get(key);
  return lines.map((l) => {
    const shape = shapes.find((s) => s.id === l.id);
    if (!shape) return l;
    const stations = shape.stations.map((s) => ({ ...s, ...l.stations.find((t) => t.id === s.id) }));
    const legPaths = shape.legPaths.map((path) => path.map(({ lon, lat }) => ({ lon, lat })));
    const description =
      key === 'deferWest' && l.id === 'eastWest'
        ? 'Kahe to Hawaiʻi Kai. Rail west of Kahe is deferred.'
        : key === 'holdKailua' && l.id === 'windward'
          ? 'Downtown to Kāneʻohe. Rail to Kailua is deferred.'
          : original(l.id).description;
    return { ...l, stations, legPaths, description, enabled: shape.enabled };
  });
}

// Run the same integrated cases as the editor. Custom geometry is never assigned
// a reference screen. It can still be compared in a separate reference preview.
export function preview(draft, key) {
  const compatible = canApply(draft.lines);
  const lines = packageLines(compatible ? draft.lines : PROPOSED_NETWORK, key);
  const plan = {
    ...draft.busPlan,
    scenario:
      draft.busStudyEnabled === false || draft.busPlan?.scenario === 'current'
        ? 'coordinated'
        : draft.busPlan?.scenario,
  };
  const study = buildBusIntegrationStudy({
    lines,
    plan,
    transferLinks: compatible ? (draft.transferLinks ?? EWA_FERRY_TRANSFER_LINKS) : EWA_FERRY_TRANSFER_LINKS,
    config: draft.config,
    railServicePlan: normalizeRailServicePlan(draft.railServicePlan),
    lanePlan: draft.lanePlan,
    farePlan: normalizeFare(draft.farePlan),
  });
  const { result, label } = study.selected,
    current = study.current.result;
  return {
    key,
    lines,
    plan: study.plan,
    compatible,
    current,
    result,
    label,
    blocked: result.lineResults.some((l) => l.serviceBlocked || (l.enabled && !l.valid)),
    trips: current.design.carTrips - result.design.carTrips,
    capital: result.costs.capexTotal - current.costs.capexTotal,
    operating: result.costs.annualOperating - current.costs.annualOperating,
    carKm: current.design.carVehicleKm - result.design.carVehicleKm,
  };
}

// Each row compares the same origin and destination. Include lost connections
// even when traffic across the whole sample improves.
export function accessRows(today, original, option) {
  const current = new Map(today.markets.map((m) => [m.id, m]));
  const ref = new Map(original.markets.map((m) => [m.id, m]));
  const minutes = (m) => (m?.railPassengerTrips > 0 ? m.railMinutes : null);
  return option.markets
    .map((m) => {
      const first = minutes(current.get(m.id)),
        before = minutes(ref.get(m.id)),
        after = minutes(m);
      const lost = before != null && after == null;
      const delta = before != null && after != null ? after - before : null;
      return {
        id: m.id,
        name: m.origin.name + ' → ' + m.destination.name,
        first,
        before,
        after,
        lost,
        delta,
        unserved: m.existingTransitUnservedPeople - (ref.get(m.id)?.existingTransitUnservedPeople || 0),
      };
    })
    .sort(
      (a, b) =>
        Number(b.lost) - Number(a.lost) ||
        (b.delta ?? -Infinity) - (a.delta ?? -Infinity) ||
        a.name.localeCompare(b.name),
    );
}
export function carbonBalance(carKm, { days, years, grams, construction, operations }) {
  const valid = (n, max = 1e9, min = 0) => Number.isFinite(n) && n >= min && n <= max;
  if (!Number.isFinite(carKm) || !valid(days, 366, 1) || !valid(years, 100, 1) || !valid(grams, 2000))
    return null;
  const gross = ((carKm / 1.609344) * days * grams) / 1e6;
  const annual = valid(operations, 1e8, -1e8) ? gross - operations : null;
  const built = valid(construction) ? construction : null;
  const balance = annual == null || built == null ? null : annual * years - built;
  return {
    gross,
    annual,
    balance,
    payback: balance != null && annual > 0 ? built / annual : null,
    limit: built == null ? null : gross - built / years,
  };
}
