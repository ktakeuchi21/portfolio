export const initiatives = [
  [
    'learn',
    'Reconcile start dates',
    250000,
    1,
    'Discover',
    'Analytics + Patient Services',
    [],
    [5, 5, 3],
    'Cover a 50-referral audit, patient interviews, legal review, data mapping and a technical feasibility test. Seek a quote before releasing the full amount.',
    'Stop if source evidence is insufficient to classify starts.',
  ],
  [
    'events',
    'Partner event exchange',
    450000,
    3,
    'Integrate',
    'Digital Technology',
    ['learn'],
    [5, 4, 5],
    'Agree on one event dictionary, partner receipt and error queue. Reuse transport already under contract.',
    'Expand after two reporting cycles reconcile within the agreed tolerance.',
  ],
  [
    'cases',
    'Shared follow-up rules',
    350000,
    3,
    'Extend',
    'Patient Services',
    ['learn'],
    [5, 4, 4],
    'Configure case ownership and same-purpose contact checks in the incumbent workflow.',
    'Stop if failure to acknowledge a task creates unowned cases.',
  ],
  [
    'adopt',
    'Training and adoption',
    200000,
    2,
    'Operate',
    'Patient Services + Education',
    ['learn'],
    [4, 5, 3],
    'Train a small cohort, measure weekly use and observe workarounds with supervisors.',
    'Redesign if staff use a parallel queue to complete core work.',
  ],
  [
    'assist',
    'Assisted case review',
    400000,
    4,
    'Pilot',
    'Product + Safety + DT',
    ['cases', 'adopt'],
    [4, 2, 5],
    'Evaluate existing licensed tools first. Start with source-linked summaries in shadow mode.',
    'Keep manual review if net time fails to improve or critical errors remain.',
  ],
  [
    'reuse',
    'Second partner rollout',
    300000,
    3,
    'Reuse',
    'Partner operations',
    ['events', 'cases', 'adopt'],
    [4, 3, 5],
    'Port the same events to another partner and measure configuration effort and exceptions.',
    'Revisit the shared design if the second integration needs a new event model.',
  ],
  [
    'portal',
    'Patient status experience',
    550000,
    5,
    'Buy or extend',
    'Patient Experience + DT',
    ['learn', 'events'],
    [3, 2, 2],
    'Test status wording in an existing channel with patients before procuring new software.',
    'Defer if current channels meet the need or a reliable status is unavailable.',
  ],
].map(([id, name, cost, months, mode, owner, deps, ratings, detail, gate]) => ({
  id,
  name,
  cost,
  months,
  mode,
  owner,
  deps,
  ratings,
  detail,
  gate,
}))
export const byId = Object.fromEntries(initiatives.map((x) => [x.id, x]))
export const base = {
  budget: 2000000,
  chosen: ['learn', 'events', 'cases', 'adopt', 'assist'],
  priority: 'evidence',
  eligible: 18000,
  volume: 12000,
  cases: 12,
  minutes: 22,
  staff: 42,
  admin: 38,
  auto: 45,
  review: 3,
  adoption: 70,
  rate: 75,
  run: 190000,
  extra: 0,
  baseline: 68,
  resolved: 35,
  wait: 16,
  addressable: 20,
  days: 3,
  paid: 0,
}
export const fields = [
  ['eligible', 'Eligible referrals / year', 1000, 60000, 1000, 'n'],
  ['volume', 'Enrolled cases / year', 500, 60000, 500, 'n'],
  ['cases', 'Reviews per case', 1, 30, 1, 'n'],
  ['minutes', 'Minutes per review', 5, 60, 1, 'min'],
  ['staff', 'Nurse team size', 5, 200, 1, 'n'],
  ['admin', 'Time spent on administration', 5, 85, 1, '%'],
  ['auto', 'Review work avoided', 0, 90, 1, '%'],
  ['review', 'Human check per review', 0, 15, 1, 'min'],
  ['adoption', 'Staff adoption', 0, 100, 5, '%'],
  ['rate', 'Loaded hourly cost', 30, 150, 5, '$'],
  ['run', 'Annual operating cost', 0, 700000, 10000, '$'],
  ['extra', 'Additional setup cost', 0, 1000000, 25000, '$'],
  ['paid', 'Capacity converted to spend reduction', 0, 100, 5, '%'],
  ['baseline', 'Starts with known status', 0, 100, 1, '%'],
  ['resolved', 'Unknown statuses resolved', 0, 100, 5, '%'],
  ['wait', 'Mean days to start', 3, 45, 1, 'd'],
  ['addressable', 'Cases with avoidable delay', 0, 100, 5, '%'],
  ['days', 'Days removed in affected cases', 0, 14, 1, 'd'],
]
export const weights = {
  evidence: [0.35, 0.5, 0.15],
  patient: [0.65, 0.2, 0.15],
  scale: [0.3, 0.2, 0.5],
}
export function requirements(ids) {
  const selected = new Set(ids)
  function add(id) {
    for (const d of byId[id].deps) {
      selected.add(d)
      add(d)
    }
  }
  ids.forEach(add)
  return initiatives.filter((i) => selected.has(i.id)).map((i) => i.id)
}
export function toggle(ids, id) {
  return ids.includes(id)
    ? ids.filter((v) => !requirements([v]).includes(id))
    : requirements([...ids, id])
}
export function score(row, mode) {
  return row.ratings.reduce((n, v, i) => n + v * weights[mode][i], 0)
}
export function recommend(m) {
  let ids = []
  const order = [...initiatives].sort(
    (a, b) => score(b, m.priority) - score(a, m.priority) || a.cost - b.cost,
  )
  for (const p of order) {
    const next = requirements([...ids, p.id])
    if (next.reduce((n, id) => n + byId[id].cost, 0) <= m.budget) ids = next
  }
  return ids
}
export function model(m) {
  const has = (id) => m.chosen.includes(id),
    spend = m.chosen.reduce((a, id) => a + byId[id].cost, 0),
    setup = spend + m.extra,
    bal = m.budget - setup
  const n = Math.min(m.eligible, m.volume),
    adopt = m.adoption / 100,
    work = (n * m.cases * m.minutes) / 60,
    capacity = (m.staff * 1680 * m.admin) / 100
  const share = has('assist') ? 1 : has('cases') ? 0.4 : 0,
    save = (m.auto / 100) * share - m.review / m.minutes
  const hours = share ? Math.min(work, capacity) * adopt * save : 0,
    value = hours * m.rate,
    fte = hours / 1680
  const annual = m.chosen.some((id) => id !== 'learn') ? m.run : 0,
    total = setup + annual,
    net = value - annual,
    cash = value > 0 ? (value * m.paid) / 100 : value
  const visibility = has('events') ? (((100 - m.baseline) * m.resolved) / 100) * adopt : 0
  const delta = has('cases') ? ((Math.min(m.days, m.wait) * m.addressable) / 100) * adopt : 0
  return {
    spend,
    setup,
    bal,
    n,
    work,
    capacity,
    hours,
    value,
    fte,
    annual,
    total,
    net,
    cash,
    share,
    roi: total ? (value - total) / total : null,
    cashRoi: total ? (cash - total) / total : null,
    per: total / n,
    payback: net > 0 ? setup / net : null,
    visibility,
    known: m.baseline + visibility,
    resolved: (n * visibility) / 100,
    delta,
    delay: m.wait - delta,
    roi3: setup + 3 * annual ? (3 * value - setup - 3 * annual) / (setup + 3 * annual) : null,
  }
}
export function recommendation(m) {
  const c = model(m),
    has = (id) => m.chosen.includes(id)
  if (c.bal < 0)
    return 'The proposal exceeds the setup budget. Defer a later release or revise the envelope before committing.'
  if (!m.chosen.length)
    return 'Start with a small review of actual handoffs. Defer software commitments until the evidence is clear.'
  if (!has('events') && !has('cases'))
    return 'I’d compare 50 referrals first. If reporting is timely, I’d focus on what is delaying care.'
  if (has('cases') && !has('events') && !has('assist') && c.hours > 0)
    return 'I’d test one follow-up rule in the current queue. If that resolves repeat calls, I’d defer the partner integration.'
  if (!has('cases'))
    return 'I’d test a single partner feed only if slower reporting causes missed or redundant follow-up.'
  if (!has('adopt'))
    return 'Add staff training before rollout. A reliable signal has value only when someone acts on it.'
  if (c.hours <= 0)
    return 'Keep the manual workflow. Under these assumptions, review consumes all available time savings.'
  if (has('assist'))
    return 'I’d review referrals first. I’d expand AI assistance only if nurses save time after corrections and the safety checks pass.'
  if (has('reuse'))
    return 'Reuse the first partner’s definitions. Expand only if partner two requires less setup and preserves data quality.'
  return 'Pilot a shared follow-up rule with one pharmacy. Test whether it reduces duplicate calls and unresolved starts.'
}
export const metrics = [
  [
    'Start visibility',
    'Eligible Path cases with a dated first-use report by day 30 ÷ all eligible enrolled cases with 30 days of follow-up.',
    'Analytics',
    'Weekly',
    'Keep unknowns in the denominator. Show reported non-starts separately.',
  ],
  [
    'Time to treatment',
    'Days from signed prescription to first documented use, reported as median and 90th percentile among known starts.',
    'Patient Services',
    'Monthly',
    'Report unknowns and censored cases alongside the distribution.',
  ],
  [
    'Reporting lag',
    'Program receipt minus the original first-use date for matched, permissioned reports.',
    'Partner operations',
    'Weekly',
    'Separate partner documentation lag from transfer time.',
  ],
  [
    'Duplicate outreach',
    'Same-purpose repeat contacts within 48 hours per 100 active cases, excluding requested follow-ups.',
    'Nurse lead',
    'Weekly',
    'Review cancellations and patient preferences before adjudicating duplicates.',
  ],
  [
    'Patient effort',
    'Patients who say they had to repeat their story to another team ÷ all who answered that question during follow-up.',
    'Patient Experience',
    'Each pilot cohort',
    'Invite everyone in the cohort. Report response rates and look for differences by language, channel and route.',
  ],
  [
    'Missed coverage checks',
    'Required coverage follow-ups past the agreed deadline without a completed check ÷ all coverage follow-ups due in the period.',
    'Access Manager',
    'Daily',
    'Reconcile due work against the previous queue. A missed check stops expansion even if call volumes fall.',
  ],
  [
    'Adoption',
    'Assigned staff completing an eligible action in the workflow ÷ staff with an eligible case that week.',
    'Service operations',
    'Weekly',
    'Observe rework and parallel trackers. Logins alone carry little meaning.',
  ],
  [
    'Net time recovered',
    'Median manual handling minutes minus assisted minutes including review, rework and escalations, for comparable cases.',
    'Operations + Finance',
    'Fortnightly',
    'Confirm where recovered time goes before counting any cash savings.',
  ],
  [
    'Safety and privacy',
    'Count missed escalations, unresolved critical findings and unpermitted contacts across all reviewed records.',
    'Safety + Privacy',
    'Daily',
    'Stop expansion on any critical miss. Retain the established reporting path.',
  ],
  [
    'Continuity at renewal',
    'Renewals with a documented coverage interruption ÷ all renewals due in the period, with unknown outcomes shown separately.',
    'Market Access + Analytics',
    'Monthly',
    'Verify treatment gaps with patients and their care teams. A coverage gap alone cannot establish an interruption in therapy.',
  ],
  [
    'Reuse',
    'Partner-two effort for the same event set ÷ partner-one effort, with quality and volume shown beside it.',
    'Digital Technology',
    'Per release',
    'Check schema exceptions and recurring support hours.',
  ],
]
