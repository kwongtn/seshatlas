// The Western counts picture (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.6, optional kind `western-counts`, family `western`): the
// natal bodies counted into a grid of four rows (the elements: fire, earth, air, water) and three columns (the modalities: cardinal, fixed,
// mutable), the number of bodies in each of the twelve cells. It is the saveable twin of the tab's counts table (`CountsTable.svelte`,
// ADR-0066), and the two read the SAME bodies: every body of `natal.bodies`, each once, as `western-counts.ts` (the helper this file
// imports `WESTERN_ELEMENTS` and `WESTERN_MODALITIES` from) counts them. A test holds the rows and the columns of this grid to that helper.
// (This file is NOT `western-counts.ts`: that one is the helper, it exists, the tab and the barrel use it, and it is not edited here.)
//
// WHAT IT READS (the server's place gate relies on this list): `payload.natal.status`, `payload.natal.reason` (a typed state) and, for each
// of `payload.natal.bodies`, its `sign` and nothing else. The payload holds NO count (no element, no modality, no total): a cell is the
// number of bodies whose sign is that cell's sign, because a sign is exactly one element and one modality (the zodiac starts at Aries:
// the element cycles with period four, the modality with three, so each of the twelve signs is one of the twelve cells). It reads no
// angle (`natal.angles`: Ascendant, Midheaven, Descendant, IC, Vertex are not counted), no house, no `body.house`, no longitude, no aspect,
// no block, no label. THE PLACE: none. A body's sign does not depend on the birth place (SPEC 12.18, "Reads and the place", puts the bodies' longitudes
// and signs in the list of fields known not to depend on the place), so the picture is the same with the place withheld, never given or
// given: it carries no `houses` or `angles` layer and no key of the place gate, and needs no place check (a test builds it from the same
// chart with the angles and houses removed and with every field but body and sign removed, and the bytes are equal).
//
// Names and numbers only (P2): nothing says what an element, a modality or a count means. No total is drawn (no row total, no column
// total, no total of all, not even the "{count} counted" of the tab's caption) and none is in the table twin; no ranking, no threshold,
// no word of balance. Every cell has the same fill and stroke and every count the same tone, size and weight, whatever its value (0
// included): no emphasis of the largest or the smallest, and no colour by element (an element is told by its name). Neutral tones only
// (ink, muted, line.strong, face, paper); no new tone, role, layer name, glyph key or node type. One number per text node.
// Keys are language independent: `western.counts.cell.<element>.<modality>[.frame|.count|.sign[.glyph|.name]]`, `western.counts.row.<element>`,
// `western.counts.column.<modality>`, `western.counts.caption`, `western.counts.axis.<elements|modalities>`, `western.counts.frame`,
// `western.counts.background`, `western.counts.state.*`. None of them is in the Western wheel's families (`western.body`, `.sign`, `.house`,
// `.angle`, `.aspect`, `.grid`, `.transit`, `.note`).
import { ZODIAC_SIGNS, type ZodiacSign } from '../providers/moon.js';
import type { WesternPayload } from '../providers/western.js';
import { hasGlyph } from './glyphs.js';
import { wrapText } from './header.js';
import {
  type Density,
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
  WESTERN_ELEMENTS,
  WESTERN_MODALITIES,
  type WesternElement,
  type WesternModality,
} from './western-counts.js';
import {
  WESTERN_COUNTS_REASONS,
  type WesternCountsReason,
  type WesternCountsStrings,
  westernCountsWords,
} from './western-counts-strings.js';
import {
  applyLinks,
  glyph,
  group,
  type Relations,
  relate,
  round2,
  scriptOf,
} from './western-parts.js';

export { WESTERN_COUNTS_REASONS, type WesternCountsReason };

// ---- the closed lists ------------------------------------------------------------------------------------------------------------

/** The families of node keys the picture uses (a key is `western.` + one of these + `.` + more, or exactly one of these). A test holds every key to the list. */
export const WESTERN_COUNTS_MARKS = [
  'counts.background',
  'counts.frame',
  'counts.cell',
  'counts.row',
  'counts.column',
  'counts.caption',
  'counts.axis',
  'counts.state',
] as const;

/**
 * The term ids of the picture that are NOT yet in `terms.ts` and that no guide defines yet (the wiring adds them to
 * `SPACES['western-counts']` and the `western-astrology-glossary` guide gains their text): the name of a row (`element:*`) and of a column
 * (`modality:*`). They are set on the nodes directly (`termProp` would drop an id the closed list does not hold yet).
 */
export const WESTERN_COUNTS_TERMS: readonly string[] = [
  ...WESTERN_ELEMENTS.map((e) => `element:${e}`),
  ...WESTERN_MODALITIES.map((m) => `modality:${m}`),
];
/** The ids that exist already (the Western tab's `sign:*`): the sign mark in the corner of each cell. */
export const WESTERN_COUNTS_OTHER_TERMS: readonly string[] = ZODIAC_SIGNS.map((s) => `sign:${s}`);

/** The sign of each cell: the one sign whose element and modality they are (the helper's order: element is the sign's index mod 4, modality mod 3). */
export const WESTERN_COUNTS_SIGN: Readonly<
  Record<WesternElement, Readonly<Record<WesternModality, ZodiacSign>>>
> = Object.fromEntries(
  WESTERN_ELEMENTS.map((e, i) => [
    e,
    Object.fromEntries(
      WESTERN_MODALITIES.map((m, j) => [
        m,
        ZODIAC_SIGNS.find((_, k) => k % 4 === i && k % 3 === j) as ZodiacSign,
      ]),
    ),
  ]),
) as Record<WesternElement, Record<WesternModality, ZodiacSign>>;

// ---- the input -------------------------------------------------------------------------------------------------------------------

export type WesternCountsCells = Readonly<
  Record<WesternElement, Readonly<Record<WesternModality, number>>>
>;

export type WesternCountsInput =
  | {
      status: 'ok';
      /** The number of natal bodies in each cell: element (row), then modality (column). */
      cells: WesternCountsCells;
    }
  /** The natal chart exists and has no positions: the calm typed state. */
  | { status: 'unavailable'; reason: WesternCountsReason };

/** One row of the table twin: one for each element, in the order of `WESTERN_ELEMENTS`. One number in each cell, and no total of a row or of a column. */
export type WesternCountsRow = {
  element: WesternElement;
  /** The three cells, in the order of `WESTERN_MODALITIES`. */
  cells: readonly { modality: WesternModality; sign: ZodiacSign; count: number }[];
};

export type WesternCountsOptions = {
  /** `en`, `zh-CN` or `zh-TW`: picks the words. */
  language?: string;
  /** Default: the style's density, else `labelled`. `glyphs`: the counts, the names of rows and columns and the sign symbols; `labelled` adds the short sign names and the caption; `full` adds the names of the two axes. */
  density?: Density;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The look (ADR-0075). Never changes a calculation. */
  style?: ChartStyle;
  /** The words, when the caller has them (default: `westernCountsWords(language)`). */
  strings?: WesternCountsStrings;
};

// ---- the adapter -------------------------------------------------------------------------------------------------------------------

const isCount = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 999;
const isReason = (r: unknown): r is WesternCountsReason =>
  (WESTERN_COUNTS_REASONS as readonly unknown[]).includes(r);

/**
 * The counts of a stored payload as the picture reads them. Null when there is no natal chart (no birth data) or one this reader does not
 * know, or a body whose sign is not one of the twelve; `unavailable` when the chart could not be computed without the birth time. `_language`
 * is kept so that the web calls the adapters alike: the picture's words are the strings', never the payload's.
 */
export function westernCountsOf(
  payload: WesternPayload,
  _language = 'en',
): WesternCountsInput | null {
  const natal = payload?.natal;
  if (!natal || typeof natal !== 'object') return null;
  if (natal.status === 'not_computable')
    return natal.reason === 'BIRTH_TIME_UNKNOWN'
      ? { status: 'unavailable', reason: 'birth_time_unknown' }
      : null;
  if (natal.status !== 'ok' || !Array.isArray(natal.bodies)) return null;
  const cells: Record<WesternElement, Record<WesternModality, number>> = Object.fromEntries(
    WESTERN_ELEMENTS.map((e) => [e, { cardinal: 0, fixed: 0, mutable: 0 }]),
  ) as Record<WesternElement, Record<WesternModality, number>>;
  for (const b of natal.bodies) {
    const i = ZODIAC_SIGNS.indexOf(b?.sign);
    if (i < 0) return null;
    const row = cells[WESTERN_ELEMENTS[i % 4] as WesternElement];
    row[WESTERN_MODALITIES[i % 3] as WesternModality]++;
  }
  return { status: 'ok', cells };
}

/** The table twin: one row for each element, one cell for each modality, one number in each. Empty for the typed state. */
export function westernCountsRows(input: WesternCountsInput): WesternCountsRow[] {
  if (input.status !== 'ok') return [];
  return WESTERN_ELEMENTS.map((element) => ({
    element,
    cells: WESTERN_MODALITIES.map((modality) => ({
      modality,
      sign: WESTERN_COUNTS_SIGN[element][modality],
      count: input.cells[element][modality],
    })),
  }));
}

// ---- geometry ----------------------------------------------------------------------------------------------------------------------

const ASCENT = 0.8;
const DESCENT = 0.22;
const middleOf = (cy: number, size: number) => cy + ((ASCENT - DESCENT) / 2) * size;
/** The size of a count by density: one size for every cell of a picture, whatever the count. */
const COUNT_SIZE: Readonly<Record<Density, number>> = { glyphs: 44, labelled: 40, full: 36 };
const MARGIN = 20;
const HEAD_W = 112;
const HEAD_H = 36;
const CELL_W = 140;
const CELL_H = 100;
const CAPTION_H = 30;
const AXIS_H = 22;
const HEAD_SIZE = 16;
const SIGN_SIZE = 16;
const NAME_SIZE = 11;
const STATE_W = 560;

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

// ---- the builder -------------------------------------------------------------------------------------------------------------------

/** The scene of a payload, or null when it has no natal chart. A chart that could not be computed without the birth time gives the typed state. */
export function buildWesternCountsScene(
  payload: WesternPayload,
  options: WesternCountsOptions = {},
): Scene | null {
  const input = westernCountsOf(payload, options.language ?? 'en');
  return input ? buildWesternCountsInputScene(input, options) : null;
}

/** The scene of an input, or null when the input is not twelve counts (or a state this builder does not know). */
export function buildWesternCountsInputScene(
  input: WesternCountsInput,
  options: WesternCountsOptions = {},
): Scene | null {
  return styled(options.style, () => build(input, options));
}

function valid(i: WesternCountsInput | null | undefined): boolean {
  if (i?.status === 'unavailable') return isReason(i.reason);
  if (i?.status !== 'ok') return false;
  return WESTERN_ELEMENTS.every((e) => WESTERN_MODALITIES.every((m) => isCount(i.cells?.[e]?.[m])));
}

function build(input: WesternCountsInput, options: WesternCountsOptions): Scene | null {
  if (!valid(input)) return null;
  const S = options.strings ?? westernCountsWords(options.language ?? 'en');
  const density =
    options.density ?? (layoutOf(options.style).density as Density | undefined) ?? 'labelled';
  if (input.status !== 'ok') return stateScene(S, input.reason, density, options.label);

  const captioned = density !== 'glyphs';
  const named = density !== 'glyphs';
  const axes = density === 'full';
  const size = COUNT_SIZE[density];
  const x0 = MARGIN + HEAD_W;
  const headTop = MARGIN + (captioned ? CAPTION_H : 0) + (axes ? AXIS_H : 0);
  const y0 = headTop + HEAD_H;
  const W = x0 + 3 * CELL_W + MARGIN;
  const H = y0 + 4 * CELL_H + MARGIN;

  const rel: Relations = new Map();
  const gridNodes: SceneNode[] = [];
  const termNodes: SceneNode[] = [];
  const bodyNodes: SceneNode[] = [];
  const facts: string[] = [];

  if (captioned)
    termNodes.push(
      text('western.counts.caption', S.caption, W / 2, middleOf(MARGIN + 12, 17), 17, 'ink', {
        anchor: 'middle',
        weight: 'bold',
        role: 'summary',
      }),
    );
  if (axes) {
    const y = MARGIN + CAPTION_H + 12;
    termNodes.push(
      text(
        'western.counts.axis.modalities',
        S.modalitiesAxis,
        x0 + (3 * CELL_W) / 2,
        y,
        12,
        'muted',
        {
          anchor: 'middle',
          role: 'name',
        },
      ),
      text('western.counts.axis.elements', S.elementsAxis, x0 - 12, y, 12, 'muted', {
        anchor: 'end',
        role: 'name',
      }),
    );
  }
  WESTERN_MODALITIES.forEach((m, j) => {
    termNodes.push(
      text(
        `western.counts.column.${m}`,
        S.modalities[m],
        x0 + j * CELL_W + CELL_W / 2,
        middleOf(headTop + HEAD_H / 2, HEAD_SIZE),
        HEAD_SIZE,
        'ink',
        { anchor: 'middle', weight: 'bold', role: 'name', term: `modality:${m}` },
      ),
    );
  });

  WESTERN_ELEMENTS.forEach((e, i) => {
    termNodes.push(
      text(
        `western.counts.row.${e}`,
        S.elements[e],
        x0 - 12,
        middleOf(y0 + i * CELL_H + CELL_H / 2, HEAD_SIZE),
        HEAD_SIZE,
        'ink',
        { anchor: 'end', weight: 'bold', role: 'name', term: `element:${e}` },
      ),
    );
    WESTERN_MODALITIES.forEach((m, j) => {
      const n = (input.cells[e] as Record<WesternModality, number>)[m];
      const sign = WESTERN_COUNTS_SIGN[e][m];
      const x = x0 + j * CELL_W;
      const y = y0 + i * CELL_H;
      const key = `western.counts.cell.${e}.${m}`;
      const where = `${S.elements[e]}${S.comma}${S.modalities[m]}`;
      const said = `${where}${S.colon}${n}`;
      gridNodes.push(
        group(
          key,
          [
            {
              type: 'rect',
              key: `${key}.frame`,
              role: 'cell',
              x,
              y,
              w: CELL_W,
              h: CELL_H,
              tone: 'line.strong',
              fill: 'face',
              width: 1.5,
            },
          ],
          { role: 'cell', label: where, title: said },
        ),
      );
      bodyNodes.push(
        text(
          `${key}.count`,
          String(n),
          x + CELL_W / 2,
          middleOf(y + CELL_H / 2 + 8, size),
          size,
          'ink',
          {
            anchor: 'middle',
            role: 'number',
            label: said,
            title: said,
          },
        ),
      );
      relate(rel, key, `${key}.count`);
      // The cell's sign: its symbol, and from `labelled` its short name (a style's own word for it, as the wheel takes it).
      const name = options.style?.labels?.[`western.sign.${sign}`] ?? S.signs[sign];
      const kids: SceneNode[] = hasGlyph(`sign.${sign}`)
        ? glyph(
            `${key}.sign.glyph`,
            `sign.${sign}`,
            { x: x + 18, y: y + 18 },
            SIGN_SIZE,
            'muted',
            false,
          )
        : [];
      if (named)
        kids.push(
          text(
            `${key}.sign.name`,
            name,
            x + 32,
            y + 18 + middleOf(0, NAME_SIZE),
            NAME_SIZE,
            'muted',
            {
              role: 'name',
            },
          ),
        );
      if (kids.length > 0) {
        termNodes.push(
          group(`${key}.sign`, kids, { role: 'sign', label: name, ...termProp('sign', sign) }),
        );
        relate(rel, key, `${key}.sign`);
      }
      facts.push(said);
    });
  });
  gridNodes.push({
    type: 'rect',
    key: 'western.counts.frame',
    role: 'ring',
    x: x0,
    y: y0,
    w: 3 * CELL_W,
    h: 4 * CELL_H,
    tone: 'line.strong',
    width: 2.5,
  });

  const layers: Layer[] = [
    {
      name: 'background',
      nodes: [
        {
          type: 'rect',
          key: 'western.counts.background',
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
    { name: 'terms', nodes: termNodes },
    { name: 'bodies', nodes: bodyNodes },
  ];
  applyLinks(layers, rel);
  return makeScene({
    width: W,
    height: H,
    title: options.label ? `${S.title}: ${options.label}` : S.title,
    desc: `${S.desc} ${facts.join(S.semi)}${S.stop}`,
    density,
    layers,
  });
}

/** The typed state of a chart without the birth time: one frame, one sentence, no number. */
function stateScene(
  S: WesternCountsStrings,
  reason: WesternCountsReason,
  density: Density,
  label: string | undefined,
): Scene {
  const sentence = wrapText(S.states[reason], 13, STATE_W - 80);
  const frameH = 24 + 20 * sentence.length + 16;
  const height = frameH + 40;
  const layers: Layer[] = [
    {
      name: 'background',
      nodes: [
        {
          type: 'rect',
          key: 'western.counts.background',
          role: 'background',
          x: 0,
          y: 0,
          w: STATE_W,
          h: height,
          tone: 'paper',
          fill: 'paper',
          width: 1,
        },
        {
          type: 'rect',
          key: 'western.counts.state.frame',
          role: 'cell',
          x: 20,
          y: 20,
          w: STATE_W - 40,
          h: frameH,
          tone: 'line',
          fill: 'face',
          width: 1,
        },
        ...sentence.map((l, i) =>
          text(`western.counts.state.text.${i}`, l, 40, 20 + 32 + 20 * i, 13, 'ink', {
            role: 'summary',
          }),
        ),
      ],
    },
  ];
  return makeScene({
    width: STATE_W,
    height,
    title: label ? `${S.title}: ${label}` : S.title,
    desc: S.states[reason],
    density,
    layers,
  });
}
