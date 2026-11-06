import { CreateReading, coreChanged, PatchReading } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { readingDetail, spread } from '../../test/fixtures.js';
import {
  addExtra,
  draftFromReading,
  duplicates,
  emptyDraft,
  idOf,
  latestRef,
  missingPositions,
  nextEmpty,
  placeInPosition,
  removePlacement,
  restoreDraft,
  setSignificator,
  startingChoice,
  toCreateBody,
  toPatchBody,
} from './draft.js';

const NOW = Date.parse('2026-10-31T09:48:00Z'); // 17:48 in Kuala Lumpur
const TZ = 'Asia/Kuala_Lumpur';
const positions = spread('horseshoe-7').positions;

function base() {
  return emptyDraft({
    tz: TZ,
    deck_ref: 'rws-1909@1.0.0',
    spread_ref: 'horseshoe-7@1.0.0',
    now: NOW,
  });
}

describe('reading draft', () => {
  it('sends the querent, reader and mentions, and fills them in for older drafts', () => {
    const entity = '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b';
    const d = {
      ...base(),
      querent: { type: 'entity' as const, id: entity },
      question: 'Will @Alex take the transfer?',
      mentions: [entity],
    };
    const body = toCreateBody(d, { now: NOW, positions: [] });
    expect(CreateReading.parse(body)).toMatchObject({
      querent: { type: 'entity', id: entity },
      reader: { type: 'self' },
      mentions: [entity],
    });
    const { reader: _r, mentions: _m, ...old } = base();
    expect(restoreDraft(old)).toMatchObject({ reader: { type: 'self' }, mentions: [] });
  });

  it('finds the next empty position in order, wrapping past filled ones', () => {
    let d = base();
    expect(nextEmpty(positions, d)).toBe('past');
    d = placeInPosition(d, 'past', 'rws-1909/major-18', 0);
    d = placeInPosition(d, 'hidden', 'rws-1909/major-17', 0);
    expect(nextEmpty(positions, d, 'past')).toBe('present');
    expect(nextEmpty(positions, d, 'outcome')).toBe('present');
    for (const p of positions) d = placeInPosition(d, p.key, 'rws-1909/cups-03', 0);
    expect(nextEmpty(positions, d)).toBeNull();
  });

  it('replacing a card keeps the order it was laid in', () => {
    let d = placeInPosition(base(), 'present', 'rws-1909/major-01', 0);
    d = placeInPosition(d, 'past', 'rws-1909/major-02', 0);
    d = placeInPosition(d, 'present', 'rws-1909/major-03', 180);
    const body = toCreateBody(d, { now: NOW, positions });
    expect(
      body.placements?.map((p) => [p.position_key, p.card_ref, p.sequence, p.rotation_deg]),
    ).toEqual([
      ['present', 'rws-1909/major-03', 1, 180],
      ['past', 'rws-1909/major-02', 2, 0],
    ]);
  });

  it('builds a valid create body, incomplete while positions are empty, at "now" in the reading tz', () => {
    let d = placeInPosition(base(), 'past', 'rws-1909/pentacles-08', 0);
    d = { ...d, question: '  Beta now or later?  ', tags: ['work'] };
    expect(missingPositions(positions, d)).toHaveLength(6);
    const body = toCreateBody(d, { now: NOW, positions });
    expect(body.status).toBe('incomplete');
    expect(body.occurred_at).toBe('2026-10-31T17:48:00+08:00');
    expect(body.question).toBe('Beta now or later?');
    expect(CreateReading.safeParse(body).success).toBe(true);
  });

  it('uses the adjusted wall time in the reading tz', () => {
    const d = { ...base(), when: '2026-10-30T22:15' };
    expect(toCreateBody(d, { now: NOW, positions }).occurred_at).toBe('2026-10-30T22:15:00+08:00');
  });

  it('adds extras with their roles; a clarifier names what it clarifies', () => {
    let d = placeInPosition({ ...base(), question: 'What now?' }, 'past', 'rws-1909/major-18', 0);
    d = addExtra(d, {
      role: 'jumper',
      card_ref: 'rws-1909/major-17',
      rotation_deg: 0,
      clarifies: null,
      deck_override: null,
    });
    d = addExtra(d, {
      role: 'clarifier',
      card_ref: 'rws-1909/cups-01',
      rotation_deg: 0,
      clarifies: 'past',
      deck_override: null,
    });
    const body = toCreateBody(d, { now: NOW, positions });
    expect(body.placements?.map((p) => [p.role, p.position_key, p.clarifies])).toEqual([
      ['position', 'past', null],
      ['jumper', null, null],
      ['clarifier', null, 'past'],
    ]);
    const parsed = CreateReading.safeParse(body);
    expect(parsed.error?.issues ?? []).toEqual([]);
  });

  it('warns about a card laid twice from the same deck', () => {
    let d = placeInPosition(base(), 'past', 'rws-1909/major-18', 0);
    d = placeInPosition(d, 'present', 'rws-1909/major-18', 0);
    expect([...duplicates(d)]).toEqual(['rws-1909/major-18']);
  });

  it('round-trips a stored reading: an unchanged edit is not a core change', () => {
    const { reading } = readingDetail();
    const d = draftFromReading(reading, NOW);
    const patch = toPatchBody(d, { now: NOW, positions, expected_revision: reading.revision });
    expect(PatchReading.safeParse(patch).success).toBe(true);
    expect(patch.occurred_at).toBe(reading.occurred_at);
    expect(patch.placements?.every((p) => p.id)).toBe(true);
    const after = { ...reading, ...CreateReading.parse(toCreateBody(d, { now: NOW, positions })) };
    expect(coreChanged(reading, after)).toBe(false);
    const moved = toPatchBody(
      { ...d, question: 'Changed?' },
      { now: NOW, positions, expected_revision: 1, reason: ' typo ' },
    );
    expect(moved.reason).toBe('typo');
  });

  it('removing a card that a clarifier names by id points the clarifier at its position', () => {
    const { reading } = readingDetail();
    let d = draftFromReading(reading, NOW);
    const target = d.placements[0];
    d = addExtra(d, {
      role: 'clarifier',
      card_ref: 'rws-1909/cups-01',
      rotation_deg: 0,
      clarifies: target?.id ?? null,
      deck_override: null,
    });
    d = removePlacement(d, target?.uid ?? -1);
    expect(d.placements.at(-1)?.clarifies).toBe(target?.position_key);
  });
});

describe('startingChoice (owner decision 5: the previous reading of the method sets the spread)', () => {
  const installed = {
    decks: [
      { id: 'rws-1909', ref: 'rws-1909@1.0.0', latest: false },
      { id: 'rws-1909', ref: 'rws-1909@1.1.0', latest: true },
      { id: 'other', ref: 'other@1.0.0', latest: true },
    ],
    spreads: [
      { id: 'three-card', ref: 'three-card@1.0.0', latest: true },
      { id: 'horseshoe-7', ref: 'horseshoe-7@1.0.0', latest: true },
    ],
  };
  const defaults = { default_deck_id: 'other', default_spread_id: 'three-card' };
  const prev = (deck: string | null, spread: string | null) => ({
    deck: deck ? { ref: deck } : null,
    spread: spread ? { ref: spread } : null,
  });

  it.each([
    [
      'the previous reading wins over the defaults, newest version of its deck',
      prev('rws-1909@1.0.0', 'horseshoe-7@1.0.0'),
      'rws-1909@1.1.0',
      'horseshoe-7@1.0.0',
    ],
    ['no previous reading: the settings defaults', undefined, 'other@1.0.0', 'three-card@1.0.0'],
    [
      'a previous reading without a spread: the default spread',
      prev('rws-1909@1.0.0', null),
      'rws-1909@1.1.0',
      'three-card@1.0.0',
    ],
    [
      'a spread that is no longer installed counts as absent',
      prev('rws-1909@1.0.0', 'gone@1.0.0'),
      'rws-1909@1.1.0',
      'three-card@1.0.0',
    ],
    [
      'a deck that is no longer installed counts as absent',
      prev('gone@1.0.0', 'horseshoe-7@1.0.0'),
      'other@1.0.0',
      'horseshoe-7@1.0.0',
    ],
  ])('%s', (_name, previous, deck_ref, spread_ref) => {
    expect(startingChoice(previous, defaults, installed)).toEqual({ deck_ref, spread_ref });
  });

  it('no previous reading and no defaults: the newest deck and no spread', () => {
    expect(
      startingChoice(undefined, { default_deck_id: null, default_spread_id: null }, installed),
    ).toEqual({ deck_ref: 'rws-1909@1.1.0', spread_ref: null });
  });

  it('helpers', () => {
    expect(idOf('a/b@1.0.0')).toBe('a/b');
    expect(idOf(null)).toBeNull();
    expect(latestRef(installed.decks, 'rws-1909')).toBe('rws-1909@1.1.0');
    expect(latestRef(installed.decks, 'nope')).toBeNull();
  });
});

describe('reading draft: other methods', () => {
  const cast = (lines: (6 | 7 | 8 | 9 | null)[], technique: string | null = 'three-coin') => ({
    technique,
    lines,
    note: '',
  });

  it('an I Ching draft starts with six empty lines, no deck and nothing chosen', () => {
    const d = emptyDraft({ tz: TZ, method: 'iching', now: NOW });
    expect(d.method).toBe('iching');
    expect(d.cast).toEqual({ technique: null, lines: Array(6).fill(null), note: '' });
    expect(emptyDraft({ tz: TZ, now: NOW }).cast).toBeNull();
  });

  it('sends the cast, and no deck, spread or cards, for the I Ching', () => {
    const d = {
      ...emptyDraft({ tz: TZ, method: 'iching', now: NOW }),
      question: 'What now?',
      deck_ref: 'rws-1909@1.0.0', // never sent for a cast
      cast: cast([9, 7, 8, 8, 7, 6]),
    };
    const body = toCreateBody(d, { now: NOW, positions: [] });
    expect(body).toMatchObject({
      method: 'iching',
      deck_ref: null,
      spread_ref: null,
      placements: [],
      cast: { technique: 'three-coin', lines: [9, 7, 8, 8, 7, 6] },
    });
    expect(CreateReading.safeParse(body).success).toBe(true);
  });

  it('sends no cast until all six lines and the technique are set (null, never a guess)', () => {
    const d = { ...emptyDraft({ tz: TZ, method: 'iching', now: NOW }), question: 'Q' };
    expect(
      toCreateBody({ ...d, cast: cast([9, 7, null, 8, 7, 6]) }, { now: NOW, positions: [] }).cast,
    ).toBeNull();
    expect(
      toCreateBody({ ...d, cast: cast([9, 7, 8, 8, 7, 6], null) }, { now: NOW, positions: [] })
        .cast,
    ).toBeNull();
  });

  it('a card method sends cast: null', () => {
    expect(toCreateBody(base(), { now: NOW, positions }).cast).toBeNull();
  });

  it('edits a stored cast and restores older drafts without one', () => {
    const detail = readingDetail();
    const stored = {
      ...detail.reading,
      method: 'iching',
      deck_ref: null,
      spread_ref: null,
      placements: [],
      cast: { technique: 'yarrow', lines: [6, 7, 8, 9, 7, 8], note: 'morning' },
    };
    const d = draftFromReading(stored, NOW);
    expect(d.cast).toEqual({ technique: 'yarrow', lines: [6, 7, 8, 9, 7, 8], note: 'morning' });
    const { cast: _cast, ...old } = base();
    expect(restoreDraft(old).cast).toBeNull();
  });

  it('names one significator: naming another replaces it, laid cards stay', () => {
    let d = placeInPosition(base(), 'past', 'rws-1909/major-18', 0);
    d = setSignificator(d, 'petit-lenormand-36/28');
    d = setSignificator(d, 'petit-lenormand-36/29');
    const sig = d.placements.filter((p) => p.role === 'significator');
    expect(sig.map((p) => [p.card_ref, p.position_key])).toEqual([['petit-lenormand-36/29', null]]);
    expect(d.placements.filter((p) => p.role === 'position')).toHaveLength(1);
  });
});
