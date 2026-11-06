import { Document, Pair, YAMLMap, YAMLSeq } from 'yaml';

/** Marks a value to be written in YAML flow style (`{ a: 1, b: 2 }`), as the SPEC examples do. */
export class Flow {
  constructor(readonly value: unknown) {}
}
export const flow = (value: unknown): Flow => new Flow(value);

function build(doc: Document, value: unknown): unknown {
  if (value instanceof Flow) {
    const node = build(doc, value.value);
    if (node instanceof YAMLMap || node instanceof YAMLSeq) node.flow = true;
    return node;
  }
  if (Array.isArray(value)) {
    const seq = new YAMLSeq();
    for (const item of value) seq.add(build(doc, item));
    return seq;
  }
  if (value !== null && typeof value === 'object') {
    const map = new YAMLMap();
    for (const [key, item] of Object.entries(value)) {
      if (item !== undefined) map.add(new Pair(key, build(doc, item)));
    }
    return map;
  }
  return doc.createNode(value);
}

/**
 * Deterministic YAML: keys keep insertion order, no line folding, multi-line strings as `|` blocks.
 * `header` lines (without the leading `# `) become a comment block at the top of the file.
 */
export function toYaml(value: unknown, header: readonly string[] = []): string {
  const doc = new Document();
  doc.contents = build(doc, value) as Document['contents'];
  const body = doc.toString({
    lineWidth: 0,
    indent: 2,
    indentSeq: true,
    singleQuote: false,
    defaultStringType: 'PLAIN',
    defaultKeyType: 'PLAIN',
    blockQuote: 'literal',
  });
  const head = header.map((line) => (line ? `# ${line}` : '#')).join('\n');
  return `${head ? `${head}\n` : ''}${body}`;
}
