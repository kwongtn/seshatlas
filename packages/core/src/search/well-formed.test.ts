import { describe, expect, it } from 'vitest';
import { wellFormed, wellFormedDeep } from './well-formed.js';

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

describe('wellFormedDeep', () => {
  const NASTY = 'a\0b\ud800c\udc00d';
  const CLEAN = `ab${FFFD}c${FFFD}d`;

  it('cleans every string and every key, at any depth, in place', () => {
    const tree = {
      [NASTY]: [NASTY, { [NASTY]: NASTY, n: 1, t: true, z: null }, [[NASTY]]],
      plain: NASTY,
    };
    const out = wellFormedDeep(tree);
    expect(out).toBe(tree); // the same root, changed in place
    expect(out).toEqual({
      [CLEAN]: [CLEAN, { [CLEAN]: CLEAN, n: 1, t: true, z: null }, [[CLEAN]]],
      plain: CLEAN,
    });
  });

  it('cleans a string or a bare array as the root, and passes any other value through', () => {
    expect(wellFormedDeep(NASTY)).toBe(CLEAN);
    expect(wellFormedDeep([NASTY, 1])).toEqual([CLEAN, 1]);
    for (const v of [1, true, null, undefined]) expect(wellFormedDeep(v)).toBe(v);
  });

  it('leaves an honest tree untouched: the same references and the same key order', () => {
    const inner = { z: 'x', a: ['plain 😀 灯塔'] };
    const tree = { b: inner, a: '😀', 'k\u{1F600}': 2 };
    const before = JSON.stringify(tree);
    const out = wellFormedDeep(tree);
    expect(out).toBe(tree);
    expect(out.b).toBe(inner);
    expect(JSON.stringify(out)).toBe(before);
    expect(Object.keys(out)).toEqual(['b', 'a', 'k😀']);
  });

  it('keeps the order of the keys when it renames one, and the later of two that become one wins', () => {
    expect(Object.keys(wellFormedDeep({ a: 1, 'b\0': 2, c: 3 }))).toEqual(['a', 'b', 'c']);
    expect(wellFormedDeep({ 'k\0': 'first', k: 'second' })).toEqual({ k: 'second' });
    expect(wellFormedDeep({ k: 'first', 'k\0': 'second' })).toEqual({ k: 'second' });
  });

  it('keeps an own __proto__ key a plain property and never reaches the prototype', () => {
    const parsed = JSON.parse('{"__proto__":{"polluted":"x\\u0000"},"a\\u0000":1}') as Record<
      string,
      unknown
    >;
    const out = wellFormedDeep(parsed);
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
    expect(Object.hasOwn(out, '__proto__')).toBe(true);
    expect(Object.getOwnPropertyDescriptor(out, '__proto__')?.value).toEqual({ polluted: 'x' });
    expect(Object.hasOwn(out, 'a')).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    // the same key written by hand from a JSON text whose key itself is dirty
    const dirty = JSON.parse('{"__proto__\\u0000":{"x":1}}') as Record<string, unknown>;
    const cleaned = wellFormedDeep(dirty);
    expect(Object.getPrototypeOf(cleaned)).toBe(Object.prototype);
    expect(Object.hasOwn(cleaned, '__proto__')).toBe(true);
  });

  it('leaves the named fields of the ROOT as they are, and cleans their names and every other field', () => {
    const body = {
      passphrase: NASTY,
      name: NASTY,
      nested: { passphrase: NASTY },
      'token\0': NASTY,
    };
    const out = wellFormedDeep(body, ['passphrase', 'token']);
    expect(out.passphrase).toBe(NASTY); // kept
    expect(out.name).toBe(CLEAN);
    expect(out.nested.passphrase).toBe(CLEAN); // only the root's own field is kept
    expect((out as Record<string, unknown>).token).toBe(NASTY); // the name was cleaned, so it is the field that is kept
    expect(Object.keys(out)).toEqual(['passphrase', 'name', 'nested', 'token']);
  });

  it('is idempotent', () => {
    const once = wellFormedDeep({ [NASTY]: [NASTY, { [NASTY]: 1 }] });
    const snapshot = JSON.stringify(once);
    expect(JSON.stringify(wellFormedDeep(once))).toBe(snapshot);
  });

  it('is iterative: a tree 200000 levels deep does not overflow the stack', () => {
    let tree: unknown = [NASTY, { [NASTY]: NASTY }];
    for (let i = 0; i < 200_000; i++) tree = [tree];
    wellFormedDeep(tree);
    let node = tree as unknown[];
    while (Array.isArray(node[0]) && Array.isArray((node[0] as unknown[])[0]))
      node = node[0] as unknown[];
    const leaf = (node[0] as unknown[])[0];
    expect(leaf).toBe(CLEAN);
    expect((node[0] as unknown[])[1]).toEqual({ [CLEAN]: CLEAN });
  });
});
