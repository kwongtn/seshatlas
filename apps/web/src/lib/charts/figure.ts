// The generic part of an interactive chart picture (ADR-0068): which marks are lit when one is active, the hit boxes,
// and the per-viewer memory. Pure functions, no DOM, so every chart picture (紫微 now, the Western wheel next) shares them.
import type { Scene, SceneNode } from '@seshatlas/core/chartviz';
import { walkNodes } from '@seshatlas/core/chartviz';

export type Direction = 'Left' | 'Right' | 'Up' | 'Down' | 'Home' | 'End';
export type Box = { x: number; y: number; w: number; h: number };
/** One focusable mark: `label` is the text of its row in the table twin; `box` is its hit area in scene units. */
export type Mark = { key: string; label: string; box: Box };
/** What a caller supplies for a mark; a missing `box` is the scene's `<key>.frame` rectangle. */
export type MarkSpec = { key: string; label: string; box?: Box };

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

/** Reads a remembered choice; storage can be blocked, then there is none. */
export function readStored(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Remembers a choice on this device; when storage is blocked nothing else depends on it. */
export function writeStored(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // Not remembered.
  }
}
