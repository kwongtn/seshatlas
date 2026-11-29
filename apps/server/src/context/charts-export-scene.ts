// The picture of one chart for an exported file (ADR-0071): the scene core builds it from a payload, the words come from the
// server's own tables, and a header of plain lines goes above it. Pure: no database, no settings, no gate. The caller decides
// what the header may say (the label, the birth data, the place) and passes only those lines.
import type {
  BaziPayload,
  ChartExportKind,
  ChartExportRequest,
  FengShuiPayload,
  MesoamericanPayload,
  VedicPayload,
  WesternPayload,
  ZiweiPayload,
} from '@seshatlas/core';
import {
  buildBaziPillarsScene,
  buildBaziSkyScene,
  buildFengShuiMansionsScene,
  buildFengShuiPlateScene,
  buildMesoamericanBirthScene,
  buildVedicNorthScene,
  buildVedicSouthScene,
  buildWesternScene,
  buildZiweiScene,
  type ChartStyle,
  type ExportLanguage,
  type ExportStrings,
  exportStrings,
  fengShuiMansionsOf,
  fengShuiPlateDrawn,
  fengShuiPlateOf,
  type HeaderLine,
  mesoamericanBirthOf,
  type Scene,
  vedicBoxesOf,
  WESTERN_LAYERS,
  walkNodes,
  withFooter,
  withHeader,
} from '@seshatlas/core/chartviz';
import { toTraditional } from '@seshatlas/core/hant';

type Options = ChartExportRequest['options'];

export interface ExportParts {
  ziwei?: ZiweiPayload | undefined;
  bazi?: BaziPayload | undefined;
  western?: WesternPayload | undefined;
  vedic?: VedicPayload | undefined;
  mesoamerican?: MesoamericanPayload | undefined;
  fengShui?: FengShuiPayload | undefined;
}

export interface ExportSceneInput {
  kind: ChartExportKind;
  language: ExportLanguage;
  options: Options;
  /** The as-of date shown in the header and used to mark the current 大运. */
  as_of: string;
  /** Already redacted; undefined for the `minimal` header. Never an entity name. */
  label?: string | undefined;
  /** Written only where the gates allow it (header `full`): the birth date and time, and the birth place name. */
  born?: string | undefined;
  place?: string | undefined;
  /** The birth time is only approximate: the header says so, whatever it shows otherwise (it is not a birth detail, it is a caveat). */
  approximate?: boolean | undefined;
  /** The look (ADR-0075); absent: the built-in one. */
  style?: ChartStyle | undefined;
}

const fill = (tpl: string, v: Record<string, string>) =>
  tpl.replace(/\{(\w+)\}/g, (hole, k: string) => v[k] ?? hole);

/** zh-TW names for bodies and aspects whose pack has only a zh-CN name; a pack's own zh-TW name wins. */
function withTraditionalNames(p: WesternPayload): WesternPayload {
  const labels = p.labels as WesternPayload['labels'] | undefined;
  if (!labels) return p;
  const tw = (m: Record<string, Readonly<Record<string, string>>>) =>
    Object.fromEntries(
      Object.entries(m).map(([id, n]) => {
        const zh = n['zh-CN'] ?? n.zh;
        return [id, n['zh-TW'] || zh === undefined ? n : { ...n, 'zh-TW': toTraditional(zh) }];
      }),
    );
  return { ...p, labels: { ...labels, bodies: tw(labels.bodies), aspects: tw(labels.aspects) } };
}

/** The scene of the chart, or null when the payload cannot be drawn (the caller says so). */
export function chartScene(
  input: ExportSceneInput,
  parts: ExportParts,
  S: ExportStrings,
): Scene | null {
  const { options: o, language, label } = input;
  const base = {
    ...(o.density ? { density: o.density } : {}),
    ...(label ? { label } : {}),
    ...(input.style ? { style: input.style } : {}),
  };
  switch (input.kind) {
    case 'western': {
      if (!parts.western) return null;
      const payload = language === 'zh-TW' ? withTraditionalNames(parts.western) : parts.western;
      return buildWesternScene(payload, {
        ...base,
        strings: S.western,
        language,
        // Only the switches the person set: an absent one keeps the default.
        layers: Object.fromEntries(
          Object.entries(o.layers ?? {}).filter(([, v]) => v !== undefined),
        ),
      });
    }
    case 'ziwei':
      if (!parts.ziwei) return null;
      return buildZiweiScene(parts.ziwei, {
        ...base,
        strings: S.ziwei,
        ...(o.period ? { period: o.period } : {}),
        ...(o.layout ? { layout: o.layout } : {}),
        ...(o.gods === undefined ? {} : { showGods: o.gods }),
        ...(o.fly_from === undefined ? {} : { flyFrom: o.fly_from }),
      });
    case 'bazi-pillars':
      if (!parts.bazi) return null;
      return buildBaziPillarsScene(parts.bazi, {
        ...base,
        strings: S.bazi,
        language,
        asOf: input.as_of,
        ...(o.order ? { order: o.order } : {}),
      });
    case 'bazi-sky':
      if (!parts.bazi || !parts.western) return null;
      return buildBaziSkyScene(parts.bazi, parts.western, { ...base, strings: S.bazi, language });
    case 'vedic-north':
    case 'vedic-south': {
      if (!parts.vedic) return null;
      // North is null without the Ascendant (the caller says why); a box is a sign, never the payload's `house`.
      const north = input.kind === 'vedic-north';
      const boxes = vedicBoxesOf(parts.vedic)[north ? 'north' : 'south'];
      if (!boxes) return null;
      return (north ? buildVedicNorthScene : buildVedicSouthScene)(boxes, {
        ...base,
        strings: S.vedic,
      });
    }
    case 'mesoamerican-birth': {
      // The civil date only: no place, no time, no option beyond the density.
      const page = parts.mesoamerican && mesoamericanBirthOf(parts.mesoamerican, language);
      return page ? buildMesoamericanBirthScene(page, { ...base, strings: S.mesoamerican }) : null;
    }
    case 'fengshui-mansions': {
      const compass = parts.fengShui && fengShuiMansionsOf(parts.fengShui, language);
      return compass
        ? buildFengShuiMansionsScene(compass, {
            ...base,
            strings: S.fengshui,
            ...(o.orientation ? { orientation: o.orientation } : {}),
          })
        : null;
    }
    case 'fengshui-plate': {
      const plate = parts.fengShui && fengShuiPlateOf(parts.fengShui, language);
      return plate
        ? buildFengShuiPlateScene(plate, {
            ...base,
            strings: S.fengshui,
            ...(o.orientation ? { orientation: o.orientation } : {}),
            ...(o.plate ? { plate: o.plate } : {}),
          })
        : null;
    }
  }
}

/**
 * The header lines for the scene that was built: the chart type (and the redacted label), the as-of date and the options
 * that really shaped the picture (the layers are read from the scene, so a layer the birth place gate removed is not
 * claimed), then the birth line and the place line when the caller allowed them.
 */
function headerLines(
  input: ExportSceneInput,
  scene: Scene,
  S: ExportStrings,
  parts: ExportParts,
): HeaderLine[] {
  const H = S.header;
  const { options: o } = input;
  const pair = (k: string, v: string) => `${k}${H.colon}${v}`;
  const kind = H.kinds[input.kind];
  const used: string[] = [pair(H.density, H.densities[scene.density])];
  if (input.kind === 'western') {
    const drawn = new Set(scene.layers.map((l) => l.name));
    const names = WESTERN_LAYERS.filter((l) => drawn.has(l)).map((l) => H.layerNames[l]);
    used.push(pair(H.layers, names.join(S.ziwei.sep)));
  } else if (input.kind === 'ziwei') {
    used.push(
      pair(H.period, S.ziwei.periods[o.period ?? 'natal']),
      pair(H.layout, H.layouts[o.layout ?? 'horizontal']),
      pair(H.gods, (o.gods ?? scene.density === 'full') ? H.on : H.off),
    );
    if (o.fly_from !== undefined)
      used.push(pair(H.flying, fill(H.flyingFrom, { palace: String(o.fly_from + 1) })));
  } else if (input.kind === 'bazi-pillars') used.push(pair(H.order, H.orders[o.order ?? 'ltr']));
  else if (input.kind === 'fengshui-mansions' || input.kind === 'fengshui-plate') {
    used.push(pair(H.orientation, H.orientations[o.orientation ?? 'south_up']));
    if (input.kind === 'fengshui-plate') {
      // The plate that was drawn, not the one asked for: an annual or monthly plate without its typed year or date falls back to the natal one.
      const plate = parts.fengShui && fengShuiPlateOf(parts.fengShui, input.language);
      const drawn = plate && fengShuiPlateDrawn(plate, o.plate);
      used.push(pair(H.plate, H.plates[drawn?.plate ?? 'natal']));
    }
  }
  const approx = input.kind.startsWith('vedic')
    ? H.approxVedic
    : input.kind.startsWith('fengshui')
      ? H.approxFengShui
      : input.kind === 'mesoamerican-birth'
        ? null // the civil date only: the birth time never changes it
        : H.approx;
  return [
    {
      text: input.label ? fill(H.labelled, { kind, label: input.label }) : kind,
      strong: true,
    },
    { text: [fill(H.asOf, { date: input.as_of }), ...used].join(H.sep) },
    ...(input.approximate && approx ? [{ text: approx }] : []),
    // The Mesoamerican picture says which count its second panel uses, whatever the options.
    ...(input.kind === 'mesoamerican-birth' ? [{ text: H.dreamspell }] : []),
    ...(input.born ? [{ text: fill(H.born, { when: input.born }) }] : []),
    ...(input.place ? [{ text: fill(H.place, { place: input.place }) }] : []),
  ];
}

/** The finished scene with its header, or null when the chart cannot be drawn. */
export function buildExportScene(input: ExportSceneInput, parts: ExportParts): Scene | null {
  const S = exportStrings(input.language);
  const scene = chartScene(input, parts, S);
  if (!scene) return null;
  // The footer names the style, `id@version`, in every language: it is a machine name, and the outlined text has no room for new words.
  return withFooter(
    withHeader(scene, headerLines(input, scene, S, parts)),
    `style ${input.style?.ref ?? 'default'}`,
  );
}

/**
 * The keys that only exist where the birth place is part of the picture (N1, ADR-0056): none may be in a withheld one. The whole
 * North chart is drawn from the Ascendant (its signs rotate with it), so every key of it is the place's; of the South chart only the
 * Ascendant mark is.
 */
const PLACE_KEY =
  /^western\.(angles?|houses?)(\.|$)|^vedic\.north\.|^vedic\.south\.mark\.asc(\.|$)|(^|\.)(asc|mc|dsc|ic|vertex)(\.|$)/;

/** Fail closed: a scene made without the birth place must carry no angle, cusp, house number, Asc/MC mark or North square. */
export const sceneCarriesPlace = (scene: Scene): boolean =>
  scene.layers.some((l) => l.name === 'houses' || l.name === 'angles') ||
  [...walkNodes(scene.layers)].some((n) => PLACE_KEY.test(n.key));
