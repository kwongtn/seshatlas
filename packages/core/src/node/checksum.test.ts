import { describe, expect, it } from 'vitest';
import { packChecksum } from './checksum.js';

const bytes = (s: string) => new TextEncoder().encode(s);

describe('packChecksum', () => {
  it('is sha256 hex, and the empty pack hashes nothing', () => {
    expect(packChecksum(new Map())).toBe(
      'sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(packChecksum(new Map([['deck.yaml', 'a: 1\n']]))).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it('ignores insertion order and whether content is a string or bytes', () => {
    const a = packChecksum(
      new Map<string, string | Uint8Array>([
        ['deck.yaml', 'name: 愚者\n'],
        ['cards/a.png', Uint8Array.of(1, 2, 3)],
      ]),
    );
    const b = packChecksum(
      new Map([
        ['cards/a.png', Uint8Array.of(1, 2, 3)],
        ['deck.yaml', bytes('name: 愚者\n')],
      ]),
    );
    expect(a).toBe(b);
  });

  it('changes with any path or content', () => {
    const base = packChecksum(new Map([['deck.yaml', 'a: 1\n']]));
    expect(packChecksum(new Map([['Deck.yaml', 'a: 1\n']]))).not.toBe(base);
    expect(packChecksum(new Map([['deck.yaml', 'a: 2\n']]))).not.toBe(base);
  });

  it('frames entries so boundaries cannot shift', () => {
    expect(packChecksum(new Map([['a', 'bc']]))).not.toBe(packChecksum(new Map([['ab', 'c']])));
    expect(
      packChecksum(
        new Map([
          ['a', 'b'],
          ['c', 'd'],
        ]),
      ),
    ).not.toBe(packChecksum(new Map([['a', 'b\u00001\u0000d']])));
  });

  it('refuses a NUL in a path', () => {
    expect(() => packChecksum(new Map([['a\0', '']]))).toThrow();
  });
});
