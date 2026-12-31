// Keep the film off the network until requested. Chapter links always
// link directly to the controls demonstrated in each scene.
const filmDuration = 142;
const chapters = [
  [0, 'Kapolei', 'case-study.html#story'],
  [27, 'Oʻahu today', './'],
  [46, 'Design & compare', 'transit.html#compare'],
  [87, 'Station atlas', 'stations.html?station=makaha&view=3d'],
  [101, 'Town hall', 'town-hall.html#mei'],
  [111, 'Case study', 'case-study.html#return'],
];
// The narration has six chapters. Some on-screen examples switch
// workspaces within a chapter, so the action link follows the recording.
const scenes = [
  [61.10, 63.83, 'Roads', 'transit.html#roads'],
  [63.83, 79.60, 'Routes', 'transit.html#transit'],
  [82.04, 87, 'Growth', 'transit.html#growth'],
  [87, 89.32, 'Station atlas', 'stations.html?station=makaha&view=aerial'],
  [95.25, 98.55, 'Ride along', 'transit.html?station=makaha#ride'],
  [98.55, 101, 'Ferry', 'transit.html#ferry'],
  [101, 102.68, 'Town hall', 'town-hall.html#luis'],
  [107.03, 111, 'Town hall', 'town-hall.html#ana'],
  [111, 121.45, 'Case study', 'case-study.html#story'],
  [130.23, 133.05, 'Impact', 'transit.html#impact'],
  [133.05, filmDuration, 'Oʻahu today', './'],
];
const stamp = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
const launch = document.querySelector('.demo-trigger');
if (launch) {
  if (location.protocol === 'file:' || window.frameElement?.dataset.walkPage) launch.hidden = true;
  else setupDemo();
}

function setupDemo() {
  const defaultRate = 1.1;
  const media = (file) => 'demo/' + file + '?v=kai-26';
  const movie = document.createElement('dialog');
  movie.id = 'flow-demo';
  movie.setAttribute('aria-labelledby', 'film-title');
  movie.innerHTML = `<header><h2 id="film-title">Oʻahu Flow Lab · Walkthrough</h2><button type="button" aria-label="Close demo">×</button></header>
 <div class="film-stage">
  <video playsinline preload="none" aria-label="A two-minute narrated tour of Oʻahu Flow Lab"></video>
  <p class="film-caption" aria-hidden="true" hidden></p>
  <div class="film-controls">
   <button type="button" class="film-play" aria-label="Play demo">
    <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3l15 9-15 9Z"/></svg>
   </button>
   <button type="button" class="film-mute" aria-label="Mute narration" title="Mute narration">
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
     <path d="M3 9h4l5-4v14l-5-4H3z"/>
     <path class="film-sound" d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>
    </svg>
   </button>
   <span class="film-time">0:00 / ${stamp(filmDuration)}</span>
   <input class="film-position" type="range" aria-label="Video position" min="0" max="${filmDuration}" value="0" step="1">
   <select class="film-rate" aria-label="Video speed">${[0.5, 0.75, 1, defaultRate, 1.25, 1.5, 2].map((speed) => `<option value="${speed}" ${speed === defaultRate ? 'selected' : ''}>${speed}×</option>`).join('')}</select>
   <button type="button" class="film-expand" aria-label="Enter full screen">
    <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2.2" aria-hidden="true"><path d="M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6"/></svg>
   </button>
  </div>
 </div>
 <p class="film-issue" role="alert" hidden>Video unavailable. <a href="${media('oahu-flow-lab.mp4')}" download>Download the video</a> or read the transcript below.</p>
 <nav class="film-chapters" aria-label="Demo chapters">${chapters.map(([t, label]) => `<button type="button" data-time="${t}"><small>${stamp(t)}</small>${label}</button>`).join('')}</nav>
 <div class="film-links"><a class="film-visit"></a><small>Choose a chapter to jump ahead.</small></div>
 <details><summary>Transcript &amp; credits</summary><div class="film-text"></div><div class="film-credits"><p><strong>Opening map</strong><br><a href="https://files.hawaii.gov/dbedt/op/gis/data/coastline.pdf" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">USGS coastlines via Hawaiʻi Statewide GIS</a> · <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Mapzen Terrain Tiles on AWS</a> · <a href="https://www.arcgis.com/home/item.html?id=8119b5eb43ee429299a626e9100ccfe5" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Honolulu street centerlines</a></p>
  
  <p><strong>H-1 zipper lanes</strong><br>HDOT · <a href="https://hidot.hawaii.gov/wp-content/uploads/2019/06/2019-Honolulu-City-Council.pdf#page=14" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Morning traffic, slide 14</a>. One white arrow marks the regular lanes. Two mint arrows mark the zipper lanes.</p>
  <p><strong>CountryExpress! C</strong><br><a href="https://www.thebus.org/route/RouteDescription/RtC.html" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">TheBus service from Mākaha to Ala Moana</a>. <a href="https://www.youtube.com/watch?v=pdokwkFyBso" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Watch a Route C ride to Mākaha</a> by Oahu Transit &amp; Aviation.</p>
  <p><strong>Honolulu rail at Āhua Station</strong><br><a href="https://commons.wikimedia.org/wiki/File:Skyline_(06)_Arriving_at_Ahua_Station_westbound_2025-11-24.jpg" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Westbound train 06</a> by Musashi1600 via Wikimedia Commons, November 2025. Cropped and reframed with a slow camera move. <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Photo license</a></p>
  <p><strong>Honolulu photography</strong><br>Daniel Ramirez via Wikimedia Commons · <a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Photo license</a><br><a href="https://commons.wikimedia.org/wiki/File:Traffic_on_Ala_Moana_(14904474548).jpg" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Ala Moana (2014)</a> and <a href="https://commons.wikimedia.org/wiki/File:Traffic_on_King_Street_(18601409139).jpg" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">King Street (2015)</a>. Cropped and panned.</p>
  <p><strong>Train and monorail footage in Japan</strong><br>Nesnad via Wikimedia Commons · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Video license</a><br><a href="https://commons.wikimedia.org/wiki/File:Chuo%E2%80%93Sbu_Line_train_-_Chiyodaku_-_2021_5_30.webm" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Chūō–Sōbu Line</a> · <a href="https://commons.wikimedia.org/wiki/File:Tokyo_Metro_Tozai_Line_train_pulling_into_Waseda_Station_2015_3_25.webm" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Waseda Station</a> · <a href="https://commons.wikimedia.org/wiki/File:Okinawa_Urban_Monorail_2012_12_29.webm" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Okinawa Urban Monorail</a>. Silent excerpts, cropped and captioned.</p>
  <p><strong>Tokyo street scenes</strong><br><a href="https://commons.wikimedia.org/wiki/File:Tokyo_Shibuya_Crossing_Scramble_%26_Shibuya_109_Roads_View_-_4K_Japan_Travel.webm" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Hachikō Bus and Shibuya Crossing</a> by Japan Travel Rec via Wikimedia Commons · <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Video license</a>. Two silent excerpts, cropped and paired. The bus footage plays in slow motion.</p>
  <p><strong>Waseda departures toward Nakano</strong><br><a href="https://www.navitime.co.jp/diagram/depArrTimeList?arrival=00002616&amp;date=2026-11-16&amp;departure=00005357&amp;hour=8&amp;line=00000771&amp;updown=0" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">NAVITIME weekday schedule, November 16, 2026</a></p>
 </div></details>`;
  document.body.append(movie);
  const find = (q) => movie.querySelector(q);
  const player = find('video'),
    stage = find('.film-stage'),
    play = find('.film-play'),
    mute = find('.film-mute'),
    expand = find('.film-expand');
  const clock = find('.film-time'),
    position = find('.film-position'),
    rate = find('.film-rate'),
    visit = find('.film-visit');
  const chapterButtons = [...movie.querySelectorAll('[data-time]')];
  const help = find('.film-links small'),
    helpText = help.textContent;
  let active = -1,
    pausedControl,
    requestedTime,
    preparing,
    resumeAfterSeek = false;

  function display() {
    const time = requestedTime ?? player.currentTime;
    const duration = Number.isFinite(player.duration) ? player.duration : filmDuration;
    clock.textContent = stamp(time) + ' / ' + stamp(duration);
    position.max = Math.ceil(duration);
    position.value = Math.floor(time);
    position.style.setProperty('--progress', (100 * time) / duration + '%');
    position.setAttribute('aria-valuetext', stamp(time) + ' of ' + stamp(duration));
    const chapter = chapters.findLastIndex(([t]) => t <= time);
    if (chapter < 0) return;
    if (chapter !== active) {
      active = chapter;
      chapterButtons.forEach((b, i) => b.setAttribute('aria-current', String(i === active)));
    }
    const scene = scenes.find(([start, end]) => time >= start && (time < end || end === filmDuration));
    const href = scene?.[3] ?? chapters[active][2];
    if (visit.getAttribute('href') === href) return;
    visit.href = href;
    const label = scene?.[2] ?? chapters[active][1];
    visit.textContent = active === 0 ? 'Read why I built it →' : 'Open ' + label + ' →';
  }
  function playState() {
    play.setAttribute('aria-label', player.paused ? 'Play demo' : 'Pause demo');
    find('.film-play path').setAttribute(
      'd',
      player.paused ? 'M6 3l15 9-15 9Z' : 'M5 4h5v16H5zm9 0h5v16h-5z',
    );
  }
  function soundState() {
    const silent = player.muted || player.volume === 0;
    mute.title = silent ? 'Unmute narration' : 'Mute narration';
    mute.setAttribute('aria-label', mute.title);
    find('.film-sound').setAttribute(
      'd',
      silent ? 'M16 9l6 6m0-6-6 6' : 'M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
    );
  }
  function unavailable() {
    find('.film-issue').hidden = false;
  }
  function readTranscript() {
    fetch(media('transcript.txt'))
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then((script) => {
        for (const section of script.trim().split(/\n\n+/)) {
          const [title, ...lines] = section.split('\n');
          const p = document.createElement('p'),
            strong = document.createElement('strong');
          strong.textContent = title;
          p.append(strong, document.createElement('br'), lines.join(' '));
          find('.film-text').append(p);
        }
      })
      .catch(() => {
        find('.film-text').textContent = 'The transcript is unavailable.';
      });
  }
  function loadFilm() {
    player.poster = media('poster.jpg');
    player.src = media('oahu-flow-lab.mp4');
    // Mirror the on-screen text below the video at phone sizes.
    const track = document.createElement('track'),
      caption = find('.film-caption');
    track.kind = 'metadata';
    track.label = 'English';
    track.srclang = 'en';
    track.src = media('english.vtt');
    player.append(track);
    track.track.mode = 'hidden';
    track.track.addEventListener('cuechange', () => {
      caption.textContent = track.track.activeCues?.[0]?.text || '';
      caption.hidden = !caption.textContent;
    });
    readTranscript();
  }
  function resume() {
    player.play().catch((error) => {
      // When autoplay is unavailable, the play button remains usable.
      if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') unavailable();
      playState();
    });
  }
  // Some local preview hosts do not support HTTP range requests. Fetch a
  // seekable copy only when such a server ignores a request to jump.
  function prepareCopy() {
    if (preparing) return;
    help.textContent = 'Loading this chapter…';
    preparing = fetch(player.currentSrc || player.src)
      .then((response) => {
        if (!response.ok) throw Error('Video unavailable');
        return response.blob();
      })
      .then((blob) => {
        // Replacing the source resets playback. Wait for the requested
        // chapter to be ready before resuming the local copy.
        resumeAfterSeek = movie.open && !player.paused;
        player.src = URL.createObjectURL(blob);
        player.preload = 'auto';
        player.load();
      })
      .catch(() => {
        preparing = null;
        requestedTime = undefined;
        unavailable();
      })
      .finally(() => {
        help.textContent = helpText;
      });
  }
  function seek() {
    // Rapid scrubbing can momentarily leave only metadata available. A new
    // input must supersede the previous seek even before its frame decodes.
    if (requestedTime === undefined || player.readyState < 1) return;
    if (player.readyState < 2 && !player.seekable.length && !player.src.startsWith('blob:')) return;
    if (
      requestedTime > 0 &&
      !player.src.startsWith('blob:') &&
      (!player.seekable.length || !player.seekable.end(player.seekable.length - 1))
    ) {
      prepareCopy();
      return;
    }
    player.currentTime = requestedTime;
    requestedTime = undefined;
    display();
  }
  function toggle() {
    resumeAfterSeek = false;
    if (player.paused) resume();
    else player.pause();
  }
  player.addEventListener('timeupdate', display);
  player.addEventListener('loadeddata', seek);
  player.addEventListener('canplay', seek);
  player.addEventListener('seeked', () => {
    seek();
    if (player.seeking || !resumeAfterSeek) return;
    resumeAfterSeek = false;
    if (movie.open && player.paused) resume();
  });
  player.addEventListener('error', unavailable);
  player.addEventListener('play', playState);
  player.addEventListener('pause', playState);
  player.addEventListener('click', toggle);
  play.onclick = toggle;
  player.addEventListener('volumechange', soundState);
  mute.onclick = () => {
    const silent = player.muted || player.volume === 0;
    if (player.volume === 0) player.volume = 1;
    player.muted = !silent;
  };
  soundState();
  function applySpeed() {
    // Preserve the selected rate when a chapter jump reloads the media.
    player.defaultPlaybackRate = Number(rate.value);
    player.playbackRate = player.defaultPlaybackRate;
  }
  player.preservesPitch = true;
  rate.addEventListener('change', applySpeed);
  applySpeed();
  position.oninput = () => {
    // An exact cut can still select the previous caption when paused.
    const time = Number(position.value);
    requestedTime = time > 0 && time < filmDuration ? time + 0.001 : time;
    display();
    seek();
  };
  for (const button of chapterButtons)
    button.onclick = () => {
      // Land just inside the first cue so rounding on a source reload
      // cannot leave the previous chapter's caption visible.
      const start = Number(button.dataset.time);
      requestedTime = start ? start + 0.001 : 0;
      movie.scrollTop = 0;
      resume();
      display();
      seek();
    };
  if (document.fullscreenEnabled && stage.requestFullscreen) {
    expand.onclick = async () => {
      try {
        if (document.fullscreenElement === stage) await document.exitFullscreen();
        else await stage.requestFullscreen();
      } catch {
        expand.hidden = true;
      }
    };
    document.addEventListener('fullscreenchange', () => {
      const full = document.fullscreenElement === stage;
      expand.setAttribute('aria-label', full ? 'Exit full screen' : 'Enter full screen');
      find('.film-expand path').setAttribute(
        'd',
        full ? 'M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6' : 'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
      );
    });
  } else if (player.webkitEnterFullscreen) expand.onclick = () => player.webkitEnterFullscreen();
  else expand.hidden = true;
  // Enable the control only once the dialog and its handlers are ready.
  launch.disabled = false;
  launch.addEventListener('click', () => {
    if (!player.hasAttribute('src')) loadFilm();
    pausedControl = document.querySelector(
      '#play-button[aria-pressed=true],#play-day[aria-pressed=true],#toggle[aria-label="Pause simulation"]',
    );
    pausedControl?.click();
    movie.showModal();
    movie.scrollTop = 0;
    if (player.ended) player.currentTime = 0;
    if (requestedTime !== undefined) seek();
    display();
    resume();
  });
  find('header button').onclick = () => movie.close();
  movie.addEventListener('click', (e) => {
    if (e.target !== movie) return;
    const rect = movie.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
      movie.close();
  });
  movie.addEventListener('close', () => {
    resumeAfterSeek = false;
    player.pause();
    if (
      pausedControl?.isConnected &&
      pausedControl.matches('[aria-pressed=false],[aria-label="Play simulation"]')
    )
      pausedControl.click();
    pausedControl = null;
    launch.focus({ preventScroll: true });
  });
}
