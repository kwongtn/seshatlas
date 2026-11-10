// The picture's data from the flow (M8.5 L6a): the scene built from a flow layer equals the scene built from ziweiFacts for the same
// instant; the layer's 流耀 are appended to a COPY and change nothing else; 飞化 found by lookup equals the server's; 流分 and 流秒 resolve to
// the slices of `sliceAt`.
import { epochMs, sliceAt, type ZiweiFlow, type ZiweiPayload, ziweiFacts } from '@seshatlas/core';
import {
  buildZiweiScene,
  sceneKeys,
  ZIWEI_STRINGS_EN,
  type ZiweiPeriodName,
} from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import { FLOW_LAYERS, PERIOD_OF } from './layers.js';
import {
  landingsOf,
  type ResolvedLayer,
  resolveLayer,
  scenePayload,
  withFlowStars,
} from './payload.js';
import { chartOf, OWNER_TZ, realFlow, sampleBody } from './test-data.js';

const AT = epochMs('2026-11-10T20:15:00+08:00');
const flow = await realFlow([AT]);
const item = flow.items[0] as ZiweiFlow['items'][number];
const sliceName = (id: string) => (id === 'liu_fen' ? '流分' : '流秒');
const reference = await ziweiFacts(
  { occurred_at: item.at, tz: OWNER_TZ, birth: chartOf(sampleBody()).birth, gender: 'female' },
  { as_of: item.at },
);

const build = (payload: ZiweiPayload, period: ZiweiPeriodName) =>
  buildZiweiScene(payload, { strings: ZIWEI_STRINGS_EN, period });

describe('the layer in horoscope[period] is what ziweiFacts gives', () => {
  for (const id of FLOW_LAYERS) {
    it(`${id}: the scene equals the scene of the ziweiFacts payload, byte for byte`, () => {
      const res = resolveLayer(flow, item, id, undefined, sliceName);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      const mine = scenePayload(flow, item, res.layer, false);
      expect(JSON.stringify(build(mine, PERIOD_OF[id]))).toBe(
        JSON.stringify(build(reference, PERIOD_OF[id])),
      );
    });
  }
});

describe('流耀 are appended to a copy as 杂曜', () => {
  const stars = (r: ResolvedLayer) => (r.stars ?? []).flat().map((s) => s.name);
  for (const id of ['decadal', 'yearly', 'monthly', 'daily', 'hourly'] as const) {
    it(`${id}: its flowing stars are extra nodes, nothing else changes, and the natal chart is untouched`, () => {
      const res = resolveLayer(flow, item, id, undefined, sliceName);
      if (!res.ok) throw new Error('layer');
      const before = JSON.stringify(flow.natal);
      const plain = build(scenePayload(flow, item, res.layer, false), PERIOD_OF[id]);
      const rich = build(scenePayload(flow, item, res.layer, true), PERIOD_OF[id]);
      expect(JSON.stringify(flow.natal)).toBe(before);
      if (!plain || !rich) throw new Error('scene');
      const a = new Set(sceneKeys(plain));
      const b = sceneKeys(rich);
      for (const k of a) expect(b).toContain(k);
      const added = b.filter((k) => !a.has(k));
      const named = stars(res.layer);
      expect(named.length).toBeGreaterThan(0);
      for (const name of named)
        expect(added.some((k) => k.startsWith(`ziwei.star.${name}`))).toBe(true);
      // Only stars were added (groups and their text), none of them a palace, a mutagen mark or a frame.
      expect(added.every((k) => k.startsWith('ziwei.star.'))).toBe(true);
    });
  }
  it('the 小限 has no flowing stars, and withFlowStars without stars is the chart itself', () => {
    const res = resolveLayer(flow, item, 'age', undefined, sliceName);
    if (!res.ok) throw new Error('layer');
    expect(res.layer.stars).toBeUndefined();
    expect(withFlowStars(flow.natal, undefined)).toBe(flow.natal);
  });
});

describe('飞化 by lookup equals the server’s', () => {
  for (const id of FLOW_LAYERS) {
    it(`${id}: the four landings found in the natal chart are the route's`, () => {
      const res = resolveLayer(flow, item, id, undefined, sliceName);
      if (!res.ok) throw new Error('layer');
      expect(landingsOf(flow.natal, res.layer.mutagen, res.layer.index)).toEqual(
        res.layer.landings,
      );
      expect(res.layer.landings.map((l) => l.kind)).toEqual(['lu', 'quan', 'ke', 'ji']);
    });
  }
});

describe('流分 and 流秒 resolve to the slices of sliceAt', () => {
  const slices = sliceAt(
    {
      clock: item.clock,
      start: item.hourly.shichen.from_clock,
      index: item.hourly.index,
      stem: item.hourly.stem_key,
    },
    flow.slice_tables,
  );
  for (const id of ['liu_fen', 'liu_miao'] as const) {
    it(`${id}: index, stem, 四化 and role names are sliceAt's, with keys, and the picture draws them as the 流时 of the builder`, () => {
      const res = resolveLayer(flow, item, id, slices, sliceName);
      if (!res.ok) throw new Error('slice');
      const s = slices.find((x) => x.layer === id) as (typeof slices)[number];
      expect(res.layer.index).toBe(s.index);
      expect(res.layer.stem).toBe(s.stem);
      expect(res.layer.branch).toBe(s.branch);
      expect(res.layer.palaceNames).toEqual(s.palaceNames);
      expect(res.layer.mutagen).toEqual(s.mutagen);
      expect(res.layer.stars).toBeUndefined();
      // Every role has its zh-CN key, so the picture can name the term of a role.
      expect(res.layer.palaceKeys.every((k) => k !== '')).toBe(true);
      expect(PERIOD_OF[id]).toBe('hourly');
      const scene = build(scenePayload(flow, item, res.layer), 'hourly');
      expect(scene).not.toBeNull();
      const keys = scene ? sceneKeys(scene) : [];
      expect(keys).toContain(`ziwei.palace.${'寅卯辰巳午未申酉戌亥子丑'[s.index]}`);
    });
  }
  it('a slice layer without slices (the extension is off) does not resolve', () => {
    expect(resolveLayer(flow, item, 'liu_fen', undefined, sliceName)).toEqual({
      ok: false,
      phase: 'unavailable',
    });
  });
});

describe('a layer that does not exist', () => {
  it('a 大限 before the birth year is `ok: false`, never iztro’s -1', async () => {
    const before = await realFlow([epochMs('1980-01-01T12:00:00+08:00')]);
    const it0 = before.items[0] as ZiweiFlow['items'][number];
    expect(resolveLayer(before, it0, 'decadal', undefined, sliceName)).toEqual({
      ok: false,
      phase: 'before_birth',
    });
  });
});
