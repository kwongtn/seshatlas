// The kind rows of installed diagram packs (CP phase 3, ADR-0134 item 2). `kinds.test.ts` keeps the six old kinds and the registry verbatim;
// this file holds what the pack kind adds: the helpers, the pure row of a compiled pack, and the resolver.
import { describe, expect, it } from 'vitest';
import { CHART_PROVIDER_IDS } from '../api/views/context.js';
import { EXAMPLE_NAMES, loadExample } from './diagram-pack/test-util.js';
import {
  BUILTIN_KINDS,
  isPackKind,
  kindRow,
  PACK_KIND_MAX,
  type PackKindId,
  packKindId,
  packKindRow,
  parsePackKind,
  resolveKind,
} from './kinds.js';

describe('packKindId and parsePackKind', () => {
  it('make and split a kind id, and agree with isPackKind', () => {
    expect(packKindId('demo-pack', 'ring')).toBe('pack:demo-pack/ring');
    expect(packKindId('kwongtn/demo', 'ring')).toBe('pack:kwongtn/demo/ring');
    expect(parsePackKind('pack:kwongtn/demo/ring')).toEqual({
      packId: 'kwongtn/demo',
      name: 'ring',
    });
    expect(parsePackKind('pack:demo/ring')).toEqual({ packId: 'demo', name: 'ring' });
    for (const id of ['pack:demo/ring', 'pack:kwongtn/demo/ring'])
      expect(isPackKind(id)).toBe(true);
  });

  it('refuse what is not a kind id, including one over 64 characters', () => {
    const name = 'b'.repeat(18);
    expect(packKindId('a'.repeat(40), name)).toHaveLength(PACK_KIND_MAX);
    expect(packKindId('a'.repeat(40), `${name}b`)).toBeNull(); // 65
    expect(packKindId('a'.repeat(63), 'b'.repeat(40))).toBeNull();
    for (const [pack, n] of [
      ['Demo', 'ring'],
      ['demo', 'Ring'],
      ['demo', ''],
      ['', 'ring'],
      ['a', 'ring'],
      ['demo', 'ring/x'],
      ['../x', 'ring'],
    ] as const)
      expect(packKindId(pack, n), `${pack} ${n}`).toBeNull();
    for (const bad of ['western', 'pack:demo', 'pack:Demo/ring', '', null, undefined, 7, {}])
      expect(parsePackKind(bad), String(bad)).toBeNull();
  });
});

describe.each(EXAMPLE_NAMES)('the row of the example pack %s', (name) => {
  it('gives what a built-in row gives: family, providers, options with density, a file word, a tab', async () => {
    const { pack, method } = await loadExample(name);
    const row = packKindRow(method.manifest.id, pack);
    expect(row).not.toBeNull();
    if (!row) return;
    expect(row.id).toBe(`pack:${method.manifest.id}/${pack.kind}`);
    expect(isPackKind(row.id)).toBe(true);
    expect(row.source).toBe('pack');
    expect(row.family).toBe(pack.family);
    expect(row.providers).toEqual([pack.provider]);
    expect(row.tab).toBe(pack.provider);
    expect(CHART_PROVIDER_IDS).toContain(row.tab);
    expect(row.options).toEqual(['density', ...Object.keys(pack.options)]);
    expect(row.optionDecls).toEqual(pack.options);
    expect(row.filePrefix).toBe(`pack-${pack.kind}`);
    expect(row.filePrefix).toMatch(/^[a-z0-9][a-z0-9-]*$/);
    expect(row.printWord).toBe(row.id);
    expect(row.readsPlace).toBe(pack.readsPlace);
    expect(kindRow(row.id)).toBeNull(); // the built-in table never holds a pack kind
  });
});

describe('the row of a pack, in particular', () => {
  it('has the options of the compass pack after density', async () => {
    const { pack } = await loadExample('feng-shui-compass');
    expect(packKindRow('diagram-feng-shui-compass', pack)?.options).toEqual([
      'density',
      'orientation',
    ]);
    expect(packKindRow('diagram-feng-shui-compass', pack)?.optionDecls.orientation).toEqual({
      values: ['south_up', 'north_up'],
      default: 'south_up',
    });
  });

  it('is null when the kind id would be over 64 characters or the pack id is no pack id', async () => {
    const { pack } = await loadExample('maya-numerals');
    expect(packKindRow('a'.repeat(60), pack)).toBeNull();
    expect(packKindRow('Not A Pack', pack)).toBeNull();
    expect(packKindRow('a'.repeat(40), { ...pack, kind: 'b'.repeat(18) })).not.toBeNull(); // 64
  });
});

describe('resolveKind', () => {
  it('answers a built-in kind without a resolver, a pack kind only through one, and null for any other word', async () => {
    const { pack } = await loadExample('maya-numerals');
    const row = packKindRow('diagram-maya-numerals', pack);
    const resolve = (k: PackKindId) => (row && k === row.id ? row : null);
    for (const kind of BUILTIN_KINDS) expect(resolveKind(kind)?.id).toBe(kind);
    expect(resolveKind('pack:diagram-maya-numerals/long-count-numerals')).toBeNull();
    expect(resolveKind('pack:diagram-maya-numerals/long-count-numerals', resolve)).toBe(row);
    expect(resolveKind('pack:other-pack/ring', resolve)).toBeNull();
    expect(resolveKind('vedic', resolve)).toBeNull();
    expect(resolveKind('__proto__', resolve)).toBeNull();
  });
});
