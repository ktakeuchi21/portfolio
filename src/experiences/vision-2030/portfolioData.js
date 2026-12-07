// Scenarios and decision criteria are hypotheses. References describe the public context.
export const barriers = [
  {
    id: 'capacity',
    group: 'Patient volume',
    name: 'Service capacity',
    refs: 'team teamg',
    question: 'Can teams keep up as referrals grow?',
    known:
      'Nurse Case Managers support patients and access specialists work with practices. How much of their day goes to finding updates?',
    risk: 'If each referral takes the same amount of manual coordination, twice the volume could mean twice the administrative work.',
    moment:
      'A nurse spends the first part of a call tracking down a coverage update. The next patient waits longer for help.',
    test: 'Compare time spent finding information, resolving cases and speaking with patients. Include repeat contacts and work that moves to a partner.',
    decision:
      'If most waiting happens at the health plan, faster call preparation alone is unlikely to shorten it.',
  },
  {
    id: 'access',
    group: 'Patient volume',
    name: 'Access and affordability',
    refs: 'benefit pa copay',
    question: 'Where could a referral stop moving?',
    known:
      'Coverage can follow a medical or pharmacy benefit. Practices may need plan-specific documentation, and savings programs have eligibility rules.',
    risk: 'More benefit routes and assistance requests could stretch the time it takes to find the right person to resolve an issue.',
    moment:
      'A practice sends a complete referral. The patient is still waiting to find out what treatment could cost.',
    test: 'Follow referrals through coverage review, assistance and first dose. Include people who never started and ask where they stopped.',
    decision:
      'If cost remains the barrier after the paperwork clears, I’d bring the findings to Market Access and Patient Services.',
  },
  {
    id: 'systems',
    group: 'Operational complexity',
    name: 'Disconnected systems',
    refs: 'portal network healthLead',
    question: 'Can a partner update travel with the case?',
    known:
      'Practices can enroll electronically, specialty pharmacies handle prescriptions and patient services use digital platforms. Public materials do not show the connections between them.',
    risk: 'Each new partner could bring different identifiers, status definitions and reporting schedules. Staff may have to reconcile them by hand.',
    moment:
      'A pharmacy reports that a shipment went out. An agent looking for a first dose still needs to establish whether treatment began.',
    test: 'Trace one update from sender to recipient. Check identifiers, permissions, timestamps and corrections before proposing any integration.',
    decision:
      'If the exchange works but teams interpret the status differently, agree on the event definition first.',
  },
  {
    id: 'visibility',
    group: 'Operational complexity',
    name: 'Gaps in reporting',
    refs: 'guide stat',
    question: 'Is the patient waiting, or is the report late?',
    known:
      'The public treatment journey describes several steps between a prescription and treatment. A start date alone cannot explain a delay.',
    risk: 'Combining reports across partners can hide missing outcomes and make one route look slower simply because its reports arrive later.',
    moment:
      'A patient starts on Monday. The report arrives on Thursday. Three days of reporting lag could look like three days of waiting.',
    test: 'Compare event, entry and receipt dates by partner and route. Count missing outcomes separately and check a sample with the people involved.',
    decision:
      'If reporting is timely and waiting persists, investigate the access step itself.',
  },
  {
    id: 'launch',
    group: 'Operational complexity',
    name: 'Repeated launch work',
    refs: 'vision role2',
    question: 'How much would each new launch have to rebuild?',
    known:
      'The ambition includes ten labeled indications. Each community can have different education, treatment routes and support needs.',
    risk: 'If every program builds its own scheduling, permissions and follow-up tools, later launches could take longer and cost more to maintain.',
    moment:
      'A new program needs a different education session. The team also ends up rebuilding the familiar booking process.',
    test: 'Compare the last two launches. Separate time spent on shared functions from time spent adapting service, content and access rules.',
    decision:
      'Where populations need different support, preserve that difference and share only the parts that fit.',
  },
  {
    id: 'handoffs',
    group: 'Quality of support',
    name: 'Fragmented experiences',
    refs: 'team network',
    question: 'Who owns the next call?',
    known:
      'Patients can hear from the practice, the support team and a specialty pharmacy. Each may know a different part of the plan.',
    risk: 'More points of contact could leave patients coordinating their own support. Some might get duplicate calls while others hear nothing.',
    moment:
      'A patient is waiting for a coverage decision. A nurse has promised to call on Friday. Can the pharmacy see that commitment?',
    test: 'Compare promised and completed calls across teams. Ask which repeats were helpful and which made patients tell their story again.',
    decision:
      'If the information was available on time, review ownership and backup coverage before adding technology.',
  },
  {
    id: 'continuity',
    group: 'Quality of support',
    name: 'Gaps at renewal',
    refs: 'benefit pa team',
    question: 'Can patients get through a change in coverage?',
    known:
      'Access teams can help with coverage questions. Each plan can have its own documentation requirements.',
    risk: 'As more people remain on treatment, a larger share of support work could involve reauthorization, benefit changes and pharmacy transfers.',
    moment:
      'A patient changes plans. The next agent asks the practice for records it supplied during the last review.',
    test: 'Review upcoming renewals, days to resolution and patient-reported interruptions. Distinguish access issues from a patient or clinician’s decision.',
    decision:
      'If the plan requires new records, make the request specific and agree on an update date with the patient.',
  },
  {
    id: 'adoption',
    group: 'Quality of support',
    name: 'Adoption and ownership',
    refs: 'role role2',
    question: 'Will teams use a new capability in everyday work?',
    known:
      'Patient Services, business owners, analytics and Digital Technology share responsibility for delivering and supporting change.',
    risk: 'If ownership, training or review time is unclear, each new tool could add a parallel process and leave patients with inconsistent answers.',
    moment:
      'A new queue shows follow-ups, but a partner still works from yesterday’s spreadsheet. Two teams think they own the same request.',
    test: 'Observe routine work with staff and partners. Compare use in eligible cases, workarounds, corrections and patient outcomes after rollout.',
    decision:
      'If the tool adds work without improving follow-through, simplify the process with the people using it before expanding.',
  },
]

export const objectives = [
  {
    id: 'reach',
    title: 'Reach more patients',
    focus: ['access', 'capacity', 'visibility'],
    question: 'Could more patients find the right support?',
    problem: 'Someone who wants help after hours may never complete a form or reach a person.',
    bet: 'Let patients start online, choose a language and ask for a callback without entering the same details again.',
    tools: 'VYVGART patient site, Jotform, Medisafe and nurse support',
    refs: 'patient gapp teamg',
    measure:
      'Among people who request help, how many reach the service they need? Compare by channel and language.',
    barrier: 'Fragmented experiences',
  },
  {
    id: 'start',
    title: 'Help patients start',
    focus: ['initiation', 'connect', 'capacity', 'visibility'],
    question: 'What is holding up a referral?',
    problem: 'The practice and pharmacy may each be waiting for the other to act.',
    bet: 'Show the access team which coverage step is open, who accepted it and when the patient expects an update.',
    tools: 'MyPathEnroll, CoverMyMeds, Salesforce Health Cloud and the hub',
    refs: 'portal pa healthLead',
    measure:
      'Track starts within 60 days of referral. Separate unresolved access issues from late or missing reports.',
    barrier: 'Access and affordability',
  },
  {
    id: 'stay',
    title: 'Help patients stay on treatment',
    focus: ['connect', 'continuity', 'capacity', 'visibility'],
    question: 'Can the team act before coverage expires?',
    problem:
      'A change of plan or pharmacy can make a patient repeat work the team has already done.',
    bet: 'Use the prior decision and next review date to identify renewals that need attention. Confirm which documents can be reused.',
    tools: 'Access Managers, specialty pharmacies and Salesforce Health Cloud',
    refs: 'team network healthLead',
    measure:
      'Check renewals resolved before expiry and patient-reported gaps due to access. Keep clinical decisions separate.',
    barrier: 'Gaps at renewal',
  },
  {
    id: 'launch',
    title: 'Make the next launch easier',
    focus: ['access', 'connect', 'expand', 'visibility'],
    question: 'What could another program use on day one?',
    problem:
      'Teams could spend launch time rebuilding services that already work for another community.',
    bet: 'Offer shared scheduling, permissions and partner reporting. Let each program adapt the education and access rules.',
    tools: 'My VYVGART Path, patient education and the existing pharmacy network',
    refs: 'team uni network',
    measure:
      'Compare time to make an approved service available, staff adoption and patient effort in the new population.',
    barrier: 'Repeated launch work',
  },
]

export const investments = [
  {
    id: 'followup',
    title: 'Follow-up ownership',
    headline: 'Would a change in ownership solve the problem?',
    signal: 'The update reached the team on time, yet the patient missed a promised call.',
    choice:
      'I’d test one named owner and a backup in the existing queue. Patient Services and the hub would agree on when to hand off an overdue call.',
    reach:
      'Patients waiting for an update across access, education and renewal. The same assignment rule could serve several teams.',
    effort:
      'Start with queue settings and training. Check workload with agents and make sure covering staff can only see the cases they need.',
    proof:
      'Compare promised calls completed on time, duplicate contacts and use of the agreed queue. Include time spent correcting assignments.',
    change:
      'If the team has no reliable update to act on, investigate the partner connection first.',
  },
  {
    id: 'integration',
    title: 'Partner connectivity',
    headline: 'When would a shared connection be worth building?',
    signal:
      'The same partner update is late or missing in several programs, and manual reconciliation is delaying support.',
    choice:
      'I’d test a shared event definition and acknowledgment with one partner. Digital Technology could assess existing interfaces before considering a new service.',
    reach:
      'Start with a high-volume handoff that another indication also needs. Confirm a second team can use the same definition.',
    effort:
      'Compare vendor fees, engineering, monitoring and ongoing support with the cost of reconciliation. Verify consent and access rules before exchanging data.',
    proof:
      'Track updates received and acted on by the agreed time, failed matches, staff adoption and the time patients actually wait.',
    change:
      'If a faster report leaves patient wait time unchanged, reconsider expanding the integration.',
  },
  {
    id: 'renewal',
    title: 'Renewal support',
    headline: 'Could earlier review prevent avoidable gaps?',
    signal:
      'Patients report interruptions around reauthorization, and practices often learn about missing documents too late.',
    choice:
      'I’d test an upcoming-renewal list with access specialists and practices. Confirm the next review date before offering a reminder.',
    reach:
      'Focus on plans where an earlier review is possible. Check whether the same approach fits a second benefit route.',
    effort:
      'Budget for document checks, exceptions and outreach. Review plan rules, contact permissions and who can see coverage information.',
    proof:
      'Compare renewal completion before expiry and access-related interruptions. Track queue use, unwanted contacts and staff time.',
    change:
      'If cases open on time but decisions still run late, work with Market Access to identify the constraint.',
  },
]

export const baseCase = { referrals: 1000, start: 70, stay: 80, minutes: 30 }
export function cohort({ referrals, start, stay, minutes }) {
  const started = (referrals * start) / 100
  return {
    started: Math.round(started),
    retained: Math.round((started * stay) / 100),
    hours: (referrals * minutes) / 60,
  }
}
