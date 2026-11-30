// MM.D wave 1 (docs/handoffs/mm-diagrams-status.md 3.1, 3.2 and 5; ADR-0132 and ADR-0133): the pictures of the style family `cycles` in a
// real browser: the Mesoamerican birth day (`mesoamerican-birth`: the traditional page and the Dreamspell cross), the Feng Shui compass of
// the Eight Mansions (`fengshui-mansions`) and the Flying Stars plate (`fengshui-plate`). With the system on, each tab opens as a TABLE
// (nothing stored); "Picture and table" draws the figure as one tab stop (arrows by position, Home and End, Enter pins, Esc clears), and
// the table twin says what the picture says. The Dreamspell panel is a typed state on 29 February. The compass is South at the top until
// "North at the top" is chosen (remembered); the Plate group offers the plates the chart holds. "Save as a picture" gives the exact bytes of
// the export route, a saved SVG (seshatlas-<kind>-<date>-<6 hex>.svg) carries no name, birth date or place, a PNG is a clean PNG, and one
// ExportRecord names the kind. A system that is off, or a chart gate that is closed, refuses a direct request. The Appearance row of the
// `cycles` family, the print view with its closed words, axe in light and dark in English and Chinese, a phone, forced colours, the
// person-page card that never draws these charts, and the two new built-in guides (Beginner mode: an (i) with structural text, never in
// print).
//
// Expected values: the 2012-12-21 Long Count 13.0.0.0.0 and the Calendar Round 4 Ajaw 3 K'ank'in are the published fixture of SPEC 12.9;
// every other number is "computed, not a published value" (the position 160 of 260, the Dreamspell kin, the Kua number, the plates), and
// the test names say so. The flying-star plate of facing 180 and period 9 is the chart published in the Wikibooks book, recomputed in our
// own format (mm-7 status 7.3, FS-2), never copied. Nothing here needs the Swiss ephemeris (the three systems read the civil date).
import { readFileSync } from 'node:fs';
import type { Locator, Page, Response } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { still } from '../harness/m61.js';
import { guideRequests, pictureMarkup } from '../harness/m84.js';

const NAME = 'Priya Cycles';
/** Every API read of a chart is as of this day, so the picture does not move with the clock. */
const AS_OF = '2026-06-15';

/** 2012-12-21 (the end of the 13th baktun, SPEC 12.9) in the owner's zone, with a place that a file must not carry. */
const BORN = {
  calendar: 'solar',
  datetime: '2012-12-21T10:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 },
} as const;
/** A leap day: the Dreamspell count has no kin for it (a typed state). */
const LEAP = { ...BORN, datetime: '2000-02-29T10:00:00+08:00' } as const;

/** What a file of this person must not carry: the name, the birth date and time, the place and its coordinates, the zone. */
const NOT_IN_A_FILE: readonly (readonly [string, RegExp])[] = [
  ['a script', /<script/i],
  ['a link', /href/i],
  ['a data attribute', /\sdata-/],
  ['an event handler', /\son[a-z]+\s*=/i],
  ['metadata', /<metadata/i],
  ['an image', /<image|<foreignObject/i],
  ['the name', /Priya|Cycles/],
  ['the birth date or time', /2012-12-21|2012-12-2|2012年|12-21|10:00/],
  ['the birth place', /Kuala|Lumpur/],
  ['a coordinate of the place', /3\.139|101\.68/],
  ['the zone', /Asia\/|\+08:00/],
];

const MESO_KEYS = [
  'meso.a.lc.baktun',
  'meso.a.lc.katun',
  'meso.a.lc.tun',
  'meso.a.lc.winal',
  'meso.a.lc.day',
  'meso.a.tzolkin',
  'meso.a.haab',
  'meso.a.round',
  'meso.a.group',
  'meso.a.lord',
  'meso.a.bearer',
  'meso.a.aztec',
  'meso.b.centre',
  'meso.b.top',
  'meso.b.left',
  'meso.b.right',
  'meso.b.bottom',
];
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const COMPASS_KEYS = COMPASS.map((d) => `fengshui.mansions.sector.${d}`);
/** The plate's nine cells in the pack's drawing order, South at the top: SE S SW / E centre W / NE N NW. */
const PLATE_KEYS = ['se', 's', 'sw', 'e', 'c', 'w', 'ne', 'n', 'nw'].map(
  (p) => `fengshui.plate.cell.${p}`,
);

// Bilingual locators: the spec runs in English and in 简体中文.
const PICTURE = /^(Picture and table|图加表格)$/;
const TABLE = /^(Table|表格)$/;
const SAVE = /Save as a picture|另存为图片/;
const DIALOG = /Save this chart as a picture|把这张盘存成图片/;
const PRINT = /Print view|打印视图/;
const NORTH_UP = /^(North at the top|北在上)$/;
const SOUTH_UP = /^(South at the top|南在上)$/;
const LEGEND = 'What do these symbols mean?';

const charts = (page: Page) => page.locator('#birth-charts');
const mmTab = (page: Page) => charts(page).getByRole('tab', { name: /^(Mesoamerican|中美洲历法)/ });
const fsTab = (page: Page) => charts(page).getByRole('tab', { name: /^(Feng Shui|风水)/ });
const panel = (page: Page) => charts(page).getByRole('tabpanel');
const figure = (page: Page) => panel(page).locator('figure');
const dialog = (page: Page) => page.getByRole('dialog', { name: DIALOG });
const left = (page: Page) =>
  page.getByRole('region', { name: 'What has left the system about this entry' });
const card = (page: Page) => page.getByRole('region', { name: 'The chart at a glance' });

const mesoOn = (diary: Diary) =>
  diary.send('PATCH', '/api/settings/charts', { mesoamerican: { enabled: true } });
const fsOn = (diary: Diary, target?: string) =>
  diary.send('PATCH', '/api/settings/charts', {
    feng_shui: { enabled: true, ...(target ? { target } : {}) },
  });
const fsTarget = (diary: Diary, target: string | null) =>
  diary.send('PATCH', '/api/settings/charts', { feng_shui: { target } });

/** A property that also has a gender and a birth: one entity gives the compass (Kua) and the plate (facing 180, period 9). */
const house = (diary: Diary, name: string, over: Record<string, unknown> = {}) =>
  diary.send<{ id: string; name: string }>('POST', '/api/entities', {
    type: 'property',
    name,
    gender: 'female',
    birth: BORN,
    property: { facing_degrees: 180, period: 9 },
    ...over,
  });

/** The Mesoamerican tab, open and drawn as a picture (the tab must be there). */
async function openMeso(page: Page, id: string, picture = true) {
  await openApp(page, `/entities/${id}`);
  await mmTab(page).click();
  await expect(mmTab(page)).toHaveAttribute('aria-selected', 'true');
  await expect(panel(page).locator('[data-section="long_count"]')).toBeVisible();
  if (picture) await showPicture(page, 'meso.a.lc.baktun');
  return panel(page);
}
/** The Feng Shui tab, open; the picture when asked. */
async function openFs(page: Page, id: string, picture = true) {
  await openApp(page, `/entities/${id}`);
  await fsTab(page).click();
  await expect(fsTab(page)).toHaveAttribute('aria-selected', 'true');
  await expect(panel(page).locator('[data-section="kua"]')).toBeVisible();
  if (picture) await showPicture(page, COMPASS_KEYS[0] as string);
  return panel(page);
}
/** Chooses "Picture and table": the figure with this mark is drawn. */
async function showPicture(page: Page, mark: string) {
  await panel(page).getByRole('radio', { name: PICTURE }).check();
  await expect(figure(page).locator(`[data-mark="${mark}"]`)).toBeAttached();
}

/** The marks as `[key, accessible name]`, in reading order. */
const marksOf = (fig: Locator): Promise<[string, string][]> =>
  fig
    .locator('[data-mark]')
    .evaluateAll((all) =>
      all.map((m) => [m.getAttribute('data-mark') ?? '', m.getAttribute('aria-label') ?? '']),
    ) as Promise<[string, string][]>;
const labelsOf = async (fig: Locator) => Object.fromEntries(await marksOf(fig));
const activeMark = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute('data-mark') ?? null);
/** A remembered choice of this device (`charts.fengshui.view`): the key is namespaced by the signed-in account, so it is found by its name. */
const remembered = (page: Page, name: string) =>
  page.evaluate((n) => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) as string;
      if (k === `seshatlas.${n}` || k.endsWith(`:${n}`)) return localStorage.getItem(k);
    }
    return null;
  }, name);
/** The first number in a text. */
const num = (s: string | undefined) => Number(/\d+/.exec(s ?? '')?.[0]);
/** The rows of a table block of the tab, each row as its cells' texts (the row header first). */
const rowsOf = (scope: Locator) =>
  scope
    .locator('tbody tr')
    .evaluateAll((trs) =>
      trs.map((tr) => Array.from(tr.children, (c) => (c.textContent ?? '').trim())),
    );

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
const requestExport = (diary: Diary, id: string, body: Record<string, unknown>) =>
  diary.raw('POST', `/api/entities/${id}/charts/export`, body);

/** Clicks a download button and returns the file as the browser saved it. */
async function saved(page: Page, button: string) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog(page).getByRole('button', { name: button }).click(),
  ]);
  return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
}

/** Test-side instrumentation only: remember the Blob each object address was made from (reading a blob: address is outside the CSP). */
const rememberBlobs = (page: Page) =>
  page.addInitScript(() => {
    const blobs = new Map<string, Blob>();
    (window as unknown as { __blobs: typeof blobs }).__blobs = blobs;
    const make = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (o: Blob | MediaSource) => {
      const url = make(o);
      if (o instanceof Blob) blobs.set(url, o);
      return url;
    };
  });

/**
 * The preview shows the exact bytes of the route. Chromium keeps no body for an `attachment` answer, so the route is asked again with the
 * very body the page sent (the export is deterministic) and its length is checked against the page's own answer; the bytes are those of
 * the Blob the page made for the image.
 */
async function previewIsTheRoute(page: Page, diary: Diary, id: string, answers: Response[]) {
  expect(answers.length).toBeGreaterThan(0);
  const last = answers.at(-1) as Response;
  const again = await requestExport(diary, id, last.request().postDataJSON());
  expect(again.status()).toBe(200);
  const routeBytes = await again.body();
  expect(Number((await last.allHeaders())['content-length'])).toBe(routeBytes.length);
  const img = dialog(page).locator('img');
  await decoded(page);
  expect(await img.getAttribute('alt')).not.toMatch(/Priya|Cycles|Kuala/);
  const shown = await img.evaluate(async (el: HTMLImageElement) => {
    const blob = (window as unknown as { __blobs: Map<string, Blob> }).__blobs.get(el.src);
    return blob ? Array.from(new Uint8Array(await blob.arrayBuffer())) : null;
  });
  expect(shown, 'the image shows a blob the app made').not.toBeNull();
  expect(Buffer.from(shown ?? []).equals(routeBytes), 'the preview is the route bytes').toBe(true);
  return routeBytes;
}
const recordExportAnswers = (page: Page) => {
  const answers: Response[] = [];
  page.on('response', (r) => {
    if (r.url().endsWith('/charts/export') && r.request().method() === 'POST') answers.push(r);
  });
  return answers;
};

/** The chunk types of a PNG, in order. */
function chunkTypes(bytes: Buffer) {
  const types: string[] = [];
  for (let at = 8; at + 8 <= bytes.length; at += 12 + bytes.readUInt32BE(at))
    types.push(bytes.toString('latin1', at + 4, at + 8));
  return types;
}
const isPng = (bytes: Buffer) =>
  bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

// =================================================================================================================================
// Mesoamerican: the birth day
// =================================================================================================================================

test('Mesoamerican: the tab opens as a Table (nothing stored): no picture, yet the Print view link and Save as a picture are on the tab; the picture keeps the tables as its twin; the view and the detail are remembered', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const born = await person(diary, NAME, { birth: BORN });
  await mesoOn(diary);
  const tab = await openMeso(page, born.id, false);
  await expect(tab.getByRole('radio', { name: TABLE })).toBeChecked();
  await expect(tab.getByRole('radio', { name: PICTURE })).not.toBeChecked();
  await expect(tab.locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  await expect(tab.locator('[data-section]')).toHaveCount(9);
  await expect(tab.getByRole('link', { name: PRINT })).toHaveAttribute(
    'href',
    /\/chart\/print\?kind=mesoamerican&as_of=\d{4}-\d\d-\d\d$/,
  );
  await expect(tab.getByRole('button', { name: SAVE })).toBeVisible();
  expect(await remembered(page, 'charts.mesoamerican.view')).toBe(null);

  // The picture: one figure with the skip link to the table twin, and the tables stay under it.
  await showPicture(page, 'meso.a.lc.baktun');
  await expect(figure(page)).toHaveCount(1);
  await expect(figure(page).getByRole('link', { name: 'Skip to the table' })).toHaveAttribute(
    'href',
    /^#.+-twin$/,
  );
  await expect(tab.locator('[data-section="long_count"]')).toBeVisible();
  await expect(figure(page).locator('svg.scene > title')).toContainText(
    'Mesoamerican birth day. Dreamspell count (modern, 1990), not the traditional count',
  );
  // The detail is one of three words, "Numerals, numbers and names" by default; the choices are remembered per viewer on this device.
  await expect(tab.getByRole('radio', { name: 'Numerals, numbers and names' })).toBeChecked();
  await tab.getByRole('radio', { name: 'Numerals and numbers only' }).check();
  await expect(figure(page).locator('[data-mark]')).toHaveCount(MESO_KEYS.length);
  expect(await remembered(page, 'charts.mesoamerican.view')).toBe('picture');
  expect(await remembered(page, 'charts.mesoamerican.density')).toBe('glyphs');
  await page.reload();
  await mmTab(page).click();
  await expect(panel(page).getByRole('radio', { name: PICTURE })).toBeChecked();
  await expect(panel(page).getByRole('radio', { name: 'Numerals and numbers only' })).toBeChecked();
  await expect(figure(page).locator('[data-mark="meso.a.lc.baktun"]')).toBeAttached();
  // The dialog opens on what the page shows: the detail is the page's.
  const answers = recordExportAnswers(page);
  await openDialog(page);
  expect(answers.at(-1)?.request().postDataJSON()).toMatchObject({
    chart: 'mesoamerican-birth',
    preview: true,
    options: { density: 'glyphs' },
  });
  await page.keyboard.press('Escape');
  // Back to the table: the figure goes, the tables stay.
  await panel(page).getByRole('radio', { name: TABLE }).check();
  await expect(tab.locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  await expect(tab.locator('[data-section="long_count"]')).toBeVisible();
});

test('Mesoamerican: one tab stop, the arrows walk the 17 marks by position, Home and End, Enter pins, Esc clears (2012-12-21; the position 160 of 260 is computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const born = await person(diary, NAME, { birth: BORN });
  await mesoOn(diary);
  await openMeso(page, born.id);
  const fig = figure(page);
  expect((await marksOf(fig)).map(([k]) => k)).toEqual(MESO_KEYS);
  await expect(fig.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);

  // The skip link, the two zoom buttons, then the picture: one tab stop however many marks it has.
  await fig.getByRole('link', { name: 'Skip to the table' }).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  expect(await activeMark(page)).toBe('meso.a.lc.baktun');
  await expect(page.locator(':focus-visible')).toHaveCount(1);

  // Along the Long Count: the five columns, left to right and back.
  for (const key of MESO_KEYS.slice(1, 5)) {
    await page.keyboard.press('ArrowRight');
    expect(await activeMark(page), `ArrowRight leads to ${key}`).toBe(key);
  }
  for (const key of [...MESO_KEYS.slice(0, 4)].reverse()) {
    await page.keyboard.press('ArrowLeft');
    expect(await activeMark(page), `ArrowLeft leads to ${key}`).toBe(key);
  }
  // At the edge a key stays; End and Home are the last and the first mark.
  await page.keyboard.press('ArrowLeft');
  expect(await activeMark(page)).toBe('meso.a.lc.baktun');
  await page.keyboard.press('End');
  expect(await activeMark(page)).toBe('meso.b.bottom');
  await page.keyboard.press('Home');
  expect(await activeMark(page)).toBe('meso.a.lc.baktun');

  // The cross: the centre has the other four around it, one in each direction.
  await fig.locator('[data-mark="meso.b.centre"]').focus();
  for (const [key, to] of [
    ['ArrowUp', 'meso.b.top'],
    ['ArrowDown', 'meso.b.centre'],
    ['ArrowLeft', 'meso.b.left'],
    ['ArrowRight', 'meso.b.centre'],
    ['ArrowRight', 'meso.b.right'],
    ['ArrowLeft', 'meso.b.centre'],
    ['ArrowDown', 'meso.b.bottom'],
  ] as const) {
    await page.keyboard.press(key);
    expect(await activeMark(page), `${key} leads to ${to}`).toBe(to);
  }
  // Every mark is reached by some arrow, and one tab stop remains.
  await expect(fig.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);

  // Enter pins, the live line says what (the mark's own name), Esc clears; Space pins as Enter does.
  await fig.locator('[data-mark="meso.a.tzolkin"]').focus();
  await page.keyboard.press('Enter');
  await expect(fig.locator('[data-mark="meso.a.tzolkin"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(fig.locator('[aria-live="polite"]')).toHaveText(
    "Pinned: Tzolk'in 4 Ajaw, position 160 of 260",
  );
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);
  await expect(fig.locator('[aria-live="polite"]')).toHaveText('Selection cleared.');
  await page.keyboard.press('Space');
  await expect(fig.locator('[data-mark="meso.a.tzolkin"]')).toHaveAttribute('aria-pressed', 'true');
  // The next Tab leaves the picture, and Shift+Tab returns to the mark that was left.
  await page.keyboard.press('Tab');
  expect(await activeMark(page)).toBeNull();
  await page.keyboard.press('Shift+Tab');
  expect(await activeMark(page)).toBe('meso.a.tzolkin');
});

test('Mesoamerican: the table twin equals the picture, mark by mark: the published Long Count and Calendar Round, then the numbers the tables hold (the position and the Dreamspell cross are computed, not published values)', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const born = await person(diary, NAME, { birth: BORN });
  await mesoOn(diary);
  const tab = await openMeso(page, born.id);
  const marks = await labelsOf(figure(page));
  const rows = (key: string) => rowsOf(tab.locator(`[data-section="${key}"]`));
  const cell = async (key: string, row: number, col = 1) =>
    ((await rows(key))[row] as string[])[col] as string;

  // The published fixture of SPEC 12.9, in the table and in the picture.
  const longCount = await cell('long_count', 0);
  expect(longCount).toBe('13.0.0.0.0');
  const [baktun, katun, tun, winal, day] = longCount.split('.');
  expect(MESO_KEYS.slice(0, 5).map((k) => marks[k])).toEqual([
    `baktun ${baktun}`,
    `katun ${katun}`,
    `tun ${tun}`,
    `winal ${winal}`,
    `day ${day}`,
  ]);
  const tzolkin = await cell('calendar_round', 0);
  const haab = await cell('calendar_round', 1);
  expect([tzolkin, haab]).toEqual(['4 Ajaw', "3 K'ank'in"]);
  expect(marks['meso.a.round']).toBe(`Calendar Round ${tzolkin}, ${haab}`);
  expect(marks['meso.a.haab']).toBe(`Haab ${haab}`);

  // The position in the 260 count is 13 * (group - 1) + day: computed, not a published value (160 for 4 Ajaw).
  const group = num(await cell('thirteen_day_group', 0));
  const inGroup = num(await cell('thirteen_day_group', 2));
  expect(13 * (group - 1) + inGroup).toBe(160);
  expect(marks['meso.a.tzolkin']).toBe(
    `Tzolk'in ${tzolkin}, position ${13 * (group - 1) + inGroup} of 260`,
  );
  expect(marks['meso.a.group']).toBe(`Thirteen-day group group ${group} of 20, day ${inGroup}`);
  expect(marks['meso.a.lord']).toBe(`Lord of the Night ${await cell('lord_of_night', 0)}`);
  expect(marks['meso.a.bearer']).toBe(`Year bearer ${await cell('year_bearer', 0)}`);
  expect(marks['meso.a.aztec']).toBe(
    `Aztec day ${await cell('aztec', 0)}, group ${num(await cell('aztec', 1))} of 20`,
  );

  // The Dreamspell cross: each position's kin, tone and seal are the cells of its row of the Dreamspell table.
  const grid = await rows('dreamspell');
  expect(grid.map((r) => r[0])).toEqual(['Centre', 'Top', 'Right', 'Left', 'Bottom']);
  for (const [position, kin, tone, seal] of grid)
    expect(marks[`meso.b.${(position as string).toLowerCase()}`], `the ${position} cell`).toBe(
      `${position}: kin ${kin}, tone ${num(tone)}, ${seal}`,
    );
  // Computed, not a published value: the centre of the cross for this date.
  expect(grid[0]?.slice(1, 2)).toEqual(['207']);
  // The label is drawn in the picture, in the table heading and in the title, in the same words.
  const label = 'Dreamspell count (modern, 1990), not the traditional count';
  await expect(figure(page).locator('svg.scene')).toContainText(label);
  await expect(tab.locator('[data-section="dreamspell"] h4')).toHaveText(label);
  await expect(figure(page).locator('svg.scene > title')).toContainText(label);
  // The traditional count is never called kin: no kin word in panel A.
  for (const key of MESO_KEYS.slice(0, 12)) expect(marks[key], key).not.toMatch(/\bkin\s+\d/);
});

test('Mesoamerican: 29 February has no Dreamspell kin (a typed state, no cross); a normal date shows the cross (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const leap = await person(diary, 'Lee Leapday', { birth: LEAP });
  const normal = await person(diary, 'Nora Normal', { birth: BORN });
  await mesoOn(diary);
  await openMeso(page, leap.id);
  const marks = await marksOf(figure(page));
  // Panel A is whole (twelve marks); panel B is one typed state in place of the five cells.
  expect(marks.map(([k]) => k)).toEqual([...MESO_KEYS.slice(0, 12), 'meso.b.state']);
  expect(marks.at(-1)?.[1]).toBe('No Dreamspell kin on 29 February');
  await expect(figure(page).locator('[data-mark^="meso.b."]')).toHaveCount(1);
  await expect(figure(page).locator('svg.scene')).toContainText('No Dreamspell kin on 29 February');
  await expect(figure(page).locator('svg.scene')).toContainText(
    'Dreamspell count (modern, 1990), not the traditional count',
  );
  // The table says the same: the leap day is not counted, there is no table of positions.
  const table = panel(page).locator('[data-section="dreamspell"]');
  await expect(table).toContainText('No Dreamspell kin on 29 February');
  await expect(table.locator('table')).toHaveCount(0);
  // The keyboard still tours what there is: End is the typed state.
  await figure(page).locator('[data-mark="meso.a.lc.baktun"]').focus();
  await page.keyboard.press('End');
  expect(await activeMark(page)).toBe('meso.b.state');

  // A normal date shows the cross.
  await openMeso(page, normal.id);
  expect((await marksOf(figure(page))).map(([k]) => k)).toEqual(MESO_KEYS);
  await expect(figure(page).locator('[data-mark="meso.b.state"]')).toHaveCount(0);
});

test('Mesoamerican: Save as a picture: the preview is the exact bytes of the export route, a saved SVG carries no name, birth date or place, and one record names the kind and the style (the position 160 of 260 in the file is computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const born = await person(diary, NAME, { birth: BORN });
  await mesoOn(diary);
  await rememberBlobs(page);
  await openMeso(page, born.id);
  const answers = recordExportAnswers(page);
  await charts(page).getByRole('button', { name: SAVE }).click();
  const box = dialog(page);
  await expect(box).toBeVisible();
  // Two kinds since MM.D wave 3 (the birth day and the cycles: flipped by design, it had one kind and no picker): the dialog opens on the
  // birth day the page shows, and says what the file shows (no place) and what it leaves.
  await expect(box.getByRole('radio', { name: /Mesoamerican birth day/ })).toBeChecked();
  await expect(
    box.getByRole('radio', { name: "Mesoamerican, Tzolk'in, Haab and Calendar Round" }),
  ).not.toBeChecked();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  await expect(box).toContainText(
    "The birth date as calendar positions: the Long Count, the Tzolk'in, the Haab, the Calendar Round, the thirteen-day group, the Lord of the Night, the year bearer, the Aztec day and the Dreamspell count. No place name.",
  );
  for (const r of answers)
    expect(r.request().postDataJSON()).toMatchObject({
      chart: 'mesoamerican-birth',
      preview: true,
      format: 'svg',
      options: { density: 'labelled' },
    });
  const routeBytes = await previewIsTheRoute(page, diary, born.id, answers);
  expect(routeBytes.toString('utf8', 0, 4)).toBe('<svg');
  // Looking leaves nothing behind.
  expect(await exportsOf(diary, born.id)).toHaveLength(0);

  // The file, through the browser's download event, as editable text so that its words can be read: outlined letters would make every
  // check below for a name, a date or a place pass for nothing (the control is the position and the label, which are there).
  await box.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  const file = await saved(page, 'Download SVG');
  expect(file.name).toMatch(/^seshatlas-mesoamerican-birth-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.svg$/);
  const svg = file.bytes.toString('utf8');
  expect(svg).toMatch(/^<svg\b/);
  expect(svg, 'the control: the position is readable').toMatch(
    /<text[^>]*>position 160 of 260<\/text>/,
  );
  expect(svg, 'the control: the label is readable').toMatch(
    /<text[^>]*>Dreamspell count \(modern, 1990\), not the traditional count<\/text>/,
  );
  for (const [what, re] of NOT_IN_A_FILE) expect(svg, what).not.toMatch(re);
  // The default text is drawn as shapes: the same picture asked for outlined has no <text> at all.
  const outlined = await requestExport(
    diary,
    born.id,
    exportBody('mesoamerican-birth', { preview: true, text_mode: undefined }),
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
  await expect(page.getByText(/^Saved seshatlas-mesoamerican-birth-/)).toBeVisible();
  await expect(left(page).getByText('Saved as an SVG file')).toBeVisible();
  await expect(
    left(page).getByText(
      /^Mesoamerican birth day, light colours, minimal header, read as of [A-Z][a-z]{2} \d{1,2}, \d{4}$/,
    ),
  ).toBeVisible();
  const records = await exportsOf(diary, born.id);
  expect(records.map((r) => [r.destination, r.chart_ref?.view, r.chart_ref?.style])).toEqual([
    ['file', 'mesoamerican-birth', 'chart-style-default@1.0.0'],
  ]);
  expect(JSON.stringify(records)).not.toMatch(/Priya|Kuala|3\.139|2012-12-21/);
});

test('Mesoamerican: a PNG at 1200 and 2400 decodes, the file is a clean PNG with no chunk that could carry a name or a place, and the record says a PNG picture', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const born = await person(diary, NAME, { birth: BORN });
  await mesoOn(diary);
  await openMeso(page, born.id);
  const box = await openDialog(page);
  await box.getByRole('radio', { name: 'PNG' }).check();
  await expect(box.getByRole('radio', { name: 'Medium, 2400 px' })).toBeChecked();
  const longSide = () =>
    box
      .locator('img')
      .evaluate((img: HTMLImageElement) => Math.max(img.naturalWidth, img.naturalHeight));
  await box.getByRole('radio', { name: 'Small, 1200 px' }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  expect(await longSide()).toBe(1200);
  await box.getByRole('radio', { name: 'Medium, 2400 px' }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  expect(await longSide()).toBe(2400);
  expect(await exportsOf(diary, born.id)).toHaveLength(0);

  const file = await saved(page, 'Download PNG');
  expect(file.name).toMatch(/^seshatlas-mesoamerican-birth-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.png$/);
  expect(isPng(file.bytes)).toBe(true);
  expect(Math.max(file.bytes.readUInt32BE(16), file.bytes.readUInt32BE(20))).toBe(2400);
  const types = chunkTypes(file.bytes);
  expect(types[0]).toBe('IHDR');
  expect(types.at(-1)).toBe('IEND');
  for (const type of ['tEXt', 'zTXt', 'iTXt', 'eXIf', 'iCCP', 'tIME'])
    expect(types, type).not.toContain(type);
  await expect(left(page).getByText('Saved as a PNG picture')).toBeVisible();
  await expect(left(page).getByText(/^Mesoamerican birth day, light colours,/)).toBeVisible();
  expect((await exportsOf(diary, born.id)).map((r) => r.chart_ref?.view)).toEqual([
    'mesoamerican-birth',
  ]);
});

// =================================================================================================================================
// Feng Shui: the compass and the plate
// =================================================================================================================================

test('Feng Shui: the tab opens as a Table; the compass has 8 marks, South at the top by default, and "North at the top" is remembered after a reload; the sectors equal the Eight Mansions table (the Kua number is computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const born = await person(diary, NAME, { birth: BORN });
  await fsOn(diary);
  const tab = await openFs(page, born.id, false);
  // The default is a Table: no picture, the Print view link and Save as a picture are on the tab.
  await expect(tab.getByRole('radio', { name: TABLE })).toBeChecked();
  await expect(tab.locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  await expect(tab.getByRole('link', { name: PRINT })).toHaveAttribute(
    'href',
    /\/chart\/print\?kind=fengshui&as_of=\d{4}-\d\d-\d\d$/,
  );
  await expect(tab.getByRole('button', { name: SAVE })).toBeVisible();

  await showPicture(page, COMPASS_KEYS[0] as string);
  // A person has a Kua number and no facing: the compass only.
  await expect(figure(page)).toHaveCount(1);
  const fig = figure(page);
  expect((await marksOf(fig)).map(([k]) => k)).toEqual(COMPASS_KEYS);
  await expect(fig.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
  // The sectors are the rows of the mansions table, N to NW, and nothing else.
  const rows = await rowsOf(tab.locator('table[data-table="mansions"]'));
  expect(rows.map((r) => r[0])).toEqual(COMPASS);
  expect((await marksOf(fig)).map(([, label]) => label)).toEqual(
    rows.map(([direction, mansion]) => `${direction}, ${mansion}`),
  );
  // Computed, not a published value: the Kua number of a woman born 2012 (the year read is 2012: the date is the winter solstice).
  expect(await rowsOf(tab.locator('table[data-table="kua"]'))).toContainEqual(['Kua number', '9']);
  await expect(fig.locator('svg.scene')).toContainText('Kua');
  await expect(fig).toContainText('Year read: 2012');

  // South is at the top: the S sector stands above the N one, and the note says which end is up.
  const above = async (a: string, b: string) => {
    const [boxA, boxB] = [
      await fig.locator(`[data-mark="${a}"]`).boundingBox(),
      await fig.locator(`[data-mark="${b}"]`).boundingBox(),
    ];
    return (boxA?.y ?? 0) < (boxB?.y ?? 0);
  };
  await expect(tab.getByRole('radio', { name: SOUTH_UP })).toBeChecked();
  expect(await above('fengshui.mansions.sector.S', 'fengshui.mansions.sector.N')).toBe(true);
  await expect(fig).toContainText('South at the top');
  await expect(fig).not.toContainText('North at the top');

  // North at the top: the sectors turn over, and the choice is remembered on this device.
  await tab.getByRole('radio', { name: NORTH_UP }).check();
  await expect(fig).toContainText('North at the top');
  expect(await above('fengshui.mansions.sector.N', 'fengshui.mansions.sector.S')).toBe(true);
  expect(await remembered(page, 'charts.fengshui.orientation')).toBe('north_up');
  expect(await remembered(page, 'charts.fengshui.view')).toBe('picture');
  await page.reload();
  await fsTab(page).click();
  await expect(panel(page).getByRole('radio', { name: NORTH_UP })).toBeChecked();
  await expect(panel(page).getByRole('radio', { name: PICTURE })).toBeChecked();
  await expect(figure(page).locator('[data-mark="fengshui.mansions.sector.N"]')).toBeAttached();
  expect(await above('fengshui.mansions.sector.N', 'fengshui.mansions.sector.S')).toBe(true);
  // The mansions are the same two ways round (the same names in the same sectors).
  expect((await marksOf(figure(page))).map(([, label]) => label)).toEqual(
    rows.map(([direction, mansion]) => `${direction}, ${mansion}`),
  );
  // The detail choice is remembered too.
  await panel(page).getByRole('radio', { name: 'Numbers and short names' }).check();
  expect(await remembered(page, 'charts.fengshui.density')).toBe('glyphs');
});

test('Feng Shui: the compass tour by arrows (one tab stop, Home and End, Enter pins, Esc clears); the plate has 9 marks in the pack order and each cell equals its row of the Flying Stars table (facing 180, period 9: the published chart, recomputed, not copied)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const mara = await house(diary, 'Mara Gatehouse');
  await fsOn(diary);
  const tab = await openFs(page, mara.id);
  // A property with a Kua and a facing has three figures since MM.D wave 3 (flipped by design, it had two): the compass, the plate, then
  // the ring of the 24 mountains (its own tests are in mm-wave3-pictures.spec.ts).
  await expect(figure(page)).toHaveCount(3);
  const [compass, plate] = [figure(page).nth(0), figure(page).nth(1)];
  expect((await marksOf(compass)).map(([k]) => k)).toEqual(COMPASS_KEYS);
  expect((await marksOf(plate)).map(([k]) => k)).toEqual(PLATE_KEYS);
  await expect(compass.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
  await expect(plate.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);

  // The compass: Tab lands on the first sector; the arrows follow the picture (South at the top: S above N, W left of E).
  await compass.getByRole('link', { name: 'Skip to the table' }).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  expect(await activeMark(page)).toBe(COMPASS_KEYS[0]);
  await page.keyboard.press('End');
  expect(await activeMark(page)).toBe('fengshui.mansions.sector.NW');
  await page.keyboard.press('Home');
  expect(await activeMark(page)).toBe('fengshui.mansions.sector.N');
  // The eight sectors stand on a ring: from each one an arrow either stays (no neighbour lies that way) or leads to the neighbour that lies
  // that way on the picture (South at the top, so N is at the bottom, E on the left and W on the right); every sector is reached by some arrow.
  const centre = async (key: string) => {
    const b = await compass.locator(`[data-mark="${key}"]`).boundingBox();
    return { x: (b?.x ?? 0) + (b?.width ?? 0) / 2, y: (b?.y ?? 0) + (b?.height ?? 0) / 2 };
  };
  const reached = new Set<string>();
  let moves = 0;
  for (const from of COMPASS_KEYS) {
    const a = await centre(from);
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      await compass.locator(`[data-mark="${from}"]`).focus();
      await page.keyboard.press(key);
      const to = (await activeMark(page)) as string;
      expect(COMPASS_KEYS, `${key} from ${from} stays on a sector`).toContain(to);
      if (to === from) continue;
      moves++;
      reached.add(to);
      const b = await centre(to);
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const lies = { ArrowUp: -dy, ArrowDown: dy, ArrowLeft: -dx, ArrowRight: dx }[key] as number;
      expect(lies, `${key} from ${from} to ${to} goes that way`).toBeGreaterThan(0);
    }
  }
  expect(moves, 'the arrows lead to other sectors').toBeGreaterThan(8);
  expect([...reached].sort(), 'every sector is reached by some arrow').toEqual(
    [...COMPASS_KEYS].sort(),
  );
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(compass.locator('[data-mark="fengshui.mansions.sector.N"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(compass.locator('[aria-live="polite"]')).toContainText(/^Pinned: N, /);
  await page.keyboard.press('Escape');
  await expect(compass.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);

  // The plate: nine cells, each its row of the table (the rows are in the same pack order).
  const palaces = await rowsOf(tab.locator('table[data-table="palaces"]'));
  expect(palaces.map((r) => r[0])).toEqual(['SE', 'S', 'SW', 'E', 'centre', 'W', 'NE', 'N', 'NW']);
  expect((await marksOf(plate)).map(([, label]) => label)).toEqual(
    palaces.map(
      ([p, base, mountain, water]) => `${p}, base ${base}, mountain ${mountain}, water ${water}`,
    ),
  );
  const grid = (col: number) =>
    [0, 3, 6]
      .map((i) =>
        palaces
          .slice(i, i + 3)
          .map((r) => r[col])
          .join(' '),
      )
      .join(' / ');
  expect(grid(1)).toBe('8 4 6 / 7 9 2 / 3 5 1');
  expect(grid(2)).toBe('6 1 8 / 7 5 3 / 2 9 4');
  expect(grid(3)).toBe('3 8 1 / 2 4 6 / 7 9 5');
  await expect(plate.locator('svg.scene')).toContainText('South at the top');
  // South at the top: the S cell is above the N cell; the plate has its own tab stop and a pin.
  const cellY = async (key: string) =>
    (await plate.locator(`[data-mark="${key}"]`).boundingBox())?.y ?? 0;
  expect(await cellY('fengshui.plate.cell.s')).toBeLessThan(await cellY('fengshui.plate.cell.n'));
  await plate.locator('[data-mark="fengshui.plate.cell.c"]').focus();
  await page.keyboard.press('Enter');
  await expect(plate.locator('[aria-live="polite"]')).toHaveText(
    'Pinned: centre, base 9, mountain 5, water 4',
  );
  await page.keyboard.press('Escape');
  // North at the top turns the plate over too (one choice for both pictures).
  await tab.getByRole('radio', { name: NORTH_UP }).check();
  await expect(plate.locator('svg.scene')).toContainText('North at the top');
  expect(await cellY('fengshui.plate.cell.n')).toBeLessThan(await cellY('fengshui.plate.cell.s'));
  // The marks (and their names) are the same either way up.
  expect((await marksOf(plate)).map(([, label]) => label)).toEqual(
    palaces.map(
      ([p, base, mountain, water]) => `${p}, base ${base}, mountain ${mountain}, water ${water}`,
    ),
  );
});

test('Feng Shui: the Plate group (Flying stars, Annual, Monthly) shows only the plates the chart holds: none without a target, Annual for a typed year, Monthly too for a typed date (computed, not published values)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const mara = await house(diary, 'Mara Gatehouse');
  const bare = await person(diary, 'Nora Noplate', { birth: BORN });
  await fsOn(diary);
  const plateGroup = (p: Page) =>
    panel(p).getByRole('group', { name: 'Plate', exact: true }).locator('label');

  // No target: the plate is the flying stars only, no group, and a note says what the annual plate needs (with the way to type it).
  let tab = await openFs(page, mara.id);
  await expect(plateGroup(page)).toHaveCount(0);
  await expect(figure(page).nth(1).locator('svg.scene > title')).toHaveText(
    'Feng Shui, Flying Stars plate',
  );
  await expect(tab).toContainText(
    'The annual and monthly plates need a year or a date typed in the chart settings. Until then the plate shows the flying stars only.',
  );
  await expect(tab.getByRole('link', { name: 'Open the chart settings' }).first()).toHaveAttribute(
    'href',
    /\/settings#charts$/,
  );
  // A person has no facing and no target: no plate at all (the compass only).
  await openFs(page, bare.id);
  await expect(figure(page)).toHaveCount(1);
  await expect(plateGroup(page)).toHaveCount(0);

  // A year: Annual joins the flying stars, and Monthly does not (a month needs a date).
  await fsTarget(diary, '2026');
  tab = await openFs(page, mara.id);
  await expect(plateGroup(page)).toHaveText(['Flying stars', 'Annual']);
  await expect(tab.getByRole('radio', { name: 'Flying stars' })).toBeChecked();
  await expect(tab).not.toContainText('The annual and monthly plates need');
  expect(await remembered(page, 'charts.fengshui.plate'), 'nothing stored before a choice').toBe(
    null,
  );
  await tab.getByRole('radio', { name: 'Annual' }).check();
  await expect(figure(page).nth(1).locator('svg.scene > title')).toHaveText(
    'Feng Shui, annual stars plate',
  );
  await expect(figure(page).nth(1)).toContainText('Annual plate, year 2026');
  // The nine cells are the rows of the Annual plate table (one star to a cell; computed, not a published value: 9 5 7 / 8 1 3 / 4 6 2).
  const annual = await rowsOf(tab.locator('table[data-table="annual-plate"]'));
  expect(annual.map((r) => r[0])).toEqual(['SE', 'S', 'SW', 'E', 'centre', 'W', 'NE', 'N', 'NW']);
  expect((await marksOf(figure(page).nth(1))).map(([, label]) => label)).toEqual(
    annual.map(([palace, star]) => `${palace}, star ${star}`),
  );
  expect(
    [0, 3, 6]
      .map((i) =>
        annual
          .slice(i, i + 3)
          .map((r) => r[1])
          .join(' '),
      )
      .join(' / '),
  ).toBe('9 5 7 / 8 1 3 / 4 6 2');
  expect(await remembered(page, 'charts.fengshui.plate')).toBe('annual');
  expect(await tab.getByRole('link', { name: PRINT }).getAttribute('href')).toMatch(
    /&orientation=south_up&plate=annual$/,
  );

  // A date: Monthly joins them, in this order.
  await fsTarget(diary, '2026-06-15');
  tab = await openFs(page, mara.id);
  await expect(plateGroup(page)).toHaveText(['Flying stars', 'Annual', 'Monthly']);
  await tab.getByRole('radio', { name: 'Monthly' }).check();
  await expect(figure(page).nth(1).locator('svg.scene > title')).toHaveText(
    'Feng Shui, monthly stars plate',
  );
  const month = await rowsOf(tab.locator('table[data-table="month-plate"]'));
  expect(
    [0, 3, 6]
      .map((i) =>
        month
          .slice(i, i + 3)
          .map((r) => r[1])
          .join(' '),
      )
      .join(' / '),
  ).toBe('3 8 1 / 2 4 6 / 7 9 5'); // the 午 month of 2026-06-15 (mm-7 status 7.6)
  expect(await remembered(page, 'charts.fengshui.plate')).toBe('monthly');
  // The choice is remembered, and a chart that does not hold it draws the plate it does hold.
  await page.reload();
  await fsTab(page).click();
  await expect(panel(page).getByRole('radio', { name: 'Monthly' })).toBeChecked();
  await fsTarget(diary, null);
  await page.reload();
  await fsTab(page).click();
  await expect(plateGroup(page)).toHaveCount(0);
  await expect(figure(page).nth(1).locator('svg.scene > title')).toHaveText(
    'Feng Shui, Flying Stars plate',
  );
  // A person with a date gets the annual and monthly plates without a facing, and no flying stars in the group.
  await fsTarget(diary, '2026-06-15');
  await openFs(page, bare.id);
  await expect(plateGroup(page)).toHaveText(['Annual', 'Monthly']);
});

test("Feng Shui: Save as a picture offers both kinds (the compass is greyed for a property with no Kua), the preview is the exact bytes of the route with the page's orientation and plate, a saved SVG carries no name, birth date or place, a PNG is clean, and the records name the kinds (the Kua year read, 2012, is computed, not a published value)", async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  const mara = await house(diary, 'Mara Gatehouse', { name: NAME });
  const bareHouse = await house(diary, 'Bare Property', { gender: undefined, birth: undefined });
  await fsOn(diary, '2026');
  await rememberBlobs(page);
  await openFs(page, mara.id);
  await panel(page).getByRole('radio', { name: NORTH_UP }).check();
  await panel(page).getByRole('radio', { name: 'Annual' }).check();
  const answers = recordExportAnswers(page);
  const box = await openDialog(page);
  // Both kinds; the dialog opens on the first picture the page draws (the compass), and both are enabled.
  await expect(box.getByRole('radio', { name: 'Feng Shui, Eight Mansions compass' })).toBeChecked();
  await expect(box.getByRole('radio', { name: 'Feng Shui, Flying Stars plate' })).toBeEnabled();
  expect(answers.at(-1)?.request().postDataJSON()).toMatchObject({
    chart: 'fengshui-mansions',
    preview: true,
    format: 'svg',
    options: { density: 'labelled', orientation: 'north_up' },
  });
  await previewIsTheRoute(page, diary, mara.id, answers);
  // The plate: the page's plate (Annual) and orientation (North at the top) go with the request.
  await box.getByRole('radio', { name: 'Feng Shui, Flying Stars plate' }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  expect(answers.at(-1)?.request().postDataJSON()).toMatchObject({
    chart: 'fengshui-plate',
    preview: true,
    options: { density: 'labelled', orientation: 'north_up', plate: 'annual' },
  });
  const bytes = await previewIsTheRoute(page, diary, mara.id, answers);
  expect(bytes.toString('utf8')).toContain('<svg');
  expect(await exportsOf(diary, mara.id)).toHaveLength(0);

  // The plate file as editable text: no name, birth date, place or zone; the control is the words that are there.
  await box.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  const plate = await saved(page, 'Download SVG');
  expect(plate.name).toMatch(/^seshatlas-fengshui-plate-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.svg$/);
  const plateSvg = plate.bytes.toString('utf8');
  expect(plateSvg, 'the control: the note is readable').toMatch(
    /<text[^>]*>North at the top<\/text>/,
  );
  for (const [what, re] of NOT_IN_A_FILE) expect(plateSvg, what).not.toMatch(re);
  // The compass file the same way, and as a PNG.
  const box2 = await openDialog(page);
  await box2.getByRole('radio', { name: 'Feng Shui, Eight Mansions compass' }).check();
  await box2.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box2.getByRole('status')).toHaveText('Preview updated.');
  const compass = await saved(page, 'Download SVG');
  expect(compass.name).toMatch(/^seshatlas-fengshui-mansions-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.svg$/);
  const compassSvg = compass.bytes.toString('utf8');
  expect(compassSvg, 'the control: a mansion name is readable').toMatch(
    /<text[^>]*>Year read: 2012<\/text>/,
  );
  for (const [what, re] of NOT_IN_A_FILE) expect(compassSvg, what).not.toMatch(re);
  const box3 = await openDialog(page);
  await box3.getByRole('radio', { name: 'PNG' }).check();
  await box3.getByRole('radio', { name: 'Small, 1200 px' }).check();
  await expect(box3.getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  expect(
    await box3
      .locator('img')
      .evaluate((img: HTMLImageElement) => Math.max(img.naturalWidth, img.naturalHeight)),
  ).toBe(1200);
  const png = await saved(page, 'Download PNG');
  expect(png.name).toMatch(/^seshatlas-fengshui-mansions-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.png$/);
  expect(isPng(png.bytes)).toBe(true);
  expect(Math.max(png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20))).toBe(1200);
  const types = chunkTypes(png.bytes);
  for (const type of ['tEXt', 'zTXt', 'iTXt', 'eXIf', 'iCCP', 'tIME'])
    expect(types, type).not.toContain(type);
  // Three records: the kinds, the style, and nothing of the person.
  const records = await exportsOf(diary, mara.id);
  expect(records.map((r) => [r.destination, r.chart_ref?.view, r.chart_ref?.style])).toEqual([
    ['file', 'fengshui-mansions', 'chart-style-default@1.0.0'], // the PNG, newest first
    ['file', 'fengshui-mansions', 'chart-style-default@1.0.0'],
    ['file', 'fengshui-plate', 'chart-style-default@1.0.0'],
  ]);
  expect(JSON.stringify(records)).not.toMatch(/Priya|Kuala|3\.139|2012-12-21/);
  await expect(left(page).getByText('Saved as a PNG picture')).toBeVisible();

  // A property with no birth has no Kua: the compass is greyed with the reason, and the plate is the one that is checked.
  await openFs(page, bareHouse.id, false);
  await showPicture(page, PLATE_KEYS[0] as string);
  const none = await openDialog(page);
  await expect(
    none.getByRole('radio', { name: 'Feng Shui, Eight Mansions compass' }),
  ).toBeDisabled();
  await expect(none.getByRole('radio', { name: 'Feng Shui, Flying Stars plate' })).toBeChecked();
  await expect(
    none.getByRole('radio', { name: 'Feng Shui, Eight Mansions compass' }),
  ).toHaveAccessibleDescription(
    /The compass is drawn from the Kua number, and this chart has none\./,
  );
});

test('refusals: with a system off a direct request answers CHART_SYSTEM_OFF (the file, the preview and the PNG), the tab is gone and nothing is written; on again it works; a closed chart gate refuses all three kinds; a chart that cannot be drawn is refused', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  const mara = await house(diary, 'Mara Gatehouse', { name: NAME });
  const KINDS = ['mesoamerican-birth', 'fengshui-mansions', 'fengshui-plate'] as const;
  const OFF_WORDS: Record<(typeof KINDS)[number], string> = {
    'mesoamerican-birth': 'The Mesoamerican chart is switched off in Settings.',
    'fengshui-mansions': 'The Feng Shui chart is switched off in Settings.',
    'fengshui-plate': 'The Feng Shui chart is switched off in Settings.',
  };
  // Off by default: no tab, no state, and every request is refused with the typed finding.
  await openApp(page, `/entities/${mara.id}`);
  await expect(charts(page).getByRole('tab').first()).toBeVisible();
  await expect(mmTab(page)).toHaveCount(0);
  await expect(fsTab(page)).toHaveCount(0);
  await expect(charts(page).locator('[data-key^="meso."], [data-key^="fengshui."]')).toHaveCount(0);
  for (const kind of KINDS)
    for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
      const res = await requestExport(diary, mara.id, exportBody(kind, over));
      expect(res.status(), `${kind} ${JSON.stringify(over)}`).toBe(422);
      const json = (await res.json()) as {
        errors: { code: string; pointer?: string; detail?: string }[];
      };
      const found = json.errors.find((e) => e.code === 'CHART_SYSTEM_OFF');
      expect(found?.pointer).toBe('/body/chart');
      expect(found?.detail).toBe(OFF_WORDS[kind]);
      expect(JSON.stringify(json)).not.toMatch(/Priya|Cycles|Kuala|2012/);
    }
  expect(await exportsOf(diary, mara.id)).toHaveLength(0);

  // On: the tabs and a picture. Off again: the tab goes and the request is refused once more.
  await mesoOn(diary);
  await fsOn(diary);
  const ok = await requestExport(
    diary,
    mara.id,
    exportBody('mesoamerican-birth', { preview: true }),
  );
  expect(ok.status()).toBe(200);
  await openMeso(page, mara.id);
  await diary.send('PATCH', '/api/settings/charts', { mesoamerican: { enabled: false } });
  await page.reload();
  await expect(charts(page).getByRole('tab').first()).toBeVisible();
  await expect(mmTab(page)).toHaveCount(0);
  await expect(fsTab(page)).toBeVisible();
  const again = await requestExport(diary, mara.id, exportBody('mesoamerican-birth'));
  expect(again.status()).toBe(422);
  expect(JSON.stringify(await again.json())).toContain('CHART_SYSTEM_OFF');
  // The print view of a system that is off draws no picture.
  await page.goto(`/entities/${mara.id}/chart/print?kind=mesoamerican`);
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
  await expect(page.locator('main svg [data-key^="meso."]')).toHaveCount(0);
  await diary.send('PATCH', '/api/settings/charts', { feng_shui: { enabled: false } });
  await page.goto(`/entities/${mara.id}/chart/print?kind=fengshui`);
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
  await expect(page.locator('main svg [data-key^="fengshui."]')).toHaveCount(0);
  expect(await exportsOf(diary, mara.id)).toHaveLength(0);

  // The chart gate: under `strip` the charts do not leave (they carry the birth date), whatever the kind.
  await mesoOn(diary);
  await fsOn(diary, '2026');
  await diary.updateSettings({ redaction_defaults: { clipboard: 'strip', file: 'strip' } });
  for (const kind of KINDS) {
    const res = await requestExport(diary, mara.id, exportBody(kind));
    expect(res.status(), `${kind} under strip`).toBe(409);
    const json = (await res.json()) as { code: string; errors: { code: string }[] };
    expect(json.code).toBe('CONSENT_REQUIRED');
    expect(json.errors.map((e) => e.code)).toContain('CHARTS_WITHHELD');
    expect(JSON.stringify(json)).not.toMatch(/Priya|Cycles|Kuala|2012/);
  }
  expect(await exportsOf(diary, mara.id)).toHaveLength(0);
  // The screen is the owner's own: the page still draws, and the dialog tells the person why a file cannot be had.
  await diary.updateSettings({ redaction_defaults: { clipboard: 'none', file: 'none' } });
  // A property with no birth date has no Birth data for the Mesoamerican count: refused as a chart that cannot be drawn.
  const bare = await house(diary, 'Bare Property', { gender: undefined, birth: undefined });
  const none = await requestExport(diary, bare.id, exportBody('mesoamerican-birth'));
  expect(none.status()).toBe(422);
  expect(JSON.stringify(await none.json())).toContain('CHART_NOT_COMPUTABLE');
  const noKua = await requestExport(diary, bare.id, exportBody('fengshui-mansions'));
  expect(noKua.status()).toBe(422);
  expect(JSON.stringify(await noKua.json())).toContain('CHART_NOT_COMPUTABLE');
  expect(await exportsOf(diary, bare.id)).toHaveLength(0);
});

// =================================================================================================================================
// The Appearance row, the print view
// =================================================================================================================================

test('Appearance: the cycles family has its own row (five families, the new one last) with a light and a dark sample, choosing Print styles the page picture and a saved file, and the record names the style', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  const born = await person(diary, NAME, { birth: BORN });
  await mesoOn(diary);
  await openApp(page, '/settings#chart-appearance');
  const appearance = page.getByRole('region', { name: 'Appearance' });
  await expect(appearance).toBeVisible();
  // Five families, the calendar and cycle one last.
  await expect(appearance.locator('fieldset > legend')).toHaveText([
    'Western chart',
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Vedic chart',
    'Calendar and cycle diagrams',
  ]);
  const row = appearance.getByRole('group', { name: 'Calendar and cycle diagrams', exact: true });
  await row.scrollIntoViewIfNeeded();
  const previews = row.getByRole('img');
  await expect(previews).toHaveCount(2);
  const srcs = await previews.evaluateAll((all) => all.map((i) => (i as HTMLImageElement).src));
  expect(srcs[0]).toMatch(
    /\/api\/chart-styles\/preview\?family=cycles&style=chart-style-default%401\.0\.0&theme=light$/,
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
  // The other families still show the default look, and nothing else was saved.
  expect(
    ((await diary.get('/api/settings')) as { chart_styles?: unknown }).chart_styles ?? {},
  ).toEqual({});

  // Choose Print for this family only.
  await row
    .getByRole('combobox', { name: 'Style' })
    .selectOption({ label: 'Print (black and white)' });
  await expect(
    page.getByText('Style for the Calendar and cycle diagrams: Print (black and white).'),
  ).toBeVisible();
  const settings = await diary.get<{ chart_styles?: Record<string, string> }>('/api/settings');
  expect(settings.chart_styles).toEqual({ cycles: 'chart-style-print' });
  for (const img of await row.getByRole('img').all())
    await expect(img).toHaveAttribute('src', /family=cycles&style=chart-style-print%401\.0\.0/);

  // The picture on the person page takes the style (custom properties set from script), and so does a saved file.
  await openMeso(page, born.id);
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
    ['mesoamerican-birth', 'chart-style-print@1.0.0'],
  ]);
});

test('the print view takes ?kind=mesoamerican and ?kind=fengshui with the closed words orientation and plate; an unknown word is ignored and never echoed; the paper is white; nothing is recorded (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  const mara = await house(diary, 'Mara Gatehouse', { name: NAME });
  await mesoOn(diary);
  await fsOn(diary, '2026');
  const scenes = (p: Page) => p.locator('main svg.scene');

  // Mesoamerican: the picture, the bare page (no navigation, no choices), the table twin and the fixed footer.
  await page.goto(`/entities/${mara.id}/chart/print?kind=mesoamerican`);
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
  await expect(scenes(page)).toHaveCount(1);
  await expect(scenes(page).locator(':scope > title')).toHaveText(
    'Mesoamerican birth day. Dreamspell count (modern, 1990), not the traditional count',
  );
  await expect(page.locator('main [data-mark]')).toHaveCount(MESO_KEYS.length);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.locator('main').getByRole('table').first()).toBeVisible();
  await expect(
    page.getByText(/This is a calculation, not an interpretation\./).first(),
  ).toBeVisible();

  // Feng Shui: both figures (the compass and the plate) and the closed words, South at the top by default.
  for (const [query, top, plateTitle] of [
    ['&orientation=north_up&plate=natal', 'North at the top', 'Feng Shui, Flying Stars plate'],
    ['&orientation=south_up&plate=annual', 'South at the top', 'Feng Shui, annual stars plate'],
    ['', 'South at the top', 'Feng Shui, Flying Stars plate'],
    ['&orientation=sideways&plate=weekly', 'South at the top', 'Feng Shui, Flying Stars plate'],
    [
      '&orientation=NORTH_UP&plate=%3Cscript%3E',
      'South at the top',
      'Feng Shui, Flying Stars plate',
    ],
    [
      // the first of a repeated word counts; a plate the chart does not hold (a year, no date: no monthly plate) is the flying stars
      '&orientation=north_up&orientation=south_up&plate=monthly&plate=natal',
      'North at the top',
      'Feng Shui, Flying Stars plate',
    ],
  ] as const) {
    await page.goto(`/entities/${mara.id}/chart/print?kind=fengshui${query}`);
    await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
    await expect(scenes(page), query).toHaveCount(3); // the compass, the plate and (wave 3) the ring of the 24 mountains
    await expect(scenes(page).nth(1).locator(':scope > title'), query).toHaveText(plateTitle);
    // The pictures say which end is up (the sentence above the palaces table says its own order and is not a picture).
    const said = (await page.locator('main figure').allInnerTexts()).join('\n');
    expect(said, query).toContain(top);
    expect(said, query).not.toContain(
      top === 'North at the top' ? 'South at the top' : 'North at the top',
    );
    const html = await page.content();
    expect(html, query).not.toMatch(/sideways|weekly|NORTH_UP|%3Cscript/);
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByRole('radio')).toHaveCount(0);
    await expect(page.locator('main [data-hint]')).toHaveCount(0);
  }

  // The paper: white, black ink, nothing runs off the sheet; it saves as a PDF.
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
  const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.length).toBeGreaterThan(8_000);
  await page.emulateMedia({ media: 'screen' });

  // The link on the tabs carries the choices the person made; printing is not an export.
  await openFs(page, mara.id);
  await panel(page).getByRole('radio', { name: NORTH_UP }).check();
  await panel(page).getByRole('link', { name: PRINT }).click();
  await expect(page).toHaveURL(
    /\/chart\/print\?kind=fengshui&as_of=\d{4}-\d\d-\d\d&orientation=north_up&plate=natal$/,
  );
  await expect(scenes(page)).toHaveCount(3);
  expect(await exportsOf(diary, mara.id)).toHaveLength(0);
});

// =================================================================================================================================
// Forced colours, a phone, the card
// =================================================================================================================================

test('forced colours: the frame and the text of each picture are CanvasText, a pinned mark is Highlight, and the Dreamspell label is still told by its words', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const mara = await house(diary, 'Mara Gatehouse', { name: NAME });
  await mesoOn(diary);
  await fsOn(diary, '2026');
  await page.emulateMedia({ forcedColors: 'active' });
  // What the picture is painted with now, as colours: the strokes (not the invisible hit shapes), the text, and the pinned mark's stroke.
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
  const check = async (fig: Locator, what: string) => {
    const idle = await paint(fig);
    expect(idle.strokes.length, `${what} strokes`).toBeGreaterThan(5);
    expect(new Set(idle.strokes), `${what} idle strokes`).toEqual(new Set([idle.canvasText]));
    expect(idle.texts.length, `${what} words`).toBeGreaterThan(5);
    expect(new Set(idle.texts), `${what} idle text`).toEqual(new Set([idle.canvasText]));
    expect(idle.highlight).not.toBe(idle.canvasText);
    const first = fig.locator('[data-mark]').first();
    await first.focus();
    await page.keyboard.press('Enter');
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    const pinned = await paint(fig);
    expect(pinned.pinned, `${what} pinned mark`).toBe(pinned.highlight);
    expect(new Set(pinned.texts), `${what} pinned text`).toEqual(new Set([pinned.canvasText]));
    await page.keyboard.press('Escape');
  };
  await openMeso(page, mara.id);
  await check(figure(page), 'Mesoamerican');
  await expect(figure(page).locator('svg.scene')).toContainText(
    'Dreamspell count (modern, 1990), not the traditional count',
  );
  await openFs(page, mara.id);
  await check(figure(page).nth(0), 'compass');
  await check(figure(page).nth(1), 'plate');
  // The dialog keeps a visible edge too: the chosen kind has the thicker border.
  const box = await openDialog(page);
  await expect(box.getByRole('radio', { name: 'Feng Shui, Eight Mansions compass' })).toBeChecked();
  const borders = await box
    .locator('label.chip')
    .evaluateAll((all) => all.map((l) => getComputedStyle(l).borderTopWidth));
  expect(borders).toContain('3px');
});

test('on a phone (390 px) the pictures fit the screen: the Mesoamerican figure (2x zoom, the dialog) and, with no sideways scroll of the page, the two Feng Shui pictures, the dialog and the print views', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  const mara = await house(diary, 'Mara Gatehouse', { name: NAME });
  await mesoOn(diary);
  await fsOn(diary, '2026-06-15');
  await page.setViewportSize({ width: 390, height: 844 });
  // The Mesoamerican figure is measured on its own (the page-level check is in the test below: the Dreamspell table is what makes the page wide).
  const withinScreen = async (el: Locator) => {
    const b = await el.boundingBox();
    return b !== null && b.x >= -1 && b.x + b.width <= 391;
  };
  await openMeso(page, mara.id);
  const meso = figure(page);
  expect(await withinScreen(meso), 'Mesoamerican picture').toBe(true);
  await meso.getByRole('button', { name: '2×' }).click();
  await expect(meso.locator('.stage')).toHaveClass(/z2/);
  expect(await withinScreen(meso), 'Mesoamerican at 2x').toBe(true);
  await expect(meso.getByRole('region', { name: /Mesoamerican birth day/ })).toBeAttached();
  await meso.getByRole('button', { name: '1×' }).click();
  let box = await openDialog(page);
  expect((await box.boundingBox())?.width).toBeLessThanOrEqual(390);
  await box.getByRole('button', { name: 'Download SVG' }).scrollIntoViewIfNeeded();
  await expect(box.getByRole('button', { name: 'Download SVG' })).toBeInViewport();
  await page.keyboard.press('Escape');

  await openFs(page, mara.id);
  await expect(figure(page)).toHaveCount(3);
  for (const orientation of [SOUTH_UP, NORTH_UP]) {
    await panel(page).getByRole('radio', { name: orientation }).check();
    expect(await fitsWidth(page), `Feng Shui pictures ${orientation}`).toBe(true);
    for (const fig of await figure(page).all()) {
      await fig.getByRole('button', { name: '2×' }).click();
      expect(await fitsWidth(page), 'a Feng Shui picture at 2x').toBe(true);
      await fig.getByRole('button', { name: '1×' }).click();
    }
  }
  await panel(page).getByRole('radio', { name: 'Monthly' }).check();
  expect(await fitsWidth(page), 'the monthly plate').toBe(true);
  box = await openDialog(page);
  expect(await fitsWidth(page), 'the Feng Shui dialog').toBe(true);
  expect((await box.boundingBox())?.width).toBeLessThanOrEqual(390);
  await page.keyboard.press('Escape');
  for (const query of [
    'kind=fengshui&orientation=north_up&plate=natal',
    'kind=fengshui&orientation=south_up&plate=monthly',
  ]) {
    await page.goto(`/entities/${mara.id}/chart/print?${query}`);
    await expect(page.locator('main svg.scene').first()).toBeAttached();
    expect(await fitsWidth(page), `print view ${query}`).toBe(true);
  }
  await page.goto(`/entities/${mara.id}/chart/print?kind=mesoamerican`);
  await expect(page.locator('main svg.scene').first()).toBeAttached();
  expect(
    await withinScreen(page.locator('main figure').first()),
    'the Mesoamerican print figure',
  ).toBe(true);
});

// Found by this spec, fixed in MesoamericanChart.svelte: the four-column Dreamspell table is inside a ScrollRegion, so the page never scrolls sideways.
test('on a phone (390 px) the Mesoamerican tab and its print view do not scroll the page sideways', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const born = await person(diary, NAME, { birth: BORN });
  await mesoOn(diary);
  await page.setViewportSize({ width: 390, height: 844 });
  await openMeso(page, born.id, false);
  expect.soft(await fitsWidth(page), 'the Mesoamerican tab as a table').toBe(true);
  await showPicture(page, 'meso.a.lc.baktun');
  expect.soft(await fitsWidth(page), 'the Mesoamerican tab with the picture').toBe(true);
  await page.goto(`/entities/${born.id}/chart/print?kind=mesoamerican`);
  await expect(page.locator('main svg.scene').first()).toBeAttached();
  expect.soft(await fitsWidth(page), 'the Mesoamerican print view').toBe(true);
});

test('the person-page card never draws these charts, even for a person who last looked at the Mesoamerican or Feng Shui tab', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const born = await person(diary, NAME, { birth: BORN });
  await mesoOn(diary);
  await fsOn(diary);
  for (const open of [openMeso, openFs]) {
    await open(page, born.id);
    // The tab is the chart last looked at (remembered on this device). The card still draws one of the classic three.
    await page.reload();
    await expect(card(page)).toBeVisible();
    await expect(card(page).locator('svg [data-key="western.body.sun"]')).toBeAttached();
    await expect(
      card(page).locator('svg [data-key^="meso."], svg [data-key^="fengshui."]'),
    ).toHaveCount(0);
    await expect(card(page)).not.toContainText(/Mesoamerican|Tzolk|Dreamspell|Feng Shui|Kua/);
    await expect(card(page)).toContainText('This is a calculation, not an interpretation.');
    expect(await serious(page), 'the card').toEqual([]);
  }
});

// =================================================================================================================================
// Beginner mode and the two built-in guides
// =================================================================================================================================

test('Beginner mode: an (i) on a pinned mark speaks for its term from the built-in guide (structural text), the legend lists the terms, the picture is the same markup on or off, and in print there is no (i), no legend and no guide asked for', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  const born = await person(diary, NAME, { birth: BORN });
  await mesoOn(diary);
  await fsOn(diary);
  const seen = guideRequests(page);
  // Off (the default): the picture as drawn (the control for the next half), no legend, no (i) on a pinned mark, no guide asked for.
  await openMeso(page, born.id);
  let fig = figure(page);
  const off = await pictureMarkup(fig);
  await expect(fig.getByRole('button', { name: LEGEND })).toHaveCount(0);
  await fig.locator('[data-mark="meso.a.tzolkin"]').focus();
  await page.keyboard.press('Enter');
  await expect(fig.locator('[data-hint]')).toHaveCount(0);
  await expect(fig.getByRole('button', { name: /^About/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.waitForLoadState('networkidle');
  expect(seen, 'no guide request with the mode off').toEqual([]);

  // On: the (i) of a pinned mark, the legend, the same picture bytes.
  await diary.updateSettings({ beginner_mode: true });
  await page.reload();
  await mmTab(page).click();
  fig = figure(page);
  await expect(fig.getByRole('button', { name: LEGEND })).toBeVisible();
  expect(await pictureMarkup(fig)).toBe(off);
  await fig.locator('[data-mark="meso.a.tzolkin"]').focus();
  await page.keyboard.press('Enter');
  const about = fig.getByRole('button', { name: "About Tzolk'in" });
  await expect(about).toBeVisible();
  // The picture is still ONE tab stop over its marks, with the (i) pinned.
  await expect(fig.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
  await about.click();
  const pop = page.locator(`#${await about.getAttribute('aria-controls')}`);
  await expect(pop).toContainText(
    'The 260-day count: a number from 1 to 13 and one of twenty day signs',
  );
  await expect(pop).toContainText(
    'From the guide: Mesoamerican calendars glossary. Explains a term, not a reading of your chart.',
  );
  await page.keyboard.press('Escape');
  // The cross has its terms too (the Dreamspell count is told apart from the traditional one).
  await fig.locator('[data-mark="meso.b.centre"]').focus();
  await page.keyboard.press('Enter');
  await expect(fig.getByRole('button', { name: /^About / })).toBeVisible();
  await page.keyboard.press('Escape');
  await fig.getByRole('button', { name: LEGEND }).click();
  const legend = fig.locator('[data-chart-legend] .panel');
  await expect(legend).toBeVisible();
  await expect(legend).toContainText('Mesoamerican calendars');
  for (const term of ["Tzolk'in", 'Haab', 'Calendar Round', 'Long Count', 'Dreamspell count'])
    await expect(legend.getByText(term, { exact: true }).first()).toBeVisible();
  expect(seen.length, 'the guides are asked for with the mode on').toBeGreaterThan(0);

  // Feng Shui: the compass sector has the group term of the eight mansion names, a plate cell has its star terms.
  await openFs(page, born.id);
  const compass = figure(page).first();
  await expect(compass.getByRole('button', { name: LEGEND })).toBeVisible();
  await compass.locator('[data-mark="fengshui.mansions.sector.N"]').focus();
  await page.keyboard.press('Enter');
  const mansion = compass.getByRole('button', { name: /^About / });
  await expect(mansion).toBeVisible();
  await mansion.click();
  const mpop = page.locator(`#${await mansion.getAttribute('aria-controls')}`);
  await expect(mpop).toContainText(/mansion/i);
  await expect(mpop).toContainText('From the guide: Feng Shui glossary.');
  await page.keyboard.press('Escape');

  // Print: no (i), no legend, no guide asked for.
  const inPrint = guideRequests(page);
  for (const query of ['kind=mesoamerican', 'kind=fengshui&orientation=north_up&plate=natal']) {
    await page.goto(`/entities/${born.id}/chart/print?${query}`);
    await expect(page.locator('main figure [data-mark]').first()).toBeAttached();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-hint]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: LEGEND })).toHaveCount(0);
  }
  expect(inPrint, 'the print view asked for no guide').toEqual([]);
});

// =================================================================================================================================
// axe, light and dark, English and 简体中文
// =================================================================================================================================

for (const [locale, scheme] of [
  ['en', 'light'],
  ['en', 'dark'],
  ['zh-CN', 'light'],
  ['zh-CN', 'dark'],
] as const) {
  test(`the Mesoamerican picture (idle, pinned, the leap day), its dialog and its print view pass axe (${locale}, ${scheme})`, async ({
    page,
    diary,
  }) => {
    test.setTimeout(180_000);
    const born = await person(diary, NAME, { birth: BORN });
    const leap = await person(diary, 'Lee Leapday', { birth: LEAP });
    await mesoOn(diary);
    await diary.updateSettings({ ui_locale: locale });
    await page.emulateMedia({ colorScheme: scheme });
    await openMeso(page, born.id);
    const fig = figure(page);
    expect.soft(await serious(page), `idle (${locale}, ${scheme})`).toEqual([]);
    // A crowded mark of each panel pinned.
    for (const key of ['meso.a.tzolkin', 'meso.b.centre']) {
      await fig.locator(`[data-mark="${key}"]`).focus();
      await page.keyboard.press('Enter');
      await expect(fig.locator(`[data-mark="${key}"]`)).toHaveAttribute('aria-pressed', 'true');
      expect.soft(await serious(page), `${key} pinned (${locale}, ${scheme})`).toEqual([]);
    }
    // The dialog open on the picture, then its PNG options.
    const box = await openDialog(page);
    await still(box);
    expect.soft(await serious(page), `dialog (${locale}, ${scheme})`).toEqual([]);
    await box.getByRole('radio', { name: 'PNG' }).check();
    await decoded(page);
    await still(box);
    expect.soft(await serious(page), `dialog, PNG options (${locale}, ${scheme})`).toEqual([]);
    await page.keyboard.press('Escape');
    // The typed state of the cross (29 February).
    await openMeso(page, leap.id);
    await expect(figure(page).locator('[data-mark="meso.b.state"]')).toBeAttached();
    expect.soft(await serious(page), `leap day (${locale}, ${scheme})`).toEqual([]);
    // The print view.
    await page.goto(`/entities/${born.id}/chart/print?kind=mesoamerican`);
    await expect(page.locator('main svg.scene').first()).toBeAttached();
    expect.soft(await serious(page), `print (${locale}, ${scheme})`).toEqual([]);
    // The Appearance row of the family.
    await openApp(page, '/settings#chart-appearance');
    await page.locator('#chart-appearance').scrollIntoViewIfNeeded();
    await expect
      .poll(() => serious(page), { message: `Appearance (${locale}, ${scheme})` })
      .toEqual([]);
  });

  test(`the Feng Shui pictures (idle, pinned, North at the top, the plates), the dialog and the print view pass axe (${locale}, ${scheme})`, async ({
    page,
    diary,
  }) => {
    test.setTimeout(180_000);
    const mara = await house(diary, 'Mara Gatehouse', { name: NAME });
    await fsOn(diary, '2026-06-15');
    await diary.updateSettings({ ui_locale: locale });
    await page.emulateMedia({ colorScheme: scheme });
    await openFs(page, mara.id);
    expect.soft(await serious(page), `idle (${locale}, ${scheme})`).toEqual([]);
    const [compass, plate] = [figure(page).nth(0), figure(page).nth(1)];
    for (const [fig, key] of [
      [compass, 'fengshui.mansions.sector.S'],
      [plate, 'fengshui.plate.cell.c'],
    ] as const) {
      await fig.locator(`[data-mark="${key}"]`).focus();
      await page.keyboard.press('Enter');
      await expect(fig.locator(`[data-mark="${key}"]`)).toHaveAttribute('aria-pressed', 'true');
      expect.soft(await serious(page), `${key} pinned (${locale}, ${scheme})`).toEqual([]);
    }
    await panel(page).getByRole('radio', { name: NORTH_UP }).check();
    await expect(figure(page).nth(0)).toContainText(/North at the top|北在上/);
    expect.soft(await serious(page), `North at the top (${locale}, ${scheme})`).toEqual([]);
    for (const name of [/^(Annual|流年)$/, /^(Monthly|流月)$/]) {
      await panel(page).getByRole('radio', { name }).check();
      expect.soft(await serious(page), `plate ${name} (${locale}, ${scheme})`).toEqual([]);
    }
    const box = await openDialog(page);
    await still(box);
    expect.soft(await serious(page), `dialog (${locale}, ${scheme})`).toEqual([]);
    await page.keyboard.press('Escape');
    for (const query of [
      'kind=fengshui&orientation=north_up&plate=natal',
      'kind=fengshui&orientation=south_up&plate=monthly',
    ]) {
      await page.goto(`/entities/${mara.id}/chart/print?${query}`);
      await expect(page.locator('main svg.scene').first()).toBeAttached();
      expect.soft(await serious(page), `print ${query} (${locale}, ${scheme})`).toEqual([]);
    }
  });
}
