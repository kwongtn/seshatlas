// Which "name only" entities can change a bundle (ADR-0031). Every other entity of the journal goes to the redactor so
// that a name typed into a note is replaced, but the redactor compiles one pattern over all their names, which costs
// about a second for a few hundred people. An entity none of whose names (or kept pseudonyms) occurs in any string
// the bundle will hold cannot match anything: its alternatives never win a position, so leaving it out gives the same
// bytes. The test is the redactor's own matcher, so case, width, invisible characters and CJK behave exactly alike.
import {
  folded,
  isCaseSensitiveTerm,
  type NameTerm,
  nameReplacer,
  pseudonymOf,
  type RedactableEntity,
  roleWord,
  spellingTerms,
  stripEmails,
  stripPhones,
  termBody,
} from '@seshatlas/core';

const MARK = '\u0000';

/** Every string in a value, depth-bounded (a bundle input is plain data). */
export function collectStrings(value: unknown, out: string[] = [], depth = 0): string[] {
  if (typeof value === 'string') out.push(value);
  else if (depth < 12 && value !== null && typeof value === 'object')
    for (const v of Array.isArray(value) ? value : Object.values(value))
      collectStrings(v, out, depth + 1);
  return out;
}

/** People tested together by the cheap pre-check (one pattern per group). */
const GROUP = 64;

/** Every written form of the name the redactor would look for, for one person (aliases and typed spellings flagged, so case rules match its own). */
const nameTerms = (e: RedactableEntity): NameTerm[] => [
  { text: e.name, replacement: MARK },
  ...(e.aliases ?? []).map((text) => ({ text, replacement: MARK, alias: true })),
  // MM.3c.1: a spelling typed for numerology or gematria names the person when it is pasted into a note.
  ...spellingTerms(e.spellings).map((text) => ({ text, replacement: MARK, alias: true })),
  { text: pseudonymOf(e), replacement: MARK },
  { text: roleWord(e), replacement: MARK },
];

/**
 * A pattern that finds the bare spellings (no word boundaries, case-insensitive, on the same folded text): wherever the
 * real pattern of any of them matches, this one matches too, so a text it does not match needs no further look. Cheap to
 * build (the real patterns carry Unicode-property lookarounds that cost about half a millisecond per spelling), which
 * is the point: a journal of a thousand people must not pay that for each export (J2).
 */
function occurs(terms: readonly NameTerm[]): ((subject: string) => boolean) | null {
  // A case-sensitive alias ("AT") is looked for as written: in any case it is "at" in almost every sentence, which lets
  // nearly everyone through and brings back the per-person compile J2 removed (K6). Sound: a match of its real pattern is
  // that exact folded text.
  // An ASCII letter or digit at either end of a spelling must not touch another one: cheap to compile, and weaker than
  // the real boundary (which also counts other scripts' letters), so a text it rules out holds no real match either.
  const edge = (body: string) =>
    `${/^[A-Za-z0-9_]/.test(body) ? '(?<![A-Za-z0-9_])' : ''}${body}${/[A-Za-z0-9_]$/.test(body) ? '(?![A-Za-z0-9_])' : ''}`;
  const bodies = (exact: boolean) =>
    terms
      .filter((t) => isCaseSensitiveTerm(t) === exact)
      .flatMap((t) => termBody(t.text) ?? [])
      .map(edge);
  const loose = bodies(false);
  const strict = bodies(true);
  if (!loose.length && !strict.length) return null;
  const anyCase = loose.length ? new RegExp(loose.join('|'), 'iu') : null;
  const asWritten = strict.length ? new RegExp(strict.join('|'), 'u') : null;
  return (subject) => !!(anyCase?.test(subject) || asWritten?.test(subject));
}

/**
 * The candidates whose names, aliases, pseudonym or role word appear in `haystack` (all strings the bundle holds).
 * The pseudonym and role word count because the redactor keeps them as themselves, so a longer one is not cut
 * by a shorter name. The answer is the redactor's own matcher on each person who passes the pre-check, so it is
 * exactly what testing every person with it would give.
 */
export function relevantNameOnly<E extends RedactableEntity>(
  candidates: readonly E[],
  haystack: string,
): E[] {
  const found = new Set<E>();
  let rest = candidates;
  // The redactor composes (NFC) and strips emails and phone numbers before it matches names, which can change where a
  // word ends ("ЖК_x@y.com" leaves "ЖК" standing alone), and decomposed Hangul or accents only match once composed (K8).
  const asRedacted = (s: string) => stripPhones(stripEmails(s.normalize('NFC')));
  let text = asRedacted(haystack);
  // A role word (profile `strip`) is the relationship, and a relationship may name someone else ("Alice's
  // sister-in-law"): whoever the people found so far name in theirs is relevant too, again and again (K7).
  while (text && rest.length) {
    const hit = scan(rest, text);
    for (const e of hit) found.add(e);
    rest = rest.filter((e) => !found.has(e));
    text = asRedacted(hit.map((e) => e.relationship ?? '').join('\n'));
  }
  return candidates.filter((e) => found.has(e));
}

/** The candidates (in their order) one of whose spellings occurs in `haystack`, by the redactor's own matcher. */
function scan<E extends RedactableEntity>(candidates: readonly E[], haystack: string): E[] {
  const view = folded(haystack);
  const subject = view ? view.text : haystack;
  const found: E[] = [];
  for (let i = 0; i < candidates.length; i += GROUP) {
    const group = candidates.slice(i, i + GROUP);
    const any = occurs(group.flatMap(nameTerms));
    if (!any?.(subject)) continue;
    for (const e of group) {
      if (!occurs(nameTerms(e))?.(subject)) continue;
      if (nameReplacer(nameTerms(e))(haystack) !== haystack) found.push(e);
    }
  }
  return found;
}
