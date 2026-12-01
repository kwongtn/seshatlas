// The Human Design centres picture (MM.D wave 4, docs/handoffs/mm-diagrams-status.md 3.4, the owner's answer of 2026-12-01: "Neutral ring
// built in; conventional only as your own pack"): the nine centres on a ring of OUR OWN geometry (`human-design-geometry.ts`), the 36 channels
// as straight lines between the two centres each joins, and the gate numbers at the channel ends. It is NOT the conventional arrangement: no
// body-shaped figure, nothing arranged after anybody's chart. Ids and numbers only (P2, ADR-0125): the picture and every string it carries
// name no gate, channel, centre, type or authority, and say nothing of what an id or a number means.
//
// DEFINED IS TOLD BY A PATTERN AND A WORD, NEVER BY HUE, TONE, WEIGHT OR FILL: a centre the payload lists has a second ring inside it, a channel
// it lists is a SOLID line and every other channel a DASHED one; the stroke tone and width are the same for every centre and every channel,
// whatever the payload says (a test holds this). The word ("Defined" or "Not defined") is in the group's title and in the table twin, and, at
// the density `full`, beside each centre. A key under the picture (three rows, at every density) says what the ring and the two strokes are.
// Neutral tones only (ink, muted, line.strong, paper, face); no new tone, role, layer name, glyph key or node type.
//
// THE GUARD (silent wrong drawing is the risk). The payload does not say which two centres a channel joins nor which gates a centre holds: that
// is `HD_CHANNEL_CENTRES`, true for the standard tables only. So `humanDesignCentresOf` answers the typed state `pack_not_standard` unless the
// payload names the standard pack (`pack.pack` and `pack.hash`, `HD_STANDARD_PACK`, `HD_STANDARD_HASH`) and every listed centre and channel is
// one the standard tables have; the builder then draws ONE frame with ONE sentence, never a half picture. The server answers null for the state
// (the typed refusal of the route), as it does for a nakshatra payload without its names.
//
// WHAT IT READS: `payload.centres`, `payload.channels` and `payload.pack.{pack, hash}` ONLY. No cell, no type, no authority, no profile, no cross,
// no design instant, no time: the picture reads no birth place and no birth time as such (the server draws it with the place withheld).
//
// Every drawn text is ONE fixed word of the strings table, or ONE number (a gate: 1 to 64; a centre: 1 to 9). A text with data in it (the title
// of a centre, "Channel 11-56, Defined") is a tooltip or an accessible label, never drawn. The description separates its ids with commas and
// holds no run of 8 digits (the redactor's phone pattern reads `11-56 12-22` as a telephone number).
// Keys are language independent: `hd.background`, `hd.caption`, `hd.centre.<n>` (group: `.frame`, `.ring` for a defined one, `.number`, `.word` at
// `full`), `hd.channel.<a-b>` (group: `.line`), `hd.channel.<a-b>.gate.<g>` (the number at the end of gate g), `hd.legend.<ring|solid|dashed>`
// (group: the sample and `.text`), `hd.state.*`.
import type { HumanDesignPayload } from '../providers/human-design.js';
import { wrapText } from './header.js';
import {
  type HumanDesignCentresStrings,
  humanDesignCentresWords,
} from './human-design-centres-strings.js';
import {
  HD_CENTRE_COUNT,
  HD_CHANNEL_IDS,
  HD_FRAME,
  HD_GATE_SIZE,
  HD_STANDARD_HASH,
  HD_STANDARD_PACK,
  hdCentrePoint,
  hdChannelLine,
} from './human-design-geometry.js';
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
import { HUMAN_DESIGN_CENTRES_TERMS, type HumanDesignCentresTerm, termProp } from './terms.js';
import type { Tone } from './tones.js';
import {
  applyLinks,
  circle,
  group,
  line,
  type Relations,
  relate,
  round2,
  scriptOf,
} from './western-parts.js';

// ---- the closed lists ------------------------------------------------------------------------------------------------------------

/** The families of node keys the picture uses (a key is `hd.` + one of these + `.` + more, or exactly one of these). A test holds every key to the list. */
export const HUMAN_DESIGN_CENTRES_MARKS = [
  'background',
  'caption',
  'centre',
  'channel',
  'legend',
  'state',
] as const;

/** The term ids of the picture (namespace `human-design`, the `human-design-glossary` guide) are the closed list of `terms.ts`. */
export { HUMAN_DESIGN_CENTRES_TERMS, type HumanDesignCentresTerm };

const term = (name: HumanDesignCentresTerm) => termProp('human-design', name);

// ---- the input -------------------------------------------------------------------------------------------------------------------

export type HumanDesignCentresInput =
  | {
      status: 'ok';
      /** The defined centres as numbers 1 to 9, ascending. */
      centres: readonly number[];
      /** The defined channels as `a-b`, in the order of the standard pack. */
      channels: readonly string[];
    }
  /** The chart was calculated with another chart-data pack than the standard one (or lists an id the standard tables do not have): the calm typed state. */
  | { status: 'pack_not_standard' };

export type HumanDesignCentresOptions = {
  /** `en`, `zh-CN` or `zh-TW`: picks the words. */
  language?: string;
  /** Default: the style's density, else `labelled`. `glyphs`: the centres and the lines; `labelled` adds the gate numbers and the caption; `full` adds the word beside each centre. */
  density?: Density;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The look (ADR-0075). Never changes a calculation. */
  style?: ChartStyle;
  /** The words, when the caller has them (default: `humanDesignCentresWords(language)`). */
  strings?: HumanDesignCentresStrings;
};

// ---- the adapter -------------------------------------------------------------------------------------------------------------------

const ids = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string');
const CENTRE = /^centre-([1-9])$/;

/**
 * The centres picture of a stored payload as the builder reads it. Null for a value that is not a Human Design payload (nothing to draw);
 * `pack_not_standard` for a chart that did not use the standard pack, or that lists an id the standard tables do not have. `_language` is kept
 * so that the web calls the adapters alike.
 */
export function humanDesignCentresOf(
  payload: HumanDesignPayload,
  _language = 'en',
): HumanDesignCentresInput | null {
  if (!payload || typeof payload !== 'object' || !ids(payload.centres) || !ids(payload.channels))
    return null;
  const standard =
    payload.pack?.pack === HD_STANDARD_PACK && payload.pack?.hash === HD_STANDARD_HASH;
  const centres = payload.centres.map((c) => Number(CENTRE.exec(c)?.[1] ?? 0));
  if (!standard || centres.includes(0) || payload.channels.some((c) => !HD_CHANNEL_IDS.includes(c)))
    return { status: 'pack_not_standard' };
  return {
    status: 'ok',
    centres: [...new Set(centres)].sort((a, b) => a - b),
    channels: HD_CHANNEL_IDS.filter((c) => payload.channels.includes(c)),
  };
}

/** One row of the table twin: the nine centres, then the 36 channels. `id` is the centre's number or the channel's `a-b`; one id in each cell. */
export type HumanDesignCentresRow = { kind: 'centre' | 'channel'; id: string; defined: boolean };

/** The table twin: a row for each centre and each channel, with whether the payload lists it. Empty for the typed state. */
export function humanDesignCentresRows(input: HumanDesignCentresInput): HumanDesignCentresRow[] {
  if (input.status !== 'ok') return [];
  return [
    ...Array.from({ length: HD_CENTRE_COUNT }, (_, i) => ({
      kind: 'centre' as const,
      id: String(i + 1),
      defined: input.centres.includes(i + 1),
    })),
    ...HD_CHANNEL_IDS.map((id) => ({
      kind: 'channel' as const,
      id,
      defined: input.channels.includes(id),
    })),
  ];
}

// ---- geometry ----------------------------------------------------------------------------------------------------------------------

const { width: W, centre: R } = HD_FRAME;
/** The inner circle of a defined centre. */
const RING_IN = R - 6;
/** The key under the picture: three rows, 22 apart; the sample sits at 40 to 72, the text at 84. */
const LEGEND = { y: 628, rowH: 22, sampleX: 40, sampleW: 32, textX: 84 } as const;
const HEIGHT = LEGEND.y + 3 * LEGEND.rowH + 6;

const ASCENT = 0.8;
const DESCENT = 0.22;
const middleOf = (y: number, size: number) => y + ((ASCENT - DESCENT) / 2) * size;

type TextExtra = {
  anchor?: TextNode['anchor'];
  weight?: TextNode['weight'];
  role?: Role;
  term?: string;
  halo?: Tone;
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
  ...(extra.halo ? { halo: extra.halo } : {}),
});

/** The dash of a channel the payload does not list: the only thing, with the second ring of a centre, that tells it from a listed one. */
const DASH = [4, 3] as const;
const STROKE = { tone: 'line.strong', width: 1.5 } as const;

// ---- the builder -------------------------------------------------------------------------------------------------------------------

/** The scene of a Human Design payload, or null when it is not one. A payload of another pack gives the typed state, not null. */
export function buildHumanDesignCentresScene(
  payload: HumanDesignPayload,
  options: HumanDesignCentresOptions = {},
): Scene | null {
  const input = humanDesignCentresOf(payload, options.language ?? 'en');
  return input ? buildHumanDesignCentresInputScene(input, options) : null;
}

/** The scene of an input, or null when the input is not one (a centre number or a channel id the standard tables lack). */
export function buildHumanDesignCentresInputScene(
  input: HumanDesignCentresInput,
  options: HumanDesignCentresOptions = {},
): Scene | null {
  return styled(options.style, () => build(input, options));
}

function valid(i: HumanDesignCentresInput | null | undefined): boolean {
  if (i?.status === 'pack_not_standard') return true;
  if (i?.status !== 'ok') return false;
  return (
    Array.isArray(i.centres) &&
    Array.isArray(i.channels) &&
    i.centres.every((c) => Number.isInteger(c) && c >= 1 && c <= HD_CENTRE_COUNT) &&
    i.channels.every((c) => HD_CHANNEL_IDS.includes(c))
  );
}

function build(input: HumanDesignCentresInput, options: HumanDesignCentresOptions): Scene | null {
  if (!valid(input)) return null;
  const S = options.strings ?? humanDesignCentresWords(options.language ?? 'en');
  const density =
    options.density ?? (layoutOf(options.style).density as Density | undefined) ?? 'labelled';
  if (input.status !== 'ok') return stateScene(S, density, options.label);
  const glyphs = density === 'glyphs';
  const full = density === 'full';
  const rel: Relations = new Map();
  const word = (defined: boolean) => (defined ? S.defined : S.notDefined);

  // ---- the channels: a solid line when listed, a dashed one when not; the same tone and width ----
  const channelNodes: SceneNode[] = [];
  const gateNodes: SceneNode[] = [];
  for (const id of HD_CHANNEL_IDS) {
    const l = hdChannelLine(id);
    if (!l) continue;
    const defined = input.channels.includes(id);
    const key = `hd.channel.${id}`;
    channelNodes.push(
      group(
        key,
        [
          line(
            `${key}.line`,
            { x: l.ends[0].x, y: l.ends[0].y },
            { x: l.ends[1].x, y: l.ends[1].y },
            STROKE.tone,
            STROKE.width,
            {
              role: 'aspect',
              ...(defined ? term('defined') : {}),
              ...(defined ? {} : { dash: DASH }),
            },
          ),
        ],
        {
          role: 'aspect',
          label: `${S.channel} ${id}`,
          title: `${S.channel} ${id}${S.comma}${word(defined)}`,
          ...term('channel'),
        },
      ),
    );
    for (const e of l.ends) {
      relate(rel, key, `hd.centre.${e.centre}`);
      if (glyphs) continue;
      const gk = `${key}.gate.${e.gate}`;
      gateNodes.push(
        text(
          gk,
          String(e.gate),
          e.label.x,
          middleOf(e.label.y, HD_GATE_SIZE),
          HD_GATE_SIZE,
          'muted',
          {
            anchor: 'middle',
            role: 'number',
            halo: 'paper',
            ...term('gate'),
          },
        ),
      );
      relate(rel, key, gk);
    }
  }

  // ---- the centres: a circle, a second ring inside it when listed, its number, at `full` the word beside it ----
  const centreNodes: SceneNode[] = [];
  for (let n = 1; n <= HD_CENTRE_COUNT; n++) {
    const c = hdCentrePoint(n);
    const defined = input.centres.includes(n);
    const key = `hd.centre.${n}`;
    const children: SceneNode[] = [
      circle(`${key}.frame`, c, R, STROKE.tone, STROKE.width, { role: 'cell', fill: 'face' }),
      ...(defined
        ? [
            circle(`${key}.ring`, c, RING_IN, STROKE.tone, STROKE.width, {
              role: 'mark',
              ...term('defined'),
            }),
          ]
        : []),
      text(`${key}.number`, String(n), c.x, middleOf(c.y, 16), 16, 'ink', {
        anchor: 'middle',
        role: 'number',
      }),
    ];
    if (full) {
      // Outside the ring, away from the lines: above or below for the top and bottom centres, to the side for the others.
      const side = Math.sin(((n - 1) * 2 * Math.PI) / HD_CENTRE_COUNT);
      const up = Math.cos(((n - 1) * 2 * Math.PI) / HD_CENTRE_COUNT) > 0;
      const near = Math.abs(side) <= 0.34;
      const at = near
        ? { x: c.x, y: c.y + (up ? -1 : 1) * (R + 13) }
        : { x: c.x + Math.sign(side) * (R + 8), y: c.y };
      children.push(
        text(`${key}.word`, word(defined), at.x, middleOf(at.y, 10), 10, 'muted', {
          anchor: near ? 'middle' : side > 0 ? 'start' : 'end',
          role: 'name',
          halo: 'paper',
        }),
      );
    }
    centreNodes.push(
      group(key, children, {
        role: 'cell',
        label: `${S.centre} ${n}`,
        title: `${S.centre} ${n}${S.comma}${word(defined)}`,
        ...term('centre'),
      }),
    );
  }

  // ---- the key: a second ring, a solid line, a dashed line, each with its words ----
  const legendNodes: SceneNode[] = [];
  const row = (i: number) => LEGEND.y + i * LEGEND.rowH;
  const sampleLine = (name: string, i: number, extra: { dash?: readonly number[] }) =>
    line(
      `hd.legend.${name}.sample`,
      { x: LEGEND.sampleX, y: row(i) },
      { x: LEGEND.sampleX + LEGEND.sampleW, y: row(i) },
      STROKE.tone,
      STROKE.width,
      { role: 'aspect', ...extra },
    );
  const legendText = (name: string, i: number, words: string) =>
    text(`hd.legend.${name}.text`, words, LEGEND.textX, middleOf(row(i), 11), 11, 'muted', {
      role: 'summary',
    });
  const ringAt = { x: LEGEND.sampleX + LEGEND.sampleW / 2, y: row(0) };
  legendNodes.push(
    group(
      'hd.legend.ring',
      [
        circle('hd.legend.ring.outer', ringAt, 9, STROKE.tone, STROKE.width, {
          role: 'cell',
          fill: 'face',
        }),
        circle('hd.legend.ring.sample', ringAt, 5, STROKE.tone, STROKE.width, { role: 'mark' }),
        legendText('ring', 0, S.legendRing),
      ],
      { role: 'summary', label: S.legendRing, ...term('defined') },
    ),
    group('hd.legend.solid', [sampleLine('solid', 1, {}), legendText('solid', 1, S.legendSolid)], {
      role: 'summary',
      label: S.legendSolid,
      ...term('defined'),
    }),
    group(
      'hd.legend.dashed',
      [sampleLine('dashed', 2, { dash: DASH }), legendText('dashed', 2, S.legendDashed)],
      { role: 'summary', label: S.legendDashed },
    ),
  );

  const background: SceneNode[] = [
    {
      type: 'rect',
      key: 'hd.background',
      role: 'background',
      x: 0,
      y: 0,
      w: W,
      h: HEIGHT,
      tone: 'paper',
      fill: 'paper',
      width: 1,
    },
  ];
  if (!glyphs)
    background.push(
      text('hd.caption', S.caption, 24, middleOf(32, 15), 15, 'ink', {
        weight: 'bold',
        role: 'summary',
      }),
    );

  const layers: Layer[] = [
    { name: 'background', nodes: background },
    { name: 'aspects', nodes: channelNodes },
    { name: 'grid', nodes: centreNodes },
    { name: 'degrees', nodes: gateNodes },
    { name: 'terms', nodes: legendNodes },
  ];
  applyLinks(layers, rel);

  const list = (xs: readonly (string | number)[]) => (xs.length ? xs.join(S.comma) : S.none);
  return makeScene({
    width: W,
    height: HEIGHT,
    title: options.label ? `${S.title}: ${options.label}` : S.title,
    desc: [
      glyphs ? S.descGlyphs : S.desc,
      `${S.definedCentres}${S.colon}${list(input.centres)}${S.stop}`,
      `${S.definedChannels}${S.colon}${list(input.channels)}${S.stop}`,
    ].join(' '),
    density,
    layers,
  });
}

/** The typed state of a chart of another pack: one frame, one sentence, nothing drawn from the payload. */
function stateScene(
  S: HumanDesignCentresStrings,
  density: Density,
  label: string | undefined,
): Scene {
  const sentence = wrapText(S.standardOnly, 13, 560);
  const frameH = 24 + 20 * sentence.length + 16;
  const height = frameH + 40;
  const layers: Layer[] = [
    {
      name: 'background',
      nodes: [
        {
          type: 'rect',
          key: 'hd.background',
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
          key: 'hd.state.frame',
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
          text(`hd.state.text.${i}`, l, 40, 20 + 32 + 20 * i, 13, 'ink', { role: 'summary' }),
        ),
      ],
    },
  ];
  return makeScene({
    width: W,
    height,
    title: label ? `${S.title}: ${label}` : S.title,
    desc: S.standardOnly,
    density,
    layers,
  });
}
