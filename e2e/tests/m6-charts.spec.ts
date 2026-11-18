// Birth charts on the entity page (SPEC §12.4-12.6, ADR-0046/0047/0048): 紫微斗数, 八字 and the western natal chart
// for a person made in the form, with values checked against the verified core fixtures (the iztro sample chart,
// 2000-08-16 04:00 female, derived by hand in packages/core/src/providers/ziwei.test.ts); the as-of date; the palace
// picture and its keyboard (Tab in, arrows, Enter pins, Esc clears); the plain reasons when a chart cannot be had; Copy as Markdown. These are calculations:
// nothing here reads a meaning into them (P2).
import type { Locator, Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { BORN, CHART, person } from '../harness/m6.js';
import { setPersonal } from '../harness/ui.js';

const FOOTER = (id: string) =>
  `Computed by ${id} v1. This is a calculation, not an interpretation.`;

const section = (page: Page) => page.getByRole('region', { name: 'Birth charts' });
const tab = (page: Page, name: RegExp) => section(page).getByRole('tab', { name });
const panel = (page: Page) => section(page).getByRole('tabpanel');

/** The value next to a label in a chart's summary list. */
const fact = (page: Page, term: string): Locator =>
  panel(page)
    .locator('dl > div')
    .filter({ has: page.locator('dt', { hasText: term }) })
    .locator('dd')
    .first();

/** Sets the as-of date and waits for the periods table of that date. */
async function readAsOf(page: Page, date: string) {
  await section(page).getByLabel('Read as of', { exact: true }).fill(date);
  const periods = panel(page).getByRole('table', { name: `Periods read as of ${date}` });
  await expect(periods).toBeVisible({ timeout: 20_000 });
  return periods;
}

test('a person made in the form gets 紫微斗数, 八字 and a western chart; the as-of date moves the periods', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  await diary.updateSettings({ tz: 'Asia/Kuala_Lumpur' });

  // ---- 1. The form: name, gender, a solar birth with an exact time and a place with coordinates ----
  await openApp(page, '/entities/new');
  await page.getByLabel('Name', { exact: true }).fill('Mira Chart');
  await page.getByRole('combobox', { name: 'Gender' }).selectOption('female');
  await page.getByRole('radio', { name: 'Solar (公历)' }).check();
  await page.getByRole('radio', { name: /^Exact time/ }).check();
  await page.getByLabel('Date', { exact: true }).fill('2000-08-16');
  await page.getByLabel('Time', { exact: true }).fill('04:00');
  await page.getByLabel('Place name').fill(BORN.location.name);
  await page.getByLabel('Latitude').fill(String(BORN.location.lat));
  await page.getByLabel('Longitude').fill(String(BORN.location.lon));
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/entities\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Mira Chart' })).toBeVisible();

  // ---- 2. Three tabs, the first one shown; the lead says these are calculations ----
  const charts = section(page);
  await expect(charts).toContainText('These are calculations: Seshatlas does not interpret them.');
  const tabs = charts.getByRole('tablist', { name: 'Chart type' }).getByRole('tab');
  await expect(tabs).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
  ]);
  await expect(tab(page, /紫微斗数/)).toHaveAttribute('aria-selected', 'true');

  // ---- 3. 紫微斗数: the iztro sample chart ----
  await expect(fact(page, '命主')).toHaveText(CHART.soul);
  await expect(fact(page, '身主')).toHaveText(CHART.body);
  await expect(fact(page, '五行局')).toHaveText(CHART.five);
  await expect(fact(page, '干支')).toHaveText(CHART.ganzhi);
  await expect(fact(page, '农历')).toHaveText(CHART.lunar);
  const palaces = panel(page).getByRole('table', { name: /the twelve palaces/ });
  await expect(palaces.getByRole('row')).toHaveCount(13); // header + 12
  // 命宫 sits in 午 with the stem 壬 and 紫微; 身宫 in 戌 (官禄 丙戌); 太阳化禄 on the 子女 palace.
  await expect(palaces.getByRole('row', { name: /^命宫 壬午 紫微 文曲/ })).toBeVisible();
  await expect(
    palaces.getByRole('row', { name: /^官禄 \(身宫 body palace\) 丙戌 廉贞、天府/ }),
  ).toBeVisible();
  await expect(
    palaces.getByRole('row', { name: /^子女 己卯 太阳、天梁 .*太阳化禄/ }),
  ).toBeVisible();
  await expect(panel(page)).toContainText(FOOTER('ziwei'));
  await expect(panel(page)).toContainText('Options used: ');

  // ---- 4. The periods follow the as-of date (2024-06-15: 大限 庚辰 in 夫妻, 流年 甲辰, 流月 庚午, 流日 庚戌) ----
  let periods = await readAsOf(page, '2024-06-15');
  const cells = (name: RegExp) => periods.getByRole('row', { name }).getByRole('cell');
  await expect(cells(/^大限/)).toHaveText(['庚辰', '夫妻 庚辰', '23–32', /太阳化禄/]);
  await expect(cells(/^小限/)).toHaveText(['丙戌', '官禄 丙戌', 'Nominal age 25', /天同化禄/]);
  await expect(cells(/^流年/)).toHaveText(['甲辰', '夫妻 庚辰', /^$/, /廉贞化禄/]);
  await expect(cells(/^流月/)).toHaveText(['庚午', '夫妻 庚辰', /^$/, /太阳化禄/]);
  await expect(cells(/^流日/)).toHaveText(['庚戌', '疾厄 己丑', /^$/, /太阳化禄/]);
  await expect(
    charts.getByRole('status').filter({ hasText: 'Chart read as of 2024-06-15.' }),
  ).toBeAttached();
  // Another date, another decade: at nominal age 34 the 大限 is 己卯 (子女, 33-42).
  periods = await readAsOf(page, '2033-06-15');
  await expect(cells(/^大限/)).toHaveText(['己卯', '子女 己卯', '33–42', /.+/]);
  await expect(cells(/^流年/).first()).toHaveText('癸丑');
  // A date outside 1900-2100 is not sent; the field says why. "Today" goes back to the owner's today.
  await charts.getByLabel('Read as of', { exact: true }).fill('2101-01-01');
  await expect(charts.getByText('Choose a date between 1900-01-01 and 2100-12-31.')).toBeVisible();
  await charts.getByRole('button', { name: 'Today' }).click();
  await expect(charts.getByLabel('Read as of', { exact: true })).not.toHaveValue('2101-01-01');
  await expect(charts.getByLabel('Read as of', { exact: true })).not.toHaveValue('2033-06-15');

  // ---- 5. 八字: 庚辰 甲申 丙午 庚寅, the day master 丙 (yang fire), a backward luck run with 辛巳 current in 2024 ----
  await tab(page, /八字/).click();
  await charts.getByLabel('Read as of', { exact: true }).fill('2024-06-15');
  await expect(fact(page, '流年')).toContainText('2024 甲辰');
  const pillars = panel(page).getByRole('table', { name: /the four pillars/ });
  await expect(
    pillars.getByRole('row', { name: /^干支 · stem and branch/ }).getByRole('cell'),
  ).toHaveText(CHART.pillars);
  await expect(fact(page, '日主')).toHaveText(CHART.dayMaster);
  const counts = panel(page).getByRole('table', { name: /element counts/ });
  await expect(counts.getByRole('row', { name: /^金\D*3\D*4/ })).toBeVisible(); // eight characters 3, with hidden stems 4
  await expect(counts.getByRole('row', { name: /^水\D*0\D*2/ })).toBeVisible();
  await expect(panel(page)).toContainText('Run backward (逆行).');
  await expect(
    panel(page)
      .getByRole('table', { name: /luck cycles/ })
      .getByRole('row', { name: /^辛巳\s+\(current\)/ }),
  ).toBeVisible();
  await expect(panel(page)).toContainText(FOOTER('bazi'));

  // ---- 6. Western natal: the Sun was in Leo; the houses are there (Swiss Ephemeris, M6.1), else the page says why not ----
  await tab(page, /Western natal/).click();
  await expect(
    panel(page)
      .getByRole('table', { name: 'Houses (Placidus)' })
      .or(panel(page).getByText(/The Swiss Ephemeris is not in use/)),
  ).toBeVisible();
  const natal = panel(page).getByRole('table', { name: 'Natal planets' });
  await expect(natal.getByRole('row', { name: /^Sun Leo 23\.2\d°/ })).toBeVisible();
  await expect(panel(page).getByRole('table', { name: /^Planets on / })).toBeVisible();
  await expect(panel(page)).toContainText(FOOTER('western-astrology'));
});

test('the palace picture says what the table says, keeps the table, and works with the keyboard alone', async ({
  page,
  diary,
}) => {
  const mira = await person(diary, 'Mira Chart');
  await openApp(page, `/entities/${mira.id}`);
  const charts = section(page);
  const palaces = panel(page).getByRole('table', { name: /the twelve palaces/ });
  await expect(palaces).toBeVisible();
  // The table is the source: read it first.
  const table = await palaces.locator('tbody tr').evaluateAll((trs) =>
    trs.map((tr) => ({
      palace: tr.querySelector('th')?.textContent?.trim() ?? '',
      cells: [...tr.querySelectorAll('td')].map((td) => td.textContent?.trim() ?? ''),
    })),
  );
  expect(table).toHaveLength(12);

  await charts.getByRole('radio', { name: 'Picture and table' }).check();
  const fig = panel(page).locator('figure');
  await expect(fig).toBeVisible();
  await expect(palaces).toBeVisible(); // the table stays as the text twin
  const mark = (name: string) =>
    fig.getByRole('button', { name: new RegExp(`^${name.replace(/[()]/g, '\\$&')} `) });
  await expect(fig.locator('[data-mark]')).toHaveCount(12);

  // Same words in both: each mark is named by its table row (palace, stem and branch, then every non-empty column).
  for (const r of table) {
    const [ganzhi, ...columns] = r.cells;
    const label = (await mark(r.palace).getAttribute('aria-label')) ?? '';
    expect(label, r.palace).toContain(ganzhi ?? '');
    for (const c of columns.filter(Boolean)) expect(label, r.palace).toContain(c);
  }
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0); // nothing is pinned for the person

  // Tab leads into the picture (after its own controls) to ONE stop, 命宫; the arrow keys follow the grid.
  await charts.getByRole('radio', { name: 'Picture and table' }).focus();
  const onMark = () => page.evaluate(() => document.activeElement?.hasAttribute('data-mark'));
  for (let i = 0; i < 12 && !(await onMark()); i++) await page.keyboard.press('Tab');
  await expect(mark('命宫')).toBeFocused();
  await expect(fig.locator('[data-mark][tabindex="0"]')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(mark('父母')).toBeFocused(); // 未
  await page.keyboard.press('ArrowRight');
  await expect(mark('福德')).toBeFocused(); // 申, the top right corner
  await page.keyboard.press('ArrowRight');
  await expect(mark('福德')).toBeFocused(); // nothing further right
  await page.keyboard.press('ArrowDown');
  await expect(mark('田宅')).toBeFocused(); // 酉
  await page.keyboard.press('ArrowLeft'); // the centre holds no palace: the arrow goes on to 辰 at the left edge
  await expect(mark('夫妻')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(mark('命宫')).toBeFocused();
  await page.keyboard.press('ArrowDown'); // the centre is skipped: 疾厄 (丑) is two rows down
  await expect(mark('疾厄')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(mark('财帛')).toBeFocused(); // 寅 (bottom left)
  await page.keyboard.press('ArrowUp');
  await expect(mark('子女')).toBeFocused(); // 卯, one up the left column
  await expect(fig.locator('[data-mark][tabindex="0"]')).toHaveCount(1);
  await expect(mark('子女')).toHaveAttribute('tabindex', '0');

  // Enter pins: the palace and its 三方四正 (午 with 子, 寅 and 戌) are lit, the rest dim, and the live line says so.
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(mark('命宫')).toHaveAttribute('aria-pressed', 'true');
  const frame = (branch: string) => fig.locator(`[data-key="ziwei.palace.${branch}.frame"]`);
  for (const b of ['午', '子', '寅', '戌']) await expect(frame(b)).toHaveClass(/\blit\b/);
  for (const b of ['未', '辰', '亥']) await expect(frame(b)).toHaveClass(/\bdim\b/);
  await expect(fig.locator('[aria-live="polite"]')).toContainText('Pinned: 命宫');
  // 飞化 lines are off until asked for; then they leave the pinned palace.
  await expect(fig.locator('[data-layer="flying"]')).toBeHidden();
  await fig.getByRole('checkbox', { name: /飞化 lines/ }).check();
  await expect(fig.locator('[data-layer="flying"]')).toBeVisible();
  expect(await serious(page), 'pinned, with 飞化 lines').toEqual([]);
  await mark('命宫').focus();
  await page.keyboard.press('Escape');
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);
  await expect(fig.locator('.lit, .dim')).toHaveCount(0);
  await expect(fig.locator('[data-key^="ziwei.flying"]')).toHaveCount(0);

  // A click pins too, and a click on the picture's background (its centre) clears; the period switch changes the names.
  await mark('田宅').click();
  await expect(mark('田宅')).toHaveAttribute('aria-pressed', 'true');
  await fig.locator('[data-key="ziwei.centre.title"]').click({ force: true });
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);
  await fig.getByRole('radio', { name: /流年/ }).check();
  await expect(fig.locator('[data-key="ziwei.centre.period"]')).toContainText('流年');
  expect(await serious(page), 'the picture, 流年').toEqual([]);

  // The choice is remembered on this device.
  await page.reload();
  await expect(section(page).getByRole('radio', { name: 'Picture and table' })).toBeChecked();
  await section(page).getByRole('radio', { name: 'Table', exact: true }).check();
  await expect(panel(page).locator('figure')).toHaveCount(0);
  await expect(panel(page).getByRole('table', { name: /the twelve palaces/ })).toBeVisible();
});

test('a chart that cannot be had says why in plain words and links to the field; no error is raised', async ({
  page,
  diary,
}) => {
  const dateOnly = await person(diary, 'Dana Dateonly', {
    birth: {
      calendar: 'solar',
      datetime: '2000-08-16T00:00:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'date_only',
    },
  });
  const noGender = await person(diary, 'Gus Nogender', { gender: null });
  const none = await person(diary, 'Nora Nobirth', { birth: null });

  // ---- Unknown birth time: every tab is marked "not shown" and explains; the link goes to the birth field ----
  await openApp(page, `/entities/${dateOnly.id}`);
  const charts = section(page);
  await expect(charts.getByRole('tab')).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu (not shown)',
    '八字 · Four Pillars (not shown)',
    'Western natal (not shown)',
  ]);
  const reason =
    'The birth time is not known. Add the birth time (exact or approximate) to see this chart; Seshatlas never guesses one.';
  for (const name of [/紫微斗数/, /八字/, /Western natal/]) {
    await tab(page, name).click();
    await expect(panel(page).getByRole('note')).toContainText('Not shown yet');
    await expect(panel(page).getByRole('note')).toContainText(reason);
  }
  // Calm: no alert, no toast, no failure text, nothing asked for the chart itself.
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText(/could not be loaded|went wrong/i)).toHaveCount(0);
  await expect(charts.getByLabel('Read as of', { exact: true })).toHaveCount(0);
  await expect(charts.getByRole('button', { name: 'Copy as Markdown' })).toHaveCount(0);
  await panel(page).getByRole('link', { name: 'Edit the birth data' }).click();
  await expect(page).toHaveURL(new RegExp(`/entities/${dateOnly.id}/edit#birth$`));
  await expect(page.getByRole('radio', { name: 'Solar (公历)' })).toBeChecked();
  await expect(page.locator('#birth')).toBeInViewport();

  // ---- No birth data at all ----
  await openApp(page, `/entities/${none.id}`);
  await expect(panel(page)).toContainText('No birth data is recorded. Add the birth date and time');

  // ---- Gender missing: the western chart (it needs none) is shown first; 紫微 and 八字 ask for it ----
  await openApp(page, `/entities/${noGender.id}`);
  await expect(tab(page, /Western natal$/)).toHaveAttribute('aria-selected', 'true');
  await expect(panel(page).getByRole('table', { name: 'Natal planets' })).toBeVisible();
  await expect(charts.getByRole('tab')).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu (not shown)',
    '八字 · Four Pillars (not shown)',
    'Western natal',
  ]);
  await tab(page, /紫微斗数/).click();
  await expect(panel(page).getByRole('note')).toContainText(
    'This chart needs the gender. Add it to see this chart.',
  );
  await expect(page.getByRole('alert')).toHaveCount(0);
  // Fix it where the link says: choose a gender, save, and the chart is there.
  await panel(page).getByRole('link', { name: 'Edit the gender' }).click();
  await expect(page).toHaveURL(new RegExp(`/entities/${noGender.id}/edit$`));
  await page.getByRole('combobox', { name: 'Gender' }).selectOption('male');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(new RegExp(`/entities/${noGender.id}$`));
  await expect(fact(page, '五行局')).toHaveText(CHART.five);
  await tab(page, /八字/).click();
  await expect(panel(page)).toContainText('Run forward (顺行).'); // a male chart of a 庚 year: yang male
});

test('Copy as Markdown: a confirm step, a language, and the clipboard holds what the server rendered', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the clipboard (a Chromium permission)');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const mira = await person(diary, 'Mira Chart');
  await openApp(page, `/entities/${mira.id}`);
  const charts = section(page);
  await readAsOf(page, '2024-06-15');

  // Nothing is copied by choosing a language, nor by cancelling.
  await charts.getByRole('combobox', { name: 'Language of the copied text' }).selectOption('en');
  await charts.getByRole('button', { name: 'Copy as Markdown' }).click();
  const dialog = page.getByRole('dialog', { name: 'Copy this chart as text?' });
  await expect(dialog).toContainText(
    'The text holds the birth data and the calculated chart of Mira Chart.',
  );
  await expect(dialog).toContainText('Seshatlas records the copy under');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(charts.getByRole('button', { name: 'Copy as Markdown' })).toBeFocused();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate(() => navigator.clipboard.writeText('untouched'));

  await charts.getByRole('button', { name: 'Copy as Markdown' }).click();
  await dialog.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.getByText('Copied as Markdown.').first()).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());

  // Exactly the server's Markdown (English headings, the chart's own star names), ending with the fixed footer.
  const served = await diary.get<{
    charts: { provider_id: string; rendered_text: { en: string } }[];
  }>(`/api/entities/${mira.id}/charts?as_of=2024-06-15`);
  const ziwei = served.charts.find((c) => c.provider_id === 'ziwei')?.rendered_text.en;
  expect(copied).toBe(ziwei);
  expect(copied).toContain('木三局');
  expect(copied.trimEnd().endsWith(FOOTER('ziwei'))).toBe(true);

  // The same for another tab and another language.
  await tab(page, /八字/).click();
  await charts.getByRole('combobox', { name: 'Language of the copied text' }).selectOption('zh-TW');
  await charts.getByRole('button', { name: 'Copy as Markdown' }).click();
  await dialog.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.getByText('Copied as Markdown.').first()).toBeVisible();
  const bazi = served.charts.find((c) => c.provider_id === 'bazi')?.rendered_text as Record<
    string,
    string
  >;
  // The first toast may still be on screen, so wait for the clipboard itself, not for a toast.
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(bazi['zh-TW']);
});

test('a slow answer does not rewrite the date the person is still typing', async ({
  page,
  diary,
}) => {
  // Regression: the answer for the last valid date used to be written back into the field, so typing a year
  // digit by digit (the half-typed years are not valid dates) lost the digits typed meanwhile.
  const mira = await person(diary, 'Mira Chart');
  await openApp(page, `/entities/${mira.id}`);
  await expect(panel(page).getByRole('table', { name: /the twelve palaces/ })).toBeVisible();
  await page.route(/\/api\/entities\/[^/]+\/charts\?as_of=/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  const asOf = section(page).getByLabel('Read as of', { exact: true });
  const asked = page.waitForRequest(/\/charts\?as_of=2025-03-04/);
  await asOf.fill('2025-03-04'); // valid: asked for (after the pause), answered slowly
  await asked;
  await asOf.fill('1800-03-04'); // the person goes on typing: not a valid date yet, nothing is asked
  await expect(
    section(page).getByText('Choose a date between 1900-01-01 and 2100-12-31.'),
  ).toBeVisible();
  // The answer for 2025-03-04 arrives meanwhile and is shown, but the field keeps what is being typed.
  await expect(
    panel(page).getByRole('table', { name: 'Periods read as of 2025-03-04' }),
  ).toBeVisible();
  await expect(asOf).toHaveValue('1800-03-04');
});

test('typing a date asks the server once, not for every valid half-typed date', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const mira = await person(diary, 'Mira Chart');
  await openApp(page, `/entities/${mira.id}`);
  await expect(panel(page).getByRole('table', { name: /the twelve palaces/ })).toBeVisible();
  const asked: string[] = [];
  page.on('request', (r) => {
    const m = /\/charts\?as_of=(\d{4}-\d{2}-\d{2})/.exec(r.url());
    if (m) asked.push(m[1] as string);
  });
  // Year first (what the date field of this suite's Chromium takes): 2, 20, 202 are not valid dates, but the typing is slow enough to matter.
  const asOf = section(page).getByLabel('Read as of', { exact: true });
  await asOf.focus();
  await page.keyboard.type('20240615', { delay: 25 });
  await expect(asOf).toHaveValue('2024-06-15');
  await expect(
    panel(page).getByRole('table', { name: 'Periods read as of 2024-06-15' }),
  ).toBeVisible({ timeout: 30_000 });
  expect(asked).toEqual(['2024-06-15']);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the palaces and the periods are blocks you can read; nothing hides behind a sideways scroll', async ({
    page,
    diary,
  }) => {
    test.setTimeout(90_000);
    const mira = await person(diary, 'Mira Chart');
    await openApp(page, `/entities/${mira.id}`);
    // A grid chosen on a wide screen earlier does not matter here: the phone shows the blocks.
    await setPersonal(page, 'seshatlas.charts.ziwei.view', 'grid');
    await page.reload();
    const charts = section(page);
    const palaces = charts.getByRole('list', { name: /the twelve palaces/ });
    await expect(palaces.getByRole('listitem')).toHaveCount(12);
    // 命宫 sits in 午 (壬午) with 紫微 and 文曲, and both are on screen; so is 官禄 with the body-palace mark and 廉贞.
    const soul = palaces
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { name: /^命宫/ }) });
    await soul.scrollIntoViewIfNeeded();
    await expect(soul).toContainText('壬午');
    await expect(soul.getByText('紫微', { exact: true })).toBeInViewport();
    await expect(soul.getByText('文曲', { exact: true })).toBeVisible();
    const career = palaces
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { name: /^官禄/ }) });
    await expect(career.getByRole('heading')).toContainText('身宫 body palace');
    await expect(career.getByRole('heading')).toContainText('丙戌');
    await expect(career).toContainText('廉贞、天府');
    // The table is not offered (the blocks are its twin). The picture is, in a region of its own that scrolls sideways
    // (so the page does not), with zoom buttons; its marks are focusable and its skip link leads to the blocks.
    await expect(charts.getByRole('table', { name: /the twelve palaces/ })).toHaveCount(0);
    await expect(charts.getByRole('radio', { name: 'Picture and table' })).toBeChecked();
    const fig = charts.locator('figure');
    await expect(fig.locator('[data-mark]')).toHaveCount(12);
    const region = fig.getByRole('region', { name: /^Palace picture/ });
    expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await expect(fig.getByRole('button', { name: '2×' })).toBeVisible();
    const inside = await palaces
      .getByRole('listitem')
      .evaluateAll((items) =>
        items.every((el) => el.getBoundingClientRect().right <= window.innerWidth),
      );
    expect(inside).toBe(true);
    expect(await fitsWidth(page)).toBe(true);

    // The periods are blocks too (2024-06-15: 大限 庚辰 in 夫妻, 23-32).
    await charts.getByLabel('Read as of', { exact: true }).fill('2024-06-15');
    const periods = charts.getByRole('list', { name: 'Periods read as of 2024-06-15' });
    await expect(periods.getByRole('listitem')).toHaveCount(5, { timeout: 30_000 });
    const decadal = periods.getByRole('listitem').first();
    await expect(decadal.getByRole('heading')).toContainText('大限');
    await expect(decadal.getByRole('heading')).toContainText('庚辰');
    await expect(decadal).toContainText('夫妻 庚辰');
    await expect(decadal).toContainText('23–32');
    await expect(decadal).toContainText('太阳化禄');
    expect(await fitsWidth(page)).toBe(true);

    // 八字: the pillars and the luck cycles are blocks as well, with the current cycle marked.
    await tab(page, /八字/).click();
    const pillars = charts.getByRole('list', { name: /the four pillars/ });
    await expect(pillars.getByRole('listitem')).toHaveCount(4);
    await expect(pillars).toContainText('庚辰');
    await expect(charts.getByRole('listitem').filter({ hasText: '辛巳' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    // Western: every column fits; no table needs a sideways scroll.
    await tab(page, /Western natal/).click();
    await expect(panel(page).getByRole('table', { name: 'Natal planets' })).toBeVisible();
    await expect(charts.locator('[role="region"][tabindex="0"]')).toHaveCount(0);
    expect(await fitsWidth(page)).toBe(true);
  });
});
