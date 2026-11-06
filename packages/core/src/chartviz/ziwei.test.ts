import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ProviderInput } from '../providers/types.js';
import { type ZiweiPayload, ziweiFacts } from '../providers/ziwei.js';
import {
  type GroupNode,
  type Layer,
  type SceneError,
  type SceneNode,
  sceneKeys,
  type TextNode,
  walkNodes,
} from './scene.js';
import { MAX_NODES, sceneToSvg } from './svg.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';
import {
  buildZiweiScene,
  flyingTransformations,
  palaceBranch,
  sanFangSiZheng,
  ZIWEI_CELL_H,
  ZIWEI_CELL_W,
  ZIWEI_PALACE_CELL,
  ZIWEI_PERIODS,
  ZIWEI_STRINGS_EN,
  type ZiweiSceneOptions,
  type ZiweiStrings,
} from './ziwei.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');

const ZH: ZiweiStrings = {
  title: '紫微斗数命盘',
  desc: '紫微斗数命盘：十二宫与各宫星曜，中宫为概要；禄权科忌为四化。',
  note: '这是计算结果，不是解读。',
  sep: '、',
  soulMark: '命',
  bodyMark: '身',
  originalMark: '来因',
  soul: '命主',
  bodyStar: '身主',
  fiveElements: '五行局',
  yinYangGender: '阴阳男女',
  lunar: '农历',
  solar: '阳历',
  time: '时辰',
  ganzhi: '干支',
  options: '选项',
  yin: '阴',
  yang: '阳',
  male: '男',
  female: '女',
  yes: '是',
  no: '否',
  none: '无',
  pack: '数据包',
  school: '流派',
  builtIn: '内置',
  optionLabels: { fix_leap: '闰月', algorithm: '安星法', true_solar_time: '真太阳时' },
  periods: {
    natal: '命盘',
    decadal: '大限',
    age: '小限',
    yearly: '流年',
    monthly: '流月',
    daily: '流日',
    hourly: '流时',
  },
  mutagen: { lu: '禄', quan: '权', ke: '科', ji: '忌' },
  mutagenName: { lu: '化禄', quan: '化权', ke: '化科', ji: '化忌' },
};
const TW: ZiweiStrings = {
  ...ZH,
  title: '紫微斗數命盤',
  desc: '紫微斗數命盤：十二宮與各宮星曜，中宮為概要；祿權科忌為四化。',
  note: '這是計算結果，不是解讀。',
  soulMark: '命',
  originalMark: '來因',
  soul: '命主',
  bodyStar: '身主',
  fiveElements: '五行局',
  yinYangGender: '陰陽男女',
  lunar: '農曆',
  solar: '陽曆',
  time: '時辰',
  ganzhi: '干支',
  options: '選項',
  yin: '陰',
  yang: '陽',
  male: '男',
  female: '女',
  none: '無',
  pack: '資料包',
  school: '流派',
  builtIn: '內建',
  periods: {
    natal: '命盤',
    decadal: '大限',
    age: '小限',
    yearly: '流年',
    monthly: '流月',
    daily: '流日',
    hourly: '流時',
  },
  mutagen: { lu: '祿', quan: '權', ke: '科', ji: '忌' },
  mutagenName: { lu: '化祿', quan: '化權', ke: '化科', ji: '化忌' },
};

const input = (datetime: string, gender: 'male' | 'female' = 'female'): ProviderInput => ({
  occurred_at: '2024-06-15T10:00:00+08:00',
  tz: 'Asia/Shanghai',
  birth: { datetime, tz: 'Asia/Shanghai', time_known: 'exact' },
  gender,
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

const strings = (p: ZiweiPayload) =>
  p.options.language === 'zh-CN' ? ZH : p.options.language === 'zh-TW' ? TW : ZIWEI_STRINGS_EN;
const build = (p: ZiweiPayload, o: Partial<ZiweiSceneOptions> = {}) => {
  const s = buildZiweiScene(p, { strings: strings(p), ...o });
  if (!s) throw new Error('no scene');
  return s;
};
const all = (s: { layers: Layer[] }) => [...walkNodes(s.layers)];
const texts = (s: { layers: Layer[] }) => all(s).filter((n): n is TextNode => n.type === 'text');
const layer = (s: { layers: Layer[] }, name: string) => s.layers.find((l) => l.name === name);
const byKey = (s: { layers: Layer[] }, key: string) => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};
const STAR_KINDS = ['majorStars', 'minorStars', 'adjectiveStars'] as const;
const starsOf = (p: ZiweiPayload) =>
  p.astrolabe.palaces.flatMap((x) => STAR_KINDS.flatMap((k) => x[k]));
/** The same payload as an older version wrote it: none of the keys and tables added by ADR-0065. */
const older = (p: ZiweiPayload): ZiweiPayload => {
  const added = ['key', 'heavenlyStemKey', 'palaceKeys', 'mutagen_table'];
  return JSON.parse(JSON.stringify(p), (k, v) => (added.includes(k) ? undefined : v));
};

describe('三方四正', () => {
  it('is the palace, its 对宫 (+6) and the two trines (+4, -4) for all twelve palaces', () => {
    for (let i = 0; i < 12; i++) {
      const [self, opposite, a, b] = sanFangSiZheng(i);
      expect([self, opposite, a, b], `palace ${i}`).toEqual([
        i,
        (i + 6) % 12,
        (i + 4) % 12,
        (i + 8) % 12,
      ]);
      expect(new Set([self, opposite, a, b]).size).toBe(4);
      // The opposite of the opposite is the palace; the three 三合 palaces (self and the trines) are a triangle.
      expect(sanFangSiZheng(opposite)[1]).toBe(i);
      expect(new Set([a - self, b - a, self - b].map((d) => (d + 12) % 12))).toEqual(new Set([4]));
    }
    // 命宫 at 午 (index 4): 子 across, 寅 and 戌 on the trines.
    expect(sanFangSiZheng(4).map(palaceBranch).join('')).toBe('午子戌寅');
    expect(sanFangSiZheng(-1)).toEqual(sanFangSiZheng(11));
    expect(() => sanFangSiZheng(1.5)).toThrow(RangeError);
  });

  it('fills the links of every palace node with the other three, by key', () => {
    const s = build(zh);
    for (let i = 0; i < 12; i++) {
      const node = byKey(s, `ziwei.palace.${palaceBranch(i)}`) as GroupNode;
      expect(node.links).toEqual(
        sanFangSiZheng(i)
          .slice(1)
          .map((j) => `ziwei.palace.${palaceBranch(j)}`),
      );
    }
  });
});

describe('the grid', () => {
  it('lays the palaces out like the screen grid: 巳午未申 on top, 寅丑子亥 along the bottom', () => {
    const web = readFileSync(
      new URL('../../../../apps/web/src/lib/charts/payload.ts', import.meta.url),
      'utf8',
    );
    const rows = [
      ...(/PALACE_CELL: [^=]*= \[([^\]]*(?:\][^\]]*)*)\];/.exec(web)?.[1] ?? '').matchAll(
        /\[(\d), (\d)\]/g,
      ),
    ];
    // shortcut: the table is compared with the screen's while the screen keeps its own copy; delete when it imports this one.
    if (rows.length)
      expect(rows.map((m) => [Number(m[1]), Number(m[2])])).toEqual(ZIWEI_PALACE_CELL);
    const top = ZIWEI_PALACE_CELL.map((c, i) => [c, palaceBranch(i)] as const)
      .filter(([c]) => c[0] === 1)
      .sort((a, b) => a[0][1] - b[0][1])
      .map(([, b]) => b)
      .join('');
    const bottom = ZIWEI_PALACE_CELL.map((c, i) => [c, palaceBranch(i)] as const)
      .filter(([c]) => c[0] === 4)
      .sort((a, b) => a[0][1] - b[0][1])
      .map(([, b]) => b)
      .join('');
    expect([top, bottom]).toEqual(['巳午未申', '寅丑子亥']);
  });

  it('draws twelve cells, a centre 2x2 and the summary of the chart in it', () => {
    const s = build(zh);
    expect(layer(s, 'grid')?.nodes).toHaveLength(12);
    expect([s.width, s.height]).toEqual([4 * ZIWEI_CELL_W, 4 * ZIWEI_CELL_H]);
    const centre = texts(s).filter((n) => n.key.startsWith('ziwei.centre.'));
    const line = (id: string) => centre.find((n) => n.key === `ziwei.centre.${id}`)?.text;
    expect(line('soul')).toBe('命主: 破军');
    expect(line('body')).toBe('身主: 文昌');
    expect(line('five')).toBe('五行局: 木三局');
    expect(line('yinyang')).toBe('阴阳男女: 阳女'); // 庚 is a yang stem
    expect(line('lunar')).toBe('农历: 二〇〇〇年七月十七');
    expect(line('solar')).toBe('阳历: 2000-8-16');
    expect(line('ganzhi')).toBe('干支: 庚辰 甲申 丙午 庚寅');
    expect(centre.map((n) => n.text).join(' ')).toContain('闰月: 是');
    expect(centre.some((n) => n.key === 'ziwei.centre.note' && n.text === ZH.note)).toBe(true);
  });

  it('does not let a long centre line run into the palace beside it, and writes "Yang female" with a space (review P3, P4)', () => {
    const s = build(en);
    // The English four pillars are wider than the centre: the line goes on a second line, keyed `<key>.2`.
    expect((byKey(s, 'ziwei.centre.ganzhi.2') as TextNode).text).toMatch(/geng yin$/);
    const room = 2 * 176 - 28;
    for (const n of texts(s).filter((x) => x.key.startsWith('ziwei.centre.') && x.size === 12))
      expect(n.text.length * 0.6 * 12, n.key).toBeLessThanOrEqual(room);
    // The lines below moved down, none was lost or overlapped.
    const ys = texts(s)
      .filter((x) => /^ziwei\.centre\.(ganzhi|options)/.test(x.key))
      .map((x) => x.y);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    expect((byKey(s, 'ziwei.centre.yinyang') as TextNode).text).toBe(
      'Yin/yang and sex: Yang female',
    );
    // No space between 阳 and 女; and a Chinese line that fits stays one line.
    expect((byKey(build(zh), 'ziwei.centre.yinyang') as TextNode).text).toBe('阴阳男女: 阳女');
    expect(texts(build(zh)).some((x) => x.key === 'ziwei.centre.ganzhi.2')).toBe(false);
  });

  it('marks 命宫, 身宫 and the original palace with text', () => {
    const s = build(zh);
    const mark = (id: string) => texts(s).filter((n) => n.key.endsWith(`.mark.${id}`));
    expect(mark('soul').map((n) => [n.key, n.text])).toEqual([['ziwei.palace.午.mark.soul', '命']]);
    expect(mark('body').map((n) => [n.key, n.text])).toEqual([['ziwei.palace.戌.mark.body', '身']]);
    expect(mark('original').map((n) => [n.key, n.text])).toEqual([
      ['ziwei.palace.辰.mark.original', '来因'],
    ]);
  });

  it('keeps the 命宫 mark on the natal palace when the period renames the roles', () => {
    const s = build(zh, { period: 'decadal' });
    expect(
      texts(s)
        .filter((n) => n.key.endsWith('.mark.soul'))
        .map((n) => n.key),
    ).toEqual(['ziwei.palace.午.mark.soul']);
  });
});

describe('what the picture shows, nothing dropped and nothing invented', () => {
  const stars = (s: { layers: Layer[] }) =>
    (layer(s, 'stars')?.nodes ?? []).filter((n): n is GroupNode => n.type === 'g');
  const sorted = (xs: string[]) => [...xs].sort();

  for (const [name, get] of [
    ['zh-CN', () => zh],
    ['zh-TW', () => tw],
    ['en', () => en],
  ] as const)
    it(`has each star once with its 亮度 and 四化, each role and 干支, in ${name}`, () => {
      const p = get();
      const s = build(p, { density: 'full' });
      const names = stars(s).flatMap((g) =>
        g.children
          .filter((c): c is TextNode => c.type === 'text' && c.key.endsWith('.name'))
          .map((c) => c.text),
      );
      expect(sorted(names)).toEqual(sorted(starsOf(p).map((x) => x.name)));
      const brightness = stars(s).flatMap((g) =>
        g.children
          .filter((c): c is TextNode => c.type === 'text' && c.key.endsWith('.brightness'))
          .map((c) => c.text),
      );
      expect(sorted(brightness)).toEqual(
        sorted(
          starsOf(p)
            .map((x) => x.brightness ?? '')
            .filter(Boolean),
        ),
      );
      const marks = texts(s).filter((n) => n.key.startsWith('ziwei.mutagen.'));
      expect(sorted(marks.map((n) => n.text))).toEqual(
        sorted((['lu', 'quan', 'ke', 'ji'] as const).map((k) => strings(p).mutagen[k])),
      );
      expect(marks).toHaveLength(4);
      const t = texts(s).map((n) => n.text);
      for (const x of p.astrolabe.palaces) {
        expect(t).toContain(x.name);
        expect(t).toContain(`${x.heavenlyStem}${x.earthlyBranch}`);
        expect(t).toContain(`${x.decadal.range[0]}-${x.decadal.range[1]}`);
        for (const god of [x.changsheng12, x.boshi12, x.jiangqian12, x.suiqian12])
          expect(t).toContain(god);
      }
    });

  it('puts each 四化 mark on the star that carries it, as a character in its own tone', () => {
    const s = build(zh);
    const want = ['禄', '权', '科', '忌'];
    for (const [i, kind] of (['lu', 'quan', 'ke', 'ji'] as const).entries()) {
      const mark = byKey(s, `ziwei.mutagen.${kind}`) as TextNode;
      expect(mark.text).toBe(want[i]);
      expect(mark.tone).toBe(`mutagen.${kind}`);
      const owner = stars(s).find((g) => g.children.includes(mark));
      const star = starsOf(zh).find((x) => x.mutagen === want[i]);
      expect(owner?.key).toBe(`ziwei.star.${star?.key}`);
    }
    expect(new Set(['禄', '权', '科', '忌']).size).toBe(4); // the character tells them apart without colour
  });

  it('shows the period: its role names and its own four 四化, not the natal ones', () => {
    for (const period of ZIWEI_PERIODS.filter((x) => x !== 'natal')) {
      const per = zh.horoscope[period as 'decadal'];
      const s = build(zh, { period });
      expect(
        zh.astrolabe.palaces.map(
          (_, i) => (byKey(s, `ziwei.palace.${palaceBranch(i)}.role`) as TextNode).text,
        ),
      ).toEqual(per.palaceNames);
      const marks = ['lu', 'quan', 'ke', 'ji'].map((k) =>
        stars(s).find((g) => g.children.some((c) => c.key === `ziwei.mutagen.${k}`)),
      );
      expect(marks.map((g) => g?.label ?? '')).toEqual(per.mutagen);
      expect((byKey(s, 'ziwei.centre.period') as TextNode).text).toBe(
        `${ZH.periods[period]} ${per.heavenlyStem}${per.earthlyBranch}`,
      );
    }
    const natal = build(zh);
    expect((byKey(natal, 'ziwei.palace.午.role') as TextNode).text).toBe('命宫');
    expect(
      (byKey(build(zh, { period: 'decadal' }), 'ziwei.palace.午.role') as TextNode).text,
    ).not.toBe('命宫');
  });

  it('sets vertical names one character per node at a fixed step, and loses none', () => {
    const s = build(zh, { layout: 'vertical' });
    for (const star of starsOf(zh)) {
      const chars = texts(s)
        .filter((n) => n.key.startsWith(`ziwei.star.${star.key}.name.`))
        .sort((a, b) => a.y - b.y);
      expect(chars.map((n) => n.text).join(''), star.name).toBe(star.name);
      for (const [i, c] of chars.entries()) {
        expect(c.x).toBe((chars[0] as TextNode).x); // one column
        expect(c.y - (chars[0] as TextNode).y).toBeCloseTo(i * c.size, 1); // a CJK character is one em
        expect(c.anchor).toBe('middle');
      }
    }
    expect(layer(s, 'stars')?.nodes).toHaveLength(starsOf(zh).length);
  });

  it('shows only the 主星 for glyphs, and the 神煞 rows only when asked', () => {
    const glyphs = build(zh, { density: 'glyphs' });
    expect(stars(glyphs)).toHaveLength(starsOf(zh).filter((x) => x.type === 'major').length);
    expect(texts(glyphs).some((n) => n.key.endsWith('.brightness'))).toBe(false);
    const plain = build(zh);
    expect(texts(plain).some((n) => n.key.endsWith('.boshi'))).toBe(false);
    expect(
      texts(build(zh, { showGods: true })).filter((n) => n.key.endsWith('.boshi')),
    ).toHaveLength(12);
    expect(
      texts(build(zh, { density: 'full' })).filter((n) => n.key.endsWith('.suiqian')),
    ).toHaveLength(12);
    expect(stars(build(zh, { showMinor: false })).length).toBeLessThan(stars(plain).length);
  });

  it('writes no judgement and says it is a calculation', () => {
    // The Chinese names are the calculation's own; iztro's English names are a free translation, rendered as given.
    for (const p of [zh, tw, en]) {
      const s = build(p, { density: 'full' });
      expect(s.desc.endsWith(strings(p).note)).toBe(true);
      if (p !== en)
        expect(
          texts(s)
            .map((n) => n.text)
            .join(' '),
        ).not.toMatch(/吉|凶/);
    }
  });

  it('uses a zh-TW payload as given, without converting it', () => {
    const t = texts(build(tw)).map((n) => n.text);
    expect(t).toContain('財帛');
    expect(t).not.toContain('财帛');
  });
});

describe('keys', () => {
  it('are unique, and the same in every language and period (only the texts change)', () => {
    const keys = sceneKeys(build(zh, { density: 'full' }));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(
      expect.arrayContaining(['ziwei.palace.午', 'ziwei.star.紫微', 'ziwei.mutagen.ji']),
    );
    const s = build(tw, { density: 'full' });
    expect(sceneKeys(s)).toEqual(keys);
    expect(s.id).toBe(build(zh, { density: 'full' }).id);
    // English words are longer: a centre line that does not fit goes on a second line, keyed `<key>.2` (review P3). Apart from
    // those continuation lines the keys are the same.
    const english = sceneKeys(build(en, { density: 'full' }));
    expect(english.filter((k) => !/^ziwei\.centre\.[a-z_]+\.\d+$/.test(k))).toEqual(keys);
    const vertical = sceneKeys(build(zh, { layout: 'vertical' }));
    expect(new Set(vertical).size).toBe(vertical.length);
  });

  it('are unique with every option on, for several charts', async () => {
    for (const [dt, g] of [
      ['1985-02-03T10:00:00+08:00', 'male'],
      ['1999-12-31T23:30:00+08:00', 'female'],
    ] as const) {
      const p = await ziweiFacts(input(dt, g), { language: 'zh-CN' });
      for (const period of ZIWEI_PERIODS)
        for (const layout of ['horizontal', 'vertical'] as const) {
          const s = build(p, { period, layout, density: 'full', flyFrom: 3 });
          const keys = sceneKeys(s);
          expect(new Set(keys).size).toBe(keys.length);
        }
    }
  });
});

describe('a payload from before the keys existed still draws', () => {
  it('gets a valid scene whose keys come from the star names', () => {
    const old = older(zh);
    expect(JSON.stringify(old)).not.toContain('"key"');
    const s = build(old);
    const keys = sceneKeys(s);
    expect(new Set(keys).size).toBe(keys.length);
    // zh-CN: the name is the key, so the scene is the same one.
    expect(keys).toEqual(sceneKeys(build(zh)));
    expect(sceneToSvg(s, { mode: 'file', theme: 'light' })).toBe(
      sceneToSvg(build(zh), { mode: 'file', theme: 'light' }),
    );
    // en: the English names stand in for the keys, and the scene is still complete and valid.
    const e = build(older(en), { period: 'yearly' });
    expect(sceneKeys(e)).toContain(`ziwei.star.${starsOf(en)[0]?.name}`);
    expect(layer(e, 'stars')?.nodes).toHaveLength(starsOf(en).length);
    expect(sceneToSvg(e, { mode: 'file', theme: 'dark' })).toContain('<svg');
  });

  it('has no 飞化 to compute, and draws no line for it', () => {
    const old = older(zh);
    expect(flyingTransformations(old, 4)).toBeNull();
    expect(layer(build(old, { flyFrom: 4 }), 'flying')).toBeUndefined();
  });
});

describe('飞化', () => {
  it('lands the stem 四化 of a palace in the palaces holding those stars (壬 at 命宫 午)', () => {
    // 壬: 天梁 禄, 紫微 权, 左辅 科, 武曲 忌 (the table of the payload). Located by a plain scan of the chart.
    const where = (name: string) =>
      zh.astrolabe.palaces.findIndex((x) =>
        STAR_KINDS.some((k) => x[k].some((st) => st.name === name)),
      );
    const f = flyingTransformations(zh, 4);
    expect(f?.stem).toBe('壬');
    expect(f?.fly.map((x) => x.star)).toEqual(['天梁', '紫微', '左辅', '武曲']);
    expect(f?.fly.map((x) => x.palace)).toEqual(['天梁', '紫微', '左辅', '武曲'].map(where));
    expect(f?.fly.map((x) => x.self)).toEqual([false, true, false, false]); // 紫微 sits in 命宫: 自化
    expect(f?.fly.map((x) => x.kind)).toEqual(['lu', 'quan', 'ke', 'ji']);
    // The same answer in every language, and for every palace.
    for (let i = 0; i < 12; i++)
      expect(
        flyingTransformations(en, i)?.fly.map((x) => x.palace),
        `palace ${i}`,
      ).toEqual(flyingTransformations(zh, i)?.fly.map((x) => x.palace));
    expect(flyingTransformations(zh, 12)).toBeNull();
  });

  it('is not drawn unless asked, and then one group of line and mark per 四化', () => {
    expect(layer(build(zh), 'flying')).toBeUndefined();
    const s = build(zh, { flyFrom: 4 });
    const groups = (layer(s, 'flying')?.nodes ?? []) as GroupNode[];
    expect(groups.map((g) => g.key)).toEqual([
      'ziwei.flying.lu',
      'ziwei.flying.quan',
      'ziwei.flying.ke',
      'ziwei.flying.ji',
    ]);
    expect(groups.map((g) => g.children[0]?.type)).toEqual(['line', 'circle', 'line', 'line']);
    expect(groups.every((g) => g.links?.[0] === 'ziwei.palace.午')).toBe(true);
  });
});

describe('golden files', () => {
  const cases: [string, () => ReturnType<typeof build>, readonly (typeof THEMES)[number][]][] = [
    ['ziwei-zh-CN', () => build(zh), THEMES],
    ['ziwei-zh-TW', () => build(tw), ['light']],
    ['ziwei-en', () => build(en), ['light']],
    ['ziwei-zh-CN-vertical', () => build(zh, { layout: 'vertical' }), ['light']],
    ['ziwei-zh-CN-decadal-gods', () => build(zh, { period: 'decadal', density: 'full' }), ['dark']],
  ];
  for (const [name, make, themes] of cases)
    for (const theme of themes)
      it(`${name} in the ${theme} theme`, async () => {
        const svg = sceneToSvg(make(), { mode: 'file', theme });
        await expect(svg).toMatchFileSnapshot(join(GOLDEN, `${name}.${theme}.svg`));
        expect(sceneToSvg(make(), { mode: 'file', theme })).toBe(svg); // same input, same bytes
      });
});

describe('what the file says', () => {
  it('stays in the closed vocabulary: no script, handler, link, image, style, data attribute or comment', () => {
    const vb = `0 0 ${4 * ZIWEI_CELL_W} ${4 * ZIWEI_CELL_H}`;
    for (const make of [
      () => build(zh),
      () => build(en, { layout: 'vertical' }),
      () => build(tw, { density: 'full', flyFrom: 4, period: 'yearly' }),
      () => build(zh, { density: 'glyphs' }),
    ])
      for (const theme of THEMES)
        expectClosedSvg(sceneToSvg(make(), { mode: 'file', theme }), vb, theme);
  });

  it('carries the redacted label in the title only, and escapes a hostile one', () => {
    const s = build(zh, { label: 'Person A' });
    expect(s.title).toBe('紫微斗数命盘: Person A');
    expect(texts(s).some((n) => n.text.includes('Person A'))).toBe(false);
    const hostile = '</title><script>alert("a&b")</script>';
    const svg = sceneToSvg(build(zh, { label: hostile }), { mode: 'file', theme: 'light' });
    expect(svg).not.toContain('<script');
    expect(svg).toContain('&lt;/title&gt;&lt;script&gt;alert(&quot;a&amp;b&quot;)&lt;/script&gt;');
    const refused = (label: string) => {
      try {
        sceneToSvg(build(zh, { label }), { mode: 'file', theme: 'light' });
      } catch (e) {
        return (e as SceneError).code;
      }
      return null;
    };
    expect(refused('A‮B')).toBe('bad_text');
    expect(refused('x'.repeat(10 * 1024 * 1024))).toBe('too_large');
  });

  it('escapes a hostile star name that came in the payload', () => {
    const p = structuredClone(zh);
    const star = p.astrolabe.palaces[4]?.majorStars[0];
    if (star) star.name = '<script>x</script>';
    const svg = sceneToSvg(build(p, { layout: 'vertical' }), { mode: 'file', theme: 'light' });
    expect(svg).not.toContain('<script');
    expect(svg).toContain('&lt;');
  });
});

describe('the biggest charts', () => {
  const births: [string, 'male' | 'female'][] = [];
  for (let n = 0; n < 24; n++)
    births.push([
      `${1960 + ((n * 7) % 60)}-${String(1 + ((n * 5) % 12)).padStart(2, '0')}-${String(1 + ((n * 11) % 28)).padStart(2, '0')}T${String((n * 5) % 24).padStart(2, '0')}:20:00+08:00`,
      n % 2 ? 'male' : 'female',
    ]);

  // shortcut: width of a text is estimated (a CJK character is one em, anything else 0.6); a real font may differ a little.
  const CJK = /[⺀-鿿豈-﫿＀-￯　-〿]/;
  const adv = (s: string, size: number) =>
    [...s].reduce((w, c) => w + (CJK.test(c) ? size : 0.6 * size), 0);
  type Box = { x0: number; x1: number; y0: number; y1: number; key: string };
  const box = (n: TextNode): Box => {
    const w = adv(n.text, n.size);
    if (n.rotate)
      return { x0: n.x - 0.2 * n.size, x1: n.x + 0.85 * n.size, y0: n.y, y1: n.y + w, key: n.key };
    const x0 = n.anchor === 'middle' ? n.x - w / 2 : n.anchor === 'end' ? n.x - w : n.x;
    return { x0, x1: x0 + w, y0: n.y - 0.85 * n.size, y1: n.y + 0.2 * n.size, key: n.key };
  };
  const cellOf = (key: string) => {
    const b = key.split('.')[2] as string;
    const [row, col] = ZIWEI_PALACE_CELL[
      ('子丑寅卯辰巳午未申酉戌亥'.indexOf(b) + 10) % 12
    ] as readonly [number, number];
    return { x0: (col - 1) * ZIWEI_CELL_W, y0: (row - 1) * ZIWEI_CELL_H };
  };

  it('keep every text inside its cell and clear of every other text, in all three languages and both layouts', async () => {
    for (const [dt, g] of births)
      for (const language of ['zh-CN', 'zh-TW', 'en'] as const) {
        const p = await ziweiFacts(input(dt, g), { language });
        for (const layout of ['horizontal', 'vertical'] as const)
          for (const period of ['natal', 'yearly'] as const) {
            const s = build(p, { layout, period, density: 'full' });
            const perCell = new Map<string, Box[]>();
            const add = (cellKey: string, n: SceneNode) => {
              if (n.type === 'text')
                perCell.set(cellKey, [...(perCell.get(cellKey) ?? []), box(n)]);
              if (n.type === 'g') for (const c of n.children) add(cellKey, c);
            };
            for (const n of layer(s, 'palaces')?.nodes ?? []) add(n.key, n);
            for (const n of layer(s, 'stars')?.nodes ?? [])
              add((n as GroupNode).links?.[0] as string, n);
            for (const [cell, boxes] of perCell) {
              const c = cellOf(cell);
              const where = `${dt} ${language} ${layout} ${period} ${cell}`;
              for (const b of boxes) {
                expect(b.x0, `${where} ${b.key} left`).toBeGreaterThanOrEqual(c.x0 + 1);
                expect(b.x1, `${where} ${b.key} right`).toBeLessThanOrEqual(
                  c.x0 + ZIWEI_CELL_W - 1,
                );
                expect(b.y0, `${where} ${b.key} top`).toBeGreaterThanOrEqual(c.y0);
                expect(b.y1, `${where} ${b.key} bottom`).toBeLessThanOrEqual(c.y0 + ZIWEI_CELL_H);
              }
              for (const [i, a] of boxes.entries())
                for (const b of boxes.slice(i + 1))
                  expect(
                    a.x0 + 1 < b.x1 && b.x0 + 1 < a.x1 && a.y0 + 1 < b.y1 && b.y0 + 1 < a.y1,
                    `${where}: ${a.key} overlaps ${b.key}`,
                  ).toBe(false);
            }
          }
      }
  }, 120_000);

  it('stay far below the limit of 5,000 nodes, with everything on', async () => {
    let most = 0;
    for (const [dt, g] of births.slice(0, 8)) {
      const p = await ziweiFacts(input(dt, g), { language: 'zh-CN' });
      const s = build(p, { layout: 'vertical', density: 'full', flyFrom: 0 });
      most = Math.max(most, all(s).length);
      expect(sceneToSvg(s, { mode: 'file', theme: 'print' }).length).toBeLessThan(200_000);
    }
    expect(most).toBeLessThanOrEqual(MAX_NODES);
    expect(most).toBeLessThan(1500);
  });
});
