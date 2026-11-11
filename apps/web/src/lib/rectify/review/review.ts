// What the Review screen works out, apart from the markup (MRE.3 U6): which answer sits in which group, what an answer holds in words, what
// the audit says about it, and how the editor's fields become an answer. Arithmetic and mechanics only (P2): no word here says what a
// date, a sign, an event or a pillar means. Nothing here reads a clock or draws anything (P1).
import {
  type AnswerInput,
  type AnswerState,
  AnswerValue,
  type AnswerValueKind,
  ASC_MAX_ABS_LAT,
  type AuditRow,
  DATE_PRECISIONS,
  type DeriveResult,
  type EstimateLevel,
  EVENT_CATEGORIES,
  type Measure,
  PREDICATE_VALUE_KINDS,
  type Precision,
  QUESTION_CATEGORIES,
  type Question,
  type QuestionCategory,
  type QuestionPack,
  type RunnerKind,
  SUN_STATE_OPTIONS,
  TIME_PRECISIONS,
} from '@seshatlas/core';
import { formatNumber, type MessageKey, type Params, t } from '../../i18n/index.svelte.js';
import type { RunStatus } from '../run/run.svelte.js';

/** What the screen reads of the run store (`RunStore` fits; a test passes a small fake). */
export interface ReviewRun {
  readonly pack: QuestionPack | null;
  readonly result: DeriveResult | null;
  readonly resultCurrent: boolean;
  readonly level: EstimateLevel | null;
  readonly status: RunStatus;
  readonly ranOn: RunnerKind | null;
  run(opts?: { confirmed?: boolean }): Promise<boolean>;
}

// ------------------------------------------------------------------------------------------------ groups

export type GroupId = QuestionCategory | 'unknown' | 'other';
export interface Row {
  key: string;
  /** Absent when the pack in use has no such question (or is not loaded). */
  question: Question | undefined;
}
export interface Group {
  id: GroupId;
  rows: Row[];
}

/** `events#2` is the second answer to `events`. */
export const questionIdOf = (key: string): string => key.split('#')[0] ?? key;
const instanceOf = (key: string): number => Number(key.split('#')[1] ?? 0);

/**
 * The answers by the category of their question, in the order of the pack (a repeatable question by its number). An answer whose question
 * the pack lacks goes to `unknown`; with no pack at all everything goes to `other`.
 */
export function groupAnswers(keys: readonly string[], pack: QuestionPack | null): Group[] {
  const questions = pack?.questions ?? [];
  const at = new Map(questions.map((q, i) => [q.id, i]));
  const byId = new Map(questions.map((q) => [q.id, q]));
  const groups = new Map<GroupId, Row[]>();
  for (const key of keys) {
    const question = byId.get(questionIdOf(key));
    const id: GroupId = question ? question.category : pack ? 'unknown' : 'other';
    groups.set(id, [...(groups.get(id) ?? []), { key, question }]);
  }
  const order = (a: Row, b: Row) => {
    const ia = at.get(questionIdOf(a.key)) ?? Number.MAX_SAFE_INTEGER;
    const ib = at.get(questionIdOf(b.key)) ?? Number.MAX_SAFE_INTEGER;
    if (ia !== ib) return ia - ib;
    const qa = questionIdOf(a.key);
    const qb = questionIdOf(b.key);
    return qa === qb ? instanceOf(a.key) - instanceOf(b.key) : qa < qb ? -1 : 1;
  };
  const ids: GroupId[] = [...QUESTION_CATEGORIES, 'unknown', 'other'];
  return ids.flatMap((id) => {
    const rows = groups.get(id);
    return rows ? [{ id, rows: [...rows].sort(order) }] : [];
  });
}

// ------------------------------------------------------------------------------------------------ what an answer holds

/** The value kinds a question takes: what its predicate accepts, or an event for a soft question. */
export function kindsOf(q: Question | undefined): readonly AnswerValueKind[] {
  if (!q) return [];
  return q.predicate.kind === 'technique_rule'
    ? ['event']
    : PREDICATE_VALUE_KINDS[q.predicate.kind];
}

/** The kind the editor starts with: the value's own, else the first the question takes; null when neither is known. */
export const editKindOf = (
  q: Question | undefined,
  current: AnswerInput | undefined,
): AnswerValueKind | null => current?.value?.kind ?? kindsOf(q)[0] ?? null;

const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
/** 干支 are names that come from the calendar itself and are written as they are (like the chart screens do). */
export const stemBranch = (stem: number, branch: number): string =>
  `${STEMS[stem] ?? '?'}${BRANCHES[branch] ?? '?'}`;
export const branchChar = (branch: number): string => BRANCHES[branch] ?? '?';
/** The sixty pairs, in the order of the cycle: pair `i` is stem `i % 10` and branch `i % 12`. */
export const CYCLE = Array.from({ length: 60 }, (_, i) => stemBranch(i % 10, i % 12));

const list = (items: readonly string[]) => items.join(t('rectify.review.v.sep'));
const flag = (b: boolean | undefined) => (b ? 'yes' : 'no');

/** The value of an answer in words, for the list. */
export function describeValue(v: AnswerValue): string {
  switch (v.kind) {
    case 'choice':
      return t('rectify.review.opt', { o: v.option });
    case 'ganzhi':
      return stemBranch(v.ganzhi.stem, v.ganzhi.branch);
    case 'branches':
      return list(v.branches.map(branchChar));
    case 'branch':
      return t('rectify.review.v.branch', {
        animal: t('rectify.review.animal', { n: String(v.branch) }),
        char: branchChar(v.branch),
      });
    case 'sign':
      return t('rectify.review.sign', { n: String(v.sign) });
    case 'weekday':
      return t('rectify.review.weekday', { n: String(v.weekday) });
    case 'lunar_date':
      return v.year === undefined
        ? t('rectify.review.v.lunar', { month: v.month, day: v.day, leap: flag(v.leap) })
        : t('rectify.review.v.lunarY', {
            year: String(v.year),
            month: v.month,
            day: v.day,
            leap: flag(v.leap),
          });
    case 'yun_age':
      return t('rectify.review.v.yun', { years: v.years, months: v.months, days: v.days });
    case 'clock':
      return v.to === undefined ? v.from : t('rectify.review.v.span', { from: v.from, to: v.to });
    case 'date_range':
      return t('rectify.review.v.span', { from: v.from, to: v.to });
    case 'year_range':
      return t('rectify.review.v.span', { from: String(v.from_year), to: String(v.to_year) });
    case 'age_now':
      return t('rectify.review.v.age', { years: v.years, date: v.as_of });
    case 'event': {
      const category = t('rectify.review.event', { c: v.category });
      return v.note
        ? t('rectify.review.v.eventNote', { category, date: v.date, note: v.note })
        : t('rectify.review.v.event', { category, date: v.date });
    }
    case 'text':
      return v.text;
  }
}

/** The word for each state an answer can be in without a value. */
export const STATE_KEY: Record<Exclude<AnswerState, 'answered'>, MessageKey> = {
  skipped: 'rectify.review.state.skipped',
  unknown: 'rectify.review.state.unknown',
  declined: 'rectify.review.state.declined',
  cleared: 'rectify.review.state.cleared',
};

// ------------------------------------------------------------------------------------------------ the audit

/** What a screen reader hears after an action on a row. */
export type Heard = 'cleared' | 'skipped' | 'ignored' | 'unignored' | 'undone' | 'saved';

export interface Said {
  key: MessageKey;
  params?: Params;
}

export const measureText = (m: Measure): string =>
  t('rectify.review.m.all', {
    windows: t('rectify.review.m.windows', { n: m.windows }),
    days: t('rectify.review.m.days', { n: m.days }),
    hours: t('rectify.review.m.hours', {
      hours: formatNumber(Math.round(m.hours_per_day * 10) / 10),
    }),
  });

const INERT: Record<string, Said> = {
  guess: { key: 'rectify.review.audit.guess' },
  no_place: { key: 'rectify.review.audit.noPlace' },
  polar_latitude: { key: 'rectify.review.audit.polar', params: { lat: ASC_MAX_ABS_LAT } },
  value_refused: { key: 'rectify.review.audit.valueRefused' },
  missing_capability: { key: 'rectify.review.audit.missingCap' },
  no_rule: { key: 'rectify.review.audit.noRule' },
};

/**
 * What one answer did in the last search, as the engine's audit row says it (the reason is a stable code, worded here). `audit` is null
 * when no search has finished. The person's own ignore flag is read live, so it wins over an older row.
 */
export function auditOf(a: {
  state: AnswerState;
  ignored: boolean;
  audit: readonly AuditRow[] | null;
  key: string;
}): Said {
  if (a.ignored) return { key: 'rectify.review.audit.ignored' };
  if (a.state !== 'answered') return { key: 'rectify.review.audit.noValue' };
  if (a.audit === null) return { key: 'rectify.review.audit.notYet' };
  const row = a.audit.find((r) => r.answer === a.key);
  if (!row) return { key: 'rectify.review.audit.notIn' };
  switch (row.role) {
    case 'pruned':
      return {
        key: 'rectify.review.audit.pruned',
        params: { from: measureText(row.before), to: measureText(row.after) },
      };
    case 'ranked':
      return { key: 'rectify.review.audit.ranked' };
    case 'ignored':
      return { key: 'rectify.review.audit.ignored' };
    case 'unavailable':
      return {
        key: 'rectify.review.audit.unavailable',
        params: { cap: t('rectify.review.cap', { c: row.requires ?? '' }) },
      };
    case 'inert':
      return (
        INERT[row.reason ?? ''] ?? {
          key: 'rectify.review.audit.other',
          params: { code: row.reason ?? '' },
        }
      );
  }
}

// ------------------------------------------------------------------------------------------------ the editor

/** Every field of the editor as text, whatever the kind: the editor shows the ones the kind needs. */
export interface Fields {
  option: string;
  gz: string;
  branches: number[];
  branch: string;
  sign: string;
  weekday: string;
  ly: string;
  lm: string;
  ld: string;
  leap: boolean;
  yy: string;
  ym: string;
  yd: string;
  cfrom: string;
  cto: string;
  dfrom: string;
  dto: string;
  yfrom: string;
  yto: string;
  age: string;
  asof: string;
  ecat: string;
  edate: string;
  enote: string;
  text: string;
}

/** The fields filled from a value; `today` is the day a new "age now" answer is dated (the caller reads the clock). */
export function fieldsOf(
  v: AnswerValue | undefined,
  q: Question | undefined,
  today: string,
): Fields {
  const f: Fields = {
    option: q?.options?.[0] ?? SUN_STATE_OPTIONS[0],
    gz: '0',
    branches: [],
    branch: '0',
    sign: '0',
    weekday: '0',
    ly: '',
    lm: '1',
    ld: '1',
    leap: false,
    yy: '0',
    ym: '0',
    yd: '0',
    cfrom: '',
    cto: '',
    dfrom: '',
    dto: '',
    yfrom: '',
    yto: '',
    age: '',
    asof: today,
    // The id of a soft question names its kind of event.
    ecat: EVENT_CATEGORIES.find((c) => c === q?.id) ?? EVENT_CATEGORIES[0],
    edate: '',
    enote: '',
    text: '',
  };
  if (!v) return f;
  switch (v.kind) {
    case 'choice':
      f.option = v.option;
      break;
    case 'ganzhi':
      // the pair's place in the cycle of sixty: the number that is `stem` mod 10 and `branch` mod 12
      f.gz = String(
        Array.from({ length: 60 }, (_, i) => i).find(
          (i) => i % 10 === v.ganzhi.stem && i % 12 === v.ganzhi.branch,
        ) ?? 0,
      );
      break;
    case 'branches':
      f.branches = [...v.branches];
      break;
    case 'branch':
      f.branch = String(v.branch);
      break;
    case 'sign':
      f.sign = String(v.sign);
      break;
    case 'weekday':
      f.weekday = String(v.weekday);
      break;
    case 'lunar_date':
      f.ly = v.year === undefined ? '' : String(v.year);
      f.lm = String(v.month);
      f.ld = String(v.day);
      f.leap = v.leap === true;
      break;
    case 'yun_age':
      f.yy = String(v.years);
      f.ym = String(v.months);
      f.yd = String(v.days);
      break;
    case 'clock':
      f.cfrom = v.from;
      f.cto = v.to ?? '';
      break;
    case 'date_range':
      f.dfrom = v.from;
      f.dto = v.to;
      break;
    case 'year_range':
      f.yfrom = String(v.from_year);
      f.yto = String(v.to_year);
      break;
    case 'age_now':
      f.age = String(v.years);
      f.asof = v.as_of;
      break;
    case 'event':
      f.ecat = v.category;
      f.edate = v.date;
      f.enote = v.note ?? '';
      break;
    case 'text':
      f.text = v.text;
      break;
  }
  return f;
}

export type Built = { value: AnswerValue } | { problem: 'invalid' | 'order' };

const whole = (s: string) => (s.trim() === '' ? Number.NaN : Number(s));

/** The value the fields make for a kind, checked by the same schema the server uses, or the problem. */
export function valueFrom(kind: AnswerValueKind, f: Fields): Built {
  let draft: unknown;
  switch (kind) {
    case 'choice':
      draft = { kind, option: f.option };
      break;
    case 'ganzhi': {
      const i = whole(f.gz);
      draft = { kind, ganzhi: { stem: i % 10, branch: i % 12 } };
      break;
    }
    case 'branches':
      draft = { kind, branches: [...f.branches].sort((a, b) => a - b) };
      break;
    case 'branch':
      draft = { kind, branch: whole(f.branch) };
      break;
    case 'sign':
      draft = { kind, sign: whole(f.sign) };
      break;
    case 'weekday':
      draft = { kind, weekday: whole(f.weekday) };
      break;
    case 'lunar_date':
      draft = {
        kind,
        ...(f.ly.trim() === '' ? {} : { year: whole(f.ly) }),
        month: whole(f.lm),
        day: whole(f.ld),
        ...(f.leap ? { leap: true } : {}),
      };
      break;
    case 'yun_age':
      draft = { kind, years: whole(f.yy), months: whole(f.ym), days: whole(f.yd) };
      break;
    case 'clock':
      if (f.cto !== '' && f.cto < f.cfrom) return { problem: 'order' };
      draft = { kind, from: f.cfrom, ...(f.cto === '' ? {} : { to: f.cto }) };
      break;
    case 'date_range':
      if (f.dto !== '' && f.dfrom !== '' && f.dto < f.dfrom) return { problem: 'order' };
      draft = { kind, from: f.dfrom, to: f.dto };
      break;
    case 'year_range':
      if (whole(f.yto) < whole(f.yfrom)) return { problem: 'order' };
      draft = { kind, from_year: whole(f.yfrom), to_year: whole(f.yto) };
      break;
    case 'age_now':
      draft = { kind, years: whole(f.age), as_of: f.asof };
      break;
    case 'event':
      draft = {
        kind,
        category: f.ecat,
        date: f.edate,
        ...(f.enote.trim() === '' ? {} : { note: f.enote.trim() }),
      };
      break;
    case 'text':
      if (f.text.trim() === '') return { problem: 'invalid' };
      draft = { kind, text: f.text };
      break;
  }
  const parsed = AnswerValue.safeParse(draft);
  return parsed.success ? { value: parsed.data } : { problem: 'invalid' };
}

const TIME_KINDS: readonly AnswerValueKind[] = ['clock', 'branches'];
const DATE_KINDS: readonly AnswerValueKind[] = [
  'lunar_date',
  'date_range',
  'year_range',
  'age_now',
  'event',
];

/** The precisions the editor offers for a kind: a time precision for a clock, a date precision for a date; none for the rest. */
export const precisionsOf = (kind: AnswerValueKind): readonly Precision[] =>
  TIME_KINDS.includes(kind) ? TIME_PRECISIONS : DATE_KINDS.includes(kind) ? DATE_PRECISIONS : [];
