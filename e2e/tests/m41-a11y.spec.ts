// Accessibility of the M4.1 screens (WCAG 2.2 AA): axe with no serious or critical finding in English and
// Chinese, light and dark, with each new dialog open; no sideways scrolling on a phone. With M41_SHOTS=<dir>
// the same walk saves screenshots at 1280 and 390 px for a human to look at.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { AUTHOR, authorizeUrl, callTool, pkce, register, reply } from '../harness/m4.js';
import {
  answerCallback,
  connect,
  type McpStatusView,
  mcpCall,
  probeFor,
  serious,
  settled,
} from '../harness/m41.js';

test.use({ oauth: true });

/** A consent request id for an app, taken from the redirect the server answers /oauth/authorize with. */
async function consentFor(origin: string, clientId: string, scope?: string) {
  const { challenge } = pkce();
  const res = await fetch(authorizeUrl(origin, clientId, challenge, scope ? { scope } : {}), {
    redirect: 'manual',
  });
  const location = res.headers.get('location') as string;
  return new URL(location, origin).searchParams.get('request') as string;
}

async function seed(diary: Diary, origin: string, page: Parameters<typeof answerCallback>[0]) {
  await answerCallback(page);
  const { default_scopes: defaults = [] } = await diary.get<McpStatusView>('/api/mcp/status');
  const probe = probeFor(defaults);
  const { reading } = await diary.createReading(
    readingBody({ question: 'Where should I put my energy this month?' }),
  );

  // an app that connected with the minimal set and was refused: a request waiting
  const { clientId, tokens } = await connect(page, origin, 'Claude connector', {
    decide: (p) => p.getByRole('button', { name: /^(Approve|批准)$/ }).click(),
  });
  await mcpCall(origin, tokens.access_token, probe.tool, probe.args);

  // a local token refused something high-risk, and one that proposes text
  const bridge = await diary.send<{ token: string }>('POST', '/api/connected-apps/local-tokens', {
    name: 'Claude Desktop',
    scopes: defaults,
  });
  await mcpCall(origin, bridge.token, 'get_entity_chart', {
    entity_id: '0192f3b2-7c1e-7a00-8000-000000000009',
  });
  const proposer = await diary.send<{ token: string }>('POST', '/api/connected-apps/local-tokens', {
    name: 'Proposer',
    scopes: ['interpretations:write'],
  });
  await callTool(origin, proposer.token, 'add_interpretation', {
    reading_id: reading.id,
    body_markdown: reply(
      'A calm view.\n\n- a point\n- another point',
      'A decision becomes clearer.',
    ),
    author: AUTHOR,
  });

  // consent screens: a new app that sent nothing, and the returning app asking for more
  const newcomer = await consentFor(origin, await register(origin, 'Newcomer'));
  const step = await consentFor(
    origin,
    clientId,
    [...defaults, probe.scope, 'stats:read'].join(' '),
  );
  return { reading: reading.id, newcomer, step };
}

const screens = (s: Awaited<ReturnType<typeof seed>>): [string, string][] => [
  ['home', '/'],
  ['consent new app', `/oauth/consent?request=${s.newcomer}`],
  ['consent step up', `/oauth/consent?request=${s.step}`],
  ['connected apps', '/settings/apps'],
  ['permissions', '/settings/permissions'],
  ['pending requests', '/pending?tab=requests'],
  ['pending proposals', '/pending'],
  ['settings', '/settings'],
];

const ask = /^(Review the request from|查看 .* 的请求)/;

async function dialogs(
  page: Parameters<typeof settled>[0],
  diary: Diary,
  check: (name: string) => Promise<void>,
) {
  // the permission dialog, and its "give more" fold
  await page.goto('/pending?tab=requests');
  await settled(page);
  await page.getByRole('button', { name: ask }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check('permission dialog');
  await page.getByRole('dialog').locator('summary').first().click();
  await check('permission dialog, give more open');
  await page.keyboard.press('Escape');

  // the accept confirmation
  await page.goto('/pending');
  await settled(page);
  await page
    .getByRole('button', { name: /^(Accept as it is|原样采纳)/ })
    .first()
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check('accept confirmation');
  await page.keyboard.press('Escape');

  // a high-risk grant in the overview asks first
  await page.goto('/settings/permissions');
  await settled(page);
  await page
    .locator('.perm.high')
    .getByRole('button', { name: /^(Allow|允许)/ })
    .first()
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check('high-risk confirmation');
  await page.keyboard.press('Escape');

  // consent with "also give it" open
  await page.goto('/settings/apps');
  await settled(page);
  await page
    .getByRole('button', { name: /^(Create a local token|创建本地令牌)$/ })
    .first()
    .click();
  await page.getByRole('dialog').locator('summary').first().click();
  await check('token dialog, more permissions open');
  await page.keyboard.press('Escape');

  // MCP off, then the confirmation for turning it on
  await diary.enableMcp(false);
  await page.goto('/settings/apps');
  await settled(page);
  await check('connected apps, MCP off');
  await page.getByRole('switch').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check('MCP switch confirmation');
  await page.keyboard.press('Escape');
  await diary.enableMcp(true);
}

for (const locale of ['en', 'zh-CN'] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`M4.1 screens pass axe (${locale}, ${scheme})`, async ({ page, diary, server }) => {
      test.setTimeout(180_000);
      const s = await seed(diary, server.url, page);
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
      // the redaction switch with its warning showing, on the settings page
      await page.goto('/settings');
      await settled(page);
      await page.locator('#privacy').getByRole('switch').last().click();
      expect.soft(await serious(page), 'settings, unlinked names warning').toEqual([]);
      await dialogs(page, diary, async (name) => {
        expect.soft(await serious(page), name).toEqual([]);
      });
    });
  }
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the M4.1 screens fit without sideways scrolling, and both marks are in the top bar', async ({
    page,
    diary,
    server,
  }) => {
    test.setTimeout(150_000);
    const s = await seed(diary, server.url, page);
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
    await expect(
      page.getByRole('link', { name: 'Pending, 1 waiting, 2 apps are asking for more access' }),
    ).toBeVisible();
    // the permission dialog is a bottom-reachable sheet: its buttons are comfortable targets
    await page.goto('/pending?tab=requests');
    await settled(page);
    await page.getByRole('button', { name: ask }).first().click();
    for (const name of ['Allow', 'Deny']) {
      const box = await page
        .getByRole('dialog')
        .getByRole('button', { name, exact: true })
        .boundingBox();
      expect(box?.height, `${name} is a comfortable target`).toBeGreaterThanOrEqual(44);
    }
  });
});

// Screenshots for a human review: M41_SHOTS=/some/dir.
const shots = process.env.M41_SHOTS;
test.describe('screenshots', () => {
  test.skip(!shots, 'set M41_SHOTS=<dir> to write screenshots');
  for (const [width, height, locale, scheme] of [
    [1280, 900, 'en', 'light'],
    [390, 844, 'en', 'light'],
    [1280, 900, 'en', 'dark'],
    [390, 844, 'en', 'dark'],
    [1280, 900, 'zh-CN', 'light'],
    [390, 844, 'zh-CN', 'light'],
    [1280, 900, 'zh-CN', 'dark'],
    [390, 844, 'zh-CN', 'dark'],
  ] as const) {
    test(`screenshots ${width} ${locale} ${scheme}`, async ({ page, diary, server }) => {
      test.setTimeout(180_000);
      const dir = join(shots as string, `${width}-${locale}-${scheme}`);
      mkdirSync(dir, { recursive: true });
      await page.setViewportSize({ width, height });
      const s = await seed(diary, server.url, page);
      await diary.updateSettings({ ui_locale: locale });
      await page.emulateMedia({ colorScheme: scheme });
      await openApp(page);
      const file = (name: string) => join(dir, `${name.replaceAll(/[ ,]+/g, '-')}.png`);
      for (const [name, path] of screens(s)) {
        await page.goto(path);
        await settled(page);
        await page.screenshot({ path: file(name), fullPage: true });
      }
      await page.goto('/settings');
      await settled(page);
      await page.locator('#privacy').getByRole('switch').last().click();
      await page.locator('#privacy').screenshot({ path: file('settings unlinked off') });
      await page.locator('#backups').screenshot({ path: file('settings backups') });
      await dialogs(page, diary, async (name) => {
        const open = page.getByRole('dialog');
        if (await open.count()) await open.screenshot({ path: file(`dialog ${name}`) });
        else await page.screenshot({ path: file(name), fullPage: true });
      });
    });
  }
});
