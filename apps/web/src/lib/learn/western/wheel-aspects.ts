// Tightness on the wheel: an aspect line is heavier and unbroken when its orb is small and thinner and sparser when the orb nears
// the limit (plan 5.1: weight AND dash, with the text in the readout; colour alone never carries it). Lab-local: it takes a finished
// scene and returns a copy, so the M7 builders are untouched. Keys are `western.aspect.<a>.<aspect>.<b>` (stable).
import type { WesternPayload } from '@seshatlas/core';
import type { Scene, SceneNode } from '@seshatlas/core/chartviz';
import { aspectKey, bandOf, orbLimit } from './readout.js';

const SCALE = { tight: 1.5, medium: 1, wide: 0.7 } as const;
const PREFIX = 'western.aspect.';

export function tightenAspects(scene: Scene, payload: WesternPayload): Scene {
  const n = payload.natal?.status === 'ok' ? payload.natal : null;
  if (!n) return scene;
  const rows = new Map(n.aspects.map((a) => [aspectKey(a), a]));
  const round = (x: number) => Math.round(x * 100) / 100;
  const map = (node: SceneNode): SceneNode => {
    if (node.type === 'g') return { ...node, children: node.children.map(map) };
    if (node.role !== 'aspect' || !node.key.startsWith(PREFIX)) return node;
    if (node.type !== 'line' && node.type !== 'circle' && node.type !== 'path') return node;
    const s = rows.get(node.key.slice(PREFIX.length));
    if (!s) return node;
    const band = bandOf(s.orb, orbLimit(payload, s));
    const dash =
      band === 'wide'
        ? node.dash
          ? [node.dash[0] as number, (node.dash[1] ?? node.dash[0] ?? 4) * 2]
          : [10, 6]
        : node.dash;
    return { ...node, width: round((node.width ?? 1) * SCALE[band]), ...(dash ? { dash } : {}) };
  };
  return { ...scene, layers: scene.layers.map((l) => ({ ...l, nodes: l.nodes.map(map) })) };
}
