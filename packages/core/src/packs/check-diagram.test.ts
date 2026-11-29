// The `chart-diagram` adapter (ADR-0134): registered as `chart-style` was (one string in BUILTIN_ADAPTERS, one `if` in checkMethod), no new
// pack kind. A bad pack is refused with its own findings; a good one installs; the YAML reader's own guards (duplicate keys, alias bombs,
// tags) apply to its files as to any pack.
import { describe, expect, it } from 'vitest';
import { BUILTIN_ADAPTERS } from './context.js';
import { validatePack } from './pack.js';

type Files = Record<string, string>;
const y = (doc: unknown) => JSON.stringify(doc, null, 1);
const run = (files: Files) => validatePack(new Map(Object.entries(files)));

const manifest = (over: Record<string, unknown> = {}) => ({
  schema: 'seshatlas/method/v1',
  id: 'diagram-demo',
  version: '1.0.0',
  name: { en: 'Demo diagram' },
  publisher: 'tester',
  license: { spdx: 'CC0-1.0' },
  adapter: 'chart-diagram',
  input_kind: 'chart',
  data: ['./diagram.yaml'],
  ...over,
});
const diagram = (over: Record<string, unknown> = {}) => ({
  schema: 'seshatlas/diagram/v1',
  kind: 'demo',
  name: 'Demo',
  provider: 'feng-shui',
  requires: { provider_version: '1' },
  reads: ['/kua/number'],
  reads_place: false,
  family: 'cycles',
  canvas: { w: 100, h: 100 },
  credits: [
    { what: 'layout', licence: 'CC0-1.0', author: 'A', attribution: 'Layout by A', use: 'shared' },
  ],
  table: { caption: 'Demo', columns: ['A'] },
  nodes: [
    {
      type: 'text',
      key: 't',
      layer: 'terms',
      at: [10, 10],
      text: { fn: 'fmt', args: [{ ptr: '/kua/number' }, 'int'] },
      size: 10,
      tone: 'ink',
      anchor: 'start',
    },
  ],
  ...over,
});
const files = (d: unknown = diagram(), m: unknown = manifest(), extra: Files = {}): Files => ({
  'method.yaml': typeof m === 'string' ? m : y(m),
  'diagram.yaml': typeof d === 'string' ? d : y(d),
  ...extra,
});
const errors = (f: Files) => run(f).errors.map((e) => `${e.code} ${e.message}`);

describe('the chart-diagram adapter', () => {
  it('is registered once, beside chart-style, and no pack kind was added', () => {
    expect(BUILTIN_ADAPTERS.filter((a) => a === 'chart-diagram')).toHaveLength(1);
    expect(BUILTIN_ADAPTERS).toContain('chart-style');
  });
  it('accepts a valid pack', () => {
    const r = run(files());
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });
  it('accepts a pack with art and samples listed in `data:`', () => {
    const art = {
      schema: 'seshatlas/diagram-art/v1',
      items: { dot: { box: [10, 10], paths: [{ d: 'M0 0L5 5Z', stroke: 'ink' }] } },
    };
    const f = files(
      diagram({
        credits: [
          { what: 'layout', licence: 'CC0-1.0', author: 'A', attribution: 'L', use: 'shared' },
          { what: 'art', licence: 'CC0-1.0', author: 'A', attribution: 'A', use: 'shared' },
        ],
      }),
      manifest({ data: ['./diagram.yaml', './art.yaml', './samples/a.json'] }),
      { 'art.yaml': y(art), 'samples/a.json': y({ kua: { number: 3 } }) },
    );
    expect(run(f).errors).toEqual([]);
  });
  it('refuses a pack whose kind id pack:<id>/<kind> a stored record could not hold (more than 64 characters)', () => {
    const long = `${'x'.repeat(52)}`;
    expect(errors(files(diagram({ kind: 'abcdefghij' }), manifest({ id: long }))).join()).toMatch(
      /not a valid kind id/,
    );
    expect(
      errors(files(diagram({ kind: 'abcdefghij' }), manifest({ id: 'x'.repeat(40) }))),
    ).toEqual([]);
  });
  it('refuses a pack with any other input_kind', () => {
    expect(errors(files(diagram(), manifest({ input_kind: 'cast' })))).toEqual(
      expect.arrayContaining([expect.stringMatching(/chart-diagram pack has `input_kind: chart`/)]),
    );
  });
  it('refuses every finding of the validator, with the file named', () => {
    const r = run(files(diagram({ nodes: [{ type: 'image', key: 'x', layer: 'grid' }] })));
    expect(r.errors.length).toBeGreaterThan(0);
    const e = r.errors.find((x) => /unknown node type/.test(x.message));
    expect(e?.code).toBe('SCHEMA');
    expect(e?.file).toBe('diagram.yaml');
  });
  it('refuses a pack whose own sample it cannot draw', () => {
    const f = files(diagram(), manifest({ data: ['./diagram.yaml', './samples/a.json'] }), {
      'samples/a.json': y({ kua: { number: 'x' } }),
    });
    expect(errors(f).join()).toMatch(/cannot draw this sample/);
  });
  it('refuses a file type the pack reader refuses: SVG and images cannot come in a pack', () => {
    expect(
      errors(
        files(diagram(), manifest(), { 'art.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>' }),
      ).join(),
    ).toMatch(/FILE_TYPE_NOT_ALLOWED/);
  });
  it('refuses a data file that is not diagram.yaml, art.yaml or a sample', () => {
    const f = files(diagram(), manifest({ data: ['./diagram.yaml', './extra.yaml'] }), {
      'extra.yaml': 'a: 1',
    });
    expect(errors(f).join()).toMatch(/not one of them/);
  });
  it("the YAML reader's guards apply: a duplicate key, a tag and an alias bomb are refused before the validator sees them", () => {
    const dup = errors(files('schema: seshatlas/diagram/v1\nname: a\nname: b\n'));
    expect(dup.join()).toMatch(/YAML_PARSE/);
    const tag = errors(files('schema: !!python/object seshatlas/diagram/v1\n'));
    expect(tag.join()).toMatch(/YAML_TAG_NOT_ALLOWED/);
    const bomb = [
      'a: &a [x, x, x, x, x, x, x, x, x]',
      ...'bcdefghij'
        .split('')
        .map((c, i) => `${c}: &${c} [${Array(9).fill(`*${'abcdefghi'[i]}`).join(', ')}]`),
      'k: [*j, *j, *j, *j, *j, *j, *j, *j, *j]',
    ].join('\n');
    expect(errors(files(bomb)).join()).toMatch(/YAML_ALIAS_LIMIT/);
  });
  it('a newer pack on an older build: an unknown top-level key is refused, never half-read', () => {
    expect(errors(files(diagram({ future_field: 1 }))).join()).toMatch(
      /unknown top-level key `future_field`/,
    );
    expect(errors(files(diagram({ schema: 'seshatlas/diagram/v2' }))).join()).toMatch(
      /`schema` must be/,
    );
  });
});
