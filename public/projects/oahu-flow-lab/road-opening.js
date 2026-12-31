/**
 * A deliberately small, synthetic route-choice experiment for Kolekole Pass.
 * It conserves two assumed car cohorts between mapped alternatives, not an
 * islandwide OD assignment. Existing car streams are independent snapshots;
 * this experiment does not propagate queues or calibrate demand to counts.
 */
import { createRoadModel, evaluateNetwork, ROAD_LEVELS } from './island-model.js?v=5.7.0';
import { createCarFlowModel, evaluateCarFlow } from './car-flow.js?v=5.7.0';

export const ROAD_OPENING_DEFAULTS = Object.freeze({ enabled: true, diversionPct: 20, speedMph: 25, capacityPerHour: 600 });
export const ROAD_OPENING_BOUNDS = Object.freeze({ diversionPct: [0, 80], speedMph: [10, 45], capacityPerHour: [100, 2400] });
export const ROAD_OPENING_ASSUMPTIONS = Object.freeze({ centralShare: .35, townShare: .65, fullChoiceAdvantageMinutes: 10, hoursOpen: 24,
  cohortBasis: 'Smallest available synthetic directional flow along each mapped alternative; not measured through traffic or physical capacity.',
  choiceBasis: 'Assumed 35% central and 65% town cohorts; willingness scales from zero when no faster to its maximum at a ten-minute advantage.',
  corridorChangeBasis: 'Length-weighted requested directional flow change; car trips move between routes rather than disappear.',
});
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const finite = (v, fallback) => v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : fallback;
const km = (a, b) => Math.hypot((a[0] - b[0]) * 103.6, (a[1] - b[1]) * 111.2);
const length = path => path.slice(1).reduce((sum, p, i) => sum + km(path[i], p), 0);
const key = (roadIndex, direction) => `${roadIndex}:${direction}`;

export function normalizeRoadOpening(input = {}) {
  input ??= {};
  const output = { enabled: input.enabled === undefined ? true : Boolean(input.enabled) };
  for (const [name, bounds] of Object.entries(ROAD_OPENING_BOUNDS)) output[name] = clamp(finite(input[name], ROAD_OPENING_DEFAULTS[name]), ...bounds);
  return output;
}

/** Geometry is the supplied HOLIS-based three-feature route bundle. */
export function prepareRoadOpening(roadModel, flowModel, geometry) {
  const features = geometry?.features ?? [];
  const byName = Object.fromEntries(features.map(feature => [feature.id, feature]));
  const byId = new Map(roadModel.roads.map((road, index) => [String(road.sourceSegmentId ?? road.id), index]));
  function route(feature, reverse = false) {
    const segments = feature?.properties?.[reverse ? 'reverseSegments' : 'segments'] ?? [];
    return segments.map(segment => {
      const roadIndex = byId.get(String(segment.id));
      const road = roadModel.roads[roadIndex];
      const coordinates = segment.coordinates;
      const source = road?.lines?.[0];
      const direction = source && km(coordinates[0], source[0]) <= km(coordinates[0], source.at(-1)) ? 1 : -1;
      return { roadIndex, direction, coordinates, km: length(coordinates), sourceId: segment.id };
    });
  }
  const routes = Object.fromEntries(['mountain', 'coastal', 'kunia'].map(name => [name, {
    forward: route(byName[name]), reverse: route(byName[name], true),
  }]));
  const routeRoadIndices = [...new Set(Object.values(routes).flatMap(pair => [...pair.forward, ...pair.reverse]).map(s => s.roadIndex).filter(Number.isInteger))];
  const subsetIndex = new Map(routeRoadIndices.map((index, subset) => [index, subset]));
  const subsetRoadModel = { ...roadModel, roads: routeRoadIndices.map(index => roadModel.roads[index]) };
  const subsetFlowModel = { ...flowModel, streams: flowModel.streams.filter(stream => subsetIndex.has(stream.roadIndex)).map(stream => ({ ...stream, roadIndex: subsetIndex.get(stream.roadIndex) })) };
  // Only newly modeled parts receive added streams. Existing public portions
  // retain their original traffic, with the diverted cohort added to it.
  const missing = routes.mountain.forward.filter(s => !roadModel.roads[s.roadIndex]?.modeled);
  const privateFeatures = missing.map((segment, index) => ({ type: 'Feature', id: `kolekole-open-${segment.sourceId}-${index}`,
    properties: { name: 'Kolekole conceptual public opening', highway: 'secondary', oneway: 'no' },
    geometry: { type: 'LineString', coordinates: segment.coordinates } }));
  const openedRoadModel = createRoadModel(privateFeatures);
  const openedFlowModel = createCarFlowModel(openedRoadModel);
  const context = { roadModel, flowModel, routes, routeRoadIndices, subsetIndex, subsetRoadModel, subsetFlowModel, openedRoadModel, openedFlowModel,
    routeKm: routes.mountain.forward.reduce((sum, segment) => sum + segment.km, 0),
    ready: ['mountain', 'coastal', 'kunia'].every(name => routes[name].forward.length && routes[name].reverse.length) };
  return context;
}

function streamDemand(cars) {
  const demands = new Map();
  for (const stream of cars.streams) demands.set(key(stream.roadIndex, stream.direction), (demands.get(key(stream.roadIndex, stream.direction)) ?? 0) + stream.demandedCarsPerHour);
  return demands;
}
function routeDemand(route, demands) {
  const values = route.map(s => demands.get(key(s.roadIndex, s.direction))).filter(value => Number.isFinite(value));
  return values.length ? Math.min(...values) : 0;
}
function routeMinutes(route, roads, fallbackSpeed = 25) {
  return route.reduce((sum, segment) => sum + segment.km / (Math.max(1, roads.segments[segment.roadIndex]?.speed ?? fallbackSpeed) * 1.609344) * 60, 0);
}
function addRoute(delta, route, flow) {
  for (const segment of route) {
    const id = key(segment.roadIndex, segment.direction);
    delta.set(id, (delta.get(id) ?? 0) + flow);
  }
}
function corridorChangePct(pair, demands, delta) {
  // A length-weighted change in requested directional flow, not the fraction
  // of all island trips removed. Count shared directional segments once.
  const weights = new Map();
  for (const segment of [...pair.forward, ...pair.reverse]) weights.set(key(segment.roadIndex, segment.direction), segment.km);
  let base = 0, change = 0;
  for (const [id, lengthKm] of weights) {
    if (!demands.has(id)) continue;
    base += demands.get(id) * lengthKm;
    change += (delta.get(id) ?? 0) * lengthKm;
  }
  return base > 0 ? change / base * 100 : 0;
}
function calculate(context, config, roads, cars) {
  const demands = streamDemand(cars), { routes } = context;
  const privateKm = context.openedRoadModel.roads.reduce((sum, road) => sum + road.km, 0);
  const publicMinutes = routeMinutes(routes.mountain.forward.filter(s => context.roadModel.roads[s.roadIndex]?.modeled), roads);
  const mountainTime = flow => privateKm / (config.speedMph * 1.609344) * 60 * (1 + .45 * (flow / config.capacityPerHour) ** 4) + publicMinutes;
  const demandDelta = new Map();
  const directional = [
    { name: 'eastbound', coast: routes.coastal.forward, kuniaTown: routes.kunia.forward, kuniaCentral: routes.kunia.reverse, mountain: routes.mountain.forward },
    { name: 'westbound', coast: routes.coastal.reverse, kuniaTown: routes.kunia.reverse, kuniaCentral: routes.kunia.forward, mountain: routes.mountain.reverse },
  ].map(direction => {
    const coastFlow = routeDemand(direction.coast, demands);
    const centralBase = Math.min(coastFlow * ROAD_OPENING_ASSUMPTIONS.centralShare, routeDemand(direction.kuniaCentral, demands));
    const townBase = coastFlow * ROAD_OPENING_ASSUMPTIONS.townShare;
    const coastalMinutes = routeMinutes(direction.coast, roads);
    return { ...direction, centralBase, townBase, coastalMinutes,
      kuniaTownMinutes: routeMinutes(direction.kuniaTown, roads), kuniaCentralMinutes: routeMinutes(direction.kuniaCentral, roads) };
  });
  const willingness = config.enabled ? config.diversionPct / 100 : 0;
  const advantage = (oldTime, newTime) => clamp((oldTime - newTime) / ROAD_OPENING_ASSUMPTIONS.fullChoiceAdvantageMinutes, 0, 1);
  function choices(flow) {
    const minutes = mountainTime(flow);
    return directional.map(d => ({ central: d.centralBase * willingness * advantage(d.coastalMinutes + d.kuniaCentralMinutes, minutes),
      town: d.townBase * willingness * advantage(d.coastalMinutes, minutes + d.kuniaTownMinutes) }));
  }
  const totalChoice = flow => Math.min(config.capacityPerHour, choices(flow).reduce((sum, d) => sum + d.central + d.town, 0));
  // More users can slow the pass and reduce its attraction. The response is
  // monotone, so bisection gives a deterministic fixed point instead of using
  // free-flow travel time for a capacity-constrained road.
  let low = 0, high = config.capacityPerHour;
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (totalChoice(mid) > mid) low = mid; else high = mid;
  }
  const selected = choices((low + high) / 2);
  const requested = selected.reduce((sum, d) => sum + d.central + d.town, 0);
  const capacityScale = requested > 0 ? Math.min(1, config.capacityPerHour / requested) : 1;
  const diverted = Math.min(requested, config.capacityPerHour);
  const mountainMinutes = mountainTime(diverted);
  const totals = { central: 0, town: 0, cohort: 0 };
  for (const [index, d] of directional.entries()) {
    d.central = selected[index].central * capacityScale;
    d.town = selected[index].town * capacityScale;
    d.diverted = d.central + d.town;
    d.alternatives = { coastalTown: d.coastalMinutes, mountainTown: mountainMinutes + d.kuniaTownMinutes,
      coastalCentral: d.coastalMinutes + d.kuniaCentralMinutes, mountainCentral: mountainMinutes };
    addRoute(demandDelta, d.coast, -d.diverted);
    addRoute(demandDelta, d.kuniaCentral, -d.central);
    addRoute(demandDelta, d.kuniaTown, d.town);
    addRoute(demandDelta, d.mountain, d.diverted);
    totals.central += d.central; totals.town += d.town; totals.cohort += d.centralBase + d.townBase;
  }
  const alternatives = Object.fromEntries(Object.keys(directional[0].alternatives).map(name => [name, (directional[0].alternatives[name] + directional[1].alternatives[name]) / 2]));
  return { demandDelta, directional, summary: {
    enabled: config.enabled, available: context.ready, divertedCarsPerHour: diverted, centralCarsPerHour: totals.central, townCarsPerHour: totals.town,
    capacityPerHour: config.capacityPerHour, capacityUtilizationPct: 100 * diverted / config.capacityPerHour,
    requestedDiversionCarsPerHour: requested, capacityLimitedCarsPerHour: Math.max(0, requested - diverted),
    routeKm: context.routeKm, routeMinutes: mountainMinutes, freeFlowRouteMinutes: mountainTime(0), alternativeMinutes: alternatives,
    coastalChangePct: corridorChangePct(routes.coastal, demands, demandDelta),
    centralChangePct: corridorChangePct(routes.kunia, demands, demandDelta),
    cohort: { beforeCarsPerHour: totals.cohort, retainedOldRouteCarsPerHour: totals.cohort - diverted,
      movedToMountainCarsPerHour: diverted, afterCarsPerHour: totals.cohort },
    assumptions: ROAD_OPENING_ASSUMPTIONS,
  } };
}

const dailyCache = new WeakMap();
function dailyProfile(context, config, result, proximity, reductionAt, proximityByHour, dayType) {
  const signature = JSON.stringify([dayType, config, Array.from({ length: 24 }, (_, hour) => context.routeRoadIndices.map(index => finite((proximityByHour?.[hour] ?? proximity)[index], 0)))]);
  const cached = dailyCache.get(context);
  if (cached?.signature === signature && cached.result === result) return cached.hourly;
  const hourly = Array.from({ length: 24 }, (_, hour) => {
    const share = reductionAt(hour, result);
    const factors = context.routeRoadIndices.map(index => 1 - share * clamp(finite((proximityByHour?.[hour] ?? proximity)[index], 0), 0, 1));
    const input = { hour, demand: 100, dayType, lanePlan:result?.lanePlan, occupancy:result?.config?.carOccupancy, markerWeight: 50, demandFactors: factors };
    const roads = evaluateNetwork(context.subsetRoadModel, input);
    const flows = { ...context.subsetFlowModel, streams: context.subsetFlowModel.streams.map(stream => ({ ...stream, peakDirectionalFlow: stream.peakDirectionalFlow * factors[stream.roadIndex] })) };
    const cars = evaluateCarFlow(flows, roads, input);
    // Restore source indices for route lookup; geometry is precomputed once.
    const fullRoads = { segments: [] };
    for (const [local, global] of context.routeRoadIndices.entries()) fullRoads.segments[global] = roads.segments[local];
    const fullCars = { streams: cars.streams.map(stream => ({ ...stream, roadIndex: context.routeRoadIndices[stream.roadIndex] })) };
    return { hour, ...calculate(context, config, fullRoads, fullCars).summary };
  });
  dailyCache.set(context, { signature, result, hourly });
  return hourly;
}

/**
 * Adds only the conserved cohort's route deltas to a transit-adjusted snapshot.
 * Unknown roads elsewhere remain unknown. Capacity is a combined two-way cap;
 * demand exceeding it stays on the old route rather than disappearing.
 */
export function applyRoadOpening({ context, roadOpening, roadModel, flowModel, roads, cars, input,
  transitDemandFactors, result, proximity = [], reductionAt, proximityByHour }) {
  const config = normalizeRoadOpening(roadOpening);
  if (!context?.ready) return { roads, cars, roadModel, roadOpening: { ...config, available: false, divertedCarsPerHour: 0, dailyDivertedCars: 0, hourly: [] } };
  const current = calculate(context, config, roads, cars);
  const hourly = dailyProfile(context, config, result, proximity, reductionAt, proximityByHour,input.dayType);
  const summary = { ...current.summary, hourly, dailyDivertedCars: hourly.reduce((sum, sample) => sum + sample.divertedCarsPerHour, 0) };
  if (!config.enabled || !current.summary.divertedCarsPerHour) return { roads, cars, roadModel, roadOpening: summary };
  const demands = streamDemand(cars), baseByRoad = [], nextByRoad = [];
  const adjusted = flowModel.streams.map(stream => {
    const id = key(stream.roadIndex, stream.direction), original = demands.get(id) ?? 0;
    const desired = Math.max(0, original + (current.demandDelta.get(id) ?? 0));
    const ratio = original > 0 ? desired / original : 1;
    baseByRoad[stream.roadIndex] = (baseByRoad[stream.roadIndex] ?? 0) + original;
    nextByRoad[stream.roadIndex] = (nextByRoad[stream.roadIndex] ?? 0) + desired;
    return { ...stream, peakDirectionalFlow: stream.peakDirectionalFlow * transitDemandFactors[stream.roadIndex] * ratio };
  });
  const factors = roadModel.roads.map((_, index) => transitDemandFactors[index] * (baseByRoad[index] > 0 ? nextByRoad[index] / baseByRoad[index] : 1));
  const adjustedRoads = evaluateNetwork(roadModel, { ...input, demandFactors: factors });
  const ratio = 1 / (1 + .45 * (summary.divertedCarsPerHour / config.capacityPerHour) ** 4);
  const level = ratio >= .8 ? 'free' : ratio >= .55 ? 'slow' : ratio >= .3 ? 'heavy' : 'severe';
  const openingSegments = context.openedRoadModel.roads.map(road => ({ id: road.id, ratio, speed: config.speedMph * ratio,
    referenceSpeed: config.speedMph, level, label: ROAD_LEVELS[level].label, direction: 'both',
    directionBasis: 'Conceptual two-way public opening', scenarioApplied: true, effectWeight: 1 }));
  const unitModel = { ...context.openedFlowModel, streams: context.openedFlowModel.streams.map(stream => ({ ...stream, peakDirectionalFlow: 1 })) };
  const unitCars = evaluateCarFlow(unitModel, { segments: openingSegments }, input);
  const directionalFlow = [current.directional[0].diverted, current.directional[1].diverted];
  const unitById = new Map(unitCars.streams.map(stream => [stream.id, stream.demandedCarsPerHour]));
  const appendedStreams = unitModel.streams.map(stream => ({ ...stream, roadIndex: roadModel.roads.length + stream.roadIndex,
    peakDirectionalFlow: directionalFlow[stream.direction === 1 ? 0 : 1] / unitById.get(stream.id) }));
  const combinedRoadModel = { ...roadModel, roads: [...roadModel.roads, ...context.openedRoadModel.roads] };
  const combinedRoads = { segments: [...adjustedRoads.segments, ...openingSegments], summary: { ...adjustedRoads.summary } };
  for (const [index, segment] of openingSegments.entries()) {
    const km = context.openedRoadModel.roads[index].km;
    combinedRoads.summary.modeledCount++; combinedRoads.summary.modeledKm += km; combinedRoads.summary.totalKm += km;
    combinedRoads.summary[`${segment.level}Km`] += km;
    if (segment.level !== 'free') combinedRoads.summary.congestedKm += km;
  }
  const combinedFlowModel = { streams: [...adjusted, ...appendedStreams], metadata: { ...flowModel.metadata,
    modeledRoadCount: flowModel.metadata.modeledRoadCount + context.openedFlowModel.metadata.modeledRoadCount,
    modeledKm: flowModel.metadata.modeledKm + context.openedFlowModel.metadata.modeledKm } };
  const combinedCars = evaluateCarFlow(combinedFlowModel, combinedRoads, input);
  // Road-layer indices stay the source inventory; the car layer can directly
  // render appended route streams without reclassifying military roads.
  return { roads: { ...adjustedRoads }, cars: combinedCars, roadModel: combinedRoadModel,
    summaryRoads: combinedRoads, roadOpening: summary };
}
