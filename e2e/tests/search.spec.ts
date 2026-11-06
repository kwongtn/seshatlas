// SPEC §8.5 search and filters, in Latin and Chinese; user text that looks like HTML stays text on
// every screen, in snippets and in exports.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { horseshoeBody, readingBody } from '../harness/data.js';
import { E2E_ASSETS } from '../harness/paths.js';

const HOSTILE =
  '<img src=x onerror="window.__pwned=1"> <script>window.__pwned=2</script> xsscanary';

async function seed(diary: Diary) {
  const lighthouse = await diary.createReading(
    horseshoeBody({ tags: ['work'], context_notes: 'The garden smelled of rain.' }),
  );
  await diary.upload(lighthouse.reading.id, {
    name: 'spread.jpg',
    mimeType: 'image/jpeg',
    buffer: readFileSync(join(E2E_ASSETS, 'photo-with-gps.jpg')),
  });
  const chinese = await diary.createReading(
    readingBody({
      question: '我应该换工作吗？',
      context_notes: '关于新工作的机会，心里有点乱。',
      tags: ['工作'],
      occurred_at: '2026-10-30T09:00:00+08:00',
    }),
  );
  const hostile = await diary.createReading(
    readingBody({
      question: HOSTILE,
      context_notes: '<b>not bold</b> [click](javascript:window.__pwned=3)',
      occurred_at: '2026-10-29T09:00:00+08:00',
    }),
  );
  return {
    lighthouse: lighthouse.reading.id,
    chinese: chinese.reading.id,
    hostile: hostile.reading.id,
  };
}

async function search(page: Page, q: string) {
  const box = page.getByRole('searchbox', { name: 'Search your diary' });
  await box.fill(q);
  return page.getByRole('region', { name: 'Readings' });
}

/** Nothing the person typed became markup or ran. */
async function expectInert(page: Page) {
  expect(await page.evaluate(() => (window as { __pwned?: number }).__pwned)).toBeUndefined();
  await expect(page.locator('img[src="x"], main script, main b')).toHaveCount(0);
  await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);
}

test('search finds readings by Latin words, Chinese words and card names, with highlighted snippets', async ({
  page,
  diary,
}) => {
  await seed(diary);
  await openApp(page, '/search');
  await expect(page.getByText('What are you looking for?')).toBeVisible();

  let results = await search(page, 'garden');
  await expect(results.getByRole('link', { name: /Project Lighthouse/ })).toBeVisible();
  await expect(results.locator('mark').first()).toHaveText(/garden/i);
  await expect(results.getByRole('article')).toHaveCount(1);

  results = await search(page, '新工作');
  await expect(results.getByRole('link', { name: /我应该换工作吗/ })).toBeVisible();
  await expect(results.locator('mark').first()).toContainText('新工作');

  results = await search(page, '工作');
  await expect(results.getByRole('link', { name: /我应该换工作吗/ })).toBeVisible();

  await search(page, 'Temperance');
  await expect(
    page
      .getByRole('region', { name: 'Cards' })
      .getByText(/Temperance|节制/)
      .first(),
  ).toBeVisible();

  await search(page, 'nothingmatchesthis');
  await expect(page.getByText('Nothing found for “nothingmatchesthis”')).toBeVisible();
});

test('timeline filters narrow the list (with a photo)', async ({ page, diary }) => {
  await seed(diary);
  await openApp(page, '/timeline');
  const list = page.getByRole('region', { name: 'Readings' });
  await expect(list.getByRole('article')).toHaveCount(3);
  await page.getByRole('button', { name: 'Filters' }).click();
  const dialog = page.getByRole('dialog', { name: 'Filter readings' });
  await dialog.getByLabel('Photos').selectOption({ label: 'With a photo' });
  await dialog.getByRole('button', { name: 'Show readings' }).click();
  await expect(list.getByRole('article')).toHaveCount(1);
  await expect(list.getByText('Project Lighthouse: beta now or later?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filters (1)' })).toBeVisible();
});

test('a question written as HTML stays text in lists, snippets, the reading, the export and replies', async ({
  page,
  diary,
}) => {
  const { hostile } = await seed(diary);
  await diary.send('POST', `/api/readings/${hostile}/interpretations`, {
    channel: 'paste',
    author: { provider: 'local', model: 'e2e-model' },
    body_markdown: `Reply with markup: ${HOSTILE}\n\n[a link](javascript:window.__pwned=4) <iframe src="https://example.com"></iframe>`,
  });

  await openApp(page, '/');
  await expect(page.getByText(HOSTILE).first()).toBeVisible();
  await expectInert(page);

  await page.goto('/timeline');
  await expect(page.getByText(HOSTILE).first()).toBeVisible();
  await expectInert(page);

  await page.goto('/search');
  const results = await search(page, 'xsscanary');
  await expect(results.getByText('xsscanary')).toBeVisible();
  await expect(results.getByText('<script>', { exact: false }).first()).toBeVisible();
  await expectInert(page);

  await page.goto(`/readings/${hostile}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(HOSTILE);
  await expect(page.getByText('<b>not bold</b>', { exact: false })).toBeVisible();
  await expect(page.getByText('Reply with markup:', { exact: false })).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  await expectInert(page);

  await page.goto(`/readings/${hostile}/export`);
  const preview = page.getByRole('region', { name: 'Preview' }).last();
  await expect(preview).toContainText(HOSTILE);
  await expectInert(page);
  const bundle = await diary.send<{ markdown: string }>(
    'POST',
    `/api/readings/${hostile}/bundle-preview`,
    {},
  );
  expect(bundle.markdown, 'the bundle carries the question exactly as typed').toContain(HOSTILE);
});
