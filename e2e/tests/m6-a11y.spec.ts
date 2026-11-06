// Accessibility of the M6 screens (WCAG 2.2 AA): axe with no skipped rule on the entity chart section (every tab,
// the palace grid, a chart that cannot be had), Settings > Charts, the method packs list, the Library's flagged
// items and the annotation panel, in English, 简体中文 and 繁體中文, light and dark; the tabs and the as-of date work
// with the keyboard alone; on a phone nothing scrolls the page sideways and the wide tables scroll inside their own
// labelled region, with the cue. M6_SHOTS=<dir> also writes screenshots for a human to look at (nothing is committed).
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { zipDir } from '../harness/data.js';
import { fitsWidth, serious, settled } from '../harness/m5.js';
import { BORN, CHART, person, shotsDir } from '../harness/m6.js';
import { FIXTURES } from '../harness/paths.js';

const GRID_KEY = 'seshatlas.charts.ziwei.view';
const CARD = '/cards/rws-1909%2Fmajor-00';

async function seed(diary: Diary) {
  const mira = await person(diary, 'Mira Chart');
  const dana = await person(diary, 'Dana Dateonly', {
    birth: { ...BORN, datetime: '2000-08-16T00:00:00+08:00', time_known: 'date_only' },
  });
  await diary.send('PUT', '/api/annotations', {
    kind: 'card',
    pack_id: 'rws-1909',
    ref: 'major-00',
    name: '傻瓜',
    review: 'needs_review',
    review_note: 'Check this name',
  });
  const imported = await diary.importPack(zipDir(join(FIXTURES, 'packs/valid/iching-alt')));
  expect(imported.ok(), await imported.text()).toBe(true);
  return { mira: mira.id, dana: dana.id };
}

const charts = (page: Page) => page.locator('#birth-charts');
const tabs = (page: Page) => charts(page).getByRole('tab');

/** The entity page with the chart of the tab at `index` shown (and the palaces as a grid, or not). */
async function openChart(page: Page, id: string, index: number, grid = false) {
  await page.evaluate(
    ([key, view]) => localStorage.setItem(key as string, view as string),
    [GRID_KEY, grid ? 'grid' : 'table'],
  );
  await page.goto(`/entities/${id}`);
  await expect(tabs(page)).toHaveCount(3);
  await tabs(page).nth(index).click();
  await expect(charts(page).getByRole('tabpanel')).toBeVisible();
  // The tables (the phone's blocks, the reason) of this tab have arrived; the layout CSS hides the other one.
  await expect(
    charts(page)
      .locator(
        'table:visible, ul[aria-labelledby]:visible, [role="group"][aria-label], [role="note"]',
      )
      .first(),
  ).toBeVisible();
  await expect(charts(page).locator('.sk')).toHaveCount(0);
}

type Screen = [
  name: string,
  open: (page: Page, s: Awaited<ReturnType<typeof seed>>) => Promise<void>,
];
const screens: Screen[] = [
  ['entity 紫微斗数 table', (page, s) => openChart(page, s.mira, 0)],
  ['entity 紫微斗数 picture and table', (page, s) => openChart(page, s.mira, 0, true)],
  [
    'entity 八字',
    async (page, s) => {
      await openChart(page, s.mira, 1);
      // Both pictures are on the page (the pillars picture, and the sky ring with its table), not only the tables.
      await expect(charts(page).locator('figure [data-mark^="bazi.pillar."]')).toHaveCount(4);
      await expect(charts(page).locator('figure [data-mark^="bazi.sky.body."]')).toHaveCount(7);
    },
  ],
  [
    'entity 八字 pictures pinned (a pillar, a luck cycle, a body), right to left',
    async (page, s) => {
      await openChart(page, s.mira, 1);
      const [pillars, sky] = [
        charts(page).locator('figure').nth(0),
        charts(page).locator('figure').nth(1),
      ];
      await pillars.getByRole('radio', { name: /^[时時]日月年/ }).check();
      await pillars.locator('[data-mark="bazi.pillar.day"]').focus();
      await page.keyboard.press('Enter');
      await pillars.locator('[data-mark="bazi.dayun.2"]').focus();
      await page.keyboard.press('Enter');
      await sky.locator('[data-mark^="bazi.sky.body."]').first().focus();
      await page.keyboard.press('Enter');
      await expect(sky.locator('[data-mark][aria-pressed="true"]')).toHaveCount(1);
      await expect(pillars.locator('.lit').first()).toBeAttached();
    },
  ],
  ['entity western natal', (page, s) => openChart(page, s.mira, 2)],
  ['entity chart not shown (birth time unknown)', (page, s) => openChart(page, s.dana, 0)],
  [
    'settings charts',
    async (page) => {
      await page.goto('/settings#charts');
      await expect(page.locator('#charts')).toBeVisible();
    },
  ],
  [
    'settings method packs',
    async (page) => {
      await page.goto('/settings/packs');
      await expect(page.locator('#methods')).toBeVisible();
    },
  ],
  [
    'library flagged items',
    async (page) => {
      await page.goto('/library/review');
      await settled(page);
      await expect(page.getByRole('listitem').first()).toBeVisible();
    },
  ],
  [
    'entity 紫微斗数 picture pinned, 飞化 on',
    async (page, s) => {
      await openChart(page, s.mira, 0, true);
      const fig = charts(page).locator('figure');
      await expect(fig.locator('[data-mark]')).toHaveCount(12);
      await fig.locator('[data-mark]').first().focus();
      await page.keyboard.press('Enter');
      await fig.getByRole('checkbox', { name: /飞化|飛化/ }).check();
      await expect(fig.locator('[data-layer="flying"]')).toBeVisible();
    },
  ],
  [
    'annotation panel open',
    async (page) => {
      await page.goto(CARD);
      await settled(page);
      await page.locator('main button[aria-expanded][aria-controls$="-body"]').first().click();
      await expect(page.getByRole('textbox').first()).toBeVisible();
    },
  ],
];

const LOCALES = [
  ['en', 'en'],
  ['zh-CN', 'zh-CN'],
  ['zh-TW', 'zh-TW'],
] as const;

for (const [locale, lang] of LOCALES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`M6 screens pass axe (${locale}, ${scheme})`, async ({ page, diary }) => {
      test.setTimeout(240_000);
      const s = await seed(diary);
      await diary.updateSettings({ ui_locale: locale });
      await page.emulateMedia({ colorScheme: scheme });
      await openApp(page);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      for (const [name, open] of screens) {
        await open(page, s);
        expect.soft(await serious(page), `${name} (${locale}, ${scheme})`).toEqual([]);
      }
    });
  }
}

test('the 八字 tab draws the pillars and the sky at birth from the same numbers as its tables', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const mira = await person(diary, 'Mira Chart');
  await openApp(page, `/entities/${mira.id}`);
  await tabs(page).nth(1).click();
  await expect(charts(page).locator('[data-mark^="bazi.pillar."]')).toHaveCount(4);

  // The pillars picture: 庚辰 甲申 丙午 庚寅, the day pillar framed, one current 大运 with the word.
  const key = (k: string) => charts(page).locator(`[data-key="${k}"]`);
  for (const [i, ganzhi] of CHART.pillars.entries()) {
    const p = ['year', 'month', 'day', 'hour'][i];
    await expect(key(`bazi.pillar.${p}.stem.char`)).toHaveText(ganzhi.charAt(0));
    await expect(key(`bazi.pillar.${p}.branch.char`)).toHaveText(ganzhi.charAt(1));
  }
  await expect(key('bazi.pillar.day.frame')).toHaveAttribute('stroke-width', '3');
  await expect(charts(page).locator('[data-key$=".now"]')).toHaveText('current');
  await expect(charts(page).locator('[data-key^="bazi.element."][data-key$=".count"]')).toHaveCount(
    5,
  );

  // The sky at birth, south up: 午 above 子, 卯 left of 酉; the Sun is in the 申 sector, as the month pillar says.
  const at = async (c: string) =>
    (await key(`bazi.sky.branch.${c}.name`).boundingBox()) ?? { x: 0, y: 0 };
  const [top, bottom, left, right] = [
    await at('午'),
    await at('子'),
    await at('卯'),
    await at('酉'),
  ];
  expect(top.y).toBeLessThan(bottom.y);
  expect(left.x).toBeLessThan(right.x);
  await expect(charts(page).locator('[data-key$=".sector"][stroke-width="2.5"]')).toHaveCount(1);
  await expect(key('bazi.sky.branch.申.sector')).toHaveAttribute('stroke-width', '2.5');
  await expect(charts(page).getByText(/^Sun 143\.\d\d°, 申 month, between 立秋/)).toBeVisible();
  await expect(
    charts(page).getByRole('table', { name: /Positions in the sky at birth/ }),
  ).toBeVisible();
  expect(await fitsWidth(page)).toBe(true);
});

test('the chart tabs and the as-of date work with the keyboard alone', async ({ page, diary }) => {
  test.setTimeout(90_000);
  const mira = await person(diary, 'Mira Chart');
  await openApp(page, `/entities/${mira.id}`);
  const asOf = charts(page).getByLabel('Read as of', { exact: true });
  const today = charts(page).getByRole('button', { name: 'Today' });
  const keys = page.keyboard;
  await expect(charts(page).getByRole('table', { name: /the twelve palaces/ })).toBeVisible();

  // The date field takes typed digits; the order of year, month and day depends on the browser's locale, so try the usual ones.
  for (const digits of ['20240615', '15062024', '06152024']) {
    await asOf.evaluate((el) => el.blur());
    await asOf.focus();
    await keys.type(digits);
    if ((await asOf.inputValue()) === '2024-06-15') break;
  }
  await expect(asOf).toHaveValue('2024-06-15');
  // Every valid half-typed date is asked for; the server answers the last one after the aborted ones (slow when busy).
  await expect(
    charts(page).getByRole('table', { name: 'Periods read as of 2024-06-15' }),
  ).toBeVisible({ timeout: 30_000 });
  // Tab leads on to "Today" (the date field's own parts first), and Enter works it.
  for (let i = 0; i < 6 && !(await today.evaluate((el) => el === document.activeElement)); i++)
    await keys.press('Tab');
  await expect(today).toBeFocused();
  await keys.press('Enter');
  await expect(asOf).not.toHaveValue('2024-06-15');

  // The chart language (ADR-0058) is one tab stop between the date and the tabs: the checked radio.
  await keys.press('Tab');
  await expect(charts(page).getByRole('radio', { name: 'Same as interface' })).toBeFocused();

  // The tabs: one tab stop, arrows move and select, Home and End jump, the selected tab is the stop.
  await keys.press('Tab');
  await expect(tabs(page).first()).toBeFocused();
  await expect(tabs(page).first()).toHaveAttribute('aria-selected', 'true');
  await keys.press('ArrowRight');
  await expect(tabs(page).nth(1)).toBeFocused();
  await expect(tabs(page).nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(charts(page).getByRole('table', { name: /the four pillars/ })).toBeVisible();
  await keys.press('ArrowRight');
  await expect(tabs(page).nth(2)).toHaveAttribute('aria-selected', 'true');
  await expect(charts(page).getByRole('table', { name: 'Natal planets' })).toBeVisible();
  await keys.press('ArrowRight'); // wraps
  await expect(tabs(page).first()).toBeFocused();
  await keys.press('End');
  await expect(tabs(page).nth(2)).toBeFocused();
  await keys.press('Home');
  await expect(tabs(page).first()).toBeFocused();
  await expect(charts(page).locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
  // On to the panel, then the palace view switch and the tables, all by Tab.
  await keys.press('Tab');
  await expect(charts(page).getByRole('tabpanel')).toBeFocused();
  await keys.press('Tab');
  await expect(charts(page).getByRole('radio', { name: 'Table', exact: true })).toBeFocused();
  await keys.press('ArrowRight'); // radios: the arrow chooses
  await expect(charts(page).getByRole('radio', { name: 'Picture and table' })).toBeChecked();
  // The picture follows: its skip link first, then its own controls, then the one tab stop on the marks.
  await keys.press('Tab');
  await expect(charts(page).getByRole('link', { name: 'Skip to the table' })).toBeFocused();
  await keys.press('Enter');
  await expect(charts(page).locator('.twin')).toBeFocused();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const locale of ['en', 'zh-CN'] as const) {
    test(`the chart pages fit 390 px; wide tables scroll in their own region with the cue (${locale})`, async ({
      page,
      diary,
    }) => {
      test.setTimeout(150_000);
      const s = await seed(diary);
      await diary.updateSettings({ ui_locale: locale });
      await openApp(page);
      for (const [name, open] of screens) {
        await open(page, s);
        expect.soft(await fitsWidth(page), `${name}: no sideways scrolling of the page`).toBe(true);
      }

      // The palaces are blocks on a phone (the table, the grid and their switch are not offered), so there is no
      // sideways region to scroll; the three tabs and the touch targets all fit.
      await openChart(page, s.mira, 0, true);
      await expect(charts(page).locator('ul[aria-labelledby]:visible').first()).toBeVisible();
      await expect(charts(page).locator('table:visible')).toHaveCount(0); // 紫微斗数 has only blocks on a phone
      await expect(charts(page).locator('.view input[type="radio"]')).toHaveCount(2); // the picture switch is offered
      const list = charts(page).getByRole('tablist');
      const fits = await list.evaluate((el) => ({
        scrolls: el.scrollWidth > el.clientWidth,
        inside: [...el.querySelectorAll('[role="tab"]')].every((tab) => {
          const r = tab.getBoundingClientRect();
          return r.left >= 0 && r.right <= window.innerWidth;
        }),
      }));
      expect(fits, 'every tab is on screen without scrolling the strip').toEqual({
        scrolls: false,
        inside: true,
      });
      const [today, asOf] = locale === 'en' ? ['Today', 'Read as of'] : ['今天', '推算至'];
      for (const target of [
        charts(page).getByRole('tab').first(),
        charts(page).getByRole('button', { name: today, exact: true }),
        charts(page).getByLabel(asOf, { exact: true }),
      ]) {
        expect((await target.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      }
      // On a wider touch screen the grid switch is there and big enough too (pointer: coarse).
      await page.setViewportSize({ width: 700, height: 900 });
      const switchBox = await charts(page).locator('.seg label').first().boundingBox();
      expect(switchBox?.height).toBeGreaterThanOrEqual(44);
      await page.setViewportSize({ width: 390, height: 844 });

      // 八字 and western: blocks or tables that fit; no region needs a sideways scroll.
      for (const index of [1, 2]) {
        await openChart(page, s.mira, index);
        await expect(charts(page).locator('[role="region"][tabindex="0"]')).toHaveCount(0);
        expect(await fitsWidth(page)).toBe(true);
      }
    });
  }
});

test.describe('on a phone, axe', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const locale of ['en', 'zh-CN', 'zh-TW'] as const) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`the chart screens pass axe at 390 px (${locale}, ${scheme})`, async ({
        page,
        diary,
      }) => {
        test.setTimeout(180_000);
        const s = await seed(diary);
        await diary.updateSettings({ ui_locale: locale });
        await page.emulateMedia({ colorScheme: scheme });
        await openApp(page);
        for (const [name, open] of screens.slice(0, 5)) {
          await open(page, s);
          expect.soft(await serious(page), `${name} (${locale}, ${scheme}, 390 px)`).toEqual([]);
        }
      });
    }
  }
});

// Screenshots for a human review (not a test of anything else): M6_SHOTS=/some/dir.
test.describe('screenshots', () => {
  test.skip(!process.env.M6_SHOTS, 'set M6_SHOTS=<dir> to write screenshots');
  for (const [width, height, locale, scheme] of [
    [1280, 900, 'en', 'light'],
    [390, 844, 'en', 'light'],
    [390, 844, 'zh-CN', 'dark'],
    [390, 844, 'zh-TW', 'light'],
  ] as const) {
    test(`screenshots ${width} ${locale} ${scheme}`, async ({ page, diary }) => {
      test.setTimeout(180_000);
      const dir = shotsDir(`${width}-${locale}-${scheme}`) as string;
      await page.setViewportSize({ width, height });
      const s = await seed(diary);
      await diary.updateSettings({ ui_locale: locale });
      await page.emulateMedia({ colorScheme: scheme });
      await openApp(page);
      for (const [name, open] of screens) {
        await open(page, s);
        const file = join(dir, name.replaceAll(' ', '-'));
        await page.screenshot({ path: `${file}.png`, fullPage: true });
        // The chart section alone, so the details can be read at full size.
        if (name.startsWith('entity'))
          await charts(page).screenshot({ path: `${file}-section.png` });
      }
    });
  }
});
