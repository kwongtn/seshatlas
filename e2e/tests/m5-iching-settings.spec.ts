// The I Ching conventions in Settings (ADR-0161): the choices save with the section's own Save, the server keeps them, and they
// are still chosen after a reload. What they do on the entry screen is tested with the cast (m5-iching.spec.ts).
import { expect, openApp, test } from '../fixtures.js';

test('the I Ching section opens on the traditional way, and the choices stay after Save and a reload', async ({
  page,
  diary,
}) => {
  await openApp(page, '/settings');
  const section = page.getByRole('region', { name: 'I Ching' });
  await expect(section).toBeVisible();
  await expect(section.getByRole('combobox', { name: 'Hexagram order' })).toHaveValue('king-wen');
  await expect(section.getByRole('radio', { name: 'Bottom line first' })).toBeChecked();
  await expect(section.getByRole('radio', { name: /^Traditional/ })).toBeChecked();

  await section.getByRole('combobox', { name: 'Hexagram order' }).selectOption('fu-xi');
  await section.getByRole('radio', { name: 'Top line first' }).check();
  await section.getByRole('radio', { name: /^A dot at the centre/ }).check();
  await section.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Settings saved', { exact: true })).toBeVisible();

  const stored = await diary.get<{ iching?: Record<string, unknown> }>('/api/settings');
  expect(stored.iching).toEqual({
    hexagram_order: 'fu-xi',
    hexagram_sequence: ['primary', 'relating', 'nuclear'],
    hexagram_flow: 'column',
    changing_mark: 'dot',
    changing_lines: 'usual',
    entry_from: 'top',
  });

  await page.reload();
  const again = page.getByRole('region', { name: 'I Ching' });
  await expect(again.getByRole('combobox', { name: 'Hexagram order' })).toHaveValue('fu-xi');
  await expect(again.getByRole('radio', { name: 'Top line first' })).toBeChecked();
  await expect(again.getByRole('radio', { name: /^A dot at the centre/ })).toBeChecked();
  await expect(again.getByRole('radio', { name: /^6 and 9 change/ })).toBeChecked();
});
