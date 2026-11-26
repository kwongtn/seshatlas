// The Vedic scene the screen builds (MM.5f): the words are the words of a saved file (core's `vedic-square-strings.ts`), the terms are
// the reused ids (no new namespace), a place-free payload draws South without the Ascendant and North not at all, and the same payload
// draws the same bytes twice. The probe chart of the 5a status 7.4 (computed, not a published value).
import type { VedicPayload } from '@seshatlas/core';
import { sceneTerms, vedicWords, walkNodes } from '@seshatlas/core/chartviz';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadLocale, type MessageKey, type Params, tIn } from '../i18n/index.svelte.js';
import { vedicInput, vedicScene, vedicStrings } from './scene-words.js';
import { vedicPayloadFixture } from './test-fixtures.js';

const tFor = (lang: 'en' | 'zh-CN' | 'zh-TW') => (key: MessageKey, params?: Params) =>
  tIn(lang, key, params);
const payload = vedicPayloadFixture();
const placeFree: VedicPayload = {
  ...payload,
  lagna: { status: 'unavailable', reason: 'location_required' },
};

describe('the words of the squares', () => {
  beforeAll(() => loadLocale('zh-TW'));

  it.each(['en', 'zh-CN', 'zh-TW'] as const)(
    'the screen says what a saved file says (%s)',
    (lang) => {
      expect(vedicStrings(tFor(lang))).toEqual(vedicWords(lang).scene);
    },
  );

  it('has no 会 and one character for each graha in Chinese', () => {
    const zh = vedicStrings(tFor('zh-CN'));
    expect(JSON.stringify(zh)).not.toContain('会');
    for (const g of Object.values(zh.graha)) expect([...g]).toHaveLength(1);
  });
});

describe('the scene', () => {
  it('draws North from the Ascendant and South from the signs, with the same twelve boxes as the table', () => {
    for (const layout of ['north', 'south'] as const) {
      const scene = vedicScene(payload, tFor('en'), layout, 'labelled');
      expect(scene, layout).not.toBeNull();
      const keys = [...walkNodes(scene?.layers ?? [])].map((n) => n.key);
      for (let i = 1; i <= 12; i++) expect(keys).toContain(`vedic.${layout}.box.${i}`);
      expect(scene?.title).toBe(
        vedicWords('en').scene[layout === 'north' ? 'northTitle' : 'southTitle'],
      );
    }
  });

  it('carries the reused term ids only: the seven planets, the two nodes, the Ascendant and the retrograde mark', () => {
    const scene = vedicScene(payload, tFor('en'), 'north', 'labelled');
    const terms = sceneTerms(scene ?? { layers: [] });
    expect(terms.sort()).toEqual(
      [
        'planet:sun',
        'planet:moon',
        'planet:mars',
        'planet:mercury',
        'planet:jupiter',
        'planet:venus',
        'planet:saturn',
        'point:north-node',
        'point:south-node',
        'angle:ascendant',
        'motion:retrograde',
      ].sort(),
    );
  });

  it('without the Ascendant: South has no Ascendant mark and carries no place, North is not drawn', () => {
    expect(vedicInput(placeFree, 'north')).toBeNull();
    expect(vedicScene(placeFree, tFor('en'), 'north', 'labelled')).toBeNull();
    const south = vedicScene(placeFree, tFor('en'), 'south', 'labelled');
    expect(south).not.toBeNull();
    const keys = [...walkNodes(south?.layers ?? [])].map((n) => n.key);
    expect(keys.some((k) => k.includes('.mark.asc'))).toBe(false);
    expect(south?.layers.map((l) => l.name)).not.toContain('houses');
    expect(sceneTerms(south ?? { layers: [] })).not.toContain('angle:ascendant');
    expect(south?.desc.startsWith(vedicWords('en').scene.southDescNoAsc)).toBe(true);
  });

  it('is by sign: the equal houses change no box (the note is the caption line, not in the screen picture)', () => {
    const equal = { ...payload, options: { ...payload.options, house_system: 'equal' as const } };
    const a = vedicScene(payload, tFor('en'), 'north', 'labelled');
    const b = vedicScene(equal, tFor('en'), 'north', 'labelled');
    expect(b).toEqual(a);
    expect(vedicInput(equal, 'north')?.equalHouses).toBe(false);
  });

  it('is the same bytes twice, and the detail changes what is written: abbreviations, then numerals, then degrees', () => {
    const t = tFor('en');
    const text = (d: 'glyphs' | 'labelled' | 'full') =>
      [...walkNodes(vedicScene(payload, t, 'south', d)?.layers ?? [])]
        .filter((n) => n.type === 'text')
        .map((n) => (n.type === 'text' ? n.text : ''));
    expect(vedicScene(payload, t, 'south', 'labelled')).toEqual(
      vedicScene(payload, t, 'south', 'labelled'),
    );
    expect(text('glyphs')).not.toContain('Asc');
    expect(text('labelled')).toContain('Asc');
    expect(text('labelled')).not.toContain('1°');
    // The Sun is 1.1235 degrees into Makara: the whole degree, truncated.
    expect(text('full')).toContain('1°');
    expect(text('full')).toContain('Makara');
  });

  it('draws a retrograde graha with the letter R and a direct one without', () => {
    const scene = vedicScene(payload, tFor('en'), 'north', 'labelled');
    const keys = [...walkNodes(scene?.layers ?? [])].map((n) => n.key);
    expect(keys).toContain('vedic.north.mark.retro.mercury');
    expect(keys).toContain('vedic.north.mark.retro.venus');
    expect(keys).not.toContain('vedic.north.mark.retro.sun');
    expect(keys).not.toContain('vedic.north.mark.retro.rahu');
  });

  it('is null (the table is the record) for a payload with no twelve rashi', () => {
    expect(
      vedicScene({ ...payload, labels: {} } as never, tFor('en'), 'south', 'labelled'),
    ).toBeNull();
  });
});
