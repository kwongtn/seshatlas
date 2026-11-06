// The independent M7 review of the web and drawing side (ADR-0077), in a real browser. Each test fails without its fix:
// P2 focus never falls to the page behind the export dialog when "Stop waiting" or "Try again" goes away; P3 the English 紫微
// centre does not run into the palace beside it; P5 forced colours keep the halo under a lit symbol the background colour, so
// a symbol is not a solid blob; P6 the app opens where the browser blocks site data; P7 the chips are one tab stop;
// P8 the 紫微 table holds the 大限 range, the 长生 stage and the 神煞 that every cell draws.
import { expect, openApp, test } from '../fixtures.js';
import { person } from '../harness/m6.js';

const charts = (page: import('@playwright/test').Page) => page.locator('#birth-charts');

test('P2: Stop waiting and Try again leave focus inside the export dialog, not on the page behind it', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const mira = await person(diary, 'Mira Focus');
  await diary.updateSettings({
    redaction_defaults: { clipboard: 'none', file: 'pseudonymize' },
    redaction_options: {
      keep_birth_data: true,
      keep_locations: true,
      coarsen_dates: null,
      redact_unlinked_names: true,
    },
  });
  await openApp(page, `/entities/${mira.id}`);
  await charts(page)
    .getByRole('tab', { name: /Western natal/ })
    .click();
  let busy = true;
  await page.route('**/charts/export', (route) =>
    busy
      ? route.fulfill({
          status: 429,
          headers: { 'retry-after': '30', 'content-type': 'application/problem+json' },
          body: JSON.stringify({
            type: 'x',
            title: 'busy',
            status: 429,
            code: 'RATE_LIMITED',
            errors: [{ code: 'EXPORT_BUSY', detail: 'busy' }],
          }),
        })
      : route.continue(),
  );
  await charts(page).getByRole('button', { name: 'Save as a picture' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save this chart as a picture' });
  const stop = dialog.getByRole('button', { name: 'Stop waiting' });
  await stop.focus();
  await page.keyboard.press('Enter');
  const retry = dialog.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeFocused();
  busy = false;
  await page.keyboard.press('Enter');
  await expect(dialog.locator('img')).toBeVisible();
  expect(
    await page.evaluate(() => !!document.activeElement?.closest('dialog[open]')),
    'focus is inside the open dialog',
  ).toBe(true);
});

test('P3 and P8: the English 紫微 centre stays in the centre, and the table holds what each cell draws', async ({
  page,
  diary,
}) => {
  const mira = await person(diary, 'Mira Ziwei');
  await diary.send('PATCH', '/api/settings/charts', { language: 'en' });
  await openApp(page, `/entities/${mira.id}`);
  await charts(page).getByRole('tab', { name: /紫微/ }).click();
  await charts(page).locator('input[type=radio][value=grid]').check({ force: true });
  const box = await page.evaluate(() => {
    const svg = document.querySelector('#birth-charts figure svg[role=group]');
    const right = (key: string) => {
      const e = svg?.querySelector(`[data-key="${key}"]`) as SVGGraphicsElement | null;
      if (!e) return null;
      const b = e.getBBox();
      return b.x + b.width;
    };
    return { first: right('ziwei.centre.ganzhi'), second: right('ziwei.centre.ganzhi.2') };
  });
  // The centre is 2 x 176 units wide from x = 176: its right edge is 528.
  expect(box.first, 'the four pillars line').toBeLessThanOrEqual(528);
  if (box.second !== null) expect(box.second).toBeLessThanOrEqual(528);

  const table = charts(page).getByRole('table', { name: /the twelve palaces/ });
  await expect(table.getByRole('columnheader').nth(7)).toContainText('大限');
  await expect(table.getByRole('columnheader').nth(8)).toContainText('长生十二神');
  await expect(table.getByRole('columnheader').nth(9)).toContainText('神煞');
  // Mira (2000-08-16 04:00, female): the life palace (soul, 壬午) sits at ages 3-12.
  const row = table
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: 'soul', exact: true }) });
  await expect(row).toContainText('3–12');
});

test('P5: in forced colours a lit symbol keeps its halo the background colour (no solid blob)', async ({
  page,
  diary,
}) => {
  const mira = await person(diary, 'Mira Colours');
  await page.emulateMedia({ forcedColors: 'active' });
  await openApp(page, `/entities/${mira.id}`);
  await charts(page)
    .getByRole('tab', { name: /Western natal/ })
    .click();
  const first = charts(page).locator('figure [data-mark]').first();
  await first.focus();
  await page.keyboard.press('Enter');
  const strokes = await page.evaluate(() => {
    const svg = document.querySelector('#birth-charts figure svg[role=group]');
    const halo = svg?.querySelector('.lit [data-key$=".halo"]');
    const glyph = svg?.querySelector('.lit [data-key$=".glyph"]');
    return {
      halo: halo ? getComputedStyle(halo).stroke : null,
      glyph: glyph ? getComputedStyle(glyph).stroke : null,
      canvas: getComputedStyle(document.body).backgroundColor,
    };
  });
  expect(strokes.halo, 'a lit symbol has a halo').not.toBeNull();
  expect(strokes.halo).toBe(strokes.canvas);
  expect(strokes.glyph).not.toBe(strokes.canvas);
});

test('P6: the app still opens where the browser blocks site data (reading localStorage throws)', async ({
  page,
  diary,
}) => {
  const mira = await person(diary, 'Mira Storage');
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('denied', 'SecurityError');
      },
    });
  });
  await openApp(page, `/entities/${mira.id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Mira Storage' })).toBeVisible();
  await charts(page)
    .getByRole('tab', { name: /Western natal/ })
    .click();
  await expect(charts(page).locator('figure [data-mark]').first()).toBeAttached();
});

test('P7: the body chips are one tab stop; the arrow keys move between them', async ({
  page,
  diary,
}) => {
  const mira = await person(diary, 'Mira Chips');
  await openApp(page, `/entities/${mira.id}`);
  await charts(page)
    .getByRole('tab', { name: /Western natal/ })
    .click();
  const chips = charts(page).getByRole('group', { name: 'Pin a body' }).getByRole('button');
  const n = await chips.count();
  expect(n).toBeGreaterThan(8);
  expect(await chips.evaluateAll((els) => els.filter((e) => e.tabIndex === 0).length)).toBe(1);
  await chips.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(chips.nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(chips.nth(n - 1)).toBeFocused();
  // One Tab leaves the row for the layer switches.
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.closest('.chips') === null)).toBe(true);
});
