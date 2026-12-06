import React, { useState } from 'react'
import { ArrowRight, Download, ChevronRight } from 'lucide-react'
import {
  useApp,
  Head,
  Tabs,
  Select,
  Filter,
  Empty,
  External,
  Link,
  Next,
  Refs,
  mm,
  csv,
  pad,
} from './ui'
import { Outcomes } from './PilotPanels'
import { sources, questions } from './evidence'
import { model, initiatives, metrics, recommendation } from './model'
export const decisions = [
  [
    'leadership',
    'Set the release order',
    'Agree on the first release',
    'I’d own the backlog and release scope. I’d agree on outcomes with business owners and take larger funding decisions to leadership.',
    'The role description pairs a multi-year roadmap with adoption and reuse. Patient Experience, Patient Services and Digital Technology retain distinct responsibilities.',
    'role2 pap',
    'Bring the owners of the ten highest-volume requests together. Match each request to an outcome, platform, funded team and decision right.',
    'Start a quarterly review of outcomes, dependencies, adoption and vendor commitments. Give one lead authority to recommend trade-offs.',
    'If those decisions already happen in one forum, join it and address the biggest unresolved dependency. Avoid another committee.',
    'Who can retire a low-value feature or renegotiate a partner obligation?',
    'roadmap/owners',
    'See decision rights',
  ],
  [
    'gaps',
    'Confirm treatment starts',
    'Find the delay before choosing the fix',
    'Some apparently slow treatment starts may be slow reports. The intervention depends on which clock is running.',
    'Eight in ten adult CIDP Path enrollees in a June 2024–January 2025 cohort reported a start. The prefilled syringe was approved later. The unpublished status of the remaining patients cannot establish a dropout rate.',
    'stat pfs',
    'For 50 consecutive, permissioned referrals, compare signed prescription, first use, documentation and program receipt. Stratify by route, partner and indication. Retain unknowns.',
    'If a material lag persists, ask one pharmacy for a dated receipt. If patients are genuinely waiting, identify which task they need resolved.',
    'If the program already sees timely, reliable starts, stop the integration project. Reallocate to the largest patient-reported access barrier.',
    'Which timestamp starts the current metric, and whose report counts as evidence?',
    'journey/quick',
    'Trace the two clocks',
  ],
  [
    'coordination',
    'Connect the handoffs',
    'Reuse the tools partners already operate',
    'One event definition and one responsible owner may prevent duplicate outreach while preserving partner workflows.',
    'A prescription can go through Path or directly to the specialty pharmacy. Training and delivery are distinct steps. The public materials leave internal interfaces open.',
    'guide form jnj',
    'Walk through one duplicate callback with the nurse, pharmacy and technology owner. Check existing rules, licenses, contact history and the partner agreement.',
    'Configure an existing case queue first. Integrate one partner receipt only if needed. Specify an event key, occurrence time, receipt time, source and permission.',
    'If a change to the case queue or service agreement resolves the issue, close the integration request. Fund the smaller change.',
    'What happens when the same event arrives twice, out of order, or without permission?',
    'workflows/routing/duplicate',
    'Inspect the rules',
  ],
  [
    'capacity',
    'Give time back to nurses',
    'Measure the work left after review',
    'An assistant may reduce the time nurses spend finding facts. The relevant measure includes correction, escalation and follow-up.',
    'Path describes personal nurse support. Public materials establish the role but reveal little about workload, tools or staff capacity.',
    'teamg team safe one',
    'Observe ten shifts across two teams. Time preparation, search, writing and review separately. Invite nurses to choose the first repetitive step.',
    'Run source-linked preparation in shadow mode. Require human review and preserve existing safety intake. Compare against a simple structured template.',
    'Stop if net time rises, source attribution fails or any critical issue is missed. A more reliable template may be sufficient.',
    'How will supervisors protect recovered time for patient conversations?',
    'workflows/review/delivery',
    'Open a case review',
  ],
]
export function Decisions() {
  const { parts } = useApp(),
    item = decisions.find((x) => x[0] === parts[1]) || decisions[1],
    [id, , title, thesis, publicFact, refs, test, fund, stop, q, path, action] = item
  return (
    <>
      <Head title="How I’d set priorities" />
      <div className="decisiongrid">
        <nav aria-label="Strategic hypotheses">
          {[decisions[1], decisions[2], decisions[3], decisions[0]].map(([k, n], i) => (
            <Link key={k} to={'decisions/' + k} className={id === k ? 'chosen' : ''}>
              <span>{pad(i + 1)}</span>
              {n}
              <ChevronRight size={18} />
            </Link>
          ))}
          <p className="muted">
            I would consider replacing a vendor only after confirming that the current product
            or contract cannot meet the need.
          </p>
        </nav>
        <article className="strategy" data-guide="hypothesis">
          <h2>{title}</h2>
          <p className="pull">{thesis}</p>
          <h3>What we know</h3>
          <p>
            {publicFact} <Refs ids={refs} />
          </p>
          <h3>First test</h3>
          <p>{test}</p>
          <div className="twocol">
            <div>
              <h3>What I’d recommend</h3>
              <p>{fund}</p>
            </div>
            <div>
              <h3>What changes the decision</h3>
              <p>{stop}</p>
            </div>
          </div>
          <Link className="primary" to={path}>
            {action} <ArrowRight size={17} />
          </Link>
        </article>
      </div>
      <div className="closing">
        <h2>Ask in discovery</h2>
        <p className="pull">{q}</p>
      </div>
      <Next to="investment">Compare costs and trade-offs</Next>
    </>
  )
}
export const phases = [
  [
    'Days 1–30',
    'Establish the baseline',
    'Capability lead + Analytics',
    'Reconstruct 50 consecutive referrals with one pharmacy. Interview patients and staff from both indications. Review direct referrals separately, only where observation is permitted.',
    'A map of systems, contracts and decision rights. Four timestamps per observable start, including unresolved fields.',
    'Is the dominant delay in care, documentation or transfer? If the record cannot answer, fix measurement first.',
  ],
  [
    'Days 31–60',
    'Test one follow-up rule',
    'Patient Services + Digital Technology',
    'If delayed reports lead to repeat calls, try a rule in the existing queue. Ask a nurse and a safety lead to check conflicting reports, missing permissions and unresolved tasks.',
    'Send the same confirmed start twice. The second report must create no new call. The open coverage review must still have an owner.',
    'Require zero unauthorized contacts and zero missed critical escalations. Any miss stops progression until reviewed.',
  ],
  [
    'Days 61–90',
    'Decide whether to expand',
    'Operations + Patient Experience',
    'Review early results with patients and nurses. Compare repeat calls, missed follow-ups, reporting lag and correction time. Keep the current process available during the pilot.',
    'A recommendation to continue, revise or stop. Where follow-up is incomplete, keep the pilot small until the results are clear.',
    'Expand only if patients repeat themselves less, staff can keep up and safety checks pass. If that holds, test the same ownership rule at insurance renewal.',
  ],
  [
    'Months 4–12',
    'Earn the next release',
    'Product + Finance + partner leads',
    'Compare manual preparation, a structured template and assisted review. Include training and rework. Reconcile partner service levels and actual cost with Finance.',
    'Release-level adoption, service quality, staffing impact and a documented decision on the next partner.',
    'Scale only where net review time improves, unresolved errors are within agreed limits and operations accepts ownership.',
  ],
  [
    'Year 2 onward',
    'Reuse across indications',
    'Portfolio council + Digital Technology',
    'Test the event definitions with another partner and service pathway. Preserve indication-specific support, benefit and training requirements. Remove redundant reporting only after parallel verification.',
    'A maintained library of definitions, configurable rules, service-level reviews and an annual retirement list.',
    'Reuse if onboarding effort falls and quality holds. Retain targeted local handling where requirements differ.',
  ],
]
const owners = [
  [
    'Patient priorities',
    'Patient Experience',
    'Advocacy, Marketing, patients and caregivers',
    'Research readout and service design',
  ],
  [
    'Portfolio sequence',
    'Digital capability lead',
    'Business owners, Analytics and Finance',
    'Prioritized backlog and release scope',
  ],
  [
    'Major funding decisions',
    'Executive sponsor',
    'Capability lead, business owners and Finance',
    'Approval for work beyond the agreed budget',
  ],
  [
    'Program operations',
    'Patient Services',
    'Nurses, access team and partners',
    'Staffing, task ownership and escalation',
  ],
  [
    'Technical delivery',
    'Digital Technology',
    'Architecture, security and vendor engineers',
    'Integration, release and rollback',
  ],
  [
    'Measurement',
    'Insights & Analytics',
    'Product, Finance and operations',
    'Denominators, data quality and value tracking',
  ],
  [
    'Risk acceptance',
    'Privacy, Safety and Quality leads',
    'Legal, compliance and medical reviewers',
    'Use-specific review, escalation and release clearance',
  ],
]
export function Roadmap() {
  const { parts, go, m, tracks, mark, tour } = useApp(),
    tab = parts[1] || 'plan',
    codes = ['30', '60', '90', 'year', 'scale'],
    p = tour?.cue === 'gate' ? 2 : Math.max(0, codes.indexOf(parts[2])),
    set = (value) => go('roadmap/plan/' + codes[value], true),
    c = model(m),
    f = phases[p]
  return (
    <>
      <Head title="From discovery to scale" />
      <Tabs
        active={tab}
        change={(v) => go('roadmap/' + v + (parts[2] ? '/' + codes[p] : ''), true)}
        items={[
          ['plan', 'Delivery plan'],
          ['portfolio', 'Scenario roadmap'],
          ['owners', 'Decision rights'],
          ['metrics', 'Measures'],
        ]}
      />
      {tab === 'plan' ? (
        <>
          <div className="phases">
            {phases.map(([t, title], i) => (
              <button key={i} aria-pressed={p === i} onClick={() => set(i)}>
                <span>{t}</span>
                <strong>{title}</strong>
              </button>
            ))}
          </div>
          {p === 2 ? (
            <>
              <Outcomes />
              <div className="pilotcontrols">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={tracks.includes(p)}
                    onChange={() => mark(p)}
                  />{' '}
                  Mark checkpoint reviewed
                </label>
                <button className="textlink" onClick={() => set(3)}>
                  Next checkpoint <ArrowRight size={16} />
                </button>
              </div>
            </>
          ) : (
            <div className="phasebody" data-guide="phase">
              <div>
                <h2>{f[1]}</h2>
                <p className="muted">
                  {f[0]} · {f[2]}
                </p>
                <p>{f[3]}</p>
                <h3>Deliverable</h3>
                <p>{f[4]}</p>
                {p === 1 && (
                  <Link to="workflows/routing/quick" className="textlink">
                    Run the release checks <ArrowRight size={16} />
                  </Link>
                )}
              </div>
              <div>
                <h3>Release decision</h3>
                <p className="pull">{f[5]}</p>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={tracks.includes(p)}
                    onChange={() => mark(p)}
                  />{' '}
                  Mark checkpoint reviewed
                </label>
                {p < 4 && (
                  <button className="textlink" onClick={() => set(p + 1)}>
                    Next checkpoint <ArrowRight size={16} />
                  </button>
                )}
              </div>
            </div>
          )}
          <details className="methods">
            <summary>Pilot protocol and rollback</summary>
            <div className="twocol">
              <p>
                Patient Experience and Operations would compare a four-week baseline with a
                staggered six-week pilot after approvals. The first 50 referrals inform
                discovery. The two groups of 100 illustrate how I’d read the results. Match
                indication, workload and access route. Ask patients whether they repeated their
                story and check who didn’t reply. Day 90 is an interim review. Wait for the full
                six weeks and 30-day follow-up before expanding.
              </p>
              <p>
                I’d look for fewer repeat calls, less repetition reported by patients, at least
                80% weekly use, a 20% drop in median reporting delay and no extra review time.
                Check uncertainty and trends before expanding. A missed coverage check or
                critical privacy or safety issue pauses rollout. Restore the prior queue,
                reconcile open tasks and require written clearance to resume.
              </p>
            </div>
          </details>
        </>
      ) : tab === 'portfolio' ? (
        <>
          <div className="split linehead">
            <h2>{mm(c.setup)} in estimated setup costs</h2>
            <Link to="investment" className="textlink">
              Edit scenario <ArrowRight size={16} />
            </Link>
          </div>
          <p className={c.bal < 0 ? 'warning' : 'lead'}>{recommendation(m)}</p>
          <div className="scrolltable">
            <table className="gantt">
              <thead>
                <tr>
                  <th>Initiative</th>
                  {['Q1', 'Q2', 'Q3', 'Q4', 'Year 2'].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                  <th>Owner</th>
                </tr>
              </thead>
              <tbody>
                {initiatives
                  .filter((p) => m.chosen.includes(p.id))
                  .map((p) => {
                    const [a, b] = {
                      learn: [0, 0],
                      events: [0, 1],
                      cases: [1, 2],
                      adopt: [1, 2],
                      assist: [2, 3],
                      reuse: [3, 4],
                      portal: [2, 4],
                    }[p.id]
                    return (
                      <tr key={p.id}>
                        <td>{p.name}</td>
                        {[0, 1, 2, 3, 4].map((i) => (
                          <td
                            key={i}
                            aria-label={i >= a && i <= b ? 'In scope' : 'Outside window'}
                          >
                            {i >= a && i <= b && (
                              <div
                                className={
                                  'ganttbar ' +
                                  (i === a ? 'start ' : '') +
                                  (i === b ? 'end' : '')
                                }
                              />
                            )}
                          </td>
                        ))}
                        <td>{p.owner}</td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
          <p className="muted">
            Windows include design, dependencies, pilot and release review. Effort months in the
            budget represent active delivery time.
          </p>
          <h3>Deferred work</h3>
          <p>
            {initiatives
              .filter((i) => !m.chosen.includes(i.id))
              .map((i) => i.name)
              .join(' · ') || 'All initiatives are included.'}
          </p>
        </>
      ) : tab === 'owners' ? (
        <>
          <p className="lead">
            Proposed accountability for the pilot, informed by the role description. Confirm
            internal decision rights with each owner. <Refs ids="role2" />
          </p>
          <div className="scrolltable">
            <table>
              <thead>
                <tr>
                  <th>Decision</th>
                  <th>Accountable</th>
                  <th>Partners</th>
                  <th>Output</th>
                </tr>
              </thead>
              <tbody>
                {owners.map((r) => (
                  <tr key={r[0]}>
                    {r.map((c) => (
                      <td key={c}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="metriclist">
          {metrics.map(([name, desc, who, when, guard]) => (
            <div key={name}>
              <h3>
                {name}
                <small>
                  {who} · {when}
                </small>
              </h3>
              <p>{desc}</p>
              <p className="muted">{guard}</p>
            </div>
          ))}
        </div>
      )}
      <Next to="sources">Check sources and assumptions</Next>
    </>
  )
}
export function Sources() {
  const { parts, go, open } = useApp(),
    tab = parts[1] || 'evidence',
    [q, set] = useState(''),
    [type, filter] = useState('All categories')
  const list = sources.filter(
    (s) =>
      (type === 'All categories' || s.kind === type) &&
      [s.name, s.note, s.by, s.num].join(' ').toLowerCase().includes(q.toLowerCase()),
  )
  return (
    <>
      <Head title="Sources and assumptions">
        <button
          className="secondary"
          onClick={() =>
            csv('public-evidence.csv', [
              ['ID', 'Source', 'Publisher', 'Evidence', 'URL'],
              ...list.map((s) => [s.num, s.name, s.by, s.note, s.url]),
            ])
          }
        >
          Export sources <Download size={16} />
        </button>
      </Head>
      <Tabs
        items={[
          ['evidence', 'Public evidence'],
          ['questions', 'Questions to validate'],
          ['method', 'Scope and method'],
        ]}
        active={tab}
        change={(v) => go('sources/' + v, true)}
      />
      {tab === 'evidence' ? (
        <>
          <div className="toolbar">
            <Filter label="Search sources" value={q} set={set} />
            <Select
              label="Source category"
              value={type}
              set={filter}
              options={['All categories', ...new Set(sources.map((s) => s.kind))]}
            />
            <span className="muted">{list.length} sources</span>
          </div>
          <div className="sourcelist">
            {list.map((s) => (
              <div key={s.id}>
                <button onClick={() => open('source', s)}>
                  <span>{s.num}</span>
                  <strong>
                    {s.name}
                    <small>{s.by}</small>
                  </strong>
                </button>
                <p>{s.note}</p>
                <External href={s.url}>Source</External>
              </div>
            ))}
          </div>
          {!list.length && (
            <Empty
              reset={() => {
                set('')
                filter('All categories')
              }}
            />
          )}
        </>
      ) : tab === 'questions' ? (
        <div className="metriclist">
          {questions.map(([t, o, d, v, path]) => (
            <div key={t}>
              <h3>
                <Link to={path}>{t} ↗</Link>
                <small>{o}</small>
              </h3>
              <p>{d}</p>
              <p className="muted">{v}</p>
            </div>
          ))}
        </div>
      ) : (
        <article className="prose methodtext">
          <h2>What this case can establish</h2>
          <p>
            Independent work by Kai Takeuchi, prepared in December 2026 for the U.S. patient
            experience digital capability role. This is an outside assessment based on public
            materials. It does not represent argenx, its partners or their internal performance.
          </p>
          <h3>Evidence levels</h3>
          <p>
            Verified means a public page, document or video describes a service or action.
            Inferred means the connection is plausible and needs validation. Unknown means its
            existence, scope or interface could not be established. A public-facing screen
            cannot establish what happens in a back-office system.
          </p>
          <h3>Evidence boundaries</h3>
          <p>
            The nine screen references come from the public gMG app video and four publicly
            visible entry points. Product names, screenshots and marks belong to their
            respective owners. Source links may change and archived recruiting pages may close.
            No authenticated patient or staff system was accessed.
          </p>
          <h3>Clinical and commercial scope</h3>
          <p>
            The case covers U.S. generalized myasthenia gravis (gMG) and chronic inflammatory
            demyelinating polyneuropathy (CIDP) pathways, with a focus on VYVGART Hytrulo home
            starts. Actual eligibility, coverage and treatment decisions belong to authorized
            teams. This work provides no medical guidance. <Refs ids="sc iv" />
          </p>
          <h3>Assumptions</h3>
          <p>
            Event dates, pharmacy cadences, case notes, release thresholds, costs and volumes
            are illustrative. They describe decisions that can be tested. The local models use
            authored English phrases, and all actions stay local. No live patient systems,
            external models or outbound channels are connected.
          </p>
          <p>
            Portfolio inputs and reviewed checkpoints are retained in this browser when storage
            is available. Case notes are held in memory only. Use Reset in Investment to restore
            the plan.
          </p>
        </article>
      )}
      <Next to="overview">Return to the overview</Next>
    </>
  )
}
