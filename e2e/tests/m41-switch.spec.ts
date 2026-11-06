// The MCP master switch (decision 11, ADR-0029) from the owner's side: off on a fresh install, turned on in
// Settings after a confirmation, turned off again with the apps kept, and locked when the operator decided.
import { Diary, expect, openApp, test } from '../fixtures.js';
import { register, rpc } from '../harness/m4.js';
import { LABEL, type McpStatusView } from '../harness/m41.js';
import { startServer } from '../harness/server.js';

const SWITCH = { name: 'Let apps connect' };

test.describe('with a public address', () => {
  test.use({ oauth: true });

  test('MCP is off on a fresh install, the owner turns it on in Settings, and turns it off again', async ({
    page,
    diary,
    server,
  }) => {
    const origin = server.url;
    await diary.enableMcp(false); // the fixture switches it on for the specs that connect apps; this one starts fresh

    // ---- off: nothing outside answers ----
    const mcp = await fetch(`${origin}/mcp`, { method: 'POST', body: '{}' });
    expect(mcp.status).toBe(404);
    expect((await fetch(`${origin}/.well-known/oauth-authorization-server`)).status).toBe(404);
    const reg = await fetch(`${origin}/oauth/register`, { method: 'POST', body: '{}' });
    expect(reg.status).toBe(404);

    // a consent screen that somehow loads says honestly that MCP is off
    await openApp(page, '/oauth/consent?request=req_left-over-0001');
    await expect(page.getByRole('heading', { level: 1, name: 'Connect an app' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'MCP is switched off' })).toBeVisible();
    await expect(page.getByText(/Nothing was shared/)).toBeVisible();

    // ---- Settings → Connected apps leads with the switch ----
    await page.goto('/settings/apps');
    const toggle = page.getByRole('switch', SWITCH);
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByText(/MCP is switched off, so no app can connect/)).toBeVisible();
    await expect(
      page.getByText('Switch MCP on to create a token or approve an app.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create a local token' }).first()).toBeDisabled();
    await expect(page.getByRole('textbox', { name: 'Address for connectors' })).toHaveCount(0);

    // turning on asks first, and Cancel changes nothing
    await toggle.click();
    const dialog = page.getByRole('dialog', { name: 'Let apps connect?' });
    await expect(dialog).toContainText('opens two doors on this server');
    await expect(dialog).toContainText('Nothing is shared by turning it on');
    await expect(dialog).not.toContainText('No public https address is set'); // this server names its own address
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(toggle).toBeFocused();
    expect((await fetch(`${origin}/mcp`, { method: 'POST', body: '{}' })).status).toBe(404);

    await toggle.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Turn on' }).click();
    await expect(page.getByText(/MCP is on\. Apps can ask to connect/)).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('textbox', { name: 'Address for connectors' })).toHaveValue(
      `${origin}/mcp`,
    );
    await expect(page.getByRole('button', { name: 'Create a local token' }).first()).toBeEnabled();

    // on: /mcp wants a token instead of pretending not to exist, and an app can register
    expect((await rpc(origin, null, 'tools/list')).status).toBe(401);
    const clientId = await register(origin, 'Switch Test App');
    expect(clientId).toBeTruthy();

    // ---- off again: immediate, and the app is kept but unusable ----
    await toggle.click();
    await expect(page.getByText(/MCP is off\. Your apps and tokens are kept/)).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect((await fetch(`${origin}/mcp`, { method: 'POST', body: '{}' })).status).toBe(404);
    const status = await diary.get<McpStatusView>('/api/mcp/status');
    expect(status).toMatchObject({ enabled: false, source: 'setting', locked_by_operator: false });
    // the audit log says who did it
    const audit = await diary.get<{ items: { action: string; actor: string }[] }>(
      '/api/audit-events?action=mcp.enabled',
    );
    expect(audit.items[0]).toMatchObject({ action: 'mcp.enabled', actor: 'user' });
  });

  test('a new local token starts with only the server’s default permissions, the rest one click away', async ({
    page,
    diary,
  }) => {
    const { default_scopes: defaults = [], scopes: catalogue } =
      await diary.get<McpStatusView>('/api/mcp/status');
    expect(defaults.length).toBeGreaterThan(0);
    await page.goto('/settings/apps');
    await page.getByRole('button', { name: 'Create a local token' }).first().click();
    const form = page.getByRole('dialog', { name: 'Create a local token' });
    await expect(form.getByText(/A new token starts with only/)).toBeVisible();
    await form.getByText('More permissions (not ticked)').click();
    for (const s of catalogue) {
      const box = form.getByRole('checkbox', { name: LABEL[s.scope] ?? s.scope, exact: true });
      await expect(box, s.scope).toHaveCount(1);
      if (defaults.includes(s.scope)) await expect(box, `${s.scope} is ticked`).toBeChecked();
    }
    // the others were folded away, are unticked, and carry their risk
    for (const s of catalogue.filter((c) => !defaults.includes(c.scope))) {
      const box = form.getByRole('checkbox', { name: LABEL[s.scope] ?? s.scope, exact: true });
      await expect(box, `${s.scope} is not ticked`).not.toBeChecked();
      await expect(box).toHaveAccessibleDescription(
        new RegExp(`${s.risk === 'high' ? 'High' : s.risk === 'low' ? 'Low' : 'Medium'} risk`),
      );
    }
    await form.getByRole('button', { name: 'Create token' }).click();
    await expect(page.getByRole('dialog', { name: 'Your token' })).toBeVisible();
    // what the server stored is exactly the defaults
    const apps = await diary.get<{ kind: string; scopes: string[] }[]>('/api/connected-apps');
    const token = apps.find((a) => a.kind === 'local');
    expect([...(token?.scopes ?? [])].sort()).toEqual([...defaults].sort());
  });
});

test.describe('without a public https address', () => {
  test('the confirmation warns that hosted apps cannot reach the server, and says what still works', async ({
    page,
    diary,
  }) => {
    await page.goto('/settings/apps');
    await page.getByRole('switch', SWITCH).click();
    const dialog = page.getByRole('dialog', { name: 'Let apps connect?' });
    await expect(dialog.getByText('No public https address is set')).toBeVisible();
    await expect(dialog).toContainText('claude.ai, ChatGPT, the Gemini app');
    await expect(dialog).toContainText('Programs on this computer can, with a local token');
    void diary;
  });
});

test.describe('when the operator decides', () => {
  for (const value of ['true', 'false'] as const) {
    test(`SESHATLAS_MCP_ENABLED=${value} locks the switch and says which way`, async ({
      browser,
    }) => {
      const server = await startServer({ env: { SESHATLAS_MCP_ENABLED: value } });
      const context = await browser.newContext({ baseURL: server.url });
      const page = await context.newPage();
      try {
        const diary = new Diary(context.request, server.url);
        await diary.setup();
        await page.goto('/settings/apps');
        const toggle = page.getByRole('switch', SWITCH);
        await expect(toggle).toBeDisabled();
        await expect(toggle).toHaveAttribute('aria-checked', value);
        await expect(page.getByText('Locked by the operator of this server')).toBeVisible();
        await expect(page.getByText(`SESHATLAS_MCP_ENABLED is set to ${value}`)).toBeVisible();
        const r = await diary.raw('PUT', '/api/mcp/enabled', { enabled: value !== 'true' });
        expect(r.status()).toBe(409);
        expect(((await r.json()) as { code: string }).code).toBe('MCP_LOCKED_BY_OPERATOR');
      } finally {
        await context.close();
        await server.stop();
      }
    });
  }
});
