// Chart styles (M7.7, ADR-0075): the pluggable LOOK of a chart picture. A style is a method pack with `adapter: chart-style`
// (`input_kind: chart`) holding data only: `palette.yaml` (tone -> light, dark and print colours), `glyphs.yaml` (path data
// for the built-in glyph keys), `layout.yaml` (named numbers and enumerated words for the BUILT-IN layouts) and `labels.yaml`
// (short words per locale). No SVG element, CSS, font, URL or script can be carried, and no layout algorithm: a style changes
// only how the same payload is drawn, never a calculation. `parseChartStyle` is the loader's hostile-input check and returns the
// canonical, re-serialised form; `resolveChartStyle` turns it into what the builders and the serialiser take.
import { type DataProblem, hasForbiddenKey, isObj } from '../methods/iching-data.js';
import { R } from './geometry.js';
import { GLYPH_KEYS, withGlyphs } from './glyphs.js';
import { MAX_PATH_BYTES, parsePathData, transformPathData } from './path-data.js';
import type { Density, Scene, SceneNode } from './scene.js';
import { THEMES, type Theme, TONE_PALETTE, TONES, type Tone } from './tones.js';
import { WESTERN_LAYERS } from './western-layers.js';
import { ASPECT_STYLE } from './western-parts.js';

export type Palette = Readonly<Record<Tone, Readonly<Record<Theme, string>>>>;
export type LayoutValue = number | string | readonly number[];
/** Parameter name -> value. A resolved style holds every parameter that has a default, plus the optional ones the pack set. */
export type Layout = Readonly<Record<string, LayoutValue>>;

/** Which file of a pack holds what (the basename), and the one top-level key each file may have. */
export const STYLE_FILES = {
  'palette.yaml': 'tones',
  'glyphs.yaml': 'glyphs',
  'layout.yaml': 'layout',
  'labels.yaml': 'locales',
} as const;

// --- layout parameters ---------------------------------------------------------------------------------------------------

type Spec =
  | { kind: 'num'; min: number; max: number; def: number }
  | { kind: 'enum'; values: readonly string[]; def?: string }
  | { kind: 'dash'; def: readonly number[] };

const KINDS = ['conjunction', 'sextile', 'square', 'trine', 'opposition', 'minor'] as const;
const DENSITIES: readonly Density[] = ['glyphs', 'labelled', 'full'];

/** Every parameter a `layout.yaml` may set. An unknown name is refused. */
export const LAYOUT_SPEC: Readonly<Record<string, Spec>> = {
  // Radii of the Western wheel as a share of the outer ring (196 units), rounded to whole units.
  'western.ring.sign_in': { kind: 'num', min: 0.7, max: 0.9, def: 0.8367 },
  'western.ring.house_no': { kind: 'num', min: 0.35, max: 0.6, def: 0.4796 },
  'western.ring.inner': { kind: 'num', min: 0.25, max: 0.5, def: 0.4082 },
  // Multiplies the width of every drawn line and glyph stroke (text is not touched).
  'stroke.scale': { kind: 'num', min: 0.5, max: 3, def: 1 },
  ...Object.fromEntries(
    KINDS.flatMap((k) => [
      [
        `western.aspect.width.${k}`,
        { kind: 'num', min: 0.5, max: 6, def: ASPECT_STYLE[k].width } satisfies Spec,
      ],
      [
        `western.aspect.dash.${k}`,
        { kind: 'dash', def: ASPECT_STYLE[k].dash ?? [] } satisfies Spec,
      ],
    ]),
  ),
  // Defaults when the caller says nothing (the app and an export dialog always say).
  density: { kind: 'enum', values: DENSITIES },
  'ziwei.text': { kind: 'enum', values: ['horizontal', 'vertical'], def: 'horizontal' },
  'bazi.order': { kind: 'enum', values: ['ltr', 'rtl'], def: 'ltr' },
  ...Object.fromEntries(
    WESTERN_LAYERS.map((l) => [
      `western.layers.${l}`,
      { kind: 'enum', values: ['on', 'off'] } satisfies Spec,
    ]),
  ),
};

const MAX_DASH = 6;
const DASH_RANGE = [0.5, 20] as const;
/** The dash the transit ring uses: no aspect may take it, or a transit line could be read as a natal one. */
const TRANSIT_DASH_KEY = '4,2,1,2';

export const DEFAULT_LAYOUT: Layout = Object.fromEntries(
  Object.entries(LAYOUT_SPEC).flatMap(([k, s]) => (s.def === undefined ? [] : [[k, s.def]])),
);

// --- labels --------------------------------------------------------------------------------------------------------------

const SIGNS = [
  'aries',
  'taurus',
  'gemini',
  'cancer',
  'leo',
  'virgo',
  'libra',
  'scorpio',
  'sagittarius',
  'capricorn',
  'aquarius',
  'pisces',
] as const;
/** The nine graha ids of the Vedic squares, in the order of the table. */
const VEDIC_GRAHAS = [
  'sun',
  'moon',
  'mars',
  'mercury',
  'jupiter',
  'venus',
  'saturn',
  'rahu',
  'ketu',
] as const;
/** The words a `labels.yaml` may replace: the abbreviations on the Western wheel, the marks of a 紫微 palace, the 八字 column heads, the Vedic squares' Ascendant and retrograde marks and graha abbreviations. */
export const LABEL_KEYS: readonly string[] = [
  'western.asc',
  'western.mc',
  'western.retrograde',
  ...SIGNS.map((s) => `western.sign.${s}`),
  'ziwei.soul_mark',
  'ziwei.body_mark',
  'ziwei.original_mark',
  'bazi.position.year',
  'bazi.position.month',
  'bazi.position.day',
  'bazi.position.hour',
  'bazi.luck',
  'vedic.asc',
  'vedic.retrograde',
  ...VEDIC_GRAHAS.map((g) => `vedic.graha.${g}`),
];

// --- limits (the plan's table, section 9) -----------------------------------------------------------------------------------

const MAX_GLYPHS = 128;
const MAX_LOCALES = 20;
const MAX_LABEL = 40;
const MAX_COORD = 100;
const COLOUR = /^#[0-9a-fA-F]{6}$/;
const LOCALE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/;
/** One plain line: no control or format character (no line break, no bidi override), no line separator, no table pipe. */
const PLAIN = /^[^\p{C}\p{Zl}\p{Zp}|]+$/u;

// --- parsed form ---------------------------------------------------------------------------------------------------------

/** What a pack holds once it has passed `parseChartStyle`: canonical, JSON-able, and the only thing the API sends. */
export type ChartStyleParts = {
  palette?: Palette;
  /** Glyph key -> path data in the 24 x 24 box, re-serialised. */
  glyphs?: Readonly<Record<string, string>>;
  /** Only the parameters the pack set. */
  layout?: Layout;
  /** Locale -> label key -> text. */
  labels?: Readonly<Record<string, Readonly<Record<string, string>>>>;
};

/** What the builders and the serialiser take. `ref` is `id@version`; `palette` is null when it is the built-in one (the app's tokens). */
export type ChartStyle = {
  ref: string | null;
  palette: Palette | null;
  glyphs: Readonly<Record<string, string>>;
  layout: Layout;
  labels: Readonly<Record<string, string>>;
};

export const DEFAULT_CHART_STYLE: ChartStyle = {
  ref: null,
  palette: null,
  glyphs: {},
  layout: DEFAULT_LAYOUT,
  labels: {},
};

// --- contrast (the same rules as tones.test.ts) -------------------------------------------------------------------------------

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const ELEMENTS: Tone[] = [
  'element.wood',
  'element.fire',
  'element.earth',
  'element.metal',
  'element.water',
];
const MUTAGENS: Tone[] = ['mutagen.lu', 'mutagen.quan', 'mutagen.ke', 'mutagen.ji'];
const ASPECTS: Tone[] = TONES.filter((t) => t.startsWith('aspect.'));
/** Letters: 4.5:1 against the paper. */
const TEXT_TONES: Tone[] = ['ink', 'muted', ...MUTAGENS, 'transit', ...ELEMENTS];
/** Lines and marks that carry meaning: 3:1 against the paper. */
const LINE_TONES: Tone[] = [
  'ink',
  'faint',
  'line.strong',
  ...ASPECTS,
  ...MUTAGENS,
  'transit',
  'ghost',
  ...ELEMENTS,
];

/** Findings for a palette that breaks the contrast rules of plan 5.3 (a ratio is shown to one decimal, rounded down). */
export function paletteContrastProblems(p: Palette, text = 4.5, line = 3): string[] {
  const out: string[] = [];
  const check = (theme: Theme, a: Tone, b: Tone, need: number, what: string) => {
    const ratio = contrastRatio(p[a][theme], p[b][theme]);
    if (ratio < need)
      out.push(
        `${theme}: \`${a}\` on \`${b}\` is ${(Math.floor(ratio * 10) / 10).toFixed(1)}:1, ${what} needs ${need}:1.`,
      );
  };
  for (const theme of THEMES) {
    for (const ground of ['paper', 'face'] as const) {
      for (const t of TEXT_TONES) check(theme, t, ground, text, 'text');
      for (const t of LINE_TONES) check(theme, t, ground, line, 'a line');
    }
    check(theme, 'ink', 'fill.sign.alt', text, 'text');
    check(theme, 'muted', 'fill.sign.alt', text, 'text');
    check(theme, 'line.strong', 'fill.sign.alt', line, 'a line');
    for (const t of [...ASPECTS, 'transit' as Tone])
      check(theme, t, 'fill.sign.alt', line, 'a line');
  }
  return out;
}

// --- the validator ------------------------------------------------------------------------------------------------------------

const base = (file: string) => file.slice(file.lastIndexOf('/') + 1);
const tick = (s: string) => `\`${s.length > 40 ? `${s.slice(0, 40)}...` : s}\``;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function exact(o: Record<string, unknown>, keys: readonly string[], where: string): string[] {
  const out: string[] = [];
  for (const k of Object.keys(o))
    if (!keys.includes(k)) out.push(`${where} has an unknown key ${tick(k)}.`);
  for (const k of keys) if (!(k in o)) out.push(`${where} is missing \`${k}\`.`);
  return out;
}

function readPalette(v: unknown): { value?: Palette; problems: string[] } {
  if (!isObj(v)) return { problems: ['`tones` must be a table of tone -> colours.'] };
  const problems: string[] = [];
  for (const k of Object.keys(v))
    if (!(TONES as readonly string[]).includes(k)) problems.push(`Unknown tone ${tick(k)}.`);
  const out: Record<string, Record<string, string>> = {};
  for (const tone of TONES) {
    // `ghost` (ADR-0093) came after the pack format: a pack without it draws the reference chart in its `faint` colours.
    const row = v[tone] ?? (tone === 'ghost' ? v.faint : undefined);
    if (row === undefined) {
      problems.push(`Missing tone \`${tone}\`: every tone needs light, dark and print.`);
      continue;
    }
    if (!isObj(row)) {
      problems.push(`Tone \`${tone}\` must be a table with light, dark and print.`);
      continue;
    }
    problems.push(...exact(row, THEMES, `Tone \`${tone}\``));
    const colours: Record<string, string> = {};
    for (const theme of THEMES) {
      const c = row[theme];
      if (c === undefined) continue;
      if (typeof c !== 'string' || !COLOUR.test(c))
        problems.push(
          `Tone \`${tone}\`, ${theme}: ${typeof c === 'string' ? tick(c) : 'a non-text value'} is not a #rrggbb colour (names, 3-digit forms, url() and var() are refused).`,
        );
      else colours[theme] = c.toLowerCase();
    }
    out[tone] = colours;
  }
  if (problems.length) return { problems };
  const palette = out as unknown as Palette;
  return { value: palette, problems: paletteContrastProblems(palette) };
}

function readGlyphs(v: unknown): { value?: Record<string, string>; problems: string[] } {
  if (!isObj(v)) return { problems: ['`glyphs` must be a table of glyph key -> { d, box }.'] };
  const entries = Object.entries(v);
  if (entries.length > MAX_GLYPHS)
    return { problems: [`There are ${entries.length} glyphs; the limit is ${MAX_GLYPHS}.`] };
  const problems: string[] = [];
  const value: Record<string, string> = {};
  for (const [key, g] of entries) {
    if (!GLYPH_KEYS.includes(key)) {
      problems.push(`Unknown glyph key ${tick(key)}: a style may only replace a built-in glyph.`);
      continue;
    }
    if (!isObj(g)) {
      problems.push(`Glyph \`${key}\` must be { d, box: 24 }.`);
      continue;
    }
    const bad = exact(g, ['d', 'box'], `Glyph \`${key}\``);
    if (g.box !== 24) bad.push(`Glyph \`${key}\`: \`box\` must be 24.`);
    if (typeof g.d !== 'string') bad.push(`Glyph \`${key}\`: \`d\` must be text.`);
    else if (new TextEncoder().encode(g.d).length > MAX_PATH_BYTES)
      bad.push(`Glyph \`${key}\`: the path is longer than ${MAX_PATH_BYTES} bytes.`);
    else {
      const parsed = parsePathData(g.d);
      if ('problem' in parsed) bad.push(`Glyph \`${key}\`: ${parsed.problem}`);
      else if (parsed.groups.some((s) => s.args.some((n) => Math.abs(n) > MAX_COORD)))
        bad.push(
          `Glyph \`${key}\`: a number is outside -${MAX_COORD} to ${MAX_COORD} (the box is 24 wide).`,
        );
      else value[key] = transformPathData(g.d, 1, 0, 0);
    }
    problems.push(...bad);
  }
  return { value, problems };
}

function readLayout(v: unknown): { value?: Layout; problems: string[] } {
  if (!isObj(v)) return { problems: ['`layout` must be a table of parameter -> value.'] };
  const problems: string[] = [];
  const value: Record<string, LayoutValue> = {};
  for (const [k, x] of Object.entries(v)) {
    const s = LAYOUT_SPEC[k];
    if (!s || !Object.hasOwn(LAYOUT_SPEC, k)) {
      problems.push(`Unknown layout parameter ${tick(k)}.`);
    } else if (s.kind === 'num') {
      if (!num(x) || x < s.min || x > s.max)
        problems.push(`\`${k}\` must be a number from ${s.min} to ${s.max}.`);
      else value[k] = x;
    } else if (s.kind === 'enum') {
      if (typeof x !== 'string' || !s.values.includes(x))
        problems.push(`\`${k}\` must be one of ${s.values.join(', ')}.`);
      else value[k] = x;
    } else if (
      !Array.isArray(x) ||
      x.length > MAX_DASH ||
      !x.every((n) => num(n) && n >= DASH_RANGE[0] && n <= DASH_RANGE[1])
    )
      problems.push(
        `\`${k}\` must be a list of at most ${MAX_DASH} numbers from ${DASH_RANGE[0]} to ${DASH_RANGE[1]} (an empty list is a solid line).`,
      );
    else if (x.join(',') === TRANSIT_DASH_KEY)
      problems.push(
        `\`${k}\`: the pattern ${TRANSIT_DASH_KEY} belongs to the transit ring; choose another.`,
      );
    else value[k] = x as number[];
  }
  if (problems.length === 0) {
    const r = ringsOf({ ...DEFAULT_LAYOUT, ...value });
    if (r.inner + 10 > r.houseNo || r.houseNo + 50 > r.signIn)
      problems.push(
        'The ring radii leave too little room: keep `western.ring.inner` below `house_no` and `house_no` well below `sign_in`.',
      );
  }
  return { value, problems };
}

function readLabels(v: unknown): {
  value?: Record<string, Record<string, string>>;
  problems: string[];
} {
  if (!isObj(v)) return { problems: ['`locales` must be a table of locale -> labels.'] };
  const entries = Object.entries(v);
  if (entries.length > MAX_LOCALES)
    return { problems: [`There are ${entries.length} locales; the limit is ${MAX_LOCALES}.`] };
  const problems: string[] = [];
  const value: Record<string, Record<string, string>> = {};
  for (const [locale, labels] of entries) {
    if (!LOCALE.test(locale)) {
      problems.push(`${tick(locale)} is not a locale such as en or zh-CN.`);
      continue;
    }
    if (!isObj(labels)) {
      problems.push(`Locale \`${locale}\` must be a table of label -> text.`);
      continue;
    }
    const row: Record<string, string> = {};
    for (const [k, text] of Object.entries(labels)) {
      if (!LABEL_KEYS.includes(k)) problems.push(`Locale \`${locale}\`: unknown label ${tick(k)}.`);
      else if (
        typeof text !== 'string' ||
        text.length === 0 ||
        [...text].length > MAX_LABEL ||
        !PLAIN.test(text)
      )
        problems.push(
          `Locale \`${locale}\`, \`${k}\`: a label is one plain line of 1 to ${MAX_LABEL} characters (no line break, control or direction character, no |).`,
        );
      else row[k] = text;
    }
    value[locale] = row;
  }
  return { value, problems };
}

/**
 * Reads and checks the data files of a `chart-style` pack (`LoadedMethod.data`, keyed by the path the manifest lists). Anything
 * unknown is refused, not ignored. Returns the canonical parts (only when there is no problem) and a precise finding per fault.
 */
export function parseChartStyle(files: Readonly<Record<string, unknown>>): {
  parts: ChartStyleParts;
  problems: DataProblem[];
} {
  const problems: DataProblem[] = [];
  const add = (file: string, messages: string[]) => {
    for (const message of messages.slice(0, 12)) problems.push({ file, message });
    if (messages.length > 12)
      problems.push({ file, message: `... and ${messages.length - 12} more.` });
  };
  const parts: { -readonly [K in keyof ChartStyleParts]: ChartStyleParts[K] } = {};
  const seen = new Set<string>();
  for (const file of Object.keys(files).sort()) {
    const name = base(file);
    const top = (STYLE_FILES as Record<string, string>)[name];
    if (!top || !Object.hasOwn(STYLE_FILES, name)) {
      add(file, [
        `A chart-style pack holds ${Object.keys(STYLE_FILES).join(', ')}; ${tick(name)} is not one of them.`,
      ]);
      continue;
    }
    if (seen.has(name)) {
      add(file, [`There are two ${name} files.`]);
      continue;
    }
    seen.add(name);
    const doc = files[file];
    if (hasForbiddenKey(doc)) {
      add(file, [
        'The file uses a reserved key (__proto__, constructor or prototype), or is too large.',
      ]);
      continue;
    }
    if (!isObj(doc)) {
      add(file, [`The file must be a table with the key \`${top}\`.`]);
      continue;
    }
    const extra = Object.keys(doc).filter((k) => k !== top);
    if (extra.length || !(top in doc)) {
      add(file, [
        `The only key of ${name} is \`${top}\`${extra.length ? `; ${tick(extra[0] ?? '')} is not allowed` : ''}.`,
      ]);
      continue;
    }
    const v = doc[top];
    if (name === 'palette.yaml') {
      const r = readPalette(v);
      add(file, r.problems);
      if (r.value && !r.problems.length) parts.palette = r.value;
    } else if (name === 'glyphs.yaml') {
      const r = readGlyphs(v);
      add(file, r.problems);
      if (r.value && !r.problems.length) parts.glyphs = r.value;
    } else if (name === 'layout.yaml') {
      const r = readLayout(v);
      add(file, r.problems);
      if (r.value && !r.problems.length) parts.layout = r.value;
    } else {
      const r = readLabels(v);
      add(file, r.problems);
      if (r.value && !r.problems.length) parts.labels = r.value;
    }
  }
  return { parts: problems.length ? {} : parts, problems };
}

/** The problems only (the loader's call, like `westernDataProblems`). */
export const chartStyleProblems = (files: Readonly<Record<string, unknown>>): DataProblem[] =>
  parseChartStyle(files).problems;

// --- resolving and applying ---------------------------------------------------------------------------------------------------

const samePalette = (p: Palette) =>
  TONES.every((t) => THEMES.every((th) => p[t][th] === TONE_PALETTE[t][th]));

/** The labels of the locale: exactly, else by language (`zh` serves `zh-CN`), never English for a Chinese picture. */
function labelsFor(
  all: ChartStyleParts['labels'],
  locale: string | undefined,
): Record<string, string> {
  if (!all || !locale) return {};
  const lang = locale.split('-')[0] ?? locale;
  const hit =
    Object.keys(all).find((k) => k === locale) ?? Object.keys(all).find((k) => k === lang);
  return { ...(hit ? all[hit] : {}) };
}

export function resolveChartStyle(
  parts: ChartStyleParts,
  ref: string,
  locale?: string,
): ChartStyle {
  return {
    ref,
    palette: parts.palette && !samePalette(parts.palette) ? parts.palette : null,
    glyphs: parts.glyphs ?? {},
    layout: { ...DEFAULT_LAYOUT, ...parts.layout },
    labels: labelsFor(parts.labels, locale),
  };
}

export const layoutOf = (style: ChartStyle | undefined): Layout => style?.layout ?? DEFAULT_LAYOUT;

export type Rings = { [K in keyof typeof R]: number };
/** The radii of the wheel for a layout (`R` for the default one). */
export function ringsOf(layout: Layout): Rings {
  const out = (key: string) => Math.round(R.signOut * (layout[key] as number));
  const signIn = out('western.ring.sign_in');
  return {
    signOut: R.signOut,
    signIn,
    tick: signIn - 5,
    label: signIn - 10,
    houseNo: out('western.ring.house_no'),
    inner: out('western.ring.inner'),
  };
}

/** How an aspect kind is drawn under a layout: the built-in look with the layout's width and dash. */
export function aspectLook(kind: (typeof KINDS)[number], layout: Layout) {
  const base = ASPECT_STYLE[kind];
  const dash = layout[`western.aspect.dash.${kind}`] as readonly number[];
  const { dash: _built, ...rest } = base;
  return {
    ...rest,
    width: layout[`western.aspect.width.${kind}`] as number,
    ...(dash.length ? { dash } : {}),
  };
}

/** `strings` with the style's labels laid over them (a label the style lacks keeps the caller's word). */
export function withLabels<S extends object>(
  strings: S,
  family: 'western' | 'ziwei' | 'bazi' | 'vedic',
  labels: ChartStyle['labels'] | undefined,
): S {
  if (!labels || Object.keys(labels).length === 0) return strings;
  const s = strings as Record<string, unknown>;
  const pick = (key: string, old: unknown) => labels[`${family}.${key}`] ?? old;
  const table = (name: string, keys: readonly string[], prefix: string) =>
    Object.fromEntries(
      keys.map((k) => [k, pick(`${prefix}.${k}`, (s[name] as Record<string, unknown>)?.[k])]),
    );
  if (family === 'western')
    return {
      ...strings,
      asc: pick('asc', s.asc),
      mc: pick('mc', s.mc),
      retrograde: pick('retrograde', s.retrograde),
      signs: table('signs', SIGNS, 'sign'),
    };
  if (family === 'ziwei')
    return {
      ...strings,
      soulMark: pick('soul_mark', s.soulMark),
      bodyMark: pick('body_mark', s.bodyMark),
      originalMark: pick('original_mark', s.originalMark),
    };
  if (family === 'vedic')
    return {
      ...strings,
      asc: pick('asc', s.asc),
      retrograde: pick('retrograde', s.retrograde),
      graha: table('graha', VEDIC_GRAHAS, 'graha'),
    };
  return {
    ...strings,
    luck: pick('luck', s.luck),
    positions: table('positions', ['year', 'month', 'day', 'hour'], 'position'),
  };
}

const round2 = (x: number) => Math.round(x * 100) / 100 + 0;

/** The scene with every line width multiplied (`stroke.scale`); a new scene, the input is not changed. */
export function scaleStrokes(scene: Scene, k: number): Scene {
  if (k === 1) return scene;
  const walk = (n: SceneNode): SceneNode => {
    if (n.type === 'g') return { ...n, children: n.children.map(walk) };
    if (n.type === 'text') return n;
    return { ...n, width: round2((n.width ?? 1) * k) };
  };
  return { ...scene, layers: scene.layers.map((l) => ({ ...l, nodes: l.nodes.map(walk) })) };
}

/** The custom property a tone's colour is set on in the app (`--t-aspect-sextile`), with the app token as the fallback. */
export const toneProp = (tone: Tone): string => `--t-${tone.replaceAll('.', '-')}`;

/** Runs a scene builder under a style: its glyphs while it builds, its stroke scale on the result. No style, no change. */
export function styled(style: ChartStyle | undefined, build: () => Scene | null): Scene | null {
  if (!style) return build();
  const scene = withGlyphs(style.glyphs, build);
  return scene && scaleStrokes(scene, style.layout['stroke.scale'] as number);
}
