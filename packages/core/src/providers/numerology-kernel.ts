// The arithmetic of numerology (SPEC §12.15, MM.3c): pure integer functions, no pack types, no clock and no random call. The
// letter tables, the sets of master numbers and the other constants are arguments (the chart-data pack's, P4); the rules that use
// them live here (P2: numbers only, nothing says what a number means). The browser panel imports `numerologyCycles` and
// `parseCycleDate` from here, so the personal year, month and day are computed on the page from the birth month and day and a
// date the person types, and nothing of it reaches the provider, a snapshot, a bundle or an export.

/** A date as year, month and day of the civil calendar. */
export interface CivilDate {
  y: number;
  m: number;
  d: number;
}
/** A number and the compound (the sum) it was reduced from; a number under 10 or a master number has the compound it came from too. */
export interface Reduced {
  number: number;
  compound: number;
}

export type LifePathMethod = 'reduce-parts' | 'sum-digits';
export type YRule = 'consonant' | 'vowel';
export type DebtScope = 'compound' | 'any-step';

/** The sum of the decimal digits of a non-negative integer. */
export function digitSum(n: number): number {
  let s = 0;
  for (let x = Math.abs(Math.trunc(n)); x > 0; x = Math.floor(x / 10)) s += x % 10;
  return s;
}

/**
 * To reduce a number is to add its digits again and again until one digit is left, stopping at once at a master number of the
 * set `masters`; a number under 10, or already in the set, is not reduced (so 44 is not a master and gives 8).
 */
export function reduce(n: number, masters: readonly number[] = []): number {
  let x = n;
  while (x >= 10 && !masters.includes(x)) x = digitSum(x);
  return x;
}

/** The number reduced to one digit, masters not kept. */
export const oneDigit = (n: number): number => reduce(n, []);

/** The totals from `n` down to one digit (58 gives 58, 13, 4); a master is not a stopping place here. */
export function chain(n: number): number[] {
  const out = [n];
  for (let x = n; x >= 10; ) {
    x = digitSum(x);
    out.push(x);
  }
  return out;
}

const reducedOf = (compound: number, masters: readonly number[]): Reduced => ({
  number: reduce(compound, masters),
  compound,
});

/**
 * The life path. `reduce-parts`: the sum of the day, the month and the year, each reduced (masters kept), reduced again.
 * `sum-digits`: the sum of the eight digits of the date, reduced. The two differ for about 14 percent of dates, always where a
 * master number survives on one side.
 */
export function lifePath(
  date: CivilDate,
  masters: readonly number[],
  method: LifePathMethod,
): Reduced {
  const compound =
    method === 'sum-digits'
      ? digitSum(date.y) + digitSum(date.m) + digitSum(date.d)
      : reduce(date.d, masters) + reduce(date.m, masters) + reduce(date.y, masters);
  return reducedOf(compound, masters);
}

/** The birthday: the day of the month, reduced; its compound is the day. */
export const birthday = (date: CivilDate, masters: readonly number[]): Reduced =>
  reducedOf(date.d, masters);

/** The maturity: the life path plus the expression, both already reduced, reduced again. */
export const maturity = (
  lifePathNumber: number,
  expressionNumber: number,
  masters: readonly number[],
): Reduced => reducedOf(lifePathNumber + expressionNumber, masters);

// ---- the spelling ----

/** Spaces, hyphens, apostrophes (U+0027, U+2019) and full stops carry no value and are not an error. */
const IGNORED = /^[\s\-'’.]$/u;
const COMBINING = /\p{M}/gu;
const LATIN = /^[A-Za-z]$/;

export type Folded = { ok: true; letters: string[] } | { ok: false };

/**
 * The letters of a spelling, lower case a to z: NFD, every combining mark removed (so é counts as e), then only A to Z count. A
 * character with no base letter (ß, æ, ø, ł, a digit, a letter of another script) makes the whole spelling unreadable: never a
 * guess, never a fold the sources do not state. The case is not changed by `toUpperCase`, which would turn ß into SS.
 */
export function foldLatin(text: string): Folded {
  const letters: string[] = [];
  for (const c of text.normalize('NFD').replace(COMBINING, '')) {
    if (LATIN.test(c)) letters.push(c.toLowerCase());
    else if (!IGNORED.test(c)) return { ok: false };
  }
  return { ok: true, letters };
}

/** A letter table of the pack: the value of each letter a to z, the vowels and the range of the values (for the lessons). */
export interface LetterTable {
  values: Readonly<Record<string, number>>;
  vowels: readonly string[];
  range: { min: number; max: number };
}

export interface NameNumbers {
  /** The sum of all the letters, or null when the spelling has none. */
  expression: Reduced | null;
  /** The sum of the vowels (Y under `y_rule: vowel`), or null when there is no vowel. */
  soul_urge: Reduced | null;
  /** The sum of every other letter (W always one of them), or null when there is none. */
  personality: Reduced | null;
  /** The values of the table that no letter has, in increasing order; `null` for a spelling with no letter. */
  lessons: number[] | null;
}

/** The name numbers of the letters of a spelling (`foldLatin`). A group with no letter is null, never 0. */
export function nameNumbers(
  letters: readonly string[],
  table: LetterTable,
  masters: readonly number[],
  yRule: YRule,
): NameNumbers {
  let all = 0;
  let vow = 0;
  let con = 0;
  let nVow = 0;
  let nCon = 0;
  const seen = new Set<number>();
  for (const l of letters) {
    const v = table.values[l] ?? 0;
    seen.add(v);
    all += v;
    if (table.vowels.includes(l) || (l === 'y' && yRule === 'vowel')) {
      vow += v;
      nVow++;
    } else {
      con += v;
      nCon++;
    }
  }
  const lessons: number[] = [];
  for (let v = table.range.min; v <= table.range.max; v++) if (!seen.has(v)) lessons.push(v);
  return {
    expression: letters.length ? reducedOf(all, masters) : null,
    soul_urge: nVow ? reducedOf(vow, masters) : null,
    personality: nCon ? reducedOf(con, masters) : null,
    lessons: letters.length ? lessons : null,
  };
}

// ---- karmic debt ----

/**
 * The debt number a compound hits, or null. `compound`: the compound itself is one of the numbers. `any-step`: any total on the way
 * to the single digit is (58, 13, 4 holds 13).
 */
export function debtHit(
  compound: number,
  debts: readonly number[],
  scope: DebtScope,
): number | null {
  if (scope === 'compound') return debts.includes(compound) ? compound : null;
  return chain(compound).find((x) => debts.includes(x)) ?? null;
}

// ---- pinnacles, challenges, bridges ----

export interface Pinnacle extends Reduced {
  first_age: number;
  /** The last four's `last_age` is null: it has no end. */
  last_age: number | null;
}
export interface PinnacleRules {
  /** The first pinnacle ends at this age minus the life path reduced to one digit. */
  first_ends_at: number;
  /** The second and the third last this many years. */
  span: number;
}

/**
 * The four pinnacles: with m, d and y the month, the day and the year each reduced (masters kept), the first is m plus d, the
 * second d plus y, the third the first plus the second (as reduced) and the fourth m plus y, each reduced. The ages are those of the
 * pack's rules: the first ends at 36 minus L (the life path to one digit), the next two last nine years each, the fourth has no end.
 */
export function pinnacles(
  date: CivilDate,
  lifePathNumber: number,
  masters: readonly number[],
  rules: PinnacleRules,
): Pinnacle[] {
  const m = reduce(date.m, masters);
  const d = reduce(date.d, masters);
  const y = reduce(date.y, masters);
  const p1 = reducedOf(m + d, masters);
  const p2 = reducedOf(d + y, masters);
  const p3 = reducedOf(p1.number + p2.number, masters);
  const p4 = reducedOf(m + y, masters);
  const ends = rules.first_ends_at - oneDigit(lifePathNumber);
  return [p1, p2, p3, p4].map((p, i, all) => ({
    ...p,
    first_age: i === 0 ? 0 : ends + rules.span * (i - 1) + 1,
    last_age: i === all.length - 1 ? null : ends + rules.span * i,
  }));
}

/** The four challenges: m, d and y each reduced to one digit; |m - d|, |d - y|, the difference of those two, and |m - y|. A zero stays 0. */
export function challenges(date: CivilDate): [number, number, number, number] {
  const m = oneDigit(date.m);
  const d = oneDigit(date.d);
  const y = oneDigit(date.y);
  const c1 = Math.abs(m - d);
  const c2 = Math.abs(d - y);
  return [c1, c2, Math.abs(c1 - c2), Math.abs(m - y)];
}

/** A bridge number: the difference, without sign, of two numbers each reduced to one digit. */
export const bridge = (a: number, b: number): number => Math.abs(oneDigit(a) - oneDigit(b));

// ---- personal year, month and day (computed on the page, never by the provider) ----

export interface PersonalCycles {
  year: number;
  month: number;
  day: number;
}

/**
 * The personal year, month and day for a date the person types. The year is the birth month, the birth day and the year of the typed
 * date, each reduced to one digit, added and reduced; the month is the personal year plus the month of the typed date; the day is the
 * personal month plus the day of the typed date, each reduced. `masters` are the numbers a result may stop at (the school's
 * `cycle_masters`; none by default, so each is one digit). There is no default for the date.
 */
export function numerologyCycles(
  birthMonth: number,
  birthDay: number,
  date: CivilDate,
  masters: readonly number[] = [],
): PersonalCycles {
  const year = reduce(oneDigit(birthMonth) + oneDigit(birthDay) + oneDigit(date.y), masters);
  const month = reduce(year + oneDigit(date.m), masters);
  const day = reduce(month + oneDigit(date.d), masters);
  return { year, month, day };
}

const daysIn = (y: number, m: number) =>
  m === 2
    ? y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
      ? 29
      : 28
    : [4, 6, 9, 11].includes(m)
      ? 30
      : 31;

/** `YYYY-MM-DD` as typed in a date field, or null when it is not a real date of the calendar. Never a default. */
export function parseCycleDate(text: string): CivilDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const date = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  return date.y >= 1 &&
    date.m >= 1 &&
    date.m <= 12 &&
    date.d >= 1 &&
    date.d <= daysIn(date.y, date.m)
    ? date
    : null;
}
