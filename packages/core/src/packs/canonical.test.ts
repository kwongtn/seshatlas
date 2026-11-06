import { describe, expect, test } from 'vitest';
import { isValidCanonicalKey } from './canonical.js';

describe('isValidCanonicalKey (SPEC §5.5 registry)', () => {
  test.each([
    [
      'tarot',
      [
        'tarot:major:00',
        'tarot:major:08',
        'tarot:major:21',
        'tarot:cups:03',
        'tarot:wands:10',
        'tarot:swords:queen',
        'tarot:pentacles:page',
      ],
    ],
    ['lenormand', ['lenormand:01', 'lenormand:36', 'lenormand:28b', 'lenormand:29b']],
    [
      'runes',
      [
        'rune:elder:fehu',
        'rune:elder:othala',
        'rune:elder:blank',
        'rune:younger:fe',
        'rune:anglo:ac',
      ],
    ],
    [
      'playing-cards',
      [
        'playing:hearts:a',
        'playing:spades:10',
        'playing:clubs:q',
        'playing:joker:red',
        'playing:joker:black',
      ],
    ],
    ['iching', ['iching:hex:01', 'iching:hex:64']],
    ['kipper', ['kipper:01', 'kipper:main:12']], // methods outside the registry own their namespace
  ])('%s accepts its keys', (method, keys) => {
    for (const k of keys) expect(isValidCanonicalKey(method, k), k).toBe(true);
  });

  test.each([
    [
      'tarot',
      [
        'tarot:major:22',
        'tarot:major:8',
        'tarot:cups:11',
        'tarot:coins:03',
        'tarot:cups:princess',
        'lenormand:01',
        'tarot:cups:03:x',
      ],
    ],
    ['lenormand', ['lenormand:00', 'lenormand:37', 'lenormand:1', 'lenormand:28c']],
    ['runes', ['rune:elder:thor', 'runes:elder:fehu', 'rune:futhorc:x']],
    [
      'playing-cards',
      ['playing:hearts:1', 'playing:hearts:11', 'playing:joker:blue', 'playing:stars:a'],
    ],
    ['iching', ['iching:hex:00', 'iching:hex:65', 'iching:01']],
    ['oracle', ['oracle:01', 'tarot:major:00']], // none by default
    ['kipper', ['tarot:major:00', 'kipper:', 'Kipper:01']],
  ])('%s rejects other keys', (method, keys) => {
    for (const k of keys) expect(isValidCanonicalKey(method, k), k).toBe(false);
  });

  test('prototype names are not methods', () => {
    expect(isValidCanonicalKey('constructor', 'constructor:x')).toBe(true); // just an unknown namespace
    expect(isValidCanonicalKey('toString', 'tarot:major:00')).toBe(false);
  });
});
