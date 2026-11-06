// Backups in Settings: Back up now, the nightly schedule, and an encrypted archive that only the
// owner's key opens. The nightly run itself is proven with a fake clock in the server tests
// (apps/server/src/jobs/scheduler.test.ts); here the whole path from the button to the file is real.
import { execFile } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import AxeBuilder from '@axe-core/playwright';
import { generateIdentity, identityToRecipient } from 'age-encryption';
import { Diary, expect, openApp, test } from '../fixtures.js';
import { removeDir, seshatctlRaw, startServer } from '../harness/server.js';

const run = promisify(execFile);

test('Back up now writes a private archive that Settings lists; the schedule saves and sticks', async ({
  page,
  diary,
  server,
}) => {
  await openApp(page, '/settings');
  const backups = page.getByRole('region', { name: 'Backups', exact: true });
  await expect(backups.getByText('Never').first()).toBeVisible();
  await expect(backups.getByText(/not encrypted/i)).toBeVisible();
  await expect(backups.getByText(/No backups yet/)).toBeVisible();

  await backups.getByRole('button', { name: 'Back up now' }).click();
  await expect(page.getByText(/^Backup written: seshatlas-backup-.*\.tar\.gz /)).toBeVisible();
  const row = backups.getByRole('row').filter({ hasText: /seshatlas-backup-.*\.tar\.gz/ });
  await expect(row).toHaveCount(1);
  await expect(backups.getByText('Succeeded').first()).toBeVisible();

  const dir = join(server.dataDir, 'backups');
  const [name] = await readdir(dir);
  expect(name).toMatch(/^seshatlas-backup-\d{8}T\d{6}Z\.tar\.gz$/);
  expect((await stat(join(dir, name ?? ''))).mode & 0o777, 'owner only').toBe(0o600);
  expect((await stat(dir)).mode & 0o777).toBe(0o700);
  await run('tar', ['-tzf', join(dir, name ?? '')]);

  // the schedule: switch off, change the time and the count, save, reload
  const nightly = page.getByRole('region', { name: 'Nightly backup and mirror' });
  const sw = nightly.getByRole('switch', { name: 'Run every night' });
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await sw.click();
  await nightly.getByLabel('Backups to keep').fill('3');
  await nightly.getByRole('button', { name: /Save/ }).click();
  await expect(page.getByText('Settings saved', { exact: true })).toBeVisible();
  await page.reload();
  const again = page.getByRole('region', { name: 'Nightly backup and mirror' });
  await expect(again.getByRole('switch', { name: 'Run every night' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await expect(again.getByLabel('Backups to keep')).toHaveValue('3');
  await expect(page.getByText('The nightly backup is switched off.')).toBeVisible();
  const s = await diary.get<{ enabled: boolean; keep: number; next_run_at: string | null }>(
    '/api/backups',
  );
  expect(s).toMatchObject({ enabled: false, keep: 3, next_run_at: null });

  // a bad count never leaves the page
  await again.getByLabel('Backups to keep').fill('0');
  await again.getByRole('button', { name: /Save/ }).click();
  await expect(again.getByText('Enter a whole number from 1 to 60.')).toBeVisible();
  await expect(again.getByLabel('Backups to keep')).toBeFocused();
});

test('with an age key configured the archive is encrypted, and seshatctl backup decrypt restores it', async ({
  browser,
}) => {
  const identity = await generateIdentity();
  const recipient = await identityToRecipient(identity);
  const server = await startServer({ env: { SESHATLAS_BACKUP_AGE_RECIPIENT: recipient } });
  const context = await browser.newContext({ baseURL: server.url });
  const page = await context.newPage();
  try {
    const diary = new Diary(context.request, server.url);
    await diary.setup();
    await diary.createReading({
      kind: 'reading',
      method: 'tarot',
      occurred_at: '2026-10-31T17:48:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      question: 'Marker-Q-e2e-7f3a: stay or go?',
      deck_ref: 'rws-1909@1.0.0',
      spread_ref: 'three-card@1.0.0',
      placements: [
        { role: 'position', position_key: 'p1', card_ref: 'rws-1909/pentacles-08', sequence: 1 },
        { role: 'position', position_key: 'p2', card_ref: 'rws-1909/swords-02', sequence: 2 },
        { role: 'position', position_key: 'p3', card_ref: 'rws-1909/major-18', sequence: 3 },
      ],
    });
    await openApp(page, '/settings');
    const backups = page.getByRole('region', { name: 'Backups', exact: true });
    await expect(backups.getByText(/encrypted with your age key/i)).toBeVisible();
    await backups.getByRole('button', { name: 'Back up now' }).click();
    const row = backups.getByRole('row').filter({ hasText: /\.tar\.gz\.age/ });
    await expect(row).toHaveCount(1);
    await expect(row.getByText('Encrypted')).toBeVisible();

    const dir = join(server.dataDir, 'backups');
    const [name] = await readdir(dir);
    expect(name).toMatch(/\.tar\.gz\.age$/);
    const file = join(dir, name ?? '');
    const bytes = await readFile(file);
    expect(bytes.subarray(0, 21).toString('latin1')).toBe('age-encryption.org/v1');
    expect(bytes.includes('Marker-Q-e2e-7f3a')).toBe(false);
    await expect(run('tar', ['-tzf', file])).rejects.toThrow();

    const keyFile = join(server.dataDir, '..', `age-key-${process.pid}-${Date.now()}.txt`);
    const { writeFile, rm } = await import('node:fs/promises');
    await writeFile(keyFile, `# public key: ${recipient}\n${identity}\n`, { mode: 0o600 });
    const out = `${file}.restored.tar.gz`;
    try {
      const said = await seshatctlRaw([
        'backup',
        'decrypt',
        file,
        '--identity',
        keyFile,
        '--out',
        out,
      ]);
      expect(said).toContain('decrypted to');
      expect(said).not.toContain(identity);
      expect((await run('tar', ['-tzf', out])).stdout).toContain('db.sqlite');
    } finally {
      await rm(keyFile, { force: true });
    }
  } finally {
    await context.close();
    await server.stop();
    await removeDir(server.dataDir);
  }
});

test('Settings shows where you are logged in, logs another device out, and logs everywhere else out', async ({
  page,
  diary,
  server,
  browser,
}) => {
  const others = await Promise.all(
    [0, 1].map(async () => {
      const context = await browser.newContext({
        baseURL: server.url,
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0',
      });
      const d = new Diary(context.request, server.url);
      await d.login();
      return { context, d };
    }),
  );
  try {
    await openApp(page, '/settings');
    const sessions = page.getByRole('region', { name: 'Where you are logged in' });
    const list = sessions.getByRole('list', { name: 'Logged-in sessions' });
    await expect(list.getByRole('listitem')).toHaveCount(3);
    await expect(list.getByText('This device')).toHaveCount(1);
    await expect(list.getByText('Firefox on Linux')).toHaveCount(2);
    // only a coarse network, never the address itself
    await expect(list.getByText('Network 127.0.0.0/24').first()).toBeVisible();
    await expect(sessions).not.toContainText('127.0.0.1');
    const raw = await diary.get<{ items: Record<string, unknown>[] }>('/api/sessions');
    expect(JSON.stringify(raw)).not.toMatch(/token|hash|127\.0\.0\.1/);

    // axe on the section while it is full
    const axe = await new AxeBuilder({ page })
      .include('#sessions')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
      [],
    );

    await sessions
      .getByRole('button', { name: /^Log out: Firefox on Linux/ })
      .first()
      .click();
    await expect(list.getByRole('listitem')).toHaveCount(2);
    const gone = await Promise.all(others.map((o) => o.context.request.get('/api/settings')));
    expect(gone.map((r) => r.status()).sort(), 'exactly one device was logged out').toEqual([
      200, 401,
    ]);

    await sessions.getByRole('button', { name: 'Log out everywhere else' }).click();
    await expect(page.getByText('1 other session was logged out.')).toBeVisible();
    await expect(sessions.getByText('This is the only device logged in.')).toBeVisible();
    for (const o of others)
      expect((await o.context.request.get('/api/settings')).status()).toBe(401);
    // this session stays
    expect((await page.context().request.get('/api/settings')).status()).toBe(200);
  } finally {
    await Promise.all(others.map((o) => o.context.close()));
  }
});

for (const scheme of ['light', 'dark'] as const) {
  for (const locale of ['en', 'zh-CN'] as const) {
    test(`backups, schedule and sessions pass axe in ${locale}, ${scheme} (with data), no sideways scroll on a phone`, async ({
      page,
      diary,
      server,
      browser,
    }) => {
      await diary.updateSettings({ ui_locale: locale });
      await diary.send('POST', '/api/backups/run');
      await diary.send('POST', '/api/mirror/export');
      const other = await browser.newContext({ baseURL: server.url });
      try {
        await new Diary(other.request, server.url).login();
        await page.emulateMedia({ colorScheme: scheme });
        await openApp(page, '/settings');
        await expect(page.locator('#sessions').getByRole('listitem')).toHaveCount(2);
        await expect(page.locator('#backups').getByRole('row')).toHaveCount(2); // header + one archive
        const result = await new AxeBuilder({ page })
          .include('#sessions')
          .include('#backups')
          .include('#nightly')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(
          result.violations.map(
            (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
          ),
        ).toEqual([]);
        await page.setViewportSize({ width: 390, height: 800 });
        await page.locator('#backups').scrollIntoViewIfNeeded();
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, 'no horizontal scrolling at 390 px').toBeLessThanOrEqual(0);
      } finally {
        await other.close();
      }
    });
  }
}
