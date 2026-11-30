// The Vedic dasha picture (MM.D wave 2, docs/handoffs/mm-diagrams-status.md 3.3), pure scene tests on the probe chart of mm-5a-status.md 7.4
// (1990-01-15 06:30 UT at Ayodhya, Lahiri, on the scripted ephemeris of `vedic-test-util.ts`; `computed, not a published value`).
// Phase 1 of the build: what needs a closed list that the wiring edits (the `vedic:*` terms of `terms.ts`, the kind row, the export strings,
// `sceneCarriesPlace`) is tested in the wiring; here the ids are checked against the lists this module exports.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { p2Findings } from '../guides/p2.js';
import { setEphemerisBackend } from '../providers/ephemeris.js';
import type { ProviderOptions } from '../providers/types.js';
import { type VedicPayload, vedicFacts } from '../providers/vedic.js';
import { birthOf, probeBackend, probeInput, vedicFiles } from '../providers/vedic-test-util.js';
import { stripPhones } from '../redaction/index.js';
import { createOutliner, type OutlineVariant, outlineMissing } from './outlines/index.js';
import {
  type Density,
  type RectNode,
  type Scene,
  type SceneNode,
  TERM_ID,
  type TextNode,
  walkNodes,
} from './scene.js';
import { sceneToSvg } from './svg.js';
import { isChartTerm, sceneTerms } from './terms.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';
import {
  buildVedicDashaInputScene,
  buildVedicDashaScene,
  DASHA_FRAME,
  dashaDate,
  dashaDepth,
  MAX_PERIODS,
  VEDIC_DASHA_LORD_TERMS,
  VEDIC_DASHA_MARKS,
  VEDIC_DASHA_TERMS,
  type VedicDashaInput,
  type VedicDashaNode,
  vedicDashaMarks,
  vedicDashaNavigate,
  vedicDashaOf,
  vedicDashaRows,
} from './vedic-dasha.js';
import {
  VEDIC_DASHA_STRINGS_EN as EN,
  VEDIC_DASHA_HEADER_EN,
  VEDIC_DASHA_HEADER_ZH_TW,
  vedicDashaHeaderWords,
  vedicDashaWords,
  VEDIC_DASHA_STRINGS_ZH_CN as ZH,
  VEDIC_DASHA_STRINGS_ZH_TW as ZH_TW,
} from './vedic-dasha-strings.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const DENSITIES: readonly Density[] = ['glyphs', 'labelled', 'full'];
const COMPUTED = 'computed, not a published value';
/** The 会 of the Chinese lint, written as an escape so that this file does not hold the character. */
const HUI = ['会', '會'];
const DAY = 86_400_000;

// ---- the probe chart --------------------------------------------------------------------------------------------------------

const REF = 'vedic-default@1.0.0';
function facts(extra: ProviderOptions = {}, noPlace = false): VedicPayload {
  setEphemerisBackend(probeBackend());
  try {
    const input = noPlace ? probeInput(birthOf({ location: undefined })) : probeInput();
    return structuredClone(
      vedicFacts(input, { chart_data: vedicFiles(), chart_pack: REF, ...extra }),
    );
  } finally {
    setEphemerisBackend(null);
  }
}
afterEach(() => setEphemerisBackend(null));

const LATER = { as_of: '2026-11-26T09:00:00Z' };
let later: VedicPayload; // Vimshottari, three levels, Rahu running at level 1 on 2026-11-26
let atBirth: VedicPayload; // as of the birth instant: Venus, Jupiter, Ketu
let yogini: VedicPayload;
let outside: VedicPayload; // as of 2100: no period runs
let five: VedicPayload;
beforeAll(() => {
  later = facts(LATER);
  atBirth = facts();
  yogini = facts({ school: 'yogini' });
  outside = facts({ as_of: '2100-01-01T00:00:00Z' });
  five = facts({ ...LATER, dasha_levels: 5 });
});

const VIMSHOTTARI: Readonly<Record<string, number>> = {
  ketu: 7,
  venus: 20,
  sun: 6,
  moon: 10,
  mars: 7,
  rahu: 18,
  jupiter: 16,
  saturn: 19,
  mercury: 17,
};
const YOGINI: Readonly<Record<string, number>> = {
  mangala: 1,
  pingala: 2,
  dhanya: 3,
  bhramari: 4,
  bhadrika: 5,
  ulka: 6,
  siddha: 7,
  sankata: 8,
};

const must = (s: Scene | null): Scene => {
  if (!s) throw new Error('no scene');
  return s;
};
const build = (p: VedicPayload, o: { density?: Density; language?: string; label?: string } = {}) =>
  must(buildVedicDashaScene(p, o));
const inputOf = (p: VedicPayload): VedicDashaInput => {
  const i = vedicDashaOf(p);
  if (!i) throw new Error('no dasha');
  return i;
};
const all = (s: Pick<Scene, 'layers'>): SceneNode[] => [...walkNodes(s.layers)];
const texts = (s: Scene): TextNode[] => all(s).filter((n): n is TextNode => n.type === 'text');
const node = (s: Scene, key: string): SceneNode => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};
const frame = (s: Scene, key: string): RectNode => node(s, `${key}.frame`) as RectNode;
const frames = (s: Scene, level: number): RectNode[] =>
  all(s).filter(
    (n): n is RectNode =>
      n.type === 'rect' &&
      n.key.startsWith('vedic.dasha.period.') &&
      n.key.endsWith('.frame') &&
      n.key.split('.').length === 3 + level + 1,
  );
const ms = (iso: string) => Date.parse(iso);
const NEUTRAL = new Set(['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face']);
/** The place pattern of the export route's fail-closed scan, copied from `apps/server/src/context/charts-export-scene.ts` (PLACE_KEY): core cannot import the server. */
const PLACE_KEY =
  /^western\.(angles?|houses?)(\.|$)|^vedic\.north\.|^vedic\.south\.mark\.asc(\.|$)|(^|\.)(asc|mc|dsc|ic|vertex)(\.|$)/;
const carriesPlace = (s: Scene): boolean =>
  s.layers.some((l) => l.name === 'houses' || l.name === 'angles') ||
  all(s).some((n) => PLACE_KEY.test(n.key));

// ---- the adapter and the rows --------------------------------------------------------------------------------------------------

describe('vedicDashaOf and vedicDashaRows: the payload as the picture reads it', () => {
  it('keeps the payload’s numbers exactly: the balance, the year length, the levels and every instant', () => {
    const d = later.dasha;
    const i = inputOf(later);
    expect(i.system).toBe('vimshottari');
    expect(i.balance).toEqual(d.balance);
    expect(i.balance.years).toBeCloseTo(8.635929, 5); // the probe's worked value (vedic.test.ts): computed, not a published value
    expect(i.yearLength).toEqual({ id: 'sidereal', days: 365.256364 });
    expect(i.levels).toBe(3);
    expect(i.periods.map((p) => p.lord)).toEqual(d.periods.map((p) => p.lord));
    expect(i.periods.map((p) => [p.start, p.end])).toEqual(d.periods.map((p) => [p.start, p.end]));
    expect(i.running?.chain.map((c) => [c.level, c.lord])).toEqual([
      [1, 'rahu'],
      [2, 'saturn'],
      [3, 'saturn'],
    ]);
  });

  it('names a lord by the payload’s labels, and by the key when the labels have none', () => {
    expect(inputOf(later).periods.map((p) => p.name)).toEqual([
      'Venus',
      'Sun',
      'Moon',
      'Mars',
      'Rahu',
      'Jupiter',
      'Saturn',
      'Mercury',
      'Ketu',
    ]);
    const bare = structuredClone(later);
    bare.labels.lord = {};
    expect(inputOf(bare).periods[0]?.name).toBe('venus');
  });

  it('reads no place: the Ascendant, the houses, the grahas and the panchang are never touched, and `labels.lord` is never enumerated', () => {
    const poisoned = structuredClone(later);
    for (const k of ['lagna', 'houses', 'grahas', 'panchang'] as const)
      Object.defineProperty(poisoned, k, {
        get() {
          throw new Error(`the dasha picture read ${k}`);
        },
      });
    const seen: string[] = [];
    poisoned.labels.lord = new Proxy(later.labels.lord, {
      ownKeys() {
        throw new Error('labels.lord was enumerated');
      },
      get(t, k) {
        if (typeof k === 'string') seen.push(k);
        return Reflect.get(t, k);
      },
    });
    const scene = build(poisoned, { density: 'full' });
    expect(scene.layers.length).toBeGreaterThan(0);
    expect(new Set(seen)).toEqual(new Set(Object.keys(VIMSHOTTARI)));
  });

  it('is the same scene with the place, without it and with it withheld: the dasha block is place-free (vedic.test.ts holds `p.dasha` equal)', () => {
    const base = JSON.stringify(build(facts(LATER), { density: 'full' }));
    expect(JSON.stringify(build(facts(LATER, true), { density: 'full' }))).toBe(base);
    expect(
      JSON.stringify(build(facts({ ...LATER, withhold_place: true }), { density: 'full' })),
    ).toBe(base);
  });

  it('is null for a payload with no dasha, and for an input that is not a dasha', () => {
    expect(vedicDashaOf(null as unknown as VedicPayload)).toBeNull();
    expect(
      buildVedicDashaScene({ ...later, dasha: undefined } as unknown as VedicPayload),
    ).toBeNull();
    const none = structuredClone(later);
    none.dasha.periods = [];
    expect(buildVedicDashaScene(none)).toBeNull();
    const bad = inputOf(later);
    const reversed = { ...bad, periods: [{ ...bad.periods[0], end: bad.periods[0]?.start }] };
    expect(buildVedicDashaInputScene(reversed as VedicDashaInput)).toBeNull();
    expect(
      buildVedicDashaInputScene({ ...bad, balance: { years: Number.NaN, days: 1 } }),
    ).toBeNull();
    expect(buildVedicDashaInputScene({ ...bad, levels: 6 })).toBeNull();
  });

  it('gives the table twin one row per period, parent first, with the running ones told by the chain', () => {
    const rows = vedicDashaRows(inputOf(later));
    expect(rows).toHaveLength(819);
    expect(rows.slice(0, 3).map((r) => [r.level, r.path.join('.'), r.lord])).toEqual([
      [1, '0', 'venus'],
      [2, '0.0', 'venus'],
      [3, '0.0.0', 'venus'],
    ]);
    const running = rows.filter((r) => r.running);
    expect(running.map((r) => [r.level, r.lord])).toEqual([
      [1, 'rahu'],
      [2, 'saturn'],
      [3, 'saturn'],
    ]);
    for (const r of rows) {
      expect(Number.isInteger(r.level)).toBe(true);
      expect(r.start).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
      expect(dashaDate(r.start)).toMatch(/^\d{4}-\d\d-\d\d$/);
    }
    expect(dashaDate('not a date')).toBe('not a date');
    expect(vedicDashaRows(inputOf(outside)).some((r) => r.running)).toBe(false);
  });
});

// ---- the geometry --------------------------------------------------------------------------------------------------------------

describe('every period is drawn, as wide as its years', () => {
  it('has a frame for every period of the tree, at the right level, for the three levels the payload holds', () => {
    const s = build(later);
    const rows = vedicDashaRows(inputOf(later));
    expect([1, 2, 3].map((l) => frames(s, l).length)).toEqual([9, 81, 729]);
    for (const r of rows) expect(frame(s, `vedic.dasha.period.${r.path.join('.')}`)).toBeDefined();
    // the same at every density: the density changes the words, not the bars
    for (const density of DENSITIES) expect(frames(build(later, { density }), 3)).toHaveLength(729);
  });

  it('draws level 1 of Vimshottari with widths proportional to 7, 20, 6, 10, 7, 18, 16, 19 and 17 years of 120 (exact arithmetic, to the rounding of a coordinate)', () => {
    const s = build(later);
    const lords = later.dasha.periods.map((p) => p.lord);
    const bars = frames(s, 1);
    expect(bars.reduce((t, r) => t + r.w, 0)).toBeCloseTo(DASHA_FRAME.barW, 6);
    expect(bars[0]?.x).toBe(DASHA_FRAME.left);
    bars.forEach((r, i) => {
      expect(
        Math.abs(r.w / DASHA_FRAME.barW - (VIMSHOTTARI[lords[i] as string] as number) / 120),
      ).toBeLessThan(3e-5);
      if (i > 0) expect(r.x).toBe((bars[i - 1] as RectNode).x + (bars[i - 1] as RectNode).w);
    });
  });

  it('draws the second and the third level in the same scale: each child is its parent’s width times its years over 120, and the children tile the parent', () => {
    const s = build(later);
    const d = later.dasha;
    const check = (ps: VedicPayload['dasha']['periods'], path: number[]) => {
      ps.forEach((p, i) => {
        const here = [...path, i];
        const parent = frame(s, `vedic.dasha.period.${here.join('.')}`);
        if (!p.sub) return;
        let at = parent.x;
        p.sub.forEach((c, j) => {
          const r = frame(s, `vedic.dasha.period.${[...here, j].join('.')}`);
          expect(Math.abs(r.w - (parent.w * (VIMSHOTTARI[c.lord] as number)) / 120)).toBeLessThan(
            0.011,
          );
          expect(Math.abs(r.x - at)).toBeLessThan(0.011);
          at = r.x + r.w;
        });
        expect(Math.abs(at - (parent.x + parent.w))).toBeLessThan(0.011);
        check(p.sub, here);
      });
    };
    check(d.periods, []);
  });

  it('draws the widths from the periods’ own spans for every system and every year length: Yogini (8 lords, 36 years) and the savana year', () => {
    for (const [p, years, total] of [
      [yogini, YOGINI, 36],
      [facts({ year_length: 'savana', ...LATER }), VIMSHOTTARI, 120],
    ] as const) {
      const s = build(p);
      const bars = frames(s, 1);
      expect(bars).toHaveLength(Object.keys(years).length);
      p.dasha.periods.forEach((x, i) => {
        const w = (bars[i] as RectNode).w;
        expect(Math.abs(w / DASHA_FRAME.barW - (years[x.lord] as number) / total)).toBeLessThan(
          3e-5,
        );
        // and the span of the dates is the years in days of the payload's own year length
        const span = (ms(x.end) - ms(x.start)) / (p.dasha.year_length.days * DAY);
        expect(span).toBeCloseTo(years[x.lord] as number, 4);
      });
    }
    expect(yogini.dasha.system).toBe('yogini');
    expect(frames(build(yogini), 2)).toHaveLength(64);
  });

  it('draws fewer levels when the payload has fewer, and the three of the tree when it asks for 4 or 5', () => {
    for (const [levels, counts] of [
      [1, [9, 0, 0]],
      [2, [9, 81, 0]],
      [3, [9, 81, 729]],
      [4, [9, 81, 729]],
      [5, [9, 81, 729]],
    ] as const) {
      const p = facts({ ...LATER, dasha_levels: levels });
      const s = build(p);
      expect(
        [1, 2, 3].map((l) => frames(s, l).length),
        `levels ${levels}`,
      ).toEqual(counts);
      expect(dashaDepth(inputOf(p))).toBe(Math.min(3, levels));
    }
    // levels 4 and 5 are in the running list only, with the tab's own words, and the picture says how many levels the bars show
    const s = build(five, { density: 'labelled' });
    expect(
      texts(s).filter((t) => t.key.endsWith('.note') && t.key.includes('chain.')),
    ).toHaveLength(2);
    expect(texts(s).some((t) => t.text === 'The bars show levels 1 to 3 of 5')).toBe(true);
    expect(texts(build(later)).some((t) => t.key === 'vedic.dasha.note.bars')).toBe(false);
  });

  it('caps the periods drawn: a table of 20 lords draws two levels (420 of 8,420), never past the scene’s limits', () => {
    const ring = Array.from({ length: 20 }, (_, i) => `l${i}`);
    const T0 = Date.UTC(2000, 0, 1);
    const tree = (start: number, end: number, level: number): VedicDashaNode[] =>
      ring.map((lord, i) => {
        const a = start + ((end - start) * i) / 20;
        const b = start + ((end - start) * (i + 1)) / 20;
        return {
          lord,
          name: lord.toUpperCase(),
          start: `${new Date(a).toISOString().slice(0, 19)}Z`,
          end: `${new Date(b).toISOString().slice(0, 19)}Z`,
          ...(level < 3 ? { sub: tree(a, b, level + 1) } : {}),
        };
      });
    const input: VedicDashaInput = {
      system: 'twenty',
      yearLength: { id: 'sidereal', days: 365.25 },
      birthLord: 'l0',
      balance: { years: 1.5, days: 547.875 },
      levels: 3,
      periods: tree(T0, T0 + 20 * 365.25 * DAY * 20, 1),
      running: null,
    };
    expect(dashaDepth(input)).toBe(2);
    expect(MAX_PERIODS).toBe(1000);
    const s = must(buildVedicDashaInputScene(input));
    expect([1, 2, 3].map((l) => frames(s, l).length)).toEqual([20, 400, 0]);
    expect(all(s).length).toBeLessThan(5000);
    expect(() => sceneToSvg(s, { mode: 'file', theme: 'light' })).not.toThrow();
    // Vimshottari at three levels is inside the budget: 819 periods, a scene of about 1,700 nodes
    expect(all(build(later)).length).toBeLessThan(2500);
  });
});

// ---- the running period and the marker -------------------------------------------------------------------------------------

describe('the running period is told by a heavier outline and the word, never by hue', () => {
  const cases: [string, VedicPayload][] = [];
  beforeAll(() => {
    cases.push(['2026-11-26', later], ['the birth instant', atBirth], ['five levels', five]);
  });

  it('puts the as-of marker inside the running period of level 1, at the instant’s own place on the bar', () => {
    for (const [where, p] of cases) {
      const s = build(p);
      const line = node(s, 'vedic.dasha.running.asof.line');
      if (line.type !== 'line') throw new Error('no line');
      const T0 = ms(p.dasha.periods[0]?.start as string);
      const T1 = ms(p.dasha.periods[8]?.end as string);
      const at = ms(p.dasha.running?.as_of as string);
      expect(
        Math.abs(line.x1 - (DASHA_FRAME.left + (DASHA_FRAME.barW * (at - T0)) / (T1 - T0))),
        where,
      ).toBeLessThan(0.011);
      expect(line.x1).toBe(line.x2);
      const i = p.dasha.periods.findIndex((x) => x.lord === p.dasha.running?.chain[0]?.lord);
      const run = frame(s, `vedic.dasha.period.${i}`);
      expect(line.x1, where).toBeGreaterThanOrEqual(run.x);
      expect(line.x1, where).toBeLessThanOrEqual(run.x + run.w);
    }
  });

  it('finds the period of every drawn level of the chain (an exact match of lord and instants), and outlines it with the heavy stroke over the same box', () => {
    for (const [where, p] of cases) {
      const s = build(p);
      const chain = (p.dasha.running?.chain ?? []).filter((c) => c.level <= 3);
      expect(chain.length, where).toBeGreaterThan(0);
      const rows = vedicDashaRows(inputOf(p)).filter((r) => r.running);
      expect(
        rows.map((r) => r.level),
        where,
      ).toEqual(chain.map((c) => c.level));
      for (const c of chain) {
        const o = node(s, `vedic.dasha.running.outline.${c.level}`);
        const row = rows.find((r) => r.level === c.level) as {
          path: readonly number[];
          start: string;
        };
        expect(row.start).toBe(c.start);
        const f = frame(s, `vedic.dasha.period.${row.path.join('.')}`);
        expect(o).toMatchObject({
          type: 'rect',
          x: f.x,
          y: f.y,
          w: f.w,
          h: f.h,
          tone: 'ink',
          width: 3,
        });
        // heavier than every frame
        expect(
          Math.max(
            ...all(s)
              .filter((n): n is RectNode => n.type === 'rect' && n.key.endsWith('.frame'))
              .map((r) => r.width ?? 0),
          ),
        ).toBeLessThan(3);
      }
      // levels 4 and 5 have a row in the list and no outline (there is no bar for them)
      expect(all(s).filter((n) => n.key.startsWith('vedic.dasha.running.outline.'))).toHaveLength(
        chain.length,
      );
    }
  });

  it('tells the running period by the word as well: the list is headed "Running periods" and names every level of the chain', () => {
    const s = build(five);
    expect(texts(s).find((t) => t.key === 'vedic.dasha.running.title')?.text).toBe(
      'Running periods',
    );
    const names = [1, 2, 3, 4, 5].map(
      (l) => (node(s, `vedic.dasha.running.chain.${l}.name`) as TextNode).text,
    );
    expect(names).toEqual(five.dasha.running?.chain.map((c) => five.labels.lord[c.lord]));
    // and the running lord of level 1 is bold in its bar
    const run = five.dasha.periods.findIndex((x) => x.lord === five.dasha.running?.chain[0]?.lord);
    expect((node(s, `vedic.dasha.period.${run}.name`) as TextNode).weight).toBe('bold');
    const other = run === 0 ? 1 : 0;
    expect((node(s, `vedic.dasha.period.${other}.name`) as TextNode).weight).toBeUndefined();
  });

  it('says so when no period runs: no marker, no outline, the typed sentence, and the same bars', () => {
    expect(outside.dasha.running).toBeNull();
    const s = build(outside);
    expect(all(s).some((n) => n.key.startsWith('vedic.dasha.running.asof'))).toBe(false);
    expect(all(s).some((n) => n.key.startsWith('vedic.dasha.running.outline.'))).toBe(false);
    expect(texts(s).find((t) => t.key === 'vedic.dasha.running.none')?.text).toBe(EN.none);
    expect(s.desc).toContain(EN.none);
    expect(frames(s, 1)).toHaveLength(9);
    // at the density glyphs there is no list, so no sentence either
    expect(all(build(outside, { density: 'glyphs' })).some((n) => n.key.includes('running'))).toBe(
      false,
    );
  });
});

// ---- the balance -----------------------------------------------------------------------------------------------------------------

describe('the balance of the first period is the payload’s own numbers', () => {
  it('labels the years exactly as the payload gives them, and the days at the density full, from the birth to the end of the first period', () => {
    const b = later.dasha.balance;
    const s = build(later, { density: 'full' });
    expect(texts(s).find((t) => t.key === 'vedic.dasha.balance.years')?.text).toBe(
      `Balance at birth: ${b.years} years`,
    );
    expect(texts(s).find((t) => t.key === 'vedic.dasha.balance.days')?.text).toBe(`${b.days} days`);
    expect(texts(build(later)).some((t) => t.key === 'vedic.dasha.balance.days')).toBe(false);
    expect(
      all(build(later, { density: 'glyphs' })).some((n) => n.key.startsWith('vedic.dasha.balance')),
    ).toBe(false);
    expect(s.desc).toContain(`Balance at birth: ${b.years} years, ${b.days} days.`);
    // the bracket spans exactly the balance, in days, of the first bar: from the birth to the end of period 1
    const bar = frame(s, 'vedic.dasha.period.0');
    const bracket = node(s, 'vedic.dasha.balance.bracket');
    if (bracket.type !== 'line') throw new Error('no line');
    expect(bracket.x2).toBeCloseTo(bar.x + bar.w, 2);
    const first = later.dasha.periods[0];
    const span = ms(first?.end as string) - ms(first?.start as string);
    const expected = (bar.w * b.days * DAY) / span;
    expect(Math.abs(bracket.x2 - bracket.x1 - expected)).toBeLessThan(0.011);
    // no months and no total anywhere
    expect(s.desc.toLowerCase()).not.toContain('month');
    expect(s.desc.toLowerCase()).not.toContain('total');
  });
});

// ---- no hue, no meaning ----------------------------------------------------------------------------------------------------

describe('neutral by construction', () => {
  it('uses neutral tones only, the three layers of the closed list, the six node types, and no halo', () => {
    for (const p of [later, atBirth, yogini, outside])
      for (const density of DENSITIES) {
        const s = build(p, { density });
        expect(s.layers.map((l) => l.name)).toEqual(['background', 'grid', 'cycles']);
        for (const n of all(s)) {
          expect(['g', 'path', 'line', 'circle', 'rect', 'text']).toContain(n.type);
          if (n.type !== 'g') expect(NEUTRAL.has(n.tone), `${n.key} ${n.tone}`).toBe(true);
          if ('fill' in n && n.fill) expect(NEUTRAL.has(n.fill), `${n.key} fill`).toBe(true);
          if (n.type === 'text') expect(n.halo).toBeUndefined();
        }
      }
  });

  it('draws every period the same: one fill, and a stroke that depends on the level and never on the lord', () => {
    const s = build(later);
    const kinds = new Set<string>();
    for (const level of [1, 2, 3])
      for (const r of frames(s, level)) kinds.add(`${level} ${r.tone} ${r.fill} ${r.width}`);
    expect([...kinds].sort()).toEqual([
      '1 line.strong face 1.5',
      '2 line face 0.75',
      '3 line face 0.5',
    ]);
  });

  it('names no lord in a key (a key is the path in the tree), and no key is the place’s: the export route’s fail-closed scan finds nothing', () => {
    for (const p of [later, yogini, five])
      for (const density of DENSITIES) {
        const s = build(p, { density });
        const lords = new Set(p.dasha.periods.map((x) => x.lord));
        for (const n of all(s)) {
          expect(
            n.key.split('.').some((seg) => lords.has(seg)),
            n.key,
          ).toBe(false);
          expect(PLACE_KEY.test(n.key), n.key).toBe(false);
        }
        expect(carriesPlace(s)).toBe(false);
        expect(s.layers.some((l) => l.name === 'houses' || l.name === 'angles')).toBe(false);
      }
  });

  it('keeps every key inside the closed list of mark families (`vedic.` + one of VEDIC_DASHA_MARKS)', () => {
    expect(VEDIC_DASHA_MARKS).toEqual([
      'dasha.background',
      'dasha.caption',
      'dasha.level',
      'dasha.period',
      'dasha.balance',
      'dasha.running',
      'dasha.note',
    ]);
    for (const p of [later, five, outside])
      for (const density of DENSITIES)
        for (const n of all(build(p, { density })))
          expect(
            VEDIC_DASHA_MARKS.some(
              (m) => n.key === `vedic.${m}` || n.key.startsWith(`vedic.${m}.`),
            ),
            n.key,
          ).toBe(true);
  });

  it('carries only the terms of its closed lists: the four vedic ids, and the nine grahas’ planet and point ids (a Yogini lord has none)', () => {
    expect(VEDIC_DASHA_TERMS).toEqual([
      'vedic:dasha',
      'vedic:period-level',
      'vedic:balance',
      'vedic:running-chain',
    ]);
    for (const id of [...VEDIC_DASHA_TERMS, ...VEDIC_DASHA_LORD_TERMS]) {
      expect(typeof id).toBe('string');
      expect(TERM_ID.test(id), id).toBe(true);
    }
    for (const id of VEDIC_DASHA_LORD_TERMS) expect(isChartTerm(id), id).toBe(true);
    const s = build(five, { density: 'full' });
    for (const id of sceneTerms(s))
      expect([...VEDIC_DASHA_TERMS, ...VEDIC_DASHA_LORD_TERMS], id).toContain(id);
    expect(new Set(sceneTerms(s))).toEqual(
      new Set([...VEDIC_DASHA_TERMS, ...VEDIC_DASHA_LORD_TERMS]),
    );
    expect((node(s, 'vedic.dasha.period.4') as { term?: string }).term).toBe('point:north-node');
    expect((node(s, 'vedic.dasha.period.0') as { term?: string }).term).toBe('planet:venus');
    expect((node(s, 'vedic.dasha.caption') as { term?: string }).term).toBe('vedic:dasha');
    expect((node(s, 'vedic.dasha.level.2') as { term?: string }).term).toBe('vedic:period-level');
    expect((node(s, 'vedic.dasha.balance') as { term?: string }).term).toBe('vedic:balance');
    expect((node(s, 'vedic.dasha.running.title') as { term?: string }).term).toBe(
      'vedic:running-chain',
    );
    // a Yogini lord is a name only
    const y = build(yogini);
    expect(sceneTerms(y).filter((t) => /^(planet|point):/.test(t))).toEqual([]);
  });

  it('says no word of what a period means: no verdict, no total, no strength in any text, label, tooltip or description (English and Chinese)', () => {
    const refused =
      /\b(good|bad|strong|weak|best|worst|lucky|unlucky|auspicious|benefic|malefic|total|favou?rable|score|rank)\b/i;
    for (const p of [later, five, outside, yogini])
      for (const density of DENSITIES)
        for (const language of ['en', 'zh-CN', 'zh-TW']) {
          const s = build(p, { density, language, label: 'Person 5D6E7A' });
          for (const line of [
            s.title,
            s.desc,
            ...all(s).flatMap((n) => [n.label, n.title, n.type === 'text' ? n.text : undefined]),
          ])
            if (line !== undefined) {
              expect(refused.test(line), `${language}: ${line}`).toBe(false);
              expect(/[吉凶强弱好坏总]/.test(line), line).toBe(false);
            }
        }
  });
});

// ---- the redaction trap --------------------------------------------------------------------------------------------------------

describe('the redaction trap: one number per text node, one date per node, nothing the redactor would turn into [phone]', () => {
  /** A balance of 15 years has eight digits as ONE decimal token: the redactor’s own rule leaves a lone decimal alone (patterns.ts NOT_A_PHONE), and so does a date. */
  const heavy = (): VedicPayload => {
    const p = structuredClone(later);
    p.dasha.balance = { years: 15.123456, days: 5524.321 };
    return p;
  };
  const runs = /\d(?:[ .\-()]{0,2}\d){7,}/;
  const flatten = (s: string) => s.replace(/\d{4}-\d\d-\d\d/g, 'D').replace(/\d+\.\d+/g, 'N');
  it('passes through the redactor unchanged: every text node, label and tooltip, the title and the description, three densities, two languages, a balance of 15.123456 years', () => {
    for (const p of [later, five, atBirth, outside, heavy()])
      for (const density of DENSITIES)
        for (const language of ['en', 'zh-CN']) {
          const s = build(p, { density, language, label: 'Person 5D6E7A' });
          const lines = [
            s.title,
            s.desc,
            ...all(s).flatMap((n) => [n.label, n.title, n.type === 'text' ? n.text : undefined]),
          ];
          for (const line of lines)
            if (line !== undefined) {
              const where = `${density} ${language}: ${line}`;
              expect(stripPhones(line), where).toBe(line);
              expect(/\d{8,}/.test(line), where).toBe(false);
              expect(runs.test(flatten(line)), where).toBe(false);
            }
        }
  });

  it('holds one number in a text node (a date is one token, a decimal is one), except the one note that names two levels', () => {
    for (const p of [later, five, heavy()])
      for (const density of DENSITIES)
        for (const t of texts(build(p, { density }))) {
          if (t.key === 'vedic.dasha.note.bars') continue;
          const tokens = t.text.replace(/\d{4}-\d\d-\d\d/g, 'D').match(/\d+(\.\d+)?|D/g) ?? [];
          expect(tokens.length, `${t.key}: ${t.text}`).toBeLessThanOrEqual(1);
        }
  });

  it('writes each date as the date part of the instant, in its own node, and the instants stay whole in the table twin', () => {
    const s = build(five, { density: 'full' });
    for (const c of five.dasha.running?.chain ?? []) {
      const key = `vedic.dasha.running.chain.${c.level}`;
      expect((node(s, `${key}.start`) as TextNode).text).toBe(c.start.slice(0, 10));
      expect((node(s, `${key}.end`) as TextNode).text).toBe(c.end.slice(0, 10));
    }
    expect(texts(s).find((t) => t.key === 'vedic.dasha.running.asof.date')?.text).toBe(
      'As of 2026-11-26 (UTC)',
    );
  });

  it('describes the picture by names and numbers: the system, the lords of level 1, the balance, the running chain and the as-of date', () => {
    const s = build(later);
    expect(s.desc).toBe(
      'Vedic dasha periods: the lords in running order, each as wide as its years. ' +
        'Vimshottari. Level 1: Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury, Ketu. ' +
        `Balance at birth: ${later.dasha.balance.years} years, ${later.dasha.balance.days} days. ` +
        'Running periods: Level 1 Rahu; Level 2 Saturn; Level 3 Saturn. As of 2026-11-26 (UTC).',
    );
    expect(build(later, { label: 'Person 5D6E7A' }).title).toBe(
      'Vedic dasha periods: Person 5D6E7A',
    );
    expect(build(later).title).toBe('Vedic dasha periods');
  });
});

// ---- the marks and the keys ------------------------------------------------------------------------------------------------------

describe('the marks and the arrow keys', () => {
  it('lists every period as a mark, level 1 left to right, then level 2, then level 3, each with its level and a name that holds the level', () => {
    const s = build(later);
    const marks = vedicDashaMarks(s);
    expect(marks).toHaveLength(819);
    expect(marks.map((m) => m.level).slice(0, 10)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 2]);
    expect(marks[0]).toMatchObject({
      key: 'vedic.dasha.period.0',
      label: 'Level 1, Venus',
      level: 1,
    });
    expect(marks[0]?.term).toBe('planet:venus');
    expect(marks.filter((m) => m.level === 3)).toHaveLength(729);
    const level1 = marks.slice(0, 9).map((m) => m.box.x);
    expect([...level1].sort((a, b) => a - b)).toEqual(level1);
  });

  it('moves by the same rule as the Mesoamerican cells: Right along a row, Down into a sub-period under it, Up to the parent, Home and End', () => {
    const marks = vedicDashaMarks(build(later));
    const go = vedicDashaNavigate(marks);
    expect(go('vedic.dasha.period.0', 'Right')).toBe('vedic.dasha.period.1');
    expect(go('vedic.dasha.period.8', 'Right')).toBe('vedic.dasha.period.8');
    const down = go('vedic.dasha.period.4', 'Down');
    expect(down.startsWith('vedic.dasha.period.4.')).toBe(true);
    expect(go(down, 'Up')).toBe('vedic.dasha.period.4');
    expect(go('vedic.dasha.period.4', 'Home')).toBe('vedic.dasha.period.0');
    expect(go('vedic.dasha.period.4', 'End')).toBe(marks[marks.length - 1]?.key);
    expect(go('nothing', 'Right')).toBe('nothing');
  });
});

// ---- determinism and the files ---------------------------------------------------------------------------------------------------

describe('the builder is deterministic and the files are closed SVG', () => {
  it('builds the same scene twice, byte for byte, in every theme, density and state', () => {
    for (const p of [later, outside, yogini])
      for (const density of DENSITIES) {
        const a = build(p, { density });
        const b = build(p, { density });
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        expect(a.id).toBe(b.id);
        for (const theme of THEMES) {
          const svg = sceneToSvg(a, { mode: 'file', theme });
          expect(sceneToSvg(b, { mode: 'file', theme })).toBe(svg);
          expectClosedSvg(svg, `0 0 ${a.width} ${a.height}`, `${theme} ${density}`);
        }
      }
  });

  it('stays far inside the scene’s limits: under 2,500 nodes and 150 KB for Vimshottari at three levels', () => {
    const s = build(five, { density: 'full' });
    expect(all(s).length).toBeLessThan(2500);
    expect(sceneToSvg(s, { mode: 'file', theme: 'light' }).length).toBeLessThan(150_000);
  });
});

// ---- the words -------------------------------------------------------------------------------------------------------------------

const flat = (v: unknown): string[] =>
  typeof v === 'string'
    ? [v]
    : Array.isArray(v)
      ? v.flatMap(flat)
      : v && typeof v === 'object'
        ? Object.values(v).flatMap(flat)
        : [];

describe('the words', () => {
  it('are the same table in three languages: the same keys, the same placeholders', () => {
    for (const W of [ZH, ZH_TW]) {
      expect(Object.keys(W).sort()).toEqual(Object.keys(EN).sort());
      for (const k of Object.keys(EN) as (keyof typeof EN)[])
        expect(W[k].match(/\{(n|m|id|date)\}/g)?.sort(), k).toEqual(
          EN[k].match(/\{(n|m|id|date)\}/g)?.sort(),
        );
    }
    expect(vedicDashaWords('en')).toBe(EN);
    expect(vedicDashaWords('zh-CN')).toBe(ZH);
    expect(vedicDashaWords('zh-TW')).toBe(ZH_TW);
    expect(vedicDashaWords('fr')).toBe(EN);
    expect(Object.keys(vedicDashaHeaderWords('zh-TW')).sort()).toEqual(
      Object.keys(VEDIC_DASHA_HEADER_EN).sort(),
    );
  });

  it('say nothing of what a lord, a period or a balance means (the P2 word scan of the guides, every string), and hold no 会 in Simplified Chinese', () => {
    for (const [l, W] of [
      ['en', EN],
      ['zh-CN', ZH],
      ['zh-TW', ZH_TW],
    ] as const)
      for (const s of [...flat(W), ...flat(vedicDashaHeaderWords(l))])
        expect(p2Findings(s, l), `${l}: ${s}`).toEqual([]);
    for (const s of [...flat(ZH), ...flat(vedicDashaHeaderWords('zh-CN'))])
      for (const c of HUI) expect(s.includes(c), s).toBe(false);
  });

  it('draw every character inside the outlined set, the lord names of the probe included, so an English, a zh-CN and a zh-TW file can be outlined', () => {
    for (const [W, H, v] of [
      [EN, vedicDashaHeaderWords('en'), 'sc'],
      [ZH, vedicDashaHeaderWords('zh-CN'), 'sc'],
      [ZH_TW, VEDIC_DASHA_HEADER_ZH_TW, 'tc'],
    ] as const)
      expect(
        [...flat(W), ...flat(H)].flatMap((s) => outlineMissing(s, v as OutlineVariant)),
      ).toEqual([]);
    for (const p of [later, yogini])
      for (const n of Object.values(p.labels.lord)) expect(outlineMissing(n, 'sc'), n).toEqual([]);
  });

  it('keep the owner’s and the tab’s words: Balance at birth, Running periods, As of (UTC), not in common use; and name the picture in the header', () => {
    expect(EN.balance).toBe('Balance at birth');
    expect(EN.running).toBe('Running periods');
    expect(EN.asOf).toBe('As of {date} (UTC)');
    expect(EN.notCommon).toBe('not in common use');
    expect(ZH.notCommon).toBe('不常用');
    expect(VEDIC_DASHA_HEADER_EN.kinds['vedic-dasha']).toBe(EN.title);
    expect(vedicDashaHeaderWords('zh-CN').kinds['vedic-dasha']).toBe(ZH.title);
    // the approximate-time sentence does not name the Ascendant or the houses, which this picture does not draw
    expect(VEDIC_DASHA_HEADER_EN.approxDasha).not.toMatch(/Ascendant|house/i);
  });

  it('keep the outline data out of the builder: it imports no outlines module and no node module', () => {
    for (const f of ['vedic-dasha.ts', 'vedic-dasha-strings.ts'])
      expect(readFileSync(join(import.meta.dirname, f), 'utf8')).not.toMatch(
        /from\s+'(\.\/outlines|node:)/,
      );
  });
});

// ---- the golden files ------------------------------------------------------------------------------------------------------------

describe('golden files', () => {
  const cases: [
    name: string,
    made: string,
    theme: 'light' | 'dark' | 'print',
    make: () => Scene,
  ][] = [
    ...THEMES.map(
      (theme) =>
        [
          'vedic-dasha',
          `the probe chart as of 2026-11-26, Vimshottari at three levels; ${COMPUTED}`,
          theme,
          () => build(later),
        ] as [string, string, 'light' | 'dark' | 'print', () => Scene],
    ),
    [
      'vedic-dasha-glyphs',
      `the same, the bars and the abbreviations only; ${COMPUTED}`,
      'light',
      () => build(later, { density: 'glyphs' }),
    ],
    [
      'vedic-dasha-full',
      `the same at five levels asked for, with the dates, the days and the year length; ${COMPUTED}`,
      'light',
      () => build(five, { density: 'full' }),
    ],
    [
      'vedic-dasha-yogini',
      `the Yogini school, eight lords, as of the birth instant; ${COMPUTED}`,
      'light',
      () => build(yogini),
    ],
    [
      'vedic-dasha-no-running',
      `as of 2100-01-01: no period runs, the typed state; ${COMPUTED}`,
      'light',
      () => build(outside),
    ],
    [
      'vedic-dasha-levels-1',
      `one level asked for: the nine lords only; ${COMPUTED}`,
      'light',
      () => build(facts({ ...LATER, dasha_levels: 1 })),
    ],
  ];
  for (const [name, made, theme, make] of cases)
    it(`${name} in the ${theme} theme (${made}) is the golden file, byte for byte, twice`, async () => {
      const svg = sceneToSvg(make(), { mode: 'file', theme });
      await expect(svg).toMatchFileSnapshot(join(GOLDEN, `${name}.${theme}.svg`));
      expect(sceneToSvg(make(), { mode: 'file', theme })).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, name);
    });

  for (const [language, variant] of [
    ['en', 'sc'],
    ['zh-CN', 'sc'],
    ['zh-TW', 'tc'],
  ] as const)
    it(`vedic-dasha-${language} outlined in the light theme, at the density full (${COMPUTED}) is the golden file, byte for byte, twice`, async () => {
      const out = (s: Scene) =>
        sceneToSvg(s, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(variant),
        });
      const make = () => build(five, { density: 'full', language });
      const svg = out(make());
      await expect(svg).toMatchFileSnapshot(
        join(GOLDEN, `vedic-dasha-${language}.light.outlined.svg`),
      );
      expect(out(make())).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, 'outlined', true);
      expect(svg).not.toContain('<text');
    });
});
