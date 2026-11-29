// The print address of a diagram pack's picture (CP phase 3): `?kind=pack:<id>/<name>` with the detail and one `opt=<option>:<word>` for each
// option of the pack. The kinds of packs are not in the registry, so the closed tables derived from it stay the built-in rows.
import { describe, expect, it } from 'vitest';
import { EXPORT_KINDS } from './export.js';
import { PRINT_KIND, packPrintHref, packPrintOptions } from './print.js';

describe('packPrintHref', () => {
  it('names the kind, the date, the detail and each option word; the kind survives a round trip through the address', () => {
    const href = packPrintHref('ent_1', 'pack:diagram-eight-sectors/eight-sectors', '2026-11-05', {
      density: 'full',
      options: { orientation: 'north_up', view: 'plain' },
    });
    const url = new URL(href, 'http://localhost');
    expect(url.pathname).toBe('/entities/ent_1/chart/print');
    expect(url.searchParams.get('kind')).toBe('pack:diagram-eight-sectors/eight-sectors');
    expect(url.searchParams.get('as_of')).toBe('2026-11-05');
    expect(url.searchParams.get('density')).toBe('full');
    expect(url.searchParams.getAll('opt')).toEqual(['orientation:north_up', 'view:plain']);
    expect(packPrintOptions(url.searchParams.getAll('opt'))).toEqual({
      orientation: 'north_up',
      view: 'plain',
    });
  });

  it('leaves the date out when there is none, and the options out for a pack that declares none', () => {
    const url = new URL(
      packPrintHref('ent_1', 'pack:a-pack/kind', undefined, { density: 'labelled', options: {} }),
      'http://localhost',
    );
    expect([...url.searchParams.keys()]).toEqual(['kind', 'density']);
  });
});

describe('packPrintOptions', () => {
  it('keeps a word pair and drops anything else', () => {
    expect(
      packPrintOptions([
        'orientation:north_up',
        'Orientation:north_up',
        'orientation:North',
        'orientation',
        'orientation:north_up:more',
        ':x',
        `a:${'b'.repeat(40)}`,
      ]),
    ).toEqual({ orientation: 'north_up' });
  });

  it('is empty for no address choice, and does not read the prototype', () => {
    expect(packPrintOptions([])).toEqual({});
    expect(Object.getPrototypeOf(packPrintOptions(['__proto__:x']))).toBe(Object.prototype);
  });
});

describe('the closed tables', () => {
  it('stay the built-in rows: a pack kind is not a print word and no tab lists one', () => {
    expect(Object.keys(PRINT_KIND).some((k) => k.startsWith('pack:'))).toBe(false);
    for (const kinds of Object.values(EXPORT_KINDS))
      for (const k of kinds) expect(k).not.toMatch(/^pack:/);
  });
});
