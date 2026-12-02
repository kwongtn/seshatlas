// The picture of one chart for an exported file (ADR-0071): the scene core builds it from a payload, the words come from the
// server's own tables, and a header of plain lines goes above it. Pure: no database, no settings, no gate. The caller decides
// what the header may say (the label, the birth data, the place) and passes only those lines.
import type {
  BaziPayload,
  ChartExportChart,
  ChartExportRequest,
  FengShuiPayload,
  HebrewPayload,
  HumanDesignPayload,
  KpPayload,
  MesoamericanPayload,
  NumerologyPayload,
  VedicPayload,
  WesternPayload,
  ZiweiPayload,
} from '@seshatlas/core';
import {
  type BuiltinKind,
  buildBaziPillarsScene,
  buildBaziSkyScene,
  buildDiagramScene,
  buildFengShuiFacingInputScene,
  buildFengShuiMansionsScene,
  buildFengShuiPlateScene,
  buildHebrewYearScene,
  buildHumanDesignCentresInputScene,
  buildKpSublordsInputScene,
  buildMesoamericanBirthScene,
  buildMesoamericanCyclesInputScene,
  buildNumerologyPinnaclesScene,
  buildVedicAshtakavargaInputScene,
  buildVedicDashaScene,
  buildVedicNakshatraInputScene,
  buildVedicNorthScene,
  buildVedicSouthScene,
  buildWesternCountsScene,
  buildWesternScene,
  buildZiweiScene,
  type ChartStyle,
  type DiagramPack,
  diagramCreditLine,
  type ExportLanguage,
  type ExportStrings,
  exportStrings,
  fengShuiFacingOf,
  fengShuiFacingWords,
  fengShuiMansionsOf,
  fengShuiPlateDrawn,
  fengShuiPlateOf,
  type HeaderLine,
  humanDesignCentresOf,
  humanDesignCentresWords,
  isPackKind,
  kpSublordsOf,
  kpSublordsWords,
  mesoamericanBirthOf,
  mesoamericanCyclesOf,
  mesoamericanCyclesWords,
  type Scene,
  vedicAshtakavargaOf,
  vedicDivisionBoxes,
  vedicNakshatraOf,
  vedicNakshatraWords,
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
  kp?: KpPayload | undefined;
  mesoamerican?: MesoamericanPayload | undefined;
  fengShui?: FengShuiPayload | undefined;
  numerology?: NumerologyPayload | undefined;
  hebrew?: HebrewPayload | undefined;
  humanDesign?: HumanDesignPayload | undefined;
  /** The payload of the provider a diagram pack draws (the pack reads it only through its own pointers). */
  diagram?: unknown;
}

/** The installed diagram pack that draws a `pack:` picture (CP phase 3, ADR-0134), and the version of the payload it is given. */
export interface ExportDiagram {
  id: string;
  version: string;
  pack: DiagramPack;
  providerVersion?: string | undefined;
}

export interface ExportSceneInput {
  kind: ChartExportChart;
  /** Set exactly when `kind` is a pack kind: the pack that draws it. Its absence for a pack kind is a null scene, never another picture. */
  diagram?: ExportDiagram | undefined;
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
  if (isPackKind(input.kind)) {
    const { diagram } = input;
    if (!diagram || parts.diagram === undefined) return null;
    // The pack's own words and options; the style colours it through the family its row names. Errors (`DiagramError`) pass to the caller.
    return buildDiagramScene(diagram.pack, parts.diagram, {
      language,
      ...(o.density ? { density: o.density } : {}),
      ...(o.pack ? { options: o.pack } : {}),
      ...(diagram.providerVersion ? { providerVersion: diagram.providerVersion } : {}),
    });
  }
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
      // North is null without the Ascendant (the caller says why); a box is a sign, never the payload's `house`. A division the payload does
      // not hold is null too (the caller says why): never the birth chart in its place. Absent or `d1` is the birth chart, as before.
      const north = input.kind === 'vedic-north';
      const drawn = vedicDivisionBoxes(parts.vedic, o.division ?? 'd1');
      if (drawn.status !== 'ok') return null;
      const boxes = drawn.boxes[north ? 'north' : 'south'];
      if (!boxes) return null;
      return (north ? buildVedicNorthScene : buildVedicSouthScene)(boxes, {
        ...base,
        strings: S.vedic,
        ...(drawn.division ? { division: drawn.division } : {}),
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
    case 'vedic-dasha':
      // The periods and the lords' names only: no place field is read (a place-free export is the same bytes).
      return parts.vedic
        ? buildVedicDashaScene(parts.vedic, { ...base, language, strings: S.vedicDasha })
        : null;
    case 'vedic-nakshatra': {
      // Never a picture with unnamed parts: a payload without the 27 names is a typed refusal here (the route recomputes a stale stored
      // one first), not the builder's own note.
      const ring = parts.vedic && vedicNakshatraOf(parts.vedic, language);
      return ring?.status === 'ok'
        ? buildVedicNakshatraInputScene(ring, { ...base, language, strings: S.vedicNakshatra })
        : null;
    }
    case 'numerology-pinnacles':
      // The date-derived fields only (the builder's one door); a name-derived number or a spelling is never read.
      return parts.numerology
        ? buildNumerologyPinnaclesScene(parts.numerology, {
            ...base,
            language,
            strings: S.numerologyPinnacles,
          })
        : null;
    case 'hebrew-year':
      // Under `sunset` a withheld place makes the payload's date a typed state, and the builder shows it.
      return parts.hebrew
        ? buildHebrewYearScene(parts.hebrew, { ...base, language, strings: S.hebrewYear })
        : null;
    case 'vedic-ashtakavarga': {
      // Wholly the place's: the typed place states are no picture (the caller answers CHART_NEEDS_PLACE), and a block that is off is null.
      const points =
        parts.vedic &&
        !ashtakavargaNeedsPlace(parts.vedic) &&
        vedicAshtakavargaOf(parts.vedic, language);
      return points
        ? buildVedicAshtakavargaInputScene(points, {
            ...base,
            language,
            strings: S.vedicAshtakavarga,
            ...(o.table ? { table: o.table } : {}),
          })
        : null;
    }
    case 'western-counts':
      // The bodies' signs only: no angle, no house, so the same file with the place and without it.
      return parts.western
        ? buildWesternCountsScene(parts.western, { ...base, language, strings: S.westernCounts })
        : null;
    case 'kp-sublords': {
      // A payload without its table or its names is a typed refusal here (the route recomputes a stale stored one first), never unnamed parts.
      const table = parts.kp && kpSublordsOf(parts.kp, language);
      return table?.status === 'ok'
        ? buildKpSublordsInputScene(table, { ...base, language, strings: S.kpSublords })
        : null;
    }
    case 'fengshui-facing': {
      // A payload stored before round R-7.2 (not 24 mountain names) is a typed refusal here, never a ring with unnamed parts.
      const ring = parts.fengShui && fengShuiFacingOf(parts.fengShui, language);
      return ring && !(ring.kind === 'state' && ring.reason === 'not_stored')
        ? buildFengShuiFacingInputScene(ring, {
            ...base,
            language,
            strings: S.fengShuiFacing,
            ...(o.orientation ? { orientation: o.orientation } : {}),
          })
        : null;
    }
    case 'mesoamerican-cycles': {
      // A payload stored before round R-3a5 (no day signs, no Haab months) is a typed refusal here, never a table with unnamed parts.
      const cycles = parts.mesoamerican && mesoamericanCyclesOf(parts.mesoamerican, language);
      return cycles?.kind === 'cycles'
        ? buildMesoamericanCyclesInputScene(cycles, {
            ...base,
            language,
            strings: S.mesoamericanCycles,
          })
        : null;
    }
    case 'human-design-centres': {
      // The centres and channels the payload lists, on a ring of our own: no place, no time. A chart of another pack than the standard one is a
      // typed refusal here (CHART_NOT_COMPUTABLE), as a nakshatra payload without its names is, never a half picture or the builder's own note.
      const ring = parts.humanDesign && humanDesignCentresOf(parts.humanDesign, language);
      return ring?.status === 'ok'
        ? buildHumanDesignCentresInputScene(ring, {
            ...base,
            language,
            strings: S.humanDesignCentres,
          })
        : null;
    }
  }
}

/**
 * The builder's own sentence, in the file's language, for a picture `chartScene` leaves null because the payload holds a typed state (the
 * chart WAS calculated; only the picture cannot be drawn): a KP payload without its table or names, a nakshatra payload without the 27
 * names, a facing or Mesoamerican cycles payload stored without its names, a Human Design chart of another pack than the standard one.
 * The words are the ones the page draws for the same state; a fixed sentence holds nothing of the request or the person. Null for every
 * other refusal (a pack kind, a payload the adapter cannot read): the route says its stock sentence then.
 */
export function typedRefusalSentence(
  kind: ChartExportChart,
  language: ExportLanguage,
  parts: ExportParts,
): string | null {
  switch (kind) {
    case 'vedic-nakshatra':
      return parts.vedic && vedicNakshatraOf(parts.vedic, language)?.status === 'names_missing'
        ? vedicNakshatraWords(language).unnamed
        : null;
    case 'kp-sublords': {
      const status = parts.kp && kpSublordsOf(parts.kp, language)?.status;
      return status === 'table_missing'
        ? kpSublordsWords(language).tableMissing
        : status === 'names_missing'
          ? kpSublordsWords(language).namesMissing
          : null;
    }
    case 'fengshui-facing': {
      const ring = parts.fengShui && fengShuiFacingOf(parts.fengShui, language);
      return ring?.kind === 'state' && ring.reason === 'not_stored'
        ? fengShuiFacingWords(language).notStored
        : null;
    }
    case 'mesoamerican-cycles':
      return parts.mesoamerican &&
        mesoamericanCyclesOf(parts.mesoamerican, language)?.kind === 'state'
        ? mesoamericanCyclesWords(language).notStored
        : null;
    case 'human-design-centres':
      return parts.humanDesign &&
        humanDesignCentresOf(parts.humanDesign, language)?.status === 'pack_not_standard'
        ? humanDesignCentresWords(language).standardOnly
        : null;
    default:
      return null;
  }
}

/**
 * The Ashtakavarga block says it has no counts because the birth place is missing or may not leave (its two place reasons). The picture
 * is refused for the place then, as the North square is without its Ascendant, and never drawn as a frame with a sentence.
 */
export function ashtakavargaNeedsPlace(vedic: VedicPayload): boolean {
  const block = vedicAshtakavargaOf(vedic);
  return (
    block?.status === 'unavailable' &&
    (block.reason === 'location_required' || block.reason === 'place_withheld')
  );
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
  const kind = input.diagram ? scene.title : H.kinds[input.kind as BuiltinKind];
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
  } else if (input.diagram) {
    // The pack's own options, each with the value that was drawn (the default when none was sent): plain words the pack declares.
    for (const [name, decl] of Object.entries(input.diagram.pack.options))
      used.push(pair(name, o.pack?.[name] ?? decl.default));
  } else if (input.kind === 'bazi-pillars') used.push(pair(H.order, H.orders[o.order ?? 'ltr']));
  else if (
    input.kind === 'fengshui-mansions' ||
    input.kind === 'fengshui-plate' ||
    input.kind === 'fengshui-facing'
  ) {
    used.push(pair(H.orientation, H.orientations[o.orientation ?? 'south_up']));
    if (input.kind === 'fengshui-plate') {
      // The plate that was drawn, not the one asked for: an annual or monthly plate without its typed year or date falls back to the natal one.
      const plate = parts.fengShui && fengShuiPlateOf(parts.fengShui, input.language);
      const drawn = plate && fengShuiPlateDrawn(plate, o.plate);
      used.push(pair(H.plate, H.plates[drawn?.plate ?? 'natal']));
    }
  }
  // A pack is judged by the provider it draws; a built-in picture by its kind.
  const system = input.diagram ? input.diagram.pack.provider : input.kind;
  const approx =
    system === 'vedic-dasha'
      ? H.approxDasha
      : system === 'vedic-nakshatra'
        ? H.approxNakshatra
        : system === 'kp-sublords'
          ? H.approxKp
          : system === 'fengshui-facing'
            ? null // the facing is a typed fact of the property: the time of birth changes nothing in the ring
            : system === 'human-design-centres'
              ? H.approxHumanDesign
              : system === 'hebrew-year'
                ? // the Hebrew day turns at civil midnight unless the person chose sunset: only then does the time of birth change the date
                  parts.hebrew?.options?.day_begins === 'sunset'
                  ? H.approxHebrew
                  : null
                : system === 'vedic' || system.startsWith('vedic-')
                  ? H.approxVedic
                  : system === 'feng-shui' || system.startsWith('fengshui')
                    ? H.approxFengShui
                    : // the civil date only (Mesoamerican), the date alone (the numerology pinnacles), or no birth time at all (the names of
                      // numerology and gematria): nothing to caveat
                      [
                          'mesoamerican',
                          'mesoamerican-birth',
                          'mesoamerican-cycles',
                          'numerology',
                          'numerology-pinnacles',
                          'gematria',
                        ].includes(system)
                      ? null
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
  // A diagram pack's picture also carries its credit line (SPEC 12.18), in the footer and (through `withFooter`) the description. It is
  // added here, in the one place every saved file passes through, so no option can leave it out.
  const style = `style ${input.style?.ref ?? 'default'}`;
  const { diagram } = input;
  return withFooter(
    withHeader(scene, headerLines(input, scene, S, parts)),
    diagram
      ? `${style}; ${diagramCreditLine({ id: diagram.id, version: diagram.version }, diagram.pack.credits)}`
      : style,
  );
}

/**
 * The keys that only exist where the birth place is part of the picture (N1, ADR-0056): none may be in a withheld one. The whole
 * North chart is drawn from the Ascendant (its signs rotate with it), so every key of it is the place's; of the South chart only the
 * Ascendant mark is. The whole Ashtakavarga is the place's (every table counts from the Ascendant), so every one of its boxes is; the KP cusp
 * marks are (the planets, the parts and the rows are not).
 */
const PLACE_KEY =
  /^western\.(angles?|houses?)(\.|$)|^vedic\.north\.|^vedic\.south\.mark\.asc(\.|$)|^vedic\.ashtakavarga\.box\.|^kp\.sublords\.cusp(\.|$)|(^|\.)(asc|mc|dsc|ic|vertex)(\.|$)/;

/** Fail closed: a scene made without the birth place must carry no angle, cusp, house number, Asc/MC mark or North square. */
export const sceneCarriesPlace = (scene: Scene): boolean =>
  scene.layers.some((l) => l.name === 'houses' || l.name === 'angles') ||
  [...walkNodes(scene.layers)].some((n) => PLACE_KEY.test(n.key));
