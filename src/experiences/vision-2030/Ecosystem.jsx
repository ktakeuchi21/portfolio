import { currentCue } from './cues'
import React, { useState } from 'react'
import {
  Pill,
  HeartHandshake,
  Users,
  Stethoscope,
  BriefcaseMedical,
  UserRound,
  ClipboardList,
  Smartphone,
  Headset,
  Building2,
  ChartNoAxesCombined,
  MonitorCheck,
  FileCheck,
  Database,
  Network,
  Fullscreen,
  ArrowRight,
} from 'lucide-react'
import { assets, getAsset } from './evidence'
import { technology } from './vendorEvidence'
import { startsWithVendor, vendorText } from './VendorText'
import { Refs, Group, Link, Heading, Finder, pick, useStudy, Block } from './ui'
import { Stages, stages } from './Journey'

const sections = [
  ['map', 'System map'],
  ['journey', 'Patient journeys'],
  ['assets', 'Digital assets'],
  ['technology', 'Technology'],
]
const layers = [
  'Patients & caregivers',
  'Support team',
  'Practices & partners',
  'Digital services',
  'Platforms & data',
]
const people = [
  [
    'patient',
    'Patient',
    'Enrollment',
    UserRound,
    'Patients can enroll for support and choose which services to use. What they share depends on the service and its permissions.',
    'Where can someone see that a request arrived and who will contact them?',
    'patient form',
    'patient',
  ],
  [
    'app',
    'My VYVGART App',
    'Medisafe',
    Smartphone,
    'The gMG app walkthrough shows treatment logging, a questionnaire and a contact list. The CIDP resources describe reminders and tracking.',
    'Can a nurse see a patient’s entry, and when would the patient want it shared?',
    'gapp capp',
    'app',
  ],
  [
    'care',
    'Caregiver',
    'Shared support',
    Users,
    'A family member may help coordinate appointments, education and calls. A patient’s permission matters whenever someone else is involved.',
    'How can patients choose, change or withdraw a caregiver’s role?',
    'form self',
  ],
  [
    'nurse',
    'Nurse Case Manager',
    'Education',
    Stethoscope,
    'A Nurse Case Manager welcomes enrolled patients and helps them understand available resources and support.',
    'What does the nurse need to know before the next conversation?',
    'team teamg',
  ],
  [
    'path',
    'My VYVGART Path',
    'Patient support',
    Headset,
    'The program connects enrolled patients with a Nurse Case Manager. Access Managers and Field Access Specialists help with insurance and access questions.',
    'When a patient asks for an update, can the team see what a partner has already promised?',
    'team teamg',
    'path',
  ],
  [
    'access',
    'Access team',
    'Coverage',
    HeartHandshake,
    'Access Managers help with reimbursement questions and financial assistance. Field Access Specialists work with the practice on coverage barriers.',
    'Who follows up on an open request when a patient starts treatment?',
    'team teamg field',
    'access',
  ],
  [
    'practice',
    'Prescriber’s office',
    'Referral',
    BriefcaseMedical,
    'The practice can begin electronic enrollment or send a prescription directly to a specialty pharmacy. Those routes can leave different records.',
    'How does staff know which signatures or supporting documents are still needed?',
    'portal guide form',
    'portal',
  ],
  [
    'hub',
    'Hub partner',
    'Coordination',
    Building2,
    'A hub partner can coordinate enrollment and help patients resolve access questions.',
    'Which cases does the partner handle, and when does the program take over?',
    'role2 form',
  ],
  [
    'pharmacy',
    'Specialty pharmacy',
    'Dispensing',
    Pill,
    'A specialty pharmacy may receive a prescription directly or through the program. It may arrange delivery and training for home treatment.',
    'What can a shipment, a training record or a patient report establish about the first dose?',
    'guide network',
    'pharmacy',
  ],
  [
    'enroll',
    'Enrollment',
    ['Jotform', 'MyPathEnroll'],
    ClipboardList,
    'The public patient form uses Jotform. Practices can start enrollment at MyPathEnroll.com. Each captures a different part of the request.',
    'How are separate patient and practice submissions matched?',
    'patient portal form',
    'patient',
  ],
  [
    'coverage',
    'Access review',
    'CoverMyMeds',
    FileCheck,
    'Practices can use CoverMyMeds for prior authorization. Plan requirements vary.',
    'Can staff see the latest decision without contacting the practice?',
    'guide pa',
    'access',
  ],
  [
    'support',
    'Ongoing support',
    'Reminders · follow-up',
    MonitorCheck,
    'The app offers personal tracking tools. The program also offers support through people. How information moves between those services is unclear.',
    'Can a patient move from a reminder to a conversation without repeating their history?',
    'capp team',
    'capp',
  ],
  [
    'field',
    'Field engagement',
    'Veeva CRM',
    Network,
    'Veeva CRM helps field teams coordinate their work with practices. Veeva Events supports events and Veeva Align helps manage territories.',
    'What practice-level barriers can field teams share with Patient Services?',
    'veeva',
  ],
  [
    'crm',
    'Patient engagement',
    'Salesforce Health Cloud',
    Database,
    'Salesforce Health Cloud supports patient engagement.',
    'Which system holds the most recent patient contact, and who can see it?',
    'healthLead sales',
    'crm',
  ],
  [
    'data',
    'Journey reporting',
    'Partner updates',
    ChartNoAxesCombined,
    'A published treatment-start statistic relies on patient reports. Separate dates for an event and its receipt could help explain a gap.',
    'Can reporting distinguish an unconfirmed treatment date from a true delay?',
    'stat guide',
    'feed',
  ],
]
const connections = [
  [0, 3],
  [0, 4],
  [1, 3],
  [1, 4],
  [2, 4],
  [2, 5],
  [3, 6],
  [3, 7],
  [4, 6],
  [4, 7],
  [4, 8],
  [5, 7],
  [5, 8],
  [6, 9],
  [6, 10],
  [7, 9],
  [7, 10],
  [7, 11],
  [8, 10],
  [8, 11],
  [9, 12],
  [9, 13],
  [10, 13],
  [10, 14],
  [11, 13],
  [11, 14],
]
const techGroups = [
  'Patient and practice tools',
  'Access and fulfillment',
  'Patient engagement, field teams and development',
  'Platforms to confirm',
]
const stack = [
  'jotform',
  'practice',
  'medisafe',
  'covermymeds',
  'copay',
  'network',
  'salesforce',
  'veeva',
  'development',
  'komodo',
  'vault',
  'adobe',
].map((k) => technology.find((t) => t.id === k))
const techIcons = [
  ClipboardList,
  FileCheck,
  Smartphone,
  FileCheck,
  MonitorCheck,
  Pill,
  Database,
  Network,
  Database,
  BriefcaseMedical,
  FileCheck,
  MonitorCheck,
]
const shortNames = [
  'Jotform',
  'MyPathEnroll',
  'Medisafe',
  'CoverMyMeds',
  'Co-pay portals',
  'Pharmacies',
  'Salesforce Health Cloud',
  'Veeva CRM',
  'Veeva Development Cloud',
  'Komodo',
  'Veeva Vault',
  'Adobe',
]

const platformUses = [
  [
    'Patients',
    'Enroll in support online and log treatments in the app.',
    ['jotform', 'medisafe'],
    'Jotform powers online enrollment. Patients can log treatments in the My VYVGART App from Medisafe.',
    'patient gapp',
  ],
  [
    'Practices',
    'Start enrollment and request prior authorization.',
    ['practice', 'covermymeds'],
    'Practice staff can enroll patients through MyPathEnroll and request prior authorization through CoverMyMeds.',
    'portal pa',
  ],
  [
    'Field and support teams',
    'Work with practices and follow up with patients.',
    ['veeva', 'salesforce'],
    'Field teams use Veeva CRM to work with practices. Salesforce Health Cloud supports patient engagement.',
    'veeva healthLead',
  ],
]

function PlatformOverview({ current }) {
  const { tour } = useStudy()
  return (
    <div className="platform-uses">
      <h2>Who uses these tools?</h2>
      <dl>
        {platformUses.map(([role, use, ids, example, refs]) => (
          <div key={role} aria-current={ids.includes(current) ? 'step' : undefined}>
            <dt>{role}</dt>
            <dd>
              {tour ? (
                use
              ) : (
                <>
                  {vendorText(example)} <Refs ids={refs} />
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {!tour && (
        <p className="note">
          Public sources identify the tools. I’d verify which updates teams can share and when
          patients need to give permission.
        </p>
      )}
    </div>
  )
}

function NetworkView({ id, tech }) {
  const { tour } = useStudy()
  const cue = currentCue(tour)
  const showRoles = tech && (!!tour || !id)
  if (cue?.node) id = cue.node
  const nodes = tech
    ? stack.map((t, i) => [
        t.id,
        shortNames[i],
        i < 9 ? t.area : t.label,
        techIcons[i],
        t.finding,
        t.limit,
        t.refs,
      ])
    : people
  const [key, name, sub, Icon, desc, q, refs, asset] = pick(
    nodes,
    id || (tech ? 'jotform' : 'path'),
  )
  const index = nodes.findIndex((x) => x[0] === key)
  const heading = tech ? stack[index].name : name
  const base = 'ecosystem/map/' + (tech ? 'technology/' : '')
  const edges = tech ? [] : connections
  const related = new Set(edges.filter((e) => e.includes(index)).flat())
  const [hover, setHover] = useState(-1)
  const active = hover < 0 ? index : hover
  const layersHere = tech ? techGroups : layers
  return (
    <>
      <div className="toolbar">
        <Group
          label="Map perspective"
          items={[
            ['people', 'People & services'],
            ['technology', 'Platforms'],
          ]}
          prefix={(v) => 'ecosystem/map/' + (v === 'technology' ? 'technology' : 'path')}
          value={tech ? 'technology' : 'people'}
        />
        <span>
          {tech
            ? 'Examples across patient support, field teams and development.'
            : 'Lines show related work. System connections need confirmation.'}
        </span>
      </div>
      <div className="map-layout">
        <div className={tech ? 'network platforms' : 'network'} data-focus="network">
          <svg
            viewBox={'0 0 600 ' + layersHere.length * 116}
            aria-hidden="true"
            preserveAspectRatio="none"
          >
            {edges.map(([a, b]) => {
              const x = 100 + (a % 3) * 200,
                xx = 100 + (b % 3) * 200,
                y = Math.floor(a / 3) * 116 + 92,
                yy = y + 52
              return (
                <path
                  key={a + '-' + b}
                  className={a === active || b === active ? 'hot' : ''}
                  d={`M${x},${y} V${y + 6} C${x},${y + 40} ${xx},${yy - 36} ${xx},${yy}`}
                />
              )
            })}
          </svg>
          {layersHere.map((layer, i) => (
            <section className="layer" key={layer}>
              <h3>{layer}</h3>
              <div>
                {nodes.slice(i * 3, i * 3 + 3).map(([k, title, note, I], j) => (
                  <div
                    key={k}
                    onMouseEnter={() => setHover(i * 3 + j)}
                    onMouseLeave={() => setHover(-1)}
                  >
                    <Link
                      to={base + k}
                      data-node={k}
                      aria-current={(showRoles ? cue?.node : key) === k ? 'true' : undefined}
                      className={'node ' + (related.has(i * 3 + j) ? 'related' : '')}
                    >
                      {!startsWithVendor(title) && <I />}
                      <span>
                        <b>{vendorText(title)}</b>
                        {Array.isArray(note) ? (
                          <small className="vendor-list">
                            {note.map((item) => (
                              <React.Fragment key={item}>{vendorText(item)}</React.Fragment>
                            ))}
                          </small>
                        ) : (
                          <small>{vendorText(note)}</small>
                        )}
                      </span>
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
        <aside className="inspector" data-focus="inspector" aria-live="polite">
          {showRoles ? (
            <PlatformOverview current={cue?.node} />
          ) : (
            <div key={key} className="enter">
              {!startsWithVendor(heading) && <Icon className="bigicon" />}
              <h2>{vendorText(heading)}</h2>
              <p>
                {vendorText(desc)} <Refs ids={refs} />
              </p>
              <Block title={tech && !q.endsWith('?') ? 'What remains open' : 'What I’d ask'}>
                <p>{vendorText(q)}</p>
              </Block>
              {tech ? (
                <Link className="text" to={'ecosystem/technology/' + key}>
                  Inspect evidence <ArrowRight />
                </Link>
              ) : asset && getAsset(asset)?.images.length > 0 ? (
                <Link className="text" to={'ecosystem/assets/' + asset}>
                  View screens <ArrowRight />
                </Link>
              ) : null}
            </div>
          )}
        </aside>
      </div>
    </>
  )
}
const stageCopy = [
  [
    'A prescription sets the route in motion.',
    'Confirm which practice and pharmacy or treatment site will coordinate the next step.',
    'The office selects a route and sends the prescription.',
    'A specialty pharmacy or site receives the referral.',
    'Prescription guide and referral form',
    'guide form',
  ],
  [
    'Enrollment brings two parts together.',
    'Complete the patient section if choosing program support.',
    'Provide prescribing information and required signatures.',
    'The support team can welcome an enrolled patient and help with access.',
    'Patient form and prescriber e-signature',
    'patient portal form',
  ],
  [
    '“When can I start?”',
    'Ask about expected cost and which information is still missing.',
    'Supply documentation requested by the insurance plan.',
    'An access manager can help the practice with prior authorization. A specialty pharmacy may also check coverage.',
    'Benefits guide and coverage documentation',
    'benefit team pa',
  ],
  [
    'How will the team know treatment started?',
    'Know whom to contact with questions about the first treatment.',
    'Coordinate follow-up with the patient and the team involved.',
    'A nurse can offer resources and clarify what the patient needs next.',
    'Treatment log and support contact list',
    'gapp guide team',
  ],
  [
    'Support continues after the first dose.',
    'Ask for help if coverage changes or another question comes up.',
    'Review continuing coverage needs with the patient.',
    'Check for open requests and make clear who will follow up.',
    'Reminders, education and renewal documentation',
    'capp teamg pa',
  ],
]
const routeDetails = [
  [
    'The practice may send the prescription directly to a specialty pharmacy.',
    'The team identifies a treatment site and checks where the medicine will come from.',
  ],
  [
    'A patient may choose program support even if a prescription went directly to a pharmacy.',
    'The practice can coordinate enrollment with the site’s own intake process.',
  ],
  [
    'Pharmacy benefits and shipment arrangements may affect timing. Eligible patients may receive temporary supply through Quick Start during review.',
    'The site may need to confirm medical benefits and the plan’s site requirements before scheduling.',
  ],
  [
    'Shipment and completion of training leave a separate question. Has the patient reported a first dose?',
    'A scheduled visit and a completed administration are different events. What reaches the support team?',
  ],
  [
    'Refills and delivery may need coordination when a plan changes.',
    'Upcoming appointments may depend on renewed authorization.',
  ],
]
const condition = [
  [
    'Which gMG resources would the patient like?',
    'Does the patient have the right CIDP support contacts?',
  ],
  [
    'Would a caregiver like to join the nurse’s welcome call with permission?',
    'Which enrollment steps would be easier with help from the practice?',
  ],
  [
    'Where can a patient get an update while the plan reviews the request?',
    'The CIDP checklist gives the practice a starting point for documentation.',
  ],
  [
    'The gMG app walkthrough shows a treatment log. Who else, if anyone, can see it?',
    'The CIDP resource page describes injection tracking. How would the patient prefer to share an update?',
  ],
  [
    'The gMG app includes an MG-ADL questionnaire. What would the patient like to discuss with the team?',
    'The CIDP app resources include refill reminders. Do they arrive at a useful time?',
  ],
]
function Pathway({ parts }) {
  const dx = parts[2] === 'cidp' ? 'cidp' : 'gmg',
    setting = parts[3] === 'site' ? 'site' : 'home',
    stage = pick(stages, parts[4])[0],
    index = stages.findIndex((r) => r[0] === stage)
  const [title, patient, practice, team, digital, refs] = stageCopy[index]
  const to = (a, b, c) => 'ecosystem/journey/' + [a, b, c].join('/')
  return (
    <>
      <div className="toolbar">
        <Group
          label="Condition"
          items={[
            ['gmg', 'gMG'],
            ['cidp', 'CIDP'],
          ]}
          prefix={(v) => to(v, setting, stage)}
          value={dx}
        />
        <Group
          label="Setting"
          items={[
            ['home', 'At home'],
            ['site', 'At a treatment site'],
          ]}
          prefix={(v) => to(dx, v, stage)}
          value={setting}
        />
      </div>
      <section data-focus="journey">
        <Stages current={stage} to={(v) => to(dx, setting, v)} />
        <div key={dx + setting + stage} className="pathway enter">
          <div>
            <h2>{title}</h2>
            <p>
              {routeDetails[index][+(setting === 'site')]} <Refs ids={refs} />
            </p>
            <p className="question">
              {condition[index][+(dx === 'cidp')]}{' '}
              <Refs ids={dx === 'cidp' ? 'capp pa' : 'gapp teamg'} />
            </p>
          </div>
          <dl className="pairs">
            {[
              ['Patient', patient],
              ['Practice', practice],
              ['Support team', team],
              ['Digital tools', digital],
            ].map(([t, d]) => (
              <div key={t}>
                <dt>{t}</dt>
                <dd>{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <p className="note">
        {dx === 'gmg'
          ? 'Generalized myasthenia gravis'
          : 'Chronic inflammatory demyelinating polyneuropathy'}{' '}
        · One possible U.S. journey for VYVGART Hytrulo. Individual arrangements vary.
      </p>
    </>
  )
}
export const images = import.meta.glob('./assets/*.png', {
  eager: true,
  import: 'default',
  query: '?url',
})
export const imageLabels = {
  'app-home': 'Home · 1:15',
  'app-treatment': 'Treatment · 0:47',
  'app-dose': 'Treatment log · 1:22',
  'app-contacts': 'Contacts · 1:37',
  'app-questionnaire': 'MG-ADL · 1:54',
  'patient-enrollment': 'Patient enrollment',
  'provider-enrollment': 'Practice enrollment',
  'copay-enrollment': 'Co-pay enrollment',
  'provider-copay': 'Provider sign-in',
}
export const img = (id) => images['./assets/' + id + '.png']
function Gallery({ entry, slide }) {
  const { show, tour, progress } = useStudy()
  const key =
    tour?.id === 0 && entry.id === 'app'
      ? currentCue(tour)?.image || 'app-dose'
      : tour && entry.id === 'app'
        ? entry.images[[0, 2, 3, 4][Math.min(3, Math.floor(progress * 4))]]
        : entry.images.includes(slide)
          ? slide
          : entry.images[0]
  return (
    <div className="gallery" data-focus="screens">
      <button
        className="screen"
        onClick={() => show({ image: key, title: entry.name })}
        aria-label={'Enlarge ' + imageLabels[key]}
      >
        <img alt={imageLabels[key]} src={img(key)} />
        <Fullscreen size={18} />
      </button>
      <div>
        <small>{imageLabels[key]}</small>
        {entry.images.length > 1 && (
          <nav aria-label="App screens">
            {entry.images.map((k) => (
              <Link
                key={k}
                to={'ecosystem/assets/' + entry.id + '/' + k}
                aria-current={k === key ? 'true' : undefined}
              >
                <img alt={imageLabels[k]} src={img(k)} />
              </Link>
            ))}
          </nav>
        )}
      </div>
    </div>
  )
}
export function Library({ isTech, id, slide, base }) {
  const { tour } = useStudy()
  const label = base.startsWith('ecosystem/') ? vendorText : (text) => text
  const list = isTech ? technology : assets
  const [q, setQ] = useState('')
  const match = list.filter((t) =>
    Object.values(t).join(' ').toLowerCase().includes(q.toLowerCase().trim()),
  )
  const entry = match.find((t) => t.id === (id || (isTech ? 'salesforce' : 'app'))) || match[0]
  const showRoles = !tour && base === 'ecosystem/technology' && !id && !q.trim()
  return (
    <>
      <Finder
        q={q}
        set={setQ}
        count={match.length}
        label={
          tour
            ? isTech
              ? 'Search platforms or evidence'
              : 'Search assets, roles or stages'
            : isTech
              ? 'Search platforms'
              : 'Search assets'
        }
      />
      {entry && (
        <div className="library">
          <nav aria-label={isTech ? 'Platforms' : 'Assets'}>
            {match.map((t) => (
              <Link
                key={t.id}
                to={base + '/' + t.id}
                aria-current={!showRoles && entry.id === t.id ? 'true' : undefined}
              >
                {label(t.name)}
                <small>{isTech ? t.area : t.stage}</small>
              </Link>
            ))}
          </nav>
          {showRoles ? (
            <article className="entry role-summary">
              <PlatformOverview />
            </article>
          ) : (
            <article
              className="entry enter"
              key={entry.id}
              data-focus={isTech ? 'tech' : 'asset'}
            >
              <small>
                {isTech
                  ? entry.area
                  : entry.level === 'Unknown'
                    ? 'Open question'
                    : entry.level === 'Inferred'
                      ? entry.who
                      : entry.who + ' · ' + entry.stage}
              </small>
              <h2>{label(entry.name)}</h2>
              {isTech ? (
                <>
                  <p>
                    {label(entry.finding)} <Refs ids={entry.refs} />
                  </p>
                  {entry.questions && base === 'ecosystem/technology' ? (
                    <div className="before-call">
                      {entry.questions.map(([title, question]) => (
                        <Block key={title} title={title}>
                          <p>{label(question)}</p>
                        </Block>
                      ))}
                    </div>
                  ) : (
                    <>
                      <Block title="Public evidence">
                        <p>{label(entry.evidence)}</p>
                      </Block>
                      <Block
                        title={entry.limit.endsWith('?') ? 'What I’d ask' : 'What remains open'}
                      >
                        <p>{label(entry.limit)}</p>
                      </Block>
                    </>
                  )}
                </>
              ) : (
                <>
                  <p>
                    {label(entry.desc)} <Refs ids={entry.refs} />
                  </p>
                  {entry.images.length > 0 && <Gallery entry={entry} slide={slide} />}
                  <dl className="pairs">
                    <div>
                      <dt>Information in</dt>
                      <dd>{label(entry.input)}</dd>
                    </div>
                    <div>
                      <dt>What comes out</dt>
                      <dd>{label(entry.output)}</dd>
                    </div>
                  </dl>
                  <p className="question">
                    {tour?.id === 0 && entry.id === 'app'
                      ? 'Could a patient log a treatment and pick up the conversation with a nurse without repeating themselves?'
                      : label(entry.q)}
                  </p>
                </>
              )}
            </article>
          )}
        </div>
      )}
    </>
  )
}
export function Ecosystem({ parts }) {
  const { tour } = useStudy()
  const section = pick(sections, parts[1])[0]
  const guidedPlatforms = tour && section === 'map' && parts[2] === 'technology'
  return (
    <>
      <Heading
        number="01"
        title={guidedPlatforms ? 'Technology behind patient support' : 'The VYVGART ecosystem'}
        items={sections}
        page="ecosystem"
        active={section}
      />
      {!tour && section === 'map' && (
        <p className="growth-lead ecosystem-lead">
          A patient can turn to a nurse, a practice or a pharmacy for help. What happens when
          more patients need answers and new programs need the same services?
        </p>
      )}
      {section === 'map' ? (
        <NetworkView
          id={parts[2] === 'technology' ? parts[3] : parts[2]}
          tech={parts[2] === 'technology'}
        />
      ) : section === 'journey' ? (
        <Pathway parts={parts} />
      ) : (
        <Library
          key={section}
          isTech={section === 'technology'}
          id={parts[2]}
          slide={parts[3]}
          base={'ecosystem/' + section}
        />
      )}
    </>
  )
}
