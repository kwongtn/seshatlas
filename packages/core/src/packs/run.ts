// Internal state shared by one validation run: the usable files, decoded text, issues, and which
// files a manifest referenced (for FILE_UNREFERENCED).
import { wellFormedDeep } from '../search/well-formed.js';
import type { PackContext } from './context.js';
import { joinPackPath, type PackFileContent, type PackLimits } from './files.js';
import { issue, type PackIssue, type PackIssueCode, type PackIssueWhere } from './issues.js';
import { type SchemaName, schemaIssues } from './schema.js';
import { type Locate, parseYaml } from './yaml.js';

export interface Run {
  files: Map<string, PackFileContent>;
  text: Map<string, string>;
  /** lowercased path -> real path, for "did you mean" hints. */
  lower: Map<string, string>;
  used: Set<string>;
  /** Files present in the input but refused by the file checks (they have their own issue). */
  rejected: Set<string>;
  issues: PackIssue[];
  limits: PackLimits;
  ctx: PackContext;
}

export interface Doc<T = unknown> {
  path: string;
  value: T;
  locate: Locate;
}

export function report(
  run: Run,
  code: PackIssueCode,
  message: string,
  where: PackIssueWhere = {},
): void {
  run.issues.push(issue(code, message, where));
}

/** Report at a JSON pointer of a parsed document, with its line and column. */
export function reportAt(
  run: Run,
  doc: Doc,
  pointer: string,
  code: PackIssueCode,
  message: string,
  hint?: string,
): void {
  report(run, code, message, { file: doc.path, pointer, hint, ...doc.locate(pointer) });
}

/** Resolve a manifest-relative reference; trailing slashes on directory parts are tolerated. */
export function resolveRef(base: string, ...parts: string[]): string | undefined {
  const joined = parts
    .map((p) => p.replace(/\/+$/, ''))
    .filter((p) => p !== '')
    .join('/');
  return joined === '' ? undefined : joinPackPath(base, joined);
}

export function has(run: Run, path: string | undefined): path is string {
  return path !== undefined && run.files.has(path);
}

/** Hint for a missing path: a case-insensitive near match, if there is one. */
export function missingHint(run: Run, path: string | undefined): string | undefined {
  if (path !== undefined && run.rejected.has(path))
    return 'The file is there but was refused; see the error reported for it.';
  const near = path === undefined ? undefined : run.lower.get(path.toLowerCase());
  return near && near !== path ? `Found \`${near}\`; names are case-sensitive.` : undefined;
}

/** Parse a YAML file (reporting problems) and mark it used. */
export function readYaml(run: Run, path: string): Doc | undefined {
  run.used.add(path);
  const text = run.text.get(path);
  if (text === undefined) return undefined;
  const parsed = parseYaml(text, path);
  if (!parsed.ok) {
    run.issues.push(...parsed.issues);
    return undefined;
  }
  // the input rule (ADR-0156): an escape in the file spells a NUL or an unpaired surrogate only once parsed
  return { path, value: wellFormedDeep(parsed.value), locate: parsed.locate };
}

/** Parse a JSON file (reporting problems) and mark it used. */
export function readJson(run: Run, path: string): unknown {
  run.used.add(path);
  const text = run.text.get(path);
  if (text === undefined) return undefined;
  try {
    return wellFormedDeep(JSON.parse(text)); // as in readYaml
  } catch (e) {
    report(run, 'JSON_PARSE', `Invalid JSON: ${(e as Error).message}`, { file: path });
    return undefined;
  }
}

/** Schema-validate a parsed document; true when it is valid. */
export function checkSchema<T>(run: Run, name: SchemaName, doc: Doc): doc is Doc<T> {
  const found = schemaIssues(name, doc.value, doc.path, doc.locate);
  run.issues.push(...found);
  return found.length === 0;
}

/** Escape one JSON pointer segment (RFC 6901). */
export const esc = (segment: string) => segment.replaceAll('~', '~0').replaceAll('/', '~1');

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function duplicates<T>(items: readonly T[], keyOf: (t: T) => string): Map<string, number[]> {
  const seen = new Map<string, number[]>();
  items.forEach((item, i) => {
    const k = keyOf(item);
    seen.set(k, [...(seen.get(k) ?? []), i]);
  });
  return new Map([...seen].filter(([, idx]) => idx.length > 1));
}
