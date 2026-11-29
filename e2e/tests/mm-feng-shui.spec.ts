// MM.7 (SPEC §12.14, status 9 and 10) in the browser: the Feng Shui tab is off until its switch (`charts.feng_shui.enabled`) is on; then a
// person with a birth date and a gender gets the Kua block (the year read, the number, the trigram, the group and the eight mansions as
// names by compass point), a property entity (made in the entity form, with a facing in degrees and an optional period, nothing filled
// in for it) gets the Flying Stars (the facing and sitting mountains, the period, the base, mountain and water stars of the nine palaces
// in the drawing order, one number to a cell) and, only after a year or a date is typed in Settings (no default, no placeholder), the
// annual stars (the plate, star 5, the Tai Sui and the Three Killings as names with their palaces, the month for a date). A part that is
// not shown says why in one plain sentence with the fix; the page names no direction, mansion, star or period as good or bad (P2). The
// same facts are read from the API (`GET /api/entities/:id/charts`) so that a failing page cannot hide a server fault. `year_boundary`
// and `target` round trip through the form and `PATCH /api/settings/charts`, a malformed target is refused, editing the facing refreshes
// the chart, copy as text goes through the chart gate and has no `[phone]` (status 9.3), the Settings group, the tab and the property
// section work with the keyboard alone, on a phone and under axe, light and dark; switching it off removes the tab and the state.
//
// Expected values (docs/handoffs/mm-7-status.md, sections 7.1, 7.2, 7.3, 7.6 and 7.7). The Kua of 1981 and 1973 are values a page prints
// ("published worked value"); the three flying-star charts FS-1 to FS-3 are equal to charts published in the Wikibooks book "Feng Shui /
// Flying Star Feng Shui" (CC BY-SA) for the same period and mountains, and are RECOMPUTED here as numbers in our own format, not copied
// (owner question 1, answer (a)). Every other value is "computed, not a published value": it was produced by this project's own
// arithmetic in the evidence step. The test names say which. No test needs the Swiss ephemeris: the instants of 立春 come from
// `lunar-typescript`.
import type { Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { animationsDone } from '../harness/ui.js';

const FOOTER = 'Computed by feng-shui v1. This is a calculation, not an interpretation.';
const SAVED = 'Chart settings saved. Charts are recalculated when you open them.';
const TARGET_BAD = 'Type a year such as 2026, or a real date such as 2026-06-15.';
const COMPASS_NOTE =
  'Facing as measured with a compass; no correction for magnetic declination is applied.';
const ORIGINAL_NOTE = 'No replacement star is applied: this is the original chart.';

const KL = 'Asia/Kuala_Lumpur';
const wall = (datetime: string, time_known: 'exact' | 'date_only' = 'exact') => ({
  calendar: 'solar',
  datetime,
  tz: KL,
  time_known,
});
/** 2024-02-04 12:00 on a UTC+8 clock: before the instant of 立春 (16:27), so the year read is 2023 (status 7.2 row 1). */
const BEFORE = wall('2024-02-04T12:00:00+08:00');
/** 17:00 the same day: the instant has passed, so `lichun` reads 2024 and the lunar new year (2024-02-10) reads 2023 (status 7.2 row 2). */
const AFTER = wall('2024-02-04T17:00:00+08:00');
/** A property that began on a date with no time of day: the period is read from it (status 7.7). */
const BEGAN = wall('2005-06-15T00:00:00+08:00', 'date_only');

/** The Eight Mansions of Kua 4 and Kua 3, in the payload's compass order N, NE, E, SE, S, SW, W, NW (computed, not a published value). */
const KUA_4 = [
  ['N', 'Sheng Qi (生气)'],
  ['NE', 'Jue Ming (绝命)'],
  ['E', 'Yan Nian (延年)'],
  ['SE', 'Fu Wei (伏位)'],
  ['S', 'Tian Yi (天医)'],
  ['SW', 'Wu Gui (五鬼)'],
  ['W', 'Liu Sha (六煞)'],
  ['NW', 'Huo Hai (祸害)'],
];
const KUA_3 = [
  ['N', 'Tian Yi (天医)'],
  ['NE', 'Liu Sha (六煞)'],
  ['E', 'Fu Wei (伏位)'],
  ['SE', 'Yan Nian (延年)'],
  ['S', 'Sheng Qi (生气)'],
  ['SW', 'Huo Hai (祸害)'],
  ['W', 'Jue Ming (绝命)'],
  ['NW', 'Wu Gui (五鬼)'],
];
const DRAWN = ['SE', 'S', 'SW', 'E', 'centre', 'W', 'NE', 'N', 'NW'];

/** FS-1, FS-2 and FS-3 of status 7.3 (equal to published charts, recomputed): base, mountain and water plates drawn South at the top. */
const FS1 = {
  facing: 75,
  period: 9,
  base: '8 4 6 / 7 9 2 / 3 5 1',
  mountain: '3 7 5 / 4 2 9 / 8 6 1',
  water: '6 2 4 / 5 7 9 / 1 3 8',
};
const FS2 = {
  facing: 180,
  period: 9,
  base: '8 4 6 / 7 9 2 / 3 5 1',
  mountain: '6 1 8 / 7 5 3 / 2 9 4',
  water: '3 8 1 / 2 4 6 / 7 9 5',
};
/** Status 7.7: facing 165 and the period 8 read from 2005-06-15 (computed, not a published value). */
const DATED = {
  base: '7 3 5 / 6 8 1 / 2 4 9',
  mountain: '5 9 7 / 6 4 2 / 1 8 3',
  water: '2 7 9 / 1 3 5 / 6 8 4',
};
/** The annual plates of status 7.6 (computed, not published values): 2026 and 2027; the month of 2026-06-15 is the 午 month, centre 4. */
const Y2026 = '9 5 7 / 8 1 3 / 4 6 2';
const Y2027 = '8 4 6 / 7 9 2 / 3 5 1';
const M2026_06 = '3 8 1 / 2 4 6 / 7 9 5';

/** The strings the product refuses (P2), the lists of `apps/web/src/lib/charts/feng-shui-words.test.ts`. */
const EN_REFUSED =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|fortune|harm\w*|danger\w*|safe|safety|strong|weak|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*|means|meaning|indicat\w+|signif\w+|promis\w+|give[sn]?|bring[s]?|wealth|health|career|luck\w*|compatib\w+|suits?|avoid|place your|move your)\b/i;
const ZH_REFUSED =
  /会|會|吉|凶|有利|不利|吉祥|旺|衰|强|強|弱|财运|財運|运势|運勢|预测|預測|化解|相合|相克|相冲|相沖|宜|忌/;
/** A gloss of a mansion, a killing or a star: the names stand alone. */
const GLOSS =
  /\b(life|generating breath|heavenly doctor|extended years|stability|mishap|five ghosts|six killings|total loss|prosper|misfortune|calamity|robbery|disaster|annual killing)\b/i;

const section = (page: Page) => page.getByRole('region', { name: 'Birth charts' });
const tabs = (page: Page) => section(page).getByRole('tab');
const fsTab = (page: Page) => section(page).getByRole('tab', { name: /^Feng Shui/ });
const panel = (page: Page) => section(page).getByRole('tabpanel');
/** One block of the tab (`kua`, `flying`, `annual`). */
const block = (page: Page, key: string) => panel(page).locator(`[data-section="${key}"]`);
/** The text of every cell of a table of the tab, a row at a time (the row header first). */
const tableRows = (page: Page, key: string) =>
  panel(page)
    .locator(`table[data-table="${key}"] tbody tr`)
    .evaluateAll((trs) =>
      trs.map((tr) => Array.from(tr.children, (c) => (c.textContent ?? '').trim())),
    );
/** A plate as the status file draws it, South at the top: rows SE S SW / E centre W / NE N NW; `col` is the column of the table. */
const grid = (rows: string[][], col: number) =>
  [0, 3, 6]
    .map((i) =>
      rows
        .slice(i, i + 3)
        .map((r) => r[col])
        .join(' '),
    )
    .join(' / ');
const palaceOrder = (rows: string[][]) => rows.map((r) => r[0]);

const form = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });
const group = (page: Page) => form(page).getByRole('group', { name: 'Feng Shui', exact: true });
const fsSwitch = (page: Page) => group(page).getByRole('switch', { name: 'Show Feng Shui' });
const boundarySelect = (page: Page) =>
  group(page).getByRole('combobox', { name: 'Year read from', exact: true });
const schoolSelect = (page: Page) =>
  group(page).getByRole('combobox', { name: 'School', exact: true });
const targetInput = (page: Page) =>
  group(page).getByRole('textbox', { name: /^Annual stars for \(a year or a date\)/ });
const save = (page: Page) => form(page).getByRole('button', { name: 'Save: Charts' });

interface Mansion {
  id: string;
  direction: string;
}
interface Plate {
  centre: number;
  direction: string;
}
interface Place {
  mountain: string;
  palace: string;
}
interface FsPayload {
  kua:
    | {
        status: 'ok';
        year: number;
        year_boundary: string;
        raw: number;
        number: number;
        converted: boolean;
        trigram: string;
        group: string;
        mansions: Mansion[];
      }
    | { status: 'unavailable'; reason: string };
  flying_stars:
    | {
        status: 'ok';
        facing: { degrees: number; mountain: string; palace: string; reading: string };
        sitting: Place;
        period: { number: number; source: string };
        mountain_plate: Plate;
        water_plate: Plate;
        palaces: { palace: string; base: number; mountain: number; water: number }[];
      }
    | { status: 'unavailable'; reason: string };
  annual:
    | {
        status: 'ok';
        target: string;
        year: number;
        centre_star: number;
        palaces: { palace: string; star: number }[];
        star_5_palace: string;
        tai_sui: Place & { branch: string };
        three_killings: (Place & { id: string; branch: string })[];
        month?: { index: number; branch: string; centre_star: number };
      }
    | { status: 'unavailable'; reason: string };
  options: { year_boundary: string; target: string | null; school: string };
  pack: { pack: string | null; hash: string; school: string };
}
interface ChartRow {
  provider_id: string;
  status: string;
  code?: string | null;
  reason: string | null;
  payload: FsPayload | null;
  rendered_text?: Record<string, string>;
}
const apiCharts = async (diary: Diary, id: string) =>
  (await diary.get<{ charts: ChartRow[] }>(`/api/entities/${id}/charts`)).charts;
const apiFs = async (diary: Diary, id: string) =>
  (await apiCharts(diary, id)).find((c) => c.provider_id === 'feng-shui');
/** The payload of an entity whose chart is there (the type narrows the three blocks that a test then reads). */
const payloadOf = async (diary: Diary, id: string) => {
  const p = (await apiFs(diary, id))?.payload;
  if (!p) throw new Error('no Feng Shui payload');
  return p;
};
const detail = (diary: Diary, id: string) =>
  diary.get<{
    chart_states: { provider_id: string; status: string }[];
    derived_charts: { provider_id: string }[];
    left_system: { exports: unknown[] };
  }>(`/api/entities/${id}`);
interface FsSettings {
  enabled: boolean;
  year_boundary: string | null;
  target: string | null;
  school: string | null;
}
const fsSettings = async (diary: Diary) =>
  (await diary.get<{ feng_shui: FsSettings }>('/api/settings/charts')).feng_shui;
/** The switch and the options, through the real settings route (`PATCH /api/settings/charts` merges the `feng_shui` group). */
const fs = (diary: Diary, body: Record<string, unknown>) =>
  diary.send('PATCH', '/api/settings/charts', { feng_shui: body });
const on = (diary: Diary) => fs(diary, { enabled: true });
const refused = (diary: Diary, body: Record<string, unknown>) =>
  diary.raw('PATCH', '/api/settings/charts', { feng_shui: body });
const OFF: FsSettings = { enabled: false, year_boundary: null, target: null, school: null };
const ON: FsSettings = { ...OFF, enabled: true };

/** A property entity (type `property`, the facts typed as measured), optionally begun on a date. */
const house = (diary: Diary, name: string, over: Record<string, unknown> = {}) =>
  diary.send<{ id: string; name: string }>('POST', '/api/entities', {
    type: 'property',
    name,
    property: { facing_degrees: FS2.facing, period: FS2.period },
    ...over,
  });
const man = (diary: Diary, name: string, birth: Record<string, unknown> = BEFORE) =>
  person(diary, name, { gender: 'male', birth });

/** The entity page with the Feng Shui tab open (the tab must be there). */
async function openFs(page: Page, id: string) {
  await openApp(page, `/entities/${id}`);
  await fsTab(page).click();
  await expect(fsTab(page)).toHaveAttribute('aria-selected', 'true');
  return panel(page);
}

/** Opens Settings > Charts once the group is there. */
async function openForm(page: Page) {
  await openApp(page, '/settings#charts');
  await expect(fsSwitch(page)).toBeVisible();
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

/** The new-entity form with the type Property chosen: the property section is there. */
const propertySection = (page: Page) => page.getByRole('region', { name: 'The property' });
const facingInput = (page: Page) =>
  page.getByLabel('Facing in degrees (as measured with a compass)');
const periodSelect = (page: Page) =>
  propertySection(page).getByRole('combobox', { name: /^Period/ });
async function openNewProperty(page: Page, name = '') {
  await openApp(page, '/entities/new');
  await page.getByRole('combobox', { name: 'Type', exact: true }).selectOption('property');
  await expect(propertySection(page)).toBeVisible();
  if (name) await page.getByLabel('Name', { exact: true }).fill(name);
}

test('off by default: no tab, no state, no Feng Shui row in the API for a person or a property, and the Settings group is off with no options', async ({
  page,
  diary,
}) => {
  const born = await man(diary, 'Ming Man');
  const home = await house(diary, 'Alpha House');
  await expect.poll(() => fsSettings(diary)).toEqual(OFF);
  for (const id of [born.id, home.id]) {
    expect(await apiFs(diary, id)).toBeUndefined();
    const d = await detail(diary, id);
    expect(d.chart_states.map((s) => s.provider_id)).not.toContain('feng-shui');
    expect(d.derived_charts.map((s) => s.provider_id)).not.toContain('feng-shui');
  }

  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
  ]);
  await expect(section(page)).not.toContainText('Feng Shui');

  await openForm(page);
  await expect(fsSwitch(page)).not.toBeChecked();
  await expect(boundarySelect(page)).toHaveCount(0);
  await expect(schoolSelect(page)).toHaveCount(0);
  await expect(targetInput(page)).toHaveCount(0);
});

test('a person with a birth date and a gender: the switch brings year_boundary, school and an empty target (no default, no placeholder); 2026 is saved and cleared; then the Kua block is on the page and in the API (Kua 4: computed, not a published value; 1981 and 1973: published worked values)', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const born = await man(diary, 'Ming Man');

  await openForm(page);
  await fsSwitch(page).click();
  await expect(fsSwitch(page)).toBeChecked();
  // The options and the pack line come with the switch; the boundary has no value set and the target is empty with no placeholder.
  await expect(boundarySelect(page).locator('option')).toHaveText([
    'Not set (the school decides, else the default)',
    'The instant of 立春 (default)',
    'The lunar new year',
  ]);
  await expect(boundarySelect(page)).toHaveValue('');
  await expect(schoolSelect(page).locator('option')).toHaveText([
    'Pack default: Common',
    'Common',
    'Kua year from the lunar new year',
  ]);
  await expect(schoolSelect(page)).toHaveValue('');
  await expect(group(page)).toContainText('feng-shui-default@1.0.0');
  await expect(targetInput(page)).toBeVisible();
  await expect(targetInput(page)).toHaveValue('');
  expect(await targetInput(page).getAttribute('placeholder')).toBeNull();
  await expect(group(page)).toContainText('There is no default');
  // Switched off before saving, they go again (unsaved); switched on, they are back.
  await fsSwitch(page).click();
  await expect(targetInput(page)).toHaveCount(0);
  await fsSwitch(page).click();
  await expect(targetInput(page)).toBeVisible();
  // Type 2026 and save: the server holds it and the form shows it again.
  await targetInput(page).fill('2026');
  await save(page).click();
  await expect(page.getByText(SAVED).first()).toBeVisible();
  await expect.poll(() => fsSettings(diary)).toEqual({ ...ON, target: '2026' });
  await openForm(page);
  await expect(targetInput(page)).toHaveValue('2026');
  // Clear it: an empty field is null, and the field is empty again with no placeholder.
  await targetInput(page).fill('');
  await save(page).click();
  await expect(page.getByText(SAVED).first()).toBeVisible();
  await expect.poll(() => fsSettings(diary)).toEqual(ON);
  await openForm(page);
  await expect(targetInput(page)).toHaveValue('');
  expect(await targetInput(page).getAttribute('placeholder')).toBeNull();

  // The tab, after the three that are always there.
  await openApp(page, `/entities/${born.id}`);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
    'Feng Shui',
  ]);
  await fsTab(page).click();
  await expect(block(page, 'kua').getByRole('heading', { name: 'Kua' })).toBeVisible();
  await expect(panel(page).locator('[data-section]')).toHaveCount(3);
  // The year read, the number, the trigram and the group (computed, not a published value: status 7.2 row 1, Kua 4).
  expect(await tableRows(page, 'kua')).toEqual([
    ['Year read', '2023'],
    ['Year read from', '立春'],
    ['Raw number', '4'],
    ['Kua number', '4'],
    ['Trigram', 'Xun (巽)'],
    ['Group', 'East group (东四命)'],
  ]);
  // The eight mansions as names with their direction, in compass order, no grouping and no gloss.
  expect(await tableRows(page, 'mansions')).toEqual(KUA_4);
  // The other two blocks say why they are not shown, in one plain sentence, and the target is fixed in Settings.
  await expect(block(page, 'flying')).toContainText(
    'Not shown: no facing is recorded. The Flying Stars are read from the facing of a property.',
  );
  await expect(block(page, 'flying').locator('table')).toHaveCount(0);
  await expect(block(page, 'annual')).toContainText(
    'Not shown: no year or date is typed in Settings. There is no default.',
  );
  await expect(
    block(page, 'annual').getByRole('link', { name: 'Open the chart settings' }),
  ).toHaveAttribute('href', /\/settings#charts$/);
  await expect(panel(page)).toContainText(FOOTER);
  // No picture while the tab is a Table (the default). The Print view link and "Save as a picture" flipped by design (MM.D, wave 1: the
  // compass and the plate are pictures of this tab now, approved in the diagrams status 4.4): they are on the tab, once each.
  await expect(panel(page).locator('figure, svg.scene, [data-mark], img, canvas')).toHaveCount(0);
  await expect(panel(page).getByRole('link', { name: 'Print view' })).toHaveCount(1);
  await expect(panel(page).getByRole('button', { name: 'Save as a picture' })).toHaveCount(1);

  // The API says the same (a failing page must not hide a server fault); the stored snapshot is there for the entry.
  const r = await apiFs(diary, born.id);
  expect(r).toMatchObject({ status: 'ok', code: null, reason: null });
  const p = r?.payload as FsPayload;
  expect(p.kua).toMatchObject({
    status: 'ok',
    year: 2023,
    year_boundary: 'lichun',
    raw: 4,
    number: 4,
    converted: false,
    trigram: 'xun',
    group: 'east',
  });
  expect(p.kua.status === 'ok' && p.kua.mansions.map((m) => `${m.direction}=${m.id}`)).toEqual([
    'N=sheng-qi',
    'NE=jue-ming',
    'E=yan-nian',
    'SE=fu-wei',
    'S=tian-yi',
    'SW=wu-gui',
    'W=liu-sha',
    'NW=huo-hai',
  ]);
  expect(p.flying_stars).toEqual({ status: 'unavailable', reason: 'facing_missing' });
  expect(p.annual).toEqual({ status: 'unavailable', reason: 'target_required' });
  expect(p.options).toEqual({ year_boundary: 'lichun', target: null, school: 'default' });
  expect(p.pack.pack).toBe('feng-shui-default@1.0.0');
  const text = r?.rendered_text?.en ?? '';
  expect(text).toContain('| N | Sheng Qi (生气) |');
  expect(text).toContain('| SE | Fu Wei (伏位) |');
  expect(text.trimEnd().endsWith(FOOTER)).toBe(true);
  expect((await detail(diary, born.id)).derived_charts.map((s) => s.provider_id)).toContain(
    'feng-shui',
  );

  // The Kua of 1981 (a man) and 1973 (a woman) are published worked values (status 7.1): the formula, read by the API.
  for (const [gender, year, number] of [
    ['male', 1981, 1],
    ['female', 1973, 6],
  ] as const) {
    const e = await person(diary, `Pub ${year}`, {
      gender,
      birth: {
        calendar: 'solar',
        datetime: `${year}-06-15T04:00:00+00:00`,
        tz: 'UTC',
        time_known: 'exact',
      },
    });
    expect((await payloadOf(diary, e.id)).kua, `${gender} ${year}`).toMatchObject({
      status: 'ok',
      year,
      number,
    });
  }
});

test('a property made in the entity form: the property section has the facing in degrees with the compass hint and a period select with an empty choice, no default and no prefill; a facing of 360 is refused; the typed 180 degrees and period 9 give FS-2 (computed, not a published value; equal to a published chart, recomputed, not copied)', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await on(diary);

  await openNewProperty(page, 'Alpha House');
  // The section: two optional numbers, nothing filled in for them.
  await expect(propertySection(page)).toContainText(
    'Two numbers you read yourself. Both are optional, and nothing is filled in for you.',
  );
  await expect(facingInput(page)).toHaveValue('');
  expect(await facingInput(page).getAttribute('placeholder')).toBeNull();
  await expect(propertySection(page)).toContainText(
    'Clockwise from North: 0 up to but not including 360. Seshatlas corrects nothing for magnetic declination.',
  );
  await expect(periodSelect(page)).toHaveValue('');
  await expect(periodSelect(page).locator('option')).toHaveText([
    'Not set',
    '1',
    '2',
    '3',
    '4',
    '5',
    '6',
    '7',
    '8',
    '9',
  ]);
  // 360 is refused with the code's own sentence and nothing is saved; a facing of 0 is fine (the range is 0 up to but not including 360).
  await facingInput(page).fill('360');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Use a number from 0 up to but not including 360.')).toBeVisible();
  await expect(page).toHaveURL(/\/entities\/new$/);
  // The typed numbers.
  await facingInput(page).fill('180');
  await periodSelect(page).selectOption('9');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/entities\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').pop() as string;

  // The tab: only the Flying Stars can be computed for a property with no birth and no gender.
  await expect(tabs(page).filter({ hasText: 'Feng Shui' })).toHaveCount(1);
  await fsTab(page).click();
  await expect(fsTab(page)).toHaveAttribute('aria-selected', 'true');
  await expect(block(page, 'flying').getByRole('heading', { name: 'Flying Stars' })).toBeVisible();
  // Computed, not a published value: the facing mountain, sitting mountain, period and the two centres.
  expect(await tableRows(page, 'flying')).toEqual([
    ['Facing (degrees)', '180.0'],
    ['Facing mountain', 'Wu (午)'],
    ['Facing palace', 'S'],
    ['Sitting mountain', 'Zi (子)'],
    ['Sitting palace', 'N'],
    ['Period', '9'],
    ['Period taken from', 'typed'],
    ['Mountain plate centre', '5 Yellow (五黄)'],
    ['Mountain plate flight', 'reverse'],
    ['Water plate centre', '4 Green (四绿)'],
    ['Water plate flight', 'forward'],
  ]);
  await expect(block(page, 'flying')).toContainText(COMPASS_NOTE);
  await expect(block(page, 'flying')).toContainText(ORIGINAL_NOTE);
  await expect(block(page, 'flying')).toContainText(
    'Palaces are listed in the drawing order (South at the top, left to right).',
  );
  // The nine palaces in the drawing order, one number to a cell: FS-2 (equal to a published chart, recomputed, not copied).
  const palaces = await tableRows(page, 'palaces');
  expect(palaceOrder(palaces)).toEqual(DRAWN);
  expect(palaces.map((r) => r.length)).toEqual(Array(9).fill(4));
  expect(grid(palaces, 1)).toBe(FS2.base);
  expect(grid(palaces, 2)).toBe(FS2.mountain);
  expect(grid(palaces, 3)).toBe(FS2.water);
  await expect(panel(page).locator('table[data-table="palaces"] thead th')).toHaveText([
    'Palace',
    'Base',
    'Mountain',
    'Water',
  ]);
  // The Kua block says why it is not shown, and there is no fix link for a part that is not a missing entry.
  await expect(block(page, 'kua')).toContainText(
    'Not shown: no date of birth is recorded. No time of day is needed, except on the day the year changes.',
  );
  await expect(panel(page)).toContainText(FOOTER);

  // The API says the same.
  const r = await apiFs(diary, id);
  expect(r).toMatchObject({ status: 'ok', code: null, reason: null });
  const p = r?.payload as FsPayload;
  expect(p.flying_stars).toMatchObject({
    status: 'ok',
    facing: { degrees: 180, mountain: 'wu', palace: 's', reading: 'compass' },
    sitting: { mountain: 'zi', palace: 'n' },
    period: { number: 9, source: 'typed' },
    mountain_plate: { centre: 5, direction: 'reverse' },
    water_plate: { centre: 4, direction: 'forward' },
  });
  if (p.flying_stars.status !== 'ok') throw new Error('flying stars are ok above');
  expect(p.flying_stars.palaces.map((c) => c.palace)).toEqual([
    'se',
    's',
    'sw',
    'e',
    'c',
    'w',
    'ne',
    'n',
    'nw',
  ]);
  expect(p.kua).toEqual({ status: 'unavailable', reason: 'birth_missing' });
  const text = r?.rendered_text?.en ?? '';
  expect(text).toContain('| centre | 9 | 5 | 4 |');
  expect(text).toContain(COMPASS_NOTE);
  expect(text.trimEnd().endsWith(FOOTER)).toBe(true);
  // The saved facts, as typed.
  expect(
    (
      await diary.get<{ entity: { property: { facing_degrees: number; period: number } } }>(
        `/api/entities/${id}`,
      )
    ).entity.property,
  ).toEqual({ facing_degrees: 180, period: 9 });
});

test('a property that began on a date: the period is read from the date (period 8, "the date"), status 7.7 at facing 165 (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  await on(diary);
  const dated = await house(diary, 'Dated House', {
    property: { facing_degrees: 165 },
    birth: BEGAN,
  });
  await openFs(page, dated.id);
  const rows = await tableRows(page, 'flying');
  expect(rows.slice(0, 7)).toEqual([
    ['Facing (degrees)', '165.0'],
    ['Facing mountain', 'Bing (丙)'],
    ['Facing palace', 'S'],
    ['Sitting mountain', 'Ren (壬)'],
    ['Sitting palace', 'N'],
    ['Period', '8'],
    ['Period taken from', 'the date'],
  ]);
  const palaces = await tableRows(page, 'palaces');
  expect(grid(palaces, 1)).toBe(DATED.base);
  expect(grid(palaces, 2)).toBe(DATED.mountain);
  expect(grid(palaces, 3)).toBe(DATED.water);
  const p = await payloadOf(diary, dated.id);
  expect(p.flying_stars).toMatchObject({ status: 'ok', period: { number: 8, source: 'date' } });
  // A typed period wins over the date (the person's entry): 9 gives the chart of status 7.7 at period 9.
  await diary.send('PATCH', `/api/entities/${dated.id}`, {
    property: { facing_degrees: 165, period: 9 },
  });
  expect((await payloadOf(diary, dated.id)).flying_stars).toMatchObject({
    period: { number: 9, source: 'typed' },
  });
});

test('a property with no facing shows the typed state FACING_REQUIRED (facing_missing) with the fix link to the property section; a facing and no period shows period_missing with two fix links', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await on(diary);
  const bare = await house(diary, 'Bare House', { property: null });
  const noPeriod = await house(diary, 'No Period House', { property: { facing_degrees: 90 } });

  await openApp(page, `/entities/${bare.id}`);
  await expect(fsTab(page)).toHaveText('Feng Shui (not shown)');
  await fsTab(page).click();
  const note = panel(page).getByRole('note');
  await expect(note).toContainText('Not shown yet');
  await expect(note).toContainText(
    'No facing is recorded for this property. Add the facing in degrees, as measured with a compass, to see the Flying Stars.',
  );
  await expect(note.getByRole('link')).toHaveText(['Add the facing of the property']);
  await expect(note.getByRole('link', { name: 'Add the facing of the property' })).toHaveAttribute(
    'href',
    `/entities/${bare.id}/edit#ef-property`,
  );
  await expect(panel(page).locator('[data-section]')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await apiFs(diary, bare.id)).toMatchObject({
    status: 'not_computable',
    code: 'FACING_REQUIRED',
    reason: 'facing_missing',
    payload: null,
  });
  expect(await serious(page), 'the typed state').toEqual([]);
  // The fix link goes to the property section of the entity form, and the section is there.
  await note.getByRole('link', { name: 'Add the facing of the property' }).click();
  await expect(page).toHaveURL(new RegExp(`/entities/${bare.id}/edit#ef-property$`));
  await expect(propertySection(page)).toBeVisible();

  // A facing and nothing to read a period from: two ways to fix it, the period and the date the property began.
  await openApp(page, `/entities/${noPeriod.id}`);
  await fsTab(page).click();
  const note2 = panel(page).getByRole('note');
  await expect(note2).toContainText(
    'This property has a facing, but no period and no date to read one from. Type the period, or the date the property began, to see the Flying Stars.',
  );
  await expect(note2.getByRole('link')).toHaveText([
    'Type the period of the property',
    'Type the date the property began',
  ]);
  await expect(
    note2.getByRole('link', { name: 'Type the period of the property' }),
  ).toHaveAttribute('href', `/entities/${noPeriod.id}/edit#ef-property`);
  await expect(
    note2.getByRole('link', { name: 'Type the date the property began' }),
  ).toHaveAttribute('href', `/entities/${noPeriod.id}/edit#birth`);
  expect(await apiFs(diary, noPeriod.id)).toMatchObject({
    status: 'not_computable',
    reason: 'period_missing',
    payload: null,
  });
  // The fix (typing the period) gives the chart, with nothing guessed in between.
  await diary.send('PATCH', `/api/entities/${noPeriod.id}`, {
    property: { facing_degrees: 90, period: 7 },
  });
  expect(await apiFs(diary, noPeriod.id)).toMatchObject({ status: 'ok' });
});

test('the annual block is absent until a target is typed in Settings (target_required, with the link); a year then shows star 5, the Tai Sui and the Three Killings as names with palaces, a date adds the month, another year replaces it (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await on(diary);
  const home = await house(diary, 'Alpha House');

  // Before: the tab says where the year is typed, and the API says it is a typed state.
  await openFs(page, home.id);
  await expect(block(page, 'annual')).toContainText(
    'Not shown: no year or date is typed in Settings. There is no default.',
  );
  await expect(block(page, 'annual').locator('table')).toHaveCount(0);
  await block(page, 'annual').getByRole('link', { name: 'Open the chart settings' }).click();
  await expect(page).toHaveURL(/\/settings#charts$/);
  await expect(targetInput(page)).toHaveValue('');
  expect((await payloadOf(diary, home.id)).annual).toEqual({
    status: 'unavailable',
    reason: 'target_required',
  });

  // Typed in Settings: 2026.
  await targetInput(page).fill('2026');
  await save(page).click();
  await expect(page.getByText(SAVED).first()).toBeVisible();
  await openFs(page, home.id);
  expect(await tableRows(page, 'annual')).toEqual([
    ['Target', '2026'],
    ['Year', '2026'],
    ['Centre star', '1 White (一白)'],
    ['Star 5 in the palace', 'S'],
  ]);
  await expect(block(page, 'annual')).toContainText(
    'Years and months turn at 00:00 of the 立春 and 節 dates.',
  );
  const plate = await tableRows(page, 'annual-plate');
  expect(palaceOrder(plate)).toEqual(DRAWN);
  expect(grid(plate, 1)).toBe(Y2026);
  await expect(panel(page).locator('table[data-table="positions"] thead th')).toHaveText([
    'Name',
    'Branch',
    'Mountain',
    'Palace',
  ]);
  expect(await tableRows(page, 'positions')).toEqual([
    ['Tai Sui', 'Wu (午)', 'Wu (午)', 'S'],
    ['Jie Sha (劫煞)', 'Hai (亥)', 'Hai (亥)', 'NW'],
    ['Zai Sha (灾煞)', 'Zi (子)', 'Zi (子)', 'N'],
    ['Sui Sha (岁煞)', 'Chou (丑)', 'Chou (丑)', 'NE'],
  ]);
  // A year has no month.
  await expect(block(page, 'annual').getByRole('heading', { name: 'Month' })).toHaveCount(0);
  await expect(panel(page).locator('table[data-table="month"]')).toHaveCount(0);
  const a = (await payloadOf(diary, home.id)).annual;
  expect(a).toMatchObject({
    status: 'ok',
    target: '2026',
    year: 2026,
    centre_star: 1,
    star_5_palace: 's',
    tai_sui: { branch: 'wu', mountain: 'wu', palace: 's' },
  });
  if (a.status !== 'ok') throw new Error('annual is ok above');
  expect(a.month).toBeUndefined();
  expect(a.three_killings.map((k) => `${k.id}=${k.branch}/${k.palace}`)).toEqual([
    'jie-sha=hai/nw',
    'zai-sha=zi/n',
    'sui-sha=chou/ne',
  ]);

  // A date adds the month (the 午 month, the fifth, its centre star 4) and its plate.
  await fs(diary, { target: '2026-06-15' });
  await openFs(page, home.id);
  expect(await tableRows(page, 'annual')).toEqual([
    ['Target', '2026-06-15'],
    ['Year', '2026'],
    ['Centre star', '1 White (一白)'],
    ['Star 5 in the palace', 'S'],
  ]);
  expect(await tableRows(page, 'month')).toEqual([
    ['Month number (the month of 寅 is 1)', '5'],
    ['Branch', 'Wu (午)'],
    ['Centre star', '4 Green (四绿)'],
  ]);
  expect(grid(await tableRows(page, 'month-plate'), 1)).toBe(M2026_06);
  expect((await payloadOf(diary, home.id)).annual).toMatchObject({
    month: { index: 5, branch: 'wu', centre_star: 4 },
  });

  // Another year replaces the block: 2027 is a 未 year (Tai Sui in SW), star 5 in N.
  await fs(diary, { target: '2027' });
  await openFs(page, home.id);
  expect(grid(await tableRows(page, 'annual-plate'), 1)).toBe(Y2027);
  expect(await tableRows(page, 'positions')).toEqual([
    ['Tai Sui', 'Wei (未)', 'Wei (未)', 'SW'],
    ['Jie Sha (劫煞)', 'Shen (申)', 'Shen (申)', 'SW'],
    ['Zai Sha (灾煞)', 'Yǒu (酉)', 'Yǒu (酉)', 'W'],
    ['Sui Sha (岁煞)', 'Xu (戌)', 'Xu (戌)', 'NW'],
  ]);
  await expect(block(page, 'annual')).toContainText('Star 5 in the palace');
  expect((await tableRows(page, 'annual'))[3]).toEqual(['Star 5 in the palace', 'N']);
});

test('year_boundary and target round trip through the form and through PATCH /api/settings/charts; a malformed target, a year_boundary outside the two values and a school the pack lacks are refused; clearing them gives the first payload back (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  // 17:00 on 2024-02-04: lichun reads 2024 and Kua 3, the lunar new year reads 2023 and Kua 4 (status 7.2 rows 1 and 2).
  const born = await man(diary, 'After Man', AFTER);
  await on(diary);
  const first = await payloadOf(diary, born.id);
  expect(first.kua).toMatchObject({ status: 'ok', year: 2024, raw: 3, number: 3, trigram: 'zhen' });
  expect(first.options).toEqual({ year_boundary: 'lichun', target: null, school: 'default' });
  await openFs(page, born.id);
  expect((await tableRows(page, 'kua')).slice(0, 4)).toEqual([
    ['Year read', '2024'],
    ['Year read from', '立春'],
    ['Raw number', '3'],
    ['Kua number', '3'],
  ]);
  expect(await tableRows(page, 'mansions')).toEqual(KUA_3);

  // The form: choose, type, Save; the server holds both and the form shows them again after a reload.
  await openForm(page);
  await boundarySelect(page).selectOption('lunar_new_year');
  await targetInput(page).fill('2026-06-15');
  await save(page).click();
  await expect(page.getByText(SAVED).first()).toBeVisible();
  await expect
    .poll(() => fsSettings(diary))
    .toEqual({
      enabled: true,
      year_boundary: 'lunar_new_year',
      target: '2026-06-15',
      school: null,
    });
  await openForm(page);
  await expect(boundarySelect(page)).toHaveValue('lunar_new_year');
  await expect(targetInput(page)).toHaveValue('2026-06-15');
  const moved = await payloadOf(diary, born.id);
  expect(moved.kua).toMatchObject({
    status: 'ok',
    year: 2023,
    year_boundary: 'lunar_new_year',
    raw: 4,
    number: 4,
    trigram: 'xun',
  });
  expect(moved.options).toEqual({
    year_boundary: 'lunar_new_year',
    target: '2026-06-15',
    school: 'default',
  });
  await openFs(page, born.id);
  expect((await tableRows(page, 'kua')).slice(0, 4)).toEqual([
    ['Year read', '2023'],
    ['Year read from', 'lunar new year'],
    ['Raw number', '4'],
    ['Kua number', '4'],
  ]);
  expect(await tableRows(page, 'mansions')).toEqual(KUA_4);
  await expect(panel(page)).toContainText('Year read from: lunar new year');

  // A malformed target is refused by the form, with a sentence, and by the route; nothing is saved.
  await openForm(page);
  await targetInput(page).fill('2026-13-01');
  await save(page).click();
  await expect(group(page)).toContainText(TARGET_BAD);
  expect((await fsSettings(diary)).target).toBe('2026-06-15');
  for (const bad of ['26', '2026-1-5', '2026-02-30', '2026/03/05', '２０２６', 'next year']) {
    const r = await refused(diary, { target: bad });
    expect(r.status(), bad).toBe(422);
    expect(await r.text(), bad).toContain('VALIDATION_FAILED');
  }
  for (const bad of [
    { year_boundary: 'lunar-new-year' },
    { year_boundary: 'fixed' },
    { target: 2026 },
  ]) {
    expect((await refused(diary, bad)).status(), JSON.stringify(bad)).toBe(422);
  }
  const school = await refused(diary, { school: 'no-such-school' });
  expect(school.status()).toBe(422);
  expect(await school.text()).toContain('CHART_SCHOOL_UNKNOWN');
  await expect
    .poll(() => fsSettings(diary))
    .toEqual({
      enabled: true,
      year_boundary: 'lunar_new_year',
      target: '2026-06-15',
      school: null,
    });

  // The route the form uses: the options set in one call; a call that leaves them alone keeps them; the school preset and an
  // explicit year_boundary (a value set in Settings wins over the school).
  await fs(diary, { year_boundary: null, target: '2027', school: 'lunar-new-year' });
  await expect
    .poll(() => fsSettings(diary))
    .toEqual({
      enabled: true,
      year_boundary: null,
      target: '2027',
      school: 'lunar-new-year',
    });
  const viaSchool = await payloadOf(diary, born.id);
  expect(viaSchool.kua).toMatchObject({ year: 2023, year_boundary: 'lunar_new_year', number: 4 });
  expect(viaSchool.pack.school).toBe('lunar-new-year');
  await fs(diary, { year_boundary: 'lichun' });
  expect((await payloadOf(diary, born.id)).kua).toMatchObject({
    year: 2024,
    year_boundary: 'lichun',
    number: 3,
  });
  await fs(diary, { enabled: true });
  await expect
    .poll(() => fsSettings(diary))
    .toEqual({
      enabled: true,
      year_boundary: 'lichun',
      target: '2027',
      school: 'lunar-new-year',
    });

  // Cleared (through the form: Not set and an empty field): the options are back to unset and the payload is the first payload.
  await fs(diary, { school: null });
  await openForm(page);
  await boundarySelect(page).selectOption('');
  await targetInput(page).fill('');
  await save(page).click();
  await expect(page.getByText(SAVED).first()).toBeVisible();
  await expect.poll(() => fsSettings(diary)).toEqual(ON);
  await openForm(page);
  await expect(boundarySelect(page)).toHaveValue('');
  await expect(targetInput(page)).toHaveValue('');
  await expect(schoolSelect(page)).toHaveValue('');
  expect(await payloadOf(diary, born.id)).toEqual(first);
});

test('editing the facing in the entity form refreshes the chart: 180 degrees (FS-2) becomes 75 degrees (FS-1: computed, not a published value; equal to a published chart, recomputed, not copied)', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await on(diary);
  const home = await house(diary, 'Alpha House');
  await openFs(page, home.id);
  expect(grid(await tableRows(page, 'palaces'), 2)).toBe(FS2.mountain);
  expect((await payloadOf(diary, home.id)).flying_stars).toMatchObject({
    facing: { degrees: 180, mountain: 'wu' },
  });

  await openApp(page, `/entities/${home.id}/edit`);
  await expect(facingInput(page)).toHaveValue('180');
  await expect(periodSelect(page)).toHaveValue('9');
  await facingInput(page).fill(String(FS1.facing));
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(new RegExp(`/entities/${home.id}$`));
  await fsTab(page).click();
  expect((await tableRows(page, 'flying')).slice(0, 6)).toEqual([
    ['Facing (degrees)', '75.0'],
    ['Facing mountain', 'Jia (甲)'],
    ['Facing palace', 'E'],
    ['Sitting mountain', 'Geng (庚)'],
    ['Sitting palace', 'W'],
    ['Period', '9'],
  ]);
  expect((await tableRows(page, 'flying')).slice(7)).toEqual([
    ['Mountain plate centre', '2 Black (二黑)'],
    ['Mountain plate flight', 'reverse'],
    ['Water plate centre', '7 Red (七赤)'],
    ['Water plate flight', 'forward'],
  ]);
  const palaces = await tableRows(page, 'palaces');
  expect(grid(palaces, 1)).toBe(FS1.base);
  expect(grid(palaces, 2)).toBe(FS1.mountain);
  expect(grid(palaces, 3)).toBe(FS1.water);
  const p = await payloadOf(diary, home.id);
  expect(p.flying_stars).toMatchObject({
    facing: { degrees: 75, mountain: 'jia', palace: 'e' },
    sitting: { mountain: 'geng', palace: 'w' },
    mountain_plate: { centre: 2, direction: 'reverse' },
    water_plate: { centre: 7, direction: 'forward' },
  });
  // The text the server stores follows the edit too (the snapshot is not stale).
  expect((await apiFs(diary, home.id))?.rendered_text?.en).toContain('Facing: 75.0 degrees');
});

test('switched off again: the tab, the API state and a stored snapshot are gone from every reader; on again restores the same chart', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const born = await man(diary, 'Ming Man');
  const home = await house(diary, 'Alpha House');
  await on(diary);
  await openFs(page, born.id); // the tab is remembered as the last one looked at, and the entry's snapshot is stored
  await expect(panel(page)).toContainText(FOOTER);
  const first = (await apiFs(diary, born.id))?.payload;
  const firstHouse = (await apiFs(diary, home.id))?.payload;
  expect(first).toBeTruthy();
  expect(firstHouse).toBeTruthy();
  expect((await detail(diary, born.id)).derived_charts.map((s) => s.provider_id)).toContain(
    'feng-shui',
  );

  await fs(diary, { enabled: false });
  for (const id of [born.id, home.id]) {
    expect(await apiFs(diary, id)).toBeUndefined();
    const d = await detail(diary, id);
    expect(d.chart_states.map((s) => s.provider_id)).not.toContain('feng-shui');
    expect(
      d.derived_charts.map((s) => s.provider_id),
      'a stored snapshot of a system that is off',
    ).not.toContain('feng-shui');
  }

  await page.reload();
  await expect(tabs(page)).toHaveCount(3);
  await expect(section(page)).not.toContainText('Feng Shui');
  await expect(panel(page)).toBeVisible(); // another tab took its place; the page did not break
  await expect(panel(page)).not.toContainText('Kua number');
  // The switch in Settings agrees, and the options are gone with it.
  await openApp(page, '/settings#charts');
  await expect(fsSwitch(page)).not.toBeChecked();
  await expect(boundarySelect(page)).toHaveCount(0);
  await expect(schoolSelect(page)).toHaveCount(0);
  await expect(targetInput(page)).toHaveCount(0);
  // A property with the switch off has no tab either.
  await openApp(page, `/entities/${home.id}`);
  await expect(section(page)).not.toContainText('Feng Shui');

  // On again: the same charts come back, byte for byte.
  await on(diary);
  await openFs(page, born.id);
  await expect(block(page, 'kua')).toContainText('Kua number');
  expect((await apiFs(diary, born.id))?.payload).toEqual(first);
  expect((await apiFs(diary, home.id))?.payload).toEqual(firstHouse);
  await openApp(page, '/settings#charts');
  await expect(fsSwitch(page)).toBeChecked();
});

test('the page names no mansion, star or direction as good or bad and carries none of the words the product refuses: the tab, the Settings group, the property section and the stored text', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  const born = await man(diary, 'Ming Man');
  const home = await house(diary, 'Alpha House');
  await on(diary);
  await fs(diary, { target: '2026-06-15' });

  // The words that would be a judgement: none, in the tab (hidden table captions included), under it and around it.
  const looksClean = (text: string, where: string) => {
    expect(text, where).not.toMatch(EN_REFUSED);
    expect(text, where).not.toMatch(GLOSS);
  };
  await openFs(page, born.id);
  await expect(block(page, 'kua')).toContainText('Kua number');
  const kuaTab = await tabText(page);
  expect(kuaTab, 'the Kua tab, as text').toContain('Sheng Qi (生气)');
  looksClean(kuaTab, 'the Kua tab');
  looksClean((await section(page).textContent()) ?? '', 'the Charts section');
  await openFs(page, home.id);
  await expect(block(page, 'annual')).toContainText('Tai Sui');
  const homeTab = await tabText(page);
  expect(homeTab, 'the property tab, as text').toContain('Jie Sha (劫煞)');
  looksClean(homeTab, 'the property tab');
  // The tab names the compass directions and the stars by name and number, and describes none of them.
  for (const word of ['lucky', 'auspicious', 'harmful', 'favourable', 'meaning', 'means']) {
    expect(homeTab.toLowerCase(), word).not.toContain(word);
    expect(kuaTab.toLowerCase(), word).not.toContain(word);
  }
  expect(homeTab).not.toMatch(ZH_REFUSED);
  expect(kuaTab).not.toMatch(ZH_REFUSED);

  await openForm(page);
  const settings = (await group(page).textContent()) ?? '';
  expect(settings, 'the Settings group, as text').toContain('Show Feng Shui');
  expect(settings).toContain('While it is off, nothing changes');
  looksClean(settings, 'the Settings group');
  for (const o of await group(page).locator('option').allTextContents())
    looksClean(o, `an option label: ${o}`);

  await openNewProperty(page, 'Beta House');
  const sectionText = (await propertySection(page).textContent()) ?? '';
  expect(sectionText).toContain('Facing in degrees');
  looksClean(sectionText, 'the property section');

  // The stored texts of every language, and the payload, are free of them too.
  for (const id of [born.id, home.id]) {
    const r = await apiFs(diary, id);
    const texts = Object.entries(r?.rendered_text ?? {});
    expect(texts.map(([lang]) => lang).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    for (const [lang, t] of texts) {
      if (lang === 'en') {
        looksClean(t, `stored text ${lang}`);
        expect(t.trimEnd().endsWith(FOOTER), lang).toBe(true);
      } else expect(t, lang).not.toMatch(ZH_REFUSED);
    }
    looksClean(JSON.stringify(r?.payload), 'the payload');
  }
});

test('copy as text: the clipboard holds the server text with the footer and no [phone], under the default profile and under pseudonymize with birth data kept; strip is refused; each copy is recorded (the copied values, Kua 4 and FS-2: computed, not a published value)', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the clipboard (a Chromium permission)');
  test.setTimeout(240_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const born = await man(diary, 'Ming Man');
  const home = await house(diary, 'Alpha House');
  await on(diary);
  await fs(diary, { target: '2026-06-15' });
  const exports = async (id: string) => (await detail(diary, id)).left_system.exports.length;
  const checks = (copied: string, kind: 'person' | 'property') => {
    if (kind === 'person') {
      expect(copied).toContain('| N | Sheng Qi (生气) |');
      expect(copied).toContain('| NW | Huo Hai (祸害) |');
    } else {
      // One number to a cell: FS-2 (base, mountain, water), the annual plate and the month plate, row by row.
      expect(copied).toContain('| SE | 8 | 6 | 3 |');
      expect(copied).toContain('| centre | 9 | 5 | 4 |');
      expect(copied).toContain('| NW | 1 | 4 | 5 |');
      expect(copied).toContain('| S | 5 |');
      expect(copied).toContain('| Jie Sha (劫煞) | Hai (亥) | Hai (亥) | NW |');
      expect(copied).toContain(COMPASS_NOTE);
    }
    expect(copied).not.toContain('[phone]');
    expect(copied).not.toMatch(EN_REFUSED);
    expect(copied.trimEnd().endsWith(FOOTER)).toBe(true);
  };

  // The default profile (no redaction): the copy is the server's own text.
  for (const [entity, kind] of [
    [born, 'person'],
    [home, 'property'],
  ] as const) {
    await openFs(page, entity.id);
    const served = (await apiFs(diary, entity.id))?.rendered_text?.en;
    const plain = await copyText(page);
    expect(plain).toBe(served);
    checks(plain, kind);
    expect(await exports(entity.id)).toBe(1);
    expect((await detail(diary, entity.id)).left_system.exports[0]).toMatchObject({
      chart_ref: { kind: 'entity_chart', providers: ['feng-shui'] },
    });
  }

  // pseudonymize with the birth data kept: the layout of the render is what keeps the cells from reading as a telephone number.
  await redaction(diary, 'pseudonymize');
  for (const [entity, kind] of [
    [born, 'person'],
    [home, 'property'],
  ] as const) {
    await openFs(page, entity.id);
    checks(await copyText(page), kind);
    expect(await exports(entity.id)).toBe(2);
  }

  // strip: the page offers the copy (it does not know the profile), the server refuses and says so; nothing is recorded.
  await diary.updateSettings({ redaction_defaults: { clipboard: 'strip', file: 'strip' } });
  for (const [entity, sample] of [
    [born, 'Sheng Qi'],
    [home, '| centre | 9 | 5 | 4 |'],
  ] as const) {
    const withheld = await diary.raw('POST', `/api/entities/${entity.id}/charts/copy`, {
      provider_id: 'feng-shui',
      language: 'en',
    });
    expect(withheld.ok()).toBe(false);
    expect(await withheld.text()).toContain('CHARTS_WITHHELD');
    expect(await withheld.text()).not.toContain(sample);
    expect(await exports(entity.id)).toBe(2);
  }
});

const FOUR = [
  { name: /^紫微斗数/, footer: 'Computed by ziwei v1.' },
  { name: /^八字/, footer: 'Computed by bazi v1.' },
  { name: /^Western natal/, footer: 'Computed by western-astrology v1.' },
  { name: /^Feng Shui/, footer: FOOTER },
] as const;

test('keyboard only: the Settings group (Space on the switch, the year boundary by its keys, the target typed, Save by Enter), the property section (the facing typed, the period by its keys) and the four tabs (arrows, wrap, Home, End) work, and the group, the tab and the section pass axe in light and dark (the Kua 6 of the tab: computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const born = await person(diary, 'Ming Female', { gender: 'female' });

  // The group: Space turns it on, one stop on the pack link, then the school, the year boundary and the target.
  await openForm(page);
  await fsSwitch(page).focus();
  await page.keyboard.press('Space');
  await expect(fsSwitch(page)).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(group(page).getByRole('link', { name: /pack/i })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(schoolSelect(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(boundarySelect(page)).toBeFocused();
  await page.keyboard.type('The lunar');
  await expect(boundarySelect(page)).toHaveValue('lunar_new_year');
  await page.keyboard.press('Tab');
  await expect(targetInput(page)).toBeFocused();
  await page.keyboard.type('2026-06-15');
  await expect(targetInput(page)).toHaveValue('2026-06-15');
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Settings group, ${scheme}`).toEqual([]);
  }
  await save(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(SAVED).first()).toBeVisible();
  await expect
    .poll(() => fsSettings(diary))
    .toEqual({
      enabled: true,
      year_boundary: 'lunar_new_year',
      target: '2026-06-15',
      school: null,
    });
  await page.emulateMedia({ colorScheme: 'light' });

  // The property section: the facing is typed and the period is chosen with the keys alone.
  await openNewProperty(page, 'Keys House');
  await facingInput(page).focus();
  await page.keyboard.type('165');
  await expect(facingInput(page)).toHaveValue('165');
  await page.keyboard.press('Tab');
  await expect(periodSelect(page)).toBeFocused();
  await page.keyboard.type('8');
  await expect(periodSelect(page)).toHaveValue('8');
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `property section, ${scheme}`).toEqual([]);
  }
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

  // The settings typed above reach the tab: a female born 2000-08-16 reads 2000 and Kua 6 (computed, not a published value).
  await expect(block(page, 'kua')).toContainText('Year read from');
  expect((await tableRows(page, 'kua')).slice(0, 4)).toEqual([
    ['Year read', '2000'],
    ['Year read from', 'lunar new year'],
    ['Raw number', '6'],
    ['Kua number', '6'],
  ]);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Feng Shui tab, ${scheme}`).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the Settings group, the property section and the tab (the Kua block, the nine palaces and the annual block) do not scroll sideways and pass axe in light and dark', async ({
    page,
    diary,
  }) => {
    test.setTimeout(180_000);
    const born = await man(diary, 'Ming Man');
    const home = await house(diary, 'Alpha House');
    await on(diary);
    await fs(diary, { target: '2026-06-15', year_boundary: 'lichun' });

    await openForm(page);
    await expect(boundarySelect(page)).toBeVisible();
    await expect(targetInput(page)).toBeVisible();
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Settings group on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'Settings group on a phone, dark').toEqual([]);
    await page.emulateMedia({ colorScheme: 'light' });

    await openNewProperty(page, 'Phone House');
    await facingInput(page).fill('165');
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'property section on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'property section on a phone, dark').toEqual([]);
    await page.emulateMedia({ colorScheme: 'light' });

    // The Kua block of a person, and the Flying Stars and the annual block of a property.
    for (const [id, want] of [
      [born.id, 'Kua number'],
      [home.id, 'Tai Sui and the Three Killings'],
    ] as const) {
      await openApp(page, `/entities/${id}`);
      await expect(tabs(page)).toHaveCount(4);
      const tablist = section(page).getByRole('tablist');
      expect(await tablist.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await fitsWidth(page)).toBe(true);
      await fsTab(page).click();
      await expect(panel(page)).toContainText(want);
      await expect(panel(page)).toContainText(FOOTER);
      expect(await fitsWidth(page)).toBe(true);
      // The values that wrap (the two-column tables) stay inside the screen.
      expect(
        await panel(page)
          .locator('table.kv')
          .evaluateAll((ts) =>
            ts.every((t) => t.getBoundingClientRect().right <= window.innerWidth),
          ),
      ).toBe(true);
      await animationsDone(page);
      expect(await serious(page), `Feng Shui tab on a phone (${want})`).toEqual([]);
      await page.emulateMedia({ colorScheme: 'dark' });
      await animationsDone(page);
      expect(await serious(page), `Feng Shui tab on a phone, dark (${want})`).toEqual([]);
      await page.emulateMedia({ colorScheme: 'light' });
    }
  });
});
