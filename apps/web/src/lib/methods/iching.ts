// I Ching entry helpers (SPEC §7.7). Pure. The person types the six values they cast; nothing here
// ever picks, defaults or draws one (P1): a fresh cast is six empty lines and no technique.
import {
  CAST_TECHNIQUES,
  type CastTechnique,
  type ChangingLines,
  storedLine,
  toDisplayText,
} from '@seshatlas/core';

export type LineValue = 6 | 7 | 8 | 9;
/** 6 old yin, 7 young yang, 8 young yin, 9 old yang. */
export const LINE_VALUES: readonly LineValue[] = [6, 7, 8, 9];
export const NOTE_MAX = 500;

export interface CastDraft {
  technique: string | null;
  /** Index 0 is the bottom line. */
  lines: (LineValue | null)[];
  note: string;
}

export const isLineValue = (v: unknown): v is LineValue => v === 6 || v === 7 || v === 8 || v === 9;
export const isTechnique = (v: unknown): v is CastTechnique =>
  typeof v === 'string' && (CAST_TECHNIQUES as readonly string[]).includes(v);
/** Old yin (6) and old yang (9) are the changing lines. */
export const isChanging = (v: unknown): boolean => v === 6 || v === 9;
export const isYang = (v: unknown): boolean => v === 7 || v === 9;

/**
 * The choices a line offers, in the order shown, by what 6 to 9 mean to the person (Settings, ADR-0161). `stored` is the value
 * a cast keeps; `shown` is the number the person knows it by (null when only yin and yang are chosen: 7 yang, 8 yin).
 */
export interface LineChoice {
  stored: LineValue;
  shown: number | null;
}
export function lineChoices(changing: ChangingLines): LineChoice[] {
  if (changing === 'none')
    return [
      { stored: 7, shown: null },
      { stored: 8, shown: null },
    ];
  return LINE_VALUES.map((n) => ({ stored: storedLine(n, changing) as LineValue, shown: n }));
}

export function emptyCast(technique: string | null = null): CastDraft {
  return { technique, lines: Array<LineValue | null>(6).fill(null), note: '' };
}

export function linesLeft(c: Pick<CastDraft, 'lines'>): number {
  return 6 - c.lines.filter(isLineValue).length;
}

export function castComplete(c: CastDraft): boolean {
  return isTechnique(c.technique) && c.lines.length === 6 && linesLeft(c) === 0;
}

/** The API's `cast` body; null until the technique and all six lines are set. */
export function toCastBody(
  c: CastDraft,
): { technique: string; lines: LineValue[]; note?: string } | null {
  if (!castComplete(c) || !c.technique) return null;
  const note = c.note.trim();
  return {
    technique: c.technique,
    lines: c.lines.filter(isLineValue),
    ...(note ? { note } : {}),
  };
}

/** A stored `Reading.cast` as an editable draft (edit wizard); null when there is none. */
export function castFromStored(cast: Record<string, unknown> | null | undefined): CastDraft | null {
  if (!cast || typeof cast !== 'object') return null;
  const lines = Array.isArray(cast.lines) ? cast.lines : [];
  return {
    technique: isTechnique(cast.technique) ? cast.technique : null,
    lines: Array.from({ length: 6 }, (_, i) => (isLineValue(lines[i]) ? lines[i] : null)),
    note: typeof cast.note === 'string' ? cast.note : '',
  };
}

type I18NText = string | Record<string, string>;
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const text = (v: unknown): I18NText | null => {
  if (typeof v === 'string') return v;
  const o = obj(v);
  return o && Object.keys(o).length && Object.values(o).every((x) => typeof x === 'string')
    ? (o as Record<string, string>)
    : null;
};

export interface HexagramInfo {
  pinyin: string | null;
  /** 卦辞, traditional characters, from the pack. */
  judgment_zh: string | null;
  /** 爻辞, index 0 is the bottom line; null when the pack has not all six. */
  lines_zh: string[] | null;
  /** 用九 / 用六 (hexagrams 1 and 2). */
  extra_line_zh: string | null;
  name: I18NText | null;
}

/** The pack row for a hexagram number, read leniently; every field is null when the row is missing. */
export function hexagramInfo(
  methodData: Readonly<Record<string, unknown>> | null | undefined,
  number: number | null | undefined,
): HexagramInfo {
  const rows = Array.isArray(methodData?.hexagrams) ? methodData.hexagrams : [];
  const row = obj(rows.find((r) => obj(r)?.number === number));
  const lz = row?.lines_zh;
  return {
    pinyin: str(row?.pinyin),
    judgment_zh: str(row?.judgment_zh),
    lines_zh:
      Array.isArray(lz) && lz.length === 6 && lz.every((x) => typeof x === 'string')
        ? (lz as string[])
        : null,
    extra_line_zh: str(row?.extra_line_zh),
    name: text(row?.name),
  };
}

/**
 * A pack name as Chinese name plus a gloss in another language: `{zh: 泰, en: Flourishing}` gives
 * both; a plain string or a table with no Chinese gives only the gloss. The gloss follows the
 * locale chain among the non-Chinese entries (the Chinese name is already shown beside it).
 */
export function nameParts(
  name: I18NText | null | undefined,
  chain: readonly string[],
): { zh: string | null; gloss: string | null } {
  if (name == null) return { zh: null, gloss: null };
  if (typeof name === 'string') return { zh: null, gloss: name };
  const keys = Object.keys(name);
  const isZh = (k: string) => /^zh(-|$)/i.test(k);
  const zhKey = chain.find((l) => isZh(l) && name[l]) ?? keys.find(isZh);
  const glossKey = chain.find((l) => !isZh(l) && name[l]) ?? keys.find((k) => !isZh(k));
  return {
    // A Simplified-only name reads Traditional for a Traditional reader (ADR-0044); bare `zh` is classical.
    zh: zhKey ? toDisplayText(name[zhKey] ?? '', zhKey, chain) || null : null,
    gloss: glossKey ? (name[glossKey] ?? null) : null,
  };
}

/** For the live figure: cast values as drawn (null = not set). */
export type FigureLine = 0 | 1 | LineValue | null;

/** The kind of one drawn line, for words ("yang, changing") and for the glyph. */
export function lineKind(
  v: FigureLine | undefined,
): 'yang' | 'yin' | 'yangChanging' | 'yinChanging' | 'unset' {
  if (v === 1 || v === 7) return 'yang';
  if (v === 0 || v === 8) return 'yin';
  if (v === 9) return 'yangChanging';
  if (v === 6) return 'yinChanging';
  return 'unset';
}
