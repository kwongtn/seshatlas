import type { ResolvedMeaningView } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { i18n } from '../i18n/index.svelte.js';
import { currentStreak, heatLevel, shiftDate, weekday } from './calendar.js';
import {
  dayRange,
  filterChips,
  fromDraft,
  readTimelineQuery,
  selectedDay,
  timelineHref,
  timelineSearch,
  toDraft,
} from './filters.js';
import { cardHref, deckHref, packId } from './links.js';
import { fieldLayers, layerLabel, untranslated } from './meaning.js';

const TZ = 'Asia/Kuala_Lumpur';

describe('timeline query in the URL', () => {
  it('reads the API query form, drops malformed keys and keeps the filter linkable', () => {
    const { filter, sort } = readTimelineQuery(
      new URLSearchParams(
        'tags=work&tags=Love&has_photo=true&kind=daily_draw&outcome=nope&deck_id=rws-1909&sort=relevance',
      ),
    );
    expect(filter).toEqual({
      tags: ['work', 'love'],
      has_photo: true,
      kind: ['daily_draw'],
      deck_id: 'rws-1909',
    });
    expect(sort).toBe('occurred_desc'); // relevance needs q
    expect(readTimelineQuery(new URLSearchParams(timelineSearch(filter))).filter).toEqual(filter);
    expect(timelineHref({})).toBe('/timeline');
    expect(timelineHref({ q: 'moon' }, 'relevance')).toBe('/timeline?q=moon&sort=relevance');
  });

  it('keeps the start of a reversed date range', () => {
    const { from } = dayRange('2026-10-12', TZ);
    const { filter } = readTimelineQuery(
      new URLSearchParams({ from, to: '2026-10-01T00:00:00+08:00' }),
    );
    expect(filter).toEqual({ from });
  });

  it('turns one local day into from/to and recognises it again', () => {
    const range = dayRange('2026-10-12', TZ);
    expect(range).toEqual({ from: '2026-10-12T00:00:00+08:00', to: '2026-10-13T00:00:00+08:00' });
    expect(selectedDay(range, TZ)).toBe('2026-10-12');
    expect(selectedDay({ from: range.from }, TZ)).toBeNull();
  });

  it('round-trips the form draft with inclusive end dates and keeps keys the form does not edit', () => {
    const base = {
      q: 'moon',
      ...dayRange('2026-10-12', TZ),
      has_followup: false,
      canonical: ['tarot:major:18'],
    };
    const draft = toDraft(base, TZ);
    expect(draft).toMatchObject({ from: '2026-10-12', to: '2026-10-12', has_followup: 'false' });
    expect(fromDraft(draft, base, TZ)).toEqual(base);
  });

  it('labels each active filter as a removable chip that knows the filter without it', () => {
    i18n.locale = 'en';
    const chips = filterChips(
      {
        tags: ['work', 'love'],
        canonical: ['tarot:major:18'],
        ...dayRange('2026-10-12', TZ),
        has_photo: true,
      },
      { tz: TZ, card: (k) => (k === 'tarot:major:18' ? 'The Moon' : undefined) },
    );
    expect(chips.map((c) => c.label)).toEqual([
      'Card: The Moon',
      'Tag: work',
      'Tag: love',
      'Oct 12, 2026',
      'With a photo',
    ]);
    expect(chips[1]?.without).toEqual({
      tags: ['love'],
      canonical: ['tarot:major:18'],
      ...dayRange('2026-10-12', TZ),
      has_photo: true,
    });
    expect(chips[3]?.without).toEqual({
      tags: ['work', 'love'],
      canonical: ['tarot:major:18'],
      has_photo: true,
    });
  });
});

describe('calendar days', () => {
  it('shifts dates across months and years, and knows Monday', () => {
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(weekday('2026-10-12')).toBe(0);
    expect([0, 1, 2, 3, 5, 9].map(heatLevel)).toEqual([0, 1, 2, 3, 4, 4]);
  });

  it('counts the current run of days, letting an unrecorded today wait', () => {
    const days = ['2026-10-28', '2026-10-29', '2026-10-30'].map((date) => ({ date, count: 1 }));
    expect(currentStreak(days, '2026-10-31')).toBe(3);
    expect(currentStreak([...days, { date: '2026-10-31', count: 2 }], '2026-10-31')).toBe(4);
    expect(currentStreak(days, '2026-11-01')).toBe(0);
  });
});

describe('links', () => {
  it('percent-encodes a card key or ref as one path segment', () => {
    expect(cardHref('rws-1909/cups-03')).toBe('/cards/rws-1909%2Fcups-03');
    expect(cardHref('tarot:cups:03', { deck: 'rws-1909@1.0.0', orientation: undefined })).toBe(
      '/cards/tarot%3Acups%3A03?deck=rws-1909%401.0.0',
    );
    expect(deckHref('kwongtn/rws-personal@0.3.0')).toBe(
      '/library/decks/kwongtn%2Frws-personal%400.3.0',
    );
    expect(decodeURIComponent(cardHref('rws-1909/cups-03').split('/')[2] ?? '')).toBe(
      'rws-1909/cups-03',
    );
    expect(packId('kwongtn/rws-personal@0.3.0')).toBe('kwongtn/rws-personal');
  });
});

describe('meaning provenance', () => {
  const meaning: ResolvedMeaningView = {
    card_key: 'major-18',
    orientation_key: 'upright',
    keywords: ['intuition'],
    text: 'The Moon text',
    correspondences: {},
    notes: [],
    sources: [
      {
        field: 'keywords',
        layer: { kind: 'base', id: 'rws-1909', version: '1.0.0', locale: 'en' },
        op: 'set',
      },
      { field: 'keywords', layer: { kind: 'personal', id: 'personal', version: '1' }, op: 'add' },
      {
        field: 'keywords',
        layer: { kind: 'personal', id: 'personal', version: '1' },
        op: 'remove',
      },
      {
        field: 'text',
        layer: { kind: 'overlay', id: 'rws-personal', version: '0.3.0' },
        op: 'replace',
      },
    ],
  };

  it('lists each layer once per field, in the person’s words', () => {
    i18n.locale = 'en';
    expect(fieldLayers(meaning, 'keywords').map(layerLabel)).toEqual([
      'Base meanings · en',
      'Your notes',
    ]);
    expect(fieldLayers(meaning, 'text').map(layerLabel)).toEqual(['Overlay rws-personal']);
    expect(layerLabel({ kind: 'deck', id: 'rws-1909', version: '1.0.0' })).toBe('Deck');
  });

  it('notices English text shown to a Chinese-first reader', () => {
    expect(untranslated(meaning, ['zh-CN', 'en'])).toBe(true);
    expect(untranslated(meaning, ['en'])).toBe(false);
  });
});
