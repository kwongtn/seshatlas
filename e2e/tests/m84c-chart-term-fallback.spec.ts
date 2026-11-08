// M8.4c Group-term fallback in a real browser (ADR-0085), with the BUILT-IN guides (nothing imported, nothing chosen): a chart mark whose term
// no guide defines is explained by its group term. What the pictures really have as focusable marks decides where that shows:
// the Western bodies, the 紫微 palaces and the 八字 pillars, cycles and sky bodies are marks; the stems, branches, elements, 纳音, stages,
// solar terms and the 紫微 stars are NOT (they are drawn inside a mark), so their group text is reached through the legend, once each.
// The Western Mercury to Neptune and the sky ring's Mercury to Saturn ARE marks, and now have an (i) that shows the planet entry.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../fixtures.js';
import { serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { type ChartTab, controlled, guideRequests, openChart } from '../harness/m84.js';
import { animationsDone } from '../harness/ui.js';

const LEGEND = 'What do these symbols mean?';
const legendOf = (fig: Locator) => fig.getByRole('button', { name: LEGEND });
const GLOSSARY = '/library/glossary#';

/** The keyboard pins a mark: focus it (a roving mark is focusable by script), Enter. */
async function pin(fig: Locator, key: string) {
  const mark = fig.locator(`[data-mark="${key}"]`);
  await mark.focus();
  await mark.press('Enter');
  await expect(mark).toHaveAttribute('aria-pressed', 'true');
}
/** Opens the legend and returns its panel and the Glossary ids it links to, in order. */
async function legendIds(fig: Locator): Promise<{ panel: Locator; ids: string[] }> {
  const button = legendOf(fig);
  await button.scrollIntoViewIfNeeded();
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  const panel = await controlled(button);
  await expect(panel).toBeVisible();
  const hrefs = await panel
    .getByRole('link')
    .evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
  return { panel, ids: hrefs.map((h) => decodeURIComponent(h.replace(GLOSSARY, ''))) };
}
const once = (ids: string[], id: string) => ids.filter((i) => i === id).length;
/** No serious or critical axe finding, measured once fades have ended. */
async function clean(page: Page, label: string) {
  await expect(page.locator('[popover]:popover-open:not([data-placed])')).toHaveCount(0);
  await animationsDone(page);
  expect.soft(await serious(page), label).toEqual([]);
}

test.describe('the Western wheel', () => {
  test('Mercury, with no entry of its own, shows the planet entry in its (i); the Sun keeps its own; the legend lists the planet entry once', async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    await diary.updateSettings({ beginner_mode: true });
    const mira = await person(diary, 'Mira Chart');
    const fig = (await openChart(page, mira.id, 'western')).locator('figure');
    await expect(legendOf(fig)).toBeVisible();

    await pin(fig, 'western.body.mercury');
    const about = fig.getByRole('button', { name: 'About Mercury (see Planet (in a chart))' });
    await expect(about).toBeVisible();
    await expect(about).toHaveAttribute('data-hint', 'western-astrology:planet');
    await expect(fig.locator('[data-about="western.body.mercury"]')).toContainText('Mercury'); // the row names the mark
    await expect(fig.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1); // still ONE tab stop
    await about.click();
    const pop = await controlled(about);
    await expect(pop.getByText('Planet (in a chart)', { exact: true })).toBeVisible(); // the title says what is explained
    await expect(pop).toContainText('one of the main bodies of a chart');
    await expect(pop).toContainText(
      'From the guide: Western astrology glossary. Explains a term, not a reading of your chart.',
    );
    await pop.getByRole('link', { name: 'Glossary' }).click();
    await expect(page).toHaveURL(/\/library\/glossary#western-astrology:planet$/);
    await expect(page.locator('[id="western-astrology:planet"]')).toBeFocused();

    // The Sun has an entry of its own: the group is only a fallback.
    const fig2 = (await openChart(page, mira.id, 'western')).locator('figure');
    await pin(fig2, 'western.body.sun');
    await expect(fig2.getByRole('button', { name: 'About Sun' })).toHaveAttribute(
      'data-hint',
      'planet:sun',
    );

    // The legend: each entry once, the planet entry for all the bodies that have no entry of their own.
    const { ids } = await legendIds(fig2);
    expect(new Set(ids).size, `no entry twice: ${ids.join(' ')}`).toBe(ids.length);
    expect(once(ids, 'western-astrology:planet')).toBe(1);
    for (const own of ['planet:sun', 'planet:moon']) expect(once(ids, own), own).toBe(1);
    for (const none of [
      'planet:mercury',
      'planet:venus',
      'planet:mars',
      'planet:jupiter',
      'planet:saturn',
    ])
      expect(once(ids, none), `${none} has no entry; the group stands for it`).toBe(0);
  });
});

test.describe('the 八字 pictures', () => {
  test('stems, branches and elements are not marks: their entries are in the legend, once each, under the kind of mark; the sky ring has a Mercury (i)', async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    await diary.updateSettings({ beginner_mode: true });
    const mira = await person(diary, 'Mira Chart');
    const tab = await openChart(page, mira.id, 'bazi');
    const [pillars, sky] = [tab.locator('figure').nth(0), tab.locator('figure').nth(1)];

    // The marks of the pillars picture are the four pillars and the 大运 cells; none is a stem, a branch or an element.
    const keys = await pillars
      .locator('[data-mark]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-mark') ?? ''));
    expect(keys.length).toBeGreaterThan(4);
    for (const key of keys)
      expect(key, key).toMatch(/^bazi\.(pillar\.(year|month|day|hour)|dayun\.\d+)$/);
    await pin(pillars, 'bazi.pillar.day');
    await expect(pillars.getByRole('button', { name: 'About Day pillar' })).toBeVisible();

    const { panel, ids } = await legendIds(pillars);
    expect(new Set(ids).size, `no entry twice: ${ids.join(' ')}`).toBe(ids.length);
    for (const group of ['bazi-concept:天干', 'bazi-concept:地支', 'bazi-concept:五行'])
      expect(once(ids, group), group).toBe(1);
    // Under the kind of mark that uses it, with the guide footer; the 天干 text is the guide's own.
    const stems = panel.getByRole('group', { name: 'Heavenly stems' });
    await expect(stems.getByRole('link', { name: 'Tiangan (heavenly stems)' })).toHaveAttribute(
      'href',
      `${GLOSSARY}bazi-concept:天干`,
    );
    await expect(stems.locator('dd').first()).not.toBeEmpty();
    await expect(panel).toContainText(
      'From the guide: Bazi glossary. Explains a term, not a reading of your chart.',
    );
    // No stem, branch or element id is listed: they have no entry of their own.
    for (const id of ids) expect(id, id).not.toMatch(/^bazi-(stem|branch|element):/);

    // The sky ring: the 节气 entry once (立春 has its own), the branch entry once, the planet entry once for Mercury to Saturn.
    const skyIds = (await legendIds(sky)).ids;
    expect(new Set(skyIds).size, `no entry twice: ${skyIds.join(' ')}`).toBe(skyIds.length);
    for (const id of [
      'bazi-concept:节气',
      'bazi-solar-term:立春',
      'bazi-concept:地支',
      'western-astrology:planet',
      'planet:sun',
      'planet:moon',
    ])
      expect(once(skyIds, id), id).toBe(1);
    await pin(sky, 'bazi.sky.body.mercury');
    const about = sky.getByRole('button', { name: /^About .+ \(see Planet \(in a chart\)\)$/ });
    await expect(about).toBeVisible();
    await about.click();
    await expect(await controlled(about)).toContainText(
      'From the guide: Western astrology glossary.',
    );
  });
});

test('the 紫微 chart: the 辅星 and 杂曜 entries are listed once each; the stars are not marks', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await diary.updateSettings({ beginner_mode: true });
  const mira = await person(diary, 'Mira Chart');
  const fig = (await openChart(page, mira.id, 'ziwei')).locator('figure');
  const keys = await fig
    .locator('[data-mark]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-mark') ?? ''));
  expect(keys.length).toBe(12);
  for (const key of keys) expect(key, key).toMatch(/^ziwei\.palace\./);

  await pin(fig, 'ziwei.palace.午'); // 2000-08-16 04:00, female: the 命宫 palace
  await expect(fig.getByRole('button', { name: 'About 命宫' })).toBeVisible();
  const { panel, ids } = await legendIds(fig);
  expect(new Set(ids).size, `no entry twice: ${ids.join(' ')}`).toBe(ids.length);
  expect(once(ids, 'ziwei:辅星')).toBe(1);
  expect(once(ids, 'ziwei:杂曜')).toBe(1);
  expect(ids.filter((i) => i.startsWith('ziwei-star:')).length).toBeGreaterThan(0); // the 主星 each have an entry of their own
  await expect(panel).toContainText(
    'From the guide: Zi Wei Dou Shu glossary. Explains a term, not a reading of your chart.',
  );
});

test('with Beginner mode off, the charts ask for no guide, group or not, and draw no (i) and no legend', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await diary.updateSettings({ beginner_mode: false });
  const mira = await person(diary, 'Mira Chart');
  const seen = guideRequests(page);
  for (const tab of ['western', 'ziwei', 'bazi'] as ChartTab[]) {
    const figures = (await openChart(page, mira.id, tab)).locator('figure');
    for (let i = 0; i < (await figures.count()); i++) {
      const first = figures.nth(i).locator('[data-mark]').first();
      await first.focus();
      await first.press('Enter');
      await expect(figures.nth(i).locator('[data-hint]')).toHaveCount(0);
      await expect(legendOf(figures.nth(i))).toHaveCount(0);
    }
  }
  await page.waitForLoadState('networkidle');
  expect(seen, 'no guide request from any chart with the mode off').toEqual([]);
});

test('the group (i) and the legend keep axe clean: light, dark and a 390 px phone; the accessible name is Chinese in Chinese', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await diary.updateSettings({ beginner_mode: true });
  const mira = await person(diary, 'Mira Chart');
  for (const mode of ['light', 'dark', 'phone'] as const) {
    await page.emulateMedia({ colorScheme: mode === 'dark' ? 'dark' : 'light' });
    await page.setViewportSize(
      mode === 'phone' ? { width: 390, height: 844 } : { width: 1280, height: 900 },
    );
    const fig = (await openChart(page, mira.id, 'western')).locator('figure');
    await legendIds(fig); // opens the legend
    await pin(fig, 'western.body.mercury');
    const hint = fig.getByRole('button', { name: 'About Mercury (see Planet (in a chart))' });
    await expect(hint).toBeVisible();
    await hint.click();
    await clean(page, `${mode} western legend open, group (i) open`);
    await page.keyboard.press('Escape');
  }
  await diary.updateSettings({ ui_locale: 'zh-CN' });
  const fig = (await openChart(page, mira.id, 'western')).locator('figure');
  await pin(fig, 'western.body.mercury');
  await expect(fig.getByRole('button', { name: /^关于“.+（见.+）”$/ })).toBeVisible();
});
