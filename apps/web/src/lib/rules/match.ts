// What the rules see of one reading, and which of them fire. Derived on each read, never stored (P3).
import {
  castLinesValid,
  matchRules,
  type ReadingDetail,
  type RegroupHalf,
  type RuleInput,
} from '@seshatlas/core';
import type { RulePack } from './load.js';

export function ruleInput(d: ReadingDetail, half?: RegroupHalf): RuleInput {
  const r = d.reading;
  const lines = r.method === 'iching' ? r.cast?.lines : null;
  // The server sends accepted ones only; a pending one must never flag a reading (P10).
  const accepted = new Set(
    d.interpretations.filter((i) => i.status === 'accepted').map((i) => i.id),
  );
  return {
    method: r.method,
    tags: r.tags,
    question_category: r.question_category,
    cast: Array.isArray(lines) && castLinesValid(lines) ? lines : null,
    predictions: d.predictions.filter((p) => accepted.has(p.interpretation_id)),
    ...(half ? { half } : {}),
  };
}

export interface RuleMatch {
  key: string;
  label: Record<string, string>;
  pack: string;
}

export const ruleMatches = (packs: readonly RulePack[], input: RuleInput): RuleMatch[] =>
  packs.flatMap((p) =>
    matchRules(p.rules, input).map((m) => ({
      key: `${p.ref}/${m.id}`,
      label: m.label,
      pack: p.name,
    })),
  );
