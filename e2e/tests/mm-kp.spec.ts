// MM.5c (SPEC §12.17, contract 5.9 item 9 and 6.6 "5c KP") in the browser: the KP tab is off until its switch (`charts.kp.enabled`) is on;
// then, for the probe below, it shows the nine bodies and, with a birth place, the twelve Placidus cusps, each with its sign, degrees,
// nakshatra and the four lords (sign, star, sub and sub-sub), as two small tables with the fixed footer, a Table first and no picture until
// "Picture and table" is chosen (MM.D wave 3: the Print view link and Save as a picture are on the tab since).
// Names and numbers only: the page carries no signification, no significator, no ruling planet, no row number, no house of a body and no
// word the product refuses (P2). The same facts are read from the API (`GET /api/entities/:id/charts`) first, so that a failing page
// cannot hide a server fault. A birth with no place keeps the nine bodies and says that the cusps need a place, with the link to the fix;
// a date-only birth is the typed state for BIRTH_TIME_UNKNOWN. The options (the node, the sub-sub level) round trip through the form and
// the settings route and a value the provider does not offer is refused. The copy goes through the chart gate (no `[phone]`, the footer,
// `strip` refused) and the cusps through the place gate. The tab and the Settings group work with the keyboard alone, on a phone and
// under axe, light and dark; switching it off again removes the tab, the API state and a stored snapshot.
//
// Expected values (docs/handoffs/mm-5c-status.md sections 7.3 and 7.4; the instants are the ones the server tests pin on the Swiss
// backend, `apps/server/src/context/kp-vectors.test.ts`). No published KP table with birth data, cusps and sub lords was found, so every
// value here is "computed, not a published value": nothing in this file is a published figure and the test names say so. Every test uses
// the Swiss backend the server runs; with the astronomy-engine fallback the chart is a typed state and these values do not apply.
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
/** The core's own line for a part left out of an export (kp-render.ts `REASON.place_withheld`, behind "Not shown: "). */
const NOT_SHOWN = 'Not shown: the birth place is not part of this export';
const TAB = 'KP (Krishnamurti Paddhati)';

/** The probe of status 7.3: 1990-01-15 12:00 IST at Ayodhya (a coordinate pair, not a person's place). */
const PROBE = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { name: 'Ayodhya', lat: 26.7922, lon: 82.1998 },
} as const;
const { location: _place, ...NO_PLACE } = PROBE;
const DATE_ONLY = { ...PROBE, datetime: '1990-01-15T00:00:00+05:30', time_known: 'date_only' };
/** F1 of status 7.4 (Coimbatore, a coordinate pair): cusp 1 lies 0.09 arcsecond above the sub boundary 201 degrees 46'40". */
const F1 = {
  calendar: 'solar',
  datetime: '2024-02-05T00:31:13.322+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { name: 'Coimbatore', lat: 11.020085773931049, lon: 76.98319647719487 },
} as const;
/** Tromso (a coordinate pair): inside the polar circle, where Placidus is undefined and the backend answers with Porphyry. */
const POLAR = { ...PROBE, location: { name: 'Tromso', lat: 69.65, lon: 18.96 } } as const;

/** A point as the page shows it (status 7.3, computed, not a published value): name or cusp number, longitude, sign, degrees, nakshatra,
 * then the sign lord, the star lord, the sub lord and the sub-sub lord. */
type Point = readonly [string, string, string, string, string, string, string, string, string];
const BODIES: readonly Point[] = [
  ['Sun', '271.2203', 'Makara', '1.2203', 'Uttara Ashadha', 'Saturn', 'Sun', 'Rahu', 'Mars'],
  ['Moon', '141.0062', 'Simha', '21.0062', 'Purva Phalguni', 'Sun', 'Venus', 'Jupiter', 'Venus'],
  ['Mars', '236.1214', 'Vrischika', '26.1214', 'Jyeshtha', 'Mars', 'Mercury', 'Jupiter', 'Jupiter'],
  ['Mercury', '257.8890', 'Dhanu', '17.8890', 'Purva Ashadha', 'Jupiter', 'Venus', 'Mars', 'Venus'],
  ['Jupiter', '69.7684', 'Mithuna', '9.7684', 'Ardra', 'Mercury', 'Rahu', 'Jupiter', 'Venus'],
  ['Venus', '277.1969', 'Makara', '7.1969', 'Uttara Ashadha', 'Saturn', 'Sun', 'Ketu', 'Sun'],
  ['Saturn', '263.6629', 'Dhanu', '23.6629', 'Purva Ashadha', 'Jupiter', 'Venus', 'Saturn', 'Rahu'],
  ['Rahu', '292.9481', 'Makara', '22.9481', 'Shravana', 'Saturn', 'Moon', 'Sun', 'Jupiter'],
  ['Ketu', '112.9481', 'Karka', '22.9481', 'Ashlesha', 'Moon', 'Mercury', 'Moon', 'Mercury'],
];
/** The two nodes under the mean node (status 7.3). */
const MEAN_NODES: readonly Point[] = [
  ['Rahu', '294.0814', 'Makara', '24.0814', 'Dhanishta', 'Saturn', 'Mars', 'Mars', 'Moon'],
  ['Ketu', '114.0814', 'Karka', '24.0814', 'Ashlesha', 'Moon', 'Mercury', 'Mars', 'Moon'],
];
const CUSPS: readonly Point[] = [
  ['1', '9.1200', 'Mesha', '9.1200', 'Ashvini', 'Mars', 'Ketu', 'Jupiter', 'Rahu'],
  ['2', '39.9458', 'Vrishabha', '9.9458', 'Krittika', 'Venus', 'Sun', 'Venus', 'Ketu'],
  ['3', '64.8771', 'Mithuna', '4.8771', 'Mrigashira', 'Mercury', 'Mars', 'Venus', 'Ketu'],
  ['4', '88.7383', 'Mithuna', '28.7383', 'Punarvasu', 'Mercury', 'Jupiter', 'Venus', 'Ketu'],
  ['5', '115.4947', 'Karka', '25.4947', 'Ashlesha', 'Moon', 'Mercury', 'Rahu', 'Venus'],
  ['6', '148.9221', 'Simha', '28.9221', 'Uttara Phalguni', 'Sun', 'Sun', 'Mars', 'Mercury'],
  ['7', '189.1200', 'Tula', '9.1200', 'Swati', 'Venus', 'Rahu', 'Jupiter', 'Saturn'],
  ['8', '219.9458', 'Vrischika', '9.9458', 'Anuradha', 'Mars', 'Saturn', 'Venus', 'Mercury'],
  ['9', '244.8771', 'Dhanu', '4.8771', 'Mula', 'Jupiter', 'Ketu', 'Mars', 'Rahu'],
  ['10', '268.7383', 'Dhanu', '28.7383', 'Uttara Ashadha', 'Jupiter', 'Sun', 'Mars', 'Saturn'],
  ['11', '295.4947', 'Makara', '25.4947', 'Dhanishta', 'Saturn', 'Mars', 'Rahu', 'Venus'],
  ['12', '328.9221', 'Kumbha', '28.9221', 'Purva Bhadrapada', 'Saturn', 'Jupiter', 'Sun', 'Rahu'],
];
/** The page's row name for a point: the row header and the cells, as the accessibility tree joins them. */
const rowName = (p: readonly string[], subSub = true) => (subSub ? p : p.slice(0, -1)).join(' ');
const HEADS = [
  'Sidereal longitude',
  'Sign',
  'Degree',
  'Nakshatra',
  'Sign lord',
  'Star lord',
  'Sub lord',
  'Sub-sub lord',
];

/** The P2 lists of the KP words test (`apps/web/src/lib/charts/kp-words.test.ts`): a judgement, a score, a forecast, a remedy, a
 * meaning, a ruling planet, horary, a ranking. */
const EN_REFUSED =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|benefic|malefic|strong|weak|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*|means|meaning|indicat\w+|signif\w+|promis\w+|give[sn]?|bring[s]?|ruling|horary|rank\w*)\b/i;
/** The same judgement words without the grammar verbs: for the strings a PACK supplies (a school's name, a note), where a source may say "gives". */
const JUDGEMENT =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|benefic|malefic|strong|weak|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*)\b/i;
/** What this slice refuses by name beyond the lists above: a significator, a row number, a retrograde flag, a house of a body. */
const NOT_BUILT = /\b(significators?|signification|ruling planets?|row|retrograde|horary)\b/i;
const ZH_REFUSED =
  /主星|星宿|大限|大运|大運|庙|廟|旺|陷|瑜伽|会|會|吉|凶|有利|不利|吉祥|强|強|弱|预测|預測|运势|運勢|意味|象征|象徵/;

const section = (page: Page) => page.getByRole('region', { name: 'Birth charts' });
const tabs = (page: Page) => section(page).getByRole('tab');
const kpTab = (page: Page) => section(page).getByRole('tab', { name: /^KP/ });
const panel = (page: Page) => section(page).getByRole('tabpanel');
/** One block of the tab (`planets`, `cusps`). */
const block = (page: Page, key: string) => panel(page).locator(`[data-section="${key}"]`);
const row = (page: Page, key: string, name: string | RegExp) =>
  block(page, key).getByRole('row', typeof name === 'string' ? { name, exact: true } : { name });

const form = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });
/** The KP fieldset: every control is scoped to it (Western and Vedic have a School and a node select of their own). */
const group = (page: Page) => form(page).getByRole('group', { name: 'KP', exact: true });
const kpSwitch = (page: Page) => group(page).getByRole('switch', { name: 'Show KP' });
const subSubSwitch = (page: Page) => group(page).getByRole('switch', { name: 'Sub-sub lord' });
const select = (page: Page, name: string) =>
  group(page).getByRole('combobox', { name, exact: true });
const schoolSelect = (page: Page) => select(page, 'School');
const nodeSelect = (page: Page) => select(page, 'Lunar nodes for Rahu and Ketu');
const save = (page: Page) => form(page).getByRole('button', { name: 'Save: Charts' });

interface Lords {
  sign_lord: string;
  star_lord: string;
  sub_lord: string;
  sub_sub_lord: string | null;
}
interface Planet extends Lords {
  body: string;
  longitude: number;
  rashi: string;
  degree: number;
  nakshatra: string;
}
interface Cusp extends Lords {
  cusp: number;
  longitude: number;
  rashi: string;
  degree: number;
  nakshatra: string;
}
interface KpPayload {
  planets: Planet[];
  cusps:
    | { status: 'ok'; system: string; used: string; fallback: string | null; rows: Cusp[] }
    | { status: 'unavailable'; reason: string };
  library: Record<string, string>;
  options: {
    ayanamsa: string;
    ayanamsa_degrees: number;
    node: string;
    sub_sub: boolean;
    house_system: string;
  };
  pack: { pack: string | null; hash: string; school: string };
  approximate_time: boolean;
  labels: Record<string, Record<string, string>>;
}
interface ChartRow {
  provider_id: string;
  status: string;
  code?: string | null;
  reason: string | null;
  payload: KpPayload | null;
  rendered_text?: Record<string, string>;
}
const apiCharts = async (diary: Diary, id: string) =>
  (await diary.get<{ charts: ChartRow[] }>(`/api/entities/${id}/charts`)).charts;
const apiKp = async (diary: Diary, id: string) =>
  (await apiCharts(diary, id)).find((c) => c.provider_id === 'kp');
/** The payload of an `ok` chart (a state that is not `ok` fails the test with what it said). */
const payloadOf = async (diary: Diary, id: string) => {
  const r = await apiKp(diary, id);
  expect(r, 'the chart is computed').toMatchObject({ status: 'ok', code: null, reason: null });
  return r?.payload as KpPayload;
};
const okCusps = (p: KpPayload) => {
  expect(p.cusps.status).toBe('ok');
  return p.cusps as Extract<KpPayload['cusps'], { status: 'ok' }>;
};
const detail = (diary: Diary, id: string) =>
  diary.get<{
    chart_states: { provider_id: string; status: string }[];
    derived_charts: { provider_id: string }[];
    left_system: { exports: unknown[] };
  }>(`/api/entities/${id}`);
interface KpSettings {
  enabled: boolean;
  node: string;
  sub_sub: boolean;
  school: string | null;
}
const DEFAULTS: KpSettings = { enabled: false, node: 'true', sub_sub: true, school: null };
const kpSettings = async (diary: Diary) =>
  (await diary.get<{ kp: KpSettings }>('/api/settings/charts')).kp;
/** The switch and the options, through the real settings route (`PATCH /api/settings/charts` merges the `kp` group). */
const kp = (diary: Diary, body: Record<string, unknown>) =>
  diary.send('PATCH', '/api/settings/charts', { kp: body });
const on = (diary: Diary) => kp(diary, { enabled: true });

async function needSwiss(diary: Diary) {
  test.skip((await ephemeris(diary)).backend !== 'swiss', SWISS_SKIP);
}

/** The person page with the KP tab open (the tab must be there). */
async function openKp(page: Page, id: string) {
  await openApp(page, `/entities/${id}`);
  await kpTab(page).click();
  await expect(kpTab(page)).toHaveAttribute('aria-selected', 'true');
  return panel(page);
}

/** Opens Settings > Charts once the group is there. */
async function openForm(page: Page) {
  await openApp(page, '/settings#charts');
  await expect(kpSwitch(page)).toBeVisible();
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
/** The KP fieldset's own words, without the options of its selects (a pack names those). */
const groupText = (page: Page) =>
  group(page).evaluate((el) => {
    const c = el.cloneNode(true) as HTMLElement;
    for (const o of c.querySelectorAll('option')) o.remove();
    return c.textContent ?? '';
  });
/** The cells of the points as `[row header, ...cells]` text of the page, to compare with a list of points. */
const cellsOf = (page: Page, key: string) =>
  block(page, key)
    .locator('tbody tr')
    .evaluateAll((rs) =>
      rs.map((r) => [...r.querySelectorAll('th, td')].map((c) => c.textContent?.trim() ?? '')),
    );

test('off by default: no tab, no state, no KP row in the API, and the Settings group is off with no options', async ({
  page,
  diary,
}) => {
  const born = await person(diary, 'Kira Probe', { birth: PROBE });
  expect(await kpSettings(diary)).toEqual(DEFAULTS);
  expect(await apiKp(diary, born.id)).toBeUndefined();
  const d = await detail(diary, born.id);
  expect(d.chart_states.map((s) => s.provider_id)).not.toContain('kp');
  expect(d.derived_charts.map((s) => s.provider_id)).not.toContain('kp');

  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
  ]);
  await expect(section(page)).not.toContainText('KP');

  await openForm(page);
  await expect(kpSwitch(page)).not.toBeChecked();
  for (const c of [schoolSelect, nodeSelect]) await expect(c(page)).toHaveCount(0);
  await expect(subSubSwitch(page)).toHaveCount(0);
});

test('switched on in Settings > Charts: node, sub-sub lord and school come with the switch, with the pack line and the defaults, and the tab appears', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, 'Kira Probe', { birth: PROBE });

  await openForm(page);
  await kpSwitch(page).click();
  await expect(kpSwitch(page)).toBeChecked();
  await expect(group(page)).toContainText('Chart-data pack in use');
  await expect(group(page)).toContainText('kp-default@1.0.0');
  await expect(schoolSelect(page).locator('option')).toHaveText(['Pack default: Common', 'Common']);
  await expect(nodeSelect(page).locator('option')).toHaveText(['True node (default)', 'Mean node']);
  await expect(schoolSelect(page)).toHaveValue('');
  await expect(nodeSelect(page)).toHaveValue('true');
  await expect(subSubSwitch(page)).toBeChecked();
  // The ayanamsa and the house system are fixed: said in words, never a control.
  await expect(group(page)).toContainText(
    'The ayanamsa (Krishnamurti) and the house system (Placidus) are fixed and are not options.',
  );
  await expect(group(page).getByRole('combobox')).toHaveCount(2);
  // Switched off before saving, they go again (unsaved); switched on, they are back.
  await kpSwitch(page).click();
  await expect(nodeSelect(page)).toHaveCount(0);
  await expect(subSubSwitch(page)).toHaveCount(0);
  await expect(schoolSelect(page)).toHaveCount(0);
  await kpSwitch(page).click();
  await expect(nodeSelect(page)).toBeVisible();
  await save(page).click();
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await kpSettings(diary)).toEqual({ ...DEFAULTS, enabled: true });

  // The tab, after the three that are always there.
  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
    TAB,
  ]);
  await kpTab(page).click();
  await expect(panel(page)).toContainText(FOOTER('kp'));
});

test('the probe chart (computed, not a published value: Ayodhya, 1990-01-15 12:00 IST) is on the page and in the API: nine bodies and twelve Placidus cusps, each with the sign, star, sub and sub-sub lords', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, 'Kira Probe', { birth: PROBE });
  await on(diary);

  // The API first (a failing page must not hide a server fault).
  const r = await apiKp(diary, born.id);
  expect(r).toMatchObject({ status: 'ok', code: null, reason: null });
  const p = r?.payload as KpPayload;
  expect(Object.keys(p)).toEqual([
    'planets',
    'cusps',
    'library',
    'options',
    'pack',
    'approximate_time',
    'table',
    'labels',
  ]);
  expect(p.options).toEqual({
    ayanamsa: 'krishnamurti',
    ayanamsa_degrees: 23.624602,
    node: 'true',
    sub_sub: true,
    house_system: 'placidus',
  });
  expect(p.pack).toMatchObject({ pack: 'kp-default@1.0.0', school: 'default' });
  expect(p.pack.hash).toMatch(/^[0-9a-f]{16}$/);
  expect(p.approximate_time).toBe(false);
  expect(p.planets.map((g) => g.body)).toEqual([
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
  const shown = (g: Planet | Cusp, first: string) => [
    first,
    g.longitude.toFixed(4),
    p.labels.rashi?.[g.rashi],
    g.degree.toFixed(4),
    p.labels.nakshatra?.[g.nakshatra],
    ...[g.sign_lord, g.star_lord, g.sub_lord, g.sub_sub_lord].map(
      (l) => (l ?? '-').charAt(0).toUpperCase() + (l ?? '-').slice(1),
    ),
  ];
  expect(p.planets.map((g, i) => shown(g, BODIES[i]?.[0] ?? ''))).toEqual(
    BODIES.map((b) => [...b]),
  );
  const cusps = okCusps(p);
  expect(cusps).toMatchObject({ system: 'placidus', used: 'placidus', fallback: null });
  expect(cusps.rows.map((c) => c.cusp)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  expect(cusps.rows.map((c, i) => shown(c, String(i + 1)))).toEqual(CUSPS.map((c) => [...c]));
  // Cusp 1 is the Ascendant and cusp 10 the Midheaven; opposite cusps are 180 degrees apart in the zodiac the chart records.
  expect(cusps.rows[0]?.longitude).toBeCloseTo(9.12, 3);
  expect(cusps.rows[9]?.longitude).toBeCloseTo(268.7383, 3);
  for (let i = 0; i < 6; i++)
    expect(
      Math.abs((cusps.rows[i + 6]?.longitude ?? 0) - ((cusps.rows[i]?.longitude ?? 0) + 180)),
    ).toBeLessThan(1e-4);
  // The Sun lies 6.9 arcseconds before the end of row 189 (a sub boundary): the sub lord is Rahu and the sub-sub lord Mars.
  expect(p.planets[0]).toMatchObject({ sub_lord: 'rahu', sub_sub_lord: 'mars' });
  // What the payload does not carry (the owner's answers: no row number, no house of a body, no retrograde flag, no significator).
  expect(JSON.stringify(p)).not.toMatch(/"(row|house|retrograde|significators?|ruling\w*)":/);
  const text = r?.rendered_text?.en ?? '';
  expect(text).toContain(
    '| Moon | 141.0062 | Simha | 21.0062 | Purva Phalguni | Sun | Venus | Jupiter | Venus |',
  );
  expect(text.trimEnd().endsWith(FOOTER('kp'))).toBe(true);

  // The page: the same tables, in the same order, one value to a cell.
  await openKp(page, born.id);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(kpTab(page)).toHaveText(TAB);
  await expect(panel(page).locator('[data-section]')).toHaveCount(2);
  await expect(block(page, 'planets').locator('thead th')).toHaveText(['Body', ...HEADS]);
  await expect(block(page, 'cusps').locator('thead th')).toHaveText(['Cusp', ...HEADS]);
  await expect(block(page, 'planets').locator('tbody tr')).toHaveCount(9);
  await expect(block(page, 'cusps').locator('tbody tr')).toHaveCount(12);
  expect(await cellsOf(page, 'planets')).toEqual(BODIES.map((b) => [...b]));
  expect(await cellsOf(page, 'cusps')).toEqual(CUSPS.map((c) => [...c]));
  await expect(row(page, 'planets', rowName(BODIES[1] ?? []))).toBeVisible();
  await expect(row(page, 'cusps', rowName(CUSPS[0] ?? []))).toBeVisible();
  await expect(row(page, 'cusps', rowName(CUSPS[9] ?? []))).toBeVisible();
  await expect(block(page, 'cusps').getByRole('table')).toHaveAccessibleName('Cusps (Placidus)');
  await expect(panel(page)).toContainText(
    'Ayanamsa: Krishnamurti (KP), 23.624602; Node: True node; Sub-sub level: on; House system: Placidus',
  );
  await expect(panel(page)).toContainText('Chart-data pack: kp-default@1.0.0; School: Common');
  await expect(panel(page)).toContainText(FOOTER('kp'));
  // Tables only while the tab is a Table (the default): no picture, no button and no fold-out inside the chart itself (the copy bar below it
  // is the panel's, not the chart's). The Print view link and "Save as a picture" flipped by design (MM.D wave 3: the tab has its sub lord
  // picture since, with the group "Show the chart as"; the picture itself is covered in mm-wave3-pictures.spec.ts).
  await expect(
    panel(page).locator('.kp svg, .kp img, .kp canvas, .kp button, .kp summary'),
  ).toHaveCount(0);
  await expect(section(page).getByRole('link', { name: 'Print view' })).toHaveCount(1);
  await expect(section(page).getByRole('button', { name: 'Save as a picture' })).toHaveCount(1);
  await expect(section(page).getByRole('group', { name: 'Show the chart as' })).toBeVisible();
});

test('a cusp exactly on a sub boundary belongs to the later part and inside the polar circle the cusps are Porphyry and say so (boundary values: computed, not a published value; status 7.4, Coimbatore, the mean node)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const coimbatore = await person(diary, 'Cora Boundary', { birth: F1 });
  const tromso = await person(diary, 'Tori Polar', { birth: POLAR });
  await kp(diary, { enabled: true, node: 'mean' });

  // Cusp 1 lies 0.09 arcsecond above 201 degrees 46'40" (201.777778), the end of a Mars sub part: the later part is Saturn.
  const one = okCusps(await payloadOf(diary, coimbatore.id)).rows[0] as Cusp;
  expect(one.longitude).toBeGreaterThan(201.777778);
  expect(one.longitude).toBeLessThan(201.777807);
  expect([one.rashi, one.sign_lord, one.star_lord, one.sub_lord, one.sub_sub_lord]).toEqual([
    'tula',
    'venus',
    'jupiter',
    'saturn',
    'saturn',
  ]);
  await openKp(page, coimbatore.id);
  await expect(
    row(page, 'cusps', '1 201.7778 Tula 21.7778 Vishakha Venus Jupiter Saturn Saturn'),
  ).toBeVisible();
  await expect(panel(page)).toContainText('Node: Mean node');

  // Inside the polar circle: Porphyry, recorded, said in words, never refused and never shown as Placidus.
  const c = okCusps(await payloadOf(diary, tromso.id));
  expect(c).toMatchObject({ system: 'placidus', used: 'porphyry', fallback: 'polar_latitude' });
  expect(c.rows).toHaveLength(12);
  expect(c.rows[0]?.longitude).toBeCloseTo(216.618, 2);
  expect(c.rows[9]?.longitude).toBeCloseTo(209.68, 2);
  await openKp(page, tromso.id);
  await expect(block(page, 'cusps')).toContainText(
    'Placidus is not defined inside the polar circle, so Porphyry is used.',
  );
  await expect(block(page, 'cusps').getByRole('table')).toHaveAccessibleName('Cusps (Porphyry)');
  await expect(block(page, 'cusps').locator('tbody tr')).toHaveCount(12);
  await expect(panel(page)).toContainText('House system: Placidus'); // the system asked for, as the payload records it
  const text = (await apiKp(diary, tromso.id))?.rendered_text?.en ?? '';
  expect(text).toContain('this system is undefined inside the polar circle; Porphyry is used');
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
  await expect(kpTab(page)).toHaveText(`${TAB} (not shown)`);
  await kpTab(page).click();
  const note = panel(page).getByRole('note');
  await expect(note).toContainText('Not shown yet');
  await expect(note).toContainText(
    'The time of birth is not known. The Moon and the cusps depend on it, so add the time of birth (exact or approximate) to see this chart; Seshatlas never guesses one.',
  );
  await expect(note.getByRole('link')).toHaveText(['Add a time of birth: the chart needs it']);
  await expect(
    note.getByRole('link', { name: 'Add a time of birth: the chart needs it' }),
  ).toHaveAttribute('href', `/entities/${dateOnly.id}/edit#birth`);
  await expect(panel(page).locator('[data-section]')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await apiKp(diary, dateOnly.id)).toMatchObject({
    status: 'not_computable',
    code: 'BIRTH_TIME_UNKNOWN',
    reason: 'birth_time_unknown',
    payload: null,
  });
  expect(await serious(page), 'the typed state').toEqual([]);

  expect(await apiKp(diary, none.id)).toMatchObject({
    status: 'not_computable',
    code: 'BIRTH_REQUIRED',
    reason: 'birth_missing',
    payload: null,
  });
  // Giving the time (the fix the link names) gives the chart, with nothing guessed in between.
  await diary.send('PATCH', `/api/entities/${dateOnly.id}`, { birth: PROBE });
  expect(await apiKp(diary, dateOnly.id)).toMatchObject({ status: 'ok' });
});

test('a birth with no place (probe values: computed, not a published value) keeps the lords of the nine bodies and says that the cusps need a place, with the link to add it', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const placed = await person(diary, 'Pia Placed', { birth: PROBE });
  const bare = await person(diary, 'Una Unplaced', { birth: NO_PLACE });
  await on(diary);

  // The API: the nine bodies equal those of the placed chart, the cusps say why they are not there (nothing replaces them).
  const a = await payloadOf(diary, placed.id);
  const b = await payloadOf(diary, bare.id);
  expect(b.planets).toEqual(a.planets);
  expect(b.cusps).toEqual({ status: 'unavailable', reason: 'location_required' });
  expect(b.options).toEqual(a.options);
  const text = (await apiKp(diary, bare.id))?.rendered_text?.en ?? '';
  expect(text).toContain('Not shown: the birth place (latitude and longitude) is not known');
  expect(text).not.toContain('Mesha');

  // The page: the lords of the nine bodies are there, the cusps are a sentence with the way to the fix.
  await openKp(page, bare.id);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(kpTab(page)).toHaveText(TAB);
  await expect(block(page, 'planets').locator('tbody tr')).toHaveCount(9);
  expect(await cellsOf(page, 'planets')).toEqual(BODIES.map((x) => [...x]));
  await expect(row(page, 'planets', rowName(BODIES[1] ?? []))).toBeVisible();
  await expect(block(page, 'cusps')).toContainText(
    'Not shown: the cusps need the birth place (latitude and longitude).',
  );
  await expect(block(page, 'cusps').getByRole('table')).toHaveCount(0);
  await expect(
    block(page, 'cusps').getByRole('link', { name: 'Add a birth place for the house cusps' }),
  ).toHaveAttribute('href', `/entities/${bare.id}/edit#birth`);
  await expect(panel(page)).toContainText(FOOTER('kp'));
  expect(await serious(page), 'the cusps sentence').toEqual([]);

  // Giving the place gives the cusps.
  await diary.send('PATCH', `/api/entities/${bare.id}`, { birth: PROBE });
  expect(okCusps(await payloadOf(diary, bare.id)).rows).toHaveLength(12);
});

test('switched off again (probe values: computed, not a published value): the tab, the API state and a stored snapshot are gone from every reader; on again restores the same chart', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, 'Kira Probe', { birth: PROBE });
  await on(diary);
  await openKp(page, born.id); // the tab is remembered as the last one looked at, and the entry's snapshot is stored
  await expect(panel(page)).toContainText(FOOTER('kp'));
  const first = await payloadOf(diary, born.id);
  expect((await detail(diary, born.id)).derived_charts.map((s) => s.provider_id)).toContain('kp');

  await kp(diary, { enabled: false });
  expect(await apiKp(diary, born.id)).toBeUndefined();
  const d = await detail(diary, born.id);
  expect(d.chart_states.map((s) => s.provider_id)).not.toContain('kp');
  expect(
    d.derived_charts.map((s) => s.provider_id),
    'a stored snapshot of a system that is off',
  ).not.toContain('kp');

  await page.reload();
  await expect(tabs(page)).toHaveCount(3);
  await expect(section(page)).not.toContainText('KP');
  await expect(panel(page)).toBeVisible(); // another tab took its place; the page did not break
  await expect(panel(page)).not.toContainText('Sub lord');
  // The switch in Settings agrees, and the options are gone with it.
  await openApp(page, '/settings#charts');
  await expect(kpSwitch(page)).not.toBeChecked();
  await expect(nodeSelect(page)).toHaveCount(0);
  await expect(subSubSwitch(page)).toHaveCount(0);
  expect(await kpSettings(diary)).toEqual(DEFAULTS);

  // On again: the same chart comes back, byte for byte.
  await on(diary);
  await openKp(page, born.id);
  await expect(row(page, 'planets', rowName(BODIES[1] ?? []))).toBeVisible();
  expect(await payloadOf(diary, born.id)).toEqual(first);
  await openApp(page, '/settings#charts');
  await expect(kpSwitch(page)).toBeChecked();
});

test('the options round trip (values: computed, not a published value) through the form and through the settings route: the node true and mean, the sub-sub level off removes its column and its lord; what the provider does not offer is refused', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await needSwiss(diary);
  const born = await person(diary, 'Kira Probe', { birth: PROBE });
  await on(diary);
  const first = await payloadOf(diary, born.id);

  // The form: choose, Save, the server holds it, the form shows it again after a reload.
  await openForm(page);
  await nodeSelect(page).selectOption('mean');
  await subSubSwitch(page).click();
  await expect(subSubSwitch(page)).not.toBeChecked();
  await save(page).click();
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await kpSettings(diary)).toEqual({
    ...DEFAULTS,
    enabled: true,
    node: 'mean',
    sub_sub: false,
  });
  await openForm(page);
  await expect(nodeSelect(page)).toHaveValue('mean');
  await expect(subSubSwitch(page)).not.toBeChecked();

  const set = await payloadOf(diary, born.id);
  expect(set.options).toMatchObject({ node: 'mean', sub_sub: false, house_system: 'placidus' });
  // Nothing but the two nodes moves; the fourth lord is gone from every row (null, never a guess) and the other three are those of before.
  const key = (g: Planet) => g.body;
  const mean = new Map(set.planets.map((g) => [key(g), g] as const));
  for (const n of MEAN_NODES) {
    const g = mean.get((n[0] ?? '').toLowerCase());
    expect([
      n[0],
      g?.longitude.toFixed(4),
      g?.degree.toFixed(4),
      g?.sign_lord,
      g?.star_lord,
      g?.sub_lord,
    ]).toEqual([n[0], n[1], n[3], ...[n[5], n[6], n[7]].map((l) => (l ?? '').toLowerCase())]);
  }
  const strip = <T extends Lords>(x: T): T => ({ ...x, sub_sub_lord: null });
  for (const g of set.planets) expect(g.sub_sub_lord, g.body).toBeNull();
  for (const c of okCusps(set).rows) expect(c.sub_sub_lord, `cusp ${c.cusp}`).toBeNull();
  expect(okCusps(set).rows).toEqual(okCusps(first).rows.map(strip));
  expect(set.planets.filter((g) => !['rahu', 'ketu'].includes(g.body))).toEqual(
    first.planets.filter((g) => !['rahu', 'ketu'].includes(g.body)).map(strip),
  );
  const text = (await apiKp(diary, born.id))?.rendered_text?.en ?? '';
  expect(text).toContain('Sub-sub level: off');
  // The text keeps its column and leaves the cell empty (a dash), so a reader of the text sees that the level is off, not that it is missing.
  expect(text).toContain(
    '| Sun | 271.2203 | Makara | 1.2203 | Uttara Ashadha | Saturn | Sun | Rahu | - |',
  );

  // The page: no column, no cell, the two nodes in their new places.
  await openKp(page, born.id);
  await expect(block(page, 'planets').locator('thead th')).toHaveText([
    'Body',
    ...HEADS.slice(0, -1),
  ]);
  await expect(block(page, 'cusps').locator('thead th')).toHaveText([
    'Cusp',
    ...HEADS.slice(0, -1),
  ]);
  await expect(panel(page).getByRole('columnheader', { name: 'Sub-sub lord' })).toHaveCount(0);
  const rahu = MEAN_NODES[0] ?? [];
  await expect(row(page, 'planets', rowName(rahu, false))).toBeVisible();
  await expect(row(page, 'cusps', rowName(CUSPS[0] ?? [], false))).toBeVisible();
  expect((await cellsOf(page, 'planets'))[7]).toEqual(rahu.slice(0, -1));
  expect((await cellsOf(page, 'cusps')).every((r) => r.length === 8)).toBe(true);
  await expect(panel(page)).toContainText(
    'Node: Mean node; Sub-sub level: off; House system: Placidus',
  );

  // The route the form uses: the node back to true and the level back on give the first payload, byte for byte; then each alone.
  await kp(diary, { node: 'true', sub_sub: true });
  expect(await payloadOf(diary, born.id)).toEqual(first);
  await kp(diary, { node: 'mean' });
  const m = await payloadOf(diary, born.id);
  expect(m.options).toMatchObject({ node: 'mean', sub_sub: true });
  expect(m.planets[7]).toMatchObject({
    nakshatra: 'dhanishta',
    sub_lord: 'mars',
    sub_sub_lord: 'moon',
  });
  expect(m.planets[8]).toMatchObject({ nakshatra: 'ashlesha', sub_lord: 'mars' });
  await kp(diary, { node: 'true', sub_sub: false });
  expect((await payloadOf(diary, born.id)).options).toMatchObject({ node: 'true', sub_sub: false });
  await kp(diary, { school: 'default' });
  expect((await payloadOf(diary, born.id)).pack.school).toBe('default');
  expect((await kpSettings(diary)).school).toBe('default');

  // Refused: a value outside a closed list, a key that is not an option (the ayanamsa and the house system are fixed) and a school the
  // pack lacks; each says so and nothing changes.
  const before = await kpSettings(diary);
  const patch = (body: Record<string, unknown>) =>
    diary.raw('PATCH', '/api/settings/charts', { kp: body });
  for (const body of [
    { node: 'sideways' },
    { sub_sub: 'maybe' },
    { ayanamsa: 'lahiri' },
    { house_system: 'whole-sign' },
    { house_system: 'koch' },
  ]) {
    const res = await patch(body);
    expect(res.status(), JSON.stringify(body)).toBe(422);
  }
  const school = await patch({ school: 'no-such-school' });
  expect(school.status()).toBe(422);
  expect(await school.text()).toContain('CHART_SCHOOL_UNKNOWN');
  expect(await kpSettings(diary)).toEqual(before);

  // Cleared: the options go back to the unset state and the payload is the first payload again, byte for byte.
  await kp(diary, { node: null, sub_sub: null, school: null });
  expect(await kpSettings(diary)).toEqual({ ...DEFAULTS, enabled: true });
  await openForm(page);
  await expect(schoolSelect(page)).toHaveValue('');
  await expect(nodeSelect(page)).toHaveValue('true');
  await expect(subSubSwitch(page)).toBeChecked();
  expect(await payloadOf(diary, born.id)).toEqual(first);
});

test('the page (probe values: computed, not a published value) shows no signification, no significator, no ruling planet, no row number, no house of a body and no good or bad word: the tab, the Settings group and the stored text', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, 'Kira Probe', { birth: PROBE });
  await on(diary);

  await openKp(page, born.id);
  await expect(row(page, 'planets', rowName(BODIES[1] ?? []))).toBeVisible();
  const tab = await tabText(page);
  expect(tab, 'the tab, as text').toContain('Sub lord');
  expect(tab).not.toMatch(EN_REFUSED);
  expect(tab).not.toMatch(NOT_BUILT);
  // The columns are the nine of the payload and no more: no house, no row, no retrograde, no meaning column; the only headings are the
  // two tables'.
  await expect(block(page, 'planets').locator('thead th')).toHaveText(['Body', ...HEADS]);
  await expect(block(page, 'cusps').locator('thead th')).toHaveText(['Cusp', ...HEADS]);
  await expect(panel(page).locator('h4')).toHaveText(['Planets', 'Cusps']);
  await expect(panel(page).locator('.kp [role="img"], .kp button, .kp summary')).toHaveCount(0); // no (i) button, no glossary, no fold-out in the Table view (the (i) of the picture needs Beginner mode and the picture)
  // The words around the tab: the tab label, the language note and the buttons.
  expect((await section(page).textContent()) ?? '').not.toMatch(EN_REFUSED);

  await openForm(page);
  const words = await groupText(page);
  expect(words, 'the Settings group, as text').toContain('Show KP');
  expect(words).not.toMatch(EN_REFUSED);
  expect(words).not.toMatch(NOT_BUILT);
  // What the pack supplies (a school's name) is held to the judgement words only: a source may say "gives".
  for (const o of await group(page).locator('option').allTextContents())
    expect(o, 'an option label').not.toMatch(JUDGEMENT);

  // The stored texts of every language, and the payload, are free of them too.
  const r = await apiKp(diary, born.id);
  const texts = Object.entries(r?.rendered_text ?? {});
  expect(texts.map(([l]) => l).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
  for (const [lang, t] of texts) {
    expect(t, lang).not.toMatch(lang === 'en' ? EN_REFUSED : ZH_REFUSED);
    expect(t, lang).not.toMatch(NOT_BUILT);
    expect(
      t.match(/Computed by kp v1\. This is a calculation, not an interpretation\./g) ?? [],
      lang,
    ).toHaveLength(1);
  }
  expect(JSON.stringify(r?.payload)).not.toMatch(EN_REFUSED);
  expect(JSON.stringify(r?.payload)).not.toMatch(/significat|ruling|horary/i);
});

test('copy as text (probe values: computed, not a published value): the clipboard holds the server text with the footer and no [phone], under the default profile and under pseudonymize with birth data kept; strip is refused; the cusps are left out in words where the place may not leave; each copy is recorded', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the clipboard (a Chromium permission)');
  test.setTimeout(240_000);
  await needSwiss(diary);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const born = await person(diary, 'Kira Probe', { birth: PROBE });
  await on(diary);
  const exports = async () => (await detail(diary, born.id)).left_system.exports.length;
  const copyRaw = () =>
    diary.raw('POST', `/api/entities/${born.id}/charts/copy`, {
      provider_id: 'kp',
      language: 'en',
    });
  const common = (copied: string) => {
    expect(copied).toContain(
      '| Moon | 141.0062 | Simha | 21.0062 | Purva Phalguni | Sun | Venus | Jupiter | Venus |',
    );
    expect(copied).toContain(
      '| Sun | 271.2203 | Makara | 1.2203 | Uttara Ashadha | Saturn | Sun | Rahu | Mars |',
    );
    expect(copied).toContain('Ayanamsa: Krishnamurti, 23.624602');
    expect(copied).not.toContain('[phone]');
    expect(copied).not.toMatch(EN_REFUSED);
    expect(copied).not.toMatch(NOT_BUILT);
    expect(copied.trimEnd().endsWith(FOOTER('kp'))).toBe(true);
    expect(copied.split(FOOTER('kp'))).toHaveLength(2);
  };
  const withPlace = (copied: string) => {
    common(copied);
    expect(copied).toContain(
      '| 1 | 9.1200 | Mesha | 9.1200 | Ashvini | Mars | Ketu | Jupiter | Rahu |',
    );
    expect(copied).toContain(
      '| 10 | 268.7383 | Dhanu | 28.7383 | Uttara Ashadha | Jupiter | Sun | Mars | Saturn |',
    );
    expect(copied).toContain('- House system: Placidus');
    expect(copied).not.toContain(NOT_SHOWN);
  };

  // The default profile (no redaction): the clipboard is the server's text.
  await openKp(page, born.id);
  const served = (await apiKp(diary, born.id))?.rendered_text?.en;
  const plain = await copyText(page);
  expect(plain).toBe(served);
  withPlace(plain);
  expect(await exports()).toBe(1);
  expect((await detail(diary, born.id)).left_system.exports[0]).toMatchObject({
    chart_ref: { kind: 'entity_chart', providers: ['kp'] },
  });

  // pseudonymize with the birth data and the places kept: one value to a table cell keeps every run of numbers from reading as a
  // telephone number (status 8.4).
  await redaction(diary, 'pseudonymize', true);
  await openKp(page, born.id);
  const pseudo = await copyText(page);
  withPlace(pseudo);
  expect(await exports()).toBe(2);

  // pseudonymize with the places NOT kept: the place gate. The nine bodies stay (they read no place); the cusps are left out, in words,
  // once; no cusp is put in their place.
  await redaction(diary, 'pseudonymize', false);
  await openKp(page, born.id);
  const noPlace = await copyText(page);
  common(noPlace);
  expect(noPlace.split(NOT_SHOWN).length - 1, 'the cusps').toBe(1);
  expect(noPlace).not.toMatch(/Mesha|Ashvini|\| 1 \| 9\.12|\| 10 \| 268|- House system/);
  expect(await exports()).toBe(3);
  // The page itself is the owner's: it still shows the cusps (nothing of the gate reaches it).
  await expect(row(page, 'cusps', rowName(CUSPS[0] ?? []))).toBeVisible();

  // strip: the page offers the copy (it does not know the profile), the server refuses and says so; nothing is recorded.
  await diary.updateSettings({ redaction_defaults: { clipboard: 'strip', file: 'strip' } });
  const refused = await copyRaw();
  expect(refused.ok()).toBe(false);
  expect(await refused.text()).toContain('CHARTS_WITHHELD');
  expect(await refused.text()).not.toContain('Purva Phalguni');
  expect(await refused.text()).not.toContain('141.0062');
  await openKp(page, born.id);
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
  expect(await exports()).toBe(3);
});

const FOUR = [
  { name: /^紫微斗数/, footer: FOOTER('ziwei') },
  { name: /^八字/, footer: FOOTER('bazi') },
  { name: /^Western natal/, footer: FOOTER('western-astrology') },
  { name: /^KP/, footer: FOOTER('kp') },
] as const;

test('keyboard only (probe values: computed, not a published value): the Settings group (Space on the switch, then the school and the node by their keys, Space on the sub-sub switch, Save by Enter) and the four tabs (arrows, wrap, Home, End) work, and the group and the tab pass axe in light and dark', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await needSwiss(diary);
  const born = await person(diary, 'Kira Probe', { birth: PROBE });

  // The group: Space turns it on, one stop on the pack link, then the school, the node and the sub-sub switch, in the order of the form.
  await openForm(page);
  await kpSwitch(page).focus();
  await page.keyboard.press('Space');
  await expect(kpSwitch(page)).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(group(page).getByRole('link', { name: /pack/i })).toBeFocused();
  for (const [s, typed, value] of [
    [schoolSelect, 'Common', 'default'],
    [nodeSelect, 'Mean', 'mean'],
  ] as const) {
    await page.keyboard.press('Tab');
    await expect(s(page)).toBeFocused();
    await page.keyboard.type(typed);
    await expect(s(page)).toHaveValue(value);
  }
  await page.keyboard.press('Tab');
  await expect(subSubSwitch(page)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(subSubSwitch(page)).not.toBeChecked();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Settings group, ${scheme}`).toEqual([]);
  }
  await save(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await kpSettings(diary)).toEqual({
    enabled: true,
    node: 'mean',
    sub_sub: false,
    school: 'default',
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

  await expect(row(page, 'planets', rowName(MEAN_NODES[0] ?? [], false))).toBeVisible();
  await expect(panel(page)).toContainText(
    'Node: Mean node; Sub-sub level: off; House system: Placidus',
  );
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `KP tab, ${scheme}`).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the Settings group and the tab (probe values: computed, not a published value) do not scroll sideways, keep the tables inside their own scroll region, and pass axe in light and dark', async ({
    page,
    diary,
  }) => {
    test.setTimeout(180_000);
    await needSwiss(diary);
    const born = await person(diary, 'Kira Probe', { birth: PROBE });
    await kp(diary, { enabled: true, node: 'mean' });

    await openForm(page);
    await expect(nodeSelect(page)).toBeVisible();
    await expect(schoolSelect(page)).toBeVisible();
    await expect(subSubSwitch(page)).toBeVisible();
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
    await kpTab(page).click();
    await expect(row(page, 'planets', rowName(MEAN_NODES[0] ?? []))).toBeVisible();
    await expect(row(page, 'cusps', rowName(CUSPS[0] ?? []))).toBeVisible();
    await expect(panel(page)).toContainText(FOOTER('kp'));
    // The nine-column tables scroll inside their own named region; the page itself never scrolls sideways.
    await expect(panel(page).getByRole('region', { name: 'Planets' })).toBeVisible();
    await expect(panel(page).getByRole('region', { name: 'Cusps' })).toBeVisible();
    // On a phone the nine columns overflow: each region joins the tab order, so the keyboard (and a switch device) can scroll it.
    for (const name of ['Planets', 'Cusps']) {
      const region = panel(page).getByRole('region', { name });
      await expect(region).toHaveAttribute('tabindex', '0');
      await region.focus();
      await expect(region).toBeFocused();
    }
    expect(
      await panel(page)
        .locator('table.calc')
        .evaluateAll((ts) =>
          ts.every(
            (t) => (t.closest('[role="region"]') as HTMLElement).scrollWidth >= t.clientWidth,
          ),
        ),
    ).toBe(true);
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'KP tab on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'KP tab on a phone, dark').toEqual([]);
  });
});
