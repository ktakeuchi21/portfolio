/**
 * Paired, synthetic road snapshots for the rail designer.
 *
 * The rail model's assumed car-trip reduction scales demand near its alignment.
 * This is a sensitivity overlay, not an origin–destination traffic assignment:
 * it cannot predict congestion relief on a particular street. Applying the same
 * factor to requested car flow and the existing road-pressure heuristic keeps
 * fewer cars, their speeds and their colors consistent. Car occupancy is then
 * calculated by car-flow.js using q = k × v and its assumed storage limits.
 */
import { evaluateNetwork } from './island-model.js?v=5.7.0';
import { evaluateCarFlow } from './car-flow.js?v=5.7.0';
import { applyRoadOpening } from './road-opening.js?v=5.7.0';
import { applyRoadProjects } from './road-project-model.js?v=5.7.0';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const finite = (value, fallback) => value !== null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : fallback;
const clockHour = hour => ((finite(hour, 0) % 24) + 24) % 24;

/** Service eligibility, independent of whether the line attracts any riders. */
export function railLineInService(line, hour) {
  if (!line || line.enabled === false || line.valid === false) return false;
  if (finite(line.config?.serviceHours, 1) <= 0) return false;
  const operations = line.operations;
  if (!operations) return true; // Older hourly-only callers have no span data.
  if (finite(operations.passengerCapacityPerHour, 1) <= 0) return false;
  const start = finite(operations.serviceStartHour, null);
  const end = finite(operations.serviceEndHour, null);
  if (start === null || end === null) return false;
  const time = clockHour(hour);
  return time >= start && time < end;
}

function sampleMatchesService(sample, lines, hour) {
  return lines.every(line => {
    const expected = railLineInService(line, hour);
    const checks = [sample, sample + 1 - 1e-8];
    for (const bound of [line.operations?.serviceStartHour, line.operations?.serviceEndHour]) {
      const time = finite(bound, -1);
      if (time > sample && time < sample + 1) checks.push(time - 1e-8, time);
    }
    return checks.every(time => railLineInService(line, time) === expected);
  });
}

function reductionSamples(hour, lines) {
  const index = Math.floor(hour), next = (index + 1) % 24;
  const currentMatches = sampleMatchesService(index, lines, hour);
  const nextMatches = sampleMatchesService(next, lines, hour);
  if (currentMatches && nextMatches) return { index, next, fraction: hour - index };
  // Hourly values include transfer demand from that hour's available network.
  // Hold a compatible sample at a service boundary rather than borrowing a
  // future connection's benefit on an already-open feeder. For a fractional
  // opening/closing, use the nearest complete hour with the same availability.
  let selected = currentMatches ? index : nextMatches ? next : null;
  if (selected === null) {
    let nearest = Infinity;
    for (let sample = 0; sample < 24; sample++) {
      if (!sampleMatchesService(sample, lines, hour)) continue;
      const distance = Math.min(Math.abs(sample - hour), 24 - Math.abs(sample - hour));
      if (distance < nearest) { selected = sample; nearest = distance; }
    }
  }
  // A service window shorter than one hour may have no complete-hour sample.
  // Its own partial-hour estimate is usable only while its line is in service.
  selected ??= index;
  return { index: selected, next: selected, fraction: 0 };
}

/**
 * Use realized departures between service and road-lane boundaries. For
 * older designs, smooth attributed hourly shares only within a compatible service
 * pattern. A network sums each in-service line's attributed benefit once.
 * For a single line, pass the whole network as serviceContext so its transfer
 * benefit observes connecting lines' opening and closing times as well.
 */
export function networkReductionAt(hour, result, serviceContext = result) {
  if (!result?.valid || result.enabled === false || !Array.isArray(result.hourly) || !result.hourly.length) return 0;
  const normalized = clockHour(hour);
  const eligible = (Array.isArray(result.lineResults) ? result.lineResults : [result])
    .filter(line => railLineInService(line, normalized));
  if (!eligible.length) return 0;
  const period=serviceContext?.allocationWindows?.find(p=>normalized>=p.start&&normalized<p.end);
  if(period)return clamp(eligible.reduce((sum,line)=>sum+(period.shares[line.id]||0),0),0,.95);
  const context = Array.isArray(serviceContext?.lineResults) ? serviceContext.lineResults : [serviceContext];
  const { index, next, fraction } = reductionSamples(normalized, context);
  const percent = eligible.reduce((sum, line) => {
    const currentValue = Math.max(0, finite(line.hourly?.[index]?.carReductionPct, 0));
    const nextValue = Math.max(0, finite(line.hourly?.[next]?.carReductionPct, 0));
    return sum + currentValue + (nextValue - currentValue) * fraction;
  }, 0);
  return clamp(percent / 100, 0, 0.95);
}

function trafficSummary(roadModel, roads, cars) {
  const modeledKm = roads.summary.modeledKm;
  const speedKm = roads.segments.reduce((total, segment, index) =>
    total + (segment.speed === null ? 0 : segment.speed * roadModel.roads[index].km), 0);
  return {
    carsOnRoad: cars.summary.carsOnRoad,
    congestedKm: roads.summary.congestedKm,
    modeledKm,
    // Road-length weighted, not a measured trip or vehicle-weighted mean speed.
    avgSpeedMph: modeledKm > 0 ? speedKm / modeledKm : null,
  };
}

// Use the same diversion and vehicle math for the current map and both
// sides of Compare. The current map only needs to evaluate one network.
function trafficForFactors(roadModel, flowModel, input, factors) {
  const adjusted = factors?.some(value => value < 1);
  const roads = evaluateNetwork(roadModel, adjusted ? {...input, demandFactors:factors} : input);
  const streams = adjusted ? flowModel.streams.map(stream => ({
    ...stream, peakDirectionalFlow:stream.peakDirectionalFlow * factors[stream.roadIndex]
  })) : flowModel.streams;
  const cars = evaluateCarFlow({...flowModel, streams}, roads, input);
  return { roads, cars, summary:trafficSummary(roadModel, roads, cars) };
}

export function serviceTraffic(roadModel, flowModel, input, service, proximity) {
  const share = networkReductionAt(input.hour, service);
  const factors = share ? roadModel.roads.map((_, i) =>
    1 - share * clamp(finite(proximity[i], 0), 0, 1)) : null;
  return trafficForFactors(roadModel, flowModel, input, factors);
}

/**
 * proximity is one [0,1] value per road: the maximum influence of eligible
 * lines, never their sum. The caller should exclude out-of-service lines and
 * lines with no attributed diversion at this time. Geometry is reusable until
 * stations, catchment or the set of eligible lines changes.
 */
export function evaluateRailTraffic({ roadModel, flowModel, hour = 8, markerWeight = 5, result = null, proximity = [],
  roadOpening, roadOpeningContext = null, roadProjects, roadProjectsContext = null,
  comparisonScope = 'network', allDayProximity = proximity, proximityByHour,
  baselineResult = null, baselineProximity = [], dayType = 'weekday' }) {
  const currentInput = { hour: clamp(finite(hour, 8), 0, 23.999), dayType, demand: 100, markerWeight, corridor: 'all', scenarioFactor: 1 };
  // Apply the two services independently to the same demand.
  currentInput.occupancy=baselineResult?.config?.carOccupancy??result?.config?.carOccupancy;
  const input={...currentInput,lanePlan:result?.lanePlan,occupancy:result?.config?.carOccupancy};
  // In roads-only mode use identical transit demand on both maps. The control
  // has today's pavement rules and excludes any proposed road connections.
  const baseline = comparisonScope==='road'
    ? serviceTraffic(roadModel,flowModel,currentInput,result,proximity)
    : serviceTraffic(roadModel,flowModel,currentInput,baselineResult,baselineProximity);
  const share = networkReductionAt(input.hour, result);
  const demandFactors = roadModel.roads.map((_, index) => 1 - share * clamp(finite(proximity[index], 0), 0, 1));
  const transit = trafficForFactors(roadModel, flowModel, input, demandFactors);
  if (roadProjects != null) {
    const opened = applyRoadProjects({ context: roadProjectsContext, roadProjects, roadModel, flowModel,
      roads: transit.roads, cars: transit.cars, input, transitDemandFactors: demandFactors,
      result, proximity: allDayProximity, reductionAt: networkReductionAt, proximityByHour });
    const design = opened.cars === transit.cars ? transit : { roads: opened.roads, cars: opened.cars,
      summary: trafficSummary(opened.roadModel, opened.summaryRoads ?? opened.roads, opened.cars) };
    return { baseline, design, share,
      roadProjects: opened.roadProjects, comparisonScope };
  }
  // Preserve the original rail-only and single-opening API for saved callers.
  if (roadOpening == null) return { baseline, design: transit, share };
  const opened = applyRoadOpening({ context: roadOpeningContext, roadOpening, roadModel, flowModel,
    roads: transit.roads, cars: transit.cars, input, transitDemandFactors: demandFactors,
    result, proximity: allDayProximity, reductionAt: networkReductionAt, proximityByHour });
  const design = opened.cars === transit.cars ? transit : { roads: opened.roads, cars: opened.cars,
    summary: trafficSummary(opened.roadModel, opened.summaryRoads ?? opened.roads, opened.cars) };
  return { baseline, design, share,
    roadOpening: opened.roadOpening, comparisonScope };
}
