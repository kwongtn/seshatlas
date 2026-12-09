// M11 parallel claims in mirror/: since the async conversion another request can run between two statements of the render, so a
// mirror was no longer one state of the database: a version saved between the cases and their versions, or a reading purged between the
// journal and the tombstones, gave files that the importer refuses (H-H5-06). `renderMirror` now reads in one transaction. The window
// needs a hook: it runs a request just before one statement of the render. Every hook asserts that it fired.
// The render is also a read-only transaction (ADR-0149, backlog 1c): another process can write while it runs (SQLite) and what
// it writes is not in the mirror (PostgreSQL reads one snapshot). The setup claim and the import into an empty instance are one
// kind of claim (lock `setup`): on PostgreSQL two processes could both find the instance empty.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type CaseView, type ReadingDetail, shortId } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createUser } from '../auth/routes.js';
import { backend } from '../db/backend.js';
import type { Db } from '../db/exec.js';
import { bothChecked, otherProcess, probeTx } from '../db/fixtures-tx.js';
import { readings, rectificationCaseRevisions, tombstones, users } from '../db/schema.js';
import {
  PASSPHRASE,
  type TestClient,
  type TestServer,
  testServer,
  threeCard,
} from '../test/harness.js';
import { fromYaml } from './format.js';
import { importMirror } from './import.js';

const servers: TestServer[] = [];
afterAll(async () => {
  while (servers.length) await servers.pop()?.close();
});

/**
 * Runs `during` once, just before the first `rows` statement that `match` selects. The render ran as one root statement after the
 * other: `during` is awaited there, so a request commits exactly between two statements of it, as it could on PostgreSQL. In a
 * transaction (the render now) every statement runs in the transaction's async context: a request awaited or started there would
 * join the transaction or die with it. So there it is only recorded, and `later()` runs it once the render has resolved: the write
 * then comes after the render, which is a serial order. `inline`: `during` is awaited in place even in a transaction, for a
 * writer that is not a request of this server (another process, with a database handle of its own).
 */
function holdRows(
  db: Db,
  match: (sql: string) => boolean,
  during: () => Promise<unknown>,
  o: { inline?: boolean } = {},
) {
  const root = db as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
  const real = { rows: root.rows, tx: root.tx };
  let open = 0;
  let fired = false;
  let deferred = false;
  root.tx = async (fn, opts) => {
    open++;
    try {
      return await real.tx?.call(root, fn, opts);
    } finally {
      open--;
    }
  };
  root.rows = async (q) => {
    if (!fired && match((q as { toSQL(): { sql: string } }).toSQL().sql)) {
      fired = true;
      if (open > 0 && !o.inline) deferred = true;
      else await during();
    }
    return await real.rows?.call(root, q);
  };
  return {
    fired: () => fired,
    /** True when `during` has run, before the render ended (old code) or by `later()` (new code). */
    later: async () => {
      if (deferred) await during();
    },
    release: () => {
      // own properties shadow the methods of the prototype: removing them puts the real ones back
      delete root.rows;
      delete root.tx;
    },
  };
}

/** Every text file of a mirror directory, path -> text. */
async function filesOf(root: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const e of (await readdir(root, { recursive: true, withFileTypes: true })).filter((d) =>
    d.isFile(),
  )) {
    const path = join(e.parentPath, e.name);
    out.set(path.slice(root.length + 1), await readFile(path, 'utf8'));
  }
  return out;
}

describe('the mirror is rendered from one state of the database (H-H5-06)', () => {
  let a: TestServer;
  let c: TestClient;
  beforeAll(async () => {
    a = await testServer();
    servers.push(a);
    c = a.client;
    await c.setup('Ada');
  }, 60_000);

  const db = () => a.ctx.db;
  const exportRoute = () => c.post('/api/mirror/export', {});
  /** Imports the mirror the export route wrote into an empty database (a refused file is the failure this file is about). */
  async function importedAlone() {
    const b = await testServer();
    servers.push(b);
    return await importMirror(b.ctx, a.ctx.paths.mirror);
  }

  it('E-4: a version saved between the cases and their versions is not in the mirror, and the mirror imports', async () => {
    const { id } = await c.ok<CaseView>(
      c.post('/api/rectify/cases', { title: 'Saved while rendered' }),
      201,
    );
    const save = () => c.post(`/api/rectify/cases/${id}/revisions`, {});
    await c.ok(save(), 201);
    const saved = async () =>
      (
        await db().rows(
          db()
            .select({ revision: rectificationCaseRevisions.revision })
            .from(rectificationCaseRevisions)
            .where(eq(rectificationCaseRevisions.case_id, id)),
        )
      ).length;
    expect(await saved()).toBe(1);

    const hold = holdRows(db(), (sql) => sql.includes('from "rectification_case_revisions"'), save);
    try {
      await c.ok(exportRoute());
    } finally {
      hold.release();
    }
    expect(hold.fired()).toBe(true);
    await hold.later();
    expect(await saved()).toBe(2); // the hooked save did commit: after the render (or inside the window, on the old code)

    const files = await filesOf(a.ctx.paths.mirror);
    const caseFile = [...files].find(
      ([path]) => path.startsWith('cases/') && path.includes(shortId(id)),
    );
    expect(caseFile?.[1]).toContain('revision: 1\n');
    expect((caseFile?.[1].match(/<!-- version /g) ?? []).length).toBe(1);
    expect((await importedAlone()).warnings).toEqual([]);
  });

  it('E-4: a reading purged between the journal and the tombstones is in the mirror without a tombstone, and the mirror imports', async () => {
    const made = await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ question: 'Purged while rendered' })),
      201,
    );
    const rid = made.reading.id;
    await c.ok(c.delete(`/api/readings/${rid}`));
    const purge = () => c.post(`/api/readings/${rid}/purge`, { confirm: shortId(rid) });
    const stones = async () =>
      (
        await db().rows(
          db().select({ id: tombstones.id }).from(tombstones).where(eq(tombstones.record_id, rid)),
        )
      ).length;
    const rows = async () =>
      (await db().rows(db().select({ id: readings.id }).from(readings).where(eq(readings.id, rid))))
        .length;
    expect([await rows(), await stones()]).toEqual([1, 0]);

    const hold = holdRows(db(), (sql) => sql.includes('from "tombstones"'), purge);
    try {
      await c.ok(exportRoute());
    } finally {
      hold.release();
    }
    expect(hold.fired()).toBe(true);
    await hold.later();
    expect([await rows(), await stones()]).toEqual([0, 1]); // the hooked purge did commit

    // the state before the purge: the reading file is in the trash folder and index.yaml lists it as trashed, not as a tombstone
    const files = await filesOf(a.ctx.paths.mirror);
    expect([...files.keys()].filter((p) => p.startsWith('trash/'))).toHaveLength(1);
    const index = fromYaml(files.get('index.yaml') ?? '', 'index.yaml') as {
      trashed: { id: string }[];
      tombstones: { record_id: string }[];
    };
    expect(index.trashed.map((t) => t.id)).toEqual([rid]);
    expect(index.tombstones.map((t) => t.record_id)).not.toContain(rid);
    expect((await importedAlone()).readings).toBe(1);
  });
});

describe('the render is a read-only snapshot (ADR-0149, backlog 1c)', () => {
  let a: TestServer;
  let c: TestClient;
  beforeAll(async () => {
    a = await testServer();
    servers.push(a);
    c = a.client;
    await c.setup('Ada');
  }, 60_000);

  it('a write on the transaction of the render is refused as TX_READ_ONLY', async () => {
    const probe = probeTx(a.ctx.db);
    try {
      await c.ok(c.post('/api/mirror/export', {}));
    } finally {
      probe.release();
    }
    expect(probe.seen).toHaveLength(1); // the render is the one transaction of the export, and the probe ran on it
    expect(probe.seen[0]?.refused).toMatchObject({ kind: 'misuse', code: 'TX_READ_ONLY' });
  });

  it('another process writes while the render runs: it does not wait for the render, and its row is not in the mirror', async () => {
    const other = await otherProcess(a.ctx);
    const owner = (await a.ctx.db.row(a.ctx.db.select({ id: users.id }).from(users)))?.id ?? null;
    const stone = {
      id: 'other-process-stone',
      record_type: 'reading',
      record_id: 'other-process-reading',
      purged_at: '2026-12-10T00:00:00Z',
      user_id: owner,
    };
    // Just before the render reads the tombstones (after it began, so after its snapshot) the other process commits one.
    const hold = holdRows(
      a.ctx.db,
      (sql) => sql.includes('from "tombstones"'),
      () => other.db.exec(other.db.insert(tombstones).values(stone)),
      { inline: true },
    );
    try {
      await c.ok(c.post('/api/mirror/export', {}));
    } finally {
      hold.release();
    }
    try {
      expect(hold.fired()).toBe(true);
      // the write committed (the other process did not wait for the render and was not refused) ...
      const written = await a.ctx.db.rows(
        a.ctx.db.select({ id: tombstones.id }).from(tombstones).where(eq(tombstones.id, stone.id)),
      );
      expect(written).toHaveLength(1);
      // ... and the mirror is the state the render began with
      const index = fromYaml(
        (await filesOf(a.ctx.paths.mirror)).get('index.yaml') ?? '',
        'index.yaml',
      ) as { tombstones: { record_id: string }[] };
      expect(index.tombstones.map((t) => t.record_id)).not.toContain(stone.record_id);
    } finally {
      await a.ctx.db.exec(a.ctx.db.delete(tombstones).where(eq(tombstones.id, stone.id)));
      await other.db.close();
    }
  });
});

// ADR-0149, lock 'setup': the first account is claimed by setup, or by an import into an empty instance. On PostgreSQL (READ
// COMMITTED) the gate of one process does not order two processes, so the server's setup and `seshatctl import mirror` could both
// find the instance empty and both write: two first accounts. Two contexts on one database stand for the two processes; each flow
// is held before its first write until the other has checked too, or, with the lock, until a transaction is seen waiting for it (the
// second flow cannot start its transaction), and the second then finds what the first wrote. A flow too late for either fails `raced()`.
describe.skipIf(backend !== 'pg')('setup and an import into an empty instance (lock setup)', () => {
  it('run in two processes at once, they leave one account: setup claims the imported one, or the import is refused', async () => {
    const source = await testServer();
    servers.push(source);
    await source.client.setup('Bea');
    await source.client.ok(
      source.client.post('/api/readings', threeCard({ question: 'To carry over' })),
      201,
    );
    await source.client.ok(source.client.post('/api/mirror/export', {}));

    const target = await testServer(); // empty: nobody has set up
    servers.push(target);
    const second = await otherProcess(target.ctx);
    const hook = bothChecked([target.ctx.db, second.db], 'setup'); // the import reads its files first, so it may arrive late
    let settled: PromiseSettledResult<unknown>[];
    try {
      settled = await Promise.allSettled([
        createUser(target.ctx, { name: 'Ada', passphrase: PASSPHRASE, tz: 'Asia/Kuala_Lumpur' }),
        importMirror(second, source.ctx.paths.mirror),
      ]);
    } finally {
      hook.release();
      await second.db.close();
    }
    expect(hook.raced(), `the race was never set up: the hold ended by ${hook.heldUntil()}`).toBe(
      true,
    );
    const accounts = await target.ctx.db.rows(
      target.ctx.db.select({ id: users.id, hash: users.passphrase_hash }).from(users),
    );
    expect(accounts).toHaveLength(1); // two first accounts is the bug
    expect(settled[0]?.status).toBe('fulfilled'); // setup succeeds in both serial orders: it claims an imported account
    const imported = settled[1];
    if (imported?.status === 'rejected')
      expect((imported.reason as Error).message).toContain('not empty'); // setup came first
    else expect(accounts[0]?.hash).not.toBeNull(); // the import came first and setup gave its account the passphrase
  });
});
