// Which tables a dump or a copy carries, and in which order (ADR-0145): every table of the Drizzle schema except the
// documented exclusions, parents before children along the foreign keys, ties broken by name.
import { TABLES, type TableSpec } from './columns.js';

/**
 * Derived data, rebuilt from the records after a load and never copied (the caller's `reindex` hook rebuilds it).
 * The SQLite FTS5 tables are not in the Drizzle schema at all; the PostgreSQL search tables (ADR-0140, M11.2) are named
 * here before they exist so that the day they join the schema they are excluded, not copied.
 */
export const DERIVED: Readonly<Record<string, string>> = {
  readings_search: 'PostgreSQL search table of readings (ADR-0140), rebuilt by reindex',
  entities_search: 'PostgreSQL search table of entities (ADR-0140), rebuilt by reindex',
};

/** Dropped unless the caller keeps them: a login session is cheap to make again and is a live credential. */
export const SESSIONS = 'sessions';

export class OrderError extends Error {
  override readonly name = 'OrderError';
}

/**
 * The tables to copy, parents first. Throws on a foreign-key cycle or a self-reference (none exist today; a table that
 * references itself would need its foreign keys deferred for the whole load, which the tool does not do), and when a
 * copied table references one that is not copied.
 */
export function copyOrder(
  opts: { keepSessions?: boolean | undefined } = {},
  specs: readonly TableSpec[] = TABLES,
): TableSpec[] {
  const chosen = specs.filter(
    (t) => !(t.name in DERIVED) && (opts.keepSessions || t.name !== SESSIONS),
  );
  const names = new Set(chosen.map((t) => t.name));
  for (const t of chosen) {
    if (t.selfReference) throw new OrderError(`${t.name} references itself`);
    for (const p of t.parents)
      if (!names.has(p)) throw new OrderError(`${t.name} references ${p}, which is not copied`);
  }
  const out: TableSpec[] = [];
  const placed = new Set<string>();
  let rest = [...chosen].sort((a, b) => (a.name < b.name ? -1 : 1));
  while (rest.length) {
    const ready = rest.filter((t) => t.parents.every((p) => placed.has(p)));
    if (!ready.length)
      throw new OrderError(`foreign-key cycle among ${rest.map((t) => t.name).join(', ')}`);
    for (const t of ready) {
      out.push(t);
      placed.add(t.name);
    }
    rest = rest.filter((t) => !placed.has(t.name));
  }
  return out;
}
