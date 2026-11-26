// The numerology numbers of an entity (SPEC §12.15, MM.3c): the life path, the birthday, the expression, the soul urge, the personality,
// the maturity, the karmic debt numbers, the karmic lessons, four pinnacles, four challenges and the bridge numbers, each number with the
// compound it was reduced from. Numbers and the tradition's names only: nothing says what a number means (P2). The arithmetic is
// `numerology-kernel.ts`; the letter tables, the sets of master numbers and the constants are the chart-data pack's (P4). The date parts
// need a birth (the civil date only: no time of day, gender or place is read); the name parts need the spelling the person typed on the
// entity (`ProviderInput.spelling.latin`) and never its `name`. A part without its input is `{ status: 'unavailable', reason }`, never a
// guess. The personal year, month and day are not here: the page computes them from a date the person types (`numerologyCycles`).
// The payload holds no spelling, no letter count and no value of a letter or a word; the cache key holds a hash of the spelling, never
// its text (P3).
import { ChartError, type ChartErrorCode, civilDateOf } from './chart.js';
import { contentHash, type I18nName, pickSchool } from './chart-data.js';
import {
  hasNumerologyData,
  NUM_LIFE_PATH_METHODS,
  NUM_Y_RULES,
  type NumBridgeSet,
  type NumerologyChartData,
  type NumerologyNumberKey,
  type NumerologySchool,
  type NumLetterTable,
  type NumMasterSet,
  parseNumerologyData,
} from './chart-data-numerology.js';
import {
  birthday as birthdayOf,
  bridge,
  challenges as challengesOf,
  debtHit,
  foldLatin,
  type LifePathMethod,
  lifePath as lifePathOf,
  maturity as maturityOf,
  nameNumbers,
  pinnacles as pinnaclesOf,
  type Reduced,
  type YRule,
} from './numerology-kernel.js';
import type { ProviderInput, ProviderOptions } from './types.js';

export const NUMEROLOGY = { id: 'numerology', version: '1' } as const;

/** The first and the last civil day the date parts are computed for: the Gregorian calendar from 1582-10-15 to 9999-12-31. */
const FIRST_DAY = 15_821_015;
const LAST_DAY = 99_991_231;

/**
 * Options of this provider that `ProviderOptions` does not hold yet (MM.3c phase 1: types.ts is not edited in this phase). A value
 * the person set beats the school's; one the code or the pack does not hold is `OPTION_INVALID`.
 */
export type NumerologyOptions = ProviderOptions & {
  master_numbers?: string | undefined;
  y_rule?: YRule | undefined;
  life_path_method?: LifePathMethod | undefined;
};

/** Why a part is not there, as the page words it. */
export type NumerologyMissing =
  | 'birth_required'
  | 'spelling_required'
  | 'spelling_unsupported'
  | 'no_letters';
export type NumerologyUnavailable = { status: 'unavailable'; reason: NumerologyMissing };
export type NumerologyNumber = { number: number; compound: number } | NumerologyUnavailable;
export type NumerologyPinnacle = {
  number: number;
  compound: number;
  first_age: number;
  last_age: number | null;
};
export type NumerologyDebt = { from: NumerologyNumberKey; number: number };
export type NumerologyBridge =
  | { between: [NumerologyNumberKey, NumerologyNumberKey]; number: number }
  | {
      between: [NumerologyNumberKey, NumerologyNumberKey];
      status: 'unavailable';
      reason: NumerologyMissing;
    };
/** A name in the languages of the payload (a pack key's name, never a meaning). */
export type NumerologyName = { en: string; 'zh-CN'?: string; 'zh-TW'?: string };

/** Keys in the order of SPEC §12.15; `labels` is last. */
export type NumerologyPayload = {
  life_path: NumerologyNumber;
  birthday: NumerologyNumber;
  expression: NumerologyNumber;
  soul_urge: NumerologyNumber;
  personality: NumerologyNumber;
  maturity: NumerologyNumber;
  karmic_debt: NumerologyDebt[] | NumerologyUnavailable;
  karmic_lessons: number[] | NumerologyUnavailable;
  pinnacles: NumerologyPinnacle[] | NumerologyUnavailable;
  challenges: number[] | NumerologyUnavailable;
  bridges: NumerologyBridge[];
  library: Record<string, string>;
  /** The resolved options and the school's conventions: ids, with the numbers of the two sets of master numbers so the page needs no pack. */
  options: {
    school: string;
    master_numbers: string;
    master_list: number[];
    y_rule: YRule;
    life_path_method: LifePathMethod;
    debt_scope: string;
    cycle_masters: string;
    cycle_master_list: number[];
    bridges: string;
  };
  /** `pack` is `id@version` of the pack the data came from (null when the caller gave none). */
  pack: { pack: string | null; hash: string; school: string };
  labels: { school: NumerologyName };
};

// ---- the typed states of a spelling ----

/**
 * MM.3c phase 1: `SPELLING_UNSUPPORTED` (and `SPELLING_REQUIRED` for gematria) join `ChartErrorCode` in phase 2, which then points this
 * helper at the code and drops the cast.
 */
const spellingError = (code: 'SPELLING_UNSUPPORTED', message: string) =>
  new ChartError(code as unknown as ChartErrorCode, message);

// ---- the pack ----

const parsed = new WeakMap<object, NumerologyChartData | null>();

/** The pack's data of a call: undefined without a pack of this adapter, null when it is invalid (parsed once per object). */
function load(files: ProviderOptions['chart_data']): NumerologyChartData | null | undefined {
  if (!files || !hasNumerologyData(files)) return undefined; // another adapter's data in a shared bag is not ours
  if (!parsed.has(files)) parsed.set(files, parseNumerologyData(files).data);
  return parsed.get(files);
}

/** The pack of a call, or a typed refusal: with no library behind it, no pack means no tables. */
export function numerologyData(files: ProviderOptions['chart_data']): NumerologyChartData {
  const d = load(files);
  if (d === undefined)
    throw new ChartError(
      'CHART_DATA_INVALID',
      'The numerology chart-data pack is not installed or not enabled.',
    );
  if (d === null)
    throw new ChartError('CHART_DATA_INVALID', 'The numerology chart-data pack is not valid.');
  return d;
}

const own = <T>(o: Record<string, T>, k: string): T | undefined =>
  Object.hasOwn(o, k) ? o[k] : undefined;

const badOption = (what: string) =>
  new ChartError('OPTION_INVALID', `${what} is not one of the values this chart accepts.`);

export interface NumerologyResolved {
  school: NumerologySchool;
  letters: NumLetterTable;
  masters: NumMasterSet;
  cycleMasters: NumMasterSet;
  bridges: NumBridgeSet;
  y_rule: YRule;
  life_path_method: LifePathMethod;
}

/**
 * The options a call resolves to: a value the person set beats the school's, which beats the built-in default. A value the code or
 * the pack does not hold is `OPTION_INVALID` with a fixed sentence that echoes nothing; a school the pack lacks is `SCHOOL_UNKNOWN`.
 */
export function resolveNumerologyOptions(
  data: NumerologyChartData,
  opts: NumerologyOptions,
): NumerologyResolved {
  const y = opts.y_rule;
  if (y !== undefined && !(NUM_Y_RULES as readonly unknown[]).includes(y))
    throw badOption('y_rule');
  const m = opts.life_path_method;
  if (m !== undefined && !(NUM_LIFE_PATH_METHODS as readonly unknown[]).includes(m))
    throw badOption('life_path_method');
  const mn = opts.master_numbers;
  if (mn !== undefined && (typeof mn !== 'string' || !Object.hasOwn(data.master_sets, mn)))
    throw badOption('master_numbers');
  if (opts.school !== undefined && typeof opts.school !== 'string') throw badOption('school');
  const school = pickSchool(data, opts.school);
  if (school === undefined)
    throw new ChartError('SCHOOL_UNKNOWN', 'The chart-data pack has no school with that id.');
  if (school === null)
    throw new ChartError('CHART_DATA_INVALID', 'The numerology chart-data pack has no school.');
  const letters = own(data.letters, school.letters);
  const masters = own(data.master_sets, mn ?? school.masters);
  const cycleMasters = own(data.master_sets, school.cycle_masters);
  const bridges = own(data.bridge_sets, school.bridges);
  if (!letters || !masters || !cycleMasters || !bridges)
    throw new ChartError('CHART_DATA_INVALID', 'The school names a table the pack lacks.');
  return {
    school,
    letters,
    masters,
    cycleMasters,
    bridges,
    y_rule: y ?? school.y_rule,
    life_path_method: m ?? school.life_path_method,
  };
}

// ---- the inputs ----

/** The civil date of the birth, or null without a birth; outside 1582-10-15 to 9999-12-31 is `DATE_OUT_OF_RANGE`. */
function birthDate(input: ProviderInput) {
  if (!input.birth) return null;
  const c = civilDateOf(input.birth);
  const n = c.y * 10_000 + c.m * 100 + c.d;
  if (n < FIRST_DAY || n > LAST_DAY)
    throw new ChartError(
      'DATE_OUT_OF_RANGE',
      'The birth is outside the supported dates. The numerology numbers are computed for the dates 1582-10-15 to 9999-12-31 only.',
    );
  return c;
}

type Spelling = { kind: 'none' } | { kind: 'unsupported' } | { kind: 'ok'; letters: string[] };

/** The Latin spelling of the entity (never its name): none, one that holds a character with no value, or its letters. */
function readSpelling(input: ProviderInput): Spelling {
  const t = input.spelling?.latin;
  if (typeof t !== 'string' || t.trim() === '') return { kind: 'none' };
  const f = foldLatin(t);
  return f.ok ? { kind: 'ok', letters: f.letters } : { kind: 'unsupported' };
}

// ---- the payload ----

const unavailable = (reason: NumerologyMissing): NumerologyUnavailable => ({
  status: 'unavailable',
  reason,
});
const isUnavailable = (x: unknown): x is NumerologyUnavailable =>
  typeof x === 'object' && x !== null && 'status' in x;

/** A pack name as the payload carries it: English, and Chinese in the two scripts when the pack gives it (`zh` serves both). */
function nameOf(n: I18nName): NumerologyName {
  if (typeof n === 'string') return { en: n };
  const cn = n['zh-CN'] ?? n.zh;
  const tw = n['zh-TW'] ?? n.zh;
  return { en: n.en ?? cn ?? tw ?? '', ...(cn && { 'zh-CN': cn }), ...(tw && { 'zh-TW': tw }) };
}

const plainNumber = (r: Reduced): { number: number; compound: number } => ({
  number: r.number,
  compound: r.compound,
});

/** The provider's payload. Throws ChartError when no part can be computed or an option or the pack is not valid (never a guess). */
export function numerologyFacts(
  input: ProviderInput,
  opts: NumerologyOptions = {},
): NumerologyPayload {
  const data = numerologyData(opts.chart_data);
  const o = resolveNumerologyOptions(data, opts);
  const date = birthDate(input);
  const spelling = readSpelling(input);
  if (!date && spelling.kind !== 'ok')
    throw spelling.kind === 'none'
      ? new ChartError(
          'BIRTH_REQUIRED',
          'This chart needs the entity birth data or a spelling typed on the entry.',
        )
      : spellingError(
          'SPELLING_UNSUPPORTED',
          'The spelling holds a letter that has no value in the table.',
        );
  if (!date && spelling.kind === 'ok' && spelling.letters.length === 0)
    throw spellingError('SPELLING_UNSUPPORTED', 'The spelling holds no letter that has a value.');

  const masters = o.masters.numbers;
  const nameReason: NumerologyMissing =
    spelling.kind === 'none'
      ? 'spelling_required'
      : spelling.kind === 'unsupported'
        ? 'spelling_unsupported'
        : 'no_letters';
  const names =
    spelling.kind === 'ok' ? nameNumbers(spelling.letters, o.letters, masters, o.y_rule) : null;
  const name = (r: Reduced | null | undefined): NumerologyNumber =>
    r ? plainNumber(r) : unavailable(nameReason);

  const life_path: NumerologyNumber = date
    ? plainNumber(lifePathOf(date, masters, o.life_path_method))
    : unavailable('birth_required');
  const birthday: NumerologyNumber = date
    ? plainNumber(birthdayOf(date, masters))
    : unavailable('birth_required');
  const expression = name(names?.expression);
  const soul_urge = name(names?.soul_urge);
  const personality = name(names?.personality);
  const maturity: NumerologyNumber = isUnavailable(life_path)
    ? unavailable(life_path.reason)
    : isUnavailable(expression)
      ? unavailable(expression.reason)
      : plainNumber(maturityOf(life_path.number, expression.number, masters));

  const byKey: Record<NumerologyNumberKey, NumerologyNumber> = {
    life_path,
    birthday,
    expression,
    soul_urge,
    personality,
    maturity,
  };

  // The debt of a number is listed only when every number the pack checks could be computed: a missing one is not "no debt".
  const missing = data.karmic_debt.from.map((k) => byKey[k]).find(isUnavailable);
  const karmic_debt: NumerologyPayload['karmic_debt'] = missing
    ? unavailable(missing.reason)
    : data.karmic_debt.from.flatMap((from) => {
        const n = byKey[from];
        const hit = isUnavailable(n)
          ? null
          : debtHit(n.compound, data.karmic_debt.numbers, o.school.debt_scope);
        return hit === null ? [] : [{ from, number: hit }];
      });

  const karmic_lessons: NumerologyPayload['karmic_lessons'] =
    names?.lessons ?? unavailable(nameReason);
  const pinnacles: NumerologyPayload['pinnacles'] =
    date && !isUnavailable(life_path)
      ? pinnaclesOf(date, life_path.number, masters, data.pinnacles)
      : unavailable('birth_required');
  const challenges: NumerologyPayload['challenges'] = date
    ? challengesOf(date)
    : unavailable('birth_required');
  const bridges = o.bridges.pairs.map(([a, b]): NumerologyBridge => {
    const x = byKey[a];
    const y = byKey[b];
    if (isUnavailable(x)) return { between: [a, b], status: 'unavailable', reason: x.reason };
    if (isUnavailable(y)) return { between: [a, b], status: 'unavailable', reason: y.reason };
    return { between: [a, b], number: bridge(x.number, y.number) };
  });

  return {
    life_path,
    birthday,
    expression,
    soul_urge,
    personality,
    maturity,
    karmic_debt,
    karmic_lessons,
    pinnacles,
    challenges,
    bridges,
    library: {},
    options: {
      school: o.school.id,
      master_numbers: o.masters.id,
      master_list: [...o.masters.numbers],
      y_rule: o.y_rule,
      life_path_method: o.life_path_method,
      debt_scope: o.school.debt_scope,
      cycle_masters: o.cycleMasters.id,
      cycle_master_list: [...o.cycleMasters.numbers],
      bridges: o.bridges.id,
    },
    pack: { pack: opts.chart_pack ?? null, hash: data.hash, school: o.school.id },
    labels: { school: nameOf(o.school.name) },
  };
}

/**
 * What the cache key needs beyond the birth and the as-of instant (the head has them): the resolved options (the raw ones when the
 * pack is unusable), a HASH of the Latin spelling (never its text: the key stays in the owner's database, and a text in it would
 * leak the name) and the pack. Never throws (a key is built before a chart is tried).
 */
export function numerologyKeyParts(input: ProviderInput, opts: NumerologyOptions): unknown[] {
  const d = load(opts.chart_data);
  let resolved: NumerologyResolved | null = null;
  if (d) {
    try {
      resolved = resolveNumerologyOptions(d, opts);
    } catch {
      resolved = null; // compute() reports the typed error
    }
  }
  const latin = input.spelling?.latin;
  return [
    {
      school: resolved?.school.id ?? opts.school ?? null,
      master_numbers: resolved?.masters.id ?? opts.master_numbers ?? null,
      y_rule: resolved?.y_rule ?? opts.y_rule ?? null,
      life_path_method: resolved?.life_path_method ?? opts.life_path_method ?? null,
    },
    typeof latin === 'string' && latin.trim() !== '' ? contentHash({ latin }) : null,
    d ? { pack: opts.chart_pack ?? null, hash: d.hash } : null,
  ];
}
