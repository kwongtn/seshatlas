// The generic part of an interactive chart picture (ADR-0068): which marks are lit when one is active, the hit boxes,
// and the per-viewer memory. Pure functions, no DOM, so every chart picture (紫微 now, the Western wheel next) shares them.
import type { Scene, SceneNode } from '@seshatlas/core/chartviz';
import { walkNodes } from '@seshatlas/core/chartviz';
import { userKey } from '../storage.js';

export type Direction = 'Left' | 'Right' | 'Up' | 'Down' | 'Home' | 'End';
export type Box = { x: number; y: number; w: number; h: number };
/**
 * The exact hit shape of a mark that a box would draw badly: an aspect line (an invisible wide stroke along it) or a
 * ring sector. `width` is the stroke in scene units, filled in by SceneFigure from 12 CSS px.
 */
export type Shape =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; width?: number }
  | { kind: 'path'; d: string };
/** One focusable mark: `label` is the text of its row in the table twin; `box` is its hit area in scene units. */
export type Mark = { key: string; label: string; box: Box; shape?: Shape };
/** What a caller supplies for a mark; a missing `box` is the scene's `<key>.frame` rectangle. `box` is also where the tooltip sits. */
export type MarkSpec = { key: string; label: string; box?: Box; shape?: Shape };

/** The key arrows (and Home, End) a navigator is asked about; any other key is not for it. */
export const DIRECTION: Readonly<Record<string, Direction>> = {
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  Home: 'Home',
  End: 'End',
};

/** The `<key>.frame` rectangle of a node, inset a little so a ring drawn on its edge stays inside the picture. */
export function frameBox(scene: Scene, key: string, inset = 2): Box | null {
  for (const n of walkNodes(scene.layers)) {
    if (n.key === `${key}.frame` && n.type === 'rect')
      return { x: n.x + inset, y: n.y + inset, w: n.w - 2 * inset, h: n.h - 2 * inset };
  }
  return null;
}

/** Grows a box around its centre until it is at least `min` scene units each way (WCAG 2.5.8: 24 CSS px). */
export function atLeast(box: Box, min: number): Box {
  const w = Math.max(box.w, min);
  const h = Math.max(box.h, min);
  return { x: box.x - (w - box.w) / 2, y: box.y - (h - box.h) / 2, w, h };
}

/**
 * Every key to draw lit when `active` is: the node itself, what its `links` (and the caller's `also`) name, the
 * children of those (keys that continue theirs with a dot, and group children), and every node whose own links
 * are all among them (a star of a lit palace). One step only, so pinning an aspect lights its two bodies and not
 * every other aspect of theirs.
 */
export function litKeys(
  scene: Scene,
  active: string,
  also?: (key: string) => readonly string[],
): Set<string> {
  const nodes = [...walkNodes(scene.layers)];
  const links = nodes.find((n) => n.key === active)?.links ?? [];
  const own = new Set([active, ...links, ...(also?.(active) ?? [])]);
  const lit = new Set<string>();
  const hasOwnPrefix = (key: string) => {
    for (const k of own) if (key.startsWith(`${k}.`)) return true;
    return false;
  };
  const visit = (n: SceneNode, inherited: boolean) => {
    const on =
      inherited ||
      own.has(n.key) ||
      hasOwnPrefix(n.key) ||
      (n.links !== undefined && n.links.length > 0 && n.links.every((k) => own.has(k)));
    if (on) lit.add(n.key);
    if (n.type === 'g') for (const c of n.children) visit(c, on);
  };
  for (const layer of scene.layers) for (const n of layer.nodes) visit(n, false);
  return lit;
}

/** The box around a point, `r` each way. */
export const pointBox = (x: number, y: number, r: number): Box => ({
  x: x - r,
  y: y - r,
  w: 2 * r,
  h: 2 * r,
});

/** The smallest box holding all of `boxes` (none: null). */
export function unionBox(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) return null;
  const x0 = Math.min(...boxes.map((b) => b.x));
  const y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w));
  const y1 = Math.max(...boxes.map((b) => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * The box around the points of a path in the closed grammar of core (absolute commands, plain numbers): end and control
 * points, not the bulge of an arc. Enough for a hit area and a tooltip place; null for a path without a point.
 */
export function pathBox(d: string): Box | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const m of d.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/g)) {
    const n = (m[2]?.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    // H and V give one coordinate; an arc (rx ry rotation large sweep x y) only its end point; the rest are x y pairs.
    const [from, step] = m[1] === 'A' ? [5, 7] : [0, 2];
    if (m[1] === 'H') xs.push(...n);
    else if (m[1] === 'V') ys.push(...n);
    else
      for (let i = from; i + 1 < n.length; i += step) {
        xs.push(n[i] as number);
        ys.push(n[i + 1] as number);
      }
  }
  if (xs.length === 0 || ys.length === 0) return null;
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** The layer toggles remembered for a chart (`seshatlas.charts.<storageKey>.layers`); storage can be blocked or junk, then none. */
export function readLayerChoice(storageKey: string): Record<string, boolean> {
  try {
    const v: unknown = JSON.parse(readStored(`seshatlas.charts.${storageKey}.layers`) ?? 'null');
    if (typeof v !== 'object' || v === null) return {};
    return Object.fromEntries(Object.entries(v).filter(([, on]) => typeof on === 'boolean'));
  } catch {
    return {};
  }
}

/** Reads a remembered choice; storage can be blocked, then there is none. */
export function readStored(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(userKey(key)) ?? null;
  } catch {
    return null;
  }
}

/** Remembers a choice on this device; when storage is blocked nothing else depends on it. */
export function writeStored(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(userKey(key), value);
  } catch {
    // Not remembered.
  }
}
