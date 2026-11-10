// The chart scene: a plain, JSON-like tree of a CLOSED set of nodes (g, path, line, circle, rect, text). A builder
// (western.ts) makes it from a payload; the string serializer (svg.ts) and the Svelte renderer draw the same scene.
// No DOM, no randomness, no clock. A style can add colours and path data but never a node type (ADR-0064).
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import type { Tone } from './tones.js';

/** How much is written on the picture: symbols only, symbols and short names, or (later) names and degrees. */
export type Density = 'glyphs' | 'labelled' | 'full';

export type Role =
  | 'background'
  | 'ring'
  | 'sign'
  | 'house'
  | 'angle'
  | 'aspect'
  | 'body'
  | 'point'
  | 'tick'
  | 'glyph'
  | 'name'
  | 'number'
  | 'mark'
  | 'cell'
  | 'palace'
  | 'star'
  | 'summary'
  | 'flying'
  // 八字 (ADR-0067): a pillar column, a 大运 cell, an element bar, a 节气 on the ring.
  | 'pillar'
  | 'cycle'
  | 'bar'
  | 'term'
  // The reference chart drawn under the wheel (ADR-0093): decorative, never a mark.
  | 'ghost';

type Common = {
  /** Stable, language independent, unique in the scene: `western.body.sun`, `western.aspect.sun.trine.moon`. */
  key: string;
  role?: Role;
  /** Short accessible text (a name; never a definition or a meaning). Not printed in a file. */
  label?: string;
  /** Tooltip text. Not printed in a file. */
  title?: string;
  /** Keys this node belongs with, for pin and hover. */
  links?: readonly string[];
  /**
   * A glossary term this node is an instance of (ADR-0083): `planet:mars`, `ziwei-palace:命宫`. Language independent, one of the
   * closed set in `terms.ts`, and a NAME only: the guide defines the word, nothing in the scene says what a placement means. Only the
   * interactive renderer reads it: no serialiser prints it, and it is not part of `key` or of `scene.id`.
   */
  term?: string;
  /**
   * Numbers this node stands for, so the app can write the text twin of a picture without doing the maths (the signed degrees of
   * a ghost tick, ADR-0093). Finite numbers only. No serialiser prints it, and it is not part of `key` or `scene.id`.
   */
  data?: Readonly<Record<string, number>>;
};

type Shape = Common & {
  /** Stroke colour. */
  tone: Tone;
  /** Fill colour; none when absent. */
  fill?: Tone;
  width?: number;
  dash?: readonly number[];
  cap?: 'round' | 'butt';
};

/** `glyph` names the drawn symbol (`sign.aries`) when `d` came from the glyph set. */
export type PathNode = Shape & { type: 'path'; d: string; glyph?: string };
export type LineNode = Shape & { type: 'line'; x1: number; y1: number; x2: number; y2: number };
export type CircleNode = Shape & { type: 'circle'; cx: number; cy: number; r: number };
export type RectNode = Shape & { type: 'rect'; x: number; y: number; w: number; h: number };
export type TextNode = Common & {
  type: 'text';
  tone: Tone;
  /** A thin outline in this tone behind the letters, to keep them readable over lines. */
  halo?: Tone;
  x: number;
  y: number;
  /** Extra vertical shift in user units (after rotation). */
  dy?: number;
  text: string;
  size: number;
  anchor: 'start' | 'middle' | 'end';
  weight?: 'normal' | 'bold';
  /** Degrees about (x, y). */
  rotate?: number;
  /** Which fonts the letters need; the later outlined mode picks its font from this. */
  script: 'latin' | 'cjk';
};
export type GroupNode = Common & { type: 'g'; children: SceneNode[] };
export type SceneNode = GroupNode | PathNode | LineNode | CircleNode | RectNode | TextNode;

export const LAYER_NAMES = [
  'background',
  'signs',
  'houses',
  'angles',
  'aspects',
  'bodies',
  'degrees',
  // 紫微 (ADR-0065): the cell frames, the palace texts, the stars, the centre summary, the optional 飞化 lines.
  'grid',
  'palaces',
  'stars',
  'centre',
  'flying',
  // 八字 (ADR-0067): the pillar columns, the 大运 strip, the element bars; the sky ring's branches and 节气.
  'pillars',
  'cycles',
  'elements',
  'branches',
  'terms',
  // Western, complete (ADR-0066): the aspects split by kind, the retrograde marks, the aspect grid, the transit ring.
  'aspects-major',
  'aspects-minor',
  'retrograde',
  'aspect-grid',
  'transit',
  // The reference chart under the live wheel (ADR-0093): only when the caller passes a `reference`; no export does.
  'ghost',
  // An exported file (ADR-0071): the header lines above the picture, added by `withHeader`.
  'header',
  // An exported file (ADR-0075): the one small line under the picture that names the style, added by `withFooter`.
  'footer',
] as const;
export type LayerName = (typeof LAYER_NAMES)[number];
/** `hidden` marks a layer the app shows or hides without rebuilding; a file never prints a hidden layer. */
export type Layer = { name: LayerName; nodes: SceneNode[]; hidden?: boolean };

export type Scene = {
  /** `s` + 8 hex of a hash of all keys: stable for the same content, a prefix for DOM ids. */
  id: string;
  width: number;
  height: number;
  viewBox: string;
  title: string;
  desc: string;
  density: Density;
  layers: Layer[];
};

export type SceneErrorCode =
  | 'too_many_nodes'
  | 'too_large'
  | 'bad_text'
  | 'bad_path'
  | 'bad_number'
  | 'bad_node'
  | 'duplicate_key'
  // Outlined text (ADR-0074): a character outside the closed set. Never drawn as a box, never in another font.
  | 'OUTLINE_MISSING_GLYPH';

/** Every refusal of the scene builder and serializer: a code for the caller, a short message with no content in it. */
export class SceneError extends Error {
  constructor(
    readonly code: SceneErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'SceneError';
  }
}

function* walk(nodes: readonly SceneNode[]): Generator<SceneNode> {
  for (const n of nodes) {
    yield n;
    if (n.type === 'g') yield* walk(n.children);
  }
}

/** A term id (SPEC 6.10): a lowercase ASCII namespace, a colon, a name of 1 to 80 characters without white space, `:`, `/`, `?` or `#`. */
export const TERM_ID = /^[a-z][a-z0-9-]*:[^\s:/?#]{1,80}$/u;

/** Every node in draw order, groups before their children. */
export function* walkNodes(layers: readonly Layer[]): Generator<SceneNode> {
  for (const l of layers) yield* walk(l.nodes);
}

export const sceneKeys = (scene: Pick<Scene, 'layers'>): string[] =>
  [...walkNodes(scene.layers)].map((n) => n.key);

/** Assembles a scene: computes the viewBox and the content-hash id, refuses duplicate keys. Empty layers are dropped. */
export function makeScene(input: Omit<Scene, 'id' | 'viewBox'>): Scene {
  const layers = input.layers.filter((l) => l.nodes.length > 0);
  const keys = sceneKeys({ layers });
  if (new Set(keys).size !== keys.length)
    throw new SceneError('duplicate_key', 'two nodes share a key');
  for (const n of walkNodes(layers))
    if (n.term !== undefined && !TERM_ID.test(n.term))
      throw new SceneError('bad_node', 'a term is not a namespaced id');
  for (const n of walkNodes(layers))
    if (n.data && !Object.values(n.data).every(Number.isFinite))
      throw new SceneError('bad_number', 'a node holds a number that is not finite');
  const id = `s${bytesToHex(sha256(utf8ToBytes(keys.join('\n')))).slice(0, 8)}`;
  return { ...input, layers, id, viewBox: `0 0 ${input.width} ${input.height}` };
}
