// The geometry of the Human Design centres picture (MM.D wave 4): OUR OWN ring, not any conventional figure. The nine centres stand on a
// circle, centre 1 at the top and the others every 40 degrees clockwise; each of the 36 channels is a straight line between the two
// centres it joins, from the edge of one circle to the edge of the other, with a number at each end for its gate. Ids and numbers only (P2):
// nothing here says what a centre, a channel or a gate is.
//
// WHAT IS A CONSTANT HERE: only the two centres each channel joins (`HD_CHANNEL_CENTRES`: the centre of each of its two gates, read from the
// built-in `human-design-default` pack's `centres.yaml` and `channels.yaml`). The payload does not carry it, so the picture is TRUE only for
// those tables, and it is drawn only for a chart computed with that pack (name AND content hash: `HD_STANDARD_PACK`, `HD_STANDARD_HASH`).
// `human-design-geometry.test.ts` re-derives the table from the two YAML files and the ref and the hash from the loaded pack, and fails when
// the pack and this table drift apart. Every position below is arithmetic over that table: nothing is a hand-placed coordinate.

/** `id@version` of the chart-data pack the picture is true for (the payload's `pack.pack`). */
export const HD_STANDARD_PACK = 'human-design-default@1.0.0';
/** The content hash of that pack's data files (the payload's `pack.hash`): a replacement installed under the same id and version has another. */
export const HD_STANDARD_HASH = '3f44101808b6a936';

export const HD_CENTRE_COUNT = 9;
/** `centre-1` to `centre-9`, the ids of the payload's `centres`. */
export const HD_CENTRE_IDS: readonly string[] = Array.from(
  { length: HD_CENTRE_COUNT },
  (_, i) => `centre-${i + 1}`,
);

/**
 * The 36 channels in the pack's order, each as `a-b` (a gate number pair, the smaller first) with the numbers of the two centres it joins:
 * first the centre of gate `a`, then the centre of gate `b`.
 */
export const HD_CHANNEL_CENTRES: Readonly<Record<string, readonly [number, number]>> = {
  '1-8': [4, 3],
  '2-14': [4, 6],
  '3-60': [6, 9],
  '4-63': [2, 1],
  '5-15': [6, 4],
  '6-59': [7, 6],
  '7-31': [4, 3],
  '9-52': [6, 9],
  '10-20': [4, 3],
  '10-34': [4, 6],
  '10-57': [4, 8],
  '11-56': [2, 3],
  '12-22': [3, 7],
  '13-33': [4, 3],
  '16-48': [3, 8],
  '17-62': [2, 3],
  '18-58': [8, 9],
  '19-49': [9, 7],
  '20-34': [3, 6],
  '20-57': [3, 8],
  '21-45': [5, 3],
  '23-43': [3, 2],
  '24-61': [2, 1],
  '25-51': [4, 5],
  '26-44': [5, 8],
  '27-50': [6, 8],
  '28-38': [8, 9],
  '29-46': [6, 4],
  '30-41': [7, 9],
  '32-54': [8, 9],
  '34-57': [6, 8],
  '35-36': [3, 7],
  '37-40': [7, 5],
  '39-55': [9, 7],
  '42-53': [6, 9],
  '47-64': [2, 1],
};
export const HD_CHANNEL_IDS: readonly string[] = Object.keys(HD_CHANNEL_CENTRES);

/** The drawing frame. Centre `n` is at `ring` from (cx, cy), `(n - 1) * 40` degrees clockwise from the top; a centre is a circle of radius `centre`. */
export const HD_FRAME = { width: 720, cx: 360, cy: 318, ring: 240, centre: 32 } as const;
/** The distance between two channels that join the same two centres, side by side. */
export const HD_CHANNEL_GAP = 9;
/** How far from the edge of a circle, along its line, the number of a gate may stand: the first of these that leaves it clear of the others. */
export const HD_GATE_AT = [13, 25, 37, 49, 61] as const;
/** The size of a gate number, and the box it takes (digits are about 0.6 of the size wide). */
export const HD_GATE_SIZE = 10;
export const hdGateBox = (gate: number) => ({
  w: 0.6 * HD_GATE_SIZE * String(gate).length + 2,
  h: HD_GATE_SIZE + 1,
});

const round2 = (n: number) => Math.round(n * 100) / 100;
export type HdPoint = { x: number; y: number };

/** The middle of centre `n` (1 to 9). */
export function hdCentrePoint(n: number): HdPoint {
  const a = (((n - 1) * 360) / HD_CENTRE_COUNT) * (Math.PI / 180);
  return {
    x: round2(HD_FRAME.cx + HD_FRAME.ring * Math.sin(a)),
    y: round2(HD_FRAME.cy - HD_FRAME.ring * Math.cos(a)),
  };
}

/** One end of a channel: the gate number written there, the centre it belongs to, the point on the edge of that centre's circle and where the number is written. */
export type HdChannelEnd = { gate: number; centre: number; x: number; y: number; label: HdPoint };
export type HdChannelLine = { id: string; ends: readonly [HdChannelEnd, HdChannelEnd] };

const pairKey = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;
const gatesOf = (id: string): [number, number] => {
  const [a, b] = id.split('-').map(Number);
  return [a as number, b as number];
};
const joinOf = (id: string) => HD_CHANNEL_CENTRES[id] as readonly [number, number];

/** The two points of each channel on the edges of its two circles, side by side with the channels that join the same centres. */
function rawLines(): Map<string, [HdPoint, HdPoint]> {
  const out = new Map<string, [HdPoint, HdPoint]>();
  for (const id of HD_CHANNEL_IDS) {
    const [from, to] = joinOf(id);
    const lo = Math.min(from, to);
    const hi = Math.max(from, to);
    const same = HD_CHANNEL_IDS.filter((c) => pairKey(...joinOf(c)) === pairKey(from, to)).sort(
      (a, b) => gatesOf(a)[0] - gatesOf(b)[0],
    );
    const offset = (same.indexOf(id) - (same.length - 1) / 2) * HD_CHANNEL_GAP;
    const a = hdCentrePoint(lo);
    const b = hdCentrePoint(hi);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    const along = Math.sqrt(HD_FRAME.centre ** 2 - offset ** 2);
    const at = (c: HdPoint, sign: 1 | -1): HdPoint => ({
      x: round2(c.x + sign * along * ux - offset * uy),
      y: round2(c.y + sign * along * uy + offset * ux),
    });
    out.set(id, [at(a, 1), at(b, -1)]);
  }
  return out;
}

const distToSegment = (p: HdPoint, a: HdPoint, b: HdPoint) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
};
type Box = { x: number; y: number; w: number; h: number };
const boxAt = (p: HdPoint, gate: number): Box => {
  const { w, h } = hdGateBox(gate);
  return { x: p.x - w / 2, y: p.y - h / 2, w, h };
};
const touch = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

let lines: Map<string, HdChannelLine> | undefined;
function allLines(): Map<string, HdChannelLine> {
  if (lines) return lines;
  const raw = rawLines();
  const segs = [...raw.entries()];
  const placed: Box[] = [];
  const labels = new Map<string, HdPoint>();
  const centres = Array.from({ length: HD_CENTRE_COUNT }, (_, i) => hdCentrePoint(i + 1));
  // The ends in a fixed order (circle by circle, by angle round the circle); each number takes the first distance along its own line
  // where it clears the circles, the numbers already placed and, if it can, every other line; then, failing that, the first two of those.
  const ends = centres.flatMap((c, i) =>
    HD_CHANNEL_IDS.flatMap((id) =>
      joinOf(id).flatMap((centre, k) => {
        if (centre !== i + 1) return [];
        const [lo] = [Math.min(...joinOf(id))];
        const p = (raw.get(id) as [HdPoint, HdPoint])[centre === lo ? 0 : 1] as HdPoint;
        return [{ id, k: k as 0 | 1, angle: Math.atan2(p.y - c.y, p.x - c.x) }];
      }),
    ).sort((a, b) => a.angle - b.angle),
  );
  for (const e of ends) {
    const [from, to] = joinOf(e.id);
    const lo = Math.min(from, to);
    const [pLo, pHi] = raw.get(e.id) as [HdPoint, HdPoint];
    const own = (e.k === 0 ? from : to) === lo ? pLo : pHi;
    const other = own === pLo ? pHi : pLo;
    const len = Math.hypot(other.x - own.x, other.y - own.y);
    const gate = gatesOf(e.id)[e.k] as number;
    const at = (t: number): HdPoint => ({
      x: round2(own.x + ((other.x - own.x) / len) * t),
      y: round2(own.y + ((other.y - own.y) / len) * t),
    });
    const usable = HD_GATE_AT.filter((t) => t <= len / 2 - 4);
    const clear = (p: HdPoint, strict: boolean) =>
      centres.every((c) => Math.hypot(c.x - p.x, c.y - p.y) >= HD_FRAME.centre + 8) &&
      placed.every((b) => !touch(b, boxAt(p, gate))) &&
      (!strict || segs.every(([id, [a, b]]) => id === e.id || distToSegment(p, a, b) >= 7));
    const pick =
      usable.map(at).find((p) => clear(p, true)) ??
      usable.map(at).find((p) => clear(p, false)) ??
      at(usable[0] ?? HD_GATE_AT[0]);
    placed.push(boxAt(pick, gate));
    labels.set(`${e.id}/${e.k}`, pick);
  }
  lines = new Map();
  for (const id of HD_CHANNEL_IDS) {
    const [from, to] = joinOf(id);
    const lo = Math.min(from, to);
    const [pLo, pHi] = raw.get(id) as [HdPoint, HdPoint];
    const gates = gatesOf(id);
    const end = (k: 0 | 1): HdChannelEnd => {
      const centre = k === 0 ? from : to;
      const p = centre === lo ? pLo : pHi;
      return {
        gate: gates[k] as number,
        centre,
        x: p.x,
        y: p.y,
        label: labels.get(`${id}/${k}`) as HdPoint,
      };
    };
    lines.set(id, { id, ends: [end(0), end(1)] });
  }
  return lines;
}

/** The line of channel `id`; null for an id that is not one of the 36. */
export function hdChannelLine(id: string): HdChannelLine | null {
  return allLines().get(id) ?? null;
}
