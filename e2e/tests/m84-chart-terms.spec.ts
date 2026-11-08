// M8.4a Chart terms in a real browser (ADR-0083): with Beginner mode on, a pinned or reached mark of the Western wheel, the 紫微 chart
// and the two 八字 pictures shows an (i) that speaks for its term, and ONE button under the picture lists the terms it uses; the
// picture keeps its single tab stop; the legend opens and closes with the keyboard; the Glossary link lands on the entry. With the
// mode off nothing is asked for and nothing is drawn, and the pictures are the same markup. The print view and the export
// preview do not change. axe is clean with the legend open (light, dark, a phone, Chinese).
// The guides are FIXTURES (fixtures/packs/valid/chart-terms-*), imported through the real import route: a handful of terms each.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { ephemeris } from '../harness/m61.js';
import {
  type ChartTab,
  charts,
  controlled,
  guideRequests,
  installChartGuides,
  openChart,
  pictureMarkup,
} from '../harness/m84.js';
import { animationsDone } from '../harness/ui.js';

const LEGEND = 'What do these symbols mean?';
const legendOf = (fig: Locator) => fig.getByRole('button', { name: LEGEND });
const onMark = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute('data-mark') ?? null);
/** The keyboard pins a mark: focus it (a roving mark is focusable by script), Enter. */
async function pin(fig: Locator, key: string) {
  const mark = fig.locator(`[data-mark="${key}"]`);
  await mark.focus();
  await mark.press('Enter');
  await expect(mark).toHaveAttribute('aria-pressed', 'true');
}
/** No serious or critical axe finding, measured once fades have ended. */
async function clean(page: Page, label: string) {
  await expect(page.locator('[popover]:popover-open:not([data-placed])')).toHaveCount(0);
  await animationsDone(page);
  expect.soft(await serious(page), label).toEqual([]);
}
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

test.describe('the Western wheel', () => {
  test('a pinned mark shows the (i) with the guide text and footer, beside one tab stop; the Glossary link lands on the entry', async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    await installChartGuides(diary);
    const mira = await person(diary, 'Mira Chart');
    const fig = (await openChart(page, mira.id, 'western')).locator('figure');
    await expect(legendOf(fig)).toBeVisible();
    // Nothing is chosen for the person: no mark is reached or pinned, so no (i) yet.
    await expect(fig.locator('[data-hint]')).toHaveCount(0);

    await pin(fig, 'western.body.sun');
    const about = fig.getByRole('button', { name: 'About Sun' });
    await expect(about).toBeVisible();
    // The picture is still ONE tab stop over its marks, with the (i) pinned or not.
    await expect(fig.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
    await about.click();
    const pop = await controlled(about);
    await expect(pop).toContainText('The star at the centre of the solar system');
    await expect(pop).toContainText(
      'From the guide: Western chart terms (fixture). Explains a term, not a reading of your chart.',
    );
    await pop.getByRole('link', { name: 'Glossary' }).click();
    await expect(page).toHaveURL(/\/library\/glossary#planet:sun$/);
    await expect(page.locator('[id="planet:sun"]')).toBeFocused();
    await expect(page.locator('[id="planet:sun"]')).toContainText('Sun');
  });

  test('Tab leads from a reached mark to the (i), which stays; moving on forgets it; an aspect, a sign and a house have theirs', async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    await installChartGuides(diary);
    const mira = await person(diary, 'Mira Chart');
    const houses = (await ephemeris(diary)).houses_available;
    const fig = (await openChart(page, mira.id, 'western')).locator('figure');
    await expect(legendOf(fig)).toBeVisible();

    // Reached by the keyboard, not pinned: the (i) is there, and Tab goes onto it from the mark.
    await fig.locator('[data-mark="western.body.moon"]').focus();
    const about = fig.getByRole('button', { name: 'About Moon' });
    await expect(about).toBeVisible();
    expect(await onMark(page)).toBe('western.body.moon');
    await page.keyboard.press('Tab');
    await expect(about).toBeFocused();
    await expect(about).toBeVisible();
    // Focus leaves the figure for good: nothing is pinned, so the (i) is gone.
    await charts(page).getByRole('tab').first().focus();
    await expect(fig.locator('[data-hint]')).toHaveCount(0);

    // A sign has its term. Venus is not defined by the fixture guide, but the planet entry (its group, ADR-0085) is defined by the built-in
    // guide that the chain falls back to, so its (i) shows that entry (see m84c for the built-in guides alone).
    await pin(fig, 'western.sign.aries');
    await expect(fig.getByRole('button', { name: 'About Aries' })).toBeVisible();
    await pin(fig, 'western.body.venus');
    await expect(
      fig.getByRole('button', { name: 'About Venus (see Planet (in a chart))' }),
    ).toBeVisible();
    if (houses) {
      await pin(fig, 'western.house.1');
      await expect(fig.getByRole('button', { name: 'About Placidus' })).toBeVisible();
    }
  });

  test('the legend lists the terms used, grouped, as text with deep links; it opens and closes with the keyboard', async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    await installChartGuides(diary);
    const mira = await person(diary, 'Mira Chart');
    const houses = (await ephemeris(diary)).houses_available;
    const fig = (await openChart(page, mira.id, 'western')).locator('figure');
    const button = legendOf(fig);
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    const panel = await controlled(button);
    await expect(panel).toBeHidden();

    await button.focus();
    await page.keyboard.press('Enter');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(panel).toBeVisible();
    // Real text, grouped by kind; only terms the picture uses AND the guide defines.
    await expect(panel.getByText('Planets and luminaries', { exact: true })).toBeVisible();
    await expect(panel.getByText('Signs', { exact: true })).toBeVisible();
    for (const name of ['Sun', 'Moon', 'Mars', 'Aries', 'Taurus'])
      await expect(panel.getByRole('link', { name, exact: true })).toBeVisible();
    await expect(panel.getByRole('link', { name: 'Sun', exact: true })).toHaveAttribute(
      'href',
      '/library/glossary#planet:sun',
    );
    if (houses) {
      await expect(panel.getByRole('link', { name: 'Placidus', exact: true })).toBeVisible();
      await expect(panel.getByRole('link', { name: 'Ascendant', exact: true })).toBeVisible();
    }
    await expect(panel.getByRole('link', { name: 'Venus', exact: true })).toHaveCount(0); // the guide has no Venus: no dead entry
    await expect(panel).toContainText('Explains a term, not a reading of your chart.');
    await expect(fig.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
    // The text alternative stays: the tables are still there.
    await expect(charts(page).getByRole('table', { name: 'Natal planets' })).toBeVisible();

    await page.keyboard.press('Space');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(panel).toBeHidden();
    await page.keyboard.press('Enter');
    await panel.getByRole('link', { name: 'Mars', exact: true }).click();
    await expect(page).toHaveURL(/\/library\/glossary#planet:mars$/);
    await expect(page.locator('[id="planet:mars"]')).toBeFocused();
  });
});

test('the 紫微 chart: a click pins a palace and shows the (i) of its role; the legend names the roles, stars and 四化 used', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await installChartGuides(diary);
  const mira = await person(diary, 'Mira Chart');
  const fig = (await openChart(page, mira.id, 'ziwei')).locator('figure');
  await expect(fig.locator('[data-hint]')).toHaveCount(0);

  // 2000-08-16 04:00, female: the 命宫 is the 午 palace.
  await fig.locator('[data-mark="ziwei.palace.午"]').click();
  const about = fig.getByRole('button', { name: 'About 命宫' });
  await expect(about).toBeVisible();
  await about.click();
  const pop = await controlled(about);
  await expect(pop).toContainText('literally “the life palace”');
  await expect(pop).toContainText(
    'From the guide: Zi Wei chart terms (fixture). Explains a term, not a reading of your chart.',
  );
  await page.keyboard.press('Escape'); // closes the popover; the focus stays where it was
  await expect(fig.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);

  const button = legendOf(fig);
  await button.focus();
  await page.keyboard.press('Enter');
  const panel = await controlled(button);
  await expect(panel).toBeVisible();
  for (const name of ['命宫', '夫妻', '兄弟', '紫微', '天机', '化禄 (Hua Lu)', '化忌 (Hua Ji)'])
    await expect(panel.getByRole('link', { name, exact: true })).toBeVisible();
  await expect(panel.getByText('Palaces', { exact: true })).toBeVisible();
  await expect(panel.getByText('Stars', { exact: true })).toBeVisible();
  // The word of a 四化 mark is the term of the mark, whatever the chart language.
  await panel.getByRole('link', { name: '化禄 (Hua Lu)', exact: true }).click();
  await expect(page).toHaveURL(/\/library\/glossary#ziwei-hua:/);
});

test('the 八字 pictures: the pillar, the ten god row and the sky ring have their (i) and legend; the sky planets use the Western guide', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await installChartGuides(diary);
  const mira = await person(diary, 'Mira Chart');
  const tab = await openChart(page, mira.id, 'bazi');
  const [pillars, sky] = [tab.locator('figure').nth(0), tab.locator('figure').nth(1)];

  await pin(pillars, 'bazi.pillar.day');
  await expect(pillars.getByRole('button', { name: 'About Day pillar' })).toBeVisible();
  await pin(pillars, 'bazi.dayun.0');
  await expect(pillars.getByRole('button', { name: 'About 大运 (Luck cycles)' })).toBeVisible();
  await expect(pillars.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
  const pillarsLegend = legendOf(pillars);
  await pillarsLegend.click();
  const panel = await controlled(pillarsLegend);
  for (const name of [
    'Year pillar',
    'Day pillar',
    '日主 (Day Master)',
    '十神 (Ten Gods)',
    '大运 (Luck cycles)',
    '五行 (Five elements)',
    '木 (Wood)',
    '水 (Water)',
  ])
    await expect(panel.getByRole('link', { name, exact: true })).toBeVisible();
  await expect(panel.getByText('Pillars', { exact: true })).toBeVisible();

  // The sky: month branches and 节气 from the 八字 guide, the Sun and the planets from the Western one.
  await pin(sky, 'bazi.sky.body.sun');
  const sunAbout = sky.getByRole('button', { name: 'About Sun' });
  await expect(sunAbout).toBeVisible();
  await sunAbout.click();
  await expect(await controlled(sunAbout)).toContainText(
    'From the guide: Western chart terms (fixture).',
  );
  await page.keyboard.press('Escape');
  const skyLegend = legendOf(sky);
  await skyLegend.click();
  const skyPanel = await controlled(skyLegend);
  for (const name of [
    '午 (Horse)',
    '子 (Rat)',
    '立春 (Start of Spring)',
    '夏至 (Summer Solstice)',
    'Sun',
  ])
    await expect(skyPanel.getByRole('link', { name, exact: true })).toBeVisible();
});

test.describe('with Beginner mode off', () => {
  test('the charts ask for no guide and draw no (i) and no legend; the pictures are the same markup as with it on', async ({
    page,
    diary,
  }) => {
    test.setTimeout(150_000);
    await installChartGuides(diary, false);
    const mira = await person(diary, 'Mira Chart');
    const seen = guideRequests(page);
    const tabs: ChartTab[] = ['western', 'ziwei', 'bazi'];
    const off: string[] = [];
    for (const tab of tabs) {
      const section = await openChart(page, mira.id, tab);
      const figures = section.locator('figure');
      for (let i = 0; i < (await figures.count()); i++) {
        const fig = figures.nth(i);
        const first = fig.locator('[data-mark]').first();
        await first.focus();
        await first.press('Enter'); // pin: still no (i)
        await expect(fig.locator('[data-hint]')).toHaveCount(0);
        await expect(legendOf(fig)).toHaveCount(0);
        await first.press('Escape');
        off.push(await pictureMarkup(fig));
      }
    }
    await page.waitForLoadState('networkidle');
    expect(seen, 'no guide request from any chart with the mode off').toEqual([]);

    // On: the same pictures, byte for byte, and now the legends.
    await diary.updateSettings({ beginner_mode: true });
    const on: string[] = [];
    for (const tab of tabs) {
      const section = await openChart(page, mira.id, tab);
      const figures = section.locator('figure');
      for (let i = 0; i < (await figures.count()); i++) {
        await expect(legendOf(figures.nth(i))).toBeVisible();
        on.push(await pictureMarkup(figures.nth(i)));
      }
    }
    expect(on).toHaveLength(off.length);
    expect(off).toHaveLength(4); // the wheel, the 紫微 chart, the pillars and the sky ring
    for (const [i, markup] of on.entries()) expect(markup, `picture ${i}`).toBe(off[i]);
    expect(seen.length, 'switched on: the guides are asked for').toBeGreaterThan(0);

    // Off again: the legend and the (i) go without a reload.
    await diary.updateSettings({ beginner_mode: false });
    await page.reload();
    await expect(charts(page).locator('figure').first()).toBeVisible();
    await expect(page.getByRole('button', { name: LEGEND })).toHaveCount(0);
  });
});

test.describe('print and export', () => {
  test('the print view has no (i), no legend and asks for no guide; the export preview is the same bytes with the mode on or off', async ({
    page,
    diary,
  }) => {
    test.setTimeout(150_000);
    await installChartGuides(diary, true);
    const mira = await person(diary, 'Mira Chart');

    const seen = guideRequests(page);
    for (const kind of ['western', 'ziwei', 'bazi']) {
      await page.goto(`/entities/${mira.id}/chart/print?kind=${kind}`);
      await expect(page.locator('figure [data-mark]').first()).toBeAttached();
      await page.waitForLoadState('networkidle');
      await expect(page.locator('[data-hint]')).toHaveCount(0);
      await expect(page.getByRole('button', { name: LEGEND })).toHaveCount(0);
    }
    expect(seen, 'the print view asked for no guide').toEqual([]);

    // The file the dialog saves is the server's bytes (the preview is the same bytes, ADR-0073): Beginner mode is not part of them.
    async function exported(): Promise<Buffer> {
      await openApp(page, `/entities/${mira.id}`);
      await charts(page)
        .getByRole('tab', { name: /Western natal|西方本命盘/ })
        .click();
      await charts(page)
        .getByRole('button', { name: /Save as a picture|另存为图片/ })
        .click();
      const dialog = page.getByRole('dialog', { name: /Save this chart as a picture/ });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('status')).toHaveText('Preview updated.');
      await expect(dialog.locator('[data-hint]')).toHaveCount(0);
      await expect(dialog.getByRole('button', { name: LEGEND })).toHaveCount(0);
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        dialog.getByRole('button', { name: 'Download SVG' }).click(),
      ]);
      return readFileSync((await download.path()) as string);
    }
    const withMode = await exported();
    expect(withMode.toString('utf8')).toMatch(/^<svg\b/);
    expect(withMode.toString('utf8')).not.toMatch(
      /\b(planet|sign|aspect|angle|motion|point|asteroid|house-system|ziwei-[a-z]+|bazi-[a-z-]+):\S|data-/,
    );
    await diary.updateSettings({ beginner_mode: false });
    const without = await exported();
    expect(sha(withMode)).toBe(sha(without));
  });
});

test('axe is clean on each chart with the legend and an (i) open: light, dark, a phone and Chinese', async ({
  page,
  diary,
}) => {
  test.setTimeout(300_000);
  await installChartGuides(diary);
  const mira = await person(diary, 'Mira Chart');
  // The 紫微 picture is a choice that the page remembers: make it once, in English.
  await openChart(page, mira.id, 'ziwei');
  const picks: [ChartTab, number, string][] = [
    ['western', 0, 'western.body.sun'],
    ['ziwei', 0, 'ziwei.palace.午'],
    ['bazi', 0, 'bazi.pillar.day'],
    ['bazi', 1, 'bazi.sky.body.sun'],
  ];
  for (const mode of ['light', 'dark', 'phone', 'zh-CN'] as const) {
    await diary.updateSettings({ ui_locale: mode === 'zh-CN' ? 'zh-CN' : 'en' });
    await page.emulateMedia({ colorScheme: mode === 'dark' ? 'dark' : 'light' });
    await page.setViewportSize(
      mode === 'phone' ? { width: 390, height: 844 } : { width: 1280, height: 900 },
    );
    for (const [tab, n, key] of picks) {
      const fig = (await openChart(page, mira.id, tab)).locator('figure').nth(n);
      const legend = fig.getByRole('button', {
        name: mode === 'zh-CN' ? '这些符号是什么意思？' : LEGEND,
      });
      await legend.scrollIntoViewIfNeeded();
      await legend.click();
      await expect(legend).toHaveAttribute('aria-expanded', 'true');
      await pin(fig, key);
      const hint = fig.locator('[data-hint]');
      await expect(hint).toBeVisible();
      await hint.click();
      await clean(page, `${mode} ${tab} ${n}`);
      await page.keyboard.press('Escape');
    }
  }
});
