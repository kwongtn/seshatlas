// M4.1b (decisions 18 and 19, ADR-0035) in the browser: a powerful permission is never pre-ticked, on the consent
// screen and in the permission dialog; ticking it on purpose grants it, leaving it unticked grants less and the
// app is told; and both screens say where the app came from and when, with a rough network and never an address.
// The connector is played over HTTP; the browser is the owner.
import type { Locator } from '@playwright/test';
import { expect, test } from '../fixtures.js';
import { register } from '../harness/m4.js';
import { answerCallback, authorize, LABEL, mcpCall, serious, settled } from '../harness/m41.js';

test.use({ oauth: true });

const ASKS = 'readings:read entities:read_sensitive interpretations:write';
const POWERFUL = 'Private details of people';
const WRITES = 'Propose interpretations';
const LINE = /The app asked for this\. It is powerful: tick it only if you mean to\./;
/** A chart needs `entities:read_sensitive` and `context:read`; the id does not have to exist, only the scopes are checked first. */
const CHART = { entity_id: '0192f3b2-7c1e-7a00-8000-000000000009' };
const still = (el: Locator) =>
  el.evaluate((d) => Promise.all(d.getAnimations({ subtree: true }).map((a) => a.finished)));
const dialogName = (app: string) => new RegExp(`${app}.* is asking for more access`);

test('consent: the powerful permissions start unticked; ticking one on purpose grants it; unticked grants less and the app is told', async ({
  page,
  diary: _diary, // (the fixture switches MCP on)
  server,
}) => {
  test.setTimeout(120_000);
  const origin = server.url;
  await answerCallback(page);

  // ---- an app asks for three permissions, two of them powerful ----
  const tickedOnPurpose = await authorize(page, origin, await register(origin, 'Powerful App'), {
    scope: ASKS,
    decide: async (p) => {
      for (const name of [POWERFUL, WRITES]) {
        const box = p.getByRole('checkbox', { name });
        await expect(box).not.toBeChecked();
        await expect(box).toHaveAccessibleDescription(/High risk/);
        await expect(box).toHaveAccessibleDescription(LINE);
      }
      await expect(
        p.getByRole('checkbox', { name: LABEL['readings:read'] as string }),
      ).toBeChecked();
      await expect(
        p.getByText('The app asked for 2 powerful permissions. 2 are not ticked.'),
      ).toBeVisible();
      await expect(p.getByText('You are giving it 1 permission.')).toBeVisible();
      expect(await serious(p), 'consent screen, powerful permissions unticked').toEqual([]);

      // where the app came from and when (decision 19): a rough network, said to be a hint, and no address
      const from = p.getByRole('heading', { level: 3, name: 'Where this app came from' });
      await expect(from).toBeVisible();
      const region = from.locator('..');
      await expect(region).toContainText('First approved');
      await expect(region).toContainText('Not yet: approving now is the first time');
      await expect(region.getByText(/^This computer \(/)).toBeVisible();
      await expect(region).toContainText('a hint, not proof of who the app is');
      expect(await region.textContent()).not.toMatch(/\b127\.0\.0\.1\b/);

      // by keyboard: Tab-reachable, Space ticks, the tally follows
      const box = p.getByRole('checkbox', { name: POWERFUL });
      await box.focus();
      await p.keyboard.press('Space');
      await expect(box).toBeChecked();
      await expect(p.getByText('You are giving it 2 permissions. 1 is high risk.')).toBeVisible();
      await expect(
        p.getByText('The app asked for 2 powerful permissions. 1 is not ticked.'),
      ).toBeVisible();
      // a powerful permission is ticked: Approve asks a second time, naming it and the app (ADR-0053)
      const approve = p.getByRole('button', { name: 'Approve' });
      await approve.click();
      const sure = p.getByRole('dialog', { name: /^Give .*Powerful App.* powerful access\?$/ });
      await expect(sure).toContainText(POWERFUL);
      await expect(sure).not.toContainText(LABEL['readings:read'] as string);
      await expect(sure.getByRole('button', { name: 'Go back' })).toBeFocused();
      await still(sure); // axe must not look while the dialog is still fading in
      expect(await serious(p), 'second confirm on the consent screen').toEqual([]);
      // Escape goes back: nothing was approved, the choices are kept, and the focus is on Approve again
      await p.keyboard.press('Escape');
      await expect(sure).toBeHidden();
      await expect(approve).toBeFocused();
      await expect(box).toBeChecked();
      // and by keyboard all the way: Enter on Approve, Tab to Yes, Enter
      await p.keyboard.press('Enter');
      await expect(sure.getByRole('button', { name: 'Go back' })).toBeFocused();
      await p.keyboard.press('Tab');
      await expect(sure.getByRole('button', { name: 'Yes, give it this' })).toBeFocused();
      await p.keyboard.press('Enter');
    },
  });
  // what was ticked is what the token carries, and the response says so (RFC 6749 section 3.3)
  expect(tickedOnPurpose.scope.split(' ').sort()).toEqual([
    'entities:read_sensitive',
    'readings:read',
  ]);
  const refused = await mcpCall(origin, tickedOnPurpose.access_token, 'add_interpretation', {
    reading_id: '0192f3b2-7c1e-7a00-8000-000000000001',
    body_markdown: 'x',
    author: { provider: 'anthropic', model: 'm' },
  });
  expect(refused.status, 'the write permission was left unticked').toBe(403);
  expect(refused.www).toContain('insufficient_scope');

  // ---- another app asks for the same and is approved as it opens: it gets only the ordinary permission ----
  const asIs = await authorize(page, origin, await register(origin, 'Plain Approve'), {
    scope: ASKS,
    decide: (p) => p.getByRole('button', { name: 'Approve' }).click(),
  });
  expect(asIs.scope).toBe('readings:read');
});

test('consent: an app that asks only for a powerful permission starts with Approve off, and says why', async ({
  page,
  diary: _diary, // (the fixture switches MCP on)
  server,
}) => {
  test.setTimeout(120_000);
  const origin = server.url;
  await answerCallback(page);
  const tokens = await authorize(page, origin, await register(origin, 'Writer App'), {
    scope: 'interpretations:write',
    decide: async (p) => {
      const approve = p.getByRole('button', { name: 'Approve' });
      await expect(approve).toBeDisabled();
      await expect(approve).toHaveAccessibleDescription(
        'Approve is off because nothing is ticked. Tick at least one permission, or choose Deny.',
      );
      await expect(p.getByRole('button', { name: 'Deny' })).toBeEnabled();
      expect(await serious(p), 'consent screen, nothing ticked').toEqual([]);
      await p.getByRole('checkbox', { name: WRITES }).check();
      await expect(approve).toBeEnabled();
      await approve.click();
      await p
        .getByRole('dialog', { name: /powerful access/ })
        .getByRole('button', { name: 'Yes, give it this' })
        .click();
    },
  });
  expect(tokens.scope).toBe('interpretations:write');
});

test('permission dialog: a powerful permission starts unticked, Allow is off until the owner ticks something, and says why', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(120_000);
  const origin = server.url;
  await answerCallback(page);
  // connects with the minimal set (context:read), then asks for a chart: it lacks only the powerful permission
  const clientId = await register(origin, 'Chart App');
  const tokens = await authorize(page, origin, clientId, {
    decide: (p) => p.getByRole('button', { name: 'Approve' }).click(),
  });
  expect((await mcpCall(origin, tokens.access_token, 'get_entity_chart', CHART)).status).toBe(403);

  await page.goto('/pending?tab=requests');
  await settled(page);
  await page.getByRole('button', { name: 'Review the request from Chart App' }).click();
  const dialog = page.getByRole('dialog', { name: dialogName('Chart App') });
  const box = dialog.getByRole('checkbox', { name: POWERFUL });
  await expect(box).not.toBeChecked();
  await expect(box).toHaveAccessibleDescription(/High risk/);
  await expect(box).toHaveAccessibleDescription(LINE);
  const allow = dialog.getByRole('button', { name: 'Allow', exact: true });
  await expect(allow).toBeDisabled();
  await expect(allow).toHaveAccessibleDescription(
    'Allow is off because nothing is ticked. Tick what you are willing to give, or choose Deny.',
  );
  await expect(dialog.getByRole('button', { name: 'Deny', exact: true })).toBeEnabled();

  // where it came from and when, and the host it sends the owner back to
  const from = dialog.getByRole('heading', { level: 3, name: 'Where this app came from' });
  const region = from.locator('..');
  await expect(region).toContainText('Registered');
  await expect(region).toContainText('Last used');
  await expect(region.getByText(/^This computer \(/)).toBeVisible();
  await expect(region).toContainText('Sends you back to');
  await expect(region).toContainText('localhost:7777');
  await expect(region).toContainText('a hint, not proof of who the app is');
  expect(await serious(page), 'permission dialog, nothing ticked').toEqual([]);

  // still refused: opening the dialog, and even closing it, decided nothing
  expect((await mcpCall(origin, tokens.access_token, 'get_entity_chart', CHART)).status).toBe(403);

  // ticked on purpose, by keyboard
  await box.focus();
  await page.keyboard.press('Space');
  await expect(box).toBeChecked();
  await expect(dialog).toContainText('You are about to allow high-risk access');
  await expect(allow).toBeEnabled();
  // Allow asks a second time (ADR-0053): Escape goes back and sends nothing, then Yes gives it
  await allow.click();
  const sure = page.getByRole('dialog', { name: /^Give .*Chart App.* powerful access\?$/ });
  await expect(sure).toContainText(POWERFUL);
  await expect(sure.getByRole('button', { name: 'Go back' })).toBeFocused();
  await still(sure);
  expect(await serious(page), 'permission dialog, second confirm').toEqual([]);
  await page.keyboard.press('Escape');
  await expect(sure).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(allow).toBeFocused();
  await expect(box).toBeChecked();
  expect((await mcpCall(origin, tokens.access_token, 'get_entity_chart', CHART)).status).toBe(403);
  await allow.click();
  await sure.getByRole('button', { name: 'Yes, give it this' }).click();
  await expect(page.getByText(/can now use .*It works on its very next call/)).toBeVisible();
  const after = await mcpCall(origin, tokens.access_token, 'get_entity_chart', CHART);
  expect(after.status, after.text).not.toBe(403);
  const app = await diary.get<{ scopes: string[] }>(`/api/connected-apps/${clientId}`);
  expect(app.scopes).toContain('entities:read_sensitive');
});

test('permission dialog: unticking the powerful permission gives less, and the app is still refused for it', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(120_000);
  const origin = server.url;
  await answerCallback(page);
  // holds only decks; a chart then lacks an ordinary permission (calendar facts) and the powerful one
  const clientId = await register(origin, 'Half App');
  const tokens = await authorize(page, origin, clientId, {
    scope: 'packs:read',
    decide: (p) => p.getByRole('button', { name: 'Approve' }).click(),
  });
  expect((await mcpCall(origin, tokens.access_token, 'get_entity_chart', CHART)).status).toBe(403);

  await page.goto('/pending?tab=requests');
  await settled(page);
  await page.getByRole('button', { name: 'Review the request from Half App' }).click();
  const dialog = page.getByRole('dialog', { name: dialogName('Half App') });
  await expect(
    dialog.getByRole('checkbox', { name: LABEL['context:read'] as string }),
  ).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: POWERFUL })).not.toBeChecked();
  await expect(dialog.getByText('Allow will give it 1 permission.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Allow', exact: true }).click();
  await expect(page.getByText(/can now use .*Calendar and sky facts/)).toBeVisible();

  const app = await diary.get<{ scopes: string[] }>(`/api/connected-apps/${clientId}`);
  expect(app.scopes.sort()).toEqual(['context:read', 'packs:read']);
  const again = await mcpCall(origin, tokens.access_token, 'get_entity_chart', CHART);
  expect(again.status).toBe(403);
  expect(again.www).toContain('entities:read_sensitive');

  // the app card says where the app registered from, as a hint
  await page.goto('/settings/apps');
  const card = page.getByRole('article', { name: 'Half App' });
  await expect(card).toContainText('Registered from');
  await expect(card.getByText(/^This computer \(/)).toBeVisible();
});
