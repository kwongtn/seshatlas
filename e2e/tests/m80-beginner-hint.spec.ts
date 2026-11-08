// M8.0 Beginner mode in a real browser (ADR-0078): the switch (Settings and the header, in step), the (i) toggletip with
// the keyboard and by touch, axe in every state (closed, open, with More, on a phone, dark), nothing drawn or fetched while
// the mode is off, and the first-run question asked once.
// /design is a development page and is not in the build the suite serves, so the live (i) buttons are the two on
// Settings > Help and learning, which show while the mode is on.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { Diary, expect, NAME, openApp, PASSPHRASE, SETUP_CODE, test } from '../fixtures.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { openChart } from '../harness/m84.js';
import { WEB_BUILD } from '../harness/paths.js';
import { animationsDone } from '../harness/ui.js';

const region = (page: Page) => page.getByRole('region', { name: 'Help and learning' });
const switchOf = (page: Page) => region(page).getByRole('switch', { name: 'Beginner mode' });
const header = (page: Page) => page.getByRole('button', { name: 'Beginner mode' });
const hint = (page: Page, term = 'app:bundle') => page.locator(`[data-hint="${term}"]`);
const anyHint = (page: Page) => page.locator('[data-hint]');
/** The two (i) of the "Try one" line in Settings > Help and learning (M8.2 put more on the other sections of that page). */
const tried = (page: Page) => region(page).locator('[data-hint]');
const popoverOf = async (button: Locator) =>
  button.page().locator(`#${await button.getAttribute('aria-controls')}`);

/** No serious or critical axe finding, measured once the fades have ended (a half-faded popover has half its contrast). */
async function clean(page: Page, label: string) {
  await expect(page.locator('[popover]:popover-open:not([data-placed])')).toHaveCount(0); // placed, so its fade has begun
  await animationsDone(page);
  expect.soft(await serious(page), label).toEqual([]);
}

async function beginnerOn(page: Page, diary: Diary) {
  await diary.updateSettings({ beginner_mode: true });
  await openApp(page, '/settings#help');
  await expect(hint(page)).toBeVisible();
}

/** The built files that hold the `help` catalog (English, Simplified and Traditional Chinese); `needle` is a key of another lazy area. */
function helpChunks(needle = 'help.app.bundle.short'): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.js') && readFileSync(path, 'utf8').includes(needle))
        found.push(entry.name);
    }
  };
  walk(join(WEB_BUILD, '_app/immutable'));
  return found;
}

test.describe('the switch', () => {
  test('Settings and the header toggle stay in step, announce, and are remembered', async ({
    page,
    diary,
  }) => {
    await openApp(page, '/settings#help');
    await expect(region(page)).toBeVisible();
    await expect(switchOf(page)).toHaveAttribute('aria-checked', 'false');
    await expect(header(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(anyHint(page)).toHaveCount(0);

    await switchOf(page).click();
    await expect(switchOf(page)).toHaveAttribute('aria-checked', 'true');
    await expect(header(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Beginner mode on')).toBeVisible();
    await expect(tried(page)).toHaveCount(2);
    expect((await diary.get<{ beginner_mode?: boolean }>('/api/settings')).beginner_mode).toBe(
      true,
    );

    await header(page).click();
    await expect(switchOf(page)).toHaveAttribute('aria-checked', 'false');
    await expect(header(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByText('Beginner mode off')).toBeVisible();
    await expect(anyHint(page)).toHaveCount(0);

    await header(page).click(); // on again, from the header
    await expect(switchOf(page)).toHaveAttribute('aria-checked', 'true');
    await page.reload();
    await expect(switchOf(page)).toHaveAttribute('aria-checked', 'true');
    await expect(header(page)).toHaveAttribute('aria-pressed', 'true');
  });

  test('the header toggle and the switch work with the keyboard alone', async ({ page, diary }) => {
    void diary;
    await openApp(page, '/settings#help');
    await header(page).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Beginner mode on')).toBeVisible();
    await switchOf(page).focus();
    await page.keyboard.press('Space');
    await expect(header(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(switchOf(page)).toBeFocused();
  });
});

test.describe('with the mode off', () => {
  test('there is no (i) on any route and the help texts are never requested', async ({
    page,
    diary,
  }) => {
    const chunks = helpChunks();
    expect(chunks.length, 'the build holds the help catalog').toBeGreaterThanOrEqual(2);
    // M8.1b: nor the guides (their words, nor a request) anywhere but the Glossary page, which is a page and not an overlay.
    const guideChunks = helpChunks('glossary.empty.title');
    expect(guideChunks.length, 'the build holds the guides catalog').toBeGreaterThanOrEqual(2);
    const requested: string[] = [];
    page.on('request', (r) => {
      if ([...chunks, ...guideChunks].some((c) => r.url().endsWith(c))) requested.push(r.url());
      if (new URL(r.url()).pathname.startsWith('/api/guides')) requested.push(r.url());
    });
    const routes = [
      '/',
      '/timeline',
      '/search',
      '/loops',
      '/entities',
      '/stats',
      '/library',
      '/settings',
      '/settings/packs',
      '/about',
      '/readings/new',
      // M8.3b: a deck, a card, a spread and the hexagram table carry tradition terms with the mode on (ADR-0084).
      '/library/decks/rws-1909%401.0.0',
      '/cards/tarot%3Amajor%3A18?deck=rws-1909%401.0.0',
      '/library/spreads/horseshoe-7%401.0.0',
      '/library/methods/iching',
    ];
    for (const route of routes) {
      await openApp(page, route);
      await page.waitForLoadState('networkidle');
      expect(
        await page.locator('[data-hint], [data-background]').count(),
        `${route}: no (i), no Background`,
      ).toBe(0);
    }
    // M8.4a: the chart pictures are routes too. A person with a birth has the three chart tabs; none of them asks for a guide, draws
    // an (i) or a legend, with the mode off.
    const born = await person(diary, 'Chart Sweep');
    for (const tab of ['western', 'ziwei', 'bazi'] as const) {
      await openChart(page, born.id, tab);
      await page.waitForLoadState('networkidle');
      expect(
        await page.locator('[data-hint], [data-background]').count(),
        `chart ${tab}: no (i), no Background`,
      ).toBe(0);
      expect(
        await page.getByRole('button', { name: 'What do these symbols mean?' }).count(),
        `chart ${tab}: no legend`,
      ).toBe(0);
    }
    expect(requested, 'nothing of the help catalog or the guides was fetched').toEqual([]);

    // On, the texts arrive; off again, the (i) are gone (and nothing needs a reload).
    await openApp(page, '/settings#help');
    await switchOf(page).click();
    await expect(tried(page)).toHaveCount(2);
    expect(requested.length, 'switched on: the catalog is fetched').toBeGreaterThan(0);
    await switchOf(page).click();
    await expect(anyHint(page)).toHaveCount(0);

    // A fresh load with the mode off asks for nothing again.
    requested.length = 0;
    await page.reload();
    await expect(switchOf(page)).toHaveAttribute('aria-checked', 'false');
    await page.waitForLoadState('networkidle');
    expect(requested).toEqual([]);
    void diary;
  });
});

test.describe('with the mode on', () => {
  // The density budget of the plan (3.3): at most 8 (i) per route at 1280px and 6 at 390px, so that M8.2 can not bury a screen.
  test('no route shows more (i) than the budget', async ({ page, diary }) => {
    await diary.updateSettings({ beginner_mode: true });
    const routes = [
      '/',
      '/timeline',
      '/search',
      '/loops',
      '/entities',
      '/stats',
      '/library',
      '/settings',
      '/about',
      '/readings/new',
      // M8.3b: a deck, a card, a spread and the hexagram table carry tradition terms with the mode on (ADR-0084).
      '/library/decks/rws-1909%401.0.0',
      '/cards/tarot%3Amajor%3A18?deck=rws-1909%401.0.0',
      '/library/spreads/horseshoe-7%401.0.0',
      '/library/methods/iching',
    ];
    for (const [width, budget] of [
      [1280, 8],
      [390, 6],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      const over: string[] = [];
      for (const route of routes) {
        await openApp(page, route);
        await page.waitForLoadState('networkidle');
        const terms = await page
          .locator('[data-hint]')
          .evaluateAll((all) => all.map((el) => el.getAttribute('data-hint')));
        if (terms.length > budget) over.push(`${route}: ${terms.length} (${terms.join(', ')})`);
      }
      expect(over, `routes over ${budget} (i) at ${width}px`).toEqual([]);
    }
  });
});

test.describe('the (i) with a keyboard', () => {
  test('Enter and Space open it, Esc closes it, hover and focus do not, and focus stays on the button', async ({
    page,
    diary,
  }) => {
    await beginnerOn(page, diary);
    const button = hint(page);
    await expect(button).toHaveAccessibleName('About Bundle');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(button).not.toHaveAttribute('title', /.+/);
    const pop = await popoverOf(button);
    await expect(pop).toBeHidden();

    await button.hover();
    await button.focus();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(pop).toBeHidden();

    const before = await button.boundingBox();
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.keyboard.press('Enter');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(pop).toBeVisible();
    await expect(button).toBeFocused();
    await expect(pop).toContainText('The text Seshatlas puts together from a reading');
    await expect(pop).toContainText('Explains a term, not a reading of your cards.');
    expect(await button.boundingBox(), 'opening does not move the text').toEqual(before);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
    await expect(
      page.getByRole('status').filter({ hasText: 'Bundle. The text Seshatlas' }),
    ).toHaveCount(1);

    await page.keyboard.press('Escape');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(pop).toBeHidden();
    await expect(button).toBeFocused();
    await expect(
      page.getByRole('status').filter({ hasText: 'Bundle. The text Seshatlas' }),
    ).toHaveCount(0);

    await page.keyboard.press('Space');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Space');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(button).toBeFocused();
  });

  test('Tab reaches More and Close, Esc from inside returns to the button, and only one is open at a time', async ({
    page,
    diary,
  }) => {
    await beginnerOn(page, diary);
    const first = hint(page, 'app:bundle');
    const second = hint(page, 'app:redaction');
    await first.focus();
    await page.keyboard.press('Enter');
    const pop = await popoverOf(first);
    await page.keyboard.press('Tab');
    await expect(pop.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Tab');
    const more = pop.locator('button[aria-controls$="-body"]'); // its name changes to Less
    await expect(more).toHaveAccessibleName('More');
    await expect(more).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(more).toHaveAccessibleName('Less');
    const body = pop.getByRole('region', { name: 'More about Bundle' });
    await expect(body).toBeVisible();
    await expect(body.locator('strong')).toHaveText('each export is recorded');
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    await expect(first).toBeFocused();

    await first.click();
    await expect(first).toHaveAttribute('aria-expanded', 'true');
    await second.click();
    await expect(second).toHaveAttribute('aria-expanded', 'true');
    await expect(first).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('[data-hint][aria-expanded="true"]')).toHaveCount(1);
    await page.getByRole('heading', { name: 'Help and learning' }).click(); // light dismiss
    await expect(second).toHaveAttribute('aria-expanded', 'false');
  });

  test('it sits inside the window, clear of its button, and follows it when the page scrolls', async ({
    page,
    diary,
  }) => {
    await beginnerOn(page, diary);
    const button = hint(page);
    await button.click();
    const pop = await popoverOf(button);
    const view = page.viewportSize() as { width: number; height: number };
    const box = await pop.boundingBox();
    const at = await button.boundingBox();
    expect(box && at).toBeTruthy();
    if (!box || !at) return;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(view.width);
    expect(box.y + box.height).toBeLessThanOrEqual(view.height);
    const overlaps =
      box.x < at.x + at.width &&
      at.x < box.x + box.width &&
      box.y < at.y + at.height &&
      at.y < box.y + box.height;
    expect(overlaps, 'the popover never covers its own button').toBe(false);

    // Near the bottom of the window there is no room below: it flips above.
    await page.setViewportSize({ width: 1280, height: Math.round(at.y + at.height + 60) });
    await expect(pop).toBeVisible();
    await expect
      .poll(
        async () => ((await pop.boundingBox())?.y ?? 0) + ((await pop.boundingBox())?.height ?? 0),
      )
      .toBeLessThanOrEqual(at.y);
  });

  test('the button and the popover keep a visible edge in forced-colors mode', async ({
    page,
    diary,
  }) => {
    await beginnerOn(page, diary);
    const button = hint(page);
    await page.emulateMedia({ forcedColors: 'active' });
    await button.click();
    const pop = await popoverOf(button);
    const colour = (l: Locator) => l.evaluate((el) => getComputedStyle(el).borderTopColor);
    expect(await colour(button), 'a transparent border is drawn in forced-colors mode').not.toBe(
      'rgba(0, 0, 0, 0)',
    );
    expect(await colour(pop)).not.toBe('rgba(0, 0, 0, 0)');
  });

  test('it only fades, and not at all with reduced motion', async ({ page, diary }) => {
    await beginnerOn(page, diary);
    const button = hint(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await button.click();
    const pop = await popoverOf(button);
    const seconds = await pop.evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
    expect(seconds).toBeLessThan(0.001);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const property = await pop.evaluate((el) => getComputedStyle(el).transitionProperty);
    expect(property).toBe('opacity');
  });
});

test.describe('accessibility (axe, WCAG 2.2 AA)', () => {
  test('closed, open, with More, in dark, and on a phone', async ({ page, diary }) => {
    await beginnerOn(page, diary);
    const button = hint(page);
    await clean(page, 'closed');

    await button.click();
    await clean(page, 'open');
    const pop = await popoverOf(button);
    await pop.getByRole('button', { name: 'More' }).click();
    await expect(pop.getByRole('region', { name: 'More about Bundle' })).toBeVisible();
    await clean(page, 'open with More');

    await page.emulateMedia({ colorScheme: 'dark' });
    await clean(page, 'dark, open with More');
    await page.keyboard.press('Escape');
    await clean(page, 'dark, closed');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(button).toBeVisible();
    await clean(page, 'phone, closed');
    await button.click();
    await expect(pop).toBeVisible();
    await clean(page, 'phone, open');
    expect(await fitsWidth(page), 'no sideways scroll').toBe(true);
  });

  test('Chinese: the names read in Chinese and axe is clean', async ({ page, diary }) => {
    await diary.updateSettings({ beginner_mode: true, ui_locale: 'zh-CN' });
    await openApp(page, '/settings#help');
    const button = page.locator('[data-hint="app:redaction"]');
    await expect(button).toHaveAccessibleName('关于“脱敏”');
    await button.click();
    await expect(await popoverOf(button)).toContainText('导出内容离开应用之前');
    await clean(page, 'Chinese, open');
  });
});

test.describe('by touch, on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a tap opens a popover pinned to the bottom edge, with a target larger than the glyph', async ({
    page,
    diary,
  }) => {
    await beginnerOn(page, diary);
    const button = hint(page);
    await button.scrollIntoViewIfNeeded(); // on a phone the section is far down the page
    const at = (await button.boundingBox()) as {
      x: number;
      y: number;
      width: number;
      height: number;
    };
    expect(at.width).toBeGreaterThanOrEqual(24);
    expect(at.height).toBeGreaterThanOrEqual(24);
    // The hit area grows past the glyph on a coarse pointer without moving the text: a point 8px outside still hits it.
    const hit = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x as number, y as number)?.getAttribute('data-hint'),
      [at.x - 8, at.y + at.height / 2],
    );
    expect(hit).toBe('app:bundle');

    await button.tap();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    const pop = await popoverOf(button);
    await expect(pop).toBeVisible();
    const view = page.viewportSize() as { width: number; height: number };
    const box = (await pop.boundingBox()) as {
      x: number;
      y: number;
      width: number;
      height: number;
    };
    expect(box.x).toBeGreaterThanOrEqual(15);
    expect(box.x + box.width).toBeLessThanOrEqual(view.width - 15);
    expect(view.height - (box.y + box.height), 'pinned to the bottom edge').toBeLessThan(24);
    const now = (await button.boundingBox()) as { y: number; height: number };
    expect(now.y + now.height, 'the sheet does not cover its own button').toBeLessThanOrEqual(
      box.y,
    );
    expect(await fitsWidth(page)).toBe(true);

    const more = pop.getByRole('button', { name: 'More' });
    await more.tap();
    await expect(pop.getByRole('region', { name: 'More about Bundle' })).toBeVisible();
    const close = pop.getByRole('button', { name: 'Close' });
    const target = (await close.boundingBox()) as { width: number; height: number };
    expect(target.width).toBeGreaterThanOrEqual(44);
    await close.tap();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(pop).toBeHidden();

    await button.tap();
    await page.getByRole('heading', { name: 'Help and learning' }).click(); // outside: light dismiss
    await expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  test('the header toggle is a 44px target on the top bar', async ({ page, diary }) => {
    await openApp(page, '/');
    await expect(header(page)).toBeVisible();
    const box = (await header(page).boundingBox()) as { width: number; height: number };
    expect(box.width).toBeGreaterThanOrEqual(44);
    await header(page).tap();
    await expect(header(page)).toHaveAttribute('aria-pressed', 'true');
    expect((await diary.get<{ beginner_mode?: boolean }>('/api/settings')).beginner_mode).toBe(
      true,
    );
  });
});

test.describe('the first-run question', () => {
  async function createDiary(page: Page) {
    await page.goto('/');
    await page.getByLabel('Your name').fill(NAME);
    await page.getByLabel('Passphrase', { exact: true }).fill(PASSPHRASE);
    await page.getByLabel('Type it again').fill(PASSPHRASE);
    await page.getByLabel('Setup code').fill(SETUP_CODE);
    await page.getByRole('button', { name: 'Create my diary' }).click();
  }
  const question = (page: Page) =>
    page.getByRole('heading', { name: 'Are you new to divination or to this app?' });

  test('comes once at the end of setup, with two equal choices; "yes" turns the mode on', async ({
    page,
    server,
  }) => {
    await createDiary(page);
    await expect(question(page)).toBeVisible();
    await expect(
      page.getByText('Beginner mode adds small (i) buttons that explain terms.'),
    ).toBeVisible();
    const yes = page.getByRole('button', { name: 'Yes, turn it on' });
    const no = page.getByRole('button', { name: 'No, keep it off' });
    const [a, b] = [await yes.boundingBox(), await no.boundingBox()];
    expect(a?.width).toBeCloseTo(b?.width ?? 0, 0);
    expect(a?.height).toBeCloseTo(b?.height ?? 0, 0);
    await expect(yes).not.toBeFocused();
    await expect(no).not.toBeFocused();
    await expect(yes).not.toHaveAttribute('aria-pressed', /.*/);
    expect(await yes.getAttribute('class')).toBe(await no.getAttribute('class'));
    expect(await serious(page)).toEqual([]);

    await yes.click();
    await expect(page.getByRole('navigation', { name: 'Main' }).first()).toBeAttached();
    await expect(question(page)).toHaveCount(0);
    const api = new Diary(page.context().request, server.url);
    await api.session();
    const saved = await api.get<{ beginner_mode?: boolean; help_asked_at?: string }>(
      '/api/settings',
    );
    expect(saved.beginner_mode).toBe(true);
    expect(Date.parse(saved.help_asked_at ?? '')).toBeGreaterThan(Date.now() - 120_000);

    // Never again: not on reload, and not after logging out and in.
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Main' }).first()).toBeAttached();
    await expect(question(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Log out' }).click();
    await page.getByLabel('Passphrase').fill(PASSPHRASE);
    await page.getByRole('button', { name: 'Open diary' }).click();
    await expect(page.getByRole('navigation', { name: 'Main' }).first()).toBeAttached();
    await expect(question(page)).toHaveCount(0);
    await openApp(page, '/settings#help');
    await expect(switchOf(page)).toHaveAttribute('aria-checked', 'true');
  });

  test('"no" leaves the mode off and is remembered too', async ({ page, server }) => {
    await createDiary(page);
    await page.getByRole('button', { name: 'No, keep it off' }).click();
    await expect(page.getByRole('navigation', { name: 'Main' }).first()).toBeAttached();
    const api = new Diary(page.context().request, server.url);
    await api.session();
    const saved = await api.get<{ beginner_mode?: boolean; help_asked_at?: string }>(
      '/api/settings',
    );
    expect(saved.beginner_mode).toBe(false);
    expect(saved.help_asked_at).toBeTruthy();
    await openApp(page, '/settings#help');
    await expect(switchOf(page)).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('[data-hint]')).toHaveCount(0);
  });

  test('an install that already exists is not asked', async ({ page, diary }) => {
    await openApp(page, '/');
    await expect(question(page)).toHaveCount(0);
    const saved = await diary.get<{ beginner_mode?: boolean; help_asked_at?: string }>(
      '/api/settings',
    );
    expect(saved.beginner_mode).toBeUndefined();
    expect(saved.help_asked_at).toBeUndefined();
  });
});
