// The Human Design facts of an entity's birth (SPEC §12.12, MM.6): the cell (gate, line, colour, tone, base) of thirteen
// bodies at the birth and at the design moment, the defined channels and centres, a type, an authority, a profile, a
// number of areas and a cross. Ids and numbers only: nothing says what a cell, a centre, a type or an authority means
// (P2). The cutting of a longitude is integer arithmetic here (192 bases a degree); the order of the gates, the gates of
// each centre, the channels and the ordered rules are the chart-data pack's (`chart-data-human-design.ts`, P4). The
// design moment is the instant at which the Sun stood 88 degrees of longitude behind its birth longitude, found by
// root finding over the ephemeris backend (the finder of the Western timing view). The lunar nodes are two of the
// thirteen bodies, so a backend that does not place them gives `EPHEMERIS_UNAVAILABLE`, never a chart without them.
import { epochMs } from '../time.js';
import { ChartError, requireBirth } from './chart.js';
import { pickSchool } from './chart-data.js';
import {
  type HdCentres,
  type HdChannels,
  type HdRuleTable,
  type HdSchool,
  type HdWheel,
  type HdWhen,
  type HumanDesignChartData,
  hasHumanDesignData,
  parseHumanDesignData,
} from './chart-data-human-design.js';
import {
  type BackendBody,
  type EphemerisBackend,
  getEphemerisBackend,
  julianDay,
} from './ephemeris.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import { WESTERN_SPAN_MS } from './western.js';
import { norm360 } from './western-kernel.js';
import { crossings } from './western-timing.js';

export const HUMAN_DESIGN = { id: 'human-design', version: '1' } as const;
/** The thirteen bodies, in the order of the payload's rows. */
export const HD_BODIES = [
  'sun',
  'earth',
  'moon',
  'north_node',
  'south_node',
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
] as const;
export type HdBody = (typeof HD_BODIES)[number];
export const HD_NODES = ['true', 'mean'] as const;
export type HdNode = (typeof HD_NODES)[number];
/** The planets that are one ephemeris call each (the Sun, the Moon and the node are called by name). */
const PLANETS = [
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
] as const satisfies readonly BackendBody[];

/** Bases on the wheel: 360 degrees at 192 a degree (64 gates of 1080 cells, a base is 1/192 degree). */
export const BASES = 69_120;
/** Half a wheel in bases: the Earth is the Sun's cell plus this, the South Node is the North Node's. */
export const HALF_WHEEL = 34_560;
const BASES_PER_GATE = 1080;
const DESIGN_ARC_DEGREES = 88;
const DAY = 86_400_000;

export type HdCell = {
  body: HdBody;
  gate: number;
  line: number;
  colour: number;
  tone: number;
  base: number;
};

/** Keys in the order of SPEC §12.12, then `approximate_time` (an addition: the flag a render needs, §12.4). */
export type HumanDesignPayload = {
  /** The design moment, RFC 3339 UTC to the millisecond. */
  design_instant: string;
  birth: HdCell[];
  design: HdCell[];
  /** The defined centres, in pack order. */
  centres: string[];
  /** The defined channels as `a-b`, in pack order. */
  channels: string[];
  type_id: string;
  authority_id: string;
  /** The line of the Sun's cell at birth over the line at the design moment: `n/m`. */
  profile: string;
  /** `definition-` and the number of areas. */
  definition_id: string;
  /** `angle_id` is null for a profile the pack's table lacks (never an error). `gates`: the Sun and the Earth at birth, then at the design moment. */
  cross: { angle_id: string | null; gates: [number, number, number, number] };
  /** The ephemeris backend and its library version, as Western records them. */
  library: { name: string; version: string };
  options: { node: HdNode; school: string };
  /** `pack` is `id@version` of the pack the data came from (null when the caller gave none). */
  pack: { pack: string | null; hash: string; school: string };
  /** `time_known: approximate`: computed, the hour-dependent parts may be wrong. */
  approximate_time: boolean;
};

// ---- the pack ----

const parsed = new WeakMap<object, HumanDesignChartData | null>();

/** The pack's data of a call: undefined without a pack of this adapter, null when it is invalid (parsed once per object). */
function load(files: ProviderOptions['chart_data']): HumanDesignChartData | null | undefined {
  if (!files || !hasHumanDesignData(files)) return undefined; // another adapter's data in a shared bag is not ours
  if (!parsed.has(files)) parsed.set(files, parseHumanDesignData(files).data);
  return parsed.get(files);
}

/** The pack of a call, or a typed refusal: with no library behind it, no pack means no tables. */
export function humanDesignData(files: ProviderOptions['chart_data']): HumanDesignChartData {
  const d = load(files);
  if (d === undefined)
    throw new ChartError(
      'CHART_DATA_INVALID',
      'The Human Design chart-data pack is not installed or not enabled.',
    );
  if (d === null)
    throw new ChartError('CHART_DATA_INVALID', 'The Human Design chart-data pack is not valid.');
  return d;
}

const own = <T>(o: Record<string, T>, k: string): T | undefined =>
  Object.hasOwn(o, k) ? o[k] : undefined;

export interface HumanDesignResolved {
  school: HdSchool;
  node: HdNode;
}

/** The options a call resolves to: `node` is `true` unless the person set `mean`; `school` must be a school of the pack. */
export function resolveHumanDesignOptions(
  data: HumanDesignChartData,
  opts: ProviderOptions,
): HumanDesignResolved {
  if (opts.node !== undefined && !(HD_NODES as readonly unknown[]).includes(opts.node))
    throw new ChartError('OPTION_INVALID', `node must be one of ${HD_NODES.join(', ')}.`);
  const school = pickSchool(data, opts.school);
  if (school === undefined)
    throw new ChartError('SCHOOL_UNKNOWN', 'The chart-data pack has no school with that id.');
  if (school === null)
    throw new ChartError('CHART_DATA_INVALID', 'The Human Design chart-data pack has no school.');
  return { school, node: opts.node ?? 'true' };
}

// ---- the cells (integer arithmetic) ----

/**
 * The index 0 to 69,119 of the base that holds a longitude: the longitude from the wheel's start, 192 bases a degree,
 * start-inclusive (a longitude on a boundary belongs to the later cell). Rounding to 69,120 is the first base.
 */
export function baseIndex(lon: number, start: number): number {
  const u = Math.floor(norm360(lon - start) * 192);
  return u >= BASES ? 0 : u;
}

/** The cell of base `u`: the gate from the wheel's order, then line, colour, tone and base by division (6, 6, 6, 5). */
export function cellOf(u: number, order: readonly number[]): Omit<HdCell, 'body'> {
  const gate = order[Math.floor(u / BASES_PER_GATE)];
  if (gate === undefined) throw new RangeError('A base index is outside the wheel.');
  let r = u % BASES_PER_GATE;
  const line = Math.floor(r / 180) + 1;
  r %= 180;
  const colour = Math.floor(r / 30) + 1;
  r %= 30;
  return { gate, line, colour, tone: Math.floor(r / 5) + 1, base: (r % 5) + 1 };
}

// ---- the sky ----

const unavailable = (body: string) =>
  new ChartError(
    'EPHEMERIS_UNAVAILABLE',
    `The ephemeris backend could not place ${body.replace('_', ' ')}; the chart needs the Swiss backend (the lunar nodes are two of its thirteen bodies).`,
  );

function longitude(backend: EphemerisBackend, body: BackendBody, ms: number) {
  const r = backend.body({ body, jd: julianDay(ms), ayanamsa: null });
  if (!r.ok) throw unavailable(body);
  return r;
}

/** The thirteen cells at an instant: the Earth and the South Node are the Sun's and the North Node's cells half a wheel on. */
function cellsAt(backend: EphemerisBackend, ms: number, node: HdNode, wheel: HdWheel): HdCell[] {
  const u = (b: BackendBody) => baseIndex(longitude(backend, b, ms).lon, wheel.start);
  const sun = u('sun');
  const north = u(node === 'mean' ? 'mean_node' : 'true_node');
  const bases = [
    sun,
    (sun + HALF_WHEEL) % BASES,
    u('moon'),
    north,
    (north + HALF_WHEEL) % BASES,
    ...PLANETS.map(u),
  ];
  return HD_BODIES.map((body, i) => ({ body, ...cellOf(bases[i] ?? 0, wheel.order) }));
}

const outOfRange = (what: string) =>
  new ChartError(
    'DATE_OUT_OF_RANGE',
    `${what} The Human Design chart is computed for the years 1000 to 3000 only.`,
  );

/**
 * The design moment, to the whole millisecond: the one instant in the 100 days before the birth at which the Sun's
 * longitude equals its birth longitude minus 88 degrees. The Sun never turns, so there is exactly one; it stands 86.6
 * to 92.0 days before the birth. The scan starts no earlier than the first instant of the supported years, so the
 * backend is never asked about a year before 1000: no crossing in such a clamped window is a design moment before
 * the supported years.
 */
export function designMoment(backend: EphemerisBackend, birthMs: number): number {
  const target = norm360(longitude(backend, 'sun', birthMs).lon - DESIGN_ARC_DEGREES);
  const earliest = birthMs - 100 * DAY;
  const from = Math.max(earliest, WESTERN_SPAN_MS.from);
  const found = crossings(
    (ms) => {
      const r = longitude(backend, 'sun', ms);
      return { lon: r.lon, speed: r.speed };
    },
    target,
    from,
    birthMs - 80 * DAY,
    DAY / 2,
  )[0];
  if (found) return found.ms;
  throw from > earliest
    ? outOfRange('The design moment falls before the year 1000.')
    : unavailable('the Sun');
}

// ---- the rules ----

export interface HumanDesignDerived {
  /** The defined channels, in pack order. */
  channels: string[];
  /** The defined centres, in pack order. */
  centres: string[];
  /** The number of areas: sets of defined centres joined by defined channels. */
  areas: number;
  type_id: string;
  authority_id: string;
}

interface RuleContext {
  defined: ReadonlySet<string>;
  /** The area (1, 2, ...) of each defined centre. */
  area: ReadonlyMap<string, number>;
  /** `a|b` for a defined channel that joins centres a and b directly (both orders). */
  direct: ReadonlySet<string>;
  type?: string;
}

/** Whether every condition of a rule holds (the closed list of SPEC §12.12; an empty `when` always holds). */
function holds(when: HdWhen, c: RuleContext): boolean {
  if (when.no_centre_defined && c.defined.size !== 0) return false;
  if (when.defined?.some((x) => !c.defined.has(x))) return false;
  if (when.undefined?.some((x) => c.defined.has(x))) return false;
  if (when.linked) {
    const { from, to } = when.linked;
    const a = c.area.get(from);
    if (a === undefined || !to.some((x) => c.area.get(x) === a)) return false;
  }
  if (when.channel_between && !c.direct.has(when.channel_between.join('|'))) return false;
  if (when.type !== undefined && c.type !== when.type) return false;
  return true;
}

function walk(table: HdRuleTable, c: RuleContext): string {
  const hit = table.rules.find((r) => holds(r.when, c));
  if (!hit)
    throw new ChartError(
      'CHART_DATA_INVALID',
      'A rule table of the Human Design pack has no answer.',
    );
  return hit.id;
}

/**
 * Channels, centres, areas, type and authority from a set of active gates and the school's tables: a channel is defined
 * when both its gates are active, a centre when it ends a defined channel, the type from the type table and then the
 * authority from the authority table (which may read the type), each the first rule that holds.
 */
export function deriveFacts(
  t: { centres: HdCentres; channels: HdChannels; type: HdRuleTable; authority: HdRuleTable },
  gates: Iterable<number>,
): HumanDesignDerived {
  const active = new Set(gates);
  const centreOf = new Map(
    t.centres.centres.flatMap((c) => c.gates.map((g) => [g, c.id] as const)),
  );
  const defined = new Set<string>();
  const next = new Map<string, string[]>();
  const direct = new Set<string>();
  const channels: string[] = [];
  for (const ch of t.channels.channels) {
    const x = centreOf.get(ch.a);
    const y = centreOf.get(ch.b);
    if (!active.has(ch.a) || !active.has(ch.b) || x === undefined || y === undefined) continue;
    channels.push(ch.id);
    defined.add(x).add(y);
    direct.add(`${x}|${y}`).add(`${y}|${x}`);
    next.set(x, [...(next.get(x) ?? []), y]);
    next.set(y, [...(next.get(y) ?? []), x]);
  }
  const area = new Map<string, number>();
  let areas = 0;
  for (const start of defined) {
    if (area.has(start)) continue;
    areas += 1;
    const stack = [start];
    area.set(start, areas);
    for (let x = stack.pop(); x !== undefined; x = stack.pop())
      for (const y of next.get(x) ?? [])
        if (!area.has(y)) {
          area.set(y, areas);
          stack.push(y);
        }
  }
  const ctx: RuleContext = { defined, area, direct };
  const type_id = walk(t.type, ctx);
  return {
    channels,
    centres: t.centres.centres.filter((c) => defined.has(c.id)).map((c) => c.id),
    areas,
    type_id,
    authority_id: walk(t.authority, { ...ctx, type: type_id }),
  };
}

// ---- the provider ----

/** The provider's payload. Throws ChartError when the chart is not computable (never a guess). */
export function humanDesignFacts(
  input: ProviderInput,
  opts: ProviderOptions = {},
): HumanDesignPayload {
  const { birth, approximate_time } = requireBirth(input);
  const birthMs = epochMs(birth.datetime);
  if (birthMs < WESTERN_SPAN_MS.from || birthMs >= WESTERN_SPAN_MS.to)
    throw outOfRange('The birth is outside the supported years.');
  const data = humanDesignData(opts.chart_data);
  const o = resolveHumanDesignOptions(data, opts);
  const wheel = own(data.wheel, o.school.wheel);
  const centres = own(data.centres, o.school.centres);
  const channels = own(data.channels, o.school.channels);
  const type = own(data.rules, o.school.type);
  const authority = own(data.rules, o.school.authority);
  const crosses = own(data.crosses, o.school.crosses);
  if (!wheel || !centres || !channels || !type || !authority || !crosses)
    throw new ChartError('CHART_DATA_INVALID', 'The school names a table the pack lacks.');

  const backend = getEphemerisBackend();
  const birthCells = cellsAt(backend, birthMs, o.node, wheel); // a backend with no node stops here
  const designMs = designMoment(backend, birthMs);
  const designCells = cellsAt(backend, designMs, o.node, wheel);

  const d = deriveFacts(
    { centres, channels, type, authority },
    [...birthCells, ...designCells].map((c) => c.gate),
  );
  const [bSun, bEarth] = birthCells;
  const [dSun, dEarth] = designCells;
  if (!bSun || !bEarth || !dSun || !dEarth)
    throw new RangeError('The thirteen bodies are missing.');
  const profile = `${bSun.line}/${dSun.line}`;
  return {
    design_instant: new Date(designMs).toISOString(),
    birth: birthCells,
    design: designCells,
    centres: d.centres,
    channels: d.channels,
    type_id: d.type_id,
    authority_id: d.authority_id,
    profile,
    definition_id: `definition-${d.areas}`,
    cross: {
      angle_id: crosses.profiles.find((p) => p.id === profile)?.angle ?? null,
      gates: [bSun.gate, bEarth.gate, dSun.gate, dEarth.gate],
    },
    library: { name: backend.id, version: backend.version },
    options: { node: o.node, school: o.school.id },
    pack: { pack: opts.chart_pack ?? null, hash: data.hash, school: o.school.id },
    approximate_time,
  };
}

/**
 * What the cache key needs beyond the birth: the resolved options (the raw ones when the pack is unusable), the pack, and
 * the ephemeris backend with its data. No part depends on the birth place. Never throws (a key is built before a chart
 * is tried).
 */
export function humanDesignKeyParts(opts: ProviderOptions): unknown[] {
  const d = load(opts.chart_data);
  let resolved: HumanDesignResolved | null = null;
  if (d) {
    try {
      resolved = resolveHumanDesignOptions(d, opts);
    } catch {
      resolved = null; // compute() reports the typed error
    }
  }
  const backend = getEphemerisBackend();
  return [
    {
      node: resolved?.node ?? opts.node ?? 'true',
      school: resolved?.school.id ?? opts.school ?? null,
    },
    [
      backend.id,
      backend.version,
      backend.data,
      backend.degraded?.reason ?? null,
      ...(backend.files?.length ? [backend.files.join(',')] : []),
    ],
    d ? { pack: opts.chart_pack ?? null, hash: d.hash } : null,
  ];
}
