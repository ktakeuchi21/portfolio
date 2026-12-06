import React, { useState } from 'react'
import { ArrowRight, Download, Check, CircleAlert } from 'lucide-react'
import { Link, csv } from './ui'
import { comparisons, readout, measures, runChecks } from './pilot'

export function ReleaseCheck() {
  const [results, show] = useState(null)
  const passed = results?.filter((r) => r.pass).length
  return (
    <section className="releaseproof" data-guide="acceptance" aria-labelledby="release-title">
      <div className="releasehead">
        <div>
          <h2 id="release-title">One report, one update</h2>
          <p>
            When a verified first-dose report arrives twice, close the start check once. Keep
            the coverage review with the Access Manager.
          </p>
          <details className="rulecontract">
            <summary>Requirement for Digital Technology</summary>
            <p>
              Match the case, pharmacy and event ID. Verify identity and permission, then save
              the first-use date and receipt date separately. A repeated ID with a changed date
              goes to Data Operations. Send safety concerns to safety intake first.
            </p>
            <p>
              Patient Services should confirm that the original coverage owner and due date
              survive the update. If either is lost, restore the prior queue and reconcile open
              work before release.
            </p>
          </details>
        </div>
        <button className="primary" data-guide="run-checks" onClick={() => show(runChecks())}>
          Run release checks <ArrowRight size={16} />
        </button>
      </div>
      <div role="status" aria-atomic="true">
        {results && (
          <strong className="checkcount">
            {passed} of {results.length} checks passed
          </strong>
        )}
      </div>
      {results && (
        <div className="checkresults" data-guide="check-results">
          {results.map((r) => (
            <details key={r.name} className={r.pass ? '' : 'fail'}>
              <summary>
                {r.pass ? (
                  <Check size={18} aria-label="Passed" />
                ) : (
                  <CircleAlert size={18} aria-label="Failed" />
                )}
                <b>{r.name}</b>
                <span>{r.observed}</span>
              </summary>
              <p>{r.expected}</p>
            </details>
          ))}
          <div className="prooflinks">
            <span>
              I’d ask Digital Technology to repeat these local checks in the pharmacy’s test
              environment.
            </span>
            <button
              className="textlink"
              onClick={() =>
                csv('first-dose-acceptance.csv', [
                  ['Quick Start · release check', 'Expected', 'Observed', 'Local result'],
                  ...results.map((r) => [
                    r.name,
                    r.expected,
                    r.observed,
                    r.pass ? 'Pass' : 'Fail',
                  ]),
                ])
              }
            >
              <Download size={15} />
              Export results
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

export function Outcomes() {
  const [scenario, change] = useState('faster')
  const [title, data] = comparisons[scenario]
  const [action, verdict, why] = readout(data)
  const rows = measures(data)
  return (
    <section className="outcomeproof" aria-labelledby="pilot-title" data-guide="impact">
      <div className="outcomeintro">
        <h2 id="pilot-title">Did patients have to repeat themselves?</h2>
        <p>Illustrative comparison of 100 cases before and 100 during the pilot.</p>
      </div>
      <div role="group" aria-label="Pilot result" className="casechoice">
        {Object.entries(comparisons).map(([k, [label]]) => (
          <button
            key={k}
            aria-pressed={k === scenario}
            data-guide={'case-' + k}
            onClick={() => change(k)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="outcomegrid" data-guide="comparison">
        <table className="outcomes" aria-label={title}>
          <thead>
            <tr>
              <th scope="col">Measure</th>
              <th scope="col">Before</th>
              <th scope="col">Pilot</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, before, after]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{before}</td>
                <td className={after !== before ? 'changed' : ''}>{after}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div
          className={'pilotcall ' + action}
          data-guide="verdict"
          role="status"
          aria-atomic="true"
        >
          <h3>My recommendation</h3>
          <p className="pull">{verdict}</p>
          <p>{why}</p>
          <Link className="textlink" to="journey/renew/CIDP/late/25">
            Follow a coverage renewal <ArrowRight size={16} />
          </Link>
        </div>
      </div>
      <div className="prooflinks">
        <Link className="textlink" to="roadmap/metrics">
          See measure definitions <ArrowRight size={16} />
        </Link>
        <button
          className="textlink"
          onClick={() =>
            csv('pilot-' + scenario + '.csv', [
              ['Illustrative comparison', title, '100 cases in each period'],
              ['Measure', 'Before', 'Pilot'],
              ...rows,
              ['Recommendation', verdict, why],
            ])
          }
        >
          <Download size={15} /> Export comparison
        </button>
      </div>
    </section>
  )
}
