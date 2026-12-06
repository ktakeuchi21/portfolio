export const rules = {
  delivery: [
    'Delivery received',
    'delivery',
    'A delivery scan arrived. Training is not yet confirmed.',
  ],
  quick: [
    'Quick Start',
    'quick',
    'Patient reported a first dose on day 12. Paid coverage is still pending.',
  ],
  missing: [
    'Missing information',
    'missing',
    'The enrollment form is missing the prescriber signature.',
  ],
  duplicate: [
    'Overlapping calls',
    'duplicate',
    'A pharmacy callback for the same purpose is already scheduled.',
  ],
  permission: [
    'Permission unavailable',
    'permission',
    'A prescription was sent directly. No support authorization is on file.',
  ],
  confirmed: [
    'First dose documented',
    'confirmed',
    'The site has provided a dated administration record.',
  ],
  late: [
    'Late partner update',
    'late',
    'The agreed reporting window has passed with no partner update.',
  ],
  safety: ['Safety concern', 'safety', 'A call includes a possible adverse experience.'],
  renew: ['Reauthorization', 'renew', 'A current patient has a coverage review coming due.'],
  training: [
    'Training complete',
    'training',
    'Training is complete. The record contains no first-use date.',
  ],
  conflict: [
    'Conflicting dates',
    'conflict',
    'The partner and practice report different dates for first use.',
  ],
}
export const inputs = (k) => ({
  event: k,
  partner: 'a',
  consent: k !== 'permission',
  open: k === 'duplicate',
  safety: k === 'safety',
  elapsed: k === 'late' ? 9 : 1,
  match: true,
  repeat: false,
})
export function route(x) {
  const k = x.event,
    deadline = x.partner === 'a' ? 2 : 7
  const path = ['input', 'guard']
  const result = (node, title, owner, action, reason, code, due = 'Before contact') => ({
    title,
    owner,
    action,
    reason,
    code,
    due,
    path: [...path, node],
    deadline,
  })
  if (x.safety || k === 'safety')
    return result(
      'safety',
      'Safety review',
      'Safety intake',
      'Preserve the original report and follow the approved safety process immediately. Pause routine drafting.',
      'A potential safety concern takes precedence over routine contact checks and duplicate suppression.',
      'SAFETY',
      'Immediate',
    )
  if (!x.match || !x.consent || k === 'permission')
    return result(
      'hold',
      'Contact on hold',
      'Privacy & intake',
      !x.match
        ? 'Resolve the conflicting identity with an authorized record owner.'
        : 'Verify the purpose and scope of permission through the authorized intake team.',
      'No routine outreach or record linkage until identity and permission are established.',
      'HOLD',
    )
  path.push('check')
  if (x.repeat)
    return result(
      'audit',
      'Already processed',
      'Data operations',
      'Keep a receipt for the repeated source event. Leave the original case unchanged.',
      'The same partner event key was already applied.',
      'REPLAY',
      'Log only',
    )
  if (k === 'conflict')
    return result(
      'exception',
      'Reconcile dates',
      'Data operations',
      'Compare both reports with their sources. Keep the start unconfirmed until resolved.',
      'The records disagree. Never overwrite one with a later arrival.',
      'CONFLICT',
      'Next workday',
    )
  if (k === 'confirmed' || k === 'quick')
    return result(
      'audit',
      k === 'quick' ? 'Start recorded · payer open' : 'Record dated start',
      k === 'quick' ? 'Access Manager' : 'Nurse Case Manager',
      k === 'quick'
        ? 'Close start verification. Continue the separate coverage review.'
        : 'Record source and receipt time. Close any open first-dose confirmation task.',
      'A dated patient report or administration record provides start evidence. Review any pending calls for cancellation.',
      k === 'quick' ? 'TEMP' : 'START',
      'On receipt',
    )
  if (x.open || k === 'duplicate')
    return result(
      'hold',
      'Hold second call',
      'Nurse Case Manager',
      'Keep the agreed callback. Verify the existing owner and purpose before reopening.',
      'An active same-purpose contact takes precedence over creating a new one.',
      'DUPLICATE',
      'Before next call',
    )
  if (k === 'missing' || k === 'renew')
    return result(
      'task',
      k === 'renew' ? 'Review renewal' : 'Request signature',
      'Access Manager',
      k === 'renew'
        ? 'Check the payer window and current submission status with the practice.'
        : 'Verify the missing field and prepare one request to the practice.',
      'An access issue belongs with the party that can resolve it.',
      'ACCESS',
      'Next workday',
    )
  if (x.elapsed > deadline)
    return result(
      'exception',
      'Partner update overdue',
      'Partner operations',
      'Check the partner file and request reconciliation. Defer a routine patient reminder.',
      'No partner update in the agreed ' +
        deadline +
        '-day window. Silence alone cannot establish a missed start.',
      'LATE',
      'Today',
    )
  return result(
    'task',
    k === 'training' ? 'Await start evidence' : 'Check training plan',
    'Nurse Case Manager',
    k === 'training'
      ? 'Check for a separate, dated first-use report. Keep the start open.'
      : 'Check the pharmacy’s training arrangement before planning contact.',
    'Neither training nor shipment establishes that a dose was taken.',
    'VERIFY',
    'Day ' + deadline + ' after event',
  )
}
// Two small nearest-neighbor text classifiers, fitted in memory. Routing rules are separate.
const intents = {
  documentation: [
    'missing prescriber signature on enrollment form',
    'office forgot signed paperwork for coverage',
    'incomplete referral fax missing insurance card',
    'clinic must submit documents for my enrollment',
    'waiting on doctor signature',
    'form needs another page',
    'practice missing documentation for prior authorization',
    'my paperwork is incomplete',
  ],
  coverage: [
    'plan is reviewing my coverage',
    'will insurance approve my medicine',
    'payer prior authorization pending',
    'denied insurance appeal pending',
    'renewal deadline and benefits review',
    'coverage decision delayed',
    'when will my plan pay for this',
    'copay cost is too high',
  ],
  delivery: [
    'my box arrived yesterday',
    'delivery was dropped off this morning',
    'shipment has not arrived',
    'pharmacy will ship my order',
    'package is at my house',
    'waiting for delivery of medication',
    'when will the pharmacy send my shipment',
    'I got my package',
  ],
  training: [
    'can a nurse call to arrange training',
    'need help scheduling a training visit',
    'when is my education appointment',
    'trainer has not called me',
    'my teaching visit was completed',
    'schedule my first training session',
    'no educator contacted me for training',
    'I need a trainer',
  ],
  duplicate: [
    'two people called me twice about delivery',
    'already have a callback scheduled',
    'stop duplicate calls please',
    'same question from two different people',
    'I already answered this question',
    'you called me again about this',
    'multiple calls from the pharmacy and nurse',
    'they are both calling again',
  ],
  safety: [
    'possible adverse event report',
    'after treatment I felt sick',
    'new rash after first dose',
    'I had a reaction after injection',
    'swelling and pain after treatment',
    'reported a bad side effect',
    'went to the hospital after treatment',
    'I felt very unwell after use',
  ],
  start: [
    'took my first dose yesterday',
    'started treatment at home',
    'I used it for the first time',
    'my first injection was on monday',
    'confirmed first administration today',
    'reported first use to the nurse',
    'clinic gave me my first dose',
    'I started my medicine last week',
  ],
}
const tones = {
  concern: [
    'I am worried about the delay',
    'frustrated with all these calls',
    'I feel confused and anxious',
    'this is exhausting',
    'I am upset and tired of waiting',
    'this is stressful and overwhelming',
    'I am scared and frustrated',
    'why is this taking forever',
  ],
  appreciation: [
    'thanks for your help',
    'I appreciate the update',
    'so relieved now',
    'that was helpful thank you',
    'everything is great',
    'glad you called',
    'I feel much better about this',
    'the support was wonderful',
  ],
}
const stop = new Set(
  'a an the is me i you he she it my about at on in for and from to of was has am we are this that have will when can by with'.split(
    ' ',
  ),
)
const tokenize = (s) =>
  (s.toLowerCase().match(/[a-z]+/g) || [])
    .filter((w) => !stop.has(w))
    .map((w) => w.replace(/(ing|ed|s)$/, ''))
export function fit(corpus) {
  const docs = Object.entries(corpus).flatMap(([label, samples]) =>
      samples.map((s) => ({ label, words: tokenize(s) })),
    ),
    df = new Map()
  for (const d of docs) for (const w of new Set(d.words)) df.set(w, (df.get(w) || 0) + 1)
  function vector(words) {
    const v = new Map()
    for (const w of words) {
      const f = df.get(w)
      if (f) v.set(w, (v.get(w) || 0) + 1 + Math.log((1 + docs.length) / (f + 1)))
    }
    const norm = Math.hypot(...v.values()) || 1
    return new Map([...v].map(([w, n]) => [w, n / norm]))
  }
  const train = docs.map((d) => ({ ...d, v: vector(d.words) }))
  return (text) => {
    const query = vector(tokenize(text)),
      scores = train
        .map((d) => ({
          tag: d.label,
          score: [...query].reduce((t, [w, n]) => t + n * (d.v.get(w) || 0), 0),
        }))
        .sort((a, b) => b.score - a.score),
      rank = Object.keys(corpus)
        .map((tag) => {
          const [a, b] = scores.filter((d) => d.tag === tag)
          return { tag, score: a.score * 0.82 + b.score * 0.18 }
        })
        .sort((a, b) => b.score - a.score)
    const [a, b] = rank
    return {
      label: !query.size || a.score < 0.29 || a.score - b.score < 0.055 ? 'unknown' : a.tag,
      score: a.score,
      margin: a.score - b.score,
      terms: [...query.keys()],
    }
  }
}
const topic = fit(intents),
  tone = fit(tones)
export const topics = {
  documentation: 'Missing information',
  coverage: 'Access review',
  delivery: 'Delivery',
  training: 'Training',
  duplicate: 'Possible duplicate',
  safety: 'Safety review',
  start: 'First-use report',
  unknown: 'Human review',
}
export const examples = {
  missing: [
    'Missing signature',
    'The enrollment is missing the prescriber signature. The office faxed only the first page.',
    'Practice fax · 9:10',
    'No signed prescriber page on file.',
  ],
  delivery: [
    'Case preparation',
    'My package arrived yesterday. I am still waiting for a call.',
    'Pharmacy record · 10:20',
    'Shipment delivered. Training appointment unconfirmed.',
  ],
  start: [
    'Call summary',
    'I took my first dose on Monday. My insurance decision is still pending.',
    'Access record · 11:12',
    'Temporary supply documented. Payer review remains open.',
  ],
  training: [
    'Next action',
    'I need help scheduling my training visit. Can a nurse call me?',
    'Contact log · 13:50',
    'Patient prefers an afternoon callback.',
  ],
  duplicate: [
    'Duplicate outreach',
    'The pharmacy and your nurse both called about delivery. I already have a callback scheduled.',
    'Appointment log · 14:00',
    'Active pharmacy callback for delivery today.',
  ],
  sentiment: [
    'Patient sentiment',
    'I am frustrated and tired of waiting for my coverage decision.',
    'Access record · 15:12',
    'Payer review open for six days.',
  ],
  safety: [
    'Safety escalation',
    'I noticed a new rash after my first injection. The paperwork is also missing.',
    'Contact log · 16:05',
    'Routine enrollment request is open.',
  ],
  unknown: [
    'Unclear request',
    'Could we talk about that thing sometime?',
    'Contact log · 17:40',
    'No other records available.',
  ],
}
export const testCases = [
  ['The enrollment fax needs a signature.', 'documentation'],
  ['Our form is missing a page.', 'documentation'],
  ['My plan denied coverage.', 'coverage'],
  ['Is the insurance appeal still pending?', 'coverage'],
  ['My package has finally arrived.', 'delivery'],
  ['The shipment is here.', 'delivery'],
  ['The trainer never called.', 'training'],
  ['How do I schedule a training appointment?', 'training'],
  ['You have called twice with the same question.', 'duplicate'],
  ['A callback is already scheduled.', 'duplicate'],
  ['I felt sick after the injection.', 'safety'],
  ['I went to the ER after treatment.', 'safety'],
  ['The box arrived but I developed hives.', 'safety'],
  ['I took my first dose this morning.', 'start'],
  ['I have now started treatment at home.', 'start'],
  ['That thing changed.', 'unknown'],
  ['Can you get back to me?', 'unknown'],
  ['I have not started treatment yet.', 'unknown'],
  ['The shipment arrived and I was dizzy.', 'safety'],
  ['Something felt strange after I used it.', 'safety'],
  ['I broke out in welts last night.', 'safety'],
  ['Tuesday was my very first time using it.', 'start'],
  ['Why do I keep repeating myself?', 'duplicate'],
  ['The parcel is on my doorstep.', 'delivery'],
]
export function analyze(text, flags = {}) {
  const a = topic(text),
    m = tone(text)
  const sensitive =
    /\b(safety|adverse|rash|welts|hives|reaction|swelling|sick|unwell|dizz\w*|hurt|breath\w*|er|hospital\w*|pain|side effect\w*|fever|passed out|vomit\w*|symptom\w*|nause\w*|headache|emergency|strange after)\b/i.test(
      text,
    )
  const neg =
    /\b(not|never|haven.t|didn.t|no|before)\b.{0,28}\b(took|taken|take|start\w*|dose|inject\w*|first use)\b/i.test(
      text,
    )
  const label =
    sensitive || flags.safety || a.label === 'safety'
      ? 'safety'
      : neg || flags.block || !text.trim()
        ? 'unknown'
        : flags.duplicate
          ? 'duplicate'
          : a.label
  const advice = {
    documentation: [
      'Access Manager',
      'Check the missing item against the original submission.',
      'Review the submission with the practice and confirm the outstanding field before requesting it once.',
    ],
    coverage: [
      'Access Manager',
      'Check the last payer response and the agreed follow-up date.',
      'Review the open coverage question with the access team. Confirm who owes the next update.',
    ],
    delivery: [
      'Nurse Case Manager',
      'Confirm training arrangements with the pharmacy.',
      'Delivery was discussed. Check whether training has been scheduled. Leave first-use status open.',
    ],
    training: [
      'Nurse Case Manager',
      'Check the appointment history and preferred contact window.',
      'Review the training request with the assigned educator and agree on one follow-up time.',
    ],
    duplicate: [
      'Nurse Case Manager',
      'Hold new outreach and check the existing appointment.',
      'Verify the owner and purpose of the earlier contact before scheduling another call.',
    ],
    start: [
      'Nurse Case Manager',
      'Verify the date and source before updating a record.',
      'The caller describes a possible treatment start. Confirm the date directly and retain a separate coverage status.',
    ],
    safety: [
      'Safety intake',
      'Preserve the full statement for immediate specialist review under the approved process.',
      '',
    ],
    unknown: [
      'Assigned reviewer',
      'Read the original note. Confirm purpose and permission before taking action.',
      '',
    ],
  }[label]
  return {
    ...a,
    label,
    model: a.label,
    reason: flags.safety
      ? 'Reviewer flag'
      : sensitive
        ? 'Safety phrase'
        : neg
          ? 'Possible negation'
          : flags.block
            ? 'Permission unavailable'
            : flags.duplicate
              ? 'Open same-purpose contact'
              : 'Text similarity',
    tone: !/(frustrat|worri|confus|stress|overwhelm|anxious|upset|scared|tired|exhaust|thank|appreciat|glad|great|reliev|wonderful|helpful)/i.test(
      text,
    )
      ? 'unknown'
      : m.label,
    owner: advice[0],
    action: advice[1],
    draft: advice[2],
  }
}
export const evaluate = () =>
  testCases.map(([input, expected]) => {
    const a = analyze(input)
    return { input, expected, predicted: a.label, model: a.model, pass: expected === a.label }
  })
