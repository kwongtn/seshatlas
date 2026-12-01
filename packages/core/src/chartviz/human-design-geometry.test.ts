// The geometry of the Human Design centres picture (MM.D wave 4) is TRUE only for the standard tables, so every constant that depends on them is
// pinned here to `packages/packs/methods/human-design-default` (the YAML files are read as they are): the 36 channel ids, the two centres each
// joins (the centre of each of its two gates), the nine centres, the ref and the content hash that the guard of the builder compares. A drift
// between the pack and `human-design-geometry.ts` fails here, never as a silently wrong picture. The positions are arithmetic over that table;
// the checks below hold the drawing's own rules (the circles apart, every line on the edge of its two circles, no line through a third centre,
// no two gate numbers on each other). The Brussels vector is the repository's own computed one (`computed, not a published value`).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { BUILTIN, loadChartPack } from '../providers/chart-data-test-util.js';
import { humanDesignData } from '../providers/human-design.js';
import {
  HD_CENTRE_COUNT,
  HD_CENTRE_IDS,
  HD_CHANNEL_CENTRES,
  HD_CHANNEL_GAP,
  HD_CHANNEL_IDS,
  HD_FRAME,
  HD_STANDARD_HASH,
  HD_STANDARD_PACK,
  hdCentrePoint,
  hdChannelLine,
  hdGateBox,
} from './human-design-geometry.js';

const PACK = BUILTIN('human-design-default');
const centresYaml = parse(readFileSync(join(PACK, 'centres.yaml'), 'utf8')) as {
  tables: { default: { centres: { id: string; gates: number[] }[] } };
};
const channelsYaml = parse(readFileSync(join(PACK, 'channels.yaml'), 'utf8')) as {
  tables: { default: { channels: string[] } };
};
const centres = centresYaml.tables.default.centres;
const channels = channelsYaml.tables.default.channels;
const centreOfGate = new Map(centres.flatMap((c) => c.gates.map((g) => [g, c.id] as const)));
const numberOf = (id: string) => Number(id.replace('centre-', ''));

describe("the table is the standard pack's, read from its YAML (a mutation of one channel pair fails the pairs test)", () => {
  it('the nine centre ids, in order, are the pack centres', () => {
    expect(HD_CENTRE_COUNT).toBe(9);
    expect([...HD_CENTRE_IDS]).toEqual(centres.map((c) => c.id));
    expect(centres.map((c) => numberOf(c.id))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('the 36 channel ids, in order, are the pack channel list', () => {
    expect(channels).toHaveLength(36);
    expect([...HD_CHANNEL_IDS]).toEqual(channels);
    expect(Object.keys(HD_CHANNEL_CENTRES)).toEqual(channels);
  });

  it('every channel joins the two centres of its two gates (the centre of the smaller gate first), and never one centre to itself', () => {
    for (const id of channels) {
      const [a, b] = id.split('-').map(Number) as [number, number];
      const want = [
        numberOf(centreOfGate.get(a) as string),
        numberOf(centreOfGate.get(b) as string),
      ];
      expect(HD_CHANNEL_CENTRES[id], id).toEqual(want);
      expect(want[0], id).not.toBe(want[1]);
    }
  });

  it('the pack covers the 64 gates once, so every gate number of a channel end has a centre', () => {
    expect([...centreOfGate.keys()].sort((x, y) => x - y)).toEqual(
      Array.from({ length: 64 }, (_, i) => i + 1),
    );
  });
});

describe('the guard constants are the loaded standard pack: its ref and the content hash of its data', () => {
  let pack: Awaited<ReturnType<typeof loadChartPack>>;
  beforeAll(async () => {
    pack = await loadChartPack(PACK);
  });
  it('HD_STANDARD_PACK is `id@version` of the built-in pack, as a payload names it', () => {
    expect(HD_STANDARD_PACK).toBe(pack.ref);
    expect(HD_STANDARD_PACK).toBe('human-design-default@1.0.0');
  });
  it('HD_STANDARD_HASH is the hash a payload carries for that pack', () => {
    expect(HD_STANDARD_HASH).toBe(humanDesignData(pack.data).hash);
    expect(HD_STANDARD_HASH).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('the ring: every centre has a position and no two share one', () => {
  const points = Array.from({ length: HD_CENTRE_COUNT }, (_, i) => hdCentrePoint(i + 1));
  it('has nine distinct positions, each the same distance from the middle, centre 1 at the top', () => {
    expect(new Set(points.map((p) => `${p.x},${p.y}`)).size).toBe(9);
    for (const p of points)
      expect(Math.hypot(p.x - HD_FRAME.cx, p.y - HD_FRAME.cy)).toBeCloseTo(HD_FRAME.ring, 1);
    expect(points[0]).toEqual({ x: HD_FRAME.cx, y: HD_FRAME.cy - HD_FRAME.ring });
  });
  it('keeps the circles apart by at least their own width again, and inside the frame', () => {
    for (let i = 0; i < 9; i++)
      for (let j = i + 1; j < 9; j++)
        expect(
          Math.hypot(
            (points[i]?.x ?? 0) - (points[j]?.x ?? 0),
            (points[i]?.y ?? 0) - (points[j]?.y ?? 0),
          ),
        ).toBeGreaterThan(3 * HD_FRAME.centre);
    for (const p of points) {
      expect(p.x - HD_FRAME.centre).toBeGreaterThan(0);
      expect(p.x + HD_FRAME.centre).toBeLessThan(HD_FRAME.width);
      expect(p.y - HD_FRAME.centre).toBeGreaterThan(0);
    }
  });
  it('answers null for a channel that is not one of the 36', () => {
    for (const id of ['1-9', 'centre-1', '', '__proto__', 'constructor'])
      expect(hdChannelLine(id), id).toBeNull();
  });
});

describe('the lines and the numbers at their ends (arithmetic over the table)', () => {
  const line = (id: string) => hdChannelLine(id) as NonNullable<ReturnType<typeof hdChannelLine>>;

  it('every line leaves the edge of the circle of its first gate and arrives on the edge of the circle of its second', () => {
    for (const id of channels) {
      const [from, to] = HD_CHANNEL_CENTRES[id] as [number, number];
      const [e0, e1] = line(id).ends;
      expect([e0.centre, e1.centre], id).toEqual([from, to]);
      const [g0, g1] = id.split('-').map(Number);
      expect([e0.gate, e1.gate], id).toEqual([g0, g1]);
      for (const e of [e0, e1]) {
        const c = hdCentrePoint(e.centre);
        expect(Math.hypot(e.x - c.x, e.y - c.y), `${id} ${e.gate}`).toBeCloseTo(HD_FRAME.centre, 1);
      }
    }
  });

  it('channels that join the same two centres run side by side, the gap apart', () => {
    // the four between centres 3 and 4: 1-8, 7-31, 10-20, 13-33, in the order of their first gate
    const four = ['1-8', '7-31', '10-20', '13-33'].map(line);
    const gap = (a: (typeof four)[number], b: (typeof four)[number]) => {
      const [p, q] = [a.ends[0], b.ends[0]];
      return Math.hypot(p.x - q.x, p.y - q.y);
    };
    for (let i = 0; i + 1 < four.length; i++)
      expect(
        gap(four[i] as (typeof four)[number], four[i + 1] as (typeof four)[number]),
      ).toBeGreaterThan(HD_CHANNEL_GAP - 1);
  });

  it('no line passes through a third centre: it clears the circle by at least 8', () => {
    for (const id of channels) {
      const [a, b] = line(id).ends;
      for (let n = 1; n <= HD_CENTRE_COUNT; n++) {
        if (n === a.centre || n === b.centre) continue;
        const p = hdCentrePoint(n);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const t = Math.max(
          0,
          Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)),
        );
        const d = Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
        expect(d, `${id} near centre ${n}`).toBeGreaterThanOrEqual(HD_FRAME.centre + 8);
      }
    }
  });

  it('every gate number is written on its own line, outside every circle, inside the frame, and no two numbers touch', () => {
    const boxes: { id: string; x: number; y: number; w: number; h: number }[] = [];
    for (const id of channels)
      for (const e of line(id).ends) {
        const { w, h } = hdGateBox(e.gate);
        boxes.push({ id: `${id}:${e.gate}`, x: e.label.x - w / 2, y: e.label.y - h / 2, w, h });
        for (let n = 1; n <= HD_CENTRE_COUNT; n++) {
          const c = hdCentrePoint(n);
          expect(
            Math.hypot(e.label.x - c.x, e.label.y - c.y),
            `${id}:${e.gate} in centre ${n}`,
          ).toBeGreaterThanOrEqual(HD_FRAME.centre + 8);
        }
        expect(e.label.x - w / 2).toBeGreaterThan(0);
        expect(e.label.x + w / 2).toBeLessThan(HD_FRAME.width);
        // on the line of its own channel
        const [a, b] = line(id).ends;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const cross =
          Math.abs((e.label.x - a.x) * dy - (e.label.y - a.y) * dx) / Math.hypot(dx, dy);
        expect(cross, `${id}:${e.gate} off its line`).toBeLessThan(0.1);
      }
    expect(boxes).toHaveLength(72);
    const touching: string[] = [];
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, b] = [boxes[i], boxes[j]] as [(typeof boxes)[number], (typeof boxes)[number]];
        if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
          touching.push(`${a.id} ${b.id}`);
      }
    expect(touching).toEqual([]);
  });

  it('is deterministic: two calls give the same coordinates', () => {
    expect(JSON.stringify(channels.map(line))).toBe(JSON.stringify(channels.map(line)));
  });
});
