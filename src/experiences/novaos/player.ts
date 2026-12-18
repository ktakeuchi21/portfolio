const frame = document.querySelector<HTMLElement>('#film')!;
const video = frame.querySelector('video')!;
const cover = frame.querySelector<HTMLButtonElement>('.cover')!;
const controls = frame.querySelector<HTMLElement>('.transport')!;
const playback = controls.querySelector<HTMLButtonElement>('.resume')!;
const audio = controls.querySelector<HTMLButtonElement>('.volume')!;
const expand = controls.querySelector<HTMLButtonElement>('.expand')!;
const seek = controls.querySelector('input')!;
const elapsed = controls.querySelector<HTMLElement>('.elapsed')!;

// Time is already adjusted in the MP4 and caption file. Keep the browser at its normal rate.
const clock = (seconds: number) => Math.floor(seconds/60) + ':' + String(Math.floor(seconds%60)).padStart(2,'0');
function sync() {
  playback.classList.toggle('playing', !video.paused);
  playback.setAttribute('aria-label', video.paused ? 'Play' : 'Pause');
  audio.classList.toggle('muted', video.muted);
  audio.setAttribute('aria-label', video.muted ? 'Unmute' : 'Mute');
  if (Number.isFinite(video.duration)) seek.max = String(video.duration);
  seek.value = String(video.currentTime);
  seek.setAttribute('aria-valuetext', clock(video.currentTime) + ' of ' + clock(Number(seek.max)));
  seek.style.setProperty('--progress', (video.currentTime/Number(seek.max))*100 + '%');
  elapsed.textContent = clock(video.currentTime);
  updateCue();
}

// Keep the portrait over the native player until it can actually display a frame.
function revealVideo() {
  if (cover.hidden || video.paused || video.seeking || video.readyState < video.HAVE_CURRENT_DATA) return;
  const focused = document.activeElement === cover;
  cover.removeAttribute('aria-busy');
  cover.hidden = true;
  controls.hidden = false;
  if (focused) {
    playback.focus({ preventScroll:true });
    frame.scrollIntoView({ block:'nearest' });
  }
}

video.addEventListener('playing', () => {
  if (cover.hidden) return;
  if (typeof video.requestVideoFrameCallback === 'function') {
    video.requestVideoFrameCallback(revealVideo);
  } else {
    // Give older browsers a paint cycle after playback starts.
    requestAnimationFrame(() => requestAnimationFrame(revealVideo));
  }
});

async function play() {
  try {
    await video.play();
  } catch {
    // Allow another user gesture if a browser declined the original play request.
    cover.removeAttribute('aria-busy');
    sync();
  }
}

function watch(at?: number) {
  if (at !== undefined) video.currentTime = at;
  if (!cover.hidden) cover.setAttribute('aria-busy', 'true');
  (cover.hidden ? playback : cover).focus({ preventScroll:true });
  frame.scrollIntoView({ block:'nearest' });
  play();
}
function toggle() {
  if (video.paused) play();
  else video.pause();
}
cover.addEventListener('click', () => watch(0));
video.addEventListener('click', () => { if (!video.controls) toggle(); });
playback.addEventListener('click', toggle);
audio.addEventListener('click', () => { video.muted = !video.muted; });
seek.addEventListener('input', () => { video.currentTime = seek.valueAsNumber; });
seek.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    video.currentTime = Math.min(Number(seek.max), Math.max(0, video.currentTime + (e.key === 'ArrowRight' ? 5 : -5)));
  }
});
for (const event of ['play','pause','loadedmetadata','volumechange','timeupdate','seeked']) {
  video.addEventListener(event, sync);
}
video.addEventListener('ended', () => {
  const focused = frame.contains(document.activeElement);
  controls.hidden = true;
  cover.hidden = false;
  if (focused) cover.focus({preventScroll:true});
});
video.addEventListener('error', () => {
  cover.removeAttribute('aria-busy');
  frame.querySelector<HTMLElement>('.playback-error')!.hidden = false;
});

// At phone sizes the embedded captions can be tiny. Show the same words in larger type.
const cue = frame.querySelector<HTMLElement>('.mobile-cue')!;
const track = video.querySelector('track')!.track;
function updateCue() {
  // A seek can land on the shared boundary of two adjacent WebVTT cues.
  const t = video.currentTime;
  const line = Array.from(track.cues ?? []).find(c => c.startTime <= t && c.endTime > t) as VTTCue | undefined;
  const text = line?.text ?? '';
  if (cue.textContent !== text) cue.textContent = text;
}
track.addEventListener('cuechange', updateCue);

// Fullscreen uses the browser's own player, including iPhone's native video view.
const ios = video as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
expand.hidden = !document.fullscreenEnabled && !ios.webkitEnterFullscreen;
expand.addEventListener('click', async () => {
  video.controls = true;
  try {
    if (document.fullscreenEnabled) await video.requestFullscreen();
    else ios.webkitEnterFullscreen?.();
  } catch { video.controls = false; }
});
document.addEventListener('fullscreenchange', () => { video.controls = document.fullscreenElement === video; });
video.addEventListener('webkitendfullscreen', () => { video.controls = false; });

document.querySelectorAll<HTMLAnchorElement>('[data-play]').forEach(link => {
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    // The main action resumes playback. Only chapter links supply a timestamp.
    watch(link.dataset.play ? Number(link.dataset.play) : undefined);
  });
});
video.controls = false;
cover.hidden = false;
// The native poster is only for visitors using the player without JavaScript.
video.removeAttribute('poster');
sync();
