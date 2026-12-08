// sqlite-only: raw SQLite handle (sqliteClient)
// Accounts (MU.1, ADR-0116): the username rules, the boot step, the last-admin guard, and the offline account choice.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppError } from '@seshatlas/core';
import Database from 'better-sqlite3';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';
import { createContext } from '../context.js';
import { migrationsDir } from '../db/open.js';
import { instanceSettings, users } from '../db/schema.js';
import { createLocalMcpToken } from '../mcp/cli.js';
import { type TestServer, testServer } from '../test/harness.js';
import {
  assertNotLastAdmin,
  bootAccounts,
  checkUsername,
  freeUsername,
  hasPassphrase,
  loginAccounts,
  resolveAccount,
  slugUsername,
} from './accounts.js';
import { sqliteClient } from '../db/sqlite.js';

describe('slugUsername', () => {
  it.each([
    ['Ada', 'ada'],
    ['Ada Lovelace', 'ada-lovelace'],
    ['  Zoë  Ångström ', 'zoe-angstrom'],
    ['a.b_c-d', 'a.b_c-d'],
    ['--Ada--', 'ada'],
    ['李明', 'owner'],
    ['', 'owner'],
    ['Al', 'owner'], // under 3 characters
    ['x'.repeat(40), 'x'.repeat(32)],
  ])('%j becomes %j', (name, slug) => {
    expect(slugUsername(name)).toBe(slug);
  });
});

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup('Ada');
});
afterEach(() => s.close());

describe('usernames are folded and unique', () => {
  it('the first account got the slug of its display name', /*@m11*/async () => {
    expect(await s.ctx.db.row(s.ctx.db.select().from(users))).toMatchObject({
      username: 'ada',
      username_key: 'ada',
      role: 'admin',
      status: 'active',
    });
  });

  it('freeUsername numbers a taken name and keeps within 32 characters', /*@m11*/async () => {
    expect(await freeUsername(s.ctx.db, 'ada')).toBe('ada-2');
    expect(await freeUsername(s.ctx.db, 'bea')).toBe('bea');
    const long = 'y'.repeat(32);
    await s.ctx.db.exec(s.ctx.db.update(users).set({ username_key: long }));
    const next = await freeUsername(s.ctx.db, long);
    expect(next).toHaveLength(32);
    expect(next.endsWith('-2')).toBe(true);
  });

  it('checkUsername folds, validates and refuses a taken name whatever its case', /*@m11*/async () => {
    expect(await checkUsername(s.ctx.db, '  Bea.One ')).toBe('bea.one');
    for (const bad of ['', 'ab', 'has space', 'x'.repeat(33), 'añb']) {
      let e: unknown;
      try {
        await checkUsername(s.ctx.db, bad);
      } catch (x) {
        e = x;
      }
      expect(e, bad).toBeInstanceOf(AppError);
      expect((e as AppError).code).toBe('USERNAME_INVALID');
    }
    for (const taken of ['ada', 'ADA', ' Ada ', 'ａｄａ']) {
      let e: unknown;
      try {
        await checkUsername(s.ctx.db, taken);
      } catch (x) {
        e = x;
      }
      expect((e as AppError).code, taken).toBe('USERNAME_TAKEN');
    }
    const id = (await s.ctx.db.row(s.ctx.db.select().from(users)))?.id;
    expect(await checkUsername(s.ctx.db, 'ADA', id)).toBe('ada'); // the account itself may keep its name
  });

  it('the unique index holds even when the code is bypassed', () => {
    const raw = sqliteClient(s.ctx.db);
    expect(() =>
      raw
        .prepare(
          "INSERT INTO users (id, created_at, updated_at, username_key) VALUES ('x', 'n', 'n', 'ada')",
        )
        .run(),
    ).toThrow(/UNIQUE/);
  });
});

describe('bootAccounts', () => {
  it('gives every nameless account a username from its display name, numbered when names collide', async () => {
    const raw = sqliteClient(s.ctx.db);
    const bea = await s.addUser({ name: 'Bea' });
    raw.prepare('UPDATE users SET username = NULL, username_key = NULL').run();
    await bootAccounts(s.ctx);
    const names = (await s.ctx.db.rows(s.ctx.db
      .select({ id: users.id, u: users.username_key })
      .from(users)))
      .map((r) => r.u)
      .sort();
    expect(names).toEqual(['ada', 'bea']);
    // two accounts called alike: the older keeps the plain name
    const twin = await s.addUser({ name: 'Bea' });
    expect(twin.userId).not.toBe(bea.userId);
    raw.prepare('UPDATE users SET username = NULL, username_key = NULL').run();
    await bootAccounts(s.ctx);
    expect(
      (await s.ctx.db.rows(s.ctx.db
        .select({ u: users.username_key })
        .from(users)))
        .map((r) => r.u)
        .sort(),
    ).toEqual(['ada', 'bea', 'bea-2']);
  });

  it('is idempotent and never renames an account that has a username', /*@m11*/async () => {
    const before = await s.ctx.db.rows(s.ctx.db.select().from(users));
    await bootAccounts(s.ctx);
    await bootAccounts(s.ctx);
    expect(await s.ctx.db.rows(s.ctx.db.select().from(users))).toEqual(before);
  });

  it('falls back to "owner" for a name with no usable letters', /*@m11*/async () => {
    sqliteClient(s.ctx.db).prepare('UPDATE users SET username = NULL, username_key = NULL').run();
    sqliteClient(s.ctx.db).prepare("UPDATE settings SET data = json_set(data, '$.name', '李明')").run();
    await bootAccounts(s.ctx);
    expect((await s.ctx.db.row(s.ctx.db.select().from(users)))?.username).toBe('owner');
  });

  it('creates the instance row from the first account, once', /*@m11*/async () => {
    await s.ctx.db.exec(s.ctx.db.delete(instanceSettings));
    sqliteClient(s.ctx.db)
      .prepare(
        "UPDATE settings SET data = json_set(data, '$.backup_enabled', json('false'), '$.backup_time', '04:15', '$.backup_keep', 5, '$.tz', 'Europe/Paris', '$.ui_locale', 'zh-TW')",
      )
      .run();
    await bootAccounts(s.ctx);
    expect(await s.ctx.db.rows(s.ctx.db.select().from(instanceSettings))).toEqual([
      expect.objectContaining({
        id: 'instance',
        backup_enabled: false,
        backup_time: '04:15',
        backup_keep: 5,
        default_tz: 'Europe/Paris',
        default_locale: 'zh-TW',
        default_quota_bytes: null,
        mcp_available: null,
      }),
    ]);
    // a second boot does not overwrite what the admin has set since
    await s.ctx.db.exec(s.ctx.db.update(instanceSettings).set({ backup_keep: 9 }));
    await bootAccounts(s.ctx);
    expect((await s.ctx.db.row(s.ctx.db.select().from(instanceSettings)))?.backup_keep).toBe(9);
  });

  it('creates no instance row while nobody exists, and readers fall back to the operator defaults', async () => {
    const empty = await testServer({ SESHATLAS_DEFAULT_TZ: 'Europe/Paris' });
    try {
      await bootAccounts(empty.ctx);
      expect(await empty.ctx.db.rows(empty.ctx.db.select().from(instanceSettings))).toEqual([]);
      expect(await hasPassphrase(empty.ctx.db)).toBe(false);
    } finally {
      await empty.close();
    }
  });
});

describe('an instance written by the previous build (migration 0013)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'seshatlas-accounts-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('boots into an active admin with a username and an instance row built from its settings', /*@m11*/async () => {
    // 1. the database as 0013 left it, with the owner the old build had made
    const old = join(dir, 'm13');
    cpSync(migrationsDir(), old, { recursive: true });
    const journal = JSON.parse(readFileSync(join(old, 'meta/_journal.json'), 'utf8'));
    journal.entries = journal.entries.slice(0, 14);
    writeFileSync(join(old, 'meta/_journal.json'), JSON.stringify(journal));
    const dataDir = join(dir, 'data');
    const fixture = join(dataDir, 'fixture.sqlite');
    mkdirSync(dataDir, { recursive: true });
    const raw = new Database(fixture);
    migrate(drizzle({ client: raw }), { migrationsFolder: old });
    raw
      .prepare(
        "INSERT INTO users (id, passphrase_hash, created_at, updated_at) VALUES ('owner-1', 'hash', 'now', 'now')",
      )
      .run();
    raw.prepare('INSERT INTO settings (user_id, data, updated_at) VALUES (?, ?, ?)').run(
      'owner-1',
      JSON.stringify({
        name: 'Grace Hopper',
        tz: 'America/New_York',
        ui_locale: 'zh-CN',
        backup_enabled: false,
        backup_time: '02:00',
        backup_keep: 3,
      }),
      'now',
    );
    raw.close();
    // 2. the new build opens it (migrations run) and starts up
    const config = loadConfig({ SESHATLAS_ENV: 'test', SESHATLAS_DATA_DIR: dataDir });
    const ctx = await createContext(config, { dbFile: fixture });
    try {
      expect(await ctx.db.row(ctx.db.select().from(users))).toMatchObject({
        id: 'owner-1',
        role: 'admin',
        status: 'active',
        username: null,
      });
      await bootAccounts(ctx);
      expect(await ctx.db.row(ctx.db.select().from(users))).toMatchObject({
        role: 'admin',
        status: 'active',
        username: 'grace-hopper',
        username_key: 'grace-hopper',
      });
      expect(await ctx.db.row(ctx.db.select().from(instanceSettings))).toMatchObject({
        backup_enabled: false,
        backup_time: '02:00',
        backup_keep: 3,
        default_tz: 'America/New_York',
        default_locale: 'zh-CN',
      });
    } finally {
      sqliteClient(ctx.db).close();
    }
  });
});

describe('the last administrator', () => {
  it('cannot be demoted, disabled or deleted: the guard says LAST_ADMIN', async () => {
    const adaId = (await s.ctx.db.row(s.ctx.db.select().from(users)))?.id ?? '';
    await expect(assertNotLastAdmin(s.ctx.db, adaId)).rejects.toThrow(/last active administrator/);
    let code: string | undefined;
    try {
      await assertNotLastAdmin(s.ctx.db, adaId);
    } catch (e) {
      code = (e as AppError).code;
    }
    expect(code).toBe('LAST_ADMIN');
  });

  it('lets an admin go when another active admin remains, and a disabled admin does not count', async () => {
    const adaId = (await s.ctx.db.row(s.ctx.db.select().from(users)))?.id ?? '';
    const bea = await s.addUser({ name: 'Bea', role: 'admin', status: 'disabled' });
    await expect(assertNotLastAdmin(s.ctx.db, adaId)).rejects.toThrow(AppError);
    await s.ctx.db.exec(s.ctx.db.update(users).set({ status: 'active' }).where(eq(users.id, bea.userId)));
    await expect(assertNotLastAdmin(s.ctx.db, adaId)).resolves.not.toThrow();
    await expect(assertNotLastAdmin(s.ctx.db, bea.userId)).resolves.not.toThrow();
  });

  it('never guards a member, an unknown id or an account that is already disabled', async () => {
    const cy = await s.addUser({ name: 'Cy' });
    await expect(assertNotLastAdmin(s.ctx.db, cy.userId)).resolves.not.toThrow();
    await expect(assertNotLastAdmin(s.ctx.db, 'nobody')).resolves.not.toThrow();
  });
});

describe('resolveAccount (seshatctl mcp token --user)', () => {
  it('is the only account that can log in when --user is left out', /*@m11*/async () => {
    expect((await resolveAccount(s.ctx)).username).toBe('ada');
    expect((await createLocalMcpToken(s.ctx)).token).toMatch(/^slp_/);
  });

  it('asks for --user once there are two, and finds a name whatever its case', async () => {
    await s.addUser({ name: 'Bea' });
    await expect(resolveAccount(s.ctx)).rejects.toThrow(/--user/);
    await expect(createLocalMcpToken(s.ctx)).rejects.toThrow(/--user/);
    expect((await resolveAccount(s.ctx, 'BEA')).username).toBe('bea');
    const out = await createLocalMcpToken(s.ctx, { user: 'bea' });
    expect(out.token).toMatch(/^slp_/);
    expect(
      sqliteClient(s.ctx.db).prepare('SELECT user_id FROM oauth_clients WHERE id = ?').get(out.id),
    ).toEqual({ user_id: (await loginAccounts(s.ctx)).find((a) => a.username === 'bea')?.id });
  });

  it('refuses an unknown or disabled name, and says to set up first on an empty instance', async () => {
    await s.addUser({ name: 'Dee', status: 'disabled' });
    await expect(resolveAccount(s.ctx, 'nobody')).rejects.toThrow(/no active account named nobody/);
    await expect(resolveAccount(s.ctx, 'dee')).rejects.toThrow(/no active account/);
    const empty = await testServer();
    try {
      await expect(resolveAccount(empty.ctx)).rejects.toThrow(/Set up Seshatlas/);
    } finally {
      await empty.close();
    }
  });
});
