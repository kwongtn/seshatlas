// The subtree remap (ET.2, ADR-0117 section 4.5): every id of a reading and every reference between its rows.
import { newId } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { remapSubtree, subtreeIds } from './ids.js';
import { photo, transferZip } from './testing.js';
import { readTransferZip } from './zip-read.js';

describe('remapSubtree', () => {
  it('gives every id a new one and repoints every cross-reference', async () => {
    const R = newId();
    const rid = newId();
    const p1 = newId();
    const p2 = newId();
    const i1 = newId();
    const i2 = newId();
    const pr = newId();
    const fu = newId();
    const ph1 = newId();
    const ph2 = newId();
    const zip = await readTransferZip(
      transferZip({
        root: R,
        entities: [{ id: R, name: 'Root' }],
        readings: [
          {
            id: rid,
            querent: { type: 'entity', id: R },
            placements: [
              { id: p1, sequence: 1, position_key: 'p1' },
              // a clarifier names another placement of the reading by id
              { id: p2, sequence: 2, role: 'clarifier', clarifies: p1 },
            ],
            interpretations: [{ id: i1 }, { id: i2, status: 'pending', channel: 'mcp', llm: true }],
            predictions: [{ id: pr, interpretation_id: i1 }],
            followups: [{ id: fu, prediction_id: pr }],
            photos: [
              { id: ph1, bytes: await photo(1) },
              // a photo that hangs on an interpretation
              { id: ph2, bytes: await photo(2), owner_type: 'interpretation', owner_id: i2 },
            ],
          },
        ],
      }),
    );
    const before = zip.readings[0];
    if (!before) throw new Error('no reading');
    let k = 0;
    const out = remapSubtree(
      before,
      () => `10000000-0000-4000-8000-${String(++k).padStart(12, '0')}`,
    );

    // every id is new, and new ids are all different
    const old = new Set([rid, p1, p2, i1, i2, pr, fu, ph1, ph2]);
    const ids = subtreeIds(out);
    const all = Object.values(ids).flat();
    expect(all).toHaveLength(9);
    expect(new Set(all).size).toBe(9);
    for (const x of all) expect(old.has(x)).toBe(false);

    // the references follow
    expect(out.interpretations.every((i) => i.reading_id === out.front.id)).toBe(true);
    expect(out.predictions[0]?.reading_id).toBe(out.front.id);
    expect(out.followups[0]?.reading_id).toBe(out.front.id);
    expect(out.predictions[0]?.interpretation_id).toBe(out.interpretations[0]?.id);
    expect(out.followups[0]?.prediction_id).toBe(out.predictions[0]?.id);
    const clarifier = out.front.placements.find((p) => p.role === 'clarifier');
    expect(clarifier?.clarifies).toBe(out.front.placements.find((p) => p.role === 'position')?.id);
    const byOwner = (type: string) => out.attachments.find((a) => a.owner_type === type);
    expect(byOwner('reading')?.owner_id).toBe(out.front.id);
    expect(byOwner('interpretation')?.owner_id).toBe(out.interpretations[1]?.id);
    // what is not an id of the subtree is left alone: the querent, a position key, the status of an agent's text (P10)
    expect(out.front.querent).toEqual(before.front.querent);
    expect(out.front.placements.find((p) => p.role === 'position')?.position_key).toBe('p1');
    expect(out.interpretations[1]).toMatchObject({ status: 'pending', channel: 'mcp' });
    // the input is not changed
    expect(before.front.id).toBe(rid);
    expect(before.followups[0]?.prediction_id).toBe(pr);
  });

  it('sets export_record_id to null whatever the file said, and leaves a position key that looks like nothing alone', async () => {
    const R = newId();
    const rid = newId();
    const z = await readTransferZip(
      transferZip({
        root: R,
        entities: [{ id: R, name: 'Root' }],
        readings: [{ id: rid, interpretations: [{ id: newId(), export_record_id: newId() }] }],
      }),
    );
    expect(z.readings[0]?.interpretations[0]?.export_record_id).toBeNull();
    const out = remapSubtree(z.readings[0] as NonNullable<(typeof z.readings)[0]>);
    expect(out.interpretations[0]?.export_record_id).toBeNull();
    expect(out.front.placements.map((p) => p.clarifies ?? null)).toEqual([null, null, null]);
  });
});
