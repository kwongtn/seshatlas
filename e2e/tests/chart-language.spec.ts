// The language of the birth charts, apart from the interface language (ADR-0058): an English interface with 简体中文
// charts (the owner's own case), a Traditional interface with English charts, one tap on the entry page, remembered on the
// server, shown again in Settings > Charts, the right `lang` on the chart region, axe on the section and a phone width.
// These are calculations; nothing here reads a meaning into them (P2).
import type { Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';

const section = (page: Page) =>
  page.getByRole('region', { name: /Birth charts|出生排盘|出生排盤/ });
const language = (page: Page) =>
  section(page).getByRole('group', { name: /Chart language|排[盘盤][语語]言/ });
const region = (page: Page) => section(page).locator('.region').first();

test('English interface, 简体中文 charts: the chart reads Chinese, the page stays English, and it is remembered', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const mira = await person(diary, 'Mira Language');
  await openApp(page, `/entities/${mira.id}`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  // Default: the interface language, English (the labels still carry the Chinese terms the chart is made of).
  const palaces = section(page).getByRole('table', { name: /the twelve palaces/ });
  await expect(palaces).toBeVisible({ timeout: 20_000 });
  await expect(region(page)).toHaveAttribute('lang', 'en');
  await expect(language(page).getByRole('radio', { name: 'Same as interface' })).toBeChecked();

  // One tap.
  await language(page).getByRole('radio', { name: '简体中文' }).check();
  await expect(section(page).getByRole('table', { name: '十二宫' })).toBeVisible();
  await expect(region(page)).toHaveAttribute('lang', 'zh-CN');
  // The page around the chart keeps the interface language.
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(section(page).getByRole('heading', { name: 'Birth charts' })).toBeVisible();
  await expect(section(page).getByRole('tab', { name: /Western natal/ })).toBeVisible();
  await expect(section(page).getByLabel('Read as of', { exact: true })).toBeVisible();
  await expect(page.getByRole('navigation').first()).toContainText(/Readings|Home|Settings/);

  // The western chart: the planets in Chinese, with the lang of the region.
  await section(page)
    .getByRole('tab', { name: /Western natal/ })
    .click();
  await expect(section(page).getByRole('rowheader', { name: '太阳' }).first()).toBeVisible();
  await expect(section(page).getByRole('columnheader', { name: '天体' }).first()).toBeVisible();

  // Remembered on the server (the Charts settings), and shown again in Settings > Charts.
  expect((await diary.get<{ language: string }>('/api/settings/charts')).language).toBe('zh-CN');
  await page.reload();
  await expect(language(page).getByRole('radio', { name: '简体中文' })).toBeChecked();
  await openApp(page, '/settings#charts');
  await expect(
    page.getByRole('region', { name: 'Charts', exact: true }).getByRole('combobox', {
      name: 'Language of the charts',
    }),
  ).toHaveValue('zh-CN');

  // Copy follows the chart language unless the copy language is set.
  await openApp(page, `/entities/${mira.id}`);
  await expect(
    section(page).getByRole('combobox', { name: 'Language of the copied text' }),
  ).toHaveValue('auto');
  await expect(
    section(page)
      .getByRole('combobox', { name: 'Language of the copied text' })
      .locator('option:checked'),
  ).toHaveText('Same as chart language');
});

test('Traditional interface, English charts: English words inside lang="en", the page stays Traditional', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const eli = await person(diary, 'Eli Language');
  await diary.updateSettings({ ui_locale: 'zh-TW' });
  await diary.send('PATCH', '/api/settings/charts', { language: 'en' });
  await openApp(page, `/entities/${eli.id}`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW');
  await expect(section(page).getByRole('heading', { name: '出生排盤' })).toBeVisible();
  await expect(region(page)).toHaveAttribute('lang', 'en', { timeout: 20_000 });
  await expect(language(page).getByRole('radio', { name: 'English' })).toBeChecked();
  // 紫微 in English: the names are the chart library's free translation, and the page says so.
  await expect(section(page).getByText(/free translation by the chart library/)).toBeVisible();
  await expect(section(page).getByRole('table', { name: /the twelve palaces/ })).toBeVisible();
  // 八字 stays Chinese by nature; English adds a gloss to the elements.
  await section(page).getByRole('tab').nth(1).click();
  await expect(section(page).getByText(/terms are Chinese by nature/)).toBeVisible();
  await expect(
    section(page)
      .getByRole('cell', { name: /\((Wood|Fire|Earth|Metal|Water)\)/ })
      .first(),
  ).toBeVisible();

  // And back to the interface language in one tap; the Traditional glyph variants follow lang="zh-TW".
  await language(page)
    .getByRole('radio', { name: /與介面相同|与界面相同/ })
    .check();
  await expect(region(page)).toHaveAttribute('lang', 'zh-TW');
  expect((await diary.get<{ language: string }>('/api/settings/charts')).language).toBe('auto');
});

test('the chart section passes axe in each combination and fits a phone', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const ann = await person(diary, 'Ann Language');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [ui, chart] of [
    ['en', 'zh-CN'],
    ['zh-TW', 'en'],
    ['zh-CN', 'zh-TW'],
  ] as const) {
    await diary.updateSettings({ ui_locale: ui });
    await diary.send('PATCH', '/api/settings/charts', { language: chart });
    await openApp(page, `/entities/${ann.id}`);
    await expect(region(page)).toHaveAttribute('lang', chart, { timeout: 20_000 });
    await expect(page.locator('.sk')).toHaveCount(0);
    for (let tab = 0; tab < 3; tab++) {
      await section(page).getByRole('tab').nth(tab).click();
      await expect(section(page).locator('table:visible, ul:visible').first()).toBeVisible();
      expect.soft(await serious(page), `${ui} interface, ${chart} charts, tab ${tab}`).toEqual([]);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
});
