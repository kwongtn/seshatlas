// Test helper (not exported by the package): the draft pack of docs/handoffs/mm-3c-status.md section 7 (gematria-default) as embedded
// YAML. The core tests read this, so they do not wait for the pack folder; the pack-folder test in `chart-data-gematria.test.ts`
// holds the real folder equal to it apart from the notes and descriptions.
// MM.3c phase 1: the folder is the built-in pack when it exists, else the hold folder named by MM3C_HOLD (phase 2 drops the fallback).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { BUILTIN } from './chart-data-test-util.js';

export const GEMATRIA_YAML: Record<string, string> = {
  schools: `# gematria-default/schools.yaml
schema: seshatlas/gematria-schools/v1
default: default
schools:
  default:
    name: { en: "Common" }
    description: { en: "Five ciphers: standard, with final letters, ordinal, small and Atbash. A final form counts as its base letter in every cipher except the one with final letters." }
    source: "The five ciphers of contract 6.7 and plan 6.3c, each with its own source note in ciphers.yaml. Hebrew letters typed directly; no transliteration table is part of the built-in pack (owner question 15)."
    letters: default
    ciphers: [standard, with-finals, ordinal, small, atbash]
`,
  letters: `# gematria-default/letters.yaml
# The 22 letters in alphabet order, each with its glyph and, for five of them, the final form (sofit). Keys of every other table are these ids.
schema: seshatlas/gematria-letters/v1
tables:
  default:
    name: { en: "Hebrew alphabet: 22 letters and 5 final forms" }
    source: "The 22 letters in order and the five final forms (kaf, mem, nun, pe, tsadi): the 1906 Jewish Encyclopedia article Gematria (public domain text) and torahcalc.com/info/gematria (a per-letter table; values used as facts); Unicode block Hebrew, U+05D0 to U+05EA, final forms U+05DA, U+05DD, U+05DF, U+05E3 and U+05E5."
    letters:
      - { id: aleph, glyph: "א" }
      - { id: bet, glyph: "ב" }
      - { id: gimel, glyph: "ג" }
      - { id: dalet, glyph: "ד" }
      - { id: he, glyph: "ה" }
      - { id: vav, glyph: "ו" }
      - { id: zayin, glyph: "ז" }
      - { id: het, glyph: "ח" }
      - { id: tet, glyph: "ט" }
      - { id: yod, glyph: "י" }
      - { id: kaf, glyph: "כ", final: "ך" }
      - { id: lamed, glyph: "ל" }
      - { id: mem, glyph: "מ", final: "ם" }
      - { id: nun, glyph: "נ", final: "ן" }
      - { id: samekh, glyph: "ס" }
      - { id: ayin, glyph: "ע" }
      - { id: pe, glyph: "פ", final: "ף" }
      - { id: tsadi, glyph: "צ", final: "ץ" }
      - { id: qof, glyph: "ק" }
      - { id: resh, glyph: "ר" }
      - { id: shin, glyph: "ש" }
      - { id: tav, glyph: "ת" }
`,
  ciphers: `# gematria-default/ciphers.yaml
# Five ciphers. \`kind: values\` gives a number to each letter; \`finals: base\` means a final form takes the value of its base letter, a map gives the value of each final form.
# \`kind: substitute\` replaces each letter by its partner and then reads the result with the cipher named in \`then\`; the substituted word is never stored or shown.
schema: seshatlas/gematria-ciphers/v1
tables:
  standard:
    kind: values
    name: { en: "Standard" }
    source: "The values 1 to 9, 10 to 90 and 100 to 400, in the 1906 Jewish Encyclopedia (units, tens and hundreds) and torahcalc.com/info/gematria (a per-letter table), which agree; a final form takes the value of its base letter (the 1906 text: the final letters have the same values as their initial forms). The 22 values add to 1,495."
    finals: base
    values: { aleph: 1, bet: 2, gimel: 3, dalet: 4, he: 5, vav: 6, zayin: 7, het: 8, tet: 9, yod: 10, kaf: 20, lamed: 30, mem: 40, nun: 50, samekh: 60, ayin: 70, pe: 80, tsadi: 90, qof: 100, resh: 200, shin: 300, tav: 400 }
  with-finals:
    kind: values
    name: { en: "With final letters" }
    source: "The same 22 values; a final form counts 500, 600, 700, 800 and 900 (kaf, mem, nun, pe, tsadi). One explicit table (torahcalc.com/info/gematria); the 1906 Jewish Encyclopedia says only that the final letters count as hundreds; another page calls the values not widely accepted. One source for the five numbers (owner question 14)."
    finals: { kaf: 500, mem: 600, nun: 700, pe: 800, tsadi: 900 }
    values: { aleph: 1, bet: 2, gimel: 3, dalet: 4, he: 5, vav: 6, zayin: 7, het: 8, tet: 9, yod: 10, kaf: 20, lamed: 30, mem: 40, nun: 50, samekh: 60, ayin: 70, pe: 80, tsadi: 90, qof: 100, resh: 200, shin: 300, tav: 400 }
  ordinal:
    kind: values
    name: { en: "Ordinal" }
    source: "The place of the letter, 1 to 22 (torahcalc.com/info/gematria; the range is the position arithmetic). No source read says whether a final form takes the place of its base letter; this table says it does (owner question 14)."
    finals: base
    values: { aleph: 1, bet: 2, gimel: 3, dalet: 4, he: 5, vav: 6, zayin: 7, het: 8, tet: 9, yod: 10, kaf: 11, lamed: 12, mem: 13, nun: 14, samekh: 15, ayin: 16, pe: 17, tsadi: 18, qof: 19, resh: 20, shin: 21, tav: 22 }
  small:
    kind: values
    name: { en: "Small" }
    source: "The standard value with its zeros removed, letter by letter (10 is 1, 20 is 2, 100 is 1); the 1906 Jewish Encyclopedia (minor value), torahcalc.com/info/gematria and a Sefaria source sheet (Moshe: 3 + 4 + 5 = 12). This is the per-letter form; the form that reduces a whole total to one digit gives other numbers (hesed: 18 here, 9 reduced) and is not in this pack (owner question 14)."
    finals: base
    values: { aleph: 1, bet: 2, gimel: 3, dalet: 4, he: 5, vav: 6, zayin: 7, het: 8, tet: 9, yod: 1, kaf: 2, lamed: 3, mem: 4, nun: 5, samekh: 6, ayin: 7, pe: 8, tsadi: 9, qof: 1, resh: 2, shin: 3, tav: 4 }
  atbash:
    kind: substitute
    name: { en: "Atbash" }
    source: "The alphabet reversed: aleph and tav, bet and shin, gimel and resh, dalet and qof, he and tsadi, vav and pe, zayin and ayin, het and samekh, tet and nun, yod and mem, kaf and lamed (11 pairs in torahcalc.com/info/gematria; the 22-letter list on a pointer page; one Chabad page for aleph and tav). A test checks that letter i is paired with letter 23 minus i."
    then: standard
    pairs: { aleph: tav, bet: shin, gimel: resh, dalet: qof, he: tsadi, vav: pe, zayin: ayin, het: samekh, tet: nun, yod: mem, kaf: lamed, lamed: kaf, mem: yod, nun: tet, samekh: het, ayin: zayin, pe: vav, tsadi: he, qof: dalet, resh: gimel, shin: bet, tav: aleph }
`,
};

/** The embedded pack as the loader hands it to the parser: the parsed files by name. */
export const gematriaFiles = (): Record<string, Record<string, unknown>> =>
  Object.fromEntries(Object.entries(GEMATRIA_YAML).map(([k, v]) => [`${k}.yaml`, parse(v)]));

/** The pack's data folder when it exists (the repository's built-in pack, else the hold folder of MM.3c phase 1), else null. */
export function gematriaDir(): string | null {
  const repo = BUILTIN('gematria-default');
  if (existsSync(repo)) return repo;
  const hold = process.env.MM3C_HOLD;
  const alt = hold ? join(hold, 'packages/packs/methods/gematria-default') : null;
  return alt && existsSync(alt) ? alt : null;
}

/** The data files of a pack folder as parsed YAML, by file name (the manifest `method.yaml` is not data). */
export function readData(dir: string): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const k of Object.keys(GEMATRIA_YAML))
    out[`${k}.yaml`] = parse(readFileSync(join(dir, `${k}.yaml`), 'utf8'));
  return out;
}
