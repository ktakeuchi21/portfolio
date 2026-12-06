import { inputs, route } from './engine.js'

// Each case has its own event ledger. Acknowledging one task cannot complete another.
export function openCase() {
  return {
    receipts: [],
    starts: [],
    tasks: [
      { id: 'verify', owner: 'Nurse Case Manager', kind: 'start call' },
      { id: 'coverage', owner: 'Access Manager', kind: 'coverage review', due: 16 },
    ],
  }
}

export function processReport(state, event) {
  const key = JSON.stringify([event.partner, event.id ?? event.event])
  const previous = state.receipts.find((r) => r.key === key)
  const day = event.day ?? 12
  const conflict =
    event.event === 'quick' &&
    ((previous && previous.day !== day) || state.starts.some((start) => start.day !== day))
  const decision = route({
    ...event,
    event: conflict ? 'conflict' : event.event,
    repeat: !conflict && (event.repeat || !!previous),
  })
  if (['SAFETY', 'HOLD', 'CONFLICT', 'REPLAY'].includes(decision.code)) {
    return { state, decision }
  }
  const start = decision.code === 'TEMP'
  const next = {
    receipts: [...state.receipts, { key, day: start ? day : null }],
    starts:
      start && !state.starts.length
        ? [{ day, received: event.received ?? 15, source: event.partner }]
        : state.starts,
    tasks: start ? state.tasks.filter((t) => t.id !== 'verify') : state.tasks,
  }
  return { state: next, decision }
}

export function runChecks(apply = processReport) {
  const report = { ...inputs('quick'), id: 'rx-041', day: 12, received: 15 }
  const initial = openCase()
  const first = apply(initial, report)
  const second = apply(first.state, { ...report, received: 16 })
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const repeatCalls = second.state.tasks.filter((t) => t.kind === 'start call').length
  const coverage = second.state.tasks.filter((t) => t.id === 'coverage')
  const conflict = apply(second.state, { ...report, day: 14 })
  const hold = apply(initial, { ...report, consent: false })
  const safety = apply(second.state, { ...report, consent: false, safety: true })
  return [
    [
      'Record the start once',
      'Day 12 start, day 15 receipt. On day 16 the pharmacy resends the same event ID. Keep the original dates and log only the repeat receipt.',
      second.state.starts.length +
        ' start on file · ' +
        (second.decision.code === 'REPLAY' ? 'copy ignored' : second.decision.title),
      first.decision.code === 'TEMP' &&
        same(first.state.starts, [{ day: 12, received: 15, source: 'a' }]) &&
        second.decision.code === 'REPLAY' &&
        same(second.state, first.state) &&
        second.state.receipts.length === 1,
    ],
    [
      'Close only the start check',
      'Cancel the start call. The Access Manager still owns the coverage check due on day 16.',
      repeatCalls +
        ' repeat calls · Coverage with ' +
        (coverage.map((t) => t.owner).join(', ') || 'no coverage owner'),
      repeatCalls === 0 && same(second.state.tasks, [initial.tasks[1]]),
    ],
    [
      'Flag a changed date',
      'If the same report later says day 14, keep the first record and request reconciliation.',
      conflict.decision.title,
      conflict.decision.code === 'CONFLICT' && same(conflict.state, second.state),
    ],
    [
      'Hold an unverified report',
      'Without permission, prevent a routine update or call.',
      hold.decision.title,
      hold.decision.code === 'HOLD' && same(hold.state, initial),
    ],
    [
      'Send a safety concern for review',
      'Route a concern to safety intake even on a duplicate with missing permission.',
      safety.decision.owner,
      safety.decision.code === 'SAFETY' &&
        safety.decision.owner === 'Safety intake' &&
        same(safety.state, second.state),
    ],
  ].map(([name, expected, observed, pass]) => ({ name, expected, observed, pass }))
}

export const baseline = {
  repeats: 16,
  retold: 12,
  respondents: 40,
  missed: 0,
  due: 40,
  lag: 3,
  start: 12,
  minutes: 8,
  use: null,
  critical: 0,
}
const improved = { ...baseline, repeats: 9, retold: 6, lag: 1, minutes: 7, use: 85 }
export const comparisons = {
  faster: ['Faster reports only', { ...baseline, lag: 1, use: 85 }],
  fewer: ['Fewer repeat calls', improved],
  missed: ['Missed follow-up', { ...improved, missed: 1 }],
  pending: ['Incomplete feedback', { ...improved, retold: null, respondents: 0 }],
}
export function readout(b) {
  const a = baseline
  if (b.critical > 0 || b.missed > 0)
    return [
      'pause',
      'Pause the new rule',
      b.critical > 0
        ? 'Restore the prior queue. Ask Safety and Privacy to review the incident before restarting.'
        : 'One coverage check was missed. Restore the prior queue, assign the overdue check and reconcile every open task.',
    ]
  if (Object.keys(a).some((k) => b[k] == null) || !b.respondents || !b.due)
    return [
      'wait',
      'Keep the pilot small',
      'Patient feedback or follow-up is incomplete. Check who is missing and finish the review before expanding.',
    ]
  if (b.repeats >= a.repeats || b.retold / b.respondents >= a.retold / a.respondents)
    return [
      'revise',
      'Revisit the cause of repeat calls',
      'The report arrived sooner, but patients still repeated themselves just as often. Review those calls with nurses to find out why.',
    ]
  if (b.use < 80 || b.minutes > a.minutes || b.lag > a.lag * 0.8)
    return [
      'revise',
      'Revise the workflow',
      'Check staff adoption, review time and reporting delays with the first team before involving a second.',
    ]
  return [
    'extend',
    'Test with a second team',
    'Patients reported less repetition and every coverage check was on time. Confirm the pattern holds across teams before wider use.',
  ]
}
export function measures(b) {
  return [
    ['Repeat calls per 100 cases', (x) => x.repeats],
    [
      'Patients who retold their story',
      (x) => (x.respondents ? x.retold + ' of ' + x.respondents : 'Awaiting replies'),
    ],
    ['Missed coverage checks', (x) => x.missed + ' of ' + x.due],
    ['Median reporting delay', (x) => x.lag + ' day' + (x.lag === 1 ? '' : 's')],
    ['Median time to first dose', (x) => x.start + ' days'],
    ['Staff time per review', (x) => x.minutes + ' min'],
    ['Weekly staff use', (x) => (x.use == null ? 'Prior process' : x.use + '%')],
    ['Critical safety or privacy issues', (x) => x.critical],
  ].map(([name, format]) => [name, format(baseline), format(b)])
}
