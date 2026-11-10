// The reference ("ghost") chart under the Western wheel (ADR-0093, M8.5 A1). The learners' lab keeps the committed chart on the wheel
// as a muted layer while the live chart moves: where each body of the reference stood, its house cusps and angles when it has them, and
// one thin arc along the ring from the ghost position to the live one. Nothing here reads a name, a place or a time: the nodes carry body
// ids, house numbers and angles only. The layer exists only when a caller passes a `reference`; no export, print or PNG path does.
import type { BodyPosition, WesternPayload } from '../providers/western.js';
import { norm360, polar } from './geometry.js';
import { hasGlyph } from './glyphs.js';
import type { SceneNode } from './scene.js';
import type { Rings } from './style.js';
import { circle, glyph, group, line, round2 } from './western-parts.js';

/** Fixed prefix of every ghost key, so a caller (and a test) can tell the layer from the live chart. */
export const GHOST_PREFIX = 'ghost:';

/** Dashes of the ghost lines: no live line uses these, and the tick of a body is shorter than any live dash. */
const DASH_CUSP = [3, 3] as const;
const DASH_ANGLE = [6, 3] as const;
const DASH_TICK = [2, 2] as const;

type Natal = Extract<NonNullable<WesternPayload['natal']>, { status: 'ok' }>;
const natalOf = (p: WesternPayload): Natal | null => (p.natal?.status === 'ok' ? p.natal : null);

/** The birth place may not be part of the picture (an export profile): the chart has no houses for that reason, and nothing may stand in for them. */
export const placeWithheld = (p: WesternPayload): boolean => {
  const n = natalOf(p);
  return n?.houses.status === 'unavailable' && n.houses.reason === 'place_withheld';
};

/**
 * Whether the reference may show its houses and angles: the same gate as a live chart, applied to both. A withheld place gives none (the
 * payload already has none); and a live chart whose place is withheld takes no house cusp from another chart either.
 */
export const ghostMayShowHouses = (reference: WesternPayload, live: WesternPayload): boolean =>
  !placeWithheld(reference) && !placeWithheld(live);

/** The marks the wheel places: the bodies, then the Ascendant and the Midheaven (the other angles are spokes only). */
function placedOf(p: WesternPayload, houses: boolean): BodyPosition[] {
  const n = natalOf(p);
  if (!n) return [];
  return [
    ...n.bodies,
    ...(houses ? n.angles.filter((a) => a.body === 'asc' || a.body === 'mc') : []),
  ];
}

export type GhostPresence = 'both' | 'reference_only' | 'live_only';

/** The displacement of one body from the reference chart to the live one. */
export type GhostDisplacement = {
  body: string;
  /** In both charts, or in one only: a body is never invented for the chart that lacks it. */
  presence: GhostPresence;
  /** Ecliptic longitude in the reference, degrees [0, 360). */
  reference?: number;
  /** Ecliptic longitude in the live chart, degrees [0, 360). */
  live?: number;
  /**
   * Signed shortest-arc displacement from the reference to the live position, degrees in (-180, 180], only when the body is in both.
   * Positive: forward along the zodiac (the wheel's counter-clockwise); negative: backward. Wrap-safe (350 to 10 is +20). Exactly half
   * a turn is +180. Rounded to 1e-6, so equal positions give 0 and a computed 20.000000000000004 is 20.
   */
  degrees?: number;
  /** The same displacement as whole degrees and arc-minutes of its size (rounded to the nearest minute, 59.5 minutes carry), with its sign: -1, 0 or +1. */
  dm?: { sign: -1 | 0 | 1; degrees: number; minutes: number };
};

/** The shortest signed arc from `from` to `to`, in (-180, 180], rounded to 1e-6 degrees. */
export function shortestArc(from: number, to: number): number {
  let d = norm360(to - from);
  if (d > 180) d -= 360;
  return Math.round(d * 1e6) / 1e6 + 0;
}

/**
 * Per body, how far it moved from the reference chart to the live one: the numbers a text twin ("moved +3 deg 12 min") needs, so the
 * app does no maths. The bodies and, when both charts may show houses, the Ascendant and the Midheaven. Reference order first, then the
 * bodies only the live chart has. Either chart without a natal part gives an empty list.
 */
export function ghostDisplacements(
  reference: WesternPayload,
  live: WesternPayload,
): GhostDisplacement[] {
  if (!natalOf(reference) || !natalOf(live)) return [];
  const houses = ghostMayShowHouses(reference, live);
  const ref = placedOf(reference, houses);
  const now = new Map(placedOf(live, houses).map((p) => [p.body, p.longitude]));
  const seen = new Set<string>();
  const out: GhostDisplacement[] = [];
  for (const p of ref) {
    if (seen.has(p.body)) continue;
    seen.add(p.body);
    const to = now.get(p.body);
    if (to === undefined) {
      out.push({ body: p.body, presence: 'reference_only', reference: p.longitude });
      continue;
    }
    const degrees = shortestArc(p.longitude, to);
    const minutes = Math.round(Math.abs(degrees) * 60);
    out.push({
      body: p.body,
      presence: 'both',
      reference: p.longitude,
      live: to,
      degrees,
      dm: {
        sign: degrees > 0 ? 1 : degrees < 0 ? -1 : 0,
        degrees: Math.floor(minutes / 60),
        minutes: minutes % 60,
      },
    });
  }
  for (const [body, lon] of now)
    if (!seen.has(body)) out.push({ body, presence: 'live_only', live: lon });
  return out;
}

/** Every ghost node, children too, has the role `ghost`: the web draws the layer as decoration and never makes a mark of it. */
const retag = (n: SceneNode): SceneNode =>
  n.type === 'g'
    ? { ...n, role: 'ghost', children: n.children.map(retag) }
    : { ...n, role: 'ghost' };

/**
 * The ghost layer's nodes in wheel coordinates, draw order: house cusps, angle spokes, displacement arcs, then the bodies. `ang` is the LIVE
 * chart's frame (house 1 at 9 o'clock when it has houses), so the reference stays where it was in the zodiac while the live wheel turns.
 */
export function ghostNodes(c: {
  reference: WesternPayload;
  live: WesternPayload;
  ang: (lon: number) => number;
  R: Rings;
  /** The live layers `houses` and `angles` are on: a ghost spoke follows its live twin. */
  houses: boolean;
  angles: boolean;
}): SceneNode[] {
  const { reference, live, ang, R } = c;
  const natal = natalOf(reference);
  if (!natal) return [];
  const mayShow = ghostMayShowHouses(reference, live);
  const out: SceneNode[] = [];
  const spoke = (key: string, lon: number, width: number, dash: readonly number[]) =>
    line(key, polar(ang(lon), R.inner), polar(ang(lon), R.signIn), 'ghost', width, {
      role: 'ghost',
      dash,
      cap: 'butt',
    });

  if (mayShow && natal.houses.status === 'ok' && c.houses)
    for (const h of natal.houses.cusps)
      out.push(spoke(`${GHOST_PREFIX}house.${h.house}`, h.longitude, 0.75, DASH_CUSP));
  if (mayShow && c.angles)
    for (const a of natal.angles)
      if (['asc', 'mc', 'dsc', 'ic'].includes(a.body))
        out.push(spoke(`${GHOST_PREFIX}angle.${a.body}`, a.longitude, 1.5, DASH_ANGLE));

  // One arc per body that moved, along the ring between the live tick and the ghost tick, the short way round.
  const rArc = round2((R.signIn + R.tick) / 2);
  for (const m of ghostDisplacements(reference, live)) {
    if (m.presence !== 'both' || m.degrees === undefined || m.dm === undefined) continue;
    if (m.degrees === 0 || m.reference === undefined || m.live === undefined) continue;
    const from = polar(ang(m.reference), rArc);
    const to = polar(ang(m.live), rArc);
    // Counter-clockwise on the screen (forward along the zodiac) is sweep 0; the short way is never the large arc.
    out.push({
      type: 'path',
      key: `${GHOST_PREFIX}move.${m.body}`,
      role: 'ghost',
      d: `M${from.x} ${from.y} A${rArc} ${rArc} 0 0 ${m.degrees > 0 ? 0 : 1} ${to.x} ${to.y}`,
      tone: 'ghost',
      width: 1.5,
      cap: 'round',
      data: {
        degrees: m.degrees,
        sign: m.dm.sign,
        wholeDegrees: m.dm.degrees,
        minutes: m.dm.minutes,
      },
    });
  }

  // The bodies at their true reference longitude (no nudging: the ghost is a witness, not a label).
  for (const p of natal.bodies) {
    const key = `${GHOST_PREFIX}body.${p.body}`;
    const a = ang(p.longitude);
    const mark: SceneNode[] = hasGlyph(`body.${p.body}`)
      ? glyph(`${key}.glyph`, `body.${p.body}`, polar(a, R.label - 5), 10, 'ghost', false)
      : [circle(`${key}.dot`, polar(a, R.label - 5), 2.5, 'ghost', 1)];
    out.push(
      group(
        key,
        [
          line(`${key}.tick`, polar(a, R.signIn), polar(a, R.tick), 'ghost', 1, {
            dash: DASH_TICK,
            cap: 'butt',
          }),
          ...mark,
        ],
        { role: 'ghost' },
      ),
    );
  }
  return out.map(retag);
}
