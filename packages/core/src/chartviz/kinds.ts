// The registry of picture kinds (MM.D Wave 0, ADR-0132): ONE table of the pictures a chart can be saved or printed as, from which
// the closed lists are derived: the `ExportKind` union and the header names of the export strings, `CHART_EXPORT_KINDS` and the
// option keys, `CHART_TERM_KINDS`, the stored `ChartRef.view`, the server's style family, file name word and payloads, and the
// web's tab lists, labels and print addresses. A built-in kind is one row below. What a row cannot hold (the scene builder, the
// strings tables, the `SPACES` of terms, the `chartScene` case, the goldens, the dialog's own lines) stays hand-written.
//
// A kind id is `BuiltinKind | PackKindId`. A pack kind (`pack:<pack id>/<name>`) belongs to a later build: no row exists for one
// yet, so every lookup answers null for it, and the request schema of the export route still names built-in kinds only. The
// shape is fixed now because a stored `ChartRef` may already carry such an id (domain/export.ts).
//
// No imports at run time: this file is read by the schema layer, the server and the web alike.
import type { ChartProviderId } from '../api/views/context.js';

/** The style families a picture is drawn in (server `STYLE_FAMILIES`, SPEC 12.9 `chart_styles`). */
export type KindFamily = 'western' | 'ziwei' | 'bazi' | 'vedic' | 'cycles';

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
    options: ['density'],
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
    options: ['density'],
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
