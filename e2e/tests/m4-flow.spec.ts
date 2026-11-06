// M4 end to end (SPEC 8.6, 11, 15 "Human presence"): an LLM client connects through OAuth, proposes an
// interpretation through /mcp, and nothing it wrote counts until the owner accepts it in the browser.
// The test plays the connector (registration, PKCE, token request, tool calls) over plain HTTP; the
// browser plays the owner. No step here can accept or reject for the owner.
import { expect, type ReadingDetail, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import {
  ALL_SCOPES,
  AUTHOR,
  authorizeUrl,
  CALLBACK,
  callTool,
  exchange,
  pkce,
  register,
  reply,
  rpc,
  type Tokens,
} from '../harness/m4.js';

test.use({ oauth: true });

interface Page<T> {
  items: T[];
}

test('a connector proposes, the owner decides, and a refused text shows up nowhere', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(150_000);
  const origin = server.url;
  const { reading } = await diary.createReading(
    readingBody({ question: 'Where should I put my energy this month?' }),
  );
  // The connector's callback is not a real server: answer it, so the browser has somewhere to land.
  await page.route('http://localhost:7777/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>cb</title>',
    }),
  );

  // ---- the owner reads the consent screen and approves a narrower grant ----
  const clientId = await register(origin, 'E2E Connector');
  const { verifier, challenge } = pkce();
  await page.goto(authorizeUrl(origin, clientId, challenge, { scope: ALL_SCOPES }));
  await expect(page).toHaveURL(/\/oauth\/consent\?request=/);
  await expect(page.getByRole('heading', { level: 1, name: 'Connect an app' })).toBeVisible();
  await expect(page.locator('bdi.name')).toHaveText('E2E Connector');
  await expect(page.locator('strong.host')).toHaveText('localhost:7777');
  await expect(page.getByText('A new app is asking to connect.')).toBeVisible();
  await expect(page.getByText(/any program running here could be listening/)).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Pseudonyms' })).toBeChecked();
  // The powerful permissions the app asked for start unticked (decision 18): the owner ticks the one they mean.
  await expect(page.getByRole('checkbox', { name: 'Private details of people' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Propose interpretations' })).not.toBeChecked();
  await page.getByRole('checkbox', { name: 'Propose interpretations' }).check();
  await page.getByRole('checkbox', { name: 'Statistics' }).uncheck();
  await page.getByRole('button', { name: 'Approve' }).click();
  // a powerful permission is ticked: Approve asks a second time (ADR-0053)
  await page
    .getByRole('dialog', { name: /powerful access/ })
    .getByRole('button', { name: 'Yes, give it this' })
    .click();
  await page.waitForURL(/^http:\/\/localhost:7777\/callback\?/);

  const back = new URL(page.url());
  expect(`${back.origin}${back.pathname}`).toBe(CALLBACK);
  expect(back.searchParams.get('state')).toBe('state-1');
  expect(back.searchParams.get('iss')).toBe(origin);
  const code = back.searchParams.get('code') as string;
  expect(code).toBeTruthy();

  const granted = await exchange(origin, clientId, code, verifier);
  expect(granted.status, await granted.clone().text()).toBe(200);
  const tokens = (await granted.json()) as Tokens;
  const scopes = tokens.scope.split(' ');
  expect(scopes).toContain('interpretations:write');
  expect(scopes).not.toContain('entities:read_sensitive');
  expect(scopes).not.toContain('stats:read');

  // ---- the connector proposes two interpretations ----
  const init = await rpc(origin, tokens.access_token, 'initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'e2e-connector', version: '1' },
  });
  expect(init.status).toBe(200);
  const keep = await callTool(origin, tokens.access_token, 'add_interpretation', {
    reading_id: reading.id,
    body_markdown: reply(
      'The Star points to patient restoration. FIRSTWORD',
      'A decision becomes clearer.',
    ),
    author: AUTHOR,
  });
  expect(keep.isError, keep.text).toBe(false);
  expect(keep.text).toMatch(/pending/i);
  const refused = await callTool(origin, tokens.access_token, 'add_interpretation', {
    reading_id: reading.id,
    body_markdown: reply(
      'A second view that will be refused. ZEBRAMARKER',
      'Something on a Tuesday.',
      ['The Magician'],
    ),
    author: AUTHOR,
  });
  expect(refused.isError, refused.text).toBe(false);

  // ---- nothing counts yet: not the reading, search, open loops, the bundle, or the app itself ----
  const nothingVisible = async (word: string) => {
    const detail = await diary.get<ReadingDetail>(`/api/readings/${reading.id}`);
    expect(JSON.stringify(detail), `${word} in the reading`).not.toContain(word);
    const hits = await diary.get<{ readings: Page<unknown> }>(`/api/search?q=${word}`);
    expect(hits.readings.items, `${word} in search`).toEqual([]);
    const bundle = await diary.send<{ markdown: string }>(
      'POST',
      `/api/readings/${reading.id}/bundle-preview`,
      {},
    );
    expect(bundle.markdown, `${word} in the bundle`).not.toContain(word);
    const seen = await callTool(origin, tokens.access_token, 'get_context_bundle', {
      reading_id: reading.id,
    });
    expect(seen.text, `${word} through the app`).not.toContain(word);
  };
  await nothingVisible('ZEBRAMARKER');
  await nothingVisible('FIRSTWORD');
  const before = await diary.get<ReadingDetail>(`/api/readings/${reading.id}`);
  expect(before.interpretations).toEqual([]);
  expect(before.predictions).toEqual([]);
  expect((await diary.get<Page<unknown>>('/api/open-loops')).items).toEqual([]);

  // ---- a bearer token cannot reach the owner's routes, accepting included ----
  const queue = await diary.get<Page<{ id: string }>>('/api/pending');
  expect(queue.items).toHaveLength(2);
  const [firstId, secondId] = queue.items.map((i) => i.id) as [string, string];
  for (const [method, path] of [
    ['POST', `/api/interpretations/${firstId}/accept`],
    ['POST', `/api/interpretations/${firstId}/reject`],
    ['GET', '/api/pending'],
    ['GET', '/api/connected-apps'],
    ['POST', `/api/oauth/requests/req_whatever1/decision`],
  ] as const) {
    const r = await fetch(`${origin}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${tokens.access_token}`,
        'content-type': 'application/json',
        origin,
      },
      ...(method === 'POST' ? { body: '{}' } : {}),
    });
    expect(r.status, `${method} ${path} with a bearer token`).toBe(401);
  }
  expect((await diary.get<Page<unknown>>('/api/pending')).items).toHaveLength(2);

  // ---- the reading and the nav say that something waits ----
  await page.goto(`/readings/${reading.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const pendingNote = page.getByRole('link', { name: '2 pending' });
  await expect(pendingNote).toBeVisible();
  await expect(page.getByText('FIRSTWORD')).toHaveCount(0);
  const nav = page.getByRole('navigation', { name: 'Main' }).first();
  await expect(nav.getByRole('link', { name: /Pending/ })).toContainText('2');

  await pendingNote.click();
  await expect(page).toHaveURL(new RegExp(`/pending\\?reading=${reading.id}`));
  await expect(page.getByRole('heading', { level: 1, name: 'Pending' })).toBeVisible();
  const item = (id: string) => page.locator(`article[aria-labelledby="pi-${id}-h"]`);
  await expect(item(firstId)).toBeVisible();
  await expect(item(secondId)).toBeVisible();
  await expect(item(firstId)).toContainText('Written by Claude E2E (anthropic/claude-e2e-1)');
  await expect(item(firstId)).toContainText('sent by the app E2E Connector. Not your record yet.');
  await expect(item(firstId)).toContainText('Accepting creates this prediction and its check-in:');
  await expect(item(firstId)).toContainText('A decision becomes clearer.');
  await expect(item(firstId)).not.toContainText('not in your draw');
  await expect(item(secondId)).toContainText('names a card that is not in your draw: The Magician');
  await expect(item(firstId)).toContainText('FIRSTWORD');

  // ---- edit, then accept the first ----
  await item(firstId)
    .getByRole('button', { name: /^Edit, then accept/ })
    .click();
  const box = item(firstId).getByRole('textbox', { name: 'Text of the interpretation' });
  await expect(box).toBeFocused();
  await box.fill('The Star points to patient restoration. EDITEDWORD');
  await item(firstId).getByRole('tab', { name: 'Preview' }).click();
  await expect(item(firstId).getByText('EDITEDWORD')).toBeVisible();
  await item(firstId).getByRole('button', { name: 'Accept the edited text' }).click();
  // Accepting is confirmed first (decision 15); nothing has happened yet.
  const acceptDialog = page.getByRole('dialog', { name: 'Accept this interpretation?' });
  await expect(acceptDialog).toContainText(
    'labelled as written by Claude E2E, sent by E2E Connector',
  );
  expect((await diary.get<ReadingDetail>(`/api/readings/${reading.id}`)).interpretations).toEqual(
    [],
  );
  await acceptDialog.getByRole('button', { name: 'Accept edited text' }).click();
  await expect(
    page.getByText(
      /Accepted\. It is now part of the reading, labelled as written by Claude E2E, sent by E2E Connector\. One prediction/,
    ),
  ).toBeVisible();
  await expect(item(firstId)).toHaveCount(0);
  await expect(nav.getByRole('link', { name: /Pending/ })).toContainText('1');

  // The accepted text is the edited one, its author is the model through the app, and its prediction exists.
  const after = await diary.get<ReadingDetail>(`/api/readings/${reading.id}`);
  expect(after.interpretations).toHaveLength(1);
  expect(after.interpretations[0]).toMatchObject({
    id: firstId,
    status: 'accepted',
    channel: 'mcp',
    body_markdown: 'The Star points to patient restoration. EDITEDWORD',
    author: { type: 'llm', model: 'claude-e2e-1', client_id: clientId },
  });
  expect(after.predictions).toHaveLength(1);
  expect(after.predictions[0]).toMatchObject({
    text: 'A decision becomes clearer.',
    status: 'open',
  });
  const loops = await diary.get<Page<{ prediction: { text: string } }>>('/api/open-loops');
  expect(loops.items.map((l) => l.prediction.text)).toEqual(['A decision becomes clearer.']);
  const found = await diary.get<{ readings: Page<{ id: string }> }>('/api/search?q=EDITEDWORD');
  expect(found.readings.items.map((r) => r.id)).toEqual([reading.id]);

  await page.goto('/loops');
  await expect(page.getByText('A decision becomes clearer.')).toBeVisible();
  await page.goto(`/readings/${reading.id}`);
  const interpretations = page.getByRole('region', { name: 'Interpretations' });
  await expect(interpretations.getByText('EDITEDWORD')).toBeVisible();
  await expect(interpretations.getByText('via E2E Connector')).toBeVisible();
  await expect(
    interpretations.getByText('Written by Claude E2E (anthropic/claude-e2e-1)'),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: '1 pending' })).toBeVisible();

  // ---- reject the second: it is gone from every surface and stays only in the audit log ----
  await page.getByRole('link', { name: '1 pending' }).click();
  await item(secondId)
    .getByRole('button', { name: /^Reject/ })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Reject this interpretation?' });
  await expect(dialog).toContainText('kept for the audit log and shown nowhere else');
  await dialog.getByRole('button', { name: 'Reject it' }).click();
  await expect(page.getByText('Rejected. It is not shown anywhere any more.')).toBeVisible();
  await expect(page.getByText('Nothing is waiting here.')).toBeVisible();
  await expect(nav.getByRole('link', { name: /Pending/ })).toHaveAccessibleName('Pending');
  await page.goto('/');
  await expect(nav.getByRole('link', { name: /Pending/ })).toHaveCount(0);
  await nothingVisible('ZEBRAMARKER');
  expect((await diary.get<Page<unknown>>('/api/pending')).items).toEqual([]);
  expect(
    (await diary.get<ReadingDetail>(`/api/readings/${reading.id}`)).interpretations,
  ).toHaveLength(1);
  const gone = await diary.raw('POST', `/api/interpretations/${secondId}/accept`, {});
  expect(gone.status(), 'a rejected item cannot be accepted any more').toBe(409);

  // ---- the audit log tells it, without content ----
  await page.goto('/settings/audit?actor=mcp%3A');
  await expect(
    page.getByText('E2E Connector used the tool add_interpretation.').first(),
  ).toBeVisible();
  await page.goto('/settings/audit?action=interpretation.accepted');
  await expect(page.getByText('You accepted an interpretation after editing it.')).toBeVisible();
  await expect(page.getByText('1 prediction created')).toBeVisible();
  await page.goto('/settings/audit?action=interpretation.rejected');
  await expect(page.getByText('You rejected an interpretation.')).toBeVisible();
  for (const word of ['EDITEDWORD', 'ZEBRAMARKER', 'FIRSTWORD'])
    await expect(page.getByText(word)).toHaveCount(0);

  // ---- the app lists what it did; revoking stops it at once ----
  await page.goto('/settings/apps');
  const card = page.getByRole('article', { name: 'E2E Connector' });
  await expect(card).toContainText('Active');
  await expect(card).toContainText('localhost:7777');
  await expect(card).toContainText('Pseudonyms');
  await expect(card).toContainText(/\d+ calls?/);
  await card.getByRole('button', { name: 'Revoke E2E Connector' }).click();
  const confirm = page.getByRole('dialog', { name: 'Revoke E2E Connector?' });
  await expect(confirm).toContainText('Its access stops at once');
  await confirm.getByRole('button', { name: 'Revoke it' }).click();
  await expect(card).toContainText('Revoked');
  const refusedNow = await rpc(origin, tokens.access_token, 'tools/list');
  expect(refusedNow.status, 'the access token is refused at once').toBe(401);
  const refresh = await fetch(`${origin}/oauth/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: clientId,
      refresh_token: tokens.refresh_token,
      resource: `${origin}/mcp`,
    }),
  });
  expect(refresh.status, 'the refresh token is refused too').toBeGreaterThanOrEqual(400);
  const stillThere = await diary.get<Page<unknown>>('/api/connected-apps');
  expect(stillThere).toBeTruthy();
});
