import {normalizeLanes} from './special-lanes.js?v=5.7.0';
/** A bounded, representative first/last-mile study; not an islandwide GTFS router. */
import { SYNTHETIC_MARKETS } from './rail-model.js?v=5.7.0';
import { simulateRailNetwork, previewTransitJourney } from './rail-network-model.js?v=5.9.0';
import { BUS_INTEGRATION_DATA } from './bus-integration-data.js?v=5.5.2';
import { PROPOSED_NETWORK } from './rail-network.js?v=5.7.0';
import { lineLegPaths } from './transit-route-geometry.js?v=3.13.0';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const number = (value, fallback, low, high) => Number.isFinite(value) ? clamp(value, low, high) : fallback;
const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const entries = value => Object.entries(object(value)).filter(([id]) => !['__proto__', 'prototype', 'constructor'].includes(id)).slice(0, 256);
const sum = values => values.reduce((a, b) => a + b, 0);
const clone = value => JSON.parse(JSON.stringify(value));
const unique = items => [...new Map(items.filter(Boolean).map(item => [item.id, item])).values()];
const CASES = [
  ['current', 'Current rail + buses'],
  ['retained', 'Proposed network + existing buses'],
  ['coordinated', 'Proposed network + adapted buses'],
];
export const BUS_INTEGRATION_METHODOLOGY = Object.freeze([
  "All three cases share the same demand total, neighborhood weights, hourly pattern, existing-transit share and walk catchment.",
  "Current and retained cases keep the source bus profiles. The coordinated case replaces each adapted service once, retains direct bus corridors, and adds the selected connectors. Disabling an adaptation restores its current service.",
  "When East–West retains its original existing-rail corridor anchors, it includes all thirteen operating Skyline stops on the source track geometry as one through service. Custom or moved corridor anchors stay as edited.",
  "First and last access is walking. Bus, rail and ferry journeys use the selected services and transfer links. Walk time and the boarding buffer are entered for each connection.",
  "Published departures appear as a reference list. Routing uses average waits and departure-hour service windows. Later connections after closing are excluded from the service-window check.",
  "Existing riders and former drivers share the available seats. Only former drivers change car trips. Existing riders outside the included network or its capacity remain unserved rather than being reassigned to cars.",
  "Car changes are relative to current service. Annual operations repeat the selected day for the configured operating days. Current assets have zero new construction cost. Adapted bus capital charges only positive asset increases over its current counterpart; proposed routes retain their construction allowances.",
]);

function normalizeServiceOverride(supplied) {
    const value = object(supplied), next = {};
    if (typeof value.enabled === 'boolean') next.enabled = value.enabled;
    for (const [key, low, high] of [['headwayMinutes', 2, 60], ['capacity', 10, 150], ['serviceStartHour', 0, 24], ['serviceEndHour', 0, 24]]) {
      if (Number.isFinite(value[key])) next[key] = clamp(value[key], low, high);
    }
    if (next.serviceStartHour !== undefined && next.serviceEndHour !== undefined) next.serviceEndHour = Math.max(next.serviceStartHour, next.serviceEndHour);
    return next;
}

export function normalizeBusPlan(input = {}) {
  input = object(input);
  const routeOverrides = Object.fromEntries(entries(input.routeOverrides).map(([id, supplied]) => {
    const value = object(supplied), next = normalizeServiceOverride(value);
    const dayProfiles = object(value.dayProfiles ?? value.byDay);
    const days = ['weekday', 'saturday', 'sunday'].filter(day => Object.hasOwn(dayProfiles, day));
    if (days.length) next.dayProfiles = Object.fromEntries(days.map(day => [day, normalizeServiceOverride(dayProfiles[day])]));
    return [id, next];
  }));
  const stationOverrides = Object.fromEntries(entries(input.stationOverrides).map(([id, supplied]) => {
    const value = object(supplied), next = {};
    if (Number.isFinite(value.walkMinutes)) next.walkMinutes = clamp(value.walkMinutes, 0, 60);
    if (Number.isFinite(value.bufferMinutes)) next.bufferMinutes = clamp(value.bufferMinutes, 0, 30);
    return [id, next];
  }));
  return {
    dayType: ['weekday', 'saturday', 'sunday'].includes(input.dayType) ? input.dayType : 'weekday',
    scenario: CASES.some(([id]) => id === input.scenario) ? input.scenario : 'coordinated',
    existingTransitShare: number(input.existingTransitShare, 0.2, 0, 1),
    walkCatchmentKm: number(input.walkCatchmentKm ?? input.walkRadiusKm, 0.8, 0.1, 2),
    routeOverrides, stationOverrides,
  };
}

function profileLine(source, dayType, override = {}) {
  const line = clone(source), supplied = source.serviceProfiles?.[dayType];
  const profile = supplied ? clone(supplied) : { unavailable: true, departures: [], sampleTripCount: 0 };
  const windowValid = Number.isFinite(profile.serviceStartHour) && Number.isFinite(profile.serviceEndHour)
    && Number.isFinite(profile.headwayMinutes) && profile.headwayMinutes > 0 && profile.headwayMinutes <= 1440;
  const closed = profile.unavailable === true || !windowValid;
  const start = number(override.serviceStartHour, closed ? 0 : profile.serviceStartHour, 0, 24);
  const end = Math.max(start, number(override.serviceEndHour, closed ? start : profile.serviceEndHour, 0, 24));
  const headwayMinutes = override.headwayMinutes ?? (windowValid ? profile.headwayMinutes : line.config?.headwayMinutes ?? 30);
  const edited = Object.keys(override).some(key => key !== 'enabled');
  const serviceProfile = {
    ...profile, dayType, headwayMinutes, serviceStartHour: start, serviceEndHour: end,
    unavailable: closed && !edited,
    ...(edited ? { departures: [], scheduleEdited: true, scheduleBasis: 'Edited frequency and span assumption; published departures no longer describe this service.' } : {}),
  };
  if (serviceProfile.unavailable) serviceProfile.serviceEndHour = serviceProfile.serviceStartHour;
  return { ...line, enabled: source.enabled !== false && override.enabled !== false,
    config: { ...line.config, headwayMinutes, ...(override.capacity !== undefined ? { capacity: override.capacity } : {}), serviceHours: serviceProfile.serviceEndHour - serviceProfile.serviceStartHour },
    serviceWindow: { startHour: serviceProfile.serviceStartHour, endHour: serviceProfile.serviceEndHour },
    serviceProfile, legMinutesOverride: profile.segmentMinutes,
    unscaledLegIndices: (line.legPaths || []).map((_, index) => index),
  };
}

const studyCache = new WeakMap();

function preserveOperatingStops(lines, data) {
  const current = data.currentSkyline, template = PROPOSED_NETWORK.find(line => line.id === 'eastWest');
  if (!current?.stations?.length || !template) return lines;
  const same = (a, b) => a?.id === b?.id && a.lat === b.lat && a.lon === b.lon;
  const currentIds = new Set(current.stations.map(stop => stop.id));
  const original = template.stations.filter(stop => currentIds.has(stop.id));
  if (original.length < 2) return lines;
  return lines.map(line => {
    if (line.id !== 'eastWest' || (line.mode && line.mode !== 'rail')) return line;
    const start = line.stations?.findIndex(stop => same(stop, original[0])) ?? -1;
    if (start < 0 || !original.every((stop, offset) => same(line.stations[start + offset], stop))) return line;
    const end = start + original.length - 1;
    // A user-authored curved alignment is not the default corridor sketch.
    if (line.legPaths?.slice(start, end).some(path => Array.isArray(path) && path.length > 2)) return line;
    const oldStops = new Map(line.stations.map(stop => [stop.id, stop]));
    const addedIds = current.stations.filter(stop => !oldStops.has(stop.id)).map(stop => stop.id);
    if (!addedIds.length) return line;
    const corridor = current.stations.map(stop => oldStops.get(stop.id) || { ...stop });
    const oldLegs = lineLegPaths(line), sourceLegs = lineLegPaths(current);
    return { ...line, stations: [...line.stations.slice(0, start), ...corridor, ...line.stations.slice(end + 1)],
      legPaths: [...oldLegs.slice(0, start), ...sourceLegs, ...oldLegs.slice(end)],
      unscaledLegIndices: sourceLegs.map((_, index) => start + index),
      retainedOperatingStationIds: current.stations.map(stop => stop.id), addedOperatingStationIds: addedIds,
      integrationNote: 'The effective study service retains all thirteen operating Skyline stops along the unchanged original corridor, on the published track geometry. One through service uses the proposed line frequency; no parallel Skyline service is added.' };
  });
}

export function applyIncrementalCapital(cases, data) {
  // Keep replacement-value references before removing sunk assets from the
  // comparison. Credits apply to capital only, never to service operations.
  const references = new Map(cases[0].result.lineResults.map(line => [line.id, { ...line.costs.capexBreakdown }]));
  const currentIds = new Set([data.currentSkyline?.id, ...(data.currentServices || []).map(line => line.id)]);
  const pairByAdapted = new Map((data.servicePairs || []).filter(pair => pair.currentId && pair.coordinatedId).map(pair => [pair.coordinatedId, pair.currentId]));
  const capitalFields = ['guideway', 'stations', 'fleet', 'depot'];
  for (const entry of cases) {
    const result = entry.result, { discountRate: rate, assetLifeYears: years, contingency } = result.config;
    const recovery = rate === 0 ? 1 / years : rate / (1 - (1 + rate) ** -years);
    const replaceCost = (costs, breakdown) => {
      const capexTotal = sum(Object.values(breakdown)), annualizedCapital = capexTotal * recovery;
      const annualPublicCost = annualizedCapital + costs.annualOperating;
      Object.assign(costs, { capexBreakdown: breakdown, capexTotal, annualizedCapital, annualPublicCost,
        annualCombinedCostChange: annualPublicCost - costs.annualDrivingCostSaved,
        annualNetSavings: costs.annualDrivingCostSaved - annualPublicCost });
    };
    for (const line of result.lineResults) {
      const replacement = { ...line.costs.capexBreakdown }, credit = references.get(pairByAdapted.get(line.id));
      const existing = currentIds.has(line.id);
      const breakdown = Object.fromEntries(capitalFields.map(field => [field, existing ? 0 : Math.max(0, replacement[field] - (credit?.[field] || 0))]));
      breakdown.contingency = sum(Object.values(breakdown)) * contingency;
      replaceCost(line.costs, breakdown);
      line.metadata = { ...line.metadata, capitalBasis: existing ? 'Current catalog assets; no new capital charged' : credit ? 'Positive modeled capital-component increases over current counterpart' : 'Proposed asset allowance',
        replacementValueReference: replacement, ...(credit ? { existingCapitalReference: credit } : {}) };
    }
    const breakdown = Object.fromEntries([...capitalFields, 'contingency'].map(field => [field, sum(result.lineResults.map(line => line.costs.capexBreakdown[field]))]));
    replaceCost(result.costs, breakdown);
    result.metadata.capitalBasis = 'Incremental scenario allowances: current catalog assets excluded; positive component increases for adapted services; full proposed-line allowances. No asset-sale credits.';
  }
}

/** Model all three cases once; a scenario-only selection reuses the results. */
export function buildBusIntegrationStudy({ lines = [], transferLinks = [], config = {}, plan: suppliedPlan = {}, data = BUS_INTEGRATION_DATA, farePlan, railServicePlan = null, lanePlan: suppliedLanes } = {}) {
  const lanePlan=normalizeLanes(suppliedLanes);
  const plan = normalizeBusPlan(suppliedPlan), { scenario, ...modelPlan } = plan;
  const key = JSON.stringify({ lines, transferLinks, config, plan: modelPlan, railServicePlan, farePlan, lanePlan });
  let cache = studyCache.get(data);
  if (!cache) { cache = new Map(); studyCache.set(data, cache); }
  let study = cache.get(key);
  if (!study) {
    const markets = unique([...SYNTHETIC_MARKETS, ...(data.markets || [])]);
    const currentBuses = (data.currentServices || []).map(line => profileLine(line, plan.dayType));
    const currentSkyline = data.currentSkyline ? [profileLine(data.currentSkyline, plan.dayType)] : [];
    const adapted = (data.coordinatedServices || []).map(line => {
      const { dayProfiles = {}, ...fallback } = plan.routeOverrides[line.id] || {};
      return profileLine(line, plan.dayType, { ...fallback, ...dayProfiles[plan.dayType] });
    });
    const adaptedById = new Map(adapted.map(line => [line.id, line]));
    const replacements = new Map((data.servicePairs || []).filter(pair => pair.currentId && pair.coordinatedId).map(pair => [pair.currentId, pair.coordinatedId]));
    const replaced = new Set();
    const coordinatedBuses = currentBuses.map(current => {
      const replacement = adaptedById.get(replacements.get(current.id));
      if (!replacement?.enabled) return current;
      replaced.add(replacement.id); return replacement;
    });
    const replacementIds = new Set(replacements.values());
    coordinatedBuses.push(...adapted.filter(line => line.enabled && !replaced.has(line.id) && !replacementIds.has(line.id)));
    const catalogLinks = clone(data.transferLinks || []);
    const proposed = preserveOperatingStops(lines, data);
    const caseLines = [unique([...currentSkyline, ...currentBuses]), unique([...proposed, ...currentBuses]), unique([...proposed, ...coordinatedBuses])];
    const cases = CASES.map(([id, label], index) => {
      const physicalLines = caseLines[index];
      const effectiveTransferLinks = unique([...(index ? clone(transferLinks) : []), ...catalogLinks]).map(link => ({ ...link,
        ...(id === 'coordinated' ? plan.stationOverrides[link.hubStationId || link.toStationId] : {}),
      }));
      const result = simulateRailNetwork({ dayType:plan.dayType, lanePlan:index?lanePlan:undefined, lines: physicalLines, transferLinks: effectiveTransferLinks, farePlan: index ? farePlan : (farePlan ? {...farePlan,policy:'holo'} : undefined), railServicePlan: index ? railServicePlan : null,
        config: { ...config, catchmentKm: plan.walkCatchmentKm }, markets, existingTransitShare: plan.existingTransitShare, accessMode: 'walk' });
      const effectiveLines = result.railService?.effectiveLines || physicalLines;
      const covered = result.markets.filter(market => market.railPassengerTrips > 0);
      const coveredDemandPeople = sum(covered.map(market => market.demandPeople));
      result.metadata = { ...result.metadata, integrationCase: id, dayType: plan.dayType, currentTrafficCalibrated: false,
        baselineDescription: 'Same synthetic former-driver cohort before any modeled transit; compare against study.current for current-service car changes.',
        operatingCostBasis: `Selected ${plan.dayType} reference day repeated for ${result.config.operatingDays} operating days`,
      };
      result.methodology = [...BUS_INTEGRATION_METHODOLOGY, ...result.methodology];
      return { id, label, physicalLines, lines: effectiveLines, effectiveLines, transferLinks: effectiveTransferLinks, effectiveTransferLinks, result,
        coverage: { marketCount: result.markets.length, servedMarketCount: covered.length, coveredDemandPeople,
          totalDemandPeople: result.config.demandTrips, uncoveredDemandPeople: Math.max(0, result.config.demandTrips - coveredDemandPeople) } };
    });
    applyIncrementalCapital(cases, data);
    const current = cases[0].result;
    for (const entry of cases) {
      const result = entry.result, carTrips = current.design.carTrips - result.design.carTrips;
      entry.deltaVsCurrent = {
        carTrips, carReductionPct: current.design.carTrips ? carTrips / current.design.carTrips * 100 : 0,
        newTransitPassengerTrips: result.design.newTransitPassengerTrips - current.design.newTransitPassengerTrips,
        existingTransitPassengerTrips: result.design.existingTransitPassengerTrips - current.design.existingTransitPassengerTrips,
        annualOperating: result.costs.annualOperating - current.costs.annualOperating,
        capex: result.costs.capexTotal - current.costs.capexTotal,
        annualDrivingCostSaved: result.costs.annualDrivingCostSaved - current.costs.annualDrivingCostSaved,
      };
    }
    study = { data, cases, current: cases[0], retained: cases[1], coordinated: cases[2], markets,
      origins: unique(markets.map(market => market.origin)), destinations: unique(markets.map(market => market.destination)),
      neighborhoodExamples: data.markets || [], methodology: BUS_INTEGRATION_METHODOLOGY };
    cache.set(key, study);
    if (cache.size > 4) cache.delete(cache.keys().next().value);
  }
  const selected = study.cases.find(entry => entry.id === scenario);
  if (scenario === 'current' && ((farePlan && farePlan.policy !== 'holo') || Object.keys(lanePlan).length)) {
    // Keep current HOLO fares and lane schedules fixed even on a road-only redesign
    // of today's routes. Existing service still receives the sunk asset credit.
    const result = simulateRailNetwork({dayType:plan.dayType,lanePlan,lines: selected.physicalLines, transferLinks: selected.transferLinks,
      config: {...config,catchmentKm:plan.walkCatchmentKm}, markets:study.markets,
      existingTransitShare:plan.existingTransitShare,accessMode:'walk',farePlan});
    result.metadata={...result.metadata,...selected.result.metadata};
    result.methodology=selected.result.methodology;
    const covered=result.markets.filter(market=>market.railPassengerTrips>0);
    const coveredDemandPeople=sum(covered.map(market=>market.demandPeople));
    const alt={...selected,result,coverage:{...selected.coverage,servedMarketCount:covered.length,coveredDemandPeople,
      uncoveredDemandPeople:Math.max(0,result.config.demandTrips-coveredDemandPeople)}};
    applyIncrementalCapital([alt],data);
    const cur=study.current.result;
    const carTrips=cur.design.carTrips-result.design.carTrips;
    alt.deltaVsCurrent={...selected.deltaVsCurrent,annualOperating:result.costs.annualOperating-cur.costs.annualOperating,carTrips,carReductionPct:cur.design.carTrips?carTrips/cur.design.carTrips*100:0,
      newTransitPassengerTrips:result.design.newTransitPassengerTrips-cur.design.newTransitPassengerTrips,
      existingTransitPassengerTrips:result.design.existingTransitPassengerTrips-cur.design.existingTransitPassengerTrips,
      annualDrivingCostSaved:result.costs.annualDrivingCostSaved-cur.costs.annualDrivingCostSaved};
    return {...study,plan,selected:alt};
  }
  return { ...study, plan, selected };
}

export function previewBusIntegrationJourney({ study, origin, destination, hour = 12 } = {}) {
  return (study?.cases || []).map(entry => ({ id: entry.id, label: entry.label,
    journey: previewTransitJourney({ result: entry.result, origin, destination, hour }) }));
}
