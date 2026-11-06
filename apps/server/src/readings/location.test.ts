// A reading's location (SPEC §5.2, §8.1 step 6): validated, shown back, kept in revisions and the
// mirror, removed from bundles by redaction unless keep_locations, and not used by lunar or moon.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  BundleRender,
  ReadingContext,
  ReadingDetail,
  Revision,
  Settings,
} from '@seshatlas/core';
import { SettingsInput } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const KL = { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 };
const create = (overrides: Record<string, unknown> = {}) =>
  c.ok<ReadingDetail>(c.post('/api/readings', threeCard(overrides)), 201);

async function problems(body: unknown) {
  const res = await c.post('/api/readings', threeCard({ location: body }));
  const json = (await res.json()) as { errors?: { code: string; pointer?: string }[] };
  return { status: res.status, errors: (json.errors ?? []).map((e) => `${e.code}@${e.pointer}`) };
}

describe('reading location', () => {
  it('is off (null) unless given, and stored with the reading when given', async () => {
    expect((await create()).reading.location).toBeNull();
    const withPlace = await create({ location: KL });
    expect(withPlace.reading.location).toEqual(KL);
    expect(
      (await c.ok<ReadingDetail>(c.get(`/api/readings/${withPlace.reading.id}`))).reading.location,
    ).toEqual(KL);
  });

  it('accepts a name alone or coordinates alone', async () => {
    expect((await create({ location: { name: 'Home' } })).reading.location).toEqual({
      name: 'Home',
    });
    expect((await create({ location: { lat: -12.5, lon: 180 } })).reading.location).toEqual({
      lat: -12.5,
      lon: 180,
    });
  });

  it('refuses ranges, half a pair and an empty location, with a pointer', async () => {
    expect(await problems({ lat: 91, lon: 0 })).toMatchObject({ status: 422 });
    expect((await problems({ lat: 91, lon: 0 })).errors.join()).toContain('/body/location/lat');
    expect((await problems({ lat: 1, lon: 181 })).errors.join()).toContain('/body/location/lon');
    expect((await problems({ lat: 1 })).errors.join()).toContain('LAT_LON_PAIR');
    expect((await problems({})).errors.join()).toContain('LOCATION_EMPTY');
    expect((await problems({ name: '   ' })).status).toBe(422);
  });

  it('a change of place is a new revision that keeps the old one', async () => {
    const r = await create({ location: KL });
    await c.ok<ReadingDetail>(
      c.patch(`/api/readings/${r.reading.id}`, {
        expected_revision: 1,
        location: { name: 'Penang', lat: 5.4141, lon: 100.3288 },
        reason: 'It was Penang, not KL',
      }),
    );
    const revs = await c.ok<Revision[]>(c.get(`/api/readings/${r.reading.id}/revisions`));
    expect(revs.map((x) => x.revision)).toEqual([1, 2]);
    expect(revs[0]?.snapshot.location).toEqual(KL);
    expect(revs[1]?.snapshot.location).toMatchObject({ name: 'Penang' });
    // Turning it off is also a recorded change.
    await c.ok(
      c.patch(`/api/readings/${r.reading.id}`, {
        expected_revision: 2,
        location: null,
        reason: 'no place',
      }),
    );
    const after = await c.ok<ReadingDetail>(c.get(`/api/readings/${r.reading.id}`));
    expect(after.reading.location).toBeNull();
    expect(after.reading.revision).toBe(3);
  });

  it('is in the mirror file of the reading', async () => {
    const r = await create({ location: KL, question: 'Mirror location probe' });
    await c.ok(c.post('/api/mirror/export'));
    const root = join(s.dir, 'mirror');
    const files = (await readdir(root, { recursive: true })).filter((f) => f.endsWith('.md'));
    const texts = await Promise.all(files.map((f) => readFile(join(root, f), 'utf8')));
    const mine = texts.find((t) => t.includes(r.reading.id));
    expect(mine).toContain('Kuala Lumpur');
    expect(mine).toContain('101.6869');
  });

  it('lunar and moon do not use it: the stored snapshots are the same with or without', async () => {
    const plain = await create({ question: 'Sky without a place' });
    const placed = await create({ question: 'Sky with a place', location: KL });
    const hashes = async (id: string) =>
      (await c.ok<ReadingContext>(c.get(`/api/readings/${id}/context`))).snapshots.map(
        (x) => `${x.provider_id}:${x.input_hash}`,
      );
    expect(await hashes(placed.reading.id)).toEqual(await hashes(plain.reading.id));
  });

  it('leaves bundles under pseudonymize unless keep_locations, and goes out as written under none', async () => {
    const r = await create({ location: KL });
    const bundle = (redaction_profile: 'none' | 'pseudonymize') =>
      c.ok<BundleRender>(
        c.post(`/api/readings/${r.reading.id}/bundle-preview`, { redaction_profile }),
      );
    expect((await bundle('none')).json.reading?.location).toEqual(KL);
    expect((await bundle('pseudonymize')).json.reading?.location).toBeNull();

    const current = await c.ok<Settings>(c.get('/api/settings'));
    const body = Object.fromEntries(
      Object.keys(SettingsInput.shape).map((k) => [k, current[k as keyof Settings]]),
    );
    await c.ok(
      c.put('/api/settings', {
        ...body,
        redaction_options: { ...current.redaction_options, keep_locations: true },
      }),
    );
    expect((await bundle('pseudonymize')).json.reading?.location).toEqual(KL);
    await c.ok(c.put('/api/settings', body)); // back to the default
    expect((await bundle('pseudonymize')).json.reading?.location).toBeNull();
  });
});
