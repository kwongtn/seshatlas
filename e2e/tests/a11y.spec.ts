// Accessibility (WCAG 2.2 AA, IMPLEMENTATION §2.7): axe over every main screen in light and dark, in
// English and Chinese, with no serious or critical violation; focus returns after every dialog.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { type Diary, expect, NAME, openApp, PASSPHRASE, SETUP_CODE, test } from '../fixtures.js';
import { horseshoeBody } from '../harness/data.js';
import { E2E_ASSETS } from '../harness/paths.js';
import { animationsDone, answerFirstRun } from '../harness/ui.js';

const REPLY = (summary: string) =>
  `Text.\n\n\`\`\`json\n{ "seshatlas_trailer": 1, "summary": "${summary}", "predictions": [{ "text": "News.", "check_in_after_days": 2 }] }\n\`\`\``;

async function seed(diary: Diary) {
  const { reading } = await diary.createReading(horseshoeBody({ tags: ['work'] }));
  await diary.upload(reading.id, {
    name: 'spread.jpg',
    mimeType: 'image/jpeg',
    buffer: readFileSync(join(E2E_ASSETS, 'photo-with-gps.jpg')),
  });
  for (const model of ['model-a', 'model-b'])
    await diary.send('POST', `/api/readings/${reading.id}/interpretations`, {
      channel: 'paste',
      author: { provider: 'local', model },
      body_markdown: REPLY(`Summary from ${model}`),
    });
  await diary.send(
    'DELETE',
    `/api/readings/${(await diary.createReading(horseshoeBody({ question: 'Trashed' }))).reading.id}`,
  );
  return reading.id;
}

const screens = (id: string): [string, string][] => [
  ['home', '/'],
  ['new reading', '/readings/new'],
  ['daily card', '/readings/new?kind=daily_draw'],
  ['reading', `/readings/${id}`],
  ['edit', `/readings/${id}/edit`],
  ['export', `/readings/${id}/export`],
  ['paste', `/readings/${id}/paste`],
  ['write', `/readings/${id}/write`],
  ['compare', `/readings/${id}/compare`],
  ['timeline', '/timeline'],
  ['search', '/search?q=lighthouse'],
  ['open loops', '/loops'],
  ['library', '/library'],
  [
    'card',
    `/cards/${encodeURIComponent('tarot:major:18')}?deck=${encodeURIComponent('rws-1909@1.0.0')}`,
  ],
  ['settings', '/settings'],
  ['packs', '/settings/packs'],
  ['trash', '/settings/trash'],
  ['about', '/about'],
];

async function serious(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help} -> ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(' | ')}`,
    );
}

async function settled(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('.sk')).toHaveCount(0);
}

for (const locale of ['en', 'zh-CN'] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`every main screen passes axe (${locale}, ${scheme})`, async ({ page, diary }) => {
      test.setTimeout(120_000);
      const id = await seed(diary);
      await diary.updateSettings({ ui_locale: locale });
      await page.emulateMedia({ colorScheme: scheme });
      await openApp(page);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      for (const [name, path] of screens(id)) {
        await page.goto(path);
        await settled(page);
        expect.soft(await serious(page), `${name} (${path})`).toEqual([]);
      }
      // Deck and spread pages open from the library (a direct load is E2E-002).
      for (const [name, tab, link] of [
        ['deck', 0, /^(Rider|韦特)/],
        ['spread', 1, /^(Horseshoe|马蹄形)/],
      ] as const) {
        await page.goto('/library');
        await page.getByRole('tab').nth(tab).click();
        await page.getByRole('link', { name: link }).first().click();
        await settled(page);
        expect.soft(await serious(page), name).toEqual([]);
      }
    });
  }
}

test('setup and login screens pass axe in both themes', async ({ page, server }) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Welcome to Seshatlas' })).toBeVisible();
    await page.getByRole('button', { name: 'Create my diary' }).click(); // shows the field errors too
    expect.soft(await serious(page), `setup (${scheme})`).toEqual([]);
  }
  await page.getByLabel('Your name').fill(NAME);
  await page.getByLabel('Passphrase', { exact: true }).fill(PASSPHRASE);
  await page.getByLabel('Type it again').fill(PASSPHRASE);
  await page.getByLabel('Setup code').fill(SETUP_CODE);
  await page.getByRole('button', { name: 'Create my diary' }).click();
  await expect(
    page.getByRole('heading', { name: 'Are you new to divination or to this app?' }),
  ).toBeVisible();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await animationsDone(page); // the buttons fade between the themes
    expect.soft(await serious(page), `first-run question (${scheme})`).toEqual([]);
  }
  await answerFirstRun(page);
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeAttached();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  void server;
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    await page.getByRole('button', { name: 'Open diary' }).click(); // empty: shows the error state
    expect.soft(await serious(page), `login (${scheme})`).toEqual([]);
  }
});

test('focus returns to the control that opened each dialog (keyboard)', async ({ page, diary }) => {
  const id = await seed(diary);
  await openApp(page, `/readings/${id}`);
  await settled(page);
  const activate = async (name: string | RegExp) => {
    const opener = page.getByRole('button', { name }).first();
    await opener.focus();
    await page.keyboard.press('Enter');
    return opener;
  };
  /** Closes the open dialog with `act` and waits for its close event (the app's handler runs first). */
  const closeWith = async (act: () => Promise<void>) => {
    await page.evaluate(() => {
      const open = document.querySelector('dialog[open]');
      (window as { e2eDialogClosed?: Promise<void> }).e2eDialogClosed = new Promise<void>((done) =>
        open?.addEventListener('close', () => setTimeout(done), { once: true }),
      );
    });
    await act();
    await page.evaluate(() => (window as { e2eDialogClosed?: Promise<void> }).e2eDialogClosed);
  };
  const pressEscape = () => page.keyboard.press('Escape');

  let opener = await activate('Open photo 1');
  await expect(page.getByRole('dialog')).toBeVisible();
  await closeWith(pressEscape);
  await expect(opener, 'focus back after the photo dialog').toBeFocused();

  opener = await activate('Record what happened');
  const followUp = page.getByRole('dialog', { name: 'What happened?' });
  await expect(followUp).toBeVisible();
  await closeWith(async () => {
    await followUp.getByRole('button', { name: 'Cancel' }).focus();
    await page.keyboard.press('Enter');
  });
  await expect(opener, 'focus back after the follow-up dialog').toBeFocused();

  await page.locator('main').focus();
  await page.keyboard.press('?');
  const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(help).toBeVisible();
  await closeWith(pressEscape);
  await expect(page.locator('main'), 'focus back after the help dialog').toBeFocused();

  await page.goto('/timeline');
  await settled(page);
  opener = await activate('Filters');
  await expect(page.getByRole('dialog', { name: 'Filter readings' })).toBeVisible();
  await closeWith(pressEscape);
  await expect(opener, 'focus back after the filters dialog').toBeFocused();

  await page.goto('/settings/trash');
  await settled(page);
  opener = await activate('Delete forever: “Trashed”');
  await expect(page.getByRole('dialog', { name: 'Delete this reading forever?' })).toBeVisible();
  await closeWith(pressEscape);
  await expect(opener, 'focus back after the purge dialog').toBeFocused();
});

test('the skip link moves keyboard focus to the main content', async ({
  page,
  diary,
  browserName,
}) => {
  test.skip(
    browserName === 'webkit',
    'Safari moves Tab between form fields only, unless "Press Tab to highlight each item" is on',
  );
  void diary;
  await openApp(page, '/timeline');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
});
