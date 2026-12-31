import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

const compile = source => ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
const analytics = compile(await readFile(new URL('../src/lib/analytics.ts', import.meta.url), 'utf8'));
const clarity = compile(await readFile(new URL('../src/lib/clarity.ts', import.meta.url), 'utf8'));
const preferences = compile(await readFile(new URL('../src/lib/analytics-preferences.ts', import.meta.url), 'utf8'));
const projectId = 'portfolio12';
const now = 1796680000000;
const consentKey = 'portfolio.clarity-consent.v1';
const saved = (granted, savedAt = now) => JSON.stringify({ version: 1, granted, savedAt });

function harness({ href = 'https://kaitakeuchi.com/projects/next-chapter/', referrer = 'https://www.linkedin.com/', storage = {}, storageError = false, cookieError = false, dnt, gpc, noindex = false, theme = 'studio', ui = false } = {}) {
  const scripts = [];
  const writes = [];
  const documentListeners = new Map();
  let reloads = 0;
  class Element {
    listeners = new Map(); removed = false;
    addEventListener(name, callback) { this.listeners.set(name, callback); }
    remove() { this.removed = true; }
  }
  const allow = Object.assign(new Element(), { dataset: { recordingChoice: 'allow' } });
  const deny = Object.assign(new Element(), { dataset: { recordingChoice: 'deny' } });
  const prompt = Object.assign(new Element(), { hidden: true, querySelectorAll: () => [allow, deny] });
  const counts = { checked: false, disabled: false };
  const recordings = { checked: false, disabled: false };
  const save = { disabled: false };
  const status = { textContent: '' };
  const settings = Object.assign(new Element(), { hidden: true, querySelector: selector => ({
    '[name="visitor-counts"]': counts, '[name="recordings"]': recordings,
    '[type="submit"]': save, '[data-analytics-status]': status,
  })[selector] ?? null });
  const document = {
    referrer,
    documentElement: { dataset: { portfolioTheme: theme } },
    addEventListener: (name, handler) => { const handlers = documentListeners.get(name) ?? []; handlers.push(handler); documentListeners.set(name, handlers); },
    querySelector: selector => selector === 'meta[name="robots"]' && noindex ? { content: 'noindex' } :
      ui && selector === '[data-recording-prompt]' ? prompt :
      ui && selector === '[data-analytics-settings]' ? settings : null,
    getElementById: id => scripts.find(script => script.id === id && !script.removed) ?? null,
    createElement: () => new Element(),
    head: { append: script => scripts.push(script) },
  };
  Object.defineProperty(document, 'cookie', {
    get: () => { if (cookieError) throw Error('Cookies blocked'); return ''; },
    set: value => { if (cookieError) throw Error('Cookies blocked'); writes.push(value); },
  });
  const url = new URL(href);
  const window = new Element();
  const context = vm.createContext({
    exports: {}, require: undefined, URL, URLSearchParams, Set, window, document, Element,
    location: { href, hostname: url.hostname, pathname: url.pathname, reload: () => reloads++ },
    navigator: { doNotTrack: dnt, globalPrivacyControl: gpc },
    Date: { now: () => now },
    localStorage: {
      getItem: key => { if (storageError) throw Error('Storage blocked'); return storage[key] ?? null; },
      setItem: (key, value) => { if (storageError) throw Error('Storage blocked'); storage[key] = value; },
      removeItem: key => { if (storageError) throw Error('Storage blocked'); delete storage[key]; },
    },
  });
  const run = source => vm.runInContext(`(function(exports, require) {\n${source}\n})(exports, require);`, context);
  run(analytics);
  const analyticsExports = context.exports;
  context.exports = {};
  context.require = path => {
    if (path === './analytics') return analyticsExports;
    throw Error(`Unexpected import: ${path}`);
  };
  run(clarity);
  const api = context.exports;
  context.exports = {};
  context.require = path => {
    if (path === './clarity') return api;
    throw Error(`Unexpected import: ${path}`);
  };
  run(preferences);
  return { api, initialize: context.exports.initializeAnalyticsPreferences, storage, scripts, writes, window, prompt, allow, deny, settings, counts, recordings, save, status, documentListeners,
    click(href, {type = 'click', button = 0, explicitEvent = null, defaultPrevented = false} = {}) {
      const anchor = Object.assign(new Element(), {href, getAttribute: () => explicitEvent});
      anchor.closest = () => anchor;
      const event = {type, button, defaultPrevented, target: anchor};
      for (const handler of documentListeners.get(type) ?? []) handler(event);
    }, get reloads() { return reloads; } };
}

for (const options of [{}, { storage: { [consentKey]: saved(false) } }, { storageError: true }, { storage: { [consentKey]: 'bad-json' } }]) {
  const page = harness(options);
  assert.equal(page.api.startClarity(projectId), false);
  assert.equal(page.scripts.length, 0, 'Clarity must not load without valid, explicit permission');
  assert.equal(page.window.clarity, undefined);
  assert.equal(page.api.trackClarityEvent('github_clicked'), false);
}

const interactions = harness({storage: {[consentKey]: saved(true)}});
interactions.api.startClarity(projectId);
interactions.api.startClarity(projectId);
assert.equal(interactions.documentListeners.get('click').length, 1, 'Install only one click handler');
interactions.click('https://github.com/ktakeuchi21');
interactions.click('https://www.linkedin.com/in/kai-takeuchi/', {type: 'auxclick', button: 1});
interactions.click('https://example.com/demo?token=never-include-this', {explicitEvent: 'live_demo_opened'});
interactions.click('https://kaitakeuchi.com/project-notes/pathway/');
interactions.click('https://github.com/ktakeuchi21', {type: 'auxclick', button: 2});
interactions.click('https://github.com/ktakeuchi21', {defaultPrevented: true});
assert.equal(interactions.api.trackClarityEvent('private@email.example'), false);
assert.deepEqual(JSON.parse(JSON.stringify(interactions.window.clarity.q.slice(1))), [
  ['event', 'github_clicked'], ['event', 'linkedin_clicked'], ['event', 'live_demo_opened'], ['event', 'case_study_opened'],
], 'Only fixed names are sent; labels and link query data never enter event payloads');
interactions.api.saveRecordingConsent(false);
assert.equal(interactions.api.trackClarityEvent('github_clicked'), false);
assert.equal(interactions.window.clarity.q.length, 5, 'Withdrawal blocks later events immediately');
for (const [href, expected] of [
  ['https://kaitakeuchi.com/projects/', undefined],
  ['https://kaitakeuchi.com/projects/oahu-flow-lab/', undefined],
  ['https://kaitakeuchi.com/projects/oahu-flow-lab/story/', 'case_study_opened'],
  ['https://kaitakeuchi.com/projects/next-chapter/', 'case_study_opened'],
  ['https://github.com.evil.test/', undefined],
  ['mailto:private@email.test', undefined],
]) assert.equal(interactions.api.clarityLinkEvent(href), expected, href);
const allowed = { storage: { [consentKey]: saved(true) } };
const nova = { href: 'https://kaitakeuchi.com/novartis-case-study/#strategy', theme: 'novaos', ui: true, noindex: true };
for (const choice of ['allow', 'deny']) {
  const fresh = harness(nova);
  fresh.initialize(projectId);
  assert.equal(fresh.prompt.hidden, false);
  assert.equal(fresh.scripts.length, 0, 'NovaOS waits for explicit permission');
  fresh[choice].listeners.get('click')({ detail: 1 });
  assert.equal(fresh.prompt.hidden, true);
  assert.equal(fresh.scripts.length, choice === 'allow' ? 1 : 0);
  const returning = harness({ ...nova, storage: fresh.storage });
  returning.initialize(projectId);
  assert.equal(returning.prompt.hidden, true, 'Honor a saved portfolio preference on NovaOS');
  assert.equal(returning.scripts.length, choice === 'allow' ? 1 : 0);
}
for (const suffix of ['', '/', '/index.html', '/?utm_source=resume#projects']) {
  const visit = harness({ ...nova, ...allowed, href: 'https://kaitakeuchi.com/novartis-case-study' + suffix });
  visit.initialize(projectId);
  assert.equal(visit.scripts.length, 1, suffix);
}
for (const overrides of [
  { theme: 'studio' }, { dnt: '1' }, { gpc: true }, { storageError: true },
  { referrer: 'https://example.test/?email=private' },
  ...['/novartis/', '/projects/novartis-case-study/', '/novartis-case-study/extra/',
    '/novartis-case-study/?analytics=off', '/novartis-case-study/?token=private',
    '/novartis-case-study/#private@email.test'].map(path => ({ href: 'https://kaitakeuchi.com' + path })),
]) {
  const visit = harness({ ...nova, storage: { ...allowed.storage }, ...overrides });
  visit.initialize(projectId);
  assert.equal(visit.scripts.length, 0, JSON.stringify(overrides));
}
const embeddedNova = harness({ ...nova, ...allowed });
embeddedNova.window.top = {};
embeddedNova.initialize(projectId);
assert.equal(embeddedNova.scripts.length, 0);
for (const options of [
  { href: 'http://127.0.0.1:4324/' }, { href: 'http://localhost:4324/' },
  { href: 'https://preview.example.com/' }, { href: 'https://kaitakeuchi.com.evil.example/' },
  { href: 'http://kaitakeuchi.com/' }, { href: 'https://kaitakeuchi.com:444/' },
  { href: 'https://kaitakeuchi.com/projects/?token=private' },
  { href: 'https://kaitakeuchi.com/projects/#private@email.test' },
  { href: 'https://kaitakeuchi.com/?analytics=off' },
  { referrer: 'https://example.com/?email=private' },
  { href: 'https://kaitakeuchi.com/privacy/' }, { href: 'https://kaitakeuchi.com/design/example/' },
  { href: 'https://kaitakeuchi.com/projects/pathway/' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/rail.html' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/explorer.html' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/not-a-page.html' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/?search=private' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/explorer.html?mode=simulations' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/transit.html?design=private' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/transit.html?time=27000&time=26000' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/?rate=private' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/index.html?design=draft' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/stations.html?station=private' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/stations.html?station=makaha&station=private' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/town-hall.html?message=private' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/case-study.html?time=9000' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/transit.html#private@email.com' },
  { href: 'https://kaitakeuchi.com/projects/oahu-flow-lab/transit.html', referrer: 'https://kaitakeuchi.com/projects/oahu-flow-lab/?token=private' },
  { referrer: 'https://example.org/projects/oahu-flow-lab/stations.html?station=makaha' },
  { href: 'https://kaitakeuchi.com/projects/argenx-case-study/' },
  { href: 'https://kaitakeuchi.com/applied-ai-course/' },
  { href: 'https://kaitakeuchi.com/404.html' },
  { noindex: true }, { dnt: '1' }, { gpc: true },
]) {
  const page = harness({ ...allowed, ...options });
  assert.equal(page.api.startClarity(projectId), false, JSON.stringify(options));
  assert.equal(page.scripts.length, 0, JSON.stringify(options));
}
for (const href of ['https://www.kaitakeuchi.com/', 'https://kaitakeuchi.com/projects/?utm_source=linkedin#personal', 'https://kaitakeuchi.com/projects/oahu-flow-lab/story/']) {
  assert.equal(harness({ ...allowed, href }).api.startClarity(projectId), true, href);
}
const flow = 'https://kaitakeuchi.com/projects/oahu-flow-lab/';
const links = [
  '', 'index.html', 'transit.html?v=3.14.3#results', 'stations.html', 'town-hall.html', 'case-study.html#return',
  'transit.html?design=draft&time=43200&weight=5#ride',
  'transit.html?time=27000&date=2026-12-07&source=explorer&corridor=west&weight=20#compare',
  '?time=27000&date=2026-12-07&corridor=all&weight=1&rate=60',
  'index.html?time=0&weight=50&rate=150',
  'stations.html?station=dole-plantation&view=3d&spot=platform&light=golden',
  'stations.html?station=makaha&view=render&angle=passenger',
  'transit.html?station=makaha&lens=front#ride',
  'case-study.html?view=investment#return', 'case-study.html?compare=all#return',
  'case-study.html?costMultiplier=1.5#return', 'story/',
];
const catalog = JSON.parse(await readFile(new URL('../public/projects/oahu-flow-lab/data/station-studies.json', import.meta.url)));
for (const {id} of catalog.stations) links.push('stations.html?station=' + id);
for (const [i, suffix] of links.entries()) {
  const href = flow + suffix;
  const referrer = flow + links.at(i - 1);
  const active = harness({ ...allowed, href, referrer, ui: true });
  active.initialize(projectId);
  assert.equal(active.scripts.length, 1, href);
  assert.equal(active.prompt.hidden, true);
  const fresh = harness({ href, referrer, ui: true });
  fresh.initialize(projectId);
  assert.equal(fresh.scripts.length, 0);
  assert.equal(fresh.prompt.hidden, false, href);
  fresh.deny.listeners.get('click')({ detail: 1 });
  assert.equal(fresh.scripts.length, 0);
  const embedded = harness({ ...allowed, href, ui: true });
  embedded.window.top = {};
  embedded.initialize(projectId);
  assert(embedded.prompt.hidden && !embedded.scripts.length, 'No consent controls or separate session inside a walkthrough');
}

for (const value of [undefined, '', '../secret', 'javascript:alert(1)', 'unsafe/id']) {
  const page = harness(allowed);
  assert.equal(page.api.startClarity(value), false, value);
}
for (const savedAt of [now + 1, now - 180 * 24 * 60 * 60 * 1000]) {
  const page = harness({ storage: { [consentKey]: saved(true, savedAt) } });
  assert.equal(page.api.startClarity(projectId), false, 'Expired or future-dated permission must not load Clarity');
}

const page = harness({ storage: { [consentKey]: saved(true) } });
assert.equal(page.api.startClarity(projectId), true);
assert.equal(page.scripts.length, 1);
assert.equal(page.scripts[0].src, 'https://www.clarity.ms/tag/portfolio12');
assert.equal(page.scripts[0].async, true);
assert.deepEqual(JSON.parse(JSON.stringify(page.window.clarity.q)), [
  ['consentv2', { analytics_Storage: 'granted', ad_Storage: 'denied' }],
]);
assert.equal(page.api.startClarity(projectId), true);
assert.equal(page.scripts.length, 1, 'Initialization must not duplicate the recorder');
assert.equal(page.api.saveRecordingConsent(false), true);
assert.equal(page.api.stopClarity(), true);
assert.equal(page.reloads, 1, 'Revocation must replace the document to stop recorder listeners');
assert.equal(page.scripts[0].removed, true);
assert.deepEqual(JSON.parse(JSON.stringify(page.window.clarity.q.at(-1))), ['consentv2', { analytics_Storage: 'denied', ad_Storage: 'denied' }]);
assert.equal(page.writes.length, 6);
assert(page.writes.every(cookie => /^_cl(?:ck|sk)=; Max-Age=0;/.test(cookie)), 'Only Clarity cookies may be removed');

const blockedCookies = harness({ ...allowed, cookieError: true });
blockedCookies.api.startClarity(projectId);
assert.doesNotThrow(() => blockedCookies.api.stopClarity());
assert.equal(blockedCookies.reloads, 1);
const trackerError = harness(allowed);
trackerError.api.startClarity(projectId);
assert.doesNotThrow(() => trackerError.scripts[0].listeners.get('error')());
assert.equal(trackerError.scripts[0].removed, true);
for (const options of [{ storageError: true }, { gpc: true }, { dnt: '1' }]) {
  const page = harness(options);
  assert.doesNotThrow(() => page.initialize(projectId));
  assert.equal(page.scripts.length, 0);
}
const owner = harness({ href: 'https://kaitakeuchi.com/?analytics=off', storage: { [consentKey]: saved(true) } });
owner.initialize(projectId);
assert.equal(owner.storage['umami.disabled'], '1');
assert.equal(JSON.parse(owner.storage[consentKey]).granted, false);
assert.equal(owner.scripts.length, 0);

const accept = harness({ ui: true });
accept.initialize(projectId);
assert.equal(accept.prompt.hidden, false);
accept.allow.listeners.get('click')({ detail: 1 });
assert.equal(accept.prompt.hidden, true);
assert.equal(accept.api.recordingConsent(), 'granted');
assert.equal(accept.scripts.length, 1);
const decline = harness({ ui: true });
decline.initialize(projectId);
decline.deny.listeners.get('click')({ detail: 1 });
assert.equal(decline.prompt.hidden, true);
assert.equal(decline.api.recordingConsent(), 'denied');
assert.equal(decline.scripts.length, 0);
assert.equal(decline.reloads, 0, 'Declining a recorder that never loaded should not refresh the page');
const settings = harness({ ui: true, href: 'https://kaitakeuchi.com/privacy/' });
settings.initialize(projectId);
assert.equal(settings.settings.hidden, false);
assert.equal(settings.prompt.hidden, true);
assert.equal(settings.counts.checked, true);
assert.equal(settings.recordings.checked, false);
settings.counts.checked = false;
settings.recordings.checked = true;
settings.settings.listeners.get('submit')({ preventDefault() {} });
assert.equal(settings.storage['umami.disabled'], '1');
assert.equal(settings.api.recordingConsent(), 'granted', 'Visitor counts and recordings must be independently selectable');
assert.equal(settings.reloads, 1);
assert.equal(settings.scripts.length, 0, 'The privacy page itself must never record');
const gpcSettings = harness({ ui: true, gpc: true });
gpcSettings.initialize(projectId);
assert.equal(gpcSettings.prompt.hidden, true);
assert.equal(gpcSettings.counts.disabled, true);
assert.equal(gpcSettings.recordings.disabled, true);
assert.equal(gpcSettings.save.disabled, true);
assert(gpcSettings.status.textContent.includes('no tracking'));

console.log('Clarity checks passed: explicit permission, consent expiry, browser opt-outs, production domains, excluded routes, URL privacy, no advertising consent, revocation, cookie cleanup and tracker failures.');
