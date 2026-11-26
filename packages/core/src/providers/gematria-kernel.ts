// The arithmetic of gematria (SPEC §12.16, MM.3c): pure integer functions, no clock and no random call. The letters, the values of each
// cipher and the Atbash pairs are the chart-data pack's (P4); the rules that use them live here: points and accents are removed (a
// spelling carried in from elsewhere with points is read the same), a space or any character that is not a Hebrew letter carries no
// value, a final form counts as typed (never by its place in the word), and a `substitute` cipher replaces each letter by its partner and
// reads the result with a `values` cipher; the replaced spelling is never returned. Numbers only (P2): no word with a matching value, no
// value of a single letter or word.
import type { GemCipher, GemLetter, GemValuesCipher } from './chart-data-gematria.js';

/** Points, accents (cantillation marks) and direction marks: U+0591 to U+05BD, U+05BF, U+05C1, U+05C2, U+05C4, U+05C5, U+05C7, U+200E, U+200F. */
const MARKS = /[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u200E\u200F]/gu;

/** The text without its points, accents and direction marks, after NFC (which turns a presentation form such as U+FB2A into letters and a mark). */
export const stripPoints = (text: string): string => text.normalize('NFC').replace(MARKS, '');

/** Whether the text holds a Hebrew letter or a final form (U+05D0 to U+05EA) once its marks are removed: what a spelling needs to have a value. */
export const hasHebrewLetter = (text: string): boolean =>
  /[\u05D0-\u05EA]/u.test(stripPoints(text));

/** A letter as read from a spelling: the id of its base letter, and whether the form typed was the final one. */
export interface ReadLetter {
  id: string;
  final: boolean;
}

/**
 * The letters of a spelling, in order: marks removed, then each character that is a letter or a final form of the alphabet; a space,
 * a digit, a punctuation mark or any other character is ignored (it has no value).
 */
export function readHebrew(text: string, alphabet: readonly GemLetter[]): ReadLetter[] {
  const byGlyph = new Map<string, ReadLetter>();
  for (const l of alphabet) {
    byGlyph.set(l.glyph, { id: l.id, final: false });
    if (l.final) byGlyph.set(l.final, { id: l.id, final: true });
  }
  const out: ReadLetter[] = [];
  for (const c of stripPoints(text)) {
    const r = byGlyph.get(c);
    if (r) out.push(r);
  }
  return out;
}

function valuesSum(c: GemValuesCipher, read: readonly ReadLetter[]): number {
  let sum = 0;
  for (const r of read) {
    const base = c.values[r.id] ?? 0;
    sum += r.final && c.finals !== 'base' ? (c.finals[r.id] ?? base) : base;
  }
  return sum;
}

/**
 * The value of the letters in one cipher. `values`: the sum of the value of each letter, a final form by `finals`. `substitute`: each
 * letter (a final form first folded to its base letter) is replaced by its partner and the replaced letters are read with the cipher
 * named by `then`, which is a `values` cipher; the replaced spelling is not kept.
 */
export function cipherValue(
  cipher: GemCipher,
  read: readonly ReadLetter[],
  ciphers: Readonly<Record<string, GemCipher>>,
): number {
  if (cipher.kind === 'values') return valuesSum(cipher, read);
  const reader = Object.hasOwn(ciphers, cipher.read_with) ? ciphers[cipher.read_with] : undefined;
  if (reader?.kind !== 'values')
    throw new RangeError('A substitution is read with a cipher of values.');
  return valuesSum(
    reader,
    read.map((r) => ({ id: cipher.pairs[r.id] ?? r.id, final: false })),
  );
}
