// The Western natal wheel as a scene (parity with apps/web ChartWheel.svelte, ADR-0055): the sign ring, the house
// spokes and numbers, angle spokes, planets and points at their longitudes with a tick and a nudged label
// (`layoutBodies`), aspect lines that differ by colour AND dash, the retrograde mark. Without houses it is a
// planets-only wheel (0 Aries at 9 o'clock, no spokes, numbers or angles); `density: 'glyphs'` writes symbols only.
// ADR-0066 adds the layer model (`layers`: signs, houses, angles, major and minor aspects, degrees, retrograde marks,
// the aspect grid and the transit ring), the `full` density, `links` and the privacy line. Without `layers` the
// builder keeps drawing the wheel of ADR-0064 byte for byte (the screen wheel relies on it).
// The builder never sees an entity name: `label` is an already redacted string and `strings` carries the few words
// core has no catalog for. Sign and body names come from the payload's `labels`, as the screen wheel does.
import { ZODIAC_SIGNS } from '../providers/moon.js';
import type { BodyPosition, WesternPayload } from '../providers/western.js';
import {
  aspectKind,
  CX,
  CY,
  layoutBodies,
  norm360,
  polar,
  radialLabel,
  SIZE,
  sectorPath,
  shortName,
  wheelAngle,
} from './geometry.js';
import { hasGlyph } from './glyphs.js';
import {
  type Density,
  type Layer,
  makeScene,
  type PathNode,
  type Scene,
  type SceneNode,
  type TextNode,
} from './scene.js';
import { aspectLook, type ChartStyle, layoutOf, ringsOf, styled, withLabels } from './style.js';
import { bodyTermProp, termProp } from './terms.js';
import { ghostNodes } from './western-ghost.js';
import { gridNodes, gridSize, westernAspectGrid } from './western-grid.js';
import {
  CANVAS_LAYERS,
  CLASSIC_LAYERS,
  resolveLayers,
  WESTERN_LAYERS,
  type WesternLayer,
  type WesternLayerChoice,
} from './western-layers.js';
import {
  advance,
  applyLinks,
  circle,
  type Extra,
  glyph,
  group,
  line,
  namesOf,
  type Relations,
  relate,
  round2,
  scriptOf,
  translate,
} from './western-parts.js';
import { fill, resolveStrings, type WesternStrings } from './western-strings.js';
import { asOfDate, TRANSIT_PAD, transitNodes } from './western-transit.js';

export { ASPECT_STYLE } from './western-parts.js';
export { WESTERN_STRINGS_EN, type WesternStrings } from './western-strings.js';

/** Markers closer than this (degrees) are nudged apart: about one text line at the inner end of a label. */
const MIN_GAP = 7.5;
/** Room under the wheel for the line that says the birth place is not part of the picture. */
const NOTE_H = 22;

export type WesternSceneOptions = {
  strings: WesternStrings;
  /**
   * `glyphs`: symbols only. `labelled`: symbol and short name. `full` (with `layers`): symbol, degree and minute, the
   * sign's symbol and the retrograde mark, no name. Without `layers`, `full` draws as `labelled`.
   */
  density?: Density;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The locale of the names taken from the payload's `labels` (default `en`). */
  language?: string;
  /**
   * The layer model (ADR-0066): which layers are drawn, over `DEFAULT_WESTERN_LAYERS` (the degrees are on for the
   * `full` density). Absent: the classic wheel of ADR-0064 (every aspect, no grid, no ring, retrograde marks inside
   * the body groups). shortcut: the classic mode goes when ChartWheel passes `layers` (M7.1b).
   */
  layers?: WesternLayerChoice;
  /**
   * With `layers`: `omit` (default) leaves a layer that is off out of the scene; `keep` builds it with `hidden: true`
   * so the app can show it without a rebuild. The aspect grid and the transit ring change the size of the picture, so
   * they are never kept: rebuild the scene when one of those two is switched.
   */
  hiddenLayers?: 'omit' | 'keep';
  /** The look (ADR-0075): palette is for the serialiser; this takes its glyphs, layout and labels. Never changes a calculation. */
  style?: ChartStyle;
  /**
   * A second Western payload (the committed chart) drawn under the live one as a muted "ghost" layer (ADR-0093): its bodies at their own
   * longitudes, its house cusps and angles where it has them (and neither chart has a withheld place), and a thin arc along the ring
   * from each ghost position to the live one. Absent (always, for an export or a print): the scene is exactly what it was without it.
   */
  reference?: WesternPayload;
};

/** The degree label of a body (ADR-0066): whole degrees, or with minutes and the sign's symbol in the full density. */
function degreeLabel(
  key: string,
  p: BodyPosition,
  shown: number,
  r: number,
  full: boolean,
): SceneNode {
  const deg = Math.trunc(p.degree);
  // Truncated to the minute: the payload's degree is rounded to 0.01, and the picture never shows more than it has.
  const min = Math.floor((p.degree - deg) * 60 + 1e-6);
  const text = full ? `${deg}°${String(min).padStart(2, '0')}'` : `${deg}°`;
  const size = full ? 8.5 : 9;
  const along = radialLabel(shown);
  const at = polar(shown, r);
  const kids: SceneNode[] = [
    {
      type: 'text',
      key: `${key}.text`,
      role: 'number',
      text,
      x: at.x,
      y: at.y,
      dy: round2(0.35 * size),
      size,
      anchor: along.anchor,
      rotate: along.rotate,
      tone: 'ink',
      halo: 'face',
      script: 'latin',
    },
  ];
  if (full && hasGlyph(`sign.${p.sign}`))
    kids.push(
      ...glyph(
        `${key}.sign`,
        `sign.${p.sign}`,
        polar(shown, r - advance(text, size) - 7),
        9,
        'ink',
        true,
      ),
    );
  return group(key, kids, { role: 'number' });
}

/** The scene of the wheel, or null when there is no natal chart to draw. */
export function buildWesternScene(
  payload: WesternPayload,
  options: WesternSceneOptions,
): Scene | null {
  return styled(options.style, () => buildWheel(payload, options));
}

function buildWheel(payload: WesternPayload, options: WesternSceneOptions): Scene | null {
  const natal = payload.natal;
  if (natal?.status !== 'ok') return null;
  const L = layoutOf(options.style);
  const R = ringsOf(L);
  const S = withLabels(resolveStrings(options.strings), 'western', options.style?.labels);
  const density = options.density ?? (L.density as Density | undefined) ?? 'labelled';
  const symbolsOnly = density === 'glyphs';
  const lang = options.language ?? 'en';
  const bodyName = namesOf(payload, lang).body;

  // The style's layers sit under the person's switches; a style that names none leaves the classic wheel as it was.
  const styleLayers: WesternLayerChoice = Object.fromEntries(
    WESTERN_LAYERS.flatMap((l) => {
      const v = L[`western.layers.${l}`];
      return v === undefined ? [] : [[l, v === 'on']];
    }),
  );
  const choice = options.layers ?? (Object.keys(styleLayers).length ? {} : undefined);
  const layered = choice !== undefined;
  const on = layered ? resolveLayers({ ...styleLayers, ...choice }, density) : CLASSIC_LAYERS;
  const keep = layered && options.hiddenLayers === 'keep';
  const built = (l: WesternLayer) => on[l] || (keep && !CANVAS_LAYERS.includes(l));
  const rel: Relations = new Map();

  const cusps = natal.houses.status === 'ok' ? natal.houses.cusps : [];
  const first = cusps[0];
  // Houses known: the first cusp is the anchor. Otherwise 0 degrees Aries is.
  const hasHouses = first !== undefined;
  const ang = (lon: number) => wheelAngle(lon, first?.longitude ?? 0);

  // Signs: the face, then each sector with its glyph and (unless symbols only) its short name.
  const mid = (R.signOut + R.signIn) / 2;
  const signs: SceneNode[] = !built('signs')
    ? []
    : [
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
                  text: S.signs[sign],
                  x: c.x,
                  y: c.y + 11,
                  size: 11,
                  anchor: 'middle',
                  tone: 'ink',
                  script: scriptOf(S.signs[sign]),
                } satisfies TextNode,
              ];
          return group(key, kids, {
            role: 'sign',
            label: S.signs[sign],
            ...termProp('sign', sign),
          });
        }),
      ];

  // Houses: the house-number ring, a spoke and a number per house. Each house names the system that divided the chart (the one
  // actually used, so a polar fallback says porphyry); what a house is about is interpretation and has no term (ADR-0083).
  const houseTerm = termProp(
    'house-system',
    natal.houses.status === 'ok' ? natal.houses.used : undefined,
  );
  const houses: SceneNode[] =
    hasHouses && built('houses')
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
              { role: 'house', label: String(c.house), ...houseTerm },
            );
          }),
        ]
      : [];

  // Angles: heavy spokes through the sign ring (Asc, MC, Dsc, IC), only when the houses are known.
  const angles = hasHouses ? natal.angles : [];
  const angleNodes: SceneNode[] = !built('angles')
    ? []
    : angles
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
              ...bodyTermProp(p.body),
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
  const aspectRing = circle(
    'western.ring.aspects',
    { x: CX, y: CY },
    R.inner,
    'line.strong',
    0.75,
    {
      role: 'ring',
    },
  );
  const drawnAspects = aspects.map(({ s, a, b, key }) => {
    const kind = aspectKind(s.aspect);
    const st = aspectLook(kind, L);
    const extra: Extra = {
      role: 'aspect',
      ...termProp('aspect', s.aspect),
      cap: st.cap,
      ...(st.dash ? { dash: st.dash } : {}),
    };
    let node: SceneNode;
    if (st.shape === 'ring') {
      const between = ((b - a + 540) % 360) - 180;
      node = circle(key, polar(a + between / 2, R.inner - 6), 3.5, st.tone, st.width, extra);
    } else node = line(key, polar(a, R.inner), polar(b, R.inner), st.tone, st.width, extra);
    // shortcut: major or minor by the aspect id (the payload carries no `kind`); carry it in `labels.aspects` if a pack needs it.
    const minor = kind === 'minor';
    // A line that is not in the scene links nothing: the partner body only when the line is drawn.
    if (!layered || built(minor ? 'aspects-minor' : 'aspects-major')) {
      relate(rel, key, `western.body.${s.a}`);
      relate(rel, key, `western.body.${s.b}`);
      relate(rel, `western.body.${s.a}`, `western.body.${s.b}`);
    }
    return { node, minor };
  });

  const gsize = symbolsOnly ? 18 : 14;
  const fact = (name: string, p: BodyPosition) =>
    `${name} ${Math.trunc(p.degree)}° ${S.signs[p.sign]}${p.retrograde ? ` ${S.retrograde}` : ''}`;
  const retroNodes: SceneNode[] = [];
  const degreeNodes: SceneNode[] = [];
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
    const name = point ? (p.body === 'asc' ? S.asc : S.mc) : bodyName(p.body);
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
      const marks = glyph(
        `${key}.retro`,
        'mark.retrograde',
        polar(shown, r - 4),
        9,
        'ink',
        true,
      ).map((n) => ({
        ...n,
        role: 'mark' as const,
        label: S.retrograde,
        ...termProp('motion', 'retrograde'),
      }));
      // The layer model keeps the marks in their own layer; the classic wheel keeps them in the body group.
      if (!layered) kids.push(...marks);
      else if (built('retrograde')) retroNodes.push(...marks);
      r -= 11;
    }
    // The classic wheel and the labelled density write the short name; the full density writes the degrees instead.
    if (layered ? !drawn || density === 'labelled' : !drawn || !symbolsOnly) {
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
      r -= advance(text, size) + 3;
    }
    if (layered && built('degrees'))
      degreeNodes.push(degreeLabel(`${key}.degree`, p, shown, r, density === 'full'));
    relate(rel, `western.sign.${p.sign}`, key);
    if (hasHouses && p.house !== undefined) relate(rel, `western.house.${p.house}`, key);
    return group(key, kids, {
      role: point ? 'point' : 'body',
      label: name,
      title: fact(name, p),
      ...bodyTermProp(p.body),
    });
  });

  // The transit ring, the aspect grid and the line about the birth place belong to the layer model only.
  const hasTransit = layered && built('transit') && payload.transit.length > 0;
  const pad = hasTransit ? TRANSIT_PAD : 0;
  const wheel = SIZE + 2 * pad;
  const note = layered && !hasHouses;
  const grid = layered && built('aspect-grid') ? westernAspectGrid(payload) : null;
  const gridSide = grid && grid.rows.length > 0 ? gridSize(grid) : 0;
  const width = Math.max(wheel, gridSide);
  const height = wheel + (note ? NOTE_H : 0) + gridSide;

  const tag = (name: WesternLayer, nodes: SceneNode[]): Layer => ({
    name,
    nodes,
    ...(on[name] ? {} : { hidden: true }),
  });
  const wheelLayers: Layer[] = layered
    ? [
        tag('signs', built('signs') ? [...signs, aspectRing] : []),
        tag('houses', houses),
        tag('angles', angleNodes),
        tag(
          'aspects-major',
          built('aspects-major') ? drawnAspects.filter((x) => !x.minor).map((x) => x.node) : [],
        ),
        tag(
          'aspects-minor',
          built('aspects-minor') ? drawnAspects.filter((x) => x.minor).map((x) => x.node) : [],
        ),
        { name: 'bodies', nodes: bodyNodes },
        tag('degrees', degreeNodes),
        tag('retrograde', retroNodes),
      ]
    : [
        { name: 'signs', nodes: signs },
        { name: 'houses', nodes: houses },
        { name: 'angles', nodes: angleNodes },
        { name: 'aspects', nodes: [aspectRing, ...drawnAspects.map((x) => x.node)] },
        { name: 'bodies', nodes: bodyNodes },
      ];
  // The reference chart sits right above the sign ring and under the houses, angles, aspects and bodies of the live chart.
  if (options.reference)
    wheelLayers.splice(1, 0, {
      name: 'ghost',
      nodes: ghostNodes({
        reference: options.reference,
        live: payload,
        ang,
        R,
        houses: on.houses,
        angles: on.angles,
      }),
    });
  const transitLayer: Layer[] = hasTransit
    ? [tag('transit', transitNodes({ payload, S, ang, where, bodyName, fact, rel, R }))]
    : [];
  const dx = (width - wheel) / 2 + pad;
  for (const l of [...wheelLayers, ...transitLayer]) translate(l.nodes, dx, pad);

  const background: SceneNode[] = [
    {
      type: 'rect',
      key: 'western.background',
      role: 'background',
      x: 0,
      y: 0,
      w: width,
      h: height,
      tone: 'paper',
      fill: 'paper',
      width: 1,
    },
  ];
  if (note)
    background.push({
      type: 'text',
      key: 'western.note.place',
      role: 'summary',
      text: S.noPlace,
      x: width / 2,
      y: wheel + 15,
      size: 11,
      anchor: 'middle',
      tone: 'muted',
      script: scriptOf(S.noPlace),
    });
  const gridLayer: Layer[] = [];
  if (grid && gridSide) {
    const nodes = gridNodes(payload, grid, S, lang, rel);
    translate(nodes, (width - gridSide) / 2, wheel + (note ? NOTE_H : 0));
    gridLayer.push(tag('aspect-grid', nodes));
  }
  const layers: Layer[] = [
    { name: 'background', nodes: background },
    ...wheelLayers,
    ...gridLayer,
    ...transitLayer,
  ];
  applyLinks(layers, rel);

  const title = options.label ? `${S.title}: ${options.label}` : S.title;
  const positions = `${placed.map((p) => fact(p.body === 'asc' ? S.asc : p.body === 'mc' ? S.mc : bodyName(p.body), p)).join('; ')}.`;
  const facts = layered
    ? [
        fill(S.facts, {
          houses:
            natal.houses.status === 'ok'
              ? fill(S.housesWith, { system: S.systems[natal.houses.used] ?? natal.houses.used })
              : S.housesNone,
          zodiac: S.zodiac[payload.options?.zodiac] ?? payload.options?.zodiac ?? '',
          bodies: natal.bodies.length,
          aspects: natal.aspects.length,
        }),
        positions,
        ...(hasTransit
          ? [
              fill(S.transitDesc, {
                date: asOfDate(payload.as_of),
                count: (payload.transit_to_natal ?? []).length,
              }),
            ]
          : []),
      ]
    : [S.desc, positions];
  return makeScene({
    width,
    height,
    title,
    desc: facts.join(' '),
    density,
    layers,
  });
}
