// MU.6b (T14): photos are content-addressed, so two accounts that upload the same picture share one file. What the second account is
// told, and how long it waits, must not say that someone else already holds it. The status and the keys are in quota.test.ts; this adds
// the whole body (but the ids and instants), the stored file's mode and the time (a stored file is always written, inside the lock).
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let ada: TestClient;
let bea: TestClient;
let adaReading: string;
let beaReading: string;

const png = (n: number) =>
  sharp({
    create: {
      width: 700 + n,
      height: 500 + n,
      channels: 3,
      background: { r: 3 * n, g: 90, b: 160 },
    },
  })
    .png()
    .toBuffer();
const send = (c: TestClient, readingId: string, bytes: Uint8Array) => {
  const f = new FormData();
  f.set('file', new File([bytes as Uint8Array<ArrayBuffer>], 'p.png', { type: 'image/png' }));
  return c.request('POST', `/api/readings/${readingId}/attachments`, { form: f });
};
const shape = (o: Record<string, unknown>) =>
  JSON.stringify(
    Object.fromEntries(
      Object.entries(o).map(([k, v]) => [
        k,
        [
          'id',
          'created_at',
          'sha256',
          'owner_id',
          'bytes',
          'width',
          'height',
          'url',
          'thumb_url',
        ].includes(k)
          ? typeof v
          : v,
      ]),
    ),
  );
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] as number;

beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  ada = s.client;
  await ada.setup('Ada');
  bea = await s.addUser({ name: 'Bea' });
  adaReading = (
    await ada.ok<{ reading: { id: string } }>(ada.post('/api/readings', threeCard()), 201)
  ).reading.id;
  beaReading = (
    await bea.ok<{ reading: { id: string } }>(bea.post('/api/readings', threeCard()), 201)
  ).reading.id;
}, 60_000);
afterAll(() => s.close());

describe('an upload of a picture another account holds', () => {
  it('is answered with the same status and the same body shape as a new picture, and is one stored file', async () => {
    const held = await png(1);
    const first = await send(ada, adaReading, held);
    expect(first.status).toBe(201);
    const same = await send(bea, beaReading, held);
    const fresh = await send(bea, beaReading, await png(2));
    expect(same.status).toBe(fresh.status);
    const [a, b] = [
      (await same.json()) as Record<string, unknown>,
      (await fresh.json()) as Record<string, unknown>,
    ];
    expect(shape(a)).toBe(shape(b));
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
    // one file for the shared bytes, mode 0600: the second upload did not make a second copy that would tell
    const sha = (a.sha256 as string) ?? '';
    expect(sha).toBe(((await first.clone().json()) as { sha256: string }).sha256);
    const f = await stat(join(s.dir, 'attachments', sha.slice(0, 2), `${sha}.webp`));
    expect(f.mode & 0o777).toBe(0o600);
  });

  it('takes as long as a new picture (the file is written again, inside the lock, whether or not it exists)', async () => {
    const times = { held: [] as number[], fresh: [] as number[] };
    const held = await png(50);
    await send(ada, adaReading, held); // ada holds it
    await send(bea, beaReading, await png(51)); // warm up: first sharp call
    for (let i = 0; i < 7; i++) {
      let t = performance.now();
      await send(bea, beaReading, held);
      times.held.push(performance.now() - t);
      t = performance.now();
      await send(bea, beaReading, await png(100 + i));
      times.fresh.push(performance.now() - t);
    }
    const ratio = median(times.held) / median(times.fresh);
    // the same work either way: a held picture is not skipped (a ratio far below 1 would be the oracle)
    expect(
      ratio,
      `held ${median(times.held).toFixed(1)} ms, fresh ${median(times.fresh).toFixed(1)} ms`,
    ).toBeGreaterThan(0.5);
    expect(ratio).toBeLessThan(2);
  }, 60_000);
});
