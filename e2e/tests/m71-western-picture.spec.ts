// M7.1b: the Western wheel as an interactive picture in a real browser (ADR-0069): Tab into it (one stop), the arrow keys walk
// the bodies in longitude order, Up and Down jump to the aspect lines, Enter pins and lights the lines of a body (or both
// bodies of an aspect), Esc clears; a tap on a chip pins a body on a phone; a click on an aspect line pins it; the layer
// switches change the picture and are remembered after a reload; the element and modality counts add up; axe in light and
// dark in English and 简体中文 with the picture pinned. Expected values come from the payload the server sent.
import type { Page } from '@playwright/test';
import { type Diary, expect, test } from '../fixtures.js';
import { serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { ephemeris, HOUSES_SKIP, SENNA, westernTab } from '../harness/m61.js';

type Pos = { body: string; sign: string; degree: number; longitude: number };
const senna = (diary: Diary) => person(diary, 'Ayrton Published', { birth: SENNA, gender: 'male' });

/** The bodies, then the Ascendant and the Midheaven, by longitude: the order the arrow keys walk. */
async function walkOrder(diary: Diary, id: string): Promise<string[]> {
  const { charts } = await diary.get<{
    charts: { provider_id: string; payload: { natal: { bodies: Pos[]; angles: Pos[] } } | null }[];
  }>(`/api/entities/${id}/charts`);
  const natal = charts.find((c) => c.provider_id === 'western-astrology')?.payload?.natal;
  if (!natal) throw new Error('no western chart');
  return [...natal.bodies, ...natal.angles.filter((p) => p.body === 'asc' || p.body === 'mc')]
    .sort((a, b) => a.longitude - b.longitude)
    .map((p) => `western.body.${p.body}`);
}

const activeMark = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute('data-mark') ?? null);

test('the wheel by keyboard: one tab stop, the arrows walk the bodies in longitude order, Up and Down jump to the aspect lines, Enter pins, Esc clears', async ({
  page,
  diary,
}) => {
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await senna(diary);
  const bodies = await walkOrder(diary, born.id);
  const tab = await westernTab(page, born.id);
  const fig = tab.locator('figure');
  await expect(fig.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
  // Nothing is pinned, lit or dimmed until the person pins something: angles are labelled, not highlighted.
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);
  await expect(fig.locator('svg.scene .lit, svg.scene .dim')).toHaveCount(0);

  // The skip link, the two zoom buttons, then the picture: one tab stop however many marks it has.
  await fig.getByRole('link', { name: 'Skip to the table' }).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await activeMark(page)).toBe(bodies[0]);
  await expect(page.locator(':focus-visible')).toHaveCount(1); // a visible focus ring on the mark
  await page.keyboard.press('ArrowRight');
  expect(await activeMark(page)).toBe(bodies[1]);
  await page.keyboard.press('End');
  expect(await activeMark(page)).toBe(bodies[bodies.length - 1]);
  await page.keyboard.press('Home');
  expect(await activeMark(page)).toBe(bodies[0]);

  // Focus previews what a pin would light; Enter pins, the live line says what, the rest dims; Esc clears both.
  await page.keyboard.press('Enter');
  await expect(fig.locator(`[data-mark="${bodies[0]}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(fig.locator('[aria-live="polite"]')).toContainText(/^Pinned: /);
  await expect(fig.locator('svg.scene .dim').first()).toBeAttached();
  await expect(fig.locator(`svg.scene [data-key="${bodies[0]}"]`)).toHaveClass(/lit/);
  await page.keyboard.press('Escape');
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);
  await expect(fig.locator('svg.scene .lit, svg.scene .dim')).toHaveCount(0);
  await expect(fig.locator('[aria-live="polite"]')).toHaveText('Selection cleared.');

  // Down jumps to an aspect line of this body; Enter pins it: both bodies lit, the text of its table row in the live line.
  await page.keyboard.press('ArrowDown');
  const line = await activeMark(page);
  expect(line).toMatch(/^western\.aspect\./);
  await page.keyboard.press('Enter');
  await expect(fig.locator('[aria-live="polite"]')).toContainText(
    /^Pinned: .+ .+ .+, orb \d+\.\d\d degrees$/,
  );
  const [, , a, , b] = (line as string).split('.');
  await expect(fig.locator(`svg.scene [data-key="western.body.${a}"]`)).toHaveClass(/lit/);
  await expect(fig.locator(`svg.scene [data-key="western.body.${b}"]`)).toHaveClass(/lit/);
  await page.keyboard.press('Escape');

  // Up goes back to a body; the next Tab leaves the picture for the chips, and Shift+Tab returns to the same mark.
  await page.keyboard.press('ArrowUp');
  const back = await activeMark(page);
  expect(bodies).toContain(back);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.closest('.chips') !== null)).toBe(true);
  await page.keyboard.press('Shift+Tab');
  expect(await activeMark(page)).toBe(back);
});

test('a click on an aspect line pins it (the invisible wide stroke), a click on the background clears', async ({
  page,
  diary,
}) => {
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await senna(diary);
  const tab = await westernTab(page, born.id);
  const fig = tab.locator('figure');
  await fig.locator('.stage').scrollIntoViewIfNeeded();
  // A line whose middle is not under another line (the aspect lines cross inside the wheel).
  const at = await fig.locator('[data-mark^="western.aspect."]').evaluateAll((marks) => {
    for (const m of marks) {
      const l = m.querySelector('.hit-line') as SVGLineElement | null;
      if (!l) continue;
      const ctm = l.getScreenCTM() as DOMMatrix;
      const x = (Number(l.getAttribute('x1')) + Number(l.getAttribute('x2'))) / 2;
      const y = (Number(l.getAttribute('y1')) + Number(l.getAttribute('y2'))) / 2;
      const px = ctm.a * x + ctm.c * y + ctm.e;
      const py = ctm.b * x + ctm.d * y + ctm.f;
      if (document.elementFromPoint(px, py)?.closest('[data-mark]') === m)
        return { key: m.getAttribute('data-mark'), px, py };
    }
    return null;
  });
  expect(at, 'an aspect line that can be hit at its middle').not.toBeNull();
  await page.mouse.click(at?.px as number, at?.py as number);
  await expect(fig.locator(`[data-mark="${at?.key}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(fig.locator('[aria-live="polite"]')).toContainText(/orb \d+\.\d\d degrees/);
  // The background of the picture (the corner outside the wheel, not a mark) clears the pin.
  const svg = await fig.locator('svg.scene').boundingBox();
  await page.mouse.click((svg?.x ?? 0) + 4, (svg?.y ?? 0) + 4);
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the chips row is the precise selector: a tap on a chip pins the body, a second tap unpins', async ({
    page,
    diary,
  }) => {
    test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
    const born = await senna(diary);
    const tab = await westernTab(page, born.id);
    const fig = tab.locator('figure');
    const chips = fig.getByRole('group', { name: 'Pin a body' });
    const sun = chips.getByRole('button', { name: 'Sun' });
    await sun.scrollIntoViewIfNeeded();
    expect((await sun.boundingBox())?.height).toBeGreaterThanOrEqual(24);
    await sun.tap();
    await expect(sun).toHaveAttribute('aria-pressed', 'true');
    await expect(fig.locator('[data-mark="western.body.sun"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(fig.locator('[aria-live="polite"]')).toContainText(/^Pinned: Sun, /);
    await expect(fig.locator('svg.scene .dim').first()).toBeAttached();
    await chips.getByRole('button', { name: 'Moon' }).tap();
    await expect(sun).toHaveAttribute('aria-pressed', 'false');
    await chips.getByRole('button', { name: 'Moon' }).tap();
    await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);
    // The picture is a little under the width of the screen and scales; the page does not scroll sideways.
    const box = await fig.locator('svg.scene').boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
});

test('the layers: minor aspects and the transit ring are offered when there is something to show, change the picture and are remembered after a reload; the grid has its table twin', async ({
  page,
  diary,
}) => {
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  await diary.send('PATCH', '/api/settings/charts', { western: { minor_aspects: true } });
  const born = await senna(diary);
  const tab = await westernTab(page, born.id);
  const fig = tab.locator('figure');
  const layers = fig.getByRole('group', { name: 'Layers' });
  const picture = fig.locator('svg.scene');
  const viewBox = () => picture.getAttribute('viewBox');

  await expect(layers.getByRole('checkbox', { name: 'Minor aspects' })).not.toBeChecked();
  await expect(layers.getByRole('checkbox', { name: 'Degrees' })).not.toBeChecked();
  await expect(
    layers.getByRole('checkbox', { name: /^Transit ring, \d{4}-\d{2}-\d{2}$/ }),
  ).not.toBeChecked();
  await expect(picture.locator('[data-layer="aspects-minor"]')).toHaveCount(0);
  const majors = await fig.locator('[data-mark^="western.aspect."]').count();

  await layers.getByRole('checkbox', { name: 'Minor aspects' }).check();
  await expect(picture.locator('[data-layer="aspects-minor"]')).toHaveCount(1);
  expect(await fig.locator('[data-mark^="western.aspect."]').count()).toBeGreaterThan(majors);
  const before = await viewBox();
  await layers.getByRole('checkbox', { name: /^Transit ring/ }).check();
  await expect(picture.locator('[data-layer="transit"]')).toHaveCount(1);
  await expect(picture).toContainText(/Transit \d{4}-\d{2}-\d{2}/);
  expect(await viewBox()).not.toBe(before); // the ring makes the picture bigger: the scene was rebuilt

  // Remembered per viewer: still on after a reload.
  await page.reload();
  const again = (await westernTab(page, born.id)).locator('figure');
  await expect(again.getByRole('checkbox', { name: 'Minor aspects' })).toBeChecked();
  await expect(again.getByRole('checkbox', { name: /^Transit ring/ })).toBeChecked();
  await expect(again.locator('svg.scene [data-layer="transit"]')).toHaveCount(1);

  // The aspect grid sits under the wheel, its cells are marks, and the aspects table is its text twin.
  await expect(again.locator('[data-mark^="western.grid."]').first()).toBeAttached();
  await expect(tab.getByRole('table', { name: 'Aspects in the natal chart' })).toBeVisible();
  await again.getByRole('checkbox', { name: 'Aspect grid' }).uncheck();
  await expect(again.locator('[data-mark^="western.grid."]')).toHaveCount(0);
  await expect(tab.getByRole('table', { name: 'Aspects in the natal chart' })).toBeVisible();
});

test('the element and modality counts add up to the bodies counted, as numbers with a bar of one pip each', async ({
  page,
  diary,
}) => {
  const born = await senna(diary);
  const tab = await westernTab(page, born.id);
  const table = tab.getByRole('table', {
    name: /^Elements and modalities of the natal bodies \(\d+ counted\)$/,
  });
  await expect(table).toBeVisible();
  const total = Number(
    ((await table.locator('caption').textContent()) ?? '').match(/\((\d+) counted\)/)?.[1],
  );
  const count = async (name: string) => {
    const row = table
      .locator('tbody tr')
      .filter({ has: page.getByRole('rowheader', { name, exact: true }) });
    const n = Number(((await row.locator('td').textContent()) ?? '').trim().split(/\s/)[0]);
    expect(await row.locator('.pip').count(), `${name}: one pip per body`).toBe(n);
    return n;
  };
  let elements = 0;
  for (const e of ['Fire', 'Earth', 'Air', 'Water']) elements += await count(e);
  let modes = 0;
  for (const m of ['Cardinal', 'Fixed', 'Mutable']) modes += await count(m);
  expect([elements, modes]).toEqual([total, total]);
  await expect(table).not.toContainText(/strong|weak|dominant/i);
});

for (const [locale, scheme] of [
  ['en', 'light'],
  ['en', 'dark'],
  ['zh-CN', 'light'],
  ['zh-CN', 'dark'],
] as const) {
  test(`the Western tab with the picture pinned, the minor aspects and the transit ring on passes axe (${locale}, ${scheme})`, async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
    await diary.send('PATCH', '/api/settings/charts', { western: { minor_aspects: true } });
    const born = await senna(diary);
    await diary.updateSettings({ ui_locale: locale });
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(`/entities/${born.id}`);
    const charts = page.locator('#birth-charts');
    await charts.getByRole('tab').nth(2).click();
    const fig = charts.locator('figure');
    await expect(fig.locator('[data-mark]').first()).toBeAttached();
    expect.soft(await serious(page), `idle (${locale}, ${scheme})`).toEqual([]);
    for (const box of await fig.locator('.layers input').all()) await box.check();
    await fig.locator('[data-mark="western.body.sun"]').focus();
    await page.keyboard.press('Enter');
    await expect(fig.locator('[data-mark="western.body.sun"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect.soft(await serious(page), `pinned, every layer on (${locale}, ${scheme})`).toEqual([]);
  });
}
