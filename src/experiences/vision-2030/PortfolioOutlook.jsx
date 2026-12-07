import React from 'react'
import { ArrowUpRight } from 'lucide-react'
import { objectives } from './portfolioData'
import { fitStatement } from './overviewStory'
import { currentCue } from './cues'
import { Mark } from './Mark'
import { useStudy } from './ui'
import portrait from './assets/kai-takeuchi.webp?url'

const ideas = {
  reach: 'Let patients switch between the app, website and phone without starting over.',
  start: 'Connect enrollment, coverage and pharmacy updates so teams can spot delays.',
  stay: 'Use those same updates to flag gaps in coverage before they interrupt treatment.',
  launch: 'Reuse partner connections and tailor education to each patient community.',
}

// The overview stays on one screen as the narration moves from access to reuse.
// The same goals drive the full portfolio map during independent exploration.
export function PortfolioOutlook() {
  return (
    <section className="outlook" data-focus="outlook">
      <h2>Which investments could help patients across programs?</h2>
      <ul>
        {objectives.map(({ id, title }) => (
          <li key={id} data-outcome={id}>
            <h3>{title}</h3>
            <p>{ideas[id]}</p>
          </li>
        ))}
      </ul>
      <div className="outlook-measures">
        <h3>What I’d look for</h3>
        <p>Shorter waits, fewer interruptions in treatment and faster launches.</p>
      </div>
    </section>
  )
}

const experience = [
  [
    'product',
    '0–1 product development',
    'Founded Optum Match and advised teams building new products at UnitedHealth Group.',
  ],
  [
    'enterprise',
    'Enterprise scale',
    <>
      Scaled digital acquisition for UnitedHealthcare’s ACA business, which covers{' '}
      <strong>1M+ members</strong>.
    </>,
  ],
  [
    'delivery',
    'Care delivery',
    'Built tools for the daily work of clinicians and staff in practices and health systems.',
  ],
  [
    'pharma',
    'Pharma patient services',
    'Building an AI orchestration layer at Syneos Health to coordinate patient support across partners.',
  ],
  [
    'coaching',
    'AI leadership',
    <>
      Coaching <strong>30 product managers</strong> to build with Codex and make AI part of
      their daily work.
    </>,
  ],
]

export function Closing() {
  const { tour } = useStudy()
  const cue = currentCue(tour)
  if (cue?.thanks) {
    return (
      <section className="thank-you" data-focus="close">
        <div className="thank-you-copy">
          <h1>Thank you</h1>
          <a className="thank-you-signature" href="https://kaitakeuchi.com/">
            <Mark />
            <span>
              Kai Takeuchi<small>kaitakeuchi.com</small>
            </span>
          </a>
        </div>
      </section>
    )
  }
  const finalLine = cue?.closing
  const Heading = tour ? 'h1' : 'h2'
  return (
    <section className="close" data-focus="close">
      <div className="profile">
        <img src={portrait} alt="Kai Takeuchi" width="480" height="540" />
        <div>
          <a className="text" href="https://kaitakeuchi.com/">
            Kai Takeuchi <ArrowUpRight />
          </a>
          <span>Principal Product Manager</span>
          <span>Syneos Health</span>
        </div>
      </div>
      <div className="pitch-copy">
        {(!tour || !finalLine) && (
          <div className="experience-copy enter">
            <Heading>What I’d bring to argenx</Heading>
            {cue?.fit && <p className="fit-statement">{fitStatement}</p>}
            {!tour && (
              <p className="fit-statement">
                I’ve worked on patient access with health plans, care teams and pharma
                companies.
              </p>
            )}
            {!cue?.fit && (
              <dl className="experience-list enter">
                {experience.map(([key, label, detail]) => (
                  <div
                    key={key}
                    className={key}
                    aria-current={cue?.target === '.experience-list .' + key || undefined}
                  >
                    <dt>{label}</dt>
                    <dd>{detail}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}
        {tour && finalLine && (
          <div className="closing-thought enter">
            {tour && <h1 className="growth-sr">Why this role</h1>}
            <p>What excites me is keeping support personal as argenx grows.</p>
          </div>
        )}
      </div>
    </section>
  )
}
