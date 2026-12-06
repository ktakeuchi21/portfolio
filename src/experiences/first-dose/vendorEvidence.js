import { source } from './evidence.js'
// Each entry describes one bounded claim. A platform reference never implies a live interface.
export const technology = [
  {
    id: 'salesforce',
    mapNode: 'crm',
    name: 'Salesforce Health Cloud',
    area: 'Patient engagement',
    kind: 'Role description',
    label: 'Platform named',
    finding:
      'An argenx platform owner role identifies Health Cloud as the foundation for patient engagement.',
    evidence:
      'The archived Salesforce Health Platform Lead role, REQ-1784, describes the “argenx Patient Engagement Platform built on Salesforce Health Cloud.” It assigns the lead responsibility for architecture, integrations and the technical roadmap.',
    limit:
      'The posting does not establish which screen a Nurse Case Manager uses today, who runs each queue or which pharmacy feeds are live.',
    decision:
      'Start with the platform owner. Trace one first-dose report into the existing case record before proposing any new software.',
    refs: 'healthLead',
    assets: ['crm', 'path', 'feed'],
    route: 'decisions/coordination',
    action: 'Review the integration decision',
  },
  {
    id: 'veeva',
    name: 'Veeva CRM, Events and Align',
    area: 'Healthcare professional engagement',
    kind: 'Role description',
    label: 'Field role',
    finding:
      'The U.S. HCP role names Veeva CRM and Veeva Events for field teams, with Veeva Align for territories.',
    evidence:
      'The U.S. HCP Experience Lead posting describes work with the Veeva Capability Center on customer relationships, events and territory alignment. Its scope is engagement with healthcare professionals.',
    limit:
      'The posting leaves the CRM generation, migration status and access to individual patient records unspecified.',
    decision:
      'Ask the field team how an office-level access issue is assigned. Keep patient details in the authorized support workflow.',
    refs: 'veeva',
    assets: [],
    route: 'ecosystem/people',
    action: 'See the roles involved',
  },
  {
    id: 'jotform',
    mapNode: 'patient',
    name: 'Jotform',
    area: 'Patient enrollment',
    kind: 'Page evidence',
    label: 'Embedded form',
    finding:
      'The VYVGART patient enrollment page loads a form hosted on the argenx Jotform subdomain.',
    evidence:
      'The public page source contains this script address. The rendered form asks whether the patient already has a prescription.',
    proof: 'argenx.jotform.com/jsform/243185193366058',
    limit:
      'The embed identifies the form provider. It reveals neither the receiving system nor how a submission becomes an authorized case.',
    decision:
      'Follow a submission through signature, permission checks and case creation. Compare submission time with the team’s acknowledgment.',
    refs: 'patient',
    assets: ['patient'],
    screen: 'patient',
    route: 'ecosystem/assets/patient',
    action: 'Inspect patient enrollment',
  },
  {
    id: 'medisafe',
    mapNode: 'app',
    name: 'Medisafe',
    area: 'Patient app',
    kind: 'Program materials',
    label: 'Brand site',
    finding:
      'The gMG and CIDP resource pages name Medisafe as the provider of the My VYVGART App.',
    evidence:
      'The public gMG walkthrough shows a treatment log, a contact list and MG-ADL questions. CIDP resources separately describe reminders and injection-site tracking.',
    limit:
      'A patient can record an event privately. Whether the program can receive it, with which permission and on what schedule, remains open.',
    decision:
      'Ask whether a patient can choose to share a dated report. Establish a separate route for people who do not use the app.',
    refs: 'gapp capp',
    assets: ['app', 'capp'],
    screen: 'app',
    route: 'journey/quick',
    action: 'Compare the two dates',
  },
  {
    id: 'covermymeds',
    mapNode: 'access',
    mapLabel: 'CoverMyMeds option',
    name: 'CoverMyMeds',
    area: 'Prior authorization',
    kind: 'Program materials',
    label: 'HCP guide',
    finding:
      'The self-injection guide gives practices the option to submit prior authorization through CoverMyMeds.',
    evidence:
      'Page 2 describes an office submission route. Plan requirements and the patient’s benefit determine the steps that follow.',
    limit:
      'The guide does not say how often offices use this option or whether decisions flow back to a support case.',
    decision:
      'Verify how the practice receives a missing-information request and who owns the next response. Keep payer approval separate from first use.',
    refs: 'guide pa',
    assets: ['access'],
    route: 'journey/missing',
    action: 'Follow missing information',
  },
  {
    id: 'practice',
    mapNode: 'portal',
    name: 'MyPathEnroll.com',
    area: 'Practice enrollment',
    kind: 'Page evidence',
    label: 'Visible workflow',
    finding:
      'The practice portal describes separate physician and patient e-signatures. The signing vendor is unconfirmed.',
    evidence:
      'The public enrollment instructions describe a practice starting the form, the physician signing it and the patient receiving an authorization request by email.',
    limit:
      'The Jotform embed on the patient site cannot establish who supplies the practice portal’s signing service.',
    decision:
      'Check that staff can distinguish a practice signature from a patient authorization and follow up with the right person.',
    refs: 'portal form',
    assets: ['portal', 'paper'],
    screen: 'portal',
    route: 'workflows/review/missing',
    action: 'Review a missing signature',
  },
  {
    id: 'komodo',
    name: 'Komodo Care Coordinator',
    area: 'Patient support software',
    kind: 'Role description',
    label: 'Experience only',
    finding:
      'The Health Cloud role lists experience with Komodo Care Coordinator, formerly Patient Journey Navigator, as preferred.',
    evidence:
      'This product appears in the qualifications for REQ-1784. The same posting explicitly identifies Health Cloud in the description of the platform itself.',
    limit:
      'A preference for prior experience does not establish a license, deployment or active contract at argenx.',
    decision:
      'Check the installed packages and contract inventory with the platform owner. Remove this candidate from the architecture if there is no deployment.',
    refs: 'healthLead',
    assets: [],
    route: 'ecosystem/map/crm',
    action: 'Inspect the CRM assumption',
  },
  {
    id: 'vault',
    name: 'Veeva Vault MedComms and PromoMats',
    area: 'Content review',
    kind: 'Role description',
    label: 'Experience only',
    finding:
      'The U.S. HCP posting lists experience with MedComms and PromoMats as preferred for content review.',
    evidence:
      'The role associates Vault experience with medical, legal and regulatory review. It separately describes the tools for field activity and territory assignments.',
    limit:
      'The source does not identify a live repository for patient letters or approved nurse scripts.',
    decision:
      'Ask the content owner where approved language, version dates and withdrawal rules live before introducing AI-assisted drafts.',
    refs: 'veeva',
    assets: [],
    route: 'workflows/review',
    action: 'See the draft review',
  },
  {
    id: 'adobe',
    name: 'Adobe Experience Manager and Tags',
    area: 'Public website',
    kind: 'Page evidence',
    label: 'Technical clues',
    finding:
      'The enrollment page uses AEM-style client libraries and loads an Adobe tag library.',
    evidence:
      'The public page contains an aem-Grid layout and the paths below. Adobe’s documentation explains the client library convention and the tag embed pattern.',
    proof: '/etc.clientlibs/argenx/  ·  assets.adobedtm.com',
    limit:
      'These clues identify parts of the web experience. The AEM edition, tag configuration, data destinations and CRM connections are unknown.',
    decision:
      'Ask the web and privacy owners which events are permitted. Keep web engagement and support authorization distinct.',
    refs: 'patient adobeLibraries adobeTags',
    assets: ['sign'],
    route: 'sources/questions',
    action: 'See questions for discovery',
  },
  {
    id: 'development',
    name: 'Veeva Development Cloud',
    area: 'Development systems',
    kind: 'Company interview',
    label: 'Customer interview',
    finding:
      'An argenx Vault Platform Lead describes using Veeva Development Cloud and coordinating governance across vaults.',
    evidence:
      'In a Veeva customer interview, Hans Jacobs discusses how argenx manages several vaults across the development organization.',
    limit:
      'This is evidence for development operations. It cannot establish a U.S. patient services CRM, field CRM edition or specific content repository.',
    decision:
      'Ask which governance practices can carry over to patient services while keeping systems and access rights separate.',
    refs: 'veevaDev',
    assets: [],
    route: 'roadmap/owners',
    action: 'Compare decision rights',
  },
  {
    id: 'copay',
    name: 'VYVGART co-pay portals',
    area: 'Financial assistance',
    kind: 'Page evidence',
    label: 'Visible workflow',
    finding:
      'A role-based enrollment site and a separate provider claims login are public. The underlying vendor remains open.',
    evidence:
      'The savings entry page separates patients, practices, pharmacies and infusion providers. The HCP brochure explains claims submission.',
    limit:
      'Separate addresses cannot establish a shared identity service or a feed to the support team. A claim alone cannot confirm a home dose.',
    decision:
      'Before adding another status page, check whether staff can resolve an affordability question using a permitted claim status.',
    refs: 'cpay hcpay claim',
    assets: ['cpay', 'hcpay'],
    screen: 'cpay',
    route: 'ecosystem/assets/hcpay',
    action: 'Inspect provider sign-in',
  },
  {
    id: 'network',
    mapNode: 'pharmacy',
    mapLabel: 'e.g. Accredo, Optum',
    name: 'Specialty pharmacy network',
    area: 'Fulfillment partners',
    kind: 'Program materials',
    label: 'HCP guide',
    finding:
      'The guide names specialty pharmacies including Accredo, CVS Specialty, CenterWell and Optum.',
    evidence:
      'The network list on page 3 also includes AcariaHealth, InfuCare Rx, Option Care Health, Soleo Health, Walgreens Specialty and Alivia for Puerto Rico.',
    limit:
      'A listing identifies a referral option. The guide does not disclose data-transfer frequency or a contracted reporting window. The schedules in Journey are illustrative.',
    decision:
      'Ask one partner for event dates and receipt dates. Verify the actual reporting agreement before comparing performance across partners.',
    refs: 'network guide',
    assets: ['pharmacy', 'training'],
    route: 'journey/compare',
    action: 'Compare reporting schedules',
  },
]
// A related research link alone is not evidence of a specific system at that step.
export const mapLabels = Object.fromEntries(
  technology.filter((t) => t.mapNode).map((t) => [t.mapNode, t.mapLabel || t.name]),
)
export const relatedTech = (asset) => technology.filter((t) => t.assets.includes(asset))
export const techSearch = (t) =>
  [
    t.name,
    t.area,
    t.finding,
    t.label,
    t.evidence,
    t.proof,
    t.limit,
    t.decision,
    t.refs
      .split(' ')
      .map((k) => source[k].name)
      .join(' '),
  ]
    .join(' ')
    .toLowerCase()
export function techRows(items = technology) {
  return [
    [
      'Product or partner',
      'Workflow',
      'Evidence type',
      'Source strength',
      'Finding',
      'Evidence',
      'Observed public path',
      'Still unconfirmed',
      'Product decision',
      'Source URLs',
    ],
    ...items.map((t) => [
      t.name,
      t.area,
      t.kind,
      t.label,
      t.finding,
      t.evidence,
      t.proof || '',
      t.limit,
      t.decision,
      t.refs
        .split(' ')
        .map((k) => source[k].url)
        .join(' | '),
    ]),
  ]
}
