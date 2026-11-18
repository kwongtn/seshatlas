// MU.3: one browser profile, two people. What the first person left on the device (a draft, the service worker's copy of
// their readings) is not there for the second; the second, a member, sees no Backups, Mirror or Pack import; and the first
// signs back in to find their data intact. The second account is inserted straight into the database (harness/mu.ts):
// the invitation flow is MU.2's.
import type { Page } from '@playwright/test';
import { Diary, expect, openApp, PASSPHRASE, test } from '../fixtures.js';
import { horseshoeBody } from '../harness/data.js';
import { addAccount } from '../harness/mu.js';

// A fixed id (the suite uses no randomness): a valid UUID, not a v7 of any real record.
const BEA = {
  id: '0194a6b0-0000-7000-8000-00000000be11',
  name: 'Bea Member',
  username: 'bea',
  passphrase: 'maple harbour lantern quiet',
};
const ADA_USERNAME = 'ada-tester';
const ADA_DRAFT = 'Ada private draft: is the garden ready?';

/** Yesterday in Kuala Lumpur, inside the 90-day offline window. */
const yesterday = () => `${new Date(Date.now() - 16 * 3600_000).toISOString().slice(0, 19)}+08:00`;

/** The first visit installs the service worker; the app runs under it from the next load on. */
async function underServiceWorker(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

/** Every request path in the service worker's API and image caches. */
const apiCached = (page: Page) =>
  page.evaluate(async () => {
    const out: string[] = [];
    for (const name of await caches.keys()) {
      if (name.startsWith('seshatlas-shell-')) continue;
      for (const r of await (await caches.open(name)).keys()) out.push(new URL(r.url).pathname);
    }
    return out;
  });

const storage = (page: Page) => page.evaluate(() => Object.entries(localStorage));

test('one browser, two people: no draft or cached answer crosses over, a member sees no instance controls, and the first person comes back to their data', async ({
  page,
  diary,
  server,
}) => {
  const ada = (await diary.session()) as unknown as { user: { id: string } };
  const { reading } = await diary.createReading(
    horseshoeBody({ question: 'Ada: what is next?', occurred_at: yesterday() }),
  );

  // Ada is an administrator: the instance controls are there.
  await openApp(page, '/settings');
  await expect(page.getByRole('heading', { name: 'Backups' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Plain-file mirror' })).toBeVisible();
  await page.goto('/settings/packs');
  await expect(page.getByLabel('Pack file (.zip)')).toBeVisible();

  // Ada's service worker holds her readings, and she has an unsaved entry.
  await page.goto('/');
  await underServiceWorker(page);
  await expect
    .poll(() => apiCached(page), { timeout: 15_000 })
    .toContain(`/api/readings/${reading.id}`);
  await page.goto('/readings/new');
  await page.keyboard.type('star');
  await page.keyboard.press('Enter');
  await page.getByRole('textbox', { name: 'The question you asked' }).fill(ADA_DRAFT);
  await expect
    .poll(async () => (await storage(page)).map(([k]) => k))
    .toContain(`seshatlas:u:${ada.user.id}:draft:new:reading`);

  // Her session ends elsewhere; Bea has an account here and signs in on the same browser.
  await diary.send('POST', '/api/logout');
  await addAccount(server.dataDir, BEA);
  const bea = new Diary(page.context().request, server.url);
  await bea.session();
  await bea.send('POST', '/api/login', { username: BEA.username, passphrase: BEA.passphrase });

  await openApp(page, '/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(BEA.name);
  // Nothing of Ada's is left on the device: no key of hers, no draft, no copy of her reading in the worker.
  const entries = await storage(page);
  expect(entries.filter(([k, v]) => k.includes(ada.user.id) || v.includes(ADA_DRAFT))).toEqual([]);
  expect(entries.map(([k]) => k).filter((k) => k.includes('draft:'))).toEqual([]);
  expect(entries.find(([k]) => k === 'seshatlas:last-user')?.[1]).toBe(JSON.stringify(BEA.id));
  expect(await apiCached(page)).not.toContain(`/api/readings/${reading.id}`);
  await page.goto('/readings/new');
  await expect(page.getByText('Your unsaved entry is back.')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'The question you asked' })).toHaveValue('');

  // Bea is a member: no Backups, Mirror or Pack import, and the server agrees.
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Passphrase' }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Backups' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Plain-file mirror' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Backups' })).toHaveCount(0);
  await page.goto('/settings/packs');
  await expect(page.getByRole('heading', { name: 'Installed packs' })).toBeVisible();
  await expect(page.getByLabel('Pack file (.zip)')).toHaveCount(0);
  const refused = await bea.raw('GET', '/api/backups');
  expect(refused.status()).toBe(403);
  expect(((await refused.json()) as { code?: string }).code).toBe('ADMIN_ONLY');
  expect((await bea.raw('GET', `/api/readings/${reading.id}`)).status()).toBe(404);

  // Bea logs out; two people can log in now, so the form asks for the username. Ada signs back in: her data is intact.
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await page.getByLabel('Username').fill(ADA_USERNAME);
  await page.getByLabel('Passphrase').fill(PASSPHRASE);
  await page.getByRole('button', { name: 'Open diary' }).click();
  await expect(page.getByText('Ada Tester')).toBeVisible(); // the signed-in name, bottom of the sidebar
  await page.goto(`/readings/${reading.id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Ada: what is next?' })).toBeVisible();
  const still = await page.evaluate(() => Object.keys(localStorage));
  expect(still.filter((k) => k.includes(BEA.id))).toEqual([]);
});
