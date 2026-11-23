// Entity transfer import (ET.2, ADR-0117): the ids of one reading's subtree, and the remap that gives the whole subtree
// new ids. Another account of this instance may hold the id of a reading, a card or a photo of the file (moving an entry
// between two profiles is a main use), and ids are global: such a reading comes in under new ids, never over the other
// row. Every cross-reference of the subtree is repointed here; the entity ids inside are remapped by the entity map.
import { newId } from '@seshatlas/core';
import type { ParsedReading } from '../../mirror/import.js';

/** Every id a reading file creates, by table. These are what "held by someone" is asked about. */
export interface SubtreeIds {
  readings: string[];
  placements: string[];
  interpretations: string[];
  predictions: string[];
  followups: string[];
  attachments: string[];
}

export function subtreeIds(r: ParsedReading): SubtreeIds {
  return {
    readings: [r.front.id],
    placements: r.front.placements.map((p) => p.id),
    interpretations: r.interpretations.map((i) => i.id),
    predictions: r.predictions.map((p) => p.id),
    followups: r.followups.map((f) => f.id),
    attachments: r.attachments.map((a) => a.id),
  };
}

/**
 * The reading with a new id for itself and every row under it, and every reference between them repointed:
 * - each child's `reading_id` (interpretation, prediction, follow-up);
 * - a prediction's `interpretation_id`, a follow-up's `prediction_id`;
 * - a placement's `clarifies` when it names another placement of the reading (a position key stays as it is);
 * - an attachment's `owner_id`, whether it is the reading or one of its interpretations;
 * - `export_record_id` is null: export records do not travel.
 * Context snapshots are recomputed by the commit, so their ids are not part of this.
 */
export function remapSubtree(r: ParsedReading, fresh: () => string = newId): ParsedReading {
  const made = new Map<string, string>();
  const to = (id: string): string => {
    let next = made.get(id);
    if (next === undefined) {
      next = fresh();
      made.set(id, next);
    }
    return next;
  };
  const f = r.front;
  const placementIds = new Set(f.placements.map((p) => p.id));
  const readingId = to(f.id);
  // every id of the subtree gets its new value before anything refers to one
  for (const p of f.placements) to(p.id);
  for (const x of [...r.interpretations, ...r.predictions, ...r.followups, ...r.attachments])
    to(x.id);
  return {
    ...r,
    front: {
      ...f,
      id: readingId,
      placements: f.placements.map((p) => ({
        ...p,
        id: to(p.id),
        clarifies: p.clarifies && placementIds.has(p.clarifies) ? to(p.clarifies) : p.clarifies,
      })),
    },
    interpretations: r.interpretations.map((i) => ({
      ...i,
      id: to(i.id),
      reading_id: readingId,
      export_record_id: null,
    })),
    predictions: r.predictions.map((p) => ({
      ...p,
      id: to(p.id),
      reading_id: readingId,
      interpretation_id: to(p.interpretation_id),
    })),
    followups: r.followups.map((x) => ({
      ...x,
      id: to(x.id),
      reading_id: readingId,
      prediction_id: x.prediction_id === null ? null : to(x.prediction_id),
    })),
    attachments: r.attachments.map((a) => ({ ...a, id: to(a.id), owner_id: to(a.owner_id) })),
  };
}
