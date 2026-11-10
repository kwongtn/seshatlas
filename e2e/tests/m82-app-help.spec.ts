// M8.2 App help (tier U): the (i) of the app's own terms in a real browser, over every main route with data behind it.
// The density budget of the plan (3.3, ADR-0080): at most 8 (i) per route at 1280 px and 6 at 390 px, counted in the page
// (visible or not). Every placed (i) opens with its text; axe is clean on the busiest screens with one open.
// With the mode OFF nothing is drawn or fetched: that is m80-beginner-hint.spec.ts, which keeps passing.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Diary, expect, test } from '../fixtures.js';
import { horseshoeBody } from '../harness/data.js';
import { seedPeople, seedStatsReadings } from '../harness/m3.js';
import { checkAxe, checkBudget, checkOpens, type Route } from '../harness/m82.js';
import { E2E_ASSETS } from '../harness/paths.js';

const REPLY = (summary: string) =>
  `Text.\n\n\`\`\`json\n{ "seshatlas_trailer": 1, "summary": "${summary}", "predictions": [{ "text": "News.", "check_in_after_days": 2 }] }\n\`\`\``;

interface Seeded {
  reading: string;
  alex: string;
  clara: string;
}

/** One reading with a photo, two pasted replies (each with a prediction) and a trashed twin. */
async function seed(diary: Diary): Promise<Seeded> {
  const { reading } = await diary.createReading(horseshoeBody({ tags: ['work'] }));
  await diary.upload(reading.id, {
    name: 'spread.jpg',
    mimeType: 'image/jpeg',
    buffer: readFileSync(join(E2E_ASSETS, 'photo-with-gps.jpg')),
  });
  for (const model of ['model-a', 'model-b'])
    await diary.send('POST', `/api/readings/${reading.id}/interpretations`, {
      channel: 'paste',
      author: { provider: 'local', model },
      body_markdown: REPLY(`Summary from ${model}`),
    });
  await diary.send('POST', `/api/readings/${reading.id}/exports`, {
    destination: 'clipboard',
    format: 'markdown',
    redaction_profile: 'none',
  });
  const trashed = await diary.createReading(horseshoeBody({ question: 'Trashed' }));
  await diary.send('DELETE', `/api/readings/${trashed.reading.id}`);
  await diary.updateSettings({
    saved_filters: [{ name: 'Work readings', filter: { tags: ['work'] } }],
  });
  const { alex, clara } = await seedPeople(diary);
  await seedStatsReadings(diary);
  return { reading: reading.id, alex: alex.id, clara: clara.id };
}

/** Every main route that has an (i), by name. Grows with each group of screens. */
const routes = (s: Seeded): Route[] => [
  ['new reading', '/readings/new'],
  [
    'edit reading',
    `/readings/${s.reading}/edit`,
    // The orientation control shows for the card in focus: choose the second placed card (RWS flips, it has no dial).
    async (page) => {
      await page.locator('.placed-btn').nth(1).click();
      await expect(page.getByRole('button', { name: /^Reversed: / })).toBeVisible();
    },
  ],
  ['reading', `/readings/${s.reading}`],
  ['home', '/'],
  ['timeline', '/timeline'],
  ['search', '/search?q=lighthouse'],
  ['about', '/about'],
  ['library', '/library'],
  ['library methods', '/library?tab=methods'],
  [
    'card',
    `/cards/${encodeURIComponent('tarot:major:18')}?deck=${encodeURIComponent('rws-1909@1.0.0')}`,
  ],
  ['deck', `/library/decks/${encodeURIComponent('rws-1909@1.0.0')}`],
  ['spread', `/library/spreads/${encodeURIComponent('horseshoe-7@1.0.0')}`],
  ['export', `/readings/${s.reading}/export`],
  ['paste', `/readings/${s.reading}/paste`],
  ['open loops', '/loops'],
  ['settings', '/settings'],
  ['packs', '/settings/packs'],
  ['trash', '/settings/trash'],
  ['statistics', '/stats'],
  ['person', `/entities/${s.alex}`],
  ['people', '/entities'],
  // The learners' section (M8.5 L8a, ADR-0099): the shell and the three labs carry the lab words as app terms.
  ['learn', '/learn'],
  ['learn western', '/learn/western'],
  ['learn ziwei', '/learn/ziwei'],
  ['learn bazi', '/learn/bazi'],
];

test.describe('app help on every main route', () => {
  test('stays within the density budget, wide and narrow', async ({ page, diary }, testInfo) => {
    const s = await seed(diary);
    await diary.updateSettings({ beginner_mode: true });
    await checkBudget(page, routes(s), testInfo);
  });

  test('every (i) opens with its text, and Esc closes it', async ({ page, diary }) => {
    const s = await seed(diary);
    await diary.updateSettings({ beginner_mode: true });
    await checkOpens(page, routes(s));
  });

  for (const locale of ['zh-CN', 'zh-TW'] as const) {
    test(`every (i) reads in ${locale}`, async ({ page, diary }) => {
      const s = await seed(diary);
      await diary.updateSettings({ beginner_mode: true, ui_locale: locale });
      const wanted = ['reading', 'export', 'settings', 'statistics', 'deck', 'person'];
      await checkOpens(
        page,
        routes(s).filter(([n]) => wanted.includes(n)),
        { text: /[\u4e00-\u9fff]/ },
      );
    });
  }

  test('axe is clean on the busiest screens with an (i) open', async ({ page, diary }) => {
    const s = await seed(diary);
    await diary.updateSettings({ beginner_mode: true });
    await checkAxe(page, routes(s), ['reading', 'deck', 'export']);
  });
});
