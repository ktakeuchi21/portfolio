import { overviewChapters } from './overviewStory.js'
import { technologyChapter } from './technologyTour.js'

export const tours = [
  [
    'The full story',
    'How VYVGART support works today, where it could come under pressure and what I’d explore for 2030',
    overviewChapters,
  ],
  [
    'Inside the VYVGART ecosystem',
    'The support program, patient app and platforms',
    [
      [
        'ecosystem/map/path',
        'network',
        'The support program',
        'My VYVGART Path is a useful place to begin. A patient can talk with a nurse case manager, while other team members help the practice work through access questions.',
      ],
      [
        'ecosystem/map/practice',
        'inspector',
        'The practice',
        'Look at the practice. The public materials describe electronic enrollment and a route directly to a specialty pharmacy. There’s more than one way into this journey.',
      ],
      [
        'ecosystem/assets/app',
        'screens',
        'The patient app',
        'In the app walkthrough, people can record a treatment, find contacts, and answer a questionnaire. I’d want to know what happens when someone needs a person to follow up.',
      ],
      technologyChapter,
      [
        'ecosystem/technology/salesforce',
        'tech',
        'Before a nurse calls',
        'Before a nurse calls a patient, can they see the latest pharmacy update? Can they tell who’s already promised to follow up?',
      ],
    ],
  ],
  [
    'One journey, four perspectives',
    'A referral through four sets of eyes',
    [
      [
        'challenges/patient/enroll',
        'perspective',
        'Patient and caregiver',
        'Imagine your doctor has prescribed treatment and you’ve just filled out the enrollment form. You’re wondering whether it arrived, and whether there’s anything left for you to do.',
      ],
      [
        'challenges/practice/enroll',
        'perspective',
        'Prescriber’s office',
        'At the practice, someone may be looking for a different answer. Did the patient sign their section, or is the form waiting for the prescriber?',
      ],
      [
        'challenges/hub/enroll',
        'perspective',
        'Hub and pharmacy',
        'A hub partner might be comparing two copies of the referral. Which copy is current, and who’s already asked the practice for the missing information?',
      ],
      [
        'challenges/argenx/enroll',
        'perspective',
        'Patient services',
        'For the patient services team, I’d want to understand whether this happens across practices, which patients face a delay, and who can resolve it.',
      ],
      [
        'challenges/cases/signature',
        'example',
        'One missing signature',
        'A missing signature brings those perspectives together. What if the right person got one precise request, and the patient knew someone was already taking care of it?',
      ],
    ],
  ],
  [
    'Where AI could help',
    'Preparing for a patient call',
    [
      [
        'opportunities/ai/record',
        'assistant',
        'Before the call',
        'A nurse is preparing for a patient call. The pharmacy has an update, the insurer’s decision is still pending, and someone has already promised to call back.',
      ],
      [
        'opportunities/ai/draft',
        'assistant',
        'A draft to check',
        'Could an assistant pull those details into a short draft? I’d want each statement tied to the original note, with missing information left clearly open.',
      ],
      [
        'opportunities/ai/review',
        'assistant',
        'The nurse’s judgment',
        'Here, the pharmacy confirmed delivery. That doesn’t tell us the patient took a dose. The nurse catches that distinction and changes the question for the call.',
      ],
      [
        'opportunities/ai/safety',
        'assistant',
        'A different path',
        'If a note mentions a possible safety concern, routine drafting stops. The original words need to reach the designated safety team through the established process.',
      ],
      [
        'opportunities/ai/measure',
        'assistant',
        'Is it useful?',
        'I’d include every minute spent correcting the draft. If the nurse has more work, or the patient has to tell the story again, I’d rethink the approach.',
      ],
    ],
  ],
  [
    'Preparing for the next indication',
    'What to reuse and where to adapt',
    [
      [
        'opportunities/scale/current/enrollment',
        'reuse',
        'Start with two populations',
        'Look at the support experience for people with two different conditions. Both may need help enrolling, yet the people involved and the questions they ask can differ.',
      ],
      [
        'opportunities/scale/current/preferences',
        'reuse',
        'What travels well?',
        'Take communication preferences. The ability to record when and how someone wants to hear from us could be shared, with permission for each use checked separately.',
      ],
      [
        'opportunities/scale/future/preferences',
        'reuse',
        'Add a future indication',
        'Now imagine another indication launches. Before building anything new, I’d ask which existing services patients and staff could use from day one.',
      ],
      [
        'opportunities/scale/future/education',
        'reuse',
        'Where to adapt',
        'Education is a good example. We might keep the scheduling and follow-up tools, while designing new materials with the people who understand this condition.',
      ],
      [
        'opportunities/scale/future/outcomes',
        'reuse',
        'Where to start fresh',
        'For outcomes, I’d begin with the new patient community. What would meaningful support look like to them? That answer should shape what we measure and what we build.',
      ],
    ],
  ],
]
