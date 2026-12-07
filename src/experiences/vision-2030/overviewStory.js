import { technologyChapter, technologyCaptions } from './technologyTour.js'
import { timings } from './timings.js'

const fitLines = [
  [0, 'I’d be a strong fit for this role'],
  [2.022, 'because I’ve worked on patient access'],
  [4.115, 'with health plans, care teams, and pharma companies.'],
]
export const fitStatement = fitLines.map(([, line]) => line).join(' ')
export const experienceStart = 7.732
export const thankYouStart = 35.396

// Each caption offset is measured from the start of its chapter on the original track.
const scenes = [
  [
    'overview',
    'vision',
    'Vision 2030',
    [
      [0, 'By 2030, argenx aims to have 50,000 patients on treatment worldwide.'],
      [6.78, 'How do you scale support across ten indications?'],
      [10.28, 'I looked at what patients in the U.S. have today,'],
      [13.32, 'where growth could strain support,'],
      [15.72, 'and which capabilities could help across the portfolio.'],
    ],
  ],
  [
    'ecosystem/map/path',
    'network',
    'The VYVGART ecosystem',
    [
      [0, 'First, let’s look at the support teams, partners and technology behind VYVGART.'],
      [5.63, 'Through My VYVGART Path, patients can turn to a nurse case manager,'],
      [10.11, 'while access specialists work with the practice on coverage.'],
    ],
  ],
  null,
  [
    'challenges/barriers/capacity',
    'barriers',
    'Where growth could strain support',
    [
      [0, 'Where could growth put that system under pressure?'],
      [3.42, 'More referrals could mean longer waits for a person to help.'],
      [7.24, 'And if each launch needs its own technology,'],
      [10.35, 'every new program could take longer to get ready.'],
    ],
  ],
  [
    'opportunities/map/reach',
    'outlook',
    'Where I’d focus',
    [
      [0, 'So where would I focus for 2030?'],
      [2.83, 'I’d look for investments that help patients'],
      [5.25, 'across several programs at once.'],
      [7.95, 'I’d start with access.'],
      [9.86, 'Patients should be able to switch between the app,'],
      [12.62, 'the website and a phone call without starting over.'],
      [16.04, 'I’d connect enrollment, coverage and pharmacy updates'],
      [19.83, 'so teams can spot delays before the first dose'],
      [23.24, 'and help prevent gaps in treatment later on.'],
      [26.22, 'Each new program could reuse those connections'],
      [29.17, 'and tailor education to its own patient community.'],
      [32.63, 'I’d look for shorter waits,'],
      [34.54, 'fewer interruptions in treatment, and faster launches.'],
    ],
  ],
  [
    'opportunities/impact',
    'close',
    'What I’d bring to argenx',
    [
      ...fitLines,
      [experienceStart, 'I founded Optum Match'],
      [experienceStart + 1.641, 'and advised teams building new products.'],
      [
        experienceStart + 4.39,
        'I scaled digital acquisition for UnitedHealthcare’s ACA business,',
      ],
      [experienceStart + 8.862, 'which covers over a million members.'],
      [experienceStart + 11.384, 'I’ve built tools for clinicians and practice staff.'],
      [
        experienceStart + 14.454,
        'I’m building an AI orchestration layer for patient services.',
      ],
      [experienceStart + 18.49, 'I also coach 30 product managers'],
      [experienceStart + 20.534, 'to become AI-native product managers.'],
      [experienceStart + 23.63, 'What excites me is keeping support personal as argenx grows.'],
      [thankYouStart, '[Soft chime]'],
    ],
  ],
]

export const overviewChapters = scenes.map((scene) => {
  if (!scene) return technologyChapter
  const [path, focus, title, lines] = scene
  return [path, focus, title, lines.map(([, line]) => line).join(' ')]
})
export const overviewCaptions = scenes.flatMap((scene, i) => {
  const start = timings[0][i]
  return scene
    ? scene[3].map(([offset, line]) => [Number((start + offset).toFixed(3)), line])
    : technologyCaptions(start)
})
