// Which test files declare themselves SQLite-only: `// sqlite-only: <reason, 8+ characters>` among the leading comment
// lines, the rule of `markersOf` in scripts/check-db-access.mjs (keep the two in step). vitest.pg.config.ts skips these
// files, so a test WITHOUT the marker is a claim that it runs on both backends.
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';

const MARKER = /^\s*\/\/\s*sqlite-only:(.*)$/;
/** A blank line, a comment line or a shebang: the lines a leading comment block may hold. */
const LEADING = /^\s*(?:\/\/.*|#!.*)?$/;
const MIN_REASON = 8;

export function isSqliteOnly(text: string): boolean {
  for (const line of text.split('\n')) {
    if (!LEADING.test(line)) return false;
    if ((MARKER.exec(line)?.[1] ?? '').trim().length >= MIN_REASON) return true;
  }
  return false;
}

/** The marked `*.test.ts` files under `<root>/src`, as paths relative to `root` with `/` (Vitest `exclude` globs). */
export function sqliteOnlyTests(root: string): string[] {
  return readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.test.ts'))
    .filter((file) => isSqliteOnly(readFileSync(join(root, 'src', file), 'utf8')))
    .map((file) => `src/${file.split(sep).join('/')}`)
    .sort();
}
