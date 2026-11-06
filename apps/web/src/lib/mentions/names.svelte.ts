// Entity names by id for chips (querent, mentions) and explanations. Suggestions fill it as the person
// types; ids from a stored reading or draft are looked up once each. Cleared when the session ends.
import type { EntitySuggestion } from '@seshatlas/core';
import { SvelteMap } from 'svelte/reactivity';
import { call } from '../api/client.svelte.js';

/** `null`: the entity no longer exists (purged) or cannot be read. */
const known = new SvelteMap<string, EntitySuggestion | null>();
const pending = new Map<string, Promise<void>>();
/** The contract's limit for `ids`. */
const BATCH = 50;

export const entityNames = {
  get(id: string): EntitySuggestion | null | undefined {
    return known.get(id);
  },
  remember(e: EntitySuggestion) {
    known.set(e.id, { id: e.id, type: e.type, name: e.name, aliases: [...e.aliases] });
  },
  /**
   * Loads the ids not known yet: one `GET /api/entity-names` per 50 ids, however many chips there are.
   * An id the answer leaves out no longer exists (purged) and is remembered as such.
   */
  load(ids: readonly string[]): Promise<void> {
    const waits: Promise<void>[] = [];
    const fresh: string[] = [];
    for (const id of new Set(ids)) {
      if (known.has(id)) continue;
      const running = pending.get(id);
      if (running) waits.push(running);
      else fresh.push(id);
    }
    for (let i = 0; i < fresh.length; i += BATCH) {
      const group = fresh.slice(i, i + BATCH);
      const p = call('GET /api/entity-names', { query: { ids: group } })
        .then((rows) => {
          for (const row of rows) entityNames.remember(row);
          const found = new Set(rows.map((r) => r.id));
          for (const id of group) if (!found.has(id)) known.set(id, null);
        })
        .catch(() => {}) // offline or refused: stay unknown, the next render asks again
        .finally(() => {
          for (const id of group) pending.delete(id);
        });
      for (const id of group) pending.set(id, p);
      waits.push(p);
    }
    return Promise.all(waits).then(() => undefined);
  },
  clear() {
    known.clear();
  },
};
