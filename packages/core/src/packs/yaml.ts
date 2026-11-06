// Safe YAML for packs: YAML 1.2 core schema, no tags at all, unique keys, scalar keys only,
// one document per file, bounded alias expansion. Positions are kept so issues can name a line.
import {
  type Document,
  isAlias,
  isMap,
  isPair,
  isScalar,
  isSeq,
  LineCounter,
  type Node,
  parseAllDocuments,
  visit,
} from 'yaml';
import { issue, type PackIssue } from './issues.js';

/** Alias expansions allowed per document (the `yaml` default; billion-laughs needs far more). */
export const MAX_YAML_ALIAS_COUNT = 100;

export type Locate = (pointer: string) => { line: number; column: number } | undefined;

export type YamlResult =
  | { ok: true; value: unknown; locate: Locate }
  | { ok: false; issues: PackIssue[] };

export function parseYaml(text: string, file: string): YamlResult {
  const lineCounter = new LineCounter();
  let docs: ReturnType<typeof parseAllDocuments>;
  try {
    docs = parseAllDocuments(text, {
      version: '1.2',
      schema: 'core',
      customTags: [],
      merge: false,
      uniqueKeys: true,
      strict: true,
      prettyErrors: true,
      lineCounter,
    });
  } catch (e) {
    return fail(issue('YAML_PARSE', `Could not parse YAML: ${(e as Error).message}`, { file }));
  }
  const list = Array.isArray(docs) ? docs : [];
  const doc = list[0];
  if (!doc || doc.contents === null) {
    return fail(issue('YAML_PARSE', 'The file is empty.', { file }));
  }
  if (list.length > 1) {
    const at = lineCounter.linePos(list[1]?.range?.[0] ?? 0);
    return fail(
      issue('YAML_PARSE', 'The file contains more than one YAML document (`---`).', {
        file,
        hint: 'Keep one document per file; put each manifest in its own file.',
        line: at.line,
        column: at.col,
      }),
    );
  }
  const issues: PackIssue[] = doc.errors.map((e) =>
    issue('YAML_PARSE', firstLine(e.message), {
      file,
      line: e.linePos?.[0]?.line,
      column: e.linePos?.[0]?.col,
      hint: YAML_HINTS[e.code],
    }),
  );
  visit(doc, {
    Node(_, node) {
      if (node.tag !== undefined) {
        issues.push(
          issue('YAML_TAG_NOT_ALLOWED', `YAML tag \`${node.tag}\` is not allowed in packs.`, {
            file,
            hint: 'Remove the tag; write text in quotes if it must stay a string.',
            ...pos(lineCounter, node),
          }),
        );
      }
    },
    Pair(_, pair) {
      const key = pair.key;
      if (!isScalar(key) || key.value === null || typeof key.value === 'object') {
        issues.push(
          issue('YAML_PARSE', 'Mapping keys must be plain text.', {
            file,
            ...(isScalar(key) || isMap(key) || isSeq(key) ? pos(lineCounter, key) : {}),
          }),
        );
      }
    },
  });
  if (issues.length > 0) return fail(...issues);
  let value: unknown;
  try {
    value = doc.toJS({ maxAliasCount: MAX_YAML_ALIAS_COUNT });
  } catch (e) {
    if (e instanceof ReferenceError && /alias/i.test(e.message)) {
      return fail(
        issue(
          'YAML_ALIAS_LIMIT',
          `Too many alias expansions (more than ${MAX_YAML_ALIAS_COUNT}).`,
          {
            file,
            hint: 'Write the repeated content out instead of nesting aliases (`*name`).',
          },
        ),
      );
    }
    return fail(issue('YAML_PARSE', `Could not read YAML: ${(e as Error).message}`, { file }));
  }
  return { ok: true, value, locate: (pointer) => locate(doc, lineCounter, pointer) };
}

function fail(...issues: PackIssue[]): YamlResult {
  return { ok: false, issues };
}

const YAML_HINTS: Partial<Record<string, string>> = {
  DUPLICATE_KEY: 'Each key may appear once per mapping; remove or rename the repeated one.',
  TAB_AS_INDENT: 'Indent with spaces, not tabs.',
  BAD_INDENT: 'Check the indentation and that every `[` or `{` is closed.',
  MISSING_CHAR: 'A closing quote or bracket is missing.',
};

// The yaml library appends " at line N, column M:" and a code frame; the issue carries both.
function firstLine(s: string): string {
  return (s.split('\n')[0] ?? s).replace(/ at line \d+, column \d+:?$/, '.');
}

function pos(lc: LineCounter, node: Node) {
  const at = node.range ? lc.linePos(node.range[0]) : undefined;
  return at ? { line: at.line, column: at.col } : {};
}

export function pointerSegments(pointer: string): string[] {
  if (pointer === '') return [];
  return pointer
    .slice(1)
    .split('/')
    .map((s) => s.replaceAll('~1', '/').replaceAll('~0', '~'));
}

/** Position of the node a JSON pointer names (the key, for a map entry), or of its deepest ancestor. */
function locate(doc: Document, lc: LineCounter, pointer: string) {
  let node: unknown = doc.contents;
  let found: Node | undefined = isScalar(node) || isMap(node) || isSeq(node) ? node : undefined;
  const segments = pointerSegments(pointer);
  for (const [i, seg] of segments.entries()) {
    if (isAlias(node)) node = node.resolve(doc);
    if (isMap(node)) {
      const pair = node.items.find(
        (p) => isPair(p) && isScalar(p.key) && String(p.key.value) === seg,
      );
      if (!pair) break;
      if (i === segments.length - 1 && isScalar(pair.key)) {
        found = pair.key;
        break;
      }
      node = pair.value;
    } else if (isSeq(node)) {
      node = node.items[Number(seg)];
    } else break;
    if (isScalar(node) || isMap(node) || isSeq(node)) found = node;
    else break;
  }
  if (!found?.range) return undefined;
  const at = lc.linePos(found.range[0]);
  return { line: at.line, column: at.col };
}
