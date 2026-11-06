// SPEC §8.1 / §16 M1: a practised person enters a 7-card reading with notes in under 60 seconds.
// The desktop run uses the keyboard only, paced like a person (60 wpm typing, 0.3 s per navigation
// key), so the measured time means something. The phone run uses touch at 390x844.
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp, type ReadingDetail, test } from '../fixtures.js';
import { HORSESHOE } from '../harness/data.js';
import { openStep, savedReadingId } from '../harness/ui.js';

const CHAR_MS = 200; // 60 words a minute
const KEY_MS = 300; // a navigation or command key, decided and pressed

/** A practised person: the horseshoe is their remembered default spread. */
async function horseshoeByDefault(diary: Diary) {
  await diary.updateSettings({ default_spread_id: 'horseshoe-7' });
}

/** Presses Tab until `target` has focus, as a person would (fails after 40). */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 40; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return i;
    await page.keyboard.press('Tab', { delay: KEY_MS });
  }
  throw new Error('Tab never reached the target');
}

test('a 7-card horseshoe with question and notes is entered by keyboard alone in under 60 seconds', async ({
  page,
  diary,
  browserName,
}, testInfo) => {
  test.skip(
    browserName === 'webkit',
    'Safari moves Tab between form fields only, unless "Press Tab to highlight each item" is on',
  );
  test.setTimeout(120_000);
  await horseshoeByDefault(diary);
  await openApp(page);
  const keys = page.keyboard;

  const started = Date.now();
  await keys.press('n', { delay: KEY_MS });
  const chooser = page.getByRole('combobox', { name: 'Card for Past (1 of 7)' });
  await expect(chooser, 'the chooser is ready for the first card').toBeFocused();
  for (const p of HORSESHOE) {
    await keys.type(p.query, { delay: CHAR_MS });
    await keys.press(p.reversed ? 'Shift+Enter' : 'Enter', { delay: KEY_MS });
  }
  await expect(page.getByRole('button', { name: 'Add a jumper' }).first()).toBeFocused();

  await tabTo(page, page.getByLabel('The question you asked'));
  await keys.type('Beta now or later?', { delay: CHAR_MS });
  const context = page.getByRole('button', { name: /^Notes, photos and time/ });
  await tabTo(page, context);
  await keys.press('Enter', { delay: KEY_MS });
  await tabTo(page, page.getByLabel(/^Notes/));
  await keys.type('After the stand-up.', { delay: CHAR_MS });
  await tabTo(page, page.getByRole('button', { name: 'Save', exact: true }));
  await keys.press('Enter', { delay: KEY_MS });
  await expect(page.getByText('Reading saved.', { exact: true })).toBeVisible();
  const seconds = (Date.now() - started) / 1000;

  testInfo.annotations.push({ type: 'entry time', description: `${seconds.toFixed(1)} s` });
  console.log(`7-card keyboard entry: ${seconds.toFixed(1)} s`);
  expect(seconds, 'paced like a person, with margin under the 60 s target').toBeLessThan(50);

  const id = await savedReadingId(page);
  const { placements, reading } = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(reading.question).toBe('Beta now or later?');
  expect(placements.map((p) => p.card_ref)).toEqual(HORSESHOE.map((p) => p.card));
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the wizard works by touch: tap cards in the grid, flip one, save', async ({
    page,
    diary,
  }) => {
    await horseshoeByDefault(diary);
    await openApp(page, '/readings/new');
    await page.getByLabel('The question you asked').tap();
    await page.getByLabel('The question you asked').fill('Phone: beta now or later?');
    await openStep(page, /^Cards/);
    // Tap through the grid by group: the person sees the cards and taps the ones they drew.
    const taps: [string, string][] = [
      ['Pentacles', 'Eight of Pentacles'],
      ['Swords', 'Two of Swords'],
      ['Major Arcana', 'The Moon'],
      ['Wands', 'Five of Wands'],
      ['Swords', 'Queen of Swords'],
      ['Major Arcana', 'Temperance'],
      ['Cups', 'Three of Cups'],
    ];
    for (const [group, card] of taps) {
      await page.getByRole('tab', { name: group }).tap();
      await page.getByRole('tabpanel').getByRole('button', { name: card, exact: true }).tap();
    }
    await expect(page.getByText('All 7 positions have a card.')).toBeVisible();
    await page.getByRole('button', { name: /^2 Present/ }).tap();
    await page.getByRole('button', { name: 'Reversed: Two of Swords' }).tap();
    for (const target of await page.getByRole('button').all()) {
      const box = await target.boundingBox();
      if (box && (await target.isVisible()) && box.width > 0)
        expect
          .soft(Math.max(box.width, box.height), `${await target.textContent()} is easy to tap`)
          .toBeGreaterThanOrEqual(24);
    }
    await page.getByRole('button', { name: 'Save', exact: true }).tap();
    await expect(page.getByText('Reading saved.', { exact: true })).toBeVisible();
    const id = await savedReadingId(page);
    const { placements } = await diary.get<ReadingDetail>(`/api/readings/${id}`);
    expect(placements.map((p) => [p.card_ref, p.orientation_key])).toEqual(
      HORSESHOE.map((p) => [p.card, p.reversed ? 'reversed' : 'upright']),
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'no sideways scrolling',
    ).toBe(true);
  });
});
