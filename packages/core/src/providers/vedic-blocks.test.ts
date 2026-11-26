// The blocks of the Vedic provider (SPEC §12.13, MM.5b and MM.5d) on the probe chart (1990-01-15 06:30 UT at Ayodhya, Lahiri; the sky is a scripted
// stand-in with the longitudes of the status files, so every value that is not hand-worked says `computed, not a published value`). The byte
// identity of a chart with the blocks off is `vedic-blocks-off.test.ts`; the kernels are `vedic-vargas.test.ts` and `vedic-ashtakavarga.test.ts`.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { p2Findings } from '../guides/p2.js';
import { stripPhones } from '../redaction/index.js';
import { ChartError } from './chart.js';
import { type BodyResult, type EphemerisBackend, setEphemerisBackend } from './ephemeris.js';
import { vedicProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import { type VedicPayload, vedicFacts } from './vedic.js';
import {
  ASHTAKAVARGA_YAML,
  MESHA_NAMES,
  PROBE_RENDER,
  RULES_YAML,
  VARGAS_YAML,
} from './vedic-blocks-test-util.js';
import { VEDIC_BLOCK_VARIABLES, vedicVariables } from './vedic-render.js';
import { birthOf, PROBE_MS, probeBackend, probeInput, vedicFiles } from './vedic-test-util.js';

afterEach(() => setEphemerisBackend(null));

const REF = 'vedic-default@1.0.0';
let seven: Record<string, Record<string, unknown>>;
let ten: Record<string, Record<string, unknown>>;
beforeAll(() => {
  seven = vedicFiles();
  ten = {
    ...seven,
    './vargas.yaml': parse(VARGAS_YAML),
    './ashtakavarga.yaml': parse(ASHTAKAVARGA_YAML),
    './rules.yaml': parse(RULES_YAML),
  };
});
const ALL = { vargas: true, ashtakavarga: true, rule_held: true } as const;
const run = (
  extra: ProviderOptions = {},
  input: ProviderInput = probeInput(),
  files: Record<string, unknown> = ten,
  backend: EphemerisBackend = probeBackend(),
) => {
  setEphemerisBackend(backend);
  return vedicFacts(input, { chart_data: files, chart_pack: REF, ...extra });
};
const code = (extra: ProviderOptions, files: Record<string, unknown> = ten) => {
  try {
    run(extra, probeInput(), files);
  } catch (e) {
    if (e instanceof ChartError) return e.code;
    throw e;
  }
  return 'ok';
};
const key = (extra: ProviderOptions, files: Record<string, unknown> = ten) => {
  setEphemerisBackend(probeBackend());
  return vedicProvider.cacheKey(probeInput(), { chart_data: files, chart_pack: REF, ...extra });
};
/** A scripted sky that gives Saturn another sign after the birth instant (the as-of reading), as the status 7.3 table does. */
const saturnLater = (sign: number): EphemerisBackend => {
  const base = probeBackend();
  return {
    ...base,
    body: (q) =>
      q.body === 'saturn' && q.jd > PROBE_MS / 86_400_000 + 2440587.5 + 0.5
        ? ({ ok: true, lon: sign * 30 + 13.8986, lat: 0, speed: 1, mode: 'scripted' } as BodyResult)
        : base.body(q),
  };
};

describe('the keys of the payload', () => {
  it('with every block on they sit after panchang and before library, in the order vargas, ashtakavarga, rule_held; options and labels gain the blocks', () => {
    const p = run(ALL);
    expect(Object.keys(p)).toEqual([
      ...['grahas', 'lagna', 'houses', 'dasha', 'panchang'],
      ...['vargas', 'ashtakavarga', 'rule_held'],
      ...['library', 'options', 'pack', 'approximate_time', 'labels'],
    ]);
    expect(p.options).toMatchObject({
      vargas: true,
      varga_set: 'shodasavarga',
      varga_rules: 'bphs',
      ashtakavarga: true,
      ashtakavarga_table: 'pvr-form',
      rule_held: true,
      rule_set: 'with-2',
    });
    expect(Object.keys(p.labels)).toEqual([
      ...['rashi', 'nakshatra', 'lord', 'tithi', 'yoga', 'karana', 'vara', 'part', 'choghadiya'],
      ...['vargas', 'rule_held'],
    ]);
  });
  it('with them off, or set false, there is no key, no option and no label of any block, even with the three files in the pack', () => {
    for (const off of [{}, { vargas: false, ashtakavarga: false, rule_held: false }]) {
      const p = run({
        ...off,
        varga_set: 'shadvarga',
        ashtakavarga_table: 'libraries-form',
        rule_set: 'core',
      });
      expect(Object.keys(p)).toEqual([
        ...['grahas', 'lagna', 'houses', 'dasha', 'panchang', 'library', 'options', 'pack'],
        ...['approximate_time', 'labels'],
      ]);
      expect(Object.keys(p.options)).toEqual([
        ...['ayanamsa', 'ayanamsa_degrees', 'node', 'house_system', 'dasha_system'],
        ...['dasha_levels', 'year_length', 'day_begins'],
      ]);
    }
  });
  it('each block alone gives only its key, and the other two keys are absent, not null', () => {
    for (const k of ['vargas', 'ashtakavarga', 'rule_held'] as const) {
      const p = run({ [k]: true });
      expect(
        Object.keys(p).filter((x) => ['vargas', 'ashtakavarga', 'rule_held'].includes(x)),
      ).toEqual([k]);
    }
  });
  it('the pack hash and the school are those of the seven files: the three optional files are not in the hash', () => {
    const a = run({}, probeInput(), seven).pack;
    expect(run({}, probeInput(), ten).pack).toEqual(a);
    expect(run(ALL, probeInput(), ten).pack).toEqual(a);
  });
  it('the chart of the grahas, houses, dasha and panchang is the same with the blocks on', () => {
    const off = run({});
    const on = run(ALL);
    for (const k of ['grahas', 'lagna', 'houses', 'dasha', 'panchang', 'library', 'pack'] as const)
      expect(on[k]).toEqual(off[k]);
  });
  it('is a function of its inputs: the same inputs give a byte-identical payload and Markdown', () => {
    expect(JSON.stringify(run(ALL))).toBe(JSON.stringify(run(ALL)));
    const p = run(ALL);
    expect(vedicProvider.render(p, 'en')).toBe(vedicProvider.render(run(ALL), 'en'));
  });
});

describe('the divisional charts of the probe (computed, not a published value)', () => {
  it('the sixteen divisions of the Shodasavarga give the 160 cells of the status render, in the pack’s rashi names', () => {
    const p = run({ vargas: true });
    const v = p.vargas;
    if (v?.status !== 'ok') throw new Error('not ok');
    expect(v.set).toBe('shodasavarga');
    expect(v.rules).toBe('bphs');
    expect(v.lagna).toEqual({ status: 'ok' });
    const name = (k: string | null) => (k === null ? '-' : (p.labels.rashi[k] as string));
    const lines = PROBE_RENDER.split('\n').filter((l) => /^\| D\d+ /.test(l));
    expect(v.rows).toHaveLength(16);
    for (const [i, line] of lines.entries()) {
      const c = line.split('|').map((x) => x.trim());
      const row = v.rows[i];
      expect(row?.varga).toBe(Number((c[1] as string).slice(1)));
      expect([name(row?.lagna ?? null), ...Object.values(row?.grahas ?? {}).map(name)]).toEqual(
        c.slice(3, 13),
      );
    }
    expect(Object.keys(v.rows[0]?.grahas ?? {})).toEqual([
      ...['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'],
    ]);
    expect(p.labels.vargas?.['9']).toBe('Navamsa');
    expect(Object.keys(p.labels.vargas ?? {})).toEqual(v.rows.map((r) => String(r.varga)));
  });
  it('the Navamsa row of the probe is the Docker smoke row: Mithuna, Makara, Tula, Kumbha, Kanya, Dhanu, Meena, Vrischika, Karka, Makara', () => {
    const p = run({ vargas: true });
    const row = p.vargas?.status === 'ok' ? p.vargas.rows.find((r) => r.varga === 9) : undefined;
    const names = [row?.lagna, ...Object.values(row?.grahas ?? {})].map(
      (k) => p.labels.rashi[k ?? ''] ?? '',
    );
    expect(names).toEqual([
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
    ]);
    expect(MESHA_NAMES).toHaveLength(12);
  });
  it('varga_set and varga_rules choose another set and another table: the Shadvarga has six rows, and the table counted from Aries changes only D60 in the full set', () => {
    const six = run({ vargas: true, varga_set: 'shadvarga' }).vargas;
    expect(six?.status === 'ok' && six.rows.map((r) => r.varga)).toEqual([1, 2, 3, 9, 12, 30]);
    const base = run({ vargas: true }).vargas;
    const alt = run({ vargas: true, varga_rules: 'd60-from-aries' }).vargas;
    if (base?.status !== 'ok' || alt?.status !== 'ok') throw new Error('not ok');
    expect(alt.rules).toBe('d60-from-aries');
    expect(
      alt.rows
        .filter((r, i) => JSON.stringify(r) !== JSON.stringify(base.rows[i]))
        .map((r) => r.varga),
    ).toEqual([60]);
  });
  it('the Ascendant column needs the place: without one every row has a null lagna and the reason, and the nine grahas are the same', () => {
    const withPlace = run({ vargas: true });
    const none = run({ vargas: true }, probeInput(birthOf({ location: undefined })));
    const withheld = run({ vargas: true, withhold_place: true });
    for (const [p, reason] of [
      [none, 'location_required'],
      [withheld, 'place_withheld'],
    ] as const) {
      const v = p.vargas;
      if (v?.status !== 'ok' || withPlace.vargas?.status !== 'ok') throw new Error('not ok');
      expect(v.lagna).toEqual({ status: 'unavailable', reason });
      expect(v.rows.every((r) => r.lagna === null)).toBe(true);
      expect(v.rows.map((r) => r.grahas)).toEqual(withPlace.vargas.rows.map((r) => r.grahas));
    }
  });
  it('is computed on the unrounded longitude: the row shows six decimals, and the sign of a Sun 0.0000004 degree short of Aquarius is still Makara', () => {
    const base = probeBackend();
    const sun: EphemerisBackend = {
      ...base,
      body: (q) =>
        q.body === 'sun' && q.ayanamsa
          ? ({ ok: true, lon: 299.9999996, lat: 0, speed: 1, mode: 'scripted' } as BodyResult)
          : base.body(q),
    };
    const p = run({ vargas: true }, probeInput(), ten, sun);
    expect(p.grahas[0]?.longitude).toBe(300); // six decimals round up to the next sign
    expect(p.labels.rashi[p.grahas[0]?.rashi ?? '']).toBe('Makara');
    const d1 = p.vargas?.status === 'ok' ? p.vargas.rows.find((r) => r.varga === 1) : undefined;
    expect(p.labels.rashi[d1?.grahas.sun ?? '']).toBe('Makara');
  });
});

describe('the Ashtakavarga block of the probe (computed, not a published value)', () => {
  // docs/handoffs/mm-5d-status.md 7.2: the rows of counts by sign, Mesha first, and the seven added
  const TABLE = [
    [3, 6, 3, 4, 6, 7, 5, 4, 34],
    [3, 3, 4, 7, 5, 3, 3, 4, 28],
    [5, 5, 6, 4, 4, 2, 3, 4, 29],
    [5, 4, 1, 3, 3, 4, 3, 3, 23],
    [4, 3, 3, 4, 5, 6, 3, 2, 28],
    [5, 5, 3, 7, 7, 4, 3, 6, 34],
    [5, 5, 4, 2, 4, 6, 6, 5, 32],
    [4, 2, 4, 7, 4, 4, 4, 3, 29],
    [3, 3, 3, 4, 5, 3, 1, 4, 22],
    [4, 4, 2, 5, 4, 3, 4, 5, 26],
    [5, 4, 3, 4, 6, 6, 3, 4, 31],
    [2, 5, 3, 3, 3, 4, 1, 5, 21],
  ];
  it('the twelve rows of counts, the Ascendant beside them and the seven added equal the status table', () => {
    const a = run({ ashtakavarga: true }).ashtakavarga;
    if (a?.status !== 'ok') throw new Error('not ok');
    expect(a.table).toBe('pvr-form');
    expect(a.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(a.contributors).toEqual([
      'sun',
      'moon',
      'mars',
      'mercury',
      'jupiter',
      'venus',
      'saturn',
      'lagna',
    ]);
    expect(a.bav.map((b) => b.target)).toEqual([
      'sun',
      'moon',
      'mars',
      'mercury',
      'jupiter',
      'venus',
      'saturn',
    ]);
    for (const [i, line] of TABLE.entries())
      expect([...a.bav.map((b) => b.points[i]), a.lagna.points[i], a.sav[i]]).toEqual(line);
    expect(Object.keys(a)).toEqual([
      'status',
      'table',
      'hash',
      'contributors',
      'bav',
      'lagna',
      'sav',
    ]);
  });
  it('no total of a row, no grand total, no mark and no threshold is in the payload', () => {
    const a = run({ ashtakavarga: true }).ashtakavarga;
    expect(JSON.stringify(a)).not.toMatch(/total|threshold|rank|mark/);
  });
  it('ashtakavarga_table chooses the other table: libraries-form differs in Mesha, Vrishabha, Kumbha and Meena only', () => {
    const a = run({ ashtakavarga: true, ashtakavarga_table: 'libraries-form' }).ashtakavarga;
    expect(a?.status === 'ok' && a.sav).toEqual([33, 29, 29, 23, 28, 34, 32, 29, 22, 26, 30, 22]);
    expect(
      run({ ashtakavarga: true, ashtakavarga_table: 'libraries-form' }).options.ashtakavarga_table,
    ).toBe('libraries-form');
  });
  it('is place-derived: without a place location_required, with the place withheld place_withheld, and nothing is computed', () => {
    const none = run({ ashtakavarga: true }, probeInput(birthOf({ location: undefined })));
    expect(none.ashtakavarga).toEqual({ status: 'unavailable', reason: 'location_required' });
    const withheld = run({ ashtakavarga: true, withhold_place: true });
    expect(withheld.ashtakavarga).toEqual({ status: 'unavailable', reason: 'place_withheld' });
    expect(JSON.stringify(withheld)).not.toMatch(/"points"/);
  });
});

describe('the rule-held block of the probe (hand-worked geometry; computed, not a published value)', () => {
  it('the default set holds Mars in house 8 from the Ascendant and house 4 from the Moon, no line for the rest, and nothing is counted', () => {
    const r = run({ rule_held: true }).rule_held;
    if (r?.status !== 'ok') throw new Error('not ok');
    expect(r.set).toBe('with-2');
    expect(r.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(r.searched).toEqual(['mars-with-2', 'seven-in-arc', 'saturn-moon-3']);
    expect(r.held).toEqual([
      { rule: 'mars-with-2', kind: 'house-from', subject: 'mars', reference: 'lagna', house: 8 },
      { rule: 'mars-with-2', kind: 'house-from', subject: 'mars', reference: 'moon', house: 4 },
    ]);
    expect(r.not_searched).toEqual([]);
    expect(Object.keys(r)).toEqual(['status', 'set', 'hash', 'searched', 'held', 'not_searched']);
  });
  it('without the place the Ascendant is not searched, with the reason, and the Moon entry stays; the place gate does the same with place_withheld', () => {
    const none = run({ rule_held: true }, probeInput(birthOf({ location: undefined }))).rule_held;
    const withheld = run({ rule_held: true, withhold_place: true }).rule_held;
    for (const [r, reason] of [
      [none, 'location_required'],
      [withheld, 'place_withheld'],
    ] as const) {
      if (r?.status !== 'ok') throw new Error('not ok');
      expect(r.held.map((h) => (h.kind === 'house-from' ? h.reference : h.arc))).toEqual(['moon']);
      expect(r.not_searched).toEqual([{ rule: 'mars-with-2', reference: 'lagna', reason }]);
    }
  });
  it('Saturn is read at the as-of instant, not at birth: in Meena, house 8 from the Moon, the wide set holds it with the instant and the default set does not', () => {
    const later = probeInput(birthOf(), '2026-11-26T09:00:00+08:00');
    const wide = run({ rule_held: true, rule_set: 'wide' }, later, ten, saturnLater(11)).rule_held;
    if (wide?.status !== 'ok') throw new Error('not ok');
    expect(wide.held.at(-1)).toEqual({
      rule: 'saturn-moon-5',
      kind: 'house-from',
      subject: 'saturn',
      reference: 'moon',
      house: 8,
      as_of: '2026-11-26T01:00:00Z',
    });
    const dflt = run({ rule_held: true }, later, ten, saturnLater(11)).rule_held;
    expect(dflt?.status === 'ok' && dflt.held.map((h) => h.rule)).toEqual([
      'mars-with-2',
      'mars-with-2',
    ]);
    // at birth Saturn is where the probe has it: Dhanu, house 5: no line
    expect(wide.held.filter((h) => h.rule.startsWith('saturn')).length).toBe(1);
    const atBirth = run({ rule_held: true, rule_set: 'wide' }).rule_held;
    expect(atBirth?.status === 'ok' && atBirth.held.some((h) => h.rule.startsWith('saturn'))).toBe(
      false,
    );
  });
  it('a body of the as-of instant that cannot be placed leaves that rule not searched with ephemeris_not_loaded, and the chart is computed all the same', () => {
    const base = probeBackend();
    const failing: EphemerisBackend = {
      ...base,
      body: (q) =>
        q.body === 'saturn' && q.jd > PROBE_MS / 86_400_000 + 2440587.5 + 0.5
          ? { ok: false, reason: 'needs_data_files' }
          : base.body(q),
    };
    const p = run(
      { rule_held: true },
      probeInput(birthOf(), '2026-11-26T09:00:00+08:00'),
      ten,
      failing,
    );
    const r = p.rule_held;
    if (r?.status !== 'ok') throw new Error('not ok');
    expect(r.not_searched).toEqual([
      { rule: 'saturn-moon-3', reference: 'moon', reason: 'ephemeris_not_loaded' },
    ]);
    expect(r.held.map((h) => h.rule)).toEqual(['mars-with-2', 'mars-with-2']);
    expect(p.grahas).toHaveLength(9);
  });
  it('the arc is searched whatever the place says: PVR chart 7’s seven grahas in the seven signs from Ketu, and none for the probe (computed, not a published value)', () => {
    const r = run({ rule_held: true, withhold_place: true }).rule_held;
    expect(r?.status === 'ok' && r.held.some((h) => h.kind === 'all-in-arc')).toBe(false);
  });
});

describe('typed states: each exact', () => {
  it('a pack with none of the three files gives each block unavailable with not_in_pack, ids null, and the rest of the chart unchanged', () => {
    const p = run(
      { ...ALL, varga_set: 'nope', rule_set: 'nope', ashtakavarga_table: 'nope' },
      probeInput(),
      seven,
    );
    expect(p.vargas).toEqual({ status: 'unavailable', reason: 'not_in_pack' });
    expect(p.ashtakavarga).toEqual({ status: 'unavailable', reason: 'not_in_pack' });
    expect(p.rule_held).toEqual({ status: 'unavailable', reason: 'not_in_pack' });
    expect(p.options).toMatchObject({
      varga_set: null,
      varga_rules: null,
      ashtakavarga_table: null,
      rule_set: null,
    });
    expect(p.labels.vargas).toBeUndefined();
    const off = run({}, probeInput(), seven);
    for (const k of ['grahas', 'lagna', 'houses', 'dasha', 'panchang'] as const)
      expect(p[k]).toEqual(off[k]);
  });
  it('an id the pack’s file lacks is OPTION_INVALID with a sentence that echoes nothing', () => {
    expect(code({ vargas: true, varga_set: 'nope' })).toBe('OPTION_INVALID');
    expect(code({ vargas: true, varga_rules: 'nope' })).toBe('OPTION_INVALID');
    expect(code({ ashtakavarga: true, ashtakavarga_table: 'nope' })).toBe('OPTION_INVALID');
    expect(code({ rule_held: true, rule_set: 'nope' })).toBe('OPTION_INVALID');
    try {
      run({ vargas: true, varga_set: 'secret-id' });
    } catch (e) {
      expect((e as Error).message).not.toMatch(/secret-id/);
    }
  });
  it('a stale id of a block that is off cannot fail the chart', () => {
    expect(
      code({
        varga_set: 'nope',
        varga_rules: 'nope',
        ashtakavarga_table: 'nope',
        rule_set: 'nope',
      }),
    ).toBe('ok');
    expect(code({ vargas: true, rule_set: 'nope' })).toBe('ok');
  });
  it('a file that is not valid is CHART_DATA_INVALID while its block is on, and harmless while it is off', () => {
    const bad = { ...ten, './vargas.yaml': { ...(parse(VARGAS_YAML) as object), unknown_key: 1 } };
    expect(code({ vargas: true }, bad)).toBe('CHART_DATA_INVALID');
    expect(code({ ashtakavarga: true, rule_held: true }, bad)).toBe('ok');
    expect(code({}, bad)).toBe('ok');
  });
});

describe('the cache key', () => {
  it('is the key of a chart without the blocks while they are off, with the three files in the pack or not', () => {
    expect(key({}, ten)).toBe(key({}, seven));
    expect(key({ vargas: false, varga_set: 'shadvarga', rule_set: 'core' }, ten)).toBe(
      key({}, seven),
    );
  });
  it('changes with each block, each id and the file’s own hash, and only while the block is on', () => {
    const all = new Set([
      key({}),
      key({ vargas: true }),
      key({ vargas: true, varga_set: 'shadvarga' }),
      key({ vargas: true, varga_rules: 'd60-from-aries' }),
      key({ ashtakavarga: true }),
      key({ ashtakavarga: true, ashtakavarga_table: 'libraries-form' }),
      key({ rule_held: true }),
      key({ rule_held: true, rule_set: 'core' }),
      key(ALL),
    ]);
    expect(all.size).toBe(9);
    // the same default written out is the same chart
    expect(key({ vargas: true, varga_set: 'shodasavarga', varga_rules: 'bphs' })).toBe(
      key({ vargas: true }),
    );
    const edited = {
      ...ten,
      './vargas.yaml': {
        ...(parse(VARGAS_YAML) as Record<string, unknown>),
        schema: 'seshatlas/vedic-vargas/v1',
        names: (parse(VARGAS_YAML) as { names: { varga: number; latin: string }[] }).names.map(
          (n) => (n.varga === 9 ? { ...n, latin: 'Navamsha' } : n),
        ),
      },
    };
    expect(key({ vargas: true }, edited)).not.toBe(key({ vargas: true }));
    expect(key({}, edited)).toBe(key({}));
    expect(key({ ashtakavarga: true }, edited)).toBe(key({ ashtakavarga: true }));
  });
});

describe('the render', () => {
  const p = (extra: ProviderOptions = ALL, input = probeInput(), backend = probeBackend()) =>
    run(extra, input, ten, backend);
  it('has the three sections after the panchang and before the pack line and the footer, and none while they are off', () => {
    const body = vedicProvider.render(p(), 'en');
    const at = (s: string) => body.indexOf(s);
    expect(at('### Panchang')).toBeGreaterThan(0);
    expect(at('### Divisional charts')).toBeGreaterThan(at('### Panchang'));
    expect(at('### Ashtakavarga')).toBeGreaterThan(at('### Divisional charts'));
    expect(at('### Rule held')).toBeGreaterThan(at('### Ashtakavarga'));
    expect(at('Pack: vedic-default@1.0.0')).toBeGreaterThan(at('### Rule held'));
    expect(
      body.endsWith('Computed by vedic v1. This is a calculation, not an interpretation.'),
    ).toBe(true);
    expect(vedicProvider.render(run({}), 'en')).not.toMatch(/Divisional|Ashtakavarga|Rule held/);
  });
  it('the divisional table has the Latin names of the pack and one sign name in each cell (the first rows of the status render)', () => {
    const md = vedicVariables(p({ vargas: true }), 'en').vargas ?? '';
    expect(md).toContain('Set Shodasavarga, rules bphs');
    expect(md).toContain(
      '| Varga | Division | Lagna | Sun | Moon | Mars | Mercury | Jupiter | Venus | Saturn | Rahu | Ketu |',
    );
    expect(md).toContain(
      '| D1 | Rashi | Mesha | Makara | Simha | Vrischika | Dhanu | Mithuna | Makara | Dhanu | Makara | Karka |',
    );
    expect(md).toContain(
      '| D9 | Navamsa | Mithuna | Makara | Tula | Kumbha | Kanya | Dhanu | Meena | Vrischika | Karka | Makara |',
    );
    expect(md).toContain(
      '| D60 | Shashtiamsa | Tula | Meena | Makara | Meena | Vrischika | Makara | Meena | Vrischika | Tula | Mesha |',
    );
  });
  it('the Ascendant column without the place shows a dash in each row and one line with the reason', () => {
    const md =
      vedicVariables(p({ vargas: true }, probeInput(birthOf({ location: undefined }))), 'en')
        .vargas ?? '';
    expect(md).toContain('| D9 | Navamsa | - | Makara |');
    expect(md).toContain(
      '- Lagna: Not shown: the birth place (latitude and longitude) is not known',
    );
    expect(vedicVariables(p({ vargas: true, withhold_place: true }), 'en').vargas).toContain(
      'the birth place is not part of this export',
    );
  });
  it('the Ashtakavarga table holds each number in its own cell and no total', () => {
    const md = vedicVariables(p({ ashtakavarga: true }), 'en').ashtakavarga ?? '';
    expect(md).toContain('### Ashtakavarga (pack vedic-default@1.0.0, table pvr-form)');
    expect(md).toContain(
      '| Rashi | Sun | Moon | Mars | Mercury | Jupiter | Venus | Saturn | Lagna | Seven added |',
    );
    expect(md).toContain('| Mesha | 3 | 6 | 3 | 4 | 6 | 7 | 5 | 4 | 34 |');
    expect(md).toContain('| Meena | 2 | 5 | 3 | 3 | 3 | 4 | 1 | 5 | 21 |');
    expect(md.split('\n').filter((l) => l.startsWith('| ')).length).toBe(13);
  });
  it('the rule-held section lists what it searched, one line for each rule that held, and nothing for a rule that did not', () => {
    const md = vedicVariables(p({ rule_held: true }), 'en').rule_held ?? '';
    expect(md).toContain('### Rule held (pack vedic-default@1.0.0, set with-2)');
    expect(md).toContain('Searched: mars-with-2, seven-in-arc, saturn-moon-3');
    expect(md).toContain(
      '- Mars is in house 8 from the Ascendant, counted by signs (pack vedic-default@1.0.0, rule mars-with-2, source: PyJHora, vedic-astrology-toolkit; read 2026-11-26)',
    );
    expect(md).toContain('- Mars is in house 4 from the Moon, counted by signs');
    expect(md).not.toMatch(/not held|0 rules|\bcount\b/i);
    expect(md.split('\n').filter((l) => l.startsWith('- ')).length).toBe(2);
    const wide = p(
      { rule_held: true, rule_set: 'wide' },
      probeInput(birthOf(), '2026-11-26T09:00:00+08:00'),
      saturnLater(11),
    );
    expect(vedicVariables(wide, 'en').rule_held).toContain(
      '- Saturn, at 2026-11-26T01:00:00Z, is in house 8 from the Moon, counted by signs (pack vedic-default@1.0.0, rule saturn-moon-5,',
    );
  });
  it('a block of a pack without its file says so with the fix, and the variable list holds a block only while it is on', () => {
    const md = vedicVariables(run(ALL, probeInput(), seven), 'en');
    expect(md.vargas).toContain(
      'The active pack has no divisional-chart table: choose a pack that has one, or switch the block off',
    );
    expect(md.ashtakavarga).toContain('This pack has no Ashtakavarga table');
    expect(md.rule_held).toContain('This pack has no rule table');
    expect(Object.keys(vedicVariables(run({}), 'en'))).toEqual([
      'grahas',
      'lagna',
      'houses',
      'dasha',
      'panchang',
    ]);
    expect(Object.keys(vedicVariables(run(ALL), 'en'))).toEqual([
      'grahas',
      'lagna',
      'houses',
      'dasha',
      'panchang',
      ...VEDIC_BLOCK_VARIABLES,
    ]);
  });
  it('the redactor does not read a run of digits in it as a telephone number, in any locale (a render with every block on, the keep_birth_data profile’s own text)', () => {
    const all = (payload: VedicPayload) =>
      ['en', 'zh-CN', 'zh-TW'].map((l) => vedicProvider.render(payload, l));
    for (const payload of [
      p(),
      p(ALL, probeInput(birthOf(), '2026-11-26T09:00:00+08:00'), saturnLater(11)),
      p(
        { ...ALL, rule_set: 'wide' },
        probeInput(birthOf(), '2026-11-26T09:00:00+08:00'),
        saturnLater(11),
      ),
      p(ALL, probeInput(birthOf({ location: undefined }))),
    ])
      for (const text of all(payload)) expect(stripPhones(text)).toBe(text);
  });
  it('the three locales render the blocks, and no word of the P2 lists is in the English text', () => {
    for (const l of ['en', 'zh-CN', 'zh-TW']) {
      const body = vedicProvider.render(p(), l);
      expect(body).toContain(l === 'en' ? 'Divisional charts' : l === 'zh-CN' ? '分盘' : '分盤');
      expect(body).not.toMatch(/会/);
    }
    const en = vedicVariables(p(), 'en');
    for (const k of VEDIC_BLOCK_VARIABLES) expect(p2Findings(en[k] ?? '', 'en')).toEqual([]);
  });
});
