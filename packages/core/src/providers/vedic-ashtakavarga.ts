// Ashtakavarga and rule-held lines of the `vedic` provider (SPEC §12.13, MM.5d): two pure evaluators over numbers the chart already holds.
// No ephemeris call, no clock, no `node:` import. Names and numbers only (P2): a count is a count, a rule that held is a line of
// geometry, and nothing here says what either means; the tradition's pattern names are not in the code or in the pack.
//
// Sign base: rashi INDICES, 0 = Mesha, the base of `Cell.rashi` in `vedic-kernel.ts` (as `vedic-vargas.ts`); a house is 1 to 12 and is
// counted inclusively, by whole signs: house 1 is the reference's own sign.

import type { I18nName } from './chart-data.js';
import type { VedicGraha } from './chart-data-vedic.js';
import { NINE_GRAHAS } from './vedic-vargas.js';

// ---- the points table (Bhinnashtakavarga and the Sarva column) ----

/** The eight targets and the eight sources of a table: the seven grahas from the Sun to Saturn, then the Ascendant. */
export const AV_IDS = [
  'sun',
  'moon',
  'mars',
  'mercury',
  'jupiter',
  'venus',
  'saturn',
  'lagna',
] as const;
export type AvId = (typeof AV_IDS)[number];

export interface AshtakavargaTable {
  id: string;
  name?: I18nName;
  source?: string;
  /** The id of the table whose rows this one replaces (one level only). */
  base?: string;
  /** The number of houses (points) of each target over its eight sources, in `AV_IDS` order: the loader checks the lists against it. */
  totals: number[];
  /** `lists[t][c]`: the houses (1 to 12, increasing) from source `c` that give target `t` a point. Always complete (a `base` is resolved). */
  lists: number[][][];
}
/** The parsed `ashtakavarga.yaml` (`parseVedicBlocks`, `vedic-blocks-data.ts`). */
export interface AshtakavargaData {
  /** The content hash of the file (it enters the cache key only while the block is on). */
  hash: string;
  default: string;
  tables: AshtakavargaTable[];
}

export interface Ashtakavarga {
  /** `points[t][i]`: the count of target `t` in the rashi `i`, Mesha first; targets in `AV_IDS` order, the Ascendant last. */
  points: number[][];
  /** The twelve sums of the seven grahas (the Ascendant's counts are not added). */
  sav: number[];
}

/**
 * The counts of a table for a chart: `rashis` is the rashi index of each source in `AV_IDS` order (the Ascendant last). For a target `t`,
 * each source `c` in the rashi `s` gives one point to the rashi `(s + h - 1) mod 12` for every house `h` of `lists[t][c]`; the source's
 * own rashi is house 1 (contributor-inclusive). No total of a row, no grand total and no threshold is made here.
 */
export function ashtakavarga(
  table: Pick<AshtakavargaTable, 'lists'>,
  rashis: readonly number[],
): Ashtakavarga {
  const points = table.lists.map((bySource) => {
    const row = new Array<number>(12).fill(0);
    bySource.forEach((houses, c) => {
      for (const h of houses) {
        const i = ((rashis[c] as number) + h - 1) % 12;
        row[i] = (row[i] as number) + 1;
      }
    });
    return row;
  });
  const sav = Array.from({ length: 12 }, (_, i) =>
    points.slice(0, 7).reduce((sum, row) => sum + (row[i] as number), 0),
  );
  return { points, sav };
}

// ---- the rule-held lines ----

export const RULE_KINDS = ['house-from', 'all-in-arc'] as const;
/** What a house-from rule counts from: the Ascendant (needs the place), the Moon or Venus (read no place). Closed. */
export const RULE_REFERENCES = ['lagna', 'moon', 'venus'] as const;
export type RuleReference = (typeof RULE_REFERENCES)[number];
/** The nodes whose arc an all-in-arc rule tests. */
export const RULE_ARCS = ['rahu', 'ketu'] as const;
export type RuleArc = (typeof RULE_ARCS)[number];
/** The signs counted from a node, inclusive, that an arc covers (the code reads no other count). */
export const ARC_SIGNS = 7;

interface RuleBase {
  id: string;
  name?: I18nName;
  /** A short citation (at most 80 characters) that the render prints. */
  cite: string;
  source?: string;
}
/** A graha counted from the sign of each reference; it held for a reference when that house is one of `houses`. `instant: 'as-of'` reads the subject at the chart's as-of instant instead of at birth. */
export interface HouseFromRule extends RuleBase {
  kind: 'house-from';
  subject: VedicGraha;
  references: RuleReference[];
  houses: number[];
  instant?: 'as-of';
}
/** It held for a node when every subject lies in the `signs` signs counted inclusively from the sign of that node (whole signs, not degrees). */
export interface ArcRule extends RuleBase {
  kind: 'all-in-arc';
  subjects: VedicGraha[];
  arcs: RuleArc[];
  signs: typeof ARC_SIGNS;
}
export type HeldRuleRow = HouseFromRule | ArcRule;
export interface RuleSet {
  id: string;
  name?: I18nName;
  source?: string;
  /** Ids of rules, in the order they are searched. */
  rules: string[];
}
/** The parsed `rules.yaml` (`parseVedicBlocks`, `vedic-blocks-data.ts`). */
export interface RulesData {
  /** The content hash of the file (it enters the cache key only while the block is on). */
  hash: string;
  default_set: string;
  rules: HeldRuleRow[];
  sets: RuleSet[];
}

export type NotSearchedReason = 'location_required' | 'place_withheld' | 'ephemeris_not_loaded';
export interface RuleHeldInput {
  /** The rashi index of each of the nine grahas at birth (the nodes as the chart's `node` option made them). */
  rashis: Readonly<Record<VedicGraha, number>>;
  /** The Ascendant's rashi index, or why the place is not available. */
  lagna: { rashi: number } | { reason: 'location_required' | 'place_withheld' };
  /** The as-of instant (written once, in its `T` form) and the rashi index at that instant of the grahas an `as-of` rule needs, or why it cannot be computed. */
  asOf?:
    | { at: string; rashis: Partial<Record<VedicGraha, number>> }
    | { reason: 'ephemeris_not_loaded' };
}
export type Held =
  | {
      rule: string;
      kind: 'house-from';
      subject: VedicGraha;
      reference: RuleReference;
      house: number;
      /** The as-of instant, on an entry of an `as-of` rule only. */
      as_of?: string;
    }
  | { rule: string; kind: 'all-in-arc'; arc: RuleArc };
export interface RuleHeld {
  set: string;
  /** The ids of the rules the set holds, in its order. */
  searched: string[];
  /** One entry for each rule and reference that held, in the order of the set and of the references; a rule that did not hold has none and nothing is counted. */
  held: Held[];
  not_searched: { rule: string; reference: RuleReference; reason: NotSearchedReason }[];
}

/** The house (1 to 12) of a rashi counted inclusively from another. */
export const houseFrom = (rashi: number, reference: number): number =>
  ((rashi - reference + 12) % 12) + 1;

const setOf = (data: RulesData, id: string | null | undefined) =>
  data.sets.find((s) => s.id === (id ?? data.default_set));

/** The distinct grahas that the `as-of` rules of a set read at the as-of instant (Saturn in the built-in sets), so a caller computes only those bodies. */
export function asOfSubjects(data: RulesData, setId?: string | null): VedicGraha[] {
  const out = new Set<VedicGraha>();
  for (const id of setOf(data, setId)?.rules ?? []) {
    const r = data.rules.find((x) => x.id === id);
    if (r?.kind === 'house-from' && r.instant === 'as-of') out.add(r.subject);
  }
  return NINE_GRAHAS.filter((g) => out.has(g));
}

/**
 * The rules of a set that hold for a chart (the pack's default set when none is named; one the pack lacks is `ok: false`, the caller's
 * OPTION_INVALID). Geometry only: a reference that needs the place is not searched without it, the Moon, Venus and the arc are searched
 * whatever the place gate says, and an `as-of` rule whose instant cannot be computed is not searched.
 */
export function ruleHeld(
  data: RulesData,
  setId: string | null | undefined,
  input: RuleHeldInput,
): ({ ok: true } & RuleHeld) | { ok: false; reason: 'rule_set_unknown' } {
  const set = setOf(data, setId);
  if (!set) return { ok: false, reason: 'rule_set_unknown' };
  const held: Held[] = [];
  const notSearched: RuleHeld['not_searched'] = [];
  const rules = set.rules.flatMap((id) => data.rules.find((r) => r.id === id) ?? []);
  for (const rule of rules) {
    if (rule.kind === 'all-in-arc') {
      for (const arc of rule.arcs) {
        const node = input.rashis[arc];
        if (rule.subjects.every((g) => (input.rashis[g] - node + 12) % 12 < rule.signs))
          held.push({ rule: rule.id, kind: rule.kind, arc });
      }
      continue;
    }
    const asOf = rule.instant === 'as-of' ? input.asOf : undefined;
    const at = asOf && 'at' in asOf ? asOf.rashis[rule.subject] : undefined;
    const subject = rule.instant === 'as-of' ? at : input.rashis[rule.subject];
    for (const reference of rule.references) {
      const ref =
        reference !== 'lagna'
          ? input.rashis[reference]
          : 'rashi' in input.lagna
            ? input.lagna.rashi
            : input.lagna.reason;
      if (typeof ref === 'string') notSearched.push({ rule: rule.id, reference, reason: ref });
      else if (subject === undefined)
        notSearched.push({ rule: rule.id, reference, reason: 'ephemeris_not_loaded' });
      else {
        const house = houseFrom(subject, ref);
        if (rule.houses.includes(house))
          held.push({
            rule: rule.id,
            kind: rule.kind,
            subject: rule.subject,
            reference,
            house,
            ...(asOf && 'at' in asOf && { as_of: asOf.at }),
          });
      }
    }
  }
  return { ok: true, set: set.id, searched: [...set.rules], held, not_searched: notSearched };
}
