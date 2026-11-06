// Fetching the pending queue. The route filters by app (`client_id`) but not by reading, so a reading's
// share is found by reading the queue (newest 100 per request, at most 5 requests) and picking its items.
import type { PendingItem } from '@seshatlas/core';
import { call } from '../api/client.svelte.js';
import { formatWhen, t } from '../i18n/index.svelte.js';

export async function pendingForReading(
  readingId: string,
  signal?: AbortSignal,
  client?: string,
): Promise<PendingItem[]> {
  const out: PendingItem[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 5; i++) {
    const page = await call('GET /api/pending', {
      query: {
        limit: 100,
        ...(cursor ? { cursor } : {}),
        ...(client ? { client_id: client } : {}),
      },
      ...(signal ? { signal } : {}),
    });
    out.push(...page.items.filter((p) => p.reading.id === readingId));
    if (!page.next_cursor) break;
    cursor = page.next_cursor;
  }
  return out;
}

/** What a person calls a reading in a sentence: its question, else its date. */
export function readingLabel(reading: {
  question: string;
  occurred_at: string;
  tz: string;
}): string {
  return (
    reading.question.trim() ||
    t('mcp.pending.readingTitle', { when: formatWhen(reading.occurred_at, reading.tz) })
  );
}

/** Who wrote it, for a sentence: the name the app gave, else the model. */
export const authorName = (author: PendingItem['author']): string =>
  author.name || (author.type === 'llm' ? author.model : '');
