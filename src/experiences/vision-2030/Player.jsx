import React, { useRef, useEffect, useLayoutEffect, useState } from 'react'
import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  VolumeX,
  Volume2,
  X,
  RotateCcw,
  MousePointer2,
} from 'lucide-react'
import { useStudy } from './ui'
import { tours } from './tours'
import { timings } from './timings'
import { captions } from './captions'
import { currentCue } from './cues'
const tracks = import.meta.glob('./audio/*.mp3', {
  import: 'default',
  eager: true,
  query: '?url',
})
// Keep the timeline on the mastered 1× cut, whatever speed the viewer selects.
const baseRate = 1.1
const playbackSpeeds = [1, 1.25, 1.5]
function applySpeed(audio, speed) {
  audio.defaultPlaybackRate = baseRate * speed
  audio.playbackRate = audio.defaultPlaybackRate
}
const stamp = (seconds) => {
  const t = Math.round(seconds / baseRate)
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')
}
export const duration = (i) => stamp(timings[i].at(-1))
const which = (times, t) =>
  Math.max(
    0,
    times.findLastIndex((v) => v <= t),
  )
export function usePlayback() {
  const audio = useRef(null),
    [speed, setSpeed] = useState(1),
    [tour, set] = useState(null)
  function exit() {
    audio.current?.pause()
    set(null)
  }
  function run(a) {
    a.play().catch((e) => {
      if (e.name !== 'AbortError') set((v) => v && { ...v, playing: false, error: true })
    })
  }
  function launch(id) {
    const a = audio.current
    a.pause()
    a.src = tracks['./audio/tour' + id + '.mp3']
    applySpeed(a, speed)
    a.preservesPitch = true
    a.muted = false
    set({ id, time: 0, playing: true, muted: false })
    run(a)
  }
  function changeSpeed(next) {
    applySpeed(audio.current, next)
    setSpeed(next)
  }
  function seek(time, play = tour.playing) {
    const a = audio.current
    a.currentTime = time
    set((v) => ({ ...v, time, playing: play, ended: false, error: false }))
    if (play) run(a)
    else a.pause()
  }
  function toggle() {
    if (tour.ended) seek(0, true)
    else if (tour.playing) {
      audio.current.pause()
      set((v) => v && { ...v, playing: false })
    } else {
      set((v) => ({ ...v, playing: true, error: false }))
      run(audio.current)
    }
  }
  function mute() {
    audio.current.muted = !tour.muted
    set((v) => ({ ...v, muted: !v.muted }))
  }
  useEffect(() => {
    if (!tour?.playing) return
    let frame,
      prev = -100
    function loop(ms) {
      const a = audio.current
      if (!a) return
      if (a.ended) {
        set((v) => v && { ...v, ended: true, playing: false, time: a.currentTime })
        return
      }
      if (ms - prev > 65) {
        const time = a.currentTime
        set((v) => v && { ...v, time })
        prev = ms
      }
      frame = requestAnimationFrame(loop)
    }
    const vis = () => {
      if (document.hidden) {
        audio.current.pause()
        set((v) => v && { ...v, playing: false })
      }
    }
    document.addEventListener('visibilitychange', vis)
    frame = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [tour?.id, tour?.playing])
  if (!tour) return { tour, audio, launch, exit }
  const markers = timings[tour.id],
    i = Math.min(markers.length - 2, which(markers, tour.time))
  const progress = Math.max(
    0,
    Math.min(1, (tour.time - markers[i]) / (markers[i + 1] - markers[i])),
  )
  const step = (n) => seek(markers[Math.max(0, Math.min(markers.length - 2, n))], true)
  return {
    tour: { ...tour, i, chapter: tours[tour.id][2][i] },
    launch,
    exit,
    audio,
    progress,
    speed,
    changeSpeed,
    seek,
    step,
    toggle,
    mute,
  }
}
export function Picker() {
  const { start } = useStudy()
  return (
    <>
      <div className="picker">
        {tours.map(([title, summary], i) => (
          <button key={title} onClick={() => start(i)}>
            <span className="round">
              <Play fill="currentColor" size={17} />
            </span>
            <span>
              <b>{title}</b>
              <small>{summary}</small>
            </span>
            <time>{duration(i)}</time>
          </button>
        ))}
      </div>
      <small>
        Voiceover created with Kai Takeuchi’s ElevenLabs voice. Captions are included.
      </small>
    </>
  )
}
const focusStops = {
  vision: ['.vision svg', '.intro h1'],
  network: ['[data-node="path"]', '[data-node="nurse"]', '[data-node="access"]'],
  inspector: ['.inspector h2', '.inspector .block'],
  journey: ['.stages a[aria-current]', '.pairs>div:nth-child(2)'],
  perspective: ['.perspective h2', '.perspective .block'],
  example: [
    '.events li:first-child',
    '.events li:nth-child(2)',
    '.events li:last-child',
    '.example .question',
  ],
  barriers: ['.risk-detail h2', '.risk-stakes', '.risk-example'],
  growthMap: ['.goal-choice', '.cap-rail', '.goal-story h2'],
  priorities: ['.decision-copy h2', '.decision-choice'],
  model: ['.growth-model h2', '.model-change'],
  orchestration: ['.handoff h2', '.handoff-flow li', '.handoff-signal'],
  assistant: ['.record', '.draft h2', '.draft .block'],
  reuse: ['.reusePanel h2', '.branches section:last-child'],
  measures: [
    '.impact article:nth-child(1) h2',
    '.impact article:nth-child(2) h2',
    '.impact article:nth-child(3) h2',
  ],
  outlook: ['.outlook h2', '.outlook-measures'],
  close: ['.close h2', '.close a'],
  screens: [
    '.screen img',
    '.gallery nav a:nth-child(3)',
    '.gallery nav a:nth-child(4)',
    '.gallery nav a:nth-child(5)',
  ],
  tech: ['.entry h2', '.entry .block'],
}
function Guide({ dock }) {
  const { tour, progress } = useStudy()
  const name = tour.chapter[1],
    ring = useRef(),
    cursor = useRef(),
    pulse = useRef(),
    idx = tour.i
  let selectors = focusStops[name] || []
  if (name === 'assistant' && tour.chapter[0].endsWith('safety'))
    selectors = ['.flagged', '.caution h2', '.caution .block']
  if (name === 'assistant' && tour.chapter[0].endsWith('draft'))
    selectors = ['.record', '.record:nth-child(3)', '.typed', '.sourcesline']
  if (name === 'reuse' && tour.chapter[0].includes('future'))
    selectors = ['.reusePanel h2', '.newbranch', '.reusePanel .question']
  const k = Math.min(selectors.length - 1, Math.floor(progress * selectors.length))
  const cue = currentCue(tour)
  const sel = cue?.target ?? selectors[k]
  const precise = !!cue
  useLayoutEffect(() => {
    const whole = document.querySelector('[data-focus="' + name + '"]')
    if (!whole || !dock.current) return
    const target = document.querySelector(sel) || whole
    let frame
    function place(move = false) {
      const top = document.querySelector('.mast').getBoundingClientRect().bottom + 15
      const bot = dock.current.getBoundingClientRect().top - 17
      const wrap = whole.getBoundingClientRect(),
        box = target.getBoundingClientRect()
      const obj = !precise && wrap.height <= bot - top && whole.contains(target) ? wrap : box
      if (move && obj.bottom + window.scrollY <= bot && window.scrollY > 0)
        window.scrollTo({ top: 0, behavior: 'instant' })
      else if (move && (obj.bottom > bot || obj.top < top)) {
        const delta = obj.top - top - Math.max(0, (bot - top - obj.height) * 0.35)
        window.scrollBy({ top: delta, behavior: 'instant' })
      }
      const b = target.getBoundingClientRect(),
        rect = whole.getBoundingClientRect()
      const small =
        precise ||
        !whole.contains(target) ||
        ((rect.height > bot - top || rect.width > innerWidth * 0.65) && target !== whole)
      const r = small ? b : rect
      const left = Math.max(6, r.left - 7),
        y = Math.max(top - 8, r.top - 7),
        right = Math.min(innerWidth - 6, r.right + 7),
        bottom = Math.min(bot + 7, r.bottom + 7)
      const x = Math.min(
          innerWidth - 35,
          Math.max(
            14,
            precise && !['.screen img', '.rail'].includes(sel)
              ? b.right - 6
              : b.left + b.width * (name === 'vision' ? 0.71 : 0.81),
          ),
        ),
        py = Math.max(
          top,
          Math.min(
            bot - 16,
            b.top + b.height * (precise ? 0.86 : name === 'vision' ? 0.38 : 0.65),
          ),
        )
      Object.assign(ring.current.style, {
        width: right - left + 'px',
        height: Math.max(0, bottom - y) + 'px',
        transform: 'translate(' + left + 'px,' + y + 'px)',
        opacity: bottom > y ? 1 : 0,
      })
      cursor.current.style.transform = 'translate(' + x + 'px,' + py + 'px)'
    }
    place(true)
    const reposition = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => place())
    }
    const ro = new ResizeObserver(() => place(true))
    ro.observe(dock.current)
    ro.observe(whole)
    if (precise) ro.observe(target)
    window.addEventListener('scroll', reposition, true)
    window.addEventListener('resize', reposition)
    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      window.removeEventListener('scroll', reposition, true)
      window.removeEventListener('resize', reposition)
    }
  }, [
    name,
    idx,
    sel,
    precise,
    cue?.image,
    cue?.barrier,
    cue?.goal,
    cue?.priority,
    cue?.startRate,
  ])
  return (
    <div aria-hidden="true" className="guide">
      <div className="halo" ref={ring} />
      <div className="pointer" ref={cursor}>
        <span key={idx + '.' + (cue?.image || sel)} />
        <MousePointer2 fill="#062936" stroke="white" size={31} />
      </div>
    </div>
  )
}
export function Player() {
  const { tour, exit, step, toggle, mute, seek, speed, changeSpeed } = useStudy()
  const { id, i, muted, playing, ended, time, error } = tour
  const markers = timings[id],
    max = markers.at(-1),
    dock = useRef()
  const caption =
    captions[id][
      which(
        captions[id].map((c) => c[0]),
        time,
      )
    ][1]
  useEffect(() => {
    const key = (e) => {
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        exit()
        return
      }
      if (e.target.closest('button,a,input,select,textarea')) return
      if (e.key === ' ') {
        e.preventDefault()
        toggle()
      }
      if (e.key === 'ArrowLeft') step(i - 1)
      if (e.key === 'ArrowRight') step(i + 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <>
      <aside className="dock" ref={dock} aria-label="Tour controls">
        <input
          type="range"
          step=".01"
          min="0"
          max={max}
          value={Math.min(time, max)}
          onChange={(e) => seek(+e.target.value)}
          aria-label="Tour position"
          aria-valuetext={stamp(time) + ' of ' + duration(id)}
          style={{ '--progress': (time / max) * 100 + '%' }}
        />
        <div className="controls">
          <button aria-label="Previous chapter" disabled={i === 0} onClick={() => step(i - 1)}>
            <SkipBack />
          </button>
          <button
            className="round"
            aria-label={ended ? 'Replay tour' : playing ? 'Pause tour' : 'Resume tour'}
            onClick={toggle}
          >
            {ended ? <RotateCcw /> : playing ? <Pause /> : <Play />}
          </button>
          <button
            aria-label="Next chapter"
            disabled={i === markers.length - 2}
            onClick={() => step(i + 1)}
          >
            <SkipForward />
          </button>
          <div className="chapter-picker">
            <select
              className="chapter-select"
              aria-label="Tour chapter"
              title={tour.chapter[2]}
              value={i}
              onChange={(e) => step(+e.target.value)}
            >
              {tours[id][2].map((r, n) => (
                <option key={n} value={n}>
                  {String(n + 1).padStart(2, '0')} / {r[2]}
                </option>
              ))}
            </select>
            <span className="chapter-position" aria-hidden="true">
              {i + 1} / {markers.length - 1}
            </span>
          </div>
          <time>
            {stamp(time)} / {duration(id)}
          </time>
          <select
            className="playback-speed"
            aria-label="Playback speed"
            title="Playback speed"
            value={speed}
            onChange={(e) => changeSpeed(Number(e.target.value))}
          >
            {playbackSpeeds.map((value) => (
              <option key={value} value={value}>
                {value}×
              </option>
            ))}
          </select>
          <button onClick={mute} aria-label={muted ? 'Unmute audio' : 'Mute audio'}>
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          <button onClick={exit} aria-label="Exit tour">
            <X />
          </button>
        </div>
        <p className="caption">
          {error
            ? 'Audio paused. Press play to resume or choose another chapter.'
            : ended
              ? 'Tour complete · ' + tours[id][0]
              : caption}
        </p>
      </aside>
      {!ended && <Guide dock={dock} />}
    </>
  )
}
