// Trailer extraction (SPEC §10.2 rules 1 and 2). Never throws: a pasted answer is always saved.
import type { z } from 'zod';
import { Trailer } from '../domain/trailer.js';
import { wellFormed, wellFormedDeep } from '../search/well-formed.js';
import { findFences, type Span, trailerCandidates } from './scan.js';

export interface TrailerExtraction {
  /** The text with the trailer removed; unchanged when no valid trailer was found, so nothing is lost. */
  body: string;
  structured: Trailer | null;
  /** Why a trailer that was found is unusable; null when valid or absent. */
  trailer_error: string | null;
  /** Where the trailer was found: a fenced block (rule 1), a bare object (fallback), or nowhere. */
  source: 'fence' | 'braces' | null;
}

/** Longer texts are not scanned (the API caps Markdown at 200 000 characters). */
export const MAX_TRAILER_SCAN_CHARS = 1_000_000;

const KEY = /"seshatlas_trailer"\s*:/;
const FENCE_LANGS = new Set(['json', '']);
const MAX_ERROR_CHARS = 500;

type Parsed = { ok: true; value: unknown } | { ok: false; error: string };

function parseJson(text: string): Parsed {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (e) {
    return { ok: false, error: `Trailer JSON could not be parsed: ${(e as Error).message}` };
  }
}

const hasKey = (v: unknown): boolean =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.hasOwn(v, 'seshatlas_trailer');

function issues(error: z.ZodError): string {
  const shown = error.issues
    .slice(0, 5)
    .map((i) => `${i.path.length ? i.path.join('.') : '(root)'}: ${i.message}`);
  const more = error.issues.length - shown.length;
  return `Trailer does not match the schema: ${shown.join('; ')}${more > 0 ? ` (+${more} more)` : ''}`;
}

// The input rule (ADR-0156): the escapes of a trailer are typed text in the markdown, so no cleaner at the request boundary sees them; an
// error message quotes a key of the parsed object (`Unrecognized key: "..."`), and the cut can split a surrogate pair.
const cap = (s: string) =>
  wellFormed(s.length > MAX_ERROR_CHARS ? `${s.slice(0, MAX_ERROR_CHARS - 1)}…` : s);

function without(text: string, span: Span): string {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const before = text.slice(0, span.start).trimEnd();
  const after = text.slice(span.end).trim();
  return after ? `${before}${eol}${eol}${after}` : before;
}

function result(text: string, value: unknown, span: Span, source: 'fence' | 'braces') {
  const parsed = Trailer.safeParse(value);
  if (!parsed.success)
    return { body: text, structured: null, trailer_error: cap(issues(parsed.error)), source };
  // the parsed value holds what the escapes spelled: a NUL or an unpaired surrogate in a string
  const structured = wellFormedDeep(parsed.data);
  return { body: without(text, span), structured, trailer_error: null, source };
}

/**
 * Rule 1: the last fenced block (info `json` or none) mentioning the key; if it parses to an object
 * with the key at the top, that is the trailer. Otherwise the last balanced `{ … }` enclosing the key
 * (inside a fence of any language too). Rule 2: a trailer that fails to parse or validate leaves
 * `structured: null` and a `trailer_error`, and the body keeps the text.
 */
export function extractTrailer(text: string): TrailerExtraction {
  const none = { body: text, structured: null, trailer_error: null, source: null };
  if (!KEY.test(text)) return none;
  if (text.length > MAX_TRAILER_SCAN_CHARS)
    return { ...none, trailer_error: 'The text is too long to scan for a trailer' };
  const fences = findFences(text);
  const fence = fences.findLast(
    (f) => FENCE_LANGS.has(f.lang) && KEY.test(text.slice(f.contentStart, f.contentEnd)),
  );
  if (fence) {
    const parsed = parseJson(text.slice(fence.contentStart, fence.contentEnd));
    if (!parsed.ok) return { ...none, trailer_error: cap(parsed.error), source: 'fence' };
    if (hasKey(parsed.value)) return result(text, parsed.value, fence, 'fence');
  }
  const spans = trailerCandidates(text);
  let firstError: string | null = null;
  for (const span of spans) {
    const parsed = parseJson(text.slice(span.start, span.end));
    if (parsed.ok && hasKey(parsed.value)) {
      // A bare object that is the whole content of a fence takes the fence with it.
      const around = fences.find(
        (f) =>
          f.contentStart <= span.start &&
          span.end <= f.contentEnd &&
          text.slice(f.contentStart, f.contentEnd).trim() === text.slice(span.start, span.end),
      );
      return result(text, parsed.value, around ?? span, 'braces');
    }
    firstError ??= parsed.ok
      ? 'The JSON object has no top-level seshatlas_trailer key'
      : parsed.error;
  }
  return {
    ...none,
    trailer_error: cap(
      firstError ?? 'Found "seshatlas_trailer" but no complete JSON object around it',
    ),
    source: spans.length ? 'braces' : null,
  };
}
