// P10 (SPEC §2, §15 "Human presence"): nothing a script writes can appear as accepted without a
// person. Today the web client can only create manual and pasted interpretations (both accepted at
// once); `channel: mcp` (pending) arrives with M4. Pending and rejected items can already exist through
// a mirror import, so that is how this suite plants them and checks they never show.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Diary, expect, openApp, PASSPHRASE, type ReadingDetail, test } from '../fixtures.js';
import { horseshoeBody } from '../harness/data.js';
import { newDataDir, removeDir, seshatctl, startServer } from '../harness/server.js';

const paste = (body: string) => ({
  channel: 'paste',
  author: { provider: 'local', model: 'e2e-model' },
  body_markdown: body,
});

test('the API takes only human channels, and both are accepted at once', async ({
  page,
  diary,
}) => {
  const { reading } = await diary.createReading(horseshoeBody());
  const url = `/api/readings/${reading.id}/interpretations`;

  const mcp = await diary.raw('POST', url, { channel: 'mcp', body_markdown: 'From a script.' });
  expect(mcp.status(), 'channel mcp is not creatable here').toBe(422);
  const forged = await diary.raw('POST', url, { ...paste('Forged.'), status: 'accepted' });
  expect(forged.status(), 'a client cannot choose the status').toBe(422);

  const manual = await diary.send<{ interpretation: { id: string; status: string } }>('POST', url, {
    channel: 'manual',
    body_markdown: 'My own reading.',
  });
  const pasted = await diary.send<{ interpretation: { status: string } }>(
    'POST',
    url,
    paste('A reply.'),
  );
  expect([manual.interpretation.status, pasted.interpretation.status]).toEqual([
    'accepted',
    'accepted',
  ]);
  const patched = await diary.raw('PATCH', `/api/interpretations/${manual.interpretation.id}`, {
    status: 'rejected',
  });
  expect(patched.status(), 'status cannot be changed by PATCH').toBe(422);

  await openApp(page, `/readings/${reading.id}`);
  await expect(page.getByText('My own reading.')).toBeVisible();
  await expect(page.getByText('A reply.')).toBeVisible();
});

test('pending and rejected interpretations never show in the reading, search, bundles or compare', async ({
  page,
  diary,
  server,
  playwright,
}) => {
  const { reading } = await diary.createReading(horseshoeBody());
  const url = `/api/readings/${reading.id}/interpretations`;
  await diary.send('POST', url, paste('acceptedmarker: the accepted reply.'));
  const pending = await diary.send<{ interpretation: { id: string } }>(
    'POST',
    url,
    paste('pendingmarker text'),
  );
  const rejected = await diary.send<{ interpretation: { id: string } }>(
    'POST',
    url,
    paste('rejectedmarker text'),
  );
  await diary.send('POST', '/api/mirror/export', {});
  await server.stop();

  // Turn two of the three into what an MCP client would have left: pending, and one already rejected.
  const journal = join(server.dataDir, 'mirror/journal/2026');
  const file = join(journal, readdirSync(journal)[0] as string);
  const mark = (text: string, id: string, status: string) =>
    text.replace(
      new RegExp(`(<!-- interpretation id=${id} [^>]*?)channel=paste status=accepted`),
      `$1channel=mcp status=${status}`,
    );
  const original = readFileSync(file, 'utf8');
  const edited = mark(
    mark(original, pending.interpretation.id, 'pending'),
    rejected.interpretation.id,
    'rejected',
  );
  expect(edited, 'both markers were rewritten').not.toBe(original);
  expect(edited.match(/status=(pending|rejected)/g)).toHaveLength(2);
  writeFileSync(file, edited);

  const fresh = await newDataDir();
  await seshatctl(['import', 'mirror', join(server.dataDir, 'mirror')], fresh);
  const second = await startServer({ dataDir: fresh });
  const api = await playwright.request.newContext({ baseURL: second.url });
  try {
    const again = new Diary(api, second.url);
    await again.setup();
    const detail = await again.get<ReadingDetail>(`/api/readings/${reading.id}`);
    expect(detail.interpretations.map((i) => i.body_markdown)).toEqual([
      'acceptedmarker: the accepted reply.',
    ]);
    const list = await again.get<{ body_markdown: string }[]>(
      `/api/readings/${reading.id}/interpretations`,
    );
    expect(list.map((i) => i.body_markdown)).toEqual(['acceptedmarker: the accepted reply.']);
    for (const word of ['pendingmarker', 'rejectedmarker']) {
      const found = await again.get<{ readings: { items: unknown[] } }>(`/api/search?q=${word}`);
      expect(found.readings.items, `search for ${word}`).toEqual([]);
    }
    const bundle = await again.send<{ markdown: string }>(
      'POST',
      `/api/readings/${reading.id}/bundle-preview`,
      {
        variant: 'continue',
        question: 'And now?',
      },
    );
    expect(bundle.markdown).toContain('acceptedmarker');
    expect(bundle.markdown).not.toMatch(/pendingmarker|rejectedmarker/);

    // The person's own view, logged in through the page.
    await page.goto(second.url);
    await page.getByLabel('Passphrase').fill(PASSPHRASE);
    await page.getByRole('button', { name: 'Open diary' }).click();
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeAttached();
    await openApp(page, `${second.url}/readings/${reading.id}`);
    await expect(page.getByText('acceptedmarker', { exact: false })).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/pendingmarker|rejectedmarker/);
    await page.goto(`${second.url}/readings/${reading.id}/compare`);
    await expect(page.locator('main')).not.toContainText(/pendingmarker|rejectedmarker/);
  } finally {
    await api.dispose();
    await second.stop();
    await removeDir(fresh);
  }
});
