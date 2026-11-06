// `oauth_possible` (M4.1 web): the Connected apps switch warns before MCP is turned on when hosted connectors
// could not reach the server, so it cannot depend on the switch itself (`oauth_enabled` is false while off).
import type { McpStatus } from '@seshatlas/core';
import { afterAll, describe, expect, it } from 'vitest';
import { PASSPHRASE, type TestServer, testServer } from '../test/harness.js';

const SETUP_CODE = 'test-setup-code-0001';
const servers: TestServer[] = [];
afterAll(() => Promise.all(servers.map((s) => s.close())));

/** A set-up server whose public address is `pub`; the owner's requests come from that origin, as a browser's do. */
async function owned(pub: string) {
  const s = await testServer({
    SESHATLAS_MCP_ENABLED: '',
    SESHATLAS_PUBLIC_URL: pub,
    SESHATLAS_SETUP_TOKEN: SETUP_CODE,
  });
  servers.push(s);
  const origin = new URL(pub).origin;
  const send = (method: string, path: string, json?: unknown) =>
    s.client.request(method, path, {
      headers: { origin },
      ...(json === undefined ? {} : { json }),
    });
  await send('GET', '/api/session');
  const made = await send('POST', '/api/setup', {
    name: 'Ada',
    passphrase: PASSPHRASE,
    tz: 'Asia/Kuala_Lumpur',
    ui_locale: 'en',
    setup_code: SETUP_CODE,
  });
  expect(made.status).toBe(201);
  return {
    status: async () => (await (await send('GET', '/api/mcp/status')).json()) as McpStatus,
    turnOn: async () =>
      expect((await send('PUT', '/api/mcp/enabled', { enabled: true })).status).toBe(200),
  };
}

describe('oauth_possible', () => {
  it('says hosted connectors could connect once MCP is on, while it is still off, when an https address is set', async () => {
    const owner = await owned('https://journal.example.com');
    expect(await owner.status()).toMatchObject({
      enabled: false,
      oauth_enabled: false,
      oauth_disabled_reason: 'mcp_disabled',
      oauth_possible: true,
    });
    await owner.turnOn();
    expect(await owner.status()).toMatchObject({
      enabled: true,
      oauth_enabled: true,
      oauth_possible: true,
    });
  });

  it('says they could not when the public address is plain http on a real host, on or off', async () => {
    const owner = await owned('http://journal.example.com');
    expect(await owner.status()).toMatchObject({ enabled: false, oauth_possible: false });
    await owner.turnOn();
    expect(await owner.status()).toMatchObject({
      enabled: true,
      oauth_enabled: false,
      oauth_possible: false,
    });
  });
});
