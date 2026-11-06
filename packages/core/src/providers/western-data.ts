// Method-pack data of the `western-astrology` adapter (ADR-0051): `aspects.yaml`, `orbs.yaml`, `bodies.yaml`. The aspect
// list, the orb presets and the set of bodies the chart shows are data, so a person can swap them (ADR-0045); house
// systems and zodiac types are library features and stay code. `westernDataProblems` is the loader's hostile-input
// check (ADR-0042 L3/L4 style: reserved keys, size caps, numeric ranges); `parseWesternData` is what the provider reads.
import { type DataProblem, hasForbiddenKey, isObj } from '../methods/iching-data.js';
import { ChartError } from './chart.js';
import { DEFAULT_WESTERN_DATA } from './western-defaults.js';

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

/** The loader's check: one line per kind of problem per file (a hostile table must not become 100 000 issues). */
export function westernDataProblems(files: Readonly<Record<string, unknown>>): DataProblem[] {
  const seen = new Set<string>();
  return readWesternData(files).problems.filter(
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
