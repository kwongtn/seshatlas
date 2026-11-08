// M8.1b Guides in the web (ADR-0081) in a real browser, against the real server: a guide imported through Settings explains its
// terms in the (i) with its name and a link to the Glossary; the person swaps the active guide; with Beginner mode off no ordinary
// route asks for a guide, but the Glossary page works; the chooser and the filter work with the keyboard; axe is clean on both
// screens (light, dark, a phone, Chinese); and the Glossary opens offline once it was read.
// The guide is the M8.1a fixture (`fixtures/packs/valid/guide-terms`), a second one is the same files under another id and wording.
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { zipDir } from '../harness/data.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { openChart } from '../harness/m84.js';
import { FIXTURES } from '../harness/paths.js';
import { animationsDone } from '../harness/ui.js';

// Every server boots with the built-in glossaries (ADR-0082). The built-in tarot glossary answers each term id that the guide under test
// does not, so the Glossary section of the scope `tarot` always lists its 31 terms; the fixture's three terms replace three of them. The
// other scopes' sections are not counted here. The words of the tests below are the fixture's, and the built-in guide is chosen away from
// where the test is about the imported one. A real (i) of the screens (M8.3b) is the host: the Major arcana heading of the RWS deck page.
const GLOSSARY_TERMS = 31;
const TARGET = 'tarot:major-arcana';
const DECK = '/library/decks/rws-1909%401.0.0';
/** The articles of the tarot section of the Glossary. */
const tarotTerms = (page: Page) => page.locator('section[aria-labelledby="scope-tarot"] article');
const GUIDE_DIR = join(FIXTURES, 'packs/valid/guide-terms');
const guideZip = () => zipDir(GUIDE_DIR);
/** The same guide under another id, name and wording: the second tarot guide a person might install. */
const mineZip = () =>
  zipDir(GUIDE_DIR, (_, text) =>
    text
      .replaceAll('tarot-terms', 'me/tarot-mine')
      .replace(
        'name: { en: "Tarot terms", zh-CN: "塔罗术语" }',
        'name: { en: "My tarot", zh-CN: "我的塔罗" }',
      )
      .replace('term: "Arcana"', 'term: "Arcana (mine)"')
      .replace('term: "Major arcana"', 'term: "Major arcana (mine)"')
      .replace('The 22 named and numbered cards', 'In my words, the 22 named and numbered cards')
      .replace('The two groups of a tarot deck', 'In my words, the two groups of a tarot deck'),
  );

const guides = (page: Page) => page.getByRole('region', { name: 'Guides', exact: true });
const popoverOf = async (button: Locator) =>
  button.page().locator(`#${await button.getAttribute('aria-controls')}`);
const entry = (page: Page, id: string) => page.locator(`[id="${id}"]`);
const guideRequests = (page: Page) => {
  const seen: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/guides'))
      seen.push(new URL(r.url()).pathname + new URL(r.url()).search);
  });
  return seen;
};

/** No serious or critical axe finding, measured once fades have ended. */
async function clean(page: Page, label: string, open?: string) {
  await expect(page.locator('[popover]:popover-open:not([data-placed])')).toHaveCount(0);
  await animationsDone(page);
  // With an (i) open on a phone the page has scrolled to clear the sheet, and the sticky top bar can half cover ANOTHER (i) at the top of the
  // screen, which axe then calls too small. That is the scroll position, so only the open (i) is judged for target size.
  const found = (await serious(page)).filter(
    (v) =>
      !(
        open &&
        v.startsWith('target-size') &&
        v.includes('data-hint=') &&
        !v.includes(`"${open}"`)
      ),
  );
  expect.soft(found, label).toEqual([]);
}

test.describe('the (i) of a guide term', () => {
  test('a guide imported in Settings explains its terms with its name, and links to the Glossary', async ({
    page,
    diary,
  }) => {
    await diary.updateSettings({ beginner_mode: true });
    await openApp(page, '/settings/packs');
    await page
      .getByLabel('Pack file (.zip)')
      .setInputFiles({ name: 'guide.zip', mimeType: 'application/zip', buffer: guideZip() });
    await page.getByRole('button', { name: 'Check and install' }).click();
    await expect(page.getByRole('heading', { level: 3, name: 'Installed 1 pack' })).toBeVisible();
    // The Installed list has a Guides group, and the chooser lists the guide with its facts.
    await expect(
      page.getByRole('heading', { level: 3, name: 'Guides', exact: true }),
    ).toBeVisible();
    const row = guides(page)
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { level: 4, name: 'Tarot terms' }) });
    await expect(row).toContainText('tarot-terms');
    await expect(row).toContainText('1.0.0');
    await expect(row).toContainText('Imported');
    await expect(row).toContainText('1 reviewed / 2 draft'); // words, not colour alone
    // The built-in glossary explains the scope until the person chooses this guide.
    await expect(row).not.toContainText('Explains this tradition');
    await guides(page).getByRole('button', { name: 'Use this guide: Tarot terms' }).click();
    await expect(page.getByText('Tarot terms now explains Tarot.')).toBeVisible();
    await expect(row).toContainText('Explains this tradition');

    // A real (i) on a screen: the Major arcana heading of the deck page.
    await openApp(page, DECK);
    const button = page.locator(`[data-hint="${TARGET}"]`);
    await expect(button).toBeVisible();
    await button.click();
    const pop = await popoverOf(button);
    await expect(pop).toContainText('The 22 named and numbered cards of a standard tarot deck');
    await expect(pop).toContainText(
      'From the guide: Tarot terms. Explains a term, not a reading of your cards.',
    );
    await pop.getByRole('link', { name: 'Glossary' }).click();
    await expect(page).toHaveURL(/\/library\/glossary#tarot:major-arcana$/);
    await expect(entry(page, TARGET)).toBeFocused();
    await expect(
      entry(page, TARGET).getByRole('heading', { level: 3, name: 'Major arcana' }),
    ).toBeVisible();
  });

  test("swapping the active guide changes the words, and the choice is the person's own", async ({
    page,
    diary,
  }) => {
    expect((await diary.importPack(guideZip())).ok()).toBe(true);
    expect((await diary.importPack(mineZip())).ok()).toBe(true);
    await diary.updateSettings({
      beginner_mode: true,
      guide_packs: { active: { tarot: 'tarot-terms' } },
    });
    await openApp(page, DECK);
    const sample = page.locator(`[data-hint="${TARGET}"]`);
    await sample.click();
    await expect(await popoverOf(sample)).toContainText('From the guide: Tarot terms.');
    await expect(await popoverOf(sample)).not.toContainText('In my words');
    await page.keyboard.press('Escape');

    // Installing a guide changed nothing; choosing is a click.
    await openApp(page, '/settings/packs');
    await guides(page).getByRole('button', { name: 'Use this guide: My tarot' }).click();
    await expect(page.getByText('My tarot now explains Tarot.')).toBeVisible();
    await openApp(page, DECK);
    const swapped = page.locator(`[data-hint="${TARGET}"]`);
    await expect(swapped).toHaveAccessibleName('About Major arcana (mine)');
    await swapped.click();
    await expect(await popoverOf(swapped)).toContainText(
      'In my words, the 22 named and numbered cards',
    );
    await expect(await popoverOf(swapped)).toContainText('From the guide: My tarot.');
    await page.keyboard.press('Escape');
    expect(
      (await diary.get<{ guide_packs: { active: Record<string, string> } }>('/api/settings'))
        .guide_packs.active,
    ).toEqual({
      tarot: 'me/tarot-mine',
    });

    // The Glossary follows the choice, and so does a reload.
    await page.goto('/library/glossary');
    await expect(
      entry(page, 'tarot:arcana').getByRole('heading', { level: 3, name: 'Arcana (mine)' }),
    ).toBeVisible();
    await expect(entry(page, 'tarot:arcana')).toContainText('From the guide: My tarot.');

    // Back to the first guide.
    await page.goto('/settings/packs');
    await guides(page).getByRole('button', { name: 'Use this guide: Tarot terms' }).click();
    await expect(page.getByText('Tarot terms now explains Tarot.')).toBeVisible();
    await openApp(page, DECK);
    await expect(page.locator(`[data-hint="${TARGET}"]`)).toHaveAccessibleName(
      'About Major arcana',
    );
    expect(
      (await diary.get<{ guide_packs: { active: Record<string, string> } }>('/api/settings'))
        .guide_packs.active,
    ).toEqual({
      tarot: 'tarot-terms',
    });
  });
});

test.describe('with Beginner mode off', () => {
  test('no ordinary route asks for a guide, no (i) is drawn, and the Glossary page still works', async ({
    page,
    diary,
  }) => {
    expect((await diary.importPack(guideZip())).ok()).toBe(true);
    const seen = guideRequests(page);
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
    expect(seen, 'no guide was requested on any ordinary route').toEqual([]);

    // Settings > Packs > Guides waits to be asked.
    await openApp(page, '/settings/packs');
    await expect(guides(page)).toContainText('Nothing is loaded here until you ask');
    await page.waitForLoadState('networkidle');
    expect(seen).toEqual([]);
    await guides(page).getByRole('button', { name: 'Show guides' }).click();
    await expect(
      guides(page).getByRole('heading', { level: 4, name: 'Tarot terms' }),
    ).toBeVisible();
    expect(seen).toEqual(['/api/guides']);
    await expect(page.locator('[data-hint]')).toHaveCount(0);

    // The Glossary is a page: reachable from the Library, with the mode off.
    await openApp(page, '/library');
    await page.getByRole('link', { name: 'Glossary' }).click();
    await expect(page).toHaveURL(/\/library\/glossary$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Glossary' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Tarot', exact: true })).toBeVisible();
    await expect(tarotTerms(page)).toHaveCount(GLOSSARY_TERMS);
    expect(seen.some((p) => p.startsWith('/api/guides/scopes/tarot'))).toBe(true);
    await expect(page.locator('[data-hint]')).toHaveCount(0);
  });

  test('a fresh install already holds the built-in tarot glossary, shown as drafts and named as the source', async ({
    page,
    diary,
  }) => {
    void diary;
    await openApp(page, '/library/glossary');
    await expect(page.getByRole('heading', { level: 2, name: 'Tarot', exact: true })).toBeVisible();
    await expect(tarotTerms(page)).toHaveCount(GLOSSARY_TERMS);
    await expect(entry(page, 'tarot:arcana')).toContainText('Draft, not yet reviewed');
    await expect(entry(page, 'tarot:arcana')).toContainText('From the guide: Tarot glossary.');
  });
});

test.describe('with the keyboard', () => {
  test('the chooser and the filter work without a pointer, and a deep link focuses its entry', async ({
    page,
    diary,
  }) => {
    expect((await diary.importPack(guideZip())).ok()).toBe(true);
    expect((await diary.importPack(mineZip())).ok()).toBe(true);
    await diary.updateSettings({ guide_packs: { active: { tarot: 'tarot-terms' } } });

    await openApp(page, '/settings/packs');
    await guides(page).getByRole('button', { name: 'Show guides' }).focus();
    await page.keyboard.press('Enter');
    const use = guides(page).getByRole('button', { name: 'Use this guide: My tarot' });
    await use.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('My tarot now explains Tarot.')).toBeVisible();
    await expect(guides(page).getByRole('heading', { level: 4, name: 'My tarot' })).toBeFocused();

    await openApp(page, '/library/glossary');
    const filter = page.getByRole('searchbox', { name: 'Filter the glossary' });
    await expect(filter).toHaveAttribute('type', 'search');
    await filter.focus();
    await page.keyboard.type('In my words'); // only the second guide's wording of Arcana and Major arcana has it
    await expect(page.locator('article')).toHaveCount(2);
    await expect(page.getByRole('status').filter({ hasText: '2 terms shown' })).toBeVisible();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('zzz');
    await expect(page.getByText('No term matches “zzz”')).toBeVisible();
    await page.getByRole('button', { name: 'Clear the filter' }).focus();
    await page.keyboard.press('Enter');
    await expect(filter).toHaveValue('');
    await expect(tarotTerms(page)).toHaveCount(GLOSSARY_TERMS);

    await page.goto('/library/glossary#tarot:minor-arcana');
    await expect(entry(page, 'tarot:minor-arcana')).toBeFocused();
    // The "See also" link of an entry moves to its target.
    await entry(page, 'tarot:minor-arcana').getByRole('link', { name: 'Arcana (mine)' }).focus();
    await page.keyboard.press('Enter');
    await expect(entry(page, 'tarot:arcana')).toBeFocused();
  });
});

test.describe('Chinese text', () => {
  test('a Simplified text converted for a Traditional reader says so, and reads in Chinese', async ({
    page,
    diary,
  }) => {
    expect((await diary.importPack(guideZip())).ok()).toBe(true);
    await diary.updateSettings({ ui_locale: 'zh-TW' });
    await openApp(page, '/library/glossary');
    await expect(page.getByRole('heading', { level: 1, name: '術語表' })).toBeVisible();
    const terms = tarotTerms(page).locator('h3[lang="zh-Hant"]');
    await expect(terms).toHaveCount(GLOSSARY_TERMS);
    await expect(terms.first()).toHaveText(/[一-鿿]/);

    await diary.updateSettings({ ui_locale: 'zh-CN' });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: '术语表' })).toBeVisible();
    await expect(
      entry(page, 'tarot:arcana').getByRole('heading', { level: 3, name: '阿卡纳' }),
    ).toBeVisible();
    await expect(entry(page, 'tarot:arcana')).toContainText('又称：');
  });
});

test.describe('accessibility (axe, WCAG 2.2 AA)', () => {
  for (const mode of ['light', 'dark', 'phone', 'zh-CN'] as const) {
    test(`Settings > Packs > Guides and the Glossary, ${mode}`, async ({ page, diary }) => {
      expect((await diary.importPack(guideZip())).ok()).toBe(true);
      expect((await diary.importPack(mineZip())).ok()).toBe(true);
      await diary.updateSettings({
        beginner_mode: true,
        guide_packs: { active: { tarot: 'tarot-terms' } },
        ...(mode === 'zh-CN' ? { ui_locale: 'zh-CN' } : {}),
      });
      if (mode === 'dark') await page.emulateMedia({ colorScheme: 'dark' });
      if (mode === 'phone') await page.setViewportSize({ width: 390, height: 844 });

      await openApp(page, '/settings/packs');
      const region = page.getByRole('region', {
        name: mode === 'zh-CN' ? '指南' : 'Guides',
        exact: true,
      });
      // The built-in glossary and the two imported guides of the tarot scope (the other scopes' built-in glossaries are not counted).
      await expect(region.getByRole('listitem').filter({ hasText: /tarot/i })).toHaveCount(3);
      await expect(region.locator('[data-hint]')).toHaveCount(0); // the chooser has no (i) of its own
      await clean(page, `${mode}: guides, closed`);
      expect(await fitsWidth(page), `${mode}: no sideways scroll`).toBe(true);

      // A real (i) of a screen with the imported guide's words: the Major arcana heading of the deck page.
      await openApp(page, DECK);
      const sample = page.locator(`[data-hint="${TARGET}"]`);
      await sample.click();
      await expect(await popoverOf(sample)).toBeVisible();
      await clean(page, `${mode}: deck page, (i) open`, TARGET);
      await page.keyboard.press('Escape');
      expect(await fitsWidth(page), `${mode}: no sideways scroll`).toBe(true);

      await openApp(page, '/library/glossary');
      await expect(tarotTerms(page)).toHaveCount(GLOSSARY_TERMS);
      await clean(page, `${mode}: glossary`);
      await page.getByRole('searchbox').fill('zzz');
      await expect(page.getByRole('status').first()).toBeVisible();
      await clean(page, `${mode}: glossary, no match`);
      expect(await fitsWidth(page), `${mode}: no sideways scroll`).toBe(true);
    });
  }

  test('the Glossary of a fresh install, with the built-in glossary', async ({ page, diary }) => {
    void diary;
    await openApp(page, '/library/glossary');
    await expect(tarotTerms(page)).toHaveCount(GLOSSARY_TERMS);
    await clean(page, 'fresh install');
  });
});

test.describe('offline', () => {
  // Going offline makes the browser log failed loads; that is the point of this test.
  test.use({
    allowConsole:
      /net::ERR_(FAILED|INTERNET_DISCONNECTED)|Response served by service worker is an error|^Cannot load \.?$|Load failed/,
  });

  test('the Glossary opens without a network once it was read', async ({
    page,
    context,
    diary,
    browserName,
  }) => {
    test.fixme(
      browserName === 'webkit',
      'E2E-010: the warm-up can be stamped done before WebKit caches',
    );
    expect((await diary.importPack(guideZip())).ok()).toBe(true);
    await openApp(page, '/library/glossary');
    await expect(tarotTerms(page)).toHaveCount(GLOSSARY_TERMS);
    // The service worker installs on the first visit; the app runs under it from the next load on.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await expect(tarotTerms(page)).toHaveCount(GLOSSARY_TERMS);
    await expect
      .poll(async () =>
        page.evaluate(async () => {
          const out: string[] = [];
          for (const name of await caches.keys())
            for (const r of await (await caches.open(name)).keys())
              out.push(new URL(r.url).pathname);
          return out.filter((p) => p.startsWith('/api/guides'));
        }),
      )
      .toEqual(expect.arrayContaining(['/api/guides', '/api/guides/scopes/tarot']));

    await context.setOffline(true);
    await page.goto('/library/glossary');
    await expect(
      entry(page, 'tarot:arcana').getByRole('heading', { level: 3, name: 'Arcana' }),
    ).toBeVisible();
    await expect(tarotTerms(page)).toHaveCount(GLOSSARY_TERMS);
    await context.setOffline(false);
  });
});
