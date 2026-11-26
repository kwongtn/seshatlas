// Orientation: the SPEC §7.2 round deck (banded dial) imported through the UI, and the binary flip on
// RWS. Every card and every angle is chosen by the test, as a person would at the table (P1).
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Locator, Page } from '@playwright/test';
import { Diary, expect, openApp, type ReadingDetail, test } from '../fixtures.js';
import { readingBody, zipDir } from '../harness/data.js';
import { dbRows } from '../harness/m9.js';
import { FIXTURES } from '../harness/paths.js';
import { startServer } from '../harness/server.js';
import { savedReadingId } from '../harness/ui.js';

const ROUND_DIR = join(FIXTURES, 'packs/valid/round-deck');
const ROUND = 'kwongtn/my-round-deck@0.1.0';

async function importPack(page: Page, file: Buffer, name = 'round-deck.zip') {
  await openApp(page, '/settings/packs');
  await page
    .getByLabel('Pack file (.zip)')
    .setInputFiles({ name, mimeType: 'application/zip', buffer: file });
  await page.getByRole('button', { name: 'Check and install' }).click();
}

/** Clicks the dial ring at `deg` (0 at the top, clockwise), like a finger on the card's edge. */
async function pointAt(page: Page, dial: Locator, deg: number) {
  const ring = dial.locator('xpath=..').locator('svg').first();
  const box = await ring.boundingBox();
  if (!box) throw new Error('the dial is not on screen');
  const r = Math.min(box.width, box.height) * 0.42;
  const rad = (deg * Math.PI) / 180;
  await page.mouse.click(
    box.x + box.width / 2 + r * Math.sin(rad),
    box.y + box.height / 2 - r * Math.cos(rad),
  );
}

test('a round deck imported through Settings is entered with the dial by keyboard and by pointer', async ({
  page,
  diary,
}) => {
  await importPack(page, zipDir(ROUND_DIR));
  await expect(page.getByText(/My round deck/).first()).toBeVisible();
  const decks = await diary.get<{ ref: string }[]>('/api/decks');
  expect(decks.map((d) => d.ref)).toContain(ROUND);

  await openApp(page, '/readings/new');
  await page.getByLabel('Deck', { exact: true }).selectOption(ROUND);
  await page.getByLabel('Spread', { exact: true }).selectOption('three-card@1.0.0');
  await page.getByLabel('The question you asked').fill('Round deck: where is my energy going?');

  // Card 1 by keyboard: the dial takes focus after the card is named; six steps of 5° to the right.
  const chooser = page.getByRole('combobox', { name: /^Card for/ });
  await chooser.fill('fool');
  await chooser.press('Enter');
  const dial = page.getByRole('slider', { name: 'Orientation of The Fool' });
  await expect(dial).toBeFocused();
  await expect(dial).toHaveAttribute('aria-valuetext', '0°, Upright');
  for (let i = 0; i < 6; i++) await dial.press('ArrowRight');
  await expect(dial).toHaveAttribute('aria-valuetext', '30°, Tilted right');
  await dial.press('Enter');
  await expect(chooser).toBeFocused();

  // Card 2 by pointer: a tap at the bottom of the ring turns it upside down.
  await chooser.fill('magician');
  await chooser.press('Enter');
  const dial2 = page.getByRole('slider', { name: 'Orientation of The Magician' });
  await pointAt(page, dial2, 180);
  await expect(dial2).toHaveAttribute('aria-valuetext', /Reversed$/);
  await dial2.press('Enter');

  // Card 3 by the degree field.
  await chooser.fill('high priestess');
  await chooser.press('Enter');
  const degrees = page.getByLabel('Degrees for The High Priestess');
  await degrees.fill('200');
  await degrees.press('Enter');
  await expect(
    page.getByRole('slider', { name: 'Orientation of The High Priestess' }),
  ).toHaveAttribute('aria-valuetext', '200°, Tilted left');

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Reading saved.', { exact: true })).toBeVisible();
  await expect(page.getByText('Tilted right').first()).toBeVisible();
  const id = await savedReadingId(page);
  const { placements } = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(placements.map((p) => [p.card_ref, p.orientation_key])).toEqual([
    ['kwongtn/my-round-deck/major-00', 'right_tilt'],
    ['kwongtn/my-round-deck/major-01', 'reversed'],
    ['kwongtn/my-round-deck/major-02', 'left_tilt'],
  ]);
  expect(placements[0]?.rotation_deg).toBe(30);
  expect(placements[1]?.rotation_deg).toBeGreaterThanOrEqual(165);
  expect(placements[1]?.rotation_deg).toBeLessThan(195);
  expect(placements[2]?.rotation_deg).toBe(200);
});

test('an RWS card flips between upright and reversed, and only 0 or 180 is stored', async ({
  page,
  diary,
}) => {
  await openApp(page, '/readings/new');
  await page.getByLabel('Spread', { exact: true }).selectOption('single-card@1.0.0');
  await page.getByLabel('The question you asked').fill('Flip test');
  const chooser = page.getByRole('combobox', { name: /^Card for/ });
  await chooser.fill('moon');
  await chooser.press('Enter');
  const flip = page.getByRole('button', { name: /^Reversed: / });
  await expect(flip).toHaveAttribute('aria-pressed', 'false');
  await flip.click();
  await expect(flip).toHaveAttribute('aria-pressed', 'true');
  await flip.press('r');
  await expect(flip).toHaveAttribute('aria-pressed', 'false');
  await flip.press('r');
  await expect(flip).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('slider')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Reading saved.', { exact: true })).toBeVisible();
  const id = await savedReadingId(page);
  const { placements } = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(placements.map((p) => [p.card_ref, p.rotation_deg, p.orientation_key])).toEqual([
    ['rws-1909/major-18', 180, 'reversed'],
  ]);
});

/** Records a 30° Fool with the round deck through the API and returns its stored placement. */
async function roundReading(
  diary: Diary,
  deckRef: string,
  card = 'kwongtn/my-round-deck/major-00',
) {
  const { reading } = await diary.createReading(
    readingBody({
      deck_ref: deckRef,
      spread_ref: 'single-card@1.0.0',
      placements: [
        {
          role: 'position',
          position_key: 'card',
          card_ref: card,
          rotation_deg: 30,
          sequence: 1,
        },
      ],
    }),
  );
  return reading.id;
}

/** The upright band widened to [300, 60): a card at 30° is upright under these bands. */
const movedBands = (text: string) =>
  text
    .replace(
      'from: 345, to: 15, label: { en: "Upright" }',
      'from: 300, to: 60, label: { en: "Upright" }',
    )
    .replace(
      'from: 15, to: 165, label: { en: "Tilted right" }',
      'from: 60, to: 165, label: { en: "Tilted right" }',
    )
    .replace(
      'from: 195, to: 345, label: { en: "Tilted left" }',
      'from: 195, to: 300, label: { en: "Tilted left" }',
    );

test('replacing a round deck that a saved reading pins is refused, and the reading keeps its orientation (MU.3)', async ({
  page,
  diary,
  server,
}) => {
  expect((await diary.importPack(zipDir(ROUND_DIR))).status()).toBe(201);
  const id = await roundReading(diary, ROUND);
  await openApp(page, `/readings/${id}`);
  await expect(page.getByText('Tilted right · 30°')).toBeVisible();
  const checksum = () =>
    dbRows(server, 'SELECT checksum FROM packs WHERE pack_id = ?', 'kwongtn/my-round-deck');

  // Same id and version, new bands: the import asks before replacing, and then a saved reading pins the deck.
  await importPack(
    page,
    zipDir(ROUND_DIR, (path, text) => (path === 'deck.yaml' ? movedBands(text) : text)),
  );
  await expect(page.getByText('A pack with this id is already installed')).toBeVisible();
  const before = await checksum();
  await page.getByRole('button', { name: 'Replace the installed pack' }).click();
  await expect(
    page.getByText(
      `Saved readings use ${ROUND}, so it cannot be replaced with different content.`,
      {
        exact: false,
      },
    ),
  ).toBeVisible();
  await expect(page.getByText('Pack installed', { exact: true })).toHaveCount(0);
  expect(await checksum(), 'the installed deck is unchanged').toEqual(before);

  await page.goto(`/readings/${id}`);
  await expect(page.getByText('Tilted right · 30°')).toBeVisible();
  const { placements } = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(placements.map((p) => [p.rotation_deg, p.orientation_key])).toEqual([[30, 'right_tilt']]);
});

// A person's replace of a pinned deck is refused, so the one way the app changes the bands under existing readings is
// a newer build refreshing its own built-in deck at boot (P3, as in `packs.test.ts`). The older build is simulated:
// its bands left this reading 'upright' (the stale cache), and its deck row carries another checksum.
test('a newer build refreshing its built-in round deck re-derives the orientation of its readings (P3)', async ({
  page,
  browser,
  diary,
  server,
}) => {
  const deck = 'round-tarot-78@1.0.0';
  const id = await roundReading(diary, deck, 'round-tarot-78/major-00');
  await openApp(page, `/readings/${id}`);
  await expect(page.getByText('Tilted right · 30°')).toBeVisible();

  const db = new DatabaseSync(join(server.dataDir, 'db.sqlite'));
  try {
    db.prepare("UPDATE placements SET orientation_key = 'upright' WHERE reading_id = ?").run(id);
    db.prepare("UPDATE packs SET checksum = 'older-build' WHERE pack_id = 'round-tarot-78'").run();
  } finally {
    db.close();
  }
  await page.reload();
  await expect(page.getByText('Upright · 30°')).toBeVisible();

  // The reloaded page is now under the service worker and starts the background offline warm-up (`offline.ts`); stopping the
  // server under that fetch logs a console error, which the fixture rightly fails on. Close the page first (it races, ~70% of runs).
  await page.close();
  await server.stop();
  const next = await startServer({ dataDir: server.dataDir });
  const context = await browser.newContext({ baseURL: next.url });
  try {
    const again = new Diary(context.request, next.url);
    await again.login();
    const fresh = await context.newPage();
    await openApp(fresh, `/readings/${id}`);
    await expect(fresh.getByText('Tilted right · 30°')).toBeVisible();
    const detail = await again.get<ReadingDetail>(`/api/readings/${id}`);
    expect(detail.placements.map((p) => [p.rotation_deg, p.orientation_key])).toEqual([
      [30, 'right_tilt'],
    ]);
    expect(detail.reading.revision, 'a derived cache, not a new revision').toBe(1);
  } finally {
    await context.close();
    await next.stop();
  }
});

test('a new version of a round deck leaves readings pinned to the old version alone (P3)', async ({
  diary,
}) => {
  expect((await diary.importPack(zipDir(ROUND_DIR))).status()).toBe(201);
  const id = await roundReading(diary, ROUND);
  const v2 = zipDir(ROUND_DIR, (path, text) =>
    path === 'deck.yaml' ? movedBands(text).replace('version: 0.1.0', 'version: 0.2.0') : text,
  );
  expect((await diary.importPack(v2)).status()).toBe(201);

  const pinned = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(pinned.placements[0]?.orientation_key, 'pinned to 0.1.0').toBe('right_tilt');
  const fresh = await roundReading(diary, 'kwongtn/my-round-deck@0.2.0');
  const derived = await diary.get<ReadingDetail>(`/api/readings/${fresh}`);
  expect(derived.placements[0]?.orientation_key, 'new readings use the new bands').toBe('upright');
});
