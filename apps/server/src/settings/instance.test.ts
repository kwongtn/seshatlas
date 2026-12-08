// The instance settings (MU.1, ADR-0116): the admin routes, and the shim that keeps `backup_*` in the per-person settings document.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type BackupStatus,
  type InstanceSettings,
  PROBLEM_CONTENT_TYPE,
  Problem,
  type Settings,
} from '@seshatlas/core';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { instanceSettings, settings, users } from '../db/schema.js';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
let member: TestClient & { readonly userId: string };
beforeEach(async () => {
  s = await testServer();
  await s.client.setup('Ada');
  member = await s.addUser({ name: 'Bea' });
});
afterEach(() => s.close());

const code = async (res: Response) => {
  expect(res.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
  return Problem.parse(await res.json()).code;
};
const getInstance = (c: TestClient = s.client) =>
  c.ok<InstanceSettings>(c.get('/api/instance-settings'));
/** The document as the web reads it, ready to be saved back (the read-only fields dropped). */
async function doc(c: TestClient) {
  const {
    ics_feed_url: _f,
    providers: _p,
    updated_at: _u,
    ...rest
  } = await c.ok<Settings>(c.get('/api/settings'));
  return rest as Record<string, unknown>;
}

describe('GET and PUT /api/instance-settings', () => {
  it('are for an admin: anonymous gets 401, a member gets 403 ADMIN_ONLY', async () => {
    const anon = s.newClient();
    await anon.get('/api/session');
    expect((await anon.get('/api/instance-settings')).status).toBe(401);
    expect(await code(await member.get('/api/instance-settings'))).toBe('ADMIN_ONLY');
    expect(await code(await member.put('/api/instance-settings', { backup_keep: 2 }))).toBe(
      'ADMIN_ONLY',
    );
    expect((await getInstance()).backup_keep).toBe(7);
  });

  it('start from what the first account chose at setup', async () => {
    expect(await getInstance()).toMatchObject({
      backup_enabled: true,
      backup_time: '03:30',
      backup_keep: 7,
      default_tz: 'Asia/Kuala_Lumpur',
      default_locale: 'en',
      default_quota_bytes: null,
      mcp_available: null,
    });
  });

  it('change only the fields the body names, and null clears the two that can be unset', async () => {
    const c = s.client;
    const first = await c.ok<InstanceSettings>(
      c.put('/api/instance-settings', {
        backup_keep: 3,
        default_tz: 'Europe/Paris',
        default_locale: 'zh-TW',
        default_quota_bytes: 1_000_000,
        mcp_available: true,
      }),
    );
    expect(first).toMatchObject({
      backup_enabled: true,
      backup_time: '03:30',
      backup_keep: 3,
      default_tz: 'Europe/Paris',
      default_locale: 'zh-TW',
      default_quota_bytes: 1_000_000,
      mcp_available: true,
    });
    const second = await c.ok<InstanceSettings>(
      c.put('/api/instance-settings', {
        backup_time: '01:15',
        default_quota_bytes: null,
        mcp_available: null,
      }),
    );
    expect(second).toMatchObject({
      backup_time: '01:15',
      backup_keep: 3,
      default_quota_bytes: null,
      mcp_available: null,
    });
    expect(await getInstance()).toEqual(second);
  });

  it('refuse what is not a time, a count, a zone, a language or a known field', async () => {
    for (const body of [
      { backup_time: '25:00' },
      { backup_keep: 0 },
      { backup_keep: 61 },
      { default_tz: 'Mars/Olympus' },
      { default_locale: 'fr' },
      { default_quota_bytes: 0 },
      { mcp_available: 'yes' },
      { role: 'admin' },
    ]) {
      const res = await s.client.put('/api/instance-settings', body);
      expect(res.status, JSON.stringify(body)).toBe(422);
    }
    expect((await getInstance()).backup_keep).toBe(7);
  });

  it('need the CSRF header on a write', async () => {
    const res = await s.client.put('/api/instance-settings', { backup_keep: 2 }, { noCsrf: true });
    expect(await code(res)).toBe('CSRF_FAILED');
  });

  it('answer from the defaults when the row does not exist yet', async () => {
    await s.ctx.db.exec(s.ctx.db.delete(instanceSettings));
    expect(await getInstance()).toMatchObject({ backup_keep: 7, default_tz: 'Asia/Kuala_Lumpur' });
    await s.client.ok(s.client.put('/api/instance-settings', { backup_keep: 4 }));
    expect(await s.ctx.db.rows(s.ctx.db.select().from(instanceSettings))).toHaveLength(1);
    expect((await getInstance()).backup_keep).toBe(4);
  });
});

describe('the backup fields of GET and PUT /api/settings (the shim that leaves the web alone)', () => {
  it('show the instance values to everybody', async () => {
    await s.client.ok(
      s.client.put('/api/instance-settings', { backup_keep: 3, backup_enabled: false }),
    );
    for (const c of [s.client, member]) {
      expect(await c.ok<Settings>(c.get('/api/settings'))).toMatchObject({
        backup_keep: 3,
        backup_enabled: false,
        backup_time: '03:30',
      });
    }
  });

  it('are written to the instance by an admin, and the answer shows them', async () => {
    const d = await doc(s.client);
    const saved = await s.client.ok<Settings>(
      s.client.put('/api/settings', {
        ...d,
        backup_keep: 4,
        backup_time: '05:00',
        backup_enabled: false,
      }),
    );
    expect(saved).toMatchObject({ backup_keep: 4, backup_time: '05:00', backup_enabled: false });
    expect(await getInstance()).toMatchObject({
      backup_keep: 4,
      backup_time: '05:00',
      backup_enabled: false,
    });
    const st = await s.client.ok<BackupStatus>(s.client.get('/api/backups'));
    expect(st).toMatchObject({ keep: 4, time: '05:00', enabled: false });
  });

  it('refuse a member who changes one, and change nothing at all', async () => {
    const d = await doc(member);
    const res = await member.put('/api/settings', { ...d, name: 'Bea renamed', backup_keep: 2 });
    expect(await code(res)).toBe('ADMIN_ONLY');
    expect((await getInstance()).backup_keep).toBe(7);
    expect((await doc(member)).name).toBe('Bea');
  });

  it('ignore a member value that equals the instance value, and let the rest of the document save', async () => {
    const d = await doc(member);
    const saved = await member.ok<Settings>(
      member.put('/api/settings', {
        ...d,
        name: 'Bea renamed',
        backup_keep: 7,
        backup_time: '03:30',
        backup_enabled: true,
      }),
    );
    expect(saved.name).toBe('Bea renamed');
    expect(await getInstance()).toMatchObject({ backup_keep: 7 });
  });

  it('leave a field the body omits alone, whatever its stored default, for a member and for an admin', async () => {
    await s.client.ok(
      s.client.put('/api/instance-settings', {
        backup_keep: 3,
        backup_time: '06:00',
        backup_enabled: false,
      }),
    );
    for (const c of [member, s.client]) {
      const { backup_keep: _k, backup_time: _t, backup_enabled: _e, ...rest } = await doc(c);
      await c.ok(c.put('/api/settings', { ...rest, name: 'Same name' }));
    }
    expect(await getInstance()).toMatchObject({
      backup_keep: 3,
      backup_time: '06:00',
      backup_enabled: false,
    });
  });

  it('are not taken from a stored copy that has gone stale', async () => {
    // the person document still says 7 from setup; the instance moved on, and the admin saves another field
    await s.client.ok(s.client.put('/api/instance-settings', { backup_keep: 3 }));
    const stored = await s.ctx.db.row(s.ctx.db.select().from(settings));
    expect(stored?.data.backup_keep).not.toBe(3);
    const { backup_keep: _k, ...rest } = await doc(s.client);
    await s.client.ok(s.client.put('/api/settings', { ...rest, show_streaks: true }));
    expect((await getInstance()).backup_keep).toBe(3);
  });
});

describe('the zone of a one-person instance follows the person', () => {
  it('moves the instance default when the only account changes its zone', async () => {
    const solo = await testServer();
    try {
      await solo.client.setup('Ada');
      const d = await doc(solo.client);
      await solo.client.ok(solo.client.put('/api/settings', { ...d, tz: 'Europe/Paris' }));
      expect(await getInstance(solo.client)).toMatchObject({ default_tz: 'Europe/Paris' });
      expect(await solo.client.ok<BackupStatus>(solo.client.get('/api/backups'))).toMatchObject({
        tz: 'Europe/Paris',
      });
    } finally {
      await solo.close();
    }
  });

  it('leaves the instance default alone once there are two accounts', async () => {
    const d = await doc(s.client);
    await s.client.ok(s.client.put('/api/settings', { ...d, tz: 'Europe/Paris' }));
    expect((await getInstance()).default_tz).toBe('Asia/Kuala_Lumpur');
  });
});

describe('the mirror carries the instance values', () => {
  const out: string[] = [];
  afterAll(() => Promise.all(out.map((d) => rm(d, { recursive: true, force: true }))));

  it('writes them to settings.yaml, and an import writes them to the instance', async () => {
    const solo = await testServer();
    const target = await testServer();
    try {
      await solo.client.setup('Ada');
      await solo.client.ok(
        solo.client.put('/api/instance-settings', {
          backup_keep: 3,
          backup_time: '04:20',
          backup_enabled: false,
        }),
      );
      const dir = await mkdtemp(join(tmpdir(), 'seshatlas-instance-'));
      out.push(dir);
      await exportMirror(solo.ctx, dir);
      const yaml = await readFile(join(dir, 'settings.yaml'), 'utf8');
      expect(yaml).toMatch(/backup_keep: 3/);
      expect(yaml).toMatch(/backup_time: "?04:20"?/);
      expect(yaml).toMatch(/backup_enabled: false/);
      await importMirror(target.ctx, dir);
      expect(await target.ctx.db.row(target.ctx.db.select().from(instanceSettings))).toMatchObject({
        backup_keep: 3,
        backup_time: '04:20',
        backup_enabled: false,
        default_tz: 'Asia/Kuala_Lumpur',
      });
      expect(
        (await target.ctx.db.row(target.ctx.db.select().from(users)))?.passphrase_hash,
      ).toBeNull(); // setup still claims it
    } finally {
      await solo.close();
      await target.close();
    }
  });
});
