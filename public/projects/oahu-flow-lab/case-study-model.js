/**
 * Saved designer baseline plus a pure, constant-dollar time/vehicle-cost screen.
 * Regenerate the snapshot with scripts/oahu-flow-lab/baseline.mjs.
 * This module deliberately avoids loading the large routing data in the essay.
 */
const deepFreeze = value => {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
};

export const CASE_STUDY_BASELINE = deepFreeze({
  "version": "case-study-2026-12-26-lanes",
  "generatedOn": "2026-12-26",
  "sourceModel": "synthetic-transit-network-v3",
  "comparison": "current-to-coordinated",
  "sourceScheduleSnapshot": "2026-10-10",
  "currency": "USD",
  "monetaryBasis": "Constant-dollar scenario allowances; cost inputs have no audited price year. The default $20.10/hour uses a 2024-dollar USDOT reference without implying construction inputs share that price basis.",
  "scope": "All ten proposed rail, ferry and express/connector bus lines, retained useful direct buses and adapted neighborhood bus services. The unpriced Makakilo road option is excluded.",
  "demandPersonTrips": 60000,
  "driverCohortPersonTrips": 48000,
  "existingTransitShare": 0.2,
  "demandDays": 250,
  "operatingDays": 365,
  "carOccupancy": 1.25,
  "drivingCostPerKm": 0.24,
  "dayType": "weekday",
  "railServicePattern": "transfer",
  "current": {
    "id": "current",
    "label": "Current rail + buses",
    "carTrips": 36160.33787510275,
    "carVehicleKm": 914503.792617997,
    "uniqueTransitJourneys": 8673.906793634205,
    "driverToTransitJourneys": 2799.5776561215675,
    "existingTransitJourneys": 5874.32913751264,
    "existingTransitUnservedJourneys": 6125.67086248736,
    "existingTransitAverageMinutes": 76.30408403310675,
    "driverCohortPersonMinutes": 2550664.120172409,
    "averageServedTransitMinutes": 73.76227917499016,
    "capital": 0,
    "annualOperating": 173880811.7339301,
    "capacityUnserved": 1909.6710014949856,
    "coveredMarkets": 51,
    "totalMarkets": 54
  },
  "proposed": {
    "id": "coordinated",
    "label": "Proposed network + adapted buses",
    "carTrips": 28051.687563807944,
    "carVehicleKm": 669624.8476351989,
    "uniqueTransitJourneys": 20653.134971489508,
    "driverToTransitJourneys": 12935.390545240069,
    "existingTransitJourneys": 7717.7444262494455,
    "existingTransitUnservedJourneys": 4282.2555737505545,
    "existingTransitAverageMinutes": 54.330017226445726,
    "driverCohortPersonMinutes": 2406603.65926645,
    "averageServedTransitMinutes": 52.7499682649861,
    "capital": 34720561755.69118,
    "annualOperating": 642907923.0412377,
    "capacityUnserved": 0,
    "coveredMarkets": 54,
    "totalMarkets": 54
  },
  "incrementalCapital": 34720561755.69118,
  "incrementalAnnualOperating": 469027111.3073076,
  "annualVariableDrivingSavings": 14692736.698967893,
  "dailyDriverHoursSaved": 2401.0076817659815,
  "annualDriverHoursSaved": 600251.9204414954,
  "dailyCarTripsAvoided": 8108.650311294805,
  "carReductionPct": 22.42415527006954,
  "dailyVehicleKmAvoided": 244878.9449827982,
  "capitalBreakdown": {
    "guideway": 24886266071.21961,
    "stations": 1672183333.3333335,
    "fleet": 788000000,
    "depot": 430000000,
    "contingency": 6944112351.138235
  },
  "proposedServices": [
    {
      "id": "eastWest",
      "name": "East–West",
      "mode": "rail"
    },
    {
      "id": "northShore",
      "name": "Haleʻiwa–Pearl Highlands",
      "mode": "rail"
    },
    {
      "id": "windward",
      "name": "Town–Kalihi Valley–Kailua",
      "mode": "rail"
    },
    {
      "id": "iroquoisFerry",
      "name": "Iroquois Point–Hickam ferry",
      "mode": "ferry"
    },
    {
      "id": "hickamRail",
      "name": "Makalapa–Hickam rail",
      "mode": "rail"
    },
    {
      "id": "ewaHonoluluFerry",
      "name": "ʻEwa–Honolulu express ferry",
      "mode": "ferry"
    },
    {
      "id": "ewaFerryBus",
      "name": "ʻEwa ferry feeder",
      "mode": "bus"
    },
    {
      "id": "honoluluFerryBus",
      "name": "Honolulu ferry connector",
      "mode": "bus"
    },
    {
      "id": "northShoreExpress",
      "name": "North Shore–Town express",
      "mode": "bus"
    },
    {
      "id": "koolauloaExpress",
      "name": "Koʻolauloa–Town express",
      "mode": "bus"
    }
  ],
  "methodology": [
    "One-way journeys in a fixed 60,000-person-trip synthetic weekday cohort, not an islandwide traffic forecast. Only additional former-driver journeys reduce cars.",
    "The initial rail service plan uses transfers at Pearl Highlands, four-car Skyline-compatible trains and 500 planned passengers per train; the Windward corridor has separate tracks.",
    "Time compares the same former-driver cohort in both cases: car minutes for those still driving plus full modeled walk, wait, transfer and riding minutes for those on transit. Negative time savings remain negative.",
    "Existing-transit travel times are reported separately but not monetized because different served cohorts and unserved journeys prevent a like-for-like time comparison.",
    "Both cases use the same 13 HDOT weekday lane schedules. Driving time varies by market, direction and interval with modeled capacity and carpool use. No extra road-congestion time benefit, fixed car-ownership savings, emissions, health, safety or land-value benefit is claimed.",
    "The weekday operating plan is repeated for 365 operating days, while journey/time/driving benefits repeat for 250 demand days.",
    "Incremental capital removes current catalog assets but charges full allowances for proposed lines, including proposed East–West infrastructure over the existing corridor. This is a conservative overcount of reused rail assets and is not a new-build-only budget.",
    "Land, utilities, detailed tunneling and harbor engineering, construction disruption, fleet renewals and residual asset value are not separately priced. No fare revenue is treated as a social benefit.",
    "Capital is paid at year zero; constant annual incremental operating costs and benefits occur at the end of years 1–30. No growth, construction lead time or inflation is assumed."
  ]
});

export const CASE_STUDY_ROI_DEFAULTS = Object.freeze({
  valueOfTime: 20.10,
  benefitRealization: 1,
  costMultiplier: 1,
  discountRate: 0.07,
  years: 30,
});

const bounded = (value, fallback, low, high) => Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : fallback;

export function normalizeCaseStudyROI(input = {}) {
  input = input && typeof input === 'object' ? input : {};
  return {
    valueOfTime: bounded(input.valueOfTime, CASE_STUDY_ROI_DEFAULTS.valueOfTime, 0, 200),
    benefitRealization: bounded(input.benefitRealization, CASE_STUDY_ROI_DEFAULTS.benefitRealization, 0, 2),
    costMultiplier: bounded(input.costMultiplier, CASE_STUDY_ROI_DEFAULTS.costMultiplier, 0, 5),
    discountRate: bounded(input.discountRate, CASE_STUDY_ROI_DEFAULTS.discountRate, 0, .2),
    years: Math.round(bounded(input.years, CASE_STUDY_ROI_DEFAULTS.years, 1, 100)),
  };
}

/** End-of-year annuity present-value factor, including a zero-discount case. */
export function presentValueFactor(rate, years) {
  if (!Number.isFinite(rate) || rate < 0 || !Number.isInteger(years) || years < 1) {
    throw new RangeError('Use a nonnegative finite discount rate and a positive whole number of years.');
  }
  return rate === 0 ? years : -Math.expm1(-years * Math.log1p(rate)) / rate;
}

/**
 * Capital at year zero, level benefits/costs at the end of years 1..N.
 * Capital is counted once; the designer's annualized capital is NOT also added.
 * Benefits are marginal vehicle running costs and driver-cohort person-hours.
 * No fares, fixed car ownership costs, or unexplained "social ROI" uplift.
 */
export function evaluateCaseStudyROI(input = {}, baseline = CASE_STUDY_BASELINE) {
  const options = normalizeCaseStudyROI(input);
  for (const key of ['incrementalCapital', 'incrementalAnnualOperating', 'annualVariableDrivingSavings', 'annualDriverHoursSaved']) {
    if (!Number.isFinite(baseline?.[key])) throw new TypeError(`Baseline ${key} must be a finite number.`);
  }
  if (baseline.incrementalCapital < 0) throw new RangeError('Upfront capital must not be negative.');
  const { valueOfTime, benefitRealization, costMultiplier, discountRate, years } = options;
  const factor = presentValueFactor(discountRate, years);
  const upfrontCapital = baseline.incrementalCapital * costMultiplier;
  const annualOperatingCost = baseline.incrementalAnnualOperating * costMultiplier;
  const annualVehicleSavings = baseline.annualVariableDrivingSavings * benefitRealization;
  // Preserve negative travel-time changes; do not turn a slower trip into a benefit.
  const annualTimeSavingsValue = baseline.annualDriverHoursSaved * valueOfTime * benefitRealization;
  const annualGrossBenefit = annualVehicleSavings + annualTimeSavingsValue;
  const annualNetBenefit = annualGrossBenefit - annualOperatingCost;
  const presentValueBenefits = annualGrossBenefit * factor;
  const presentValueOperatingCost = annualOperatingCost * factor;
  const presentValueCosts = upfrontCapital + presentValueOperatingCost;
  const netPresentValue = presentValueBenefits - presentValueCosts;
  const benefitCostRatio = presentValueCosts > 0 ? presentValueBenefits / presentValueCosts : null;
  const netReturnPct = presentValueCosts > 0 ? netPresentValue / presentValueCosts * 100 : null;
  const simplePaybackYears = annualNetBenefit > 0 ? upfrontCapital / annualNetBenefit : null;
  let discountedPaybackYears = upfrontCapital === 0 && annualNetBenefit >= 0 ? 0 : null;
  if (discountedPaybackYears === null && annualNetBenefit > 0) {
    for (let year = 1; year <= years; year++) {
      if (annualNetBenefit * presentValueFactor(discountRate, year) >= upfrontCapital) {
        discountedPaybackYears = year;
        break;
      }
    }
  }
  const annualBenefitNeededToBreakEven = upfrontCapital / factor + annualOperatingCost;
  const additionalAnnualBenefitNeeded = Math.max(0, annualBenefitNeededToBreakEven - annualGrossBenefit);
  return {
    options, presentValueFactor: factor, upfrontCapital, annualOperatingCost,
    annualVehicleSavings, annualTimeSavingsValue, annualGrossBenefit, annualNetBenefit,
    presentValueBenefits, presentValueOperatingCost, presentValueCosts,
    netPresentValue, benefitCostRatio, netReturnPct, simplePaybackYears, discountedPaybackYears,
    annualBenefitNeededToBreakEven, additionalAnnualBenefitNeeded,
    breaksEvenWithinHorizon: netPresentValue >= 0,
  };
}
