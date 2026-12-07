import { Barriers } from './Growth'
import React from 'react'
import { ChevronRight, UserRound, ClipboardList, Building2, Headset } from 'lucide-react'
import { Heading, Group, Refs, pick, Rail, Block } from './ui'
export const stages = [
  ['prescription', 'Prescription'],
  ['enroll', 'Enrollment'],
  ['access', 'Coverage'],
  ['start', 'First dose'],
  ['ongoing', 'Ongoing support'],
]
export function Stages({ current, to }) {
  return (
    <Group
      items={stages}
      label="Journey stage"
      prefix={to}
      value={current}
      kind="stages"
      render={(id, title, i) => (
        <>
          <span>{i + 1}</span>
          <b>{title}</b>
          <ChevronRight />
        </>
      )}
    />
  )
}
const roles = [
  ['patient', 'Patient & caregiver', UserRound],
  ['practice', 'Practice', ClipboardList],
  ['hub', 'Hub & pharmacy', Building2],
  ['argenx', 'argenx', Headset],
]
const prompts = {
  patient: [
    [
      'Who will call me first?',
      'The practice has sent a prescription. A caregiver is helping screen unfamiliar phone numbers.',
      'Could the office give the patient a name, a time window and a number they recognize?',
      'How often do patients miss the first contact because they don’t recognize the caller?',
    ],
    [
      'Did you get everything you need from me?',
      'A patient completes their section. Another signature may still be due from the practice.',
      'Show what was received, who owns the remaining step and whether the patient needs to act.',
      'Ask patients to describe what they expected to happen after submitting the form.',
    ],
    [
      'Who’s following up with my insurer, and when will I hear back?',
      'The patient has spoken with the pharmacy and the program. Either could be waiting on a coverage decision.',
      'A named contact and a date for the next update may help even if the decision is still pending.',
      'Compare the update the patient expected with the promise the team recorded.',
    ],
    [
      'I’ve already started. Why am I being asked again?',
      'A patient may have received temporary supply during an insurance review. The team still needs to discuss coverage.',
      'Confirm what the patient wants help with before asking for information they already shared.',
      'How often do start calls repeat a question the patient has answered?',
    ],
    [
      'Will I have to start the paperwork again?',
      'An insurance change can raise questions about the next refill or appointment.',
      'Give the patient one place to check what is still needed and when someone will call.',
      'Ask which renewal steps caused extra calls, uncertainty or an actual interruption.',
    ],
  ],
  practice: [
    [
      'Where should I send the prescription?',
      'The office may initiate enrollment or refer directly to a pharmacy. The receiving team depends on the route.',
      'Make routing choices and what each receiving team needs clear at the point of referral.',
      'Observe a practice choosing a route and ask which details they must look up.',
    ],
    [
      'Whose signature is missing?',
      'The patient and prescriber complete different sections. A request to resend the entire form can create avoidable work.',
      'Identify the section and signer before requesting a correction.',
      'How many requests require the office to call back just to identify the missing item?',
    ],
    [
      'What does this plan still need?',
      'A plan may ask for additional documentation after the office has sent the original request.',
      'Keep the open request, responsible contact and due date together.',
      'Look at the reasons for repeated submissions across plans and sites.',
    ],
    [
      'Has treatment begun, or was it just scheduled?',
      'The practice can receive scheduling, training and shipment updates at different times.',
      'Keep the source and event type visible when summarizing an update.',
      'Which events are practices comfortable using to confirm a start?',
    ],
    [
      'When do we need to send new documentation?',
      'The office balances renewal deadlines with patient visits and other clinical work.',
      'Surface approaching deadlines with enough time to gather the required information.',
      'Which late requests could have been anticipated?',
    ],
  ],
  hub: [
    [
      'Is this a new referral or another copy?',
      'The same patient could enter through a practice submission and a pharmacy referral.',
      'Identify possible duplicates for review while keeping each original record.',
      'How are a repeat submission and a changed prescription distinguished?',
    ],
    [
      'Which copy is current?',
      'A partner may receive a partially signed form, then a correction through a different channel.',
      'Show the most recent version and who has already asked for the missing item.',
      'Watch an agent reconcile two versions. Where does manual checking add value?',
    ],
    [
      'Does the pharmacy know a nurse promised to call Friday?',
      'The nurse promised a coverage update. If the pharmacy calls first, the patient may have to explain the plan all over again.',
      'Make a callback commitment visible to the next authorized person handling the request.',
      'Can the team see who owns the next update without asking the patient?',
    ],
    [
      'Which date are we reporting?',
      'Delivery, training, a patient-reported start and receipt of a report represent distinct events.',
      'Keep each event’s date and source when passing an update between organizations.',
      'How are corrections handled if two reports disagree?',
    ],
    [
      'Who has the next action at renewal?',
      'A pharmacy may be waiting for documentation while the practice is waiting for a payer response.',
      'Identify the open dependency and the person responsible for chasing it.',
      'How often does the same request circulate without a change of owner?',
    ],
  ],
  argenx: [
    [
      'Which routes are hardest to navigate?',
      'Different intake routes can make referral counts difficult to compare.',
      'Agree on what qualifies as a referral and which routes the program can see.',
      'How much of each route is represented in the data, and who is missing?',
    ],
    [
      'Where does the patient lose time?',
      'A missing item could hold up enrollment, or a complete file could be waiting for review.',
      'Separate time spent gathering information from time spent processing a complete request.',
      'Compare a patient’s account with the referral record and the partner’s work history.',
    ],
    [
      'Can the team keep its commitments as volume grows?',
      'Coverage decisions may be outside the team’s control. Communicating the next step is a separate responsibility.',
      'Track promised updates alongside payer turnaround.',
      'Which patients needed to call first because an expected update never arrived?',
    ],
    [
      'Are patients waiting, or are updates late?',
      'A start may be missing from a report even when treatment has begun.',
      'Separate time to treatment from time to learn about it. Keep unknown outcomes visible.',
      'How often can an independent source confirm that a start already happened?',
    ],
    [
      'What can travel to the next indication?',
      'More populations can mean more follow-up schedules, vendors and education needs.',
      'Find the services teams can share and the support that needs local design.',
      'Which existing capabilities would another patient population actually find useful?',
    ],
  ],
}
const examples = [
  [
    'signature',
    'A missing signature',
    'Enrollment',
    'A practice submits a form. The patient has signed, but the prescriber’s section is incomplete.',
    [
      ['Patient', 'I already signed.'],
      ['Practice', 'Which page needs attention?'],
      ['Hub', 'Has someone asked the office?'],
    ],
    'Could one request go directly to the right signer while the patient gets a clear update?',
    'Ask the office how many contacts it took to resolve one missing item.',
    'form portal',
  ],
  [
    'dose',
    'One dose, three dates',
    'Quick Start',
    'An eligible patient receives temporary supply while insurance review continues. The patient’s first dose and the team’s first update arrive on different days.',
    [
      ['Day 12', 'Patient takes the first dose.'],
      ['Day 13', 'Pharmacy records the patient’s report.'],
      ['Day 15', 'Support team receives the update.'],
    ],
    'Would a call about coverage be more useful now than another question about starting?',
    'Compare the date of treatment with the date the team learned about it. Ask what the patient actually needed.',
    'form guide',
  ],
  [
    'calls',
    'Two teams, one patient',
    'Follow-up',
    'A pharmacy promises a callback tomorrow. A nurse opens the same question later today.',
    [
      ['9 AM', 'Pharmacy agrees to call.'],
      ['1 PM', 'The nurse sees an open question.'],
      ['Tomorrow', 'The patient expects one answer.'],
    ],
    'Could the nurse see the existing promise and decide whether anything else needs attention?',
    'Check for repeated questions and missed callbacks together. A drop in calls alone could hide a service gap.',
    'team guide',
  ],
  [
    'renewal',
    'An upcoming renewal',
    'Ongoing support',
    'A coverage review is open as a refill approaches. A late insurance update alone cannot tell us whether treatment was interrupted.',
    [
      ['Practice', 'Documentation submitted.'],
      ['Access team', 'Decision pending.'],
      ['Patient', 'Will my refill arrive?'],
    ],
    'Who can give the patient a reliable update before the refill is due?',
    'Compare promised updates with the patient’s account of any gap in treatment.',
    'team pa',
  ],
]
export function Challenges({ parts }) {
  const isBarrier = !parts[1] || parts[1] === 'barriers',
    isCase = parts[1] === 'cases',
    [role, , Icon] = pick(roles, parts[1]),
    [stage] = pick(stages, parts[2] || 'enroll')
  const idx = stages.findIndex((t) => t[0] === stage)
  const [quote, context, idea, ask] = prompts[role][idx]
  const [key, , area, story, events, question, check, refs] = pick(examples, parts[2])
  return (
    <>
      <Heading
        number="02"
        title="What could stand in the way of growth?"
        items={[
          ['barriers', 'Barriers to growth'],
          ['patient', 'Four perspectives'],
          ['cases', 'Case examples'],
        ]}
        page="challenges"
        active={isBarrier ? 'barriers' : isCase ? 'cases' : 'patient'}
      />
      {isBarrier ? (
        <Barriers id={parts[2]} />
      ) : !isCase ? (
        <>
          <div className="toolbar">
            <Group
              label="Whose perspective"
              items={roles}
              value={role}
              prefix={(id) => 'challenges/' + id + '/' + stage}
              render={(id, title, i) => {
                const I = roles[i][2]
                return (
                  <>
                    <I size={17} />
                    {title}
                  </>
                )
              }}
            />
          </div>
          <section data-focus="perspective">
            <Stages current={stage} to={(s) => 'challenges/' + role + '/' + s} />
            <div className="perspective enter" key={role + stage}>
              <div>
                <div className="label">
                  <Icon size={21} /> {roles.find((r) => r[0] === role)[1]}
                </div>
                <h2>{quote}</h2>
                <p>{context}</p>
              </div>
              <div>
                <Block title="What could help">
                  <p>{idea}</p>
                </Block>
                <Block title="How I’d check">
                  <p>{ask}</p>
                </Block>
              </div>
            </div>
          </section>
          <p className="note">
            Questions I’d explore in interviews, based on the public support journey.{' '}
            <Refs
              ids={
                ['guide form', 'patient portal', 'benefit pa', 'stat guide', 'team teamg'][idx]
              }
            />
          </p>
        </>
      ) : (
        <div className="two">
          <Rail items={examples} value={key} prefix="challenges/cases" label="Examples" />
          <article data-focus="example" className="example enter" key={key}>
            <small>{area} · A possible sequence</small>
            <h2>{story}</h2>
            <ol className="events">
              {events.map(([t, d]) => (
                <li key={t}>
                  <b>{t}</b>
                  {d}
                </li>
              ))}
            </ol>
            <p className="question">{question}</p>
            <Block title="What I’d check">
              <p>
                {check} <Refs ids={refs} />
              </p>
            </Block>
          </article>
        </div>
      )}
    </>
  )
}
