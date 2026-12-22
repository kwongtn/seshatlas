// Which rules fire for one reading. Computed on read, never stored (P3); a match is a fact, not a meaning (P2).
import { TagName } from '../domain/common.js';
import { TRIGRAM_BITS } from '../methods/iching-data.js';
import { hexagramNumber } from '../methods/iching-order.js';
import { castHexagrams, regroup, TRIGRAM_KEYS } from '../methods/iching-regroup.js';
import type {
  IChingTerm,
  PredictionTerm,
  ReadingTerm,
  Rule,
  RuleCondition,
  RuleInput,
} from './types.js';

interface Facts {
  primary: number;
  nuclear: number;
  relating: number | null;
  /** Upper and lower trigrams of every role. */
  trigrams: Set<string>;
  regroup: number[];
  changing: number[];
}

function factsOf(input: RuleInput): Facts | null {
  const cast = input.cast && castHexagrams(input.cast);
  if (!input.cast || !cast) return null;
  const number = (bits: string) => hexagramNumber('king-wen', bits) as number;
  const again = regroup(input.cast, input.half ? { half: input.half } : {});
  return {
    primary: number(cast.primary),
    nuclear: number(cast.nuclear),
    relating: cast.relating === null ? null : number(cast.relating),
    trigrams: new Set(
      [cast.primary, cast.nuclear, cast.relating].flatMap((h) =>
        h === null
          ? []
          : [h.slice(0, 3), h.slice(3)].map((t) => TRIGRAM_KEYS[TRIGRAM_BITS.indexOf(t)] as string),
      ),
    ),
    regroup: again.ok ? again.rows.map((r) => r.number) : [],
    changing: cast.changing,
  };
}

const many = <T>(v: T | T[]): T[] => (Array.isArray(v) ? v : [v]);
const fold = (s: string) => s.normalize('NFC').toLowerCase();
const tag = (s: string) => TagName.safeParse(s).data ?? s;

function reading(t: ReadingTerm, input: RuleInput): boolean {
  const have = new Set(input.tags.map(tag));
  return (
    (t.method === undefined || t.method === input.method) &&
    (t.tags === undefined || t.tags.every((x) => have.has(tag(x)))) &&
    (t.tags_any === undefined || t.tags_any.some((x) => have.has(tag(x)))) &&
    (t.question_category === undefined ||
      many(t.question_category).some((x) => x === input.question_category))
  );
}

function iching(t: IChingTerm, f: Facts): boolean {
  const among = (want: number | number[] | undefined, have: (number | null)[]) =>
    want === undefined || many(want).some((n) => have.includes(n));
  return (
    among(t.primary, [f.primary]) &&
    among(t.nuclear, [f.nuclear]) &&
    among(t.relating, [f.relating]) &&
    among(t.hexagram, [f.primary, f.nuclear, f.relating]) &&
    among(t.regroup, f.regroup) &&
    (t.trigram === undefined || many(t.trigram).some((k) => f.trigrams.has(k))) &&
    (t.changing === undefined || many(t.changing).every((p) => f.changing.includes(p))) &&
    (t.changing_count === undefined || t.changing_count === f.changing.length)
  );
}

/** Any one prediction satisfies every key. */
function prediction(t: PredictionTerm, input: RuleInput): boolean {
  return input.predictions.some(
    (p) =>
      (t.status === undefined || (many(t.status) as string[]).includes(p.status)) &&
      (t.contains === undefined || fold(p.text).includes(fold(t.contains))),
  );
}

function holds(c: RuleCondition, input: RuleInput, facts: Facts | null): boolean {
  if ('all' in c) return c.all.every((x) => holds(x, input, facts));
  if ('any' in c) return c.any.some((x) => holds(x, input, facts));
  if ('not' in c) return !holds(c.not, input, facts);
  if ('reading' in c) return reading(c.reading, input);
  if ('iching' in c) return facts !== null && iching(c.iching, facts);
  return prediction(c.prediction, input);
}

/** The rules that fire for `input`, in the order given. `rules` must have passed `rulesOf`. */
export function matchRules(rules: readonly Rule[], input: RuleInput): Rule[] {
  const facts = factsOf(input);
  return rules.filter((r) => holds(r.when, input, facts));
}
