// The input rule (ADR-0156) at the pack reader: a pack is a zip that a person hands in, and a YAML or JSON escape in it spells a NUL or
// an unpaired surrogate only once parsed, a raw NUL is valid UTF-8. What `parsePack` loads is what the install stores and serves.
import { describe, expect, test } from 'vitest';
import { parsePack } from './pack.js';

const FFFD = '�';
const ESCAPE = /\\u(?:0000|d[89a-f][0-9a-f]{2})/i;
// JSON is YAML 1.2: JSON.stringify writes a NUL and a lone surrogate as the escapes \u0000 and \ud800
const deck = (name: string, card: string) =>
  new Map<string, string>([
    [
      'deck.yaml',
      JSON.stringify({
        schema: 'seshatlas/deck/v1',
        id: 'test-deck',
        version: '1.0.0',
        name: { en: name },
        license: { spdx: 'CC0-1.0' },
        system: 'oracle',
        locales: ['en'],
        structure: { type: 'freeform', count: 1 },
        orientation_model: { type: 'binary' },
        cards: [{ key: 'one', name: { en: card } }],
      }),
    ],
    [
      'meanings/en.yaml',
      JSON.stringify({
        schema: 'seshatlas/meanings/v1',
        deck: 'test-deck',
        locale: 'en',
        cards: {},
      }),
    ],
  ]);
const loaded = (files: Map<string, string>) => {
  const r = parsePack(files);
  expect(r.ok, r.ok ? '' : JSON.stringify(r.errors.map((e) => e.code))).toBe(true);
  return JSON.stringify(r.ok ? r.packs : null);
};

describe('what a pack loads', () => {
  test('an escape of a NUL or of an unpaired surrogate is cleaned, a valid pair and honest text stay', () => {
    const json = loaded(deck('a\u0000b\ud800c \u{1F600} 灯塔', 'x\u0000y\udc00z'));
    expect(json).toContain(`ab${FFFD}c \u{1F600} 灯塔`);
    expect(json).toContain(`xy${FFFD}z`);
    expect(json).not.toMatch(ESCAPE);
    expect(json).not.toContain('\u0000');
  });

  test('a raw NUL in the file is dropped', () => {
    const files = deck('NAME', 'CARD');
    for (const [path, text] of files)
      files.set(path, text.replace('NAME', 'a\u0000b').replace('CARD', 'x\u0000y'));
    expect(files.get('deck.yaml')).toContain('\u0000');
    const json = loaded(files);
    expect(json).toContain('"ab"');
    expect(json).toContain('"xy"');
    expect(json).not.toContain('\u0000');
  });
});
