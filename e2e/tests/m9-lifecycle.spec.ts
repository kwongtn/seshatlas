// M9 lifecycle (docs/handoffs/m9-contracts.md sections 6 to 9 and 11, items 2 and 4): retention lists who is due and deletes nothing;
// subject access hands the client a zip written for them (contact in clear, other people's names replaced); delete takes two steps and
// leaves nothing of the client in the database file, only the tombstone and the audit. Real browser, real server, real file bytes.
import { readFile } from 'node:fs/promises';
import { expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import {
  backdateEntity,
  dbBytes,
  dbRows,
  enableProfessional,
  makeClient,
  SUBJECT,
  seedSubject,
  unzipText,
} from '../harness/m9.js';

interface Retention {
  due: { entity_id: string; name: string; purge_after_months: number; due_on: string }[];
  upcoming: { entity_id: string; name: string }[];
}

test('retention: a client past its policy is listed and nothing is deleted by itself', async ({
  page,
  diary,
  server,
}) => {
  await enableProfessional(diary);
  // Due: a policy of one month, last contact in June (a session; the reference date is the latest of it and when the client was made).
  const due = await makeClient(diary, 'Dora Due', { client: { purge_after_months: 1 } });
  backdateEntity(server, due.id, '2026-05-01T09:00:00.000Z');
  await diary.createReading(
    readingBody({
      occurred_at: '2026-06-15T10:00:00+08:00',
      querent: { type: 'entity', id: due.id },
      question: 'An old session',
    }),
  );
  // Upcoming: made today with a policy of one month, so due within 60 days. Never: no policy at all.
  const soon = await makeClient(diary, 'Fiona Fresh', { client: { purge_after_months: 1 } });
  const never = await makeClient(diary, 'Nora Never');

  const retention = await diary.get<Retention>('/api/clients/retention');
  expect(retention.due.map((r) => r.entity_id)).toEqual([due.id]);
  expect(retention.due[0]).toMatchObject({
    name: 'Dora Due',
    purge_after_months: 1,
    due_on: '2026-07-15',
  });
  expect(retention.upcoming.map((r) => r.entity_id)).toEqual([soon.id]);

  // The clients page shows the two lists quietly, and "Review" opens the client.
  await openApp(page, '/clients');
  const banner = page.getByRole('region', { name: 'Clients to review' });
  await expect(banner).toContainText('Seshatlas never deletes anything by itself');
  await expect(banner.getByRole('heading', { name: 'Due now' })).toBeVisible();
  await expect(banner.getByRole('heading', { name: 'Due within 60 days' })).toBeVisible();
  await expect(banner).toContainText('Dora Due');
  await expect(banner).toContainText('Review by Jul 15, 2026');
  await expect(banner).toContainText('Fiona Fresh');
  await expect(banner).not.toContainText('Nora Never');
  // The same list sits in Settings, under the switch.
  await openApp(page, '/settings#professional');
  await expect(page.getByRole('region', { name: 'Clients to review' })).toContainText('Dora Due');

  await openApp(page, '/clients');
  await page.getByRole('link', { name: 'Review Dora Due' }).click();
  await expect(page).toHaveURL(new RegExp(`/entities/${due.id}$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Dora Due' })).toBeVisible();

  // Nothing was deleted, trashed or changed: all three clients are live, and the list is the same.
  const live = await diary.get<{ items: { id: string }[] }>('/api/entities?is_client=true');
  expect(live.items.map((i) => i.id).sort()).toEqual([due.id, soon.id, never.id].sort());
  expect(await diary.get<Retention>('/api/clients/retention')).toEqual(retention);
  expect(dbRows(server, "SELECT 1 FROM tombstones WHERE record_type = 'entity'")).toEqual([]);
  // The reminder follows the setting: with Professional off the banner is not drawn.
  await diary.updateSettings({
    professional: { enabled: false, practitioner_name: null, disclaimers: [] },
  });
  await openApp(page, '/clients');
  await expect(page.getByText('Professional is off', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Clients to review' })).toHaveCount(0);
});

test('subject access: the zip holds what the contract lists, the contact in clear, other people replaced', async ({
  page,
  diary,
}) => {
  const ids = await seedSubject(diary);

  await openApp(page, `/entities/${ids.clientId}`);
  const card = page.getByRole('region', { name: 'Subject access' });
  await expect(card).toContainText('A zip file written for Sam Subject');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    card.getByRole('link', { name: 'Download everything about Sam Subject (.zip)' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^seshatlas-subject-[0-9a-f]{8}\.zip$/);
  const path = await download.path();
  const files = unzipText(await readFile(path));

  // Contract section 7: exactly these entries (no photo was added, so no attachments/).
  expect(Object.keys(files).sort()).toEqual(
    [
      'README.txt',
      'audit.csv',
      'client.yaml',
      'consent-texts/v1.md',
      `readings/${ids.sessionId}.md`,
      `readings/${ids.sessionId}.yaml`,
      `reports/${ids.reportId}.html`,
    ].sort(),
  );
  // The contact leaves in clear, here and nowhere else; the ciphertext never does.
  expect(files['client.yaml']).toContain(SUBJECT.contact);
  expect(files['client.yaml']).toContain(SUBJECT.intake);
  expect(files['client.yaml']).toMatch(/text_version: 1/);
  for (const [name, text] of Object.entries(files))
    expect(text, `${name} must not hold the ciphertext`).not.toContain('enc:v1:');
  expect(files['consent-texts/v1.md']).toContain(SUBJECT.consentText);
  expect(files['audit.csv']).toContain('consent');

  // Another person, not linked to the client, is replaced by their pseudonym: name and alias. The client and the linked person stay.
  const reading = files[`readings/${ids.sessionId}.md`] ?? '';
  expect(reading).toContain(SUBJECT.name);
  expect(reading).toContain(SUBJECT.linked);
  expect(reading).toContain(ids.outsiderPseudonym);
  const everything = Object.values(files).join('\n');
  expect(everything).not.toContain(SUBJECT.outsider);
  expect(everything).not.toMatch(new RegExp(`\\b${SUBJECT.outsiderAlias}\\b`));
  // The report is a script-free standalone page.
  const html = files[`reports/${ids.reportId}.html`] ?? '';
  expect(html).toContain(SUBJECT.name);
  expect(html).not.toMatch(/<script/i);
  expect(html).not.toContain(SUBJECT.outsider);
  expect(files['README.txt']?.length).toBeGreaterThan(50);

  // The download is itself recorded: the audit card on the client's page and the API name it.
  await page.reload();
  await expect(page.getByRole('region', { name: 'Access and activity' })).toContainText(
    'Everything about this person was downloaded.',
  );
  const audit = await diary.get<{ items: { kind: string }[] }>(
    `/api/entities/${ids.clientId}/audit`,
  );
  expect(audit.items.map((i) => i.kind)).toEqual(
    expect.arrayContaining(['subject_export', 'report', 'consent']),
  );
});

test('delete: two steps, the report count is said, and nothing of the client remains in the database file', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(120_000);
  const ids = await seedSubject(diary);

  // Before: the contact is ciphertext, the name and notes are in the file (so the scan below is not an empty one).
  const before = await dbBytes(server);
  expect(before.includes('enc:v1:')).toBe(true);
  expect(before.includes(SUBJECT.contact)).toBe(false);
  expect(before.includes(SUBJECT.name)).toBe(true);
  expect(before.includes(SUBJECT.intake)).toBe(true);
  expect(before.includes(SUBJECT.booking)).toBe(true);

  // Step 1: the trash. Nothing is deleted yet; the card says what the second step does.
  await openApp(page, `/entities/${ids.clientId}`);
  const card = page.getByRole('region', { name: 'Subject access' });
  await expect(card).toContainText('every report made for them');
  await card.getByRole('button', { name: 'Move to trash' }).click();
  await expect(card.getByText('Sam Subject is in the trash.')).toBeVisible();
  expect((await diary.raw('GET', `/api/entities/${ids.clientId}`)).status()).toBe(200);
  expect(
    (await diary.get<{ items: unknown[] }>(`/api/readings/${ids.sessionId}/reports`)).items,
  ).toHaveLength(1);

  // Step 2: the purge dialog says that the reports go whatever is chosen below, and what happens to the session's text.
  await card.getByRole('button', { name: 'Delete forever' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete forever' });
  await expect(dialog).toContainText(
    '1 report made for this client is deleted, whatever you choose below.',
  );
  await expect(dialog).toContainText(
    'A session’s summary and booking reference are rewritten only when a rewrite option below is on.',
  );
  const confirm = dialog.getByRole('button', { name: 'Delete forever' });
  await dialog.getByLabel('Short id').fill(ids.clientId.slice(0, 8));
  await expect(confirm).toBeDisabled();
  const label = await dialog.locator('label', { hasText: 'A placeholder:' }).textContent();
  const code = (label ?? '').replace('A placeholder:', '').trim();
  expect(code).toMatch(/^[0-9a-f]{8}$/);
  await dialog.locator('label', { hasText: 'A placeholder:' }).click();
  await dialog.getByRole('checkbox', { name: /^Also replace the name and aliases/ }).check();
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(dialog).toContainText('Deleted Sam Subject forever.');
  await expect(dialog).toContainText('1 report deleted');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  // The client, its reports and its consent are gone; the answers are the same as for an id that never existed.
  expect((await diary.raw('GET', `/api/entities/${ids.clientId}`)).status()).toBe(404);
  expect((await diary.raw('GET', `/api/reports/${ids.reportId}`)).status()).toBe(404);
  expect(
    (await diary.get<{ items: unknown[] }>(`/api/readings/${ids.sessionId}/reports`)).items,
  ).toEqual([]);
  // The session stays as a reading, its text rewritten by the choice made (the placeholder, not the name).
  const after = await diary.get<{
    reading: {
      querent: { type: string; label: string };
      question: string;
      session: { client_visible_summary: string; booking_ref: string };
    };
  }>(`/api/readings/${ids.sessionId}`);
  expect(after.reading.querent).toEqual({ type: 'anonymous', label: code });
  expect(after.reading.session.client_visible_summary).toBe(`${code} should rest before the move.`);
  expect(after.reading.session.booking_ref).toBe(`booking ${code} 4711`);
  expect(after.reading.question).not.toContain(SUBJECT.name);

  // The tombstone and the audit row stay; the database file holds no byte of the client.
  expect(dbRows(server, "SELECT record_id FROM tombstones WHERE record_type = 'entity'")).toEqual([
    { record_id: ids.clientId },
  ]);
  expect(
    dbRows(server, "SELECT 1 AS n FROM audit_events WHERE action = 'entity.purge'"),
  ).toHaveLength(1);
  const bytes = await dbBytes(server);
  for (const gone of [
    SUBJECT.name,
    SUBJECT.alias,
    SUBJECT.contact,
    SUBJECT.intake,
    SUBJECT.booking,
    'Sam Subject should rest',
  ])
    expect(bytes.includes(gone), `db.sqlite still holds "${gone}"`).toBe(false);
  expect(bytes.includes('enc:v1:'), 'the contact ciphertext went with the row').toBe(false);
  // The other people were not touched.
  expect(bytes.includes(SUBJECT.linked)).toBe(true);
  expect(bytes.includes(SUBJECT.outsider)).toBe(true);
});
