import {laneLink,laneRules,laneSnapshot} from './special-lanes.js?v=5.7.0';
/**
 * Islandwide road-color illustration on actual City & County of Honolulu lines.
 *
 * This is NOT an assignment model, routing graph, forecast or traffic feed.
 * It produces deterministic, uncalibrated speed ratios, never trips or counts.
 * Coordinates and classifications are source facts; every congestion coefficient
 * and reference driving speed below is an explicit illustrative assumption.
 */

export const ROAD_LEVELS = Object.freeze({
  free: Object.freeze({ label: 'Free flow', color: '#2fa578', threshold: 0.8 }),
  slow: Object.freeze({ label: 'Slower traffic', color: '#eca83f', threshold: 0.55 }),
  heavy: Object.freeze({ label: 'Heavy congestion', color: '#e05749', threshold: 0.3 }),
  severe: Object.freeze({ label: 'Severe congestion', color: '#922d47', threshold: 0 }),
  unknown: Object.freeze({ label: 'No estimate', color: '#8c999b', threshold: null }),
});

export const ISLAND_METHODOLOGY = Object.freeze([
  "The map draws the supplied City & County of Honolulu road centerlines. Unknown classes, non-routing segments and roads without verified public access are gray, with no congestion estimate. HDOT’s public road descriptions cover the Paʻakea connection and the H-201 HOV mainline.",
  "HDOT’s weekday schedule controls 13 HOV, zipper, shoulder and contraflow operations. Route names and geographic limits approximate their mapped extents. Eligibility and capacity are estimates. Special events and holiday exceptions are excluded.",
  "Speed ratios use road-class sensitivity, geographic demand zones and weekday morning/evening or weekend midday profiles. The same settings produce the same result. Calendar dates select weekday/weekend profiles; holidays, events and weather are excluded.",
  "Reference speeds by road class are freeway 55, highway 45, major arterial 35, minor arterial/collector/ramp 30 and local 25 mph. These are calculation inputs, separate from posted speed limits.",
  "Green dots indicate flowing traffic, amber dots slowing traffic, and red dots congestion; deeper red indicates the slowest conditions. Roads without an estimate have no traffic dots. Segment speed equals reference speed × ratio.",
  "Two-way centerlines show the slower of the two direction profiles. GIS one-way flags follow or reverse the line coordinates; those lines use a toward/away-Honolulu profile.",
  "Road-length summaries count mapped centerline kilometers, including separate carriageways where mapped. Slow/congested length includes amber, red and dark red segments.",
  "Corridor controls scale delay within the selected geographic corridor. Routes remain fixed, and the all-island view keeps the five independent corridor experiments separate.",
  "Conditions update with the clock. Each time step starts a new traffic snapshot without carrying queues between steps.",
]);

const CLASS_SPEED = Object.freeze({ motorway: 55, motorway_link: 30, trunk: 45, primary: 35, secondary: 30, tertiary: 30, residential: 25 });
const CLASS_PRESSURE = Object.freeze({ motorway: 1.22, motorway_link: 1.06, trunk: 1.13, primary: 1.12, secondary: 1.02, tertiary: 0.90, residential: 0.70 });
const HONOLULU = [-157.858, 21.307];
const KM_LON = 103.6;
const KM_LAT = 111.2;
const CORRIDOR_WIDTH_KM = 2.6;
const COMMON = [[-157.969, 21.393], [-157.944, 21.385], [-157.920, 21.358], [-157.886, 21.337], HONOLULU];
const WEST = [[-158.081, 21.343], [-158.046, 21.359], [-158.016, 21.383], ...COMMON];
const CORRIDOR_LINES = Object.freeze({
  west: [WEST],
  ewa: [[[-158.021, 21.318], [-158.022, 21.355], [-158.016, 21.383], ...COMMON]],
  central: [[[-158.009, 21.463], [-158.016, 21.438], [-158.008, 21.409], [-157.988, 21.395], ...COMMON]],
  coast: [[[-158.195, 21.465], [-158.181, 21.437], [-158.173, 21.408], [-158.133, 21.362], ...WEST]],
  windward: [
    [[-157.807, 21.426], [-157.819, 21.400], [-157.841, 21.371], [-157.863, 21.347], HONOLULU],
    [[-157.768, 21.388], [-157.802, 21.375], [-157.820, 21.357], [-157.844, 21.331], HONOLULU],
  ],
});
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const finite = (v, fallback) => v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : fallback;
const bell = (hour, center, width) => Math.exp(-0.5 * ((hour - center) / width) ** 2);
const kmDistance = (a, b) => Math.hypot((a[0] - b[0]) * KM_LON, (a[1] - b[1]) * KM_LAT);
const hotspot = (p, c, radius) => Math.exp(-0.5 * (kmDistance(p, c) / radius) ** 2);

function linesFor(geometry) {
  const lines = geometry?.type === 'LineString' ? [geometry.coordinates] : geometry?.type === 'MultiLineString' ? geometry.coordinates : [];
  return lines.filter(line => Array.isArray(line) && line.length >= 2 && line.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])));
}

function classify(properties) {
  if (properties.highway) return properties.highway;
  const value = String(properties.class ?? properties.roadclass ?? '').toLowerCase();
  if (value === 'freeway') return 'motorway';
  if (value === 'ramp') return 'motorway_link';
  if (value === 'highway') return 'trunk';
  if (value === 'major arterial') return 'primary';
  if (value === 'minor arterial') return 'secondary';
  if (value.includes('collector')) return 'tertiary';
  if (value.includes('local')) return 'residential';
  return 'unclassified';
}

function pointLineDistance(point, start, end) {
  const dx = (end[0] - start[0]) * KM_LON;
  const dy = (end[1] - start[1]) * KM_LAT;
  const px = (point[0] - start[0]) * KM_LON;
  const py = (point[1] - start[1]) * KM_LAT;
  const t = clamp((px * dx + py * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(px - t * dx, py - t * dy);
}

function maskAt(point, pathList) {
  let distance = Infinity;
  for (const path of pathList) {
    for (let i = 1; i < path.length; i++) distance = Math.min(distance, pointLineDistance(point, path[i - 1], path[i]));
  }
  // Full effect along an illustrative corridor spine, fading to zero at 2.6 km.
  return clamp((CORRIDOR_WIDTH_KM - distance) / (CORRIDOR_WIDTH_KM - 0.65), 0, 1);
}

function geometryStats(lines) {
  const bbox = [Infinity, Infinity, -Infinity, -Infinity];
  let km = 0;
  let weightedX = 0;
  let weightedY = 0;
  for (const line of lines) {
    for (let i = 0; i < line.length; i++) {
      const p = line[i];
      bbox[0] = Math.min(bbox[0], p[0]); bbox[1] = Math.min(bbox[1], p[1]);
      bbox[2] = Math.max(bbox[2], p[0]); bbox[3] = Math.max(bbox[3], p[1]);
      if (!i) continue;
      const prev = line[i - 1];
      const length = kmDistance(prev, p);
      km += length;
      weightedX += (prev[0] + p[0]) * 0.5 * length;
      weightedY += (prev[1] + p[1]) * 0.5 * length;
    }
  }
  return { km, bbox: lines.length ? bbox : [0, 0, 0, 0], center: km > 0 ? [weightedX / km, weightedY / km] : lines[0]?.[0] ?? [0, 0] };
}

function directionProfile(lines, center, oneway) {
  if (![1, 2, '1', '2', 'yes', '-1'].includes(oneway)) {
    const isTwoWay = [0, '0', 'no'].includes(oneway);
    return { inboundWeight: null, direction: isTwoWay ? 'both' : 'unknown', directionBasis: isTwoWay ? 'Two-way centerline; worse modeled direction shown' : 'Direction not supplied; worse modeled direction shown' };
  }
  // Use the longest component, so unrelated multipart endpoints do not invent a bearing.
  let line = lines[0];
  let longest = -1;
  for (const candidate of lines) {
    let length = 0;
    for (let i = 1; i < candidate.length; i++) length += kmDistance(candidate[i - 1], candidate[i]);
    if (length > longest) { longest = length; line = candidate; }
  }
  const sign = [2, '2', '-1'].includes(oneway) ? -1 : 1;
  const dx = (line.at(-1)[0] - line[0][0]) * KM_LON * sign;
  const dy = (line.at(-1)[1] - line[0][1]) * KM_LAT * sign;
  const tx = (HONOLULU[0] - center[0]) * KM_LON;
  const ty = (HONOLULU[1] - center[1]) * KM_LAT;
  const denominator = Math.hypot(dx, dy) * Math.hypot(tx, ty);
  const orientation = denominator > 0.00001 ? clamp((dx * tx + dy * ty) / denominator, -1, 1) : 0;
  return { inboundWeight: (orientation + 1) / 2, direction: orientation > 0.2 ? 'toward Honolulu' : orientation < -0.2 ? 'away from Honolulu' : 'cross-town', directionBasis: 'GIS one-way direction; toward/away Honolulu profile' };
}

/** Precompute geometry, geography and masks once. Does not mutate the features. */
export function createRoadModel(features = []) {
  const input = Array.isArray(features) ? features : features?.features ?? [];
  const roads = input.map((feature, index) => {
    const p = feature.properties ?? {};
    const lines = linesFor(feature.geometry);
    const geometry = geometryStats(lines);
    const roadClass = classify(p);
    // Compact road export omits CITY/STATE and routing=yes by design. Explicit
    // nulls remain unknown; only an absent field receives the compact default.
    const owner = String(Object.hasOwn(p, 'owner') ? p.owner : 'PUBLIC').toUpperCase();
    const confirmedAccess = owner === 'VARIOUS' && String(p.id ?? p.segmentid) === '6964' && p.public_access === 'confirmed' && p.access_since === '2025-10-01' && p.access_source === 'https://hidot.hawaii.gov/blog/2025/10/01/paakea-road-opens-october-1/';
    // HDOT specifically identifies the public H-201 HOV mainline. The
    // municipal export codes this whole freeway as mixed ownership.
    const mainline=laneLink(p.name ?? p.propername ?? p.fullname,geometry.center,lines);
    const moanalua=owner==='VARIOUS'&&mainline?.key==='moanalua'&&['motorway','trunk'].includes(roadClass);
    const publicOwner = moanalua || ['PUBLIC', 'CITY', 'STATE'].includes(owner) || confirmedAccess;
    const routable = String(Object.hasOwn(p, 'routing') ? p.routing : 'yes').toLowerCase() === 'yes';
    const current = String(Object.hasOwn(p, 'status') ? p.status : 'Current').toLowerCase() === 'current';
    const modeled = Boolean(CLASS_SPEED[roadClass] && publicOwner && routable && current && geometry.km > 0);
    const unmodeledReason = !lines.length || !geometry.km ? 'No usable line geometry' : !CLASS_SPEED[roadClass] ? 'Road class not supported' : !publicOwner ? 'Non-public or uncertain ownership' : !routable ? 'Not marked for routing' : !current ? 'Not a current road segment' : null;
    const downtown = hotspot(geometry.center, [-157.855, 21.315], 9);
    const pearl = hotspot(geometry.center, [-157.952, 21.383], 7);
    const west = hotspot(geometry.center, [-158.025, 21.363], 6);
    const central = hotspot(geometry.center, [-158.007, 21.450], 6);
    const windward = hotspot(geometry.center, [-157.805, 21.414], 6);
    const east = hotspot(geometry.center, [-157.720, 21.295], 5);
    const north = hotspot(geometry.center, [-158.103, 21.589], 5);
    const urban = Math.max(downtown, pearl * 0.95, west * 0.82, central * 0.72, windward * 0.74, east * 0.65, north * 0.40);
    const bottleneck = Math.max(hotspot(geometry.center, [-157.923, 21.359], 3.2), hotspot(geometry.center, [-157.988, 21.394], 3) * 0.86, hotspot(geometry.center, [-158.133, 21.372], 3) * 0.75);
    const sensitivity = (CLASS_PRESSURE[roadClass] ?? 0) * (0.48 + 0.52 * urban + 0.15 * bottleneck);
    const scopeCorridors = Object.fromEntries(Object.entries(CORRIDOR_LINES).map(([id, paths]) => [id, maskAt(geometry.center, paths)]));
    const direction = lines.length ? directionProfile(lines, geometry.center, p.oneway) : { inboundWeight: null, direction: 'unknown', directionBasis: 'No usable line geometry' };
    return {
      id: feature.id ?? p.objectid ?? p.id ?? index,
      sourceSegmentId: p.id ?? p.segmentid ?? null,
      feature,
      lines,
      coordinates: feature.geometry?.coordinates ?? [],
      ...geometry,
      name: p.name ?? p.propername ?? p.fullname ?? 'Unnamed road',
      roadClass,
      sourceClass: p.class ?? p.roadclass ?? 'Unknown',
      owner,
      modeled,
      unmodeledReason,
      referenceSpeed: modeled ? CLASS_SPEED[roadClass] : null,
      referenceSpeedSource: modeled ? 'Assumed road-class reference; not a posted or measured speed' : null,
      routingReferenceSpeed: finite(p.speed_limit_for_routing, null),
      laneLink:modeled && ['motorway','trunk','primary','secondary'].includes(roadClass) ? mainline : null,
      ...direction,
      sensitivity,
      urban,
      leisure: Math.max(north, east * 0.75, west * 0.55, windward * 0.65),
      scopeCorridors,
    };
  });
  return {
    roads,
    metadata: {
      kind: 'uncalibrated-road-color-illustration',
      speedUnit: 'mph',
      lengthUnit: 'km of mapped centerline',
      sourceFeatureCount: input.length,
      referenceSpeeds: CLASS_SPEED,
      methodology: ISLAND_METHODOLOGY,
    },
  };
}

/** A broad illustrative mask, not a traced route or traffic assignment. */
export function corridorEffectWeight(road, corridor = 'all') {
  return corridor === 'all' ? 0 : road.scopeCorridors?.[corridor] ?? 0;
}

/** Dates must be Honolulu-local YYYY-MM-DD. No machine timezone dependence. */
export function dayTypeForDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'weekday';
  const parsed = new Date(`${date}T12:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return 'weekday';
  return [0, 6].includes(parsed.getUTCDay()) ? 'weekend' : 'weekday';
}

function normalize(input) {
  const cfg = {
    hour: clamp(finite(input.hour, 7.5), 0, 23.999),
    demand: clamp(finite(input.demand, 100), 0, 250) / 100,
    dayType: input.dayType === 'weekend' || input.dayType === 'saturday' || input.dayType === 'sunday' ? 'weekend' : input.dayType === 'weekday' ? 'weekday' : dayTypeForDate(input.date),
    corridor: input.corridor ?? 'all',
    scenarioFactor: clamp(finite(input.scenarioFactor, 1), 0.1, 4),
  };
  cfg.lanes=laneSnapshot(laneRules(input.lanePlan),cfg.hour,cfg.dayType,input.occupancy);
  return cfg;
}

function clockProfile(cfg) {
  return cfg.dayType === 'weekend'
    ? { base: 0.15 + 0.60 * bell(cfg.hour, 13, 3.4), am: 0.14 * bell(cfg.hour, 9, 2.2), pm: 0.22 * bell(cfg.hour, 17, 2.6), leisure: 0.32 * bell(cfg.hour, 13, 3.0) }
    : { base: 0.12 + 0.49 * bell(cfg.hour, 12, 2.3), am: 0.93 * bell(cfg.hour, 7.5, 1.4), pm: 0.95 * bell(cfg.hour, 17, 1.9), leisure: 0.06 * bell(cfg.hour, 13, 3) };
}

function evaluatePrepared(road, cfg, clock, demandFactor = 1) {
  const link=road.laneLink;
  if(!link)return directionStatus(road,cfg,clock,demandFactor,road.inboundWeight,1);
  const factors=cfg.lanes.factors[link.key];
  const status=sign=>directionStatus(road,cfg,clock,demandFactor,sign>0?1:0,factors[sign>0?0:1]);
  const one=road.feature.properties.oneway;
  if(link.sign)return status(link.sign);
  if(one==='yes'||one==='-1')return status(link.forward*(one==='yes'?1:-1));
  // Split two-way centerlines before assigning speed to car dots and routing.
  // Retain the slower direction for road-wide coloring and length summaries.
  const a=status(link.forward),b=status(-link.forward);
  return {...(a.speed<=b.speed?a:b),directions:{1:a,'-1':b}};
}
function directionStatus(road,cfg,clock,demandFactor,inbound,capacity) {
  if (!road.modeled) return { id: road.id, ratio: null, speed: null, referenceSpeed: null, level: 'unknown', label: ROAD_LEVELS.unknown.label, direction: road.direction, directionBasis: road.directionBasis, scenarioApplied: false, effectWeight: 0, reason: road.unmodeledReason };
  const amFactor = inbound === null ? 1 : 0.58 + 0.42 * inbound;
  const pmFactor = inbound === null ? 1 : 0.58 + 0.42 * (1 - inbound);
  const pressure = road.sensitivity * (clock.base + clock.am * amFactor + clock.pm * pmFactor + clock.leisure * road.leisure) * cfg.demand * demandFactor / capacity;
  const delayRatio = 0.8 * pressure ** 4 + 1.1 * Math.max(0, pressure - 1);
  const effectWeight = corridorEffectWeight(road, cfg.corridor);
  const adjustedDelay = delayRatio * (1 + (cfg.scenarioFactor - 1) * effectWeight);
  const ratio = clamp(1 / (1 + adjustedDelay), 0.05, 1);
  const level = ratio >= 0.8 ? 'free' : ratio >= 0.55 ? 'slow' : ratio >= 0.3 ? 'heavy' : 'severe';
  return { id: road.id, capacityFactor:capacity, ratio, speed: road.referenceSpeed * ratio, referenceSpeed: road.referenceSpeed, level, label: ROAD_LEVELS[level].label, direction: road.direction, directionBasis: road.directionBasis, scenarioApplied: effectWeight > 0 && cfg.scenarioFactor !== 1, effectWeight };
}

/** One road at one independent clock-time snapshot; speed is illustrative mph. */
export function evaluateRoad(road, input = {}) {
  const cfg = normalize(input);
  return evaluatePrepared(road, cfg, clockProfile(cfg));
}

/**
 * A length summary, never a count of vehicles, people or trips.
 * Optional demandFactors are indexed by road and scale the same demand-pressure
 * heuristic locally. Missing/nonfinite entries mean 1; factors are bounded to
 * 0–2.5. They do not reroute trips or create a traffic assignment.
 */
export function evaluateNetwork(model, input = {}) {
  const cfg = normalize(input);
  const clock = clockProfile(cfg);
  const summary = { modeledCount: 0, unmodeledCount: 0, totalKm: 0, modeledKm: 0, unmodeledKm: 0, congestedKm: 0, freeKm: 0, slowKm: 0, heavyKm: 0, severeKm: 0 };
  const segments = model.roads.map((road, index) => {
    const demandFactor = clamp(finite(input.demandFactors?.[index], 1), 0, 2.5);
    const result = evaluatePrepared(road, cfg, clock, demandFactor);
    summary.totalKm += road.km;
    if (result.level === 'unknown') { summary.unmodeledCount++; summary.unmodeledKm += road.km; }
    else {
      summary.modeledCount++;
      summary.modeledKm += road.km;
      summary[`${result.level}Km`] += road.km;
      if (result.level !== 'free') summary.congestedKm += road.km;
    }
    return result;
  });
  return { segments, summary };
}
