// Privacy and P10 for the M5 methods (SPEC §2, §11): a name typed as @Name never reaches a pseudonymised bundle
// (the Method facts section included), an agent's pending text on a method reading is in no bundle, search or
// facts, and the consent gate still stops a client's name leaving through a method reading.
import { expect, openApp, type ReadingDetail, test } from '../fixtures.js';
import { AUTHOR, callTool, reply } from '../harness/m4.js';
import { ichingBody, lenormandBody } from '../harness/m5.js';

test.use({ oauth: true });

interface Person {
  id: string;
  pseudonym: string;
}

const person = (diary: import('../fixtures.js').Diary, body: Record<string, unknown>) =>
  diary.send<Person>('POST', '/api/entities', { type: 'person', ...body });

test('a Lenormand reading that names @Mira Okafor leaves with a pseudonym, the Method facts included', async ({
  page,
  context,
  diary,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const mira = await person(diary, { name: 'Mira Okafor', aliases: ['Mira'] });
  const { reading } = await diary.createReading(
    lenormandBody(
      3,
      'lenormand-box-9',
      [1, 2, 3, 4, 28, 6, 7, 8, 9],
      {
        question: 'Does @Mira Okafor stay? Mira asked twice.',
        context_notes: 'Mira said it over tea.',
        mentions: [mira.id],
      },
      28,
    ),
  );

  await openApp(page, `/readings/${reading.id}/export`);
  await page.getByLabel('Redaction', { exact: true }).selectOption('pseudonymize');
  await expect(page.getByText(`appears as “${mira.pseudonym}”`)).toBeVisible();
  const preview = page.getByRole('region', { name: 'Preview' }).locator('pre');
  await expect(preview).toContainText('## Method facts');
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.getByText('Copied. The export is recorded.')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('## Method facts');
  expect(copied).toContain('Significator: Man [r2c2]');
  expect(copied).toContain(mira.pseudonym);
  expect(copied).not.toMatch(/Okafor|Mira/);
  // What the preview showed is what was copied (and neither has the name).
  expect(await preview.textContent()).not.toMatch(/Okafor|Mira/);
});

test('the same holds for an I Ching reading, through every export route', async ({ diary }) => {
  const mira = await person(diary, { name: 'Mira Okafor', aliases: ['Mira'] });
  const { reading } = await diary.createReading(
    ichingBody([7, 8, 9, 6, 7, 8], {
      question: 'Should @Mira Okafor wait for Mira?',
      cast: { technique: 'yarrow', lines: [7, 8, 9, 6, 7, 8], note: 'Cast with Mira present.' },
      mentions: [mira.id],
    }),
  );
  const preview = await diary.send<{ markdown: string }>(
    'POST',
    `/api/readings/${reading.id}/bundle-preview`,
    { redaction_profile: 'pseudonymize' },
  );
  const exported = await diary.send<{ content: string }>(
    'POST',
    `/api/readings/${reading.id}/exports`,
    { destination: 'clipboard', format: 'markdown', redaction_profile: 'pseudonymize' },
  );
  for (const text of [preview.markdown, exported.content]) {
    expect(text).toContain('## Method facts');
    expect(text).toContain(mira.pseudonym);
    expect(text).not.toMatch(/Okafor|Mira/);
  }
});

test('a pending interpretation from an agent is in no I Ching bundle, search or facts (P10)', async ({
  page,
  diary,
  server,
}) => {
  const origin = server.url;
  const mark = 'quuxpendingmark';
  const { reading } = await diary.createReading(ichingBody([9, 9, 9, 9, 9, 9])); // 1 -> 2
  const made = await diary.send<{ token: string }>('POST', '/api/connected-apps/local-tokens', {
    name: 'Proposer',
    scopes: ['interpretations:write', 'readings:read'],
  });
  const added = await callTool(origin, made.token, 'add_interpretation', {
    reading_id: reading.id,
    body_markdown: reply(`The ${mark} line speaks of waiting.`, 'A door opens.'),
    author: AUTHOR,
  });
  expect(added.isError, added.text).toBe(false);
  expect(added.text).toMatch(/pending/i);

  const detail = await diary.get<ReadingDetail & { facts: Record<string, unknown> | null }>(
    `/api/readings/${reading.id}`,
  );
  expect(detail.interpretations).toEqual([]);
  expect(detail.predictions).toEqual([]);
  expect(JSON.stringify(detail)).not.toContain(mark);
  expect(detail.facts).toMatchObject({ primary: { number: 1 }, relating: { number: 2 } });

  const bundle = await diary.send<{ markdown: string }>(
    'POST',
    `/api/readings/${reading.id}/bundle-preview`,
    {},
  );
  expect(bundle.markdown).toContain('## Method facts');
  expect(bundle.markdown).not.toContain(mark);
  const hits = await diary.get<{ readings: { items: unknown[] } }>(`/api/search?q=${mark}`);
  expect(hits.readings.items).toEqual([]);
  const viaApp = await callTool(origin, made.token, 'get_reading', {
    reading_id: reading.id,
    include: ['facts'],
  });
  expect(viaApp.text).not.toContain(mark);
  expect(viaApp.text).toContain('"number": 1');

  // Nor on the screens: the reading page, search, and the facts it shows.
  await openApp(page, `/readings/${reading.id}`);
  await expect(page.getByRole('region', { name: 'I Ching cast' })).toBeVisible();
  await expect(page.getByText(mark)).toHaveCount(0);
  await openApp(page, '/search');
  await page.getByRole('searchbox', { name: 'Search your diary' }).fill(mark);
  await expect(page.getByText(`Nothing found for “${mark}”`)).toBeVisible();
  // It is waiting for the owner, where only the owner can see it.
  await openApp(page, '/pending');
  await expect(page.getByText(mark)).toBeVisible();
});

test('the consent gate still refuses a client in a method reading, with nothing recorded', async ({
  page,
  diary,
}) => {
  const clara = await person(diary, {
    name: 'Clara Client',
    aliases: ['Clara'],
    relationship: 'client',
    privacy_class: 'client',
    is_client: true,
  });
  const { reading } = await diary.createReading(
    ichingBody([7, 8, 9, 6, 7, 8], {
      question: 'Should I tell @Clara Client about the move?',
      mentions: [clara.id],
    }),
  );
  await openApp(page, `/readings/${reading.id}/export`);
  const refused = page.getByRole('alert').filter({ hasText: 'Nothing was exported' });
  await expect(refused).toContainText('Clara Client is a client and has not agreed to LLM export.');
  await expect(refused).toContainText('no export was recorded');
  await expect(page.getByRole('button', { name: 'Copy', exact: true })).toBeDisabled();

  // The API says no too, whatever the redaction profile asked for.
  for (const redaction_profile of ['none', 'pseudonymize']) {
    const r = await diary.raw('POST', `/api/readings/${reading.id}/exports`, {
      destination: 'clipboard',
      format: 'markdown',
      redaction_profile,
    });
    expect(r.ok(), `export with ${redaction_profile}: ${r.status()}`).toBe(false);
  }
  expect(await diary.get<unknown[]>(`/api/readings/${reading.id}/exports`)).toEqual([]);
});
