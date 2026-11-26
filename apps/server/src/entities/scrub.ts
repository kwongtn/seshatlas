// The optional text scrub of an entity purge (ADR-0024): `@Name` / `@Alias` and, if asked, plain
// occurrences of the name, aliases and pseudonym become the replacement. Matching is the redaction
// layer's (Latin word boundaries and any case, CJK substrings, NFKC and invisible characters folded),
// so what the importer links as a mention is what the scrub finds. Pure; the purge decides where it runs.
import {
  type ClientStored,
  type Horizon,
  type NameTerm,
  nameReplacer,
  type PurgeScrub,
  type SessionFields,
} from '@seshatlas/core';
import { foldName } from './mentions.js';

export interface ScrubTarget {
  name: string;
  aliases: readonly string[];
  /** MM.3c.1: the spellings typed for numerology and gematria; scrubbed like aliases. */
  spellings?: readonly string[];
  pseudonym: string;
}

export interface TextScrubber {
  /** True when no text can change (both options off, or every term skipped). */
  readonly idle: boolean;
  /** Terms left alone because another entry uses the same name, alias or pseudonym. */
  readonly skipped: number;
  text(s: string): string;
  /** Every string of a JSON value except the ones that are keys, enums or dates (a trailer). */
  json<T>(value: T): T;
}

// Trailer fields that are card keys, flags and dates, not prose (domain/trailer.ts).
const NOT_PROSE = new Set(['cards_referenced', 'flags', 'horizon', 'position', 'card']);
const SUMMARY_MAX = 800;

/**
 * `others`: every other entry's names, aliases, spellings and pseudonym. A term the target shares with one of them
 * is left alone (the importer links neither), and a longer name of someone else that contains one of the
 * target's terms ("Alex Wong" around "Alex") is kept as written.
 */
export function textScrubber(
  target: ScrubTarget,
  others: readonly string[],
  replacement: string,
  scrub: PurgeScrub,
): TextScrubber {
  const scrubbing = scrub.mentions || scrub.plain_names;
  const taken = new Set(others.map(foldName));
  let skipped = 0;
  const own = (terms: readonly string[], alias = false): NameTerm[] =>
    scrubbing
      ? terms.flatMap((text) => {
          if (!taken.has(foldName(text))) return [{ text, replacement, alias }];
          skipped++;
          return [];
        })
      : [];
  const real = [
    ...own([target.name]),
    ...own(target.aliases, true),
    ...own(target.spellings ?? [], true),
  ];
  const pseudonym = own([target.pseudonym]);
  // Only a name that contains one of ours can swallow it, so only those need guarding.
  const keys = [...real, ...pseudonym].map((n) => foldName(n.text));
  const guards: NameTerm[] = others
    .filter((o) => keys.some((k) => foldName(o).includes(k)))
    .map((text) => ({ text, replacement: null }));
  const mention = scrubbing ? nameReplacer([...real, ...guards], { mentions: true }) : null;
  // The pseudonym ("Person A") is what a model called the person in pasted replies; it goes with the name.
  const plain = scrub.plain_names ? nameReplacer([...real, ...pseudonym, ...guards]) : null;
  const text = (s: string) => {
    const at = mention ? mention(s) : s;
    return plain ? plain(at) : at;
  };
  const json = <T>(value: T): T => {
    const walk = (v: unknown, key: string): unknown => {
      if (typeof v === 'string') return NOT_PROSE.has(key) ? v : text(v);
      if (Array.isArray(v)) return v.map((x) => walk(x, key));
      if (v && typeof v === 'object')
        return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
      return v;
    };
    const out = walk(value, '');
    // A longer replacement must not push a trailer summary over its schema limit.
    const o = out as { summary?: unknown } | null;
    if (typeof o?.summary === 'string') o.summary = [...o.summary].slice(0, SUMMARY_MAX).join('');
    return out as T;
  };
  return { idle: !scrubbing, skipped, text, json };
}

type Text = (s: string) => string;

/** A cast's own note is free text (I Ching, M5); the rest of a cast is data. */
export const scrubCast = <T extends Record<string, unknown> | null>(text: Text, cast: T): T =>
  cast && typeof cast.note === 'string' ? { ...cast, note: text(cast.note) } : cast;

export interface ReadingProse {
  question: string;
  context_notes: string;
  question_category: string | null;
  cast: Record<string, unknown> | null;
  session: SessionFields | null;
}

/**
 * The prose of a reading's own fields: question, notes, category, the cast note and a session's own words (the summary the
 * client sees and the booking reference, M9). Shared by the entity purge and the transfer export, so both reach the same
 * fields; the caller decides what else (placements, interpretations, ...) it also rewrites.
 */
export function scrubReadingFields<T extends ReadingProse>(text: Text, r: T): T {
  const { session } = r;
  const orNull = (s: string | null) => (s === null ? null : text(s));
  return {
    ...r,
    question: text(r.question),
    context_notes: text(r.context_notes),
    question_category: orNull(r.question_category),
    cast: scrubCast(text, r.cast),
    session: session && {
      ...session,
      client_visible_summary: orNull(session.client_visible_summary),
      booking_ref: orNull(session.booking_ref),
    },
  };
}

/** A client's free text (M9): who sent them and what they said at intake. `contact` stays the ciphertext it is. */
export const scrubClient = (text: Text, was: ClientStored): ClientStored => ({
  ...was,
  intake_notes: was.intake_notes === null ? null : text(was.intake_notes),
  referral_source: was.referral_source === null ? null : text(was.referral_source),
});

/** A prediction's relative horizon ("after Alex returns") is free text of at most 100 characters (HorizonInput). */
export const scrubHorizon = (text: Text, h: Horizon): Horizon =>
  h.relative === null ? h : { ...h, relative: [...text(h.relative)].slice(0, 100).join('') };
