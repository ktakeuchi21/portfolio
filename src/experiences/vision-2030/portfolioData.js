// Scenarios and decision criteria are hypotheses. References describe the public context.
export const pressures = [
  {
    question: 'Can support teams keep pace with demand?',
    risks: ['capacity', 'access', 'handoffs', 'continuity'],
  },
  {
    question: 'Can each new program launch faster?',
    risks: ['launch', 'systems', 'visibility', 'adoption'],
  },
]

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
    question: 'Can patients switch channels without starting over?',
    known:
      'Patients can hear from the practice, the support team and a specialty pharmacy. Each may know a different part of the plan.',
    risk: 'More points of contact could leave patients coordinating their own support. Some might get duplicate calls while others hear nothing.',
    moment:
      'A patient asks about coverage online. When they reach a nurse, they have to explain the request again.',
    test: 'Follow requests from the website or app to a person. Ask patients which details they had to repeat and check which details the team had permission to use.',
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
    question: 'How easily can a patient reach a person?',
    problem: 'Someone who wants help after hours may never complete a form or reach a person.',
    bet: 'Let patients choose a language and a time to talk. With permission, give the nurse the request and the steps the patient already completed.',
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
    question: 'Where could teams shorten the wait for treatment?',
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
    title: 'Access across channels',
    headline: 'What should follow a patient from the app to a nurse?',
    signal:
      'If patients have to repeat a request, I’d check whether the nurse can see it, has permission to use it and knows who should respond.',
    choice:
      'I’d ask patients and nurses to try one handoff in the existing system. The patient chooses how to get help. The nurse picks up where the patient left off.',
    reach:
      'A shared way to request help could work across programs. Patients and local teams should shape language options, hours and alternatives to a phone call.',
    effort:
      'Check staffing, contact preferences and permission to share each detail. If the request is visible but unassigned, change the routing rule first.',
    proof:
      'Compare time to reach a person, repeat contacts and how often patients have to tell their story again. Include people who leave before getting help.',
    change:
      'If the nurse has the request but still needs an update from the pharmacy, I’d investigate that exchange before investing in another channel.',
  },
  {
    id: 'integration',
    title: 'Partner connectivity',
    headline: 'When would a shared connection be worth building?',
    signal:
      'If several programs are missing the same partner update, I’d check whether matching records by hand is delaying patient support.',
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
      'If patients report gaps around reauthorization, I’d check when practices first hear about missing documents.',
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
  {
    id: 'launch',
    title: 'Launch readiness',
    headline: 'What should argenx own across programs?',
    signal:
      'I’d compare two launches to find work that both teams built from scratch. Scheduling an education session is one place to look.',
    choice:
      'I’d ask argenx to define how teams book, confirm and follow up on a session. Partners could deliver it, and each patient community could help shape the content.',
    reach:
      'A second program could reuse scheduling and reporting while choosing its own educators, languages and session formats.',
    effort:
      'Compare ongoing maintenance and partner fees with the cost of building locally. Confirm who handles support and changes after launch.',
    proof:
      'Measure the time from approval to the first available session. Ask patients whether they could attend and got the help they needed.',
    change:
      'If adapting the shared service takes longer than setting up a local one, I’d narrow what the programs share.',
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
