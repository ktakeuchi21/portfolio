import { experienceStart, thankYouStart } from './overviewStory.js'
import { technologyCaptions, technologySteps } from './technologyTour.js'
import { timings } from './timings.js'

// Seconds on the recorded track, before the shared playback rate is applied.
// Start each scene with the context, then point to the detail as Kai names it.
const node = (id) => ({ target: '[data-node="' + id + '"]', node: id })
function technologyCues(start) {
  return technologyCaptions(start).map(([at], i) => {
    const id = technologySteps[i][1]
    return id ? [at, node(id)] : [0, '.heading h1']
  })
}
// Store pointing and interaction cues relative to each chapter, just like captions.
const barrier = (key, target) => ({ target, barrier: key })
const pointers = [
  [
    [0, '.vision .goal'],
    [6.78, '.intro h1'],
    [10.28, '.intro p'],
  ],
  [
    [0, '.heading h1'],
    [5.63, node('path')],
    [8.39, node('nurse')],
    [10.11, node('access')],
  ],
  null,
  [
    [0, '.heading h1'],
    [3.42, barrier('capacity', '.risk-stakes')],
    [7.24, barrier('launch', '.risk-detail h2')],
    [10.35, barrier('launch', '.risk-stakes')],
  ],
  [
    [0, '.heading h1'],
    [2.83, '.outlook h2'],
    [7.95, '[data-outcome="reach"]'],
    [16.04, '[data-outcome="start"]'],
    [23.24, '[data-outcome="stay"]'],
    [26.22, '[data-outcome="launch"]'],
    [32.63, '.outlook-measures'],
  ],
  [
    [0, { target: '.fit-statement', fit: true }],
    [experienceStart, '.experience-list .product'],
    [experienceStart + 4.39, '.experience-list .enterprise'],
    [experienceStart + 11.384, '.experience-list .delivery'],
    [experienceStart + 14.454, '.experience-list .pharma'],
    [experienceStart + 18.49, '.experience-list .coaching'],
    [experienceStart + 23.63, { target: '.closing-thought', closing: true }],
    [thankYouStart, { target: '.thank-you-copy', thanks: true }],
  ],
]
export const overviewCues = pointers.map((cues, i) =>
  cues
    ? cues.map(([offset, f]) => [offset ? Number((timings[0][i] + offset).toFixed(3)) : 0, f])
    : technologyCues(timings[0][i]),
)
const ecosystemCues = {
  3: technologyCues(timings[1][3]),
  4: [
    [0, '.before-call .block:first-child'],
    [57.62, '.before-call .block:last-child'],
  ],
}
export function currentCue(tour) {
  const chapters = tour?.id === 0 ? overviewCues : tour?.id === 1 ? ecosystemCues : null
  const cues = chapters?.[tour.i]
  if (!cues) return
  const [, cue] = cues.findLast(([start]) => start <= tour.time)
  return typeof cue === 'string' ? { target: cue } : cue
}
