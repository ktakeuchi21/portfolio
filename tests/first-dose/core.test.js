import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import {
  model,
  base,
  initiatives,
  toggle,
  requirements,
  recommend,
  weights,
} from '../../src/experiences/first-dose/model.js'
import {
  route,
  inputs,
  analyze,
  rules,
  evaluate,
  examples,
} from '../../src/experiences/first-dose/engine.js'
import {
  scenarios,
  snapshot,
  patientStory,
} from '../../src/experiences/first-dose/trajectory.js'
import { sources, assets, source, people } from '../../src/experiences/first-dose/evidence.js'
import { script } from '../../src/experiences/first-dose/script.js'
import durations from '../../src/experiences/first-dose/durations.js'
test('Public sources, images and provenance', () => {
  assert.equal(sources.length, Object.keys(source).length)
  for (let s of sources) assert.equal(new URL(s.url).protocol, 'https:')
  let n = 0
  for (let a of assets) {
    for (let k of a.refs.split(' ')) assert.ok(source[k], k)
    for (let name of a.images) {
      n++
      assert.ok(existsSync('src/experiences/first-dose/assets/' + name + '.png'))
    }
  }
  assert.equal(n, 9)
  for (let p of people) for (let k of p[3].split(' ')) assert.ok(source[k])
})
test('All 28 scenario combinations keep separate event clocks', () => {
  for (const [k] of scenarios)
    for (const dx of ['gMG', 'CIDP'])
      for (const feed of ['daily', 'batch']) {
        let s = patientStory(k, dx, feed)
        assert.ok(
          s.rows.every((x, i) => x.d >= 0 && x.d <= 28 && (!i || x.d >= s.rows[i - 1].d)),
        )
        if (s.direct || s.renew) assert.equal(s.seen, null)
        else {
          assert.ok(s.first <= s.logged && s.logged <= s.seen)
          assert.ok(!snapshot(s, s.seen - 1).known)
          assert.ok(snapshot(s, s.seen).known)
        }
        for (let d = 0; d < 29; d++) assert.ok(snapshot(s, d).owner)
      }
})
test('Quick Start can precede paid coverage', () => {
  const x = patientStory('quick')
  assert.deepEqual([x.first, x.logged, x.seen, x.paid], [12, 13, 15, 21])
  assert.equal(snapshot(x, 12).status, 'Coverage pending')
  assert.equal(snapshot(x, 15).status, 'Started, coverage pending')
  assert.equal(snapshot(x, 15).owner, 'Access Manager')
  assert.match(snapshot(x, 15).note, /Close the first-dose check/)
  assert.ok(snapshot(x, 15).known)
})
test('Changing partners changes receipt, not treatment', () => {
  for (const [k] of scenarios) {
    let a = patientStory(k),
      b = patientStory(k, 'CIDP', 'batch')
    assert.equal(a.first, b.first)
    assert.equal(a.paid, b.paid)
    if (a.seen && a.home) assert.notEqual(a.seen, b.seen)
  }
})
test('No support case implied for direct prescriptions', () => {
  assert.equal(patientStory('direct').rows.filter((e) => e.lane === 2).length, 0)
})
test('Safety always precedes permission and duplicate logic', () => {
  for (const k in rules)
    for (let n = 0; n < 32; n++) {
      const x = {
          ...inputs(k),
          match: !!(n & 1),
          consent: !!(n & 2),
          open: !!(n & 4),
          repeat: !!(n & 8),
          safety: !!(n & 16),
        },
        out = route(x)
      if (x.safety || k === 'safety') assert.equal(out.code, 'SAFETY')
      else if (!x.match || !x.consent || k === 'permission') assert.equal(out.code, 'HOLD')
      else if (x.repeat) assert.equal(out.code, 'REPLAY')
      assert.ok(out.path.at(-1))
    }
})
test('Exception rules and ownership', () => {
  for (const [k, c] of Object.entries({
    missing: 'ACCESS',
    quick: 'TEMP',
    delivery: 'VERIFY',
    duplicate: 'DUPLICATE',
    late: 'LATE',
    confirmed: 'START',
    renew: 'ACCESS',
    training: 'VERIFY',
    conflict: 'CONFLICT',
  }))
    assert.equal(route(inputs(k)).code, c)
  assert.equal(route({ ...inputs('late'), partner: 'b', elapsed: 3 }).code, 'VERIFY')
})
test('Abstention and access checks suppress drafting', () => {
  for (let t of ['', examples.unknown[1], 'I did not start treatment yet.'])
    assert.equal(analyze(t).draft, '')
  for (const [, v] of Object.values(examples))
    assert.equal(analyze(v, { block: true }).draft, '')
  assert.equal(analyze('possible reaction', { block: true }).label, 'safety')
  assert.equal(analyze(examples.sentiment[1]).tone, 'concern')
})
test('Evaluation includes genuine misses', () => {
  const r = evaluate()
  assert.ok(r.some((x) => !x.pass))
  assert.ok(r.filter((x) => x.expected === 'safety').every((x) => x.pass))
  assert.ok(r.some((x) => x.model !== x.predicted))
})
test('Toggles honor all dependencies in every reachable portfolio', () => {
  for (let mask = 0; mask < 128; mask++) {
    const ids = requirements(initiatives.filter((x, i) => mask & (1 << i)).map((x) => x.id))
    for (const p of initiatives) {
      let next = toggle(ids, p.id)
      assert.deepEqual(next, requirements(next))
      assert.notEqual(ids.includes(p.id), next.includes(p.id))
    }
  }
})
test('Ranked portfolio always fits budget', () => {
  for (const priority in weights)
    for (let budget = 0; budget <= 3500000; budget += 50000) {
      const m = { ...base, budget, priority },
        chosen = recommend(m)
      assert.deepEqual(chosen, requirements(chosen))
      assert.ok(model({ ...m, chosen }).bal >= 0)
    }
})
test('Capacity and cash savings are independent', () => {
  let c = model(base)
  assert.equal(c.spend, 1650000)
  assert.equal(c.total, 1840000)
  assert.equal(c.cash, 0)
  assert.equal(c.cashRoi, -1)
  assert.ok(c.hours > 5800 && c.hours < 5900)
  assert.ok(c.hours < c.capacity)
  assert.equal(model({ ...base, chosen: [] }).roi, null)
  assert.equal(model({ ...base, adoption: 0 }).hours, 0)
  assert.equal(model({ ...base, chosen: ['learn', 'events'] }).delta, 0)
  assert.ok(model({ ...base, auto: 0 }).hours < 0)
})
test('The full guided walkthrough has one audio file per scene', () => {
  assert.equal(script.length, 12)
  for (let [key] of script) {
    assert.ok(durations[key] > 5)
    assert.ok(existsSync('src/experiences/first-dose/audio/' + key + '.mp3'))
  }
})

import {
  technology,
  mapLabels,
  relatedTech,
  techRows,
  techSearch,
} from '../../src/experiences/first-dose/vendorEvidence.js'
test('System map captions stay within the documented workflow and match the linked research', () => {
  const captions = technology.filter((entry) => entry.mapNode)
  assert.equal(captions.length, 6)
  assert.equal(Object.keys(mapLabels).length, captions.length)
  for (const t of captions) {
    assert.equal(relatedTech(t.mapNode)[0].id, t.id)
    assert.notEqual(t.label, 'Experience only')
    assert.ok(mapLabels[t.mapNode].trim())
  }
  assert.equal(mapLabels.patient, 'Jotform')
  assert.equal(mapLabels.portal, 'MyPathEnroll.com')
  assert.equal(mapLabels.crm, 'Salesforce Health Cloud')
  assert.equal(mapLabels.app, 'Medisafe')
  assert.match(mapLabels.access, /option/)
  assert.equal(mapLabels.feed, undefined)
  assert.equal(technology.find((t) => t.id === 'veeva').mapNode, undefined)
})
test('Technology findings trace to named sources and existing assets', () => {
  assert.equal(technology.length, 12)
  assert.equal(new Set(technology.map((t) => t.id)).size, technology.length)
  for (const t of technology) {
    for (const k of t.refs.split(' ')) assert.ok(source[k], k)
    for (const id of t.assets) assert.ok(assets.find((a) => a.id === id))
    if (t.screen) assert.ok(assets.find((a) => a.id === t.screen).images.length > 0)
    assert.ok(t.limit && t.decision && t.evidence)
  }
  assert.equal(relatedTech('patient')[0].id, 'jotform')
  assert.equal(relatedTech('portal')[0].id, 'practice')
  assert.equal(relatedTech('crm')[0].id, 'salesforce')
  assert.equal(technology.find((t) => t.id === 'komodo').label, 'Experience only')
  assert.equal(technology.filter((t) => techSearch(t).includes('veeva')).length, 3)
  const rows = techRows()
  assert.equal(rows.length, technology.length + 1)
  assert.ok(rows.every((r) => r.length === rows[0].length))
})
test('The first step does not require a data feed or recurring costs', () => {
  assert.deepEqual(requirements(['cases']), ['learn', 'cases'])
  assert.deepEqual(requirements(['reuse']), ['learn', 'events', 'cases', 'adopt', 'reuse'])
  assert.equal(model({ ...base, chosen: ['learn'] }).annual, 0)
  const current = model({ ...base, chosen: requirements(['cases']) })
  assert.equal(current.setup, 600000)
  assert.equal(current.visibility, 0)
  assert.equal(snapshot(patientStory('quick'), 15).status, 'Started, coverage pending')
})
