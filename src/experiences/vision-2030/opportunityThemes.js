// Research references describe the starting point. The scenarios are proposals to test.
export const themes = [
  {
    id: 'access',
    title: 'Patient engagement and digital access',
    question: 'Can patients get help on their own terms?',
    context:
      'I’d explore how patients could switch between the web, an app, the phone and a caregiver without losing their place.',
    refs: 'patient gapp teamg',
    scenarios: [
      [
        'After hours',
        'A patient starts enrollment online after work, saves it and finishes by phone the next day.',
      ],
      [
        'Help from a caregiver',
        'A patient authorizes a caregiver to handle scheduling and keeps coverage conversations private.',
      ],
      [
        'Contact preferences',
        'A patient chooses text reminders for routine tasks and a phone call for coverage questions, with the option to change either.',
      ],
      [
        'Accessible education',
        'Patients can choose a live session, a captioned video or a printed guide and ask for an interpreter when they book.',
      ],
    ],
    measure:
      'Track requests that reach the right service, repeated questions and unwanted contacts. Include people who stopped partway through.',
  },
  {
    id: 'initiation',
    title: 'Access and treatment initiation',
    question: 'What does it take to get from referral to first dose?',
    context:
      'I’d test whether the practice and access team can identify the same open issue, then explain the next step to the patient.',
    refs: 'portal pa benefit copay',
    scenarios: [
      [
        'Enrollment',
        'A practice can see exactly which signature is missing and ask the right person to complete it.',
      ],
      [
        'Benefits verification',
        'The access team confirms which benefit applies, who can dispense the prescription and what needs to happen next.',
      ],
      [
        'Prior authorization',
        'The practice sees which documents a plan needs. A specialist tracks the response and flags an unanswered request.',
      ],
      [
        'Affordability',
        'A patient can arrange a conversation about costs and assistance before deciding whether to schedule treatment.',
      ],
    ],
    measure:
      'Compare starts within 60 days across benefit routes. Review unresolved referrals, missing outcomes and first-dose timing separately.',
  },
  {
    id: 'connect',
    title: 'Interoperability and orchestration',
    question: 'Can patients share an update just once?',
    context:
      'I’d explore how practices, hub partners and pharmacies could agree on what each update means, who can see it and who acts on it.',
    refs: 'team network field',
    scenarios: [
      [
        'Referral matching',
        'When a practice sends a form twice, the hub flags a possible match for review before opening a second case.',
      ],
      [
        'Partner updates',
        'A pharmacy update reaches the existing case record with its source and date. Conflicting updates stay visible for review.',
      ],
      [
        'Permission changes',
        'When a patient withdraws permission to share an update, each affected partner confirms it has applied the change.',
      ],
      [
        'Follow-up ownership',
        'The team accepting a request confirms who will call and when. An unanswered request goes back to the sending team.',
      ],
    ],
    measure:
      'Track handoffs acknowledged on time, duplicate outreach and any update that reached the wrong person.',
  },
  {
    id: 'capacity',
    title: 'Intelligent service operations',
    question: 'Where would a person make the biggest difference?',
    context:
      'I’d explore whether automation could take routine work off the team’s hands while preserving time for conversations that depend on judgment.',
    refs: 'team role safe',
    scenarios: [
      [
        'Workload planning',
        'Supervisors can see upcoming renewals and promised calls alongside staffing, then move work before commitments slip.',
      ],
      [
        'Routing requests',
        'A routine scheduling request goes to the booking team. Ambiguous messages go to a person for review.',
      ],
      [
        'Preparing for a call',
        'An AI draft brings the latest updates and open questions together. The nurse checks each one against the original notes.',
      ],
      [
        'Quality review',
        'A supervisor checks a sample of handoffs for missing owners or repeated questions and brings specific examples to coaching.',
      ],
    ],
    measure:
      'Compare total staff time, including review and corrections. Track unresolved requests, unsafe suggestions and time available for complex cases.',
  },
  {
    id: 'continuity',
    title: 'Treatment continuity',
    question: 'Can support pick up where the patient left off?',
    context:
      'I’d explore a shared case history so an authorized agent can see prior decisions, open questions and commitments through each transition.',
    refs: 'pa benefit team',
    scenarios: [
      [
        'Reauthorization',
        'Before coverage expires, the access team sees the last decision, what’s on file and which documents the plan needs updated.',
      ],
      [
        'A new insurance plan',
        'A patient reports a change once. The assigned specialist checks the new benefits and agrees on a date to call back.',
      ],
      [
        'A pharmacy transfer',
        'The outgoing pharmacy confirms the transfer. The receiving team checks for open orders and tells the patient who to contact.',
      ],
      [
        'A different support agent',
        'A covering agent sees the last conversation, outstanding questions and next promised call before reaching out.',
      ],
    ],
    measure:
      'Look for fewer coverage-related interruptions and fewer requests to repeat information. Check with patients after each transition.',
  },
  {
    id: 'visibility',
    title: 'Journey analytics and reporting',
    question: 'Where are patients waiting, and why?',
    context:
      'I’d pair alerts for individual cases with reporting across partners so teams can tell a delay in care from a delay in the data.',
    refs: 'stat guide',
    scenarios: [
      [
        'Late reporting',
        'Compare when an event occurred, when the partner recorded it and when the program received it. Keep unknown dates separate.',
      ],
      [
        'A silent connection',
        'If expected updates stop arriving, alert operations to check the connection before staff start calling patients.',
      ],
      [
        'A missed commitment',
        'See which callbacks are overdue, who owns them and whether the patient has since heard from the team.',
      ],
      [
        'Patterns across partners',
        'Compare delays by referral route, partner and patient population. Review a sample of cases with the teams involved.',
      ],
    ],
    measure:
      'Report time waiting alongside reporting lag and missing outcomes. Confirm that a faster report reflects a better experience for patients.',
  },
  {
    id: 'expand',
    title: 'Reusable launch capabilities',
    question: 'What can the next program reuse?',
    context:
      'With ten labeled indications as the goal, I’d explore which services teams can share and which need to be designed with each patient community.',
    refs: 'vision role2',
    scenarios: [
      [
        'A new patient community',
        'Reuse scheduling and reminders. Design education with patients and caregivers who understand the new condition.',
      ],
      [
        'A new access pathway',
        'Adapt the documents, review rules and routing for each benefit while keeping a familiar way to check progress.',
      ],
      [
        'A new partner',
        'Give an incoming hub or pharmacy a shared set of event definitions and test missing, late and conflicting updates before launch.',
      ],
      [
        'A new market',
        'Review permissions, languages and contact routes with local teams before carrying a U.S. service into another market.',
      ],
    ],
    measure:
      'Compare the time and cost to launch a service with patient effort in each population. Look for work the new team still has to do by hand.',
  },
]

export const handoffs = [
  {
    id: 'friday',
    title: 'Outreach',
    question: 'How can partners avoid duplicate outreach?',
    source: [
      'Pharmacy update',
      'The pharmacy reports that coverage is still under review. The patient has already arranged to speak with a nurse.',
    ],
    exchange: [
      'Match the update',
      'Check the patient’s permissions and match the report to the open case. Keep the source and time attached.',
    ],
    action: [
      'The nurse follows through',
      'The nurse sees the update in the existing record, calls as promised and agrees on the next check-in with the patient.',
    ],
    signal: [
      'Where do follow-ups fall through?',
      'Compare calls promised with calls completed on time. Separate late pharmacy updates from cases that had no assigned owner.',
    ],
    check:
      'Can the hub and the nurse already see the same commitment? If so, I’d start with how the teams assign follow-up.',
  },
  {
    id: 'renewal',
    title: 'Coverage renewal',
    question: 'Can a patient renew coverage without starting over?',
    source: [
      'An upcoming renewal',
      'An authorization is about to expire. The practice has already supplied some of the records the plan may need.',
    ],
    exchange: [
      'Check what changed',
      'Match the prior decision to the current plan and flag any change in requirements for the access specialist to verify.',
    ],
    action: [
      'One renewal plan',
      'The specialist confirms what’s missing with the practice, then gives the patient one contact and a date for an update.',
    ],
    signal: [
      'Which renewals run late?',
      'Compare renewals started before expiry with those resolved in time. Ask patients whether a delay interrupted treatment.',
    ],
    check:
      'How early can the team act on a renewal, and which documents can the practice actually reuse?',
  },
  {
    id: 'delay',
    title: 'Reporting delays',
    question: 'Is the patient waiting, or is the report late?',
    source: [
      'An expected report is missing',
      'Several cases from the same pharmacy have gone quiet. A missing report alone tells us little about a patient’s status.',
    ],
    exchange: [
      'Find the gap',
      'Check the last successful exchange and which updates the receiving system acknowledged. Flag the affected cases.',
    ],
    action: [
      'Keep commitments open',
      'Operations checks the connection with the partner. The support team keeps promised calls and marks unconfirmed details as unknown.',
    ],
    signal: [
      'Did the missing updates arrive?',
      'Reconcile affected cases after the connection recovers. Report the time to restore the feed separately from time patients spent waiting.',
    ],
    check:
      'What delivery schedule has the partner agreed to, and who is responsible for reconciling missing records?',
  },
]
