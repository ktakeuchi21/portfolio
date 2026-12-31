/** A single continuous simulation clock shared by the clock display and vehicles. */
export const DAY_SECONDS = 86400;
const LAST_SECOND = DAY_SECONDS - 1;
const FRAME_MS = 1000 / 30;
export const DAY_RATES = Object.freeze([10, 100, 300]);
export const DEFAULT_DAY_RATE = 100;
const boundedSeconds = value => Math.max(0, Math.min(LAST_SECOND, Number.isFinite(Number(value)) ? Number(value) : 0));

export function createPlaybackClock({
  seconds: initialSeconds = 0,
  rate: initialRate = DEFAULT_DAY_RATE,
  additionalRates = [],
  onFrame = () => {},
  onPlayingChange = () => {},
  requestFrame = callback => globalThis.requestAnimationFrame(callback),
  cancelFrame = handle => globalThis.cancelAnimationFrame(handle),
  now = () => globalThis.performance.now(),
  document: page = globalThis.document,
} = {}) {
  const rates = new Set([...DAY_RATES, ...additionalRates.filter(n => Number.isFinite(n) && n > 0)]);
  const validRate = value => rates.has(Number(value)) ? Number(value) : DEFAULT_DAY_RATE;
  let seconds = boundedSeconds(initialSeconds), rate = validRate(initialRate), playing = false;
  let frame = null, lastTick = 0, lastEmission = 0, pendingSeconds = 0, destroyed = false;

  function cancel() {
    if (frame !== null) cancelFrame(frame);
    frame = null;
  }
  function emit(deltaSeconds = 0, ended = false) {
    onFrame({ seconds, deltaSeconds, playing, ended });
  }
  function flush() {
    const deltaSeconds = Math.min(pendingSeconds, LAST_SECOND - seconds);
    pendingSeconds = 0;
    seconds += deltaSeconds;
    const ended = seconds >= LAST_SECOND;
    if (ended && playing) {
      playing = false;
      cancel();
      onPlayingChange(false);
    }
    emit(deltaSeconds, ended);
  }
  function tick(timestamp) {
    frame = null;
    if (!playing || destroyed) return;
    if (page?.hidden) { pause(); return; }
    // A background tab or stalled frame must never fast-forward a vehicle.
    const elapsedMs = Math.max(0, Math.min(100, timestamp - lastTick));
    lastTick = timestamp;
    pendingSeconds += elapsedMs * rate / 1000;
    if (timestamp - lastEmission >= FRAME_MS - 0.01 || seconds + pendingSeconds >= LAST_SECOND) {
      lastEmission = timestamp;
      flush();
    }
    if (playing && !destroyed) frame = requestFrame(tick);
  }
  function play() {
    if (playing || destroyed || page?.hidden || seconds >= LAST_SECOND) return;
    lastTick = lastEmission = now();
    pendingSeconds = 0;
    playing = true;
    onPlayingChange(true);
    emit();
    frame = requestFrame(tick);
  }
  function pause() {
    if (!playing || destroyed) return;
    cancel();
    // Deliver any already-integrated fraction before freezing the clock.
    if (pendingSeconds > 0) flush();
    if (!playing) return;
    playing = false;
    onPlayingChange(false);
    emit();
  }
  function seek(value) {
    if (destroyed) return;
    seconds = boundedSeconds(value);
    pendingSeconds = 0;
    lastTick = lastEmission = now();
    if (seconds >= LAST_SECOND && playing) {
      playing = false;
      cancel();
      onPlayingChange(false);
    }
    emit(0, seconds >= LAST_SECOND);
  }
  function setRate(value) {
    if (destroyed) return;
    // Accrued simulation time keeps its old rate; only future frames use the new one.
    if (pendingSeconds > 0) flush();
    rate = validRate(value);
  }
  const onVisibility = () => { if (page?.hidden) pause(); };
  page?.addEventListener?.('visibilitychange', onVisibility);
  return {
    get seconds() { return seconds; },
    get rate() { return rate; },
    get playing() { return playing; },
    play, pause, seek, setRate,
    destroy() {
      if (destroyed) return;
      cancel();
      destroyed = true;
      pendingSeconds = 0;
      playing = false;
      page?.removeEventListener?.('visibilitychange', onVisibility);
    },
  };
}
