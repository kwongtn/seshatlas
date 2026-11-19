// MU.6b (T17): what the logger holds after the whole life of an account. A debug-level capture runs through setup, invitation, accept,
// logins (right, wrong, unknown name), a passphrase change, a reset link and its use, a download, the mirror job, disabling and
// deleting. No username, display name, token, passphrase, cookie, CSRF token or word a person wrote may appear; the account ID may.
import type { InviteCreated, PeopleList, ResetLink } from '@seshatlas/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createLogger, REDACT_PATHS } from '../log.js';
import { PASSPHRASE, type TestServer, testServer, threeCard } from '../test/harness.js';

const servers: TestServer[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) await s.close();
});

const JOINER = 'zq.joiner-7';
const JOINER_NAME = 'Zq Joinername Xylo';
const ADMIN_NAME = 'Zq Adminname Quill';
const JOINER_PASS = 'zq joiner keeps a long passphrase';
const NEW_PASS = 'zq a brand new long passphrase';
const UNKNOWN = 'zq.nobody-at-all';
const WORDS = 'Zqwords questionable canary';

describe('the log after the life of an account', () => {
  it('holds the account id and nothing a person typed or was given', async () => {
    const lines: string[] = [];
    const log = createLogger('debug', { write: (m: string) => void lines.push(m) });
    const s = await testServer({ SESHATLAS_MAX_USERS: '5' }, { log });
    servers.push(s);
    await s.client.setup(ADMIN_NAME);
    await s.client.ok(s.client.post('/api/readings', threeCard({ question: WORDS })), 201);

    const inv = await s.client.ok<InviteCreated>(
      s.client.post('/api/people/invites', { role: 'member' }),
      201,
    );
    const invite = inv.link.slice(inv.link.indexOf('#invite=') + '#invite='.length);
    const c = s.newClient();
    await c.get('/api/session');
    const joined = await c.post('/api/invites/accept', {
      token: invite,
      username: JOINER,
      display_name: JOINER_NAME,
      passphrase: JOINER_PASS,
    });
    expect(joined.status).toBe(201);
    // logins: a good one, a wrong passphrase, an unknown username, the admin by name
    const other = s.newClient();
    expect((await other.login(JOINER_PASS, JOINER)).status).toBe(200);
    expect((await s.newClient().login('not the passphrase', JOINER)).status).toBe(401);
    expect((await s.newClient().login(JOINER_PASS, UNKNOWN)).status).toBe(401);
    expect((await s.newClient().login(PASSPHRASE, 'zq-adminname-quill')).status).toBe(200);
    await c.ok(
      c.post('/api/session/passphrase', { current: JOINER_PASS, passphrase: NEW_PASS }),
      200,
    );
    const list = await s.client.ok<PeopleList>(s.client.get('/api/people'));
    const joiner = list.items.find((p) => p.username === JOINER);
    expect(joiner).toBeTruthy();
    const reset = await s.client.ok<ResetLink>(
      s.client.post(`/api/people/${joiner?.id}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    const r = s.newClient();
    await r.get('/api/session');
    await r.post('/api/reset/accept', { token: reset.token, passphrase: 'zq reset made this one' });
    expect((await s.client.get('/api/me/export')).status).toBe(200);
    expect((await s.client.post('/api/mirror/export', {})).status).toBeLessThan(300);
    await s.client.ok(s.client.patch(`/api/people/${joiner?.id}`, { status: 'disabled' }));
    await s.client.ok(
      s.client.request('DELETE', `/api/people/${joiner?.id}`, {
        json: { passphrase: PASSPHRASE, confirm: JOINER },
      }),
    );

    expect(lines.length).toBeGreaterThan(15); // the capture works and saw the whole path
    const logged = lines.join('\n');
    expect(logged).toContain(joiner?.id); // ids are what a log may carry
    const secrets = [
      JOINER,
      'zq-adminname-quill',
      JOINER_NAME,
      ADMIN_NAME,
      UNKNOWN,
      invite,
      reset.token,
      PASSPHRASE,
      JOINER_PASS,
      NEW_PASS,
      'zq reset made this one',
      'not the passphrase',
      WORDS,
      s.client.csrf ?? '',
      ...[...s.client.cookies.values()],
    ].filter(Boolean);
    for (const secret of secrets)
      expect(logged.includes(secret), `the log holds "${secret.slice(0, 12)}..."`).toBe(false);
    expect(logged.toLowerCase()).not.toContain('zq');
  });
});

describe('the redaction list covers the new secrets even when someone logs an object by mistake', () => {
  it('lists the invite, the reset token, the username and the display name', () => {
    for (const p of ['*.invite', '*.reset_token', '*.username', '*.display_name', '*.passphrase'])
      expect(REDACT_PATHS).toContain(p);
  });

  it('censors them one level down', () => {
    const lines: string[] = [];
    const log = createLogger('info', { write: (m: string) => void lines.push(m) });
    log.info(
      {
        req: {
          invite: 'INVITE-TOKEN-1',
          reset_token: 'RESET-TOKEN-2',
          username: 'some.username',
          display_name: 'Some Display',
          passphrase: 'a passphrase',
          current: 'the current passphrase',
        },
        user: 'an-id',
      },
      'x',
    );
    const out = lines.join('');
    for (const v of [
      'INVITE-TOKEN-1',
      'RESET-TOKEN-2',
      'some.username',
      'Some Display',
      'a passphrase',
      'the current passphrase',
    ])
      expect(out).not.toContain(v);
    expect(out).toContain('an-id');
  });
});
