// The registry of picture kinds (MM.D Wave 0, ADR-0132): ONE table of the pictures a chart can be saved or printed as, from which
// the closed lists are derived: the `ExportKind` union and the header names of the export strings, `CHART_EXPORT_KINDS` and the
// option keys, `CHART_TERM_KINDS`, the stored `ChartRef.view`, the server's style family, file name word and payloads, and the
// web's tab lists, labels and print addresses. A built-in kind is one row below. What a row cannot hold (the scene builder, the
// strings tables, the `SPACES` of terms, the `chartScene` case, the goldens, the dialog's own lines) stays hand-written.
//
// A kind id is `BuiltinKind | PackKindId`. A pack kind (`pack:<pack id>/<name>`) has no row in the table: `kindRow` answers null for
// it. An installed diagram pack gives one with `packKindRow` (CP phase 3), and `resolveKind` looks a kind up through a resolver the
// server or the web supplies from the installed packs. The id shape is fixed because a stored `ChartRef` may carry it (domain/export.ts).
//
// No imports at run time (types only): this file is read by the schema layer, the server and the web alike.
import type { ChartProviderId } from '../api/views/context.js';
import type { DiagramOption, DiagramPack } from './diagram-pack/types.js';

/** The style families a picture is drawn in (server `STYLE_FAMILIES`, SPEC 12.9 `chart_styles`). */
export type KindFamily = 'western' | 'ziwei' | 'bazi' | 'vedic' | 'cycles';

/**
 * The divisions the Vedic squares can be drawn for (the `division` option of `vedic-north` and `vedic-south`, V-3): `d` and the payload's
 * `varga` number, the sixteen divisions of the pack's `shodasavarga` set (SPEC 12.13). `d1` is the birth chart and the default; the others
 * need the `vargas` block (Settings) and a set that holds them. The held-back D5, D6, D8 and D11 are not here.
 */
export const VEDIC_DIVISIONS = [
  'd1',
  'd2',
  'd3',
  'd4',
  'd7',
  'd9',
  'd10',
  'd12',
  'd16',
  'd20',
  'd24',
  'd27',
  'd30',
  'd40',
  'd45',
  'd60',
] as const;
export type VedicDivision = (typeof VEDIC_DIVISIONS)[number];
/** The payload's `varga` number of a division (`d9` is 9). */
export const vedicDivisionNumber = (d: VedicDivision): number => Number(d.slice(1));

/** What every row holds. A new built-in kind is one object in `KIND_ROWS`. */
export interface KindRow {
  /** The kind id: the export request's `chart`, the record's `view`, the key of every table derived below. */
  readonly id: string;
  readonly source: 'builtin' | 'pack';
  /** The picture family whose style pack colours it (`chart_styles`). */
  readonly family: KindFamily;
  /** The chart providers whose payloads the picture is drawn from, in the order the server asks for them. */
  readonly providers: readonly ChartProviderId[];
  /** The `ChartExportOptions` keys this picture accepts; any other key is refused. */
  readonly options: readonly string[];
  /** The word in the file name: `seshatlas-<filePrefix>-<as_of>-<6 hex>.svg`. */
  readonly filePrefix: string;
  /** The word of the print address `?kind=<printWord>` of the tab this picture belongs to. */
  readonly printWord: string;
  /** True when the picture's marks carry glossary term ids (`CHART_TERM_KINDS`); `SPACES` in terms.ts then needs a row. */
  readonly termKind?: true;
  /** The web catalog key of the picture's name (`charts.export.kind.<id>`, in `en` and `zh-CN`). */
  readonly labelKey: string;
  /** The chart tab that offers the picture (its Save button and print view). */
  readonly tab: ChartProviderId;
}

export const KIND_ROWS = [
  {
    id: 'western',
    source: 'builtin',
    family: 'western',
    providers: ['western-astrology'],
    options: ['density', 'layers'],
    filePrefix: 'western-wheel',
    printWord: 'western',
    termKind: true,
    labelKey: 'charts.export.kind.western',
    tab: 'western-astrology',
  },
  {
    id: 'ziwei',
    source: 'builtin',
    family: 'ziwei',
    providers: ['ziwei'],
    options: ['density', 'period', 'layout', 'gods', 'fly_from'],
    filePrefix: 'ziwei-chart',
    printWord: 'ziwei',
    termKind: true,
    labelKey: 'charts.export.kind.ziwei',
    tab: 'ziwei',
  },
  {
    id: 'bazi-pillars',
    source: 'builtin',
    family: 'bazi',
    providers: ['bazi'],
    options: ['density', 'order'],
    filePrefix: 'bazi-pillars',
    printWord: 'bazi',
    termKind: true,
    labelKey: 'charts.export.kind.bazi-pillars',
    tab: 'bazi',
  },
  {
    id: 'bazi-sky',
    source: 'builtin',
    family: 'bazi',
    providers: ['bazi', 'western-astrology'],
    options: ['density'],
    filePrefix: 'bazi-sky',
    printWord: 'bazi',
    termKind: true,
    labelKey: 'charts.export.kind.bazi-sky',
    tab: 'bazi',
  },
  {
    id: 'vedic-north',
    source: 'builtin',
    family: 'vedic',
    providers: ['vedic'],
    options: ['density', 'division'],
    filePrefix: 'vedic-north',
    printWord: 'vedic',
    termKind: true,
    labelKey: 'charts.export.kind.vedic-north',
    tab: 'vedic',
  },
  {
    id: 'vedic-south',
    source: 'builtin',
    family: 'vedic',
    providers: ['vedic'],
    options: ['density', 'division'],
    filePrefix: 'vedic-south',
    printWord: 'vedic',
    termKind: true,
    labelKey: 'charts.export.kind.vedic-south',
    tab: 'vedic',
  },
  {
    id: 'mesoamerican-birth',
    source: 'builtin',
    family: 'cycles',
    providers: ['mesoamerican'],
    options: ['density'],
    filePrefix: 'mesoamerican-birth',
    printWord: 'mesoamerican',
    termKind: true,
    labelKey: 'charts.export.kind.mesoamerican-birth',
    tab: 'mesoamerican',
  },
  {
    id: 'fengshui-mansions',
    source: 'builtin',
    family: 'cycles',
    providers: ['feng-shui'],
    options: ['density', 'orientation'],
    filePrefix: 'fengshui-mansions',
    printWord: 'fengshui',
    termKind: true,
    labelKey: 'charts.export.kind.fengshui-mansions',
    tab: 'feng-shui',
  },
  {
    id: 'fengshui-plate',
    source: 'builtin',
    family: 'cycles',
    providers: ['feng-shui'],
    options: ['density', 'orientation', 'plate'],
    filePrefix: 'fengshui-plate',
    printWord: 'fengshui',
    termKind: true,
    labelKey: 'charts.export.kind.fengshui-plate',
    tab: 'feng-shui',
  },
  {
    id: 'vedic-dasha',
    source: 'builtin',
    family: 'vedic',
    providers: ['vedic'],
    options: ['density'],
    filePrefix: 'vedic-dasha',
    printWord: 'vedic',
    termKind: true,
    labelKey: 'charts.export.kind.vedic-dasha',
    tab: 'vedic',
  },
  {
    id: 'numerology-pinnacles',
    source: 'builtin',
    family: 'cycles',
    providers: ['numerology'],
    options: ['density'],
    filePrefix: 'numerology-pinnacles',
    printWord: 'numerology',
    termKind: true,
    labelKey: 'charts.export.kind.numerology-pinnacles',
    tab: 'numerology',
  },
  {
    id: 'vedic-nakshatra',
    source: 'builtin',
    family: 'vedic',
    providers: ['vedic'],
    options: ['density'],
    filePrefix: 'vedic-nakshatra',
    printWord: 'vedic',
    termKind: true,
    labelKey: 'charts.export.kind.vedic-nakshatra',
    tab: 'vedic',
  },
  {
    id: 'hebrew-year',
    source: 'builtin',
    family: 'cycles',
    providers: ['hebrew'],
    options: ['density'],
    filePrefix: 'hebrew-year',
    printWord: 'hebrew',
    termKind: true,
    labelKey: 'charts.export.kind.hebrew-year',
    tab: 'hebrew',
  },
  {
    id: 'vedic-ashtakavarga',
    source: 'builtin',
    family: 'vedic',
    providers: ['vedic'],
    options: ['density', 'table'],
    filePrefix: 'vedic-ashtakavarga',
    printWord: 'vedic',
    termKind: true,
    labelKey: 'charts.export.kind.vedic-ashtakavarga',
    tab: 'vedic',
  },
  {
    id: 'western-counts',
    source: 'builtin',
    family: 'western',
    providers: ['western-astrology'],
    options: ['density'],
    filePrefix: 'western-counts',
    printWord: 'western',
    termKind: true,
    labelKey: 'charts.export.kind.western-counts',
    tab: 'western-astrology',
  },
  {
    id: 'kp-sublords',
    source: 'builtin',
    family: 'vedic',
    providers: ['kp'],
    options: ['density'],
    filePrefix: 'kp-sublords',
    printWord: 'kp',
    termKind: true,
    labelKey: 'charts.export.kind.kp-sublords',
    tab: 'kp',
  },
  {
    id: 'fengshui-facing',
    source: 'builtin',
    family: 'cycles',
    providers: ['feng-shui'],
    options: ['density', 'orientation'],
    filePrefix: 'fengshui-facing',
    printWord: 'fengshui',
    termKind: true,
    labelKey: 'charts.export.kind.fengshui-facing',
    tab: 'feng-shui',
  },
  {
    id: 'mesoamerican-cycles',
    source: 'builtin',
    family: 'cycles',
    providers: ['mesoamerican'],
    options: ['density'],
    filePrefix: 'mesoamerican-cycles',
    printWord: 'mesoamerican',
    termKind: true,
    labelKey: 'charts.export.kind.mesoamerican-cycles',
    tab: 'mesoamerican',
  },
  {
    id: 'human-design-centres',
    source: 'builtin',
    family: 'cycles',
    providers: ['human-design'],
    options: ['density'],
    filePrefix: 'human-design-centres',
    printWord: 'human-design',
    termKind: true,
    labelKey: 'charts.export.kind.human-design-centres',
    tab: 'human-design',
  },
] as const satisfies readonly KindRow[];

/** One built-in row, with its literal types. */
export type BuiltinRow = (typeof KIND_ROWS)[number];
export type BuiltinKind = BuiltinRow['id'];
/** The built-in kinds whose marks carry term ids. */
export type TermKind = Extract<BuiltinRow, { termKind: true }>['id'];
export type KindRowOf<K extends BuiltinKind> = Extract<BuiltinRow, { id: K }>;

/** The built-in kind ids, in row order (the order of the export request's enum, the dialog and the tab lists). */
export const BUILTIN_KINDS: readonly BuiltinKind[] = KIND_ROWS.map((r) => r.id);

// A pack kind: `pack:<pack id>/<name>`. The pack id is the method pack id (domain/common.ts `PACK_ID`: an optional `owner/` and a
// slug; a test holds the two in step), so it may hold one `/` and the LAST `/` splits the name off. At most 64 characters in all
// (a lookahead, so the one regexp carries the whole rule). No flag: the regexp is shared and a `g` or `y` flag would make `.test` stateful.
const PACK_ID = '(?:[a-z0-9][a-z0-9-]{1,62}/)?[a-z0-9][a-z0-9-]{1,62}';
export const PACK_KIND_MAX = 64;
export const PACK_KIND_PATTERN = new RegExp(
  `^(?=.{1,${PACK_KIND_MAX}}$)pack:(${PACK_ID})/([a-z][a-z0-9-]{0,39})$`,
);
export type PackKindId = `pack:${string}/${string}`;
export const isPackKind = (v: unknown): v is PackKindId =>
  typeof v === 'string' && PACK_KIND_PATTERN.test(v);

/**
 * `pack:<pack id>/<name>`, or null when the two do not make a valid kind id (over 64 characters, a bad name, a bad pack id). The id must
 * split back into the same two parts: a name with a slash would be read as the end of a longer pack id.
 */
export function packKindId(packId: string, name: string): PackKindId | null {
  const id = `pack:${packId}/${name}`;
  const parts = parsePackKind(id);
  return parts?.packId === packId && parts.name === name ? (id as PackKindId) : null;
}

/** The two parts of a pack kind id, or null when it is not one. */
export function parsePackKind(kind: unknown): { packId: string; name: string } | null {
  const m = typeof kind === 'string' ? PACK_KIND_PATTERN.exec(kind) : null;
  return m ? { packId: m[1] as string, name: m[2] as string } : null;
}

/** Any picture kind a record or a function may be asked about. */
export type Kind = BuiltinKind | PackKindId;

const BY_ID: ReadonlyMap<string, BuiltinRow> = new Map(KIND_ROWS.map((r) => [r.id, r]));

/**
 * The row of a kind. A built-in kind always has one (typed); a pack kind, or any other word, has none: the caller decides what that
 * means (the server answers null; the later plugin build looks the pack up).
 */
export function kindRow<K extends BuiltinKind>(kind: K): KindRowOf<K>;
export function kindRow(kind: string): BuiltinRow | null;
export function kindRow(kind: string): BuiltinRow | null {
  return BY_ID.get(kind) ?? null;
}

/** A table keyed by every built-in kind, made from one field of its row: the way a derived `Record<BuiltinKind, T>` is built. */
export function byKind<T>(field: (row: BuiltinRow) => T): Readonly<Record<BuiltinKind, T>> {
  return Object.fromEntries(KIND_ROWS.map((r) => [r.id, field(r)])) as Record<BuiltinKind, T>;
}

/**
 * What a built-in `KindRow` gives, for the kind of an installed diagram pack (CP phase 3, ADR-0134 items 1 and 2). Pure: it is made
 * from the compiled pack and its id, and holds nothing of the payload.
 */
export interface PackKindRow {
  readonly id: PackKindId;
  readonly source: 'pack';
  /** The method pack's id (`pack:<packId>/<name>`). */
  readonly packId: string;
  readonly family: KindFamily;
  /** The one provider whose payload the pack reads. */
  readonly providers: readonly [ChartProviderId];
  /** `density`, then the pack's declared option names in declaration order: what the export dialog offers. */
  readonly options: readonly string[];
  /** The pack's declared options with their values and defaults (the dialog's choices). */
  readonly optionDecls: Readonly<Record<string, DiagramOption>>;
  /** The word in the file name: `seshatlas-pack-<name>-<as_of>-<6 hex>.svg`. */
  readonly filePrefix: string;
  /** The print kind: the kind id itself (a pack has no word of its own; the web picks the page by `tab`). */
  readonly printWord: PackKindId;
  /** True when the pack declares `reads_place` (the place gate applies). */
  readonly readsPlace: boolean;
  /** The chart tab of the pack's provider. */
  readonly tab: ChartProviderId;
}

/** The row of a pack's kind, or null when `pack:<packId>/<pack.kind>` is not a valid kind id (at most 64 characters in all). */
export function packKindRow(
  packId: string,
  pack: Pick<DiagramPack, 'kind' | 'family' | 'provider' | 'options' | 'readsPlace'>,
): PackKindRow | null {
  const id = packKindId(packId, pack.kind);
  if (id === null) return null;
  return {
    id,
    source: 'pack',
    packId,
    family: pack.family,
    providers: [pack.provider],
    options: ['density', ...Object.keys(pack.options)],
    optionDecls: pack.options,
    filePrefix: `pack-${pack.kind}`,
    printWord: id,
    readsPlace: pack.readsPlace,
    tab: pack.provider,
  };
}

/** Looks up an installed pack's row for a pack kind id; the server and the web build one from the packs they hold. */
export type PackKindResolver = (kind: PackKindId) => PackKindRow | null;

/** The row of any kind: a built-in one, or (with a resolver) an installed pack's. Null for a word that is neither. */
export function resolveKind(
  kind: string,
  packs?: PackKindResolver,
): BuiltinRow | PackKindRow | null {
  return kindRow(kind) ?? (packs && isPackKind(kind) ? packs(kind) : null);
}
