import { isAnalyticsHost } from './analytics';

export const clarityConsentKey = 'portfolio.clarity-consent.v1';
export const clarityConsentLifetime = 180 * 24 * 60 * 60 * 1000;
type Consent = 'unset' | 'granted' | 'denied' | 'unavailable';
type Clarity = ((...args: unknown[]) => void) & { q?: unknown[][] };
type ClarityWindow = Window & { clarity?: Clarity };
const trackerId = 'portfolio-clarity';
const campaignKeys = new Set(['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'analytics']);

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

export function safeRecordingUrl(href: string): boolean {
  try {
    const url = new URL(href);
    return [...url.searchParams.keys()].every(key => campaignKeys.has(key)) &&
      (!url.hash || /^#[a-z0-9-]{1,80}$/i.test(url.hash));
  } catch { return false; }
}

export function isRecordingPage(): boolean {
  if (!isAnalyticsHost(location.href) || !safeRecordingUrl(location.href) ||
      (document.referrer && !safeRecordingUrl(document.referrer))) return false;
  if (new URL(location.href).searchParams.get('analytics') === 'off') return false;
  if (document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content.includes('noindex')) return false;
  const path = location.pathname;
  if (path.startsWith('/projects/oahu-flow-lab') && path !== '/projects/oahu-flow-lab/story/') return false;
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
