import { routeMap } from './trip-map.js?v=5.11.0';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const minutes = (t) => Math.ceil(t / 60);
const miles = (km) => (km / 1.609344).toFixed(1) + ' mi';
function clock(t) {
  const m = minutes(t),
    h = Math.floor(m / 60) % 24;
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}${m >= 1440 ? ' +1 day' : ''}`;
}
const symbols = {
  car: '<path d="m3 11 2-6h14l2 6v7H3zM3 11h18M6 14h1m10 0h1M5 18v2m14-2v2"/>',
  transit:
    '<rect x="5" y="2" width="14" height="16" rx="3"/><path d="M5 11h14M8 15h1m6 0h1M9 18l-3 4m9-4 3 4M9 5h6"/>',
  swap: '<path d="M3 8h17l-4-4m5 12H4l4 4"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/>',
  close: '<path d="M6 6l12 12M6 18 18 6"/>',
};
export const icon = (id) =>
  `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${symbols[id]}</svg>`;
function directions(legs, start) {
  const list = [];
  for (const leg of legs) {
    const last = list.at(-1);
    if ((leg.mode === 'car' || leg.label === 'At the light') && last?.mode === 'car') {
      last.to = leg.to;
      last.length += leg.length;
    } else list.push({ ...leg });
  }
  return (
    '<ol>' +
    list
      .map((l) => {
        const route = l.board && l.alight ? `<small>${esc(l.board)} → ${esc(l.alight)}</small>` : '';
        const length = l.mode === 'car' || l.mode === 'walk' ? ' · ' + miles(l.length) : '';
        return `<li><time>${clock(start + l.from)}</time><span>${esc(l.label)}${length}${route}</span><b>${l.to - l.from < 60 ? '&lt;1' : Math.round((l.to - l.from) / 60)} min</b></li>`;
      })
      .join('') +
    '</ol>'
  );
}

export function showResults(answer, roads, { close, next }) {
  const { market, today, design, testing } = answer;
  const { origin, destination, time, date } = market;
  const title = answer.title || 'Your design';
  const names = { today: 'Today', design: title };
  const choices = [];
  function choice(mode, source) {
    const trip = answer[source],
      transit = mode === 'transit',
      duration = transit ? trip.transitTime : trip.driveTime;
    const name =
      (testing && !transit ? 'Road scenario' : names[source]) + ' · ' + (transit ? 'Transit' : 'Drive');
    if (duration == null)
      return `<div class="tp-unavailable" aria-label="${esc(name)}">${transit ? 'No connection' : 'No road route'}<small>Within search limits</small></div>`;
    const note = transit
      ? trip.transit
          .filter((l) => l.lineId)
          .map((l) =>
            l.route && l.label !== 'Skyline'
              ? (l.mode === 'rail' ? 'Rail ' : l.mode === 'ferry' ? 'Ferry ' : 'Bus ') + l.route
              : l.label,
          )
          .join(' → ') || 'Walk'
      : miles(trip.km) + ' · 5 min parking';
    const index = choices.push({ mode, source, legs: trip[mode], name }) - 1;
    return `<button type="button" class="tp-choice" data-choice="${index}" data-source="${source}" data-mode="${mode}" aria-label="${esc(name)} · ${minutes(duration)} min · arrive ${clock(time + duration)} · ${esc(note)}">
    <span><b>${minutes(duration)} min</b><small>Arrive ${clock(time + duration)}</small></span>
    <small>${esc(note)}</small></button>`;
  }
  function row(mode) {
    const drive = mode === 'car',
      key = drive ? 'driveTime' : 'transitTime';
    let delta = '';
    if (design) {
      const a = today[key],
        b = design[key];
      if (a != null && b != null) {
        const change = minutes(b) - minutes(a);
        delta = `<small class="${change > 0 ? 'tp-longer' : 'tp-saved'}">${change === 0 ? 'No change' : Math.abs(change) + ' min ' + (change > 0 ? 'longer' : 'faster')}</small>`;
      } else if (b != null) delta = '<small class="tp-saved">New route</small>';
      else if (a != null) delta = '<small class="tp-longer">Route lost</small>';
    }
    return `<div class="tp-row"><div>${icon(mode)}<b>${drive ? 'Drive' : 'Transit'}</b>${delta}</div>${choice(mode, 'today')}${design ? choice(mode, 'design') : ''}</div>`;
  }
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(date + 'T12:00:00Z'));
  const rows = row('car') + row('transit');
  const canContinue = !design || choices.some((c) => c.source === 'design');
  const nextLabel = !design
    ? 'Compare with my design'
    : title === 'Your design'
      ? 'Watch trip on my design'
      : 'Watch selected network';
  const panel = $('trip-answer');
  panel.innerHTML = `<div class="tp-overview">
    <div class="tp-head"><h2 id="tp-summary" tabindex="-1">${esc(origin.name)} → ${esc(destination.name)}</h2>
     <button type="button" id="tp-close" aria-label="Close trip results">${icon('close')}</button></div>
    <p class="tp-caption">Leave ${dateLabel} at ${clock(time)} HST · Estimated times${testing ? ' · Road scenario active' : ''}</p>
    <div class="tp-times ${design ? 'tp-double' : ''}">
    ${design ? `<div class="tp-tablehead"><span></span><b>Today</b><b>${esc(title)}</b></div>` : ''}
    ${rows}</div>
    <div class="tp-footer">${canContinue ? `<button type="button" id="tp-next" class="tp-primary">${nextLabel} <span aria-hidden="true">→</span></button>` : ''}
     <details><summary>How times work</summary>
      <p>Driving uses estimated speeds at departure and includes walking and five minutes to park. Transit uses departures for your selected date and time, including walks, waits and transfers. The case study uses average waits by default. The search allows up to three hours and four boardings. Walking links use straight-line distances.</p>
      <p>Areas use a central point. Try a street address for a closer match. Roads and <a href="https://services.arcgis.com/tNJpAOha4mODLkXz/arcgis/rest/services/Cadastral_2020/FeatureServer/3" target="_blank" rel="noopener noreferrer">address points</a> come from Honolulu GIS, the coastline from USGS and Hawaiʻi GIS and current schedules from OTS.${design ? ' Design times use the selected network.' : testing ? ' The corridor test affects driving. Transit uses the published schedule.' : ''}</p>
     </details></div>
   </div>
   <div class="tp-preview" ${choices.length ? '' : 'hidden'}><div id="tp-map" role="region"></div><div id="tp-legend"></div>
   <details id="tp-directions"><summary>Trip details</summary><div></div></details></div>`;
  panel.hidden = false;
  $('tp-close').onclick = close;
  if (canContinue) $('tp-next').onclick = next;
  if (!choices.length) {
    panel.insertAdjacentHTML(
      'beforeend',
      '<p class="tp-missing">Try leaving earlier or choose a nearby transit stop or town.</p>',
    );
    return;
  }
  const view = routeMap($('tp-map'), $('tp-legend'), roads, market);
  const buttons = Array.from(panel.querySelectorAll('.tp-choice'));
  function select(i) {
    buttons.forEach((button, id) => button.setAttribute('aria-pressed', i === id ? 'true' : 'false'));
    const { legs, name } = choices[i];
    view.show(legs, name);
    $('tp-directions').querySelector('div').innerHTML = directions(legs, time);
  }
  buttons.forEach((button, i) => (button.onclick = () => select(i)));
  select(
    design
      ? Math.max(
          0,
          choices.findLastIndex((c) => c.source === 'design'),
        )
      : 0,
  );
  return () => view.destroy();
}
