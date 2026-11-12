// M6 method packs (ADR-0045): a second I Ching pack under its own id is imported through Settings, the person chooses
// it ("Use this one"), a new cast shows its names, and a reading saved earlier keeps the pack it was saved with. A
// pack that is not installed is shown with a calm note, never relabelled silently. Nothing here casts for anyone (P1).
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, openApp, test } from '../fixtures.js';
import { zipDir } from '../harness/data.js';
import { ichingBody } from '../harness/m5.js';
import { FIXTURES } from '../harness/paths.js';
import { openStep, savedReadingId } from '../harness/ui.js';

const ALT_DIR = join(FIXTURES, 'packs/valid/iching-alt');
const ALT_NAME = 'I Ching, alternative glosses';
const ALT_REF = 'fixture/iching-alt@1.0.0';

test('import a second I Ching pack, choose it, cast with its names; the old reading keeps the old names', async ({
  page,
  diary,
  server,
}) => {
  test.setTimeout(90_000);
  const { reading: old } = await diary.createReading(ichingBody([7, 7, 7, 7, 7, 7]));
  expect(old.method_pack).toBe('iching@1.0.0');

  // Settings > Packs > Method packs: only the built-in at first, nothing to choose.
  await openApp(page, '/settings/packs');
  const methods = page.getByRole('region', { name: 'Method packs' });
  const row = (name: string) =>
    methods.getByRole('listitem').filter({
      has: page.getByRole('heading', { level: 4, name, exact: true }),
    });
  await expect(row('I Ching')).toContainText('In use for new readings');
  // Scoped to the I Ching row: since MRE the Reverse engineer adapter has two built-in packs, so its soft pack offers "Use this one".
  await expect(row('I Ching').getByRole('button', { name: /^Use this one/ })).toHaveCount(0);

  // Import the second pack: it appears next to the built-in and replaces nothing.
  await page.getByLabel('Pack file (.zip)').setInputFiles({
    name: 'iching-alt.zip',
    mimeType: 'application/zip',
    buffer: zipDir(ALT_DIR),
  });
  await page.getByRole('button', { name: 'Check and install' }).click();
  const use = methods.getByRole('button', { name: `Use this one: ${ALT_NAME}` });
  await expect(use).toBeVisible();
  await expect(row('I Ching')).toContainText('In use for new readings');
  await expect(row(ALT_NAME)).not.toContainText('In use for new readings');
  await expect(row(ALT_NAME)).toContainText('CC0-1.0');

  // Choosing is the person's own act; nothing changed before this click.
  expect(
    (await diary.get<{ method_packs?: unknown }>('/api/settings')).method_packs,
  ).toBeUndefined();
  await use.click();
  await expect(row(ALT_NAME)).toContainText('In use for new readings');
  await expect(row('I Ching')).not.toContainText('In use for new readings');
  expect(
    (await diary.get<{ method_packs: { active: Record<string, string> } }>('/api/settings'))
      .method_packs.active,
  ).toEqual({ iching: 'fixture/iching-alt' });

  // A new cast, typed by hand, shows the chosen pack's names while the form is open.
  await openApp(page, '/readings/new');
  await openStep(page, /^Method and deck/);
  await page.getByRole('combobox', { name: 'Method' }).selectOption('iching');
  await page.getByLabel('The question you asked').fill('Which glosses are these?');
  await page.locator('label', { hasText: 'Three coins' }).click();
  await page
    .getByRole('group', { name: /^Line 1\b/ })
    .getByRole('radio')
    .first()
    .focus();
  await page.keyboard.type('777777');
  const primary = page
    .getByRole('group', { name: 'Your hexagram' })
    .getByRole('group', { name: 'Primary hexagram' });
  await expect(primary).toContainText('Alt gloss 1');
  await expect(primary).not.toContainText('Heaven; the strong');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const id = await savedReadingId(page);

  const cast = page.getByRole('region', { name: 'I Ching cast' });
  await expect(cast).toContainText('Alt gloss 1');
  await expect(page.getByRole('note')).toContainText(`Names from ${ALT_NAME}.`);
  const saved = await diary.get<{ reading: { method_pack: string } }>(`/api/readings/${id}`);
  expect(saved.reading.method_pack).toBe(ALT_REF);

  // The reading saved before the switch keeps the pack it was saved with: its names, and no note.
  await openApp(page, `/readings/${old.id}`);
  const oldCast = page.getByRole('region', { name: 'I Ching cast' });
  await expect(oldCast).toContainText('Heaven; the strong');
  await expect(oldCast).not.toContainText('Alt gloss');
  await expect(page.getByText(/^Recorded with /)).toHaveCount(0);

  // A pack that is not installed here (as after restoring a mirror made elsewhere): shown with the active pack and
  // a calm note that names both, never relabelled silently.
  const db = new DatabaseSync(join(server.dataDir, 'db.sqlite'));
  try {
    db.prepare('UPDATE readings SET method_pack = ? WHERE id = ?').run(
      'someone/else-iching@2.0.0',
      id,
    );
  } finally {
    db.close();
  }
  await openApp(page, `/readings/${id}`);
  await expect(page.getByRole('note')).toHaveText(
    `Recorded with someone/else-iching@2.0.0, showing ${ALT_NAME}.`,
  );
  await expect(page.getByRole('region', { name: 'I Ching cast' })).toContainText('Alt gloss 1');
});
