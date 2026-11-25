// The aspect-pattern block (SPEC §12.4, MM.4b). Every fixture here is COMPUTED, not published: the longitudes are chosen so that a pattern is
// exact, near the orb, or just outside it (docs/handoffs/mm-4b-status.md, section 5, the reference detector); the geometry is the pack's own
// definition and no textbook was read. Aspects are found with the orbs of the active orb preset (modern: trine 8, square 7, sextile 5,
// quincunx 3, opposition 8), so a pattern has no orbs of its own.
import { afterEach, describe, expect, it } from 'vitest';
import { setEphemerisBackend } from './ephemeris.js';
import type { ProviderOptions } from './types.js';
import { type WesternAspect, type WesternNatal, westernFacts } from './western.js';
import {
  bodiesPack,
  born,
  chartInput,
  planetsAt,
  type Script,
  scripted,
} from './western-blocks-test-util.js';
import { DEFAULT_WESTERN_PATTERNS } from './western-defaults.js';
import { findPatterns, type PatternMember } from './western-patterns.js';

afterEach(() => setEphemerisBackend(null));

const asp = (a: string, b: string, aspect: string, orb = 0): WesternAspect => ({
  a,
  b,
  aspect,
  orb,
});
const ALL = new Set(['conjunction', 'sextile', 'square', 'trine', 'opposition', 'quincunx']);
const MAJOR = new Set(['conjunction', 'sextile', 'square', 'trine', 'opposition']);
const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio'] as const;
/** Members each in a sign of their own, so no stellium joins the result. */
const ids = (...xs: string[]): PatternMember[] =>
  xs.map((id, i) => ({ id, sign: SIGNS[i % SIGNS.length] ?? 'aries' }));
const names = (r: ReturnType<typeof findPatterns>) =>
  r.found.map((f) => `${f.pattern}:${f.bodies.join('+')}`);

describe('the detector over a list of aspects (pure)', () => {
  it("finds a grand trine once, whichever way its members are numbered, and names the aspects between them in the pack's edge order", () => {
    const aspects = [
      asp('a', 'b', 'trine', 0.5),
      asp('b', 'c', 'trine', 1),
      asp('a', 'c', 'trine', 2),
    ];
    const r = findPatterns(DEFAULT_WESTERN_PATTERNS, ids('a', 'b', 'c'), aspects, ALL);
    expect(names(r)).toEqual(['grand-trine:a+b+c']);
    expect(r.found[0]?.aspects).toEqual([aspects[0], aspects[1], aspects[2]]);
    expect(r.not_searched).toEqual([]);
  });

  it('a T-square is a pair in opposition and a third in square to both; the squares alone, or the opposition alone, are not one', () => {
    const t = [asp('a', 'b', 'opposition'), asp('a', 'c', 'square'), asp('b', 'c', 'square')];
    expect(names(findPatterns(DEFAULT_WESTERN_PATTERNS, ids('a', 'b', 'c'), t, ALL))).toEqual([
      't-square:a+b+c',
    ]);
    expect(
      names(findPatterns(DEFAULT_WESTERN_PATTERNS, ids('a', 'b', 'c'), t.slice(0, 2), ALL)),
    ).toEqual([]);
  });

  it('a grand cross hides the four T-squares inside it, and a kite hides its grand trine (judged on every match, so the order does not matter)', () => {
    const cross = [
      asp('a', 'b', 'square'),
      asp('b', 'c', 'square'),
      asp('c', 'd', 'square'),
      asp('a', 'd', 'square'),
      asp('a', 'c', 'opposition'),
      asp('b', 'd', 'opposition'),
    ];
    const four = ids('a', 'b', 'c', 'd');
    expect(names(findPatterns(DEFAULT_WESTERN_PATTERNS, four, cross, ALL))).toEqual([
      'grand-cross:a+b+c+d',
    ]);
    const reversed = {
      ...DEFAULT_WESTERN_PATTERNS,
      patterns: [...DEFAULT_WESTERN_PATTERNS.patterns].reverse(),
    };
    expect(names(findPatterns(reversed, four, cross, ALL))).toEqual(['grand-cross:a+b+c+d']);
    const kite = [
      asp('a', 'b', 'trine'),
      asp('b', 'c', 'trine'),
      asp('a', 'c', 'trine'),
      asp('d', 'a', 'opposition'),
      asp('d', 'b', 'sextile'),
      asp('d', 'c', 'sextile'),
    ];
    expect(names(findPatterns(DEFAULT_WESTERN_PATTERNS, four, kite, ALL))).toEqual([
      'kite:a+b+c+d',
    ]);
    // A grand trine elsewhere in the same chart is not inside the kite, so it stays.
    const both = [...kite, asp('e', 'f', 'trine'), asp('f', 'g', 'trine'), asp('e', 'g', 'trine')];
    expect(
      names(
        findPatterns(DEFAULT_WESTERN_PATTERNS, ids('a', 'b', 'c', 'd', 'e', 'f', 'g'), both, ALL),
      ).sort(),
    ).toEqual(['grand-trine:e+f+g', 'kite:a+b+c+d']);
  });

  it('lists a pattern that needs an aspect not in use as not searched, with the aspects it lacks, and does not look for it', () => {
    const yod = [asp('a', 'b', 'sextile'), asp('a', 'c', 'quincunx'), asp('b', 'c', 'quincunx')];
    expect(names(findPatterns(DEFAULT_WESTERN_PATTERNS, ids('a', 'b', 'c'), yod, ALL))).toEqual([
      'yod:a+b+c',
    ]);
    const r = findPatterns(DEFAULT_WESTERN_PATTERNS, ids('a', 'b', 'c'), yod, MAJOR);
    expect(r.found).toEqual([]);
    expect(r.not_searched).toEqual([
      { pattern: 'yod', reason: 'aspect_not_in_use', aspects: ['quincunx'] },
    ]);
    // Without the trine, the grand trine, the kite and the mystic rectangle cannot be found either.
    const noTrine = findPatterns(
      DEFAULT_WESTERN_PATTERNS,
      ids('a'),
      [],
      new Set(['sextile', 'square', 'opposition', 'quincunx']),
    );
    expect(noTrine.not_searched.map((n) => n.pattern)).toEqual([
      'grand-trine',
      'kite',
      'mystic-rectangle',
    ]);
  });

  it("a stellium is three or more bodies in one sign (the pack's number); two bodies, or three spread over signs, are none", () => {
    const inSign = (s: PatternMember['sign'], ...xs: string[]) => xs.map((id) => ({ id, sign: s }));
    const run = (m: PatternMember[]) => findPatterns(DEFAULT_WESTERN_PATTERNS, m, [], ALL).found;
    expect(run([...inSign('cancer', 'a', 'b', 'c', 'd'), ...inSign('libra', 'e')])).toEqual([
      { pattern: 'stellium', bodies: ['a', 'b', 'c', 'd'], aspects: [], sign: 'cancer' },
    ]);
    expect(run([...inSign('cancer', 'a', 'b'), ...inSign('leo', 'c')])).toEqual([]);
    expect(
      run([...inSign('cancer', 'a', 'b', 'c'), ...inSign('leo', 'd', 'e', 'f')]).map((f) => f.sign),
    ).toEqual(['cancer', 'leo']);
    const four = {
      ...DEFAULT_WESTERN_PATTERNS,
      clusters: DEFAULT_WESTERN_PATTERNS.clusters.map((c) => ({ ...c, min_bodies: 4 })),
    };
    expect(findPatterns(four, inSign('cancer', 'a', 'b', 'c'), [], ALL).found).toEqual([]);
  });
});

const PACK_IDS = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter'];
/** The first planets of the chart at these longitudes and no others (the pack lists only them), so no stray body forms an aspect. */
function chart(
  lons: number[],
  opts: ProviderOptions = {},
  extra: Partial<Script> = {},
  pack: Record<string, unknown> | null = null,
) {
  const { script, ids: used } = planetsAt(lons);
  setEphemerisBackend(scripted({ ...script, ...extra, lon: { ...script.lon, ...extra.lon } }));
  const p = westernFacts(chartInput(born()), {
    patterns: true,
    minor_aspects: true,
    chart_data: { ...bodiesPack(used), ...pack },
    ...opts,
  });
  const n = p.natal as Extract<WesternNatal, { status: 'ok' }>;
  if (n.patterns?.status !== 'ok') throw new Error(JSON.stringify(n.patterns));
  return { ...n.patterns, natal: n, payload: p };
}
const found = (r: { found: { pattern: string; bodies: string[] }[] }) =>
  r.found.map((f) => `${f.pattern}:${f.bodies.join('+')}`);

describe('the patterns block in a chart (fixtures COMPUTED, minor aspects on, modern orbs)', () => {
  it('grand trine: exact (10, 130, 250) and near (10, 130.5, 252)', () => {
    expect(found(chart([10, 130, 250]))).toEqual(['grand-trine:sun+moon+mercury']);
    const near = chart([10, 130.5, 252]);
    expect(found(near)).toEqual(['grand-trine:sun+moon+mercury']);
    expect(near.found[0]?.aspects.map((a) => a.orb)).toEqual([0.5, 1.5, 2]);
  });
  it('T-square: exact (0, 180, 90), near (0, 178, 92), and a miss (0, 180, 100: the arm is 10 off a square, the limit is 7)', () => {
    expect(found(chart([0, 180, 90]))).toEqual(['t-square:sun+moon+mercury']);
    expect(found(chart([0, 178, 92]))).toEqual(['t-square:sun+moon+mercury']);
    expect(found(chart([0, 180, 100]))).toEqual([]);
  });
  it('the orb edge is inclusive and rounded to 0.01 like the aspect orbs: an arm 7.00 off a square is in, 7.01 is out', () => {
    expect(found(chart([0, 180, 97]))).toEqual(['t-square:sun+moon+mercury']);
    expect(found(chart([0, 180, 97.01]))).toEqual([]);
    expect(found(chart([10, 130, 258]))).toEqual(['grand-trine:sun+moon+mercury']); // 8.00 off a trine
    expect(found(chart([10, 130, 258.01]))).toEqual([]);
  });
  it('grand cross (0, 90, 180, 270): the grand cross only, its four T-squares are hidden', () => {
    expect(found(chart([0, 90, 180, 270]))).toEqual(['grand-cross:sun+moon+mercury+venus']);
  });
  it('yod: exact (0, 60, 210) and near (0, 59, 208); with minor aspects off it is listed as not searched (aspect_not_in_use)', () => {
    expect(found(chart([0, 60, 210]))).toEqual(['yod:sun+moon+mercury']);
    expect(found(chart([0, 59, 208]))).toEqual(['yod:sun+moon+mercury']);
    const off = chart([0, 60, 210], { minor_aspects: false });
    expect(off.found).toEqual([]);
    expect(off.not_searched).toEqual([
      { pattern: 'yod', reason: 'aspect_not_in_use', aspects: ['quincunx'] },
    ]);
    expect(chart([0, 60, 210]).not_searched).toEqual([]);
  });
  it('kite (0, 120, 240, 180): the kite only, its grand trine is hidden', () => {
    expect(found(chart([0, 120, 240, 180]))).toEqual(['kite:sun+moon+mercury+venus']);
  });
  it('mystic rectangle (0, 60, 180, 240)', () => {
    expect(found(chart([0, 60, 180, 240]))).toEqual(['mystic-rectangle:sun+moon+mercury+venus']);
  });
  it('stellium (100, 104, 109, 112, 200): one, of the four bodies in Cancer, with its sign', () => {
    const r = chart([100, 104, 109, 112, 200]);
    expect(found(r)).toEqual(['stellium:sun+moon+mercury+venus']);
    expect(r.found[0]).toMatchObject({ sign: 'cancer', aspects: [] });
  });
  it('uses the aspects of the orb preset in use: moiety orbs find a grand trine that the modern orbs do not, and the yod is not searched there', () => {
    const lons = [0, 133, 250]; // 13 off a trine: outside 8, inside the moiety limit of Sun and Moon (7.5 + 6)
    expect(found(chart(lons))).toEqual([]);
    const trad = chart(lons, { orb_preset: 'traditional' });
    expect(found(trad)).toEqual(['grand-trine:sun+moon+mercury']);
    expect(trad.not_searched.map((n) => n.pattern)).toEqual(['yod']);
  });
  it('an orb override moves a pattern in or out, as it moves an aspect', () => {
    expect(found(chart([0, 180, 100], { orbs: { square: 10 } }))).toEqual([
      't-square:sun+moon+mercury',
    ]);
  });
  it('members are bodies, not angles: an Ascendant that closes a trine is not a member unless the pack says so', () => {
    const base = bodiesPack(['sun', 'moon', 'asc']);
    const angles = { lon: { sun: 10, moon: 130 }, asc: 250 };
    const run = (pack: Record<string, unknown>) => {
      setEphemerisBackend(scripted(angles));
      const n = westernFacts(chartInput(born(51.5)), {
        patterns: true,
        chart_data: { ...base, ...pack },
      }).natal as Extract<WesternNatal, { status: 'ok' }>;
      return found(n.patterns as never);
    };
    expect(run({})).toEqual([]);
    expect(run({ './patterns.yaml': { include_angles: true } })).toEqual([
      'grand-trine:sun+moon+asc',
    ]);
  });
  it('reads no place: it works with no birth place, with the place withheld, and on a backend without houses', () => {
    expect(found(chart([10, 130, 250], { withhold_place: true }))).toEqual([
      'grand-trine:sun+moon+mercury',
    ]);
    const noHouses = chart([10, 130, 250], {}, { noHouses: true });
    expect(found(noHouses)).toEqual(['grand-trine:sun+moon+mercury']);
    expect(noHouses.natal.houses).toEqual({ status: 'unavailable', reason: 'location_required' });
  });
  it("a pack's own pattern: a table of its own replaces the built-in one", () => {
    const own = {
      './patterns.yaml': {
        patterns: [
          {
            id: 'pair-of-trines',
            names: { en: 'Two trines' },
            nodes: ['x', 'y', 'z'],
            edges: [
              ['x', 'y', 'trine'],
              ['y', 'z', 'trine'],
            ],
            source: 'a test',
          },
        ],
      },
    };
    const r = chart([10, 130, 250, 5], {}, {}, own);
    expect(found(r)).toContain('pair-of-trines:sun+moon+mercury');
    expect(r.found.every((f) => f.pattern === 'pair-of-trines')).toBe(true); // no grand trine of the built-in table
    // An empty section is an absent one, as for the other tables: the built-in stellium stays.
    expect(Object.keys(r.payload.labels.patterns ?? {})).toEqual(['pair-of-trines', 'stellium']);
  });
  it("is deterministic, and its payload carries the pack's note and the names only while the block is on", () => {
    const a = chart([100, 104, 109, 112, 200]);
    const b = chart([100, 104, 109, 112, 200]);
    expect(JSON.stringify(a.payload)).toBe(JSON.stringify(b.payload));
    expect(a.source).toBe(DEFAULT_WESTERN_PATTERNS.source);
    expect(Object.keys(a.payload.labels.patterns ?? {})).toEqual([
      'grand-trine',
      't-square',
      'grand-cross',
      'yod',
      'kite',
      'mystic-rectangle',
      'stellium',
    ]);
    expect(a.payload.options).toMatchObject({ patterns: true });
    expect(a.payload.options).not.toHaveProperty('lots');
    expect(PACK_IDS.length).toBe(6);
  });
});
