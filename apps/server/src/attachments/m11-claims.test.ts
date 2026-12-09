// M11.0 check-then-write races of the photo upload (review-claims R27, review C-6; c3 H-H4a-04, H-H4a-08). The quota race pre-dates
// M11: sharp and the file write already sat between the early `assertQuota` and the insert, so N uploads of one person that are in
// flight together all passed the check and all inserted. The live check of the reading had the same gap (a trash or a purge of the
// reading between the check and the insert left a photo on a trashed reading, or an orphan row for a purged one).
// The decision belongs inside the insert transaction. Two tests start the uploads in one tick (`Promise.all`); the others hold the
// first upload right before its transaction (`before`), run the competing request to completion, and release it. The hook asserts
// that it fired: without that the test proves nothing. Every photo is a different image, because a held upload keeps the lock of
// its file and the competing upload must not need the same one.
// The cleanup of a refused upload's file runs after the answer (T14: how long the answer takes must not tell whether another account
// holds the photo), queued on the lock of the file: a test that looks at the file first waits for that lock (`cleaned`).
import { access, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { shortId } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sha256Hex } from '../auth/crypto.js';
import { attachments, users } from '../db/schema.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { attachmentPath, withFileLock } from './files.js';
import { reencode } from './image.js';

let s: TestServer;
beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  await s.client.setup('Ada');
}, 60_000);
afterAll(() => s.close());

const db = () => s.ctx.db;
let shade = 0;
/** A photo no other test uploads: the same size, a colour of its own. */
const png = () => {
  shade += 1;
  return sharp({
    create: {
      width: 24,
      height: 16,
      channels: 3,
      background: { r: shade, g: 255 - shade, b: (shade * 5) % 256 },
    },
  })
    .png()
    .toBuffer();
};
/** What the upload route stores for it: the bytes and the hash. */
async function stored() {
  const input = await png();
  const { data } = await reencode(input, false);
  return { input, bytes: data.byteLength, sha: sha256Hex(data) };
}
type Photo = Awaited<ReturnType<typeof stored>>;

const send = (c: TestClient, readingId: string, photo: Photo) => {
  const f = new FormData();
  f.set('file', new File([photo.input as Uint8Array<ArrayBuffer>], 'p.png', { type: 'image/png' }));
  return c.request('POST', `/api/readings/${readingId}/attachments`, { form: f });
};
const code = async (r: Response) => ((await r.json()) as { code?: string }).code;
const answer = async (r: Response) => (r.ok ? r.status : `${r.status} ${await code(r)}`);

let members = 0;
/** A member with a reading and no photos, whose own limit is `quota` bytes (null: none). */
async function member(quota: number | null) {
  members += 1;
  const client = await s.addUser({ name: `Quota ${members}` });
  await db().exec(
    db().update(users).set({ quota_bytes: quota }).where(eq(users.id, client.userId)),
  );
  const created = await client.ok<{ reading: { id: string } }>(
    client.post('/api/readings', threeCard()),
    201,
  );
  return { client, userId: client.userId, reading: created.reading.id };
}
const rowsOf = (userId: string) =>
  db().rows(db().select().from(attachments).where(eq(attachments.user_id, userId)));
const present = (sha: string) =>
  access(attachmentPath(s.ctx, sha, 'webp')).then(
    () => true,
    () => false,
  );

/** Every file under attachments/ by hash. */
async function filesOnDisk(): Promise<string[]> {
  const root = join(s.dir, 'attachments');
  const out: string[] = [];
  for (const dir of await readdir(root).catch(() => [])) {
    for (const f of await readdir(join(root, dir))) out.push(f.replace(/\.webp$/, ''));
  }
  return out.sort();
}

/** Waits for the cleanup of a refused upload: it is queued on the lock of its file before the answer goes out. */
const cleaned = (...shas: string[]) =>
  Promise.all(shas.map((sha) => withFileLock(sha, async () => {})));

/**
 * Runs `during` to completion just before the first transaction that `go` opens: for the upload that is after the early checks,
 * after sharp and after the file write, where the old code had already decided. It asserts that it fired.
 */
async function before<T>(during: () => Promise<unknown>, go: () => Promise<T>): Promise<T> {
  const original = db().tx.bind(db());
  let fired = false;
  const holder = db() as unknown as { tx: unknown };
  holder.tx = async (fn: never, opts?: never) => {
    holder.tx = original;
    fired = true;
    await during();
    return await original(fn, opts);
  };
  try {
    const out = await go();
    expect(fired).toBe(true);
    return out;
  } finally {
    holder.tx = original;
  }
}

describe('the stored photo is what the test computes', () => {
  it('has the size and the hash that reencode gives, so the cap arithmetic below is exact', async () => {
    const m = await member(null);
    const photo = await stored();
    const made = await m.client.ok<{ bytes: number; sha256: string }>(
      send(m.client, m.reading, photo),
      201,
    );
    expect([made.bytes, made.sha256]).toEqual([photo.bytes, photo.sha]);
    expect(await present(photo.sha)).toBe(true);
  });
});

describe('the cap of a person is decided inside the insert transaction (R27)', () => {
  /** Photos that fit one at a time and never two together: the cap is the largest, and under twice the smallest. */
  async function photosFor(n: number) {
    const photos = await Promise.all(Array.from({ length: n }, () => stored()));
    const sizes = photos.map((p) => p.bytes);
    const cap = Math.max(...sizes);
    expect(cap).toBeLessThan(2 * Math.min(...sizes));
    return { photos, cap };
  }

  it('refuses the upload that passed the early check while another took the room, and removes its file', async () => {
    const { photos, cap } = await photosFor(2);
    const [slow, quick] = photos as [Photo, Photo];
    const m = await member(cap);
    let overtaking: Response | undefined;
    const held = await before(
      async () => {
        overtaking = await send(m.client, m.reading, quick);
      },
      () => send(m.client, m.reading, slow),
    );
    expect(overtaking?.status).toBe(201);
    expect(await answer(held)).toBe('413 QUOTA_EXCEEDED');
    const rows = await rowsOf(m.userId);
    expect(rows.map((r) => r.sha256)).toEqual([quick.sha]);
    expect(rows.reduce((n, r) => n + r.bytes, 0)).toBeLessThanOrEqual(cap);
    await cleaned(slow.sha);
    expect(await present(slow.sha)).toBe(false);
    expect(await present(quick.sha)).toBe(true);
  });

  it('answers the same when the cap is the instance default and the person has none of their own', async () => {
    const { photos, cap } = await photosFor(2);
    const [slow, quick] = photos as [Photo, Photo];
    const m = await member(null);
    await s.client.ok(s.client.put('/api/instance-settings', { default_quota_bytes: cap }));
    try {
      let overtaking: Response | undefined;
      const held = await before(
        async () => {
          overtaking = await send(m.client, m.reading, quick);
        },
        () => send(m.client, m.reading, slow),
      );
      expect(overtaking?.status).toBe(201);
      expect(await answer(held)).toBe('413 QUOTA_EXCEEDED');
      expect((await rowsOf(m.userId)).map((r) => r.sha256)).toEqual([quick.sha]);
    } finally {
      await s.client.ok(s.client.put('/api/instance-settings', { default_quota_bytes: null }));
    }
  });

  it('lets exactly one of six uploads started together in, refuses the rest, and leaves no file without a row', async () => {
    const { photos, cap } = await photosFor(6);
    const m = await member(cap);
    const answers = await Promise.all(photos.map((p) => send(m.client, m.reading, p)));
    const said = await Promise.all(answers.map(answer));
    expect(said.filter((a) => a === 201)).toHaveLength(1);
    expect(said.filter((a) => a === '413 QUOTA_EXCEEDED')).toHaveLength(5);
    const rows = await rowsOf(m.userId);
    expect(rows).toHaveLength(1);
    expect(rows.reduce((n, r) => n + r.bytes, 0)).toBeLessThanOrEqual(cap);
    // the refused photos left nothing behind: the files are exactly the hashes the rows name
    await cleaned(...photos.map((p) => p.sha));
    const everyRow = await db().rows(db().select({ sha: attachments.sha256 }).from(attachments));
    expect(await filesOnDisk()).toEqual([...new Set(everyRow.map((r) => r.sha))].sort());
  });
});

describe('the reading is checked again inside the insert transaction (C-6)', () => {
  it('refuses a photo whose reading was trashed after the early check, and leaves no row and no file', async () => {
    const photo = await stored();
    const m = await member(null);
    const res = await before(
      async () => {
        await m.client.ok(m.client.delete(`/api/readings/${m.reading}`));
      },
      () => send(m.client, m.reading, photo),
    );
    expect(await answer(res)).toBe('404 NOT_FOUND');
    expect(await rowsOf(m.userId)).toEqual([]);
    await cleaned(photo.sha);
    expect(await present(photo.sha)).toBe(false);
  });

  it('refuses a photo whose reading was trashed and purged after the early check: no orphan row, no file', async () => {
    const photo = await stored();
    const m = await member(null);
    const res = await before(
      async () => {
        await m.client.ok(m.client.delete(`/api/readings/${m.reading}`));
        await m.client.ok(
          m.client.post(`/api/readings/${m.reading}/purge`, { confirm: shortId(m.reading) }),
        );
      },
      () => send(m.client, m.reading, photo),
    );
    expect(await answer(res)).toBe('404 NOT_FOUND');
    expect(await rowsOf(m.userId)).toEqual([]);
    await cleaned(photo.sha);
    expect(await present(photo.sha)).toBe(false);
  });

  it('keeps the file when the refused upload had the bytes of a photo another account holds', async () => {
    // the cleanup removes a file only when no row of any account uses it
    const photo = await stored();
    const holder = await member(null);
    await holder.client.ok(send(holder.client, holder.reading, photo), 201);
    const m = await member(null);
    const res = await before(
      async () => {
        await m.client.ok(m.client.delete(`/api/readings/${m.reading}`));
      },
      () => send(m.client, m.reading, photo),
    );
    expect(await answer(res)).toBe('404 NOT_FOUND');
    expect(await rowsOf(m.userId)).toEqual([]);
    await cleaned(photo.sha);
    expect(await present(photo.sha)).toBe(true);
    expect(await rowsOf(holder.userId)).toHaveLength(1);
  });
});

describe('the answer of a refused upload does not wait for the cleanup of its file (T14)', () => {
  it('goes out while the cleanup still waits for the lock of the file, which is removed afterwards', async () => {
    const photo = await stored();
    const m = await member(null);
    let release!: () => void;
    const gate = new Promise<void>((done) => {
      release = done;
    });
    let holder: Promise<void> | undefined;
    // The refused upload hands the lock of its file to a holder that does not let go, so its cleanup has to queue behind it. If the
    // answer waited for the cleanup, it would wait for the holder, and for a client that could be told apart from a held photo.
    const upload = before(
      async () => {
        await m.client.ok(m.client.delete(`/api/readings/${m.reading}`));
        holder = withFileLock(photo.sha, () => gate);
      },
      () => send(m.client, m.reading, photo),
    );
    try {
      const out = await Promise.race([
        upload,
        new Promise<'late'>((done) => setTimeout(() => done('late'), 1500)),
      ]);
      expect(out, 'the answer waited for the cleanup of its file').not.toBe('late');
      expect(await answer(out as Response)).toBe('404 NOT_FOUND');
      expect(await present(photo.sha)).toBe(true); // the cleanup has not run: it waits behind the holder
    } finally {
      release();
    }
    await holder;
    await upload;
    await cleaned(photo.sha);
    expect(await present(photo.sha)).toBe(false);
  });
});
