// M4 paths beside the happy one: denying, a request that has ended, logging in on the way to the consent
// screen, a hostile app name, local tokens (shown once, then gone), the plain-words state of a server
// without an https address, and what "what has left the system" says about a tool call.
import type { APIRequestContext } from '@playwright/test';
import { Diary, expect, NAME, PASSPHRASE, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { authorizeUrl, CALLBACK, callTool, exchange, pkce, register, rpc } from '../harness/m4.js';

const answerCallback = (page: import('@playwright/test').Page) =>
  page.route('http://localhost:7777/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>cb</title>',
    }),
  );

test.describe('with remote OAuth on', () => {
  test.use({ oauth: true });

  test('denying sends the browser back with access_denied and gives the app nothing', async ({
    page,
    diary,
    server,
  }) => {
    const origin = server.url;
    await answerCallback(page);
    const clientId = await register(origin, 'Denied Connector');
    const { verifier, challenge } = pkce();
    await page.goto(authorizeUrl(origin, clientId, challenge));
    await expect(page.getByText('A new app is asking to connect.')).toBeVisible();
    await page.getByRole('button', { name: 'Deny' }).click();
    await page.waitForURL(/^http:\/\/localhost:7777\/callback\?/);
    const back = new URL(page.url());
    expect(back.searchParams.get('error')).toBe('access_denied');
    expect(back.searchParams.get('code')).toBeNull();
    expect(back.searchParams.get('state')).toBe('state-1');

    const token = await exchange(origin, clientId, 'not-a-code', verifier);
    expect(token.status).toBeGreaterThanOrEqual(400);
    // An app nobody has approved belongs to no account (MU.4): it is not on the list, whatever was decided on its consent page.
    await page.goto('/settings/apps');
    await expect(page.getByRole('heading', { level: 1, name: 'Connected apps' })).toBeVisible();
    await expect(page.getByRole('article', { name: 'Denied Connector' })).toHaveCount(0);
    expect(await diary.get<unknown[]>('/api/connected-apps')).toEqual([]);
    await page.goto('/settings/audit?action=oauth.denied');
    // The audit still says it, but an app that is not on the list has no name to show there (it reads "a deleted app").
    await expect(page.getByText(/^You denied a request of /)).toBeVisible();
  });

  test('a request that was already decided, or never existed, says it has ended', async ({
    page,
    diary,
    server,
  }) => {
    void diary;
    const origin = server.url;
    await answerCallback(page);
    const clientId = await register(origin, 'Once Only');
    const { challenge } = pkce();
    await page.goto(authorizeUrl(origin, clientId, challenge));
    const consent = page.url();
    expect(consent).toMatch(/\/oauth\/consent\?request=/);
    await page.getByRole('button', { name: 'Approve' }).click();
    await page.waitForURL(/^http:\/\/localhost:7777\/callback\?/);

    await page.goto(consent);
    await expect(page.getByRole('heading', { name: 'This request has ended' })).toBeVisible();
    await expect(page.getByText(/Nothing was shared/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Connected apps' })).toBeVisible();

    await page.goto('/oauth/consent?request=req_does-not-exist-0001');
    await expect(page.getByRole('heading', { name: 'This request has ended' })).toBeVisible();
    await page.goto('/oauth/consent');
    await expect(page.getByRole('heading', { name: 'This link is incomplete' })).toBeVisible();
  });

  test('a logged-out owner logs in on the way and lands on the same request', async ({
    page,
    server,
    request,
  }) => {
    const origin = server.url;
    // The owner exists, but this browser has no session: a second context did the setup.
    const owner = new Diary(request as APIRequestContext, origin);
    await owner.setup({ name: NAME });
    await owner.enableMcp(); // off until the owner switches it on (decision 11)
    await answerCallback(page);
    const clientId = await register(origin, 'Late Login');
    const { challenge } = pkce();
    await page.goto(authorizeUrl(origin, clientId, challenge));
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    const here = page.url();
    expect(here).toMatch(/\/oauth\/consent\?request=/);
    await page.getByLabel('Passphrase').fill(PASSPHRASE);
    await page.getByRole('button', { name: 'Open diary' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Connect an app' })).toBeVisible();
    expect(page.url()).toBe(here);
    await expect(page.locator('bdi.name')).toHaveText('Late Login');
    // Nothing was approved by logging in: the app is still nobody's (not on the list), and this owner's page is the one that holds
    // its request now.
    expect(await owner.get<unknown[]>('/api/connected-apps')).toEqual([]);
    expect((await owner.get<{ pending_clients: number }>('/api/mcp/status')).pending_clients).toBe(
      1,
    );
  });

  test('a hostile app name stays text, inside its own box', async ({ page, diary, server }) => {
    void diary;
    const origin = server.url;
    const popups: string[] = [];
    page.on('dialog', (d) => {
      popups.push(d.message());
      void d.dismiss();
    });
    const hostile = '<img src=x onerror="alert(1)"><script>alert(2)</script> Totally Claude';
    const clientId = await register(origin, hostile);
    await page.goto(authorizeUrl(origin, clientId, pkce().challenge));
    await expect(page.getByText('A new app is asking to connect.')).toBeVisible();
    const name = page.locator('bdi.name');
    await expect(name).toContainText('<img src=x onerror="alert(1)">');
    await expect(name.locator('img, script')).toHaveCount(0);
    expect(await page.locator('main img').count()).toBe(0);
    // Deny, so the request does not linger; the callback host is not served here.
    await page.route('http://localhost:7777/**', (route) =>
      route.fulfill({ status: 200, body: 'ok' }),
    );
    await page.getByRole('button', { name: 'Deny' }).click();
    await page.waitForURL(/^http:\/\/localhost:7777\/callback\?/);
    expect(popups).toEqual([]);
  });

  test('an authorize request for an address the app never registered gets no consent screen', async ({
    page,
    diary,
    server,
  }) => {
    void diary;
    const origin = server.url;
    await answerCallback(page);
    const clientId = await register(origin, 'Exact Match');
    // An authorize request for a redirect URI that was not registered never reaches the consent screen.
    const wrong = await fetch(
      authorizeUrl(origin, clientId, pkce().challenge, {
        redirect: 'http://localhost:9999/elsewhere',
      }),
      { redirect: 'manual' },
    );
    expect(wrong.status).toBe(400);
    expect(wrong.headers.get('location')).toBeNull();
    const ok = await fetch(authorizeUrl(origin, clientId, pkce().challenge), {
      redirect: 'manual',
    });
    expect(ok.status).toBe(302);
    expect(ok.headers.get('location')).toMatch(/^\/oauth\/consent\?request=/);
  });

  test('a local token is created in the page, shown once, works, and is revoked at once', async ({
    page,
    diary,
    server,
  }) => {
    void diary;
    const origin = server.url;
    await page.goto('/settings/apps');
    await expect(page.getByRole('heading', { level: 1, name: 'Connected apps' })).toBeVisible();
    await expect(page.getByText('No app is connected')).toBeVisible();
    await expect(
      page.getByText('Hosted connectors (claude.ai, ChatGPT, the Gemini app) can sign in'),
    ).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Address for connectors' })).toHaveValue(
      `${origin}/mcp`,
    );

    await page.getByRole('button', { name: 'Create a local token' }).first().click();
    const form = page.getByRole('dialog', { name: 'Create a local token' });
    await expect(form.getByRole('textbox', { name: 'Name' })).toBeFocused();
    await form.getByRole('textbox', { name: 'Name' }).fill('Claude Desktop');
    // A new token starts with only the server's default permissions; the private-details one is one click
    // away and not ticked (decision 12).
    await form.getByText('More permissions (not ticked)').click();
    await expect(
      form.getByRole('checkbox', { name: 'Private details of people' }),
    ).not.toBeChecked();
    await form.getByRole('button', { name: 'Create token' }).click();

    const reveal = page.getByRole('dialog', { name: 'Your token' });
    await expect(reveal).toContainText('shown only this once');
    const token = await reveal.getByRole('textbox', { name: 'Token' }).inputValue();
    expect(token).toMatch(/^slp_/);
    await expect(reveal.getByRole('textbox', { name: 'Token' })).toBeFocused();
    const config = await reveal.getByRole('textbox', { name: 'Claude Desktop' }).inputValue();
    expect(JSON.parse(config).mcpServers.seshatlas.env).toEqual({
      SESHATLAS_URL: origin,
      SESHATLAS_TOKEN: token,
    });
    expect(await reveal.getByRole('textbox', { name: 'Claude Code' }).inputValue()).toContain(
      `--env SESHATLAS_TOKEN=${token}`,
    );
    await reveal.getByRole('button', { name: 'I have copied it' }).click();
    await expect(reveal).toHaveCount(0);
    // Focus is back on the page and the token is nowhere in it, nor after a reload.
    const everything = () =>
      page.evaluate(
        () =>
          (document.body.textContent ?? '') +
          [...document.querySelectorAll<HTMLInputElement>('input, textarea')]
            .map((e) => e.value)
            .join(' '),
      );
    expect(await everything()).not.toContain(token);
    await page.reload();
    await expect(page.getByRole('article', { name: 'Claude Desktop' })).toBeVisible();
    expect(await everything()).not.toContain(token);

    // The token works at /mcp ...
    const listed = await rpc(origin, token, 'tools/list');
    expect(listed.status).toBe(200);
    const policy = await callTool(origin, token, 'get_policy');
    expect(policy.isError).toBe(false);
    // ... only within its scopes (the private-details scope was unticked) ...
    const denied = await callTool(origin, token, 'get_entity_chart', {
      entity_id: '0192f3b2-7c1e-7a00-8000-000000000009',
    });
    expect(denied.status, 'a tool beyond the granted scopes is refused').toBe(403);
    // ... and the page lists its use.
    await page.reload();
    const card = page.getByRole('article', { name: 'Claude Desktop' });
    await expect(card).toContainText('Local token');
    await expect(card).not.toContainText('Private details of people');
    await expect(card).not.toContainText('Never');

    await card.getByRole('button', { name: 'Revoke Claude Desktop' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Revoke it' }).click();
    await expect(card).toContainText('Revoked');
    expect((await rpc(origin, token, 'tools/list')).status).toBe(401);
  });

  test('what has left the system names the app and says it was a tool call', async ({
    page,
    diary,
    server,
  }) => {
    const origin = server.url;
    const alex = await diary.send<{ id: string }>('POST', '/api/entities', {
      type: 'person',
      name: 'Alex Tan',
    });
    await diary.createReading(
      readingBody({
        question: 'With @Alex Tan?',
        querent: { type: 'entity', id: alex.id },
        mentions: [alex.id],
      }),
    );
    const made = await diary.send<{ token: string; app: { id: string } }>(
      'POST',
      '/api/connected-apps/local-tokens',
      { name: 'Bridge', scopes: ['entities:read', 'readings:read'] },
    );
    const listed = await callTool(origin, made.token, 'list_entities', {});
    expect(listed.isError, listed.text).toBe(false);
    await page.goto(`/entities/${alex.id}`);
    const left = page.getByRole('region', { name: 'What has left the system' });
    await expect(left).toContainText('Sent to Bridge by a tool call');
    await expect(left).not.toContainText(made.app.id);
    await expect(left).not.toContainText('Minimal');
  });
});

test.describe('without a public https address', () => {
  test('Connected apps says hosted connectors cannot reach the server, and that local tokens work', async ({
    page,
    diary,
  }) => {
    // MCP is off until the owner switches it on (decision 11): this owner did, but gave the server no https address.
    await diary.enableMcp();
    await page.goto('/settings/apps');
    await expect(page.getByText('Hosted connectors cannot reach this server yet')).toBeVisible();
    await expect(
      page.getByText(/need a public https address, set with SESHATLAS_PUBLIC_URL/),
    ).toBeVisible();
    await expect(page.getByText(/create a local token below/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create a local token' }).first()).toBeVisible();
    // The consent endpoint is off as well: nothing registers or authorises.
    const reg = await fetch(`${page.url().split('/settings')[0]}/oauth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client_name: 'x', redirect_uris: [CALLBACK] }),
    });
    expect(reg.status).toBe(404);
  });
});
