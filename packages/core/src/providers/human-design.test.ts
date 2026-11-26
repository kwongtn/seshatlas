// Human Design provider (SPEC §12.12, MM.6). Every fixture here is a hand-worked integer calculation, a value computed by
// more than one path, or a test vector of unknown provenance; the name of each test says which. No value is published.
// The Swiss backend lives in apps/server, so core tests run on scripted stand-ins: a Sun that is linear in time (so the
// design moment is known exactly), astronomy-engine's own Sun (for the root finding on real motion) and scripted bodies.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ChartError, chartApplicability } from './chart.js';
import { BUILTIN, loadChartPack } from './chart-data-test-util.js';
import {
  type BodyResult,
  type EphemerisBackend,
  julianDay,
  msOfJulianDay,
  setEphemerisBackend,
} from './ephemeris.js';
import { astronomyEngineBackend } from './ephemeris-astronomy.js';
import {
  baseIndex,
  cellOf,
  deriveFacts,
  designMoment,
  HD_BODIES,
  type HumanDesignPayload,
  humanDesignData,
  humanDesignFacts,
} from './human-design.js';
import {
  BIRTH_MS,
  birthOf,
  brussels,
  brusselsInput,
  D,
  DAY,
  inputOf,
  P,
} from './human-design-test-util.js';
import { humanDesignProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import { norm360 } from './western-kernel.js';

afterEach(() => setEphemerisBackend(null));

const wrap180 = (x: number) => norm360(x + 180) - 180;
let pack: Awaited<ReturnType<typeof loadChartPack>>;
beforeAll(async () => {
  pack = await loadChartPack(BUILTIN('human-design-default'));
});
const opts = (extra: ProviderOptions = {}): ProviderOptions => ({
  chart_data: pack.data,
  chart_pack: pack.ref,
  ...extra,
});
const order = () => humanDesignData(pack.data).wheel.default?.order ?? [];
const cell = (lon: number, start = 302) => {
  const u = baseIndex(lon, start);
  const c = cellOf(u, order());
  return { u, label: `${c.gate}.${c.line}.${c.colour}.${c.tone}.${c.base}` };
};

// ---- an independent reference: exact integer arithmetic on micro-degrees, and its own copy of the wheel ----
const WHEEL = [
  41, 19, 13, 49, 30, 55, 37, 63, 22, 36, 25, 17, 21, 51, 42, 3, 27, 24, 2, 23, 8, 20, 16, 35, 45,
  12, 15, 52, 39, 53, 62, 56, 31, 33, 7, 4, 29, 59, 40, 64, 47, 6, 46, 18, 48, 57, 32, 50, 28, 44,
  1, 43, 14, 34, 9, 5, 26, 11, 10, 58, 38, 54, 61, 60,
];
/** `gate.line.colour.tone.base` of a longitude given to six decimals, by BigInt arithmetic (no float multiplication). */
function reference(lon: number): string {
  const micro = BigInt(Math.round(lon * 1e6));
  let a = (micro - 302_000_000n) % 360_000_000n;
  if (a < 0n) a += 360_000_000n;
  let u = Number((a * 192n) / 1_000_000n);
  const gate = WHEEL[Math.floor(u / 1080)];
  u %= 1080;
  const line = Math.floor(u / 180) + 1;
  u %= 180;
  const colour = Math.floor(u / 30) + 1;
  u %= 30;
  return `${gate}.${line}.${colour}.${Math.floor(u / 5) + 1}.${(u % 5) + 1}`;
}
const label = (c: HumanDesignPayload['birth'][number]) =>
  `${c.gate}.${c.line}.${c.colour}.${c.tone}.${c.base}`;
const short = (c: HumanDesignPayload['birth'][number]) => `${c.gate}.${c.line}`;

describe('a longitude to a cell (hand-worked, computed, not a published value)', () => {
  // a = norm360(lon - 302), u = floor(a * 192), gate index = u div 1080, then 180, 30 and 5 (SPEC 12.12; status 4.4).
  // wheel `default`: start 302.0, the first gate of the order is 41, the last is 60.
  const rows: [string, number, number, string][] = [
    // a = 0, u = 0: gate index 0 is gate 41, every remainder is 0
    ['302.0 is a gate boundary: the gate that starts there', 302.0, 0, '41.1.1.1.1'],
    // a = 359.999999, u = 69119 = 63 x 1080 + 1079: gate 60; 1079 = 5 x 180 + 179: line 6; 179 = 5 x 30 + 29: colour 6; 29 = 5 x 5 + 4: tone 6, base 5
    ['one cell below the start', 301.999999, 69119, '60.6.6.6.5'],
    // a = 5.625, u = 1080 = 1 x 1080 + 0: gate index 1 is gate 19 (a gate boundary belongs to the later gate)
    ['307.625, a gate boundary, is exact in binary', 307.625, 1080, '19.1.1.1.1'],
    // a = 5.624999, u = 1079 = 0 x 1080 + 1079: gate 41, line 6, colour 6, tone 6, base 5
    ['307.624999, just below it', 307.624999, 1079, '41.6.6.6.5'],
    // a = 0.9375, u = 180: gate 41; 180 = 1 x 180 + 0: line 2
    ['302.9375, a line boundary, is exact in binary', 302.9375, 180, '41.2.1.1.1'],
    // a = 0.9374, u = 179: gate 41, line 1; 179 = 5 x 30 + 29: colour 6, tone 6, base 5
    ['302.9374, just below it', 302.9374, 179, '41.1.6.6.5'],
    // a = 0.15625, u = 30: gate 41, line 1; 30 = 1 x 30 + 0: colour 2
    ['302.15625, a colour boundary, is exact in binary', 302.15625, 30, '41.1.2.1.1'],
    // a = 58, u = 11136 = 10 x 1080 + 336: gate index 10 is gate 25; 336 = 1 x 180 + 156: line 2; 156 = 5 x 30 + 6: colour 6; 6 = 1 x 5 + 1: tone 2, base 2
    ['0 degrees of Aries', 0, 11136, '25.2.6.2.2'],
    // a = 57.999999, u = 11135: the same gate; 335 = 1 x 180 + 155: line 2; 155 = 5 x 30 + 5: colour 6; 5 = 1 x 5 + 0: tone 2, base 1
    ['just below 0 degrees of Aries', 359.999999, 11135, '25.2.6.2.1'],
    // a = 238, u = 45696 = 42 x 1080 + 336: gate index 42 is gate 46 (10 + 32); the remainder is the same as for 0 degrees
    ['180 degrees, the opposite of 0', 180, 45696, '46.2.6.2.2'],
    // a = 315.151206, u = 60509 = 56 x 1080 + 29: gate index 56 is gate 26; 29 = 0 x 180 + 29: line 1; 29 = 0 x 30 + 29: colour 1; 29 = 5 x 5 + 4: tone 6, base 5
    ['the Sun of the Brussels vector', 257.151206, 60509, '26.1.1.6.5'],
  ];
  it.each(rows)('%s', (_n, lon, u, want) => {
    expect(cell(lon)).toEqual({ u, label: want });
    expect(reference(lon)).toBe(want);
  });

  it('cuts the tone and the base boundaries on the integer, where the decimal is not exact (computed, not a published value)', () => {
    const at = (u: number) => {
      const c = cellOf(u, order());
      return `${c.gate}.${c.line}.${c.colour}.${c.tone}.${c.base}`;
    };
    expect(at(4)).toBe('41.1.1.1.5'); // 4 = 0 x 5 + 4
    expect(at(5)).toBe('41.1.1.2.1'); // 5 = 1 x 5 + 0: the next tone starts at the fifth base
    expect(at(29)).toBe('41.1.1.6.5'); // 29 = 5 x 5 + 4
    expect(at(30)).toBe('41.1.2.1.1'); // the next colour
    expect(at(1080)).toBe('19.1.1.1.1');
    expect(at(69_119)).toBe('60.6.6.6.5');
  });

  it('is start-inclusive and wraps through 0 for a wheel start that is not 302 (computed, not a published value)', () => {
    // start 10: a = norm360(5 - 10) = 355, u = 68160 = 63 x 1080 + 120: gate 60, line 1 (120 = 0 x 180 + 120), colour 5, tone 1, base 1
    const u = baseIndex(5, 10);
    expect(u).toBe(68_160);
    expect(label({ body: 'sun', ...cellOf(u, order()) })).toBe('60.1.5.1.1');
    expect(baseIndex(10, 10)).toBe(0);
  });

  it('puts the Earth and the South Node half a wheel on: the same line, colour, tone and base, 32 gates on (computed, not a published value)', () => {
    for (const u of [0, 1, 11_136, 60_509, 69_119, 34_560]) {
      const a = cellOf(u, order());
      const b = cellOf((u + 34_560) % 69_120, order());
      const idx = (g: number) => order().indexOf(g);
      expect((idx(b.gate) - idx(a.gate) + 64) % 64).toBe(32);
      expect([b.line, b.colour, b.tone, b.base]).toEqual([a.line, a.colour, a.tone, a.base]);
    }
  });

  it('puts every one of the 69,120 bases in a valid cell, 1080 for each gate (computed, not a published value)', () => {
    const per = new Map<number, number>();
    for (let u = 0; u < 69_120; u++) {
      const c = cellOf(u, order());
      expect(c.line >= 1 && c.line <= 6 && c.colour >= 1 && c.colour <= 6 && c.tone >= 1).toBe(
        true,
      );
      expect(c.tone <= 6 && c.base >= 1 && c.base <= 5).toBe(true);
      per.set(c.gate, (per.get(c.gate) ?? 0) + 1);
    }
    expect(per.size).toBe(64);
    expect([...per.values()].every((n) => n === 1080)).toBe(true);
  });
});

describe('the profile and the cross follow from the Sun cell alone (computed over all 69,120 bases, not a published value)', () => {
  // The design Sun is the birth Sun minus 88 degrees = 88 x 192 = 16,896 bases (15 gates and 696 bases).
  it('gives exactly the 12 profiles of crosses.yaml, 16 gate steps for angle-1 and 15 for the others; 192 pairs, 128 quadruples', () => {
    const data = humanDesignData(pack.data);
    const rows = data.crosses.default?.profiles ?? [];
    const angle = new Map(rows.map((p) => [p.id, p.angle]));
    const idx = (g: number) => order().indexOf(g);
    const pairs = new Set<string>();
    const quads = new Set<string>();
    const profiles = new Set<string>();
    for (let u = 0; u < 69_120; u++) {
      const p = cellOf(u, order());
      const dU = (u - 16_896 + 69_120) % 69_120;
      const d = cellOf(dU, order());
      const profile = `${p.line}/${d.line}`;
      profiles.add(profile);
      const steps = (idx(p.gate) - idx(d.gate) + 64) % 64;
      expect(steps, `${u}`).toBe(angle.get(profile) === 'angle-1' ? 16 : 15);
      const e = cellOf((u + 34_560) % 69_120, order());
      const de = cellOf((dU + 34_560) % 69_120, order());
      pairs.add(`${p.gate} ${angle.get(profile)}`);
      quads.add([p.gate, e.gate, d.gate, de.gate].join(' '));
    }
    expect([...profiles].sort()).toEqual(rows.map((p) => p.id).sort());
    expect(rows).toHaveLength(12);
    expect(pairs.size).toBe(192);
    // angle-2 and angle-3 share the same four gates for one Sun gate: 64 x 3 pairs, 128 different quadruples
    expect(quads.size).toBe(128);
  });
});

// ---- the Brussels vector ----

describe('the Brussels 1992 vector (a test vector from an MIT test file, not a published value; every other value computed, not a published value)', () => {
  // The expected gate.line of 26 cells: a test vector from an MIT test file (free-human-design), provenance unknown.
  const EXPECT_P = '26.1 45.1 20.5 26.5 45.5 14.3 60.5 56.1 48.2 13.1 54.2 54.3 43.6'.split(' ');
  const EXPECT_D = '47.3 22.3 63.4 11.5 12.5 64.5 48.5 15.2 6.2 19.6 38.5 54.2 43.2'.split(' ');

  it('has the keys of SPEC 12.12 in order, then the approximate-time flag', () => {
    setEphemerisBackend(brussels());
    const p = humanDesignFacts(brusselsInput(), opts());
    expect(Object.keys(p)).toEqual([
      'design_instant',
      'birth',
      'design',
      'centres',
      'channels',
      'type_id',
      'authority_id',
      'profile',
      'definition_id',
      'cross',
      'library',
      'options',
      'pack',
      'approximate_time',
    ]);
    expect(p.birth.map((c) => c.body)).toEqual([...HD_BODIES]);
    expect(p.design.map((c) => c.body)).toEqual([...HD_BODIES]);
    expect(Object.keys(p.birth[0] ?? {})).toEqual([
      'body',
      'gate',
      'line',
      'colour',
      'tone',
      'base',
    ]);
    expect(p.library).toEqual({ name: 'scripted', version: '1' });
    expect(p.options).toEqual({ node: 'true', school: 'default' });
    expect(p.pack).toMatchObject({ pack: 'human-design-default@1.0.0', school: 'default' });
    expect(p.pack.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(p.approximate_time).toBe(false);
  });

  it('finds the design moment 1992-09-11T15:51:17.044Z, 88.322 days before the birth, to the whole millisecond', () => {
    setEphemerisBackend(brussels());
    const p = humanDesignFacts(brusselsInput(), opts());
    expect(p.design_instant).toBe('1992-09-11T15:51:17.044Z');
    expect((BIRTH_MS - Date.parse(p.design_instant)) / DAY).toBeCloseTo(88.322, 3);
  });

  it('gives the 26 cells: gate and line equal the vector, all five levels equal the BigInt reference', () => {
    setEphemerisBackend(brussels());
    const p = humanDesignFacts(brusselsInput(), opts());
    expect(p.birth.map(short)).toEqual(EXPECT_P);
    expect(p.design.map(short)).toEqual(EXPECT_D);
    const at = (t: Record<string, number>) => [
      t.sun,
      norm360((t.sun ?? 0) + 180),
      t.moon,
      t.true_node,
      norm360((t.true_node ?? 0) + 180),
      ...['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'].map(
        (b) => t[b],
      ),
    ];
    expect(p.birth.map(label)).toEqual(at(P).map((l) => reference(l ?? 0)));
    expect(p.design.map(label)).toEqual(at(D).map((l) => reference(l ?? 0)));
    // the worked cells of status 7.2: the Sun's design cell is 47.3 (colour 2, tone 5, base 4)
    expect(label(p.design[0] as HumanDesignPayload['birth'][number])).toBe('47.3.2.5.4');
    expect(label(p.birth[0] as HumanDesignPayload['birth'][number])).toBe('26.1.1.6.5');
  });

  it('derives the channels, centres, areas, type, authority, profile and cross (computed, not a published value)', () => {
    setEphemerisBackend(brussels());
    const p = humanDesignFacts(brusselsInput(), opts());
    // union of the gates: 6 11 12 13 14 15 19 20 22 26 38 43 45 47 48 54 56 60 63 64; both ends in it: 11-56, 12-22, 47-64
    expect(p.channels).toEqual(['11-56', '12-22', '47-64']);
    expect(p.centres).toEqual(['centre-1', 'centre-2', 'centre-3', 'centre-7']);
    expect(p.definition_id).toBe('definition-1');
    expect(p.type_id).toBe('type-4');
    expect(p.authority_id).toBe('authority-1');
    expect(p.profile).toBe('1/3');
    expect(p.cross).toEqual({ angle_id: 'angle-1', gates: [26, 45, 47, 22] });
    // both schools of the status agree on this chart
    for (const school of ['type-narrow', 'authority-by-channel']) {
      const q = humanDesignFacts(brusselsInput(), opts({ school }));
      expect([q.type_id, q.authority_id, q.options.school]).toEqual([
        'type-4',
        'authority-1',
        school,
      ]);
    }
  });

  it('takes the mean node when asked: the node cells move, the other cells and the design moment do not', () => {
    setEphemerisBackend(brussels());
    const t = humanDesignFacts(brusselsInput(), opts());
    const m = humanDesignFacts(brusselsInput(), opts({ node: 'mean' }));
    expect(m.options.node).toBe('mean');
    expect(m.design_instant).toBe(t.design_instant);
    const move = (a: HumanDesignPayload, i: number) => a.birth[i] && label(a.birth[i]);
    expect(move(m, 3)).toBe(reference(P.mean_node ?? 0));
    expect(move(m, 4)).toBe(reference(norm360((P.mean_node ?? 0) + 180)));
    expect(m.design[3] && label(m.design[3])).toBe(reference(D.mean_node ?? 0));
    expect(move(m, 3)).not.toBe(move(t, 3));
    for (const i of [0, 1, 2, 5, 6, 7, 8, 9, 10, 11, 12]) expect(move(m, i)).toBe(move(t, i));
  });

  it('flags an approximate time and still computes it', () => {
    setEphemerisBackend(brussels());
    const p = humanDesignFacts(
      inputOf(birthOf('1992-12-09T00:35:00+01:00', { time_known: 'approximate' })),
      opts(),
    );
    expect(p.approximate_time).toBe(true);
    expect(p.type_id).toBe('type-4');
  });
});

// ---- rules on a set of gates ----

describe('the rules on a set of gates (hand-worked from the tables, computed equal, not a published value)', () => {
  const d = () => humanDesignData(pack.data);
  const tables = (type: string, authority: string) => ({
    centres: d().centres.default as NonNullable<ReturnType<typeof d>['centres']['default']>,
    channels: d().channels.default as NonNullable<ReturnType<typeof d>['channels']['default']>,
    type: d().rules[type] as NonNullable<ReturnType<typeof d>['rules'][string]>,
    authority: d().rules[authority] as NonNullable<ReturnType<typeof d>['rules'][string]>,
  });
  const run = (gates: number[]) => ({
    wide: deriveFacts(tables('type-default', 'authority-by-type'), gates),
    narrow: deriveFacts(tables('type-narrow', 'authority-by-type'), gates),
    byChannel: deriveFacts(tables('type-default', 'authority-by-channel'), gates),
  });
  const all = Array.from({ length: 64 }, (_, i) => i + 1);
  // [name, active gates, channels, centres, areas, type default / type-narrow, authority by type / by channel]
  type Row = [string, number[], string, string, number, [string, string], [string, string]];
  const rows: Row[] = [
    [
      'R1 the school edge: the Sacral to the Throat',
      [20, 34],
      '20-34',
      '3 6',
      1,
      ['type-3', 'type-2'],
      ['authority-2', 'authority-2'],
    ],
    [
      'R2 the Heart reaches the Throat through the G centre',
      [1, 8, 25, 51],
      '1-8 25-51',
      '3 4 5',
      1,
      ['type-4', 'type-4'],
      ['authority-4', 'authority-5'],
    ],
    ['R3 no gate at all', [], '', '', 0, ['type-1', 'type-1'], ['authority-8', 'authority-8']],
    [
      'R4 two areas',
      [4, 63, 27, 50],
      '4-63 27-50',
      '1 2 6 8',
      2,
      ['type-2', 'type-2'],
      ['authority-2', 'authority-2'],
    ],
    [
      'R5 the four channels of 10, 20, 34 and 57',
      [10, 20, 34, 57],
      '10-20 10-34 10-57 20-34 20-57 34-57',
      '3 4 6 8',
      1,
      ['type-3', 'type-2'],
      ['authority-2', 'authority-2'],
    ],
    [
      'R6 all 64 gates',
      all,
      '',
      '1 2 3 4 5 6 7 8 9',
      1,
      ['type-3', 'type-3'],
      ['authority-1', 'authority-1'],
    ],
    [
      'R7 the Brussels union',
      [6, 11, 12, 13, 14, 15, 19, 20, 22, 26, 38, 43, 45, 47, 48, 54, 56, 60, 63, 64],
      '11-56 12-22 47-64',
      '1 2 3 7',
      1,
      ['type-4', 'type-4'],
      ['authority-1', 'authority-1'],
    ],
    ['R8 21-45', [21, 45], '21-45', '3 5', 1, ['type-4', 'type-4'], ['authority-4', 'authority-4']],
    ['R9 25-51', [25, 51], '25-51', '4 5', 1, ['type-5', 'type-5'], ['authority-5', 'authority-5']],
    ['R10 1-8', [1, 8], '1-8', '3 4', 1, ['type-5', 'type-5'], ['authority-6', 'authority-6']],
    [
      'R11 47-64',
      [47, 64],
      '47-64',
      '1 2',
      1,
      ['type-5', 'type-5'],
      ['authority-7', 'authority-7'],
    ],
    [
      'R12 three areas',
      [4, 63, 27, 50, 21, 45],
      '4-63 21-45 27-50',
      '1 2 3 5 6 8',
      3,
      ['type-3', 'type-3'],
      ['authority-2', 'authority-2'],
    ],
    [
      'R13 four areas',
      [4, 63, 27, 50, 21, 45, 19, 49],
      '4-63 19-49 21-45 27-50',
      '1 2 3 5 6 7 8 9',
      4,
      ['type-3', 'type-3'],
      ['authority-1', 'authority-1'],
    ],
    [
      'R14 26-44',
      [26, 44],
      '26-44',
      '5 8',
      1,
      ['type-5', 'type-5'],
      ['authority-3', 'authority-3'],
    ],
  ];
  it.each(rows)('%s', (_n, gates, channels, centres, areas, types, auths) => {
    const r = run(gates);
    const want = (xs: string) => xs.split(' ').filter(Boolean);
    if (_n.startsWith('R6')) expect(r.wide.channels).toHaveLength(36);
    else expect(r.wide.channels).toEqual(want(channels));
    expect(r.wide.centres).toEqual(want(centres).map((n) => `centre-${n}`));
    expect(r.wide.areas).toBe(areas);
    expect([r.wide.type_id, r.narrow.type_id]).toEqual(types);
    expect([r.wide.authority_id, r.byChannel.authority_id]).toEqual(auths);
  });

  it('answers by the first rule that holds, in the order of the table, whatever else holds', () => {
    // centre-7 and centre-6 are both defined (6-59 and 3-60 do not make 6 defined; 27-50 and 6-59 do): authority-1 first
    const r = deriveFacts(tables('type-default', 'authority-by-type'), [6, 59, 27, 50]);
    expect(r.centres).toEqual(['centre-6', 'centre-7', 'centre-8']);
    expect(r.authority_id).toBe('authority-1');
  });
});

describe('the rule walker against an independent hand-coded reference (3,000 gate sets from a fixed generator; computed, not a published value)', () => {
  // The reference is code, not data: the tests of the status (rulefix.ts) written out again with the centres as numbers
  // (head 1, ajna 2, throat 3, G 4, heart 5, sacral 6, solar plexus 7, spleen 8, root 9). It shares nothing with the walker.
  const CENTRES: number[][] = [
    [61, 63, 64],
    [4, 11, 17, 24, 43, 47],
    [8, 12, 16, 20, 23, 31, 33, 35, 45, 56, 62],
    [1, 2, 7, 10, 13, 15, 25, 46],
    [21, 26, 40, 51],
    [3, 5, 9, 14, 27, 29, 34, 42, 59],
    [6, 22, 30, 36, 37, 49, 55],
    [18, 28, 32, 44, 48, 50, 57],
    [19, 38, 39, 41, 52, 53, 54, 58, 60],
  ];
  const PAIRS: [number, number][] = [
    [1, 8],
    [2, 14],
    [3, 60],
    [4, 63],
    [5, 15],
    [6, 59],
    [7, 31],
    [9, 52],
    [10, 20],
    [10, 34],
    [10, 57],
    [11, 56],
    [12, 22],
    [13, 33],
    [16, 48],
    [17, 62],
    [18, 58],
    [19, 49],
    [20, 34],
    [20, 57],
    [21, 45],
    [23, 43],
    [24, 61],
    [25, 51],
    [26, 44],
    [27, 50],
    [28, 38],
    [29, 46],
    [30, 41],
    [32, 54],
    [34, 57],
    [35, 36],
    [37, 40],
    [39, 55],
    [42, 53],
    [47, 64],
  ];
  const centreOf = (g: number) => CENTRES.findIndex((c) => c.includes(g)) + 1;
  function reference(active: Set<number>) {
    const chans = PAIRS.filter(([a, b]) => active.has(a) && active.has(b));
    const defined = new Set(chans.flatMap(([a, b]) => [centreOf(a), centreOf(b)]));
    // areas by repeated merging of labels
    const label = new Map([...defined].map((c) => [c, c]));
    for (let again = true; again; ) {
      again = false;
      for (const [a, b] of chans) {
        const x = label.get(centreOf(a)) as number;
        const y = label.get(centreOf(b)) as number;
        if (x !== y) {
          for (const [c, l] of label) if (l === Math.max(x, y)) label.set(c, Math.min(x, y));
          again = true;
        }
      }
    }
    const linked = (from: number, to: number[]) =>
      defined.has(from) && to.some((t) => defined.has(t) && label.get(t) === label.get(from));
    const has = (a: number, b: number) =>
      chans.some(
        ([x, y]) =>
          (centreOf(x) === a && centreOf(y) === b) || (centreOf(x) === b && centreOf(y) === a),
      );
    const type = (wide: boolean) =>
      defined.size === 0
        ? 'type-1'
        : defined.has(6)
          ? linked(3, wide ? [9, 7, 5, 6] : [9, 7, 5])
            ? 'type-3'
            : 'type-2'
          : linked(3, [9, 7, 5])
            ? 'type-4'
            : 'type-5';
    const authority = (byChannel: boolean) => {
      const t = type(true);
      if (defined.size === 0) return 'authority-8';
      if (defined.has(7)) return 'authority-1';
      if (defined.has(6)) return 'authority-2';
      if (defined.has(8)) return 'authority-3';
      if (byChannel && has(5, 3)) return 'authority-4';
      if (byChannel && has(5, 4)) return 'authority-5';
      if (!byChannel && defined.has(5)) return t === 'type-4' ? 'authority-4' : 'authority-5';
      return linked(4, [3]) ? 'authority-6' : 'authority-7';
    };
    return {
      channels: chans.map(([a, b]) => `${a}-${b}`),
      centres: [...defined].sort((a, b) => a - b).map((c) => `centre-${c}`),
      areas: new Set(label.values()).size,
      wide: type(true),
      narrow: type(false),
      byType: authority(false),
      byChannel: authority(true),
    };
  }
  it('agrees with the data-driven walker on every set, for both type tables and both authority tables', () => {
    const d = humanDesignData(pack.data);
    const t = (type: string, authority: string) => ({
      centres: d.centres.default as NonNullable<typeof d.centres.default>,
      channels: d.channels.default as NonNullable<typeof d.channels.default>,
      type: d.rules[type] as NonNullable<(typeof d.rules)[string]>,
      authority: d.rules[authority] as NonNullable<(typeof d.rules)[string]>,
    });
    let x = 20261126;
    const next = (n: number) => {
      x = (x * 1103515245 + 12345) % 2147483648;
      return x % n;
    };
    const seen = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      const gates = new Set<number>();
      const pick = next(15); // from none to fourteen channels, so every number of areas occurs
      for (let k = 0; k < pick; k++) for (const g of PAIRS[next(36)] ?? []) gates.add(g);
      for (let k = next(7); k > 0; k--) gates.add(1 + next(64));
      const want = reference(gates);
      const wide = deriveFacts(t('type-default', 'authority-by-type'), gates);
      const narrow = deriveFacts(t('type-narrow', 'authority-by-type'), gates);
      const byChannel = deriveFacts(t('type-default', 'authority-by-channel'), gates);
      const got = {
        channels: wide.channels,
        centres: wide.centres,
        areas: wide.areas,
        wide: wide.type_id,
        narrow: narrow.type_id,
        byType: wide.authority_id,
        byChannel: byChannel.authority_id,
      };
      expect(got, [...gates].sort((a, b) => a - b).join(',')).toEqual(want);
      seen.add(`${want.areas} ${want.wide} ${want.byType}`);
    }
    // the sets reach every type, every number of areas from 0 to 3 (four is the fixture R13) and most authorities (the generator is fixed)
    expect(new Set([...seen].map((k) => k.split(' ')[1]))).toEqual(
      new Set(['type-1', 'type-2', 'type-3', 'type-4', 'type-5']),
    );
    const areas = new Set([...seen].map((k) => k.split(' ')[0]));
    for (const n of ['0', '1', '2', '3']) expect(areas.has(n), `${n} areas`).toBe(true); // four areas are the fixture R13
    expect(new Set([...seen].map((k) => k.split(' ')[2])).size).toBeGreaterThanOrEqual(6);
  });
});

// ---- the design moment on real motion ----

/** astronomy-engine's own Sun and planets with scripted nodes (a stand-in for Swiss; the design moment differs by about 18 s). */
function engineWithNodes(seen?: number[]): EphemerisBackend {
  return {
    id: 'engine+nodes',
    version: '1',
    data: 'astronomy-engine',
    body(q) {
      seen?.push(msOfJulianDay(q.jd));
      if (q.body === 'true_node' || q.body === 'mean_node')
        return { ok: true, lon: 100, lat: 0, speed: -0.05, mode: 'scripted' };
      return astronomyEngineBackend.body(q);
    },
    houses: () => ({ ok: false, reason: 'unsupported' }),
    ayanamsa: () => null,
  };
}
const sunLon = (be: EphemerisBackend, ms: number) => {
  const r = be.body({ body: 'sun', jd: julianDay(ms), ayanamsa: null });
  if (!r.ok) throw new Error('sun');
  return r;
};

describe('the design moment, two methods (computed on one backend; the Swiss instants are computed, not published values)', () => {
  // [birth UTC, design instant on the Swiss backend (status 7.3)]
  const rows: [string, string][] = [
    ['1992-12-08T23:35:00Z', '1992-09-11T15:51:17.044Z'],
    ['1990-01-03T12:00:00Z', '1989-10-08T03:53:01.601Z'],
    ['1990-07-04T12:00:00Z', '1990-04-04T07:09:56.802Z'],
    ['1990-04-20T12:00:00Z', '1990-01-22T10:36:05.594Z'], // the target wraps through 0
    ['2000-01-01T12:00:00Z', '1999-10-06T01:48:52.492Z'],
    ['1000-04-30T12:00:00Z', '1000-01-31T06:16:16.971Z'], // near the lower end of the span
    ['2999-12-31T12:00:00Z', '2999-10-04T08:43:30.974Z'], // the upper end
  ];
  it.each(rows)('birth %s', (birth, swiss) => {
    const be = engineWithNodes();
    const birthMs = Date.parse(birth);
    const found = designMoment(be, birthMs);
    const target = norm360(sunLon(be, birthMs).lon - 88);
    // method 1 (the finder): the Sun stands at its birth longitude minus 88 degrees within 1e-6 degree
    expect(Math.abs(wrap180(sunLon(be, found).lon - target))).toBeLessThan(1e-6);
    // method 2: a Newton iteration on the Sun's speed from 89.3 days before the birth, 12 steps
    let t = birthMs - 89.3 * DAY;
    for (let i = 0; i < 12; i++) {
      const r = sunLon(be, t);
      t -= (wrap180(r.lon - target) / r.speed) * DAY;
    }
    expect(Math.abs(Math.round(t) - found)).toBeLessThanOrEqual(1);
    // against the Swiss backend: astronomy-engine's Sun differs by a few arcseconds, so a few tens of seconds
    expect(Math.abs(found - Date.parse(swiss))).toBeLessThan(60_000);
    const days = (birthMs - found) / DAY;
    expect(days).toBeGreaterThan(86.5);
    expect(days).toBeLessThan(92.1);
  });

  it('is 86.6 to 92.0 days before the birth through a whole year of births (computed, not a published value)', () => {
    const be = engineWithNodes();
    let lo = 1e9;
    let hi = 0;
    for (let k = 0; k < 365; k += 5) {
      const b = Date.UTC(1990, 0, 1, 12) + k * DAY;
      const days = (b - designMoment(be, b)) / DAY;
      lo = Math.min(lo, days);
      hi = Math.max(hi, days);
    }
    expect(lo).toBeGreaterThan(86.5);
    expect(hi).toBeLessThan(92.1);
  });
});

describe('the supported years (SPEC 12.12: the birth and the design moment, 1000 to 3000)', () => {
  const at = (iso: string) => inputOf(birthOf(iso, { tz: 'UTC' }));
  const code = (iso: string, be: EphemerisBackend = engineWithNodes()) => {
    setEphemerisBackend(be);
    try {
      humanDesignFacts(at(iso), opts());
      return 'ok';
    } catch (e) {
      return e instanceof ChartError ? e.code : String(e);
    }
  };
  it('refuses a birth before the year 1000 and one after the year 3000', () => {
    expect(code('0999-12-31T23:59:59Z')).toBe('DATE_OUT_OF_RANGE');
    expect(code('3001-01-01T00:00:00Z')).toBe('DATE_OUT_OF_RANGE');
    expect(code('3000-12-31T23:59:59Z')).toBe('ok');
  });
  it('refuses a birth whose design moment falls before the year 1000, and accepts one whose design moment is inside', () => {
    expect(code('1000-02-15T12:00:00Z')).toBe('DATE_OUT_OF_RANGE'); // about 1 November 999
    expect(code('1000-03-20T12:00:00Z')).toBe('DATE_OUT_OF_RANGE'); // the window start is before 1000 and holds no crossing
    expect(code('1000-04-02T12:00:00Z')).toBe('ok'); // the window start is before 1000 but the crossing is inside
    expect(code('1000-04-30T12:00:00Z')).toBe('ok');
    setEphemerisBackend(engineWithNodes());
    const p = humanDesignFacts(at('1000-04-02T12:00:00Z'), opts());
    expect(p.design_instant.startsWith('1000-01-0')).toBe(true);
  });
  it('never asks the backend about an instant before the year 1000', () => {
    const seen: number[] = [];
    code('1000-03-20T12:00:00Z', engineWithNodes(seen));
    code('1000-04-02T12:00:00Z', engineWithNodes(seen));
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(Date.UTC(1000, 0, 1));
  });
});

// ---- typed states ----

describe('typed states: the code of ChartError and the applicability, each exact', () => {
  const fail = (input: ProviderInput, o: ProviderOptions = opts()) => {
    try {
      humanDesignFacts(input, o);
    } catch (e) {
      if (e instanceof ChartError) return e.code;
      throw e;
    }
    return 'ok';
  };
  const known = brusselsInput();
  it('needs a birth, and a time of day', () => {
    setEphemerisBackend(brussels());
    expect(fail(inputOf(null))).toBe('BIRTH_REQUIRED');
    expect(fail(inputOf(birthOf('1992-12-09T12:00:00+01:00', { time_known: 'date_only' })))).toBe(
      'BIRTH_TIME_UNKNOWN',
    );
    expect(fail(inputOf(birthOf('1992-12-09T12:00:00+01:00', { time_known: 'unknown' })))).toBe(
      'BIRTH_TIME_UNKNOWN',
    );
    expect(chartApplicability('human-design', { birth: null, gender: null })).toMatchObject({
      ok: false,
      code: 'BIRTH_REQUIRED',
    });
    expect(
      chartApplicability('human-design', {
        birth: birthOf('1992-12-09T12:00:00+01:00', { time_known: 'date_only' }),
        gender: null,
      }),
    ).toMatchObject({ ok: false, code: 'BIRTH_TIME_UNKNOWN' });
    // no gender and no place are read
    expect(
      chartApplicability('human-design', { birth: known.birth ?? null, gender: null }),
    ).toEqual({
      ok: true,
    });
  });
  it('refuses a node that is not true or mean (OPTION_INVALID) and a school the pack lacks (SCHOOL_UNKNOWN)', () => {
    setEphemerisBackend(brussels());
    expect(fail(known, opts({ node: 'bogus' as 'true' }))).toBe('OPTION_INVALID');
    expect(fail(known, opts({ school: 'nonexistent' }))).toBe('SCHOOL_UNKNOWN');
    expect(fail(known, opts({ school: 'type-narrow', node: 'mean' }))).toBe('ok');
  });
  it('refuses a missing or invalid pack (CHART_DATA_INVALID)', () => {
    setEphemerisBackend(brussels());
    expect(fail(known, {})).toBe('CHART_DATA_INVALID');
    expect(fail(known, { chart_data: { 'months.yaml': {} } })).toBe('CHART_DATA_INVALID');
    const broken = structuredClone(pack.data) as Record<string, Record<string, unknown>>;
    const f = Object.keys(broken).find((k) => k.endsWith('wheel.yaml')) ?? '';
    (broken[f] as { tables: { default: { start: number } } }).tables.default.start = 400;
    expect(fail(known, opts({ chart_data: broken }))).toBe('CHART_DATA_INVALID');
  });
  it('is EPHEMERIS_UNAVAILABLE without the lunar nodes (the default backend) and when one body fails; never a chart without them', () => {
    setEphemerisBackend(null);
    expect(fail(known)).toBe('EPHEMERIS_UNAVAILABLE');
    setEphemerisBackend(
      brussels({
        body: (q) =>
          q.body === 'pluto' ? { ok: false, reason: 'error' } : (brussels().body(q) as BodyResult),
      }),
    );
    expect(fail(known)).toBe('EPHEMERIS_UNAVAILABLE');
  });
  it('gives an angle_id of null, not an error, for a profile the pack table lacks', () => {
    setEphemerisBackend(brussels());
    const edited = structuredClone(pack.data) as Record<string, Record<string, unknown>>;
    const f = Object.keys(edited).find((k) => k.endsWith('crosses.yaml')) ?? '';
    const t = (edited[f] as { tables: { default: { profiles: { id: string }[] } } }).tables.default;
    t.profiles = t.profiles.filter((p) => p.id !== '1/3');
    const p = humanDesignFacts(brusselsInput(), opts({ chart_data: edited }));
    expect(p.profile).toBe('1/3');
    expect(p.cross).toEqual({ angle_id: null, gates: [26, 45, 47, 22] });
  });
});

// ---- determinism and the cache key ----

describe('determinism and the cache key', () => {
  it('gives a byte-identical payload and Markdown for the same inputs', async () => {
    setEphemerisBackend(brussels());
    const a = await humanDesignProvider.compute(brusselsInput(), opts());
    const b = await humanDesignProvider.compute(brusselsInput(), opts());
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    for (const locale of ['en', 'zh-CN', 'zh-TW'])
      expect(humanDesignProvider.render(a, locale)).toBe(humanDesignProvider.render(b, locale));
    expect(
      humanDesignProvider
        .render(a, 'en')
        .endsWith('Computed by human-design v1. This is a calculation, not an interpretation.'),
    ).toBe(true);
  });

  it('changes the key with the node, the school, the pack and the backend, and not with the place or the gender', () => {
    setEphemerisBackend(brussels());
    const key = (o: ProviderOptions, input = brusselsInput()) =>
      humanDesignProvider.cacheKey(input, o);
    const base = key(opts());
    expect(key(opts())).toBe(base);
    expect(key(opts({ node: 'mean' }))).not.toBe(base);
    expect(key(opts({ node: 'true' }))).toBe(base); // `true` is the default
    expect(key(opts({ school: 'type-narrow' }))).not.toBe(base);
    expect(key(opts({ school: 'authority-by-channel' }))).not.toBe(
      key(opts({ school: 'type-narrow' })),
    );
    expect(key(opts({ school: 'default' }))).toBe(base);
    const other = structuredClone(pack.data) as Record<string, Record<string, unknown>>;
    const f = Object.keys(other).find((k) => k.endsWith('wheel.yaml')) ?? '';
    (other[f] as { tables: { default: { start: number } } }).tables.default.start = 302.5;
    expect(key(opts({ chart_data: other }))).not.toBe(base);
    expect(key(opts({ chart_pack: 'human-design-default@1.0.1' }))).not.toBe(base);
    setEphemerisBackend(brussels({ version: '2' }));
    expect(key(opts())).not.toBe(base);
    setEphemerisBackend(brussels());
    const placed = inputOf(
      birthOf('1992-12-09T00:35:00+01:00', { location: { lat: 50.8, lon: 4.3 } }),
    );
    expect(key(opts(), { ...placed, gender: 'female' })).toBe(base);
    expect(key(opts(), inputOf(birthOf('1992-12-09T00:36:00+01:00')))).not.toBe(base);
  });

  it('builds a key without throwing for a bad option, a missing pack and a broken pack', () => {
    setEphemerisBackend(brussels());
    expect(() => humanDesignProvider.cacheKey(brusselsInput(), {})).not.toThrow();
    expect(() =>
      humanDesignProvider.cacheKey(brusselsInput(), opts({ school: 'nope' })),
    ).not.toThrow();
    expect(() =>
      humanDesignProvider.cacheKey(brusselsInput(), opts({ node: 'x' as 'true' })),
    ).not.toThrow();
    expect(() => humanDesignProvider.cacheKey(inputOf(null), opts())).not.toThrow();
  });

  it('is registered as an entity provider that needs a birth', () => {
    expect(humanDesignProvider).toMatchObject({
      id: 'human-design',
      version: '1',
      appliesTo: ['entity'],
      requires: ['birth'],
    });
  });
});

describe('the provider code (P1, P2, P4)', () => {
  const sources = ['human-design.ts', 'human-design-render.ts', 'chart-data-human-design.ts'].map(
    (f) => [f, readFileSync(join(import.meta.dirname, f), 'utf8')] as const,
  );
  it('imports no node: module and no network or crypto module, calls no random function and reads no clock', () => {
    for (const [f, src] of sources) {
      expect(src, f).not.toMatch(
        /from 'node:|from 'crypto'|Math\.random|Date\.now|new Date\(\)|fetch\(/,
      );
      expect(src, f).not.toMatch(/import\(/);
    }
  });
  it('holds no name of the tradition and none of its marks, in a string, a key or a comment', () => {
    const words =
      /generator|manifestor|projector|reflector|splenic|solar.plexus|\bajna\b|bodygraph|incarnation|\brave\b|jovian|not-self|\bstrategy\b|\bsignature\b/i;
    for (const [f, src] of sources) expect(src, f).not.toMatch(words);
  });
});
