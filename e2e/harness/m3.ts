// M3 data recorded through the API: people and things, and readings that name them. Every card is
// named explicitly (P1).
import type { Diary } from '../fixtures.js';
import { readingBody } from './data.js';

export interface EntityRow {
  id: string;
  name: string;
  pseudonym: string;
}

/** Alex (a colleague, born on a 农历 date) and Clara (a client who has not consented yet). */
export async function seedPeople(diary: Diary) {
  const alex = await diary.send<EntityRow>('POST', '/api/entities', {
    type: 'person',
    name: 'Alex Tan',
    aliases: ['Alex', '小亚'],
    relationship: 'colleague',
    summary: 'Works with me on the platform migration.',
    birth: {
      calendar: 'lunar',
      lunar: { year: 1995, month: 2, day: 2, leap_month: false },
      time: '09:40',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'exact',
    },
  });
  const clara = await diary.send<EntityRow>('POST', '/api/entities', {
    type: 'person',
    name: 'Clara Client',
    aliases: ['Clara'],
    relationship: 'client',
    privacy_class: 'client',
    is_client: true,
  });
  return { alex, clara };
}

/** A single-card reading for `alex` that mentions `clara`. */
export function readingFor(alex: EntityRow, clara: EntityRow, over: Record<string, unknown> = {}) {
  return readingBody({
    question: `Should I tell @${clara.name} about the move?`,
    querent: { type: 'entity', id: alex.id },
    mentions: [clara.id],
    ...over,
  });
}

/** Readings for the statistics page: The Star four times out of six, so it recurs (a heuristic). */
export async function seedStatsReadings(diary: Diary) {
  const cards = ['major-17', 'major-17', 'cups-03', 'major-17', 'swords-02', 'major-17'];
  for (const [i, key] of cards.entries())
    await diary.createReading(
      readingBody({
        occurred_at: `2026-10-${String(10 + i * 3).padStart(2, '0')}T20:15:00+08:00`,
        question: `Evening check-in ${i + 1}`,
        tags: i % 2 ? ['work'] : ['home'],
        placements: [
          {
            role: 'position',
            position_key: 'card',
            card_ref: `rws-1909/${key}`,
            rotation_deg: i === 3 ? 180 : 0,
            sequence: 1,
          },
        ],
      }),
    );
}
