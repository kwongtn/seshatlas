// Accessibility of the M3 screens (WCAG 2.2 AA): axe with no serious or critical violation in
// English and Chinese, light and dark; no sideways scrolling on a phone.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { readingFor, seedPeople, seedStatsReadings } from '../harness/m3.js';

async function seed(diary: Diary) {
  const { alex, clara } = await seedPeople(diary);
  await diary.send('POST', `/api/entities/${alex.id}/stories`, {
    date: '2026-09-12',
    text: 'Offered a transfer to the Singapore team; undecided.',
    tags: ['career'],
  });
  const { reading } = await diary.createReading(readingFor(alex, clara));
  await seedStatsReadings(diary);
  const trashed = await diary.send<{ id: string }>('POST', '/api/entities', {
    type: 'pet',
    name: 'Old Biscuit',
  });
  await diary.send('DELETE', `/api/entities/${trashed.id}`);
  return { alex, clara, reading: reading.id };
}

const screens = (s: Awaited<ReturnType<typeof seed>>): [string, string][] => [
  ['people', '/entities'],
  ['people trash', '/entities?deleted=only'],
  ['new person', '/entities/new'],
  ['person', `/entities/${s.alex.id}`],
  ['client without consent', `/entities/${s.clara.id}`],
  ['edit person', `/entities/${s.alex.id}/edit`],
  ['statistics', '/stats'],
  ['reading with people and sky', `/readings/${s.reading}`],
  ['export refused by consent', `/readings/${s.reading}/export`],
  ['new reading', '/readings/new'],
  ['settings', '/settings'],
];

async function serious(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help} -> ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(' | ')}`,
    );
}

async function settled(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('.sk')).toHaveCount(0);
}

for (const locale of ['en', 'zh-CN'] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`M3 screens pass axe (${locale}, ${scheme})`, async ({ page, diary }) => {
      test.setTimeout(120_000);
      const s = await seed(diary);
      await diary.updateSettings({ ui_locale: locale });
      await page.emulateMedia({ colorScheme: scheme });
      await openApp(page);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      for (const [name, path] of screens(s)) {
        await page.goto(path);
        await settled(page);
        expect.soft(await serious(page), `${name} (${path})`).toEqual([]);
      }
    });
  }
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('M3 screens fit without sideways scrolling', async ({ page, diary }) => {
    test.setTimeout(90_000);
    const s = await seed(diary);
    await openApp(page);
    for (const [name, path] of screens(s)) {
      await page.goto(path);
      await settled(page);
      expect
        .soft(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
          `${name}: no sideways scrolling`,
        )
        .toBe(true);
    }
  });
});
