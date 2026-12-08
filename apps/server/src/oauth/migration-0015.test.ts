// sqlite-only: raw SQLite handle (sqliteClient)
// Migration 0015 (MU.4): `oauth_requests.user_id`, and the one-time carry-over of the MCP switch to the instance level, so a
// one-person instance that had MCP on keeps it on (acceptance 4 of the MU contract). Plus the seed of a database that has no
// instance row yet (`bootAccounts`, a pre-0014 upgrade).
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterAll, describe, expect, it } from 'vitest';
import { bootAccounts } from '../auth/accounts.js';
import { migrationsDir } from '../db/open.js';
import { storedInstanceMcp } from '../settings/mcp.js';
import { testServer } from '../test/harness.js';
import { sqliteClient } from '../db/sqlite.js';

const dir = mkdtempSync(join(tmpdir(), 'seshatlas-m15-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** A database exactly as 0014 left it: the accounts given (each with its MCP switch) and an instance row when asked. */
function at0014(
  name: string,
  accounts: [string, boolean][],
  instanceRow: boolean | 'switched off',
) {
  const all = migrationsDir();
  const folder = join(dir, `${name}-m14`);
  cpSync(all, folder, { recursive: true });
  const journal = JSON.parse(readFileSync(join(folder, 'meta/_journal.json'), 'utf8'));
  journal.entries = journal.entries.slice(0, 15); // up to 0014_mu_accounts
  writeFileSync(join(folder, 'meta/_journal.json'), JSON.stringify(journal));
  const client = new Database(join(dir, `${name}.sqlite`));
  const db = drizzle({ client });
  migrate(db, { migrationsFolder: folder });
  for (const [id, mcp] of accounts) {
    client
      .prepare(`INSERT INTO users (id, created_at, updated_at) VALUES (?, 'now', 'now')`)
      .run(id);
    client
      .prepare(
        `INSERT INTO settings (user_id, data, mcp_enabled, updated_at) VALUES (?, '{}', ?, 'now')`,
      )
      .run(id, mcp ? 1 : 0);
  }
  if (instanceRow)
    client
      .prepare(
        `INSERT INTO instance_settings (id, default_tz, mcp_available, updated_at) VALUES ('instance', 'UTC', ?, 'now')`,
      )
      .run(instanceRow === 'switched off' ? 0 : null);
  migrate(db, { migrationsFolder: all });
  return client;
}
const available = (c: Database.Database) =>
  (c.prepare('SELECT mcp_available AS v FROM instance_settings').get() as { v: number | null }).v;

describe('migration 0015', () => {
  it('gives a request an owner column that is empty for the rows that exist, and lets the previous build insert without it', () => {
    const c = at0014('col', [['u1', false]], true);
    c.prepare(
      `INSERT INTO oauth_clients (id, kind, status, name, redirect_uris, auth_method, scopes, redaction_profile, can_see_clients, rate_limit_per_min, created_at, created_ms)
       VALUES ('mcp_x', 'oauth', 'pending', 'N', '[]', 'none', '[]', 'pseudonymize', 0, 60, 'now', 2)`,
    ).run();
    c.prepare(
      `INSERT INTO oauth_requests (id, client_id, redirect_uri, scopes, code_challenge, resource, created_ms, expires_ms, status)
       VALUES ('req_old', 'mcp_x', 'http://x', '[]', 'c', 'r', 1, 2, 'open')`,
    ).run();
    expect(c.prepare('SELECT user_id FROM oauth_requests').all()).toEqual([{ user_id: null }]);
    expect(
      c.prepare("SELECT name FROM sqlite_master WHERE name = 'oauth_requests_user'").all(),
    ).toHaveLength(1);
    c.close();
  });

  it("an instance that had MCP on in an account's settings starts with the instance level on", () => {
    const on = at0014('on', [['u1', true]], true);
    expect(available(on)).toBe(1);
    on.close();
    const off = at0014('off', [['u1', false]], true);
    expect(available(off)).toBeNull();
    off.close();
  });

  it('leaves an instance level the administrator already decided alone', () => {
    const c = at0014('decided', [['u1', true]], 'switched off');
    expect(available(c)).toBe(0);
    c.close();
  });
});

describe('the instance row of an upgrade', () => {
  it("is seeded from the first account's switch when it does not exist yet, and never again", async () => {
    const srv = await testServer({ SESHATLAS_MCP_ENABLED: '' });
    try {
      await srv.client.setup();
      const db = sqliteClient(srv.ctx.db);
      db.prepare('DELETE FROM instance_settings').run();
      db.prepare('UPDATE settings SET mcp_enabled = 1').run();
      await bootAccounts(srv.ctx);
      expect(await storedInstanceMcp(srv.ctx)).toBe(true);
      // the administrator turns the instance off; a restart does not turn it back on
      await srv.client.ok(srv.client.put('/api/mcp/enabled', { enabled: false }));
      await bootAccounts(srv.ctx);
      expect(await storedInstanceMcp(srv.ctx)).toBe(false);
    } finally {
      await srv.close();
    }
  });
});
