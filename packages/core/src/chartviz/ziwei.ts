// The 紫微斗数 chart as a scene (ADR-0065): the classic 4x4 grid, twelve palaces around the edge (巳午未申 across the
// top, 寅丑子亥 along the bottom, as the screen grid), the summary in the centre 2x2. Each cell holds the 主星 large
// with 亮度 as text and the 四化 as a character AND a tone, 辅星 and 杂曜 smaller, the 大限 age range and the 长生
// twelve-god in the corners, the palace role and 干支 at the base, and text marks for 命宫, 身宫 and 来因宫.
// The builder only reads the payload (it never places a star), takes no entity name (`label` is already redacted) and
// writes nothing but names and calculated facts: no judgement of any kind (P2). Keys are language independent
// (`ziwei.palace.午`, `ziwei.star.紫微`, `ziwei.mutagen.ji`); a payload from before the keys existed still draws,
// with the star name as its key. `layout: 'vertical'` sets each star name in a column with a fixed step per
// character (a CJK character is one em), never `writing-mode`, so outlines can replace the text later (M7.6).
// A name in Latin letters (the English payload) is not stacked: it stays a horizontal line in both layouts.
import type { ZiweiPalace, ZiweiPayload, ZiweiStar } from '../providers/ziwei.js';
import { wrapText } from './header.js';
import {
  type Density,
  type GroupNode,
  type LineNode,
  makeScene,
  type Role,
  type Scene,
  type SceneNode,
  type TextNode,
} from './scene.js';
import { type ChartStyle, layoutOf, styled, withLabels } from './style.js';
import { termProp, ZIWEI_HUA } from './terms.js';
import type { Tone } from './tones.js';

export const ZIWEI_PERIODS = [
  'natal',
  'decadal',
  'age',
  'yearly',
  'monthly',
  'daily',
  'hourly',
] as const;
/** What the palaces show: the natal roles, or the roles and the 四化 of a 大限 / 小限 / 流年 / 流月 / 流日 / 流时. */
export type ZiweiPeriodName = (typeof ZIWEI_PERIODS)[number];
export type MutagenKind = 'lu' | 'quan' | 'ke' | 'ji';
const KINDS: readonly MutagenKind[] = ['lu', 'quan', 'ke', 'ji'];

export const ZIWEI_CELL_W = 176;
export const ZIWEI_CELL_H = 208;
/** Grid cell (row, column; 1-4) of each palace by `index` (0 is 寅 … 11 is 丑): the same table as the screen grid. */
export const ZIWEI_PALACE_CELL: readonly (readonly [number, number])[] = [
  [4, 1],
  [3, 1],
  [2, 1],
  [1, 1],
  [1, 2],
  [1, 3],
  [1, 4],
  [2, 4],
  [3, 4],
  [4, 4],
  [4, 3],
  [4, 2],
];
const BRANCH = '子丑寅卯辰巳午未申酉戌亥';
/** 阳 heavenly stems (甲 丙 戊 庚 壬). */
const STEM_YANG = '甲丙戊庚壬';
/** The earthly branch of palace `index` (0 is 寅). */
export const palaceBranch = (index: number): string => BRANCH[(index + 2) % 12] ?? '';
const palaceKey = (index: number) => `ziwei.palace.${palaceBranch(index)}`;

const mod12 = (n: number) => ((n % 12) + 12) % 12;
/**
 * 三方四正 of a palace by index: the palace itself, its opposite 对宫 (+6) and the two 三合 trines (+4 and -4), as
 * indexes. Pure arithmetic on the twelve positions; the chart's own stars decide nothing here.
 */
export function sanFangSiZheng(index: number): [number, number, number, number] {
  if (!Number.isInteger(index)) throw new RangeError('a palace index is a whole number');
  const i = mod12(index);
  return [i, mod12(i + 6), mod12(i + 4), mod12(i - 4)];
}

type StarKind = 'majorStars' | 'minorStars' | 'adjectiveStars';
const STAR_KINDS: readonly StarKind[] = ['majorStars', 'minorStars', 'adjectiveStars'];
/** A star's language independent key; a payload from before the keys existed has the name only. */
const starKey = (s: ZiweiStar) => s.key ?? s.name;

/** The palace index each star (by key) sits in. */
function starIndex(payload: ZiweiPayload): Map<string, number> {
  const where = new Map<string, number>();
  payload.astrolabe.palaces.forEach((p, i) => {
    for (const k of STAR_KINDS) for (const s of p[k]) where.set(starKey(s), i);
  });
  return where;
}

export type Flying = {
  /** The palace stem as a zh-CN character. */
  stem: string;
  /** Where the stem's 禄 权 科 忌 land (飞化): the star, the palace it sits in (null if the chart lacks it) and 自化. */
  fly: { kind: MutagenKind; star: string; palace: number | null; self: boolean }[];
};
/**
 * 飞化 of a palace: the 四化 its stem sends, by the table the chart used, to the palaces holding those stars. Null when
 * the payload carries no table or the palace no stem key (a payload from before ADR-0065): nothing is guessed.
 */
export function flyingTransformations(payload: ZiweiPayload, palaceIndex: number): Flying | null {
  const stem = payload.astrolabe.palaces[palaceIndex]?.heavenlyStemKey;
  return stem === undefined ? null : flyingFromStem(payload, stem, palaceIndex);
}
/**
 * The same table logic for a stem that is not the palace's own: a 流年, 流月, 流日 or 流时 stem sends its four 四化 to the
 * natal palaces holding those stars, and `self` is relative to `palaceIndex` (the layer's 命宫). The learners' flow uses it.
 */
export function flyingFromStem(
  payload: ZiweiPayload,
  stem: string,
  palaceIndex: number,
): Flying | null {
  const row = payload.mutagen_table?.stems[stem];
  if (!row) return null;
  const where = starIndex(payload);
  return {
    stem,
    fly: KINDS.map((kind, n) => {
      const star = row[n] ?? '';
      const palace = where.get(star) ?? null;
      return { kind, star, palace, self: palace === palaceIndex };
    }),
  };
}

export type ZiweiStrings = {
  /** The picture's title; the redacted label, when there is one, follows it. */
  title: string;
  /** The first words of the description; the facts follow, then `note`. */
  desc: string;
  /** Says what the picture is: a calculation, not an interpretation. Drawn in the centre and added to the description. */
  note: string;
  /** Between names in a list (`、` or `, `). */
  sep: string;
  /** Text marks on a palace: 命宫, 身宫 and 来因宫 (not colours). */
  soulMark: string;
  bodyMark: string;
  originalMark: string;
  /** Labels of the centre summary. */
  soul: string;
  bodyStar: string;
  fiveElements: string;
  yinYangGender: string;
  lunar: string;
  solar: string;
  time: string;
  ganzhi: string;
  options: string;
  yin: string;
  yang: string;
  male: string;
  female: string;
  yes: string;
  no: string;
  none: string;
  pack: string;
  school: string;
  builtIn: string;
  /** Names of the options used; a key not listed is shown as it is. */
  optionLabels: Readonly<Record<string, string>>;
  /** The period shown. */
  periods: Readonly<Record<ZiweiPeriodName, string>>;
  /** The character drawn for each 四化 (禄 权 科 忌) and the word for a tooltip (化禄 …). */
  mutagen: Readonly<Record<MutagenKind, string>>;
  mutagenName: Readonly<Record<MutagenKind, string>>;
};

export const ZIWEI_STRINGS_EN: ZiweiStrings = {
  title: 'Zi Wei Dou Shu chart',
  desc: 'Zi Wei Dou Shu chart: twelve palaces with their stars and the summary in the centre; A, B, C and D mark Hua Lu, Hua Quan, Hua Ke and Hua Ji.',
  note: 'A calculation, not an interpretation.',
  sep: ', ',
  soulMark: 'Life',
  bodyMark: 'Body',
  originalMark: 'Origin',
  soul: 'Soul star',
  bodyStar: 'Body star',
  fiveElements: 'Five-element class',
  yinYangGender: 'Yin/yang and sex',
  lunar: 'Lunar',
  solar: 'Solar',
  time: 'Hour',
  ganzhi: 'Four pillars',
  options: 'Options',
  yin: 'Yin',
  yang: 'Yang',
  male: 'male',
  female: 'female',
  yes: 'yes',
  no: 'no',
  none: 'none',
  pack: 'pack',
  school: 'school',
  builtIn: 'built in',
  optionLabels: {},
  periods: {
    natal: 'Natal',
    decadal: 'Decade (大限)',
    age: 'Minor limit (小限)',
    yearly: 'Year (流年)',
    monthly: 'Month (流月)',
    daily: 'Day (流日)',
    hourly: 'Hour (流时)',
  },
  // The letters iztro uses in English (A B C D); the tooltip says which 四化 each is.
  mutagen: { lu: 'A', quan: 'B', ke: 'C', ji: 'D' },
  mutagenName: { lu: 'Hua Lu (A)', quan: 'Hua Quan (B)', ke: 'Hua Ke (C)', ji: 'Hua Ji (D)' },
};

export type ZiweiSceneOptions = {
  strings: ZiweiStrings;
  /** `glyphs`: 主星 and 四化 only; `labelled` (default): everything but the 神煞; `full`: also the 神煞 rows. */
  density?: Density;
  /** Star names in horizontal lines (default) or in vertical columns. */
  layout?: 'horizontal' | 'vertical';
  /** The roles and the 四化 shown (default: natal). */
  period?: ZiweiPeriodName;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** Not used: names come from the payload in its own language (the option bag of the Western wheel). */
  language?: string;
  /** 辅星 and 杂曜 (default: on, except for `glyphs`). */
  showMinor?: boolean;
  /** The 神煞 rows 博士 / 将前 / 岁前 (default: on for `full` only). */
  showGods?: boolean;
  /** Draw the 飞化 lines of this palace index (off by default). */
  flyFrom?: number;
  /** The look (ADR-0075): its glyphs, layout and labels. Never changes a calculation. */
  style?: ChartStyle;
};

const round2 = (x: number) => Math.round(x * 100) / 100 + 0;
const CJK = /[⺀-鿿豈-﫿＀-￯　-〿]/;
const isCjk = (s: string) => s.length > 0 && [...s].every((c) => CJK.test(c));
/** Width of a line of text: a CJK character is one em, anything else about 0.6. */
const advance = (s: string, size: number) =>
  [...s].reduce((w, c) => w + (CJK.test(c) ? size : 0.6 * size), 0);
const uniq = (seen: Set<string>, key: string) => {
  let k = key;
  for (let n = 2; seen.has(k); n++) k = `${key}.${n}`;
  seen.add(k);
  return k;
};

type TextExtra = {
  anchor?: TextNode['anchor'];
  weight?: TextNode['weight'] | undefined;
  halo?: Tone;
  rotate?: number;
  label?: string;
  role?: Role;
  term?: string | undefined;
};
const text = (
  key: string,
  s: string,
  x: number,
  y: number,
  size: number,
  tone: Tone,
  extra: TextExtra = {},
): TextNode => ({
  type: 'text',
  key,
  text: s,
  x: round2(x),
  y: round2(y),
  size,
  tone,
  anchor: 'start',
  script: CJK.test(s) ? 'cjk' : 'latin',
  ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined)),
});
const group = (
  key: string,
  children: SceneNode[],
  role: Role,
  extra: Pick<GroupNode, 'label' | 'title' | 'links' | 'term'> = {},
): GroupNode => ({ type: 'g', key, role, children, ...extra });

/** One thing to place in a cell: its box and how to draw it at a corner. */
type Item = { w: number; h: number; draw: (x: number, y: number) => SceneNode };
/** Places items left to right, wrapping at `width`; returns the nodes and the y below the last row. */
function flow(items: Item[], x0: number, y0: number, width: number, gap: number) {
  const nodes: SceneNode[] = [];
  let x = 0;
  let y = 0;
  let rowH = 0;
  for (const it of items) {
    if (x > 0 && x + it.w > width) {
      y += rowH + 2;
      x = 0;
      rowH = 0;
    }
    nodes.push(it.draw(x0 + x, y0 + y));
    x += it.w + gap;
    rowH = Math.max(rowH, it.h);
  }
  return { nodes, bottom: items.length ? y0 + y + rowH : y0 };
}

const SIZE_OF: Readonly<Record<StarKind, number>> = {
  majorStars: 15,
  minorStars: 12,
  adjectiveStars: 10,
};
const MARK_KIND: Readonly<Record<string, MutagenKind>> = {
  禄: 'lu',
  祿: 'lu',
  A: 'lu',
  权: 'quan',
  權: 'quan',
  B: 'quan',
  科: 'ke',
  C: 'ke',
  忌: 'ji',
  D: 'ji',
};
const kindOfLabel = (label: string | undefined): MutagenKind | undefined =>
  label !== undefined && Object.hasOwn(MARK_KIND, label) ? MARK_KIND[label] : undefined;

type Ctx = {
  vertical: boolean;
  strings: ZiweiStrings;
  marks: Map<ZiweiStar, MutagenKind>;
  brightness: boolean;
  seen: Set<string>;
};

/** A star: its name, its 亮度 as text and its 四化 as a character in the tone of the 四化. */
function starItem(c: Ctx, s: ZiweiStar, k: StarKind, inPalace: string): Item {
  const size = SIZE_OF[k];
  const bs = k === 'majorStars' ? 9 : 8;
  const ms = k === 'majorStars' ? 12 : 10;
  const key = uniq(c.seen, `ziwei.star.${starKey(s)}`);
  const kind = c.marks.get(s);
  const br = c.brightness ? (s.brightness ?? '') : '';
  const tone: Tone = k === 'adjectiveStars' ? 'muted' : 'ink';
  const weight = k === 'majorStars' ? ('bold' as const) : undefined;
  const mark = kind ? c.strings.mutagen[kind] : '';
  const markKey = kind ? uniq(c.seen, `ziwei.mutagen.${kind}`) : '';
  const title = [s.name, br && `(${br})`, kind && c.strings.mutagenName[kind]]
    .filter(Boolean)
    .join(' ');
  const wrapNode = (children: SceneNode[]) =>
    group(key, children, 'star', {
      label: s.name,
      title,
      links: [inPalace],
      ...termProp('ziwei-star', s.key),
    });
  const markNode = (x: number, y: number, anchor: 'start' | 'middle') =>
    kind
      ? [
          text(markKey, mark, x, y, ms, `mutagen.${kind}`, {
            anchor,
            weight: 'bold',
            role: 'mark',
            label: c.strings.mutagenName[kind],
            ...termProp('ziwei-hua', ZIWEI_HUA[kind]),
          }),
        ]
      : [];

  // Only a CJK name is set in a column; a name in Latin letters (the English payload) stays a horizontal line.
  if (!c.vertical || !isCjk(s.name)) {
    const nameW = advance(s.name, size);
    const brW = br ? 2 + advance(br, bs) : 0;
    return {
      w: nameW + brW + (kind ? 2 + advance(mark, ms) : 0),
      h: size + 3,
      draw: (x, y) => {
        const base = y + size * 0.85;
        return wrapNode([
          text(`${key}.name`, s.name, x, base, size, tone, { weight, role: 'name' }),
          ...(br
            ? [text(`${key}.brightness`, br, x + nameW + 2, base, bs, 'muted', { role: 'mark' })]
            : []),
          ...markNode(x + nameW + brW + 2, base, 'start'),
        ]);
      },
    };
  }
  // Vertical: a column, one node per character at a fixed step (a CJK character is one em). A brightness that is not
  // CJK stays one upright node of one step.
  const run = (t: string, sz: number) => (isCjk(t) ? [...t].length * sz : sz);
  const stack = (id: string, t: string, cx: number, y: number, sz: number, tn: Tone, r: Role) =>
    (isCjk(t) ? [...t] : [t]).map((ch, i) =>
      text(isCjk(t) ? `${id}.${i}` : id, ch, cx, y + (i + 0.85) * sz, sz, tn, {
        anchor: 'middle',
        role: r,
        ...(weight && r === 'name' ? { weight } : {}),
      }),
    );
  const nameH = run(s.name, size);
  const brH = br ? 2 + run(br, bs) : 0;
  return {
    w: size + 2,
    h: nameH + brH + (kind ? 2 + ms : 0),
    draw: (x, y) => {
      const cx = x + (size + 2) / 2;
      return wrapNode([
        ...stack(`${key}.name`, s.name, cx, y, size, tone, 'name'),
        ...(br ? stack(`${key}.brightness`, br, cx, y + nameH + 2, bs, 'muted', 'mark') : []),
        ...markNode(cx, y + nameH + brH + 2 + ms * 0.85, 'middle'),
      ]);
    },
  };
}

/** The scene of the chart, or null when the payload has no twelve palaces to draw. */
export function buildZiweiScene(payload: ZiweiPayload, options: ZiweiSceneOptions): Scene | null {
  return styled(options.style, () => buildPalaces(payload, options));
}

function buildPalaces(payload: ZiweiPayload, options: ZiweiSceneOptions): Scene | null {
  const a = payload.astrolabe;
  if (a?.palaces?.length !== 12) return null;
  const L = layoutOf(options.style);
  const strings = withLabels(options.strings, 'ziwei', options.style?.labels);
  const density = options.density ?? (L.density as Density | undefined) ?? 'labelled';
  const glyphsOnly = density === 'glyphs';
  const showMinor = options.showMinor ?? !glyphsOnly;
  const showGods = options.showGods ?? density === 'full';
  const period = options.period ?? 'natal';
  const per = period === 'natal' ? undefined : payload.horoscope?.[period];
  const sep = strings.sep;
  const seen = new Set<string>();

  // The 四化 shown: the stars' own marks (natal), or the period's four stars found by name.
  const marks = new Map<ZiweiStar, MutagenKind>();
  const allStars = a.palaces.flatMap((p) => STAR_KINDS.flatMap((k) => p[k]));
  if (per) {
    per.mutagen.forEach((name, n) => {
      const star = allStars.find((s) => s.name === name);
      const kind = KINDS[n];
      if (star && kind) marks.set(star, kind);
    });
  } else {
    for (const s of allStars) {
      const kind = kindOfLabel(s.mutagen);
      if (kind) marks.set(s, kind);
    }
  }
  const ctx: Ctx = {
    vertical: (options.layout ?? L['ziwei.text']) === 'vertical',
    strings,
    marks,
    brightness: !glyphsOnly,
    seen,
  };

  const W = 4 * ZIWEI_CELL_W;
  const H = 4 * ZIWEI_CELL_H;
  const gridNodes: SceneNode[] = [];
  const palaceNodes: SceneNode[] = [];
  const starNodes: SceneNode[] = [];
  const roleOf = (p: ZiweiPalace, i: number) => per?.palaceNames[i] ?? p.name;

  a.palaces.forEach((p, i) => {
    const [row, col] = ZIWEI_PALACE_CELL[i] ?? [1, 1];
    const x0 = (col - 1) * ZIWEI_CELL_W;
    const y0 = (row - 1) * ZIWEI_CELL_H;
    const pk = palaceKey(i);
    const role = roleOf(p, i);
    const ganzhi = `${p.heavenlyStem}${p.earthlyBranch}`;
    gridNodes.push({
      type: 'rect',
      key: `${pk}.frame`,
      role: 'cell',
      x: x0,
      y: y0,
      w: ZIWEI_CELL_W,
      h: ZIWEI_CELL_H,
      tone: 'line.strong',
      fill: 'face',
      width: 1,
    });

    // Corners (top): the 大限 age range and the 长生 twelve-god. Base: marks, then the role and 干支.
    const texts: SceneNode[] = [];
    if (!glyphsOnly) {
      texts.push(
        text(
          `${pk}.range`,
          `${p.decadal.range[0]}-${p.decadal.range[1]}`,
          x0 + 6,
          y0 + 14,
          10,
          'muted',
          {
            role: 'number',
          },
        ),
        text(`${pk}.changsheng`, p.changsheng12, x0 + ZIWEI_CELL_W - 6, y0 + 14, 10, 'muted', {
          anchor: 'end',
          role: 'name',
        }),
      );
    }
    const tags: [string, string, string][] = [];
    if (p.earthlyBranch === a.earthlyBranchOfSoulPalace)
      tags.push(['soul', strings.soulMark, '命宫']);
    if (p.isBodyPalace) tags.push(['body', strings.bodyMark, '身宫']);
    if (p.isOriginalPalace) tags.push(['original', strings.originalMark, '来因宫']);
    let tx = x0 + 6;
    for (const [id, label, name] of tags) {
      texts.push(
        text(`${pk}.mark.${id}`, label, tx, y0 + ZIWEI_CELL_H - 30, 10, 'ink', {
          weight: 'bold',
          role: 'mark',
          ...termProp('ziwei-palace', name),
        }),
      );
      tx += advance(label, 10) + 8;
    }
    texts.push(
      text(`${pk}.role`, role, x0 + 6, y0 + ZIWEI_CELL_H - 8, 13, 'ink', {
        weight: 'bold',
        role: 'name',
      }),
      text(`${pk}.ganzhi`, ganzhi, x0 + ZIWEI_CELL_W - 6, y0 + ZIWEI_CELL_H - 8, 13, 'ink', {
        anchor: 'end',
        role: 'name',
      }),
    );
    // The 神煞 rows sit above the base marks, on one row when the names are short.
    if (showGods) {
      const gods = (): Item[] =>
        (
          [
            ['boshi', p.boshi12],
            ['jiangqian', p.jiangqian12],
            ['suiqian', p.suiqian12],
          ] as const
        ).map(([id, name]) => ({
          w: advance(name, 9),
          h: 11,
          draw: (x, y) => text(`${pk}.${id}`, name, x, y + 9, 9, 'muted', { role: 'name' }),
        }));
      const rows = flow(gods(), 0, 0, ZIWEI_CELL_W - 12, 8).bottom;
      texts.push(
        ...flow(gods(), x0 + 6, y0 + ZIWEI_CELL_H - 42 - rows, ZIWEI_CELL_W - 12, 8).nodes,
      );
    }

    // Stars: 主星 first, then 辅星, then 杂曜, each group on its own rows (or bands of columns).
    let top = y0 + 22;
    const sections: StarKind[] = showMinor ? [...STAR_KINDS] : ['majorStars'];
    for (const k of sections) {
      const items = p[k].map((s) => starItem(ctx, s, k, pk));
      const placed = flow(items, x0 + 6, top, ZIWEI_CELL_W - 12, ctx.vertical ? 3 : 7);
      starNodes.push(...placed.nodes);
      top = placed.bottom + 3;
    }

    const others = sanFangSiZheng(i).slice(1).map(palaceKey);
    const majors = p.majorStars.map((s) => s.name).join(sep);
    palaceNodes.push(
      group(pk, texts, 'palace', {
        label: `${role} ${ganzhi}`,
        title: `${role} ${ganzhi}${majors ? `: ${majors}` : ''}`,
        links: others,
        // The role the palace has in the period shown, by its language independent key (an older payload has none).
        ...termProp('ziwei-palace', per ? per.palaceKeys?.[i] : p.key),
      }),
    );
  });

  // Centre: the summary in the 2x2 in the middle.
  const cx0 = ZIWEI_CELL_W;
  const cy0 = ZIWEI_CELL_H;
  const cw = 2 * ZIWEI_CELL_W;
  const ch = 2 * ZIWEI_CELL_H;
  const yearStem = String(
    (a.rawDates?.chineseDate as { yearly?: string[] } | undefined)?.yearly?.[0] ?? '',
  );
  const yang = STEM_YANG.includes(yearStem);
  const yinYang = yearStem ? (yang ? strings.yang : strings.yin) : '';
  const sex = payload.gender_used === 'male' ? strings.male : strings.female;
  // "阳女" has no space; "Yang female" needs one (a caller may already have put it at the end of the word).
  const yinYangSex = `${yinYang}${yinYang && !isCjk(yinYang) && !/\s$/.test(yinYang) ? ' ' : ''}${sex}`;
  const heading = per
    ? `${strings.periods[period]} ${per.heavenlyStem}${per.earthlyBranch}`
    : strings.periods.natal;
  const lines: [string, string][] = [
    ['soul', `${strings.soul}: ${a.soul}`],
    ['body', `${strings.bodyStar}: ${a.body}`],
    ['five', `${strings.fiveElements}: ${a.fiveElementsClass}`],
  ];
  if (!glyphsOnly)
    lines.push(
      ['yinyang', `${strings.yinYangGender}: ${yinYangSex}`],
      ['lunar', `${strings.lunar}: ${a.lunarDate}`],
      ['solar', `${strings.solar}: ${a.solarDate}`],
      ['time', `${strings.time}: ${a.time} ${a.timeRange}`],
      ['ganzhi', `${strings.ganzhi}: ${a.chineseDate}`],
    );
  // A line wider than the centre (the English four pillars with a bilingual label) goes on a second line instead of
  // running into the palace beside it (review P3); the estimate is the one the header uses.
  const roomW = 2 * ZIWEI_CELL_W - 28;
  const physical = lines.flatMap(([id, s]) =>
    wrapText(s, 12, roomW).map((part, n): [string, string] => [
      n === 0 ? id : `${id}.${n + 1}`,
      part,
    ]),
  );
  const centre: SceneNode[] = [
    {
      type: 'rect',
      key: 'ziwei.centre.frame',
      role: 'cell',
      x: cx0,
      y: cy0,
      w: cw,
      h: ch,
      tone: 'line.strong',
      fill: 'face',
      width: 1,
    },
    text('ziwei.centre.title', strings.title, cx0 + 14, cy0 + 28, 15, 'ink', {
      weight: 'bold',
      role: 'summary',
    }),
    text('ziwei.centre.period', heading, cx0 + 14, cy0 + 48, 12, 'muted', { role: 'summary' }),
    ...physical.map(([id, s], n) =>
      text(`ziwei.centre.${id}`, s, cx0 + 14, cy0 + 76 + n * 18, 12, 'ink', { role: 'summary' }),
    ),
  ];
  if (!glyphsOnly) {
    // The options used, one node per option (a key that does not depend on how long the words are).
    const cd = payload.chart_data;
    const used: [string, string][] = [
      ...Object.entries(payload.options).map(([k, v]): [string, string] => {
        const shown =
          typeof v === 'boolean' ? (v ? strings.yes : strings.no) : String(v ?? strings.none);
        return [
          k,
          `${Object.hasOwn(strings.optionLabels, k) ? strings.optionLabels[k] : k}: ${shown}`,
        ];
      }),
      ...(cd?.school ? [['school', `${strings.school}: ${cd.school}`] as [string, string]] : []),
      ...(cd
        ? [['pack', `${strings.pack}: ${cd.pack ?? strings.builtIn}`] as [string, string]]
        : []),
    ];
    const top = cy0 + 76 + physical.length * 18 + 8;
    centre.push(
      text('ziwei.centre.options', strings.options, cx0 + 14, top + 9, 9, 'muted', {
        weight: 'bold',
        role: 'summary',
      }),
      ...flow(
        used.map(([id, s]) => ({
          w: advance(s, 9),
          h: 12,
          draw: (x, y) =>
            text(`ziwei.centre.option.${id}`, s, x, y + 9, 9, 'muted', { role: 'summary' }),
        })),
        cx0 + 14,
        top + 14,
        cw - 28,
        10,
      ).nodes,
    );
  }
  centre.push(
    text('ziwei.centre.note', strings.note, cx0 + 14, cy0 + ch - 12, 9, 'muted', {
      role: 'summary',
    }),
  );

  // 飞化 lines of one palace, behind an option.
  const flying: SceneNode[] = [];
  const fly =
    options.flyFrom === undefined ? null : flyingTransformations(payload, options.flyFrom);
  if (fly && options.flyFrom !== undefined) {
    const mid = (i: number) => {
      const [r, c] = ZIWEI_PALACE_CELL[i] ?? [1, 1];
      return {
        x: (c - 1) * ZIWEI_CELL_W + ZIWEI_CELL_W / 2,
        y: (r - 1) * ZIWEI_CELL_H + ZIWEI_CELL_H / 2,
      };
    };
    const from = mid(options.flyFrom);
    const STYLE: Record<MutagenKind, { width: number; dash?: readonly number[] }> = {
      lu: { width: 2 },
      quan: { width: 2, dash: [9, 4] },
      ke: { width: 2, dash: [2, 4] },
      ji: { width: 3.5 },
    };
    fly.fly.forEach((f, n) => {
      if (f.palace === null) return;
      const to = mid(f.palace);
      const key = `ziwei.flying.${f.kind}`;
      const shape: SceneNode = f.self
        ? {
            type: 'circle',
            key: `${key}.self`,
            cx: from.x,
            cy: from.y,
            r: 16 + n * 4,
            tone: `mutagen.${f.kind}`,
            ...STYLE[f.kind],
          }
        : ({
            type: 'line',
            key: `${key}.line`,
            x1: from.x,
            y1: from.y,
            x2: to.x,
            y2: to.y,
            tone: `mutagen.${f.kind}`,
            ...STYLE[f.kind],
          } satisfies LineNode);
      flying.push(
        group(
          key,
          [
            shape,
            text(
              `${key}.mark`,
              strings.mutagen[f.kind],
              to.x - 24 + n * 16,
              to.y + 18,
              13,
              `mutagen.${f.kind}`,
              {
                anchor: 'middle',
                weight: 'bold',
                halo: 'face',
                role: 'mark',
              },
            ),
          ],
          'flying',
          {
            label: strings.mutagenName[f.kind],
            links: [palaceKey(options.flyFrom as number), palaceKey(f.palace)],
            ...termProp('ziwei-hua', ZIWEI_HUA[f.kind]),
          },
        ),
      );
    });
  }

  const title = options.label ? `${strings.title}: ${options.label}` : strings.title;
  const facts = a.palaces
    .map(
      (p, i) =>
        `${roleOf(p, i)} ${p.heavenlyStem}${p.earthlyBranch}: ${p.majorStars.map((s) => s.name).join(sep) || strings.none}`,
    )
    .join('; ');
  const desc = [
    strings.desc,
    `${strings.soul}: ${a.soul}; ${strings.bodyStar}: ${a.body}; ${facts}.`.slice(0, 1700),
    strings.note,
  ].join(' ');
  return makeScene({
    width: W,
    height: H,
    title,
    desc,
    density,
    layers: [
      {
        name: 'background',
        nodes: [
          {
            type: 'rect',
            key: 'ziwei.background',
            role: 'background',
            x: 0,
            y: 0,
            w: W,
            h: H,
            tone: 'paper',
            fill: 'paper',
            width: 1,
          },
        ],
      },
      { name: 'grid', nodes: gridNodes },
      { name: 'palaces', nodes: palaceNodes },
      { name: 'stars', nodes: starNodes },
      { name: 'centre', nodes: centre },
      { name: 'flying', nodes: flying },
    ],
  });
}
