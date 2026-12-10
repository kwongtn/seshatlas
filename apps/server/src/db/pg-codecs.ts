// Hand-written column helpers that the generated schema.pg.ts imports (ADR-0139).
import { wellFormed } from '@seshatlas/core';
import { customType } from 'drizzle-orm/pg-core';

// PostgreSQL's jsonb refuses a document that holds U+0000 or an unpaired surrogate escape in any string or key, while a text column
// keeps it: one such row fails the `::jsonb` cast of every query that reads the column, for every account (db/fragments.ts). The
// strings are a person's or an app's text (a reader label, a snapshot of a reading, a job's error text, an app's name), so they are
// cleaned here, where every document passes, and not field by field. SQLite never casts and keeps its bytes (`json<T>` is untouched).
// JSON.stringify writes U+0000 as `\u0000` and an unpaired surrogate as a lowercase `\ud800` to `\udfff`, and never escapes a valid
// pair. A typed backslash-u text comes out as `\\u...` and also matches: that only takes the second pass, with the same bytes.
const ILL_FORMED_ESCAPE = /\\u(?:0000|d[89a-f][0-9a-f]{2})/;

/**
 * The text of a JSON column on PostgreSQL: exactly what `JSON.stringify` gives, except that no string VALUE holds U+0000 or an
 * unpaired surrogate (`wellFormed`: U+FFFD for the surrogate, the NUL removed).
 *
 * shortcut: object KEYS are not reached by a replacer. The keys we write are field names and ids (not audited column by column), and
 * the dump preflight (dbtool/format.ts) reports a document that still holds one; clean the keys in a second walk when a column's
 * keys can be a person's text.
 */
export function toJsonText(value: unknown): string {
  const text = JSON.stringify(value);
  return ILL_FORMED_ESCAPE.test(text)
    ? JSON.stringify(value, (_key, v: unknown) => (typeof v === 'string' ? wellFormed(v) : v))
    : text;
}

// JSON as PostgreSQL `text`, the same bytes SQLite's `text({ mode: 'json' })` holds, so a mirror or a dump stays identical
// (the one difference: inside a string value, U+FFFD for an unpaired surrogate and no U+0000, see above).
// Not `json` (it has no equality operator: DISTINCT, GROUP BY, UNION and eq() break) and not `jsonb` (it reorders keys).
const jsonTextColumn = customType<{ data: unknown; driverData: string }>({
  dataType: () => 'text',
  toDriver: toJsonText,
  fromDriver: (value) => JSON.parse(value),
});

/** The PostgreSQL twin of schema.ts's `json<T>()`: same `$type<T>()`, same encoding. */
export const jsonText = <T>(name: string) => jsonTextColumn(name).$type<T>();
