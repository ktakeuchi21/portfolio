import {laneCalendar,normalizeLanes,marketSections,tripFactor} from './special-lanes.js?v=5.7.0';
/** Connected-line scenario model. All demand and behavior remain synthetic. */
import {createFareModel,fareExpenses} from './fare-policy.js?v=5.9.0';
import { prepareRailServices, coordinateRailServiceDepartures } from './rail-service-model.js?v=5.7.0';
import { simulateRailDesign, normalizeRailConfig, SYNTHETIC_MARKETS, SYNTHETIC_HOURLY_PROFILE, distanceKm, RAIL_METHODOLOGY, transitVehicle, MODE_COST_DEFAULTS, stationAccessAllowed, marketRoadKm } from './rail-model.js?v=5.7.0';

export const LINE_SERVICE_KEYS = Object.freeze(['speedKmh', 'headwayMinutes', 'capacity', 'usableLoadFactor', 'dwellSeconds', 'accelerationMps2', 'serviceHours', 'terminalRecoveryMinutes', 'spareFleetFraction']);
export const NETWORK_METHODOLOGY = Object.freeze([
  'The connected network shares one daily origin–destination demand total. A transferring journey counts once in network transit trips and once per boarded line in line passenger boardings.',
  'Transfers connect matching station IDs at matching coordinates (rounded to six decimal places), or an explicit pedestrian link between separately located stops. Pedestrian links include the entered walk and connection buffer; other transfers use the global access/transfer penalty. Both include the next line’s half-headway wait and any ferry boarding allowance, once per boarding. Links stop connecting if either endpoint is moved, disabled or removed.',
  'For each service-hour interval, the model chooses a connected available path with the greatest potential mode shift. It checks separate line-segment and direction capacities and proportionally reduces trips at their most constrained segment. It does not re-route overflow onto a second path or combine parallel service intervals. The service planner checks fixed departure slots against the shared-track and junction intervals.',
  'Line availability uses departure-hour service windows, including partial hours. Later transfers and arrival after closing are excluded from the service-window check.',
  'Within each mode, shared stops and identical undirected endpoint pairs are charged once, using the highest stated unit cost and longest route geometry among the lines sharing them. A ferry terminal, bus stop and rail station at one transfer location remain separate assets. Overlapping routes with different endpoints are not detected.',
  'Compatible rail families share one depot allowance and one fixed annual operations allowance. Separate guideways and incompatible families require their own facilities. Each ferry or bus line has its own editable facilities and fixed-operations allowance. Fleets, spares, vehicle-km and operating rates are calculated per enabled line. Disabled lines have zero costs; enabled lines with zero service retain infrastructure costs.',
  'Proposed station costs scale with the entered platform length relative to an 80 m reference. Existing Skyline accommodation stays fixed. Six-car future formations scale train purchase and variable train-km costs by 1.5 relative to four-car trains.',
  'For line cost accounting, shared infrastructure and rail depot/fixed allowances are divided equally among the lines using them. User driving savings are divided among the distinct lines used by each journey. Network totals count each cost and saving once.',
  ...RAIL_METHODOLOGY.filter(note => !note.startsWith('The station pair') && !note.startsWith('Each hour is limited') && !note.startsWith('Construction equals')),
]);

const sum = items => items.reduce((a, b) => a + b, 0);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const coordinateKey = s => `${s.lat.toFixed(6)},${s.lon.toFixed(6)}`;
const transferKey = s => `${s.id}@${coordinateKey(s)}`;
const accessMinutes = (km, config) => config.accessMode === 'walk' ? km / config.walkSpeedKmh * 60 : Math.min(km / config.walkSpeedKmh * 60, km / config.feederSpeedKmh * 60 + config.accessPenaltyMinutes);
const boardingMinutes = line => line.mode === 'ferry' ? line.config.dwellSeconds / 60 : 0;
const zeroBreakdown = () => ({ guideway: 0, stations: 0, fleet: 0, depot: 0, contingency: 0 });

const validPoint = point => point && Number.isFinite(point.lat) && Number.isFinite(point.lon) && Math.abs(point.lat) <= 90 && Math.abs(point.lon) <= 180;
const boundedMinutes = (value, fallback, max) => Number.isFinite(value) ? clamp(value, 0, max) : fallback;

/** Explicit pedestrian connections, anchored to the reviewed endpoint positions.
 * `available` means both endpoints have enabled service, not that they are open
 * at the selected map time. The graph separately applies each service window.
 */
export function normalizeTransferLinks(inputLinks = [], lines = [], config = {}) {
  const seen = new Set();
  return (Array.isArray(inputLinks) ? inputLinks : []).filter(link => link && typeof link === 'object').slice(0, 512).flatMap((link, index) => {
    const id = String(link.id || `transfer-${index + 1}`);
    if (seen.has(id)) return [];
    seen.add(id);
    const fromStationId = String(link.fromStationId || ''), toStationId = String(link.toStationId || '');
    const from = validPoint(link.from) ? { lat: link.from.lat, lon: link.from.lon } : null;
    const to = validPoint(link.to) ? { lat: link.to.lat, lon: link.to.lon } : null;
    const enabled = link.enabled !== false;
    const endpointLines = (stationId, point) => point ? lines.filter(line => line.enabled !== false && line.valid !== false && (line.stations || []).some(station => validPoint(station) && station.id === stationId && coordinateKey(station) === coordinateKey(point))) : [];
    const fromLines = endpointLines(fromStationId, from), toLines = endpointLines(toStationId, to);
    let reason = null;
    if (!enabled) reason = 'Connection disabled';
    else if (!fromStationId || !toStationId || !from || !to) reason = 'Invalid connection endpoints';
    else if (!fromLines.length || !toLines.length) reason = 'A stop was moved, removed or its line disabled';
    else if (![fromLines, toLines].every(list => list.some(line => (line.config?.serviceHours ?? 18) > 0))) reason = 'A connecting line has no service';
    const defaultWalk = from && to ? distanceKm(from, to) / (config.walkSpeedKmh || 4.5) * 60 : 0;
    const path = from && to && Array.isArray(link.path) && link.path.length >= 2 && link.path.length <= 500 && link.path.every(validPoint)
      && coordinateKey(link.path[0]) === coordinateKey(from) && coordinateKey(link.path.at(-1)) === coordinateKey(to)
      ? link.path.map(point => ({ lat: point.lat, lon: point.lon })) : null;
    return [{ id, fromStationId, toStationId, from, to, enabled,
      walkMinutes: boundedMinutes(link.walkMinutes, clamp(defaultWalk, 0, 60), 60),
      bufferMinutes: boundedMinutes(link.bufferMinutes, clamp(config.accessPenaltyMinutes ?? 4, 0, 30), 30),
      available: reason === null, reason, ...(path ? { path, schematic: true } : {}) }];
  });
}

function makeGraph(lines, available, config, transferLinks) {
  const nodes = [], edges = [], stations = new Map();
  const addNode = () => { nodes.push(nodes.length); edges.push([]); return nodes.length - 1; };
  const connect = (from, to, minutes, extra = {}) => edges[from].push({ to, minutes, ...extra });
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    if (!available.has(lineIndex)) continue;
    const instances = line.stations.map((station, index) => {
      const instance = { lineIndex, index, arrive: addNode(), depart: addNode(), station };
      const key = transferKey(station);
      if (!stations.has(key)) stations.set(key, { key, station, instances: [] });
      stations.get(key).instances.push(instance);
      connect(instance.arrive, instance.depart, index > 0 && index < line.stations.length - 1 ? line.config.dwellSeconds / 60 : 0, { dwell: true, lineIndex });
      return instance;
    });
    for (let index = 0; index < instances.length - 1; index++) {
      const a = instances[index].station, b = instances[index + 1].station;
      connect(instances[index].depart, instances[index + 1].arrive, line.legMinutes[index], { resource: `${lineIndex}:${index}:0`, lineIndex, segmentIndex: index, direction: 0, fromStationId: a.id, toStationId: b.id, fromName: a.name, toName: b.name });
      connect(instances[index + 1].depart, instances[index].arrive, line.legMinutes[index], { resource: `${lineIndex}:${index}:1`, lineIndex, segmentIndex: index, direction: 1, fromStationId: b.id, toStationId: a.id, fromName: b.name, toName: a.name });
    }
  }
  const transfer = (from, to, walkMinutes, transferBufferMinutes, transferLinkId = null) => {
    if (from.lineIndex === to.lineIndex) return;
    const waitMinutes = lines[to.lineIndex].config.headwayMinutes / 2, boarding = boardingMinutes(lines[to.lineIndex]);
    connect(from.arrive, to.depart, walkMinutes + transferBufferMinutes + waitMinutes + boarding,
      { transfer: true, transferLinkId, walkMinutes, transferBufferMinutes, waitMinutes, boardingMinutes: boarding });
  };
  for (const stop of stations.values()) for (const from of stop.instances) for (const to of stop.instances) transfer(from, to, 0, config.accessPenaltyMinutes);
  for (const link of transferLinks) {
    if (!link.available) continue;
    const fromStop = stations.get(`${link.fromStationId}@${coordinateKey(link.from)}`), toStop = stations.get(`${link.toStationId}@${coordinateKey(link.to)}`);
    if (!fromStop || !toStop) continue;
    for (const from of fromStop.instances) for (const to of toStop.instances) {
      transfer(from, to, link.walkMinutes, link.bufferMinutes, link.id);
      transfer(to, from, link.walkMinutes, link.bufferMinutes, link.id);
    }
  }
  return { nodes, edges, stations: [...stations.values()], searchCache: new Map() };
}

const before = (a, b) => a.minutes < b.minutes || (a.minutes === b.minutes && a.node < b.node);
function heapPush(heap, entry) {
  let index = heap.length; heap.push(entry);
  while (index) { const parent = (index - 1) >> 1; if (!before(entry, heap[parent])) break; heap[index] = heap[parent]; index = parent; }
  heap[index] = entry;
}
function heapPop(heap) {
  const first = heap[0], last = heap.pop();
  if (heap.length) {
    let index = 0;
    while (index * 2 + 1 < heap.length) {
      let child = index * 2 + 1;
      if (child + 1 < heap.length && before(heap[child + 1], heap[child])) child++;
      if (!before(heap[child], last)) break;
      heap[index] = heap[child]; index = child;
    }
    heap[index] = last;
  }
  return first;
}

function shortestPaths(graph, source, lines, requiredLineIndex = null) {
  const cacheKey = `${source.key}|${requiredLineIndex ?? ''}`;
  if (graph.searchCache.has(cacheKey)) return graph.searchCache.get(cacheKey);
  // Preview-only route constraints track no ride / forward ride / reverse ride
  // on the requested line. Walking cannot qualify, and a gratuitous out-and-back
  // ride cannot turn a disconnected onward journey into a claimed connection.
  const nodeCount = graph.nodes.length, stateCount = nodeCount * (requiredLineIndex === null ? 1 : 3);
  const distances = Array(stateCount).fill(Infinity), previous = Array(stateCount).fill(null), visited = new Uint8Array(stateCount), heap = [];
  for (const instance of source.instances) {
    distances[instance.depart] = lines[instance.lineIndex].config.headwayMinutes / 2 + boardingMinutes(lines[instance.lineIndex]);
    heapPush(heap, { node: instance.depart, minutes: distances[instance.depart] });
  }
  while (heap.length) {
    const { node: current, minutes: nearest } = heapPop(heap);
    if (visited[current] || nearest > distances[current]) continue;
    visited[current] = 1;
    for (const edge of graph.edges[current % nodeCount]) {
      let layer = Math.floor(current / nodeCount);
      if (requiredLineIndex !== null && edge.resource && edge.minutes > 0 && edge.lineIndex === requiredLineIndex) {
        if (layer && layer !== edge.direction + 1) continue;
        layer = edge.direction + 1;
      }
      const next = edge.to + layer * nodeCount;
      const candidate = nearest + edge.minutes;
      if (candidate < distances[next] - 1e-10) { distances[next] = candidate; previous[next] = { node: current, edge }; heapPush(heap, { node: next, minutes: candidate }); }
    }
  }
  const result = { distances, previous };
  graph.searchCache.set(cacheKey, result);
  return result;
}

function bestMarketPath(origin, destination, carMinutes, graph, lines, config, fastest = false, requiredLineIndex = null) {
  const origins = graph.stations.map(stop => ({ ...stop, km: distanceKm(origin, stop.station) })).filter(stop => stop.km < config.catchmentKm && stationAccessAllowed(origin, stop.station));
  const destinations = graph.stations.map(stop => ({ ...stop, km: distanceKm(destination, stop.station) })).filter(stop => stop.km < config.catchmentKm && stationAccessAllowed(destination, stop.station));
  let best = null;
  for (const from of origins) {
    const search = shortestPaths(graph, from, lines, requiredLineIndex);
    for (const to of destinations) {
      if (from.key === to.key) continue;
      let target = -1, networkMinutes = Infinity;
      for (const instance of to.instances) {
        for (const layer of requiredLineIndex === null ? [0] : [1, 2]) {
          const arrival = instance.arrive + layer * graph.nodes.length;
          if (search.distances[arrival] < networkMinutes) { target = arrival; networkMinutes = search.distances[target]; }
        }
      }
      if (!Number.isFinite(networkMinutes)) continue;
      const railMinutes = accessMinutes(from.km, config) + networkMinutes + accessMinutes(to.km, config);
      const coverage = (1 - (from.km / config.catchmentKm) ** 2) * (1 - (to.km / config.catchmentKm) ** 2);
      const potentialShare = coverage * config.maxSwitchShare / (1 + Math.exp(clamp((railMinutes - carMinutes) / config.choiceSensitivityMinutes, -50, 50)));
      if (best && (fastest ? best.railMinutes <= railMinutes : best.potentialShare >= potentialShare)) continue;
      const path = [];
      for (let cursor = target; search.previous[cursor]; cursor = search.previous[cursor].node) path.unshift(search.previous[cursor].edge);
      const resources = path.filter(edge => edge.resource);
      if (!resources.length) continue;
      if (requiredLineIndex !== null) {
        const visitedStops = new Set([coordinateKey(from.station)]);
        let repeatsStop = false;
        for (const edge of resources) {
          const station = lines[edge.lineIndex].stations[edge.segmentIndex + (edge.direction === 0 ? 1 : 0)], key = coordinateKey(station);
          if (visitedStops.has(key)) { repeatsStop = true; break; }
          visitedStops.add(key);
        }
        if (repeatsStop) continue;
      }
      const lineIndices = [];
      for (const resource of resources) if (lineIndices.at(-1) !== resource.lineIndex) lineIndices.push(resource.lineIndex);
      const legs = [];
      const firstVehicle=lines[resources[0].lineIndex];
      let elapsed=accessMinutes(from.km,config)+firstVehicle.config.headwayMinutes/2+boardingMinutes(firstVehicle);
      for (const edge of path) {
        if (edge.resource) {
          const lineId = lines[edge.lineIndex].id, last = legs.at(-1);
          if (last?.lineId === lineId) { last.km += lines[edge.lineIndex].legKm[edge.segmentIndex]; last.toStationId = edge.toStationId; last.toName = edge.toName; last.minutes += edge.minutes; }
          else legs.push({ lineId, mode: lines[edge.lineIndex].mode, offset: elapsed,
            km: lines[edge.lineIndex].legKm[edge.segmentIndex], fromStationId: edge.fromStationId, toStationId: edge.toStationId, fromName: edge.fromName, toName: edge.toName, minutes: edge.minutes });
        } else if (edge.dwell && legs.at(-1)?.lineId === lines[edge.lineIndex].id) legs.at(-1).minutes += edge.minutes;
        elapsed += edge.minutes;
      }
      const connections = path.filter(edge => edge.transfer), firstLine = lines[resources[0].lineIndex];
      const breakdown = {
        accessMinutes: accessMinutes(from.km, config) + accessMinutes(to.km, config),
        rideMinutes: sum(path.filter(edge => !edge.transfer).map(edge => edge.minutes)),
        walkMinutes: sum(connections.map(edge => edge.walkMinutes)),
        waitMinutes: firstLine.config.headwayMinutes / 2 + sum(connections.map(edge => edge.waitMinutes)),
        boardingMinutes: boardingMinutes(firstLine) + sum(connections.map(edge => edge.boardingMinutes)),
        transferBufferMinutes: sum(connections.map(edge => edge.transferBufferMinutes)),
      };
      best = { railMinutes, networkMinutes, coverage, potentialShare, ceiling: coverage * config.maxSwitchShare, resources, lineIndices,
        lineIds: lineIndices.map(index => lines[index].id), transfers: connections.length, breakdown, legs,
        transferLinkIds: connections.map(edge => edge.transferLinkId).filter(Boolean),
        originStationId: from.station.id, destinationStationId: to.station.id, originAccessKm: from.km, destinationAccessKm: to.km };
    }
  }
  return best;
}

/** Fastest modeled door-to-door path for inspection only. This never adds OD
 * demand or changes aggregate mode shift. Waits are frequency averages, and
 * availability is checked at departure hour rather than a real timetable.
 */
export function previewTransitJourney({ result, origin, destination, hour = 12, viaLineId = null, directLineId = null, includeSegments = false } = {}) {
  if (!result?.valid || !validPoint(origin) || !validPoint(destination) || !Number.isFinite(hour) || hour < 0 || hour >= 24) return null;
  const lines = result.lineResults, config = result.config;
  // A direct-service preview stays on that route. It cannot silently substitute
  // a faster rail transfer; the unrestricted preview remains the comparison.
  const direct = directLineId == null || directLineId === '' ? null : directLineId;
  const available = new Set(lines.map((line, index) => (direct === null || line.id === direct) && line.enabled && line.valid && hour >= line.operations.serviceStartHour && hour < line.operations.serviceEndHour ? index : -1).filter(index => index >= 0));
  if (!available.size) return null;
  const requiredLineIndex = viaLineId == null || viaLineId === '' ? null : lines.findIndex(line => line.id === viaLineId);
  if (requiredLineIndex !== null && !available.has(requiredLineIndex)) return null;
  const graph = makeGraph(lines, available, config, result.transferLinks || []);
  const carMinutes = distanceKm(origin, destination) * config.roadDetourFactor / config.carSpeedKmh * 60 + config.parkingMinutes;
  const path = bestMarketPath(origin, destination, carMinutes, graph, lines, config, true, requiredLineIndex);
  if (!path) return null;
  const { lineIds, transfers, originStationId, destinationStationId, breakdown, railMinutes, transferLinkIds, legs } = path;
  return { lineIds, transfers, originStationId, destinationStationId, breakdown, railMinutes, transferLinkIds, legs,
    ...(includeSegments ? {segments: path.resources.map(e => ({lineId: lines[e.lineIndex].id, index: e.segmentIndex, reverse: !!e.direction}))} : {}) };
}

// Batch counterpart of previewTransitJourney for access studies. Cache the shortest
// paths per boarding stop and use the same catchment, transfer and dwell rules.
// The two arguments to the returned function are the start and end of the trip.
export function accessTimes(result, hour) {
  const {lineResults: lines, config} = result;
  const available = new Set();
  lines.forEach((line, i) => {
    if (line.enabled && line.valid && hour >= line.operations.serviceStartHour && hour < line.operations.serviceEndHour) available.add(i);
  });
  const graph = makeGraph(lines, available, config, result.transferLinks);
  const lookup = new WeakMap();
  function near(place) {
    if (!lookup.has(place)) {
      const stops = [];
      for (const stop of graph.stations) {
        const km = distanceKm(place, stop.station);
        if (km < config.catchmentKm && stationAccessAllowed(place, stop.station)) {
          stops.push({stop, minutes: accessMinutes(km, config)});
        }
      }
      lookup.set(place, stops);
    }
    return lookup.get(place);
  }
  return (origin, destination) => {
    let best = Infinity;
    for (const a of near(origin)) {
      const {distances} = shortestPaths(graph, a.stop, lines);
      for (const b of near(destination)) {
        if (a.stop.key === b.stop.key) continue;
        for (const node of b.stop.instances) best = Math.min(best, a.minutes + distances[node.arrive] + b.minutes);
      }
    }
    return best;
  };
}

function costResult(breakdown, annualOperating, annualDrivingCostSaved, config, annualDrivingCostBaseline = 0) {
  breakdown.contingency = sum(Object.values(breakdown)) * config.contingency;
  const capexTotal = sum(Object.values(breakdown));
  const recovery = config.discountRate === 0 ? 1 / config.assetLifeYears : config.discountRate / (1 - (1 + config.discountRate) ** -config.assetLifeYears);
  const annualizedCapital = capexTotal * recovery, annualPublicCost = annualizedCapital + annualOperating;
  return { capexBreakdown: breakdown, capexTotal, annualOperating, annualizedCapital, annualPublicCost, annualDrivingCostSaved,
    annualCombinedCostChange: annualPublicCost - annualDrivingCostSaved, annualNetSavings: annualDrivingCostSaved - annualPublicCost,
    annualDrivingCostBaseline, annualDrivingCostDesign: annualDrivingCostBaseline - annualDrivingCostSaved };
}

/** Shared OD demand across rail, ferry and bus. Local nonrail costs are explicit. */
export function simulateRailNetwork({ lines: inputLines = [], config: supplied = {}, transferLinks: suppliedTransfers = [], markets: suppliedMarkets = SYNTHETIC_MARKETS, existingTransitShare: suppliedTransitShare = 0, accessMode = 'mixed', railServicePlan = null, onAllocation, hourlyProfile, onSegmentLoad, farePlan, lanePlan: suppliedLanes, dayType='weekday' } = {}) {
  const fares = farePlan ? createFareModel(farePlan) : null;
  const config = { ...normalizeRailConfig(supplied), accessMode: accessMode === 'walk' ? 'walk' : 'mixed' }, warnings = [];
  const railService = railServicePlan === null ? null : prepareRailServices({ lines: inputLines, plan: railServicePlan });
  if (railService) { inputLines = railService.effectiveLines; warnings.push(...railService.checks.filter(check => check.status === 'blocked').map(check => check.message)); }
  const existingTransitShare = Number.isFinite(suppliedTransitShare) ? clamp(suppliedTransitShare, 0, 1) : 0;
  const candidateMarkets = Array.isArray(suppliedMarkets) ? suppliedMarkets.filter(market => market && validPoint(market.origin) && validPoint(market.destination) && Number.isFinite(market.weight) && market.weight > 0) : [];
  const demandMarkets = candidateMarkets.length ? [...new Map(candidateMarkets.map(market => [String(market.id), market])).values()] : SYNTHETIC_MARKETS;
  const lineResults = inputLines.map((input, index) => {
    const overrides = Object.fromEntries(LINE_SERVICE_KEYS.filter(key => Object.hasOwn(input.config || {}, key)).map(key => [key, input.config[key]]));
    // Global travel/economics apply to every line; omitted service settings retain
    // the selected vehicle defaults rather than accidentally importing Innovia.
    const global = Object.fromEntries(Object.entries(config).filter(([key]) => !LINE_SERVICE_KEYS.includes(key)));
    const globalService = Object.fromEntries(LINE_SERVICE_KEYS.filter(key => Object.hasOwn(supplied, key)).map(key => [key, supplied[key]]));
    const vehicle = transitVehicle(input.vehicleId, input.mode);
    const local = vehicle.mode === 'rail' ? {} : { ...MODE_COST_DEFAULTS[vehicle.mode], alignmentFactor: Object.hasOwn(input.config || {}, 'alignmentFactor') ? input.config.alignmentFactor : 1 };
    const start = Number(input.serviceWindow?.startHour), end = Number(input.serviceWindow?.endHour);
    const serviceWindow = Number.isFinite(start) && Number.isFinite(end) ? { startHour: clamp(start, 0, 24), endHour: clamp(end, 0, 24) } : null;
    if (serviceWindow && serviceWindow.endHour < serviceWindow.startHour) serviceWindow.endHour = serviceWindow.startHour;
    const scheduledStops = vehicle.mode === 'bus' && input.gtfs?.stopIds?.length > 1
      && input.gtfs.stopIds.length === input.stations?.length
      && input.gtfs.stopIds.every((id, i) => String(input.stations[i]?.gtfsStopId) === String(id));
    const result = simulateRailDesign({ stations: input.stations || [], scheduledStops, legPaths: input.legPaths, legMinutesOverride: input.legMinutesOverride, scheduledHeadwayMinutes: input.serviceProfile?.headwayMinutes, unscaledLegIndices: input.unscaledLegIndices, skipDemand: true, vehicleId: vehicle.id, mode: vehicle.mode, costConfig: input.costConfig,
      config: { ...global, ...(vehicle.mode === 'rail' ? globalService : {}), ...local, ...overrides, ...(serviceWindow ? { serviceHours: serviceWindow.endHour - serviceWindow.startHour } : {}) } });
    if (railService && vehicle.id === 'hitachi-honolulu' && input.trainCars > 4) { result.config.trainCost *= input.trainCars / 4; result.config.operatingCostPerTrainKm *= input.trainCars / 4; }
    if (serviceWindow) Object.assign(result.operations, { serviceStartHour: serviceWindow.startHour, serviceEndHour: serviceWindow.endHour });
    return { ...result, id: String(input.id ?? `line-${index + 1}`), name: String(input.name || `Line ${index + 1}`),
      shortName: String(input.shortName || input.name || `Line ${index + 1}`), color: input.color || '#7650a8', description: input.description || '',
      enabled: input.enabled !== false, physicalLineIds: input.physicalLineIds || [input.id], sourceLineIds: input.sourceLineIds || [input.id],
      infrastructureFamily: input.infrastructureFamily || (vehicle.mode === 'rail' ? vehicle.trackFamily || vehicle.id : vehicle.mode),
      stationPlatformAllowances: input.stationPlatformAllowances || {},
      serviceBlocked: input.serviceBlocked || false, serviceBlockReasons: input.serviceBlockReasons || [], trainCars: input.trainCars ?? vehicle.cars ?? null, trainLengthMeters: input.trainLengthMeters ?? vehicle.trainLengthMeters ?? null,
      ...(input.departureOffsetsMinutes ? { departureOffsetsMinutes: input.departureOffsetsMinutes } : {}),
      serviceWindow, serviceProfile: input.serviceProfile || null, gtfs: input.gtfs || null, integrationRole: input.integrationRole || null, regionId: input.regionId || null,
      integrationNote: input.integrationNote || null, retainedOperatingStationIds: input.retainedOperatingStationIds || [], addedOperatingStationIds: input.addedOperatingStationIds || [],
      attributedPassengerTrips: 0, attributedNewTransitPassengerTrips: 0, passengerBoardings: 0, newTransitPassengerBoardings: 0, existingTransitPassengerBoardings: 0, transferBoardings: 0,
      attributedDrivingSavings: 0, passengerMinutes: 0, attributedAvoidedVehicleKm: 0,
      hourlyPassengerBoardings: Array(24).fill(0), hourlyAttributedPassengerTrips: Array(24).fill(0), hourlyAttributedNewTransitPassengerTrips: Array(24).fill(0) };
  });
  coordinateRailServiceDepartures(railService, lineResults);
  const active = lineResults.map((line, index) => line.enabled && line.valid ? index : -1).filter(index => index >= 0);
  const transferLinks = normalizeTransferLinks(suppliedTransfers, lineResults, config);
  const valid = active.length > 0, activeSet = new Set(active);
  const uniqueStations = new Map(), stationInfrastructure = new Map(), uniqueLegs = new Map(), junctionLocations = new Map();
  for (const index of active) {
    const line = lineResults[index];
    for (const station of line.stations) {
      const key = coordinateKey(station);
      if (!uniqueStations.has(key)) uniqueStations.set(key, { station, lines: new Set() });
      uniqueStations.get(key).lines.add(index);
      const infrastructureKey = `${line.mode}:${line.infrastructureFamily}:${key}`;
      if (!stationInfrastructure.has(infrastructureKey)) stationInfrastructure.set(infrastructureKey, { stationId: station.id, lines: new Set() });
      stationInfrastructure.get(infrastructureKey).lines.add(index);
      if (!junctionLocations.has(station.id)) junctionLocations.set(station.id, new Set());
      junctionLocations.get(station.id).add(key);
    }
    for (let segment = 0; segment < line.legKm.length; segment++) {
      const key = `${line.mode}:${line.infrastructureFamily}:` + [coordinateKey(line.stations[segment]), coordinateKey(line.stations[segment + 1])].sort().join('|');
      if (!uniqueLegs.has(key)) uniqueLegs.set(key, { km: line.legKm[segment], lines: new Set() });
      uniqueLegs.get(key).km = Math.max(uniqueLegs.get(key).km, line.legKm[segment]);
      uniqueLegs.get(key).lines.add(index);
    }
  }
  if (!valid) warnings.push('Include a route with two distinct stops.');
  if ([...junctionLocations.values()].some(locations => locations.size > 1)) warnings.push('Some station IDs have different coordinates across lines; those locations do not connect for transfers.');
  // Include broken enabled routes even when the other lines can still run.
  // Shared tracks can appear in more than one through service.
  const stopChecks = [], seenPairs = new Set();
  for (const line of lineResults) {
    if (!line.enabled) continue;
    for (const warning of line.warnings) warnings.push(`${line.shortName}: ${warning}`);
    for (const check of line.stopChecks) {
      const a = line.stations[check.index], b = line.stations[check.index+1];
      const key = [line.mode, line.infrastructureFamily, check.code,
        ...[a,b].map(s => s.id+'@'+coordinateKey(s)).sort()].join('|');
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      const owner = inputLines.find(x => line.physicalLineIds.includes(x.id)
        && x.stations?.some((s,i) => s.id === a.id && x.stations[i+1]?.id === b.id));
      stopChecks.push({...check, lineId:owner?.id ?? line.id, lineName:owner?.name ?? line.name});
    }
  }
  const lanePlan=normalizeLanes(suppliedLanes);
  const calendar=laneCalendar(lanePlan,dayType,config.carOccupancy);
  const totalWeight = sum(demandMarkets.map(market => market.weight));
  const markets = demandMarkets.map(market => {
    const demandPeople = config.demandTrips * market.weight / totalWeight;
    const driverDemandPeople = demandPeople * (1 - existingTransitShare), existingTransitDemandPeople = demandPeople * existingTransitShare;
    const roadKm = marketRoadKm(market, config);
    return { ...market, demandPeople, driverDemandPeople, existingTransitDemandPeople, baselineCarTrips: driverDemandPeople / config.carOccupancy, roadKm,
      laneSections:marketSections(market.origin,market.destination),
      referenceDrive:roadKm / config.carSpeedKmh * 60, carMinutes: roadKm / config.carSpeedKmh * 60 + config.parkingMinutes,
      carPersonMinutes:0, allDriveMinutes:0, served: false, railPassengerTrips: 0, newTransitPassengerTrips: 0, existingTransitPassengerTrips: 0,
      capacityUnservedPeople: 0, offHoursUnservedPeople: 0, passengerMinutes: 0, transferPassengerTrips: 0, transferCount: 0,
      // Keep the actual hourly allocations for the flow map, including direction.
      movements: Array.from({length:24},()=>[{},{}]),
      hourlyRailPassengerTrips: Array(24).fill(0), paths: [], lineIds: [], potentialShare: 0, coverage: 0, railMinutes: null };
  });
  // Choose a path once for each set of open lines. Its transit times are
  // unchanged by road rules. Reprice the driver's outside option per interval
  // before applying fare response and the directional train/bus capacity caps.
  function driveMinutes(market,reverse,snapshot) {
    return config.parkingMinutes+market.referenceDrive*tripFactor(market.laneSections,reverse,market.roadKm,snapshot);
  }
  function reprice(path,minutes,original){
    if(!path||minutes===original)return path;
    return {...path,potentialShare:path.ceiling/(1+Math.exp(clamp((path.railMinutes-minutes)/config.choiceSensitivityMinutes,-50,50)))};
  }
  const pathCache = new Map();
  function pathsFor(available) {
    const key = [...available].sort((a, b) => a - b).join(',');
    if (pathCache.has(key)) return pathCache.get(key);
    const graph = makeGraph(lineResults, available, config, transferLinks);
    const paths = markets.map(market => [
      bestMarketPath(market.origin, market.destination, market.carMinutes, graph, lineResults, config),
      bestMarketPath(market.destination, market.origin, market.carMinutes, graph, lineResults, config),
    ]);
    pathCache.set(key, paths);
    return paths;
  }
  const fullPaths = pathsFor(activeSet);
  markets.forEach((market, index) => {
    const paths = fullPaths[index].filter(Boolean);
    market.served = paths.length > 0;
    market.potentialShare = paths.length ? Math.max(...paths.map(path => path.potentialShare)) : 0;
    market.coverage = paths.length ? Math.max(...paths.map(path => path.coverage)) : 0;
  });
  const segmentLoads = active.flatMap(lineIndex => lineResults[lineIndex].legKm.map((km, index) => ({ lineId: lineResults[lineIndex].id, lineIndex, index, km,
    fromStationId: lineResults[lineIndex].stations[index].id, toStationId: lineResults[lineIndex].stations[index + 1].id,
    fromName: lineResults[lineIndex].stations[index].name, toName: lineResults[lineIndex].stations[index + 1].name,
    hourlyForwardPassengers: Array(24).fill(0), hourlyReversePassengers: Array(24).fill(0), hourlyForwardPotential: Array(24).fill(0), hourlyReversePotential: Array(24).fill(0), hourlyCapacity: Array(24).fill(0),
    peakForwardPassengers: 0, peakReversePassengers: 0, peakUtilization: 0, peakPotentialUtilization: 0 })));
  const segmentMap = new Map(segmentLoads.map(segment => [`${segment.lineIndex}:${segment.index}`, segment]));
  let peakUtilization = 0, peakPotentialUtilization = 0;
  // The growth study redistributes a fixed day's trips across hours. Existing
  // callers retain the original hourly profile and exactly the same arithmetic.
  const suppliedProfile = Array.isArray(hourlyProfile) && hourlyProfile.length === 24
    && Array.from(hourlyProfile).every(n => Number.isFinite(n) && n >= 0);
  const mass = suppliedProfile ? sum(hourlyProfile) : 0;
  const demandShape = mass > 0 && Number.isFinite(mass)
    ? hourlyProfile.map(n => n / mass) : SYNTHETIC_HOURLY_PROFILE;
  // Keep the underlying demand and peak weights fixed when a different lane
  // schedule subdivides a period. Changing one ramp must not change unrelated
  // trips, or change a forecast before the edited lane starts operating.
  const standardCuts=laneCalendar(null,dayType).cuts;
  const allocationWindows=[];
  const hourly = Array.from({ length: 24 }, (_, hour) => {
    const demandPeople = config.demandTrips * demandShape[hour];
    const driverDemandPeople = demandPeople * (1 - existingTransitShare), existingTransitDemandPeople = demandPeople * existingTransitShare;
    const baselineCarTrips = driverDemandPeople / config.carOccupancy;
    const forwardShare = 0.5 + 0.35 * Math.tanh((13 - (hour + 0.5)) / 3);
    const cuts = new Set([hour, hour + 1]);
    for(const t of standardCuts)if(t>hour&&t<hour+1)cuts.add(t);
    for (const index of active) for (const bound of [lineResults[index].operations.serviceStartHour, lineResults[index].operations.serviceEndHour]) if (bound > hour && bound < hour + 1) cuts.add(bound);
    const standard = [...cuts].sort((a, b) => a - b);
    for(const t of calendar.cuts)if(t>hour&&t<hour+1)cuts.add(t);
    const boundaries = [...cuts].sort((a, b) => a - b);
    let railPassengerTrips = 0, newTransitPassengerTrips = 0, existingTransitPassengerTrips = 0, capacityUnservedPeople = 0, offHoursUnservedPeople = 0, serviceOpenFraction = 0;
    const hourLoads = new Map(), hourPotential = new Map();
    for (let interval = 1; interval < boundaries.length; interval++) {
      const start = boundaries[interval - 1], end = boundaries[interval], duration = end - start, middle = (start + end) / 2;
      const available = new Set(active.filter(index => middle >= lineResults[index].operations.serviceStartHour && middle < lineResults[index].operations.serviceEndHour));
      // Save the share of drivers served in this exact time slice. A 5:30
      // lane opening must not affect 5:15 via interpolation of hourly totals.
      const shares=Object.create(null);
      allocationWindows.push({start,end,shares});
      const periodEnd=standard.findIndex(t=>t>middle);
      const snapshot={...calendar.at(middle),hour:(standard[periodEnd-1]+standard[periodEnd])/2};
      const paths = pathsFor(available), requests = [], loads = new Map();
      if (available.size) serviceOpenFraction += duration;
      for (let marketIndex = 0; marketIndex < markets.length; marketIndex++) for (let reverse = 0; reverse < 2; reverse++) {
        const market = markets[marketIndex], original=paths[marketIndex][reverse];
        const minutes=driveMinutes(market,reverse,snapshot);
        const path=reprice(original,minutes,market.carMinutes);
        const people = market.demandPeople * demandShape[hour] * duration * (reverse ? 1 - forwardShare : forwardShare);
        market.allDriveMinutes+=people*minutes;
        market.carPersonMinutes+=people*(1-existingTransitShare)*minutes;
        const quote = fares && path ? fares.quote(path) : null;
        const newPassengers = people * (1 - existingTransitShare) * (quote?.driver ?? path?.potentialShare ?? 0);
        const existingPassengers = people * existingTransitShare * (quote?.retained ?? path?.coverage ?? 0);
        const potential = newPassengers + existingPassengers;
        const allDay=fullPaths[marketIndex][reverse];
        const full = allDay===original ? path : reprice(allDay,minutes,market.carMinutes);
        const fullShare = fares && full ? fares.quote(full).driver : full?.potentialShare || 0;
        const closed = Math.max(0, people * (1 - existingTransitShare) * fullShare - newPassengers);
        market.offHoursUnservedPeople += closed; offHoursUnservedPeople += closed;
        const split=market.movements[hour][reverse];
        split.car=(split.car||0)+people*(1-existingTransitShare);
        if (!path || potential <= 0) continue;
        requests.push({ market, split, path, people, minutes, passengers: potential, newPassengers, existingPassengers });
        for (const edge of path.resources) loads.set(edge.resource, (loads.get(edge.resource) || 0) + potential);
      }
      const allocated = new Map();
      for (const { market, split, path, people, minutes, passengers, newPassengers, existingPassengers } of requests) {
        let scale = 1;
        for (const edge of path.resources) scale = Math.min(scale, lineResults[edge.lineIndex].operations.passengerCapacityPerHour * duration / loads.get(edge.resource));
        const carried = passengers * clamp(scale, 0, 1), notCarried = passengers - carried;
        const carriedNew = newPassengers * clamp(scale, 0, 1), carriedExisting = existingPassengers * clamp(scale, 0, 1);
        market.carPersonMinutes-=carriedNew*minutes;
        fares?.record(path, people * (1 - existingTransitShare), people * existingTransitShare, clamp(scale, 0, 1));
        // Offline case studies can match service intervals after the capacity check.
        onAllocation?.(market.id, split === market.movements[hour][1], start, end,
          carriedExisting, carriedNew, path, lineResults[path.lineIndices[0]].config.headwayMinutes / 2);
        const modes=path.lineIndices.map(i=>lineResults[i].mode);
        const mode=modes.includes('ferry')?'ferry':modes.includes('rail')?'rail':'bus';
        split[mode]=(split[mode]||0)+carried;
        split.car=Math.max(0,split.car-carriedNew);
        railPassengerTrips += carried; capacityUnservedPeople += notCarried;
        newTransitPassengerTrips += carriedNew; existingTransitPassengerTrips += carriedExisting;
        market.railPassengerTrips += carried; market.capacityUnservedPeople += notCarried;
        market.newTransitPassengerTrips += carriedNew; market.existingTransitPassengerTrips += carriedExisting;
        market.hourlyRailPassengerTrips[hour] += carried; market.passengerMinutes += carried * path.railMinutes;
        market.transferPassengerTrips += path.transfers ? carried : 0; market.transferCount += carried * path.transfers;
        for (const edge of path.resources) allocated.set(edge.resource, (allocated.get(edge.resource) || 0) + carried);
        const lineSet = [...new Set(path.lineIndices)];
        for (let boarding = 0; boarding < path.lineIndices.length; boarding++) {
          const lineIndex = path.lineIndices[boarding];
          const line = lineResults[lineIndex];
          line.passengerBoardings += carried; line.hourlyPassengerBoardings[hour] += carried;
          line.newTransitPassengerBoardings += carriedNew; line.existingTransitPassengerBoardings += carriedExisting;
          line.passengerMinutes += carried * path.railMinutes;
          if (boarding > 0) line.transferBoardings += carried;
        }
        for (const lineIndex of lineSet) {
          const line = lineResults[lineIndex];
          line.attributedPassengerTrips += carried / lineSet.length;
          line.attributedNewTransitPassengerTrips += carriedNew / lineSet.length;
          line.hourlyAttributedPassengerTrips[hour] += carried / lineSet.length;
          line.hourlyAttributedNewTransitPassengerTrips[hour] += carriedNew / lineSet.length;
          if(driverDemandPeople>0)shares[line.id]=(shares[line.id]||0)+carriedNew/(lineSet.length*driverDemandPeople*duration);
          line.attributedAvoidedVehicleKm += carriedNew / config.carOccupancy * market.roadKm / lineSet.length;
        }
        const pathKey = `${path.originStationId}|${path.destinationStationId}|${path.lineIds.join('>')}|${path.transferLinkIds.join('>')}`;
        let recorded = market.paths.find(item => item.key === pathKey);
        if (!recorded) {
          recorded = { key: pathKey, originStationId: path.originStationId, destinationStationId: path.destinationStationId,
            lineIds: path.lineIds, transfers: path.transfers, transferLinkIds: path.transferLinkIds, breakdown: path.breakdown, legs: path.legs,
            railMinutes: path.railMinutes, share: path.potentialShare, railPassengerTrips: 0, newTransitPassengerTrips: 0, existingTransitPassengerTrips: 0 };
          market.paths.push(recorded);
        }
        recorded.railPassengerTrips += carried;
        recorded.newTransitPassengerTrips += carriedNew; recorded.existingTransitPassengerTrips += carriedExisting;
      }
      for (const [resource, potential] of loads) {
        const [lineIndex, segmentIndex, direction] = resource.split(':').map(Number);
        const capacity = lineResults[lineIndex].operations.passengerCapacityPerHour * duration;
        const carried = allocated.get(resource) || 0, segment = segmentMap.get(`${lineIndex}:${segmentIndex}`);
        const utilization = capacity ? carried / capacity : 0, potentialUtilization = capacity ? potential / capacity : 0;
        peakUtilization = Math.max(peakUtilization, utilization); peakPotentialUtilization = Math.max(peakPotentialUtilization, potentialUtilization);
        segment.peakUtilization = Math.max(segment.peakUtilization, utilization);
        // Service windows sometimes open partway through an hour. Keep the
        // exact direction and interval behind the peak before hourly averaging.
        if (onSegmentLoad) {
          onSegmentLoad({lineIndex, segmentIndex, direction, start, end, potential, carried, capacity, potentialUtilization});
        }
        segment.peakPotentialUtilization = Math.max(segment.peakPotentialUtilization, potentialUtilization);
        hourLoads.set(resource, (hourLoads.get(resource) || 0) + carried);
        hourPotential.set(resource, (hourPotential.get(resource) || 0) + potential);
      }
    }
    for (const [resource, passengers] of hourLoads) {
      const [lineIndex, segmentIndex, direction] = resource.split(':').map(Number), segment = segmentMap.get(`${lineIndex}:${segmentIndex}`);
      const field = direction === 0 ? 'peakForwardPassengers' : 'peakReversePassengers';
      segment[field] = Math.max(segment[field], passengers);
      segment[direction === 0 ? 'hourlyForwardPassengers' : 'hourlyReversePassengers'][hour] = passengers;
      segment[direction === 0 ? 'hourlyForwardPotential' : 'hourlyReversePotential'][hour] = hourPotential.get(resource) || 0;
    }
    for (const segment of segmentLoads) { const line = lineResults[segment.lineIndex]; segment.hourlyCapacity[hour] = line.operations.passengerCapacityPerHour * clamp(Math.min(hour + 1, line.operations.serviceEndHour) - Math.max(hour, line.operations.serviceStartHour), 0, 1); }
    const divertedCarTrips = newTransitPassengerTrips / config.carOccupancy;
    return { hour, demandPeople, driverDemandPeople, existingTransitDemandPeople, newTransitPassengerTrips, existingTransitPassengerTrips, existingTransitUnservedPeople: Math.max(0, existingTransitDemandPeople - existingTransitPassengerTrips), baselineCarTrips, carTrips: baselineCarTrips - divertedCarTrips, railPassengerTrips, divertedCarTrips,
      carReductionPct: baselineCarTrips ? 100 * divertedCarTrips / baselineCarTrips : 0, capacityUnservedPeople, offHoursUnservedPeople, serviceOpenFraction };
  });
  for (const market of markets) {
    if(market.demandPeople)market.carMinutes=market.allDriveMinutes/market.demandPeople;
    market.amDrive=driveMinutes(market,false,calendar.at(7.5));
    market.pmDrive=driveMinutes(market,true,calendar.at(17.5));
    market.driverCohortMinutes=market.carPersonMinutes+sum(market.paths.map(p=>p.newTransitPassengerTrips*p.railMinutes));
    market.divertedCarTrips = market.newTransitPassengerTrips / config.carOccupancy;
    market.existingTransitUnservedPeople = Math.max(0, market.existingTransitDemandPeople - market.existingTransitPassengerTrips);
    market.carTrips = market.baselineCarTrips - market.divertedCarTrips;
    market.divertedShare = market.driverDemandPeople ? market.newTransitPassengerTrips / market.driverDemandPeople : 0;
    market.carReductionPct = market.divertedShare * 100;
    market.railMinutes = market.railPassengerTrips ? market.passengerMinutes / market.railPassengerTrips : null;
    market.averageTransfers = market.railPassengerTrips ? market.transferCount / market.railPassengerTrips : 0;
    market.lineIds = [...new Set(market.paths.filter(path => path.railPassengerTrips > 0).flatMap(path => path.lineIds))];
  }
  const railPassengerTrips = sum(markets.map(market => market.railPassengerTrips));
  const newTransitPassengerTrips = sum(markets.map(market => market.newTransitPassengerTrips)), existingTransitPassengerTrips = sum(markets.map(market => market.existingTransitPassengerTrips));
  const existingTransitDemandPeople = config.demandTrips * existingTransitShare, driverDemandPeople = config.demandTrips * (1 - existingTransitShare);
  const existingTransitUnservedPeople = Math.max(0, existingTransitDemandPeople - existingTransitPassengerTrips);
  const divertedCarTrips = newTransitPassengerTrips / config.carOccupancy, baselineCarTrips = driverDemandPeople / config.carOccupancy;
  const baselineCarVehicleKm = sum(markets.map(market => market.baselineCarTrips * market.roadKm));
  const avoidedVehicleKm = sum(markets.map(market => market.divertedCarTrips * market.roadKm));
  const passengerMinutes = sum(markets.map(market => market.passengerMinutes));
  const baselineAverageMinutes = existingTransitShare > 0 ? null : config.demandTrips ? sum(markets.map(market => market.demandPeople * market.carMinutes)) / config.demandTrips : 0;
  const designAverageMinutes = existingTransitUnservedPeople > 1e-7 ? null : config.demandTrips ? (sum(markets.map(market => market.carPersonMinutes)) + passengerMinutes) / config.demandTrips : 0;
  const capacityUnservedPeople = sum(markets.map(market => market.capacityUnservedPeople));
  const offHoursUnservedPeople = sum(markets.map(market => market.offHoursUnservedPeople));
  const routeKm = sum([...uniqueLegs.values()].map(leg => leg.km)), stationCount = uniqueStations.size;
  const allocations = lineResults.map(() => zeroBreakdown());
  // Different modes need different facilities even at a transfer stop. Within
  // one mode, shared works use the highest stated unit cost, divided equally.
  for (const leg of uniqueLegs.values()) {
    const rate = Math.max(...[...leg.lines].map(index => lineResults[index].config.guidewayCostPerKm));
    for (const index of leg.lines) allocations[index].guideway += leg.km * rate / leg.lines.size;
  }
  for (const stop of stationInfrastructure.values()) {
    const price = Math.max(...[...stop.lines].map(index => { const line = lineResults[index], allowance = line.stationPlatformAllowances[stop.stationId]; return line.config.stationCost * (allowance && !allowance.existing ? allowance.meters / 80 : 1); }));
    for (const index of stop.lines) allocations[index].stations += price / stop.lines.size;
  }
  const railFamilies = new Map();
  for (const index of active) { const line = lineResults[index]; if (line.mode !== 'rail') continue; const key = line.infrastructureFamily; if (!railFamilies.has(key)) railFamilies.set(key, []); railFamilies.get(key).push(index); }
  const facilitiesShare = (index, field) => { const line = lineResults[index]; if (line.mode !== 'rail') return line.config[field]; const members = railFamilies.get(line.infrastructureFamily); return Math.max(...members.map(member => lineResults[member].config[field])) / members.length; };
  for (const index of active) {
    const line = lineResults[index];
    allocations[index].fleet = line.operations.trainsRequired * line.config.trainCost;
    allocations[index].depot = facilitiesShare(index, 'depotCost');
  }
  const breakdown = zeroBreakdown();
  for (const item of allocations) for (const key of Object.keys(breakdown)) breakdown[key] += item[key];
  const trainKmPerYear = sum(active.map(index => lineResults[index].operations.trainKmPerYear));
  const operatingAllocations = lineResults.map((line, index) => activeSet.has(index)
    ? line.operations.trainKmPerYear * line.config.operatingCostPerTrainKm
      + (allocations[index].guideway + allocations[index].stations) * line.config.maintenanceRate
      + facilitiesShare(index, 'annualFixedOperations')
    : 0);
  // These expenses apply once to the whole network, never to each line.
  const ledger = fares?.finish(config.demandDays);
  const expenses = fareExpenses(sum(operatingAllocations), ledger?.plan);
  const annualOperating = expenses.operating;
  const annualDrivingCostSaved = avoidedVehicleKm * config.drivingCostPerKm * config.demandDays;
  const costs = costResult(breakdown, annualOperating, annualDrivingCostSaved, config, baselineCarVehicleKm * config.drivingCostPerKm * config.demandDays);
  costs.annualScheduled = expenses.annualScheduled;
  for (let index = 0; index < lineResults.length; index++) {
    const line = lineResults[index], enabled = activeSet.has(index), allocated = allocations[index];
    line.attributedDrivingSavings = line.attributedAvoidedVehicleKm * config.drivingCostPerKm * config.demandDays;
    line.costs = costResult(allocated, operatingAllocations[index], line.attributedDrivingSavings, config);
    // The road-only driving baseline belongs to the whole OD market. There is
    // no unique baseline vehicle-cost allocation to a line before it exists.
    line.costs.annualDrivingCostBaseline = null;
    line.costs.annualDrivingCostDesign = null;
    line.segmentLoads = segmentLoads.filter(segment => segment.lineIndex === index);
    const peak = line.segmentLoads.length ? Math.max(...line.segmentLoads.map(segment => segment.peakUtilization)) : 0;
    const potentialPeak = line.segmentLoads.length ? Math.max(...line.segmentLoads.map(segment => segment.peakPotentialUtilization)) : 0;
    if (!enabled) for (const key of ['operatingTrains', 'trainsRequired', 'spareTrains', 'trainKmPerYear', 'passengerCapacityPerHour']) line.operations[key] = 0;
    line.operations.peakUtilization = peak; line.operations.peakPotentialUtilization = potentialPeak;
    line.design = { ...line.design, railPassengerTrips: line.passengerBoardings, passengerBoardings: line.passengerBoardings,
      attributedPassengerTrips: line.attributedPassengerTrips, newTransitPassengerTrips: line.attributedNewTransitPassengerTrips,
      existingTransitPassengerTrips: line.attributedPassengerTrips - line.attributedNewTransitPassengerTrips,
      divertedCarTrips: line.attributedNewTransitPassengerTrips / config.carOccupancy,
      carTrips: baselineCarTrips - line.attributedNewTransitPassengerTrips / config.carOccupancy,
      carReductionPct: driverDemandPeople ? 100 * line.attributedNewTransitPassengerTrips / driverDemandPeople : 0,
      railTravelMinutes: line.passengerBoardings ? line.passengerMinutes / line.passengerBoardings : null,
      avoidedVehicleKm: line.attributedAvoidedVehicleKm, carVehicleKm: baselineCarVehicleKm - line.attributedAvoidedVehicleKm,
      passengerCapacityPerHour: line.operations.passengerCapacityPerHour, peakUtilization: peak, peakPotentialUtilization: potentialPeak,
      capacityUnservedPeople: null, offHoursUnservedPeople: null, avgTravelMinutes: null };
    line.hourly = hourly.map((hour, h) => ({ ...hour, railPassengerTrips: line.hourlyPassengerBoardings[h],
      passengerBoardings: line.hourlyPassengerBoardings[h], attributedPassengerTrips: line.hourlyAttributedPassengerTrips[h],
      newTransitPassengerTrips: line.hourlyAttributedNewTransitPassengerTrips[h], existingTransitPassengerTrips: line.hourlyAttributedPassengerTrips[h] - line.hourlyAttributedNewTransitPassengerTrips[h],
      divertedCarTrips: line.hourlyAttributedNewTransitPassengerTrips[h] / config.carOccupancy,
      carTrips: hour.baselineCarTrips - line.hourlyAttributedNewTransitPassengerTrips[h] / config.carOccupancy,
      carReductionPct: hour.driverDemandPeople ? 100 * line.hourlyAttributedNewTransitPassengerTrips[h] / hour.driverDemandPeople : 0,
      capacityUnservedPeople: null, offHoursUnservedPeople: null,
      serviceOpenFraction: enabled ? clamp(Math.min(h + 1, line.operations.serviceEndHour) - Math.max(h, line.operations.serviceStartHour), 0, 1) : 0 }));
    line.markets = markets.filter(market => market.lineIds.includes(line.id));
    line.design.coveredDemandPeople = sum(line.markets.map(market => market.demandPeople));
    line.metadata = { ...line.metadata, model: 'synthetic-transit-network-line-v2', mode: line.mode, passengerUnit: 'boardings on this line; transferring journeys can appear on multiple lines',
      attributedBenefitUnit: 'network journey benefit divided equally among its distinct lines', costBasis: 'allocated share of unique network infrastructure and mode-specific facilities plus this line’s fleet/operations' };
  }
  if (valid && !markets.some(market => market.served)) warnings.push('No travel market has a connected station path serving both endpoints.');
  if (capacityUnservedPeople > 0.5) warnings.push(`${Math.round(capacityUnservedPeople).toLocaleString('en-US')} daily ${Math.round(capacityUnservedPeople)===1?'trip exceeds':'trips exceed'} capacity.`);
  const served = active.filter(index => lineResults[index].config.serviceHours > 0);
  const capacitySum = sum(active.map(index => lineResults[index].operations.passengerCapacityPerHour));
  const result = { valid, config, dayType, lanePlan, allocationWindows, existingTransitShare, ...(ledger ? { fares: ledger } : {}), warnings, stopChecks, lineResults, transferLinks, activeLineCount: active.length, routeKm, stationCount,
    stations: [...uniqueStations.values()].map(stop => stop.station), markets, hourly, segmentLoads,
    baseline: { carTrips: baselineCarTrips, carVehicleKm: baselineCarVehicleKm, avgTravelMinutes: baselineAverageMinutes, personTrips: config.demandTrips, driverDemandPeople, existingTransitDemandPeople },
    design: { carTrips: baselineCarTrips - divertedCarTrips, railPassengerTrips, newTransitPassengerTrips, driverToTransitPassengerTrips: newTransitPassengerTrips,
      existingTransitPassengerTrips, existingTransitDemandPeople, existingTransitUnservedPeople, driverDemandPeople, divertedCarTrips,
      carReductionPct: baselineCarTrips ? 100 * divertedCarTrips / baselineCarTrips : 0,
      avgTravelMinutes: designAverageMinutes, railTravelMinutes: railPassengerTrips ? passengerMinutes / railPassengerTrips : null,
      passengerCapacityPerHour: capacitySum, carVehicleKm: baselineCarVehicleKm - avoidedVehicleKm, avoidedVehicleKm,
      capacityUnservedPeople, offHoursUnservedPeople, coveredDemandPeople: sum(markets.filter(market => market.served).map(market => market.demandPeople)),
      transferPassengerTrips: sum(markets.map(market => market.transferPassengerTrips)), peakUtilization, peakPotentialUtilization },
    operations: { oneWayMinutes: null, roundTripMinutes: null, operatingTrains: sum(active.map(index => lineResults[index].operations.operatingTrains)),
      trainsRequired: sum(active.map(index => lineResults[index].operations.trainsRequired)), spareTrains: sum(active.map(index => lineResults[index].operations.spareTrains)),
      trainKmPerYear, passengerCapacityPerHour: capacitySum, capacityBasis: 'sum of line capacities, not network throughput', peakUtilization, peakPotentialUtilization,
      serviceStartHour: served.length ? Math.min(...served.map(index => lineResults[index].operations.serviceStartHour)) : null,
      serviceEndHour: served.length ? Math.max(...served.map(index => lineResults[index].operations.serviceEndHour)) : null },
    costs, methodology: NETWORK_METHODOLOGY,
    metadata: { model: 'synthetic-transit-network-v3', demandUnit: 'one-way person trips per synthetic day', tripUnit: 'one-way vehicle trips per synthetic day', accessMode: config.accessMode,
      cohortBasis: 'Existing-transit share is a scenario assumption. Both cohorts consume shared seats; only former drivers avoid car trips. Unserved existing riders are reported separately, never reassigned to cars.',
      currency: 'USD', demandSource: 'invented weighted neighborhood pairs and hourly profile', currentTrafficCalibrated: false,
      baselineDescription: 'The same synthetic car-travel market without this proposed network', geometryDescription: 'unique route links per mode; supplied paths or straight stop links × editable alignment factor; not engineered alignments',
      linePassengerUnit: 'line boardings may include the same transferring journey on multiple lines; aggregate transit trips count each journey once' } };
  if (railService) result.railService = railServiceReport(railService, result);
  return result;
}

function busiestSegment(segments) {
  let busiest = null;
  for (const segment of segments) for (let hour = 0; hour < 24; hour++) for (const direction of ['forward', 'reverse']) {
    const passengers = segment[direction === 'forward' ? 'hourlyForwardPassengers' : 'hourlyReversePassengers'][hour];
    const potentialPassengers = segment[direction === 'forward' ? 'hourlyForwardPotential' : 'hourlyReversePotential'][hour];
    if (busiest && busiest.potentialPassengers >= potentialPassengers) continue;
    const capacity = segment.hourlyCapacity[hour];
    busiest = { lineId: segment.lineId, lineIds: segment.lineIds || [segment.lineId], fromStationId: direction === 'forward' ? segment.fromStationId : segment.toStationId,
      toStationId: direction === 'forward' ? segment.toStationId : segment.fromStationId,
      fromName: direction === 'forward' ? segment.fromName : segment.toName, toName: direction === 'forward' ? segment.toName : segment.fromName,
      hour, direction, passengers, potentialPassengers, capacity, utilization: capacity ? passengers / capacity : 0,
      potentialUtilization: capacity ? potentialPassengers / capacity : 0 };
  }
  return busiest?.potentialPassengers > 0 ? busiest : null;
}

function railServiceReport(prepared, result) {
  const railLines = result.lineResults.filter(line => line.mode === 'rail');
  const passengerTrips = result.design.railPassengerTrips;
  const paths = result.markets.flatMap(market => market.paths);
  const services = prepared.services.map(service => {
    const line = railLines.find(line => line.id === service.id);
    return { ...service, destination: line?.stations.at(-1)?.name, passengerCapacityPerHour: line?.operations.passengerCapacityPerHour || 0,
      trainsRequired: line?.operations.trainsRequired || 0, operatingTrains: line?.operations.operatingTrains || 0,
      annualOperating: line?.costs.annualOperating || 0, passengerBoardings: line?.passengerBoardings || 0,
      peakUtilization: line?.operations.peakUtilization || 0, peakPotentialUtilization: line?.operations.peakPotentialUtilization || 0,
      departureOffsetsMinutes: line?.departureOffsetsMinutes, busiestSegment: busiestSegment(line?.segmentLoads || []) };
  });
  const trackGroups = new Map();
  for (const line of railLines.filter(line => line.enabled)) for (const segment of line.segmentLoads) {
    const a = line.stations[segment.index], b = line.stations[segment.index + 1];
    const key = `${line.infrastructureFamily}:` + [coordinateKey(a), coordinateKey(b)].sort().join('|');
    if (!trackGroups.has(key)) trackGroups.set(key, { ...segment, lineIds: [], hourlyForwardPassengers: Array(24).fill(0), hourlyReversePassengers: Array(24).fill(0), hourlyForwardPotential: Array(24).fill(0), hourlyReversePotential: Array(24).fill(0), hourlyCapacity: Array(24).fill(0) });
    const group = trackGroups.get(key), reverse = group.fromStationId !== a.id;
    group.lineIds.push(line.id);
    for (let hour = 0; hour < 24; hour++) {
      group.hourlyForwardPassengers[hour] += segment[reverse ? 'hourlyReversePassengers' : 'hourlyForwardPassengers'][hour];
      group.hourlyReversePassengers[hour] += segment[reverse ? 'hourlyForwardPassengers' : 'hourlyReversePassengers'][hour];
      group.hourlyForwardPotential[hour] += segment[reverse ? 'hourlyReversePotential' : 'hourlyForwardPotential'][hour];
      group.hourlyReversePotential[hour] += segment[reverse ? 'hourlyForwardPotential' : 'hourlyReversePotential'][hour];
      group.hourlyCapacity[hour] += segment.hourlyCapacity[hour];
    }
  }
  const trackSegmentLoads = [...trackGroups.values()];
  const sharedTrack = prepared.sharedTrack ? { ...prepared.sharedTrack,
    capacityPerHour: prepared.sharedTrack.blocked || !prepared.sharedTrack.overlapHours ? 0 : sum(services.filter(service => prepared.sharedTrack.lineIds.includes(service.id)).map(service => service.passengerCapacityPerHour)),
  } : null;
  const station = id => result.stations.find(stop => stop.id === id);
  const journeys = ['hawaiikai', 'alamoana'].map(id => {
    const origin = station('haleiwa'), destination = station(id);
    const railOnly = { ...result, config: { ...result.config, catchmentKm: 0.0001 }, lineResults: result.lineResults.map(line => ({ ...line, enabled: line.enabled && line.mode === 'rail' })) };
    const journey = origin && destination ? previewTransitJourney({ result: railOnly, origin, destination, hour: 12, viaLineId: 'northShore' }) : null;
    return { originId: 'haleiwa', destinationId: id, originName: origin?.name || 'Haleʻiwa', destinationName: destination?.name || (id === 'hawaiikai' ? 'Hawaiʻi Kai' : 'Ala Moana'), hour: 12,
      available: !!journey, transfers: journey?.transfers ?? null, waitMinutes: journey?.breakdown.waitMinutes ?? null,
      rideMinutes: journey?.breakdown.rideMinutes ?? null, inVehicleMinutes: journey?.breakdown.rideMinutes ?? null, totalMinutes: journey?.railMinutes ?? null, lineIds: journey?.lineIds || [] };
  });
  return { ...prepared, services, sharedTrack, journeys, trackSegmentLoads, summary: {
    averageWaitMinutes: passengerTrips ? sum(paths.map(path => path.railPassengerTrips * path.breakdown.waitMinutes)) / passengerTrips : null,
    averageTransfers: passengerTrips ? sum(paths.map(path => path.railPassengerTrips * path.transfers)) / passengerTrips : null,
    railTravelMinutes: result.design.railTravelMinutes, railPassengerTrips: passengerTrips,
    trainsRequired: sum(railLines.map(line => line.operations.trainsRequired)), operatingTrains: sum(railLines.map(line => line.operations.operatingTrains)),
    annualOperating: sum(railLines.map(line => line.costs.annualOperating)), busiestSegment: busiestSegment(trackSegmentLoads),
    waitBasis: 'Passenger-weighted wait for the selected service. Parallel services are not pooled in journey routing.',
  } };
}
