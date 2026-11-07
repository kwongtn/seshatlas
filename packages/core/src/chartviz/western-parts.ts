// Small pieces the Western builders share (wheel, aspect grid, transit ring): node makers, the drawn glyph with its
// halo, how each aspect is drawn, a text-width estimate and a move of a whole node tree. Moved out of western.ts
// unchanged (ADR-0066); `western.ts` re-exports `ASPECT_STYLE`.
import type { WesternPayload } from '../providers/western.js';
import type { Names } from '../providers/western-data.js';
import { DEFAULT_WESTERN_DATA } from '../providers/western-defaults.js';
import type { AspectKind } from './geometry.js';
import { glyphPath, glyphStroke } from './glyphs.js';
import { transformPathData } from './path-data.js';
import {
  type CircleNode,
  type GroupNode,
  type Layer,
  type LineNode,
  type PathNode,
  type Role,
  type SceneNode,
  sceneKeys,
  walkNodes,
} from './scene.js';
import type { Tone } from './tones.js';

export const round2 = (x: number) => Math.round(x * 100) / 100 + 0;
export type Pt = { x: number; y: number };
export type Extra = {
  role?: Role;
  label?: string;
  title?: string;
  links?: readonly string[];
  /** A glossary term id (ADR-0083); build it with `termProp`. */
  term?: string;
  fill?: Tone;
  dash?: readonly number[];
  cap?: 'round' | 'butt';
};

export const line = (
  key: string,
  p: Pt,
  q: Pt,
  tone: Tone,
  width: number,
  extra: Extra = {},
): LineNode => ({
  type: 'line',
  key,
  x1: p.x,
  y1: p.y,
  x2: q.x,
  y2: q.y,
  tone,
  width,
  ...extra,
});
export const circle = (
  key: string,
  c: Pt,
  r: number,
  tone: Tone,
  width: number,
  extra: Extra = {},
): CircleNode => ({
  type: 'circle',
  key,
  cx: c.x,
  cy: c.y,
  r,
  tone,
  width,
  ...extra,
});
export const group = (key: string, children: SceneNode[], extra: Extra = {}): GroupNode => ({
  type: 'g',
  key,
  children,
  ...extra,
});

/** A drawn glyph centred on `at`, with a paper-coloured halo under it where it crosses lines. */
export function glyph(
  key: string,
  name: string,
  at: Pt,
  size: number,
  tone: Tone,
  halo: boolean,
): SceneNode[] {
  const d = glyphPath(name, at.x, at.y, size);
  const width = glyphStroke(size);
  const main: PathNode = {
    type: 'path',
    key,
    d,
    glyph: name,
    tone,
    width,
    cap: 'round',
    role: 'glyph',
  };
  if (!halo) return [main];
  return [
    { ...main, key: `${key}.halo`, tone: 'face', width: round2(width + 3), role: 'glyph' },
    main,
  ];
}

// shortcut: Han script by block ranges; good for the names the packs carry, extend when a pack needs more.
export const scriptOf = (s: string): 'latin' | 'cjk' => (/[⺀-鿿豈-﫿]/.test(s) ? 'cjk' : 'latin');

/** About how far a text of this size runs along its line (CJK one em a character, Latin about 0.58). */
export const advance = (text: string, size: number): number =>
  text.length * size * (scriptOf(text) === 'cjk' ? 1 : 0.58);

export function pickName(names: Names | undefined, locale: string): string | undefined {
  if (!names) return undefined;
  // shortcut: zh-TW without its own name shows the zh-CN one as written (the app converts with toTraditional).
  const zh = names['zh-CN'] ?? names.zh;
  return (
    names[locale] ??
    (locale.startsWith('zh') ? zh : undefined) ??
    names.en ??
    Object.values(names)[0]
  );
}

export type Style = {
  tone: Tone;
  width: number;
  dash?: readonly number[];
  cap: 'round' | 'butt';
  shape: 'ring' | 'line';
};
/** How each kind of aspect is drawn. Colour is never the only cue: the shape, the width or the dash tells them apart. */
export const ASPECT_STYLE: Readonly<Record<AspectKind, Style>> = {
  conjunction: { tone: 'aspect.conjunction', width: 1.5, cap: 'round', shape: 'ring' },
  sextile: { tone: 'aspect.sextile', width: 1.25, dash: [6, 4], cap: 'round', shape: 'line' },
  square: { tone: 'aspect.square', width: 2.25, cap: 'round', shape: 'line' },
  trine: { tone: 'aspect.trine', width: 1.25, cap: 'round', shape: 'line' },
  opposition: { tone: 'aspect.opposition', width: 1.5, dash: [10, 3], cap: 'butt', shape: 'line' },
  minor: { tone: 'aspect.minor', width: 1.5, dash: [1, 4], cap: 'round', shape: 'line' },
};

/** Moves every node (and the children of groups) by (dx, dy), in place. */
export function translate(nodes: SceneNode[], dx: number, dy: number): void {
  if (dx === 0 && dy === 0) return;
  for (const n of nodes) {
    if (n.type === 'g') translate(n.children, dx, dy);
    else if (n.type === 'line') {
      n.x1 += dx;
      n.x2 += dx;
      n.y1 += dy;
      n.y2 += dy;
    } else if (n.type === 'circle') {
      n.cx += dx;
      n.cy += dy;
    } else if (n.type === 'path') n.d = transformPathData(n.d, 1, dx, dy);
    else if (n.type === 'rect') {
      n.x += dx;
      n.y += dy;
    } else {
      n.x += dx;
      n.y += dy;
    }
  }
}

/** The names of bodies and aspects in `language`: the payload's labels, then the built-in pack data, then the id. */
export function namesOf(payload: WesternPayload, language: string) {
  const labels = payload.labels as WesternPayload['labels'] | undefined;
  return {
    body: (id: string) =>
      pickName(
        labels?.bodies[id] ?? DEFAULT_WESTERN_DATA.bodies.find((b) => b.id === id)?.names,
        language,
      ) ?? id,
    aspect: (id: string) =>
      pickName(
        labels?.aspects[id] ?? DEFAULT_WESTERN_DATA.aspects.find((a) => a.id === id)?.names,
        language,
      ) ?? id,
  };
}

/** Pairs of keys that belong together (pin and hover), both ways. Targets that are not in the scene are dropped later. */
export type Relations = Map<string, string[]>;
export function relate(rel: Relations, a: string, b: string): void {
  for (const [x, y] of [
    [a, b],
    [b, a],
  ] as const)
    rel.set(x, [...(rel.get(x) ?? []), y]);
}

/** Sets `links` on every node that has relations, keeping only keys that exist (so A links B exactly when B links A). */
export function applyLinks(layers: Layer[], rel: Relations): void {
  const have = new Set(sceneKeys({ layers }));
  for (const n of walkNodes(layers)) {
    const l = rel.get(n.key);
    if (l) n.links = [...new Set(l)].filter((k) => k !== n.key && have.has(k));
  }
}
