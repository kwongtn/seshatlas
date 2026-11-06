import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILTIN_ADAPTERS } from '../packs/context.js';
import {
  adapterIds,
  adapters,
  deriveFacts,
  getAdapter,
  renderBundleSection,
  validateReading,
} from './registry.js';
import { gridSpread, makeCtx, makeDeck, makeReading, placement } from './test-data.js';

const BINARY = { type: 'binary' as const };
const section = (r: ReturnType<typeof makeReading>, ctx: ReturnType<typeof makeCtx>) =>
  renderBundleSection(r, deriveFacts(r, ctx));

describe('registry', () => {
  it('lists the adapters the pack loader accepts, in the same order', () => {
    expect(Object.keys(adapters)).toEqual([...adapterIds]);
    expect(BUILTIN_ADAPTERS.slice(0, adapterIds.length)).toEqual([...adapterIds]);
    for (const id of adapterIds) expect(getAdapter(id)?.id).toBe(id);
    expect(getAdapter('ziwei')).toBeUndefined();
    expect(getAdapter('constructor')).toBeUndefined();
  });

  it('reports an unknown method and derives nothing for it', () => {
    const r = makeReading('ziwei', []);
    expect(validateReading(r, makeCtx([]))).toMatchObject({
      ok: false,
      issues: [{ code: 'METHOD_UNKNOWN', pointer: '/method' }],
    });
    expect(deriveFacts(r, makeCtx([]))).toBeNull();
    expect(renderBundleSection(r, null)).toBe('');
  });

  it('freeform has no facts and nothing to validate', () => {
    const r = makeReading('freeform', []);
    expect(validateReading(r, makeCtx([])).ok).toBe(true);
    expect(deriveFacts(r, makeCtx([]))).toBeNull();
  });

  it('uses no randomness API (P1)', () => {
    // Spelled in pieces so this file does not trip the repository guard itself.
    const banned = [
      'Math.' + 'random',
      'getRandom' + 'Values',
      'random' + 'Int',
      'random' + 'UUID',
      'random' + 'Bytes',
      'shuf' + 'fle',
    ];
    for (const f of readdirSync(import.meta.dirname).filter(
      (n) => n.endsWith('.ts') && !n.endsWith('.test.ts'),
    )) {
      const text = readFileSync(join(import.meta.dirname, f), 'utf8');
      for (const word of banned) expect(text.includes(word), `${f} mentions ${word}`).toBe(false);
    }
  });
});

describe('tarot', () => {
  const deck = makeDeck(
    'rws',
    'tarot',
    [
      {
        key: 'major-13',
        canonical: 'tarot:major:13',
        name: { en: 'Death' },
        arcana: 'major',
        number: 13,
      },
      {
        key: 'cups-03',
        canonical: 'tarot:cups:3',
        name: { en: 'Three of Cups' },
        arcana: 'minor',
        suit: 'cups',
        rank: '3',
      },
      {
        key: 'wands-ace',
        canonical: 'tarot:wands:ace',
        name: { en: 'Ace of Wands' },
        arcana: 'minor',
        suit: 'wands',
        rank: 'ace',
      },
      {
        key: 'swords-king',
        canonical: 'tarot:swords:king',
        name: { en: 'King of Swords' },
        arcana: 'minor',
        suit: 'swords',
        rank: 'king',
      },
    ],
    BINARY,
  );
  const ctx = makeCtx([deck]);
  const reading = makeReading('tarot', [
    placement('rws/major-13', 'p1', 1, { rotation_deg: 180 }),
    placement('rws/cups-03', 'p2', 2),
    placement('rws/wands-ace', 'p3', 3),
    placement('rws/swords-king', 'p4', 4),
  ]);

  it('derives the same facts the bundle always did, and the same sentence', () => {
    const facts = adapters.tarot.deriveFacts(reading, ctx);
    expect(facts).toMatchObject({
      positions: 4,
      majors: 1,
      minors: 3,
      courts: 1,
      majors_ratio: 0.25,
    });
    expect(facts?.suits).toEqual([
      { suit: 'cups', count: 1 },
      { suit: 'wands', count: 1 },
      { suit: 'swords', count: 1 },
    ]);
    expect(section(reading, ctx)).toBe(
      'Suits: cups 1, wands 1, swords 1; majors 1 of 4. Elements: water 1, fire 1, air 1. Reversed: 1 of 4. Courts: 1.',
    );
  });

  it('computes the orientation from the rotation when the draft has none', () => {
    expect(adapters.tarot.deriveFacts(reading, ctx)?.orientations).toEqual([
      { key: 'reversed', count: 1 },
      { key: 'upright', count: 3 },
    ]);
  });
});

describe('runes', () => {
  const deck = makeDeck(
    'ef',
    'runes',
    [
      { key: 'fehu', name: { en: 'Fehu' }, correspondences: { aett: 'freyr' } },
      { key: 'uruz', name: { en: 'Uruz' }, correspondences: { aett: 'freyr' } },
      { key: 'isa', name: { en: 'Isa' }, reversible: false, correspondences: { aett: 'hagal' } },
      { key: 'blank', name: { en: 'Blank' }, reversible: false },
    ],
    BINARY,
  );
  const ctx = makeCtx([deck]);
  const reading = makeReading('runes', [
    placement('ef/fehu', 'p1', 1, { rotation_deg: 180 }),
    placement('ef/uruz', 'p2', 2),
    placement('ef/isa', 'p3', 3, { face_down: true }),
    placement('ef/blank', 'p4', 4, { face_down: true }),
  ]);

  it('counts aetts, runes that cannot be reversed, merkstave and face-down runes', () => {
    expect(adapters.runes.deriveFacts(reading, ctx)).toEqual({
      positions: 4,
      aetts: [
        { aett: 'freyr', count: 2 },
        { aett: 'hagal', count: 1 },
        { aett: 'none', count: 1 },
      ],
      non_reversible: ['ef/isa', 'ef/blank'],
      orientations: [
        { key: 'reversed', count: 1 },
        { key: 'upright', count: 1 },
      ],
      face_down: 2,
      unknown: 0,
    });
  });

  it('golden', () => {
    expect(section(reading, ctx)).toBe(
      'Runes: 4. Aetts: freyr 2, hagal 1, none 1. Reversed: 1 of 2. Cannot be reversed: 2 of 4. Face down: 2. Derived from the recorded draw; facts only, no interpretation.',
    );
  });

  it('rejects a rotation on a rune that cannot be reversed', () => {
    const bad = makeReading('runes', [placement('ef/isa', 'p1', 1, { rotation_deg: 180 })]);
    expect(validateReading(bad, ctx).issues.map((i) => [i.code, i.pointer])).toEqual([
      ['ROTATION_NOT_ALLOWED', '/placements/0/rotation_deg'],
    ]);
  });
});

describe('playing cards', () => {
  const card = (key: string, canonical: string, suit?: string, rank?: string) => ({
    key,
    canonical,
    name: { en: key },
    ...(suit && { suit }),
    ...(rank && { rank }),
  });
  const deck = makeDeck('pc', 'playing-cards', [
    card('hearts-a', 'playing:hearts:a', 'hearts', 'a'),
    card('spades-a', 'playing:spades:a', 'spades', 'a'),
    card('clubs-7', 'playing:clubs:7', 'clubs', '7'),
    card('diamonds-7', 'playing:diamonds:7', 'diamonds', '7'),
    card('hearts-k', 'playing:hearts:k', 'hearts', 'k'),
    card('joker-red', 'playing:joker:red'),
  ]);
  const ctx = makeCtx([deck]);
  const reading = makeReading(
    'playing-cards',
    ['hearts-a', 'spades-a', 'clubs-7', 'diamonds-7', 'hearts-k', 'joker-red'].map((k, i) =>
      placement(`pc/${k}`, `line-${i + 1}`, i + 1),
    ),
  );

  it('counts suits, colours, courts, jokers and repeated ranks', () => {
    expect(adapters['playing-cards'].deriveFacts(reading, ctx)).toEqual({
      positions: 6,
      suits: [
        { suit: 'hearts', count: 2 },
        { suit: 'spades', count: 1 },
        { suit: 'clubs', count: 1 },
        { suit: 'diamonds', count: 1 },
      ],
      colours: [
        { colour: 'red', count: 3 },
        { colour: 'black', count: 2 },
      ],
      jokers: 1,
      courts: 1,
      repeated_ranks: [
        { rank: 'a', count: 2, kind: 'pair', suits: ['hearts', 'spades'] },
        { rank: '7', count: 2, kind: 'pair', suits: ['clubs', 'diamonds'] },
      ],
      unknown: 0,
      orientations: [],
    });
  });

  it('golden', () => {
    expect(section(reading, ctx)).toBe(
      'Suits: hearts 2, spades 1, clubs 1, diamonds 1; 6 cards. Colours: red 3, black 2. Courts: 1. Jokers: 1. Rank A pair: 2 (hearts, spades). Rank 7 pair: 2 (clubs, diamonds). Derived from the recorded draw; facts only, no interpretation.',
    );
  });

  it('names triples and quads', () => {
    const four = makeReading(
      'playing-cards',
      ['hearts-a', 'spades-a', 'hearts-a', 'spades-a'].map((k, i) =>
        placement(`pc/${k}`, `line-${i + 1}`, i + 1),
      ),
    );
    expect(adapters['playing-cards'].deriveFacts(four, ctx)?.repeated_ranks).toEqual([
      { rank: 'a', count: 4, kind: 'quad', suits: ['hearts', 'spades', 'hearts', 'spades'] },
    ]);
  });
});

describe('oracle', () => {
  const deck = makeDeck('tg', 'oracle', [
    { key: 'a', name: { en: 'Low Tide' }, correspondences: { element: 'Water', theme: 'rest' } },
    { key: 'b', name: { en: 'Seed' }, correspondences: { element: 'earth', theme: 'rest' } },
    { key: 'c', name: { en: 'Plain' } },
  ]);
  const ctx = makeCtx([deck]);
  const reading = makeReading(
    'oracle',
    ['a', 'b', 'c'].map((k, i) => placement(`tg/${k}`, `p${i + 1}`, i + 1)),
  );

  it('counts themes and elements where the deck has them', () => {
    expect(adapters.oracle.deriveFacts(reading, ctx)).toMatchObject({
      positions: 3,
      themes: [{ theme: 'rest', count: 2 }],
      elements: [
        { element: 'water', count: 1 },
        { element: 'earth', count: 1 },
      ],
    });
    expect(section(reading, ctx)).toBe(
      'Cards: 3. Themes: rest 2. Elements: water 1, earth 1. Derived from the recorded draw; facts only, no interpretation.',
    );
  });

  it('says when the deck gives nothing to count', () => {
    const r = makeReading('oracle', [placement('tg/c', 'p1', 1)]);
    expect(section(r, ctx)).toContain('The deck gives no theme or element.');
  });
});

describe('validation (cards)', () => {
  const deck = makeDeck('d', 'tarot', [
    { key: 'a', name: { en: 'A' } },
    { key: 'b', name: { en: 'B' } },
  ]);
  const spread = gridSpread(2, 1, { systems: ['oracle'], allow_extra_cards: false });
  const ctx = makeCtx([deck], { spread });
  const codes = (r: ReturnType<typeof makeReading>, c = ctx) =>
    validateReading(r, c).issues.map((i) => `${i.severity}:${i.code}:${i.pointer}`);

  it('accepts a clean reading', () => {
    const r = makeReading('tarot', [placement('d/a', 'r1c1', 1), placement('d/b', 'r1c2', 2)]);
    expect(validateReading(r, ctx).issues.map((i) => i.code)).toEqual(['SPREAD_SYSTEM_MISMATCH']);
    expect(validateReading(r, ctx).ok).toBe(true);
  });

  it('flags unknown decks, cards and positions, and a position used twice', () => {
    const r = makeReading('tarot', [
      placement('nope/a', 'r1c1', 1),
      placement('d/zzz', 'r9c9', 2),
      placement('d/a', 'r1c1', 3),
      placement('d/b', 'r1c1', 4),
    ]);
    expect(codes(r)).toEqual([
      'warning:SPREAD_SYSTEM_MISMATCH:/spread_ref',
      'error:DECK_UNAVAILABLE:/placements/0/card_ref',
      'error:CARD_UNKNOWN:/placements/1/card_ref',
      'error:POSITION_UNKNOWN:/placements/1/position_key',
      'error:POSITION_DUPLICATE:/placements/2/position_key',
      'error:POSITION_DUPLICATE:/placements/3/position_key',
    ]);
  });

  it('flags extras the spread does not take, a cast, and a deck of another system (a warning)', () => {
    const r = makeReading(
      'oracle',
      [placement('d/a', 'r1c1', 1), { role: 'jumper', card_ref: 'd/b', sequence: 2 }],
      {
        cast: { lines: [] },
      },
    );
    expect(codes(r)).toEqual([
      'error:CAST_NOT_ALLOWED:/cast',
      'warning:DECK_SYSTEM_MISMATCH:/placements/0/card_ref',
      'error:EXTRA_NOT_ALLOWED:/placements/1/role',
    ]);
  });

  it('keeps line spreads to their card count and warns about a card laid twice', () => {
    const line = makeCtx([deck], {
      spread: {
        id: 'line',
        allow_extra_cards: false,
        min_cards: 3,
        max_cards: 3,
        positions: [1, 2, 3].map((n) => ({ key: `line-${n}`, order: n })),
      },
    });
    const r = makeReading('tarot', [placement('d/a', 'line-1', 1), placement('d/a', 'line-2', 2)]);
    expect(codes(r, line)).toEqual([
      'warning:CARD_DUPLICATE:/placements/1/card_ref',
      'error:POSITION_COUNT:/placements',
    ]);
  });

  it('never repeats what the person typed', () => {
    const r = makeReading('tarot', [placement('d/secret-card', 'secret-pos', 1)]);
    expect(JSON.stringify(validateReading(r, ctx))).not.toContain('secret');
  });

  it('warns, without failing, when the spread is not installed', () => {
    const r = makeReading('tarot', [placement('d/a', 'p', 1)], { spread_ref: 's@1.0.0' });
    expect(validateReading(r, makeCtx([deck]))).toMatchObject({
      ok: true,
      issues: [{ code: 'SPREAD_UNAVAILABLE' }],
    });
  });
});
