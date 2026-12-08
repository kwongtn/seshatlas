// The person's own wordings as the index every name is resolved through (ADR-0043). Kept apart from the rest of the
// annotation store because the reading code imports it, and the store imports the reading code.
import { type MethodData, type NameKind, PersonalNames } from '@seshatlas/core';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { userAnnotations } from '../db/schema.js';

/** The person's own wordings, as the index every name is resolved through. One small query. */
export async function personalNames(app: AppContext, userId: string): Promise<PersonalNames> {
  const rows = await app.db.rows(
    app.db
      .select()
      .from(userAnnotations)
      .where(
        and(
          eq(userAnnotations.user_id, userId),
          isNull(userAnnotations.deleted_at),
          sql`${userAnnotations.name} IS NOT NULL`,
        ),
      ),
  );
  return new PersonalNames(
    rows.map((r) => ({
      kind: r.kind as NameKind,
      pack_id: r.pack_id,
      ref: r.ref,
      locale: r.locale,
      name: r.name ?? '',
    })),
  );
}

type Table = readonly Record<string, unknown>[];
export const rowsOf = (data: MethodData, key: string): Table =>
  Array.isArray(data[key]) ? (data[key] as Table) : [];

/**
 * A method pack's data with the person's hexagram and trigram names laid over it (copy; the cached pack data is
 * untouched). Used wherever the data is served or read for names: the data route, the adapter facts, the bundle.
 */
export function withPersonalMethodNames(
  data: MethodData,
  methodId: string,
  names: PersonalNames,
  chain: readonly string[],
): MethodData {
  if (names.empty) return data;
  const out: Record<string, unknown> = { ...data };
  for (const [key, kind, idField] of [
    ['hexagrams', 'hexagram', 'number'],
    ['trigrams', 'trigram', 'key'],
  ] as const) {
    if (!Array.isArray(data[key])) continue;
    out[key] = rowsOf(data, key).map((row) => {
      const id = row[idField];
      if (typeof id !== 'string' && typeof id !== 'number') return row;
      const name = names.apply(kind, methodId, String(id), row.name as never, chain, 'en');
      return name === row.name ? row : { ...row, name };
    });
  }
  return out;
}
