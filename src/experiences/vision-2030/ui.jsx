import React, { useLayoutEffect, useRef, createContext, useContext } from 'react'
import { ArrowUpRight, ChevronDown, X, ArrowRight, Search } from 'lucide-react'
import { source } from './evidence'
export const Context = createContext(null)
export const useStudy = () => useContext(Context)
export const acts = [
  ['overview', 'Overview'],
  ['ecosystem', 'Ecosystem'],
  ['challenges', 'Barriers'],
  ['opportunities', 'Opportunities'],
  ['sources', 'Sources'],
]
export const pick = (list, id) => list.find((r) => r[0] === id) || list[0]
export function Link({ to, children, ...props }) {
  const { go } = useStudy()
  return (
    <a
      href={'#' + to}
      {...props}
      onClick={(e) => {
        if (!e.altKey && !e.metaKey && !e.shiftKey && !e.ctrlKey) {
          e.preventDefault()
          go(to)
        }
      }}
    >
      {children}
    </a>
  )
}
export function Group({ items, value, prefix, kind = 'switch', label, render }) {
  return (
    <nav className={kind} aria-label={label}>
      {items.map(([id, title], i) => (
        <Link
          key={id}
          to={typeof prefix === 'function' ? prefix(id) : prefix + '/' + id}
          aria-current={value === id ? 'true' : undefined}
          data-choice={id}
        >
          {render ? render(id, title, i) : title}
        </Link>
      ))}
    </nav>
  )
}
export function Heading({ number, title, items, active, page }) {
  return (
    <>
      <div className="heading">
        {number && <span className="act">{number}</span>}
        <h1>{title}</h1>
      </div>
      <Group
        label={title + ' sections'}
        kind="tabs"
        prefix={page}
        items={items}
        value={active}
      />
    </>
  )
}
export function Refs({ ids }) {
  const { show } = useStudy()
  if (!ids) return null
  return (
    <span className="refs">
      {ids
        .split(' ')
        .filter(Boolean)
        .map((id) => (
          <button
            key={id}
            type="button"
            aria-label={'Source ' + source[id].num + ', ' + source[id].name}
            title={source[id].name}
            onClick={() => show({ ref: id })}
          >
            [{source[id].num}]
          </button>
        ))}
    </span>
  )
}
export function Paper({ id, label = (text) => text }) {
  const s = source[id]
  return (
    <article className="paper">
      <small>{label(s.by)}</small>
      <h2>{label(s.name)}</h2>
      <p>{label(s.note)}</p>
      <a className="text" href={s.url} rel="noreferrer" target="_blank">
        Open original source <ArrowUpRight />
      </a>
    </article>
  )
}
export function Dialog({ title, children, wide }) {
  const { show } = useStudy(),
    r = useRef()
  useLayoutEffect(() => {
    const d = r.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={r}
      className={wide ? 'wide' : ''}
      aria-labelledby="modalTitle"
      onCancel={(e) => {
        e.preventDefault()
        show(null)
      }}
      onClick={(e) => {
        if (e.target === r.current) show(null)
      }}
    >
      <div className="inside">
        <header>
          <h2 id="modalTitle">{title}</h2>
          <button className="icon" aria-label="Close" onClick={() => show(null)}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Finder({ q, set, label, count }) {
  return (
    <div className="finder">
      <label>
        <Search size={18} />
        <input
          type="search"
          placeholder={label}
          aria-label={label}
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <span role="status">
        {count} {count === 1 ? 'result' : 'results'}
      </span>
      {!count && (
        <button className="text" onClick={() => set('')}>
          Clear search
        </button>
      )}
    </div>
  )
}
export function Disclosure({ title, meta, children, open = false, id }) {
  return (
    <details id={id} open={open || undefined}>
      <summary>
        <strong>{title}</strong>
        {meta && <small>{meta}</small>}
        <ChevronDown size={18} />
      </summary>
      <div className="detail">{children}</div>
    </details>
  )
}
export function Rail({ items, value, prefix, label }) {
  return (
    <Group
      kind="rail"
      items={items}
      label={label}
      value={value}
      prefix={prefix}
      render={(id, name, i) => (
        <>
          <span>{String(i + 1).padStart(2, '0')}</span>
          <b>{name}</b>
          <ArrowRight size={19} />
        </>
      )}
    />
  )
}
export function Block({ title, children }) {
  return (
    <div className="block">
      <h3>{title}</h3>
      {children}
    </div>
  )
}
