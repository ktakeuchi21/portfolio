import React, { useRef, useState, useEffect, useLayoutEffect } from 'react'
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  X,
  Volume2,
  VolumeX,
  RotateCcw,
  MousePointer2,
} from 'lucide-react'
import { useApp, pad, Select } from './ui'
import { script } from './script'
import durations from './durations'
const tracks = import.meta.glob('./audio/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
})
export const tours = [
  ['The full case', 'From one patient’s experience to my 90-day plan', 0, 11],
  ['When treatment starts', 'Patient app, Quick Start and reporting lag', 1, 5],
  ['One follow-up rule', 'Release checks, a missing signature and safety', 6, 8],
  ['When I’d expand', 'Staff time, insurance renewal and patient feedback', 9, 11],
]
const len = (a, b) => script.slice(a, b + 1).reduce((n, [k]) => n + durations[k], 0)
const time = (seconds) =>
  Math.floor(Math.round(seconds) / 60) + ':' + pad(Math.round(seconds) % 60)
export function TourPicker() {
  const { start } = useApp()
  return (
    <div className="picktour">
      {tours.map(([name, subtitle, a, b], i) => (
        <button key={i} onClick={() => start(i)}>
          <span className="play">
            <Play />
          </span>
          <span>
            <strong>{name}</strong>
            <small>{subtitle}</small>
          </span>
          <span>{time(len(a, b))}</span>
        </button>
      ))}
      <p className="muted">
        Narrated by Kai Takeuchi using his ElevenLabs voice. Follow the captions, mute the audio
        or jump to any chapter.
      </p>
    </div>
  )
}
export function Tour() {
  const { tour, setTour, stop } = useApp(),
    { index: i, playing, muted, series } = tour,
    [, , first, last] = tours[series],
    [cue, , target, title, line] = script[i]
  const [focus, setFocus] = useState(null)
  const guide = focus?.cue === cue ? focus.id : target
  const player = useRef(),
    pointer = useRef(),
    ring = useRef(),
    progress = useRef(),
    dock = useRef(),
    [silent, setSilent] = useState(false)
  function move(n) {
    setFocus(null)
    setTour((v) =>
      v ? { ...v, index: n, playing: true, finished: false, cue: script[n][0] } : null,
    )
  }
  function toggle() {
    if (tour.finished) move(first)
    else setTour((v) => ({ ...v, playing: !v.playing }))
  }
  function close() {
    stop()
  }
  useEffect(() => {
    const key = (e) => {
      if (e.target.closest('select,textarea,input,button,a')) return
      if (e.key === 'Escape') close()
      if (e.key === ' ') {
        e.preventDefault()
        toggle()
      }
      if (e.key === 'ArrowRight' && i < last) move(i + 1)
      if (e.key === 'ArrowLeft' && i > first) move(i - 1)
    }
    const vis = () => {
      if (document.hidden) setTour((v) => (v ? { ...v, playing: false } : null))
    }
    document.addEventListener('keydown', key)
    document.addEventListener('visibilitychange', vis)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', vis)
    }
  })
  useLayoutEffect(() => {
    const el = player.current
    el.src = tracks['./audio/' + cue + '.mp3']
    el.muted = muted
    el.currentTime = 0
    return () => el.pause()
  }, [i])
  useLayoutEffect(() => {
    const dest = document.querySelector('[data-guide="' + guide + '"]')
    if (!dest) return
    let frame
    function position() {
      const b = dest.getBoundingClientRect(),
        cap = Math.max(110, innerHeight - dock.current.offsetHeight - 58)
      const sx = Math.max(8, b.x - 6),
        sy = b.y - 6,
        w = Math.min(b.width + 12, innerWidth - sx - 8),
        h = Math.min(b.height + 12, cap)
      if (!ring.current) return
      Object.assign(ring.current.style, {
        transform: 'translate(' + sx + 'px,' + sy + 'px)',
        width: w + 'px',
        height: h + 'px',
        opacity: 1,
      })
      pointer.current.style.transform =
        'translate(' +
        (sx + Math.min(w * 0.74, w - 12)) +
        'px,' +
        (sy + Math.min(h * 0.64, 113)) +
        'px)'
    }
    function scroll() {
      const b = dest.getBoundingClientRect(),
        room = innerHeight - dock.current.offsetHeight - 38
      if (b.bottom > room || b.top < 10) {
        let top =
          b.height > room - 42
            ? scrollY + b.top - 22
            : b.top < 10
              ? scrollY + b.top - 50
              : scrollY + b.bottom - room + 18
        window.scrollTo({ top: Math.max(0, top), behavior: 'instant' })
      }
      position()
    }
    frame = requestAnimationFrame(() => {
      scroll()
      frame = requestAnimationFrame(scroll)
    })
    const ro = new ResizeObserver(() => position())
    ro.observe(dest)
    window.addEventListener('resize', scroll)
    window.addEventListener('scroll', position, true)
    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      window.removeEventListener('resize', scroll)
      window.removeEventListener('scroll', position, true)
    }
  }, [i, guide])
  useEffect(() => {
    player.current.muted = muted
  }, [muted])
  const state = useRef({ step: -1, time: 0 })
  useEffect(() => {
    const a = player.current
    if (state.current.step !== i) {
      state.current = { step: i, time: 0, triggers: new Set() }
    }
    let fallback = false,
      done = false,
      raf,
      prev = performance.now(),
      t = state.current.time
    const end = () => {
      if (done) return
      done = true
      if (i === last) {
        setTour((v) => (v ? { ...v, playing: false, finished: true } : null))
      } else move(i + 1)
    }
    if (playing) {
      a.play()
        .then(() => setSilent(false))
        .catch((e) => {
          if (!done && e.name !== 'AbortError') {
            fallback = true
            setSilent(true)
          }
        })
    } else a.pause()
    const tick = (now) => {
      if (done) return
      t = fallback ? t + (now - prev) / 1000 : a.currentTime
      prev = now
      state.current.time = t
      const part = Math.min(t / durations[cue], 1)
      function point(at, id, action) {
        if (t >= at && !state.current.triggers.has(at)) {
          state.current.triggers.add(at)
          if (id) setFocus({ cue, id })
          if (action) document.querySelector(action)?.click()
        }
      }
      if (cue === 'app') {
        point(2, 'app-screen')
        point(3.1, null, '.slidebuttons button:nth-child(3)')
      }
      if (cue === 'path' && innerWidth < 1051) point(3.5, 'asset-read')
      if (cue === 'seen') point(4.6, 'journey-status')
      if (cue === 'route') {
        point(1.45, 'run-checks')
        point(2.7, null, '[data-guide="run-checks"]')
        point(3.0, 'check-results')
      }
      if (cue === 'note') {
        point(5.6, 'case-draft')
        point(8.2, 'accept-draft')
        point(9.1, null, '[data-guide="accept-draft"]')
      }
      if (cue === 'gate') {
        point(2.45, 'case-fewer', '[data-guide="case-fewer"]')
        point(3.35, 'comparison')
        point(6.5, 'verdict')
      }
      if (cue === 'value') point(5, 'range-review')
      if (progress.current)
        progress.current.style.width = (100 * (i - first + part)) / (last - first + 1) + '%'
      if ((fallback && part >= 1) || a.ended) {
        end()
        return
      }
      if (playing) raf = requestAnimationFrame(tick)
    }
    if (playing) raf = requestAnimationFrame(tick)
    return () => {
      done = true
      cancelAnimationFrame(raf)
      a.pause()
    }
  }, [i, playing])
  return (
    <>
      <audio preload="auto" ref={player} />
      <div className="tourring" ref={ring} />
      <div className="guidecursor" ref={pointer}>
        <div key={i + guide} className="clickpoint">
          <MousePointer2 size={33} fill="#002e31" stroke="white" strokeWidth="1.6" />
        </div>
      </div>
      <aside ref={dock} className="dock" aria-label="Tour controls">
        <div className="tourprogress">
          <i ref={progress} />
        </div>
        <div className="dockinside">
          <div className="transcript">
            <strong>
              {tour.finished
                ? 'Tour complete'
                : pad(i - first + 1) + ' / ' + pad(last - first + 1) + '　' + title}
            </strong>
            <p>
              {tour.finished ? 'Explore the case at your own pace, or replay this tour.' : line}
            </p>
          </div>
          <div className="tourbuttons">
            <button
              aria-label="Previous chapter"
              disabled={i === first}
              onClick={() => move(i - 1)}
            >
              <SkipBack />
            </button>
            <button
              className="play"
              aria-label={
                tour.finished ? 'Replay tour' : playing ? 'Pause tour' : 'Resume tour'
              }
              onClick={toggle}
            >
              {tour.finished ? <RotateCcw /> : playing ? <Pause /> : <Play />}
            </button>
            <button aria-label="Next chapter" disabled={i === last} onClick={() => move(i + 1)}>
              <SkipForward />
            </button>
            <button
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              onClick={() => setTour((v) => ({ ...v, muted: !v.muted }))}
            >
              {muted || silent ? <VolumeX /> : <Volume2 />}
            </button>
            <Select
              label="Tour chapter"
              value={i}
              set={(v) => move(+v)}
              options={script.slice(first, last + 1).map((s, n) => [n + first, s[3]])}
            />
            <button aria-label="Exit tour" onClick={close}>
              <X />
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
