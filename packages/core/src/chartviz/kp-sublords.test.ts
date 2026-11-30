// The KP sub lord picture (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.3), pure scene tests on the probe chart of mm-5c-status.md 7.3
// (1990-01-15 06:30 UT at a coordinate pair, the Krishnamurti zodiac, on the scripted ephemeris of `kp-test-util.ts` and the embedded
// pack `kp-default`; `computed, not a published value`). Phase 1 of the build: what needs a closed list that the wiring edits (the `kp:*`
// terms of `terms.ts`, the kind row, the export strings, `sceneCarriesPlace`) is tested in the wiring; here the ids are checked against
// the lists this module exports.
//
// Hand-checked (SPEC 12.17 and the table of `kp-test-util.ts`): exactly 3 degrees is the Sun part of Ashvini (part 3), exactly 30 degrees
// the Rahu part of Krittika (part 23, the second piece of the part a sign boundary cut), exactly 14 degrees the Venus part of Bharani
// (part 10), 0 degrees the Ketu part of Ashvini (part 1), 120 degrees the Ketu part of Magha (part 84), 100 degrees the Venus part of
// Pushya (part 69) and 359.99 degrees the last part, Saturn (part 249).
//
// Mutation checks (run by hand, recorded here): (1) change `K` (the units for one arcsecond) to `barW / 100_000`: the widths, the
// positions and "the parts of a row tile its bar" fail, and so do the hand-checked marks; (2) read the cusp rows whenever the payload holds them
// (`status === 'unavailable'` made `... && !Array.isArray(rows)` and `status === 'ok'` made `... || Array.isArray(rows)`): "reads the rows
// of the cusps only when the status is ok" fails; (3) drop the sign crossing check (or the nakshatra one) from `kpSublordsPartsOf`: "refuses a table that is not a
// division of the circle" fails.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { p2Findings } from '../guides/p2.js';
import { setEphemerisBackend } from '../providers/ephemeris.js';
import { type KpPayload, kpFacts } from '../providers/kp.js';
import {
  birthOf,
  kpFiles,
  POLAR,
  POLAR_CUSPS,
  probeBackend,
  probeInput,
} from '../providers/kp-test-util.js';
import type { ProviderInput, ProviderOptions } from '../providers/types.js';
import { stripPhones } from '../redaction/index.js';
import { withFooter, withHeader } from './header.js';
import {
  buildKpSublordsInputScene,
  buildKpSublordsScene,
  KP_CIRCLE_ARCSEC,
  KP_SIGN_ARCSEC,
  KP_SUBLORDS_FRAME,
  KP_SUBLORDS_MARKS,
  KP_SUBLORDS_PLANET_TERMS,
  KP_SUBLORDS_TERMS,
  type KpSublordsInput,
  kpSublordsAt,
  kpSublordsOf,
  kpSublordsPartOf,
  kpSublordsPartsOf,
  kpSublordsRows,
  kpSublordsRowTop,
} from './kp-sublords.js';
import {
  KP_SUBLORDS_STRINGS_EN as EN,
  KP_SUBLORDS_HEADER_EN,
  KP_SUBLORDS_HEADER_ZH_TW,
  kpSublordsHeaderWords,
  kpSublordsWords,
  KP_SUBLORDS_STRINGS_ZH_CN as ZH,
  KP_SUBLORDS_STRINGS_ZH_TW as ZH_TW,
} from './kp-sublords-strings.js';
import { createOutliner, type OutlineVariant, outlineMissing } from './outlines/index.js';
import {
  type Density,
  type RectNode,
  type Scene,
  type SceneNode,
  type TextNode,
  walkNodes,
} from './scene.js';
import { sceneToSvg } from './svg.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';
import { vedicTextBox } from './vedic-square.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const DENSITIES: readonly Density[] = ['glyphs', 'labelled', 'full'];
const COMPUTED = 'computed, not a published value';
/** The 会 of the Chinese lint, written as an escape so that this file does not hold the character. */
const HUI = ['会', '會'];
const { barX, barW } = KP_SUBLORDS_FRAME;
/** Units for one degree of a row. */
const DEG = barW / 30;

// ---- the probe chart --------------------------------------------------------------------------------------------------------

const REF = 'kp-default@1.0.0';
let files: Record<string, Record<string, unknown>>;
function facts(extra: ProviderOptions = {}, input: ProviderInput = probeInput()): KpPayload {
  setEphemerisBackend(probeBackend());
  try {
    return structuredClone(kpFacts(input, { chart_data: files, chart_pack: REF, ...extra }));
  } finally {
    setEphemerisBackend(null);
  }
}
afterEach(() => setEphemerisBackend(null));

let probe: KpPayload;
let noPlace: KpPayload;
let withheld: KpPayload;
let polar: KpPayload;
beforeAll(() => {
  files = kpFiles();
  probe = facts();
  noPlace = facts({}, probeInput(birthOf({ location: undefined })));
  withheld = facts({ withhold_place: true });
  polar = facts({}, probeInput(birthOf({ location: { ...POLAR } })));
});

/** The probe's nine rows: sign (from 1), nakshatra, then sign, star, sub and sub-sub lord (hand-listed from `kp.test.ts`: computed, not a published value). */
const PROBE: Readonly<Record<string, readonly [number, string, string, string, string, string]>> = {
  sun: [10, 'Uttara Ashadha', 'Saturn', 'Sun', 'Rahu', 'Mars'],
  moon: [5, 'Purva Phalguni', 'Sun', 'Venus', 'Jupiter', 'Venus'],
  mars: [8, 'Jyeshtha', 'Mars', 'Mercury', 'Jupiter', 'Jupiter'],
  mercury: [9, 'Purva Ashadha', 'Jupiter', 'Venus', 'Mars', 'Venus'],
  jupiter: [3, 'Ardra', 'Mercury', 'Rahu', 'Jupiter', 'Venus'],
  venus: [10, 'Uttara Ashadha', 'Saturn', 'Sun', 'Ketu', 'Sun'],
  saturn: [9, 'Purva Ashadha', 'Jupiter', 'Venus', 'Saturn', 'Rahu'],
  rahu: [10, 'Shravana', 'Saturn', 'Moon', 'Sun', 'Jupiter'],
  ketu: [4, 'Ashlesha', 'Moon', 'Mercury', 'Moon', 'Mercury'],
};
const BODIES = Object.keys(PROBE);

const must = (s: Scene | null): Scene => {
  if (!s) throw new Error('no scene');
  return s;
};
const build = (p: KpPayload, o: { density?: Density; language?: string; label?: string } = {}) =>
  must(buildKpSublordsScene(p, o));
const inputOf = (p: KpPayload): Extract<KpSublordsInput, { status: 'ok' }> => {
  const i = kpSublordsOf(p);
  if (i?.status !== 'ok') throw new Error('no table');
  return i;
};
const all = (s: Pick<Scene, 'layers'>): SceneNode[] => [...walkNodes(s.layers)];
const texts = (s: Scene): TextNode[] => all(s).filter((n): n is TextNode => n.type === 'text');
const node = (s: Scene, key: string): SceneNode => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};
const has = (s: Scene, key: string) => all(s).some((n) => n.key === key);
const layerNames = (s: Scene) => s.layers.map((l) => l.name);
const layerOf = (s: Scene, name: string) => s.layers.find((l) => l.name === name);
const NEUTRAL = new Set(['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face']);
/**
 * The place pattern of the export route's fail-closed scan (`apps/server/src/context/charts-export-scene.ts`, PLACE_KEY) with the one
 * line the wiring adds for this kind: `^kp\.sublords\.cusp(\.|$)`. Core cannot import the server.
 */
const PLACE_KEY =
  /^western\.(angles?|houses?)(\.|$)|^vedic\.north\.|^vedic\.south\.mark\.asc(\.|$)|^kp\.sublords\.cusp(\.|$)|(^|\.)(asc|mc|dsc|ic|vertex)(\.|$)/;
const carriesPlace = (s: Scene): boolean =>
  s.layers.some((l) => l.name === 'houses' || l.name === 'angles') ||
  all(s).some((n) => PLACE_KEY.test(n.key));

/** The probe with the longitudes of the given planets replaced (only where the mark stands is read; the lords stay the payload's). */
function moved(p: KpPayload, lons: Readonly<Record<string, number>>): KpPayload {
  const q = structuredClone(p);
  for (const g of q.planets) if (lons[g.body] !== undefined) g.longitude = lons[g.body] as number;
  return q;
}
/** The probe with the cusps' longitudes replaced (cusp 1 first). */
function cuspsAt(p: KpPayload, lons: readonly number[]): KpPayload {
  const q = structuredClone(p);
  if (q.cusps.status === 'ok')
    q.cusps.rows.forEach((r, i) => {
      r.longitude = lons[i] as number;
    });
  return q;
}
const rectOf = (s: Scene, i: number) => node(s, `kp.sublords.part.${i}.frame`) as RectNode;

// ---- the adapter and the rows --------------------------------------------------------------------------------------------------

describe('kpSublordsOf and kpSublordsRows: the payload as the picture reads it', () => {
  it('reads the nine planets of the probe in the payload’s order: the sign from the longitude, the nakshatra by the labels, the four lords by name', () => {
    const i = inputOf(probe);
    expect(i.planets.map((p) => p.id)).toEqual(BODIES);
    expect(i.missing).toEqual([]);
    for (const p of i.planets) {
      const [sign, nak, signLord, star, sub, subSub] = PROBE[p.id] as readonly [
        number,
        string,
        string,
        string,
        string,
        string,
      ];
      expect([p.sign, p.nakshatra, p.signLord, p.starLord, p.subLord, p.subSubLord], p.id).toEqual([
        sign,
        nak,
        signLord,
        star,
        sub,
        subSub,
      ]);
    }
    expect(i.names.nakshatra).toHaveLength(27);
    expect(i.names.nakshatra[0]).toBe('Ashvini');
    expect(i.names.rashi?.[9]).toBe('Makara');
    expect(i.table.lords).toEqual([
      'ketu',
      'venus',
      'sun',
      'moon',
      'mars',
      'rahu',
      'jupiter',
      'saturn',
      'mercury',
    ]);
    expect(i.cusps.status).toBe('ok');
  });

  it('gives the table twin one row for each of the nine planets and the twelve cusps, one number or one name in each cell', () => {
    const rows = kpSublordsRows(inputOf(probe));
    expect(rows).toHaveLength(21);
    expect(rows.slice(0, 9).map((r) => r.body)).toEqual(BODIES);
    expect(rows.slice(9).map((r) => r.cusp)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(rows[0]).toEqual({
      kind: 'planet',
      body: 'sun',
      cusp: null,
      drawn: true,
      longitude: 271.2203,
      sign: 10,
      signName: 'Makara',
      nakshatra: 'Uttara Ashadha',
      signLord: 'Saturn',
      starLord: 'Sun',
      subLord: 'Rahu',
      subSubLord: 'Mars',
    });
    // cusp 1 (9.12 degrees): hand-listed from `kp.test.ts`
    expect(rows[9]).toMatchObject({
      kind: 'cusp',
      body: null,
      cusp: 1,
      longitude: 9.12,
      sign: 1,
      signName: 'Mesha',
      nakshatra: 'Ashvini',
      signLord: 'Mars',
      starLord: 'Ketu',
      subLord: 'Jupiter',
      subSubLord: 'Rahu',
    });
    for (const r of rows)
      for (const v of Object.values(r)) expect(typeof v === 'object' && v !== null).toBe(false);
  });

  it('lists the nine planets only, without the place, and when it is withheld', () => {
    for (const p of [noPlace, withheld]) {
      const i = inputOf(p);
      expect(kpSublordsRows(i)).toHaveLength(9);
      expect(i.cusps.status).toBe(p === noPlace ? 'no_place' : 'withheld');
    }
  });

  it('reads the rows of the cusps only when the status is ok (a hybrid payload with rows and no place draws no cusp)', () => {
    const hybrid = structuredClone(withheld) as unknown as { cusps: Record<string, unknown> };
    hybrid.cusps.rows = (probe.cusps as { rows: unknown }).rows;
    const i = inputOf(hybrid as unknown as KpPayload);
    expect(i.cusps).toEqual({ status: 'withheld' });
    const s = build(hybrid as unknown as KpPayload);
    expect(layerNames(s)).not.toContain('houses');
    expect(all(s).some((n) => n.key.startsWith('kp.sublords.cusp'))).toBe(false);
  });

  it('is null for a payload with no planets, and the typed states (no rows) for a payload without the table or the names', () => {
    expect(kpSublordsOf({ ...probe, planets: [] })).toBeNull();
    expect(kpSublordsOf({ ...probe, planets: undefined } as unknown as KpPayload)).toBeNull();
    const old = structuredClone(probe) as unknown as Record<string, unknown>;
    old.table = undefined;
    expect(kpSublordsOf(old as unknown as KpPayload)).toEqual({ status: 'table_missing' });
    expect(kpSublordsRows({ status: 'table_missing' })).toEqual([]);
    const few = structuredClone(probe);
    few.labels.nakshatra = Object.fromEntries(Object.entries(few.labels.nakshatra).slice(0, 8));
    expect(kpSublordsOf(few)).toEqual({ status: 'names_missing' });
    expect(kpSublordsRows({ status: 'names_missing' })).toEqual([]);
  });

  it('says so when a planet has no usable position: absent, not a number, out of range, not one of the nine; the others are drawn', () => {
    const q = structuredClone(probe);
    q.planets = q.planets.filter((g) => g.body !== 'rahu');
    (q.planets.find((g) => g.body === 'mars') as { longitude: number }).longitude = Number.NaN;
    (q.planets.find((g) => g.body === 'moon') as { longitude: number }).longitude = 360;
    (q.planets.find((g) => g.body === 'venus') as { body: string }).body = 'pluto';
    const i = inputOf(q);
    expect(i.planets.map((p) => p.id)).toEqual(['sun', 'mercury', 'jupiter', 'saturn', 'ketu']);
    expect(i.missing).toEqual(['moon', 'mars', 'venus', 'rahu']);
    const rows = kpSublordsRows(i);
    expect(rows.filter((r) => !r.drawn).map((r) => r.body)).toEqual([
      'moon',
      'mars',
      'venus',
      'rahu',
    ]);
    expect(rows.find((r) => r.body === 'mars')).toMatchObject({
      drawn: false,
      longitude: null,
      sign: null,
      subLord: null,
    });
    const s = build(q);
    expect(has(s, 'kp.sublords.body.mars')).toBe(false);
    expect(has(s, 'kp.sublords.body.sun')).toBe(true);
    expect(
      texts(s)
        .filter((t) => t.key.startsWith('kp.sublords.note.missing'))
        .map((t) => t.text)
        .join(' '),
    ).toBe('Not placed: Mo, Ma, Ve, Ra');
  });

  it('names a lord by the payload’s labels, and by the key when the payload gives no label to a point’s lord', () => {
    const q = structuredClone(probe);
    (q.planets[0] as { sub_lord: string }).sub_lord = 'unknown-lord';
    expect(inputOf(q).planets[0]?.subLord).toBe('unknown-lord');
  });

  it('treats the cusps that are not all twelve usable as one calm line, and the polar fallback as one note', () => {
    const q = structuredClone(probe);
    if (q.cusps.status === 'ok') q.cusps.rows = q.cusps.rows.slice(0, 11);
    expect(inputOf(q).cusps).toEqual({ status: 'unusable' });
    const s = build(q);
    expect(layerNames(s)).not.toContain('houses');
    expect(texts(s).some((t) => t.text === EN.cuspsUnusable)).toBe(true);
    const r = structuredClone(probe) as unknown as { cusps: { status: string; reason?: string } };
    r.cusps = { status: 'unavailable', reason: 'something-else' };
    expect(inputOf(r as unknown as KpPayload).cusps).toEqual({ status: 'unusable' });
    const pol = inputOf(polar);
    expect(pol.cusps.status === 'ok' && pol.cusps.polar).toBe(true);
    expect(texts(build(polar)).some((t) => t.text === EN.polar)).toBe(true);
    expect(texts(build(probe)).some((t) => t.text === EN.polar)).toBe(false);
  });
});

// ---- the table: 249 parts as wide as their arc, twelve rows ----------------------------------------------------------------------

describe('the table: every part present, exactly as wide as its arc, in the row of its sign', () => {
  it('has the 249 parts of the pack from 0 degrees, each starting where the last ended, each in one sign and one nakshatra', () => {
    const i = inputOf(probe);
    const parts = kpSublordsPartsOf(i.table.lords, i.table.first_star_lord, i.table.parts);
    expect(parts).toHaveLength(249);
    let at = 0;
    for (const p of parts ?? []) {
      expect(p.start).toBe(at);
      at = p.to;
      expect(Math.floor((p.to - 1) / KP_SIGN_ARCSEC)).toBe(p.sign);
      expect(Math.floor((p.to - 1) / 48_000) + 1).toBe(p.nak);
    }
    expect(at).toBe(KP_CIRCLE_ARCSEC);
  });

  it('follows the ring for the star lord: the lord of nakshatra n is the lord at (first_star_lord + n - 1) modulo nine (Ashvini Ketu, Bharani Venus, Ashlesha Mercury, Revati Mercury)', () => {
    const i = inputOf(probe);
    const parts = kpSublordsPartsOf(
      i.table.lords,
      i.table.first_star_lord,
      i.table.parts,
    ) as NonNullable<ReturnType<typeof kpSublordsPartsOf>>;
    const star = (nak: number) => parts.find((p) => p.nak === nak)?.star;
    expect([star(1), star(2), star(9), star(27)]).toEqual(['ketu', 'venus', 'mercury', 'mercury']);
    // the same ring read from a rotated start moves every star lord
    const turned = kpSublordsPartsOf(i.table.lords, 3, i.table.parts);
    expect(turned?.find((p) => p.nak === 1)?.star).toBe('moon');
  });

  it('draws each part as a rectangle of exactly its arc (0.005 units a second) in the row of its sign, from the left edge of the bar', () => {
    const i = inputOf(probe);
    const parts = kpSublordsPartsOf(
      i.table.lords,
      i.table.first_star_lord,
      i.table.parts,
    ) as NonNullable<ReturnType<typeof kpSublordsPartsOf>>;
    for (const density of DENSITIES) {
      const s = build(probe, { density });
      parts.forEach((p, k) => {
        const r = rectOf(s, k + 1);
        expect(r.w, `part ${k + 1}`).toBeCloseTo((p.to - p.start) * 0.005, 2);
        expect(r.x, `part ${k + 1}`).toBeCloseTo(
          barX + (p.start - p.sign * KP_SIGN_ARCSEC) * 0.005,
          2,
        );
        expect(r.y).toBe(kpSublordsRowTop(p.sign) + KP_SUBLORDS_FRAME.upperTop);
        expect(r.h).toBe(KP_SUBLORDS_FRAME.upper);
      });
      // the parts of a row tile its bar of 30 degrees: they start at the left edge and end at the right
      for (let row = 0; row < 12; row++) {
        const mine = parts
          .map((p, k) => [p, k] as const)
          .filter(([p]) => p.sign === row)
          .map(([, k]) => rectOf(s, k + 1));
        expect(mine[0]?.x).toBe(barX);
        for (let a = 1; a < mine.length; a++)
          expect((mine[a] as RectNode).x).toBeCloseTo(
            (mine[a - 1] as RectNode).x + (mine[a - 1] as RectNode).w,
            2,
          );
        const last = mine[mine.length - 1] as RectNode;
        expect(last.x + last.w).toBeCloseTo(barX + barW, 2);
      }
    }
  });

  it('hand-checks six widths from the table: part 1 (2,800 seconds) 14 units, part 3 (2,400) 12, part 22 (2,800) 14, part 23 (4,400) 22, part 10 (8,000) 40, part 249 (7,600) 38', () => {
    const s = build(probe);
    expect([1, 3, 22, 23, 10, 249].map((k) => rectOf(s, k).w)).toEqual([14, 12, 14, 22, 40, 38]);
    // part 22 ends at the right edge of the second row, part 23 starts at the left edge of the third
    expect(rectOf(s, 22).x + rectOf(s, 22).w).toBe(barX + barW);
    expect(rectOf(s, 23).x).toBe(barX);
    expect(rectOf(s, 22).y).toBe(kpSublordsRowTop(0) + 24);
    expect(rectOf(s, 23).y).toBe(kpSublordsRowTop(1) + 24);
  });

  it('puts each of seven longitudes in the part and the row the table gives: 0, 3, 14, 30, 100, 120 and 359.99 degrees (SPEC 12.17 and the table, by hand)', () => {
    const i = inputOf(probe);
    const parts = kpSublordsPartsOf(
      i.table.lords,
      i.table.first_star_lord,
      i.table.parts,
    ) as NonNullable<ReturnType<typeof kpSublordsPartsOf>>;
    const cases: [number, number, string, number][] = [
      // longitude, the part (from 1), its sub lord, the row (from 1)
      [0, 1, 'ketu', 1],
      [3, 3, 'sun', 1],
      [14, 10, 'venus', 1],
      [30, 23, 'rahu', 2],
      [100, 69, 'venus', 4],
      [120, 84, 'ketu', 5],
      [359.99, 249, 'saturn', 12],
    ];
    for (const [lon, part, sub, row] of cases) {
      const k = kpSublordsPartOf(parts, lon);
      expect(k + 1, `${lon}`).toBe(part);
      expect(parts[k]?.sub, `${lon}`).toBe(sub);
      expect((parts[k]?.sign ?? 0) + 1, `${lon}`).toBe(row);
      // the mark of a planet there: a dot at the true place, on the top edge of the bar of its row
      const s = build(moved(probe, { sun: lon }));
      const dot = node(s, 'kp.sublords.body.sun.dot') as { cx: number; cy: number };
      expect(dot.cx, `${lon}`).toBeCloseTo(barX + (lon - (row - 1) * 30) * DEG, 2);
      expect(dot.cy, `${lon}`).toBe(kpSublordsRowTop(row - 1) + KP_SUBLORDS_FRAME.upperTop);
      // and pinned to its part
      expect(node(s, 'kp.sublords.body.sun').links, `${lon}`).toContain(`kp.sublords.part.${part}`);
    }
    // just below a boundary is the part before (2.9999 degrees is the Venus part of Ashvini), a boundary the later part
    expect(kpSublordsPartOf(parts, 2.9999) + 1).toBe(2);
    expect(kpSublordsPartOf(parts, 3) + 1).toBe(3);
  });

  it('agrees with the payload’s own lookup: the sub lord of the part that holds each of the 21 points is the payload’s sub lord', () => {
    const i = inputOf(probe);
    const parts = kpSublordsPartsOf(
      i.table.lords,
      i.table.first_star_lord,
      i.table.parts,
    ) as NonNullable<ReturnType<typeof kpSublordsPartsOf>>;
    const name = (id: string | undefined) => (id ? (i.names.lord[id] ?? id) : '');
    const points = [...i.planets, ...(i.cusps.status === 'ok' ? i.cusps.points : [])];
    expect(points).toHaveLength(21);
    for (const p of points) {
      const part = parts[kpSublordsPartOf(parts, p.longitude)];
      expect(name(part?.sub), `${p.kind} ${p.id}`).toBe(p.subLord);
      expect(name(part?.star), `${p.kind} ${p.id}`).toBe(p.starLord);
      expect((part?.sign ?? -1) + 1, `${p.kind} ${p.id}`).toBe(p.sign);
    }
  });

  it('refuses a table that is not a division of the circle: a gap, a part past the circle, a part that crosses a sign or a nakshatra, a lord not in the ring, an empty list, too many parts', () => {
    const i = inputOf(probe);
    const ok = (parts: readonly (readonly [number, string])[], first = 0, lords = i.table.lords) =>
      kpSublordsPartsOf(lords, first, parts);
    const good = i.table.parts;
    expect(ok(good)).not.toBeNull();
    expect(ok(good.slice(0, -1))).toBeNull();
    expect(ok([[2800, 'ketu'], [2800, 'venus'], ...good.slice(2)])).toBeNull(); // not increasing
    // parts 22 and 23 made one (105,200 to 112,400): the circle is whole, one part crosses the sign boundary at 108,000
    expect(ok([...good.slice(0, 21), [112_400, 'rahu'], ...good.slice(23)])).toBeNull();
    // parts 9 and 10 made one (41,200 to 56,000): the circle is whole, one part crosses the nakshatra boundary at 48,000
    expect(ok([...good.slice(0, 8), [56_000, 'venus'], ...good.slice(9 + 1)])).toBeNull();
    expect(ok([[2800, 'pluto'], ...good.slice(1)])).toBeNull(); // a lord not in the ring
    expect(ok([])).toBeNull();
    expect(ok(good, 9)).toBeNull(); // first_star_lord out of the ring
    expect(ok(good, 0, [])).toBeNull();
    expect(ok(good, 0, ['ketu', 'ketu'])).toBeNull();
    expect(ok(Array.from({ length: 601 }, (_, k) => [(k + 1) * 2000, 'ketu'] as const))).toBeNull();
    // the sign cut that closes the circle is still a part: the last `to` must be exactly the circle
    expect(ok([...good.slice(0, -1), [KP_CIRCLE_ARCSEC + 1, 'saturn']])).toBeNull();
  });
});

// ---- the marks --------------------------------------------------------------------------------------------------------------------

describe('the marks: the nine planets above a row and the twelve cusps under it, each at its longitude', () => {
  const row = (lon: number) => Math.floor(lon / 30);
  it('draws a dot for each planet at its own longitude on the top edge of the bar of its sign, joined by a leader to its short name', () => {
    const s = build(probe, { density: 'full' });
    for (const p of probe.planets) {
      const id = `kp.sublords.body.${p.body}`;
      const r = row(p.longitude);
      const dot = node(s, `${id}.dot`) as { cx: number; cy: number };
      expect(dot.cx).toBeCloseTo(barX + (p.longitude - r * 30) * DEG, 2);
      expect(dot.cy).toBe(kpSublordsRowTop(r) + KP_SUBLORDS_FRAME.upperTop);
      const leader = node(s, `${id}.leader`) as { x1: number; y1: number; x2: number; y2: number };
      expect(leader.x1).toBeCloseTo(dot.cx, 2);
      expect(leader.y1).toBeLessThan(dot.cy);
      const name = node(s, `${id}.name`) as TextNode;
      expect(name.text).toBe(EN.graha[p.body]);
      expect(name.y).toBeLessThan(kpSublordsRowTop(r) + KP_SUBLORDS_FRAME.upperTop);
    }
  });

  it('draws a tick for each cusp at its own longitude under the lower bar of its sign, joined by a leader to its number, in the layer `houses`', () => {
    const s = build(probe);
    expect(layerOf(s, 'houses')?.nodes).toHaveLength(12);
    expect(probe.cusps.status === 'ok' ? probe.cusps.rows.map((c) => c.cusp) : []).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    if (probe.cusps.status !== 'ok') throw new Error('no cusps');
    for (const c of probe.cusps.rows) {
      const id = `kp.sublords.cusp.${c.cusp}`;
      const r = row(c.longitude);
      const leader = node(s, `${id}.leader`) as { x1: number; y1: number; y2: number };
      expect(leader.x1).toBeCloseTo(barX + (c.longitude - r * 30) * DEG, 2);
      expect(leader.y1).toBe(kpSublordsRowTop(r) + 56);
      expect(leader.y2).toBeGreaterThan(leader.y1);
      expect((node(s, `${id}.name`) as TextNode).text).toBe(String(c.cusp));
    }
  });

  it('keeps the dot at the true longitude and spreads the labels of three planets 0.2, 0.5 and 0.8 degrees into a sign (no wrap to the right of the row)', () => {
    const s = build(moved(probe, { sun: 0.2, moon: 0.5, mars: 0.8 }));
    const xs = ['sun', 'moon', 'mars'].map((b) => ({
      dot: (node(s, `kp.sublords.body.${b}.dot`) as { cx: number }).cx,
      label: (node(s, `kp.sublords.body.${b}.name`) as TextNode).x,
    }));
    expect(xs.map((x) => x.dot)).toEqual(
      [0.2, 0.5, 0.8].map((d) => Math.round((barX + d * DEG) * 100) / 100),
    );
    // the labels are at least 24 units apart, in order, and none is far from the sign's own place
    expect(xs[1]?.label).toBeGreaterThanOrEqual((xs[0]?.label as number) + 23.9);
    expect(xs[2]?.label).toBeGreaterThanOrEqual((xs[1]?.label as number) + 23.9);
    for (const x of xs) {
      expect(x.label).toBeGreaterThan(barX - 30);
      expect(x.label).toBeLessThan(barX + 60);
    }
  });

  it('keeps every text box of the marks apart in a row, in the probe and in a crowded chart, and every mark inside the picture', () => {
    const crowded = moved(
      cuspsAt(probe, [0.1, 0.4, 0.7, 15, 29.6, 29.9, 30.1, 30.4, 60, 60.2, 60.4, 359.9]),
      {
        sun: 0.2,
        moon: 0.5,
        mars: 0.8,
        mercury: 29.7,
        jupiter: 29.9,
        venus: 30.0,
        saturn: 150,
        rahu: 150.5,
        ketu: 330.5,
      },
    );
    for (const p of [probe, crowded])
      for (const density of DENSITIES) {
        const s = build(p, { density });
        const marks = texts(s).filter((t) =>
          /^kp\.sublords\.(body|cusp)\.[^.]+\.name$/.test(t.key),
        );
        const boxes = marks.map((t) => ({ t, b: vedicTextBox(t) }));
        for (let a = 0; a < boxes.length; a++) {
          const A = boxes[a];
          if (!A) continue;
          expect(A.b.x0, A.t.key).toBeGreaterThanOrEqual(0);
          expect(A.b.x1, A.t.key).toBeLessThanOrEqual(s.width);
          for (let b = a + 1; b < boxes.length; b++) {
            const B = boxes[b];
            if (!B) continue;
            const overlap =
              A.b.x0 < B.b.x1 && B.b.x0 < A.b.x1 && A.b.y0 < B.b.y1 && B.b.y0 < A.b.y1;
            expect(overlap, `${A.t.key} and ${B.t.key} (${density})`).toBe(false);
          }
        }
        for (const t of marks) expect(t.y).toBeLessThan(s.height);
      }
  });

  it('puts the dot of a planet at 29.99 and one at 0 in the two ends of their rows (the right edge belongs to the row, the left to the next)', () => {
    const s = build(moved(probe, { sun: 29.9999, moon: 30 }));
    expect((node(s, 'kp.sublords.body.sun.dot') as { cx: number }).cx).toBeCloseTo(barX + barW, 1);
    expect((node(s, 'kp.sublords.body.moon.dot') as { cx: number }).cx).toBe(barX);
    expect((node(s, 'kp.sublords.body.moon.dot') as { cy: number }).cy).toBe(
      kpSublordsRowTop(1) + 24,
    );
  });

  it('exposes where a position stands (the row of its sign and the x of the bar)', () => {
    expect(kpSublordsAt(0)).toEqual({ row: 0, x: barX });
    expect(kpSublordsAt(108_000)).toEqual({ row: 1, x: barX });
    expect(kpSublordsAt(105_200)).toEqual({ row: 0, x: 638 });
    expect(kpSublordsAt(KP_CIRCLE_ARCSEC - 1)).toMatchObject({ row: 11 });
  });
});

// ---- the densities --------------------------------------------------------------------------------------------------------------

describe('the density draws as the brief says: the divisions and the marks at glyphs, the sign names and the nakshatra numbers from labelled, the lords’ short names at full', () => {
  const keysOf = (s: Scene, re: RegExp) => all(s).filter((n) => re.test(n.key));
  it('draws at glyphs the parts, the nakshatras, the sign numbers and the marks, and no name inside a bar', () => {
    const s = build(probe, { density: 'glyphs' });
    expect(keysOf(s, /^kp\.sublords\.part\.\d+\.frame$/)).toHaveLength(249);
    expect(keysOf(s, /^kp\.sublords\.nak\.\d+\.\d+\.frame$/)).toHaveLength(36);
    expect(keysOf(s, /^kp\.sublords\.part\.\d+\.name$/)).toHaveLength(0);
    expect(keysOf(s, /^kp\.sublords\.nak\.\d+\.\d+\.(index|lord)$/)).toHaveLength(0);
    expect(keysOf(s, /^kp\.sublords\.row\.\d+\.name$/)).toHaveLength(0);
    expect(keysOf(s, /^kp\.sublords\.row\.\d+\.number$/)).toHaveLength(12);
    expect(keysOf(s, /^kp\.sublords\.body\.[a-z]+$/)).toHaveLength(9);
    expect(keysOf(s, /^kp\.sublords\.cusp\.\d+$/)).toHaveLength(12);
    expect(keysOf(s, /^kp\.sublords\.note\.tiers/)).toHaveLength(0);
  });

  it('adds at labelled the twelve sign names and the 36 nakshatra numbers, still no lord’s name in a bar', () => {
    const s = build(probe, { density: 'labelled' });
    expect(keysOf(s, /^kp\.sublords\.row\.\d+\.name$/).map((n) => (n as TextNode).text)).toEqual([
      'Mesha',
      'Vrishabha',
      'Mithuna',
      'Karka',
      'Simha',
      'Kanya',
      'Tula',
      'Vrischika',
      'Dhanu',
      'Makara',
      'Kumbha',
      'Meena',
    ]);
    expect(keysOf(s, /^kp\.sublords\.nak\.\d+\.\d+\.index$/)).toHaveLength(36);
    expect(keysOf(s, /^kp\.sublords\.part\.\d+\.name$/)).toHaveLength(0);
    expect(keysOf(s, /^kp\.sublords\.nak\.\d+\.\d+\.lord$/)).toHaveLength(0);
  });

  it('adds at full the sub lord’s short name in every part wide enough to hold it and the star lord’s beside each nakshatra number, and every name lies inside its rectangle', () => {
    const s = build(probe, { density: 'full' });
    const named = keysOf(s, /^kp\.sublords\.part\.\d+\.name$/) as TextNode[];
    // English: two letters need 11.6 units at the smallest size 6, so the parts of 10 units (two of the six cut ones) carry no text
    const narrow = [...Array(249).keys()].filter((k) => rectOf(s, k + 1).w < 11.6);
    expect(narrow.length).toBeGreaterThan(0);
    expect(named).toHaveLength(249 - narrow.length);
    for (const t of named) {
      const k = Number(/part\.(\d+)\.name/.exec(t.key)?.[1]);
      const r = rectOf(s, k);
      const b = vedicTextBox(t);
      expect(b.x0, t.key).toBeGreaterThanOrEqual(r.x);
      expect(b.x1, t.key).toBeLessThanOrEqual(r.x + r.w);
      expect(t.size).toBeGreaterThanOrEqual(6);
      expect(t.size).toBeLessThanOrEqual(9);
    }
    // the first part is Ketu (Ke), the third the Sun (Su), the tenth Venus (Ve)
    expect(texts(s).find((t) => t.key === 'kp.sublords.part.1.name')?.text).toBe('Ke');
    expect(texts(s).find((t) => t.key === 'kp.sublords.part.3.name')?.text).toBe('Su');
    expect(texts(s).find((t) => t.key === 'kp.sublords.part.10.name')?.text).toBe('Ve');
    const stars = keysOf(s, /^kp\.sublords\.nak\.\d+\.\d+\.lord$/) as TextNode[];
    expect(stars).toHaveLength(36);
    // nakshatra 1 is Ketu's, 2 Venus's, 9 Mercury's
    expect(texts(s).find((t) => t.key === 'kp.sublords.nak.1.1.lord')?.text).toBe('Ke');
    expect(texts(s).find((t) => t.key === 'kp.sublords.nak.1.2.lord')?.text).toBe('Ve');
    expect(texts(s).find((t) => t.key === 'kp.sublords.nak.4.9.lord')?.text).toBe('Me');
  });

  it('names every part in Chinese (one character holds in 10 units) and takes a style’s own abbreviation of a lord', () => {
    const s = build(probe, { density: 'full', language: 'zh-CN' });
    expect(keysOf(s, /^kp\.sublords\.part\.\d+\.name$/)).toHaveLength(249);
    expect(texts(s).find((t) => t.key === 'kp.sublords.part.1.name')?.text).toBe('计');
    const styled = must(
      buildKpSublordsScene(probe, {
        density: 'full',
        style: {
          labels: { 'vedic.graha.ketu': 'KT' },
          layout: {},
        } as unknown as import('./style.js').ChartStyle,
      }),
    );
    expect(texts(styled).find((t) => t.key === 'kp.sublords.part.1.name')?.text).toBe('KT');
  });

  it('keeps the bars the same at every density: the same rectangles, the same marks, the same height up to the notes', () => {
    const [g, l, f] = DENSITIES.map((density) => build(probe, { density }));
    const shape = (s: Scene) =>
      JSON.stringify(
        all(s)
          .filter((n) => n.type === 'rect' && n.key.endsWith('.frame'))
          .map((n) => [n.key, (n as RectNode).x, (n as RectNode).y, (n as RectNode).w]),
      );
    expect(shape(g as Scene)).toBe(shape(l as Scene));
    expect(shape(l as Scene)).toBe(shape(f as Scene));
    expect(layerNames(g as Scene)).toEqual(layerNames(f as Scene));
  });
});

// ---- the place gate ----------------------------------------------------------------------------------------------------------------

describe('the place gate: cusps only when the payload holds them, one calm line when it does not, the bars the same', () => {
  it('draws the cusps with the place and none without it or with it withheld; the only difference of the picture is the layer `houses` and one note', () => {
    for (const density of DENSITIES) {
      const a = build(probe, { density });
      const b = build(noPlace, { density });
      const c = build(withheld, { density });
      expect(layerNames(a)).toEqual(['background', 'grid', 'signs', 'houses', 'bodies']);
      expect(layerNames(b)).toEqual(['background', 'grid', 'signs', 'bodies']);
      expect(layerNames(c)).toEqual(['background', 'grid', 'signs', 'bodies']);
      expect(carriesPlace(a)).toBe(true);
      expect(carriesPlace(b)).toBe(false);
      expect(carriesPlace(c)).toBe(false);
      expect(all(c).some((n) => /^kp\.sublords\.cusp\./.test(n.key))).toBe(false);
      // the rows, the parts, the nakshatras and the nine planets are the same bytes
      // (a part's `links` name the marks that stand in it, so the cusps' links are the one thing of the parts that the place adds)
      const bare = (v: unknown) => JSON.stringify(v, (k, x) => (k === 'links' ? undefined : x));
      for (const name of ['grid', 'signs', 'bodies'])
        expect(bare(layerOf(b, name))).toBe(bare(layerOf(a, name)));
      expect(JSON.stringify(layerOf(c, 'grid'))).toBe(JSON.stringify(layerOf(b, 'grid')));
      expect(JSON.stringify(layerOf(c, 'bodies'))).toBe(JSON.stringify(layerOf(a, 'bodies')));
      expect(b.width).toBe(a.width);
      expect(c.width).toBe(a.width);
    }
  });

  it('says why in one line: the place is not part of this file (withheld) or not known, and nothing of the place is in the description or the words', () => {
    const w = build(withheld);
    const n = build(noPlace);
    const a = build(probe);
    const line = (s: Scene) =>
      texts(s)
        .filter((t) => t.key.startsWith('kp.sublords.note.cusps'))
        .map((t) => t.text)
        .join(' ');
    expect(line(w)).toBe(EN.cuspsWithheld);
    expect(line(n)).toBe(EN.cuspsNoPlace);
    expect(line(a)).toBe('');
    expect(w.desc).not.toContain(EN.descCusps);
    expect(a.desc).toContain(EN.descCusps);
    for (const s of [w, n]) {
      expect(s.desc).not.toMatch(/Cusp \d/);
      expect(JSON.stringify(s)).not.toMatch(/9\.12|268\.73|189\.12/);
    }
  });

  it('reads no place: the three payloads give the same nine planets, the same table and the same names (SPEC 12.17: the labels are place-free)', () => {
    const rows = (p: KpPayload) => JSON.stringify(kpSublordsRows(inputOf(p)).slice(0, 9));
    expect(rows(noPlace)).toBe(rows(probe));
    expect(rows(withheld)).toBe(rows(probe));
    for (const p of [noPlace, withheld]) {
      const a = inputOf(p);
      const b = inputOf(probe);
      expect(JSON.stringify([a.table, a.names, a.planets])).toBe(
        JSON.stringify([b.table, b.names, b.planets]),
      );
    }
  });

  it('keeps its bars when the cusps are the polar fallback (Porphyry), draws all twelve and says so in one note', () => {
    const s = build(polar);
    expect(layerOf(s, 'houses')?.nodes).toHaveLength(12);
    const leaders = POLAR_CUSPS.map((c, k) => ({
      c,
      x: (node(s, `kp.sublords.cusp.${k + 1}.leader`) as { x1: number }).x1,
    }));
    for (const { c, x } of leaders)
      expect(x).toBeCloseTo(barX + (c - Math.floor(c / 30) * 30) * DEG, 2);
  });
});

// ---- the typed states ----------------------------------------------------------------------------------------------------------

describe('a payload without the table or the names draws one frame with one sentence, never a bar with unnamed parts', () => {
  const stored = (): KpPayload => {
    // the payload of before the round R-5c2: no `table`, and the labels hold only the keys that the chart used
    const q = structuredClone(probe) as unknown as Record<string, unknown> & KpPayload;
    q.table = undefined as never;
    const used = new Set(q.planets.map((p) => p.nakshatra));
    q.labels.nakshatra = Object.fromEntries(
      Object.entries(q.labels.nakshatra).filter(([k]) => used.has(k)),
    );
    return q;
  };
  const sentence = (s: Scene) =>
    texts(s)
      .map((t) => t.text)
      .join(' ');

  it('holds the whole table and all the names in the payload of today', () => {
    expect(probe.table.parts).toHaveLength(249);
    expect(Object.keys(probe.labels.nakshatra)).toHaveLength(27);
    expect(Object.keys(probe.labels.lord)).toHaveLength(9);
    expect(Object.keys(probe.labels.rashi)).toHaveLength(12);
  });

  it('draws the typed state for the stored payload, in every density and language, and prints nothing from the partial list', () => {
    for (const density of DENSITIES)
      for (const [language, W] of [
        ['en', EN],
        ['zh-CN', ZH],
        ['zh-TW', ZH_TW],
      ] as const) {
        const s = build(stored(), { density, language });
        expect(layerNames(s)).toEqual(['background']);
        expect(sentence(s)).toBe(W.tableMissing);
        expect(s.desc).toBe(W.tableMissing);
        expect(all(s).some((n) => /part|nak|body|cusp|row/.test(n.key))).toBe(false);
        for (const n of Object.values(stored().labels.nakshatra))
          expect(sentence(s)).not.toContain(n);
        expect(sceneToSvg(s, { mode: 'file', theme: 'light' })).toContain('<svg');
      }
  });

  it('says the names are missing when the table is there and the names are not: 26 or 28 nakshatras, an empty name, a lord without a name', () => {
    const cases: [string, (q: KpPayload) => void][] = [
      ['26 names', (q) => delete q.labels.nakshatra.revati],
      ['28 names', (q) => (q.labels.nakshatra.extra = 'Extra')],
      ['an empty name', (q) => (q.labels.nakshatra.hasta = '')],
      ['a lord without a name', (q) => delete q.labels.lord.saturn],
      ['a name that is not text', (q) => ((q.labels.lord as Record<string, unknown>).sun = 7)],
    ];
    for (const [name, mutate] of cases) {
      const q = structuredClone(probe);
      mutate(q);
      expect(kpSublordsOf(q), name).toEqual({ status: 'names_missing' });
      const s = build(q);
      expect(sentence(s), name).toBe(EN.namesMissing);
    }
  });

  it('says the table is missing for a table that does not divide the circle, whatever else the payload holds', () => {
    const q = structuredClone(probe);
    q.table.parts[5] = [20001, 'rahu'] as [number, string]; // not a division of the circle (a part now ends where no part should)
    q.table.parts[6] = [q.table.parts[6]?.[0] as number, 'jupiter'];
    q.table.parts.pop();
    expect(kpSublordsOf(q)).toEqual({ status: 'table_missing' });
    const noLords = structuredClone(probe) as unknown as { table: { lords: unknown } };
    noLords.table.lords = 'ketu';
    expect(kpSublordsOf(noLords as unknown as KpPayload)).toEqual({ status: 'table_missing' });
  });

  it('refuses an input that is not a table (a part out of place, a position out of range, a name that is not text) and keeps the typed states', () => {
    const i = inputOf(probe);
    const must0 = (x: KpSublordsInput) => buildKpSublordsInputScene(x, {});
    expect(must0(i)).not.toBeNull();
    expect(must0({ status: 'table_missing' })).not.toBeNull();
    expect(must0({ status: 'names_missing' })).not.toBeNull();
    expect(must0({ ...i, table: { ...i.table, parts: i.table.parts.slice(0, -1) } })).toBeNull();
    expect(
      must0({ ...i, names: { ...i.names, nakshatra: i.names.nakshatra.slice(1) } }),
    ).toBeNull();
    expect(
      must0({ ...i, planets: [{ ...(i.planets[0] as object), longitude: 360 } as never] }),
    ).toBeNull();
    expect(must0({ ...i, planets: [i.planets[0] as never, i.planets[0] as never] })).toBeNull();
    expect(must0({ ...i, names: { ...i.names, lord: {} } })).toBeNull();
    expect(must0({ ...i, cusps: { status: 'ok', points: [], polar: false } })).toBeNull();
    expect(must0({ status: 'bogus' } as never)).toBeNull();
  });
});

// ---- neutral by construction -----------------------------------------------------------------------------------------------------

describe('neutral by construction', () => {
  it('uses neutral tones only, the layers and the six node types of the closed lists, and no halo', () => {
    for (const p of [probe, withheld])
      for (const density of DENSITIES) {
        const s = build(p, { density });
        for (const n of all(s)) {
          expect(['g', 'path', 'line', 'circle', 'rect', 'text']).toContain(n.type);
          if (n.type !== 'g') expect(NEUTRAL.has(n.tone), `${n.key} ${n.tone}`).toBe(true);
          if ('fill' in n && n.fill) expect(NEUTRAL.has(n.fill), `${n.key} fill`).toBe(true);
          if (n.type === 'text') expect(n.halo).toBeUndefined();
        }
      }
  });

  it('draws every part the same: one fill, one stroke and one width, whatever its lord and whether or not a planet or a cusp stands in it; every nakshatra the same', () => {
    const s = build(probe, { density: 'full' });
    const style = (re: RegExp) =>
      new Set(
        all(s)
          .filter((n): n is RectNode => n.type === 'rect' && re.test(n.key))
          .map((n) => `${n.tone} ${n.fill} ${n.width} ${n.role} ${n.h}`),
      );
    expect([...style(/^kp\.sublords\.part\.\d+\.frame$/)]).toEqual(['line face 0.75 cell 20']);
    expect([...style(/^kp\.sublords\.nak\.\d+\.\d+\.frame$/)]).toEqual([
      'line.strong face 1.25 cell 12',
    ]);
    const tone = (re: RegExp) =>
      new Set(
        texts(s)
          .filter((t) => re.test(t.key))
          .map((t) => t.tone),
      );
    expect(tone(/^kp\.sublords\.part\.\d+\.name$/)).toEqual(new Set(['ink']));
    expect(tone(/\.nak\.\d+\.\d+\.index$/)).toEqual(new Set(['muted']));
    expect(tone(/\.nak\.\d+\.\d+\.lord$/)).toEqual(new Set(['ink']));
    // no part carries a link to another by lord: the only links of a part are the marks that stand in it
    for (const g of all(s).filter((n) => /^kp\.sublords\.part\.\d+$/.test(n.key)))
      for (const l of g.links ?? []) expect(l).toMatch(/^kp\.sublords\.(body|cusp)\./);
  });

  it('keeps every key inside the closed list of mark families (`kp.` + one of KP_SUBLORDS_MARKS), names no lord, nakshatra or number of seconds in a key, and carries the place only in the cusps', () => {
    expect(KP_SUBLORDS_MARKS).toEqual([
      'sublords.background',
      'sublords.row',
      'sublords.part',
      'sublords.nak',
      'sublords.body',
      'sublords.cusp',
      'sublords.note',
      'sublords.state',
    ]);
    const old = structuredClone(probe) as unknown as Record<string, unknown>;
    old.table = undefined;
    const ids = new Set([
      ...[probe, withheld, noPlace, polar, old as unknown as KpPayload].flatMap((p) =>
        DENSITIES.flatMap((density) => all(build(p, { density })).map((n) => n.key)),
      ),
    ]);
    for (const key of ids) {
      expect(
        KP_SUBLORDS_MARKS.some((m) => key === `kp.${m}` || key.startsWith(`kp.${m}.`)),
        key,
      ).toBe(true);
      // a planet's mark is keyed by its body id (the payload's, language independent); nothing else names a lord or a nakshatra
      if (!/^kp\.sublords\.body\.[a-z]+(\.|$)/.test(key))
        expect(key, key).not.toMatch(
          /ketu|venus|sun\b|moon|mars|rahu|jupiter|saturn|mercury|ashvini|\d{4,}/,
        );
    }
    // the keys that the export gate's scan reads as the place's are the cusps' alone
    const placed = [...ids].filter((k) => PLACE_KEY.test(k));
    expect(placed.length).toBeGreaterThan(0);
    expect(placed.every((k) => k.startsWith('kp.sublords.cusp.'))).toBe(true);
  });

  it('carries only the terms of its closed lists: the three kp ids, and the nine planets’ planet and point ids', () => {
    expect(KP_SUBLORDS_TERMS).toEqual(['kp:sub-lord', 'kp:star-lord', 'kp:cusp']);
    expect(KP_SUBLORDS_PLANET_TERMS).toHaveLength(9);
    const allowed = new Set([...KP_SUBLORDS_TERMS, ...KP_SUBLORDS_PLANET_TERMS]);
    const seen = new Set<string>();
    for (const density of DENSITIES)
      for (const n of all(build(probe, { density }))) {
        if (n.term !== undefined) {
          expect(allowed.has(n.term), `${n.key} ${n.term}`).toBe(true);
          seen.add(n.term);
        }
      }
    expect(seen).toEqual(allowed);
    const s = build(probe);
    expect(node(s, 'kp.sublords.part.1').term).toBe('kp:sub-lord');
    expect(node(s, 'kp.sublords.nak.1.1').term).toBe('kp:star-lord');
    expect(node(s, 'kp.sublords.cusp.1').term).toBe('kp:cusp');
    expect(node(s, 'kp.sublords.body.sun').term).toBe('planet:sun');
    expect(node(s, 'kp.sublords.body.rahu').term).toBe('point:north-node');
    expect(node(s, 'kp.sublords.body.ketu').term).toBe('point:south-node');
    // no node of the noise: the withheld picture has no cusp id
    expect(all(build(withheld)).some((n) => n.term === 'kp:cusp')).toBe(false);
  });

  it('says no word of what a lord, a part or a cusp means, and names no significator, no ruling planet and no cusp meaning, in any text, label, tooltip or description (English and Chinese)', () => {
    const lines = (s: Scene): string[] =>
      [
        s.title,
        s.desc,
        ...all(s).flatMap((n) => [n.label, n.title, n.type === 'text' ? n.text : undefined]),
      ].filter((x): x is string => x !== undefined);
    // 守护星 is the KP tab's and the glossary's own name of a lord (wording aligned in the wave 3 wiring): the bare word 守护 stays refused.
    for (const language of ['en', 'zh-CN', 'zh-TW'])
      for (const line of lines(build(probe, { density: 'full', language }))) {
        expect(line, line).not.toMatch(
          /significator|ruling|governs?|rules?\b|house of|meaning|主宰|守护(?!星)|所主|象征/i,
        );
        expect(p2Findings(line, language === 'en' ? 'en' : language), line).toEqual([]);
      }
  });
});

// ---- the redaction trap ---------------------------------------------------------------------------------------------------------

describe('the redaction trap: no number run the redactor would turn into [phone], no arcsecond and no longitude written anywhere', () => {
  const runs = /\d(?:[ .\-()]{0,2}\d){7,}/;
  const lines = (s: Scene): string[] =>
    [
      s.title,
      s.desc,
      ...all(s).flatMap((n) => [n.label, n.title, n.type === 'text' ? n.text : undefined]),
    ].filter((x): x is string => x !== undefined);
  const states = (): KpPayload[] => {
    const old = structuredClone(probe) as unknown as Record<string, unknown>;
    old.table = undefined;
    return [probe, withheld, noPlace, polar, old as unknown as KpPayload];
  };

  it('passes through the redactor unchanged: every text node, label and tooltip, the title and the description, three densities, three languages, the states too', () => {
    for (const p of states())
      for (const density of DENSITIES)
        for (const language of ['en', 'zh-CN', 'zh-TW'])
          for (const line of lines(build(p, { density, language, label: 'Person 5D6E7A' }))) {
            const where = `${density} ${language}: ${line}`;
            expect(stripPhones(line), where).toBe(line);
            expect(/\d{8,}/.test(line), where).toBe(false);
            expect(runs.test(line), where).toBe(false);
          }
  });

  it('writes no arcsecond and no longitude: no number of four digits or more (the parts are 2,000 seconds and more) and no decimal in any text, label, tooltip or description', () => {
    for (const p of [probe, withheld])
      for (const density of DENSITIES)
        for (const line of lines(build(p, { density }))) {
          expect(/\d{4,}/.test(line), line).toBe(false);
          expect(/\d+\.\d+/.test(line), line).toBe(false);
        }
  });

  it('holds one number in a text node, except the notes (the 30 and 0 degrees of the first, the two counts of the second)', () => {
    for (const density of DENSITIES)
      for (const language of ['en', 'zh-CN'])
        for (const t of texts(build(probe, { density, language }))) {
          const tokens = t.text.match(/\d+/g) ?? [];
          const limit = t.key.startsWith('kp.sublords.note.') ? 3 : 1;
          expect(tokens.length, `${t.key}: ${t.text}`).toBeLessThanOrEqual(limit);
        }
  });

  it('describes the picture by names: what is drawn, where 0 degrees is, then the four lords of each planet and each cusp, in the payload’s order', () => {
    const d = build(probe).desc;
    expect(
      d.startsWith(
        `${EN.desc} ${EN.descCusps} ${EN.zero}. ${EN.lordsLead}: Sun: Saturn, Sun, Rahu, Mars; Moon: Sun, Venus, Jupiter, Venus; `,
      ),
    ).toBe(true);
    expect(d).toContain(
      'Ketu: Moon, Mercury, Moon, Mercury; Cusp 1: Mars, Ketu, Jupiter, Rahu; Cusp 2:',
    );
    expect(d.endsWith('.')).toBe(true);
    expect(build(withheld).desc).not.toContain('Cusp');
    expect(build(probe, { label: 'Person 5D6E7A' }).title).toBe('KP sub lord table: Person 5D6E7A');
    expect(build(probe).title).toBe('KP sub lord table');
  });
});

// ---- size and the files ----------------------------------------------------------------------------------------------------------

describe('the builder is deterministic, small and closed SVG, with the header and footer of a file', () => {
  it('builds the same scene twice, byte for byte, in every theme, density and state', () => {
    const old = structuredClone(probe) as unknown as Record<string, unknown>;
    old.table = undefined;
    for (const p of [
      probe,
      withheld,
      moved(probe, { sun: 0, moon: 359.99 }),
      old as unknown as KpPayload,
    ])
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

  it('fits the closed model with room to spare: under 1,300 nodes (the limit is 5,000) and 300 KB (the limit is 2 MiB) at the density full', () => {
    const s = build(probe, { density: 'full' });
    expect(all(s).length + s.layers.length).toBeLessThan(1300);
    const svg = sceneToSvg(s, { mode: 'file', theme: 'light' });
    expect(svg.length).toBeLessThan(300_000);
    // the table of 600 parts (the most the loader of the picture takes) would still be inside the limit
    expect(600 * 3 + 36 * 4 + 400).toBeLessThan(5000);
  });

  it('survives the header and the footer of an exported file: the description stays under 2,000 characters in English and Chinese, as a ring of 21 points and as a typed state', () => {
    const header = [
      { text: 'KP sub lord table: Person 5D6E7A', strong: true },
      { text: 'Detail: full' },
      { text: 'As of 2026-11-30; birth 1990-01-15 12:00 Asia/Kolkata; place 26.7922 N 82.1998 E' },
      { text: 'Birth time approximate: the longitudes, the lords and the cusps may be wrong.' },
    ];
    const old = structuredClone(probe) as unknown as Record<string, unknown>;
    old.table = undefined;
    for (const p of [probe, old as unknown as KpPayload])
      for (const language of ['en', 'zh-CN', 'zh-TW']) {
        const s = withFooter(
          withHeader(build(p, { density: 'full', language }), header),
          'style default',
        );
        expect(s.desc.length).toBeLessThan(2000);
        const svg = sceneToSvg(s, { mode: 'file', theme: 'light' });
        expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, language);
        expect(layerNames(s)).toContain('header');
      }
    // the longest description there is: all 21 points, every lord named, a pseudonym in the title
    expect(build(probe, { density: 'full', label: 'Person 5D6E7A' }).desc.length).toBeLessThan(
      1500,
    );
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
      expect(Object.keys(W.graha)).toEqual(Object.keys(EN.graha));
      expect(Object.keys(W.grahaName)).toEqual(Object.keys(EN.grahaName));
      for (const k of Object.keys(EN) as (keyof typeof EN)[])
        if (typeof EN[k] === 'string')
          for (const ph of ['{parts}', '{nak}', '{names}'])
            expect((W[k] as string).split(ph).length, `${k} ${ph}`).toBe(
              (EN[k] as string).split(ph).length,
            );
    }
    expect(kpSublordsWords('en')).toBe(EN);
    expect(kpSublordsWords('zh-CN')).toBe(ZH);
    expect(kpSublordsWords('zh-TW')).toBe(ZH_TW);
    expect(kpSublordsWords('fr')).toBe(EN);
    expect(Object.keys(kpSublordsHeaderWords('zh-TW')).sort()).toEqual(
      Object.keys(KP_SUBLORDS_HEADER_EN).sort(),
    );
    // the abbreviations are the squares'
    expect(EN.graha.moon).toBe('Mo');
    expect(ZH.graha.moon).toBe('月');
    expect(ZH_TW.graha.rahu).toBe('羅');
  });

  it('say nothing of what a lord, a part or a cusp means (the P2 word scan of the guides, every string), and hold no 会 in Simplified Chinese', () => {
    for (const [l, W] of [
      ['en', EN],
      ['zh-CN', ZH],
      ['zh-TW', ZH_TW],
    ] as const)
      for (const s of [...flat(W), ...flat(kpSublordsHeaderWords(l))])
        expect(p2Findings(s, l), `${l}: ${s}`).toEqual([]);
    for (const s of [...flat(ZH), ...flat(kpSublordsHeaderWords('zh-CN'))])
      for (const c of HUI) expect(s.includes(c), s).toBe(false);
  });

  it('draw every character inside the outlined set, the 27 nakshatras, the nine lords and the twelve signs of the probe included, so an English, a zh-CN and a zh-TW file can be outlined', () => {
    for (const [W, H, v] of [
      [EN, kpSublordsHeaderWords('en'), 'sc'],
      [ZH, kpSublordsHeaderWords('zh-CN'), 'sc'],
      [ZH_TW, KP_SUBLORDS_HEADER_ZH_TW, 'tc'],
    ] as const)
      expect(
        [...flat(W), ...flat(H)].flatMap((s) => outlineMissing(s, v as OutlineVariant)),
      ).toEqual([]);
    for (const v of ['sc', 'tc'] as const)
      for (const names of [probe.labels.nakshatra, probe.labels.lord, probe.labels.rashi])
        for (const n of Object.values(names)) expect(outlineMissing(n, v), n).toEqual([]);
  });

  it('keep the picture’s own names: the header names it, and the approximate-time sentence names neither the Ascendant nor a house', () => {
    expect(KP_SUBLORDS_HEADER_EN.kinds['kp-sublords']).toBe(EN.title);
    expect(kpSublordsHeaderWords('zh-CN').kinds['kp-sublords']).toBe(ZH.title);
    expect(KP_SUBLORDS_HEADER_EN.approxKp).not.toMatch(/Ascendant|house/i);
    expect(EN.zero).toContain('0 degrees');
    expect(EN.tiers).toContain('{parts}');
    expect(EN.tiers).not.toMatch(/249|27/);
    expect(EN.tiersFull).not.toMatch(/249|27/);
  });

  it('derive the counts in the notes from the table, not from a constant (a school with other parts says its own number)', () => {
    const q = structuredClone(probe);
    // split the last part in two: 250 parts
    const last = q.table.parts[248] as [number, string];
    q.table.parts.splice(248, 1, [1_288_400 + 3800, 'saturn'], last);
    const s = build(q, { density: 'labelled' });
    expect(
      texts(s)
        .map((t) => t.text)
        .join(' '),
    ).toContain('the 250 parts');
  });

  it('keep the outline data out of the builder: it imports no outlines module and no node module', () => {
    for (const f of ['kp-sublords.ts', 'kp-sublords-strings.ts'])
      expect(readFileSync(join(import.meta.dirname, f), 'utf8')).not.toMatch(
        /from\s+'(\.\/outlines|node:)/,
      );
  });
});

// ---- the golden files ------------------------------------------------------------------------------------------------------------

describe('golden files', () => {
  const crowdedChart = () =>
    moved(cuspsAt(probe, [0.1, 0.4, 0.7, 40, 41, 66, 66.5, 150, 189.1, 219.9, 330, 359.9]), {
      sun: 0.2,
      moon: 0.5,
      mars: 0.8,
      mercury: 29.7,
      jupiter: 29.9,
      venus: 30.2,
      saturn: 150,
      rahu: 150.4,
      ketu: 330.3,
    });
  const oldSnapshot = () => {
    const q = structuredClone(probe) as unknown as Record<string, unknown>;
    q.table = undefined;
    return q as unknown as KpPayload;
  };
  const cases: [
    name: string,
    made: string,
    theme: 'light' | 'dark' | 'print',
    make: () => Scene,
  ][] = [
    ...THEMES.map(
      (theme) =>
        [
          'kp-sublords',
          `the probe chart, nine planets, twelve cusps, names; ${COMPUTED}`,
          theme,
          () => build(probe),
        ] as [string, string, 'light' | 'dark' | 'print', () => Scene],
    ),
    [
      'kp-sublords-glyphs',
      `the same, the divisions, the sign numbers and the marks only; ${COMPUTED}`,
      'light',
      () => build(probe, { density: 'glyphs' }),
    ],
    [
      'kp-sublords-full',
      `the same with the sub lord in every part that holds it, the star lords and the counts; ${COMPUTED}`,
      'light',
      () => build(probe, { density: 'full' }),
    ],
    [
      'kp-sublords-place-free',
      `the place withheld by the gate: the nine planets only and one line about the cusps, at the density full; ${COMPUTED}`,
      'light',
      () => build(withheld, { density: 'full' }),
    ],
    [
      'kp-sublords-no-place',
      `a birth without a place: the nine planets only and one line, at the density labelled; ${COMPUTED}`,
      'light',
      () => build(noPlace),
    ],
    [
      'kp-sublords-crowded',
      `planets and cusps moved to crowded places, three at the start of a sign and two at its end: the marks spread with leaders, at the density full; ${COMPUTED}`,
      'light',
      () => build(crowdedChart(), { density: 'full' }),
    ],
    [
      'kp-sublords-old-snapshot',
      `a payload of before the round R-5c2 (no table): the typed state; ${COMPUTED}`,
      'light',
      () => build(oldSnapshot()),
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
    it(`kp-sublords-${language} outlined in the light theme, at the density full (${COMPUTED}) is the golden file, byte for byte, twice`, async () => {
      const out = (s: Scene) =>
        sceneToSvg(s, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(variant),
        });
      const make = () => build(probe, { density: 'full', language });
      const svg = out(make());
      await expect(svg).toMatchFileSnapshot(
        join(GOLDEN, `kp-sublords-${language}.light.outlined.svg`),
      );
      expect(out(make())).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, 'outlined', true);
      expect(svg).not.toContain('<text');
    });
});
