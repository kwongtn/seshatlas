import type { PredictionStatus } from '../domain/enums.js';
import type { RegroupHalf, TrigramKey } from '../methods/iching-regroup.js';

type OneOrMany<T> = T | T[];

export interface ReadingTerm {
  method?: string;
  tags?: string[];
  tags_any?: string[];
  question_category?: OneOrMany<string>;
}
export interface IChingTerm {
  primary?: OneOrMany<number>;
  relating?: OneOrMany<number>;
  nuclear?: OneOrMany<number>;
  hexagram?: OneOrMany<number>;
  trigram?: OneOrMany<TrigramKey>;
  regroup?: OneOrMany<number>;
  changing?: OneOrMany<number>;
  changing_count?: number;
}
export interface PredictionTerm {
  status?: OneOrMany<PredictionStatus>;
  contains?: string;
}

export type RuleCondition =
  | { all: RuleCondition[] }
  | { any: RuleCondition[] }
  | { not: RuleCondition }
  | { reading: ReadingTerm }
  | { iching: IChingTerm }
  | { prediction: PredictionTerm };

export interface Rule {
  id: string;
  label: Record<string, string>;
  when: RuleCondition;
}

/** One data file of a `rules` pack. */
export interface RulesData {
  schema: 'seshatlas/method-data/v1';
  method: 'rules';
  rules: Rule[];
}

/** What the rules see of one reading. */
export interface RuleInput {
  method: string;
  tags: readonly string[];
  question_category: string | null;
  /** Six values from 6 to 9, bottom line first; null without an I Ching cast. */
  cast: readonly number[] | null;
  /** Only those of accepted interpretations (P10): the matcher cannot tell, the caller filters. */
  predictions: readonly { status: string; text: string }[];
  /** The half `regroup` uses when changing lines are in both. */
  half?: RegroupHalf;
}
