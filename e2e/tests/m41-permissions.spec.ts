// Step-up permissions end to end (decision 12, ADR-0030): an app that connected with the minimal set is refused
// (403 insufficient_scope), the owner sees the request without being interrupted, answers it in the dialog,
// the SAME token works on its next call, and taking the permission away in Settings refuses it again.
// The connector is played over HTTP; the browser is the owner.
import { expect, openApp, test } from '../fixtures.js';
import { register } from '../harness/m4.js';
import {
  answerCallback,
  authorize,
  connect,
  LABEL,
  type McpStatusView,
  mcpCall,
  type PermissionRequestRow,
  probeFor,
  tickedOnConsent,
} from '../harness/m41.js';

test.use({ oauth: true });

const dialogName = (app: string) => new RegExp(`${app}.* is asking for more access`);

test('refused, asked, allowed in the dialog, the same token works, then taken back in Settings', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(120_000);
  const origin = server.url;
  const { default_scopes: defaults = [] } = await diary.get<McpStatusView>('/api/mcp/status');
  const probe = probeFor(defaults);
  const label = LABEL[probe.scope] as string;
  await answerCallback(page);

  // ---- the app connects without saying what it needs: the owner approves the minimal set as shown ----
  const { tokens } = await connect(page, origin, 'Probe App', {
    decide: async (p) => {
      await expect(
        p.getByText(/This app did not say what it needs, so it starts with the minimal set/),
      ).toBeVisible();
      expect((await tickedOnConsent(p)).sort()).toEqual(defaults.map((s) => LABEL[s]).sort());
      await p.getByRole('button', { name: 'Approve' }).click();
    },
  });
  expect(tokens.scope.split(' ').sort()).toEqual([...defaults].sort());

  // ---- a call beyond the grant is refused the way the MCP authorization spec asks ----
  const refused = await mcpCall(origin, tokens.access_token, probe.tool, probe.args);
  expect(refused.status).toBe(403);
  expect(refused.www).toContain('error="insufficient_scope"');
  expect(refused.www).toContain(probe.scope);
  expect(refused.www).toContain('resource_metadata=');

  // ---- the owner is told, quietly: a badge, a note on Home, nothing opens and nothing takes focus ----
  await openApp(page, '/');
  const side = page.locator('aside.sidebar');
  await expect(side.getByRole('link', { name: /Pending/ })).toHaveAccessibleName(
    /^Pending,? 1 app is asking for more access$/,
  );
  const note = page.getByRole('complementary', { name: 'Apps asking for more access' });
  await expect(note).toContainText('1 app is asking for more access');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');

  // ---- the request, in plain words ----
  await note.getByRole('link', { name: 'Review the requests for more access' }).click();
  await expect(page).toHaveURL(/\/pending\?tab=requests/);
  await expect(page.getByRole('tab', { name: /Permission requests/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const card = page.getByRole('article', { name: 'Probe App' });
  await expect(card).toContainText(`Refused when it tried to ${probe.words}.`);
  await expect(card).toContainText(label);
  await card.getByRole('button', { name: 'Review the request from Probe App' }).click();
  const dialog = page.getByRole('dialog', { name: dialogName('Probe App') });
  await expect(dialog.getByRole('checkbox', { name: label })).toBeChecked();
  await expect(dialog).toContainText('on its very next call, with no new sign-in');
  await expect(dialog).toContainText('take it back at any time in Settings, under Permissions');
  await dialog.getByRole('button', { name: 'Allow', exact: true }).click();
  await expect(
    page.getByText(/can now use .*It works on its very next call, with no new sign-in/),
  ).toBeVisible();
  await expect(page.getByText('No app is asking for more access.')).toBeVisible();
  // (the link stays while you are on that page, but it no longer carries a mark)
  await expect(side.getByRole('link', { name: /Pending/ })).toHaveAccessibleName('Pending');

  // ---- the SAME token works on its next call ----
  const allowed = await mcpCall(origin, tokens.access_token, probe.tool, probe.args);
  expect(allowed.status, allowed.text).toBe(200);

  // ---- Settings → Permissions shows it, with its use ----
  await page.goto('/settings/permissions');
  await expect(page.getByRole('heading', { level: 1, name: 'Permissions' })).toBeVisible();
  const list = page.getByRole('list', { name: 'Permissions of Probe App' });
  const row = list.getByRole('listitem').filter({ has: page.getByText(label, { exact: true }) });
  await expect(row).toContainText('Allowed');
  await expect(row).toContainText(/Last used .*; 1 call/);

  // ---- taking it back works on the next call, tokens included ----
  await row.getByRole('button', { name: `Take away ${label} from Probe App` }).click();
  await expect(page.getByText(/can no longer use .*This applies from its next call/)).toBeVisible();
  await expect(row).toContainText('Asked for, not allowed');
  const again = await mcpCall(origin, tokens.access_token, probe.tool, probe.args);
  expect(again.status).toBe(403);

  // the refusal after the owner's answer is a new request (it was only taken back)
  await expect
    .poll(async () => (await diary.get<{ count: number }>('/api/permission-requests/count')).count)
    .toBe(1);
});

test('deny keeps the app refused; "don’t ask again for 24 hours" keeps it refused without asking', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(120_000);
  const origin = server.url;
  const { default_scopes: defaults = [] } = await diary.get<McpStatusView>('/api/mcp/status');
  const probe = probeFor(defaults);
  await answerCallback(page);
  const { tokens } = await connect(page, origin, 'Persistent App', {
    decide: (p) => p.getByRole('button', { name: 'Approve' }).click(),
  });
  const refusedCount = async () =>
    (await diary.get<{ count: number }>('/api/permission-requests/count')).count;

  // refused: one request
  expect((await mcpCall(origin, tokens.access_token, probe.tool, probe.args)).status).toBe(403);
  await openApp(page, '/pending?tab=requests');
  await page.getByRole('button', { name: 'Review the request from Persistent App' }).click();
  await page
    .getByRole('dialog', { name: dialogName('Persistent App') })
    .getByRole('button', { name: 'Deny', exact: true })
    .click();
  await expect(page.getByText(/Denied\. .*Persistent App.* stays refused\./)).toBeVisible();
  await expect(page.getByText('No app is asking for more access.')).toBeVisible();
  expect(await refusedCount()).toBe(0);

  // a plain deny: still refused, and its next attempt asks again
  expect((await mcpCall(origin, tokens.access_token, probe.tool, probe.args)).status).toBe(403);
  expect(await refusedCount()).toBe(1);

  // deny with "don’t ask again for 24 hours": still refused, nothing queued, the owner is not bothered
  await page.reload();
  await page.getByRole('button', { name: 'Review the request from Persistent App' }).click();
  await page
    .getByRole('dialog', { name: dialogName('Persistent App') })
    .getByRole('button', { name: 'Deny and don’t ask again for 24 hours' })
    .click();
  await expect(page.getByText(/not queued again for 24 hours/)).toBeVisible();
  expect(await refusedCount()).toBe(0);
  for (let i = 0; i < 3; i++)
    expect((await mcpCall(origin, tokens.access_token, probe.tool, probe.args)).status).toBe(403);
  expect(await refusedCount()).toBe(0);
  await page.goto('/');
  await expect(
    page.getByRole('complementary', { name: 'Apps asking for more access' }),
  ).toHaveCount(0);
  await expect(page.locator('aside.sidebar').getByRole('link', { name: /Pending/ })).toHaveCount(0);

  // the answered request can be found again, says it is muted, and can still be allowed
  await page.goto('/pending?tab=requests');
  await page.getByRole('checkbox', { name: 'Also show requests I already answered' }).check();
  const card = page.getByRole('article', { name: 'Persistent App' });
  await expect(card).toContainText('Denied');
  await expect(card).toContainText('You asked not to be asked again until');
  const all = await diary.get<{ items: PermissionRequestRow[] }>(
    '/api/permission-requests?status=all',
  );
  expect(all.items[0]).toMatchObject({ status: 'denied' });
  expect(all.items[0]?.muted_until).not.toBeNull();
  await card.getByRole('button', { name: 'Review the request from Persistent App' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Allow', exact: true }).click();
  await expect(card).toContainText('Allowed');
  expect((await mcpCall(origin, tokens.access_token, probe.tool, probe.args)).status).toBe(200);
});

test('on the consent screen the owner can give more than the app asked for, and see a step-up for what it holds', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(120_000);
  const origin = server.url;
  const { default_scopes: defaults = [] } = await diary.get<McpStatusView>('/api/mcp/status');
  const probe = probeFor(defaults);
  await answerCallback(page);
  const clientId = await register(origin, 'Grow App');

  // first sign-in: no scope; "also give it" is folded, unticked; the owner ticks the probe's permission and a high-risk one
  const first = await authorize(page, origin, clientId, {
    decide: async (p) => {
      const more = p.getByText('Also give it (it did not ask for these)');
      await more.click();
      const group = p.getByRole('group', { name: 'Also give it (it did not ask for these)' });
      for (const box of await group.getByRole('checkbox').all())
        await expect(box).not.toBeChecked();
      await group.getByRole('checkbox', { name: LABEL[probe.scope] as string }).check();
      const high = group.getByRole('checkbox', { name: 'Private details of people' });
      await expect(high).toHaveAccessibleDescription(/High risk/);
      await high.check();
      await expect(
        p.getByText(/2 of them are more than it asked for\. 1 is high risk\./),
      ).toBeVisible();
      await p.getByRole('button', { name: 'Approve' }).click();
      // a powerful permission is ticked: Approve asks a second time (ADR-0053)
      await p
        .getByRole('dialog', { name: /powerful access/ })
        .getByRole('button', { name: 'Yes, give it this' })
        .click();
    },
  });
  expect(first.scope.split(' ').sort()).toEqual(
    [...new Set([...defaults, probe.scope, 'entities:read_sensitive'])].sort(),
  );
  // the app can use what it was given, which it never asked for
  expect((await mcpCall(origin, first.access_token, probe.tool, probe.args)).status).toBe(200);

  // returning, asking for one more: "already has X and is asking for Y"
  const extra = 'stats:read';
  const wants = [...first.scope.split(' '), extra].join(' ');
  const second = await authorize(page, origin, clientId, {
    scope: wants,
    decide: async (p) => {
      const title = p.getByText(/This app already has .* and is asking for Statistics\./);
      await expect(title).toBeVisible();
      await expect(p.getByText('A new app is asking to connect.')).toHaveCount(0);
      await p.getByRole('button', { name: 'Approve' }).click();
    },
  });
  expect(second.scope.split(' ')).toContain(extra);
});
