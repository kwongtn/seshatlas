// M8.2 App help (tier U): the (i) of the app's own terms in a real browser, over every main route with data behind it.
// The density budget of the plan (3.3, ADR-0080): at most 8 (i) per route at 1280 px and 6 at 390 px, counted in the page
// (visible or not). Every placed (i) opens with its text; axe is clean on the busiest screens with one open.
// With the mode OFF nothing is drawn or fetched: that is m80-beginner-hint.spec.ts, which keeps passing.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { horseshoeBody } from '../harness/data.js';
import { seedPeople, seedStatsReadings } from '../harness/m3.js';
import { serious } from '../harness/m5.js';
import { E2E_ASSETS } from '../harness/paths.js';
import { animationsDone } from '../harness/ui.js';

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
  const { alex, clara } = await seedPeople(diary);
  await seedStatsReadings(diary);
  return { reading: reading.id, alex: alex.id, clara: clara.id };
}

/** Every main route that has an (i), by name. Grows with each group of screens. */
type Route = [name: string, path: string, act?: (page: Page) => Promise<void>];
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
  ['statistics', '/stats'],
  ['person', `/entities/${s.alex}`],
  ['people', '/entities'],
];

const BUDGET = { 1280: 8, 390: 6 } as const;

async function open(page: Page, [, route, act]: Route) {
  await openApp(page, route);
  await page.waitForLoadState('networkidle');
  await act?.(page);
}

/** Opens the collapsed step or disclosure that holds a hidden (i), so that it can be pressed like a person would. */
async function reveal(button: Locator) {
  const toggle = await button.evaluate((el) => {
    const id = el.closest('[hidden][id]')?.id;
    return id ? `[aria-controls="${id}"]` : null;
  });
  if (toggle) await button.page().locator(toggle).first().click();
}

const termsOn = (page: Page) =>
  page
    .locator('[data-hint]')
    .evaluateAll((all) => all.map((el) => el.getAttribute('data-hint') as string));

test.describe('app help on every main route', () => {
  test('stays within the density budget, wide and narrow', async ({ page, diary }, testInfo) => {
    const s = await seed(diary);
    await diary.updateSettings({ beginner_mode: true });
    const table: string[] = [];
    for (const width of [1280, 390] as const) {
      await page.setViewportSize({ width, height: 900 });
      const over: string[] = [];
      for (const r of routes(s)) {
        const name = r[0];
        await open(page, r);
        const terms = await termsOn(page);
        // M82_SHOTS=<dir>: a picture of every route for a person to look at (nothing is committed).
        if (process.env.M82_SHOTS)
          await page.screenshot({
            path: join(process.env.M82_SHOTS, `${width}-${name.replace(/\W+/g, '-')}.png`),
            fullPage: true,
          });
        table.push(`${width} | ${name} | ${terms.length} | ${terms.join(', ')}`);
        expect(new Set(terms).size, `${name}: a term shows once per screen`).toBe(terms.length);
        if (terms.length > BUDGET[width])
          over.push(`${name}: ${terms.length} (${terms.join(', ')})`);
      }
      expect(over, `routes over ${BUDGET[width]} (i) at ${width}px`).toEqual([]);
    }
    await testInfo.attach('placements', { body: table.join('\n'), contentType: 'text/plain' });
    if (process.env.M82_TABLE) console.log(table.join('\n'));
  });

  test('every (i) opens with its text, and Esc closes it', async ({ page, diary }) => {
    const s = await seed(diary);
    await diary.updateSettings({ beginner_mode: true });
    for (const r of routes(s)) {
      const name = r[0];
      await open(page, r);
      for (const term of await termsOn(page)) {
        const button = page.locator(`[data-hint="${term}"]`).first();
        await reveal(button);
        await expect(button, `${name}: ${term} is on the screen`).toBeVisible();
        await button.scrollIntoViewIfNeeded();
        await button.click();
        const pop = page.locator(`#${await button.getAttribute('aria-controls')}`);
        await expect(pop, `${name}: ${term} opens`).toBeVisible();
        expect((await pop.textContent())?.length ?? 0, `${name}: ${term} has text`).toBeGreaterThan(
          40,
        );
        await page.keyboard.press('Escape');
        await expect(pop, `${name}: ${term} closes`).toBeHidden();
      }
    }
  });

  test('axe is clean on the busiest screens with an (i) open', async ({ page, diary }) => {
    const s = await seed(diary);
    await diary.updateSettings({ beginner_mode: true });
    for (const r of routes(s).filter(([n]) => n === 'reading' || n === 'deck' || n === 'export')) {
      const name = r[0];
      await open(page, r);
      const button = page.locator('[data-hint]').first();
      await button.click();
      await expect(page.locator('[popover]:popover-open[data-placed]')).toHaveCount(1);
      await animationsDone(page);
      expect.soft(await serious(page), `${name} with an (i) open`).toEqual([]);
    }
  });
});
