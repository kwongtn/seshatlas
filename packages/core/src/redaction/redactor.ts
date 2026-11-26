// The redaction layer every outbound string passes through (P7, SPEC §10.5).
import { spellingTerms } from '../domain/entity.js';
import type { RedactionProfile } from '../domain/export.js';
import { type NameTerm, nameReplacer } from './names.js';
import { stripEmails, stripPhones } from './patterns.js';
import type {
  RedactableBirth,
  RedactableEntity,
  RedactedBirth,
  RedactionOptions,
} from './types.js';

export interface Redactor {
  readonly profile: RedactionProfile;
  readonly options: Readonly<RedactionOptions>;
  /** True when dates are shown as `YYYY-MM`. */
  readonly coarsenDates: boolean;
  /** Free text: names and aliases replaced, emails and phone numbers stripped. `none`: unchanged. */
  text(s: string): string;
  /** How an entity is named: its name (`none`), pseudonym (`pseudonymize`), role word (`strip`). */
  entityName(e: RedactableEntity): string;
  /** `YYYY-MM-DD...` cut to `YYYY-MM` when coarsening; otherwise unchanged. */
  date(s: string): string;
  birth(b: RedactableBirth | null | undefined): RedactedBirth | null;
  location<L extends { name?: string | undefined }>(l: L | null | undefined): L | null;
}

const TYPE_WORD: Readonly<Record<RedactableEntity['type'], string>> = {
  person: 'Person',
  property: 'Property',
  project: 'Project',
  pet: 'Pet',
  event: 'Event',
  organization: 'Organization',
  other: 'Entity',
};

const ROLE_FALLBACK: Readonly<Record<RedactableEntity['type'], string>> = {
  person: 'someone',
  property: 'a property',
  project: 'a project',
  pet: 'a pet',
  event: 'an event',
  organization: 'an organization',
  other: 'something',
};

/** The stored pseudonym, else a stable one from the id's random tail ("Person 5D6E7A"). */
export function pseudonymOf(e: Pick<RedactableEntity, 'id' | 'type' | 'pseudonym'>): string {
  const own = e.pseudonym?.trim();
  return own || `${TYPE_WORD[e.type]} ${e.id.replace(/-/g, '').slice(-6).toUpperCase()}`;
}

const DETERMINER = /^(?:a|an|the|my|our|his|her|their|your)\s/i;
const A_BEFORE_VOWEL = /^(?:uni|use|usu|eu|one|once)/i;
const AN_BEFORE_CONSONANT = /^(?:hour|honest|honou?r|heir)/i;

/** `[a colleague]`, `[an uncle]`, `[my condo]`, `[同事]`; by type when there is no relationship. */
export function roleWord(e: Pick<RedactableEntity, 'type' | 'relationship'>): string {
  const rel = e.relationship?.trim().replace(/\s+/g, ' ');
  if (!rel) return `[${ROLE_FALLBACK[e.type]}]`;
  if (DETERMINER.test(rel) || !/^\p{Script=Latin}/u.test(rel)) return `[${rel}]`;
  const vowel = /^[aeiou]/i.test(rel) ? !A_BEFORE_VOWEL.test(rel) : AN_BEFORE_CONSONANT.test(rel);
  return `[${vowel ? 'an' : 'a'} ${rel}]`;
}

function terms(entities: readonly RedactableEntity[], label: (e: RedactableEntity) => string) {
  const real: NameTerm[] = [];
  const kept: NameTerm[] = [];
  for (const e of [...entities].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const to = label(e);
    // The name is never case-sensitive; only a short all-caps alias is (ADR-0034).
    real.push({ text: e.name, replacement: to });
    for (const a of e.aliases ?? []) real.push({ text: a, replacement: to, alias: true });
    // A spelling typed for numerology or gematria is a name term like an alias (SPEC 10.5): "AT" matches in exact case.
    for (const a of spellingTerms(e.spellings))
      real.push({ text: a, replacement: to, alias: true });
    kept.push({ text: to, replacement: to });
  }
  return [...real, ...kept];
}

export function createRedactor(
  profile: RedactionProfile,
  entities: readonly RedactableEntity[],
  options: RedactionOptions = {},
): Redactor {
  // A relationship is free text and may carry a name, an alias or an email ("Alex's sister-in-law"):
  // under `strip` it becomes the role word, so it is cleaned with pseudonyms first.
  const cleanRelationship =
    profile === 'strip' ? nameReplacer(terms(entities, pseudonymOf)) : undefined;
  const role = (e: RedactableEntity) =>
    roleWord(
      cleanRelationship && e.relationship
        ? {
            type: e.type,
            relationship: cleanRelationship(
              stripPhones(stripEmails(e.relationship.normalize('NFC'))),
            ),
          }
        : e,
    );
  const label =
    profile === 'none' ? (e: RedactableEntity) => e.name : profile === 'strip' ? role : pseudonymOf;
  const names = profile === 'none' ? (s: string) => s : nameReplacer(terms(entities, label));
  const coarsenDates = profile !== 'none' && options.coarsen_dates === 'month';
  const keepLocations = profile === 'none' || options.keep_locations === true;
  return {
    profile,
    options,
    coarsenDates,
    text: (s) => (profile === 'none' ? s : names(stripPhones(stripEmails(s.normalize('NFC'))))),
    entityName: label,
    date: (s) => (coarsenDates && /^\d{4}-\d{2}/.test(s) ? s.slice(0, 7) : s),
    location: (l) => (l && keepLocations ? l : null),
    birth(b) {
      if (!b || profile === 'strip') return null;
      const full = profile === 'none' || options.keep_birth_data === true;
      const timed = b.time_known === 'exact' || b.time_known === 'approximate';
      return {
        date: full ? b.datetime.slice(0, 10) : b.datetime.slice(0, 7),
        time: full && timed ? b.datetime.slice(11, 16) : null,
        time_known: full ? b.time_known : null,
        calendar: full ? (b.calendar ?? null) : null,
        tz: full ? b.tz : null,
        place: full && keepLocations ? (b.location?.name ?? null) : null,
      };
    },
  };
}
