import { browserDisablesAnalytics, clarityConsentKey, recordingConsent, saveRecordingConsent, startClarity, stopClarity, validClarityProjectId } from './clarity';

export function initializeAnalyticsPreferences(projectId?: string) {
  const prompt = document.querySelector<HTMLElement>('[data-recording-prompt]');
  const settings = document.querySelector<HTMLFormElement>('[data-analytics-settings]');
  const status = settings?.querySelector<HTMLElement>('[data-analytics-status]');
  const visitorCounts = settings?.querySelector<HTMLInputElement>('[name="visitor-counts"]');
  const recordings = settings?.querySelector<HTMLInputElement>('[name="recordings"]');
  const save = settings?.querySelector<HTMLButtonElement>('[type="submit"]');
  const available = validClarityProjectId(projectId);
  let storageAvailable = true;
  let countsAllowed = true;
  try {
    const shortcut = new URL(location.href).searchParams.get('analytics');
    if (shortcut === 'off') {
      localStorage.setItem('umami.disabled', '1');
      saveRecordingConsent(false);
    }
    if (shortcut === 'on') localStorage.removeItem('umami.disabled');
    countsAllowed = localStorage.getItem('umami.disabled') !== '1';
  } catch { storageAvailable = false; countsAllowed = false; }

  function refresh() {
    const blocked = browserDisablesAnalytics();
    const consent = recordingConsent();
    if (prompt) prompt.hidden = !available || blocked || !storageAvailable || !countsAllowed || consent !== 'unset' || location.pathname.endsWith('/privacy/');
    if (visitorCounts) { visitorCounts.checked = countsAllowed && !blocked; visitorCounts.disabled = blocked || !storageAvailable; }
    if (recordings) { recordings.checked = consent === 'granted' && !blocked; recordings.disabled = blocked || !storageAvailable || !available; }
    if (save) save.disabled = blocked || !storageAvailable;
    if (status) status.textContent = blocked ? 'Your browser requests no tracking. Analytics are off.' :
      !storageAvailable ? 'Your browser does not allow these preferences to be saved. Recordings remain off.' :
      !available ? 'Navigation recordings are not enabled on this version of the site.' :
      consent === 'granted' ? 'Navigation recordings are allowed in this browser.' : 'Navigation recordings are off in this browser.';
  }

  prompt?.querySelectorAll<HTMLButtonElement>('[data-recording-choice]').forEach(button => {
    button.addEventListener('click', event => {
      const granted = button.dataset.recordingChoice === 'allow';
      if (!saveRecordingConsent(granted)) { storageAvailable = false; refresh(); return; }
      if (granted) startClarity(projectId);
      else stopClarity();
      // Keyboard users return to the content without scrolling away from their place.
      if (event.detail === 0) document.getElementById('main')?.focus({ preventScroll: true });
      refresh();
    });
  });

  if (settings) {
    settings.hidden = false;
    settings.addEventListener('submit', event => {
      event.preventDefault();
      if (browserDisablesAnalytics() || !storageAvailable) return;
      try {
        if (visitorCounts?.checked) localStorage.removeItem('umami.disabled');
        else localStorage.setItem('umami.disabled', '1');
        if (!saveRecordingConsent(!!recordings?.checked && available)) throw Error('Preference storage unavailable');
      } catch { storageAvailable = false; refresh(); return; }
      if (!recordings?.checked && stopClarity()) return;
      // Reload applies a changed Umami preference and removes any old recorder listeners.
      location.reload();
    });
  }
  window.addEventListener('storage', event => {
    if (event.key === clarityConsentKey || event.key === 'umami.disabled' || event.key === null) {
      if (recordingConsent() !== 'granted' && stopClarity()) return;
      location.reload();
    }
  });
  refresh();
  if (browserDisablesAnalytics() || recordingConsent() !== 'granted') stopClarity();
  else startClarity(projectId);
}
