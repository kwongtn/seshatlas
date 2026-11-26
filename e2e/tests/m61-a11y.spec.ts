// Accessibility of the M6.1 screens (WCAG 2.2 AA): axe with no skipped rule on Settings > Charts (all three groups), Settings >
// Packs with the chart adapters, the Western tab with its written details and with symbols only on the wheel, About and the second confirm before a powerful
// permission (consent screen and permission dialog), in English, 简体中文 and 繁體中文, light and dark; the Charts form and the
// second confirm work with the keyboard alone, with a visible focus ring; on a phone nothing scrolls the page sideways and the
// wheel fits its width with every label inside the drawing. M61_SHOTS=<dir> also writes screenshots for a human to look at.
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { zipDir } from '../harness/data.js';
import { authorizeUrl, exchange, pkce, register } from '../harness/m4.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { answerCallback, mcpCall } from '../harness/m41.js';
import { ephemeris, SENNA, secondConfirm, shotsDir, still } from '../harness/m61.js';
import { FIXTURES } from '../harness/paths.js';
import { setPersonal } from '../harness/ui.js';

const DETAILS_KEY = 'seshatlas.charts.western.details';
const CHART = { entity_id: '0192f3b2-7c1e-7a00-8000-000000000009' };
const LOCALES = ['en', 'zh-CN', 'zh-TW'] as const;

async function seed(diary: Diary) {
  const born = await person(diary, 'Ayrton Published', { birth: SENNA, gender: 'male' });
  // A second 紫微 pack, chosen: Settings > Packs and > Charts then show a chart-data pack with its schools.
  const imported = await diary.importPack(zipDir(join(FIXTURES, 'packs/valid/ziwei-alt')));
  expect(imported.ok(), await imported.text()).toBe(true);
  await diary.updateSettings({ method_packs: { active: { ziwei: 'ziwei-alt' } } });
  return { id: born.id, houses: (await ephemeris(diary)).houses_available };
}

const charts = (page: Page) => page.locator('#birth-charts');

/** The Western tab (the third), with the written details or with symbols only; waits for the chart, in any language. */
async function western(page: Page, id: string, details: boolean) {
  await page.goto('/settings'); // any page of the app on this origin: localStorage is per origin
  await setPersonal(page, DETAILS_KEY, details ? '1' : '0');
  await page.goto(`/entities/${id}`);
  await expect(charts(page).getByRole('tab')).toHaveCount(3);
  await charts(page).getByRole('tab').nth(2).click();
  await expect(charts(page).locator('figure')).toBeVisible(); // the wheel is always drawn
  await expect(charts(page).locator('.sk')).toHaveCount(0);
  if (details) await expect(charts(page).locator('table:visible').first()).toBeVisible();
}

type Seeded = Awaited<ReturnType<typeof seed>>;
const pages: [name: string, open: (page: Page, s: Seeded) => Promise<void>][] = [
  [
    'settings charts (紫微斗数, 八字, western)',
    async (page) => {
      await page.goto('/settings#charts');
      await expect(page.locator('#charts')).toBeVisible();
      await expect(page.locator('#charts fieldset.group:not(.bodies)')).toHaveCount(13); // the language, then 紫微, 八字 and western, then the Mesoamerican, KP, Numerology, Gematria, Feng Shui, Vedic, Human Design, Hebrew and Western timing rows (MM, off until switched on)
      await expect(page.locator('#charts select').first()).toBeVisible();
    },
  ],
  [
    'settings packs (chart adapters)',
    async (page) => {
      await page.goto('/settings/packs');
      await expect(page.locator('#methods')).toBeVisible();
      // Five chart-data packs, since M7.7 the three built-in chart styles (default, print, high contrast), since MRE the one Reverse engineer pack (9, not 10: the soft pack was folded into the default) and, since MM, the Mesoamerican, Hebrew, Human Design, Vedic, Feng Shui, Numerology, Gematria and KP packs (17).
      await expect(page.locator('#methods li')).toHaveCount(17);
    },
  ],
  ['western tab, details', (page, s) => western(page, s.id, true)],
  ['western tab, symbols only', (page, s) => western(page, s.id, false)],
  [
    'about',
    async (page) => {
      await page.goto('/about');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('main a[href="/LICENSE"]')).toBeVisible();
    },
  ],
];

for (const locale of LOCALES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`M6.1 screens pass axe (${locale}, ${scheme})`, async ({ page, diary }) => {
      test.setTimeout(240_000);
      const s = await seed(diary);
      await diary.updateSettings({ ui_locale: locale });
      await page.emulateMedia({ colorScheme: scheme });
      await openApp(page);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      for (const [name, open] of pages) {
        await open(page, s);
        expect.soft(await serious(page), `${name} (${locale}, ${scheme})`).toEqual([]);
      }
    });
  }
}

/** The consent screen with a powerful permission ticked, in any language, by structure (the words differ). */
async function consentWithHighTicked(page: Page, origin: string, name: string) {
  const clientId = await register(origin, name);
  await page.goto(
    authorizeUrl(origin, clientId, pkce().challenge, {
      scope: 'readings:read entities:read_sensitive',
    }),
  );
  await expect(page).toHaveURL(/\/oauth\/consent\?request=/);
  const high = page.locator('form input[type=checkbox][id$="entities_read_sensitive"]');
  await expect(high).toBeVisible();
  await high.check();
  return { clientId, approve: page.locator('form button[type=submit]') };
}

test.describe('the second confirm', () => {
  test.use({ oauth: true });
  for (const locale of LOCALES) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`passes axe on the consent screen and the permission dialog (${locale}, ${scheme})`, async ({
        page,
        diary,
        server,
      }) => {
        test.setTimeout(150_000);
        await diary.updateSettings({ ui_locale: locale });
        await page.emulateMedia({ colorScheme: scheme });
        await answerCallback(page);
        // Consent screen: the question, then back.
        const { approve } = await consentWithHighTicked(page, server.url, 'Consent App');
        expect.soft(await serious(page), `consent screen (${locale}, ${scheme})`).toEqual([]);
        await approve.click();
        const sure = secondConfirm(page, 'Consent App');
        await expect(sure).toBeVisible();
        await still(sure);
        expect
          .soft(await serious(page), `second confirm on the consent screen (${locale}, ${scheme})`)
          .toEqual([]);
        await page.keyboard.press('Escape');
        await expect(sure).toBeHidden();

        // Permission dialog: an app with the minimal set asks for a chart.
        const clientId = await register(server.url, 'Dialog App');
        const code = await grantMinimal(page, server.url, clientId);
        expect((await mcpCall(server.url, code, 'get_entity_chart', CHART)).status).toBe(403);
        await page.goto('/pending?tab=requests');
        await page.getByRole('button', { name: /Dialog App/ }).click();
        const dialog = page.getByRole('dialog').first();
        await dialog.locator('input[type=checkbox][id$="entities_read_sensitive"]').check();
        expect.soft(await serious(page), `permission dialog (${locale}, ${scheme})`).toEqual([]);
        await dialog.locator('footer button').last().click();
        const second = secondConfirm(page, 'Dialog App');
        await expect(second).toBeVisible();
        await still(second);
        expect
          .soft(
            await serious(page),
            `second confirm in the permission dialog (${locale}, ${scheme})`,
          )
          .toEqual([]);
      });
    }
  }
});

/** Connects an app with the default permissions (what the consent screen offers first); returns its access token. */
async function grantMinimal(page: Page, origin: string, clientId: string) {
  const { verifier, challenge } = pkce();
  await page.goto(authorizeUrl(origin, clientId, challenge, {}));
  await expect(page).toHaveURL(/\/oauth\/consent\?request=/);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(/^http:\/\/localhost:7777\/callback\?/);
  const code = new URL(page.url()).searchParams.get('code') as string;
  const res = await exchange(origin, clientId, code, verifier);
  expect(res.status).toBe(200);
  return ((await res.json()) as { access_token: string }).access_token;
}

/** A visible focus ring: an outline of at least 2 px, or a box shadow, on the focused element. */
const hasFocusRing = (el: Locator) =>
  el.evaluate((node) => {
    const s = getComputedStyle(node);
    const outline = s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) >= 2;
    return outline || (s.boxShadow !== 'none' && s.boxShadow !== '');
  });

test('the Charts form works with the keyboard alone: Tab to a select, type to choose, Tab to Save, Enter', async ({
  page,
  diary,
}) => {
  test.setTimeout(120_000);
  const s = await seed(diary);
  test.skip(
    !s.houses,
    'no houses on this server: the house system is still a choice, but the test needs the Swiss Ephemeris',
  );
  await openApp(page, '/settings#charts');
  await expect(page.locator('#charts select').first()).toBeVisible();
  const keys = page.keyboard;
  const system = page.getByRole('combobox', { name: 'House system' });
  const save = page.getByRole('button', { name: 'Save: Charts' });
  const tabTo = async (target: Locator, max = 160) => {
    for (let i = 0; i < max; i++) {
      if (await target.evaluate((el) => el === document.activeElement)) return;
      await keys.press('Tab');
    }
    throw new Error('the control cannot be reached by Tab');
  };

  await page.locator('main').press('Home'); // the top of the page; Tab goes on from there
  await tabTo(system);
  expect(await hasFocusRing(system), 'the focused select has a visible focus ring').toBe(true);
  await keys.type('Whole'); // a closed native select: typing chooses the matching option
  await expect(system).toHaveValue('whole-sign');
  await tabTo(save);
  expect(await hasFocusRing(save), 'the focused Save button has a visible focus ring').toBe(true);
  await keys.press('Enter');
  await expect(page.getByText('Chart settings saved.')).toBeVisible();
  expect(
    (await diary.get<{ western: { house_system: string } }>('/api/settings/charts')).western
      .house_system,
  ).toBe('whole-sign');

  // The switches and the orb fields are reachable too: the Minor-aspects switch toggles with Space.
  const minor = page.getByRole('switch', { name: /Minor aspects/ });
  await tabTo(minor).catch(async () => {
    await page.locator('main').press('Home');
    await tabTo(minor);
  });
  await keys.press('Space');
  await expect(minor).toBeChecked();
});

test.describe('the second confirm by keyboard alone', () => {
  test.use({ oauth: true });
  test('open the request, tick the powerful permission, Allow, answer the question, all with keys; the focus ring is visible', async ({
    page,
    diary,
    server,
  }) => {
    test.setTimeout(120_000);
    await answerCallback(page);
    const clientId = await register(server.url, 'Key App');
    const token = await grantMinimal(page, server.url, clientId);
    expect((await mcpCall(server.url, token, 'get_entity_chart', CHART)).status).toBe(403);
    await page.goto('/pending?tab=requests');
    const review = page.getByRole('button', { name: /Key App/ });
    await review.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog').first();
    const high = dialog.locator('input[type=checkbox][id$="entities_read_sensitive"]');
    await expect(high).toBeVisible();
    await high.focus();
    await page.keyboard.press('Space');
    await expect(high).toBeChecked();
    const allow = dialog.locator('footer button').last();
    for (let i = 0; i < 12 && !(await allow.evaluate((el) => el === document.activeElement)); i++)
      await page.keyboard.press('Tab');
    await expect(allow).toBeFocused();
    expect(await hasFocusRing(allow), 'Allow shows its focus').toBe(true);
    await page.keyboard.press('Enter');
    const sure = secondConfirm(page, 'Key App');
    await expect(sure).toBeVisible();
    const back = sure.getByRole('button', { name: 'Go back' });
    await expect(back).toBeFocused(); // "Go back" first
    expect(await hasFocusRing(back), 'Go back shows its focus').toBe(true);
    await page.keyboard.press('Tab');
    const yes = sure.getByRole('button', { name: 'Yes, give it this' });
    await expect(yes).toBeFocused();
    expect(await hasFocusRing(yes), 'Yes shows its focus').toBe(true);
    await page.keyboard.press('Enter');
    await expect(sure).toBeHidden();
    await expect
      .poll(
        async () =>
          (await diary.get<{ scopes: string[] }>(`/api/connected-apps/${clientId}`)).scopes,
      )
      .toContain('entities:read_sensitive');
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const locale of ['en', 'zh-CN'] as const) {
    test(`the settings form, the Western tab and the wheel fit 390 px (${locale})`, async ({
      page,
      diary,
    }) => {
      test.setTimeout(150_000);
      const s = await seed(diary);
      await diary.updateSettings({ ui_locale: locale });
      await openApp(page);
      for (const [name, open] of pages) {
        await open(page, s);
        expect.soft(await fitsWidth(page), `${name}: no sideways scrolling of the page`).toBe(true);
      }
      // With the written details and with symbols only, the wheel is as wide as the screen allows, inside the page, and
      // every label stays inside the drawing.
      for (const details of [true, false]) {
        await western(page, s.id, details);
        const svg = charts(page).locator('figure svg.scene');
        const box = await svg.boundingBox();
        expect(
          box && box.x >= 0 && box.x + box.width <= 390,
          `the wheel is inside the screen (details: ${details})`,
        ).toBe(true);
        const clipped = await svg.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return [...el.querySelectorAll('text')]
            .filter((t) => {
              const b = t.getBoundingClientRect();
              return (
                b.left < r.left - 1 ||
                b.right > r.right + 1 ||
                b.top < r.top - 1 ||
                b.bottom > r.bottom + 1
              );
            })
            .map((t) => t.textContent);
        });
        expect(clipped, `labels cut off by the edge of the drawing (details: ${details})`).toEqual(
          [],
        );
        // The tables need no sideways scroll at all, even with the house column (regression: they overflowed by 6 to 33 px
        // until the cell padding was narrowed on a phone), so none is a keyboard stop, hidden or not; the page never scrolls.
        await expect(charts(page).locator('[role="region"][tabindex="0"]')).toHaveCount(0);
        expect(await fitsWidth(page)).toBe(true);
      }
    });
  }
});

// Screenshots for a human review (not a test of anything else): M61_SHOTS=/some/dir.
test.describe('screenshots', () => {
  test.skip(!process.env.M61_SHOTS, 'set M61_SHOTS=<dir> to write screenshots');
  for (const [width, height, locale, scheme] of [
    [1280, 900, 'en', 'light'],
    [390, 844, 'en', 'light'],
    [390, 844, 'zh-CN', 'dark'],
    [390, 844, 'zh-TW', 'light'],
  ] as const) {
    test(`screenshots ${width} ${locale} ${scheme}`, async ({ page, diary }) => {
      test.setTimeout(180_000);
      const dir = shotsDir(`${width}-${locale}-${scheme}`) as string;
      await page.setViewportSize({ width, height });
      const s = await seed(diary);
      await diary.updateSettings({ ui_locale: locale });
      await page.emulateMedia({ colorScheme: scheme });
      await openApp(page);
      for (const [name, open] of pages) {
        await open(page, s);
        const file = join(dir, name.replace(/[^a-z0-9]+/gi, '-'));
        await page.screenshot({ path: `${file}.png`, fullPage: true });
        // The parts alone, so the details can be read at full size.
        if (name.startsWith('western'))
          await charts(page)
            .locator('figure')
            .screenshot({ path: `${file}-figure.png` });
        if (name.endsWith('details'))
          await charts(page)
            .locator('table')
            .first()
            .screenshot({ path: `${file}-first-table.png` });
        if (name.startsWith('settings charts'))
          for (const [i, group] of (
            await page.locator('#charts fieldset.group:not(.bodies)').all()
          ).entries())
            await group.screenshot({ path: `${file}-group${i + 1}.png` });
        if (name.startsWith('settings packs'))
          await page.locator('#methods').screenshot({ path: `${file}-methods.png` });
      }
    });
  }
});
