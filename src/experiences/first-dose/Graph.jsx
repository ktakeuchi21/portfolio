import React, { useRef, useState, useEffect } from 'react'
import { Plus, Minus, Maximize, ArrowLeft, ArrowRight } from 'lucide-react'
const styleNames = ['Verified', 'Inferred', 'Unknown']
export function Legend({ labels = styleNames }) {
  return (
    <div className="legend">
      {labels.map((v, i) => (
        <span key={v}>
          <i className={'l' + i} />
          {v}
        </span>
      ))}
    </div>
  )
}
export function Graph({
  cols,
  nodes,
  captions,
  footer,
  edges,
  selected,
  onSelect,
  filter = 'All',
  label,
  route = false,
}) {
  const [zoom, z] = useState(1),
    r = useRef(),
    drag = useRef(null),
    [fit, setFit] = useState(900)
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setFit(e.contentRect.width))
    ro.observe(r.current)
    return () => ro.disconnect()
  }, [])
  const small = fit < 600,
    baseWidth = captions
      ? small
        ? Math.max(fit * 2, 580)
        : fit
      : small
        ? Math.max(fit * 2, 616)
        : Math.max(fit, 760),
    width = baseWidth * zoom,
    layoutHeight = Math.max(width * 0.5, 444 * zoom),
    height = footer ? layoutHeight * 0.93 : layoutHeight
  const coords = Object.fromEntries(
    nodes.map(([id, , , col, pos]) => [
      id,
      [width * (0.128 + 0.248 * col), (layoutHeight * pos) / 100],
    ]),
  )
  const active = new Set(
    edges
      .filter(([, , f = 0]) => filter === 'All' || styleNames[f] === filter)
      .flatMap(([a, b]) => [a, b]),
  )
  function adjust(v) {
    const el = r.current
    let cx = (el.scrollLeft + el.clientWidth / 2) / zoom,
      cy = (el.scrollTop + el.clientHeight / 2) / zoom
    z(v)
    requestAnimationFrame(() => {
      el.scrollLeft = cx * v - el.clientWidth / 2
      el.scrollTop = cy * v - el.clientHeight / 2
    })
  }
  function focus(id) {
    const el = r.current
    if (!el || !coords[id]) return
    let [x, y] = coords[id]
    if (small && zoom === 1) {
      el.scrollLeft = x > width / 2 ? width - fit : 0
      return
    }
    if (
      x < el.scrollLeft + width * 0.1 ||
      x > el.scrollLeft + fit - width * 0.1 ||
      y < el.scrollTop + 45 ||
      y > el.scrollTop + el.clientHeight - 45
    )
      el.scrollTo({ left: x - fit / 2, top: y - el.clientHeight / 2, behavior: 'instant' })
  }
  useEffect(() => {
    focus(selected)
  }, [selected, fit])
  return (
    <div className={footer ? 'boardbox labeledmap' : 'boardbox'}>
      <div
        className="board"
        ref={r}
        role="region"
        aria-label={label}
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.target.closest('button') || e.pointerType === 'touch') return
          drag.current = [e.clientX, e.clientY, r.current.scrollLeft, r.current.scrollTop]
          r.current.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          const [x, y, l, t] = drag.current
          r.current.scrollLeft = l + x - e.clientX
          r.current.scrollTop = t + y - e.clientY
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onPointerUp={() => (drag.current = null)}
      >
        <div
          style={{ width, height, '--scale': zoom }}
          className={'boardcanvas' + (captions && baseWidth < 800 ? ' compactnodes' : '')}
        >
          {cols.map((n, i) => (
            <b key={n} className="coltag" style={{ left: 12.8 + 24.8 * i + '%' }}>
              {n}
            </b>
          ))}
          <svg width={width} height={height} aria-hidden="true">
            {edges.map(([a, b, state = 0], i) => {
              const [ax, ay] = coords[a],
                [bx, by] = coords[b],
                x = ax + width * 0.097,
                y = bx - width * 0.097,
                m = (y - x) * 0.6,
                d =
                  ax === bx
                    ? 'M' +
                      ax +
                      ' ' +
                      (ay + height * 0.08) +
                      ' L' +
                      bx +
                      ' ' +
                      (by - height * 0.08)
                    : 'M' +
                      x +
                      ' ' +
                      ay +
                      ' C' +
                      (x + m) +
                      ' ' +
                      ay +
                      ' ' +
                      (y - m) +
                      ' ' +
                      by +
                      ' ' +
                      y +
                      ' ' +
                      by
              return (
                <g
                  key={i}
                  className={
                    'edge e' +
                    state +
                    (filter !== 'All' && filter !== styleNames[state] ? ' off' : '')
                  }
                >
                  <path d={d} />
                  {route && state === 0 && (
                    <circle r="3.7" fill="var(--teal)" stroke="none">
                      <animateMotion
                        path={d}
                        dur={2.4 + i * 0.02 + 's'}
                        repeatCount="indefinite"
                      />
                    </circle>
                  )}
                  {ax !== bx && (
                    <>
                      <circle cx={x} cy={ay} r="4" />
                      <circle cx={y} cy={by} r="4" />
                    </>
                  )}
                </g>
              )
            })}
          </svg>
          {nodes.map(([id, t, Icon, , , status]) => (
            <button
              key={id}
              data-node={id}
              data-guide={'node-' + id}
              onClick={() => onSelect(id)}
              aria-pressed={selected === id}
              className={'node ' + (active.has(id) ? '' : 'mutednode ') + (status || '')}
              style={{ left: coords[id][0], top: coords[id][1] }}
            >
              <Icon />
              <span>
                {t}
                {captions?.[id] && <small>{captions[id]}</small>}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="boardtools">
        <div className="zoom">
          <button
            className="icon"
            onClick={() => adjust(zoom + 0.25)}
            disabled={zoom >= 1.75}
            aria-label="Zoom in"
          >
            <Plus />
          </button>
          <button
            className="icon"
            onClick={() => adjust(zoom - 0.25)}
            disabled={zoom <= 0.75}
            aria-label="Zoom out"
          >
            <Minus />
          </button>
          <button
            className="icon"
            aria-label="Reset map"
            onClick={() => {
              z(1)
              r.current.scrollTo(0, 0)
              requestAnimationFrame(() => focus(selected))
            }}
          >
            <Maximize />
          </button>
        </div>
        {footer}
        {fit < width && (
          <div className="mapmove">
            <button
              className="icon"
              aria-label="Show earlier columns"
              onClick={() => r.current.scrollBy({ left: -fit * 0.97, behavior: 'instant' })}
            >
              <ArrowLeft />
            </button>
            <button
              className="icon"
              aria-label="Show later columns"
              onClick={() => r.current.scrollBy({ left: fit * 0.97, behavior: 'instant' })}
            >
              <ArrowRight />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
