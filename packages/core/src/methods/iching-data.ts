// Structural check of an `iching` method pack's data files, run by the pack loader (ADR-0042). The adapter reads the
// tables leniently (a bad row is skipped); the loader is where a table that would silently relabel the person's
// casts is refused. Imports nothing, so the pack loader can use it without a cycle.

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);
/** Trigram order used by `KING_WEN_*`: 0 Qian, 1 Dui, 2 Li, 3 Zhen, 4 Xun, 5 Kan, 6 Gen, 7 Kun. */
export const TRIGRAM_BITS = ['111', '110', '101', '100', '011', '010', '001', '000'];
/** Lower and upper trigram of King Wen hexagram 1..64 (traditional table, derived independently of the packs). */
const KING_WEN_LOWER = '0735055701072067341732733034526460722165130474542436612641511625';
const KING_WEN_UPPER = '0756507540700273167426670661521303274253641017151236433241454352';
/** The six line bits (bottom to top) King Wen puts at `number` (1..64). */
export const kingWenLines = (number: number): string =>
  (TRIGRAM_BITS[Number(KING_WEN_LOWER[number - 1])] ?? '') +
  (TRIGRAM_BITS[Number(KING_WEN_UPPER[number - 1])] ?? '');

const MAX_NAME = 200;
const MAX_TEXT = 2000;
const MAX_NODES = 200_000;

export interface DataProblem {
  file: string;
  message: string;
}

export const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const bits = (v: unknown, n: number): string | null =>
  Array.isArray(v) && v.length === n && v.every((x) => x === 0 || x === 1) ? v.join('') : null;
const text = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max;
/** A string, or a table of locale -> string (at most 20). */
const name = (v: unknown) =>
  text(v, MAX_NAME) ||
  (isObj(v) &&
    Object.keys(v).length > 0 &&
    Object.keys(v).length <= 20 &&
    Object.values(v).every((x) => text(x, MAX_NAME)));

export function hasForbiddenKey(root: unknown): boolean {
  const stack: unknown[] = [root];
  let seen = 0;
  while (stack.length) {
    const v = stack.pop();
    if (typeof v !== 'object' || v === null) continue;
    if (++seen > MAX_NODES) return true;
    for (const [k, x] of Object.entries(v)) {
      if (FORBIDDEN.has(k)) return true;
      stack.push(x);
    }
  }
  return false;
}

/**
 * Problems in the data files of an `iching` method pack (`LoadedMethod.data`, keyed by file). A pack may ship no
 * hexagram or trigram table at all (names are then unavailable, and a fixture may carry a partial trigram table);
 * a hexagram table must be complete: 64 rows, King Wen numbers 1 to 64, each line pattern once, as the traditional
 * table has them. Trigram rows are checked for shape and duplicates.
 */
export function ichingDataProblems(files: Readonly<Record<string, unknown>>): DataProblem[] {
  const out: DataProblem[] = [];
  const hexagrams: { file: string; row: unknown }[] = [];
  const trigrams: { file: string; row: unknown }[] = [];
  for (const file of Object.keys(files).sort()) {
    const doc = files[file];
    if (!isObj(doc)) continue;
    if (hasForbiddenKey(doc)) {
      out.push({
        file,
        message: 'The data uses a reserved key (__proto__, constructor or prototype).',
      });
      continue;
    }
    for (const [key, list] of [
      ['hexagrams', hexagrams],
      ['trigrams', trigrams],
    ] as const) {
      const v = doc[key];
      if (v === undefined) continue;
      if (!Array.isArray(v)) out.push({ file, message: `\`${key}\` must be a list.` });
      else for (const row of v) list.push({ file, row });
    }
  }

  const triKeys = new Map<string, string>(); // bits -> key
  if (trigrams.length) {
    const keys = new Set<string>();
    for (const { file, row } of trigrams) {
      const r = isObj(row) ? row : {};
      const b = bits(r.lines, 3);
      const key = r.key;
      if (
        !b ||
        typeof key !== 'string' ||
        !/^[a-z]{1,20}$/.test(key) ||
        (r.name !== undefined && !name(r.name)) ||
        (r.symbol !== undefined && !text(r.symbol, 8))
      )
        out.push({
          file,
          message:
            'A trigram row needs a `key` and three `lines` (0/1); `name` and `symbol` must be short text.',
        });
      else if (triKeys.has(b) || keys.has(key))
        out.push({ file, message: 'Two trigram rows share a key or a line pattern.' });
      else {
        triKeys.set(b, key);
        keys.add(key);
      }
    }
  }

  if (hexagrams.length) {
    const numbers = new Set<number>();
    const patterns = new Set<string>();
    for (const { file, row } of hexagrams) {
      const r = isObj(row) ? row : {};
      const n = r.number;
      const b = bits(r.lines, 6);
      const optional = (v: unknown, max: number) => v === undefined || text(v, max);
      const lz = r.lines_zh;
      const tr = r.trigrams;
      const shapeOk =
        typeof n === 'number' &&
        Number.isInteger(n) &&
        n >= 1 &&
        n <= 64 &&
        b !== null &&
        name(r.name) &&
        optional(r.canonical, 100) &&
        optional(r.pinyin, 100) &&
        optional(r.judgment_zh, MAX_TEXT) &&
        optional(r.extra_line_zh, MAX_TEXT) &&
        (lz === undefined ||
          (Array.isArray(lz) && lz.length === 6 && lz.every((x) => text(x, MAX_TEXT)))) &&
        (tr === undefined || (isObj(tr) && text(tr.lower, 20) && text(tr.upper, 20)));
      if (!shapeOk || typeof n !== 'number' || b === null) {
        out.push({
          file,
          message:
            'A hexagram row needs an integer `number` (1 to 64), six `lines` (0/1) and a `name`; its texts must be short strings.',
        });
        continue;
      }
      if (numbers.has(n) || patterns.has(b))
        out.push({ file, message: 'Two hexagram rows share a number or a line pattern.' });
      else if (b !== kingWenLines(n))
        out.push({
          file,
          message:
            'A hexagram row does not follow the King Wen order (its lines do not belong to its number).',
        });
      numbers.add(n);
      patterns.add(b);
      if (isObj(tr) && triKeys.size) {
        if (triKeys.get(b.slice(0, 3)) !== tr.lower || triKeys.get(b.slice(3)) !== tr.upper)
          out.push({ file, message: 'A hexagram names trigrams that its lines do not make.' });
      }
    }
    if (hexagrams.length !== 64)
      out.push({
        file: hexagrams[0]?.file ?? '',
        message: `The hexagram table has ${hexagrams.length} rows; it needs 64.`,
      });
  }
  // One line per kind of problem per file: a hostile table of 100 000 bad rows must not become 100 000 issues.
  const seen = new Set<string>();
  return out.filter(
    (p) => !seen.has(`${p.file}\0${p.message}`) && seen.add(`${p.file}\0${p.message}`),
  );
}
