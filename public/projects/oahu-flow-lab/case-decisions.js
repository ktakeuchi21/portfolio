import {
  byId,
  data,
  minutes,
  num,
  options,
  scenario,
  settings,
  trip,
  tripChange,
} from './town-model.js?v=5.7.1';
import { portrait } from './town-portrait.js?v=5.10.0';
import rail from './data/case-lines.js?v=5.10.0';

// Reuse Town Hall's people, journeys and times. The case study adds a decision for each trip.
const checks = {
  mia: 'Try an earlier departure and time the walk from the stop to pickup. A shorter ride only works if she makes the deadline.',
  ren: 'Count how often hybrid workers actually leave their cars at home. Compare the cost of each additional trip shifted with a bus pilot.',
  hana: 'Keep a direct option from Kahuku. Check the walk to the clinic and whether Hana can get a seat home after a late appointment.',
  sam: 'Test both directions with wheelchair users during an elevator outage. A route needs a working step-free backup before I’d count it.',
  leila:
    'Track lease renewals and displacement around stations. Put tenant protections in place before acquiring land.',
  ed: 'Confirm public access to the landing, the gate crossing and a ride back after work before counting this as an airport commute.',
};
export const highlights = Object.keys(checks).map(byId);
export function residentJourney(resident, design, delayed = false) {
  const t = trip(resident.market, design, settings(resident).way, delayed ? 15 : 0);
  let outcome = '';
  if (t.b) {
    if (resident.id === 'mia') {
      const late = t.end - 18 * 60;
      outcome =
        late > 0
          ? `Pickup is at 6 pm. She’s ${late} min late before the walk to pickup.`
          : `She has ${-late} min to reach the school by 6 pm.`;
    } else if (resident.id === 'ren') {
      const diff = t.drive - t.after;
      outcome = `Driving takes ${minutes(t.drive)}. ${Math.abs(diff) < 0.5 ? 'The two trips take about the same time.' : `Transit is ${num(Math.abs(diff))} min ${diff > 0 ? 'faster' : 'slower'}.`}`;
    } else if (resident.id === 'hana') {
      outcome =
        t.legs.length > 1
          ? 'She has to transfer. The clock stops downtown, before the clinic.'
          : 'She can stay on one service to downtown. The clinic is farther on.';
    } else if (resident.id === 'sam') {
      outcome = `The model allows ${minutes(t.b.walk)} for access and walking. That assumes the path is usable.`;
    } else if (resident.id === 'leila') {
      outcome = 'This trip assumes she can keep living in Kalihi. The model cannot predict rent changes.';
    } else if (resident.id === 'ed') {
      outcome = 'The ferry only gets Ed to the landing. Civilian access and onward travel still need approval.';
    }
  } else outcome = 'Try the Hickam crossing or either full network to see this trip.';
  return { ...t, outcome, mode: !t.a || resident.id === 'ren' ? 'drive' : 'transit' };
}

// Compare combined rail gains to the sum of the single-line gains over the
// SAME bus service. Never add the bus gain more than once.
export const corridors = [
  { bit: 1, name: 'East–West', color: '#117158' },
  { bit: 2, name: 'Haleʻiwa', color: '#81539a' },
  { bit: 4, name: 'Windward', color: '#bc561c' },
];
export function compareLines(mask) {
  const runs = rail.combinations;
  const buses = mask & 8,
    base = runs[buses],
    selected = runs[mask];
  const active = corridors.filter((c) => mask & c.bit);
  const parts = active.map((c) => ({
    ...c,
    gain: runs[buses | c.bit].cars - base.cars,
    time: runs[buses | c.bit].minutes,
  }));
  const sum = parts.reduce((n, p) => n + p.gain, base.cars);
  return { ...selected, base, parts, sum, difference: selected.cars - sum };
}

const investments = Object.keys(options).map(scenario);
export function fitsBudget(capital, annual, goal) {
  const scores = { cars: (r) => r.x.carTrips, retain: (r) => -r.x.lost, ratio: (r) => r.q.ratio };
  if (![capital, annual].every((n) => Number.isFinite(n) && n >= 0)) return null;
  return investments
    .filter((r) => r.q.capital <= capital * 1e6 && r.q.operating <= annual * 1e6)
    .sort((a, b) => scores[goal](b) - scores[goal](a) || a.q.capital - b.q.capital);
}

const $ = (id) => document.getElementById(id);
const cost = (x) => (x === 0 ? '$0' : x >= 1e9 ? '$' + num(x / 1e9, 2) + 'B' : '$' + num(x / 1e6, 1) + 'M');
const cents = (ratio) => num(ratio * 100, 2) + '¢';
const measure = (value, title) => `<div><strong>${value}</strong><span>${title}</span></div>`;
function bar(label, value, scale, unit = '', detail = '', accent = false) {
  return `<div class="case-bar${accent ? ' is-proposed' : ''}"><div><span>${label}</span><b>${value == null ? 'No modeled path' : num(value) + unit}</b></div>
    <div class="case-track" aria-hidden="true"><i style="width:${(100 * (value ?? 0)) / scale}%"></i></div>
    ${detail ? `<small>${detail}</small>` : ''}</div>`;
}

function showPeople(openCalculator) {
  const list = $('resident-list'),
    design = $('person-design'),
    delay = $('person-delay');
  let person = highlights[0];
  design.replaceChildren(...investments.map((r) => new Option(r.title, r.id)));
  list.innerHTML = highlights
    .map(
      (r) => `<button type="button" data-resident="${r.id}" aria-controls="resident-voice resident-trip">
    ${portrait(r)}<span>${r.name}<small>${r.place}</small></span></button>`,
    )
    .join('');
  function updateTrip() {
    const t = residentJourney(person, design.value, delay.checked);
    const scale = Math.max(t.now || 0, t.after || 0, 1);
    delay.disabled = !t.b;
    const change =
      t.b && !t.a
        ? 'A new transit connection.'
        : !t.b
          ? 'No complete trip.'
          : tripChange(t).replace(' than today’s transit', '');
    $('resident-trip').innerHTML = `<h3>${t.from} → ${t.to}</h3>
      <div class="journey-clock">Leave at ${t.departure}${t.b ? ' · Proposed arrival ' + t.arrival : ''}</div>
      ${bar('Today', t.now, scale, ' min', t.a?.lines)}
      ${bar('Proposed', t.after, scale, ' min', t.b ? t.b.lines + (t.added ? ' · +15 min delay' : '') : '', true)}
      <p class="trip-verdict"><b>${change}</b> ${t.outcome}</p>`;
    const monthly = $('resident-month');
    monthly.hidden = !t.b;
    monthly.textContent =
      t.mode === 'drive' ? 'Compare monthly costs with driving →' : 'Compare the round trip by month →';
    monthly.onclick = () => openCalculator(design.value, person.market, t.added, t.mode);
  }
  function select(r) {
    person = r;
    for (const b of list.children) b.setAttribute('aria-pressed', String(b.dataset.resident === r.id));
    $('resident-voice').innerHTML = `<span class="case-caption">${r.name} · ${r.role}</span>
      <blockquote>“${r.question}”</blockquote><p>${r.context}</p>
      <div class="case-test"><h3>What I’d test</h3><p>${checks[r.id]}</p></div>
      <a href="town-hall.html#${r.id}" class="decision-link">Hear more from ${r.name} in Town Hall ↗</a>`;
    updateTrip();
  }
  for (const b of list.children) b.onclick = () => select(byId(b.dataset.resident));
  design.onchange = delay.onchange = updateTrip;
  select(person);
}

function drawIsland() {
  const coast = data.island.map((ring) => 'M' + ring.join('L') + 'Z').join('');
  const paths = rail.geometry.map(({ points, stops }, i) => {
    const color = corridors[i]?.color || '#3b6777';
    return `<g id="rail-path-${i}" stroke="${color}" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <polyline points="${points.join(' ')}" stroke="#fff" stroke-width="13"/>
      <polyline points="${points.join(' ')}" stroke-width="8"/>
      ${stops.map(([x, y], index) => `<circle cx="${x}" cy="${y}" r="${index === 0 || index === stops.length - 1 ? 7 : 4}" fill="white" stroke-width="3"/>`).join('')}
    </g>`;
  });
  const labels = [
    [163, 139, 'Haleʻiwa', 'end'],
    [289, 283, 'Mililani'],
    [94, 265, 'Mākaha'],
    [207, 454, 'Kapolei', 'middle'],
    [313, 328, 'Pearl Highlands'],
    [530, 330, 'Kailua', 'middle'],
    [401, 478, 'Town', 'end'],
    [556, 504, 'Hawaiʻi Kai', 'middle'],
  ];
  $('corridor-map').innerHTML =
    `<svg viewBox="-18 0 689 536" role="img" aria-label="Rail corridors on Oʻahu" xmlns="http://www.w3.org/2000/svg">
    <defs><clipPath id="case-shore"><path d="${coast}"/></clipPath></defs>
    <path d="${coast}" stroke="#91b5a8" stroke-width="1.8" fill="#e5edce"/>
    <image href="data/island-shade.webp" width="644" height="529" clip-path="url(#case-shore)" opacity=".44"/>
    <g id="rail-paths">${paths.join('')}</g>
    <g class="rail-map-labels">${labels.map(([x, y, label, align]) => `<text x="${x}" y="${y}" text-anchor="${align || 'start'}">${label}</text>`).join('')}</g>
  </svg><span id="sky-key"></span>`;
}

function showRail() {
  const lines = $('corridor-controls'),
    bus = $('corridor-buses');
  drawIsland();
  lines.innerHTML = corridors
    .map(
      (c) => `<label style="--line-color:${c.color}"><input type="checkbox" value="${c.bit}">${c.name}</label>`,
    )
    .join('');
  const boxes = [...lines.querySelectorAll('input')];
  function update() {
    const mask = boxes.reduce((n, b) => n | (b.checked ? +b.value : 0), +bus.value);
    const result = compareLines(mask);
    const { parts, base, sum, cars, difference, linked, minutes: time } = result;
    const paths = $('rail-paths');
    for (const [i, b] of boxes.entries()) {
      const group = $('rail-path-' + i);
      group.classList.toggle('rail-unselected', !b.checked);
      if (b.checked) paths.append(group);
      else paths.prepend(group);
    }
    paths.append($('rail-path-3'));
    $('rail-path-3').style.display = mask & 1 ? 'none' : '';
    $('sky-key').textContent = mask & 1 ? 'East–West includes Skyline' : 'Skyline in service';
    const names = parts.map((p) => p.name);
    $('corridor-map')
      .querySelector('svg')
      .setAttribute('aria-label', 'Oʻahu rail map. ' + [...names, ...(mask & 1 ? [] : ['Skyline'])].join(', '));
    const multi = parts.length > 1;
    const scale = Math.max(sum, cars, 1);
    const diffText =
      Math.abs(difference) < 0.5
        ? 'The gains add up.'
        : difference > 0
          ? `${num(difference)} more car trips removed than the sum suggests.`
          : `The combined gain falls ${num(-difference)} trips short of the sum.`;
    const solo = Math.min(...parts.map((p) => p.time));
    const effect =
      multi && solo - time > 0.5
        ? `Ren gets downtown in ${minutes(time)}, compared with ${minutes(solo)} on the best single line.`
        : 'Ren can get downtown just as fast with one of these lines.';
    $('rail-linked').textContent =
      `${num(linked)} passenger trips use two or more selected rail lines. This includes existing riders. Only shifts from driving count toward fewer car trips. Ren leaves Mililani at 7:30 am.`;
    const note = multi
      ? `<b>${diffText}</b> ${effect}`
      : parts.length
        ? 'Select a second line to test whether the two together remove more car trips than their separate gains suggest.'
        : 'Choose one or more lines to compare against today’s service.';
    const breakdown = [
      ...(mask & 8 ? [num(base.cars) + ' from buses'] : []),
      ...parts.map((p) => num(p.gain) + ' from ' + p.name),
    ].join(' + ');
    $('corridor-results').innerHTML = `<h3>Fewer car trips per weekday</h3>
      <p class="journey-clock">Compared with current service · ${num(data.settings.demand)} sample trips</p>
      ${multi ? bar('Adding separate gains', sum, scale, '', breakdown) : ''}
      ${bar(multi ? 'Running together' : parts.length ? names[0] + (mask & 8 ? ' + improved buses' : '') : mask & 8 ? 'Improved buses alone' : 'Current service', cars, scale, '', multi ? '' : breakdown, true)}
      <p class="trip-verdict">${note}</p>
      <div class="decision-measures">
        ${measure(cost(result.capital), 'upfront')}
        ${measure(cost(result.annual), 'extra operating cost / year')}
        ${measure(minutes(time), 'Ren’s trip · ' + minutes(rail.combinations[0].minutes) + ' today')}
      </div>`;
  }
  function reset() {
    bus.value = '0';
    boxes.forEach((b) => (b.checked = Boolean(+b.value & 3)));
    update();
  }
  lines.onchange = bus.onchange = update;
  $('corridor-reset').onclick = reset;
  reset();
}

function showPriorities(openCalculator) {
  const { combinations: r } = rail;
  const { x: full, q } = scenario('full');
  const change = (from, to) => ({
    cars: r[to].cars - r[from].cars,
    capital: r[to].capital - r[from].capital,
    annual: r[to].annual - r[from].annual,
  });
  const stages = [
    [
      'Improve bus service',
      change(0, 8),
      `The full bus package adds two express routes and 12 local connections. It also leaves ${num(scenario('buses').x.lost)} existing trips unserved. I’d keep direct options like Hana’s ride from Kahuku.`,
    ],
    [
      'Study East–West next',
      change(8, 9),
      'This line removes the most car trips of any single corridor. I’d test earlier departures for Mia and check how much of Skyline we can reuse.',
    ],
    [
      'Test the Haleʻiwa connection',
      change(9, 11),
      `With the same buses but no East–West line, this branch would remove only ${num(change(8, 10).cars)} car trips. I’d verify the transfer at Pearl Highlands and protect farm access.`,
    ],
    [
      'Defer the Windward crossing',
      change(11, 15),
      'Compare the added trips with an express bus. I’d wait for a tunnel and watershed study before deciding whether to cross the Koʻolau.',
    ],
  ];
  const ferries = ['ewa', 'hickam'].map((id) => {
    const { title, x, q } = scenario(id);
    return [
      title,
      { cars: x.carTrips, capital: q.capital, annual: q.operating },
      id === 'ewa'
        ? 'Time the bus connections at both ends and test the backup plan for canceled sailings.'
        : 'Require public access to the landing and a reliable connection through the gate.',
    ];
  });
  const rows = (entries, group) =>
    entries
      .map(
        ([title, v, why], i) => `<div class="stage-row">
    <div><span class="stage-number">${group ? i + 1 : '↳'}</span><h3>${title}</h3></div>
    <span><b>${cost(v.capital)}</b> upfront</span><span><b>${cost(v.annual)}</b> to operate / year</span>
    <span><b>${num(v.cars)}</b> fewer car trips / weekday</span>
    <p>${why}</p></div>`,
      )
      .join('');
  $('case-stages').innerHTML =
    `<div class="stage-scope">What each step would add in this order · ${num(data.settings.demand)} weekday trips</div>
    ${rows(stages, true)}
    <details class="flow-more"><summary>Two ferry options, each compared with today</summary>${rows(ferries, false)}
      <p>Adding both crossings and their connections after all four steps would remove another ${num(full.carTrips - r[15].cars)} car trips for ${cost(q.capital - r[15].capital)} upfront and ${cost(q.operating - r[15].annual)} a year.</p>
    </details>
    <div class="stage-total"><div><h3>The full proposal</h3><p>All lines and both ferries compared with current service. These costs cover the whole network. Trip changes use the weekday sample.</p></div>
      ${measure(cost(q.capital), 'upfront')}${measure(cost(q.operating), 'extra operating cost / year')}${measure(num(full.carTrips), 'fewer car trips / weekday')}</div>
    <p class="stage-caveat">The model counts <b>${cents(q.ratio)} in benefits per dollar spent</b> over 30 years at the default settings. That compares a ${num(data.settings.demand)}-trip sample with the entire network’s cost. I’d need islandwide demand and firmer costs before recommending construction.</p>`;
  const capital = $('capital-limit'),
    annual = $('annual-limit'),
    goal = $('case-goal'),
    link = $('inspect-match');
  function rank() {
    const matches = fitsBudget(capital.valueAsNumber, annual.valueAsNumber, goal.value);
    const best = matches?.[0];
    link.hidden = !best;
    if (!best) {
      $('case-match').textContent = matches
        ? 'None of the eight proposals fits both limits. Keeping current service adds no cost.'
        : 'Enter a nonnegative limit in each field.';
      return;
    }
    const { q, title, x } = best;
    $('case-match').innerHTML =
      `<h3>${title} <small>${matches.length} of 8 ${matches.length === 1 ? 'fits' : 'fit'} both limits</small></h3>
      <p>${cost(q.capital)} upfront · ${cost(q.operating)} a year · ${num(x.carTrips)} fewer car trips per weekday · ${num(x.lost)} trips lose service · ${cents(q.ratio)} in benefits per dollar</p>
      <p>This ranking uses the eight proposals below and default costs before fare revenue.</p>`;
    link.onclick = () => openCalculator(best.id);
  }
  capital.oninput = annual.oninput = goal.onchange = rank;
  rank();
}

export function startDecisions(openCalculator) {
  showPeople(openCalculator);
  showRail();
  showPriorities(openCalculator);
}
