import { examples, localIndex, places, numberQuery } from './trip-places.js?v=5.11.0';
import { tripURL } from './trip-context.js?v=5.11.1';
import { icon, showResults } from './trip-results.js?v=5.12.0';

const $ = (id) => document.getElementById(id);
const key = 'oahu-planned-trip-v1';
const pad = (x) => String(x).padStart(2, '0');
const clock = (t) => pad(Math.floor(t / 3600)) + ':' + pad(Math.floor(t / 60) % 60);
const tick = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
const json = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw Error('Could not load local trip data.');
  return response.json();
};
function field(id, name) {
  return `<div class="tp-location"><label for="trip-${id}"><i></i>${name}</label>
   <input type="text" id="trip-${id}" enterkeyhint="${id === 'from' ? 'next' : 'search'}" role="combobox" placeholder="Address, town or stop" maxlength="145" aria-autocomplete="list" aria-expanded="false" aria-controls="tp-${id}-list" autocomplete="off" spellcheck="false" required>
   <ul id="tp-${id}-list" role="listbox" aria-label="${name} suggestions" hidden></ul></div>`;
}
function form() {
  return `<form id="trip-form" class="tp-fields" autocomplete="off">
   <div class="tp-pair">${field('from', 'From')}<button id="trip-swap" type="button" title="Swap origin and destination" aria-label="Swap origin and destination">${icon('swap')}</button>${field('to', 'To')}</div>
   <div class="tp-when"><label for="trip-date">Depart</label><input id="trip-date" type="date" aria-label="Departure date" required><input id="trip-time" type="time" aria-label="Departure time in Hawaiʻi" required></div>
   <button class="tp-primary" id="trip-submit" type="submit">${icon('search')} Find trip</button>
 </form>
 <div class="tp-examples">
   <span>Try a trip</span>${examples.map(([, , text], i) => `<button type="button" data-route="${i}">${text}</button>`).join('')}
   <button type="button" id="trip-now" hidden>Use map time</button>
   <button type="button" id="trip-clear" hidden>Clear</button>
 </div>
 <p id="trip-status" role="status" aria-live="polite"></p>
 <div id="trip-answer" role="region" aria-label="Trip results" hidden></div>`;
}
function lookup(name, search, onEdit, onPick) {
  const input = $('trip-' + name),
    list = $('tp-' + name + '-list');
  let selection,
    active = -1,
    items = [],
    revision = 0;
  function hide() {
    revision++;
    list.hidden = true;
    active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }
  function set(place, text) {
    selection = place;
    input.value = place?.name ?? text ?? '';
    hide();
  }
  function pick(i) {
    if (!items[i]) return;
    set(items[i]);
    onPick();
  }
  function row() {
    const item = document.createElement('li');
    item.setAttribute('role', 'option');
    list.append(item);
    return item;
  }
  async function suggest() {
    hide();
    const value = input.value.trim();
    if (!value || selection) return;
    const token = revision;
    list.replaceChildren();
    items = [];
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    const message = row();
    message.setAttribute('aria-disabled', 'true');
    message.textContent = 'Looking up places…';
    try {
      const matches = await search(value);
      if (token !== revision || document.activeElement !== input) return;
      items = matches;
      if (!items.length) {
        message.textContent = numberQuery(value)
          ? 'Enter a street number and name on Oʻahu.'
          : 'Try another Oʻahu town, landmark or stop.';
        return;
      }
      list.replaceChildren();
      items.forEach((place, i) => {
        const item = row();
        item.id = list.id + '-' + i;
        const title = document.createElement('span'),
          desc = document.createElement('small');
        title.textContent = place.name;
        desc.textContent = place.desc;
        item.append(title, desc);
        item.onmousedown = (e) => e.preventDefault();
        item.onclick = () => pick(i);
      });
    } catch {
      if (token === revision) message.textContent = 'Address data unavailable. Try a town or stop.';
    }
  }
  input.onfocus = () => {
    if (selection) input.select();
    else suggest();
  };
  input.oninput = () => {
    selection = null;
    onEdit();
    suggest();
  };
  input.onblur = () => {
    setTimeout(() => {
      if (document.activeElement !== input) hide();
    }, 160);
  };
  input.onkeydown = (e) => {
    if (e.key === 'Escape') {
      hide();
      return;
    }
    if (e.key === 'Enter' && name === 'from' && !$('trip-to').value && (list.hidden || !items.length)) {
      e.preventDefault();
      $('trip-to').focus();
      return;
    }
    if (e.key === 'Enter' && !list.hidden && items.length) {
      e.preventDefault();
      pick(Math.max(0, active));
      return;
    }
    if (!['ArrowUp', 'ArrowDown'].includes(e.key) || !items.length || list.hidden) return;
    e.preventDefault();
    active = e.key === 'ArrowDown' ? (active + 1) % items.length : active <= 0 ? items.length - 1 : active - 1;
    [...list.children].forEach((el, i) => el.setAttribute('aria-selected', String(i === active)));
    input.setAttribute('aria-activedescendant', list.children[active].id);
    list.children[active].scrollIntoView({ block: 'nearest' });
  };
  return {
    set,
    hide,
    get place() {
      return selection;
    },
    async resolve() {
      return selection || (await search(input.value.trim()))[0];
    },
  };
}

export function installTripPlanner(api) {
  const root = $('trip-planner');
  if (!root || window.frameElement?.hasAttribute('data-walk-page')) return;
  root.innerHTML = form();
  // Keep the workspace in view on smaller screens. An active trip reopens below.
  const toggle = $('trip-open');
  function expand(show) {
    root.hidden = !show;
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(show));
      toggle.textContent = show ? 'Hide planner' : 'Plan a trip';
    }
  }
  if (toggle) {
    toggle.hidden = false;
    toggle.onclick = () => {
      expand(root.hidden);
      if (!root.hidden) $('trip-from').focus({ preventScroll: true });
      if (displayed) remember(displayed, !root.hidden);
    };
  }
  const startOpen = !api.designer ||
    (matchMedia('(min-width: 941px)').matches && !['compare', 'simulation'].includes(document.body.dataset.designerView));
  expand(startOpen);
  const from = $('trip-from'),
    to = $('trip-to'),
    date = $('trip-date'),
    time = $('trip-time'),
    answer = $('trip-answer'),
    submit = $('trip-submit'),
    status = $('trip-status');
  const index = localIndex();
  let loadingAddresses,
    source,
    engine,
    closeMap,
    displayed,
    pinned = false,
    revision = 0,
    timer;
  // Keep the picker in the feed's date range before any route search.
  // Refresh the bounds from the schedule metadata when loading stops.
  date.min = '2026-12-07';
  date.max = '2027-03-06';
  function loadData() {
    return (source ??= api
      .data()
      .then(async (data) => {
        data.gt ??= await json('data/transit.json?v=2026-12-07');
        if (!data.model?.roads?.length) throw Error('Missing road model');
        date.min = data.gt.meta.startDate;
        date.max = data.gt.meta.endDate;
        if (!pinned) syncClock();
        const study = await json('data/station-studies.json').catch(() => ({ stations: [] }));
        index.addStops(data.gt.stops, study.stations);
        return data;
      })
      .catch((e) => {
        source = null;
        throw e;
      }));
  }
  async function search(text) {
    if (numberQuery(text)) {
      loadingAddresses ??= json('data/trip-addresses.json?v=1')
        .then((data) => index.addAddresses(data))
        .catch((e) => {
          loadingAddresses = null;
          throw e;
        });
      await loadingAddresses;
    } else if (text.length > 2) await loadData();
    return index.search(text);
  }
  function clear() {
    revision++;
    clearTimeout(timer);
    closeMap?.();
    closeMap = undefined;
    displayed = null;
    answer.hidden = true;
    answer.replaceChildren();
    status.textContent = '';
    submit.disabled = false;
    try {
      sessionStorage.removeItem(key);
    } catch {}
  }
  function syncClock() {
    const current = api.clock();
    if (!pinned) {
      date.value = current.date;
      time.value = clock(current.time);
    }
    $('trip-now').hidden = !pinned || (date.value === current.date && time.value === clock(current.time));
  }
  function edit() {
    clear();
    $('trip-clear').hidden = !from.value && !to.value;
  }
  const a = lookup('from', search, edit, () => {
    if (!to.value) to.focus();
    else find();
  });
  const b = lookup('to', search, edit, () => {
    if (from.value) find();
    else from.focus();
  });
  function remember(market, open) {
    try {
      sessionStorage.setItem(key, JSON.stringify({ market, open }));
    } catch {}
  }
  function dismiss() {
    const trip = displayed;
    clear();
    pinned = false;
    syncClock();
    if (trip) remember(trip, false);
    submit.focus({ preventScroll: true });
  }
  async function find({ background = false } = {}) {
    if (!$('trip-form').reportValidity()) return;
    clear();
    a.hide();
    b.hide();
    pinned = true;
    api.pause();
    const ticket = revision;
    const depart = { date: date.value, time: time.valueAsNumber / 1000 };
    status.textContent = 'Calculating travel times…';
    submit.disabled = true;
    try {
      const [origin, destination, data, { createTripRouter }] = await Promise.all([
        a.resolve(),
        b.resolve(),
        loadData(),
        import('./trip-engine.js?v=5.11.0'),
      ]);
      if (ticket !== revision) return;
      if (!origin || !destination) {
        const field = !origin ? from : to;
        field.focus();
        field.select();
        a.hide();
        b.hide();
        status.textContent = `Choose ${!origin ? 'a starting point' : 'a destination'} on Oʻahu. Try a nearby town or street address.`;
        return;
      }
      if (depart.date < date.min || depart.date > date.max) {
        status.textContent = 'Choose a date within the published schedule.';
        date.reportValidity();
        return;
      }
      a.set(origin);
      b.set(destination);
      $('trip-clear').hidden = false;
      const market = { origin, destination, ...depart };
      const network = await api.prepare(depart);
      await tick();
      if (ticket !== revision) return;
      engine ??= createTripRouter(data);
      const result = engine(market, network);
      status.textContent = '';
      closeMap = showResults(result, data.model.roads, {
        close: dismiss,
        next: () => {
          if (api.designer) {
            dismiss();
            api.animate(market);
          } else {
            remember(market, true);
            location.assign(tripURL('transit.html', '#transit', { ...depart, rate: api.clock().rate }));
          }
        },
      });
      displayed = market;
      remember(market, true);
      syncClock();
      if (background) return;
      $('tp-summary').focus({ preventScroll: true });
      if (answer.getBoundingClientRect().top > innerHeight * 0.46) answer.scrollIntoView({ block: 'start' });
    } catch (error) {
      if (ticket !== revision) return;
      status.textContent =
        error.message === 'Choose two different places.'
          ? error.message
          : 'Couldn’t plan this trip. Check both places and try again.';
      if (error.message !== 'Choose two different places.') console.error(error);
    } finally {
      if (ticket === revision) submit.disabled = false;
    }
  }

  $('trip-form').onsubmit = (e) => {
    e.preventDefault();
    find();
  };
  $('trip-swap').onclick = () => {
    const place = a.place,
      text = from.value;
    a.set(b.place, to.value);
    b.set(place, text);
    edit();
    if (from.value && to.value) find();
    else (from.value ? to : from).focus();
  };
  $('trip-clear').onclick = () => {
    a.set(null);
    b.set(null);
    edit();
    pinned = false;
    syncClock();
    from.focus();
  };
  $('trip-now').onclick = () => {
    pinned = false;
    syncClock();
    if (from.value && to.value) find();
  };
  for (const el of [date, time]) {
    el.oninput = () => {
      pinned = true;
      syncClock();
      clearTimeout(timer);
      if ((displayed && !el.validity.valid) || submit.disabled) clear();
    };
    el.onchange = () => {
      pinned = true;
      syncClock();
      clearTimeout(timer);
      if (from.value && to.value && time.validity.valid && date.validity.valid) timer = setTimeout(find, 260);
    };
  }
  root.querySelectorAll('[data-route]').forEach(
    (el) =>
      (el.onclick = () => {
        const [start, end] = examples[el.dataset.route];
        a.set(places.find((p) => p.id === start));
        b.set(places.find((p) => p.id === end));
        find();
      }),
  );
  document.addEventListener('trip-clock', syncClock);
  $('service-date')?.addEventListener('change', () => {
    if (!displayed || root.hidden || !$('service-date').checkValidity()) return;
    date.value = api.clock().date;
    find({ background: true });
  });
  document.addEventListener('trip-design-change', () => {
    syncClock();
    if (displayed) {
      if (root.hidden) {
        clear();
        return;
      }
      clearTimeout(timer);
      // A service-day or plan change in the editor should never be undone by a pending search.
      date.value = api.clock().date;
      status.textContent = 'Updating trip times…';
      timer = setTimeout(() => find({ background: true }), 350);
    }
  });
  syncClock();
  let previous;
  try {
    previous = JSON.parse(sessionStorage.getItem(key));
  } catch {}
  if (
    previous?.market?.origin &&
    previous.market.destination &&
    previous.market.date >= date.min &&
    previous.market.date <= date.max &&
    Number.isFinite(previous.market.time) &&
    previous.market.time >= 0 &&
    previous.market.time < 86400
  ) {
    const { origin, destination, date: d, time: t } = previous.market;
    a.set(origin);
    b.set(destination);
    $('trip-clear').hidden = false;
    if (previous.open) {
      expand(true);
      pinned = true;
      date.value = d;
      time.value = clock(t);
      find({ background: true });
    }
  }
}
