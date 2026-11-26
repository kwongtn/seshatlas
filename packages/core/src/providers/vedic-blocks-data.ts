// The pack files of the Vedic blocks (SPEC §12.8 and §12.13, MM.5b and MM.5d): `vargas.yaml`, `ashtakavarga.yaml` and `rules.yaml` of a Vedic pack.
// All three are OPTIONAL and outside the pack hash of the seven files of `chart-data-vedic.ts`, so a pack of the seven files stays valid and a
// chart with the blocks off keeps its hash and its cache key. A chart reads a file only while its block is on (`only`); the pack loader checks
// all three when the pack is installed. Names and numbers only: a parser cannot tell a wrong but valid table from a right one, which is why
// the tests compare the built-in tables with the printed examples. Same hostile-input rules as the other chart-data packs (ADR-0052).
import {
  type ChartDataIssues,
  contentHash,
  entries,
  filesByName,
  head,
  Issues,
  isObj,
  MAX_ITEMS,
  note,
} from './chart-data.js';
import type { VedicGraha } from './chart-data-vedic.js';
import {
  ARC_SIGNS,
  type ArcRule,
  type AshtakavargaData,
  type AshtakavargaTable,
  AV_IDS,
  type HeldRuleRow,
  type HouseFromRule,
  RULE_ARCS,
  RULE_KINDS,
  RULE_REFERENCES,
  type RuleArc,
  type RuleReference,
  type RuleSet,
  type RulesData,
} from './vedic-ashtakavarga.js';
import {
  type Classed,
  NINE_GRAHAS,
  VARGA_BY,
  VARGA_CLASSES,
  type VargaBy,
  type VargaRange,
  type VargaRule,
  type VargaSet,
  type VargasData,
  type VargaTable,
} from './vedic-vargas.js';

export const VEDIC_BLOCK_FILES = ['vargas', 'ashtakavarga', 'rules'] as const;
export type VedicBlockFile = (typeof VEDIC_BLOCK_FILES)[number];
export interface VedicBlocks {
  /** Null when the file is absent (the block is `unavailable` with `not_in_pack`), or when the pack has problems. */
  vargas: VargasData | null;
  ashtakavarga: AshtakavargaData | null;
  rules: RulesData | null;
}

const KEY = /^[a-z][a-z0-9-]{0,39}$/;
const SCHEMA: Record<VedicBlockFile, string> = {
  vargas: 'seshatlas/vedic-vargas/v1',
  ashtakavarga: 'seshatlas/vedic-ashtakavarga/v1',
  rules: 'seshatlas/vedic-rules/v1',
};
const MAX_CITE = 80;
const MAX_RANGES = 60;
/** A plain id (the pack's own key pattern). */
export const keyOf = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);
export const intIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
export const onlyKeys = (o: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(o).every((k) => allowed.includes(k));
/** A Latin spelling: one plain line (as `chart-data-vedic.ts`). */
export const latinOf = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= 60 && /^[A-Za-z][A-Za-z '-]*$/.test(v);
/** A citation the render prints: one line, no character that could break a Markdown table cell or open a tag. */
const citeOf = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= MAX_CITE && /^[^\p{C}|`<>]+$/u.test(v);
const distinct = (xs: readonly unknown[]) => new Set(xs).size === xs.length;
const hasOne = (xs: readonly unknown[], v: unknown) => xs.includes(v);

/** `{ source }` of a row, or a problem when the note is not text of at most 600 characters. */
function rowSource(r: Record<string, unknown>, where: string, o: Issues, file: string) {
  if (r.source !== undefined && !note(r.source))
    o.problem(file, `${where}: \`source\` must be plain text of at most 600 characters.`);
  return typeof r.source === 'string' && note(r.source) ? { source: r.source } : {};
}

// ---- vargas.yaml ----

/** A value for each class of a `by` (a map of exactly its classes), or twelve values for `by: sign`; a string is the problem. */
function classed<T extends number | object>(
  by: VargaBy,
  v: unknown,
  value: (x: unknown) => T | string,
): Classed<T> | string {
  if (by === 'sign') {
    if (!Array.isArray(v) || v.length !== 12) return 'a `by: sign` table must be a list of twelve';
    const out: T[] = [];
    for (const x of v) {
      const r = value(x);
      if (typeof r === 'string') return r;
      out.push(r);
    }
    return out;
  }
  const classes: readonly string[] = VARGA_CLASSES[by];
  if (!isObj(v)) return `a table of the classes ${classes.join(', ')} is needed`;
  const missing = classes.find((c) => !Object.hasOwn(v, c));
  if (missing !== undefined) return `the class \`${missing}\` is missing`;
  const extra = Object.keys(v).find((k) => !classes.includes(k));
  if (extra !== undefined) return `\`${extra}\` is not a class of \`by: ${by}\``;
  const out: Record<string, T> = {};
  for (const c of classes) {
    const r = value(v[c]);
    if (typeof r === 'string') return r;
    out[c] = r;
  }
  return out;
}

const signNumber = (x: unknown): number | string =>
  intIn(x, 1, 12) ? x : 'a sign or a start must be a whole number from 1 to 12';

function rangeList(x: unknown): VargaRange[] | string {
  if (!Array.isArray(x) || x.length < 1 || x.length > MAX_RANGES)
    return `ranges are a list of 1 to ${MAX_RANGES}`;
  const out: VargaRange[] = [];
  let prev = 0;
  for (const r of x) {
    if (!isObj(r) || !onlyKeys(r, ['to', 'sign']) || !intIn(r.sign, 1, 12))
      return 'a range is `{ to, sign }` with a sign from 1 to 12';
    if (typeof r.to !== 'number' || !Number.isFinite(r.to) || !(r.to > prev && r.to <= 30))
      return 'the `to` of the ranges must increase and stay within 30';
    out.push({ to: r.to, sign: r.sign });
    prev = r.to;
  }
  return prev === 30 ? out : 'the ranges must end at 30';
}

const RULE_KEYS = [
  'varga',
  'parts',
  'step',
  'by',
  'start_from_natal',
  'start_sign',
  'ranges',
  'source',
] as const;

function readVargaRule(r: unknown, where: string, o: Issues, file: string): VargaRule | undefined {
  const fail = (m: string) => {
    o.problem(file, `${where}: ${m}`);
    return undefined;
  };
  if (!isObj(r)) return fail('a rule must be a mapping.');
  const outside = Object.keys(r).find((k) => !(RULE_KEYS as readonly string[]).includes(k));
  if (outside !== undefined)
    return fail(
      `\`${outside}\` is not in the vocabulary (a rule holds no other key and refers to no other rule).`,
    );
  if (!intIn(r.varga, 1, 60)) return fail('`varga` must be a whole number from 1 to 60.');
  if (!hasOne(VARGA_BY, r.by)) return fail(`\`by\` must be one of ${VARGA_BY.join(', ')}.`);
  const by = r.by as VargaBy;
  const base = { varga: r.varga, by, ...rowSource(r, where, o, file) };
  if (r.ranges !== undefined) {
    if (
      r.parts !== undefined ||
      r.step !== undefined ||
      r.start_from_natal !== undefined ||
      r.start_sign !== undefined
    )
      return fail('a rule of ranges holds no `parts`, `step` or start.');
    const ranges = classed(by, r.ranges, rangeList);
    return typeof ranges === 'string'
      ? fail(`\`ranges\`: ${ranges}.`)
      : { kind: 'ranges', ...base, ranges };
  }
  if (!intIn(r.parts, 1, 60)) return fail('`parts` must be a whole number from 1 to 60.');
  if (!intIn(r.step, 1, 11)) return fail('`step` must be a whole number from 1 to 11.');
  if ((r.start_from_natal === undefined) === (r.start_sign === undefined))
    return fail('a rule needs exactly one of `start_from_natal` and `start_sign` (or `ranges`).');
  const key = r.start_from_natal === undefined ? 'start_sign' : 'start_from_natal';
  const start = classed(by, r[key], signNumber);
  return typeof start === 'string'
    ? fail(`\`${key}\`: ${start}.`)
    : {
        kind: 'parts',
        ...base,
        parts: r.parts,
        step: r.step,
        start_from: key === 'start_sign' ? 'sign' : 'natal',
        start,
      };
}

function readVargas(file: string, doc: Record<string, unknown>, o: Issues): VargasData | null {
  const problem = (m: string) => o.problem(file, m);
  const outside = Object.keys(doc).find((k) => !['schema', 'names', 'sets', 'tables'].includes(k));
  if (outside !== undefined) problem(`\`${outside}\` is not a key of vargas.yaml.`);
  if (doc.schema !== undefined && doc.schema !== SCHEMA.vargas)
    problem(`\`schema\` must be ${SCHEMA.vargas}.`);

  const names: Record<number, string> = {};
  if (!Array.isArray(doc.names) || doc.names.length < 1 || doc.names.length > MAX_ITEMS)
    problem(`\`names\` must be a list of 1 to ${MAX_ITEMS} \`{ varga, latin }\`.`);
  else
    for (const row of doc.names) {
      if (
        !isObj(row) ||
        !onlyKeys(row, ['varga', 'latin']) ||
        !intIn(row.varga, 1, 60) ||
        !latinOf(row.latin)
      )
        problem('A name must be `{ varga: 1 to 60, latin: a Latin spelling }`.');
      else if (Object.hasOwn(names, row.varga)) problem(`The varga ${row.varga} is named twice.`);
      else names[row.varga] = row.latin;
    }

  const sets: VargaSet[] = [];
  if (!Array.isArray(doc.sets) || doc.sets.length < 1 || doc.sets.length > MAX_ITEMS)
    problem(`\`sets\` must be a list of 1 to ${MAX_ITEMS} sets.`);
  else
    for (const row of doc.sets) {
      if (
        !isObj(row) ||
        !onlyKeys(row, ['id', 'latin', 'default', 'vargas', 'source']) ||
        !keyOf(row.id) ||
        !latinOf(row.latin) ||
        (row.default !== undefined && typeof row.default !== 'boolean') ||
        !Array.isArray(row.vargas) ||
        row.vargas.length < 1 ||
        row.vargas.length > 60 ||
        !row.vargas.every((n) => intIn(n, 1, 60)) ||
        !distinct(row.vargas)
      )
        problem(
          'A set must be `{ id, latin, default?, vargas: 1 to 60 different numbers from 1 to 60, source? }`.',
        );
      else if (sets.some((s) => s.id === row.id))
        problem(`The set \`${row.id}\` is defined twice.`);
      else
        sets.push({
          id: row.id,
          latin: row.latin,
          default: row.default === true,
          vargas: row.vargas as number[],
          ...rowSource(row, `set \`${row.id}\``, o, file),
        });
    }

  const tables: VargaTable[] = Object.values(
    entries(doc, 'tables', file, o, (id, r): VargaTable | undefined => {
      if (!onlyKeys(r, ['name', 'default', 'source', 'rules'])) {
        problem(`\`${id}\`: a table holds \`name\`, \`default\`, \`source\` and \`rules\` only.`);
        return undefined;
      }
      if (r.default !== undefined && typeof r.default !== 'boolean') {
        problem(`\`${id}\`: \`default\` must be true or false.`);
        return undefined;
      }
      const h = head(id, r, file, o);
      if (!Array.isArray(r.rules) || r.rules.length < 1 || r.rules.length > 60) {
        problem(`\`${id}.rules\` must be a list of 1 to 60 rules.`);
        return undefined;
      }
      const rules = r.rules.flatMap((x, i) => {
        const rule = readVargaRule(x, `\`${id}\` rule ${i + 1}`, o, file);
        return rule ? [rule] : [];
      });
      if (!distinct(rules.map((x) => x.varga))) problem(`\`${id}\` has two rules for one varga.`);
      return { id, ...h, default: r.default === true, rules };
    }),
  );
  if (tables.length === 0) problem('`tables` defines nothing.');

  // The cross-checks need every piece to have been read.
  const defaults = (list: { default: boolean }[]) => list.filter((x) => x.default).length;
  if (defaults(sets) !== 1) problem('Exactly one set must be marked `default: true`.');
  if (defaults(tables) !== 1) problem('Exactly one table must be marked `default: true`.');
  const dflt = tables.find((t) => t.default);
  const have = new Set(dflt?.rules.map((r) => r.varga));
  for (const s of sets)
    for (const n of s.vargas) {
      if (!Object.hasOwn(names, n)) problem(`The varga ${n} of the set \`${s.id}\` has no name.`);
      if (dflt && !have.has(n))
        problem(`The varga ${n} of the set \`${s.id}\` has no rule in the default table.`);
    }
  for (const t of tables)
    for (const r of t.rules) {
      if (!Object.hasOwn(names, r.varga))
        problem(`The varga ${r.varga} of the table \`${t.id}\` has no name.`);
      if (dflt && t !== dflt && !have.has(r.varga))
        problem(
          `The table \`${t.id}\` covers the varga ${r.varga}, which the default table lacks.`,
        );
    }

  if (!dflt || defaults(sets) !== 1) return null;
  return {
    hash: contentHash({ vargas: doc }),
    names,
    sets,
    default_set: (sets.find((s) => s.default) as VargaSet).id,
    tables,
    default_table: dflt.id,
  };
}

// ---- ashtakavarga.yaml ----

const idIndex = (v: unknown) => (AV_IDS as readonly unknown[]).indexOf(v);

interface RawAv {
  id: string;
  head: ReturnType<typeof head>;
  base?: string;
  totals?: number[];
  /** `[target][source]` -> houses, only the rows this table lists. */
  rows: Map<string, number[]>;
}

function readAshtakavarga(
  file: string,
  doc: Record<string, unknown>,
  o: Issues,
): AshtakavargaData | null {
  const problem = (m: string) => o.problem(file, m);
  const outside = Object.keys(doc).find((k) => !['schema', 'default', 'tables'].includes(k));
  if (outside !== undefined) problem(`\`${outside}\` is not a key of ashtakavarga.yaml.`);
  if (doc.schema !== undefined && doc.schema !== SCHEMA.ashtakavarga)
    problem(`\`schema\` must be ${SCHEMA.ashtakavarga}.`);

  const raw = Object.values(
    entries(doc, 'tables', file, o, (id, r): RawAv | undefined => {
      if (!onlyKeys(r, ['name', 'source', 'totals', 'base', 'rows'])) {
        problem(
          `\`${id}\`: a table holds \`name\`, \`source\`, \`totals\`, \`base\` and \`rows\` only.`,
        );
        return undefined;
      }
      const h = head(id, r, file, o);
      const out: RawAv = { id, head: h, rows: new Map() };
      if (r.base !== undefined) {
        if (!keyOf(r.base) || r.base === id) problem(`\`${id}.base\` must name another table.`);
        else out.base = r.base;
      }
      if (r.totals !== undefined) {
        const t = r.totals;
        if (
          !isObj(t) ||
          Object.keys(t).length !== AV_IDS.length ||
          !AV_IDS.every((k) => Object.hasOwn(t, k) && intIn(t[k], 0, 96))
        )
          problem(`\`${id}.totals\` must give a whole number for each of ${AV_IDS.join(', ')}.`);
        else out.totals = AV_IDS.map((k) => t[k] as number);
      }
      if (!Array.isArray(r.rows) || r.rows.length < 1 || r.rows.length > AV_IDS.length ** 2)
        problem(`\`${id}.rows\` must be a list of 1 to ${AV_IDS.length ** 2} rows.`);
      else
        for (const row of r.rows) {
          if (
            !isObj(row) ||
            !onlyKeys(row, ['target', 'from', 'houses']) ||
            idIndex(row.target) < 0 ||
            idIndex(row.from) < 0 ||
            !Array.isArray(row.houses) ||
            row.houses.length < 1 ||
            row.houses.length > 12 ||
            !row.houses.every((n) => intIn(n, 1, 12)) ||
            !distinct(row.houses)
          )
            problem(
              `\`${id}\`: a row is \`{ target, from, houses }\`, the target and source one of ${AV_IDS.join(', ')} and the houses different whole numbers from 1 to 12.`,
            );
          else {
            const k = `${idIndex(row.target)},${idIndex(row.from)}`;
            if (out.rows.has(k))
              problem(`\`${id}\`: the row ${row.target} from ${row.from} is listed twice.`);
            else
              out.rows.set(
                k,
                [...(row.houses as number[])].sort((a, b) => a - b),
              );
          }
        }
      if (out.base === undefined && out.rows.size !== AV_IDS.length ** 2)
        problem(`\`${id}\`: a table without a \`base\` needs all ${AV_IDS.length ** 2} rows.`);
      if (out.base === undefined && out.totals === undefined)
        problem(`\`${id}\`: a table without a \`base\` needs \`totals\`.`);
      return out;
    }),
  );
  if (raw.length === 0) problem('`tables` defines nothing.');

  const tables: AshtakavargaTable[] = [];
  for (const t of raw) {
    const base = t.base === undefined ? undefined : raw.find((x) => x.id === t.base);
    if (t.base !== undefined && !base)
      problem(`\`${t.id}.base\` names \`${t.base}\`, which the file lacks.`);
    else if (base?.base !== undefined)
      problem(`\`${t.id}.base\` names a table that itself has a \`base\`.`);
    if ((t.base !== undefined && !base) || base?.base !== undefined) continue;
    const totals = t.totals ?? base?.totals;
    const lists: number[][][] = AV_IDS.map((_, ti) =>
      AV_IDS.map((_, ci) => t.rows.get(`${ti},${ci}`) ?? base?.rows.get(`${ti},${ci}`) ?? []),
    );
    if (totals === undefined || lists.some((row) => row.some((l) => l.length === 0))) continue;
    lists.forEach((row, ti) => {
      if (row.reduce((sum, l) => sum + l.length, 0) !== totals[ti])
        problem(
          `\`${t.id}\`: the houses of the target ${AV_IDS[ti]} do not add to its \`totals\`.`,
        );
    });
    tables.push({
      id: t.id,
      ...t.head,
      ...(t.base !== undefined && { base: t.base }),
      totals,
      lists,
    });
  }
  if (typeof doc.default !== 'string' || !raw.some((t) => t.id === doc.default))
    problem('`default` must name a table of the file.');
  return typeof doc.default === 'string'
    ? { hash: contentHash({ ashtakavarga: doc }), default: doc.default, tables }
    : null;
}

// ---- rules.yaml ----

const graha = (v: unknown): v is VedicGraha => (NINE_GRAHAS as readonly unknown[]).includes(v);

function readRulesFile(file: string, doc: Record<string, unknown>, o: Issues): RulesData | null {
  const problem = (m: string) => o.problem(file, m);
  const outside = Object.keys(doc).find(
    (k) => !['schema', 'default', 'tables', 'sets'].includes(k),
  );
  if (outside !== undefined) problem(`\`${outside}\` is not a key of rules.yaml.`);
  if (doc.schema !== undefined && doc.schema !== SCHEMA.rules)
    problem(`\`schema\` must be ${SCHEMA.rules}.`);

  const rules = Object.values(
    entries(doc, 'tables', file, o, (id, r): HeldRuleRow | undefined => {
      const h = head(id, r, file, o);
      if (!hasOne(RULE_KINDS, r.kind)) {
        problem(`\`${id}.kind\` must be one of ${RULE_KINDS.join(', ')}.`);
        return undefined;
      }
      if (!citeOf(r.cite)) {
        problem(`\`${id}.cite\` must be one plain line of at most ${MAX_CITE} characters.`);
        return undefined;
      }
      const common = { id, ...h, cite: r.cite };
      if (r.kind === 'house-from') {
        if (
          !onlyKeys(r, [
            'name',
            'kind',
            'subject',
            'references',
            'houses',
            'instant',
            'cite',
            'source',
          ])
        ) {
          problem(
            `\`${id}\`: a house-from rule holds \`subject\`, \`references\`, \`houses\` and \`instant\` only.`,
          );
          return undefined;
        }
        const refs = r.references;
        if (
          !graha(r.subject) ||
          !Array.isArray(refs) ||
          refs.length < 1 ||
          !refs.every((x) => hasOne(RULE_REFERENCES, x)) ||
          !distinct(refs) ||
          !Array.isArray(r.houses) ||
          r.houses.length < 1 ||
          !r.houses.every((n) => intIn(n, 1, 12)) ||
          !distinct(r.houses) ||
          (r.instant !== undefined && r.instant !== 'as-of')
        ) {
          problem(
            `\`${id}\`: a house-from rule needs a graha \`subject\`, \`references\` among ${RULE_REFERENCES.join(', ')}, different \`houses\` from 1 to 12 and, optionally, \`instant: as-of\`.`,
          );
          return undefined;
        }
        const rule: HouseFromRule = {
          kind: 'house-from',
          ...common,
          subject: r.subject,
          references: refs as RuleReference[],
          houses: [...(r.houses as number[])].sort((a, b) => a - b),
          ...(r.instant === 'as-of' && { instant: 'as-of' as const }),
        };
        return rule;
      }
      if (!onlyKeys(r, ['name', 'kind', 'subjects', 'arcs', 'signs', 'cite', 'source'])) {
        problem(`\`${id}\`: an all-in-arc rule holds \`subjects\`, \`arcs\` and \`signs\` only.`);
        return undefined;
      }
      if (
        !Array.isArray(r.subjects) ||
        r.subjects.length < 1 ||
        !r.subjects.every(graha) ||
        !distinct(r.subjects) ||
        !Array.isArray(r.arcs) ||
        r.arcs.length < 1 ||
        !r.arcs.every((x) => hasOne(RULE_ARCS, x)) ||
        !distinct(r.arcs) ||
        r.signs !== ARC_SIGNS
      ) {
        problem(
          `\`${id}\`: an all-in-arc rule needs \`subjects\` (grahas), \`arcs\` among ${RULE_ARCS.join(', ')} and \`signs: ${ARC_SIGNS}\`.`,
        );
        return undefined;
      }
      const rule: ArcRule = {
        kind: 'all-in-arc',
        ...common,
        subjects: r.subjects as VedicGraha[],
        arcs: r.arcs as RuleArc[],
        signs: ARC_SIGNS,
      };
      return rule;
    }),
  );
  if (rules.length === 0) problem('`tables` defines nothing.');

  const sets = Object.values(
    entries(doc, 'sets', file, o, (id, r): RuleSet | undefined => {
      if (!onlyKeys(r, ['name', 'source', 'rules'])) {
        problem(`\`${id}\`: a set holds \`name\`, \`source\` and \`rules\` only.`);
        return undefined;
      }
      const h = head(id, r, file, o);
      const list = r.rules;
      if (
        !Array.isArray(list) ||
        list.length < 1 ||
        list.length > MAX_ITEMS ||
        !list.every(keyOf) ||
        !distinct(list)
      ) {
        problem(`\`${id}.rules\` must be a list of different rule ids.`);
        return undefined;
      }
      const unknown = (list as string[]).find((x) => !rules.some((q) => q.id === x));
      if (unknown !== undefined) {
        problem(`\`${id}\` names the rule \`${unknown}\`, which the file lacks.`);
        return undefined;
      }
      return { id, ...h, rules: list as string[] };
    }),
  );
  if (sets.length === 0) problem('`sets` defines nothing.');
  if (typeof doc.default !== 'string' || !sets.some((s) => s.id === doc.default))
    problem('`default` must name a set of the file.');
  return typeof doc.default === 'string'
    ? { hash: contentHash({ rules: doc }), default_set: doc.default, rules, sets }
    : null;
}

/**
 * Read the optional files of the Vedic blocks from a pack's `data` (the parsed documents by path, as `parseVedicData` gets them).
 * `only` names the files to read: a chart passes the files of the blocks that are on, so a bad file cannot fail a chart with its block off;
 * the pack loader passes none and checks all three. A file the pack lacks is `null` and is no problem. Every field of `data` is null when
 * there are problems.
 */
export function parseVedicBlocks(
  files: Readonly<Record<string, unknown>>,
  only: readonly VedicBlockFile[] = VEDIC_BLOCK_FILES,
): ChartDataIssues & { data: VedicBlocks } {
  const o = new Issues();
  const f = filesByName(files, only, o);
  const data: VedicBlocks = {
    vargas: f.vargas ? readVargas(f.vargas.file, f.vargas.doc, o) : null,
    ashtakavarga: f.ashtakavarga
      ? readAshtakavarga(f.ashtakavarga.file, f.ashtakavarga.doc, o)
      : null,
    rules: f.rules ? readRulesFile(f.rules.file, f.rules.doc, o) : null,
  };
  return {
    data: o.problems.length === 0 ? data : { vargas: null, ashtakavarga: null, rules: null },
    problems: o.problems,
    warnings: o.warnings,
  };
}
