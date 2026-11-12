// The pure part of the Life events step (MRE.6 B1): which kinds of event the pack asks about, the dated entries of a kind, and how the
// fields of a form become one event answer. An entry is an ordinary answer of the pack's event question (`marriage#1`, `marriage#2`, ...,
// value kind `event`), so the store, the server, the engine and Review treat it as they treat one given on the Questions step.
// No Svelte here, so the rules are tested on their own.
import {
  type AnswerInput,
  type Confidence,
  EVENT_CATEGORIES,
  type EventCategory,
  type Question,
  type QuestionPack,
} from '@seshatlas/core';
import { inputFrom, LEAVE_STATES } from '../questions/questions.js';

/** How exact the date is. `unsure` keeps what was typed and compares it to the year (the coarsest length the engine knows). */
export const PRECISIONS = ['year', 'month', 'day', 'unsure'] as const;
export type EntryPrecision = (typeof PRECISIONS)[number];

type AnswerOf = (key: string) => AnswerInput | undefined;

/** One kind of event: the pack's question and the answer keys it may use. */
export interface Kind {
  id: EventCategory;
  question: Question;
  keys: readonly string[];
}

/** The pack's soft questions that ask for an event, in pack order. A soft question whose id is no event category cannot hold an event. */
export function eventKindsOf(pack: QuestionPack | null): Kind[] {
  return (pack?.questions ?? []).flatMap((question) => {
    const id = EVENT_CATEGORIES.find((c) => c === question.id);
    if (!id || question.strength !== 'soft') return [];
    const keys = question.repeat
      ? Array.from({ length: question.repeat }, (_, i) => `${id}#${i + 1}`)
      : [id];
    return [{ id, question, keys }];
  });
}

export interface Entry {
  key: string;
  precision: EntryPrecision;
  confidence: Confidence | undefined;
  date: string;
  note: string;
}

const FINE = { year: 0, month: 1, day: 2 } as const;
const lengthOf = (date: string): keyof typeof FINE =>
  date.length > 7 ? 'day' : date.length > 4 ? 'month' : 'year';

/** The exactness a stored date is read at: the coarser of its length and the stated precision (the engine does the same). */
function precisionFor(date: string, stated: string | undefined): EntryPrecision {
  const typed = lengthOf(date);
  if (stated === 'year' && typed !== 'year') return 'unsure';
  if (stated === 'month' || stated === 'day') return FINE[stated] < FINE[typed] ? stated : typed;
  return typed;
}

/** The answered entries of a kind, in key order. */
export function entriesOf(kind: Kind, answerOf: AnswerOf): Entry[] {
  return kind.keys.flatMap((key) => {
    const a = answerOf(key);
    const v = a?.value;
    if (a?.state !== 'answered' || v?.kind !== 'event') return [];
    return [
      {
        key,
        precision: precisionFor(v.date, a.precision),
        confidence: a.confidence,
        date: v.date,
        note: v.note ?? '',
      },
    ];
  });
}

/** How a kind was left (Skip, I don't know, Prefer not to say), if it was. */
export function leftOf(kind: Kind, answerOf: AnswerOf) {
  for (const key of kind.keys) {
    const state = LEAVE_STATES.find((s) => s === answerOf(key)?.state);
    if (state) return { key, state };
  }
  return null;
}

/** The slot for the next entry: the first that holds no entry (empty, cleared, or a Skip that the new entry replaces). Null when full. */
export function freeKey(kind: Kind, answerOf: AnswerOf): string | null {
  return kind.keys.find((key) => answerOf(key)?.state !== 'answered') ?? null;
}

// ---- the form

/** Everything the inputs hold, as text. */
export interface Draft {
  precision: EntryPrecision;
  year: string;
  month: string;
  day: string;
  confidence: Confidence;
  note: string;
}

export const emptyDraft = (): Draft => ({
  precision: 'year',
  year: '',
  month: '',
  day: '',
  confidence: 'think_so',
  note: '',
});

export function draftOf(e: Entry): Draft {
  const [year = '', month = '', day = ''] = e.date.split('-');
  return {
    precision: e.precision,
    year,
    month: month.replace(/^0/, ''),
    day: day.replace(/^0/, ''),
    confidence: e.confidence ?? 'think_so',
    note: e.note,
  };
}

/**
 * The answer a draft makes, or null while it is incomplete or outside what the contract allows (year 1850 to 2100, a month and a day
 * that exist). The date is as long as the chosen exactness; the stated precision is that length, or the year for `unsure`.
 */
export function inputOf(category: EventCategory, d: Draft): AnswerInput | null {
  const p = d.precision;
  const month = p === 'year' ? '' : d.month;
  const day = p === 'day' || p === 'unsure' ? d.day : '';
  if (p === 'month' && month.trim() === '') return null;
  if (p === 'day' && (month.trim() === '' || day.trim() === '')) return null;
  const input = inputFrom(
    'event',
    { category, year: d.year, month, day, note: d.note, confidence: d.confidence },
    '',
  );
  return input && { ...input, precision: p === 'unsure' ? 'year' : p };
}
