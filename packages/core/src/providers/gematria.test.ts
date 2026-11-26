// The gematria provider (SPEC §12.16, MM.3c): the payload of a spelling in Hebrew letters, the typed state without one, the school and the
// options, the cache key (a hash of the letters, never their text), the render in three languages, determinism. Labels in the test names:
// `published` is a standard total printed in the 1906 Jewish Encyclopedia or quoted in an article or a source sheet; `computed, not a
// published value` is every other vector (the values of the other ciphers), worked on two paths in `gematria-kernel.test.ts`.
import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../domain/common.js';
import { stripPhones } from '../redaction/patterns.js';
import { ChartError } from './chart.js';
import {
  GEMATRIA,
  type GematriaPayload,
  gematriaData,
  gematriaFacts,
  gematriaKeyParts,
  resolveGematriaOptions,
} from './gematria.js';
import {
  GEMATRIA_VARIABLE_KEYS,
  gematriaVariables,
  renderGematriaBody,
} from './gematria-render.js';
import { gematriaFiles } from './gematria-test-util.js';
import { type ProviderInput, type ProviderOptions, providerFooter } from './types.js';

const PACK = gematriaFiles();
/** The `tables` of a data file of a pack that was cloned for a test. */
const tablesOf = (f: Record<string, Record<string, unknown>>, name: string) => {
  const t = f[`${name}.yaml`]?.tables;
  if (!t) throw new Error(`no ${name}`);
  return t as Record<string, Record<string, unknown>>;
};
const opts = (extra: ProviderOptions = {}): ProviderOptions => ({
  chart_data: PACK,
  chart_pack: 'gematria-default@1.0.0',
  ...extra,
});
const entity = (hebrew?: string, over: Partial<ProviderInput> = {}): ProviderInput => ({
  occurred_at: '2026-11-26T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  entity_type: 'person',
  ...(hebrew !== undefined && { spelling: { hebrew } }),
  ...over,
});
const failure = (fn: () => unknown): ChartError => {
  try {
    fn();
  } catch (e) {
    if (e instanceof ChartError) return e;
    throw e;
  }
  throw new Error('did not throw');
};
const facts = (hebrew?: string, o: ProviderOptions = {}) => gematriaFacts(entity(hebrew), opts(o));
const HEBREW = /[֐-׿יִ-ﭏ]/;

describe('a spelling in Hebrew letters', () => {
  it('שלום gives 376, 936, 52, 16 and 112 in the five ciphers, in the order of the pack [computed, not a published value]', () => {
    // standard: shin 300 + lamed 30 + vav 6 + mem 40 = 376; with finals the final mem is 600: 936; ordinal 21 + 12 + 6 + 13 = 52
    // small 3 + 3 + 6 + 4 = 16; Atbash: shin to bet 2, lamed to kaf 20, vav to pe 80, mem to yod 10 = 112
    const p = facts('שלום');
    expect(p.values).toEqual({
      standard: 376,
      'with-finals': 936,
      ordinal: 52,
      small: 16,
      atbash: 112,
    });
    expect(Object.keys(p.values)).toEqual([
      'standard',
      'with-finals',
      'ordinal',
      'small',
      'atbash',
    ]);
  });
  it('the standard values of the published totals: Eliezer 318, Torah 611, chai 18, the Name 26, Adam 45, hesed 72 [published]', () => {
    for (const [w, n] of [
      ['אליעזר', 318],
      ['תורה', 611],
      ['חי', 18],
      ['יהוה', 26],
      ['אדם', 45],
      ['חסד', 72],
    ] as const)
      expect(facts(w).values.standard, w).toBe(n);
  });
  it('a spelling typed with points gives the same values as the one without [computed, not a published value]', () => {
    expect(facts('שָׁלוֹם')).toEqual(facts('שלום'));
    expect(facts('‏שלום‎')).toEqual(facts('שלום'));
  });
  it('two words, with a space, a digit and a punctuation mark that carry no value: the sum of the words', () => {
    const a = facts('שלום עליכם').values;
    const b = facts('שלום').values;
    const c = facts('עליכם').values;
    for (const k of Object.keys(a)) expect(a[k], k).toBe((b[k] as number) + (c[k] as number));
    expect(facts('שלום, 7.').values).toEqual(b);
  });

  it('payload keys are in the order of SPEC 12.16, the payload is plain JSON, and it names the school and the ciphers', () => {
    const p = facts('שלום');
    expect(Object.keys(p)).toEqual(['values', 'library', 'options', 'pack', 'labels']);
    const json: JsonObject = p;
    expect(JSON.parse(JSON.stringify(json))).toEqual(p);
    expect(p.library).toEqual({});
    expect(p.options).toEqual({ school: 'default' });
    expect(p.pack.pack).toBe('gematria-default@1.0.0');
    expect(p.pack.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(p.pack.school).toBe('default');
    expect(p.labels).toEqual({
      school: { en: 'Common' },
      ciphers: {
        standard: { en: 'Standard' },
        'with-finals': { en: 'With final letters' },
        ordinal: { en: 'Ordinal' },
        small: { en: 'Small' },
        atbash: { en: 'Atbash' },
      },
    });
  });
  it('holds no spelling, no letter and no count: no Hebrew character in the payload, the render, the variables or the key', () => {
    const base = entity('שלום');
    const p = gematriaFacts(base, opts());
    const everything = [
      JSON.stringify(p),
      ...['en', 'zh-CN', 'zh-TW'].map((l) => renderGematriaBody(p, l)),
      ...['en', 'zh-CN', 'zh-TW'].flatMap((l) => Object.values(gematriaVariables(p, l))),
      JSON.stringify(gematriaKeyParts(base, opts())),
    ].join('\n');
    expect(everything).not.toMatch(HEBREW);
    for (const k of Object.keys(p)) expect(k).not.toMatch(/letter|spelling|name|count|word/);
    expect(Object.keys(p.values)).toEqual([
      'standard',
      'with-finals',
      'ordinal',
      'small',
      'atbash',
    ]);
  });
  it('reads no birth, gender, place, Latin spelling or name: the same values for any of them', () => {
    const want = gematriaFacts(entity('שלום'), opts());
    const other = gematriaFacts(
      entity('שלום', {
        entity_type: 'property',
        gender: 'female',
        birth: { datetime: '1993-01-29T12:00:00+00:00', tz: 'UTC', time_known: 'exact' },
        location: { name: 'x', lat: 1, lon: 2 },
        spelling: { latin: 'Tobias', hebrew: 'שלום' },
      } as Partial<ProviderInput>),
      opts(),
    );
    expect(other).toEqual(want);
  });
});

describe('without a spelling the chart is SPELLING_REQUIRED', () => {
  it('no spelling, no Hebrew field, an empty or blank one, a field of no Hebrew letter, and a Latin spelling alone', () => {
    const cases: ProviderInput[] = [
      entity(),
      { ...entity(), spelling: null },
      { ...entity(), spelling: {} },
      entity(''),
      entity('   '),
      entity('abc 123 ...'),
      entity('ָׁ'),
      { ...entity(), spelling: { latin: 'Shalom' } },
    ];
    for (const c of cases)
      expect(failure(() => gematriaFacts(c, opts())).code, JSON.stringify(c.spelling)).toBe(
        'SPELLING_REQUIRED',
      );
  });
});

describe('options and the pack', () => {
  it('the school is the only option: the default school, or one the pack has', () => {
    expect(facts('שלום', { school: 'default' })).toEqual(facts('שלום'));
    expect(resolveGematriaOptions(gematriaData(PACK), {}).id).toBe('default');
  });
  it('a school the pack lacks is SCHOOL_UNKNOWN and one that is not text is OPTION_INVALID, with a sentence that echoes nothing', () => {
    const a = failure(() => facts('שלום', { school: 'nope' }));
    expect(a.code).toBe('SCHOOL_UNKNOWN');
    expect(a.message).not.toContain('nope');
    expect(failure(() => facts('שלום', { school: 7 as never })).code).toBe('OPTION_INVALID');
    expect(failure(() => facts('שלום', { school: { x: 1 } as never })).code).toBe('OPTION_INVALID');
  });
  it("a call with no pack, another adapter's pack or an invalid pack is CHART_DATA_INVALID", () => {
    expect(failure(() => gematriaFacts(entity('שלום'), {})).code).toBe('CHART_DATA_INVALID');
    expect(
      failure(() => gematriaFacts(entity('שלום'), { chart_data: { 'other.yaml': {} } })).code,
    ).toBe('CHART_DATA_INVALID');
    const f = structuredClone(PACK);
    delete tablesOf(f, 'ciphers').standard;
    expect(failure(() => gematriaFacts(entity('שלום'), { chart_data: f })).code).toBe(
      'CHART_DATA_INVALID',
    );
  });
});

describe('determinism and the cache key (P3)', () => {
  const k = (
    hebrew: string | undefined,
    o: ProviderOptions = {},
    over: Partial<ProviderInput> = {},
  ) => JSON.stringify(gematriaKeyParts(entity(hebrew, over), opts(o)));
  it('the same input gives the same payload, byte for byte, in any order of calls', () => {
    const a = JSON.stringify(facts('שלום'));
    facts('אליעזר');
    expect(JSON.stringify(facts('שלום'))).toBe(a);
    expect(JSON.stringify(gematriaFacts(entity('שלום'), opts({})))).toBe(a);
  });
  it('the key holds a hash of the letters and never their text; a pointed and an unpointed spelling share it; another spelling does not', () => {
    const a = k('שלום');
    expect(a).not.toMatch(HEBREW);
    expect(a).toMatch(/"[0-9a-f]{16}"/);
    expect(k('שלום')).toBe(a);
    expect(k('שָׁלוֹם')).toBe(a);
    expect(k('שלום 12')).toBe(a);
    expect(k('שלומ')).not.toBe(a);
    expect(k('חי')).not.toBe(a);
    expect(k(undefined)).not.toBe(a);
    expect(k('   ')).toBe(k(undefined));
    // the Latin spelling, the birth and the name are not read, so they are not in the key
    expect(k('שלום', {}, { spelling: { hebrew: 'שלום', latin: 'Shalom' } })).toBe(a);
    expect(
      k(
        'שלום',
        {},
        { birth: { datetime: '1993-01-29T12:00:00+00:00', tz: 'UTC', time_known: 'exact' } },
      ),
    ).toBe(a);
    expect(k('שלום', { school: 'default' })).toBe(a);
  });
  it('another pack hash is another key, and building a key never throws', () => {
    const a = k('שלום');
    const f = structuredClone(PACK);
    (tablesOf(f, 'ciphers').ordinal?.values as Record<string, number>).tav = 21;
    expect(JSON.stringify(gematriaKeyParts(entity('שלום'), { chart_data: f }))).not.toBe(a);
    expect(() => gematriaKeyParts(entity('שלום'), {})).not.toThrow();
    expect(() => gematriaKeyParts(entity('שלום'), opts({ school: 'nope' }))).not.toThrow();
    expect(() =>
      gematriaKeyParts(entity('שלום'), { chart_data: { 'ciphers.yaml': {} } }),
    ).not.toThrow();
  });
});

describe('the render (SPEC §12.16): en, zh-CN, zh-TW, one value in each table cell, numbers only', () => {
  const p = facts('שלום');
  it('ends with the footer of 12.1, exactly', () => {
    expect(providerFooter(GEMATRIA)).toBe(
      'Computed by gematria v1. This is a calculation, not an interpretation.',
    );
  });
  it('is one table of cipher names and numbers, with the name of the school and the pack', () => {
    const t = renderGematriaBody(p, 'en');
    expect(t).toContain('## Gematria v1 (Common)');
    expect(t).toContain(
      '### Values\n\n| Cipher | Value |\n|---|---|\n| Standard | 376 |\n| With final letters | 936 |\n| Ordinal | 52 |\n| Small | 16 |\n| Atbash | 112 |',
    );
    expect(t).toContain('Pack: gematria-default@1.0.0 (');
    expect(t).not.toMatch(HEBREW);
  });
  it('is written in zh-CN and in zh-TW from the same payload, with no 会', () => {
    const cn = renderGematriaBody(p, 'zh-CN');
    const tw = renderGematriaBody(p, 'zh-TW');
    expect(cn).toContain('## 希伯来字母数值 v1 (通用)');
    expect(tw).toContain('## 希伯來字母數值 v1 (通用)');
    expect(cn).toContain('| 标准值 | 376 |');
    expect(tw).toContain('| 標準值 | 376 |');
    expect(cn).toContain('| 阿特巴什 | 112 |');
    expect(cn).toContain('| 含末尾字母 | 936 |');
    for (const t of [cn, tw]) expect(t).not.toContain('会');
  });
  it('gives the one section as a prompt variable, without a footer', () => {
    expect(GEMATRIA_VARIABLE_KEYS).toEqual(['values']);
    const v = gematriaVariables(p, 'en');
    expect(Object.keys(v)).toEqual(['values']);
    expect(v.values).toMatch(/^### Values\n\n\| Cipher \| Value \|/);
    expect(v.values).not.toContain('Computed by');
    expect(renderGematriaBody(p, 'en')).toContain(v.values);
  });
  it("uses the names of the payload's labels, in the language of the locale when the pack gives it", () => {
    const q = structuredClone(p) as GematriaPayload;
    q.labels.ciphers.standard = { en: 'Plain', 'zh-CN': '普通', 'zh-TW': '普通TW' };
    q.labels.school = { en: 'House', 'zh-CN': '本家' };
    expect(renderGematriaBody(q, 'en')).toContain('| Plain | 376 |');
    expect(renderGematriaBody(q, 'zh-CN')).toContain('| 普通 | 376 |');
    expect(renderGematriaBody(q, 'zh-TW')).toContain('| 普通TW | 376 |');
    expect(renderGematriaBody(q, 'zh-CN')).toContain('(本家)');
    // a cipher the render knows no name of keeps its id
    q.values.mine = 5;
    expect(renderGematriaBody(q, 'zh-CN')).toContain('| mine | 5 |');
  });
  it('a hostile stored payload (a pipe or a control character in a label) cannot break a table cell', () => {
    const q = structuredClone(p) as GematriaPayload;
    q.labels.ciphers.small = { en: 'a|b\nc' };
    q.pack.pack = 'x|y';
    const t = renderGematriaBody(q, 'en');
    expect(t).toContain('| a/b c | 16 |');
    expect(t).toContain('Pack: x/y (');
  });
  it('leaves no run of digits for the redactor to read as a telephone number: the render survives stripPhones unchanged', () => {
    for (const w of ['שלום', 'אליעזר', 'תורה', 'שָׁלוֹם עליכם', 'ץץץץץץץץ'])
      for (const loc of ['en', 'zh-CN', 'zh-TW']) {
        const t = `${renderGematriaBody(facts(w), loc)}\n\n${providerFooter(GEMATRIA)}`;
        expect(stripPhones(t), `${w} ${loc}`).toBe(t);
        expect(t).not.toContain('[phone]');
      }
  });
  it('lists no word with a matching value, and says nothing about what a letter or a number means', () => {
    const text = ['en', 'zh-CN', 'zh-TW']
      .map((l) => `${renderGematriaBody(p, l)}\n${providerFooter(GEMATRIA)}`)
      .join('\n')
      .toLowerCase();
    for (const w of [
      'meaning',
      'means',
      'matching',
      'same value',
      'words with',
      'advice',
      'score',
      '匹配',
      '相同',
    ])
      expect(text, w).not.toContain(w);
  });
});
