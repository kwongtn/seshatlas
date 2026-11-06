// Every YAML block in SPEC.md that declares `schema: seshatlas/<pack kind>/v1` validates with this
// validator (mirrors validate_spec_blocks.py), so the spec and the code cannot drift apart.
// Excerpts omit cards and image files, so the codes in EXCERPT are tolerated for them.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { parseAllDocuments } from 'yaml';
import { orientationModelIssues } from './check-orientation.js';
import { validatePack } from './pack.js';
import { schemaIssues } from './schema.js';
import { PACK_KINDS, type PackKind } from './types.js';

const spec = readFileSync(join(import.meta.dirname, '../../../../SPEC.md'), 'utf8');

/** Fenced blocks as [language, 1-based first content line, content], fence-length aware. */
function blocks(text: string): [string, number, string][] {
  const lines = text.split('\n');
  const out: [string, number, string][] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(`{3,})(\S*)\s*$/.exec(lines[i] ?? '');
    if (!m) continue;
    const close = new RegExp(`^\`{${m[1]?.length},}\\s*$`);
    let j = i + 1;
    while (j < lines.length && !close.test(lines[j] ?? '')) j++;
    out.push([m[2] ?? '', i + 2, lines.slice(i + 1, j).join('\n')]);
    i = j;
  }
  return out;
}

interface SpecDoc {
  line: number;
  value: Record<string, unknown>;
  source: string;
}

const docs: SpecDoc[] = blocks(spec)
  .filter(([lang]) => lang === 'yaml')
  .flatMap(([, line, content]) =>
    parseAllDocuments(content).flatMap((d) => {
      const value = d.toJS();
      return value && typeof value === 'object' ? [{ line, value, source: String(d) }] : [];
    }),
  );

const kindOf = (d: SpecDoc) => /^seshatlas\/([a-z-]+)\/v1$/.exec(String(d.value.schema))?.[1];
const packDocs = docs.filter((d) => PACK_KINDS.includes(kindOf(d) as PackKind));
const meaningDocs = docs.filter((d) => kindOf(d) === 'meanings');

const EXCERPT = new Set(['TAROT78_COUNT', 'IMAGE_MISSING', 'FILE_MISSING']);

describe('SPEC.md pack examples', () => {
  test('the spec has the expected examples', () => {
    expect(packDocs.length).toBeGreaterThanOrEqual(15);
    expect(meaningDocs.length).toBeGreaterThanOrEqual(4);
  });

  test.each(
    packDocs.map((d) => [`${kindOf(d)} ${String(d.value.id)} (line ${d.line})`, d] as const),
  )('%s', (_, d) => {
    const kind = kindOf(d) as PackKind;
    const files = new Map([[`${kind}.yaml`, d.source]]);
    // Meanings examples for this deck travel with it, so they are checked against its cards.
    for (const m of meaningDocs.filter((m) => kind === 'deck' && m.value.deck === d.value.id)) {
      files.set(`meanings/${String(m.value.locale)}.yaml`, m.source);
    }
    const { errors } = validatePack(files);
    expect(errors.filter((e) => !EXCERPT.has(e.code))).toEqual([]);
  });

  test.each(
    meaningDocs.map(
      (d) =>
        [`meanings ${String(d.value.deck)} ${String(d.value.locale)} (line ${d.line})`, d] as const,
    ),
  )('%s', (_, d) => {
    expect(schemaIssues('meanings', d.value)).toEqual([]);
  });

  test('§6.3 orientation model fragments', () => {
    const fragments = docs.filter((d) => Object.keys(d.value).join() === 'orientation_model');
    expect(fragments.map((f) => (f.value.orientation_model as { type: string }).type)).toEqual([
      'none',
      'binary',
      'banded',
      'continuous',
    ]);
    for (const f of fragments) {
      expect(schemaIssues('orientationModel', f.value.orientation_model)).toEqual([]);
      expect(orientationModelIssues(f.value.orientation_model as never)).toEqual([]);
    }
  });
});
