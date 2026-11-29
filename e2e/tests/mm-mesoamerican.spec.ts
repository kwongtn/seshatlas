// MM.3a (SPEC §12.9, contract 5.9 item 9 and 6.1) in the browser: the Mesoamerican calendars tab is off until its switch
// (`charts.mesoamerican.enabled`) is on, then shows the Long Count and the Calendar Round of the one published fixture
// (2012-12-21 = 13.0.0.0.0 and 4 Ajaw 3 K'ank'in under 584283, SPEC §12.9) as tables with the fixed footer, no picture until "Picture
// and table" is chosen (MM.D, wave 1: the Print view link and "Save as a picture" are on the tab since; the picture itself is covered
// by mm-cycles-pictures.spec.ts); it copies as text through the chart gate (never under `strip`); the typed states say what is missing; the K'iche'
// display option adds a name; all four tabs work with the keyboard alone, on a phone and under axe; switching it off again
// removes the tab, the API state and a stored snapshot. Nothing here interprets a chart (P2).
import type { Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { BORN, person } from '../harness/m6.js';
import { animationsDone } from '../harness/ui.js';

const FOOTER = (id: string) =>
  `Computed by ${id} v1. This is a calculation, not an interpretation.`;
/** 2012-12-21 (the end of the 13th baktun) in the owner's zone; the time of day is never read. */
const FIXTURE = { ...BORN, datetime: '2012-12-21T10:00:00+08:00' } as const;
const DATE_ONLY = { ...FIXTURE, datetime: '2012-12-21T00:00:00+08:00', time_known: 'date_only' };

const section = (page: Page) => page.getByRole('region', { name: 'Birth charts' });
const tabs = (page: Page) => section(page).getByRole('tab');
const mmTab = (page: Page) => section(page).getByRole('tab', { name: /^Mesoamerican calendars/ });
const panel = (page: Page) => section(page).getByRole('tabpanel');
/** One block of the Mesoamerican tab (`long_count`, `calendar_round`, ...). */
const block = (page: Page, key: string) => panel(page).locator(`[data-section="${key}"]`);

const charts = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });
const SAVED = 'Chart settings saved. Charts are recalculated when you open them.';

interface ChartRow {
  provider_id: string;
  status: string;
  reason: string | null;
  payload: { options: { show_kiche: boolean } } | null;
  rendered_text?: { en: string };
}
const apiCharts = async (diary: Diary, id: string) =>
  (await diary.get<{ charts: ChartRow[] }>(`/api/entities/${id}/charts`)).charts;
const apiMm = async (diary: Diary, id: string) =>
  (await apiCharts(diary, id)).find((c) => c.provider_id === 'mesoamerican');
const detail = (diary: Diary, id: string) =>
  diary.get<{
    chart_states: { provider_id: string; status: string }[];
    derived_charts: { provider_id: string }[];
    left_system: { exports: unknown[] };
  }>(`/api/entities/${id}`);
/** The switch, through the real settings route (`PATCH /api/settings/charts` merges the `mesoamerican` group). */
const mesoamerican = (diary: Diary, body: Record<string, unknown>) =>
  diary.send('PATCH', '/api/settings/charts', { mesoamerican: body });
const on = (diary: Diary) => mesoamerican(diary, { enabled: true });

/** The person page with the Mesoamerican tab open (the tab must be there). */
async function openMm(page: Page, id: string) {
  await openApp(page, `/entities/${id}`);
  await mmTab(page).click();
  await expect(mmTab(page)).toHaveAttribute('aria-selected', 'true');
  return panel(page);
}

test('while the switch is off there is no Mesoamerican tab, and the API has no state for it', async ({
  page,
  diary,
}) => {
  const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
  expect(
    (await diary.get<{ mesoamerican: { enabled: boolean } }>('/api/settings/charts')).mesoamerican
      .enabled,
  ).toBe(false);
  expect(await apiMm(diary, born.id)).toBeUndefined();
  const d = await detail(diary, born.id);
  expect(d.chart_states.map((s) => s.provider_id)).not.toContain('mesoamerican');
  expect(d.derived_charts.map((s) => s.provider_id)).not.toContain('mesoamerican');

  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
  ]);
  await expect(section(page)).not.toContainText('Mesoamerican');
});

test('switched on: the tab shows the Long Count and the Calendar Round of 2012-12-21, the footer, and no picture while the tab is a Table', async ({
  page,
  diary,
}) => {
  const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
  const dateOnly = await person(diary, 'Dee Dateonly', { birth: DATE_ONLY });
  await on(diary);

  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
    'Mesoamerican calendars',
  ]);
  await mmTab(page).click();
  const mm = panel(page);
  // The published fixture, in the page's own tables (SPEC §12.9).
  await expect(
    block(page, 'long_count').getByRole('row', { name: 'Long Count 13.0.0.0.0' }),
  ).toBeVisible();
  await expect(
    block(page, 'long_count').getByRole('row', { name: 'Correlation 584283' }),
  ).toBeVisible();
  await expect(
    block(page, 'calendar_round').getByRole('row', { name: "Tzolk'in 4 Ajaw" }),
  ).toBeVisible();
  await expect(
    block(page, 'calendar_round').getByRole('row', { name: "Haab 3 K'ank'in" }),
  ).toBeVisible();
  // The nine blocks (MM.D, R-3a4: the Dreamspell count is the ninth), in the payload's order, then the pack line and the fixed footer.
  await expect(mm.locator('[data-section]')).toHaveCount(9);
  await expect(mm).toContainText(/Chart-data pack: [\s\S]*School: /);
  await expect(mm).toContainText(FOOTER('mesoamerican'));
  // No picture while the tab is a Table (the default). The Print view link and "Save as a picture" flipped by design (MM.D, wave 1: the
  // tab has a picture now, approved in the diagrams status 4.4): they are on the tab, once each. The K'iche' name is off by default.
  await expect(mm.locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  await expect(mm.getByRole('link', { name: 'Print view' })).toHaveCount(1);
  await expect(mm.getByRole('button', { name: 'Save as a picture' })).toHaveCount(1);
  await expect(mm).not.toContainText("Ajpu'");
  await expect(mm.getByRole('note').filter({ hasText: 'Not shown yet' })).toHaveCount(0);

  // The API says the same, and the stored snapshot is there for the entry.
  const row = await apiMm(diary, born.id);
  expect(row).toMatchObject({ status: 'ok', reason: null });
  expect(row?.rendered_text?.en).toContain("4 Ajaw 3 K'ank'in");
  expect(row?.rendered_text?.en).toContain('13.0.0.0.0');
  expect((await detail(diary, born.id)).derived_charts.map((s) => s.provider_id)).toContain(
    'mesoamerican',
  );

  // Only the date is read: a date-only birth gives the same chart, with no "approximate time" note.
  await openMm(page, dateOnly.id);
  await expect(
    block(page, 'long_count').getByRole('row', { name: 'Long Count 13.0.0.0.0' }),
  ).toBeVisible();
  await expect(panel(page)).not.toContainText(/approximate/i);
});

test('copy as text: the clipboard holds the server text with the footer, and the copy is recorded', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the clipboard (a Chromium permission)');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
  await on(diary);
  await openMm(page, born.id);
  const charts = section(page);

  await charts.getByRole('combobox', { name: 'Language of the copied text' }).selectOption('en');
  await charts.getByRole('button', { name: 'Copy as Markdown' }).click();
  await page
    .getByRole('dialog', { name: 'Copy this chart as text?' })
    .getByRole('button', { name: 'Copy', exact: true })
    .click();
  await expect(page.getByText('Copied as Markdown.').first()).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());

  const served = (await apiMm(diary, born.id))?.rendered_text?.en;
  expect(copied).toBe(served);
  expect(copied).toContain('13.0.0.0.0');
  expect(copied).toContain("4 Ajaw 3 K'ank'in");
  expect(copied).not.toContain("Ajpu'");
  expect(copied.trimEnd().endsWith(FOOTER('mesoamerican'))).toBe(true);
  expect((await detail(diary, born.id)).left_system.exports).toHaveLength(1);
});

test("the K'iche' option, set in Settings > Charts, adds the K'iche' name beside the Maya name and changes no calculation", async ({
  page,
  diary,
}) => {
  const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
  await on(diary);
  await openApp(page, '/settings#charts');
  const kiche = charts(page).getByRole('checkbox', {
    name: "Show the K'iche' name beside the Maya name of a day sign",
  });
  await expect(kiche).not.toBeChecked();
  await kiche.check();
  await charts(page).getByRole('button', { name: 'Save: Charts' }).click();
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(
    (
      await diary.get<{ mesoamerican: { show_kiche: boolean; enabled: boolean } }>(
        '/api/settings/charts',
      )
    ).mesoamerican,
  ).toMatchObject({ enabled: true, show_kiche: true });

  await openMm(page, born.id);
  await expect(
    block(page, 'calendar_round').getByRole('row', { name: "Tzolk'in 4 Ajaw (K'iche': Ajpu')" }),
  ).toBeVisible();
  await expect(
    block(page, 'long_count').getByRole('row', { name: 'Long Count 13.0.0.0.0' }),
  ).toBeVisible();
  const row = await apiMm(diary, born.id);
  expect(row?.payload?.options.show_kiche).toBe(true);
  expect(row?.rendered_text?.en).toContain("4 Ajaw (K'iche': Ajpu') 3 K'ank'in");
});

test('a chart that cannot be had says what is missing in its own words, with the link to the birth field', async ({
  page,
  diary,
}) => {
  const none = await person(diary, 'Nora Nobirth', { birth: null });
  const old = await person(diary, 'Olga Old', {
    birth: { ...FIXTURE, tz: 'UTC', datetime: '1500-06-15T10:00:00+00:00' },
  });
  await on(diary);

  // No birth: the tab is marked "not shown"; the sentence asks for the date only (no time of day).
  await openApp(page, `/entities/${none.id}`);
  await expect(mmTab(page)).toHaveText('Mesoamerican calendars (not shown)');
  await mmTab(page).click();
  const note = panel(page).getByRole('note');
  await expect(note).toContainText('Not shown yet');
  await expect(note).toContainText(
    'No date of birth is recorded. Add the date of birth to see this chart; no time of day is needed.',
  );
  await expect(note.getByRole('link', { name: 'Edit the birth data' })).toHaveAttribute(
    'href',
    `/entities/${none.id}/edit#birth`,
  );
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await apiMm(diary, none.id)).toMatchObject({
    status: 'not_computable',
    reason: 'birth_missing',
    payload: null,
  });

  // A birth in 1500: the supported dates are named, and the 1582 gap sentence of the other charts is not used.
  await openApp(page, `/entities/${old.id}`);
  await mmTab(page).click();
  await expect(panel(page).getByRole('note')).toContainText(
    'This date cannot be calculated: the Mesoamerican calendars are worked out for the dates 1582-10-15 to 2400-12-31, and Seshatlas does not guess outside them. Check the date of birth.',
  );
  await expect(panel(page)).not.toContainText('skipped 5 to 14 October 1582');
  await expect(
    panel(page).getByRole('note').getByRole('link', { name: 'Edit the birth data' }),
  ).toHaveAttribute('href', `/entities/${old.id}/edit#birth`);
  expect(await apiMm(diary, old.id)).toMatchObject({
    status: 'not_computable',
    reason: 'date_out_of_range',
    payload: null,
  });
});

test('the chart gate: no copy under strip, from the settings or from the entry; the page itself still shows the chart', async ({
  page,
  diary,
}) => {
  const born = await person(diary, 'Gil Gated', { birth: FIXTURE });
  await on(diary);
  const copy = () =>
    diary.raw('POST', `/api/entities/${born.id}/charts/copy`, {
      provider_id: 'mesoamerican',
      language: 'en',
    });

  // The clipboard profile is `strip`: the page offers the copy (it does not know the profile), the server refuses and says so.
  await diary.updateSettings({ redaction_defaults: { clipboard: 'strip', file: 'strip' } });
  const refused = await copy();
  expect(refused.ok()).toBe(false);
  expect(await refused.text()).toContain('CHARTS_WITHHELD');
  await openMm(page, born.id);
  await section(page).getByRole('button', { name: 'Copy as Markdown' }).click();
  await page
    .getByRole('dialog', { name: 'Copy this chart as text?' })
    .getByRole('button', { name: 'Copy', exact: true })
    .click();
  await expect(
    page
      .getByText(
        'Nothing was copied. The server did not allow this chart to leave: check the consent for this entry and the redaction settings.',
      )
      .first(),
  ).toBeVisible();
  expect((await detail(diary, born.id)).left_system.exports).toHaveLength(0);

  // The entry's own consent says `strip` (the settings are back to none): the page offers no copy and explains.
  await diary.updateSettings({ redaction_defaults: { clipboard: 'none', file: 'none' } });
  await diary.send('POST', `/api/entities/${born.id}/consent`, {
    llm_export: true,
    redaction_min: 'strip',
  });
  await openMm(page, born.id);
  await expect(section(page).getByRole('button', { name: 'Copy as Markdown' })).toHaveCount(0);
  await expect(panel(page)).toContainText('birth data stays in the app');
  await expect(
    block(page, 'long_count').getByRole('row', { name: 'Long Count 13.0.0.0.0' }),
  ).toBeVisible();
  const again = await copy();
  expect(again.ok()).toBe(false);
  expect(await again.text()).toContain('CHARTS_WITHHELD');
  expect((await detail(diary, born.id)).left_system.exports).toHaveLength(0);
});

const FOUR = [
  { name: /^紫微斗数/, footer: FOOTER('ziwei') },
  { name: /^八字/, footer: FOOTER('bazi') },
  { name: /^Western natal/, footer: FOOTER('western-astrology') },
  { name: /^Mesoamerican calendars/, footer: FOOTER('mesoamerican') },
] as const;

test('all four systems on: the tabs work with the keyboard alone (arrows, wrap, Home, End), and the Mesoamerican tab passes axe', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
  await on(diary);
  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveCount(4);
  await expect(tabs(page).filter({ hasText: '(not shown)' })).toHaveCount(0); // all four can be had
  await expect(section(page).locator('.sk')).toHaveCount(0);

  // Tab leads from the controls above into the tablist, to ONE stop: the selected tab.
  await section(page).getByRole('button', { name: 'Today' }).focus();
  const onTab = () => page.evaluate(() => document.activeElement?.getAttribute('role') === 'tab');
  for (let i = 0; i < 12 && !(await onTab()); i++) await page.keyboard.press('Tab');
  expect(await onTab(), 'Tab reaches the tablist').toBe(true);
  await expect(section(page).locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
  await expect(tabs(page).first()).toBeFocused();

  const at = async (i: number) => {
    const t = tabs(page).nth(i);
    await expect(t).toBeFocused();
    await expect(t).toHaveAttribute('aria-selected', 'true');
    await expect(section(page).locator('[role="tab"][aria-selected="true"]')).toHaveCount(1);
    await expect(panel(page)).toBeVisible();
    await expect(panel(page)).toHaveAttribute(
      'aria-labelledby',
      (await t.getAttribute('id')) ?? '',
    );
    await expect(panel(page)).toContainText(FOUR[i]?.footer ?? '');
    await expect(t).toHaveAccessibleName(FOUR[i]?.name ?? '');
  };
  await at(0);
  for (const i of [1, 2, 3]) {
    await page.keyboard.press('ArrowRight');
    await at(i);
  }
  await page.keyboard.press('ArrowRight'); // wraps to the first
  await at(0);
  await page.keyboard.press('ArrowLeft'); // and back to the last
  await at(3);
  await page.keyboard.press('Home');
  await at(0);
  await page.keyboard.press('End');
  await at(3);
  await page.keyboard.press('ArrowLeft');
  await at(2);
  await page.keyboard.press('End');
  await at(3);

  // Tab goes on into the panel (one stop), and Shift+Tab comes back to the selected tab.
  await page.keyboard.press('Tab');
  await expect(panel(page)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await at(3);

  await expect(
    block(page, 'calendar_round').getByRole('row', { name: "Haab 3 K'ank'in" }),
  ).toBeVisible();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Mesoamerican tab, ${scheme}`).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('four tabs wrap onto more than one line, nothing scrolls sideways, and the Mesoamerican tab passes axe', async ({
    page,
    diary,
  }) => {
    test.setTimeout(90_000);
    const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
    await on(diary);
    await openApp(page, `/entities/${born.id}`);
    await expect(tabs(page)).toHaveCount(4);
    // The tabs wrap (a strip that scrolls would hide one), each stays inside the screen, and the page does not scroll sideways.
    const boxes = await tabs(page).evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top), left: r.left, right: r.right };
      }),
    );
    expect(new Set(boxes.map((b) => b.top)).size, 'tab rows').toBeGreaterThan(1);
    for (const b of boxes) {
      expect(b.left).toBeGreaterThanOrEqual(0);
      expect(b.right).toBeLessThanOrEqual(390);
    }
    expect(
      await section(page)
        .getByRole('tablist')
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    expect(await fitsWidth(page)).toBe(true);

    await mmTab(page).click();
    await expect(
      block(page, 'calendar_round').getByRole('row', { name: "Haab 3 K'ank'in" }),
    ).toBeVisible();
    await expect(panel(page)).toContainText(FOOTER('mesoamerican'));
    // Every table of the tab fits the screen (they wrap their words instead of scrolling).
    expect(
      await panel(page)
        .locator('table')
        .evaluateAll((ts) => ts.every((t) => t.getBoundingClientRect().right <= window.innerWidth)),
    ).toBe(true);
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Mesoamerican tab on a phone').toEqual([]);
  });
});

test('switched off again: the tab, the API state and a stored snapshot are gone from every reader', async ({
  page,
  diary,
}) => {
  const born = await person(diary, 'Mia Maya', { birth: FIXTURE });
  await on(diary);
  await openMm(page, born.id); // the tab is remembered as the last one looked at, and the entry's snapshot is stored
  await expect(panel(page)).toContainText(FOOTER('mesoamerican'));
  expect((await detail(diary, born.id)).derived_charts.map((s) => s.provider_id)).toContain(
    'mesoamerican',
  );

  await mesoamerican(diary, { enabled: false });
  expect(await apiMm(diary, born.id)).toBeUndefined();
  const d = await detail(diary, born.id);
  expect(d.chart_states.map((s) => s.provider_id)).not.toContain('mesoamerican');
  expect(
    d.derived_charts.map((s) => s.provider_id),
    'a stored snapshot of a system that is off',
  ).not.toContain('mesoamerican');

  await page.reload();
  await expect(tabs(page)).toHaveCount(3);
  await expect(section(page)).not.toContainText('Mesoamerican');
  await expect(panel(page)).toBeVisible(); // another tab took its place; the page did not break
  await expect(panel(page)).not.toContainText('13.0.0.0.0');
  // The switch in Settings agrees.
  await openApp(page, '/settings#charts');
  await expect(
    charts(page).getByRole('switch', { name: 'Show the Mesoamerican calendars' }),
  ).not.toBeChecked();

  // On again: the same chart comes back.
  await on(diary);
  await openMm(page, born.id);
  await expect(
    block(page, 'long_count').getByRole('row', { name: 'Long Count 13.0.0.0.0' }),
  ).toBeVisible();
});
