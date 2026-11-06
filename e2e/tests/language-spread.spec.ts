// Owner decision 5: a new reading starts with the spread of the previous reading of the same method.
// The person can still change it, and no card is ever filled in.
import { expect, openApp, test } from '../fixtures.js';
import { HORSESHOE, readingBody } from '../harness/data.js';
import { openStep, savedReadingId } from '../harness/ui.js';

test('record a horseshoe, open New reading: the horseshoe is preselected, still changeable, nothing filled in', async ({
  page,
  diary,
}) => {
  // A fresh install has no previous reading and no default: the person chooses.
  await openApp(page, '/readings/new');
  await expect(page.getByLabel('Spread', { exact: true })).toHaveValue('');

  await page.getByLabel('Spread', { exact: true }).selectOption('horseshoe-7@1.0.0');
  await page.getByLabel('The question you asked').fill('Which spread comes next?');
  const chooser = page.getByRole('combobox', { name: /^Card for/ });
  for (const p of HORSESHOE) {
    await chooser.fill(p.query);
    await chooser.press(p.reversed ? 'Shift+Enter' : 'Enter');
  }
  await expect(page.getByText('All 7 positions have a card.')).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await savedReadingId(page);

  // New reading: the horseshoe is chosen and the first of its 7 positions is waiting for a card.
  await openApp(page, '/readings/new');
  await expect(page.getByRole('combobox', { name: 'Card for Past (1 of 7)' })).toBeVisible();
  await expect(page.getByLabel('Spread', { exact: true })).toHaveValue('horseshoe-7@1.0.0');
  // Nothing was drawn, picked or filled in for the person (P1).
  await expect(page.getByText('All 7 positions have a card.')).toHaveCount(0);

  // The person can still change it (the step is collapsed because it was filled in).
  await openStep(page, /^Spread/);
  await page.getByLabel('Spread', { exact: true }).selectOption('three-card@1.0.0');
  await expect(page.getByRole('combobox', { name: 'Card for Past (1 of 3)' })).toBeVisible();

  // A newer reading with another spread becomes the new starting point; a daily card does not.
  await diary.createReading(
    readingBody({
      spread_ref: 'three-card@1.0.0',
      occurred_at: '2030-01-01T09:00:00+08:00',
      placements: [
        { role: 'position', position_key: 'p1', card_ref: 'rws-1909/major-17', sequence: 1 },
      ],
    }),
  );
  await diary.createReading(
    readingBody({
      kind: 'daily_draw',
      spread_ref: 'single-card@1.0.0',
      occurred_at: '2030-02-01T09:00:00+08:00',
    }),
  );
  await openApp(page, '/readings/new');
  await expect(page.getByLabel('Spread', { exact: true })).toHaveValue('three-card@1.0.0');
});

test('the settings default spread is used until there is a previous reading', async ({
  page,
  diary,
}) => {
  await diary.updateSettings({ default_spread_id: 'celtic-cross-10' });
  await openApp(page, '/readings/new');
  await expect(page.getByLabel('Spread', { exact: true })).toHaveValue('celtic-cross-10@1.0.0');
  await diary.createReading(readingBody({ spread_ref: 'single-card@1.0.0' }));
  await openApp(page, '/readings/new');
  await expect(page.getByLabel('Spread', { exact: true })).toHaveValue('single-card@1.0.0');
});
