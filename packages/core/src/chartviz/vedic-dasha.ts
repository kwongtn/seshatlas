// The Vedic dasha picture (MM.D wave 2, docs/handoffs/mm-diagrams-status.md 3.3): ONE bar of the lords of the first pass in running
// order, each as wide as its years, with the second and third level nested under it in the same scale, a marker at the as-of date, the
// running period of every level told by a heavier outline AND the word "Running periods" over a list, and the balance of the first period
// under the bars, a number of years and a number of days exactly as the payload gives them (no months: the payload has none).
// Widths are the periods' own spans, `end - start` of the payload's instants, so every system the provider returns draws the same way
// (Vimshottari 120 years, Yogini 36, a pack's own table of up to 20 lords).
//
// WHAT IT READS (the server's place gate relies on this list): `payload.dasha.{system, year_length, birth_lord, balance, levels,
// periods[{lord, start, end, sub}], running}` and `payload.labels.lord[<key>]` for the keys of `periods` and `running.chain` ONLY. It
// reads no `lagna`, no `houses`, no `grahas[].house` and no `panchang`. `labels.lord` is never enumerated: its key set gains the
// Ascendant's lord when a place exists, so the object as a whole is place-dependent, a single key is not. The dasha block itself is
// place-free: it is the Moon's longitude, the birth instant, the year length and the as-of instant (`vedic.test.ts`: `p.dasha` equals the
// one with a place). Nothing here is drawn from the place.
//
// Names and numbers only (P2): nothing says what a period, a lord or a balance means, no total is drawn, and no word grades a period.
// Neutral tones only: every period has the same fill; the running period is told by an outline of the tone `ink` and the heavier stroke
// and by the word, never by hue. No new tone, role, layer name, glyph or node type. One number per text node, one date per text node
// (`YYYY-MM-DD`, UTC; the table twin carries the whole instants); a lone decimal (the balance in years, the year length in days) is
// the one token the redactor's own rule leaves alone.
// Keys are language independent and index based: `vedic.dasha.period.<i>[.<j>[.<k>]]` (the path of the period in the tree; children
// `.frame`, `.name`), `vedic.dasha.level.<n>`, `vedic.dasha.balance`, `vedic.dasha.running.*`. A key never holds a lord id.
import type { VedicPayload } from '../providers/vedic.js';
import { wrapText } from './header.js';
import {
  type BirthDirection,
  type MesoamericanBirthMark,
  mesoamericanBirthNavigate,
} from './mesoamerican-birth.js';
import {
  type Density,
  type Layer,
  makeScene,
  type Scene,
  type SceneNode,
  type TextNode,
  walkNodes,
} from './scene.js';
import { type ChartStyle, layoutOf, styled } from './style.js';
import { termProp } from './terms.js';
import type { Tone } from './tones.js';
import { type VedicDashaStrings, vedicDashaWords } from './vedic-dasha-strings.js';
import { vedicSpan } from './vedic-square.js';
import {
  applyLinks,
  group,
  line,
  type Relations,
  relate,
  round2,
  scriptOf,
} from './western-parts.js';

// ---- the closed lists ------------------------------------------------------------------------------------------------------------

/** The families of node keys the picture uses (a key is `vedic.` + one of these + `.` + more, or exactly one of these). A test holds every key to the list. */
export const VEDIC_DASHA_MARKS = [
  'dasha.background',
  'dasha.caption',
  'dasha.level',
  'dasha.period',
  'dasha.balance',
  'dasha.running',
  'dasha.note',
] as const;

/** The names of the glossary terms this picture adds, namespace `vedic` (a guide serves them: `vedic-glossary`). */
export const VEDIC_DASHA_TERM_NAMES = [
  'dasha',
  'period-level',
  'balance',
  'running-chain',
] as const;
/**
 * The term ids of the picture that are NOT yet in `terms.ts` (the wiring adds them to `SPACES['vedic-dasha']`): `vedic:dasha` on the
 * system caption, `vedic:period-level` on the level captions, `vedic:balance` on the balance mark, `vedic:running-chain` on the running
 * list and the as-of marker. They are set on the nodes directly (`termProp` would drop an id the closed list does not hold yet).
 */
export const VEDIC_DASHA_TERMS: readonly string[] = VEDIC_DASHA_TERM_NAMES.map((n) => `vedic:${n}`);
/** The ids a period mark carries for a lord that is one of the nine grahas (the squares' ids; a Yogini lord has none). */
export const VEDIC_DASHA_LORD_TERMS: readonly string[] = [
  'planet:sun',
  'planet:moon',
  'planet:mars',
  'planet:mercury',
  'planet:jupiter',
  'planet:venus',
  'planet:saturn',
  'point:north-node',
  'point:south-node',
];
const term = (name: (typeof VEDIC_DASHA_TERM_NAMES)[number]) => ({ term: `vedic:${name}` });

const GRAHA_TERM: Readonly<Record<string, readonly [string, string]>> = {
  sun: ['planet', 'sun'],
  moon: ['planet', 'moon'],
  mars: ['planet', 'mars'],
  mercury: ['planet', 'mercury'],
  jupiter: ['planet', 'jupiter'],
  venus: ['planet', 'venus'],
  saturn: ['planet', 'saturn'],
  rahu: ['point', 'north-node'],
  ketu: ['point', 'south-node'],
};
const lordTerm = (lord: string) => {
  const pair = Object.hasOwn(GRAHA_TERM, lord) ? GRAHA_TERM[lord] : undefined;
  return pair ? termProp(pair[0], pair[1]) : {};
};

// ---- the input -------------------------------------------------------------------------------------------------------------------

export type VedicDashaNode = {
  /** The pack's lord id: only for the term and the match with the running chain, never a key and never drawn. */
  lord: string;
  /** The lord's name as the payload's labels give it. */
  name: string;
  /** RFC 3339 UTC instants, as the payload gives them. */
  start: string;
  end: string;
  sub?: readonly VedicDashaNode[];
};
export type VedicDashaInput = {
  /** The id of the dasha table (`vimshottari`, `yogini`, a pack's own). */
  system: string;
  yearLength: { id: string; days: number };
  birthLord: string;
  /** Exactly the payload's numbers: years to six decimals, days to three. */
  balance: { years: number; days: number };
  /** What the person asked for, 1 to 5. The tree holds at most 3; 4 and 5 are in the running chain only. */
  levels: number;
  /** The first pass, one node for each lord, with the sub-periods the payload holds. */
  periods: readonly VedicDashaNode[];
  /** Null: no period runs at the as-of instant (it is outside the first pass): a typed state. */
  running: {
    asOf: string;
    chain: readonly { level: number; lord: string; name: string; start: string; end: string }[];
  } | null;
};

/** One row of the table twin: a period, parent first (the tab's own order). */
export type VedicDashaRow = {
  level: number;
  /** The path of the period in the tree, 0 based. */
  path: readonly number[];
  lord: string;
  name: string;
  start: string;
  end: string;
  running: boolean;
};

export type VedicDashaOptions = {
  /** `en`, `zh-CN` or `zh-TW`: picks the words (the lord names are the payload's, in every language). */
  language?: string;
  /** Default: the style's density, else `labelled`. `glyphs`: the bars with the abbreviations and the marker; `full` adds the dates of the running periods, the days of the balance and the year length. */
  density?: Density;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The look (ADR-0075). Never changes a calculation. */
  style?: ChartStyle;
  /** The words, when the caller has them (default: `vedicDashaWords(language)`). */
  strings?: VedicDashaStrings;
};

// ---- the adapter -------------------------------------------------------------------------------------------------------------------

const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined =>
  o && Object.hasOwn(o, k) ? o[k] : undefined;

/**
 * The dasha of a stored payload as the picture reads it. The lord names are `labels.lord[<key>]` for the keys the periods and the running
 * chain use (never the whole object: see the header); a key with no label is drawn as the key. `_language` is kept so that the web calls
 * the adapters alike: the payload's labels are in one language. Null for a payload with no periods (nothing to draw).
 */
export function vedicDashaOf(payload: VedicPayload, _language = 'en'): VedicDashaInput | null {
  const d = payload?.dasha;
  if (!d || !Array.isArray(d.periods) || d.periods.length === 0) return null;
  const name = (key: string) => own(payload.labels?.lord, key) || key;
  const tree = (ps: VedicDashaPayload['periods'], level: number): VedicDashaNode[] =>
    ps.map((p) => ({
      lord: p.lord,
      name: name(p.lord),
      start: p.start,
      end: p.end,
      ...(p.sub && level < MAX_LEVEL ? { sub: tree(p.sub, level + 1) } : {}),
    }));
  return {
    system: d.system,
    yearLength: { ...d.year_length },
    birthLord: d.birth_lord,
    balance: { ...d.balance },
    levels: d.levels,
    periods: tree(d.periods, 1),
    running: d.running
      ? {
          asOf: d.running.as_of,
          chain: d.running.chain.map((c) => ({
            level: c.level,
            lord: c.lord,
            name: name(c.lord),
            start: c.start,
            end: c.end,
          })),
        }
      : null,
  };
}
type VedicDashaPayload = VedicPayload['dasha'];

/** The table twin: one row per period of the stored tree, parent first. One number per cell: the level; the dates are single tokens. */
export function vedicDashaRows(input: VedicDashaInput): VedicDashaRow[] {
  const chain = new Map((input.running?.chain ?? []).map((c) => [c.level, c]));
  const walk = (
    ps: readonly VedicDashaNode[],
    level: number,
    path: readonly number[],
  ): VedicDashaRow[] =>
    ps.flatMap((p, i) => {
      const c = chain.get(level);
      return [
        {
          level,
          path: [...path, i],
          lord: p.lord,
          name: p.name,
          start: p.start,
          end: p.end,
          running: !!c && c.lord === p.lord && c.start === p.start && c.end === p.end,
        },
        ...walk(p.sub ?? [], level + 1, [...path, i]),
      ];
    });
  return walk(input.periods, 1, []);
}

/** The date part of an instant, the one token a picture or a cell holds (`2026-11-26`); anything else is returned as it is. */
export const dashaDate = (iso: string): string =>
  /^\d{4}-\d\d-\d\d/.test(iso) ? iso.slice(0, 10) : iso;

// ---- geometry ----------------------------------------------------------------------------------------------------------------------

export const DASHA_FRAME = { width: 640, left: 20, barW: 600 } as const;
/** The levels the stored tree holds, and the most that are drawn. */
export const MAX_LEVEL = 3;
/** The most periods drawn over all levels: at about two nodes a period it stays far inside the scene's 5,000 nodes and 2 MB (Vimshottari at three levels is 819). */
export const MAX_PERIODS = 1000;
const ROW_H = [56, 38, 26] as const;
const FRAME_STROKE: readonly (readonly [Tone, number])[] = [
  ['line.strong', 1.5],
  ['line', 0.75],
  ['line', 0.5],
];
const BASE: Readonly<Record<Density, number>> = { glyphs: 14, labelled: 12, full: 12 };
const BASE_L2 = 10;
const MIN_TEXT = 8;
const ASCENT = 0.8;
const DESCENT = 0.22;
const middleOf = (cy: number, size: number) => cy + ((ASCENT - DESCENT) / 2) * size;

const ms = (iso: string) => Date.parse(iso);
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const isLevel = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1;

function validNodes(
  ps: readonly VedicDashaNode[] | undefined,
  lo: number,
  hi: number,
  level: number,
): boolean {
  if (!Array.isArray(ps) || ps.length === 0 || ps.length > 20) return false;
  let last = Number.NEGATIVE_INFINITY;
  return ps.every((p) => {
    const a = ms(p?.start);
    const b = ms(p?.end);
    const ok =
      typeof p?.lord === 'string' &&
      p.lord !== '' &&
      typeof p.name === 'string' &&
      finite(a) &&
      finite(b) &&
      b > a &&
      a >= lo - 1000 &&
      b <= hi + 1000 &&
      a >= last;
    last = a;
    return ok && (p.sub === undefined || level >= MAX_LEVEL || validNodes(p.sub, a, b, level + 1));
  });
}
function valid(i: VedicDashaInput | null | undefined): i is VedicDashaInput {
  if (!i || !Array.isArray(i.periods) || i.periods.length === 0) return false;
  const lo = ms(i.periods[0]?.start as string);
  const hi = ms(i.periods[i.periods.length - 1]?.end as string);
  return (
    finite(lo) &&
    finite(hi) &&
    hi > lo &&
    validNodes(i.periods, lo, hi, 1) &&
    typeof i.system === 'string' &&
    i.system !== '' &&
    finite(i.balance?.years) &&
    i.balance.years >= 0 &&
    finite(i.balance?.days) &&
    i.balance.days >= 0 &&
    finite(i.yearLength?.days) &&
    typeof i.yearLength?.id === 'string' &&
    Number.isInteger(i.levels) &&
    i.levels >= 1 &&
    i.levels <= 5 &&
    (i.running === null ||
      (finite(ms(i.running?.asOf)) &&
        Array.isArray(i.running.chain) &&
        i.running.chain.every(
          (c) =>
            isLevel(c?.level) &&
            typeof c.lord === 'string' &&
            finite(ms(c.start)) &&
            finite(ms(c.end)),
        )))
  );
}

const treeDepth = (ps: readonly VedicDashaNode[], level = 1): number =>
  level >= MAX_LEVEL
    ? level
    : Math.max(level, ...ps.map((p) => (p.sub?.length ? treeDepth(p.sub, level + 1) : level)));
/** The number of periods of the levels 1 to `depth`. */
const countTo = (ps: readonly VedicDashaNode[], depth: number): number =>
  depth <= 0 ? 0 : ps.reduce((n, p) => n + 1 + countTo(p.sub ?? [], depth - 1), 0);
/** How many levels are drawn: what the person asked for, what the tree holds, at most 3, and as many as fit the period budget. */
export function dashaDepth(input: Pick<VedicDashaInput, 'periods' | 'levels'>): number {
  let depth = Math.min(treeDepth(input.periods), MAX_LEVEL, input.levels);
  while (depth > 1 && countTo(input.periods, depth) > MAX_PERIODS) depth--;
  return depth;
}

const numText = (n: number): string => (/e/i.test(String(n)) ? String(+n.toFixed(6)) : String(n));
/** Fills `{n}`, `{m}`, `{id}` and `{date}` of a word; a bare number fills `{n}`. */
const fill = (t: string, v: Record<string, string | number> | number) => {
  const vars = typeof v === 'number' ? { n: v } : v;
  return t.replace(/\{(n|m|id|date)\}/g, (_, k: string) => String(vars[k] ?? ''));
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type TextExtra = {
  anchor?: TextNode['anchor'];
  weight?: TextNode['weight'];
  role?: TextNode['role'];
  term?: string;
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
  size: round2(size),
  tone,
  anchor: extra.anchor ?? 'start',
  script: scriptOf(s),
  ...(extra.weight ? { weight: extra.weight } : {}),
  ...(extra.role ? { role: extra.role } : {}),
  ...(extra.term !== undefined ? { term: extra.term } : {}),
});

/** What is written inside a bar of width `w`: the whole name when it fits, else its first two characters at the size that fits, else nothing. */
function segmentText(
  name: string,
  w: number,
  base: number,
  abbreviation: boolean,
): { text: string; size: number } | null {
  if (!abbreviation && vedicSpan(name, base) + 4 <= w) return { text: name, size: base };
  const abbr = Array.from(name).slice(0, 2).join('');
  if (abbr === '') return null;
  const size = Math.min(base, Math.floor(((w - 3) / vedicSpan(abbr, 1)) * 2) / 2);
  return size >= MIN_TEXT ? { text: abbr, size } : null;
}

// ---- the builder -------------------------------------------------------------------------------------------------------------------

/** The scene of a Vedic payload, or null when it has no dasha to draw. */
export function buildVedicDashaScene(
  payload: VedicPayload,
  options: VedicDashaOptions = {},
): Scene | null {
  const input = vedicDashaOf(payload, options.language ?? 'en');
  return input ? buildVedicDashaInputScene(input, options) : null;
}

/** The scene of an input, or null when the input is not a dasha (a period that ends before it begins, a number that is not finite). */
export function buildVedicDashaInputScene(
  input: VedicDashaInput,
  options: VedicDashaOptions = {},
): Scene | null {
  return styled(options.style, () => build(input, options));
}

function build(input: VedicDashaInput, options: VedicDashaOptions): Scene | null {
  if (!valid(input)) return null;
  const S = options.strings ?? vedicDashaWords(options.language ?? 'en');
  const density =
    options.density ?? (layoutOf(options.style).density as Density | undefined) ?? 'labelled';
  const named = density !== 'glyphs';
  const full = density === 'full';
  const { left, barW } = DASHA_FRAME;
  const right = left + barW;
  const periods = input.periods;
  const depth = dashaDepth(input);
  const T0 = ms((periods[0] as VedicDashaNode).start);
  const T1 = ms((periods[periods.length - 1] as VedicDashaNode).end);
  const X = (t: number) => round2(left + (barW * (Math.min(T1, Math.max(T0, t)) - T0)) / (T1 - T0));
  const chain = new Map((input.running?.chain ?? []).map((c) => [c.level, c]));
  const asOf = input.running ? ms(input.running.asOf) : Number.NaN;
  const showMarker = input.running !== null && asOf >= T0 && asOf < T1;
  const rel: Relations = new Map();

  // ---- the rows' places ----
  let y = 24;
  const sysBase = y + 12;
  if (named) y += 20;
  const asOfBase = y + 11;
  if (named && showMarker) y += 18;
  const markerTop = showMarker ? (named ? asOfBase + 4 : y - 6) : 0;
  const rowTop: number[] = [];
  for (let l = 1; l <= depth; l++) {
    if (named) y += 16;
    rowTop.push(y);
    y += (ROW_H[l - 1] as number) + (l < depth ? 8 : 0);
  }
  const barsBottom = y;

  // ---- the periods, level by level ----
  const gridNodes: SceneNode[] = [];
  const cycleNodes: SceneNode[] = [];
  const geo = new Map<number, { x: number; y: number; w: number; h: number; key: string }>();
  let current = periods.map((node, i) => ({ node, path: [i] as number[] }));
  for (let level = 1; level <= depth; level++) {
    const top = rowTop[level - 1] as number;
    const h = ROW_H[level - 1] as number;
    const [tone, width] = FRAME_STROKE[level - 1] as readonly [Tone, number];
    const next: typeof current = [];
    for (const { node, path } of current) {
      const key = `vedic.dasha.period.${path.join('.')}`;
      const x0 = X(ms(node.start));
      const x1 = X(ms(node.end));
      const w = round2(x1 - x0);
      const c = chain.get(level);
      const running = !!c && c.lord === node.lord && c.start === node.start && c.end === node.end;
      gridNodes.push(
        group(
          key,
          [
            {
              type: 'rect',
              key: `${key}.frame`,
              role: 'cell',
              x: x0,
              y: top,
              w,
              h,
              tone,
              fill: 'face',
              width,
            },
          ],
          {
            role: 'cell',
            label: `${fill(S.level, level)}${S.comma}${node.name}`,
            title: `${node.name}${S.comma}${dashaDate(node.start)} ${S.to} ${dashaDate(node.end)}`,
            ...lordTerm(node.lord),
          },
        ),
      );
      if (running) geo.set(level, { x: x0, y: top, w, h, key });
      const word =
        level <= 2
          ? segmentText(node.name, w, level === 1 ? BASE[density] : BASE_L2, !named || level === 2)
          : null;
      if (word) {
        cycleNodes.push(
          text(
            `${key}.name`,
            word.text,
            x0 + w / 2,
            middleOf(top + h / 2, word.size),
            word.size,
            'ink',
            {
              anchor: 'middle',
              role: 'name',
              ...(running ? { weight: 'bold' as const } : {}),
            },
          ),
        );
        relate(rel, key, `${key}.name`);
      }
      if (level < depth)
        (node.sub ?? []).forEach((sub, j) => {
          next.push({ node: sub, path: [...path, j] });
        });
    }
    current = next;
    if (named)
      cycleNodes.push(
        text(`vedic.dasha.level.${level}`, fill(S.level, level), left, top - 5, 10, 'muted', {
          role: 'summary',
          ...term('period-level'),
        }),
      );
  }

  // ---- the system, the as-of marker, the balance and the running list ----
  const noteNodes: SceneNode[] = [];
  const outlineNodes: SceneNode[] = [];
  if (named) {
    cycleNodes.push(
      text('vedic.dasha.caption', cap(input.system), left, sysBase, 12, 'ink', {
        weight: 'bold',
        role: 'summary',
        ...term('dasha'),
      }),
    );
    if (full)
      cycleNodes.push(
        text(
          'vedic.dasha.caption.year',
          fill(S.yearLength, { id: input.yearLength.id, n: numText(input.yearLength.days) }),
          right,
          sysBase,
          10,
          'muted',
          { anchor: 'end', role: 'summary' },
        ),
      );
  }
  const markerX = showMarker ? X(asOf) : 0;
  if (showMarker) {
    const date = fill(S.asOf, { date: dashaDate(input.running?.asOf ?? '') });
    const half = vedicSpan(date, 11) / 2;
    cycleNodes.push(
      group(
        'vedic.dasha.running.asof',
        [
          line(
            'vedic.dasha.running.asof.line',
            { x: markerX, y: markerTop },
            { x: markerX, y: round2(barsBottom + 6) },
            'ink',
            1.5,
          ),
          ...(named
            ? [
                text(
                  'vedic.dasha.running.asof.date',
                  date,
                  Math.min(right - half, Math.max(left + half, markerX)),
                  asOfBase,
                  11,
                  'ink',
                  { anchor: 'middle', role: 'summary' },
                ),
              ]
            : []),
        ],
        { role: 'mark', label: date, ...term('running-chain') },
      ),
    );
  }
  for (const [level, g] of geo) {
    const key = `vedic.dasha.running.outline.${level}`;
    outlineNodes.push({
      type: 'rect',
      key,
      role: 'mark',
      x: g.x,
      y: g.y,
      w: g.w,
      h: g.h,
      tone: 'ink',
      width: 3,
    });
    relate(rel, g.key, key);
  }

  let yb = barsBottom;
  if (named) {
    // The balance: from the birth to the end of the first period, a bracket under the bars.
    const first = periods[0] as VedicDashaNode;
    const e1 = ms(first.end);
    const bx = X(e1 - input.balance.days * 86_400_000);
    const ex = X(e1);
    yb = barsBottom + 18;
    const yearsText = fill(S.years, { n: numText(input.balance.years) });
    const daysText = fill(S.days, { n: numText(input.balance.days) });
    const balanceLabel = `${S.balance}${S.colon}${yearsText}${S.comma}${daysText}`;
    cycleNodes.push(
      group(
        'vedic.dasha.balance',
        [
          line('vedic.dasha.balance.bracket', { x: bx, y: yb }, { x: ex, y: yb }, 'ink', 1.5),
          line(
            'vedic.dasha.balance.tick.birth',
            { x: bx, y: yb - 5 },
            { x: bx, y: yb + 5 },
            'ink',
            1.5,
          ),
          line(
            'vedic.dasha.balance.tick.end',
            { x: ex, y: yb - 5 },
            { x: ex, y: yb + 5 },
            'ink',
            1.5,
          ),
          text('vedic.dasha.balance.birth', S.birth, bx, yb + 20, 10, 'muted', { role: 'summary' }),
          text(
            'vedic.dasha.balance.years',
            `${S.balance}${S.colon}${yearsText}`,
            bx,
            yb + 34,
            11,
            'ink',
            {
              weight: 'bold',
              role: 'number',
            },
          ),
          ...(full
            ? [
                text('vedic.dasha.balance.days', daysText, bx, yb + 48, 11, 'ink', {
                  role: 'number',
                }),
              ]
            : []),
        ],
        { role: 'mark', label: balanceLabel, ...term('balance') },
      ),
    );
    y = yb + (full ? 68 : 54);

    // The running list: one row for each level of the chain, so that levels 4 and 5 (only in the chain) are here too.
    cycleNodes.push(
      text('vedic.dasha.running.title', S.running, left, y, 12, 'ink', {
        weight: 'bold',
        role: 'summary',
        ...term('running-chain'),
      }),
    );
    y += 6;
    if (!input.running || chain.size === 0)
      cycleNodes.push(
        text('vedic.dasha.running.none', S.none, left, y + 14, 11, 'muted', { role: 'summary' }),
      );
    else
      for (const c of input.running.chain) {
        y += 18;
        const key = `vedic.dasha.running.chain.${c.level}`;
        const kids: SceneNode[] = [
          text(`${key}.level`, String(c.level), left, y, 11, 'ink', {
            weight: 'bold',
            role: 'number',
          }),
          text(`${key}.name`, c.name, left + 24, y, 11, 'ink', { role: 'name' }),
        ];
        if (c.level > MAX_LEVEL)
          kids.push(
            text(`${key}.note`, S.notCommon, left + 150, y, 10, 'muted', { role: 'summary' }),
          );
        if (full)
          kids.push(
            text(`${key}.start`, dashaDate(c.start), left + 280, y, 10, 'muted', {
              role: 'number',
            }),
            text(`${key}.end`, dashaDate(c.end), left + 380, y, 10, 'muted', { role: 'number' }),
          );
        cycleNodes.push(
          group(key, kids, {
            role: 'mark',
            label: `${fill(S.level, c.level)}${S.comma}${c.name}`,
            ...term('running-chain'),
          }),
        );
        const outline = geo.get(c.level);
        if (outline) {
          relate(rel, key, outline.key);
          relate(rel, key, `vedic.dasha.running.outline.${c.level}`);
        }
      }
    y += 12;
    if (input.levels > depth) {
      y += 6;
      noteNodes.push(
        text(
          'vedic.dasha.note.bars',
          fill(S.barsShow, { n: depth, m: input.levels }),
          left,
          y + 8,
          10,
          'muted',
          {
            role: 'summary',
          },
        ),
      );
      y += 14;
    }
    if (full) {
      wrapText(S.firstNote, 10, barW).forEach((l, i) => {
        noteNodes.push(
          text(`vedic.dasha.note.first.${i}`, l, left, y + 8, 10, 'muted', {
            role: 'summary',
          }),
        );
        y += 14;
      });
      y += 4;
    }
  } else y = barsBottom + 12;

  // ---- the scene ----
  const height = round2(y + 12);
  const background: SceneNode[] = [
    {
      type: 'rect',
      key: 'vedic.dasha.background',
      role: 'background',
      x: 0,
      y: 0,
      w: DASHA_FRAME.width,
      h: height,
      tone: 'paper',
      fill: 'paper',
      width: 1,
    },
    ...noteNodes,
  ];
  const layers: Layer[] = [
    { name: 'background', nodes: background },
    { name: 'grid', nodes: gridNodes },
    { name: 'cycles', nodes: [...cycleNodes, ...outlineNodes] },
  ];
  applyLinks(layers, rel);

  const facts = [
    `${cap(input.system)}${S.stop}`,
    `${fill(S.level, 1)}${S.colon}${periods.map((p) => p.name).join(S.comma)}${S.stop}`,
    `${S.balance}${S.colon}${fill(S.years, { n: numText(input.balance.years) })}${S.comma}${fill(S.days, { n: numText(input.balance.days) })}${S.stop}`,
    input.running
      ? `${S.running}${S.colon}${input.running.chain.map((c) => `${fill(S.level, c.level)} ${c.name}`).join(S.semi)}${S.stop} ${fill(S.asOf, { date: dashaDate(input.running.asOf) })}${S.stop}`
      : `${S.running}${S.colon}${S.none}${S.stop}`,
  ].join(' ');
  return makeScene({
    width: DASHA_FRAME.width,
    height,
    title: options.label ? `${S.title}: ${options.label}` : S.title,
    desc: `${S.desc} ${facts}`,
    density,
    layers,
  });
}

// ---- the marks and the arrow keys ----------------------------------------------------------------------------------------------------

/** A focusable period, level 1 first. `level` lets the figure keep the keyboard to the levels whose cells are wide enough to show a focus ring. */
export type VedicDashaMark = MesoamericanBirthMark & { level: number };
/** The focusable cells of a dasha scene: every period, level 1 left to right, then level 2, then level 3. */
export function vedicDashaMarks(scene: Pick<Scene, 'layers'>): VedicDashaMark[] {
  const frames = new Map<string, { x: number; y: number; w: number; h: number }>();
  for (const n of walkNodes(scene.layers))
    if (n.type === 'rect' && n.key.endsWith('.frame'))
      frames.set(n.key.slice(0, -'.frame'.length), { x: n.x, y: n.y, w: n.w, h: n.h });
  const out: VedicDashaMark[] = [];
  for (const layer of scene.layers)
    if (layer.name === 'grid')
      for (const n of layer.nodes) {
        const box = n.type === 'g' && n.role === 'cell' ? frames.get(n.key) : undefined;
        if (n.type === 'g' && box)
          out.push({
            key: n.key,
            label: n.label ?? n.key,
            term: n.term,
            box,
            level: n.key.split('.').length - 3,
          });
      }
  return out;
}

export type DashaDirection = BirthDirection;
/** Where an arrow key leads: the nearest period in that direction whose span overlaps this one's (Down from a period reaches a sub-period under it, Up its parent). The same rule as the Mesoamerican cells'. */
export const vedicDashaNavigate = mesoamericanBirthNavigate;
