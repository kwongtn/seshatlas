// M5 Lenormand (SPEC §7.3, ADR-0040): a 3x3 box typed by inset, number and name, an optional significator,
// the reading page's grid and Method facts, the export's "## Method facts"; a Grand Tableau of 36 cards
// by keyboard under a time budget; the 9x4 grid on a phone.
import { type Diary, expect, openApp, type ReadingDetail, test } from '../fixtures.js';
import { fitsWidth, GRAND_TABLEAU, lenormandBody } from '../harness/m5.js';
import { openStep, savedReadingId } from '../harness/ui.js';

const CHAR_MS = 200; // 60 words a minute
const KEY_MS = 300; // a navigation or command key, decided and pressed

/** Method Lenormand and the given spread, chosen in the wizard like a person would. */
async function chooseLenormand(page: import('@playwright/test').Page, spread: string) {
  await openApp(page, '/readings/new');
  await openStep(page, /^Method and deck/);
  await page.getByRole('combobox', { name: 'Method' }).selectOption('lenormand');
  await expect(page.getByRole('combobox', { name: 'Deck' })).toHaveValue(
    'petit-lenormand-36@1.0.0',
  );
  await openStep(page, /^Spread/);
  await page.getByRole('combobox', { name: 'Spread' }).selectOption({ label: spread });
}

async function exportMarkdown(diary: Diary, id: string, redaction_profile = 'none') {
  const out = await diary.send<{ content: string }>('POST', `/api/readings/${id}/exports`, {
    destination: 'clipboard',
    format: 'markdown',
    redaction_profile,
  });
  return out.content;
}

test('a 3x3 box by inset, number and name, with a significator: saved, shown as a grid with facts, exported', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  await chooseLenormand(page, 'Lenormand 3x3 box');

  // 9h is the Rider's inset, 2 a number, Ship a name, kh the House's inset, 28 the Man.
  const chooser = page.getByRole('combobox', { name: 'Card for Row 1, column 1 (1 of 9)' });
  await chooser.focus(); // choosing the spread with a select leaves the focus there
  for (const q of ['9h', '2', 'Ship', 'kh', '28', '6', '7', '8', '9']) {
    await page.keyboard.type(q);
    await page.keyboard.press('Enter');
  }
  // A Lenormand card has no orientation: nothing to flip, nothing says "reversed".
  await expect(page.getByRole('slider')).toHaveCount(0);
  await expect(page.getByText(/Reversed|Merkstave/)).toHaveCount(0);

  // The significator is optional and named by the person (it is a card already in the box).
  await openStep(page, /^Significator/);
  await expect(page.getByRole('button', { name: 'Change' })).toHaveCount(0); // nothing is named for you
  await page.getByRole('button', { name: 'Name the significator' }).click();
  await page.keyboard.type('28');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Change' })).toBeVisible();

  await page
    .getByLabel('The question you asked')
    .fill('What stands between the House and the Man?');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const id = await savedReadingId(page);

  const { placements, reading } = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(reading.method).toBe('lenormand');
  expect(reading.spread_ref).toBe('lenormand-box-9@1.0.0');
  expect(
    placements.filter((p) => p.role === 'position').map((p) => p.card_ref.split('/')[1]),
  ).toEqual(['01', '02', '03', '04', '28', '06', '07', '08', '09']);
  expect(placements.filter((p) => p.role === 'significator').map((p) => p.card_ref)).toEqual([
    'petit-lenormand-36/28',
  ]);

  // The reading page: the grid with the cards in their cells, then the derived facts.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const main = page.getByRole('main');
  for (const name of [
    'Rider',
    'Clover',
    'Ship',
    'House',
    'Man',
    'Clouds',
    'Snake',
    'Coffin',
    'Bouquet',
  ])
    await expect(main.getByText(name, { exact: true }).first()).toBeVisible();

  const facts = page.getByRole('region', { name: 'Method facts' });
  await expect(facts).toBeVisible();
  await expect(facts).toContainText('not an interpretation');
  await expect(facts).toContainText('3 rows × 3 columns');
  await expect(facts.getByRole('table', { name: /^Adjacent pairs/ })).toBeVisible();
  const distance = facts.getByRole('table', { name: /^Distance from the significator/ });
  await expect(distance).toBeVisible();
  await expect(distance).toContainText('Chebyshev');

  // The export carries the same facts.
  const bundle = await exportMarkdown(diary, id);
  expect(bundle).toContain('## Method facts');
  expect(bundle).toContain('- Layout: 3×3 grid; 9 cards.');
  expect(bundle).toContain('- Significator: Man [r2c2].');
  expect(bundle).toContain('- Distance from the significator (Chebyshev / Manhattan):');
  expect(bundle).toContain('facts only, no interpretation.');
});

test('a 36-card Grand Tableau is entered by keyboard, paced like a person, in under 120 seconds', async ({
  page,
  diary: _diary,
}, testInfo) => {
  test.setTimeout(150_000);
  await chooseLenormand(page, 'Grand Tableau (9x4)');
  const first = page.getByRole('combobox', { name: /^Card for House 1, Rider/ });
  await first.focus();

  const started = Date.now();
  for (const n of GRAND_TABLEAU) {
    await page.keyboard.type(String(n), { delay: CHAR_MS });
    await page.keyboard.press('Enter', { delay: KEY_MS });
  }
  await page.getByLabel('The question you asked').fill('The whole year, house by house.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await savedReadingId(page);
  const seconds = (Date.now() - started) / 1000;
  testInfo.annotations.push({ type: 'entry time', description: `${seconds.toFixed(1)} s` });
  console.log(`36-card Grand Tableau keyboard entry: ${seconds.toFixed(1)} s`);
  expect(seconds, 'paced like a person, well under the 120 s budget').toBeLessThan(120);

  const facts = page.getByRole('region', { name: 'Method facts' });
  await expect(facts).toBeVisible();
  await expect(facts).toContainText('4 rows × 9 columns');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the 9x4 grid scrolls inside its own region, not the page', async ({ page, diary }) => {
    const { reading } = await diary.createReading(
      lenormandBody(9, 'grand-tableau-9x4', GRAND_TABLEAU, {}, 28),
    );
    await openApp(page, `/readings/${reading.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Method facts' })).toBeVisible();
    expect(await fitsWidth(page), 'reading page: no sideways scrolling').toBe(true);
    // The grid has its own scroll region (named, so a keyboard user can reach it).
    const grid = page.getByRole('region', { name: /scrolls sideways/ }).first();
    await expect(grid).toBeVisible();
    await expect(grid).toContainText('A♥Man');
    expect(await grid.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    // A phone shows no scrollbar: a visible caption says the grid scrolls sideways.
    await expect(page.getByText('Scroll sideways to see all 9 columns').first()).toBeVisible();

    // The wizard with the same spread (a new reading starts from the last one's spread, decision 5).
    await page.addInitScript(() =>
      localStorage.setItem('seshatlas:recent:method', JSON.stringify('lenormand')),
    );
    await openApp(page, '/readings/new');
    await expect(page.getByRole('combobox', { name: /^Card for House 1/ })).toBeVisible();
    expect(await fitsWidth(page), 'wizard: no sideways scrolling').toBe(true);
  });
});

test('a card laid twice is kept, and the reading page says so in a calm note without a way to dismiss it', async ({
  page,
  diary,
}) => {
  const { reading } = await diary.createReading(
    lenormandBody(3, 'lenormand-box-9', [1, 2, 3, 4, 5, 6, 7, 8, 1]),
  );
  const detail = await diary.get<{ warnings?: { code: string }[] }>(`/api/readings/${reading.id}`);
  expect(detail.warnings?.map((w) => w.code)).toContain('CARD_DUPLICATE');
  await openApp(page, `/readings/${reading.id}`);
  const notes = page.getByRole('region', { name: 'Notes on this reading' });
  await expect(notes).toContainText('A card appears more than once');
  await expect(notes.getByRole('button')).toHaveCount(0);
});
