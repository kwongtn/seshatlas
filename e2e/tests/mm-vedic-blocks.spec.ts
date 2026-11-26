// MM.5b and MM.5d (SPEC §12.13, ADR-0130, contract 5.9 item 9) in the browser: the three blocks of the Vedic tab (the divisional charts, the
// Ashtakavarga points and the rule-held lines) are OPTIONS of the Vedic chart, off unless the person sets them, so with Vedic on and the three
// switches unset the tab, the payload and the text are the chart of MM.5a. Each switches on through `PATCH /api/settings/charts` and through the
// Charts form (and the form's null removes it again); the choices (the set and the rules of the divisions, the points table, the rule set) exist
// only while their switch is on and an unknown id is refused at save; a birth with no place says why the Ascendant column, the points and the
// Ascendant rule are missing in one plain sentence each, with the one fix link, and leaves the nine grahas' divisions as they are; the copy goes
// through the chart gate and, for the Ascendant, through the place gate. Names and numbers only: no pattern name of the tradition, no strength,
// verdict or remedy word anywhere (P2). The same facts are read from the API first, so that a failing page cannot hide a server fault.
//
// Expected values (docs/handoffs/mm-5b-status.md 7.6 and mm-5d-status.md 7.2 and 7.3; the probe is the birth and the place of mm-5a-status.md
// 7.4): every cell below is "computed, not a published value" (the Swiss backend the server runs), and the test names say so. The published
// rules (the Hora, the Navamsa start, the Trimshamsa ranges and the count of the Shashtiamsa, status 7.1 and 7.2) are re-derived here, in the
// test's own arithmetic, from the longitudes the payload holds, and checked against the cells: that is a check of the page against the
// published rules, the longitudes and the cells are still computed. With the astronomy-engine fallback the chart is a typed state and these
// values do not apply.
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { ephemeris, rows } from '../harness/m61.js';
import { animationsDone } from '../harness/ui.js';

const FOOTER = 'Computed by vedic v1. This is a calculation, not an interpretation.';
const SAVED = 'Chart settings saved. Charts are recalculated when you open them.';
const SWISS_SKIP = 'this server runs without the Swiss Ephemeris: the chart is a typed state';
/** The core's own line for a part left out of an export (vedic-render.ts `REASON.place_withheld`, behind "Not shown: "). */
const NOT_SHOWN = 'Not shown: the birth place is not part of this export';
const NEEDS_PLACE = 'Not shown: this part needs the birth place (latitude and longitude).';
const FIX = 'Add a birth place for the Ascendant, the houses and the sunrise';
const OPTION_UNSET = 'Not set (the pack’s default)';
/** Every API read of a chart is as of this day, so the `running` chain of a byte-for-byte comparison does not move with the clock. */
const AS_OF = '2026-06-15';
/** The day on which Saturn is in Meena, house 8 from the probe's Moon (status 5d 7.3): the only rule that reads a second instant. */
const SATURN_DAY = '2026-11-26';

/** The probe of mm-5a-status.md 7.4: 1990-01-15 12:00 IST at Ayodhya (a coordinate pair, not a person's place). */
const PROBE = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { name: 'Ayodhya', lat: 26.7922, lon: 82.1998 },
} as const;
const { location: _place, ...NO_PLACE } = PROBE;

const BLOCKS = ['vargas', 'ashtakavarga', 'rule_held'] as const;
type Block = (typeof BLOCKS)[number];
const KEYS = [
  'vargas',
  'varga_set',
  'varga_rules',
  'ashtakavarga',
  'ashtakavarga_table',
  'rule_held',
  'rule_set',
] as const;
/** The keys of the payload of MM.5a, in order: the blocks add none while they are off. */
const BASE_KEYS = [
  'grahas',
  'lagna',
  'houses',
  'dasha',
  'panchang',
  'library',
  'options',
  'pack',
  'approximate_time',
  'labels',
];
const BASE_LABELS = [
  'rashi',
  'nakshatra',
  'lord',
  'tithi',
  'yoga',
  'karana',
  'vara',
  'part',
  'choghadiya',
];
/** The name of each switch in the Charts form, the heading it gives its section, the `data-section` and the block's names in the render. */
const NAME: Record<Block, string> = {
  vargas: 'Divisional charts',
  ashtakavarga: 'Ashtakavarga',
  rule_held: 'Rule held',
};
const SECTION: Record<Block, string> = {
  vargas: 'vargas',
  ashtakavarga: 'ashtakavarga',
  rule_held: 'rule-held',
};
const HEADING: Record<Block, string> = {
  vargas: 'Divisional charts (Vargas)',
  ashtakavarga: 'Ashtakavarga',
  rule_held: 'Rule held',
};
const MD_HEADING: Record<Block, string> = {
  vargas: '### Divisional charts',
  ashtakavarga: '### Ashtakavarga',
  rule_held: '### Rule held',
};

// ---- the expected values (computed, not a published value; mm-5b-status.md 7.6, mm-5d-status.md 7.2 and 7.3) ----
const GRAHA_NAMES = [
  'Sun',
  'Moon',
  'Mars',
  'Mercury',
  'Jupiter',
  'Venus',
  'Saturn',
  'Rahu',
  'Ketu',
];
/** The sixteen divisions of the Shodasavarga for the probe: [D, division, Ascendant, Sun ... Ketu]. */
const VARGAS: string[][] = [
  [
    'D1',
    'Rashi',
    'Mesha',
    'Makara',
    'Simha',
    'Vrischika',
    'Dhanu',
    'Mithuna',
    'Makara',
    'Dhanu',
    'Makara',
    'Karka',
  ],
  [
    'D2',
    'Hora',
    'Simha',
    'Karka',
    'Karka',
    'Simha',
    'Karka',
    'Simha',
    'Karka',
    'Karka',
    'Simha',
    'Simha',
  ],
  [
    'D3',
    'Drekkana',
    'Mesha',
    'Makara',
    'Mesha',
    'Karka',
    'Mesha',
    'Mithuna',
    'Makara',
    'Simha',
    'Kanya',
    'Meena',
  ],
  [
    'D4',
    'Chaturthamsa',
    'Karka',
    'Makara',
    'Kumbha',
    'Simha',
    'Mithuna',
    'Kanya',
    'Makara',
    'Kanya',
    'Tula',
    'Mesha',
  ],
  [
    'D7',
    'Saptamsa',
    'Mithuna',
    'Karka',
    'Dhanu',
    'Vrischika',
    'Mesha',
    'Simha',
    'Simha',
    'Vrishabha',
    'Dhanu',
    'Mithuna',
  ],
  [
    'D9',
    'Navamsa',
    'Mithuna',
    'Makara',
    'Tula',
    'Kumbha',
    'Kanya',
    'Dhanu',
    'Meena',
    'Vrischika',
    'Karka',
    'Makara',
  ],
  [
    'D10',
    'Dashamsa',
    'Karka',
    'Kanya',
    'Kumbha',
    'Meena',
    'Vrishabha',
    'Kanya',
    'Vrischika',
    'Karka',
    'Mesha',
    'Tula',
  ],
  [
    'D12',
    'Dwadashamsa',
    'Karka',
    'Makara',
    'Mesha',
    'Kanya',
    'Karka',
    'Kanya',
    'Meena',
    'Kanya',
    'Tula',
    'Mesha',
  ],
  [
    'D16',
    'Shodashamsa',
    'Simha',
    'Mesha',
    'Karka',
    'Kanya',
    'Kanya',
    'Vrishabha',
    'Karka',
    'Dhanu',
    'Mesha',
    'Mesha',
  ],
  [
    'D20',
    'Vimshamsa',
    'Tula',
    'Mesha',
    'Makara',
    'Vrishabha',
    'Karka',
    'Kumbha',
    'Simha',
    'Vrischika',
    'Karka',
    'Karka',
  ],
  [
    'D24',
    'Chaturvimshamsa',
    'Meena',
    'Karka',
    'Dhanu',
    'Meena',
    'Tula',
    'Meena',
    'Dhanu',
    'Kumbha',
    'Makara',
    'Makara',
  ],
  [
    'D27',
    'Saptavimshamsa',
    'Dhanu',
    'Simha',
    'Tula',
    'Dhanu',
    'Simha',
    'Mithuna',
    'Makara',
    'Makara',
    'Meena',
    'Kanya',
  ],
  [
    'D30',
    'Trimshamsa',
    'Kumbha',
    'Vrishabha',
    'Mithuna',
    'Vrischika',
    'Dhanu',
    'Kumbha',
    'Kanya',
    'Mithuna',
    'Makara',
    'Makara',
  ],
  [
    'D40',
    'Khavedamsa',
    'Mesha',
    'Vrischika',
    'Karka',
    'Simha',
    'Meena',
    'Mesha',
    'Karka',
    'Vrischika',
    'Mesha',
    'Mesha',
  ],
  [
    'D45',
    'Akshavedamsa',
    'Vrishabha',
    'Vrishabha',
    'Meena',
    'Vrischika',
    'Kumbha',
    'Kumbha',
    'Kumbha',
    'Vrischika',
    'Kumbha',
    'Kumbha',
  ],
  [
    'D60',
    'Shashtiamsa',
    'Tula',
    'Meena',
    'Makara',
    'Meena',
    'Vrischika',
    'Makara',
    'Meena',
    'Vrischika',
    'Tula',
    'Mesha',
  ],
];
const VARGA_NUMBERS = VARGAS.map((r) => Number((r[0] as string).slice(1)));
/** The points of each rashi for the probe, `pvr-form`: [rashi, Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Ascendant, Seven added]. */
const POINTS: (string | number)[][] = [
  ['Mesha', 3, 6, 3, 4, 6, 7, 5, 4, 34],
  ['Vrishabha', 3, 3, 4, 7, 5, 3, 3, 4, 28],
  ['Mithuna', 5, 5, 6, 4, 4, 2, 3, 4, 29],
  ['Karka', 5, 4, 1, 3, 3, 4, 3, 3, 23],
  ['Simha', 4, 3, 3, 4, 5, 6, 3, 2, 28],
  ['Kanya', 5, 5, 3, 7, 7, 4, 3, 6, 34],
  ['Tula', 5, 5, 4, 2, 4, 6, 6, 5, 32],
  ['Vrischika', 4, 2, 4, 7, 4, 4, 4, 3, 29],
  ['Dhanu', 3, 3, 3, 4, 5, 3, 1, 4, 22],
  ['Makara', 4, 4, 2, 5, 4, 3, 4, 5, 26],
  ['Kumbha', 5, 4, 3, 4, 6, 6, 3, 4, 31],
  ['Meena', 2, 5, 3, 3, 3, 4, 1, 5, 21],
];
/** The sum of each column of the eight targets (the totals of the table, fixed by it) and the sum of the seven added. */
const TARGET_TOTALS = [48, 49, 39, 54, 56, 52, 39, 49];
const SAV_LIBRARIES = [33, 29, 29, 23, 28, 34, 32, 29, 22, 26, 30, 22];
const SEARCHED = ['mars-with-2', 'seven-in-arc', 'saturn-moon-3'];
const SOURCE_2 = 'PyJHora, vedic-astrology-toolkit; read 2026-11-26';
const PACK = 'vedic-default@1.0.0';
const MARS_LINES = (rule: string, source: string) => [
  `Mars is in house 8 from the Ascendant, counted by signs (pack ${PACK}, rule ${rule}, source: ${source})`,
  `Mars is in house 4 from the Moon, counted by signs (pack ${PACK}, rule ${rule}, source: ${source})`,
];

/** The names of the tradition's placements (Manglik, Kala Sarpa, Sade Sati, the dosha words and their variants): `vedic-blocks-words.test.ts`, verbatim. */
const PATTERN_NAMES =
  /\bbindu\b|\brekha\b|manglik|\bmangal\b|\bkuja\b|\bkujadosha|\bkuja[\s-]*dosh|kala[\s-]*sarp|kaal[\s-]*sarp|\bsarpa?\b|sade[\s-]*sati|sadhe[\s-]*sati|sadesati|sade[\s-]*saati|ardhashtama|ashtama[\s-]*shani|kantaka[\s-]*shani|\bdosha\b|\bdosh\b|मांगलिक|मंगल दोष|कालसर्प|साढ़ेसाती|साढ़े साती|कुज|曼格力克|火星冲|火星沖|火星煞|卡拉萨尔普|卡拉薩爾普|七年半|土星七年|萨德萨蒂|薩德薩蒂/i;
/** A judgement, a strength, a verdict, a remedy, a score or a ranking, and the tradition's name for a graha in its own sign in two divisions. */
const REFUSED =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|benefic|malefic|strong|strength|stronger|weak|weaker|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*|severe|severity|afflict\w*|total|ranking|rank|vargottama|harm|danger|evil)\b/i;
/** The same judgement words for what a PACK supplies (an option's name, a row's source note): a source may say "gives". */
const JUDGEMENT =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|benefic|malefic|strong|strength|weak|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*|severity|afflict\w*|vargottama)\b/i;
const ZH_REFUSED =
  /大限|大运|大運|庙|廟|旺|陷|瑜伽|会|會|吉|凶|有利|不利|吉祥|强|強|弱|预测|預測|运势|運勢|严重|嚴重|总分|總分|排名/;

// ---- the published rules, re-derived in the test's own arithmetic (status 7.1 X1 to X6, 7.2 X10 and X14) ----
const SIGNS = [
  'mesha',
  'vrishabha',
  'mithuna',
  'karka',
  'simha',
  'kanya',
  'tula',
  'vrischika',
  'dhanu',
  'makara',
  'kumbha',
  'meena',
];
const sign = (n: number) => SIGNS[(n - 1) % 12] as string;
const D30_ODD: [number, number][] = [
  [5, 1],
  [10, 11],
  [18, 9],
  [25, 3],
  [30, 7],
];
const D30_EVEN: [number, number][] = [
  [5, 2],
  [12, 6],
  [20, 12],
  [25, 10],
  [30, 8],
];
/** `s` the number of the natal sign (Mesha 1), `d` the degrees in it: the sign number of a division. */
const PUBLISHED: Record<number, (s: number, d: number) => number> = {
  // The Hora: two halves of 15 degrees, Leo then Cancer in an odd sign and Cancer then Leo in an even one.
  2: (s, d) => (s % 2 === 1 ? (d < 15 ? 5 : 4) : d < 15 ? 4 : 5),
  // The Navamsa: from the sign itself (movable), the ninth from it (fixed) or the fifth from it (dual), a part for each 3 deg 20 min.
  9: (s, d) => ([s, s + 8, s + 4][(s - 1) % 3] as number) + Math.floor((d * 9) / 30),
  // The Trimshamsa: five unequal ranges, a sign for each.
  30: (s, d) => ((s % 2 === 1 ? D30_ODD : D30_EVEN).find(([to]) => d < to) as [number, number])[1],
  // The Shashtiamsa counted from the natal sign (the worked note of the Santhanam edition): sixty parts of 30 arcminutes.
  60: (s, d) => s + Math.floor(2 * d),
};

// ---- the API ----
interface Graha {
  body: string;
  longitude: number;
  rashi: string;
}
interface VargaRow {
  varga: number;
  lagna: string | null;
  grahas: Record<string, string>;
}
interface Held {
  rule: string;
  kind: string;
  subject?: string;
  reference?: string;
  house?: number;
  arc?: string;
  as_of?: string;
}
interface VdPayload {
  grahas: Graha[];
  lagna: { status: string; reason?: string; longitude?: number; rashi?: string };
  options: Record<string, unknown>;
  labels: Record<string, Record<string, string>>;
  vargas?: {
    status: string;
    reason?: string;
    set?: string;
    rules?: string;
    lagna?: { status: string; reason?: string };
    rows?: VargaRow[];
  };
  ashtakavarga?: {
    status: string;
    reason?: string;
    table?: string;
    contributors?: string[];
    bav?: { target: string; points: number[] }[];
    lagna?: { points: number[] };
    sav?: number[];
  };
  rule_held?: {
    status: string;
    reason?: string;
    set?: string;
    searched?: string[];
    held?: Held[];
    not_searched?: { rule: string; reference: string; reason: string }[];
  };
}
interface ChartRow {
  provider_id: string;
  status: string;
  payload: VdPayload | null;
  rendered_text?: Record<string, string>;
}
const apiVd = async (diary: Diary, id: string, asOf: string | null = AS_OF) =>
  (
    await diary.get<{ charts: ChartRow[] }>(
      `/api/entities/${id}/charts${asOf ? `?as_of=${asOf}` : ''}`,
    )
  ).charts.find((c) => c.provider_id === 'vedic');
const payloadOf = async (diary: Diary, id: string, asOf: string | null = AS_OF) => {
  const r = await apiVd(diary, id, asOf);
  expect(r, 'the chart is computed').toMatchObject({ status: 'ok' });
  return r?.payload as VdPayload;
};
const detail = (diary: Diary, id: string) =>
  diary.get<{ left_system: { exports: unknown[] } }>(`/api/entities/${id}`);
const vdSettings = async (diary: Diary) =>
  (await diary.get<{ vedic: Record<string, unknown> }>('/api/settings/charts')).vedic;
/** Sets (or, with null, clears) keys of the `vedic` group, through the real settings route. */
const vd = (diary: Diary, body: Record<string, unknown>) =>
  diary.send('PATCH', '/api/settings/charts', { vedic: body });
const on = (diary: Diary) => vd(diary, { enabled: true });
const blocksOn = (diary: Diary) => vd(diary, { vargas: true, ashtakavarga: true, rule_held: true });
const clearBlocks = (diary: Diary) => vd(diary, Object.fromEntries(KEYS.map((k) => [k, null])));
const patchRaw = (diary: Diary, body: Record<string, unknown>) =>
  diary.raw('PATCH', '/api/settings/charts', { vedic: body });

async function needSwiss(diary: Diary) {
  test.skip((await ephemeris(diary)).backend !== 'swiss', SWISS_SKIP);
}

/** What the chart was before any block: the payload and the texts as the API holds them, byte for byte, and the settings. */
async function snapshot(diary: Diary, id: string) {
  const r = await apiVd(diary, id);
  return {
    payload: JSON.stringify(r?.payload),
    text: JSON.stringify(r?.rendered_text),
    settings: JSON.stringify(await vdSettings(diary)),
  };
}
type Snapshot = Awaited<ReturnType<typeof snapshot>>;
/** The chart of MM.5a again: no key of a block in the settings, the payload, `options`, `labels` or any text. */
async function expectBase(diary: Diary, id: string, base: Snapshot) {
  const settings = await vdSettings(diary);
  for (const k of KEYS) expect(settings, `settings: ${k}`).not.toHaveProperty(k);
  const now = await snapshot(diary, id);
  expect(now.payload, 'the payload').toBe(base.payload);
  expect(now.text, 'the texts').toBe(base.text);
  expect(now.settings, 'the settings').toBe(base.settings);
  const p = (await payloadOf(diary, id)) as VdPayload;
  expect(Object.keys(p)).toEqual(BASE_KEYS);
  for (const k of KEYS) expect(p.options, `options.${k}`).not.toHaveProperty(k);
  expect(Object.keys(p.labels)).toEqual(BASE_LABELS);
  for (const [lang, text] of Object.entries((await apiVd(diary, id))?.rendered_text ?? {})) {
    for (const b of BLOCKS) expect(text, `${lang}: ${b}`).not.toContain(MD_HEADING[b]);
  }
}

// ---- the page ----
const section = (page: Page) => page.getByRole('region', { name: 'Birth charts' });
const vdTab = (page: Page) => section(page).getByRole('tab', { name: /^Vedic/ });
const panel = (page: Page) => section(page).getByRole('tabpanel');
/** One section of the tab (`grahas`, `lagna`, ..., `vargas`, `ashtakavarga`, `rule-held`). */
const block = (page: Page, key: string) => panel(page).locator(`[data-section="${key}"]`);
const blockOf = (page: Page, k: Block) => block(page, SECTION[k]);
const form = (page: Page) => page.getByRole('region', { name: 'Charts', exact: true });
const group = (page: Page) => form(page).getByRole('group', { name: 'Vedic', exact: true });
const sw = (page: Page, k: Block) =>
  group(page).getByRole('switch', { name: NAME[k], exact: true });
const pick = (page: Page, name: string) => group(page).getByRole('combobox', { name, exact: true });
const SELECT: Record<string, string> = {
  varga_set: 'Divisions shown',
  varga_rules: 'Division rules',
  ashtakavarga_table: 'Points table',
  rule_set: 'Rules searched',
};
const choice = (page: Page, key: keyof typeof SELECT) => pick(page, SELECT[key] as string);
const save = (page: Page) => form(page).getByRole('button', { name: 'Save: Charts' });
const asOfInput = (page: Page) => section(page).getByLabel('Read as of', { exact: true });

/** The person page with the Vedic tab open. */
async function openVd(page: Page, id: string, asOf?: string) {
  await openApp(page, `/entities/${id}`);
  await vdTab(page).click();
  await expect(vdTab(page)).toHaveAttribute('aria-selected', 'true');
  await expect(panel(page).locator('[data-section="grahas"]')).toBeVisible();
  if (asOf) {
    await asOfInput(page).fill(asOf);
    await asOfInput(page).blur();
    await expect(panel(page).locator('[data-section="grahas"]')).toBeVisible();
  }
  return panel(page);
}
/** Opens Settings > Charts once the Vedic group is there with its switches. */
async function openForm(page: Page) {
  await openApp(page, '/settings#charts');
  await expect(sw(page, 'vargas')).toBeVisible();
}
async function saved(page: Page) {
  await save(page).click();
  await expect(page.getByText(SAVED)).toBeVisible();
}
/** The words of the Vedic fieldset, without the options of its selects (a pack names those). */
const groupText = (page: Page) =>
  group(page).evaluate((el) => {
    const c = el.cloneNode(true) as HTMLElement;
    for (const o of c.querySelectorAll('option')) o.remove();
    return c.textContent ?? '';
  });
const tabText = async (page: Page) => (await panel(page).textContent()) ?? '';

const headOf = (t: Locator) =>
  t.locator('thead th').evaluateAll((ths) => ths.map((h) => (h.textContent ?? '').trim()));
const linesOf = async (b: Locator) =>
  (await b.locator('li').allTextContents()).map((s) => s.replace(/\s+/g, ' ').trim());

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

/** The cells of a row of the divisional table as the API holds them, in the order of the page (the Ascendant, then the nine grahas). */
const apiCells = (r: VargaRow) => [
  r.lagna ?? '-',
  ...['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'].map(
    (g) => r.grahas[g] as string,
  ),
];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

// ======================================================================================================================

test('off by default (probe values: computed, not a published value): with Vedic on and the three switches unset, the tab has no section of a block and the settings, the payload, labels, options and text have no key of one; the form has three switches that are off and no select', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);
  const base = await snapshot(diary, born.id);
  await expectBase(diary, born.id, base);

  await openVd(page, born.id);
  for (const b of BLOCKS) {
    await expect(blockOf(page, b), `the section of ${b}`).toHaveCount(0);
    await expect(panel(page).getByRole('heading', { name: HEADING[b] })).toHaveCount(0);
  }
  await expect(panel(page)).toContainText(FOOTER);
  await expect(panel(page)).not.toContainText(/Divisional|Ashtakavarga|Rule held|Searched:/);

  await openForm(page);
  for (const b of BLOCKS) await expect(sw(page, b)).not.toBeChecked();
  for (const k of Object.keys(SELECT)) await expect(choice(page, k)).toHaveCount(0);
});

test('each block switches on through the settings route and off again with null: its section and its key come and go and nothing else moves (probe values: computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);
  const base = await snapshot(diary, born.id);
  const SHAPE: Record<Block, string> = {
    vargas: 'varga_set',
    ashtakavarga: 'ashtakavarga_table',
    rule_held: 'rule_set',
  };

  for (const k of BLOCKS) {
    await vd(diary, { [k]: true });
    expect((await vdSettings(diary))[k]).toBe(true);
    const p = await payloadOf(diary, born.id);
    expect(p[k]?.status, `${k} in the API`).toBe('ok');
    expect(Object.keys(p), 'the key sits after the panchang').toEqual([
      ...BASE_KEYS.slice(0, 5),
      k,
      ...BASE_KEYS.slice(5),
    ]);
    for (const other of BLOCKS.filter((o) => o !== k)) expect(p).not.toHaveProperty(other);
    expect(p.options[k]).toBe(true);
    expect(p.options[SHAPE[k]], 'the id as resolved').toEqual(expect.any(String));
    const text = (await apiVd(diary, born.id))?.rendered_text?.en ?? '';
    expect(text).toContain(MD_HEADING[k]);
    for (const other of BLOCKS.filter((o) => o !== k))
      expect(text, other).not.toContain(MD_HEADING[other]);

    await openVd(page, born.id);
    await expect(blockOf(page, k).getByRole('heading', { name: HEADING[k] })).toBeVisible();
    await expect(
      panel(page).locator(
        '[data-section="vargas"], [data-section="ashtakavarga"], [data-section="rule-held"]',
      ),
    ).toHaveCount(1);

    await vd(diary, { [k]: null });
    await expectBase(diary, born.id, base);
    await openVd(page, born.id);
    await expect(blockOf(page, k)).toHaveCount(0);
  }

  // All three together, then one at a time: the keys keep the order of the payload whichever blocks are on.
  await blocksOn(diary);
  expect(Object.keys(await payloadOf(diary, born.id))).toEqual([
    ...BASE_KEYS.slice(0, 5),
    ...BLOCKS,
    ...BASE_KEYS.slice(5),
  ]);
  await vd(diary, { vargas: false });
  expect((await vdSettings(diary)).vargas, 'false is a value, not a clear').toBe(false);
  expect(await payloadOf(diary, born.id)).not.toHaveProperty('vargas');
  await clearBlocks(diary);
  await expectBase(diary, born.id, base);
});

test('each block switches on and off in Settings > Charts > Vedic: its select comes with the switch, the form saves, the section shows, and off sends null and gives the chart back byte for byte (probe values: computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);
  const base = await snapshot(diary, born.id);
  const SELECTS: Record<Block, string[]> = {
    vargas: ['varga_set', 'varga_rules'],
    ashtakavarga: ['ashtakavarga_table'],
    rule_held: ['rule_set'],
  };

  for (const k of BLOCKS) {
    await openForm(page);
    await expect(sw(page, k)).not.toBeChecked();
    for (const s of SELECTS[k]) await expect(choice(page, s)).toHaveCount(0);
    await sw(page, k).click();
    await expect(sw(page, k)).toBeChecked();
    for (const s of SELECTS[k]) {
      await expect(choice(page, s)).toBeVisible();
      await expect(choice(page, s)).toHaveValue('');
      await expect(choice(page, s).locator('option').first()).toHaveText(OPTION_UNSET);
    }
    // The other two blocks keep their own selects hidden.
    for (const other of BLOCKS.filter((o) => o !== k))
      for (const s of SELECTS[other]) await expect(choice(page, s)).toHaveCount(0);
    await saved(page);
    const set = await vdSettings(diary);
    expect(set[k]).toBe(true);
    // Not set stays unset: the form clears the id, it does not store an empty one.
    for (const s of SELECTS[k]) expect(set, s).not.toHaveProperty(s);
    expect((await payloadOf(diary, born.id))[k]?.status).toBe('ok');
    await openVd(page, born.id);
    await expect(blockOf(page, k)).toBeVisible();
    for (const other of BLOCKS.filter((o) => o !== k))
      await expect(blockOf(page, other)).toHaveCount(0);

    await openForm(page);
    await expect(sw(page, k)).toBeChecked();
    await sw(page, k).click();
    await expect(sw(page, k)).not.toBeChecked();
    for (const s of SELECTS[k]) await expect(choice(page, s)).toHaveCount(0);
    await saved(page);
    // Off sends null (not false): the keys are gone and the chart is the first chart again, byte for byte.
    await expectBase(diary, born.id, base);
    await openVd(page, born.id);
    await expect(blockOf(page, k)).toHaveCount(0);
  }
});

test('the choices of the pack through the form: the sets, the rule tables, the points tables and the rule sets are listed by name, saved, shown and changed back to "Not set" (probe values: computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);
  const base = await snapshot(diary, born.id);
  await blocksOn(diary);
  const optionValues = (page: Page, k: string) =>
    choice(page, k)
      .locator('option')
      .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));

  await openForm(page);
  expect(await optionValues(page, 'varga_set')).toEqual([
    '',
    'shodasavarga',
    'dashavarga',
    'saptavarga',
    'shadvarga',
  ]);
  expect(await optionValues(page, 'varga_rules')).toEqual([
    '',
    'bphs',
    'd60-from-aries',
    'd2-parivritti',
  ]);
  expect(await optionValues(page, 'ashtakavarga_table')).toEqual([
    '',
    'pvr-form',
    'libraries-form',
  ]);
  expect(await optionValues(page, 'rule_set')).toEqual(['', 'with-2', 'core', 'wide']);
  // The names come from the pack; the source of the one chosen is shown in the hint.
  await expect(choice(page, 'varga_set').locator('option').nth(1)).toHaveText('Shodasavarga');
  await expect(choice(page, 'varga_rules').locator('option').nth(2)).toHaveText(
    'Shashtiamsa counted from Aries',
  );

  await choice(page, 'varga_set').selectOption('dashavarga');
  await choice(page, 'varga_rules').selectOption('d60-from-aries');
  await choice(page, 'ashtakavarga_table').selectOption('libraries-form');
  await choice(page, 'rule_set').selectOption('core');
  await expect(group(page)).toContainText('Source:');
  await saved(page);
  expect(await vdSettings(diary)).toMatchObject({
    vargas: true,
    varga_set: 'dashavarga',
    varga_rules: 'd60-from-aries',
    ashtakavarga: true,
    ashtakavarga_table: 'libraries-form',
    rule_held: true,
    rule_set: 'core',
  });
  const p = await payloadOf(diary, born.id);
  expect(p.options).toMatchObject({
    varga_set: 'dashavarga',
    varga_rules: 'd60-from-aries',
    ashtakavarga_table: 'libraries-form',
    rule_set: 'core',
  });
  // The Dashavarga: the ten divisions of its set, in its order.
  expect(p.vargas?.rows?.map((r) => r.varga)).toEqual([1, 2, 3, 7, 9, 10, 12, 16, 30, 60]);
  // The Shashtiamsa counted from Aries: the sign is the part's number, whatever the natal sign (status 5b 3.4, count A; computed).
  const d60 = p.vargas?.rows?.find((r) => r.varga === 60) as VargaRow;
  for (const g of p.grahas) {
    const s = SIGNS.indexOf(g.rashi) + 1;
    const d = g.longitude - 30 * (s - 1);
    expect(d60.grahas[g.body], `${g.body} in D60 from Aries`).toBe(sign(1 + Math.floor(2 * d)));
  }
  expect(d60.grahas.sun, 'it is not the count from the natal sign (Meena)').toBe('mithuna');
  expect(p.ashtakavarga?.table).toBe('libraries-form');
  expect(p.ashtakavarga?.sav).toEqual(SAV_LIBRARIES);
  expect(p.rule_held).toMatchObject({
    set: 'core',
    searched: ['mars-core', 'seven-in-arc', 'saturn-moon-3'],
  });
  expect(p.rule_held?.held?.map((h) => [h.rule, h.reference, h.house])).toEqual([
    ['mars-core', 'lagna', 8],
    ['mars-core', 'moon', 4],
  ]);

  // The tab shows the four choices (the set's ten rows, the libraries' sums, the core rule's lines).
  await openVd(page, born.id);
  await expect(blockOf(page, 'vargas')).toContainText('Set: Dashavarga; rules: d60-from-aries');
  expect(await rows(blockOf(page, 'vargas').getByRole('table'))).toHaveLength(10);
  await expect(blockOf(page, 'ashtakavarga')).toContainText(`Pack: ${PACK}; table: libraries-form`);
  const sav = await rows(blockOf(page, 'ashtakavarga').getByRole('table'));
  expect(sav.map((r) => Number(r.at(-1)))).toEqual(SAV_LIBRARIES);
  expect(await linesOf(blockOf(page, 'rule_held'))).toEqual(MARS_LINES('mars-core', SOURCE_2));

  // The form shows what was saved, and "Not set" gives every default back.
  await openForm(page);
  await expect(choice(page, 'varga_set')).toHaveValue('dashavarga');
  await expect(choice(page, 'varga_rules')).toHaveValue('d60-from-aries');
  await expect(choice(page, 'ashtakavarga_table')).toHaveValue('libraries-form');
  await expect(choice(page, 'rule_set')).toHaveValue('core');
  for (const k of Object.keys(SELECT)) await choice(page, k).selectOption('');
  await saved(page);
  for (const k of ['varga_set', 'varga_rules', 'ashtakavarga_table', 'rule_set'])
    expect(await vdSettings(diary), k).not.toHaveProperty(k);
  const back = await payloadOf(diary, born.id);
  expect(back.options).toMatchObject({
    varga_set: 'shodasavarga',
    varga_rules: 'bphs',
    ashtakavarga_table: 'pvr-form',
    rule_set: 'with-2',
  });
  expect(back.vargas?.rows).toHaveLength(16);

  // The Hora table of the pack (PyJHora's half-signs, an option row of the rule tables): the Hora of the probe follows the table.
  const PAIRS = [
    [1, 2],
    [4, 3],
    [5, 6],
    [8, 7],
    [9, 10],
    [12, 11],
  ];
  await vd(diary, { varga_rules: 'd2-parivritti' });
  const hora = await payloadOf(diary, born.id);
  const d2 = hora.vargas?.rows?.find((r) => r.varga === 2) as VargaRow;
  for (const g of hora.grahas) {
    const s = SIGNS.indexOf(g.rashi) + 1;
    const d = g.longitude - 30 * (s - 1);
    expect(d2.grahas[g.body], `${g.body} in D2, the table`).toBe(
      sign((PAIRS[(s - 1) % 6] as number[])[d < 15 ? 0 : 1] as number),
    );
  }
  expect(d2.grahas.sun, 'Makara first half, row 4 of the table: Scorpio, not Cancer').toBe(
    'vrischika',
  );
  await clearBlocks(diary);
  await expectBase(diary, born.id, base);
});

test('the divisional table (probe values: computed, not a published value; the Hora, Navamsa, Trimshamsa and Shashtiamsa cells are also derived from the published rules): sixteen rows, the Ascendant and the nine grahas, each sign in a cell of its own, in the API and on the page', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);
  await vd(diary, { vargas: true });

  // The API first.
  const p = await payloadOf(diary, born.id);
  const v = p.vargas;
  expect(v).toMatchObject({
    status: 'ok',
    set: 'shodasavarga',
    rules: 'bphs',
    lagna: { status: 'ok' },
  });
  expect(v?.rows?.map((r) => r.varga)).toEqual(VARGA_NUMBERS);
  expect(Object.keys(v?.rows?.[0]?.grahas ?? {})).toEqual(GRAHA_NAMES.map((g) => g.toLowerCase()));
  expect(
    v?.rows?.map((r) => [
      `D${r.varga}`,
      p.labels.vargas?.[String(r.varga)],
      ...apiCells(r).map(cap),
    ]),
  ).toEqual(VARGAS);
  // The published rules, from the longitudes the payload holds (the Ascendant included): a check of the cells against the rules.
  const bodies = [
    ...p.grahas.map((g) => ({ name: g.body, lon: g.longitude, rashi: g.rashi })),
    { name: 'lagna', lon: p.lagna.longitude as number, rashi: p.lagna.rashi as string },
  ];
  for (const n of Object.keys(PUBLISHED).map(Number)) {
    const row = v?.rows?.find((r) => r.varga === n) as VargaRow;
    for (const b of bodies) {
      const s = SIGNS.indexOf(b.rashi) + 1;
      const d = b.lon - 30 * (s - 1);
      const got = b.name === 'lagna' ? row.lagna : row.grahas[b.name];
      expect(got, `D${n} ${b.name}, ${b.rashi} ${d.toFixed(4)}`).toBe(
        sign((PUBLISHED[n] as (s: number, d: number) => number)(s, d)),
      );
    }
  }
  // The Navamsa first: the Moon is in Tula and the Ascendant in Mithuna.
  const d9 = v?.rows?.find((r) => r.varga === 9) as VargaRow;
  expect([d9.grahas.moon, d9.lagna]).toEqual(['tula', 'mithuna']);

  // The page.
  await openVd(page, born.id);
  const b = blockOf(page, 'vargas');
  await expect(b.getByRole('heading', { name: HEADING.vargas })).toBeVisible();
  await expect(b).toContainText('Set: Shodasavarga; rules: bphs');
  const table = b.getByRole('table', {
    name: 'The rashi that each graha and the Ascendant fall in, for each division',
  });
  expect(await headOf(table)).toEqual(['Varga', 'Division', 'Ascendant', ...GRAHA_NAMES]);
  const cells = await rows(table);
  expect(cells).toEqual(VARGAS);
  for (const r of cells)
    for (const c of r.slice(2))
      expect(c, `${r[0]}: one sign name in a cell`).toMatch(/^[A-Z][a-z]+$/);
  await expect(b.getByRole('rowheader')).toHaveCount(16);
  await expect(b.getByRole('region', { name: HEADING.vargas })).toBeVisible();
  await expect(b.locator('svg, img, canvas')).toHaveCount(0);
  await expect(b.locator('p.note').filter({ hasText: 'Ascendant:' })).toHaveCount(0);
  // The section comes after the panchang and before the closing note, and the footer is the old one.
  const order = await panel(page)
    .locator('[data-section]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-section')));
  expect(order.slice(-2)).toEqual(['day', 'vargas']);
  await expect(panel(page)).toContainText(FOOTER);
});

test('the points tables (probe values: computed, not a published value): the eight columns of twelve counts and the seven added, with no row total, no grand total and no mark, in the API and on the page', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);
  await vd(diary, { ashtakavarga: true });

  const p = await payloadOf(diary, born.id);
  const a = p.ashtakavarga;
  expect(a).toMatchObject({ status: 'ok', table: 'pvr-form', hash: expect.any(String) });
  expect(a?.contributors).toEqual([
    'sun',
    'moon',
    'mars',
    'mercury',
    'jupiter',
    'venus',
    'saturn',
    'lagna',
  ]);
  expect(a?.bav?.map((x) => x.target)).toEqual([
    'sun',
    'moon',
    'mars',
    'mercury',
    'jupiter',
    'venus',
    'saturn',
  ]);
  for (const [j, x] of (a?.bav ?? []).entries())
    expect(x.points, x.target).toEqual(POINTS.map((r) => r[j + 1]));
  expect(a?.lagna?.points).toEqual(POINTS.map((r) => r[8]));
  expect(a?.sav).toEqual(POINTS.map((r) => r[9]));
  // The totals are fixed by the table, so the payload carries none: they are checked here, never shown.
  const columns = [...(a?.bav?.map((x) => x.points) ?? []), a?.lagna?.points ?? []];
  expect(columns.map(sum)).toEqual(TARGET_TOTALS);
  expect(sum(a?.sav ?? [])).toBe(337);
  expect(Object.keys(a ?? {})).toEqual([
    'status',
    'table',
    'hash',
    'contributors',
    'bav',
    'lagna',
    'sav',
  ]);
  expect(JSON.stringify(a)).not.toMatch(/total/i);

  await openVd(page, born.id);
  const b = blockOf(page, 'ashtakavarga');
  await expect(b.getByRole('heading', { name: HEADING.ashtakavarga })).toBeVisible();
  await expect(b).toContainText(`Pack: ${PACK}; table: pvr-form`);
  const table = b.getByRole('table', {
    name: 'Points in each rashi, for each graha and the Ascendant',
  });
  expect(await headOf(table)).toEqual([
    'Rashi',
    'Sun',
    'Moon',
    'Mars',
    'Mercury',
    'Jupiter',
    'Venus',
    'Saturn',
    'Ascendant',
    'Seven added',
  ]);
  const cells = await rows(table);
  expect(cells.map((r) => r.map((c, i) => (i === 0 ? c : Number(c))))).toEqual(POINTS);
  // The Ascendant's column is beside the seven and not added to them; the seven added of each rashi are the seven counts.
  for (const r of cells)
    expect(sum(r.slice(1, 8).map(Number)), `${r[0]}: seven added`).toBe(Number(r[9]));
  const totals = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => sum(cells.map((r) => Number(r[i]))));
  expect(totals).toEqual(TARGET_TOTALS);
  expect(sum(cells.map((r) => Number(r[9])))).toBe(337);
  // Nothing is added to the table below its twelve rows: no total row, no mark, no word.
  await expect(table.locator('tbody tr')).toHaveCount(12);
  await expect(table.locator('tfoot')).toHaveCount(0);
  await expect(b).not.toContainText(/total|337|bindu|rekha/i);
  await expect(b.getByRole('region', { name: HEADING.ashtakavarga })).toBeVisible();
  await expect(b.locator('svg, img, canvas')).toHaveCount(0);
});

test('the rule-held lines (probe values: computed, not a published value): the Mars house line with the pack and the source, no pattern name, no line and no count for a rule that does not hold, only the Searched line; the sets and the Saturn rule at a read-as-of date', async ({
  page,
  diary,
}) => {
  test.setTimeout(180_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);
  await vd(diary, { rule_held: true });

  const p = await payloadOf(diary, born.id);
  expect(p.rule_held).toMatchObject({
    status: 'ok',
    set: 'with-2',
    searched: SEARCHED,
    not_searched: [],
    held: [
      { rule: 'mars-with-2', kind: 'house-from', subject: 'mars', reference: 'lagna', house: 8 },
      { rule: 'mars-with-2', kind: 'house-from', subject: 'mars', reference: 'moon', house: 4 },
    ],
  });
  expect(p.labels.rule_held).toEqual({
    'mars-with-2': SOURCE_2,
    'seven-in-arc': 'PyJHora; read 2026-11-26',
    'saturn-moon-3': 'dashaflow, vedic-astrology-toolkit; read 2026-11-26',
  });

  await openVd(page, born.id);
  const b = blockOf(page, 'rule_held');
  await expect(b.getByRole('heading', { name: HEADING.rule_held })).toBeVisible();
  await expect(b).toContainText(`Pack: ${PACK}; set: with-2`);
  await expect(b).toContainText(`Searched: ${SEARCHED.join(', ')}`);
  // Two lines: Mars from the Ascendant and from the Moon, with the pack, the rule and the source note. The arc and the Saturn rule do
  // not hold: each is in the Searched line once and has no line, no "not held" and no count.
  expect(await linesOf(b)).toEqual(MARS_LINES('mars-with-2', SOURCE_2));
  const text = (await b.textContent()) ?? '';
  for (const id of ['seven-in-arc', 'saturn-moon-3'])
    expect(text.split(id).length - 1, `${id} appears once`).toBe(1);
  expect(text).not.toMatch(/not held|does not hold|did not hold|no rule|\b\d+ (rules?|lines?)\b/i);
  expect(text).not.toMatch(/All the grahas|Saturn,? /);
  await expect(b.locator('p.note').filter({ hasText: 'Not searched' })).toHaveCount(0);

  // The shortest set: the same two lines under the rule of the set, which cites two sources.
  await vd(diary, { rule_set: 'core' });
  await openVd(page, born.id);
  await expect(blockOf(page, 'rule_held')).toContainText(
    'Searched: mars-core, seven-in-arc, saturn-moon-3',
  );
  expect(await linesOf(blockOf(page, 'rule_held'))).toEqual(MARS_LINES('mars-core', SOURCE_2));

  // The widest set at the day on which Saturn is in Meena, house 8 from the Moon: a third line, the only one that reads a second instant.
  await vd(diary, { rule_set: 'wide' });
  const wide = await payloadOf(diary, born.id, SATURN_DAY);
  expect(wide.rule_held?.searched).toEqual(['mars-wide', 'seven-in-arc', 'saturn-moon-5']);
  expect(wide.rule_held?.held).toEqual([
    { rule: 'mars-wide', kind: 'house-from', subject: 'mars', reference: 'lagna', house: 8 },
    { rule: 'mars-wide', kind: 'house-from', subject: 'mars', reference: 'moon', house: 4 },
    {
      rule: 'saturn-moon-5',
      kind: 'house-from',
      subject: 'saturn',
      reference: 'moon',
      house: 8,
      as_of: expect.any(String),
    },
  ]);
  // Another day: Saturn is in Kumbha, house 7: the line is gone and nothing says so.
  const other = await payloadOf(diary, born.id, '2024-06-01');
  expect(other.rule_held?.held?.map((h) => h.rule)).toEqual(['mars-wide', 'mars-wide']);
  expect(other.rule_held?.searched).toEqual(wide.rule_held?.searched);
  await openVd(page, born.id, SATURN_DAY);
  const lines = await linesOf(blockOf(page, 'rule_held'));
  expect(lines).toHaveLength(3);
  expect(lines.slice(0, 2)).toEqual(
    MARS_LINES('mars-wide', 'vedic-astrology-toolkit; read 2026-11-26'),
  );
  expect(lines[2]).toMatch(
    /^Saturn, at \S+, is in house 8 from the Moon, counted by signs \(pack vedic-default@1\.0\.0, rule saturn-moon-5, source: vedic-astrology-toolkit; read 2026-11-26\)$/,
  );
  // The default set at the same day: Saturn is in house 8, which its rule (12, 1, 2) does not list: two lines.
  await vd(diary, { rule_set: null });
  await openVd(page, born.id, SATURN_DAY);
  expect(await linesOf(blockOf(page, 'rule_held'))).toHaveLength(2);
});

test('no place (probe values: computed, not a published value): the Ascendant column, the points and the Ascendant rule each say location_required in one plain sentence with the one fix link, while the nine grahas keep their divisions and the Moon rule its line', async ({
  page,
  diary,
}) => {
  test.setTimeout(150_000);
  await needSwiss(diary);
  const placed = await person(diary, 'Vera Probe', { birth: PROBE });
  const bare = await person(diary, 'Nora Noplace', { birth: NO_PLACE });
  await on(diary);
  await blocksOn(diary);

  // The API: the typed states, and the planets' cells equal those of the same birth with a place.
  const full = await payloadOf(diary, placed.id);
  const p = await payloadOf(diary, bare.id);
  expect(p.vargas?.lagna).toEqual({ status: 'unavailable', reason: 'location_required' });
  expect(p.vargas?.rows?.map((r) => r.lagna)).toEqual(new Array(16).fill(null));
  expect(p.vargas?.rows?.map((r) => r.grahas)).toEqual(full.vargas?.rows?.map((r) => r.grahas));
  expect(p.ashtakavarga).toEqual({ status: 'unavailable', reason: 'location_required' });
  expect(p.rule_held?.not_searched).toEqual([
    { rule: 'mars-with-2', reference: 'lagna', reason: 'location_required' },
  ]);
  expect(p.rule_held?.held).toEqual([
    { rule: 'mars-with-2', kind: 'house-from', subject: 'mars', reference: 'moon', house: 4 },
  ]);
  expect(p.rule_held?.searched).toEqual(SEARCHED);

  // The page: one sentence in each place, the single fix link in the Ascendant's own section.
  await openVd(page, bare.id);
  const v = blockOf(page, 'vargas');
  const table = v.getByRole('table');
  const cells = await rows(table);
  expect(cells.map((r) => r.filter((_, i) => i !== 2))).toEqual(
    VARGAS.map((r) => r.filter((_, i) => i !== 2)),
  );
  for (const r of cells) expect(r[2], `${r[0]}: the Ascendant column`).toBe('-');
  await expect(v.locator('p.note')).toHaveCount(2);
  await expect(v.locator('p.note').filter({ hasText: `Ascendant: ${NEEDS_PLACE}` })).toHaveCount(1);
  const a = blockOf(page, 'ashtakavarga');
  await expect(a.getByRole('heading', { name: HEADING.ashtakavarga })).toBeVisible();
  await expect(a.locator('p.note')).toHaveText([NEEDS_PLACE]);
  await expect(a.getByRole('table')).toHaveCount(0);
  const r = blockOf(page, 'rule_held');
  await expect(r).toContainText(`Searched: ${SEARCHED.join(', ')}`);
  expect(await linesOf(r)).toEqual([MARS_LINES('mars-with-2', SOURCE_2)[1]]);
  await expect(r.locator('p.note').filter({ hasText: 'Not searched' })).toHaveText([
    `Not searched: rule mars-with-2, the Ascendant. ${NEEDS_PLACE}`,
  ]);
  for (const k of BLOCKS) await expect(blockOf(page, k).getByRole('link')).toHaveCount(0);
  await expect(panel(page).getByRole('link', { name: FIX })).toHaveCount(1);
  // The same sentences are the whole of what is said: no number of a house, no points, no sign for the Ascendant.
  await expect(a).not.toContainText(/Mesha|Seven added|\d/);
  await expect(panel(page)).toContainText(FOOTER);
});

test('the save checks: an unknown id is refused with a fixed sentence that echoes nothing, at the key it came with, and a refused save changes nothing; clearing the keys returns the chart byte for byte (probe values: computed, not a published value)', async ({
  diary,
}) => {
  test.setTimeout(120_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);
  const base = await snapshot(diary, born.id);
  await blocksOn(diary);
  const before = JSON.stringify(await vdSettings(diary));

  const refused = async (body: Record<string, unknown>, code: string, pointer: string) => {
    const res = await patchRaw(diary, body);
    expect(res.status(), JSON.stringify(body)).toBe(422);
    const text = await res.text();
    expect(text, JSON.stringify(body)).toContain(code);
    expect(text, JSON.stringify(body)).toContain(pointer);
    expect(text, 'echoes nothing the client sent').not.toContain('no-such');
  };
  await refused({ varga_set: 'no-such-set' }, 'CHART_VARGA_SET_UNKNOWN', '/vedic/varga_set');
  await refused(
    { varga_rules: 'no-such-table' },
    'CHART_VARGA_RULES_UNKNOWN',
    '/vedic/varga_rules',
  );
  await refused(
    { ashtakavarga_table: 'no-such-table' },
    'OPTION_INVALID',
    '/vedic/ashtakavarga_table',
  );
  await refused({ rule_set: 'no-such-set' }, 'OPTION_INVALID', '/vedic/rule_set');
  // A value of the wrong type, an empty id and a spaced one are not ids at all.
  for (const body of [{ vargas: 'yes' }, { varga_set: '' }, { rule_set: 'with 2' }])
    expect((await patchRaw(diary, body)).status(), JSON.stringify(body)).toBe(422);
  expect(JSON.stringify(await vdSettings(diary)), 'nothing was saved').toBe(before);

  // The ids the pack lists are accepted; clearing every key gives the first chart back.
  await vd(diary, {
    varga_set: 'saptavarga',
    varga_rules: 'd2-parivritti',
    ashtakavarga_table: 'libraries-form',
    rule_set: 'wide',
  });
  const p = await payloadOf(diary, born.id);
  expect(p.vargas?.rows?.map((r) => r.varga)).toEqual([1, 2, 3, 7, 9, 12, 30]);
  expect(p.options).toMatchObject({
    varga_set: 'saptavarga',
    varga_rules: 'd2-parivritti',
    ashtakavarga_table: 'libraries-form',
    rule_set: 'wide',
  });
  await clearBlocks(diary);
  await expectBase(diary, born.id, base);
});

test('no name of a pattern, no strength, verdict or remedy word, no total and no mark: the tab, the Settings group (each choice made), the payload and the stored text of every language (probe values: computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);
  await blocksOn(diary);

  await openVd(page, born.id);
  for (const k of BLOCKS) await expect(blockOf(page, k)).toBeVisible();
  const tab = await tabText(page);
  expect(tab, 'the tab, as text').toContain('Navamsa');
  expect(tab).not.toMatch(PATTERN_NAMES);
  expect(tab).not.toMatch(REFUSED);
  for (const k of BLOCKS)
    expect(((await blockOf(page, k).textContent()) ?? '').length, k).toBeGreaterThan(100);
  expect((await section(page).textContent()) ?? '').not.toMatch(PATTERN_NAMES);

  // The Settings group: the words of the product are held to the whole list; what a pack supplies (an option's name and the source note
  // that the hint shows for the one chosen) to the judgement words and the tradition's names.
  await openForm(page);
  const words = await groupText(page);
  expect(words, 'the Settings group, as text').toContain('Divisional charts');
  expect(words).not.toMatch(PATTERN_NAMES);
  expect(words).not.toMatch(REFUSED);
  for (const k of Object.keys(SELECT)) {
    const labels = await choice(page, k).locator('option').allTextContents();
    expect(labels.length, k).toBeGreaterThan(2);
    for (const o of labels) {
      expect(o, `${k}: an option label`).not.toMatch(JUDGEMENT);
      expect(o, `${k}: an option label`).not.toMatch(PATTERN_NAMES);
    }
    const values = await choice(page, k)
      .locator('option')
      .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
    for (const v of values) {
      await choice(page, k).selectOption(v);
      const shown = await groupText(page);
      expect(shown, `${k} = ${v}`).not.toMatch(JUDGEMENT);
      expect(shown, `${k} = ${v}`).not.toMatch(PATTERN_NAMES);
    }
  }

  // The payload and the stored texts (the chart is read with every block on, and again with the widest rules).
  await vd(diary, { rule_set: 'wide' });
  for (const asOf of [AS_OF, SATURN_DAY]) {
    const r = await apiVd(diary, born.id, asOf);
    const json = JSON.stringify(r?.payload);
    expect(json).not.toMatch(PATTERN_NAMES);
    expect(json).not.toMatch(JUDGEMENT);
    const texts = Object.entries(r?.rendered_text ?? {});
    expect(texts.map(([l]) => l).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    for (const [lang, t] of texts) {
      expect(t, lang).not.toMatch(PATTERN_NAMES);
      expect(t, lang).not.toMatch(lang === 'en' ? REFUSED : ZH_REFUSED);
      for (const k of BLOCKS) expect(t.length, `${lang}: ${k}`).toBeGreaterThan(1000);
    }
    expect((r?.rendered_text?.en ?? '').trimEnd().endsWith(FOOTER)).toBe(true);
  }
});

test('copy as text (probe values: computed, not a published value): the clipboard holds the server text with the three sections and the footer and no [phone], under the default profile and under pseudonymize with birth data kept; the Ascendant parts are left out in words without the places; strip is refused', async ({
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
  await blocksOn(diary);
  const exports = async () => (await detail(diary, born.id)).left_system.exports.length;
  const copyRaw = () =>
    diary.raw('POST', `/api/entities/${born.id}/charts/copy`, {
      provider_id: 'vedic',
      language: 'en',
    });
  const D9 = (lagna: string) =>
    `| D9 | Navamsa | ${lagna} | Makara | Tula | Kumbha | Kanya | Dhanu | Meena | Vrischika | Karka | Makara |`;
  const LINE = MARS_LINES('mars-with-2', SOURCE_2).map((l) => `- ${l}`);
  /** What every copy that may leave carries: the three sections in order, the Moon line, no [phone], the old footer last. */
  const common = (copied: string) => {
    for (const b of BLOCKS) expect(copied, MD_HEADING[b]).toContain(MD_HEADING[b]);
    expect(copied).toContain('Set Shodasavarga, rules bphs');
    expect(copied).toContain(
      '| Varga | Division | Lagna | Sun | Moon | Mars | Mercury | Jupiter | Venus | Saturn | Rahu | Ketu |',
    );
    expect(copied).toContain('| D2 | Hora | ');
    expect(copied).toContain(`### Rule held (pack ${PACK}, set with-2)`);
    expect(copied).toContain(`Searched: ${SEARCHED.join(', ')}`);
    expect(copied).toContain(LINE[1]);
    expect(copied).not.toContain('[phone]');
    expect(copied).not.toMatch(PATTERN_NAMES);
    expect(copied).not.toMatch(REFUSED);
    const at = BLOCKS.map((b) => copied.indexOf(MD_HEADING[b]));
    expect(at, 'the sections are in the order of the payload').toEqual(
      [...at].sort((x, y) => x - y),
    );
    expect(copied.indexOf('| Tithi |'), 'after the panchang').toBeLessThan(at[0] as number);
    expect(copied.trimEnd().endsWith(FOOTER)).toBe(true);
  };
  const withPlace = (copied: string) => {
    common(copied);
    expect(copied).toContain(D9('Mithuna'));
    expect(copied).toContain(`### Ashtakavarga (pack ${PACK}, table pvr-form)`);
    expect(copied).toContain(
      '| Rashi | Sun | Moon | Mars | Mercury | Jupiter | Venus | Saturn | Lagna | Seven added |',
    );
    expect(copied).toContain('| Mesha | 3 | 6 | 3 | 4 | 6 | 7 | 5 | 4 | 34 |');
    expect(copied).toContain('| Meena | 2 | 5 | 3 | 3 | 3 | 4 | 1 | 5 | 21 |');
    expect(copied).toContain(LINE[0]);
    expect(copied).not.toContain(NOT_SHOWN);
  };

  // The default profile (no redaction): the clipboard is the server's text.
  await openVd(page, born.id);
  const served = (await apiVd(diary, born.id, null))?.rendered_text?.en;
  const plain = await copyText(page);
  expect(plain).toBe(served);
  withPlace(plain);
  expect(await exports()).toBe(1);
  expect((await detail(diary, born.id)).left_system.exports[0]).toMatchObject({
    chart_ref: { kind: 'entity_chart', providers: ['vedic'] },
  });

  // pseudonymize with the birth data and the places kept: no row of numbers reads as a telephone number (each point in a cell of its own).
  await redaction(diary, 'pseudonymize', true);
  await openVd(page, born.id);
  withPlace(await copyText(page));
  expect(await exports()).toBe(2);

  // pseudonymize with the places NOT kept: the place gate. The Ascendant column, the points and the Ascendant rule are left out, in
  // words, and the planets' divisions and the Moon line stay.
  await redaction(diary, 'pseudonymize', false);
  await openVd(page, born.id);
  const noPlace = await copyText(page);
  common(noPlace);
  expect(noPlace).toContain(D9('-'));
  expect(noPlace).toContain(`- Lagna: ${NOT_SHOWN}`);
  expect(noPlace).toContain(`### Ashtakavarga\n\n- ${NOT_SHOWN}`);
  expect(noPlace).toContain(`- Not searched: rule mars-with-2, the Ascendant: ${NOT_SHOWN}`);
  expect(noPlace).not.toContain('| Mesha | 3 | 6 |');
  expect(noPlace).not.toContain('Mars is in house 8 from the Ascendant');
  expect(
    noPlace.split(NOT_SHOWN).length - 1,
    'lagna, houses, weekday, day and the three blocks',
  ).toBe(7);
  expect(await exports()).toBe(3);
  // The page itself is the owner's: it still shows the place parts.
  await expect(blockOf(page, 'ashtakavarga').getByRole('table')).toBeVisible();

  // strip: the page offers the copy (it does not know the profile), the server refuses and says so; nothing is recorded.
  await diary.updateSettings({ redaction_defaults: { clipboard: 'strip', file: 'strip' } });
  const refused = await copyRaw();
  expect(refused.ok()).toBe(false);
  const body = await refused.text();
  expect(body).toContain('CHARTS_WITHHELD');
  for (const secret of ['Navamsa', 'Seven added', 'mars-with-2', 'Purva Phalguni'])
    expect(body).not.toContain(secret);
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
  expect(await exports()).toBe(3);
});

test('keyboard only (probe values: computed, not a published value): Space on the three switches and each select by its keys, Save by Enter; the form and the three sections pass axe in light and dark', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);

  await openForm(page);
  await sw(page, 'vargas').focus();
  await page.keyboard.press('Space');
  await expect(sw(page, 'vargas')).toBeChecked();
  for (const [s, typed, value] of [
    ['varga_set', 'Dash', 'dashavarga'],
    ['varga_rules', 'Shash', 'd60-from-aries'],
  ] as const) {
    await page.keyboard.press('Tab');
    await expect(choice(page, s)).toBeFocused();
    await page.keyboard.type(typed);
    await expect(choice(page, s)).toHaveValue(value);
  }
  await page.keyboard.press('Tab');
  await expect(sw(page, 'ashtakavarga')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(sw(page, 'ashtakavarga')).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(choice(page, 'ashtakavarga_table')).toBeFocused();
  await page.keyboard.type('Houses that give a point: the form of');
  await expect(choice(page, 'ashtakavarga_table')).toHaveValue('libraries-form');
  await page.keyboard.press('Tab');
  await expect(sw(page, 'rule_held')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(sw(page, 'rule_held')).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(choice(page, 'rule_set')).toBeFocused();
  await page.keyboard.type('Mars 4');
  await expect(choice(page, 'rule_set')).toHaveValue('core');
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Settings group, ${scheme}`).toEqual([]);
  }
  await save(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(SAVED)).toBeVisible();
  expect(await vdSettings(diary)).toMatchObject({
    enabled: true,
    vargas: true,
    varga_set: 'dashavarga',
    varga_rules: 'd60-from-aries',
    ashtakavarga: true,
    ashtakavarga_table: 'libraries-form',
    rule_held: true,
    rule_set: 'core',
  });
  await page.emulateMedia({ colorScheme: 'light' });

  // Switching a block off by keys (on a form opened again: a form sends the keys of a block that was on when it opened): the focus
  // stays on the switch, its select goes, and Save sends null.
  await page.reload();
  await expect(sw(page, 'rule_held')).toBeChecked();
  await sw(page, 'rule_held').focus();
  await page.keyboard.press('Space');
  await expect(sw(page, 'rule_held')).not.toBeChecked();
  await expect(sw(page, 'rule_held')).toBeFocused();
  await expect(choice(page, 'rule_set')).toHaveCount(0);
  await save(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(SAVED)).toBeVisible();
  const after = await vdSettings(diary);
  expect(after).not.toHaveProperty('rule_held');
  expect(after).not.toHaveProperty('rule_set');
  expect(after.vargas).toBe(true);

  // The sections: two tables inside labelled regions, the lines in a list; axe in both schemes.
  await vd(diary, { rule_held: true });
  await openVd(page, born.id);
  for (const k of BLOCKS) await expect(blockOf(page, k)).toBeVisible();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page);
    expect(await serious(page), `Vedic tab with the three sections, ${scheme}`).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the Settings group and the three sections (probe values: computed, not a published value) do not scroll sideways: each wide table scrolls inside its own labelled region, which the keyboard reaches; axe in light and dark', async ({
    page,
    diary,
  }) => {
    test.setTimeout(180_000);
    await needSwiss(diary);
    const born = await person(diary, 'Vera Probe', { birth: PROBE });
    await on(diary);
    await blocksOn(diary);

    await openForm(page);
    for (const k of Object.keys(SELECT)) await expect(choice(page, k)).toBeVisible();
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Settings group on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'Settings group on a phone, dark').toEqual([]);
    await page.emulateMedia({ colorScheme: 'light' });

    await openVd(page, born.id);
    for (const k of BLOCKS) await expect(blockOf(page, k)).toBeVisible();
    expect(await fitsWidth(page)).toBe(true);
    // The divisional table has twelve columns: it overflows its region, which is then a tab stop with a name, and arrows scroll it.
    const region = blockOf(page, 'vargas').getByRole('region', { name: HEADING.vargas });
    expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await expect(region).toHaveAttribute('tabindex', '0');
    await region.focus();
    await expect(region).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    // The points table: a tab stop whenever it overflows.
    const points = blockOf(page, 'ashtakavarga').getByRole('region', {
      name: HEADING.ashtakavarga,
    });
    await expect(points).toBeVisible();
    expect(
      await points.evaluate((el) =>
        el.scrollWidth > el.clientWidth ? el.getAttribute('tabindex') === '0' : true,
      ),
    ).toBe(true);
    // The lines wrap inside the screen.
    expect(
      await blockOf(page, 'rule_held')
        .locator('li, p')
        .evaluateAll((els) =>
          els.every((e) => e.getBoundingClientRect().right <= window.innerWidth),
        ),
    ).toBe(true);
    expect(await fitsWidth(page)).toBe(true);
    await animationsDone(page);
    expect(await serious(page), 'Vedic tab with the three sections on a phone').toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    await animationsDone(page);
    expect(await serious(page), 'Vedic tab with the three sections on a phone, dark').toEqual([]);
  });
});

test('the composer lists {{vedic.vargas}}, {{vedic.ashtakavarga}} and {{vedic.rule_held}} as a calculation only while their block is on; off, the reason block_off is said in words that name the Vedic settings (probe values: computed, not a published value)', async ({
  page,
  diary,
}) => {
  test.setTimeout(240_000);
  await needSwiss(diary);
  const born = await person(diary, 'Vera Probe', { birth: PROBE });
  await on(diary);
  await diary.send('POST', '/api/prompts/personal/blocks', {
    category: 'context',
    title: { en: 'My vedic blocks' },
    body: { en: '{{vedic.vargas}}\n{{vedic.ashtakavarga}}\n{{vedic.rule_held}}' },
  });
  const { reading } = await diary.createReading(
    readingBody({ querent: { type: 'entity', id: born.id } }),
  );
  const DESC: Record<Block, RegExp> = {
    vargas: /The divisional charts: the rashi of each graha and the Ascendant in each division/,
    ashtakavarga: /The points in each rashi for each graha and the Ascendant, and the seven added/,
    rule_held: /The placements that a rule of the pack asks about and that hold/,
  };
  const OFF = 'Left out: this block is switched off in Settings, Charts, Vedic.';
  /** The composer is read after each change of the settings (the page reads them when it opens), with the block added from the pool. */
  async function open() {
    await openApp(page, `/readings/${reading.id}/export`);
    await page
      .getByRole('region', { name: 'Blocks', exact: true })
      .getByRole('button', { name: 'Add “My vedic blocks” to the template' })
      .click();
    const vars = page.getByRole('region', { name: 'Variables' });
    const li = (k: Block) =>
      vars.locator('li').filter({ has: page.getByText(`vedic.${k}`, { exact: true }) });
    for (const k of BLOCKS) await expect(li(k)).toBeVisible();
    return { li, preview: page.getByRole('region', { name: 'Preview' }).locator('pre') };
  }

  // All three off: each is left out, in words that say Vedic, with no description.
  let c = await open();
  for (const k of BLOCKS) {
    await expect(c.li(k)).toContainText(OFF);
    await expect(c.li(k)).not.toContainText('Western');
    await expect(c.li(k)).not.toContainText('(needs the querent’s birth data)');
    await expect(c.li(k)).not.toContainText(DESC[k]);
  }
  await expect(c.preview).not.toContainText('Navamsa');

  // One on: only its row is described.
  await vd(diary, { ashtakavarga: true });
  c = await open();
  await expect(c.li('ashtakavarga')).toContainText(DESC.ashtakavarga);
  await expect(c.li('ashtakavarga')).toContainText('(needs the querent’s birth data)');
  await expect(c.li('ashtakavarga')).not.toContainText('Left out');
  for (const k of ['vargas', 'rule_held'] as const) await expect(c.li(k)).toContainText(OFF);
  await expect(c.preview).toContainText('| Mesha | 3 | 6 | 3 | 4 | 6 | 7 | 5 | 4 | 34 |');
  await expect(c.preview).not.toContainText('Navamsa');

  // All three on: each is described and the preview holds the three sections.
  await blocksOn(diary);
  c = await open();
  for (const k of BLOCKS) {
    await expect(c.li(k)).toContainText(DESC[k]);
    await expect(c.li(k)).not.toContainText('Left out');
  }
  await expect(c.preview).toContainText(
    '| D9 | Navamsa | Mithuna | Makara | Tula | Kumbha | Kanya | Dhanu | Meena | Vrischika | Karka | Makara |',
  );
  await expect(c.preview).toContainText(MARS_LINES('mars-with-2', SOURCE_2)[0] as string);

  // Cleared: back to left out.
  await clearBlocks(diary);
  c = await open();
  for (const k of BLOCKS) await expect(c.li(k)).toContainText(OFF);
  await expect(c.preview).not.toContainText('Navamsa');
});
