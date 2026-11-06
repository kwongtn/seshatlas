// M5 card methods without pictures (SPEC §7.4-7.6, ADR-0040): playing cards typed as 7h / qs / a joker, runes
// upright and Merkstave (a symmetric rune cannot flip, and says why), text faces that name their suit, and the
// Method facts panel on each reading page.
import type { Page } from '@playwright/test';
import { expect, openApp, type ReadingDetail, test } from '../fixtures.js';
import { playingBody, runesBody } from '../harness/m5.js';
import { openStep, savedReadingId } from '../harness/ui.js';

/** Method and spread chosen in the wizard like a person would; leaves the first chooser focused. */
async function start(page: Page, method: string, deck: string) {
  await openApp(page, '/readings/new');
  await openStep(page, /^Method and deck/);
  await page.getByRole('combobox', { name: 'Method' }).selectOption(method);
  await expect(page.getByRole('combobox', { name: 'Deck' })).toHaveValue(deck);
  await openStep(page, /^Spread/);
  await page.getByRole('combobox', { name: 'Spread' }).selectOption({ label: 'Three cards' });
  const first = page.getByRole('combobox', { name: /^Card for Past/ });
  await first.focus(); // choosing a spread with a select leaves the focus there
  return first;
}

test('playing cards: 7h, qs and a joker by keyboard, faces name their suit, facts on the reading', async ({
  page,
  diary,
}) => {
  test.setTimeout(60_000);
  await start(page, 'playing-cards', 'playing-cards-52@1.0.0');
  for (const q of ['7h', 'qs', 'joker red']) {
    await page.keyboard.type(q);
    await page.keyboard.press('Enter');
  }
  // No orientation: no flip control, nothing "reversed".
  await expect(page.getByRole('slider')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Reversed/ })).toHaveCount(0);
  await page.getByLabel('The question you asked').fill('What is on my plate?');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const id = await savedReadingId(page);

  const { reading, placements } = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(reading.method).toBe('playing-cards');
  expect(placements.map((p) => [p.card_ref, p.rotation_deg])).toEqual([
    ['playing-cards-52/hearts-7', 0],
    ['playing-cards-52/spades-q', 0],
    ['playing-cards-52/joker-red', 0],
  ]);

  // Text faces: the suit is a symbol AND a word, the joker is named; colour alone never carries it.
  const main = page.getByRole('main');
  await expect(main).toContainText('Hearts');
  await expect(main).toContainText('Spades');
  await expect(main).toContainText('Joker (red)');
  await expect(main).toContainText('♥');
  await expect(main).toContainText('♠');

  const facts = page.getByRole('region', { name: 'Method facts' });
  await expect(facts).toBeVisible();
  await expect(facts).toContainText('not an interpretation');
  // Names, never the keys of the data ("hearts").
  const suits = facts.getByRole('table', { name: /^Suits/ });
  await expect(suits).toContainText('Hearts');
  await expect(suits).toContainText('Spades');
  await expect(suits).not.toContainText(/hearts|spades/);
  await expect(facts.getByRole('table', { name: /^Red and black/ })).toBeVisible();
  await expect(facts.getByRole('table', { name: /^Counts/ })).toContainText('Jokers');
});

test('runes: Merkstave only when the person asks, a symmetric rune cannot flip and says why', async ({
  page,
  diary,
}) => {
  test.setTimeout(60_000);
  await start(page, 'runes', 'elder-futhark@1.0.0');
  await page.keyboard.type('fehu');
  await page.keyboard.press('Shift+Enter'); // the person says it fell Merkstave
  const flip = (rune: string) => page.getByRole('button', { name: `Reversed: ${rune}` });
  await expect(flip('Fehu')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Merkstave').first()).toBeVisible();

  await page.keyboard.type('gebo');
  await page.keyboard.press('Shift+Enter'); // Shift is held, but Gebo looks the same upside down
  await expect(page.getByTestId('not-reversible')).toContainText(
    'Gebo looks the same upside down, so it has no reversed position.',
  );
  await expect(flip('Gebo')).toHaveCount(0);

  await page.keyboard.type('othala');
  await page.keyboard.press('Enter');
  await expect(flip('Othala')).toHaveAttribute('aria-pressed', 'false'); // upright, and nothing moved it
  await page.getByLabel('The question you asked').fill('What do the runes say about the move?');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const id = await savedReadingId(page);

  const { placements } = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(placements.map((p) => [p.card_ref, p.rotation_deg, p.orientation_key])).toEqual([
    ['elder-futhark/fehu', 180, 'reversed'],
    ['elder-futhark/gebo', 0, 'upright'],
    ['elder-futhark/othala', 0, 'upright'],
  ]);

  // The reading page: names beside the glyphs, Merkstave in words, and the facts.
  const main = page.getByRole('main');
  for (const name of ['Fehu', 'Gebo', 'Othala']) await expect(main).toContainText(name);
  await expect(main).toContainText('Merkstave');
  const facts = page.getByRole('region', { name: 'Method facts' });
  await expect(facts).toBeVisible();
  // Names, never the keys of the data ("freyr", "reversed", "elder-futhark/gebo").
  const aetts = facts.getByRole('table', { name: /^Aettir/ });
  await expect(aetts).toContainText('Freyr’s aett');
  await expect(aetts).not.toContainText(/freyr|hagal|tyr(?!’)/);
  const orient = facts.getByRole('table', { name: /^Orientations/ });
  await expect(orient).toContainText('Merkstave');
  await expect(orient).not.toContainText(/reversed|upright/);
  const flat = facts.getByRole('table', { name: /^Runes that cannot be reversed/ });
  await expect(flat).toContainText('Gebo');
  await expect(flat).not.toContainText('elder-futhark');
});

test('reading pages of recorded playing-card and rune readings show the facts and name every face', async ({
  page,
  diary,
}) => {
  const playing = await diary.createReading(playingBody());
  const runes = await diary.createReading(runesBody());
  for (const [id, caption] of [
    [playing.reading.id, /^Suits/],
    [runes.reading.id, /^Aettir/],
  ] as const) {
    await openApp(page, `/readings/${id}`);
    const facts = page.getByRole('region', { name: 'Method facts' });
    await expect(facts).toBeVisible();
    await expect(facts.getByRole('table', { name: caption })).toBeVisible();
  }
  // Bundles carry the same facts (the person's own words are not needed for that).
  const bundle = await diary.send<{ content: string }>(
    'POST',
    `/api/readings/${runes.reading.id}/exports`,
    { destination: 'clipboard', format: 'markdown', redaction_profile: 'none' },
  );
  expect(bundle.content).toContain('## Method facts');
});
