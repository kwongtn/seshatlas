// SPEC §14.3 / §15 "Mirror: export → wipe → import → identical bundle hashes". The mirror is written
// from Settings, the server stops, a new empty data dir is rebuilt with `seshatctl import mirror`, and
// a server on it answers with the same readings and the same bundle hashes.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  Diary,
  expect,
  NAME,
  openApp,
  PASSPHRASE,
  type ReadingDetail,
  SETUP_CODE,
  test,
} from '../fixtures.js';
import { horseshoeBody, readingBody } from '../harness/data.js';
import { E2E_ASSETS } from '../harness/paths.js';
import { newDataDir, removeDir, seshatctl, startServer } from '../harness/server.js';
import { answerFirstRun } from '../harness/ui.js';

const TRAILER = `Reading text.

\`\`\`json
{ "seshatlas_trailer": 1, "summary": "Wait a week.", "predictions": [{ "text": "News arrives.", "horizon": { "kind": "relative", "relative": "2-3 weeks" } }] }
\`\`\``;

/** What must survive the round trip: every reading as the API shows it, and its bundle hash. */
async function snapshot(diary: Diary, ids: string[]) {
  const out: Record<string, { detail: ReadingDetail; hash: string }> = {};
  for (const id of ids) {
    const detail = await diary.get<ReadingDetail>(`/api/readings/${id}`);
    const bundle = await diary.send<{ bundle_hash: string }>(
      'POST',
      `/api/readings/${id}/bundle-preview`,
      {},
    );
    out[id] = { detail, hash: bundle.bundle_hash };
  }
  return out;
}

test('the mirror written from Settings rebuilds an empty install with identical readings and bundle hashes', async ({
  page,
  diary,
  server,
  playwright,
}) => {
  const a = await diary.createReading(horseshoeBody({ tags: ['work'] }));
  const b = await diary.createReading(
    readingBody({
      question: '下周的面试顺利吗？',
      tags: ['work'],
      occurred_at: '2026-10-20T08:00:00+08:00',
    }),
  );
  await diary.upload(a.reading.id, {
    name: 'spread.jpg',
    mimeType: 'image/jpeg',
    buffer: readFileSync(join(E2E_ASSETS, 'photo-with-gps.jpg')),
  });
  const exported = await diary.send<{ id: string }>(
    'POST',
    `/api/readings/${a.reading.id}/exports`,
    {
      destination: 'clipboard',
      format: 'markdown',
    },
  );
  const { interpretation } = await diary.send<{ interpretation: { id: string } }>(
    'POST',
    `/api/readings/${a.reading.id}/interpretations`,
    {
      channel: 'paste',
      author: { provider: 'anthropic', model: 'claude-e2e' },
      body_markdown: TRAILER,
      export_record_id: exported.id,
    },
  );
  void interpretation;
  await diary.send('PATCH', `/api/readings/${b.reading.id}`, {
    question: '下周的面试会顺利吗？',
    reason: 'typo',
    expected_revision: 1,
  });
  const ids = [a.reading.id, b.reading.id];
  const before = await snapshot(diary, ids);

  await openApp(page, '/settings');
  await page.getByRole('button', { name: 'Write the mirror now' }).click();
  await expect(page.getByText(/^Mirror written/)).toBeVisible();

  // Wipe: stop the server and rebuild a brand-new data dir from the mirror alone.
  await server.stop();
  const fresh = await newDataDir();
  await seshatctl(['import', 'mirror', join(server.dataDir, 'mirror')], fresh);
  const second = await startServer({ dataDir: fresh });
  const api = await playwright.request.newContext({ baseURL: second.url });
  try {
    // The imported diary has no passphrase yet: setup sets one and keeps everything else.
    await page.goto(second.url);
    await page.getByLabel('Your name').fill(NAME);
    await page.getByLabel('Passphrase', { exact: true }).fill(PASSPHRASE);
    await page.getByLabel('Type it again').fill(PASSPHRASE);
    await page.getByLabel('Setup code').fill(SETUP_CODE);
    await page.getByRole('button', { name: 'Create my diary' }).click();
    await answerFirstRun(page);
    await expect(page.getByRole('link', { name: /Project Lighthouse/ })).toBeVisible();

    const again = new Diary(api, second.url);
    await again.login();
    const after = await snapshot(again, ids);
    for (const id of ids) {
      expect(after[id]?.hash, `bundle hash of ${id}`).toBe(before[id]?.hash);
      expect(after[id]?.detail, `reading ${id}`).toEqual(before[id]?.detail);
    }
    await page.goto(`${second.url}/readings/${a.reading.id}`);
    await expect(page.getByText('Wait a week.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open photo 1' }).locator('img')).toBeVisible();
  } finally {
    await api.dispose();
    await second.stop();
    await removeDir(fresh);
  }
});

test('context snapshots (lunar date, moon) survive the mirror round trip', async ({
  diary,
  server,
  playwright,
}) => {
  const { reading } = await diary.createReading(horseshoeBody());
  const before = await diary.get<ReadingDetail>(`/api/readings/${reading.id}`);
  expect(before.reading.context_snapshots).not.toEqual([]);
  await diary.send('POST', '/api/mirror/export', {});
  await server.stop();
  const fresh = await newDataDir();
  await seshatctl(['import', 'mirror', join(server.dataDir, 'mirror')], fresh);
  const second = await startServer({ dataDir: fresh });
  const api = await playwright.request.newContext({ baseURL: second.url });
  try {
    const again = new Diary(api, second.url);
    await again.setup();
    const after = await again.get<ReadingDetail>(`/api/readings/${reading.id}`);
    expect(after.reading.context_snapshots).toEqual(before.reading.context_snapshots);
  } finally {
    await api.dispose();
    await second.stop();
    await removeDir(fresh);
  }
});
