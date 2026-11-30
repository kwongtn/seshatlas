// MM.5f (docs/handoffs/mm-5f-status.md section 9, ADR-0131): the North and South Indian pictures of the Vedic chart in a real browser.
// With the system on and the probe birth below, the tab opens as a TABLE (nothing stored); "Picture and table" draws North first as one
// tab stop (arrows by position through the twelve boxes, Home and End, Enter pins, Esc clears); the layout switch draws South; the
// picture's grahas in each box equal the table's rows by sign (a box is a sign by the graha's rashi, never by its house, also under the
// equal houses); both choices are remembered per viewer. "Save as a picture" offers both kinds, the preview is the exact bytes of the
// export route, a saved SVG (named seshatlas-vedic-north-<date>-<6 hex>.svg) carries no name, no birth date and no place, a PNG is a clean
// PNG, and one ExportRecord names the kind. With no place recorded (or one that may not leave) South is drawn with no Ascendant mark and
// North is greyed with the reason; a direct request for North is refused CHART_NEEDS_PLACE; with the system off there is no tab, no
// dialog and a direct request is refused CHART_SYSTEM_OFF. The Appearance row of the `vedic` family, the print view with the closed
// `layout` word, axe in light and dark in English and Chinese, a phone, forced colours, and the person-page card that never draws Vedic.
//
// Expected values (docs/handoffs/mm-5a-status.md 7.4, the same probe as mm-vedic.spec.ts): the Ascendant is Mesha, so house h of the
// North chart is sign h, and Makara (sign 10) holds the Sun, Venus and Rahu. Those are "computed, not a published value": nothing in this
// file is a published figure, and the test names say so. Everything else is read from the page's own table. Every test needs the Swiss
// backend the server runs; with the astronomy-engine fallback the Ascendant is a typed state and these values do not apply.
import { readFileSync } from 'node:fs';
import type { Locator, Page, Response } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { ephemeris, still } from '../harness/m61.js';
import { guideRequests, installChartGuides, pictureMarkup } from '../harness/m84.js';

const NAME = 'Priya Squares';
const SWISS_SKIP = 'this server runs without the Swiss Ephemeris: the chart is a typed state';
/** Every API read of a chart is as of this day, so the picture does not move with the clock. */
const AS_OF = '2026-06-15';

/** The probe of status 7.4: 1990-01-15 12:00 IST at Ayodhya (a coordinate pair, not a person's place). */
const PROBE = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { name: 'Ayodhya', lat: 26.7922, lon: 82.1998 },
} as const;
const { location: _place, ...NO_PLACE } = PROBE;

/** What a file of this person must not carry: the name, the birth date and time, the place and its coordinates, the zone. */
const NOT_IN_A_FILE: readonly (readonly [string, RegExp])[] = [
  ['a script', /<script/i],
  ['a link', /href/i],
  ['a data attribute', /\sdata-/],
  ['an event handler', /\son[a-z]+\s*=/i],
  ['metadata', /<metadata/i],
  ['an image', /<image|<foreignObject/i],
  ['the name', /Priya|Squares/],
  ['the birth date or time', /1990-01-15|1990-1-15|1990年|12:00/],
  ['the birth place', /Ayodhya/],
  ['a coordinate of the place', /26\.7922|82\.1998/],
  ['the zone', /Kolkata|\+05:30/],
];

// Bilingual locators: the spec runs in English and in 简体中文.
const PICTURE = /^(Picture and table|图加表格)$/;
const TABLE = /^(Table|表格)$/;
const NORTH = /^(North Indian \(diamond\)|北印度式（菱形）)$/;
const SOUTH = /^(South Indian \(square\)|南印度式（方形）)$/;
const SAVE = /Save as a picture|另存为图片/;
const DIALOG = /Save this chart as a picture|把这张盘存成图片/;
const PRINT = /Print view|打印视图/;

const charts = (page: Page) => page.locator('#birth-charts');
const vdTab = (page: Page) => charts(page).getByRole('tab', { name: /^(Vedic|吠陀占星)/ });
const panel = (page: Page) => charts(page).getByRole('tabpanel');
const figure = (page: Page) => panel(page).locator('figure');
const dialog = (page: Page) => page.getByRole('dialog', { name: DIALOG });
const left = (page: Page) =>
  page.getByRole('region', { name: 'What has left the system about this entry' });
const card = (page: Page) => page.getByRole('region', { name: 'The chart at a glance' });

const on = (diary: Diary) =>
  diary.send('PATCH', '/api/settings/charts', { vedic: { enabled: true } });
const off = (diary: Diary) =>
  diary.send('PATCH', '/api/settings/charts', { vedic: { enabled: false } });

async function needSwiss(diary: Diary) {
  test.skip((await ephemeris(diary)).backend !== 'swiss', SWISS_SKIP);
}

/** The person page with the Vedic tab open (the tab must be there). */
async function openVd(page: Page, id: string) {
  await openApp(page, `/entities/${id}`);
  await vdTab(page).click();
  await expect(vdTab(page)).toHaveAttribute('aria-selected', 'true');
  await expect(panel(page).locator('[data-section="grahas"]')).toBeVisible();
  return panel(page);
}

/** Chooses "Picture and table" (and the South layout when asked): the figure is drawn. */
async function showPicture(page: Page, layout: 'north' | 'south' = 'north') {
  await panel(page).getByRole('radio', { name: PICTURE }).check();
  if (layout === 'south') await panel(page).getByRole('radio', { name: SOUTH }).check();
  await expect(
    figure(page).locator(`svg.scene [data-key^="vedic.${layout}."]`).first(),
  ).toBeAttached();
}

/** The twelve marks as `[key, accessible name]`, in reading order. */
const marksOf = (fig: Locator) =>
  fig
    .locator('[data-mark]')
    .evaluateAll((all) =>
      all.map((m) => [m.getAttribute('data-mark'), m.getAttribute('aria-label')]),
    );

/** A mark's name as `{ sign, rashi, names }`: `House 10, sign 10, Makara: Sun, Venus (retrograde), Rahu` or `Sign 10, Makara: ...`. */
function read(label: string) {
  const m = /^(?:House (\d+), )?[Ss]ign (\d+), ([^:]+): (.*)$/.exec(label);
  const names = (m?.[4] ?? '').split(', ').filter((n) => n !== 'Ascendant' && n !== 'no grahas');
  return {
    house: m?.[1] === undefined ? null : Number(m[1]),
    sign: Number(m?.[2]),
    rashi: m?.[3] ?? '',
    ascendant: (m?.[4] ?? '').split(', ').includes('Ascendant'),
    names,
  };
}

/** The grahas table as its rows say it: `Name` or `Name (retrograde)` for each graha, by the rashi it stands in (English only). */
async function tableByRashi(page: Page) {
  const rows = await panel(page)
    .locator('[data-section="grahas"] tbody tr')
    .evaluateAll((trs) =>
      trs.map((tr) => [
        tr.children[0]?.textContent?.trim() ?? '',
        tr.children[2]?.textContent?.trim() ?? '',
        tr.children[7]?.textContent?.trim() ?? '',
      ]),
    );
  const out = new Map<string, string[]>();
  for (const [name, rashi, retro] of rows as [string, string, string][])
    out.set(rashi, [...(out.get(rashi) ?? []), retro === 'yes' ? `${name} (retrograde)` : name]);
  return out;
}

const activeMark = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute('data-mark') ?? null);

/** The preview has decoded: the <img> of the dialog shows a picture of some size. */
const decoded = (page: Page) =>
  expect
    .poll(() =>
      dialog(page)
        .locator('img')
        .evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)),
    )
    .toBeGreaterThan(0);

async function openDialog(page: Page) {
  await charts(page).getByRole('button', { name: SAVE }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator('img')).toHaveAttribute('src', /^blob:/);
  await decoded(page);
  return dialog(page);
}

/** The redaction of a file: birth data kept, the place not (the place gate refuses the place, the chart gate stays open). */
const keepBirthButNotPlaces = (diary: Diary) =>
  diary.updateSettings({
    redaction_defaults: { clipboard: 'none', file: 'pseudonymize' },
    redaction_options: {
      keep_birth_data: true,
      keep_locations: false,
      coarsen_dates: null,
      redact_unlinked_names: true,
    },
  });

const exportsOf = async (diary: Diary, id: string) =>
  (
    await diary.get<{
      left_system: {
        exports: { destination: string; chart_ref?: { view?: string; style?: string } }[];
      };
    }>(`/api/entities/${id}`)
  ).left_system.exports;

/** A direct request of the export route (what the dialog sends, minus the dialog). */
const exportBody = (chart: string, over: Record<string, unknown> = {}) => ({
  chart,
  format: 'svg',
  theme: 'light',
  header: 'minimal',
  as_of: AS_OF,
  language: 'en',
  options: {},
  text_mode: 'live',
  ...over,
});

/** Clicks a download button and returns the file as the browser saved it. */
async function saved(page: Page, button: string) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog(page).getByRole('button', { name: button }).click(),
  ]);
  return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
}

// ---------------------------------------------------------------------------------------------------------------------------------

test('the tab opens as a Table (nothing stored): no picture, yet the Print view link and Save as a picture are on the tab and follow the layout', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  await on(diary);
  const tab = await openVd(page, born.id);
  await expect(tab.getByRole('radio', { name: TABLE })).toBeChecked();
  await expect(tab.getByRole('radio', { name: PICTURE })).not.toBeChecked();
  await expect(tab.locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  await expect(tab.getByRole('table', { name: 'Grahas' })).toBeVisible();
  // The controls that 5a had not are on the tab now; the print address names the layout the page shows.
  await expect(tab.getByRole('link', { name: PRINT })).toHaveAttribute(
    'href',
    /\/chart\/print\?kind=vedic&as_of=\d{4}-\d\d-\d\d&layout=north$/,
  );
  await expect(tab.getByRole('button', { name: SAVE })).toBeVisible();
  // Choosing the picture keeps the table under it, as the twin the skip link leads to.
  await showPicture(page);
  await expect(figure(page).getByRole('link', { name: 'Skip to the table' })).toHaveAttribute(
    'href',
    /^#.+-twin$/,
  );
  await expect(tab.getByRole('table', { name: 'Grahas' })).toBeVisible();
  await tab.getByRole('radio', { name: SOUTH }).check();
  await expect(tab.getByRole('link', { name: PRINT })).toHaveAttribute('href', /&layout=south$/);
  await tab.getByRole('radio', { name: TABLE }).check();
  await expect(tab.locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
});

test('North first: one tab stop, the arrows walk the twelve boxes by position, Home and End, Enter pins, Esc clears (the probe: computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  await on(diary);
  await openVd(page, born.id);
  await showPicture(page);
  const fig = figure(page);
  await expect(panel(page).getByRole('radio', { name: NORTH })).toBeChecked();
  await expect(fig.locator('svg.scene > title')).toHaveText('Vedic chart, North Indian layout');
  const keys = Array.from({ length: 12 }, (_, i) => `vedic.north.box.${i + 1}`);
  expect((await marksOf(fig)).map(([k]) => k)).toEqual(keys);
  await expect(fig.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);

  // The skip link, the two zoom buttons, then the picture: one tab stop however many boxes it has.
  await fig.getByRole('link', { name: 'Skip to the table' }).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  expect(await activeMark(page)).toBe(keys[0]);
  await expect(page.locator(':focus-visible')).toHaveCount(1);

  // A tour by position: house 1 (top kite), left to the corner triangle, down the left side, along the bottom, up the right side.
  const tour: [string, number][] = [
    ['ArrowLeft', 2],
    ['ArrowDown', 3],
    ['ArrowDown', 4],
    ['ArrowDown', 5],
    ['ArrowDown', 6],
    ['ArrowRight', 7],
    ['ArrowRight', 8],
    ['ArrowUp', 9],
    ['ArrowUp', 10],
    ['ArrowUp', 11],
    ['ArrowUp', 12],
  ];
  for (const [key, house] of tour) {
    await page.keyboard.press(key);
    expect(await activeMark(page), `${key} leads to house ${house}`).toBe(keys[house - 1]);
  }
  // At the edge a key stays; End and Home are the last and the first box.
  await page.keyboard.press('ArrowUp');
  expect(await activeMark(page)).toBe(keys[11]);
  await page.keyboard.press('Home');
  expect(await activeMark(page)).toBe(keys[0]);
  await page.keyboard.press('End');
  expect(await activeMark(page)).toBe(keys[11]);

  // Enter pins, the live line says what (the text of its row of the table), Esc clears. Makara is house 10 here.
  await page.keyboard.press('Home');
  for (let i = 1; i < 10; i++) await fig.locator(`[data-mark="${keys[i]}"]`).focus();
  await fig.locator(`[data-mark="${keys[9]}"]`).focus();
  await page.keyboard.press('Enter');
  await expect(fig.locator(`[data-mark="${keys[9]}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(fig.locator('[aria-live="polite"]')).toContainText(
    /^Pinned: House 10, sign 10, Makara: Sun, Venus \(retrograde\), Rahu$/,
  );
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);
  await expect(fig.locator('[aria-live="polite"]')).toHaveText('Selection cleared.');
  // Space pins as Enter does.
  await page.keyboard.press('Space');
  await expect(fig.locator(`[data-mark="${keys[9]}"]`)).toHaveAttribute('aria-pressed', 'true');

  // The next Tab leaves the picture, and Shift+Tab returns to the box that was left.
  await page.keyboard.press('Tab');
  expect(await activeMark(page)).toBeNull();
  await page.keyboard.press('Shift+Tab');
  expect(await activeMark(page)).toBe(keys[9]);
});

test('South: the signs sit in fixed boxes and the arrows follow the grid, crossing the empty middle (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  await on(diary);
  await openVd(page, born.id);
  await showPicture(page, 'south');
  const fig = figure(page);
  await expect(fig.locator('svg.scene > title')).toHaveText('Vedic chart, South Indian layout');
  const keys = Array.from({ length: 12 }, (_, i) => `vedic.south.box.${i + 1}`);
  const marks = await marksOf(fig);
  expect(marks.map(([k]) => k)).toEqual(keys);
  await expect(fig.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
  // The Ascendant stroke and word stand in Aries (the probe's Ascendant is Mesha), and only there.
  expect(read(marks[0]?.[1] ?? '')).toMatchObject({ sign: 1, rashi: 'Mesha', ascendant: true });
  expect(marks.filter(([, label]) => read(label ?? '').ascendant)).toHaveLength(1);
  await expect(fig.locator('svg.scene')).toContainText('Asc');

  await fig.getByRole('link', { name: 'Skip to the table' }).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  expect(await activeMark(page)).toBe(keys[0]); // Aries, second box of the top row
  // Clockwise round the ring: along the top, down the right side, along the bottom, up the left side.
  const ring: [string, number][] = [
    ['ArrowRight', 2],
    ['ArrowRight', 3],
    ['ArrowDown', 4],
    ['ArrowDown', 5],
    ['ArrowDown', 6],
    ['ArrowLeft', 7],
    ['ArrowLeft', 8],
    ['ArrowLeft', 9],
    ['ArrowUp', 10],
    ['ArrowUp', 11],
    ['ArrowUp', 12],
  ];
  for (const [key, sign] of ring) {
    await page.keyboard.press(key);
    expect(await activeMark(page), `${key} leads to sign ${sign}`).toBe(keys[sign - 1]);
  }
  await page.keyboard.press('ArrowRight'); // Pisces, top-left corner, to Aries
  expect(await activeMark(page)).toBe(keys[0]);
  await page.keyboard.press('ArrowDown'); // the empty middle is crossed: Aries down to Scorpio
  expect(await activeMark(page)).toBe(keys[7]);
  await page.keyboard.press('End');
  expect(await activeMark(page)).toBe(keys[11]);
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(fig.locator('[aria-live="polite"]')).toHaveText('Pinned: Sign 1, Mesha: Ascendant');
  await page.keyboard.press('Escape');
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);
});

for (const layout of ['north', 'south'] as const) {
  test(`${layout === 'north' ? 'North' : 'South'}: each box holds the grahas the table lists for its sign, retrograde as the table says, the Ascendant in one box only (computed, not a published value)`, async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    await needSwiss(diary);
    const born = await person(diary, NAME, { birth: PROBE });
    await on(diary);
    await openVd(page, born.id);
    await showPicture(page, layout);
    const byRashi = await tableByRashi(page);
    const marks = (await marksOf(figure(page))).map(([key, label]) => ({
      key,
      ...read(label ?? ''),
    }));
    expect(marks).toHaveLength(12);
    // The signs: the probe's Ascendant is Mesha, so the sign of box h is h in both layouts.
    expect(marks.map((m) => m.sign)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    if (layout === 'north') expect(marks.map((m) => m.house)).toEqual(marks.map((m) => m.sign));
    else expect(marks.every((m) => m.house === null)).toBe(true);
    // The grahas of a box are the table's rows of that rashi, nothing more and nothing less.
    for (const m of marks) expect(m.names, `box of ${m.rashi}`).toEqual(byRashi.get(m.rashi) ?? []);
    expect([...byRashi.values()].flat()).toHaveLength(9);
    expect(marks.flatMap((m) => m.names)).toHaveLength(9);
    // Computed, not a published value: Makara holds the Sun, Venus (retrograde) and Rahu; Dhanu Mercury (retrograde) and Saturn.
    expect(marks[9]).toMatchObject({
      rashi: 'Makara',
      names: ['Sun', 'Venus (retrograde)', 'Rahu'],
    });
    expect(marks[8]).toMatchObject({ rashi: 'Dhanu', names: ['Mercury (retrograde)', 'Saturn'] });
    expect(marks.filter((m) => m.ascendant).map((m) => m.sign)).toEqual([1]);
  });
}

test('Beginner mode: the Vedic picture gets the one symbol legend (the existing terms of its marks, no (i) on a box) and the same markup with the mode on or off; in print, no legend and no guide asked for', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  await installChartGuides(diary, false);
  const born = await person(diary, NAME, { birth: PROBE });
  await on(diary);
  const LEGEND = 'What do these symbols mean?';
  const seen = guideRequests(page);
  await openVd(page, born.id);
  await showPicture(page);
  const fig = figure(page);
  // Off: the picture as drawn (the control for the next half), no legend, no (i) on a pinned box, no guide asked for.
  const off = await pictureMarkup(fig);
  await expect(fig.getByRole('button', { name: LEGEND })).toHaveCount(0);
  await fig.locator('[data-mark="vedic.north.box.10"]').focus();
  await page.keyboard.press('Enter');
  await expect(fig.locator('[data-hint]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.waitForLoadState('networkidle');
  expect(seen, 'no guide request with the mode off').toEqual([]);
  // On: the legend of the terms the marks use (the Western guide's ids, reused), a box still carries no (i), the picture is the same bytes.
  await diary.updateSettings({ beginner_mode: true });
  await page.reload();
  await vdTab(page).click();
  await expect(fig.getByRole('button', { name: LEGEND })).toBeVisible();
  expect(await pictureMarkup(fig)).toBe(off);
  await fig.locator('[data-mark="vedic.north.box.10"]').focus();
  await page.keyboard.press('Enter');
  await expect(fig.locator('[data-hint]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await fig.getByRole('button', { name: LEGEND }).click();
  const legend = fig.locator('[data-chart-legend] .panel');
  await expect(legend).toBeVisible();
  for (const group of ['Planets and luminaries', 'Calculated points', 'Angles'])
    await expect(legend).toContainText(group);
  expect(seen.length, 'the guides are asked for with the mode on').toBeGreaterThan(0);
  // Print: no (i), no legend, no guide asked for.
  const inPrint = guideRequests(page);
  await page.goto(`/entities/${born.id}/chart/print?kind=vedic&layout=south`);
  await expect(page.locator('figure [data-mark]').first()).toBeAttached();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[data-hint]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: LEGEND })).toHaveCount(0);
  expect(inPrint, 'the print view asked for no guide').toEqual([]);
});

test('equal houses: the picture is still by sign and says so, the boxes are unchanged and the table keeps the houses it gives (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  await diary.send('PATCH', '/api/settings/charts', {
    vedic: { enabled: true, house_system: 'equal' },
  });
  const tab = await openVd(page, born.id);
  await showPicture(page);
  const fig = figure(page);
  await expect(fig).toContainText(
    'Drawn by sign: each box is a whole sign, counted from the sign of the Ascendant.',
  );
  const marks = (await marksOf(fig)).map(([, label]) => read(label ?? ''));
  const byRashi = await tableByRashi(page);
  for (const m of marks) expect(m.names, `box of ${m.rashi}`).toEqual(byRashi.get(m.rashi) ?? []);
  // The table's House column is the payload's (equal houses): the Sun and Venus are in house 9 there, while their box is house 10.
  const sun = tab.locator('[data-section="grahas"] tbody tr').filter({ hasText: /^Sun/ });
  await expect(sun.locator('td').nth(7)).toHaveText('9');
  expect(marks[9]).toMatchObject({ rashi: 'Makara', names: ['Sun', 'Venus (retrograde)', 'Rahu'] });
  // Whole sign again: the note is gone (South never has it).
  await diary.send('PATCH', '/api/settings/charts', { vedic: { house_system: 'whole-sign' } });
  await page.reload();
  await vdTab(page).click();
  await expect(figure(page).locator('svg.scene').first()).toBeVisible();
  await expect(figure(page)).not.toContainText('Drawn by sign');
});

test('a rotated Ascendant (computed, not a published value): six hours later the Ascendant is not Mesha, house 1 holds its sign, each graha stands in the house the API gives it, and South marks that sign', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, {
    birth: { ...PROBE, datetime: '1990-01-15T18:00:00+05:30' },
  });
  await on(diary);
  // What the server computed (the page reads the same payload): the Ascendant's sign, and the whole-sign house of each graha.
  const { charts: states } = await diary.get<{
    charts: {
      provider_id: string;
      payload: {
        lagna: { status: string; rashi: string };
        labels: { rashi: Record<string, string> };
        grahas: { body: string; rashi: string; house: number }[];
      } | null;
    }[];
  }>(`/api/entities/${born.id}/charts?as_of=${AS_OF}`);
  const p = states.find((c) => c.provider_id === 'vedic')?.payload;
  expect(p?.lagna.status).toBe('ok');
  const order = Object.keys(p?.labels.rashi ?? {});
  const signOf = (rashi: string) => order.indexOf(rashi) + 1;
  const asc = signOf(p?.lagna.rashi ?? '');
  expect(asc, 'the control: the Ascendant is not Mesha, so the houses are rotated').toBeGreaterThan(
    1,
  );

  await openVd(page, born.id);
  await showPicture(page);
  const north = (await marksOf(figure(page))).map(([, label]) => read(label ?? ''));
  expect(north.map((m) => m.house)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  // House h holds sign ((a + h - 2) mod 12) + 1, and the Ascendant's word is in house 1 only.
  expect(north.map((m) => m.sign)).toEqual(
    Array.from({ length: 12 }, (_, i) => ((asc + i + 1 - 2) % 12) + 1),
  );
  expect(north.map((m) => m.ascendant)).toEqual([true, ...Array(11).fill(false)]);
  // A graha stands in the box of its sign, which is the house the API gives it (whole-sign houses).
  const stripped = north.map((m) => m.names.map((n) => n.replace(/ \(retrograde\)$/, '')));
  for (const g of p?.grahas ?? []) {
    const house = ((signOf(g.rashi) - asc + 12) % 12) + 1;
    expect(house, `${g.body}: the house of its sign is the API's house`).toBe(g.house);
    expect(stripped[house - 1], `${g.body} in house ${house}`).toContain(
      g.body.charAt(0).toUpperCase() + g.body.slice(1),
    );
  }
  expect(stripped.flat()).toHaveLength(9);
  const byRashi = await tableByRashi(page);
  for (const m of north) expect(m.names, `box of ${m.rashi}`).toEqual(byRashi.get(m.rashi) ?? []);
  // South keeps every sign in its own box and marks the Ascendant's sign only.
  await panel(page).getByRole('radio', { name: SOUTH }).check();
  const south = (await marksOf(figure(page))).map(([, label]) => read(label ?? ''));
  expect(south.map((m) => m.sign)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  expect(south.flatMap((m, i) => (m.ascendant ? [i + 1] : []))).toEqual([asc]);
  for (const m of south) expect(m.names, `box of ${m.rashi}`).toEqual(byRashi.get(m.rashi) ?? []);
});

test('the view, the layout and the detail are remembered per viewer: after a reload the person is where they left it', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  await on(diary);
  const tab = await openVd(page, born.id);
  await showPicture(page, 'south');
  await tab.getByRole('radio', { name: 'And whole degrees' }).check();
  // Whole degrees of the sign (truncated) appear in a box: Makara's Sun is at 1.1235 degrees.
  await expect(figure(page).locator('svg.scene')).toContainText('Su');
  await page.reload();
  await vdTab(page).click();
  await expect(panel(page).getByRole('radio', { name: PICTURE })).toBeChecked();
  await expect(panel(page).getByRole('radio', { name: SOUTH })).toBeChecked();
  await expect(panel(page).getByRole('radio', { name: 'And whole degrees' })).toBeChecked();
  await expect(figure(page).locator('svg.scene [data-key^="vedic.south."]').first()).toBeAttached();
  // The dialog opens on the layout the page shows, with the detail it shows.
  const box = await openDialog(page);
  await expect(box.getByRole('radio', { name: 'Vedic, South Indian layout' })).toBeChecked();
});

test('Save as a picture: both kinds are offered, the preview is the exact bytes of the export route, a saved SVG carries no name, birth date or place, and one record names the kind', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  await on(diary);
  // Test-side instrumentation only: remember the Blob each object address was made from (reading a blob: address is outside the CSP).
  await page.addInitScript(() => {
    const blobs = new Map<string, Blob>();
    (window as unknown as { __blobs: typeof blobs }).__blobs = blobs;
    const make = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (o: Blob | MediaSource) => {
      const url = make(o);
      if (o instanceof Blob) blobs.set(url, o);
      return url;
    };
  });
  await openVd(page, born.id);
  await showPicture(page, 'south');

  const answers: Response[] = [];
  page.on('response', (r) => {
    if (r.url().endsWith('/charts/export') && r.request().method() === 'POST') answers.push(r);
  });
  await charts(page).getByRole('button', { name: SAVE }).click();
  const box = dialog(page);
  await expect(box).toBeVisible();
  // Both kinds, the one the page shows is checked.
  await expect(box.getByRole('radio', { name: 'Vedic, North Indian layout' })).toBeEnabled();
  await expect(box.getByRole('radio', { name: 'Vedic, South Indian layout' })).toBeChecked();
  // The preview is the route's answer for exactly what the page shows (the detail, as an option), in a blob image.
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  expect(answers.length).toBeGreaterThan(0);
  for (const r of answers)
    expect(r.request().postDataJSON()).toMatchObject({
      chart: 'vedic-south',
      preview: true,
      format: 'svg',
      options: { density: 'labelled' },
    });
  // Chromium keeps no body for an `attachment` answer, so the route is asked again with the very body the page sent (the SVG is
  // deterministic: the same request, the same bytes) and its length is checked against the page's own answer.
  const last = answers.at(-1) as Response;
  const again = await diary.raw(
    'POST',
    `/api/entities/${born.id}/charts/export`,
    last.request().postDataJSON(),
  );
  expect(again.status()).toBe(200);
  const routeBytes = await again.body();
  expect(Number((await last.allHeaders())['content-length'])).toBe(routeBytes.length);
  await decoded(page);
  await expect(box.locator('img')).toHaveAttribute('src', /^blob:/);
  expect(await box.locator('img').getAttribute('alt')).not.toMatch(/Priya|Squares|Ayodhya/);
  // The CSP lets a page read nothing from a blob: address, so the page remembers the Blob behind each address it makes (see below).
  const shown = await box.locator('img').evaluate(async (img: HTMLImageElement) => {
    const blob = (window as unknown as { __blobs: Map<string, Blob> }).__blobs.get(img.src);
    return blob ? Array.from(new Uint8Array(await blob.arrayBuffer())) : null;
  });
  expect(shown, 'the image shows a blob the app made').not.toBeNull();
  expect(Buffer.from(shown ?? []).equals(routeBytes), 'the preview is the route bytes').toBe(true);
  expect(routeBytes.toString('utf8', 0, 4)).toBe('<svg');
  // Looking left nothing behind.
  expect(await exportsOf(diary, born.id)).toHaveLength(0);

  // North: the file, through the browser's download event, as editable text so that its words can be read: outlined letters would make
  // every check below for a name, a date or a place pass for nothing (the control is the graha words, which are there).
  await box.getByRole('radio', { name: 'Vedic, North Indian layout' }).check();
  await box.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  await expect(
    box.getByText(
      'The chart as the Ascendant’s sign and the signs of the nine grahas, no place name.',
    ),
  ).toBeVisible();
  const file = await saved(page, 'Download SVG');
  expect(file.name).toMatch(/^seshatlas-vedic-north-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.svg$/);
  const svg = file.bytes.toString('utf8');
  expect(svg).toMatch(/^<svg\b/);
  for (const word of ['Su', 'Mo', 'Ma', 'Me', 'Ju', 'Ve', 'Sa', 'Ra', 'Ke', 'Asc'])
    expect(svg, `the control: ${word} is readable`).toMatch(
      new RegExp(`<text[^>]*>${word}</text>`),
    );
  for (const [what, re] of NOT_IN_A_FILE) expect(svg, what).not.toMatch(re);
  // The default text is drawn as shapes: the same picture asked for outlined has no <text> at all.
  const outlined = await diary.raw(
    'POST',
    `/api/entities/${born.id}/charts/export`,
    exportBody('vedic-north', { preview: true, text_mode: undefined }),
  );
  expect(outlined.status()).toBe(200);
  expect(await outlined.text()).not.toMatch(/<text|font-family/);
  // A stranger's browser draws these very bytes.
  const size = await page.evaluate(async (bytes) => {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'image/svg+xml' }));
    const img = new Image();
    img.src = url;
    await img.decode();
    URL.revokeObjectURL(url);
    return img.naturalWidth;
  }, svg);
  expect(size).toBeGreaterThan(0);

  // The record: one line naming the kind, and nothing of the picture, the name or the place.
  await expect(box).toBeHidden();
  await expect(page.getByText(/^Saved seshatlas-vedic-north-/)).toBeVisible();
  await expect(left(page).getByText('Saved as an SVG file')).toBeVisible();
  await expect(
    left(page).getByText(
      /^Vedic, North Indian layout, light colours, minimal header, read as of [A-Z][a-z]{2} \d{1,2}, \d{4}$/,
    ),
  ).toBeVisible();
  const records = await exportsOf(diary, born.id);
  expect(records.map((r) => [r.destination, r.chart_ref?.view, r.chart_ref?.style])).toEqual([
    ['file', 'vedic-north', 'chart-style-default@1.0.0'],
  ]);
  expect(JSON.stringify(records)).not.toMatch(/Priya|Ayodhya|26\.7922|1990-01-15/);
});

test('a PNG: the preview of both kinds decodes at the chosen size (1200 and 2400), the South file is a clean PNG, and the record says a PNG picture', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  await on(diary);
  await openVd(page, born.id);
  await showPicture(page, 'south');
  const box = await openDialog(page);
  await box.getByRole('radio', { name: 'PNG' }).check();
  await expect(box.getByRole('radio', { name: 'Medium, 2400 px' })).toBeChecked();
  await box.getByRole('radio', { name: 'Small, 1200 px' }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  expect(
    await box
      .locator('img')
      .evaluate((img: HTMLImageElement) => Math.max(img.naturalWidth, img.naturalHeight)),
  ).toBe(1200);
  await box.getByRole('radio', { name: 'Medium, 2400 px' }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  expect(
    await box
      .locator('img')
      .evaluate((img: HTMLImageElement) => Math.max(img.naturalWidth, img.naturalHeight)),
  ).toBe(2400);
  // North too: its preview is a PNG of the same long side (the dialog is back on South for the download below).
  await box.getByRole('radio', { name: 'Vedic, North Indian layout' }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  expect(
    await box
      .locator('img')
      .evaluate((img: HTMLImageElement) => Math.max(img.naturalWidth, img.naturalHeight)),
  ).toBe(2400);
  await box.getByRole('radio', { name: 'Vedic, South Indian layout' }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  expect(await exportsOf(diary, born.id)).toHaveLength(0);

  const file = await saved(page, 'Download PNG');
  expect(file.name).toMatch(/^seshatlas-vedic-south-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.png$/);
  expect(file.bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(
    true,
  );
  // The long side is the size that was chosen (the South picture is a little narrower than it is tall).
  expect(Math.max(file.bytes.readUInt32BE(16), file.bytes.readUInt32BE(20))).toBe(2400);
  // No chunk that could carry a name, a place, a time or a colour profile.
  const types: string[] = [];
  for (let at = 8; at + 8 <= file.bytes.length; at += 12 + file.bytes.readUInt32BE(at))
    types.push(file.bytes.toString('latin1', at + 4, at + 8));
  expect(types[0]).toBe('IHDR');
  expect(types.at(-1)).toBe('IEND');
  for (const type of ['tEXt', 'zTXt', 'iTXt', 'eXIf', 'iCCP', 'tIME'])
    expect(types, type).not.toContain(type);
  await expect(left(page).getByText('Saved as a PNG picture')).toBeVisible();
  await expect(left(page).getByText(/^Vedic, South Indian layout, light colours,/)).toBeVisible();
  expect((await exportsOf(diary, born.id)).map((r) => r.chart_ref?.view)).toEqual(['vedic-south']);
});

test('no place recorded: South is drawn with no Ascendant mark, North says why and where to add the place, the dialog greys North, and a direct request for North is refused CHART_NEEDS_PLACE', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: NO_PLACE });
  await on(diary);
  const tab = await openVd(page, born.id);
  await tab.getByRole('radio', { name: PICTURE }).check();
  // North opens first and is not drawn: no figure, a plain sentence and the one link that fixes it.
  await expect(tab.getByRole('radio', { name: NORTH })).toBeChecked();
  await expect(tab.locator('figure')).toHaveCount(0);
  const note = tab
    .getByRole('note')
    .filter({ hasText: 'The North Indian chart is drawn from the Ascendant' });
  await expect(note).toContainText(
    'The North Indian chart is drawn from the Ascendant, and the Ascendant needs the birth place. Add the place, or choose the South Indian chart.',
  );
  await expect(note.getByRole('link', { name: 'Edit the birth place' })).toHaveAttribute(
    'href',
    `/entities/${born.id}/edit#birth`,
  );
  // South: the twelve boxes, the grahas in them, no Ascendant mark and no house count.
  await tab.getByRole('radio', { name: SOUTH }).check();
  const fig = figure(page);
  await expect(fig.locator('svg.scene [data-key^="vedic.south."]').first()).toBeAttached();
  const marks = await marksOf(fig);
  expect(marks).toHaveLength(12);
  for (const [, label] of marks) expect(label, 'no Ascendant in a box').not.toContain('Ascendant');
  await expect(fig.locator('svg.scene')).not.toContainText('Asc');
  await expect(fig).toContainText(
    'South Indian chart: the twelve signs in fixed boxes, with the grahas in each.',
  );
  await expect(fig).not.toContainText('Ascendant marked');
  expect((await marksOf(fig)).flatMap(([, label]) => read(label ?? '').names)).toHaveLength(9);

  // The dialog: North is greyed with the reason and the link, South is the one that is checked.
  const box = await openDialog(page);
  await expect(box.getByRole('radio', { name: 'Vedic, North Indian layout' })).toBeDisabled();
  await expect(box.getByRole('radio', { name: 'Vedic, South Indian layout' })).toBeChecked();
  await expect(
    box.getByRole('radio', { name: 'Vedic, North Indian layout' }),
  ).toHaveAccessibleDescription(
    /The North Indian chart is drawn from the Ascendant, which needs the birth place/,
  );
  // North and the Ashtakavarga points are both greyed: each has its reason and the same fix link.
  await expect(box.getByRole('link', { name: 'Edit the birth place' }).first()).toHaveAttribute(
    'href',
    `/entities/${born.id}/edit#birth`,
  );
  // The South file (editable text, so its words can be read) has no Ascendant word and nothing of a place.
  await box.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  const file = await saved(page, 'Download SVG');
  expect(file.name).toMatch(/^seshatlas-vedic-south-/);
  const svg = file.bytes.toString('utf8');
  expect(svg).toMatch(/<text[^>]*>Su<\/text>/); // the control: the words can be read
  expect(svg).not.toMatch(/Asc\b|Ascendant|Lagna/);
  for (const [what, re] of NOT_IN_A_FILE) expect(svg, what).not.toMatch(re);

  // The route refuses North with the typed finding, writes nothing, and says nothing of the person; South is served.
  const before = (await exportsOf(diary, born.id)).length;
  const refused = await diary.raw(
    'POST',
    `/api/entities/${born.id}/charts/export`,
    exportBody('vedic-north'),
  );
  expect(refused.status()).toBe(422);
  const json = (await refused.json()) as {
    code: string;
    errors: { code: string; pointer?: string; detail?: string }[];
  };
  expect(json.code).toBe('VALIDATION_FAILED');
  expect(json.errors.map((e) => e.code)).toContain('CHART_NEEDS_PLACE');
  expect(json.errors.find((e) => e.code === 'CHART_NEEDS_PLACE')?.pointer).toBe('/body/chart');
  expect(JSON.stringify(json)).not.toMatch(/Priya|1990|Ayodhya|Mesha/);
  const previewRefused = await diary.raw(
    'POST',
    `/api/entities/${born.id}/charts/export`,
    exportBody('vedic-north', { preview: true }),
  );
  expect(previewRefused.status()).toBe(422);
  expect((await exportsOf(diary, born.id)).length).toBe(before);
  const south = await diary.raw(
    'POST',
    `/api/entities/${born.id}/charts/export`,
    exportBody('vedic-south', { preview: true }),
  );
  expect(south.status()).toBe(200);
  expect(await south.text()).not.toMatch(/Asc\b|Ascendant/);
});

test('the place may not leave (redaction keeps the birth, not the places): the screen still draws North from the page, the dialog greys North with the privacy links, South is drawn without the Ascendant, and a direct North request is refused', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  await on(diary);
  await keepBirthButNotPlaces(diary);
  await openVd(page, born.id);
  await showPicture(page); // the screen is the owner's own: nothing is withheld from it, so the Ascendant is there
  await expect(figure(page).locator('svg.scene')).toContainText('Asc');
  const box = await openDialog(page);
  await expect(box.getByRole('radio', { name: 'Vedic, North Indian layout' })).toBeDisabled();
  await expect(box.getByRole('radio', { name: 'Vedic, South Indian layout' })).toBeChecked();
  await expect(
    box.getByRole('radio', { name: 'Vedic, North Indian layout' }),
  ).toHaveAccessibleDescription(/may not leave under this redaction setting/);
  await expect(box.getByRole('link', { name: 'Privacy settings' }).first()).toHaveAttribute(
    'href',
    /\/settings#privacy$/,
  );
  await expect(box.getByRole('link', { name: 'Edit the birth place' })).toHaveCount(0); // the place is recorded
  await box.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  const file = await saved(page, 'Download SVG');
  const svg = file.bytes.toString('utf8');
  expect(svg).toMatch(/<text[^>]*>Su<\/text>/);
  expect(svg).not.toMatch(/Asc\b|Ascendant|Lagna/);
  for (const [what, re] of NOT_IN_A_FILE) expect(svg, what).not.toMatch(re);
  const refused = await diary.raw(
    'POST',
    `/api/entities/${born.id}/charts/export`,
    exportBody('vedic-north'),
  );
  expect(refused.status()).toBe(422);
  expect(
    ((await refused.json()) as { errors: { code: string }[] }).errors.map((e) => e.code),
  ).toContain('CHART_NEEDS_PLACE');
  expect(await exportsOf(diary, born.id)).toHaveLength(1); // the South file only
});

test('Vedic off: no tab, no state, no Vedic picture in the dialog of another tab, and a direct request is refused CHART_SYSTEM_OFF with nothing written; on again, it works', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  // Off by default.
  await openApp(page, `/entities/${born.id}`);
  await expect(charts(page).getByRole('tab').first()).toBeVisible();
  await expect(vdTab(page)).toHaveCount(0);
  await expect(charts(page).locator('[data-key^="vedic."]')).toHaveCount(0);
  await charts(page)
    .getByRole('tab', { name: /Western natal/ })
    .click();
  await charts(page).getByRole('button', { name: SAVE }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole('radio', { name: /Vedic/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  for (const kind of ['vedic-north', 'vedic-south'])
    for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
      const res = await diary.raw(
        'POST',
        `/api/entities/${born.id}/charts/export`,
        exportBody(kind, over),
      );
      expect(res.status(), `${kind} ${JSON.stringify(over)}`).toBe(422);
      const json = (await res.json()) as {
        errors: { code: string; pointer?: string; detail?: string }[];
      };
      expect(json.errors.map((e) => e.code)).toContain('CHART_SYSTEM_OFF');
      expect(json.errors.find((e) => e.code === 'CHART_SYSTEM_OFF')?.pointer).toBe('/body/chart');
      expect(json.errors.find((e) => e.code === 'CHART_SYSTEM_OFF')?.detail).toBe(
        'The Vedic chart is switched off in Settings.',
      );
    }
  expect(await exportsOf(diary, born.id)).toHaveLength(0);

  // On: the tab, the picture, a record. Off again: the tab goes, and the request is refused once more.
  await on(diary);
  const tab = await openVd(page, born.id);
  await showPicture(page);
  await expect(tab.getByRole('button', { name: SAVE })).toBeVisible();
  const ok = await diary.raw(
    'POST',
    `/api/entities/${born.id}/charts/export`,
    exportBody('vedic-north', { preview: true }),
  );
  expect(ok.status()).toBe(200);
  await off(diary);
  await page.reload();
  await expect(charts(page).getByRole('tab').first()).toBeVisible();
  await expect(vdTab(page)).toHaveCount(0);
  const again = await diary.raw(
    'POST',
    `/api/entities/${born.id}/charts/export`,
    exportBody('vedic-south'),
  );
  expect(again.status()).toBe(422);
  expect(JSON.stringify(await again.json())).toContain('CHART_SYSTEM_OFF');
  // The print view of a system that is off draws no Vedic picture.
  await page.goto(`/entities/${born.id}/chart/print?kind=vedic&layout=north`);
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
  await expect(page.locator('main svg [data-key^="vedic."]')).toHaveCount(0);
  expect(await exportsOf(diary, born.id)).toHaveLength(0);
});

test('Appearance: the vedic family has its own row with a light and a dark sample, choosing Print styles the picture on the page and a saved file, and the record names the style (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  await on(diary);
  await openApp(page, '/settings#chart-appearance');
  const appearance = page.getByRole('region', { name: 'Appearance' });
  await expect(appearance).toBeVisible();
  // Five families since MM.D (the family `cycles` is the new last row; the Vedic one was last before, a flip by design, approved).
  await expect(appearance.locator('fieldset > legend')).toHaveText([
    'Western chart',
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Vedic chart',
    'Calendar and cycle diagrams',
  ]);
  const row = appearance.getByRole('group', { name: 'Vedic chart', exact: true });
  await row.scrollIntoViewIfNeeded();
  const previews = row.getByRole('img');
  await expect(previews).toHaveCount(2);
  const srcs = await previews.evaluateAll((all) => all.map((i) => (i as HTMLImageElement).src));
  expect(srcs[0]).toMatch(
    /\/api\/chart-styles\/preview\?family=vedic&style=chart-style-default%401\.0\.0&theme=light$/,
  );
  expect(srcs[1]).toMatch(/&theme=dark$/);
  await expect
    .poll(() =>
      previews.evaluateAll((all) =>
        all.every(
          (i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0,
        ),
      ),
    )
    .toBe(true);
  // Light and dark are two different pictures, and the same sample twice is the same bytes (deterministic).
  const get = async (src: string) =>
    (await diary.raw('GET', new URL(src).pathname + new URL(src).search)).body();
  const [light, dark, light2] = [
    await get(srcs[0] as string),
    await get(srcs[1] as string),
    await get(srcs[0] as string),
  ];
  expect(light.length).toBeGreaterThan(500);
  expect(light.equals(dark)).toBe(false);
  expect(light.equals(light2)).toBe(true);

  // Choose Print for this family only.
  await row
    .getByRole('combobox', { name: 'Style' })
    .selectOption({ label: 'Print (black and white)' });
  await expect(page.getByText('Style for the Vedic chart: Print (black and white).')).toBeVisible();
  const settings = await diary.get<{ chart_styles?: Record<string, string> }>('/api/settings');
  expect(settings.chart_styles).toEqual({ vedic: 'chart-style-print' });
  for (const img of await row.getByRole('img').all())
    await expect(img).toHaveAttribute('src', /family=vedic&style=chart-style-print%401\.0\.0/);

  // The picture on the person page takes the style (custom properties set from script), and so does a saved file.
  await openVd(page, born.id);
  await showPicture(page);
  await expect
    .poll(() =>
      figure(page)
        .locator('svg.scene')
        .evaluate((svg) => svg.style.getPropertyValue('--t-ink')),
    )
    .toBe('light-dark(#000000, #ffffff)');
  const box = await openDialog(page);
  await box.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  const file = await saved(page, 'Download SVG');
  const svg = file.bytes.toString('utf8');
  expect(svg).toMatch(/<text[^>]*>style chart-style-print@1\.0\.0<\/text>/);
  const colours = [...svg.matchAll(/#([0-9a-f]{6})/g)].map((m) => m[1] as string);
  expect(colours.length).toBeGreaterThan(5);
  for (const hex of colours)
    expect(
      hex.slice(0, 2) === hex.slice(2, 4) && hex.slice(2, 4) === hex.slice(4, 6),
      `grey ${hex}`,
    ).toBe(true);
  const records = await exportsOf(diary, born.id);
  expect(records.map((r) => [r.chart_ref?.view, r.chart_ref?.style])).toEqual([
    ['vedic-north', 'chart-style-print@1.0.0'],
  ]);
});

test('the print view takes the closed word layout=north|south (north by default); an unknown word is ignored and never echoed; nothing is recorded (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  await on(diary);
  const scene = (layout: 'north' | 'south') =>
    page.locator(`main svg [data-key^="vedic.${layout}."]`);
  for (const [query, drawn] of [
    ['&layout=north', 'north'],
    ['&layout=south', 'south'],
    ['', 'north'],
    ['&layout=diagonal', 'north'],
    ['&layout=SOUTH', 'north'],
    ['&layout=south&layout=north', 'south'],
    ['&layout=%3Cscript%3E', 'north'],
  ] as const) {
    await page.goto(`/entities/${born.id}/chart/print?kind=vedic${query}`);
    await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
    await expect(scene(drawn).first(), query).toBeAttached();
    await expect(scene(drawn === 'north' ? 'south' : 'north'), query).toHaveCount(0);
    expect(await page.content(), query).not.toMatch(/diagonal|SOUTH|%3Cscript/);
    // Bare: no navigation, no choices, the footer, and the table twin under the picture.
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByRole('radio')).toHaveCount(0);
    await expect(
      page.getByText(/This is a calculation, not an interpretation\./).first(),
    ).toBeVisible();
    await expect(page.getByRole('table', { name: 'Grahas' })).toBeVisible();
  }
  // The link on the tab carries the layout the person chose.
  await openVd(page, born.id);
  await showPicture(page, 'south');
  await panel(page).getByRole('link', { name: PRINT }).click();
  await expect(page).toHaveURL(/\/chart\/print\?kind=vedic&as_of=\d{4}-\d\d-\d\d&layout=south$/);
  await expect(scene('south').first()).toBeAttached();

  // The paper: white, black ink, the Ascendant still told by its stroke and its word; nothing runs off the sheet; it saves as a PDF.
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  const paint = await page.evaluate(() => {
    const paper = document.querySelector('.paper') as HTMLElement;
    return {
      ink: getComputedStyle(paper).getPropertyValue('--c-ink').trim(),
      bg: getComputedStyle(document.body).backgroundColor,
      scheme: getComputedStyle(document.documentElement).colorScheme,
      bar: getComputedStyle(document.querySelector('.bar') as HTMLElement).display,
      fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    };
  });
  expect(paint).toMatchObject({ ink: '#000000', scheme: 'light', bar: 'none', fits: true });
  expect(['rgba(0, 0, 0, 0)', 'rgb(255, 255, 255)']).toContain(paint.bg);
  await expect(page.locator('main svg.scene')).toContainText('Asc');
  const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.length).toBeGreaterThan(8_000);
  await page.emulateMedia({ media: 'screen' });
  // Printing is not an export.
  expect(await exportsOf(diary, born.id)).toHaveLength(0);
});

test('forced colours: the frame and the text are CanvasText, a pinned box is Highlight, and the Ascendant is still told by its word', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  await on(diary);
  await page.emulateMedia({ forcedColors: 'active' });
  await openVd(page, born.id);
  // What the picture is painted with now, as colours: the strokes of the frame and boxes (not the invisible hit shapes), the text, and the
  // pinned box's own stroke; `CanvasText` and `Highlight` are resolved to the colours this browser gives them.
  const paint = (fig: Locator) =>
    fig.locator('svg.scene').evaluate((svg) => {
      const resolve = (name: string) => {
        const probe = document.createElement('i');
        document.body.append(probe);
        probe.style.color = name;
        const rgb = getComputedStyle(probe).color;
        probe.remove();
        return rgb;
      };
      const strokes = [...svg.querySelectorAll('line, path, rect, circle')]
        .filter((e) => !e.closest('.hit, .ring') && !e.matches('.hit, .hit-line, .ring'))
        .map((e) => getComputedStyle(e).stroke);
      const hit = svg.querySelector('[aria-pressed="true"] .hit');
      return {
        canvasText: resolve('CanvasText'),
        highlight: resolve('Highlight'),
        strokes,
        texts: [...svg.querySelectorAll('text')].map((e) => getComputedStyle(e).fill),
        pinned: hit ? getComputedStyle(hit).stroke : null,
      };
    });
  for (const layout of ['north', 'south'] as const) {
    await showPicture(page, layout);
    const fig = figure(page);
    // Idle: every stroke and every word is CanvasText.
    const idle = await paint(fig);
    expect(idle.strokes.length, `${layout} strokes`).toBeGreaterThan(10);
    expect(new Set(idle.strokes), `${layout} idle strokes`).toEqual(new Set([idle.canvasText]));
    expect(idle.texts.length, `${layout} words`).toBeGreaterThan(5);
    expect(new Set(idle.texts), `${layout} idle text`).toEqual(new Set([idle.canvasText]));
    expect(idle.highlight).not.toBe(idle.canvasText);
    // Pinned: the box (and what is lit with it) is Highlight, the rest stays CanvasText, the words too.
    const first = fig.locator('[data-mark]').first();
    await first.focus();
    await page.keyboard.press('Enter');
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    const pinned = await paint(fig);
    expect(pinned.pinned, `${layout} pinned box`).toBe(pinned.highlight);
    expect(new Set(pinned.strokes), `${layout} pinned strokes`).toEqual(
      new Set([pinned.canvasText, pinned.highlight]),
    );
    expect(new Set(pinned.texts), `${layout} pinned text`).toEqual(new Set([pinned.canvasText]));
    await expect(fig.locator('svg.scene')).toContainText('Asc');
    await page.keyboard.press('Escape');
  }
  // The dialog keeps a visible edge too: the chosen kind has the thicker border.
  const box = await openDialog(page);
  await expect(box.getByRole('radio', { name: 'Vedic, South Indian layout' })).toBeChecked();
  const borders = await box
    .locator('label.chip')
    .evaluateAll((all) => all.map((l) => getComputedStyle(l).borderTopWidth));
  expect(borders).toContain('3px');
});

test('on a phone (390 px) the page does not scroll sideways: the picture, 2x zoom, the dialog and the print view', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  await on(diary);
  await page.setViewportSize({ width: 390, height: 844 });
  await openVd(page, born.id);
  for (const layout of ['north', 'south'] as const) {
    await showPicture(page, layout);
    expect(await fitsWidth(page), `${layout} picture`).toBe(true);
    const fig = figure(page);
    await fig.getByRole('button', { name: '2×' }).click();
    await expect(fig.locator('.stage')).toHaveClass(/z2/);
    expect(await fitsWidth(page), `${layout} at 2x`).toBe(true);
    // The picture scrolls inside its labelled region, not the page.
    await expect(fig.getByRole('region', { name: /Indian chart/ })).toBeAttached();
    await fig.getByRole('button', { name: '1×' }).click();
  }
  const box = await openDialog(page);
  expect(await fitsWidth(page), 'the dialog').toBe(true);
  expect((await box.boundingBox())?.width).toBeLessThanOrEqual(390);
  await box.getByRole('button', { name: 'Download SVG' }).scrollIntoViewIfNeeded();
  await expect(box.getByRole('button', { name: 'Download SVG' })).toBeInViewport();
  await page.keyboard.press('Escape');
  for (const layout of ['north', 'south'])
    for (const id of [born.id]) {
      await page.goto(`/entities/${id}/chart/print?kind=vedic&layout=${layout}`);
      await expect(page.locator(`main svg [data-key^="vedic.${layout}."]`).first()).toBeAttached();
      expect(await fitsWidth(page), `print view ${layout}`).toBe(true);
    }
  // And a person with no place: the sentence in place of North fits too.
  const bare = await person(diary, 'Nora Placeless', { birth: NO_PLACE });
  await page.goto(`/entities/${bare.id}/chart/print?kind=vedic&layout=north`);
  await expect(page.getByText(/needs the birth place/).first()).toBeVisible();
  expect(await fitsWidth(page), 'print view without the place').toBe(true);
});

test('the person-page card never draws the Vedic chart, even for a person who last looked at the Vedic tab; the print link of the card is the classic one', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await needSwiss(diary);
  const born = await person(diary, NAME, { birth: PROBE });
  await on(diary);
  await openVd(page, born.id);
  await showPicture(page);
  // The Vedic tab is the chart last looked at (remembered on this device). The card still draws one of the classic three.
  await page.reload();
  await expect(card(page)).toBeVisible();
  await expect(card(page).locator('svg [data-key="western.body.sun"]')).toBeAttached();
  await expect(card(page).locator('svg [data-key^="vedic."]')).toHaveCount(0);
  await expect(card(page)).not.toContainText(/Vedic|Makara|Mesha/);
  await expect(card(page)).toContainText('This is a calculation, not an interpretation.');
  expect(await serious(page), 'the card').toEqual([]);
  // A person who last chose 八字 gets 八字 on the card, as before.
  await charts(page).getByRole('tab', { name: /八字/ }).click();
  await page.reload();
  await expect(card(page).locator('svg [data-key^="bazi.pillar"]').first()).toBeAttached();
  await expect(card(page).locator('svg [data-key^="vedic."]')).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------------------------------------------

for (const [locale, scheme] of [
  ['en', 'light'],
  ['en', 'dark'],
  ['zh-CN', 'light'],
  ['zh-CN', 'dark'],
] as const) {
  test(`the Vedic tab with the picture (idle, pinned, South) and its dialog pass axe (${locale}, ${scheme})`, async ({
    page,
    diary,
  }) => {
    test.setTimeout(180_000);
    await needSwiss(diary);
    const born = await person(diary, NAME, { birth: PROBE });
    await on(diary);
    await diary.updateSettings({ ui_locale: locale });
    await page.emulateMedia({ colorScheme: scheme });
    await openApp(page, `/entities/${born.id}`);
    await vdTab(page).click();
    await panel(page).getByRole('radio', { name: PICTURE }).check();
    const fig = figure(page);
    await expect(fig.locator('[data-mark]').first()).toBeAttached();
    expect.soft(await serious(page), `idle (${locale}, ${scheme})`).toEqual([]);
    // The tenth box (Makara, the most crowded) pinned.
    await fig.locator('[data-mark="vedic.north.box.10"]').focus();
    await page.keyboard.press('Enter');
    await expect(fig.locator('[data-mark="vedic.north.box.10"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect.soft(await serious(page), `pinned (${locale}, ${scheme})`).toEqual([]);
    await panel(page).getByRole('radio', { name: SOUTH }).check();
    await expect(fig.locator('[data-mark="vedic.south.box.1"]')).toBeAttached();
    await fig.locator('[data-mark="vedic.south.box.10"]').focus();
    await page.keyboard.press('Enter');
    expect.soft(await serious(page), `South pinned (${locale}, ${scheme})`).toEqual([]);
    // The dialog, open on the South picture, then the PNG options.
    const box = await openDialog(page);
    await still(box);
    expect.soft(await serious(page), `dialog (${locale}, ${scheme})`).toEqual([]);
    await box.getByRole('radio', { name: 'PNG' }).check();
    await decoded(page);
    await still(box);
    expect.soft(await serious(page), `dialog, PNG options (${locale}, ${scheme})`).toEqual([]);
    await page.keyboard.press('Escape');
    // The Appearance row of the family.
    await openApp(page, '/settings#chart-appearance');
    await expect(page.locator('#chart-appearance')).toBeVisible();
    await page.locator('#chart-appearance').scrollIntoViewIfNeeded();
    await expect
      .poll(() => serious(page), { message: `Appearance (${locale}, ${scheme})` })
      .toEqual([]);
  });

  test(`no place, the place held back and the print view pass axe (${locale}, ${scheme})`, async ({
    page,
    diary,
  }) => {
    test.setTimeout(180_000);
    await needSwiss(diary);
    const placed = await person(diary, NAME, { birth: PROBE });
    const bare = await person(diary, 'Nora Placeless', { birth: NO_PLACE });
    await on(diary);
    await diary.updateSettings({ ui_locale: locale });
    await page.emulateMedia({ colorScheme: scheme });
    // No place: the sentence in place of North, then South without the Ascendant, then the dialog with North greyed.
    await openApp(page, `/entities/${bare.id}`);
    await vdTab(page).click();
    await panel(page).getByRole('radio', { name: PICTURE }).check();
    await expect(panel(page).getByRole('note').first()).toBeVisible();
    expect.soft(await serious(page), `North without the place (${locale}, ${scheme})`).toEqual([]);
    await panel(page).getByRole('radio', { name: SOUTH }).check();
    await expect(figure(page).locator('[data-mark]').first()).toBeAttached();
    expect.soft(await serious(page), `South without the place (${locale}, ${scheme})`).toEqual([]);
    const greyed = await openDialog(page);
    await still(greyed);
    expect.soft(await serious(page), `dialog without the place (${locale}, ${scheme})`).toEqual([]);
    await page.keyboard.press('Escape');
    // The place held back by the redaction setting.
    await keepBirthButNotPlaces(diary);
    await openApp(page, `/entities/${placed.id}`);
    await vdTab(page).click();
    await panel(page).getByRole('radio', { name: PICTURE }).check();
    const withheld = await openDialog(page);
    await expect(
      withheld.getByRole('radio', { name: /Vedic, North|吠陀·北印度式/ }),
    ).toBeDisabled();
    await still(withheld);
    expect
      .soft(await serious(page), `dialog with the place withheld (${locale}, ${scheme})`)
      .toEqual([]);
    await page.keyboard.press('Escape');
    // The print view, both layouts, and the one without a place.
    for (const [id, layout] of [
      [placed.id, 'north'],
      [placed.id, 'south'],
      [bare.id, 'north'],
      [bare.id, 'south'],
    ] as const) {
      await page.goto(`/entities/${id}/chart/print?kind=vedic&layout=${layout}`);
      await expect(page.locator('main').first()).toBeVisible();
      await expect(page.locator('main svg, main [role="note"]').first()).toBeAttached();
      expect
        .soft(
          await serious(page),
          `print ${layout}${id === bare.id ? ', no place' : ''} (${locale}, ${scheme})`,
        )
        .toEqual([]);
    }
  });
}
