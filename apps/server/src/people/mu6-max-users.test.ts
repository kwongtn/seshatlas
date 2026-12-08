// sqlite-only: raw SQLite handle (sqliteClient)
// MU.6b (T2): SESHATLAS_MAX_USERS is the ceiling for EVERY way an account can come to exist or come back: an invitation (made, accepted
// after the ceiling fell, accepted twice at once), enabling a disabled account (the route and `seshatctl users enable`), a reset link
// for a disabled account (it must not enable it), `seshatctl import mirror --as`, and setup once somebody has a passphrase.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { InviteCreated, PeopleList, ResetLink } from '@seshatlas/core';
import { afterEach, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { seedAccount } from '../mirror/testing.js';
import { PASSPHRASE, type TestServer, testServer } from '../test/harness.js';
import { enableAccount } from './cli.js';

const servers: TestServer[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) await s.close();
});
async function world(max: number) {
  const s = await testServer({ SESHATLAS_MAX_USERS: String(max) });
  servers.push(s);
  await s.client.setup('Ada');
  return s;
}
const active = (s: TestServer) =>
  (
    sqliteClient(s.ctx.db)
      .prepare(`SELECT COUNT(*) AS n FROM users WHERE status = 'active'`)
      .get() as {
      n: number;
    }
  ).n;
const tokenOf = (link: string) => link.slice(link.indexOf('#invite=') + '#invite='.length);
const code = async (r: Response) => ((await r.json()) as { code?: string }).code;

describe('no way past the ceiling', () => {
  it('a full instance refuses an invitation, enabling a disabled account (route and operator command), and an imported mirror', async () => {
    const s = await world(2);
    const inv = await s.client.ok<InviteCreated>(
      s.client.post('/api/people/invites', { role: 'member' }),
      201,
    );
    const bea = s.newClient();
    await bea.get('/api/session');
    expect(
      (
        await bea.post('/api/invites/accept', {
          token: tokenOf(inv.link),
          username: 'bea',
          display_name: 'Bea',
          passphrase: 'bea keeps a long passphrase',
        })
      ).status,
    ).toBe(201);
    expect(active(s)).toBe(2);
    // full: no invitation
    const full = await s.client.post('/api/people/invites', { role: 'member' });
    expect([full.status, await code(full)]).toEqual([409, 'MAX_USERS_REACHED']);
    // disable one, invite a third into the room, then try to enable the first back
    const list = await s.client.ok<PeopleList>(s.client.get('/api/people'));
    const beaId = list.items.find((p) => p.username === 'bea')?.id as string;
    const reset = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${beaId}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    await s.client.ok(s.client.patch(`/api/people/${beaId}`, { status: 'disabled' }));
    const second = await s.client.ok<InviteCreated>(
      s.client.post('/api/people/invites', { role: 'member' }),
      201,
    );
    const back = await s.client.patch(`/api/people/${beaId}`, { status: 'active' });
    expect([back.status, await code(back)]).toEqual([409, 'MAX_USERS_REACHED']);
    await expect(enableAccount(s.ctx, 'bea')).rejects.toThrow(
      expect.objectContaining({ code: 'MAX_USERS_REACHED' }),
    );
    // a reset link made before the account was disabled cannot be used (it would not enable it), and none can be made now
    expect(
      (await s.client.post(`/api/people/${beaId}/reset-link`, { passphrase: PASSPHRASE })).status,
    ).toBe(422);
    const r = s.newClient();
    await r.get('/api/session');
    const res = await r.post('/api/reset/accept', {
      token: reset.token,
      passphrase: 'a new long passphrase for bea',
    });
    expect([res.status, await code(res)]).toEqual([404, 'INVITE_INVALID']);
    expect(active(s)).toBe(1);
    // the open invitation holds the room: an import has none either
    const src = await testServer();
    servers.push(src);
    await src.client.setup('Cy');
    await seedAccount(src.client, 'C', 9);
    const dir = join(src.dir, 'out');
    await mkdir(join(src.dir), { recursive: true });
    await exportMirror(src.ctx, dir);
    await expect(importMirror(s.ctx, dir, { as: 'cyd' })).rejects.toThrow(
      /SESHATLAS_MAX_USERS is 2/,
    );
    expect(active(s)).toBe(1);
    // and the invitation still works: it was the one holding the room
    const c = s.newClient();
    await c.get('/api/session');
    expect(
      (
        await c.post('/api/invites/accept', {
          token: tokenOf(second.link),
          username: 'dov',
          display_name: 'Dov',
          passphrase: 'dov keeps a long passphrase',
        })
      ).status,
    ).toBe(201);
    expect(active(s)).toBe(2);
  });

  it('two invitations accepted at the same moment after the ceiling fell never make more accounts than it allows', async () => {
    const s = await world(3);
    const tokens: string[] = [];
    for (let i = 0; i < 2; i++)
      tokens.push(
        tokenOf(
          (
            await s.client.ok<InviteCreated>(
              s.client.post('/api/people/invites', { role: 'member' }),
              201,
            )
          ).link,
        ),
      );
    (s.ctx.config as { maxUsers: number }).maxUsers = 2; // the operator lowered it and restarted
    const clients = await Promise.all(
      tokens.map(async () => {
        const c = s.newClient();
        await c.get('/api/session');
        return c;
      }),
    );
    const results = await Promise.all(
      clients.map((c, i) =>
        c.post('/api/invites/accept', {
          token: tokens[i],
          username: `person${i}`,
          display_name: `P${i}`,
          passphrase: `person ${i} keeps a long passphrase`,
        }),
      ),
    );
    expect(active(s)).toBeLessThanOrEqual(2);
    expect(results.filter((r) => r.status === 201).length).toBeLessThanOrEqual(1);
  });

  it('setup is closed once any account has a passphrase, whatever the ceiling', async () => {
    const s = await world(10);
    const anon = s.newClient();
    await anon.get('/api/session');
    const res = await anon.post('/api/setup', {
      name: 'Eve',
      passphrase: 'eve keeps a long passphrase',
      tz: 'UTC',
      ui_locale: 'en',
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(active(s)).toBe(1);
  });
});
