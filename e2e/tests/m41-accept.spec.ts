// Accepting a proposed interpretation needs a confirm step (decision 15). Cancel leaves it pending, Accept makes
// it the record, and both ways in ("Accept as it is" and "Edit, then accept") ask first. Reject keeps its own confirm.
import { expect, openApp, type ReadingDetail, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { AUTHOR, callTool, reply } from '../harness/m4.js';

test.use({ oauth: true });

test('Cancel leaves the proposal pending; Accept says what happened and only then is it the record', async ({
  page,
  diary,
  server,
}) => {
  const origin = server.url;
  const { reading } = await diary.createReading(
    readingBody({ question: 'Where should I put my energy?' }),
  );
  const made = await diary.send<{ token: string }>('POST', '/api/connected-apps/local-tokens', {
    name: 'Proposer',
    scopes: ['interpretations:write'],
  });
  for (const word of ['ALPHAWORD', 'BETAWORD']) {
    const added = await callTool(origin, made.token, 'add_interpretation', {
      reading_id: reading.id,
      body_markdown: reply(`A calm view. ${word}`, 'A decision becomes clearer.'),
      author: AUTHOR,
    });
    expect(added.isError, added.text).toBe(false);
  }
  const record = () => diary.get<ReadingDetail>(`/api/readings/${reading.id}`);

  const queue = await diary.get<{ items: { id: string; body_markdown: string }[] }>('/api/pending');
  const card = (word: string) =>
    page.locator(
      `article[aria-labelledby="pi-${queue.items.find((i) => i.body_markdown.includes(word))?.id}-h"]`,
    );
  await openApp(page, '/pending');
  const items = page.getByRole('article');
  await expect(items).toHaveCount(2);

  // ---- Accept as it is: the dialog says what will happen; Cancel changes nothing ----
  const first = card('ALPHAWORD');
  const accept = first.getByRole('button', { name: /^Accept as it is/ });
  await accept.click();
  const dialog = page.getByRole('dialog', { name: 'Accept this interpretation?' });
  await expect(dialog).toContainText(
    'The text is added to the reading “Where should I put my energy?”',
  );
  await expect(dialog).toContainText('labelled as written by Claude E2E, sent by Proposer');
  await expect(dialog).toContainText(
    'One prediction and its check-in are created from its structured part.',
  );
  await expect(dialog).toContainText('it appears in search, exports and statistics');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(accept).toBeFocused();
  expect((await record()).interpretations).toEqual([]);
  expect((await record()).predictions).toEqual([]);
  expect((await diary.get<{ count: number }>('/api/pending/count')).count).toBe(2);
  await expect(items).toHaveCount(2);

  // ---- Edit, then accept: asks too, and Cancel keeps the edit ----
  const second = card('BETAWORD');
  await second.getByRole('button', { name: /^Edit, then accept/ }).click();
  await second
    .getByRole('textbox', { name: 'Text of the interpretation' })
    .fill('Trimmed. EDITEDWORD');
  await second.getByRole('button', { name: 'Accept the edited text' }).click();
  const edited = page.getByRole('dialog', { name: 'Accept this interpretation?' });
  await expect(edited).toContainText('The text as you edited it is added to the reading');
  await edited.getByRole('button', { name: 'Cancel' }).click();
  await expect(second.getByRole('textbox', { name: 'Text of the interpretation' })).toHaveValue(
    'Trimmed. EDITEDWORD',
  );
  expect((await diary.get<{ count: number }>('/api/pending/count')).count).toBe(2);

  // ---- Reject keeps its own confirm ----
  await second.getByRole('button', { name: 'Cancel' }).click();
  await second.getByRole('button', { name: /^Reject/ }).click();
  await expect(page.getByRole('dialog', { name: 'Reject this interpretation?' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

  // ---- Accept: confirmed, then it is the record ----
  await accept.click();
  await page
    .getByRole('dialog', { name: 'Accept this interpretation?' })
    .getByRole('button', { name: 'Accept', exact: true })
    .click();
  await expect(
    page.getByText(
      /Accepted\. It is now part of the reading, labelled as written by Claude E2E, sent by Proposer\. One prediction and its check-in were created\./,
    ),
  ).toBeVisible();
  const after = await record();
  expect(after.interpretations).toHaveLength(1);
  expect(after.interpretations[0]).toMatchObject({ status: 'accepted', channel: 'mcp' });
  expect(after.predictions).toHaveLength(1);
  await expect(items).toHaveCount(1);
  expect((await diary.get<{ count: number }>('/api/pending/count')).count).toBe(1);
});
