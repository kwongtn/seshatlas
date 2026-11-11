// The pure part of the Questions screen (MRE.3 U4): which questions are open, under which answer key, and how the fields of a form
// become one `AnswerInput`. No Svelte here, so the rules are tested on their own.
import {
  AnswerInput,
  type AnswerState,
  type AnswersMap,
  AnswerValue,
  type AnswerValueKind,
  appliesNow,
  type CaseSettings,
  type Confidence,
  DATE_PRECISIONS,
  type DeriveResult,
  type NextQuestion,
  PREDICATE_VALUE_KINDS,
  type Precision,
  type Question,
  type QuestionPack,
  TIME_PRECISIONS,
} from '@seshatlas/core';

export const SIGNS = [
  'aries',
  'taurus',
  'gemini',
  'cancer',
  'leo',
  'virgo',
  'libra',
  'scorpio',
  'sagittarius',
  'capricorn',
  'aquarius',
  'pisces',
] as const;
export const ANIMALS = [
  'rat',
  'ox',
  'tiger',
  'rabbit',
  'dragon',
  'snake',
  'horse',
  'goat',
  'monkey',
  'rooster',
  'dog',
  'pig',
] as const;
export const STEMS = '甲乙丙丁戊己庚辛壬癸';
export const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
export const CONFIDENCE_CHOICES: readonly Confidence[] = ['certain', 'think_so', 'guess'];
/** The three ways to leave a question: they are the same to the search (contracts 4.1). */
export const LEAVE_STATES = ['skipped', 'unknown', 'declined'] as const;

/** `events#2` -> `events`. */
export const questionOf = (key: string): string => key.split('#')[0] ?? key;

/** The value kinds a question takes: its predicate's, or an event for a soft rule. */
export function kindsOf(q: Question): readonly AnswerValueKind[] {
  return q.predicate.kind === 'technique_rule'
    ? ['event']
    : PREDICATE_VALUE_KINDS[q.predicate.kind];
}

/** The roundings that mean something for a kind: a clock time or a date range. Others have no precision. */
export function precisionsOf(kind: AnswerValueKind): readonly Precision[] {
  return kind === 'clock' ? TIME_PRECISIONS : kind === 'date_range' ? DATE_PRECISIONS : [];
}

/**
 * The key the next answer to `q` is stored under, or null when the question is dealt with: answered, skipped and so on, up to its
 * `repeat` (a cleared answer is open again). A repeatable question uses `id#1`, `id#2`, ... and takes the first free number.
 */
export function nextKey(
  q: Question,
  keys: Iterable<string>,
  stateOf: (key: string) => AnswerState | undefined,
): string | null {
  const live = (k: string) => {
    const s = stateOf(k);
    return s !== undefined && s !== 'cleared';
  };
  const limit = q.repeat ?? 1;
  if ([...keys].filter((k) => questionOf(k) === q.id && live(k)).length >= limit) return null;
  if (!q.repeat) return q.id;
  for (let n = 1; n <= limit; n++) if (!live(`${q.id}#${n}`)) return `${q.id}#${n}`;
  return null;
}

export interface Suggested {
  question: Question;
  /** The engine's numbers for it; absent when the question comes from the pack's own order. */
  next?: NextQuestion;
}
type Ctx = { settings: CaseSettings; answers: AnswersMap };

const byId = (pack: QuestionPack) => new Map(pack.questions.map((q) => [q.id, q]));

/**
 * The questions to ask, best first. With a result it is the engine's list (gain, effort and rank are its). Without one (the search
 * has not run, or failed) the case still works: the pack's hard questions in the pack's order that apply, documents apart.
 */
export function suggestedOf(
  pack: QuestionPack,
  result: DeriveResult | null,
  ctx: Ctx,
): Suggested[] {
  if (result) {
    const known = byId(pack);
    return result.next_questions.flatMap((next) => {
      const question = known.get(next.question);
      return question ? [{ question, next }] : [];
    });
  }
  return pack.questions
    .filter((q) => q.strength === 'hard' && q.category !== 'documents' && appliesNow(q, ctx))
    .map((question) => ({ question }));
}

/** Records that would settle it: the engine's list, else every document question of the pack. */
export function documentsOf(pack: QuestionPack, result: DeriveResult | null, ctx: Ctx): Question[] {
  if (!result)
    return pack.questions.filter((q) => q.category === 'documents' && appliesNow(q, ctx));
  const known = byId(pack);
  return result.settle.flatMap((id) => known.get(id) ?? []);
}

/** The bounding questions of a low-input result, cheapest first as the engine gave them. */
export function boundingOf(pack: QuestionPack, result: DeriveResult | null): Question[] {
  if (!result) return [];
  const known = byId(pack);
  return result.low_input.bounding_questions.flatMap((id) => known.get(id) ?? []);
}

// ---- forms

/** Text inputs always hold a string (an input bound to nothing is refused); a select holds one once something is chosen. */
const EMPTY = {
  year: '',
  month: '',
  day: '',
  years: '',
  months: '',
  days: '',
  from: '',
  to: '',
  from_year: '',
  to_year: '',
  note: '',
  text: '',
  branches: '',
  leap: '',
};
/** Everything the inputs of a question hold, as the text they hold. */
export type Fields = typeof EMPTY & { confidence: string } & Partial<
    Record<'option' | 'pair' | 'branch' | 'sign' | 'weekday' | 'category' | 'precision', string>
  >;

/** Nothing is chosen for the person: the selects start empty. A 起运 age starts at 0 months and 0 days. */
export function defaultsOf(q: Question, kind: AnswerValueKind): Fields {
  const document = q.category === 'documents';
  const f: Fields = { ...EMPTY, confidence: document ? 'certain' : 'think_so' };
  if (kind === 'yun_age') Object.assign(f, { months: '0', days: '0' });
  if (kind === 'clock') f.precision = document ? 'exact' : '15min';
  if (kind === 'date_range') f.precision = document ? 'day' : 'month';
  return f;
}

// An input may hand back a number or null; fields are read as text either way.
const text = (s: unknown) => String(s ?? '').trim();
const whole = (s: unknown): number | undefined =>
  /^\d+$/.test(text(s)) ? Number(text(s)) : undefined;
const optional = (s: string | undefined) => (text(s) === '' ? undefined : text(s));

/** `YYYY`, `YYYY-MM` or `YYYY-MM-DD`: the length of what the person knew. A day needs a month. */
function looseDate(f: Partial<Fields>): string | null {
  const year = whole(f.year);
  const month = optional(f.month);
  const day = optional(f.day);
  if (year === undefined || year < 1850 || year > 2100) return null;
  if (month === undefined) return day === undefined ? String(year) : null;
  const m = whole(month);
  if (m === undefined || m < 1 || m > 12) return null;
  const ym = `${year}-${String(m).padStart(2, '0')}`;
  if (day === undefined) return ym;
  const d = whole(day);
  if (d === undefined || d < 1 || d > new Date(Date.UTC(year, m, 0)).getUTCDate()) return null;
  return `${ym}-${String(d).padStart(2, '0')}`;
}

/** The value the fields hold, or null when they are incomplete or outside what the contract allows. */
export function valueFrom(
  kind: AnswerValueKind,
  f: Partial<Fields>,
  today: string,
): AnswerValue | null {
  let raw: unknown = null;
  switch (kind) {
    case 'choice':
      raw = { kind, option: text(f.option) };
      break;
    case 'ganzhi': {
      const [stem, branch] = (f.pair ?? '').split(':').map(whole);
      raw = { kind, ganzhi: { stem, branch } };
      break;
    }
    case 'branches':
      raw = { kind, branches: (f.branches ?? '').split(',').filter(Boolean).map(Number) };
      break;
    case 'branch':
      raw = { kind, branch: whole(f.branch) };
      break;
    case 'sign':
      raw = { kind, sign: whole(f.sign) };
      break;
    case 'weekday':
      raw = { kind, weekday: whole(f.weekday) };
      break;
    case 'lunar_date':
      raw = {
        kind,
        year: whole(f.year),
        month: whole(f.month),
        day: whole(f.day),
        leap: f.leap === 'on' ? true : undefined,
      };
      break;
    case 'yun_age':
      raw = { kind, years: whole(f.years), months: whole(f.months), days: whole(f.days) };
      break;
    case 'clock':
      raw = { kind, from: text(f.from), to: optional(f.to) };
      break;
    case 'date_range':
      if (text(f.from) > text(f.to)) return null;
      raw = { kind, from: text(f.from), to: text(f.to) };
      break;
    case 'year_range': {
      const from_year = whole(f.from_year);
      const to_year = whole(f.to_year);
      if (from_year === undefined || to_year === undefined || from_year > to_year) return null;
      raw = { kind, from_year, to_year };
      break;
    }
    case 'age_now':
      raw = { kind, years: whole(f.years), as_of: today };
      break;
    case 'event': {
      const date = looseDate(f);
      if (!date) return null;
      raw = { kind, category: text(f.category), date, note: optional(f.note) };
      break;
    }
    case 'text':
      if (text(f.text) === '') return null;
      raw = { kind, text: text(f.text) };
      break;
  }
  const parsed = AnswerValue.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** An event date is as precise as what was typed. */
function eventPrecision(f: Partial<Fields>): Precision {
  return optional(f.day) !== undefined ? 'day' : optional(f.month) !== undefined ? 'month' : 'year';
}

/** The whole answer, or null while the fields do not make a valid one. */
export function inputFrom(
  kind: AnswerValueKind,
  f: Partial<Fields>,
  today: string,
): AnswerInput | null {
  const value = valueFrom(kind, f, today);
  if (!value) return null;
  const precision =
    kind === 'event' ? eventPrecision(f) : precisionsOf(kind).find((p) => p === f.precision);
  const confidence = CONFIDENCE_CHOICES.find((c) => c === f.confidence);
  const parsed = AnswerInput.safeParse({
    state: 'answered',
    value,
    ...(precision ? { precision } : {}),
    ...(confidence ? { confidence } : {}),
  });
  return parsed.success ? parsed.data : null;
}

/** The hour range of a 时辰 branch as a clock span, 子 = 23:00 to 01:00. */
export function branchHours(i: number): string {
  const from = (23 + 2 * i) % 24;
  const pad = (h: number) => `${String(h).padStart(2, '0')}:00`;
  return `${pad(from)}–${pad((from + 2) % 24)}`;
}

/** The local calendar day, `YYYY-MM-DD`: the day a "how old now" answer was said. */
export function todayLocal(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
