// The export request for a diagram pack's picture (CP phase 3, ADR-0134 item 1; the owner approved the widening on 2026-11-30): `chart` is a
// built-in kind or a valid pack kind id, and a pack's own option words travel in `options.pack`. Core shapes the request; the server checks
// the words against the pack.
import { describe, expect, it } from 'vitest';
import { CHART_EXPORT_PACK_OPTION_KEYS, ChartExportBody } from './views/context.js';

const body = (over: Record<string, unknown>) => ({
  chart: 'pack:kwongtn/demo/ring',
  format: 'svg',
  theme: 'light',
  header: 'minimal',
  as_of: '2026-06-15',
  ...over,
});
const ok = (over: Record<string, unknown>) => ChartExportBody.safeParse(body(over)).success;

describe('the request for a pack kind', () => {
  it('takes density and the pack words, and nothing of the built-in options', () => {
    expect([...CHART_EXPORT_PACK_OPTION_KEYS]).toEqual(['density', 'pack']);
    expect(ok({})).toBe(true);
    expect(ok({ options: { density: 'full', pack: { orientation: 'north_up' } } })).toBe(true);
    expect(
      ChartExportBody.parse(body({ options: { pack: { view: 'south_up' } } })).options,
    ).toEqual({
      pack: { view: 'south_up' },
    });
    for (const options of [
      { layers: { houses: true } },
      { orientation: 'north_up' },
      { plate: 'natal' },
      { period: 'natal' },
      { gods: true },
    ])
      expect(ok({ options }), JSON.stringify(options)).toBe(false);
  });

  it('names a valid pack kind id only', () => {
    for (const chart of [
      'pack:Demo/ring',
      'pack:demo',
      'pack:demo/ring/',
      'pack:demo/Ring',
      'pack:',
      'vedic-ish',
    ])
      expect(ok({ chart }), chart).toBe(false);
    expect(ok({ chart: `pack:${'a'.repeat(40)}/${'b'.repeat(18)}` })).toBe(true); // 64 characters
    expect(ok({ chart: `pack:${'a'.repeat(40)}/${'b'.repeat(19)}` })).toBe(false); // 65
  });

  it('holds at most 4 words, each a lower-case word', () => {
    const words = (n: number) =>
      Object.fromEntries(Array.from({ length: n }, (_, i) => [`opt${i}`, 'a']));
    expect(ok({ options: { pack: words(4) } })).toBe(true);
    expect(ok({ options: { pack: words(5) } })).toBe(false);
    expect(ok({ options: { pack: {} } })).toBe(true);
    for (const pack of [
      { Upper: 'a' },
      { '1x': 'a' },
      { 'a-b': 'a' },
      { __proto__x: 'a' },
      { a: 'B' },
      { a: '' },
      { a: 'x'.repeat(33) },
      { ['y'.repeat(33)]: 'a' },
      { a: 1 },
      { a: null },
      ['a'],
      'a',
    ])
      expect(ok({ options: { pack } }), JSON.stringify(pack)).toBe(false);
    expect(ok({ options: { pack: { a: 'x'.repeat(32) } } })).toBe(true);
  });

  it('refuses the pack words for a built-in kind, with the existing finding', () => {
    const r = ChartExportBody.safeParse(body({ chart: 'western', options: { pack: { a: 'b' } } }));
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues.map((i) => i.path.join('.'))).toContain('options.pack');
    expect(ok({ chart: 'western', options: { layers: { transit: true } } })).toBe(true);
  });
});
