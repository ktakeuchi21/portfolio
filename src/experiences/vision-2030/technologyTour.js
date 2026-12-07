// Both tours use the same recording. Offsets are relative to the start of the chapter.
export const technologySteps = [
  [0, null, 'Today’s technology ecosystem includes vendors like'],
  [2.78, 'jotform', 'Jotform for patient enrollment'],
  [4.91, 'medisafe', 'and Medisafe for the patient app.'],
  [7.15, 'practice', 'Practices can start enrollment through MyPathEnroll'],
  [10.59, 'covermymeds', 'and request prior authorization through CoverMyMeds.'],
  [14.43, 'veeva', 'Field teams use Veeva CRM,'],
  [17.38, 'salesforce', 'while Salesforce Health Cloud supports patient engagement.'],
]

export const technologyChapter = [
  'ecosystem/map/technology',
  'network',
  'The technology behind support',
  technologySteps.map(([, , line]) => line).join(' '),
]

export function technologyCaptions(start) {
  return technologySteps.map(([offset, , line]) => [Number((start + offset).toFixed(3)), line])
}
