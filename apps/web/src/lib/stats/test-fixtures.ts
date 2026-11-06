// Test data for the statistics screen (tests only): readings built from the real RWS deck, turned into
// a `StatsResult` by core's own `computeStats`, so the screen is tested against realistic numbers and
// the fake API filters exactly as the server does.
import {
  computeStats,
  type EntitySummary,
  type RouteInput,
  type StatsReading,
} from '@seshatlas/core';
import { rwsDeck } from '../../test/fixtures.js';

export const TZ = 'Asia/Kuala_Lumpur';
export const ENTITY_ID = '0192f3b2-7c1e-7e00-8000-000000000001';
const MOON = 'tarot:major:18';

/** 24 tarot readings Jan–Oct 2026 (The Moon in 9 of them) and 3 Lenormand grid readings. */
export function statsReadings(): StatsReading[] {
  const deck = rwsDeck();
  const moon = deck.cards.findIndex((c) => c.canonical === MOON);
  const out: StatsReading[] = [];
  for (let i = 0; i < 24; i++) {
    const day = new Date(Date.UTC(2026, 0, 5) + i * 12 * 86_400_000).toISOString().slice(0, 10);
    const picks = [
      i % 8 < 3 || i === 23 ? moon : (i * 7 + 1) % 78,
      (i * 7 + 30) % 78,
      (i * 7 + 55) % 78,
    ];
    const placements = picks.map((index, j) => {
      const c = deck.cards[index] as (typeof deck.cards)[number];
      return {
        role: j === 2 && i % 4 === 0 ? ('clarifier' as const) : ('position' as const),
        card_ref: c.card_ref,
        deck_id: deck.id,
        deck_size: deck.cards.length,
        canonical: c.canonical,
        orientation_key: (i + j) % 3 === 0 ? 'reversed' : 'upright',
        card: {
          arcana: c.arcana,
          suit: c.suit,
          rank: c.rank,
          element: (c.correspondences.element as string | undefined) ?? null,
        },
      };
    });
    const human = {
      id: `h${i}`,
      status: 'accepted' as const,
      author: { type: 'human' as const },
      prompt_ref: null,
      rating: (i % 5) + 1,
    };
    const llm = {
      id: `m${i}`,
      status: 'accepted' as const,
      author: { type: 'llm' as const, provider: 'anthropic', model: 'claude-fable-5-1' },
      prompt_ref: { template_id: 'tpl.standard-tarot', template_version: 1 },
      rating: i % 2 ? 4 : null,
    };
    const outcomes = ['happened', 'partly', 'did_not', 'unclear'] as const;
    out.push({
      id: `r${String(i).padStart(3, '0')}`,
      method: 'tarot',
      deck_id: deck.id,
      querent: i % 6 === 5 ? ENTITY_ID : i % 5 === 4 ? 'anonymous' : 'self',
      occurred_at: `${day}T09:30:00+08:00`,
      tz: TZ,
      question_category: (['work', 'love', null] as const)[i % 3] ?? null,
      tags: i % 2 ? ['work'] : ['family'],
      placements,
      interpretations: [...(i % 2 === 0 ? [human] : []), ...(i % 3 === 0 ? [llm] : [])],
      followups:
        i % 3 === 0 ? [{ interpretation_id: `m${i}`, outcome: outcomes[i % 4] ?? 'unclear' }] : [],
    });
  }
  for (let i = 0; i < 3; i++) {
    const cell = (k: number, row: number, col: number) => ({
      role: 'position' as const,
      card_ref: `lenormand-x/${String(k).padStart(2, '0')}`,
      deck_id: 'lenormand-x',
      deck_size: 36,
      canonical: `lenormand:${String(k).padStart(2, '0')}`,
      orientation_key: 'upright',
      card: null,
      row,
      col,
      house: row * 2 + col + 1,
    });
    out.push({
      id: `l${i}`,
      method: 'lenormand',
      deck_id: 'lenormand-x',
      querent: 'self',
      occurred_at: `2026-0${i + 4}-10T20:00:00+08:00`,
      tz: TZ,
      question_category: null,
      tags: [],
      placements: [cell(1, 0, 0), cell(2, 0, 1), cell(3 + i, 1, 0), cell(10, 1, 1)],
      interpretations: [],
      followups: [],
    });
  }
  return out;
}

/** `GET /api/stats` over the readings, filtered as the server does. */
export function statsHandler(readings: readonly StatsReading[] = statsReadings()) {
  return ({ query }: RouteInput<'GET /api/stats'>) =>
    computeStats(
      [...readings],
      {
        method: query.method,
        deck: query.deck,
        canonical: query.canonical,
        querent: query.querent,
        date_range: query.from || query.to ? { from: query.from, to: query.to } : undefined,
        tags: query.tags,
        include_roles: query.include_roles,
      },
      { granularity: query.granularity },
    );
}

export function entity(overrides: Partial<EntitySummary> = {}): EntitySummary {
  return {
    id: ENTITY_ID,
    type: 'person',
    name: 'Alex Tan',
    aliases: [],
    relationship: 'colleague',
    pseudonym: 'Person A',
    is_client: false,
    consent_status: 'not_required',
    story_count: 0,
    reading_count: 4,
    created_at: '2026-01-01T09:00:00+08:00',
    updated_at: '2026-01-01T09:00:00+08:00',
    deleted_at: null,
    ...overrides,
  };
}
