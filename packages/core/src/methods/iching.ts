// I Ching adapter (SPEC §7.7, §12.7). The person types the six line values they cast, bottom to top
// (6 old yin, 7 young yang, 8 young yin, 9 old yang); this derives the hexagrams from them. It never
// generates a cast (P1). The hexagram and trigram tables come in through the method data.
import { display } from '../bundle/text.js';
import type { I18N } from '../packs/types.js';
import { factsNote, ISSUE, result } from './common.js';
import type { FactsInput, MethodAdapter, MethodData, ValidationIssue } from './types.js';

export const CAST_TECHNIQUES = ['three-coin', 'yarrow', 'marbles', 'dice', 'other'] as const;
export type CastTechnique = (typeof CAST_TECHNIQUES)[number];
const CAST_KEYS = new Set(['technique', 'lines', 'note']);
/** The note is the person's own text and travels in every list row; the entry form allows 500. */
export const CAST_NOTE_MAX = 2000;

/** Six values from {6, 7, 8, 9}, bottom line first. */
export function castLinesValid(lines: unknown): lines is (6 | 7 | 8 | 9)[] {
  return (
    Array.isArray(lines) &&
    lines.length === 6 &&
    lines.every((v) => v === 6 || v === 7 || v === 8 || v === 9)
  );
}

export interface TrigramRef {
  key: string | null;
  name: I18N | null;
  symbol: string | null;
  /** Bottom to top, 1 yang and 0 yin. */
  lines: number[];
}

export interface HexagramRef {
  /** King Wen number; null when the table has no hexagram with these lines. */
  number: number | null;
  canonical: string | null;
  name: I18N | null;
  /** Bottom to top, 1 yang and 0 yin. */
  lines: number[];
  lower: TrigramRef;
  upper: TrigramRef;
}

export interface IChingFacts {
  technique: string | null;
  /** The cast: 6, 7, 8 or 9, bottom line first. */
  lines: number[];
  /** Changing (6 and 9) lines, numbered 1 (bottom) to 6 (top). */
  changing: number[];
  primary: HexagramRef;
  /** The primary hexagram with the changing lines flipped; the primary itself when none change. */
  relating: HexagramRef;
  /** Lines 2-4 as the lower and 3-5 as the upper trigram of the primary hexagram. */
  nuclear: HexagramRef;
  /** Texts of the primary hexagram's changing lines, when the table has them (`lines_zh`). */
  changing_texts: { line: number; text: string }[];
}

// Method data is pack data from anywhere: read it leniently and ignore keys that are not ours.
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const str = (v: unknown) => (typeof v === 'string' ? v : null);
const i18n = (v: unknown): I18N | null => {
  if (typeof v === 'string') return v;
  const o = obj(v);
  return o && Object.values(o).every((x) => typeof x === 'string') && Object.keys(o).length
    ? (o as I18N)
    : null;
};
const bits = (v: unknown, n: number): number[] | null =>
  Array.isArray(v) && v.length === n && v.every((x) => x === 0 || x === 1) ? (v as number[]) : null;

interface HexRow {
  number: number;
  canonical: string | null;
  name: I18N | null;
  lines: number[];
  lower: string | null;
  upper: string | null;
  lines_zh: string[] | null;
}

interface Tables {
  hexagrams: Map<string, HexRow>;
  trigrams: Map<string, { key: string; name: I18N | null; symbol: string | null }>;
}

function tables(data: MethodData | null | undefined): Tables {
  const hexagrams = new Map<string, HexRow>();
  const trigrams: Tables['trigrams'] = new Map();
  for (const row of Array.isArray(data?.hexagrams) ? data.hexagrams : []) {
    const r = obj(row);
    const lines = bits(r?.lines, 6);
    const n = r?.number;
    if (!r || !lines || typeof n !== 'number' || !Number.isInteger(n)) continue;
    const t = obj(r.trigrams);
    const zh =
      Array.isArray(r.lines_zh) &&
      r.lines_zh.length === 6 &&
      r.lines_zh.every((x) => typeof x === 'string');
    hexagrams.set(lines.join(''), {
      number: n,
      canonical: str(r.canonical),
      name: i18n(r.name),
      lines,
      lower: str(t?.lower),
      upper: str(t?.upper),
      lines_zh: zh ? (r.lines_zh as string[]) : null,
    });
  }
  for (const row of Array.isArray(data?.trigrams) ? data.trigrams : []) {
    const r = obj(row);
    const lines = bits(r?.lines, 3);
    const key = str(r?.key);
    if (r && lines && key)
      trigrams.set(lines.join(''), { key, name: i18n(r.name), symbol: str(r.symbol) });
  }
  return { hexagrams, trigrams };
}

function hexagramRef(lines: number[], t: Tables): HexagramRef {
  const row = t.hexagrams.get(lines.join(''));
  const trigram = (part: number[], key: string | null | undefined): TrigramRef => {
    const hit = t.trigrams.get(part.join(''));
    return {
      key: hit?.key ?? key ?? null,
      name: hit?.name ?? null,
      symbol: hit?.symbol ?? null,
      lines: part,
    };
  };
  return {
    number: row?.number ?? null,
    canonical: row?.canonical ?? null,
    name: row?.name ?? null,
    lines,
    lower: trigram(lines.slice(0, 3), row?.lower),
    upper: trigram(lines.slice(3), row?.upper),
  };
}

/**
 * Everything derivable from six cast values: primary, relating and nuclear hexagram, changing lines,
 * trigrams. Null when `lines` is not six values from {6, 7, 8, 9}. This is also what the entry form
 * shows live while the person types the values in.
 */
export function describeCast(
  lines: readonly unknown[],
  data: MethodData | null | undefined,
  technique: string | null = null,
): IChingFacts | null {
  if (!castLinesValid(lines)) return null;
  const t = tables(data);
  const yang = lines.map((v) => (v === 7 || v === 9 ? 1 : 0));
  const changing = lines.flatMap((v, i) => (v === 6 || v === 9 ? [i + 1] : []));
  const primary = hexagramRef(yang, t);
  const row = t.hexagrams.get(yang.join(''));
  return {
    technique,
    lines: [...lines],
    changing,
    primary,
    relating: changing.length
      ? hexagramRef(
          yang.map((b, i) => (changing.includes(i + 1) ? 1 - b : b)),
          t,
        )
      : primary,
    nuclear: hexagramRef([yang[1], yang[2], yang[3], yang[2], yang[3], yang[4]] as number[], t),
    changing_texts: row?.lines_zh
      ? changing.flatMap((line) => {
          const text = row.lines_zh?.[line - 1];
          return text ? [{ line, text }] : [];
        })
      : [],
  };
}

export function ichingFacts(input: FactsInput): IChingFacts | null {
  const technique = input.cast?.technique;
  return describeCast(
    Array.isArray(input.cast?.lines) ? input.cast.lines : [],
    input.method,
    typeof technique === 'string' ? technique : null,
  );
}

const LINE_NAME = ['bottom', '2nd', '3rd', '4th', '5th', 'top'];

export function renderIChingFacts(
  f: IChingFacts,
  chain: readonly string[] = ['en'],
  includeNuclear = true,
): string {
  const word = (name: I18N | null, fallback: string) =>
    (name !== null && display(name, chain)) || fallback;
  const tri = (t: TrigramRef) =>
    `${t.symbol ? `${t.symbol} ` : ''}${word(t.name, t.key ?? 'unknown')}`;
  const hex = (h: HexagramRef) =>
    `${h.number ?? 'not in the hexagram table'}${h.name ? ` ${word(h.name, '')}` : ''}; lower trigram ${tri(h.lower)}, upper trigram ${tri(h.upper)}`;
  const out = [
    `- Cast${f.technique ? ` (${f.technique})` : ''}, lines from bottom to top: ${f.lines.join(' ')} (6 and 9 are changing).`,
    `- Primary hexagram: ${hex(f.primary)}.`,
    `- Changing lines: ${
      f.changing.length ? f.changing.map((n) => `${n} (${LINE_NAME[n - 1]})`).join(', ') : 'none'
    }.`,
    f.changing.length
      ? `- Relating hexagram: ${hex(f.relating)}.`
      : '- Relating hexagram: none (no changing lines).',
  ];
  if (includeNuclear) out.push(`- Nuclear hexagram: ${hex(f.nuclear)}.`);
  if (f.changing_texts.length)
    out.push(
      `- Changing line texts: ${f.changing_texts.map((t) => `${t.line}: ${t.text}`).join(' ')}`,
    );
  return `${out.join('\n')}\n\n${factsNote('cast')}`;
}

export const iching: MethodAdapter<IChingFacts> = {
  id: 'iching',
  inputKind: 'cast',
  validate(reading, ctx) {
    const issues: ValidationIssue[] = [];
    const err = (code: string, pointer: string, message: string) =>
      issues.push(ISSUE('error', code, pointer, message));
    const cast = reading.cast;
    if (cast === null)
      err('CAST_REQUIRED', '/cast', 'An I Ching reading needs the six cast lines.');
    else {
      if (Object.keys(cast).some((k) => !CAST_KEYS.has(k)))
        err('CAST_FIELD_UNKNOWN', '/cast', 'The cast has a field that is not allowed.');
      if (!(CAST_TECHNIQUES as readonly unknown[]).includes(cast.technique))
        err('CAST_TECHNIQUE', '/cast/technique', 'Choose how the lines were cast.');
      if (
        cast.note !== undefined &&
        (typeof cast.note !== 'string' || cast.note.length > CAST_NOTE_MAX)
      )
        err(
          'CAST_NOTE',
          '/cast/note',
          `The note must be text of at most ${CAST_NOTE_MAX} characters.`,
        );
      const lines = cast.lines;
      if (!Array.isArray(lines) || lines.length !== 6)
        err('CAST_LINES', '/cast/lines', 'Six line values are needed, bottom line first.');
      else
        lines.forEach((v, i) => {
          if (v !== 6 && v !== 7 && v !== 8 && v !== 9)
            err('CAST_LINE_VALUE', `/cast/lines/${i}`, 'A line is 6, 7, 8 or 9.');
        });
    }
    if (reading.placements.length)
      err('PLACEMENTS_NOT_ALLOWED', '/placements', 'An I Ching reading has no cards.');
    if (reading.deck_ref) err('DECK_NOT_ALLOWED', '/deck_ref', 'An I Ching reading has no deck.');
    if (!tables(ctx.method).hexagrams.size)
      issues.push(
        ISSUE(
          'warning',
          'HEXAGRAM_TABLE_MISSING',
          '/cast',
          'The hexagram table is not installed; hexagrams cannot be named.',
        ),
      );
    return result(issues);
  },
  derive: ichingFacts,
  deriveFacts: (reading, ctx) =>
    ichingFacts({ placements: [], spread: [], cast: reading.cast, method: ctx.method ?? null }),
  renderBundleSection: (_reading, facts, opts) =>
    renderIChingFacts(facts, opts.locale_chain, opts.include_nuclear ?? true),
};
