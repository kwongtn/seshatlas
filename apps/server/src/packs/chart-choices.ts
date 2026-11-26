// What a chart-data method pack offers the person (ADR-0054): the schools of a ziwei or bazi pack, the orb presets,
// aspects and bodies of a western-astrology pack. Parsed once per loaded pack with the core's own parsers (the loader
// has already refused a pack whose files fail them). Names are resolved in the person's language chain; no file path or
// raw table leaves here.
import {
  type BaziChartData,
  CHART_PROVIDER_IDS,
  DEFAULT_WESTERN_LOTS,
  DEFAULT_WESTERN_STARS,
  DEFAULT_WESTERN_TIMING,
  type FengShuiChartData,
  type GematriaChartData,
  type HebrewChartData,
  type HumanDesignChartData,
  type KpChartData,
  type LoadedMethod,
  type LotsData,
  type MesoamericanChartData,
  type MethodChoice,
  type NumerologyChartData,
  parseBaziData,
  parseFengShuiData,
  parseGematriaData,
  parseHebrewData,
  parseHumanDesignData,
  parseKpData,
  parseMesoamericanData,
  parseNumerologyData,
  parseVedicBlocks,
  parseVedicData,
  parseWesternBlocks,
  parseWesternData,
  parseWesternTiming,
  parseZiweiData,
  resolveI18nDisplay,
  type StarsData,
  type TimingData,
  type VedicBlocks,
  type VedicChartData,
  type WesternData,
  type ZiweiChartData,
} from '@seshatlas/core';
import { styleParts } from '../context/chart-style.js';

export const CHART_ADAPTERS = CHART_PROVIDER_IDS;
export type ChartAdapter = (typeof CHART_ADAPTERS)[number];
export const isChartAdapter = (a: string): a is ChartAdapter =>
  (CHART_ADAPTERS as readonly string[]).includes(a);

export type ChartPackData =
  | { adapter: 'ziwei'; data: ZiweiChartData | null }
  | { adapter: 'bazi'; data: BaziChartData | null }
  | { adapter: 'western-astrology'; data: WesternData | null }
  | { adapter: 'mesoamerican'; data: MesoamericanChartData | null }
  | { adapter: 'hebrew'; data: HebrewChartData | null }
  | { adapter: 'human-design'; data: HumanDesignChartData | null }
  | { adapter: 'vedic'; data: VedicChartData | null }
  | { adapter: 'feng-shui'; data: FengShuiChartData | null }
  | { adapter: 'numerology'; data: NumerologyChartData | null }
  | { adapter: 'gematria'; data: GematriaChartData | null }
  | { adapter: 'kp'; data: KpChartData | null };

const parsed = new WeakMap<object, ChartPackData>();

/** The parsed files of a loaded chart pack (null `data`: they do not parse; the loader normally prevents that). */
export function chartPackData(adapter: ChartAdapter, loaded: LoadedMethod): ChartPackData {
  const known = parsed.get(loaded);
  if (known) return known;
  const files = loaded.data;
  let out: ChartPackData;
  switch (adapter) {
    case 'ziwei':
      out = { adapter, data: parseZiweiData(files).data };
      break;
    case 'bazi':
      out = { adapter, data: parseBaziData(files).data };
      break;
    case 'western-astrology': {
      let data: WesternData | null = null;
      try {
        data = parseWesternData(files);
      } catch {
        // CHART_DATA_INVALID: the same "does not parse" answer as the other two
      }
      out = { adapter, data };
      break;
    }
    case 'mesoamerican':
      out = { adapter, data: parseMesoamericanData(files).data };
      break;
    case 'hebrew':
      out = { adapter, data: parseHebrewData(files).data };
      break;
    case 'human-design':
      out = { adapter, data: parseHumanDesignData(files).data };
      break;
    case 'vedic':
      out = { adapter, data: parseVedicData(files).data };
      break;
    case 'feng-shui':
      out = { adapter, data: parseFengShuiData(files).data };
      break;
    case 'numerology':
      out = { adapter, data: parseNumerologyData(files).data };
      break;
    case 'gematria':
      out = { adapter, data: parseGematriaData(files).data };
      break;
    case 'kp':
      out = { adapter, data: parseKpData(files).data };
      break;
    default:
      // A new chart id has no pack reader until a case is added here (a type error, not a silent Western).
      return adapter satisfies never;
  }
  parsed.set(loaded, out);
  return out;
}

/** The lot sets and sect rules of a western pack (its `lots.yaml`; the built-in ones when there is no pack or no file); null when the files do not parse. */
export function westernLotTable(loaded: LoadedMethod | null): LotsData | null {
  if (!loaded) return DEFAULT_WESTERN_LOTS;
  const p = chartPackData('western-astrology', loaded);
  if (p.adapter !== 'western-astrology' || !p.data) return null;
  try {
    return parseWesternBlocks(loaded.data, p.data, { lots: true }).lots ?? null;
  } catch {
    return null; // CHART_DATA_INVALID: the same "does not parse" answer as the rest of the pack
  }
}

/** The star sets of a western pack (its `fixed-stars.yaml`; the built-in ones when there is no pack or no file); null when the files do not parse. */
export function westernStarTable(loaded: LoadedMethod | null): StarsData | null {
  if (!loaded) return DEFAULT_WESTERN_STARS;
  const p = chartPackData('western-astrology', loaded);
  if (p.adapter !== 'western-astrology' || !p.data) return null;
  try {
    return parseWesternBlocks(loaded.data, p.data, { fixed_stars: true }).fixed_stars ?? null;
  } catch {
    return null; // CHART_DATA_INVALID: the same "does not parse" answer as the rest of the pack
  }
}

/**
 * The divisional-chart sets and tables, Ashtakavarga tables and rule sets of a Vedic pack (its optional `vargas.yaml`, `ashtakavarga.yaml` and
 * `rules.yaml`, MM.5b and MM.5d). A file the pack lacks is null; every field is null when the files do not parse or there is no pack (the
 * providers then say `not_in_pack`, so a save can name no id).
 */
export function vedicBlockTable(loaded: LoadedMethod | null): VedicBlocks {
  const none: VedicBlocks = { vargas: null, ashtakavarga: null, rules: null };
  if (!loaded) return none;
  try {
    return parseVedicBlocks(loaded.data).data;
  } catch {
    return none; // CHART_DATA_INVALID: the same "does not parse" answer as the rest of the pack
  }
}

/** The rulership sets and year-length rows of a western pack (its `rulerships.yaml` and `year-lengths.yaml`; the built-in rows when there is no pack or no file); null when the files do not parse. */
export function westernTimingTable(loaded: LoadedMethod | null): TimingData | null {
  if (!loaded) return DEFAULT_WESTERN_TIMING;
  try {
    return parseWesternTiming(loaded.data);
  } catch {
    return null; // CHART_DATA_INVALID: the same "does not parse" answer as the rest of the pack
  }
}

type Name = string | Readonly<Record<string, string>> | undefined;
const nameOf = (v: Name, id: string, chain: readonly string[]) =>
  resolveI18nDisplay(v, chain, 'en') ?? id;

function vedicBlockChoices(b: VedicBlocks, chain: readonly string[]) {
  const row = (x: { id: string; name?: Name; source?: string | undefined }) => ({
    id: x.id,
    name: nameOf(x.name, x.id, chain),
    source: x.source ?? null,
  });
  return {
    varga_sets: (b.vargas?.sets ?? []).map((x) => row({ ...x, name: x.latin })),
    varga_tables: (b.vargas?.tables ?? []).map(row),
    ashtakavarga_tables: (b.ashtakavarga?.tables ?? []).map(row),
    rule_sets: (b.rules?.sets ?? []).map(row),
  };
}

/** The schools (ziwei, bazi, mesoamerican, hebrew, human-design, vedic, feng-shui, numerology, gematria, kp) or orb presets (western-astrology) with their defaults; null for other adapters. */
export function chartChoices(
  adapter: string,
  loaded: LoadedMethod,
  chain: readonly string[],
): {
  schools?: MethodChoice[];
  default_school?: string | null;
  presets?: MethodChoice[];
  default_preset?: string | null;
} | null {
  if (!isChartAdapter(adapter)) return null;
  const p = chartPackData(adapter, loaded);
  if (p.adapter === 'western-astrology') {
    const presets = p.data?.presets ?? [];
    return {
      presets: presets.map((x) => ({
        id: x.id,
        name: nameOf(x.names, x.id, chain),
        description: null,
        source: null,
      })),
      default_preset: (presets.find((x) => x.default) ?? presets[0])?.id ?? null,
    };
  }
  const d = p.data;
  return {
    schools: (d?.schools ?? []).map((x) => ({
      id: x.id,
      name: nameOf(x.name, x.id, chain),
      description: x.description === undefined ? null : nameOf(x.description, x.id, chain),
      source: x.source ?? null,
    })),
    default_school: d?.default_school ?? null,
  };
}

/**
 * `data` of `GET /api/methods/:ref/data` for a chart pack: what a picker needs, not the tables. Schools carry the
 * conventions they preset, so the page can say "this school sets the year boundary to 立春".
 */
export function chartDataView(
  adapter: string,
  loaded: LoadedMethod,
  chain: readonly string[],
): Record<string, unknown> | null {
  // A chart-style pack (ADR-0075): its canonical, validated parts. The web builds the style from them; no file path leaves here.
  if (adapter === 'chart-style') return { ...styleParts(loaded) };
  if (!isChartAdapter(adapter)) return null;
  const p = chartPackData(adapter, loaded);
  const c = chartChoices(adapter, loaded, chain);
  if (p.adapter === 'western-astrology') {
    const d = p.data;
    const lots = westernLotTable(loaded);
    const stars = westernStarTable(loaded);
    const timing = westernTimingTable(loaded);
    return {
      ...c,
      presets: (d?.presets ?? []).map((x) => ({
        id: x.id,
        name: nameOf(x.names, x.id, chain),
        description: null,
        source: null,
        by: x.by,
        default: x.default,
        ...(x.by === 'aspect' ? { orbs: x.orbs } : { aspects: x.aspects, body_orbs: x.body_orbs }),
      })),
      aspects: (d?.aspects ?? []).map((a) => ({
        id: a.id,
        name: nameOf(a.names, a.id, chain),
        angle: a.angle,
        kind: a.kind,
      })),
      bodies: (d?.bodies ?? []).map((b) => ({
        id: b.id,
        name: nameOf(b.names, b.id, chain),
        group: b.group,
        default: b.default,
        aspects: b.aspects,
      })),
      // What the lot and sect pickers need (names and source notes only; no formula or table leaves here).
      lot_sets: (lots?.lot_sets ?? []).map((x) => ({
        id: x.id,
        name: nameOf(x.names, x.id, chain),
        source: x.source,
      })),
      sect_rules: (lots?.sect.rules ?? []).map((x) => ({
        id: x.id,
        name: nameOf(x.names, x.id, chain),
        source: x.source,
      })),
      // What the star-set picker needs (names and source notes only; no star row, library name or orb leaves here).
      star_sets: (stars?.star_sets ?? []).map((x) => ({
        id: x.id,
        name: nameOf(x.names, x.id, chain),
        source: x.source,
      })),
      // What the Western timing pickers need (names, defaults and source notes; the year length in days, no ruler table leaves here).
      year_lengths: (timing?.year_lengths ?? []).map((x) => ({
        id: x.id,
        name: nameOf(x.names, x.id, chain),
        days: x.days,
        default: x.default,
        source: x.source,
      })),
      rulership_sets: (timing?.rulerships ?? []).map((x) => ({
        id: x.id,
        name: nameOf(x.names, x.id, chain),
        default: x.default,
        source: x.source,
      })),
    };
  }
  if (p.adapter === 'mesoamerican') {
    // What the Mesoamerican pickers need: the schools with the three references each presets, the correlation rows (by
    // their day number, which is what a setting holds) and the Aztec alignment rows. Names only; no table leaves here.
    const d = p.data;
    const own = <T>(o: Record<string, T> | undefined, k: string) =>
      o && Object.hasOwn(o, k) ? o[k] : undefined;
    return {
      ...c,
      hash: d?.hash ?? null,
      schools: (d?.schools ?? []).map((x, i) => ({
        ...(c?.schools?.[i] ?? {}),
        conventions: {
          correlation: own(d?.correlations, x.correlation)?.jdn ?? null,
          aztec_alignment: x.aztec_alignment,
          year_bearer: x.year_bearer,
        },
      })),
      correlations: Object.values(d?.correlations ?? {}).map((r) => ({
        id: r.id,
        name: nameOf(r.name, r.id, chain),
        jdn: r.jdn,
        source: r.source ?? null,
      })),
      aztec_alignments: Object.values(d?.aztec_alignments ?? {}).map((r) => ({
        id: r.id,
        name: nameOf(r.name, r.id, chain),
        source: r.source ?? null,
      })),
    };
  }
  if (p.adapter === 'hebrew') {
    // The schools with the two conventions each presets, resolved the way the provider does (an unset one is the built-in
    // `midnight` and `none`), so a picker can say what a school does. No month, Omer or name table leaves here.
    const d = p.data;
    return {
      ...c,
      hash: d?.hash ?? null,
      schools: (d?.schools ?? []).map((x, i) => ({
        ...(c?.schools?.[i] ?? {}),
        conventions: {
          day_begins: x.conventions.day_begins ?? 'midnight',
          angel_dating: x.conventions.angel_dating ?? 'none',
        },
      })),
    };
  }
  if (p.adapter === 'vedic') {
    // What the Vedic pickers need: the schools with the two conventions each presets (resolved as the provider does: an unset one
    // is the school's own dasha table and `sunrise`), the dasha tables and the year-length rows, by id, with names and source
    // notes only. No ring of lords, dignity row, nakshatra or panchang table leaves here.
    const d = p.data;
    return {
      ...c,
      hash: d?.hash ?? null,
      schools: (d?.schools ?? []).map((x, i) => ({
        ...(c?.schools?.[i] ?? {}),
        conventions: {
          dasha_system: x.conventions.dasha_system ?? x.dasha,
          day_begins: x.conventions.day_begins ?? 'sunrise',
        },
      })),
      dasha_systems: Object.values(d?.dasha ?? {}).map((r) => ({
        id: r.id,
        name: nameOf(r.name, r.id, chain),
        total_years: r.total_years,
        source: r.source ?? null,
      })),
      year_lengths: (d?.year_lengths ?? []).map((x) => ({
        id: x.id,
        name: nameOf(x.names, x.id, chain),
        days: x.days,
        default: x.default,
        source: x.source,
      })),
      // What the block pickers need (MM.5b and MM.5d; names and source notes only, no rule, list or range leaves here; the pack's default
      // is what an unset id means, so there is no default flag).
      ...vedicBlockChoices(vedicBlockTable(loaded), chain),
    };
  }
  if (p.adapter === 'feng-shui') {
    // What the picker needs: the schools with the one convention each presets (an unset one is the built-in `lichun`). No table leaves here.
    return {
      ...c,
      hash: p.data?.hash ?? null,
      schools: (p.data?.schools ?? []).map((x, i) => ({
        ...(c?.schools?.[i] ?? {}),
        conventions: { year_boundary: x.conventions.year_boundary ?? 'lichun' },
      })),
    };
  }
  if (p.adapter === 'numerology') {
    // What the picker needs: the schools with the conventions each presets (the set of master numbers by id, Y, the life path method
    // and the debt scope), and the sets of master numbers with their numbers, by id. No letter value and no constant leaves here.
    const d = p.data;
    return {
      ...c,
      hash: d?.hash ?? null,
      schools: (d?.schools ?? []).map((x, i) => ({
        ...(c?.schools?.[i] ?? {}),
        conventions: {
          master_numbers: x.masters,
          y_rule: x.y_rule,
          life_path_method: x.life_path_method,
          debt_scope: x.debt_scope,
        },
      })),
      master_sets: Object.values(d?.master_sets ?? {}).map((r) => ({
        id: r.id,
        name: nameOf(r.name, r.id, chain),
        numbers: r.numbers,
      })),
    };
  }
  // A school of this pack names one table of each kind and presets no convention a picker could show: the names and
  // descriptions of the choices are all it needs (no wheel, centre, channel or rule table, no letter value or cipher leaves here).
  if (p.adapter === 'human-design' || p.adapter === 'gematria' || p.adapter === 'kp')
    return { ...c, hash: p.data?.hash ?? null };
  const d = p.data;
  return {
    ...c,
    hash: d?.hash ?? null,
    schools: (d?.schools ?? []).map((x, i) => ({
      ...(c?.schools?.[i] ?? {}),
      conventions: x.conventions,
    })),
  };
}
