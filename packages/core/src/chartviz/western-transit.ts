// The transit ring (ADR-0066): the transiting bodies of `payload.transit` on a ring outside the sign ring, and the
// `transit_to_natal` aspects as lines inside the wheel. Natal and transit differ by more than colour: a transit body
// sits in an outlined circle (its own ring), and a transit aspect line has its own dash (a dot-dash that no natal
// aspect uses). The as-of date is in the caption and in the description. Drawn in wheel coordinates (centre 200, 200);
// the caller moves them by the room the ring needs.
import type { BodyPosition, WesternPayload } from '../providers/western.js';
import { aspectKind, layoutBodies, polar, shortName } from './geometry.js';
import { hasGlyph } from './glyphs.js';
import type { SceneNode } from './scene.js';
import type { Rings } from './style.js';
import { bodyTermProp, termProp } from './terms.js';
import {
  ASPECT_STYLE,
  circle,
  glyph,
  group,
  line,
  type Relations,
  relate,
  round2,
  scriptOf,
} from './western-parts.js';
import { fill, type WesternStrings } from './western-strings.js';

/** Room added on every side of the wheel for the ring: the outer circle is 230 from the centre, the wheel 196. */
export const TRANSIT_PAD = 34;
/** The dash no natal aspect uses (they are solid, 6 4, 10 3 and 1 4). */
export const TRANSIT_DASH = [4, 2, 1, 2] as const;
const R_OUT = 230;
const R_MARK = 214;
const MARK = 10;
const MIN_GAP = 6;

/** The date of the as-of instant (`2026-11-05`), or the text as it is when it does not start with one. */
export const asOfDate = (asOf: string): string => /^\d{4}-\d{2}-\d{2}/.exec(asOf)?.[0] ?? asOf;

export function transitNodes(c: {
  payload: WesternPayload;
  S: Required<WesternStrings>;
  ang: (lon: number) => number;
  /** Natal body id -> its true wheel angle (the bodies and the points the wheel places). */
  where: ReadonlyMap<string, number>;
  bodyName: (id: string) => string;
  fact: (name: string, p: BodyPosition) => string;
  rel: Relations;
  /** The radii of the wheel the ring goes around (the style's, ADR-0075). */
  R: Rings;
}): SceneNode[] {
  const { payload, S, ang, where, bodyName, fact, rel, R } = c;
  const t = payload.transit;
  const shown = layoutBodies(
    t.map((p) => p.longitude),
    MIN_GAP,
  );
  const trueAngle = new Map(t.map((p) => [p.body, ang(p.longitude)]));
  const date = asOfDate(payload.as_of);
  const centre = { x: 200, y: 200 };
  const nodes: SceneNode[] = [
    circle('western.transit.ring', centre, R_OUT, 'transit', 0.75, { role: 'ring' }),
    {
      type: 'text',
      key: 'western.transit.caption',
      role: 'summary',
      text: fill(S.transitCaption, { date }),
      x: -28,
      y: -20,
      size: 10,
      anchor: 'start',
      tone: 'transit',
      script: scriptOf(S.transitCaption),
    },
  ];

  for (const s of payload.transit_to_natal ?? []) {
    const a = trueAngle.get(s.a);
    const b = where.get(s.b);
    if (a === undefined || b === undefined) continue;
    const key = `western.transit.aspect.${s.a}.${s.aspect}.${s.b}`;
    const ring = ASPECT_STYLE[aspectKind(s.aspect)].shape === 'ring';
    const extra = {
      role: 'aspect' as const,
      cap: 'round' as const,
      ...termProp('aspect', s.aspect),
    };
    if (ring) {
      const between = ((b - a + 540) % 360) - 180;
      nodes.push(
        circle(key, polar(a + between / 2, R.inner - 6), 5, 'transit', 1.25, {
          ...extra,
          dash: [2, 2],
        }),
      );
    } else
      nodes.push(
        line(key, polar(a, R.inner), polar(b, R.inner), 'transit', 1, {
          ...extra,
          dash: TRANSIT_DASH,
        }),
      );
    relate(rel, key, `western.transit.body.${s.a}`);
    relate(rel, key, `western.body.${s.b}`);
    relate(rel, `western.transit.body.${s.a}`, `western.body.${s.b}`);
  }

  t.forEach((p, i) => {
    const key = `western.transit.body.${p.body}`;
    const name = bodyName(p.body);
    const at = polar(ang(shown[i] ?? p.longitude), R_MARK);
    const kids: SceneNode[] = [
      line(
        `${key}.tick`,
        polar(trueAngle.get(p.body) ?? 0, R.signOut),
        polar(ang(shown[i] ?? p.longitude), R_MARK - MARK),
        'transit',
        1,
        { role: 'tick' },
      ),
      circle(`${key}.ring`, at, MARK, 'transit', 1.25, { role: 'ring', fill: 'face' }),
    ];
    if (hasGlyph(`body.${p.body}`))
      kids.push(...glyph(`${key}.glyph`, `body.${p.body}`, at, 13, 'transit', false));
    else {
      const text = shortName(name);
      kids.push({
        type: 'text',
        key: `${key}.name`,
        role: 'name',
        text,
        x: at.x,
        y: at.y,
        dy: round2(0.35 * 8),
        size: 8,
        anchor: 'middle',
        tone: 'transit',
        script: scriptOf(text),
      });
    }
    if (p.retrograde)
      kids.push(
        ...glyph(
          `${key}.retro`,
          'mark.retrograde',
          { x: at.x + 9, y: at.y - 9 },
          8,
          'transit',
          true,
        ).map((n) => ({
          ...n,
          role: 'mark' as const,
          label: S.retrograde,
          ...termProp('motion', 'retrograde'),
        })),
      );
    nodes.push(
      group(key, kids, {
        role: 'body',
        label: name,
        title: fact(name, p),
        ...bodyTermProp(p.body),
      }),
    );
  });
  return nodes;
}
