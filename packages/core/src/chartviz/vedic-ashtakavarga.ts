// The Vedic Ashtakavarga picture (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.3): the South Indian square (the fixed boxes of
// `vedic-square.ts`, imported, never copied: Mesha is the second box of the top row, clockwise) with, in each of the twelve boxes, the
// NUMBER OF POINTS of ONE table: the Sun's, the Moon's, Mars', Mercury's, Jupiter's, Venus', Saturn's, the Ascendant's, or the seven
// added (`sav`). The name of that table is in the middle (`table` picks it; it is the target, NOT the provider's option
// `ashtakavarga_table`, which is the pack's own table id and which the payload records as `ashtakavarga.table`).
//
// WHAT IT READS (the server's place gate relies on this list), all inside the opt-in block `payload.ashtakavarga`: `.status`, `.reason`
// (a typed state), `.table` (the pack's table id, written at the density `full` only), `.bav[<seven>].{target, points}`, `.lagna.points`
// and `.sav`; and, as the squares do, `payload.labels.rashi` (the twelve names in the order of the zodiac: the position of a key is the
// sign number) and `payload.lagna.{status, rashi}` for the Ascendant's box ONLY. It reads no `rule_held` (the rule-held lines are houses
// counted from a reference and rule ids, not counts by sign, and SPEC 12.13 gives the picture no place for them: nothing is drawn from
// them), no `grahas`, no `houses`, no `dasha`, no `panchang`, no `vargas`, no `.hash`, `.contributors` or `options`.
// THE PLACE: the whole block is place-derived (the Ascendant is a source of every table). Without a place the payload holds only
// `{ status: 'unavailable', reason: 'location_required' | 'place_withheld' }` and nothing else of the block, and the picture is then ONE
// frame with ONE sentence and no number, no sign and no Ascendant. The South boxes are numbered by sign, never by house, so the numbering
// needs no Ascendant. With the block `ok`, every count is place-derived and the Ascendant's box is marked (a stroke and the word, in the
// `angles` layer, from the density `labelled` up, as the South square does): a scene with the numbers is a scene of a chart that had the place.
//
// Names and numbers only (P2): nothing says what a point, a table or a sign means; no total is drawn (no sum of a table, no total of all,
// no total in the table twin), no threshold, no mark on a count, no ranking and no pattern name. Every box has the same fill and
// stroke and every count the same tone, size and weight, whatever its value: no hue, no weight and no outline by count. The tab's own
// column "Seven added" is the payload's `sav`: it is a table of the picture like the others, not a total. No new tone, role, layer name,
// glyph key or node type. One number per text node, and a number is always next to the name of its sign in every label, tooltip and
// description (`Mesha: 3`), never a run of counts the redactor could take for a telephone number.
// Keys are language independent: `vedic.ashtakavarga.box.<sign>[.frame|.points|.sign|.name]`, `vedic.ashtakavarga.mark.asc[.stroke|.name]`,
// `vedic.ashtakavarga.caption.<title|pack|table id>`, `vedic.ashtakavarga.frame`, `vedic.ashtakavarga.state.*`.
import type { VedicPayload } from '../providers/vedic.js';
import { wrapText } from './header.js';
import {
  type Density,
  type GroupNode,
  type Layer,
  makeScene,
  type Role,
  type Scene,
  type SceneNode,
  type TextNode,
} from './scene.js';
import { type ChartStyle, layoutOf, styled } from './style.js';
import { termProp } from './terms.js';
import type { Tone } from './tones.js';
import {
  VEDIC_ASHTAKAVARGA_REASONS,
  VEDIC_ASHTAKAVARGA_TABLES,
  type VedicAshtakavargaReason,
  type VedicAshtakavargaStrings,
  type VedicAshtakavargaTable,
  vedicAshtakavargaWords,
} from './vedic-ashtakavarga-strings.js';
import { VEDIC_FRAME, vedicSouthRect } from './vedic-square.js';
import {
  applyLinks,
  group,
  line,
  type Relations,
  relate,
  round2,
  scriptOf,
} from './western-parts.js';

export type { VedicAshtakavargaReason, VedicAshtakavargaTable };
export { VEDIC_ASHTAKAVARGA_REASONS, VEDIC_ASHTAKAVARGA_TABLES };

// ---- the closed lists ------------------------------------------------------------------------------------------------------------

/** The families of node keys the picture uses (a key is `vedic.` + one of these + `.` + more, or exactly one of these). A test holds every key to the list. */
export const VEDIC_ASHTAKAVARGA_MARKS = [
  'ashtakavarga.background',
  'ashtakavarga.frame',
  'ashtakavarga.box',
  'ashtakavarga.caption',
  'ashtakavarga.mark',
  'ashtakavarga.state',
] as const;

/** The names of the glossary terms this picture adds, namespace `vedic` (a guide serves them: `vedic-glossary`). */
export const VEDIC_ASHTAKAVARGA_TERM_NAMES = ['bindu', 'sarva'] as const;
/**
 * The term ids of the picture that are NOT yet in `terms.ts` (the wiring adds them to `SPACES['vedic-ashtakavarga']`): `vedic:bindu` on the
 * count of each box of a graha's or the Ascendant's table, `vedic:sarva` on the count of each box of the seven added and on its name in
 * the middle. They are set on the nodes directly (`termProp` would drop an id the closed list does not hold yet).
 */
export const VEDIC_ASHTAKAVARGA_TERMS: readonly string[] = VEDIC_ASHTAKAVARGA_TERM_NAMES.map(
  (n) => `vedic:${n}`,
);
/** The ids the name of a table in the middle and the Ascendant's mark carry: the squares' ids (the seven planets and the Ascendant). */
export const VEDIC_ASHTAKAVARGA_OTHER_TERMS: readonly string[] = [
  'planet:sun',
  'planet:moon',
  'planet:mars',
  'planet:mercury',
  'planet:jupiter',
  'planet:venus',
  'planet:saturn',
  'angle:ascendant',
];
const BINDU = 'vedic:bindu';
const SARVA = 'vedic:sarva';

/** The table drawn when the caller names none: the seven added, the one picture of the whole block. */
export const VEDIC_ASHTAKAVARGA_DEFAULT_TABLE: VedicAshtakavargaTable = 'sav';

// ---- the input -------------------------------------------------------------------------------------------------------------------

export type VedicAshtakavargaInput =
  | {
      status: 'ok';
      /** The pack's table id (`ashtakavarga.table`), or null when it is not a plain id: written at the density `full` only. */
      pack: string | null;
      /** The twelve sign names in the order of the zodiac (`labels.rashi`), or null when the payload does not hold exactly twelve. */
      names: readonly string[] | null;
      /** The sign (1 to 12) of the Ascendant, or null when the payload has none: the Ascendant's box is not marked. */
      ascendant: number | null;
      /** The twelve counts of each table, Mesha first. */
      tables: Readonly<Record<VedicAshtakavargaTable, readonly number[]>>;
    }
  /** The block is there and says why it has no counts: the calm typed state. */
  | { status: 'unavailable'; reason: VedicAshtakavargaReason };

/** One row of the table twin: one for each of the twelve signs, Mesha first. One number in each cell, and no total of a row or of a column. */
export type VedicAshtakavargaRow = {
  /** 1 (Mesha) to 12 (Meena). */
  sign: number;
  name: string | null;
  /** The sign of the Ascendant is told by the word in the table (the Ascendant mark of the picture). */
  ascendant: boolean;
  /** The count of every table in this sign, in the order of `VEDIC_ASHTAKAVARGA_TABLES` (the tab's own columns). */
  points: Readonly<Record<VedicAshtakavargaTable, number>>;
};

export type VedicAshtakavargaOptions = {
  /** `en`, `zh-CN` or `zh-TW`: picks the words (the sign names are the payload's, in every language). */
  language?: string;
  /** Default: the style's density, else `labelled`. `glyphs`: the counts and the name of the table; `full` adds the sign names and the pack's table id. */
  density?: Density;
  /** The table drawn (`sun` ... `saturn`, `lagna`, `sav`). Default `sav`. A value that is not one of the nine gives no scene (null). */
  table?: VedicAshtakavargaTable;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The look (ADR-0075). Never changes a calculation. */
  style?: ChartStyle;
  /** The words, when the caller has them (default: `vedicAshtakavargaWords(language)`). */
  strings?: VedicAshtakavargaStrings;
};

// ---- the adapter -------------------------------------------------------------------------------------------------------------------

const isTable = (t: unknown): t is VedicAshtakavargaTable =>
  (VEDIC_ASHTAKAVARGA_TABLES as readonly unknown[]).includes(t);
const isReason = (r: unknown): r is VedicAshtakavargaReason =>
  (VEDIC_ASHTAKAVARGA_REASONS as readonly unknown[]).includes(r);
const isCount = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 999;
const counts = (v: unknown): readonly number[] | null =>
  Array.isArray(v) && v.length === 12 && v.every(isCount) ? (v as number[]) : null;
/** A plain id of a pack's table that the picture may write: letters, digits, `.`, `_` and `-`, at most 20 characters, and at most one number of at most four digits (nothing the redactor could read as a telephone number). */
const plainId = (s: unknown): s is string => {
  if (typeof s !== 'string' || !/^[A-Za-z][A-Za-z0-9._-]{0,19}$/.test(s)) return false;
  const digits = s.match(/\d+/g) ?? [];
  return digits.length <= 1 && digits.every((d) => d.length <= 4);
};

/**
 * The Ashtakavarga of a stored payload as the picture reads it. Null when the block is OFF (the payload has no `ashtakavarga` key: the
 * option is off, which the person decides) or is not a block this reader knows; `unavailable` with the payload's reason when the block
 * is on and has no counts. `_language` is kept so that the web calls the adapters alike: the payload's labels are in one language.
 */
export function vedicAshtakavargaOf(
  payload: VedicPayload,
  _language = 'en',
): VedicAshtakavargaInput | null {
  const a = payload?.ashtakavarga;
  if (!a || typeof a !== 'object') return null;
  if (a.status === 'unavailable')
    return isReason(a.reason) ? { status: 'unavailable', reason: a.reason } : null;
  if (a.status !== 'ok') return null;
  const tables = {} as Record<VedicAshtakavargaTable, readonly number[]>;
  for (const id of VEDIC_ASHTAKAVARGA_TABLES) {
    const c = counts(
      id === 'sav'
        ? a.sav
        : id === 'lagna'
          ? a.lagna?.points
          : Array.isArray(a.bav)
            ? a.bav.find((b) => b?.target === id)?.points
            : undefined,
    );
    if (!c) return null;
    tables[id] = c;
  }
  const labels = payload.labels?.rashi;
  const keys = labels && typeof labels === 'object' ? Object.keys(labels) : [];
  const named =
    keys.length === 12 && keys.every((k) => typeof labels?.[k] === 'string' && labels[k] !== '');
  const lagna = payload.lagna;
  const at = lagna?.status === 'ok' && keys.length === 12 ? keys.indexOf(lagna.rashi) + 1 : 0;
  return {
    status: 'ok',
    pack: plainId(a.table) ? a.table : null,
    names: named ? keys.map((k) => labels?.[k] as string) : null,
    ascendant: at > 0 ? at : null,
    tables,
  };
}

/** The table twin: one row for each of the twelve signs, every table in its own cell, one number in each. Empty for the typed state. */
export function vedicAshtakavargaRows(input: VedicAshtakavargaInput): VedicAshtakavargaRow[] {
  if (input.status !== 'ok') return [];
  return Array.from({ length: 12 }, (_, i) => ({
    sign: i + 1,
    name: input.names?.[i] ?? null,
    ascendant: input.ascendant === i + 1,
    points: Object.fromEntries(
      VEDIC_ASHTAKAVARGA_TABLES.map((t) => [t, input.tables[t][i] as number]),
    ) as Record<VedicAshtakavargaTable, number>,
  }));
}

// ---- geometry ----------------------------------------------------------------------------------------------------------------------

const ASCENT = 0.8;
const DESCENT = 0.22;
const middleOf = (cy: number, size: number) => cy + ((ASCENT - DESCENT) / 2) * size;
/** The size of a count by density: one size for every box of a picture, whatever the count. */
const COUNT_SIZE: Readonly<Record<Density, number>> = { glyphs: 52, labelled: 44, full: 38 };
const NUMERAL = 12;
const ASC_SIZE = 11;
const NAME_SIZE = 10;
const CENTRE = VEDIC_FRAME.size / 2;

type TextExtra = {
  anchor?: TextNode['anchor'];
  weight?: TextNode['weight'];
  role?: Role;
  label?: string;
  title?: string;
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
  ...(extra.label !== undefined ? { label: extra.label } : {}),
  ...(extra.title !== undefined ? { title: extra.title } : {}),
  ...(extra.term !== undefined ? { term: extra.term } : {}),
});

/** The term of a table's name in the middle: the seven added, a planet, or the Ascendant. */
const tableTerm = (t: VedicAshtakavargaTable) =>
  t === 'sav'
    ? { term: SARVA }
    : t === 'lagna'
      ? termProp('angle', 'ascendant')
      : termProp('planet', t);

// ---- the builder -------------------------------------------------------------------------------------------------------------------

/** The scene of a payload, or null when its block is off (or the table is not one of the nine). A block that is on without counts gives the typed state. */
export function buildVedicAshtakavargaScene(
  payload: VedicPayload,
  options: VedicAshtakavargaOptions = {},
): Scene | null {
  const input = vedicAshtakavargaOf(payload, options.language ?? 'en');
  return input ? buildVedicAshtakavargaInputScene(input, options) : null;
}

/** The scene of an input, or null when the input is not twelve counts of each table (or the table is not one of the nine). */
export function buildVedicAshtakavargaInputScene(
  input: VedicAshtakavargaInput,
  options: VedicAshtakavargaOptions = {},
): Scene | null {
  return styled(options.style, () => build(input, options));
}

function valid(i: VedicAshtakavargaInput | null | undefined): boolean {
  if (i?.status === 'unavailable') return isReason(i.reason);
  if (i?.status !== 'ok') return false;
  return (
    (i.pack === null || typeof i.pack === 'string') &&
    (i.names === null ||
      (Array.isArray(i.names) &&
        i.names.length === 12 &&
        i.names.every((n) => typeof n === 'string' && n !== ''))) &&
    (i.ascendant === null ||
      (Number.isInteger(i.ascendant) && i.ascendant >= 1 && i.ascendant <= 12)) &&
    VEDIC_ASHTAKAVARGA_TABLES.every((t) => counts(i.tables?.[t]) !== null)
  );
}

function build(input: VedicAshtakavargaInput, options: VedicAshtakavargaOptions): Scene | null {
  if (!valid(input)) return null;
  const table = options.table ?? VEDIC_ASHTAKAVARGA_DEFAULT_TABLE;
  if (!isTable(table)) return null;
  const S = options.strings ?? vedicAshtakavargaWords(options.language ?? 'en');
  // A style's own word for the Ascendant mark (`vedic.asc`), as the squares take it.
  const asc = options.style?.labels?.['vedic.asc'] ?? S.asc;
  const density =
    options.density ?? (layoutOf(options.style).density as Density | undefined) ?? 'labelled';
  if (input.status !== 'ok') return stateScene(S, input.reason, density, options.label);

  const numerals = density !== 'glyphs';
  const named = density === 'full' && input.names !== null;
  const showAsc = numerals && input.ascendant !== null;
  const size = COUNT_SIZE[density];
  const tableName = S.tables[table];
  const rel: Relations = new Map();
  const gridNodes: SceneNode[] = [];
  const signNodes: SceneNode[] = [];
  const angleNodes: SceneNode[] = [];
  const cycleNodes: SceneNode[] = [];
  const facts: string[] = [];

  for (let sign = 1; sign <= 12; sign++) {
    const r = vedicSouthRect(sign);
    const n = (input.tables[table] as readonly number[])[sign - 1] as number;
    const key = `vedic.ashtakavarga.box.${sign}`;
    const where = input.names?.[sign - 1] ?? `${S.sign} ${sign}`;
    const said = `${where}${S.colon}${n}`;
    gridNodes.push(
      group(
        key,
        [
          {
            type: 'rect',
            key: `${key}.frame`,
            role: 'cell',
            x: r.x,
            y: r.y,
            w: r.w,
            h: r.h,
            tone: 'line.strong',
            fill: 'face',
            width: 1.5,
          },
        ],
        // The box carries the term of its count too: the mark a person pins is the box, and its (i) is looked up on the mark itself.
        { role: 'cell', label: where, title: said, term: table === 'sav' ? SARVA : BINDU },
      ),
    );
    cycleNodes.push(
      text(`${key}.points`, String(n), r.x + r.w / 2, middleOf(r.y + r.h / 2, size), size, 'ink', {
        anchor: 'middle',
        role: 'number',
        label: said,
        title: said,
        term: table === 'sav' ? SARVA : BINDU,
      }),
    );
    relate(rel, key, `${key}.points`);
    if (numerals) {
      signNodes.push(
        text(
          `${key}.sign`,
          String(sign),
          r.x + r.w - 6,
          r.y + 8 + ASCENT * NUMERAL,
          NUMERAL,
          'muted',
          {
            anchor: 'end',
            role: 'number',
          },
        ),
      );
      relate(rel, key, `${key}.sign`);
    }
    if (named) {
      signNodes.push(
        text(`${key}.name`, where, r.x + r.w / 2, r.y + r.h - 8, NAME_SIZE, 'muted', {
          anchor: 'middle',
          role: 'name',
        }),
      );
      relate(rel, key, `${key}.name`);
    }
    if (showAsc && input.ascendant === sign) {
      const mark: GroupNode = group(
        'vedic.ashtakavarga.mark.asc',
        [
          line(
            'vedic.ashtakavarga.mark.asc.stroke',
            { x: r.x, y: r.y + 30 },
            { x: r.x + 30, y: r.y },
            'ink',
            2,
            { role: 'tick' },
          ),
          text(
            'vedic.ashtakavarga.mark.asc.name',
            asc,
            r.x + 34,
            r.y + 8 + ASCENT * ASC_SIZE,
            ASC_SIZE,
            'ink',
            { weight: 'bold', role: 'mark' },
          ),
        ],
        { role: 'mark', label: asc, ...termProp('angle', 'ascendant') },
      );
      angleNodes.push(mark);
      relate(rel, key, mark.key);
    }
    facts.push(said);
  }
  gridNodes.push({
    type: 'rect',
    key: 'vedic.ashtakavarga.frame',
    role: 'ring',
    x: VEDIC_FRAME.margin,
    y: VEDIC_FRAME.margin,
    w: VEDIC_FRAME.side,
    h: VEDIC_FRAME.side,
    tone: 'line.strong',
    width: 2.5,
  });

  // The middle of the square: the name of the table always; the word Ashtakavarga from `labelled`; the pack's table id at `full`.
  const pack =
    density === 'full' && input.pack !== null ? S.packTable.replace('{id}', input.pack) : '';
  const middle = (at: number, k: string, s: string, sz: number, tone: Tone, extra: TextExtra) =>
    cycleNodes.push(
      text(`vedic.ashtakavarga.caption.${k}`, s, CENTRE, middleOf(at, sz), sz, tone, {
        anchor: 'middle',
        role: 'summary',
        ...extra,
      }),
    );
  if (!numerals)
    middle(CENTRE, table, tableName, 24, 'ink', { weight: 'bold', ...tableTerm(table) });
  else {
    const top = pack ? CENTRE - 32 : CENTRE - 18;
    middle(top, 'title', S.caption, 22, 'ink', { weight: 'bold' });
    middle(top + 36, table, tableName, 20, 'ink', tableTerm(table));
    if (pack) middle(top + 68, 'pack', pack, 11, 'muted', {});
  }

  const layers: Layer[] = [
    {
      name: 'background',
      nodes: [
        {
          type: 'rect',
          key: 'vedic.ashtakavarga.background',
          role: 'background',
          x: 0,
          y: 0,
          w: VEDIC_FRAME.size,
          h: VEDIC_FRAME.size,
          tone: 'paper',
          fill: 'paper',
          width: 1,
        },
      ],
    },
    { name: 'grid', nodes: gridNodes },
    { name: 'signs', nodes: signNodes },
    { name: 'angles', nodes: angleNodes },
    { name: 'cycles', nodes: cycleNodes },
  ];
  applyLinks(layers, rel);
  return makeScene({
    width: VEDIC_FRAME.size,
    height: VEDIC_FRAME.size,
    title: options.label ? `${S.title}: ${options.label}` : S.title,
    desc: `${S.desc.replace('{table}', tableName)} ${facts.join(S.semi)}${S.stop}`,
    density,
    layers,
  });
}

/** The typed state of a block that is on and has no counts: one frame, one sentence, no number, no sign and no Ascendant. */
function stateScene(
  S: VedicAshtakavargaStrings,
  reason: VedicAshtakavargaReason,
  density: Density,
  label: string | undefined,
): Scene {
  const W = VEDIC_FRAME.size;
  const sentence = wrapText(S.states[reason], 13, 560);
  const frameH = 24 + 20 * sentence.length + 16;
  const height = frameH + 40;
  const layers: Layer[] = [
    {
      name: 'background',
      nodes: [
        {
          type: 'rect',
          key: 'vedic.ashtakavarga.background',
          role: 'background',
          x: 0,
          y: 0,
          w: W,
          h: height,
          tone: 'paper',
          fill: 'paper',
          width: 1,
        },
        {
          type: 'rect',
          key: 'vedic.ashtakavarga.state.frame',
          role: 'cell',
          x: 20,
          y: 20,
          w: W - 40,
          h: frameH,
          tone: 'line',
          fill: 'face',
          width: 1,
        },
        ...sentence.map((l, i) =>
          text(`vedic.ashtakavarga.state.text.${i}`, l, 40, 20 + 32 + 20 * i, 13, 'ink', {
            role: 'summary',
          }),
        ),
      ],
    },
  ];
  return makeScene({
    width: W,
    height,
    title: label ? `${S.title}: ${label}` : S.title,
    desc: S.states[reason],
    density,
    layers,
  });
}
