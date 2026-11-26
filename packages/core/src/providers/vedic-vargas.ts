// Divisional charts of the `vedic` provider (SPEC §12.13, MM.5b): the closed rule vocabulary of the pack's `vargas.yaml` as an evaluator.
// Pure arithmetic over numbers the chart already holds: no ephemeris call, no clock, no `node:` import. The pack declares each division
// (parts, the step between parts, the start sign chosen by the class of the natal sign, or explicit ranges) and the code only chooses
// among the rules it has; no rule refers to another and none holds an expression. Names and numbers only (P2): nothing here says what a
// division or a placement means.
//
// Sign base: this module speaks rashi INDICES, 0 = Mesha, the base of `Cell.rashi` in `vedic-kernel.ts`, so a sign goes in and out with no
// +1 or -1 at the caller; the pack's own numbers (a `sign` or a start 1 to 12, 1 = Aries) are converted where they are read here.
// Imports only types from `chart-data-vedic.ts` (a runtime import back would make a cycle once that file reads the pack's blocks).

import type { I18nName } from './chart-data.js';
import type { VedicGraha } from './chart-data-vedic.js';

/** The nine grahas of a divisional chart, in the order of a row (the order of `VEDIC_GRAHAS`; a test pins the equality). */
export const NINE_GRAHAS = [
  'sun',
  'moon',
  'mars',
  'mercury',
  'jupiter',
  'venus',
  'saturn',
  'rahu',
  'ketu',
] as const satisfies readonly VedicGraha[];

/** How a natal sign is classed: one class, parity, modality, element, or the sign itself (a list of twelve). Closed: a pack cannot add one. */
export const VARGA_BY = ['all', 'parity', 'modality', 'element', 'sign'] as const;
export type VargaBy = (typeof VARGA_BY)[number];
/** The classes of each `by` but `sign` (a map of exactly these keys). Odd = Aries, Gemini, ...; movable = Aries, Cancer, Libra, Capricorn; fire = Aries, Leo, Sagittarius. */
export const VARGA_CLASSES = {
  all: ['all'],
  parity: ['odd', 'even'],
  modality: ['movable', 'fixed', 'dual'],
  element: ['fire', 'earth', 'air', 'water'],
} as const;
export type ClassedBy = keyof typeof VARGA_CLASSES;

/** The class of a rashi index (0 = Mesha, so Mesha is odd, movable and fire) under a `by` that is not `sign`. */
export function classOfRashi(by: ClassedBy, rashi: number): string {
  if (by === 'parity') return rashi % 2 === 0 ? 'odd' : 'even';
  if (by === 'modality') return VARGA_CLASSES.modality[rashi % 3] as string;
  if (by === 'element') return VARGA_CLASSES.element[rashi % 4] as string;
  return 'all';
}

/** A value for each class of a `by` (a map of the class names), or for each sign (`by: sign`, a list of twelve, Aries first). */
export type Classed<T> = Record<string, T> | T[];
/** A range of a rule of ranges: it holds from the previous `to` (0 for the first) up to, not including, `to`. `sign` is the pack's number, 1 = Aries. */
export interface VargaRange {
  to: number;
  sign: number;
}
/** A rule of equal parts. The part k (from 0) gives the rashi `start + k x step`; the start is a number counted from the natal sign (1 = itself) or a fixed sign (1 = Aries). */
export interface PartsRule {
  kind: 'parts';
  varga: number;
  by: VargaBy;
  parts: number;
  step: number;
  start_from: 'natal' | 'sign';
  start: Classed<number>;
  source?: string;
}
export interface RangesRule {
  kind: 'ranges';
  varga: number;
  by: VargaBy;
  ranges: Classed<VargaRange[]>;
  source?: string;
}
export type VargaRule = PartsRule | RangesRule;

export interface VargaSet {
  id: string;
  latin: string;
  default: boolean;
  vargas: number[];
  source?: string;
}
export interface VargaTable {
  id: string;
  name?: I18nName;
  source?: string;
  default: boolean;
  rules: VargaRule[];
}
/** The parsed `vargas.yaml` (`parseVedicBlocks`, `vedic-blocks-data.ts`). */
export interface VargasData {
  /** The content hash of the file (it enters the cache key only while the option is on). */
  hash: string;
  /** The Latin name of each division, by number. */
  names: Record<number, string>;
  sets: VargaSet[];
  default_set: string;
  tables: VargaTable[];
  default_table: string;
}

/** The entry of a classed value for a rashi. The parser guarantees every class (or every one of twelve entries) is there. */
function pick<T>(by: VargaBy, map: Classed<T>, rashi: number): T {
  return (
    by === 'sign'
      ? (map as T[])[rashi]
      : (map as Record<string, T>)[classOfRashi(by as ClassedBy, rashi)]
  ) as T;
}

/** The rashi index and the degrees into it of a longitude, on the unrounded value. */
function split(longitude: number): { rashi: number; deg: number } {
  const lon = longitude >= 0 && longitude < 360 ? longitude : ((longitude % 360) + 360) % 360;
  const rashi = Math.min(11, Math.floor(lon / 30));
  return { rashi, deg: Math.max(0, lon - rashi * 30) };
}

/**
 * The part of a longitude, counted from 0: `floor(degree x parts / 30)` for a rule of equal parts, the index of the first range
 * with `degree < to` for a rule of ranges. A longitude on a boundary belongs to the later part (no tolerance).
 */
export function partIndex(rule: VargaRule, rashi: number, deg: number): number {
  if (rule.kind === 'parts') return Math.min(rule.parts - 1, Math.floor((deg * rule.parts) / 30));
  const list = pick(rule.by, rule.ranges, rashi);
  const i = list.findIndex((r) => deg < r.to);
  return i < 0 ? list.length - 1 : i;
}

/** The rashi index (0 = Mesha) of the part of a natal rashi and a degree into it. */
export function vargaSignAt(rule: VargaRule, rashi: number, deg: number): number {
  const k = partIndex(rule, rashi, deg);
  if (rule.kind === 'ranges') return (pick(rule.by, rule.ranges, rashi)[k] as VargaRange).sign - 1;
  const n = pick(rule.by, rule.start, rashi);
  const start = rule.start_from === 'natal' ? rashi + n - 1 : n - 1;
  return (start + k * rule.step) % 12;
}

/** The rashi index (0 = Mesha) of the sign that a rule gives a sidereal longitude, on the unrounded longitude. */
export function vargaSign(rule: VargaRule, longitude: number): number {
  const { rashi, deg } = split(longitude);
  return vargaSignAt(rule, rashi, deg);
}

export interface VargaRow {
  varga: number;
  /** The Ascendant's rashi index in this division, or null while the Ascendant column is unavailable. */
  lagna: number | null;
  grahas: Record<VedicGraha, number>;
}
export type VargaChart =
  | {
      ok: true;
      set: string;
      /** The Latin name of the set. */
      set_latin: string;
      rules: string;
      /** The Latin name of each division of the set, by number, in the set's order. */
      labels: Record<string, string>;
      rows: VargaRow[];
    }
  | { ok: false; reason: 'set_unknown' | 'rules_unknown' | 'rule_missing' };

/**
 * The divisions of a set for the nine grahas and, when the place allows, the Ascendant. `choice.set` and `choice.rules` are ids of the
 * pack (absent or null: the pack's default); an id the pack lacks is `ok: false` (the caller maps it to OPTION_INVALID). A table that is
 * not the default takes every division it does not hold from the default table. `longitudes` are the unrounded sidereal longitudes.
 */
export function vargaChart(
  data: VargasData,
  choice: { set?: string | null | undefined; rules?: string | null | undefined },
  longitudes: Readonly<Record<VedicGraha, number>>,
  lagna: number | null,
): VargaChart {
  const set = data.sets.find((s) => s.id === (choice.set ?? data.default_set));
  if (!set) return { ok: false, reason: 'set_unknown' };
  const table = data.tables.find((t) => t.id === (choice.rules ?? data.default_table));
  if (!table) return { ok: false, reason: 'rules_unknown' };
  const dflt = data.tables.find((t) => t.id === data.default_table);
  const rows: VargaRow[] = [];
  for (const n of set.vargas) {
    const rule = table.rules.find((r) => r.varga === n) ?? dflt?.rules.find((r) => r.varga === n);
    if (!rule) return { ok: false, reason: 'rule_missing' };
    rows.push({
      varga: n,
      lagna: lagna === null ? null : vargaSign(rule, lagna),
      grahas: Object.fromEntries(
        NINE_GRAHAS.map((g) => [g, vargaSign(rule, longitudes[g])]),
      ) as Record<VedicGraha, number>,
    });
  }
  return {
    ok: true,
    set: set.id,
    set_latin: set.latin,
    rules: table.id,
    labels: Object.fromEntries(set.vargas.map((n) => [String(n), data.names[n] ?? ''])),
    rows,
  };
}
