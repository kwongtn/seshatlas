// Table checksums (ADR-0145): sha256 over the canonical lines of a table in key order. The same data gives the same
// checksum from SQLite, from PostgreSQL and from a dump file, which is what verify compares.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import type { TableSpec } from './columns.js';
import type { Row, Value } from './format.js';

export class Digest {
  private readonly hash = createHash('sha256');
  rows = 0;

  /** Adds one canonical line; the line ends with "\n" in the hash, as in a dump file. */
  add(line: string): void {
    this.hash.update(`${line}\n`);
    this.rows++;
  }

  hex(): string {
    return this.hash.digest('hex');
  }
}

export const sha256Hex = (text: string): string => createHash('sha256').update(text).digest('hex');

/** sha256 of a file's bytes, streamed. */
export async function fileSha256(file: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

/** The key values of a row, in key order. */
export function keyOf(spec: TableSpec, row: Row): Row {
  return spec.key.map((k) => row[spec.columns.findIndex((c) => c.name === k)] as Value);
}

/**
 * Key order as both databases must deliver it: numbers by value, text by UTF-8 bytes (SQLite's BINARY collation,
 * PostgreSQL's builtin C.UTF-8). Not JavaScript's `<`, which orders UTF-16 code units and puts U+E000..U+FFFF after
 * characters outside the Basic Multilingual Plane.
 */
export function compareKeys(a: Row, b: Row): number {
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    const c =
      typeof x === 'number' && typeof y === 'number'
        ? x - y
        : Buffer.compare(Buffer.from(String(x)), Buffer.from(String(y)));
    if (c !== 0) return c;
  }
  return 0;
}
