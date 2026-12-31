import { readFile, writeFile } from 'node:fs/promises';
import { buildBusIntegrationStudy } from '../../public/projects/oahu-flow-lab/bus-integration-model.js';
import { PROPOSED_NETWORK, LINE_CONFIG_KEYS } from '../../public/projects/oahu-flow-lab/rail-network.js';
import { EWA_FERRY_TRANSFER_LINKS } from '../../public/projects/oahu-flow-lab/ewa-ferry.js';
import { DEFAULT_RAIL_CONFIG, LINE_COST_KEYS, MODE_COST_DEFAULTS, VEHICLE_PRESETS, TRANSIT_MODE_DEFAULTS } from '../../public/projects/oahu-flow-lab/rail-model.js';
import { normalizeRailServicePlan } from '../../public/projects/oahu-flow-lab/rail-service-model.js';
const sum = values => values.reduce((a,b) => a+b, 0);
// Reproduce the designer's initial line/global settings without browser state.
const lines = structuredClone(PROPOSED_NETWORK).map(line => {
  const vehicle = VEHICLE_PRESETS.find(vehicle => vehicle.id === line.vehicleId), mode = line.mode || 'rail';
  return {...line,
    config: {...Object.fromEntries(LINE_CONFIG_KEYS.map(key => [key,line.config?.[key] ?? vehicle?.defaults[key] ?? TRANSIT_MODE_DEFAULTS[mode]?.[key] ?? DEFAULT_RAIL_CONFIG[key]])), ...(mode !== 'rail' ? {alignmentFactor:line.config?.alignmentFactor ?? 1} : {})},
    costConfig:Object.fromEntries(LINE_COST_KEYS.map(key => [key,line.costConfig?.[key] ?? MODE_COST_DEFAULTS[mode]?.[key] ?? DEFAULT_RAIL_CONFIG[key]])),
  };
});
const config = Object.fromEntries(Object.entries(DEFAULT_RAIL_CONFIG).filter(([key]) => !LINE_CONFIG_KEYS.includes(key)));
const study = buildBusIntegrationStudy({lines,transferLinks:structuredClone(EWA_FERRY_TRANSFER_LINKS),config,plan:{scenario:'coordinated',dayType:'weekday'},railServicePlan:normalizeRailServicePlan()});
const driverMinutes = result => sum(result.markets.map(market => market.driverCohortMinutes));
const existingMinutes = result => sum(result.markets.flatMap(market => market.paths.map(path => path.existingTransitPassengerTrips * path.railMinutes)));
const summary = entry => ({id:entry.id,label:entry.label,
  carTrips:entry.result.design.carTrips,
  carVehicleKm:entry.result.design.carVehicleKm,
  uniqueTransitJourneys:entry.result.design.railPassengerTrips,
  driverToTransitJourneys:entry.result.design.newTransitPassengerTrips,
  existingTransitJourneys:entry.result.design.existingTransitPassengerTrips,
  existingTransitUnservedJourneys:entry.result.design.existingTransitUnservedPeople,
  existingTransitAverageMinutes:existingMinutes(entry.result)/entry.result.design.existingTransitPassengerTrips,
  driverCohortPersonMinutes:driverMinutes(entry.result),
  averageServedTransitMinutes:entry.result.design.railTravelMinutes,
  capital:entry.result.costs.capexTotal,
  annualOperating:entry.result.costs.annualOperating,
  capacityUnserved:entry.result.design.capacityUnservedPeople,
  coveredMarkets:entry.coverage.servedMarketCount,
  totalMarkets:entry.coverage.marketCount,
});
const current=summary(study.current), proposed=summary(study.coordinated);
const baseline = {
  version:'case-study-2026-12-26-lanes', generatedOn:'2026-12-26',
  sourceModel:'synthetic-transit-network-v3', comparison:'current-to-coordinated',
  sourceScheduleSnapshot:study.data.meta.verifiedAt,
  currency:'USD', monetaryBasis:'Constant-dollar scenario allowances; cost inputs have no audited price year. The default $20.10/hour uses a 2024-dollar USDOT reference without implying construction inputs share that price basis.',
  scope:'All ten proposed rail, ferry and express/connector bus lines, retained useful direct buses and adapted neighborhood bus services. The unpriced Makakilo road option is excluded.',
  demandPersonTrips:study.coordinated.result.config.demandTrips,
  driverCohortPersonTrips:study.coordinated.result.design.driverDemandPeople,
  existingTransitShare:study.plan.existingTransitShare,
  demandDays:study.coordinated.result.config.demandDays,
  operatingDays:study.coordinated.result.config.operatingDays,
  carOccupancy:study.coordinated.result.config.carOccupancy,
  drivingCostPerKm:study.coordinated.result.config.drivingCostPerKm,
  dayType:'weekday',railServicePattern:'transfer',
  current,proposed,
  incrementalCapital:proposed.capital-current.capital,
  incrementalAnnualOperating:proposed.annualOperating-current.annualOperating,
  annualVariableDrivingSavings:study.coordinated.deltaVsCurrent.annualDrivingCostSaved,
  dailyDriverHoursSaved:(current.driverCohortPersonMinutes-proposed.driverCohortPersonMinutes)/60,
  annualDriverHoursSaved:(current.driverCohortPersonMinutes-proposed.driverCohortPersonMinutes)/60*study.coordinated.result.config.demandDays,
  dailyCarTripsAvoided:current.carTrips-proposed.carTrips,
  carReductionPct:(current.carTrips-proposed.carTrips)/current.carTrips*100,
  dailyVehicleKmAvoided:current.carVehicleKm-proposed.carVehicleKm,
  capitalBreakdown:study.coordinated.result.costs.capexBreakdown,
  proposedServices:lines.map(line => ({id:line.id,name:line.name,mode:line.mode})),
  methodology:[
    'One-way journeys in a fixed 60,000-person-trip synthetic weekday cohort, not an islandwide traffic forecast. Only additional former-driver journeys reduce cars.',
    'The initial rail service plan uses transfers at Pearl Highlands, four-car Skyline-compatible trains and 500 planned passengers per train; the Windward corridor has separate tracks.',
    'Time compares the same former-driver cohort in both cases: car minutes for those still driving plus full modeled walk, wait, transfer and riding minutes for those on transit. Negative time savings remain negative.',
    'Existing-transit travel times are reported separately but not monetized because different served cohorts and unserved journeys prevent a like-for-like time comparison.',
    'Both cases use the same 13 HDOT weekday lane schedules. Driving time varies by market, direction and interval with modeled capacity and carpool use. No extra road-congestion time benefit, fixed car-ownership savings, emissions, health, safety or land-value benefit is claimed.',
    'The weekday operating plan is repeated for 365 operating days, while journey/time/driving benefits repeat for 250 demand days.',
    'Incremental capital removes current catalog assets but charges full allowances for proposed lines, including proposed East–West infrastructure over the existing corridor. This is a conservative overcount of reused rail assets and is not a new-build-only budget.',
    'Land, utilities, detailed tunneling and harbor engineering, construction disruption, fleet renewals and residual asset value are not separately priced. No fare revenue is treated as a social benefit.',
    'Capital is paid at year zero; constant annual incremental operating costs and benefits occur at the end of years 1–30. No growth, construction lead time or inflation is assumed.',
  ],
};
await writeFile(new URL('../../public/projects/oahu-flow-lab/data/case-study-baseline.json',import.meta.url),JSON.stringify(baseline,null,2)+'\n');
const modelURL=new URL('../../public/projects/oahu-flow-lab/case-study-model.js',import.meta.url);
const model=await readFile(modelURL,'utf8');
await writeFile(modelURL,model.replace(/export const CASE_STUDY_BASELINE = deepFreeze\([\s\S]*?export const CASE_STUDY_ROI_DEFAULTS/, 'export const CASE_STUDY_BASELINE = deepFreeze('+JSON.stringify(baseline,null,2)+');\n\nexport const CASE_STUDY_ROI_DEFAULTS'));
console.log('Updated case-study baseline snapshot.');
