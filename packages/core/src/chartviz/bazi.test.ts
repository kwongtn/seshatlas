import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { type BaziPayload, baziFacts } from '../providers/bazi.js';
import type { ProviderInput } from '../providers/types.js';
import type { WesternPayload } from '../providers/western.js';
import {
  BAZI_ELEMENT_KEY,
  BAZI_STRINGS_EN,
  type BaziSceneOptions,
  type BaziStrings,
  buildBaziPillarsScene,
  buildBaziSkyScene,
} from './bazi.js';
import { baziSkyRows, locate, SKY_BODIES, SKY_R, skyAngle, skyOf } from './bazi-sky.js';
import { polar } from './geometry.js';
import {
  type GroupNode,
  type Layer,
  type Scene,
  type SceneError,
  sceneKeys,
  type TextNode,
  walkNodes,
} from './scene.js';
import { MAX_NODES, sceneToSvg } from './svg.js';
import { westernPlanetsOnly } from './test-payloads.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');

const ZH: BaziStrings = {
  title: '八字命盘',
  desc: '八字命盘：年月日时四柱与十神、藏干，十步大运，五行个数。',
  skyTitle: '出生天象（八字环）',
  skyDesc: '出生天象：太阳、月亮与五星，在十二月支与二十四节气环上，上南下北。',
  note: '这是计算结果，不是解读。',
  sep: '、',
  positions: { year: '年', month: '月', day: '日', hour: '时' },
  rowTenGod: '十神',
  rowStem: '天干',
  rowBranch: '地支',
  rowHidden: '藏干',
  rowNayin: '纳音',
  rowStage: '长生',
  luck: '大运',
  forward: '顺行',
  backward: '逆行',
  startAge: '起运虚岁',
  age: '虚岁',
  current: '当前',
  elements: '五行个数（括号内含藏干）',
  trueSolar: '已用真太阳时。',
  lateZi: '晚子时算次日。',
  jieDay: '月柱自节气当日起换。',
  yunMinute: '起运按分钟计。',
  sunLine: '{sun}：{branch}宫，{from}至{to}',
  sidereal: '恒星黄道已换算为回归黄道（岁差{degrees}°）',
  differs: '太阳在{sector}宫；月柱为{pillar}。',
};
const TW: BaziStrings = {
  ...ZH,
  title: '八字命盤',
  desc: '八字命盤：年月日時四柱與十神、藏干，十步大運，五行個數。',
  skyTitle: '出生天象（八字環）',
  note: '這是計算結果，不是解讀。',
  positions: { year: '年', month: '月', day: '日', hour: '時' },
  rowStage: '長生',
  luck: '大運',
  forward: '順行',
  startAge: '起運虛歲',
  age: '虛歲',
  current: '當前',
  elements: '五行個數（括號內含藏干）',
  trueSolar: '已用真太陽時。',
};
const stringsFor = (lang: string): BaziStrings =>
  lang === 'zh-CN' ? ZH : lang === 'zh-TW' ? TW : BAZI_STRINGS_EN;

const input = (datetime: string, location?: { lat: number; lon: number }): ProviderInput => ({
  occurred_at: '2026-11-05T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  birth: {
    datetime,
    tz: 'Asia/Shanghai',
    time_known: 'exact',
    calendar: 'solar',
    ...(location ? { location } : {}),
  },
  gender: 'female',
});

let cn: BaziPayload; // 1990-03-15 08:30
let chou: BaziPayload; // 1985-06-15: the year pillar is 乙丑
let solar: BaziPayload; // 真太阳时 with a birth longitude
let western: WesternPayload;
beforeAll(async () => {
  cn = baziFacts(input('1990-03-15T08:30:00+08:00'));
  chou = baziFacts(input('1985-06-15T10:00:00+08:00'));
  solar = baziFacts(input('1990-03-15T08:30:00+08:00', { lat: 3.139, lon: 101.6869 }), {
    bazi_true_solar_time: true,
  });
  western = await westernPlanetsOnly();
});

const pillars = (p: BaziPayload, o: Partial<BaziSceneOptions> = {}, lang = 'zh-CN') => {
  const s = buildBaziPillarsScene(p, { strings: stringsFor(lang), language: lang, ...o });
  if (!s) throw new Error('no scene');
  return s;
};
const sky = (p: BaziPayload, w: WesternPayload, o: Partial<BaziSceneOptions> = {}, lang = 'en') => {
  const s = buildBaziSkyScene(p, w, { strings: stringsFor(lang), language: lang, ...o });
  if (!s) throw new Error('no scene');
  return s;
};
const all = (s: { layers: Layer[] }) => [...walkNodes(s.layers)];
const texts = (s: { layers: Layer[] }) => all(s).filter((n): n is TextNode => n.type === 'text');
const byKey = (s: { layers: Layer[] }, key: string) => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};
const line = (s: { layers: Layer[] }, key: string) => texts(s).find((t) => t.key === key)?.text;
const POS = ['year', 'month', 'day', 'hour'] as const;

describe('the pillars picture: what it shows, nothing dropped and nothing invented', () => {
  for (const lang of ['zh-CN', 'zh-TW', 'en']) {
    it(`has every pillar, row, cycle and bar of the payload, in ${lang}`, () => {
      const s = pillars(cn, {}, lang);
      for (const k of POS) {
        const p = cn.pillars[k];
        const key = `bazi.pillar.${k}`;
        const t = (x: string) => line(s, x);
        // Stem and branch are the payload's characters (the same Simplified, Traditional or not).
        expect(t(`${key}.stem.char`)).toBe(p.stem);
        expect(t(`${key}.branch.char`)).toBe(p.branch);
        expect(t(`${key}.stem.element`)?.startsWith(p.stem_element)).toBe(true);
        expect(t(`${key}.branch.element`)?.startsWith(p.branch_element)).toBe(true);
        for (const [i, h] of p.hidden_stems.entries()) expect(t(`${key}.hidden.${i}.char`)).toBe(h);
        const godLine = all(s).find(
          (n) => n.type === 'g' && n.links?.includes(key) && n.key.startsWith('bazi.god.'),
        );
        expect(godLine).toBeTruthy();
      }
      cn.da_yun.cycles.forEach((c, i) => {
        const key = `bazi.dayun.${i}`;
        expect(line(s, `${key}.ganzhi`)).toBe(c.ganzhi);
        expect(line(s, `${key}.age`)).toContain(`${c.start_age}–${c.end_age}`);
        expect(line(s, `${key}.years`)).toBe(`${c.start_year}–${c.end_year}`);
      });
      for (const [e, k] of Object.entries(BAZI_ELEMENT_KEY)) {
        const key = `bazi.element.${k}`;
        const n = cn.element_counts.visible[e as keyof typeof cn.element_counts.visible];
        const h = cn.element_counts.with_hidden_stems[e as keyof typeof cn.element_counts.visible];
        expect(line(s, `${key}.count`)).toBe(String(n));
        expect(line(s, `${key}.hidden`)).toBe(`(${h})`);
        expect(line(s, `${key}.name`)).toContain(e);
      }
    });
  }

  it('prints only numbers the payload holds (and none of its birth block)', () => {
    const numbersOf = (x: unknown, out = new Set<string>()) => {
      if (typeof x === 'number') out.add(String(x));
      else if (x && typeof x === 'object')
        for (const [k, v] of Object.entries(x)) if (k !== 'birth') numbersOf(v, out);
      return out;
    };
    for (const lang of ['zh-CN', 'en'])
      for (const p of [cn, chou, solar]) {
        const numbers = numbersOf(p);
        for (const t of texts(pillars(p, {}, lang)))
          for (const n of t.text.match(/\d+(?:\.\d+)?/g) ?? [])
            expect(numbers.has(n), `${t.key} ${t.text}`).toBe(true);
      }
  });

  it('draws the 日主 with its characters and a heavier frame, not colour alone', () => {
    const s = pillars(cn);
    expect(line(s, 'bazi.god.日主.0')).toBe('日主');
    const frame = (k: string) => byKey(s, `bazi.pillar.${k}.frame`);
    expect(frame('day')).toMatchObject({ width: 3, tone: 'ink' });
    for (const k of ['year', 'month', 'hour']) expect(frame(k)).toMatchObject({ width: 1 });
    expect(line(pillars(cn, {}, 'en'), 'bazi.god.日主.1')).toBe('Day Master');
    expect(byKey(s, 'bazi.pillar.day.name')).toMatchObject({ weight: 'bold' });
  });

  it('colours each element by tone and always writes its character', () => {
    const s = pillars(cn);
    for (const k of POS)
      for (const part of ['stem', 'branch'] as const) {
        const p = cn.pillars[k];
        const el = part === 'stem' ? p.stem_element : p.branch_element;
        const tone = `element.${BAZI_ELEMENT_KEY[el]}`;
        expect(byKey(s, `bazi.pillar.${k}.${part}.char`)).toMatchObject({ tone });
        expect(line(s, `bazi.pillar.${k}.${part}.element`)).toBe(el);
      }
  });
});

describe('the column order', () => {
  const xs = (s: Scene) =>
    POS.map((k) => [k, (byKey(s, `bazi.pillar.${k}.frame`) as { x: number }).x] as const)
      .sort((a, b) => a[1] - b[1])
      .map(([k]) => k);
  it('reads 年 月 日 时 left to right, or 时 日 月 年 with rtl', () => {
    expect(xs(pillars(cn))).toEqual(['year', 'month', 'day', 'hour']);
    expect(xs(pillars(cn, { order: 'ltr' }))).toEqual(['year', 'month', 'day', 'hour']);
    expect(xs(pillars(cn, { order: 'rtl' }))).toEqual(['hour', 'day', 'month', 'year']);
  });
  it('keeps the same keys and the same texts in either order', () => {
    const a = pillars(cn);
    const b = pillars(cn, { order: 'rtl' });
    expect(sceneKeys(a).sort()).toEqual(sceneKeys(b).sort());
    expect(
      texts(a)
        .map((t) => `${t.key}=${t.text}`)
        .sort(),
    ).toEqual(
      texts(b)
        .map((t) => `${t.key}=${t.text}`)
        .sort(),
    );
  });
});

describe('the 大运 strip', () => {
  const marked = (s: Scene) =>
    all(s)
      .filter((n) => n.key.endsWith('.now'))
      .map((n) => n.key);
  it('marks the cycle of the chart with an outline AND a word', () => {
    const now = cn.liu_nian.da_yun_index;
    expect(now).not.toBeNull();
    const s = pillars(cn);
    expect(marked(s)).toEqual([`bazi.dayun.${now}.now`]);
    expect(line(s, `bazi.dayun.${now}.now`)).toBe('当前');
    for (let i = 0; i < cn.da_yun.cycles.length; i++)
      expect(byKey(s, `bazi.dayun.${i}.frame`)).toMatchObject(
        i === now ? { width: 3, tone: 'ink' } : { width: 1, tone: 'line.strong' },
      );
  });
  it('marks the cycle holding the year of asOf, or none outside the ten cycles', () => {
    const c = cn.da_yun.cycles[3];
    expect(marked(pillars(cn, { asOf: `${(c?.start_year ?? 0) + 1}-06-01` }))).toEqual([
      'bazi.dayun.3.now',
    ]);
    expect(marked(pillars(cn, { asOf: '1500-01-01' }))).toEqual([]);
    expect(marked(pillars(cn, { asOf: 'tomorrow' }))).toEqual([]);
  });
  it('writes the direction and the start age, and the ten gods of the cycles', () => {
    const s = pillars(cn);
    expect(line(s, 'bazi.dayun.caption')).toBe(
      `大运 · ${cn.da_yun.forward ? '顺行' : '逆行'} · 起运虚岁 ${cn.da_yun.start_age}`,
    );
    expect(cn.da_yun.cycles).toHaveLength(10);
    expect(all(s).filter((n) => n.type === 'g' && n.key.startsWith('bazi.dayun.'))).toHaveLength(
      10,
    );
  });
});

describe('links and keys', () => {
  it('has only keys that exist in every link, and links both ways between a pillar and its parts', () => {
    for (const s of [pillars(cn), pillars(cn, {}, 'en'), sky(cn, western)]) {
      const keys = new Set(sceneKeys(s));
      for (const n of all(s))
        for (const l of n.links ?? []) expect(keys.has(l), `${n.key} -> ${l}`).toBe(true);
    }
    const s = pillars(cn);
    const day = byKey(s, 'bazi.pillar.day') as GroupNode;
    expect(day.links).toEqual(
      expect.arrayContaining([
        'bazi.pillar.day.stem',
        'bazi.pillar.day.branch',
        'bazi.pillar.day.hidden.0',
      ]),
    );
    for (const l of day.links ?? []) expect(byKey(s, l).links).toContain('bazi.pillar.day');
    expect((byKey(s, 'bazi.dayun.0') as GroupNode).links).toContain('bazi.pillar.day.stem');
  });
  it('keeps the same keys in every Chinese language and gives repeated ten gods a suffix', () => {
    const a = sceneKeys(pillars(cn)).sort();
    expect(sceneKeys(pillars(cn, {}, 'zh-TW')).sort()).toEqual(a);
    expect(a).toContain('bazi.pillar.day');
    expect(a).toContain('bazi.dayun.3');
    expect(a).toContain('bazi.element.wood');
    expect(a.filter((k) => /^bazi\.god\.[^.]+(\.\d+)?$/.test(k)).length).toBeGreaterThan(8);
    const en = new Set(sceneKeys(pillars(cn, {}, 'en')));
    for (const k of a.filter((x) => !/\.\d$/.test(x) || x.startsWith('bazi.dayun.')))
      expect(en.has(k)).toBe(true);
  });
});

describe('Traditional Chinese', () => {
  it('keeps 丑 as 丑 and never writes 醜, and converts the ten gods and the terms', () => {
    expect(chou.pillars.year.branch).toBe('丑');
    const s = pillars(chou, {}, 'zh-TW');
    const all = texts(s).map((t) => t.text);
    expect(line(s, 'bazi.pillar.year.branch.char')).toBe('丑');
    expect(all.join('')).not.toContain('醜');
    expect(`${s.title}${s.desc}`).not.toContain('醜');
    expect(all.some((x) => /殺|財|傷|劫/.test(x))).toBe(true);
    expect(all.some((x) => /[杀财伤]/.test(x))).toBe(false);
    const k = sky(chou, western, {}, 'zh-TW');
    expect(texts(k).map((t) => t.text)).toEqual(expect.arrayContaining(['丑', '驚蟄', '穀雨']));
    expect(texts(k).some((t) => t.text.includes('醜'))).toBe(false);
  });
});

describe('what the picture does not say', () => {
  const JUDGEMENT = /强|弱|旺|衰|吉|凶|\b(?:good|bad|strong|weak|lucky|favou?rable)\b/i;
  it('states positions and counts: no strength, no good or bad, and says it is a calculation', () => {
    for (const lang of ['zh-CN', 'zh-TW', 'en']) {
      for (const s of [pillars(cn, {}, lang), sky(cn, western, {}, lang)]) {
        const said = [
          s.title,
          s.desc,
          ...texts(s).map((t) => t.text),
          ...all(s).map((n) => n.title ?? ''),
        ].join('\n');
        expect(said).not.toMatch(JUDGEMENT);
        expect(s.desc.endsWith(stringsFor(lang).note)).toBe(true);
      }
    }
  });

  it('prints that true solar time is used, never the shift it made (N9)', () => {
    const shift = solar.birth.true_solar_shift_seconds;
    expect(shift).toBeDefined();
    const seconds = String(shift);
    const minutes = [0, 1, 2].map((d) => ((shift as number) / 60).toFixed(d));
    for (const lang of ['zh-CN', 'en']) {
      const s = pillars(solar, {}, lang);
      expect(texts(s).map((t) => t.text)).toContain(stringsFor(lang).trueSolar);
      expect(s.desc).toContain(stringsFor(lang).trueSolar);
      const said = [
        s.title,
        s.desc,
        ...texts(s).map((t) => t.text),
        ...all(s).map((n) => n.title ?? ''),
      ];
      expect(said.join('\n')).not.toContain(seconds);
      // A whole number of minutes can be an age; the decimal forms and the seconds cannot.
      expect(said.join('\n')).not.toContain(minutes[1] as string);
      expect(said.join('\n')).not.toContain(minutes[2] as string);
      const svg = sceneToSvg(s, { mode: 'file', theme: 'light' });
      expect(svg).not.toContain(seconds);
    }
    // And the line is absent when the option is off.
    expect(texts(pillars(cn)).some((t) => t.text === '已用真太阳时。')).toBe(false);
    // Nothing of the birth place or clock is drawn.
    const svg = sceneToSvg(pillars(solar), { mode: 'file', theme: 'light' });
    expect(svg).not.toContain('1990-03-15');
    expect(svg).not.toContain('Asia/Shanghai');
  });

  it('prints the options that are not the default, one statement each', () => {
    const p = structuredClone(cn);
    p.options.late_zi_next_day = true;
    p.options.jie_boundary = 'day';
    p.options.yun_method = 'minute';
    const said = texts(pillars(p)).map((t) => t.text);
    expect(said).toEqual(
      expect.arrayContaining(['晚子时算次日。', '月柱自节气当日起换。', '起运按分钟计。']),
    );
    expect(texts(pillars(cn)).some((t) => t.text === '晚子时算次日。')).toBe(false);
  });
});

describe('纳音 and 十二长生 rows', () => {
  it('appear when the chart holds them, with their label', () => {
    const p = baziFacts(input('1990-03-15T08:30:00+08:00'), {
      show_nayin: true,
      show_twelve_stages: true,
    });
    const s = pillars(p);
    for (const k of POS) {
      expect(line(s, `bazi.pillar.${k}.nayin`)).toBe(p.pillars[k].nayin);
      expect(line(s, `bazi.pillar.${k}.twelve_stage`)).toBe(p.pillars[k].twelve_stage);
    }
    expect(line(s, 'bazi.row.nayin')).toBe('纳音');
    expect(texts(pillars(cn)).some((t) => t.key.endsWith('.nayin'))).toBe(false);
  });
});

describe('density', () => {
  it('glyphs draws characters only: no row labels, glosses, ages or years', () => {
    const s = pillars(cn, { density: 'glyphs' }, 'en');
    const keys = sceneKeys(s);
    expect(
      keys.some((k) => k.startsWith('bazi.row.') || k.endsWith('.age') || k.endsWith('.years')),
    ).toBe(false);
    expect(keys.some((k) => k.startsWith('bazi.god.'))).toBe(false);
    expect(line(s, 'bazi.pillar.day.stem.char')).toBe(cn.pillars.day.stem);
    expect(all(s).length).toBeLessThan(all(pillars(cn, {}, 'en')).length);
    const k = sky(cn, western, { density: 'glyphs' });
    expect(texts(k).some((t) => t.key.endsWith('.body.sun.name'))).toBe(false);
    expect(all(k).some((n) => n.key === 'bazi.sky.body.sun.glyph')).toBe(true);
  });
});

describe('a payload that is not a chart', () => {
  it('gives no pillars scene without four pillars, and no sky without a Western sky', () => {
    expect(
      buildBaziPillarsScene({ ...cn, pillars: undefined } as never, { strings: ZH }),
    ).toBeNull();
    expect(buildBaziSkyScene(cn, null, { strings: ZH })).toBeNull();
    expect(buildBaziSkyScene(cn, undefined, { strings: ZH })).toBeNull();
    const notNatal = {
      ...western,
      natal: { status: 'not_computable' },
    } as unknown as WesternPayload;
    expect(buildBaziSkyScene(cn, notNatal, { strings: ZH })).toBeNull();
    const noAyanamsa = structuredClone(western);
    noAyanamsa.options.zodiac = 'sidereal';
    noAyanamsa.options.ayanamsa_degrees = null;
    expect(buildBaziSkyScene(cn, noAyanamsa, { strings: ZH })).toBeNull();
  });
});

describe('the sky ring: table and picture agree', () => {
  it('has the rows of the table: one marker per body, at its longitude, with its branch and 节气', () => {
    const rows = baziSkyRows(western);
    expect(rows?.map((r) => r.body)).toEqual([...SKY_BODIES]);
    // The same list the screen table has always built.
    const s0 = skyOf(western);
    expect(rows).toEqual(s0.ok ? s0.bodies.map((b) => ({ ...b, ...locate(b.lon) })) : null);
    const s = sky(cn, western);
    for (const r of rows ?? []) {
      const g = byKey(s, `bazi.sky.body.${r.body}`) as GroupNode;
      expect(g.title).toContain(`${r.lon.toFixed(2)}°`);
      expect(g.links).toEqual([`bazi.sky.branch.${r.branch}`, `bazi.sky.term.${r.termName}`]);
      const tick = byKey(s, `bazi.sky.body.${r.body}.tick`);
      const from = polar(skyAngle(r.lon), SKY_R.branch);
      expect(tick).toMatchObject({ x1: from.x, y1: from.y });
      expect((byKey(s, `bazi.sky.branch.${r.branch}`) as GroupNode).links).toContain(g.key);
      expect((byKey(s, `bazi.sky.term.${r.termName}`) as GroupNode).links).toContain(g.key);
    }
  });

  it('has the 12 branches and 24 terms of the ring, the Sun sector heavier, south at the top', () => {
    const s = sky(cn, western);
    expect(all(s).filter((n) => /^bazi\.sky\.branch\.[^.]+$/.test(n.key))).toHaveLength(12);
    expect(all(s).filter((n) => /^bazi\.sky\.term\.[^.]+$/.test(n.key))).toHaveLength(24);
    const sun = locate(baziSkyRows(western)?.[0]?.lon ?? 0);
    for (const b of '子丑寅卯辰巳午未申酉戌亥')
      expect(byKey(s, `bazi.sky.branch.${b}.sector`)).toMatchObject(
        b === sun.branch ? { width: 2.5, tone: 'ink' } : { width: 0.75 },
      );
    const top = byKey(s, 'bazi.sky.branch.午.name') as TextNode;
    const bottom = byKey(s, 'bazi.sky.branch.子.name') as TextNode;
    expect(top.y).toBeLessThan(bottom.y);
    expect(top.x).toBeCloseTo(bottom.x, 0);
    const left = byKey(s, 'bazi.sky.branch.卯.name') as TextNode;
    const right = byKey(s, 'bazi.sky.branch.酉.name') as TextNode;
    expect(left.x).toBeLessThan(right.x);
  });

  it('brings a sidereal chart to the tropical ecliptic with the natal ayanamsa (hand computed: 10 + 23.7 = 33.7)', () => {
    const w = {
      options: {
        zodiac: 'sidereal',
        ayanamsa: 'lahiri',
        ayanamsa_degrees: { as_of: 24.2, natal: 23.7 },
      },
      natal: {
        status: 'ok',
        bodies: SKY_BODIES.map((b, i) => ({ body: b, longitude: 10 + 40 * i })),
      },
    } as unknown as WesternPayload;
    const s = sky(cn, w, {}, 'zh-CN');
    const sun = byKey(s, 'bazi.sky.body.sun') as GroupNode;
    // 33.7 - 315 + 360 = 78.7: sector 2 (辰, 75 to 105), term 5 (谷雨, 75 to 90).
    expect(sun.title).toContain('33.70° 辰 谷雨');
    expect(sun.links).toEqual(['bazi.sky.branch.辰', 'bazi.sky.term.谷雨']);
    const from = polar(skyAngle(33.7), SKY_R.branch);
    expect(byKey(s, 'bazi.sky.body.sun.tick')).toMatchObject({ x1: from.x, y1: from.y });
    expect(texts(s).some((t) => t.text.includes('23.7'))).toBe(true);
    expect((byKey(s, 'bazi.sky.body.moon') as GroupNode).title).toContain('73.70°');
  });

  it('notes a month pillar that differs from the Sun sector, and says nothing when they agree', () => {
    const sun = baziSkyRows(western)?.[0];
    const agree = structuredClone(cn);
    agree.pillars.month.branch = sun?.branch ?? '';
    const other = structuredClone(cn);
    other.pillars.month.branch = sun?.branch === '子' ? '丑' : '子';
    const said = (p: BaziPayload) => texts(sky(p, western, {}, 'zh-CN')).map((t) => t.text);
    expect(said(agree).some((t) => t.includes('月柱'))).toBe(false);
    expect(said(other).some((t) => t.includes(`月柱为${other.pillars.month.branch}`))).toBe(true);
  });

  it('prints no number but the ayanamsa of a sidereal chart', () => {
    expect(texts(sky(cn, western)).filter((t) => /\d/.test(t.text))).toEqual([]);
  });
});

describe('the files', () => {
  const cases: [string, () => Scene, readonly (typeof THEMES)[number][]][] = [
    ['bazi-pillars-zh-CN', () => pillars(cn), ['light', 'print']],
    ['bazi-pillars-zh-TW-chou', () => pillars(chou, {}, 'zh-TW'), ['light']],
    ['bazi-sky-en', () => sky(cn, western), ['light']],
  ];
  for (const [name, make, themes] of cases)
    for (const theme of themes)
      it(`${name} in the ${theme} theme is the golden file, byte for byte, twice`, async () => {
        const svg = sceneToSvg(make(), { mode: 'file', theme });
        await expect(svg).toMatchFileSnapshot(join(GOLDEN, `${name}.${theme}.svg`));
        expect(sceneToSvg(make(), { mode: 'file', theme })).toBe(svg);
      });

  it('stays in the closed vocabulary in every theme, language, order and density', () => {
    for (const theme of THEMES)
      for (const lang of ['zh-CN', 'zh-TW', 'en'])
        for (const make of [
          () => pillars(cn, {}, lang),
          () => pillars(chou, { order: 'rtl', density: 'glyphs' }, lang),
          () => sky(cn, western, {}, lang),
          () => sky(cn, western, { density: 'glyphs' }, lang),
        ]) {
          const s = make();
          expectClosedSvg(
            sceneToSvg(s, { mode: 'file', theme }),
            `0 0 ${s.width} ${s.height}`,
            `${lang} ${theme}`,
          );
        }
  });

  it('carries the redacted label in the title only, and escapes a hostile one', () => {
    for (const s of [pillars(cn, { label: 'Person A' }), sky(cn, western, { label: 'Person A' })]) {
      expect(s.title.endsWith(': Person A')).toBe(true);
      expect(texts(s).some((t) => t.text.includes('Person A'))).toBe(false);
    }
    const hostile = '</title><script>alert("a&b")</script>';
    const svg = sceneToSvg(pillars(cn, { label: hostile }), { mode: 'file', theme: 'light' });
    expect(svg).not.toContain('<script');
    expect(svg).toContain('&lt;/title&gt;&lt;script&gt;alert(&quot;a&amp;b&quot;)&lt;/script&gt;');
    const refused = (label: string) => {
      try {
        sceneToSvg(sky(cn, western, { label }), { mode: 'file', theme: 'light' });
      } catch (e) {
        return (e as SceneError).code;
      }
      return null;
    };
    expect(refused('A‮B')).toBe('bad_text');
    expect(refused('x'.repeat(10 * 1024 * 1024))).toBe('too_large');
  });

  it('escapes hostile text that came in the payload', () => {
    const p = structuredClone(cn);
    p.pillars.day.stem = '<script>x</script>';
    p.pillars.day.ten_god_stem = '"><svg onload=x>';
    const svg = sceneToSvg(pillars(p), { mode: 'file', theme: 'light' });
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('<svg onload');
    expect(svg).toContain('&lt;script&gt;');
  });
});

describe('limits', () => {
  it('stays far below the limit of 5,000 nodes with everything on, and ignores cycles beyond ten', () => {
    const p = baziFacts(input('1990-03-15T08:30:00+08:00'), {
      show_nayin: true,
      show_twelve_stages: true,
    });
    const hostile = structuredClone(p);
    hostile.da_yun.cycles = Array.from({ length: 100_000 }, (_, i) => ({
      ...(p.da_yun.cycles[i % 10] as BaziPayload['da_yun']['cycles'][number]),
    }));
    for (const s of [
      pillars(p, { order: 'rtl' }, 'en'),
      pillars(hostile, {}, 'en'),
      sky(cn, western),
    ]) {
      expect(all(s).length).toBeLessThan(MAX_NODES / 5);
      sceneToSvg(s, { mode: 'file', theme: 'light' });
    }
    expect(all(pillars(hostile)).filter((n) => /^bazi\.dayun\.\d+$/.test(n.key))).toHaveLength(10);
  });
});

// Text must stay on the canvas and clear of other text (a CJK character is one em, anything else about 0.6).
const CJK = /[⺀-鿿豈-﫿＀-￯　-〿]/;
const box = (t: TextNode) => {
  const w = [...t.text].reduce((a, c) => a + (CJK.test(c) ? t.size : 0.6 * t.size), 0);
  const x0 = t.anchor === 'middle' ? t.x - w / 2 : t.anchor === 'end' ? t.x - w : t.x;
  const y1 = t.y + (t.dy ?? 0);
  return { x0, x1: x0 + w, y0: y1 - 0.85 * t.size, y1: y1 + 0.2 * t.size };
};
describe('the layout', () => {
  const cases: [string, Scene][] = [];
  for (const lang of ['zh-CN', 'zh-TW', 'en'])
    for (const order of ['ltr', 'rtl'] as const) {
      const p = baziFacts(input('1990-03-15T08:30:00+08:00'), {
        show_nayin: true,
        show_twelve_stages: true,
      });
      cases.push([`pillars ${lang} ${order}`, pillars(p, { order }, lang)]);
    }
  it('keeps every text on the canvas and clear of every other text', () => {
    for (const lang of ['zh-CN', 'zh-TW', 'en']) {
      const p = structuredClone(cn);
      p.options.true_solar_time = true;
      p.options.late_zi_next_day = true;
      p.options.jie_boundary = 'day';
      p.options.yun_method = 'minute';
      cases.push([`pillars ${lang} all notes`, pillars(p, {}, lang)]);
      const sidereal = {
        ...western,
        options: {
          ...western.options,
          zodiac: 'sidereal',
          ayanamsa_degrees: { as_of: 24.2, natal: 23.7 },
        },
      } as unknown as WesternPayload;
      const differing = structuredClone(cn);
      differing.pillars.month.branch = baziSkyRows(sidereal)?.[0]?.branch === '子' ? '丑' : '子';
      cases.push([`sky ${lang}`, sky(differing, sidereal, {}, lang)]);
    }
    for (const [name, s] of cases) {
      const ts = texts(s).filter((t) => t.rotate === undefined);
      const boxes = ts.map((t) => [t, box(t)] as const);
      for (const [t, b] of boxes) {
        expect(b.x0, `${name} ${t.key} ${t.text}`).toBeGreaterThanOrEqual(0);
        expect(b.x1, `${name} ${t.key} ${t.text}`).toBeLessThanOrEqual(s.width);
        expect(b.y1, `${name} ${t.key}`).toBeLessThanOrEqual(s.height);
      }
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const [a, ab] = boxes[i] as (typeof boxes)[number];
          const [c, cb] = boxes[j] as (typeof boxes)[number];
          const clear = ab.x1 <= cb.x0 || cb.x1 <= ab.x0 || ab.y1 <= cb.y0 || cb.y1 <= ab.y0;
          expect(clear, `${name}: ${a.key} "${a.text}" touches ${c.key} "${c.text}"`).toBe(true);
        }
    }
  });
});
