// MM.3c gematria vectors, pinned on the real path: the real built-in pack through the server's pack loader, through `chartsAsOf` and the
// API (the Hebrew spelling typed with its points and read back unpointed). No mock and no clock read: the chart reads the spelling only.
// Labels in the test names (status 8.7): `published` is a total printed in a public-domain book (the 1906 Jewish Encyclopedia gives 318 for
// אליעזר); every other value is `computed, not a published value`: hand-worked here, the steps in the comment of its row, and equal to the
// status file's independent run. The totals that the status file takes from pages (Chabad, Sefaria, JVL) are NOT run here (contract 5.9).
// The ciphers of the built-in school, in the order of its payload: standard (1 to 9, 10 to 90, 100 to 400; a final form is its base letter),
// with final letters (ך 500, ם 600, ן 700, ף 800, ץ 900), ordinal (the place of the letter, 1 to 22), small (the standard value with its
// zeros removed, letter by letter) and Atbash (the alphabet reversed, then read with the standard values; the substituted word is never shown).
import type { EntityCharts, EntityDetail, EntityView, GematriaPayload } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import type { ChartSource } from './chart-options.js';
import { chartsAsOf, noonOf } from './charts.js';

let s: TestServer;
let c: TestClient;
const TZ = 'UTC';
const WHEN = { at: noonOf('2026-11-26', TZ), tz: TZ };
const FOOTER = 'Computed by gematria v1. This is a calculation, not an interpretation.';

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { gematria: { enabled: true } }));
}, 60_000);
afterAll(() => s.close());

const compute = async (hebrew: string, gematria: Record<string, unknown> = {}) => {
  const source: ChartSource = {
    tz: TZ,
    late_zi_next_day: false,
    ui_locale: 'en',
    charts: { gematria: { enabled: true, ...gematria } } as ChartSource['charts'],
  };
  const e = (
    await chartsAsOf(
      s.ctx,
      source,
      { birth: null, gender: null, type: 'person', property: null, spellings: { hebrew } },
      WHEN,
      { force: true },
    )
  ).find((x) => x.state.provider_id === 'gematria');
  return {
    state: e?.state,
    snapshot: e?.snapshot,
    p: e?.snapshot?.payload as unknown as GematriaPayload,
  };
};
const values = (p: GematriaPayload) => Object.values(p.values);
/** שלום typed with a shin dot (U+05C1), a qamats (U+05B8) and a holam (U+05B9): the points are removed at save. */
const POINTED = '\u05E9\u05C1\u05B8\u05DC\u05D5\u05B9\u05DD';
/** The presentation form of a shin with its dot (U+FB2A) followed by לום: read as the letter and its mark, then the mark is removed. */
const SHIN_FORM = '\uFB2A\u05DC\u05D5\u05DD';

describe('the five ciphers of the built-in school (status 8.7)', () => {
  // [word, standard, with final letters, ordinal, small, Atbash]
  const ROWS: [string, number, number, number, number, number][] = [
    // ש300 ל30 ו6 ם40 = 376; ם is 600: 936; places 21 12 6 13 = 52; small 3 3 6 4 = 16; Atbash ש>ב2 ל>כ20 ו>פ80 ם>י10 = 112
    ['שלום', 376, 936, 52, 16, 112],
    // ת400 ו6 ר200 ה5 = 611; places 22 6 20 5 = 53; small 4 6 2 5 = 17; Atbash ת>א1 ו>פ80 ר>ג3 ה>צ90 = 174
    ['תורה', 611, 611, 53, 17, 174],
    // ח8 י10 = 18; places 8 10; small 8 1 = 9; Atbash ח>ס60 י>מ40 = 100
    ['חי', 18, 18, 18, 9, 100],
    // י10 ה5 ו6 ה5 = 26; places 10 5 6 5 = 26; small 1 5 6 5 = 17; Atbash י>מ40 ה>צ90 ו>פ80 ה>צ90 = 300
    ['יהוה', 26, 26, 26, 17, 300],
    // א1 ד4 ם40 = 45; ם is 600: 605; places 1 4 13 = 18; small 1 4 4 = 9; Atbash א>ת400 ד>ק100 ם>י10 = 510
    ['אדם', 45, 605, 18, 9, 510],
    // א1 מ40 ן50 = 91; ן is 700: 741; places 1 13 14 = 28; small 1 4 5 = 10; Atbash א>ת400 מ>י10 ן>ט9 = 419
    ['אמן', 91, 741, 28, 10, 419],
    // מ40 ש300 ה5 = 345; places 13 21 5 = 39; small 4 3 5 = 12; Atbash מ>י10 ש>ב2 ה>צ90 = 102
    ['משה', 345, 345, 39, 12, 102],
    // ח8 ס60 ד4 = 72; places 8 15 4 = 27; small 8 6 4 = 18; Atbash ח>ס60 ס>ח8 ד>ק100 = 168
    ['חסד', 72, 72, 27, 18, 168],
    // ג3 ב2 ו6 ר200 ה5 = 216; places 3 2 6 20 5 = 36; small 3 2 6 2 5 = 18; Atbash ג>ר200 ב>ש300 ו>פ80 ר>ג3 ה>צ90 = 673
    ['גבורה', 216, 216, 36, 18, 673],
    // ד4 ו6 ד4 = 14 in the three ciphers that read it so; Atbash ד>ק100 ו>פ80 ד>ק100 = 280
    ['דוד', 14, 14, 14, 14, 280],
    // א1 ל30 י10 ע70 ז7 ר200 = 318; places 1 12 10 16 7 20 = 66; small 1 3 1 7 7 2 = 21; Atbash א>ת400 ל>כ20 י>מ40 ע>ז7 ז>ע70 ר>ג3 = 540
    ['אליעזר', 318, 318, 66, 21, 540],
    // ב2 ב2 ל30 = 34; places 2 2 12 = 16; small 2 2 3 = 7; Atbash ב>ש300 ב>ש300 ל>כ20 = 620
    ['בבל', 34, 34, 16, 7, 620],
    // א1 ב2 = 3; Atbash א>ת400 ב>ש300 = 700
    ['אב', 3, 3, 3, 3, 700],
  ];
  it.each(ROWS)(
    'computed, not a published value: %s is %i, %i, %i, %i and %i in the five ciphers',
    async (word, ...want) => {
      const { p, state } = await compute(word);
      expect(state).toMatchObject({ status: 'ok', code: null });
      expect(values(p)).toEqual(want);
      expect(Object.keys(p.values)).toEqual([
        'standard',
        'with-finals',
        'ordinal',
        'small',
        'atbash',
      ]);
    },
  );

  it('published: the 1906 Jewish Encyclopedia gives אליעזר (Eliezer, Genesis 14:14) the value 318', async () => {
    expect((await compute('אליעזר')).p.values.standard).toBe(318);
  });

  it('a final form counts as typed, in the middle of a word too: the form, not the position, decides (computed, not a published value)', async () => {
    // א1 ם40 א1 = 42 in the standard cipher; with final letters ם is 600: 602; places 1 13 1 = 15; small 1 4 1 = 6; Atbash א>ת400 ם>י10 א>ת400 = 810
    expect(values((await compute('אםא')).p)).toEqual([42, 602, 15, 6, 810]);
    // the same word with the plain letter at its end: מ40, not ם600
    expect(values((await compute('אמ')).p)).toEqual([41, 41, 14, 5, 410]);
  });

  it('words are added, and a space carries no value: דוד משה is 14 + 345 (computed, not a published value)', async () => {
    // standard 14 + 345 = 359; with finals the same; places 14 + 39 = 53; small 14 + 12 = 26; Atbash 280 + 102 = 382
    expect(values((await compute('דוד משה')).p)).toEqual([359, 359, 53, 26, 382]);
    expect(values((await compute('משה דוד')).p)).toEqual([359, 359, 53, 26, 382]);
  });

  it('Atbash is an involution without a fixed point, so the value of the substituted word is read, never the word itself: no payload key holds a letter', async () => {
    const { p, snapshot } = await compute('בבל');
    expect(p.values.atbash).toBe(620);
    expect(JSON.stringify(snapshot)).not.toMatch(/[א-ת]/);
  });
});

describe('through the API: the Hebrew spelling is typed with its points and read back without them', () => {
  let id = '';
  const read = async () =>
    (await c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts?as_of=2026-11-26`))).charts.find(
      (x) => x.provider_id === 'gematria',
    );
  const payload = (x: Awaited<ReturnType<typeof read>>) =>
    (x?.payload ?? {}) as unknown as GematriaPayload;

  beforeAll(async () => {
    // the points (a shin dot, a qamats, a holam) are removed at save: the stored spelling holds the letters only
    id = (
      await c.ok<EntityView>(
        c.post('/api/entities', {
          type: 'person',
          name: 'Zed Quill',
          spellings: { hebrew: POINTED },
        }),
        201,
      )
    ).id;
  });

  it('the stored spelling is שלום, and the chart is the one of the unpointed word (376 and 936)', async () => {
    const e = (await c.ok<EntityDetail>(c.get(`/api/entities/${id}`))).entity;
    expect(e.spellings).toEqual({ hebrew: 'שלום' });
    const x = await read();
    expect(x).toMatchObject({ status: 'ok', code: null, reason: null, provider_version: '1' });
    expect(values(payload(x))).toEqual([376, 936, 52, 16, 112]);
    expect(x?.rendered_text?.en?.endsWith(FOOTER)).toBe(true);
  });

  it('the presentation form of a shin with its dot (U+FB2A) is read as the letter and its mark: the same chart', async () => {
    await c.ok(c.patch(`/api/entities/${id}`, { spellings: { hebrew: SHIN_FORM } }));
    expect((await c.ok<EntityDetail>(c.get(`/api/entities/${id}`))).entity.spellings).toEqual({
      hebrew: 'שלום',
    });
    expect(values(payload(await read()))).toEqual([376, 936, 52, 16, 112]);
  });

  it('a PATCH of the spelling changes the chart and its hash; a PATCH of the name changes neither; null clears it', async () => {
    const a = await read();
    await c.ok(c.patch(`/api/entities/${id}`, { name: 'שלום עליכם' }));
    const renamed = await read();
    expect(renamed?.input_hash).toBe(a?.input_hash);
    expect(renamed?.payload).toEqual(a?.payload);

    await c.ok(c.patch(`/api/entities/${id}`, { spellings: { hebrew: 'חי' } }));
    const b = await read();
    expect(b?.input_hash).not.toBe(a?.input_hash);
    expect(values(payload(b))).toEqual([18, 18, 18, 9, 100]);

    // the same spelling typed again is the same chart (a hash of the letters, equal for equal text)
    await c.ok(c.patch(`/api/entities/${id}`, { spellings: { hebrew: 'שלום' } }));
    const again = await read();
    expect(again?.input_hash).toBe(a?.input_hash);
    expect(again?.payload).toEqual(a?.payload);

    await c.ok(c.patch(`/api/entities/${id}`, { spellings: null }));
    expect(await read()).toMatchObject({ status: 'not_computable', code: 'SPELLING_REQUIRED' });
  });

  it('a Latin spelling beside the Hebrew one changes nothing here (this chart reads the Hebrew one only)', async () => {
    await c.ok(c.patch(`/api/entities/${id}`, { spellings: { hebrew: 'שלום' } }));
    const a = await read();
    await c.ok(c.patch(`/api/entities/${id}`, { spellings: { hebrew: 'שלום', latin: 'Shalom' } }));
    const b = await read();
    expect(b?.input_hash).toBe(a?.input_hash);
    expect(b?.payload).toEqual(a?.payload);
  });

  it('is deterministic, and the payload keys are the SPEC 12.16 keys in order', async () => {
    const one = await compute('שלום');
    const two = await compute('שלום');
    expect(two.snapshot?.payload).toEqual(one.snapshot?.payload);
    expect(two.snapshot?.rendered_text).toEqual(one.snapshot?.rendered_text);
    expect(two.snapshot?.input_hash).toBe(one.snapshot?.input_hash);
    expect(Object.keys(one.p)).toEqual(['values', 'library', 'options', 'pack', 'labels']);
    expect(one.p.options).toEqual({ school: 'default' });
    expect(one.p.pack).toMatchObject({ pack: 'gematria-default@1.0.0', school: 'default' });
    expect(one.p.labels.school.en).toBe('Common');
    expect((await compute('חי')).snapshot?.input_hash).not.toBe(one.snapshot?.input_hash);
  });
});
