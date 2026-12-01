// Chart terms (ADR-0083): the closed list, what each builder puts on its nodes, and the promise that a term is never printed,
// never changes a key or the scene id, and never depends on the language, the birth place or a privacy gate.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { type BaziPayload, baziFacts } from '../providers/bazi.js';
import type { ProviderInput } from '../providers/types.js';
import type { WesternPayload } from '../providers/western.js';
import { type ZiweiPayload, ziweiFacts } from '../providers/ziwei.js';
import { BAZI_STRINGS_EN, buildBaziPillarsScene, buildBaziSkyScene } from './bazi.js';
import { createOutliner } from './outlines/index.js';
import { makeScene, type Scene, TERM_ID, walkNodes } from './scene.js';
import { sceneToSvg } from './svg.js';
import {
  CHART_TERM_KINDS,
  CHART_TERM_NAMESPACES,
  CHART_TERMS,
  type ChartTermKind,
  chartTerm,
  chartTermFallback,
  isChartTerm,
  sceneTerms,
  termNamespace,
  termsByKey,
} from './terms.js';
import { westernPlanetsOnly, westernWithHouses, westernWithheld } from './test-payloads.js';
import { THEMES } from './tones.js';
import {
  buildVedicNorthScene,
  buildVedicSouthScene,
  type VedicSquareInput,
} from './vedic-square.js';
import { VEDIC_STRINGS_EN, VEDIC_STRINGS_ZH_CN } from './vedic-square-strings.js';
import { buildWesternScene } from './western.js';
import { WESTERN_LAYERS } from './western-layers.js';
import { WESTERN_STRINGS_EN } from './western-strings.js';
import { buildZiweiScene, ZIWEI_STRINGS_EN, type ZiweiStrings } from './ziwei.js';

const ids = (kind: ChartTermKind) => CHART_TERMS[kind].map((t) => t.id);
const allLayers = Object.fromEntries(WESTERN_LAYERS.map((l) => [l, true]));
const walk = (s: Scene) => [...walkNodes(s.layers)];
/** The same scene without a single `term`: what a build before ADR-0083 made. */
const stripped = (s: Scene): Scene =>
  JSON.parse(JSON.stringify(s, (k, v) => (k === 'term' ? undefined : v)));
const asString = (m: Map<string, string>) => JSON.stringify([...m.entries()].sort());

describe('the closed list', () => {
  it('has well-formed, unique, namespaced ids per chart', () => {
    for (const kind of CHART_TERM_KINDS) {
      const list = ids(kind);
      expect(list.length, kind).toBeGreaterThan(0);
      expect(new Set(list).size, `${kind} has a duplicate`).toBe(list.length);
      for (const id of list) {
        expect(id, id).toMatch(TERM_ID);
        expect(CHART_TERM_NAMESPACES, id).toContain(termNamespace(id));
      }
      for (const t of CHART_TERMS[kind]) {
        expect(t.names.length, t.id).toBeGreaterThan(0);
        expect(t.names, t.id).not.toContain('{}');
        expect(t.node, t.id).toMatch(/`/);
      }
    }
  });

  it('knows the term ids the plan names, and no id for a house number, a star nature or a strength', () => {
    const all = new Set(CHART_TERM_KINDS.flatMap(ids));
    for (const id of [
      'planet:mars',
      'sign:aries',
      'aspect:trine',
      'house-system:placidus',
      'angle:ascendant',
      'ziwei-palace:命宫',
      'ziwei-star:紫微',
      'bazi-pillar:day',
      'bazi-ten-god:正官',
      'bazi-stage:长生',
    ])
      expect(all.has(id), id).toBe(true);
    for (const id of all) expect(id, id).not.toMatch(/^house:/);
    expect(isChartTerm('planet:mars')).toBe(true);
    expect(isChartTerm('house:7')).toBe(false);
    expect(chartTerm('planet', 'mars')).toBe('planet:mars');
    expect(chartTerm('planet', 'vulcan')).toBeUndefined();
    expect(chartTerm('planet', undefined)).toBeUndefined();
    expect(chartTerm('bazi-ten-god', '七杀')).toBe('bazi-ten-god:七杀');
  });

  it('counts what the guide authors are told to write', () => {
    expect(ids('western')).toHaveLength(54);
    expect(ids('ziwei')).toHaveLength(84);
    expect(ids('bazi-pillars')).toHaveLength(92);
    expect(ids('bazi-sky')).toHaveLength(43);
    // Seven planets, Rahu and Ketu, the Ascendant mark and the retrograde mark: the ids of the Western guide, none of their own.
    expect(ids('vedic-north')).toHaveLength(11);
    expect(ids('vedic-south')).toHaveLength(11);
    // MM.D: 19 ids of the Mesoamerican birth picture (`meso`), 5 of the compass and 13 of the plate (`fengshui`): 37 in all.
    expect(ids('mesoamerican-birth')).toHaveLength(19);
    expect(ids('fengshui-mansions')).toHaveLength(5);
    expect(ids('fengshui-plate')).toHaveLength(13);
    // MM.D wave 2: 4 `vedic` ids and the nine lords (`planet:*`, `point:*`) of the dasha picture, 5 `numerology` ids of the pinnacles picture.
    expect(ids('vedic-dasha')).toHaveLength(13);
    expect(ids('numerology-pinnacles')).toHaveLength(5);
    // The nakshatra ring: `vedic:nakshatra` and `vedic:pada` and the nine grahas; the Hebrew year: 4 `hebrew` ids.
    expect(ids('vedic-nakshatra')).toHaveLength(11);
    expect(ids('hebrew-year')).toHaveLength(4);
    // MM.D wave 3: the Ashtakavarga (`bindu`, `sarva`, seven planets, the Ascendant), the counts (4 elements, 3 modalities, 12 signs), the KP
    // sub lords (3 `kp` ids, seven planets, two nodes) and the Feng Shui facing (4 `fengshui` ids).
    expect(ids('vedic-ashtakavarga')).toHaveLength(10);
    expect(ids('western-counts')).toHaveLength(19);
    expect(ids('kp-sublords')).toHaveLength(12);
    expect(ids('fengshui-facing')).toHaveLength(4);
    // The Mesoamerican cycles: 5 ids of the `meso` namespace, all of them the birth picture's own.
    expect(ids('mesoamerican-cycles')).toHaveLength(5);
    // MM.D wave 4: the Human Design centres picture, 4 `human-design` ids (centre, channel, gate, defined).
    expect(ids('human-design-centres')).toHaveLength(4);
    expect(CHART_TERMS.ziwei.filter((t) => t.id.startsWith('ziwei-star:'))).toHaveLength(66);
    expect(CHART_TERMS['bazi-pillars'].filter((t) => t.id.startsWith('bazi-nayin:'))).toHaveLength(
      30,
    );
  });

  it('is printed, id for id and in order, in docs/CHART-TERMS.md', () => {
    const doc = readFileSync(join(import.meta.dirname, '../../../../docs/CHART-TERMS.md'), 'utf8');
    const found: Record<string, string[]> = {};
    let kind: string | undefined;
    for (const line of doc.split('\n')) {
      const h =
        /^## .*`(western|ziwei|bazi-pillars|bazi-sky|vedic-north|vedic-south|mesoamerican-birth|fengshui-mansions|fengshui-plate|vedic-dasha|numerology-pinnacles|vedic-nakshatra|hebrew-year|vedic-ashtakavarga|western-counts|kp-sublords|fengshui-facing|mesoamerican-cycles|human-design-centres)`/.exec(
          line,
        );
      if (h) {
        kind = h[1];
        found[kind as string] = [];
        continue;
      }
      const row = /^\| `([^`]+)` \|/.exec(line);
      if (row && kind) found[kind]?.push(row[1] as string);
    }
    for (const k of CHART_TERM_KINDS) expect(found[k], k).toEqual(ids(k));
  });
});

describe('a malformed term is refused by makeScene', () => {
  it('throws bad_node for a term that is not namespace:name', () => {
    const base = {
      width: 10,
      height: 10,
      title: 't',
      desc: 'd',
      density: 'labelled' as const,
    };
    const node = (term: string) => ({
      type: 'g' as const,
      key: 'k',
      children: [],
      term,
    });
    for (const bad of ['mars', 'Planet:mars', 'planet:', 'planet:a b', 'planet:a/b', 'planet:a#b'])
      expect(
        () => makeScene({ ...base, layers: [{ name: 'signs', nodes: [node(bad)] }] }),
        bad,
      ).toThrow(expect.objectContaining({ code: 'bad_node' }));
    expect(() =>
      makeScene({ ...base, layers: [{ name: 'signs', nodes: [node('planet:mars')] }] }),
    ).not.toThrow();
  });
});

describe('the Western wheel', () => {
  let natal: WesternPayload;
  let planets: WesternPayload;
  let withheld: WesternPayload;
  beforeAll(async () => {
    natal = await westernWithHouses();
    planets = await westernPlanetsOnly();
    withheld = await westernWithheld();
  });
  const build = (p: WesternPayload, o: Partial<Parameters<typeof buildWesternScene>[1]> = {}) => {
    const s = buildWesternScene(p, { strings: WESTERN_STRINGS_EN, layers: allLayers, ...o });
    if (!s) throw new Error('no scene');
    return s;
  };

  it('puts a term on signs, bodies, angles, aspects, houses, retrograde marks, the grid and the transit ring', () => {
    const s = build(natal);
    const t = termsByKey(s);
    expect(t.get('western.sign.aries')).toBe('sign:aries');
    expect(t.get('western.body.sun')).toBe('planet:sun');
    expect(t.get('western.body.asc')).toBe('angle:ascendant');
    expect(t.get('western.body.mc')).toBe('angle:midheaven');
    expect(t.get('western.angle.asc')).toBe('angle:ascendant');
    expect(t.get('western.angle.dsc')).toBe('angle:descendant');
    expect(t.get('western.angle.ic')).toBe('angle:imum-coeli');
    expect(t.get('western.house.7')).toBe('house-system:placidus');
    expect(t.get('western.transit.body.mars')).toBe('planet:mars');
    expect(t.get('western.grid.body.sun')).toBe('planet:sun');
    const aspects = walk(s).filter((n) => n.role === 'aspect');
    expect(aspects.length).toBeGreaterThan(0);
    for (const n of aspects) expect(n.term, n.key).toBe(`aspect:${n.key.split('.').at(-2)}`);
    expect(walk(s).filter((n) => n.term === 'motion:retrograde').length).toBeGreaterThan(0);
    expect(walk(s).some((n) => n.term === 'point:north-node' || n.term === 'asteroid:chiron')).toBe(
      true,
    );
    // A cell of the aspect grid names its aspect too.
    expect(
      walk(s).some((n) => n.key.startsWith('western.grid.') && n.term?.startsWith('aspect:')),
    ).toBe(true);
  });

  it('carries only ids of the closed list', () => {
    const allowed = new Set(ids('western'));
    for (const p of [natal, planets, withheld])
      for (const layers of [allLayers, {}])
        for (const t of sceneTerms(build(p, { layers }))) expect(allowed.has(t), t).toBe(true);
    // The classic wheel (no `layers`) as well.
    const classic = buildWesternScene(natal, { strings: WESTERN_STRINGS_EN });
    for (const t of sceneTerms(classic as Scene)) expect(allowed.has(t), t).toBe(true);
  });

  it('is deterministic and does not depend on the language of the names', () => {
    const a = termsByKey(build(natal));
    expect(asString(termsByKey(build(natal)))).toBe(asString(a));
    const zh = termsByKey(
      build(natal, {
        language: 'zh-CN',
        strings: {
          ...WESTERN_STRINGS_EN,
          title: '星盘',
          asc: '上升',
          mc: '天顶',
          retrograde: '逆',
        },
      }),
    );
    expect(asString(zh)).toBe(asString(a));
  });

  it('gives a planets-only wheel the same terms for the same marks, and none for houses or angles', () => {
    const full = termsByKey(build(natal));
    const bare = build(planets);
    const gated = build(withheld);
    for (const s of [bare, gated]) {
      const t = termsByKey(s);
      expect([...t.values()].some((v) => v.startsWith('house-system:'))).toBe(false);
      expect([...t.values()].some((v) => v.startsWith('angle:'))).toBe(false);
      expect(t.get('western.body.sun')).toBe('planet:sun');
      expect(t.get('western.sign.aries')).toBe('sign:aries');
      // Every key the planets-only wheel shares with the full one has the same term: the gate removes marks, it changes none.
      for (const [key, term] of t) if (full.has(key)) expect(full.get(key), key).toBe(term);
    }
    expect(termsByKey(gated).get('western.body.sun')).toBe(
      termsByKey(bare).get('western.body.sun'),
    );
  });

  it('adds no key and does not change the scene id', () => {
    for (const p of [natal, planets, withheld]) {
      const s = build(p);
      const bare = stripped(s);
      expect(bare.id).toBe(s.id);
      expect(walk(bare).map((n) => n.key)).toEqual(walk(s).map((n) => n.key));
      expect(walk(bare).some((n) => n.term !== undefined)).toBe(false);
      expect(walk(s).some((n) => n.term !== undefined)).toBe(true);
    }
  });

  it('is printed by no serialiser: the file is the same bytes with or without the terms', () => {
    const outliner = createOutliner('sc');
    for (const p of [natal, planets, withheld]) {
      const s = build(p);
      for (const theme of THEMES) {
        const out = sceneToSvg(s, { mode: 'file', theme });
        expect(out).toBe(sceneToSvg(stripped(s), { mode: 'file', theme }));
        for (const term of sceneTerms(s)) expect(out, term).not.toContain(term);
        expect(out).not.toMatch(/\bterm=|data-term|data-/);
      }
      expect(sceneToSvg(s, { mode: 'file', theme: 'light', textMode: 'outlines', outliner })).toBe(
        sceneToSvg(stripped(s), { mode: 'file', theme: 'light', textMode: 'outlines', outliner }),
      );
    }
  });
});

describe('the 紫微 chart', () => {
  const input = (datetime: string): ProviderInput => ({
    occurred_at: '2024-06-15T10:00:00+08:00',
    tz: 'Asia/Shanghai',
    birth: { datetime, tz: 'Asia/Shanghai', time_known: 'exact' },
    gender: 'female',
  });
  const BORN = '2000-08-16T04:00:00+08:00';
  let zh: ZiweiPayload;
  let tw: ZiweiPayload;
  let en: ZiweiPayload;
  beforeAll(async () => {
    zh = await ziweiFacts(input(BORN), { language: 'zh-CN' });
    tw = await ziweiFacts(input(BORN), { language: 'zh-TW' });
    en = await ziweiFacts(input(BORN), { language: 'en' });
  });
  const strings = (p: ZiweiPayload): ZiweiStrings =>
    p.options.language === 'zh-CN'
      ? {
          ...ZIWEI_STRINGS_EN,
          soulMark: '命',
          bodyMark: '身',
          originalMark: '来因',
          mutagen: { lu: '禄', quan: '权', ke: '科', ji: '忌' },
        }
      : ZIWEI_STRINGS_EN;
  const build = (p: ZiweiPayload, o: Partial<Parameters<typeof buildZiweiScene>[1]> = {}) => {
    const s = buildZiweiScene(p, { strings: strings(p), ...o });
    if (!s) throw new Error('no scene');
    return s;
  };

  it('names every palace by its role, each star by its name and each 四化 mark', () => {
    const s = build(zh, { density: 'full', flyFrom: 0 });
    const t = termsByKey(s);
    const roles = zh.astrolabe.palaces.map((p) => `ziwei-palace:${p.key}`);
    for (const [i, p] of zh.astrolabe.palaces.entries()) {
      const branch = '子丑寅卯辰巳午未申酉戌亥'[(i + 2) % 12];
      expect(t.get(`ziwei.palace.${branch}`), p.name).toBe(roles[i]);
    }
    expect(new Set(roles).size).toBe(12);
    expect(t.get('ziwei.star.紫微')).toBe('ziwei-star:紫微');
    const marks = walk(s).filter((n) => n.key.startsWith('ziwei.mutagen.'));
    expect(marks.length).toBe(4);
    for (const n of marks) expect(n.term, n.key).toMatch(/^ziwei-hua:化[禄权科忌]$/);
    expect(
      walk(s).some((n) => n.key.startsWith('ziwei.flying.') && n.term?.startsWith('ziwei-hua:')),
    ).toBe(true);
    expect(walk(s).some((n) => /\.mark\.soul$/.test(n.key) && n.term === 'ziwei-palace:命宫')).toBe(
      true,
    );
  });

  it('is the same in every payload language, and only uses ids of the list', () => {
    const a = termsByKey(build(zh));
    expect(asString(termsByKey(build(tw)))).toBe(asString(a));
    expect(asString(termsByKey(build(en)))).toBe(asString(a));
    expect(asString(termsByKey(build(zh)))).toBe(asString(a));
    const allowed = new Set(ids('ziwei'));
    for (const p of [zh, tw, en])
      for (const period of [
        'natal',
        'decadal',
        'age',
        'yearly',
        'monthly',
        'daily',
        'hourly',
      ] as const)
        for (const t of sceneTerms(build(p, { period, density: 'full', flyFrom: 3 })))
          expect(allowed.has(t), t).toBe(true);
  });

  it('follows the role of a period view by its key, and has none for a payload without keys', () => {
    const s = build(zh, { period: 'yearly' });
    const per = zh.horoscope.yearly;
    expect(per.palaceKeys).toHaveLength(12);
    for (const [i, key] of (per.palaceKeys ?? []).entries()) {
      const branch = '子丑寅卯辰巳午未申酉戌亥'[(i + 2) % 12];
      expect(termsByKey(s).get(`ziwei.palace.${branch}`)).toBe(`ziwei-palace:${key}`);
    }
    const old = JSON.parse(JSON.stringify(zh)) as ZiweiPayload;
    for (const p of old.astrolabe.palaces) {
      delete p.key;
      for (const k of ['majorStars', 'minorStars', 'adjectiveStars'] as const)
        for (const st of p[k]) delete st.key;
    }
    const t = termsByKey(build(old));
    // The group of a palace and of a star needs the payload's key; the 命宫 / 身宫 / 来因宫 marks come from flags and stay.
    expect([...t.keys()].filter((k) => /^ziwei\.palace\.[^.]+$/.test(k))).toEqual([]);
    expect([...t.values()].some((v) => v.startsWith('ziwei-star:'))).toBe(false);
  });

  it('lists every star the default placement puts in a chart (iztro 2.6.4)', async () => {
    const known = new Set(ids('ziwei'));
    const missing = new Set<string>();
    let charts = 0;
    for (let d = 0; d < 360; d += 7) {
      const date = new Date(Date.UTC(1984, 0, 1 + d));
      const iso = `${date.toISOString().slice(0, 10)}T${String(((d / 7) % 12) * 2).padStart(2, '0')}:20:00+08:00`;
      const p = await ziweiFacts(input(iso), { language: 'zh-CN' });
      charts++;
      for (const pal of p.astrolabe.palaces)
        for (const k of ['majorStars', 'minorStars', 'adjectiveStars'] as const)
          for (const st of pal[k])
            if (!known.has(`ziwei-star:${st.key}`)) missing.add(`${k}:${st.key}`);
    }
    expect(charts).toBeGreaterThan(40);
    expect([...missing]).toEqual([]);
  });

  it('adds no key, does not change the scene id and is not printed', () => {
    const s = build(zh, { density: 'full', flyFrom: 0 });
    expect(stripped(s).id).toBe(s.id);
    for (const theme of THEMES) {
      const out = sceneToSvg(s, { mode: 'file', theme });
      expect(out).toBe(sceneToSvg(stripped(s), { mode: 'file', theme }));
      for (const term of sceneTerms(s)) expect(out, term).not.toContain(term);
    }
  });
});

describe('the 八字 pictures', () => {
  const input = (datetime: string): ProviderInput => ({
    occurred_at: '2026-11-05T12:00:00+08:00',
    tz: 'Asia/Shanghai',
    birth: { datetime, tz: 'Asia/Shanghai', time_known: 'exact', calendar: 'solar' },
    gender: 'female',
  });
  const opts = { show_nayin: true, show_twelve_stages: true } as const;
  let cn: BaziPayload;
  let western: WesternPayload;
  beforeAll(async () => {
    cn = baziFacts(input('1990-03-15T08:30:00+08:00'), opts);
    western = await westernPlanetsOnly();
  });
  const pillars = (p: BaziPayload, lang = 'zh-CN') => {
    const s = buildBaziPillarsScene(p, { strings: BAZI_STRINGS_EN, language: lang });
    if (!s) throw new Error('no scene');
    return s;
  };
  const sky = (lang = 'en') => {
    const s = buildBaziSkyScene(cn, western, { strings: BAZI_STRINGS_EN, language: lang });
    if (!s) throw new Error('no scene');
    return s;
  };

  it('names the pillars, stems, branches, ten gods, elements, 纳音, stages, row heads and the 大运 strip', () => {
    const s = pillars(cn);
    const t = termsByKey(s);
    expect(t.get('bazi.pillar.day')).toBe('bazi-pillar:day');
    expect(t.get('bazi.pillar.day.stem')).toBe(`bazi-stem:${cn.pillars.day.stem}`);
    expect(t.get('bazi.pillar.year.branch')).toBe(`bazi-branch:${cn.pillars.year.branch}`);
    expect(t.get('bazi.god.日主')).toBe('bazi-ten-god:日主');
    expect(t.get('bazi.pillar.month.stem.element')).toBe(
      `bazi-element:${cn.pillars.month.stem_element}`,
    );
    expect(t.get('bazi.pillar.hour.nayin')).toBe(`bazi-nayin:${cn.pillars.hour.nayin}`);
    expect(t.get('bazi.pillar.hour.twelve_stage')).toBe(
      `bazi-stage:${cn.pillars.hour.twelve_stage}`,
    );
    expect(t.get('bazi.row.hidden')).toBe('bazi-concept:藏干');
    expect(t.get('bazi.row.twelve_stage')).toBe('bazi-concept:十二长生');
    expect(t.get('bazi.dayun.caption')).toBe('bazi-concept:大运');
    expect(t.get('bazi.dayun.0')).toBe('bazi-concept:大运');
    expect(t.get('bazi.element.wood')).toBe('bazi-element:木');
    expect(t.get('bazi.elements.caption')).toBe('bazi-concept:五行');
    const gods = walk(s).filter((n) => n.key.startsWith('bazi.god.') && !/\.\d+$/.test(n.key));
    expect(gods.length).toBeGreaterThan(4);
    for (const g of gods) expect(g.term, g.key).toMatch(/^bazi-ten-god:/);
    const allowed = new Set(ids('bazi-pillars'));
    for (const term of sceneTerms(s)) expect(allowed.has(term), term).toBe(true);
  });

  it('names the sky ring: month branches, 节气 and the same planet ids as the Western chart', () => {
    const s = sky();
    const t = termsByKey(s);
    expect(t.get('bazi.sky.branch.午')).toBe('bazi-branch:午');
    expect(t.get('bazi.sky.term.立春')).toBe('bazi-solar-term:立春');
    expect(t.get('bazi.sky.body.sun')).toBe('planet:sun');
    expect(t.get('bazi.sky.body.saturn')).toBe('planet:saturn');
    const allowed = new Set(ids('bazi-sky'));
    for (const term of sceneTerms(s)) expect(allowed.has(term), term).toBe(true);
    expect(termsByKey(s).size).toBe(12 + 24 + 7);
  });

  it('is the same in zh-CN, zh-TW and English', () => {
    const a = asString(termsByKey(pillars(cn)));
    expect(asString(termsByKey(pillars(cn, 'zh-TW')))).toBe(a);
    expect(asString(termsByKey(pillars(cn, 'en')))).toBe(a);
    const b = asString(termsByKey(sky('en')));
    expect(asString(termsByKey(sky('zh-CN')))).toBe(b);
    expect(asString(termsByKey(sky('zh-TW')))).toBe(b);
  });

  it('lists every 纳音, 十二长生 and ten god the calculation writes', () => {
    const known = new Set(ids('bazi-pillars'));
    const missing = new Set<string>();
    const nayin = new Set<string>();
    const stages = new Set<string>();
    for (let d = 0; d < 120; d++) {
      const date = new Date(Date.UTC(2001, 0, 1 + d));
      const p = baziFacts(
        input(
          `${date.toISOString().slice(0, 10)}T${String((d * 5) % 24).padStart(2, '0')}:10:00+08:00`,
        ),
        opts,
      );
      const gods = [
        ...Object.values(p.pillars).flatMap((x) => [x.ten_god_stem, ...x.ten_gods_hidden]),
        ...p.da_yun.cycles.map((c) => c.ten_god_stem),
      ];
      for (const g of gods) if (!known.has(`bazi-ten-god:${g}`)) missing.add(`god ${g}`);
      for (const x of Object.values(p.pillars)) {
        for (const [ns, v] of [
          ['nayin', x.nayin],
          ['stage', x.twelve_stage],
          ['stem', x.stem],
          ['branch', x.branch],
          ['stem', x.hidden_stems[0]],
        ] as const) {
          if (v && !known.has(`bazi-${ns}:${v}`)) missing.add(`${ns} ${v}`);
        }
        if (x.nayin) nayin.add(x.nayin);
        if (x.twelve_stage) stages.add(x.twelve_stage);
      }
    }
    expect([...missing]).toEqual([]);
    expect(nayin.size).toBe(30); // every 纳音 of the 60 day pillars is in the list, and the list has no stranger
    expect(stages.size).toBe(12);
  });

  it('adds no key, does not change the scene id and is not printed', () => {
    for (const s of [pillars(cn), sky()]) {
      expect(stripped(s).id).toBe(s.id);
      for (const theme of THEMES) {
        const out = sceneToSvg(s, { mode: 'file', theme });
        expect(out).toBe(sceneToSvg(stripped(s), { mode: 'file', theme }));
        for (const term of sceneTerms(s)) expect(out, term).not.toContain(term);
      }
    }
  });
});

describe('the Vedic squares (MM.5f)', () => {
  // The probe chart by sign (mm-5a-status.md 7.4): sign number, degree, retrograde.
  const put: [string, number, number, boolean][] = [
    ['sun', 10, 1.1, false],
    ['moon', 5, 20.9, false],
    ['mars', 8, 26, false],
    ['mercury', 9, 17.8, true],
    ['jupiter', 3, 9.7, true],
    ['venus', 10, 7.1, true],
    ['saturn', 9, 23.6, false],
    ['rahu', 10, 22.9, false],
    ['ketu', 4, 22.9, false],
  ];
  const input: VedicSquareInput = {
    boxes: Array.from({ length: 12 }, (_, i) => ({
      sign: i + 1,
      name: `Rashi ${i + 1}`,
      grahas: put
        .filter((r) => r[1] === i + 1)
        .map(([body, , degree, retrograde]) => ({ body, degree, retrograde })),
      ...(i === 0 ? { ascendant: true as const } : {}),
    })),
  };
  const scenes = (strings = VEDIC_STRINGS_EN) =>
    [
      ['vedic-north', buildVedicNorthScene(input, { strings, density: 'full' })],
      ['vedic-south', buildVedicSouthScene(input, { strings, density: 'full' })],
    ] as const;

  it('names the grahas by the Western ids, Rahu and Ketu as the two nodes, the Ascendant mark and the retrograde mark', () => {
    for (const [kind, scene] of scenes()) {
      const layout = kind.slice('vedic-'.length);
      const t = termsByKey(scene as Scene);
      expect(t.get(`vedic.${layout}.body.sun`), kind).toBe('planet:sun');
      expect(t.get(`vedic.${layout}.body.saturn`), kind).toBe('planet:saturn');
      expect(t.get(`vedic.${layout}.body.rahu`), kind).toBe('point:north-node');
      expect(t.get(`vedic.${layout}.body.ketu`), kind).toBe('point:south-node');
      expect(t.get(`vedic.${layout}.mark.asc`), kind).toBe('angle:ascendant');
      expect(t.get(`vedic.${layout}.mark.retro.venus`), kind).toBe('motion:retrograde');
      // Nine grahas, the Ascendant mark and three retrograde marks; no box, numeral or degree carries one.
      expect(t.size, kind).toBe(9 + 1 + 3);
      const allowed = new Set(ids(kind));
      for (const term of sceneTerms(scene as Scene)) expect(allowed.has(term), term).toBe(true);
      expect(new Set(sceneTerms(scene as Scene)).size, kind).toBe(11);
    }
  });

  it('is the same in English and Chinese, adds no key, does not change the scene id and is not printed', () => {
    const zh = scenes(VEDIC_STRINGS_ZH_CN);
    scenes().forEach(([kind, s], i) => {
      const scene = s as Scene;
      expect(asString(termsByKey(zh[i]?.[1] as Scene)), kind).toBe(asString(termsByKey(scene)));
      expect(stripped(scene).id).toBe(scene.id);
      for (const theme of THEMES) {
        const out = sceneToSvg(scene, { mode: 'file', theme });
        expect(out).toBe(sceneToSvg(stripped(scene), { mode: 'file', theme }));
        for (const term of sceneTerms(scene)) expect(out, term).not.toContain(term);
      }
    });
  });
});

describe('the group-term fallback (ADR-0085)', () => {
  const every = CHART_TERM_KINDS.flatMap(ids);
  const withGroup = every.filter((id) => chartTermFallback(id) !== undefined);

  it('points every rule at a well-formed id that is not itself in need of a fallback', () => {
    expect(withGroup.length).toBeGreaterThan(0);
    for (const id of withGroup) {
      const group = chartTermFallback(id) as string;
      expect(group, id).toMatch(TERM_ID);
      expect(group, id).not.toBe(id);
      // No chain and no cycle: a group id is never itself a closed-list id that has a group.
      expect(chartTermFallback(group), `${id} -> ${group}`).toBeUndefined();
    }
  });

  it('is deterministic, and knows only the ids of the closed list', () => {
    expect(every.map(chartTermFallback)).toEqual(every.map(chartTermFallback));
    for (const id of [
      '',
      'planet',
      'planet:vulcan',
      'ziwei-star:未知',
      'house:7',
      'constructor:x',
      '__proto__:x',
      'ziwei-star:__proto__',
    ])
      expect(chartTermFallback(id), id).toBeUndefined();
    // The group id itself is not a closed-list id, so it has no fallback of its own.
    expect(chartTermFallback('bazi-concept:天干')).toBeUndefined();
    expect(chartTermFallback('western-astrology:planet')).toBeUndefined();
  });

  it('names the group of each kind of mark the guides group', () => {
    const group = (ns: string) => [
      ...new Set(every.filter((id) => termNamespace(id) === ns).map(chartTermFallback)),
    ];
    expect(group('planet')).toEqual(['western-astrology:planet']);
    expect(group('bazi-stem')).toEqual(['bazi-concept:天干']);
    expect(group('bazi-branch')).toEqual(['bazi-concept:地支']);
    expect(group('bazi-element')).toEqual(['bazi-concept:五行']);
    expect(group('bazi-nayin')).toEqual(['bazi-concept:纳音']);
    expect(group('bazi-stage')).toEqual(['bazi-concept:十二长生']);
    expect(group('bazi-solar-term')).toEqual(['bazi-concept:节气']);
    // Marks that need no group because a guide defines each one, or that no group could explain (a sign, an aspect, a palace).
    for (const ns of [
      'sign',
      'aspect',
      'angle',
      'point',
      'asteroid',
      'motion',
      'house-system',
      'ziwei-palace',
      'ziwei-hua',
      'bazi-pillar',
      'bazi-ten-god',
      'bazi-concept',
    ])
      expect(group(ns), ns).toEqual([undefined]);
  });

  it('splits the stars 14 / 14 / 38 exactly as the provider files them (majorStars, minorStars, adjectiveStars)', async () => {
    const stars = every.filter((id) => termNamespace(id) === 'ziwei-star');
    const count = (g: string) => stars.filter((id) => chartTermFallback(id) === g).length;
    expect([count('ziwei:主星'), count('ziwei:辅星'), count('ziwei:杂曜')]).toEqual([14, 14, 38]);
    const wrong: string[] = [];
    let seen = 0;
    for (let d = 0; d < 360; d += 11) {
      const date = new Date(Date.UTC(1984, 0, 1 + d));
      const iso = `${date.toISOString().slice(0, 10)}T${String(((d / 11) % 12) * 2).padStart(2, '0')}:20:00+08:00`;
      const p = await ziweiFacts(
        {
          occurred_at: '2024-06-15T10:00:00+08:00',
          tz: 'Asia/Shanghai',
          birth: { datetime: iso, tz: 'Asia/Shanghai', time_known: 'exact' },
          gender: 'female',
        },
        { language: 'zh-CN' },
      );
      for (const pal of p.astrolabe.palaces)
        for (const [list, group] of [
          ['majorStars', 'ziwei:主星'],
          ['minorStars', 'ziwei:辅星'],
          ['adjectiveStars', 'ziwei:杂曜'],
        ] as const)
          for (const st of pal[list]) {
            seen++;
            const got = chartTermFallback(`ziwei-star:${st.key}`);
            if (got !== group) wrong.push(`${list}:${st.key} -> ${got}`);
          }
    }
    expect(seen).toBeGreaterThan(500);
    expect(wrong).toEqual([]);
  });
});
