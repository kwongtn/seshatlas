// M11 parallel claims in settings/: since the async conversion another request can run at every await, so a settings
// document must not be written back from a copy read earlier. Each test starts the competing writes in one tick and
// expects what any serial order of them gives: both changes survive.
import type { InstanceSettings } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';
import { instanceDoc, saveInstance } from './instance.js';

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup();
});
afterEach(() => s.close());

describe('saveInstance writes only the keys it was given (A F1, H-H1-05)', () => {
  it('two admin saves of different keys in one tick keep both', async () => {
    const c = s.client;
    const put = (body: Record<string, unknown>) => c.put('/api/instance-settings', body);
    const res = await Promise.all([
      put({ default_quota_bytes: 5_000_000_000 }),
      put({ backup_keep: 3 }),
    ]);
    expect(res.map((r) => r.status)).toEqual([200, 200]);
    const doc = await c.ok<InstanceSettings>(c.get('/api/instance-settings'));
    expect(doc.default_quota_bytes).toBe(5_000_000_000);
    expect(doc.backup_keep).toBe(3);
  });

  it('"MCP off" is not undone by an unrelated save that read the document earlier', async () => {
    await saveInstance(s.ctx, { mcp_available: true });
    // What PUT /api/mcp/enabled does (the save inside its transaction) next to PUT /api/instance-settings (outside any).
    await Promise.all([
      saveInstance(s.ctx, { backup_keep: 3 }),
      s.ctx.db.tx(async () => {
        await saveInstance(s.ctx, { mcp_available: false });
      }),
    ]);
    const doc = await instanceDoc(s.ctx);
    expect(doc.mcp_available).toBe(false);
    expect(doc.backup_keep).toBe(3);
  });

  it('null still clears a key and an absent key is left alone', async () => {
    await saveInstance(s.ctx, { default_quota_bytes: 1000, mcp_available: true });
    await Promise.all([
      saveInstance(s.ctx, { default_quota_bytes: null }),
      saveInstance(s.ctx, { backup_time: '01:15' }),
    ]);
    expect(await instanceDoc(s.ctx)).toMatchObject({
      default_quota_bytes: null,
      mcp_available: true,
      backup_time: '01:15',
    });
  });
});
