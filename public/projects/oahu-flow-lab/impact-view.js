import { REVIEW as D, matchingPackage, preview, accessRows, carbonBalance } from './impact-model.js?v=5.9.0';
import { createImpactMap } from './impact-map.js?v=5.8.0';

const fmt = (v, d = 0) => (Number.isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: d }) : '—');
const km = (m) => (m >= 1000 ? fmt(m / 1000, 2) + ' km' : fmt(m) + ' m');
const money = (n) =>
  Math.abs(n) >= 1e9 ? '$' + fmt(Math.abs(n) / 1e9, 2) + 'B' : '$' + fmt(Math.abs(n) / 1e6, 1) + 'M';
const signed = (x, f = fmt) => (x < 0 ? '−' : x > 0 ? '+' : '') + f(Math.abs(x));
const esc = (v) =>
  String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const entries = Object.entries;
const opt = (id, title) => `<option value="${id}">${esc(title)}</option>`;
const more = (title, body, id = '') =>
  `<details class="env-more" ${id ? `id="env-${id}"` : ''}><summary>${title}</summary><div>${body}</div></details>`;
const goTo = (section, id, label) =>
  `<button type="button" data-env-go="${section}" data-key="${id}">${esc(label)}</button>`;
const table = (heads, rows) =>
  `<table><thead><tr>${heads.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([label, ...cells]) => `<tr><th scope="row">${label}</th>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const pair = (a, b, fun = fmt, lower = true) => [
  fun(a),
  `<span class="${a === b ? '' : b < a === lower ? 'env-better' : 'env-worse'}">${fun(b)}</span>`,
];
const today = D.presets.original;
const names = { network: 'Network', rail: 'Rail links', pins: 'Stations', other: 'Bus, ferry & road' };
const tabs = { network: D.presets, rail: D.rail, pins: D.pins, other: D.other };
const label = (k) => D.plans[k][0];
const fields = ['Direct overlap', 'Within 5 m', 'Within 10 m', 'Within 20 m'];
const org = [
  ['build', 'Building footprints'],
  ['parcels', 'Parcels'],
  ['tax', 'Assessments'],
  ['key', 'City tax classes'],
  ['city', 'City guideway'],
  ['road', 'Street centerlines'],
  ['land', 'Shoreline'],
  ['5', 'Hospitals'],
  ['6', 'Child care'],
  ['7', 'Public schools'],
  ['8', 'Private schools'],
  ['kawainui', 'Kawainui'],
  ['paiko', 'Paikō Lagoon'],
  ['consult', 'Historic and cultural preservation'],
];
const source = (k, s) => `<a href="${esc(D.links[k])}" target="_blank" rel="noopener">${esc(s)} ↗</a>`;
const methods = `<div class="env-head"><h3>How the review works</h3><a href="data/route-review.csv?v=5.8.0" download="Oahu-Route-Review.csv">Download review CSV ↓</a></div>
<p>The December 2026 review counts each building once per network. It excludes operating Skyline and counts the shared Kalihi–Downtown segment once. The map uses simplified outlines. Distances use the underlying projected shapes.</p>
<p>Honolulu’s parcel codes identify residential (1), commercial (3), industrial (4) and hotel or resort (7) property. The last three form the business screen. Mixed parcels may count in both groups. The footprint layer includes older imagery and later updates. Work areas, households, rents and business tenants need field checks.</p>
<p>Lengths describe centerline overlap. A bridge, tunnel and surface alignment can cross the same polygon with different effects. Zero can mean less than half a metre. The coastal scenario combines a 3.2 ft sea-level increase and a 1% annual chance storm. Farm use is from 2020 and the coral survey from 2007.</p>
<p>Network previews recalculate trips and cost from the service settings. The CSV and individual link tests use the default 60,000 weekday journeys, current lanes and coordinated buses. A journey switching from bus to train does not remove another car. Costs exclude optional roads and site-specific mitigation.</p>
<div class="env-sources">${[...org, ...entries(D.zones).filter(([k]) => D.links[k])].map(([k, s]) => source(k, s)).join('')}</div>`;

function buildingRows(q, i) {
  return [
    ['Residential buildings', (today) => today.b[i].res],
    ['Business buildings¹', (today) => today.business[i]],
    ['All buildings', (today) => today.b[i].all],
    ['Unclassified buildings', (today) => today.b[i].un],
    ['Residential · 100 m', (today) => today.context],
    ['Business · 100 m', (today) => today.business[4]],
    ['Schools · 100 m', (today) => today.schools],
    ['Child care · 100 m', (today) => today.care],
    ['Hospitals · 100 m', (today) => today.hosp],
  ].map(([s, f]) => [s, f(q)]);
}
function detailed(a, b, i) {
  const rows = buildingRows(a, i),
    second = b ? buildingRows(b, i) : null;
  const headers = b ? ['Buildings & facilities', 'Original', 'Option'] : ['Buildings & facilities', 'Count'];
  const homes = table(
    headers,
    rows.map(([name, n], j) => [name, ...(b ? pair(n, second[j][1]) : [fmt(n)])]),
  );
  const change = b?.move
    ? `<p>At 100 m, ${fmt(b.move[0])} residential buildings move out of range and ${fmt(b.move[2])} come into range. ${fmt(b.move[1])} stay nearby.</p>`
    : '';
  return more(
    'Buildings, noise & construction',
    homes +
      `<p>${fields[i]} unless marked. ¹Buildings on commercial, industrial or hotel parcels. These counts flag potential displacement. Removals and tenant impacts are unknown.</p>${change}
  <p>Check school crossings, delivery access and nighttime work with neighbors. The 100 m band flags places for noise and vibration review. It does not predict sound levels.</p>`,
    'buildings',
  );
}
function land(a, b) {
  const q = b || a;
  const rows = entries(D.zones).map(([k, n]) => [n, ...(b ? pair(a.z[k], b.z[k], km) : [km(a.z[k])])]);
  const culture = `<p>${km(q.z.dhhl)} of the selected route overlaps mapped Hawaiian home lands. Review alternatives with homestead communities and DHHL. Check traditional access, cultural landscapes and iwi kūpuna with lineal descendants and practitioners before choosing work sites. Sensitive locations are not mapped here.</p>`;
  return more(
    'Land, water & cultural resources',
    culture +
      table(b ? ['Centerline overlap', 'Original', 'Option'] : ['Centerline overlap', 'Length'], rows) +
      `<p>Layers can overlap. Check flood-safe exits, drainage and wetland edges at ground level. ${q.edge?.parks2 != null && q.z.parks2 === 0 ? `The closest mapped state park or reserve is about ${q.edge.parks2} m away.` : ''} ${source('consult', 'Cultural review')}</p>`,
    'land',
  );
}
const dotChange = (q, i) =>
  q.near
    ? `<p class="env-take">${fmt(q.near[i][0])} residential buildings leave this band, ${fmt(q.near[i][2])} enter it and ${fmt(q.near[i][1])} stay in it.</p>`
    : '';
function priorities(key, i) {
  const option = D.presets[key],
    skipped = new Set(option.skip);
  const rows = entries(D.rail).map(([id, r]) => {
    const edit = option.edits.includes(id);
    return [
      goTo('rail', id, r.title),
      skipped.has(id) ? 'Deferred' : edit ? esc(r.via) : 'Unchanged',
      fmt(r.a.b[i].res) + ' → ' + (skipped.has(id) ? '—' : fmt((edit ? r.b : r.a).b[i].res)),
    ];
  });
  return more(
    'Review the 26 rail links',
    `<p>Residential buildings · ${fields[i].toLowerCase()}. Shared buildings may appear on more than one link. Select a link to compare its two paths.</p>` +
      table(['Station pair', 'Route', 'Buildings'], rows),
    'segments',
  );
}
function alternatives(i) {
  const order = Object.keys(D.presets).sort((a, b) => D.presets[a].b[i].res - D.presets[b].b[i].res);
  const rows = order.map((k) => {
    const q = D.presets[k];
    return [goTo('network', k, label(k)), fmt(q.b[i].res), fmt(q.context), fmt(q.effect.cars)];
  });
  return more(
    'Compare all 11 alternatives',
    `<p>Ordered by residential buildings closest to the line. Fewer stops can reduce exposure and leave riders without service. Trips use the default weekday sample so all options share one baseline.</p>${table(['Route plan', ['On line', '5 m', '10 m', '20 m'][i], '100 m', 'Car trips avoided'], rows)}`,
    'choices',
  );
}
function equity(a, b) {
  const rows = accessRows(a.current, a.result, b.result);
  const lost = rows.filter((m) => m.lost).length,
    slower = rows.filter((m) => m.delta >= 1).length;
  const served = (r) => r.markets.filter((m) => m.railPassengerTrips > 0).length;
  const min = (v) => (v === null ? '—' : fmt(v, 1));
  return more(
    'Access & equity by trip',
    `<p>${served(b.result)} of ${rows.length} trip pairs have modeled transit riders, compared with ${served(a.result)} on the original proposal and ${served(a.current)} today. ${slower} take at least a minute longer than the original. ${lost} lose modeled service.</p>
  <p>${fmt(b.result.design.existingTransitUnservedPeople)} existing rider trips go unserved, compared with ${fmt(a.result.design.existingTransitUnservedPeople)} on the original and ${fmt(a.current.design.existingTransitUnservedPeople)} today. ${rows.filter((r) => r.unserved >= 1).length} trip pairs see at least one more unserved ride than in the original.</p>
  <p>Average door-to-door minutes for riders served, including walking, waiting and transfers. A dash means no sampled transit journey. These examples do not measure income, disability or the quality of sidewalks.</p>
  <div class="env-scroll" tabindex="0" role="region" aria-label="Journey times by origin and destination">${table(
    ['Trip', 'Today', 'Original', 'Option'],
    rows.map((m) => [
      esc(m.name),
      min(m.first),
      min(m.before),
      `<span class="${m.lost || m.delta >= 1 ? 'env-worse' : m.delta <= -1 ? 'env-better' : ''}">${min(m.after)}</span>`,
    ]),
  )}</div>
  <p>Check accessible bus transfers and direct alternatives first where service worsens. Keep fares, operating hours and last-mile connections in the comparison.</p>`,
    'access',
  );
}
const number = (k, name, val, min, max, step = 1) =>
  `<label>${name}<input id="env-${k}" type="number" min="${min}" max="${max}" step="${step}" value="${val}" placeholder="Enter estimate"></label>`;
function carbon(run, input) {
  const extra = (mode) => {
    const total = (r) =>
      r.lineResults.reduce(
        (n, l) => n + (l.mode === mode && l.enabled && l.valid ? l.operations.trainKmPerYear : 0),
        0,
      );
    return total(run.result) - total(run.current);
  };
  const service = ['rail', 'bus', 'ferry']
    .map((mode, i) => `${signed(extra(mode))} ${['train', 'bus', 'ferry'][i]} km`)
    .join(' · ');
  return more(
    'Construction carbon & lifetime savings',
    `<p>${fmt(Math.abs(run.carKm))} ${run.carKm < 0 ? 'more' : 'fewer'} car km per modeled day. Annual changes in service distance at ${run.result.config.operatingDays} operating days</p><p>${service}</p>
   <div class="env-fields">
   ${number('grams', 'Car CO₂ · grams per mile', input.grams, 0, 2000)}
   ${number('days', 'Equivalent travel days per year', input.days, 1, 366)}
   ${number('years', 'Years in operation', input.years, 1, 100)}
   ${number('construction', 'Construction · tonnes CO₂e', input.construction, 0, 1e9, 'any')}
   ${number('operations', 'Added operations · tonnes CO₂e / year', input.operations, -1e8, 1e8, 'any')}
   </div>
   <div class="env-carbon" id="env-carbon-output" aria-live="polite"></div>
   <p>Use total construction and the annual change in train electricity, bus and ferry fuel, stations and maintenance versus today. Use negative values for operating reductions. Enter both estimates to calculate payback.</p>
   <p>Default car factor from the <a href="https://www.epa.gov/greenvehicles/greenhouse-gas-emissions-typical-passenger-vehicle" target="_blank" rel="noopener">EPA gasoline vehicle example ↗</a>. Savings cover the trip sample only. Factors stay constant. No islandwide scaling or fleet changes are assumed.</p>`,
    'carbon',
  );
}
function transitCost(a, b, k) {
  const delta = b.capital - a.capital;
  const pct =
    a.trips > 0 && b.trips >= 0
      ? `${fmt((100 * b.trips) / a.trips, 1)}% of the original car-trip reduction remains.`
      : '';
  const sensitivity = D.sensitivity[k],
    cap = today.effect.cap;
  const sensitivityText = sensitivity
    ? `<p>In the default weekday run, leaving out the 15% allowance for bends on traced links changes the capital difference from ${signed((D.presets[k].effect.cap - cap) * 1e6, money)} to ${signed((sensitivity.cap - cap) * 1e6, money)}. Detailed corridor paths already capture some bends.</p>`
    : '';
  return more(
    'Traffic, service & cost',
    `<p>${fmt(b.result.config.demandTrips)} trips · ${b.plan.dayType} · ${esc(b.label)}. ${b.compatible ? 'Both designs use your frequency, fare and lane settings.' : 'Reference routes use default frequencies with your fares and lanes.'} Travel changes compare with today’s services. ${pct}</p>` +
      table(
        ['Measure', 'Original', 'Option'],
        [
          ['Car trips avoided / day', fmt(a.trips), fmt(b.trips)],
          [
            'Transit journeys / day',
            fmt(a.result.design.railPassengerTrips),
            fmt(b.result.design.railPassengerTrips),
          ],
          ['Capital', money(a.capital), money(b.capital)],
          ['Operating change / year', signed(a.operating, money), signed(b.operating, money)],
          ['Travel by car saved / day', fmt(a.carKm) + ' km', fmt(b.carKm) + ' km'],
          ...a.result.lineResults
            .filter((l) => l.enabled && l.mode === 'rail')
            .map((l) => {
              const match = b.result.lineResults.find((r) => r.id === l.id && r.enabled);
              return [
                esc(l.name) + ' · min',
                fmt(l.operations.oneWayMinutes, 1),
                match ? fmt(match.operations.oneWayMinutes, 1) : '—',
              ];
            }),
        ],
      ) +
      `<p>${signed(delta, money)} capital compared with the original. Train times include intermediate stops.</p>` +
      sensitivityText,
    'cost',
  );
}

function networkSummary(key, i, a, b, draft, applied) {
  const q = D.presets[key],
    change = q.b[i].res - today.b[i].res;
  const heading =
    key === 'original'
      ? 'Original proposal'
      : change === 0
        ? 'Same residential count'
        : `${fmt(Math.abs(change))} ${change < 0 ? 'fewer' : 'more'} residential buildings`;
  const main = table(
    ['Measure', 'Original', 'Option'],
    [
      ['Residential · ' + ['on line', '5 m', '10 m', '20 m'][i], ...pair(today.b[i].res, q.b[i].res)],
      ['Residential · 100 m', ...pair(today.context, q.context)],
      ['Business · ' + ['on line', '5 m', '10 m', '20 m'][i], ...pair(today.business[i], q.business[i])],
      ['Business · 100 m', ...pair(today.business[4], q.business[4])],
      ['Schools · 100 m', ...pair(today.schools, q.schools)],
      ['Wetland crossings', ...pair(today.z.wet, q.z.wet, km)],
      ['State parks & reserves', ...pair(today.z.parks2, q.z.parks2, km)],
      ['Track length', ...pair(today.m, q.m, km)],
      ['Car trips avoided / day', ...pair(a.trips, b.trips, fmt, false)],
      ['Transit capital', ...pair(a.capital, b.capital, money)],
    ],
  );
  const caution = !b.compatible
    ? 'Reference routes only. Save your edited stops, then restore the proposed network in Routes to apply an option.'
    : b.blocked
      ? 'Check blocked services in Routes before applying this option.'
      : draft.busStudyEnabled === false || draft.busPlan?.scenario === 'current'
        ? 'Applying this option will also select coordinated bus service.'
        : '';
  const active = applied === key;
  const edited = applied === null && b.compatible;
  const state = applied
    ? label(applied)
    : draft.busPlan?.scenario === 'current'
      ? 'Current service'
      : 'Custom selection';
  const action = active
    ? '<a class="env-primary" href="#simulation">View on map →</a><a href="#results">Results →</a>'
    : `<button type="button" id="env-apply" class="env-primary" ${!b.compatible || b.blocked ? 'disabled' : ''}>Apply to design</button>${key === 'original' ? '' : `<a href="#results">Current results →</a>`}`;
  return `<h3>${heading}</h3><p>${i ? fields[i] + ' of the new track' : 'Direct overlap with the track'}. Actual removals are unknown.</p>${main}
   <div class="env-active">In your design · ${esc(state)}</div>
   ${caution || edited ? `<p class="env-alert">${caution || 'This replaces the rail and ferry selections, including both ferry feeder routes. Other bus settings stay as edited.'}</p>` : ''}
   <div class="env-apply-row">${action}</div>`;
}
function linkSummary(id, i) {
  const r = D.rail[id],
    a = r.a,
    b = r.b;
  const row = (s, f, print = fmt) => [s, ...(b ? pair(f(a), f(b), print) : [print(f(a))])];
  const rows = [
    row('Residential · ' + ['on line', '5 m', '10 m', '20 m'][i], (x) => x.b[i].res),
    row('Residential · 100 m', (x) => x.context),
    row('Schools · 100 m', (x) => x.schools),
    row('Wetlands', (x) => x.z.wet, km),
    row('Reserves & parks', (x) => x.z.parks2, km),
    row('Critical habitat', (x) => x.z.critical, km),
    row('Link length', (x) => x.m, km),
  ];
  const tag = b
    ? `${r.via} · ${D.presets.balanced.edits.includes(id) ? 'In the 18-link revision' : 'Individual test only'}`
    : 'No alternate route surveyed';
  const trainTime = r.effect?.time[id.replace(/\d+$/, '')] || 0;
  const effect = b
    ? `<p>Changing this link alone · ${signed(trainTime, (x) => fmt(x, 1))} min by train, ${signed(r.effect.cars - today.effect.cars)} car trips avoided per day and ${signed((r.effect.cap - today.effect.cap) * 1e6, money)} capital in the reference run.</p>`
    : '';
  const back =
    id === 'hickamRail0'
      ? 'noBase'
      : id === 'windward3'
        ? 'phased'
        : id === 'eastWest3'
          ? 'deferWest'
          : 'balanced';
  return `<h3>${esc(r.note[0])}</h3><p>${esc(tag)}</p>${table(b ? ['Rail link', 'Original', 'Option'] : ['Rail link', 'Original'], rows)}
   <p>${esc(r.note[1])}</p>${effect}<div class="env-chips">${goTo('network', back, label(back))}${r.ends
     .filter((k) => D.pins[k])
     .map((k) => goTo('pins', k, D.pins[k].name))
     .join('')}</div>`;
}
function stationSummary(key) {
  const s = D.pins[key],
    flags = (list) =>
      list
        .filter((k) => D.zones[k])
        .map((k) => D.zones[k])
        .join(', ') || 'None mapped';
  return `<h3>${s.count[0].all ? 'Pin intersects a building' : 'No building at the pin'}</h3><p>${esc(D.sitehelp[key] || 'Check entrances, bus connections and construction access with the people who use this site.')}</p>
 ${table(
   ['Buildings', 'All', 'Residential', 'Business'],
   s.count.map((v, i) => [['At pin', '25 m', '50 m', '100 m'][i], fmt(v.all), fmt(v.res), fmt(s.business[i])]),
 )}
 <p><b>At the pin</b> · ${esc(flags(s.on))}</p><p><b>Within 50 m</b> · ${esc(flags(s.flags))}</p><p>Within 100 m · ${s.schools} schools, ${s.care} child care sites, ${s.hosp} hospitals.</p>
 ${s.type.includes('Rail') ? `<a href="stations.html?station=${encodeURIComponent(key)}">Open in Station Atlas ↗</a>` : ''}`;
}
function otherSummary(key, draft, i) {
  const r = D.other[key],
    road = r.mode === 'road',
    ferry = r.mode === 'ferry';
  const rows = [
    ['Mapped path', km(r.m)],
    ['Flood hazard', km(r.z.flood)],
    ['Coastal storm +3.2 ft', km(r.z.coast)],
  ];
  if (!road) rows.push([ferry ? 'Landings in flood zones' : 'Stops in flood zones', r.flood + ' of ' + r.n]);
  if (ferry)
    rows.push(
      ['Marine managed areas', km(r.z.marine)],
      ['Coral or seagrass', km(r.z.habitat)],
      ['Wetlands', km(r.z.wet)],
    );
  if (road)
    rows.push(
      ['Buildings on line', r.b[0].all],
      ['Residential · ' + ['on line', '5 m', '10 m', '20 m'][i], r.b[i].res],
      ['Business · ' + ['on line', '5 m', '10 m', '20 m'][i], r.business[i]],
    );
  const note = road
    ? 'Verify rights of way, drainage and alternatives on existing pavement. This road is counted separately from transit.'
    : ferry
      ? 'Review berth access, dredging, wakes and marine habitat. A vessel crossing does not determine the footprint of a pier. Both services depend on the Iroquois landing.'
      : 'Review flood detours and accessible boarding. Only new stops and facilities would require a separate construction footprint.';
  return `<h3>${road ? 'Road option' : ferry ? 'Ferry landings' : 'Bus access'}</h3>
 <p>${road ? (draft.roadProjects?.['makakilo-new']?.enabled ? 'Enabled in Roads' : 'Off in Roads') : 'Reference service path'}</p>
 ${table(['Exposure', 'Measure'], rows)}<p>${note}</p>
 ${ferry ? `<div class="env-chips">${goTo('pins', 'iroquois-terminal', 'Iroquois Point')}${key === 'iroquoisFerry' ? goTo('pins', 'hickam-terminal', 'Hickam') : goTo('pins', 'aloha-tower-ferry', 'Honolulu')}</div>` : ''}
 ${road ? '<a href="#roads">Go to Roads →</a>' : ''}`;
}
function layout() {
  return `<div class="env-controls">
 <div class="env-tabs" role="group" aria-label="Impact review scope">${entries(names)
   .map(([id, s]) => `<button type="button" data-env-tab="${id}">${s}</button>`)
   .join('')}</div>
 <div class="env-pickers"><select id="env-pick" aria-label="Review a network, route or site"></select>
 <select id="env-width" title="Building distance from the track or road" aria-label="Building distance from the track or road">${fields.map((v, i) => opt(i, ['On line', '5 m', '10 m', '20 m'][i])).join('')}</select></div></div>
 <div class="env-grid">
 <div class="env-map-card"><div class="env-scene">
 <canvas tabindex="0" id="env-map" aria-label="Impact map. Select a rail link or station, use plus and minus to zoom, arrows to pan and Home to reset."></canvas>
 <label class="env-layer"><i id="env-swatch"></i><select id="env-layer" aria-label="Environmental map overlay"></select></label>
 <div class="env-tools"><button type="button" id="env-plus" aria-label="Zoom in">+</button><button type="button" id="env-minus" aria-label="Zoom out">−</button><button type="button" id="env-fit" aria-label="Fit selection">⤢</button></div>
 <span id="env-map-status" role="status"></span></div>
 <div class="env-legend" id="env-legend"></div>
 <div class="env-density" id="env-densityKey" hidden>Residential buildings per 200 m square <span>3–9</span><span>10–24</span><span>25+</span></div></div>
 <aside id="env-summary" aria-live="polite"></aside>
 </div>
 <div class="env-chips" id="env-quick"></div>
 <div id="env-details"></div>
 ${more('Sources, methods & data download', methods, 'methods')}`;
}
export function createImpactView(root, { getDraft, getResult, apply }) {
  const $ = (id) => root.querySelector('#env-' + id);
  let section = 'network',
    id = 'balanced',
    i = 2,
    map,
    dirty = true,
    run = null,
    cache = new Map(),
    selected = false;
  const choices = { network: id, rail: 'windward4', pins: 'makaha', other: 'ewaHonoluluFerry' };
  const values = new Map();
  const evaluate = (k) => {
    if (!cache.has(k)) {
      if (cache.size >= 4) cache.delete([...cache.keys()].find((n) => n !== 'original'));
      cache.set(k, preview(getDraft(), k));
    }
    return cache.get(k);
  };
  function appliedKey() {
    const draft = getDraft();
    if (!draft.busStudyEnabled || draft.busPlan?.scenario === 'current') return null;
    return matchingPackage(draft.lines);
  }
  function go(tab, key) {
    if (!Object.hasOwn(tabs, tab) || !Object.hasOwn(tabs[tab], key)) return;
    section = tab;
    id = key;
    choices[tab] = id;
    selected = true;
    render(true);
  }
  function init() {
    root.innerHTML = layout();
    map = createImpactMap(root, D, go);
    root.addEventListener('change', (e) => {
      if (e.target === $('pick')) go(section, e.target.value);
      if (e.target === $('width')) {
        i = Number(e.target.value);
        render(false);
      }
    });
    root.addEventListener('input', (e) => {
      if (e.target.closest('#env-carbon')) updateCarbon();
    });
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.envTab) go(btn.dataset.envTab, choices[btn.dataset.envTab]);
      if (btn.dataset.envGo) {
        go(btn.dataset.envGo, btn.dataset.key);
        root.scrollIntoView({ block: 'start' });
        $('pick').focus({ preventScroll: true });
      }
      if (
        btn.id === 'env-apply' &&
        run &&
        section === 'network' &&
        run.key === id &&
        !run.blocked &&
        run.compatible
      ) {
        const key = run.key;
        apply(run);
        if (key === 'original') go('network', 'original');
        $('summary').querySelector('a')?.focus({ preventScroll: true });
      }
    });
  }
  function updateCarbon() {
    if (!run || !$('carbon-output')) return;
    const input = values.get(run.key),
      read = {};
    for (const k of Object.keys(input)) {
      input[k] = $(k).value;
      read[k] = $(k).validity.valid ? $(k).valueAsNumber : NaN;
    }
    const result = carbonBalance(run.carKm, read);
    const out = $('carbon-output');
    if (!result) {
      out.textContent = 'Check the travel days, years and car factor.';
      return;
    }
    const { gross, annual, balance, payback, limit } = result;
    out.innerHTML = `<b>${fmt(Math.abs(gross))} t CO₂</b> ${gross < 0 ? 'added by' : 'avoided from'} driving per year${annual == null ? '' : ` · ${fmt(annual)} t CO₂e net per year`}
     ${
       balance != null
         ? `<br><b>${fmt(Math.abs(balance))} t CO₂e ${balance < 0 ? 'added' : 'saved'}</b> over ${read.years} years · ${payback == null ? 'No payback at this rate' : `${fmt(payback, 1)} years to break even${payback > read.years ? ' (beyond this period)' : ''}`}`
         : limit == null
           ? '<br>Lifetime balance needs both estimates.'
           : `<br>Break-even operating change · ${fmt(limit)} t CO₂e per year`
     }`;
  }
  function render(resetMap) {
    const draft = getDraft(),
      item = tabs[section][id],
      active = appliedKey(),
      network = section === 'network';
    const open = [...root.querySelectorAll('#env-details details[open]')].map((d) => d.id);
    for (const b of root.querySelectorAll('[data-env-tab]'))
      b.setAttribute('aria-pressed', String(b.dataset.envTab === section));
    if (resetMap) {
      $('pick').innerHTML =
        section === 'rail'
          ? entries(D.regions)
              .map(
                ([k, title]) =>
                  `<optgroup label="${esc(title)}">${entries(D.rail)
                    .filter(([, r]) => r.region === k)
                    .map(([v, r]) => opt(v, r.title))
                    .join('')}</optgroup>`,
              )
              .join('')
          : entries(tabs[section])
              .map(([k, v]) => opt(k, network ? label(k) : v.title || v.name))
              .join('');
      $('pick').value = id;
      $('width').value = i;
      $('width').hidden = section === 'pins' || (section === 'other' && id !== 'makakilo');
      map.show(section, id);
    }
    let content = '',
      summary = '';
    run = null;
    if (network) {
      const a = evaluate('original'),
        b = evaluate(id);
      run = b;
      if (!values.has(id))
        values.set(id, {
          grams: 400,
          days: 250,
          years: b.result.config.assetLifeYears,
          construction: '',
          operations: '',
        });
      summary = networkSummary(id, i, a, b, draft, active);
      const tighter = item.b[i].res < today.b[i].res;
      const note = item.near
        ? `${fmt(item.near[i][2])} residential buildings enter the selected band and ${fmt(item.near[i][0])} leave it. At 100 m, ${fmt(item.move[2])} residential buildings come into range. `
        : '';
      const increases = item.edits.filter((k) => D.rail[k].b.b[i].res > D.rail[k].a.b[i].res);
      const conflicts = increases.length
        ? `<p>More residential buildings are in range on these links.</p><div class="env-chips">${increases.map((k) => goTo('rail', k, D.rail[k].title + ' (+' + fmt(D.rail[k].b.b[i].res - D.rail[k].a.b[i].res) + ')')).join('')}</div>`
        : '';
      const warning = item.z.critical
        ? `The Koʻolau crossing still overlaps ${km(item.z.critical)} of critical habitat. Check groundwater, tunnel portals and cultural impacts first.`
        : 'Check remaining bus access for communities without a rail connection.';
      content =
        `<div class="env-note"><strong>${tighter ? 'Where exposure shifts' : 'What changes'}</strong> ${note || 'The original lines include offshore segments and reserve crossings. '}${item.z.critical ? goTo('network', 'phased', 'Defer Windward & Hickam to avoid the habitat crossing') : ''}</div>` +
        more(
          'What changes & what still needs review',
          `<p>${esc(D.plans[id][2])}</p>${conflicts}<p>${warning}</p>
       <p>Start with routes that avoid relocating people and businesses. Where exposure rises, compare bus priority, shorter segments or a different stop location with the affected community before committing to the corridor.</p>`,
          'options',
        ) +
        detailed(today, item, i) +
        land(today, item) +
        transitCost(a, b, id) +
        equity(a, b) +
        carbon(b, values.get(id)) +
        alternatives(i) +
        priorities(id, i);
    } else if (section === 'rail') {
      summary = linkSummary(id, i);
      content = (item.b ? dotChange(item.b, i) : '') + detailed(item.a, item.b, i) + land(item.a, item.b);
    } else if (section === 'pins') summary = stationSummary(id);
    else {
      summary = otherSummary(id, draft, i);
      if (item.mode === 'road') content = detailed(item, null, i) + land(item);
    }
    $('summary').innerHTML = summary;
    $('quick').innerHTML =
      (network ? '' : goTo('network', choices.network, '← Network')) +
      [
        ['windward4', 'Kawainui'],
        ['eastWest26', 'Paikō Lagoon'],
        ['northShore4', 'Mililani'],
        ['eastWest0', 'Mākaha'],
        ['eastWest3', 'Nānākuli'],
        ['northShore0', 'Dole Plantation'],
        ['windward3', 'Koʻolau'],
        ['hickamRail0', 'Hickam'],
      ]
        .map(([k, t]) => goTo('rail', k, t))
        .join('');
    $('details').innerHTML = content;
    for (const name of open) {
      const el = root.querySelector('#' + name);
      if (el) el.open = true;
    }
    updateCarbon();
    dirty = false;
  }
  return {
    show(view) {
      if (view === 'results') {
        const k = appliedKey(),
          q = k && D.presets[k],
          res = getResult();
        document.getElementById('impact-current').textContent = draftIsCurrent()
          ? 'Current service · Compare alternative routes'
          : !k
            ? 'Custom selection · Review reference routes'
            : `${label(k)} · ${fmt(q.b[2].res)} residential buildings within 10 m · ${km(q.z.wet)} of wetlands${res.lineResults.some((l) => l.serviceBlocked) ? ' · Service blocked' : ''}`;
        return;
      }
      if (!map) init();
      if (!selected && appliedKey() && appliedKey() !== 'original') {
        id = appliedKey();
        choices.network = id;
      }
      if (dirty) render(true);
    },
    invalidate() {
      dirty = true;
      cache.clear();
      selected = false;
      section = 'network';
      id = 'balanced';
      choices.network = id;
    },
    destroy() {
      map?.destroy();
    },
  };
  function draftIsCurrent() {
    const draft = getDraft();
    return draft.busStudyEnabled && draft.busPlan?.scenario === 'current';
  }
}
