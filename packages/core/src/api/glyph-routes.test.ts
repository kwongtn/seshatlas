// The two glyph-set routes: the contract the server and the web build to.
import { describe, expect, it } from 'vitest';
import { routes } from './routes.js';
import { accessOf } from './spec.js';
import { GlyphFileParams, GlyphSetList } from './views/glyphs.js';

const set = {
  id: 'mine',
  name: 'My signs',
  licence: 'CC0-1.0',
  attribution: null,
  source: null,
  monochrome: true,
  files: 20,
};

describe('GET /api/glyph-sets', () => {
  it('is a read-only session route that reads no user row', () => {
    const r = routes['GET /api/glyph-sets'];
    expect([r.auth, r.csrf, accessOf(r)]).toEqual(['session', false, 'shared']);
    expect('responseType' in r).toBe(false);
  });

  it('answers { items: [...] } with the display fields of each set, and nothing more', () => {
    expect(GlyphSetList.safeParse({ items: [] }).success).toBe(true);
    expect(GlyphSetList.safeParse({ items: [set] }).success).toBe(true);
    expect(GlyphSetList.safeParse({ items: [{ ...set, path: '/data/x' }] }).success).toBe(false);
    expect(GlyphSetList.safeParse({ items: [{ ...set, files: 41 }] }).success).toBe(false);
    expect(GlyphSetList.safeParse({ items: Array.from({ length: 41 }, () => set) }).success).toBe(
      false,
    );
  });
});

describe('GET /api/glyph-sets/:set/:key', () => {
  it('is a read-only session route that answers bytes, to be used by URL', () => {
    const r = routes['GET /api/glyph-sets/:set/:key'];
    expect([r.auth, r.csrf, accessOf(r), r.responseType]).toEqual([
      'session',
      false,
      'shared',
      'binary',
    ]);
  });

  it('takes a set id and a glyph key of the pack, and refuses anything that could be a path', () => {
    expect(GlyphFileParams.safeParse({ set: 'mine', key: 'tzolkin-imix' }).success).toBe(true);
    for (const bad of [
      { set: '..', key: 'tzolkin-imix' },
      { set: 'mine', key: '..' },
      { set: 'a/b', key: 'tzolkin-imix' },
      { set: 'mine', key: 'tzolkin-imix.svg' },
      { set: 'mine', key: '__proto__' },
      { set: 'None', key: 'tzolkin-imix' },
      { set: 'mine', key: 'x'.repeat(41) },
      { set: 'mine' },
      { set: 'mine', key: 'tzolkin-imix', extra: 1 },
    ])
      expect(GlyphFileParams.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });
});
