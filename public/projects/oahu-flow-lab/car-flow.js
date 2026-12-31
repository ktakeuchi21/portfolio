/**
 * Representative traffic dots on mapped roads.
 *
 * This module adds synthetic segment-local occupancy and motion, not measured
 * counts, trips, a routing assignment or a network simulation. q = k × v is
 * enforced for each direction: flow (cars/hour) = density (cars/km) × km/hour.
 */

export const CAR_FLOW_METHODOLOGY = Object.freeze([
  "Each moving dot represents the selected number of cars occupying a road segment.",
  "Whole dots are allocated from each road stream’s occupancy. A stable road-identity hash distributes rounding across roads, balanced to the islandwide total. Aggregate rounding differs from unrounded occupancy by at most half a dot. Small segments can have no dot at coarse settings. Dot weight changes display detail while demand and speed stay fixed.",
  "Peak directional car-flow inputs by road class are freeway 3,600, ramp 800, highway 1,600, major arterial 1,100, minor arterial 700, collector 350 and local 130 cars/hour. Time, weekday/weekend, direction, geography and demand profiles scale these inputs.",
  "Density equals requested directional flow divided by speed, bounded by storage. Storage uses 120 cars/km per lane; lane inputs per direction are freeway 3, highway/major arterial 2, and other supported classes 1. Displayed flow equals bounded density × speed; excess requested flow does not carry to the next snapshot.",
  "Weekday morning demand favors directions toward Honolulu; evening demand favors the reverse. Weekend demand follows a midday profile. Source one-way directions are honored; explicit two-way roads have two streams. Unknown directions and roads without a congestion estimate have no car-flow estimate.",
  "Cars follow each source road polyline and fade when recycling at segment endpoints. Multipart road components stay separate. Motion follows the shared playback clock, with road demand refreshed for each traffic snapshot.",
]);

export const CAR_FLOW_ASSUMPTIONS = Object.freeze({
  motorway: Object.freeze({ peakDirectionalFlow: 3600, lanesPerDirection: 3 }),
  motorway_link: Object.freeze({ peakDirectionalFlow: 800, lanesPerDirection: 1 }),
  trunk: Object.freeze({ peakDirectionalFlow: 1600, lanesPerDirection: 2 }),
  primary: Object.freeze({ peakDirectionalFlow: 1100, lanesPerDirection: 2 }),
  secondary: Object.freeze({ peakDirectionalFlow: 700, lanesPerDirection: 1 }),
  tertiary: Object.freeze({ peakDirectionalFlow: 350, lanesPerDirection: 1 }),
  residential: Object.freeze({ peakDirectionalFlow: 130, lanesPerDirection: 1 }),
});
const HONOLULU = [-157.858, 21.307];
const KM_LON = 103.6, KM_LAT = 111.2, MPH_TO_KPH = 1.609344;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const finite = (v, fallback) => v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : fallback;
const bell = (h, center, width) => Math.exp(-0.5 * ((h - center) / width) ** 2);
const modulo = (v, modulus) => ((v % modulus) + modulus) % modulus;
const distance = (a, b) => Math.hypot((b[0] - a[0]) * KM_LON, (b[1] - a[1]) * KM_LAT);
function phaseOffset(id) {
  // A fixed per-stream origin prevents unrelated upstream density changes
  // from sliding every packet along this line between clock snapshots.
  let hash = 2166136261;
  for (const char of String(id)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) / 4294967296;
}

function sourceDirections(oneway) {
  if ([1, '1', 'yes'].includes(oneway)) return [1];
  if ([2, '2', '-1'].includes(oneway)) return [-1];
  if ([0, '0', 'no'].includes(oneway)) return [1, -1];
  return [];
}
function orientation(line, center, direction) {
  const dx = (line.at(-1)[0] - line[0][0]) * KM_LON * direction;
  const dy = (line.at(-1)[1] - line[0][1]) * KM_LAT * direction;
  const tx = (HONOLULU[0] - center[0]) * KM_LON;
  const ty = (HONOLULU[1] - center[1]) * KM_LAT;
  const denominator = Math.hypot(dx, dy) * Math.hypot(tx, ty);
  return denominator > 1e-8 ? (clamp((dx * tx + dy * ty) / denominator, -1, 1) + 1) / 2 : 0.5;
}

/** Precompute geometry once. Input is createRoadModel()'s result. */
export function createCarFlowModel(roadModel) {
  const streams = [];
  let modeledRoadCount = 0, modeledKm = 0, excludedDirectionRoads = 0;
  for (let roadIndex = 0; roadIndex < (roadModel?.roads?.length ?? 0); roadIndex++) {
    const road = roadModel.roads[roadIndex];
    const assumption = CAR_FLOW_ASSUMPTIONS[road.roadClass];
    if (!road.modeled || !assumption) continue;
    const directions = sourceDirections(road.feature?.properties?.oneway);
    if (!directions.length) { excludedDirectionRoads++; continue; }
    let roadKm = 0;
    for (let part = 0; part < road.lines.length; part++) {
      const line = road.lines[part];
      const cumulativeKm = [0];
      for (let i = 1; i < line.length; i++) cumulativeKm.push(cumulativeKm[i - 1] + distance(line[i - 1], line[i]));
      const lengthKm = cumulativeKm.at(-1);
      if (!(lengthKm > 0)) continue;
      roadKm += lengthKm;
      for (const direction of directions) streams.push({
        id: `${road.id}:${part}:${direction}`,
        phaseOffset: phaseOffset(`${road.id}:${part}:${direction}`),
        // Rounding must not favor dots near the start of a road, where the
        // renderer fades endpoint recycling. Keep its hash separate from phase.
        allocationOffset: phaseOffset(`allocation:${road.id}:${part}:${direction}`),
        roadIndex, line, cumulativeKm, lengthKm, direction,
        towardHonolulu: road.laneLink
          ? Number((road.laneLink.sign ?? road.laneLink.forward * direction) > 0)
          : orientation(line, road.center, direction),
        peakDirectionalFlow: assumption.peakDirectionalFlow,
        jamDensityCarsPerKm: assumption.lanesPerDirection * 120,
        urban: clamp(finite(road.urban, 0), 0, 1),
        leisure: clamp(finite(road.leisure, 0), 0, 1),
      });
    }
    if (roadKm > 0) { modeledRoadCount++; modeledKm += roadKm; }
  }
  return { streams, metadata: { kind: 'synthetic-segment-car-flow', modeledRoadCount, modeledKm, excludedDirectionRoads, methodology: CAR_FLOW_METHODOLOGY } };
}

function timeFactor(stream, hour, weekend) {
  if (weekend) return 0.06 + (0.64 + 0.18 * stream.leisure) * bell(hour, 13, 3.5) + 0.16 * bell(hour, 18, 2.2);
  const am = 0.88 * bell(hour, 7.5, 1.4) * (0.3 + 0.7 * stream.towardHonolulu);
  const pm = 0.88 * bell(hour, 17, 1.9) * (0.3 + 0.7 * (1 - stream.towardHonolulu));
  return 0.06 + 0.22 * bell(hour, 12, 3) + am + pm;
}

/**
 * roadSnapshot is evaluateNetwork()'s result; inputs use its hour/dayType/demand.
 * Every returned marker has {streamIndex,phase}, where phase is [0,1) along
 * the original source coordinates, regardless of forward/reverse direction.
 * Streams include {line,cumulativeKm,lengthKm,speedKph,congestionLevel,direction,roadIndex}.
 */
export function evaluateCarFlow(model, roadSnapshot, input = {}) {
  const hour = clamp(finite(input.hour, 7.5), 0, 23.999);
  const weekend = ['weekend', 'saturday', 'sunday'].includes(input.dayType);
  const demand = clamp(finite(input.demand, 100), 0, 250) / 100;
  const markerWeight = [1, 5, 20, 50].includes(Number(input.markerWeight)) ? Number(input.markerWeight) : 5;
  const streams = [];
  let carsOnRoad = 0;
  for (const source of model?.streams ?? []) {
    const segment = roadSnapshot?.segments?.[source.roadIndex];
    const road = segment?.directions?.[source.direction] ?? segment;
    if (!road || road.speed == null || !Number.isFinite(road.speed) || road.speed < 0 || road.level === 'unknown') continue;
    const speedKph = road.speed * MPH_TO_KPH;
    const requested = source.peakDirectionalFlow * timeFactor(source, hour, weekend) * (0.5 + 0.5 * source.urban) * demand;
    const density = requested === 0 ? 0 : Math.min(source.jamDensityCarsPerKm, speedKph > 0 ? requested / speedKph : source.jamDensityCarsPerKm);
    const cars = density * source.lengthKm;
    streams.push({ ...source, speedKph, congestionLevel: road.level, demandedCarsPerHour: requested, densityCarsPerKm: density, flowCarsPerHour: density * speedKph, cars });
    carsOnRoad += cars;
  }
  // Give every stream its whole packets, then balance the remaining packets
  // around stable per-stream hash thresholds. This approximately spreads
  // fractional occupancy across small roads instead of only selecting the
  // largest fractions. The island total stays within half a packet without
  // shifting a cumulative sampling grid across unrelated roads when one
  // stream changes. Each stream receives its floor or ceiling packet count.
  const allocations = streams.map((stream, index) => {
    const exact = stream.cars / markerWeight, count = Math.floor(exact);
    return { index, count, remainder: exact - count, allocationOffset: stream.allocationOffset, id: stream.id };
  });
  const wholePackets = allocations.reduce((sum, entry) => sum + entry.count, 0);
  const remainingPackets = Math.max(0, Math.round(carsOnRoad / markerWeight) - wholePackets);
  const ranked = allocations.filter(entry => entry.remainder > 0).sort((a, b) =>
    (b.remainder - b.allocationOffset) - (a.remainder - a.allocationOffset) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (let index = 0; index < remainingPackets; index++) ranked[index].count++;
  const markers = [];
  for (let streamIndex = 0; streamIndex < streams.length; streamIndex++) {
    const stream = streams[streamIndex];
    const packetCount = allocations[streamIndex].count;
    // Local positions depend on this stream's identity and count, never
    // preceding occupancy. The renderer retains surviving phases over time.
    for (let packetIndex = 0; packetIndex < packetCount; packetIndex++) {
      markers.push({ streamIndex, phase: (packetIndex + stream.phaseOffset) / packetCount });
    }
  }
  return { streams, markers, markerWeight, summary: {
    carsOnRoad, representedCars: markers.length * markerWeight,
    markerCount: markers.length, markerWeight,
    modeledRoadCount: model.metadata.modeledRoadCount,
    modeledKm: model.metadata.modeledKm,
    excludedDirectionRoads: model.metadata.excludedDirectionRoads,
  } };
}

/** Position a packet on its actual line; wraps only inside this one component. */
export function carPosition(stream, phase, motionHours = 0) {
  if (!stream || !(stream.lengthKm > 0) || !stream.line?.length) return null;
  const km = modulo(finite(phase, 0) * stream.lengthKm + finite(motionHours, 0) * stream.speedKph * stream.direction, stream.lengthKm);
  const cumulative = stream.cumulativeKm;
  let low = 0, high = cumulative.length - 1;
  while (low + 1 < high) {
    const middle = (low + high) >> 1;
    if (cumulative[middle] <= km) low = middle; else high = middle;
  }
  const a = stream.line[low], b = stream.line[high];
  const span = cumulative[high] - cumulative[low];
  const t = span > 0 ? (km - cumulative[low]) / span : 0;
  const bearing = modulo(Math.atan2((b[0] - a[0]) * KM_LON * stream.direction, (b[1] - a[1]) * KM_LAT * stream.direction) * 180 / Math.PI, 360);
  return { lon: a[0] + (b[0] - a[0]) * t, lat: a[1] + (b[1] - a[1]) * t, bearing };
}
