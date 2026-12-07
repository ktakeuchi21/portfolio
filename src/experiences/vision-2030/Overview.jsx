import React from 'react'
import { ArrowRight, Play } from 'lucide-react'
import { Refs, Link, useStudy } from './ui'
import { duration } from './Player'
import { Closing } from './PortfolioOutlook'
const items = [
  [
    'ecosystem',
    'The VYVGART ecosystem',
    'How do support teams, partners and technology help people get started with VYVGART?',
  ],
  [
    'challenges',
    'Barriers to growth',
    'Could more referrals mean longer waits? How much would each new program have to rebuild?',
  ],
  [
    'opportunities',
    'Opportunities for 2030',
    'Which investments could help patients today and make the next launch easier?',
  ],
]
function Vision() {
  return (
    <figure className="vision" data-focus="vision">
      <svg
        viewBox="0 0 610 540"
        role="img"
        aria-label="Vision 2030. Global ambitions of 50,000 patients on treatment, ten labeled indications and five pipeline candidates in Phase 3."
      >
        <defs>
          <linearGradient id="strand" x1="0%" x2="100%" y1="40%" y2="60%">
            <stop stopColor="#a5e4d6" stopOpacity="0" />
            <stop offset=".37" stopColor="#009280" />
            <stop offset=".68" stopColor="#6cbfba" />
            <stop offset=".97" stopColor="#b69cd3" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="tint" cx="35%" cy="30%" r="74%">
            <stop stopColor="#fbfffe" />
            <stop offset="1" stopColor="#def7f1" />
          </radialGradient>
        </defs>
        <g className="ribbons" fill="none" stroke="url(#strand)">
          {Array.from({ length: 45 }, (_, i) => {
            let u = i / 44
            return (
              <path
                key={i}
                d={`M0 ${182 + 129 * u} C95 ${424 - 187 * u} 167 ${119 + 139 * u} 313 ${217 + 32 * u} S509 ${470 - 226 * u} 610 ${270 + 68 * u}`}
                opacity={0.31 + u * 0.34}
                strokeWidth={0.8}
              />
            )
          })}
        </g>
        <g fill="none">
          {[
            [304, 190, 151, '#0a9e87'],
            [153, 402, 91, '#8063ae'],
            [445, 402, 91, '#ba8015'],
          ].map(([x, y, r, c], i) => (
            <g key={i} transform={`translate(${x},${y})`}>
              {Array.from({ length: 13 }, (_, j) => (
                <ellipse
                  key={j}
                  rx={r + 2 + j * 1.42}
                  ry={r + 1 + j * 0.6}
                  transform={'rotate(' + (j * 8 - 38) + ')'}
                  stroke={c}
                  strokeWidth=".75"
                  opacity={0.1 + j * 0.019}
                />
              ))}
              <circle
                r={r}
                fill={i === 0 ? 'url(#tint)' : i === 1 ? '#f8f5fc' : '#fffaf0'}
                stroke={c}
                strokeWidth="1.1"
              />
              <circle className="pulse" cx={r * 0.8} cy={-r * 0.6} fill={c} r="5" />
            </g>
          ))}
        </g>
        <g textAnchor="middle" fill="currentColor">
          <g className="goal">
            <text
              x="304"
              y="132"
              fontSize="16"
              letterSpacing="2.5"
              fontWeight="620"
              fill="#006d5c"
            >
              VISION 2030
            </text>
            <text x="304" y="210" fontSize="77" fontWeight="580" letterSpacing="-4">
              50,000
            </text>
            <text x="304" y="246" fontSize="21">
              patients on treatment
            </text>
          </g>
          {[
            [153, '10', 'labeled', 'indications'],
            [445, '5', 'candidates', 'in Phase 3'],
          ].map(([x, num, a, b]) => (
            <g key={num}>
              <text x={x} y={396} fontSize="54" fontWeight="590" letterSpacing="-2">
                {num}
              </text>
              <text x={x} y={424} fontSize="18">
                {a}
              </text>
              <text x={x} y={445} fontSize="18">
                {b}
              </text>
            </g>
          ))}
        </g>
      </svg>
      <figcaption>
        argenx global ambitions <Refs ids="vision" />
      </figcaption>
    </figure>
  )
}
export function Overview() {
  const { start, tour } = useStudy()
  return (
    <>
      <section className="hero">
        <div className="intro">
          <div className="eyebrow">
            U.S. patient experience <span> / </span> Digital strategy
          </div>
          {tour ? (
            <>
              <h1>
                How can argenx scale patient support to <em>50,000 patients by 2030?</em>
              </h1>
              <p>
                I started with VYVGART in the U.S. to understand how patients get help today,
                where growth could strain support and which digital investments could serve more
                than one therapy.
              </p>
            </>
          ) : (
            <>
              <h1>
                How can argenx keep patient support <em>personal as it grows?</em>
              </h1>
              <p>
                By 2030, argenx aims to treat 50,000 patients worldwide. I looked at how
                patients get help with VYVGART in the U.S., where growth could strain support
                and what future programs could reuse.
              </p>
            </>
          )}
          <div className="actions">
            <button type="button" className="primary" onClick={() => start(0)}>
              <Play aria-hidden="true" fill="currentColor" /> Watch the overview
              <span>{duration(0)}</span>
            </button>
          </div>
        </div>
        <Vision />
      </section>
      <nav className="chapters" aria-label="Explore the research">
        {items.map(([to, title, copy], i) => (
          <Link key={to} to={to}>
            <div>
              <b>0{i + 1}</b>
              <ArrowRight />
            </div>
            <h2>{title}</h2>
            <p>{copy}</p>
          </Link>
        ))}
      </nav>
      {!tour && <Closing />}
    </>
  )
}
