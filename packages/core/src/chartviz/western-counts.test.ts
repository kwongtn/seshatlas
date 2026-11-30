// The Western counts picture (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.6), pure scene tests on the repo's own Western test chart
// (`test-payloads.ts`: 1990-03-15 08:30 at Shanghai time, with houses, the true node and Chiron on a stand-in backend), `computed, not a
// published value`. The hand grid below is counted from the signs of the thirteen bodies (see `HAND`), NEVER computed here. Phase 1 of the
// build: what needs a closed list that the wiring edits (the `element:*` and `modality:*` terms of `terms.ts`, the kind row, the export
// strings) is tested in the wiring; here the ids are checked against the lists this module exports.
// (The builder is `western-counts-picture.ts`: `western-counts.ts` is the older helper that the tab uses, and `western-full.test.ts` holds its tests.)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { p2Findings } from '../guides/p2.js';
import type { WesternPayload } from '../providers/western.js';
import { stripPhones } from '../redaction/index.js';
import { withHeader } from './header.js';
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
import { westernPlanetsOnly, westernWithHouses } from './test-payloads.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';
import {
  WESTERN_ELEMENTS,
  WESTERN_MODALITIES,
  type WesternElement,
  type WesternModality,
  westernCounts,
} from './western-counts.js';
import {
  buildWesternCountsInputScene,
  buildWesternCountsScene,
  WESTERN_COUNTS_MARKS,
  WESTERN_COUNTS_OTHER_TERMS,
  WESTERN_COUNTS_SIGN,
  WESTERN_COUNTS_TERMS,
  type WesternCountsInput,
  westernCountsOf,
  westernCountsRows,
} from './western-counts-picture.js';
import {
  WESTERN_COUNTS_STRINGS_EN as EN,
  WESTERN_COUNTS_HEADER_EN,
  WESTERN_COUNTS_HEADER_ZH_TW,
  WESTERN_COUNTS_REASONS,
  westernCountsHeaderWords,
  westernCountsWords,
  WESTERN_COUNTS_STRINGS_ZH_CN as ZH,
  WESTERN_COUNTS_STRINGS_ZH_TW as ZH_TW,
} from './western-counts-strings.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const DENSITIES: readonly Density[] = ['glyphs', 'labelled', 'full'];
const LANGUAGES = ['en', 'zh-CN', 'zh-TW'] as const;
const COMPUTED = 'computed, not a published value';
/** The 会 of the Chinese lint, written as an escape so that this file does not hold the character. */
const HUI = ['会', '會'];

// ---- the chart, counted by hand ------------------------------------------------------------------------------------------------------
// The thirteen bodies of the chart and their signs (the same list `western-full.test.ts` counts): sun pisces, moon scorpio, mercury pisces,
// venus aquarius, mars aquarius, jupiter cancer, saturn capricorn, uranus capricorn, neptune capricorn, pluto scorpio, north node aquarius,
// south node leo, chiron aries. A sign is one cell: pisces is water mutable, scorpio water fixed, aquarius air fixed, cancer water cardinal,
// capricorn earth cardinal, leo fire fixed, aries fire cardinal.
const HAND: Readonly<Record<WesternElement, Readonly<Record<WesternModality, number>>>> = {
  fire: { cardinal: 1, fixed: 1, mutable: 0 }, // chiron in aries; the south node in leo
  earth: { cardinal: 3, fixed: 0, mutable: 0 }, // saturn, uranus and neptune in capricorn
  air: { cardinal: 0, fixed: 3, mutable: 0 }, // venus, mars and the north node in aquarius
  water: { cardinal: 1, fixed: 2, mutable: 2 }, // jupiter in cancer; the moon and pluto in scorpio; the sun and mercury in pisces
};
const SIGN_NAMES = {
  fire: { cardinal: 'aries', fixed: 'leo', mutable: 'sagittarius' },
  earth: { cardinal: 'capricorn', fixed: 'taurus', mutable: 'virgo' },
  air: { cardinal: 'libra', fixed: 'aquarius', mutable: 'gemini' },
  water: { cardinal: 'cancer', fixed: 'scorpio', mutable: 'pisces' },
} as const;

let natal: WesternPayload;
beforeAll(async () => {
  natal = await westernWithHouses();
});

const must = (s: Scene | null): Scene => {
  if (!s) throw new Error('no scene');
  return s;
};
const build = (
  p: WesternPayload,
  o: { density?: Density; language?: string; label?: string } = {},
) => must(buildWesternCountsScene(p, o));
const okInput = (p: WesternPayload): Extract<WesternCountsInput, { status: 'ok' }> => {
  const i = westernCountsOf(p);
  if (i?.status !== 'ok') throw new Error('no counts');
  return i;
};
const all = (s: Pick<Scene, 'layers'>): SceneNode[] => [...walkNodes(s.layers)];
const texts = (s: Scene): TextNode[] => all(s).filter((n): n is TextNode => n.type === 'text');
const node = (s: Scene, key: string): SceneNode => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};
const NEUTRAL = new Set(['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face']);
/** The place pattern of the export route's fail-closed scan, copied from `apps/server/src/context/charts-export-scene.ts` (PLACE_KEY): core cannot import the server. */
const PLACE_KEY =
  /^western\.(angles?|houses?)(\.|$)|^vedic\.north\.|^vedic\.south\.mark\.asc(\.|$)|(^|\.)(asc|mc|dsc|ic|vertex)(\.|$)/;
const carriesPlace = (s: Scene): boolean =>
  s.layers.some((l) => l.name === 'houses' || l.name === 'angles') ||
  all(s).some((n) => PLACE_KEY.test(n.key));
const lines = (s: Scene): string[] =>
  [
    s.title,
    s.desc,
    ...all(s).flatMap((n) => [n.label, n.title, n.type === 'text' ? n.text : undefined]),
  ].filter((x): x is string => x !== undefined);
const countOf = (s: Scene, e: WesternElement, m: WesternModality): TextNode =>
  node(s, `western.counts.cell.${e}.${m}.count`) as TextNode;
const sceneKeysOf = (s: Scene) => all(s).map((n) => n.key);

/** The chart's bodies with the same signs but another place of the birth: the angles and the houses gone, as for a withheld place. */
function withoutPlace(p: WesternPayload): WesternPayload {
  const q = structuredClone(p) as unknown as {
    natal: {
      angles: unknown[];
      houses: unknown;
      bodies: Record<string, unknown>[];
    };
  };
  q.natal.angles = [];
  q.natal.houses = { status: 'unavailable', reason: 'place_withheld' };
  for (const b of q.natal.bodies) {
    delete b.house;
    delete b.natal_house;
  }
  return q as unknown as WesternPayload;
}
/** Every field of the payload but the body ids and signs of the natal chart removed: the least the picture may read. */
function onlySigns(p: WesternPayload): WesternPayload {
  const n = p.natal;
  if (n?.status !== 'ok') throw new Error('no natal chart');
  return {
    natal: { status: 'ok', bodies: n.bodies.map(({ body, sign }) => ({ body, sign })) },
  } as unknown as WesternPayload;
}
/** The chart with the thirteen bodies replaced by `signs` (one body for each). */
function withSigns(p: WesternPayload, signs: readonly string[]): WesternPayload {
  const n = p.natal;
  if (n?.status !== 'ok') throw new Error('no natal chart');
  return {
    ...p,
    natal: {
      ...n,
      bodies: signs.map((sign, i) => ({ ...(n.bodies[0] as object), body: `b${i}`, sign })),
    },
  } as unknown as WesternPayload;
}
const unknownTime = (p: WesternPayload) =>
  ({ ...p, natal: { status: 'not_computable', reason: 'BIRTH_TIME_UNKNOWN' } }) as WesternPayload;
const cellsOf = (i: WesternCountsInput) =>
  WESTERN_ELEMENTS.map((e) =>
    WESTERN_MODALITIES.map((m) => (i.status === 'ok' ? i.cells[e][m] : -1)),
  );

// ---- the adapter and the rows -------------------------------------------------------------------------------------------------------

describe('westernCountsOf and westernCountsRows: the payload as the picture reads it', () => {
  it('has the thirteen bodies of the hand count, each with the sign the comment above says', () => {
    const n = natal.natal;
    if (n?.status !== 'ok') throw new Error('no natal chart');
    expect(n.bodies.map((b) => `${b.body}:${b.sign}`)).toEqual([
      'sun:pisces',
      'moon:scorpio',
      'mercury:pisces',
      'venus:aquarius',
      'mars:aquarius',
      'jupiter:cancer',
      'saturn:capricorn',
      'uranus:capricorn',
      'neptune:capricorn',
      'pluto:scorpio',
      'north_node:aquarius',
      'south_node:leo',
      'chiron:aries',
    ]);
  });

  it('reads the twelve cells of the chart, equal to the hand grid', () => {
    expect(okInput(natal).cells).toEqual(HAND);
  });

  it('agrees with the tab’s counts: the sum of each row is the element count, the sum of each column the modality count (the sums are asserted here and never drawn)', () => {
    const c = westernCounts(natal);
    const i = okInput(natal);
    for (const e of WESTERN_ELEMENTS)
      expect(
        WESTERN_MODALITIES.reduce((a, m) => a + i.cells[e][m], 0),
        e,
      ).toBe(c?.elements[e]);
    for (const m of WESTERN_MODALITIES)
      expect(
        WESTERN_ELEMENTS.reduce((a, e) => a + i.cells[e][m], 0),
        m,
      ).toBe(c?.modalities[m]);
    // ... for any list of signs, not only this chart: one body in every sign, then three in Aries and one in Pisces
    const every = [
      ...WESTERN_ELEMENTS.flatMap((e) => WESTERN_MODALITIES.map((m) => SIGN_NAMES[e][m])),
    ];
    for (const signs of [every, ['aries', 'aries', 'aries', 'pisces'], ['leo']]) {
      const p = withSigns(natal, signs);
      const x = okInput(p);
      const y = westernCounts(p);
      for (const e of WESTERN_ELEMENTS)
        expect(
          WESTERN_MODALITIES.reduce((a, m) => a + x.cells[e][m], 0),
          `${signs.join()} ${e}`,
        ).toBe(y?.elements[e]);
      for (const m of WESTERN_MODALITIES)
        expect(
          WESTERN_ELEMENTS.reduce((a, e) => a + x.cells[e][m], 0),
          `${signs.join()} ${m}`,
        ).toBe(y?.modalities[m]);
    }
  });

  it('puts every sign in its own cell: the cell of a sign is the one with its element and its modality, and each of the twelve cells has exactly one', () => {
    expect(JSON.parse(JSON.stringify(WESTERN_COUNTS_SIGN))).toEqual(SIGN_NAMES);
    // one body in every sign: every cell holds exactly one
    const every = WESTERN_ELEMENTS.flatMap((e) => WESTERN_MODALITIES.map((m) => SIGN_NAMES[e][m]));
    expect(new Set(every).size).toBe(12);
    expect(okInput(withSigns(natal, every)).cells).toEqual({
      fire: { cardinal: 1, fixed: 1, mutable: 1 },
      earth: { cardinal: 1, fixed: 1, mutable: 1 },
      air: { cardinal: 1, fixed: 1, mutable: 1 },
      water: { cardinal: 1, fixed: 1, mutable: 1 },
    });
  });

  it('gives the table twin one row for each element, one cell for each modality with its sign, one number in each, and no total anywhere', () => {
    const rows = westernCountsRows(okInput(natal));
    expect(rows.map((r) => r.element)).toEqual([...WESTERN_ELEMENTS]);
    for (const r of rows) {
      expect(r.cells.map((c) => c.modality)).toEqual([...WESTERN_MODALITIES]);
      expect(Object.keys(r).sort()).toEqual(['cells', 'element']);
      for (const c of r.cells) {
        expect(c.count).toBe(HAND[r.element][c.modality]);
        expect(c.sign).toBe(SIGN_NAMES[r.element][c.modality]);
        expect(Object.keys(c).sort()).toEqual(['count', 'modality', 'sign']);
      }
    }
    // the sums of the chart (13 bodies, 5 fire and earth..., 6 fixed) are nowhere in the rows
    const json = JSON.stringify(rows);
    for (const sum of ['13', '5', '6']) expect(json).not.toContain(`:${sum}`);
    expect(json).not.toMatch(/total|sum/i);
    expect(westernCountsRows({ status: 'unavailable', reason: 'birth_time_unknown' })).toEqual([]);
  });

  it('counts a cell with no body as 0, and a chart of one body as one 1 and eleven 0', () => {
    expect(HAND.fire.mutable).toBe(0);
    const one = okInput(withSigns(natal, ['leo']));
    expect(cellsOf(one)).toEqual([
      [0, 1, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ]);
    const none = okInput(withSigns(natal, []));
    expect(cellsOf(none).flat()).toEqual(Array(12).fill(0));
    // a 0 is drawn, as the number 0 in its own cell
    const s = must(buildWesternCountsInputScene(one));
    expect(countOf(s, 'fire', 'fixed').text).toBe('1');
    expect(countOf(s, 'fire', 'cardinal').text).toBe('0');
    expect(countOf(s, 'water', 'mutable').text).toBe('0');
  });

  it('is null without a natal chart, and the typed state when the chart cannot be computed without the birth time', () => {
    expect(westernCountsOf({ ...natal, natal: null })).toBeNull();
    expect(buildWesternCountsScene({ ...natal, natal: null })).toBeNull();
    expect(westernCountsOf(unknownTime(natal))).toEqual({
      status: 'unavailable',
      reason: 'birth_time_unknown',
    });
    expect(WESTERN_COUNTS_REASONS).toEqual(['birth_time_unknown']);
    // a natal chart this reader does not know gives nothing, not a half picture
    for (const bad of [
      { status: 'not_computable', reason: 'SOMETHING_ELSE' },
      { status: 'future' },
      { status: 'ok', bodies: 'sun' },
      { status: 'ok' },
      null,
      7,
    ])
      expect(
        westernCountsOf({ ...natal, natal: bad } as unknown as WesternPayload),
        String(bad),
      ).toBeNull();
    expect(westernCountsOf(undefined as unknown as WesternPayload)).toBeNull();
  });

  it('refuses a body whose sign is not one of the twelve, and an input it cannot draw', () => {
    expect(westernCountsOf(withSigns(natal, ['aries', 'ophiuchus']))).toBeNull();
    expect(buildWesternCountsScene(withSigns(natal, ['aries', 'ophiuchus']))).toBeNull();
    const ok = okInput(natal);
    const row = (e: WesternElement, v: unknown) => ({ ...ok.cells, [e]: v });
    for (const cells of [
      row('fire', { cardinal: -1, fixed: 0, mutable: 0 }),
      row('fire', { cardinal: 1.5, fixed: 0, mutable: 0 }),
      row('fire', { cardinal: 1000, fixed: 0, mutable: 0 }),
      row('fire', { cardinal: 1, fixed: 0 }),
      row('fire', undefined),
      { ...ok.cells, water: { cardinal: '1', fixed: 0, mutable: 0 } },
    ])
      expect(
        buildWesternCountsInputScene({ status: 'ok', cells } as unknown as WesternCountsInput),
      ).toBeNull();
    for (const bad of [
      { status: 'unavailable', reason: 'place_withheld' },
      { status: 'unavailable' },
      { status: 'future' },
    ])
      expect(buildWesternCountsInputScene(bad as unknown as WesternCountsInput)).toBeNull();
  });
});

// ---- the cells carry the exact counts, each in its own element and modality ----------------------------------------------------------------

describe('the twelve cells carry the exact numbers of the chart, each in its own row and column', () => {
  it('puts, for every density and language, the count of (element, modality) from the hand grid in that cell and nowhere else', () => {
    for (const density of DENSITIES)
      for (const language of LANGUAGES) {
        const s = build(natal, { density, language });
        const counts = texts(s).filter((t) => t.key.endsWith('.count'));
        expect(counts).toHaveLength(12);
        for (const e of WESTERN_ELEMENTS)
          for (const m of WESTERN_MODALITIES) {
            const t = countOf(s, e, m);
            expect(t.text, `${density} ${language} ${e} ${m}`).toBe(String(HAND[e][m]));
            // inside its own frame
            const f = node(s, `western.counts.cell.${e}.${m}.frame`) as RectNode;
            expect(t.x).toBeGreaterThan(f.x);
            expect(t.x).toBeLessThan(f.x + f.w);
            expect(t.y).toBeGreaterThan(f.y);
            expect(t.y).toBeLessThan(f.y + f.h);
          }
      }
  });

  it('lays the elements out as rows in the order fire, earth, air, water and the modalities as columns in the order cardinal, fixed, mutable', () => {
    const s = build(natal);
    const rows = WESTERN_ELEMENTS.map((e) => node(s, `western.counts.row.${e}`) as TextNode);
    const cols = WESTERN_MODALITIES.map((m) => node(s, `western.counts.column.${m}`) as TextNode);
    expect(rows.map((r) => r.y)).toEqual([...rows.map((r) => r.y)].sort((a, b) => a - b));
    expect(cols.map((c) => c.x)).toEqual([...cols.map((c) => c.x)].sort((a, b) => a - b));
    expect(new Set(rows.map((r) => r.y)).size).toBe(4);
    expect(new Set(cols.map((c) => c.x)).size).toBe(3);
    expect(rows.map((r) => r.text)).toEqual(['Fire', 'Earth', 'Air', 'Water']);
    expect(cols.map((c) => c.text)).toEqual(['Cardinal', 'Fixed', 'Mutable']);
    // a count sits in the row of its element and the column of its modality
    for (const [i, e] of WESTERN_ELEMENTS.entries())
      for (const [j, m] of WESTERN_MODALITIES.entries()) {
        const f = node(s, `western.counts.cell.${e}.${m}.frame`) as RectNode;
        expect(Math.abs(f.y + f.h / 2 - (rows[i] as TextNode).y)).toBeLessThan(f.h / 2);
        expect(Math.abs(f.x + f.w / 2 - (cols[j] as TextNode).x)).toBeLessThan(1);
      }
  });

  it('writes the name of each row and column in the tab’s words, in three languages', () => {
    const names = (language: string) => {
      const s = build(natal, { language });
      return [
        ...WESTERN_ELEMENTS.map((e) => (node(s, `western.counts.row.${e}`) as TextNode).text),
        ...WESTERN_MODALITIES.map((m) => (node(s, `western.counts.column.${m}`) as TextNode).text),
      ];
    };
    expect(names('en')).toEqual(['Fire', 'Earth', 'Air', 'Water', 'Cardinal', 'Fixed', 'Mutable']);
    expect(names('zh-CN')).toEqual(['火', '土', '风', '水', '本位', '固定', '变动']);
    expect(names('zh-TW')).toEqual(['火', '土', '風', '水', '本位', '固定', '變動']);
  });

  it('puts the sign of the cell in its corner: the symbol at every density, its short name from `labelled`, the axis words at `full` only', () => {
    for (const density of DENSITIES) {
      const s = build(natal, { density });
      const keys = new Set(sceneKeysOf(s));
      for (const e of WESTERN_ELEMENTS)
        for (const m of WESTERN_MODALITIES) {
          const k = `western.counts.cell.${e}.${m}.sign`;
          expect(keys.has(`${k}.glyph`), `${density} ${k} glyph`).toBe(true);
          expect(keys.has(`${k}.name`), `${density} ${k} name`).toBe(density !== 'glyphs');
          if (density !== 'glyphs')
            expect((node(s, `${k}.name`) as TextNode).text).toBe(EN.signs[SIGN_NAMES[e][m]]);
        }
      expect(keys.has('western.counts.caption')).toBe(density !== 'glyphs');
      expect(keys.has('western.counts.axis.elements')).toBe(density === 'full');
      expect(keys.has('western.counts.axis.modalities')).toBe(density === 'full');
    }
  });

  it('takes a style’s own short name of a sign (`western.sign.<id>`), as the wheel does', () => {
    const style = {
      ref: null,
      palette: null,
      glyphs: {},
      layout: {},
      labels: { 'western.sign.aries': 'Ar' },
    };
    const s = must(
      buildWesternCountsScene(natal, {
        style: style as unknown as import('./style.js').ChartStyle,
      }),
    );
    expect((node(s, 'western.counts.cell.fire.cardinal.sign.name') as TextNode).text).toBe('Ar');
    expect((node(s, 'western.counts.cell.fire.fixed.sign.name') as TextNode).text).toBe('Leo');
    expect(
      (node(build(natal), 'western.counts.cell.fire.cardinal.sign.name') as TextNode).text,
    ).toBe('Ari');
  });

  it('says each cell in its tooltip, label and description as `Element, Modality: n`, one number next to its two names', () => {
    const s = build(natal);
    for (const e of WESTERN_ELEMENTS)
      for (const m of WESTERN_MODALITIES) {
        const said = `${EN.elements[e]}, ${EN.modalities[m]}: ${HAND[e][m]}`;
        const g = node(s, `western.counts.cell.${e}.${m}`);
        expect(g.title).toBe(said);
        expect(g.label).toBe(`${EN.elements[e]}, ${EN.modalities[m]}`);
        expect(countOf(s, e, m).label).toBe(said);
        expect(s.desc).toContain(said);
      }
    expect(build(natal, { language: 'zh-CN' }).desc).toContain('火，本位：1');
  });

  it('links a cell with its count and its sign mark both ways', () => {
    const s = build(natal);
    const g = node(s, 'western.counts.cell.water.fixed');
    expect(g.links).toEqual(
      expect.arrayContaining([
        'western.counts.cell.water.fixed.count',
        'western.counts.cell.water.fixed.sign',
      ]),
    );
    expect(countOf(s, 'water', 'fixed').links).toEqual(['western.counts.cell.water.fixed']);
  });
});

// ---- the place: none -----------------------------------------------------------------------------------------------------------------------

describe('the picture does not depend on the birth place', () => {
  it('is the same file, byte for byte, with the angles and houses removed and with every field but the bodies’ ids and signs removed', () => {
    for (const density of DENSITIES)
      for (const theme of THEMES) {
        const full = sceneToSvg(build(natal, { density }), { mode: 'file', theme });
        for (const p of [withoutPlace(natal), onlySigns(natal)])
          expect(sceneToSvg(build(p, { density }), { mode: 'file', theme })).toBe(full);
      }
    expect(JSON.stringify(build(onlySigns(natal)))).toBe(JSON.stringify(build(natal)));
  });

  it('carries no `houses` or `angles` layer and no key of the place gate (so the export route needs no place check for it), in any density, and its keys name no angle', () => {
    for (const p of [natal, withoutPlace(natal), onlySigns(natal), unknownTime(natal)])
      for (const density of DENSITIES) {
        const s = build(p, { density });
        expect(carriesPlace(s), density).toBe(false);
        expect(s.layers.map((l) => l.name).every((n) => n !== 'houses' && n !== 'angles')).toBe(
          true,
        );
        for (const n of all(s))
          expect(n.key).not.toMatch(/\.(asc|mc|dsc|ic|vertex|angle|house)s?(\.|$)/);
      }
  });

  it('builds from the planets-only chart (no place at all) and from the chart with the place, and both read bodies and signs only', () => {
    return westernPlanetsOnly().then((planets) => {
      const s = build(planets);
      expect(carriesPlace(s)).toBe(false);
      expect(JSON.stringify(build(onlySigns(planets)))).toBe(JSON.stringify(s));
      expect(westernCountsOf(planets)).toEqual(westernCountsOf(onlySigns(planets)));
    });
  });

  it('reads no field beyond `natal.status`, `natal.reason`, and the body and sign of each body: a payload with everything else wrong gives the same scene', () => {
    const noisy = structuredClone(natal) as unknown as {
      natal: {
        bodies: Record<string, unknown>[];
        aspects: unknown;
        angles: unknown;
        houses: unknown;
      };
      labels: unknown;
      options: unknown;
    };
    noisy.natal.aspects = 'x';
    noisy.natal.angles = [{ body: 'asc', sign: 'not-a-sign' }];
    noisy.natal.houses = 7;
    noisy.labels = null;
    noisy.options = undefined;
    for (const b of noisy.natal.bodies) {
      b.longitude = 'x';
      b.house = 99;
      b.retrograde = 'maybe';
    }
    expect(JSON.stringify(build(noisy as unknown as WesternPayload))).toBe(
      JSON.stringify(build(natal)),
    );
  });
});

// ---- no hue, no weight, no threshold, no total, no meaning ----------------------------------------------------------------------------------

describe('neutral by construction', () => {
  it('uses neutral tones only, the layers and the six node types of the closed lists, and no halo', () => {
    for (const density of DENSITIES) {
      const s = build(natal, { density });
      expect(s.layers.map((l) => l.name)).toEqual(['background', 'grid', 'terms', 'bodies']);
      for (const n of all(s)) {
        expect(['g', 'path', 'line', 'circle', 'rect', 'text']).toContain(n.type);
        if (n.type !== 'g') expect(NEUTRAL.has(n.tone), `${n.key} ${n.tone}`).toBe(true);
        if ('fill' in n && n.fill) expect(NEUTRAL.has(n.fill), `${n.key} fill`).toBe(true);
        if (n.type === 'text') expect(n.halo).toBeUndefined();
      }
    }
    for (const n of all(
      must(buildWesternCountsInputScene({ status: 'unavailable', reason: 'birth_time_unknown' })),
    ))
      if (n.type !== 'g') expect(NEUTRAL.has(n.tone)).toBe(true);
  });

  it('draws every cell the same and every count the same, whatever the count: one tone, size, weight and role, one frame style (no emphasis, no hue, no weight by count, no colour by element)', () => {
    const chart = withSigns(natal, ['aries', 'aries', 'aries', 'aries', 'aries', 'leo', 'pisces']);
    for (const p of [natal, chart])
      for (const density of DENSITIES) {
        const s = build(p, { density });
        const counts = texts(s).filter((t) => t.key.endsWith('.count'));
        const shape = (t: TextNode) => {
          const { key: _k, text: _t, label: _l, title: _ti, x: _x, y: _y, links: _li, ...rest } = t;
          return JSON.stringify(rest);
        };
        expect(new Set(counts.map(shape)).size, density).toBe(1);
        expect(counts.map((t) => t.tone)).toEqual(Array(12).fill('ink'));
        const frames = all(s).filter((n): n is RectNode => /\.cell\.\w+\.\w+\.frame$/.test(n.key));
        expect(frames).toHaveLength(12);
        expect(
          new Set(
            frames.map(
              (f) => `${f.tone} ${f.fill} ${f.width} ${f.role} ${f.dash} ${f.cap} ${f.w} ${f.h}`,
            ),
          ),
        ).toEqual(new Set(['line.strong face 1.5 cell undefined undefined 140 100']));
        // the heads: one look for the four rows and one for the three columns, the same in every element
        for (const group of [
          WESTERN_ELEMENTS.map((e) => node(s, `western.counts.row.${e}`) as TextNode),
          WESTERN_MODALITIES.map((m) => node(s, `western.counts.column.${m}`) as TextNode),
        ])
          expect(
            new Set(group.map((t) => `${t.tone} ${t.size} ${t.weight} ${t.role} ${t.anchor}`)).size,
          ).toBe(1);
        // the sign marks: one look for the twelve
        const marks = texts(s).filter((t) => t.key.endsWith('.sign.name'));
        expect(
          new Set(marks.map((t) => `${t.tone} ${t.size} ${t.weight} ${t.role}`)).size,
        ).toBeLessThanOrEqual(1);
      }
  });

  it('draws the picture of a chart with no body in a cell and the picture of a chart with three the same, in the text only', () => {
    const strip = (s: Scene) =>
      JSON.stringify(
        all(s).map((n) => ({
          ...n,
          text: undefined,
          label: undefined,
          title: undefined,
          links: undefined,
          // the sign name, the head words and the caption are the same in both pictures
        })),
      );
    const zero = build(withSigns(natal, []));
    const three = build(
      withSigns(
        natal,
        WESTERN_ELEMENTS.flatMap((e) =>
          WESTERN_MODALITIES.flatMap((m) => Array(3).fill(SIGN_NAMES[e][m])),
        ),
      ),
    );
    expect(strip(zero)).toBe(strip(three));
    expect(
      texts(zero)
        .filter((t) => t.key.endsWith('.count'))
        .map((t) => t.text),
    ).toEqual(Array(12).fill('0'));
    expect(
      texts(three)
        .filter((t) => t.key.endsWith('.count'))
        .map((t) => t.text),
    ).toEqual(Array(12).fill('3'));
    expect(zero.desc).not.toBe(three.desc);
  });

  it('writes no total: the only digits anywhere are the twelve counts of the chart (0 to 3), never a sum (13, 5 or 6)', () => {
    for (const density of DENSITIES)
      for (const language of LANGUAGES) {
        const s = build(natal, { density, language });
        for (const line of lines(s))
          for (const token of line.match(/\d+/g) ?? [])
            expect(['0', '1', '2', '3'], `${density} ${language}: ${token} in ${line}`).toContain(
              token,
            );
        for (const t of texts(s)) if (/\d/.test(t.text)) expect(t.key, t.text).toMatch(/\.count$/);
        expect(lines(s).join(' ')).not.toMatch(/\b(total|sum|all|overall|counted|threshold)\b/i);
        expect(lines(s).join(' ')).not.toMatch(/[共总總计計]/);
      }
    // 13, 5 and 6 are what a total would have shown for this chart
    expect(JSON.stringify(build(natal))).not.toMatch(/"(13|5|6)"/);
  });

  it('keeps every key inside the closed list of mark families (`western.` + one of WESTERN_COUNTS_MARKS) and keeps clear of the wheel’s families', () => {
    expect(WESTERN_COUNTS_MARKS).toEqual([
      'counts.background',
      'counts.frame',
      'counts.cell',
      'counts.row',
      'counts.column',
      'counts.caption',
      'counts.axis',
      'counts.state',
    ]);
    for (const p of [natal, unknownTime(natal), withSigns(natal, [])])
      for (const density of DENSITIES) {
        const s = build(p, { density });
        for (const n of all(s)) {
          expect(
            WESTERN_COUNTS_MARKS.some(
              (m) => n.key === `western.${m}` || n.key.startsWith(`western.${m}.`),
            ),
            n.key,
          ).toBe(true);
          expect(n.key).not.toMatch(
            /^western\.(body|sign|house|angle|aspect|grid|transit|note|ghost)(\.|$)/,
          );
        }
        expect(new Set(sceneKeysOf(s)).size).toBe(sceneKeysOf(s).length);
      }
  });

  it('carries only the terms of its closed lists: element and modality ids on the heads, the Western tab’s sign ids on the sign marks, none on the counts', () => {
    expect(WESTERN_COUNTS_TERMS).toEqual([
      'element:fire',
      'element:earth',
      'element:air',
      'element:water',
      'modality:cardinal',
      'modality:fixed',
      'modality:mutable',
    ]);
    expect(WESTERN_COUNTS_OTHER_TERMS).toHaveLength(12);
    for (const id of [...WESTERN_COUNTS_TERMS, ...WESTERN_COUNTS_OTHER_TERMS])
      expect(TERM_ID.test(id), id).toBe(true);
    // the sign ids exist; the element and modality ids are added to `terms.ts` by the wiring (until then `termProp` would drop them)
    for (const id of WESTERN_COUNTS_OTHER_TERMS) expect(isChartTerm(id), id).toBe(true);
    const allowed = new Set([...WESTERN_COUNTS_TERMS, ...WESTERN_COUNTS_OTHER_TERMS]);
    for (const density of DENSITIES) {
      const s = build(natal, { density });
      for (const id of sceneTerms(s)) expect(allowed.has(id), `${density} ${id}`).toBe(true);
      for (const e of WESTERN_ELEMENTS) {
        expect((node(s, `western.counts.row.${e}`) as TextNode).term).toBe(`element:${e}`);
        for (const m of WESTERN_MODALITIES) {
          expect((node(s, `western.counts.column.${m}`) as TextNode).term).toBe(`modality:${m}`);
          expect(node(s, `western.counts.cell.${e}.${m}.sign`).term).toBe(
            `sign:${SIGN_NAMES[e][m]}`,
          );
          expect(countOf(s, e, m).term).toBeUndefined();
          expect(node(s, `western.counts.cell.${e}.${m}`).term).toBeUndefined();
        }
      }
      expect(new Set(sceneTerms(s)).size).toBe(7 + 12);
    }
    expect(sceneTerms(build(unknownTime(natal)))).toEqual([]);
  });

  it('says no word of what an element, a modality or a count means: no verdict, no ranking, no balance, in any text, label, tooltip or description (English and Chinese)', () => {
    const refused =
      /\b(good|bad|strong|weak|dominant|lacking|lack|missing|balanced|balance|unbalanced|best|worst|most|least|many|few|high|low|above|below|average|score|rank|emphasis|emphasised|stress|heavy|light|temperament|nature|personality|destiny|fate)\b/i;
    for (const p of [
      natal,
      withSigns(natal, ['aries', 'aries', 'aries', 'aries']),
      unknownTime(natal),
    ])
      for (const density of DENSITIES)
        for (const language of LANGUAGES)
          for (const line of lines(build(p, { density, language, label: 'Person 5D6E7A' }))) {
            expect(refused.test(line), `${language}: ${line}`).toBe(false);
            expect(
              /命运|命運|[吉凶强弱強好坏壞高低平均主导主導缺失平衡多少]/.test(line),
              line,
            ).toBe(false);
          }
  });
});

// ---- the typed state -------------------------------------------------------------------------------------------------------------------------

describe('a chart without the birth time draws one frame with one sentence', () => {
  it('is one frame and one wrapped sentence in every density and language, with no number, no cell and no sign', () => {
    for (const density of DENSITIES)
      for (const language of LANGUAGES) {
        const s = build(unknownTime(natal), { density, language, label: 'Person 5D6E7A' });
        expect(s.layers.map((l) => l.name)).toEqual(['background']);
        const ks = sceneKeysOf(s);
        expect(ks).toContain('western.counts.state.frame');
        expect(
          ks.every(
            (k) =>
              /^western\.counts\.(background|state\.)/.test(k) || k === 'western.counts.background',
          ),
        ).toBe(true);
        expect(ks.some((k) => /cell|row|column|sign/.test(k))).toBe(false);
        const sentence = texts(s)
          .map((t) => t.text)
          .join('');
        expect(sentence.replace(/\s/g, '')).toBe(
          westernCountsWords(language).states.birth_time_unknown.replace(/\s/g, ''),
        );
        expect(
          lines(s)
            .filter((l) => !l.includes('Person 5D6E7A'))
            .some((l) => /\d/.test(l)),
        ).toBe(false);
        expect(s.desc).toBe(westernCountsWords(language).states.birth_time_unknown);
      }
  });

  it('draws the typed state from an input built by hand', () => {
    const s = must(
      buildWesternCountsInputScene({ status: 'unavailable', reason: 'birth_time_unknown' }),
    );
    expect(s.width).toBe(560);
    expect(carriesPlace(s)).toBe(false);
  });
});

// ---- the redaction trap ----------------------------------------------------------------------------------------------------------------------

describe('the redaction trap: no number run the redactor would turn into [phone]', () => {
  const runs = /\d(?:[ .\-()]{0,2}\d){7,}/;

  it('passes through the redactor unchanged: every text node, label and tooltip, the title and the description, three densities, three languages, the state too', () => {
    const payloads = [
      natal,
      withSigns(natal, []),
      withSigns(natal, Array(33).fill('aries')),
      unknownTime(natal),
    ];
    for (const p of payloads)
      for (const density of DENSITIES)
        for (const language of LANGUAGES)
          for (const line of lines(build(p, { density, language, label: 'Person 5D6E7A' }))) {
            const where = `${density} ${language}: ${line}`;
            expect(stripPhones(line), where).toBe(line);
            expect(/\d{8,}/.test(line), where).toBe(false);
            expect(runs.test(line), where).toBe(false);
          }
  });

  it('holds one number in a text node, and always puts a count next to the names of its element and modality', () => {
    for (const density of DENSITIES)
      for (const language of LANGUAGES) {
        const s = build(natal, { density, language });
        for (const t of texts(s))
          expect((t.text.match(/\d+/g) ?? []).length, t.key).toBeLessThanOrEqual(1);
        for (const e of WESTERN_ELEMENTS)
          for (const m of WESTERN_MODALITIES) {
            const w = westernCountsWords(language);
            expect(countOf(s, e, m).title).toBe(
              `${w.elements[e]}${w.comma}${w.modalities[m]}${w.colon}${HAND[e][m]}`,
            );
          }
      }
  });
});

// ---- determinism, closed SVG ----------------------------------------------------------------------------------------------------------------

describe('the builder is deterministic and the files are closed SVG', () => {
  it('builds the same scene twice, byte for byte, in every theme and density, and the typed state too', () => {
    for (const p of [natal, withSigns(natal, []), unknownTime(natal)])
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

  it('moves under a header (withHeader) and still serialises, as a picture and as the typed state', () => {
    for (const s of [build(natal, { density: 'full' }), build(unknownTime(natal))]) {
      const h = withHeader(s, [{ text: EN.title, strong: true }, { text: 'As of 2026-11-26' }]);
      expect(h.height).toBeGreaterThan(s.height);
      expectClosedSvg(
        sceneToSvg(h, { mode: 'file', theme: 'light' }),
        `0 0 ${h.width} ${h.height}`,
        'header',
      );
    }
  });

  it('stays small: under 120 nodes and 30 KB at the density full', () => {
    const s = build(natal, { density: 'full' });
    expect(all(s).length).toBeLessThan(120);
    expect(sceneToSvg(s, { mode: 'file', theme: 'light' }).length).toBeLessThan(30_000);
  });
});

// ---- the words -----------------------------------------------------------------------------------------------------------------------------

const flat = (v: unknown): string[] =>
  typeof v === 'string'
    ? [v]
    : Array.isArray(v)
      ? v.flatMap(flat)
      : v && typeof v === 'object'
        ? Object.values(v).flatMap(flat)
        : [];

describe('the words', () => {
  it('are the same table in three languages: the same keys, the four elements, the three modalities, the twelve signs and the one reason', () => {
    for (const W of [ZH, ZH_TW]) {
      expect(Object.keys(W).sort()).toEqual(Object.keys(EN).sort());
      expect(Object.keys(W.elements)).toEqual([...WESTERN_ELEMENTS]);
      expect(Object.keys(W.modalities)).toEqual([...WESTERN_MODALITIES]);
      expect(Object.keys(W.signs)).toEqual(Object.keys(EN.signs));
      expect(Object.keys(W.states)).toEqual([...WESTERN_COUNTS_REASONS]);
    }
    expect(Object.keys(EN.elements)).toEqual([...WESTERN_ELEMENTS]);
    expect(Object.keys(EN.signs)).toHaveLength(12);
    expect(westernCountsWords('en')).toBe(EN);
    expect(westernCountsWords('zh-CN')).toBe(ZH);
    expect(westernCountsWords('zh-TW')).toBe(ZH_TW);
    expect(westernCountsWords('fr')).toBe(EN);
    expect(Object.keys(westernCountsHeaderWords('zh-TW')).sort()).toEqual(
      Object.keys(WESTERN_COUNTS_HEADER_EN).sort(),
    );
    // the names are the tab's words (the `charts.wc.*` entries of the web catalogs)
    expect(ZH.elements.air).toBe('风');
    expect(ZH_TW.elements.air).toBe('風');
    expect(ZH.modalities.cardinal).toBe('本位');
    expect(ZH_TW.modalities.mutable).toBe('變動');
  });

  it('say nothing of what an element, a modality or a count means (the P2 word scan of the guides, every string), and hold no 会 in Simplified Chinese', () => {
    for (const [l, W] of [
      ['en', EN],
      ['zh-CN', ZH],
      ['zh-TW', ZH_TW],
    ] as const)
      for (const s of [...flat(W), ...flat(westernCountsHeaderWords(l))])
        expect(p2Findings(s, l), `${l}: ${s}`).toEqual([]);
    for (const s of [...flat(ZH), ...flat(westernCountsHeaderWords('zh-CN'))])
      for (const c of HUI) expect(s.includes(c), s).toBe(false);
  });

  it('draw every character inside the outlined set but the five of the tab’s own words that the set lacks until `chart:outlines` adds them (元 素 模, 固 动)', () => {
    // 元素 and 模式 name the two groups, 固定 and 变动 two of the modalities: no synonym keeps the tab's words. Once the set holds them, the list is empty.
    const lacking: Record<OutlineVariant, readonly string[]> = {
      sc: ['元', '素', '模', '固', '动'],
      tc: ['元', '素', '模', '固', '動'],
    };
    for (const [W, H, v] of [
      [EN, westernCountsHeaderWords('en'), 'sc'],
      [ZH, westernCountsHeaderWords('zh-CN'), 'sc'],
      [ZH_TW, WESTERN_COUNTS_HEADER_ZH_TW, 'tc'],
    ] as const) {
      const missing = [...flat(W), ...flat(H)].flatMap((s) =>
        outlineMissing(s, v as OutlineVariant),
      );
      for (const c of missing) expect(lacking[v as OutlineVariant], `${v}: ${c}`).toContain(c);
      if (W === EN) expect(missing).toEqual([]);
    }
  });

  it('keep the picture’s own name: the header names it', () => {
    expect(WESTERN_COUNTS_HEADER_EN.kinds['western-counts']).toBe(EN.title);
    expect(westernCountsHeaderWords('zh-CN').kinds['western-counts']).toBe(ZH.title);
    expect(Object.keys(WESTERN_COUNTS_HEADER_EN)).toEqual(['kinds']);
  });

  it('keep the outline data out of the builder: it imports no outlines module and no node module', () => {
    for (const f of ['western-counts-picture.ts', 'western-counts-strings.ts'])
      expect(readFileSync(join(import.meta.dirname, f), 'utf8')).not.toMatch(
        /from\s+'(\.\/outlines|node:)/,
      );
  });
});

// ---- the golden files ------------------------------------------------------------------------------------------------------------------------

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
          'western-counts',
          `the Western test chart, thirteen bodies in twelve cells, with the sign symbols and names; ${COMPUTED}`,
          theme,
          () => build(natal),
        ] as [string, string, 'light' | 'dark' | 'print', () => Scene],
    ),
    [
      'western-counts-glyphs',
      `the same, the counts, the names of the rows and columns and the sign symbols only; ${COMPUTED}`,
      'light',
      () => build(natal, { density: 'glyphs' }),
    ],
    [
      'western-counts-full',
      `the same with the names of the two axes; ${COMPUTED}`,
      'light',
      () => build(natal, { density: 'full' }),
    ],
    [
      'western-counts-zero-cells',
      `one body in Leo and one in Pisces, ten cells at 0; ${COMPUTED}`,
      'light',
      () => build(withSigns(natal, ['leo', 'pisces'])),
    ],
    [
      'western-counts-unknown-time',
      `a chart without the birth time: the typed state, no number; ${COMPUTED}`,
      'light',
      () => build(unknownTime(natal)),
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

  // The two Chinese files need characters the outlined set lacks until `chart:outlines` adds them: they are written the first run after that.
  for (const [language, variant] of [
    ['en', 'sc'],
    ['zh-CN', 'sc'],
    ['zh-TW', 'tc'],
  ] as const)
    it.runIf(
      [...flat(westernCountsWords(language)), 'full'].every(
        (t) => outlineMissing(t, variant).length === 0,
      ),
    )(
      `western-counts-${language} outlined in the light theme, at the density full (${COMPUTED}) is the golden file, byte for byte, twice`,
      async () => {
        const out = (s: Scene) =>
          sceneToSvg(s, {
            mode: 'file',
            theme: 'light',
            textMode: 'outlines',
            outliner: createOutliner(variant),
          });
        const make = () => build(natal, { density: 'full', language });
        const svg = out(make());
        await expect(svg).toMatchFileSnapshot(
          join(GOLDEN, `western-counts-${language}.light.outlined.svg`),
        );
        expect(out(make())).toBe(svg);
        const s = make();
        expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, 'outlined', true);
        expect(svg).not.toContain('<text');
      },
    );
});
