// Test helper (not exported by the package): the draft pack of docs/handoffs/mm-3c-status.md section 7 (numerology-default) as embedded
// YAML, with the two school descriptions shortened to the 200 characters that the shared chart-data parser allows (the status text
// is longer, so a pack folder must carry the shorter one). The core tests read this, so they do not wait for the pack folder; the
// pack-folder test in `chart-data-numerology.test.ts` holds the real folder equal to it apart from the notes and descriptions.
// MM.3c phase 1: the folder is the built-in pack when it exists, else the hold folder named by MM3C_HOLD (phase 2 drops the fallback).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { BUILTIN } from './chart-data-test-util.js';

export const NUMEROLOGY_YAML: Record<string, string> = {
  schools: `# numerology-default/schools.yaml
# Each school names one letter table, one set of master numbers and the conventions that are not options. A value the person set in Settings wins over the school (12.8).
schema: seshatlas/numerology-schools/v1
default: pythagorean
schools:
  pythagorean:
    name: { en: "Pythagorean" }
    description: { en: "Pythagorean letter table; masters 11, 22 and 33; Y a consonant; life path from the reduced parts; debt from the compound; personal cycles in one digit; bridges LP-EX and SU-PE." }
    source: "The conventions that two open-source calculators share (amercans/pythagorean-numerology, MIT; gr8monk3ys/numerology, GPL-3.0, numbers only) and the table of Balliett 1908. The choices of 33, of the life path method and of the debt scope are owner questions 4, 5 and 7."
    letters: pythagorean
    masters: three
    y_rule: consonant
    life_path_method: reduce-parts
    debt_scope: compound
    cycle_masters: none
    bridges: lp-ex-su-pe
  chaldean:
    name: { en: "Chaldean" }
    description: { en: "Chaldean letter table; no master number is kept and the compound is shown beside each number; the other conventions as Pythagorean." }
    source: "The Chaldean table of three calculators and one web page; the compound and the root of Cheiro's book (a later impression, facts only). No source read states a master rule or a date rule for this school; the other conventions are copied from the Pythagorean school and are the pack's, not the tradition's (owner questions 4 and 10)."
    letters: chaldean
    masters: none
    y_rule: consonant
    life_path_method: reduce-parts
    debt_scope: compound
    cycle_masters: none
    bridges: lp-ex-su-pe
`,
  letters: `# numerology-default/letters.yaml
# The value of each letter A to Z in two schools. Keys are lower-case letters (the id pattern). Y is not in \`vowels\`: the option \`y_rule\` adds it. W is never a vowel.
schema: seshatlas/numerology-letters/v1
tables:
  pythagorean:
    name: { en: "Pythagorean: A to I, J to R, S to Z" }
    source: "L. Dow Balliett, The Philosophy of Numbers; their tone and colors (1908, public domain), the grid printed on p.17 (123456789 over abcdefghi, jklmnopqr, stuvwxyz); the same 26 values in amercans/pythagorean-numerology (MIT), gr8monk3ys/numerology (GPL-3.0, numbers only) and LanderTome/numerologyCalculator (source-available, numbers only), read 2026-11-26. Y is 7. A test checks the table against the grid: the value of the letter at index i, counted from 0, is (i mod 9) + 1."
    range: { min: 1, max: 9 }
    vowels: [a, e, i, o, u]
    values: { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, h: 8, i: 9, j: 1, k: 2, l: 3, m: 4, n: 5, o: 6, p: 7, q: 8, r: 9, s: 1, t: 2, u: 3, v: 4, w: 5, x: 6, y: 7, z: 8 }
  chaldean:
    name: { en: "Chaldean: no letter is 9" }
    source: "Three open-source calculators agree letter for letter (hamza1886/name-conversion-chaldean-numerology GPL-3.0, gr8monk3ys/numerology GPL-3.0, LanderTome/numerologyCalculator source-available; numbers only) and one web page read through a fetch tool; the first of them is not independent of the web page. Cheiro's book (a later impression, rights reserved; facts only) confirms the letters N to X and the example lines for A, B, D, E, H, I, J and L; C, F, G, K, M and Z are not confirmed by it. No public-domain source for this table was read (owner question 1). No letter is 9 in any of them."
    range: { min: 1, max: 8 }
    vowels: [a, e, i, o, u]
    values: { a: 1, b: 2, c: 3, d: 4, e: 5, f: 8, g: 3, h: 5, i: 1, j: 1, k: 2, l: 3, m: 4, n: 5, o: 7, p: 8, q: 1, r: 2, s: 3, t: 4, u: 6, v: 6, w: 6, x: 5, y: 1, z: 7 }
`,
  numbers: `# numerology-default/numbers.yaml
# Sets and constants. Numbers and ids only. The rules that use them (the reduction, the sums, the scopes) are in code.
schema: seshatlas/numerology-numbers/v1
tables:
  master-sets:
    name: { en: "Sets of master numbers" }
    source: "Which numbers a reduction stops at. 11 and 22: all sources, and Balliett 1908 (Free Numbers 11, 22). 33: kept by amercans/pythagorean-numerology (MIT) and gr8monk3ys/numerology (GPL-3.0, numbers only); reduced to 6 in Balliett 1908 (a colour-word example, 33 = 6). No source read states a master rule for the Chaldean school (owner question 4)."
    sets:
      - { id: three, numbers: [11, 22, 33], name: { en: "11, 22 and 33" } }
      - { id: two, numbers: [11, 22], name: { en: "11 and 22" } }
      - { id: none, numbers: [], name: { en: "None" } }
  karmic-debt:
    name: { en: "Karmic debt numbers" }
    source: "13, 14, 16 and 19 in amercans/pythagorean-numerology (MIT) and gr8monk3ys/numerology (GPL-3.0, numbers only). \`from\` lists the numbers whose compound is checked: the birthday and the life path (the two libraries agree) and the expression (they agree on a starting total and differ on an intermediate step). Whether the soul urge and the personality are checked is not confirmed. \`scopes\` names the two rules the code has: \`compound\` (the compound itself is one of the numbers) and \`any-step\` (a total on the way to the single digit is one of them)."
    numbers: [13, 14, 16, 19]
    from: [life_path, birthday, expression]
    scopes: [compound, any-step]
  pinnacles:
    name: { en: "Pinnacle ages" }
    source: "gr8monk3ys/numerology (GPL-3.0, numbers only) and worldnumerology.com (read through a fetch tool): the first pinnacle ends at 36 minus the life path reduced to one digit and the next two last nine years each; the two sources are one lineage, and no independent second source was found. The fourth has no end and begins after the third (a consequence of the spans; the page gives no formula for it)."
    first_ends_at: 36
    span: 9
    count: 4
  bridge-sets:
    name: { en: "Pairs of the bridge numbers" }
    source: "lp-ex-su-pe: gr8monk3ys/numerology (GPL-3.0, numbers only), the one source that gives a formula (the difference of the one-digit numbers). lp-ex-lp-birthday: the pairs that a worldnumerology.com page names without a calculation (read through a fetch tool); the difference is applied to them here by analogy. One lineage at best; owner question 8."
    sets:
      - { id: lp-ex-su-pe, pairs: [[life_path, expression], [soul_urge, personality]] }
      - { id: lp-ex-lp-birthday, pairs: [[life_path, expression], [life_path, birthday]] }
`,
};

/** The embedded pack as the loader hands it to the parser: the parsed files by name. */
export const numerologyFiles = (): Record<string, Record<string, unknown>> =>
  Object.fromEntries(Object.entries(NUMEROLOGY_YAML).map(([k, v]) => [`${k}.yaml`, parse(v)]));

/** The pack's data folder when it exists (the repository's built-in pack, else the hold folder of MM.3c phase 1), else null. */
export function numerologyDir(): string | null {
  const repo = BUILTIN('numerology-default');
  if (existsSync(repo)) return repo;
  const hold = process.env.MM3C_HOLD;
  const alt = hold ? join(hold, 'packages/packs/methods/numerology-default') : null;
  return alt && existsSync(alt) ? alt : null;
}

/** The data files of a pack folder as parsed YAML, by file name (the manifest `method.yaml` is not data). */
export function readData(dir: string): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const k of Object.keys(NUMEROLOGY_YAML))
    out[`${k}.yaml`] = parse(readFileSync(join(dir, `${k}.yaml`), 'utf8'));
  return out;
}
