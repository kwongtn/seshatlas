// Accessibility of the M5 screens (WCAG 2.2 AA): axe with no serious or critical violation in English and Chinese
// on the wizard of every method, the I Ching entry, the reading pages, the Library's methods and the composer;
// the I Ching entry works with the keyboard alone; no sideways scrolling on a phone.
// M5_SHOTS=<dir> additionally walks the same screens at 1280 and 390 px and saves screenshots for a human to look
// at (nothing is committed).
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp, type ReadingDetail, test } from '../fixtures.js';
import {
  fitsWidth,
  GRAND_TABLEAU,
  ichingBody,
  lenormandBody,
  playingBody,
  runesBody,
  serious,
  settled,
  shotsDir,
} from '../harness/m5.js';
import { savedReadingId, setPersonal } from '../harness/ui.js';

const CAST = [7, 8, 9, 6, 7, 8];
const KEY_MS = 150;
async function seed(diary: Diary) {
  const box = await diary.createReading(
    lenormandBody(3, 'lenormand-box-9', [1, 2, 3, 4, 28, 6, 7, 8, 9], {}, 28),
  );
  // Later than the box, so a new Lenormand reading starts from the Grand Tableau (decision 5).
  const tableau = await diary.createReading(
    lenormandBody(
      9,
      'grand-tableau-9x4',
      GRAND_TABLEAU,
      { occurred_at: '2026-11-02T09:00:00+08:00' },
      28,
    ),
  );
  const playing = await diary.createReading(playingBody());
  const runes = await diary.createReading(runesBody());
  const iching = await diary.createReading(ichingBody(CAST, { note: undefined }));
  return {
    box: box.reading.id,
    tableau: tableau.reading.id,
    playing: playing.reading.id,
    runes: runes.reading.id,
    iching: iching.reading.id,
  };
}

const screens = (s: Awaited<ReturnType<typeof seed>>): [string, string][] => [
  ['reading lenormand box', `/readings/${s.box}`],
  ['reading grand tableau', `/readings/${s.tableau}`],
  ['reading playing cards', `/readings/${s.playing}`],
  ['reading runes', `/readings/${s.runes}`],
  ['reading iching', `/readings/${s.iching}`],
  ['export lenormand', `/readings/${s.tableau}/export`],
  ['export iching', `/readings/${s.iching}/export`],
  ['library methods', '/library?tab=methods'],
  ['library hexagrams', '/library/methods/iching'],
];

/** The wizard in a method, filled a little the way a person would (the chooser has the focus on arrival). */
const wizards: [string, (page: Page) => Promise<void>][] = [
  [
    'wizard lenormand grand tableau',
    async (page) => {
      for (const q of ['1', '2', '28']) {
        await page.keyboard.type(q);
        await page.keyboard.press('Enter');
      }
    },
  ],
  [
    'wizard playing cards',
    async (page) => {
      for (const q of ['7h', 'qs']) {
        await page.keyboard.type(q);
        await page.keyboard.press('Enter');
      }
    },
  ],
  [
    'wizard runes',
    async (page) => {
      for (const q of ['fehu', 'gebo']) {
        await page.keyboard.type(q);
        await page.keyboard.press('Shift+Enter'); // gebo cannot be reversed: the note says why
      }
    },
  ],
  ['wizard iching', async (page) => castSix(page, '78')],
  ['wizard iching complete', async (page) => castSix(page, '786976')],
];
const METHOD_OF: Record<string, string> = {
  'wizard lenormand grand tableau': 'lenormand',
  'wizard playing cards': 'playing-cards',
  'wizard runes': 'runes',
  'wizard iching': 'iching',
  'wizard iching complete': 'iching',
};

/** Choose the technique and type the first lines (6-9 set a line and move up). */
async function castSix(page: Page, keys: string) {
  await page.locator('input[name^="tech-"]').first().locator('..').click();
  await page.locator('input[name^="line-"]').first().focus();
  await page.keyboard.type(keys);
}

async function openWizard(page: Page, name: string) {
  // The wizard keeps a draft per device: drop the last one, so this method starts clean.
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.includes('draft:')) localStorage.removeItem(k);
  });
  await setPersonal(page, 'recent:method', JSON.stringify(METHOD_OF[name]));
  await page.goto('/readings/new');
  await settled(page);
  if (METHOD_OF[name] !== 'iching')
    await expect(page.getByRole('combobox', { name: /./ }).first()).toBeAttached();
}

for (const locale of ['en', 'zh-CN'] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`M5 screens pass axe (${locale}, ${scheme})`, async ({ page, diary }) => {
      test.setTimeout(150_000);
      const s = await seed(diary);
      await diary.updateSettings({ ui_locale: locale });
      await page.emulateMedia({ colorScheme: scheme });
      await openApp(page);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      for (const [name, fill] of wizards) {
        await openWizard(page, name);
        await fill(page);
        expect.soft(await serious(page), name).toEqual([]);
      }
      for (const [name, path] of screens(s)) {
        await page.goto(path);
        await settled(page);
        expect.soft(await serious(page), `${name} (${path})`).toEqual([]);
      }
    });
  }
}

test('a query that matches no card leaves no empty listbox behind (was a critical axe finding)', async ({
  page,
  diary,
}) => {
  await seed(diary);
  await openApp(page);
  for (const [name] of wizards.slice(0, 3)) {
    await openWizard(page, name);
    await page.keyboard.type('zzzzqq');
    await expect(page.getByText(/zzzzqq/).first()).toBeVisible(); // "No card matches": still said, to everyone
    await expect(page.getByRole('listbox')).toHaveCount(0);
    expect(await serious(page), name).toEqual([]);
  }
});

test('the I Ching entry works with the keyboard alone', async ({ page, diary }) => {
  test.setTimeout(90_000);
  await openApp(page);
  await setPersonal(page, 'recent:method', JSON.stringify('iching'));
  await page.goto('/readings/new');
  await settled(page);
  const keys = page.keyboard;
  const tabTo = async (target: Locator) => {
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate((el) => el === document.activeElement)) return;
      await keys.press('Tab', { delay: KEY_MS });
    }
    throw new Error('Tab never reached the target');
  };

  // The question, then the technique: Tab reaches the group, the arrow keys move inside it, Space chooses.
  await tabTo(page.getByLabel('The question you asked'));
  await keys.type('Should I wait?');
  await tabTo(page.locator('input[name^="tech-"]').first());
  await keys.press('ArrowRight'); // Yarrow stalks
  await keys.press('ArrowLeft'); // back to Three coins
  await keys.press('Space');
  await expect(page.getByRole('radio', { name: /Three coins/ })).toBeChecked();
  // Tab goes on to the typed entry (its (i), the box, the "Set the lines" button on its right), then to line 1 (the group's
  // first value, nothing is chosen yet); 6-9 set a line and move up.
  await keys.press('Tab', { delay: KEY_MS });
  await expect(page.getByRole('button', { name: 'How to type your cast' })).toBeFocused();
  await keys.press('Tab', { delay: KEY_MS });
  await expect(page.getByRole('textbox', { name: 'Your cast' })).toBeFocused();
  await keys.press('Tab', { delay: KEY_MS });
  await expect(page.getByRole('button', { name: 'Set the lines' })).toBeFocused();
  await keys.press('Tab', { delay: KEY_MS });
  await expect(
    page
      .getByRole('group', { name: /^Line 1/ })
      .getByRole('radio')
      .first(),
  ).toBeFocused();
  await expect(page.locator('input[name^="line-"]:checked')).toHaveCount(0);
  await keys.type('78', { delay: KEY_MS });
  await expect(
    page
      .getByRole('group', { name: /^Line 3/ })
      .getByRole('radio')
      .first(),
  ).toBeFocused();
  // Arrow keys choose within a line as in any radio group; then back to the digits.
  await keys.press('ArrowRight'); // Line 3: Old yang -> next value
  await keys.press('ArrowLeft');
  await keys.type('9', { delay: KEY_MS });
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await keys.type('676', { delay: KEY_MS });
  await expect(page.getByText('All six lines are set.').first()).toBeVisible();

  // Save is a button in the tab order and Enter works it; it was disabled until now.
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await tabTo(save);
  await keys.press('Enter');
  const id = await savedReadingId(page);
  const { reading } = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  const cast = reading.cast as { technique: string; lines: number[] };
  expect(cast.technique).toBe('three-coin');
  expect(cast.lines).toEqual([7, 8, 9, 6, 7, 6]);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('M5 screens fit without sideways scrolling', async ({ page, diary }) => {
    test.setTimeout(120_000);
    const s = await seed(diary);
    await openApp(page);
    for (const [name, fill] of wizards) {
      await openWizard(page, name);
      await fill(page);
      expect.soft(await fitsWidth(page), `${name}: no sideways scrolling`).toBe(true);
    }
    for (const [name, path] of screens(s)) {
      await page.goto(path);
      await settled(page);
      expect.soft(await fitsWidth(page), `${name}: no sideways scrolling`).toBe(true);
    }
  });
});

// Screenshots for a human review (not a test of anything else): M5_SHOTS=/some/dir.
test.describe('screenshots', () => {
  test.skip(!process.env.M5_SHOTS, 'set M5_SHOTS=<dir> to write screenshots');
  for (const [width, height, locale, scheme] of [
    [1280, 900, 'en', 'light'],
    [390, 844, 'en', 'light'],
    [390, 844, 'zh-CN', 'dark'],
  ] as const) {
    test(`screenshots ${width} ${locale} ${scheme}`, async ({ page, diary }) => {
      test.setTimeout(150_000);
      const dir = shotsDir(`${width}-${locale}-${scheme}`) as string;
      const file = (name: string) => join(dir, `${name.replaceAll(' ', '-')}.png`);
      await page.setViewportSize({ width, height });
      const s = await seed(diary);
      await diary.updateSettings({ ui_locale: locale });
      await page.emulateMedia({ colorScheme: scheme });
      await openApp(page);
      for (const [name, fill] of wizards) {
        await openWizard(page, name);
        await fill(page);
        await page.screenshot({ path: file(name), fullPage: true });
      }
      for (const [name, path] of screens(s)) {
        await page.goto(path);
        await settled(page);
        await page.screenshot({ path: file(name), fullPage: true });
      }
    });
  }
});
