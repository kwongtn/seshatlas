// Rectification packs (adapter `rectification`, ADR-0105): `questions.yaml`, `techniques.yaml` and `schools.yaml`, found by file
// name in any folder. Like the chart-data packs (ADR-0052) there is no JSON Schema: the Zod of `rectify/types.ts` is the whole
// grammar, so a pack cannot carry code, a regex, a path, an expression or a URL that is fetched (contracts 4.7 and 11.5).
// Pure and isomorphic. Every refusal is one line naming file and place, at most 40 per list.
import type { z } from 'zod';
import { contentHash, filesByName, Issues, isObj } from '../../providers/chart-data.js';
import {
  HARD_PREDICATE_KINDS,
  HardPredicateSpec,
  type MarginTable,
  PREDICATE_VALUE_KINDS,
  type Question,
  QuestionsFile,
  type SchoolPreset,
  SchoolsFile,
  SoftPredicateSpec,
  SUN_STATE_OPTIONS,
  type Technique,
  TechniquesFile,
} from '../types.js';

export interface PackProblem {
  file: string;
  message: string;
}

/** What the three files hold once they pass: the engine reads exactly this (plus a name and a hash from `buildQuestionPack`). */
export interface ParsedRectifyData {
  questions: Question[];
  techniques: Technique[];
  schools: SchoolPreset[];
  default_school: string | null;
  margins: MarginTable;
}

export const RECTIFY_DATA_FILES = ['questions', 'techniques', 'schools'] as const;
/** The most rules a pack may hold in all (contracts 4.7). Questions and techniques are capped by the Zod. */
export const MAX_RULES = 200;
/** Any string of a pack, in characters. Ids and `source` have their own, smaller caps in the Zod. */
export const MAX_STRING = 1000;
/** Languages the interface has; wording missing in one is a warning (the `en` text is shown instead). */
const UI_LOCALES = ['en', 'zh-CN', 'zh-TW'] as const;

type Path = readonly PropertyKey[];
const where = (p: Path) =>
  p.reduce<string>(
    (s, k) => (typeof k === 'number' ? `${s}[${k}]` : s ? `${s}.${String(k)}` : String(k)),
    '',
  );
const get = (root: unknown, p: Path): unknown =>
  p.reduce<unknown>(
    (v, k) =>
      typeof v === 'object' && v !== null ? (v as Record<PropertyKey, unknown>)[k] : undefined,
    root,
  );
/** Text from a file shown in a message: no control characters, cut short. */
const shown = (s: string) => s.slice(0, 40).replace(/[\p{C}\p{Z}]/gu, '?');
const list = (xs: readonly string[]) =>
  xs
    .slice(0, 5)
    .map((x) => `\`${shown(x)}\``)
    .join(', ') + (xs.length > 5 ? ' and more' : '');

// ------------------------------------------------------------------------------------------------ Zod issues as lines

function zodLines(
  o: Issues,
  file: string,
  root: unknown,
  issues: readonly z.core.$ZodIssue[],
  base: Path = [],
): void {
  for (const i of issues) {
    const path = [...base, ...i.path];
    const at = `\`${where(path) || 'the file'}\``;
    if (i.code === 'invalid_union') {
      // The only union is `predicate` (hard or soft): judge it by its own `kind` for a message that names the real fault.
      const v = get(root, path);
      const kind = isObj(v) ? v.kind : undefined;
      const schema =
        kind === 'technique_rule'
          ? SoftPredicateSpec
          : (HARD_PREDICATE_KINDS as readonly unknown[]).includes(kind)
            ? HardPredicateSpec
            : null;
      if (!schema) {
        o.problem(
          file,
          `${at} is not a predicate kind the format knows (hard: ${HARD_PREDICATE_KINDS.join(', ')}; soft: technique_rule).`,
        );
        continue;
      }
      const r = schema.safeParse(v);
      if (!r.success) zodLines(o, file, root, r.error.issues, path);
    } else if (i.code === 'unrecognized_keys')
      o.problem(file, `${at} has a key the format does not know: ${list(i.keys)}.`);
    else if (i.code === 'invalid_key') o.problem(file, `${at} has a key that is not a valid id.`);
    else o.problem(file, `${at}: ${i.message}.`);
  }
}

/** Every string in a file: printable (a newline and a tab are fine), and not longer than `MAX_STRING`. Breadth first: stable order. */
function scanStrings(doc: unknown, file: string, o: Issues): void {
  const queue: [unknown, string][] = [[doc, '']];
  for (let n = 0; n < queue.length; n++) {
    const [v, p] = queue[n] as [unknown, string];
    const at = `\`${p || 'the file'}\``;
    if (typeof v === 'string') {
      if (v.length > MAX_STRING) o.problem(file, `${at} is longer than ${MAX_STRING} characters.`);
      else if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(v.replace(/[\n\t]/g, ' ')))
        o.problem(file, `${at} has a control or direction character.`);
    } else if (Array.isArray(v)) {
      for (const [i, x] of v.entries()) queue.push([x, `${p}[${i}]`]);
    } else if (isObj(v))
      for (const [k, x] of Object.entries(v)) queue.push([x, p ? `${p}.${shown(k)}` : shown(k)]);
  }
}

// ------------------------------------------------------------------------------------------------ per file

type Found = { file: string; doc: Record<string, unknown> };

/** Languages missing from `field` of the rows, counted: one warning per field and language, not one per row. */
function wordingWarnings(
  o: Issues,
  file: string,
  what: string,
  field: string,
  rows: readonly Record<string, string>[],
): void {
  for (const lang of UI_LOCALES) {
    const n = rows.filter((r) => r[lang] === undefined).length;
    if (n > 0)
      o.warn(
        file,
        `${n} ${what} ha${n === 1 ? 's' : 've'} no \`${field}\` in ${lang}${lang === 'en' ? '' : ' (the English text is shown instead)'}.`,
      );
  }
}

function readQuestions(f: Found, o: Issues): Question[] {
  const r = QuestionsFile.safeParse(f.doc);
  if (!r.success) {
    zodLines(o, f.file, f.doc, r.error.issues);
    return [];
  }
  const qs = r.data.questions;
  const ids = new Set<string>();
  const dup = new Set<string>();
  for (const q of qs) (ids.has(q.id) ? dup : ids).add(q.id);
  if (dup.size > 0) o.problem(f.file, `Two questions share an id: ${list([...dup])}.`);
  qs.forEach((q, i) => {
    const at = `questions[${i}]`;
    for (const key of ['answered', 'unanswered'] as const) {
      const unknown = (q.applies_when?.[key] ?? []).filter((id) => !ids.has(id));
      if (unknown.length > 0)
        o.problem(
          f.file,
          `\`${at}.applies_when.${key}\` names a question the pack does not have: ${list(unknown)}.`,
        );
    }
    for (const field of ['text', 'why'] as const) {
      const words = Object.values(q[field]);
      if (words.length === 0 || words.some((s) => s.trim() === ''))
        o.problem(f.file, `\`${at}.${field}\` needs wording in at least one language, none empty.`);
    }
    // `options` are the choices of a `choice` value; no other value kind has any.
    const kind = q.predicate.kind;
    const takesChoice =
      kind !== 'technique_rule' &&
      (PREDICATE_VALUE_KINDS[kind] as readonly string[]).includes('choice');
    if (q.options !== undefined) {
      if (!takesChoice)
        o.problem(
          f.file,
          `\`${at}.options\`: a \`${kind}\` question has no choice among its values.`,
        );
      else if (q.options.length === 0 || new Set(q.options).size !== q.options.length)
        o.problem(f.file, `\`${at}.options\` must list each choice once, at least one.`);
      else {
        const outside = q.options.filter(
          (x) => !(SUN_STATE_OPTIONS as readonly string[]).includes(x),
        );
        if (outside.length > 0)
          o.problem(
            f.file,
            `\`${at}.options\` has choices a \`${kind}\` question does not take: ${list(outside)} (allowed: ${SUN_STATE_OPTIONS.join(', ')}).`,
          );
      }
    }
    if (
      q.predicate.kind === 'sun_state' &&
      q.predicate.dark_below_deg >= q.predicate.light_above_deg
    )
      o.problem(
        f.file,
        `\`${at}.predicate\`: \`dark_below_deg\` must be lower than \`light_above_deg\`.`,
      );
  });
  wordingWarnings(
    o,
    f.file,
    'questions',
    'text',
    qs.map((q) => q.text),
  );
  wordingWarnings(
    o,
    f.file,
    'questions',
    'why',
    qs.map((q) => q.why),
  );
  return qs;
}

function readTechniques(f: Found, o: Issues): Technique[] {
  const r = TechniquesFile.safeParse(f.doc);
  if (!r.success) {
    zodLines(o, f.file, f.doc, r.error.issues);
    return [];
  }
  const ts = r.data.techniques;
  const ids = new Set<string>();
  const dup = new Set<string>();
  for (const t of ts) (ids.has(t.id) ? dup : ids).add(t.id);
  if (dup.size > 0) o.problem(f.file, `Two techniques share an id: ${list([...dup])}.`);
  const rules = ts.reduce((n, t) => n + t.rules.length, 0);
  if (rules > MAX_RULES)
    o.problem(f.file, `The pack holds ${rules} rules; the most is ${MAX_RULES}.`);
  ts.forEach((t, i) => {
    if (!t.kind.startsWith(`${t.tradition}.`))
      o.problem(
        f.file,
        `\`techniques[${i}]\`: \`kind\` ${t.kind} does not belong to \`tradition\` ${t.tradition}.`,
      );
    const seen = new Set<string>();
    const again = new Set<string>();
    for (const rule of t.rules) (seen.has(rule.id) ? again : seen).add(rule.id);
    if (again.size > 0)
      o.problem(f.file, `\`techniques[${i}]\` has two rules with one id: ${list([...again])}.`);
  });
  wordingWarnings(
    o,
    f.file,
    'techniques',
    'name',
    ts.map((t) => t.name),
  );
  wordingWarnings(
    o,
    f.file,
    'rules',
    'label',
    ts.flatMap((t) => t.rules.map((x) => x.label)),
  );
  return ts;
}

function readSchools(
  f: Found,
  o: Issues,
): { schools: SchoolPreset[]; default_school: string | null; margins: MarginTable } {
  const r = SchoolsFile.safeParse(f.doc);
  if (!r.success) {
    zodLines(o, f.file, f.doc, r.error.issues);
    return { schools: [], default_school: null, margins: {} };
  }
  const schools = Object.entries(r.data.schools).map(([id, s]) => ({ id, ...s }));
  let default_school: string | null = schools[0]?.id ?? null;
  if (r.data.default !== undefined) {
    if (schools.some((s) => s.id === r.data.default)) default_school = r.data.default;
    else o.problem(f.file, '`default` must name a school defined in the same file.');
  }
  return { schools, default_school, margins: r.data.margins ?? {} };
}

// ------------------------------------------------------------------------------------------------ public

/**
 * Reads the pack's `data` files (`LoadedMethod.data`, path -> parsed YAML or JSON). A pack may ship any subset of the three
 * files. `data` is null when `problems` is not empty; `warnings` never block (wording missing in a language, a soft question
 * whose technique or rule the pack lacks).
 */
export function parseRectifyData(files: Readonly<Record<string, unknown>>): {
  data: ParsedRectifyData | null;
  problems: PackProblem[];
  warnings: PackProblem[];
} {
  const o = new Issues();
  const f = filesByName(files, RECTIFY_DATA_FILES, o);
  for (const x of Object.values(f)) if (x) scanStrings(x.doc, x.file, o);
  const questions = f.questions ? readQuestions(f.questions, o) : [];
  const techniques = f.techniques ? readTechniques(f.techniques, o) : [];
  const { schools, default_school, margins } = f.schools
    ? readSchools(f.schools, o)
    : { schools: [], default_school: null, margins: {} };
  // A soft question names a technique and a rule; the pack may be split over files and packs, so a miss only warns.
  if (f.questions) {
    const rules = new Map(techniques.map((t) => [t.id, new Set(t.rules.map((x) => x.id))]));
    for (const q of questions) {
      if (q.predicate.kind !== 'technique_rule') continue;
      const mine = rules.get(q.predicate.technique);
      if (!mine)
        o.warn(
          f.questions.file,
          `Question \`${q.id}\` names the technique \`${q.predicate.technique}\`, which this pack lacks.`,
        );
      else if (q.predicate.rule !== undefined && !mine.has(q.predicate.rule))
        o.warn(
          f.questions.file,
          `Question \`${q.id}\` names the rule \`${q.predicate.rule}\`, which technique \`${q.predicate.technique}\` lacks.`,
        );
    }
  }
  if (!f.questions && !f.techniques && !f.schools && o.problems.length === 0)
    o.problem(
      Object.keys(files)[0] ?? '',
      `The pack has none of the rectification data files (${RECTIFY_DATA_FILES.join(', ')}).`,
    );
  if (o.problems.length > 0) return { data: null, problems: o.problems, warnings: o.warnings };
  return {
    data: { questions, techniques, schools, default_school, margins },
    problems: [],
    warnings: o.warnings,
  };
}

/** Problems and warnings of a rectification pack's data, for the pack loader (the same shape as `ziweiDataIssues`). */
export function rectifyDataIssues(files: Readonly<Record<string, unknown>>): {
  problems: PackProblem[];
  warnings: PackProblem[];
} {
  const { problems, warnings } = parseRectifyData(files);
  return { problems, warnings };
}

/** 16 hex characters over the three data files only (a mapping read from YAML or JSON gives the same hash). */
export function rectifyPackHash(files: Readonly<Record<string, unknown>>): string {
  const f = filesByName(files, RECTIFY_DATA_FILES, new Issues());
  return contentHash(
    Object.fromEntries(Object.entries(f).flatMap(([k, v]) => (v ? [[k, v.doc]] : []))),
  );
}
