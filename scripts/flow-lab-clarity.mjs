import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

// These static documents bypass SiteLayout. Reuse the portfolio story's built
// consent UI and hashed analytics module, with only the Clarity configuration.
// Mask saved names and dynamically rendered station labels as well as form fields.
const appPages = {
  'index.html': ['road-search-form', 'toast'],
  'stations.html': ['station-search'],
  'transit.html': [
    'plan', 'options', 'insights', 'labels', 'diagram', 'onboard', 'status', 'after-title',
    'saved-view', 'station-list', 'rail-map', 'rail-toast', 'rail-service-content',
    'rail-service-results-content', 'station-bus-content', 'model-warnings', 'operation-summary',
  ],
  'town-hall.html': ['town-chat', 'town-notes'],
  'case-study.html': [],
};

export default {
  name: 'flow-lab-clarity',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const app = new URL('projects/oahu-flow-lab/', dir);
      const story = await readFile(new URL('story/index.html', app), 'utf8');
      const config = story.match(/<meta name="clarity-project-id" content="[a-z0-9]+">/i)?.[0];
      if (!config) return; // Unconfigured builds and preview hosts stay free of trackers.
      const boot = story.match(/<script type="module" src="[^"]*\/Analytics\.[^"]+\.js"><\/script>/)?.[0];
      const prompt = story.match(/<aside [^>]*data-recording-prompt[^>]*>[\s\S]*?<\/aside>/)?.[0];
      const privacy = prompt?.match(/href="([^"]*\/privacy\/)"/)?.[1];
      assert(boot && prompt && privacy, 'Missing portfolio consent module or prompt');
      const styles = await readFile(new URL('../src/styles/flow-lab-consent.css', import.meta.url), 'utf8');
      const link = `<a href="${privacy}" class="flow-privacy">Privacy &amp; analytics</a>`;

      for (const [page, masks] of Object.entries(appPages)) {
        const file = new URL(page, app);
        let html = await readFile(file, 'utf8');
        for (const id of masks) {
          assert(html.includes(`id="${id}"`), `${page}: missing privacy mask target ${id}`);
          html = html.replace(`id="${id}"`, `id="${id}" data-clarity-mask="true"`);
        }
        html = html
          .replace('</head>', `${config}${boot}<style>${styles}</style></head>`)
          .replace('id="main"', 'id="main" tabindex="-1"')
          .replace('</footer>', link + '</footer>')
          .replace('</body>', prompt + '</body>');
        await writeFile(file, html);
      }
    },
  },
};
