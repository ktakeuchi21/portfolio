import React, { useEffect, useState, useRef } from 'react'
import { ArrowRight, ChevronDown, Download, Images, Layers3 } from 'lucide-react'
import { External, Refs, useApp, Select, Link, Filter, Empty, csv } from './ui'
import { technology, techSearch, techRows, relatedTech } from './vendorEvidence.js'
import { getAsset, source } from './evidence'

export function VendorLink({ asset }) {
  const item = relatedTech(asset)[0]
  if (!item) return null
  return (
    <Link className="vendorlink" to={'ecosystem/technology/' + item.id}>
      <span>
        <small>Related research</small>
        {item.name}
      </span>
      <ArrowRight size={17} />
    </Link>
  )
}
export function TechnologyEntry() {
  return (
    <Link className="techentry" to="ecosystem/technology">
      <Layers3 size={24} />
      <span>
        Research on <b>Salesforce Health Cloud</b>, <b>Veeva</b>, <b>Jotform</b> and other tools
      </span>
      <span>
        View technology <ArrowRight size={17} />
      </span>
    </Link>
  )
}

function EvidenceRow({ entry: t, selected }) {
  const { open } = useApp(),
    ref = useRef(null)
  const [show, setShow] = useState(selected)
  useEffect(() => {
    if (!selected) return
    setShow(true)
    const f = requestAnimationFrame(() => {
      const row = ref.current
      if (!row) return
      if (
        row.getBoundingClientRect().bottom > window.innerHeight - 20 ||
        row.getBoundingClientRect().top < 0
      )
        row.scrollIntoView({ block: 'start', behavior: 'instant' })
    })
    return () => cancelAnimationFrame(f)
  }, [selected])
  const keys = t.refs.split(' '),
    picture = t.screen && getAsset(t.screen)
  const tone =
    t.label === 'Experience only' || t.label === 'Technical clues'
      ? 'Inferred'
      : t.label === 'Visible workflow'
        ? 'Unknown'
        : 'Verified'
  return (
    <details
      className="techrow"
      id={'tech-' + t.id}
      ref={ref}
      open={show}
      onToggle={(e) => setShow(e.currentTarget.open)}
    >
      <summary>
        <span>
          <strong>{t.name}</strong>
          <small>{t.area}</small>
        </span>
        <span className="finding">{t.finding}</span>
        <span className={'evidence ' + tone}>{t.label}</span>
        <ChevronDown size={19} />
      </summary>
      <div className="techbody">
        <div>
          <h3>What the source shows</h3>
          <p>
            {t.evidence} <Refs ids={t.refs} />
          </p>
          {t.proof && <code>{t.proof}</code>}
          <div className="techsources">
            {keys.map((k) => (
              <External key={k} href={source[k].url}>
                {source[k].name}
              </External>
            ))}
          </div>
          {picture && (
            <button
              className="secondary"
              onClick={() => open('screens', { a: picture, idx: 0 })}
            >
              <Images size={16} />
              {picture.images.length > 1
                ? 'View ' + picture.images.length + ' app screens'
                : 'View public screen'}
            </button>
          )}
        </div>
        <div>
          <h3>What remains open</h3>
          <p>{t.limit}</p>
          <h3>What I would do first</h3>
          <p>{t.decision}</p>
          <Link className="textlink" to={t.route}>
            {t.action} <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </details>
  )
}
export function Technology() {
  const { parts } = useApp()
  const [q, query] = useState(''),
    [kind, filter] = useState('All evidence')
  const matches = technology.filter(
    (t) =>
      (kind === 'All evidence' || kind === t.kind) &&
      techSearch(t).includes(q.trim().toLowerCase()),
  )
  return (
    <section className="tech" aria-label="Technology evidence">
      <div className="split techintro">
        <div>
          <h2>Which tools support the journey?</h2>
          <p>Open a row to see the source, what it establishes and the decision it informs.</p>
        </div>
        <button
          className="secondary"
          disabled={!matches.length}
          onClick={() => csv('technology-evidence.csv', techRows(matches))}
        >
          <Download size={17} />
          Export evidence
        </button>
      </div>
      <div className="toolbar">
        <Filter label="Search products or workflows" value={q} set={query} />
        <Select
          label="Evidence type"
          value={kind}
          set={filter}
          options={['All evidence', ...new Set(technology.map((t) => t.kind))]}
        />
        <span className="muted" role="status">
          {matches.length} of {technology.length} entries
        </span>
      </div>
      <div className="techhead" aria-hidden="true">
        <span>Product or partner</span>
        <span>Research finding</span>
        <span>Evidence</span>
      </div>
      {matches.map((t) => (
        <EvidenceRow key={t.id} entry={t} selected={t.id === parts[2]} />
      ))}
      {!matches.length && (
        <Empty
          reset={() => {
            query('')
            filter('All evidence')
          }}
        />
      )}
    </section>
  )
}
