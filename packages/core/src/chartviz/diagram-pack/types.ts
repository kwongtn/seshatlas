// Diagram packs (CP phase 2, ADR-0134, docs/CHART-DIAGRAM-PACKS.md): the closed constants, the limits and the shapes of a LOADED pack. A
// diagram pack is a method pack with `adapter: chart-diagram`; its `diagram.yaml` (a template over the closed scene model), optional
// `art.yaml` (path data) and `samples/*.json` are read by `load.ts`, drawn by `build.ts`. Browser-safe: no imports at run time except
// the closed lists of the scene (tones, layers) and the shared hostile-key test.
import type { Density, LayerName, Role } from '../scene.js';
import type { Tone } from '../tones.js';

export const DIAGRAM_SCHEMA = 'seshatlas/diagram/v1';
export const ART_SCHEMA = 'seshatlas/diagram-art/v1';
/** The grammar release. A pack is written against one; a newer pack on an older build is refused (unknown keys are refused, not ignored). */
export const DIAGRAM_LIBRARY_VERSION = 1;

/** The numbers every pack is held to. A test can read them; none is a promise to a pack author beyond what the doc says. */
export const DIAGRAM_LIMITS = {
  /** Nesting of function calls in one expression. */
  exprDepth: 6,
  /** `for` inside `for`. */
  forNesting: 3,
  /** Iterations of one `for` (its literal list, its count, its declared `max`). */
  forIterations: 64,
  /** `g` and `for` nested in a template. */
  templateDepth: 8,
  /** Segments of a pointer. */
  pointerDepth: 8,
  /** Scene nodes after expansion; the serializer's own cap is 5000 with the layer groups, so the pack's share is smaller. */
  nodes: 4900,
  /** Expression evaluations in one build. */
  evaluations: 20_000,
  /** Template entries (nodes, `for`, `g`) and expression nodes in one pack. */
  entries: 2000,
  exprNodes: 20_000,
  /** The one text a node may carry (the serializer's own cap is 500). */
  textLength: 200,
  reads: 200,
  credits: 16,
  options: 4,
  tables: 16,
  optionValues: 8,
  samples: 8,
  /** `JSON.stringify` length of one sample payload. */
  sampleBytes: 262_144,
  tableColumns: 8,
  /** The footer line a pack's credits make (`credits.ts`); the footer wraps, but a pack cannot ask for a page of it. */
  creditLineLength: 400,
} as const;

/** Per-pack art budget (docs/CHART-DIAGRAM-PACKS.md, "The art budget"). Paths pass `parsePathData` first (400 segments, 4 KB each). */
export const ART_LIMITS = {
  items: 128,
  /** The real day-sign files have 5 to 60 `<path>` elements (chart-plugins.md section 2). */
  pathsPerItem: 64,
  bytesPerItem: 16 * 1024,
  /** Twice the 126 KB of a complete real 20-sign set. Template `d` strings count here too. */
  bytesPerPack: 256 * 1024,
  /** About 35 bytes a segment: 256 KiB is some 7500 segments. */
  segmentsPerPack: 8192,
  /** A box side, and the range of a coordinate (-box to 2 x box, the larger side). */
  box: 1000,
} as const;

/** The three densities every picture has (`density` is a built-in variable of every template). */
export const DIAGRAM_DENSITIES = [
  'glyphs',
  'labelled',
  'full',
] as const satisfies readonly Density[];

export const DIAGRAM_FAMILIES = ['western', 'ziwei', 'bazi', 'vedic', 'cycles'] as const;
export type DiagramFamily = (typeof DIAGRAM_FAMILIES)[number];

/** The eleven chart providers a diagram may read (`CHART_PROVIDER_IDS`; a test holds the two lists equal). */
export const DIAGRAM_PROVIDERS = [
  'ziwei',
  'bazi',
  'western-astrology',
  'mesoamerican',
  'hebrew',
  'human-design',
  'vedic',
  'feng-shui',
  'numerology',
  'gematria',
  'kp',
] as const;
export type DiagramProvider = (typeof DIAGRAM_PROVIDERS)[number];

/** The roles a template may use: all of `Role` except `background`, which is the engine's own paper (a test holds the list complete). */
export const DIAGRAM_ROLES = [
  'ring',
  'sign',
  'house',
  'angle',
  'aspect',
  'body',
  'point',
  'tick',
  'glyph',
  'name',
  'number',
  'mark',
  'cell',
  'palace',
  'star',
  'summary',
  'flying',
  'pillar',
  'cycle',
  'bar',
  'term',
  'ghost',
] as const satisfies readonly Role[];

/** Layers a template may NOT use: the engine's header and footer (the credit line is not the pack's to draw). */
export const RESERVED_LAYERS = ['header', 'footer'] as const satisfies readonly LayerName[];
/** Layers that carry the place: refused unless the pack declares `reads_place: true`. */
export const PLACE_LAYERS = ['houses', 'angles'] as const satisfies readonly LayerName[];

export const CREDIT_WHAT = ['art', 'layout', 'text'] as const;
export const CREDIT_USE = ['shared', 'personal'] as const;
export type Credit = {
  what: (typeof CREDIT_WHAT)[number];
  /** An SPDX id or expression (`CC0-1.0`, `CC-BY-4.0 AND MIT`) or `LicenseRef-...`. */
  licence: string;
  author: string;
  /** An https address, shown as text only (the template has no field that can take a URL). */
  source?: string;
  /** One plain line, printable ASCII (or the outlined set when a checker is given), in the footer of every saved file. */
  attribution: string;
  use: (typeof CREDIT_USE)[number];
};

// ---- expressions --------------------------------------------------------------------------------------------------------------

/** What a value may be at run time. A point is a list of two numbers. */
export type Value = number | string | boolean | null | Value[] | { [k: string]: Value };

/**
 * The typing rule that keeps calculation in the providers: `lit` (written in the template), `payload` (a pointer, or a `label`, `fmt`,
 * `lookup`, `index`, `len`, `if` of payload things) or `computed` (arithmetic and `polar`/`scale` over anything not literal). A
 * `computed` value drives coordinates, sizes, widths and repeat counts ONLY.
 */
export type Cls = 'lit' | 'payload' | 'computed';

export const FUNCTIONS = [
  'ptr',
  'lit',
  'add',
  'sub',
  'mul',
  'div',
  'mod',
  'min',
  'max',
  'round',
  'index',
  'len',
  'lookup',
  'eq',
  'in',
  'not',
  'and',
  'or',
  'if',
  'fmt',
  'label',
  'polar',
  'scale',
] as const;
export type FnName = (typeof FUNCTIONS)[number];
export const FMT_MODES = ['int', 'fixed1', 'fixed2'] as const;

/** A pointer segment: a fixed key, or a loop variable written `{i}` (a number at run time). */
export type Seg = string | { v: string };

export type Expr =
  | { k: 'lit'; v: Value; cls: 'lit' }
  | { k: 'ptr'; segs: Seg[]; cls: 'payload' }
  | { k: 'var'; name: string; cls: Cls }
  | { k: 'fn'; fn: FnName; args: Expr[]; cls: Cls }
  | { k: 'pair'; a: Expr; b: Expr; cls: Cls };

/** A key or `term` string with `{var}` holes. */
export type Tpl = (string | { v: string })[];

export type Mark = { label: Expr; row: Expr[] };

type Common = { layer: LayerName; key: Tpl; role?: (typeof DIAGRAM_ROLES)[number]; mark?: Mark };
export type ShapeLook = {
  tone: Expr;
  fill?: Expr;
  width?: Expr;
  dash?: number[];
  cap?: 'round' | 'butt';
};
export type TemplateNode =
  | (Common & { type: 'g'; term?: Tpl; nodes: Entry[] })
  | (Common & { type: 'path'; d: string; at?: Expr; scale?: Expr; term?: Tpl } & ShapeLook)
  | (Common & { type: 'path'; art: string; at: Expr; size: Expr; term?: Tpl })
  | (Common & { type: 'line'; from: Expr; to: Expr; term?: Tpl } & ShapeLook)
  | (Common & { type: 'circle'; at: Expr; r: Expr; term?: Tpl } & ShapeLook)
  | (Common & { type: 'rect'; at: Expr; w: Expr; h: Expr; term?: Tpl } & ShapeLook)
  | (Common & {
      type: 'text';
      at: Expr;
      text: Expr;
      size: Expr;
      tone: Expr;
      halo?: Expr;
      anchor: 'start' | 'middle' | 'end';
      weight?: 'normal' | 'bold';
      rotate?: Expr;
      dy?: Expr;
      term?: Tpl;
    });

/** A node, optionally guarded by `when`, or a `for` that repeats its `nodes`. */
export type Entry =
  | { kind: 'node'; when?: Expr; node: TemplateNode }
  | {
      kind: 'for';
      when?: Expr;
      /** The loop variable. */
      v: string;
      /** A literal list, or a count (a number of iterations from 0) with the static `max` the evaluator may not pass. */
      over: { list: Value[] } | { count: Expr; max: number };
      nodes: Entry[];
    };

// ---- art ----------------------------------------------------------------------------------------------------------------------

export type ArtPath = { d: string; fill?: Tone; stroke?: Tone; width?: number };
export type ArtItem = { box: [number, number]; paths: ArtPath[]; source?: string };
export type DiagramArt = Readonly<Record<string, ArtItem>>;

// ---- the pack -----------------------------------------------------------------------------------------------------------------

export type I18nText = string | Readonly<Record<string, string>>;
export type DiagramOption = { values: string[]; default: string };

/** What `parseChartDiagram` returns: a compiled, validated pack. Nothing in it can reach outside the payload it is given. */
export type DiagramPack = {
  /** The kind's name only (`diagram.yaml` `kind`); the kind id is `pack:<method pack id>/<kind>` (`packKindId` in kinds.ts). */
  kind: string;
  name: I18nText;
  description?: I18nText;
  provider: DiagramProvider;
  providerVersion: string;
  reads: string[][];
  readsPlace: boolean;
  family: DiagramFamily;
  canvas: { w: number; h: number };
  options: Readonly<Record<string, DiagramOption>>;
  /** Named literal tables, read with `{var: name}` (a table is written once and used many times). */
  tables: Readonly<Record<string, Value>>;
  credits: Credit[];
  table: { caption: string; columns: string[] };
  entries: Entry[];
  art: DiagramArt;
  samples: Readonly<Record<string, unknown>>;
};

/** A table row of the twin, one per mark, in drawing order. */
export type DiagramRow = { key: string; label: string; cells: string[] };

export type DiagramBuildOptions = {
  /** The picture language (`en`, `zh-CN`, `zh-TW`): which name of a payload label is drawn. Default `en`. */
  language?: string;
  density?: Density;
  /** Values of the pack's declared options; a missing one takes its default, an unknown name or value is refused. */
  options?: Readonly<Record<string, string>>;
  /** The provider version of the payload; when given it must equal the pack's `requires.provider_version`. */
  providerVersion?: string;
};

export type DiagramErrorCode =
  | 'incompatible'
  | 'bad_option'
  | 'bad_pointer'
  | 'bad_type'
  | 'bad_count'
  | 'bad_number'
  | 'bad_text'
  | 'bad_label'
  | 'divide_by_zero'
  | 'budget'
  | 'too_many_nodes'
  | 'no_art';

/** Every refusal of the evaluator: a code for the caller and a short message with no payload content in it. */
export class DiagramError extends Error {
  constructor(
    readonly code: DiagramErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DiagramError';
  }
}

/**
 * The key of the sentence the import review always shows (the owner's decision of 2026-11-30): "the importer is responsible for having
 * the right to use and store it". The web catalog (`en`, `zh-CN`, `zh-TW`) holds the words; the review and the acknowledgement carry the key.
 */
export const DIAGRAM_RESPONSIBILITY_KEY = 'diagrams.import.responsible';
