import { describe, expect, it } from 'vitest';
import { wellFormed } from './well-formed.js';

const FFFD = '�';

describe('wellFormed', () => {
  it('replaces an unpaired high or low surrogate by U+FFFD, wherever it stands', () => {
    expect(wellFormed('\ud800')).toBe(FFFD);
    expect(wellFormed('\udc00')).toBe(FFFD);
    expect(wellFormed('a\ud800b')).toBe(`a${FFFD}b`);
    expect(wellFormed('a\udfffb')).toBe(`a${FFFD}b`);
    expect(wellFormed('\ud800\ud800')).toBe(`${FFFD}${FFFD}`); // two highs are two unpaired ones
    expect(wellFormed('\udc00\ud800')).toBe(`${FFFD}${FFFD}`); // a low then a high is not a pair
    expect(wellFormed('x\ud800')).toBe(`x${FFFD}`); // a high at the end
  });

  it('keeps a valid pair and every other character as they are', () => {
    const honest = 'plain 灯塔 café é \u{1F600} \u{10FFFF} �  ￿ \t\n';
    expect(wellFormed(honest)).toBe(honest);
    expect(wellFormed('😀')).toBe('\u{1F600}');
    expect(wellFormed('😀\ud800')).toBe(`\u{1F600}${FFFD}`);
  });

  it('removes U+0000 and nothing else', () => {
    expect(wellFormed('\0')).toBe('');
    expect(wellFormed('a\0b\0')).toBe('ab');
    expect(wellFormed('a\u0001b')).toBe('a\u0001b'); // other controls are not its business
    expect(wellFormed('\0\ud800\0')).toBe(FFFD);
  });

  it('is the identity on an empty string and on its own output', () => {
    expect(wellFormed('')).toBe('');
    for (const s of ['\ud800', 'a\0\udc00b', '😀', 'text']) {
      const once = wellFormed(s);
      expect(wellFormed(once)).toBe(once);
    }
  });
});
