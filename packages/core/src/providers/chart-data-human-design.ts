// Human Design chart-data packs (SPEC §12.8, §12.12, MM.6): `wheel.yaml`, `centres.yaml`, `channels.yaml`, `rules.yaml`,
// `crosses.yaml` and `schools.yaml`. Ids and numbers only: the pack holds no name and no text of the tradition. The
// cutting of a longitude into cells is arithmetic (code, `human-design.ts`); the order of the gates, the gates of each
// centre, the channels and the ordered rules for a type and an authority are data. A rule is an id and a condition from
// a closed list the code knows (a pack cannot add one). Same hostile-input rules as the other chart-data packs; a pack
// here is not partial, so all six files and a school are needed.
import {
  type ChartDataIssues,
  contentHash,
  entries,
  filesByName,
  head,
  type I18nName,
  Issues,
  isObj,
  MAX_ITEMS,
  type SchoolBase,
  schoolsOf,
} from './chart-data.js';

const KEY = /^[a-z][a-z0-9-]{0,39}$/;
const FILES = ['schools', 'wheel', 'centres', 'channels', 'rules', 'crosses'] as const;
const TABLE_FILES = ['wheel', 'centres', 'channels', 'rules', 'crosses'] as const;
const PROFILE = /^[1-6]\/[1-6]$/;
const CHANNEL = /^([1-9]\d?)-([1-9]\d?)$/;

export const GATE_COUNT = 64;
export const CENTRE_COUNT = 9;
export const CHANNEL_COUNT = 36;
/** Rules in one table (a table is walked top to bottom: more than this is not a rule list). */
export const MAX_RULES = 64;
/** The divisions of a gate: lines, colours, tones, bases (the code hard-wires 1080 cells a gate and 192 bases a degree). */
const DIVISIONS = { line: 6, colour: 6, tone: 6, base: 5 } as const;

interface RowBase {
  id: string;
  name?: I18nName;
  source?: string;
}
export interface HdWheel extends RowBase {
  /** The tropical longitude, degrees [0, 360), where the first gate of `order` begins. */
  start: number;
  /** The 64 gate numbers in the direction of increasing longitude. */
  order: number[];
}
export interface HdCentre {
  id: string;
  gates: number[];
}
export interface HdCentres extends RowBase {
  centres: HdCentre[];
}
export interface HdChannel {
  /** `a-b`, the smaller gate first. */
  id: string;
  a: number;
  b: number;
}
export interface HdChannels extends RowBase {
  channels: HdChannel[];
}
/** The closed list of conditions of a rule; all that are present must hold. */
export interface HdWhen {
  no_centre_defined?: true;
  defined?: string[];
  undefined?: string[];
  linked?: { from: string; to: string[] };
  channel_between?: [string, string];
  /** The result id of the type table; an authority table only. */
  type?: string;
}
export interface HdRule {
  id: string;
  when: HdWhen;
}
export interface HdRuleTable extends RowBase {
  kind: 'type' | 'authority';
  rules: HdRule[];
}
export interface HdCrosses extends RowBase {
  /** A profile (`n/m`: the line of the Sun's cell at birth and at the design moment) and its angle id. */
  profiles: { id: string; angle: string }[];
}
export interface HdSchool extends SchoolBase {
  wheel: string;
  centres: string;
  channels: string;
  type: string;
  authority: string;
  crosses: string;
}
export interface HumanDesignChartData {
  kind: 'human-design';
  hash: string;
  wheel: Record<string, HdWheel>;
  centres: Record<string, HdCentres>;
  channels: Record<string, HdChannels>;
  rules: Record<string, HdRuleTable>;
  crosses: Record<string, HdCrosses>;
  schools: HdSchool[];
  default_school: string | null;
}

/** Whether `files` holds any of the table files of this adapter (`schools` alone is shared with other adapters). */
export const hasHumanDesignData = (files: Readonly<Record<string, unknown>>) =>
  Object.keys(files).some((f) =>
    (TABLE_FILES as readonly string[]).includes(
      (f.split('/').pop() ?? f).replace(/\.(ya?ml|json)$/i, ''),
    ),
  );

const keyOf = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);
const gateOf = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= GATE_COUNT;
const keyList = (v: unknown, max = MAX_ITEMS): v is string[] =>
  Array.isArray(v) && v.length >= 1 && v.length <= max && v.every(keyOf);
const onlyKeys = (o: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(o).every((k) => allowed.includes(k));

/** The centre ids a condition names. */
export function centresOf(when: HdWhen): string[] {
  return [
    ...(when.defined ?? []),
    ...(when.undefined ?? []),
    ...(when.linked ? [when.linked.from, ...when.linked.to] : []),
    ...(when.channel_between ?? []),
  ];
}

/** One `when` map, checked against the closed list; `undefined` when it is not valid. */
function whenOf(v: unknown): HdWhen | undefined {
  if (!isObj(v)) return undefined;
  const known = ['no_centre_defined', 'defined', 'undefined', 'linked', 'channel_between', 'type'];
  if (!onlyKeys(v, known)) return undefined;
  const out: HdWhen = {};
  if (v.no_centre_defined !== undefined) {
    if (v.no_centre_defined !== true) return undefined;
    out.no_centre_defined = true;
  }
  for (const k of ['defined', 'undefined'] as const)
    if (v[k] !== undefined) {
      if (!keyList(v[k])) return undefined;
      out[k] = v[k];
    }
  if (v.linked !== undefined) {
    const l = v.linked;
    if (!isObj(l) || !onlyKeys(l, ['from', 'to']) || !keyOf(l.from) || !keyList(l.to))
      return undefined;
    out.linked = { from: l.from, to: l.to };
  }
  if (v.channel_between !== undefined) {
    const c = v.channel_between;
    if (!Array.isArray(c) || c.length !== 2 || !keyOf(c[0]) || !keyOf(c[1])) return undefined;
    out.channel_between = [c[0], c[1]];
  }
  if (v.type !== undefined) {
    if (!keyOf(v.type)) return undefined;
    out.type = v.type;
  }
  return out;
}

/** Read a Human Design chart-data pack's `data` files (`LoadedMethod.data`). `data` is null when `problems` is not empty. */
export function parseHumanDesignData(
  files: Readonly<Record<string, unknown>>,
): ChartDataIssues & { data: HumanDesignChartData | null } {
  const o = new Issues();
  const f = filesByName(files, FILES, o);
  const first = Object.keys(files)[0] ?? '';
  if (o.problems.length === 0)
    for (const n of FILES)
      if (!f[n])
        o.problem(first, `The pack has no \`${n}.yaml\`; a Human Design pack needs all six files.`);
  const take = <T extends RowBase>(
    n: (typeof TABLE_FILES)[number],
    one: (
      id: string,
      r: Record<string, unknown>,
      file: string,
    ) => Omit<T, keyof RowBase> | undefined,
  ): Record<string, T> => {
    const x = f[n];
    if (!x) return {};
    const res = entries(x.doc, 'tables', x.file, o, (id, r) => {
      const h = head(id, r, x.file, o);
      const rest = one(id, r, x.file);
      return rest === undefined ? undefined : ({ id, ...h, ...rest } as T);
    });
    if (Object.keys(res).length === 0) o.problem(x.file, '`tables` defines nothing.');
    return res;
  };

  const wheel = take<HdWheel>('wheel', (id, r, file) => {
    const { order, start, divisions } = r;
    if (typeof start !== 'number' || !Number.isFinite(start) || start < 0 || start >= 360) {
      o.problem(
        file,
        `\`${id}.start\` must be a number of degrees from 0 up to (not including) 360.`,
      );
      return undefined;
    }
    const d = isObj(divisions) ? divisions : {};
    if (
      !onlyKeys(d, Object.keys(DIVISIONS)) ||
      Object.entries(DIVISIONS).some(([k, n]) => d[k] !== n)
    ) {
      o.problem(
        file,
        `\`${id}.divisions\` must be line: 6, colour: 6, tone: 6, base: 5 (1080 cells a gate; the code reads no other division).`,
      );
      return undefined;
    }
    if (
      !Array.isArray(order) ||
      order.length !== GATE_COUNT ||
      !order.every(gateOf) ||
      new Set(order).size !== GATE_COUNT
    ) {
      o.problem(file, `\`${id}.order\` must list each gate number from 1 to 64 exactly once.`);
      return undefined;
    }
    return { start, order: order as number[] };
  });

  const centres = take<HdCentres>('centres', (id, r, file) => {
    const list = r.centres;
    if (!Array.isArray(list) || list.length !== CENTRE_COUNT) {
      o.problem(file, `\`${id}.centres\` must be a list of exactly ${CENTRE_COUNT} centres.`);
      return undefined;
    }
    const out: HdCentre[] = [];
    for (const row of list) {
      if (!isObj(row) || !onlyKeys(row, ['id', 'gates']) || !keyOf(row.id)) {
        o.problem(
          file,
          `\`${id}.centres\` has an entry that is not \`{ id, gates }\` with a valid id.`,
        );
        return undefined;
      }
      const gates = row.gates;
      if (!Array.isArray(gates) || gates.length < 1 || !gates.every(gateOf)) {
        o.problem(
          file,
          `\`${id}.centres\`: the gates of \`${row.id}\` must be numbers from 1 to 64.`,
        );
        return undefined;
      }
      out.push({ id: row.id, gates: gates as number[] });
    }
    const all = out.flatMap((c) => c.gates);
    if (new Set(out.map((c) => c.id)).size !== CENTRE_COUNT) {
      o.problem(file, `\`${id}.centres\` repeats a centre id.`);
      return undefined;
    }
    if (all.length !== GATE_COUNT || new Set(all).size !== GATE_COUNT) {
      o.problem(file, `\`${id}.centres\` must hold each gate from 1 to 64 in exactly one centre.`);
      return undefined;
    }
    return { centres: out };
  });

  const channels = take<HdChannels>('channels', (id, r, file) => {
    const list = r.channels;
    const out: HdChannel[] = [];
    if (Array.isArray(list) && list.length === CHANNEL_COUNT)
      for (const s of list) {
        const m = typeof s === 'string' ? CHANNEL.exec(s) : null;
        const a = Number(m?.[1]);
        const b = Number(m?.[2]);
        if (m && a < b && gateOf(a) && gateOf(b)) out.push({ id: `${a}-${b}`, a, b });
      }
    if (
      out.length !== CHANNEL_COUNT ||
      new Set(out.map((c) => c.id)).size !== CHANNEL_COUNT ||
      !Array.isArray(list) ||
      out.some((c, i) => c.id !== list[i])
    ) {
      o.problem(
        file,
        `\`${id}.channels\` must be exactly ${CHANNEL_COUNT} different pairs \`a-b\` of gate numbers from 1 to 64, the smaller first.`,
      );
      return undefined;
    }
    return { channels: out };
  });

  const rules = take<HdRuleTable>('rules', (id, r, file) => {
    if (r.kind !== 'type' && r.kind !== 'authority') {
      o.problem(file, `\`${id}.kind\` must be \`type\` or \`authority\`.`);
      return undefined;
    }
    const list = r.rules;
    if (!Array.isArray(list) || list.length < 1 || list.length > MAX_RULES) {
      o.problem(file, `\`${id}.rules\` must be a list of 1 to ${MAX_RULES} rules.`);
      return undefined;
    }
    const out: HdRule[] = [];
    for (const [i, row] of list.entries()) {
      const when = isObj(row) && onlyKeys(row, ['id', 'when']) ? whenOf(row.when) : undefined;
      if (!isObj(row) || !keyOf(row.id) || when === undefined) {
        o.problem(
          file,
          `\`${id}.rules\` rule ${i + 1} is not valid: an \`id\` and a \`when\` of the conditions the code knows (no_centre_defined, defined, undefined, linked, channel_between, type).`,
        );
        return undefined;
      }
      if (r.kind === 'type' && when.type !== undefined) {
        o.problem(
          file,
          `\`${id}\`: a type table cannot use \`type:\` (rule ${i + 1}); only an authority table reads the type.`,
        );
        return undefined;
      }
      out.push({ id: row.id, when });
    }
    const last = out[out.length - 1];
    if (!last || Object.keys(last.when).length !== 0) {
      o.problem(
        file,
        `\`${id}\`: the last rule must be \`when: {}\` (always), so a table always answers.`,
      );
      return undefined;
    }
    return { kind: r.kind, rules: out };
  });

  const crosses = take<HdCrosses>('crosses', (id, r, file) => {
    const list = r.profiles;
    const out: { id: string; angle: string }[] = [];
    const ok =
      Array.isArray(list) &&
      list.length >= 1 &&
      list.length <= 36 &&
      list.every((row) => {
        if (!isObj(row) || !onlyKeys(row, ['id', 'angle'])) return false;
        if (typeof row.id !== 'string' || !PROFILE.test(row.id) || !keyOf(row.angle)) return false;
        out.push({ id: row.id, angle: row.angle });
        return true;
      }) &&
      new Set(out.map((p) => p.id)).size === out.length;
    if (!ok) {
      o.problem(
        file,
        `\`${id}.profiles\` must be a list of different profiles \`{ id: "n/m", angle }\` (n and m from 1 to 6) with an angle id.`,
      );
      return undefined;
    }
    return { profiles: out };
  });

  const { schools, default_school } = schoolsOf(
    f.schools,
    o,
    (id, row, file): Omit<HdSchool, keyof SchoolBase> | undefined => {
      // A school names one table of each kind; a table the pack lacks is a problem, never a guess.
      const ref = (k: keyof Omit<HdSchool, keyof SchoolBase>, have: Record<string, unknown>) => {
        const v = row[k];
        if (typeof v !== 'string') o.problem(file, `\`${id}.${k}\` must name a table of the pack.`);
        else if (!Object.hasOwn(have, v))
          o.problem(file, `\`${id}.${k}\` names \`${v}\`, which the pack does not define.`);
        return typeof v === 'string' ? v : '';
      };
      const school = {
        wheel: ref('wheel', wheel),
        centres: ref('centres', centres),
        channels: ref('channels', channels),
        type: ref('type', rules),
        authority: ref('authority', rules),
        crosses: ref('crosses', crosses),
      };
      const own = <T>(t: Record<string, T>, k: string): T | undefined =>
        Object.hasOwn(t, k) ? t[k] : undefined;
      const tt = own(rules, school.type);
      const at = own(rules, school.authority);
      const cs = own(centres, school.centres);
      const ch = own(channels, school.channels);
      if (tt && tt.kind !== 'type')
        o.problem(file, `\`${id}.type\` names \`${school.type}\`, which is not a \`type\` table.`);
      if (at && at.kind !== 'authority')
        o.problem(
          file,
          `\`${id}.authority\` names \`${school.authority}\`, which is not an \`authority\` table.`,
        );
      if (tt?.kind === 'type' && at?.kind === 'authority') {
        // A rule that names a centre or a result the school's own tables lack is refused here.
        const known = new Set(cs?.centres.map((c) => c.id));
        const results = new Set(tt.rules.map((x) => x.id));
        for (const x of [...tt.rules, ...at.rules]) {
          if (cs && centresOf(x.when).some((c) => !known.has(c)))
            o.problem(
              file,
              `\`${id}\`: the rule \`${x.id}\` names a centre that \`${school.centres}\` does not define.`,
            );
          if (x.when.type !== undefined && !results.has(x.when.type))
            o.problem(
              file,
              `\`${id}\`: the rule \`${x.id}\` reads the type \`${x.when.type}\`, which \`${school.type}\` cannot give.`,
            );
        }
      }
      if (cs && ch) {
        const centreOfGate = new Map(cs.centres.flatMap((c) => c.gates.map((g) => [g, c.id])));
        if (ch.channels.some((c) => centreOfGate.get(c.a) === centreOfGate.get(c.b)))
          o.problem(
            file,
            `\`${id}\`: a channel of \`${school.channels}\` joins two gates of one centre of \`${school.centres}\`.`,
          );
      }
      return school;
    },
  );
  if (schools.length > MAX_ITEMS) o.problem(f.schools?.file ?? first, 'Too many schools.');
  if (f.schools && (schools.length === 0 || default_school === null) && o.problems.length === 0)
    o.problem(f.schools.file, 'The pack defines no school.');
  if (o.problems.length > 0) return { data: null, problems: o.problems, warnings: o.warnings };
  const docs = Object.fromEntries(Object.entries(f).flatMap(([k, v]) => (v ? [[k, v.doc]] : [])));
  return {
    data: {
      kind: 'human-design',
      hash: contentHash(docs),
      wheel,
      centres,
      channels,
      rules,
      crosses,
      schools,
      default_school,
    },
    problems: [],
    warnings: o.warnings,
  };
}

/** Problems and warnings of a Human Design pack's data, for the pack loader. */
export function humanDesignDataIssues(files: Readonly<Record<string, unknown>>): ChartDataIssues {
  const { problems, warnings } = parseHumanDesignData(files);
  return { problems, warnings };
}
