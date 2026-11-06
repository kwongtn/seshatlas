import { describe, expect, test } from 'vitest';
import type { DeckManifest, MeaningsFile, OverlayManifest } from '../packs/types.js';
import { type OverlayLayer, type ResolveMeaningInput, resolveMeaning } from './resolve.js';

const deck: DeckManifest = {
  schema: 'seshatlas/deck/v1',
  id: 'rws-1909',
  version: '1.2.0',
  name: 'RWS',
  license: { spdx: 'CC0-1.0' },
  system: 'tarot',
  locales: ['en', 'zh-CN'],
  default_locale: 'en',
  structure: { type: 'tarot-78' },
  orientation_model: { type: 'binary' },
  cards: [
    {
      key: 'cups-03',
      name: 'Three of Cups',
      correspondences: { element: 'water', decan: 'Mercury in Cancer', nested: { a: 1 } },
    },
    { key: 'major-00', name: 'The Fool' },
    {
      key: 'round',
      name: 'Banded card',
      orientation_model: {
        type: 'banded',
        bands: [
          { key: 'upright', from: 345, to: 15 },
          { key: 'right_tilt', from: 15, to: 165, fallback: 'upright' },
          { key: 'reversed', from: 165, to: 195 },
          { key: 'left_tilt', from: 195, to: 345, fallback: 'reversed' },
          { key: 'never_written', from: 15, to: 15 },
        ],
      },
    },
  ],
};

const en: MeaningsFile = {
  schema: 'seshatlas/meanings/v1',
  deck: 'rws-1909',
  locale: 'en',
  cards: {
    'cups-03': {
      keywords: ['community', 'celebration', 'friendship'],
      text: 'Connection and mutual support.',
      by_orientation: { upright: 'Friendship.', reversed: 'Gossip.' },
      notes: 'Base note.',
      correspondences: { element: 'water (en)' },
    },
    round: {
      by_orientation: { upright: 'Round upright.', reversed: 'Round reversed.', right_tilt: '' },
    },
  },
};
const zhCN: MeaningsFile = {
  schema: 'seshatlas/meanings/v1',
  deck: 'rws-1909',
  locale: 'zh-CN',
  cards: { 'cups-03': { keywords: ['友谊'], text: '', by_orientation: { upright: '友谊。' } } },
};

const overlay = (id: string, patch: Partial<OverlayManifest> = {}): OverlayManifest => ({
  schema: 'seshatlas/overlay/v1',
  id,
  version: '0.1.0',
  name: id,
  license: { spdx: 'UNLICENSED' },
  overlay_for: 'rws-1909',
  locale: 'en',
  ...patch,
});
const layer = (o: OverlayManifest, date?: string): OverlayLayer =>
  date ? { overlay: o, date } : { overlay: o };

const resolve = (over: Partial<ResolveMeaningInput> = {}) =>
  resolveMeaning({
    deck,
    meanings: [en, zhCN],
    cardKey: 'cups-03',
    orientationKey: 'upright',
    localeChain: ['zh-CN', 'zh-TW', 'en'],
    ...over,
  });

describe('base meanings and locale fallback', () => {
  test('per field: zh-CN keywords, English text (empty zh-CN text counts as absent)', () => {
    const r = resolve();
    expect(r.keywords).toEqual(['友谊']);
    expect(r.text).toBe('Connection and mutual support.');
    expect(r.orientation_text).toBe('友谊。');
    expect(r.sources.filter((s) => s.field !== 'correspondences')).toEqual([
      {
        field: 'keywords',
        layer: { kind: 'base', id: 'rws-1909', version: '1.2.0', locale: 'zh-CN' },
        op: 'set',
      },
      {
        field: 'text',
        layer: { kind: 'base', id: 'rws-1909', version: '1.2.0', locale: 'en' },
        op: 'set',
      },
      {
        field: 'notes',
        layer: { kind: 'base', id: 'rws-1909', version: '1.2.0', locale: 'en' },
        op: 'set',
      },
      {
        field: 'orientation_text',
        layer: { kind: 'base', id: 'rws-1909', version: '1.2.0', locale: 'zh-CN' },
        op: 'set',
      },
    ]);
  });
  test('by_orientation falls back per key: reversed comes from English', () => {
    expect(resolve({ orientationKey: 'reversed' }).orientation_text).toBe('Gossip.');
  });
  test('an English-only chain', () => {
    const r = resolve({ localeChain: ['en'] });
    expect(r.keywords).toEqual(['community', 'celebration', 'friendship']);
    expect(r.orientation_text).toBe('Friendship.');
  });
  test('a chain with no match still shows the deck default locale', () => {
    expect(resolve({ localeChain: ['ja'] }).text).toBe('Connection and mutual support.');
  });
  test('meanings files for another deck are ignored', () => {
    const other = { ...en, deck: 'other-deck', cards: { 'cups-03': { text: 'Wrong deck.' } } };
    expect(resolve({ meanings: [other] }).text).toBeUndefined();
  });
  test('correspondences: deck card, then meanings files (best locale wins)', () => {
    expect(resolve().correspondences).toEqual({
      element: 'water (en)',
      decan: 'Mercury in Cancer',
      nested: { a: 1 },
    });
  });
  test('base notes become the first note', () => {
    expect(resolve().notes).toEqual([
      {
        text: 'Base note.',
        layer: { kind: 'base', id: 'rws-1909', version: '1.2.0', locale: 'en' },
      },
    ]);
  });
});

describe('orientation lookup: by_orientation[key] -> band fallback -> upright', () => {
  const round = (orientationKey: string) => resolve({ cardKey: 'round', orientationKey });
  test('own text', () => {
    expect(round('reversed')).toMatchObject({
      orientation_text: 'Round reversed.',
      orientation_text_key: 'reversed',
    });
  });
  test('empty band text falls back to the band fallback', () => {
    expect(round('right_tilt')).toMatchObject({
      orientation_text: 'Round upright.',
      orientation_text_key: 'upright',
    });
  });
  test('left_tilt falls back to reversed, not upright', () => {
    expect(round('left_tilt')).toMatchObject({
      orientation_text: 'Round reversed.',
      orientation_text_key: 'reversed',
    });
  });
  test('a band without fallback goes to upright', () => {
    expect(round('never_written').orientation_text_key).toBe('upright');
  });
  test('continuous keys use upright', () => {
    expect(resolve({ orientationKey: 'deg:37', localeChain: ['en'] }).orientation_text).toBe(
      'Friendship.',
    );
  });
  test('nothing written at all', () => {
    const r = resolve({ cardKey: 'major-00' });
    expect(r.orientation_text).toBeUndefined();
    expect(r.orientation_text_key).toBeUndefined();
    expect(r).toMatchObject({ keywords: [], correspondences: {}, notes: [], sources: [] });
  });
});

describe('overlay merge rules (SPEC §6.4)', () => {
  test('keywords replace the whole list', () => {
    const r = resolve({
      overlays: [layer(overlay('a', { cards: { 'cups-03': { keywords: ['x', 'X', 'y'] } } }))],
    });
    expect(r.keywords).toEqual(['x', 'y']);
    expect(r.sources.filter((s) => s.field === 'keywords')).toEqual([
      {
        field: 'keywords',
        layer: { kind: 'overlay', id: 'a', version: '0.1.0', locale: 'en' },
        op: 'replace',
      },
    ]);
  });
  test('keywords_add appends deduplicated, keywords_remove is case-insensitive; remove runs before add', () => {
    const r = resolve({
      localeChain: ['en'],
      overlays: [
        layer(
          overlay('a', {
            cards: {
              'cups-03': {
                keywords_remove: ['CELEBRATION', 'friendship'],
                keywords_add: ['Community', 'friends who show up', 'Friendship'],
              },
            },
          }),
        ),
      ],
    });
    expect(r.keywords).toEqual(['community', 'friends who show up', 'Friendship']);
    expect(r.sources.filter((s) => s.field === 'keywords').map((s) => s.op)).toEqual([
      'set',
      'remove',
      'add',
    ]);
  });
  test('text replaces; by_orientation replaces only that key', () => {
    const r = resolve({
      localeChain: ['en'],
      orientationKey: 'reversed',
      overlays: [
        layer(
          overlay('a', {
            cards: { 'cups-03': { text: 'Mine.', by_orientation: { reversed: 'My reversed.' } } },
          }),
        ),
      ],
    });
    expect(r.text).toBe('Mine.');
    expect(r.orientation_text).toBe('My reversed.');
    expect(
      resolve({
        localeChain: ['en'],
        overlays: [
          layer(overlay('a', { cards: { 'cups-03': { by_orientation: { reversed: 'x' } } } })),
        ],
      }).orientation_text,
    ).toBe('Friendship.');
  });
  test('notes are appended as dated notes with their source, never replacing', () => {
    const r = resolve({
      overlays: [
        layer(overlay('a', { cards: { 'cups-03': { notes: 'First.' } } }), '2026-01-02'),
        layer(overlay('b', { cards: { 'cups-03': { notes: 'Second.' } } })),
      ],
      personal: layer(overlay('me', { cards: { 'cups-03': { notes: 'Mine.' } } }), '2026-10-31'),
    });
    expect(r.notes.map((n) => [n.text, n.layer.kind, n.layer.id, n.date])).toEqual([
      ['Base note.', 'base', 'rws-1909', undefined],
      ['First.', 'overlay', 'a', '2026-01-02'],
      ['Second.', 'overlay', 'b', undefined],
      ['Mine.', 'personal', 'me', '2026-10-31'],
    ]);
  });
  test('correspondences merge shallowly', () => {
    const r = resolve({
      overlays: [
        layer(
          overlay('a', {
            cards: { 'cups-03': { correspondences: { element: 'fire', nested: { b: 2 } } } },
          }),
        ),
      ],
    });
    expect(r.correspondences).toEqual({
      element: 'fire',
      decan: 'Mercury in Cancer',
      nested: { b: 2 },
    });
  });
  test('position_meanings replace per (spread, position, card) and only with that spread', () => {
    const pm = (id: string, text: string) =>
      layer(
        overlay(id, { position_meanings: { 'horseshoe-7': { outcome: { 'cups-03': text } } } }),
      );
    const spread = { id: 'horseshoe-7', position_key: 'outcome' };
    const r = resolve({ spread, overlays: [pm('a', 'A'), pm('b', 'B')] });
    expect(r.position_text).toBe('B');
    expect(r.sources.find((s) => s.field === 'position_text')?.layer.id).toBe('b');
    expect(resolve({ overlays: [pm('a', 'A')] }).position_text).toBeUndefined();
    expect(
      resolve({ spread: { id: 'horseshoe-7', position_key: 'past' }, overlays: [pm('a', 'A')] })
        .position_text,
    ).toBeUndefined();
  });
});

describe('layer order', () => {
  const text = (id: string, priority?: number) =>
    layer(
      overlay(id, {
        ...(priority !== undefined && { priority }),
        cards: { 'cups-03': { text: `from ${id}` } },
      }),
    );
  test('ascending priority (default 100); higher numbers apply later and win', () => {
    expect(resolve({ overlays: [text('late', 200), text('early', 50)] }).text).toBe('from late');
    expect(resolve({ overlays: [text('default'), text('early', 50)] }).text).toBe('from default');
  });
  test('equal priority is ordered by id, not by input order', () => {
    expect(resolve({ overlays: [text('b'), text('a')] }).text).toBe('from b');
    expect(resolve({ overlays: [text('a'), text('b')] }).text).toBe('from b');
  });
  test('the personal overlay is always last', () => {
    expect(resolve({ personal: text('me', -5), overlays: [text('huge', 1_000_000)] }).text).toBe(
      'from me',
    );
  });
  test('replaced contributions leave the provenance', () => {
    const r = resolve({ overlays: [text('a', 1), text('b', 2)] });
    expect(r.sources.filter((s) => s.field === 'text').map((s) => s.layer.id)).toEqual(['b']);
  });
});

describe('which overlays apply', () => {
  const t = (patch: Partial<OverlayManifest>) =>
    layer(overlay('o', { ...patch, cards: { 'cups-03': { text: 'applied' }, ...patch.cards } }));
  test('another deck', () => {
    expect(resolve({ overlays: [t({ overlay_for: 'thoth' })] }).text).not.toBe('applied');
  });
  test('overlay_for_range against the deck version', () => {
    expect(resolve({ overlays: [t({ overlay_for_range: '^1.0.0' })] }).text).toBe('applied');
    expect(resolve({ overlays: [t({ overlay_for_range: '>=2.0.0' })] }).text).not.toBe('applied');
    expect(resolve({ overlays: [t({ overlay_for_range: 'not a range' })] }).text).not.toBe(
      'applied',
    );
  });
  test('an overlay in a locale outside the reader chain is skipped; the personal overlay is not', () => {
    expect(resolve({ overlays: [t({ locale: 'ms' })] }).text).not.toBe('applied');
    expect(resolve({ personal: t({ locale: 'ms' }) }).text).toBe('applied');
    expect(resolve({ overlays: [t({ locale: 'zh' })] }).text).toBe('applied'); // parent of zh-CN
  });
  test('cards absent from the deck need allow_new_cards', () => {
    const extra = (allow: boolean) =>
      layer(
        overlay('o', { allow_new_cards: allow, cards: { 'extra-card': { text: 'new card' } } }),
      );
    expect(resolve({ cardKey: 'extra-card', overlays: [extra(false)] }).text).toBeUndefined();
    expect(resolve({ cardKey: 'extra-card', overlays: [extra(true)] }).text).toBe('new card');
  });
  test('prototype keys are just missing cards', () => {
    for (const cardKey of ['__proto__', 'constructor', 'toString']) {
      const r = resolve({ cardKey, overlays: [layer(overlay('o', { allow_new_cards: true }))] });
      expect(r).toMatchObject({ keywords: [], correspondences: {}, notes: [], sources: [] });
      expect(r.text).toBeUndefined();
    }
  });
});
