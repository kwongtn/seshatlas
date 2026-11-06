// The two 八字 pictures in a real browser (M7.3b, ADR-0070): the pillars picture and the sky at birth are core scenes drawn
// through the generic figure. Tab leads in to ONE stop, the arrow keys walk the pillars, the 大运 strip and the bodies in
// longitude order, Enter pins and lights what the scene links (a pillar's stem, branch and hidden stems; the day pillar a
// cycle is measured from; a body's month branch and 节气), Esc clears, the order of the pillars is a choice that is kept,
// every mark is at least 24 x 24 CSS px, and on a phone the picture scrolls inside its own region. The tables stay the record.
import type { Locator, Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';

const charts = (page: Page) => page.locator('#birth-charts');
const open = async (page: Page, id: string) => {
  await openApp(page, `/entities/${id}`);
  await charts(page).getByRole('tab').nth(1).click();
  await expect(charts(page).locator('figure [data-mark]').first()).toBeVisible();
};
const mark = (fig: Locator, key: string) => fig.locator(`[data-mark="${key}"]`);
const onMark = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute('data-mark') ?? null);

test('the 八字 pictures: Tab in, arrows along pillars, strip and longitude, pin, order kept, hit areas, axe', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const mira = await person(diary, 'Mira Chart');
  await open(page, mira.id);
  const [pillars, sky] = [
    charts(page).locator('figure').nth(0),
    charts(page).locator('figure').nth(1),
  ];
  await expect(pillars.locator('[data-mark]')).toHaveCount(14); // four pillars, ten cycles
  await expect(sky.locator('[data-mark]')).toHaveCount(7);
  await expect(charts(page).locator('[data-mark][aria-pressed="true"]')).toHaveCount(0); // nothing is chosen for the person

  // Every mark is at least 24 x 24 CSS px (WCAG 2.5.8) and carries the words of its table row.
  const sizes = await charts(page)
    .locator('[data-mark] rect.hit')
    .evaluateAll((els) =>
      els.map((el) => {
        const b = el.getBoundingClientRect();
        return Math.min(b.width, b.height);
      }),
    );
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(24);
  await expect(mark(pillars, 'bazi.pillar.day')).toHaveAttribute(
    'aria-label',
    /^日柱 · day 丙午: /,
  );

  // Tab leads into the pillars picture to ONE stop, the year pillar; the arrows follow what the eye sees.
  await pillars.getByRole('radio', { name: /^年月日时/ }).focus();
  for (let i = 0; i < 6 && !(await onMark(page)); i++) await page.keyboard.press('Tab');
  await expect(mark(pillars, 'bazi.pillar.year')).toBeFocused();
  await expect(pillars.locator('[data-mark][tabindex="0"]')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(mark(pillars, 'bazi.pillar.month')).toBeFocused();
  await page.keyboard.press('End');
  await expect(mark(pillars, 'bazi.pillar.hour')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(mark(pillars, 'bazi.dayun.4')).toBeFocused(); // the cycle under it
  await page.keyboard.press('ArrowLeft');
  await expect(mark(pillars, 'bazi.dayun.3')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(mark(pillars, 'bazi.dayun.0')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(mark(pillars, 'bazi.pillar.year')).toBeFocused(); // back up to the pillars

  // Enter pins a pillar: its stem, branch and hidden stems stay lit, the other pillars dim, the live line says so.
  await mark(pillars, 'bazi.pillar.day').focus();
  await page.keyboard.press('Enter');
  await expect(mark(pillars, 'bazi.pillar.day')).toHaveAttribute('aria-pressed', 'true');
  for (const part of ['stem', 'branch', 'hidden.0'])
    await expect(pillars.locator(`[data-key="bazi.pillar.day.${part}"]`)).toHaveClass(/\blit\b/);
  await expect(pillars.locator('[data-key="bazi.pillar.year"]')).toHaveClass(/\bdim\b/);
  await expect(pillars.locator('[aria-live="polite"]')).toContainText('Pinned: 日柱 · day 丙午');
  expect(await serious(page), 'a pillar pinned').toEqual([]);
  // Pinning a cycle lights the pillar it is measured from (the day pillar), and only that.
  await mark(pillars, 'bazi.dayun.2').click();
  await expect(mark(pillars, 'bazi.dayun.2')).toHaveAttribute('aria-pressed', 'true');
  await expect(mark(pillars, 'bazi.pillar.day')).toHaveAttribute('aria-pressed', 'false');
  await expect(pillars.locator('[data-key="bazi.pillar.day"]')).toHaveClass(/\blit\b/);
  await expect(pillars.locator('[data-key="bazi.pillar.month"]')).toHaveClass(/\bdim\b/);
  await expect(pillars.locator('[data-key="bazi.dayun.3"]')).toHaveClass(/\bdim\b/);
  await mark(pillars, 'bazi.dayun.2').focus();
  await page.keyboard.press('Escape');
  await expect(pillars.locator('.lit, .dim, [data-mark][aria-pressed="true"]')).toHaveCount(0);

  // The sky: the marks follow the longitude; a pinned body lights its month branch and its 节气.
  const longitudes = await sky
    .locator('[data-mark]')
    .evaluateAll((els) =>
      els.map(
        (el) => /Longitude \(tropical\) ([\d.]+)°/.exec(el.getAttribute('aria-label') ?? '')?.[1],
      ),
    );
  expect(longitudes.map(Number)).toEqual([...longitudes.map(Number)].sort((a, b) => a - b));
  await mark(sky, 'bazi.sky.body.sun').focus();
  await page.keyboard.press('Enter');
  await expect(sky.locator('[data-key="bazi.sky.branch.申"]')).toHaveClass(/\blit\b/);
  await expect(sky.locator('[data-key="bazi.sky.term.立秋"]')).toHaveClass(/\blit\b/);
  await expect(sky.locator('[data-key="bazi.sky.branch.子"]')).toHaveClass(/\bdim\b/);
  await page.keyboard.press('Home');
  await expect(sky.locator('[data-mark]').first()).toBeFocused();
  await page.keyboard.press('End');
  await expect(sky.locator('[data-mark]').last()).toBeFocused();
  expect(await serious(page), 'a body pinned').toEqual([]);

  // The order of the pillars is a choice, kept on this device; Right follows what the eye sees.
  await pillars.getByRole('radio', { name: /^时日月年/ }).check();
  await mark(pillars, 'bazi.pillar.hour').focus();
  await page.keyboard.press('ArrowRight');
  await expect(mark(pillars, 'bazi.pillar.day')).toBeFocused();
  const x = (key: string) =>
    pillars.locator(`[data-key="${key}.frame"]`).evaluate((el) => el.getBoundingClientRect().x);
  expect(await x('bazi.pillar.hour')).toBeLessThan(await x('bazi.pillar.year'));
  await page.reload();
  await charts(page).getByRole('tab').nth(1).click();
  await expect(pillars.getByRole('radio', { name: /^时日月年/ })).toBeChecked();
  await expect(pillars.locator('[data-mark]').first()).toHaveAttribute(
    'data-mark',
    'bazi.pillar.hour',
  );

  // The skip link leads to the tables, which are unchanged.
  await pillars.getByRole('link', { name: 'Skip to the table' }).focus();
  await page.keyboard.press('Enter');
  await expect(charts(page).getByRole('table', { name: /the four pillars/ })).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the pillars picture scrolls inside its own labelled region, zooms, and the page does not scroll sideways', async ({
    page,
    diary,
  }) => {
    test.setTimeout(90_000);
    const mira = await person(diary, 'Mira Chart');
    await open(page, mira.id);
    const pillars = charts(page).locator('figure').nth(0);
    const region = pillars.getByRole('region', { name: /^Pillars picture/ });
    expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    // At 1 px per scene unit the text is readable (the smallest is 10 units); the region is not an extra tab stop.
    await expect(region).not.toHaveAttribute('tabindex', /.*/);
    await expect(pillars.getByRole('button', { name: '2×' })).toBeVisible();
    // A mark far to the right takes the focus and scrolls itself into view.
    await mark(pillars, 'bazi.dayun.9').focus();
    const box = await mark(pillars, 'bazi.dayun.9').boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390);
    // The sky ring fits the screen at 1x, with its table below it as blocks.
    const sky = charts(page).locator('figure').nth(1);
    const ring = (await sky.locator('svg.scene').boundingBox())?.width ?? 0;
    expect(ring).toBeGreaterThan(300);
    expect(ring).toBeLessThanOrEqual(390);
    expect(await fitsWidth(page)).toBe(true);
    expect(await serious(page), 'the 八字 pictures on a phone').toEqual([]);
  });
});
