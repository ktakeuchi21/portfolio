import {laneCalendar,corridorSections,tripFactor} from './special-lanes.js?v=5.7.0';
/**
 * Oʻahu Flow — a deliberately illustrative, one-hour corridor model.
 *
 * Units: demand, people, served and capacity = people / representative hour;
 * time, delay and headway = minutes; modeShares = fractions; roadLoad = ratio;
 * cost = incremental USD millions relative to DEFAULTS, not project estimates.
 * No count, choice coefficient, cost or road capacity here is calibrated.
 */

export const CORRIDORS = Object.freeze([
  { id: 'west', name: 'Kapolei → Honolulu', short: 'West', freeFlow: 35, railAvailable: true },
  { id: 'ewa', name: 'ʻEwa → Honolulu', short: 'ʻEwa', freeFlow: 32, railAvailable: true },
  { id: 'central', name: 'Mililani → Honolulu', short: 'Central', freeFlow: 33, railAvailable: false },
  { id: 'windward', name: 'Kāneʻohe → Honolulu', short: 'Windward', freeFlow: 22, railAvailable: false },
  { id: 'coast', name: 'Waiʻanae → Honolulu', short: 'Leeward coast', freeFlow: 49, railAvailable: true },
].map(Object.freeze));

export const DEFAULTS = Object.freeze({
  corridor: 'west',
  hour: 7.5,
  demand: 100,
  busHeadway: 15,
  railHeadway: 10,
  zipper: true,
  busPriority: false,
  railExtension: false,
  extraLane: false,
  transitShift: 0,
  occupancy: 1.25,
});

export const PRESETS = Object.freeze({
  baseline: DEFAULTS,
  bus: Object.freeze({ ...DEFAULTS, busHeadway: 8, busPriority: true, transitShift: 12 }),
  rail: Object.freeze({ ...DEFAULTS, railHeadway: 6, railExtension: true, transitShift: 16 }),
  balanced: Object.freeze({ ...DEFAULTS, busHeadway: 8, railHeadway: 6, busPriority: true, railExtension: true, transitShift: 20 }),
  road: Object.freeze({ ...DEFAULTS, extraLane: true }),
});

// Transparent synthetic assumptions. Each corridor is a separate experiment;
// summing these cases would double-count shared roads and railway capacity.
const ASSUMPTIONS = Object.freeze({
  west: { peakPeople: 7800, roadVehicles: 4100, busRoutes: 4, railAllocation: 0.34, busShare: 0.10, railShare: 0.06, railRide: 34, railAccess: 8 },
  ewa: { peakPeople: 4400, roadVehicles: 2300, busRoutes: 3, railAllocation: 0.22, busShare: 0.12, railShare: 0.06, railRide: 27, railAccess: 12 },
  central: { peakPeople: 5200, roadVehicles: 2700, busRoutes: 4, railAllocation: 0, busShare: 0.15, railShare: 0, railRide: 0, railAccess: 0 },
  windward: { peakPeople: 3600, roadVehicles: 2050, busRoutes: 3, railAllocation: 0, busShare: 0.16, railShare: 0, railRide: 0, railAccess: 0 },
  coast: { peakPeople: 3500, roadVehicles: 1700, busRoutes: 3, railAllocation: 0.16, busShare: 0.10, railShare: 0.03, railRide: 34, railAccess: 25 },
});

export const METHODOLOGY = Object.freeze([
  "Each selected corridor is an independent catchment. Shared bottlenecks, feeder paths and rail capacity prevent adding corridor results into an island total.",
  "Weekday demand peaks in the morning and evening. The dominant direction is toward Honolulu before 13:00 and away from Honolulu after 13:00; reverse-direction traffic is excluded.",
  "Demand counts people departing during one hour. Served people can enter that hour’s service; the remainder queue. Each hour starts fresh, without carrying queues into the next hour.",
  "Baseline bus/rail shares are fixed by corridor. The mode-shift slider moves percentage points from car to transit. Available rail receives 60% of that shift and bus 40%; corridors or hours without rail put all shifted trips onto bus.",
  "Road travel time uses free-flow time × [1 + 0.15 × road load⁴], plus a point-queue delay of 30 × max(0, road load − 1) minutes. Excess departures are reported separately.",
  "Bus capacity uses 70 people per bus and 3–4 overlapping routes. All scheduled buses use road capacity, including spare passenger capacity. Bus priority removes 70% of congestion delay. Bus and car service share road throughput.",
  "Rail capacity uses 500 people per train and a corridor allocation of 16–34% of line capacity. No rail service is available before 04:00 or from 22:30; those baseline rail trips are reassigned 70% to car and 30% to bus.",
  "Current rail represents East Kapolei–Kalihi Transit Center, with a bus transfer to downtown. West rail running time is 34 minutes. The proposed downtown extension adds 8 running minutes and removes an 18-minute transfer. It does not add a rail corridor to Central or Windward Oʻahu.",
  "Rail headway is the daytime setting. From 20:30 to 22:30 it is multiplied by 1.5, matching the baseline change from 10 to 15 minutes. Fractional closing-hour values reflect service at that clock time.",
  "HDOT weekday lanes affect the sections used by each corridor. The zipper switch also controls the Nimitz extension. Shoulder and contraflow capacity, route choice and carpool use are estimates.",
  "Average trip time is weighted by assigned travelers and includes a queue penalty. Road time includes 5 minutes to park and walk. Transit times include access, half-headway waiting and destination walking.",
  "Capital and annual operating costs show changes in USD millions relative to the current-setting baseline. They exclude existing spending, finance, land, lifecycle replacement, fare revenue and induced demand.",
]);

const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const bell = (hour, center, width) => Math.exp(-0.5 * ((hour - center) / width) ** 2);

function normalize(input = {}) {
  const cfg = { ...DEFAULTS, ...input };
  cfg.corridor = CORRIDORS.some(c => c.id === cfg.corridor) ? cfg.corridor : DEFAULTS.corridor;
  cfg.hour = clamp(finite(cfg.hour, DEFAULTS.hour), 0, 23.999);
  cfg.demand = clamp(finite(cfg.demand, DEFAULTS.demand), 50, 150);
  cfg.busHeadway = clamp(finite(cfg.busHeadway, DEFAULTS.busHeadway), 5, 30);
  cfg.railHeadway = clamp(finite(cfg.railHeadway, DEFAULTS.railHeadway), 5, 20);
  cfg.transitShift = clamp(finite(cfg.transitShift, DEFAULTS.transitShift), 0, 25);
  cfg.occupancy = clamp(finite(cfg.occupancy, DEFAULTS.occupancy), 1, 3);
  for (const key of ['zipper', 'busPriority', 'railExtension', 'extraLane']) cfg[key] = Boolean(cfg[key]);
  return cfg;
}

function costFor(cfg, corridor) {
  // USD millions. All coefficients are intentionally round toy assumptions.
  // Faster service is assumed to need spare/new fleet in proportion to service.
  const busServiceChange = 15 / cfg.busHeadway - 1;
  const railServiceChange = corridor.railAvailable ? 10 / cfg.railHeadway - 1 : 0;
  const extension = corridor.railAvailable && cfg.railExtension;
  return {
    capitalMillions:
      Math.max(0, busServiceChange) * 24 +
      Math.max(0, railServiceChange) * 90 +
      (cfg.busPriority ? 30 : 0) +
      (extension ? 1500 : 0) +
      (cfg.extraLane ? 300 : 0),
    annualMillions:
      busServiceChange * 12 + railServiceChange * 18 +
      (cfg.busPriority ? 2 : 0) +
      (extension ? 20 : 0) +
      (cfg.extraLane ? 3 : 0),
  };
}

/** Return one representative-hour scenario. All inputs are clamped safely. */
export function simulate(input = {}) {
  const cfg = normalize(input);
  const corridor = CORRIDORS.find(c => c.id === cfg.corridor);
  const assumptions = ASSUMPTIONS[cfg.corridor];
  const direction = cfg.hour < 13 ? 'inbound' : 'outbound';
  const profile = 0.14 + 0.86 * bell(cfg.hour, 7.5, 1.65) + 0.76 * bell(cfg.hour, 17, 2.05) + 0.12 * bell(cfg.hour, 12, 2);
  const peakProfile = 0.14 + 0.86 + 0.76 * bell(7.5, 17, 2.05) + 0.12 * bell(7.5, 12, 2);
  const people = Math.round(assumptions.peakPeople * (cfg.demand / 100) * profile / peakProfile);
  const railOpen = corridor.railAvailable && cfg.hour >= 4 && cfg.hour < 22.5;
  const railHeadway = cfg.railHeadway * (cfg.hour >= 20.5 ? 1.5 : 1);
  const lanePlan=cfg.zipper?cfg.lanePlan:{...cfg.lanePlan,zipper:{enabled:false}};
  const lanes=laneCalendar(lanePlan,cfg.dayType,cfg.occupancy).at(cfg.hour);
  const path=corridorSections(cfg.corridor);
  const zipperActive=Boolean(path.waiawa&&direction==='inbound'&&lanes.active.zipper);
  const capacityFactor=1/tripFactor(path,direction==='outbound',corridor.freeFlow*.85,lanes);
  const notes = [];

  let busShare = assumptions.busShare;
  let railShare = assumptions.railShare;
  if (!railOpen) {
    busShare += railShare * 0.3;
    railShare = 0;
    if (corridor.railAvailable) notes.push('Rail is closed at this time. Its baseline trips are reassigned to car (70%) and bus (30%).');
  }
  const shift = Math.min(cfg.transitShift / 100, 1 - busShare - railShare);
  busShare += shift * (railOpen ? 0.4 : 1);
  railShare += railOpen ? shift * 0.6 : 0;
  const carShare = 1 - busShare - railShare;
  const modeShares = { car: carShare, bus: busShare, rail: railShare };
  const carPeople = people * carShare;
  const busPeople = people * busShare;
  // Derive the final count as a remainder to preserve people exactly.
  const railPeople = people - carPeople - busPeople;

  const busVehicles = (60 / cfg.busHeadway) * assumptions.busRoutes;
  const busCapacityScheduled = busVehicles * 70;
  const busScheduled = Math.min(busPeople, busCapacityScheduled);
  const carVehicles = carPeople / cfg.occupancy;
  const vehicleDemand = carVehicles + busVehicles;
  const roadCapacity = assumptions.roadVehicles * capacityFactor + (cfg.extraLane ? 1350 : 0);
  const roadLoad = vehicleDemand / roadCapacity;
  const roadServiceFraction = Math.min(1, roadCapacity / Math.max(1, vehicleDemand));
  const carServed = carPeople * roadServiceFraction;
  const busCapacity = busCapacityScheduled * roadServiceFraction;
  const busServed = busScheduled * roadServiceFraction;
  const railCapacity = railOpen ? (60 / railHeadway) * 500 * assumptions.railAllocation : 0;
  const railServed = Math.min(Math.max(0, railPeople), railCapacity);

  const delay = corridor.freeFlow * 0.15 * roadLoad ** 4 + 30 * Math.max(0, roadLoad - 1);
  const roadTime = corridor.freeFlow + delay + 5;
  const busPlatformQueue = 30 * Math.max(0, busPeople / Math.max(1, busCapacityScheduled) - 1);
  const busTime = corridor.freeFlow * 1.2 + delay * (cfg.busPriority ? 0.3 : 0.85) + 8 + cfg.busHeadway / 2 + busPlatformQueue;
  const railPlatformQueue = railOpen ? 30 * Math.max(0, railPeople / Math.max(1, railCapacity) - 1) : 0;
  const extension = cfg.railExtension && corridor.railAvailable;
  const railTime = railOpen ? assumptions.railRide + assumptions.railAccess + 6 + railHeadway / 2 + (extension ? 8 : 18) + railPlatformQueue : 0;
  const modes = [
    { id: 'car', name: 'Car', people: carPeople, time: roadTime, served: carServed, capacity: Math.max(0, roadCapacity - busVehicles * roadServiceFraction) * cfg.occupancy },
    { id: 'bus', name: 'Bus', people: busPeople, time: busTime, served: busServed, capacity: busCapacity },
    { id: 'rail', name: 'Rail + connection', people: Math.max(0, railPeople), time: railTime, served: railServed, capacity: railCapacity },
  ];
  const servedPeople = Math.min(people, carServed + busServed + railServed);
  const unservedPeople = Math.max(0, people - servedPeople);
  const avgTime = (carPeople * roadTime + busPeople * busTime + Math.max(0, railPeople) * railTime) / people;

  if (unservedPeople > 0.01) notes.push('Demand exceeds service in this hour; the excess remains queued. These queues do not carry into the next chart hour.');
  if (!corridor.railAvailable) notes.push('No direct rail option is modeled for this corridor. Rail controls have no effect and all explicit mode shift goes to bus.');
  if (corridor.railAvailable) notes.push(extension ? 'Proposed downtown extension: +8 rail minutes, removing the 18-minute bus transfer.' : 'Current rail requires a bus connection from Kalihi Transit Center to downtown.');
  if (cfg.corridor === 'coast') notes.push('Leeward coast rail trips include an assumed 25-minute feeder journey to East Kapolei. This is not a rail line to Waiʻanae.');
  if (cfg.hour >= 20.5 && railOpen) notes.push('Evening rail headway is 1.5× the daytime setting; baseline is 15 minutes after 20:30.');
  if (cfg.zipper && !zipperActive) notes.push('No zipper service on this trip.');

  return {
    people,
    avgTime,
    roadTime,
    delay,
    servedPeople,
    unservedPeople,
    roadLoad,
    queuePeople: unservedPeople,
    modeShares,
    modes,
    cost: costFor(cfg, corridor),
    direction,
    zipperActive, capacityFactor,
    notes,
  };
}

/** 24 independent clock-hour snapshots; baseline shares demand and corridor. */
export function dailySeries(input = {}) {
  const cfg = normalize(input);
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    baselineTime: simulate({ ...DEFAULTS, corridor: cfg.corridor, demand: cfg.demand, dayType: cfg.dayType, hour }).avgTime,
    scenarioTime: simulate({ ...cfg, hour }).avgTime,
  }));
}
