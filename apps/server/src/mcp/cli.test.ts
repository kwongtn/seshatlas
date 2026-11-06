import { DEFAULT_CLIENT_SCOPES } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { testServer } from '../test/harness.js';
import { createLocalMcpToken } from './cli.js';
import { callTool } from './testing.js';

describe('seshatctl mcp token', () => {
  it('creates a working, revocable token that is stored hashed', async () => {
    const srv = await testServer();
    expect(() => createLocalMcpToken(srv.ctx)).toThrow(/Set up/); // nobody to own it yet
    await srv.client.setup();
    const { token, id } = createLocalMcpToken(srv.ctx, { name: 'CLI token', days: 30 });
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
    const stored = JSON.stringify(srv.ctx.db.$client.prepare('SELECT * FROM oauth_tokens').all());
    expect(stored).not.toContain(token);
    await srv.client.ok(srv.client.post(`/api/connected-apps/${id}/revoke`));
    expect((await callTool(srv.app, token, 'get_policy')).status).toBe(401);
    expect(() => createLocalMcpToken(srv.ctx, { days: 0 })).toThrow(/--days/);
    await srv.close();
  });

  it('grants exactly the scopes the owner names, and refuses a typo instead of dropping it', async () => {
    const srv = await testServer();
    await srv.client.setup();
    const { id } = createLocalMcpToken(srv.ctx, { scopes: 'readings:read, stats:read' });
    const apps = await srv.client.ok<{ id: string; scopes: string[] }[]>(
      srv.client.get('/api/connected-apps'),
    );
    expect(apps.find((a) => a.id === id)?.scopes).toEqual(['readings:read', 'stats:read']);
    expect(() => createLocalMcpToken(srv.ctx, { scopes: 'readings:raed' })).toThrow(
      /unknown scope readings:raed/,
    );
    expect(() => createLocalMcpToken(srv.ctx, { scopes: ' ' })).toThrow(/at least one scope/);
    await srv.close();
  });
});
