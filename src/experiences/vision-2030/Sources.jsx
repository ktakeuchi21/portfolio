import React, { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Heading, Finder, pick, Disclosure, Refs } from './ui'
import { Library } from './Ecosystem'
import { sources } from './evidence'
const tabs = [
  ['evidence', 'Public evidence'],
  ['technology', 'Technology evidence'],
  ['questions', 'Questions to validate'],
  ['method', 'Scope and method'],
]
const questions = [
  [
    'Portfolio leadership',
    'Which upcoming launches face the same constraint?',
    'Compare patient reach, operating cost and time to readiness. Identify a second program that would adopt the capability before funding work for reuse.',
    'vision role',
  ],
  [
    'Service operations',
    'How much staff time would another 1,000 referrals take?',
    'Measure work per referral, time spent on exceptions and the demand from ongoing treatment. Compare staffing and partner capacity by route.',
    'role2 team',
  ],
  [
    'Program owners',
    'Which services are used after launch?',
    'Agree on eligible cases, then compare adoption with resolution, cost and patient feedback. Look for workarounds with frontline staff.',
    'role role2',
  ],

  [
    'Patients & caregivers',
    'When did you last have to chase an update?',
    'Ask what they expected, what they heard and how they chose whom to contact. Include people who never completed enrollment.',
    'patient team',
  ],
  [
    'Practices',
    'Which part of a referral gets sent back most often?',
    'Follow a correction from the original submission to the person able to fix it. Compare electronic and paper paths.',
    'portal form',
  ],
  [
    'Hub partner',
    'Who owns a callback when the same request reaches two teams?',
    'Review the handoff with both teams. Ask which commitments each can see and whether one team already coordinates them.',
    'role2 team',
  ],
  [
    'Specialty pharmacy',
    'Which event does each status represent?',
    'Compare the dates of shipment, training and a patient report. Ask how late updates and corrections travel.',
    'guide network',
  ],
  [
    'Nurse Case Managers',
    'Which information takes the longest to find before a call?',
    'Observe preparation and ask which parts need human judgment. Look for duplication before proposing automation.',
    'team teamg',
  ],
  [
    'Access Managers',
    'What can be done while a payer review is still open?',
    'Separate waiting on a plan from waiting on documentation or an internal assignment. Confirm who owns the next patient update.',
    'benefit pa',
  ],
  [
    'Privacy & safety',
    'Which uses are authorized and which require a separate response?',
    'Check the actual consent language, review process, reporting duties and exceptions with the designated owners.',
    'safe form',
  ],
  [
    'Digital Technology',
    'Which systems support each team today?',
    'Confirm which CRM each team uses, how partners share updates and who can see them.',
    'healthLead veeva',
  ],
  [
    'Insights & Analytics',
    'Who is missing from the treatment-start measure?',
    'Check the denominator, route coverage and how unreported outcomes are handled before comparing groups.',
    'stat',
  ],
  [
    'Program leadership',
    'Which capabilities would the next indication actually reuse?',
    'Compare the needs of two patient communities with the cost of adapting existing services. Test the assumption with teams who will run them.',
    'vision role2',
  ],
]
export function Sources({ parts }) {
  const [id] = pick(tabs, parts[1]),
    [q, set] = useState(''),
    [kind, filter] = useState('')
  const hit = (s) => s.toLowerCase().includes(q.trim().toLowerCase())
  const rows = sources.filter(
    (s) => (!kind || kind === s.kind) && hit([s.name, s.by, s.num, s.kind, s.note].join(' ')),
  )
  const qs = questions.filter((r) => hit(r.join(' ')))
  return (
    <>
      <Heading title="Sources & assumptions" items={tabs} page="sources" active={id} />
      {id === 'technology' ? (
        <Library isTech id={parts[2]} base="sources/technology" />
      ) : id === 'method' ? (
        <section className="method">
          <h2>How I approached the research</h2>
          <p>
            I reviewed U.S. VYVGART program materials, public enrollment screens, app
            walkthroughs, job descriptions and company disclosures. I don’t have access to
            internal systems, partner contracts or patient records.
          </p>
          <h3>What the map can show</h3>
          <p>
            The map groups platforms by the work they support. Lines connect related activities.
            Internal connections and access permissions still need confirmation.
          </p>
          <h3>What needs validation</h3>
          <p>
            The questions, case examples and dates illustrate possible experiences. The proposed
            improvements and measures would need input from patients, practices, partners and
            the teams responsible for service, safety and privacy.
          </p>
          <h3>How to interpret the growth model</h3>
          <p>
            The referral counts, start rates, six-month continuation and administrative time are
            adjustable assumptions. They describe one cohort and do not estimate argenx’s
            current rates or its progress toward 50,000 patients worldwide.
          </p>
          <h3>Scope</h3>
          <p>
            Vision 2030 covers the global portfolio. This study focuses on U.S. support for
            generalized myasthenia gravis (gMG) and chronic inflammatory demyelinating
            polyneuropathy (CIDP). It offers no medical guidance. <Refs ids="vision growth" />
          </p>
          <p className="note">
            Independent research by Kai Takeuchi · Reviewed December 2026. Product names and
            screen captures belong to their respective owners.
          </p>
        </section>
      ) : (
        <>
          <div className="filters">
            <Finder
              q={q}
              set={set}
              count={id === 'questions' ? qs.length : rows.length}
              label={
                id === 'questions' ? 'Search questions or teams' : 'Search sources or topics'
              }
            />
            {id === 'evidence' && (
              <select
                aria-label="Evidence category"
                value={kind}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">All categories</option>
                {[...new Set(sources.map((s) => s.kind))].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            )}
          </div>
          <section className="records">
            {id === 'questions'
              ? qs.map(([t, n, d, refs]) => (
                  <Disclosure key={t} title={n} meta={t}>
                    <p>
                      {d}
                      <Refs ids={refs} />
                    </p>
                  </Disclosure>
                ))
              : rows.map((s) => (
                  <Disclosure
                    key={s.id}
                    title={
                      <>
                        <span>{s.num}</span>
                        {s.name}
                      </>
                    }
                    meta={s.by}
                  >
                    <p>{s.note}</p>
                    <a className="text" href={s.url} target="_blank" rel="noreferrer">
                      Open source <ArrowUpRight />
                    </a>
                  </Disclosure>
                ))}
          </section>
        </>
      )}
    </>
  )
}
