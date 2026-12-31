import { lineLegPaths, pathLengthKm } from './transit-route-geometry.js?v=3.6.0';
/**
 * Transit design sandbox. Geography is real; all demand and choice coefficients are
 * synthetic. Results compare one hypothetical line with the same synthetic
 * car-travel market without that line. This is not an estimate of current Oʻahu
 * ridership, traffic counts, construction bids, or the effect of existing rail.
 * All monetary values are USD; distances km; times minutes unless named otherwise.
 */

export const VEHICLE_PRESETS = Object.freeze([
  { id: 'innovia', mode: 'rail', trackFamily: 'innovia-monorail', cars: 7, trainLengthMeters: 86, name: 'Alstom Innovia monorail', shortName: 'Innovia · 7 cars',
    description: 'São Paulo seven-car capacity reference; Innovia family speed ceiling.',
    capacityBasis: '1,000 passengers per seven-car train; manufacturer capacity reference.',
    maxSpeedKmh: 80, capacity: 1000,
    defaults: { speedKmh: 70, headwayMinutes: 5, capacity: 1000 },
    sources: [{ label: 'Metrô São Paulo · seven-car train dimensions', url: 'https://www.metro.sp.gov.br/tecnologia/evolucao/' },
      { label: 'Alstom Brazil · São Paulo configuration', url: 'https://www.alstom.com/alstom-brazil' },
      { label: 'Alstom Innovia specifications', url: 'https://www.alstom.com/solutions/rolling-stock/innovia-people-mover-and-monorail-efficient-solutions-urban-and-airport-transit' }] },
  { id: 'hitachi-daegu', mode: 'rail', trackFamily: 'daegu-monorail', cars: 3, trainLengthMeters: 46.2, name: 'Hitachi straddle monorail', shortName: 'Daegu · 3 cars',
    description: 'Daegu three-car reference; nominal capacity, not peak crush loading.',
    capacityBasis: '265 nominal passengers per three-car train; manufacturer also lists 398 at busiest-hour loading.',
    maxSpeedKmh: 70, capacity: 265,
    defaults: { speedKmh: 60, headwayMinutes: 5, capacity: 265 },
    sources: [{ label: 'Hitachi Daegu monorail', url: 'https://www.hitachirail.com/products-and-solutions/rolling-stock/monorail-solutions/daegu-monorail/' }] },
  { id: 'hitachi-honolulu', mode: 'rail', trackFamily: 'skyline-metro', cars: 4, trainLengthMeters: 78.2, name: 'Skyline-compatible Hitachi metro', shortName: 'Honolulu · 4 cars',
    description: 'Four permanently coupled cars · 78.2 m long · standard-gauge metro with third-rail power.',
    capacityBasis: 'Up to 800 passengers per four-car train; manufacturer maximum capacity reference.',
    maxSpeedKmh: 105, capacity: 800,
    defaults: { speedKmh: 80, headwayMinutes: 10, capacity: 800, usableLoadFactor: 0.625 },
    sources: [{ label: 'Hitachi Honolulu vehicle', url: 'https://www.hitachirail.com/products-and-solutions/rolling-stock/driverless-trains/honolulu/' }] },
  { id: 'concept-ferry', mode: 'ferry', name: 'Passenger ferry', shortName: 'Passenger ferry · 100 seats',
    description: 'Harbor passenger ferry with adjustable speed and capacity.',
    capacityBasis: '100 passengers per vessel; editable capacity.', maxSpeedKmh: 55, capacity: 100,
    defaults: { speedKmh: 15, headwayMinutes: 15, capacity: 100, dwellSeconds: 300, accelerationMps2: 0.1, serviceHours: 16, terminalRecoveryMinutes: 10 }, sources: [] },
  { id: 'concept-express-ferry', mode: 'ferry', name: 'Coastal express ferry', shortName: 'Coastal express · 150 seats',
    description: 'Coastal passenger ferry with adjustable speed and capacity.',
    capacityBasis: '150 passengers per vessel; editable capacity.', maxSpeedKmh: 55, capacity: 150,
    defaults: { speedKmh: 35, headwayMinutes: 30, capacity: 150, dwellSeconds: 300, accelerationMps2: 0.1, serviceHours: 16, terminalRecoveryMinutes: 15 }, sources: [] },
  { id: 'concept-bus', mode: 'bus', name: 'Connecting bus', shortName: 'Connecting bus · 60 passengers',
    description: 'Connecting bus with route time based on the selected speed and stops.',
    capacityBasis: '60 passengers per bus; editable capacity.', maxSpeedKmh: 80, capacity: 60,
    defaults: { speedKmh: 30, headwayMinutes: 10, capacity: 60, dwellSeconds: 30, accelerationMps2: 0.7, serviceHours: 18, terminalRecoveryMinutes: 10 }, sources: [] },
  { id: 'concept-express-bus', mode: 'bus', name: 'Express bus', shortName: 'Express bus · 60 passengers',
    description: 'Express bus with route time based on the selected speed and stops.',
    capacityBasis: '60 passengers per bus; editable capacity.', maxSpeedKmh: 80, capacity: 60,
    defaults: { speedKmh: 45, headwayMinutes: 20, capacity: 60, dwellSeconds: 45, accelerationMps2: 0.7, serviceHours: 18, terminalRecoveryMinutes: 15 }, sources: [] },
].map(v => Object.freeze(v)));

export const DEFAULT_RAIL_CONFIG = Object.freeze({
  speedKmh: 70, headwayMinutes: 5, capacity: 1000, usableLoadFactor: 0.7,
  dwellSeconds: 35, accelerationMps2: 0.85, serviceHours: 18,
  catchmentKm: 3, feederSpeedKmh: 18, accessPenaltyMinutes: 4, walkSpeedKmh: 4.5,
  carOccupancy: 1.25, demandTrips: 60000, carSpeedKmh: 32, parkingMinutes: 5,
  maxSwitchShare: 0.8, choiceSensitivityMinutes: 10, alignmentFactor: 1.15,
  roadDetourFactor: 1.35, terminalRecoveryMinutes: 10, spareFleetFraction: 0.15,
  operatingDays: 365, demandDays: 250,
  guidewayCostPerKm: 180000000, stationCost: 40000000, trainCost: 16000000,
  depotCost: 200000000, contingency: 0.25, operatingCostPerTrainKm: 14,
  maintenanceRate: 0.012, annualFixedOperations: 12000000,
  drivingCostPerKm: 0.24, discountRate: 0.04, assetLifeYears: 30,
});

export const RAIL_CONFIG_BOUNDS = Object.freeze({
  speedKmh: [10, 105], headwayMinutes: [2, 30], capacity: [50, 2000], usableLoadFactor: [0.1, 1],
  dwellSeconds: [0, 120], accelerationMps2: [0.3, 1.5], serviceHours: [0, 24],
  catchmentKm: [0.1, 15], feederSpeedKmh: [5, 50], accessPenaltyMinutes: [0, 30], walkSpeedKmh: [2, 7],
  carOccupancy: [1, 5], demandTrips: [0, 500000], carSpeedKmh: [10, 90], parkingMinutes: [0, 30],
  maxSwitchShare: [0, 1], choiceSensitivityMinutes: [1, 40], alignmentFactor: [1, 2],
  roadDetourFactor: [1, 2.5], terminalRecoveryMinutes: [0, 40], spareFleetFraction: [0, 0.5],
  operatingDays: [1, 365], demandDays: [1, 365], guidewayCostPerKm: [0, 1000000000],
  stationCost: [0, 500000000], trainCost: [0, 100000000], depotCost: [0, 2000000000],
  contingency: [0, 1], operatingCostPerTrainKm: [0, 100], maintenanceRate: [0, 0.1],
  annualFixedOperations: [0, 200000000], drivingCostPerKm: [0, 2], discountRate: [0, 0.15], assetLifeYears: [5, 100],
});

// Legacy rail field names remain stable for saved designs and existing callers.
export const LINE_COST_KEYS = Object.freeze(['guidewayCostPerKm', 'stationCost', 'trainCost', 'depotCost', 'operatingCostPerTrainKm', 'maintenanceRate', 'annualFixedOperations']);
export const MODE_COST_DEFAULTS = Object.freeze({
  rail: Object.freeze(Object.fromEntries(LINE_COST_KEYS.map(key => [key, DEFAULT_RAIL_CONFIG[key]]))),
  ferry: Object.freeze({ guidewayCostPerKm: 0, stationCost: 10000000, trainCost: 5000000, depotCost: 10000000, operatingCostPerTrainKm: 25, maintenanceRate: 0.02, annualFixedOperations: 2000000 }),
  bus: Object.freeze({ guidewayCostPerKm: 0, stationCost: 100000, trainCost: 1000000, depotCost: 2000000, operatingCostPerTrainKm: 5, maintenanceRate: 0.02, annualFixedOperations: 500000 }),
});
export const TRANSIT_MODE_DEFAULTS = Object.freeze({
  rail: Object.freeze({ ...VEHICLE_PRESETS[0].defaults }),
  ferry: Object.freeze({ ...VEHICLE_PRESETS.find(vehicle => vehicle.mode === 'ferry').defaults }),
  bus: Object.freeze({ ...VEHICLE_PRESETS.find(vehicle => vehicle.mode === 'bus').defaults }),
});
export const TRANSIT_CONFIG_BOUNDS = Object.freeze({
  rail: RAIL_CONFIG_BOUNDS,
  ferry: Object.freeze({ ...RAIL_CONFIG_BOUNDS, speedKmh: [5, 55], headwayMinutes: [5, 120], capacity: [10, 500], dwellSeconds: [0, 900], accelerationMps2: [0.05, 0.5], terminalRecoveryMinutes: [0, 60] }),
  bus: Object.freeze({ ...RAIL_CONFIG_BOUNDS, speedKmh: [5, 80], headwayMinutes: [2, 60], capacity: [10, 150], dwellSeconds: [0, 300], accelerationMps2: [0.2, 1.5], terminalRecoveryMinutes: [0, 60] }),
});
export function transitVehicle(vehicleId, requestedMode) {
  const selected = VEHICLE_PRESETS.find(vehicle => vehicle.id === vehicleId);
  const mode = Object.hasOwn(TRANSIT_CONFIG_BOUNDS, requestedMode) ? requestedMode : selected?.mode || 'rail';
  return selected?.mode === mode ? selected : VEHICLE_PRESETS.find(vehicle => vehicle.mode === mode);
}
// Conservative harbor access zones, not a shoreline/road routing model. The
// peninsula boundary keeps nearby opposite-shore stops from becoming walk or
// feeder shortcuts. Explicit tags take precedence; untagged custom stops use
// the same coordinate rule as the built-in network.
const harborSide = point => point.lat < 21.39 && point.lon < -157.9695 ? 'ewa-peninsula' : 'hickam';
export function harborAccessRegion(point) {
  if (point.accessRegion) return point.accessRegion;
  return point.lat >= 21.26 && point.lat <= 21.41 && point.lon >= -158.1 && point.lon <= -157.84 ? harborSide(point) : null;
}
export function stationAccessAllowed(place, stop) {
  const from = harborAccessRegion(place);
  return !from || from === (stop.accessRegion || harborSide(stop));
}
export const marketRoadKm = (market, config) => Number.isFinite(market.roadKm) ? market.roadKm : distanceKm(market.origin, market.destination) * config.roadDetourFactor;

const station = (id, name, lat, lon) => ({ id, name, lat, lon });
const skylineStations = [
  station('sky10047', 'East Kapolei', 21.345574, -158.050995),
  station('sky10046', 'UH West Oʻahu', 21.358532, -158.051188),
  station('sky10045', 'Hoʻopili', 21.366980, -158.045203),
  station('sky10044', 'West Loch', 21.378141, -158.022731),
  station('sky10043', 'Waipahu Transit Center', 21.384093, -158.003818),
  station('sky10056', 'Leeward Community College', 21.394324, -157.985603),
  station('sky10053', 'Pearl Highlands', 21.396690, -157.979855),
  station('sky10054', 'Pearlridge', 21.383876, -157.947094),
  station('sky10055', 'Aloha Stadium', 21.371076, -157.933819),
  station('sky10033', 'Pearl Harbor–Hickam', 21.352038, -157.935353),
  station('sky10032', 'Daniel K. Inouye Airport', 21.333777, -157.920954),
  station('sky10031', 'Lagoon Drive', 21.332778, -157.901383),
  station('sky10030', 'Kalihi Transit Center', 21.332740, -157.888805),
];
const downtown = station('downtown', 'Downtown Honolulu', 21.3089, -157.8621);
const alaMoana = station('alamoana', 'Ala Moana', 21.2915, -157.8440);
const university = station('uh', 'UH Mānoa', 21.2997, -157.8174);
export const DESIGN_PRESETS = Object.freeze([
  { id: 'southShore', name: 'South shore concept', description: 'Proposed Kapolei–Honolulu–UH Mānoa line.', stations: [
    station('kapolei', 'Kapolei town', 21.3350, -158.0790), skylineStations[0], skylineStations[2], skylineStations[4],
    skylineStations[7], skylineStations[8], skylineStations[10], skylineStations[12], downtown, alaMoana, university,
  ] },
  { id: 'central', name: 'Central Oʻahu concept', description: 'Proposed Wahiawā–Mililani–Pearl City–Honolulu line.', stations: [
    station('wahiawa', 'Wahiawā', 21.5010, -158.0270), station('mililani', 'Mililani', 21.4520, -158.0160),
    station('waipio', 'Waipiʻo', 21.4170, -158.0000), skylineStations[6], skylineStations[7], skylineStations[8],
    skylineStations[12], downtown, alaMoana,
  ] },
  { id: 'windward', name: 'Windward concept', description: 'Proposed Kailua–Kāneʻohe–Honolulu line. Mountain-crossing costs use the line’s per-kilometer setting.', stations: [
    station('kailua', 'Kailua town', 21.3940, -157.7430), station('kaneohe', 'Kāneʻohe town', 21.4020, -157.7990),
    station('nuuanu', 'Nuʻuanu', 21.3400, -157.8440), downtown, alaMoana, university,
  ] },
  { id: 'skylineReference', name: 'Skyline station reference', description: 'The 13 station coordinates in the official October 2026 GTFS snapshot.', stations: skylineStations },
  { id: 'blank', name: 'Draw your own line', description: 'Place at least two stations on the map in travel order.', stations: [] },
]);

const place = (id, name, lat, lon) => ({ id, name, lat, lon });
export const MARKET_CENTERS = Object.freeze({
  waianae: place('waianae', 'Waiʻanae', 21.447, -158.184), makaha: place('makaha', 'Mākaha', 21.469, -158.219),
  kapolei: place('kapolei', 'Kapolei', 21.335, -158.079), eastKapolei: place('eastKapolei', 'East Kapolei', 21.347, -158.048),
  ewa: { ...place('ewa', 'ʻEwa Beach', 21.315, -158.011), accessRegion: 'ewa-peninsula' }, waipahu: place('waipahu', 'Waipahu', 21.387, -158.010),
  mililani: place('mililani', 'Mililani', 21.452, -158.016), wahiawa: place('wahiawa', 'Wahiawā', 21.501, -158.027),
  haleiwa: place('haleiwa', 'Haleʻiwa', 21.592, -158.103), kaneohe: place('kaneohe', 'Kāneʻohe', 21.402, -157.799),
  // Illustrative neighborhood reference points near the proposed express stops;
  // these are not measured population or commuter-demand centroids.
  kahuku: place('kahuku', 'Kahuku', 21.677, -157.950), sunset: place('sunset', 'Sunset Beach', 21.675, -158.039),
  waimea: place('waimea', 'Waimea', 21.640, -158.060), laie: place('laie', 'Lāʻie', 21.639, -157.919),
  hauula: place('hauula', 'Hauʻula', 21.607, -157.907), kaaawa: place('kaaawa', 'Kaʻaʻawa', 21.548, -157.847),
  kahaluu: place('kahaluu', 'Kahaluʻu', 21.458, -157.839),
  kailua: place('kailua', 'Kailua', 21.394, -157.743), hawaiikai: place('hawaiikai', 'Hawaiʻi Kai', 21.283, -157.711),
  pearlcity: place('pearlcity', 'Pearl City', 21.398, -157.973), aiea: place('aiea', 'ʻAiea', 21.382, -157.932),
  pearlHighlands: place('pearlHighlands', 'Pearl Highlands', 21.396690, -157.979855),
  airport: place('airport', 'Airport', 21.334, -157.922), pearlharbor: place('pearlharbor', 'Pearl Harbor', 21.350, -157.940),
  kalihi: place('kalihi', 'Kalihi', 21.332, -157.889), downtown: place('downtown', 'Downtown', 21.307, -157.860),
  alamoana: place('alamoana', 'Ala Moana', 21.291, -157.843), waikiki: place('waikiki', 'Waikīkī', 21.280, -157.829),
  uh: place('uh', 'UH Mānoa', 21.300, -157.817),
  iroquois: { ...place('iroquois', 'Iroquois Point', 21.328477, -157.971847), accessRegion: 'ewa-peninsula' },
  hickam: { ...place('hickam', 'Hickam ferry connection', 21.329913, -157.967339), accessRegion: 'hickam' },
  makalapa: { ...place('makalapa', 'Makalapa / Pearl Harbor–Hickam', 21.352038, -157.935353), accessRegion: 'hickam' },
});

// Relative weights are hand-authored demonstration inputs, not population,
// commuter survey, employment, or observed origin–destination data.
export const SYNTHETIC_MARKETS = Object.freeze([
  ['waianae', 'downtown', 4], ['makaha', 'kapolei', 2], ['waianae', 'pearlharbor', 2],
  ['kapolei', 'downtown', 7], ['kapolei', 'airport', 3], ['kapolei', 'alamoana', 3],
  ['eastKapolei', 'downtown', 5], ['eastKapolei', 'uh', 2], ['ewa', 'downtown', 6], ['ewa', 'pearlharbor', 3],
  ['waipahu', 'downtown', 6], ['waipahu', 'waikiki', 3], ['waipahu', 'airport', 2],
  ['mililani', 'downtown', 6], ['mililani', 'pearlharbor', 3], ['wahiawa', 'downtown', 3], ['haleiwa', 'downtown', 2],
  ['pearlcity', 'downtown', 5], ['pearlcity', 'uh', 2], ['aiea', 'downtown', 3], ['aiea', 'airport', 2],
  ['kaneohe', 'downtown', 5], ['kaneohe', 'uh', 2], ['kailua', 'downtown', 4], ['kailua', 'waikiki', 2],
  ['hawaiikai', 'downtown', 4], ['hawaiikai', 'uh', 2], ['kalihi', 'waikiki', 3], ['downtown', 'uh', 2], ['downtown', 'waikiki', 3],
  // Northern examples receive part of the same fixed daily total. These small
  // weights are illustrative, not measured shares. Fixed road distances are
  // rounded from the October 2026 mapped coastal/highway corridor references;
  // they do not shorten across mountains or change when a bus is disabled.
  ['kahuku', 'downtown', 0.5, 60], ['sunset', 'downtown', 0.5, 63], ['waimea', 'downtown', 0.5, 58],
  ['laie', 'downtown', 0.5, 54], ['hauula', 'downtown', 0.5, 50], ['kaaawa', 'downtown', 0.5, 39], ['kahaluu', 'downtown', 0.5, 27],
  ['kahuku', 'alamoana', 0.25, 63], ['laie', 'alamoana', 0.25, 57],
  // Approximate road detours around Pearl Harbor are hand-authored scenario
  // assumptions, not routing-engine measurements; the fixed demand total stays shared.
  ['iroquois', 'hickam', 0.5, 32], ['iroquois', 'makalapa', 0.5, 28], ['iroquois', 'downtown', 1, 38],
].map(([from, to, weight, roadKm]) => Object.freeze({ id: `${from}-${to}`, origin: MARKET_CENTERS[from], destination: MARKET_CENTERS[to], weight, ...(roadKm ? { roadKm } : {}) })));

export const RAIL_METHODOLOGY = Object.freeze([
  `Daily person-trip demand is distributed across ${SYNTHETIC_MARKETS.length} neighborhood pairs using the selected weights and hourly profile. Journeys reverse direction through the day. Trips count one-way journeys.`,
  "A market can use transit when different stations serve both endpoints. Coverage tapers as each endpoint approaches the catchment edge. Access takes the shorter of walking time or feeder time plus the transfer penalty. Feeder travel stays separate from road assignments.",
  "The station pair with the largest potential shift is selected for each market. Expected wait is half the interval. Running time includes acceleration, braking, intermediate dwell and the alignment-length factor. A vehicle speed ceiling differs from average service speed.",
  "A logistic response to transit versus car travel time determines potential switching, capped by maximum willingness and station coverage. Fare tests adjust switching relative to HOLO. Reliability, crowding preferences and newly generated trips are excluded.",
  "Each hour is limited by planned passengers per vehicle × vehicles per hour separately on every line segment and direction. Overloaded markets are reduced proportionally by their most constrained segment. The hourly service span is centered on 13:00. Demand outside service remains on the road.",
  "Car trips avoided equal switched person trips divided by car occupancy. Network driving times use the selected road speed, directional lane rules and parking time.",
  "Iroquois Point markets use 28–38 km road detours around the harbor. A west/east harbor access-zone rule rejects direct cross-water access, including to untagged custom stops; some possible road access may be excluded.",
  "Nine northern town-bound markets share the selected daily demand total with every other market. Adding them redistributes that total. Their driving-distance inputs are 27–63 km along mapped coastal/highway corridors and stay fixed when service is disabled.",
  "Ferry boarding adds the selected dwell allowance to passenger waiting once per boarding, including transfers. It is separate from vessel running time and terminal fleet-recovery time. Connecting bus running time does not respond to traffic signals or road congestion.",
  "Route length uses supplied paths where available, otherwise straight station links, multiplied by the alignment factor. Infrastructure, fleet and operating unit costs are editable.",
  "Construction equals route works + stops or terminals + fleet + facilities, with contingency. Ferry and bus defaults include no rail guideway construction. Required operating vehicles cover a round trip plus terminal recovery, with spares. Annual operating cost combines vehicle-km, infrastructure maintenance and fixed operations.",
  "Annualized public cost is capital recovery over the selected life plus annual operations. User driving-cost savings use avoided vehicle-km × the variable per-km cost × demand days; vehicle ownership costs stay unchanged. Annual combined cash-cost change is public cost minus those savings, excluding fares, tax transfers, time valuation and wider benefits.",
]);

export const MODEL_NOTES = RAIL_METHODOLOGY;

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const finite = (n, fallback) => n !== null && n !== '' && Number.isFinite(Number(n)) ? Number(n) : fallback;
const sum = xs => xs.reduce((a, b) => a + b, 0);
const radians = d => d * Math.PI / 180;
export function distanceKm(a, b) {
  const dLat = radians(b.lat - a.lat), dLon = radians(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(clamp(h, 0, 1)), Math.sqrt(1 - clamp(h, 0, 1)));
}

export function normalizeRailConfig(input = {}, vehicleId = 'innovia', mode) {
  const vehicle = transitVehicle(vehicleId, mode);
  const defaults = { ...DEFAULT_RAIL_CONFIG, ...TRANSIT_MODE_DEFAULTS[vehicle.mode], ...vehicle.defaults, ...MODE_COST_DEFAULTS[vehicle.mode], ...(vehicle.mode === 'rail' ? {} : { alignmentFactor: 1 }) };
  const config = Object.fromEntries(Object.entries(defaults).map(([key, value]) => {
    const [low, high] = TRANSIT_CONFIG_BOUNDS[vehicle.mode][key];
    return [key, clamp(finite(input[key], value), low, high)];
  }));
  config.speedKmh = Math.min(config.speedKmh, vehicle.maxSpeedKmh);
  config.demandDays = Math.min(config.demandDays, config.operatingDays);
  return config;
}

// Symmetric acceleration/braking from rest on each station-to-station leg.
export function segmentRunningMinutes(km, speedKmh, accelerationMps2) {
  const meters = Math.max(0, km) * 1000, speed = Math.max(1, speedKmh) / 3.6;
  const acceleration = Math.max(0.05, accelerationMps2), accelerateBrakeDistance = speed * speed / acceleration;
  return (meters <= accelerateBrakeDistance ? 2 * Math.sqrt(meters / acceleration) : 2 * speed / acceleration + (meters - accelerateBrakeDistance) / speed) / 60;
}

const hourlyRaw = Array.from({ length: 24 }, (_, hour) => 0.07 + Math.exp(-0.5 * ((hour + 0.5 - 7.5) / 1.6) ** 2) + 0.95 * Math.exp(-0.5 * ((hour + 0.5 - 17.5) / 2) ** 2));
export const SYNTHETIC_HOURLY_PROFILE = Object.freeze(hourlyRaw.map(n => n / sum(hourlyRaw)));

function accessMinutes(km, config) {
  return Math.min(km / config.walkSpeedKmh * 60, km / config.feederSpeedKmh * 60 + config.accessPenaltyMinutes);
}

function zeroCosts() {
  return { capexTotal: 0, capexBreakdown: { guideway: 0, stations: 0, fleet: 0, depot: 0, contingency: 0 },
    annualOperating: 0, annualizedCapital: 0, annualPublicCost: 0, annualDrivingCostSaved: 0,
    annualCombinedCostChange: 0, annualDrivingCostBaseline: 0, annualDrivingCostDesign: 0, annualNetSavings: 0 };
}

// A station catchment is measured between the pins. Geometry and the
// alignment multiplier still govern train time, track length and costs.
// Published bus profiles keep selected calls, so their waypoints cannot
// establish a gap in local service. Never waive a duplicate on any mode.
function reviewSpacing(stops, vehicle, legKm, scheduledStops) {
  const checks = [], spacingKm = [];
  for (let i = 0; i + 1 < stops.length; i++) {
    const a = stops[i], b = stops[i+1], km = distanceKm(a,b);
    spacingKm.push(km);
    let code;
    if (a.id === b.id || km < 0.001) code = 'duplicate';
    else if (vehicle.mode === 'rail') {
      if (km < 0.15) code = 'close';
      else if (km > 10) code = 'gap';
    } else if (vehicle.mode === 'bus' && !scheduledStops) {
      if (km < 0.1) code = 'close';
      else if (km > 10 && vehicle.id !== 'concept-express-bus') code = 'gap';
    }
    if (code) checks.push({code, index:i, fromId:a.id, toId:b.id,
      fromName:a.name, toName:b.name, km, routeKm:legKm[i]});
  }
  return {spacingKm, checks};
}

/** Pure, deterministic scenario; no network or current app state is read. */
export function simulateRailDesign({ stations = [], config: supplied = {}, vehicleId = 'innovia', mode, costConfig = {}, legPaths, legMinutesOverride, scheduledHeadwayMinutes, scheduledStops = false, unscaledLegIndices = [], skipDemand = false } = {}) {
  const vehicle = transitVehicle(vehicleId, mode);
  const localCosts = vehicle.mode === 'rail' ? {} : Object.fromEntries(LINE_COST_KEYS.filter(key => Object.hasOwn(costConfig, key)).map(key => [key, costConfig[key]]));
  const config = normalizeRailConfig({ ...supplied, ...localCosts }, vehicle.id), warnings = [];
  // Published low-frequency service must not be silently improved to the
  // designer's slider maximum. This override is reserved for profile adapters.
  if (Number.isFinite(scheduledHeadwayMinutes) && scheduledHeadwayMinutes > 0 && scheduledHeadwayMinutes <= 1440) config.headwayMinutes = scheduledHeadwayMinutes;
  const cleanStations = stations.filter(s => s && Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lon)) && s.lat !== null && s.lon !== null && Math.abs(Number(s.lat)) <= 90 && Math.abs(Number(s.lon)) <= 180)
    .map((s, i) => ({ id: String(s.id ?? `station-${i + 1}`), name: String(s.name || `Station ${i + 1}`), lat: Number(s.lat), lon: Number(s.lon), ...(s.accessRegion ? { accessRegion: String(s.accessRegion) } : {}) }));
  if (cleanStations.length !== stations.length) warnings.push('Invalid station coordinates were excluded.');
  if (Number(supplied.speedKmh) > vehicle.maxSpeedKmh) warnings.push(`Operating maximum was limited to this vehicle reference’s ${vehicle.maxSpeedKmh} km/h ceiling.`);
  if (config.capacity > vehicle.capacity) warnings.push(vehicle.mode === 'rail' ? 'Assumed train capacity exceeds the selected manufacturer reference; a different train configuration or loading standard would be needed.' : 'Vehicle capacity exceeds this reference; a different vehicle configuration or loading standard would be needed.');
  if (Number(supplied.demandDays) > config.operatingDays) warnings.push('Annual demand days were limited to annual operating days.');
  const routeLegPaths = lineLegPaths({ stations: cleanStations, legPaths });
  const unscaled = new Set(Array.isArray(unscaledLegIndices) ? unscaledLegIndices.filter(Number.isInteger) : []);
  const legKm = routeLegPaths.map((path, index) => pathLengthKm(path) * (unscaled.has(index) ? 1 : config.alignmentFactor));
  const routeKm = sum(legKm);
  const {spacingKm, checks:stopChecks} = reviewSpacing(cleanStations, vehicle, legKm, scheduledStops);
  const duplicate = stopChecks.some(check => check.code === 'duplicate');
  const valid = cleanStations.length >= 2 && routeKm >= 0.1 && !duplicate;
  if (!valid) warnings.push(duplicate ? 'Repeated stop. This route is excluded.' : 'Add two distinct stops at least 100 m apart.');
  const scheduledLegs = Array.isArray(legMinutesOverride) && legMinutesOverride.length === legKm.length && legMinutesOverride.every(minutes => Number.isFinite(minutes) && minutes >= 0);
  const legMinutes = scheduledLegs ? [...legMinutesOverride] : legKm.map(km => segmentRunningMinutes(km, config.speedKmh, config.accelerationMps2));
  const oneWayMinutes = valid ? sum(legMinutes) + Math.max(0, cleanStations.length - 2) * config.dwellSeconds / 60 : 0;
  const roundTripMinutes = valid ? oneWayMinutes * 2 + config.terminalRecoveryMinutes : 0;
  const operatingTrains = valid && config.serviceHours > 0 ? Math.ceil(roundTripMinutes / config.headwayMinutes) : 0;
  const trainsRequired = Math.ceil(operatingTrains * (1 + config.spareFleetFraction));
  const passengerCapacityPerHour = valid && config.serviceHours > 0 ? config.capacity * config.usableLoadFactor * 60 / config.headwayMinutes : 0;
  const serviceStartHour = Math.max(0, 13 - config.serviceHours / 2), serviceEndHour = Math.min(24, 13 + config.serviceHours / 2);
  // Shift a span longer than 22 h earlier so serviceHours=24 means a full day.
  const adjustedServiceStartHour = Math.max(0, serviceEndHour - config.serviceHours);
  const totalWeight = sum(SYNTHETIC_MARKETS.map(m => m.weight));
  const markets = (skipDemand ? [] : SYNTHETIC_MARKETS).map(market => {
    const demandPeople = config.demandTrips * market.weight / totalWeight;
    const roadKm = marketRoadKm(market, config);
    const carMinutes = roadKm / config.carSpeedKmh * 60 + config.parkingMinutes;
    let best = null;
    if (valid) {
      const originStations = cleanStations.map((s, index) => ({ index, km: distanceKm(market.origin, s), accessible: stationAccessAllowed(market.origin, s) })).filter(s => s.accessible && s.km < config.catchmentKm);
      const destinationStations = cleanStations.map((s, index) => ({ index, km: distanceKm(market.destination, s), accessible: stationAccessAllowed(market.destination, s) })).filter(s => s.accessible && s.km < config.catchmentKm);
      for (const origin of originStations) for (const destination of destinationStations) {
        if (origin.index === destination.index) continue;
        const low = Math.min(origin.index, destination.index), high = Math.max(origin.index, destination.index);
        const rideMinutes = sum(legMinutes.slice(low, high)) + Math.max(0, high - low - 1) * config.dwellSeconds / 60;
        const railMinutes = accessMinutes(origin.km, config) + accessMinutes(destination.km, config) + config.headwayMinutes / 2 + rideMinutes + (vehicle.mode === 'ferry' ? config.dwellSeconds / 60 : 0);
        const coverage = (1 - (origin.km / config.catchmentKm) ** 2) * (1 - (destination.km / config.catchmentKm) ** 2);
        const choice = config.maxSwitchShare / (1 + Math.exp(clamp((railMinutes - carMinutes) / config.choiceSensitivityMinutes, -50, 50)));
        const potentialShare = coverage * choice;
        if (!best || potentialShare > best.potentialShare) best = { originStationIndex: origin.index, destinationStationIndex: destination.index,
          originAccessKm: origin.km, destinationAccessKm: destination.km, low, high, railMinutes, rideMinutes, coverage, potentialShare };
      }
    }
    return { ...market, demandPeople, baselineCarTrips: demandPeople / config.carOccupancy, roadKm, carMinutes,
      served: !!best, ...(best || { potentialShare: 0, coverage: 0, railMinutes: null }),
      railPassengerTrips: 0, capacityUnservedPeople: 0, offHoursUnservedPeople: 0, hourlyRailPassengerTrips: Array(24).fill(0),
    };
  });

  let peakUtilization = 0, peakPotentialUtilization = 0;
  const segmentLoads = legKm.map((km, index) => ({ index, km, peakForwardPassengers: 0, peakReversePassengers: 0 }));
  const hourly = Array.from({ length: 24 }, (_, hour) => {
    const profile = SYNTHETIC_HOURLY_PROFILE[hour];
    const openFraction = clamp(Math.min(hour + 1, serviceEndHour) - Math.max(hour, adjustedServiceStartHour), 0, 1);
    const forwardShare = 0.5 + 0.35 * Math.tanh((13 - (hour + 0.5)) / 3);
    const requests = [], loads = legKm.map(() => [0, 0]);
    for (const market of markets) {
      const potential = market.demandPeople * profile * market.potentialShare;
      market.offHoursUnservedPeople += potential * (1 - openFraction);
      if (!market.served || !openFraction) continue;
      for (const [reverse, fraction] of [[false, forwardShare], [true, 1 - forwardShare]]) {
        const direction = (market.destinationStationIndex > market.originStationIndex) !== reverse ? 0 : 1;
        const passengers = potential * openFraction * fraction;
        requests.push({ market, direction, passengers });
        for (let j = market.low; j < market.high; j++) loads[j][direction] += passengers;
      }
    }
    const allocated = legKm.map(() => [0, 0]);
    const hourlyCapacity = passengerCapacityPerHour * openFraction;
    let railPassengerTrips = 0, capacityUnservedPeople = 0;
    for (const { market, direction, passengers } of requests) {
      let scale = 1;
      for (let j = market.low; j < market.high; j++) {
        if (loads[j][direction] > 0) scale = Math.min(scale, hourlyCapacity / loads[j][direction]);
      }
      scale = clamp(scale, 0, 1);
      const carried = passengers * scale, notCarried = passengers - carried;
      market.railPassengerTrips += carried;
      market.hourlyRailPassengerTrips[hour] += carried;
      market.capacityUnservedPeople += notCarried;
      railPassengerTrips += carried;
      capacityUnservedPeople += notCarried;
      for (let j = market.low; j < market.high; j++) allocated[j][direction] += carried;
    }
    for (let j = 0; j < legKm.length; j++) {
      if (hourlyCapacity > 0) {
        peakUtilization = Math.max(peakUtilization, ...allocated[j].map(n => n / hourlyCapacity));
        peakPotentialUtilization = Math.max(peakPotentialUtilization, ...loads[j].map(n => n / hourlyCapacity));
      }
      segmentLoads[j].peakForwardPassengers = Math.max(segmentLoads[j].peakForwardPassengers, allocated[j][0]);
      segmentLoads[j].peakReversePassengers = Math.max(segmentLoads[j].peakReversePassengers, allocated[j][1]);
    }
    const demandPeople = config.demandTrips * profile, baselineCarTrips = demandPeople / config.carOccupancy;
    const divertedCarTrips = railPassengerTrips / config.carOccupancy;
    return { hour, demandPeople, baselineCarTrips, carTrips: baselineCarTrips - divertedCarTrips, railPassengerTrips,
      divertedCarTrips, carReductionPct: baselineCarTrips ? 100 * divertedCarTrips / baselineCarTrips : 0,
      capacityUnservedPeople, serviceOpenFraction: openFraction };
  });
  for (const market of markets) {
    market.divertedCarTrips = market.railPassengerTrips / config.carOccupancy;
    market.carTrips = market.baselineCarTrips - market.divertedCarTrips;
    market.divertedShare = market.demandPeople ? market.railPassengerTrips / market.demandPeople : 0;
    market.carReductionPct = market.divertedShare * 100;
  }
  const railPassengerTrips = sum(markets.map(m => m.railPassengerTrips));
  const divertedCarTrips = railPassengerTrips / config.carOccupancy;
  const baselineCarTrips = config.demandTrips / config.carOccupancy;
  const baselineCarVehicleKm = sum(markets.map(m => m.baselineCarTrips * m.roadKm));
  const avoidedVehicleKm = sum(markets.map(m => m.divertedCarTrips * m.roadKm));
  const baselineAverageMinutes = config.demandTrips ? sum(markets.map(m => m.demandPeople * m.carMinutes)) / config.demandTrips : 0;
  const designAverageMinutes = config.demandTrips ? sum(markets.map(m => (m.demandPeople - m.railPassengerTrips) * m.carMinutes + m.railPassengerTrips * (m.railMinutes || 0))) / config.demandTrips : 0;
  const railAverageMinutes = railPassengerTrips ? sum(markets.map(m => m.railPassengerTrips * (m.railMinutes || 0))) / railPassengerTrips : null;
  const capacityUnservedPeople = sum(markets.map(m => m.capacityUnservedPeople));
  const offHoursUnservedPeople = sum(markets.map(m => m.offHoursUnservedPeople));
  const trainKmPerYear = valid ? 2 * routeKm * config.serviceHours * 60 / config.headwayMinutes * config.operatingDays : 0;
  const costs = zeroCosts();
  if (valid) {
    const breakdown = { guideway: routeKm * config.guidewayCostPerKm, stations: cleanStations.length * config.stationCost,
      fleet: trainsRequired * config.trainCost, depot: config.depotCost, contingency: 0 };
    breakdown.contingency = sum(Object.values(breakdown)) * config.contingency;
    const capexTotal = sum(Object.values(breakdown));
    const capitalRecoveryFactor = config.discountRate === 0 ? 1 / config.assetLifeYears : config.discountRate / (1 - (1 + config.discountRate) ** -config.assetLifeYears);
    const annualOperating = trainKmPerYear * config.operatingCostPerTrainKm + (breakdown.guideway + breakdown.stations) * config.maintenanceRate + config.annualFixedOperations;
    const annualizedCapital = capexTotal * capitalRecoveryFactor;
    const annualDrivingCostSaved = avoidedVehicleKm * config.drivingCostPerKm * config.demandDays;
    Object.assign(costs, { capexTotal, capexBreakdown: breakdown, annualOperating, annualizedCapital,
      annualPublicCost: annualizedCapital + annualOperating, annualDrivingCostSaved,
      annualCombinedCostChange: annualizedCapital + annualOperating - annualDrivingCostSaved,
      annualNetSavings: annualDrivingCostSaved - annualizedCapital - annualOperating });
  }
  costs.annualDrivingCostBaseline = baselineCarVehicleKm * config.drivingCostPerKm * config.demandDays;
  costs.annualDrivingCostDesign = costs.annualDrivingCostBaseline - costs.annualDrivingCostSaved;
  if (!skipDemand && valid && !markets.some(m => m.served)) warnings.push('No travel market has both endpoints served by distinct stations. Try moving stations or changing access assumptions.');
  if (!skipDemand && capacityUnservedPeople > 0.5) warnings.push(`${Math.round(capacityUnservedPeople).toLocaleString('en-US')} potential daily transit passenger trips remain in cars because of the planned segment capacity.`);
  if (valid && config.serviceHours === 0) warnings.push('Service is off. Construction and maintenance costs remain, with no transit trips or operating fleet.');
  return {
    valid, warnings, stopChecks, spacingKm, config, vehicle, mode: vehicle.mode, costConfig: Object.fromEntries(LINE_COST_KEYS.map(key => [key, config[key]])), stations: cleanStations, legPaths: routeLegPaths, routeKm, stationCount: cleanStations.length, legKm, legMinutes, markets, hourly, segmentLoads,
    baseline: { carTrips: baselineCarTrips, carVehicleKm: baselineCarVehicleKm, avgTravelMinutes: baselineAverageMinutes, personTrips: config.demandTrips },
    design: { carTrips: baselineCarTrips - divertedCarTrips, railPassengerTrips, divertedCarTrips,
      carReductionPct: baselineCarTrips ? 100 * divertedCarTrips / baselineCarTrips : 0,
      avgTravelMinutes: designAverageMinutes, railTravelMinutes: railAverageMinutes, passengerCapacityPerHour,
      carVehicleKm: baselineCarVehicleKm - avoidedVehicleKm, avoidedVehicleKm, capacityUnservedPeople, offHoursUnservedPeople,
      coveredDemandPeople: sum(markets.filter(m => m.served).map(m => m.demandPeople)), peakUtilization, peakPotentialUtilization },
    operations: { oneWayMinutes, roundTripMinutes, operatingTrains, trainsRequired, spareTrains: trainsRequired - operatingTrains,
      usablePassengersPerTrain: config.capacity * config.usableLoadFactor,
      trainKmPerYear, serviceStartHour: adjustedServiceStartHour, serviceEndHour, passengerCapacityPerHour, peakUtilization, peakPotentialUtilization },
    costs,
    metadata: { model: 'synthetic-transit-design-v2', mode: vehicle.mode, demandUnit: 'one-way person trips per synthetic day', tripUnit: 'one-way vehicle trips per synthetic day',
      currency: 'USD', demandSource: 'invented weighted neighborhood pairs and hourly profile', currentTrafficCalibrated: false,
      baselineDescription: 'The same synthetic car-travel market without this hypothetical line', geometryDescription: 'supplied route paths or straight stop links × editable alignment factor; not an engineered alignment' },
  };
}
