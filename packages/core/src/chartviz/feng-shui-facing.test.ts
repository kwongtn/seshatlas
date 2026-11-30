// The Feng Shui facing picture, the ring of the 24 mountains (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.2b), pure scene tests. Every
// payload here is the real output of the repository's own Feng Shui provider on the built-in `feng-shui-default` pack for a property (a
// facing in degrees and a period 9), `computed, not a published value`: the registry (the kind row, the terms, the export strings) is tested
// where it is wired. The arithmetic is tied to the provider and to the pack's own `mountains.yaml` spans, never to a second formula alone.
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { p2Findings } from '../guides/p2.js';
import { type FengShuiPayload, fengShuiFacts } from '../providers/feng-shui.js';
import {
  loadFengShuiPack,
  optionsOf,
  propertyInput,
  tablesOf,
} from '../providers/feng-shui-test-util.js';
import { stripPhones } from '../redaction/patterns.js';
import {
  buildFengShuiFacingInputScene,
  buildFengShuiFacingScene,
  FENG_SHUI_FACING_MARKS,
  FENG_SHUI_FACING_RING,
  FENG_SHUI_FACING_TERM_NAMES,
  FENG_SHUI_FACING_TERMS,
  type FengShuiFacingInput,
  type FengShuiFacingOptions,
  fengShuiBearingText,
  fengShuiFacingOf,
  fengShuiFacingRows,
  fengShuiMountainKey,
  fengShuiMountainKeys,
  fengShuiMountainNumber,
  fengShuiMountainPath,
  fengShuiMountainSpan,
  fengShuiOppositeNumber,
} from './feng-shui-facing.js';
import {
  FENG_SHUI_FACING_STRINGS_EN as EN,
  type FengShuiFacingStrings,
  fengShuiFacingWords,
  FENG_SHUI_FACING_STRINGS_ZH_CN as ZH,
  FENG_SHUI_FACING_STRINGS_ZH_TW as ZH_TW,
} from './feng-shui-facing-strings.js';
import { FENG_SHUI_COMPASS, type FengShuiOrientation } from './feng-shui-geometry.js';
import { buildFengShuiMansionsScene, fengShuiMansionsOf } from './feng-shui-mansions.js';
import { buildFengShuiPlateScene, fengShuiPlateOf } from './feng-shui-plate.js';
import { FENG_SHUI_STRINGS_EN as PLATE_EN } from './feng-shui-strings.js';
import {
  EN_REFUSED,
  type FengShuiTestPayloads,
  fengShuiTestPayloads,
  GLOSS,
  GRADE,
  numbersIn,
  sceneStrings,
  ZH_REFUSED,
} from './feng-shui-test-payloads.js';
import { createOutliner, outlineMissing } from './outlines/index.js';
import { type Density, type Scene, TERM_ID, type TextNode, walkNodes } from './scene.js';
import { sceneToSvg } from './svg.js';
import { isChartTerm, sceneTerms } from './terms.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';
import { vedicTextBox } from './vedic-square.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const LANGUAGES = ['en', 'zh-CN', 'zh-TW'] as const;
type Language = (typeof LANGUAGES)[number];
const DENSITIES: readonly Density[] = ['glyphs', 'labelled', 'full'];
const ORIENTATIONS = ['south_up', 'north_up'] as const;
const NEUTRAL = ['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face'];
const COMPUTED = 'computed, not a published value';
/**
 * The keys of the birth place in a picture, copied from `PLACE_KEY` and `sceneCarriesPlace` in apps/server/src/context/charts-export-scene.ts
 * (a core test cannot import the server): the route fails closed on a picture that has one where the place may not leave.
 */
const PLACE_KEY =
  /^western\.(angles?|houses?)(\.|$)|^vedic\.north\.|^vedic\.south\.mark\.asc(\.|$)|(^|\.)(asc|mc|dsc|ic|vertex)(\.|$)/;
const carriesPlace = (s: Scene) =>
  s.layers.some((l) => l.name === 'houses' || l.name === 'angles') ||
  [...walkNodes(s.layers)].some((n) => PLACE_KEY.test(n.key));

// ---- the payloads: the provider's own, for a property ---------------------------------------------------------------------------

let p: FengShuiTestPayloads;
/** The real payloads for the bearings below, by bearing. */
const AT = new Map<number, FengShuiPayload>();
/** Every 7.5 degrees (an edge of a span and its centre alternate), the five the brief names first. */
const BEARINGS = [
  0,
  7.5,
  352.5,
  180,
  165,
  172.5,
  337.5,
  ...Array.from({ length: 48 }, (_, i) => i * 7.5),
]
  .filter((d, i, a) => a.indexOf(d) === i)
  .sort((a, b) => a - b);
beforeAll(async () => {
  p = await fengShuiTestPayloads();
  const pack = await loadFengShuiPack();
  for (const d of [...BEARINGS, 3.7, 11.2, 49.9, 100.4, 199.95, 301.3, 359.9])
    AT.set(
      d,
      structuredClone(
        fengShuiFacts(propertyInput({ facing_degrees: d, period: 9 }), optionsOf(pack)),
      ),
    );
});
const at = (d: number) => AT.get(d) as FengShuiPayload;

type Opts = FengShuiFacingOptions & { language?: Language };
const make = (payload: FengShuiPayload, o: Opts = {}): Scene => {
  const s = buildFengShuiFacingScene(payload, o);
  expect(s).not.toBeNull();
  return s as Scene;
};
const inputOf = (payload: FengShuiPayload, language: Language = 'en'): FengShuiFacingInput => {
  const i = fengShuiFacingOf(payload, language);
  expect(i).not.toBeNull();
  return i as FengShuiFacingInput;
};
const all = (s: Scene) => [...walkNodes(s.layers)];
const texts = (s: Scene) => all(s).filter((n): n is TextNode => n.type === 'text');
const byKey = (s: Scene, key: string) => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};
const has = (s: Scene, key: string) => all(s).some((n) => n.key === key);
const textOf = (s: Scene, key: string) => (byKey(s, key) as TextNode).text;
const pathOf = (s: Scene, key: string) => (byKey(s, key) as unknown as { d: string }).d;
const svg = (s: Scene, theme: (typeof THEMES)[number] = 'light') =>
  sceneToSvg(s, { mode: 'file', theme });
/** The pictures the sweeps run over. */
const everyScene = () =>
  LANGUAGES.flatMap((language) =>
    DENSITIES.flatMap((density) =>
      ORIENTATIONS.flatMap((orientation) =>
        [at(165), at(0), at(352.5), at(180), p.kua8, p.fs2Date].map((payload) =>
          make(payload, { language, density, orientation }),
        ),
      ),
    ),
  );
/** An old payload, stored before R-7.2: only the mountains the payload uses are named. */
const oldOf = (payload: FengShuiPayload): FengShuiPayload => {
  const o = structuredClone(payload);
  const m = o.labels.mountain;
  const used = [o.flying_stars].flatMap((f) =>
    f.status === 'ok' ? [f.facing.mountain, f.sitting.mountain] : [],
  );
  o.labels.mountain = Object.fromEntries(used.map((k) => [k, m[k] as never]));
  return o;
};
/** The point at `bearing` and radius `r`, from first principles (no helper of the picture): the screen is turned half a turn for South at the top. */
const polar = (r: number, bearing: number, o: FengShuiOrientation) => {
  const a = ((bearing + (o === 'south_up' ? 180 : 0)) * Math.PI) / 180;
  const round2 = (x: number) => Math.round(x * 100) / 100 + 0;
  return { x: round2(320 + r * Math.sin(a)), y: round2(320 - r * Math.cos(a)) };
};

// ---- the vectors: the provider, the pack and the arithmetic -------------------------------------------------------------------

describe(`the vectors (${COMPUTED}; the provider's own, for a property in period 9)`, () => {
  it('hold all 24 names in the order of the circle from North (子 first), and the facing and sitting keys sit where the arithmetic puts them, for every 7.5 degrees', () => {
    for (const d of BEARINGS) {
      const payload = at(d);
      const keys = Object.keys(payload.labels.mountain);
      expect(keys, `${d}`).toHaveLength(24);
      expect(keys[0]).toBe('zi');
      expect(keys[23]).toBe('ren');
      const f = payload.flying_stars;
      if (f.status !== 'ok') throw new Error('no flying stars');
      const n = fengShuiMountainNumber(d);
      expect(keys[n - 1], `${d}`).toBe(f.facing.mountain);
      expect(keys[fengShuiOppositeNumber(n) - 1], `${d}`).toBe(f.sitting.mountain);
      expect(Math.abs(fengShuiOppositeNumber(n) - n), `${d}`).toBe(12);
    }
  });

  it('give the spans of the pack itself: 子 from 352.5 to 7.5, and every span of the 24 as the pack holds it', async () => {
    const t = tablesOf(await loadFengShuiPack()).mountains.mountains;
    expect(t).toHaveLength(24);
    t.forEach((m, i) => {
      expect(fengShuiMountainSpan(i + 1), m.id).toEqual({ from: m.from, to: m.to });
      expect(Object.keys(p.fs2.labels.mountain)[i]).toBe(m.id);
    });
    expect(fengShuiMountainSpan(1)).toEqual({ from: 352.5, to: 7.5 });
  });
});

describe('the span of a bearing (exact geometry: an edge belongs to the later mountain clockwise)', () => {
  it('puts 0 and 7.4 and 352.5 and 359.99 in 子 (1), 7.5 in 癸 (2), 172.5 and 180 in 午 (13), 337.5 in 壬 (24), 352.4 in 壬 (24)', () => {
    const cases: [number, number][] = [
      [0, 1],
      [7.4, 1],
      [352.5, 1],
      [359.99, 1],
      [7.5, 2],
      [22.4, 2],
      [22.5, 3],
      [157.5, 12],
      [172.4, 12],
      [172.5, 13],
      [180, 13],
      [187.4, 13],
      [187.5, 14],
      [337.5, 24],
      [352.4, 24],
    ];
    for (const [d, n] of cases) expect(fengShuiMountainNumber(d), `${d}`).toBe(n);
  });

  it('gives each span 15 degrees, each starting where the one before ends, round the whole circle, and the opposite of n is 12 places on', () => {
    for (let n = 1; n <= 24; n++) {
      const s = fengShuiMountainSpan(n);
      expect((((s.to - s.from) % 360) + 360) % 360).toBe(15);
      expect(fengShuiMountainSpan((n % 24) + 1).from).toBe(s.to);
      expect(fengShuiOppositeNumber(fengShuiOppositeNumber(n))).toBe(n);
      expect(fengShuiMountainNumber((s.from + 7.5) % 360)).toBe(n);
    }
    expect(fengShuiOppositeNumber(1)).toBe(13);
    expect(fengShuiOppositeNumber(13)).toBe(1);
    expect(fengShuiOppositeNumber(24)).toBe(12);
  });

  it('draws the span of each mountain as the wedge between its two edges: the four corners of its path are where the trigonometry puts them, in both orientations', () => {
    const { inner, outer } = FENG_SHUI_FACING_RING;
    for (const o of ORIENTATIONS)
      for (let n = 1; n <= 24; n++) {
        const a0 = (n - 1) * 15 - 7.5;
        const a1 = n * 15 - 7.5;
        const c = [
          polar(outer, a0, o),
          polar(outer, a1, o),
          polar(inner, a1, o),
          polar(inner, a0, o),
        ];
        const d = fengShuiMountainPath(n, o);
        const nums = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
        // M x y A r r 0 0 1 x y L x y A r r 0 0 0 x y Z
        expect([nums.slice(0, 2), nums.slice(7, 9), nums.slice(9, 11), nums.slice(16, 18)]).toEqual(
          c.map((q) => [q.x, q.y]),
        );
        expect(d).toMatch(/^M[^A]+A206 206 0 0 1 [^L]+L[^A]+A124 124 0 0 0 [^Z]+Z$/);
      }
  });
});

// ---- the adapter ---------------------------------------------------------------------------------------------------------------

describe('the adapter picks the fields it reads, one by one, and nothing else', () => {
  it('holds the 24 mountains in order with their numbers, the bearing, the facing and the sitting (kua8: 165 degrees is 丙, 12, and 壬, 24, opposite)', () => {
    const i = inputOf(p.kua8, 'en');
    if (i.kind !== 'ring') throw new Error('no ring');
    expect(i.mountains).toHaveLength(24);
    expect(i.mountains.map((m) => m.number)).toEqual(Array.from({ length: 24 }, (_, k) => k + 1));
    expect(i.mountains.slice(0, 3).map((m) => [m.key, m.name, m.lines])).toEqual([
      ['zi', 'Zi (子)', ['Zi', '(子)']],
      ['gui', 'Gui (癸)', ['Gui', '(癸)']],
      ['chou', 'Chou (丑)', ['Chou', '(丑)']],
    ]);
    expect(i.facing).toMatchObject({ degrees: 165, number: 12, palace: 's' });
    expect(i.mountains[11]?.key).toBe('bing');
    expect(i.sitting).toMatchObject({ number: 24, palace: 'n' });
    expect(i.mountains[23]?.key).toBe('ren');
    const zh = inputOf(p.kua8, 'zh-CN');
    if (zh.kind !== 'ring') throw new Error('no ring');
    expect(zh.mountains[11]?.lines).toEqual(['丙']);
  });

  it('writes every name in the language asked: English with the Chinese in brackets, Chinese alone in zh-CN and zh-TW', () => {
    for (const language of LANGUAGES) {
      const i = inputOf(p.kua8, language);
      if (i.kind !== 'ring') throw new Error('no ring');
      expect(i.mountains.every((m) => m.lines.length === (language === 'en' ? 2 : 1))).toBe(true);
    }
  });

  it('reads nothing else: the Kua block, the annual block (Tai Sui, the Three Killings), the period, the plates and every other label may be junk or gone, and the scene and the twin are the same bytes', () => {
    for (const base of [p.kua8, p.fs2Date, at(165)]) {
      const noisy = structuredClone(base) as unknown as Record<string, unknown> & {
        flying_stars: Record<string, unknown>;
        labels: Record<string, unknown>;
      };
      noisy.kua = { status: 'ok', number: 'CANARY-KUA-7001', mansions: 'CANARY-7013' };
      noisy.annual = {
        status: 'ok',
        year: 7019,
        tai_sui: { branch: 'CANARY-WU-7027', mountain: 'zi', palace: 'n' },
        three_killings: [{ id: 'CANARY-KILL-7039', branch: 'CANARY', mountain: 'wu', palace: 's' }],
      };
      noisy.library = { CANARY: '7043' };
      noisy.options = { CANARY: 7057 };
      noisy.pack = { pack: 'CANARY-PACK-7069' };
      Object.assign(noisy.flying_stars, {
        period: { number: 7079, source: 'CANARY' },
        mountain_plate: 'CANARY-7081',
        water_plate: 'CANARY-7103',
        palaces: 'CANARY-7121',
      });
      for (const k of ['mansion', 'trigram', 'group', 'branch', 'killing', 'star', 'palace'])
        noisy.labels[k] = { CANARY: { en: 'CANARY-LABEL-7129' } };
      const bare = structuredClone(noisy);
      delete bare.kua;
      delete bare.annual;
      for (const variant of [noisy, bare] as unknown as FengShuiPayload[])
        for (const density of DENSITIES)
          for (const language of LANGUAGES)
            for (const orientation of ORIENTATIONS) {
              const a = make(base, { density, language, orientation, label: 'Person 5D6E7A' });
              const b = make(variant, { density, language, orientation, label: 'Person 5D6E7A' });
              expect(JSON.stringify(b)).toBe(JSON.stringify(a));
            }
      expect(JSON.stringify(inputOf(noisy as unknown as FengShuiPayload))).toBe(
        JSON.stringify(inputOf(base)),
      );
      expect(JSON.stringify(inputOf(noisy as unknown as FengShuiPayload))).not.toContain('CANARY');
    }
  });

  it('never draws Tai Sui or the Three Killings, though the annual block holds them: no such word in any text, label, title or description', () => {
    const killings = Object.values(p.fs2Date.labels.killing).flatMap((n) => [n.en, n['zh-CN']]);
    expect(killings.length).toBeGreaterThan(0);
    for (const s of everyScene().flatMap((x) => sceneStrings(x)))
      for (const w of [...killings, 'Tai Sui', 'Three Killings', '太岁', '三煞', '太歲'])
        if (w) expect(s.includes(w), `${w}: ${s}`).toBe(false);
  });

  it('is null for a value that is not a Feng Shui payload, or whose facing, mountains or names do not agree', () => {
    const edit = (
      f: (o: Record<string, never> & { flying_stars: Record<string, never> }) => void,
      base = at(165),
    ) => {
      const o = structuredClone(base) as never;
      f(o);
      return o as FengShuiPayload;
    };
    expect(fengShuiFacingOf(null as never)).toBeNull();
    expect(fengShuiFacingOf({} as never)).toBeNull();
    expect(fengShuiFacingOf({ flying_stars: 'x' } as never)).toBeNull();
    expect(fengShuiFacingOf({ flying_stars: { status: 3 } } as never)).toBeNull();
    // the facing mountain is not the one of the bearing
    expect(
      fengShuiFacingOf(
        edit((o) => {
          (o.flying_stars as never as { facing: { mountain: string } }).facing.mountain = 'wu';
        }),
      ),
    ).toBeNull();
    // the sitting mountain is not 12 places on
    expect(
      fengShuiFacingOf(
        edit((o) => {
          (o.flying_stars as never as { sitting: { mountain: string } }).sitting.mountain = 'zi';
        }),
      ),
    ).toBeNull();
    // a mountain that the list does not name
    expect(
      fengShuiFacingOf(
        edit((o) => {
          (o.flying_stars as never as { facing: { mountain: string } }).facing.mountain = 'nope';
        }),
      ),
    ).toBeNull();
    // a bearing that is not a bearing
    for (const bad of [-1, 360, 361, Number.NaN, Number.POSITIVE_INFINITY, '165' as never])
      expect(
        fengShuiFacingOf(
          edit((o) => {
            (o.flying_stars as never as { facing: { degrees: unknown } }).facing.degrees = bad;
          }),
        ),
        String(bad),
      ).toBeNull();
    // a palace that is not a word
    expect(
      fengShuiFacingOf(
        edit((o) => {
          (o.flying_stars as never as { facing: { palace: unknown } }).facing.palace = 7;
        }),
      ),
    ).toBeNull();
    // a list of names that is not the circle: the facing and the number no longer agree
    const swapped = structuredClone(at(165));
    const m = swapped.labels.mountain;
    swapped.labels.mountain = Object.fromEntries([
      ...Object.entries(m).slice(1),
      ...Object.entries(m).slice(0, 1),
    ]);
    expect(fengShuiFacingOf(swapped)).toBeNull();
    expect(buildFengShuiFacingScene(null as never)).toBeNull();
  });

  it('answers a typed state when no facing is recorded, when the payload was stored before the 24 names were kept, and for any other reason', () => {
    expect(fengShuiFacingOf(p.kua4)).toEqual({ kind: 'state', reason: 'facing_missing' });
    expect(p.kua4.flying_stars).toMatchObject({ status: 'unavailable', reason: 'facing_missing' });
    for (const old of [oldOf(at(165)), oldOf(p.kua8), oldOf(p.fs2Date)])
      expect(fengShuiFacingOf(old)).toEqual({ kind: 'state', reason: 'not_stored' });
    const empty = structuredClone(at(165));
    empty.labels.mountain = {};
    expect(fengShuiFacingOf(empty)).toEqual({ kind: 'state', reason: 'not_stored' });
    const other = structuredClone(p.kua4) as unknown as { flying_stars: Record<string, unknown> };
    other.flying_stars = { status: 'unavailable', reason: 'period_missing' };
    expect(fengShuiFacingOf(other as unknown as FengShuiPayload)).toEqual({
      kind: 'state',
      reason: 'not_computed',
    });
    other.flying_stars = { status: 'unavailable' };
    expect(fengShuiFacingOf(other as unknown as FengShuiPayload)).toEqual({
      kind: 'state',
      reason: 'not_computed',
    });
  });

  it('cleans a name that is data: control characters and an overlong line never reach the picture, and a name without text is its key', () => {
    const o = structuredClone(at(165));
    o.labels.mountain.zi = { en: '\u0000<script>x</script>'.repeat(5), 'zh-CN': '子' };
    o.labels.mountain.gui = { en: '' } as never;
    o.labels.mountain.chou = 'x' as never;
    const i = inputOf(o);
    if (i.kind !== 'ring') throw new Error('no ring');
    expect(i.mountains[0]?.lines[0]?.length).toBeLessThanOrEqual(24);
    expect(i.mountains[0]?.lines[0]).not.toMatch(/\p{C}/u);
    expect(i.mountains[1]?.lines[0]).toBe('gui');
    expect(i.mountains[2]?.lines[0]).toBe('chou');
    expect(svg(make(o))).not.toContain('<script');
  });
});

// ---- the ring ------------------------------------------------------------------------------------------------------------------

describe('the ring: 24 spans in the order of the circle, each with its number and its name', () => {
  it('draws the 24 marks in the order of the circle, each with its frame, its number (one number) and its name; the names are the 24 of the payload', () => {
    for (const language of LANGUAGES)
      for (const density of DENSITIES) {
        const s = make(p.kua8, { language, density });
        const i = inputOf(p.kua8, language);
        if (i.kind !== 'ring') throw new Error('no ring');
        const marks = s.layers
          .find((l) => l.name === 'grid')
          ?.nodes.filter((n) => n.key.startsWith('fengshui.facing.mountain.'));
        expect(marks?.map((n) => n.key)).toEqual(fengShuiMountainKeys());
        for (const m of i.mountains) {
          const key = fengShuiMountainKey(m.number);
          expect(has(s, `${key}.frame`)).toBe(true);
          expect(textOf(s, `${key}.number`)).toBe(String(m.number));
          expect(textOf(s, `${key}.name`)).toBe(density === 'glyphs' ? m.lines[0] : m.name);
        }
      }
    expect(fengShuiMountainKey(1)).toBe('fengshui.facing.mountain.1');
  });

  it('puts each number inside its own span and each name outside the ring, on the side the span lies on, in both orientations', () => {
    const R = FENG_SHUI_FACING_RING;
    const { cx, cy } = FENG_SHUI_COMPASS;
    for (const o of ORIENTATIONS)
      for (const language of LANGUAGES) {
        const s = make(p.kua8, { orientation: o, language, density: 'full' });
        for (let n = 1; n <= 24; n++) {
          const key = fengShuiMountainKey(n);
          const num = byKey(s, `${key}.number`) as TextNode;
          const b = vedicTextBox(num);
          for (const [x, y] of [
            [b.x0, b.y0],
            [b.x1, b.y0],
            [b.x1, b.y1],
            [b.x0, b.y1],
          ] as const) {
            const dx = x - cx;
            const dy = y - cy;
            const r = Math.hypot(dx, dy);
            expect(r, `${o} ${n}`).toBeGreaterThan(R.inner + 3);
            expect(r, `${o} ${n}`).toBeLessThan(R.outer - 3);
            const screen = (Math.atan2(dx, -dy) * 180) / Math.PI;
            const bearing = (screen - (o === 'south_up' ? 180 : 0) + 720) % 360;
            const off = ((bearing - (n - 1) * 15 + 540) % 360) - 180;
            expect(Math.abs(off), `${o} ${n}`).toBeLessThan(7.5 - 1);
          }
          const name = byKey(s, `${key}.name`) as TextNode;
          const nb = vedicTextBox(name);
          for (const [x, y] of [
            [nb.x0, nb.y0],
            [nb.x1, nb.y0],
            [nb.x1, nb.y1],
            [nb.x0, nb.y1],
          ] as const)
            expect(Math.hypot(x - cx, y - cy), `${o} ${n} ${name.text}`).toBeGreaterThan(R.outer);
        }
      }
  });

  it('puts South at the top and East on the left by default (子 at the bottom), and the reverse for north_up; the same keys, no rotated text, the orientation named in the notes and the description', () => {
    const south = make(p.kua8);
    const north = make(p.kua8, { orientation: 'north_up' });
    const pos = (s: Scene, key: string) => byKey(s, key) as TextNode;
    expect(pos(south, 'fengshui.facing.mountain.1.number').y).toBeGreaterThan(320);
    expect(pos(north, 'fengshui.facing.mountain.1.number').y).toBeLessThan(320);
    expect(pos(south, 'fengshui.facing.rim.S.name').y).toBeLessThan(320);
    expect(pos(north, 'fengshui.facing.rim.S.name').y).toBeGreaterThan(320);
    expect(pos(south, 'fengshui.facing.rim.E.name').x).toBeLessThan(320);
    expect(pos(north, 'fengshui.facing.rim.E.name').x).toBeGreaterThan(320);
    expect(all(south).map((n) => n.key)).toEqual(all(north).map((n) => n.key));
    for (const t of [...texts(south), ...texts(north)]) expect(t.rotate).toBeUndefined();
    expect(textOf(south, 'fengshui.facing.note.orientation')).toBe(EN.southUp);
    expect(textOf(north, 'fengshui.facing.note.orientation')).toBe(EN.northUp);
    expect(south.desc).toContain('South at the top.');
    expect(north.desc).toContain('North at the top.');
    for (const l of LANGUAGES) {
      expect(make(p.kua8, { language: l }).desc).toContain(fengShuiFacingWords(l).southUp);
      expect(make(p.kua8, { language: l, orientation: 'north_up' }).desc).toContain(
        fengShuiFacingWords(l).northUp,
      );
    }
  });

  it('draws the four letters N E S W inside the ring, at their bearings, as the compass words of the plate in the language of the file', () => {
    for (const o of ORIENTATIONS)
      for (const language of LANGUAGES) {
        const s = make(p.kua8, { orientation: o, language });
        const words = fengShuiFacingWords(language).compass;
        for (const [d, bearing] of [
          ['N', 0],
          ['E', 90],
          ['S', 180],
          ['W', 270],
        ] as const) {
          const t = byKey(s, `fengshui.facing.rim.${d}.name`) as TextNode;
          expect(t.text).toBe(words[d]);
          const want = polar(FENG_SHUI_FACING_RING.letters, bearing, o);
          expect(Math.abs(t.x - want.x)).toBeLessThan(0.02);
        }
      }
  });
});

describe('the facing: the needle, and the facing and sitting mountains marked by a heavier outline and a word', () => {
  it('points the needle at the bearing from the inner edge to the head, for every sampled bearing, in both orientations', () => {
    const R = FENG_SHUI_FACING_RING;
    for (const d of [...AT.keys()])
      for (const o of ORIENTATIONS) {
        const s = make(at(d), { orientation: o });
        const n = byKey(s, 'fengshui.facing.mark.facing.needle') as never as {
          x1: number;
          y1: number;
          x2: number;
          y2: number;
        };
        const from = polar(R.inner, d, o);
        expect(Math.abs(n.x1 - from.x), `${d} ${o}`).toBeLessThan(0.02);
        expect(Math.abs(n.y1 - from.y), `${d} ${o}`).toBeLessThan(0.02);
        // the other end is on the same ray: the bearing of the end, undone for the orientation, is the facing
        const screen = (Math.atan2(n.x2 - 320, -(n.y2 - 320)) * 180) / Math.PI;
        const bearing = (screen - (o === 'south_up' ? 180 : 0) + 720) % 360;
        expect(Math.abs(((bearing - d + 540) % 360) - 180), `${d} ${o}`).toBeLessThan(0.1);
        expect(Math.hypot(n.x2 - 320, n.y2 - 320)).toBeGreaterThan(R.outer);
        expect(Math.hypot(n.x2 - 320, n.y2 - 320)).toBeLessThan(R.head);
      }
  });

  it('outlines the span of the bearing with the heavier solid stroke and the span opposite it with a dashed one, each the same path as its frame, for every sampled bearing', () => {
    for (const d of [...AT.keys()])
      for (const o of ORIENTATIONS) {
        const s = make(at(d), { orientation: o });
        const n = fengShuiMountainNumber(d);
        const opp = fengShuiOppositeNumber(n);
        const f = byKey(s, 'fengshui.facing.mark.facing.stroke') as never as {
          width: number;
          dash?: number[];
          tone: string;
        };
        const g = byKey(s, 'fengshui.facing.mark.sitting.stroke') as never as {
          width: number;
          dash?: number[];
          tone: string;
        };
        expect(pathOf(s, 'fengshui.facing.mark.facing.stroke'), `${d}`).toBe(
          pathOf(s, `${fengShuiMountainKey(n)}.frame`),
        );
        expect(pathOf(s, 'fengshui.facing.mark.sitting.stroke'), `${d}`).toBe(
          pathOf(s, `${fengShuiMountainKey(opp)}.frame`),
        );
        expect(f.width).toBeGreaterThan(1.5);
        expect(g.width).toBeGreaterThan(1.5);
        expect(f.dash).toBeUndefined();
        expect(g.dash).toBeDefined();
        expect([f.tone, g.tone]).toEqual(['ink', 'ink']);
        expect(has(s, 'fengshui.facing.mark.facing.needle')).toBe(true);
        expect(has(s, 'fengshui.facing.mark.sitting.needle')).toBe(false);
        // only these two spans carry a heavier outline
        expect(
          all(s)
            .filter((x) => x.key.endsWith('.stroke'))
            .map((x) => x.key),
        ).toEqual(['fengshui.facing.mark.facing.stroke', 'fengshui.facing.mark.sitting.stroke']);
      }
  });

  it('marks the facing and the sitting mountains opposite one another: 12 apart, the two wedges point-symmetric about the centre', () => {
    for (const d of [...AT.keys()])
      for (const o of ORIENTATIONS) {
        const s = make(at(d), { orientation: o });
        const num = (k: string) => (pathOf(s, k).match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
        const f = num('fengshui.facing.mark.facing.stroke');
        const g = num('fengshui.facing.mark.sitting.stroke');
        // the outer start corner of one is the mirror of the outer start corner of the other
        expect(Math.abs((f[0] as number) + (g[0] as number) - 640), `${d} ${o}`).toBeLessThan(0.05);
        expect(Math.abs((f[1] as number) + (g[1] as number) - 640), `${d} ${o}`).toBeLessThan(0.05);
        const i = inputOf(at(d));
        if (i.kind !== 'ring') throw new Error('no ring');
        expect(Math.abs(i.facing.number - i.sitting.number)).toBe(12);
        expect(i.mountains[i.facing.number - 1]?.key).toBe(
          (at(d).flying_stars as { facing: { mountain: string } }).facing.mountain,
        );
      }
  });

  it('writes the word Facing beside the name of the facing mountain and Sitting beside the opposite one from the density labelled; the density glyphs has the strokes and no word', () => {
    for (const language of LANGUAGES)
      for (const o of ORIENTATIONS)
        for (const d of [165, 0, 352.5, 180]) {
          const W = fengShuiFacingWords(language);
          for (const density of ['labelled', 'full'] as const) {
            const s = make(at(d), { language, orientation: o, density });
            expect(textOf(s, 'fengshui.facing.mark.facing.word')).toBe(W.facing);
            expect(textOf(s, 'fengshui.facing.mark.sitting.word')).toBe(W.sitting);
            // the word stands by the name of its mountain: the same side, within a line or two of it
            const n = fengShuiMountainNumber(d);
            for (const [id, num] of [
              ['facing', n],
              ['sitting', fengShuiOppositeNumber(n)],
            ] as const) {
              const w = byKey(s, `fengshui.facing.mark.${id}.word`) as TextNode;
              const name = byKey(s, `${fengShuiMountainKey(num)}.name`) as TextNode;
              expect(w.anchor).toBe(name.anchor);
              expect(Math.abs(w.x - name.x)).toBeLessThan(0.02);
              expect(Math.abs(w.y - name.y)).toBeLessThanOrEqual(14.01);
              expect(name.weight).toBe('bold');
            }
          }
          const g = make(at(d), { language, orientation: o, density: 'glyphs' });
          expect(has(g, 'fengshui.facing.mark.facing.word')).toBe(false);
          expect(has(g, 'fengshui.facing.mark.sitting.word')).toBe(false);
          expect(has(g, 'fengshui.facing.mark.facing.stroke')).toBe(true);
        }
  });

  it('writes the bearing in the centre as one number (165.0 for 165, 352.5 for 352.5), with the facing and sitting names from the density labelled', () => {
    expect(fengShuiBearingText(165)).toBe('165.0');
    expect(fengShuiBearingText(352.5)).toBe('352.5');
    expect(fengShuiBearingText(0)).toBe('0.0');
    expect(fengShuiBearingText(165.25)).toBe('165.25');
    expect(fengShuiBearingText(199.95)).toBe('199.95');
    for (const density of DENSITIES) {
      const s = make(at(165), { density });
      expect(textOf(s, 'fengshui.facing.centre.facing.bearing')).toBe('165.0°');
      expect(has(s, 'fengshui.facing.centre.facing.name')).toBe(density !== 'glyphs');
      expect(has(s, 'fengshui.facing.centre.sitting.name')).toBe(density !== 'glyphs');
    }
    const s = make(at(165));
    expect(textOf(s, 'fengshui.facing.centre.facing.name')).toBe('Bing (丙)');
    expect(textOf(s, 'fengshui.facing.centre.sitting.name')).toBe('Ren (壬)');
    expect(make(at(352.5), { language: 'zh-CN' }).desc).toContain('朝向度数 352.5°');
  });
});

describe('no grouping, no judgement, no hue: the 24 spans are alike but for the two marks', () => {
  it('gives every span the same tone, fill, width and dash, so no stroke or tone splits the 24 into sets (three groups of three, eight palaces, or any other)', () => {
    for (const o of ORIENTATIONS) {
      const s = make(p.kua8, { orientation: o, density: 'full' });
      const frames = all(s).filter((n) =>
        /^fengshui\.facing\.mountain\.\d+\.frame$/.test(n.key),
      ) as unknown as {
        tone: string;
        fill: string;
        width: number;
        dash?: number[];
        role: string;
      }[];
      expect(frames).toHaveLength(24);
      expect(
        new Set(frames.map((f) => JSON.stringify([f.tone, f.fill, f.width, f.dash, f.role]))).size,
      ).toBe(1);
      // the names and the numbers: one tone each, except the two marked mountains (bold, ink)
      const tones = (re: RegExp) =>
        new Map(
          all(s)
            .filter((n) => re.test(n.key))
            .map((n) => [n.key, JSON.stringify([(n as TextNode).tone, (n as TextNode).weight])]),
        );
      for (const re of [
        /^fengshui\.facing\.mountain\.\d+\.name$/,
        /^fengshui\.facing\.mountain\.\d+\.number$/,
      ]) {
        const t = tones(re);
        expect(t.size).toBe(24);
        const marked = new Set([
          fengShuiMountainNumber(165),
          fengShuiOppositeNumber(fengShuiMountainNumber(165)),
        ]);
        const odd = [...t].filter(([k]) => marked.has(Number(k.split('.')[3]))).map(([, v]) => v);
        const plain = [...t]
          .filter(([k]) => !marked.has(Number(k.split('.')[3])))
          .map(([, v]) => v);
        expect(new Set(plain).size).toBe(1);
        expect(new Set(odd).size).toBe(1);
      }
      // no palace and no direction word on the ring but the four letters
      expect(
        all(s)
          .filter((n) => n.key.startsWith('fengshui.facing.rim.') && n.type === 'g')
          .map((n) => n.key),
      ).toEqual(['N', 'E', 'S', 'W'].map((d) => `fengshui.facing.rim.${d}`));
    }
  });

  it('is in the neutral tones only (ink, muted, faint, line, line.strong, paper, face), halo and fill included, in every density, orientation and language', () => {
    for (const s of everyScene()) {
      const used = new Set<string>();
      for (const n of all(s)) {
        if ('tone' in n) used.add(n.tone);
        if ('fill' in n && n.fill) used.add(n.fill);
        if ('halo' in n && n.halo) used.add(n.halo);
      }
      for (const t of used) expect(NEUTRAL, t).toContain(t);
    }
    for (const payload of [p.kua4, oldOf(p.kua8)])
      for (const n of all(make(payload))) if ('tone' in n) expect(NEUTRAL).toContain(n.tone);
  });

  it('uses no layer outside the closed list and none that is the place, no node type beyond the six, and the facing and sitting marks are on the layer degrees (as the plate)', () => {
    const s = make(p.kua8, { density: 'full' });
    expect(s.layers.map((l) => l.name)).toEqual([
      'background',
      'grid',
      'degrees',
      'signs',
      'centre',
    ]);
    expect(new Set(all(s).map((n) => n.type))).toEqual(
      new Set(['g', 'path', 'line', 'circle', 'rect', 'text']),
    );
    const degrees = s.layers.find((l) => l.name === 'degrees');
    expect(degrees?.nodes.map((n) => n.key)).toEqual([
      'fengshui.facing.mark.facing',
      'fengshui.facing.mark.sitting',
    ]);
    for (const x of everyScene()) {
      expect(x.layers.map((l) => l.name)).not.toContain('houses');
      expect(x.layers.map((l) => l.name)).not.toContain('angles');
    }
  });

  it("has no key or layer of the birth place, so the route's fail-closed backstop (`sceneCarriesPlace`) passes it, in every picture, state included", () => {
    for (const s of everyScene()) expect(carriesPlace(s)).toBe(false);
    for (const payload of [p.kua4, oldOf(p.kua8)]) expect(carriesPlace(make(payload))).toBe(false);
    // the copy of the backstop does catch what it should, so this test is not vacuous
    expect(PLACE_KEY.test('fengshui.facing.mark.asc')).toBe(true);
    expect(PLACE_KEY.test('western.houses.1')).toBe(true);
    for (const s of everyScene())
      for (const n of all(s)) expect(PLACE_KEY.test(n.key), n.key).toBe(false);
  });
});

// ---- keys, marks and terms -------------------------------------------------------------------------------------------------------

describe('marks, terms and keys', () => {
  it('has unique keys of the documented shapes, all in the closed list, the same in every language and orientation (only the density leaves keys out), and none that the compass or the plate use', () => {
    const keys = (s: Scene) => all(s).map((n) => n.key);
    for (const s of everyScene()) {
      expect(new Set(keys(s)).size).toBe(keys(s).length);
      for (const k of keys(s))
        expect(
          FENG_SHUI_FACING_MARKS.some((m) => k === m || k.startsWith(`${m}.`)),
          k,
        ).toBe(true);
    }
    for (const density of DENSITIES) {
      const base = keys(make(p.kua8, { density }));
      for (const language of LANGUAGES)
        for (const orientation of ORIENTATIONS)
          expect(keys(make(p.kua8, { density, language, orientation }))).toEqual(base);
    }
    const mine = new Set(keys(make(p.kua8, { density: 'full' })));
    const others = [
      buildFengShuiMansionsScene(fengShuiMansionsOf(p.kua8) as never, { strings: PLATE_EN }),
      buildFengShuiPlateScene(fengShuiPlateOf(p.kua8) as never, {
        strings: PLATE_EN,
        density: 'full',
      }),
      buildFengShuiPlateScene(fengShuiPlateOf(p.kua8) as never, {
        strings: PLATE_EN,
        density: 'full',
        plate: 'annual',
      }),
    ];
    for (const o of others) for (const k of keys(o as Scene)) expect(mine.has(k), k).toBe(false);
    for (const m of FENG_SHUI_FACING_MARKS) expect(m.startsWith('fengshui.facing.')).toBe(true);
    expect(new Set(FENG_SHUI_FACING_MARKS).size).toBe(FENG_SHUI_FACING_MARKS.length);
  });

  it('carries only ids of the list: facing and sitting on the two marks, direction on each of the four letters, mountain on each span once the registry has it (it does not exist yet)', () => {
    expect(FENG_SHUI_FACING_TERMS).toEqual(
      ['mountain', 'facing', 'sitting', 'direction'].map((n) => `fengshui:${n}`),
    );
    expect(FENG_SHUI_FACING_TERM_NAMES).toHaveLength(4);
    for (const density of DENSITIES) {
      const s = make(p.kua8, { density });
      const terms = all(s).flatMap((n) => (n.term ? [[n.key, n.term] as const] : []));
      for (const [, t] of terms) {
        expect(t).toMatch(TERM_ID);
        expect(FENG_SHUI_FACING_TERMS).toContain(t);
        expect(isChartTerm(t), t).toBe(true);
      }
      expect(terms.filter(([, t]) => t === 'fengshui:facing').map(([k]) => k)).toEqual([
        'fengshui.facing.mark.facing',
      ]);
      expect(terms.filter(([, t]) => t === 'fengshui:sitting').map(([k]) => k)).toEqual([
        'fengshui.facing.mark.sitting',
      ]);
      expect(terms.filter(([, t]) => t === 'fengshui:direction').map(([k]) => k)).toEqual(
        ['N', 'E', 'S', 'W'].map((d) => `fengshui.facing.rim.${d}`),
      );
      const mountainTerm = terms.filter(([, t]) => t === 'fengshui:mountain').map(([k]) => k);
      // `termProp` drops an id the closed set lacks: until the registry adds `fengshui:mountain`, none; after, one on each of the 24 spans
      expect(mountainTerm).toEqual(isChartTerm('fengshui:mountain') ? fengShuiMountainKeys() : []);
      expect(sceneTerms(s).every((t) => FENG_SHUI_FACING_TERMS.includes(t))).toBe(true);
    }
  });

  it('links a span with its number, its name and, when it is marked, its mark and the centre, both ways', () => {
    const s = make(p.kua8);
    const span = byKey(s, fengShuiMountainKey(12));
    expect(span.links).toEqual(
      expect.arrayContaining([
        'fengshui.facing.mountain.12.number',
        'fengshui.facing.mountain.12.name',
        'fengshui.facing.mark.facing',
      ]),
    );
    for (const k of span.links ?? []) expect(byKey(s, k).links).toContain(fengShuiMountainKey(12));
    expect(byKey(s, 'fengshui.facing.mark.facing').links).toContain(
      'fengshui.facing.centre.facing',
    );
    expect(byKey(s, fengShuiMountainKey(24)).links).toContain('fengshui.facing.mark.sitting');
    expect(byKey(s, fengShuiMountainKey(5)).links).toEqual([
      'fengshui.facing.mountain.5.number',
      'fengshui.facing.mountain.5.name',
    ]);
  });
});

// ---- the typed states -------------------------------------------------------------------------------------------------------------

describe('the typed states: one calm frame with one sentence, never a ring with unnamed parts', () => {
  const states = (): [string, FengShuiPayload, keyof FengShuiFacingStrings][] => [
    ['no facing recorded', p.kua4, 'facingMissing'],
    ['stored before R-7.2', oldOf(p.kua8), 'notStored'],
  ];

  it('draws a frame and the sentence of the state, in every language, and no ring, no needle, no mark, no number of a mountain', () => {
    for (const [name, payload, sentence] of states())
      for (const language of LANGUAGES)
        for (const density of DENSITIES) {
          const s = make(payload, { language, density, label: 'Person 5D6E7A' });
          const W = fengShuiFacingWords(language);
          expect(
            texts(s)
              .map((t) => t.text)
              .join(' '),
            `${name} ${language}`,
          ).toContain(W[sentence] as string);
          expect(s.layers.map((l) => l.name)).toEqual(['background', 'grid', 'signs']);
          expect(has(s, 'fengshui.facing.state')).toBe(true);
          expect(all(s).some((n) => n.key.startsWith('fengshui.facing.mountain.'))).toBe(false);
          expect(all(s).some((n) => n.key.startsWith('fengshui.facing.mark.'))).toBe(false);
          expect(s.title).toBe(`${W.title}: Person 5D6E7A`);
          expect(s.desc).toBe(`${W[sentence]}${W.stop}`);
          expect(s.width).toBe(640);
        }
  });

  it('says "Not computed" for any other reason, and builds nothing for an input that is not a ring the payload could hold', () => {
    const other = {
      ...structuredClone(p.kua4),
      flying_stars: { status: 'unavailable', reason: 'period_missing' },
    } as unknown as FengShuiPayload;
    expect(texts(make(other)).map((t) => t.text)).toEqual([EN.notComputed]);
    expect(
      buildFengShuiFacingInputScene({
        kind: 'ring',
        mountains: [],
        facing: { degrees: 0, number: 1, palace: 'n' },
        sitting: { number: 13, palace: 's' },
      }),
    ).toBeNull();
    const i = inputOf(at(165));
    if (i.kind !== 'ring') throw new Error('no ring');
    expect(buildFengShuiFacingInputScene(i)).not.toBeNull();
    expect(
      buildFengShuiFacingInputScene({ ...i, sitting: { number: 12, palace: 's' } }),
    ).toBeNull();
    expect(
      buildFengShuiFacingInputScene({ ...i, facing: { ...i.facing, degrees: 20 } }),
    ).toBeNull();
    expect(buildFengShuiFacingInputScene({ ...i, mountains: i.mountains.slice(1) })).toBeNull();
    expect(buildFengShuiFacingInputScene(null as never)).toBeNull();
    expect(fengShuiFacingRows({ ...i, sitting: { number: 12, palace: 's' } })).toEqual([]);
  });
});

// ---- the densities ------------------------------------------------------------------------------------------------------------------

describe('the densities', () => {
  it('glyphs: the 24 numbers, the short names (no Chinese in brackets), the bearing and the strokes of the marks; no word, no name in the centre, no palace', () => {
    const s = make(p.kua8, { density: 'glyphs' });
    const t = texts(s).map((x) => x.text);
    expect(t).toContain('165.0°');
    expect(t).toContain('Bing');
    expect(t.some((x) => x.includes('('))).toBe(false);
    for (const w of [EN.facing, EN.sitting, 'Bing (丙)']) expect(t).not.toContain(w);
    expect(t.filter((x) => /^\d+$/.test(x))).toHaveLength(24);
    expect(has(s, 'fengshui.facing.centre.sitting')).toBe(false);
  });

  it('labelled (the default): the names with the Chinese in brackets, the two words, the centre names and the orientation line; full adds the palace of each of the two marked mountains', () => {
    const l = make(p.kua8);
    expect(l.density).toBe('labelled');
    expect(texts(l).map((x) => x.text)).toEqual(
      expect.arrayContaining(['Bing (丙)', 'Ren (壬)', 'Facing', 'Sitting', 'South at the top']),
    );
    expect(has(l, 'fengshui.facing.note.facing')).toBe(false);
    const f = make(p.kua8, { density: 'full' });
    expect(textOf(f, 'fengshui.facing.note.facing')).toBe('Facing palace: S');
    expect(textOf(f, 'fengshui.facing.note.sitting')).toBe('Sitting palace: N');
    expect(
      textOf(make(p.kua8, { density: 'full', language: 'zh-CN' }), 'fengshui.facing.note.facing'),
    ).toBe('向宫：南');
    expect(
      textOf(make(p.kua8, { density: 'full', language: 'zh-TW' }), 'fengshui.facing.note.sitting'),
    ).toBe('坐宮：北');
  });

  it('takes the density of the style when none is given, and a given one wins', () => {
    const s = make(p.kua8, { density: 'glyphs' });
    expect(s.density).toBe('glyphs');
    expect(make(p.kua8, { density: 'full' }).density).toBe('full');
  });
});

// ---- layout ---------------------------------------------------------------------------------------------------------------------------

describe('layout (a sweep over 55 bearings, both orientations, three densities, three languages)', () => {
  type Box = { x0: number; x1: number; y0: number; y1: number; key: string };
  const boxes = (s: Scene): Box[] => texts(s).map((t) => ({ ...vedicTextBox(t), key: t.key }));
  const hit = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

  it('keeps every text inside the frame and clear of every other text', () => {
    for (const d of [...AT.keys()])
      for (const orientation of ORIENTATIONS)
        for (const density of DENSITIES)
          for (const language of LANGUAGES) {
            const s = make(at(d), { orientation, density, language });
            const bs = boxes(s);
            for (const b of bs) {
              const where = `${d} ${orientation} ${density} ${language} ${b.key}`;
              expect(b.x0, where).toBeGreaterThanOrEqual(0);
              expect(b.x1, where).toBeLessThanOrEqual(s.width);
              expect(b.y0, where).toBeGreaterThanOrEqual(0);
              expect(b.y1, where).toBeLessThanOrEqual(s.height);
            }
            for (let i = 0; i < bs.length; i++)
              for (let j = i + 1; j < bs.length; j++)
                expect(
                  hit(bs[i] as Box, bs[j] as Box),
                  `${d} ${orientation} ${density} ${language} ${bs[i]?.key} ${bs[j]?.key}`,
                ).toBe(false);
          }
  }, 120_000);

  it('keeps the needle off every name, word, letter and centre text (a number of a span may lie under it: its halo keeps it readable)', () => {
    for (const d of [...AT.keys()])
      for (const orientation of ORIENTATIONS)
        for (const density of DENSITIES)
          for (const language of LANGUAGES) {
            const s = make(at(d), { orientation, density, language });
            const n = byKey(s, 'fengshui.facing.mark.facing.needle') as never as {
              x1: number;
              y1: number;
              x2: number;
              y2: number;
            };
            const head = (
              pathOf(s, 'fengshui.facing.mark.facing.head').match(/-?\d+(?:\.\d+)?/g) ?? []
            ).map(Number);
            const pts = [
              ...Array.from({ length: 41 }, (_, k) => ({
                x: n.x1 + ((n.x2 - n.x1) * k) / 40,
                y: n.y1 + ((n.y2 - n.y1) * k) / 40,
              })),
              { x: head[0] as number, y: head[1] as number },
              { x: head[2] as number, y: head[3] as number },
              { x: head[4] as number, y: head[5] as number },
            ];
            for (const b of boxes(s)) {
              if (b.key.endsWith('.number')) continue;
              for (const q of pts)
                expect(
                  q.x > b.x0 - 2 && q.x < b.x1 + 2 && q.y > b.y0 - 2 && q.y < b.y1 + 2,
                  `${d} ${orientation} ${density} ${language} ${b.key}`,
                ).toBe(false);
            }
          }
  }, 120_000);

  it('keeps the letters and the centre inside the disc and clear of the span numbers', () => {
    const R = FENG_SHUI_FACING_RING;
    for (const density of DENSITIES)
      for (const language of LANGUAGES) {
        const s = make(at(165), { density, language });
        for (const t of texts(s).filter((x) => /^fengshui\.facing\.(rim|centre)\./.test(x.key))) {
          const b = vedicTextBox(t);
          for (const [x, y] of [
            [b.x0, b.y0],
            [b.x1, b.y0],
            [b.x1, b.y1],
            [b.x0, b.y1],
          ] as const)
            expect(Math.hypot(x - 320, y - 320), `${density} ${language} ${t.key}`).toBeLessThan(
              R.inner,
            );
        }
      }
  });
});

// ---- the table twin ----------------------------------------------------------------------------------------------------------------

describe('the table twin', () => {
  it('lists the facing, the sitting and their palaces, then the 24 mountains in order with number, name, span and mark: one number in each cell', () => {
    const t = fengShuiFacingRows(inputOf(p.kua8));
    expect(t.map((x) => x.id)).toEqual(['facing', 'mountains']);
    expect(t[0]).toEqual({
      id: 'facing',
      head: ['Bearing', 'Facing mountain', 'Facing palace', 'Sitting mountain', 'Sitting palace'],
      rows: [['165.0', 'Bing (丙)', 'S', 'Ren (壬)', 'N']],
    });
    expect(t[1]?.head).toEqual(['Number', 'Mountain', 'From', 'Up to', 'Mark']);
    expect(t[1]?.rows).toHaveLength(24);
    expect(t[1]?.rows[0]).toEqual(['1', 'Zi (子)', '352.5', '7.5', '']);
    expect(t[1]?.rows[11]).toEqual(['12', 'Bing (丙)', '157.5', '172.5', 'Facing']);
    expect(t[1]?.rows[23]).toEqual(['24', 'Ren (壬)', '337.5', '352.5', 'Sitting']);
    expect(t[1]?.rows.filter((r) => r[4] !== '')).toHaveLength(2);
    for (const l of LANGUAGES) {
      const W = fengShuiFacingWords(l);
      for (const table of fengShuiFacingRows(inputOf(p.kua8, l), W))
        for (const row of [table.head, ...table.rows])
          for (const cell of row)
            expect(numbersIn(cell).length, `${l} ${cell}`).toBeLessThanOrEqual(1);
    }
    const zh = fengShuiFacingRows(inputOf(p.kua8, 'zh-CN'), ZH);
    expect(zh[0]?.rows[0]).toEqual(['165.0', '丙', '南', '壬', '北']);
    expect(zh[1]?.rows[11]?.[4]).toBe('向');
    expect(zh[1]?.rows[23]?.[4]).toBe('坐');
  });

  it('holds every span of the circle once: from and up to meet, and the mountain of a bearing is the row whose span holds it', () => {
    for (const d of [...AT.keys()]) {
      const i = inputOf(at(d));
      const rows = fengShuiFacingRows(i)[1]?.rows ?? [];
      const row = rows.find((r) => r[4] === 'Facing');
      expect(row?.[0], `${d}`).toBe(String(fengShuiMountainNumber(d)));
      const from = Number(row?.[2]);
      const to = Number(row?.[3]);
      const inSpan = from <= to ? d >= from && d < to : d >= from || d < to;
      expect(inSpan, `${d} in ${from} to ${to}`).toBe(true);
    }
  });

  it('says the typed state in one row, and an input that is not drawn has no table', () => {
    expect(fengShuiFacingRows(inputOf(p.kua4))).toEqual([
      { id: 'state', head: ['Not computed'], rows: [[EN.facingMissing]] },
    ]);
    expect(fengShuiFacingRows(inputOf(oldOf(p.kua8)))[0]?.rows).toEqual([[EN.notStored]]);
    expect(fengShuiFacingRows(null as never)).toEqual([]);
  });
});

// ---- names and numbers only (P2), the redaction trap -------------------------------------------------------------------------

describe('names and numbers only (P2)', () => {
  const everyString = () => everyScene().flatMap((s) => sceneStrings(s));
  const flat = (v: unknown): string[] =>
    typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [];

  it('holds none of the refused words, no gloss of a name, no grade, no sector, no auspicious, in any language, density, orientation, title, description or label', () => {
    for (const language of LANGUAGES)
      for (const t of flat(fengShuiFacingWords(language))) {
        expect(t, `${language} ${t}`).not.toMatch(EN_REFUSED);
        expect(t, `${language} ${t}`).not.toMatch(ZH_REFUSED);
        expect(t, `${language} ${t}`).not.toMatch(GLOSS);
        expect(t, `${language} ${t}`).not.toMatch(GRADE);
        expect(t, `${language} ${t}`).not.toMatch(
          /sector|auspicious|lucky|killing|tai sui|三煞|太岁|太歲/i,
        );
        expect(p2Findings(t, language), `${language} ${t}`).toEqual([]);
      }
    for (const t of everyString()) {
      expect(t, t).not.toMatch(EN_REFUSED);
      expect(t, t).not.toMatch(ZH_REFUSED);
      expect(t, t).not.toMatch(GLOSS);
      expect(t, t).not.toMatch(GRADE);
      expect(t, t).not.toMatch(/sector|auspicious/i);
    }
  });

  it('says nothing of what a mountain, a facing or a bearing means: the P2 scan of the guides over every string, in the language of each', () => {
    for (const language of LANGUAGES)
      for (const density of DENSITIES)
        for (const payload of [p.kua8, p.kua4, oldOf(p.kua8)])
          for (const t of sceneStrings(make(payload, { language, density })))
            expect(p2Findings(t, language), `${language}: ${t}`).toEqual([]);
  });

  it('holds no 会 and no 會 in a string (the Chinese lint)', () => {
    for (const l of ['zh-CN', 'zh-TW'] as const)
      for (const s of sceneStrings(make(p.kua8, { language: l, density: 'full' })))
        for (const c of ['会', '會']) expect(s.includes(c), `${l} ${s}`).toBe(false);
    for (const l of ['zh-CN', 'zh-TW'] as const)
      for (const s of flat(fengShuiFacingWords(l)))
        for (const c of ['会', '會']) expect(s.includes(c)).toBe(false);
  });

  it('puts one number in each text node, label and title and at most one in the description, and no run of digits that the redactor reads as a telephone number', () => {
    const runs = /\d(?:[ .\-()]{0,2}\d){7,}/;
    for (const s of everyScene()) {
      expect(numbersIn(s.desc).length, s.desc).toBeLessThanOrEqual(1);
      for (const t of texts(s)) expect(numbersIn(t.text).length, t.text).toBeLessThanOrEqual(1);
      for (const n of all(s))
        for (const x of [n.label, n.title])
          if (x !== undefined) expect(numbersIn(x).length, x).toBeLessThanOrEqual(1);
      for (const t of [...sceneStrings(s), ...all(s).map((n) => n.key)]) {
        expect(stripPhones(t), t).toBe(t);
        expect(runs.test(t), t).toBe(false);
      }
    }
    // the 24 numbers are never listed in one text: no text holds 1 2 3 or 1, 2, 3
    for (const t of everyScene().flatMap((s) => sceneStrings(s)))
      expect(t).not.toMatch(/\b1[ ,]+2[ ,]+3\b/);
  });

  it('describes the picture by names, the bearing and the opposite mountain: the 24 names in order, no number but the bearing', () => {
    const s = make(p.kua8);
    expect(s.desc).toContain('Facing: Bing (丙), Bearing 165.0°.');
    expect(s.desc).toContain('Sitting: Ren (壬).');
    expect(s.desc).toContain('South at the top.');
    expect(s.desc).toContain('Mountains from North: Zi (子), Gui (癸), Chou (丑),');
    expect(s.desc).toContain('Hai (亥), Ren (壬).');
    expect(numbersIn(s.desc)).toEqual(['165.0']);
    expect(s.title).toBe('Feng Shui, twenty-four mountains and the facing');
    expect(make(p.kua8, { label: 'Person 5D6E7A' }).title).toBe(
      'Feng Shui, twenty-four mountains and the facing: Person 5D6E7A',
    );
  });

  it('writes no time of day anywhere (no clock, no 24-hour time): the facing is a bearing, not a time', () => {
    for (const t of everyString()) {
      expect(t, t).not.toMatch(/\d{1,2}:\d{2}/);
      expect(t, t).not.toMatch(/\b(hour|minute|am|pm)\b/i);
    }
  });
});

// ---- the strings ----------------------------------------------------------------------------------------------------------------------

describe('the strings in three languages', () => {
  const flat = (v: unknown): string[] =>
    typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [];
  const shape = (v: unknown): unknown =>
    v !== null && typeof v === 'object'
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]))
      : typeof v;

  it("have the same shape and the same placeholders in every language; Traditional Chinese is the Simplified table by the converter; the plate's own words are the plate's", () => {
    expect(shape(ZH)).toEqual(shape(EN));
    expect(shape(ZH_TW)).toEqual(shape(EN));
    expect(fengShuiFacingWords('en')).toBe(EN);
    expect(fengShuiFacingWords('zh-CN')).toBe(ZH);
    expect(fengShuiFacingWords('zh-TW')).toBe(ZH_TW);
    for (const k of Object.keys(EN) as (keyof FengShuiFacingStrings)[])
      if (typeof EN[k] === 'string') {
        expect((ZH[k] as string).match(/\{[a-z]\}/g)?.sort(), k).toEqual(
          (EN[k] as string).match(/\{[a-z]\}/g)?.sort(),
        );
        expect((ZH_TW[k] as string).match(/\{[a-z]\}/g)?.sort(), k).toEqual(
          (EN[k] as string).match(/\{[a-z]\}/g)?.sort(),
        );
      }
    expect(ZH.facing).toBe('向');
    expect(ZH.sitting).toBe('坐');
    expect(ZH.compass.S).toBe('南');
    expect(ZH_TW.compass.E).toBe('東');
    expect(ZH_TW.title).toBe('風水二十四山與坐向');
    expect(flat(ZH).every((s) => s.length > 0)).toBe(true);
  });

  it('draw every character in the outlined set, in the three languages, every density and orientation and the 24 names (no character is missing; ǒ of Yǒu is in the set)', () => {
    for (const [W, variant] of [
      [EN, 'sc'],
      [ZH, 'sc'],
      [ZH_TW, 'tc'],
    ] as const)
      expect(flat(W).flatMap((s) => outlineMissing(s, variant))).toEqual([]);
    for (const [language, variant] of [
      ['en', 'sc'],
      ['zh-CN', 'sc'],
      ['zh-TW', 'tc'],
    ] as const)
      for (const payload of [p.kua8, p.kua4, oldOf(p.kua8)])
        for (const density of DENSITIES)
          for (const orientation of ORIENTATIONS)
            for (const t of texts(make(payload, { language, density, orientation })))
              expect(outlineMissing(t.text, variant), `${language} ${t.text}`).toEqual([]);
    const names = [
      ...new Set(
        Object.values(p.kua8.labels.mountain).flatMap((n) => [
          n.en,
          n['zh-CN'] ?? '',
          n['zh-TW'] ?? '',
        ]),
      ),
    ];
    expect(names.length).toBeGreaterThan(24);
    expect(names.flatMap((n) => outlineMissing(n, 'sc'))).toEqual([]);
    expect(
      Object.values(p.kua8.labels.mountain).flatMap((n) =>
        outlineMissing(n['zh-TW'] ?? n['zh-CN'] ?? '', 'tc'),
      ),
    ).toEqual([]);
  });
});

// ---- determinism, the files ----------------------------------------------------------------------------------------------------------

describe('the builder is deterministic and the files are closed SVG', () => {
  it('builds the same scene twice, byte for byte, in every theme, density, orientation, language and state', () => {
    for (const payload of [p.kua8, at(0), at(352.5), p.kua4, oldOf(p.kua8)])
      for (const density of DENSITIES)
        for (const orientation of ORIENTATIONS)
          for (const language of LANGUAGES) {
            const a = make(payload, { density, orientation, language });
            const b = make(payload, { density, orientation, language });
            expect(JSON.stringify(a)).toBe(JSON.stringify(b));
            expect(a.id).toBe(b.id);
            for (const theme of THEMES) {
              const out = svg(a, theme);
              expect(svg(b, theme)).toBe(out);
              expectClosedSvg(
                out,
                `0 0 ${a.width} ${a.height}`,
                `${theme} ${density} ${orientation} ${language}`,
              );
            }
          }
  });

  it('is a closed model: the scene id follows the keys and holds across languages, the node count is small, every path is in the grammar', () => {
    const s = make(p.kua8, { density: 'full' });
    expect(all(s).length).toBeLessThan(400);
    expect(s.id).toMatch(/^s[0-9a-f]{8}$/);
    expect(make(p.kua8, { language: 'zh-CN' }).id).not.toBe(make(p.kua4).id);
    expect(make(p.kua8, { language: 'zh-CN' }).id).toBe(make(p.kua8, { language: 'zh-TW' }).id);
    expect(() => svg(s)).not.toThrow();
  });

  it('escapes a hostile label in a file as the other pictures do', () => {
    const a = svg(make(p.kua8, { label: '<script>x</script>' }));
    expect(a).not.toContain('<script');
    expect(a).toContain('&lt;script');
  });

  it('draws the same ring from the strings the server would pass: the override of `strings` wins and the language still picks the names', () => {
    const s = make(p.kua8, { language: 'zh-CN', strings: EN });
    expect(texts(s).some((t) => t.text === 'Facing')).toBe(true);
    expect(textOf(s, 'fengshui.facing.mountain.12.name')).toBe('丙');
  });
});

// ---- the golden files -------------------------------------------------------------------------------------------------------------------

describe("golden files (the repository's own Feng Shui vectors, computed on the built-in pack)", () => {
  const cases: [
    name: string,
    made: string,
    themes: readonly (typeof THEMES)[number][],
    make: () => Scene,
  ][] = [
    [
      'fengshui-facing',
      `a property facing 165 degrees in period 9 (丙, sitting 壬), South at the top, ${COMPUTED}`,
      THEMES,
      () => make(p.kua8),
    ],
    [
      'fengshui-facing-glyphs',
      `the same, glyphs, ${COMPUTED}`,
      ['light'],
      () => make(p.kua8, { density: 'glyphs' }),
    ],
    [
      'fengshui-facing-full',
      `the same, full, ${COMPUTED}`,
      ['light'],
      () => make(p.kua8, { density: 'full' }),
    ],
    [
      'fengshui-facing-north-up',
      `the same, North at the top, ${COMPUTED}`,
      ['light'],
      () => make(p.kua8, { orientation: 'north_up' }),
    ],
    [
      'fengshui-facing-full-north-up',
      `the same, full, North at the top, ${COMPUTED}`,
      ['light'],
      () => make(p.kua8, { density: 'full', orientation: 'north_up' }),
    ],
    [
      'fengshui-facing-north',
      `the fixture FS-2, a property facing 180 degrees (午, sitting 子), ${COMPUTED}`,
      ['light'],
      () => make(p.fs2),
    ],
    [
      'fengshui-facing-edge',
      `a facing of 352.5 degrees, the first edge of 子 (an edge belongs to the later mountain), ${COMPUTED}`,
      ['light'],
      () => make(at(352.5)),
    ],
    [
      'fengshui-facing-facing-missing',
      'a person with no property: the typed state',
      ['light'],
      () => make(p.kua4),
    ],
    [
      'fengshui-facing-not-stored',
      'a payload stored before R-7.2: the typed state',
      ['light'],
      () => make(oldOf(p.kua8)),
    ],
  ];
  for (const [name, made, themes, build] of cases)
    for (const theme of themes)
      it(`${name} in the ${theme} theme (${made}) is the golden file, byte for byte, twice`, async () => {
        const s = build();
        const out = svg(s, theme);
        await expect(out).toMatchFileSnapshot(join(GOLDEN, `${name}.${theme}.svg`));
        expect(svg(build(), theme)).toBe(out);
        expectClosedSvg(out, `0 0 ${s.width} ${s.height}`, name);
      });

  // The outlined files (ADR-0074, the default for a saved file): every character is path data from the Simplified set (zh-CN and the
  // English file, which keeps the Chinese names in brackets) or the Traditional one (zh-TW); no text element and no font.
  for (const language of LANGUAGES)
    it(`fengshui-facing-${language} outlined in the light theme, at the density full (${COMPUTED}) is the golden file, byte for byte, twice`, async () => {
      const out = (s: Scene) =>
        sceneToSvg(s, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(language === 'zh-TW' ? 'tc' : 'sc'),
        });
      const build = () => make(p.kua8, { density: 'full', language });
      const a = out(build());
      await expect(a).toMatchFileSnapshot(
        join(GOLDEN, `fengshui-facing-${language}.light.outlined.svg`),
      );
      expect(out(build())).toBe(a);
      const s = build();
      expectClosedSvg(a, `0 0 ${s.width} ${s.height}`, 'fengshui-facing outlined', true);
    });
});
