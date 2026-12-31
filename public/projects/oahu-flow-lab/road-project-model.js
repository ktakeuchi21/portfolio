/**
 * Conserved, synthetic route-choice experiments for optional road connections.
 * Each cohort moves from a mapped alternative onto a new connection and its
 * receiving roads. Shared source-road demand is a joint budget: overlapping
 * projects cannot each claim all of the same illustrative cars. This remains
 * a sensitivity model, not islandwide assignment, queueing or evacuation work.
 */
import { createRoadModel, evaluateNetwork, ROAD_LEVELS } from './island-model.js?v=5.7.0';
import { createCarFlowModel, evaluateCarFlow } from './car-flow.js?v=5.7.0';
import { ROAD_PROJECTS } from './road-projects.js?v=3.16.0';

export const ROAD_PROJECT_BOUNDS = Object.freeze({ diversionPct: [0, 80], speedMph: [10, 60], capacityPerHour: [50, 3600] });
export const ROAD_PROJECT_ASSUMPTIONS = Object.freeze({
  cohortBasis: 'Smallest available directional flow along the mapped alternative.',
  choiceBasis: 'Willingness grows from zero when no faster to its selected maximum at a ten-minute advantage. Each connection is limited by its combined directional capacity.',
  overlapBasis: 'Projects compete simultaneously for the same original directional road-flow budget. Overlapping withdrawals are reduced proportionally; newly diverted cars are never diverted again.',
  receivingBasis: 'Cars are added to mapped receiving roads as well as the new connection. Receiving-road speed changes are displayed but not iterated into a full traffic assignment.',
  coverageBasis: 'Existing-route times assume 25 mph on roads without a speed estimate. Unknown roads keep unknown coverage and receive no invented traffic dots; corridor-flow changes describe only modeled directional streams.',
  emergencyBasis: 'Emergency access uses typical-weekday demand. Hazard conditions, blocked roads and evacuation demand are excluded.',
  dailyBasis: 'Daily totals sum 24 hourly flow snapshots. Route diversions conserve the assumed car cohort; they are not car trips removed from the island.',
});
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const finite = (v, fallback) => v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : fallback;
const km = (a, b) => Math.hypot((a[0] - b[0]) * 103.6, (a[1] - b[1]) * 111.2);
const length = path => (path ?? []).slice(1).reduce((sum, p, i) => sum + km(path[i], p), 0);
const key = (index, direction) => `${index}:${direction}`;
const routeKeys = route => [...new Set(route.filter(s => Number.isInteger(s.roadIndex)).map(s => key(s.roadIndex, s.direction)))];

export function normalizeRoadProjects(input = {}) {
  input = input && typeof input === 'object' ? input : {};
  return Object.fromEntries(ROAD_PROJECTS.map(project => {
    const defaults = { enabled: false, diversionPct: 20, speedMph: 25, capacityPerHour: 600, accessMode: 'daily', ...project.defaults };
    // Only the current catalog is eligible; retired proposals in old saves
    // cannot restore a public opening or contribute traffic benefits.
    const supplied = input[project.id] ?? {};
    const config = { enabled: project.baseline ? false : supplied.enabled === undefined ? Boolean(defaults.enabled) : Boolean(supplied.enabled),
      accessMode: ['daily', 'emergency'].includes(supplied.accessMode) ? supplied.accessMode : defaults.accessMode };
    for (const [name, bounds] of Object.entries(ROAD_PROJECT_BOUNDS)) config[name] = clamp(finite(supplied[name], defaults[name]), ...(project.bounds?.[name] ?? bounds));
    return [project.id, config];
  }));
}

function streamDemand(cars) {
  const demands = new Map();
  for (const stream of cars.streams) {
    const id = key(stream.roadIndex, stream.direction);
    demands.set(id, (demands.get(id) ?? 0) + stream.demandedCarsPerHour);
  }
  return demands;
}
function routeDemand(route, demands) {
  const values = routeKeys(route).map(id => demands.get(id)).filter(Number.isFinite);
  return values.length ? Math.min(...values) : 0;
}
function routeMinutes(route, roads, fallbackSpeed = 25) {
  return route.reduce((sum, segment) => sum + segment.km / (Math.max(1, roads.segments[segment.roadIndex]?.speed ?? fallbackSpeed) * 1.609344) * 60, 0);
}
function addRoute(delta, route, value) {
  for (const id of routeKeys(route)) delta.set(id, (delta.get(id) ?? 0) + value);
}
function routeChangePct(route, demands, delta) {
  const weights = new Map(route.map(s => [key(s.roadIndex, s.direction), s.km]));
  let base = 0, change = 0;
  for (const [id, weight] of weights) {
    if (!demands.has(id)) continue;
    base += demands.get(id) * weight;
    change += (delta.get(id) ?? 0) * weight;
  }
  return base > 0 ? change / base * 100 : route.length ? null : 0;
}

function unmodeledKm(route, roads) {
  const segments = new Map(route.map(segment => [String(segment.sourceId ?? segment.roadIndex), segment]));
  return [...segments.values()].reduce((sum, segment) => sum + (roads.segments[segment.roadIndex]?.speed == null ? segment.km : 0), 0);
}

/** Prepare geometry once; supplied paths and source IDs are preserved. */
export function prepareRoadProjects(roadModel, flowModel, geometry) {
  const byId = new Map(roadModel.roads.map((road, index) => [String(road.sourceSegmentId ?? road.id), index]));
  const features = geometry?.features ?? [];
  const featureFor = (id, role) => features.find(feature => feature.properties?.projectId === id && feature.properties?.role === role);
  function mappedRoute(feature, reverse = false) {
    return (feature?.properties?.[reverse ? 'reverseSegments' : 'segments'] ?? []).map(segment => {
      const roadIndex = byId.get(String(segment.id));
      const coordinates = segment.coordinates ?? [];
      const source = roadModel.roads[roadIndex]?.lines?.[0];
      const direction = source?.length && coordinates.length && km(coordinates[0], source[0]) <= km(coordinates[0], source.at(-1)) ? 1 : -1;
      return { roadIndex, direction, coordinates, km: length(coordinates), sourceId: segment.id };
    }).filter(segment => segment.coordinates.length >= 2);
  }
  function openedModel(id, paths, oneWay = false) {
    const roads = createRoadModel(paths.filter(path => length(path) > 0).map((coordinates, index) => ({
      type: 'Feature', id: `road-project-${id}-${index}`,
      properties: { name: `Proposed ${id} connection`, highway: 'secondary', oneway: oneWay ? 'yes' : 'no' },
      geometry: { type: 'LineString', coordinates },
    })));
    return { openedRoadModel: roads, openedFlowModel: createCarFlowModel(roads), openedKm: roads.roads.reduce((sum, road) => sum + road.km, 0) };
  }
  const projects = ROAD_PROJECTS.map(project => {
    if (project.baseline) return { ...project, ready: true, cohorts: [], routeKm: 0, ...openedModel(project.id, []) };
    const fresh = featureFor(project.id, 'new'), baseline = featureFor(project.id, 'baseline'), receiving = featureFor(project.id, 'receiving');
    const oneWay = Boolean(project.oneWay || fresh?.properties?.oneWay);
    const coordinates = fresh?.geometry?.coordinates ?? [];
    const cohorts = (oneWay ? [false] : [false, true]).map(reverse => ({
      name: reverse ? 'reverse' : 'forward', direction: reverse ? -1 : 1,
      source: mappedRoute(baseline, reverse), receiving: mappedRoute(receiving, reverse), cohortShare: 1,
    }));
    const ready = coordinates.length >= 2 && cohorts.every(cohort => cohort.source.some(segment => roadModel.roads[segment.roadIndex]?.modeled));
    return { ...project, ready, cohorts, routeKm: length(coordinates), ...openedModel(project.id, [coordinates], oneWay) };
  });
  const routeRoadIndices = [...new Set(projects.flatMap(project => project.cohorts.flatMap(cohort => [...cohort.source, ...cohort.receiving]))
    .map(segment => segment.roadIndex).filter(Number.isInteger))];
  const subsetIndex = new Map(routeRoadIndices.map((index, local) => [index, local]));
  return { roadModel, flowModel, projects, routeRoadIndices,
    subsetRoadModel: { ...roadModel, roads: routeRoadIndices.map(index => roadModel.roads[index]) },
    subsetFlowModel: { ...flowModel, streams: flowModel.streams.filter(stream => subsetIndex.has(stream.roadIndex))
      .map(stream => ({ ...stream, roadIndex: subsetIndex.get(stream.roadIndex) })) },
  };
}

function calculate(context, configs, roads, cars) {
  const demands = streamDemand(cars);
  const candidates = context.projects.map(project => {
    const config = configs[project.id];
    const cohorts = project.cohorts.map(cohort => ({ ...cohort,
      base: Math.min(routeDemand(cohort.source, demands), routeDemand(cohort.cohortRoute ?? cohort.source, demands) * cohort.cohortShare),
      oldMinutes: routeMinutes(cohort.source, roads), receivingMinutes: routeMinutes(cohort.receiving, roads),
    }));
    const openingMinutes = flow => project.openedKm / (config.speedMph * 1.609344) * 60 * (1 + .45 * (flow / config.capacityPerHour) ** 4);
    const choose = flow => cohorts.map(cohort => project.ready && config.enabled && !project.baseline
      ? cohort.base * config.diversionPct / 100 * clamp((cohort.oldMinutes - cohort.receivingMinutes - openingMinutes(flow)) / 10, 0, 1) : 0);
    const totalChoice = flow => Math.min(config.capacityPerHour, choose(flow).reduce((sum, value) => sum + value, 0));
    // A project's independent fixed point bounds its request before the joint
    // source budget. Competition can reduce this choice, never reroute cars a
    // second time or recruit fresh demand from other proposals' receiving roads.
    let low = 0, high = config.capacityPerHour;
    for (let iteration = 0; iteration < 40; iteration++) {
      const mid = (low + high) / 2;
      if (totalChoice(mid) > mid) low = mid; else high = mid;
    }
    const choices = choose((low + high) / 2), requested = choices.reduce((sum, value) => sum + value, 0);
    const scale = requested > 0 ? Math.min(1, config.capacityPerHour / requested) : 1;
    return { project, config, openingMinutes, requested, cohorts: cohorts.map((cohort, index) => ({ ...cohort, requested: choices[index] * scale })) };
  });
  const withdrawals = new Map();
  for (const candidate of candidates) for (const cohort of candidate.cohorts) addRoute(withdrawals, cohort.source, cohort.requested);
  const demandDelta = new Map();
  const projects = candidates.map(candidate => {
    const { project, config, cohorts } = candidate;
    let diverted = 0, base = 0, oldWeighted = 0, newWeighted = 0;
    const directional = { forward: 0, reverse: 0 };
    for (const cohort of cohorts) {
      const scales = routeKeys(cohort.source).filter(id => demands.has(id)).map(id => (demands.get(id) ?? 0) / Math.max(1e-12, withdrawals.get(id) ?? 0));
      cohort.diverted = cohort.requested * Math.min(1, ...scales);
      addRoute(demandDelta, cohort.source, -cohort.diverted);
      addRoute(demandDelta, cohort.receiving, cohort.diverted);
      directional[cohort.direction === 1 ? 'forward' : 'reverse'] += cohort.diverted;
      diverted += cohort.diverted; base += cohort.base; oldWeighted += cohort.oldMinutes * cohort.base;
    }
    const openingMinutes = candidate.openingMinutes(diverted);
    for (const cohort of cohorts) newWeighted += (openingMinutes + cohort.receivingMinutes) * cohort.base;
    return { id: project.id, enabled: config.enabled, accessMode: config.accessMode, available: project.ready,
      baseline: Boolean(project.baseline), routeKm: project.routeKm,
      oldUnmodeledKm: unmodeledKm(cohorts.flatMap(cohort => cohort.source), roads),
      receivingUnmodeledKm: unmodeledKm(cohorts.flatMap(cohort => cohort.receiving), roads), fallbackSpeedMph: 25,
      oldMinutes: base > 0 ? oldWeighted / base : 0, newMinutes: base > 0 ? newWeighted / base : openingMinutes,
      divertedCarsPerHour: diverted, capacityPerHour: config.capacityPerHour,
      capacityUtilizationPct: diverted / config.capacityPerHour * 100,
      requestedDiversionCarsPerHour: candidate.requested,
      capacityLimitedCarsPerHour: Math.max(0, candidate.requested - config.capacityPerHour),
      overlapLimitedCarsPerHour: cohorts.reduce((sum, cohort) => sum + cohort.requested - cohort.diverted, 0),
      directional, cohort: { beforeCarsPerHour: base, retainedOldRouteCarsPerHour: base - diverted, movedToNewRouteCarsPerHour: diverted, afterCarsPerHour: base },
      assumptions: ROAD_PROJECT_ASSUMPTIONS,
    };
  });
  for (const [index, summary] of projects.entries()) {
    const cohorts = context.projects[index].cohorts;
    summary.oldRouteChangePct = routeChangePct(cohorts.flatMap(cohort => cohort.source), demands, demandDelta);
    summary.receivingChangePct = routeChangePct(cohorts.flatMap(cohort => cohort.receiving), demands, demandDelta);
  }
  return { demandDelta, projects, divertedCarsPerHour: projects.reduce((sum, project) => sum + project.divertedCarsPerHour, 0) };
}

const dailyCache = new WeakMap();
function dailyProfile(context, configs, result, proximity, reductionAt, proximityByHour, dayType) {
  const signature = JSON.stringify([dayType, configs, Array.from({ length: 24 }, (_, hour) => context.routeRoadIndices.map(index => finite((proximityByHour?.[hour] ?? proximity)[index], 0)))]);
  const cached = dailyCache.get(context);
  if (cached?.signature === signature && cached.result === result) return cached.hourly;
  const hourly = Array.from({ length: 24 }, (_, hour) => {
    const share = reductionAt(hour, result);
    const factors = context.routeRoadIndices.map(index => 1 - share * clamp(finite((proximityByHour?.[hour] ?? proximity)[index], 0), 0, 1));
    const input = { hour, demand: 100, dayType, lanePlan:result?.lanePlan, occupancy:result?.config?.carOccupancy, markerWeight: 50, demandFactors: factors };
    const roads = evaluateNetwork(context.subsetRoadModel, input);
    const flows = { ...context.subsetFlowModel, streams: context.subsetFlowModel.streams.map(stream => ({ ...stream, peakDirectionalFlow: stream.peakDirectionalFlow * factors[stream.roadIndex] })) };
    const cars = evaluateCarFlow(flows, roads, input);
    const fullRoads = { segments: [] };
    for (const [local, global] of context.routeRoadIndices.entries()) fullRoads.segments[global] = roads.segments[local];
    const fullCars = { streams: cars.streams.map(stream => ({ ...stream, roadIndex: context.routeRoadIndices[stream.roadIndex] })) };
    const snapshot = calculate(context, configs, fullRoads, fullCars);
    return { hour, divertedCarsPerHour: snapshot.divertedCarsPerHour, projects: snapshot.projects };
  });
  dailyCache.set(context, { signature, result, hourly });
  return hourly;
}

export function applyRoadProjects({ context, roadProjects, roadModel, flowModel, roads, cars, input,
  transitDemandFactors, result, proximity = [], reductionAt, proximityByHour }) {
  const configs = normalizeRoadProjects(roadProjects);
  if (!context) return { roads, cars, roadModel, roadProjects: { available: false, projects: [], hourly: [], divertedCarsPerHour: 0, dailyDivertedCars: 0 } };
  const current = calculate(context, configs, roads, cars);
  const hourly = dailyProfile(context, configs, result, proximity, reductionAt, proximityByHour,input.dayType);
  const projects = current.projects.map(project => {
    const samples = hourly.map(sample => ({ hour: sample.hour, ...sample.projects.find(row => row.id === project.id) }));
    return { ...project, hourly: samples, dailyDivertedCars: samples.reduce((sum, sample) => sum + sample.divertedCarsPerHour, 0) };
  });
  const summary = { available: projects.some(project => project.available && !project.baseline), projects, hourly,
    divertedCarsPerHour: current.divertedCarsPerHour, dailyDivertedCars: hourly.reduce((sum, sample) => sum + sample.divertedCarsPerHour, 0), assumptions: ROAD_PROJECT_ASSUMPTIONS };
  if (!(current.divertedCarsPerHour > 0)) return { roads, cars, roadModel, roadProjects: summary };
  const demands = streamDemand(cars), baseByRoad = [], nextByRoad = [];
  for (const [id, original] of demands) {
    const index = Number(id.split(':')[0]), desired = Math.max(0, original + (current.demandDelta.get(id) ?? 0));
    baseByRoad[index] = (baseByRoad[index] ?? 0) + original;
    nextByRoad[index] = (nextByRoad[index] ?? 0) + desired;
  }
  const adjusted = flowModel.streams.map(stream => {
    const id = key(stream.roadIndex, stream.direction), original = demands.get(id) ?? 0;
    const ratio = original > 0 ? Math.max(0, original + (current.demandDelta.get(id) ?? 0)) / original : 1;
    return { ...stream, peakDirectionalFlow: stream.peakDirectionalFlow * transitDemandFactors[stream.roadIndex] * ratio };
  });
  const factors = roadModel.roads.map((_, index) => transitDemandFactors[index] * (baseByRoad[index] > 0 ? nextByRoad[index] / baseByRoad[index] : 1));
  const adjustedRoads = evaluateNetwork(roadModel, { ...input, demandFactors: factors });
  const extraRoads = [], extraSegments = [], extraStreams = [];
  for (const project of context.projects) {
    const snapshot = projects.find(row => row.id === project.id);
    if (!(snapshot.divertedCarsPerHour > 0)) continue;
    const config = configs[project.id], offset = roadModel.roads.length + extraRoads.length;
    const ratio = 1 / (1 + .45 * (snapshot.divertedCarsPerHour / config.capacityPerHour) ** 4);
    const level = ratio >= .8 ? 'free' : ratio >= .55 ? 'slow' : ratio >= .3 ? 'heavy' : 'severe';
    const segments = project.openedRoadModel.roads.map(road => ({ id: road.id, ratio, speed: config.speedMph * ratio,
      referenceSpeed: config.speedMph, level, label: ROAD_LEVELS[level].label, direction: project.oneWay ? 'forward' : 'both',
      directionBasis: 'Proposed road connection', scenarioApplied: true, effectWeight: 1 }));
    const unitModel = { ...project.openedFlowModel, streams: project.openedFlowModel.streams.map(stream => ({ ...stream, peakDirectionalFlow: 1 })) };
    const unitCars = evaluateCarFlow(unitModel, { segments }, input);
    const unitById = new Map(unitCars.streams.map(stream => [stream.id, stream.demandedCarsPerHour]));
    extraStreams.push(...unitModel.streams.map(stream => ({ ...stream, roadIndex: offset + stream.roadIndex,
      peakDirectionalFlow: snapshot.directional[stream.direction === 1 ? 'forward' : 'reverse'] / unitById.get(stream.id) })));
    extraRoads.push(...project.openedRoadModel.roads); extraSegments.push(...segments);
  }
  const combinedRoadModel = { ...roadModel, roads: [...roadModel.roads, ...extraRoads] };
  const combinedRoads = { segments: [...adjustedRoads.segments, ...extraSegments], summary: { ...adjustedRoads.summary } };
  for (const [index, segment] of extraSegments.entries()) {
    const lengthKm = extraRoads[index].km;
    combinedRoads.summary.modeledCount++; combinedRoads.summary.modeledKm += lengthKm; combinedRoads.summary.totalKm += lengthKm;
    combinedRoads.summary[`${segment.level}Km`] += lengthKm;
    if (segment.level !== 'free') combinedRoads.summary.congestedKm += lengthKm;
  }
  const combinedFlowModel = { streams: [...adjusted, ...extraStreams], metadata: { ...flowModel.metadata,
    modeledRoadCount: flowModel.metadata.modeledRoadCount + extraRoads.length,
    modeledKm: flowModel.metadata.modeledKm + extraRoads.reduce((sum, road) => sum + road.km, 0) } };
  return { roads: adjustedRoads, cars: evaluateCarFlow(combinedFlowModel, combinedRoads, input), roadModel: combinedRoadModel,
    summaryRoads: combinedRoads, roadProjects: summary };
}
