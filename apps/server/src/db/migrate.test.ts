// Upgrading an M2 database (SPEC §14.2): migration 0003 rebuilds readings_fts with the `entities`
// column; existing rows must keep their text and stay searchable.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterAll, describe, expect, it } from 'vitest';
import { migrationsDir } from './open.js';

const dir = mkdtempSync(join(tmpdir(), 'seshatlas-migrate-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('migrations', () => {
  it('keeps M2 search rows when readings_fts gains the entities column', () => {
    const all = migrationsDir();
    const m2 = join(dir, 'm2');
    cpSync(all, m2, { recursive: true });
    const journal = JSON.parse(readFileSync(join(m2, 'meta/_journal.json'), 'utf8'));
    journal.entries = journal.entries.slice(0, 2); // 0000_init, 0001_fts
    writeFileSync(join(m2, 'meta/_journal.json'), JSON.stringify(journal));
    const client = new Database(join(dir, 'db.sqlite'));
    const db = drizzle({ client });
    migrate(db, { migrationsFolder: m2 });
    client
      .prepare(
        `INSERT INTO readings_fts(rowid, question, context_notes, tags, cards, interpretations)
         VALUES (7, 'lighthouse beta 灯塔', 'notes', 'work', 'The Moon', 'body')`,
      )
      .run();
    migrate(db, { migrationsFolder: all });
    expect(
      client
        .prepare(`SELECT rowid, question, entities FROM readings_fts WHERE readings_fts MATCH ?`)
        .all('"lighthouse"'),
    ).toEqual([{ rowid: 7, question: 'lighthouse beta 灯塔', entities: '' }]);
    expect(
      client
        .prepare(`SELECT count(*) AS n FROM sqlite_master WHERE name = 'readings_fts_m3'`)
        .get(),
    ).toEqual({ n: 0 });
    client.close();
  });

  it('upgrades an M4 database to the permission model: apps keep their scopes, which count as asked for', () => {
    const all = migrationsDir();
    const m4 = join(dir, 'm4');
    cpSync(all, m4, { recursive: true });
    const journal = JSON.parse(readFileSync(join(m4, 'meta/_journal.json'), 'utf8'));
    journal.entries = journal.entries.slice(0, 6); // up to 0005_mcp_oauth
    writeFileSync(join(m4, 'meta/_journal.json'), JSON.stringify(journal));
    const client = new Database(join(dir, 'm4.sqlite'));
    const db = drizzle({ client });
    migrate(db, { migrationsFolder: m4 });
    const insert = client.prepare(
      `INSERT INTO oauth_clients (id, user_id, kind, status, name, redirect_uris, auth_method, scopes,
         redaction_profile, can_see_clients, rate_limit_per_min, created_at, created_ms)
       VALUES (?, NULL, 'oauth', ?, 'App', '[]', 'none', ?, 'pseudonymize', 0, 60, 'now', 1)`,
    );
    insert.run('mcp_old', 'pending', '["packs:read","stats:read"]');
    client
      .prepare("INSERT INTO users (id, created_at, updated_at) VALUES ('u1', 'now', 'now')")
      .run();
    client
      .prepare("INSERT INTO settings (user_id, data, updated_at) VALUES ('u1', '{}', 'now')")
      .run();
    client
      .prepare(
        `INSERT INTO oauth_requests (id, client_id, redirect_uri, scopes, code_challenge, resource,
           created_ms, expires_ms, status) VALUES ('req_old', 'mcp_old', 'http://x', '["packs:read"]', 'c', 'r', 1, 2, 'open')`,
      )
      .run();
    migrate(db, { migrationsFolder: all });
    expect(client.prepare('SELECT requested_scopes FROM oauth_clients').get()).toEqual({
      requested_scopes: '["packs:read","stats:read"]',
    });
    // An existing owner keeps MCP off until they switch it on (decision 11).
    expect(client.prepare('SELECT mcp_enabled FROM settings').get()).toEqual({ mcp_enabled: 0 });
    expect(client.prepare('SELECT scope_defaulted FROM oauth_requests').get()).toEqual({
      scope_defaulted: 0,
    });
    for (const table of ['permission_requests', 'client_scope_usage'])
      expect(client.prepare(`SELECT count(*) AS n FROM ${table}`).get()).toEqual({ n: 0 });
    // A new client without the column still gets an empty list.
    client
      .prepare(
        `INSERT INTO oauth_clients (id, kind, status, name, redirect_uris, auth_method, scopes,
           redaction_profile, can_see_clients, rate_limit_per_min, created_at, created_ms)
         VALUES ('mcp_new', 'oauth', 'pending', 'N', '[]', 'none', '[]', 'pseudonymize', 0, 60, 'now', 2)`,
      )
      .run();
    expect(
      client.prepare("SELECT requested_scopes FROM oauth_clients WHERE id = 'mcp_new'").get(),
    ).toEqual({ requested_scopes: '[]' });
    client.close();
  });
});
