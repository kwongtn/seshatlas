// The prompt composer (SPEC §10.3, ADR-0041): reorder with the buttons (the keyboard path), write a block of your
// own, add another from the pool, watch the preview and the token line change, see an unknown variable flagged and
// fill it, save as a template and then as a new version, and copy exactly what the preview shows.
import { expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';

test('compose, preview, save as template and as a new version, copy', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the clipboard (a Chromium permission)');
  test.setTimeout(120_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { reading } = await diary.createReading(
    readingBody({ question: 'Will the beta ship in time?' }),
  );
  await openApp(page, `/readings/${reading.id}/export`);

  const preview = page.getByRole('region', { name: 'Preview' }).locator('pre');
  const tokens = page.getByText(/^Prompt size now: about [\d,]+ tokens/);
  const tokenCount = async () =>
    Number(
      ((await tokens.textContent()) ?? '').match(/about ([\d,]+) tokens/)?.[1]?.replace(/,/g, ''),
    );
  const list = page.getByRole('list', { name: 'Blocks in this template' });
  const pool = page.getByRole('region', { name: 'Blocks', exact: true });
  const names = () => list.locator('.name').allTextContents();

  // ---- 1. The standard tarot template, in category order; the preview and the token line are live ----
  await expect(page.getByRole('heading', { name: 'Compose the prompt' })).toBeVisible();
  await expect(preview).toContainText('Will the beta ship in time?');
  const base = await tokenCount();
  const fatalism = 'No fatalism; predictions carry horizons';
  const asking = 'Ask before assuming';
  expect((await names()).indexOf(asking)).toBeLessThan((await names()).indexOf(fatalism));

  // ---- 2. Reorder with the buttons only: keyboard Enter on "move up" ----
  const up = page.getByRole('button', { name: `Move “${fatalism}” up` });
  await up.focus();
  await page.keyboard.press('Enter');
  expect((await names()).indexOf(fatalism)).toBeLessThan((await names()).indexOf(asking));
  await expect(page.getByText(`“${fatalism}” is now number`)).toBeVisible();
  await expect(preview).toContainText('Do not present outcomes as certain');
  await expect
    .poll(async () => {
      const text = (await preview.textContent()) ?? '';
      return (
        text.indexOf('Do not present outcomes as certain') <
        text.indexOf('If the context is too thin')
      );
    })
    .toBe(true);
  // A block stays among its own category until the order is manual: it cannot leave the guardrails by accident.
  await expect(
    page.getByRole('button', { name: 'Move “Never add, remove or draw cards” up' }),
  ).toBeDisabled();

  // ---- 3. A block of your own, with a variable the app does not know ----
  await pool.getByRole('button', { name: 'New block' }).click();
  const dialog = page.getByRole('dialog', { name: 'New block' });
  await dialog.getByRole('textbox', { name: /^Title/ }).fill('My voice');
  await dialog
    .getByRole('textbox', { name: /^Text/ })
    .fill('Speak plainly to {{querent.name}} in a {{tone}} way. UNIQUEVOICE');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(list.getByText('My voice')).toBeVisible();
  await expect(preview).toContainText('UNIQUEVOICE');
  await expect(preview).toContainText('⟨missing: tone⟩');
  await expect(page.getByText('1 unknown variable')).toBeVisible();
  await expect.poll(tokenCount).toBeGreaterThan(base);

  // ---- 4. Fill it in for this template; the flag goes away and the preview uses the value ----
  const variables = page.getByRole('region', { name: 'Variables' });
  await variables.getByRole('textbox', { name: 'Value for tone' }).fill('gentle');
  await expect(page.getByText('No unknown variables')).toBeVisible();
  await expect(preview).toContainText('in a gentle way');

  // ---- 5. Add a block from the pool, then take it out again: the token line follows ----
  const withVoice = await tokenCount();
  await pool
    .getByRole('button', { name: 'Add “Traditional tarot reader” to the template' })
    .click();
  await expect(list.getByText('Traditional tarot reader')).toBeVisible();
  await expect(preview).toContainText('Pictorial Key to the Tarot');
  await expect.poll(tokenCount).toBeGreaterThan(withVoice);
  await page
    .getByRole('button', { name: 'Remove “Traditional tarot reader” from the template' })
    .click();
  await expect(preview).not.toContainText('Pictorial Key to the Tarot');

  // ---- 6. Save as a template (built-in templates never change), then as a new version ----
  await expect(page.getByRole('button', { name: 'Save as new version' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Save as template' }).click();
  const save = page.getByRole('dialog', { name: 'Save as template' });
  await save.getByRole('textbox', { name: /^Name/ }).fill('My plain reading');
  await save.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved as your template, version 1')).toBeVisible();
  const mineTemplate = (
    await diary.send<{ templates: { id: string; version: number }[] }>(
      'GET',
      '/api/prompts/personal',
    )
  ).templates[0];
  expect(mineTemplate).toMatchObject({ version: 1 });
  await expect(page.getByText(`${mineTemplate?.id}@1`)).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Start from' })).toHaveValue(
    mineTemplate?.id ?? '',
  );

  const newVersion = page.getByRole('button', { name: 'Save as new version' });
  await expect(newVersion).toBeDisabled(); // nothing changed since the save
  await page.getByRole('button', { name: `Remove “${asking}” from the template` }).click();
  await expect(page.getByText('Unsaved changes')).toBeVisible();
  await newVersion.click();
  await expect(page.getByText('Saved as version 2')).toBeVisible();
  await expect(page.getByText(`${mineTemplate?.id}@2`)).toBeVisible();
  const stored = await diary.send<{ templates: { version: number; blocks: string[] }[] }>(
    'GET',
    '/api/prompts/personal',
  );
  expect(stored.templates.map((t) => t.version)).toEqual([1, 2]);
  expect(stored.templates[1]?.blocks.length).toBe((stored.templates[0]?.blocks.length ?? 0) - 1);

  // ---- 7. Copy: exactly what the preview shows, recorded as template_id@version ----
  await expect(preview).toContainText('in a gentle way');
  await expect(preview).not.toContainText('If the context is too thin'); // the block removed above, once the preview caught up
  const shown = (await preview.textContent()) ?? '';
  const [answer] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/exports') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Copy', exact: true }).click(),
  ]);
  await expect(page.getByText('Copied. The export is recorded.')).toBeVisible();
  const { content } = (await answer.json()) as { content: string };
  expect(content).toBe(shown);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(content);
  await page.getByRole('button', { name: 'Copy with JSON' }).click();
  await expect(page.getByText('Copied. The export is recorded.').last()).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('```json');

  const records = await diary.send<
    { prompt_ref: { template_id: string; template_version: number; blocks: string[] } }[]
  >('GET', `/api/readings/${reading.id}/exports`);
  expect(records[0]?.prompt_ref).toMatchObject({
    template_id: mineTemplate?.id,
    template_version: 2,
  });
  expect(records[0]?.prompt_ref.blocks).not.toContain('guardrail.ask-before-assuming');
  await expect(page.getByText(`${mineTemplate?.id}@2`).first()).toBeVisible();
});

test('the panes stack on a phone and the composer needs no mouse', async ({ page, diary }) => {
  const { reading } = await diary.createReading(readingBody());
  await page.setViewportSize({ width: 390, height: 800 });
  await openApp(page, `/readings/${reading.id}/export`);
  const pool = page.getByRole('region', { name: 'Blocks', exact: true });
  const template = page.getByRole('heading', { name: 'Template', exact: true });
  await expect(pool).toBeVisible();
  const [a, b] = [await pool.boundingBox(), await template.boundingBox()];
  expect((b?.y ?? 0) > (a?.y ?? 0) + (a?.height ?? 0) - 1).toBe(true); // below, not beside
  // No horizontal scrolling at this width.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  // The controls of a block are plain buttons: focus lands on them and Enter works them.
  const down = page.getByRole('button', { name: 'Move “Ask before assuming” down' });
  await down.focus();
  await expect(down).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('“Ask before assuming” is now number')).toBeVisible();
});
