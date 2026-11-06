import { describe, expect, it } from 'vitest';
import { mergeMethodData } from './common.js';
import { castLinesValid, describeCast, iching, renderIChingFacts } from './iching.js';
import { validateReading } from './registry.js';
import { ichingData, makeCtx, makeReading, placement } from './test-data.js';

const data = ichingData();
const cast = (lines: unknown[], technique = 'three-coin') => ({ technique, lines });
const facts = (lines: number[]) => describeCast(lines, data, 'three-coin');
const yangOf = (v: number) => (v === 7 || v === 9 ? 7 : 8);

describe('hexagram table fixture (King Wen order)', () => {
  it('has each of 1 to 64 once, with distinct line patterns', () => {
    const rows = data.hexagrams as { number: number; lines: number[] }[];
    expect(rows.map((r) => r.number)).toEqual(Array.from({ length: 64 }, (_, i) => i + 1));
    expect(new Set(rows.map((r) => r.lines.join(''))).size).toBe(64);
  });
});

describe('describeCast: worked examples', () => {
  it('[7,7,7,7,7,7] is hexagram 1 and nothing changes', () => {
    const f = facts([7, 7, 7, 7, 7, 7]);
    expect(f?.primary.number).toBe(1);
    expect(f?.changing).toEqual([]);
    expect(f?.relating.number).toBe(1);
    expect(f?.nuclear.number).toBe(1);
  });

  it('[9,9,9,9,9,9] is 1 relating 2', () => {
    const f = facts([9, 9, 9, 9, 9, 9]);
    expect([f?.primary.number, f?.relating.number]).toEqual([1, 2]);
    expect(f?.changing).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('[6,6,6,6,6,6] is 2 relating 1', () => {
    const f = facts([6, 6, 6, 6, 6, 6]);
    expect([f?.primary.number, f?.relating.number]).toEqual([2, 1]);
  });

  it("SPEC §7.7's example: [9,7,7,7,7,7] is 1, changing line 1, relating 44, trigrams 乾 to 巽 below", () => {
    const f = facts([9, 7, 7, 7, 7, 7]);
    expect(f?.primary.number).toBe(1);
    expect(f?.changing).toEqual([1]);
    expect(f?.relating.number).toBe(44);
    expect([f?.primary.lower.key, f?.relating.lower.key]).toEqual(['qian', 'xun']);
    expect([f?.primary.upper.key, f?.relating.upper.key]).toEqual(['qian', 'qian']);
  });

  // lower trigram bits then upper; 7 is yang and 8 yin
  it.each([
    [11, [7, 7, 7, 8, 8, 8]],
    [12, [8, 8, 8, 7, 7, 7]],
    [29, [8, 7, 8, 8, 7, 8]],
    [30, [7, 8, 7, 7, 8, 7]],
    [63, [7, 8, 7, 8, 7, 8]],
    [64, [8, 7, 8, 7, 8, 7]],
  ])('King Wen number %i', (n, lines) => {
    expect(facts(lines)?.primary.number).toBe(n);
    expect(facts(lines)?.primary.canonical).toBe(`iching:hex:${String(n).padStart(2, '0')}`);
  });

  it('nuclear hexagrams: 63 gives 64 and 64 gives 63; 11 gives 54', () => {
    expect(facts([7, 8, 7, 8, 7, 8])?.nuclear.number).toBe(64);
    expect(facts([8, 7, 8, 7, 8, 7])?.nuclear.number).toBe(63);
    expect(facts([7, 7, 7, 8, 8, 8])?.nuclear.number).toBe(54);
  });

  it('gives the texts of the primary hexagram’s changing lines when the table has them', () => {
    const withTexts = ichingData({ 1: { lines_zh: ['a', 'b', 'c', 'd', 'e', 'f'] } });
    expect(describeCast([9, 7, 9, 7, 7, 7], withTexts)?.changing_texts).toEqual([
      { line: 1, text: 'a' },
      { line: 3, text: 'c' },
    ]);
    expect(facts([9, 7, 9, 7, 7, 7])?.changing_texts).toEqual([]);
  });

  it('keeps going without a table: numbers and names are null, the lines are not', () => {
    const f = describeCast([9, 7, 7, 7, 7, 7], null);
    expect(f?.primary.number).toBeNull();
    expect(f?.primary.lines).toEqual([1, 1, 1, 1, 1, 1]);
    expect(f?.relating.lines).toEqual([0, 1, 1, 1, 1, 1]);
  });

  it('tolerates extra keys and junk rows in the method data', () => {
    const noisy = {
      ...data,
      extra: [1],
      hexagrams: [
        { nonsense: true },
        null,
        ...(data.hexagrams as object[]).map((h) => ({ ...h, more: 1 })),
      ],
    };
    expect(describeCast([7, 7, 7, 7, 7, 7], noisy)?.primary.number).toBe(1);
  });

  it('refuses anything but six values from 6 to 9', () => {
    for (const bad of [
      [],
      [7, 7, 7, 7, 7],
      [7, 7, 7, 7, 7, 7, 7],
      [7, 7, 7, 7, 7, 5],
      [7, 7, 7, 7, 7, '7'],
    ])
      expect(describeCast(bad, data)).toBeNull();
    expect(castLinesValid([6, 7, 8, 9, 6, 7])).toBe(true);
  });
});

describe('describeCast: properties over all 4096 casts', () => {
  const all: number[][] = [];
  const values = [6, 7, 8, 9];
  for (const a of values)
    for (const b of values)
      for (const c of values)
        for (const d of values)
          for (const e of values) for (const f of values) all.push([a, b, c, d, e, f]);

  it('is deterministic', () => {
    for (const c of all.filter((_, i) => i % 97 === 0))
      expect(JSON.stringify(facts(c))).toBe(JSON.stringify(facts(c)));
  });

  it('finds a hexagram for every cast; a cast without changing lines relates to itself', () => {
    for (const c of all) {
      const f = facts(c);
      expect(f?.primary.number).not.toBeNull();
      if (!f?.changing.length) expect(f?.relating).toEqual(f?.primary);
    }
  });

  it('relating = the primary hexagram of the cast with each changing line settled', () => {
    for (const c of all) {
      const settled = c.map((v) => (v === 6 ? 7 : v === 9 ? 8 : v));
      expect(facts(c)?.relating.number).toBe(facts(settled)?.primary.number);
      expect(facts(settled)?.changing).toEqual([]);
    }
  });

  it('the primary hexagram depends on the yang/yin of each value only', () => {
    for (const c of all)
      expect(facts(c)?.primary.number).toBe(facts(c.map(yangOf))?.primary.number);
  });
});

describe('renderIChingFacts (golden)', () => {
  const f = describeCast(
    [9, 7, 7, 7, 7, 7],
    ichingData({ 1: { lines_zh: ['初九：潜龙勿用。', 'b', 'c', 'd', 'e', 'f'] } }),
    'three-coin',
  );

  it('en', () => {
    expect(renderIChingFacts(f as NonNullable<typeof f>, ['en'])).toBe(
      [
        '- Cast (three-coin), lines from bottom to top: 9 7 7 7 7 7 (6 and 9 are changing).',
        '- Primary hexagram: 1 The Creative (Heaven); lower trigram ☰ Heaven, upper trigram ☰ Heaven.',
        '- Changing lines: 1 (bottom).',
        '- Relating hexagram: 44 Coming to Meet; lower trigram ☴ Wind, upper trigram ☰ Heaven.',
        '- Nuclear hexagram: 1 The Creative (Heaven); lower trigram ☰ Heaven, upper trigram ☰ Heaven.',
        '- Changing line texts: 1: 初九：潜龙勿用。',
        '',
        'Derived from the recorded cast; facts only, no interpretation.',
      ].join('\n'),
    );
  });

  it('zh-CN', () => {
    expect(renderIChingFacts(f as NonNullable<typeof f>, ['zh-CN', 'zh', 'en'])).toBe(
      [
        '- Cast (three-coin), lines from bottom to top: 9 7 7 7 7 7 (6 and 9 are changing).',
        '- Primary hexagram: 1 乾 (The Creative (Heaven)); lower trigram ☰ 乾 (Heaven), upper trigram ☰ 乾 (Heaven).',
        '- Changing lines: 1 (bottom).',
        '- Relating hexagram: 44 姤 (Coming to Meet); lower trigram ☴ 巽 (Wind), upper trigram ☰ 乾 (Heaven).',
        '- Nuclear hexagram: 1 乾 (The Creative (Heaven)); lower trigram ☰ 乾 (Heaven), upper trigram ☰ 乾 (Heaven).',
        '- Changing line texts: 1: 初九：潜龙勿用。',
        '',
        'Derived from the recorded cast; facts only, no interpretation.',
      ].join('\n'),
    );
  });

  it('says so when nothing changes, and leaves the nuclear hexagram out on request', () => {
    const calm = describeCast([7, 8, 8, 7, 7, 8], data);
    const text = renderIChingFacts(calm as NonNullable<typeof calm>, ['en'], false);
    expect(text).toContain('- Changing lines: none.');
    expect(text).toContain('- Relating hexagram: none (no changing lines).');
    expect(text).not.toContain('Nuclear');
  });

  it('the adapter renders the same through renderBundleSection', () => {
    expect(
      iching.renderBundleSection({ method: 'iching' }, f as NonNullable<typeof f>, {
        locale_chain: ['en'],
      }),
    ).toBe(renderIChingFacts(f as NonNullable<typeof f>, ['en']));
  });
});

describe('iching validate / deriveFacts', () => {
  const ctx = makeCtx([], { method: data });
  const ok = makeReading('iching', [], { cast: cast([9, 7, 7, 7, 7, 7]) });

  it('accepts a good cast', () => {
    expect(validateReading(ok, ctx)).toEqual({ ok: true, issues: [] });
  });

  it('derives from reading.cast, ignoring the note (user text stays out of the facts)', () => {
    const r = makeReading('iching', [], {
      cast: { ...cast([9, 7, 7, 7, 7, 7]), note: 'secret words' },
    });
    const out = iching.deriveFacts(r, ctx);
    expect(out?.relating.number).toBe(44);
    expect(JSON.stringify(out)).not.toContain('secret');
  });

  it('needs a cast', () => {
    const r = validateReading(makeReading('iching', []), ctx);
    expect(r.ok).toBe(false);
    expect(r.issues[0]).toMatchObject({ code: 'CAST_REQUIRED', pointer: '/cast' });
    expect(iching.deriveFacts(makeReading('iching', []), ctx)).toBeNull();
  });

  it('reports each bad line by pointer and never echoes the input', () => {
    const r = validateReading(
      makeReading('iching', [], {
        cast: { technique: 'hunch', lines: [7, 7, 5, 7, 7, 'secret'], extra: 'secret' },
      }),
      ctx,
    );
    expect(r.issues.map((i) => [i.code, i.pointer])).toEqual([
      ['CAST_FIELD_UNKNOWN', '/cast'],
      ['CAST_TECHNIQUE', '/cast/technique'],
      ['CAST_LINE_VALUE', '/cast/lines/2'],
      ['CAST_LINE_VALUE', '/cast/lines/5'],
    ]);
    expect(JSON.stringify(r)).not.toContain('secret');
    expect(JSON.stringify(r)).not.toContain('hunch');
  });

  it('wants exactly six lines, no cards and no deck', () => {
    const r = validateReading(
      makeReading('iching', [placement('x/y', 'p1', 1)], {
        cast: cast([7, 7, 7]),
        deck_ref: 'x@1.0.0',
      }),
      ctx,
    );
    expect(r.issues.map((i) => i.code)).toEqual([
      'CAST_LINES',
      'PLACEMENTS_NOT_ALLOWED',
      'DECK_NOT_ALLOWED',
    ]);
  });

  it('warns, but does not block, when the hexagram table is not installed', () => {
    const r = validateReading(ok, makeCtx([]));
    expect(r.ok).toBe(true);
    expect(r.issues.map((i) => i.code)).toEqual(['HEXAGRAM_TABLE_MISSING']);
  });
});

describe('mergeMethodData', () => {
  it('concatenates the arrays of every file and drops schema and method', () => {
    const merged = mergeMethodData({
      './b.yaml': {
        schema: 'seshatlas/method-data/v1',
        method: 'iching',
        trigrams: [{ key: 'b' }],
      },
      './a.yaml': {
        schema: 'seshatlas/method-data/v1',
        method: 'iching',
        trigrams: [{ key: 'a' }],
        hexagrams: [1],
      },
      './junk.yaml': 'text',
    });
    expect(merged).toEqual({ trigrams: [{ key: 'a' }, { key: 'b' }], hexagrams: [1] });
  });
});
