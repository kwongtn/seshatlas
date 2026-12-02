// MM.D wave 4 (docs/adr/0136-mm-wave4-human-design-centres.md): the Human Design centres and channels picture in a real browser. The tab opens as a
// TABLE (nothing stored) with the group "Show the chart as" and, once "Picture and table" is chosen, draws the nine centres on a ring of our own and
// the 36 channels as lines between them, with the three details (Numbers and short names, Names and numbers, Every detail) and two table twins
// ("Centres", "Channels"). A defined centre has a second ring and a defined channel is a solid line against a dashed one: the same tone and width for
// all, so no hue tells one from another and the word is in the table twin. A picture is one tab stop (arrows by position, Home and End, Enter pins, Esc
// clears). "Save as a picture" gives the exact bytes of the export route; the picture reads no birth place, so a person with no place saves it too; the
// chart gate (strip) and the system switch refuse it; the print view draws it above the tables; the built-in guide `human-design-glossary` gives the
// (i) of Beginner mode; a chart calculated with another chart-data pack than the standard one is one calm sentence and the Save dialog greys the picture
// out and asks the server for nothing.
//
// Expected values: the Brussels 1992-12-09 00:35 vector is "a test vector from an MIT test file, not a published value"; its defined centres (1, 2, 3
// and 7) and channels (11-56, 12-22 and 47-64) are "computed, not a published value" and are read from the API's own payload, never written here as
// anything but a cross-check of the numbers of mm-human-design.spec.ts. Every test says which when it relies on one.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page, Response } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { zipDir } from '../harness/data.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { ephemeris, still } from '../harness/m61.js';
import { guideRequests, pictureMarkup } from '../harness/m84.js';
import { REPO } from '../harness/paths.js';
import { animationsDone } from '../harness/ui.js';

/** Every API read of a chart is as of this day, so the picture does not move with the clock. */
const AS_OF = '2026-06-15';
const SWISS_SKIP = 'this server runs without the Swiss Ephemeris: the chart is a typed state';

/** Brussels 1992-12-09 00:35 (UTC 1992-12-08T23:35Z): the test vector of mm-human-design.spec.ts. The place is recorded, and the picture must not read it. */
const BRUSSELS = {
  calendar: 'solar',
  datetime: '1992-12-09T00:35:00+01:00',
  tz: 'Europe/Brussels',
  time_known: 'exact',
  location: { name: 'Brussels', lat: 50.8467, lon: 4.3525 },
} as const;
const { location: _place, ...NO_PLACE } = BRUSSELS;
const DATE_ONLY = { ...BRUSSELS, datetime: '1992-12-09T00:00:00+01:00', time_known: 'date_only' };
/** What the vector's chart lists (computed, not a published value): the ids of mm-human-design.spec.ts. */
const DEFINED = { centres: [1, 2, 3, 7], channels: ['11-56', '12-22', '47-64'] } as const;
/** What a file, a record or a refusal of these people must never carry. */
const SECRET =
  /Hanna|Hollow|Nora|Noplace|1992-12-0|1992年|00:35|Brussels|50\.8467|4\.3525|Europe\/|\+01:00/;

// Bilingual locators: the spec runs in English and in 简体中文.
const PICTURE = /^(Picture and table|图加表格|圖加表格)$/;
const TABLE = /^(Table|表格)$/;
const SAVE = /Save as a picture|另存为图片/;
const DIALOG = /Save this chart as a picture|把这张盘存成图片/;
const PRINT = /Print view|打印视图/;
const LEGEND = /^(What do these symbols mean\?|这些符号是什么意思？)$/;
const HD_TAB = /^(Human Design|人类图|人類圖)/;
const KIND = 'human-design-centres';
const TITLE = 'Human Design centres and channels';
const TITLE_ZH = '人类图：中心与通道';
const DIALOG_NAME = 'Human Design, centres and channels';
const OFF_WORDS = 'The Human Design chart is switched off in Settings.';
const NEEDS_TIME =
  'This chart needs the time of birth (exact or approximate); it is not computed from a guess.';
const STANDARD_ONLY =
  'This picture is drawn only for the standard tables, and this chart was calculated with another chart-data pack, so it is not drawn.';
const REFUSED =
  /\b(Rave|bodygraph|incarnation|Generator|Manifestor|Manifesting|Projector|Reflector|Ajna|Sacral|Splenic|Spleen|Solar Plexus|Emotional|Self-Projected|Not-Self|Strategy|Signature|Throat|Heart|Root|Head|(?:Right|Left) Angle|Juxtaposition|(?:Gate|Channel|Cross|Centre|Center) of)\b/i;

const charts = (page: Page) => page.locator('#birth-charts');
const panel = (page: Page) => charts(page).getByRole('tabpanel');
const dialog = (page: Page) => page.getByRole('dialog', { name: DIALOG });
const left = (page: Page) =>
  page.getByRole('region', { name: 'What has left the system about this entry' });
const fig = (page: Page) => panel(page).locator('figure');

/** The Human Design chart on, four people: the vector with its place, the same birth without a place, a date alone and no birth at all. */
async function world(diary: Diary) {
  await diary.send('PATCH', '/api/settings/charts', { human_design: { enabled: true } });
  return {
    hanna: await person(diary, 'Hanna Hollow', { birth: BRUSSELS }),
    nora: await person(diary, 'Nora Noplace', { birth: NO_PLACE }),
    dee: await person(diary, 'Dee Dateonly', { birth: DATE_ONLY }),
    bea: await person(diary, 'Bea Bare', { birth: undefined }),
  };
}
const needSwiss = async (diary: Diary) =>
  test.skip((await ephemeris(diary)).backend !== 'swiss', SWISS_SKIP);

/** The person page with the Human Design tab open and the tab drawn (as the table, or with the picture). */
async function openHd(page: Page, id: string, picture = true) {
  await openApp(page, `/entities/${id}`);
  await charts(page).getByRole('tab', { name: HD_TAB }).click();
  await expect(charts(page).getByRole('tab', { name: HD_TAB })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(panel(page).locator('[data-section="moment"]')).toBeVisible();
  const choice = panel(page).getByRole('radio', { name: picture ? PICTURE : TABLE });
  await choice.check();
  if (picture) await expect(fig(page).locator('[data-mark="hd.centre.1"]')).toBeAttached();
  else await expect(panel(page).locator('figure')).toHaveCount(0);
  return panel(page);
}

/** The marks as `[key, accessible name]`, in reading order. */
const marksOf = (root: Locator): Promise<[string, string][]> =>
  root
    .locator('[data-mark]')
    .evaluateAll((all) =>
      all.map((m) => [m.getAttribute('data-mark') ?? '', m.getAttribute('aria-label') ?? '']),
    ) as Promise<[string, string][]>;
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
/** The rows of a table, each row as its cells' texts. */
const rowsOf = (scope: Locator) =>
  scope
    .locator('tbody tr')
    .evaluateAll((trs) =>
      trs.map((tr) => Array.from(tr.children, (c) => (c.textContent ?? '').trim())),
    );
/** The text nodes of a saved file, in order. */
const faces = (svg: string) =>
  [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => (m[1] as string).trim());
const twinCentres = (root: Locator) => root.locator('table[data-table="human-design-centres"]');
const twinChannels = (root: Locator) => root.locator('table[data-table="human-design-channels"]');

/** Focuses the first mark the way a keyboard does: the skip link, the two zoom buttons, then the one tab stop. */
async function tabIntoPicture(page: Page, figure: Locator, first: string) {
  await figure.getByRole('link', { name: 'Skip to the table' }).focus();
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
const exportBody = (over: Record<string, unknown> = {}) => ({
  chart: KIND,
  format: 'svg',
  theme: 'light',
  header: 'minimal',
  as_of: AS_OF,
  language: 'en',
  options: {},
  text_mode: 'live',
  ...over,
});
const requestExport = (diary: Diary, id: string, over: Record<string, unknown> = {}) =>
  diary.raw('POST', `/api/entities/${id}/charts/export`, exportBody(over));
const svgOf = async (diary: Diary, id: string, over: Record<string, unknown> = {}) => {
  const res = await requestExport(diary, id, { preview: true, ...over });
  expect(res.status(), JSON.stringify(over)).toBe(200);
  return res.text();
};
type Problem = { code: string; errors: { code: string; pointer?: string; detail?: string }[] };
const problem = async (res: { json: () => Promise<unknown> }) => (await res.json()) as Problem;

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
 * The preview shows the exact bytes of the route. Chromium keeps no body for an `attachment` answer, so the route is asked again with the very body
 * the page sent (the export is deterministic) and its length is checked against the page's own answer; the bytes are those of the Blob the page made.
 */
async function previewIsTheRoute(page: Page, diary: Diary, id: string, answers: Response[]) {
  expect(answers.length).toBeGreaterThan(0);
  const last = answers.at(-1) as Response;
  const again = await diary.raw(
    'POST',
    `/api/entities/${id}/charts/export`,
    last.request().postDataJSON(),
  );
  expect(again.status()).toBe(200);
  const routeBytes = await again.body();
  expect(Number((await last.allHeaders())['content-length'])).toBe(routeBytes.length);
  await decoded(page);
  const shown = await dialog(page)
    .locator('img')
    .evaluate(async (el: HTMLImageElement) => {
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
/** The neutral tones of the default style (packages/core/src/chartviz/tones.ts: paper, face, ink, muted, faint, line, line.strong). */
const NEUTRAL = {
  light: ['#f4ecdf', '#fbf7f0', '#2a2420', '#5b5147', '#8a7e70', '#ddd2c0', '#837462'],
  dark: ['#1b1814', '#25211c', '#ede4d4', '#b8ac9b', '#7d7264', '#38322a', '#7f7464'],
} as const;
const coloursOf = (svg: string) => [
  ...new Set([...svg.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toLowerCase())),
];

/** What the API holds for the person: the defined centres and channels, and the pack the chart was calculated with. */
interface HdPayload {
  centres: string[];
  channels: string[];
  pack: { pack: string | null };
}
const payloadOf = async (diary: Diary, id: string) =>
  (
    await diary.get<{ charts: { provider_id: string; payload: HdPayload | null }[] }>(
      `/api/entities/${id}/charts?as_of=${AS_OF}`,
    )
  ).charts.find((c) => c.provider_id === 'human-design')?.payload ?? null;

// =================================================================================================================================
// The picture on the tab
// =================================================================================================================================

test('the tab opens as a Table with the group "Show the chart as" (nothing stored); the picture has the nine centres then the 36 channels as marks, the two table twins say the same as the marks and as the chart (the vector: a test vector, the defined items computed, not published values), and the view and the detail are remembered', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await needSwiss(diary);
  const w = await world(diary);
  const tab = await openHd(page, w.hanna.id, false);
  const view = tab.getByRole('group', { name: 'Show the chart as' });
  await expect(view.getByRole('radio')).toHaveCount(2);
  await expect(tab.getByRole('radio', { name: TABLE })).toBeChecked();
  await expect(tab.getByRole('group', { name: 'Detail' })).toHaveCount(0);
  await expect(tab.locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  // The Print view link and "Save as a picture" are on the tab (flipped by design: the tab had neither before MM.D wave 4).
  await expect(tab.getByRole('link', { name: PRINT })).toHaveAttribute(
    'href',
    /\/chart\/print\?kind=human-design&as_of=\d{4}-\d\d-\d\d$/,
  );
  await expect(charts(page).getByRole('button', { name: SAVE })).toBeVisible();
  expect(await remembered(page, 'charts.human-design.view')).toBe(null);
  // The five old blocks are there as before (the moment, the 26 cells, the summary and the angle).
  await expect(tab.locator('[data-section]')).toHaveCount(5);

  await tab.getByRole('radio', { name: PICTURE }).check();
  const figure = fig(page);
  await expect(figure).toHaveCount(1);
  await expect(figure.locator('svg.scene > title')).toHaveText(TITLE);
  await expect(figure.getByRole('link', { name: 'Skip to the table' })).toHaveAttribute(
    'href',
    /^#.+/,
  );
  expect(await remembered(page, 'charts.human-design.view')).toBe('picture');
  // The picture stands above the five blocks, and the three details are the group "Detail".
  expect(
    await figure.evaluate((f) => {
      const first = f.closest('.hd')?.querySelector('[data-section]');
      return !!first && !!(f.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING);
    }),
    'the picture is above the tables',
  ).toBe(true);
  await expect(tab.getByRole('group', { name: 'Detail' }).getByRole('radio')).toHaveCount(3);
  await expect(
    tab.getByRole('group', { name: 'Detail' }).getByRole('radio', { name: 'Names and numbers' }),
  ).toBeChecked();

  const marks = await marksOf(figure);
  expect(marks.map(([k]) => k)).toEqual([
    ...Array.from({ length: 9 }, (_, i) => `hd.centre.${i + 1}`),
    ...(await rowsOf(twinChannels(tab))).map(([id]) => `hd.channel.${id}`),
  ]);
  expect(marks).toHaveLength(45);
  await expect(figure.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);

  // The table twins: headed Centres and Channels, one row per mark, and each mark says what its row says.
  await expect(twinCentres(tab).locator('caption')).toHaveText('Centres');
  await expect(twinChannels(tab).locator('caption')).toHaveText('Channels');
  const centres = await rowsOf(twinCentres(tab));
  const channels = await rowsOf(twinChannels(tab));
  expect(centres).toHaveLength(9);
  expect(channels).toHaveLength(36);
  centres.forEach(([id, word], i) => {
    expect(marks[i]?.[1], `centre ${id}`).toBe(`Centre ${id}, ${word}`);
  });
  channels.forEach(([id, word], i) => {
    expect(marks[9 + i]?.[1], `channel ${id}`).toBe(`Channel ${id}, ${word}`);
  });
  // ... and the twins say what the chart lists, as the API holds it (not a figure typed here).
  const payload = await payloadOf(diary, w.hanna.id);
  expect(payload?.pack.pack).toMatch(/^human-design-default@/);
  const definedCentres = centres.filter(([, w2]) => w2 === 'Defined').map(([id]) => `centre-${id}`);
  const definedChannels = channels.filter(([, w2]) => w2 === 'Defined').map(([id]) => id);
  expect(definedCentres).toEqual(payload?.centres);
  expect(definedChannels).toEqual(payload?.channels);
  expect(centres.every(([, w2]) => w2 === 'Defined' || w2 === 'Not defined')).toBe(true);
  // The vector of mm-human-design.spec.ts (computed, not a published value): centres 1, 2, 3 and 7; channels 11-56, 12-22 and 47-64.
  expect(definedCentres).toEqual(DEFINED.centres.map((n) => `centre-${n}`));
  expect(definedChannels).toEqual([...DEFINED.channels]);
  // The page's own tab says the same list, in ids (the old summary block).
  await expect(
    panel(page).locator('[data-section="summary"]').getByRole('row', {
      name: 'Defined centres centre-1, centre-2, centre-3, centre-7',
      exact: true,
    }),
  ).toBeVisible();

  // Ids and numbers only (P2): none of the tradition's own words anywhere on the tab (the figure, its twins, the tables), and no sentence that reads one.
  expect((await tab.textContent()) ?? '', 'the tab with the picture').not.toMatch(REFUSED);
  for (const word of ['strategy', 'signature', 'theme', 'aligned', 'meaning', 'means'])
    expect(((await tab.textContent()) ?? '').toLowerCase(), word).not.toContain(word);

  // The detail: one of three words, remembered with the view; each draws more than the one before.
  const words = async () => (await figure.locator('svg.scene').textContent())?.length ?? 0;
  const lengths: number[] = [];
  for (const [name, stored] of [
    ['Numbers and short names', 'glyphs'],
    ['Names and numbers', 'labelled'],
    ['Every detail', 'full'],
  ] as const) {
    await tab.getByRole('radio', { name }).check();
    expect(await remembered(page, 'charts.human-design.density'), name).toBe(stored);
    lengths.push(await words());
    expect(await marksOf(figure), `${name}: the same 45 marks`).toHaveLength(45);
  }
  expect(lengths[0], 'glyphs').toBeLessThan(lengths[1] as number);
  expect(lengths[1], 'labelled').toBeLessThan(lengths[2] as number);
  await tab.getByRole('radio', { name: 'Numbers and short names' }).check();
  await page.reload();
  await charts(page).getByRole('tab', { name: HD_TAB }).click();
  await expect(panel(page).getByRole('radio', { name: PICTURE })).toBeChecked();
  await expect(panel(page).getByRole('radio', { name: 'Numbers and short names' })).toBeChecked();
  await expect(fig(page).locator('[data-mark="hd.centre.1"]')).toBeAttached();
  // The dialog opens on the picture with the detail the page shows.
  const answers = recordExportAnswers(page);
  const box = await openDialog(page);
  expect(answers.at(-1)?.request().postDataJSON()).toMatchObject({
    chart: KIND,
    preview: true,
    options: { density: 'glyphs' },
  });
  await expect(box.getByRole('radio', { name: DIALOG_NAME })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await panel(page).getByRole('radio', { name: TABLE }).check();
  await expect(panel(page).locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  expect(await remembered(page, 'charts.human-design.view')).toBe('table');
  await expect(panel(page).locator('[data-section="birth"]')).toBeVisible();
});

test("keyboard: one tab stop over the 45 marks, the arrows walk the centres then the channels in the order of the tables, a key at an end stays, Home and End, Enter pins with the mark's own words, Esc clears", async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await needSwiss(diary);
  const w = await world(diary);
  await openHd(page, w.hanna.id);
  const figure = fig(page);
  const marks = await marksOf(figure);
  expect(marks).toHaveLength(45);
  await tabIntoPicture(page, figure, 'hd.centre.1');
  for (let i = 1; i < 45; i++) {
    await page.keyboard.press('ArrowRight');
    expect(await activeMark(page), `ArrowRight leads to mark ${i}`).toBe(marks[i]?.[0]);
  }
  await page.keyboard.press('ArrowRight');
  expect(await activeMark(page), 'a key at the edge stays').toBe(marks[44]?.[0]);
  await page.keyboard.press('ArrowLeft');
  expect(await activeMark(page)).toBe(marks[43]?.[0]);
  await page.keyboard.press('ArrowUp');
  expect(await activeMark(page), 'Up is the one before').toBe(marks[42]?.[0]);
  await page.keyboard.press('ArrowDown');
  expect(await activeMark(page), 'Down is the next').toBe(marks[43]?.[0]);
  await page.keyboard.press('Home');
  expect(await activeMark(page)).toBe('hd.centre.1');
  await page.keyboard.press('ArrowLeft');
  expect(await activeMark(page), 'a key at the first stays').toBe('hd.centre.1');
  await page.keyboard.press('End');
  expect(await activeMark(page)).toBe(marks[44]?.[0]);
  // Still one tab stop: the roving index followed the focus.
  await expect(figure.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
  await expect(figure.locator(`[data-mark="${marks[44]?.[0]}"]`)).toHaveAttribute('tabindex', '0');

  // Enter pins: the live line says it in the mark's own words, and Esc clears.
  await page.keyboard.press('Enter');
  await expect(figure.locator('[aria-live="polite"]')).toHaveText(`Pinned: ${marks[44]?.[1]}`);
  await expect(figure.locator(`[data-mark="${marks[44]?.[0]}"]`)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.keyboard.press('Escape');
  await expect(figure.locator('[data-mark][aria-pressed="true"]')).toHaveCount(0);
  // Space pins too, and a centre can be pinned like a channel.
  await page.keyboard.press('Home');
  await page.keyboard.press('Space');
  await expect(figure.locator('[aria-live="polite"]')).toHaveText(`Pinned: ${marks[0]?.[1]}`);
  await page.keyboard.press('Escape');
  // The pointer: a click on a centre pins it as well (the hit shape is the circle).
  await figure.locator('[data-mark="hd.centre.3"]').click({ force: true });
  await expect(figure.locator('[data-mark="hd.centre.3"]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
});

test("Beginner mode: an (i) on a pinned centre and on a pinned channel speaks for its term from the built-in guide `human-design-glossary` (structural text), the legend lists the four terms (centre, channel, gate, defined) with the guide's words, the picture is the same markup on or off, and in print there is no (i), no legend and no guide asked for", async ({
  page,
  diary,
}) => {
  test.setTimeout(300_000);
  await needSwiss(diary);
  const w = await world(diary);
  const seen = guideRequests(page);
  // Off (the default): the picture as drawn (the control for the next half), no legend, no (i), no guide asked for.
  await openHd(page, w.hanna.id);
  let figure = fig(page);
  const off = await pictureMarkup(figure);
  await expect(figure.getByRole('button', { name: LEGEND })).toHaveCount(0);
  await figure.locator('[data-mark="hd.centre.1"]').focus();
  await page.keyboard.press('Enter');
  await expect(figure.locator('[data-hint]')).toHaveCount(0);
  await expect(figure.getByRole('button', { name: /^About/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.waitForLoadState('networkidle');
  expect(seen, 'no guide request with the mode off').toEqual([]);

  // On: the (i) of a pinned mark, the legend, the same picture bytes.
  await diary.updateSettings({ beginner_mode: true });
  await openHd(page, w.hanna.id);
  figure = fig(page);
  expect(await pictureMarkup(figure)).toBe(off);
  await expect(figure.getByRole('button', { name: LEGEND })).toBeVisible();
  const spoken: Record<string, [mark: string, hint: string, name: RegExp, text: string]> = {
    centre: [
      'hd.centre.3',
      'human-design:centre',
      /^About Centre/,
      'One of the nine circles on the ring of the picture, a group of gates',
    ],
    channel: [
      'hd.channel.11-56',
      'human-design:channel',
      /^About Channel/,
      'A line joining two centres, written as the two gate numbers at its ends',
    ],
  };
  for (const [term, [mark, hint, name, text]] of Object.entries(spoken)) {
    await figure.locator(`[data-mark="${mark}"]`).focus();
    await page.keyboard.press('Enter');
    const button = figure.getByRole('button', { name });
    await expect(button, `${term}: the (i) of ${mark}`).toBeVisible();
    await expect(figure.locator(`[data-hint="${hint}"]`)).toHaveCount(1);
    // The picture is still ONE tab stop over its marks, with the (i) pinned.
    await expect(figure.locator('svg.scene [data-mark][tabindex="0"]')).toHaveCount(1);
    await button.click();
    const pop = page.locator(`#${await button.getAttribute('aria-controls')}`);
    await expect(pop).toContainText(text);
    await expect(pop).toContainText('From the guide: Human Design glossary.');
    await page.keyboard.press('Escape');
  }

  // The legend lists the four terms with the guide's own words (gate and defined sit on parts of a mark, so they are told here).
  await figure.getByRole('button', { name: LEGEND }).click();
  const legend = figure.locator('[data-chart-legend] .panel');
  await expect(legend).toBeVisible();
  await expect(legend).toContainText('Human Design glossary');
  for (const [term, text] of [
    ['Centre', 'One of the nine circles on the ring of the picture'],
    ['Channel', 'A line joining two centres'],
    ['Gate', 'A numbered place on the wheel of 64'],
    ['Defined', "Listed in the chart's own list of defined centres or defined channels"],
  ] as const) {
    await expect(legend.getByText(term, { exact: true }).first(), term).toBeVisible();
    await expect(legend, term).toContainText(text);
  }
  await page.keyboard.press('Escape');
  // Open point, tested as it is: only a centre and a channel are marks, so only they have an (i) of their own; the gate number and the second
  // ring are parts of a mark and are told in the legend (the Western cell of wave 3 is the same).
  await figure.locator('[data-mark="hd.centre.1"]').focus();
  await page.keyboard.press('Enter');
  test.info().annotations.push({
    type: 'open point',
    description: `a pinned centre shows ${await figure.locator('[data-hint]').count()} (i) button (human-design:centre); gate and defined have none of their own, the legend names them`,
  });
  await page.keyboard.press('Escape');
  expect(seen.length, 'the guide is asked for with the mode on').toBeGreaterThan(0);
  expect(seen.some((s) => s.includes('human-design'))).toBe(true);

  // Print: no (i), no legend, no guide asked for.
  const inPrint = guideRequests(page);
  await page.goto(`/entities/${w.hanna.id}/chart/print?kind=human-design`);
  await expect(page.locator('main figure [data-mark]').first()).toBeAttached();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[data-hint]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: LEGEND })).toHaveCount(0);
  expect(inPrint, 'the print view asked for no guide').toEqual([]);
});

test('the built-in guide `human-design-glossary` is listed as built in with the scope human-design and its four terms, they resolve in the scope view in English and 简体中文, and they say structure only', async ({
  diary,
}) => {
  test.setTimeout(120_000);
  const list = await diary.get<{
    items: { id: string; builtin?: boolean; scope?: string; counts?: { terms: number } }[];
  }>('/api/guides');
  const hd = list.items.find((g) => g.id === 'human-design-glossary');
  expect(hd?.builtin, 'human-design-glossary is a built-in guide').toBe(true);
  expect(hd?.scope).toBe('human-design');
  expect(hd?.counts?.terms).toBe(4);
  const ids = [
    'human-design:centre',
    'human-design:channel',
    'human-design:gate',
    'human-design:defined',
  ];
  for (const locale of ['en', 'zh-CN']) {
    const view = await diary.get<{
      terms?: Record<string, { term?: string; short?: string; from?: { builtin?: boolean } }>;
    }>(`/api/guides/scopes/human-design?locale=${locale}`);
    const terms = view.terms ?? {};
    for (const id of ids) {
      expect(terms[id]?.term, `${locale} ${id}`).toMatch(/\S/);
      expect(terms[id]?.from?.builtin, `${locale} ${id} is built in`).toBe(true);
      // Structure only (P2): nothing of the tradition's own vocabulary and no reading of an id.
      expect(`${terms[id]?.term} ${terms[id]?.short}`, `${locale} ${id}`).not.toMatch(REFUSED);
    }
  }
  const en = await diary.get<{ terms?: Record<string, { term?: string }> }>(
    '/api/guides/scopes/human-design?locale=en',
  );
  expect(ids.map((id) => en.terms?.[id]?.term)).toEqual(['Centre', 'Channel', 'Gate', 'Defined']);
  const zh = await diary.get<{ terms?: Record<string, { term?: string }> }>(
    '/api/guides/scopes/human-design?locale=zh-CN',
  );
  expect(ids.map((id) => zh.terms?.[id]?.term)).toEqual(['中心', '通道', '门', '已定义']);
});

// =================================================================================================================================
// Save as a picture
// =================================================================================================================================

test('Save as a picture: the dialog opens on the picture (one kind, no picker) with what the file leaves out, the preview is the exact bytes of the route, a saved SVG has the header, the key and the footer and carries no name, birth date or place, a PNG is a clean PNG at 1200 and 2400, and the records name the kind and the style', async ({
  page,
  diary,
}) => {
  test.setTimeout(300_000);
  await needSwiss(diary);
  const w = await world(diary);
  await rememberBlobs(page);
  await openHd(page, w.hanna.id);
  const answers = recordExportAnswers(page);
  const box = await openDialog(page);
  await expect(box.getByRole('radio', { name: DIALOG_NAME })).toHaveCount(0);
  await expect(box).toContainText(
    'The nine centres and the 36 channels with the number of the gate at each end, and which of them the chart lists as defined, worked out from the birth date and time. No place name.',
  );
  for (const r of answers)
    expect(r.request().postDataJSON()).toMatchObject({
      chart: KIND,
      preview: true,
      format: 'svg',
      options: { density: 'labelled' },
    });
  const routeBytes = await previewIsTheRoute(page, diary, w.hanna.id, answers);
  expect(routeBytes.toString('utf8', 0, 4)).toBe('<svg');
  // Looking leaves nothing behind.
  expect(await exportsOf(diary, w.hanna.id)).toHaveLength(0);

  // The file as editable text (outlined letters would make every check below for a name, a date or a place pass for nothing).
  await box.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  await decoded(page);
  const file = await saved(page, 'Download SVG');
  expect(file.name).toMatch(
    new RegExp(`^seshatlas-${KIND}-\\d{4}-\\d{2}-\\d{2}-[0-9a-f]{6}\\.svg$`),
  );
  const svg = file.bytes.toString('utf8');
  expect(svg).toMatch(/^<svg\b/);
  const text = faces(svg);
  const joined = text.join(' ').replace(/\s+/g, ' ');
  expect(joined, 'the header names the kind').toContain(TITLE);
  expect(joined, 'the as-of date and the detail').toMatch(/As of \d{4}-\d\d-\d\d; Detail: names/);
  expect(text.at(-1), 'the footer names the style').toBe('style chart-style-default@1.0.0');
  // The key under the picture is drawn at every detail, in the words of core's table; the control: a word that must be readable.
  for (const word of [
    'Second ring: a defined centre',
    'Solid line: a defined channel',
    'Dashed line: a channel that is not defined',
  ])
    expect(joined, `the key says: ${word}`).toContain(word);
  for (const [what, re] of [...NOT_MARKUP, ['the secret', SECRET] as const])
    expect(svg, what).not.toMatch(re);
  // Ids and numbers only: none of the tradition's own words, and no sentence that reads a number (P2).
  expect(text.join('\n'), 'the words of the file').not.toMatch(REFUSED);
  // No hue: every colour of the file is one of the neutral tones of the style.
  for (const colour of coloursOf(svg)) expect(NEUTRAL.light, `colour ${colour}`).toContain(colour);
  // The default text is drawn as shapes: the same picture asked for outlined has no <text> at all.
  const outlined = await requestExport(diary, w.hanna.id, { preview: true, text_mode: undefined });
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
  await expect(page.getByText(new RegExp(`^Saved seshatlas-${KIND}-`))).toBeVisible();
  await expect(left(page).getByText('Saved as an SVG file')).toBeVisible();
  await expect(
    left(page).getByText(
      new RegExp(
        `^${DIALOG_NAME}, light colours, minimal header, read as of [A-Z][a-z]{2} \\d{1,2}, \\d{4}$`,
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
    new RegExp(`^seshatlas-${KIND}-\\d{4}-\\d{2}-\\d{2}-[0-9a-f]{6}\\.png$`),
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
  const records = await exportsOf(diary, w.hanna.id);
  expect(records.map((r) => [r.destination, r.chart_ref?.view, r.chart_ref?.style])).toEqual([
    ['file', KIND, 'chart-style-default@1.0.0'],
    ['file', KIND, 'chart-style-default@1.0.0'],
  ]);
  expect(JSON.stringify(records)).not.toMatch(SECRET);
});

test('the place is not needed: a person with no birth place saves the picture (the dialog, the preview, the file and the record), the file is the same bytes as that of the person with the place, and where the place may not leave only the header `full` (which writes the place name) is refused', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await needSwiss(diary);
  const w = await world(diary);
  // The same birth, with and without the place: the same file, byte for byte, in every language and detail (the picture reads no place).
  for (const language of ['en', 'zh-CN', 'zh-TW'])
    for (const density of ['glyphs', 'labelled', 'full']) {
      const over = { preview: true, language, options: { density } };
      const withPlace = await (await requestExport(diary, w.hanna.id, over)).text();
      const without = await (await requestExport(diary, w.nora.id, over)).text();
      expect(without, `${language} ${density}`).toBe(withPlace);
    }
  // The page for the person with no place: no sentence about a missing place, the picture, the dialog and the file.
  await rememberBlobs(page);
  const tab = await openHd(page, w.nora.id);
  await expect(tab).not.toContainText(/birth place|place of birth/i);
  await expect(charts(page).getByRole('alert')).toHaveCount(0);
  const answers = recordExportAnswers(page);
  const box = await openDialog(page);
  await expect(box.getByRole('alert')).toHaveCount(0);
  await expect(box.getByRole('button', { name: 'Download SVG' })).toBeEnabled();
  await previewIsTheRoute(page, diary, w.nora.id, answers);
  const file = await saved(page, 'Download SVG');
  expect(file.name).toMatch(new RegExp(`^seshatlas-${KIND}-`));
  expect(file.bytes.toString('utf8')).toMatch(/^<svg\b/);
  expect((await exportsOf(diary, w.nora.id)).map((r) => r.chart_ref?.view)).toEqual([KIND]);

  // Birth data kept, places not: the picture still leaves (no place gate), and only the header `full` is refused.
  await diary.updateSettings({
    redaction_defaults: { clipboard: 'none', file: 'pseudonymize' },
    redaction_options: {
      keep_birth_data: true,
      keep_locations: false,
      coarsen_dates: null,
      redact_unlinked_names: true,
    },
  });
  for (const id of [w.hanna.id, w.nora.id]) {
    for (const header of ['minimal', 'label'])
      expect((await requestExport(diary, id, { preview: true, header })).status(), header).toBe(
        200,
      );
    const full = await requestExport(diary, id, { preview: true, header: 'full' });
    expect(full.status(), 'the header full names the place').toBe(409);
    expect((await problem(full)).errors.map((e) => e.code)).toContain('HEADER_WITHHELD');
  }
  expect(
    (await requestExport(diary, w.hanna.id, { preview: true })).status(),
    'the Brussels person, place not allowed to leave',
  ).toBe(200);
});

// =================================================================================================================================
// The gates: the system switch, the chart gate, a chart that cannot be drawn
// =================================================================================================================================

test("refusals: a system that is off has no tab and answers CHART_SYSTEM_OFF for the file, the preview and the PNG; a closed chart gate (strip, or pseudonymize without the birth data) refuses with CHARTS_WITHHELD while the owner's screen still draws and the dialog says why; no time of birth and no birth are CHART_NOT_COMPUTABLE; nothing is written", async ({
  page,
  diary,
}) => {
  test.setTimeout(300_000);
  await needSwiss(diary);
  const hanna = await person(diary, 'Hanna Hollow', { birth: BRUSSELS });
  const dee = await person(diary, 'Dee Dateonly', { birth: DATE_ONLY });
  const bea = await person(diary, 'Bea Bare', { birth: undefined });
  const all = [hanna.id, dee.id, bea.id];
  // Off by default: the switch hides the tab, and every request is refused with the typed finding and the fixed sentence.
  await openApp(page, `/entities/${hanna.id}`);
  await expect(charts(page).getByRole('tab').first()).toBeVisible();
  await expect(charts(page).getByRole('tab', { name: HD_TAB })).toHaveCount(0);
  for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
    const res = await requestExport(diary, hanna.id, over);
    expect(res.status(), JSON.stringify(over)).toBe(422);
    const json = await problem(res);
    const found = json.errors.find((e) => e.code === 'CHART_SYSTEM_OFF');
    expect(found?.pointer).toBe('/body/chart');
    expect(found?.detail).toBe(OFF_WORDS);
    expect(JSON.stringify(json)).not.toMatch(SECRET);
  }
  // The print view of a system that is off draws no picture.
  await page.goto(`/entities/${hanna.id}/chart/print?kind=human-design`);
  await expect(page.getByRole('heading', { level: 1, name: 'Hanna Hollow' })).toBeVisible();
  await expect(page.locator('main svg.scene')).toHaveCount(0);
  for (const id of all) expect(await exportsOf(diary, id)).toHaveLength(0);

  // On: the file answers, and switched off again it is refused once more.
  await diary.send('PATCH', '/api/settings/charts', { human_design: { enabled: true } });
  expect((await requestExport(diary, hanna.id, { preview: true })).status()).toBe(200);
  await diary.send('PATCH', '/api/settings/charts', { human_design: { enabled: false } });
  expect((await requestExport(diary, hanna.id)).status()).toBe(422);
  await diary.send('PATCH', '/api/settings/charts', { human_design: { enabled: true } });

  // The chart gate: under `strip` the charts do not leave (they carry the birth date), and nor do they under pseudonymize without the birth data.
  const closed = [
    {
      settings: { redaction_defaults: { clipboard: 'strip', file: 'strip' } },
      says: /never lets a chart leave/,
    },
    {
      settings: {
        redaction_defaults: { clipboard: 'none', file: 'pseudonymize' },
        redaction_options: { keep_birth_data: false, keep_locations: true, coarsen_dates: null },
      },
      says: /so the birth date and time stay in the app\. A chart carries them/,
    },
  ];
  for (const { settings, says } of closed) {
    await diary.updateSettings(settings);
    for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
      const res = await requestExport(diary, hanna.id, over);
      expect(res.status(), `${JSON.stringify(settings)} ${JSON.stringify(over)}`).toBe(409);
      const json = await problem(res);
      expect(json.code).toBe('CONSENT_REQUIRED');
      expect(json.errors.map((e) => e.code)).toContain('CHARTS_WITHHELD');
      expect(JSON.stringify(json)).not.toMatch(SECRET);
    }
    // The screen is the owner's own: the page still draws, and the dialog says why the file cannot be had (no file, no record).
    await openHd(page, hanna.id);
    await expect(fig(page).locator('[data-mark]')).toHaveCount(45);
    await charts(page).getByRole('button', { name: SAVE }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByRole('alert')).toContainText(says);
    await expect(dialog(page).getByRole('button', { name: 'Download SVG' })).toBeDisabled();
    await page.keyboard.press('Escape');
  }
  await diary.updateSettings({
    redaction_defaults: { clipboard: 'none', file: 'none' },
    redaction_options: { keep_birth_data: true, keep_locations: true, coarsen_dates: null },
  });

  // No time of birth is the provider's own refusal (never a picture from a guess); no birth at all is a refusal that names no one.
  const noTime = await requestExport(diary, dee.id, { preview: true });
  expect(noTime.status()).toBe(422);
  const noTimeJson = await problem(noTime);
  expect(noTimeJson.errors.find((e) => e.code === 'CHART_NOT_COMPUTABLE')?.detail).toBe(NEEDS_TIME);
  expect(JSON.stringify(noTimeJson)).not.toMatch(/Dee|Dateonly/);
  await openApp(page, `/entities/${dee.id}`);
  await expect(charts(page).getByRole('tab', { name: /^Human Design/ })).toHaveText(
    'Human Design (not shown)',
  );
  const none = await requestExport(diary, bea.id, { preview: true });
  expect(none.status()).toBe(422);
  const noneText = JSON.stringify(await none.json());
  expect(noneText).toContain('CHART_NOT_COMPUTABLE');
  expect(noneText).not.toMatch(/Bea|Bare/);
  for (const id of all) expect(await exportsOf(diary, id)).toHaveLength(0);
});

// =================================================================================================================================
// The print view
// =================================================================================================================================

test('the print view takes ?kind=human-design: the picture above the tables (the same 45 marks as the page), the two table twins, the fixed footer, no controls, no (i); a word of another tab or an unknown word is ignored and never echoed; white paper and a PDF; nothing is recorded', async ({
  page,
  diary,
}) => {
  test.setTimeout(300_000);
  await needSwiss(diary);
  const w = await world(diary);
  const tab = await openHd(page, w.hanna.id);
  const onPage = (await marksOf(fig(page))).map(([k]) => k);
  expect(onPage).toHaveLength(45);
  const labelled = await fig(page)
    .locator('svg.scene')
    .evaluate((el) => el.textContent?.length ?? 0);
  await tab.getByRole('radio', { name: 'Numbers and short names' }).check();
  const glyphs = await fig(page)
    .locator('svg.scene')
    .evaluate((el) => el.textContent?.length ?? 0);
  expect(glyphs, 'the page on glyphs draws less than on labelled').toBeLessThan(labelled);
  // The link on the tab is the address of the print view.
  const href = (await tab.getByRole('link', { name: PRINT }).getAttribute('href')) ?? '';
  const got = new URL(href, 'http://x');
  expect(got.pathname).toBe(`/entities/${w.hanna.id}/chart/print`);
  expect(got.searchParams.get('kind')).toBe('human-design');

  await page.goto(`/entities/${w.hanna.id}/chart/print?kind=human-design`);
  await expect(page.getByRole('heading', { level: 1, name: 'Hanna Hollow' })).toBeVisible();
  const main = page.locator('main');
  await expect(main.locator('svg.scene > title')).toHaveText(TITLE);
  await expect(main.locator('figure')).toHaveCount(1);
  expect((await marksOf(main)).map(([k]) => k)).toEqual(onPage);
  // The picture is above the tables, and the twins are there.
  expect(
    await main.locator('figure').evaluate((f) => {
      const first = f.closest('main')?.querySelector('[data-section]');
      return !!first && !!(f.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING);
    }),
    'the picture is above the tables',
  ).toBe(true);
  await expect(twinCentres(main).locator('tbody tr')).toHaveCount(9);
  await expect(twinChannels(main).locator('tbody tr')).toHaveCount(36);
  await expect(main.locator('[data-section]')).toHaveCount(5);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await expect(main.getByRole('button', { name: LEGEND })).toHaveCount(0);
  await expect(
    page.getByText(/This is a calculation, not an interpretation\./).first(),
  ).toBeVisible();
  await expect(main.locator('[data-hint]')).toHaveCount(0);
  // The print view draws the labelled detail whatever the page has chosen (no control, no memory): a page on `glyphs` prints the same picture.
  const ink = (root: Locator) =>
    root.locator('svg.scene').evaluate((el) => el.textContent?.length ?? 0);
  expect(await ink(main), 'the print view is the labelled picture').toBe(labelled);

  // Words the address does not know for this tab are ignored and never echoed (a layout of another tab, a script, a repeated word).
  for (const query of [
    'layout=counts',
    'layout=sideways',
    'density=full',
    'table=%3Cscript%3E',
    'layout=cycles&layout=ashtakavarga',
  ]) {
    await page.goto(`/entities/${w.hanna.id}/chart/print?kind=human-design&${query}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Hanna Hollow' })).toBeVisible();
    await expect(page.locator('main svg.scene > title')).toHaveText(TITLE);
    const html = await page.content();
    expect(html, query).not.toMatch(/sideways|%3Cscript|<script>alert/);
    expect((await marksOf(page.locator('main'))).length, query).toBe(45);
  }
  // The paper: white, black ink, nothing runs off the sheet; it saves as a PDF.
  await page.goto(`/entities/${w.hanna.id}/chart/print?kind=human-design`);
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
  for (const id of [w.hanna.id, w.nora.id]) expect(await exportsOf(diary, id)).toHaveLength(0);
});

// =================================================================================================================================
// A phone
// =================================================================================================================================

test('on a phone (390 px) the tab has no sideways scroll of the page as a table, as a picture, at each detail, at 2x, with the dialog open (and its Download button reachable) and in the print view', async ({
  page,
  diary,
}) => {
  test.setTimeout(300_000);
  await needSwiss(diary);
  const w = await world(diary);
  // The viewport is set directly (not `isMobile`: its layout viewport grows with the content and would hide a page that scrolls sideways).
  await page.setViewportSize({ width: 390, height: 844 });
  const withinScreen = async (el: Locator) => {
    const b = await el.boundingBox();
    return b !== null && b.x >= -1 && b.x + b.width <= 391;
  };
  await openHd(page, w.hanna.id, false);
  expect.soft(await fitsWidth(page), 'as a table').toBe(true);
  await openHd(page, w.hanna.id);
  expect.soft(await fitsWidth(page), 'with the picture').toBe(true);
  const figure = fig(page);
  expect.soft(await withinScreen(figure), 'picture').toBe(true);
  for (const name of ['Numbers and short names', 'Every detail', 'Names and numbers']) {
    await panel(page).getByRole('radio', { name }).check();
    expect.soft(await fitsWidth(page), name).toBe(true);
    expect.soft(await withinScreen(figure), name).toBe(true);
  }
  // The two table twins are two columns of short words: they stay inside the screen or inside their own region, never the page.
  for (const t of [twinCentres(panel(page)), twinChannels(panel(page))])
    await expect(t).toBeAttached();
  expect.soft(await fitsWidth(page), 'the twins').toBe(true);
  await figure.getByRole('button', { name: '2×' }).click();
  await expect(figure.locator('.stage')).toHaveClass(/z2/);
  expect.soft(await fitsWidth(page), 'at 2x').toBe(true);
  expect.soft(await withinScreen(figure), 'at 2x').toBe(true);
  await figure.getByRole('button', { name: '1×' }).click();
  const box = await openDialog(page);
  expect.soft((await box.boundingBox())?.width, 'dialog').toBeLessThanOrEqual(390);
  expect.soft(await fitsWidth(page), 'dialog').toBe(true);
  await box.getByRole('button', { name: 'Download SVG' }).scrollIntoViewIfNeeded();
  await expect(box.getByRole('button', { name: 'Download SVG' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await page.goto(`/entities/${w.hanna.id}/chart/print?kind=human-design`);
  await expect(page.locator('main svg.scene').first()).toBeAttached();
  expect.soft(await fitsWidth(page), 'print view').toBe(true);
  expect.soft(await withinScreen(page.locator('main figure').first()), 'print figure').toBe(true);
});

// =================================================================================================================================
// No hue, and the three chart styles
// =================================================================================================================================

test('no hue: the files, light and dark, English, 简体中文 and 繁體中文, at each detail, hold only the neutral tones of the style (paper, face, ink, muted, faint, line, line strong), and a defined centre and a defined channel are the same tone and width as the others (a second ring and a solid line, not a colour)', async ({
  diary,
}) => {
  test.setTimeout(300_000);
  await needSwiss(diary);
  const w = await world(diary);
  for (const theme of ['light', 'dark'] as const)
    for (const density of ['glyphs', 'labelled', 'full'])
      for (const language of ['en', 'zh-CN', 'zh-TW']) {
        const svg = await svgOf(diary, w.hanna.id, {
          theme,
          language,
          options: { density },
          text_mode: undefined,
        });
        const colours = coloursOf(svg);
        expect(colours.length, `${theme} has colours`).toBeGreaterThan(2);
        for (const colour of colours)
          expect(NEUTRAL[theme], `${theme} ${density} ${language}: ${colour}`).toContain(colour);
      }
  // A defined mark adds a ring and a solid stroke, never a colour: the channel lines of the editable file all have one tone and one width, and
  // 33 of the 36 are dashed (the three the chart lists are not).
  const live = await svgOf(diary, w.hanna.id, { options: { density: 'full' } });
  const solid = [...live.matchAll(/<line[^>]*>/g)].map((m) => m[0]);
  const dashed = solid.filter((l) => /stroke-dasharray/.test(l));
  expect(solid.length, 'the 36 channels are lines').toBeGreaterThanOrEqual(36);
  expect(dashed.length, 'the 33 channels not listed are dashed').toBeGreaterThanOrEqual(33);
  const strokeOf = (l: string) => /stroke="(#[0-9a-f]{6})"/i.exec(l)?.[1];
  const widthOf = (l: string) => /stroke-width="([^"]+)"/.exec(l)?.[1];
  const channelLines = solid.filter((l) => strokeOf(l) !== undefined && widthOf(l) !== undefined);
  expect(new Set(channelLines.map(strokeOf)).size, 'every channel line has one tone').toBe(1);
  expect(new Set(channelLines.map(widthOf)).size, 'every channel line has one width').toBe(1);
});

test('Appearance: the three chart styles of the family Calendar and cycle diagrams (default, Print, High contrast) style the picture on the page, the saved file and its record; the default is not grey and has no print footer, Print is all grey, and the tab passes axe with each in light and dark', async ({
  page,
  diary,
}) => {
  test.setTimeout(420_000);
  await needSwiss(diary);
  const w = await world(diary);
  const grey = (svg: string) => {
    const colours = coloursOf(svg);
    return {
      n: colours.length,
      all: colours.every((h) => h.slice(1, 3) === h.slice(3, 5) && h.slice(3, 5) === h.slice(5, 7)),
    };
  };
  const ink = async () => {
    await openHd(page, w.hanna.id);
    return fig(page)
      .locator('svg.scene')
      .evaluate((el) => ({
        ink: el.style.getPropertyValue('--t-ink'),
        all: el.getAttribute('style') ?? '',
      }));
  };
  const before = await svgOf(diary, w.hanna.id);
  expect(grey(before).all, 'the default is not grey').toBe(false);
  expect(before).not.toContain('chart-style-print@1.0.0');
  const defaultLook = await ink();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `default style, ${scheme}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });

  // Print, through the Settings row (the real control); the file, the page and the record follow.
  await openApp(page, '/settings#chart-appearance');
  const appearance = page.getByRole('region', { name: 'Appearance' });
  await expect(appearance).toBeVisible();
  const row = appearance.getByRole('group', { name: 'Calendar and cycle diagrams', exact: true });
  await row.scrollIntoViewIfNeeded();
  await row
    .getByRole('combobox', { name: 'Style' })
    .selectOption({ label: 'Print (black and white)' });
  await expect(
    page.getByText('Style for the Calendar and cycle diagrams: Print (black and white).'),
  ).toBeVisible();
  expect(
    (await diary.get<{ chart_styles?: Record<string, string> }>('/api/settings')).chart_styles,
  ).toEqual({
    cycles: 'chart-style-print',
  });
  const print = await svgOf(diary, w.hanna.id);
  expect(print).toContain('chart-style-print@1.0.0');
  expect(grey(print).n).toBeGreaterThan(2);
  expect(grey(print).all, 'Print is grey').toBe(true);
  expect(print).not.toBe(before);
  const printLook = await ink();
  expect(printLook.ink).toBe('light-dark(#000000, #ffffff)');
  expect(printLook.all).not.toBe(defaultLook.all);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Print style, ${scheme}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
  await rememberBlobs(page);
  await openHd(page, w.hanna.id);
  const box = await openDialog(page);
  await box.getByRole('radio', { name: /^Editable text/ }).check();
  await expect(box.getByRole('status')).toHaveText('Preview updated.');
  const file = await saved(page, 'Download SVG');
  expect(faces(file.bytes.toString('utf8')).join('\n')).toContain('style chart-style-print@1.0.0');
  expect(
    (await exportsOf(diary, w.hanna.id)).map((r) => [r.chart_ref?.view, r.chart_ref?.style]),
  ).toEqual([[KIND, 'chart-style-print@1.0.0']]);

  // High contrast: its own tag and its own tones.
  await diary.updateSettings({ chart_styles: { cycles: 'chart-style-high-contrast' } });
  const contrast = await svgOf(diary, w.hanna.id);
  expect(contrast).toContain('chart-style-high-contrast@1.0.0');
  expect(contrast).not.toBe(before);
  expect(contrast).not.toBe(print);
  const contrastLook = await ink();
  expect(contrastLook.all, 'High contrast is not the default look').not.toBe(defaultLook.all);
  expect(contrastLook.all, 'High contrast is not the Print look').not.toBe(printLook.all);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `High contrast style, ${scheme}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });

  // Back to the default: the first file again, byte for byte.
  await diary.updateSettings({ chart_styles: {} });
  expect(await svgOf(diary, w.hanna.id)).toBe(before);
});

// =================================================================================================================================
// 简体中文 and 繁體中文
// =================================================================================================================================

test("zh-CN and zh-TW: the tab, the picture, its marks and its twins are in Chinese (the figure's words convert to 繁體), a saved file draws as outlined shapes (no missing glyph) and, as live text, says the Chinese title and key, and the dialog names the kind", async ({
  page,
  diary,
}) => {
  test.setTimeout(300_000);
  await needSwiss(diary);
  const w = await world(diary);
  await diary.updateSettings({ ui_locale: 'zh-CN' });
  await openHd(page, w.hanna.id);
  const figure = fig(page);
  await expect(figure.locator('svg.scene > title')).toHaveText(TITLE_ZH);
  await expect(charts(page).getByRole('button', { name: SAVE })).toBeVisible();
  await expect(panel(page).getByRole('radio', { name: PICTURE })).toBeChecked();
  const marks = await marksOf(figure);
  expect(marks).toHaveLength(45);
  for (const [key, label] of marks) {
    expect(label, key).not.toMatch(/\{|undefined/);
    expect(label, key).toMatch(/^(中心 \d|通道 \d+-\d+)，(已定义|未定义)$/);
  }
  await expect(twinCentres(panel(page)).locator('caption')).toHaveText('中心');
  await expect(twinChannels(panel(page)).locator('caption')).toHaveText('通道');
  expect((await rowsOf(twinCentres(panel(page)))).map(([, word]) => word)).toContain('已定义');
  expect(await rowsOf(twinCentres(panel(page)))).toHaveLength(9);
  // One kind, so the dialog has no picker: the sentence of what the file shows is the Chinese one.
  const zhBox = await openDialog(page);
  await expect(zhBox).toContainText('九个中心和 36 条通道（每条通道两端的门号）');
  await page.keyboard.press('Escape');
  for (const language of ['zh-CN', 'zh-TW'])
    for (const density of ['glyphs', 'labelled', 'full']) {
      const outlined = await requestExport(diary, w.hanna.id, {
        preview: true,
        language,
        text_mode: undefined,
        options: { density },
      });
      expect(outlined.status(), `${language} ${density}`).toBe(200);
      expect(await outlined.text(), `${language} ${density}`).not.toMatch(/<text|font-family/);
    }
  const simplified = (await svgOf(diary, w.hanna.id, { language: 'zh-CN' })).replace(/\s+/g, ' ');
  const live = faces(simplified).join('\n');
  expect(live).toContain(TITLE_ZH);
  expect(live).toContain('内环：已定义的中心');
  expect(live).not.toMatch(/[A-Za-z]{4,} [A-Za-z]{4,} [A-Za-z]{4,}/);
  // The figure's words convert to 繁體: the same sentences, the characters of the other script (assert some, in the file and on the page).
  const trad = faces(await svgOf(diary, w.hanna.id, { language: 'zh-TW' })).join('\n');
  expect(trad).toContain('人類圖：中心與通道');
  expect(trad).toContain('內環：已定義的中心');
  expect(trad).toContain('虛線：未定義的通道');
  expect(trad).not.toMatch(/已定义|未定义|内环|虚线/);
  await diary.updateSettings({ ui_locale: 'zh-TW' });
  await openHd(page, w.hanna.id);
  await expect(fig(page).locator('svg.scene > title')).toHaveText('人類圖：中心與通道');
  const tw = await marksOf(fig(page));
  for (const [key, label] of tw)
    expect(label, key).toMatch(/^(中心 \d|通道 \d+-\d+)，(已定義|未定義)$/);
  await expect(twinCentres(panel(page)).locator('thead th')).toHaveText(['中心', '狀態']);
});

// =================================================================================================================================
// A chart calculated with another chart-data pack than the standard one
// =================================================================================================================================

test('a chart calculated with another Human Design chart-data pack (a copy of the standard one under another id, with a changed centre table name) is not drawn: the page says so in one calm sentence, the Save dialog greys the picture out with the same sentence and asks the server for nothing, the route and the print view agree, and the standard pack draws again when it is chosen back', async ({
  page,
  diary,
}) => {
  test.setTimeout(300_000);
  await needSwiss(diary);
  // The pack: the standard folder copied under another id (the same 36 channels and nine centres, a table name changed so that the content
  // differs). The tables themselves are not reshuffled: the pack's own tests require every channel to join two centres, so a swap could not be imported.
  const standard = join(REPO, 'packages/packs/methods/human-design-default');
  const alt = zipDir(standard, (path, text) => {
    if (path === 'method.yaml')
      return text
        .replace('id: human-design-default', 'id: human-design-alt')
        .replace('publisher: builtin\n', '');
    if (path === 'centres.yaml')
      return text.replace('name: { en: "Nine centres" }', 'name: { en: "Nine centres (copy)" }');
    return text;
  });
  const imported = await diary.importPack(alt);
  expect(imported.ok(), await imported.text()).toBe(true);
  await diary.updateSettings({ method_packs: { active: { 'human-design': 'human-design-alt' } } });
  const w = await world(diary);
  const payload = await payloadOf(diary, w.hanna.id);
  expect(payload?.pack.pack, 'the chart was calculated with the copy').toBe(
    'human-design-alt@1.0.0',
  );
  // The same facts as with the standard pack: the copy changes the name of a table, not a number.
  expect(payload?.centres).toEqual(DEFINED.centres.map((n) => `centre-${n}`));

  // The page: the tab and its tables are there; the picture is one sentence (never a half picture), with no mark, no Detail and no twin.
  const tab = await openHd(page, w.hanna.id, false);
  await expect(tab.locator('[data-section]')).toHaveCount(5);
  await expect(tab.getByRole('link', { name: PRINT })).toBeVisible();
  await tab.getByRole('radio', { name: PICTURE }).check();
  await expect(tab.getByText(STANDARD_ONLY)).toBeVisible();
  await expect(tab.locator('figure, svg.scene, [data-mark], table[data-table]')).toHaveCount(0);
  await expect(tab.getByRole('group', { name: 'Detail' })).toHaveCount(0);
  await expect(tab.getByText('This chart cannot be calculated.')).toHaveCount(0);
  expect(await serious(page), 'the sentence, light').toEqual([]);
  await page.emulateMedia({ colorScheme: 'dark' });
  await animationsDone(page);
  expect(await serious(page), 'the sentence, dark').toEqual([]);
  await page.emulateMedia({ colorScheme: 'light' });

  // The Save dialog: the picture is the one choice and it is greyed out with the sentence; nothing is asked of the server, there is no
  // "what this file shows" and nothing can be downloaded.
  const answers = recordExportAnswers(page);
  await charts(page).getByRole('button', { name: SAVE }).click();
  const box = dialog(page);
  await expect(box).toBeVisible();
  const radio = box.getByRole('radio', { name: DIALOG_NAME });
  await expect(radio).toBeDisabled();
  await expect(radio).not.toBeChecked();
  await expect(box).toContainText(STANDARD_ONLY);
  await expect(box.getByRole('heading', { name: 'What this file shows' })).toHaveCount(0);
  await expect(box.getByRole('button', { name: 'Download SVG' })).toBeDisabled();
  await expect(box.locator('img')).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(answers, 'the dialog asked the server for no picture').toHaveLength(0);
  expect(await serious(page), 'the dialog, light').toEqual([]);
  await page.keyboard.press('Escape');

  // The route refuses it as it refuses a payload that lacks what the picture needs, with the builder's own sentence (the owner's answer of
  // 2026-12-02; the stock "cannot be calculated" was untrue here), and nothing is written. The print view says the same sentence as the page.
  for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
    const res = await requestExport(diary, w.hanna.id, over);
    expect(res.status(), JSON.stringify(over)).toBe(422);
    const json = await problem(res);
    const found = json.errors.find((e) => e.code === 'CHART_NOT_COMPUTABLE');
    expect(found?.pointer).toBe('/body/chart');
    expect(found?.detail).toBe(STANDARD_ONLY);
    expect(JSON.stringify(json)).not.toMatch(SECRET);
  }
  expect(await exportsOf(diary, w.hanna.id)).toHaveLength(0);
  await page.goto(`/entities/${w.hanna.id}/chart/print?kind=human-design`);
  await expect(page.getByRole('heading', { level: 1, name: 'Hanna Hollow' })).toBeVisible();
  await expect(page.locator('main')).toContainText(STANDARD_ONLY);
  await expect(page.locator('main svg.scene')).toHaveCount(0);
  await expect(page.locator('main [data-section]')).toHaveCount(5);

  // Chosen back: the standard pack draws the picture again, for the same person, and the file is made.
  await diary.updateSettings({ method_packs: { active: {} } });
  expect((await payloadOf(diary, w.hanna.id))?.pack.pack).toMatch(/^human-design-default@/);
  await openHd(page, w.hanna.id);
  await expect(fig(page).locator('[data-mark]')).toHaveCount(45);
  await expect(panel(page).getByText(STANDARD_ONLY)).toHaveCount(0);
  expect((await requestExport(diary, w.hanna.id, { preview: true })).status()).toBe(200);
  const again = await charts(page)
    .getByRole('button', { name: SAVE })
    .click()
    .then(() => dialog(page));
  await expect(again.getByRole('button', { name: 'Download SVG' })).toBeEnabled();
  await expect(again).not.toContainText(STANDARD_ONLY);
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
  test(`the tab (as a table, as a picture idle and pinned on a centre and on a channel, at each detail, the dialog open with the SVG and the PNG, the print view, a time that is not known) passes axe (${locale}, ${scheme})`, async ({
    page,
    diary,
  }) => {
    test.setTimeout(420_000);
    await needSwiss(diary);
    const w = await world(diary);
    await diary.updateSettings({ ui_locale: locale, beginner_mode: true });
    await page.emulateMedia({ colorScheme: scheme });
    await openHd(page, w.hanna.id, false);
    expect.soft(await serious(page), `table (${locale}, ${scheme})`).toEqual([]);
    await openHd(page, w.hanna.id);
    const figure = fig(page);
    expect.soft(await serious(page), `picture idle (${locale}, ${scheme})`).toEqual([]);
    for (const key of ['hd.centre.1', 'hd.channel.11-56']) {
      await figure.locator(`[data-mark="${key}"]`).focus();
      await page.keyboard.press('Enter');
      await expect(figure.locator(`[data-mark="${key}"]`)).toHaveAttribute('aria-pressed', 'true');
      await expect(figure.locator('[data-hint]')).toHaveCount(1);
      expect.soft(await serious(page), `${key} pinned (${locale}, ${scheme})`).toEqual([]);
      await page.keyboard.press('Escape');
    }
    await figure.getByRole('button', { name: LEGEND }).click();
    expect.soft(await serious(page), `legend open (${locale}, ${scheme})`).toEqual([]);
    await page.keyboard.press('Escape');
    for (const radio of await panel(page)
      .getByRole('group', { name: /^(Detail|详细程度)$/ })
      .getByRole('radio')
      .all()) {
      await radio.check();
      expect.soft(await serious(page), `a detail (${locale}, ${scheme})`).toEqual([]);
    }
    const box = await openDialog(page);
    await still(box);
    expect.soft(await serious(page), `dialog (${locale}, ${scheme})`).toEqual([]);
    await box.getByRole('radio', { name: 'PNG' }).check();
    await decoded(page);
    await still(box);
    expect.soft(await serious(page), `dialog PNG (${locale}, ${scheme})`).toEqual([]);
    await page.keyboard.press('Escape');
    await page.goto(`/entities/${w.hanna.id}/chart/print?kind=human-design`);
    await expect(page.locator('main svg.scene').first()).toBeAttached();
    expect.soft(await serious(page), `print (${locale}, ${scheme})`).toEqual([]);
    // The typed state of a date alone (no time of birth).
    await openApp(page, `/entities/${w.dee.id}`);
    await charts(page).getByRole('tab', { name: HD_TAB }).click();
    await expect(panel(page).getByRole('note')).toBeVisible();
    expect.soft(await serious(page), `not shown (${locale}, ${scheme})`).toEqual([]);
  });
}
