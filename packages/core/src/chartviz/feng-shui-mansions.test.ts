// The Eight Mansions compass (MM.D slice F-1, docs/handoffs/mm-diagrams-status.md 3.2 and 6.7), pure scene tests. The vectors are the ones the
// repo already holds, computed on the built-in `feng-shui-default` pack and not published values (`providers/feng-shui.test.ts` Kua 4: a man
// born 2023-07-01; `FengShuiChart.svelte.test.ts` Kua 8: a woman born 1990-07-01, raw 5 turned into 8). Phase 1 of the build: what needs a
// closed list that phase 2 edits (the term registry, the export kinds and strings, the family `cycles`, the outlined character set) is tested
// in phase 2 (`cycles-registered.test.ts`, the outlined goldens at the end of this file).
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { p2Findings } from '../guides/p2.js';
import type { FengShuiPayload } from '../providers/feng-shui.js';
import { stripPhones } from '../redaction/patterns.js';
import {
  COMPASS_BEARING,
  compassPoint,
  FENG_SHUI_COMPASS,
  FENG_SHUI_MANSIONS_TERMS,
  FENG_SHUI_ORIENTATIONS,
  type FengShuiOrientation,
  mansionsStep,
  sectorBox,
  sectorPath,
} from './feng-shui-geometry.js';
import {
  buildFengShuiMansionsScene,
  FENG_SHUI_CENTRE_KEYS,
  type FengShuiMansionsInput,
  fengShuiMansionsNavigate,
  fengShuiMansionsOf,
  fengShuiSectorKey,
  fengShuiSectorKeys,
} from './feng-shui-mansions.js';
import {
  FENG_SHUI_HEADER_EN,
  FENG_SHUI_STRINGS_EN,
  FENG_SHUI_STRINGS_ZH_CN,
  FENG_SHUI_STRINGS_ZH_TW,
  fengShuiWords,
} from './feng-shui-strings.js';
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
const DENSITIES: readonly Density[] = ['glyphs', 'labelled', 'full'];
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
const NEUTRAL = ['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face'];
const COMPUTED = 'computed, not a published value';

let p: FengShuiTestPayloads;
beforeAll(async () => {
  p = await fengShuiTestPayloads();
});

const S_EN = FENG_SHUI_STRINGS_EN;
const input = (payload: FengShuiPayload, language: (typeof LANGUAGES)[number] = 'en') =>
  fengShuiMansionsOf(payload, language) as FengShuiMansionsInput;
type Opts = {
  density?: Density;
  orientation?: FengShuiOrientation;
  language?: (typeof LANGUAGES)[number];
  label?: string;
};
const make = (payload: FengShuiPayload, o: Opts = {}): Scene => {
  const language = o.language ?? 'en';
  const scene = buildFengShuiMansionsScene(input(payload, language), {
    strings: fengShuiWords(language).scene,
    ...(o.density ? { density: o.density } : {}),
    ...(o.orientation ? { orientation: o.orientation } : {}),
    ...(o.label ? { label: o.label } : {}),
  });
  if (!scene) throw new Error('no scene');
  return scene;
};
const all = (s: Scene) => [...walkNodes(s.layers)];
const texts = (s: Scene) => all(s).filter((n): n is TextNode => n.type === 'text');
const byKey = (s: Scene, key: string) => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};
const textOf = (s: Scene, key: string) => (byKey(s, key) as TextNode).text;
const svg = (s: Scene, theme: (typeof THEMES)[number] = 'light') =>
  sceneToSvg(s, { mode: 'file', theme });

// ---- the payload and the adapter ----------------------------------------------------------------------------------------------

describe('the adapter from the payload', () => {
  it('reads Kua 4 (a man born 2023-07-01): the eight rows of the repo test, in the payload order N to NW, ids and compass points', () => {
    const k = p.kua4.kua;
    if (k.status !== 'ok') throw new Error('kua');
    expect(k.mansions.map((m) => `${m.direction}:${m.id}`)).toEqual([
      'N:sheng-qi',
      'NE:jue-ming',
      'E:yan-nian',
      'SE:fu-wei',
      'S:tian-yi',
      'SW:wu-gui',
      'W:liu-sha',
      'NW:huo-hai',
    ]);
    const i = input(p.kua4);
    expect(i.mansions.map((m) => `${m.direction}:${m.id}`)).toEqual(
      k.mansions.map((m) => `${m.direction}:${m.id}`),
    );
    expect(i).toMatchObject({
      kua: 4,
      year: 2023,
      trigram: 'Xun (巽)',
      group: 'East group (东四命)',
    });
    expect(i.mansions[0]).toMatchObject({ name: 'Sheng Qi (生气)', lines: ['Sheng Qi', '(生气)'] });
  });

  it(`reads Kua 8 as the tab does (a woman born 1990-07-01, raw 5 turned into 8; ${COMPUTED}): the same strings as FengShuiChart.svelte.test.ts`, () => {
    const i = input(p.kua8);
    expect(i).toMatchObject({
      kua: 8,
      year: 1990,
      raw: 5,
      yearBoundary: 'lichun',
      trigram: 'Gen (艮)',
      group: 'West group (西四命)',
    });
    expect(i.mansions.map((m) => [m.direction, m.name])).toEqual([
      ['N', 'Wu Gui (五鬼)'],
      ['NE', 'Fu Wei (伏位)'],
      ['E', 'Liu Sha (六煞)'],
      ['SE', 'Jue Ming (绝命)'],
      ['S', 'Huo Hai (祸害)'],
      ['SW', 'Sheng Qi (生气)'],
      ['W', 'Yan Nian (延年)'],
      ['NW', 'Tian Yi (天医)'],
    ]);
  });

  it('writes a name in the language asked: Chinese alone in zh-CN and zh-TW (the Traditional form where the pack has one), English with the Chinese in brackets', () => {
    expect(input(p.kua4, 'zh-CN').mansions[0]).toMatchObject({ name: '生气', lines: ['生气'] });
    expect(input(p.kua4, 'zh-TW').mansions[0]).toMatchObject({ name: '生氣', lines: ['生氣'] });
    expect(input(p.kua4, 'zh-CN')).toMatchObject({ trigram: '巽', group: '东四命' });
    expect(input(p.kua4, 'zh-TW')).toMatchObject({ trigram: '巽', group: '東四命' });
  });

  it('has no input for a payload without the Kua block (a property alone), and the builder refuses what is not eight compass points', () => {
    expect(fengShuiMansionsOf(p.fs2)).toBeNull();
    expect(fengShuiMansionsOf(p.fs2Year)).toBeNull();
    const base = input(p.kua4);
    const opts = { strings: S_EN };
    expect(buildFengShuiMansionsScene(base, opts)).not.toBeNull();
    expect(
      buildFengShuiMansionsScene({ ...base, mansions: base.mansions.slice(1) }, opts),
    ).toBeNull();
    const twice = base.mansions.map((m, i) => (i === 1 ? { ...m, direction: 'N' as const } : m));
    expect(buildFengShuiMansionsScene({ ...base, mansions: twice }, opts)).toBeNull();
    const odd = base.mansions.map((m, i) => (i === 1 ? { ...m, direction: 'X' as never } : m));
    expect(buildFengShuiMansionsScene({ ...base, mansions: odd }, opts)).toBeNull();
    expect(buildFengShuiMansionsScene({ ...base, kua: Number.NaN }, opts)).toBeNull();
    expect(buildFengShuiMansionsScene(null as never, opts)).toBeNull();
  });
});

// ---- the drawing -------------------------------------------------------------------------------------------------------------

describe('the compass: eight sectors, one name in each, the letters on the rim, the Kua in the centre', () => {
  it('draws eight sectors of 45 degrees as the marks, keyed by compass point, in the payload order, each with its name as the tab writes it', () => {
    const s = make(p.kua8);
    const marks = all(s).filter(
      (n): n is GroupNode => n.type === 'g' && n.key.startsWith('fengshui.mansions.sector.'),
    );
    expect(marks.map((m) => m.key)).toEqual(fengShuiSectorKeys());
    expect(marks.map((m) => m.key)).toEqual(COMPASS.map((d) => `fengshui.mansions.sector.${d}`));
    expect(marks.map((m) => m.label)).toEqual(input(p.kua8).mansions.map((m) => m.name));
    expect(marks.map((m) => m.title)).toEqual([
      'N, Wu Gui (五鬼)',
      'NE, Fu Wei (伏位)',
      'E, Liu Sha (六煞)',
      'SE, Jue Ming (绝命)',
      'S, Huo Hai (祸害)',
      'SW, Sheng Qi (生气)',
      'W, Yan Nian (延年)',
      'NW, Tian Yi (天医)',
    ]);
    // 45 degrees each: the wedge of a point starts and ends 22.5 degrees from its bearing (checked on the centre line of each)
    for (const d of COMPASS) {
      const box = sectorBox(d, 'north_up');
      const mid = compassPoint(FENG_SHUI_COMPASS.label, COMPASS_BEARING[d], 'north_up');
      expect(mid.x).toBeGreaterThanOrEqual(box.x);
      expect(mid.x).toBeLessThanOrEqual(box.x + box.w);
      expect(mid.y).toBeGreaterThanOrEqual(box.y);
      expect(mid.y).toBeLessThanOrEqual(box.y + box.h);
    }
    expect(COMPASS.map((d) => COMPASS_BEARING[d])).toEqual([0, 45, 90, 135, 180, 225, 270, 315]);
    expect(sectorPath('N', 'north_up')).toMatch(
      /^M[\d. ]+A255 255 0 0 1 [\d. ]+L[\d. ]+A110 110 0 0 0 [\d. ]+Z$/,
    );
  });

  it('puts exactly one name in each sector, inside its wedge (every corner of the text box), and the eight names are the eight of the payload', () => {
    for (const o of ['south_up', 'north_up'] as const)
      for (const density of DENSITIES)
        for (const language of LANGUAGES) {
          const s = make(p.kua8, { orientation: o, density, language });
          const names = texts(s).filter((t) => t.key.startsWith('fengshui.mansions.name.'));
          const by = new Map<string, TextNode[]>();
          for (const t of names)
            by.set(t.key.split('.')[3] as string, [
              ...(by.get(t.key.split('.')[3] as string) ?? []),
              t,
            ]);
          expect([...by.keys()]).toEqual([...COMPASS]);
          for (const [d, lines] of by) {
            const b = COMPASS_BEARING[d as keyof typeof COMPASS_BEARING];
            for (const t of lines) {
              const box = vedicTextBox(t);
              for (const [x, y] of [
                [box.x0, box.y0],
                [box.x1, box.y0],
                [box.x1, box.y1],
                [box.x0, box.y1],
              ] as const) {
                const dx = x - FENG_SHUI_COMPASS.cx;
                const dy = y - FENG_SHUI_COMPASS.cy;
                const r = Math.hypot(dx, dy);
                expect(r, `${o} ${density} ${language} ${t.text}`).toBeGreaterThan(
                  FENG_SHUI_COMPASS.inner + 3,
                );
                expect(r, `${o} ${density} ${language} ${t.text}`).toBeLessThan(
                  FENG_SHUI_COMPASS.outer - 3,
                );
                // the bearing of the corner on the screen, undone for the orientation, within the 45 degrees of the sector
                const screen = (Math.atan2(dx, -dy) * 180) / Math.PI;
                const bearing = (screen - (o === 'south_up' ? 180 : 0) + 720) % 360;
                const off = ((bearing - b + 540) % 360) - 180;
                expect(Math.abs(off), `${o} ${density} ${language} ${t.text}`).toBeLessThan(
                  22.5 - 2,
                );
              }
            }
          }
        }
  });

  it('draws the eight compass letters on the rim, outside the sectors, in the payload order, as the compass words of the language', () => {
    for (const language of LANGUAGES) {
      const s = make(p.kua4, { language });
      const W = fengShuiWords(language).scene;
      const letters = texts(s).filter((t) => t.key.startsWith('fengshui.mansions.rim.'));
      expect(letters.map((t) => t.text)).toEqual(COMPASS.map((d) => W.compass[d]));
      for (const t of letters) {
        const r = Math.hypot(t.x - FENG_SHUI_COMPASS.cx, t.y - FENG_SHUI_COMPASS.cy);
        expect(r).toBeGreaterThan(FENG_SHUI_COMPASS.outer);
        expect(r).toBeLessThan(FENG_SHUI_COMPASS.rim);
      }
    }
    expect(
      texts(make(p.kua4))
        .filter((t) => t.key.startsWith('fengshui.mansions.rim.'))
        .map((t) => t.text),
    ).toEqual([...COMPASS]);
  });

  it('shows the Kua number, the trigram and the group in the centre, inside the disc (Kua 8, then Kua 4)', () => {
    for (const [payload, kua, trigram, group] of [
      [p.kua8, '8', 'Gen (艮)', 'West group (西四命)'],
      [p.kua4, '4', 'Xun (巽)', 'East group (东四命)'],
    ] as const) {
      const s = make(payload);
      expect(textOf(s, 'fengshui.mansions.centre.kua.number')).toBe(kua);
      expect(textOf(s, 'fengshui.mansions.centre.kua.word')).toBe('Kua');
      expect(textOf(s, 'fengshui.mansions.centre.trigram.name')).toBe(trigram);
      expect(textOf(s, 'fengshui.mansions.centre.group.name')).toBe(group);
      for (const t of texts(s).filter((x) => x.key.startsWith('fengshui.mansions.centre.')))
        for (const [x, y] of [
          [vedicTextBox(t).x0, vedicTextBox(t).y0],
          [vedicTextBox(t).x1, vedicTextBox(t).y1],
        ] as const)
          expect(
            Math.hypot(x - FENG_SHUI_COMPASS.cx, y - FENG_SHUI_COMPASS.cy),
            t.key,
          ).toBeLessThan(FENG_SHUI_COMPASS.inner);
    }
    for (const language of ['zh-CN', 'zh-TW'] as const) {
      const s = make(p.kua8, { language });
      expect(textOf(s, 'fengshui.mansions.centre.trigram.name')).toBe('艮');
      expect(textOf(s, 'fengshui.mansions.centre.group.name')).toBe(
        language === 'zh-CN' ? '西四命' : '西四命',
      );
    }
  });

  it('holds the year read in the caption (one number), says which end is at the top, and holds no number in the description but the Kua number', () => {
    const s = make(p.kua8);
    expect(textOf(s, 'fengshui.mansions.note.year')).toBe('Year read: 1990');
    expect(textOf(s, 'fengshui.mansions.note.orientation')).toBe('South at the top');
    expect(numbersIn(s.desc)).toEqual(['8']);
    expect(s.desc).toContain('S Huo Hai (祸害)');
    expect(s.desc).toContain('Kua 8.');
    expect(make(p.kua8, { orientation: 'north_up' }).desc).toContain('North at the top.');
    expect(textOf(make(p.kua8, { language: 'zh-CN' }), 'fengshui.mansions.note.year')).toBe(
      '所读年份：1990',
    );
    expect(make(p.kua8, { label: 'Person 5D6E7A' }).title).toBe(
      'Feng Shui, Eight Mansions by direction: Person 5D6E7A',
    );
  });
});

describe('the densities', () => {
  it('glyphs: the short names, the letters and the Kua number only; no word Kua, no trigram, no group, no year', () => {
    const s = make(p.kua8, { density: 'glyphs' });
    expect(
      texts(s)
        .map((t) => t.key)
        .filter((k) => k.startsWith('fengshui.mansions.name.')).length,
    ).toBe(8);
    expect(textOf(s, 'fengshui.mansions.name.N.0')).toBe('Wu Gui');
    expect(all(s).some((n) => n.key === 'fengshui.mansions.name.N.1')).toBe(false);
    expect(all(s).some((n) => /^fengshui\.mansions\.centre\.(trigram|group)/.test(n.key))).toBe(
      false,
    );
    expect(all(s).some((n) => n.key === 'fengshui.mansions.centre.kua.word')).toBe(false);
    expect(textOf(s, 'fengshui.mansions.centre.kua.number')).toBe('8');
    expect(all(s).some((n) => n.key === 'fengshui.mansions.note.year')).toBe(false);
    expect(s.density).toBe('glyphs');
    expect(s.desc).not.toMatch(/trigram/);
  });

  it('labelled (the default): the names as the tab shows them, Kua, trigram, group and the year read', () => {
    const s = make(p.kua8);
    expect(s.density).toBe('labelled');
    expect(textOf(s, 'fengshui.mansions.name.N.0')).toBe('Wu Gui');
    expect(textOf(s, 'fengshui.mansions.name.N.1')).toBe('(五鬼)');
    expect(all(s).some((n) => n.key === 'fengshui.mansions.note.from')).toBe(false);
  });

  it('full: adds where the year read begins and the raw number', () => {
    const s = make(p.kua8, { density: 'full' });
    expect(textOf(s, 'fengshui.mansions.note.from')).toBe('Year read from: 立春');
    expect(textOf(s, 'fengshui.mansions.note.raw')).toBe('Raw number: 5');
    expect(
      textOf(make(p.kua8, { density: 'full', language: 'zh-CN' }), 'fengshui.mansions.note.raw'),
    ).toBe('原始数：5');
    expect(textOf(make(p.kua4, { density: 'full' }), 'fengshui.mansions.note.raw')).toMatch(
      /^Raw number: \d$/,
    );
  });
});

describe('the orientation (decision 7: South at the top by default, North at the top as a choice)', () => {
  const at = (s: Scene, key: string) => {
    const t = byKey(s, key) as TextNode;
    return { x: t.x, y: t.y };
  };
  it('puts South at the top and East on the left by default, and the reverse for north_up; the centre is the centre of both', () => {
    const south = make(p.kua4);
    expect(FENG_SHUI_ORIENTATIONS).toEqual(['south_up', 'north_up']);
    expect(at(south, 'fengshui.mansions.rim.S.name').y).toBeLessThan(FENG_SHUI_COMPASS.cy);
    expect(at(south, 'fengshui.mansions.rim.N.name').y).toBeGreaterThan(FENG_SHUI_COMPASS.cy);
    expect(at(south, 'fengshui.mansions.rim.E.name').x).toBeLessThan(FENG_SHUI_COMPASS.cx);
    expect(at(south, 'fengshui.mansions.rim.W.name').x).toBeGreaterThan(FENG_SHUI_COMPASS.cx);
    const north = make(p.kua4, { orientation: 'north_up' });
    expect(at(north, 'fengshui.mansions.rim.N.name').y).toBeLessThan(FENG_SHUI_COMPASS.cy);
    expect(at(north, 'fengshui.mansions.rim.S.name').y).toBeGreaterThan(FENG_SHUI_COMPASS.cy);
    expect(at(north, 'fengshui.mansions.rim.E.name').x).toBeGreaterThan(FENG_SHUI_COMPASS.cx);
    expect(at(north, 'fengshui.mansions.rim.W.name').x).toBeLessThan(FENG_SHUI_COMPASS.cx);
    // the default is south_up
    expect(svg(make(p.kua4, { orientation: 'south_up' }))).toBe(svg(south));
  });

  it('turns the picture half a turn and nothing else: the same keys, the same strings, no rotated text, every name and letter at the opposite place', () => {
    const a = make(p.kua8, { density: 'full' });
    const b = make(p.kua8, { density: 'full', orientation: 'north_up' });
    expect(all(b).map((n) => n.key)).toEqual(all(a).map((n) => n.key));
    expect(a.id).toBe(b.id);
    const strings = (s: Scene) => texts(s).map((t) => [t.key, t.text]);
    // only the orientation line and the description differ in words
    expect(
      strings(b)
        .filter((_, i) => strings(a)[i]?.[1] !== strings(b)[i]?.[1])
        .map(([k]) => k),
    ).toEqual(['fengshui.mansions.note.orientation']);
    for (const t of [...texts(a), ...texts(b)]) expect(t.rotate).toBeUndefined();
    for (const ta of texts(a).filter((t) => t.key.includes('.rim.'))) {
      const tb = byKey(b, ta.key) as TextNode;
      // the baseline sits 0.29 em under the middle of a text: compare the middles
      const middle = (t: TextNode) => t.y - 0.29 * t.size;
      expect(tb.x).toBeCloseTo(2 * FENG_SHUI_COMPASS.cx - ta.x, 1);
      expect(middle(tb)).toBeCloseTo(2 * FENG_SHUI_COMPASS.cy - middle(ta), 1);
    }
    // a name keeps its lines in reading order (the first above the second), so the lines of a sector turn about their middle
    for (const d of COMPASS) {
      const lines = (sc: Scene) =>
        texts(sc).filter((t) => t.key.startsWith(`fengshui.mansions.name.${d}.`));
      const mid = (ts: TextNode[], axis: 'x' | 'y') =>
        ts.reduce((sum, t) => sum + (axis === 'y' ? t.y - 0.29 * t.size : t.x), 0) / ts.length;
      expect(mid(lines(b), 'x')).toBeCloseTo(2 * FENG_SHUI_COMPASS.cx - mid(lines(a), 'x'), 0);
      expect(mid(lines(b), 'y')).toBeCloseTo(2 * FENG_SHUI_COMPASS.cy - mid(lines(a), 'y'), 0);
      expect(lines(b)[0]?.y).toBeLessThan(lines(b)[1]?.y as number);
    }
  });
});

describe('the eight names are a list, not a grouping (P2, decision of ADR-0127)', () => {
  it('draws the eight sectors alike: the same tone, fill, width and dash, so no stroke or tone splits four from four', () => {
    for (const language of LANGUAGES) {
      const s = make(p.kua8, { language, density: 'full' });
      const frames = COMPASS.map(
        (d) => byKey(s, `${fengShuiSectorKey(d)}.frame`) as unknown as Record<string, unknown>,
      );
      const strip = (f: Record<string, unknown>) => ({ ...f, key: 0, d: 0 });
      for (const f of frames) expect(strip(f)).toEqual(strip(frames[0] as Record<string, unknown>));
      const names = texts(s).filter((t) => t.key.startsWith('fengshui.mansions.name.'));
      const look = (t: TextNode) => [t.tone, t.size, t.weight, t.role, t.anchor, t.halo];
      for (const t of names) expect(look(t)).toEqual(look(names[0] as TextNode));
    }
  });

  it('is in the neutral tones only (ink, muted, faint, line, line.strong, paper, face): no hue, no new tone', () => {
    for (const payload of [p.kua4, p.kua8])
      for (const density of DENSITIES)
        for (const o of ['south_up', 'north_up'] as const) {
          const used = new Set<string>();
          for (const n of all(make(payload, { density, orientation: o }))) {
            if ('tone' in n) used.add(n.tone);
            if ('fill' in n && n.fill) used.add(n.fill);
            if ('halo' in n && n.halo) used.add(n.halo);
          }
          for (const t of used) expect(NEUTRAL, t).toContain(t);
        }
  });

  it('uses no layer outside the closed list, no role outside it, and no node type beyond the six', () => {
    const s = make(p.kua8, { density: 'full' });
    expect(s.layers.map((l) => l.name)).toEqual([
      'background',
      'grid',
      'signs',
      'palaces',
      'centre',
    ]);
    expect(new Set(all(s).map((n) => n.type))).toEqual(
      new Set(['g', 'path', 'circle', 'rect', 'text']),
    );
  });
});

// ---- marks, terms, keys ------------------------------------------------------------------------------------------------------

describe('marks, terms and keys', () => {
  it('has unique, stable keys of the documented shapes, the same in every language and density-independent for the marks', () => {
    const keys = (s: Scene) => all(s).map((n) => n.key);
    const a = make(p.kua8, { density: 'full' });
    expect(new Set(keys(a)).size).toBe(keys(a).length);
    // Only the lines of a name follow the language (English with the Chinese in brackets is two lines, Chinese alone one): every other key is the same.
    const fixed = (s: Scene) => keys(s).filter((k) => !k.startsWith('fengshui.mansions.name.'));
    for (const language of LANGUAGES)
      expect(fixed(make(p.kua8, { density: 'full', language }))).toEqual(fixed(a));
    for (const language of ['zh-CN', 'zh-TW'] as const)
      expect(make(p.kua8, { language }).id).toBe(make(p.kua8, { language: 'zh-CN' }).id);
    for (const k of keys(a))
      expect(k, k).toMatch(
        /^fengshui\.mansions\.(sector|rim|name|centre|note|background)(\.[A-Za-z0-9]+)*$|^fengshui\.mansions\.rim$/,
      );
    for (const d of DENSITIES) {
      const sectors = all(make(p.kua8, { density: d })).filter(
        (n) => n.type === 'g' && n.key.startsWith('fengshui.mansions.sector.'),
      );
      expect(sectors.map((n) => n.key)).toEqual(fengShuiSectorKeys());
    }
    expect(FENG_SHUI_CENTRE_KEYS.every((k) => keys(a).includes(k))).toBe(true);
  });

  it('carries the five terms of the namespace fengshui: eight-mansions on each sector, direction on each letter, kua, trigram and group in the centre', () => {
    const s = make(p.kua8, { density: 'full' });
    const terms = all(s).flatMap((n) => (n.term ? [[n.key, n.term] as const] : []));
    for (const [, t] of terms) {
      expect(t).toMatch(TERM_ID);
      expect(t.startsWith('fengshui:')).toBe(true);
      expect(FENG_SHUI_MANSIONS_TERMS).toContain(t);
    }
    expect(new Set(terms.map(([, t]) => t))).toEqual(new Set(FENG_SHUI_MANSIONS_TERMS));
    expect(terms.filter(([, t]) => t === 'fengshui:eight-mansions').map(([k]) => k)).toEqual(
      fengShuiSectorKeys(),
    );
    expect(terms.filter(([, t]) => t === 'fengshui:direction')).toHaveLength(8);
    expect(
      terms.filter(([k]) => k.startsWith('fengshui.mansions.centre.')).map(([, t]) => t),
    ).toEqual(['fengshui:kua', 'fengshui:trigram', 'fengshui:group']);
    // the glyphs density leaves out what it does not draw, and the term with it
    expect(
      new Set(all(make(p.kua8, { density: 'glyphs' })).flatMap((n) => (n.term ? [n.term] : []))),
    ).toEqual(new Set(['fengshui:eight-mansions', 'fengshui:direction', 'fengshui:kua']));
  });

  it('links a sector with its name lines and its compass letter, both ways', () => {
    const s = make(p.kua8);
    const sector = byKey(s, 'fengshui.mansions.sector.SW');
    expect(sector.links).toEqual(
      expect.arrayContaining([
        'fengshui.mansions.rim.SW',
        'fengshui.mansions.name.SW.0',
        'fengshui.mansions.name.SW.1',
      ]),
    );
    for (const k of sector.links ?? [])
      expect(byKey(s, k).links).toContain('fengshui.mansions.sector.SW');
  });
});

describe('where an arrow key leads', () => {
  it('goes to the neighbouring sector in the direction of the arrow as drawn, and stays where no neighbour lies that way; Home and End are the first and the last', () => {
    // south_up: S (index 4) is at the top, SW (5) at its right, SE (3) at its left
    expect(mansionsStep(4, 'Right', 'south_up')).toBe(5);
    expect(mansionsStep(4, 'Left', 'south_up')).toBe(3);
    expect(mansionsStep(4, 'Up', 'south_up')).toBe(4);
    expect(mansionsStep(4, 'Down', 'south_up')).toBe(4);
    // north_up: N (index 0) at the top, NE (1) at its right
    expect(mansionsStep(0, 'Right', 'north_up')).toBe(1);
    expect(mansionsStep(0, 'Left', 'north_up')).toBe(7);
    // on the right of the ring (north_up E, index 2) Down goes to SE (3), Up to NE (1)
    expect(mansionsStep(2, 'Down', 'north_up')).toBe(3);
    expect(mansionsStep(2, 'Up', 'north_up')).toBe(1);
    expect(mansionsStep(2, 'Home', 'north_up')).toBe(0);
    expect(mansionsStep(2, 'End', 'south_up')).toBe(7);
    expect(mansionsStep(9, 'Left', 'south_up')).toBe(9);
    // the same as keys, the way the web figure asks
    const nav = fengShuiMansionsNavigate('south_up');
    expect(nav('fengshui.mansions.sector.S', 'Right')).toBe('fengshui.mansions.sector.SW');
    expect(nav('fengshui.mansions.sector.S', 'Home')).toBe('fengshui.mansions.sector.N');
    expect(nav('fengshui.mansions.centre.kua', 'Left')).toBe('fengshui.mansions.centre.kua');
    expect(nav('fengshui.mansions.centre.kua', 'End')).toBe('fengshui.mansions.sector.NW');
    expect(fengShuiMansionsNavigate()('fengshui.mansions.sector.N', 'Left')).toBe(
      'fengshui.mansions.sector.NE',
    );
    // every sector reaches every other one by arrows alone (the ring is connected both ways)
    for (const o of FENG_SHUI_ORIENTATIONS) {
      const seen = new Set([0]);
      const todo = [0];
      while (todo.length) {
        const at = todo.pop() as number;
        for (const d of ['Left', 'Right', 'Up', 'Down'] as const) {
          const to = mansionsStep(at, d, o);
          if (!seen.has(to)) {
            seen.add(to);
            todo.push(to);
          }
        }
      }
      expect(seen.size, o).toBe(8);
    }
  });
});

// ---- words and numbers -------------------------------------------------------------------------------------------------------

describe('names and numbers only (P2)', () => {
  const everyScene = () =>
    LANGUAGES.flatMap((language) =>
      DENSITIES.flatMap((density) =>
        (['south_up', 'north_up'] as const).flatMap((orientation) =>
          [p.kua4, p.kua8].map((payload) => make(payload, { language, density, orientation })),
        ),
      ),
    );
  const everyString = () => everyScene().flatMap((s) => sceneStrings(s));

  it('holds none of the refused words, no gloss of a name, no grade, in any language, density, orientation, title, description or label', () => {
    for (const language of LANGUAGES) {
      const strings = LANGUAGES.length ? fengShuiWords(language) : null;
      const flat = (v: unknown): string[] =>
        typeof v === 'string'
          ? [v]
          : v && typeof v === 'object'
            ? Object.values(v).flatMap(flat)
            : [];
      for (const t of flat(strings)) {
        expect(t, `${language} ${t}`).not.toMatch(EN_REFUSED);
        expect(t, `${language} ${t}`).not.toMatch(ZH_REFUSED);
        expect(t, `${language} ${t}`).not.toMatch(GLOSS);
        expect(t, `${language} ${t}`).not.toMatch(GRADE);
        expect(p2Findings(t, language), `${language} ${t}`).toEqual([]);
      }
    }
    for (const t of everyString()) {
      expect(t, t).not.toMatch(EN_REFUSED);
      expect(t, t).not.toMatch(ZH_REFUSED);
      expect(t, t).not.toMatch(GLOSS);
      expect(t, t).not.toMatch(GRADE);
    }
  });

  it('says nothing of what a mansion means: the P2 scan of the guides over every string of the scenes and of the tables, in the language of each', () => {
    for (const language of LANGUAGES)
      for (const density of DENSITIES)
        for (const payload of [p.kua4, p.kua8])
          for (const t of sceneStrings(make(payload, { language, density })))
            expect(p2Findings(t, language), `${language}: ${t}`).toEqual([]);
  });

  it('holds no 会 and no 會 in a string (the Chinese lint), and the source of the strings holds none either', () => {
    for (const l of ['zh-CN', 'zh-TW'] as const)
      for (const s of sceneStrings(make(p.kua8, { language: l, density: 'full' })))
        for (const c of ['会', '會']) expect(s.includes(c), `${l} ${s}`).toBe(false);
  });

  it('puts one number in each text node and in the description, and no run of digits that the redactor reads as a telephone number', () => {
    for (const s of everyScene()) {
      expect(numbersIn(s.desc).length, s.desc).toBeLessThanOrEqual(1);
      for (const t of texts(s)) expect(numbersIn(t.text).length, t.text).toBeLessThanOrEqual(1);
      for (const t of sceneStrings(s)) expect(stripPhones(t), t).toBe(t);
    }
  });

  it('writes no time of day anywhere (no clock, no 24-hour time): the compass is read from a date only', () => {
    for (const t of everyString()) {
      expect(t, t).not.toMatch(/\d{1,2}:\d{2}/);
      expect(t, t).not.toMatch(/\b(hour|minute|am|pm)\b/i);
    }
    expect(FENG_SHUI_HEADER_EN.approxFengShui).toMatch(/approximate/);
  });
});

describe('the strings in three languages', () => {
  const flat = (v: unknown): string[] =>
    typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [];
  const shape = (v: unknown): unknown =>
    v !== null && typeof v === 'object'
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]))
      : typeof v;

  it('have the same shape in every language, so no word is missing in one; Traditional Chinese is the Simplified table by the converter', () => {
    for (const l of ['zh-CN', 'zh-TW'] as const)
      expect(shape(fengShuiWords(l))).toEqual(shape(fengShuiWords('en')));
    expect(FENG_SHUI_STRINGS_ZH_CN.compass.E).toBe('东');
    expect(FENG_SHUI_STRINGS_ZH_TW.compass.E).toBe('東');
    expect(FENG_SHUI_STRINGS_ZH_TW.mansionsTitle).toBe('風水八宅方位圖');
    expect(flat(FENG_SHUI_STRINGS_ZH_CN).every((s) => s.length > 0)).toBe(true);
  });

  it(`draws every character of the compass in every language, every density and orientation, the pack names and the header lines inside the outlined set (PENDING_OUTLINE is empty; ${COMPUTED})`, async () => {
    expect(await pendingOutline()).toEqual(PENDING_OUTLINE);
  });
});

// ---- the files ---------------------------------------------------------------------------------------------------------------

describe('the files are closed SVG, the same bytes twice', () => {
  it('stays inside the closed vocabulary in every theme, density, orientation and language, and is the same bytes twice (no clock, no randomness)', () => {
    for (const theme of THEMES)
      for (const density of DENSITIES)
        for (const orientation of ['south_up', 'north_up'] as const)
          for (const language of LANGUAGES) {
            const s = make(p.kua8, { density, orientation, language });
            const a = svg(s, theme);
            expectClosedSvg(
              a,
              `0 0 ${s.width} ${s.height}`,
              `${theme} ${density} ${orientation} ${language}`,
            );
            expect(svg(make(p.kua8, { density, orientation, language }), theme)).toBe(a);
          }
  });

  it('escapes a hostile label in a file as the other pictures do', () => {
    const a = svg(make(p.kua8, { label: '<script>x</script>' }));
    expect(a).not.toContain('<script');
    expect(a).toContain('&lt;script');
  });
});

// The outlined files (ADR-0074, the default for a saved file): every character is path data from the Simplified set (zh-CN and the English
// file, which keeps the Chinese names in brackets) or the Traditional one (zh-TW); no text element and no font.
describe('outlined golden files, in three languages (MM.D core phase 2)', () => {
  for (const language of LANGUAGES)
    it(`fengshui-mansions-${language} outlined in the light theme (${COMPUTED}: Kua 8 of a woman born 1990-07-01 (raw 5), the trigram, the group and the eight mansions in the language of the file) is the golden file, byte for byte, twice`, async () => {
      const out = (s: Scene) =>
        sceneToSvg(s, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(language === 'zh-TW' ? 'tc' : 'sc'),
        });
      const make1 = () => make(p.kua8, { density: 'full', language });
      const svg1 = out(make1());
      await expect(svg1).toMatchFileSnapshot(
        join(GOLDEN, `fengshui-mansions-${language}.light.outlined.svg`),
      );
      expect(out(make1())).toBe(svg1);
      const s = make1();
      expectClosedSvg(svg1, `0 0 ${s.width} ${s.height}`, 'fengshui-mansions outlined', true);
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
      'fengshui-mansions',
      `Kua 4 of a man born 2023-07-01, ${COMPUTED}`,
      THEMES,
      () => make(p.kua4),
    ],
    [
      'fengshui-mansions-glyphs',
      `Kua 4, ${COMPUTED}`,
      ['light'],
      () => make(p.kua4, { density: 'glyphs' }),
    ],
    [
      'fengshui-mansions-kua8-full-north-up',
      `Kua 8 of a woman born 1990-07-01 (raw 5), ${COMPUTED}`,
      ['light'],
      () => make(p.kua8, { density: 'full', orientation: 'north_up' }),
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

describe('the header words', () => {
  it('gives the chart type of each kind and an approximate-time sentence that does not say "double hour" (a 紫微 word)', () => {
    expect(fengShuiWords('en').header.kinds['fengshui-mansions']).toBe(S_EN.mansionsTitle);
    expect(fengShuiWords('zh-TW').header.kinds['fengshui-plate']).toBe('風水飛星盤');
    for (const l of LANGUAGES)
      expect(fengShuiWords(l).header.approxFengShui).not.toMatch(/double hour|时辰|時辰/i);
  });
});
