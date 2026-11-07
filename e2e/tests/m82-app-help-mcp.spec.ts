// M8.2 App help on the connected-apps screens (ADR-0080): the app list, the permissions, the audit log, the pending queue
// (proposed text and permission requests) and the consent screen, with an app that really connected, proposed text and
// was refused. Same checks as m82-app-help.spec.ts, on routes that need the MCP side of the server.
import type { Page } from '@playwright/test';
import { type Diary, expect, test } from '../fixtures.js';
import { horseshoeBody } from '../harness/data.js';
import { ALL_SCOPES, authorizeUrl, callTool, pkce, register, reply } from '../harness/m4.js';
import { answerCallback, authorize, mcpCall } from '../harness/m41.js';
import { checkAxe, checkBudget, checkOpens, type Route } from '../harness/m82.js';

test.use({ oauth: true });

/** An approved app with two scopes, one proposed (pending) interpretation, one refused call, and a second app waiting at the consent screen. */
async function seed(page: Page, diary: Diary, origin: string) {
  await answerCallback(page);
  const { reading } = await diary.createReading(horseshoeBody());
  const clientId = await register(origin, 'Probe App');
  const tokens = await authorize(page, origin, clientId, {
    scope: 'readings:read interpretations:write',
    decide: async (p) => {
      await p.getByRole('checkbox', { name: 'Propose interpretations' }).check(); // a powerful one starts unticked
      await p.getByRole('button', { name: 'Approve' }).click();
      await p
        .getByRole('dialog', { name: /powerful access/ })
        .getByRole('button', { name: 'Yes, give it this' })
        .click();
    },
  });
  const proposed = await callTool(origin, tokens.access_token, 'add_interpretation', {
    reading_id: reading.id,
    body_markdown: reply('Patience.', 'Something to check.'),
    author: { provider: 'anthropic', model: 'claude-e2e-1', name: 'Claude E2E' },
  });
  expect(proposed.isError, proposed.text).toBe(false);
  // Refused for lack of the statistics permission: it shows as a permission request.
  expect((await mcpCall(origin, tokens.access_token, 'get_statistics')).status).toBe(403);
  // A second app that has asked to connect and waits at the consent screen.
  const waiting = await register(origin, 'Waiting App');
  const { challenge } = pkce();
  const consent = authorizeUrl(origin, waiting, challenge, { scope: ALL_SCOPES });
  return { reading: reading.id, consent };
}

const routes = (s: { consent: string }): Route[] => [
  ['connected apps', '/settings/apps'],
  ['permissions', '/settings/permissions'],
  ['audit log', '/settings/audit'],
  ['pending', '/pending'],
  ['permission requests', '/pending?tab=requests'],
  [
    'consent',
    '/settings',
    // The consent screen is reached through the connector's authorize address, as a real app would.
    async (page) => {
      await page.goto(s.consent);
      await expect(page).toHaveURL(/\/oauth\/consent\?request=/);
      await expect(page.getByRole('heading', { level: 1, name: 'Connect an app' })).toBeVisible();
      await page.waitForLoadState('networkidle');
    },
  ],
];

test.describe('app help on the connected-apps screens', () => {
  test.setTimeout(120_000);

  test('stays within the density budget, wide and narrow', async ({
    page,
    diary,
    server,
  }, testInfo) => {
    const s = await seed(page, diary, server.url);
    await diary.updateSettings({ beginner_mode: true });
    await checkBudget(page, routes(s), testInfo);
  });

  test('every (i) opens with its text, and Esc closes it', async ({ page, diary, server }) => {
    const s = await seed(page, diary, server.url);
    await diary.updateSettings({ beginner_mode: true });
    await checkOpens(page, routes(s));
  });

  test('axe is clean on the permissions and consent screens with an (i) open', async ({
    page,
    diary,
    server,
  }) => {
    const s = await seed(page, diary, server.url);
    await diary.updateSettings({ beginner_mode: true });
    // Wide only: with an item pending, the phone top bar's Pending link (AppShell) fails axe's label-content-name-mismatch
    // before any (i) is involved (finding in docs/handoffs/m82-web-status.md).
    await checkAxe(page, routes(s), ['permissions', 'consent', 'connected apps'], [1280]);
  });
});
