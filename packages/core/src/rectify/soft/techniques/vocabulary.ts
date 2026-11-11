// MRE soft/techniques: the ids a rule's `significators` may use, per tradition (brief SO1, ADR-0110).
// The Zod of `rectify/types.ts` only says a significator is a plain id; the techniques of SO2 to SO4 can read only these, so a
// rule with another id is refused here instead of being skipped silently. The ids are opaque names: the app never says what they mean (P2).
import type { SOFT_TRADITIONS, Technique } from '../../types.js';

type Tradition = (typeof SOFT_TRADITIONS)[number];

export const SIGNIFICATOR_VOCABULARY = {
  // Sun to Pluto only (`ephemeris.astronomy`); the angles are the four of the natal chart. A rule lists the aspects it counts.
  western: {
    planet: [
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
    ],
    angle: ['asc', 'dsc', 'mc', 'ic'],
    aspect: ['conjunction', 'opposition', 'square', 'trine', 'sextile'],
  },
  // The twelve palaces of the 紫微 chart, by their usual English short names.
  ziwei: {
    palace: [
      'life',
      'siblings',
      'spouse',
      'children',
      'wealth',
      'health',
      'travel',
      'friends',
      'career',
      'property',
      'fortune',
      'parents',
    ],
  },
  // The ten 十神 of the flow year's or luck period's stem against the day master; `gender` is a condition on the rule, not a star.
  bazi: {
    ten_god: [
      'friend',
      'rob_wealth',
      'eating_god',
      'hurting_officer',
      'indirect_wealth',
      'direct_wealth',
      'seven_killings',
      'direct_officer',
      'indirect_seal',
      'direct_seal',
    ],
    gender: ['female', 'male'],
  },
} as const satisfies Record<Tradition, Record<string, readonly string[]>>;

/** The namespaces a rule must name at least once (a rule with only `aspect:` ids has nothing to test). */
const REQUIRED = {
  western: ['planet', 'angle'],
  ziwei: ['palace'],
  bazi: ['ten_god'],
} as const satisfies Record<Tradition, readonly string[]>;

/** `planet:venus` -> `{ ns: 'planet', name: 'venus' }`; null when there is no colon. */
export function parseSignificator(id: string): { ns: string; name: string } | null {
  const i = id.indexOf(':');
  return i <= 0 ? null : { ns: id.slice(0, i), name: id.slice(i + 1) };
}

/**
 * What is wrong with the rules of a technique, one line each (rule ids and significator ids only: pack data, never case data).
 * Empty means every rule can be read by the technique code of its tradition.
 */
export function techniqueIssues(t: Pick<Technique, 'tradition' | 'rules'>): string[] {
  const vocab: Record<string, readonly string[]> = SIGNIFICATOR_VOCABULARY[t.tradition];
  const out: string[] = [];
  for (const rule of t.rules) {
    const seen = new Set<string>();
    for (const id of rule.significators) {
      const s = parseSignificator(id);
      if (!s || !vocab[s.ns]) out.push(`rule ${rule.id}: ${id} is not a ${t.tradition} id`);
      else if (!vocab[s.ns]?.includes(s.name))
        out.push(`rule ${rule.id}: ${id} is not in the ${t.tradition} list for ${s.ns}`);
      else seen.add(s.ns);
    }
    for (const ns of REQUIRED[t.tradition])
      if (!seen.has(ns)) out.push(`rule ${rule.id}: no ${ns} id`);
    // An id listed twice would be counted twice.
    if (new Set(rule.significators).size !== rule.significators.length)
      out.push(`rule ${rule.id}: an id is listed twice`);
  }
  return out;
}
