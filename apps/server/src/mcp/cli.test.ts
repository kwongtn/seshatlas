// sqlite-only: raw SQLite handle (sqliteClient)
import { DEFAULT_CLIENT_SCOPES } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { testServer } from '../test/harness.js';
import { createLocalMcpToken } from './cli.js';
import { callTool } from './testing.js';

describe('seshatctl mcp token', () => {
  it('creates a working, revocable token that is stored hashed', async () => {
    const srv = await testServer();
    await expect(createLocalMcpToken(srv.ctx)).rejects.toThrow(/Set up/); // nobody to own it yet
    await srv.client.setup();
    // The test clock starts on 2026-10-31 and the HTTP layer checks the token against the real clock: 30 days ran out on 2026-11-30
    // ("Token has expired"). 365 is the most the command allows; it lasts until 2027-10-31.
    const { token, id } = await createLocalMcpToken(srv.ctx, { name: 'CLI token', days: 365 });
    expect(token).toMatch(/^slp_[A-Za-z0-9_-]{43}$/);
    const ok = await callTool(srv.app, token, 'get_policy');
    expect(ok.status).toBe(200);
    expect(ok.isError).toBe(false);
    const apps = await srv.client.ok<
      { id: string; name: string; kind: string; scopes: string[] }[]
    >(srv.client.get('/api/connected-apps'));
    expect(apps.find((a) => a.id === id)).toMatchObject({
      name: 'CLI token',
      kind: 'local',
      scopes: [...DEFAULT_CLIENT_SCOPES], // the minimal default, not every scope
    });
    const stored = JSON.stringify(
      sqliteClient(srv.ctx.db).prepare('SELECT * FROM oauth_tokens').all(),
    );
    expect(stored).not.toContain(token);
    await srv.client.ok(srv.client.post(`/api/connected-apps/${id}/revoke`));
    expect((await callTool(srv.app, token, 'get_policy')).status).toBe(401);
    await expect(createLocalMcpToken(srv.ctx, { days: 0 })).rejects.toThrow(/--days/);
    await srv.close();
  });

  it('grants exactly the scopes the owner names, and refuses a typo instead of dropping it', async () => {
    const srv = await testServer();
    await srv.client.setup();
    const { id } = await createLocalMcpToken(srv.ctx, { scopes: 'readings:read, stats:read' });
    const apps = await srv.client.ok<{ id: string; scopes: string[] }[]>(
      srv.client.get('/api/connected-apps'),
    );
    expect(apps.find((a) => a.id === id)?.scopes).toEqual(['readings:read', 'stats:read']);
    await expect(createLocalMcpToken(srv.ctx, { scopes: 'readings:raed' })).rejects.toThrow(
      /unknown scope readings:raed/,
    );
    await expect(createLocalMcpToken(srv.ctx, { scopes: ' ' })).rejects.toThrow(
      /at least one scope/,
    );
    await srv.close();
  });
});
