// `seshatctl backup verify` and the backup it reads (ADR-0152), on the backend of the project that runs this file: a backup of a
// SQLite diary in the `server` project, of a PostgreSQL one in `server-pg`. The archive is read against its manifest, a changed
// byte, a missing, an extra or a repeated member is named, a cut or damaged layer is refused, and `--restore-to` loads the
// database part into a scratch SQLite file (always) or PostgreSQL database (when SESHATLAS_TEST_DATABASE_URL names a server) and
// runs the dbtool verify. The PostgreSQL-only blocks prove the dump is ONE read-only snapshot while another process commits.
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { generateIdentity, identityToRecipient } from 'age-encryption';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppContext } from '../context.js';
import { backend } from '../db/backend.js';
import type { Db, Exec, TxOptions } from '../db/exec.js';
import { otherProcess, probeTx } from '../db/fixtures-tx.js';
import { migratePg } from '../db/migrate-pg.js';
import { openPgDb } from '../db/pg.js'; // db-access-ok: opens a scratch database to leave a finished copy in it
import { auditEvents, tombstones } from '../db/schema.js';
import { pgSchema, sqliteSchema } from '../dbtool/backend.js';
import { fillAllTables } from '../dbtool/fixtures-dbtool.js';
import { copy, copyOrder } from '../dbtool/index.js';
import { runBackup } from '../jobs/run.js';
import { type TestServer, testServer } from '../test/harness.js';
import { Cluster } from '../test/pg-cluster.js';
import { AgeError } from './age.js';
import { type BackupResult, backup, listBackups } from './backup.js';
import { MANIFEST } from './manifest.js';
import { readTar, tarStream } from './tar.js';
import { renderVerdict, verifyBackup } from './verify.js';

const adminUrl = process.env.SESHATLAS_TEST_DATABASE_URL;
const cluster = adminUrl ? new Cluster(adminUrl) : undefined;
const schema = backend === 'pg' ? pgSchema : sqliteSchema;

let s: TestServer;
let out = '';
let base: BackupResult;
let baseRows = 0; // the tombstones the base backup holds
let nth = 0;
const fresh = (label: string) => join(out, `${label}-${nth++}`);

beforeAll(async () => {
  out = await mkdtemp(join(tmpdir(), 'seshatlas-verify-'));
  s = await testServer();
  await fillAllTables(s.ctx.db, 2, schema); // a row, or two, in every table: the dump or the snapshot of all of them
  await mkdir(join(s.ctx.paths.attachments, 'ab'), { recursive: true });
  await writeFile(join(s.ctx.paths.attachments, 'ab', `${'ab'.repeat(32)}.webp`), 'photo');
  baseRows = await live();
  base = await backup(s.ctx, fresh('base'));
}, 120_000);
afterAll(async () => {
  await s?.close();
  await cluster?.dropAll();
  await rm(out, { recursive: true, force: true });
}, 120_000);

interface Part {
  path: string;
  data: Buffer;
}
/** The members of an archive of this file, whole (they are small). */
async function partsOf(file: string): Promise<Part[]> {
  const list: Part[] = [];
  const raw = createReadStream(file);
  await readTar(file.endsWith('.gz') ? raw.pipe(createGunzip()) : raw, ({ path }) => {
    const chunks: Buffer[] = [];
    return {
      write: (c) => {
        chunks.push(Buffer.from(c));
      },
      end: () => {
        list.push({ path, data: Buffer.concat(chunks) });
      },
    };
  });
  return list;
}
/** A new .tar.gz of `list`, written the way the backup writes it. */
async function repack(list: Part[]): Promise<string> {
  const file = `${fresh('repack')}.tar.gz`;
  await pipeline(tarStream(list), createGzip(), createWriteStream(file));
  return file;
}
/** How many tombstones the live diary holds: a table that the tests of this file write to and the dump reads. */
const live = async () =>
  (await s.ctx.db.rows(s.ctx.db.select({ id: tombstones.id }).from(tombstones))).length;

describe('a backup of this backend', () => {
  it('has every member the manifest names, nothing else, and leaves no plaintext in tmp', async () => {
    const v = await verifyBackup(base.path);
    expect(v.problems).toEqual([]);
    expect(v.status).toBe('ok');
    expect(v.members).toBe(base.files);
    expect(v.manifest).toMatchObject({ format: 'seshatlas-backup', backend });
    expect(v.areas).toMatchObject({ attachments: 1, packs: expect.any(Number) });
    expect(renderVerdict(v)).toContain('verdict: ok');
    const names = (await partsOf(base.path)).map((p) => p.path);
    expect(names.at(-1)).toBe(MANIFEST); // the last member: written once every other one has been counted
    expect(names).toContain(backend === 'pg' ? 'dump/manifest.json' : 'db.sqlite');
    expect((await readdir(s.ctx.paths.tmp)).filter((n) => n.startsWith('backup-'))).toEqual([]);
    if (backend === 'pg') {
      const tables = v.manifest?.tables ?? [];
      expect(tables).toHaveLength(copyOrder({ keepSessions: true }).length);
      expect(tables.filter((t) => t.rows < 2)).toEqual([]); // every table holds rows, so the counts say something
    }
  });

  it('loads into a scratch SQLite file, proves it with the dbtool verify, and keeps the file only then', async () => {
    const target = join(out, 'scratch.sqlite');
    const v = await verifyBackup(base.path, { restoreTo: target });
    expect(v.problems).toEqual([]);
    expect(v.restore).toMatchObject({ target: 'sqlite', ok: true, kept: target });
    expect((await stat(target)).size).toBeGreaterThan(0);
    expect(renderVerdict(v)).toContain(target);
    // a kept file is not a restore (review R3 N6): nothing rebuilds its search index, and the verdict says so
    expect(renderVerdict(v)).toContain(
      'its search index is empty, so it is a proof and not a restore',
    );
    // a second try meets the file: a scratch database is new
    await expect(verifyBackup(base.path, { restoreTo: target })).rejects.toThrow(/already exists/);
    await expect(
      verifyBackup(base.path, { restoreTo: join(out, 'no-such-folder', 'x.sqlite') }),
    ).rejects.toThrow(/does not exist/);
  }, 60_000);

  it.skipIf(!cluster)(
    'loads into an empty PostgreSQL database, bare or prepared, and refuses one that holds data',
    async () => {
      const c = cluster as Cluster;
      const count = async (db: string) =>
        Number((await c.ask(db, 'SELECT count(*)::int AS n FROM tombstones'))[0]?.n);

      const bare = await c.create(); // no table at all: the check migrates it
      const first = await verifyBackup(base.path, { restoreTo: c.urlOf(bare) });
      expect(first.problems).toEqual([]);
      expect(first.restore).toMatchObject({ target: 'pg', ok: true, kept: null });
      expect(await count(bare)).toBe(baseRows);
      // the same archive again: the tool finds its own finished copy there and verifies it once more, writing nothing
      const again = await verifyBackup(base.path, { restoreTo: c.urlOf(bare) });
      expect(again.status).toBe('ok');
      expect(await count(bare)).toBe(baseRows);

      const prepared = await c.create(); // migrated by hand, as `seshatctl db migrate` leaves it
      await migratePg({ connectionString: c.urlOf(prepared) });
      const second = await verifyBackup(base.path, { restoreTo: c.urlOf(prepared) });
      expect(second.status, second.problems.join('; ')).toBe('ok');

      // somebody's data: refused before anything is written, and the database stays as it was
      const used = await c.create();
      await migratePg({ connectionString: c.urlOf(used) });
      await c.ask(
        used,
        `INSERT INTO tombstones (id, record_type, record_id, purged_at) VALUES ('mine', 'x', 'x', '2026-12-10T00:00:00Z')`,
      );
      const refused = await verifyBackup(base.path, { restoreTo: c.urlOf(used) });
      expect(refused.status).toBe('failed');
      expect(refused.restore).toBeNull();
      expect(refused.problems.join('\n')).toMatch(/restore was refused \(NOT_EMPTY\)/);
      expect(await count(used)).toBe(1);
      const tables = await c.ask(used, `SELECT to_regclass('_seshatlas_migrate') AS t`);
      expect(tables[0]?.t).toBeNull(); // not even the tool's progress table

      // a URL that is not one is refused without echoing it (it may hold a password)
      await expect(
        verifyBackup(base.path, { restoreTo: 'postgres://ada:hunter2@host:notaport/db' }),
      ).rejects.toThrow(/not a valid PostgreSQL URL/);
      await expect(
        verifyBackup(base.path, { restoreTo: 'postgres://ada:hunter2@host:notaport/db' }),
      ).rejects.not.toThrow(/hunter2/);
    },
    120_000,
  );

  it.skipIf(!cluster)(
    'a database that holds a finished copy of other options is refused as no scratch database, not told to be emptied by hand (review R3 S1)',
    async () => {
      const c = cluster as Cluster;
      const name = await c.create();
      await migratePg({ connectionString: c.urlOf(name) });
      // the live database of somebody who moved a diary there: a finished copy, made without the sessions (the default of `db migrate`)
      const live = await openPgDb({ connectionString: c.urlOf(name), max: 2 });
      try {
        await copy(s.ctx.db, live, { keepSessions: false });
      } finally {
        await live.close();
      }
      const counts = async () =>
        JSON.stringify(
          await c.ask(
            name,
            `SELECT (SELECT count(*) FROM tombstones)::int AS t, (SELECT count(*) FROM users)::int AS u, (SELECT count(*) FROM sessions)::int AS s`,
          ),
        );
      const before = await counts();
      expect(before).not.toContain('"t":0');

      const v = await verifyBackup(base.path, { restoreTo: c.urlOf(name) }); // the restore loads sessions: other options
      expect(v.status).toBe('failed');
      expect(v.restore).toBeNull();
      const said = v.problems.join('\n');
      expect(said).toMatch(/restore was refused \(NOT_EMPTY\)/);
      expect(said).toContain(
        '--restore-to needs an empty scratch database; this one holds data (is it the live one?)',
      );
      expect(said).not.toContain('empty it by hand');
      expect(await counts()).toBe(before);
    },
    120_000,
  );

  it.skipIf(!cluster)(
    'a scratch on a host that is not this machine is reached with TLS unless the setting says off, and a refusal names the setting (review R4 S3)',
    async () => {
      const c = cluster as Cluster;
      const name = await c.create();
      // 0.0.0.0 reaches this server and is not a loopback address for the config: a remote host, whose default is verify-full
      const remote = new URL(c.urlOf(name));
      const password = remote.password;
      remote.hostname = '0.0.0.0';
      const touched = async () =>
        (await c.ask(name, `SELECT to_regclass('tombstones') AS t`))[0]?.t ?? null;

      // nothing set: verify-full, and this server offers no TLS (or a certificate nobody trusts): refused, nothing made in it
      const err = await verifyBackup(base.path, { restoreTo: remote.toString(), env: {} }).catch(
        (e: unknown) => e as Error,
      );
      expect(err).toBeInstanceOf(Error);
      expect((err as Error).message).toMatch(/TLS handshake failed.*SESHATLAS_DATABASE_SSL/);
      expect((err as Error).message).not.toContain(password);
      expect(await touched()).toBeNull();

      // the operator trusts the network and says so: the same URL loads
      const off = await verifyBackup(base.path, {
        restoreTo: remote.toString(),
        env: { SESHATLAS_DATABASE_SSL: 'off' },
      });
      expect(off.status, off.problems.join('; ')).toBe('ok');
      expect(off.restore).toMatchObject({ target: 'pg', ok: true });
      expect(await touched()).not.toBeNull();
    },
    120_000,
  );

  it('names the member that changed, vanished, appeared or is there twice, and loads nothing from it', async () => {
    const all = await partsOf(base.path);
    const photo = all.find((p) => p.path.startsWith('attachments/')) as Part;
    const same = (patch: (p: Part) => Part) => all.map((p) => (p === photo ? patch(p) : p));
    const refuse = async (list: Part[]) => {
      const target = fresh('never');
      const v = await verifyBackup(await repack(list), { restoreTo: `${target}.sqlite` });
      expect(v.status).toBe('failed');
      expect(v.restore).toBeNull();
      await expect(stat(`${target}.sqlite`)).rejects.toThrow(); // nothing was loaded from a backup that failed
      return v.problems;
    };

    const swapped = await refuse(same((p) => ({ ...p, data: Buffer.from('PHOTO') })));
    expect(swapped).toEqual([expect.stringContaining(photo.path)]);
    expect(swapped[0]).toMatch(/sha256/);
    expect(await refuse(same((p) => ({ ...p, data: Buffer.from('photographs') })))).toEqual([
      expect.stringMatching(/11 bytes, the manifest says 5/),
    ]);
    expect(await refuse(all.filter((p) => p !== photo))).toEqual([
      expect.stringMatching(/in the manifest, not in the archive/),
    ]);
    expect(await refuse([{ path: 'extra.txt', data: Buffer.from('x') }, ...all])).toEqual([
      expect.stringMatching(/"extra.txt": in the archive, not in the manifest/),
    ]);
    expect(await refuse([...all, photo])).toEqual([expect.stringMatching(/appears twice/)]);
    const climbing = await refuse([...all, { path: '../escape', data: Buffer.from('x') }]);
    expect(climbing.join('\n')).toMatch(/not a safe member name/);
  }, 60_000);

  it('refuses a layer that is damaged or cut, and an archive that is not one', async () => {
    const raw = await readFile(base.path);
    const flipped = Buffer.from(raw);
    const middle = Math.floor(flipped.length / 2);
    flipped[middle] = (flipped[middle] as number) ^ 0xff;
    const damaged = join(out, 'damaged.tar.gz');
    await writeFile(damaged, flipped);
    const cut = join(out, 'cut.tar.gz');
    await writeFile(cut, raw.subarray(0, Math.floor(raw.length / 2)));
    const text = join(out, 'text.tar.gz');
    await writeFile(text, 'this is not a backup '.repeat(100));
    for (const file of [damaged, cut, text]) {
      const v = await verifyBackup(file);
      expect(v.status, file).toBe('failed');
      expect(v.problems.length, file).toBeGreaterThan(0);
      expect(renderVerdict(v)).toContain('verdict: FAILED');
    }
    await expect(verifyBackup(join(out, 'missing.tar.gz'))).rejects.toThrow(/does not exist/);
  });

  it('an archive with no manifest is read, with a warning on SQLite and a refusal for a dump', async () => {
    const list = (await partsOf(base.path)).filter((p) => p.path !== MANIFEST);
    const v = await verifyBackup(await repack(list), { restoreTo: `${fresh('legacy')}.sqlite` });
    if (backend === 'sqlite') {
      // the form before manifests existed (and `seshatctl backup` of an older build): a snapshot that is read and can be restored
      expect(v.status).toBe('warn');
      expect(v.warnings.join('\n')).toMatch(/no backup-manifest\.json/);
      expect(v.restore).toMatchObject({ ok: true });
    } else {
      expect(v.status).toBe('failed');
      expect(v.problems.join('\n')).toMatch(/backup-manifest\.json is missing/);
    }
  }, 60_000);

  it('a backup that fails leaves no plaintext and no half archive behind', async () => {
    const dest = fresh('failing');
    // the recipient is refused once the archive is already streaming, after the snapshot or dump sits in tmp
    await expect(backup(s.ctx, dest, { recipients: ['age1notakey'] })).rejects.toThrow();
    expect((await readdir(s.ctx.paths.tmp)).filter((n) => n.startsWith('backup-'))).toEqual([]);
    expect(await readdir(dest)).toEqual([]);
  });
});

describe('an encrypted backup', () => {
  const pair = async () => {
    const identity = await generateIdentity();
    return { identity, recipient: await identityToRecipient(identity) };
  };

  it('is verified with the identity, refused without it or with another, and a changed byte is refused', async () => {
    const mine = await pair();
    const other = await pair();
    const mineFile = join(out, 'mine.key');
    const otherFile = join(out, 'other.key');
    await writeFile(mineFile, `# public key: ${mine.recipient}\n${mine.identity}\n`);
    await writeFile(otherFile, `# public key: ${other.recipient}\n${other.identity}\n`);
    const e = await testServer({ SESHATLAS_BACKUP_AGE_RECIPIENT: mine.recipient });
    try {
      await fillAllTables(e.ctx.db, 1, schema);
      const r = await backup(e.ctx, fresh('enc'));
      expect(r.path).toMatch(/\.tar\.gz\.age$/);
      const v = await verifyBackup(r.path, {
        identity: mineFile,
        restoreTo: `${fresh('enc')}.sqlite`,
      });
      expect(v.problems).toEqual([]);
      expect(v).toMatchObject({ status: 'ok', encrypted: true, restore: { ok: true } });
      expect(renderVerdict(v)).toContain('encrypted with age');
      await expect(verifyBackup(r.path)).rejects.toThrow(/--identity/);
      await expect(verifyBackup(r.path, { identity: otherFile })).rejects.toThrow(/different key/);
      await expect(verifyBackup(r.path, { identity: join(out, 'nope.key') })).rejects.toThrow();

      const raw = await readFile(r.path);
      raw[raw.length - 40] = (raw[raw.length - 40] as number) ^ 1;
      const damaged = join(out, 'damaged.tar.gz.age');
      await writeFile(damaged, raw);
      await expect(verifyBackup(damaged, { identity: mineFile })).rejects.toThrow(AgeError);
    } finally {
      await e.close();
    }
  }, 60_000);
});

/** `target`, with `after` run once after every read the dump makes (inside its transaction or not). */
function afterReads<T extends object>(target: T, after: () => Promise<void>): T {
  return new Proxy(target, {
    get(t, prop) {
      const member = Reflect.get(t, prop, t) as unknown;
      if (typeof member !== 'function') return member;
      if (prop === 'rawRows' || prop === 'rawRow')
        return async (...args: unknown[]) => {
          const result = await (member as (...a: unknown[]) => Promise<unknown>).apply(t, args);
          await after();
          return result;
        };
      if (prop === 'tx')
        return (fn: (tx: Exec) => Promise<unknown>, opts?: TxOptions) =>
          (member as Db['tx']).call(t, (tx) => fn(afterReads(tx, after)), opts);
      return member.bind(t);
    },
  });
}

describe.skipIf(backend !== 'pg')(
  'a PostgreSQL backup is one read-only snapshot (ADR-0152)',
  () => {
    it('holds what was committed before it began and nothing that other processes commit while it reads', async () => {
      const before = await live();
      const other = await otherProcess(s.ctx);
      const probe = probeTx(s.ctx.db);
      let written = 0;
      const stamp = '2026-12-10T00:00:00Z';
      // another process, with a gate and a pool of its own, commits a pair of rows after every read of the dump
      const commitAPair = async () => {
        const id = `late-${written + 1}`;
        await other.db.tx(async (tx) => {
          await tx.exec(
            tx
              .insert(tombstones)
              .values({ id, record_type: 'probe', record_id: id, purged_at: stamp, user_id: null }),
          );
          await tx.exec(
            tx.insert(auditEvents).values({
              id,
              user_id: null,
              actor: 'system',
              action: 'probe',
              target_type: 'probe',
              target_id: null,
              details: {},
              created_at: stamp,
            }),
          );
        });
        written++;
      };
      const app = { ...s.ctx, db: afterReads(s.ctx.db, commitAPair) } as AppContext;
      const auditBefore = (
        await s.ctx.db.rows(s.ctx.db.select({ id: auditEvents.id }).from(auditEvents))
      ).length;
      let result: BackupResult;
      try {
        result = await backup(app, fresh('snapshot'));
      } finally {
        probe.release();
        await other.db.close();
      }

      // the dump ran in ONE transaction, and that transaction refuses a write
      expect(probe.seen).toHaveLength(1);
      expect(probe.seen[0]?.opts).toMatchObject({ readOnly: true });
      expect(probe.seen[0]?.refused).toMatchObject({ kind: 'misuse', code: 'TX_READ_ONLY' });
      // the window was open: pairs committed while it read, and they are in the diary now
      expect(written).toBeGreaterThan(10);
      expect(await live()).toBe(before + written);
      // ... but not in the backup: every table is as it was when the transaction began
      const tables = Object.fromEntries(
        ((await verifyBackup(result.path)).manifest?.tables ?? []).map((t) => [t.name, t.rows]),
      );
      expect(tables.tombstones).toBe(before);
      expect(tables.audit_events).toBe(auditBefore);
    }, 120_000);

    it('a read that fails ends the backup with nothing of it left on disk', async () => {
      const dest = fresh('read-fails');
      let reads = 0;
      const app = {
        ...s.ctx,
        db: afterReads(s.ctx.db, async () => {
          if (++reads === 5) throw new Error('the connection dropped');
        }),
      } as AppContext;
      await expect(backup(app, dest)).rejects.toThrow('the connection dropped');
      expect((await readdir(s.ctx.paths.tmp)).filter((n) => n.startsWith('backup-'))).toEqual([]);
      expect(await readdir(dest)).toEqual([]);
    });
  },
);

describe('the nightly job and its manual twin', () => {
  it('write archives that verify, and the audit log and the status have them', async () => {
    const j = await testServer();
    try {
      await j.client.setup();
      const nightly = await runBackup(j.ctx, 'schedule', 1);
      expect(nightly).toMatchObject({ encrypted: false, pruned: 0 });
      j.advance(60_000);
      const manual = await j.client.ok<{ name: string }>(j.client.post('/api/backups/run'), 201);

      const names = (await listBackups(j.ctx.paths.backups)).map((f) => f.name);
      expect(names).toEqual([manual.name, nightly.name]);
      expect((await stat(join(j.ctx.paths.backups, nightly.name))).mode & 0o777).toBe(0o600);
      for (const name of names) {
        const v = await verifyBackup(join(j.ctx.paths.backups, name));
        expect(v.problems).toEqual([]);
        expect(v.manifest?.backend).toBe(backend);
      }
      const events = await j.ctx.db.rows(
        j.ctx.db
          .select({ actor: auditEvents.actor })
          .from(auditEvents)
          .where(eq(auditEvents.action, 'backup.created')),
      );
      expect(events.map((e) => e.actor).sort()).toEqual(['system', 'user']);
    } finally {
      await j.close();
    }
  }, 60_000);

  it('a failure that its own audit row cannot be written for is still BACKUP_FAILED, not the error of the audit', async () => {
    const j = await testServer();
    try {
      await j.client.setup();
      // a database that has stopped answering: the backup fails on it, and so does the row that records the failure
      const gone = new Proxy(j.ctx.db, {
        get: (db, prop) =>
          prop === 'kind'
            ? db.kind
            : () => {
                throw new Error('the database is gone');
              },
      });
      const app = { ...j.ctx, db: gone } as AppContext;
      await expect(runBackup(app, 'schedule', 1)).rejects.toMatchObject({ code: 'BACKUP_FAILED' });
      expect(await listBackups(j.ctx.paths.backups)).toEqual([]);
    } finally {
      await j.close();
    }
  }, 60_000);
});
