// Hand-written column helpers that the generated schema.pg.ts imports (ADR-0139).
import { customType } from 'drizzle-orm/pg-core';

// JSON as PostgreSQL `text`, the same bytes SQLite's `text({ mode: 'json' })` holds, so a mirror or a dump stays identical.
// Not `json` (it has no equality operator: DISTINCT, GROUP BY, UNION and eq() break) and not `jsonb` (it reorders keys).
const jsonTextColumn = customType<{ data: unknown; driverData: string }>({
  dataType: () => 'text',
  toDriver: (value) => JSON.stringify(value),
  fromDriver: (value) => JSON.parse(value),
});

/** The PostgreSQL twin of schema.ts's `json<T>()`: same `$type<T>()`, same encoding. */
export const jsonText = <T>(name: string) => jsonTextColumn(name).$type<T>();
