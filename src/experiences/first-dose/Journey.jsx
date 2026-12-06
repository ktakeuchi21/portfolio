import React, { useState, useEffect } from 'react'
import { Play, Pause, SkipBack, SkipForward, Download, ArrowRight } from 'lucide-react'
import { useApp, Head, Seg, Select, Facts, Refs, Next, Link, csv, Tabs } from './ui'
import { patientStory, snapshot, scenarios, feeds, dayLabel, treatments } from './trajectory.js'
const lanes = ['Patient', 'Partner record', 'Program view'],
  colors = ['#008974', '#8667b1', '#006153']
function Track({ s, d, move }) {
  return (
    <div className="tracks" data-guide="tracks">
      <div className="dayaxis">
        {Array.from({ length: 8 }, (_, i) => (
          <button
            key={i}
            className={d === i * 4 ? 'isday' : ''}
            style={{ left: (i / 7) * 100 + '%' }}
            onClick={() => move(i * 4)}
          >
            <span>Day </span>
            {i * 4}
          </button>
        ))}
      </div>
      {lanes.map((ln, i) => {
        const events = s.rows.filter((x) => x.lane === i),
          p = events.map((e, j) => [(e.d / 28) * 1000, j % 4 < 2 ? 60 : 33])
        const line = p.reduce((a, [x, y], j) => {
          const m = j ? (p[j - 1][0] + x) / 2 : 0
          return j
            ? a + ' C ' + m + ' ' + p[j - 1][1] + ' ' + m + ' ' + y + ' ' + x + ' ' + y
            : 'M' + x + ' ' + y
        }, '')
        return (
          <div key={i} className={'lane lane' + i}>
            <b>{ln}</b>
            <div className="track" style={{ '--ink': colors[i] }}>
              <svg width="100%" height="100%" viewBox="0 0 1000 94" preserveAspectRatio="none">
                <path
                  d={line}
                  fill="none"
                  stroke={colors[i]}
                  opacity=".45"
                  vectorEffect="non-scaling-stroke"
                  strokeWidth="2.4"
                />
                <clipPath id={'cut' + i}>
                  <rect width={(d / 28) * 1000} height="100" />
                </clipPath>
                <path
                  d={line}
                  clipPath={'url(#cut' + i + ')'}
                  fill="none"
                  stroke={colors[i]}
                  strokeWidth="2.8"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              {events.map((e, j) => (
                <button
                  key={j}
                  className={'dot ' + (e.d <= d ? 'occurred ' : '') + (e.d === d ? 'on' : '')}
                  style={{ left: p[j][0] / 10 + '%', top: p[j][1] / 0.94 + '%' }}
                  onClick={() => move(e.d, e)}
                  title={'Day ' + e.d + ' · ' + e.title}
                  aria-label={ln + ', day ' + e.d + ', ' + e.title}
                />
              ))}
              {!p.length && <span className="noevents">No program record</span>}
            </div>
          </div>
        )
      })}
      <div className="playneedle">
        <div style={{ left: (d / 28) * 100 + '%' }}>
          <b>Day {d}</b>
        </div>
      </div>
    </div>
  )
}
function Comparison({ dx, feed }) {
  return (
    <div>
      <p className="lead">
        Hold the treatment date fixed and change the reporting cadence. Event dates and partner
        schedules are planning examples.
      </p>
      <div className="scrolltable">
        <table>
          <thead>
            <tr>
              {['Route', 'First dose', 'Daily receipt', 'Weekly receipt', 'Paid access'].map(
                (x) => (
                  <th key={x}>{x}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {scenarios
              .filter(([k]) => k !== 'renew')
              .map(([k, t]) => {
                const a = patientStory(k, dx, 'daily'),
                  b = patientStory(k, dx, 'batch')
                return (
                  <tr key={k}>
                    <td>
                      <Link className="textlink" to={'journey/' + k + '/' + dx + '/' + feed}>
                        {t}
                      </Link>
                    </td>
                    <td>{dayLabel(a.first)}</td>
                    <td>{dayLabel(a.seen)}</td>
                    <td>{dayLabel(b.seen)}</td>
                    <td>{dayLabel(a.paid)}</td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>
      <div className="twocol note">
        <div>
          <h3>Daily can still be slower</h3>
          <p>
            The daily example includes two days of processing after documentation. Weekly files
            post on the next seven-day boundary. Either can arrive first. Site records follow a
            separate one-day schedule.
          </p>
        </div>
        <div>
          <h3>Keep the cohorts separate</h3>
          <p>
            Compare gMG cycles and ongoing CIDP support within the same benefit route and site
            type. Direct referrals without enrollment have no assumed program view.{' '}
            <Refs ids="guide sc" />
          </p>
          <Link to={'journey/renew/' + dx + '/late/25'} className="textlink">
            Compare coverage renewals <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </div>
  )
}
export function Journey() {
  const { parts, go, tour } = useApp(),
    compare = parts[1] === 'compare',
    sc = scenarios.find((x) => x[0] === parts[1]) || scenarios[0],
    [key, label, quote, refs] = sc,
    dx = parts[2] === 'gMG' ? 'gMG' : 'CIDP',
    feed =
      key === 'renew'
        ? parts[3] === 'late'
          ? 'late'
          : 'ontime'
        : parts[3] === 'batch'
          ? 'batch'
          : 'daily'
  const s = patientStory(key, dx, feed),
    initialDay = /^([0-9]|1[0-9]|2[0-8])$/.test(parts[4] || '') ? Number(parts[4]) : s.focus,
    [d, set] = useState(initialDay),
    [playing, play] = useState(false),
    [picked, pick] = useState(null),
    [expanded, expand] = useState(false)
  useEffect(() => {
    set(initialDay)
    play(false)
    pick(null)
    expand(false)
  }, [key, dx, feed, initialDay])
  useEffect(() => {
    if (playing) {
      const t = setTimeout(() => {
        if (d >= 28) play(false)
        else set(d + 1)
      }, 630)
      return () => clearTimeout(t)
    }
  }, [playing, d])
  useEffect(() => {
    if (tour?.cue !== 'seen') {
      if (tour?.cue === 'quick') set(12)
      return
    }
    if (!tour.playing || d >= 15) return
    const t = setTimeout(
      () => {
        document.querySelector('[data-guide="next-day"]')?.click()
      },
      d === 12 ? 950 : 2100,
    )
    return () => clearTimeout(t)
  }, [tour?.cue, tour?.playing, d])
  const move = (day, e) => {
    play(false)
    set(day)
    pick(e || null)
  }
  const { status, owner, note, known, has, renewalFacts } = snapshot(s, d),
    days = [...new Set(s.rows.map((e) => e.d))],
    visible = s.rows.filter((e) => e.d <= d).reverse(),
    current = picked || visible[0],
    path = (a, b, c) =>
      go(
        'journey/' +
          a +
          '/' +
          b +
          '/' +
          (a === 'renew'
            ? c === 'late'
              ? 'late'
              : 'ontime'
            : c === 'batch'
              ? 'batch'
              : 'daily') +
          (a === 'renew' && s.renew ? '/' + d : ''),
        true,
      )
  return (
    <>
      <Head
        title={
          compare
            ? 'Compare treatment routes'
            : s.renew
              ? 'Coverage at renewal'
              : key === 'quick'
                ? 'One first dose, three dates'
                : 'From prescription to first dose'
        }
      >
        <Seg
          label="Indication"
          value={dx}
          set={(v) => path(compare ? 'compare' : key, v, feed)}
          options={['CIDP', 'gMG']}
        />
        {!compare && (
          <Select label="Case" value={key} set={(v) => path(v, dx, feed)} options={scenarios} />
        )}
      </Head>
      <Tabs
        active={compare ? 'compare' : 'replay'}
        items={[
          ['replay', 'Journey replay'],
          ['compare', 'Compare routes'],
        ]}
        change={(v) => path(v === 'compare' ? v : key, dx, feed)}
      >
        {!compare && s.renew && (
          <Seg
            label="Renewal decision"
            value={feed}
            set={(v) => path(key, dx, v)}
            options={[
              ['ontime', 'On time'],
              ['late', 'Delayed'],
            ]}
          />
        )}
        {!compare && s.home && !s.direct && !s.renew && (
          <Select
            label="Reporting partner"
            value={feed}
            set={(v) => path(key, dx, v)}
            options={feeds}
          />
        )}
      </Tabs>
      {compare ? (
        <Comparison dx={dx} feed={feed} />
      ) : (
        <>
          <div className="twopane journeycols">
            <div>
              <Track s={s} d={d} move={move} />
              <div className="controls">
                <button
                  className="icon"
                  aria-label="Previous event"
                  disabled={!d}
                  onClick={() => move(days.filter((x) => x < d).pop() ?? 0)}
                >
                  <SkipBack />
                </button>
                <button
                  className="play"
                  aria-label={playing ? 'Pause journey' : 'Play journey'}
                  onClick={() => {
                    if (d >= 28) set(0)
                    pick(null)
                    play(!playing)
                  }}
                >
                  {playing ? <Pause /> : <Play />}
                </button>
                <button
                  className="icon"
                  aria-label="Next event"
                  data-guide="next-day"
                  disabled={d === 28}
                  onClick={() => move(days.find((x) => x > d) ?? 28)}
                >
                  <SkipForward />
                </button>
                <input
                  type="range"
                  min="0"
                  max="28"
                  aria-label="Journey day"
                  aria-valuetext={dayLabel(d)}
                  value={d}
                  style={{ '--pct': (d / 28) * 100 + '%' }}
                  onChange={(e) => move(+e.target.value)}
                />
              </div>
              <p className="muted detailnote">
                {treatments[dx]} ·{' '}
                {s.home
                  ? s.renew
                    ? 'Continuing therapy. Day 0 begins a new coverage review'
                    : 'Home route'
                  : 'Provider administration'}
                . Dates illustrate a possible sequence. <Refs ids={refs} />
              </p>
            </div>
            <aside className="inspector status" data-guide="journey-status">
              <h2>
                <em>{status}</em>
              </h2>
              <Facts
                pairs={
                  renewalFacts || [
                    ['Patient’s first dose', has('first') ? dayLabel(s.first) : 'Pending'],
                    ['Partner record', has('report') ? dayLabel(s.logged) : 'Pending'],
                    [
                      'Program learns',
                      known ? dayLabel(s.seen) : s.direct ? 'Outside scope' : 'Unknown',
                    ],
                    ['Paid access', has('paid') ? dayLabel(s.paid) : 'Pending'],
                    ['Next owner', owner],
                  ]
                }
              />
              <p>{note}</p>
              {key === 'quick' && known && (
                <Link to={'journey/renew/' + dx + '/late/25'} className="textlink renewlink">
                  Follow the next renewal <ArrowRight size={16} />
                </Link>
              )}
              {s.renew && (
                <Link to="roadmap/plan/90" className="textlink renewlink">
                  Review patient outcomes <ArrowRight size={16} />
                </Link>
              )}
            </aside>
          </div>
          <div className="split linehead">
            <h2>Event history</h2>
            <button
              className="textlink"
              onClick={() =>
                csv('journey-' + key + (s.renew ? '-' + feed : '') + '.csv', [
                  ['Scenario', label, dx, feed, 'Illustrative dates'],
                  ['Day', 'View', 'Event', 'Source', 'Detail'],
                  ...s.rows.map((e) => [e.d, lanes[e.lane], e.title, e.actor, e.note]),
                ])
              }
            >
              <Download size={16} /> Export timeline
            </button>
          </div>
          <div className="twopane logpane">
            <div className="eventlist">
              {visible.slice(0, expanded ? undefined : 4).map((e, i) => (
                <button
                  className={current?.title === e.title ? 'current' : ''}
                  key={e.title + i}
                  onClick={() => {
                    play(false)
                    pick(e)
                  }}
                >
                  <span>Day {e.d}</span>
                  <span>{e.title}</span>
                  <span>{lanes[e.lane]}</span>
                </button>
              ))}
              {visible.length > 4 && (
                <button className="textlink moreevents" onClick={() => expand(!expanded)}>
                  {expanded ? 'Show recent events' : 'Show all ' + visible.length + ' events'}
                </button>
              )}
            </div>
            <aside className="inspector">
              <h3>{current?.actor}</h3>
              <p>{current?.note}</p>
              {known && (
                <Facts
                  pairs={[
                    ['Time to start', s.first + ' days'],
                    ['Reporting lag', s.seen - s.first + ' days'],
                  ]}
                />
              )}
              <p className="pull small">“{quote}”</p>
            </aside>
          </div>
        </>
      )}
      <Next
        to={
          compare
            ? 'decisions/gaps'
            : 'workflows/routing/' +
              {
                quick: 'quick',
                standard: 'delivery',
                missing: 'missing',
                direct: 'permission',
                site: 'confirmed',
                overlap: 'duplicate',
                renew: 'renew',
              }[key]
        }
      >
        Explore the {compare ? 'priorities' : 'handoff rules'}
      </Next>
    </>
  )
}
