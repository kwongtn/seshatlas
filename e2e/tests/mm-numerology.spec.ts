// MM.3c (SPEC §12.15 and §12.16, status 4, 6.6, 8 and 9) in the browser: the Numerology and Gematria tabs are off until their switches
// (`charts.numerology.enabled`, `charts.gematria.enabled`) are on. The spellings are typed by the person in the entity form
// ("Spelling in Latin letters", "Spelling in Hebrew letters": nothing is filled in from the name, the Hebrew field reads right to left,
// points are removed at save) and are the only input of the name numbers and of every gematria value: the entity `name` is never read.
// The Numerology tab shows the life path, birthday, expression, soul urge, personality and maturity, the karmic debt and lessons, the
// pinnacles with their ages, the challenges and the bridge numbers, one number to a cell, with no meaning of any number; the Gematria
// tab shows the five ciphers of the typed Hebrew spelling. Neither shows, nor carries in its payload or its copied text, the spelling
// or a letter by letter breakdown. A part that is not shown says why in one plain sentence with the fix link. The personal year, month
// and day are worked out in a browser panel from the birth month and day and a date the person types (no default, nothing sent or kept).
// The same facts are read from the API (`GET /api/entities/:id/charts`) so that a failing page cannot hide a server fault.
//
// Expected values (docs/handoffs/mm-3c-status.md, section 8). Values that a book prints are named "published": the birth number 18 and 9
// and the birthday 17 and 8 of 17 January 1872, and the word total 38 and 11 of "Patterson" (Balliett 1908, 8.2 i and 8.3 e), and the
// standard totals of the Hebrew words that a source prints (8.7). Every other value is "computed, not a published value": the status
// file worked it by hand and re-ran it with an independent implementation (8.9). The test names say which. A fixture that the status
// file captured from a GPL library is not used: this file runs the values of its own working only.
import type { Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { animationsDone } from '../harness/ui.js';

const NUM_FOOTER = 'Computed by numerology v1. This is a calculation, not an interpretation.';
const GEM_FOOTER = 'Computed by gematria v1. This is a calculation, not an interpretation.';
const SAVED = 'Chart settings saved. Charts are recalculated when you open them.';
const CYCLE_BAD = 'Type a real date as YYYY-MM-DD.';
const NOT_SPELLING = 'Not computed: type a spelling on the entry.';
const NOT_BIRTH = 'Not computed: add a date of birth.';
const NOT_LETTER = 'Not computed: the spelling holds a letter that has no value in the table.';
const HEBREW_BAD = 'Use Hebrew letters and spaces only.';

const KL = 'Asia/Kuala_Lumpur';
/** A birth on a date (read in its own zone: noon, so no zone moves the day); the date parts read nothing else. Without a time of day, `date_only`. */
const born = (date: string, time_known: 'exact' | 'date_only' = 'exact') => ({
  calendar: 'solar',
  datetime: `${date}T12:00:00+08:00`,
  tz: KL,
  time_known,
  location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.687 },
});

/** The points a person may paste: shin dot, qamats, holam. They are removed at save (status 6.1). */
const POINTED_SHALOM = 'שָׁלוֹם';
const SHALOM = 'שלום';
const CHAI = 'חי';
/** Any Hebrew letter, final forms included: none may reach a payload, a render or a copy. */
const HEBREW_LETTER = /[א-ת]/;

/** 1993-01-29 and "Tobias Hale": a master number inside each of two sums (status 8.2 a and 8.3 b; computed, not a published value). */
const A = {
  latin: 'Tobias Hale',
  birth: '1993-01-29',
  date: [
    ['Life Path', '7', '34'], // day 29 = 11 (a master), month 1, year 1993 = 22 (a master): 11 + 1 + 22 = 34, 3 + 4 = 7
    ['Birthday', '11', '29'],
  ],
  name: [
    ['Expression', '11', '38'], // all letters 38, 3 + 8 = 11 (a master)
    ['Soul Urge', '22', '22'], // the vowels O6 I9 A1 A1 E5 = 22 (a master)
    ['Personality', '7', '16'], // T2 B2 S1 H8 L3 = 16, 1 + 6 = 7
    ['Maturity', '9', '18'], // life path 7 + expression 11 = 18, 1 + 8 = 9
  ],
  lessons: [
    ['1', '4'],
    ['2', '7'],
  ],
  pinnacles: [
    ['1', '3', '12', '0', '29'], // m 1 + d 11 = 12; the life path 7 ends the first at 36 - 7 = 29
    ['2', '33', '33', '30', '38'], // d 11 + y 22 = 33, a master
    ['3', '9', '36', '39', '47'], // 3 + 33 = 36
    ['4', '5', '23', '48', 'None'], // m 1 + y 22 = 23
  ],
  challenges: [
    ['1', '1'], // m 1, d 29 -> 11 -> 2, y 1993 -> 22 -> 4 (masters reduced for a challenge)
    ['2', '2'],
    ['3', '1'],
    ['4', '3'],
  ],
  bridges: [
    ['Life Path / Expression', '5'], // |7 - 2|
    ['Soul Urge / Personality', '3'], // |4 - 7|
  ],
};
/** 1990-07-15 and "Tobias Lindqvist": the life path compound 14 is a karmic debt number (status 8.2 h, 8.3 a, 8.5 c and g; computed). */
const B = {
  latin: 'Tobias Lindqvist',
  birth: '1990-07-15',
  date: [
    ['Life Path', '5', '14'],
    ['Birthday', '6', '15'],
  ],
  name: [
    ['Expression', '3', '66'],
    ['Soul Urge', '7', '34'],
    ['Personality', '5', '32'],
    ['Maturity', '8', '8'],
  ],
  debt: [['Life Path', '14']],
  lessons: [['1', '7']],
  pinnacles: [
    ['1', '4', '13', '0', '31'],
    ['2', '7', '7', '32', '40'],
    ['3', '11', '11', '41', '49'], // a master inside a pinnacle
    ['4', '8', '8', '50', 'None'],
  ],
  challenges: [
    ['1', '1'],
    ['2', '5'],
    ['3', '4'],
    ['4', '6'],
  ],
  bridges: [
    ['Life Path / Expression', '2'],
    ['Soul Urge / Personality', '2'],
  ],
};
/** "Yara Rey" (no birth): Y is a consonant (7 and 32) or a vowel (3 and 18); computed, not a published value. */
const YARA = { latin: 'Yara Rey', lessons: [2, 3, 4, 6, 8] };

/** The Hebrew words of status 8.7 (the standard totals that a source prints are named in the test; every other value is computed). */
const WORDS: [
  text: string,
  standard: number,
  finals: number,
  ordinal: number,
  small: number,
  atbash: number,
][] = [
  [SHALOM, 376, 936, 52, 16, 112],
  ['תורה', 611, 611, 53, 17, 174],
  [CHAI, 18, 18, 18, 9, 100],
  ['יהוה', 26, 26, 26, 17, 300],
  ['אדם', 45, 605, 18, 9, 510],
  ['אמן', 91, 741, 28, 10, 419],
  ['משה', 345, 345, 39, 12, 102],
  ['חסד', 72, 72, 27, 18, 168],
  ['גבורה', 216, 216, 36, 18, 673],
  ['דוד', 14, 14, 14, 14, 280],
  ['אליעזר', 318, 318, 66, 21, 540],
  ['בבל', 34, 34, 16, 7, 620],
];

/** The strings the product refuses (P2), the lists of `apps/web/src/lib/charts/numerology-words.test.ts`. */
const EN_REFUSED =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|fortune|harm\w*|danger\w*|safe|safety|strong|weak|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*|means|meaning|indicat\w+|signif\w+|promis\w+|give[sn]?|bring[s]?|wealth|health|career|luck\w*|compatib\w+|suits?|avoid|love|match\w*|same value|number of the day|destiny|fate|decoz|millman|cheiro|balliett)\b/i;
const ZH_REFUSED =
  /会|會|吉|凶|有利|不利|吉祥|旺|衰|强|強|弱|财运|財運|运势|運勢|预测|預測|化解|相合|相克|兼容|匹配|配对|配對|命运|命運|缘分|緣分|爱情|愛情|宜|忌/;
/** What a gloss of a number, a pinnacle, a challenge, a lesson or a name would say: the names stand alone ("Karmic Debt", "Challenges" and "Personality" are names, not glosses). */
const GLOSS =
  /\b(leader\w*|independen\w*|intuiti\w*|creativ\w*|harmon\w*|balanc\w*|spiritual\w*|ambiti\w*|builder|trait\w*|purpose|talent\w*|gifts?|growth|opportunit\w*|rewards?|struggle\w*|obstacles?|overcome|teach\w*|vibration\w*|energ\w*|journey|true self|inner|outer|born to|you are|you will|your life)\b/i;

const section = (page: Page) => page.getByRole('region', { name: 'Birth charts' });
const tabs = (page: Page) => section(page).getByRole('tab');
const numTab = (page: Page) => section(page).getByRole('tab', { name: /^Numerology/ });
const gemTab = (page: Page) => section(page).getByRole('tab', { name: /^Gematria/ });
const panel = (page: Page) => section(page).getByRole('tabpanel');
/** One block of the tab (`date`, `name`, `karmic_debt`, `karmic_lessons`, `pinnacles`, `challenges`, `bridges`, `cycles`, `values`). */
const block = (page: Page, key: string) => panel(page).locator(`[data-section="${key}"]`);
/** The text of every cell of a table of the tab, a row at a time (the row header first). */
const tableRows = (page: Page, key: string) =>
  panel(page)
    .locator(`table[data-table="${key}"] tbody tr`)
    .evaluateAll((trs) =>
      trs.map((tr) => Array.from(tr.children, (c) => (c.textContent ?? '').trim())),
    );
const tabText = async (page: Page) => (await panel(page).textContent()) ?? '';

const form = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });
const numGroup = (page: Page) => form(page).getByRole('group', { name: 'Numerology', exact: true });
const gemGroup = (page: Page) => form(page).getByRole('group', { name: 'Gematria', exact: true });
const numSwitch = (page: Page) => numGroup(page).getByRole('switch', { name: 'Show Numerology' });
const gemSwitch = (page: Page) => gemGroup(page).getByRole('switch', { name: 'Show Gematria' });
const numSchool = (page: Page) =>
  numGroup(page).getByRole('combobox', { name: 'School', exact: true });
const gemSchool = (page: Page) =>
  gemGroup(page).getByRole('combobox', { name: 'School', exact: true });
const mastersSelect = (page: Page) =>
  numGroup(page).getByRole('combobox', { name: 'Master numbers', exact: true });
const ySelect = (page: Page) =>
  numGroup(page).getByRole('combobox', { name: 'The letter Y counts as', exact: true });
const lifePathSelect = (page: Page) =>
  numGroup(page).getByRole('combobox', { name: 'Life path from', exact: true });
const save = (page: Page) => form(page).getByRole('button', { name: 'Save: Charts' });

interface Unavailable {
  status: 'unavailable';
  reason: string;
}
type Num = { number: number; compound: number } | Unavailable;
interface NumPayload {
  life_path: Num;
  birthday: Num;
  expression: Num;
  soul_urge: Num;
  personality: Num;
  maturity: Num;
  karmic_debt: { from: string; number: number }[] | Unavailable;
  karmic_lessons: number[] | Unavailable;
  pinnacles:
    | { number: number; compound: number; first_age: number; last_age: number | null }[]
    | Unavailable;
  challenges: number[] | Unavailable;
  bridges: ({ between: string[]; number: number } | (Unavailable & { between: string[] }))[];
  library: Record<string, string>;
  options: {
    school: string;
    master_numbers: string;
    master_list: number[];
    y_rule: string;
    life_path_method: string;
    debt_scope: string;
    cycle_masters: string;
    cycle_master_list: number[];
    bridges: string;
  };
  pack: { pack: string | null; hash: string; school: string };
  labels: { school: { en: string } };
}
interface GemPayload {
  values: Record<string, number>;
  library: Record<string, string>;
  options: unknown;
  pack: { pack: string | null; hash: string; school: string };
  labels: unknown;
}
interface ChartRow {
  provider_id: string;
  status: string;
  code?: string | null;
  reason: string | null;
  payload: (NumPayload & GemPayload) | null;
  rendered_text?: Record<string, string>;
}
const apiCharts = async (diary: Diary, id: string) =>
  (await diary.get<{ charts: ChartRow[] }>(`/api/entities/${id}/charts`)).charts;
const apiOf = async (diary: Diary, id: string, provider: string) =>
  (await apiCharts(diary, id)).find((c) => c.provider_id === provider);
const apiNum = (diary: Diary, id: string) => apiOf(diary, id, 'numerology');
const apiGem = (diary: Diary, id: string) => apiOf(diary, id, 'gematria');
/** The payload of a chart that is there (the type narrows what a test then reads). */
const numPayload = async (diary: Diary, id: string) => {
  const p = (await apiNum(diary, id))?.payload;
  if (!p) throw new Error('no numerology payload');
  return p as NumPayload;
};
const gemValues = async (diary: Diary, id: string) => {
  const p = (await apiGem(diary, id))?.payload;
  if (!p) throw new Error('no gematria payload');
  return (p as GemPayload).values;
};
const detail = (diary: Diary, id: string) =>
  diary.get<{
    entity: { spellings?: { latin?: string; hebrew?: string } | null };
    chart_states: { provider_id: string; status: string; code?: string | null }[];
    derived_charts: { provider_id: string }[];
    left_system: { exports: { chart_ref?: unknown }[] };
  }>(`/api/entities/${id}`);

interface NumSettings {
  enabled: boolean;
  school: string | null;
  master_numbers: string | null;
  y_rule: string | null;
  life_path_method: string | null;
}
interface GemSettings {
  enabled: boolean;
  school: string | null;
}
const settings = async (diary: Diary) => {
  const read = () =>
    diary.get<{ numerology: NumSettings; gematria: GemSettings }>('/api/settings/charts');
  // The server closes an idle keep-alive socket after a few seconds: a read that lands on one is sent again, once.
  return read().catch(() => read());
};
const numSettings = async (diary: Diary) => (await settings(diary)).numerology;
const gemSettings = async (diary: Diary) => (await settings(diary)).gematria;
/** The switch and the options, through the real settings route (`PATCH /api/settings/charts` merges each group). */
const num = (diary: Diary, body: Record<string, unknown>) =>
  diary.send('PATCH', '/api/settings/charts', { numerology: body });
const gem = (diary: Diary, body: Record<string, unknown>) =>
  diary.send('PATCH', '/api/settings/charts', { gematria: body });
const NUM_OFF: NumSettings = {
  enabled: false,
  school: null,
  master_numbers: null,
  y_rule: null,
  life_path_method: null,
};
const NUM_ON: NumSettings = { ...NUM_OFF, enabled: true };
const GEM_OFF: GemSettings = { enabled: false, school: null };
const GEM_ON: GemSettings = { enabled: true, school: null };

/** A person with a birth date and the spellings typed (through the API: the form is exercised by its own test). */
const make = (
  diary: Diary,
  name: string,
  birth: string | null,
  spellings?: Record<string, string>,
) =>
  diary.send<{ id: string; name: string; pseudonym: string }>('POST', '/api/entities', {
    type: 'person',
    name,
    ...(birth ? { birth: born(birth) } : {}),
    ...(spellings ? { spellings } : {}),
  });
const dated = (diary: Diary, name: string, birth: string, spellings?: Record<string, string>) =>
  person(diary, name, { gender: 'male', birth: born(birth), ...(spellings ? { spellings } : {}) });

/** The entity page with a tab open (the tab must be there). */
async function openTab(page: Page, id: string, tab: (p: Page) => ReturnType<typeof numTab>) {
  await openApp(page, `/entities/${id}`);
  await tab(page).click();
  await expect(tab(page)).toHaveAttribute('aria-selected', 'true');
  return panel(page);
}
const openNum = (page: Page, id: string) => openTab(page, id, numTab);
const openGem = (page: Page, id: string) => openTab(page, id, gemTab);

/** Opens Settings > Charts once the two groups are there. */
async function openForm(page: Page) {
  await openApp(page, '/settings#charts');
  await expect(numSwitch(page)).toBeVisible();
  await expect(gemSwitch(page)).toBeVisible();
}

/** "Copy as Markdown" on the open tab, through the dialog; returns what the clipboard holds. */
async function copyText(page: Page): Promise<string> {
  const c = section(page);
  // An earlier copy's message stays in the page's live region: empty the clipboard first, so only this copy can fill it.
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await c.getByRole('combobox', { name: 'Language of the copied text' }).selectOption('en');
  await c.getByRole('button', { name: 'Copy as Markdown' }).click();
  await page
    .getByRole('dialog', { name: 'Copy this chart as text?' })
    .getByRole('button', { name: 'Copy', exact: true })
    .click();
  await expect(page.getByText('Copied as Markdown.').first()).toBeVisible();
  const read = () => page.evaluate(() => navigator.clipboard.readText());
  await expect.poll(read).not.toBe('');
  return read();
}

/** The redaction settings of one run: the clipboard profile, the birth data kept (or not), nothing coarsened. */
async function redaction(diary: Diary, profile: string, keepBirth = true) {
  const cur = await diary.get<{ redaction_options: Record<string, unknown> }>('/api/settings');
  await diary.updateSettings({
    redaction_defaults: { clipboard: profile, file: profile },
    redaction_options: {
      ...cur.redaction_options,
      keep_birth_data: keepBirth,
      keep_locations: true,
      coarsen_dates: null,
    },
  });
}

/** What no payload, render or copy may hold: the spelling, a word of it or a Hebrew letter. */
const holdsSpelling = (text: string, ...words: string[]) =>
  words.some((w) => text.toLowerCase().includes(w.toLowerCase())) || HEBREW_LETTER.test(text);

const spellingsSection = (page: Page) =>
  page.getByRole('region', { name: 'Spelling for counting letters' });
const latinField = (page: Page) => page.getByLabel('Spelling in Latin letters');
const hebrewField = (page: Page) => page.getByLabel('Spelling in Hebrew letters');

test('off by default: no Numerology or Gematria tab, no state, no row in the API, no snapshot, and the two Settings groups are off with no options', async ({
  page,
  diary,
}) => {
  const a = await dated(diary, 'Ming Numbers', A.birth, { latin: A.latin, hebrew: SHALOM });
  await expect.poll(() => numSettings(diary)).toEqual(NUM_OFF);
  expect(await gemSettings(diary)).toEqual(GEM_OFF);
  expect(await apiNum(diary, a.id)).toBeUndefined();
  expect(await apiGem(diary, a.id)).toBeUndefined();
  const d = await detail(diary, a.id);
  expect(d.chart_states.map((s) => s.provider_id)).not.toContain('numerology');
  expect(d.chart_states.map((s) => s.provider_id)).not.toContain('gematria');
  expect(d.derived_charts.map((s) => s.provider_id)).not.toContain('numerology');
  expect(d.derived_charts.map((s) => s.provider_id)).not.toContain('gematria');

  await openApp(page, `/entities/${a.id}`);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
  ]);
  await expect(section(page)).not.toContainText('Numerology');
  await expect(section(page)).not.toContainText('Gematria');

  await openForm(page);
  await expect(numSwitch(page)).not.toBeChecked();
  await expect(gemSwitch(page)).not.toBeChecked();
  for (const select of [numSchool, mastersSelect, ySelect, lifePathSelect, gemSchool])
    await expect(select(page)).toHaveCount(0);
  await expect(numGroup(page)).toContainText('While it is off, nothing changes');
  await expect(gemGroup(page)).toContainText('While it is off, nothing changes');
});

test('the entity form: the spellings section has two empty fields (nothing is filled in from the name), the Hebrew one reads right to left; letters that are not Hebrew are refused with the fix; a pointed spelling is saved without its points and reaches the numbers (Tobias Hale and the standard value 376: computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  // The pasted spelling really carries its points (a shin dot, a qamats and a holam), or "removed at save" would prove nothing.
  expect(POINTED_SHALOM.length).toBe(SHALOM.length + 3);
  await openApp(page, '/entities/new');
  await expect(spellingsSection(page)).toBeVisible();
  // Typing the name fills in nothing: a spelling is what the person types.
  await page.getByLabel('Name', { exact: true }).fill('Ming Numbers');
  await expect(latinField(page)).toHaveValue('');
  await expect(hebrewField(page)).toHaveValue('');
  expect(await latinField(page).getAttribute('placeholder')).toBeNull();
  expect(await hebrewField(page).getAttribute('placeholder')).toBeNull();
  await expect(spellingsSection(page)).toContainText(
    'Typed by you. Used only by the numerology and gematria views, to count letters. It never replaces the name.',
  );
  await expect(spellingsSection(page)).toContainText(
    'Points and accents are removed when you save.',
  );
  // The Hebrew field is right to left and says its language; the Latin one is left alone.
  await expect(hebrewField(page)).toHaveAttribute('dir', 'rtl');
  await expect(hebrewField(page)).toHaveAttribute('lang', 'he');
  await expect(hebrewField(page)).toHaveCSS('direction', 'rtl');
  await expect(latinField(page)).not.toHaveAttribute('dir', 'rtl');
  await expect(hebrewField(page)).toHaveAttribute('autocomplete', 'off');

  await page.getByRole('radio', { name: 'Solar (公历)' }).check();
  await page.getByRole('radio', { name: /^Date only/ }).check();
  await page.getByLabel('Date', { exact: true }).fill(A.birth);
  await latinField(page).fill(A.latin);
  await hebrewField(page).fill('shalom');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(spellingsSection(page)).toContainText(HEBREW_BAD);
  await expect(page).toHaveURL(/\/entities\/new/);

  // The fix: the Hebrew letters, pointed as they are pasted. The points go at save.
  await hebrewField(page).fill(POINTED_SHALOM);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/entities\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').at(-1) as string;
  expect((await detail(diary, id)).entity.spellings).toEqual({ latin: A.latin, hebrew: SHALOM });

  // The edit form shows what was saved.
  await openApp(page, `/entities/${id}/edit`);
  await expect(latinField(page)).toHaveValue(A.latin);
  await expect(hebrewField(page)).toHaveValue(SHALOM);

  // Both systems on: the typed spellings, and nothing else, reach the numbers.
  await num(diary, { enabled: true });
  await gem(diary, { enabled: true });
  const p = await numPayload(diary, id);
  expect(p.expression).toEqual({ number: 11, compound: 38 });
  expect(p.soul_urge).toEqual({ number: 22, compound: 22 });
  expect(await gemValues(diary, id)).toMatchObject({ standard: 376, 'with-finals': 936 });
});

test('Settings > Charts: the Numerology switch brings school, master numbers, the letter Y and the life path method (all unset, none in force by itself); the options save, round trip and clear; each reaches the tab (Yara Rey, 1988-11-03 and Tobias Hale under the Chaldean table: computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const a = await dated(diary, 'Ming Numbers', A.birth, { latin: A.latin });
  const c = await dated(diary, 'Cee Date', '1988-11-03'); // 8.2 c and d: 22 from the reduced parts, 4 from all the digits
  const yara = await make(diary, 'Yara Name', null, { latin: YARA.latin });

  await openForm(page);
  await numSwitch(page).click();
  await expect(numSwitch(page)).toBeChecked();
  await expect(numGroup(page)).toContainText('numerology-default@1.0.0');
  await expect(numSchool(page).locator('option')).toHaveText([
    'Pack default: Pythagorean',
    'Pythagorean',
    'Chaldean',
  ]);
  await expect(mastersSelect(page).locator('option')).toHaveText([
    'Not set (the school decides, else the default)',
    '11, 22 and 33',
    '11 and 22',
    'None',
  ]);
  await expect(ySelect(page).locator('option')).toHaveText([
    'Not set (the school decides, else the default)',
    'A consonant (default)',
    'A vowel',
  ]);
  await expect(lifePathSelect(page).locator('option')).toHaveText([
    'Not set (the school decides, else the default)',
    'The reduced parts (default)',
    'All the digits',
  ]);
  for (const select of [numSchool, mastersSelect, ySelect, lifePathSelect])
    await expect(select(page)).toHaveValue('');
  // Gematria is a group of its own with its own switch and its school.
  await gemSwitch(page).click();
  await expect(gemSwitch(page)).toBeChecked();
  await expect(gemGroup(page)).toContainText('gematria-default@1.0.0');
  await expect(gemSchool(page).locator('option')).toHaveText(['Pack default: Common', 'Common']);
  // Switched off before saving, the options go (unsaved); switched on, they are back.
  await numSwitch(page).click();
  await expect(mastersSelect(page)).toHaveCount(0);
  await numSwitch(page).click();
  await expect(mastersSelect(page)).toBeVisible();

  // Save the options.
  await mastersSelect(page).selectOption('two');
  await ySelect(page).selectOption('vowel');
  await lifePathSelect(page).selectOption('sum-digits');
  await save(page).click();
  await expect(page.getByText(SAVED).first()).toBeVisible();
  await expect
    .poll(() => numSettings(diary))
    .toEqual({
      enabled: true,
      school: null,
      master_numbers: 'two',
      y_rule: 'vowel',
      life_path_method: 'sum-digits',
    });
  expect(await gemSettings(diary)).toEqual(GEM_ON);
  await openForm(page);
  await expect(mastersSelect(page)).toHaveValue('two');
  await expect(ySelect(page)).toHaveValue('vowel');
  await expect(lifePathSelect(page)).toHaveValue('sum-digits');
  await expect(gemSwitch(page)).toBeChecked();

  // The options reach the numbers: Y a vowel (the soul urge 21 and the personality 18) and the digits of 1988-11-03 added (31).
  const y = await numPayload(diary, yara.id);
  expect(y.options).toMatchObject({
    master_numbers: 'two',
    master_list: [11, 22],
    y_rule: 'vowel',
    life_path_method: 'sum-digits',
  });
  expect(y.expression).toEqual({ number: 3, compound: 39 });
  expect(y.soul_urge).toEqual({ number: 3, compound: 21 });
  expect(y.personality).toEqual({ number: 9, compound: 18 });
  expect(y.karmic_lessons).toEqual(YARA.lessons);
  expect((await numPayload(diary, c.id)).life_path).toEqual({ number: 4, compound: 31 });
  await openNum(page, c.id);
  expect((await tableRows(page, 'date-numbers'))[0]).toEqual(['Life Path', '4', '31']);
  await expect(panel(page)).toContainText(
    'Master numbers 11 and 22; Y a vowel; life path from all the digits',
  );

  // Cleared: an unset option is null again, and the first numbers come back (22 from the reduced parts).
  await openForm(page);
  await mastersSelect(page).selectOption('');
  await ySelect(page).selectOption('');
  await lifePathSelect(page).selectOption('');
  await save(page).click();
  await expect(page.getByText(SAVED).first()).toBeVisible();
  await expect.poll(() => numSettings(diary)).toEqual(NUM_ON);
  expect((await numPayload(diary, c.id)).life_path).toEqual({ number: 22, compound: 22 });
  const first = await numPayload(diary, yara.id);
  expect(first.soul_urge).toEqual({ number: 7, compound: 7 });
  expect(first.personality).toEqual({ number: 5, compound: 32 });

  // The Chaldean school (no master number is kept, 9 is no letter value): Tobias Hale, T4 O7 B2 I1 A1 S3 H5 A1 L3 E5.
  await openForm(page);
  await numSchool(page).selectOption('chaldean');
  await save(page).click();
  await expect(page.getByText(SAVED).first()).toBeVisible();
  await expect.poll(() => numSettings(diary)).toEqual({ ...NUM_ON, school: 'chaldean' });
  await openNum(page, a.id);
  expect(await tableRows(page, 'name-numbers')).toEqual([
    ['Expression', '5', '32'], // 18 + 14 = 32, 3 + 2
    ['Soul Urge', '6', '15'], // O7 I1 A1 A1 E5 = 15
    ['Personality', '8', '17'], // T4 B2 S3 H5 L3 = 17
    ['Maturity', '3', '12'], // life path 7 (2 + 1 + 4) + expression 5 = 12, 1 + 2
  ]);
  expect(await tableRows(page, 'karmic-lessons')).toEqual([
    ['1', '6'],
    ['2', '8'],
  ]);
  await expect(panel(page)).toContainText('Chaldean');
  await expect(panel(page)).toContainText('Master numbers None');
  expect((await numPayload(diary, a.id)).options).toMatchObject({
    school: 'chaldean',
    master_list: [],
  });
});

test('Numerology tab, with a birth date and the typed spelling: the date numbers, the name numbers with their compounds, the karmic parts, the pinnacles with their ages, the challenges and the bridges, each number in its own cell, on the page and in the API; the page and the payload hold no spelling (1993-01-29 Tobias Hale and 1990-07-15 Tobias Lindqvist: computed, not a published value; 1872-01-17 and Patterson: published, Balliett 1908)', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const a = await dated(diary, 'Ming Numbers', A.birth, { latin: A.latin, hebrew: SHALOM });
  const b = await dated(diary, 'Bee Debt', B.birth, { latin: B.latin });
  await num(diary, { enabled: true });

  // ---- 1993-01-29, masters inside the sums ----
  await openNum(page, a.id);
  await expect(tabs(page)).toHaveText([
    '紫微斗数 · Zi Wei Dou Shu',
    '八字 · Four Pillars',
    'Western natal',
    'Numerology',
  ]);
  await expect(panel(page).locator('[data-section]')).toHaveCount(8);
  await expect(panel(page).getByRole('heading', { level: 4 })).toHaveText([
    'Birth date numbers',
    'Name numbers',
    'Karmic Debt',
    'Karmic Lessons',
    'Pinnacles',
    'Challenges',
    'Bridge Numbers',
    'Personal year, month and day',
  ]);
  expect(await tableRows(page, 'date-numbers')).toEqual(A.date);
  expect(await tableRows(page, 'name-numbers')).toEqual(A.name);
  await expect(block(page, 'karmic_debt')).toContainText('None'); // 34, 29 and 38 are not debt numbers
  await expect(block(page, 'karmic_debt').locator('table')).toHaveCount(0);
  expect(await tableRows(page, 'karmic-lessons')).toEqual(A.lessons);
  expect(await tableRows(page, 'pinnacles')).toEqual(A.pinnacles);
  expect(await tableRows(page, 'challenges')).toEqual(A.challenges);
  expect(await tableRows(page, 'bridges')).toEqual(A.bridges);
  await expect(panel(page)).toContainText(
    'Chart-data pack: numerology-default@1.0.0; School: Pythagorean; Master numbers 11, 22 and 33; Y a consonant; life path from the reduced parts',
  );
  await expect(panel(page)).toContainText(NUM_FOOTER);
  // Flipped by design (MM.D wave 2, approved in the diagrams status 4.4): the tab stays a Table until "Picture and table" is chosen, so
  // still no figure, no image and no glossary button; the Print view link is on the tab now (0 before), and a Save button sits beside Copy.
  await expect(panel(page).locator('figure, svg.scene, [data-mark], img, canvas')).toHaveCount(0);
  await expect(panel(page).getByRole('link', { name: 'Print view' })).toHaveCount(1);
  await expect(panel(page).getByRole('button')).toHaveText([
    'Save as a picture',
    'Copy as Markdown',
  ]);
  // One number to a cell: no cell holds two numbers (a row of digits would be read as a phone number).
  for (const key of ['date-numbers', 'name-numbers', 'pinnacles', 'challenges', 'bridges'])
    for (const row of await tableRows(page, key))
      for (const cell of row.slice(1)) expect(cell, `${key}: ${cell}`).toMatch(/^(\d+|None)$/);
  // No spelling and no letter breakdown on the page: not the name typed, not a letter of it, no Hebrew letter.
  const text = await tabText(page);
  expect(holdsSpelling(text, 'Tobias', 'Hale', 'T2 O6'), 'the tab holds the spelling').toBe(false);
  expect(text).not.toMatch(/\b[A-Za-z]\s*=\s*\d/);

  // The API says the same.
  const r = await apiNum(diary, a.id);
  expect(r).toMatchObject({ status: 'ok', code: null, reason: null });
  const p = r?.payload as NumPayload;
  expect(p.life_path).toEqual({ number: 7, compound: 34 });
  expect(p.birthday).toEqual({ number: 11, compound: 29 });
  expect(p.expression).toEqual({ number: 11, compound: 38 });
  expect(p.soul_urge).toEqual({ number: 22, compound: 22 });
  expect(p.personality).toEqual({ number: 7, compound: 16 });
  expect(p.maturity).toEqual({ number: 9, compound: 18 });
  expect(p.karmic_debt).toEqual([]);
  expect(p.karmic_lessons).toEqual([4, 7]);
  expect(p.pinnacles).toEqual([
    { number: 3, compound: 12, first_age: 0, last_age: 29 },
    { number: 33, compound: 33, first_age: 30, last_age: 38 },
    { number: 9, compound: 36, first_age: 39, last_age: 47 },
    { number: 5, compound: 23, first_age: 48, last_age: null },
  ]);
  expect(p.challenges).toEqual([1, 2, 1, 3]);
  expect(p.bridges).toEqual([
    { between: ['life_path', 'expression'], number: 5 },
    { between: ['soul_urge', 'personality'], number: 3 },
  ]);
  expect(p.library).toEqual({});
  expect(p.options).toMatchObject({
    school: 'pythagorean',
    master_numbers: 'three',
    master_list: [11, 22, 33],
    y_rule: 'consonant',
    life_path_method: 'reduce-parts',
    debt_scope: 'compound',
  });
  expect(p.pack.pack).toBe('numerology-default@1.0.0');
  expect(p.pack.school).toBe('pythagorean');
  // No spelling in the payload or in any stored text of any language, and the footer ends each text.
  const texts = Object.entries(r?.rendered_text ?? {});
  expect(texts.map(([lang]) => lang).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
  expect(
    holdsSpelling(JSON.stringify(r), 'Tobias', 'Hale'),
    'the chart row holds the spelling',
  ).toBe(false);
  expect(
    texts
      .find(([lang]) => lang === 'en')?.[1]
      .trimEnd()
      .endsWith(NUM_FOOTER),
  ).toBe(true);
  const snapshots = (await detail(diary, a.id)).derived_charts;
  expect(snapshots.map((s) => s.provider_id)).toContain('numerology');
  expect(
    holdsSpelling(JSON.stringify(snapshots), 'Tobias', 'Hale'),
    'a stored snapshot holds the spelling',
  ).toBe(false);

  // ---- 1990-07-15: the life path compound 14 is a karmic debt number; a master 11 is a pinnacle ----
  await openNum(page, b.id);
  expect(await tableRows(page, 'date-numbers')).toEqual(B.date);
  expect(await tableRows(page, 'name-numbers')).toEqual(B.name);
  expect(await tableRows(page, 'karmic-debt')).toEqual(B.debt);
  expect(await tableRows(page, 'karmic-lessons')).toEqual(B.lessons);
  expect(await tableRows(page, 'pinnacles')).toEqual(B.pinnacles);
  expect(await tableRows(page, 'challenges')).toEqual(B.challenges);
  expect(await tableRows(page, 'bridges')).toEqual(B.bridges);
  const q = await numPayload(diary, b.id);
  expect(q.karmic_debt).toEqual([{ from: 'life_path', number: 14 }]);
  expect(q.pinnacles).toMatchObject([
    { number: 4, compound: 13, first_age: 0, last_age: 31 },
    { number: 7, compound: 7, first_age: 32, last_age: 40 },
    { number: 11, compound: 11, first_age: 41, last_age: 49 },
    { number: 8, compound: 8, first_age: 50, last_age: null },
  ]);
  expect(holdsSpelling(await tabText(page), 'Tobias', 'Lindqvist')).toBe(false);

  // ---- Published worked values (Balliett 1908): born 17 January 1872 (birth number 18 and 9, birthday 17 and 8); "Patterson" 38 = 11 ----
  // 1872: Kuala Lumpur kept local mean time then, so the birth is read in UTC.
  const pd = await person(diary, 'Pee Dee', {
    birth: {
      calendar: 'solar',
      datetime: '1872-01-17T12:00:00+00:00',
      tz: 'UTC',
      time_known: 'date_only',
    },
    spellings: { latin: 'Patterson' },
  });
  const w = await numPayload(diary, pd.id);
  expect(w.life_path).toEqual({ number: 9, compound: 18 });
  expect(w.birthday).toEqual({ number: 8, compound: 17 });
  expect(w.expression).toEqual({ number: 11, compound: 38 });
});

test('Gematria tab: the five ciphers of the typed Hebrew spelling, one value to a cell, on the page and in the API; no birth is needed and no letter of the spelling is shown (shalom 376 and the other words: standard totals that a source prints for chai 18, torah 611, adam 45 and Eliezer 318, every other value computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await gem(diary, { enabled: true });
  const word = await make(diary, 'Ming Numbers', null, { hebrew: POINTED_SHALOM });
  expect((await detail(diary, word.id)).entity.spellings).toEqual({ hebrew: SHALOM });

  await openGem(page, word.id);
  await expect(tabs(page).last()).toHaveText('Gematria');
  await expect(panel(page).locator('[data-section]')).toHaveCount(1);
  expect(await tableRows(page, 'values')).toEqual([
    ['Standard', '376'],
    ['With final letters', '936'], // the final mem is 600
    ['Ordinal', '52'],
    ['Small', '16'],
    ['Atbash', '112'],
  ]);
  await expect(panel(page).getByRole('heading', { level: 4 })).toHaveText(['Values']);
  await expect(panel(page)).toContainText(
    'Chart-data pack: gematria-default@1.0.0; School: Common',
  );
  await expect(panel(page)).toContainText(GEM_FOOTER);
  await expect(panel(page).locator('figure, svg.scene, [data-mark], img, canvas')).toHaveCount(0);
  // The one button is the copy; no glossary (i) button and no other.
  await expect(panel(page).getByRole('button')).toHaveText(['Copy as Markdown']);
  // The spelling is not shown, nor any letter of it, nor a value of a single letter.
  expect(HEBREW_LETTER.test(await tabText(page)), 'the tab shows a Hebrew letter').toBe(false);
  const r = await apiGem(diary, word.id);
  expect(r).toMatchObject({ status: 'ok', code: null, reason: null });
  expect(r?.payload?.values).toEqual({
    standard: 376,
    'with-finals': 936,
    ordinal: 52,
    small: 16,
    atbash: 112,
  });
  expect(r?.payload?.library).toEqual({});
  expect(r?.payload?.pack.pack).toBe('gematria-default@1.0.0');
  expect(HEBREW_LETTER.test(JSON.stringify(r)), 'the chart row holds a Hebrew letter').toBe(false);
  expect(
    HEBREW_LETTER.test(JSON.stringify((await detail(diary, word.id)).derived_charts)),
    'a stored snapshot holds a Hebrew letter',
  ).toBe(false);
  // The five ciphers, in the order of the pack: standard, with final letters, ordinal, small and Atbash.
  expect((await tableRows(page, 'values')).map((row) => row[0])).toEqual([
    'Standard',
    'With final letters',
    'Ordinal',
    'Small',
    'Atbash',
  ]);

  // Chai on the page: 18, 18, 18, 9 and 100 (the standard 18 is printed in a source).
  const chai = await make(diary, 'Cee Chai', null, { hebrew: CHAI });
  await openGem(page, chai.id);
  expect(await tableRows(page, 'values')).toEqual([
    ['Standard', '18'],
    ['With final letters', '18'],
    ['Ordinal', '18'],
    ['Small', '9'],
    ['Atbash', '100'],
  ]);

  // Every word of status 8.7, by the API (a final letter counts as typed in the cipher with finals, as its base letter in the others).
  for (const [text, standard, finals, ordinal, small, atbash] of WORDS) {
    const e = await make(diary, `Word ${standard}`, null, { hebrew: text });
    expect(await gemValues(diary, e.id), `${standard}`).toEqual({
      standard,
      'with-finals': finals,
      ordinal,
      small,
      atbash,
    });
  }
  // A spelling in Latin letters alone does not count for gematria (the Latin input is not built): the typed state of the next test.
  const latinOnly = await make(diary, 'Ell Only', null, { latin: A.latin });
  expect(await apiGem(diary, latinOnly.id)).toMatchObject({
    status: 'not_computable',
    code: 'SPELLING_REQUIRED',
    reason: 'spelling_missing',
  });
});

test('the typed states: no spelling at all shows spelling_missing for Gematria with the link to the spellings field; no birth and no spelling shows birth_missing for Numerology with two links; a date of birth alone still shows its numbers; a spelling alone still shows its numbers; a spelling with a refused letter shows spelling_unsupported (a part of the chart with a birth, the whole chart without)', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await num(diary, { enabled: true });
  await gem(diary, { enabled: true });
  const bare = await make(diary, 'Bare Person', null);
  // A birth with no time of day: the date numbers need nothing else.
  const dateOnly = await diary.send<{ id: string }>('POST', '/api/entities', {
    type: 'person',
    name: 'Date Only',
    birth: born(A.birth, 'date_only'),
  });
  const spellOnly = await make(diary, 'Spell Only', null, { latin: A.latin });
  const refusedWithBirth = await make(diary, 'Refused Birth', A.birth, { latin: 'Łukasz' });
  const refusedAlone = await make(diary, 'Refused Alone', null, { latin: 'Łukasz' });
  const href = (id: string, hash: string) => `/entities/${id}/edit#${hash}`;

  // ---- nothing typed: Numerology wants a date of birth or a spelling; Gematria wants the Hebrew spelling ----
  await openApp(page, `/entities/${bare.id}`);
  await expect(numTab(page)).toHaveText('Numerology (not shown)');
  await expect(gemTab(page)).toHaveText('Gematria (not shown)');
  await numTab(page).click();
  const note = panel(page).getByRole('note');
  await expect(note).toContainText('Not shown yet');
  await expect(note).toContainText(
    'Add a date of birth or type a spelling on the entry to see this chart. No time of day and no place are needed.',
  );
  await expect(note.getByRole('link')).toHaveText([
    'Add a date of birth',
    'Type a spelling on the entry',
  ]);
  await expect(note.getByRole('link', { name: 'Add a date of birth' })).toHaveAttribute(
    'href',
    href(bare.id, 'birth'),
  );
  await expect(note.getByRole('link', { name: 'Type a spelling on the entry' })).toHaveAttribute(
    'href',
    href(bare.id, 'ef-spellings'),
  );
  await expect(panel(page).locator('[data-section]')).toHaveCount(0);
  expect(await apiNum(diary, bare.id)).toMatchObject({
    status: 'not_computable',
    code: 'BIRTH_REQUIRED',
    reason: 'birth_missing',
    payload: null,
  });

  await gemTab(page).click();
  const gnote = panel(page).getByRole('note');
  await expect(gnote).toContainText('Not shown yet');
  await expect(gnote).toContainText(
    'Type a spelling in Hebrew letters on the entry to see this chart. No date of birth is needed.',
  );
  await expect(gnote.getByRole('link')).toHaveText([
    'Type a spelling in Hebrew letters on the entry',
  ]);
  await expect(
    gnote.getByRole('link', { name: 'Type a spelling in Hebrew letters on the entry' }),
  ).toHaveAttribute('href', href(bare.id, 'ef-spellings'));
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await apiGem(diary, bare.id)).toMatchObject({
    status: 'not_computable',
    code: 'SPELLING_REQUIRED',
    reason: 'spelling_missing',
    payload: null,
  });
  expect(await serious(page), 'the typed state').toEqual([]);
  // The fix link goes to the spellings section of the entity form, and the section is there.
  await gnote.getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`/entities/${bare.id}/edit#ef-spellings$`));
  await expect(spellingsSection(page)).toBeVisible();
  await expect(hebrewField(page)).toBeVisible();

  // ---- a date alone: the date numbers; the name numbers each say what is missing, with the link ----
  await openNum(page, dateOnly.id);
  expect(await tableRows(page, 'date-numbers')).toEqual(A.date);
  expect(await tableRows(page, 'name-numbers')).toEqual(
    ['Expression', 'Soul Urge', 'Personality', 'Maturity'].map((k) => [k, NOT_SPELLING]),
  );
  await expect(block(page, 'karmic_debt')).toContainText(NOT_SPELLING);
  await expect(block(page, 'karmic_lessons')).toContainText(NOT_SPELLING);
  expect(await tableRows(page, 'pinnacles')).toEqual(A.pinnacles); // the date parts need no spelling
  expect(await tableRows(page, 'challenges')).toEqual(A.challenges);
  expect(await tableRows(page, 'bridges')).toEqual([
    ['Life Path / Expression', NOT_SPELLING],
    ['Soul Urge / Personality', NOT_SPELLING],
  ]);
  const fix = panel(page).locator('.fixes');
  await expect(fix.getByRole('link')).toHaveText(['Type a spelling on the entry']);
  await expect(fix.getByRole('link')).toHaveAttribute('href', href(dateOnly.id, 'ef-spellings'));
  const d = await numPayload(diary, dateOnly.id);
  expect(d.life_path).toEqual({ number: 7, compound: 34 });
  expect(d.expression).toEqual({ status: 'unavailable', reason: 'spelling_required' });
  expect(d.maturity).toEqual({ status: 'unavailable', reason: 'spelling_required' });
  expect(d.karmic_debt).toEqual({ status: 'unavailable', reason: 'spelling_required' });
  expect(d.karmic_lessons).toEqual({ status: 'unavailable', reason: 'spelling_required' });
  expect(await apiGem(diary, dateOnly.id)).toMatchObject({ reason: 'spelling_missing' }); // a birth is no spelling

  // ---- a spelling alone: the name numbers; the date numbers say what is missing; no cycles panel (no birth) ----
  await openNum(page, spellOnly.id);
  expect(await tableRows(page, 'name-numbers')).toEqual([
    ['Expression', '11', '38'],
    ['Soul Urge', '22', '22'],
    ['Personality', '7', '16'],
    ['Maturity', NOT_BIRTH],
  ]);
  expect(await tableRows(page, 'date-numbers')).toEqual(
    ['Life Path', 'Birthday'].map((k) => [k, NOT_BIRTH]),
  );
  await expect(block(page, 'pinnacles')).toContainText(NOT_BIRTH);
  await expect(block(page, 'challenges')).toContainText(NOT_BIRTH);
  expect(await tableRows(page, 'karmic-lessons')).toEqual(A.lessons);
  await expect(panel(page).locator('.fixes').getByRole('link')).toHaveText(['Add a date of birth']);
  await expect(block(page, 'cycles')).toHaveCount(0);

  // ---- a letter with no value: a part of the chart when there is a birth ----
  await openNum(page, refusedWithBirth.id);
  expect(await tableRows(page, 'date-numbers')).toEqual(A.date);
  expect(await tableRows(page, 'name-numbers')).toEqual(
    ['Expression', 'Soul Urge', 'Personality', 'Maturity'].map((k) => [k, NOT_LETTER]),
  );
  await expect(block(page, 'karmic_lessons')).toContainText(NOT_LETTER);
  await expect(panel(page).locator('.fixes').getByRole('link')).toHaveText([
    'Type a spelling on the entry',
  ]);
  const u = await numPayload(diary, refusedWithBirth.id);
  expect(u.expression).toEqual({ status: 'unavailable', reason: 'spelling_unsupported' });
  expect(u.life_path).toEqual({ number: 7, compound: 34 });
  // ... and the whole chart when there is nothing else to show.
  await openApp(page, `/entities/${refusedAlone.id}`);
  await expect(numTab(page)).toHaveText('Numerology (not shown)');
  await numTab(page).click();
  const gone = panel(page).getByRole('note');
  await expect(gone).toContainText(
    'The spelling holds a letter that has no value in the table. Check the spelling on the entry.',
  );
  await expect(gone.getByRole('link')).toHaveText(['Check the spelling on the entry']);
  await expect(gone.getByRole('link')).toHaveAttribute(
    'href',
    href(refusedAlone.id, 'ef-spellings'),
  );
  expect(await apiNum(diary, refusedAlone.id)).toMatchObject({
    status: 'not_computable',
    code: 'SPELLING_UNSUPPORTED',
    reason: 'spelling_unsupported',
    payload: null,
  });
  // The fix (typing a spelling of letters the table has) gives the chart, with nothing guessed in between.
  await diary.send('PATCH', `/api/entities/${refusedAlone.id}`, { spellings: { latin: 'Lukasz' } });
  expect(await apiNum(diary, refusedAlone.id)).toMatchObject({ status: 'ok' });
});

test('the personal cycles panel: the field starts empty with no placeholder, no "today" button and no date picker; a typed date shows the personal year, month and day; a malformed date shows its hint; typing makes no request; the date is gone when the entry is left and is kept nowhere (born 15 May and 1 September, 21 June 2026: computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  await num(diary, { enabled: true });
  const may = await dated(diary, 'May Fifteen', '1990-05-15', { latin: A.latin });
  const sep = await dated(diary, 'Sep First', '1990-09-01');

  await openNum(page, may.id);
  const cycles = block(page, 'cycles');
  const field = cycles.getByRole('textbox', { name: /^Date/ });
  await expect(cycles.getByRole('heading', { name: 'Personal year, month and day' })).toBeVisible();
  await expect(cycles).toContainText(
    'Nothing is saved, copied, exported or sent, and it is gone when you leave this entry.',
  );
  await expect(cycles).toContainText('Type a date as YYYY-MM-DD. There is no default');
  // Empty, with no suggestion, no today button, no picker and no table until a date is typed.
  await expect(field).toHaveValue('');
  expect(await field.getAttribute('placeholder')).toBeNull();
  expect(await field.evaluate((el) => (el as HTMLInputElement).type)).toBe('text');
  await expect(cycles.getByRole('button')).toHaveCount(0);
  await expect(panel(page).getByRole('button', { name: /today/i })).toHaveCount(0);
  await expect(cycles.locator('table')).toHaveCount(0);
  await expect(cycles).not.toContainText(CYCLE_BAD);
  expect(await tableRows(page, 'date-numbers')).toEqual([
    ['Life Path', '3', '12'], // day 15 = 6, month 5, year 1990 = 1: 6 + 5 + 1 = 12, 1 + 2
    ['Birthday', '6', '15'],
  ]);

  // Typing makes no request of any kind to the server, and nothing is written to the browser's storage.
  await page.waitForLoadState('networkidle'); // what the page itself still loads is not typing
  const requests: string[] = [];
  const everyRequest: string[] = [];
  page.on('request', (rq) => {
    if (!rq.url().includes('/api/')) return;
    const line = `${rq.method()} ${decodeURIComponent(rq.url())} ${rq.postData() ?? ''}`;
    everyRequest.push(line);
    // The entry's own list of recent readings loads lazily when the field scrolls it into view: the page's, not the panel's.
    if (!rq.url().includes('/api/readings?from=')) requests.push(line);
  });
  await field.focus();
  await page.keyboard.type('2026-06-2');
  await expect(cycles.locator('table')).toHaveCount(0); // half a date is not a date, and not yet an error
  await expect(cycles).not.toContainText(CYCLE_BAD);
  await page.keyboard.type('1');
  // 15 May: month 5, day 1 + 5 = 6, year 2026 = 10 = 1: PY 5 + 6 + 1 = 12 = 3; PM 3 + 6 = 9; day 21 = 3, PD 9 + 3 = 12 = 3.
  expect(await tableRows(page, 'cycles')).toEqual([
    ['Personal year', '3'],
    ['Personal month', '9'],
    ['Personal day', '3'],
  ]);
  await expect(cycles).not.toContainText(CYCLE_BAD);
  await expect(cycles.locator('[aria-live="polite"]')).toContainText('Personal year');
  // The date changes the numbers and nothing else: the chart above is unchanged.
  expect((await tableRows(page, 'date-numbers'))[0]?.[0]).toBe('Life Path');
  // A malformed date: the hint, no table. A date that is not on the calendar too.
  for (const bad of ['2026-6-21', '2026-02-30', '21-06-2026', 'today']) {
    await field.fill(bad);
    await field.blur();
    await expect(cycles).toContainText(CYCLE_BAD);
    await expect(cycles.locator('table')).toHaveCount(0);
    await expect(field).toHaveAttribute('aria-invalid', 'true');
  }
  await field.fill('');
  await expect(cycles.locator('table')).toHaveCount(0);
  await expect(cycles).not.toContainText(CYCLE_BAD);
  await field.fill('2026-06-21');
  expect(await tableRows(page, 'cycles')).toEqual([
    ['Personal year', '3'],
    ['Personal month', '9'],
    ['Personal day', '3'],
  ]);
  expect(requests, 'typing in the panel made a request').toEqual([]);
  // Whatever the page itself loaded meanwhile, the typed date is in none of it (not in a URL, not in a body).
  expect(everyRequest.filter((line) => /2026-0?6|2026-02/.test(line))).toEqual([]);
  expect(
    await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])),
  ).not.toContain('2026-06');
  expect(page.url()).not.toContain('2026');
  // Nothing of it is in the chart: the payload has no cycle, and the copy cannot carry it.
  const row = JSON.stringify(await apiNum(diary, may.id));
  expect(row).not.toMatch(/personal[ _](year|month|day)/i);
  expect(row).not.toContain('2026-06-21');

  // Born 1 September: 9 + 1 + 1 = 11 is reduced to 2 (no master is kept for a personal year); PM 2 + 6 = 8; PD 8 + 3 = 11 = 2.
  await openNum(page, sep.id);
  await expect(cycles.getByRole('textbox', { name: /^Date/ })).toHaveValue('');
  await cycles.getByRole('textbox', { name: /^Date/ }).fill('2026-06-21');
  expect(await tableRows(page, 'cycles')).toEqual([
    ['Personal year', '2'],
    ['Personal month', '8'],
    ['Personal day', '2'],
  ]);

  // Leaving the entry clears it: through the app's own navigation (Edit and Back), and nothing is restored.
  await page.locator(`a[href="/entities/${sep.id}/edit"]`).first().click();
  await expect(page).toHaveURL(new RegExp(`/entities/${sep.id}/edit$`));
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/entities/${sep.id}$`));
  if ((await numTab(page).getAttribute('aria-selected')) !== 'true') await numTab(page).click();
  await expect(cycles.getByRole('textbox', { name: /^Date/ })).toHaveValue('');
  await expect(cycles.locator('table')).toHaveCount(0);
  // A reload and the other entry: empty as well.
  await openNum(page, may.id);
  await expect(cycles.getByRole('textbox', { name: /^Date/ })).toHaveValue('');
});

test('editing a spelling in the entity form refreshes the charts: the Latin spelling Tobias Hale becomes Tobias Lindqvist, the Hebrew spelling shalom becomes chai, and clearing the Latin field says what is missing (computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await num(diary, { enabled: true });
  await gem(diary, { enabled: true });
  const e = await dated(diary, 'Ming Numbers', A.birth, { latin: A.latin, hebrew: SHALOM });
  await openNum(page, e.id);
  expect(await tableRows(page, 'name-numbers')).toEqual(A.name);
  await gemTab(page).click();
  expect((await tableRows(page, 'values'))[0]).toEqual(['Standard', '376']);

  await openApp(page, `/entities/${e.id}/edit`);
  await expect(latinField(page)).toHaveValue(A.latin);
  await expect(hebrewField(page)).toHaveValue(SHALOM);
  await latinField(page).fill(B.latin);
  await hebrewField(page).fill(CHAI);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(new RegExp(`/entities/${e.id}$`));
  await numTab(page).click();
  expect(await tableRows(page, 'name-numbers')).toEqual([
    ['Expression', '3', '66'],
    ['Soul Urge', '7', '34'],
    ['Personality', '5', '32'],
    ['Maturity', '1', '10'], // the life path 7 of 1993-01-29 + expression 3 = 10, 1 + 0
  ]);
  expect((await tableRows(page, 'karmic-lessons'))[0]).toEqual(['1', '7']);
  const p = await numPayload(diary, e.id);
  expect(p.expression).toEqual({ number: 3, compound: 66 });
  expect(p.life_path).toEqual({ number: 7, compound: 34 }); // the birth did not change
  // The text the server stores follows the edit too (the snapshot is not stale).
  expect((await apiNum(diary, e.id))?.rendered_text?.en).toContain('| 3 | 66 |');
  await gemTab(page).click();
  expect((await tableRows(page, 'values'))[0]).toEqual(['Standard', '18']);
  expect(await gemValues(diary, e.id)).toMatchObject({ standard: 18, atbash: 100 });

  // Cleared: the field is empty, the spelling is no longer saved, and the name numbers say what is missing.
  await openApp(page, `/entities/${e.id}/edit`);
  await latinField(page).fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(new RegExp(`/entities/${e.id}$`));
  await numTab(page).click();
  expect((await tableRows(page, 'name-numbers'))[0]).toEqual(['Expression', NOT_SPELLING]);
  expect((await detail(diary, e.id)).entity.spellings).toEqual({ hebrew: CHAI });
  expect((await numPayload(diary, e.id)).expression).toEqual({
    status: 'unavailable',
    reason: 'spelling_required',
  });
});

test('switched off: the tab, the API state and a stored snapshot of that system are gone from every reader (the other system stays); on again restores the same charts byte for byte', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const e = await dated(diary, 'Ming Numbers', A.birth, { latin: A.latin, hebrew: SHALOM });
  await num(diary, { enabled: true });
  await gem(diary, { enabled: true });
  await openNum(page, e.id); // the entry's snapshot is stored when the page is read
  await expect(panel(page)).toContainText(NUM_FOOTER);
  await expect(tabs(page)).toHaveCount(5);
  const firstNum = (await apiNum(diary, e.id))?.payload;
  const firstGem = (await apiGem(diary, e.id))?.payload;
  expect(firstNum).toBeTruthy();
  expect(firstGem).toBeTruthy();
  expect((await detail(diary, e.id)).derived_charts.map((s) => s.provider_id)).toEqual(
    expect.arrayContaining(['numerology', 'gematria']),
  );

  // Off in Settings, through the page: the switch and Save.
  await openForm(page);
  await expect(numSwitch(page)).toBeChecked();
  await numSwitch(page).click();
  await expect(numSwitch(page)).not.toBeChecked();
  await expect(mastersSelect(page)).toHaveCount(0);
  await save(page).click();
  await expect(page.getByText(SAVED).first()).toBeVisible();
  await expect.poll(() => numSettings(diary)).toEqual(NUM_OFF);
  expect(await gemSettings(diary)).toEqual(GEM_ON);

  expect(await apiNum(diary, e.id)).toBeUndefined();
  const d = await detail(diary, e.id);
  expect(d.chart_states.map((s) => s.provider_id)).not.toContain('numerology');
  expect(
    d.derived_charts.map((s) => s.provider_id),
    'a stored snapshot of a system that is off',
  ).not.toContain('numerology');
  // The other system is untouched.
  expect(d.derived_charts.map((s) => s.provider_id)).toContain('gematria');
  expect((await apiGem(diary, e.id))?.payload).toEqual(firstGem);

  await openApp(page, `/entities/${e.id}`);
  await expect(tabs(page)).toHaveCount(4);
  await expect(section(page)).not.toContainText('Numerology');
  await expect(gemTab(page)).toBeVisible();
  await expect(panel(page)).toBeVisible(); // another tab took its place; the page did not break
  await expect(panel(page)).not.toContainText('Birth date numbers');

  // Gematria off through the API: both tabs are gone.
  await gem(diary, { enabled: false });
  expect(await apiGem(diary, e.id)).toBeUndefined();
  await page.reload();
  await expect(tabs(page)).toHaveCount(3);
  await expect(section(page)).not.toContainText('Gematria');
  await openForm(page);
  await expect(numSwitch(page)).not.toBeChecked();
  await expect(gemSwitch(page)).not.toBeChecked();
  await expect(gemSchool(page)).toHaveCount(0);

  // On again: the same charts come back, byte for byte.
  await num(diary, { enabled: true });
  await gem(diary, { enabled: true });
  await openNum(page, e.id);
  await expect(block(page, 'date')).toContainText('Life Path');
  expect((await apiNum(diary, e.id))?.payload).toEqual(firstNum);
  expect((await apiGem(diary, e.id))?.payload).toEqual(firstGem);
});

test('the page contains no meaning of a number and no good, bad or lucky word, and no gloss of a name: the two tabs, the cycles panel, the two Settings groups, the spellings section and the stored text of every language', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  const e = await dated(diary, 'Ming Numbers', B.birth, { latin: B.latin, hebrew: SHALOM });
  await num(diary, { enabled: true });
  await gem(diary, { enabled: true });
  const looksClean = (text: string, where: string) => {
    expect(text.match(EN_REFUSED)?.[0] ?? null, `${where}: a refused word`).toBeNull();
    expect(text.match(GLOSS)?.[0] ?? null, `${where}: a gloss`).toBeNull();
  };

  await openNum(page, e.id);
  await block(page, 'cycles').getByRole('textbox', { name: /^Date/ }).fill('2026-06-21');
  await expect(block(page, 'cycles')).toContainText('Personal year');
  const numTabText = await tabText(page);
  // The names and numbers are there (hidden table captions included), and nothing describes them.
  for (const name of [
    'Life Path',
    'Soul Urge',
    'Karmic Debt',
    'Karmic Lessons',
    'Pinnacles',
    'Bridge Numbers',
  ])
    expect(numTabText, name).toContain(name);
  looksClean(numTabText, 'the Numerology tab');
  expect(numTabText).not.toMatch(ZH_REFUSED);
  // Each name stands alone: the row header is the name and the cells are numbers, the not-computed sentence aside.
  for (const key of ['date-numbers', 'name-numbers', 'pinnacles', 'challenges', 'bridges'])
    for (const row of await tableRows(page, key))
      for (const cell of row.slice(1)) expect(cell, `${key}: ${cell}`).toMatch(/^\d+|None$/);
  await gemTab(page).click();
  const gemTabText = await tabText(page);
  looksClean(gemTabText, 'the Gematria tab');
  // No word with a matching value is listed, no meaning of a letter: the table holds the five cipher names and five numbers.
  expect(await tableRows(page, 'values')).toHaveLength(5);
  expect(gemTabText).not.toMatch(ZH_REFUSED);
  looksClean((await section(page).textContent()) ?? '', 'the Charts section');

  await openForm(page);
  for (const [g, name] of [
    [numGroup, 'Show Numerology'],
    [gemGroup, 'Show Gematria'],
  ] as const) {
    // The pack's own note on a school credits the book its table is written from by name: a credit, not a product string.
    const t = ((await g(page).textContent()) ?? '').replace(
      /\b(decoz|millman|cheiro|balliett)\b/gi,
      '',
    );
    expect(t, `the ${name} group`).toContain(name);
    expect(t).toContain(
      'It is a calculation of numbers: nothing in it is described or interpreted',
    );
    expect(t).toContain('While it is off, nothing changes');
    looksClean(t, `the ${name} group`);
    for (const o of await g(page).locator('option').allTextContents())
      looksClean(o, `an option label: ${o}`);
  }

  await openApp(page, '/entities/new');
  looksClean((await spellingsSection(page).textContent()) ?? '', 'the spellings section');

  // The stored texts of every language, and the payloads, are free of them too.
  for (const [provider, footer] of [
    ['numerology', NUM_FOOTER],
    ['gematria', GEM_FOOTER],
  ] as const) {
    const r = await apiOf(diary, e.id, provider);
    const texts = Object.entries(r?.rendered_text ?? {});
    expect(texts.map(([lang]) => lang).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    for (const [lang, t] of texts) {
      if (lang === 'en') {
        looksClean(t, `stored ${provider} text ${lang}`);
        expect(t.trimEnd().endsWith(footer), lang).toBe(true);
      } else expect(t, `${provider} ${lang}`).not.toMatch(ZH_REFUSED);
    }
    looksClean(JSON.stringify(r?.payload), `the ${provider} payload`);
  }
});

test('copy as text: the clipboard holds the server text with the footer, no [phone] and no spelling, under the default profile and under pseudonymize with birth data kept; pseudonymize without it and strip are refused; each copy is recorded (the copied values, 1993-01-29 Tobias Hale and shalom: computed, not a published value)', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the clipboard (a Chromium permission)');
  test.setTimeout(300_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const e = await dated(diary, 'Ming Numbers', A.birth, { latin: A.latin, hebrew: SHALOM });
  await num(diary, { enabled: true });
  await gem(diary, { enabled: true });
  const exports = async () => (await detail(diary, e.id)).left_system.exports.length;
  const checks = (copied: string, provider: 'numerology' | 'gematria') => {
    if (provider === 'numerology') {
      // One number to a cell: the numbers, the pinnacle row with its ages, the lessons joined by a comma and a space.
      expect(copied).toContain('| 7 | 34 |');
      expect(copied).toContain('| 11 | 29 |');
      expect(copied).toContain('| 22 | 22 |');
      expect(copied).toContain('| 2 | 33 | 33 | 30 | 38 |');
      expect(copied).toContain('| 4 | 5 | 23 | 48 | none |');
      expect(copied).toContain('- 4, 7');
      expect(copied).toContain('| Life Path / Expression | 5 |');
      expect(copied.trimEnd().endsWith(NUM_FOOTER)).toBe(true);
    } else {
      for (const row of [
        'Standard | 376',
        'With final letters | 936',
        'Ordinal | 52',
        'Small | 16',
        'Atbash | 112',
      ])
        expect(copied).toContain(`| ${row} |`);
      expect(copied.trimEnd().endsWith(GEM_FOOTER)).toBe(true);
    }
    expect(copied).not.toContain('[phone]');
    expect(copied).not.toMatch(EN_REFUSED);
    expect(holdsSpelling(copied, 'Tobias', 'Hale'), 'the copy holds the spelling').toBe(false);
  };
  /** The tab is the one selected, with its own text on show, before it is copied. */
  const show = async (tab: typeof numTab, footer: string) => {
    await tab(page).click();
    await expect(tab(page)).toHaveAttribute('aria-selected', 'true');
    await expect(panel(page)).toContainText(footer);
  };
  const record = async (n: number, provider: string) => {
    const rows = (await detail(diary, e.id)).left_system.exports;
    expect(rows).toHaveLength(n);
    expect(JSON.stringify(rows)).toContain(`"providers":["${provider}"]`);
    expect(JSON.stringify(rows)).toContain('"kind":"entity_chart"');
  };

  // The default profile (no redaction): the copy is the server's own text.
  await openNum(page, e.id);
  const servedNum = (await apiNum(diary, e.id))?.rendered_text?.en;
  const plainNum = await copyText(page);
  expect(plainNum).toBe(servedNum);
  checks(plainNum, 'numerology');
  expect(await exports()).toBe(1);
  await record(1, 'numerology');
  await show(gemTab, GEM_FOOTER);
  const servedGem = (await apiGem(diary, e.id))?.rendered_text?.en;
  const plainGem = await copyText(page);
  expect(plainGem).toBe(servedGem);
  checks(plainGem, 'gematria');
  expect(await exports()).toBe(2);
  await record(2, 'gematria');

  // pseudonymize with the birth data kept: the layout of the render is what keeps the cells from reading as a telephone number.
  await redaction(diary, 'pseudonymize');
  await openNum(page, e.id);
  checks(await copyText(page), 'numerology');
  await show(gemTab, GEM_FOOTER);
  checks(await copyText(page), 'gematria');
  expect(await exports()).toBe(4);

  // pseudonymize without the birth data, and strip: the page offers the copy (it does not know the profile), the server refuses and says so.
  const copy = (provider: string) =>
    diary.raw('POST', `/api/entities/${e.id}/charts/copy`, {
      provider_id: provider,
      language: 'en',
    });
  await redaction(diary, 'pseudonymize', false);
  for (const [provider, sample] of [
    ['numerology', '| 7 | 34 |'],
    ['gematria', '| Standard | 376 |'],
  ] as const) {
    const withheld = await copy(provider);
    expect(withheld.ok(), `pseudonymize without birth data: ${provider}`).toBe(false);
    expect(await withheld.text()).toContain('CHARTS_WITHHELD');
    expect(await withheld.text()).not.toContain(sample);
  }
  await redaction(diary, 'strip');
  for (const [provider, sample] of [
    ['numerology', '| 7 | 34 |'],
    ['gematria', '| Standard | 376 |'],
  ] as const) {
    const withheld = await copy(provider);
    expect(withheld.ok(), `strip: ${provider}`).toBe(false);
    expect(await withheld.text()).toContain('CHARTS_WITHHELD');
    expect(await withheld.text()).not.toContain(sample);
  }
  expect(await exports()).toBe(4);
});

test('a spelling typed into a reading is replaced under pseudonymize in the text that leaves for an LLM, as a name is; the numbers that leave carry no spelling (Tobias Hale: computed, not a published value)', async ({
  diary,
}) => {
  test.setTimeout(150_000);
  const e = await dated(diary, 'Ming Numbers', A.birth, { latin: A.latin, hebrew: SHALOM });
  await num(diary, { enabled: true });
  await gem(diary, { enabled: true });
  const { reading } = await diary.createReading(
    readingBody({
      question: `Should @Ming Numbers sign as ${A.latin} (${SHALOM}) or under the other name?`,
      mentions: [e.id],
    }),
  );
  const bundle = async (redaction_profile: string) =>
    (
      await diary.send<{ markdown: string }>('POST', `/api/readings/${reading.id}/bundle-preview`, {
        redaction_profile,
      })
    ).markdown;
  const plain = await bundle('none');
  expect(plain).toContain(A.latin);
  for (const profile of ['pseudonymize', 'strip']) {
    const text = await bundle(profile);
    expect(text, profile).not.toContain(A.latin);
    expect(text, profile).not.toContain('Ming Numbers');
    expect(HEBREW_LETTER.test(text), `${profile}: a Hebrew letter`).toBe(false);
  }
  expect(await bundle('pseudonymize')).toContain(e.pseudonym);
});

const FIVE = [
  { name: /^紫微斗数/, footer: 'Computed by ziwei v1.' },
  { name: /^八字/, footer: 'Computed by bazi v1.' },
  { name: /^Western natal/, footer: 'Computed by western-astrology v1.' },
  { name: /^Numerology/, footer: NUM_FOOTER },
  { name: /^Gematria/, footer: GEM_FOOTER },
] as const;

test('keyboard only: the two Settings groups (Space on the switches, the selects by their keys, Save by Enter), the spellings fields (typed, Tab between them), the date field of the panel and the five tabs (arrows, wrap, Home, End) work, and the groups, the spellings section, the two tabs and the panel pass axe in light and dark', async ({
  page,
  diary,
}) => {
  test.setTimeout(300_000);
  const e = await dated(diary, 'Ming Numbers', A.birth, { latin: A.latin, hebrew: SHALOM });

  // The Numerology group: Space turns it on, one stop on the pack link, then the school, the master numbers, the letter Y and the life path.
  await openForm(page);
  await numSwitch(page).focus();
  await page.keyboard.press('Space');
  await expect(numSwitch(page)).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(numGroup(page).getByRole('link', { name: /pack/i })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(numSchool(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(mastersSelect(page)).toBeFocused();
  await page.keyboard.type('None');
  await expect(mastersSelect(page)).toHaveValue('none');
  await page.keyboard.press('Tab');
  await expect(ySelect(page)).toBeFocused();
  await page.keyboard.type('A v');
  await expect(ySelect(page)).toHaveValue('vowel');
  await page.keyboard.press('Tab');
  await expect(lifePathSelect(page)).toBeFocused();
  await page.keyboard.type('All');
  await expect(lifePathSelect(page)).toHaveValue('sum-digits');
  // The Gematria group follows.
  await page.keyboard.press('Tab');
  await expect(gemSwitch(page)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(gemSwitch(page)).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(gemGroup(page).getByRole('link', { name: /pack/i })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(gemSchool(page)).toBeFocused();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Settings groups, ${scheme}`).toEqual([]);
  }
  await save(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(SAVED).first()).toBeVisible();
  await expect
    .poll(() => numSettings(diary))
    .toEqual({
      enabled: true,
      school: null,
      master_numbers: 'none',
      y_rule: 'vowel',
      life_path_method: 'sum-digits',
    });
  expect(await gemSettings(diary)).toEqual(GEM_ON);
  await page.emulateMedia({ colorScheme: 'light' });

  // The spellings fields: typed with the keys alone, the Hebrew one right to left.
  await openApp(page, '/entities/new');
  await latinField(page).focus();
  await page.keyboard.type('Kay Lee');
  await expect(latinField(page)).toHaveValue('Kay Lee');
  await page.keyboard.press('Tab');
  await expect(hebrewField(page)).toBeFocused();
  await page.keyboard.type(CHAI);
  await expect(hebrewField(page)).toHaveValue(CHAI);
  await expect(hebrewField(page)).toHaveCSS('direction', 'rtl');
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `spellings section, ${scheme}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });

  // The tabs: Tab leads from the controls above into the tablist, to ONE stop: the selected tab.
  await openApp(page, `/entities/${e.id}`);
  await expect(tabs(page)).toHaveCount(5);
  await expect(tabs(page).filter({ hasText: '(not shown)' })).toHaveCount(0);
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
    await expect(panel(page)).toContainText(FIVE[i]?.footer ?? '');
    await expect(t).toHaveAccessibleName(FIVE[i]?.name ?? '');
  };
  await tabs(page).first().focus();
  await page.keyboard.press('Home');
  await at(0);
  for (const i of [1, 2, 3, 4]) {
    await page.keyboard.press('ArrowRight');
    await at(i);
  }
  await page.keyboard.press('ArrowRight'); // wraps to the first
  await at(0);
  await page.keyboard.press('ArrowLeft'); // and back to the last
  await at(4);
  await page.keyboard.press('Home');
  await at(0);
  await page.keyboard.press('End');
  await at(4);
  // Gematria is open: the settings typed above reach it (life path and master numbers belong to the other tab).
  expect((await tableRows(page, 'values'))[0]).toEqual(['Standard', '376']);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Gematria tab, ${scheme}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });

  // Numerology: the options of the keys above (no master number, Y a vowel, all the digits) are in force, and the panel is reached by Tab.
  await page.keyboard.press('ArrowLeft');
  await at(3);
  expect((await tableRows(page, 'date-numbers'))[0]).toEqual(['Life Path', '7', '34']);
  await expect(panel(page)).toContainText(
    'Master numbers None; Y a vowel; life path from all the digits',
  );
  // Master numbers none: the birthday 29 reduces to 2 and the expression 38 to 11 -> 2.
  expect((await tableRows(page, 'date-numbers'))[1]).toEqual(['Birthday', '2', '29']);
  const field = block(page, 'cycles').getByRole('textbox', { name: /^Date/ });
  await field.focus();
  await page.keyboard.type('2026-06-21');
  await expect(field).toHaveValue('2026-06-21');
  expect(await tableRows(page, 'cycles')).toHaveLength(3);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Numerology tab with the panel, ${scheme}`).toEqual([]);
  }
  await field.fill('2026-6-21');
  await field.blur();
  await expect(block(page, 'cycles')).toContainText(CYCLE_BAD);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `the panel with its hint, ${scheme}`).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the two Settings groups, the spellings section and the two tabs (the tables and the panel) do not scroll sideways and pass axe in light and dark', async ({
    page,
    diary,
  }) => {
    test.setTimeout(240_000);
    const e = await dated(diary, 'Ming Numbers', B.birth, { latin: B.latin, hebrew: SHALOM });
    await num(diary, { enabled: true });
    await gem(diary, { enabled: true });

    await openForm(page);
    await expect(mastersSelect(page)).toBeVisible();
    await expect(gemSchool(page)).toBeVisible();
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Settings groups on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'Settings groups on a phone, dark').toEqual([]);
    await page.emulateMedia({ colorScheme: 'light' });

    await openApp(page, '/entities/new');
    await hebrewField(page).fill(CHAI);
    await latinField(page).fill('Kay Lee');
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'spellings section on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'spellings section on a phone, dark').toEqual([]);
    await page.emulateMedia({ colorScheme: 'light' });

    for (const [tab, want] of [
      [numTab, 'Pinnacles'],
      [gemTab, 'Values'],
    ] as const) {
      await openApp(page, `/entities/${e.id}`);
      await expect(tabs(page)).toHaveCount(5);
      const tablist = section(page).getByRole('tablist');
      expect(await tablist.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await fitsWidth(page)).toBe(true);
      await tab(page).click();
      await expect(panel(page)).toContainText(want);
      if (tab === numTab) {
        await block(page, 'cycles').getByRole('textbox', { name: /^Date/ }).fill('2026-06-21');
        await expect(block(page, 'cycles').locator('table')).toBeVisible();
      }
      expect(await fitsWidth(page)).toBe(true);
      // The tables that scroll do so inside their own region, not the page.
      expect(
        await panel(page)
          .locator('table')
          .evaluateAll((ts) =>
            ts.every(
              (t) =>
                t.closest('[tabindex]') !== null ||
                t.getBoundingClientRect().right <= window.innerWidth,
            ),
          ),
      ).toBe(true);
      await animationsDone(page);
      expect(await serious(page), `${want} tab on a phone`).toEqual([]);
      await page.emulateMedia({ colorScheme: 'dark' });
      await animationsDone(page);
      expect(await serious(page), `${want} tab on a phone, dark`).toEqual([]);
      await page.emulateMedia({ colorScheme: 'light' });
    }
  });
});
