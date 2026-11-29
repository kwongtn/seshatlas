// Credits: what is shown at import, in the picker, under the picture and in the footer of every saved file.
import { describe, expect, it } from 'vitest';
import { diagramCreditLine, diagramShareable, readCredits } from './credits.js';
import type { Credit } from './types.js';

const mk = (over: Partial<Credit> = {}): Credit => ({
  what: 'layout',
  licence: 'CC0-1.0',
  author: 'A',
  attribution: 'Layout by A, CC0',
  use: 'shared',
  ...over,
});

describe('diagramCreditLine', () => {
  it('names the pack, its version and every credit with its licence and attribution', () => {
    expect(
      diagramCreditLine({ id: 'diagram-demo', version: '1.2.0' }, [
        mk(),
        mk({ what: 'art', licence: 'CC-BY-4.0', attribution: 'Art by B' }),
      ]),
    ).toBe('diagram diagram-demo@1.2.0 layout CC0-1.0 Layout by A, CC0; art CC-BY-4.0 Art by B');
  });
  it('says so when a credit is for personal use, and is plain ASCII when the attributions are', () => {
    const line = diagramCreditLine({ id: 'x/y', version: '1.0.0' }, [
      mk({ use: 'personal', licence: 'LicenseRef-mine' }),
    ]);
    expect(line).toContain('(personal use)');
    // eslint-disable-next-line no-control-regex
    expect([...line].every((c) => c.charCodeAt(0) >= 0x20 && c.charCodeAt(0) <= 0x7e)).toBe(true);
  });
  it('shareable only when every credit is shared', () => {
    expect(diagramShareable([mk()])).toBe(true);
    expect(diagramShareable([mk(), mk({ use: 'personal' })])).toBe(false);
  });
});

describe('readCredits', () => {
  const read = (raw: unknown, art = false) => {
    const p: string[] = [];
    const out = readCredits(raw, { art }, (m) => p.push(m));
    return { out, p };
  };
  it('reads a valid list', () => {
    const r = read([
      {
        what: 'layout',
        licence: 'CC0-1.0',
        author: 'A',
        attribution: ' Layout by A ',
        use: 'shared',
        source: 'https://example.com/a',
      },
    ]);
    expect(r.p).toEqual([]);
    expect(r.out[0]).toMatchObject({ attribution: 'Layout by A', source: 'https://example.com/a' });
  });
  it('refuses a missing list and returns nothing', () => {
    expect(read(undefined).p.join()).toMatch(/at least one/);
    expect(read([]).out).toEqual([]);
    expect(read('x').p.length).toBe(1);
  });
});
