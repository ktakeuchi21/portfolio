import { driveGraph, accessGraph } from './motion-routing.js?v=5.7.0';
import { doorTrip } from './journeys.js?v=5.11.0';
import { masksFor, timetables, xy, dist } from './motion-model.js?v=5.9.0';
import { evaluateRailTraffic } from './rail-traffic.js?v=5.7.0';
import { serviceDay } from './trip-context.js?v=5.6.0';

const graphs = new WeakMap();
function graph(roads, extra) {
  let cached = graphs.get(roads);
  if (!cached) {
    cached = new Map();
    graphs.set(roads, cached);
  }
  const key = extra?.id ?? 'original';
  if (!cached.has(key)) cached.set(key, driveGraph(extra ? [...roads, ...extra.openedRoadModel.roads] : roads));
  return cached.get(key);
}
// The optional road uses the extension's two real inventory anchors.
// Include it only for everyday public access, with the same congestion curve as the map.
export function roadRoute(data, pair, projects) {
  const proposal = projects?.makakilo;
  const line =
    proposal?.enabled &&
    proposal.accessMode !== 'emergency' &&
    data.context?.projects.find((p) => p.id === 'makakilo' && p.ready);
  const snap = pair.design.roads;
  if (!line) return { graph: graph(data.model.roads), roads: snap };
  const volume = pair.roadProjects?.projects.find((p) => p.id === line.id)?.divertedCarsPerHour || 0;
  const speed = proposal.speedMph / (1 + 0.45 * (volume / proposal.capacityPerHour) ** 4);
  return {
    graph: graph(data.model.roads, line),
    roads: { segments: [...snap.segments, ...line.openedRoadModel.roads.map(() => ({ speed }))] },
  };
}
export function createTripRouter(data) {
  const { model, gt, flow, context } = data;
  const streets = graph(model.roads);
  const scheduled = accessGraph(gt);
  const proximity = new Map();
  const masks = (result, hour) => {
    const radius = result.config.catchmentKm || 3;
    if (!proximity.has(radius)) proximity.set(radius, masksFor(model.roads, radius));
    return proximity.get(radius)(result, hour);
  };
  let plan;
  return function route(market, network) {
    const { date, time, origin, destination } = market;
    if (!origin || !destination || dist(xy(origin), xy(destination)) < 0.03)
      throw new Error('Choose two different places.');
    const { result, reference, projects, settings, proposalsOnly } = network;
    const hour = time / 3600;
    let current = network.current,
      design;
    if (result) {
      const pair = evaluateRailTraffic({
        roadModel: model,
        flowModel: flow,
        dayType: serviceDay(date),
        hour,
        markerWeight: 20,
        result,
        proximity: masks(result, hour),
        baselineResult: reference,
        baselineProximity: masks(reference, hour),
        ...(projects?.makakilo?.enabled ? { roadProjects: projects, roadProjectsContext: context } : {}),
      });
      current = pair.baseline.roads;
      if (plan?.result !== result || plan.proposalsOnly !== proposalsOnly) {
        plan = {
          result,
          proposalsOnly,
          service: accessGraph(
            gt,
            timetables(result),
            result.transferLinks,
            result.config.walkSpeedKmh,
            settings.walkCatchmentKm,
            settings.stationOverrides,
            proposalsOnly,
          ),
        };
      }
      const roads = roadRoute(data, pair, projects);
      design = doorTrip(roads.graph, plan.service, market, roads.roads, date, time);
    }
    const today = doorTrip(streets, scheduled, market, current, date, time);
    return { today, design, market, title: network.title, testing: network.testing };
  };
}
