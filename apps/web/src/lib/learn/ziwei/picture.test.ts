// The picture of each layer and its twin (M8.5 L6a): the table equals the picture; goldens at a fixed state for each of the six layers and for
// the two sub-layers; and the key snapshot (ADR-0096 A10 as a RULE): the stable scene keys a lesson will point at cannot change silently.
//
// The rule for lesson keys: a lesson names a mark by the key the M7 builder already gives it (`ziwei.palace.寅`, `ziwei.star.紫微`,
// `ziwei.mutagen.lu`, `ziwei.centre.period` ...). The namespace `learn.*` is reserved for the nodes a lab adds itself and no builder emits it
// (a test below). Renaming a builder key changes the snapshot file, and that diff is the warning.

import { join } from 'node:path';
import { epochMs, type Slice, sliceAt, type ZiweiFlow } from '@seshatlas/core';
import {
  buildZiweiScene,
  palaceBranch,
  type Scene,
  type SceneNode,
  sceneKeys,
  sceneToSvg,
  walkNodes,
  ZIWEI_STRINGS_EN,
} from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import en from '../../i18n/en/learn.js';
import { arrowShapes, arrowsSvg } from './arrows.js';
import { layerFacts } from './facts.js';
import { FLOW_LAYERS, isSliceLayer, type LayerId, PERIOD_OF } from './layers.js';
import { type ResolvedLayer, resolveLayer, scenePayload } from './payload.js';
import { realFlow } from './test-data.js';

const GOLDEN = join(import.meta.dirname, '../../../../../../fixtures/charts/golden');
const AT = epochMs('2026-11-10T20:15:00+08:00');
const flow = await realFlow([AT]);
const item = flow.items[0] as ZiweiFlow['items'][number];
const slices: Slice[] = sliceAt(
  {
    clock: item.clock,
    start: item.hourly.shichen.from_clock,
    index: item.hourly.index,
    stem: item.hourly.stem_key,
  },
  flow.slice_tables,
);
const ALL: readonly LayerId[] = [...FLOW_LAYERS, 'liu_fen', 'liu_miao'];
const sliceName = (id: string) => (id === 'liu_fen' ? '流分' : '流秒');

function stack(id: LayerId) {
  const res = resolveLayer(flow, item, id, slices, sliceName);
  if (!res.ok) throw new Error(`no ${id}`);
  const layer = res.layer;
  const scene = buildZiweiScene(scenePayload(flow, item, layer), {
    strings: {
      ...ZIWEI_STRINGS_EN,
      periods: { ...ZIWEI_STRINGS_EN.periods, hourly: layer.name },
    },
    period: PERIOD_OF[id],
  }) as Scene;
  return {
    layer,
    scene,
    facts: layerFacts(flow, layer),
    shapes: arrowShapes(layer.index, layer.landings),
  };
}

/** What a reader of the picture can read: per palace its role, its 干支, the stars in it with their 四化 mark, and the arrows. */
function pictureFacts(scene: Scene, layer: ResolvedLayer) {
  const nodes: SceneNode[] = [...walkNodes(scene.layers)];
  const text = (key: string) => {
    const n = nodes.find((x) => x.key === key);
    return n?.type === 'text' ? n.text : undefined;
  };
  const byKey = new Map(
    Array.from({ length: 12 }, (_, i) => [`ziwei.palace.${palaceBranch(i)}`, i]),
  );
  const palaces = Array.from({ length: 12 }, (_, i) => ({
    index: i,
    role: text(`ziwei.palace.${palaceBranch(i)}.role`),
    ganzhi: text(`ziwei.palace.${palaceBranch(i)}.ganzhi`),
    stars: [] as string[],
    hua: [] as { kind: string; star: string }[],
  }));
  for (const n of nodes) {
    if (n.type !== 'g' || n.role !== 'star') continue;
    const at = byKey.get(n.links?.[0] ?? '');
    if (at === undefined) continue;
    const p = palaces[at];
    p?.stars.push(n.label ?? '');
    const mark = n.children.find((c) => c.key.startsWith('ziwei.mutagen.'));
    if (mark)
      p?.hua.push({
        kind: mark.key.replace('ziwei.mutagen.', '').replace(/\.\d+$/, ''),
        star: n.label ?? '',
      });
  }
  void layer;
  return palaces;
}

describe('the table equals the picture', () => {
  for (const id of ALL) {
    it(`${id}: every palace row says what the picture writes in that palace`, () => {
      const { scene, facts, layer } = stack(id);
      const picture = pictureFacts(scene, layer);
      expect(facts.palaces).toHaveLength(12);
      for (const row of facts.palaces) {
        const cell = picture[row.index];
        expect(cell?.role, `role of ${row.index}`).toBe(row.role);
        expect(cell?.ganzhi, `干支 of ${row.index}`).toBe(row.ganzhi);
        expect([...(cell?.stars ?? [])].sort(), `stars of ${row.index}`).toEqual(
          [...row.stars, ...row.flowing].sort(),
        );
        // The 四化 mark on a star in the cell is a row of the table, with the same kind.
        expect(
          [...(cell?.hua ?? [])].map((h) => `${h.kind}:${h.star}`).sort(),
          `四化 of ${row.index}`,
        ).toEqual(row.hua.map((h) => `${h.kind}:${h.star}`).sort());
      }
      expect(facts.palaces.filter((r) => r.origin).map((r) => r.index)).toEqual([layer.index]);
    });

    it(`${id}: the arrows of the overlay are the arrows of the table`, () => {
      const { facts, shapes, layer } = stack(id);
      expect(facts.arrows.map((a) => a.n)).toEqual([1, 2, 3, 4]);
      expect(facts.arrows.map((a) => a.kind)).toEqual(['lu', 'quan', 'ke', 'ji']);
      expect(shapes.map((s) => [s.n, s.kind, s.to, s.origin])).toEqual(
        facts.arrows
          .filter((a) => a.to !== null)
          .map((a) => [a.n, a.kind, a.to?.index, layer.index]),
      );
      for (const a of facts.arrows) {
        expect(a.from.index).toBe(layer.index);
        expect(a.self).toBe(a.to?.index === layer.index);
      }
    });
  }

  it('the layer’s own roles lead the rows: the 命宫 first', () => {
    for (const id of ALL) {
      const first = stack(id).facts.palaces[0];
      expect(first?.origin, id).toBe(true);
      expect(first?.role, id).toBe(flow.slice_tables.roles[0]);
    }
  });
});

describe('golden files: each layer at a fixed state, with the four arrows whole (as under reduced motion)', () => {
  for (const id of ALL) {
    it(`${id}`, async () => {
      const { scene, shapes } = stack(id);
      const svg = sceneToSvg(scene, { mode: 'file', theme: 'light' });
      const label = (k: string) => ({ lu: '禄', quan: '权', ke: '科', ji: '忌' })[k] ?? k;
      const out = svg.replace(/<\/svg>\s*$/, `${arrowsSvg(shapes, label)}\n</svg>\n`);
      await expect(out).toMatchFileSnapshot(join(GOLDEN, `m85-ziwei-${id}.light.svg`));
      // Same input, same bytes.
      expect(stack(id).scene).toEqual(scene);
    });
  }
  for (const id of ALL) {
    it(`${id}: the table twin as text, with the note on the sub-layers`, async () => {
      const { facts, layer } = stack(id);
      const lines = [
        `layer ${id}: ${layer.name} ${layer.heavenlyStem}${layer.earthlyBranch}, 命宫 in palace ${layer.index}`,
        ...(isSliceLayer(id) ? [`note: ${en['learn.gran.extensionNote']}`] : []),
        ...facts.palaces.map(
          (p) =>
            `${p.role}${p.origin ? ' *' : ''} | ${p.ganzhi} | ${p.natalRole} | ${p.stars.join('、')} | ${p.flowing.join('、')} | ${p.hua.map((h) => `${h.n} ${h.kind} ${h.star}`).join('; ')}`,
        ),
        ...facts.arrows.map(
          (a) =>
            `${a.n} ${a.kind} ${a.star}: ${a.from.ganzhi} -> ${a.to ? a.to.ganzhi : 'absent'}${a.self ? ' (self)' : ''}`,
        ),
      ];
      await expect(`${lines.join('\n')}\n`).toMatchFileSnapshot(
        join(GOLDEN, `m85-ziwei-${id}.table.txt`),
      );
    });
  }
  it('the sub-layers are the two slices of sliceAt', () => {
    expect(slices.map((s) => s.layer)).toEqual(['liu_fen', 'liu_miao']);
  });
});

describe('the key snapshot (A10 as a rule)', () => {
  it('lists the stable keys of the 紫微 scene of the six layers, so a lesson key cannot silently break', async () => {
    const keys = new Map(FLOW_LAYERS.map((id) => [id, new Set(sceneKeys(stack(id).scene))]));
    const sets = [...keys.values()];
    const common = [...(sets[0] ?? [])].filter((k) => sets.every((s) => s.has(k))).sort();
    const lines = [
      '# The 紫微 scene keys at a fixed state (sample person, 2026-11-10 20:15 Asia/Shanghai). A lesson points at these.',
      '# Rule: lesson keys use the keys the M7 builder gives; the namespace `learn.*` is reserved for lab nodes and no builder emits it.',
      '',
      `common to all six layers (${common.length}):`,
      ...common.map((k) => `  ${k}`),
    ];
    for (const [id, set] of keys) {
      const own = [...set].filter((k) => !common.includes(k)).sort();
      lines.push('', `only in ${id} (${own.length}):`, ...own.map((k) => `  ${k}`));
    }
    await expect(`${lines.join('\n')}\n`).toMatchFileSnapshot(join(GOLDEN, 'm85-ziwei-keys.txt'));
  });

  it('no key a builder emits is in the reserved namespace `learn.*`; the keys are unique and language independent', () => {
    for (const id of ALL) {
      const keys = sceneKeys(stack(id).scene);
      expect(
        keys.filter((k) => k.startsWith('learn.')),
        id,
      ).toEqual([]);
      expect(new Set(keys).size, id).toBe(keys.length);
      for (const k of keys.filter((x) => x.startsWith('ziwei.palace.')))
        expect(k).toMatch(/^ziwei\.palace\.[寅卯辰巳午未申酉戌亥子丑](\.[a-z.]+)?$/);
    }
  });
});
