// The Luo Shu flying-star plate (MM.D slice F-2, docs/handoffs/mm-diagrams-status.md 3.2 and 6.7), pure scene tests. The vectors are the ones
// the repo already holds, recomputed here on the built-in `feng-shui-default` pack and not published values (mm-7-status.md 7.3 and 7.6): the
// fixture FS-2 (a property facing 180 degrees in period 9, the sitting mountain 子), and the annual plate of 2026 (centre star 1, the one
// value a README attests). Phase 1 of the build: what needs a closed list that phase 2 edits is tested in phase 2; this file pins the
// characters that the outlined set still lacks (PENDING).
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { p2Findings } from '../guides/p2.js';
import type { FengShuiPayload } from '../providers/feng-shui.js';
import { stripPhones } from '../redaction/patterns.js';
import {
  FENG_SHUI_ORIENTATIONS,
  FENG_SHUI_PLATE,
  FENG_SHUI_PLATE_TERMS,
  type FengShuiOrientation,
  plateCellRect,
  plateStep,
} from './feng-shui-geometry.js';
import {
  buildFengShuiPlateScene,
  FENG_SHUI_PLATES,
  type FengShuiPlateChoice,
  type FengShuiPlateInput,
  fengShuiCellKey,
  fengShuiCellKeys,
  fengShuiPlateDrawn,
  fengShuiPlateNavigate,
  fengShuiPlateOf,
} from './feng-shui-plate.js';
import { FENG_SHUI_STRINGS_EN, fengShuiWords } from './feng-shui-strings.js';
import {
  EN_REFUSED,
  type FengShuiTestPayloads,
  fengShuiTestPayloads,
  GLOSS,
  GRADE,
  numbersIn,
  PENDING_OUTLINE,
  pendingOutline,
  sceneStrings,
  ZH_REFUSED,
} from './feng-shui-test-payloads.js';
import { createOutliner } from './outlines/index.js';
import {
  type Density,
  type GroupNode,
  type Scene,
  TERM_ID,
  type TextNode,
  walkNodes,
} from './scene.js';
import { sceneToSvg } from './svg.js';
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
/** The pack's drawing order (`stars.yaml` grid): South at the top, left to right. */
const GRID = ['se', 's', 'sw', 'e', 'c', 'w', 'ne', 'n', 'nw'] as const;

let p: FengShuiTestPayloads;
beforeAll(async () => {
  p = await fengShuiTestPayloads();
});

const input = (payload: FengShuiPayload, language: Language = 'en') =>
  fengShuiPlateOf(payload, language) as FengShuiPlateInput;
type Opts = {
  density?: Density;
  orientation?: FengShuiOrientation;
  language?: Language;
  plate?: FengShuiPlateChoice;
  label?: string;
};
const build = (payload: FengShuiPayload, o: Opts = {}): Scene | null => {
  const language = o.language ?? 'en';
  const i = fengShuiPlateOf(payload, language);
  return i
    ? buildFengShuiPlateScene(i, {
        strings: fengShuiWords(language).scene,
        ...(o.density ? { density: o.density } : {}),
        ...(o.orientation ? { orientation: o.orientation } : {}),
        ...(o.plate ? { plate: o.plate } : {}),
        ...(o.label ? { label: o.label } : {}),
      })
    : null;
};
const make = (payload: FengShuiPayload, o: Opts = {}): Scene => {
  const s = build(payload, o);
  if (!s) throw new Error('no scene');
  return s;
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
const svg = (s: Scene, theme: (typeof THEMES)[number] = 'light') =>
  sceneToSvg(s, { mode: 'file', theme });
/** The nine numbers of a plate in the drawing order of the pack. */
const nine = (s: Scene, part: 'base' | 'mountain' | 'water' | 'star') =>
  GRID.map((id) => Number(textOf(s, `${fengShuiCellKey(id)}.${part}`)));
const rectOf = (s: Scene, id: string) =>
  byKey(s, `${fengShuiCellKey(id)}.frame`) as unknown as {
    x: number;
    y: number;
    w: number;
    h: number;
  };

// ---- the payload and the adapter ----------------------------------------------------------------------------------------------

describe('the adapter from the payload', () => {
  it('reads the nine palaces in the drawing order of the pack (se s sw / e c w / ne n nw), each with the compass point of the labels', () => {
    for (const payload of [p.fs2, p.fs2Year, p.kua8]) {
      const i = input(payload);
      expect(i.palaces.map((x) => x.id)).toEqual([...GRID]);
      expect(i.palaces.map((x) => x.compass)).toEqual([
        'SE',
        'S',
        'SW',
        'E',
        'centre',
        'W',
        'NE',
        'N',
        'NW',
      ]);
      expect(fengShuiCellKeys(i)).toEqual(GRID.map((id) => `fengshui.plate.cell.${id}`));
    }
  });

  it(`reads the fixture FS-2 (a property facing 180 degrees in period 9; ${COMPUTED}): the three plates of mm-7-status.md 7.3`, () => {
    const n = input(p.fs2).natal;
    expect(n?.stars.map((r) => r.base)).toEqual([8, 4, 6, 7, 9, 2, 3, 5, 1]);
    expect(n?.stars.map((r) => r.mountain)).toEqual([6, 1, 8, 7, 5, 3, 2, 9, 4]);
    expect(n?.stars.map((r) => r.water)).toEqual([3, 8, 1, 2, 4, 6, 7, 9, 5]);
    expect(n).toMatchObject({
      period: 9,
      mountainFlight: 'reverse',
      waterFlight: 'forward',
      facing: { palace: 's', mountain: 'Wu (午)', degrees: 180 },
      sitting: { palace: 'n', mountain: 'Zi (子)' },
    });
    expect(input(p.fs2).annual).toBeNull();
  });

  it(`reads the annual plate of 2026 (centre star 1; ${COMPUTED}) and, for a date, the monthly one`, () => {
    const a = input(p.fs2Year).annual;
    expect(a?.year).toBe(2026);
    expect(a?.stars.map((r) => r.star)).toEqual([9, 5, 7, 8, 1, 3, 4, 6, 2]);
    expect(a?.star5Palace).toBe('s');
    expect(a?.taiSui).toMatchObject({ palace: 's', branch: 'Wu (午)' });
    expect(a?.killings.map((k) => [k.id, k.name, k.palace])).toEqual([
      ['jie-sha', 'Jie Sha (劫煞)', 'nw'],
      ['zai-sha', 'Zai Sha (灾煞)', 'n'],
      ['sui-sha', 'Sui Sha (岁煞)', 'ne'],
    ]);
    expect(a?.month).toBeNull();
    const m = input(p.fs2Date).annual?.month;
    expect(m?.stars).toHaveLength(9);
    expect([...(m?.stars ?? [])].map((r) => r.star).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('gives Chinese names in zh-CN and zh-TW, and no input for a payload with neither a flying-star block nor an annual one (a person without a property or a typed year)', () => {
    expect(input(p.fs2, 'zh-CN').natal?.facing.mountain).toBe('午');
    expect(input(p.fs2Year, 'zh-TW').annual?.killings[1]?.name).toBe('災煞');
    expect(input(p.fs2Year, 'zh-CN').annual?.killings[1]?.name).toBe('灾煞');
    expect(fengShuiPlateOf(p.kua4)).toBeNull();
    expect(input(p.kua4Plate).natal).not.toBeNull();
  });
});

describe('which plate is drawn (the typed states)', () => {
  it('draws the natal plate by default and the annual or monthly one when the part is in the chart', () => {
    expect(FENG_SHUI_PLATES).toEqual(['natal', 'annual', 'monthly']);
    expect(fengShuiPlateDrawn(input(p.fs2))).toEqual({ plate: 'natal', missing: null });
    expect(fengShuiPlateDrawn(input(p.fs2Year), 'annual')).toEqual({
      plate: 'annual',
      missing: null,
    });
    expect(fengShuiPlateDrawn(input(p.fs2Date), 'monthly')).toEqual({
      plate: 'monthly',
      missing: null,
    });
    expect(make(p.fs2Year, { plate: 'annual' }).title).toBe('Feng Shui, annual stars plate');
    expect(make(p.fs2Date, { plate: 'monthly' }).title).toBe('Feng Shui, monthly stars plate');
    expect(make(p.fs2Date).title).toBe('Feng Shui, Flying Stars plate');
  });

  it('draws the natal plate and says the annual part is not in this chart when no year or date is typed (no default target)', () => {
    const s = make(p.fs2, { plate: 'annual' });
    expect(s.title).toBe('Feng Shui, Flying Stars plate');
    expect(textOf(s, 'fengshui.plate.note.missing')).toBe('The annual plate is not in this chart.');
    expect(s.desc).toContain('The annual plate is not in this chart.');
    expect(nine(s, 'base')).toEqual([8, 4, 6, 7, 9, 2, 3, 5, 1]);
    expect(fengShuiPlateDrawn(input(p.fs2), 'annual')).toEqual({
      plate: 'natal',
      missing: 'annual',
    });
    // the natal plate asked for says nothing of it
    expect(has(make(p.fs2), 'fengshui.plate.note.missing')).toBe(false);
  });

  it('says the monthly plate is not in this chart when only a year is typed (the month needs a date)', () => {
    const s = make(p.fs2Year, { plate: 'monthly' });
    expect(textOf(s, 'fengshui.plate.note.missing')).toBe(
      'The monthly plate is not in this chart.',
    );
    expect(fengShuiPlateDrawn(input(p.fs2Year), 'monthly')).toEqual({
      plate: 'natal',
      missing: 'monthly',
    });
    expect(
      textOf(
        make(p.fs2Year, { plate: 'monthly', language: 'zh-CN' }),
        'fengshui.plate.note.missing',
      ),
    ).toBe('此盘不含流月盘。');
  });

  it('draws nothing when the natal plate is missing too (a person without a property), and refuses what is not nine palaces', () => {
    for (const plate of FENG_SHUI_PLATES) expect(build(p.kua4, { plate })).toBeNull();
    const base = input(p.fs2Year);
    const strings = FENG_SHUI_STRINGS_EN;
    expect(buildFengShuiPlateScene(base, { strings, plate: 'annual' })).not.toBeNull();
    expect(
      buildFengShuiPlateScene(
        { ...base, palaces: base.palaces.slice(1) },
        { strings, plate: 'annual' },
      ),
    ).toBeNull();
    const twice = base.palaces.map((x, i) => (i === 1 ? { ...x, id: 'se' } : x));
    expect(
      buildFengShuiPlateScene({ ...base, palaces: twice }, { strings, plate: 'annual' }),
    ).toBeNull();
    const short = base.annual
      ? { ...base, annual: { ...base.annual, stars: base.annual.stars.slice(1) } }
      : base;
    expect(buildFengShuiPlateScene(short, { strings, plate: 'annual' })).toBeNull();
    const zero = base.annual
      ? {
          ...base,
          annual: {
            ...base.annual,
            stars: base.annual.stars.map((s, i) => (i === 0 ? { ...s, star: 0 } : s)),
          },
        }
      : base;
    expect(buildFengShuiPlateScene(zero, { strings, plate: 'annual' })).toBeNull();
    const nat = input(p.fs2);
    const dup = nat.natal
      ? {
          ...nat,
          natal: {
            ...nat.natal,
            stars: nat.natal.stars.map((r, i) => (i === 1 ? { ...r, palace: 'se' } : r)),
          },
        }
      : nat;
    expect(buildFengShuiPlateScene(dup, { strings })).toBeNull();
    expect(buildFengShuiPlateScene(null as never, { strings })).toBeNull();
  });
});

// ---- the drawing -------------------------------------------------------------------------------------------------------------

describe('the natal plate: nine cells, the base star in the centre, the mountain star at the upper left, the water star at the upper right', () => {
  it('draws the three numbers of each cell by palace id: FS-2 as the status file writes it (computed, not a published value)', () => {
    const s = make(p.fs2);
    expect(nine(s, 'base')).toEqual([8, 4, 6, 7, 9, 2, 3, 5, 1]);
    expect(nine(s, 'mountain')).toEqual([6, 1, 8, 7, 5, 3, 2, 9, 4]);
    expect(nine(s, 'water')).toEqual([3, 8, 1, 2, 4, 6, 7, 9, 5]);
    expect(s.layers.map((l) => l.name)).toEqual([
      'background',
      'grid',
      'signs',
      'stars',
      'degrees',
    ]);
  });

  it('puts the corners where the caption says: mountain at the upper left, water at the upper right, base in the centre, every text inside its cell and none over another', () => {
    for (const o of ORIENTATIONS)
      for (const density of DENSITIES)
        for (const language of LANGUAGES) {
          const s = make(p.fs2, { orientation: o, density, language });
          for (const id of GRID) {
            const r = rectOf(s, id);
            const cell = texts(s).filter(
              (t) =>
                t.key.startsWith(`${fengShuiCellKey(id)}.`) ||
                (t.key.startsWith('fengshui.plate.mark.') &&
                  t.x >= r.x &&
                  t.x <= r.x + r.w &&
                  t.y >= r.y &&
                  t.y <= r.y + r.h),
            );
            const get = (part: string) =>
              textOf(s, `${fengShuiCellKey(id)}.${part}`) &&
              (byKey(s, `${fengShuiCellKey(id)}.${part}`) as TextNode);
            const m = get('mountain') as TextNode;
            const w = get('water') as TextNode;
            const b = get('base') as TextNode;
            expect(m.x, id).toBeLessThan(r.x + r.w / 2);
            expect(w.x, id).toBeGreaterThan(r.x + r.w / 2);
            expect(m.anchor).toBe('start');
            expect(w.anchor).toBe('end');
            expect(b.anchor).toBe('middle');
            expect(b.x).toBeCloseTo(r.x + r.w / 2, 1);
            expect(vedicTextBox(b).y0).toBeGreaterThan(vedicTextBox(m).y1);
            expect(b.size).toBeGreaterThan(m.size);
            for (const t of cell) {
              const box = vedicTextBox(t);
              expect(box.x0, `${o} ${density} ${id} ${t.text}`).toBeGreaterThanOrEqual(r.x);
              expect(box.x1, `${o} ${density} ${id} ${t.text}`).toBeLessThanOrEqual(r.x + r.w);
              expect(box.y0, `${o} ${density} ${id} ${t.text}`).toBeGreaterThanOrEqual(r.y);
              expect(box.y1, `${o} ${density} ${id} ${t.text}`).toBeLessThanOrEqual(r.y + r.h);
            }
            const boxes = cell.map((t) => vedicTextBox(t));
            for (const [i, a] of boxes.entries())
              for (const c of boxes.slice(i + 1)) {
                const apart = a.x1 <= c.x0 || c.x1 <= a.x0 || a.y1 <= c.y0 || c.y1 <= a.y0;
                expect(apart, `${o} ${density} ${id}`).toBe(true);
              }
          }
        }
  });

  it('marks the facing palace by a solid stroke and the sitting palace by a dashed one, in every density; from labelled with a word, at full with the mountain and the degrees', () => {
    for (const density of DENSITIES) {
      const s = make(p.fs2, { density });
      const facing = byKey(s, 'fengshui.plate.mark.facing') as GroupNode;
      const sitting = byKey(s, 'fengshui.plate.mark.sitting') as GroupNode;
      const stroke = (g: GroupNode) =>
        g.children.find((c) => c.type === 'rect') as unknown as {
          dash?: number[];
          width: number;
          x: number;
          y: number;
        };
      expect(stroke(facing).dash).toBeUndefined();
      expect(stroke(sitting).dash).toEqual([7, 4]);
      expect(stroke(facing).width).toBeGreaterThan(stroke(sitting).width);
      const r = rectOf(s, 's');
      expect([stroke(facing).x, stroke(facing).y]).toEqual([r.x + 6, r.y + 6]);
      expect(facing.links).toContain('fengshui.plate.cell.s');
      expect(sitting.links).toContain('fengshui.plate.cell.n');
      const word = (k: string) => (has(s, k) ? textOf(s, k) : null);
      expect(word('fengshui.plate.mark.facing.name')).toBe(
        density === 'glyphs' ? null : density === 'full' ? 'Facing Wu (午) 180.0' : 'Facing',
      );
      expect(word('fengshui.plate.mark.sitting.name')).toBe(
        density === 'glyphs' ? null : density === 'full' ? 'Sitting Zi (子)' : 'Sitting',
      );
    }
  });

  it('says the corner convention in the caption (a drawing choice, no source states it), the period and the flight of the two plates, and which end is at the top', () => {
    const s = make(p.fs2);
    expect(textOf(s, 'fengshui.plate.note.orientation')).toBe('South at the top');
    expect(textOf(s, 'fengshui.plate.note.corners')).toBe(
      'Mountain star upper left, water star upper right, base star in the centre.',
    );
    expect(texts(s).find((t) => t.key === 'fengshui.plate.period.0')?.text).toBe('Period 9');
    expect(texts(s).find((t) => t.key === 'fengshui.plate.flight.0')?.text).toBe(
      'Mountain plate: reverse; Water plate: forward',
    );
    const zh = make(p.fs2, { language: 'zh-CN' });
    expect(texts(zh).map((t) => t.text)).toEqual(
      expect.arrayContaining(['南在上', '左上为山盘星，右上为水盘星，中央为基盘星。', '运 9']),
    );
    expect(texts(zh).find((t) => t.key === 'fengshui.plate.flight.0')?.text).toBe(
      '山盘：逆飞；水盘：顺飞',
    );
    expect(zh.desc).toContain('洛书九宫');
  });

  it('holds no number in the description of the natal plate, and a plain title with the redacted label when there is one', () => {
    expect(numbersIn(make(p.fs2).desc)).toEqual([]);
    expect(make(p.fs2, { label: 'Person 5D6E7A' }).title).toBe(
      'Feng Shui, Flying Stars plate: Person 5D6E7A',
    );
  });
});

describe('the annual and the monthly plate: one number in each cell, plain marks for star 5, Tai Sui and the Three Killings', () => {
  it('draws the annual plate of 2026 as 9 5 7 / 8 1 3 / 4 6 2 (computed, not a published value), one number in each cell and nothing of the natal plate', () => {
    const s = make(p.fs2Year, { plate: 'annual' });
    expect(nine(s, 'star')).toEqual([9, 5, 7, 8, 1, 3, 4, 6, 2]);
    expect(all(s).some((n) => /\.(base|mountain|water)$/.test(n.key))).toBe(false);
    expect(has(s, 'fengshui.plate.mark.facing')).toBe(false);
    expect(textOf(s, 'fengshui.plate.note.annual')).toBe('Annual plate, year 2026');
    expect(numbersIn(s.desc)).toEqual(['5']);
    expect(s.desc).toContain('annual stars plate');
  });

  it('marks star 5, Tai Sui and the three killings as words in the palace they stand in, names and positions only', () => {
    const s = make(p.fs2Year, { plate: 'annual' });
    const inCell = (key: string, id: string) => {
      const t = byKey(s, `${key}.name`) as TextNode;
      const r = rectOf(s, id);
      return t.x >= r.x && t.x <= r.x + r.w && t.y >= r.y && t.y <= r.y + r.h;
    };
    expect(textOf(s, 'fengshui.plate.mark.star5.name')).toBe('Star 5');
    expect(textOf(s, 'fengshui.plate.mark.taisui.name')).toBe('Tai Sui');
    expect(textOf(s, 'fengshui.plate.mark.killing.jie-sha.name')).toBe('Jie Sha (劫煞)');
    expect(inCell('fengshui.plate.mark.star5', 's')).toBe(true);
    expect(inCell('fengshui.plate.mark.taisui', 's')).toBe(true);
    expect(inCell('fengshui.plate.mark.killing.jie-sha', 'nw')).toBe(true);
    expect(inCell('fengshui.plate.mark.killing.zai-sha', 'n')).toBe(true);
    expect(inCell('fengshui.plate.mark.killing.sui-sha', 'ne')).toBe(true);
    // two marks in one cell stand on lines of their own
    const a = byKey(s, 'fengshui.plate.mark.star5.name') as TextNode;
    const b = byKey(s, 'fengshui.plate.mark.taisui.name') as TextNode;
    expect(a.y).not.toBe(b.y);
    expect(a.x).toBe(b.x);
    // at full the branch is named with Tai Sui and with each killing
    const f = make(p.fs2Year, { plate: 'annual', density: 'full' });
    expect(textOf(f, 'fengshui.plate.mark.taisui.name')).toBe('Tai Sui Wu (午)');
    expect(textOf(f, 'fengshui.plate.mark.killing.zai-sha.name')).toBe('Zai Sha (灾煞) Zi (子)');
    // the marks are words at every density: an annual mark has no stroke form
    expect(
      has(
        make(p.fs2Year, { plate: 'annual', density: 'glyphs' }),
        'fengshui.plate.mark.taisui.name',
      ),
    ).toBe(true);
  });

  it('draws the monthly plate of a typed date with the month number and the branch in the caption, one number in each cell and none of the annual marks', () => {
    const s = make(p.fs2Date, { plate: 'monthly' });
    const m = input(p.fs2Date).annual?.month;
    expect(nine(s, 'star')).toEqual(GRID.map((id) => m?.stars.find((r) => r.palace === id)?.star));
    expect(textOf(s, 'fengshui.plate.note.monthly')).toBe(
      `Monthly plate, month number ${m?.index}`,
    );
    expect(texts(s).find((t) => t.key === 'fengshui.plate.note.annual')?.text).toMatch(
      /^Year 2026, branch \w+ \(.\)$/,
    );
    // the marks are the year's: on a plate of the month they would read as a star 5 of the month
    expect(all(s).some((n) => n.key.startsWith('fengshui.plate.mark.'))).toBe(false);
    for (const t of texts(s)) expect(numbersIn(t.text).length).toBeLessThanOrEqual(1);
  });
});

describe('the densities', () => {
  it('glyphs: the numbers and the strokes only; no compass letter in the cells, no period or flight line, the orientation and the corner convention stay (without them the picture cannot be read)', () => {
    const s = make(p.fs2, { density: 'glyphs' });
    expect(s.density).toBe('glyphs');
    expect(all(s).some((n) => n.key.endsWith('.compass'))).toBe(false);
    expect(
      all(s).some(
        (n) =>
          n.key.startsWith('fengshui.plate.period') || n.key.startsWith('fengshui.plate.flight'),
      ),
    ).toBe(false);
    expect(has(s, 'fengshui.plate.note.orientation')).toBe(true);
    expect(has(s, 'fengshui.plate.note.corners')).toBe(true);
  });

  it('labelled (the default): adds the compass letter of each cell, the words of the marks, the period and the flight', () => {
    const s = make(p.fs2);
    expect(s.density).toBe('labelled');
    expect(textOf(s, 'fengshui.plate.cell.se.compass')).toBe('SE');
    expect(textOf(s, 'fengshui.plate.cell.c.compass')).toBe('centre');
    expect(has(s, 'fengshui.plate.period.0')).toBe(true);
  });

  it('full: adds the mountain and the degrees to the facing, the mountain to the sitting', () => {
    const s = make(p.fs2, { density: 'full' });
    expect(textOf(s, 'fengshui.plate.mark.facing.name')).toBe('Facing Wu (午) 180.0');
  });
});

describe('the orientation (decision 7: South at the top by default, North at the top as a choice)', () => {
  it('draws South at the top by default: the first row is se s sw, as the pack draws it; north_up turns it half a turn (nw n ne on top) and the cells keep their own labels', () => {
    const south = make(p.fs2);
    expect(FENG_SHUI_ORIENTATIONS).toEqual([...ORIENTATIONS]);
    const rects = (s: Scene) =>
      GRID.map((id) => {
        const r = rectOf(s, id);
        return [
          (r.x - FENG_SHUI_PLATE.left) / FENG_SHUI_PLATE.cell,
          (r.y - FENG_SHUI_PLATE.top) / FENG_SHUI_PLATE.cell,
        ];
      });
    expect(rects(south)).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
      [2, 1],
      [0, 2],
      [1, 2],
      [2, 2],
    ]);
    const north = make(p.fs2, { orientation: 'north_up' });
    expect(rects(north)).toEqual([
      [2, 2],
      [1, 2],
      [0, 2],
      [2, 1],
      [1, 1],
      [0, 1],
      [2, 0],
      [1, 0],
      [0, 0],
    ]);
    expect(textOf(north, 'fengshui.plate.note.orientation')).toBe('North at the top');
    // a cell keeps its label (and its numbers) wherever it stands
    expect(textOf(north, 'fengshui.plate.cell.nw.compass')).toBe('NW');
    expect(textOf(north, 'fengshui.plate.cell.nw.base')).toBe('1');
    expect(svg(make(p.fs2, { orientation: 'south_up' }))).toBe(svg(south));
    expect(plateCellRect(0, 'south_up')).toEqual({ x: 50, y: 20, w: 180, h: 180 });
    expect(plateCellRect(0, 'north_up')).toEqual({ x: 410, y: 380, w: 180, h: 180 });
  });

  it('moves the cells and nothing else: the same keys and strings, no rotated text, every part of a cell at the same place inside it', () => {
    for (const [payload, plate] of [
      [p.fs2, 'natal'],
      [p.fs2Year, 'annual'],
      [p.fs2Date, 'monthly'],
    ] as const) {
      const a = make(payload, { plate, density: 'full' });
      const b = make(payload, { plate, density: 'full', orientation: 'north_up' });
      expect(all(b).map((n) => n.key)).toEqual(all(a).map((n) => n.key));
      expect(a.id).toBe(b.id);
      const words = (s: Scene) =>
        texts(s)
          .filter((t) => t.key !== 'fengshui.plate.note.orientation')
          .map((t) => [t.key, t.text]);
      expect(words(b)).toEqual(words(a));
      for (const t of [...texts(a), ...texts(b)]) expect(t.rotate).toBeUndefined();
      for (const id of GRID) {
        const ra = rectOf(a, id);
        const rb = rectOf(b, id);
        for (const t of texts(a).filter((x) => x.key.startsWith(`${fengShuiCellKey(id)}.`))) {
          const u = byKey(b, t.key) as TextNode;
          expect(u.x - rb.x).toBeCloseTo(t.x - ra.x, 1);
          expect(u.y - rb.y).toBeCloseTo(t.y - ra.y, 1);
        }
      }
    }
  });
});

describe('neutral tones only, no new layer, role, tone or node type', () => {
  it('uses ink, muted, faint, line, line.strong, paper and face only, in every plate, density and orientation: no hue, no red for the killings, no yellow for star 5', () => {
    for (const [payload, plate] of [
      [p.fs2, 'natal'],
      [p.fs2Year, 'annual'],
      [p.fs2Date, 'monthly'],
      [p.kua8, 'annual'],
    ] as const)
      for (const density of DENSITIES)
        for (const o of ORIENTATIONS) {
          const used = new Set<string>();
          for (const n of all(make(payload, { plate, density, orientation: o }))) {
            if ('tone' in n) used.add(n.tone);
            if ('fill' in n && n.fill) used.add(n.fill);
            if ('halo' in n && n.halo) used.add(n.halo);
          }
          for (const t of used) expect(NEUTRAL, t).toContain(t);
        }
  });

  it('uses the layers of the closed list and the five node types of a plate', () => {
    const s = make(p.fs2Year, { plate: 'annual', density: 'full' });
    expect(s.layers.map((l) => l.name)).toEqual([
      'background',
      'grid',
      'signs',
      'stars',
      'palaces',
    ]);
    expect(new Set(all(s).map((n) => n.type))).toEqual(new Set(['g', 'rect', 'text']));
  });
});

// ---- marks, terms, keys ------------------------------------------------------------------------------------------------------

describe('marks, terms and keys', () => {
  it('has unique keys of the documented shapes, the same in every language and orientation, and the nine cells as the marks in the drawing order', () => {
    for (const [payload, plate] of [
      [p.fs2, 'natal'],
      [p.fs2Date, 'monthly'],
    ] as const) {
      const keys = (s: Scene) => all(s).map((n) => n.key);
      const a = make(payload, { plate, density: 'full' });
      expect(new Set(keys(a)).size).toBe(keys(a).length);
      for (const language of LANGUAGES)
        expect(keys(make(payload, { plate, density: 'full', language }))).toEqual(keys(a));
      for (const k of keys(a))
        expect(k, k).toMatch(
          /^fengshui\.plate\.(cell|mark|period|flight|note|background)(\.[A-Za-z0-9-]+)*$/,
        );
      for (const d of DENSITIES) {
        const cells = all(make(payload, { plate, density: d })).filter(
          (n) => n.type === 'g' && /^fengshui\.plate\.cell\.[a-z]+$/.test(n.key),
        );
        expect(cells.map((n) => n.key)).toEqual(GRID.map((id) => `fengshui.plate.cell.${id}`));
      }
    }
  });

  it('carries the terms of the namespace fengshui: palace on each cell, base-plate, mountain-plate and water-plate on the numbers, facing, sitting, period and flight on the marks', () => {
    const s = make(p.fs2, { density: 'full' });
    const terms = all(s).flatMap((n) => (n.term ? [[n.key, n.term] as const] : []));
    for (const [, t] of terms) {
      expect(t).toMatch(TERM_ID);
      expect(FENG_SHUI_PLATE_TERMS).toContain(t);
    }
    expect(new Set(terms.map(([, t]) => t))).toEqual(
      new Set([
        'fengshui:palace',
        'fengshui:base-plate',
        'fengshui:mountain-plate',
        'fengshui:water-plate',
        'fengshui:facing',
        'fengshui:sitting',
        'fengshui:period',
        'fengshui:flight',
      ]),
    );
    expect(terms.filter(([, t]) => t === 'fengshui:palace').map(([k]) => k)).toEqual(
      fengShuiCellKeys(input(p.fs2)),
    );
    expect(terms.filter(([, t]) => t === 'fengshui:base-plate')).toHaveLength(9);
    const annual = make(p.fs2Year, { plate: 'annual', density: 'full' });
    expect(new Set(all(annual).flatMap((n) => (n.term ? [n.term] : [])))).toEqual(
      new Set([
        'fengshui:palace',
        'fengshui:annual-star',
        'fengshui:star-5',
        'fengshui:tai-sui',
        'fengshui:three-killings',
      ]),
    );
    expect(
      new Set(all(make(p.fs2Date, { plate: 'monthly' })).flatMap((n) => (n.term ? [n.term] : []))),
    ).toContain('fengshui:monthly-plate');
    // the ids of the two kinds are all distinct and in the namespace
    expect(new Set(FENG_SHUI_PLATE_TERMS).size).toBe(FENG_SHUI_PLATE_TERMS.length);
    for (const t of FENG_SHUI_PLATE_TERMS) expect(t.startsWith('fengshui:')).toBe(true);
  });

  it('links a cell with its compass letter, its numbers and its marks, both ways', () => {
    const s = make(p.fs2, { density: 'full' });
    const cell = byKey(s, 'fengshui.plate.cell.s');
    expect(cell.links).toEqual(
      expect.arrayContaining([
        'fengshui.plate.cell.s.compass',
        'fengshui.plate.cell.s.base',
        'fengshui.plate.cell.s.mountain',
        'fengshui.plate.cell.s.water',
        'fengshui.plate.mark.facing',
      ]),
    );
    for (const k of cell.links ?? []) expect(byKey(s, k).links).toContain('fengshui.plate.cell.s');
  });
});

describe('where an arrow key leads', () => {
  it('goes to the next cell as it is drawn and stays at the edge; Home is the first mark and End the last', () => {
    // south_up: the cells are in the drawing order, so index 4 (the centre) has se at its upper left
    expect(plateStep(4, 'Up', 'south_up')).toBe(1);
    expect(plateStep(4, 'Down', 'south_up')).toBe(7);
    expect(plateStep(4, 'Left', 'south_up')).toBe(3);
    expect(plateStep(4, 'Right', 'south_up')).toBe(5);
    expect(plateStep(0, 'Left', 'south_up')).toBe(0);
    expect(plateStep(0, 'Up', 'south_up')).toBe(0);
    // north_up: the cell s (index 1) is at the bottom, so Down stays and Up reaches the centre
    expect(plateStep(1, 'Down', 'north_up')).toBe(1);
    expect(plateStep(1, 'Up', 'north_up')).toBe(4);
    expect(plateStep(0, 'Right', 'north_up')).toBe(0);
    expect(plateStep(0, 'Left', 'north_up')).toBe(1);
    expect(plateStep(3, 'Home', 'north_up')).toBe(0);
    expect(plateStep(3, 'End', 'south_up')).toBe(8);
    expect(plateStep(9, 'Up', 'south_up')).toBe(9);
    // the same as keys, the way the web figure asks
    const palaces = input(p.fs2).palaces;
    const nav = fengShuiPlateNavigate(palaces, 'south_up');
    expect(nav('fengshui.plate.cell.c', 'Up')).toBe('fengshui.plate.cell.s');
    expect(nav('fengshui.plate.cell.c', 'Home')).toBe('fengshui.plate.cell.se');
    expect(nav('fengshui.plate.cell.nw', 'Right')).toBe('fengshui.plate.cell.nw');
    expect(nav('fengshui.plate.mark.facing', 'Up')).toBe('fengshui.plate.mark.facing');
    expect(fengShuiPlateNavigate(palaces, 'north_up')('fengshui.plate.cell.s', 'Up')).toBe(
      'fengshui.plate.cell.c',
    );
    // a key leads to the cell that stands there: the cells' rectangles say so
    for (const o of ORIENTATIONS)
      for (let i = 0; i < 9; i++) {
        const at = plateCellRect(i, o);
        const to = (k: 'Right' | 'Down') => plateCellRect(plateStep(i, k, o), o);
        const r = to('Right');
        const d = to('Down');
        if (plateStep(i, 'Right', o) !== i) expect([r.x, r.y]).toEqual([at.x + 180, at.y]);
        if (plateStep(i, 'Down', o) !== i) expect([d.x, d.y]).toEqual([at.x, at.y + 180]);
      }
  });
});

// ---- words and numbers -------------------------------------------------------------------------------------------------------

const CASES: [FengShuiPayload, FengShuiPlateChoice][] = [];
const everyScene = () =>
  CASES.flatMap(([payload, plate]) =>
    LANGUAGES.flatMap((language) =>
      DENSITIES.flatMap((density) =>
        ORIENTATIONS.map((orientation) => make(payload, { language, density, orientation, plate })),
      ),
    ),
  );
describe('names and numbers only (P2)', () => {
  beforeAll(() => {
    CASES.length = 0;
    CASES.push(
      [p.fs2, 'natal'],
      [p.fs2, 'annual'],
      [p.fs2Year, 'annual'],
      [p.fs2Year, 'monthly'],
      [p.fs2Date, 'monthly'],
      [p.kua8, 'natal'],
      [p.kua8, 'annual'],
    );
  });

  it('holds none of the refused words, no gloss of a name, no grade, in any language, plate, density, orientation, title, description or label', () => {
    for (const s of everyScene())
      for (const t of sceneStrings(s)) {
        expect(t, t).not.toMatch(EN_REFUSED);
        expect(t, t).not.toMatch(ZH_REFUSED);
        expect(t, t).not.toMatch(GLOSS);
        expect(t, t).not.toMatch(GRADE);
      }
    for (const language of LANGUAGES) {
      const flat = (v: unknown): string[] =>
        typeof v === 'string'
          ? [v]
          : v && typeof v === 'object'
            ? Object.values(v).flatMap(flat)
            : [];
      for (const t of flat(fengShuiWords(language))) {
        expect(t, `${language} ${t}`).not.toMatch(EN_REFUSED);
        expect(t, `${language} ${t}`).not.toMatch(ZH_REFUSED);
        expect(t, `${language} ${t}`).not.toMatch(GLOSS);
        expect(p2Findings(t, language), `${language} ${t}`).toEqual([]);
      }
    }
  });

  it('says nothing of what a star, a palace or a period means: the P2 scan of the guides over every string, in the language of each', () => {
    for (const language of LANGUAGES)
      for (const [payload, plate] of CASES)
        for (const t of sceneStrings(make(payload, { language, density: 'full', plate })))
          expect(p2Findings(t, language), `${language}: ${t}`).toEqual([]);
  });

  it('holds no 会 and no 會 in a string (the Chinese lint)', () => {
    for (const language of ['zh-CN', 'zh-TW'] as const)
      for (const s of sceneStrings(make(p.fs2Year, { language, density: 'full', plate: 'annual' })))
        for (const c of ['会', '會']) expect(s.includes(c), `${language} ${s}`).toBe(false);
  });

  it('puts one number in each text node and in the description (a run of digits with separators is read as a telephone number), and nothing that the redactor changes', () => {
    for (const s of everyScene()) {
      expect(numbersIn(s.desc).length, s.desc).toBeLessThanOrEqual(1);
      for (const t of texts(s)) expect(numbersIn(t.text).length, t.text).toBeLessThanOrEqual(1);
      for (const t of sceneStrings(s)) expect(stripPhones(t), t).toBe(t);
    }
  });

  it('writes no time of day anywhere (no clock, no 24-hour time)', () => {
    for (const s of everyScene())
      for (const t of sceneStrings(s)) {
        expect(t, t).not.toMatch(/\d{1,2}:\d{2}/);
        expect(t, t).not.toMatch(/\b(hour|minute|am|pm)\b/i);
      }
  });

  it('names no class of the nine stars and no grouping of the killings: the marks of one kind are drawn alike', () => {
    const s = make(p.fs2Year, { plate: 'annual', density: 'full' });
    const look = (t: TextNode) => [t.tone, t.size, t.weight, t.role, t.anchor];
    const marks = texts(s).filter((t) => t.key.startsWith('fengshui.plate.mark.'));
    expect(marks.length).toBe(5);
    for (const t of marks) expect(look(t)).toEqual(look(marks[0] as TextNode));
  });
});

describe('the characters outside the outlined set', () => {
  it(`are none: every character of both pictures, in three languages and every density, orientation and plate, is inside the Simplified and the Traditional set (PENDING_OUTLINE is empty; ${COMPUTED})`, async () => {
    expect(await pendingOutline()).toEqual(PENDING_OUTLINE);
  });
});

// ---- the files ---------------------------------------------------------------------------------------------------------------

describe('the files are closed SVG, the same bytes twice', () => {
  it('stays inside the closed vocabulary in every theme, plate, density, orientation and language, and is the same bytes twice (no clock, no randomness)', () => {
    for (const theme of THEMES)
      for (const [payload, plate] of [
        [p.fs2, 'natal'],
        [p.kua8, 'annual'],
        [p.kua8, 'monthly'],
      ] as const)
        for (const density of DENSITIES)
          for (const orientation of ORIENTATIONS)
            for (const language of LANGUAGES) {
              const s = make(payload, { plate, density, orientation, language });
              const a = svg(s, theme);
              expectClosedSvg(
                a,
                `0 0 ${s.width} ${s.height}`,
                `${theme} ${plate} ${density} ${orientation} ${language}`,
              );
              expect(svg(make(payload, { plate, density, orientation, language }), theme)).toBe(a);
            }
  });

  it('escapes a hostile label in a file as the other pictures do', () => {
    const a = svg(make(p.fs2, { label: '<script>x</script>' }));
    expect(a).not.toContain('<script');
    expect(a).toContain('&lt;script');
  });
});

// The outlined files (ADR-0074, the default for a saved file): every character is path data from the Simplified set (zh-CN and the English
// file, which keeps the Chinese names in brackets) or the Traditional one (zh-TW); no text element and no font.
describe('outlined golden files, in three languages (MM.D core phase 2)', () => {
  for (const language of LANGUAGES)
    it(`fengshui-plate-${language} outlined in the light theme (${COMPUTED}: the annual plate of 2026 with the Tai Sui branch and the Three Killings by name, the mountain names of the facing and the sitting) is the golden file, byte for byte, twice`, async () => {
      const out = (s: Scene) =>
        sceneToSvg(s, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(language === 'zh-TW' ? 'tc' : 'sc'),
        });
      const make1 = () => make(p.fs2Year, { plate: 'annual', density: 'full', language });
      const svg1 = out(make1());
      await expect(svg1).toMatchFileSnapshot(
        join(GOLDEN, `fengshui-plate-${language}.light.outlined.svg`),
      );
      expect(out(make1())).toBe(svg1);
      const s = make1();
      expectClosedSvg(svg1, `0 0 ${s.width} ${s.height}`, 'fengshui-plate outlined', true);
    });
});

describe('golden files (the repo vectors, computed on the built-in pack)', () => {
  const cases: [
    name: string,
    made: string,
    themes: readonly (typeof THEMES)[number][],
    make: () => Scene,
  ][] = [
    [
      'fengshui-plate',
      `FS-2, a property facing 180 degrees in period 9, ${COMPUTED}`,
      THEMES,
      () => make(p.fs2),
    ],
    [
      'fengshui-plate-glyphs',
      `FS-2, ${COMPUTED}`,
      ['light'],
      () => make(p.fs2, { density: 'glyphs' }),
    ],
    [
      'fengshui-plate-north-up-full',
      `FS-2, ${COMPUTED}`,
      ['light'],
      () => make(p.fs2, { density: 'full', orientation: 'north_up' }),
    ],
    [
      'fengshui-plate-annual',
      `the annual plate of 2026 with a typed date, ${COMPUTED}`,
      ['light'],
      () => make(p.kua8, { plate: 'annual' }),
    ],
    [
      'fengshui-plate-annual-full-north-up',
      `the annual plate of 2026, ${COMPUTED}`,
      ['light'],
      () => make(p.fs2Year, { plate: 'annual', density: 'full', orientation: 'north_up' }),
    ],
    [
      'fengshui-plate-monthly',
      `the monthly plate of 2026-03-05, ${COMPUTED}`,
      ['light'],
      () => make(p.kua8, { plate: 'monthly' }),
    ],
    [
      'fengshui-plate-annual-missing',
      `FS-2 asked for the annual plate with no target typed, ${COMPUTED}`,
      ['light'],
      () => make(p.fs2, { plate: 'annual' }),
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
});
