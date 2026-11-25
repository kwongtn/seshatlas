// MM.4a (SPEC §12.11, contract 5.9 and 6.4) in the browser: the Western timing view (a return, a progression, a solar arc or a profection
// for a target the person types) is a VIEW, off until switched on in Settings > Charts. Off: no Timing panel, no request, and the route
// answers like an unknown path. On (the form, or PATCH): the panel appears under the Western tab with the six techniques, a target
// field that is empty with no default, and a Compute button; nothing is asked until Compute is pressed. The typed states (no target, the
// Moon with a year, no crossing, no place) are shown in words; the pinned fixtures below are checked on the page; a typed place changes the
// houses; nothing of the view can be copied, exported, printed, bundled or kept in the offline cache; the panel and the settings group
// work by keyboard and pass axe, on a phone too. Nothing here interprets a chart (P2).
//
// Expected values (docs/handoffs/mm-4a-status.md, all birth data are test values, never a person). Fixture birth B: 1990-06-15 12:00 UT at
// lat 51.5, lon 0 (natal Sun 84.13 = Gemini 24.13, Mercury 65.69, Saturn 294.03). Only the solar returns of a natal Sun at 0 degrees are
// PUBLISHED values (5.1: the US Naval Observatory's March equinox, to the minute; tolerance one minute on the Swiss backend the server
// runs). EVERYTHING ELSE is COMPUTED ONLY, "not a published value", checked on more than one path by the status file: the solar return of
// B in 2026 at 04:53:41 (5.2, one minute), the progressed moment 1990-07-21 12:01:06 (5.2, one second; julian 12:00:00), the solar arc
// true 34.34454 and Naibod 35.48406 (5.2, 0.001), Saturn's return of 2020-01-23 07:49:24 (5.2, 15 minutes). The profection of the year
// 2020 (age 30, house 7, Pisces, Jupiter traditional / Neptune modern) is HAND-WORKED (5.3: its only computed input is the Ascendant,
// Virgo 25.4). The three Mercury crossings of 2015 are ONE ENGINE and not in the status file: only their shape is held here.
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { birthCharts, deg, ephemeris, HOUSES_SKIP, rows, westernTab } from '../harness/m61.js';
import { animationsDone } from '../harness/ui.js';

const SAVED = 'Chart settings saved. Charts are recalculated when you open them.';
const FOOTER = 'Computed by western-timing v1. This is a calculation, not an interpretation.';
const AS_OF = '2026-06-15';
/** The fixture birth B of the status file (section 5): tz UTC so the wall clock is the UT. */
const B = {
  calendar: 'solar',
  datetime: '1990-06-15T12:00:00+00:00',
  tz: 'UTC',
  time_known: 'exact',
  location: { lat: 51.5, lon: 0 },
} as const;
/** The March equinox of 2000 to the second on the Swiss files: a natal Sun at 0 degrees (the 2024 equinox is published by USNO). */
const SUN_AT_0 = { ...B, datetime: '2000-03-20T07:35:16+00:00' } as const;
const NO_PLACE = (() => {
  const { location: _gone, ...bare } = B;
  return bare;
})();
const MINUTE = 60_000;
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
const near = (actual: number, expected: number, tol: number) =>
  expect(Math.abs(actual - expected), `${actual} vs ${expected}`).toBeLessThanOrEqual(tol);

// ---- the API ----
const route = (id: string, q: Record<string, string | number>) =>
  `/api/entities/${id}/charts/timing?${new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)]))}`;
const switchOn = (diary: Diary) =>
  diary.send('PATCH', '/api/settings/charts', { western_timing: { enabled: true } });
const timingSettings = async (diary: Diary) =>
  (await diary.get<{ western_timing: Record<string, unknown> }>('/api/settings/charts'))
    .western_timing;
const detail = (diary: Diary, id: string) =>
  diary.get<{ left_system: { exports: unknown[] } }>(`/api/entities/${id}`);

// ---- the page ----
const form = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });
const group = (page: Page) =>
  form(page).getByRole('group', { name: 'Western timing', exact: true });
const wtSwitch = (page: Page) =>
  group(page).getByRole('switch', { name: 'Show the timing panel on the Western tab' });
const arcSelect = (page: Page) => group(page).getByRole('combobox', { name: 'Solar arc' });
const yearSelect = (page: Page) =>
  group(page).getByRole('combobox', { name: 'Year length for progressions' });
const rulersSelect = (page: Page) =>
  group(page).getByRole('combobox', { name: 'Rulership set for profections' });
const save = (page: Page) => form(page).getByRole('button', { name: 'Save: Charts' });
async function saved(page: Page) {
  await save(page).click();
  await expect(page.getByText(SAVED)).toBeVisible();
}
/** Opens Settings > Charts once the timing group is there. */
async function openForm(page: Page) {
  await openApp(page, '/settings#charts');
  await expect(wtSwitch(page)).toBeVisible();
}

const panel = (page: Page) =>
  birthCharts(page).getByRole('region', { name: 'Timing', exact: true });
const result = (page: Page) => panel(page).locator('.result');
const heading = (page: Page) => result(page).getByRole('heading', { level: 4 }).first();
const target = (page: Page) => panel(page).getByRole('textbox', { name: 'Target', exact: true });
const technique = (page: Page) =>
  panel(page).getByRole('combobox', { name: 'Technique', exact: true });
const bodySelect = (page: Page) => panel(page).getByRole('combobox', { name: 'Body', exact: true });
const lat = (page: Page) => panel(page).getByRole('spinbutton', { name: 'Latitude' });
const lon = (page: Page) => panel(page).getByRole('spinbutton', { name: 'Longitude' });
const passField = (page: Page) => panel(page).getByRole('spinbutton', { name: 'Crossing number' });
const computeButton = (page: Page) =>
  panel(page).getByRole('button', { name: 'Compute', exact: true });
const planets = (page: Page) => result(page).getByRole('table', { name: 'Planets of this chart' });
const houses = (page: Page) => result(page).getByRole('table', { name: /^Houses \(/ });
const note = (page: Page) => panel(page).getByRole('note');

/** The Western tab of a person with the panel standing under it. */
async function tabWithPanel(page: Page, id: string) {
  const tab = await westernTab(page, id);
  await expect(panel(page)).toBeVisible();
  return tab;
}

const textOf = async (l: Locator) => (await l.textContent()) ?? '';

/** The parts of the server's answer that the page is held to. */
interface Answer {
  status: string;
  code?: string;
  reason?: string;
  provider_id?: string;
  payload: {
    technique: {
      instant: string;
      options: { place: unknown };
      profection?: Record<string, unknown>;
    };
  };
}

/** Presses Compute and returns the server's answer (the page shows the same answer). */
async function compute(page: Page) {
  const [res] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/charts/timing')),
    computeButton(page).click(),
  ]);
  return { res, url: new URL(res.url()), json: (await res.json()) as Answer };
}

interface Ask {
  technique?: string;
  target?: string;
  body?: string;
  lat?: string;
  lon?: string;
  pass?: string;
}
/** Fills the form as a person does (the number of a crossing last: a change of target clears it) and presses Compute. */
async function ask(page: Page, a: Ask) {
  if (a.technique) await technique(page).selectOption(a.technique);
  if (a.body) await bodySelect(page).selectOption(a.body);
  await target(page).fill(a.target ?? '');
  await lat(page).fill(a.lat ?? '');
  await lon(page).fill(a.lon ?? '');
  if (a.pass !== undefined) await passField(page).fill(a.pass);
  return compute(page);
}

/** The moment of the heading line ("..., moment 2026-06-15 04:53:41 UTC"), in ms. */
async function headingMs(page: Page) {
  const text = await textOf(heading(page));
  const m = /moment (\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) UTC/.exec(text);
  expect(m, text).toBeTruthy();
  return Date.parse(`${m?.[1]}T${m?.[2]}Z`);
}
const planetRow = async (page: Page, name: string) =>
  (await rows(planets(page))).find((r) => r[0] === name) as string[];
/** The longitude of a printed row `[name, sign, degree, ...]`. */
const rowLon = (r: string[]) => SIGNS.indexOf(r[1] ?? '') * 30 + deg(r[2]);
const lineOf = async (page: Page, re: RegExp) => {
  const text = await textOf(result(page));
  const m = re.exec(text);
  expect(m, `${re} in ${text.slice(0, 400)}`).toBeTruthy();
  return m as RegExpExecArray;
};
/** The crossings listed for a planetary return: `Crossing 2: 2015-.. UTC, retrograde (chosen)`. */
async function crossings(page: Page) {
  const text = await textOf(result(page));
  return [
    ...text.matchAll(
      /Crossing (\d+): (\d{4}-\d\d-\d\d \d\d:\d\d:\d\d) UTC, (direct|retrograde)( \(chosen\))?/g,
    ),
  ].map((m) => ({
    n: Number(m[1]),
    ms: Date.parse(`${(m[2] as string).replace(' ', 'T')}Z`),
    direction: m[3] as string,
    chosen: Boolean(m[4]),
  }));
}

// ======================================================================================================================

test('off by default: no Timing panel and no request on the Western tab, the route answers like a path that does not exist, and the form has the switch off with no option', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const born = await person(diary, 'Tim Timing', { birth: B });
  expect(await timingSettings(diary)).toEqual({
    enabled: false,
    solar_arc: null,
    progression_year_length: null,
    profection_rulers: null,
  });

  const asked: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.endsWith('/charts/timing')) asked.push(r.url());
  });
  const tab = await westernTab(page, born.id);
  await expect(tab.getByRole('region', { name: 'Timing', exact: true })).toHaveCount(0);
  await expect(tab.getByRole('button', { name: 'Compute' })).toHaveCount(0);
  await expect(tab.getByRole('heading', { name: 'Timing' })).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  expect(asked, 'nothing asks for the view while it is off').toEqual([]);

  // The route: the answer of an unknown path (same status and same problem code), for any query.
  const off = await diary.raw('GET', route(born.id, { technique: 'solar-return', target: '2026' }));
  const unknown = await diary.raw('GET', `/api/entities/${born.id}/charts/nope`);
  expect(off.status()).toBe(404);
  expect(unknown.status()).toBe(404);
  const [offBody, unknownBody] = [await off.json(), await unknown.json()];
  expect(offBody.code).toBe('NOT_FOUND');
  expect(offBody.code).toBe(unknownBody.code);
  expect(offBody.title).toBe(unknownBody.title);
  // an id that is not an entity: the same 404 (a MALFORMED query is answered 422 by the route's schema even while off: reported, not pinned)
  expect(
    (
      await diary.raw(
        'GET',
        route('01a21261-0ae4-75f9-9bfd-e3864ef2653f', {
          technique: 'solar-return',
          target: '2026',
        }),
      )
    ).status(),
  ).toBe(404);

  // The form agrees: the switch is off and none of the three options is there while it is.
  await openForm(page);
  await expect(wtSwitch(page)).not.toBeChecked();
  await expect(arcSelect(page)).toHaveCount(0);
  await expect(yearSelect(page)).toHaveCount(0);
  await expect(rulersSelect(page)).toHaveCount(0);
});

test('switching on in Settings > Charts: the three options come with the switch (the first option of each is "not set"), Save shows the panel under the Western tab with six techniques and an empty target, and the form turns it off again', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Tim Timing', { birth: B });

  await openForm(page);
  await wtSwitch(page).click();
  await expect(wtSwitch(page)).toBeChecked();
  await expect(arcSelect(page).locator('option')).toHaveText([
    'Not set (the default)',
    'True arc (default)',
    'Naibod arc',
  ]);
  const unset = 'Not set (the pack’s default)';
  await expect(yearSelect(page).locator('option').first()).toHaveText(unset);
  await expect(yearSelect(page).locator('option')).toHaveCount(3);
  await expect(yearSelect(page)).toContainText('Tropical year (365.2422 days)');
  await expect(yearSelect(page)).toContainText('Julian year (365.25 days)');
  await expect(rulersSelect(page).locator('option').first()).toHaveText(unset);
  await expect(rulersSelect(page).locator('option')).toHaveCount(3);
  await expect(rulersSelect(page)).toContainText('Traditional rulers (domicile)');
  await expect(rulersSelect(page)).toContainText('Modern rulers');
  for (const s of [arcSelect, yearSelect, rulersSelect]) await expect(s(page)).toHaveValue('');
  // Switched off before saving, the three options go again (unsaved); switched on, they are back with their values unset.
  await wtSwitch(page).click();
  await expect(arcSelect(page)).toHaveCount(0);
  await wtSwitch(page).click();
  await expect(arcSelect(page)).toBeVisible();

  await saved(page);
  expect(await timingSettings(diary)).toEqual({
    enabled: true,
    solar_arc: null,
    progression_year_length: null,
    profection_rulers: null,
  });

  const asked: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.endsWith('/charts/timing')) asked.push(r.url());
  });
  await tabWithPanel(page, born.id);
  await expect(panel(page).getByRole('heading', { name: 'Timing', level: 3 })).toBeVisible();
  await expect(technique(page).locator('option')).toHaveText([
    'Solar return',
    'Lunar return',
    'Planetary return',
    'Secondary progression',
    'Solar arc',
    'Profection',
  ]);
  await expect(bodySelect(page)).toHaveCount(0); // the body is asked for the planetary return only
  await expect(target(page)).toHaveValue('');
  await expect(target(page)).not.toHaveAttribute('placeholder', /.+/);
  await expect(target(page)).toHaveAccessibleDescription(/2026.*2026-06-15.*no default/);
  await expect(lat(page)).toHaveValue('');
  await expect(lon(page)).toHaveValue('');
  await expect(passField(page)).toHaveCount(0); // the number of a crossing is asked for only once a planetary return lists them
  await expect(result(page)).toHaveCount(0);
  // Changing the technique and the body asks nothing: only Compute does.
  await technique(page).selectOption('planetary-return');
  await expect(bodySelect(page)).toBeVisible();
  await expect(bodySelect(page).locator('option')).toHaveText([
    'Choose a body',
    'Mercury',
    'Venus',
    'Mars',
    'Jupiter',
    'Saturn',
    'Uranus',
    'Neptune',
    'Pluto',
  ]);
  await bodySelect(page).selectOption('mars');
  await technique(page).selectOption('profection');
  await expect(bodySelect(page)).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  expect(asked, 'no request on mount or on a change').toEqual([]);

  // Off again through the form: the switch is sent off, the panel and the route are gone.
  await openForm(page);
  await expect(wtSwitch(page)).toBeChecked();
  await wtSwitch(page).click();
  await expect(arcSelect(page)).toHaveCount(0);
  await saved(page);
  expect((await timingSettings(diary)).enabled).toBeFalsy();
  const tab = await westernTab(page, born.id);
  await expect(tab.getByRole('region', { name: 'Timing', exact: true })).toHaveCount(0);
  expect(
    (
      await diary.raw('GET', route(born.id, { technique: 'solar-return', target: '2026' }))
    ).status(),
  ).toBe(404);
});

test('switching on and off through the settings route: the panel and the route come and go (false and null are both off)', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Tim Timing', { birth: B });
  const q = route(born.id, { technique: 'solar-return', target: '2026' });

  await switchOn(diary);
  expect((await timingSettings(diary)).enabled).toBe(true);
  expect((await diary.raw('GET', q)).status()).toBe(200);
  await tabWithPanel(page, born.id);

  for (const off of [false, null]) {
    await diary.send('PATCH', '/api/settings/charts', { western_timing: { enabled: off } });
    expect((await timingSettings(diary)).enabled).toBe(false);
    expect((await diary.raw('GET', q)).status()).toBe(404);
    const tab = await westernTab(page, born.id);
    await expect(tab.getByRole('region', { name: 'Timing', exact: true })).toHaveCount(0);
    await switchOn(diary);
    await tabWithPanel(page, born.id);
  }
});

test('typed states in words: no target (nothing invented, no request detail, no fix link), the Moon with a year, a calendar year with no crossing (no year suggested), a body not chosen', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Tim Timing', { birth: B });
  await switchOn(diary);
  await tabWithPanel(page, born.id);

  // Compute with the target empty: the server answers target_required, and the field stays empty (no date is made up).
  const none = await compute(page);
  expect(none.url.searchParams.get('technique')).toBe('solar-return');
  expect(none.url.searchParams.has('target'), 'no target is sent').toBe(false);
  expect(none.json).toMatchObject({
    status: 'not_computable',
    code: 'TARGET_REQUIRED',
    reason: 'target_required',
  });
  expect(none.res.headers()['cache-control']).toContain('no-store');
  await expect(note(page)).toContainText('Not shown yet');
  await expect(note(page)).toContainText(
    'No target was typed. Type a year or a date: there is no default.',
  );
  await expect(note(page).getByRole('link')).toHaveCount(0);
  await expect(target(page)).toHaveValue('');
  await expect(result(page)).toHaveCount(0);
  // a blank target is the same as none
  await target(page).fill('   ');
  const blank = await compute(page);
  expect(blank.json.code).toBe('TARGET_REQUIRED');

  // The Moon needs a date: a year gets its own sentence, a date computes.
  const moonYear = await ask(page, { technique: 'lunar-return', target: '2026' });
  expect(moonYear.json.code).toBe('TARGET_REQUIRED');
  await expect(note(page)).toContainText(
    'The lunar return needs a date, not a year, because a year holds about thirteen returns.',
  );
  const moonDate = await ask(page, { technique: 'lunar-return', target: '2026-06-08' });
  expect(moonDate.json.status).toBe('ok');
  await expect(heading(page)).toContainText('Lunar return: target 2026-06-08, moment 2026-06-08');

  // A planetary return with no crossing in the typed calendar year (Saturn crosses B's natal longitude once, in 2020): the sentence
  // names no year and suggests none; nothing is widened.
  const noReturn = await ask(page, {
    technique: 'planetary-return',
    body: 'saturn',
    target: '2021',
  });
  expect(noReturn.json).toMatchObject({ status: 'not_computable', code: 'RETURN_NOT_FOUND' });
  await expect(note(page)).toContainText(
    'No crossing of that longitude was found in the calendar year typed, in the birth zone. The search is not widened to another year.',
  );
  await expect(note(page)).not.toContainText(/2020|try|next/i);
  await expect(note(page).getByRole('link')).toHaveCount(0);

  // A planetary return with no body is said before anything is asked.
  await bodySelect(page).selectOption('');
  let asked = 0;
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.endsWith('/charts/timing')) asked++;
  });
  await computeButton(page).click();
  await expect(panel(page).getByText('Choose a body for a planetary return.')).toBeVisible();
  await expect(bodySelect(page)).toBeFocused();
  expect(asked, 'no request').toBe(0);

  // A target that is not a year or a date is refused by the server in a fixed sentence that does not repeat what was typed.
  await technique(page).selectOption('solar-return');
  const bad = await ask(page, { target: 'zzz-secret' });
  expect(bad.json.code).toBe('OPTION_INVALID');
  await expect(note(page)).toContainText('A value is not valid');
  await expect(note(page)).not.toContainText('zzz-secret');
});

test('PUBLISHED: a natal Sun at 0 degrees makes the solar return of 2024 the March equinox that USNO publishes (2024-03-20 03:06 UT), to one minute', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Equi Nox', { birth: SUN_AT_0 });
  await switchOn(diary);
  await tabWithPanel(page, born.id);

  await ask(page, { technique: 'solar-return', target: '2024' });
  await expect(heading(page)).toContainText('Solar return: target 2024, moment 2024-03-20');
  near(await headingMs(page), Date.parse('2024-03-20T03:06:00Z'), MINUTE);
  // the Sun is back on the natal longitude 0: Aries 0.00 (or the last hundredth of Pisces)
  const sun = await planetRow(page, 'Sun');
  const lonSun = rowLon(sun);
  expect(Math.min(lonSun, 360 - lonSun)).toBeLessThanOrEqual(0.02);
});

test('COMPUTED ONLY, not a published value: the solar return of B in 2026 and the secondary progression, with the heading, the lines and the Western tables of the chart and no transit section', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Tim Timing', { birth: B });
  await switchOn(diary);
  await tabWithPanel(page, born.id);

  // Solar return 2026: 2026-06-15 04:53:41 UT (Swiss; the status file's three paths agree to the minute), the only crossing, the Sun back
  // on the natal longitude 84.13 = Gemini 24.13, and the chart is cast at the birth place.
  const sr = await ask(page, { technique: 'solar-return', target: '2026' });
  expect(sr.json).toMatchObject({ status: 'ok', provider_id: 'western-timing' });
  await expect(heading(page)).toContainText('Solar return: target 2026, moment 2026-06-15');
  near(await headingMs(page), Date.parse('2026-06-15T04:53:41Z'), MINUTE);
  await expect(result(page)).toContainText('Place: latitude 51.5, longitude 0 (birth place)');
  await expect(result(page)).toContainText('The chart is cast for the moment above at the place.');
  await expect(result(page).getByText('Crossings in the calendar year')).toHaveCount(0); // a solar return has no pass list
  const sun = await planetRow(page, 'Sun');
  expect(sun.slice(0, 2)).toEqual(['Sun', 'Gemini']);
  near(deg(sun[2]), 24.13, 0.02);
  expect(
    (await rows(houses(page))).map((r) => r[0]),
    'twelve houses',
  ).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1)));
  // the page prints the moment the server computed
  expect(sr.json.payload.technique.instant.slice(0, 19).replace('T', ' ')).toBe(
    (await textOf(heading(page))).replace(/^.*moment /, '').replace(' UTC', ''),
  );
  // The Western tables of the chart are the ones of the tab, and nothing of a transit: no empty transit section.
  await expect(result(page).getByRole('table', { name: /transit/i })).toHaveCount(0);
  await expect(result(page).getByRole('heading', { name: /transit/i })).toHaveCount(0);
  await expect(result(page).getByRole('table', { name: 'Aspects in this chart' })).toBeVisible();
  await expect(result(page).locator('p.foot')).toHaveText(FOOTER);

  // Secondary progression, the target 2026 = the birthday of 2026: the progressed moment is 1990-07-21 12:01:06 UT (to one second), the
  // progressed Sun 118.47 = Cancer 28.47; the year of 365.2422 days is the one named in a line.
  await ask(page, { technique: 'secondary-progression', target: '2026' });
  await expect(heading(page)).toContainText(
    'Secondary progression: target 2026, moment 1990-07-21',
  );
  near(await headingMs(page), Date.parse('1990-07-21T12:01:06Z'), 1000);
  await expect(result(page)).toContainText('Year length: Tropical year (365.2422 days)');
  const progressed = await planetRow(page, 'Sun');
  expect(progressed.slice(0, 2)).toEqual(['Sun', 'Cancer']);
  near(deg(progressed[2]), 28.47, 0.02);
  // a date on the birthday is the same request
  await ask(page, { technique: 'secondary-progression', target: '2026-06-15' });
  await expect(heading(page)).toContainText('target 2026-06-15');
  near(await headingMs(page), Date.parse('1990-07-21T12:01:06Z'), 1000);
});

test('COMPUTED ONLY, not a published value: a solar arc moves every longitude and keeps the natal cusps (true 34.34454 degrees on 2026-06-15)', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Tim Timing', { birth: B });
  await switchOn(diary);
  await tabWithPanel(page, born.id);

  // The natal Ascendant and first cusp, from the profection of the same birth (the natal chart as it is).
  await ask(page, { technique: 'profection', target: '2026' });
  await expect(heading(page)).toContainText('Profection: target 2026');
  const natalCusps = await rows(houses(page));
  const natalSun = rowLon(await planetRow(page, 'Sun'));
  const natalMoon = rowLon(await planetRow(page, 'Moon'));

  await ask(page, { technique: 'solar-arc', target: '2026-06-15' });
  await expect(heading(page)).toContainText('Solar arc: target 2026-06-15');
  await expect(heading(page)).not.toContainText('moment'); // a solar arc is no moment
  const arc = Number((await lineOf(page, /Arc: (\d+\.\d+)°/))[1]);
  near(arc, 34.34454, 0.001);
  await expect(result(page)).toContainText('(true: the progressed Sun minus the natal Sun)');
  await expect(result(page)).toContainText('Target moment: 2026-06-15 12:00:00 UTC');
  await expect(result(page)).toContainText(
    'The chart is the natal chart with every longitude moved on by the arc; the cusps stay the natal cusps.',
  );
  // every body moved by the arc (the page prints a hundredth), and the cusps are the natal cusps
  near(rowLon(await planetRow(page, 'Sun')), (natalSun + arc) % 360, 0.02);
  near(rowLon(await planetRow(page, 'Moon')), (natalMoon + arc) % 360, 0.02);
  expect(await rows(houses(page))).toEqual(natalCusps);
});

test('COMPUTED ONLY, not a published value: the three options reach the result (Naibod arc 35.48406, the julian year gives the progressed moment 12:00:00, the modern rulers name Neptune), each chosen in the form and each shown by name', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Tim Timing', { birth: B });

  await openForm(page);
  await wtSwitch(page).click();
  await arcSelect(page).selectOption({ label: 'Naibod arc' });
  await yearSelect(page).selectOption({ label: 'Julian year (365.25 days)' });
  await rulersSelect(page).selectOption({
    label: 'Modern rulers (Uranus, Neptune and Pluto added)',
  });
  await saved(page);
  expect(await timingSettings(diary)).toEqual({
    enabled: true,
    solar_arc: 'naibod',
    progression_year_length: 'julian',
    profection_rulers: 'modern',
  });
  await openForm(page);
  await expect(arcSelect(page)).toHaveValue('naibod');
  await expect(yearSelect(page)).toHaveValue('julian');
  await expect(rulersSelect(page)).toHaveValue('modern');

  await tabWithPanel(page, born.id);
  // Naibod: 36.00077 years times 0.9856473 degrees = 35.48406 (status 5.2), 1.14 more than the true arc.
  await ask(page, { technique: 'solar-arc', target: '2026-06-15' });
  await expect(result(page)).toContainText('(Naibod: age times 0.9856473°)');
  near(Number((await lineOf(page, /Arc: (\d+\.\d+)°/))[1]), 35.48406, 0.001);
  await expect(result(page)).toContainText('Year length: Julian year (365.25 days)');
  // The julian year: the progressed moment is exactly the birth plus 36.00000 days (status 5.2: 12:00:00).
  await ask(page, { technique: 'secondary-progression', target: '2026' });
  await expect(result(page)).toContainText('Year length: Julian year (365.25 days)');
  near(await headingMs(page), Date.parse('1990-07-21T12:00:00Z'), 1000);
  // The modern set: the year 2020 reaches Pisces and the set names Neptune; the page says which set it used.
  await ask(page, { technique: 'profection', target: '2020' });
  await expect(result(page)).toContainText('Ruler: Neptune');
  await expect(result(page)).toContainText(
    'Rulership set: Modern rulers (Uranus, Neptune and Pluto added)',
  );

  // Back to the pack's defaults: the first option of each select, the keys are cleared, and the answers are the first ones again.
  await openForm(page);
  await arcSelect(page).selectOption({ label: 'Not set (the default)' });
  await yearSelect(page).selectOption({ label: 'Not set (the pack’s default)' });
  await rulersSelect(page).selectOption({ label: 'Not set (the pack’s default)' });
  await saved(page);
  expect(await timingSettings(diary)).toEqual({
    enabled: true,
    solar_arc: null,
    progression_year_length: null,
    profection_rulers: null,
  });
  await tabWithPanel(page, born.id);
  await ask(page, { technique: 'solar-arc', target: '2026-06-15' });
  near(Number((await lineOf(page, /Arc: (\d+\.\d+)°/))[1]), 34.34454, 0.001);
});

test('HAND-WORKED (status 5.3): the profection of the year 2020 is age 30, house 7, Pisces, ruled by Jupiter (traditional rulers), the lines are facts only and the near-by birthdays follow the same arithmetic', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Tim Timing', { birth: B });
  await switchOn(diary);
  await tabWithPanel(page, born.id);

  // Ascendant 175.42 (Virgo 25.4) at 51.5 N, 0 E; age = completed birthdays; house = age mod 12 + 1 counted in whole signs from Virgo.
  const TABLE: [string, number, number, string, string][] = [
    // target, age, house, sign, traditional ruler
    ['2020', 30, 7, 'Pisces', 'Jupiter'],
    ['2026-06-15', 36, 1, 'Virgo', 'Mercury'],
    ['2026-06-14', 35, 12, 'Leo', 'Sun'], // the day before the birthday
    ['2019-06-15', 29, 6, 'Aquarius', 'Saturn'],
    ['2021-06-15', 31, 8, 'Aries', 'Mars'],
  ];
  for (const [when, age, house, sign, ruler] of TABLE) {
    const r = await ask(page, { technique: 'profection', target: when });
    expect(r.json.payload.technique.profection, when).toMatchObject({ age, house });
    await expect(heading(page)).toContainText(`Profection: target ${when}`);
    await expect(result(page)).toContainText(`Age (completed birthdays): ${age}`);
    await expect(result(page)).toContainText(`House: ${house}`);
    await expect(result(page)).toContainText(`Sign: ${sign}`);
    await expect(result(page)).toContainText(`Ruler: ${ruler}`);
    await expect(result(page)).toContainText('Rulership set: Traditional rulers (domicile)');
    await expect(result(page)).toContainText('The chart is the natal chart.');
    await expect(heading(page)).not.toContainText('moment'); // the natal chart, no moment
  }
  // The natal chart is shown with its Ascendant sign: house 1 of the Placidus table is Virgo.
  expect((await rows(houses(page)))[0]?.slice(0, 2)).toEqual(['1', 'Virgo']);

  // Facts only (P2): none of the lines says what a house, a ruler, a sign or a return means or whether it is good or bad.
  const text = await textOf(result(page));
  expect(text).not.toMatch(
    /\b(means?|meaning|signif\w*|indicat\w*|lucky|unlucky|favou?r\w*|auspicious|predict\w*|forecast|should|advice|good|bad|beneficial|challeng\w*|lord of the year)\b/i,
  );
});

test('COMPUTED ONLY, not a published value: a planetary return lists every crossing of the typed calendar year with its direction and casts the chart for the nearest, or for the number typed (Saturn 2020: one crossing; Mercury 2015: three, one engine)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Tim Timing', { birth: B });
  await switchOn(diary);
  await tabWithPanel(page, born.id);

  // Saturn 2020: the only crossing of B's natal Saturn (294.03 = Capricorn 24.03), 2020-01-23 07:49:24 UT on the Swiss files, direct.
  await ask(page, { technique: 'planetary-return', body: 'saturn', target: '2020' });
  await expect(
    result(page).getByRole('heading', { name: 'Crossings in the calendar year' }),
  ).toBeVisible();
  await expect(result(page)).toContainText('Body: Saturn (geocentric crossings)');
  const one = await crossings(page);
  expect(one).toHaveLength(1);
  expect(one[0]).toMatchObject({ n: 1, direction: 'direct', chosen: true });
  near(one[0]?.ms as number, Date.parse('2020-01-23T07:49:24Z'), 15 * MINUTE);
  near(await headingMs(page), one[0]?.ms as number, 0);
  const saturn = await planetRow(page, 'Saturn');
  expect(saturn.slice(0, 2)).toEqual(['Saturn', 'Capricorn']);
  near(deg(saturn[2]), 24.03, 0.02);
  // the number of a crossing is asked for now (1 to 1)
  await expect(passField(page)).toBeVisible();
  await expect(passField(page)).toHaveAccessibleDescription(/1 to 1\./);

  // Mercury 2015: B's natal Mercury (65.69 = Gemini 5.69) is crossed three times in 2015, the middle one retrograde.
  const merc = await ask(page, { technique: 'planetary-return', body: 'mercury', target: '2015' });
  expect(merc.json.status).toBe('ok');
  const list = await crossings(page);
  expect(list.map((x) => x.n)).toEqual([1, 2, 3]);
  expect(list.map((x) => x.direction)).toEqual(['direct', 'retrograde', 'direct']);
  expect(list.map((x) => x.ms)).toEqual([...list.map((x) => x.ms)].sort((a, b) => a - b));
  for (const x of list) expect(new Date(x.ms).getUTCFullYear()).toBe(2015);
  // the chart is cast for the crossing nearest the target (2015-06-15 12:00 UT) and exactly one line is marked
  const nearest = list.reduce((a, x) =>
    Math.abs(x.ms - Date.parse('2015-06-15T12:00:00Z')) <
    Math.abs(a.ms - Date.parse('2015-06-15T12:00:00Z'))
      ? x
      : a,
  );
  expect(list.filter((x) => x.chosen).map((x) => x.n)).toEqual([nearest.n]);
  near(await headingMs(page), nearest.ms, 0);
  await expect(passField(page)).toHaveAccessibleDescription(/1 to 3\./);

  // Each number typed casts the chart for that crossing: Mercury stands on its natal longitude and moves the way the list says.
  for (const x of list) {
    const r = await ask(page, {
      technique: 'planetary-return',
      body: 'mercury',
      target: '2015',
      pass: String(x.n),
    });
    expect(r.url.searchParams.get('pass')).toBe(String(x.n));
    await expect(result(page).getByText(`Crossing ${x.n}: `)).toContainText('(chosen)');
    const again = await crossings(page);
    expect(again.filter((y) => y.chosen).map((y) => y.n)).toEqual([x.n]);
    near(await headingMs(page), x.ms, 0);
    const mercury = await planetRow(page, 'Mercury');
    expect(mercury.slice(0, 2), `crossing ${x.n}`).toEqual(['Mercury', 'Gemini']);
    near(deg(mercury[2]), 5.69, 0.02);
    expect(mercury[4], `crossing ${x.n}: the motion`).toBe(x.direction);
  }

  // A number outside the list is refused on the page before anything is asked.
  let asked = 0;
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.endsWith('/charts/timing')) asked++;
  });
  await passField(page).fill('4');
  await computeButton(page).click();
  await expect(panel(page).getByText('Type a whole number from 1 to 3.')).toBeVisible();
  await expect(passField(page)).toBeFocused();
  expect(asked).toBe(0);
});

test('a typed place changes the houses and not the planets: the place line says typed place, the Sun row is the same and the houses are those of that place; the place is not saved', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Tim Timing', { birth: B });
  await switchOn(diary);
  await tabWithPanel(page, born.id);
  const recordBefore = await diary.get(`/api/entities/${born.id}`);

  const home = await ask(page, { technique: 'solar-return', target: '2026' });
  await expect(result(page)).toContainText('Place: latitude 51.5, longitude 0 (birth place)');
  const homeHouses = await rows(houses(page));
  const homeSun = (await planetRow(page, 'Sun')).slice(0, 3);
  const homeMs = await headingMs(page);

  // Kuala Lumpur: 3.139 N, 101.687 E (a test value for a typed place).
  const typed = await ask(page, {
    technique: 'solar-return',
    target: '2026',
    lat: '3.139',
    lon: '101.687',
  });
  expect(typed.url.searchParams.get('lat')).toBe('3.139');
  expect(typed.url.searchParams.get('lon')).toBe('101.687');
  expect(typed.json.payload.technique.options.place).toEqual({
    lat: 3.139,
    lon: 101.687,
    source: 'typed',
  });
  await expect(result(page)).toContainText(
    'Place: latitude 3.139, longitude 101.687 (typed place)',
  );
  expect(await rows(houses(page)), 'the houses are those of the other place').not.toEqual(
    homeHouses,
  );
  expect((await planetRow(page, 'Sun')).slice(0, 3)).toEqual(homeSun);
  expect(await headingMs(page), 'the moment of a Sun crossing does not depend on the place').toBe(
    homeMs,
  );
  expect(home.json.payload.technique.instant).toBe(typed.json.payload.technique.instant);

  // Half a place is said before anything is asked, and a place out of range too.
  let asked = 0;
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.endsWith('/charts/timing')) asked++;
  });
  await lon(page).fill('');
  await computeButton(page).click();
  await expect(
    panel(page).getByText('Type both a latitude and a longitude, or neither.'),
  ).toBeVisible();
  await lat(page).fill('91');
  await lon(page).fill('0');
  await computeButton(page).click();
  await expect(
    panel(page).getByText('Latitude runs from -90 to 90 and longitude from -180 to 180.'),
  ).toBeVisible();
  expect(asked).toBe(0);

  // Nothing typed is kept: the record is as it was, and a new visit shows the empty fields.
  expect(await diary.get(`/api/entities/${born.id}`)).toEqual(recordBefore);
  await tabWithPanel(page, born.id);
  await expect(lat(page)).toHaveValue('');
  await expect(target(page)).toHaveValue('');
  await expect(result(page)).toHaveCount(0);
});

test('typed state: a birth with no place says why (houses and angles need a place) and a typed place answers it; a birth with only the date is BIRTH_TIME_UNKNOWN (the tab shows no panel)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const none = await person(diary, 'Nora Noplace', { birth: NO_PLACE });
  const dateOnly = await person(diary, 'Dora Dateonly', {
    birth: { ...B, time_known: 'date_only' },
  });
  await switchOn(diary);

  // No place: every technique gives houses and angles, so none is computed without one.
  await tabWithPanel(page, none.id);
  for (const t of ['solar-return', 'secondary-progression', 'profection']) {
    const r = await ask(page, { technique: t, target: '2026' });
    expect(r.json, t).toMatchObject({
      status: 'not_computable',
      code: 'LONGITUDE_REQUIRED',
      reason: 'longitude_missing',
    });
    await expect(note(page)).toContainText(
      'Houses and angles need a place. The birth has none: add the birth place with its coordinates, or type a latitude and a longitude above.',
    );
    await expect(note(page).getByRole('link', { name: /place/i }).first()).toBeVisible();
    await expect(result(page)).toHaveCount(0);
  }
  // A typed place answers it: the view is computed at that place, and the entity keeps no place.
  const typed = await ask(page, {
    technique: 'solar-return',
    target: '2026',
    lat: '51.5',
    lon: '0',
  });
  expect(typed.json.status).toBe('ok');
  await expect(result(page)).toContainText('Place: latitude 51.5, longitude 0 (typed place)');
  near(await headingMs(page), Date.parse('2026-06-15T04:53:41Z'), MINUTE);
  const entity = await diary.get<{ entity: { birth: Record<string, unknown> } }>(
    `/api/entities/${none.id}`,
  );
  expect(entity.entity.birth).not.toHaveProperty('location');

  // Only the date of birth: the route says BIRTH_TIME_UNKNOWN for each technique, and the Western tab itself does not show (so there is
  // no panel to press): its note says the birth time is missing.
  for (const t of ['solar-return', 'lunar-return', 'profection']) {
    const r = await diary.get<Record<string, unknown>>(
      route(dateOnly.id, { technique: t, target: '2026-06-15' }),
    );
    expect(r, t).toMatchObject({
      status: 'not_computable',
      code: 'BIRTH_TIME_UNKNOWN',
      reason: 'birth_time_unknown',
    });
    expect(r).not.toHaveProperty('payload');
  }
  const asked: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.endsWith('/charts/timing')) asked.push(r.url());
  });
  await openApp(page, `/entities/${dateOnly.id}`);
  await birthCharts(page)
    .getByRole('tab', { name: /Western natal/ })
    .click();
  await expect(birthCharts(page).getByRole('note')).toContainText('Not shown yet');
  await expect(birthCharts(page).getByRole('note')).toContainText(/birth time/i);
  await expect(panel(page)).toHaveCount(0);
  expect(asked).toEqual([]);
});

test('the view cannot leave: no copy, export or print control in the panel, a print page without it, a copy or a file export of `western-timing` is refused and writes no record, and the charts list, the entity record and the bundle never name it', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Tim Timing', { birth: B });
  const { reading } = await diary.createReading(
    readingBody({ question: 'What stands out?', querent: { type: 'entity', id: born.id } }),
  );
  await switchOn(diary);
  await tabWithPanel(page, born.id);
  await ask(page, { technique: 'solar-return', target: '2026' });
  await expect(result(page)).toBeVisible();

  // The panel's controls: the form's own (the button is Compute) and nothing to copy, export, print or save. The tab itself keeps the
  // Western chart's own Copy and Export (the chart, never this view).
  await expect(panel(page).getByRole('button')).toHaveText(['Compute']);
  await expect(
    panel(page).getByRole('button', { name: /copy|export|print|save|download|share/i }),
  ).toHaveCount(0);
  await expect(
    panel(page).getByRole('link', { name: /copy|export|print|save|download|share/i }),
  ).toHaveCount(0);
  await expect(panel(page).locator('textarea, [download], [data-print]')).toHaveCount(0);
  // A print page leaves the panel out.
  await page.emulateMedia({ media: 'print' });
  await expect(panel(page)).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await expect(panel(page)).toBeVisible();

  // The server refuses it as a chart to copy or to export, and records nothing.
  const exportsBefore = (await detail(diary, born.id)).left_system.exports.length;
  const copy = await diary.raw('POST', `/api/entities/${born.id}/charts/copy`, {
    provider_id: 'western-timing',
    language: 'en',
    as_of: AS_OF,
  });
  expect(copy.status()).toBe(422);
  expect(await copy.text()).not.toContain('Solar return');
  for (const chart of ['western-timing', 'timing', 'western_timing']) {
    const file = await diary.raw('POST', `/api/entities/${born.id}/charts/export`, {
      chart,
      format: 'svg',
      theme: 'light',
      header: 'minimal',
      as_of: AS_OF,
      language: 'en',
      options: {},
      text_mode: 'live',
    });
    expect(file.status(), chart).toBe(422);
  }
  expect((await detail(diary, born.id)).left_system.exports.length).toBe(exportsBefore);

  // The lists never name it, and neither does the bundle of a reading about this person .
  const charts = JSON.stringify(await diary.get(`/api/entities/${born.id}/charts?as_of=${AS_OF}`));
  expect(charts).toContain('western-astrology');
  expect(
    JSON.parse(charts).charts.map((c: { provider_id: string }) => c.provider_id),
  ).not.toContain('western-timing');
  expect(JSON.stringify(await diary.get(`/api/entities/${born.id}`))).not.toContain(
    'western-timing',
  );
  const bundle = await diary.send<{ markdown: string }>(
    'POST',
    `/api/readings/${reading.id}/bundle-preview`,
    {
      toggles: { charts: true, astro: true },
      redaction_profile: 'none',
    },
  );
  expect(bundle.markdown).toContain('## Charts'); // the control: the bundle does carry this person's charts (the built-in ones)
  for (const needle of ['western-timing', 'Solar return'])
    expect(bundle.markdown).not.toContain(needle);
  // the settings (a switch) may travel, the view's answer never does: no endpoint of the settings holds a moment
  expect(JSON.stringify(await diary.get('/api/settings/charts'))).not.toContain('2026-06-15T04');
});

test('nothing of the view is kept in the browser: the service worker does not cache the route (a plain read of a record is the control), and no storage holds the answer; leaving the entity clears it', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Tim Timing', { birth: B });
  await switchOn(diary);
  await tabWithPanel(page, born.id);
  // the worker controls the page, so its copies of API answers are really being made
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker?.controller !== null), {
      timeout: 15_000,
    })
    .toBe(true);
  await page.reload();
  await expect(panel(page)).toBeVisible();

  const UNIQUE = '2027-03-04'; // a target that appears nowhere else
  await ask(page, { technique: 'solar-return', target: UNIQUE });
  await expect(heading(page)).toContainText(`target ${UNIQUE}`);
  // the same read again by the page itself (a plain GET, as the panel makes), so the worker has seen it twice
  const status = await page.evaluate(
    (path) => fetch(path).then((r) => r.status),
    route(born.id, { technique: 'solar-return', target: UNIQUE }),
  );
  expect(status).toBe(200);
  // control: an ordinary read of the record IS kept by the worker, so a copy of the view would be visible below
  await page.evaluate((id) => fetch(`/api/entities/${id}`).then((r) => r.text()), born.id);
  const kept = () =>
    page.evaluate(async () => {
      const urls: string[] = [];
      const bodies: string[] = [];
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const req of await cache.keys()) {
          urls.push(new URL(req.url).pathname + new URL(req.url).search);
          // the shell cache holds the app's own code, which names the view; the answers of the API are what must not hold it
          if (name.startsWith('seshatlas-shell-')) continue;
          const res = await cache.match(req);
          bodies.push(res ? await res.clone().text() : '');
        }
      }
      return {
        urls,
        bodies: bodies.join('\n----\n'),
        local: JSON.stringify(Object.entries(localStorage)),
        session: JSON.stringify(Object.entries(sessionStorage)),
        databases: JSON.stringify((await indexedDB.databases?.()) ?? []),
      };
    });
  await expect
    .poll(async () => (await kept()).bodies.includes('1990-06-15'), { timeout: 10_000 })
    .toBe(true);
  const after = await kept();
  expect(after.urls.filter((u) => u.includes('/charts/timing'))).toEqual([]);
  for (const [where, text] of Object.entries({
    caches: after.bodies,
    local: after.local,
    session: after.session,
    databases: after.databases,
  }))
    for (const needle of ['western-timing', 'Computed by western-timing', UNIQUE, '2027-06-15T'])
      expect(text.includes(needle), `${where} holds ${needle}`).toBe(false);

  // Leaving the entity clears the answer: a new visit has the empty target and no result.
  await openApp(page, '/');
  await tabWithPanel(page, born.id);
  await expect(target(page)).toHaveValue('');
  await expect(result(page)).toHaveCount(0);
});

test('keyboard: the form group (Space on the switch, the three selects by their keys, Save by Enter) and the panel (the technique and the body by type-ahead, Tab through the fields to Compute, Enter) work without a mouse, and the panel and the form pass axe in light and dark', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
  const born = await person(diary, 'Tim Timing', { birth: B });

  await openForm(page);
  await wtSwitch(page).focus();
  await page.keyboard.press('Space');
  await expect(wtSwitch(page)).toBeChecked();
  // the pack line's link ("Choose another pack") is the one stop between the switch and the three selects
  await page.keyboard.press('Tab');
  await expect(group(page).getByRole('link', { name: /pack/i })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(arcSelect(page)).toBeFocused();
  await page.keyboard.type('Naibod');
  await expect(arcSelect(page)).toHaveValue('naibod');
  await page.keyboard.press('Tab');
  await expect(yearSelect(page)).toBeFocused();
  await page.keyboard.type('Julian');
  await expect(yearSelect(page)).toHaveValue('julian');
  await page.keyboard.press('Tab');
  await expect(rulersSelect(page)).toBeFocused();
  await page.keyboard.type('Modern');
  await expect(rulersSelect(page)).toHaveValue('modern');
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Settings, ${scheme}`).toEqual([]);
  }
  await save(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await timingSettings(diary)).toEqual({
    enabled: true,
    solar_arc: 'naibod',
    progression_year_length: 'julian',
    profection_rulers: 'modern',
  });

  await tabWithPanel(page, born.id);
  await technique(page).focus();
  await page.keyboard.type('Planetary');
  await expect(technique(page)).toHaveValue('planetary-return');
  await page.keyboard.press('Tab');
  await expect(bodySelect(page)).toBeFocused();
  await page.keyboard.type('Sat');
  await expect(bodySelect(page)).toHaveValue('saturn');
  await page.keyboard.press('Tab');
  await expect(target(page)).toBeFocused();
  await page.keyboard.type('2020');
  await page.keyboard.press('Tab');
  await expect(lat(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(lon(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(computeButton(page)).toBeFocused();
  const [res] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/charts/timing')),
    page.keyboard.press('Enter'),
  ]);
  expect((await res.json()).status).toBe('ok');
  await expect(heading(page)).toContainText('Planetary return: target 2020');
  // the number of a crossing is the next stop after the button's field order: it comes before Compute
  await expect(passField(page)).toBeVisible();
  // Enter in the target field computes too (a form submitted from the keyboard)
  await target(page).focus();
  const [again] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/charts/timing')),
    page.keyboard.press('Enter'),
  ]);
  expect((await again.json()).status).toBe('ok');

  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Western tab with the timing result, ${scheme}`).toEqual([]);
  }
  // A typed state passes axe too (the note and its sentence).
  await ask(page, { technique: 'solar-return', target: '' });
  await expect(note(page)).toBeVisible();
  expect(await serious(page), 'Western tab with a typed state').toEqual([]);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the form group and the panel with a result do not scroll sideways, keep every table inside the screen, and pass axe in light and dark', async ({
    page,
    diary,
  }) => {
    test.setTimeout(150_000);
    test.skip(!(await ephemeris(diary)).houses_available, HOUSES_SKIP);
    const born = await person(diary, 'Tim Timing', { birth: B });
    await switchOn(diary);

    await openForm(page);
    await expect(arcSelect(page)).toBeVisible();
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Settings on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'Settings on a phone, dark').toEqual([]);
    await page.emulateMedia({ colorScheme: 'light' });

    await tabWithPanel(page, born.id);
    await ask(page, { technique: 'planetary-return', body: 'mercury', target: '2015' });
    await expect(passField(page)).toBeVisible();
    await expect(result(page).getByRole('table', { name: 'Planets of this chart' })).toBeVisible();
    expect(await fitsWidth(page)).toBe(true);
    // a wide table scrolls inside its own frame: the panel and its tables stay inside the screen
    expect(
      await panel(page).evaluate((el) => el.getBoundingClientRect().right <= window.innerWidth),
    ).toBe(true);
    expect(
      await result(page)
        .getByRole('table')
        .evaluateAll((els) =>
          els.every((el) => el.getBoundingClientRect().left < window.innerWidth),
        ),
    ).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Western tab with the timing result on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'Western tab with the timing result on a phone, dark').toEqual([]);
  });
});
