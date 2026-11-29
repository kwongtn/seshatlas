// The Luo Shu flying-star plate of the Feng Shui chart as a scene (MM.D slice F-2, docs/handoffs/mm-diagrams-status.md 3.2): nine
// palace cells in a 3 by 3 grid, South at the top unless the options say North (the pack's drawing order `se s sw / e c w / ne n nw`, a
// half turn for `north_up`; the cells keep their own labels, the text is never rotated). Option `plate`:
//  - `natal` (the default): in each cell the base star in the centre, the mountain star at the upper left and the water star at the upper
//    right. That corner convention is a DRAWING CHOICE (no source states it, D2 section 3): the caption names it and the table twin keeps
//    the rows. The facing and the sitting palace are marked by a stroke (solid, dashed) and, from the density `labelled`, a word.
//  - `annual` and `monthly`: one number in each cell (the annual or the monthly star); the annual plate adds plain marks, a word each, for
//    star 5, Tai Sui and the Three Killings: names and positions only (never a colour, mm-7 owner question 6). They exist only with a typed
//    target: without one (or without a date for the monthly plate) the natal plate is drawn and a typed state says the part is not in this chart.
// Names and numbers only (P2). One number in each text node, none in the description but the one of the annual plate's own sentence: a run
// of digits with separators is read as a telephone number by the redactor (`feng-shui-render.test.ts`). No new tone, role, layer or glyph.
// Keys are language independent and keyed by the PALACE ID, never the position: `fengshui.plate.cell.<id>` (the mark of a cell, 9, in the
// pack's drawing order), `...cell.<id>.<compass|base|mountain|water|star>`, `fengshui.plate.mark.<facing|sitting|star5|taisui|killing.<id>>`,
// `fengshui.plate.<period|flight>`, `fengshui.plate.note.<orientation|corners|one|annual|monthly|missing>`.
import type { FengShuiPayload } from '../providers/feng-shui.js';
import {
  FENG_SHUI_PLATE,
  type FengShuiArrow,
  type FengShuiLanguage,
  type FengShuiOrientation,
  fsText,
  middleOf,
  nameText,
  notesUnder,
  own,
  plateCellRect,
  plateStep,
} from './feng-shui-geometry.js';
import type { FengShuiStrings } from './feng-shui-strings.js';
import { type Density, type Layer, makeScene, type Scene, type SceneNode } from './scene.js';
import { type ChartStyle, layoutOf, styled } from './style.js';
import { type FENG_SHUI_PLATE_TERM_NAMES, termProp } from './terms.js';
import { applyLinks, group, type Relations, relate } from './western-parts.js';

type PlateTerm = (typeof FENG_SHUI_PLATE_TERM_NAMES)[number];

// ---- the input -------------------------------------------------------------------------------------------------------------

export type FengShuiPlateChoice = 'natal' | 'annual' | 'monthly';
export const FENG_SHUI_PLATES = [
  'natal',
  'annual',
  'monthly',
] as const satisfies readonly FengShuiPlateChoice[];

export type FengShuiPlateCell = {
  /** The palace id (`se`, `c`, ...): the key of the cell. */
  id: string;
  /** The compass point the payload's `labels.palace` gives (`SE`, `centre`). */
  compass: string;
};
export type FengShuiNatal = {
  /** The facing as measured, the palace and the mountain name it falls in (`Bing (丙)`). */
  facing: { palace: string; mountain: string; degrees: number };
  sitting: { palace: string; mountain: string };
  period: number;
  mountainFlight: 'forward' | 'reverse';
  waterFlight: 'forward' | 'reverse';
  /** The nine palaces in the pack's drawing order. */
  stars: readonly { palace: string; base: number; mountain: number; water: number }[];
};
export type FengShuiAnnualInput = {
  year: number;
  stars: readonly { palace: string; star: number }[];
  star5Palace: string;
  /** The branch names as the tab shows them (`Wu (午)`). */
  taiSui: { palace: string; branch: string };
  killings: readonly { id: string; name: string; palace: string; branch: string }[];
  /** The monthly plate, for a typed date only. */
  month: {
    index: number;
    branch: string;
    stars: readonly { palace: string; star: number }[];
  } | null;
};
export type FengShuiPlateInput = {
  /** The nine palaces in the pack's drawing order. */
  palaces: readonly FengShuiPlateCell[];
  /** Null when the payload has no flying-star block (no facing typed). */
  natal: FengShuiNatal | null;
  /** Null when no year or date is typed. */
  annual: FengShuiAnnualInput | null;
};
export type FengShuiPlateOptions = {
  strings: FengShuiStrings;
  /** Default `natal`. */
  plate?: FengShuiPlateChoice;
  /** Default: the style's density, else `labelled`. `glyphs`: the numbers and the strokes of the marks; `full` adds the mountain and the degrees of the facing. */
  density?: Density;
  /** Default `south_up`. */
  orientation?: FengShuiOrientation;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  style?: ChartStyle;
};

/** The key of the mark of a cell. */
export const fengShuiCellKey = (palace: string) => `fengshui.plate.cell.${palace}`;
/** The keys of the nine cells in the pack's drawing order: the marks of the keyboard. */
export const fengShuiCellKeys = (input: Pick<FengShuiPlateInput, 'palaces'>): string[] =>
  input.palaces.map((p) => fengShuiCellKey(p.id));

/** `navigate` of the web figure for the plate: the key of the cell to go to from the cell `active`, the cells being those of `palaces` in the pack's drawing order. */
export const fengShuiPlateNavigate =
  (palaces: readonly { id: string }[], orientation: FengShuiOrientation = 'south_up') =>
  (active: string, d: FengShuiArrow): string => {
    const i = palaces.findIndex((p) => fengShuiCellKey(p.id) === active);
    const to = i < 0 ? undefined : palaces[plateStep(i, d, orientation)];
    return to ? fengShuiCellKey(to.id) : active;
  };

/**
 * Which plate `buildFengShuiPlateScene` draws for the plate asked for, and which part is missing: the annual plate asked for without an
 * annual block, or the monthly one without a month, falls back to the natal plate with a note; null when nothing can be drawn.
 */
export function fengShuiPlateDrawn(
  input: FengShuiPlateInput,
  asked: FengShuiPlateChoice = 'natal',
): { plate: FengShuiPlateChoice; missing: 'annual' | 'monthly' | null } | null {
  if (asked === 'annual' && input?.annual) return { plate: 'annual', missing: null };
  if (asked === 'monthly' && input?.annual?.month) return { plate: 'monthly', missing: null };
  if (!input?.natal) return null;
  return { plate: 'natal', missing: asked === 'natal' ? null : asked };
}

// ---- the builder -------------------------------------------------------------------------------------------------------------

const NOTES_AT = FENG_SHUI_PLATE.top + 3 * FENG_SHUI_PLATE.cell + 16;
const MARK_SIZE = 12;
const MARK_STEP = 15;

/** The plate, or null when the input is not nine palaces with their stars, or when the plate asked for and the natal one are both missing. */
export function buildFengShuiPlateScene(
  input: FengShuiPlateInput,
  options: FengShuiPlateOptions,
): Scene | null {
  return styled(options.style, () => build(input, options));
}

type Row = { natal?: { base: number; mountain: number; water: number }; star?: number };
const isDigit = (n: unknown): n is number =>
  Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 9;

function build(input: FengShuiPlateInput, options: FengShuiPlateOptions): Scene | null {
  const palaces: readonly { id: string; compass: string }[] = input?.palaces ?? [];
  if (palaces.length !== 9 || new Set(palaces.map((p) => p.id)).size !== 9) return null;
  const drawn = fengShuiPlateDrawn(input, options.plate ?? 'natal');
  if (!drawn) return null;
  const { plate, missing } = drawn;
  const natal = input.natal;
  const annual = input.annual;
  const S = options.strings;
  const orientation = options.orientation ?? 'south_up';
  const density =
    options.density ?? (layoutOf(options.style).density as Density | undefined) ?? 'labelled';
  const glyphs = density === 'glyphs';
  const full = density === 'full';

  // The numbers of each cell by palace id; a plate that does not name the nine palaces once each is not drawn.
  const rows = new Map<string, Row>();
  const ids = new Set(palaces.map((p) => p.id));
  if (plate === 'natal' && natal) {
    for (const r of natal.stars) {
      if (!ids.has(r.palace) || rows.has(r.palace)) return null;
      if (!isDigit(r.base) || !isDigit(r.mountain) || !isDigit(r.water)) return null;
      rows.set(r.palace, { natal: { base: r.base, mountain: r.mountain, water: r.water } });
    }
  } else {
    const list = plate === 'monthly' ? annual?.month?.stars : annual?.stars;
    for (const r of list ?? []) {
      if (!ids.has(r.palace) || rows.has(r.palace) || !isDigit(r.star)) return null;
      rows.set(r.palace, { star: r.star });
    }
  }
  if (rows.size !== 9) return null;

  const compassWord = (c: string) =>
    Object.hasOwn(S.compass, c) ? S.compass[c as keyof typeof S.compass] : c;
  const rel: Relations = new Map();
  const gridNodes: SceneNode[] = [];
  const signNodes: SceneNode[] = [];
  const starNodes: SceneNode[] = [];
  const facingNodes: SceneNode[] = [];
  const markNodes: SceneNode[] = [];

  // The marks that stand in a cell, bottom up: each word on a line of its own (`stack` counts them per cell).
  const stack = new Map<string, number>();
  const lineAt = (palace: string) => {
    const n = stack.get(palace) ?? 0;
    stack.set(palace, n + 1);
    const r = plateCellRect(
      palaces.findIndex((p) => p.id === palace),
      orientation,
    );
    return { x: r.x + 12, y: r.y + r.h - 10 - n * MARK_STEP };
  };
  const slotOf = (palace: string) => palaces.findIndex((p) => p.id === palace);
  /** A mark with a word in a cell: `word` stands on the next free line of the cell; links with the cell. */
  const wordMark = (
    key: string,
    palace: string,
    word: string,
    term: PlateTerm,
    label: string,
    title: string,
  ) => {
    if (slotOf(palace) < 0) return;
    const at = lineAt(palace);
    markNodes.push(
      group(
        key,
        [
          fsText(`${key}.name`, word, at.x, at.y, MARK_SIZE, 'ink', {
            weight: 'bold',
            role: 'mark',
          }),
        ],
        {
          role: 'mark',
          label,
          title,
          ...termProp('fengshui', term),
        },
      ),
    );
    relate(rel, fengShuiCellKey(palace), key);
  };

  palaces.forEach((p, i) => {
    const r = plateCellRect(i, orientation);
    const cell = fengShuiCellKey(p.id);
    const row = rows.get(p.id) as Row;
    const compass = compassWord(p.compass);
    const centreX = r.x + r.w / 2;
    gridNodes.push(
      group(
        cell,
        [
          {
            type: 'rect',
            key: `${cell}.frame`,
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
        {
          role: 'cell',
          label: compass,
          title: row.natal
            ? `${compass}${S.comma}${S.base} ${row.natal.base}${S.comma}${S.mountain} ${row.natal.mountain}${S.comma}${S.water} ${row.natal.water}`
            : `${compass}${S.comma}${S.star} ${row.star}`,
          ...termProp('fengshui', 'palace'),
        },
      ),
    );
    if (!glyphs) {
      const k = `${cell}.compass`;
      signNodes.push(
        fsText(k, compass, centreX, middleOf(r.y + 22, 13), 13, 'muted', {
          anchor: 'middle',
          role: 'name',
        }),
      );
      relate(rel, cell, k);
    }
    const num = (
      suffix: string,
      n: number,
      x: number,
      y: number,
      size: number,
      anchor: 'start' | 'middle' | 'end',
      term: PlateTerm,
      bold = false,
    ) => {
      const k = `${cell}.${suffix}`;
      starNodes.push(
        fsText(k, String(n), x, middleOf(y, size), size, 'ink', {
          anchor,
          role: 'star',
          ...termProp('fengshui', term),
          ...(bold ? { weight: 'bold' as const } : {}),
        }),
      );
      relate(rel, cell, k);
    };
    if (row.natal) {
      num('mountain', row.natal.mountain, r.x + 16, r.y + 40, 30, 'start', 'mountain-plate');
      num('water', row.natal.water, r.x + r.w - 16, r.y + 40, 30, 'end', 'water-plate');
      num('base', row.natal.base, centreX, r.y + 98, 58, 'middle', 'base-plate', true);
    } else
      num(
        'star',
        row.star as number,
        centreX,
        r.y + r.h / 2,
        64,
        'middle',
        plate === 'monthly' ? 'monthly-plate' : 'annual-star',
        true,
      );
  });

  // The marks of the natal plate: the facing a solid stroke inside its cell, the sitting a dashed one, and (from `labelled`) the word.
  if (plate === 'natal' && natal) {
    for (const [name, m, dash] of [
      ['facing', natal.facing, undefined],
      ['sitting', natal.sitting, [7, 4] as const],
    ] as const) {
      const i = slotOf(m.palace);
      if (i < 0) continue;
      const r = plateCellRect(i, orientation);
      const key = `fengshui.plate.mark.${name}`;
      const word = name === 'facing' ? S.facing : S.sitting;
      const detail =
        name === 'facing'
          ? `${word} ${m.mountain}${Number.isFinite(natal.facing.degrees) ? ` ${natal.facing.degrees.toFixed(1)}` : ''}`
          : `${word} ${m.mountain}`;
      const children: SceneNode[] = [
        {
          type: 'rect',
          key: `${key}.stroke`,
          role: 'mark',
          x: r.x + 6,
          y: r.y + 6,
          w: r.w - 12,
          h: r.h - 12,
          tone: 'ink',
          width: name === 'facing' ? 3 : 2,
          ...(dash ? { dash } : {}),
        },
      ];
      if (!glyphs) {
        const at = lineAt(m.palace);
        children.push(
          fsText(`${key}.name`, full ? detail : word, at.x, at.y, MARK_SIZE, 'ink', {
            weight: 'bold',
            role: 'mark',
          }),
        );
      }
      facingNodes.push(
        group(key, children, {
          role: 'mark',
          label: word,
          title: `${word}${S.colon}${m.mountain}`,
          ...termProp('fengshui', name === 'facing' ? 'facing' : 'sitting'),
        }),
      );
      relate(rel, fengShuiCellKey(m.palace), key);
    }
  }
  // The marks of the annual plate: star 5, Tai Sui, the Three Killings, as words (names and positions only). The monthly plate has none: its
  // numbers are the month's, and the palace of the year's star 5 would read as a star 5 of the month.
  if (plate === 'annual' && annual) {
    const star5 = S.star5;
    wordMark('fengshui.plate.mark.star5', annual.star5Palace, star5, 'star-5', star5, star5);
    const tai = full ? `${S.taiSui} ${annual.taiSui.branch}` : S.taiSui;
    wordMark(
      'fengshui.plate.mark.taisui',
      annual.taiSui.palace,
      tai,
      'tai-sui',
      S.taiSui,
      `${S.taiSui}${S.colon}${annual.taiSui.branch}`,
    );
    for (const k of annual.killings)
      wordMark(
        `fengshui.plate.mark.killing.${k.id}`,
        k.palace,
        full ? `${k.name} ${k.branch}` : k.name,
        'three-killings',
        k.name,
        `${k.name}${S.colon}${k.branch}`,
      );
  }

  // The notes under the picture: which end is at the top, the drawing choice, then what the plate is.
  const flight = (d: string) => (d === 'forward' ? S.forward : d === 'reverse' ? S.reverse : d);
  const lines = [
    {
      key: 'fengshui.plate.note.orientation',
      text: orientation === 'south_up' ? S.southUp : S.northUp,
    },
    plate === 'natal'
      ? { key: 'fengshui.plate.note.corners', text: S.corners }
      : { key: 'fengshui.plate.note.one', text: S.oneStar },
    ...(plate === 'natal' && natal && !glyphs
      ? [
          {
            key: 'fengshui.plate.period',
            text: `${S.period} ${natal.period}`,
            ...termProp('fengshui', 'period'),
          },
          {
            key: 'fengshui.plate.flight',
            text: `${S.mountainPlate}${S.colon}${flight(natal.mountainFlight)}${S.semi}${S.waterPlate}${S.colon}${flight(natal.waterFlight)}`,
            ...termProp('fengshui', 'flight'),
          },
        ]
      : []),
    ...(plate !== 'natal' && annual && !glyphs
      ? plate === 'annual'
        ? [{ key: 'fengshui.plate.note.annual', text: `${S.annualLine} ${annual.year}` }]
        : [
            { key: 'fengshui.plate.note.monthly', text: `${S.monthlyLine} ${annual.month?.index}` },
            {
              key: 'fengshui.plate.note.annual',
              text: `${S.year} ${annual.year}${S.comma}${S.branch} ${annual.month?.branch}`,
            },
          ]
      : []),
    ...(missing
      ? [
          {
            key: 'fengshui.plate.note.missing',
            text: missing === 'annual' ? S.annualMissing : S.monthlyMissing,
          },
        ]
      : []),
  ];
  const notes = notesUnder(lines, NOTES_AT, FENG_SHUI_PLATE.size, NOTES_AT);
  const background: SceneNode[] = [
    {
      type: 'rect',
      key: 'fengshui.plate.background',
      role: 'background',
      x: 0,
      y: 0,
      w: FENG_SHUI_PLATE.size,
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
    { name: 'signs', nodes: signNodes },
    { name: 'stars', nodes: starNodes },
    { name: 'degrees', nodes: facingNodes },
    { name: 'palaces', nodes: markNodes },
  ];
  applyLinks(layers, rel);
  const title =
    plate === 'natal' ? S.plateTitle : plate === 'annual' ? S.annualTitle : S.monthlyTitle;
  const base = plate === 'natal' ? S.plateDesc : plate === 'annual' ? S.annualDesc : S.monthlyDesc;
  return makeScene({
    width: FENG_SHUI_PLATE.size,
    height: notes.height,
    title: options.label ? `${title}: ${options.label}` : title,
    desc: [
      base,
      `${orientation === 'south_up' ? S.southUp : S.northUp}${S.stop}`,
      ...(missing ? [missing === 'annual' ? S.annualMissing : S.monthlyMissing] : []),
    ].join(' '),
    density,
    layers,
  });
}

// ---- the adapter -------------------------------------------------------------------------------------------------------------

/**
 * The input of a stored payload, in `language` (names as the tab shows them, from the payload's own `labels`). Null when the payload
 * has neither a flying-star block nor an annual one (a person without a property and without a typed year has no plate).
 */
export function fengShuiPlateOf(
  payload: FengShuiPayload,
  language: FengShuiLanguage = 'en',
): FengShuiPlateInput | null {
  const f = payload?.flying_stars;
  const a = payload?.annual;
  const L = payload?.labels;
  const natal: FengShuiNatal | null =
    f?.status === 'ok'
      ? {
          facing: {
            palace: f.facing.palace,
            mountain: nameText(L?.mountain, f.facing.mountain, language),
            degrees: f.facing.degrees,
          },
          sitting: {
            palace: f.sitting.palace,
            mountain: nameText(L?.mountain, f.sitting.mountain, language),
          },
          period: f.period.number,
          mountainFlight: f.mountain_plate.direction,
          waterFlight: f.water_plate.direction,
          stars: f.palaces.map((r) => ({
            palace: r.palace,
            base: r.base,
            mountain: r.mountain,
            water: r.water,
          })),
        }
      : null;
  const annual: FengShuiAnnualInput | null =
    a?.status === 'ok'
      ? {
          year: a.year,
          stars: a.palaces.map((r) => ({ palace: r.palace, star: r.star })),
          star5Palace: a.star_5_palace,
          taiSui: {
            palace: a.tai_sui.palace,
            branch: nameText(L?.branch, a.tai_sui.branch, language),
          },
          killings: a.three_killings.map((k) => ({
            id: k.id,
            name: nameText(L?.killing, k.id, language),
            palace: k.palace,
            branch: nameText(L?.branch, k.branch, language),
          })),
          month: a.month
            ? {
                index: a.month.index,
                branch: nameText(L?.branch, a.month.branch, language),
                stars: a.month.palaces.map((r) => ({ palace: r.palace, star: r.star })),
              }
            : null,
        }
      : null;
  const order = natal?.stars ?? annual?.stars;
  if (!order) return null;
  return {
    palaces: order.map((r) => ({ id: r.palace, compass: own(L?.palace, r.palace) ?? r.palace })),
    natal,
    annual,
  };
}
