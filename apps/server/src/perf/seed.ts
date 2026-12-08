// Deterministic seed data for performance tests (SPEC §14.6). No randomness (P1): every value is a
// function of the reading's index. Goes through the real write path, FTS included.
import {
  CreateReading,
  expandSpread,
  newId,
  type ReadingDraft,
  toOffsetTimestamp,
} from '@seshatlas/core';
import type { AppContext } from '../context.js';
import { interpretations } from '../db/schema.js';
import { createReading, reindexReading } from '../readings/store.js';

const WORDS =
  'project lighthouse beta launch team migration winter harvest garden journey river mountain letter friend family career health move house city contract partner study exam travel money savings gift promise decision patience courage change balance'.split(
    ' ',
  );
const ZH = ['新工作', '搬家', '感情', '家人', '学习', '旅行', '健康', '压力很大', '合同', '朋友'];
const TAGS = [
  'work',
  'love',
  'family',
  'health',
  'money',
  'study',
  'travel',
  'home',
  '工作',
  '家庭',
];

export interface SeedResult {
  readings: number;
  placements: number;
  ms: number;
}

export async function seedReadings(
  app: AppContext,
  userId: string,
  count: number,
  cardsPer = 10,
): Promise<SeedResult> {
  const deck = app.packs.resolve('deck', 'rws-1909');
  const spread = app.packs.resolve('spread', 'celtic-cross-10');
  if (!deck || !spread) throw new Error('seed needs rws-1909 and celtic-cross-10');
  const cards = deck.loaded.manifest.cards.map((c) => c.key);
  const positions = expandSpread(spread.loaded.manifest).map((p) => p.key);
  const start = Date.parse('2023-11-01T00:00:00Z');
  const started = performance.now();
  let placements = 0;
  for (let i = 0; i < count; i++) {
    const w = (k: number) => WORDS[(i * 7 + k * 13) % WORDS.length];
    const question = `${i % 4 === 0 ? `${ZH[i % ZH.length]} ` : ''}Should the ${w(1)} ${w(2)} wait for the ${w(3)}?`;
    const draft: ReadingDraft = CreateReading.parse({
      kind: i % 9 === 0 ? 'daily_draw' : 'reading',
      method: 'tarot',
      occurred_at: toOffsetTimestamp(start + i * 2.6 * 3_600_000, 'Asia/Kuala_Lumpur'),
      tz: 'Asia/Kuala_Lumpur',
      question,
      context_notes: `Notes ${i}: ${w(4)} ${w(5)} ${w(6)}. ${ZH[(i + 3) % ZH.length]}`,
      deck_ref: `rws-1909@${deck.version}`,
      spread_ref: `celtic-cross-10@${spread.version}`,
      tags: [TAGS[i % TAGS.length], TAGS[(i * 3 + 1) % TAGS.length]],
      placements: Array.from({ length: cardsPer }, (_, j) => ({
        role: 'position',
        position_key: positions[j % positions.length],
        card_ref: `rws-1909/${cards[(i * 31 + j * 7) % cards.length]}`,
        rotation_deg: (i + j) % 3 === 0 ? 180 : 0,
        sequence: j + 1,
      })),
    });
    const id = await createReading(app, userId, draft);
    placements += cardsPer;
    if (i % 5 === 0) {
      const now = draft.occurred_at;
      await app.db.exec(app.db
        .insert(interpretations)
        .values({
          id: newId(),
          reading_id: id,
          reading_revision: 1,
          author: { type: 'human', name: 'Seed' },
          author_type: 'human',
          provider: null,
          channel: 'manual',
          status: 'accepted',
          status_changed_at: null,
          body_markdown: `The ${w(7)} and the ${w(8)} point to ${w(9)}. ${ZH[(i + 5) % ZH.length]}。`,
          structured: null,
          trailer_error: null,
          prompt_ref: null,
          export_record_id: null,
          language: 'en',
          rating: null,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        }));
      await reindexReading(app, app.db, id);
    }
  }
  return { readings: count, placements, ms: Math.round(performance.now() - started) };
}
