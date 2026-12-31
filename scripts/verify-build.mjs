import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('dist');
const base = `/${(process.env.BASE_PATH || '').replace(/^\/+|\/+$/g, '')}`.replace(/\/$/, '');
const origin = process.env.SITE_URL || 'https://verification.invalid';
let checked = 0;

async function walk(directory) {
  const children = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(children.map(child => child.isDirectory() ? walk(path.join(directory, child.name)) : path.join(directory, child.name)))).flat();
}

const courseFolder = 'applied-ai-course/';
const simulatorFolder = 'projects/oahu-flow-lab/';
const simulatorViews = new Set(['simulation', 'transit', 'roads', 'results', 'impact', 'saved', 'fares', 'growth', 'compare']);
const simulatorPages = new Set(['index.html', 'transit.html', 'stations.html', 'town-hall.html', 'case-study.html', 'explorer.html', 'rail.html'].map(name => simulatorFolder + name));
const pharma = 'projects/pharma-lab/';
simulatorPages.add(pharma + 'index.html');
const files = await walk(root);
for (const asset of ['index.html','tour.mp3','lab.js','lab.css','icon.svg']) {
  const file = path.join(root, pharma, asset);
  assert(files.includes(file) && (await stat(file)).size > 0, 'Missing pharma lab asset ' + asset);
}
const lab = await readFile(path.join(root, pharma, 'index.html'), 'utf8');
assert(lab.includes('id="main"'), 'Mount the standalone lab');
for (const asset of ['lab.js', 'lab.css']) {
  const bytes = await readFile(path.join(root, pharma, asset));
  const version = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const attr = asset === 'lab.js' ? 'src' : 'href';
  assert(lab.includes(`${attr}="./${asset}?v=${version}"`), 'Check the lab asset version for ' + asset);
}
assert((await readFile(path.join(root, 'novartis-case-study/index.html'), 'utf8')).includes('/projects/pharma-lab/'), 'Link the lab from the strategy');
const pages = files.filter(file => file.endsWith('.html'));
const unlistedCases = new Map([
  ['projects/argenx-case-study/index.html', 'first-dose'],
  ['novartis-case-study/index.html', 'novaos'],
]);
const novartisRedirects = new Set([
  'novartis/index.html',
  'projects/novartis-case-study/index.html',
  'projects/novartis/index.html',
  'projects/novaos/index.html',
]);
const hiddenRoutes = [...unlistedCases.keys(), ...novartisRedirects];
for (const route of hiddenRoutes) {
  assert(files.includes(path.join(root, route)), `Missing unlisted route: ${route}`);
}
const interludeRedirect = 'interlude-app/index.html';
const interludeDestination = 'https://interlude-learning-kai.ktakeuchi.chatgpt.site/';
assert(files.includes(path.join(root, interludeRedirect)), 'Missing Interlude app redirect');
const socialImagePath = '/images/social-preview-studio.png';
const socialImage = await readFile(path.join(root, socialImagePath));
assert.equal(socialImage.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Social preview must be a PNG');
assert.equal(socialImage.readUInt32BE(16), 1200, 'Social preview width must match its metadata');
assert.equal(socialImage.readUInt32BE(20), 630, 'Social preview height must match its metadata');
for (const route of ['index.html', 'work/index.html', 'projects/index.html', 'about/index.html', 'projects/pathway/index.html', 'project-notes/pathway/index.html', 'projects/what-i-made/index.html', 'projects/interlude/index.html', 'projects/table-for-one/index.html', '404.html']) {
  assert(files.includes(path.join(root, route)), `Missing required page: ${route}`);
}

for (const coursePage of ['', 'learners/', 'plan/', 'plan/five-weeks/', 'landscape/', 'instructor/']) {
  const file = path.join(root, courseFolder, coursePage, 'index.html');
  assert(files.includes(file), `Missing course page: ${coursePage || '/'}`);
}

async function checkLink(raw, source, sourceUrl) {
  const value = raw.replaceAll('&amp;', '&');
  if (/^(?:https?:|mailto:|data:|tel:)/.test(value)) return;
  assert(value && value !== '#', `${source}: empty or placeholder link`);
  const url = new URL(value, sourceUrl);
  if (url.origin !== new URL(origin).origin) return;
  assert(url.pathname === base || url.pathname.startsWith(`${base}/`), `${source}: escapes configured base: ${value}`);
  let target = path.join(root, decodeURIComponent(url.pathname.slice(base.length)));
  assert(target.startsWith(`${root}${path.sep}`) || target === root, 'Path escapes output directory');
  let info;
  try { info = await stat(target); } catch { assert.fail(`${source}: missing local target ${value}`); }
  if (info.isDirectory()) target = path.join(target, 'index.html');
  await stat(target).catch(() => assert.fail(`${source}: missing index for ${value}`));
  if (url.hash && target.endsWith('.html')) {
    const html = await readFile(target, 'utf8');
    const id = decodeURIComponent(url.hash.slice(1));
    const designerView = target === path.join(root, simulatorFolder, 'transit.html') && (
      (simulatorViews.has(id) && html.includes(`data-view-link="${id}"`)) ||
      [...html.matchAll(/<a [^>]*data-scene="[^"]+"[^>]*href="#([a-z-]+)"/g)].some(match => match[1] === id)
    );
    assert(designerView || html.includes(`id="${id}"`), `${source}: missing fragment ${value}`);
  }
  checked++;
}

for (const page of [...simulatorPages, `${simulatorFolder}story/index.html`]) {
  assert(files.includes(path.join(root, page)), `Missing Oʻahu Flow Lab page: ${page}`);
}

for (const file of pages) {
  const html = await readFile(file, 'utf8');
  const relative = path.relative(root, file).replaceAll(path.sep, '/');
  const route = relative.replace(/index\.html$/, '');
  const url = new URL(`${base}/${route}`, origin);
  assert(!/case-resolution-(?:agent|frontend)\.onrender\.com/i.test(html), `${relative}: use the Cloudflare Pathway demo`);
  if (relative === interludeRedirect) {
    // Astro generates a minimal redirect document instead of the portfolio layout.
    assert(html.includes(`http-equiv="refresh" content="0;url=${interludeDestination}"`), 'Interlude must redirect immediately to the private app');
    assert(html.includes(`rel="canonical" href="${interludeDestination}"`), 'Interlude redirect canonical must match its destination');
    assert(html.includes(`href="${interludeDestination}">`), 'Interlude redirect needs a fallback link');
    assert(html.includes('name="robots" content="noindex"'), 'The app shortcut should not be indexed');
    assert(!/<(?:script|iframe)\b/i.test(html), 'The app shortcut needs no scripts or embeds');
    continue;
  }
  if (novartisRedirects.has(relative)) {
    const target = `${base}/novartis-case-study/`;
    const canonical = process.env.SITE_URL ? new URL(target, origin).href : target;
    assert(html.includes(`http-equiv="refresh" content="0;url=${target}"`), `${relative}: wrong redirect`);
    assert(html.includes(`rel="canonical" href="${canonical}"`), `${relative}: wrong canonical`);
    assert(html.includes('name="robots" content="noindex"'), `${relative}: keep shortcut unlisted`);
    assert(html.includes('name="referrer" content="no-referrer"'), `${relative}: unexpected referrer policy`);
    assert(html.includes('location.search + location.hash'), `${relative}: preserve section links`);
    assert(!/<(?:script[^>]*\bsrc=|iframe\b)/i.test(html), `${relative}: unexpected external script or embed`);
    continue;
  }
  const isUnlistedCase = unlistedCases.has(relative);
  if (isUnlistedCase) {
    assert(html.includes('name="referrer" content="no-referrer"'), 'Keep the case URL out of referrers');
    assert(html.includes(`data-portfolio-theme="${unlistedCases.get(relative)}"`), 'Use the standalone case-study layout');
    assert(!html.includes('umami-website-id'), 'Unlisted case studies must not load Umami');
    if (unlistedCases.get(relative) !== 'novaos') {
      assert(!html.includes('clarity-project-id') && !html.includes('data-recording-prompt'), 'Keep other unlisted pages free of Clarity');
    }
  }
  for (const entry of hiddenRoutes) {
    if (relative === entry) continue;
    const hiddenPath = '/' + entry.replace('/index.html', '');
    assert(!new RegExp(hiddenPath + '(?=[/?#"\'\\s]|$)').test(html), `${relative}: ${hiddenPath} must stay unlisted`);
  }
  if (relative === 'novartis-case-study/index.html') {
    assert.equal((html.match(/data-recording-prompt\b/g) || []).length, 1, 'Include one shared consent prompt on NovaOS');
    assert.equal((html.match(/<script type="module" src="[^"]*\/Analytics\.[^"]+\.js">/g) || []).length, 1, 'Load the shared consent module once on NovaOS');
    for (const choice of ['allow', 'deny']) {
      assert(html.includes(`data-recording-choice="${choice}"`), `Missing NovaOS consent choice: ${choice}`);
    }
    assert(html.includes(`href="${base}/privacy/#analytics-preferences"`), 'Provide a persistent way to change recording preferences');
    assert(html.includes('NovaOS') && !html.includes('NOVAOS'), 'Preserve NovaOS branding');
    assert(html.includes('<video') && html.includes('/videos/novaos/kai-takeuchi.mp4'), 'Missing NovaOS introduction');
    assert(html.includes('id="transcript"'), 'Missing NovaOS video transcript');
    const headings = [...html.matchAll(/<section\b[^>]*\baria-labelledby="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(headings, ['headline', 'experience-heading', 'strategy-heading', 'projects-heading'], 'Keep experience directly after the pitch and strategy before projects');
    assert(html.includes('href="#strategy"') && html.includes('id="strategy"'), 'Link to the NovaOS product strategy');
    for (const phase of ['pilot', 'reuse', 'rollout']) {
      assert(html.includes(`aria-controls="strategy-${phase}"`) && html.includes(`id="strategy-${phase}"`), `Missing NovaOS rollout phase: ${phase}`);
    }
  }
  const meta = (key) => html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]+)"`))?.[1];
  const flowPage = relative.startsWith(simulatorFolder) && !/\/(explorer|rail)\.html$/.test(relative);
  const clarityId = process.env.PUBLIC_CLARITY_PROJECT_ID?.trim();
  const clarityEnabled = (!simulatorPages.has(relative) || flowPage) && !relative.startsWith(courseFolder) && clarityId && /^[a-z0-9]{5,32}$/i.test(clarityId) &&
    ['https://kaitakeuchi.com', 'https://www.kaitakeuchi.com'].includes(new URL(origin).origin) &&
    (unlistedCases.get(relative) === 'novaos' || !html.includes('name="robots" content="noindex"'));
  assert.equal(meta('clarity-project-id'), clarityEnabled ? clarityId : undefined, `${relative}: Clarity activation mismatch`);
  assert(!/<script[^>]+src="https:\/\/(?:www\.)?clarity\.ms\//.test(html), `${relative}: Clarity must wait for consent`);
  if (simulatorPages.has(relative)) {
    // The standalone simulator has its own shell and client-side navigation.
    for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) await checkLink(match[1], relative, url);
    assert(!html.includes('umami-website-id'), `${relative}: unexpected portfolio tracking`);
    const consent = Boolean(flowPage && clarityEnabled);
    for (const marker of ['data-recording-prompt', 'data-recording-choice="allow"', 'data-recording-choice="deny"', 'class="flow-privacy"']) {
      assert.equal(html.includes(marker), consent, `${relative}: incorrect consent control ${marker}`);
    }
    if (consent) {
      assert.equal((html.match(/<script type="module" src="[^"]*\/Analytics\.[^"]+\.js">/g) || []).length, 1, `${relative}: analytics bootstrap`);
      assert(html.includes(`href="${base}/privacy/"`), `${relative}: privacy settings link`);
      if (relative.endsWith('/town-hall.html')) for (const id of ['town-chat','town-notes']) assert(html.includes(`id="${id}" data-clarity-mask="true"`), 'Mask town hall messages and notes');
      if (relative.endsWith('/transit.html')) {
        for (const id of ['saved-view', 'plan', 'after-title', 'insights', 'labels']) {
          assert(html.includes(`id="${id}" data-clarity-mask="true"`), `Mask ${id} in Design & compare`);
        }
      }
    }
    if (relative === `${simulatorFolder}index.html`) {
      assert(html.includes('Current traffic &amp; transit') && html.includes('id="map-container"'), 'Project URL must open the simulator');
      assert(html.includes('href="story/"'), 'Simulator must link to the portfolio story');
    }
    continue;
  }
  assert.equal((html.match(/<h1(?:\s|>)/g) || []).length, 1, `${relative}: expected one h1`);
  assert(html.includes('lang="en"'), `${relative}: missing language`);
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) await checkLink(match[1], relative, url);
  for (const match of html.matchAll(/srcset="([^"]+)"/g)) {
    for (const candidate of match[1].split(',')) await checkLink(candidate.trim().split(/\s+/)[0], relative, url);
  }
  assert(html.includes('id="main"'), `${relative}: missing main landmark target`);
  assert(!/href="(?:javascript:|#")/.test(html), `${relative}: invalid action`);
  assert(!/\b\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/.test(html), `${relative}: possible private telephone number`);
  if (relative.startsWith(courseFolder)) {
    // This static course has its own layout and analytics. All its links are checked above.
    const legacy = html.includes('data-curriculum-destination');
    const publicRoute = legacy ? `${courseFolder}plan/` : route;
    assert(html.includes(`rel="canonical" href="https://kaitakeuchi.com/${publicRoute}"`), `${relative}: incorrect course canonical`);
    if (legacy) {
      assert(html.includes('name="robots" content="noindex"'), `${relative}: legacy lesson should be unindexed`);
    } else {
      assert(html.includes('name="description"') && html.includes('property="og:title"'), `${relative}: missing course sharing metadata`);
      assert(html.includes('analytics.js"') && !html.includes('umami-website-id'), `${relative}: incorrect course analytics`);
      assert(!html.includes('clarity-project-id'), `${relative}: exclude the course from portfolio recordings`);
    }
    continue;
  }
  assert(html.includes('name="description"'), `${relative}: missing description`);
  assert(html.includes('property="og:title"'), `${relative}: missing sharing metadata`);
  if (relative === 'index.html') {
    assert.equal(meta('og:title'), 'Kai Takeuchi | Healthcare + AI Product Builder', 'Homepage share title must match the hero');
  }
  assert.equal(meta('twitter:title'), meta('og:title'), `${relative}: share titles differ`);
  const isDesignStudy = relative.startsWith('design/');
  assert.equal(/<html\b[^>]*\bdata-portfolio-theme="studio"/.test(html), !isDesignStudy && !isUnlistedCase, `${relative}: portfolio theme mismatch`);
  assert.equal(meta('robots'), isDesignStudy || isUnlistedCase || relative === '404.html' ? 'noindex' : undefined, `${relative}: incorrect search indexing setting`);
  const socialUrl = new URL(meta('og:image'));
  assert.equal(socialUrl.pathname, `${base}${socialImagePath}`, `${relative}: social image must respect the configured base`);
  assert(['http:', 'https:'].includes(socialUrl.protocol), `${relative}: social image must use an absolute HTTP URL`);
  if (process.env.SITE_URL) assert.equal(socialUrl.origin, new URL(origin).origin, `${relative}: social image must use the configured site origin`);
  assert.equal(meta('og:image:type'), 'image/png', `${relative}: incorrect social image type`);
  assert.equal(meta('og:image:width'), '1200', `${relative}: incorrect social image width`);
  assert.equal(meta('og:image:height'), '630', `${relative}: incorrect social image height`);
  assert(meta('og:image:alt'), `${relative}: social image needs alt text`);
  assert.equal(meta('twitter:card'), 'summary_large_image', `${relative}: expected large social card`);
  assert.equal(meta('twitter:image'), socialUrl.href, `${relative}: social image URLs differ`);
  assert.equal(meta('twitter:image:alt'), meta('og:image:alt'), `${relative}: social image descriptions differ`);
  if (!new URL(origin).hostname.endsWith('kaitakeuchi.com')) {
    // Client scripts can contain the analytics hostname allowlist even in a local build.
    const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    assert(!markup.includes('kaitakeuchi.com'), `${relative}: unconfigured custom domain`);
  }
  const analyticsId = process.env.PUBLIC_UMAMI_WEBSITE_ID?.trim();
  const analyticsEnabled = analyticsId && ['https://kaitakeuchi.com', 'https://www.kaitakeuchi.com'].includes(new URL(origin).origin) &&
    !html.includes('name="robots" content="noindex"');
  assert.equal(meta('umami-website-id'), analyticsEnabled ? analyticsId : undefined, `${relative}: analytics activation mismatch`);
  for (const img of html.matchAll(/<img\b[^>]*>/g)) {
    assert(/alt="[^"]+"/.test(img[0]), `${relative}: image needs meaningful alt text`);
    assert(/width="\d+"/.test(img[0]) && /height="\d+"/.test(img[0]), `${relative}: image dimensions missing`);
  }
  for (const anchor of html.matchAll(/<a\s[^>]*>/g)) {
    const attribute = name => anchor[0].match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
    const href = attribute('href')?.replaceAll('&amp;', '&');
    if (!href) continue;
    const destination = new URL(href, url);
    const external = /^https?:$/.test(destination.protocol) && destination.origin !== url.origin;
    if (external) {
      assert.equal(attribute('target'), '_blank', `${relative}: external link must open a new tab: ${href}`);
      const rel = new Set((attribute('rel') || '').split(/\s+/));
      assert(rel.has('noopener') && rel.has('noreferrer'), `${relative}: missing external link protection: ${href}`);
    } else {
      assert.notEqual(attribute('target'), '_blank', `${relative}: internal navigation must stay in the current tab: ${href}`);
    }
  }
  if (process.env.SITE_URL && relative !== '404.html') {
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/);
    assert.equal(canonical?.[1], url.href, `${relative}: incorrect canonical URL`);
  } else if (!process.env.SITE_URL) {
    assert(!html.includes('rel="canonical"'), `${relative}: local build should omit canonical`);
  }
}

for (const file of files.filter(file => file.endsWith('.css'))) {
  const css = await readFile(file, 'utf8');
  const relative = path.relative(root, file).replaceAll(path.sep, '/');
  for (const match of css.matchAll(/url\(["']?([^\s)"']+)["']?\)/g)) {
    if (!match[1].startsWith('#')) await checkLink(match[1], relative, new URL(`${base}/${relative}`, origin));
  }
}

// Derive route expectations from the actual frontmatter, including newly added entries.
for (const collection of ['projects', 'work']) {
  for (const file of (await walk(path.resolve('src/content', collection))).filter(file => /\.mdx?$/.test(file))) {
    const source = await readFile(file, 'utf8');
    const slug = source.match(/^slug:\s*(.+)$/m)?.[1].trim();
    const published = /^draft:\s*false\s*$/m.test(source);
    const route = collection === 'projects' && slug === 'oahu-flow-lab' ? `${slug}/story` : slug;
    const caseDirectory = collection === 'projects' && slug === 'pathway' ? 'project-notes' : collection;
    const output = path.join(root, caseDirectory, route || '', 'index.html');
    assert.equal(files.includes(output), published, `${file}: draft route visibility mismatch`);
  }
}

assert(!files.includes(path.join(root, 'resume/index.html')), 'The résumé page is intentionally removed');
assert(files.every(file => !/Amgen.*\.pdf$/i.test(file)), 'An application PDF must not be published');
const listing = await readFile(path.join(root, 'projects/index.html'), 'utf8');
// This project has two summary cards and no other public content.
const previewOnly = 'patient-access-orchestration';
const previewSource = await readFile(`src/content/projects/${previewOnly}.mdx`, 'utf8');
assert(/^draft: true$/m.test(previewSource) && previewSource.trim().endsWith('\n---'), 'Keep the overview free of case-study content');
assert(!/^(?:caseStudy|liveDemo|github|image|tags|demoVideo):/m.test(previewSource), 'Keep the overview free of links and attachments');
for (const file of files) {
  const name = path.relative(root, file);
  assert(!name.includes(previewOnly) && !name.includes('patient-access-workflow'), `Unexpected overview artifact: ${name}`);
  if (!/\.(?:html|css|m?js|json|xml|txt|svg|vtt|map)$/i.test(name)) continue;
  const output = await readFile(file, 'utf8');
  assert(!/(?:projects|project-notes)\/patient-access-orchestration|patient-access-orchestration\.|patient-access-workflow|patient-access-ai|workflow-overview-/i.test(output), `Private project reference in ${name}`);
  if (!name.endsWith('.html')) continue;
  const cards = output.match(/<article\b[^>]*data-project="patient-access-orchestration"[^>]*>[\s\S]*?<\/article>/g) ?? [];
  const allowOverview = name === 'index.html' || name === 'projects/index.html';
  assert.equal(cards.length, allowOverview ? 1 : 0, `Unexpected overview visibility in ${name}`);
  if (allowOverview) {
    assert(cards[0].includes('patient-preview') && cards[0].includes('project-summary'), 'Missing overview illustration or summary');
    assert(!/<(?:a|button|img|video|iframe)\b|project-(?:actions|status|detail)|visual-architecture|data-visual-tabs|class="tags"/i.test(cards[0]), 'The overview must contain only the illustration, title and summary');
  } else {
    assert(!output.includes('Patient Access Orchestration'), `Unexpected overview in ${name}`);
  }
}

const professionalStart = listing.indexOf('id="professional"');
const personalStart = listing.indexOf('id="personal"');
assert(professionalStart >= 0 && personalStart > professionalStart, 'Project category sections are missing or out of order');
for (const [category, slugs] of Object.entries({professional: ['patient-access-orchestration', 'ai-evaluation-governance-lab', 'pathway'], personal: ['oahu-flow-lab', 'table-for-one', 'what-i-made', 'interlude', 'next-chapter']})) {
  const section = category === 'professional' ? listing.slice(professionalStart, personalStart) : listing.slice(personalStart);
  let previousCard = -1;
  for (const slug of slugs) {
    assert.equal(listing.split(`data-project="${slug}"`).length - 1, 1, `${slug}: expected exactly one listing card`);
    assert(section.includes(`data-project="${slug}" data-category="${category}"`), `${slug}: wrong category`);
    const cardPosition = section.indexOf(`data-project="${slug}"`);
    assert(cardPosition > previousCard, `${slug}: incorrect project order`);
    previousCard = cardPosition;
    if (slug === previewOnly) continue;
    const route = slug === 'oahu-flow-lab' ? `${slug}/story` : slug;
    const detail = await readFile(path.join(root, slug === 'pathway' ? 'project-notes' : 'projects', route, 'index.html'), 'utf8');
    assert(detail.includes('class="architecture-flow"') && detail.includes('class="technology-stack"'), `${slug}: missing architecture or stack`);
    assert(detail.includes('Decisions and design lessons') && detail.includes('Current state and next step'), `${slug}: missing decisions or status`);
    assert(!/Reflection in progress|Case study forthcoming|Project preview forthcoming/.test(detail), `${slug}: placeholder narrative`);
    if (slug === 'oahu-flow-lab') {
      assert(detail.includes(`href="${base}/${simulatorFolder}"`) && detail.includes('Open simulator'), 'Portfolio story must link to the simulator');
    }
    if (['interlude', 'table-for-one'].includes(slug)) {
      assert(!detail.includes('aria-label="Explore this project"'), `${slug}: unverified public project action`);
    }
  }
}
const pathwayFallback = await readFile(path.join(root, 'projects/pathway/index.html'), 'utf8');
const pathwayDemo = `${base}/projects/pathway/`;
const pathwayNotes = `${base}/project-notes/pathway/`;
const pathwayCard = listing.match(/<article\b[^>]*data-project="pathway"[^>]*>[\s\S]*?<\/article>/)?.[0];
const pathwayStory = await readFile(path.join(root, 'project-notes/pathway/index.html'), 'utf8');
const instructor = await readFile(path.join(root, courseFolder, 'instructor/index.html'), 'utf8');
const novaos = await readFile(path.join(root, 'novartis-case-study/index.html'), 'utf8');
const linksTo = (html, href) => html?.match(/<a\s[^>]*>/g)?.some(anchor => anchor.includes(`href="${href}"`));
assert(linksTo(pathwayCard, pathwayNotes) && linksTo(pathwayCard, pathwayDemo), 'Pathway needs separate case study and demo links');
assert(linksTo(pathwayStory, pathwayDemo), 'The Pathway case study must open the live app');
assert(linksTo(novaos, pathwayDemo), 'The NovaOS project section must open the live app');
assert(linksTo(instructor, 'https://kaitakeuchi.com/projects/pathway/'), 'The instructor page must use the public Pathway URL');
assert(pathwayFallback.includes('data-pathway-app-fallback'), 'Pathway requires a Pages fallback for its edge-served app');
assert(linksTo(pathwayFallback, pathwayNotes) && !linksTo(pathwayFallback, pathwayDemo), 'The fallback must offer a case study without looping back to itself');
assert(!pathwayFallback.includes('<iframe'), 'Pathway is served directly, not embedded');
console.log(`Verified ${pages.length} pages and ${checked} local asset/link targets at ${base || '/'}. Metadata, images, drafts, and résumé removal passed.`);
