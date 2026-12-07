import React, { useState } from 'react'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { useStudy, Group, Refs, Link } from './ui'
import { vendorText } from './VendorText'
import { barriers, pressures, objectives, investments, cohort, baseCase } from './portfolioData'
import { themes } from './opportunityThemes'
import { currentCue } from './cues'

const labels = (list) => list.map(({ id, title }) => [id, title])
const select = (items, id) => items.find((item) => item.id === id) ?? items[0]
// The filmed view retains the original grouping and row positions for the timed highlights.
const filmedGroups = [...new Set(barriers.map((b) => b.group))].map((question) => ({
  question,
  risks: barriers.filter((b) => b.group === question).map((b) => b.id),
}))
const byRisk = new Map(barriers.map((b) => [b.id, b]))
export function Barriers({ id }) {
  const { tour } = useStudy()
  const barrier = select(barriers, currentCue(tour)?.barrier ?? id)
  const GroupTitle = tour ? 'h3' : 'h2'
  return (
    <section className="barrier-study" data-focus="barriers">
      <p className="growth-lead">
        More referrals could mean longer waits for a person to help. Rebuilding the same
        technology for each indication could slow the next launch. I’d investigate both risks
        with U.S. teams. <Refs ids="vision role" />
      </p>
      <div className="risk-grid">
        <nav aria-label="Possible barriers to growth" className="risk-list">
          {(tour ? filmedGroups : pressures).map(({ question, risks }) => (
            <div key={question}>
              <GroupTitle>{question}</GroupTitle>
              {risks
                .map((key) => byRisk.get(key))
                .map((b) => (
                  <Link
                    key={b.id}
                    to={'challenges/barriers/' + b.id}
                    aria-current={b === barrier ? 'true' : undefined}
                    data-risk={b.id}
                  >
                    {b.name}
                    <ChevronRight size={17} aria-hidden="true" />
                  </Link>
                ))}
            </div>
          ))}
        </nav>
        <article key={barrier.id} className="risk-detail enter">
          <h2>
            {!tour && barrier.id === 'capacity'
              ? 'Where does the team’s time go?'
              : barrier.question}
          </h2>
          <p className="risk-context">
            {!tour && barrier.id === 'capacity'
              ? 'Nurse Case Managers work with patients and access specialists work with practices. I’d look at how much time each team spends tracking down updates.'
              : barrier.known}{' '}
            <Refs ids={barrier.refs} />
          </p>
          <div className="risk-stakes">
            <h3>What could change at scale</h3>
            <p>{barrier.risk}</p>
          </div>
          <p className="risk-example">{barrier.moment}</p>
          <div className="risk-test">
            <h3>How I’d test it</h3>
            <p>{barrier.test}</p>
          </div>
          <p className="risk-decision">{barrier.decision}</p>
        </article>
      </div>
    </section>
  )
}

// Both lists divide the same track into equal rows. Paths connect their midpoints.
function Links({ goal }) {
  const cy = (i, list) => ((i + 0.5) * 420) / list.length
  return (
    <svg
      className="cap-paths"
      viewBox="0 0 110 420"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {[...objectives.filter((g) => g !== goal), goal].map((g) => {
        const y = cy(objectives.indexOf(g), objectives)
        return (
          <g key={g.id} className={g === goal ? 'primary-path' : ''}>
            {g.focus.map((k) => (
              <path
                key={k}
                vectorEffect="non-scaling-stroke"
                d={`M0,${y} C48,${y} 54,${cy(
                  themes.findIndex((t) => t.id === k),
                  themes,
                )} 110,${cy(
                  themes.findIndex((t) => t.id === k),
                  themes,
                )}`}
              />
            ))}
          </g>
        )
      })}
    </svg>
  )
}
export function CapabilityMap({ id }) {
  const { tour } = useStudy()
  const goal = select(objectives, currentCue(tour)?.goal ?? id)
  return (
    <section className="portfolio-map" data-focus="growthMap">
      <h2 className="map-title">What would each goal take?</h2>
      <div className="cap-system">
        <div className="map-flow">
          <h3 className="goal-label">Patient and program goals</h3>
          <h3 className="cap-label">Digital capabilities</h3>
          <nav className="goal-choice" aria-label="Portfolio goals">
            {objectives.map((g) => (
              <Link
                key={g.id}
                data-goal={g.id}
                aria-current={g === goal ? 'true' : undefined}
                to={'opportunities/map/' + g.id}
              >
                <span>{g.title}</span>
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            ))}
          </nav>
          <Links goal={goal} />
          <ul className="cap-rail" aria-label={'Capabilities for ' + goal.title}>
            {themes.map((t) => (
              <li key={t.id} data-cap={t.id} data-connected={goal.focus.includes(t.id)}>
                <i aria-hidden="true" />
                <span>{t.title}</span>
                {goal.focus.includes(t.id) && (
                  <span className="growth-sr">, relevant to this goal</span>
                )}
              </li>
            ))}
          </ul>
        </div>
        <article className="goal-story" aria-live="polite" aria-atomic="true">
          <div key={goal.id} className="enter">
            <h2>{goal.question}</h2>
            <p className="goal-bet">{goal.bet}</p>
            <dl>
              <div className="goal-systems">
                <dt>Where I’d start</dt>
                <dd>
                  {vendorText(goal.tools)} <Refs ids={goal.refs} />
                </dd>
              </div>
              <div className="goal-impact">
                <dt>How I’d measure it</dt>
                <dd>{goal.measure}</dd>
              </div>
            </dl>
          </div>
        </article>
      </div>
      <div className="map-readout">
        <h3>{goal.barrier}</h3>
        <p>{goal.problem}</p>
      </div>
      <p className="note">
        The lines show which capabilities could support each goal. I’d confirm how the existing
        services share information with the teams that use them.
      </p>
    </section>
  )
}

const phases = [
  [
    'Establish the baseline',
    'Agree on what counts as a start, an interruption and a completed handoff. Check the baseline with patients, partners and Analytics.',
    'Can we distinguish a service gap from a reporting gap?',
  ],
  [
    'Prove a change in one program',
    'Choose the smallest change that could address the cause. Compare patient effort, follow-through, cost and staff adoption with the prior process.',
    'Do patients benefit after accounting for exceptions and extra review?',
  ],
  [
    'Extend what works',
    'Have a second program adopt the capability. Compare setup time and operating cost, and adapt content, permissions and access rules locally.',
    'Does the benefit hold in another patient population?',
  ],
]
export function Priorities({ id }) {
  const { tour } = useStudy()
  const item = select(investments, currentCue(tour)?.priority ?? id)
  return (
    <section className="priorities" data-focus="priorities">
      <div className="handoff-intro">
        <h2 className="experience">
          Which investment would help patients now and make the next launch easier?
        </h2>
        <p className="approach">
          I’d start with access. If patients get help sooner, I’d look for a second program that
          could reuse the change.
        </p>
      </div>
      <Group
        prefix="opportunities/priorities"
        items={labels(investments)}
        value={item.id}
        label="Investment options"
      />
      <article className="priority-case enter" key={item.id}>
        <div className="decision-copy">
          <h2>{item.headline}</h2>
          <p className="decision-signal">{item.signal}</p>
          <p className="decision-choice">{item.choice}</p>
        </div>
        <dl className="tradeoffs">
          {[
            ['Reach and reuse', item.reach],
            ['Effort, cost and risk', item.effort],
            ['Evidence of value', item.proof],
            ['When I’d reconsider', item.change],
          ].map(([title, description]) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
      </article>
      <div className="growth-roadmap">
        <h2>How I’d sequence the work</h2>
        <ol>
          {phases.map(([title, detail, q]) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{detail}</p>
              <p>{q}</p>
            </li>
          ))}
        </ol>
        <p className="growth-ownership">
          <strong>Who decides what to share?</strong> I’d bring patient and partner feedback to
          Patient Services, check feasibility with Digital Technology and agree on outcomes with
          Analytics. Before recommending a shared investment, I’d ask the next program what it
          could adopt and what it would need to change. <Refs ids="role role2" />
        </p>
      </div>
    </section>
  )
}

const fmt = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })
const levers = [
  ['referrals', 'Patients referred', 500, 3000, 100, ''],
  ['start', 'Start within 60 days', 20, 100, 1, '%'],
  ['stay', 'Still on treatment at six months', 20, 100, 1, '%'],
  ['minutes', 'Admin time per referral', 5, 60, 5, ' min'],
]
const initial = cohort(baseCase)
function difference(n) {
  return n === 0 ? 'No change' : fmt(Math.abs(n)) + (n > 0 ? ' more' : ' fewer')
}
export function GrowthModel() {
  const { tour } = useStudy()
  const [inputs, update] = useState(() => ({ ...baseCase, start: 75 }))
  const values = tour
    ? { ...baseCase, start: currentCue(tour)?.startRate ?? baseCase.start }
    : inputs
  const { started, retained, hours } = cohort(values)
  const delta = retained - initial.retained
  const newStarts = started - initial.started
  const patients = [
    ['Referred', values.referrals],
    ['Started within 60 days', started],
    ['On treatment six months after starting', retained],
  ]
  return (
    <section className="growth-model" data-focus="model">
      <h2>If more patients start, can support teams keep up?</h2>
      <p className="model-assumptions">
        Imagine 1,000 U.S. referrals. At a 70% start rate, 700 patients start treatment. If 80%
        continue, 560 are still on treatment six months later. That’s the baseline for this
        example.
      </p>
      <div className="cohort-comparison" aria-live="polite" aria-atomic="true">
        <p className="model-change">
          {delta ? (
            <>
              <b>
                {difference(delta)} {Math.abs(delta) === 1 ? 'patient' : 'patients'}
              </b>{' '}
              on treatment at six months
            </>
          ) : (
            <>
              An unchanged total of <b>{fmt(initial.retained)} patients</b> on treatment at six
              months
            </>
          )}
          {newStarts ? (
            <>
              {' '}
              and{' '}
              <b>
                {difference(newStarts)} {Math.abs(newStarts) === 1 ? 'hour' : 'hours'}
              </b>{' '}
              of first-month follow-up.
            </>
          ) : (
            ' with no change in first-month follow-up hours.'
          )}
        </p>
        <p className="workload">
          With {fmt(values.referrals)} referrals and a {values.start}% start rate, intake takes{' '}
          <b>{fmt(hours)} hours</b>. At one hour per new patient, follow-up takes{' '}
          <b>{fmt(started)} hours</b>.
        </p>
      </div>
      <div className="model-grid">
        <fieldset className="model-inputs">
          <legend>Assumptions</legend>
          {levers.map(([k, label, min, max, step, unit]) => (
            <div className="model-control" key={k} data-input={k}>
              <label htmlFor={'model-' + k}>{label}</label>
              <output htmlFor={'model-' + k}>
                {fmt(values[k])}
                {unit}
              </output>
              <input
                type="range"
                id={'model-' + k}
                min={min}
                max={max}
                step={step}
                value={values[k]}
                disabled={!!tour}
                style={{ '--filled': ((values[k] - min) / (max - min)) * 100 + '%' }}
                aria-valuetext={fmt(values[k]) + unit}
                onChange={(e) => update({ ...inputs, [k]: e.target.valueAsNumber })}
              />
            </div>
          ))}
        </fieldset>
        <div className="model-results">
          <figure>
            <figcaption>Patients in the same cohort</figcaption>
            {patients.map(([title, value], i) => (
              <div key={title} className="volume-row" data-step={i}>
                <div>
                  <span>{title}</span>
                  <strong>{fmt(value)}</strong>
                </div>
                <div aria-hidden="true" className="volume-track">
                  <i style={{ width: (100 * value) / values.referrals + '%' }} />
                </div>
              </div>
            ))}
          </figure>
        </div>
      </div>
      <details className="model-method">
        <summary>How the comparison works</summary>
        <div className="detail">
          <p>
            <strong>Starting assumptions</strong> Of 1,000 patients referred, 70% start within
            60 days. Of those 700, 80% are still on treatment six months after their own start
            date. At 30 minutes per referral, intake takes 500 hours. One hour of follow-up per
            starter adds 700 hours in the first month of support.
          </p>
          <p>
            <strong>Current estimate</strong> {fmt(values.referrals)} × {values.start}% ×{' '}
            {values.stay}% gives about {fmt(retained)} patients. {fmt(values.referrals)} ×{' '}
            {values.minutes} minutes ÷ 60 gives {fmt(hours)} hours. Counts round after
            multiplication.
          </p>
          <p>
            Each referral represents one patient. This comparison assumes complete follow-up. In
            practice, I’d report unknown outcomes separately and agree on treatment status with
            each program. Intake and first-month follow-up exclude clinical care, longer-term
            support and other staff responsibilities.
          </p>
          <p>
            These figures describe one cohort. They cannot be added to the global 50,000 target
            or used to attribute changes to a specific digital service.
          </p>
        </div>
      </details>
    </section>
  )
}
