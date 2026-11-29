// The Eight Mansions compass of the Feng Shui chart as a scene (MM.D slice F-1, docs/handoffs/mm-diagrams-status.md 3.2): eight
// 45 degree sectors round a centre, the eight compass letters on the rim (the payload's `direction`: N, NE, E, SE, S, SW, W, NW), ONE
// mansion name in each sector exactly as the tab writes it, and in the centre the Kua number, the trigram and the group. The pack lists the
// eight names alphabetically on purpose: nothing here groups them, weighs them or splits four from four, no tone and no stroke tells one
// sector from another, and the compass says nothing about what a name means (P2). South is at the top unless the options say North
// (`orientation`); the letters make either reading unambiguous. No new tone, role, layer name or glyph.
// Keys are language independent: `fengshui.mansions.sector.<direction>` (the mark of a sector, 8, in the payload's order),
// `...rim.<direction>`, `...name.<direction>.<line>`, `...centre.<kua|trigram|group>`, `...note.<year|from|raw|orientation>`.
// `fengShuiMansionsOf` is the adapter from a `FengShuiPayload`; the builder takes a small input of names and numbers instead.
import { COMPASS, type Compass } from '../providers/chart-data-feng-shui.js';
import type { FengShuiPayload } from '../providers/feng-shui.js';
import {
  COMPASS_BEARING,
  compassPoint,
  FENG_SHUI_COMPASS,
  type FengShuiArrow,
  type FengShuiLanguage,
  type FengShuiOrientation,
  fsText,
  isCompass,
  mansionsStep,
  middleOf,
  nameLines,
  nameText,
  notesUnder,
  sectorPath,
} from './feng-shui-geometry.js';
import type { FengShuiStrings } from './feng-shui-strings.js';
import { type Density, type Layer, makeScene, type Scene, type SceneNode } from './scene.js';
import { type ChartStyle, layoutOf, styled } from './style.js';
import { termProp } from './terms.js';
import { applyLinks, circle, group, type Relations, relate } from './western-parts.js';

// ---- the input -------------------------------------------------------------------------------------------------------------

export type FengShuiMansion = {
  /** The compass point of the sector. */
  direction: Compass;
  /** The pack's id (`sheng-qi`): only the key of a stored payload, never drawn. */
  id: string;
  /** The name as the tab shows it: `Sheng Qi (生气)` in English, `生气` in Chinese. */
  name: string;
  /** The lines the name is drawn in (`Sheng Qi`, `(生气)`); the first is the short name that the density `glyphs` draws. */
  lines: readonly string[];
};
export type FengShuiMansionsInput = {
  /** The Kua number, 1 to 9 without 5. */
  kua: number;
  /** The year read (the 立春 or lunar year), and the raw number before the rule of 5. */
  year: number;
  raw: number;
  /** `lichun` or `lunar_new_year`: where the year read begins. */
  yearBoundary: string;
  /** The trigram and the group as the tab shows them (`Xun (巽)`, `East group (东四命)`). */
  trigram: string;
  group: string;
  /** Eight sectors, each compass point once, in the payload's order. */
  mansions: readonly FengShuiMansion[];
};
export type FengShuiMansionsOptions = {
  strings: FengShuiStrings;
  /** Default: the style's density, else `labelled`. `glyphs`: the short names and the Kua number only; `full` adds where the year read begins and the raw number. */
  density?: Density;
  /** Default `south_up`. */
  orientation?: FengShuiOrientation;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The look (ADR-0075). Never changes a calculation. */
  style?: ChartStyle;
};

/** The key of the mark of a sector, and of the three marks of the centre. */
export const fengShuiSectorKey = (direction: Compass) => `fengshui.mansions.sector.${direction}`;
export const FENG_SHUI_CENTRE_KEYS = [
  'fengshui.mansions.centre.kua',
  'fengshui.mansions.centre.trigram',
  'fengshui.mansions.centre.group',
] as const;
/** The keys of the eight sectors in the payload's order: the marks of the keyboard (the web adds the centre's three after them). */
export const fengShuiSectorKeys = (): string[] => COMPASS.map(fengShuiSectorKey);

/** `navigate` of the web figure for the compass: the key to go to from the mark `active` (a sector; from the centre only Home and End lead anywhere: the first and the last sector). */
export const fengShuiMansionsNavigate =
  (orientation: FengShuiOrientation = 'south_up') =>
  (active: string, d: FengShuiArrow): string => {
    const i = COMPASS.findIndex((c) => fengShuiSectorKey(c) === active);
    if (i < 0)
      return d === 'Home' ? fengShuiSectorKey('N') : d === 'End' ? fengShuiSectorKey('NW') : active;
    return fengShuiSectorKey(COMPASS[mansionsStep(i, d, orientation)] as Compass);
  };

// ---- the builder -------------------------------------------------------------------------------------------------------------

const LETTER_SIZE = 18;
const NAME_SIZE: Readonly<Record<Density, number>> = { glyphs: 19, labelled: 15, full: 15 };
const NOTES_AT = 636;

/** The compass, or null when the input is not eight sectors with each compass point once, or the Kua number is not a number. */
export function buildFengShuiMansionsScene(
  input: FengShuiMansionsInput,
  options: FengShuiMansionsOptions,
): Scene | null {
  return styled(options.style, () => build(input, options));
}

function build(input: FengShuiMansionsInput, options: FengShuiMansionsOptions): Scene | null {
  const ms: readonly FengShuiMansion[] = input?.mansions ?? [];
  if (ms.length !== 8) return null;
  if (!ms.every((m) => isCompass(m?.direction) && m.lines?.length > 0)) return null;
  if (new Set(ms.map((m) => m.direction)).size !== 8) return null;
  if (!Number.isInteger(input.kua) || !Number.isFinite(input.year)) return null;
  const S = options.strings;
  const orientation = options.orientation ?? 'south_up';
  const density =
    options.density ?? (layoutOf(options.style).density as Density | undefined) ?? 'labelled';
  const glyphs = density === 'glyphs';
  const full = density === 'full';
  const { cx, cy, rim, letters, inner, label } = FENG_SHUI_COMPASS;
  const centre = { x: cx, y: cy };
  const dirWord = (d: Compass) => S.compass[d];
  const rel: Relations = new Map();

  // The sectors (the marks), the centre disc and the rim.
  const gridNodes: SceneNode[] = ms.map((m) => {
    const key = fengShuiSectorKey(m.direction);
    return group(
      key,
      [
        {
          type: 'path',
          key: `${key}.frame`,
          role: 'cell',
          d: sectorPath(m.direction, orientation),
          tone: 'line.strong',
          fill: 'face',
          width: 1.5,
        },
      ],
      {
        role: 'cell',
        label: m.name,
        title: `${dirWord(m.direction)}${S.comma}${m.name}`,
        ...termProp('fengshui', 'eight-mansions'),
      },
    );
  });
  gridNodes.push(
    circle('fengshui.mansions.centre.disc', centre, inner, 'line.strong', 1.5, {
      role: 'cell',
      fill: 'face',
    }),
    circle('fengshui.mansions.rim', centre, rim, 'line.strong', 2.5, { role: 'ring' }),
  );

  // The eight compass letters on the rim, in the payload's order, upright in both orientations.
  const letterNodes: SceneNode[] = COMPASS.map((d) => {
    const at = compassPoint(letters, COMPASS_BEARING[d], orientation);
    const key = `fengshui.mansions.rim.${d}`;
    const g = group(
      key,
      [
        fsText(`${key}.name`, dirWord(d), at.x, middleOf(at.y, LETTER_SIZE), LETTER_SIZE, 'ink', {
          anchor: 'middle',
          weight: 'bold',
          role: 'name',
        }),
      ],
      { role: 'name', label: dirWord(d), ...termProp('fengshui', 'direction') },
    );
    relate(rel, fengShuiSectorKey(d), key);
    return g;
  });

  // One name in each sector: one line, or two when the Chinese stands in brackets under the English.
  // One size for every name: the Chinese alone (one line) is drawn larger than English with its brackets (two).
  const size =
    glyphs || ms.every((m) => m.lines.length === 1) ? NAME_SIZE.glyphs : NAME_SIZE[density];
  const nameNodes: SceneNode[] = ms.flatMap((m) => {
    const lines = glyphs ? [m.lines[0] as string] : m.lines;
    const at = compassPoint(label, COMPASS_BEARING[m.direction], orientation);
    const pitch = 1.25 * size;
    return lines.map((line, i) => {
      const key = `fengshui.mansions.name.${m.direction}.${i}`;
      relate(rel, fengShuiSectorKey(m.direction), key);
      return fsText(
        key,
        line,
        at.x,
        middleOf(at.y + (i - (lines.length - 1) / 2) * pitch, size),
        size,
        'ink',
        { anchor: 'middle', role: 'name' },
      );
    });
  });

  // The centre: the Kua number (the word Kua above it from the density `labelled`), then the trigram and the group.
  const numberAt = glyphs ? cy : cy - 12;
  const kuaChildren: SceneNode[] = [
    ...(glyphs
      ? []
      : [
          fsText(
            'fengshui.mansions.centre.kua.word',
            S.kua,
            cx,
            middleOf(cy - 50, 13),
            13,
            'muted',
            { anchor: 'middle', role: 'name' },
          ),
        ]),
    fsText(
      'fengshui.mansions.centre.kua.number',
      String(input.kua),
      cx,
      middleOf(numberAt, 46),
      46,
      'ink',
      {
        anchor: 'middle',
        weight: 'bold',
        role: 'number',
      },
    ),
  ];
  const centreNodes: SceneNode[] = [
    group(FENG_SHUI_CENTRE_KEYS[0], kuaChildren, {
      role: 'mark',
      label: `${S.kua} ${input.kua}`,
      ...termProp('fengshui', 'kua'),
    }),
    ...(glyphs
      ? []
      : [
          group(
            FENG_SHUI_CENTRE_KEYS[1],
            [
              fsText(
                `${FENG_SHUI_CENTRE_KEYS[1]}.name`,
                input.trigram,
                cx,
                middleOf(cy + 30, 15),
                15,
                'ink',
                {
                  anchor: 'middle',
                  role: 'name',
                },
              ),
            ],
            { role: 'mark', label: input.trigram, ...termProp('fengshui', 'trigram') },
          ),
          group(
            FENG_SHUI_CENTRE_KEYS[2],
            [
              fsText(
                `${FENG_SHUI_CENTRE_KEYS[2]}.name`,
                input.group,
                cx,
                middleOf(cy + 52, 12),
                12,
                'muted',
                {
                  anchor: 'middle',
                  role: 'name',
                },
              ),
            ],
            { role: 'mark', label: input.group, ...termProp('fengshui', 'group') },
          ),
        ]),
  ];

  // The notes under the picture: which end is at the top, the year read and, at `full`, where it begins and the raw number.
  const boundary = Object.hasOwn(S.boundary, input.yearBoundary)
    ? S.boundary[input.yearBoundary as keyof typeof S.boundary]
    : input.yearBoundary;
  const notes = notesUnder(
    [
      {
        key: 'fengshui.mansions.note.orientation',
        text: orientation === 'south_up' ? S.southUp : S.northUp,
      },
      ...(glyphs
        ? []
        : [{ key: 'fengshui.mansions.note.year', text: `${S.yearRead}${S.colon}${input.year}` }]),
      ...(full
        ? [
            { key: 'fengshui.mansions.note.from', text: `${S.yearFrom}${S.colon}${boundary}` },
            { key: 'fengshui.mansions.note.raw', text: `${S.rawNumber}${S.colon}${input.raw}` },
          ]
        : []),
    ],
    NOTES_AT,
    FENG_SHUI_COMPASS.size,
  );
  const background: SceneNode[] = [
    {
      type: 'rect',
      key: 'fengshui.mansions.background',
      role: 'background',
      x: 0,
      y: 0,
      w: FENG_SHUI_COMPASS.size,
      h: notes.height,
      tone: 'paper',
      fill: 'paper',
      width: 1,
    },
    ...notes.nodes,
  ];

  const layers: Layer[] = [
    { name: 'background', nodes: background },
    { name: 'grid', nodes: gridNodes },
    { name: 'signs', nodes: letterNodes },
    { name: 'palaces', nodes: nameNodes },
    { name: 'centre', nodes: centreNodes },
  ];
  applyLinks(layers, rel);
  const title = S.mansionsTitle;
  const facts = `${ms.map((m) => `${dirWord(m.direction)} ${m.name}`).join(S.semi)}${S.semi}${S.kua} ${input.kua}${S.stop}`;
  return makeScene({
    width: FENG_SHUI_COMPASS.size,
    height: notes.height,
    title: options.label ? `${title}: ${options.label}` : title,
    desc: [
      glyphs ? S.mansionsDescGlyphs : S.mansionsDesc,
      `${orientation === 'south_up' ? S.southUp : S.northUp}${S.stop}`,
      facts,
    ].join(' '),
    density,
    layers,
  });
}

// ---- the adapter -------------------------------------------------------------------------------------------------------------

/**
 * The input of a stored payload, in `language` (the names as the tab shows them, from the payload's own `labels`). Null when the
 * payload has no Kua block (a property has none: the facing alone makes no compass of mansions) or its eight sectors are not eight
 * compass points.
 */
export function fengShuiMansionsOf(
  payload: FengShuiPayload,
  language: FengShuiLanguage = 'en',
): FengShuiMansionsInput | null {
  const k = payload?.kua;
  if (k?.status !== 'ok' || !Array.isArray(k.mansions)) return null;
  const L = payload.labels;
  const mansions = k.mansions.map((m) => ({
    direction: m.direction,
    id: m.id,
    name: nameText(L?.mansion, m.id, language),
    lines: nameLines(L?.mansion, m.id, language),
  }));
  if (mansions.length !== 8 || new Set(mansions.map((m) => m.direction)).size !== 8) return null;
  return {
    kua: k.number,
    year: k.year,
    raw: k.raw,
    yearBoundary: k.year_boundary,
    trigram: nameText(L?.trigram, k.trigram, language),
    group: nameText(L?.group, k.group, language),
    mansions,
  };
}
