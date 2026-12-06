import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  openCase,
  processReport,
  runChecks,
  readout,
  comparisons,
  baseline,
  measures,
} from '../../src/experiences/first-dose/pilot.js'
import { inputs } from '../../src/experiences/first-dose/engine.js'
import { patientStory, snapshot } from '../../src/experiences/first-dose/trajectory.js'
const report = { ...inputs('quick'), id: 'case-10', day: 12, received: 15 }
test('Duplicate, new key, partner and conflicting corrections leave just one verified start', () => {
  const initial = openCase(),
    once = processReport(initial, report)
  assert.equal(initial.tasks.length, 2)
  assert.deepEqual(once.state.tasks, [initial.tasks[1]])
  assert.equal(processReport(once.state, report).state, once.state)
  for (const change of [{ id: 'case-11' }, { partner: 'b' }]) {
    const again = processReport(once.state, { ...report, ...change })
    assert.equal(again.state.receipts.length, 2)
    assert.equal(again.state.starts.length, 1)
    assert.equal(again.state.starts[0].received, 15)
  }
  for (const change of [{ day: 14 }, { day: 14, partner: 'b' }]) {
    const conflict = processReport(once.state, { ...report, ...change })
    assert.equal(conflict.decision.code, 'CONFLICT')
    assert.equal(conflict.state, once.state)
  }
})
test('An unverified record can be resolved later and never blocks a safety concern', () => {
  const a = openCase()
  for (const extra of [{ consent: false }, { match: false }]) {
    const hold = processReport(a, { ...report, ...extra })
    assert.equal(hold.decision.code, 'HOLD')
    assert.equal(hold.state.receipts.length, 0)
    const b = processReport(hold.state, report).state
    const concern = processReport(b, { ...report, ...extra, safety: true })
    assert.equal(concern.decision.code, 'SAFETY')
    assert.equal(concern.state, b)
  }
})
test('Release checks detect a broken queue even with correct route labels', () => {
  const rows = runChecks()
  assert.equal(rows.length, 5)
  assert.ok(rows.every((x) => x.pass))
  const broken = runChecks((s, x) => {
    const actual = processReport(s, x)
    return { ...actual, state: { ...actual.state, tasks: [] } }
  })
  assert.ok(!broken[1].pass)
})
test('Early decisions require patient improvement plus operational safeguards', () => {
  for (const [k, d] of Object.entries({
    faster: 'revise',
    fewer: 'extend',
    missed: 'pause',
    pending: 'wait',
  })) {
    const x = comparisons[k][1]
    assert.equal(readout(x)[0], d)
    assert.equal(x.start, baseline.start)
    assert.equal(measures(x).length, 8)
  }
  const good = comparisons.fewer[1]
  for (const diff of [
    { respondents: 20 },
    { repeats: 16 },
    { use: 79 },
    { lag: 2.5 },
    { minutes: 9 },
  ])
    assert.equal(readout({ ...good, ...diff })[0], 'revise')
  assert.equal(readout({ ...good, use: 80, lag: 2.4, minutes: 8 })[0], 'extend')
  assert.equal(readout({ ...good, critical: 1, retold: null })[0], 'pause')
  assert.equal(readout({ ...good, retold: null })[0], 'wait')
})
test('Reauthorization distinguishes payer decision, receipt, communication and continuity', () => {
  for (const dx of ['CIDP', 'gMG']) {
    const late = patientStory('renew', dx, 'late'),
      timely = patientStory('renew', dx, 'ontime')
    assert.equal(late.focus, 25)
    assert.equal(late.first, null)
    assert.equal(snapshot(late, 17).status, 'Renewal documents due')
    assert.equal(snapshot(late, 18).status, 'Renewal in review')
    assert.equal(snapshot(late, 24).has('updated'), true)
    assert.equal(snapshot(late, 25).status, 'Coverage at risk')
    assert.equal(snapshot(late, 27).has('paidSeen'), false)
    assert.equal(snapshot(late, 28).status, 'Renewal recorded')
    assert.equal(snapshot(timely, 24).has('continuity'), false)
    assert.equal(snapshot(timely, 25).has('continuity'), true)
    for (let d = 0; d <= 28; d++) {
      const v = snapshot(late, d)
      assert.equal(v.owner, 'Access Manager')
      assert.equal(v.has('continuity'), false)
      assert.equal(v.known, false)
    }
  }
})
