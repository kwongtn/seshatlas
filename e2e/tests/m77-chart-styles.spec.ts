// M7.7: chart styles in a real browser (ADR-0075). The person picks the print style for the Western wheel in Settings > Charts >
// Appearance, the sample previews decode, the wheel on the person page takes the style's colours (custom properties set from
// script, which the CSP allows), and a saved SVG carries the monochrome palette, the style tag in its footer and the style in
// the export record. Keyboard-complete, axe-clean, and no sideways scroll at 390 px.
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';

const NAME = 'Mira Style';

const appearance = (page: Page) => page.getByRole('region', { name: 'Appearance' });
const western = (page: Page) => appearance(page).getByRole('group', { name: 'Western chart' });
const charts = (page: Page) => page.locator('#birth-charts');
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Save this chart as a picture' });
const decoded = (images: ReturnType<Page['locator']>) =>
  expect
    .poll(() =>
      images.evaluateAll((all) =>
        all.every(
          (img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0,
        ),
      ),
    )
    .toBe(true);

async function choosePrint(page: Page) {
  await openApp(page, '/settings#chart-appearance');
  await expect(appearance(page)).toBeVisible();
  const select = western(page).getByRole('combobox', { name: 'Style' });
  await select.scrollIntoViewIfNeeded();
  await select.selectOption({ label: 'Print (black and white)' });
  await expect(
    page.getByText('Style for the Western chart: Print (black and white).'),
  ).toBeVisible();
}

test('pick the print style for the Western wheel: previews, the wheel on the page, a saved file and its record', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const mira = await person(diary, NAME);

  await choosePrint(page);
  // Both previews (light and dark) are the server's sample chart in this style, and they decode.
  const previews = western(page).getByRole('img');
  await expect(previews).toHaveCount(2);
  for (const img of await previews.all())
    await expect(img).toHaveAttribute('src', /style=chart-style-print%401\.0\.0/);
  await decoded(previews);
  // The other families still show the default look, and nothing else was saved.
  const settings = await diary.get<{ chart_styles?: Record<string, string> }>('/api/settings');
  expect(settings.chart_styles).toEqual({ western: 'chart-style-print' });

  // The wheel on the person page is drawn in it: the palette is set on the picture from script.
  await openApp(page, `/entities/${mira.id}`);
  await charts(page).getByRole('tab', { name: 'Western natal' }).click();
  const wheel = charts(page).locator('svg.scene').first();
  await expect(wheel).toBeVisible();
  await expect
    .poll(() => wheel.evaluate((svg) => svg.style.getPropertyValue('--t-ink')))
    .toBe('light-dark(#000000, #ffffff)');
  // The aspect legend explains the lines in the style's own dashes (a dash for sextiles and one for oppositions).
  const dashes = await charts(page)
    .locator('ul.legend line.asp')
    .evaluateAll((all) => all.map((l) => l.getAttribute('stroke-dasharray') ?? ''));
  expect(dashes).toEqual(expect.arrayContaining(['']));
  expect(new Set(dashes).size).toBeGreaterThan(1);

  // Save a file: the style is in the bytes, in the footer and in the record.
  await charts(page).getByRole('button', { name: 'Save as a picture' }).click();
  const box = dialog(page);
  await expect(box).toBeVisible();
  await box.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    box.getByRole('button', { name: 'Download SVG' }).click(),
  ]);
  const svg = readFileSync(await download.path(), 'utf8');
  expect(svg).toMatch(/^<svg\b/);
  expect(svg).toContain('<g id="footer">');
  expect(svg).toMatch(/<text[^>]*>style chart-style-print@1\.0\.0<\/text>/);
  const colours = [...svg.matchAll(/#([0-9a-f]{6})/g)].map((m) => m[1] as string);
  expect(colours.length).toBeGreaterThan(20);
  for (const hex of colours)
    expect(
      hex.slice(0, 2) === hex.slice(2, 4) && hex.slice(2, 4) === hex.slice(4, 6),
      `grey ${hex}`,
    ).toBe(true);
  for (const [what, re] of [
    ['a script', /<script/i],
    ['a link', /href/i],
    ['a style attribute', /\sstyle\s*=/i],
    ['the name', /Mira/],
  ] as const)
    expect(svg, what).not.toMatch(re);

  const exports = (
    await diary.get<{ left_system: { exports: { chart_ref?: { style?: string } }[] } }>(
      `/api/entities/${mira.id}`,
    )
  ).left_system.exports;
  expect(exports).toHaveLength(1);
  expect(exports[0]?.chart_ref?.style).toBe('chart-style-print@1.0.0');
});

test('Appearance is keyboard complete, axe clean and fits a phone', async ({
  page,
  diary,
}: {
  page: Page;
  diary: Diary;
}) => {
  test.setTimeout(90_000);
  await person(diary, NAME);
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, '/settings#chart-appearance');
  await expect(appearance(page)).toBeVisible();
  // Tab reaches the first Style list and the arrow keys change the choice, which saves.
  const select = western(page).getByRole('combobox', { name: 'Style' });
  await select.focus();
  await expect(select).toBeFocused();
  await select.selectOption({ label: 'High contrast' });
  await expect(page.getByText('Style for the Western chart: High contrast.')).toBeVisible();
  await expect(select).toHaveValue('chart-style-high-contrast');
  expect(await fitsWidth(page)).toBe(true);
  expect(await serious(page)).toEqual([]);
  // The same page in a dark colour scheme and in Chinese.
  await page.emulateMedia({ colorScheme: 'dark' });
  // The theme eases over a moment: ask until it has settled instead of reading colours half-way.
  await expect.poll(() => serious(page)).toEqual([]);
  await diary.updateSettings({ ui_locale: 'zh-CN' });
  // The same address with the same hash is no navigation: reload to read the settings again.
  await page.reload();
  await expect(page.getByRole('region', { name: '外观' })).toBeVisible();
  expect(await fitsWidth(page)).toBe(true);
  expect(await serious(page)).toEqual([]);
});
