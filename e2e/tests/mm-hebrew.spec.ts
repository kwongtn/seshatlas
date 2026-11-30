// MM.3b (SPEC §12.10, contract 5.9 item 9 and 6.2) in the browser: the Hebrew date tab is off until its switch
// (`charts.hebrew.enabled`) is on, then shows the date of the one published fixture (2026-11-18 = 8 Kislev 5787, the plan's lead),
// the day of the Omer count and, when a dating is chosen, one of the 72 names, as small tables with the fixed footer; the picture of the year, its
// print view and "Save as a picture" are in mm-wave2-pictures.spec.ts (the tab opens as a Table). The typed states say what is missing, with the exact fix; `day_begins: sunset` moves the date on at sunset at
// the birth place and never falls back to midnight; the copy goes through the chart gate and, for a sunset date, through the place
// gate (the date and the Omer day are left out, in words, when the place may not leave). All five tabs work with the keyboard
// alone, on a phone and under axe; switching it off again removes the tab, the API state and a stored snapshot. Nothing here
// interprets a chart (P2).
import type { Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { BORN, person } from '../harness/m6.js';
import { animationsDone } from '../harness/ui.js';

const FOOTER = (id: string) =>
  `Computed by ${id} v1. This is a calculation, not an interpretation.`;
/** The core's own line for a part left out of an export (the web wording of the same fact ends with a full stop). */
const NOT_SHOWN =
  'Not shown: the date turns at sunset, which depends on the birth place, and the birth place is not part of this export';

/** 2026-11-18 in Kuala Lumpur: 8 Kislev 5787 (a leap year), outside the Omer count; the quinary of the Sun is 48 (Mihael). */
const FIXTURE = { ...BORN, datetime: '2026-11-18T10:00:00+08:00' } as const;
/** 2026-05-21: 5 Sivan 5786 (a common year), day 49 of the Omer count. */
const OMER_49 = { ...BORN, datetime: '2026-05-21T10:00:00+08:00' } as const;
const DATE_ONLY = { ...FIXTURE, datetime: '2026-11-18T00:00:00+08:00', time_known: 'date_only' };
/** Born after the sunset of Kuala Lumpur (about 19:10) on 2026-05-20: 4 Sivan by the calendar day, 5 Sivan (Omer 49) by the sunset. */
const AFTER_SUNSET = { ...BORN, datetime: '2026-05-20T20:00:00+08:00' } as const;
/** Jerusalem, 2026-11-18: the sunset is about 16:38 local (UTC+2), so 16:30 is still 8 Kislev and 16:50 is already 9 Kislev. */
const JERUSALEM = {
  calendar: 'solar',
  tz: 'Asia/Jerusalem',
  time_known: 'exact',
  location: { name: 'Jerusalem', lat: 31.7683, lon: 35.2137 },
} as const;
const JERUSALEM_BEFORE = { ...JERUSALEM, datetime: '2026-11-18T16:30:00+02:00' } as const;
const JERUSALEM_AFTER = { ...JERUSALEM, datetime: '2026-11-18T16:50:00+02:00' } as const;
/** Tromso at midsummer: the Sun does not set (polar day), so the sunset rule has no answer. */
const TROMSO = {
  calendar: 'solar',
  datetime: '2026-06-21T12:00:00+02:00',
  tz: 'Europe/Oslo',
  time_known: 'exact',
  location: { name: 'Tromso', lat: 69.65, lon: 18.96 },
} as const;
/** The Sun passes 0 degrees Aries inside 2026-03-20 (UT): the quinaries 72 and 1 share that civil day. */
const EQUINOX_DATE_ONLY = {
  calendar: 'solar',
  datetime: '2026-03-20T00:00:00+00:00',
  tz: 'UTC',
  time_known: 'date_only',
  location: { name: 'London', lat: 51.5, lon: -0.12 },
} as const;

const section = (page: Page) => page.getByRole('region', { name: 'Birth charts' });
const tabs = (page: Page) => section(page).getByRole('tab');
const heTab = (page: Page) => section(page).getByRole('tab', { name: /^Hebrew date/ });
const panel = (page: Page) => section(page).getByRole('tabpanel');
/** One block of the Hebrew tab (`date`, `omer`, `angel`). */
const block = (page: Page, key: string) => panel(page).locator(`[data-section="${key}"]`);

const charts = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });

interface HePayload {
  date: { year: number; month: string; day: number; leap: boolean } | { reason: string };
  omer: number | null | { reason: string };
  angel: { index: number | null; key: string | null; reason?: string } | null;
  options: { day_begins: string; angel_dating: string };
}
interface ChartRow {
  provider_id: string;
  status: string;
  reason: string | null;
  payload: HePayload | null;
  rendered_text?: { en: string };
}
const apiCharts = async (diary: Diary, id: string) =>
  (await diary.get<{ charts: ChartRow[] }>(`/api/entities/${id}/charts`)).charts;
const apiHe = async (diary: Diary, id: string) =>
  (await apiCharts(diary, id)).find((c) => c.provider_id === 'hebrew');
const detail = (diary: Diary, id: string) =>
  diary.get<{
    chart_states: { provider_id: string; status: string }[];
    derived_charts: { provider_id: string }[];
    left_system: { exports: unknown[] };
  }>(`/api/entities/${id}`);
/** The switch and the options, through the real settings route (`PATCH /api/settings/charts` merges the `hebrew` group). */
const hebrew = (diary: Diary, body: Record<string, unknown>) =>
  diary.send('PATCH', '/api/settings/charts', { hebrew: body });
const on = (diary: Diary) => hebrew(diary, { enabled: true });

/** The person page with the Hebrew tab open (the tab must be there). */
async function openHe(page: Page, id: string) {
  await openApp(page, `/entities/${id}`);
  await heTab(page).click();
  await expect(heTab(page)).toHaveAttribute('aria-selected', 'true');
  return panel(page);
}

/** A row of a block, by its label and value (the month and the names carry Hebrew letters beside them, so those use a pattern). */
const row = (page: Page, key: string, name: string | RegExp) =>
  block(page, key).getByRole('row', typeof name === 'string' ? { name, exact: true } : { name });

/** "Copy as Markdown" on the open Hebrew tab, through the dialog; returns what the clipboard holds. */
async function copyText(page: Page): Promise<string> {
  const c = section(page);
  await c.getByRole('combobox', { name: 'Language of the copied text' }).selectOption('en');
  await c.getByRole('button', { name: 'Copy as Markdown' }).click();
  await page
    .getByRole('dialog', { name: 'Copy this chart as text?' })
    .getByRole('button', { name: 'Copy', exact: true })
    .click();
  await expect(page.getByText('Copied as Markdown.').first()).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

/** The redaction settings of one run: the clipboard profile, the birth data kept, the places kept or not. */
async function redaction(diary: Diary, profile: string, keepLocations: boolean) {
  const cur = await diary.get<{ redaction_options: Record<string, unknown> }>('/api/settings');
  await diary.updateSettings({
    redaction_defaults: { clipboard: profile, file: profile },
    redaction_options: {
      ...cur.redaction_options,
      keep_birth_data: true,
      keep_locations: keepLocations,
      coarsen_dates: null,
    },
  });
}

test('while the switch is off there is no Hebrew tab, and the API has no state for it', async ({
  page,
  diary,
}) => {
  const born = await person(diary, 'Hana Hebrew', { birth: FIXTURE });
  expect(
    (await diary.get<{ hebrew: { enabled: boolean } }>('/api/settings/charts')).hebrew.enabled,
  ).toBe(false);
  expect(await apiHe(diary, born.id)).toBeUndefined();
  const d = await detail(diary, born.id);
  expect(d.chart_states.map((s) => s.provider_id)).not.toContain('hebrew');
  expect(d.derived_charts.map((s) => s.provider_id)).not.toContain('hebrew');

  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
  ]);
  await expect(section(page)).not.toContainText('Hebrew date');
});

test('switched on: the tab shows 8 Kislev 5787, the Omer outside the count, the footer, and no picture; Omer 49 of 49 on 5 Sivan', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const born = await person(diary, 'Hana Hebrew', { birth: FIXTURE });
  const omer = await person(diary, 'Omri Omer', { birth: OMER_49 });
  await on(diary);

  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
    'Hebrew date',
  ]);
  await heTab(page).click();
  const he = panel(page);
  // The published fixture, in the page's own tables (the year, the month name, the day, the year kind, the rule).
  await expect(row(page, 'date', 'Year 5787')).toBeVisible();
  await expect(row(page, 'date', /^Month Kislev/)).toBeVisible();
  await expect(row(page, 'date', 'Day 8')).toBeVisible();
  await expect(row(page, 'date', 'Year type Leap year (13 months)')).toBeVisible();
  await expect(row(page, 'date', /^The day begins At civil midnight/)).toBeVisible();
  // The count has not begun (16 Nisan to 5 Sivan); no dating is chosen: each says so and shows no number.
  await expect(block(page, 'omer')).toContainText(
    'Not in the count (the count runs from 16 Nisan to 5 Sivan).',
  );
  await expect(block(page, 'omer').getByRole('table')).toHaveCount(0);
  await expect(block(page, 'angel')).toContainText('Not dated: no dating is chosen.');
  await expect(block(page, 'angel').getByRole('table')).toHaveCount(0);
  // The three blocks, then the pack line and the fixed footer.
  await expect(he.locator('[data-section]')).toHaveCount(3);
  await expect(he).toContainText(/Chart-data pack: [\s\S]*School: /);
  await expect(he).toContainText(FOOTER('hebrew'));
  // Flipped by design (MM.D wave 2, approved in the diagrams status 4.4): the tab stays a Table until "Picture and table" is chosen, so
  // still no figure; the Print view link and "Save as a picture" are on the tab now (they were 0 before the Hebrew year picture).
  await expect(he.locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  await expect(he.getByRole('link', { name: 'Print view' })).toHaveCount(1);
  await expect(he.getByRole('button', { name: 'Save as a picture' })).toHaveCount(1);
  await expect(he.getByRole('note').filter({ hasText: 'Not shown yet' })).toHaveCount(0);

  // The API says the same, and the stored snapshot is there for the entry.
  const r = await apiHe(diary, born.id);
  expect(r).toMatchObject({ status: 'ok', reason: null });
  expect(r?.payload).toMatchObject({
    date: { year: 5787, month: 'kislev', day: 8, leap: true },
    omer: null,
    angel: null,
    options: { day_begins: 'midnight', angel_dating: 'none' },
  });
  expect(r?.rendered_text?.en).toMatch(/8 Kislev[^\n]*5787/);
  expect(r?.rendered_text?.en).toContain(FOOTER('hebrew'));
  expect((await detail(diary, born.id)).derived_charts.map((s) => s.provider_id)).toContain(
    'hebrew',
  );

  // The last day of the count: 5 Sivan 5786 (a common year) is day 49 of 49, the pairing of the last day.
  await openHe(page, omer.id);
  await expect(row(page, 'date', 'Year 5786')).toBeVisible();
  await expect(row(page, 'date', /^Month Sivan/)).toBeVisible();
  await expect(row(page, 'date', 'Day 5')).toBeVisible();
  await expect(row(page, 'date', 'Year type Common year (12 months)')).toBeVisible();
  await expect(row(page, 'omer', 'Day of the count 49 of 49')).toBeVisible();
  await expect(row(page, 'omer', /^Pairing Malkhut she-be-Malkhut/)).toBeVisible();
  await expect(panel(page)).not.toContainText('Not in the count');
  expect((await apiHe(diary, omer.id))?.payload).toMatchObject({
    date: { year: 5786, month: 'sivan', day: 5, leap: false },
    omer: 49,
  });
});

test('typed states say what is missing, with the exact fix: no birth, a birth in 1500, and for sunset no place, a date only, polar day', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  const none = await person(diary, 'Nora Nobirth', { birth: null });
  const old = await person(diary, 'Olga Old', {
    birth: { ...FIXTURE, tz: 'UTC', datetime: '1500-06-15T10:00:00+00:00' },
  });
  const unplaced = await person(diary, 'Una Unplaced', {
    birth: { ...FIXTURE, location: { name: 'Somewhere' } },
  });
  const dateOnly = await person(diary, 'Dee Dateonly', { birth: DATE_ONLY });
  const polar = await person(diary, 'Polly Polar', { birth: TROMSO });
  await on(diary);

  /** Opens the person's Hebrew tab, which says it is not shown; checks the sentence, each fix link and the API row. */
  async function notShown(
    id: string,
    reason: string,
    sentence: string,
    fixes: { name: string; href: string }[],
  ) {
    await openApp(page, `/entities/${id}`);
    await expect(heTab(page)).toHaveText('Hebrew date (not shown)');
    await heTab(page).click();
    const note = panel(page).getByRole('note');
    await expect(note).toContainText('Not shown yet');
    await expect(note).toContainText(sentence);
    await expect(note.getByRole('link')).toHaveText(fixes.map((f) => f.name));
    for (const f of fixes)
      await expect(note.getByRole('link', { name: f.name })).toHaveAttribute('href', f.href);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(await apiHe(diary, id)).toMatchObject({
      status: 'not_computable',
      reason,
      payload: null,
    });
  }
  const edit = (id: string) => `/entities/${id}/edit#birth`;
  const MIDNIGHT = {
    name: 'Use the calendar day (midnight) rule in Settings',
    href: '/settings#charts',
  };

  // The calendar day (midnight, the default): only the date is read, so only a date can be missing or out of range.
  await notShown(
    none.id,
    'birth_missing',
    'No date of birth is recorded. Add the date of birth to see the Hebrew date; the time of day is needed only when the day begins at sunset.',
    [{ name: 'Edit the birth data', href: edit(none.id) }],
  );
  await notShown(
    old.id,
    'date_out_of_range',
    'This date cannot be calculated: the Hebrew date is worked out for the dates 1582-10-15 to 9999-12-31, and the sunset rule and the 72 names only for the years 1000 to 3000. Seshatlas does not guess outside them. Check the date of birth.',
    [{ name: 'Edit the birth data', href: edit(old.id) }],
  );
  await expect(panel(page)).not.toContainText('skipped 5 to 14 October 1582');
  // A place that was never needed gives no state at all: a date-only birth and a birth without coordinates are fine at midnight.
  expect(await apiHe(diary, unplaced.id)).toMatchObject({ status: 'ok' });
  expect(await apiHe(diary, dateOnly.id)).toMatchObject({ status: 'ok' });
  expect(await apiHe(diary, polar.id)).toMatchObject({ status: 'ok' });

  // The sunset rule reads the place and the time of day: each missing one has its own sentence and its two ways out.
  await hebrew(diary, { day_begins: 'sunset' });
  await notShown(
    unplaced.id,
    'longitude_missing',
    'The Hebrew day is set to begin at sunset, which needs the birth place with its coordinates.',
    [{ name: 'Add the birth place', href: edit(unplaced.id) }, MIDNIGHT],
  );
  await notShown(
    dateOnly.id,
    'birth_time_unknown',
    'The Hebrew day is set to begin at sunset, so the time of birth is needed (exact or approximate). Seshatlas never guesses one.',
    [{ name: 'Add the time of birth', href: edit(dateOnly.id) }, MIDNIGHT],
  );
  await notShown(
    polar.id,
    'sunset_unavailable',
    'There is no sunset on this day or the day before at the birth place (polar day or night), so the Hebrew date cannot be taken from the sunset. Seshatlas does not use midnight in its place.',
    [MIDNIGHT],
  );
  // The way out the link names: with the midnight rule the same people have their date again.
  await hebrew(diary, { day_begins: 'midnight' });
  await openHe(page, polar.id);
  await expect(row(page, 'date', /^Month Tammuz/)).toBeVisible();
  await expect(row(page, 'date', /^The day begins At civil midnight/)).toBeVisible();
});

test('day_begins: sunset moves the date on at sunset at the birth place; midnight gives the civil date for both', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const before = await person(diary, 'Jonah Before', { birth: JERUSALEM_BEFORE });
  const after = await person(diary, 'Joel After', { birth: JERUSALEM_AFTER });
  await on(diary);
  const text = async (id: string) => (await apiHe(diary, id))?.rendered_text?.en ?? '';

  // Midnight (the default): the civil day's date, whatever the time of day.
  expect(await text(before.id)).toMatch(/\b8 Kislev[^\n]*5787/);
  expect(await text(after.id)).toMatch(/\b8 Kislev[^\n]*5787/);
  await openHe(page, after.id);
  await expect(row(page, 'date', 'Day 8')).toBeVisible();

  // Sunset: 16:30 is before the sunset (about 16:38), 16:50 after it.
  await hebrew(diary, { day_begins: 'sunset' });
  expect(await text(before.id)).toMatch(/\b8 Kislev[^\n]*5787/);
  expect(await text(after.id)).toMatch(/\b9 Kislev[^\n]*5787/);
  expect((await apiHe(diary, after.id))?.payload).toMatchObject({
    date: { year: 5787, month: 'kislev', day: 9 },
    options: { day_begins: 'sunset' },
  });
  await openHe(page, after.id);
  await expect(row(page, 'date', 'Day 9')).toBeVisible();
  await expect(row(page, 'date', /^Month Kislev/)).toBeVisible();
  await expect(row(page, 'date', /^The day begins At sunset at the birth place/)).toBeVisible();
  await openHe(page, before.id);
  await expect(row(page, 'date', 'Day 8')).toBeVisible();

  // Back to midnight: the same person is on the civil date again.
  await hebrew(diary, { day_begins: 'midnight' });
  await openHe(page, after.id);
  await expect(row(page, 'date', 'Day 8')).toBeVisible();
  await expect(row(page, 'date', /^The day begins At civil midnight/)).toBeVisible();
});

test('angel_dating: quinaries names one of the 72 (Agrippa spelling) with a time of birth; none shows no name; a date-only birth on a boundary day asks for the time', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const timed = await person(diary, 'Tim Timed', { birth: FIXTURE });
  const dateOnly = await person(diary, 'Dee Dateonly', { birth: DATE_ONLY });
  const boundary = await person(diary, 'Bea Boundary', { birth: EQUINOX_DATE_ONLY });
  await on(diary);

  // The default is `none`: no name, and the page says why.
  await openHe(page, timed.id);
  await expect(block(page, 'angel')).toContainText('Not dated: no dating is chosen.');
  await expect(block(page, 'angel').getByRole('table')).toHaveCount(0);
  expect((await apiHe(diary, timed.id))?.payload?.angel).toBeNull();

  await hebrew(diary, { angel_dating: 'quinaries' });
  // The Sun is at 236.2 degrees on 2026-11-18: arc 48 of 72, Mihael in Agrippa's spelling (the Hebrew letters beside it).
  await openHe(page, timed.id);
  await expect(row(page, 'angel', 'Number 48 of 72')).toBeVisible();
  await expect(row(page, 'angel', /^Name Mihael/)).toBeVisible();
  await expect(block(page, 'angel')).toContainText(/Dated by the pack's own reading/);
  await expect(block(page, 'angel')).toContainText("not a source's words");
  expect((await apiHe(diary, timed.id))?.payload).toMatchObject({
    angel: { index: 48, key: 'mihael' },
    options: { angel_dating: 'quinaries' },
  });
  expect((await apiHe(diary, timed.id))?.rendered_text?.en).toMatch(/Name 48 of 72: [^\n]*Mihael/);

  // A date-only birth is named when the whole civil day has one name (2026-11-18 in Kuala Lumpur does)...
  await openHe(page, dateOnly.id);
  await expect(row(page, 'angel', 'Number 48 of 72')).toBeVisible();
  // ...and asks for the time when the day holds a boundary (the Sun passes 0 degrees Aries inside 2026-03-20): never a guess.
  await openHe(page, boundary.id);
  await expect(block(page, 'angel')).toContainText(
    'Not named: the name changes within this civil day, so the time of birth is needed.',
  );
  await expect(block(page, 'angel').getByRole('table')).toHaveCount(0);
  expect((await apiHe(diary, boundary.id))?.payload?.angel).toEqual({
    index: null,
    key: null,
    reason: 'time_needed',
  });
  // The date itself does not wait for a time.
  await expect(row(page, 'date', 'Year 5786')).toBeVisible();
  await expect(panel(page)).not.toContainText('Not shown yet');
});

test('the gate: no copy under strip; under pseudonymize without the places a sunset date and its Omer day are left out in words; the copy is recorded', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the clipboard (a Chromium permission)');
  test.setTimeout(180_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const born = await person(diary, 'Gil Gated', { birth: AFTER_SUNSET });
  await on(diary);
  await hebrew(diary, { day_begins: 'sunset' });
  const copyRaw = () =>
    diary.raw('POST', `/api/entities/${born.id}/charts/copy`, {
      provider_id: 'hebrew',
      language: 'en',
    });
  const exports = async () => (await detail(diary, born.id)).left_system.exports.length;

  // The sunset date of the owner's own page: 5 Sivan, day 49 of the count (the calendar day would say 4 Sivan, day 48).
  expect((await apiHe(diary, born.id))?.rendered_text?.en).toMatch(/\b5 Sivan[^\n]*5786/);

  // Clipboard profile `strip`: the page offers the copy (it does not know the profile), the server refuses and says so.
  await diary.updateSettings({ redaction_defaults: { clipboard: 'strip', file: 'strip' } });
  const refused = await copyRaw();
  expect(refused.ok()).toBe(false);
  expect(await refused.text()).toContain('CHARTS_WITHHELD');
  expect(await refused.text()).not.toContain('Sivan');
  await openHe(page, born.id);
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
  expect(await exports()).toBe(0);

  // pseudonymize, birth data kept, places NOT kept, sunset: the date and the Omer day are left out, said in words, and the
  // calendar-day date is not put in their place. The footer and the record are there.
  await redaction(diary, 'pseudonymize', false);
  await openHe(page, born.id);
  const noPlace = await copyText(page);
  expect(noPlace.split(NOT_SHOWN).length - 1, 'one line for the date, one for the Omer count').toBe(
    2,
  );
  expect(noPlace).not.toMatch(/Sivan|\b578[67]\b|Day 4[89] of 49/);
  expect(noPlace).toContain('### Hebrew date');
  expect(noPlace).toContain('### Omer count');
  expect(noPlace.trimEnd().endsWith(FOOTER('hebrew'))).toBe(true);
  expect(await exports()).toBe(1);
  // The page itself is the owner's: it still shows the sunset date (nothing of the gate reaches it).
  await expect(row(page, 'date', 'Day 5')).toBeVisible();
  await expect(row(page, 'omer', 'Day of the count 49 of 49')).toBeVisible();

  // The same settings with the calendar day (midnight): no part depends on the place, so the date goes, and no line of omission.
  await hebrew(diary, { day_begins: 'midnight' });
  await openHe(page, born.id);
  const midnight = await copyText(page);
  expect(midnight).toMatch(/\b4 Sivan[^\n]*5786/);
  expect(midnight).toContain('Day 48 of 49 of the count');
  expect(midnight).not.toContain(NOT_SHOWN);
  expect(midnight.trimEnd().endsWith(FOOTER('hebrew'))).toBe(true);
  expect(await exports()).toBe(2);

  // With the places kept, the sunset date leaves too (the place gate is open).
  await hebrew(diary, { day_begins: 'sunset' });
  await redaction(diary, 'pseudonymize', true);
  const open = await copyRaw();
  expect(open.ok()).toBe(true);
  const kept = ((await open.json()) as { content: string }).content;
  expect(kept).toMatch(/\b5 Sivan[^\n]*5786/);
  expect(kept).toContain('Day 49 of 49 of the count');
  expect(kept).not.toContain(NOT_SHOWN);
  expect(await exports()).toBe(3);
});

const FIVE = [
  { name: /^紫微斗数/, footer: FOOTER('ziwei') },
  { name: /^八字/, footer: FOOTER('bazi') },
  { name: /^Western natal/, footer: FOOTER('western-astrology') },
  { name: /^Mesoamerican calendars/, footer: FOOTER('mesoamerican') },
  { name: /^Hebrew date/, footer: FOOTER('hebrew') },
] as const;
/** Both optional systems on, through the real settings route. */
const allOn = (diary: Diary) =>
  diary.send('PATCH', '/api/settings/charts', {
    mesoamerican: { enabled: true },
    hebrew: { enabled: true },
  });

test('all five systems on: the tabs work with the keyboard alone (arrows, wrap, Home, End), and the Hebrew tab passes axe', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const born = await person(diary, 'Hana Hebrew', { birth: FIXTURE });
  await allOn(diary);
  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveCount(5);
  await expect(tabs(page).filter({ hasText: '(not shown)' })).toHaveCount(0); // all five can be had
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
    await expect(panel(page)).toContainText(FIVE[i]?.footer ?? '');
    await expect(t).toHaveAccessibleName(FIVE[i]?.name ?? '');
  };
  await at(0);
  for (const i of [1, 2, 3, 4]) {
    await page.keyboard.press('ArrowRight');
    await at(i);
  }
  await page.keyboard.press('ArrowRight'); // wraps to the first
  await at(0);
  await page.keyboard.press('ArrowLeft'); // and back to the last
  await at(4);
  await page.keyboard.press('Home');
  await at(0);
  await page.keyboard.press('End');
  await at(4);
  await page.keyboard.press('ArrowLeft');
  await at(3);
  await page.keyboard.press('End');
  await at(4);

  // Tab goes on into the panel (one stop), and Shift+Tab comes back to the selected tab.
  await page.keyboard.press('Tab');
  await expect(panel(page)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await at(4);

  await expect(row(page, 'date', 'Day 8')).toBeVisible();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Hebrew tab, ${scheme}`).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('five tabs wrap onto more than one line, nothing scrolls sideways, and the Hebrew tab passes axe', async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    // The sunset rule and a dated name make the longest text of the tab (the rule line, the note on the dating).
    const born = await person(diary, 'Hana Hebrew', { birth: FIXTURE });
    await allOn(diary);
    await hebrew(diary, { day_begins: 'sunset', angel_dating: 'quinaries' });
    await openApp(page, `/entities/${born.id}`);
    await expect(tabs(page)).toHaveCount(5);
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

    await heTab(page).click();
    await expect(row(page, 'date', 'Day 8')).toBeVisible();
    await expect(row(page, 'angel', 'Number 48 of 72')).toBeVisible();
    await expect(panel(page)).toContainText(FOOTER('hebrew'));
    // Every table of the tab fits the screen (they wrap their words instead of scrolling).
    expect(
      await panel(page)
        .locator('table')
        .evaluateAll((ts) => ts.every((t) => t.getBoundingClientRect().right <= window.innerWidth)),
    ).toBe(true);
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Hebrew tab on a phone').toEqual([]);
  });
});

test('switched off again: the tab, the API state and a stored snapshot are gone from every reader; on again restores it', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const born = await person(diary, 'Hana Hebrew', { birth: FIXTURE });
  await on(diary);
  await openHe(page, born.id); // the tab is remembered as the last one looked at, and the entry's snapshot is stored
  await expect(panel(page)).toContainText(FOOTER('hebrew'));
  expect((await detail(diary, born.id)).derived_charts.map((s) => s.provider_id)).toContain(
    'hebrew',
  );

  await hebrew(diary, { enabled: false });
  expect(await apiHe(diary, born.id)).toBeUndefined();
  const d = await detail(diary, born.id);
  expect(d.chart_states.map((s) => s.provider_id)).not.toContain('hebrew');
  expect(
    d.derived_charts.map((s) => s.provider_id),
    'a stored snapshot of a system that is off',
  ).not.toContain('hebrew');

  await page.reload();
  await expect(tabs(page)).toHaveCount(3);
  await expect(section(page)).not.toContainText('Hebrew date');
  await expect(panel(page)).toBeVisible(); // another tab took its place; the page did not break
  await expect(panel(page)).not.toContainText('Kislev');
  // The switch in Settings agrees.
  await openApp(page, '/settings#charts');
  await expect(
    charts(page).getByRole('switch', { name: 'Show the Hebrew date' }),
  ).not.toBeChecked();

  // On again: the same chart comes back.
  await on(diary);
  await openHe(page, born.id);
  await expect(row(page, 'date', 'Day 8')).toBeVisible();
  await expect(row(page, 'date', /^Month Kislev/)).toBeVisible();
  await openApp(page, '/settings#charts');
  await expect(charts(page).getByRole('switch', { name: 'Show the Hebrew date' })).toBeChecked();
});
