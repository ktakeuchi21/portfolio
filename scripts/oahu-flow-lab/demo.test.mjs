import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const root = new URL('../../public/projects/oahu-flow-lab/', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const pages = [
  'index.html',
  'transit.html',
  'stations.html',
  'town-hall.html',
  'case-study.html',
];
const js = read('flow-guide.js');
const video = readFileSync(new URL('demo/oahu-flow-lab.mp4', root));

test('Each Flow Lab page offers the same on-demand demo and the complete navigation', () => {
  for (const file of pages) {
    const html = read(file);
    const header = html.match(/<header class="site-header">([\s\S]+?)<\/header>/)?.[1];
    assert.ok(header, file);
    assert.equal(header.match(/class="demo-trigger"/g)?.length, 1, file);
    assert.equal(header.match(/aria-current="page"/g)?.length, 1, file);
    assert.match(header, /aria-controls="flow-demo"/, file);
    assert.equal((header.match(/<nav [\s\S]*?<\/nav>/)[0].match(/<a /g)||[]).length,5);
    assert.doesNotMatch(header,/Simulations|Island explorer|Transit designer/i);
    assert.ok(header.indexOf('Oʻahu today') < header.indexOf('Design &amp; compare'));
    for (const url of ['./', 'transit.html#transit', ...pages.slice(2)]) {
      assert.ok(header.includes(`href="${url}"`), `${file} → ${url}`);
    }
    assert.match(html, /src="flow-guide.js\?v=/);
    assert.match(html, /href="flow-guide.css\?v=/);
    assert.doesNotMatch(html, /oahu-flow-lab\.mp4/, 'No initial movie download');
  }
  assert.match(read('index.html'), /id="play-walkthrough"/);
  assert.ok(statSync(new URL('demo/poster.jpg', root)).size > 1000);
});

test('Walkthrough has complete captions, a closing chime and matching chapters', () => {
  assert.equal(video.toString('ascii', 4, 8), 'ftyp');
  assert.ok(video.indexOf('moov') > 0 && video.indexOf('moov') < video.indexOf('mdat'));
  const header = video.subarray(0, video.indexOf('mdat'));
  assert.ok(header.includes('soun') && header.includes('mp4a'), 'The movie must include AAC narration');
  assert.match(js, /class="film-mute" aria-label="Mute narration"/);
  const mvhd = video.indexOf('mvhd');
  assert.ok(mvhd > 0);
  const v1 = video[mvhd + 4] === 1,
    base = mvhd + (v1 ? 24 : 16);
  const duration =
    (v1 ? Number(video.readBigUInt64BE(base + 4)) : video.readUInt32BE(base + 4)) / video.readUInt32BE(base);
  assert.ok(Math.abs(duration - 142) < 0.1);
  assert.ok(js.includes('const filmDuration = ' + duration + ';'));
  const cues = read('demo/english.vtt').trim().split(/\n\n+/);
  assert.equal(cues.shift(), 'WEBVTT');
  assert.match(cues.at(-4), /As the island’s population grows,$/);
  assert.match(cues.at(-3), /I hope we can make it easier$/);
  assert.match(cues.at(-2), /for everyone to get around Oʻahu[.]$/);
  assert.ok(cues.at(-1).endsWith('[Chime]'));
  let previous = 0;
  const seconds = (t) => t.split(':').reduce((a, b) => a * 60 + Number(b), 0);
  const times = cues.map((cue) => {
    const [range, ...copy] = cue.split('\n');
    const [start, end] = range.split(' --> ').map(seconds);
    assert.equal(start, previous);
    assert.ok(start < end && copy.join('').trim());
    previous = end;
    return start;
  });
  assert.ok(Math.abs(previous - duration) < 0.1);
  const chapters = read('demo/transcript.txt').trim().split(/\n\n+/);
  assert.equal(chapters.length, 6);
  assert.match(chapters[5], /This was a personal product exercise for me[.] Like so many people on the island, I grew up planning my day around traffic[.] And it feels like it’s only gotten worse[.]/);
  assert.match(chapters[2], /Assuming money and resources weren't an issue, and we had all the necessary government approvals and community support,/);
  for (const chapter of chapters) {
    const [title, ...copy] = chapter.split('\n');
    const [time, page] = title.split(/\s{2,}/);
    assert.ok(times.includes(seconds(time)), title);
    assert.ok(new RegExp(`\\[\\s*${seconds(time)},\\s*['"]${page}['"]`).test(js), title);
    assert.ok(copy.join('').trim());
  }
  assert.equal(
    chapters.map((section) => section.split('\n').slice(1).join(' ')).join(' '),
    cues.map((cue) => cue.split('\n').slice(1).join(' ')).join(' '),
  );
});

test('Every view in Design & compare has a named destination and a short usage hint', () => {
  const source = read('simulations.js'),
    links = Array.from(
      read('transit.html').matchAll(/<a data-section="[^"]+" data-scene="([^"]+)" href="([^"]+)"/g),
    );
  const hints = source.slice(
    source.indexOf('const viewHints='),
    source.indexOf('};', source.indexOf('const viewHints=')),
  );
  assert.ok(links.length >= 17);
  for (const [, id, url] of links) {
    assert.ok(new RegExp(`['"]?${id}['"]?\\s*:\\s*['"][^'"]{10}`).test(hints), id);
    const aliases = {growth:'#neighborhoods','fare-policies':'#fares','future-demand':'#growth'};
    assert.equal(url, aliases[id] || '#' + id);
  }
});
