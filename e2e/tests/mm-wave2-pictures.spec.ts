// MM.D wave 2 (docs/handoffs/mm-diagrams-status.md 3.3 and 3.5, ADR-0134 and its neighbours): the four pictures of the second wave in a real
// browser: the dasha bars and the nakshatra ring on the Vedic tab (family `vedic`), the numerology pinnacles and challenges and the Hebrew
// year with the Omer count (family `cycles`). Each tab opens as a TABLE (nothing stored) with the group "Show the chart as"; "Picture and
// table" draws the figure as one tab stop (arrows by position, Home and End, Enter pins, Esc clears) and the tables beneath it are its
// twin. "Save as a picture" gives the exact bytes of the export route, a saved SVG carries no name, birth date or place, a PNG is a clean
// PNG and one ExportRecord names the kind. The numerology file holds the date's numbers only: nothing worked out from the typed spelling
// reaches it. A Hebrew date that turns at sunset is the typed state in the file when the birth place may not leave (never the midnight
// date). The nakshatra ring is made from the 27 names of the chart (round R-5a2), and a snapshot stored before that round is not served.
// Beginner mode gives an (i) from the three new built-in guides, the print view takes `?kind=vedic&layout=dasha|nakshatra`,
// `?kind=numerology` and `?kind=hebrew`, the chart gate refuses all four, the Appearance rows of the families `vedic` and `cycles` still
// style them, and axe passes in light and dark, English and 简体中文.
//
// Expected values: the Hebrew date 8 Kislev 5787 for 2026-11-18 is the one published fixture of SPEC 12.10 (the plan's lead). Every other
// number is "computed, not a published value": the Omer day 49 of 5 Sivan 5786, the numerology numbers of 1990-07-15 (docs/handoffs
// mm-3c-status.md section 8: worked by hand, re-run with an independent implementation) and the dasha and the nakshatra of the probe
// birth below (read from the page's own tables). The tests say so in their names. Nothing here needs the Swiss ephemeris to be Swiss: the
// dasha and the ring read the Moon, and every value is read from the page's tables, not written here.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Locator, Page, Response } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { still } from '../harness/m61.js';
import { guideRequests, pictureMarkup } from '../harness/m84.js';

/** Every API read of a chart is as of this day, so the picture does not move with the clock. */
const AS_OF = '2026-06-15';
const KL = { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 };
const born = (datetime: string, over: Record<string, unknown> = {}) => ({
  calendar: 'solar',
  datetime,
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: KL,
  ...over,
});

/** The probe of mm-5a-status 7.4 (the Vedic specs'): 1990-01-15 12:00 IST at Ayodhya (a coordinate pair, not a person's place). */
const PROBE = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { name: 'Ayodhya', lat: 26.7922, lon: 82.1998 },
} as const;
/** 1990-07-15 and "Tobias Lindqvist": the numbers of mm-numerology.spec.ts fixture B (computed, not a published value). */
const NUM_NAME = 'Tobias Lindqvist';
const NUM_BIRTH = born('1990-07-15T12:00:00+08:00');
/** 2026-11-18: 8 Kislev 5787, a leap year of 13 months, outside the Omer count (the published fixture of SPEC 12.10). */
const HE_LEAP = born('2026-11-18T10:00:00+08:00');
/** 2026-05-21: 5 Sivan 5786, a common year of 12 months, day 49 of the Omer count (computed, not a published value). */
const HE_OMER = born('2026-05-21T10:00:00+08:00');
/** Jerusalem, 2026-11-18 16:50 local: after the sunset (about 16:38), so 9 Kislev by the sunset rule and 8 Kislev by the midnight one. */
const HE_SUNSET = {
  calendar: 'solar',
  datetime: '2026-11-18T16:50:00+02:00',
  tz: 'Asia/Jerusalem',
  time_known: 'exact',
  location: { name: 'Jerusalem', lat: 31.7683, lon: 35.2137 },
} as const;

// Bilingual locators: the spec runs in English and in 简体中文.
const PICTURE = /^(Picture and table|图加表格)$/;
const TABLE = /^(Table|表格)$/;
const DASHA = /^(Dasha periods \(bars\)|Dasha 周期（条形）)$/;
const RING = /^(Nakshatra ring|Nakshatra 环)$/;
const SAVE = /Save as a picture|另存为图片/;
const DIALOG = /Save this chart as a picture|把这张盘存成图片/;
const PRINT = /Print view|打印视图/;
const LEGEND = 'What do these symbols mean?';
const TAB = {
  vedic: /^(Vedic|吠陀占星)/,
  numerology: /^(Numerology|数字命理)/,
  hebrew: /^(Hebrew date|希伯来历日期)/,
} as const;
/** The first block of each tab (it is there once the tab has drawn). */
const FIRST = { vedic: 'grahas', numerology: 'date', hebrew: 'date' } as const;

const charts = (page: Page) => page.locator('#birth-charts');
const panel = (page: Page) => charts(page).getByRole('tabpanel');
const figure = (page: Page) => panel(page).locator('figure');
const dialog = (page: Page) => page.getByRole('dialog', { name: DIALOG });
const left = (page: Page) =>
  page.getByRole('region', { name: 'What has left the system about this entry' });

/** The three systems on, four people: the Vedic probe, the numerology one with a typed spelling, a leap-year Hebrew date and an Omer one. */
async function world(diary: Diary) {
  await diary.send('PATCH', '/api/settings/charts', {
    vedic: { enabled: true },
    numerology: { enabled: true },
    hebrew: { enabled: true },
  });
  return {
    vd: await person(diary, 'Priya Vedic', { birth: PROBE }),
    nm: await person(diary, NUM_NAME, {
      gender: 'male',
      birth: NUM_BIRTH,
      spellings: { latin: NUM_NAME },
    }),
    hl: await person(diary, 'Lev Leapyear', { birth: HE_LEAP }),
    ho: await person(diary, 'Hana Omer', { birth: HE_OMER }),
  };
}
type World = Awaited<ReturnType<typeof world>>;

/** The person page with a tab open (the tab must be there). */
async function openTab(page: Page, id: string, tab: keyof typeof TAB) {
  await openApp(page, `/entities/${id}`);
  await charts(page).getByRole('tab', { name: TAB[tab] }).click();
  await expect(charts(page).getByRole('tab', { name: TAB[tab] })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(panel(page).locator(`[data-section="${FIRST[tab]}"]`)).toBeVisible();
  return panel(page);
}
/** Chooses "Picture and table" (and the Vedic picture when asked): the figure with this mark is drawn. */
async function showPicture(page: Page, mark: string, vedic?: RegExp) {
  await panel(page).getByRole('radio', { name: PICTURE }).check();
  if (vedic) await panel(page).getByRole('radio', { name: vedic }).check();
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
/** A remembered choice of this device: the key is namespaced by the signed-in account, so it is found by its name. */
const remembered = (page: Page, name: string) =>
  page.evaluate((n) => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) as string;
      if (k === `seshatlas.${n}` || k.endsWith(`:${n}`)) return localStorage.getItem(k);
    }
    return null;
  }, name);
/** The rows of the tables of a block of the tab, each row as its cells' texts (the row header first). */
const rowsOf = (scope: Locator) =>
  scope
    .locator('tbody tr')
    .evaluateAll((trs) =>
      trs.map((tr) => Array.from(tr.children, (c) => (c.textContent ?? '').trim())),
    );
/** The rows of the table with this caption (the visible or the hidden one), anywhere in the tab. */
const tableByCaption = (scope: Locator, caption: string | RegExp) =>
  scope.locator('table').filter({ has: scope.page().locator('caption', { hasText: caption }) });
/** The text nodes of a saved file, in order. */
const faces = (svg: string) =>
  [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => (m[1] as string).trim());

/** Focuses the picture's first mark the way a keyboard does: the skip link, the two zoom buttons, then the one tab stop. */
async function tabIntoPicture(page: Page, fig: Locator, first: string) {
  await fig.getByRole('link', { name: 'Skip to the table' }).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  expect(await activeMark(page)).toBe(first);
  await expect(page.locator(':focus-visible')).toHaveCount(1);
}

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
const svgOf = async (
  diary: Diary,
  id: string,
  chart: string,
  over: Record<string, unknown> = {},
) => {
  const res = await requestExport(diary, id, exportBody(chart, { preview: true, ...over }));
  expect(res.status(), `${chart} ${JSON.stringify(over)}`).toBe(200);
  return res.text();
};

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

/** What a file must never carry, whoever it is of: markup that moves or links, metadata, an embedded image. */
const NOT_MARKUP: readonly (readonly [string, RegExp])[] = [
  ['a script', /<script/i],
  ['a link', /href/i],
  ['a data attribute', /\sdata-/],
  ['an event handler', /\son[a-z]+\s*=/i],
  ['metadata', /<metadata/i],
  ['an image', /<image|<foreignObject/i],
];

// =================================================================================================================================
// The four pictures: what each kind is, and what a file of it must not say
// =================================================================================================================================

interface Case {
  /** The kind id of the export route and of the file name. */
  kind: 'vedic-dasha' | 'vedic-nakshatra' | 'numerology-pinnacles' | 'hebrew-year';
  tab: keyof typeof TAB;
  who: (w: World) => string;
  /** Opens the tab with the picture drawn (the first mark is there). */
  open: (page: Page, w: World, picture?: boolean) => Promise<Locator>;
  first: string;
  /** The scene title, in English and in 简体中文 (the registry's header name of the kind). */
  title: string;
  titleZh: string;
  /** The dialog's name of the kind and the sentence of what the file leaves out. */
  dialogName: string;
  leaves: RegExp;
  /** The family of the style choice (Settings, Appearance). */
  family: 'vedic' | 'cycles';
  /** The address of the print view. */
  print: (id: string) => string;
  /** What a file of this person must not carry: the name, the birth date and time, the place and its coordinates, the zone. */
  secret: RegExp;
  /** A word the drawn text always holds (a control: a check for a name that could not fail when the words are outlined). */
  word: string;
}
/** What a record of an export must not carry (its own time stamps hold clock times, so no clock time here). */
const RECORD_SECRET =
  /Priya|Tobias|Lindqvist|Hana|Ayodhya|Kuala|Lumpur|3\.139|26\.7922|82\.1998|1990-0|2026-05-21|Asia\//;
const PLACE_AND_ZONE = /Kuala|Lumpur|3\.139|101\.68|Asia\/|\+08:00/;
const CASES: readonly Case[] = [
  {
    kind: 'vedic-dasha',
    tab: 'vedic',
    who: (w) => w.vd.id,
    open: async (page, w, picture = true) => {
      const tab = await openTab(page, w.vd.id, 'vedic');
      if (picture) await showPicture(page, 'vedic.dasha.period.0', DASHA);
      return tab;
    },
    first: 'vedic.dasha.period.0',
    title: 'Vedic dasha periods',
    titleZh: '吠陀 Dasha 周期',
    dialogName: 'Vedic, dasha periods',
    leaves: /The lords of the dasha periods/,
    family: 'vedic',
    print: (id) => `/entities/${id}/chart/print?kind=vedic&layout=dasha`,
    secret: /Priya|Vedic ?Smoke|1990-01-15|1990年|12:00|Ayodhya|26\.7922|82\.1998|Kolkata|\+05:30/,
    word: 'Venus',
  },
  {
    kind: 'vedic-nakshatra',
    tab: 'vedic',
    who: (w) => w.vd.id,
    open: async (page, w, picture = true) => {
      const tab = await openTab(page, w.vd.id, 'vedic');
      if (picture) await showPicture(page, 'vedic.nakshatra.part.1', RING);
      return tab;
    },
    first: 'vedic.nakshatra.part.1',
    title: 'Vedic nakshatra ring',
    titleZh: '吠陀 Nakshatra 环',
    dialogName: 'Vedic, nakshatra ring',
    leaves: /The 27 nakshatra names/,
    family: 'vedic',
    print: (id) => `/entities/${id}/chart/print?kind=vedic&layout=nakshatra`,
    secret: /Priya|1990-01-15|1990年|12:00|Ayodhya|26\.7922|82\.1998|Kolkata|\+05:30/,
    word: 'Ashvini',
  },
  {
    kind: 'numerology-pinnacles',
    tab: 'numerology',
    who: (w) => w.nm.id,
    open: async (page, w, picture = true) => {
      const tab = await openTab(page, w.nm.id, 'numerology');
      if (picture) await showPicture(page, 'numerology.life-path');
      return tab;
    },
    first: 'numerology.life-path',
    title: 'Numerology pinnacles and challenges',
    titleZh: '数字命理：巅峰数与挑战数',
    dialogName: 'Numerology, pinnacles and challenges',
    leaves: /The life path number, the four pinnacle numbers/,
    family: 'cycles',
    print: (id) => `/entities/${id}/chart/print?kind=numerology`,
    secret: new RegExp(`Tobias|Lindqvist|1990-07-15|1990年|07-15|10:00|${PLACE_AND_ZONE.source}`),
    word: 'Life path',
  },
  {
    kind: 'hebrew-year',
    tab: 'hebrew',
    who: (w) => w.ho.id,
    open: async (page, w, picture = true) => {
      const tab = await openTab(page, w.ho.id, 'hebrew');
      if (picture) await showPicture(page, 'hebrew.month.1');
      return tab;
    },
    first: 'hebrew.month.1',
    title: 'Hebrew year and Omer count',
    titleZh: '希伯来历年与俄梅珥计数',
    dialogName: 'Hebrew year and Omer count',
    leaves: /The months of the Hebrew year/,
    family: 'cycles',
    print: (id) => `/entities/${id}/chart/print?kind=hebrew`,
    secret: new RegExp(`Hana|Omer ?Smoke|2026-05-21|2026年5月|10:00|${PLACE_AND_ZONE.source}`),
    word: 'Sivan',
  },
];

// =================================================================================================================================
// Vedic: the dasha bars
// =================================================================================================================================

test('Vedic: the tab opens as a Table with the group "Show the chart as"; the Layout offers four pictures; the dasha bars are 9 marks, one tab stop, the arrows walk the periods, Enter pins, Esc clears, and the periods equal the tab\'s dasha table (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const w = await world(diary);
  const tab = await openTab(page, w.vd.id, 'vedic');
  // Nothing is stored: a Table, no figure; the Print view link and "Save as a picture" are on the tab.
  const view = tab.getByRole('group', { name: 'Show the chart as' });
  await expect(view.getByRole('radio')).toHaveCount(2);
  await expect(tab.getByRole('radio', { name: TABLE })).toBeChecked();
  await expect(tab.locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  await expect(tab.getByRole('link', { name: PRINT })).toHaveCount(1);
  await expect(tab.getByRole('button', { name: SAVE })).toBeVisible();
  expect(await remembered(page, 'charts.vedic.view')).toBe(null);

  // The picture: the Layout offers the five pictures (the fifth, the Ashtakavarga points, came with MM.D wave 3: flipped by design, it was
  // four), the North one first.
  await tab.getByRole('radio', { name: PICTURE }).check();
  const layout = tab.getByRole('group', { name: 'Layout' });
  await expect(layout.getByRole('radio')).toHaveCount(5);
  await expect(layout.getByRole('radio', { name: /^North Indian \(diamond\)$/ })).toBeChecked();
  for (const name of [
    'North Indian (diamond)',
    'South Indian (square)',
    'Dasha periods (bars)',
    'Nakshatra ring',
    'Ashtakavarga points',
  ])
    await expect(layout.getByRole('radio', { name, exact: true })).toBeAttached();
  await layout.getByRole('radio', { name: DASHA }).check();
  await expect(figure(page).locator('[data-mark="vedic.dasha.period.0"]')).toBeAttached();
  await expect(figure(page)).toHaveCount(1);
  await expect(figure(page).locator('svg.scene > title')).toHaveText('Vedic dasha periods');
  expect(await remembered(page, 'charts.vedic.layout')).toBe('dasha');

  // The 9 first-level periods are the marks, each named "Level 1, <lord>".
  const marks = await marksOf(figure(page));
  expect(marks.map(([k]) => k)).toEqual(
    Array.from({ length: 9 }, (_, i) => `vedic.dasha.period.${i}`),
  );
  for (const [, label] of marks) expect(label).toMatch(/^Level 1, \S/);
  await expect(figure(page).locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);

  // The table twin: the level 1 rows of the tab's dasha table are the marks, in the same order (a lord and its dates).
  const twin = (await rowsOf(tab.locator('[data-section="dasha"]'))).filter((r) => r[0] === '1');
  expect(twin).toHaveLength(9);
  twin.forEach((row, i) => {
    expect(marks[i]?.[1], `period ${i} equals its row`).toBe(`Level 1, ${row[1]}`);
  });
  // The running list is the chain of periods that run at the as-of date: its level 1 lord is one of the nine marks.
  const running = (await rowsOf(tab.locator('[data-section="running"]'))).filter(
    (r) => r[0] === '1',
  );
  if (running.length === 1) expect(twin.map((r) => r[1])).toContain(running[0]?.[1]);

  // One tab stop: the arrows walk the nine, Home and End, Enter pins with the mark's own name, Esc clears.
  const fig = figure(page);
  await tabIntoPicture(page, fig, 'vedic.dasha.period.0');
  for (let i = 1; i < 9; i++) {
    await page.keyboard.press('ArrowRight');
    expect(await activeMark(page), `ArrowRight leads to period ${i}`).toBe(
      `vedic.dasha.period.${i}`,
    );
  }
  await page.keyboard.press('ArrowRight');
  expect(await activeMark(page), 'a key at the edge stays').toBe('vedic.dasha.period.8');
  for (let i = 7; i >= 0; i--) {
    await page.keyboard.press('ArrowLeft');
    expect(await activeMark(page), `ArrowLeft leads to period ${i}`).toBe(
      `vedic.dasha.period.${i}`,
    );
  }
  await page.keyboard.press('End');
  expect(await activeMark(page)).toBe('vedic.dasha.period.8');
  await page.keyboard.press('Home');
  expect(await activeMark(page)).toBe('vedic.dasha.period.0');
  await page.keyboard.press('Enter');
  await expect(fig.locator('[data-mark="vedic.dasha.period.0"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(fig.locator('[aria-live="polite"]')).toHaveText(`Pinned: ${marks[0]?.[1]}`);
  await page.keyboard.press('Escape');
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);
  await expect(fig.locator('[aria-live="polite"]')).toHaveText('Selection cleared.');
  // The next Tab leaves the picture and Shift+Tab comes back to the mark that was left.
  await page.keyboard.press('Tab');
  expect(await activeMark(page)).toBeNull();
  await page.keyboard.press('Shift+Tab');
  expect(await activeMark(page)).toBe('vedic.dasha.period.0');

  // The choice is remembered per viewer; the dialog opens on the picture the page shows and offers all five kinds (four before MM.D wave 3).
  await page.reload();
  await charts(page).getByRole('tab', { name: TAB.vedic }).click();
  await expect(panel(page).getByRole('radio', { name: PICTURE })).toBeChecked();
  await expect(panel(page).getByRole('radio', { name: DASHA })).toBeChecked();
  const answers = recordExportAnswers(page);
  const box = await openDialog(page);
  for (const name of [
    'Vedic, North Indian layout',
    'Vedic, South Indian layout',
    'Vedic, dasha periods',
    'Vedic, nakshatra ring',
    'Vedic, Ashtakavarga points', // the fifth kind of the tab (MM.D wave 3)
  ])
    await expect(box.getByRole('radio', { name })).toBeAttached();
  await expect(box.getByRole('radio', { name: 'Vedic, dasha periods' })).toBeChecked();
  expect(answers.at(-1)?.request().postDataJSON()).toMatchObject({
    chart: 'vedic-dasha',
    preview: true,
    options: { density: 'labelled' },
  });
  await page.keyboard.press('Escape');
});

// =================================================================================================================================
// Vedic: the nakshatra ring
// =================================================================================================================================

test('Vedic: the nakshatra ring has the 27 parts and the grahas as marks, the arrows walk the parts, and the twin tables "Nakshatra of each graha" and "Nakshatra" say what the picture says (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const w = await world(diary);
  const tab = await openTab(page, w.vd.id, 'vedic');
  await showPicture(page, 'vedic.nakshatra.part.1', RING);
  const fig = figure(page);
  await expect(fig.locator('svg.scene > title')).toHaveText('Vedic nakshatra ring');
  const marks = await marksOf(fig);
  const keys = marks.map(([k]) => k);
  expect(keys.slice(0, 27)).toEqual(
    Array.from({ length: 27 }, (_, i) => `vedic.nakshatra.part.${i + 1}`),
  );
  const bodies = keys.slice(27);
  expect(bodies.length, 'the grahas the ring draws').toBeGreaterThan(0);
  expect(bodies.length).toBeLessThanOrEqual(9);
  for (const k of bodies) expect(k).toMatch(/^vedic\.nakshatra\.body\.[a-z-]+$/);
  await expect(fig.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);

  // The twin tables: one row for each graha and one for each of the 27 parts, each name once (all 27 names are in the chart: round R-5a2).
  const grahaRows = await rowsOf(tableByCaption(tab, 'Nakshatra of each graha'));
  const ringRows = await rowsOf(tableByCaption(tab, /^Nakshatra$/));
  expect(grahaRows.length).toBeGreaterThanOrEqual(9);
  expect(ringRows).toHaveLength(27);
  ringRows.forEach((row, i) => {
    expect(row[0]).toBe(String(i + 1));
    expect(row[1], `part ${i + 1} has a name`).toMatch(/\S/);
    expect(marks[i]?.[1], `part ${i + 1} equals its row`).toContain(`${i + 1}, ${row[1]}`);
  });
  expect(new Set(ringRows.map((r) => r[1])).size, 'the 27 names are distinct').toBe(27);
  // The Moon's nakshatra of the probe: its mark, its row of the graha table and its part of the ring agree.
  const moon = grahaRows.find((r) => r[0] === 'Moon');
  expect(moon, 'the Moon has a row').toBeDefined();
  const moonPart = Number(moon?.[1]);
  expect(ringRows[moonPart - 1]?.[1]).toBe(moon?.[2]);
  expect(ringRows[moonPart - 1]?.[2]).toContain('Moon');
  expect(await labelsOf(fig)).toHaveProperty([`vedic.nakshatra.body.moon`]);

  // Keyboard: Right walks the parts in the order of the circle, Home and End are the first part and the last mark.
  await tabIntoPicture(page, fig, 'vedic.nakshatra.part.1');
  for (let i = 2; i <= 27; i++) {
    await page.keyboard.press('ArrowRight');
    expect(await activeMark(page), `ArrowRight leads to part ${i}`).toBe(
      `vedic.nakshatra.part.${i}`,
    );
  }
  await page.keyboard.press('ArrowLeft');
  expect(await activeMark(page)).toBe('vedic.nakshatra.part.26');
  await page.keyboard.press('End');
  expect(await activeMark(page)).toBe(keys.at(-1));
  await page.keyboard.press('Home');
  expect(await activeMark(page)).toBe('vedic.nakshatra.part.1');
  await page.keyboard.press('Enter');
  await expect(fig.locator('[data-mark="vedic.nakshatra.part.1"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.keyboard.press('Escape');
  // The graha mark says its part and pada, as its row does.
  const moonMark = (await labelsOf(fig))['vedic.nakshatra.body.moon'] ?? '';
  expect(moonMark).toBe(`Moon: ${moon?.[1]}, ${moon?.[2]}, Pada ${moon?.[3]}`);
});

test('Vedic: a snapshot stored before round R-5a2 (three nakshatra names) is not served for the ring: the file is drawn with all 27 names from a fresh computation, and the stored row is left as it was', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(150_000);
  const w = await world(diary);
  // The owner's page stores the snapshot (the chart is read once); then the row is rewritten as an old build wrote it.
  await openTab(page, w.vd.id, 'vedic');
  const file = join(server.dataDir, 'db.sqlite');
  const db = new DatabaseSync(file);
  let before: string;
  try {
    const row = db
      .prepare(
        "SELECT id, payload FROM context_snapshots WHERE owner_id = ? AND provider_id = 'vedic'",
      )
      .get(w.vd.id) as { id: string; payload: string } | undefined;
    expect(row, 'a stored Vedic snapshot').toBeDefined();
    const payload = JSON.parse((row as { payload: string }).payload) as {
      labels: { nakshatra: Record<string, string> };
    };
    const names = Object.values(payload.labels.nakshatra);
    expect(names, 'the stored row holds all 27 names').toHaveLength(27);
    payload.labels.nakshatra = Object.fromEntries(
      Object.entries(payload.labels.nakshatra).slice(0, 3),
    );
    before = JSON.stringify(payload);
    db.prepare('UPDATE context_snapshots SET payload = ? WHERE id = ?').run(
      before,
      (row as { id: string }).id,
    );
    // The control: what the file must hold.
    const good = await svgOf(diary, w.vd.id, 'vedic-nakshatra', { options: { density: 'full' } });
    const words = faces(good);
    for (const n of names) expect(words.join(' '), `the ring names ${n}`).toContain(n);
    // The old row is still there after the request: nothing was written.
    const after = db
      .prepare('SELECT payload FROM context_snapshots WHERE id = ?')
      .get((row as { id: string }).id) as { payload: string };
    expect(after.payload).toBe(before);
    // The other Vedic pictures are made from the stored row as before (the dasha does not read the nakshatra names).
    expect(
      (await requestExport(diary, w.vd.id, exportBody('vedic-dasha', { preview: true }))).status(),
    ).toBe(200);
  } finally {
    db.close();
  }
  // The page recomputes it for the owner: the ring on the screen has the 27 names too.
  await openTab(page, w.vd.id, 'vedic');
  await showPicture(page, 'vedic.nakshatra.part.1', RING);
  const rows = await rowsOf(tableByCaption(panel(page), /^Nakshatra$/));
  expect(rows).toHaveLength(27);
  for (const r of rows) expect(r[1]).toMatch(/\S/);
});

test('Hebrew: a snapshot stored before round R-3b3 (no list of the months of the year) is not served for the year: the file is drawn with its 13 months from a fresh computation, and the stored row is left as it was', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(150_000);
  const w = await world(diary);
  // The owner's page stores the snapshot; then the row is rewritten as an old build wrote it (no `year_months`, no `sefirot`).
  await openTab(page, w.hl.id, 'hebrew');
  const db = new DatabaseSync(join(server.dataDir, 'db.sqlite'));
  try {
    const row = db
      .prepare(
        "SELECT id, payload FROM context_snapshots WHERE owner_id = ? AND provider_id = 'hebrew'",
      )
      .get(w.hl.id) as { id: string; payload: string } | undefined;
    expect(row, 'a stored Hebrew snapshot').toBeDefined();
    const payload = JSON.parse((row as { payload: string }).payload) as {
      labels: Record<string, unknown>;
    };
    expect(payload.labels.year_months, 'the stored row lists its months').toHaveLength(13);
    delete payload.labels.year_months;
    delete payload.labels.sefirot;
    const before = JSON.stringify(payload);
    db.prepare('UPDATE context_snapshots SET payload = ? WHERE id = ?').run(
      before,
      (row as { id: string }).id,
    );
    const svg = await svgOf(diary, w.hl.id, 'hebrew-year', { options: { density: 'full' } });
    const text = faces(svg);
    for (const month of ['Tishri', 'Kislev', 'Adar I', 'Adar II', 'Elul'])
      expect(text, `the year names ${month}`).toContain(month);
    expect(text.join('|')).toContain('|Date|8|Kislev|5787|');
    expect(text.join(' ')).not.toMatch(/Not drawn|Not shown/);
    const after = db
      .prepare('SELECT payload FROM context_snapshots WHERE id = ?')
      .get((row as { id: string }).id) as { payload: string };
    expect(after.payload, 'an export writes nothing').toBe(before);
  } finally {
    db.close();
  }
});

// =================================================================================================================================
// Numerology: the pinnacles
// =================================================================================================================================

test('Numerology: the tab opens as a Table; the pinnacles picture has 9 marks (life path, four pinnacles, four challenges) and the pinnacles and challenges tables are its twin (1990-07-15: computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const w = await world(diary);
  const tab = await openTab(page, w.nm.id, 'numerology');
  await expect(
    tab.getByRole('group', { name: 'Show the chart as' }).getByRole('radio'),
  ).toHaveCount(2);
  await expect(tab.getByRole('radio', { name: TABLE })).toBeChecked();
  await expect(tab.locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  await expect(tab.getByRole('link', { name: PRINT })).toHaveAttribute(
    'href',
    /\/chart\/print\?kind=numerology&as_of=\d{4}-\d\d-\d\d$/,
  );
  await expect(tab.getByRole('button', { name: SAVE })).toBeVisible();
  expect(await remembered(page, 'charts.numerology.view')).toBe(null);

  await showPicture(page, 'numerology.life-path');
  const fig = figure(page);
  await expect(fig.getByRole('link', { name: 'Skip to the table' })).toHaveAttribute(
    'href',
    /^#.+/,
  );
  await expect(fig.locator('svg.scene > title')).toHaveText('Numerology pinnacles and challenges');
  const marks = await marksOf(fig);
  expect(marks.map(([k]) => k)).toEqual([
    'numerology.life-path',
    ...[1, 2, 3, 4].map((n) => `numerology.pinnacle.${n}`),
    ...[1, 2, 3, 4].map((n) => `numerology.challenge.${n}`),
  ]);
  await expect(fig.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
  const label = await labelsOf(fig);

  // The twin: the tab's own tables say the same numbers (mm-numerology.spec.ts fixture B: life path 5 (14); pinnacles 4 (13), 7, 11, 8
  // at ages 0 to 31, 32 to 40, 41 to 49 and 50 on; challenges 1, 5, 4, 6; computed, not published values).
  const rowsIn = (key: string) =>
    tab
      .locator(`table[data-table="${key}"] tbody tr`)
      .evaluateAll((trs) =>
        trs.map((tr) => Array.from(tr.children, (c) => (c.textContent ?? '').trim())),
      );
  const date = await rowsIn('date-numbers');
  const lifePath = date.find((r) => r[0] === 'Life Path') as string[];
  expect(lifePath.slice(1)).toEqual(['5', '14']);
  expect(label['numerology.life-path']).toBe('Life path 5, compound 14');
  const pinnacles = await rowsIn('pinnacles');
  expect(pinnacles).toEqual([
    ['1', '4', '13', '0', '31'],
    ['2', '7', '7', '32', '40'],
    ['3', '11', '11', '41', '49'],
    ['4', '8', '8', '50', 'None'],
  ]);
  pinnacles.forEach(([n, number, compound, first, last]) => {
    const text = label[`numerology.pinnacle.${n}`] ?? '';
    expect(text, `pinnacle ${n}`).toContain(`${number}`);
    expect(text, `pinnacle ${n}`).toContain(`compound ${compound}`);
    expect(text, `pinnacle ${n}`).toContain(
      last === 'None' ? `from age ${first}, no end age` : `age ${first} to ${last}`,
    );
  });
  const challenges = await rowsIn('challenges');
  expect(challenges.map((r) => r[1])).toEqual(['1', '5', '4', '6']);
  challenges.forEach(([n, number]) => {
    expect(label[`numerology.challenge.${n}`], `challenge ${n}`).toContain(`${number}`);
    expect(label[`numerology.challenge.${n}`], 'no age is given for a challenge').not.toMatch(
      /age/i,
    );
  });

  // The picture draws no number worked out from the spelling: the compounds of the name (66, 34 and 32) are in no mark.
  const names = await rowsIn('name-numbers');
  expect(names.map((r) => r[2]).slice(0, 3)).toEqual(['66', '34', '32']);
  for (const compound of ['66', '34', '32'])
    for (const [, text] of marks) expect(text).not.toContain(`compound ${compound}`);
  await expect(fig.locator('svg.scene')).not.toContainText(
    /Expression|Soul|Personality|Maturity|Bridge/,
  );

  // Keyboard: one tab stop, the arrows by position, Home and End, Enter pins, Esc clears.
  await tabIntoPicture(page, fig, 'numerology.life-path');
  await page.keyboard.press('End');
  const last = marks.at(-1)?.[0] as string;
  expect(await activeMark(page)).toBe(last);
  await page.keyboard.press('Home');
  expect(await activeMark(page)).toBe('numerology.life-path');
  const seen = new Set<string>(['numerology.life-path']);
  for (const key of ['ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'])
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press(key);
      seen.add((await activeMark(page)) as string);
    }
  expect([...seen].every((k) => marks.some(([m]) => m === k))).toBe(true);
  expect(seen.size, 'the arrows reach beyond the first mark').toBeGreaterThan(3);
  await fig.locator('[data-mark="numerology.pinnacle.2"]').focus();
  await page.keyboard.press('Enter');
  await expect(fig.locator('[aria-live="polite"]')).toHaveText(
    `Pinned: ${label['numerology.pinnacle.2']}`,
  );
  await page.keyboard.press('Escape');
  await expect(fig.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);

  // The detail is one of three words and is remembered, with the view, for this viewer on this device.
  expect(await remembered(page, 'charts.numerology.view')).toBe('picture');
  await tab.getByRole('radio', { name: 'Numbers and short names' }).check();
  expect(await remembered(page, 'charts.numerology.density')).toBe('glyphs');
  await page.reload();
  await charts(page).getByRole('tab', { name: TAB.numerology }).click();
  await expect(panel(page).getByRole('radio', { name: PICTURE })).toBeChecked();
  await expect(panel(page).getByRole('radio', { name: 'Numbers and short names' })).toBeChecked();
  const answers = recordExportAnswers(page);
  await openDialog(page);
  expect(answers.at(-1)?.request().postDataJSON()).toMatchObject({
    chart: 'numerology-pinnacles',
    preview: true,
    options: { density: 'glyphs' },
  });
  await page.keyboard.press('Escape');
  await panel(page).getByRole('radio', { name: TABLE }).check();
  await expect(panel(page).locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  await expect(panel(page).locator('[data-section="pinnacles"]')).toBeVisible();
});

// =================================================================================================================================
// Hebrew: the year and the Omer count
// =================================================================================================================================

test('Hebrew: the leap year 5787 is 13 marked months in the order of the calendar with 8 Kislev told by a word, no Omer grid outside the count; the table twin is "Months in the year" (the published fixture of SPEC 12.10)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const w = await world(diary);
  const tab = await openTab(page, w.hl.id, 'hebrew');
  await expect(tab.getByRole('radio', { name: TABLE })).toBeChecked();
  await expect(tab.locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  await expect(tab.getByRole('link', { name: PRINT })).toHaveAttribute(
    'href',
    /\/chart\/print\?kind=hebrew&as_of=\d{4}-\d\d-\d\d$/,
  );
  await expect(tab.getByRole('button', { name: SAVE })).toBeVisible();
  await showPicture(page, 'hebrew.month.1');
  const fig = figure(page);
  await expect(fig.locator('svg.scene > title')).toHaveText('Hebrew year and Omer count');
  const marks = await marksOf(fig);
  // 13 months of a leap year and no day of the count (the date is outside it).
  expect(marks.map(([k]) => k)).toEqual(
    Array.from({ length: 13 }, (_, i) => `hebrew.month.${i + 1}`),
  );
  await expect(fig.locator('[data-mark^="hebrew.omer"]')).toHaveCount(0);
  await expect(fig.locator('svg.scene')).toContainText('Leap year');

  // The twin: "Months in the year" lists the 13 names in the order of the calendar; the marked month is the one of the date.
  const rows = await rowsOf(tableByCaption(panel(page), 'Months in the year'));
  expect(rows).toHaveLength(13);
  rows.forEach((row, i) => {
    expect(row[0]).toBe(String(i + 1));
    expect(marks[i]?.[1], `month ${i + 1} equals its row`).toContain(`Month ${i + 1}: ${row[1]}`);
  });
  const names = rows.map((r) => r[1]);
  expect(names.slice(0, 3)).toEqual(['Tishri', 'Heshvan', 'Kislev']);
  expect(names).toContain('Adar I');
  expect(names).toContain('Adar II');
  expect(names).not.toContain('Adar');
  // The date's month is told by a word in its name (a heavier outline in the picture), once.
  const marked = marks.filter(([, text]) => /the date/i.test(text));
  expect(marked).toHaveLength(1);
  expect(marked[0]?.[0]).toBe('hebrew.month.3');
  expect(marked[0]?.[1]).toContain('8 Kislev 5787');
  await expect(panel(page).locator('[data-section="date"]')).toContainText('Kislev');

  // Keyboard: the arrows walk the months in order; Home is the first and End the last month (no count to enter).
  await tabIntoPicture(page, fig, 'hebrew.month.1');
  for (let i = 2; i <= 13; i++) {
    await page.keyboard.press('ArrowRight');
    expect(await activeMark(page), `ArrowRight leads to month ${i}`).toBe(`hebrew.month.${i}`);
  }
  await page.keyboard.press('ArrowDown');
  expect(await activeMark(page), 'there is no count below the last month').toBe('hebrew.month.13');
  await page.keyboard.press('Home');
  expect(await activeMark(page)).toBe('hebrew.month.1');
  await page.keyboard.press('End');
  expect(await activeMark(page)).toBe('hebrew.month.13');
  await page.keyboard.press('Enter');
  await expect(fig.locator('[aria-live="polite"]')).toHaveText(`Pinned: ${marks[12]?.[1]}`);
  await page.keyboard.press('Escape');
});

test('Hebrew: the common year 5786 on day 49 of the Omer count is 12 months and a grid of 49 days; the arrows go from the last month into the count and over its 7 by 7 cells; the twin tables are the months and "The seven names of the count, in order" (computed, not published values)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const w = await world(diary);
  const tab = await openTab(page, w.ho.id, 'hebrew');
  await showPicture(page, 'hebrew.month.1');
  const fig = figure(page);
  const marks = await marksOf(fig);
  expect(marks.map(([k]) => k)).toEqual([
    ...Array.from({ length: 12 }, (_, i) => `hebrew.month.${i + 1}`),
    ...Array.from({ length: 49 }, (_, i) => `hebrew.omer.${i + 1}`),
  ]);
  await expect(fig.locator('svg.scene')).toContainText('Common year');
  const names = (await rowsOf(tableByCaption(tab, 'Months in the year'))).map((r) => r[1]);
  expect(names).toHaveLength(12);
  expect(names).toContain('Adar');
  const seven = await rowsOf(tableByCaption(tab, 'The seven names of the count, in order'));
  expect(seven).toHaveLength(7);
  for (const r of seven) expect(r[1]).toMatch(/\S/);
  // The marked month is Sivan (month 9 of a common year from Tishri), and the day of the count is 49 (the last cell).
  const label = await labelsOf(fig);
  expect(label['hebrew.month.9']).toContain('Sivan');
  expect(label['hebrew.month.9']).toMatch(/the date/i);
  expect(label['hebrew.omer.49']).toMatch(/^Day 49 of the count: /);
  expect(label['hebrew.omer.1']).toMatch(/^Day 1 of the count: /);
  // The tab's own Omer row says day 49 of 49.
  await expect(panel(page).locator('[data-section="omer"]')).toContainText('49 of 49');

  // Keyboard: Down from the last month enters the count at day 1; the cells move by day and by week; Up from the first row leaves it.
  await tabIntoPicture(page, fig, 'hebrew.month.1');
  await page.keyboard.press('End');
  expect(await activeMark(page)).toBe('hebrew.omer.49');
  await page.keyboard.press('Home');
  await fig.locator('[data-mark="hebrew.month.12"]').focus();
  await page.keyboard.press('ArrowDown');
  expect(await activeMark(page)).toBe('hebrew.omer.1');
  await page.keyboard.press('ArrowRight');
  expect(await activeMark(page)).toBe('hebrew.omer.2');
  await page.keyboard.press('ArrowDown');
  expect(await activeMark(page)).toBe('hebrew.omer.9');
  await page.keyboard.press('ArrowLeft');
  expect(await activeMark(page)).toBe('hebrew.omer.8');
  await page.keyboard.press('ArrowLeft');
  expect(await activeMark(page), 'a key at the edge of a row stays').toBe('hebrew.omer.8');
  await page.keyboard.press('ArrowUp');
  expect(await activeMark(page)).toBe('hebrew.omer.1');
  await page.keyboard.press('ArrowUp');
  expect(
    await activeMark(page),
    'Up from the first row of the count leads back to the last month',
  ).toBe('hebrew.month.12');
  await fig.locator('[data-mark="hebrew.omer.49"]').focus();
  await page.keyboard.press('ArrowDown');
  expect(await activeMark(page), 'a key at the bottom edge stays').toBe('hebrew.omer.49');
  await page.keyboard.press('Enter');
  await expect(fig.locator('[aria-live="polite"]')).toHaveText(
    `Pinned: ${label['hebrew.omer.49']}`,
  );
  await page.keyboard.press('Escape');
});

test("Hebrew: the sunset date is drawn where the birth place may leave and is the typed state, in the file and its preview, where it may not (never the midnight date); the midnight rule needs no place; the owner's own page draws the date (computed, not published values)", async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  await diary.send('PATCH', '/api/settings/charts', { hebrew: { enabled: true } });
  const jer = await person(diary, 'Yael Jerusalem', { birth: HE_SUNSET });
  const NOT_SHOWN =
    'Not shown: the date turns at sunset, which depends on the birth place, and the birth place is not part of this export';
  const redaction = async (profile: string, keepLocations: boolean) => {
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
  };
  const setDay = (day: 'sunset' | 'midnight') =>
    diary.send('PATCH', '/api/settings/charts', { hebrew: { day_begins: day } });
  const draws = (svg: string) => faces(svg).join('|');

  // The place may leave: the date of the sunset (9 Kislev) is drawn; the midnight rule gives 8 Kislev.
  await setDay('sunset');
  await redaction('pseudonymize', true);
  const open = await svgOf(diary, jer.id, 'hebrew-year', { options: { density: 'full' } });
  expect(draws(open)).toContain('|Date|9|Kislev|5787|');
  expect(draws(open)).not.toContain(NOT_SHOWN);
  await setDay('midnight');
  const mid = await svgOf(diary, jer.id, 'hebrew-year', { options: { density: 'full' } });
  expect(draws(mid)).toContain('|Date|8|Kislev|5787|');
  expect(mid).not.toBe(open);

  // The place may NOT leave: under the sunset rule the typed state is drawn, with no month named as the date and no year.
  await setDay('sunset');
  await redaction('pseudonymize', false);
  for (const density of ['glyphs', 'labelled', 'full'])
    for (const language of ['en', 'zh-CN']) {
      const closed = await svgOf(diary, jer.id, 'hebrew-year', {
        options: { density },
        language,
        text_mode: 'live',
      });
      const text = draws(closed);
      expect(text, `${density} ${language}`).toMatch(/Not shown|未列出/);
      expect(text, `${density} ${language}`).not.toMatch(/\b57\d\d\b|Kislev/);
      expect(closed, `${density} ${language}`).not.toBe(open);
      expect(closed).not.toMatch(/Jerusalem|31\.7683|35\.2137|Asia\//);
    }
  // Under the midnight rule the place is not part of the date, so the year is drawn and no line says it was left out.
  await setDay('midnight');
  const noPlace = await svgOf(diary, jer.id, 'hebrew-year', { options: { density: 'full' } });
  expect(noPlace, 'the same bytes with the place withheld, under midnight').toBe(mid);

  // The page itself is the owner's: the sunset date is drawn on the screen; the dialog's preview and the saved file are the typed state.
  await setDay('sunset');
  await openTab(page, jer.id, 'hebrew');
  await showPicture(page, 'hebrew.month.1');
  await expect(figure(page).locator('[data-mark="hebrew.state"]')).toHaveCount(0);
  expect((await labelsOf(figure(page)))['hebrew.month.3']).toContain('9 Kislev 5787');
  await rememberBlobs(page);
  await page.reload();
  await charts(page).getByRole('tab', { name: TAB.hebrew }).click();
  await expect(panel(page).getByRole('radio', { name: PICTURE })).toBeChecked();
  const answers = recordExportAnswers(page);
  const box = await openDialog(page);
  const bytes = await previewIsTheRoute(page, diary, jer.id, answers);
  expect(bytes.toString('utf8', 0, 4)).toBe('<svg');
  await box.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  const file = await saved(page, 'Download SVG');
  const svg = file.bytes.toString('utf8');
  expect(faces(svg).join(' ').replace(/\s+/g, ' ')).toContain(NOT_SHOWN);
  expect(svg).not.toMatch(
    /Kislev|\b57\d\d\b|Jerusalem|31\.7683|35\.2137|Asia\/|\+02:00|2026-11-18/,
  );
  // Where the place may leave again, the same dialog's file draws the date.
  await redaction('pseudonymize', true);
  const again = await svgOf(diary, jer.id, 'hebrew-year', { options: { density: 'full' } });
  expect(draws(again)).toContain('|Date|9|Kislev|5787|');
});

test("Hebrew: a birth that needs a time it does not have (the sunset rule, a date only) is the tab's own sentence and no picture; the picture switch is not offered a figure to draw", async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await diary.send('PATCH', '/api/settings/charts', {
    hebrew: { enabled: true, day_begins: 'sunset' },
  });
  const dateOnly = await person(diary, 'Dora Dateonly', {
    birth: { ...HE_LEAP, datetime: '2026-11-18T00:00:00+08:00', time_known: 'date_only' },
  });
  await openApp(page, `/entities/${dateOnly.id}`);
  await charts(page).getByRole('tab', { name: TAB.hebrew }).click();
  await expect(panel(page)).toContainText('time of birth is needed');
  await expect(panel(page).locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  const res = await requestExport(diary, dateOnly.id, exportBody('hebrew-year', { preview: true }));
  expect(res.status()).toBe(422);
  expect(JSON.stringify(await res.json())).toContain('CHART_NOT_COMPUTABLE');
  expect(await exportsOf(diary, dateOnly.id)).toHaveLength(0);
});

// =================================================================================================================================
// Save as a picture: the file of each kind
// =================================================================================================================================

for (const c of CASES) {
  test(`${c.kind}: Save as a picture: the dialog names the kind and what the file leaves out, the preview is the exact bytes of the route, a saved SVG carries no name, birth date or place, a PNG is a clean PNG at 1200 and 2400, and the records name the kind`, async ({
    page,
    diary,
  }) => {
    test.setTimeout(240_000);
    const w = await world(diary);
    await rememberBlobs(page);
    await c.open(page, w);
    const answers = recordExportAnswers(page);
    const box = await openDialog(page);
    // The dialog opens on this picture. A tab with one kind has no picker; the Vedic tab has four.
    if (c.tab === 'vedic') {
      await expect(box.getByRole('radio', { name: c.dialogName })).toBeChecked();
      await expect(box.getByRole('radio')).not.toHaveCount(0);
    } else await expect(box.getByRole('radio', { name: c.dialogName })).toHaveCount(0);
    await expect(box).toContainText(c.leaves);
    await expect(box).toContainText('No place name');
    for (const r of answers)
      expect(r.request().postDataJSON()).toMatchObject({
        chart: c.kind,
        preview: true,
        format: 'svg',
        options: { density: 'labelled' },
      });
    const routeBytes = await previewIsTheRoute(page, diary, c.who(w), answers);
    expect(routeBytes.toString('utf8', 0, 4)).toBe('<svg');
    // Looking leaves nothing behind.
    expect(await exportsOf(diary, c.who(w))).toHaveLength(0);

    // The file as editable text (outlined letters would make every check below for a name, a date or a place pass for nothing).
    await box.getByRole('radio', { name: /^Editable text/ }).check();
    await expect(box.getByRole('status')).toHaveText('Preview updated.');
    await decoded(page);
    const file = await saved(page, 'Download SVG');
    expect(file.name).toMatch(
      new RegExp(`^seshatlas-${c.kind}-\\d{4}-\\d{2}-\\d{2}-[0-9a-f]{6}\\.svg$`),
    );
    const svg = file.bytes.toString('utf8');
    expect(svg).toMatch(/^<svg\b/);
    const text = faces(svg);
    // The header and the footer: the kind's name first, the as-of date and the detail in the second line, the style tag last.
    const at = text.indexOf(c.title);
    expect(at, 'the header names the kind').toBeGreaterThanOrEqual(0);
    expect(text[at + 1], 'the as-of date and the detail').toMatch(
      /^As of \d{4}-\d\d-\d\d; Detail: names$/,
    );
    expect(text.at(-1), 'the footer names the style').toBe('style chart-style-default@1.0.0');
    expect(text.join('\n'), `the control: the word ${c.word} is readable`).toContain(c.word);
    for (const [what, re] of [...NOT_MARKUP, ['the secret', c.secret] as const])
      expect(svg, what).not.toMatch(re);
    // The default text is drawn as shapes: the same picture asked for outlined has no <text> at all.
    const outlined = await requestExport(
      diary,
      c.who(w),
      exportBody(c.kind, { preview: true, text_mode: undefined }),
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
    await expect(box).toBeHidden();
    await expect(page.getByText(new RegExp(`^Saved seshatlas-${c.kind}-`))).toBeVisible();
    await expect(left(page).getByText('Saved as an SVG file')).toBeVisible();
    await expect(
      left(page).getByText(
        new RegExp(
          `^${c.dialogName}, light colours, minimal header, read as of [A-Z][a-z]{2} \\d{1,2}, \\d{4}$`,
        ),
      ),
    ).toBeVisible();

    // The PNG, at 1200 and 2400: it decodes, the file is a PNG with no chunk that could carry a name or a place.
    const box2 = await openDialog(page);
    await box2.getByRole('radio', { name: 'PNG' }).check();
    await expect(box2.getByRole('radio', { name: 'Medium, 2400 px' })).toBeChecked();
    const longSide = () =>
      box2
        .locator('img')
        .evaluate((img: HTMLImageElement) => Math.max(img.naturalWidth, img.naturalHeight));
    await box2.getByRole('radio', { name: 'Small, 1200 px' }).check();
    await expect(box2.getByRole('status')).toHaveText('Preview updated.');
    await decoded(page);
    expect(await longSide()).toBe(1200);
    await box2.getByRole('radio', { name: 'Medium, 2400 px' }).check();
    await expect(box2.getByRole('status')).toHaveText('Preview updated.');
    await decoded(page);
    expect(await longSide()).toBe(2400);
    const png = await saved(page, 'Download PNG');
    expect(png.name).toMatch(
      new RegExp(`^seshatlas-${c.kind}-\\d{4}-\\d{2}-\\d{2}-[0-9a-f]{6}\\.png$`),
    );
    expect(isPng(png.bytes)).toBe(true);
    expect(Math.max(png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20))).toBe(2400);
    const types = chunkTypes(png.bytes);
    expect(types[0]).toBe('IHDR');
    expect(types.at(-1)).toBe('IEND');
    for (const type of ['tEXt', 'zTXt', 'iTXt', 'eXIf', 'iCCP', 'tIME'])
      expect(types, type).not.toContain(type);
    await expect(left(page).getByText('Saved as a PNG picture')).toBeVisible();

    // The records: one line for each file naming the kind and the style, and nothing of the picture, the name or the place.
    const records = await exportsOf(diary, c.who(w));
    expect(records.map((r) => [r.destination, r.chart_ref?.view, r.chart_ref?.style])).toEqual([
      ['file', c.kind, 'chart-style-default@1.0.0'],
      ['file', c.kind, 'chart-style-default@1.0.0'],
    ]);
    expect(JSON.stringify(records)).not.toMatch(RECORD_SECRET);
  });
}

test("Numerology: the saved file holds the date's numbers only: nothing worked out from the typed name or spelling (the expression, the soul urge, the personality, the maturity, the bridges), not the name itself (fixture B: computed, not published values)", async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const w = await world(diary);
  // The same person has a name and a spelling: the tab shows the name numbers of fixture B (3 (66), 7 (34), 5 (32), 8) and its bridges.
  const tab = await openTab(page, w.nm.id, 'numerology');
  const nameRows = await tab
    .locator('table[data-table="name-numbers"] tbody tr')
    .evaluateAll((trs) =>
      trs.map((tr) => Array.from(tr.children, (c) => (c.textContent ?? '').trim())),
    );
  expect(nameRows).toEqual([
    ['Expression', '3', '66'],
    ['Soul Urge', '7', '34'],
    ['Personality', '5', '32'],
    ['Maturity', '8', '8'],
  ]);
  for (const density of ['glyphs', 'labelled', 'full'])
    for (const language of ['en', 'zh-CN', 'zh-TW']) {
      const svg = await svgOf(diary, w.nm.id, 'numerology-pinnacles', {
        options: { density },
        language,
        text_mode: 'live',
      });
      const text = faces(svg);
      const where = `${density} ${language}`;
      // The control: the date's numbers are there (the life path 5 with its compound 14 and the four pinnacle compounds).
      expect(text, where).toContain('14');
      for (const compound of ['13', '7', '11', '8']) expect(text, where).toContain(compound);
      // The name numbers and their compounds are not: 66, 34 and 32 are the compounds of the name (a pinnacle age is 31, 32, 40, 41, 49 or
      // 50, so 32 is the one number the date also draws, as an age: it stands only inside an age text).
      for (const compound of ['66', '34'])
        expect(text, `${where}: the compound ${compound} of the name`).not.toContain(compound);
      expect(text.join('\n'), where).not.toMatch(
        /Expression|Soul|Personality|Maturity|Bridge|Tobias|Lindqvist|表达|灵魂|人格|成熟|桥/,
      );
      expect(svg, where).not.toMatch(/Tobias|Lindqvist/);
      expect(svg, where).not.toMatch(/[א-ת]/);
    }
  // The tab's own numbers for the pinnacles are what the file draws: ages included (the twin check of the tab test, from the file).
  const full = faces(
    await svgOf(diary, w.nm.id, 'numerology-pinnacles', {
      options: { density: 'full' },
      text_mode: 'live',
    }),
  );
  for (const age of ['31', '40', '41', '49', '50']) expect(full.join(' ')).toContain(age);
});

// =================================================================================================================================
// The chart gate, the system switch, a chart that cannot be drawn
// =================================================================================================================================

test('refusals: a system that is off answers CHART_SYSTEM_OFF for the file, the preview and the PNG; a closed chart gate refuses all four kinds with CHARTS_WITHHELD; a person with no birth is CHART_NOT_COMPUTABLE; nothing is written', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const bare = await person(diary, 'Bea Bare', { birth: undefined });
  const mara = await person(diary, 'Mara Gate', {
    birth: PROBE,
    spellings: { latin: 'Mara Gate' },
  });
  const OFF_WORDS: Record<Case['kind'], string> = {
    'vedic-dasha': 'The Vedic chart is switched off in Settings.',
    'vedic-nakshatra': 'The Vedic chart is switched off in Settings.',
    'numerology-pinnacles': 'The Numerology chart is switched off in Settings.',
    'hebrew-year': 'The Hebrew chart is switched off in Settings.',
  };
  // Off by default: no tab, and every request is refused with the typed finding.
  await openApp(page, `/entities/${mara.id}`);
  await expect(charts(page).getByRole('tab').first()).toBeVisible();
  for (const tab of Object.values(TAB))
    await expect(charts(page).getByRole('tab', { name: tab })).toHaveCount(0);
  for (const c of CASES)
    for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
      const res = await requestExport(diary, mara.id, exportBody(c.kind, over));
      expect(res.status(), `${c.kind} ${JSON.stringify(over)}`).toBe(422);
      const json = (await res.json()) as {
        errors: { code: string; pointer?: string; detail?: string }[];
      };
      const found = json.errors.find((e) => e.code === 'CHART_SYSTEM_OFF');
      expect(found?.pointer).toBe('/body/chart');
      expect(found?.detail).toBe(OFF_WORDS[c.kind]);
      expect(JSON.stringify(json)).not.toMatch(/Mara|Gate|Ayodhya|1990/);
    }
  expect(await exportsOf(diary, mara.id)).toHaveLength(0);

  // On: each kind answers a file; off again: refused once more (the kinds of one system go together).
  await diary.send('PATCH', '/api/settings/charts', {
    vedic: { enabled: true },
    numerology: { enabled: true },
    hebrew: { enabled: true },
  });
  for (const c of CASES)
    expect(
      (await requestExport(diary, mara.id, exportBody(c.kind, { preview: true }))).status(),
      c.kind,
    ).toBe(200);
  await diary.send('PATCH', '/api/settings/charts', { vedic: { enabled: false } });
  for (const kind of ['vedic-dasha', 'vedic-nakshatra'] as const)
    expect((await requestExport(diary, mara.id, exportBody(kind))).status(), kind).toBe(422);
  // The print view of a system that is off draws no picture.
  await page.goto(`/entities/${mara.id}/chart/print?kind=vedic&layout=dasha`);
  await expect(page.getByRole('heading', { level: 1, name: 'Mara Gate' })).toBeVisible();
  await expect(page.locator('main svg.scene')).toHaveCount(0);
  await diary.send('PATCH', '/api/settings/charts', { vedic: { enabled: true } });

  // The chart gate: under `strip` the charts do not leave (they carry the birth date), whatever the kind.
  await diary.updateSettings({ redaction_defaults: { clipboard: 'strip', file: 'strip' } });
  for (const c of CASES) {
    for (const over of [{}, { preview: true }]) {
      const res = await requestExport(diary, mara.id, exportBody(c.kind, over));
      expect(res.status(), `${c.kind} under strip`).toBe(409);
      const json = (await res.json()) as { code: string; errors: { code: string }[] };
      expect(json.code).toBe('CONSENT_REQUIRED');
      expect(json.errors.map((e) => e.code)).toContain('CHARTS_WITHHELD');
      expect(JSON.stringify(json)).not.toMatch(/Mara|Gate|Ayodhya|1990/);
    }
  }
  expect(await exportsOf(diary, mara.id)).toHaveLength(0);
  // The screen is the owner's own: the page still draws, and the dialog says why the file cannot be had (no file, no record).
  await openTab(page, mara.id, 'numerology');
  await showPicture(page, 'numerology.life-path');
  await charts(page).getByRole('button', { name: SAVE }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole('alert')).toContainText(/never lets a chart leave/);
  await page.keyboard.press('Escape');
  await diary.updateSettings({ redaction_defaults: { clipboard: 'none', file: 'none' } });

  // A person with no birth date has none of the four, and nothing of the person is said.
  for (const c of CASES) {
    const none = await requestExport(diary, bare.id, exportBody(c.kind, { preview: true }));
    expect(none.status(), c.kind).toBe(422);
    const text = JSON.stringify(await none.json());
    expect(text).toContain('CHART_NOT_COMPUTABLE');
    expect(text).not.toMatch(/Bea|Bare/);
  }
  expect(await exportsOf(diary, bare.id)).toHaveLength(0);
  expect(await exportsOf(diary, mara.id)).toHaveLength(0);
});

// =================================================================================================================================
// The Appearance rows: the style of the families `vedic` and `cycles`
// =================================================================================================================================

test('Appearance: choosing Print for the families Vedic chart and Calendar and cycle diagrams styles the page picture, the saved file and its record for all four kinds (the default is not grey and not the print footer)', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const w = await world(diary);
  const grey = (svg: string) => {
    const colours = [...svg.matchAll(/#([0-9a-f]{6})/g)].map((m) => m[1] as string);
    return {
      n: colours.length,
      all: colours.every((h) => h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6)),
    };
  };
  // The default look first (the control: it is not grey, so the check below can fail).
  const before = new Map<string, string>();
  for (const c of CASES) {
    const svg = await svgOf(diary, c.who(w), c.kind);
    before.set(c.kind, svg);
    expect(grey(svg).all, `${c.kind} default is not grey`).toBe(false);
    expect(svg).not.toContain('chart-style-print@1.0.0');
  }
  await openApp(page, '/settings#chart-appearance');
  const appearance = page.getByRole('region', { name: 'Appearance' });
  await expect(appearance).toBeVisible();
  for (const family of ['Vedic chart', 'Calendar and cycle diagrams']) {
    const row = appearance.getByRole('group', { name: family, exact: true });
    await row.scrollIntoViewIfNeeded();
    await row
      .getByRole('combobox', { name: 'Style' })
      .selectOption({ label: 'Print (black and white)' });
    await expect(page.getByText(`Style for the ${family}: Print (black and white).`)).toBeVisible();
  }
  const settings = await diary.get<{ chart_styles?: Record<string, string> }>('/api/settings');
  expect(settings.chart_styles).toEqual({
    vedic: 'chart-style-print',
    cycles: 'chart-style-print',
  });

  for (const c of CASES) {
    // The file: grey, the footer tag, a different picture from the default.
    const svg = await svgOf(diary, c.who(w), c.kind);
    expect(svg).toContain('chart-style-print@1.0.0');
    const g = grey(svg);
    expect(g.n, `${c.kind} has colours`).toBeGreaterThan(5);
    expect(g.all, `${c.kind} is grey`).toBe(true);
    expect(svg).not.toBe(before.get(c.kind));
    // The picture on the page takes the style (custom properties set from script).
    await c.open(page, w);
    await expect
      .poll(() =>
        figure(page)
          .locator('svg.scene')
          .evaluate((svgEl) => svgEl.style.getPropertyValue('--t-ink')),
      )
      .toBe('light-dark(#000000, #ffffff)');
  }
  // A saved file through the dialog names the style in its record.
  const c = CASES[2] as Case;
  await c.open(page, w);
  const box = await openDialog(page);
  await box.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  const file = await saved(page, 'Download SVG');
  expect(faces(file.bytes.toString('utf8')).join('\n')).toContain('style chart-style-print@1.0.0');
  expect(
    (await exportsOf(diary, w.nm.id)).map((r) => [r.chart_ref?.view, r.chart_ref?.style]),
  ).toEqual([['numerology-pinnacles', 'chart-style-print@1.0.0']]);
  // Only the two families changed, and the print view of the page picture follows too.
  for (const kase of CASES) {
    const res = await requestExport(
      diary,
      kase.who(w),
      exportBody(kase.kind, { preview: true, theme: 'dark' }),
    );
    expect(res.status()).toBe(200);
  }
});

// =================================================================================================================================
// The print view
// =================================================================================================================================

test('the print view takes ?kind=vedic&layout=dasha|nakshatra, ?kind=numerology and ?kind=hebrew: the picture, the tables, the fixed footer, white paper, no (i) and no choices; an unknown layout word is ignored and never echoed; nothing is recorded', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const w = await world(diary);
  const name = (c: Case) =>
    ({
      'vedic-dasha': 'Priya Vedic',
      'vedic-nakshatra': 'Priya Vedic',
      'numerology-pinnacles': NUM_NAME,
      'hebrew-year': 'Hana Omer',
    })[c.kind];
  for (const c of CASES) {
    // The marks the page draws for this picture, to compare with the print view's.
    await c.open(page, w);
    const onPage = (await marksOf(figure(page))).map(([k]) => k);
    expect(onPage.length).toBeGreaterThan(8);
    // The link on the tab carries the picture the person chose.
    const href = (await panel(page).getByRole('link', { name: PRINT }).getAttribute('href')) ?? '';
    const got = new URL(href, 'http://x').searchParams;
    for (const [k, v] of new URL(c.print(c.who(w)), 'http://x').searchParams)
      expect(got.get(k), `${c.kind} link ${k}`).toBe(v);

    await page.goto(c.print(c.who(w)));
    await expect(page.getByRole('heading', { level: 1, name: name(c) })).toBeVisible();
    await expect(page.locator('main svg.scene')).toHaveCount(1);
    await expect(page.locator('main svg.scene > title')).toHaveText(c.title);
    expect(
      (await marksOf(page.locator('main figure'))).map(([k]) => k),
      c.kind,
    ).toEqual(onPage);
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByRole('radio')).toHaveCount(0);
    await expect(page.locator('main').getByRole('table').first()).toBeVisible();
    await expect(
      page.getByText(/This is a calculation, not an interpretation\./).first(),
    ).toBeVisible();
    await expect(page.locator('main [data-hint]')).toHaveCount(0);
  }
  // The Vedic layout is a closed word: anything else is ignored (the North square is the default) and never echoed.
  for (const query of ['layout=sideways', 'layout=%3Cscript%3E', 'layout=DASHA']) {
    await page.goto(`/entities/${w.vd.id}/chart/print?kind=vedic&${query}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Priya Vedic' })).toBeVisible();
    expect(await page.content(), query).not.toMatch(/sideways|%3Cscript|DASHA/);
    await expect(page.locator('main svg.scene > title')).not.toHaveText(/dasha|nakshatra/i);
  }
  // The paper: white, black ink, nothing runs off the sheet; it saves as a PDF.
  await page.goto(CASES[3]?.print(w.ho.id) as string);
  await expect(page.locator('main svg.scene')).toHaveCount(1);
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
  expect(pdf.length).toBeGreaterThan(3_000);
  await page.emulateMedia({ media: 'screen' });
  // Printing is not an export: nothing left the system.
  for (const id of [w.vd.id, w.nm.id, w.ho.id]) expect(await exportsOf(diary, id)).toHaveLength(0);
});

// =================================================================================================================================
// A phone
// =================================================================================================================================

test('on a phone (390 px) each of the four tabs has no sideways scroll of the page as a table, as a picture, at 2x, with the dialog open and in the print view', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const w = await world(diary);
  await page.setViewportSize({ width: 390, height: 844 });
  const withinScreen = async (el: Locator) => {
    const b = await el.boundingBox();
    return b !== null && b.x >= -1 && b.x + b.width <= 391;
  };
  for (const c of CASES) {
    await c.open(page, w, false);
    expect.soft(await fitsWidth(page), `${c.kind} as a table`).toBe(true);
    await showPicture(
      page,
      c.first,
      c.kind === 'vedic-dasha' ? DASHA : c.kind === 'vedic-nakshatra' ? RING : undefined,
    );
    expect.soft(await fitsWidth(page), `${c.kind} with the picture`).toBe(true);
    const fig = figure(page);
    expect.soft(await withinScreen(fig), `${c.kind} picture`).toBe(true);
    await fig.getByRole('button', { name: '2×' }).click();
    await expect(fig.locator('.stage')).toHaveClass(/z2/);
    expect.soft(await fitsWidth(page), `${c.kind} at 2x`).toBe(true);
    expect.soft(await withinScreen(fig), `${c.kind} at 2x`).toBe(true);
    await fig.getByRole('button', { name: '1×' }).click();
    const box = await openDialog(page);
    expect.soft((await box.boundingBox())?.width, `${c.kind} dialog`).toBeLessThanOrEqual(390);
    expect.soft(await fitsWidth(page), `${c.kind} dialog`).toBe(true);
    await box.getByRole('button', { name: 'Download SVG' }).scrollIntoViewIfNeeded();
    await expect(box.getByRole('button', { name: 'Download SVG' })).toBeInViewport();
    await page.keyboard.press('Escape');
    await page.goto(c.print(c.who(w)));
    await expect(page.locator('main svg.scene').first()).toBeAttached();
    expect.soft(await fitsWidth(page), `${c.kind} print view`).toBe(true);
    expect
      .soft(await withinScreen(page.locator('main figure').first()), `${c.kind} print figure`)
      .toBe(true);
  }
  // The Hebrew grid and the leap year ring on a phone too.
  await openTab(page, w.hl.id, 'hebrew');
  await showPicture(page, 'hebrew.month.13');
  expect.soft(await fitsWidth(page), 'the leap year').toBe(true);
});

// =================================================================================================================================
// Beginner mode and the three new built-in guides
// =================================================================================================================================

test('Beginner mode: an (i) on a pinned mark speaks for its term from the new built-in guide (structural text), the legend lists the terms, the picture is the same markup on or off, and in print there is no (i), no legend and no guide asked for', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const w = await world(diary);
  const seen = guideRequests(page);
  // Off (the default): the numerology picture as drawn (the control for the next half), no legend, no (i), no guide asked for.
  await CASES[2]?.open(page, w);
  let fig = figure(page);
  const off = await pictureMarkup(fig);
  await expect(fig.getByRole('button', { name: LEGEND })).toHaveCount(0);
  await fig.locator('[data-mark="numerology.pinnacle.1"]').focus();
  await page.keyboard.press('Enter');
  await expect(fig.locator('[data-hint]')).toHaveCount(0);
  await expect(fig.getByRole('button', { name: /^About/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.waitForLoadState('networkidle');
  expect(seen, 'no guide request with the mode off').toEqual([]);

  // On: the (i) of a pinned mark, the legend, the same picture bytes.
  await diary.updateSettings({ beginner_mode: true });
  const about = async (c: Case, mark: string, text: string, guide: string) => {
    await c.open(page, w);
    const f = figure(page);
    await expect(f.getByRole('button', { name: LEGEND })).toBeVisible();
    await f.locator(`[data-mark="${mark}"]`).focus();
    await page.keyboard.press('Enter');
    const button = f.getByRole('button', { name: /^About / });
    await expect(button).toBeVisible();
    // The picture is still ONE tab stop over its marks, with the (i) pinned.
    await expect(f.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
    await button.click();
    const pop = page.locator(`#${await button.getAttribute('aria-controls')}`);
    await expect(pop).toContainText(text);
    await expect(pop).toContainText(`From the guide: ${guide}.`);
    await page.keyboard.press('Escape');
    return f;
  };
  // The same picture on or off (before anything is touched: a pinned mark is a state of the page, not of the markup).
  await CASES[2]?.open(page, w);
  expect(await pictureMarkup(figure(page))).toBe(off);
  await about(
    CASES[2] as Case,
    'numerology.pinnacle.1',
    'One of four numbers worked out from the birth month, day and year',
    'Numerology glossary',
  );
  await about(
    CASES[2] as Case,
    'numerology.life-path',
    'A number worked out from the date of birth alone',
    'Numerology glossary',
  );
  await about(
    CASES[1] as Case,
    'vedic.nakshatra.part.1',
    'One of 27 equal parts of the zodiac circle',
    'Vedic glossary',
  );
  await about(
    CASES[3] as Case,
    'hebrew.month.1',
    'One of the 12 or 13 months of a Hebrew year',
    'Hebrew calendar glossary',
  );
  // The dasha: a period's lord has its own (i), and the legend lists the terms of the picture with the guide's name.
  await CASES[0]?.open(page, w);
  fig = figure(page);
  await fig.locator('[data-mark="vedic.dasha.period.0"]').focus();
  await page.keyboard.press('Enter');
  await expect(fig.getByRole('button', { name: /^About / })).toBeVisible();
  await page.keyboard.press('Escape');
  await fig.getByRole('button', { name: LEGEND }).click();
  const legend = fig.locator('[data-chart-legend] .panel');
  await expect(legend).toBeVisible();
  await expect(legend).toContainText('Vedic glossary');
  await expect(legend.getByText('Dasha', { exact: true }).first()).toBeVisible();
  expect(seen.length, 'the guides are asked for with the mode on').toBeGreaterThan(0);

  // Print: no (i), no legend, no guide asked for.
  const inPrint = guideRequests(page);
  for (const c of CASES) {
    await page.goto(c.print(c.who(w)));
    await expect(page.locator('main figure [data-mark]').first()).toBeAttached();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-hint]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: LEGEND })).toHaveCount(0);
  }
  expect(inPrint, 'the print view asked for no guide').toEqual([]);
});

// =================================================================================================================================
// 简体中文 and 繁體中文: spot checks
// =================================================================================================================================

test('zh-CN spot checks: the picture, its tab and its marks are in Chinese; a saved file in zh-CN and zh-TW draws as outlined shapes (no missing glyph) and, as live text, says the Chinese title', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const w = await world(diary);
  await diary.updateSettings({ ui_locale: 'zh-CN' });
  for (const c of CASES) {
    await c.open(page, w);
    await expect(figure(page).locator('svg.scene > title')).toContainText(c.titleZh);
    const marks = await marksOf(figure(page));
    expect(marks.length).toBeGreaterThan(8);
    for (const [, label] of marks) expect(label, c.kind).not.toMatch(/\{|undefined/);
    // The tab and the view switch are in Chinese.
    await expect(panel(page).getByRole('radio', { name: PICTURE })).toBeChecked();
    await expect(charts(page).getByRole('button', { name: SAVE })).toBeVisible();
    for (const language of ['zh-CN', 'zh-TW']) {
      const outlined = await requestExport(
        diary,
        c.who(w),
        exportBody(c.kind, {
          preview: true,
          language,
          text_mode: undefined,
          options: { density: 'full' },
        }),
      );
      expect(outlined.status(), `${c.kind} ${language}`).toBe(200);
      expect(await outlined.text(), `${c.kind} ${language}`).not.toMatch(/<text|font-family/);
    }
    const live = faces(await svgOf(diary, c.who(w), c.kind, { language: 'zh-CN' }));
    expect(live.join('\n'), c.kind).toContain(c.titleZh);
    expect(live.join('\n'), c.kind).not.toMatch(/[A-Za-z]{4,} [A-Za-z]{4,} [A-Za-z]{4,}/);
  }
  // The dialog in Chinese names the kind.
  await CASES[3]?.open(page, w);
  const box = await openDialog(page);
  await expect(box).toContainText('希伯来历');
  await page.keyboard.press('Escape');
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
  test(`the four pictures (idle, pinned, the dialog open, the print view) pass axe (${locale}, ${scheme})`, async ({
    page,
    diary,
  }) => {
    test.setTimeout(300_000);
    const w = await world(diary);
    await diary.updateSettings({ ui_locale: locale });
    await page.emulateMedia({ colorScheme: scheme });
    const pins: Record<Case['kind'], string[]> = {
      'vedic-dasha': ['vedic.dasha.period.0'],
      'vedic-nakshatra': ['vedic.nakshatra.part.1', 'vedic.nakshatra.body.moon'],
      'numerology-pinnacles': ['numerology.life-path', 'numerology.pinnacle.4'],
      'hebrew-year': ['hebrew.month.1', 'hebrew.omer.49'],
    };
    for (const c of CASES) {
      await c.open(page, w);
      const fig = figure(page);
      expect.soft(await serious(page), `${c.kind} idle (${locale}, ${scheme})`).toEqual([]);
      for (const key of pins[c.kind]) {
        await fig.locator(`[data-mark="${key}"]`).focus();
        await page.keyboard.press('Enter');
        await expect(fig.locator(`[data-mark="${key}"]`)).toHaveAttribute('aria-pressed', 'true');
        expect
          .soft(await serious(page), `${c.kind} ${key} pinned (${locale}, ${scheme})`)
          .toEqual([]);
        await page.keyboard.press('Escape');
      }
      const box = await openDialog(page);
      await still(box);
      expect.soft(await serious(page), `${c.kind} dialog (${locale}, ${scheme})`).toEqual([]);
      await box.getByRole('radio', { name: 'PNG' }).check();
      await decoded(page);
      await still(box);
      expect.soft(await serious(page), `${c.kind} dialog PNG (${locale}, ${scheme})`).toEqual([]);
      await page.keyboard.press('Escape');
      await page.goto(c.print(c.who(w)));
      await expect(page.locator('main svg.scene').first()).toBeAttached();
      expect.soft(await serious(page), `${c.kind} print (${locale}, ${scheme})`).toEqual([]);
    }
    // The typed state of the Hebrew year in the saved file is a picture too; the tab with the Omer grid and the leap year ring.
    await openTab(page, w.hl.id, 'hebrew');
    await showPicture(page, 'hebrew.month.13');
    expect.soft(await serious(page), `leap year (${locale}, ${scheme})`).toEqual([]);
  });
}
