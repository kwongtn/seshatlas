// M3 end to end (SPEC §9, §10.5, §16 M3): a person with aliases and a 农历 birth date, a reading that
// names them as querent and @mentions a client, the entity page, the consent gate refusing and then
// allowing a pseudonymised export, and "what has left the system".
import { expect, openApp, type ReadingDetail, test } from '../fixtures.js';
import { savedReadingId } from '../harness/ui.js';

test('person → reading with @mention → entity page → consent gate → pseudonymised export', async ({
  page,
  diary,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the clipboard (a Chromium permission)');
  test.setTimeout(120_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await diary.updateSettings({ default_spread_id: 'single-card' });
  const clara = await diary.send<{ id: string; pseudonym: string }>('POST', '/api/entities', {
    type: 'person',
    name: 'Clara Client',
    aliases: ['Clara'],
    relationship: 'client',
    privacy_class: 'client',
    is_client: true,
  });

  // 1. A person with aliases, born on a 农历 date in a leap month (2025 闰六月初一).
  await openApp(page, '/entities/new');
  await page.getByLabel('Name', { exact: true }).fill('Alex Tan');
  const alias = page.getByRole('textbox', { name: 'Aliases' });
  await alias.fill('Alex');
  await page.getByRole('button', { name: 'Add alias', exact: true }).click();
  await alias.fill('小亚');
  await alias.press('Enter');
  await expect(page.getByRole('button', { name: 'Remove 小亚' })).toBeVisible();
  await page.getByLabel('Relationship').fill('colleague');
  await page.getByRole('radio', { name: 'Lunar (农历)' }).check();
  await page.getByRole('spinbutton', { name: 'Year' }).fill('2025');
  await page.getByRole('combobox', { name: 'Month' }).selectOption('6');
  await page.getByRole('switch', { name: /闰月/ }).click();
  await page.getByRole('combobox', { name: 'Day' }).selectOption('1');
  await page.getByLabel('Time', { exact: true }).fill('09:30');
  // Converted live by the server: 闰六月初一 of 2025 is 25 July 2025.
  await expect(page.getByText(/= .*25.*2025.*\(公历\)/)).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/entities\/[0-9a-f-]{36}$/);
  const alexId = page.url().split('/').at(-1) as string;
  await expect(page.getByRole('heading', { level: 1, name: 'Alex Tan' })).toBeVisible();
  // Both stored dates: the 农历 as entered and the 公历 the server converted it to.
  const main = page.getByRole('main');
  await expect(main).toContainText('闰六月初一');
  await expect(main).toContainText(/25.*2025/);

  // 2. A reading for Alex that @mentions Clara, typed in the wizard and saved with Ctrl/Cmd+Enter.
  await openApp(page, '/readings/new');
  await expect(page.getByRole('combobox', { name: /^Card for/ })).toBeFocused();
  await page.keyboard.type('star');
  await page.keyboard.press('Enter');
  await page.getByRole('radio', { name: 'Alex Tan' }).check();
  const question = page.getByRole('textbox', { name: 'The question you asked' });
  await question.click();
  await question.pressSequentially('Should I tell @Cla');
  await expect(page.getByRole('option', { name: /Clara Client/ })).toBeVisible();
  await question.press('Enter');
  await question.pressSequentially('about the move?');
  await expect(question).toHaveValue('Should I tell @Clara Client about the move?');
  await expect(page.getByRole('button', { name: 'Remove Clara Client' })).toBeVisible();
  await expect(page.getByText(/^农历/).first()).toBeVisible();
  await question.press('ControlOrMeta+Enter');
  const readingId = await savedReadingId(page);
  const { reading } = await diary.get<ReadingDetail>(`/api/readings/${readingId}`);
  expect(reading.querent).toEqual({ type: 'entity', id: alexId });
  expect(reading.mentions).toContain(clara.id);

  // The reading names them, and shows its calendar and sky.
  await expect(page.getByRole('link', { name: 'For Alex Tan' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Clara Client' })).toBeVisible();
  const sky = page.getByRole('region', { name: 'Calendar and sky' });
  await expect(sky).toContainText(
    'Computed by lunar v1.0. This is a calculation, not an interpretation.',
  );
  await expect(sky).toContainText(
    'Computed by moon v1.0. This is a calculation, not an interpretation.',
  );

  // 3. Alex's page lists the reading and the lunar snapshot of the birth.
  await openApp(page, `/entities/${alexId}`);
  await expect(page.getByRole('region', { name: /^Readings/ })).toContainText(
    'Should I tell @Clara Client about the move?',
  );
  const charts = page.getByRole('region', { name: 'Derived charts' });
  await expect(charts).toContainText('闰六月初一');
  await expect(charts).toContainText('Computed by lunar v1.0');

  // 4. Clara is a client without consent: the export is refused, explained, and nothing is recorded.
  await openApp(page, `/readings/${readingId}/export`);
  const refused = page.getByRole('alert').filter({ hasText: 'Nothing was exported' });
  await expect(refused).toContainText('Clara Client is a client and has not agreed to LLM export.');
  await expect(refused).toContainText('no export was recorded');
  await expect(page.getByRole('button', { name: 'Copy', exact: true })).toBeDisabled();
  expect(await diary.get<unknown[]>(`/api/readings/${readingId}/exports`)).toEqual([]);

  // 5. Her consent, recorded on her page as her own statement.
  await refused.getByRole('link', { name: 'Record Clara Client’s consent' }).click();
  await expect(page).toHaveURL(new RegExp(`/entities/${clara.id}#consent$`));
  // The link lands on the consent line inside "In exports" with Change already open.
  const consent = page.locator('#consent');
  const change = consent.getByRole('button', { name: 'Change' });
  await expect(consent.getByRole('group', { name: 'No consent recorded' })).toBeVisible();
  await expect(change).toHaveAttribute('aria-expanded', 'true');
  await consent.getByRole('radio', { name: 'Agrees to LLM export' }).check();
  await consent.getByLabel('Note').fill('Agreed by email');
  await consent.getByRole('button', { name: 'Record consent' }).click();
  await expect(consent.getByRole('group', { name: 'Agreed to LLM export' })).toBeVisible();
  await expect(change).toHaveAttribute('aria-expanded', 'false');
  await expect(change).toBeFocused();
  await consent.getByRole('button', { name: 'History' }).click();
  await expect(consent.getByRole('list', { name: 'History' })).toContainText('Agreed by email');

  // 6. Export with pseudonyms: the clipboard holds the pseudonym, never the name or an alias.
  await openApp(page, `/readings/${readingId}/export`);
  await page.getByLabel('Redaction', { exact: true }).selectOption('pseudonymize');
  await expect(page.getByText(`appears as “${clara.pseudonym}”`)).toBeVisible();
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.getByText('Copied. The export is recorded.')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(clara.pseudonym);
  for (const name of ['Clara', 'Alex Tan', '小亚']) expect(copied).not.toContain(name);

  // 7. What has left the system about Clara: that export, with its destination and profile.
  await openApp(page, `/entities/${clara.id}`);
  const left = page.getByRole('region', { name: 'What has left the system about this entry' });
  await expect(left).toContainText('Redaction: Pseudonyms for people');
  await expect(left.getByRole('link', { name: 'Open the reading' })).toHaveAttribute(
    'href',
    `/readings/${readingId}`,
  );
});
