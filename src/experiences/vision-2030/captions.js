import { overviewCaptions } from './overviewStory.js'
import { technologyCaptions } from './technologyTour.js'
import { timings } from './timings.js'

export const captions = [
  overviewCaptions,
  [
    [
      0,
      'My VYVGART Path is a useful place to begin. A patient can talk with a nurse case manager,',
    ],
    [5.59, 'while other team members help the practice work through access questions.'],
    [
      9.55,
      'Look at the practice. The public materials describe electronic enrollment and a route directly',
    ],
    [15.5, 'to a specialty pharmacy. There’s more than one way into this journey.'],
    [
      21.12,
      'In the app walkthrough, people can record a treatment, find contacts, and answer a questionnaire.',
    ],
    [28.28, 'I’d want to know what happens when someone needs a person to follow up.'],
    ...technologyCaptions(timings[1][3]),
    [53.05, 'Before a nurse calls a patient, can they see the latest pharmacy update?'],
    [57.62, 'Can they tell who’s already promised to follow up?'],
  ],
  [
    [
      0,
      'Imagine your doctor has prescribed treatment and you’ve just filled out the enrollment form.',
    ],
    [
      4.67,
      'You’re wondering whether it arrived, and whether there’s anything left for you to do.',
    ],
    [
      9.04,
      'At the practice, someone may be looking for a different answer. Did the patient sign their section,',
    ],
    [14.84, 'or is the form waiting for the prescriber?'],
    [
      17.08,
      'A hub partner might be comparing two copies of the referral. Which copy is current,',
    ],
    [22.69, 'and who’s already asked the practice for the missing information?'],
    [
      26.45,
      'For the patient services team, I’d want to understand whether this happens across practices,',
    ],
    [31.78, 'which patients face a delay, and who can resolve it.'],
    [35.465, 'A missing signature brings those perspectives together.'],
    [39.19, 'What if the right person got one precise request,'],
    [41.87, 'and the patient knew someone was already taking care of it?'],
  ],
  [
    [0, 'A nurse is preparing for a patient call. The pharmacy has an update,'],
    [
      4.47,
      'the insurer’s decision is still pending, and someone has already promised to call back.',
    ],
    [10.155, 'Could an assistant pull those details into a short draft?'],
    [
      13.47,
      'I’d want each statement tied to the original note, with missing information left clearly open.',
    ],
    [
      20.515,
      'Here, the pharmacy confirmed delivery. That doesn’t tell us the patient took a dose.',
    ],
    [27.16, 'The nurse catches that distinction and changes the question for the call.'],
    [32.035, 'If a note mentions a possible safety concern, routine drafting stops.'],
    [
      37.67,
      'The original words need to reach the designated safety team through the established process.',
    ],
    [
      43.625,
      'I’d include every minute spent correcting the draft. If the nurse has more work,',
    ],
    [48.5, 'or the patient has to tell the story again, I’d rethink the approach.'],
  ],
  [
    [0, 'Look at the support experience for people with two different conditions.'],
    [
      4.23,
      'Both may need help enrolling, yet the people involved and the questions they ask can differ.',
    ],
    [
      10.16,
      'Take communication preferences. The ability to record when and how someone wants to hear from',
    ],
    [16.5, 'us could be shared, with permission for each use checked separately.'],
    [21.515, 'Now imagine another indication launches. Before building anything new,'],
    [26.54, 'I’d ask which existing services patients and staff could use from day one.'],
    [31.52, 'Education is a good example. We might keep the scheduling and follow-up tools,'],
    [36.31, 'while designing new materials with the people who understand this condition.'],
    [40.09, 'For outcomes, I’d begin with the new patient community.'],
    [44.31, 'What would meaningful support look like to them?'],
    [47.11, 'That answer should shape what we measure and what we build.'],
  ],
]
