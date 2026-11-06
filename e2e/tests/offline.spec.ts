// PWA and offline (SPEC §14.6, ADR-0012): recent readings open without a network, and logging out
// leaves nothing of them behind on the device.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { horseshoeBody } from '../harness/data.js';
import { E2E_ASSETS } from '../harness/paths.js';

// Going offline makes the browser log failed loads; that is the point of these tests.
// (Chromium says net::ERR_*; WebKit reports each failed load as an uncaught error too.)
test.use({
  allowConsole:
    /net::ERR_(FAILED|INTERNET_DISCONNECTED)|Response served by service worker is an error|^Cannot load \.?$|Load failed/,
});

/** Yesterday in Kuala Lumpur, as the app writes timestamps (inside the 90-day offline window). */
function yesterday(): string {
  const t = new Date(Date.now() - 24 * 3600_000 + 8 * 3600_000);
  return `${t.toISOString().slice(0, 19)}+08:00`;
}

/**
 * The first visit installs the service worker; the app (and its offline warm-up after login) runs
 * under it from the next load on, as for a person opening the app a second time.
 */
async function underServiceWorker(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

/** Every cached request URL, by cache name. */
function cacheContents(page: Page) {
  return page.evaluate(async () => {
    const out: Record<string, string[]> = {};
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      out[name] = (await cache.keys()).map((r) => new URL(r.url).pathname);
    }
    return out;
  });
}

const apiCached = async (page: Page) =>
  Object.entries(await cacheContents(page))
    .filter(([name]) => !name.startsWith('seshatlas-shell-'))
    .flatMap(([, urls]) => urls);

test('a recent reading opens offline without having been opened before', async ({
  page,
  context,
  diary,
  browserName,
}) => {
  test.fixme(
    browserName === 'webkit',
    'E2E-010: the warm-up can be stamped done before WebKit caches',
  );
  const question = 'Offline: is the garden ready?';
  const { reading } = await diary.createReading(
    horseshoeBody({ question, occurred_at: yesterday() }),
  );
  await openApp(page);
  await underServiceWorker(page);
  // After login the app warms the offline copy of the last 90 days.
  await expect
    .poll(() => apiCached(page), { timeout: 15_000 })
    .toContain(`/api/readings/${reading.id}`);

  await context.setOffline(true);
  await page.goto(`/readings/${reading.id}`);
  await expect(page.getByRole('heading', { level: 1, name: question })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /offline/i })).toBeVisible();
  await context.setOffline(false);
});

test('logging out forgets cached readings and photos, so nothing opens offline afterwards', async ({
  page,
  context,
  diary,
}) => {
  const question = 'Private: should I take the offer?';
  const { reading } = await diary.createReading(
    horseshoeBody({ question, occurred_at: yesterday() }),
  );
  const photo = await diary.upload(reading.id, {
    name: 'spread.jpg',
    mimeType: 'image/jpeg',
    buffer: readFileSync(join(E2E_ASSETS, 'photo-with-gps.jpg')),
  });
  await openApp(page);
  await underServiceWorker(page);
  await page.goto(`/readings/${reading.id}`);
  await expect(page.getByRole('heading', { level: 1, name: question })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open photo 1' }).locator('img')).toBeVisible();
  await page.getByRole('button', { name: 'Open photo 1' }).click();
  await expect(page.getByRole('dialog').locator('img')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect
    .poll(() => apiCached(page))
    .toEqual(
      expect.arrayContaining([`/api/readings/${reading.id}`, `/api/attachments/${photo.id}/thumb`]),
    );

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect.poll(() => apiCached(page), 'no cached API response or image is left').toEqual([]);

  // The browser's HTTP cache may still hold the photo bytes (E2E-005: now revalidated and cleared on
  // logout where supported); the app must not show it without the server saying yes.
  const statuses = await page.evaluate(
    (paths) => Promise.all(paths.map((p) => fetch(p).then((r) => r.status))),
    [`/api/attachments/${photo.id}`, `/api/attachments/${photo.id}/thumb`],
  );
  expect(statuses, 'photos are not served after logout').toEqual([401, 401]);

  // A reload while logged out must not cache anything new either.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  expect(await apiCached(page)).toEqual([]);

  await context.setOffline(true);
  await page.goto(`/readings/${reading.id}`);
  await expect(page.getByText('The diary could not be opened.')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(question);
  await context.setOffline(false);
});
