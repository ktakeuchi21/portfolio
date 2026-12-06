import React, { createContext, useContext, useRef, useEffect } from 'react'
import { ArrowUpRight, ArrowRight, X, Search, ChevronDown } from 'lucide-react'
import { source } from './evidence'
export const AppContext = createContext({})
export const useApp = () => useContext(AppContext)
export const money = (n) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n)
export const num = (n) => Math.round(n).toLocaleString('en-US')
export const pct = (n) => Math.round(n * 100) + '%'
export const mm = (n) => '$' + (n / 1e6).toFixed(2) + 'm'
export const pad = (n) => String(n).padStart(2, '0')
export function download(name, body, type = 'text/plain') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([body], { type }))
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}
export function csv(name, rows) {
  download(
    name,
    rows
      .map((row) => row.map((x) => '"' + String(x ?? '').replaceAll('"', '""') + '"').join(','))
      .join('\r\n'),
    'text/csv;charset=utf-8',
  )
}
export function Refs({ ids, full = false }) {
  const { open } = useApp()
  return (
    <span className={'refs ' + (full ? 'full' : '')}>
      {ids
        .split(' ')
        .filter(Boolean)
        .map((k) => {
          const s = source[k]
          return (
            <button
              key={k}
              className="ref"
              title={s.name}
              aria-label={'Source ' + s.num + ' ' + s.name}
              onClick={() => open('source', s)}
            >
              {full ? s.name : '[' + s.num + ']'}
            </button>
          )
        })}
    </span>
  )
}
export function External({ href, children }) {
  return (
    <a className="textlink" target="_blank" rel="noopener noreferrer" href={href}>
      {children}
      <ArrowUpRight size={16} />
    </a>
  )
}
export function Link({ to, children, className = '', ...p }) {
  const { go } = useApp()
  return (
    <a
      href={'#' + to}
      className={className}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
          e.preventDefault()
          go(to)
        }
      }}
      {...p}
    >
      {children}
    </a>
  )
}
export function Next({ to, children }) {
  return (
    <Link to={to} className="next">
      {children} <ArrowRight />
    </Link>
  )
}
export function Head({ title, children, desc }) {
  return (
    <>
      <div className="heading">
        <h1>{title}</h1>
        {children && <div className="actions">{children}</div>}
      </div>
      {desc && <p className="lead">{desc}</p>}
    </>
  )
}
export function Tabs({ items, active, change, children }) {
  return (
    <div className="tabbar">
      <div className="tabs">
        {items.map(([k, t]) => (
          <button key={k} aria-pressed={active === k} data-tab={k} onClick={() => change(k)}>
            {t}
          </button>
        ))}
      </div>
      {children}
    </div>
  )
}
export function Select({ label, value, set, options, ...props }) {
  return (
    <label className="select">
      <span className="sr">{label}</span>
      <select aria-label={label} value={value} onChange={(e) => set(e.target.value)} {...props}>
        {options.map((x) => {
          const [k, n] = Array.isArray(x) ? x : [x, x]
          return (
            <option key={k} value={k}>
              {n}
            </option>
          )
        })}
      </select>
      <ChevronDown size={16} />
    </label>
  )
}
export function Seg({ options, value, set, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((x) => {
        const [k, t] = Array.isArray(x) ? x : [x, x]
        return (
          <button key={k} onClick={() => set(k)} aria-pressed={k === value}>
            {t}
          </button>
        )
      })}
    </div>
  )
}
export function Filter({ label, value, set }) {
  return (
    <label className="search">
      <Search size={17} />
      <input
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
      {value && (
        <button aria-label="Clear search" onClick={() => set('')}>
          <X size={16} />
        </button>
      )}
    </label>
  )
}
export function Facts({ pairs }) {
  return (
    <dl className="facts">
      {pairs.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Dialog({ title, children, close, wide = false }) {
  const r = useRef()
  useEffect(() => {
    let d = r.current
    const origin = document.activeElement
    d.showModal()
    document.body.classList.add('locked')
    d.scrollTop = 0
    return () => {
      d.close()
      document.body.classList.remove('locked')
      if (origin?.isConnected) origin.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={r}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === r.current && e.clientX) {
          const b = e.target.getBoundingClientRect()
          if (e.clientX < b.x || e.clientX > b.right || e.clientY < b.y || e.clientY > b.bottom)
            close()
        }
      }}
      aria-label={title}
    >
      <div className="dialoghead">
        <h2>{title}</h2>
        <button autoFocus className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Empty({ reset }) {
  return (
    <div className="empty">
      <h3>No matches</h3>
      <button className="textlink" onClick={reset}>
        Clear filters
      </button>
    </div>
  )
}
export function Range({ label, value, set, min, max, step = 1, format = String, id, help }) {
  return (
    <label className="range" data-guide={id}>
      <span>
        {label}
        <b>{format(value)}</b>
      </span>
      <input
        aria-label={label}
        aria-valuetext={format(value)}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--pct': pct((value - min) / (max - min)) }}
        onChange={(e) => set(+e.target.value)}
      />
      {help && <small>{help}</small>}
    </label>
  )
}
export function Mark() {
  return (
    <svg width="60" height="32" viewBox="0 0 66 34" fill="none" aria-hidden="true">
      {['#007763', '#119c9b', '#003c43'].map((c, i) => (
        <path
          key={i}
          d={
            'M' +
            (9 - 4 * i) +
            ' ' +
            (13 + 7 * i) +
            ' C ' +
            (26 - 4 * i) +
            ' ' +
            (-8 + 7 * i) +
            ' ' +
            (38 - 4 * i) +
            ' ' +
            (28 + 7 * i) +
            ' ' +
            (65 - 4 * i) +
            ' ' +
            (4 + 7 * i) +
            ' C ' +
            (43 - 4 * i) +
            ' ' +
            (35 + 7 * i) +
            ' ' +
            (26 - 4 * i) +
            ' ' +
            (-2 + 7 * i) +
            ' ' +
            (9 - 4 * i) +
            ' ' +
            (13 + 7 * i)
          }
          fill={c}
          stroke={c}
          strokeWidth=".7"
        />
      ))}
    </svg>
  )
}
