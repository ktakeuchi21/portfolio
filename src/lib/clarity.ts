import { isAnalyticsHost } from './analytics';

export const clarityConsentKey = 'portfolio.clarity-consent.v1';
export const clarityConsentLifetime = 180 * 24 * 60 * 60 * 1000;
type Consent = 'unset' | 'granted' | 'denied' | 'unavailable';
type Clarity = ((...args: unknown[]) => void) & { q?: unknown[][] };
type ClarityWindow = Window & { clarity?: Clarity };
const trackerId = 'portfolio-clarity';
const campaignKeys = new Set(['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'analytics']);
const clarityEvents = new Set(['case_study_opened', 'live_demo_opened', 'github_clicked', 'linkedin_clicked']);
let clickListenersInstalled = false;

export function clarityLinkEvent(href: string, explicitEvent?: string | null): string | undefined {
  if (explicitEvent && clarityEvents.has(explicitEvent)) return explicitEvent;
  try {
    const url = new URL(href, location.href);
    if (!/^https?:$/.test(url.protocol)) return;
    if (['github.com', 'www.github.com'].includes(url.hostname)) return 'github_clicked';
    if (['linkedin.com', 'www.linkedin.com'].includes(url.hostname)) return 'linkedin_clicked';
    if (url.origin === new URL(location.href).origin &&
        /^\/(?:projects|project-notes)\/[a-z0-9-]+(?:\/[a-z0-9-]+)*\/$/.test(url.pathname) &&
        !['/projects/pathway/', '/projects/oahu-flow-lab/'].includes(url.pathname)) return 'case_study_opened';
  } catch { /* Ignore malformed links without affecting navigation. */ }
}

export function trackClarityEvent(name: string): boolean {
  const clarity = (window as ClarityWindow).clarity;
  if (!clarityEvents.has(name) || !document.getElementById(trackerId) || !clarity ||
      !isRecordingPage() || browserDisablesAnalytics() || recordingConsent() !== 'granted') return false;
  try { clarity('event', name); return true; } catch { return false; }
}

function installClickEvents() {
  if (clickListenersInstalled) return;
  clickListenersInstalled = true;
  function clicked(event: MouseEvent) {
    if (event.type === 'auxclick' && event.button !== 1) return;
    if (event.defaultPrevented) return;
    const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!anchor) return;
    const name = clarityLinkEvent(anchor.href, anchor.getAttribute('data-clarity-event'));
    if (name) trackClarityEvent(name);
  }
  document.addEventListener('click', clicked, true);
  document.addEventListener('auxclick', clicked, true);
}

export function validClarityProjectId(value: string | undefined): value is string {
  return !!value && /^[a-z0-9]{5,32}$/i.test(value);
}

export function browserDisablesAnalytics(): boolean {
  return navigator.doNotTrack === '1' ||
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

export function recordingConsent(): Consent {
  try {
    const saved = localStorage.getItem(clarityConsentKey);
    if (!saved) return 'unset';
    const value = JSON.parse(saved);
    if (value.version !== 1 || typeof value.granted !== 'boolean' || typeof value.savedAt !== 'number' ||
        value.savedAt > Date.now() || Date.now() - value.savedAt >= clarityConsentLifetime) return 'unset';
    return value.granted ? 'granted' : 'denied';
  } catch { return 'unavailable'; }
}

export function saveRecordingConsent(granted: boolean): boolean {
  try {
    localStorage.setItem(clarityConsentKey, JSON.stringify({ version: 1, granted, savedAt: Date.now() }));
    return true;
  } catch { return false; }
}

// Flow Lab links carry public map and playback settings. Keep free text, saved
// design names and unrecognized parameters out of both page and referrer URLs.
const flowLab = '/projects/oahu-flow-lab/';
const stations = new Set([
  'makaha', 'waianae', 'maili', 'nanakuli', 'kahe', 'koolina', 'kapolei', 'sky10047', 'sky10045',
  'sky10043', 'sky10053', 'sky10054', 'sky10055', 'sky10033', 'sky10032', 'sky10030', 'downtown',
  'alamoana', 'uh', 'kaimuki', 'kahala', 'ainahaina', 'niu', 'hawaiikai', 'haleiwa', 'dole-plantation',
  'whitmore', 'wahiawa', 'mililani', 'waipio', 'kalihivalley', 'upperkalihi', 'kaneohe', 'kailua',
  'hickam-terminal',
]);
const tripSettings: Record<string, RegExp> = {
  date: /^20\d\d-\d\d-\d\d$/, weight: /^(1|5|20|50)$/, rate: /^(1|10|60|100|150)$/,
  corridor: /^(all|west|ewa|central|windward|coast)$/,
};
const simulationSettings: Record<string, RegExp> = {
  ...tripSettings,
  mode: /^simulations$/, design: /^(current|coordinated|retained|draft|saved-[0-9]|saved-[12][0-9])$/,
  source: /^explorer$/, lens: /^(cabin|left|right|front|follow|window)$/,
};
const atlasSettings: Record<string, RegExp> = {
  view: /^(aerial|render|3d|interactive)$/, angle: /^(overhead|passenger)$/,
  spot: /^(overview|entrance|platform|opposite|train|bus|neighborhood)$/, light: /^(daylight|golden|dusk)$/,
};

function safeFlowSetting(page: string, key: string, value: string): boolean {
  if (key === 'v') return /^\d{1,4}([.-]\d{1,4}){0,3}$/.test(value);
  if (page === 'case-study.html') {
    if (key === 'costMultiplier') return /^\d(\.\d{1,2})?$/.test(value) && +value >= 0.5 && +value <= 2;
    if (key === 'view') return /^(home|community|business|health|investment)$/.test(value);
    if (key === 'design') return /^(full|retained|buses|ewa|hickam|east|north|windward)$/.test(value);
    return key === 'compare' && value === 'all';
  }
  const today = page === '' || page === 'index.html';
  // The old explorer only appears as a referrer after following a bookmark.
  const designer = page === 'transit.html' || page === 'explorer.html';
  if (!today && !designer && page !== 'stations.html') return false;
  if (!today && key === 'station') return stations.has(value);
  if ((today || designer) && key === 'time') return /^\d{1,5}$/.test(value) && +value < 86400;
  const settings = today ? tripSettings : designer ? simulationSettings : atlasSettings;
  return Object.hasOwn(settings, key) && settings[key].test(value);
}

export function safeRecordingUrl(href: string): boolean {
  try {
    const url = new URL(href);
    const app = isAnalyticsHost(href) && url.pathname.startsWith(flowLab);
    return [...url.searchParams].every(([key, value]) => campaignKeys.has(key) ||
      (app && url.searchParams.getAll(key).length === 1 && safeFlowSetting(url.pathname.slice(flowLab.length), key, value))) &&
      (!url.hash || /^#[a-z0-9-]{1,80}$/i.test(url.hash));
  } catch { return false; }
}

export function isRecordingPage(): boolean {
  if (!isAnalyticsHost(location.href) || !safeRecordingUrl(location.href) ||
      (document.referrer && !safeRecordingUrl(document.referrer))) return false;
  if (new URL(location.href).searchParams.get('analytics') === 'off') return false;
  const path = location.pathname;
  // Only this standalone case study shares the portfolio's recording preference.
  // Check the page itself as well as its URL so a fallback or redirect cannot opt in.
  if (['/novartis-case-study/', '/novartis-case-study', '/novartis-case-study/index.html'].includes(path)) {
    return document.documentElement.dataset.portfolioTheme === 'novaos' && window.self === window.top;
  }
  if (document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content.includes('noindex')) return false;
  if (path === flowLab.slice(0, -1)) return false;
  if (path.startsWith(flowLab)) {
    const page = path.slice(flowLab.length);
    // Legacy bookmarks redirect. A walkthrough embeds multiple app pages in the same visit.
    if (window.self !== window.top) return false;
    return ['', 'index.html', 'transit.html', 'stations.html', 'case-study.html', 'town-hall.html', 'story/'].includes(page);
  }
  if (['/privacy/', '/404.html', '/projects/pathway', '/projects/argenx-case-study', '/design/', '/applied-ai-course/']
    .some(excluded => path === excluded || path.startsWith(excluded.endsWith('/') ? excluded : `${excluded}/`))) return false;
  return path === '/' || path === '/about/' || path.startsWith('/work/') ||
    path.startsWith('/projects/') || path.startsWith('/project-notes/');
}

export function startClarity(projectId: string | undefined): boolean {
  if (!validClarityProjectId(projectId) || !isRecordingPage() || browserDisablesAnalytics() ||
      recordingConsent() !== 'granted') return false;
  if (document.getElementById(trackerId)) return true;
  const clarityWindow = window as ClarityWindow;
  const clarity: Clarity = clarityWindow.clarity ?? Object.assign((...args: unknown[]) => {
    (clarity.q ??= []).push(args);
  }, { q: [] as unknown[][] });
  clarityWindow.clarity = clarity;
  // Consent must be queued before the tag can execute. Advertising stays denied.
  try { clarity('consentv2', { analytics_Storage: 'granted', ad_Storage: 'denied' }); }
  catch { return false; }
  const script = document.createElement('script');
  script.id = trackerId;
  script.src = `https://www.clarity.ms/tag/${projectId}`;
  script.async = true;
  script.referrerPolicy = 'strict-origin-when-cross-origin';
  script.addEventListener('error', () => script.remove(), { once: true });
  document.head.append(script);
  installClickEvents();
  return true;
}

export function stopClarity(): boolean {
  const tracker = document.getElementById(trackerId);
  const clarityWindow = window as ClarityWindow;
  try {
    if (tracker) clarityWindow.clarity?.('consentv2', { analytics_Storage: 'denied', ad_Storage: 'denied' });
  } catch { /* Revocation still clears cookies and replaces the document. */ }
  // Remove only this site's Clarity cookies, including either supported domain scope.
  try {
    if (tracker || /(?:^|;\s*)_cl(?:ck|sk)=/.test(document.cookie)) {
      for (const name of ['_clck', '_clsk']) {
        for (const domain of ['', `; Domain=${location.hostname}`, '; Domain=kaitakeuchi.com']) {
          document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax; Secure${domain}`;
        }
      }
    }
  } catch { /* Blocked cookie access must not interrupt the page. */ }
  if (tracker) {
    tracker.remove();
    // Removing a script cannot undo its event listeners. A new document can.
    location.reload();
    return true;
  }
  return false;
}
