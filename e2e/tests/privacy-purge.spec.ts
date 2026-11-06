// Purging a person who is in the diary's readings (ADR-0024, owner decisions 7 and 8): a person made in
// the form, @mentioned in two readings (one as the querent, one edited so a revision holds the name),
// then deleted forever with a placeholder and the scrub. The readings, the revision, search and the
// export show the placeholder and nowhere the name. A second flow picks "anonymous" for a reader.
import { expect, openApp, type ReadingDetail, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';

const NAME = 'Mina Ongwerre';
const ALIAS = 'Minnie';

test('purge with a placeholder and the scrub: readings, revisions and the export lose the name', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);

  // 1. A person, made in the form, with an alias.
  await openApp(page, '/entities/new');
  await page.getByLabel('Name', { exact: true }).fill(NAME);
  const alias = page.getByRole('textbox', { name: 'Aliases' });
  await alias.fill(ALIAS);
  await alias.press('Enter');
  await expect(page.getByRole('button', { name: `Remove ${ALIAS}` })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/entities\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').at(-1) as string;

  // 2. Two readings that name her: one as the querent (and mentioned in the notes), one that is edited
  // so that revision 1 keeps the name as written.
  const first = await diary.createReading(
    readingBody({
      question: `Is @${NAME} ready to move?`,
      context_notes: `${ALIAS} said yes twice.`,
      querent: { type: 'entity', id },
    }),
  );
  const second = await diary.createReading(
    readingBody({
      question: `Does @${ALIAS} want the job?`,
      occurred_at: '2026-10-30T20:00:00+08:00',
    }),
  );
  await diary.send('PATCH', `/api/readings/${second.reading.id}`, {
    expected_revision: second.reading.revision,
    question: `Does @${ALIAS} still want the job?`,
    reason: `Asked about ${NAME} again`,
  });
  await diary.send('POST', `/api/readings/${first.reading.id}/interpretations`, {
    channel: 'manual',
    body_markdown: `${NAME} should wait a week.`,
  });

  // 3. Trash her, then delete forever. The dry run says what will change before anything is typed.
  await page.getByRole('button', { name: 'Move to trash' }).click();
  await expect(page.getByRole('button', { name: 'Restore' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete forever' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete forever' });
  // Revisions: the first reading's revision 1 (querent and question), the second reading's two.
  await expect(dialog).toContainText(/This will change 2 readings and 3 earlier revisions/);
  await expect(dialog).toContainText('1 reading has them as the querent.');
  const confirm = dialog.getByRole('button', { name: 'Delete forever' });
  await dialog.getByLabel('Short id').fill(id.slice(0, 8));
  // The replacement is a required choice: nothing is picked for you.
  await expect(dialog).toContainText('Choose one to continue.');
  await expect(confirm).toBeDisabled();
  const placeholder = dialog.getByRole('radio', { name: /^A placeholder: [0-9a-f]{8}$/ });
  await expect(placeholder).toHaveAccessibleDescription(/pseudonymisation, not anonymity/);
  await expect(
    dialog.getByRole('radio', { name: 'The word “anonymous”' }),
  ).toHaveAccessibleDescription(/Cannot be linked across readings/);
  const label = await dialog.locator('label', { hasText: 'A placeholder:' }).textContent();
  const code = (label ?? '').replace('A placeholder:', '').trim();
  expect(code).toMatch(/^[0-9a-f]{8}$/);
  await dialog.locator('label', { hasText: 'A placeholder:' }).click();
  await expect(placeholder).toBeChecked();

  // Mentions are on by default; plain names are a choice and change the counts.
  const mentions = dialog.getByRole('checkbox', { name: /^Replace “@/ });
  const plain = dialog.getByRole('checkbox', { name: /^Also replace the name and aliases/ });
  await expect(mentions).toBeChecked();
  await expect(plain).not.toBeChecked();
  await plain.check();
  await expect(dialog).toContainText('This will change 2 readings and 3 earlier revisions.');
  await expect(dialog).toContainText('1 interpretation (written or pasted) is edited.');
  await expect(dialog).toContainText('rewrites history');
  await expect(confirm).toBeEnabled();
  await confirm.click();

  await expect(dialog).toContainText(`Deleted ${NAME} forever.`);
  await expect(dialog).toContainText(`your readings now show ${code}`);
  await expect(dialog).toContainText('2 readings rewritten');
  await expect(dialog).toContainText('3 earlier revisions rewritten');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page).toHaveURL(/\/entities$/);

  // 4. The readings, the revisions and search show the placeholder and not the name.
  const one = await diary.get<
    ReadingDetail & { reading: { querent: unknown; context_notes: string } }
  >(`/api/readings/${first.reading.id}`);
  expect(one.reading.question).toBe(`Is @${code} ready to move?`);
  expect(one.reading.context_notes).toBe(`${code} said yes twice.`);
  expect(one.reading.querent).toEqual({ type: 'anonymous', label: code });
  expect(one.interpretations[0]?.body_markdown).toBe(`${code} should wait a week.`);
  const revisions = await diary.get<{ reason: string | null; snapshot: { question: string } }[]>(
    `/api/readings/${second.reading.id}/revisions`,
  );
  expect(revisions.map((r) => r.snapshot.question)).toEqual([
    `Does @${code} want the job?`,
    `Does @${code} still want the job?`,
  ]);
  expect(revisions[1]?.reason).toBe(`Asked about ${code} again`);
  for (const q of [NAME, ALIAS]) {
    const found = await diary.get<{ items: unknown[] }>(`/api/readings?q=${encodeURIComponent(q)}`);
    expect(found.items, q).toEqual([]);
  }
  expect((await diary.get<{ items: unknown[] }>(`/api/readings?q=${code}`)).items).toHaveLength(2);

  // 5. What the person sees, and what would leave: the page, and an export with no redaction at all.
  await openApp(page, `/readings/${first.reading.id}`);
  await expect(page.getByRole('main')).toContainText(`Is @${code} ready to move?`);
  await expect(page.getByRole('main')).not.toContainText(NAME);
  await expect(page.getByRole('main')).toContainText(`For ${code}`);
  const exported = await diary.send<{ content: string }>(
    'POST',
    `/api/readings/${first.reading.id}/exports`,
    { destination: 'clipboard' },
  );
  expect(exported.content).toContain(code);
  expect(exported.content).not.toContain(NAME);
  expect(exported.content).not.toContain(ALIAS);

  // 6. The person is gone, and the audit trail keeps counts only.
  expect((await diary.raw('GET', `/api/entities/${id}`)).status()).toBe(404);
});

test('purge as anonymous: the reader is anonymous, never the owner', async ({ page, diary }) => {
  const mentor = await diary.send<{ id: string }>('POST', '/api/entities', {
    type: 'person',
    name: 'Oriel Mentor',
    aliases: ['Oriel'],
  });
  const { reading } = await diary.createReading(
    readingBody({ question: 'What should I focus on?', reader: { type: 'entity', id: mentor.id } }),
  );
  await diary.send('DELETE', `/api/entities/${mentor.id}`);

  await openApp(page, `/entities/${mentor.id}`);
  await page.getByRole('button', { name: 'Delete forever' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete forever' });
  await expect(dialog).toContainText('1 reading has them as the reader.');
  await dialog.locator('label', { hasText: 'The word “anonymous”' }).click();
  await dialog.getByLabel('Short id').fill(mentor.id.slice(0, 8));
  await dialog.getByRole('button', { name: 'Delete forever' }).click();
  await expect(dialog).toContainText('Deleted Oriel Mentor forever.');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  const after = await diary.get<{ reading: { reader: unknown } }>(`/api/readings/${reading.id}`);
  expect(after.reading.reader).toEqual({ type: 'anonymous', label: 'anonymous' });
  await openApp(page, `/readings/${reading.id}`);
  await expect(page.getByText('Read by anonymous')).toBeVisible();
  // The reading still edits: the stored anonymous reader passes validation.
  await diary.send('PATCH', `/api/readings/${reading.id}`, {
    expected_revision: reading.revision,
    context_notes: 'a later note',
  });
});
