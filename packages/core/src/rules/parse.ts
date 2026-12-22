// Loader check of a `rules` pack's data (docs/ideas/rules-packs.md): untrusted YAML, so every key and type is checked and
// an unknown one is refused, never ignored. One problem per fault, with a JSON pointer; never throws.
import { Locale, TagName } from '../domain/common.js';
import { PredictionStatus } from '../domain/enums.js';
import { type DataProblem, isObj } from '../methods/iching-data.js';
import { TRIGRAM_KEYS } from '../methods/iching-regroup.js';
import type { Rule } from './types.js';

const MAX_RULES = 200;
const MAX_LIST = 64;
const MAX_DEPTH = 4;
const MAX_PROBLEMS = 100;

type Add = (at: string, message: string) => void;
type Check = (v: unknown, at: string, add: Add) => void;

const show = (s: string) => `\`${s.length > 40 ? `${s.slice(0, 40)}...` : s}\``;
const chars = (v: unknown, max: number) =>
  typeof v === 'string' && v.length > 0 && [...v].length <= max;
const int = (v: unknown, min: number, max: number) =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

function list(v: unknown[], at: string, add: Add, each: Check): void {
  if (v.length === 0) add(at, 'the list is empty.');
  else if (v.length > MAX_LIST) add(at, `the list is longer than ${MAX_LIST}.`);
  else for (const [i, x] of v.entries()) each(x, `${at}/${i}`, add);
}

const one =
  (ok: (v: unknown) => boolean, message: string): Check =>
  (v, at, add) => {
    if (!ok(v)) add(at, message);
  };
const listOf =
  (each: Check): Check =>
  (v, at, add) => {
    if (Array.isArray(v)) list(v, at, add, each);
    else add(at, 'must be a list.');
  };
const oneOrList =
  (each: Check): Check =>
  (v, at, add) => {
    if (Array.isArray(v)) list(v, at, add, each);
    else each(v, at, add);
  };

const hexagrams = oneOrList(
  one((v) => int(v, 1, 64), 'a hexagram is a whole number from 1 to 64.'),
);
const tags = listOf(
  one((v) => TagName.safeParse(v).success, 'not a tag name (1 to 64 characters, no comma or #).'),
);

const TERMS: Record<string, Record<string, Check>> = {
  reading: {
    method: one((v) => chars(v, 64), 'must be a method id.'),
    tags,
    tags_any: tags,
    question_category: oneOrList(one((v) => chars(v, 200), 'must be 1 to 200 characters of text.')),
  },
  iching: {
    primary: hexagrams,
    relating: hexagrams,
    nuclear: hexagrams,
    hexagram: hexagrams,
    regroup: hexagrams,
    trigram: oneOrList(
      one(
        (v) => (TRIGRAM_KEYS as readonly unknown[]).includes(v),
        `a trigram is one of ${TRIGRAM_KEYS.join(' ')}.`,
      ),
    ),
    changing: oneOrList(one((v) => int(v, 1, 6), 'a line position is a whole number from 1 to 6.')),
    changing_count: one((v) => int(v, 0, 6), 'must be a whole number from 0 to 6.'),
  },
  prediction: {
    status: oneOrList(
      one(
        (v) => PredictionStatus.safeParse(v).success,
        `a status is one of ${PredictionStatus.options.join(' ')}.`,
      ),
    ),
    contains: one((v) => chars(v, 100), 'must be 1 to 100 characters of text.'),
  },
};

function condition(v: unknown, at: string, add: Add, depth: number): void {
  if (depth > MAX_DEPTH) {
    add(at, `the condition is deeper than ${MAX_DEPTH} levels.`);
    return;
  }
  if (!isObj(v)) {
    add(at, 'a condition is a table with one operator or term.');
    return;
  }
  const [op, ...more] = Object.keys(v);
  if (op === undefined || more.length) {
    add(at, 'a condition has exactly one of all, any, not, reading, iching, prediction.');
    return;
  }
  const inner = v[op];
  const here = `${at}/${op}`;
  if (op === 'not') {
    condition(inner, here, add, depth + 1);
    return;
  }
  if (op === 'all' || op === 'any') {
    if (!Array.isArray(inner)) {
      add(here, 'must be a list of conditions.');
      return;
    }
    list(inner, here, add, (x, p) => condition(x, p, add, depth + 1));
    return;
  }
  const keys = Object.hasOwn(TERMS, op) ? TERMS[op] : undefined;
  if (!keys) {
    add(at, `unknown key ${show(op)}.`);
    return;
  }
  if (!isObj(inner) || Object.keys(inner).length === 0) {
    add(here, 'a term is a table with at least one key.');
    return;
  }
  for (const [k, x] of Object.entries(inner)) {
    const check = Object.hasOwn(keys, k) ? keys[k] : undefined;
    if (check) check(x, `${here}/${k}`, add);
    else add(here, `unknown key ${show(k)}.`);
  }
}

function unknownKeys(o: Record<string, unknown>, known: string[], at: string, add: Add): void {
  for (const k of Object.keys(o)) if (!known.includes(k)) add(at, `unknown key ${show(k)}.`);
}

function rule(v: unknown, at: string, add: Add, ids: Set<string>): void {
  if (!isObj(v)) {
    add(at, 'a rule is a table with id, label and when.');
    return;
  }
  unknownKeys(v, ['id', 'label', 'when'], at, add);
  const { id, label, when } = v;
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(id))
    add(`${at}/id`, 'an id is 1 to 63 of a-z, 0-9 and -, not starting with -.');
  else if (ids.has(id)) add(`${at}/id`, `the id ${show(id)} is repeated.`);
  else ids.add(id);
  const entries = isObj(label) ? Object.entries(label) : [];
  if (
    entries.length < 1 ||
    entries.length > 8 ||
    !entries.every(([locale, text]) => Locale.safeParse(locale).success && chars(text, 120))
  )
    add(`${at}/label`, 'a label is 1 to 8 locales, each with 1 to 120 characters.');
  condition(when, `${at}/when`, add, 1);
}

/** The data files of a loaded `rules` pack, checked: the rules in file order (none when anything is wrong) and the faults. */
export function parseRules(data: Readonly<Record<string, unknown>>): {
  rules: Rule[];
  problems: DataProblem[];
} {
  const problems: DataProblem[] = [];
  const rules: Rule[] = [];
  // One set for the whole pack: the web reads the files merged, where a repeated id in two files is a repeat too.
  const ids = new Set<string>();
  let count = 0;
  for (const [file, doc] of Object.entries(data)) {
    // A file with `rules` but a mistyped `method` is refused, not skipped.
    if (!isObj(doc) || (doc.method !== 'rules' && !Object.hasOwn(doc, 'rules'))) continue;
    const add: Add = (at, message) => {
      if (problems.length < MAX_PROBLEMS) problems.push({ file, message: `${at}: ${message}` });
    };
    unknownKeys(doc, ['schema', 'method', 'rules'], '/', add);
    if (doc.schema !== 'seshatlas/method-data/v1')
      add('/schema', 'must be seshatlas/method-data/v1.');
    if (doc.method !== 'rules') add('/method', 'must be rules.');
    if (!Array.isArray(doc.rules)) {
      add('/rules', 'must be a list of rules.');
      continue;
    }
    count += doc.rules.length;
    if (count > MAX_RULES) {
      add('/rules', `a pack holds at most ${MAX_RULES} rules.`);
      continue;
    }
    doc.rules.forEach((r, i) => {
      rule(r, `/rules/${i}`, add, ids);
      rules.push(r as Rule);
    });
  }
  return { rules: problems.length ? [] : rules, problems };
}

export const rulesProblems = (
  data: Record<string, unknown>,
): { message: string; file?: string }[] => parseRules(data).problems;

/** The validated rules of a pack's loaded data; none when the data has a fault. */
export const rulesOf = (data: Record<string, unknown>): Rule[] => parseRules(data).rules;

/**
 * The validated rules of the data that `GET /api/methods/:ref/data` serves: `mergeMethodData` joins the lists of all the
 * data files into one object and drops `schema` and `method`, so `rulesOf` cannot read it. None when anything is wrong.
 */
export const rulesOfMerged = (merged: unknown): Rule[] =>
  isObj(merged) && Array.isArray(merged.rules)
    ? rulesOf({
        merged: { schema: 'seshatlas/method-data/v1', method: 'rules', rules: merged.rules },
      })
    : [];
