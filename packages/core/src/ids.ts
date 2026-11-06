// Record ids (SPEC §5.2). This is the only file in core that touches randomness (P1 guard allow-list):
// UUIDv7 needs random bits, which identify records and never select a divinatory item.
import { v7 } from 'uuid';
import { z } from 'zod';

/** A new UUIDv7 (time-sortable, lowercase). The server assigns record ids. */
export function newId(): string {
  return v7();
}

/**
 * A record id: an RFC 9562 UUID. Input is case-insensitive (RFC 9562 §4) and normalised to
 * lowercase, so ids compare correctly as strings.
 */
export const Id = z.uuid().toLowerCase();
export type Id = z.output<typeof Id>;

export function isId(value: unknown): value is Id {
  return typeof value === 'string' && Id.safeParse(value).success && value === value.toLowerCase();
}

/** Orders ids by creation time for UUIDv7 (lexicographic order of the lowercase form). */
export function compareIds(a: string, b: string): number {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}

/** The first 8 hex digits, as used in bundle titles and purge confirmation. Display only, not unique. */
export function shortId(id: string): string {
  return id.slice(0, 8).toLowerCase();
}
