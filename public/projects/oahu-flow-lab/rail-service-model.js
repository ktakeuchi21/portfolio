/** Operating services over the editable physical rail corridors. */
import { VEHICLE_PRESETS, normalizeRailConfig } from './rail-model.js?v=3.17.0';
import { STATION_PLATFORM_REFERENCES } from './rail-platform-data.js?v=3.17.0';
import { lineLegPaths } from './transit-route-geometry.js?v=3.13.0';

export const RAIL_SERVICE_PATTERNS = Object.freeze([
  { id: 'transfer', name: 'Transfer at Pearl Highlands' },
  { id: 'through-hawaii-kai', name: 'Haleʻiwa ↔ Hawaiʻi Kai' },
  { id: 'through-ala-moana', name: 'Haleʻiwa ↔ Ala Moana' },
]);
export const SKYLINE_TRAIN_LENGTH_METERS = 78.2;
const finite = (value, fallback, low, high) => Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;
const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const entries = value => Object.entries(object(value)).filter(([id]) => !['__proto__', 'prototype', 'constructor'].includes(id)).slice(0, 512);
const same = (a, b) => a?.id === b?.id && [a?.lat, a?.lon, b?.lat, b?.lon].every(Number.isFinite) && a.lat.toFixed(6) === b.lat.toFixed(6) && a.lon.toFixed(6) === b.lon.toFixed(6);
const rail = line => !line.mode || line.mode === 'rail';
const gcd = (a, b) => { a = Math.round(a * 100); b = Math.round(b * 100); while (b) [a, b] = [b, a % b]; return a / 100; };
const family = line => line.vehicleId === 'hitachi-honolulu' ? 'skyline-metro' : line.vehicleId === 'hitachi-daegu' ? 'daegu-monorail' : line.vehicleId === 'innovia' ? 'innovia-monorail' : `rail-${line.vehicleId || 'unknown'}`;

export function normalizeRailServicePlan(input = {}) {
  input = object(input);
  return {
    pattern: RAIL_SERVICE_PATTERNS.some(pattern => pattern.id === input.pattern) ? input.pattern : 'transfer',
    trainCars: input.trainCars === 6 ? 6 : 4,
    plannedPassengers: finite(input.plannedPassengers, 500, 50, 1200),
    proposedPlatformMeters: finite(input.proposedPlatformMeters, 80, 20, 200),
    stationPlatformMeters: Object.fromEntries(entries(input.stationPlatformMeters).filter(([, v]) => Number.isFinite(v)).map(([id, value]) => [id, finite(value, 80, 20, 200)])),
    sharedMinHeadwayMinutes: finite(input.sharedMinHeadwayMinutes, 3, 1, 15),
    junctionMinHeadwayMinutes: finite(input.junctionMinHeadwayMinutes, 3, 1, 15),
    junctionEnabled: input.junctionEnabled === true,
    coordinated: input.coordinated !== false,
    separateGuidewayLineIds: [...new Set((Array.isArray(input.separateGuidewayLineIds) ? input.separateGuidewayLineIds : []).filter(id => typeof id === 'string'))].slice(0, 64),
    serviceOverrides: Object.fromEntries(entries(input.serviceOverrides).map(([id, value]) => [id, {
      ...(Number.isFinite(value?.headwayMinutes) ? { headwayMinutes: finite(value.headwayMinutes, 10, 2, 30) } : {}),
    }])),
  };
}

/** Returns effective operating routes without mutating any physical corridor. */
export function prepareRailServices({ lines = [], plan: suppliedPlan = {} } = {}) {
  const plan = normalizeRailServicePlan(suppliedPlan), checks = [], platforms = new Map();
  const separate = new Set(plan.separateGuidewayLineIds), originals = new Map(lines.map(line => [line.id, line]));
  const effective = lines.map(line => ({ ...line, stations: (line.stations || []).map(stop => ({ ...stop })),
    config: rail(line) ? normalizeRailConfig({ ...line.config, ...plan.serviceOverrides[line.id] }, line.vehicleId, 'rail') : { ...line.config },
    physicalLineIds: [line.id], sourceLineIds: [line.id], trackFamily: rail(line) ? family(line) : line.mode,
    infrastructureFamily: rail(line) ? `${family(line)}${separate.has(line.id) || line.id === 'windward' ? `:separate:${line.id}` : ''}` : line.mode,
    serviceBlocked: false, serviceBlockReasons: [],
  }));
  const east = effective.find(line => line.id === 'eastWest'), north = effective.find(line => line.id === 'northShore');
  const block = (id, message, affected) => {
    const live = affected.filter(line => line && line.enabled !== false);
    if (!live.length) return;
    checks.push({ id, status: 'blocked', message, lineIds: live.map(line => line.id) });
    for (const line of live) { line.serviceBlocked = true; line.serviceBlockReasons.push(message); }
  };
  const through = plan.pattern !== 'transfer';
  let sharedTrack = null;
  if (through && north && north.enabled !== false) {
    const pearlEast = east?.stations.findIndex(stop => stop.id === 'sky10053') ?? -1;
    const pearlNorth = north?.stations.findIndex(stop => stop.id === 'sky10053') ?? -1;
    const terminalId = plan.pattern === 'through-ala-moana' ? 'alamoana' : 'hawaiikai';
    const terminalIndex = east?.stations.findIndex(stop => stop.id === terminalId) ?? -1;
    const canStitch = north && east?.enabled !== false && pearlEast >= 0 && pearlNorth === north.stations.length - 1 && terminalIndex > pearlEast && same(east.stations[pearlEast], north.stations[pearlNorth]);
    if (!canStitch) block('junction-geometry', 'Through service needs matching Pearl Highlands stops, a North Shore terminus at that hub, and the selected eastern destination.', [north]);
    else {
      if (!plan.junctionEnabled) block('junction-disabled', 'Enable the Pearl Highlands track junction to run trains between the North Shore branch and East–West tracks.', [north]);
      if (family(east) !== family(north)) block('incompatible-through-stock', 'North Shore and East–West trains must use the same compatible train family for through service.', [north]);
      if (separate.has('northShore') && !separate.has('eastWest')) block('separate-branch', 'A separately built North Shore guideway connects by passenger transfer; it cannot continue onto East–West tracks.', [north]);
      if (['speedKmh', 'accelerationMps2', 'dwellSeconds'].some(key => (east.config[key] ?? 0) !== (north.config[key] ?? 0))) block('shared-running-profile', 'Through trains and East–West trains need matching speed, acceleration and dwell settings on their shared tracks.', [north]);
      const oldNorth = originals.get('northShore'), eastLegs = lineLegPaths(east), northLegs = lineLegPaths(north), offset = northLegs.length;
      north.stations = [...north.stations, ...east.stations.slice(pearlEast + 1, terminalIndex + 1)];
      north.legPaths = [...northLegs, ...eastLegs.slice(pearlEast, terminalIndex)];
      north.unscaledLegIndices = [...(oldNorth.unscaledLegIndices || []), ...(east.unscaledLegIndices || []).filter(index => index >= pearlEast && index < terminalIndex).map(index => offset + index - pearlEast)];
      if (Array.isArray(oldNorth.legMinutesOverride) && Array.isArray(east.legMinutesOverride)) north.legMinutesOverride = [...oldNorth.legMinutesOverride, ...east.legMinutesOverride.slice(pearlEast, terminalIndex)];
      else delete north.legMinutesOverride;
      north.name = plan.pattern === 'through-ala-moana' ? 'Haleʻiwa–Ala Moana' : 'Haleʻiwa–Hawaiʻi Kai';
      north.description = `Direct service via Pearl Highlands to ${north.stations.at(-1).name}.`;
      north.physicalLineIds = ['northShore', 'eastWest']; north.sourceLineIds = [...north.physicalLineIds];
      north.infrastructureFamily = east.infrastructureFamily;
      north.retainedOperatingStationIds = (east.retainedOperatingStationIds || []).filter(id => north.stations.some(stop => stop.id === id));
      north.addedOperatingStationIds = (east.addedOperatingStationIds || []).filter(id => north.stations.some(stop => stop.id === id));
      north.throughJunctionStationId = 'sky10053';
      const eastHeadway = finite(east.config.headwayMinutes, 10, 2, 30), northHeadway = finite(north.config.headwayMinutes, 10, 2, 30);
      const window = line => line.serviceWindow ? [line.serviceWindow.startHour, line.serviceWindow.endHour] : [Math.max(0, Math.min(24, 13 + (line.config.serviceHours ?? 18) / 2) - (line.config.serviceHours ?? 18)), Math.min(24, 13 + (line.config.serviceHours ?? 18) / 2)];
      const eastWindow = window(east), northWindow = window(north);
      const overlapStartHour = Math.max(eastWindow[0], northWindow[0]), overlapEndHour = Math.min(eastWindow[1], northWindow[1]);
      const overlapHours = Math.max(0, overlapEndHour - overlapStartHour);
      const trainsPerHour = overlapHours ? 60 / eastHeadway + 60 / northHeadway : 0;
      const minHeadwayMinutes = Math.max(plan.sharedMinHeadwayMinutes, plan.junctionMinHeadwayMinutes);
      const phaseMinutes = gcd(eastHeadway, northHeadway) / 2;
      sharedTrack = { fromStationId: 'sky10053', toStationId: terminalId, fromName: east.stations[pearlEast].name, toName: east.stations[terminalIndex].name,
        lineIds: ['eastWest', 'northShore'], trainsPerHour, overlapStartHour, overlapEndHour, overlapHours, combinedHeadwayMinutes: trainsPerHour ? 60 / trainsPerHour : null,
        averageWaitMinutes: trainsPerHour && plan.coordinated && eastHeadway === northHeadway ? 30 / trainsPerHour : null,
        capacityPerHour: 0, minHeadwayMinutes, coordinated: plan.coordinated, phaseMinutes,
        waitBasis: 'Shared-track departures only. Journey routing uses the selected service’s own wait and capacity.',
      };
      if (trainsPerHour > 60 / minHeadwayMinutes + 1e-8) block('shared-track-capacity', `The shared tracks and junction allow at most ${(60 / minHeadwayMinutes).toFixed(1)} trains per hour per direction at this minimum interval.`, [east, north]);
      else if (overlapHours && !plan.coordinated) block('junction-coordination', 'Coordinate branch departures to reserve nonconflicting slots on the shared tracks.', [north]);
      else if (overlapHours && phaseMinutes + 1e-8 < minHeadwayMinutes) block('junction-slots', 'These fixed branch intervals do not leave the minimum gap at every merge. Increase or match the intervals.', [east, north]);
      else checks.push({ id: 'shared-track-capacity', status: 'pass', message: `${trainsPerHour.toFixed(1)} trains per hour per direction fit the shared-track and junction intervals.`, lineIds: ['eastWest', 'northShore'] });
    }
  }
  const windward = effective.find(line => line.id === 'windward' && line.enabled !== false);
  if (windward) checks.push({ id: 'windward-dedicated-guideway', status: 'info', message: 'Windward uses its own tracks and platforms between Kalihi and Downtown, with passenger transfers to East–West. Its construction and facilities are counted separately.', lineIds: ['windward'] });
  const sharedSegments = new Map();
  const pointKey = station => `${Number(station.lat).toFixed(6)},${Number(station.lon).toFixed(6)}`;
  for (const line of effective.filter(line => rail(line) && line.enabled !== false && (line.config.serviceHours ?? 18) > 0)) for (let index = 0; index < line.stations.length - 1; index++) {
    const key = `${line.infrastructureFamily}:` + [pointKey(line.stations[index]), pointKey(line.stations[index + 1])].sort().join('|');
    if (!sharedSegments.has(key)) sharedSegments.set(key, new Set());
    sharedSegments.get(key).add(line);
  }
  const uncoordinated = new Set();
  for (const set of sharedSegments.values()) if (set.size > 1 && !(through && set.size === 2 && [...set].every(line => ['eastWest', 'northShore'].includes(line.id)))) for (const line of set) uncoordinated.add(line);
  if (uncoordinated.size) block('uncoordinated-shared-segments', 'Additional overlapping rail services need separate guideways or a coordinated track-junction plan.', [...uncoordinated]);
  for (const line of effective.filter(rail)) {
    if (line.enabled === false) continue;
    const compatible = line.vehicleId === 'hitachi-honolulu';
    const usesSkyline = line.id === 'eastWest' || (line.id === 'northShore' && through && line.physicalLineIds.includes('eastWest'));
    const isolated = line.id === 'windward' || separate.has(line.id === 'northShore' && line.physicalLineIds.includes('eastWest') ? 'eastWest' : line.id);
    if (usesSkyline && !isolated && !compatible) block(`stock-${line.id}`, `${line.name} uses existing Skyline tracks and needs Skyline-compatible trains, or a separate guideway.`, [line]);
    if (compatible) {
      line.trainCars = plan.trainCars;
      line.trainLengthMeters = SKYLINE_TRAIN_LENGTH_METERS * plan.trainCars / 4;
      line.plannedPassengers = plan.plannedPassengers;
      line.config.capacity = plan.plannedPassengers; line.config.usableLoadFactor = 1;
      if (plan.plannedPassengers > 800 * plan.trainCars / 4) block(`capacity-${line.id}`, `${line.name} exceeds the ${800 * plan.trainCars / 4}-passenger maximum for the selected train length.`, [line]);
      if (usesSkyline && !isolated && plan.trainCars !== 4) block(`existing-train-length-${line.id}`, `${line.name} uses existing Skyline stations designed for a 78.2 m four-car train. A six-car service requires a separate upgraded corridor.`, [line]);
    } else {
      const vehicle = VEHICLE_PRESETS.find(vehicle => vehicle.id === line.vehicleId);
      line.trainCars = vehicle?.cars ?? null; line.trainLengthMeters = vehicle?.trainLengthMeters ?? null;
      line.plannedPassengers = (line.config.capacity ?? vehicle?.capacity ?? 0) * (line.config.usableLoadFactor ?? 0.7);
      checks.push({ id: `separate-stock-${line.id}`, status: 'info', message: `${line.name} keeps its selected train family on its own guideway; transfers remain available at shared stations.`, lineIds: [line.id] });
    }
    line.stationPlatformAllowances = {};
    if (line.trainLengthMeters) {
      for (const station of line.stations) {
        const existing = compatible && !isolated && String(station.id).startsWith('sky');
        const meters = existing ? SKYLINE_TRAIN_LENGTH_METERS : plan.stationPlatformMeters[station.id] ?? plan.proposedPlatformMeters;
        const reference = STATION_PLATFORM_REFERENCES[station.id];
        const atlasLengthMeters = existing ? null : reference?.atlasLengthMeters ?? null;
        const key = `${station.id}:${existing ? 'existing' : line.infrastructureFamily}`;
        if (!platforms.has(key)) platforms.set(key, { stationId: station.id, name: station.name, meters, requiredMeters: line.trainLengthMeters, existing, atlasLengthMeters, extensionMeters: atlasLengthMeters === null ? null : Math.max(0, meters - atlasLengthMeters), platformUnresolved: reference?.platformUnresolved || false, passes: meters + 1e-7 >= line.trainLengthMeters, lineIds: [] });
        const row = platforms.get(key); row.requiredMeters = Math.max(row.requiredMeters, line.trainLengthMeters); row.passes = row.meters + 1e-7 >= row.requiredMeters; row.lineIds.push(line.id);
        line.stationPlatformAllowances[station.id] = { meters, existing };
      }
      const short = [...platforms.values()].filter(row => row.lineIds.includes(line.id) && !row.passes);
      if (short.length) block(`platforms-${line.id}`, `${line.name} needs ${line.trainLengthMeters.toFixed(1)} m train accommodation; ${short.map(row => row.name).join(', ')} is shorter.`, [line]);
    }
    if (line.serviceBlocked) line.enabled = false;
  }
  // A through train uses both physical corridors: failure of its East–West
  // infrastructure also removes that train, without removing unrelated services.
  if (through && east?.serviceBlocked && north && !north.serviceBlocked) { block('through-corridor-blocked', 'Through service needs a working East–West corridor.', [north]); north.enabled = false; }
  if (sharedTrack) {
    sharedTrack.blocked = !!(east?.serviceBlocked || north?.serviceBlocked);
    sharedTrack.requestedTrainsPerHour = sharedTrack.trainsPerHour;
    if (sharedTrack.blocked) { sharedTrack.trainsPerHour = 0; sharedTrack.combinedHeadwayMinutes = null; sharedTrack.averageWaitMinutes = null; }
  }
  const extended = [...platforms.values()].filter(row => row.extensionMeters > 0);
  if (extended.length) checks.push({ id: 'atlas-platform-extensions', status: 'info', message: `${extended.length} proposed platforms extend beyond their current atlas dimensions; new station construction uses the selected platform allowances.`, lineIds: [...new Set(extended.flatMap(row => row.lineIds))] });
  const unresolved = [...platforms.values()].filter(row => row.platformUnresolved);
  if (unresolved.length) checks.push({ id: 'unresolved-platform-sites', status: 'info', message: `${unresolved.map(row => row.name).join(', ')} still needs a platform location; its entered length is reserved in this service design.`, lineIds: [...new Set(unresolved.flatMap(row => row.lineIds))] });
  const services = effective.filter(rail).map(line => ({ id: line.id, name: line.name, physicalLineIds: line.physicalLineIds, sourceLineIds: line.sourceLineIds,
    trainCars: line.trainCars, formationCostFactor: line.vehicleId === 'hitachi-honolulu' ? line.trainCars / 4 : 1, trainLengthMeters: line.trainLengthMeters, plannedPassengers: line.plannedPassengers,
    dedicatedGuideway: line.id === 'windward' || separate.has(line.id), headwayMinutes: line.config.headwayMinutes, enabled: line.enabled !== false, blocked: line.serviceBlocked, reasons: line.serviceBlockReasons,
    platformLimitMeters: [...platforms.values()].some(row => row.lineIds.includes(line.id)) ? Math.min(...[...platforms.values()].filter(row => row.lineIds.includes(line.id)).map(row => row.meters)) : null,
  }));
  return { plan, lines: effective, effectiveLines: effective, checks, platforms: [...platforms.values()], stationSizing: [...platforms.values()], services, sharedTrack,
    valid: !checks.some(check => check.status === 'blocked'),
  };
}

/** Synchronize the service departure grids at the shared Pearl Highlands merge. */
export function coordinateRailServiceDepartures(prepared, lineResults) {
  if (!prepared?.sharedTrack || prepared.sharedTrack.blocked || !prepared.sharedTrack.overlapHours) return;
  const east = lineResults.find(line => line.id === 'eastWest'), north = lineResults.find(line => line.id === 'northShore');
  if (!east?.enabled || !north?.enabled) return;
  const passage = (line, direction) => {
    const index = line.stations.findIndex(stop => stop.id === 'sky10053'), count = line.stations.length;
    const legs = direction === 'forward' ? line.legMinutes.slice(0, index) : line.legMinutes.slice(index);
    const dwells = direction === 'forward' ? Math.max(0, index - 1) : Math.max(0, count - index - 2);
    return line.operations.serviceStartHour * 60 + legs.reduce((a, b) => a + b, 0) + dwells * line.config.dwellSeconds / 60;
  };
  const mod = (a, b) => ((a % b) + b) % b;
  east.departureOffsetsMinutes = { forward: 0, reverse: 0 };
  north.departureOffsetsMinutes = Object.fromEntries(['forward', 'reverse'].map(direction => [direction,
    mod(passage(east, direction) + prepared.sharedTrack.phaseMinutes - passage(north, direction), north.config.headwayMinutes),
  ]));
}
