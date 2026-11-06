// Accessibility of the M4 screens (WCAG 2.2 AA): axe with no serious or critical violation in English
// and Chinese, light and dark, also with each dialog open; no sideways scrolling on a phone. With
// M4_SHOTS=<dir> the same walk saves screenshots at 1280 and 390 px for a human to look at.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import {
  AUTHOR,
  authorizeUrl,
  callTool,
  exchange,
  pkce,
  register,
  reply,
  type Tokens,
} from '../harness/m4.js';

test.use({ oauth: true });

const ALL = [
  'packs:read',
  'readings:read',
  'entities:read',
  'entities:read_sensitive',
  'context:read',
  'stats:read',
  'interpretations:write',
];

async function consentFor(origin: string, name: string) {
  const id = await register(origin, name);
  const { verifier, challenge } = pkce();
  const res = await fetch(authorizeUrl(origin, id, challenge), { redirect: 'manual' });
  const location = res.headers.get('location') as string;
  return {
    id,
    verifier,
    request: new URL(location, origin).searchParams.get('request') as string,
    path: location,
  };
}

async function seed(diary: Diary, origin: string) {
  const { reading } = await diary.createReading(
    readingBody({ question: 'Where should I put my energy this month?' }),
  );
  const first = await consentFor(origin, 'Claude connector');
  const decision = await diary.send<{ redirect_to: string }>(
    'POST',
    `/api/oauth/requests/${first.request}/decision`,
    { decision: 'approve', scopes: ALL, redaction_profile: 'pseudonymize', can_see_clients: false },
  );
  const code = new URL(decision.redirect_to).searchParams.get('code') as string;
  const tokens = (await (await exchange(origin, first.id, code, first.verifier)).json()) as Tokens;
  for (const [i, text] of ['First view.', 'Second view, longer. '.repeat(8)].entries())
    await callTool(origin, tokens.access_token, 'add_interpretation', {
      reading_id: reading.id,
      body_markdown: reply(
        `${text}\n\n- a point\n- another point`,
        'A decision becomes clearer.',
        i ? ['The Magician'] : ['The Star'],
      ),
      author: AUTHOR,
    });
  const queue = await diary.get<{ items: { id: string }[] }>('/api/pending');
  // one accepted (so the reading shows "via ..."), one left waiting
  await diary.send(
    'POST',
    `/api/interpretations/${(queue.items[0] as { id: string }).id}/accept`,
    {},
  );
  await diary.send('POST', '/api/connected-apps/local-tokens', { name: 'Claude Desktop' });
  const old = await consentFor(origin, 'Old connector');
  await diary.send('POST', `/api/oauth/requests/${old.request}/decision`, {
    decision: 'approve',
    scopes: ['readings:read'],
    redaction_profile: 'strip',
    can_see_clients: false,
  });
  await diary.send('POST', `/api/connected-apps/${old.id}/revoke`);
  const open = await consentFor(origin, 'Newcomer');
  return { reading: reading.id, consent: open.path };
}

const screens = (s: Awaited<ReturnType<typeof seed>>): [string, string][] => [
  ['consent', s.consent],
  ['consent ended', '/oauth/consent?request=req_gone-0000001'],
  ['pending', '/pending'],
  ['pending for a reading', `/pending?reading=${s.reading}`],
  ['connected apps', '/settings/apps'],
  ['audit log', '/settings/audit'],
  ['audit log of an app', '/settings/audit?actor=mcp%3A&action=mcp.tool_call'],
  ['reading', `/readings/${s.reading}`],
  ['settings', '/settings'],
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
    test(`M4 screens pass axe (${locale}, ${scheme})`, async ({ page, diary, server }) => {
      test.setTimeout(150_000);
      const s = await seed(diary, server.url);
      await diary.updateSettings({ ui_locale: locale });
      // No opening animation: axe must not measure a dialog half way through fading in.
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await openApp(page);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      for (const [name, path] of screens(s)) {
        await page.goto(path);
        await settled(page);
        expect.soft(await serious(page), `${name} (${path})`).toEqual([]);
      }

      // The dialogs, open: edit an app, create a token, reveal it, reject an item.
      await page.goto('/settings/apps');
      await settled(page);
      await page
        .getByRole('button', { name: /^(Edit|编辑) / })
        .first()
        .click();
      await expect(page.getByRole('dialog')).toBeVisible();
      expect.soft(await serious(page), 'edit dialog').toEqual([]);
      await page.keyboard.press('Escape');
      await page
        .getByRole('button', { name: /^(Create a local token|创建本地令牌)$/ })
        .first()
        .click();
      expect.soft(await serious(page), 'create token dialog').toEqual([]);
      await page.getByRole('dialog').locator('button[type=submit]').click();
      await expect(page.getByRole('dialog').getByRole('textbox').first()).toHaveValue(/^slp_/);
      expect.soft(await serious(page), 'token reveal dialog').toEqual([]);
      await page.keyboard.press('Escape');
      await page.goto('/pending');
      await settled(page);
      await page
        .getByRole('button', { name: /^(Edit, then accept|编辑后采纳)/ })
        .first()
        .click();
      expect.soft(await serious(page), 'pending item being edited').toEqual([]);
      await page
        .getByRole('button', { name: /^(Cancel|取消)$/ })
        .first()
        .click();
      await page
        .getByRole('button', { name: /^(Reject|拒绝)/ })
        .first()
        .click();
      await expect(page.getByRole('dialog')).toBeVisible();
      expect.soft(await serious(page), 'reject dialog').toEqual([]);
    });
  }
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('M4 screens fit without sideways scrolling, and the badge is in the top bar', async ({
    page,
    diary,
    server,
  }) => {
    test.setTimeout(120_000);
    const s = await seed(diary, server.url);
    await openApp(page);
    for (const [name, path] of screens(s)) {
      await page.goto(path);
      await settled(page);
      expect
        .soft(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
          `${name}: no sideways scrolling`,
        )
        .toBe(true);
    }
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Pending, 1 waiting' })).toBeVisible();
    // The consent buttons are reachable by scrolling and are at least 44 px tall.
    await page.goto(s.consent);
    await settled(page);
    for (const name of ['Approve', 'Deny']) {
      const box = await page.getByRole('button', { name }).boundingBox();
      expect(box?.height, `${name} is a comfortable target`).toBeGreaterThanOrEqual(44);
    }
  });
});

// Screenshots for a human review (not a test of anything else): M4_SHOTS=/some/dir.
const shots = process.env.M4_SHOTS;
test.describe('screenshots', () => {
  test.skip(!shots, 'set M4_SHOTS=<dir> to write screenshots');
  for (const [width, height, locale, scheme] of [
    [1280, 900, 'en', 'light'],
    [390, 844, 'en', 'light'],
    [1280, 900, 'zh-CN', 'dark'],
    [390, 844, 'zh-CN', 'dark'],
  ] as const) {
    test(`screenshots ${width} ${locale} ${scheme}`, async ({ page, diary, server }) => {
      test.setTimeout(150_000);
      const dir = join(shots as string, `${width}-${locale}-${scheme}`);
      mkdirSync(dir, { recursive: true });
      await page.setViewportSize({ width, height });
      const s = await seed(diary, server.url);
      await diary.updateSettings({ ui_locale: locale });
      await page.emulateMedia({ colorScheme: scheme });
      await openApp(page);
      for (const [name, path] of screens(s)) {
        await page.goto(path);
        await settled(page);
        await page.screenshot({
          path: join(dir, `${name.replaceAll(' ', '-')}.png`),
          fullPage: true,
        });
      }
      await page.goto('/settings/apps');
      await settled(page);
      await page
        .getByRole('button', { name: /^(Create a local token|创建本地令牌)$/ })
        .first()
        .click();
      await page.getByRole('dialog').screenshot({ path: join(dir, 'dialog-create-token.png') });
      await page.getByRole('dialog').locator('button[type=submit]').click();
      await expect(page.getByRole('dialog').getByRole('textbox').first()).toHaveValue(/^slp_/);
      await page.getByRole('dialog').screenshot({ path: join(dir, 'dialog-token-reveal.png') });
      await page.keyboard.press('Escape');
      await page.goto('/pending');
      await settled(page);
      await page
        .getByRole('button', { name: /^(Edit, then accept|编辑后采纳)/ })
        .first()
        .click();
      await page
        .locator('article')
        .first()
        .screenshot({ path: join(dir, 'pending-editing.png') });
    });
  }
});
