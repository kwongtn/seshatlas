// MM.4b (SPEC §12.4, contract 5.9 item 9 and 6.3) in the browser: the three extra blocks of the Western tab (the Arabic lots, the aspect
// patterns, the declination parallels; no fixed stars) are OPTIONS of the Western chart, off unless the person sets them, so with all
// three off the tab and the API are the old chart. Each switches on through `PATCH /api/settings/charts` and through the Charts form
// (and the form's null removes it again); the lot set and the day-or-night rule exist only while the lots are on and change the lots;
// a pattern, the not-searched line for the yod, and a parallel with its out-of-bounds mark are the pinned fixtures; the copy goes
// through the chart gate and, for the lots, through the place gate; a birth with no place says why the lots are missing and leaves the
// rest unchanged; the form, the tab on a phone and axe are checked. Nothing here interprets a chart (P2).
//
// Expected values. Lots: `docs/handoffs/mm-4b-status.md` section 5 (LA: 2000-01-01 12:00 UT at Greenwich, Placidus, tropical, day chart:
// Fortune 327.22, Spirit 81.31; LB: 00:00 UT, night chart: Fortune 249.59 reversed and 124.46 for Ptolemy and Lilly; LD: 16:45 UT in
// Whole Sign, where the two day-or-night rules disagree: Fortune 55.64 by day, 165.38 by night), to 0.02 degree (the server runs the
// bundled Swiss files, the status file's Swiss values differ by a hundredth). Parallels: the 2026-11-24 12:00 UT fixture of the same
// section (the set of pairs and their kinds exactly, each declination and orb to 0.01; the three pairs within 0.0004 of a rounding edge
// are only held to the same 0.01). Patterns: no unit test pins a real birth, so the two births here are COMPUTED ONLY (this build, on
// the bundled files) and every pattern is checked against the longitudes the page itself prints (the aspect, the orb and the limit).
//
// MM.4b fixed stars (ADR-0124), the tests at the end of this file: the fourth block (`fixed_stars`, with `star_set` royal or behenian) is
// an option like the other three. Off by default; on, the Western tab lists each body in conjunction with a star of the set (star, body,
// difference and orb; positions and orbs only); off again, the payload and the text are the old ones byte for byte. The star file ships
// with the server, so the unavailable states (no file, no star function, a sidereal zodiac) are NOT forced here: the server tests hold
// them. Expected values: the birth KL_BIRTH (2000-08-16 04:00 +08:00, Kuala Lumpur) has one body in the orb of each royal star. Every
// longitude and difference is COMPUTED ONLY (this build: the bundled `sefstars.txt` and the Swiss planet files), NOT a published value;
// each row is also checked against the longitudes the page itself prints (the difference, the shorter way round, and the orb limit).
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { birthCharts, deg, ephemeris, HOUSES_SKIP, rows, westernTab } from '../harness/m61.js';
import { animationsDone } from '../harness/ui.js';

const FOOTER =
  /Computed by [^\n]*\bwestern-astrology v1\. This is a calculation, not an interpretation\./;
const SAVED = 'Chart settings saved. Charts are recalculated when you open them.';
const AS_OF = '2026-11-25';
const SIGNS = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
];
const KEYS = ['lots', 'lot_set', 'sect_rule', 'patterns', 'parallels'] as const;
const BLOCKS = ['lots', 'patterns', 'parallels'] as const;
type BlockKey = (typeof BLOCKS)[number];
/** The names of the three switches (and the headings of the blocks) in the Charts form and on the tab. */
const NAME = {
  lots: 'Arabic lots',
  patterns: 'Aspect patterns',
  parallels: 'Declination parallels',
};
const NO_PLACE_SENTENCE =
  'The lots need the birth place (latitude and longitude) and the time of birth, because every lot is counted from the Ascendant. Add the place to see them.';

const GREENWICH = { name: 'Greenwich', lat: 51.4779, lon: -0.0015 };
const at = (datetime: string) =>
  ({ calendar: 'solar', datetime, tz: 'UTC', time_known: 'exact', location: GREENWICH }) as const;
/** LA: day chart (the Sun in house 10). LB: night chart (house 4). LD: Whole Sign splits the two day-or-night rules. */
const LA = at('2000-01-01T12:00:00+00:00');
const LB = at('2000-01-01T00:00:00+00:00');
const LD = at('2000-01-01T16:45:00+00:00');
/** 2026-11-24 12:00 UT: the Swiss fixture of the parallels (the Moon and Pluto out of bounds, five pairs). */
const P26 = at('2026-11-24T12:00:00+00:00');
/** 1991-03-12 12:00 UT: two yods (the quincunx is a minor aspect, so they are found only while minor aspects are on). */
const YOD = at('1991-03-12T12:00:00+00:00');

const near = (actual: number, expected: number, tol = 0.02) =>
  expect(Math.abs(actual - expected), `${actual} vs ${expected}`).toBeLessThanOrEqual(tol);

// ---- the API ----
interface Lot {
  lot: string;
  plus: string;
  add: string;
  subtract: string;
  longitude: number;
  house: number;
}
interface LotsBlock {
  status: string;
  reason?: string;
  lot_set?: string;
  sect?: { rule: string; chart: string };
  lots?: Lot[];
}
interface Found {
  pattern: string;
  bodies: string[];
  sign?: string;
  aspects: { a: string; b: string; aspect: string; orb: number }[];
}
interface PatternsBlock {
  status: string;
  found?: Found[];
  not_searched?: { pattern: string; aspects: string[] }[];
}
interface ParallelsBlock {
  status: string;
  orb?: number;
  obliquity?: number;
  declinations?: { body: string; declination: number; out_of_bounds: boolean }[];
  pairs?: { a: string; b: string; kind: string; orb: number }[];
}
interface Place {
  body: string;
  longitude: number;
}
interface WestPayload {
  options: { orbs: Record<string, number> };
  labels: Record<string, unknown>;
  natal: {
    bodies: Place[];
    angles: Place[];
    houses?: { cusps: { house: number; longitude: number }[] };
    lots?: LotsBlock;
    patterns?: PatternsBlock;
    parallels?: ParallelsBlock;
  } | null;
}
interface ChartRow {
  provider_id: string;
  status: string;
  payload: WestPayload | null;
  rendered_text?: { en: string };
}
const apiW = async (diary: Diary, id: string) =>
  (
    await diary.get<{ charts: ChartRow[] }>(`/api/entities/${id}/charts?as_of=${AS_OF}`)
  ).charts.find((c) => c.provider_id === 'western-astrology');
const natalOf = async (diary: Diary, id: string) => {
  const natal = (await apiW(diary, id))?.payload?.natal;
  if (!natal) throw new Error('no natal chart');
  return natal;
};
const detail = (diary: Diary, id: string) =>
  diary.get<{ left_system: { exports: unknown[] } }>(`/api/entities/${id}`);
const settingsW = async (diary: Diary) =>
  (await diary.get<{ western: Record<string, unknown> }>('/api/settings/charts')).western;
/** Sets (or, with null, clears) keys of the `western` group, through the real settings route. */
const west = (diary: Diary, body: Record<string, unknown>) =>
  diary.send('PATCH', '/api/settings/charts', { western: body });
const clearAll = (diary: Diary) => west(diary, Object.fromEntries(KEYS.map((k) => [k, null])));

/** The old chart: no key of a block anywhere (settings, payload, labels, options, text). */
async function expectOld(diary: Diary, id: string) {
  const w = await settingsW(diary);
  for (const k of KEYS) expect(w, `settings: ${k}`).not.toHaveProperty(k);
  const row = await apiW(diary, id);
  const natal = row?.payload?.natal;
  expect(natal).toBeTruthy();
  for (const k of BLOCKS) expect(natal, `natal.${k}`).not.toHaveProperty(k);
  const json = JSON.stringify(row?.payload);
  for (const k of ['"lots"', '"patterns"', '"parallels"', '"lot_set"', '"sect_rule"'])
    expect(json, `payload ${k}`).not.toContain(k);
  const text = row?.rendered_text?.en ?? '';
  for (const h of ['### Lots', '### Aspect patterns', '### Declination parallels'])
    expect(text, h).not.toContain(h);
}

// ---- the page ----
const settingsForm = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });
const save = (page: Page) => settingsForm(page).getByRole('button', { name: 'Save: Charts' });
const sw = (page: Page, block: BlockKey) =>
  settingsForm(page).getByRole('switch', { name: NAME[block] });
const lotSetSelect = (page: Page) => settingsForm(page).getByRole('combobox', { name: 'Lot set' });
const sectSelect = (page: Page) =>
  settingsForm(page).getByRole('combobox', { name: 'Day or night rule' });
const blockOf = (tab: Locator, k: BlockKey) => tab.locator(`[data-block="${k}"]`);
const OPTION_UNSET = 'Not set (the pack’s default)';

/** Opens the Western tab of a person; a missing place is fine (the typed state is the point of its test). */
const tabOf = (page: Page, id: string) => westernTab(page, id);

async function saved(page: Page) {
  await save(page).click();
  await expect(page.getByText(SAVED)).toBeVisible();
}
/** Opens Settings > Charts once the Western group (and the pack data its selects read) is there. */
async function openForm(page: Page) {
  await openApp(page, '/settings#charts');
  await expect(sw(page, 'lots')).toBeVisible();
}

/** The `[name, sign, degree, house...]` rows of the printed natal planets as `name -> longitude`. */
async function printedLongitudes(tab: Locator) {
  const out: Record<string, number> = {};
  for (const r of await rows(tab.getByRole('table', { name: 'Natal planets' })))
    out[r[0] ?? ''] = SIGNS.indexOf(r[1] ?? '') * 30 + deg(r[2]);
  return out;
}
const separation = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};
const ANGLE: Record<string, number> = {
  conjunction: 0,
  sextile: 60,
  square: 90,
  trine: 120,
  quincunx: 150,
  opposition: 180,
};
/**
 * One text of the aspects of a pattern ("Moon opposition Saturn 2.92°; ...") against the longitudes the page prints: each aspect is
 * really that far from exact (to the rounding of two printed numbers) and within the orb of the preset.
 */
function checkAspects(cell: string, lons: Record<string, number>, orbs: Record<string, number>) {
  const parts = cell.split('; ');
  expect(parts.length).toBeGreaterThan(0);
  for (const part of parts) {
    const m =
      /^(.+?) (conjunction|sextile|square|trine|quincunx|opposition) (.+?) (\d+\.\d\d)°$/i.exec(
        part,
      );
    expect(m, part).toBeTruthy();
    const [, a, name, b, orb] = m as unknown as [string, string, string, string, string];
    const aspect = name.toLowerCase(); // the page capitalises an aspect's name (a label of the pack)
    const la = lons[a];
    const lb = lons[b];
    expect(la, `${a} is printed in the planets table`).toBeDefined();
    expect(lb, `${b} is printed in the planets table`).toBeDefined();
    near(
      Math.abs(separation(la as number, lb as number) - (ANGLE[aspect] as number)),
      Number(orb),
      0.03,
    );
    expect(Number(orb), `${part} within the orb of the preset`).toBeLessThanOrEqual(
      orbs[aspect] as number,
    );
  }
}

/** The house a longitude falls in, from the cusps the API gives (Placidus: the cusps in order, wrapping). */
function houseOf(lon: number, cusps: { house: number; longitude: number }[]) {
  for (let i = 0; i < 12; i++) {
    const start = (cusps[i] as { longitude: number }).longitude;
    const end = (cusps[(i + 1) % 12] as { longitude: number }).longitude;
    if ((lon - start + 360) % 360 < (end - start + 360) % 360) return i + 1;
  }
  throw new Error('no house');
}
/** The longitude of a printed lot row `[name, formula, sign, degree, house]`. */
const lotLon = (r: string[]) => SIGNS.indexOf(r[2] ?? '') * 30 + deg(r[3]);
const lotsTable = (tab: Locator) =>
  blockOf(tab, 'lots').getByRole('table', { name: 'Where each lot falls' });

// ---- the copy ----
/** "Copy as Markdown" on the open Western tab, through the dialog; returns what the clipboard holds. */
async function copyText(page: Page): Promise<string> {
  const c = birthCharts(page);
  await c.getByRole('combobox', { name: 'Language of the copied text' }).selectOption('en');
  await c.getByRole('button', { name: 'Copy as Markdown' }).click();
  await page
    .getByRole('dialog', { name: 'Copy this chart as text?' })
    .getByRole('button', { name: 'Copy', exact: true })
    .click();
  await expect(page.getByText('Copied as Markdown.').first()).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}
/** The redaction settings of one run: the clipboard and file profile, the birth data kept, the places kept or not. */
async function redaction(
  diary: Diary,
  profile: string,
  keepBirth: boolean,
  keepLocations: boolean,
) {
  const cur = await diary.get<{ redaction_options: Record<string, unknown> }>('/api/settings');
  await diary.updateSettings({
    redaction_defaults: { clipboard: profile, file: profile },
    redaction_options: {
      ...cur.redaction_options,
      keep_birth_data: keepBirth,
      keep_locations: keepLocations,
      coarsen_dates: null,
    },
  });
}
const copyRaw = (diary: Diary, id: string) =>
  diary.raw('POST', `/api/entities/${id}/charts/copy`, {
    provider_id: 'western-astrology',
    language: 'en',
  });

// ======================================================================================================================

test('off by default: no switch is on, the tab shows no block, and the settings, the payload and the text have no key of one', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Lotte Lots', { birth: LA });
  await expectOld(diary, born.id);
  const natal = await natalOf(diary, born.id);
  expect(natal.houses, 'the old chart has its houses').toBeTruthy();

  const tab = await tabOf(page, born.id);
  await expect(tab.getByRole('table', { name: 'Houses (Placidus)' })).toBeVisible();
  await expect(tab.locator('[data-block]')).toHaveCount(0);
  for (const h of Object.values(NAME))
    await expect(tab.getByRole('heading', { name: h })).toHaveCount(0);
  await expect(tab).not.toContainText('Lot of Fortune');
  await expect(tab).not.toContainText('Out of bounds');

  // The form agrees: three switches that are off, and no select of a lot set or a rule while the lots are off.
  await openForm(page);
  for (const k of BLOCKS) await expect(sw(page, k)).not.toBeChecked();
  await expect(lotSetSelect(page)).toHaveCount(0);
  await expect(sectSelect(page)).toHaveCount(0);
});

test('lots: the table, the formulas, the day chart, the sect rule and the "Rests on" line match the fixture and the arithmetic of the page', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Lotte Lots', { birth: LA });
  await west(diary, { lots: true });

  const tab = await tabOf(page, born.id);
  const lots = blockOf(tab, 'lots');
  await expect(lots).toBeVisible();
  await expect(lots.getByRole('heading', { name: 'Arabic lots' })).toBeVisible();
  await expect(blockOf(tab, 'patterns')).toHaveCount(0);
  await expect(blockOf(tab, 'parallels')).toHaveCount(0);
  await expect(lots).toContainText('Lot set: Reversed at night (Firmicus, Valens)');
  await expect(lots).toContainText('Day or night: day (rule: Sun in houses 7 to 12)');
  await expect(lots).toContainText(/Rests on: Lots: Firmicus Maternus, Mathesis/);

  const r = await rows(lotsTable(tab));
  expect(r.map((x) => x.slice(0, 3))).toEqual([
    ['Lot of Fortune', 'Ascendant + Moon - Sun', 'Aquarius'],
    ['Lot of Spirit', 'Ascendant + Sun - Moon', 'Gemini'],
  ]);
  near(lotLon(r[0] as string[]), 327.22); // the status file's LA fixture
  near(lotLon(r[1] as string[]), 81.31);

  // The arithmetic from the page's own numbers (Asc + Moon - Sun by day; the Asc and the Sun and Moon of the API), and the house
  // from the cusps: nothing here reads the lots' own payload except to compare it with the page.
  const natal = await natalOf(diary, born.id);
  const lon = (list: Place[], id: string) => (list.find((p) => p.body === id) as Place).longitude;
  const asc = lon(natal.angles, 'asc');
  const sun = lon(natal.bodies, 'sun');
  const moon = lon(natal.bodies, 'moon');
  near(lotLon(r[0] as string[]), (asc + moon - sun + 720) % 360);
  near(lotLon(r[1] as string[]), (asc + sun - moon + 720) % 360);
  const cusps = natal.houses?.cusps ?? [];
  expect(r.map((x) => Number(x[4]))).toEqual(r.map((x) => houseOf(lotLon(x), cusps)));
  expect(natal.lots).toMatchObject({
    status: 'ok',
    lot_set: 'reversed',
    sect: { rule: 'sun-house', chart: 'day' },
  });
  expect(natal.lots?.lots?.map((l) => l.lot)).toEqual(['fortune', 'spirit']);
  expect(natal.patterns).toBeUndefined();
  expect(natal.parallels).toBeUndefined();
});

test('each block switches on through the settings route and off again with null; the section and its table come and go', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Lotte Lots', { birth: LA });
  const TABLE: Record<BlockKey, string> = {
    lots: 'Where each lot falls',
    patterns: 'Patterns found',
    parallels: 'Declinations',
  };
  for (const k of BLOCKS) {
    await west(diary, { [k]: true });
    expect((await settingsW(diary))[k]).toBe(true);
    const natal = await natalOf(diary, born.id);
    expect(natal[k]?.status, `${k} in the API`).toBe('ok');
    for (const other of BLOCKS.filter((o) => o !== k)) expect(natal).not.toHaveProperty(other);
    const tab = await tabOf(page, born.id);
    await expect(tab.locator('[data-block]')).toHaveCount(1);
    await expect(blockOf(tab, k).getByRole('heading', { name: NAME[k] })).toBeVisible();
    await expect(blockOf(tab, k).getByRole('table', { name: TABLE[k] })).toBeVisible();

    await west(diary, { [k]: null });
    await expectOld(diary, born.id);
    await tabOf(page, born.id);
    await expect(birthCharts(page).locator('[data-block]')).toHaveCount(0);
  }
});

test('each block switches on and off in Settings > Charts (the form sends null for off); the lot set and the rule go with the lots', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Lotte Lots', { birth: LA });

  for (const k of BLOCKS) {
    await openForm(page);
    await expect(sw(page, k)).not.toBeChecked();
    await sw(page, k).click();
    await expect(sw(page, k)).toBeChecked();
    await saved(page);
    expect((await settingsW(diary))[k]).toBe(true);
    expect((await natalOf(diary, born.id))[k]?.status).toBe('ok');
    const tab = await tabOf(page, born.id);
    await expect(blockOf(tab, k)).toBeVisible();
    await expect(blockOf(tab, k).getByRole('table').first()).toBeVisible();

    await openForm(page);
    await expect(sw(page, k)).toBeChecked();
    await sw(page, k).click();
    await expect(sw(page, k)).not.toBeChecked();
    // Off sends null (not false), so the key is cleared and the cache key of the old chart is what it was.
    const sent = page.waitForRequest(
      (r) => r.method() === 'PATCH' && r.url().endsWith('/api/settings/charts'),
    );
    await saved(page);
    expect((await sent).postDataJSON().western[k]).toBeNull();
    await expectOld(diary, born.id);
    await tabOf(page, born.id);
    await expect(birthCharts(page).locator('[data-block]')).toHaveCount(0);
  }

  // A lot set chosen and then the lots switched off: both keys go with the switch, never one left behind.
  await west(diary, { lots: true, lot_set: 'ptolemy-lilly', sect_rule: 'sun-horizon' });
  await openForm(page);
  await expect(lotSetSelect(page)).toHaveValue('ptolemy-lilly');
  await expect(sectSelect(page)).toHaveValue('sun-horizon');
  await sw(page, 'lots').click();
  await expect(lotSetSelect(page)).toHaveCount(0);
  await expect(sectSelect(page)).toHaveCount(0);
  await saved(page);
  await expectOld(diary, born.id);
});

test('the lot set and the day-or-night rule exist only while the lots are on; the second lot set changes the Fortune of a night chart, and the first option returns to the default', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const night = await person(diary, 'Nico Night', { birth: LB });
  await west(diary, { lots: true });

  // Reversed at night (the default set): Fortune is counted from the Sun to the Moon, so its formula reads Asc + Sun - Moon.
  let tab = await tabOf(page, night.id);
  await expect(blockOf(tab, 'lots')).toContainText(
    'Day or night: night (rule: Sun in houses 7 to 12)',
  );
  let r = await rows(lotsTable(tab));
  expect(r.map((x) => x.slice(0, 3))).toEqual([
    ['Lot of Fortune', 'Ascendant + Sun - Moon', 'Sagittarius'],
    ['Lot of Spirit', 'Ascendant + Moon - Sun', 'Leo'],
  ]);
  near(lotLon(r[0] as string[]), 249.59);
  near(lotLon(r[1] as string[]), 124.46);

  // The form: the two selects appear with the switch (and only then), each with the unset option first.
  await west(diary, { lots: null });
  await openForm(page);
  await expect(lotSetSelect(page)).toHaveCount(0);
  await expect(sectSelect(page)).toHaveCount(0);
  await sw(page, 'lots').click();
  await expect(lotSetSelect(page)).toBeVisible();
  await expect(sectSelect(page)).toBeVisible();
  await expect(lotSetSelect(page).locator('option')).toHaveText([
    OPTION_UNSET,
    'Reversed at night (Firmicus, Valens)',
    'Ptolemy and Lilly',
  ]);
  await expect(sectSelect(page).locator('option')).toHaveText([
    OPTION_UNSET,
    'Sun in houses 7 to 12',
    'Sun above the horizon (Ascendant test)',
  ]);
  await expect(lotSetSelect(page)).toHaveValue('');
  await sw(page, 'lots').click(); // off: they go again, unsaved
  await expect(lotSetSelect(page)).toHaveCount(0);
  await expect(sectSelect(page)).toHaveCount(0);
  await sw(page, 'lots').click();

  // The second set (Ptolemy and Lilly: the same arcs by night and by day) moves Fortune to 124.46 and drops Spirit.
  await lotSetSelect(page).selectOption({ label: 'Ptolemy and Lilly' });
  await saved(page);
  expect(await settingsW(diary)).toMatchObject({ lots: true, lot_set: 'ptolemy-lilly' });
  expect(await settingsW(diary)).not.toHaveProperty('sect_rule');
  tab = await tabOf(page, night.id);
  await expect(blockOf(tab, 'lots')).toContainText('Lot set: Ptolemy and Lilly');
  await expect(blockOf(tab, 'lots')).toContainText('Day or night: night');
  r = await rows(lotsTable(tab));
  expect(r.map((x) => x.slice(0, 3))).toEqual([
    ['Lot of Fortune (same formula by day and night)', 'Ascendant + Moon - Sun', 'Leo'],
  ]);
  near(lotLon(r[0] as string[]), 124.46);
  await expect(tab).not.toContainText('Lot of Spirit');
  expect((await natalOf(diary, night.id)).lots).toMatchObject({
    lot_set: 'ptolemy-lilly',
    lots: [{ lot: 'fortune-fixed' }],
  });

  // The first option, "Not set (the pack's default)", returns to the default: the key is gone and the reversed lots are back.
  await openForm(page);
  await expect(lotSetSelect(page)).toHaveValue('ptolemy-lilly');
  await lotSetSelect(page).selectOption({ label: OPTION_UNSET });
  await saved(page);
  expect(await settingsW(diary)).toMatchObject({ lots: true });
  expect(await settingsW(diary)).not.toHaveProperty('lot_set');
  tab = await tabOf(page, night.id);
  await expect(blockOf(tab, 'lots')).toContainText('Lot set: Reversed at night (Firmicus, Valens)');
  r = await rows(lotsTable(tab));
  near(lotLon(r[0] as string[]), 249.59);
  expect(r).toHaveLength(2);
});

test('the day-or-night rule changes the lots when it changes the chart (Whole Sign at 16:45 UT: day by the Sun in house 7, night by the Ascendant test)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Dora Dusk', { birth: LD });
  await west(diary, { lots: true, house_system: 'whole-sign' });

  let tab = await tabOf(page, born.id);
  await expect(blockOf(tab, 'lots')).toContainText(
    'Day or night: day (rule: Sun in houses 7 to 12)',
  );
  let r = await rows(lotsTable(tab));
  expect(r[0]?.slice(0, 2)).toEqual(['Lot of Fortune', 'Ascendant + Moon - Sun']);
  near(lotLon(r[0] as string[]), 55.64); // Taurus 25.64, the LD fixture by day

  await openForm(page);
  await expect(sectSelect(page)).toHaveValue('');
  await sectSelect(page).selectOption({ label: 'Sun above the horizon (Ascendant test)' });
  await saved(page);
  expect(await settingsW(diary)).toMatchObject({ sect_rule: 'sun-horizon' });
  tab = await tabOf(page, born.id);
  await expect(blockOf(tab, 'lots')).toContainText(
    'Day or night: night (rule: Sun above the horizon (Ascendant test))',
  );
  r = await rows(lotsTable(tab));
  expect(r[0]?.slice(0, 2)).toEqual(['Lot of Fortune', 'Ascendant + Sun - Moon']);
  near(lotLon(r[0] as string[]), 165.38); // Virgo 15.38, the LD fixture by night: 109.7 degrees away
});

test('patterns: a T-square and a stellium with their members and aspects (checked against the printed longitudes), and the yod is said to be not searched while minor aspects are off', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const born = await person(diary, 'Pia Pattern', { birth: LA });
  const yod = await person(diary, 'Yoko Yod', { birth: YOD });
  await west(diary, { patterns: true });

  let tab = await tabOf(page, born.id);
  const block = blockOf(tab, 'patterns');
  await expect(block.getByRole('heading', { name: 'Aspect patterns' })).toBeVisible();
  const orbs = (await apiW(diary, born.id))?.payload?.options.orbs as Record<string, number>;
  const found = await rows(block.getByRole('table', { name: 'Patterns found' }));
  expect(found.map((x) => x.slice(0, 2))).toEqual([
    ['T-square', 'Moon, Saturn, Uranus'],
    ['stellium', 'Mars, Uranus, Neptune'],
  ]);
  const lons = await printedLongitudes(tab);
  checkAspects(found[0]?.[2] as string, lons, orbs);
  expect((found[0]?.[2] ?? '').split('; ')).toHaveLength(3);
  // The stellium is by sign: all three are printed in Aquarius in the planets table.
  expect(found[1]?.[2]).toBe('All in Aquarius');
  for (const b of ['Mars', 'Uranus', 'Neptune'])
    expect(Math.floor((lons[b] as number) / 30)).toBe(10);
  // The API says the same, and the page shows the pack's "Rests on" line.
  expect((await natalOf(diary, born.id)).patterns).toMatchObject({
    status: 'ok',
    found: [
      { pattern: 't-square', bodies: ['moon', 'saturn', 'uranus'] },
      { pattern: 'stellium', bodies: ['mars', 'uranus', 'neptune'], sign: 'aquarius' },
    ],
    not_searched: [{ pattern: 'yod', aspects: ['quincunx'] }],
  });
  await expect(block).toContainText(/Rests on: These are this pack's definitions/);
  // Minor aspects are off (the default): the yod was not looked for, and the page says so in words.
  await expect(block.getByText('Not searched', { exact: true })).toBeVisible();
  // (the page capitalises the aspect inside the sentence, "Quincunx": the sentence is matched without regard to case)
  await expect(block).toContainText(
    /yod: the aspect quincunx is not in use, so it was not searched for\./i,
  );

  // A person with two yods: with minor aspects off none is shown, only the line; with them on the yods are listed and the line goes.
  tab = await tabOf(page, yod.id);
  await expect(blockOf(tab, 'patterns')).toContainText(/yod: the aspect quincunx is not in use/i);
  expect(
    (await rows(blockOf(tab, 'patterns').getByRole('table', { name: 'Patterns found' }))).map(
      (x) => x[0],
    ),
  ).not.toContain('yod');
  await west(diary, { minor_aspects: true });
  tab = await tabOf(page, yod.id);
  const yodBlock = blockOf(tab, 'patterns');
  await expect(yodBlock.getByText('Not searched', { exact: true })).toHaveCount(0);
  const yods = await rows(yodBlock.getByRole('table', { name: 'Patterns found' }));
  const first = yods.find((x) => x[0] === 'yod' && x[1] === 'Venus, Mars, Pluto');
  expect(first, 'the yod of Venus, Mars and Pluto').toBeTruthy();
  const yLons = await printedLongitudes(tab);
  const yOrbs = (await apiW(diary, yod.id))?.payload?.options.orbs as Record<string, number>;
  expect(first?.[2]).toMatch(/sextile/i);
  expect(first?.[2]).toMatch(/quincunx/i);
  for (const y of yods.filter((x) => x[0] === 'yod')) checkAspects(y[2] as string, yLons, yOrbs);
  expect((await natalOf(diary, yod.id)).patterns?.not_searched).toEqual([]);
});

test('parallels: the declinations with the Moon and Pluto out of bounds (the Sun is not tested), and the parallel and contraparallel pairs with their orbs', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const born = await person(diary, 'Para Lell', { birth: P26 });
  await west(diary, { parallels: true });

  const tab = await tabOf(page, born.id);
  const block = blockOf(tab, 'parallels');
  await expect(block.getByRole('heading', { name: 'Declination parallels' })).toBeVisible();
  await expect(block).toContainText('Orb for a parallel or a contraparallel: 1.00°');
  await expect(block).toContainText('Mean obliquity of the ecliptic on the day of birth: 23.4358°');
  await expect(block).toContainText(
    'Out of bounds means that the declination is larger than the mean obliquity above. The Sun is not tested.',
  );
  await expect(block).toContainText(
    /Rests on: The orb of 1 degree rests on secondary sources only/,
  );

  // The declinations: the status file's 2026-11-24 12:00 UT Swiss fixture, to 0.01 degree.
  const FIXTURE: Record<string, number> = {
    Sun: -20.6011,
    Moon: 25.1217,
    Mercury: -13.7161,
    Venus: -9.2205,
    Mars: 13.6861,
    Jupiter: 13.4208,
    Saturn: 0.8419,
    Uranus: 20.7497,
    Neptune: -0.6073,
    Pluto: -23.5236,
  };
  const decl = await rows(block.getByRole('table', { name: 'Declinations' }));
  expect(decl.map((x) => x[0])).toEqual(Object.keys(FIXTURE));
  for (const [name, value, oob] of decl) {
    near(deg(value), FIXTURE[name as string] as number, 0.011);
    expect(oob, `${name} out of bounds`).toBe(name === 'Moon' || name === 'Pluto' ? 'Yes' : '');
  }
  expect(decl.find((x) => x[0] === 'Sun')?.[1]).toMatch(/^-20\.\d\d°$/); // a minus sign, a plus sign on the north side
  expect(decl.find((x) => x[0] === 'Moon')?.[1]).toMatch(/^\+25\.\d\d°$/);

  // The pairs: the set and the kinds exactly, each orb to 0.01.
  const EXPECTED: Record<string, [string, number]> = {
    'Sun+Uranus': ['Contraparallel', 0.1486],
    'Mars+Mercury': ['Contraparallel', 0.03],
    'Jupiter+Mercury': ['Contraparallel', 0.2953],
    'Jupiter+Mars': ['Parallel', 0.2653],
    'Neptune+Saturn': ['Contraparallel', 0.2346],
  };
  const pairs = await rows(
    block.getByRole('table', { name: 'Bodies in parallel or contraparallel' }),
  );
  const got: Record<string, [string, number]> = {};
  for (const [a, kind, b, orb] of pairs) got[[a, b].sort().join('+')] = [kind as string, deg(orb)];
  expect(Object.keys(got).sort()).toEqual(Object.keys(EXPECTED).sort());
  for (const [k, [kind, orb]] of Object.entries(EXPECTED)) {
    expect(got[k]?.[0], k).toBe(kind);
    near(got[k]?.[1] as number, orb, 0.011);
  }
  // The API holds the same, the Sun is never out of bounds, and the other blocks are not there.
  const natal = await natalOf(diary, born.id);
  expect(natal.parallels?.declinations?.filter((d) => d.out_of_bounds).map((d) => d.body)).toEqual([
    'moon',
    'pluto',
  ]);
  expect(natal.lots).toBeUndefined();
  expect(natal.patterns).toBeUndefined();
});

test('the gate: no copy under strip; under pseudonymize with the birth data but not the places the lots are left out (the reason shown) while the patterns and parallels stay; with the places the lots are in; every copy is recorded', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the clipboard (a Chromium permission)');
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  test.setTimeout(240_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const born = await person(diary, 'Gil Gated', { birth: LA });
  await west(diary, { lots: true, patterns: true, parallels: true });
  const exports = async () => (await detail(diary, born.id)).left_system.exports.length;

  /** What every copy that may leave carries: the patterns and the parallels, the footer, and the lots as the place gate allows. */
  const check = (text: string, withLots: boolean, label: string) => {
    expect(text, `${label}: patterns`).toContain('### Aspect patterns');
    expect(text, `${label}: a pattern`).toMatch(
      /^\| T-square \| Moon, Saturn, Uranus \| Moon opposition Saturn \d\.\d\d°/m,
    );
    expect(text, `${label}: parallels`).toContain('### Declination parallels');
    expect(text, `${label}: obliquity`).toContain('Mean obliquity of date: 23.4393°');
    expect(text, `${label}: out of bounds`).toMatch(/^\| Mercury \| -\d\d\.\d\d° \| yes \|$/m);
    expect(text, `${label}: lots heading`).toContain('### Lots');
    if (withLots) {
      expect(text, `${label}: lot row`).toMatch(
        /^\| Lot of Fortune \| Ascendant \+ Moon - Sun \| Aquarius \| .+ \| 327\.2\d° \| 11 \|$/m,
      );
      expect(text, `${label}: spirit`).toContain('| Lot of Spirit |');
      expect(text, `${label}: no reason line`).not.toMatch(/### Lots\n\n- Not computed/);
    } else {
      expect(text, `${label}: reason`).toMatch(
        /### Lots\n\n- Not computed \(the birth place is not part of this export/,
      );
      expect(text, `${label}: no lot`).not.toContain('Lot of Fortune');
      expect(text, `${label}: no lot longitude`).not.toContain('327.2');
      expect(text, `${label}: no place`).not.toContain('Greenwich');
    }
    expect(text.trim(), `${label}: footer`).toMatch(FOOTER);
  };

  // strip: the page offers the copy (it does not know the profile), the server refuses it and nothing is recorded.
  await redaction(diary, 'strip', true, true);
  const refused = await copyRaw(diary, born.id);
  expect(refused.ok()).toBe(false);
  const body = await refused.text();
  expect(body).toContain('CHARTS_WITHHELD');
  for (const secret of ['Lot of Fortune', 'T-square', 'Mean obliquity'])
    expect(body).not.toContain(secret);
  await tabOf(page, born.id);
  await birthCharts(page).getByRole('button', { name: 'Copy as Markdown' }).click();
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

  // pseudonymize without the birth data: the chart gate is shut for every block.
  await redaction(diary, 'pseudonymize', false, true);
  const noBirth = await copyRaw(diary, born.id);
  expect(noBirth.ok()).toBe(false);
  expect(await noBirth.text()).toContain('CHARTS_WITHHELD');
  expect(await exports()).toBe(0);

  // pseudonymize, birth data kept, places NOT kept: the lots say why they are missing; the patterns and the parallels are whole.
  await redaction(diary, 'pseudonymize', true, false);
  await tabOf(page, born.id);
  check(await copyText(page), false, 'web, no places');
  expect(await exports()).toBe(1);
  const apiNoPlace = await copyRaw(diary, born.id);
  expect(apiNoPlace.ok()).toBe(true);
  check(((await apiNoPlace.json()) as { content: string }).content, false, 'API, no places');
  expect(await exports()).toBe(2);
  // The page itself is the owner's: it still shows the lots (nothing of the gate reaches it).
  await expect(lotsTable(birthCharts(page))).toBeVisible();

  // The places kept: the place gate is open, so the lots are in the text.
  await redaction(diary, 'pseudonymize', true, true);
  await tabOf(page, born.id);
  check(await copyText(page), true, 'web, places kept');
  expect(await exports()).toBe(3);
  const apiPlace = await copyRaw(diary, born.id);
  expect(apiPlace.ok()).toBe(true);
  check(((await apiPlace.json()) as { content: string }).content, true, 'API, places kept');
  expect(await exports()).toBe(4);
});

test('typed state: a birth with no place (or a place with no coordinates) and the lots on shows the lots block with its reason in words, and the rest of the chart is unchanged', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const { location: _gone, ...bare } = LA;
  const none = await person(diary, 'Nora Noplace', { birth: bare });
  const named = await person(diary, 'Nami Named', {
    birth: { ...LA, location: { name: 'Somewhere' } },
  });

  for (const born of [none, named]) {
    // The old chart, as the page and the API give it.
    let tab = await tabOf(page, born.id);
    const planets = await rows(tab.getByRole('table', { name: 'Natal planets' }));
    const before = await natalOf(diary, born.id);
    expect(before).not.toHaveProperty('lots');

    await west(diary, { lots: true, patterns: true, parallels: true });
    tab = await tabOf(page, born.id);
    const lots = blockOf(tab, 'lots');
    await expect(lots.getByRole('heading', { name: 'Arabic lots' })).toBeVisible();
    await expect(lots.getByRole('note')).toHaveText(NO_PLACE_SENTENCE);
    await expect(lots.getByRole('table')).toHaveCount(0);
    await expect(lots).not.toContainText('Lot of Fortune');
    // The other two blocks need no place: they are whole.
    await expect(
      blockOf(tab, 'patterns').getByRole('table', { name: 'Patterns found' }),
    ).toBeVisible();
    await expect(
      blockOf(tab, 'parallels').getByRole('table', { name: 'Declinations' }),
    ).toBeVisible();
    // The rest is what it was: the same planets on the page, the same bodies, aspects and angles in the API.
    expect(await rows(tab.getByRole('table', { name: 'Natal planets' }))).toEqual(planets);
    const after = await natalOf(diary, born.id);
    expect(after.lots).toEqual({ status: 'unavailable', reason: 'location_required' });
    const { lots: _l, patterns: _p, parallels: _r, ...rest } = after;
    expect(rest).toEqual(before);
    await clearAll(diary);
  }
});

test('all three blocks on: the form works with the keyboard alone (Space and Enter on the switches, a select by its keys, Save by Enter) and the tab and the form pass axe in light and dark', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Kay Keys', { birth: LA });

  await openForm(page);
  // Space turns the lots on, and the two selects arrive right after the switch in the tab order.
  await sw(page, 'lots').focus();
  await page.keyboard.press('Space');
  await expect(sw(page, 'lots')).toBeChecked();
  await expect(lotSetSelect(page)).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(lotSetSelect(page)).toBeFocused();
  await page.keyboard.type('Ptol'); // type-ahead picks "Ptolemy and Lilly"
  await expect(lotSetSelect(page)).toHaveValue('ptolemy-lilly');
  await page.keyboard.press('Tab');
  await expect(sectSelect(page)).toBeFocused();
  await page.keyboard.type('Sun above'); // type-ahead picks "Sun above the horizon (Ascendant test)"
  await expect(sectSelect(page)).toHaveValue('sun-horizon');
  await page.keyboard.press('Tab');
  await expect(sw(page, 'patterns')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(sw(page, 'patterns')).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(sw(page, 'parallels')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(sw(page, 'parallels')).toBeChecked();
  // Every control has a name and the form passes axe with the selects open to view.
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Settings, ${scheme}`).toEqual([]);
  }
  await save(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await settingsW(diary)).toMatchObject({
    lots: true,
    lot_set: 'ptolemy-lilly',
    sect_rule: 'sun-horizon',
    patterns: true,
    parallels: true,
  });

  // The tab with all three: the tables are there, and the page passes axe in both schemes.
  const tab = await tabOf(page, born.id);
  await expect(tab.locator('[data-block]')).toHaveCount(3);
  for (const k of BLOCKS) await expect(blockOf(tab, k).getByRole('table').first()).toBeVisible();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Western tab, ${scheme}`).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('with all three blocks on the Western tab and the form do not scroll sideways and pass axe', async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
    const born = await person(diary, 'Kay Keys', { birth: P26 });
    await west(diary, { lots: true, patterns: true, parallels: true, lot_set: 'ptolemy-lilly' });

    const tab = await tabOf(page, born.id);
    await expect(tab.locator('[data-block]')).toHaveCount(3);
    for (const k of BLOCKS) await expect(blockOf(tab, k).getByRole('table').first()).toBeVisible();
    expect(await fitsWidth(page)).toBe(true);
    // Each block (and each table's scrolling frame) stays inside the screen: a wide table scrolls inside its own frame.
    expect(
      await tab
        .locator('[data-block]')
        .evaluateAll((els) =>
          els.every((el) => el.getBoundingClientRect().right <= window.innerWidth),
        ),
    ).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Western tab on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'Western tab on a phone, dark').toEqual([]);

    await openForm(page);
    await expect(sw(page, 'patterns')).toBeChecked();
    await expect(lotSetSelect(page)).toHaveValue('ptolemy-lilly');
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Settings on a phone, dark').toEqual([]);
  });
});

test('everything off again restores the old tab, byte for byte: the payload, the text, the settings and the form', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Lotte Lots', { birth: LA });
  const old = await apiW(diary, born.id);
  expect(old?.payload?.natal).toBeTruthy();
  await expectOld(diary, born.id);
  const oldTab = await rows(
    (await tabOf(page, born.id)).getByRole('table', { name: 'Natal planets' }),
  );

  await west(diary, {
    lots: true,
    lot_set: 'ptolemy-lilly',
    sect_rule: 'sun-horizon',
    patterns: true,
    parallels: true,
  });
  const on = await apiW(diary, born.id);
  expect(on?.rendered_text?.en).not.toBe(old?.rendered_text?.en);
  expect(JSON.stringify(on?.payload)).not.toBe(JSON.stringify(old?.payload));
  const tab = await tabOf(page, born.id);
  await expect(tab.locator('[data-block]')).toHaveCount(3);

  // Off through the form: three clicks (the lots take the lot set and the rule with them), one save.
  await openForm(page);
  for (const k of BLOCKS) {
    await expect(sw(page, k)).toBeChecked();
    await sw(page, k).click();
  }
  await expect(lotSetSelect(page)).toHaveCount(0);
  await saved(page);

  await expectOld(diary, born.id);
  const back = await apiW(diary, born.id);
  expect(JSON.stringify(back?.payload)).toBe(JSON.stringify(old?.payload));
  expect(back?.rendered_text?.en).toBe(old?.rendered_text?.en);
  const tabAgain = await tabOf(page, born.id);
  await expect(tabAgain.locator('[data-block]')).toHaveCount(0);
  expect(await rows(tabAgain.getByRole('table', { name: 'Natal planets' }))).toEqual(oldTab);
  await openForm(page);
  for (const k of BLOCKS) await expect(sw(page, k)).not.toBeChecked();
  await expect(lotSetSelect(page)).toHaveCount(0);
  await expect(sectSelect(page)).toHaveCount(0);
});

// ======================================================================================================================
// MM.4b fixed stars (ADR-0124): `fixed_stars` (a switch, off until set) and `star_set` (royal, the default, or behenian).

const STAR_KEYS = ['fixed_stars', 'star_set'] as const;
const STAR_BLOCK = 'Fixed stars';
const STAR_TABLE = 'Bodies in conjunction with a star';
const ROYAL = 'Royal stars (Robson 1923)';
const BEHENIAN = 'Behenian stars (Agrippa 1651)';
const NO_SWISS_SKIP =
  'this server runs without the Swiss Ephemeris: the star block says unsupported there';
/** 2000-08-16 04:00 +08:00 at Kuala Lumpur: one body in the orb of each of the four royal stars (the server tests use the same birth). */
const KL_BIRTH = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 },
} as const;
/**
 * `star/body`: [the star's longitude of date, the body's longitude minus the star's]. COMPUTED ONLY (this build, the bundled
 * `sefstars.txt` and the Swiss planet files, rounded to 0.01), NOT published values: held to 0.02 degree.
 */
const ROYAL_KL: Record<string, [number, number]> = {
  'aldebaran/jupiter': [69.79, -1.66],
  'regulus/sun': [149.83, -6.56],
  'antares/pluto': [249.77, 0.39],
  'fomalhaut/moon': [333.87, -3.71],
};
/** The fifteen stars of Agrippa find six bodies on this chart (computed, in the order of the set). */
const BEHENIAN_KL = [
  'algol/saturn',
  'alcyone/saturn',
  'aldebaran/jupiter',
  'procyon/north_node',
  'regulus/sun',
  'antares/pluto',
];
/** The magnitude class 1 orb of the pack row robson-1923 (7 degrees 30 minutes): all four royal stars are of class 1. */
const CLASS_1_ORB = 7.5;

interface StarRow {
  star: string;
  body: string;
  longitude: number;
  latitude: number;
  difference: number;
  orb: number;
  magnitude_class: number;
  mag: number;
}
interface StarsBlock {
  status: string;
  reason?: string;
  star_set?: string;
  orb_row?: string;
  orbs?: Record<string, number>;
  conjunctions?: StarRow[];
}
interface StarFile {
  name: string;
  source: string;
  status: string;
  reason: string | null;
}

const starsOf = async (diary: Diary, id: string) =>
  ((await natalOf(diary, id)) as unknown as { fixed_stars?: StarsBlock }).fixed_stars;
const pairsOf = (b: StarsBlock | undefined) =>
  (b?.conjunctions ?? []).map((c) => `${c.star}/${c.body}`);
/** The status of the ephemeris with the star file (an additive field of `GET /api/ephemeris`). */
const starFileOf = async (diary: Diary) =>
  (await diary.get<{ backend: string; star_file?: StarFile | null }>('/api/ephemeris')).star_file;
const swissOnly = async (diary: Diary) =>
  test.skip((await ephemeris(diary)).backend !== 'swiss', NO_SWISS_SKIP);

const starSw = (page: Page) =>
  settingsForm(page).getByRole('switch', { name: STAR_BLOCK, exact: true });
const starSetSelect = (page: Page) =>
  settingsForm(page).getByRole('combobox', { name: 'Star set' });
const starBlock = (tab: Locator) => blockOf(tab, 'fixed_stars' as BlockKey);
const starTable = (tab: Locator) => starBlock(tab).getByRole('table', { name: STAR_TABLE });
/** Opens Settings > Charts once the star switch (and the pack data the star set reads) is there. */
async function openStarForm(page: Page) {
  await openApp(page, '/settings#charts');
  await expect(starSw(page)).toBeVisible();
}

/** The old chart as far as the star block goes: no key of it in the settings, the payload (options, labels, natal) or the text. */
async function expectNoStars(diary: Diary, id: string) {
  const w = await settingsW(diary);
  for (const k of STAR_KEYS) expect(w, `settings: ${k}`).not.toHaveProperty(k);
  const row = await apiW(diary, id);
  expect(row?.payload?.natal).toBeTruthy();
  expect(row?.payload?.natal, 'natal.fixed_stars').not.toHaveProperty('fixed_stars');
  expect(row?.payload?.options, 'options').not.toHaveProperty('fixed_stars');
  expect(row?.payload?.options, 'options').not.toHaveProperty('star_set');
  expect(Object.keys(row?.payload?.labels ?? {}), 'labels').not.toEqual(
    expect.arrayContaining(['stars']),
  );
  const json = JSON.stringify(row?.payload);
  for (const k of ['"fixed_stars"', '"star_set"', '"star_orbs"'])
    expect(json, `payload ${k}`).not.toContain(k);
  expect(row?.rendered_text?.en ?? '', 'text').not.toContain('### Fixed stars');
}

/**
 * One printed row `[star, sign, degree, latitude, magnitude, class, body, difference, orb]` against the longitudes the page prints
 * for the planets: the difference is the body minus the star the shorter way round, the orb is its size, and it is within the orb
 * of the star's class.
 */
function checkStarRow(r: string[], lons: Record<string, number>, orbs: Record<string, number>) {
  const [star, sign, degree, , , cls, body, diff, orb] = r;
  const starLon = SIGNS.indexOf(sign ?? '') * 30 + deg(degree);
  const bodyLon = lons[body ?? ''];
  expect(bodyLon, `${body} is printed in the planets table`).toBeDefined();
  const d = (((bodyLon as number) - starLon + 540) % 360) - 180;
  near(d, deg(diff), 0.03);
  near(Math.abs(d), deg(orb), 0.03);
  expect(deg(orb), `${star} / ${body} within the orb of class ${cls}`).toBeLessThanOrEqual(
    (orbs[cls ?? ''] as number) + 0.005,
  );
}

test('fixed stars: off by default; no star switch is on, the tab shows no block, and the settings, the payload and the text have no key of it', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  await swissOnly(diary);
  const born = await person(diary, 'Stella Stars', { birth: KL_BIRTH });
  await expectNoStars(diary, born.id);

  const tab = await tabOf(page, born.id);
  await expect(tab.locator('[data-block]')).toHaveCount(0);
  await expect(tab.getByRole('heading', { name: STAR_BLOCK })).toHaveCount(0);
  await expect(tab.getByRole('table', { name: STAR_TABLE })).toHaveCount(0);

  // The form agrees: the switch is off and the star set exists only while it is on.
  await openStarForm(page);
  await expect(starSw(page)).not.toBeChecked();
  await expect(starSetSelect(page)).toHaveCount(0);
  for (const k of BLOCKS) await expect(sw(page, k)).not.toBeChecked();
});

test('fixed stars: switched on in Settings, Charts, Western the block lists the star, the body and the orb; the rows agree with the longitudes the page prints and with the API', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await swissOnly(diary);
  const born = await person(diary, 'Stella Stars', { birth: KL_BIRTH });

  await openStarForm(page);
  await expect(starSetSelect(page)).toHaveCount(0);
  await starSw(page).click();
  await expect(starSw(page)).toBeChecked();
  // The star set appears with the switch: the unset option first, then the sets of the pack, the default one named.
  await expect(starSetSelect(page)).toBeVisible();
  await expect(starSetSelect(page).locator('option')).toHaveText([OPTION_UNSET, ROYAL, BEHENIAN]);
  await expect(starSetSelect(page)).toHaveValue('');
  await saved(page);
  expect(await settingsW(diary)).toMatchObject({ fixed_stars: true });
  expect(await settingsW(diary)).not.toHaveProperty('star_set');

  const tab = await tabOf(page, born.id);
  await expect(tab.locator('[data-block]')).toHaveCount(1);
  const block = starBlock(tab);
  await expect(block.getByRole('heading', { name: STAR_BLOCK })).toBeVisible();
  await expect(block).toContainText(`Star set: ${ROYAL}`);
  await expect(block).toContainText(
    /Orb by magnitude class \(row robson-1923\): 1: 7\.50°, 2: 5\.50°/,
  );
  await expect(block).toContainText(
    /Rests on: Star data: the V magnitudes are from the Swiss Ephemeris/,
  );

  // The rows: the four royal stars, each with the one body in its orb (the set and the order of the pack).
  const found = await rows(starTable(tab));
  expect(found.map((r) => [r[0], r[6]])).toEqual([
    ['Aldebaran', 'Jupiter'],
    ['Regulus', 'Sun'],
    ['Antares', 'Pluto'],
    ['Fomalhaut', 'Moon'],
  ]);
  const lons = await printedLongitudes(tab);
  const api = await starsOf(diary, born.id);
  expect(api).toMatchObject({ status: 'ok', star_set: 'royal', orb_row: 'robson-1923' });
  const orbs = api?.orbs as Record<string, number>;
  expect(orbs).toMatchObject({ '1': CLASS_1_ORB, '2': 5.5, '4': 1.5 });
  expect(orbs['3']).toBeCloseTo(3.6667, 3);
  for (const r of found) {
    checkStarRow(r, lons, orbs);
    expect(Number(r[5]), `${r[0]} is of class 1`).toBe(1);
  }
  // The API holds the same rows, to the fixture (computed, not published) and to what the page printed.
  expect(pairsOf(api)).toEqual(Object.keys(ROYAL_KL));
  for (const c of api?.conjunctions ?? []) {
    const [lon, diff] = ROYAL_KL[`${c.star}/${c.body}`] as [number, number];
    near(c.longitude, lon, 0.02);
    near(c.difference, diff, 0.02);
    near(c.orb, Math.abs(c.difference), 0.005);
  }
  const regulus = found[1] as string[];
  expect(regulus.slice(0, 3)).toEqual(['Regulus', 'Leo', '29.83°']);
  expect(regulus.slice(5)).toEqual(['1', 'Sun', '-6.56°', '6.56°']);
  expect(regulus[4]).toBe('1.40'); // the V magnitude of the star file
  expect(regulus[3]).toMatch(/^\+0\.46°$/); // the star's latitude, signed

  // The Markdown text has the same row and still ends with the footer; no sentence says what a star means.
  const text = (await apiW(diary, born.id))?.rendered_text?.en ?? '';
  expect(text).toContain('### Fixed stars');
  expect(text).toMatch(
    /^\| Regulus \| Leo \| 149\.83° \| \+0\.46° \| 1\.40 \| 1 \| Sun \| -6\.56° \|$/m,
  );
  expect(text.trim()).toMatch(FOOTER);
  // The other three blocks did not come with it.
  for (const k of BLOCKS) expect(await natalOf(diary, born.id)).not.toHaveProperty(k);
});

test('fixed stars through the settings route: the royal set, the second set, an unknown set refused, and clearing the keys gives the old chart back byte for byte', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await swissOnly(diary);
  const born = await person(diary, 'Stella Stars', { birth: KL_BIRTH });
  const old = await apiW(diary, born.id);
  await expectNoStars(diary, born.id);

  // Royal (the pack's default): the options record it although it was never set.
  await west(diary, { fixed_stars: true });
  let row = await apiW(diary, born.id);
  expect(row?.payload?.options).toMatchObject({ fixed_stars: true, star_set: 'royal' });
  expect(Object.keys(row?.payload?.labels ?? {})).toEqual(
    expect.arrayContaining(['stars', 'star_set']),
  );
  let api = await starsOf(diary, born.id);
  expect(api?.status).toBe('ok');
  expect(pairsOf(api)).toEqual(Object.keys(ROYAL_KL));
  expect(JSON.stringify(row?.payload)).not.toBe(JSON.stringify(old?.payload));
  expect(row?.rendered_text?.en).not.toBe(old?.rendered_text?.en);

  // The second set (Agrippa's fifteen) finds more bodies on this chart; the page shows its name and its stars.
  await west(diary, { star_set: 'behenian' });
  expect(await settingsW(diary)).toMatchObject({ fixed_stars: true, star_set: 'behenian' });
  api = await starsOf(diary, born.id);
  expect(api).toMatchObject({ status: 'ok', star_set: 'behenian' });
  expect(pairsOf(api)).toEqual(BEHENIAN_KL);
  expect((await apiW(diary, born.id))?.payload?.options).toMatchObject({ star_set: 'behenian' });
  let tab = await tabOf(page, born.id);
  await expect(starBlock(tab)).toContainText(`Star set: ${BEHENIAN}`);
  expect((await rows(starTable(tab))).map((r) => r[0])).toEqual([
    'Algol',
    'Alcyone (Pleiades)',
    'Aldebaran',
    'Procyon',
    'Regulus',
    'Antares',
  ]);
  const lons = await printedLongitudes(tab);
  for (const r of await rows(starTable(tab)))
    checkStarRow(r, lons, api?.orbs as Record<string, number>);

  // A star set the pack does not hold is refused at save (nothing is stored), and the second set stays.
  const refused = await diary.raw('PATCH', '/api/settings/charts', {
    western: { star_set: 'not-a-set' },
  });
  expect(refused.status()).toBe(422);
  expect(await refused.text()).toContain('CHART_STAR_SET_UNKNOWN');
  expect(await settingsW(diary)).toMatchObject({ star_set: 'behenian' });

  // Clearing both keys (null): no key anywhere and the payload and the text are the ones from before, byte for byte.
  await west(diary, { fixed_stars: null, star_set: null });
  await expectNoStars(diary, born.id);
  row = await apiW(diary, born.id);
  expect(JSON.stringify(row?.payload)).toBe(JSON.stringify(old?.payload));
  expect(row?.rendered_text?.en).toBe(old?.rendered_text?.en);
  tab = await tabOf(page, born.id);
  await expect(tab.locator('[data-block]')).toHaveCount(0);
});

test('fixed stars: the second star set chosen in the form shows its stars, and switching the block off in the form sends null for both keys and restores the old tab, byte for byte', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  await swissOnly(diary);
  const born = await person(diary, 'Stella Stars', { birth: KL_BIRTH });
  const old = await apiW(diary, born.id);
  const oldTab = await rows(
    (await tabOf(page, born.id)).getByRole('table', { name: 'Natal planets' }),
  );

  await openStarForm(page);
  await starSw(page).click();
  await starSetSelect(page).selectOption({ label: BEHENIAN });
  await saved(page);
  expect(await settingsW(diary)).toMatchObject({ fixed_stars: true, star_set: 'behenian' });
  let tab = await tabOf(page, born.id);
  await expect(starBlock(tab)).toContainText(`Star set: ${BEHENIAN}`);
  await expect(starTable(tab).locator('tbody tr')).toHaveCount(BEHENIAN_KL.length);

  // The form remembers both, and the first option returns to the default set (the key is gone, the royal stars are back).
  await openStarForm(page);
  await expect(starSw(page)).toBeChecked();
  await expect(starSetSelect(page)).toHaveValue('behenian');
  await starSetSelect(page).selectOption({ label: OPTION_UNSET });
  await saved(page);
  expect(await settingsW(diary)).toMatchObject({ fixed_stars: true });
  expect(await settingsW(diary)).not.toHaveProperty('star_set');
  tab = await tabOf(page, born.id);
  await expect(starBlock(tab)).toContainText(`Star set: ${ROYAL}`);
  await expect(starTable(tab).locator('tbody tr')).toHaveCount(Object.keys(ROYAL_KL).length);

  // Off through the form: the star set goes with the switch, and the request carries null for both.
  await openStarForm(page);
  await starSw(page).click();
  await expect(starSetSelect(page)).toHaveCount(0);
  const sent = page.waitForRequest(
    (r) => r.method() === 'PATCH' && r.url().endsWith('/api/settings/charts'),
  );
  await saved(page);
  const body = (await sent).postDataJSON().western;
  expect(body.fixed_stars).toBeNull();
  expect(body.star_set).toBeNull();
  await expectNoStars(diary, born.id);
  const back = await apiW(diary, born.id);
  expect(JSON.stringify(back?.payload)).toBe(JSON.stringify(old?.payload));
  expect(back?.rendered_text?.en).toBe(old?.rendered_text?.en);
  const tabAgain = await tabOf(page, born.id);
  await expect(tabAgain.locator('[data-block]')).toHaveCount(0);
  expect(await rows(tabAgain.getByRole('table', { name: 'Natal planets' }))).toEqual(oldTab);
  await openStarForm(page);
  await expect(starSw(page)).not.toBeChecked();
  await expect(starSetSelect(page)).toHaveCount(0);
});

test('fixed stars: the ephemeris status in Settings shows the fixed-star file line, and the API names the bundled file', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  await swissOnly(diary);
  // The star file ships with the server (ADR-0124): present, from the bundled folder, in use; the .se1 list is the old one.
  expect(await starFileOf(diary)).toMatchObject({
    name: 'sefstars.txt',
    source: 'bundled',
    status: 'used',
  });
  const status = await ephemeris(diary);
  expect(status.data_files.map((f) => f.name)).not.toContain('sefstars.txt');

  await openStarForm(page);
  const western = settingsForm(page).getByRole('group', { name: 'Western chart' });
  await expect(western).toContainText(
    'The fixed-star file (sefstars.txt) is present: it ships with the server.',
  );
  await expect(western).not.toContainText('The fixed-star file (sefstars.txt) is not installed');
  // The line is part of the ephemeris block, under its heading.
  await expect(western.getByRole('heading', { name: 'Ephemeris', exact: true })).toBeVisible();
});

test('fixed stars: the switch and the star set work with the keyboard alone (Space, a select by its keys, Save by Enter) and the form and the tab pass axe in light and dark', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  await swissOnly(diary);
  const born = await person(diary, 'Kay Keys', { birth: KL_BIRTH });

  await openStarForm(page);
  // The switch comes right after the parallels in the tab order; Space turns it on and the star set arrives right after it.
  await sw(page, 'parallels').focus();
  await page.keyboard.press('Tab');
  await expect(starSw(page)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(starSw(page)).toBeChecked();
  await expect(starSetSelect(page)).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(starSetSelect(page)).toBeFocused();
  await page.keyboard.type('Behen'); // type-ahead picks "Behenian stars (Agrippa 1651)"
  await expect(starSetSelect(page)).toHaveValue('behenian');
  // Enter on the switch turns it off and on again (a switch answers Space and Enter alike).
  await starSw(page).focus();
  await page.keyboard.press('Enter');
  await expect(starSw(page)).not.toBeChecked();
  await expect(starSetSelect(page)).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(starSw(page)).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(starSetSelect(page)).toBeFocused();
  await page.keyboard.type('Behen');
  await expect(starSetSelect(page)).toHaveValue('behenian');
  // Every control has a name and the form passes axe with the select open to view.
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Settings, ${scheme}`).toEqual([]);
  }
  await save(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await settingsW(diary)).toMatchObject({ fixed_stars: true, star_set: 'behenian' });

  // The tab with the star block: the table is there and the page passes axe in both schemes.
  const tab = await tabOf(page, born.id);
  await expect(tab.locator('[data-block]')).toHaveCount(1);
  await expect(starTable(tab)).toBeVisible();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Western tab, ${scheme}`).toEqual([]);
  }
});

test.describe('fixed stars on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the star block on the Western tab and the form do not scroll sideways and pass axe', async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    await swissOnly(diary);
    const born = await person(diary, 'Kay Keys', { birth: KL_BIRTH });
    await west(diary, { fixed_stars: true, star_set: 'behenian' });

    const tab = await tabOf(page, born.id);
    await expect(starTable(tab)).toBeVisible();
    expect(await fitsWidth(page)).toBe(true);
    // The nine-column table scrolls inside its own frame, and the block stays inside the screen.
    expect(
      await starBlock(tab).evaluate((el) => el.getBoundingClientRect().right <= window.innerWidth),
    ).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Western tab on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'Western tab on a phone, dark').toEqual([]);

    await openStarForm(page);
    await expect(starSw(page)).toBeChecked();
    await expect(starSetSelect(page)).toHaveValue('behenian');
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Settings on a phone, dark').toEqual([]);
  });
});
