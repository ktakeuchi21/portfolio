export const scenarios = [
  [
    'quick',
    'Quick Start',
    'I’ve started treatment. Why is my coverage still pending?',
    'form guide',
  ],
  [
    'standard',
    'Home delivery',
    'The package arrived. Who do I call about training?',
    'guide self',
  ],
  [
    'missing',
    'Missing information',
    'My doctor sent the prescription. What is holding it up?',
    'pa form',
  ],
  [
    'direct',
    'Direct referral',
    'My prescription went to the pharmacy. Am I enrolled in support?',
    'guide',
  ],
  [
    'site',
    'Treatment site',
    'I have an appointment. When will the office confirm treatment?',
    'benefit sc',
  ],
  [
    'overlap',
    'Overlapping outreach',
    'Why am I getting the same question twice?',
    'team guide',
  ],
  [
    'renew',
    'Reauthorization',
    'My coverage is up for review. Who is following it?',
    'pa benefit',
  ],
]
export const treatments = {
  CIDP: 'Chronic inflammatory demyelinating polyneuropathy',
  gMG: 'Generalized myasthenia gravis',
}
export const dayLabel = (n) => (n == null ? 'Unknown' : 'Day ' + n)
export const feeds = [
  ['daily', 'Pharmacy A · daily'],
  ['batch', 'Pharmacy B · weekly'],
]
export function patientStory(key = 'quick', dx = 'CIDP', feed = 'daily') {
  const home = key !== 'site',
    direct = key === 'direct',
    quick = key === 'quick',
    gap = key === 'missing',
    renew = key === 'renew',
    delayed = renew && feed === 'late',
    overlap = key === 'overlap',
    batch = feed === 'batch' && home
  const order = renew ? 'Renewal review opens' : 'Prescription signed'
  const first = renew ? null : gap ? 20 : quick ? 12 : home ? 10 : 14
  const paid = renew ? (delayed ? 27 : 22) : gap ? 15 : quick ? 21 : 6
  const delivered = home && !renew ? first - 3 : null,
    training = delivered === null ? null : first - 1
  const logged = first == null ? null : first + (home ? 1 : 0),
    seen =
      direct || renew ? null : batch ? Math.ceil((logged + 1) / 7) * 7 : logged + (home ? 2 : 1)
  const focus = quick ? 12 : gap ? 6 : renew ? 25 : overlap ? 8 : first
  const rows = []
  function event(d, lane, title, actor, note, owner, code = '') {
    if (d != null) rows.push({ d, lane, title, actor, note, owner, code })
  }
  event(
    0,
    0,
    order,
    'Practice',
    renew
      ? 'A renewal window opens for an established patient. The original start predates this review.'
      : 'The patient and prescriber agree on ' +
          (home ? 'the home route.' : 'provider administration.'),
    'Practice',
    'order',
  )
  event(
    1,
    1,
    direct
      ? 'Direct prescription received'
      : renew
        ? 'Plan documents requested'
        : 'Enrollment received',
    direct ? 'Specialty pharmacy' : 'Access Manager',
    direct
      ? 'The pharmacy receives the prescription without a Path enrollment.'
      : 'Review the request and check purpose-specific permission.',
    'Access',
  )
  if (!direct)
    event(
      2,
      2,
      renew ? 'Renewal task opened' : 'Enrollment recorded',
      'Patient Services',
      'A support case may now be followed within the recorded permission.',
      'Access',
      'enroll',
    )
  event(
    3,
    1,
    'Coverage review opened',
    'Payer',
    'Coverage and treatment progress have separate histories.',
    'Access',
  )
  if (!direct)
    event(
      4,
      2,
      'Coverage pending',
      'Access Manager',
      'The plan has not returned a decision. Record the next planned check.',
      'Access',
      'pending',
    )
  if (gap || renew) {
    event(
      5,
      1,
      'Document requested',
      'Payer',
      dx === 'CIDP'
        ? 'The practice is asked to provide a supporting clinical record.'
        : 'The practice is asked for additional documentation of the request.',
      'Practice',
      'gap',
    )
    event(
      6,
      2,
      'Office follow-up due',
      'Access Manager',
      'One owner checks for the document before another request goes out.',
      'Practice',
    )
    event(
      renew ? 17 : 11,
      1,
      'Practice sends record',
      'Practice',
      'The practice has responded to the outstanding request.',
      'Access',
    )
    event(
      renew ? 18 : 12,
      2,
      'Submission acknowledged',
      'Access Manager',
      'Close the missing-information task. Keep the coverage review open.',
      'Access',
      'ack',
    )
  }
  if (quick) {
    event(
      6,
      1,
      'Temporary supply arranged',
      'Program partner',
      'Eligibility was independently confirmed for this example. Paid coverage remains open.',
      'Access',
      'temporary',
    )
    event(
      7,
      2,
      'Quick Start recorded',
      'Access Manager',
      'Track temporary access separately from payer authorization.',
      'Access',
    )
  }
  event(
    paid,
    1,
    renew ? 'Coverage renewed' : 'Coverage approved',
    'Payer',
    'A favorable decision records paid access. It gives no evidence of administration.',
    'Access',
    'paid',
  )
  if (!direct)
    event(
      paid + 1,
      2,
      'Coverage update received',
      'Access Manager',
      'Reconcile the plan decision and close the coverage task.',
      'Access',
      'paidSeen',
    )
  if (renew) {
    event(
      19,
      2,
      'Next update agreed',
      'Access Manager',
      'The current authorization runs through day 24. Agree on an update that day even if the decision is pending.',
      'Access',
      'agreed',
    )
    event(
      24,
      0,
      delayed ? 'Update while review is open' : 'Renewal update received',
      'Patient',
      delayed
        ? 'The Access Manager explains that the practice sent the records and the plan is still reviewing them. The patient has one contact for the next update.'
        : 'The Access Manager confirms the renewal and asks about any interruption in care.',
      'Access',
      'updated',
    )
    if (delayed) {
      event(
        25,
        2,
        'Coverage status escalated',
        'Access Manager',
        'The previous authorization window has ended. Check the effective date with the plan. Keep the same owner and the agreed patient contact.',
        'Access',
        'escalated',
      )
      event(
        28,
        0,
        'Decision shared with patient',
        'Access Manager',
        'Share the decision through the agreed channel. Ask separately about any interruption in treatment.',
        'Access',
        'shared',
      )
    } else {
      event(
        25,
        0,
        'Patient reports no interruption',
        'Patient',
        'The patient confirms uninterrupted treatment. Record the answer separately from the payer decision.',
        'Patient Services',
        'continuity',
      )
    }
  } else {
    if (home) {
      event(
        delivered - 1,
        1,
        'Shipment released',
        'Specialty pharmacy',
        'A shipping record identifies a parcel in transit.',
        'Pharmacy',
      )
      event(
        delivered,
        0,
        'Delivery received',
        'Patient',
        'The patient has the medication. Confirm the arrangements for training.',
        'Pharmacy',
        'delivered',
      )
      event(
        delivered,
        1,
        'Delivery scan recorded',
        'Specialty pharmacy',
        'The partner has a delivery record.',
        'Pharmacy',
      )
      if (!direct)
        event(
          batch ? Math.ceil(delivered / 7) * 7 : delivered + 1,
          2,
          'Delivery update received',
          'Patient Services',
          'Check the next planned contact before assigning outreach.',
          'Nurse',
        )
      event(
        training,
        0,
        'Training completed',
        'Patient and trainer',
        'The patient has had a training visit. A separate report is needed for a first dose.',
        'Nurse',
        'training',
      )
      event(
        training,
        1,
        'Training outcome recorded',
        'Trainer',
        'The training result goes to the practice. Check whether actual use was documented independently.',
        'Practice',
      )
      if (overlap) {
        event(
          8,
          1,
          'Pharmacy callback booked',
          'Pharmacy',
          'A call about delivery is already scheduled.',
          'Pharmacy',
        )
        event(
          8,
          2,
          'Second callback proposed',
          'Nurse Case Manager',
          'Check the pharmacy appointment and hold the duplicate contact.',
          'Nurse',
          'duplicate',
        )
      }
    } else {
      event(
        8,
        0,
        'Appointment booked',
        'Treatment site',
        'Appointment status is independent of whether treatment occurs.',
        'Site',
      )
    }
    event(
      first,
      0,
      'First dose taken',
      home ? 'Patient' : 'Treatment site',
      home
        ? 'The patient starts at home. This event is visible here only from the patient’s perspective.'
        : 'The site administers treatment and records the service.',
      'Nurse',
      'first',
    )
    event(
      logged,
      1,
      home ? 'Patient reports first use' : 'Administration documented',
      home ? 'Specialty pharmacy' : 'Treatment site',
      'The record names day ' +
        first +
        ' as the treatment date and day ' +
        logged +
        ' as the documentation date.',
      'Partner',
      'report',
    )
    event(
      seen,
      2,
      'First-dose report received',
      'Patient Services',
      'Preserve the original date and receipt date. Close any redundant start check.',
      'Nurse',
      'seen',
    )
    if (!direct && Math.max(seen + 2, paid + 2) <= 28)
      event(
        Math.max(seen + 2, paid + 2),
        0,
        dx === 'CIDP' ? 'Ongoing support check' : 'Next cycle check-in',
        'Nurse Case Manager',
        dx === 'CIDP'
          ? 'Review preferences for ongoing support and reassess access needs.'
          : 'Agree on support around the patient’s next clinician-directed cycle.',
        'Nurse',
      )
  }
  return {
    rows: rows.sort((a, b) => a.d - b.d || a.lane - b.lane),
    first,
    paid,
    delivered,
    training,
    seen,
    logged,
    focus,
    home,
    direct,
    renew,
    dx,
    key,
    feed,
  }
}
export function snapshot(s, d) {
  const has = (k) => s.rows.some((x) => x.d <= d && x.code === k),
    known = has('seen')
  if (s.renew) {
    const received = has('paidSeen'),
      escalated = has('escalated'),
      answered = has('continuity')
    const status = received
      ? 'Renewal recorded'
      : escalated
        ? 'Coverage at risk'
        : has('gap') && !has('ack')
          ? 'Renewal documents due'
          : 'Renewal in review'
    const owner = answered ? 'Patient Services' : 'Access Manager'
    const note = answered
      ? 'The patient confirms treatment continued. Close the renewal follow-up and keep their preferred contact for ongoing support.'
      : received && escalated
        ? 'The decision arrived on day 28. Confirm its effective date and ask the patient about any interruption before closing follow-up.'
        : received
          ? has('updated')
            ? 'The patient has the decision. Wait for their answer about treatment continuity before closing follow-up.'
            : 'Share the renewal decision through the agreed channel. Ask separately whether treatment was interrupted.'
          : escalated
            ? 'Check effective dates with the plan. The practice already sent the records. A late decision alone cannot tell us whether treatment stopped.'
            : has('updated')
              ? 'The patient received the agreed update. Recheck the plan tomorrow and keep one owner until the decision arrives.'
              : has('ack')
                ? 'The practice sent the records. Keep the plan review open and give the patient an update on day 24, even if a decision is pending.'
                : has('gap')
                  ? 'Follow up with the practice for the missing record. The patient should not have to chase the office.'
                  : 'Confirm the renewal window with the plan and agree on one contact for the patient.'
    return {
      status,
      owner,
      note,
      known,
      has,
      renewalFacts: [
        ['Prior authorization through', 'Day 24'],
        [
          'Practice records',
          has('ack') ? 'Received day 18' : has('gap') ? 'Requested' : 'Under review',
        ],
        ['Renewal received', received ? dayLabel(s.paid + 1) : 'Pending'],
        [
          'Patient update',
          has('shared')
            ? 'Day 28'
            : has('updated')
              ? 'Day 24'
              : has('agreed')
                ? 'Due day 24'
                : 'To arrange',
        ],
        ['Treatment continuity', answered ? 'Patient confirmed' : 'Unconfirmed'],
        ['Follow-up owner', owner],
      ],
    }
  }
  const status = s.direct
    ? 'Outside Path'
    : has('duplicate') && d < 9
      ? 'Two calls planned'
      : has('gap') && d < 12
        ? 'Record requested'
        : has('temporary') && !has('paidSeen')
          ? known
            ? 'Started, coverage pending'
            : 'Coverage pending'
          : known
            ? 'Start confirmed'
            : has('first')
              ? 'Report pending'
              : has('training')
                ? 'Training complete'
                : has('delivered')
                  ? 'Delivery received'
                  : has('paidSeen')
                    ? 'Coverage approved'
                    : has('pending')
                      ? known
                        ? 'Started, coverage pending'
                        : 'Coverage pending'
                      : has('enroll')
                        ? 'Enrolled'
                        : 'Request opened'
  const owner = s.direct
    ? 'Pharmacy'
    : has('gap') && d < 12
      ? 'Practice'
      : has('duplicate') && d < 9
        ? 'Nurse'
        : has('temporary') && !has('paidSeen')
          ? 'Access Manager'
          : known
            ? 'Nurse'
            : has('first')
              ? s.home
                ? 'Pharmacy'
                : 'Site'
              : has('paidSeen')
                ? s.home
                  ? 'Pharmacy'
                  : 'Site'
                : 'Access Manager'
  const note = s.direct
    ? 'A direct referral may never produce a Path case. Exclude this route from the enrolled denominator.'
    : has('duplicate') && d < 9
      ? 'A pharmacy callback is booked. Hold the duplicate request and check its purpose.'
      : has('temporary') && !has('paidSeen')
        ? known
          ? 'Close the first-dose check. The Access Manager still needs to follow up on coverage. The patient can skip another call about starting treatment.'
          : 'Temporary supply can arrive while coverage is pending. The team still needs a first-dose report.'
        : known
          ? 'The program can now distinguish the first dose from the date it learned about it.'
          : has('first')
            ? 'The patient has started. The program has no confirmation yet. Check the reporting window before calling.'
            : has('gap') && d < 12
              ? 'The practice has the next action. Additional patient reminders would target the wrong person.'
              : has('delivered')
                ? 'A delivery scan establishes receipt of a parcel. A start still needs its own evidence.'
                : 'Check who owns the next update before contacting the patient.'
  return { status, owner, note, known, has }
}
