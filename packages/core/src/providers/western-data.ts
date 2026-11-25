// Method-pack data of the `western-astrology` adapter (ADR-0051): `aspects.yaml`, `orbs.yaml`, `bodies.yaml`. The aspect
// list, the orb presets and the set of bodies the chart shows are data, so a person can swap them (ADR-0045); house
// systems and zodiac types are library features and stay code. `westernDataProblems` is the loader's hostile-input
// check (ADR-0042 L3/L4 style: reserved keys, size caps, numeric ranges); `parseWesternData` is what the provider reads.
// The extra natal blocks (MM.4b: `lots.yaml`, `patterns.yaml`, `fixed-stars.yaml`) are separate tables beside these three sections: `WesternData` and its hash
// do not change, a block's table is read only while its option is on (`parseWesternBlocks`), and the loader's check covers all of them.
// The timing tables (MM.4a: `rulerships.yaml`, `year-lengths.yaml`) are the same: separate from `WesternData`, read by `parseWesternTiming`
// for the on-demand `western-timing` view only, and never part of the Western cache key or of the hash of the old data.
import { type DataProblem, hasForbiddenKey, isObj } from '../methods/iching-data.js';
import { ChartError } from './chart.js';
import { ZODIAC_SIGNS, type ZodiacSign } from './moon.js';
import {
  DEFAULT_WESTERN_DATA,
  DEFAULT_WESTERN_LOTS,
  DEFAULT_WESTERN_PARALLELS,
  DEFAULT_WESTERN_PATTERNS,
  DEFAULT_WESTERN_STARS,
  DEFAULT_WESTERN_TIMING,
} from './western-defaults.js';

/** Bodies and angles the ephemeris code can place. A pack may rename, reorder or hide them, not add new ones. */
export const WESTERN_PLANET_IDS = [
  'sun',
  'moon',
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
] as const;
export const WESTERN_ANGLE_IDS = ['asc', 'mc', 'dsc', 'ic', 'vertex'] as const;
export const WESTERN_POINT_IDS = [
  ...WESTERN_PLANET_IDS,
  'north_node',
  'south_node',
  'lilith',
  'chiron',
  'ceres',
  'pallas',
  'juno',
  'vesta',
  ...WESTERN_ANGLE_IDS,
] as const;
export type WesternPointId = (typeof WESTERN_POINT_IDS)[number];
const GROUPS = ['planet', 'point', 'asteroid', 'angle'] as const;
export type BodyGroup = (typeof GROUPS)[number];

/** Locale -> name. */
export type Names = Readonly<Record<string, string>>;

export interface AspectDef {
  id: string;
  /** Separation in degrees, 0 to 180. */
  angle: number;
  kind: 'major' | 'minor';
  names: Names;
}

export type OrbPreset =
  | {
      id: string;
      names: Names;
      default: boolean;
      by: 'aspect';
      /** Aspect id -> orb in degrees; only these aspects are used. */
      orbs: Readonly<Record<string, number>>;
    }
  | {
      id: string;
      names: Names;
      default: boolean;
      by: 'body';
      /** Aspect ids used. */
      aspects: readonly string[];
      /** Body id -> full orb in degrees (`default` for the others); the limit of a pair is half of each, added (moieties). */
      body_orbs: Readonly<Record<string, number>>;
    };

export interface BodyDef {
  id: WesternPointId;
  group: BodyGroup;
  default: boolean;
  /** Takes part in aspects (default true). */
  aspects: boolean;
  names: Names;
}

export interface WesternData {
  aspects: readonly AspectDef[];
  presets: readonly OrbPreset[];
  bodies: readonly BodyDef[];
}

const MAX_ROWS = 64;
const MAX_NAME = 200;
const MAX_ORB = 30;
const ID = /^[a-z][a-z0-9_-]{0,31}$/;
/** A name is one plain line: no control or format characters (no line break, no bidi override), and no `|` (a table cell). */
const PLAIN = /^[^\p{C}\p{Zl}\p{Zp}|]+$/u;
const LOCALE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/;
const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
const orb = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_ORB;

function names(v: unknown): Names | null {
  if (!isObj(v)) return null;
  const e = Object.entries(v);
  if (e.length === 0 || e.length > 20) return null;
  for (const [k, x] of e)
    if (
      !LOCALE.test(k) ||
      typeof x !== 'string' ||
      x.length === 0 ||
      x.length > MAX_NAME ||
      !PLAIN.test(x)
    )
      return null;
  return Object.fromEntries(e) as Names;
}

type Read<T> = { rows: T[]; problems: DataProblem[] };

function section(files: Readonly<Record<string, unknown>>, key: string): Read<[string, unknown]> {
  const out: Read<[string, unknown]> = { rows: [], problems: [] };
  for (const file of Object.keys(files).sort()) {
    const doc = files[file];
    if (!isObj(doc) || doc[key] === undefined) continue;
    const list = doc[key];
    if (!Array.isArray(list)) out.problems.push({ file, message: `\`${key}\` must be a list.` });
    else if (list.length > MAX_ROWS)
      out.problems.push({ file, message: `\`${key}\` has more than ${MAX_ROWS} rows.` });
    else for (const row of list) out.rows.push([file, row]);
  }
  return out;
}

/**
 * Reads and checks the data files of a `western-astrology` pack (`LoadedMethod.data`, keyed by file). A section a pack
 * does not give (aspects, orb presets, bodies) takes the built-in default, so a pack may replace just one.
 */
export function readWesternData(files: Readonly<Record<string, unknown>>): {
  data: WesternData;
  problems: DataProblem[];
} {
  const problems: DataProblem[] = [];
  for (const file of Object.keys(files).sort())
    if (hasForbiddenKey(files[file]))
      problems.push({
        file,
        message: 'The data uses a reserved key (__proto__, constructor or prototype).',
      });
  if (problems.length) return { data: DEFAULT_WESTERN_DATA, problems };

  const bad = (file: string, what: string) =>
    problems.push({
      file,
      message: `A ${what} row is not valid (see the data format in ADR-0051).`,
    });

  const aspects: AspectDef[] = [];
  const a = section(files, 'aspects');
  problems.push(...a.problems);
  for (const [file, r] of a.rows) {
    const row = isObj(r) ? r : {};
    const n = names(row.names);
    if (
      !isId(row.id) ||
      typeof row.angle !== 'number' ||
      !Number.isFinite(row.angle) ||
      row.angle < 0 ||
      row.angle > 180 ||
      (row.kind !== 'major' && row.kind !== 'minor') ||
      !n
    )
      bad(file, 'aspect');
    else if (aspects.some((x) => x.id === row.id || x.angle === row.angle))
      problems.push({ file, message: 'Two aspect rows share an id or an angle.' });
    else aspects.push({ id: row.id, angle: row.angle, kind: row.kind, names: n });
  }
  const aspectList: readonly AspectDef[] = a.rows.length ? aspects : DEFAULT_WESTERN_DATA.aspects;
  const aspectIds = new Set(aspectList.map((x) => x.id));

  const bodies: BodyDef[] = [];
  const b = section(files, 'bodies');
  problems.push(...b.problems);
  for (const [file, r] of b.rows) {
    const row = isObj(r) ? r : {};
    const n = names(row.names);
    const id = row.id as WesternPointId;
    if (
      !(WESTERN_POINT_IDS as readonly unknown[]).includes(id) ||
      !(GROUPS as readonly unknown[]).includes(row.group) ||
      typeof row.default !== 'boolean' ||
      (row.aspects !== undefined && typeof row.aspects !== 'boolean') ||
      !n
    )
      bad(file, 'body');
    else if (bodies.some((x) => x.id === id))
      problems.push({ file, message: 'Two body rows share an id.' });
    else
      bodies.push({
        id,
        group: row.group as BodyGroup,
        default: row.default,
        aspects: row.aspects !== false,
        names: n,
      });
  }

  const presets: OrbPreset[] = [];
  const p = section(files, 'presets');
  problems.push(...p.problems);
  for (const [file, r] of p.rows) {
    const row = isObj(r) ? r : {};
    const n = names(row.names);
    const base = { id: row.id as string, names: n as Names, default: row.default === true };
    const isDefaultOk = row.default === undefined || typeof row.default === 'boolean';
    if (!isId(row.id) || !n || !isDefaultOk) bad(file, 'orb preset');
    else if (presets.some((x) => x.id === row.id))
      problems.push({ file, message: 'Two orb presets share an id.' });
    else if (row.by === 'aspect' && isObj(row.orbs)) {
      const o = Object.entries(row.orbs);
      if (o.length === 0 || o.length > MAX_ROWS || !o.every(([k, v]) => aspectIds.has(k) && orb(v)))
        problems.push({
          file,
          message: `An orb preset needs orbs of 0 to ${MAX_ORB} degrees for aspects the data defines.`,
        });
      else
        presets.push({
          ...base,
          by: 'aspect',
          orbs: Object.fromEntries(o) as Record<string, number>,
        });
    } else if (row.by === 'body' && isObj(row.body_orbs) && Array.isArray(row.aspects)) {
      const o = Object.entries(row.body_orbs);
      const list = row.aspects;
      if (
        list.length === 0 ||
        list.length > MAX_ROWS ||
        !list.every((k) => typeof k === 'string' && aspectIds.has(k)) ||
        o.length === 0 ||
        o.length > MAX_ROWS ||
        !o.every(
          ([k, v]) =>
            (k === 'default' || (WESTERN_POINT_IDS as readonly string[]).includes(k)) && orb(v),
        )
      )
        problems.push({
          file,
          message: `A body-orb preset needs aspects the data defines and body orbs of 0 to ${MAX_ORB} degrees.`,
        });
      else
        presets.push({
          ...base,
          by: 'body',
          aspects: list as string[],
          body_orbs: Object.fromEntries(o) as Record<string, number>,
        });
    } else bad(file, 'orb preset');
  }
  if (presets.filter((x) => x.default).length > 1)
    problems.push({
      file: p.rows[0]?.[0] ?? '',
      message: 'More than one orb preset is the default.',
    });

  if (problems.length) return { data: DEFAULT_WESTERN_DATA, problems };
  return {
    data: {
      aspects: a.rows.length ? aspects : DEFAULT_WESTERN_DATA.aspects,
      presets: p.rows.length ? presets : DEFAULT_WESTERN_DATA.presets,
      bodies: b.rows.length ? bodies : DEFAULT_WESTERN_DATA.bodies,
    },
    problems,
  };
}

/** The loader's check: one line per kind of problem per file (a hostile table must not become 100 000 issues). Covers the three old sections, the table of every extra block and the two timing tables. */
export function westernDataProblems(files: Readonly<Record<string, unknown>>): DataProblem[] {
  const seen = new Set<string>();
  const { data, problems } = readWesternData(files);
  // A reserved key refuses the pack before any table is read; otherwise every block's table is checked, on or off.
  const blocks = Object.keys(files).some((f) => hasForbiddenKey(files[f]))
    ? []
    : [
        ...BLOCKS.flatMap((name) => readBlock(files, data, name).problems),
        ...readTiming(files, data).problems,
      ];
  return [...problems, ...blocks].filter(
    (p) => !seen.has(`${p.file}\0${p.message}`) && seen.add(`${p.file}\0${p.message}`),
  );
}

const parsed = new WeakMap<object, WesternData>();

/** The data the provider reads: the built-in default when `files` is missing, a typed error when it is not valid. */
export function parseWesternData(files?: Readonly<Record<string, unknown>> | null): WesternData {
  if (!files) return DEFAULT_WESTERN_DATA;
  const hit = parsed.get(files);
  if (hit) return hit;
  const { data, problems } = readWesternData(files);
  if (problems.length)
    throw new ChartError('CHART_DATA_INVALID', 'The western-astrology pack data is not valid.');
  parsed.set(files, data);
  return data;
}

// ---- the extra natal blocks (SPEC 12.4 and 12.8, MM.4b) ----

/** The day-or-night rules the code can decide; a pack declares them (names, a source note) and cannot add one. */
export const SECT_RULE_IDS = ['sun-house', 'sun-horizon'] as const;
export type SectRuleId = (typeof SECT_RULE_IDS)[number];
/** The four blocks, in the order they appear in the payload and in the cache key (a block added later goes last, so the old keys do not move). */
export const BLOCKS = ['lots', 'patterns', 'parallels', 'fixed_stars'] as const;
export type BlockName = (typeof BLOCKS)[number];

export interface SectRule {
  id: SectRuleId;
  names: Names;
  source: string;
}
/** A lot: `longitude = plus + add - subtract` (arcs in the order of the signs, mod 360); by night `add` and `subtract` swap when `reverse_at_night`. An operand is a body or angle id of bodies.yaml, or a lot listed earlier. */
export interface LotRow {
  id: string;
  names: Names;
  plus: string;
  add: string;
  subtract: string;
  reverse_at_night: boolean;
  source: string;
}
export interface LotSet {
  id: string;
  names: Names;
  default: boolean;
  lots: readonly string[];
  source: string;
}
export interface LotsData {
  /** The pack's note for the file that holds the lots. */
  source: string;
  sect: { default: SectRuleId; source: string; rules: readonly SectRule[] };
  lots: readonly LotRow[];
  lot_sets: readonly LotSet[];
}

export interface PatternRow {
  id: string;
  names: Names;
  /** Interchangeable member slots (3 to 5), named by the pack. */
  nodes: readonly string[];
  /** The aspect between two slots, as `[slot, slot, aspect id]`. */
  edges: readonly (readonly [string, string, string])[];
  /** Smaller patterns (fewer nodes) that lie wholly inside this one are hidden. */
  suppresses: readonly string[];
  source: string;
}
export interface ClusterRow {
  id: string;
  names: Names;
  by: 'sign';
  min_bodies: number;
  source: string;
}
export interface PatternsData {
  source: string;
  patterns: readonly PatternRow[];
  clusters: readonly ClusterRow[];
  /** Whether the Ascendant, the Midheaven and the Vertex may be members. */
  include_angles: boolean;
}
export interface ParallelsData {
  source: string;
  /** Degrees, inclusive, rounded to 0.01 like the aspect orbs. */
  orb: number;
  bodies: readonly string[];
  out_of_bounds: { boundary: 'mean-obliquity'; exclude: readonly string[] };
}
/** A fixed star: `lib` is the name string handed to the Swiss star file (`Name,nomenclature`); `v` is the file's V magnitude; `class` is the pack author's magnitude class (1 to 9). */
export interface StarRow {
  id: string;
  lib: string;
  v: number;
  class: number;
  names: Names;
}
/** The orb of the conjunction, in degrees, for each magnitude class (`"1"`, `"2"`, ...). The row marked `default` (else the first) is the one used. */
export interface StarOrbRow {
  id: string;
  names: Names;
  default: boolean;
  orbs: Readonly<Record<string, number>>;
  source: string;
}
export interface StarSet {
  id: string;
  names: Names;
  default: boolean;
  stars: readonly string[];
  source: string;
}
export interface StarsData {
  /** The pack's note for the file that holds the stars. */
  source: string;
  star_orbs: readonly StarOrbRow[];
  stars: readonly StarRow[];
  star_sets: readonly StarSet[];
}
export interface WesternBlocks {
  lots?: LotsData;
  patterns?: PatternsData;
  parallels?: ParallelsData;
  fixed_stars?: StarsData;
}
type BlockTable = {
  lots: LotsData;
  patterns: PatternsData;
  parallels: ParallelsData;
  fixed_stars: StarsData;
};

const MAX_SOURCE = 600;
const MAX_NODES = 5;
const NO_CONTROL = /^[^\p{C}\p{Zl}\p{Zp}]*$/u;
/** A note: one line of at most 600 characters, no control character; missing is empty. Null = not valid. */
const note = (v: unknown): string | null =>
  v === undefined
    ? ''
    : typeof v === 'string' && v.length <= MAX_SOURCE && NO_CONTROL.test(v)
      ? v
      : null;
const idList = (v: unknown, max: number): string[] | null =>
  Array.isArray(v) && v.length <= max && v.every(isId) ? (v as string[]) : null;

type BlockRead<T> = { table: T; problems: DataProblem[] };

/** The top-level `key` of the files that hold it, in file order; a key given by two files is one problem. */
function single(
  files: Readonly<Record<string, unknown>>,
  key: string,
  problems: DataProblem[],
): [string, unknown] | null {
  const hits = Object.keys(files)
    .sort()
    .flatMap((f) => {
      const doc = files[f];
      return isObj(doc) && doc[key] !== undefined ? [[f, doc[key]] as [string, unknown]] : [];
    });
  if (hits.length > 1)
    problems.push({
      file: hits[1]?.[0] ?? '',
      message: `\`${key}\` is given by more than one file.`,
    });
  return hits[0] ?? null;
}
/** The note of the first file that holds `key` (the table's own source line). */
function noteOf(files: Readonly<Record<string, unknown>>, key: string): string {
  for (const f of Object.keys(files).sort()) {
    const doc = files[f];
    if (isObj(doc) && doc[key] !== undefined) return note(doc.source) ?? '';
  }
  return '';
}

function readSect(v: unknown): LotsData['sect'] | null {
  if (
    !isObj(v) ||
    !Array.isArray(v.rules) ||
    v.rules.length === 0 ||
    v.rules.length > SECT_RULE_IDS.length
  )
    return null;
  const rules: SectRule[] = [];
  for (const r of v.rules) {
    const row = isObj(r) ? r : {};
    const n = names(row.names);
    const src = note(row.source);
    if (!(SECT_RULE_IDS as readonly unknown[]).includes(row.id) || !n || src === null) return null;
    if (rules.some((x) => x.id === row.id)) return null;
    rules.push({ id: row.id as SectRuleId, names: n, source: src });
  }
  const src = note(v.source);
  if (src === null || !rules.some((x) => x.id === v.default)) return null;
  return { default: v.default as SectRuleId, source: src, rules };
}

function readLots(
  files: Readonly<Record<string, unknown>>,
  data: WesternData,
): BlockRead<LotsData> {
  const def = DEFAULT_WESTERN_LOTS;
  const problems: DataProblem[] = [];
  const bad = (file: string, what: string) =>
    problems.push({
      file,
      message: `A ${what} is not valid (see the data format in docs/CHART-DATA-PACKS.md).`,
    });
  const bodyIds = new Set<string>(data.bodies.map((b) => b.id));

  const sectHit = single(files, 'sect', problems);
  let sect = def.sect;
  if (sectHit) {
    const s = readSect(sectHit[1]);
    if (s) sect = s;
    else bad(sectHit[0], 'sect table');
  }

  const lots: LotRow[] = [];
  const l = section(files, 'lots');
  problems.push(...l.problems);
  for (const [file, r] of l.rows) {
    const row = isObj(r) ? r : {};
    const n = names(row.names);
    const src = note(row.source);
    if (!isId(row.id) || !n || src === null || typeof row.reverse_at_night !== 'boolean')
      bad(file, 'lot row');
    else if (bodyIds.has(row.id) || lots.some((x) => x.id === row.id))
      problems.push({ file, message: 'Two lot rows share an id, or a lot has the id of a body.' });
    else if (
      ![row.plus, row.add, row.subtract].every(
        (op) => isId(op) && (bodyIds.has(op) || lots.some((x) => x.id === op)),
      )
    )
      problems.push({
        file,
        message: 'A lot operand is not a body of the pack or a lot listed earlier.',
      });
    else
      lots.push({
        id: row.id,
        names: n,
        plus: row.plus as string,
        add: row.add as string,
        subtract: row.subtract as string,
        reverse_at_night: row.reverse_at_night,
        source: src,
      });
  }
  const lotList: readonly LotRow[] = l.rows.length ? lots : def.lots;
  const lotIds = new Set(lotList.map((x) => x.id));

  const sets: LotSet[] = [];
  const s = section(files, 'lot_sets');
  problems.push(...s.problems);
  for (const [file, r] of s.rows) {
    const row = isObj(r) ? r : {};
    const n = names(row.names);
    const src = note(row.source);
    const list = idList(row.lots, MAX_ROWS);
    if (
      !isId(row.id) ||
      !n ||
      src === null ||
      !list ||
      list.length === 0 ||
      (row.default !== undefined && typeof row.default !== 'boolean')
    )
      bad(file, 'lot set row');
    else if (sets.some((x) => x.id === row.id))
      problems.push({ file, message: 'Two lot sets share an id.' });
    else
      sets.push({ id: row.id, names: n, default: row.default === true, lots: list, source: src });
  }
  const setList: readonly LotSet[] = s.rows.length ? sets : def.lot_sets;
  // The cross-checks wait for the rows: a row that was refused would otherwise be reported again as a name nobody holds.
  if (!problems.length) {
    if (setList.some((x) => !x.lots.every((id) => lotIds.has(id))))
      problems.push({
        file: s.rows[0]?.[0] ?? l.rows[0]?.[0] ?? '',
        message: 'A lot set names a lot the pack does not hold.',
      });
    if (setList.filter((x) => x.default).length > 1)
      problems.push({
        file: s.rows[0]?.[0] ?? '',
        message: 'More than one lot set is the default.',
      });
  }

  if (problems.length) return { table: def, problems };
  return {
    table: {
      source: l.rows.length ? noteOf(files, 'lots') : def.source,
      sect,
      lots: lotList,
      lot_sets: setList,
    },
    problems,
  };
}

function readPatterns(
  files: Readonly<Record<string, unknown>>,
  data: WesternData,
): BlockRead<PatternsData> {
  const def = DEFAULT_WESTERN_PATTERNS;
  const problems: DataProblem[] = [];
  const bad = (file: string, what: string) =>
    problems.push({
      file,
      message: `A ${what} is not valid (see the data format in docs/CHART-DATA-PACKS.md).`,
    });
  const aspectIds = new Set<string>(data.aspects.map((a) => a.id));

  const patterns: PatternRow[] = [];
  const p = section(files, 'patterns');
  problems.push(...p.problems);
  for (const [file, r] of p.rows) {
    const row = isObj(r) ? r : {};
    const n = names(row.names);
    const src = note(row.source);
    const nodes = idList(row.nodes, MAX_NODES);
    const suppresses = row.suppresses === undefined ? [] : idList(row.suppresses, MAX_ROWS);
    const edges =
      Array.isArray(row.edges) && row.edges.length <= (MAX_NODES * (MAX_NODES - 1)) / 2
        ? row.edges
        : null;
    if (
      !isId(row.id) ||
      !n ||
      src === null ||
      !nodes ||
      nodes.length < 3 ||
      new Set(nodes).size !== nodes.length ||
      !suppresses ||
      !edges ||
      !edges.every(
        (e) => Array.isArray(e) && e.length === 3 && e.every((x) => typeof x === 'string'),
      )
    ) {
      bad(file, 'pattern row');
      continue;
    }
    const es = edges as [string, string, string][];
    const pairs = new Set(es.map(([a, b]) => [a, b].sort().join('\0')));
    if (
      es.some(
        ([a, b, asp]) => a === b || !nodes.includes(a) || !nodes.includes(b) || !aspectIds.has(asp),
      ) ||
      pairs.size !== es.length ||
      !nodes.every((x) => es.some(([a, b]) => a === x || b === x))
    )
      problems.push({
        file,
        message:
          'A pattern edge joins two of its own members by an aspect the pack holds, once, and every member has one.',
      });
    else if (patterns.some((x) => x.id === row.id))
      problems.push({ file, message: 'Two patterns share an id.' });
    else patterns.push({ id: row.id, names: n, nodes, edges: es, suppresses, source: src });
  }
  const clusters: ClusterRow[] = [];
  const c = section(files, 'clusters');
  problems.push(...c.problems);
  for (const [file, r] of c.rows) {
    const row = isObj(r) ? r : {};
    const n = names(row.names);
    const src = note(row.source);
    if (
      !isId(row.id) ||
      !n ||
      src === null ||
      row.by !== 'sign' ||
      !Number.isInteger(row.min_bodies) ||
      (row.min_bodies as number) < 2 ||
      (row.min_bodies as number) > 20
    )
      bad(file, 'cluster row');
    else
      clusters.push({
        id: row.id,
        names: n,
        by: 'sign',
        min_bodies: row.min_bodies as number,
        source: src,
      });
  }
  const patternList: readonly PatternRow[] = p.rows.length ? patterns : def.patterns;
  const clusterList: readonly ClusterRow[] = c.rows.length ? clusters : def.clusters;
  const ids = [...patternList, ...clusterList].map((x) => x.id);
  // As for the lots, the cross-checks wait for the rows.
  if (!problems.length) {
    if (new Set(ids).size !== ids.length)
      problems.push({
        file: p.rows[0]?.[0] ?? c.rows[0]?.[0] ?? '',
        message: 'A pattern or cluster id is used twice.',
      });
    for (const row of patternList)
      for (const id of row.suppresses) {
        const inner = patternList.find((x) => x.id === id);
        // A smaller pattern only: this also rules out a circle of patterns that hide each other.
        if (!inner || inner.nodes.length >= row.nodes.length)
          problems.push({
            file: p.rows[0]?.[0] ?? '',
            message: 'A pattern hides only a smaller pattern of the pack (fewer members).',
          });
      }
  }

  const angles = single(files, 'include_angles', problems);
  if (angles && typeof angles[1] !== 'boolean') bad(angles[0], '`include_angles` value');

  if (problems.length) return { table: def, problems };
  return {
    table: {
      source: p.rows.length ? noteOf(files, 'patterns') : def.source,
      patterns: patternList,
      clusters: clusterList,
      include_angles: angles ? (angles[1] as boolean) : def.include_angles,
    },
    problems,
  };
}

function readParallels(
  files: Readonly<Record<string, unknown>>,
  data: WesternData,
): BlockRead<ParallelsData> {
  const def = DEFAULT_WESTERN_PARALLELS;
  const problems: DataProblem[] = [];
  const hit = single(files, 'parallels', problems);
  if (!hit) return { table: def, problems };
  const [file, v] = hit;
  const row = isObj(v) ? v : {};
  const src = note(row.source);
  const bodies = idList(row.bodies, MAX_ROWS);
  const oob =
    row.out_of_bounds === undefined
      ? { boundary: 'mean-obliquity', exclude: [] }
      : row.out_of_bounds;
  const exclude = isObj(oob) ? idList(oob.exclude ?? [], MAX_ROWS) : null;
  const known = (id: string) => data.bodies.some((b) => b.id === id);
  if (
    src === null ||
    !orb(row.orb) ||
    !bodies ||
    bodies.length === 0 ||
    new Set(bodies).size !== bodies.length ||
    !isObj(oob) ||
    oob.boundary !== 'mean-obliquity' ||
    !exclude
  )
    problems.push({
      file,
      message:
        'A `parallels` table is not valid (see the data format in docs/CHART-DATA-PACKS.md).',
    });
  else if (
    !bodies.every((id) => data.bodies.some((b) => b.id === id && b.group !== 'angle')) ||
    !exclude.every(known)
  )
    problems.push({
      file,
      message: '`parallels` names a body that bodies.yaml lacks, or an angle.',
    });
  if (problems.length) return { table: def, problems };
  return {
    table: {
      source: src ?? '',
      orb: row.orb as number,
      bodies: bodies ?? [],
      out_of_bounds: { boundary: 'mean-obliquity', exclude: exclude ?? [] },
    },
    problems,
  };
}

/** `Name,nomenclature` for the Swiss star file: a letter, up to 31 letters, digits or spaces, a comma, then 2 to 8 letters or digits (SPEC 12.8). It reaches a native library. */
const STAR_LIB = /^[A-Za-z][A-Za-z0-9 ]{0,31},[A-Za-z0-9]{2,8}$/;
const MAX_STARS = 64;
const MAX_CLASS = 9;
const CLASS_KEY = /^[1-9]$/;

function readStars(
  files: Readonly<Record<string, unknown>>,
  _data: WesternData,
): BlockRead<StarsData> {
  const def = DEFAULT_WESTERN_STARS;
  const problems: DataProblem[] = [];
  const bad = (file: string, what: string) =>
    problems.push({
      file,
      message: `A ${what} is not valid (see the data format in docs/CHART-DATA-PACKS.md).`,
    });

  const stars: StarRow[] = [];
  const st = section(files, 'stars');
  problems.push(...st.problems);
  for (const [file, r] of st.rows) {
    const row = isObj(r) ? r : {};
    const n = names(row.names);
    if (
      !isId(row.id) ||
      !n ||
      typeof row.lib !== 'string' ||
      !STAR_LIB.test(row.lib) ||
      typeof row.v !== 'number' ||
      !Number.isFinite(row.v) ||
      row.v < -5 ||
      row.v > 25 ||
      !Number.isInteger(row.class) ||
      (row.class as number) < 1 ||
      (row.class as number) > MAX_CLASS
    )
      bad(file, 'star row');
    else if (stars.some((x) => x.id === row.id || x.lib === row.lib))
      problems.push({ file, message: 'Two star rows share an id or a library name.' });
    else stars.push({ id: row.id, lib: row.lib, v: row.v, class: row.class as number, names: n });
  }
  if (stars.length > MAX_STARS)
    problems.push({
      file: st.rows[0]?.[0] ?? '',
      message: `The star rows are more than ${MAX_STARS} in all.`,
    });

  const orbRows: StarOrbRow[] = [];
  const so = section(files, 'star_orbs');
  problems.push(...so.problems);
  for (const [file, r] of so.rows) {
    const row = isObj(r) ? r : {};
    const n = names(row.names);
    const src = note(row.source);
    const o = isObj(row.orbs) ? Object.entries(row.orbs) : null;
    if (
      !isId(row.id) ||
      !n ||
      src === null ||
      (row.default !== undefined && typeof row.default !== 'boolean') ||
      !o ||
      o.length === 0 ||
      o.length > MAX_CLASS ||
      !o.every(([k, v]) => CLASS_KEY.test(k) && orb(v))
    )
      bad(file, 'star orb row');
    else if (orbRows.some((x) => x.id === row.id))
      problems.push({ file, message: 'Two star orb rows share an id.' });
    else
      orbRows.push({
        id: row.id,
        names: n,
        default: row.default === true,
        orbs: Object.fromEntries(o) as Record<string, number>,
        source: src,
      });
  }

  const sets: StarSet[] = [];
  const ss = section(files, 'star_sets');
  problems.push(...ss.problems);
  for (const [file, r] of ss.rows) {
    const row = isObj(r) ? r : {};
    const n = names(row.names);
    const src = note(row.source);
    const list = idList(row.stars, MAX_STARS);
    if (
      !isId(row.id) ||
      !n ||
      src === null ||
      !list ||
      list.length === 0 ||
      new Set(list).size !== list.length ||
      (row.default !== undefined && typeof row.default !== 'boolean')
    )
      bad(file, 'star set row');
    else if (sets.some((x) => x.id === row.id))
      problems.push({ file, message: 'Two star sets share an id.' });
    else
      sets.push({ id: row.id, names: n, default: row.default === true, stars: list, source: src });
  }

  const starList: readonly StarRow[] = st.rows.length ? stars : def.stars;
  const orbList: readonly StarOrbRow[] = so.rows.length ? orbRows : def.star_orbs;
  const setList: readonly StarSet[] = ss.rows.length ? sets : def.star_sets;
  // The cross-checks wait for the rows: a row that was refused would otherwise be reported again as a name nobody holds.
  if (!problems.length) {
    const first = st.rows[0]?.[0] ?? so.rows[0]?.[0] ?? ss.rows[0]?.[0] ?? '';
    const ids = new Set(starList.map((x) => x.id));
    if (setList.some((x) => !x.stars.every((id) => ids.has(id))))
      problems.push({
        file: ss.rows[0]?.[0] ?? first,
        message: 'A star set names a star the pack does not hold.',
      });
    if (setList.filter((x) => x.default).length > 1)
      problems.push({
        file: ss.rows[0]?.[0] ?? first,
        message: 'More than one star set is the default.',
      });
    if (orbList.filter((x) => x.default).length > 1)
      problems.push({
        file: so.rows[0]?.[0] ?? first,
        message: 'More than one star orb row is the default.',
      });
    // The class of a star must have an orb in every orb row, so no row can leave a star without one.
    if (orbList.some((x) => starList.some((s) => !Object.hasOwn(x.orbs, String(s.class)))))
      problems.push({
        file: so.rows[0]?.[0] ?? first,
        message: 'A star orb row gives no orb for the magnitude class of a star.',
      });
  }

  if (problems.length) return { table: def, problems };
  const own = ['stars', 'star_orbs', 'star_sets'].map((k) => noteOf(files, k)).find(Boolean);
  const any = st.rows.length || so.rows.length || ss.rows.length;
  return {
    table: {
      source: any ? (own ?? '') : def.source,
      star_orbs: orbList,
      stars: starList,
      star_sets: setList,
    },
    problems,
  };
}

const READERS = {
  lots: readLots,
  patterns: readPatterns,
  parallels: readParallels,
  fixed_stars: readStars,
} as const;

const blockMemo = new WeakMap<object, Map<BlockName, BlockRead<BlockTable[BlockName]>>>();
/** A block's table of a pack, read once per pack (the data of the old three sections decides the ids it may name). */
function readBlock<N extends BlockName>(
  files: Readonly<Record<string, unknown>>,
  data: WesternData,
  name: N,
): BlockRead<BlockTable[N]> {
  const byName = blockMemo.get(files) ?? new Map();
  blockMemo.set(files, byName);
  const hit = byName.get(name);
  if (hit) return hit as BlockRead<BlockTable[N]>;
  const read = (READERS[name] as (f: typeof files, d: WesternData) => BlockRead<BlockTable[N]>)(
    files,
    data,
  );
  byName.set(name, read);
  return read as BlockRead<BlockTable[N]>;
}

/**
 * The tables of the blocks that are ON (`on.lots === true`, ...), from the pack or the built-in data; a block that is off is not read,
 * so a bad table cannot fail a chart that does not use it. A table that is not valid throws `CHART_DATA_INVALID`.
 */
export function parseWesternBlocks(
  files: Readonly<Record<string, unknown>> | null | undefined,
  data: WesternData,
  on: { lots?: unknown; patterns?: unknown; parallels?: unknown; fixed_stars?: unknown },
): WesternBlocks {
  const out: WesternBlocks = {};
  for (const name of BLOCKS) {
    if (on[name] !== true) continue;
    const r = files ? readBlock(files, data, name) : null;
    if (r?.problems.length)
      throw new ChartError('CHART_DATA_INVALID', 'The western-astrology pack data is not valid.');
    (out as Record<string, unknown>)[name] = r ? r.table : DEFAULT_BLOCKS[name];
  }
  return out;
}
const DEFAULT_BLOCKS: BlockTable = {
  lots: DEFAULT_WESTERN_LOTS,
  patterns: DEFAULT_WESTERN_PATTERNS,
  parallels: DEFAULT_WESTERN_PARALLELS,
  fixed_stars: DEFAULT_WESTERN_STARS,
};

// ---- the Western timing tables (SPEC 12.8 and 12.11, MM.4a) ----

/** A rulership set: the body that rules each of the twelve signs. The value is a planet id of `bodies.yaml` (sun to pluto). */
export type RulershipSet = {
  id: string;
  default: boolean;
  names: Names;
  source: string;
  rulers: Record<ZodiacSign, string>;
};
/** A year length for secondary progressions and the Naibod arc: days of the ephemeris for one year of life. */
export type YearLength = {
  id: string;
  default: boolean;
  names: Names;
  days: number;
  source: string;
};
export type TimingData = { rulerships: RulershipSet[]; year_lengths: YearLength[] };

const MIN_YEAR_DAYS = 300;
const MAX_YEAR_DAYS = 400;
type TimingRead = { table: TimingData; problems: DataProblem[] };

function readTimingTables(files: Readonly<Record<string, unknown>>, data: WesternData): TimingRead {
  const def = DEFAULT_WESTERN_TIMING;
  const problems: DataProblem[] = [];
  const bad = (file: string, what: string) =>
    problems.push({
      file,
      message: `A ${what} is not valid (see the data format in docs/CHART-DATA-PACKS.md).`,
    });
  // A ruler is a planet the code can place AND a body of this pack (its name is shown from bodies.yaml).
  const bodyIds = new Set<string>(data.bodies.map((b) => b.id));
  const isRuler = (v: unknown): v is string =>
    typeof v === 'string' &&
    (WESTERN_PLANET_IDS as readonly string[]).includes(v) &&
    bodyIds.has(v);

  const sets: RulershipSet[] = [];
  const r = section(files, 'rulerships');
  problems.push(...r.problems);
  for (const [file, x] of r.rows) {
    const row = isObj(x) ? x : {};
    const n = names(row.names);
    const src = note(row.source);
    const rulers = isObj(row.rulers) ? row.rulers : null;
    if (
      !isId(row.id) ||
      !n ||
      src === null ||
      (row.default !== undefined && typeof row.default !== 'boolean') ||
      !rulers
    )
      bad(file, 'rulership set row');
    else if (
      Object.keys(rulers).length !== ZODIAC_SIGNS.length ||
      !ZODIAC_SIGNS.every((sign) => Object.hasOwn(rulers, sign) && isRuler(rulers[sign]))
    )
      problems.push({
        file,
        message:
          'A rulership set names a planet of the pack for each of the twelve signs, and no other key.',
      });
    else if (sets.some((y) => y.id === row.id))
      problems.push({ file, message: 'Two rulership sets share an id.' });
    else
      sets.push({
        id: row.id,
        default: row.default === true,
        names: n,
        source: src,
        rulers: Object.fromEntries(ZODIAC_SIGNS.map((sign) => [sign, rulers[sign]])) as Record<
          ZodiacSign,
          string
        >,
      });
  }
  if (sets.filter((y) => y.default).length > 1)
    problems.push({
      file: r.rows[0]?.[0] ?? '',
      message: 'More than one rulership set is the default.',
    });

  const lengths: YearLength[] = [];
  const l = section(files, 'year_lengths');
  problems.push(...l.problems);
  for (const [file, x] of l.rows) {
    const row = isObj(x) ? x : {};
    const n = names(row.names);
    const src = note(row.source);
    if (
      !isId(row.id) ||
      !n ||
      src === null ||
      (row.default !== undefined && typeof row.default !== 'boolean')
    )
      bad(file, 'year length row');
    else if (
      typeof row.days !== 'number' ||
      !Number.isFinite(row.days) ||
      row.days < MIN_YEAR_DAYS ||
      row.days > MAX_YEAR_DAYS
    )
      problems.push({
        file,
        message: `A year length is a number of days from ${MIN_YEAR_DAYS} to ${MAX_YEAR_DAYS}.`,
      });
    else if (lengths.some((y) => y.id === row.id))
      problems.push({ file, message: 'Two year length rows share an id.' });
    else
      lengths.push({
        id: row.id,
        default: row.default === true,
        names: n,
        days: row.days,
        source: src,
      });
  }
  if (lengths.filter((y) => y.default).length > 1)
    problems.push({
      file: l.rows[0]?.[0] ?? '',
      message: 'More than one year length row is the default.',
    });

  if (problems.length) return { table: def, problems };
  return {
    table: {
      rulerships: r.rows.length ? sets : def.rulerships,
      year_lengths: l.rows.length ? lengths : def.year_lengths,
    },
    problems,
  };
}

const timingMemo = new WeakMap<object, TimingRead>();
function readTiming(files: Readonly<Record<string, unknown>>, data: WesternData): TimingRead {
  const hit = timingMemo.get(files);
  if (hit) return hit;
  const read = readTimingTables(files, data);
  timingMemo.set(files, read);
  return read;
}

/**
 * The rulership sets and year lengths of the pack, or the built-in rows when `chartData` is missing or a pack gives neither file
 * (each table falls back on its own). Throws `CHART_DATA_INVALID` for a table that is not valid or a reserved key anywhere in the pack.
 * Pick the default row with `rows.find((r) => r.default) ?? rows[0]`, as the orb presets do.
 */
export function parseWesternTiming(
  chartData: Readonly<Record<string, unknown>> | null | undefined,
): TimingData {
  if (!chartData) return DEFAULT_WESTERN_TIMING;
  const { problems, table } = readTiming(chartData, parseWesternData(chartData));
  if (problems.length)
    throw new ChartError('CHART_DATA_INVALID', 'The western-astrology pack data is not valid.');
  return table;
}
