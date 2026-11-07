// The 八字 pictures as scenes (ADR-0067; the model of the screen pictures of ADR-0063, now exportable).
// 1. `buildBaziPillarsScene`: four pillar columns (年 月 日 时, or 时日月年 with `order: 'rtl'`) with the rows 十神, 天干, 地支,
//    藏干 (and 纳音, 十二长生 when the chart has them), the ten 大运 with the one holding the as-of date outlined AND marked
//    with a word, and the five element counts as bars. The 日主 is the pillar whose 十神 reads 日主, in a heavier frame.
// 2. `buildBaziSkyScene`: the 天体图 ring, the Sun, the Moon and the five planets of the Western chart on the 12 month
//    branches and the 24 节气 in the Chinese south-up layout (the geometry is `bazi-sky.ts`).
// Both read the payload only, take no entity name (`label` is already redacted), and state positions and counts: no 强弱, no
// good or bad (P2). Colour is never the only cue: every element is also written as its character. 真太阳时 prints only
// that it is used, never the shift it made (open item N9). Keys are language independent (`bazi.pillar.day`, `bazi.god.七杀`,
// `bazi.dayun.3`, `bazi.element.wood`, `bazi.sky.body.sun`, `bazi.sky.term.立春`); a repeated 十神 gets `.2`, `.3` in
// year, month, day, hour, 大运 order whatever the display order is.
import { toTraditional } from '../i18n/hant.js';
import type { BaziPayload, Element } from '../providers/bazi.js';
import { elementIn, tenGodIn } from '../providers/bazi-render.js';
import { solarTermEn } from '../providers/lunar-render.js';
import type { WesternPayload } from '../providers/western.js';
import { DEFAULT_WESTERN_DATA } from '../providers/western-defaults.js';
import {
  baziSkyRows,
  MONTH_BRANCHES,
  SKY_R,
  SOLAR_TERMS,
  sectorStart,
  skyAngle,
  termLongitude,
} from './bazi-sky.js';
import {
  CX,
  CY,
  layoutBodies,
  polar,
  radialLabel,
  SIZE,
  sectorPath,
  shortName,
} from './geometry.js';
import { glyphPath, glyphStroke, hasGlyph } from './glyphs.js';
import {
  type Density,
  type GroupNode,
  makeScene,
  type Role,
  type Scene,
  type SceneNode,
  type TextNode,
} from './scene.js';
import { type ChartStyle, layoutOf, styled, withLabels } from './style.js';
import { bodyTermProp, termProp } from './terms.js';
import type { Tone } from './tones.js';

export type BaziStrings = {
  /** The pictures' titles; the redacted label, when there is one, follows. */
  title: string;
  desc: string;
  skyTitle: string;
  skyDesc: string;
  /** Says what the picture is: a calculation, not an interpretation. Drawn at the foot and added to the description. */
  note: string;
  /** Between names in a list (`、` or `, `). */
  sep: string;
  /** The column heads: 年 月 日 时. */
  positions: Readonly<Record<'year' | 'month' | 'day' | 'hour', string>>;
  /** The row labels (short: the label column is 84 units wide). */
  rowTenGod: string;
  rowStem: string;
  rowBranch: string;
  rowHidden: string;
  rowNayin: string;
  rowStage: string;
  /** The 大运 caption (`大运`), the direction words, `start age`, `age` (虚岁) and the word on the current cycle. */
  luck: string;
  forward: string;
  backward: string;
  startAge: string;
  age: string;
  current: string;
  /** Caption of the bars: counts of the eight visible characters, the count with 藏干 in brackets. */
  elements: string;
  /** Printed when 真太阳时 was used. Never the shift. */
  trueSolar: string;
  /** One statement for each option that is not the default. */
  lateZi: string;
  jieDay: string;
  yunMinute: string;
  /** Sky foot lines; `{sun}`, `{branch}`, `{from}`, `{to}`, `{degrees}`, `{sector}`, `{pillar}` are filled in. */
  sunLine: string;
  sidereal: string;
  differs: string;
};

export const BAZI_STRINGS_EN: BaziStrings = {
  title: 'Four Pillars (BaZi) chart',
  desc: 'Four Pillars chart: the year, month, day and hour pillars with their ten gods and hidden stems, the ten luck cycles and the five element counts.',
  skyTitle: 'Sky at birth (BaZi ring)',
  skyDesc:
    'Sky at birth: the Sun, the Moon and the five planets on a ring of the twelve month branches and the 24 solar terms, south at the top.',
  note: 'A calculation, not an interpretation.',
  sep: ', ',
  positions: { year: 'Year', month: 'Month', day: 'Day', hour: 'Hour' },
  rowTenGod: 'Ten god',
  rowStem: 'Stem',
  rowBranch: 'Branch',
  rowHidden: 'Hidden',
  rowNayin: 'Nayin',
  rowStage: 'Stage',
  luck: 'Luck cycles (大运)',
  forward: 'forward',
  backward: 'backward',
  startAge: 'start age',
  age: 'Age',
  current: 'Current',
  elements: 'Five elements: count (with hidden stems)',
  trueSolar: 'True solar time is used.',
  lateZi: 'The late 子 hour counts as the next day.',
  jieDay: 'The month changes at the start of the 节 day.',
  yunMinute: 'The luck start is counted to the minute.',
  sunLine: '{sun}: {branch} sector, {from} to {to}',
  sidereal: 'Sidereal moved to tropical (ayanamsa {degrees}°)',
  differs: 'Sun sector {sector}; month pillar {pillar}.',
};

export type BaziSceneOptions = {
  strings: BaziStrings;
  /** `glyphs`: characters only (no row labels, glosses, ten gods of the hidden stems, ages or years); else everything. */
  density?: Density;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** `zh-CN` (default), `zh-TW` (Traditional, 丑 stays 丑) or `en` (ten gods and elements gain their English gloss). */
  language?: string;
  /** Pillars only: columns 年 月 日 时 (default) or 时 日 月 年. */
  order?: 'ltr' | 'rtl';
  /** Pillars only: an ISO date; the 大运 holding its calendar year is marked. Default: the chart's own 流年 cycle. */
  asOf?: string;
  /** The look (ADR-0075): its glyphs, layout and labels. Never changes a calculation. */
  style?: ChartStyle;
};

type Lang = 'zh-CN' | 'zh-TW' | 'en';
const langOf = (l: string | undefined): Lang =>
  l === undefined
    ? 'zh-CN'
    : /^zh-(tw|hk|mo|hant)/i.test(l)
      ? 'zh-TW'
      : /^zh/i.test(l)
        ? 'zh-CN'
        : 'en';
// The converter reads 丑 as 醜 (ugly); in 八字 it is only ever the branch 丑, written the same in Traditional.
const zh = (s: string, lang: Lang) =>
  lang === 'zh-TW' ? toTraditional(s).replaceAll('醜', '丑') : s;
/** `七杀 (Seven Killings)` is two lines, `七杀` and `Seven Killings`; a name without a gloss is one. */
const split = (s: string): string[] => {
  const m = /^(.*?) \((.*)\)$/.exec(s);
  return m ? [m[1] as string, m[2] as string] : [s];
};
const godLines = (name: string, lang: Lang) =>
  lang === 'en' ? split(tenGodIn(name, 'en')) : [zh(name, lang)];
const elementText = (e: Element, lang: Lang) => (lang === 'en' ? elementIn(e, 'en') : e);
const fill = (template: string, vars: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (m, k: string) =>
    Object.hasOwn(vars, k) ? (vars[k] as string) : m,
  );

export const BAZI_ELEMENT_KEY: Readonly<Record<Element, string>> = {
  木: 'wood',
  火: 'fire',
  土: 'earth',
  金: 'metal',
  水: 'water',
};
const ELEMENT_TONE: Readonly<Record<Element, Tone>> = {
  木: 'element.wood',
  火: 'element.fire',
  土: 'element.earth',
  金: 'element.metal',
  水: 'element.water',
};
const toneOf = (e: Element): Tone => ELEMENT_TONE[e] ?? 'ink';

const round2 = (x: number) => Math.round(x * 100) / 100 + 0;
const CJK = /[⺀-鿿豈-﫿＀-￯　-〿]/;
type TextExtra = {
  anchor?: TextNode['anchor'];
  weight?: TextNode['weight'];
  halo?: Tone;
  dy?: number;
  rotate?: number;
  role?: Role;
  label?: string;
  title?: string;
  links?: readonly string[];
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
  role: Role,
  children: SceneNode[],
  extra: Pick<GroupNode, 'label' | 'title' | 'links' | 'term'> = {},
): GroupNode => ({ type: 'g', key, role, children, ...extra });
const background = (key: string, w: number, h: number): SceneNode => ({
  type: 'rect',
  key,
  role: 'background',
  x: 0,
  y: 0,
  w,
  h,
  tone: 'paper',
  fill: 'paper',
  width: 1,
});
const uniq = (seen: Set<string>, key: string) => {
  let k = key;
  for (let n = 2; seen.has(k); n++) k = `${key}.${n}`;
  seen.add(k);
  return k;
};

const POSITIONS = ['year', 'month', 'day', 'hour'] as const;
/** The word each row head of the pillars picture is (the term `bazi-concept:<word>`). */
const ROW_CONCEPT: Readonly<Record<string, string>> = {
  god: '十神',
  stem: '天干',
  branch: '地支',
  hidden: '藏干',
  nayin: '纳音',
  twelve_stage: '十二长生',
};
type Position = (typeof POSITIONS)[number];
/** The luck strip holds at most this many cycles (two rows of five); the provider gives ten. */
const MAX_CYCLES = 10;

// Layout of the pillars picture, in scene units.
const W = 652;
const MARGIN = 16;
const COL0 = 100;
const COL_W = 128;
const COL_GAP = 8;
const CELL_W = 116;
const CELL_GAP = 10;

/** The cycle marked as the current one: the chart's own 流年 cycle, or the one holding the calendar year of `asOf`. */
function currentCycle(payload: BaziPayload, asOf: string | undefined): number | null {
  if (asOf === undefined) return payload.liu_nian?.da_yun_index ?? null;
  // shortcut: the calendar year, not the 立春 year, so within weeks of 立春 it can differ from the chart's own 流年; pass nothing for that.
  const year = Number(/^(\d{4})-/.exec(asOf)?.[1]);
  const i = payload.da_yun.cycles.findIndex((c) => c.start_year <= year && year <= c.end_year);
  return i < 0 ? null : i;
}

/** The pillars picture, or null when the payload has no four pillars. */
export function buildBaziPillarsScene(
  payload: BaziPayload,
  options: BaziSceneOptions,
): Scene | null {
  return styled(options.style, () => buildPillars(payload, options));
}

function buildPillars(payload: BaziPayload, options: BaziSceneOptions): Scene | null {
  const pillars = payload?.pillars;
  if (!pillars || POSITIONS.some((k) => !pillars[k])) return null;
  const L = layoutOf(options.style);
  const strings = withLabels(options.strings, 'bazi', options.style?.labels);
  const lang = langOf(options.language);
  const density = options.density ?? (L.density as Density | undefined) ?? 'labelled';
  const plain = density === 'glyphs';
  const sep = strings.sep;
  const order: readonly Position[] =
    (options.order ?? L['bazi.order']) === 'rtl' ? [...POSITIONS].reverse() : POSITIONS;
  const cycles = (payload.da_yun?.cycles ?? []).slice(0, MAX_CYCLES);
  const now = currentCycle(payload, options.asOf);

  // Keys first, in year, month, day, hour, 大运 order, so they do not depend on the display order.
  const seen = new Set<string>();
  const godKey = (name: string) => uniq(seen, `bazi.god.${name}`);
  const keys = Object.fromEntries(
    POSITIONS.map((k) => {
      const p = pillars[k];
      const hidden = p.hidden_stems.map((_, i) => {
        const g = p.ten_gods_hidden[i];
        return g ? godKey(g) : '';
      });
      return [k, { god: godKey(p.ten_god_stem), hidden }];
    }),
  ) as Record<Position, { god: string; hidden: string[] }>;
  const cycleGodKeys = cycles.map((c) => godKey(c.ten_god_stem));

  const en = lang === 'en';
  const godN = plain ? 0 : en ? 2 : 1;
  const extras = [
    ['nayin', strings.rowNayin],
    ['twelve_stage', strings.rowStage],
  ] as const;
  const extraRows = extras.filter(([f]) => POSITIONS.some((k) => pillars[k][f]));
  const maxHidden = Math.max(0, ...POSITIONS.map((k) => pillars[k].hidden_stems.length));
  const hiddenStep = !plain && en ? 30 : 22;

  // Row tops, the same for every column.
  let y = 50;
  const godTop = y;
  y += godN ? 8 + godN * 14 : 0;
  const stemTop = y;
  y += 64;
  const branchTop = y;
  y += 64;
  const hiddenTop = y;
  y += maxHidden * hiddenStep + 4;
  const extraTop = extraRows.map((_, i) => y + i * 20);
  y += extraRows.length * 20;
  const frameBottom = y + 6;

  const pillarNodes: SceneNode[] = [];
  order.forEach((k, col) => {
    const p = pillars[k];
    const x0 = COL0 + col * (COL_W + COL_GAP);
    const cx = x0 + COL_W / 2;
    const key = `bazi.pillar.${k}`;
    const day = k === 'day';
    const name = strings.positions[k];
    const partKeys = [
      `${key}.stem`,
      `${key}.branch`,
      ...p.hidden_stems.map((_, i) => `${key}.hidden.${i}`),
    ];
    const kids: SceneNode[] = [
      {
        type: 'rect',
        key: `${key}.frame`,
        role: 'cell',
        x: x0,
        y: 40,
        w: COL_W,
        h: frameBottom - 40,
        tone: day ? 'ink' : 'line.strong',
        fill: day ? 'fill.sign.alt' : 'face',
        width: day ? 3 : 1,
      },
      text(`${key}.name`, name, cx, 28, 14, day ? 'ink' : 'muted', {
        anchor: 'middle',
        role: 'name',
        ...(day ? { weight: 'bold' as const } : {}),
      }),
    ];
    if (godN) {
      const lines = godLines(p.ten_god_stem, lang);
      kids.push(
        group(
          keys[k].god,
          'name',
          lines.map((l, i) =>
            text(
              `${keys[k].god}.${i}`,
              l,
              cx,
              godTop + 18 + i * 14,
              i === 0 ? 14 : 10,
              i === 0 ? 'ink' : 'muted',
              {
                anchor: 'middle',
                ...(day && i === 0 ? { weight: 'bold' as const } : {}),
              },
            ),
          ),
          { label: lines[0] as string, links: [key], ...termProp('bazi-ten-god', p.ten_god_stem) },
        ),
      );
    }
    for (const [part, top, ch, el] of [
      ['stem', stemTop, p.stem, p.stem_element],
      ['branch', branchTop, p.branch, p.branch_element],
    ] as const) {
      const pk = `${key}.${part}`;
      kids.push(
        group(
          pk,
          'pillar',
          [
            text(`${pk}.char`, zh(ch, lang), cx, top + 38, 38, toneOf(el), {
              anchor: 'middle',
              role: 'glyph',
            }),
            text(`${pk}.element`, elementText(el, lang), cx, top + 56, 12, toneOf(el), {
              anchor: 'middle',
              role: 'name',
              ...termProp('bazi-element', el),
            }),
          ],
          {
            label: zh(ch, lang),
            links: [key],
            ...termProp(part === 'stem' ? 'bazi-stem' : 'bazi-branch', ch),
          },
        ),
      );
    }
    p.hidden_stems.forEach((h, i) => {
      const hk = `${key}.hidden.${i}`;
      const top = hiddenTop + i * hiddenStep;
      const god = p.ten_gods_hidden[i];
      const gk = keys[k].hidden[i] as string;
      const g = plain || !god ? [] : godLines(god, lang);
      kids.push(
        group(
          hk,
          'pillar',
          [
            text(`${hk}.char`, zh(h, lang), x0 + 10, top + 16, 16, 'ink', { role: 'glyph' }),
            // The ten god of a hidden stem is a node of its own, so a glossary can reach it.
            ...(g.length
              ? [
                  group(
                    gk,
                    'name',
                    g.map((l, n) =>
                      text(
                        `${gk}.${n}`,
                        l,
                        x0 + (n === 0 ? 32 : 10),
                        top + 16 + n * 12,
                        n === 0 ? 12 : 10,
                        n === 0 ? 'ink' : 'muted',
                      ),
                    ),
                    { label: g[0] as string, links: [hk], ...termProp('bazi-ten-god', god) },
                  ),
                ]
              : []),
          ],
          {
            label: zh(h, lang),
            links: [key, ...(g.length ? [gk] : [])],
            ...termProp('bazi-stem', h),
          },
        ),
      );
    });
    extraRows.forEach(([field], i) => {
      const v = p[field];
      if (v)
        kids.push(
          text(`${key}.${field}`, zh(v, lang), cx, (extraTop[i] as number) + 14, 12, 'muted', {
            anchor: 'middle',
            role: 'name',
            ...termProp(field === 'nayin' ? 'bazi-nayin' : 'bazi-stage', v),
          }),
        );
    });
    pillarNodes.push(
      group(key, 'pillar', kids, {
        label: `${name} ${zh(p.ganzhi, lang)}`,
        title: `${name} ${zh(p.ganzhi, lang)} ${godLines(p.ten_god_stem, lang).join(' ')}`,
        links: [...partKeys, keys[k].god],
        ...termProp('bazi-pillar', k),
      }),
    );
  });
  if (!plain) {
    const labelAt = (id: string, s: string, top: number, dy: number) =>
      text(`bazi.row.${id}`, s, MARGIN, top + dy, 11, 'muted', {
        role: 'name',
        ...termProp('bazi-concept', ROW_CONCEPT[id]),
      });
    pillarNodes.push(
      ...[
        godN ? labelAt('god', strings.rowTenGod, godTop, 18) : null,
        labelAt('stem', strings.rowStem, stemTop, 38),
        labelAt('branch', strings.rowBranch, branchTop, 38),
        maxHidden ? labelAt('hidden', strings.rowHidden, hiddenTop, 16) : null,
        ...extraRows.map(([field, label], i) => labelAt(field, label, extraTop[i] as number, 14)),
      ].filter((n): n is TextNode => n !== null),
    );
  }

  // The 大运 strip: two rows of five cells.
  const cycleTop = frameBottom + 34;
  const cellH = plain ? 64 : en ? 120 : 106;
  const cycleNodes: SceneNode[] = [
    text(
      'bazi.dayun.caption',
      [
        strings.luck,
        payload.da_yun.forward ? strings.forward : strings.backward,
        `${strings.startAge} ${payload.da_yun.start_age}`,
      ].join(' · '),
      MARGIN,
      cycleTop - 12,
      13,
      'ink',
      { weight: 'bold', role: 'name', ...termProp('bazi-concept', '大运') },
    ),
  ];
  cycles.forEach((c, i) => {
    const key = `bazi.dayun.${i}`;
    const x0 = MARGIN + (i % 5) * (CELL_W + CELL_GAP);
    const top = cycleTop + Math.floor(i / 5) * (cellH + 10);
    const cx = x0 + CELL_W / 2;
    const isNow = now === i;
    const lines = plain ? [] : godLines(c.ten_god_stem, lang);
    let ly = top + 28;
    const parts: SceneNode[] = [
      {
        type: 'rect',
        key: `${key}.frame`,
        role: 'cell',
        x: x0,
        y: top,
        w: CELL_W,
        h: cellH,
        tone: isNow ? 'ink' : 'line.strong',
        fill: isNow ? 'fill.sign.alt' : 'face',
        width: isNow ? 3 : 1,
      },
      text(`${key}.ganzhi`, zh(c.ganzhi, lang), cx, ly, 22, 'ink', {
        anchor: 'middle',
        role: 'glyph',
      }),
    ];
    if (lines.length) {
      ly += 18;
      parts.push(
        group(
          cycleGodKeys[i] as string,
          'name',
          lines.map((l, n) =>
            text(
              `${cycleGodKeys[i]}.${n}`,
              l,
              cx,
              ly + n * 13,
              n === 0 ? 13 : 10,
              n === 0 ? 'ink' : 'muted',
              {
                anchor: 'middle',
              },
            ),
          ),
          {
            label: lines[0] as string,
            links: [key],
            ...termProp('bazi-ten-god', c.ten_god_stem),
          },
        ),
      );
      ly += (lines.length - 1) * 13;
    }
    if (!plain) {
      parts.push(
        text(`${key}.age`, `${strings.age} ${c.start_age}–${c.end_age}`, cx, ly + 17, 12, 'muted', {
          anchor: 'middle',
        }),
        text(`${key}.years`, `${c.start_year}–${c.end_year}`, cx, ly + 32, 12, 'muted', {
          anchor: 'middle',
        }),
      );
      ly += 32;
    }
    if (isNow)
      parts.push(
        text(`${key}.now`, strings.current, cx, plain ? top + 50 : ly + 18, 12, 'ink', {
          anchor: 'middle',
          weight: 'bold',
          role: 'mark',
        }),
      );
    cycleNodes.push(
      group(key, 'cycle', parts, {
        label: zh(c.ganzhi, lang),
        title: [
          zh(c.ganzhi, lang),
          godLines(c.ten_god_stem, lang).join(' '),
          `${strings.age} ${c.start_age}–${c.end_age}`,
          `${c.start_year}–${c.end_year}`,
          isNow ? strings.current : '',
        ]
          .filter(Boolean)
          .join(' · '),
        links: [...(cycleGodKeys[i] ? [cycleGodKeys[i] as string] : []), 'bazi.pillar.day.stem'],
        ...termProp('bazi-concept', '大运'),
      }),
    );
  });
  const cyclesBottom = cycleTop + Math.ceil(cycles.length / 5) * (cellH + 10);

  // The five element bars: the count of the eight visible characters, the count with the 藏干 in brackets.
  const barTop = cyclesBottom + 22;
  const visible = payload.element_counts.visible;
  const withHidden = payload.element_counts.with_hidden_stems;
  const total = (Object.values(visible) as number[]).reduce((a, b) => a + b, 0);
  const BAR_X = 120;
  const BAR_W = 360;
  const elementNodes: SceneNode[] = [
    text('bazi.elements.caption', strings.elements, MARGIN, barTop - 12, 13, 'ink', {
      weight: 'bold',
      role: 'name',
      ...termProp('bazi-concept', '五行'),
    }),
  ];
  (Object.keys(BAZI_ELEMENT_KEY) as Element[]).forEach((e, i) => {
    const key = `bazi.element.${BAZI_ELEMENT_KEY[e]}`;
    const top = barTop + i * 26;
    const n = visible[e] ?? 0;
    elementNodes.push(
      group(
        key,
        'bar',
        [
          text(`${key}.name`, elementText(e, lang), MARGIN, top + 13, 13, toneOf(e), {
            weight: 'bold',
            role: 'name',
          }),
          {
            type: 'rect',
            key: `${key}.track`,
            role: 'bar',
            x: BAR_X,
            y: top + 2,
            w: BAR_W,
            h: 14,
            tone: 'line.strong',
            fill: 'face',
            width: 1,
          },
          ...(n > 0 && total > 0
            ? [
                {
                  type: 'rect' as const,
                  key: `${key}.fill`,
                  role: 'bar' as const,
                  x: BAR_X,
                  y: top + 2,
                  w: round2((BAR_W * n) / total),
                  h: 14,
                  tone: toneOf(e),
                  fill: toneOf(e),
                  width: 1,
                },
              ]
            : []),
          text(`${key}.count`, String(n), BAR_X + BAR_W + 12, top + 14, 13, 'ink', {
            role: 'number',
          }),
          text(
            `${key}.hidden`,
            `(${withHidden[e] ?? 0})`,
            BAR_X + BAR_W + 34,
            top + 14,
            12,
            'muted',
            { role: 'number' },
          ),
        ],
        {
          label: elementText(e, lang),
          title: `${elementText(e, lang)} ${n} (${withHidden[e] ?? 0})`,
          ...termProp('bazi-element', e),
        },
      ),
    );
  });

  // Foot: what the options say (never the 真太阳时 shift), then what the picture is.
  const o = payload.options;
  const notes = [
    o.true_solar_time ? strings.trueSolar : '',
    o.late_zi_next_day ? strings.lateZi : '',
    o.jie_boundary === 'day' ? strings.jieDay : '',
    o.yun_method === 'minute' ? strings.yunMinute : '',
    strings.note,
  ].filter(Boolean);
  const footTop = barTop + 5 * 26 + 24;
  const foot = notes.map((s, i) =>
    text(`bazi.foot.${i}`, s, MARGIN, footTop + i * 16, 11, 'muted', { role: 'name' }),
  );
  const H = footTop + (notes.length - 1) * 16 + 14;

  const title = options.label ? `${strings.title}: ${options.label}` : strings.title;
  const facts = POSITIONS.map((k) => `${strings.positions[k]} ${zh(pillars[k].ganzhi, lang)}`).join(
    sep,
  );
  const luck = cycles.map((c) => zh(c.ganzhi, lang)).join(sep);
  const counts = (Object.keys(BAZI_ELEMENT_KEY) as Element[])
    .map((e) => `${elementText(e, lang)} ${visible[e] ?? 0}`)
    .join(sep);
  const desc = [
    strings.desc,
    `${facts}. ${strings.luck}: ${luck}. ${counts}.`.slice(0, 1700),
    ...notes,
  ].join(' ');
  return makeScene({
    width: W,
    height: H,
    title,
    desc,
    density,
    layers: [
      { name: 'background', nodes: [background('bazi.background', W, H)] },
      { name: 'pillars', nodes: [...pillarNodes, ...foot] },
      { name: 'cycles', nodes: cycleNodes },
      { name: 'elements', nodes: elementNodes },
    ],
  });
}

/** A body's name from the Western payload's labels (or the built-in table), in the chart language. */
function bodyName(western: WesternPayload, id: string, lang: Lang): string {
  const labels = western.labels as WesternPayload['labels'] | undefined;
  const names = labels?.bodies[id] ?? DEFAULT_WESTERN_DATA.bodies.find((b) => b.id === id)?.names;
  if (!names) return id;
  const simplified = names['zh-CN'] ?? names.zh;
  const pick =
    lang === 'en'
      ? names.en
      : lang === 'zh-TW'
        ? (names['zh-TW'] ?? (simplified === undefined ? undefined : zh(simplified, lang)))
        : simplified;
  return pick ?? names.en ?? Object.values(names)[0] ?? id;
}

/** Labels closer than this (degrees) are nudged apart (as on the screen ring). */
const MIN_GAP = 11;

/**
 * The 天体图 scene, or null when the Western chart gives no sky (`baziSkyRows` is null). `payload` is read for the month
 * pillar only (a neutral note says when the Sun's sector is not the month pillar's branch).
 */
export function buildBaziSkyScene(
  payload: BaziPayload,
  western: WesternPayload | null | undefined,
  options: BaziSceneOptions,
): Scene | null {
  return styled(options.style, () => buildSky(payload, western, options));
}

function buildSky(
  payload: BaziPayload,
  western: WesternPayload | null | undefined,
  options: BaziSceneOptions,
): Scene | null {
  const rows = baziSkyRows(western);
  const sun = rows?.find((r) => r.body === 'sun');
  if (!western || !rows || !sun) return null;
  const L = layoutOf(options.style);
  const strings = withLabels(options.strings, 'bazi', options.style?.labels);
  const lang = langOf(options.language);
  const density = options.density ?? (L.density as Density | undefined) ?? 'labelled';
  const plain = density === 'glyphs';
  const termText = (name: string) => {
    const gloss = lang === 'en' ? solarTermEn(name) : undefined;
    return gloss ? `${name} (${gloss})` : zh(name, lang);
  };
  const branchKey = (b: string) => `bazi.sky.branch.${b}`;
  const termKey = (t: string) => `bazi.sky.term.${t}`;
  const bodyKey = (id: string) => `bazi.sky.body.${id}`;

  const sectors: SceneNode[] = [
    {
      type: 'circle',
      key: 'bazi.sky.face',
      role: 'ring',
      cx: CX,
      cy: CY,
      r: SKY_R.out,
      tone: 'line.strong',
      fill: 'face',
      width: 1,
    },
    ...MONTH_BRANCHES.map((branch, k): SceneNode => {
      const start = sectorStart(k);
      const a0 = skyAngle(start + 30);
      const mid = polar(skyAngle(start + 15), (SKY_R.term + SKY_R.branch) / 2);
      const on = k === sun.sector;
      const from = polar(skyAngle(start), SKY_R.branch);
      const to = polar(skyAngle(start), SKY_R.term);
      return group(
        branchKey(branch),
        'sign',
        [
          {
            type: 'path',
            key: `${branchKey(branch)}.sector`,
            role: 'sign',
            d: sectorPath(a0, a0 + 30, SKY_R.term, SKY_R.branch),
            // The sector holding the Sun has a heavier outline.
            tone: on ? 'ink' : 'line.strong',
            fill: k % 2 === 1 ? 'fill.sign.alt' : 'face',
            width: on ? 2.5 : 0.75,
          },
          {
            type: 'line',
            key: `${branchKey(branch)}.spoke`,
            role: 'tick',
            x1: from.x,
            y1: from.y,
            x2: to.x,
            y2: to.y,
            tone: 'line.strong',
            width: 0.75,
          },
          text(`${branchKey(branch)}.name`, branch, mid.x, mid.y, 18, 'ink', {
            anchor: 'middle',
            dy: round2(0.35 * 18),
            role: 'name',
          }),
        ],
        {
          label: branch,
          links: rows.filter((r) => r.sector === k).map((r) => bodyKey(r.body)),
          ...termProp('bazi-branch', branch),
        },
      );
    }),
    ...([SKY_R.term, SKY_R.branch, SKY_R.hub] as const).map(
      (r, i): SceneNode => ({
        type: 'circle',
        key: `bazi.sky.ring.${['term', 'branch', 'hub'][i]}`,
        role: 'ring',
        cx: CX,
        cy: CY,
        r,
        tone: 'line.strong',
        width: 0.75,
      }),
    ),
  ];

  const terms: SceneNode[] = SOLAR_TERMS.map((name, k): SceneNode => {
    const a = skyAngle(termLongitude(k));
    const at = polar(a, (SKY_R.out + SKY_R.term) / 2);
    const from = polar(a, SKY_R.term);
    const to = polar(a, SKY_R.term + 5);
    const cardinal = k % 6 === 3; // 春分 夏至 秋分 冬至
    return group(
      termKey(name),
      'term',
      [
        {
          type: 'line',
          key: `${termKey(name)}.spoke`,
          role: 'tick',
          x1: from.x,
          y1: from.y,
          x2: to.x,
          y2: to.y,
          tone: 'line.strong',
          width: 0.75,
        },
        text(`${termKey(name)}.name`, zh(name, lang), at.x, at.y, 9, 'ink', {
          anchor: 'middle',
          dy: round2(0.35 * 9),
          role: 'name',
          ...(cardinal ? { weight: 'bold' as const } : {}),
        }),
      ],
      {
        label: termText(name),
        links: rows.filter((r) => r.term === k).map((r) => bodyKey(r.body)),
        ...termProp('bazi-solar-term', name),
      },
    );
  });

  const shown = layoutBodies(
    rows.map((r) => r.lon),
    MIN_GAP,
  );
  const gsize = 14;
  const bodies: SceneNode[] = rows.map((r, i): SceneNode => {
    const key = bodyKey(r.body);
    const name = bodyName(western, r.body, lang);
    const lon = shown[i] ?? r.lon;
    const trueAt = skyAngle(r.lon);
    const shownAt = skyAngle(lon);
    const tickTo = polar(trueAt, SKY_R.tick);
    const link = polar(shownAt, SKY_R.label);
    const kids: SceneNode[] = [
      {
        type: 'line',
        key: `${key}.tick`,
        role: 'tick',
        ...pointsOf(polar(trueAt, SKY_R.branch), tickTo),
        tone: 'ink',
        width: 1,
      },
    ];
    if (Math.abs(lon - r.lon) > 0.5)
      kids.push({
        type: 'line',
        key: `${key}.leader`,
        role: 'tick',
        ...pointsOf(tickTo, link),
        tone: 'ink',
        width: 1,
      });
    let radius = SKY_R.label;
    const drawn = hasGlyph(`body.${r.body}`);
    if (drawn) {
      const at = polar(shownAt, radius - gsize / 2);
      const w = glyphStroke(gsize);
      const d = glyphPath(`body.${r.body}`, at.x, at.y, gsize);
      kids.push(
        {
          type: 'path',
          key: `${key}.glyph.halo`,
          role: 'glyph',
          d,
          glyph: `body.${r.body}`,
          tone: 'face',
          width: round2(w + 3),
          cap: 'round',
        },
        {
          type: 'path',
          key: `${key}.glyph`,
          role: 'glyph',
          d,
          glyph: `body.${r.body}`,
          tone: 'ink',
          width: w,
          cap: 'round',
        },
      );
      radius -= gsize + 2;
    }
    if (!drawn || !plain) {
      const along = radialLabel(shownAt);
      const at = polar(shownAt, radius);
      kids.push(
        text(`${key}.name`, shortName(name), at.x, at.y, 12, 'ink', {
          dy: round2(0.35 * 12),
          anchor: along.anchor,
          rotate: along.rotate,
          halo: 'face',
          role: 'name',
          ...(r.body === 'sun' ? { weight: 'bold' as const } : {}),
        }),
      );
    }
    return group(key, 'body', kids, {
      label: name,
      title: `${name} ${r.lon.toFixed(2)}° ${zh(r.branch, lang)} ${termText(r.termName)}`,
      links: [branchKey(r.branch), termKey(r.termName)],
      ...bodyTermProp(r.body),
    });
  });

  // Foot: the Sun's place in words, the conversion of a sidereal chart, a differing month pillar, then what this is.
  const sidereal = western.options.zodiac === 'sidereal';
  const monthBranch = payload.pillars?.month?.branch;
  const notes = [
    fill(strings.sunLine, {
      sun: bodyName(western, 'sun', lang),
      branch: zh(sun.branch, lang),
      from: termText(sun.termName),
      to: termText(sun.nextTermName),
    }),
    sidereal
      ? fill(strings.sidereal, { degrees: String(western.options.ayanamsa_degrees?.natal ?? '') })
      : '',
    monthBranch !== undefined && monthBranch !== sun.branch
      ? fill(strings.differs, { sector: zh(sun.branch, lang), pillar: zh(monthBranch, lang) })
      : '',
    strings.note,
  ].filter(Boolean);
  const H = SIZE + 8 + notes.length * 16 + 4;
  const foot = notes.map((s, i) =>
    text(`bazi.sky.foot.${i}`, s, CX, SIZE + 18 + i * 16, 11, 'muted', {
      anchor: 'middle',
      role: 'name',
    }),
  );

  const title = options.label ? `${strings.skyTitle}: ${options.label}` : strings.skyTitle;
  const desc = [
    strings.skyDesc,
    `${rows
      .map(
        (r) => `${bodyName(western, r.body, lang)} ${zh(r.branch, lang)} ${termText(r.termName)}`,
      )
      .join('; ')}.`.slice(0, 1700),
    ...notes.slice(-1),
  ].join(' ');
  return makeScene({
    width: SIZE,
    height: H,
    title,
    desc,
    density,
    layers: [
      { name: 'background', nodes: [background('bazi.sky.background', SIZE, H)] },
      { name: 'branches', nodes: sectors },
      { name: 'terms', nodes: terms },
      { name: 'bodies', nodes: [...bodies, ...foot] },
    ],
  });
}

const pointsOf = (p: { x: number; y: number }, q: { x: number; y: number }) => ({
  x1: p.x,
  y1: p.y,
  x2: q.x,
  y2: q.y,
});
