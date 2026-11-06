// The Western natal wheel as a scene (parity with apps/web ChartWheel.svelte, ADR-0055): the sign ring, the house
// spokes and numbers, angle spokes, planets and points at their longitudes with a tick and a nudged label
// (`layoutBodies`), aspect lines that differ by colour AND dash, the retrograde mark. Without houses it is a
// planets-only wheel (0 Aries at 9 o'clock, no spokes, numbers or angles); `density: 'glyphs'` writes symbols only.
// The builder never sees an entity name: `label` is an already redacted string and `strings` carries the few words
// core has no catalog for. Sign and body names come from the payload's `labels`, as the screen wheel does.
import { ZODIAC_SIGNS, type ZodiacSign } from '../providers/moon.js';
import type { BodyPosition, WesternPayload } from '../providers/western.js';
import type { Names } from '../providers/western-data.js';
import { DEFAULT_WESTERN_DATA } from '../providers/western-defaults.js';
import {
  type AspectKind,
  aspectKind,
  CX,
  CY,
  layoutBodies,
  norm360,
  polar,
  R,
  radialLabel,
  SIZE,
  sectorPath,
  shortName,
  wheelAngle,
} from './geometry.js';
import { glyphPath, glyphStroke, hasGlyph } from './glyphs.js';
import {
  type CircleNode,
  type Density,
  type GroupNode,
  type LineNode,
  makeScene,
  type PathNode,
  type Role,
  type Scene,
  type SceneNode,
  type TextNode,
} from './scene.js';
import type { Tone } from './tones.js';

/** Markers closer than this (degrees) are nudged apart: about one text line at the inner end of a label. */
const MIN_GAP = 7.5;

export type WesternStrings = {
  /** The picture's title; the redacted label, when there is one, follows it. */
  title: string;
  /** The first words of the description; the positions follow. */
  desc: string;
  asc: string;
  mc: string;
  /** The name of the retrograde mark (Rx). */
  retrograde: string;
  /** What the sign ring shows for each sign (a short name). */
  signs: Readonly<Record<ZodiacSign, string>>;
};

export const WESTERN_STRINGS_EN: WesternStrings = {
  title: 'Natal chart wheel',
  desc: 'Natal chart wheel: the signs, the houses and the planets at their positions, with aspect lines.',
  asc: 'Asc',
  mc: 'MC',
  retrograde: 'Rx',
  signs: {
    aries: 'Ari',
    taurus: 'Tau',
    gemini: 'Gem',
    cancer: 'Can',
    leo: 'Leo',
    virgo: 'Vir',
    libra: 'Lib',
    scorpio: 'Sco',
    sagittarius: 'Sag',
    capricorn: 'Cap',
    aquarius: 'Aqu',
    pisces: 'Pis',
  },
};

export type WesternSceneOptions = {
  strings: WesternStrings;
  /** `full` draws as `labelled` until the degree labels of M7.1 exist (shortcut: one picture for both). */
  density?: Density;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The locale of the names taken from the payload's `labels` (default `en`). */
  language?: string;
};

type Style = {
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

const round2 = (x: number) => Math.round(x * 100) / 100 + 0;
type Pt = { x: number; y: number };
type Extra = {
  role?: Role;
  label?: string;
  title?: string;
  links?: readonly string[];
  fill?: Tone;
  dash?: readonly number[];
  cap?: 'round' | 'butt';
};

const line = (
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
const circle = (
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
const group = (key: string, children: SceneNode[], extra: Extra = {}): GroupNode => ({
  type: 'g',
  key,
  children,
  ...extra,
});

/** A drawn glyph centred on `at`, with a paper-coloured halo under it where it crosses lines. */
function glyph(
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
const scriptOf = (s: string): 'latin' | 'cjk' => (/[⺀-鿿豈-﫿]/.test(s) ? 'cjk' : 'latin');

function pickName(names: Names | undefined, locale: string): string | undefined {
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

/** The scene of the wheel, or null when there is no natal chart to draw. */
export function buildWesternScene(
  payload: WesternPayload,
  options: WesternSceneOptions,
): Scene | null {
  const natal = payload.natal;
  if (natal?.status !== 'ok') return null;
  const { strings } = options;
  const density = options.density ?? 'labelled';
  const symbolsOnly = density === 'glyphs';
  const lang = options.language ?? 'en';
  const labels = payload.labels as WesternPayload['labels'] | undefined;
  const bodyName = (id: string) =>
    pickName(
      labels?.bodies[id] ?? DEFAULT_WESTERN_DATA.bodies.find((b) => b.id === id)?.names,
      lang,
    ) ?? id;

  const cusps = natal.houses.status === 'ok' ? natal.houses.cusps : [];
  const first = cusps[0];
  // Houses known: the first cusp is the anchor. Otherwise 0 degrees Aries is.
  const hasHouses = first !== undefined;
  const ang = (lon: number) => wheelAngle(lon, first?.longitude ?? 0);

  // Signs: the face, then each sector with its glyph and (unless symbols only) its short name.
  const mid = (R.signOut + R.signIn) / 2;
  const signs: SceneNode[] = [
    circle('western.face', { x: CX, y: CY }, R.signOut, 'line.strong', 1, {
      fill: 'face',
      role: 'ring',
    }),
    ...ZODIAC_SIGNS.map((sign, i): SceneNode => {
      const key = `western.sign.${sign}`;
      const a0 = ang(i * 30);
      const c = polar(a0 + 15, mid);
      const sector: PathNode = {
        type: 'path',
        key: `${key}.sector`,
        d: sectorPath(a0, a0 + 30, R.signOut, R.signIn),
        tone: 'line.strong',
        fill: i % 2 === 1 ? 'fill.sign.alt' : 'face',
        width: 0.75,
        role: 'sign',
      };
      const kids: SceneNode[] = symbolsOnly
        ? [sector, ...glyph(`${key}.glyph`, `sign.${sign}`, c, 20, 'ink', false)]
        : [
            sector,
            ...glyph(`${key}.glyph`, `sign.${sign}`, { x: c.x, y: c.y - 6 }, 14, 'ink', false),
            {
              type: 'text',
              key: `${key}.name`,
              role: 'name',
              text: strings.signs[sign],
              x: c.x,
              y: c.y + 11,
              size: 11,
              anchor: 'middle',
              tone: 'ink',
              script: scriptOf(strings.signs[sign]),
            } satisfies TextNode,
          ];
      return group(key, kids, { role: 'sign', label: strings.signs[sign] });
    }),
  ];

  // Houses: the house-number ring, a spoke and a number per house.
  const houses: SceneNode[] = hasHouses
    ? [
        circle('western.ring.houses', { x: CX, y: CY }, R.houseNo, 'line.strong', 0.75, {
          role: 'ring',
        }),
        ...cusps.map((c, i): SceneNode => {
          const key = `western.house.${c.house}`;
          const next = (cusps[(i + 1) % cusps.length] ?? c).longitude;
          const num = polar(
            ang(c.longitude + norm360(next - c.longitude) / 2),
            (R.inner + R.houseNo) / 2,
          );
          return group(
            key,
            [
              line(
                `${key}.spoke`,
                polar(ang(c.longitude), R.inner),
                polar(ang(c.longitude), R.signIn),
                'faint',
                0.75,
                { role: 'house' },
              ),
              {
                type: 'text',
                key: `${key}.number`,
                role: 'number',
                text: String(c.house),
                x: num.x,
                y: num.y + 4,
                size: 11,
                anchor: 'middle',
                tone: 'muted',
                script: 'latin',
              },
            ],
            { role: 'house', label: String(c.house) },
          );
        }),
      ]
    : [];

  // Angles: heavy spokes through the sign ring (Asc, MC, Dsc, IC), only when the houses are known.
  const angles = hasHouses ? natal.angles : [];
  const angleNodes: SceneNode[] = angles
    .filter((p) => ['asc', 'mc', 'dsc', 'ic'].includes(p.body))
    .map((p) =>
      line(
        `western.angle.${p.body}`,
        polar(ang(p.longitude), R.inner),
        polar(ang(p.longitude), R.signOut),
        'ink',
        2,
        {
          role: 'angle',
        },
      ),
    );

  // Bodies and points, with nudged label positions.
  const placed: BodyPosition[] = [
    ...natal.bodies,
    ...angles.filter((p) => p.body === 'asc' || p.body === 'mc'),
  ];
  const display = layoutBodies(
    placed.map((p) => p.longitude),
    MIN_GAP,
  );
  const where = new Map(placed.map((p) => [p.body, ang(p.longitude)]));

  const aspects = natal.aspects.flatMap((s) => {
    const a = where.get(s.a);
    const b = where.get(s.b);
    if (a === undefined || b === undefined) return [];
    return [{ s, a, b, key: `western.aspect.${s.a}.${s.aspect}.${s.b}` }];
  });
  const aspectKeysOf = new Map<string, string[]>();
  for (const x of aspects)
    for (const id of [x.s.a, x.s.b]) aspectKeysOf.set(id, [...(aspectKeysOf.get(id) ?? []), x.key]);

  const aspectNodes: SceneNode[] = [
    circle('western.ring.aspects', { x: CX, y: CY }, R.inner, 'line.strong', 0.75, {
      role: 'ring',
    }),
    ...aspects.map(({ s, a, b, key }): SceneNode => {
      const kind = aspectKind(s.aspect);
      const st = ASPECT_STYLE[kind];
      const extra: Extra = {
        role: 'aspect',
        links: [`western.body.${s.a}`, `western.body.${s.b}`],
        cap: st.cap,
        ...(st.dash ? { dash: st.dash } : {}),
      };
      if (st.shape === 'ring') {
        const between = ((b - a + 540) % 360) - 180;
        return circle(key, polar(a + between / 2, R.inner - 6), 3.5, st.tone, st.width, extra);
      }
      return line(key, polar(a, R.inner), polar(b, R.inner), st.tone, st.width, extra);
    }),
  ];

  const gsize = symbolsOnly ? 18 : 14;
  const fact = (name: string, p: BodyPosition) =>
    `${name} ${Math.trunc(p.degree)}° ${strings.signs[p.sign]}${p.retrograde ? ` ${strings.retrograde}` : ''}`;
  const bodyNodes: SceneNode[] = placed.map((p, i): SceneNode => {
    const key = `western.body.${p.body}`;
    const point = p.body === 'asc' || p.body === 'mc';
    const trueAngle = ang(p.longitude);
    const shown = ang(display[i] ?? p.longitude);
    const tickTo = polar(trueAngle, R.tick);
    const link = polar(shown, R.label);
    const kids: SceneNode[] = [
      line(`${key}.tick`, polar(trueAngle, R.signIn), tickTo, 'ink', 1, { role: 'tick' }),
    ];
    if (Math.abs(shown - trueAngle) > 0.5)
      kids.push(line(`${key}.leader`, tickTo, link, 'ink', 1, { role: 'tick' }));
    const name = point ? (p.body === 'asc' ? strings.asc : strings.mc) : bodyName(p.body);
    const drawn = !point && hasGlyph(`body.${p.body}`);
    // Along the spoke, inward from the label radius: the glyph, the retrograde mark, then the short name.
    let r = R.label;
    if (drawn) {
      kids.push(
        ...glyph(`${key}.glyph`, `body.${p.body}`, polar(shown, r - gsize / 2), gsize, 'ink', true),
      );
      r -= gsize + 2;
    }
    if (p.retrograde) {
      kids.push(
        ...glyph(`${key}.retro`, 'mark.retrograde', polar(shown, r - 4), 9, 'ink', true).map(
          (n) => ({
            ...n,
            role: 'mark' as const,
            label: strings.retrograde,
          }),
        ),
      );
      r -= 11;
    }
    if (!drawn || !symbolsOnly) {
      const size = symbolsOnly ? 16 : 12;
      const text = point ? name : shortName(name);
      const at = polar(shown, r);
      const along = radialLabel(shown);
      kids.push({
        type: 'text',
        key: `${key}.name`,
        role: point ? 'point' : 'name',
        text,
        x: at.x,
        y: at.y,
        dy: round2(0.35 * size),
        size,
        anchor: along.anchor,
        rotate: along.rotate,
        ...(point ? { weight: 'bold' as const } : {}),
        tone: 'ink',
        halo: 'face',
        script: scriptOf(text),
      });
    }
    return group(key, kids, {
      role: point ? 'point' : 'body',
      label: name,
      title: fact(name, p),
      links: aspectKeysOf.get(p.body) ?? [],
    });
  });

  const title = options.label ? `${strings.title}: ${options.label}` : strings.title;
  const desc = [
    strings.desc,
    `${placed.map((p) => fact(p.body === 'asc' ? strings.asc : p.body === 'mc' ? strings.mc : bodyName(p.body), p)).join('; ')}.`,
  ].join(' ');
  return makeScene({
    width: SIZE,
    height: SIZE,
    title,
    desc,
    density,
    layers: [
      {
        name: 'background',
        nodes: [
          {
            type: 'rect',
            key: 'western.background',
            role: 'background',
            x: 0,
            y: 0,
            w: SIZE,
            h: SIZE,
            tone: 'paper',
            fill: 'paper',
            width: 1,
          },
        ],
      },
      { name: 'signs', nodes: signs },
      { name: 'houses', nodes: houses },
      { name: 'angles', nodes: angleNodes },
      { name: 'aspects', nodes: aspectNodes },
      { name: 'bodies', nodes: bodyNodes },
    ],
  });
}
