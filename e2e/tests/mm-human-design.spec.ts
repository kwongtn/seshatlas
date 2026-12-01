// MM.6 (SPEC §12.12, contract 5.9 item 9 and 6.5) in the browser: the Human Design tab is off until its switch
// (`charts.human_design.enabled`) is on; then, for the Brussels test vector below, it shows the design moment, the 26 cells
// (`gate.line.colour.tone.base`, one activation to a table cell), the defined centres and channels, the type, the authority, the profile,
// the areas, and the angle with its four gates, as small tables with the fixed footer, no picture and no print view. Ids and numbers only:
// the page names no gate, channel, centre, type or authority and carries none of the words the product refuses (P2). The same facts are
// read from the API (`GET /api/entities/:id/charts`) so that a failing page cannot hide a server fault. `node` and `school` round trip
// through the form and through the settings route; a date-only birth is the typed state for BIRTH_TIME_UNKNOWN; the copy goes through
// the chart gate and has no `[phone]` (status 8.5); the tabs and the Settings group work with the keyboard alone, on a phone and under
// axe, light and dark; switching it off again removes the tab, the API state and a stored snapshot.
//
// Expected values (docs/handoffs/mm-6-status.md, sections 7.4 and 7.6). The 26 gate.line cells are the first of five vectors from an MIT
// test file (`adamblvck/free-human-design`, captured there from a production calculator): "a test vector from an MIT test file, not a
// published value". Everything derived from them (the design instant, the colour, tone and base of the Sun cells, the centres, channels,
// type, authority, profile, areas, angle and cross) was computed in the evidence step: "computed, not a published value". The test
// names say which. Every test uses the Swiss backend the server runs; with the astronomy-engine fallback the chart is a typed state
// and these values do not apply.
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

/** Brussels 1992-12-09 00:35 (UTC 1992-12-08T23:35Z): status 7.4 row 1. No place is read, one is recorded for the entity only. */
const BRUSSELS = {
  calendar: 'solar',
  datetime: '1992-12-09T00:35:00+01:00',
  tz: 'Europe/Brussels',
  time_known: 'exact',
  location: { name: 'Brussels', lat: 50.8467, lon: 4.3525 },
} as const;
const DATE_ONLY = { ...BRUSSELS, datetime: '1992-12-09T00:00:00+01:00', time_known: 'date_only' };

const BODIES: [id: string, name: string][] = [
  ['sun', 'Sun'],
  ['earth', 'Earth'],
  ['moon', 'Moon'],
  ['north_node', 'North Node'],
  ['south_node', 'South Node'],
  ['mercury', 'Mercury'],
  ['venus', 'Venus'],
  ['mars', 'Mars'],
  ['jupiter', 'Jupiter'],
  ['saturn', 'Saturn'],
  ['uranus', 'Uranus'],
  ['neptune', 'Neptune'],
  ['pluto', 'Pluto'],
];
/** gate.line at birth and at the design moment, in the order of `BODIES` (test vector, not a published value). */
const BIRTH = '26.1 45.1 20.5 26.5 45.5 14.3 60.5 56.1 48.2 13.1 54.2 54.3 43.6'.split(' ');
const DESIGN = '47.3 22.3 63.4 11.5 12.5 64.5 48.5 15.2 6.2 19.6 38.5 54.2 43.2'.split(' ');
/** The Sun's whole cells (status 7.1 and 7.2): computed, not published values. */
const SUN = { birth: '26.1.1.6.5', design: '47.3.2.5.4' } as const;
/** The derived items of status 7.6: computed, not published values. */
const DERIVED = {
  design_instant: '1992-09-11T15:51:17.044Z',
  centres: ['centre-1', 'centre-2', 'centre-3', 'centre-7'],
  channels: ['11-56', '12-22', '47-64'],
  type_id: 'type-4',
  authority_id: 'authority-1',
  profile: '1/3',
  definition_id: 'definition-1',
  cross: { angle_id: 'angle-1', gates: [26, 45, 47, 22] },
} as const;

/** Names and words the page must never carry (SPEC §12.12, status 9): the tradition's own names and the strings the product refuses. */
const REFUSED =
  /\b(Rave|bodygraph|incarnation|Generator|Manifestor|Manifesting|Projector|Reflector|Ajna|Sacral|Splenic|Spleen|Solar Plexus|Emotional|Self-Projected|Not-Self|Strategy|Signature|Throat|Heart|Root|Head|(?:Right|Left) Angle|Juxtaposition|(?:Gate|Channel|Cross|Centre|Center) of)\b/i;

const section = (page: Page) => page.getByRole('region', { name: 'Birth charts' });
const tabs = (page: Page) => section(page).getByRole('tab');
const hdTab = (page: Page) => section(page).getByRole('tab', { name: /^Human Design/ });
const panel = (page: Page) => section(page).getByRole('tabpanel');
/** One block of the tab (`moment`, `birth`, `design`, `summary`, `angle`). */
const block = (page: Page, key: string) => panel(page).locator(`[data-section="${key}"]`);
const row = (page: Page, key: string, name: string | RegExp) =>
  block(page, key).getByRole('row', typeof name === 'string' ? { name, exact: true } : { name });

const form = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });
const group = (page: Page) => form(page).getByRole('group', { name: 'Human Design', exact: true });
const hdSwitch = (page: Page) => group(page).getByRole('switch', { name: 'Show Human Design' });
const nodeSelect = (page: Page) => group(page).getByRole('combobox', { name: 'Lunar node used' });
const schoolSelect = (page: Page) =>
  group(page).getByRole('combobox', { name: 'School', exact: true });
const save = (page: Page) => form(page).getByRole('button', { name: 'Save: Charts' });

interface Cell {
  body: string;
  gate: number;
  line: number;
  colour: number;
  tone: number;
  base: number;
}
interface HdPayload {
  design_instant: string;
  birth: Cell[];
  design: Cell[];
  centres: string[];
  channels: string[];
  type_id: string;
  authority_id: string;
  profile: string;
  definition_id: string;
  cross: { angle_id: string | null; gates: number[] };
  library: { name: string; version: string };
  options: { node: string; school: string };
  pack: { pack: string | null; hash: string; school: string };
}
interface ChartRow {
  provider_id: string;
  status: string;
  code?: string | null;
  reason: string | null;
  payload: HdPayload | null;
  rendered_text?: Record<string, string>;
}
const apiCharts = async (diary: Diary, id: string) =>
  (await diary.get<{ charts: ChartRow[] }>(`/api/entities/${id}/charts`)).charts;
const apiHd = async (diary: Diary, id: string) =>
  (await apiCharts(diary, id)).find((c) => c.provider_id === 'human-design');
const detail = (diary: Diary, id: string) =>
  diary.get<{
    chart_states: { provider_id: string; status: string }[];
    derived_charts: { provider_id: string }[];
    left_system: { exports: unknown[] };
  }>(`/api/entities/${id}`);
const hdSettings = async (diary: Diary) =>
  (
    await diary.get<{ human_design: { enabled: boolean; node: string; school: string | null } }>(
      '/api/settings/charts',
    )
  ).human_design;
/** The switch and the options, through the real settings route (`PATCH /api/settings/charts` merges the `human_design` group). */
const hd = (diary: Diary, body: Record<string, unknown>) =>
  diary.send('PATCH', '/api/settings/charts', { human_design: body });
const on = (diary: Diary) => hd(diary, { enabled: true });
const cellText = (c: Cell) => `${c.gate}.${c.line}.${c.colour}.${c.tone}.${c.base}`;

async function needSwiss(diary: Diary) {
  test.skip((await ephemeris(diary)).backend !== 'swiss', SWISS_SKIP);
}

/** The person page with the Human Design tab open (the tab must be there). */
async function openHd(page: Page, id: string) {
  await openApp(page, `/entities/${id}`);
  await hdTab(page).click();
  await expect(hdTab(page)).toHaveAttribute('aria-selected', 'true');
  return panel(page);
}

/** Opens Settings > Charts once the group is there. */
async function openForm(page: Page) {
  await openApp(page, '/settings#charts');
  await expect(hdSwitch(page)).toBeVisible();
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

/** The redaction settings of one run: the clipboard profile, the birth data kept, nothing coarsened. */
async function redaction(diary: Diary, profile: string) {
  const cur = await diary.get<{ redaction_options: Record<string, unknown> }>('/api/settings');
  await diary.updateSettings({
    redaction_defaults: { clipboard: profile, file: profile },
    redaction_options: {
      ...cur.redaction_options,
      keep_birth_data: true,
      keep_locations: true,
      coarsen_dates: null,
    },
  });
}

/** Every word of the tab, hidden table captions included (stricter than what is seen). */
const tabText = async (page: Page) => (await panel(page).textContent()) ?? '';

test('off by default: no tab, no state, no Human Design row in the API, and the Settings group is off with no options', async ({
  page,
  diary,
}) => {
  const born = await person(diary, 'Hanna Human', { birth: BRUSSELS });
  expect(await hdSettings(diary)).toEqual({ enabled: false, node: 'true', school: null });
  expect(await apiHd(diary, born.id)).toBeUndefined();
  const d = await detail(diary, born.id);
  expect(d.chart_states.map((s) => s.provider_id)).not.toContain('human-design');
  expect(d.derived_charts.map((s) => s.provider_id)).not.toContain('human-design');

  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
  ]);
  await expect(section(page)).not.toContainText('Human Design');

  await openForm(page);
  await expect(hdSwitch(page)).not.toBeChecked();
  await expect(nodeSelect(page)).toHaveCount(0);
  await expect(schoolSelect(page)).toHaveCount(0);
});

test('switched on in Settings > Charts: the node and school selects come with the switch, then the Brussels chart (cells: a test vector from an MIT test file, not a published value; the rest: computed, not a published value) is on the page and in the API', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, 'Hanna Human', { birth: BRUSSELS });

  await openForm(page);
  await hdSwitch(page).click();
  await expect(hdSwitch(page)).toBeChecked();
  // The two options and the pack line appear with the switch; the first school option is the pack's default, the node has two values.
  await expect(nodeSelect(page).locator('option')).toHaveText(['True node (default)', 'Mean node']);
  await expect(schoolSelect(page).locator('option')).toHaveText([
    'Pack default: Common',
    'Common',
    'Type: the narrower link rule',
    'Authority: by channel',
  ]);
  await expect(schoolSelect(page)).toHaveValue('');
  await expect(nodeSelect(page)).toHaveValue('true');
  await expect(group(page)).toContainText('Chart-data pack in use: Human Design');
  await expect(group(page)).toContainText('human-design-default@1.0.0');
  // Switched off before saving, they go again (unsaved); switched on, they are back.
  await hdSwitch(page).click();
  await expect(nodeSelect(page)).toHaveCount(0);
  await hdSwitch(page).click();
  await expect(nodeSelect(page)).toBeVisible();
  await save(page).click();
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await hdSettings(diary)).toEqual({ enabled: true, node: 'true', school: null });

  // The tab, after the three that are always there, in the order of the providers.
  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
    'Human Design',
  ]);
  await hdTab(page).click();
  const he = panel(page);
  await expect(he.locator('[data-section]')).toHaveCount(5);

  // The design moment (computed, not a published value).
  await expect(row(page, 'moment', `Instant (UTC) ${DERIVED.design_instant}`)).toBeVisible();
  await expect(block(page, 'moment')).toContainText('88 degrees of longitude behind');
  // The 26 cells: gate.line from the test vector, in the order of the payload; the other three numbers are computed, not published.
  for (const [set, want] of [
    ['birth', BIRTH],
    ['design', DESIGN],
  ] as const)
    for (const [i, [, name]] of BODIES.entries()) {
      const [gate, line] = (want[i] ?? '').split('.');
      await expect(
        row(page, set, new RegExp(`^${name} ${gate}\\.${line}\\.[1-6]\\.[1-6]\\.[1-5]$`)),
        `${set} ${name}`,
      ).toBeVisible();
    }
  await expect(row(page, 'birth', `Sun ${SUN.birth}`)).toBeVisible();
  await expect(row(page, 'design', `Sun ${SUN.design}`)).toBeVisible();
  await expect(block(page, 'birth').locator('tbody tr')).toHaveCount(13);
  await expect(block(page, 'design').locator('tbody tr')).toHaveCount(13);
  // One activation to a table cell (the redaction trap of status 8.5).
  await expect(block(page, 'birth').locator('td.cell')).toHaveCount(13);
  await expect(block(page, 'design').locator('td.cell')).toHaveCount(13);
  // What follows from them (computed, not a published value).
  await expect(
    row(page, 'summary', 'Defined centres centre-1, centre-2, centre-3, centre-7'),
  ).toBeVisible();
  await expect(row(page, 'summary', 'Defined channels 11-56, 12-22, 47-64')).toBeVisible();
  await expect(row(page, 'summary', 'Type type-4')).toBeVisible();
  await expect(row(page, 'summary', 'Authority authority-1')).toBeVisible();
  await expect(row(page, 'summary', 'Profile 1/3')).toBeVisible();
  await expect(row(page, 'summary', 'Areas 1 (definition-1)')).toBeVisible();
  await expect(row(page, 'angle', 'Angle angle-1')).toBeVisible();
  await expect(row(page, 'angle', /^Gates \(.*\) 26, 45, 47, 22$/)).toBeVisible();
  // The pack line, the options in force and the fixed footer.
  await expect(he).toContainText(
    'Chart-data pack: human-design-default@1.0.0; School: Common; Node: True node; Ephemeris: swisseph',
  );
  await expect(he).toContainText(FOOTER('human-design'));
  // Tables only while the tab is a Table: no picture and no glossary buttons. FLIPPED BY DESIGN (MM.D wave 4, ADR-0136, the owner's answer of
  // 2026-12-01): the tab had no Print view link and no "Save as a picture" button before; it has both now (one each, 0 to 1). The picture itself
  // (the view switch "Picture and table") is tested in mm-wave4-human-design.spec.ts.
  await expect(he.locator('figure, svg.scene, [data-mark]')).toHaveCount(0);
  await expect(he.getByRole('link', { name: 'Print view' })).toHaveCount(1);
  await expect(he.getByRole('link', { name: 'Print view' })).toHaveAttribute(
    'href',
    /\/chart\/print\?kind=human-design&as_of=\d{4}-\d\d-\d\d$/,
  );
  await expect(he.getByRole('button', { name: 'Save as a picture' })).toHaveCount(1);
  await expect(he.getByRole('note').filter({ hasText: 'Not shown yet' })).toHaveCount(0);

  // The API says the same (a failing page must not hide a server fault), and the stored snapshot is there for the entry.
  const r = await apiHd(diary, born.id);
  expect(r).toMatchObject({ status: 'ok', code: null, reason: null });
  const p = r?.payload as HdPayload;
  expect(p.design_instant).toBe(DERIVED.design_instant);
  expect(p.birth.map((c) => c.body)).toEqual(BODIES.map(([id]) => id));
  expect(p.design.map((c) => c.body)).toEqual(BODIES.map(([id]) => id));
  expect(p.birth.map((c) => `${c.gate}.${c.line}`)).toEqual(BIRTH);
  expect(p.design.map((c) => `${c.gate}.${c.line}`)).toEqual(DESIGN);
  for (const c of [...p.birth, ...p.design]) {
    expect(c.colour, c.body).toBeGreaterThanOrEqual(1);
    expect(c.colour, c.body).toBeLessThanOrEqual(6);
    expect(c.tone, c.body).toBeGreaterThanOrEqual(1);
    expect(c.tone, c.body).toBeLessThanOrEqual(6);
    expect(c.base, c.body).toBeGreaterThanOrEqual(1);
    expect(c.base, c.body).toBeLessThanOrEqual(5);
  }
  expect(cellText(p.birth[0] as Cell)).toBe(SUN.birth);
  expect(cellText(p.design[0] as Cell)).toBe(SUN.design);
  expect(p).toMatchObject({
    centres: DERIVED.centres,
    channels: DERIVED.channels,
    type_id: DERIVED.type_id,
    authority_id: DERIVED.authority_id,
    profile: DERIVED.profile,
    definition_id: DERIVED.definition_id,
    cross: DERIVED.cross,
    options: { node: 'true', school: 'default' },
    pack: { school: 'default' },
  });
  expect(p.pack.pack).toBe('human-design-default@1.0.0');
  expect(p.library.name).toBe('swisseph');
  // The page's cells are the API's cells, character for character.
  expect(await block(page, 'birth').locator('td.cell').allTextContents()).toEqual(
    p.birth.map(cellText),
  );
  expect(await block(page, 'design').locator('td.cell').allTextContents()).toEqual(
    p.design.map(cellText),
  );
  const text = r?.rendered_text?.en ?? '';
  expect(text).toContain(`| Sun | ${SUN.birth} |`);
  expect(text).toContain('11-56, 12-22, 47-64');
  expect(text.trimEnd().endsWith(FOOTER('human-design'))).toBe(true);
  expect((await detail(diary, born.id)).derived_charts.map((s) => s.provider_id)).toContain(
    'human-design',
  );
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
  await expect(hdTab(page)).toHaveText('Human Design (not shown)');
  await hdTab(page).click();
  const note = panel(page).getByRole('note');
  await expect(note).toContainText('Not shown yet');
  await expect(note).toContainText(
    'The time of birth is not known. The design moment and the Moon need it, so add the time of birth (exact or approximate) to see this chart; Seshatlas never guesses one.',
  );
  await expect(note.getByRole('link')).toHaveText([
    'Add a time of birth: the design moment needs it',
  ]);
  await expect(
    note.getByRole('link', { name: 'Add a time of birth: the design moment needs it' }),
  ).toHaveAttribute('href', `/entities/${dateOnly.id}/edit#birth`);
  await expect(panel(page).locator('[data-section]')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await apiHd(diary, dateOnly.id)).toMatchObject({
    status: 'not_computable',
    code: 'BIRTH_TIME_UNKNOWN',
    reason: 'birth_time_unknown',
    payload: null,
  });
  expect(await serious(page), 'the typed state').toEqual([]);

  expect(await apiHd(diary, none.id)).toMatchObject({
    status: 'not_computable',
    code: 'BIRTH_REQUIRED',
    reason: 'birth_missing',
    payload: null,
  });
  // Giving the time (the fix the link names) gives the chart, with nothing guessed in between.
  await diary.send('PATCH', `/api/entities/${dateOnly.id}`, { birth: BRUSSELS });
  expect(await apiHd(diary, dateOnly.id)).toMatchObject({ status: 'ok' });
});

test('switched off again: the tab, the API state and a stored snapshot are gone from every reader; on again restores the same chart', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const born = await person(diary, 'Hanna Human', { birth: BRUSSELS });
  await on(diary);
  await openHd(page, born.id); // the tab is remembered as the last one looked at, and the entry's snapshot is stored
  await expect(panel(page)).toContainText(FOOTER('human-design'));
  const first = (await apiHd(diary, born.id))?.payload;
  expect(first).toBeTruthy();
  expect((await detail(diary, born.id)).derived_charts.map((s) => s.provider_id)).toContain(
    'human-design',
  );

  await hd(diary, { enabled: false });
  expect(await apiHd(diary, born.id)).toBeUndefined();
  const d = await detail(diary, born.id);
  expect(d.chart_states.map((s) => s.provider_id)).not.toContain('human-design');
  expect(
    d.derived_charts.map((s) => s.provider_id),
    'a stored snapshot of a system that is off',
  ).not.toContain('human-design');

  await page.reload();
  await expect(tabs(page)).toHaveCount(3);
  await expect(section(page)).not.toContainText('Human Design');
  await expect(panel(page)).toBeVisible(); // another tab took its place; the page did not break
  await expect(panel(page)).not.toContainText('Design moment');
  // The switch in Settings agrees, and the two options are gone with it.
  await openApp(page, '/settings#charts');
  await expect(hdSwitch(page)).not.toBeChecked();
  await expect(nodeSelect(page)).toHaveCount(0);
  await expect(schoolSelect(page)).toHaveCount(0);

  // On again: the same chart comes back, byte for byte.
  await on(diary);
  await openHd(page, born.id);
  await expect(row(page, 'summary', 'Type type-4')).toBeVisible();
  expect((await apiHd(diary, born.id))?.payload).toEqual(first);
  await openApp(page, '/settings#charts');
  await expect(hdSwitch(page)).toBeChecked();
});

test('node and school round trip through the form and through the settings route (PATCH /api/settings/charts), and a school the pack lacks is refused', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  await needSwiss(diary);
  const born = await person(diary, 'Hanna Human', { birth: BRUSSELS });
  await on(diary);
  const first = (await apiHd(diary, born.id))?.payload as HdPayload;
  expect(first.options).toEqual({ node: 'true', school: 'default' });

  // The form: choose, Save, the server holds it, the form shows it again after a reload.
  await openForm(page);
  await schoolSelect(page).selectOption('type-narrow');
  await nodeSelect(page).selectOption('mean');
  await save(page).click();
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await hdSettings(diary)).toEqual({ enabled: true, node: 'mean', school: 'type-narrow' });
  await openForm(page);
  await expect(schoolSelect(page)).toHaveValue('type-narrow');
  await expect(nodeSelect(page)).toHaveValue('mean');
  const mean = (await apiHd(diary, born.id))?.payload as HdPayload;
  expect(mean.options).toEqual({ node: 'mean', school: 'type-narrow' });
  expect(mean.pack.school).toBe('type-narrow');
  // The Sun, the design moment and the type of this chart do not depend on either option (both schools agree on it, status 7.6).
  expect(mean.design_instant).toBe(first.design_instant);
  expect(cellText(mean.birth[0] as Cell)).toBe(SUN.birth);
  expect(mean.type_id).toBe('type-4');
  await openHd(page, born.id);
  await expect(panel(page)).toContainText('School: Type: the narrower link rule');
  await expect(panel(page)).toContainText('Node: Mean node');

  // The route the form uses: both options set in one call, and a call that leaves them alone keeps them.
  await hd(diary, { school: 'authority-by-channel', node: 'true' });
  expect(await hdSettings(diary)).toEqual({
    enabled: true,
    node: 'true',
    school: 'authority-by-channel',
  });
  await hd(diary, { enabled: true });
  expect((await hdSettings(diary)).school).toBe('authority-by-channel');
  expect((await apiHd(diary, born.id))?.payload?.pack.school).toBe('authority-by-channel');

  // Refused: a school the pack does not have (CHART_SCHOOL_UNKNOWN) and a node that is not one of the two; nothing changes.
  const patch = (body: Record<string, unknown>) =>
    diary.raw('PATCH', '/api/settings/charts', { human_design: body });
  const unknown = await patch({ school: 'no-such-school' });
  expect(unknown.status()).toBe(422);
  expect(await unknown.text()).toContain('CHART_SCHOOL_UNKNOWN');
  const sideways = await patch({ node: 'sideways' });
  expect(sideways.status()).toBe(422);
  expect(await hdSettings(diary)).toEqual({
    enabled: true,
    node: 'true',
    school: 'authority-by-channel',
  });

  // Cleared: the options go back to the unset state and the payload is the first payload again, byte for byte.
  await hd(diary, { school: null, node: 'true' });
  expect(await hdSettings(diary)).toEqual({ enabled: true, node: 'true', school: null });
  await openForm(page);
  await expect(schoolSelect(page)).toHaveValue('');
  await expect(nodeSelect(page)).toHaveValue('true');
  expect((await apiHd(diary, born.id))?.payload).toEqual(first);
});

test('the page names no gate, channel, centre, type or authority, and has none of Rave, bodygraph, incarnation: the tab, the Settings group and the stored text', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await needSwiss(diary);
  const born = await person(diary, 'Hanna Human', { birth: BRUSSELS });
  await on(diary);

  await openHd(page, born.id);
  await expect(row(page, 'summary', 'Type type-4')).toBeVisible();
  const tab = await tabText(page);
  expect(tab, 'the tab, as text').toContain('26.1.1.6.5');
  expect(tab).not.toMatch(REFUSED);
  // Every label of the tab is a plain word of the calculation: nothing describes what an id or a number means.
  for (const word of ['strategy', 'signature', 'theme', 'aligned', 'meaning', 'means']) {
    expect(tab.toLowerCase(), word).not.toContain(word);
  }
  // The names under the tab itself: the tab label, the language note and the buttons.
  expect((await section(page).textContent()) ?? '').not.toMatch(REFUSED);

  await openForm(page);
  const settings = (await group(page).textContent()) ?? '';
  expect(settings, 'the Settings group, as text').toContain('Show Human Design');
  expect(settings).not.toMatch(REFUSED);
  for (const o of await group(page).locator('option').allTextContents())
    expect(o, 'an option label').not.toMatch(REFUSED);

  // The stored texts of every language, and the payload, are free of them too.
  const r = await apiHd(diary, born.id);
  for (const [lang, t] of Object.entries(r?.rendered_text ?? {})) {
    expect(t, lang).not.toMatch(REFUSED);
    expect(t.trimEnd().endsWith(FOOTER('human-design')) || lang !== 'en', lang).toBe(true);
  }
  expect(JSON.stringify(r?.payload)).not.toMatch(REFUSED);
});

test('copy as text: the clipboard holds the server text with the footer and no [phone], under the default profile and under pseudonymize with birth data kept; strip is refused; each copy is recorded', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the clipboard (a Chromium permission)');
  test.setTimeout(180_000);
  await needSwiss(diary);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const born = await person(diary, 'Hanna Human', { birth: BRUSSELS });
  await on(diary);
  const exports = async () => (await detail(diary, born.id)).left_system.exports.length;
  const checks = (copied: string) => {
    expect(copied).toContain(`| Sun | ${SUN.birth} |`);
    expect(copied).toContain(`| Sun | ${SUN.design} |`);
    expect(copied).toContain('11-56, 12-22, 47-64');
    expect(copied).toContain(DERIVED.design_instant);
    expect(copied).not.toContain('[phone]');
    expect(copied).not.toMatch(REFUSED);
    expect(copied.trimEnd().endsWith(FOOTER('human-design'))).toBe(true);
  };

  // The default profile (no redaction).
  await openHd(page, born.id);
  const served = (await apiHd(diary, born.id))?.rendered_text?.en;
  const plain = await copyText(page);
  expect(plain).toBe(served);
  checks(plain);
  expect(await exports()).toBe(1);
  expect((await detail(diary, born.id)).left_system.exports[0]).toMatchObject({
    chart_ref: { kind: 'entity_chart', providers: ['human-design'] },
  });

  // pseudonymize with the birth data kept: the layout of the render is what keeps the cells from reading as a telephone number.
  await redaction(diary, 'pseudonymize');
  await openHd(page, born.id);
  const pseudo = await copyText(page);
  checks(pseudo);
  expect(await exports()).toBe(2);

  // strip: the page offers the copy (it does not know the profile), the server refuses and says so; nothing is recorded.
  await diary.updateSettings({ redaction_defaults: { clipboard: 'strip', file: 'strip' } });
  const refused = await diary.raw('POST', `/api/entities/${born.id}/charts/copy`, {
    provider_id: 'human-design',
    language: 'en',
  });
  expect(refused.ok()).toBe(false);
  expect(await refused.text()).toContain('CHARTS_WITHHELD');
  expect(await refused.text()).not.toContain(SUN.birth);
  expect(await exports()).toBe(2);
});

const FOUR = [
  { name: /^紫微斗数/, footer: FOOTER('ziwei') },
  { name: /^八字/, footer: FOOTER('bazi') },
  { name: /^Western natal/, footer: FOOTER('western-astrology') },
  { name: /^Human Design/, footer: FOOTER('human-design') },
] as const;

test('keyboard only: the Settings group (Space on the switch, the school and the node by their keys, Save by Enter) and the four tabs (arrows, wrap, Home, End) work, and the group and the tab pass axe in light and dark', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  await needSwiss(diary);
  const born = await person(diary, 'Hanna Human', { birth: BRUSSELS });

  // The group: Space turns it on, one stop on the pack link, then the school, then the node.
  await openForm(page);
  await hdSwitch(page).focus();
  await page.keyboard.press('Space');
  await expect(hdSwitch(page)).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(group(page).getByRole('link', { name: /pack/i })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(schoolSelect(page)).toBeFocused();
  await page.keyboard.type('Type');
  await expect(schoolSelect(page)).toHaveValue('type-narrow');
  await page.keyboard.press('Tab');
  await expect(nodeSelect(page)).toBeFocused();
  await page.keyboard.type('Mean');
  await expect(nodeSelect(page)).toHaveValue('mean');
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Settings group, ${scheme}`).toEqual([]);
  }
  await save(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await hdSettings(diary)).toEqual({ enabled: true, node: 'mean', school: 'type-narrow' });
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

  await expect(row(page, 'summary', 'Type type-4')).toBeVisible();
  await expect(panel(page)).toContainText('Node: Mean node');
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Human Design tab, ${scheme}`).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the Settings group and the tab (two tables of 13 rows and the summary) do not scroll sideways, keep every table inside the screen, and pass axe in light and dark', async ({
    page,
    diary,
  }) => {
    test.setTimeout(150_000);
    await needSwiss(diary);
    const born = await person(diary, 'Hanna Human', { birth: BRUSSELS });
    await on(diary);
    await hd(diary, { school: 'type-narrow', node: 'mean' });

    await openForm(page);
    await expect(nodeSelect(page)).toBeVisible();
    await expect(schoolSelect(page)).toBeVisible();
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
    await hdTab(page).click();
    await expect(row(page, 'summary', 'Type type-4')).toBeVisible();
    await expect(row(page, 'birth', `Sun ${SUN.birth}`)).toBeVisible();
    await expect(panel(page)).toContainText(FOOTER('human-design'));
    // Every table of the tab fits the screen (they wrap their words instead of scrolling).
    expect(
      await panel(page)
        .locator('table')
        .evaluateAll((ts) => ts.every((t) => t.getBoundingClientRect().right <= window.innerWidth)),
    ).toBe(true);
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Human Design tab on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'Human Design tab on a phone, dark').toEqual([]);
  });
});
