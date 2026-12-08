// Setup code (ADR-0014): a fresh instance reachable from anywhere but loopback can only be claimed
// with the one-time code printed at boot (or the operator's SESHATLAS_SETUP_TOKEN).
import { Problem } from '@seshatlas/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createLogger } from '../log.js';
import { PASSPHRASE, type TestServer, testServer } from '../test/harness.js';
import { prepareSetup } from './setup.js';

const body = { name: 'Ada', passphrase: PASSPHRASE, tz: 'UTC' };
let s: TestServer | undefined;
afterEach(async () => {
  await s?.close();
  s = undefined;
});

async function code(res: Response) {
  return { status: res.status, code: Problem.parse(await res.json()).code };
}

describe('setup code', () => {
  it('is required behind an https public URL, throttled, and dies after use', async () => {
    s = await testServer({ SESHATLAS_PUBLIC_URL: 'https://journal.example' });
    const c = s.client;
    const origin = { origin: 'https://journal.example' };
    const info = await c.ok<{ state: string; setup_code_required: boolean }>(
      c.get('/api/session', { headers: origin }),
    );
    expect(info).toMatchObject({ state: 'needs_setup', setup_code_required: true });
    const real = s.ctx.setupCode;
    expect(real).toMatch(/^[0-9a-f]{4}(-[0-9a-f]{4}){4}$/);

    expect(await code(await c.post('/api/setup', body, { headers: origin }))).toEqual({
      status: 401,
      code: 'SETUP_CODE_INVALID',
    });
    for (let i = 0; i < 2; i++)
      expect(
        (await c.post('/api/setup', { ...body, setup_code: 'nope' }, { headers: origin })).status,
      ).toBe(401);
    // Throttled like login: even the right code waits.
    const limited = await c.post('/api/setup', { ...body, setup_code: real }, { headers: origin });
    expect(await code(limited)).toEqual({ status: 429, code: 'RATE_LIMITED' });
    s.advance(60_000);

    const ok = await c.post(
      '/api/setup',
      { ...body, setup_code: ` ${real} ` },
      { headers: origin },
    );
    expect(ok.status).toBe(201);
    expect(s.ctx.setupCode).toBeNull();
    // Logged out and back: the state no longer mentions a code.
    await c.post('/api/logout', undefined, { headers: origin });
    const after = await c.ok<Record<string, unknown>>(c.get('/api/session', { headers: origin }));
    expect(after.state).toBe('logged_out');
    expect(after).not.toHaveProperty('setup_code_required');
  });

  it('is required in production mode, and the code is printed once at boot', async () => {
    const lines: string[] = [];
    s = await testServer({ SESHATLAS_ENV: 'production', SESHATLAS_SESSION_SECRET: 'x'.repeat(32) });
    s.ctx.log = createLogger('info', { write: (l: string) => lines.push(l) });
    s.ctx.setupCode = null; // the harness already booted once, silently
    await prepareSetup(s.ctx);
    const printed = s.ctx.setupCode ?? '';
    expect(lines.join('')).toContain(printed);
    const info = await s.client.ok<{ setup_code_required: boolean }>(s.client.get('/api/session'));
    expect(info.setup_code_required).toBe(true);
    expect((await s.client.post('/api/setup', body)).status).toBe(401);
    expect((await s.client.post('/api/setup', { ...body, setup_code: printed })).status).toBe(201);
    // Once a user exists, boot neither generates nor prints a code.
    lines.length = 0;
    await prepareSetup(s.ctx);
    expect(s.ctx.setupCode).toBeNull();
    expect(lines.join('')).toBe('');
  });

  it('is not required for local development on localhost', async () => {
    s = await testServer();
    const info = await s.client.ok<{ setup_code_required: boolean }>(s.client.get('/api/session'));
    expect(info.setup_code_required).toBe(false);
    await s.client.setup();
  });

  it('is required in development when the Host is not loopback (DNS rebinding) or a proxy is in front', async () => {
    s = await testServer();
    const c = s.client;
    const evil = { origin: 'http://attacker.example' };
    const info = await c.ok<{ setup_code_required: boolean }>(
      c.get('http://attacker.example/api/session', { headers: evil }),
    );
    expect(info.setup_code_required).toBe(true);
    expect(
      await code(await c.post('http://attacker.example/api/setup', body, { headers: evil })),
    ).toEqual({ status: 401, code: 'SETUP_CODE_INVALID' });
    expect(
      (await c.post('/api/setup', body, { headers: { 'x-forwarded-for': '203.0.113.9' } })).status,
    ).toBe(401);
    expect((await c.post('/api/setup', body)).status).toBe(201);
  });

  it('uses the operator token from SESHATLAS_SETUP_TOKEN, even on localhost', async () => {
    const token = 'operator-chosen-setup-token';
    s = await testServer({ SESHATLAS_SETUP_TOKEN: token });
    expect(s.ctx.setupCode).toBe(token);
    const info = await s.client.ok<{ setup_code_required: boolean }>(s.client.get('/api/session'));
    expect(info.setup_code_required).toBe(true);
    expect(
      (await s.client.post('/api/setup', { ...body, setup_code: 'x'.repeat(26) })).status,
    ).toBe(401);
    expect((await s.client.post('/api/setup', { ...body, setup_code: token })).status).toBe(201);
  });

  it('refuses a short operator token at boot', async () => {
    await expect(testServer({ SESHATLAS_SETUP_TOKEN: 'short' })).rejects.toThrow(
      /SESHATLAS_SETUP_TOKEN/,
    );
  });
});
