import React, { memo, useState } from 'react'
import { ArrowRight, FileText } from 'lucide-react'
import { Link, useApp, Refs, Next } from './ui'
import { patientStory } from './trajectory'
const example = patientStory('quick')
const dayRoute = (day) => 'journey/quick/CIDP/daily/' + day
const milestones = [
  [122, 287, 'Prescription', 0],
  [366, 195, 'First dose', example.first],
  [545, 288, 'Pharmacy record', example.logged],
  [787, 204, 'Team notified', example.seen],
]
const palette = ['#24cbb1', '#21afa7', '#009680', '#ad85ed', '#c0a1ec', '#ebb23e']
function filament(g, j) {
  const t = (j - 8) / 8
  const levels = [
    [-33, -25, -90, 59, -60],
    [20, 58, -20, -50, -165],
    [67, -70, 64, 56, 6],
    [-20, 123, -42, 103, -100],
    [32, 96, 30, -25, -48],
    [-40, -88, 117, -84, -126],
  ][g]
  const start = levels[0] + t * 35
  const pts = [[-40, 287 + start], ...milestones, [1020, 198 + levels[4] + t * 80]]
  return pts.reduce((d, [x, y], i) => {
    if (i === 0) return 'M' + x + ' ' + y
    const [a, b] = pts[i - 1],
      dx = x - a,
      dy = levels[i - 1] + t * (i === 1 ? 30 : 46),
      last = i === 5
    return (
      d +
      ' C ' +
      (a + dx * (0.38 + 0.08 * t)) +
      ' ' +
      (b + dy * 0.86) +
      ' ' +
      (x - dx * (0.41 - 0.1 * t)) +
      ' ' +
      (y + (last ? -20 : dy * 0.93)) +
      ' ' +
      x +
      ' ' +
      y
    )
  }, '')
}
const Wave = memo(function Wave() {
  const [hot, setHot] = useState(3)
  return (
    <div className="wave">
      <svg
        viewBox="0 0 940 498"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Quick Start example. Three days pass between the first dose and the report reaching My VYVGART Path."
      >
        <defs>
          <linearGradient id="fade">
            <stop stopColor="white" stopOpacity="0" />
            <stop offset=".11" stopColor="white" />
            <stop offset=".92" stopColor="white" />
            <stop offset="1" stopColor="white" />
          </linearGradient>
          <mask id="mask">
            <rect width="940" height="498" fill="url(#fade)" />
          </mask>
          <radialGradient id="shine">
            <stop stopColor="#13b8a0" stopOpacity=".55" />
            <stop offset="1" stopColor="#25c1a4" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g mask="url(#mask)" fill="none">
          {palette.map((c, i) => (
            <g key={i}>
              {Array.from({ length: i === 5 ? 5 : 18 }, (_, j) => (
                <path
                  d={filament(i, i === 5 ? j * 3 : j)}
                  key={j}
                  stroke={c}
                  strokeWidth={j % 6 === 2 ? 1.35 : 0.77}
                  opacity={j % 6 === 2 ? 0.41 : 0.245}
                />
              ))}
            </g>
          ))}
          {Array.from({ length: 27 }, (_, i) => {
            const p = filament(i % 6, i % 16)
            return (
              <circle key={i} r={i % 3 === 0 ? 2.65 : 2.1} fill={palette[i % 6]}>
                <animateMotion
                  dur={18 + (i % 8) * 2 + 's'}
                  begin={-((i * 0.794) % 1) * (18 + (i % 8) * 2) + 's'}
                  repeatCount="indefinite"
                  path={p}
                />
              </circle>
            )
          })}
        </g>
        {milestones.map(([x, y, n], i) => (
          <g key={n} transform={'translate(' + x + ',' + y + ')'}>
            <g className="halo" opacity={i === hot ? 1 : 0}>
              <circle r="105" fill="url(#shine)" />
              {[91, 76, 60, 44, 31].map((a, j) => (
                <circle key={a} r={a} fill="#12b698" opacity={0.055 + j * 0.028} />
              ))}
            </g>
            <path
              d={'M 0 ' + (i === 2 ? 18 : -18) + ' V ' + (i === 2 ? 66 : i === 3 ? -106 : -61)}
              stroke="#0d4049"
              strokeWidth="1.5"
            />
            <circle
              r={i === 3 ? 23 : 13}
              fill="white"
              stroke="#00483e"
              strokeWidth={i === 3 ? 7 : 5.8}
            />
          </g>
        ))}
      </svg>
      {milestones.map(([x, y, n, day], i) => (
        <Link
          key={n}
          to={dayRoute(day)}
          aria-label={n + ', day ' + day + '. Open the patient journey.'}
          style={{ left: x / 9.4 + '%', top: y / 4.98 + '%' }}
          className={'pin p' + i}
          onMouseEnter={() => setHot(i)}
          onMouseLeave={() => setHot(3)}
          onFocus={() => setHot(i)}
          onBlur={() => setHot(3)}
        >
          <span>
            {n}
            <small>Day {day}</small>
          </span>
        </Link>
      ))}
    </div>
  )
})
const plan = [
  [
    'Days 1–30',
    'Trace 50 referrals',
    'Ask patients where they waited. Compare their answers with the pharmacy and support team records.',
    'decisions/gaps',
  ],
  [
    'Days 31–60',
    'Test one follow-up rule',
    'If a patient has already started, close the start check and keep any coverage issue open.',
    'workflows/routing/quick',
  ],
  [
    'Days 61–90',
    'Decide whether to expand',
    'Ask patients about repeat calls. Check for missed follow-ups and extra work for nurses.',
    'roadmap/plan/90',
  ],
]
export function Overview() {
  const { open, start } = useApp()
  return (
    <div className="overview">
      <div className="hero">
        <div className="intro">
          <h1>
            <span>How can we make</span> <span>starting treatment</span> <em>easier?</em>
          </h1>
          <p>
            In this example, a patient starts VYVGART Hytrulo on day {example.first}. The argenx
            support team finds out on day {example.seen}. I’d test whether a faster update could
            spare the patient a repeat call.
          </p>
          <div className="row">
            <button
              type="button"
              className="primary"
              data-guide="explore"
              aria-description="Start the full narrated tour"
              onClick={() => start(0)}
            >
              Follow the case <ArrowRight size={21} />
            </button>
            <button className="textlink" onClick={() => open('brief')}>
              <FileText size={20} /> Read the brief
            </button>
          </div>
        </div>
        <Wave />
      </div>
      <section className="investintro firstplan">
        <div className="split">
          <h2>My first 90 days</h2>
          <Link className="textlink" to="ecosystem/map">
            See the system map <ArrowRight size={17} />
          </Link>
        </div>
        <ol>
          {plan.map(([when, action, why, target]) => (
            <li key={when}>
              <Link className="decisionrow" to={target}>
                <span>{when}</span>
                <strong>{action}</strong>
                <span>{why}</span>
                <ArrowRight size={22} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      </section>
      <div className="closing">
        <h2>When I’d change course</h2>
        <div>
          <p>
            If reports already arrive on time, I’d focus on the access problem patients say
            costs them the most time. If reports arrive late, I’d first test a change in the
            existing workflow with one pharmacy.
          </p>
          <Link to="decisions/gaps" className="textlink">
            See how I’d set priorities <ArrowRight size={17} />
          </Link>
        </div>
      </div>
    </div>
  )
}
export function Brief() {
  return (
    <div className="prose">
      <p className="pull">
        I’d start with one pharmacy, one patient support team and 50 consecutive referrals.
      </p>
      <p>
        A patient can start VYVGART Hytrulo through Quick Start while the insurer is still
        reviewing coverage. In that case, I’d leave the coverage review open and spare the
        patient another call asking whether they’ve started. <Refs ids="guide form" />
      </p>
      <h3>What the published number leaves open</h3>
      <p>
        Eight in ten adults with CIDP enrolled in My VYVGART Path from June 2024 through January
        2025 reported starting treatment. That result predates U.S. approval of the prefilled
        syringe. We don’t know how many others started without reporting it.{' '}
        <Refs ids="stat pfs" />
      </p>
      <h3>Where I’d look first</h3>
      <p>
        I found Jotform on the patient enrollment page. An archived role names Salesforce Health
        Cloud for patient engagement. I’d trace how a submission reaches the support team, then
        compare the first dose, the pharmacy record and the date Path received the report.{' '}
        <Refs ids="patient healthLead" />
      </p>
      <Link to="ecosystem/technology" className="textlink">
        See the technology evidence <ArrowRight size={16} />
      </Link>
      <h3>What I’d ask the team to deliver</h3>
      <p>
        I’d own the backlog and agree on the first release with Patient Services and Digital
        Technology. My acceptance test is simple. If the same confirmed start arrives twice, the
        team sees one update, no extra call and an owner for any open coverage issue.{' '}
        <Refs ids="role2" />
      </p>
      <Link to="workflows/routing/quick" className="textlink">
        Run the release checks <ArrowRight size={16} />
      </Link>
      <h3>What would justify expanding</h3>
      <p>
        I’d ask patients whether they had to repeat themselves, check for missed follow-ups and
        measure nurse time after corrections. I’d recommend expansion to leadership only if the
        change helped patients and the team could sustain it. At renewal, I’d keep one person
        responsible for coverage and ask the patient separately about interruptions in
        treatment.
      </p>
      <Next to="roadmap/plan/90">See the 90-day decision</Next>
    </div>
  )
}
