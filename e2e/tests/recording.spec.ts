// SPEC §15 "End-to-end": record an RWS horseshoe with a jumper and a photo, export the bundle, paste a
// model's reply with a trailer, see the prediction and its check-in, record what happened.
// (Statistics and entity pages are M3 and not built yet.)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, openApp, type ReadingDetail, test } from '../fixtures.js';
import { HORSESHOE } from '../harness/data.js';
import { E2E_ASSETS } from '../harness/paths.js';

const PHOTO = join(E2E_ASSETS, 'photo-with-gps.jpg');
const QUESTION = 'Project Lighthouse: beta now or later?';

/** The model's reply: prose, then the trailer. The Tower is named but was not drawn. */
const REPLY = `## Overview

The Eight of Pentacles in the past shows the work already done; the reversed Two of Swords says the
stalemate is breaking.

\`\`\`json
{
  "seshatlas_trailer": 1,
  "summary": "Finish the groundwork, then open the beta to a small circle.",
  "themes": ["craft", "timing"],
  "advice": ["Pick a date for a small beta."],
  "predictions": [
    {
      "text": "A clear go or no-go signal for the beta arrives.",
      "horizon": { "kind": "relative", "relative": "within a week" },
      "confidence": 0.6,
      "check_in_after_days": 3
    }
  ],
  "questions_for_querent": ["Who needs to agree?"],
  "cards_referenced": ["Eight of Pentacles", "Two of Swords", "The Tower"],
  "flags": []
}
\`\`\`
`;

async function chooseFile(page: Page, button: string, file: string) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: button }).click();
  await (await chooser).setFiles(file);
}

test('record a horseshoe with a jumper and a photo, export it, paste a reply and follow it up', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the clipboard (a Chromium permission)');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);

  // 1. Record the reading, every card named by the person.
  await openApp(page, '/readings/new');
  await page.getByLabel('Spread', { exact: true }).selectOption('horseshoe-7@1.0.0');
  await expect(page.getByText(/nconfirmed positions/)).toHaveCount(0);
  await page.getByLabel('The question you asked').fill(QUESTION);
  const chooser = page.getByRole('combobox', { name: /^Card for/ });
  for (const p of HORSESHOE) {
    await chooser.fill(p.query);
    await chooser.press(p.reversed ? 'Shift+Enter' : 'Enter');
  }
  await expect(page.getByText('All 7 positions have a card.')).toBeVisible();
  await page.getByRole('button', { name: 'Add a jumper' }).first().click();
  const extra = page.getByRole('combobox', { name: 'Add a jumper' });
  await extra.fill('star');
  await extra.press('Enter');
  await page.getByRole('button', { name: /^Notes, photos and time/ }).click();
  await chooseFile(page, 'Choose photos', PHOTO);
  await expect(page.getByRole('img', { name: 'Photo 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(page.getByText('Reading saved.', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: QUESTION })).toBeVisible();
  const id = /\/readings\/([0-9a-f-]{36})$/.exec(page.url())?.[1] as string;
  expect(id, 'the reading page has the new id in its URL').toBeTruthy();

  const detail = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(
    detail.placements.map((p) => [p.role, p.position_key ?? null, p.card_ref, p.orientation_key]),
  ).toEqual([
    ...HORSESHOE.map((p) => ['position', p.key, p.card, p.reversed ? 'reversed' : 'upright']),
    ['jumper', null, 'rws-1909/major-17', 'upright'],
  ]);
  expect(detail.attachments).toHaveLength(1);

  // 2. The photo: no location or camera data is ever served; the stored thumbnail renders.
  const original = readFileSync(PHOTO);
  expect(original.includes(Buffer.from('Exif\0\0')), 'the test photo carries EXIF').toBe(true);
  expect(original.includes(Buffer.from('E2E Camera')), 'the test photo names a camera').toBe(true);
  const attachmentId = (detail.attachments[0] as { id: string }).id;
  for (const path of [
    `/api/attachments/${attachmentId}`,
    `/api/attachments/${attachmentId}/thumb`,
  ]) {
    const r = await diary.request.get(path);
    expect(r.status()).toBe(200);
    expect(r.headers()['content-type']).toBe('image/webp');
    expect(r.headers()['x-content-type-options']).toBe('nosniff');
    const served = await r.body();
    for (const marker of ['Exif', 'EXIF', 'E2E Camera', 'GPS'])
      expect(served.includes(Buffer.from(marker)), `${path} contains no "${marker}"`).toBe(false);
  }
  const loaded = (img: HTMLImageElement) => img.complete && img.naturalWidth;
  const thumb = page.getByRole('button', { name: 'Open photo 1' }).locator('img');
  await expect(thumb).toBeVisible();
  await expect.poll(() => thumb.evaluate(loaded), 'the thumbnail renders').toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Open photo 1' }).click();
  const full = page.getByRole('dialog').locator('img');
  await expect.poll(() => full.evaluate(loaded), 'the photo renders').toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open photo 1' }), 'focus returns').toBeFocused();

  // 3. Export: copying the bundle records an ExportRecord.
  await page.getByRole('link', { name: 'Export for a model' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Export for a model' })).toBeVisible();
  await expect(page.getByText(/About [\d,]+ tokens/)).toBeVisible();
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.getByText('Copied', { exact: false }).first()).toBeVisible();
  const bundle = await page.evaluate(() => navigator.clipboard.readText());
  expect(bundle.startsWith(`# Reading ${id.slice(0, 8)} — `), bundle.slice(0, 80)).toBe(true);
  expect(bundle).toContain(
    '- The Draw section is the complete and authoritative record of a physical draw made by the user. Do not add, remove, replace, reorder or "draw" cards, and do not propose that a card be drawn.',
  );
  expect(bundle).toContain('## Draw');
  expect(bundle).toContain('Two of Swords');
  const exports = await diary.get<{ destination: string; bundle_hash: string }[]>(
    `/api/readings/${id}/exports`,
  );
  expect(exports.map((e) => e.destination)).toEqual(['clipboard']);
  await expect(
    page.getByRole('region', { name: 'Exports of this reading' }).getByRole('listitem'),
  ).toHaveCount(1);

  // 4. Paste the reply; the app proposes the export it answers.
  await page.getByRole('link', { name: 'Back to the reading' }).click();
  await page.getByRole('link', { name: 'Paste a reply' }).click();
  await page.getByLabel('The full reply').fill(REPLY);
  await page.getByRole('combobox', { name: 'Provider' }).fill('anthropic');
  await page.getByRole('combobox', { name: 'Model' }).fill('claude-e2e');
  const found = page.getByRole('region', { name: 'What the reply contains' });
  await expect(found.getByText('A clear go or no-go signal for the beta arrives.')).toBeVisible();
  await expect(page.getByLabel('Answers the export')).not.toHaveValue('');
  await page.getByRole('button', { name: 'Save the reply' }).click();

  // 5. The interpretation is accepted, labelled as a model's, and flags the invented card.
  await expect(page.getByRole('heading', { level: 1, name: QUESTION })).toBeVisible();
  const interpretations = page.getByRole('region', { name: 'Interpretations' });
  await expect(
    interpretations.getByText(/names a card that is not in your draw: The Tower/),
  ).toBeVisible();
  await expect(interpretations.getByText('claude-e2e').first()).toBeVisible();
  const after = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(after.interpretations).toHaveLength(1);
  expect(after.interpretations[0]).toMatchObject({
    channel: 'paste',
    status: 'accepted',
    author: { type: 'llm', provider: 'anthropic', model: 'claude-e2e' },
  });
  expect(after.interpretations[0]?.prompt_ref, 'linked to the export it answers').not.toBeNull();
  expect(after.predictions).toHaveLength(1);
  expect(after.predictions[0]).toMatchObject({ status: 'open', check_in_at: expect.any(String) });

  // 6. Its check-in is waiting under Open loops.
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Open loops' })
    .click();
  const loop = page.getByRole('listitem').filter({ hasText: 'A clear go or no-go signal' });
  await expect(loop).toBeVisible();

  // 7. Record what happened; the loop closes and the reading shows the outcome.
  await loop.getByRole('button', { name: 'Record what happened' }).click();
  const dialog = page.getByRole('dialog', { name: 'What happened?' });
  await dialog.getByText('It happened', { exact: true }).click();
  await dialog.getByLabel('What happened').fill('The team agreed on a small beta.');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Recorded.', { exact: true })).toBeVisible();
  await expect(loop).toHaveCount(0);

  await page.goto(`/readings/${id}`);
  await expect(page.getByText('The team agreed on a small beta.')).toBeVisible();
  await expect(page.getByText('Happened', { exact: true })).toBeVisible();
  const final = await diary.get<ReadingDetail>(`/api/readings/${id}`);
  expect(final.predictions[0]?.status).toBe('confirmed');
  expect(final.followups).toHaveLength(1);
});
