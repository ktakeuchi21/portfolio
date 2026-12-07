import { PortfolioOutlook, Closing } from './PortfolioOutlook'
import { CapabilityMap, Priorities, GrowthModel } from './Growth'
import React, { useState } from 'react'
import { FileText, ClipboardCheck, LockKeyhole, Plus, Minus, ArrowRight } from 'lucide-react'
import { Refs, Heading, Group, Rail, Block, Link, useStudy, pick } from './ui'
import { themes, handoffs } from './opportunityThemes'

const tourSections = [
  ['map', 'Portfolio map'],
  ['portfolio', 'Seven capabilities'],
  ['orchestration', 'Orchestration'],
  ['priorities', 'Priorities'],
  ['model', 'Growth model'],
  ['impact', 'Measuring impact'],
]
const sections = [
  ['map', 'Strategic opportunities'],
  ['portfolio', 'Digital capabilities'],
  ['priorities', 'Investment priorities'],
  ['orchestration', 'Orchestration'],
  ['model', 'Growth model'],
  ['impact', 'Measuring impact'],
]
const themeLinks = themes.map(({ id, title }) => [id, title])
const examples = ['delay', 'renewal', 'friday'].map((id) => handoffs.find((h) => h.id === id))
const handoffLinks = examples.map(({ id, title }) => [id, title])
function Portfolio({ parts }) {
  const deep = ['ai', 'scale'].includes(parts[1])
  const active = parts[1] === 'ai' ? 'capacity' : parts[1] === 'scale' ? 'expand' : parts[2]
  const theme = themes.find((t) => t.id === active) ?? themes[0]
  return (
    <>
      <div className="two portfolio">
        <Rail
          label="Areas to explore"
          items={themeLinks}
          prefix="opportunities/portfolio"
          value={theme.id}
        />
        <article key={theme.id} className="opportunity enter" data-focus="opportunity">
          <h2>{theme.question}</h2>
          <p className="theme-context">
            {theme.context} <Refs ids={theme.refs} />
          </p>
          <dl className="scenarios">
            {theme.scenarios.map(([label, text]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <p className="theme-test">
            <strong>How I’d measure it</strong> {theme.measure}
          </p>
        </article>
      </div>
      {['capacity', 'expand'].includes(theme.id) && (
        <details className="example-study" key={theme.id} open={deep || undefined}>
          <summary>
            {theme.id === 'capacity'
              ? 'AI in practice · How a nurse could check a draft'
              : 'The next indication · What a new program could reuse'}
          </summary>
          <div>
            {theme.id === 'capacity' ? (
              <AICase key={deep ? parts[2] : 'record'} step={deep ? parts[2] : 'record'} />
            ) : (
              <Explorer
                parts={deep ? parts : ['opportunities', 'scale', 'current', 'enrollment']}
              />
            )}
          </div>
        </details>
      )}
    </>
  )
}

function Orchestration({ id }) {
  const example = examples.find((item) => item.id === id) ?? examples[0]
  const stages = [example.source, example.exchange, example.action]
  return (
    <section className="orchestration" data-focus="orchestration">
      <div className="handoff-intro">
        <h2 className="experience">When would a shared orchestration layer help?</h2>
        <p className="approach">
          If several programs lose track of the same partner updates, I’d first check what the
          hub and CRM already handle. A shared service could fill gaps by routing updates to the
          right team and flagging delays.
        </p>
      </div>
      <Group
        items={handoffLinks}
        prefix="opportunities/orchestration"
        label="Handoff examples"
        value={example.id}
      />
      <article className="handoff enter" key={example.id}>
        <h2>{example.question}</h2>
        <ol className="handoff-flow">
          {stages.map(([title, detail], i) => (
            <li key={title}>
              <div className="flow-line" aria-hidden="true">
                <i />
                {i < 2 && <ArrowRight size={19} />}
              </div>
              <h3>{title}</h3>
              <p>{detail}</p>
            </li>
          ))}
        </ol>
        <div className="handoff-signal">
          <h3>{example.signal[0]}</h3>
          <p>{example.signal[1]}</p>
        </div>
        <p className="theme-test">
          <strong>What I’d check first</strong> {example.check}
        </p>
      </article>
      <section className="architecture">
        <h2>How a shared layer could work</h2>
        <p>
          Teams could keep their existing tools. I’d agree with partners on which updates they
          own, what each one means and how to handle exceptions.
        </p>
        <dl>
          {[
            [
              'Exchange',
              'A partner sends a case reference, the event, its source and when it occurred. An acknowledgment distinguishes a delivered update from a missing one.',
            ],
            [
              'Permissions and matching',
              'Check the allowed purpose, recipient and case match. Send conflicts to a reviewer. Keep the original record with the source.',
            ],
            [
              'Coordination',
              'Update the existing task with an owner, due date and fallback. A repeated message should never create a second promise to the patient.',
            ],
            [
              'Monitoring and reporting',
              'Watch for late, duplicate and failed updates. Compare partner delivery times with patient wait times and review unresolved exceptions with operations.',
            ],
          ].map(([label, detail]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{detail}</dd>
            </div>
          ))}
        </dl>
      </section>
    </section>
  )
}

const aiSteps = [
  ['record', 'Before the call'],
  ['draft', 'AI draft'],
  ['review', 'Nurse review'],
  ['safety', 'Safety concern'],
  ['measure', 'Assess value'],
]
const records = [
  ['Pharmacy · Wednesday', 'Delivery confirmed Tuesday. No first dose reported.'],
  ['Access team · Thursday', 'Plan review is open. No decision received.'],
  ['Nurse · Thursday', 'I promised to call Friday about coverage. Patient prefers afternoons.'],
]
function AICase({ step }) {
  const { tour, progress } = useStudy()
  const [key] = pick(aiSteps, step),
    [ref, select] = useState(null)
  const safety = key === 'safety',
    draft = key === 'draft',
    review = key === 'review'
  const notes = records
  const text =
    'Delivery confirmed. Coverage is still pending. The patient expects a call Friday afternoon.'
  const cut =
    tour && draft ? Math.floor(text.length * Math.min(1, progress / 0.6)) : text.length
  const hi = ref ?? (draft && tour ? Math.min(2, Math.floor(progress * 4)) : review ? 0 : -1)
  return (
    <>
      <div className="toolbar">
        <Group
          items={aiSteps}
          value={key}
          prefix="opportunities/ai"
          label="Case preparation steps"
          render={(id, t, i) => (
            <>
              <b>{i + 1}</b>
              {t}
            </>
          )}
        />
      </div>
      <section data-focus="assistant" className="assistant enter" key={key}>
        <div>
          <div className="label">
            <FileText size={20} /> Original notes
          </div>
          {notes.map(([t, s], i) => (
            <div className={'record ' + (hi === i ? 'hi' : '')} key={t}>
              <small>
                {i + 1} / {t}
              </small>
              <p>{s}</p>
            </div>
          ))}
          {safety && (
            <div className="record flagged">
              <small>New patient message</small>
              <p>“I felt unwell after my last treatment and wanted to let someone know.”</p>
            </div>
          )}
        </div>
        <div className={'draft ' + (safety ? 'caution' : '')}>
          {key === 'record' ? (
            <>
              <small>Friday · Call preparation</small>
              <h2>What does the patient need from this call?</h2>
              <p>
                Find the latest coverage update, check what the pharmacy confirmed and look for
                any promise the team already made.
              </p>
              <p className="question">
                How much time does it take to put those pieces together?
              </p>
            </>
          ) : draft || review ? (
            <>
              <div className="label">
                <ClipboardCheck size={21} />
                {review ? 'Reviewed by a nurse' : 'Draft for review'}
              </div>
              <h2>{review ? 'What would you like help with today?' : 'Friday follow-up'}</h2>
              <p className="typed">
                {text.slice(0, cut)}
                {cut < text.length && <i />}
              </p>
              <div className="sourcesline">
                Check the notes{' '}
                {notes.map(([t], i) => (
                  <button
                    aria-label={'Highlight ' + t}
                    aria-pressed={hi === i}
                    onClick={() => select(i)}
                    key={i}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
              {review ? (
                <>
                  <Block title="Nurse’s correction">
                    <s>How did your first dose go?</s>
                    <p>
                      Delivery is confirmed. The first dose is unknown. Ask what happened after
                      delivery and give the promised coverage update.
                    </p>
                  </Block>
                </>
              ) : (
                <Block title="Question to check">
                  <p>“How did your first dose go?”</p>
                  <small>A reviewer needs to check the assumption in this draft.</small>
                </Block>
              )}
            </>
          ) : safety ? (
            <>
              <div className="label">
                <LockKeyhole size={19} /> Separate safety review
              </div>
              <h2>Pause routine drafting.</h2>
              <p>
                Preserve the patient’s exact words, source and receipt time. Route the original
                message through the approved safety process for specialist review.
              </p>
              <Block title="Boundary">
                <p>
                  The assistant makes no clinical assessment. A safety lead would need to
                  validate escalation and follow-up before use. <Refs ids="safe" />
                </p>
              </Block>
            </>
          ) : (
            <>
              <small>Evaluation</small>
              <h2>Did the nurse get time back?</h2>
              <p>
                Compare total preparation time, including verification and corrections, with the
                existing process.
              </p>
              <Block title="What else matters">
                <p>
                  Ask whether patients had to repeat themselves. Review unsupported claims and
                  missed escalations with the people accountable for safety.
                </p>
              </Block>
            </>
          )}
        </div>
      </section>
      <p className="note">
        A possible workflow for authorized records. No patient information is sent to an AI
        service.
      </p>
    </>
  )
}
const capabilities = [
  [
    'enrollment',
    'Enrollment',
    'Reuse',
    'Collect required sections, track signatures and acknowledge receipt.',
    'Check gMG form requirements.',
    'Check CIDP documentation needs.',
    'Confirm the new form, signers and handoff rules before using the existing intake process.',
    'Can someone complete the request without sending information twice?',
  ],
  [
    'preferences',
    'Contact preferences',
    'Reuse',
    'Record the channel, language and best time to call. Check authorization for each use.',
    'Offer a preferred time for a nurse call.',
    'Carry contact preferences into refill support.',
    'Keep the preference tools. Verify permitted uses and how patients can change their choices.',
    'Can someone update a preference once and see it honored across contacts?',
  ],
  [
    'access',
    'Access support',
    'Adapt',
    'Track open items, their owners and the next promised update.',
    'Review requirements for the selected treatment setting.',
    'Support the practice with CIDP documentation.',
    'Map payer requirements and sources of financial support with access specialists.',
    'Which requests require a different workflow?',
  ],
  [
    'education',
    'Patient education',
    'Adapt',
    'Offer a session, schedule it and follow up afterward.',
    'Discuss gMG resources and the tracking tools available.',
    'Explore CIDP materials and available support for treatment at home.',
    'Reuse scheduling and follow-up tools. Develop new materials with patients, clinicians and caregivers.',
    'What would someone need to feel confident after the first conversation?',
  ],
  [
    'partner',
    'Partner handoffs',
    'Adapt',
    'Capture who is responsible, when an update is due and where it came from.',
    'Confirm how the practice receives updates.',
    'Coordinate site or pharmacy updates across care settings.',
    'Validate the partner network, each party’s obligations and what information may be exchanged.',
    'Who can act when a promised update does not arrive?',
  ],
  [
    'outcomes',
    'Patient outcomes',
    'Design together',
    'Keep shared reporting tools and the distinction between an event and its report.',
    'Ask how well support addresses daily concerns about gMG.',
    'Explore whether support helps patients manage appointments or refills.',
    'Begin with the patient community. Choose meaningful measures and confirm that they are appropriate for this population.',
    'What would make a difference in this community’s day-to-day life?',
  ],
]
function Explorer({ parts }) {
  const future = parts[2] === 'future',
    [key, name, approach, base, gmg, cidp, next, q] = pick(capabilities, parts[3])
  const current = 'opportunities/scale/' + (future ? 'future' : 'current')
  return (
    <>
      <div className="toolbar">
        <p>
          What could a new program use on day one? <Refs ids="role2 gapp capp vision" />
        </p>
        <Link
          className="secondary"
          to={'opportunities/scale/' + (future ? 'current' : 'future') + '/' + key}
        >
          {future ? <Minus /> : <Plus />}
          {future ? 'Remove future indication' : 'Add a future indication'}
        </Link>
      </div>
      <div className="reuse" data-focus="reuse">
        <nav className="capabilities" aria-label="Capabilities">
          {capabilities.map(([k, t, a]) => (
            <Link
              key={k}
              data-choice={k}
              to={current + '/' + k}
              aria-current={k === key ? 'true' : undefined}
            >
              <span>{t}</span>
              {future ? <small>{a}</small> : <ArrowRight size={17} />}
            </Link>
          ))}
        </nav>
        <div className="reusePanel" key={key}>
          <small>Shared capability</small>
          <h2>{base}</h2>
          <svg viewBox="0 0 600 48" preserveAspectRatio="none" aria-hidden="true">
            {(future ? [100, 300, 500] : [150, 450]).map((x, i) => (
              <path
                key={x}
                d={'M300 0 C300 30 ' + x + ' 12 ' + x + ' 48'}
                stroke={i === 2 ? '#8063ae' : '#009586'}
                fill="none"
                strokeWidth="1.5"
              />
            ))}
          </svg>
          <div className={'branches ' + (future ? 'expanded' : '')}>
            {[
              ['gMG', gmg],
              ['CIDP', cidp],
              ...(future ? [['Future indication', next]] : []),
            ].map(([t, d], i) => (
              <section key={t} className={i === 2 ? 'newbranch enter' : ''}>
                <h3>{t}</h3>
                <p>{d}</p>
              </section>
            ))}
          </div>
          <p className="question">{q}</p>
        </div>
      </div>
      <p className="note">
        An exploration of what could be shared. Each team would confirm local requirements and
        patient needs.
      </p>
    </>
  )
}
const impact = [
  [
    'Patients',
    'Can patients start and stay on treatment?',
    'Patient effort',
    'Measure requests resolved and repeat contacts by channel. Interview patients who left before completing enrollment.',
    'Time to treatment',
    'Compare referral and first-dose dates. Report missing outcomes and reporting lag separately.',
    'Continuity',
    'Ask whether treatment was interrupted by an access issue and what support arrived in time.',
  ],
  [
    'Teams',
    'Can teams keep their commitments?',
    'Time for complex cases',
    'Track time available to help patients after staff check and correct automated updates.',
    'Follow-through',
    'Compare promised updates with those delivered on time. Count a call attempt separately from reaching the patient.',
    'Missed handoffs',
    'Review overdue cases with partners. Separate late reports, unassigned requests and missed calls.',
  ],
  [
    'Portfolio',
    'Can the next launch build on this one?',
    'Reuse',
    'Check whether another team can adopt a service and how often staff use it in eligible cases.',
    'Readiness',
    'Track elapsed time to make an approved service available, including configuration and training.',
    'Cost to support growth',
    'Compare ongoing cost per supported patient with service quality, split by population and route.',
  ],
]
function Impact() {
  return (
    <>
      <p className="growth-lead">
        I’d look for shorter waits, fewer interruptions in treatment and faster launches. If
        reports arrive sooner but patients wait just as long, I’d revisit the investment.
      </p>
      <section className="impact" data-focus="measures">
        {impact.map(([t, q, ...data]) => (
          <article key={t}>
            <small>{t}</small>
            <h2>{q}</h2>
            {[0, 2, 4].map((i) => (
              <Block key={i} title={data[i]}>
                <p>{data[i + 1]}</p>
              </Block>
            ))}
          </article>
        ))}
      </section>
    </>
  )
}
export function Opportunities({ parts }) {
  const { tour } = useStudy()
  if (tour?.chapter[1] === 'close') return <Closing />
  const example = parts[1] === 'ai' || parts[1] === 'scale'
  const tab = example ? 'portfolio' : pick(sections, parts[1])[0]
  return (
    <>
      <Heading
        number="03"
        title="Opportunities for 2030"
        items={tour ? tourSections : sections}
        page="opportunities"
        active={tab}
      />
      {tour?.chapter[1] === 'outlook' ? (
        <PortfolioOutlook />
      ) : tour && parts[1] === 'ai' ? (
        <AICase key={parts[2]} step={parts[2]} />
      ) : tour && parts[1] === 'scale' ? (
        <Explorer parts={parts} />
      ) : tab === 'map' ? (
        <>
          <PortfolioOutlook />
          <CapabilityMap id={parts[2]} />
        </>
      ) : tab === 'portfolio' ? (
        <Portfolio parts={parts} />
      ) : tab === 'orchestration' ? (
        <Orchestration id={parts[2]} />
      ) : tab === 'priorities' ? (
        <Priorities id={parts[2]} />
      ) : tab === 'model' ? (
        <GrowthModel />
      ) : (
        <Impact />
      )}
    </>
  )
}
