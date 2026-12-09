// sqlite-only: raw SQLite handle (sqliteClient)
// MU.5b: deleting an account (docs/handoffs/mu-contracts.md 3.14, plan T14 and T18). Three accounts hold one of everything (A and B
// from the cross-user seed, C by hand). The administrator C removes A in two steps (disable, purge); B then deletes itself. After
// each: every row of the others is untouched, nothing of the removed account is left in a row, the database bytes, the WAL, the files
// or a search index, its sessions and tokens are dead, and a photo another account also holds stays for it.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type AuditEventView,
  type ReadingDetail,
  type SessionInfo,
  shortId,
} from '@seshatlas/core';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cookieNames } from '../auth/session.js';
import { sqliteClient } from '../db/sqlite.js';
import { pinClock } from '../mcp/fixtures-a.js';
import { rpc } from '../mcp/testing.js';
import { needlesOf } from '../test/cross-user/engine.js';
import { B_PASSPHRASE, buildWorld, type World } from '../test/cross-user/run.js';
import type { Seeded } from '../test/cross-user/seed.js';
import { type Digest, digest } from '../test/cross-user/testing.js';
import { PASSPHRASE, type TestClient, threeCard } from '../test/harness.js';

let w: World;
let C: TestClient & { readonly userId: string };
const SHARED_NOTE = 'CANARY_shared_photo_caption';
const MARK = 'Qzxjvmarker'; // a trigram ("zxj") only account A ever writes: the search index must lose it
const CANARY_C = 'CANARY_C_reading_question';
let sharedPng: Buffer;

const form = (bytes: Uint8Array, caption?: string) => {
  const f = new FormData();
  f.set('file', new File([bytes as Uint8Array<ArrayBuffer>], 'photo.png', { type: 'image/png' }));
  if (caption) f.set('caption', caption);
  return f;
};

async function upload(c: TestClient, readingId: string, bytes: Uint8Array, caption?: string) {
  return c.ok<{ id: string; sha256: string; bytes: number }>(
    c.request('POST', `/api/readings/${readingId}/attachments`, { form: form(bytes, caption) }),
    201,
  );
}

beforeAll(async () => {
  pinClock(); // the MCP bearer gate reads the wall clock
  w = await buildWorld({ SESHATLAS_MAX_USERS: '10' });
  C = await w.srv.addUser({ name: 'Cy', username: 'cy', role: 'admin' });
  // C: a reading, a person and a photo of its own
  const reading = await C.ok<ReadingDetail>(
    C.post('/api/readings', threeCard({ question: CANARY_C })),
    201,
  );
  await C.ok(C.post('/api/entities', { type: 'person', name: 'CANARY_C_person' }), 201);
  sharedPng = await sharp({
    create: { width: 40, height: 30, channels: 3, background: { r: 120, g: 120, b: 120 } },
  })
    .png()
    .toBuffer();
  await upload(
    C,
    reading.reading.id,
    await sharp({ create: { width: 33, height: 21, channels: 3, background: '#339' } })
      .png()
      .toBuffer(),
    'CANARY_C_photo',
  );
  // A and B hold the SAME photo: one file on disk, a row each (T14)
  await upload(w.A.client, w.A.ids.reading, sharedPng, SHARED_NOTE);
  await upload(w.B.client, w.B.ids.reading, sharedPng, SHARED_NOTE);
  // A purges a reading of its own: a tombstone and an audit line that name A
  await w.A.client.ok(
    w.A.client.post(`/api/readings/${w.A.ids.reading_trashed}/purge`, {
      confirm: shortId(w.A.ids.reading_trashed),
    }),
  );
  // A writes a word nobody else has, for the search index
  await w.A.client.ok(
    w.A.client.post('/api/readings', threeCard({ question: `${MARK} alone` })),
    201,
  );
}, 180_000);
afterAll(async () => {
  vi.useRealTimers();
  await w?.srv.close();
});

const raw = () => sqliteClient(w.srv.ctx.db);
const dbFile = () => join(w.srv.dir, 'db.sqlite');

/** Every value of every table as lower-case text, FTS shadow tables included. */
function everything(): string {
  const names = raw()
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .all() as { name: string }[];
  return names
    .flatMap(({ name }) => raw().prepare(`SELECT * FROM "${name}"`).all() as object[])
    .map((r) => Object.values(r).map((v) => (Buffer.isBuffer(v) ? v.toString('latin1') : v)))
    .join('\n')
    .toLowerCase();
}

/**
 * The rows of an account in a digest: those with its `user_id`, and any row that holds one of its canaries or ids (child rows have
 * no `user_id`). The audit trail is left out unless asked: an administrator's trail grows with every removal.
 */
function rowsOf(
  d: Digest,
  who: { userId: string; canaries: string[]; ids?: string[]; audit?: boolean },
): Set<string> {
  const needles = [...who.canaries, ...(who.ids ?? [])].map((s) => s.toLowerCase());
  const out = new Set<string>();
  for (const [table, rows] of d)
    for (const r of rows) {
      const own = (JSON.parse(r) as { user_id?: string }).user_id === who.userId;
      if (table === 'audit_events' && !who.audit) continue;
      if (own || needles.some((n) => r.toLowerCase().includes(n))) out.add(`${table} ${r}`);
    }
  return out;
}
const bOf = (s: Seeded) => {
  const n = needlesOf(s);
  return { userId: s.userId, canaries: n.canaries, ids: n.ids, audit: true };
};
const cOf = () => ({
  userId: C.userId,
  canaries: [CANARY_C.toLowerCase(), 'canary_c_person', 'canary_c_photo'],
});

async function filesUnder(dir: string): Promise<string[]> {
  const all = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  return all.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
}

/** Nothing of `s` is left: rows, text in every table, database and WAL bytes, search index, files. */
async function expectGone(s: Seeded, extra: string[] = []) {
  const wanted = [...s.canaries, ...extra];
  expect(wanted.length).toBeGreaterThan(20); // a seed with canaries: the scan is not vacuous
  const text = everything();
  for (const c of wanted) expect(text.includes(c.toLowerCase()), `row text holds ${c}`).toBe(false);
  // every table with a user_id column
  const tables = raw()
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .all() as { name: string }[];
  for (const { name } of tables) {
    const cols = raw().prepare(`PRAGMA table_info("${name}")`).all() as { name: string }[];
    for (const col of ['user_id', 'created_by', 'used_by'])
      if (cols.some((c) => c.name === col))
        expect(
          raw().prepare(`SELECT count(*) AS n FROM "${name}" WHERE "${col}" = ?`).get(s.userId),
          `${name}.${col}`,
        ).toEqual({ n: 0 });
  }
  const file = dbFile();
  for (const f of [file, `${file}-wal`]) {
    const bytes = await readFile(f).catch(() => Buffer.alloc(0));
    for (const c of wanted) expect(bytes.includes(c), `${f} holds ${c}`).toBe(false);
  }
  const mirror = [
    ...(await filesUnder(join(w.srv.dir, 'mirror'))),
    ...(await filesUnder(join(w.srv.dir, 'tmp'))),
    ...(await filesUnder(join(w.srv.dir, 'attachments'))),
    ...(await filesUnder(join(w.srv.dir, 'thumbs'))),
  ];
  for (const f of mirror) {
    const bytes = await readFile(f);
    for (const c of wanted) expect(bytes.includes(c), `${f} holds ${c}`).toBe(false);
  }
}

/** Every stored file is held by at least one row (and the other way round for photos). */
async function expectFilesMatchRows() {
  const rows = raw().prepare('SELECT sha256, ext FROM attachments').all() as {
    sha256: string;
    ext: string;
  }[];
  const held = new Set(rows.map((r) => `${r.sha256.slice(0, 2)}/${r.sha256}.${r.ext}`));
  const dir = join(w.srv.dir, 'attachments');
  const onDisk = (await filesUnder(dir)).map((f) => f.slice(dir.length + 1));
  expect(new Set(onDisk)).toEqual(held);
}

describe('removing account A (an administrator, the second step after disabling)', () => {
  let before: Digest;
  let sessionA2: TestClient;
  const shared = { b: '' };

  it('removes everything of A and leaves B and C exactly as they were', async () => {
    const { srv, A, B } = w;
    // A has two live things an administrator's removal must also end: a second session and a pending invitation
    sessionA2 = srv.newClient();
    sessionA2.cookies.set(cookieNames(false).session, await srv.addSession(A.userId));
    await A.client.ok(A.client.post('/api/people/invites', { role: 'member' }), 201);
    // C issues a reset link for A (a row whose id names A)
    await C.ok(C.post(`/api/people/${A.userId}/reset-link`, { passphrase: PASSPHRASE }), 201);
    expect(
      (
        raw().prepare(`SELECT count(*) AS n FROM invites WHERE id LIKE 'reset.%'`).get() as {
          n: number;
        }
      ).n,
    ).toBe(1);
    // the photo A and B both hold is one file
    const bPhotos = raw()
      .prepare(`SELECT id, sha256 FROM attachments WHERE user_id = ? AND caption = ?`)
      .all(B.userId, SHARED_NOTE) as { id: string; sha256: string }[];
    const aPhotos = raw()
      .prepare(`SELECT sha256 FROM attachments WHERE user_id = ? AND caption = ?`)
      .all(A.userId, SHARED_NOTE) as { sha256: string }[];
    expect(bPhotos).toHaveLength(1);
    expect(aPhotos[0]?.sha256).toBe(bPhotos[0]?.sha256);
    shared.b = bPhotos[0]?.id ?? '';
    // something in the mirror folder of A (the mirror job of MU.5a writes mirror/<username>/)
    await mkdir(join(srv.dir, 'mirror', 'ada'), { recursive: true });
    await writeFile(join(srv.dir, 'mirror', 'ada', 'index.yaml'), A.canaries[0] ?? 'x');
    // a distinct trigram is in the index and the control finds it (the check below is not vacuous)
    const blocks = () =>
      (raw().prepare('SELECT block FROM readings_fts_data').all() as { block: Buffer }[]).filter(
        (b) => b.block?.includes('zxj'),
      );
    expect(blocks().length).toBeGreaterThan(0);

    await C.ok(C.patch(`/api/people/${A.userId}`, { status: 'disabled' }));
    before = await digest(srv);
    const bBefore = rowsOf(before, bOf(B));
    const cBefore = rowsOf(before, cOf());
    expect(bBefore.size).toBeGreaterThan(30);

    await C.ok(
      C.request('DELETE', `/api/people/${A.userId}`, {
        json: { passphrase: PASSPHRASE, confirm: 'Ada' },
      }),
    );

    const after = await digest(srv);
    // B is byte for byte what it was
    expect(rowsOf(after, bOf(B))).toEqual(bBefore);
    expect(rowsOf(after, cOf())).toEqual(cBefore);
    // the only row that appeared is C's one audit line
    const added = [...after].flatMap(([t, rows]) =>
      [...rows].filter((r) => !before.get(t)?.has(r)).map((r) => `${t} ${r}`),
    );
    expect(added).toHaveLength(1);
    expect(added[0]).toContain('audit_events');
    expect(added[0]).toContain('account.purged');
    // nothing of A is left anywhere
    await expectGone(A, [MARK]);
    expect(blocks()).toEqual([]);
    expect((await readdir(join(srv.dir, 'mirror'))).includes('ada')).toBe(false);
    // the person is not in the list; B and C are
    const list = await C.ok<{ items: { id: string }[] }>(C.get('/api/people'));
    expect(list.items.map((p) => p.id).sort()).toEqual([B.userId, C.userId].sort());
  }, 120_000);

  it('ends every session and token of A, and a later login as A fails like any unknown name', async () => {
    const { srv, A } = w;
    for (const c of [A.client, sessionA2]) {
      const s = await c.ok<SessionInfo>(c.get('/api/session'));
      expect(s.state).toBe('logged_out');
    }
    const r = await srv.newClient();
    await r.get('/api/session');
    const res = await r.post('/api/login', { username: 'ada', passphrase: PASSPHRASE });
    expect(res.status).toBe(401);
    expect(((await res.json()) as { code: string }).code).toBe('AUTH_FAILED');
    for (const token of [A.tokens.pat, A.tokens.oauth.access_token]) {
      const out = await rpc(srv.app, token, 'tools/list');
      expect(out.status).toBe(401);
    }
  });

  it("keeps the photo A shared with B: B's copy opens and its file is still stored", async () => {
    const res = await w.B.client.get(`/api/attachments/${shared.b}`);
    expect(res.status).toBe(200);
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(20);
    await expectFilesMatchRows(); // A's own photos went, the shared file and everyone else's stayed
  });

  it("writes one audit line in the administrator's own trail, with counts and no name", async () => {
    const { A } = w;
    const log = await C.ok<{ items: AuditEventView[] }>(C.get('/api/audit-events'));
    const lines = log.items.filter((e) => e.action === 'account.purged');
    expect(lines).toHaveLength(1);
    const line = lines[0] as AuditEventView;
    expect(line.target_id).toBe(A.userId);
    expect(line.details).toMatchObject({
      readings: expect.any(Number),
      entities: expect.any(Number),
    });
    expect(JSON.stringify(line)).not.toMatch(/\bada\b/i);
    expect(line.details.readings).toBe(4);
  });
});

describe('DELETE /api/me', () => {
  const bSession = { client: undefined as TestClient | undefined };

  const attempt = (json: unknown) => w.B.client.request('DELETE', '/api/me', { json });

  it('a wrong passphrase or a wrong typed username changes nothing', async () => {
    const { srv } = w;
    const was = await digest(srv);
    const wrongPass = await attempt({ passphrase: 'not the passphrase at all', confirm: 'bea' });
    expect(wrongPass.status).toBe(401);
    expect(((await wrongPass.json()) as { code: string }).code).toBe('AUTH_FAILED');
    const wrongName = await attempt({ passphrase: B_PASSPHRASE, confirm: 'ada' });
    expect(wrongName.status).toBe(422);
    expect(((await wrongName.json()) as { code: string }).code).toBe('PURGE_CONFIRMATION_MISMATCH');
    expect(await digest(srv)).toEqual(was);
    // still logged in
    expect((await w.B.client.ok<SessionInfo>(w.B.client.get('/api/session'))).state).toBe(
      'logged_in',
    );
  });

  it('deletes the person, ends the session and the other one, and leaves the others alone', async () => {
    const { srv, B } = w;
    bSession.client = srv.newClient();
    bSession.client.cookies.set(cookieNames(false).session, await srv.addSession(B.userId));
    const cBefore = rowsOf(await digest(srv), cOf());
    const sharedSha = (
      raw().prepare('SELECT sha256 FROM attachments WHERE id = ?').get(sharedPhotoId()) as {
        sha256: string;
      }
    ).sha256;
    const res = await attempt({ passphrase: B_PASSPHRASE, confirm: 'Bea' });
    expect(res.status).toBe(200);
    expect(res.headers.get('clear-site-data')).toContain('cache');
    expect(await res.json()).toEqual({ id: B.userId });
    expect(rowsOf(await digest(srv), cOf())).toEqual(cBefore);
    await expectGone(B);
    await expectFilesMatchRows();
    // nobody holds the shared photo any more: its file is gone with the last row
    expect(
      (await filesUnder(join(srv.dir, 'attachments'))).some((f) => f.includes(sharedSha)),
    ).toBe(false);
    for (const c of [B.client, bSession.client]) {
      expect((await c.ok<SessionInfo>(c.get('/api/session'))).state).toBe('logged_out');
    }
    // C still has its photo and its words
    expect((await C.ok<{ items: unknown[] }>(C.get('/api/readings'))).items.length).toBeGreaterThan(
      0,
    );
  }, 120_000);

  it('the last active administrator cannot delete themself', async () => {
    const was = await digest(w.srv);
    const res = await C.request('DELETE', '/api/me', {
      json: { passphrase: PASSPHRASE, confirm: 'cy' },
    });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('LAST_ADMIN');
    expect(await digest(w.srv)).toEqual(was);
  });
});

function sharedPhotoId(): string {
  return (
    raw().prepare(`SELECT id FROM attachments WHERE caption = ? LIMIT 1`).get(SHARED_NOTE) as {
      id: string;
    }
  ).id;
}
