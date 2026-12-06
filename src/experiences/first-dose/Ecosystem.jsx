import React, { useState } from 'react'
import {
  FileSignature,
  Headset,
  Building2,
  ClipboardList,
  Smartphone,
  FileCheck2,
  ShieldCheck,
  ChartNoAxesCombined,
  Database,
  MonitorCheck,
  ArrowRight,
  ArrowUpRight,
  Expand,
  ChevronRight,
  Stethoscope,
  Pill,
} from 'lucide-react'
import { Head, Tabs, Select, useApp, Link, Refs, Next, Filter, Empty } from './ui'
import { Graph, Legend } from './Graph'
import { Technology, TechnologyEntry, VendorLink } from './Technology.jsx'
import { technology, techSearch, mapLabels } from './vendorEvidence.js'
import { getAsset, assets, people } from './evidence'
const images = import.meta.glob('./assets/*.png', {
  eager: true,
  import: 'default',
  query: '?url',
})
const labels = {
  'app-home': 'Home · 1:15',
  'app-treatment': 'Treatment selection · 0:47',
  'app-dose': 'Treatment log · 1:22',
  'app-contacts': 'Contacts · 1:37',
  'app-questionnaire': 'MG-ADL · 1:54',
  'patient-enrollment': 'Patient enrollment',
  'provider-enrollment': 'Practice enrollment',
  'copay-enrollment': 'Co-pay enrollment',
  'provider-copay': 'Provider sign-in',
}
const nodes = [
  ['patient', 'Patient enrollment', FileSignature, 0, 27],
  ['portal', 'Prescriber entry', Stethoscope, 0, 54],
  ['app', 'My VYVGART App', Smartphone, 0, 81],
  ['path', 'My VYVGART Path', Headset, 1, 23],
  ['access', 'Coverage review', ShieldCheck, 1, 45],
  ['crm', 'Services CRM', Database, 1, 78],
  ['pharmacy', 'Specialty pharmacy', Pill, 2, 26],
  ['site', 'Treatment site', Building2, 2, 52],
  ['cpay', 'Co-pay program', FileCheck2, 2, 77],
  ['training', 'Training record', ClipboardList, 3, 26],
  ['feed', 'First-dose report', ChartNoAxesCombined, 3, 54],
  ['hcpay', 'Claims portal', MonitorCheck, 3, 77],
]
const edges = [
  ['patient', 'path'],
  ['portal', 'path'],
  ['portal', 'access'],
  ['portal', 'crm', 1],
  ['app', 'crm', 2],
  ['path', 'pharmacy'],
  ['access', 'pharmacy', 1],
  ['access', 'site', 1],
  ['crm', 'cpay', 2],
  ['crm', 'site', 2],
  ['pharmacy', 'training'],
  ['pharmacy', 'feed', 2],
  ['site', 'feed', 1],
  ['cpay', 'hcpay'],
]
export function Screens({ a, idx = 0, start = false }) {
  const [pos, set] = useState(idx)
  let img = a.images[pos]
  const { open } = useApp()
  return (
    <div data-guide="app-screen" className={'screens ' + (start ? 'large' : '')}>
      <button
        aria-label={start ? 'Next screen' : 'Enlarge screen'}
        disabled={start && a.images.length === 1}
        className="screen"
        onClick={() =>
          start ? set((pos + 1) % a.images.length) : open('screens', { a, idx: pos })
        }
      >
        <img alt={labels[img]} src={images['./assets/' + img + '.png']} />
        {!start && <Expand />}
      </button>
      <div className="split">
        <span>{labels[img]}</span>
        {a.images.length > 1 && (
          <div className="slidebuttons">
            {a.images.map((v, i) => (
              <button
                key={i}
                aria-label={labels[v]}
                aria-pressed={pos === i}
                onClick={() => set(i)}
              >
                {i + 1}
              </button>
            ))}
          </div>
        )}
      </div>
      {start && (
        <p className="muted">
          Public{' '}
          {img.startsWith('app-')
            ? 'gMG video frame. Times are approximate.'
            : 'entry screen. No authenticated data shown.'}{' '}
          <Refs ids={a.refs} />
        </p>
      )}
    </div>
  )
}
export function AssetDetail({ a, all = false }) {
  const { open } = useApp()
  const Icon = nodes.find((x) => x[0] === a.id)?.[2] || ClipboardList
  return (
    <div className="assetdetail">
      <div className="split">
        <Icon className="inkicon" size={32} />
        <span className={'evidence ' + a.level}>{a.level}</span>
      </div>
      <h2>{a.name}</h2>
      <p>{a.desc}</p>
      {a.images.length > 0 && <Screens key={a.id} a={a} />}
      <div className="meta">
        <div>
          <b>Input</b>
          {a.input}
        </div>
        <div>
          <b>Output</b>
          {a.output}
        </div>
      </div>
      {all && (
        <>
          <div className="meta">
            <div>
              <b>Primary user</b>
              {a.who}
            </div>
            <div>
              <b>Stage</b>
              {a.stage}
            </div>
          </div>
          <h3>Question for discovery</h3>
          <p>{a.q}</p>
        </>
      )}
      <VendorLink asset={a.id} />
      <div className="split refrow">
        <Refs ids={a.refs} />
        {!all && (
          <button className="textlink" onClick={() => open('asset', a)}>
            Details <ArrowUpRight size={16} />
          </button>
        )}
      </div>
    </div>
  )
}
export function Ecosystem() {
  const { parts, go, open } = useApp(),
    tab = parts[1] || 'map',
    id = parts[2] || 'path',
    a = getAsset(id) || getAsset('path')
  const [filter, set] = useState('All'),
    [q, query] = useState(''),
    [stage, setStage] = useState('All stages')
  const list = assets.filter(
    (x) =>
      (x.stage === stage || stage === 'All stages') &&
      [x.name, x.who, x.desc, x.stage, x.level]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase()),
  )
  const techMatches = q.trim()
    ? technology.filter((t) => techSearch(t).includes(q.trim().toLowerCase()))
    : []
  const dots = nodes.some((n) => n[0] === id) ? id : 'path'
  return (
    <>
      <Head title="The patient ecosystem" />
      <Tabs
        items={[
          ['map', 'System map'],
          ['technology', 'Technology'],
          ['assets', 'Asset inventory'],
          ['people', 'People'],
        ]}
        active={tab}
        change={(t) => go('ecosystem/' + t, true)}
      >
        {tab === 'map' && (
          <Select
            label="Evidence layer"
            value={filter}
            set={set}
            options={[['All', 'All evidence'], 'Verified', 'Inferred', 'Unknown']}
          />
        )}
      </Tabs>
      {tab === 'map' ? (
        <>
          <div className="twopane">
            <div>
              <Graph
                label="Patient support relationships"
                cols={['Entry', 'Access', 'Partners', 'Follow-up']}
                nodes={nodes}
                captions={mapLabels}
                footer={
                  <Link className="fieldtools" to="ecosystem/technology/veeva">
                    <span>HCP field teams</span>
                    <b>Veeva CRM, Events and Align</b>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                }
                edges={edges}
                selected={dots}
                filter={filter}
                onSelect={(k) => go('ecosystem/map/' + k, true)}
              />
              <Legend />
              <p className="muted detailnote">
                Lines show service relationships, which can involve phone, fax or online
                handoffs. An archived role names Health Cloud for patient engagement. The
                current nurse workspace and live integrations remain unverified.{' '}
                <Refs ids="healthLead" />
              </p>
            </div>
            <aside key={dots} className="inspector" data-guide="asset-read">
              <AssetDetail a={getAsset(dots)} />
            </aside>
          </div>
          <div className="split note">
            <div>
              <h3>Can a prescription bypass Path?</h3>
              <p>
                Yes. A practice may send it directly to a specialty pharmacy. A count of program
                enrollments misses that route. <Refs ids="guide" />
              </p>
            </div>
            <Link className="textlink" to="journey/direct">
              Trace direct referral <ArrowRight size={16} />
            </Link>
          </div>
        </>
      ) : tab === 'technology' ? (
        <Technology key={parts[2] || 'all'} />
      ) : tab === 'assets' ? (
        <>
          <TechnologyEntry />
          <div className="toolbar">
            <Filter label="Find an asset or owner" value={q} set={query} />
            <Select
              label="Journey stage"
              value={stage}
              set={setStage}
              options={['All stages', ...new Set(assets.map((x) => x.stage))]}
            />
            <span className="muted">{list.length} assets</span>
          </div>
          {techMatches.length > 0 && (
            <div className="vendorhits">
              <span className="muted">Related technology</span>
              {techMatches.slice(0, 4).map((t) => (
                <Link key={t.id} className="textlink" to={'ecosystem/technology/' + t.id}>
                  {t.name}
                  <ArrowRight size={15} />
                </Link>
              ))}
            </div>
          )}
          {parts[2] && (
            <div className="focusasset">
              <AssetDetail a={a} all />
              <button className="textlink" onClick={() => go('ecosystem/assets', true)}>
                Back to inventory
              </button>
            </div>
          )}
          <div className="assetlist">
            {list.map((x) => (
              <button key={x.id} data-guide={'asset-' + x.id} onClick={() => open('asset', x)}>
                <strong>
                  {x.name}
                  {x.images.length > 0 && (
                    <small>
                      {x.images.length} {x.images.length > 1 ? 'screens' : 'screen'}
                    </small>
                  )}
                </strong>
                <span>{x.who}</span>
                <span>{x.stage}</span>
                <span className={'evidence ' + x.level}>{x.level}</span>
                <ChevronRight />
              </button>
            ))}
            {!list.length && !techMatches.length && (
              <Empty
                reset={() => {
                  query('')
                  setStage('All stages')
                }}
              />
            )}
          </div>
        </>
      ) : (
        <div className="people">
          {people.map(([who, what, q, r]) => (
            <div key={who}>
              <h3>{who}</h3>
              <p>
                {what} <Refs ids={r} />
              </p>
              <p>
                <em>{q}</em>
              </p>
            </div>
          ))}
        </div>
      )}
      <Next to="journey">Follow a patient through the system</Next>
    </>
  )
}
