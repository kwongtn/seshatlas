// MM.5a (SPEC §12.13, contract 5.9 item 9 and 6.6 "5a Core") in the browser: the Vedic tab is off until its switch
// (`charts.vedic.enabled`) is on; then, for the probe below, it shows the nine grahas (sign, degrees, nakshatra, pada, lord, house and the
// dignity as a name), the Ascendant, the houses, the Vimshottari dasha (levels 1 and 2 open, level 3 per period on request, the periods
// running at the read-as-of date), the panchang of the moment of birth and the day at the birth place (sunrise, sunset, hora, choghadiya
// and the three parts of the day as names), as small tables with the fixed footer (the picture is a choice since MM.5f, tested in mm-vedic-pictures.spec.ts). Names and numbers only: the
// page carries none of the words the product refuses and glosses no dignity or choghadiya name (P2). The same facts are read from the API
// (`GET /api/entities/:id/charts`) first, so that a failing page cannot hide a server fault. A birth with no place keeps its sidereal
// positions, nakshatras, dasha and panchang and says why the Ascendant, the houses, the weekday under `sunrise` and the day are not shown;
// a date-only birth is the typed state for BIRTH_TIME_UNKNOWN. The options round trip through the form and through the settings route and
// what the provider does not offer is refused. The copy goes through the chart gate (no `[phone]`, the footer, `strip` refused) and, for the
// place-derived parts, through the place gate. The tabs and the Settings group work with the keyboard alone, on a phone and under axe, light
// and dark; switching it off again removes the tab, the API state and a stored snapshot.
//
// Expected values (docs/handoffs/mm-5a-status.md sections 7.4, 7.5 and 7.7; the instants are the ones the server tests pin on the Swiss
// backend, `apps/server/src/context/vedic-vectors.test.ts`). The status file hand-ran the sunrise, sunset and next sunrise of the probe one
// second earlier (06:51:31, 17:29:40 and 06:51:26 IST); the backend answers 06:51:32, 17:29:41 and 06:51:27 and the server tests say why
// (a rounding of the instant). Every value here is "computed, not a published value": nothing in this file is a published figure. The test
// names say so. Every test uses the Swiss backend the server runs; with the astronomy-engine fallback the chart is a typed state and
// these values do not apply.
import type { Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { ephemeris } from '../harness/m61.js';
import { animationsDone } from '../harness/ui.js';

const FOOTER = (id: string) =>
  `Computed by ${id} v1. This is a calculation, not an interpretation.`;
const SAVED = 'Chart settings saved. Charts are recalculated when you open them.';
const SWISS_SKIP = 'this server runs without the Swiss Ephemeris: the chart is a typed state';
/** The core's own line for a part left out of an export (vedic-render.ts `REASON.place_withheld`, behind "Not shown: "). */
const NOT_SHOWN = 'Not shown: the birth place is not part of this export';
/** Every API read of a chart is as of this day, so the `running` chain of a byte-for-byte comparison does not move with the clock. */
const AS_OF = '2026-06-15';

/** The probe of status 7.4: 1990-01-15 12:00 IST at Ayodhya (a coordinate pair, not a person's place; the same birth, place and zone). */
const PROBE = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { name: 'Ayodhya', lat: 26.7922, lon: 82.1998 },
} as const;
const { location: _place, ...NO_PLACE } = PROBE;
const DATE_ONLY = { ...PROBE, datetime: '1990-01-15T00:00:00+05:30', time_known: 'date_only' };

/** The nine grahas as the tab shows them (status 7.4, computed, not a published value): name, longitude, rashi, degrees, nakshatra, pada,
 * lord of the nakshatra, retrograde, whole-sign house, dignity. */
const GRAHAS = [
  ['Sun', '271.1235', 'Makara', '1.1235', 'Uttara Ashadha', '2', 'Sun', 'no', '10', '-'],
  ['Moon', '140.9094', 'Simha', '20.9094', 'Purva Phalguni', '3', 'Venus', 'no', '5', '-'],
  ['Mars', '236.0245', 'Vrischika', '26.0245', 'Jyeshtha', '3', 'Mercury', 'no', '8', 'Own'],
  ['Mercury', '257.7921', 'Dhanu', '17.7921', 'Purva Ashadha', '2', 'Venus', 'yes', '9', '-'],
  ['Jupiter', '69.6715', 'Mithuna', '9.6715', 'Ardra', '1', 'Rahu', 'yes', '3', '-'],
  ['Venus', '277.1001', 'Makara', '7.1001', 'Uttara Ashadha', '4', 'Sun', 'yes', '10', '-'],
  ['Saturn', '263.5660', 'Dhanu', '23.5660', 'Purva Ashadha', '4', 'Venus', 'no', '9', '-'],
  ['Rahu', '292.8512', 'Makara', '22.8512', 'Shravana', '4', 'Moon', 'no', '10', '-'],
  ['Ketu', '112.8512', 'Karka', '22.8512', 'Ashlesha', '2', 'Mercury', 'no', '4', '-'],
] as const;
/** The first pass of the Vimshottari dasha, sidereal year (status 7.5, computed, not a published value): lord and the instant it ends. */
const PASS = [
  ['venus', '1998-09-04T14:22:32Z'],
  ['sun', '2004-09-04T03:17:31Z'],
  ['moon', '2014-09-04T16:49:10Z'],
  ['mars', '2021-09-04T11:53:19Z'],
  ['rahu', '2039-09-05T02:38:16Z'],
  ['jupiter', '2055-09-05T05:04:54Z'],
  ['saturn', '2074-09-05T01:59:01Z'],
  ['mercury', '2091-09-05T10:34:48Z'],
  ['ketu', '2098-09-05T05:38:57Z'],
] as const;
const FIRST_START = '1978-09-04T11:19:15Z';
/** The day at Ayodhya (status 7.4 and 7.7; computed, not published values; the second is the backend's). */
const DAY = {
  sunrise: '1990-01-15T01:21:32Z',
  sunset: '1990-01-15T11:59:41Z',
  next: '1990-01-16T01:21:27Z',
  hora: ['1990-01-15T05:47:26Z', '1990-01-15T06:40:37Z'],
  slot: ['1990-01-15T05:20:50Z', '1990-01-15T06:40:37Z'],
  rahuKaal: ['1990-01-15T02:41:18Z', '1990-01-15T04:01:04Z'],
  gulika: ['1990-01-15T08:00:23Z', '1990-01-15T09:20:09Z'],
  yamaganda: ['1990-01-15T05:20:50Z', '1990-01-15T06:40:37Z'],
} as const;

/** The P2 lists (the web writer's `vedic-words.test.ts`): a judgement, a score, a forecast, a remedy. */
const EN_REFUSED =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|benefic|malefic|strong|weak|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*|means|meaning|indicat\w+|signif\w+|promis\w+|give[sn]?|bring[s]?)\b/i;
/** The same judgement words without the grammar verbs: for the strings a PACK supplies (a school's name, a row's source note), where a
 * source may say "gives" and the product carries no judgement. */
const JUDGEMENT =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|benefic|malefic|strong|weak|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*)\b/i;
/** A gloss of a dignity name, a choghadiya name or a day part: the words a web page would add after the name. */
const GLOSS =
  /\b(nectar|profit|gain|loss|disease|illness|evil|death|anxiety|neutral|fallen|fortune|enem(y|ies)|friend(s|ly)?|obstacle)\b/i;
const ZH_REFUSED =
  /大限|大运|大運|庙|廟|旺|陷|瑜伽|会|會|吉|凶|有利|不利|吉祥|强|強|弱|预测|預測|运势|運勢/;

const section = (page: Page) => page.getByRole('region', { name: 'Birth charts' });
const tabs = (page: Page) => section(page).getByRole('tab');
const vdTab = (page: Page) => section(page).getByRole('tab', { name: /^Vedic/ });
const panel = (page: Page) => section(page).getByRole('tabpanel');
/** One block of the tab (`grahas`, `lagna`, `houses`, `dasha`, `dasha-facts`, `running`, `panchang`, `day`). */
const block = (page: Page, key: string) => panel(page).locator(`[data-section="${key}"]`);
const row = (page: Page, key: string, name: string | RegExp) =>
  block(page, key).getByRole('row', typeof name === 'string' ? { name, exact: true } : { name });

const form = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });
/** The Vedic fieldset: every select is scoped to it (Western has a School, an Ayanamsa and a House system of its own). */
const group = (page: Page) => form(page).getByRole('group', { name: 'Vedic', exact: true });
const vdSwitch = (page: Page) => group(page).getByRole('switch', { name: 'Show Vedic' });
const select = (page: Page, name: string) =>
  group(page).getByRole('combobox', { name, exact: true });
const schoolSelect = (page: Page) => select(page, 'School');
const ayanamsaSelect = (page: Page) => select(page, 'Ayanamsa');
const nodeSelect = (page: Page) => select(page, 'Lunar nodes (Rahu and Ketu)');
const houseSelect = (page: Page) => select(page, 'House system');
const systemSelect = (page: Page) => select(page, 'Dasha system');
const levelsSelect = (page: Page) => select(page, 'Dasha levels');
const yearSelect = (page: Page) => select(page, 'Year length');
const daySelect = (page: Page) => select(page, 'Day begins');
const save = (page: Page) => form(page).getByRole('button', { name: 'Save: Charts' });

interface Period {
  lord: string;
  start: string;
  end: string;
  sub?: Period[];
}
interface Graha {
  body: string;
  longitude: number;
  rashi: string;
  degree: number;
  nakshatra: string;
  pada: number;
  nakshatra_lord: string;
  retrograde: boolean;
  house: number | null;
  dignity: string | null;
}
type Part<T> = ({ status: 'ok' } & T) | { status: 'unavailable'; reason: string };
interface VdPayload {
  grahas: Graha[];
  lagna: Part<{ longitude: number; rashi: string; nakshatra: string; pada: number }>;
  houses: Part<{ system: string; cusps: number[] }>;
  dasha: {
    system: string;
    year_length: { id: string; days: number };
    birth_lord: string;
    balance: { years: number; days: number };
    levels: number;
    periods: Period[];
    running: {
      as_of: string;
      chain: { level: number; lord: string; start: string; end: string }[];
    } | null;
  };
  panchang: {
    tithi: { index: number; paksha: string; name: string };
    nakshatra: { name: string; pada: number };
    yoga: { index: number; name: string };
    karana: { index: number; name: string };
    vara: Part<{ day: string; basis: string }>;
    day: Part<{
      sunrise: string;
      sunset: string;
      next_sunrise: string;
      hora: { index: number; lord: string; start: string; end: string };
      choghadiya: { period: string; slot: number; name: string; start: string; end: string };
      parts: { id: string; start: string; end: string }[];
    }>;
  };
  library: Record<string, string>;
  options: Record<string, unknown>;
  pack: { pack: string | null; hash: string; school: string };
  labels: Record<string, Record<string, string>>;
}
interface ChartRow {
  provider_id: string;
  status: string;
  code?: string | null;
  reason: string | null;
  payload: VdPayload | null;
  rendered_text?: Record<string, string>;
}
const apiCharts = async (diary: Diary, id: string, asOf?: string) =>
  (
    await diary.get<{ charts: ChartRow[] }>(
      `/api/entities/${id}/charts${asOf ? `?as_of=${asOf}` : ''}`,
    )
  ).charts;
const apiVd = async (diary: Diary, id: string, asOf?: string) =>
  (await apiCharts(diary, id, asOf)).find((c) => c.provider_id === 'vedic');
/** The payload of an `ok` chart (a state that is not `ok` fails the test with what it said). */
const payloadOf = async (diary: Diary, id: string, asOf: string | null = AS_OF) => {
  const r = await apiVd(diary, id, asOf ?? undefined);
  expect(r, 'the chart is computed').toMatchObject({ status: 'ok', code: null, reason: null });
  return r?.payload as VdPayload;
};
const detail = (diary: Diary, id: string) =>
  diary.get<{
    chart_states: { provider_id: string; status: string }[];
    derived_charts: { provider_id: string }[];
    left_system: { exports: unknown[] };
  }>(`/api/entities/${id}`);
interface VdSettings {
  enabled: boolean;
  ayanamsa: string;
  node: string;
  house_system: string;
  dasha_system: string | null;
  dasha_levels: number;
  year_length: string | null;
  day_begins: string | null;
  school: string | null;
}
const DEFAULTS: VdSettings = {
  enabled: false,
  ayanamsa: 'lahiri',
  node: 'true',
  house_system: 'whole-sign',
  dasha_system: null,
  dasha_levels: 3,
  year_length: null,
  day_begins: null,
  school: null,
};
const vdSettings = async (diary: Diary) =>
  (await diary.get<{ vedic: VdSettings }>('/api/settings/charts')).vedic;
/** The switch and the options, through the real settings route (`PATCH /api/settings/charts` merges the `vedic` group). */
const vd = (diary: Diary, body: Record<string, unknown>) =>
  diary.send('PATCH', '/api/settings/charts', { vedic: body });
const on = (diary: Diary) => vd(diary, { enabled: true });

async function needSwiss(diary: Diary) {
  test.skip((await ephemeris(diary)).backend !== 'swiss', SWISS_SKIP);
}

/** The person page with the Vedic tab open (the tab must be there). */
async function openVd(page: Page, id: string) {
  await openApp(page, `/entities/${id}`);
  await vdTab(page).click();
  await expect(vdTab(page)).toHaveAttribute('aria-selected', 'true');
  return panel(page);
}

/** Opens Settings > Charts once the group is there. */
async function openForm(page: Page) {
  await openApp(page, '/settings#charts');
  await expect(vdSwitch(page)).toBeVisible();
}

/** "Copy as Markdown" on the open tab, through the dialog; returns what the clipboard holds. */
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

/** The redaction settings of one run: the clipboard profile, the birth data kept, the places kept or not, nothing coarsened. */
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

/** Every word of the tab, hidden table captions included (stricter than what is seen). */
const tabText = async (page: Page) => (await panel(page).textContent()) ?? '';
/** The Vedic fieldset's own words, without the options of its selects (a pack names those). */
const groupText = (page: Page) =>
  group(page).evaluate((el) => {
    const c = el.cloneNode(true) as HTMLElement;
    for (const o of c.querySelectorAll('option')) o.remove();
    return c.textContent ?? '';
  });
const dayRow = (name: string, [a, b]: readonly string[]) => `${name} ${a} ${b}`;

test('off by default: no tab, no state, no Vedic row in the API, and the Settings group is off with no options', async ({
  page,
  diary,
}) => {
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  expect(await vdSettings(diary)).toEqual(DEFAULTS);
  expect(await apiVd(diary, born.id)).toBeUndefined();
  const d = await detail(diary, born.id);
  expect(d.chart_states.map((s) => s.provider_id)).not.toContain('vedic');
  expect(d.derived_charts.map((s) => s.provider_id)).not.toContain('vedic');

  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
  ]);
  await expect(section(page)).not.toContainText('Vedic');

  await openForm(page);
  await expect(vdSwitch(page)).not.toBeChecked();
  for (const s of [
    schoolSelect,
    ayanamsaSelect,
    nodeSelect,
    houseSelect,
    systemSelect,
    levelsSelect,
    yearSelect,
    daySelect,
  ])
    await expect(s(page)).toHaveCount(0);
});

test('switched on in Settings > Charts: the options come with the switch, with the pack line and the defaults, and the tab appears', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });

  await openForm(page);
  await vdSwitch(page).click();
  await expect(vdSwitch(page)).toBeChecked();
  // The pack in use, then the school, the ayanamsa, the node, the house system, the dasha system and levels, the year and the day rule.
  await expect(group(page)).toContainText('Chart-data pack in use: Vedic');
  await expect(group(page)).toContainText('vedic-default@1.0.0');
  await expect(schoolSelect(page).locator('option')).toHaveText([
    'Pack default: Common',
    'Common',
    'Yogini dasha',
    'Dignity by the whole sign',
    'Karana as the Surya Siddhanta gives the fixed four',
  ]);
  await expect(ayanamsaSelect(page).locator('option')).toHaveText([
    'Lahiri (Chitrapaksha) (default)',
    'Fagan-Bradley',
    'Raman',
    'Krishnamurti (KP)',
    'J2000',
    'True Citra (Spica at 0° Libra)',
  ]);
  await expect(nodeSelect(page).locator('option')).toHaveText(['True node (default)', 'Mean node']);
  await expect(houseSelect(page).locator('option')).toHaveText(['Whole Sign (default)', 'Equal']);
  await expect(systemSelect(page).locator('option')).toHaveText([
    'Not set (the school decides, else the default)',
    'Vimshottari (120 years)',
    'Yogini (36 years)',
  ]);
  await expect(levelsSelect(page).locator('option')).toHaveText([
    '1',
    '2',
    '3 (default)',
    '4 (not in common use)',
    '5 (not in common use)',
  ]);
  await expect(yearSelect(page).locator('option')).toHaveText([
    'Not set (the pack’s default)',
    'Sidereal year (365.256364 days)',
    'Julian year (365.25 days)',
    'Tropical year (365.2422 days)',
    'Savana year (360 days)',
  ]);
  await expect(daySelect(page).locator('option')).toHaveText([
    'Not set (the school decides, else the default)',
    'Sunrise at the birth place (default)',
    'Midnight (the calendar day)',
  ]);
  await expect(schoolSelect(page)).toHaveValue('');
  await expect(ayanamsaSelect(page)).toHaveValue('lahiri');
  await expect(nodeSelect(page)).toHaveValue('true');
  await expect(houseSelect(page)).toHaveValue('whole-sign');
  await expect(systemSelect(page)).toHaveValue('');
  await expect(levelsSelect(page)).toHaveValue('3');
  await expect(yearSelect(page)).toHaveValue('');
  await expect(daySelect(page)).toHaveValue('');
  // Switched off before saving, they go again (unsaved); switched on, they are back.
  await vdSwitch(page).click();
  await expect(nodeSelect(page)).toHaveCount(0);
  await expect(levelsSelect(page)).toHaveCount(0);
  await vdSwitch(page).click();
  await expect(nodeSelect(page)).toBeVisible();
  await save(page).click();
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await vdSettings(diary)).toEqual({ ...DEFAULTS, enabled: true });

  // The tab, after the three that are always there.
  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
    'Vedic',
  ]);
  await vdTab(page).click();
  await expect(panel(page)).toContainText(FOOTER('vedic'));
});

test('the probe chart (computed, not a published value: Ayodhya, 1990-01-15 12:00 IST) is on the page and in the API: nine grahas, the Ascendant, the houses, the Vimshottari periods, the panchang, sunrise and sunset, hora, choghadiya and the three parts of the day', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);

  // The API first (a failing page must not hide a server fault).
  const r = await apiVd(diary, born.id, AS_OF);
  expect(r).toMatchObject({ status: 'ok', code: null, reason: null });
  const p = r?.payload as VdPayload;
  expect(p.options).toEqual({
    ayanamsa: 'lahiri',
    ayanamsa_degrees: 23.721454,
    node: 'true',
    house_system: 'whole-sign',
    dasha_system: 'vimshottari',
    dasha_levels: 3,
    year_length: 'sidereal',
    day_begins: 'sunrise',
  });
  expect(p.grahas.map((g) => g.body)).toEqual([
    'sun',
    'moon',
    'mars',
    'mercury',
    'jupiter',
    'venus',
    'saturn',
    'rahu',
    'ketu',
  ]);
  const moon = p.grahas[1] as Graha;
  expect(moon).toEqual({
    body: 'moon',
    longitude: 140.90938,
    rashi: 'simha',
    degree: 20.90938,
    nakshatra: 'purva-phalguni',
    pada: 3,
    nakshatra_lord: 'venus',
    retrograde: false,
    house: 5,
    dignity: null,
  });
  expect(p.grahas.map((g) => g.dignity)).toEqual([
    null,
    null,
    'own',
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  expect(p.lagna).toMatchObject({
    status: 'ok',
    longitude: 9.023164,
    rashi: 'mesha',
    nakshatra: 'ashvini',
    pada: 3,
    nakshatra_lord: 'ketu',
  });
  expect(p.houses).toEqual({
    status: 'ok',
    system: 'whole-sign',
    cusps: Array.from({ length: 12 }, (_, i) => i * 30),
  });
  expect(p.dasha).toMatchObject({
    system: 'vimshottari',
    year_length: { id: 'sidereal', days: 365.256364 },
    birth_lord: 'venus',
    balance: { years: 8.635929, days: 3154.328 },
    levels: 3,
  });
  expect(p.dasha.periods.map((x) => [x.lord, x.end])).toEqual(PASS);
  expect(p.dasha.periods[0]?.start).toBe(FIRST_START);
  expect(p.panchang.tithi).toEqual({ index: 20, paksha: 'krishna', name: 'panchami' });
  expect(p.panchang.nakshatra).toEqual({ name: 'purva-phalguni', pada: 3 });
  expect(p.panchang.yoga).toEqual({ index: 4, name: 'saubhagya' });
  expect(p.panchang.karana).toEqual({ index: 39, name: 'kaulava' });
  expect(p.panchang.vara).toEqual({ status: 'ok', day: 'monday', basis: 'sunrise' });
  const day = p.panchang.day;
  if (day.status !== 'ok') throw new Error('the day block is not computed');
  expect([day.sunrise, day.sunset, day.next_sunrise]).toEqual([DAY.sunrise, DAY.sunset, DAY.next]);
  expect(day.hora).toEqual({
    index: 6,
    lord: 'venus',
    start: DAY.hora[0],
    end: DAY.hora[1],
  });
  expect(day.choghadiya).toEqual({
    period: 'day',
    slot: 4,
    name: 'rog',
    start: DAY.slot[0],
    end: DAY.slot[1],
  });
  expect(day.parts).toEqual([
    { id: 'rahu-kaal', start: DAY.rahuKaal[0], end: DAY.rahuKaal[1] },
    { id: 'gulika', start: DAY.gulika[0], end: DAY.gulika[1] },
    { id: 'yamaganda', start: DAY.yamaganda[0], end: DAY.yamaganda[1] },
  ]);
  expect(p.pack).toMatchObject({ pack: 'vedic-default@1.0.0', school: 'default' });
  expect(p.library.swisseph).toEqual(expect.any(String));
  // The names the page shows are the payload's own labels (a stored chart reads without the pack).
  expect(p.labels.vara?.monday).toBe('Soma');
  expect(p.labels.part).toEqual({
    'rahu-kaal': 'Rahu Kaal',
    gulika: 'Gulika',
    yamaganda: 'Yamaganda',
  });
  expect(p.labels.choghadiya?.rog).toBe('Rog');
  const text = r?.rendered_text?.en ?? '';
  expect(text).toContain(
    '| Moon | 140.9094 | Simha | 20.9094 | Purva Phalguni | 3 | Venus | no | 5 | - |',
  );
  expect(text).toContain('| 9.0232 | Mesha | 9.0232 | Ashvini | 3 | Ketu |');
  expect(text).toContain(`| Sunrise | ${DAY.sunrise} |`);
  expect(text).toContain(`| 1 | Venus | ${FIRST_START} | 1998-09-04T14:22:32Z |`);
  expect(text.trimEnd().endsWith(FOOTER('vedic'))).toBe(true);
  expect(text).not.toContain('[phone]');
  expect((await detail(diary, born.id)).derived_charts.map((s) => s.provider_id)).toContain(
    'vedic',
  );

  // The page: the same facts, one value to a cell.
  await openVd(page, born.id);
  const he = panel(page);
  await expect(block(page, 'grahas').locator('tbody tr')).toHaveCount(9);
  for (const g of GRAHAS) await expect(row(page, 'grahas', g.join(' ')), g[0]).toBeVisible();
  // Each value has a cell of its own (the redaction trap of status 8.4).
  await expect(block(page, 'grahas').locator('tbody tr').nth(1).locator('td')).toHaveText([
    '140.9094',
    'Simha',
    '20.9094',
    'Purva Phalguni',
    '3',
    'Venus',
    'no',
    '5',
    '-',
  ]);
  // The Ascendant and the twelve houses (whole sign: the sign starts).
  for (const [label, value] of [
    ['Sidereal longitude', '9.0232'],
    ['Rashi', 'Mesha'],
    ['Degrees in the rashi', '9.0232'],
    ['Nakshatra', 'Ashvini'],
    ['Pada', '3'],
    ['Lord', 'Ketu'],
  ] as const)
    await expect(row(page, 'lagna', `${label} ${value}`)).toBeVisible();
  await expect(block(page, 'houses').locator('tbody tr')).toHaveCount(12);
  await expect(block(page, 'houses').getByRole('table')).toHaveAccessibleName(
    'Houses (Whole Sign)',
  );
  await expect(row(page, 'houses', '1 0.0000 Mesha 0.0000')).toBeVisible();
  await expect(row(page, 'houses', '5 120.0000 Simha 0.0000')).toBeVisible();
  await expect(row(page, 'houses', '10 270.0000 Makara 0.0000')).toBeVisible();
  await expect(row(page, 'houses', '12 330.0000 Meena 0.0000')).toBeVisible();
  // The dasha: the facts, the first period with the balance, the sub-periods of the first period (levels 1 and 2, 9 + 81 rows).
  await expect(row(page, 'dasha-facts', 'System Vimshottari')).toBeVisible();
  await expect(row(page, 'dasha-facts', 'Year length sidereal, 365.256364 days')).toBeVisible();
  await expect(row(page, 'dasha-facts', 'Lord at birth Venus')).toBeVisible();
  await expect(
    row(page, 'dasha-facts', 'Balance at birth 8.635929 years, 3154.328 days'),
  ).toBeVisible();
  await expect(block(page, 'dasha')).toContainText(
    'The first period began before the birth: its start is where the whole period began, and the balance is what was left of it at birth.',
  );
  await expect(
    block(page, 'dasha').getByRole('table', { name: 'Levels 1 and 2' }).locator('tbody tr'),
  ).toHaveCount(90);
  await expect(row(page, 'dasha', `1 Venus ${FIRST_START} 1998-09-04T14:22:32Z`)).toBeVisible();
  for (const [lord, end] of PASS.slice(1)) {
    const at = PASS.findIndex(([l]) => l === lord);
    const start = PASS[at - 1]?.[1];
    await expect(
      row(page, 'dasha', `1 ${lord[0]?.toUpperCase()}${lord.slice(1)} ${start} ${end}`),
    ).toBeVisible();
  }
  await expect(row(page, 'dasha', `2 Venus ${FIRST_START} 1982-01-03T23:49:48Z`)).toBeVisible();
  await expect(
    row(page, 'dasha', '2 Jupiter 1988-11-03T21:52:26Z 1991-07-05T22:16:52Z'),
  ).toBeVisible();
  // Level 3 is one group for each period of the first level, built when opened.
  await expect(block(page, 'dasha').locator('details')).toHaveCount(9);
  const first = block(page, 'dasha').locator('details').first();
  await first.getByText('Level 3, Venus').click();
  await expect(first.locator('tbody tr')).toHaveCount(81);
  await expect(first.locator('tbody tr').first().locator('td').first()).toHaveText('3');
  // The periods running at the read-as-of date: one row for each level of the chosen depth (3), each holding the as-of instant.
  const now = await payloadOf(diary, born.id, null); // today, as the page reads it
  const chain = now.dasha.running?.chain ?? [];
  expect(chain.map((c) => c.level)).toEqual([1, 2, 3]);
  for (const c of chain) {
    expect(c.start <= (now.dasha.running?.as_of ?? '')).toBe(true);
    expect((now.dasha.running?.as_of ?? '') < c.end).toBe(true);
  }
  await expect(block(page, 'running').locator('tbody tr')).toHaveCount(4); // the as-of row and the three levels
  await expect(row(page, 'running', `As of (UTC) ${now.dasha.running?.as_of}`)).toBeVisible();
  for (const c of chain)
    await expect(
      row(
        page,
        'running',
        `${c.level} ${c.lord[0]?.toUpperCase()}${c.lord.slice(1)} ${c.start} ${c.end}`,
      ),
    ).toBeVisible();
  // The panchang of the moment of birth: names and numbers, one to a cell.
  for (const [label, value] of [
    ['Tithi', 'Panchami'],
    ['Tithi number', '20'],
    ['Paksha', 'Krishna'],
    ['Nakshatra', 'Purva Phalguni'],
    ['Pada', '3'],
    ['Yoga', 'Saubhagya'],
    ['Yoga number', '4'],
    ['Karana', 'Kaulava'],
    ['Karana number', '39'],
    ['Weekday', 'Monday'],
    ['Vara', 'Soma'],
  ] as const)
    await expect(row(page, 'panchang', `${label} ${value}`), label).toBeVisible();
  // The day at the birth place: sunrise, sunset, the next sunrise, then the names (hora, choghadiya, the three parts).
  await expect(row(page, 'day', `Sunrise (UTC) ${DAY.sunrise}`)).toBeVisible();
  await expect(row(page, 'day', `Sunset (UTC) ${DAY.sunset}`)).toBeVisible();
  await expect(row(page, 'day', `Next sunrise (UTC) ${DAY.next}`)).toBeVisible();
  await expect(row(page, 'day', dayRow('Hora 6, Venus', DAY.hora))).toBeVisible();
  await expect(row(page, 'day', dayRow('Choghadiya, day slot 4, Rog', DAY.slot))).toBeVisible();
  await expect(row(page, 'day', dayRow('Rahu Kaal', DAY.rahuKaal))).toBeVisible();
  await expect(row(page, 'day', dayRow('Gulika', DAY.gulika))).toBeVisible();
  await expect(row(page, 'day', dayRow('Yamaganda', DAY.yamaganda))).toBeVisible();
  // The pack line, the options in force and the fixed footer.
  await expect(he).toContainText(
    'Chart-data pack: vedic-default@1.0.0; School: Common; Ayanamsa: Lahiri (Chitrapaksha), 23.721454; Node: True node; House system: Whole Sign; Day begins: Sunrise at the birth place; Ephemeris: astronomy-engine',
  );
  await expect(he).toContainText(FOOTER('vedic'));
  // The tab stays a Table until "Picture and table" is chosen: no figure. The Print view link and "Save as a picture" are on the tab
  // since MM.5f (the squares; docs/adr/0131), so those two flip from the 5a "none" to one each; mm-vedic-pictures.spec.ts holds them.
  await expect(he.locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  await expect(he.getByRole('link', { name: 'Print view' })).toHaveCount(1);
  await expect(he.getByRole('button', { name: 'Save as a picture' })).toHaveCount(1);
  await expect(he.getByRole('note').filter({ hasText: 'Not shown yet' })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a date-only birth shows the typed state for BIRTH_TIME_UNKNOWN with the exact fix, and no birth is a typed state too', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await needSwiss(diary);
  const dateOnly = await person(diary, 'Dee Dateonly', { birth: DATE_ONLY });
  const none = await person(diary, 'Nora Nobirth', { birth: null });
  await on(diary);

  await openApp(page, `/entities/${dateOnly.id}`);
  await expect(vdTab(page)).toHaveText('Vedic (not shown)');
  await vdTab(page).click();
  const note = panel(page).getByRole('note');
  await expect(note).toContainText('Not shown yet');
  await expect(note).toContainText(
    'The time of birth is not known. The Moon, the Ascendant and the dasha depend on it, so add the time of birth (exact or approximate) to see this chart; Seshatlas never guesses one.',
  );
  await expect(note.getByRole('link')).toHaveText(['Add a time of birth: the chart needs it']);
  await expect(
    note.getByRole('link', { name: 'Add a time of birth: the chart needs it' }),
  ).toHaveAttribute('href', `/entities/${dateOnly.id}/edit#birth`);
  await expect(panel(page).locator('[data-section]')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await apiVd(diary, dateOnly.id)).toMatchObject({
    status: 'not_computable',
    code: 'BIRTH_TIME_UNKNOWN',
    reason: 'birth_time_unknown',
    payload: null,
  });
  expect(await serious(page), 'the typed state').toEqual([]);

  expect(await apiVd(diary, none.id)).toMatchObject({
    status: 'not_computable',
    code: 'BIRTH_REQUIRED',
    reason: 'birth_missing',
    payload: null,
  });
  // Giving the time (the fix the link names) gives the chart, with nothing guessed in between.
  await diary.send('PATCH', `/api/entities/${dateOnly.id}`, { birth: PROBE });
  expect(await apiVd(diary, dateOnly.id)).toMatchObject({ status: 'ok' });
});

test('a birth with no place (probe values: computed, not a published value) keeps the sidereal positions, nakshatras, dasha and panchang and says why there are no houses, no Ascendant and no sunrise-derived parts; no civil weekday takes the place of the sunrise one', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const placed = await person(diary, 'Pia Placed', { birth: PROBE });
  const bare = await person(diary, 'Una Unplaced', { birth: NO_PLACE });
  await on(diary);

  // The API: the place-free parts equal those of the placed chart (computed, not a published value), the place parts say why.
  const a = await payloadOf(diary, placed.id);
  const b = await payloadOf(diary, bare.id);
  const noHouse = (gs: Graha[]) => gs.map(({ house: _h, ...g }) => g);
  expect(noHouse(b.grahas)).toEqual(noHouse(a.grahas));
  expect(b.grahas.map((g) => g.house)).toEqual(Array(9).fill(null));
  expect(b.dasha).toEqual(a.dasha);
  for (const k of ['tithi', 'nakshatra', 'yoga', 'karana'] as const)
    expect(b.panchang[k], k).toEqual(a.panchang[k]);
  const missing = { status: 'unavailable', reason: 'location_required' };
  expect(b.lagna).toEqual(missing);
  expect(b.houses).toEqual(missing);
  expect(b.panchang.vara).toEqual(missing);
  expect(b.panchang.day).toEqual(missing);
  const text = (await apiVd(diary, bare.id, AS_OF))?.rendered_text?.en ?? '';
  expect(text).toContain('Not shown: the birth place (latitude and longitude) is not known');
  expect(text).not.toMatch(/Monday|Soma/);
  expect(text).not.toContain('Mesha');

  // The page: the same, in words, with the way to the fix.
  await openVd(page, bare.id);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(vdTab(page)).toHaveText('Vedic');
  await expect(block(page, 'grahas').locator('tbody tr')).toHaveCount(9);
  await expect(
    row(page, 'grahas', 'Moon 140.9094 Simha 20.9094 Purva Phalguni 3 Venus no - -'),
  ).toBeVisible();
  await expect(
    row(page, 'grahas', 'Mars 236.0245 Vrischika 26.0245 Jyeshtha 3 Mercury no - Own'),
  ).toBeVisible();
  await expect(row(page, 'dasha-facts', 'Lord at birth Venus')).toBeVisible();
  await expect(row(page, 'panchang', 'Tithi Panchami')).toBeVisible();
  await expect(row(page, 'panchang', 'Yoga Saubhagya')).toBeVisible();
  const why = 'Not shown: this part needs the birth place (latitude and longitude).';
  await expect(block(page, 'lagna')).toContainText(why);
  await expect(block(page, 'lagna').getByRole('table')).toHaveCount(0);
  await expect(
    block(page, 'lagna').getByRole('link', {
      name: 'Add a birth place for the Ascendant, the houses and the sunrise',
    }),
  ).toBeVisible();
  await expect(block(page, 'houses')).toContainText(why);
  await expect(block(page, 'houses').getByRole('table')).toHaveCount(0);
  // The weekday that begins at sunrise is not shown, and is not replaced by the civil one; the day block says the same.
  await expect(row(page, 'panchang', `Weekday ${why}`)).toBeVisible();
  await expect(row(page, 'panchang', /^Vara /)).toHaveCount(0);
  await expect(panel(page)).not.toContainText('Monday');
  await expect(block(page, 'day')).toContainText(why);
  await expect(block(page, 'day').getByRole('table')).toHaveCount(0);
  await expect(panel(page)).not.toContainText('Sunrise (UTC)');
  await expect(panel(page)).toContainText(FOOTER('vedic'));

  // The way out the option names: with the day beginning at midnight the weekday needs no place (the person's own rule), the rest stays.
  await vd(diary, { day_begins: 'midnight' });
  expect((await payloadOf(diary, bare.id)).panchang.vara).toEqual({
    status: 'ok',
    day: 'monday',
    basis: 'midnight',
  });
  expect((await payloadOf(diary, bare.id)).panchang.day).toEqual(missing);
  await openVd(page, bare.id);
  await expect(row(page, 'panchang', 'Weekday Monday')).toBeVisible();
  await expect(block(page, 'day')).toContainText(why);
});

test('switched off again (probe values: computed, not a published value): the tab, the API state and a stored snapshot are gone from every reader; on again restores the same chart', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);
  await openVd(page, born.id); // the tab is remembered as the last one looked at, and the entry's snapshot is stored
  await expect(panel(page)).toContainText(FOOTER('vedic'));
  const first = await payloadOf(diary, born.id);
  expect((await detail(diary, born.id)).derived_charts.map((s) => s.provider_id)).toContain(
    'vedic',
  );

  await vd(diary, { enabled: false });
  expect(await apiVd(diary, born.id)).toBeUndefined();
  const d = await detail(diary, born.id);
  expect(d.chart_states.map((s) => s.provider_id)).not.toContain('vedic');
  expect(
    d.derived_charts.map((s) => s.provider_id),
    'a stored snapshot of a system that is off',
  ).not.toContain('vedic');

  await page.reload();
  await expect(tabs(page)).toHaveCount(3);
  await expect(section(page)).not.toContainText('Vedic');
  await expect(panel(page)).toBeVisible(); // another tab took its place; the page did not break
  await expect(panel(page)).not.toContainText('Panchang');
  // The switch in Settings agrees, and the options are gone with it.
  await openApp(page, '/settings#charts');
  await expect(vdSwitch(page)).not.toBeChecked();
  await expect(nodeSelect(page)).toHaveCount(0);
  await expect(levelsSelect(page)).toHaveCount(0);
  expect(await vdSettings(diary)).toEqual(DEFAULTS);

  // On again: the same chart comes back, byte for byte.
  await on(diary);
  await openVd(page, born.id);
  await expect(row(page, 'panchang', 'Tithi Panchami')).toBeVisible();
  expect(await payloadOf(diary, born.id)).toEqual(first);
  await openApp(page, '/settings#charts');
  await expect(vdSwitch(page)).toBeChecked();
});

test('the options round trip (values: computed, not a published value) through the form and through the settings route (PATCH /api/settings/charts): ayanamsa, node, house system, dasha system, levels, year length, day begins and school; what the provider does not offer is refused', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);
  const first = await payloadOf(diary, born.id);
  const grahaOf = (p: VdPayload, body: string) => p.grahas.find((g) => g.body === body) as Graha;

  // The form: choose, Save, the server holds it, the form shows it again after a reload (the ayanamsa stays Lahiri: the node, the
  // houses, the dasha and the day rule are the ones whose effect is pinned below; computed, not a published value).
  await openForm(page);
  await nodeSelect(page).selectOption('mean');
  await houseSelect(page).selectOption('equal');
  await systemSelect(page).selectOption('yogini');
  await levelsSelect(page).selectOption('4');
  await yearSelect(page).selectOption('julian');
  await daySelect(page).selectOption('midnight');
  await save(page).click();
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await vdSettings(diary)).toEqual({
    ...DEFAULTS,
    enabled: true,
    node: 'mean',
    house_system: 'equal',
    dasha_system: 'yogini',
    dasha_levels: 4,
    year_length: 'julian',
    day_begins: 'midnight',
  });
  await openForm(page);
  await expect(ayanamsaSelect(page)).toHaveValue('lahiri');
  await expect(nodeSelect(page)).toHaveValue('mean');
  await expect(houseSelect(page)).toHaveValue('equal');
  await expect(systemSelect(page)).toHaveValue('yogini');
  await expect(levelsSelect(page)).toHaveValue('4');
  await expect(yearSelect(page)).toHaveValue('julian');
  await expect(daySelect(page)).toHaveValue('midnight');
  const set = await payloadOf(diary, born.id);
  expect(set.options).toMatchObject({
    node: 'mean',
    house_system: 'equal',
    dasha_system: 'yogini',
    dasha_levels: 4,
    year_length: 'julian',
    day_begins: 'midnight',
  });
  expect([grahaOf(set, 'rahu').nakshatra, grahaOf(set, 'rahu').pada]).toEqual(['dhanishta', 1]);
  expect([grahaOf(set, 'sun').house, grahaOf(set, 'venus').house]).toEqual([9, 9]); // the whole-sign houses were 10 and 10
  expect(set.panchang.vara).toEqual({ status: 'ok', day: 'monday', basis: 'midnight' });
  expect(set.dasha.system).toBe('yogini');
  expect(set.dasha.year_length).toEqual({ id: 'julian', days: 365.25 });
  // One cycle of 36 years from the Ulka period that began before the birth ends in 2022: the read-as-of date (2026) lies after it.
  expect(set.dasha.periods).toHaveLength(8);
  expect(set.dasha.running).toBeNull();
  await openVd(page, born.id);
  await expect(row(page, 'dasha-facts', 'System Yogini')).toBeVisible();
  await expect(row(page, 'dasha-facts', 'Year length julian, 365.25 days')).toBeVisible();
  await expect(row(page, 'panchang', 'Weekday Monday')).toBeVisible();
  await expect(block(page, 'running')).toContainText(
    'None: the read-as-of date falls outside the periods listed above.',
  );
  await expect(block(page, 'running').getByRole('table')).toHaveCount(0);
  await expect(panel(page)).toContainText(
    'Node: Mean node; House system: Equal; Day begins: Midnight (the calendar day)',
  );

  // The route the form uses: the Vimshottari table again with four levels (the finer ones are marked "not in common use"), then five.
  await vd(diary, { dasha_system: 'vimshottari', dasha_levels: 4 });
  const four = await payloadOf(diary, born.id, null);
  expect(four.dasha.running?.chain.map((c) => c.level)).toEqual([1, 2, 3, 4]);
  await openVd(page, born.id);
  await expect(block(page, 'running').locator('tbody tr')).toHaveCount(5); // the as-of row and four levels
  await expect(block(page, 'running').locator('tbody tr').last().locator('td').first()).toHaveText(
    '4, not in common use',
  );
  await vd(diary, {
    ayanamsa: 'lahiri',
    node: 'true',
    house_system: 'whole-sign',
    dasha_system: null,
    dasha_levels: 5,
    year_length: null,
    day_begins: null,
  });
  const five = await payloadOf(diary, born.id);
  expect(five.dasha.levels).toBe(5);
  expect(five.dasha.running?.chain).toHaveLength(5);
  const depth = (xs: Period[]): number =>
    xs.length === 0 ? 0 : 1 + depth(xs.flatMap((x) => x.sub ?? []));
  expect(
    depth(five.dasha.periods),
    'the stored tree stops at level 3 whatever the levels asked for',
  ).toBe(3);
  expect(five.dasha.periods.flatMap((x) => x.sub ?? []).flatMap((x) => x.sub ?? [])).toHaveLength(
    729,
  );
  await vd(diary, { ayanamsa: 'j2000' });
  const j = grahaOf(await payloadOf(diary, born.id), 'moon');
  expect([j.nakshatra, j.pada]).toEqual(['hasta', 2]);
  await vd(diary, { ayanamsa: 'fagan-bradley' });
  const fb = await payloadOf(diary, born.id);
  expect(fb.options).toMatchObject({ ayanamsa: 'fagan-bradley' });
  expect(fb.options.ayanamsa_degrees).toBeCloseTo(24.60465, 4);
  expect([grahaOf(fb, 'moon').nakshatra, grahaOf(fb, 'moon').pada]).toEqual(['purva-phalguni', 3]);
  await vd(diary, { ayanamsa: 'lahiri' });
  await vd(diary, { school: 'yogini' });
  const yogini = await payloadOf(diary, born.id);
  expect(yogini.pack.school).toBe('yogini');
  expect(yogini.dasha.system).toBe('yogini');
  await vd(diary, { school: 'sign-wide' });
  expect((await payloadOf(diary, born.id)).pack.school).toBe('sign-wide');
  await vd(diary, { school: 'surya-siddhanta-karana' });
  const ss = await payloadOf(diary, born.id);
  expect(ss.pack.school).toBe('surya-siddhanta-karana');
  expect(ss.panchang.karana).toEqual({ index: 39, name: 'kaulava' }); // karana 39 is movable: only 59 and 60 differ
  await vd(diary, { enabled: true });
  expect((await vdSettings(diary)).school).toBe('surya-siddhanta-karana');

  // Refused: an unsupported house system, a value outside a closed list, a dasha system and a year length the pack lacks, a school it
  // lacks; each says so and nothing changes.
  const before = await vdSettings(diary);
  const patch = (body: Record<string, unknown>) =>
    diary.raw('PATCH', '/api/settings/charts', { vedic: body });
  for (const body of [
    { house_system: 'placidus' },
    { house_system: 'koch' },
    { node: 'sideways' },
    { ayanamsa: 'tropical' },
    { dasha_levels: 6 },
    { day_begins: 'noon' },
  ]) {
    const res = await patch(body);
    expect(res.status(), JSON.stringify(body)).toBe(422);
  }
  const system = await patch({ dasha_system: 'ashtottari' });
  expect(system.status()).toBe(422);
  expect(await system.text()).toContain('OPTION_INVALID');
  const year = await patch({ year_length: 'no-such-year' });
  expect(year.status()).toBe(422);
  expect(await year.text()).toContain('OPTION_INVALID');
  const school = await patch({ school: 'no-such-school' });
  expect(school.status()).toBe(422);
  expect(await school.text()).toContain('CHART_SCHOOL_UNKNOWN');
  expect(await vdSettings(diary)).toEqual(before);

  // Cleared: the options go back to the unset state and the payload is the first payload again, byte for byte (the same as-of day).
  await vd(diary, {
    ayanamsa: 'lahiri',
    node: 'true',
    house_system: 'whole-sign',
    dasha_system: null,
    dasha_levels: 3,
    year_length: null,
    day_begins: null,
    school: null,
  });
  expect(await vdSettings(diary)).toEqual({ ...DEFAULTS, enabled: true });
  await openForm(page);
  await expect(schoolSelect(page)).toHaveValue('');
  await expect(nodeSelect(page)).toHaveValue('true');
  await expect(levelsSelect(page)).toHaveValue('3');
  await expect(daySelect(page)).toHaveValue('');
  expect(await payloadOf(diary, born.id)).toEqual(first);
});

test('the page (probe values: computed, not a published value) has no good, bad or auspicious word and no gloss of a dignity, a choghadiya or a day-part name: the tab, the Settings group and the stored text', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);

  await openVd(page, born.id);
  await expect(row(page, 'day', dayRow('Choghadiya, day slot 4, Rog', DAY.slot))).toBeVisible();
  await block(page, 'dasha').locator('details').first().getByText('Level 3, Venus').click();
  const tab = await tabText(page);
  expect(tab, 'the tab, as text').toContain('Own');
  expect(tab).not.toMatch(EN_REFUSED);
  expect(tab).not.toMatch(GLOSS);
  // The names stand alone: the dignity cell is the name and nothing else, the slot and the three parts are a name and two instants.
  await expect(block(page, 'grahas').locator('tbody tr').nth(2).locator('td').last()).toHaveText(
    'Own',
  );
  await expect(row(page, 'day', dayRow('Rahu Kaal', DAY.rahuKaal))).toBeVisible();
  await expect(row(page, 'day', dayRow('Choghadiya, day slot 4, Rog', DAY.slot))).toBeVisible();
  // The words around the tab: the tab label, the language note and the buttons.
  expect((await section(page).textContent()) ?? '').not.toMatch(EN_REFUSED);

  await openForm(page);
  const words = await groupText(page);
  expect(words, 'the Settings group, as text').toContain('Show Vedic');
  expect(words).not.toMatch(EN_REFUSED);
  expect(words).not.toMatch(GLOSS);
  // What the pack supplies (a school's name, a row's name and its source note) is held to the judgement words only: a source may say "gives".
  for (const o of await group(page).locator('option').allTextContents()) {
    expect(o, 'an option label').not.toMatch(JUDGEMENT);
    expect(o, 'an option label').not.toMatch(GLOSS);
  }
  for (const [s, ids] of [
    [yearSelect(page), ['sidereal', 'julian', 'tropical', 'savana']],
    [systemSelect(page), ['vimshottari', 'yogini']],
    [schoolSelect(page), ['default', 'yogini', 'sign-wide', 'surya-siddhanta-karana']],
  ] as const)
    for (const id of ids) {
      await s.selectOption(id);
      const shown = await groupText(page);
      expect(shown, `the group with ${id} chosen`).not.toMatch(JUDGEMENT);
      expect(shown, `the group with ${id} chosen`).not.toMatch(GLOSS);
    }

  // The stored texts of every language, and the payload, are free of them too.
  const r = await apiVd(diary, born.id, AS_OF);
  const texts = Object.entries(r?.rendered_text ?? {});
  expect(texts.length).toBeGreaterThan(0);
  for (const [lang, t] of texts) {
    expect(t, lang).not.toMatch(lang === 'en' ? EN_REFUSED : ZH_REFUSED);
    expect(t, lang).not.toMatch(GLOSS);
    expect(t.trimEnd().endsWith(FOOTER('vedic')) || lang !== 'en', lang).toBe(true);
  }
  expect(JSON.stringify(r?.payload)).not.toMatch(EN_REFUSED);
  expect(JSON.stringify(r?.payload)).not.toMatch(GLOSS);
});

test('copy as text (probe values: computed, not a published value): the clipboard holds the server text with the footer and no [phone], under the default profile and under pseudonymize with birth data kept; strip is refused; the places the export may not carry are left out in words; each copy is recorded', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the clipboard (a Chromium permission)');
  test.setTimeout(240_000);
  await needSwiss(diary);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);
  const exports = async () => (await detail(diary, born.id)).left_system.exports.length;
  const copyRaw = () =>
    diary.raw('POST', `/api/entities/${born.id}/charts/copy`, {
      provider_id: 'vedic',
      language: 'en',
    });
  const common = (copied: string) => {
    expect(copied).toContain(
      '| Moon | 140.9094 | Simha | 20.9094 | Purva Phalguni | 3 | Venus | no |',
    );
    expect(copied).toContain('| Tithi | Panchami, 20 |');
    expect(copied).toContain('| Yoga | Saubhagya, 4 |');
    expect(copied).toContain('| Karana | Kaulava, 39 |');
    expect(copied).toContain(`| 1 | Venus | ${FIRST_START} | 1998-09-04T14:22:32Z |`);
    expect(copied).toContain('- Balance at birth: 8.635929 years, 3154.328 days');
    expect(copied).not.toContain('[phone]');
    expect(copied).not.toMatch(EN_REFUSED);
    expect(copied.trimEnd().endsWith(FOOTER('vedic'))).toBe(true);
  };
  const withPlace = (copied: string) => {
    common(copied);
    expect(copied).toContain(
      '| Moon | 140.9094 | Simha | 20.9094 | Purva Phalguni | 3 | Venus | no | 5 | - |',
    );
    expect(copied).toContain('| 9.0232 | Mesha | 9.0232 | Ashvini | 3 | Ketu |');
    expect(copied).toContain('| 5 | 120.0000 | Simha | 0.0000 |');
    expect(copied).toContain(`| Sunrise | ${DAY.sunrise} |`);
    expect(copied).toContain(`| Sunset | ${DAY.sunset} |`);
    expect(copied).toContain('| Weekday | Monday, Soma |');
    expect(copied).toContain(`| Hora 6, Venus | ${DAY.hora[0]} | ${DAY.hora[1]} |`);
    expect(copied).toContain(`| Choghadiya, day slot 4, Rog | ${DAY.slot[0]} | ${DAY.slot[1]} |`);
    expect(copied).toContain(`| Rahu Kaal | ${DAY.rahuKaal[0]} | ${DAY.rahuKaal[1]} |`);
    expect(copied).not.toContain(NOT_SHOWN);
  };

  // The default profile (no redaction): the clipboard is the server's text.
  await openVd(page, born.id);
  const served = (await apiVd(diary, born.id))?.rendered_text?.en;
  const plain = await copyText(page);
  expect(plain).toBe(served);
  withPlace(plain);
  expect(await exports()).toBe(1);
  expect((await detail(diary, born.id)).left_system.exports[0]).toMatchObject({
    chart_ref: { kind: 'entity_chart', providers: ['vedic'] },
  });

  // pseudonymize with the birth data and the places kept: the layout of the render keeps every instant and number from reading as a
  // telephone number (status 8.4).
  await redaction(diary, 'pseudonymize', true);
  await openVd(page, born.id);
  const pseudo = await copyText(page);
  withPlace(pseudo);
  expect(await exports()).toBe(2);

  // pseudonymize with the places NOT kept: the place gate. The Ascendant, the houses, the weekday that begins at sunrise and the whole
  // day are left out, in words, four times; no house number, no sunrise and no civil weekday is put in their place.
  await redaction(diary, 'pseudonymize', false);
  await openVd(page, born.id);
  const noPlace = await copyText(page);
  common(noPlace);
  expect(noPlace.split(NOT_SHOWN).length - 1, 'lagna, houses, weekday, day').toBe(4);
  expect(noPlace).not.toMatch(/Mesha|01:21:32|11:59:41|Rahu Kaal|Gulika|Yamaganda|Monday|Soma/);
  expect(noPlace).toContain(
    '| Moon | 140.9094 | Simha | 20.9094 | Purva Phalguni | 3 | Venus | no | - | - |',
  );
  expect(noPlace).toContain(
    '| Mars | 236.0245 | Vrischika | 26.0245 | Jyeshtha | 3 | Mercury | no | - | Own |',
  );
  expect(await exports()).toBe(3);
  // The page itself is the owner's: it still shows the place parts (nothing of the gate reaches it).
  await expect(row(page, 'day', `Sunrise (UTC) ${DAY.sunrise}`)).toBeVisible();
  await expect(row(page, 'lagna', 'Rashi Mesha')).toBeVisible();

  // Day begins at midnight: the weekday needs no place (the person's own rule), the other three place parts are still left out.
  await vd(diary, { day_begins: 'midnight' });
  await openVd(page, born.id);
  const midnight = await copyText(page);
  common(midnight);
  expect(midnight.split(NOT_SHOWN).length - 1, 'lagna, houses, day').toBe(3);
  expect(midnight).toContain('| Weekday | Monday, Soma |');
  expect(midnight).not.toMatch(/01:21:32|Mesha/);
  expect(await exports()).toBe(4);
  await vd(diary, { day_begins: null });

  // strip: the page offers the copy (it does not know the profile), the server refuses and says so; nothing is recorded.
  await diary.updateSettings({ redaction_defaults: { clipboard: 'strip', file: 'strip' } });
  const refused = await copyRaw();
  expect(refused.ok()).toBe(false);
  expect(await refused.text()).toContain('CHARTS_WITHHELD');
  expect(await refused.text()).not.toContain('Purva Phalguni');
  expect(await refused.text()).not.toContain('140.9094');
  await openVd(page, born.id);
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
  expect(await exports()).toBe(4);
});

const FOUR = [
  { name: /^紫微斗数/, footer: FOOTER('ziwei') },
  { name: /^八字/, footer: FOOTER('bazi') },
  { name: /^Western natal/, footer: FOOTER('western-astrology') },
  { name: /^Vedic/, footer: FOOTER('vedic') },
] as const;

test('keyboard only (probe values: computed, not a published value): the Settings group (Space on the switch, then every select by its keys, Save by Enter) and the four tabs (arrows, wrap, Home, End) work, and the group and the tab pass axe in light and dark', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });

  // The group: Space turns it on, one stop on the pack link, then the school, the ayanamsa, the node, the house system, the dasha system,
  // the levels, the year length and the day rule, in the order of the form.
  await openForm(page);
  await vdSwitch(page).focus();
  await page.keyboard.press('Space');
  await expect(vdSwitch(page)).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(group(page).getByRole('link', { name: /pack/i })).toBeFocused();
  for (const [s, typed, value] of [
    [schoolSelect, 'Dignity', 'sign-wide'],
    [ayanamsaSelect, 'Fagan', 'fagan-bradley'],
    [nodeSelect, 'Mean', 'mean'],
    [houseSelect, 'Equal', 'equal'],
    [systemSelect, 'Vim', 'vimshottari'],
    [levelsSelect, '5', '5'],
    [yearSelect, 'Julian', 'julian'],
    [daySelect, 'Midnight', 'midnight'],
  ] as const) {
    await page.keyboard.press('Tab');
    await expect(s(page)).toBeFocused();
    await page.keyboard.type(typed);
    await expect(s(page)).toHaveValue(value);
  }
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Settings group, ${scheme}`).toEqual([]);
  }
  await save(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await vdSettings(diary)).toEqual({
    enabled: true,
    ayanamsa: 'fagan-bradley',
    node: 'mean',
    house_system: 'equal',
    dasha_system: 'vimshottari',
    dasha_levels: 5,
    year_length: 'julian',
    day_begins: 'midnight',
    school: 'sign-wide',
  });
  await page.emulateMedia({ colorScheme: 'light' });

  // The tabs: Tab leads from the controls above into the tablist, to ONE stop: the selected tab.
  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveCount(4);
  await expect(tabs(page).filter({ hasText: '(not shown)' })).toHaveCount(0);
  await expect(section(page).locator('.sk')).toHaveCount(0);
  await section(page).getByRole('button', { name: 'Today' }).focus();
  const onTab = () => page.evaluate(() => document.activeElement?.getAttribute('role') === 'tab');
  for (let i = 0; i < 12 && !(await onTab()); i++) await page.keyboard.press('Tab');
  expect(await onTab(), 'Tab reaches the tablist').toBe(true);
  await expect(section(page).locator('[role="tab"][tabindex="0"]')).toHaveCount(1);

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
  await tabs(page).first().focus();
  await page.keyboard.press('Home');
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
  // Tab goes on into the panel (one stop), and Shift+Tab comes back to the selected tab.
  await page.keyboard.press('Tab');
  await expect(panel(page)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await at(3);

  await expect(row(page, 'panchang', 'Tithi Panchami')).toBeVisible();
  await expect(panel(page)).toContainText('Ayanamsa: Fagan-Bradley, 24.6046');
  await expect(panel(page)).toContainText(
    'Node: Mean node; House system: Equal; Day begins: Midnight (the calendar day)',
  );
  await expect(block(page, 'running').locator('tbody tr')).toHaveCount(6); // the as-of row and five levels
  // The level-3 groups are collapsed controls: they open with the keyboard too.
  const summary = block(page, 'dasha').locator('details > summary').first();
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(
    block(page, 'dasha').locator('details').first().locator('tbody tr').first(),
  ).toBeVisible();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Vedic tab, ${scheme}`).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the Settings group and the tab (probe values: computed, not a published value) do not scroll sideways, keep the two-column tables inside the screen, and pass axe in light and dark', async ({
    page,
    diary,
  }) => {
    test.setTimeout(180_000);
    await needSwiss(diary);
    const born = await person(diary, 'Vera Probe', { birth: PROBE });
    await on(diary);
    await vd(diary, { school: 'sign-wide', node: 'mean', dasha_levels: 5 });

    await openForm(page);
    await expect(nodeSelect(page)).toBeVisible();
    await expect(schoolSelect(page)).toBeVisible();
    await expect(daySelect(page)).toBeVisible();
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Settings group on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'Settings group on a phone, dark').toEqual([]);
    await page.emulateMedia({ colorScheme: 'light' });

    await openApp(page, `/entities/${born.id}`);
    await expect(tabs(page)).toHaveCount(4);
    const tablist = section(page).getByRole('tablist');
    expect(await tablist.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await fitsWidth(page)).toBe(true);
    await vdTab(page).click();
    await expect(row(page, 'panchang', 'Tithi Panchami')).toBeVisible();
    await expect(row(page, 'day', `Sunrise (UTC) ${DAY.sunrise}`)).toBeVisible();
    await expect(panel(page)).toContainText(FOOTER('vedic'));
    // The two-column tables wrap their words and stay inside the screen; the wide ones (grahas, houses, periods, parts of the day)
    // scroll inside their own region, which axe checks for a name and the keyboard (the page itself never scrolls sideways).
    expect(
      await panel(page)
        .locator('table.kv')
        .evaluateAll((ts) => ts.every((t) => t.getBoundingClientRect().right <= window.innerWidth)),
    ).toBe(true);
    expect(await panel(page).locator('table.kv').count()).toBeGreaterThanOrEqual(4);
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Vedic tab on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'Vedic tab on a phone, dark').toEqual([]);
  });
});
