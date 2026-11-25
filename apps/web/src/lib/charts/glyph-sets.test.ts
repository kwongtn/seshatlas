// Which glyph set a stored setting chooses, where a key's picture lives, and that the credit the page shows for the built-in set is
// the one in the manifest that ships with its files.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BUILTIN_GLYPH_SET_ID,
  GLYPH_KEYS,
  type GlyphSetView,
  parseGlyphSetManifest,
} from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { BUILTIN_GLYPH_SET, glyphChoice } from './glyph-sets.svelte.js';

const SET_DIR = join(import.meta.dirname, '../../../static/glyphs', BUILTIN_GLYPH_SET_ID);

const mine: GlyphSetView = {
  id: 'mine',
  name: 'My sprites',
  licence: 'CC0-1.0',
  attribution: null,
  source: null,
  monochrome: false,
  files: 20,
};

describe('the built-in set', () => {
  const parsed = parseGlyphSetManifest(readFileSync(join(SET_DIR, 'set.yaml'), 'utf8'));
  if (!parsed.ok)
    throw new Error(`the built-in set.yaml is not valid: ${parsed.problems.join(' ')}`);
  const m = parsed.manifest;

  it('shows the name, the licence and the credit its set.yaml gives, and says it is one colour', () => {
    expect(BUILTIN_GLYPH_SET).toEqual({
      id: m.id,
      name: m.name,
      licence: m.licence,
      attribution: m.attribution,
      monochrome: m.monochrome,
    });
  });

  it('has a picture on disk for every glyph key, at the address the page builds', () => {
    const choice = glyphChoice(null, null);
    for (const key of GLYPH_KEYS) {
      expect(choice?.src(key)).toBe(`/glyphs/${BUILTIN_GLYPH_SET_ID}/${key}.svg`);
      expect(existsSync(join(SET_DIR, `${key}.svg`)), key).toBe(true);
      expect(m.glyphs[key], key).toBe(`${key}.svg`);
    }
  });
});

describe('which set a setting chooses', () => {
  it('null or absent is the built-in set, and it needs no list', () => {
    for (const setting of [null, undefined]) {
      const c = glyphChoice(setting, null);
      expect(c).toMatchObject({ id: BUILTIN_GLYPH_SET_ID, monochrome: true });
      expect(c?.attribution).toBe('Drawings by Ekwoman on Wikimedia Commons.');
    }
  });

  it("'none' is no glyphs, whatever the list holds", () => {
    expect(glyphChoice('none', null)).toBeNull();
    expect(glyphChoice('none', [mine])).toBeNull();
  });

  it("a listed id is that set, its pictures come from the server by the glyph key, and its credit is the manifest's", () => {
    const c = glyphChoice('mine', [mine]);
    expect(c).toMatchObject({
      id: 'mine',
      name: 'My sprites',
      licence: 'CC0-1.0',
      attribution: null,
      monochrome: false,
    });
    expect(c?.src('tzolkin-ajaw')).toBe('/api/glyph-sets/mine/tzolkin-ajaw');
  });

  it('an id the server does not list (removed, invalid, not read yet) chooses nothing', () => {
    expect(glyphChoice('gone', [mine])).toBeNull();
    expect(glyphChoice('gone', [])).toBeNull();
    expect(glyphChoice('mine', null)).toBeNull();
    // The built-in id is not one of the person's own sets: the list never holds it.
    expect(glyphChoice(BUILTIN_GLYPH_SET_ID, [mine])).toBeNull();
  });

  it('builds no address from a key that is not a plain key (a pack label is untrusted text)', () => {
    for (const c of [glyphChoice(null, null), glyphChoice('mine', [mine])])
      for (const key of ['../../api/settings', 'a/b', 'a.b', '', 'Upper', 'x'.repeat(41)])
        expect(c?.src(key), key).toBeNull();
  });
});
