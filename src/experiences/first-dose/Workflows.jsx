import React, { useState, useEffect } from 'react'
import {
  ShieldCheck,
  ClipboardList,
  Files,
  UserRoundCheck,
  ShieldAlert,
  Clock3,
  FileCheck2,
  PauseCircle,
  ArrowRight,
  Check,
  RefreshCw,
  Download,
  ChevronRight,
} from 'lucide-react'
import { Graph, Legend } from './Graph'
import { useApp, Head, Tabs, Select, Link, Next, Refs, Facts, Range, pct, csv } from './ui'
import { ReleaseCheck } from './PilotPanels'
import { openCase, processReport } from './pilot'
import { rules, inputs, analyze, examples, evaluate, topics } from './engine'
const nodes = [
  ['input', 'Source event', Files, 0, 45],
  ['guard', 'Safety & consent', ShieldCheck, 1, 45],
  ['safety', 'Safety intake', ShieldAlert, 2, 24],
  ['check', 'Match history', ClipboardList, 2, 49],
  ['hold', 'Hold outreach', PauseCircle, 2, 75],
  ['task', 'Assign owner', UserRoundCheck, 3, 24],
  ['exception', 'Reconcile', Clock3, 3, 50],
  ['audit', 'Update record', FileCheck2, 3, 78],
]
const links = [
  ['input', 'guard'],
  ['guard', 'safety'],
  ['guard', 'check'],
  ['guard', 'hold'],
  ['check', 'task'],
  ['check', 'exception'],
  ['check', 'audit'],
  ['check', 'hold'],
]
const nodeInfo = {
  input: [
    'Source event',
    'Keep the partner key, source, event time, receipt time and purpose. A late file can describe an earlier event.',
  ],
  guard: [
    'Safety and consent',
    'Escalate potential safety concerns immediately. Verify identity and purpose before any routine outreach.',
  ],
  check: [
    'Match history',
    'Check the partner event key, pending contacts and conflicting evidence before writing a change.',
  ],
  safety: [
    'Safety intake',
    'Preserve the original statement. The approved safety process runs independently of marketing or routine contact permissions.',
  ],
  hold: [
    'Hold outreach',
    'Suppress routine contact when permission or identity is uncertain, or another call already has an owner.',
  ],
  task: [
    'Assign owner',
    'Route the next check to the team that can act. Keep a due time and require acknowledgment.',
  ],
  exception: [
    'Reconciliation',
    'Compare the expected reporting window with the time since the event. Ask the partner to reconcile discrepancies.',
  ],
  audit: [
    'Update record',
    'Record the dated source and receipt time separately. Close only the task supported by the evidence.',
  ],
}
const bools = [
  ['match', 'Identity matched'],
  ['consent', 'Permission verified'],
  ['open', 'Same-purpose call booked'],
  ['repeat', 'Event already processed'],
  ['safety', 'Possible safety concern'],
]
function Toggle({ v, set, label, disabled = false }) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={v}
        onChange={(e) => set(e.target.checked)}
        disabled={disabled}
      />
      {label}
    </label>
  )
}
function Routing({ kind }) {
  const { go } = useApp(),
    [x, set] = useState(() => inputs(kind)),
    [node, inspect] = useState(''),
    [audit, record] = useState([]),
    [ledger, commit] = useState(openCase)
  const { decision: out, state: pending } = processReport(ledger, x),
    previouslySeen = ledger.receipts.some(
      (row) => row.key === JSON.stringify([x.partner, x.event]),
    ),
    last = out.path.at(-1),
    current = node || last
  function update(q) {
    set({ ...x, ...q })
    inspect('')
  }
  function apply() {
    record([
      {
        event: rules[x.event][0],
        owner: out.owner,
        title: out.title,
        code: out.code,
        partner: x.partner,
      },
      ...audit,
    ])
    commit(pending)
    inspect('')
  }
  return (
    <>
      <div className="toolbar routeinputs">
        <Select
          label="Incoming event"
          value={kind}
          set={(v) => go('workflows/routing/' + v, true)}
          options={Object.entries(rules).map(([k, [t]]) => [k, t])}
        />
        <Select
          label="Partner window"
          value={x.partner}
          set={(v) => update({ partner: v })}
          options={[
            ['a', 'Pharmacy A · 2 days'],
            ['b', 'Pharmacy B · 7 days'],
          ]}
        />
        <button
          className="textlink"
          onClick={() => {
            set(inputs(kind))
            inspect('')
            record([])
            commit(openCase())
          }}
        >
          Reset case
        </button>
      </div>
      {kind === 'quick' && <ReleaseCheck />}
      <div className="twopane">
        <div>
          <Graph
            route
            label="Proposed handoff workflow"
            cols={['Intake', 'Checks', 'Routing', 'Resolution']}
            nodes={nodes.map((n) => [...n, out.path.includes(n[0]) ? 'visited' : 'idle'])}
            selected={current}
            edges={links.map(([a, b]) => [
              a,
              b,
              out.path.includes(a) && out.path[out.path.indexOf(a) + 1] === b ? 0 : 1,
            ])}
            onSelect={inspect}
          />
          <Legend labels={['Selected route', 'Other paths']} />
        </div>
        <aside className="inspector routeout" data-guide="route-out">
          <h2>
            <em>{current === last ? out.title : nodeInfo[current][0]}</em>
          </h2>
          {current === last ? (
            <>
              <Facts
                pairs={[
                  ['Owner', out.owner],
                  ['Due', out.due],
                ]}
              />
              <p>{out.action}</p>
              <p className="muted">{out.reason}</p>
              <button className="primary" onClick={apply} data-guide="record">
                Record decision <Check size={17} />
              </button>
            </>
          ) : (
            <>
              <p>{nodeInfo[current][1]}</p>
              <p>
                {current === 'input'
                  ? rules[x.event][2]
                  : out.path.includes(current)
                    ? 'This check is active for the current event.'
                    : 'This branch is inactive for the current event.'}
              </p>
              <button className="textlink" onClick={() => inspect('')}>
                View decision <ArrowRight size={16} />
              </button>
            </>
          )}
        </aside>
      </div>
      <div className="twocol note">
        <div>
          <h3>Case conditions</h3>
          <p>{rules[kind][2]}</p>
          <div className="checkgrid">
            {bools.map(([k, l]) => (
              <Toggle
                key={k}
                label={l}
                v={k === 'repeat' ? previouslySeen || x[k] : x[k]}
                disabled={
                  (k === 'repeat' && previouslySeen) ||
                  (k === 'open' && kind === 'duplicate') ||
                  (k === 'consent' && kind === 'permission') ||
                  (k === 'safety' && kind === 'safety')
                }
                set={(v) => update({ [k]: v })}
              />
            ))}
          </div>
          <Range
            label="Time since event"
            id="elapsed"
            min={0}
            max={14}
            value={x.elapsed}
            format={(v) => v + (v === 1 ? ' day' : ' days')}
            set={(v) => update({ elapsed: v })}
          />
        </div>
        <div>
          <h3>Decision log</h3>
          {audit.length ? (
            <>
              {audit.map((a, i) => (
                <div className="logrow" key={i}>
                  <b>
                    {audit.length - i}. {a.title}
                  </b>
                  <span>
                    {a.owner} · {a.event}
                  </span>
                </div>
              ))}
              <button
                className="textlink"
                onClick={() =>
                  csv('decision-log.csv', [
                    ['Event', 'Handling', 'Owner', 'Code', 'Partner'],
                    ...audit.map((a) => [
                      a.event,
                      a.title,
                      a.owner,
                      a.code,
                      a.partner.toUpperCase(),
                    ]),
                  ])
                }
              >
                Export log <Download size={16} />
              </button>
            </>
          ) : (
            <p>
              Record a decision to check repeat handling. This log stays in the open case. No
              message leaves the browser.
            </p>
          )}
          <p className="muted">
            Proposed service windows and routing policy. Validate permissions, partner terms and
            safety procedures before use. <Refs ids="safe guide form" />
          </p>
        </div>
      </div>
    </>
  )
}
const apps = [
  [
    'missing',
    'Enrollment completeness',
    'Compare each page by hand.',
    'Flag an absent signature and prepare one office request.',
    'Practice verifies the original form.',
    'Repeat requests per enrollment',
  ],
  [
    'delivery',
    'Case preparation',
    'Read shipment and training notes in different queues.',
    'Extract the last update and identify the unresolved question.',
    'Cite the source and let a nurse correct it.',
    'Minutes to prepare a case',
  ],
  [
    'start',
    'Call summary',
    'Reconstruct the conversation from notes.',
    'Extract the start statement and preserve the open payer issue.',
    'Confirm date and attribution before saving.',
    'Corrections per summary',
  ],
  [
    'training',
    'Next action',
    'Look up contact preference and open appointments.',
    'Propose one owner and a callback window.',
    'Check permission and clinician boundaries.',
    'Time to accepted task',
  ],
  [
    'duplicate',
    'Duplicate outreach',
    'Review multiple call logs.',
    'Compare purpose and appointment ownership.',
    'A nurse decides whether to hold the second call.',
    'Repeat contacts per 100 cases',
  ],
  [
    'sentiment',
    'Patient sentiment',
    'Read every note for unresolved frustration.',
    'Surface possible concern beside the original words.',
    'Never score a person or change eligibility.',
    'Unresolved concerns after follow-up',
  ],
  [
    'safety',
    'Safety escalation',
    'Review inbound notes for potential safety concerns.',
    'Prioritize a possible report for immediate human review.',
    'Keep established intake running for every note.',
    'Missed reports and time to handoff',
  ],
  [
    'insights',
    'Operating insights',
    'Manually group reasons for repeat work.',
    'Count recurring themes and reveal uncertain classifications.',
    'Review sample quality and suppress small real cohorts.',
    'Hours to identify a recurring issue',
  ],
]
function Review({ kind, typing, paused }) {
  const { go } = useApp(),
    e = examples[kind],
    [text, set] = useState(e[1]),
    [block, hold] = useState(false),
    [safety, flag] = useState(false),
    [duplicate, dup] = useState(kind === 'duplicate'),
    [draft, edit] = useState(''),
    [saved, save] = useState('')
  const custom = text !== e[1],
    analysis = analyze(text, { safety, block, duplicate }),
    a = analysis,
    hard = !a.draft
  const extra =
    custom || a.label === 'duplicate'
      ? ''
      : kind === 'missing'
        ? 'The prescriber signature is absent from the submitted page. Please check for a signed copy and return it through the approved channel.'
        : kind === 'start'
          ? 'The caller reports starting Monday. The access team still has an open payer review. Confirm the calendar date and maintain both records.'
          : ''
  const suggestion = extra || a.draft
  useEffect(() => {
    edit(suggestion)
    save('')
  }, [text, block, safety, duplicate, suggestion])
  useEffect(() => {
    if (typing) set('')
  }, [typing])
  useEffect(() => {
    if (!typing || paused || text === e[1]) return
    const t = setTimeout(() => set(e[1].slice(0, text.length + 1)), text.length ? 44 : 900)
    return () => clearTimeout(t)
  }, [typing, paused, text])
  return (
    <>
      <div className="toolbar">
        <Select
          label="Review case"
          value={kind}
          set={(k) => go('workflows/review/' + k, true)}
          options={Object.entries(examples).map(([k, x]) => [k, x[0]])}
        />
        <button
          className="textlink"
          onClick={() => {
            set(e[1])
            flag(false)
            hold(false)
            dup(kind === 'duplicate')
            edit(suggestion)
            save('')
          }}
        >
          Restore note
        </button>
      </div>
      <div className="reviewgrid">
        <div>
          <h2>Source record</h2>
          <label className="field">
            Contact note · A
            <textarea
              data-guide="case-note"
              maxLength={1600}
              value={text}
              onChange={(ev) => {
                set(ev.target.value)
                if (!custom) dup(false)
              }}
            />
          </label>
          <p className="muted">
            Use a practice example without personal details. Text stays in this browser session.
          </p>
          {!custom && (
            <div className="excerpt">
              <b>{e[2]} · B</b>
              <p>{e[3]}</p>
            </div>
          )}
          <div className="checkstack">
            <Toggle v={block} set={hold} label="Permission unavailable" />
            <Toggle v={duplicate} set={dup} label="Existing same-purpose appointment" />
            <Toggle v={safety} set={flag} label="Flag for safety review" />
          </div>
        </div>
        <aside data-guide="review-result">
          <div className="split">
            <h2>
              <em>{topics[a.label]}</em>
            </h2>
            <span className="muted">{a.reason}</span>
          </div>
          <Facts
            pairs={[
              ['Assigned to', a.owner],
              [
                'Language cue',
                a.tone === 'concern'
                  ? 'Possible concern'
                  : a.tone === 'appreciation'
                    ? 'Appreciation'
                    : 'Unclear',
              ],
            ]}
          />
          <p>{a.action}</p>
          {text.trim() && (
            <div className="excerpt">
              <b>Supporting text · A</b>
              <p>
                “{text.trim().slice(0, 260)}
                {text.trim().length > 260 ? '…' : ''}”
              </p>
              {!custom && (
                <p>
                  {e[3]} <b>· B</b>
                </p>
              )}
            </div>
          )}
          {!hard ? (
            <label className="field" data-guide="case-draft">
              Review draft {custom ? '· A' : '· A, B'}
              <textarea
                aria-label="Review draft"
                value={draft}
                onChange={(e) => {
                  edit(e.target.value)
                  save('')
                }}
              />
            </label>
          ) : (
            <p className="warning">
              {a.label === 'safety'
                ? 'Routine drafting stopped. A safety specialist must assess the original words.'
                : 'Draft withheld until a reviewer resolves the uncertainty.'}
            </p>
          )}
          <div className="actions">
            <button
              className="primary"
              data-guide="accept-draft"
              disabled={!!saved || !text.trim() || (!hard && !draft.trim())}
              onClick={() =>
                save(
                  hard
                    ? 'Review flag recorded locally.'
                    : 'Review recorded locally. No communication was sent.',
                )
              }
            >
              {hard ? 'Mark for review' : 'Accept draft'} <Check size={17} />
            </button>
            {!hard && (
              <button
                className="textlink"
                onClick={() => save('Draft declined. The original record is unchanged.')}
              >
                Decline
              </button>
            )}
          </div>
          <p role="status">{saved}</p>
          <details>
            <summary>How this result was produced</summary>
            <p>
              Two local classifiers compare word patterns to 56 intent examples and 16 tone
              examples. The nearest topic was {topics[a.model].toLowerCase()}. A score of{' '}
              {a.score.toFixed(2)} measures similarity to training phrases. It is not a
              probability. Rules check safety, permission and conflicting language. The draft
              uses a template and the displayed evidence.
            </p>
            <Link className="textlink" to="workflows/evaluation">
              Inspect the evaluation <ArrowRight size={16} />
            </Link>
          </details>
        </aside>
      </div>
    </>
  )
}
function Evaluation() {
  const [rows, setRows] = useState(evaluate),
    pass = rows.filter((x) => x.pass).length,
    safe = rows.filter((x) => x.expected === 'safety'),
    [only, set] = useState(false),
    [ran, run] = useState(false)
  return (
    <>
      <div className="twocol note opening">
        <div>
          <h2>
            {pass} of {rows.length} examples matched
          </h2>
          <p>
            Two nearest-neighbor classifiers use weighted word frequencies. The routing test
            compares classifier output with the final result after rules. A similarity below
            0.29 or a margin below 0.055 sends the case to review.
          </p>
          <button
            className="secondary"
            onClick={() => {
              setRows(evaluate())
              run(true)
              set(false)
            }}
          >
            <RefreshCw size={16} /> Run evaluation
          </button>
          {ran && <p role="status">Completed {rows.length} local checks.</p>}
        </div>
        <div>
          <h3>Keep every note under human review</h3>
          <p>
            {safe.filter((x) => x.pass).length} of {safe.length} authored safety phrases were
            flagged. This small development set includes wording used to refine the rules. It
            cannot establish safety, accuracy on real cases or clinical readiness.
          </p>
          <p>
            Before any pilot, independently label a representative sample, test languages,
            review false negatives with Safety and time the full correction workflow.
          </p>
        </div>
      </div>
      <div className="split linehead">
        <h2>Case results</h2>
        <Toggle v={only} set={set} label="Show misses only" />
      </div>
      <div className="scrolltable">
        <table>
          <thead>
            <tr>
              <th>Contact note</th>
              <th>Expected</th>
              <th>Model</th>
              <th>After rules</th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((x) => !only || !x.pass)
              .map((x) => (
                <tr className={!x.pass ? 'miss' : ''} key={x.input}>
                  <td>{x.input}</td>
                  <td>{topics[x.expected]}</td>
                  <td>{topics[x.model]}</td>
                  <td>
                    {topics[x.predicted]} {x.pass ? '✓' : '· Miss'}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
function UseCases() {
  return (
    <>
      <div className="usecases">
        {apps.map(([k, t, b, a, g, m]) => (
          <Link key={k} to={k === 'insights' ? 'workflows/insights' : 'workflows/review/' + k}>
            <h3>{t}</h3>
            <div>
              <small>Manual step</small>
              {b}
            </div>
            <div>
              <small>With assistance</small>
              {a}
            </div>
            <div>
              <small>Review</small>
              {g}
            </div>
            <div>
              <small>Measure</small>
              {m}
            </div>
            <ChevronRight />
          </Link>
        ))}
      </div>
    </>
  )
}
function Insights() {
  const [items, set] = useState(Object.keys(examples)),
    rows = Object.entries(examples).map(([k, e]) => [k, e[1], analyze(e[1]).label]),
    included = rows.filter(([k]) => items.includes(k)),
    counts = included.reduce((a, [, , l]) => ({ ...a, [l]: (a[l] || 0) + 1 }), {})
  return (
    <div className="twocol insight">
      <div>
        <h2>Contact sample</h2>
        <p>Choose which notes enter the count.</p>
        {rows.map(([k, t]) => (
          <Toggle
            key={k}
            label={t}
            v={items.includes(k)}
            set={(on) => set(on ? [...items, k] : items.filter((x) => x !== k))}
          />
        ))}
      </div>
      <div>
        <h2>Reasons for contact</h2>
        <p>
          {included.length} example notes · {counts.unknown || 0} need classification
        </p>
        {Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .map(([k, n]) => (
            <div className="barrow" key={k}>
              <span>{topics[k]}</span>
              <span className="barspace">
                <i style={{ width: pct(n / included.length) }} />
              </span>
              <b>{n}</b>
            </div>
          ))}
        <p className="muted">
          These counts describe the selected examples only. Use minimum cohort sizes and privacy
          review for any operating report.
        </p>
      </div>
    </div>
  )
}
export function Workflows() {
  const { parts, go, tour } = useApp(),
    tab = parts[1] || 'routing',
    k = parts[2]
  return (
    <>
      <Head title="Who acts next?" />
      <Tabs
        items={[
          ['routing', 'Routing rules'],
          ['review', 'AI case review'],
          ['uses', 'Eight use cases'],
          ['insights', 'Operating insights'],
          ['evaluation', 'Evaluation'],
        ]}
        active={tab}
        change={(t) => go('workflows/' + t, true)}
      />
      {tab === 'routing' ? (
        <Routing key={k} kind={rules[k] ? k : 'delivery'} />
      ) : tab === 'review' ? (
        <Review
          key={k}
          kind={examples[k] ? k : 'missing'}
          typing={tour?.cue === 'note'}
          paused={!tour?.playing}
        />
      ) : tab === 'evaluation' ? (
        <Evaluation />
      ) : tab === 'insights' ? (
        <Insights />
      ) : (
        <UseCases />
      )}
      <Next to={tab === 'routing' ? 'workflows/review/missing' : 'investment'}>
        {tab === 'routing' ? 'Review a missing signature' : 'Compare costs and trade-offs'}
      </Next>
    </>
  )
}
