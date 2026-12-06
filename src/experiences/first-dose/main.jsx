import React, { useState, useEffect, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Play, ArrowRight, X, Menu, Download, Printer, ChevronLeft } from 'lucide-react'
import { AppContext, Link, Next, Mark, Dialog, External, mm, Facts, useApp } from './ui'
import { Overview, Brief } from './Overview'
import { Ecosystem, Screens, AssetDetail } from './Ecosystem'
import { Journey } from './Journey'
import { Decisions, Roadmap, Sources } from './Strategy'
import { Workflows } from './Workflows'
import { Investment, results, exportPlan } from './Investment'
import { Tour, TourPicker, tours } from './Tour'
import { script } from './script'
import {
  model,
  base,
  byId,
  initiatives,
  recommendation,
  weights,
  fields,
  requirements,
} from './model'
const root = document.getElementById('root')
const pages = {
  overview: Overview,
  ecosystem: Ecosystem,
  journey: Journey,
  decisions: Decisions,
  workflows: Workflows,
  roadmap: Roadmap,
  investment: Investment,
  sources: Sources,
}
const cap = (s) =>
  ({ decisions: 'Priorities', investment: 'Costs' })[s] || s[0].toUpperCase() + s.slice(1)
const loadRoute = () => {
  const s = location.hash.slice(1).split('/')
  return Object.hasOwn(pages, s[0]) ? s.join('/') : 'overview'
}
const storeKey = 'kt-start-1.0'
function read() {
  try {
    const d = JSON.parse(localStorage.getItem(storeKey))
    if (
      d?.m &&
      Array.isArray(d.m.chosen) &&
      weights[d.m.priority] &&
      d.m.chosen.every((id) => Object.hasOwn(byId, id)) &&
      fields.every(
        ([id, , min, max]) => Number.isFinite(d.m[id]) && d.m[id] >= min && d.m[id] <= max,
      )
    )
      return {
        m: { ...base, ...d.m, chosen: requirements(d.m.chosen) },
        tracks: d.tracks || [],
      }
  } catch {}
  return { m: base, tracks: [] }
}
function Panel({ item, back }) {
  const { close, m, reset } = useApp(),
    [key, x] = item
  const names = {
    brief: 'Executive brief',
    tour: 'Choose a tour',
    asset: 'Asset profile',
    screens: x?.a?.name,
    source: 'Source ' + x?.num,
    initiative: x?.name,
    reset: 'Restore the initial plan?',
    export: 'Export the scenario',
  }
  return (
    <Dialog title={names[key]} close={back} wide={['brief', 'screens', 'asset'].includes(key)}>
      {key === 'brief' ? (
        <Brief />
      ) : key === 'tour' ? (
        <TourPicker />
      ) : key === 'screens' ? (
        <Screens a={x.a} idx={x.idx} start />
      ) : key === 'asset' ? (
        <AssetDetail a={x} all />
      ) : key === 'source' ? (
        <div className="prose">
          <small>
            {x.kind} · {x.by}
          </small>
          <h3>{x.name}</h3>
          <p>{x.note}</p>
          <External href={x.url}>Open original source</External>
          <Next to={x.path}>View in the case</Next>
        </div>
      ) : key === 'initiative' ? (
        <div className="prose">
          <p className="pull small">{x.detail}</p>
          <Facts
            pairs={[
              ['Accountable team', x.owner],
              ['Approach', x.mode],
              ['Setup', mm(x.cost)],
              ['Requires', x.deps.map((id) => byId[id].name).join(' + ') || 'No prerequisites'],
              ['Patient value / evidence / reuse', x.ratings.join(' / ')],
            ]}
          />
          <h3>Release gate</h3>
          <p>{x.gate}</p>
        </div>
      ) : key === 'reset' ? (
        <>
          <p>
            This restores the setup budget, initiative choices, model inputs and reviewed
            checkpoints in this browser.
          </p>
          <div className="actions">
            <button
              className="primary"
              onClick={() => {
                reset()
                close()
              }}
            >
              Restore plan
            </button>
            <button className="textlink" onClick={close}>
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            The scenario includes the current selection, deferred work, assumptions and modeled
            returns.
          </p>
          <div className="actions">
            <button className="primary" onClick={() => exportPlan(m)}>
              <Download size={17} /> Download CSV
            </button>
            <button
              className="secondary"
              onClick={() => {
                close()
                setTimeout(() => window.print(), 130)
              }}
            >
              <Printer size={17} /> Print or save PDF
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}
function PrintPlan() {
  const { m } = useApp(),
    c = model(m)
  return (
    <div className="printplan">
      <div className="split">
        <h1>First-dose cost scenario</h1>
        <Mark />
      </div>
      <p>Kai Takeuchi · Independent U.S. patient experience strategy for argenx</p>
      <h2>
        {mm(c.setup)} modeled · {mm(m.budget)} planning budget
      </h2>
      <p>{recommendation(m)}</p>
      <table>
        <thead>
          <tr>
            <th>Initiative</th>
            <th>Owner</th>
            <th>Setup</th>
            <th>Choice</th>
          </tr>
        </thead>
        <tbody>
          {initiatives.map((p) => (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td>{p.owner}</td>
              <td>{mm(p.cost)}</td>
              <td>{m.chosen.includes(p.id) ? 'Include' : 'Defer'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Operating case</h2>
      <div className="twocol">
        <Facts pairs={results(c).slice(0, 5)} />
        <Facts pairs={results(c).slice(5)} />
      </div>
      <p>
        Modeled estimates only. Year-one costs include setup and operating expense. Capacity
        value includes review time. No additional prescription revenue is assumed.
      </p>
      <div className="break">
        <h2>Planning assumptions</h2>
        <div className="twocol">
          {[0, 9].map((i) => (
            <Facts
              key={i}
              pairs={fields
                .slice(i, i + 9)
                .map(([id, t, , , , fmt]) => [
                  t,
                  (fmt === '$' ? '$' : '') +
                    m[id].toLocaleString('en-US') +
                    (fmt === '%' ? '%' : ''),
                ])}
            />
          ))}
        </div>
        <p>
          Additional known statuses · {Math.round(c.resolved)}. Potential mean start time ·{' '}
          {c.delay.toFixed(1)} days. Recovered time is capped by administrative capacity and
          scaled by adoption. Three-year ROI assumes a steady workload and no discounting.
        </p>
        <h2>Release conditions</h2>
        {initiatives
          .filter((i) => m.chosen.includes(i.id))
          .map((p) => (
            <p key={p.id}>
              <b>{p.name}.</b> {p.gate}
            </p>
          ))}
      </div>
    </div>
  )
}
function App() {
  const [sandbox, preview] = useState(base)
  const [route, setRoute] = useState(loadRoute),
    [menu, toggle] = useState(false),
    [stack, setStack] = useState([]),
    [tour, setTour] = useState(null),
    [store, save] = useState(read)
  const path = tour ? script[tour.index][1] : route,
    parts = path.split('/'),
    page = parts[0],
    Page = pages[page] || Overview
  const close = () => setStack([]),
    open = (k, x) => {
      if (tour) setTour((v) => ({ ...v, playing: false }))
      setStack((v) => [...v, [k, x]])
    }
  const stop = () => {
    setTour(null)
    window.scrollTo(0, 0)
  }
  const go = (next, keep = false) => {
    close()
    toggle(false)
    setTour(null)
    if (next !== route) history.pushState(null, '', '#' + next)
    setRoute(next)
    if (!keep) {
      window.scrollTo(0, 0)
      requestAnimationFrame(() =>
        document.querySelector('main')?.focus({ preventScroll: true }),
      )
    }
  }
  function start(series) {
    preview(base)
    close()
    toggle(false)
    let index = tours[series][2]
    setTour({ series, index, cue: script[index][0], playing: true, muted: false })
  }
  useEffect(() => {
    const back = () => {
      close()
      toggle(false)
      setTour(null)
      setRoute(loadRoute())
    }
    const key = (e) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
        toggle(false)
        setTour(null)
      }
    }
    window.addEventListener('hashchange', back)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('hashchange', back)
      window.removeEventListener('keydown', key)
    }
  }, [])
  useLayoutEffect(() => {
    document.title =
      (page === 'overview'
        ? 'How can we make starting treatment easier?'
        : cap(page) + ' · First dose') + ' · Kai Takeuchi'
    if (tour) window.scrollTo(0, 0)
  }, [page, tour?.index])
  useEffect(() => {
    try {
      localStorage.setItem(storeKey, JSON.stringify(store))
    } catch {}
  }, [store])
  const ctx = {
    parts,
    go,
    close,
    open,
    tour,
    setTour,
    start,
    stop,
    m: tour ? sandbox : store.m,
    tracks: store.tracks,
    update: (q) =>
      tour ? preview((v) => ({ ...v, ...q })) : save((v) => ({ ...v, m: { ...v.m, ...q } })),
    mark: (n) =>
      tour
        ? stop()
        : save((v) => ({
            ...v,
            tracks: v.tracks.includes(n) ? v.tracks.filter((t) => t !== n) : [...v.tracks, n],
          })),
    reset: () => (tour ? preview(base) : save({ m: base, tracks: [] })),
  }
  return (
    <AppContext.Provider value={ctx}>
      <div className={'shell ' + (tour ? 'touring' : '')}>
        <a
          href="#main"
          className="skip"
          onClick={(e) => {
            e.preventDefault()
            document.querySelector('main').focus()
          }}
        >
          Skip to content
        </a>
        <header>
          <div className="mast">
            <Link to="overview" className="brand">
              <Mark />
              Kai Takeuchi
            </Link>
            <nav id="nav" className={menu ? 'open' : ''} aria-label="Main">
              {Object.keys(pages).map((p) => (
                <Link key={p} aria-current={p === page ? 'page' : undefined} to={p}>
                  {cap(p)}
                </Link>
              ))}
            </nav>
            <button
              className="tourstart"
              onClick={() => {
                toggle(false)
                tour ? stop() : open('tour')
              }}
            >
              {tour ? <X /> : <Play />}
              {tour ? 'Exit tour' : 'Play tour'}
            </button>
            <button
              className="menubtn icon"
              aria-label={menu ? 'Close menu' : 'Open menu'}
              aria-expanded={menu}
              aria-controls="nav"
              onClick={() => toggle((v) => !v)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </header>
        <main id="main" tabIndex={-1} className={'page ' + page}>
          <Page key={page + (tour ? '-guided' : '')} />
        </main>
        <footer>
          <a
            href={root.dataset.projects}
            className="brand"
            aria-label="Back to Kai Takeuchi’s projects"
          >
            <ChevronLeft size={18} />
            All projects
          </a>
          <span>Independent patient experience strategy · December 2026</span>
          <Link className="textlink" to="sources/method">
            Scope and method <ArrowRight size={15} />
          </Link>
        </footer>
        {stack.length > 0 && (
          <Panel
            item={stack.at(-1)}
            key={stack.length}
            back={() => setStack((v) => v.slice(0, -1))}
          />
        )}
        {tour && <Tour />}
      </div>
      <PrintPlan />
    </AppContext.Provider>
  )
}
createRoot(root).render(<App />)
