import React, { useState } from 'react'
import {
  ListChecks,
  Network,
  GitBranch,
  GraduationCap,
  ClipboardList,
  Waypoints,
  PanelsTopLeft,
  Download,
  ArrowRight,
} from 'lucide-react'
import { useApp, Head, Tabs, Range, Facts, Next, Select, money, num, pct, mm, csv } from './ui'
import {
  model,
  byId,
  initiatives,
  fields,
  recommend,
  recommendation,
  score,
  toggle,
  weights,
} from './model'
const icons = [
    ListChecks,
    Network,
    GitBranch,
    GraduationCap,
    ClipboardList,
    Waypoints,
    PanelsTopLeft,
  ],
  pal = ['#005747', '#009585', '#6ccfbe', '#d1c2ee', '#9680c9', '#e4b151', '#a1bec5']
const formats = {
  n: num,
  '%': (n) => n + '%',
  $: money,
  min: (n) => n + ' min',
  d: (n) => n + ' days',
}
const pc = (v) => (v == null ? '—' : pct(v))
export const results = (c) => [
  ['Setup investment', money(c.setup)],
  ['Year-one cost', money(c.total)],
  ['Cost per enrolled case', money(c.per)],
  ['Annual hours recovered', num(c.hours)],
  ['Capacity in FTEs', c.fte.toFixed(2)],
  ['Annual capacity value', money(c.value)],
  ['Year-one economic ROI', pc(c.roi)],
  ['Three-year economic ROI', pc(c.roi3)],
  ['Year-one cash ROI', pc(c.cashRoi)],
  ['Economic payback', c.payback !== null ? c.payback.toFixed(1) + ' years' : 'None'],
]
export function exportPlan(m) {
  const c = model(m)
  csv('first-dose-investment.csv', [
    ['First-dose cost scenario', 'Kai Takeuchi', 'Planning assumptions only'],
    ['Recommendation', recommendation(m)],
    ['Planning budget', m.budget],
    ['Balance', c.bal],
    ['Priority', m.priority],
    [],
    ['Initiative', 'Status', 'Setup USD', 'Owner', 'Approach', 'Prerequisites', 'Gate'],
    ...initiatives.map((p) => [
      p.name,
      m.chosen.includes(p.id) ? 'Included' : 'Deferred',
      p.cost,
      p.owner,
      p.mode,
      p.deps.map((id) => byId[id].name).join(' + '),
      p.gate,
    ]),
    [],
    ['Model input', 'Value'],
    ...fields.map(([k, l]) => [l, m[k]]),
    [],
    ['Modeled outcome', 'Value'],
    ...results(c),
    ['Additional known statuses', num(c.resolved)],
    ['Possible change in mean days', c.delta.toFixed(2)],
    ['Contact volume cap', c.capacity + ' admin hours'],
    [
      'Method',
      'Steady-state annual capacity, no ramp or discount. See Business case for equations.',
    ],
  ])
}
function Allocation() {
  const { m, update, open, go } = useApp(),
    c = model(m),
    [applied, set] = useState(false)
  return (
    <>
      <p className="casecontext">
        I’d start with the referral review and get a cost estimate from Finance. I used a $2
        million example to compare later options. The amounts below are planning assumptions.
      </p>
      <div className="twopane ledger">
        <div>
          <div className="fundrow fundhead">
            <span />
            <span>Initiative</span>
            <span>Effort</span>
            <span>Setup cost</span>
          </div>
          {initiatives.map((p, i) => {
            const I = icons[i],
              on = m.chosen.includes(p.id)
            return (
              <div
                key={p.id}
                className={'fundrow ' + (on ? 'selected' : '')}
                data-guide={'fund-' + p.id}
              >
                <input
                  type="checkbox"
                  checked={on}
                  aria-label={p.name}
                  onChange={() => update({ chosen: toggle(m.chosen, p.id) })}
                />
                <button onClick={() => open('initiative', p)}>
                  <I />
                  <span>{p.name}</span>
                </button>
                <span>{p.months} mo</span>
                <span>{mm(p.cost)}</span>
              </div>
            )
          })}
          <p className="muted detailnote">
            Select an initiative to see who owns it and what would justify expansion. Selecting
            work includes its prerequisites.
          </p>
        </div>
        <aside className="inspector" data-guide="budget">
          <Range
            label="Planning budget"
            id="envelope"
            min={250000}
            max={3500000}
            step={50000}
            value={m.budget}
            format={mm}
            set={(v) => update({ budget: v })}
          />
          <div className="budgetbar" aria-label="Allocation by initiative">
            {initiatives.map(
              (p, i) =>
                m.chosen.includes(p.id) && (
                  <i
                    key={p.id}
                    title={p.name}
                    style={{
                      width: pct(p.cost / Math.max(m.budget, c.setup)),
                      background: pal[i],
                    }}
                  />
                ),
            )}
            {m.extra > 0 && (
              <i
                title="Additional setup"
                style={{
                  width: pct(m.extra / Math.max(m.budget, c.setup)),
                  background: '#536d73',
                }}
              />
            )}
          </div>
          <Facts
            pairs={[
              ['Scenario cost', mm(c.setup)],
              [
                c.bal < 0 ? 'Over budget' : 'Balance',
                <b className={c.bal < 0 ? 'red' : ''}>{mm(Math.abs(c.bal))}</b>,
              ],
            ]}
          />
          <h3>What I’d recommend</h3>
          <p className="pull small">{recommendation(m)}</p>
          <button
            className="primary"
            disabled={!m.chosen.length || c.bal < 0}
            onClick={() => go('roadmap/portfolio')}
          >
            View scenario roadmap <ArrowRight size={17} />
          </button>
        </aside>
      </div>
      <div className="twocol note">
        <div>
          <h2>How priorities change</h2>
          <p>
            Weight patient value, evidence and reuse. The ranking uses judgment scores from 1 to
            5. The suggested plan fits dependencies and setup costs into the available budget.
          </p>
          <div className="actions">
            <Select
              label="Priority"
              options={[
                ['evidence', 'Evidence first'],
                ['patient', 'Patient impact first'],
                ['scale', 'Reuse first'],
              ]}
              value={m.priority}
              set={(v) => {
                update({ priority: v })
                set(false)
              }}
            />
            <button
              className="secondary"
              onClick={() => {
                update({ chosen: recommend({ ...m, budget: m.budget - m.extra }) })
                set(true)
              }}
            >
              Apply ranking
            </button>
          </div>
          <p className="muted" role="status">
            {weights[m.priority]
              .map((v, i) => pct(v) + ' ' + ['patient value', 'evidence', 'reuse'][i])
              .join(' · ')}
            {applied ? ' · Ranking applied' : ''}
          </p>
        </div>
        <div className="bars">
          {[...initiatives]
            .sort((a, b) => score(b, m.priority) - score(a, m.priority))
            .map((p) => (
              <button key={p.id} className="barrow" onClick={() => open('initiative', p)}>
                <span>{p.name}</span>
                <span className="barspace">
                  <i style={{ width: pct(score(p, m.priority) / 5) }} />
                </span>
                <b>{score(p, m.priority).toFixed(2)}</b>
              </button>
            ))}
        </div>
      </div>
    </>
  )
}
function Business() {
  const { m, update } = useApp(),
    c = model(m)
  return (
    <>
      <div className="twopane business">
        <div>
          <h2>Operating assumptions</h2>
          <p>
            All inputs are editable planning estimates. The financial model gives no credit for
            additional prescriptions or new revenue.
          </p>
          {[
            ['Workload', 0, 6],
            ['Efficiency and costs', 6, 13],
            ['Visibility and time to treatment', 13, 18],
          ].map(([title, start, end]) => (
            <section key={title}>
              <h3>{title}</h3>
              <div className="ranges">
                {fields.slice(start, end).map(([id, label, min, max, step, fmt]) => (
                  <Range
                    key={id}
                    id={'range-' + id}
                    label={label}
                    min={min}
                    max={id === 'volume' ? m.eligible : max}
                    step={step}
                    format={formats[fmt]}
                    value={m[id]}
                    set={(v) =>
                      update({
                        [id]: v,
                        ...(id === 'eligible' && v < m.volume ? { volume: v } : {}),
                      })
                    }
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
        <aside className="inspector sticky" data-guide="outcomes">
          <h2>Modeled value</h2>
          <Facts pairs={results(c)} />
          <h3>Patient outcomes to test</h3>
          <Facts
            pairs={[
              ['Known status', m.baseline + '% → ' + c.known.toFixed(1) + '%'],
              ['Additional known statuses', num(c.resolved)],
              ['Mean time to start', m.wait + ' → ' + c.delay.toFixed(1) + ' days'],
            ]}
          />
          <p className="muted">
            {c.hours <= 0
              ? 'No positive capacity gain under these inputs.'
              : m.paid === 0
                ? 'Staff capacity has value. No payroll reduction is assumed.'
                : 'Cash impact requires a Finance-approved change in actual spending.'}{' '}
            Visibility and start-time effects are separate assumptions.
          </p>
        </aside>
      </div>
      <details className="methods" open>
        <summary>Calculation notes</summary>
        <div className="twocol">
          <div>
            <h3>Time and capacity</h3>
            <p>
              The lower of annual review hours ({num(c.work)}) and administrative capacity (
              {num(c.capacity)}) limits the opportunity. Capacity is team size × 1,680
              productive hours × administrative share.
            </p>
            <p>
              Net hours equal the smaller pool × adoption × (avoided share × capability factor −
              review minutes ÷ original minutes). The factor is 1 with assistance, 0.4 with
              rules alone, and 0 without either. Without a workflow change there is no new
              review cost.
            </p>
            <p>
              Annual value is net hours × loaded cost. One FTE represents 1,680 productive
              hours. Negative hours reflect added work.
            </p>
          </div>
          <div>
            <h3>Cost and outcomes</h3>
            <p>
              Setup equals selections plus extra costs. Annual operating costs start when work
              extends beyond the referral review. ROI divides capacity value less cost by total
              cost for the same period. Cash ROI counts only the chosen share of positive value.
              Payback divides setup by value less annual operations.
            </p>
            <p>
              With partner exchange, extra known statuses equal enrolled cases × unknown share ×
              resolution × adoption. With follow-up rules, potential days saved equal avoidable
              share × adoption × days removed, capped at baseline days.
            </p>
            <p>
              Constant annual volume, immediate steady use, no discounting or ramp. Delayed
              adoption lowers returns. Compare mean days here with pilot medians and tails
              separately.
            </p>
          </div>
        </div>
      </details>
    </>
  )
}
function Sensitivity() {
  const { m, update } = useApp(),
    [id, set] = useState('adoption'),
    field = fields.find((f) => f[0] === id),
    [, name, min, max, step, fmt] = field,
    values = Array.from(
      { length: 7 },
      (_, i) => Math.round((min + ((max - min) * i) / 6) / step) * step,
    )
  const variants = values.map((v) => [v, model({ ...m, [id]: v })]),
    limit = Math.max(...variants.map(([, c]) => Math.abs(c.net)), 1)
  return (
    <>
      <div className="split linehead">
        <h2>What changes the decision?</h2>
        <Select
          label="Variable"
          value={id}
          set={set}
          options={fields.filter(([k]) =>
            ['adoption', 'review', 'auto', 'rate', 'run', 'staff', 'minutes'].includes(k),
          )}
        />
      </div>
      <p className="lead">
        Change one assumption while holding the portfolio fixed. Select a row to use that value
        throughout the case.
      </p>
      <div className="scrolltable">
        <table>
          <thead>
            <tr>
              <th>{name}</th>
              <th>Annual value after operations</th>
              <th>Net hours</th>
              <th>3-year ROI</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {variants.map(([v, c]) => (
              <tr key={v} className={m[id] === v ? 'selected' : ''}>
                <td>
                  <b>{formats[fmt](v)}</b>
                </td>
                <td>
                  <div className="sensitivity">
                    <span className="balance">
                      <i
                        style={{
                          width: (Math.abs(c.net) / limit) * 50 + '%',
                          [c.net < 0 ? 'right' : 'left']: '50%',
                          background: c.net < 0 ? '#b5794f' : 'var(--teal)',
                        }}
                      />
                    </span>
                    {money(c.net)}
                  </div>
                </td>
                <td>{num(c.hours)}</td>
                <td>{pc(c.roi3)}</td>
                <td>
                  <button className="textlink" onClick={() => update({ [id]: v })}>
                    {m[id] === v ? 'Selected' : 'Use value'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="twocol note">
        <div>
          <h3>Current assumption</h3>
          <p className="pull">
            {name} · {formats[fmt](m[id])}
          </p>
        </div>
        <div>
          <h3>Where the case breaks</h3>
          <p>
            {!model(m).share
              ? 'Fund a workflow change to test the time benefit.'
              : model(m).net <= 0
                ? 'Annual capacity value does not cover ongoing costs. Keep the work in discovery.'
                : model(m).roi3 < 0
                  ? 'Recurring value covers operations, but setup costs remain unrecovered at year three.'
                  : 'The modeled three-year return is positive. Validate adoption and review time before committing.'}
          </p>
        </div>
      </div>
    </>
  )
}
export function Investment() {
  const { parts, go, open } = useApp(),
    tab = parts[1] || 'allocation'
  return (
    <>
      <Head title="Costs and trade-offs">
        <button className="textlink" onClick={() => open('reset')}>
          Reset
        </button>
        <button className="primary" onClick={() => open('export')}>
          Export scenario <Download size={17} />
        </button>
      </Head>
      <Tabs
        active={tab}
        change={(v) => go('investment/' + v, true)}
        items={[
          ['allocation', 'Scenario'],
          ['business', 'Business case'],
          ['sensitivity', 'Sensitivity'],
        ]}
      />
      {tab === 'business' ? (
        <Business />
      ) : tab === 'sensitivity' ? (
        <Sensitivity />
      ) : (
        <Allocation />
      )}
      <Next to="roadmap">Plan the first 90 days</Next>
    </>
  )
}
