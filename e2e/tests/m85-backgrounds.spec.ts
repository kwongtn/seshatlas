// M8.5 The Background section in a real browser (ADR-0086): four fixture guides carry background entries for the RWS deck and a card of
// it, the horseshoe spread and one of its positions, the I Ching method and the 紫微 method pack. With Beginner mode on each page shows a
// closed disclosure under its own heading (the card, deck, spread and method pages, the wizard's card panel, the chart tab); it opens with the
// keyboard and shows kind, certainty, the guide's text, sources, links and the review badge. With the mode off it is absent and no guide
// is requested. It reads in the three interface languages with the right `lang`, is axe-clean open and closed (light, dark, a phone, forced
// colours) and never sits inside the Meaning panel.
import type { Locator, Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { serious } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { openChart } from '../harness/m84.js';
import { installBackgroundGuides, ROUTES, RWS, TEXT } from '../harness/m85.js';
import { animationsDone } from '../harness/ui.js';

const section = (page: Page) => page.locator('[data-background]');
// The first details and summary are the Background's own; each entry's Sources is a later, closed one.
const disclosure = (page: Page) => section(page).locator('details').first();
const summary = (page: Page) => section(page).locator('summary').first();
const entry = (page: Page, id: string) => page.locator(`[data-background-entry="${id}"]`);
const sourcesSummary = (e: Locator) => e.locator('summary', { hasText: 'Sources' });
const header = (page: Page) => page.getByRole('button', { name: 'Beginner mode' });

const guideRequests = (page: Page) => {
  const seen: string[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.pathname.startsWith('/api/guides')) seen.push(url.pathname + url.search);
  });
  return seen;
};

/** The wizard with the card numbered 18 placed in the first position, so the card panel is on screen. */
async function placeCard(page: Page) {
  await openApp(page, '/readings/new');
  await page.waitForLoadState('networkidle');
  const chooser = page.locator('input[role="combobox"]').first();
  await chooser.fill('18');
  await chooser.press('Enter');
  await expect(page.locator('section.current')).toBeVisible();
}

async function open(page: Page) {
  await summary(page).focus();
  await page.keyboard.press('Enter');
  await expect(disclosure(page)).toHaveAttribute('open', '');
}

test.describe('with the mode on', () => {
  test.beforeEach(async ({ diary }) => {
    await installBackgroundGuides(diary);
  });

  for (const [name, [path, title]] of Object.entries(ROUTES)) {
    test(`${name} page: a closed disclosure under its own heading, opened with the keyboard`, async ({
      page,
    }) => {
      const asked = guideRequests(page);
      await openApp(page, path);
      await expect(section(page)).toBeVisible();
      await expect(section(page)).toHaveCount(1);
      await expect(
        section(page).getByRole('heading', { level: 2, name: 'Background' }),
      ).toBeVisible();
      await expect(disclosure(page)).not.toHaveAttribute('open', '');
      await expect(summary(page)).toHaveText('History and sources. Not a reading of your cards.');
      await expect(page.getByRole('region', { name: 'Background', exact: true })).toHaveCount(1);
      // Collapsed: the entry text is not on screen until the person opens it.
      await expect(page.getByRole('heading', { name: title })).toBeHidden();

      // Enter opens it, Space closes it; focus stays on the summary.
      await open(page);
      await expect(summary(page)).toBeFocused();
      await expect(section(page).getByRole('heading', { level: 3, name: title })).toBeVisible();
      await page.keyboard.press('Space');
      await expect(disclosure(page)).not.toHaveAttribute('open', '');
      await expect(summary(page)).toBeFocused();

      // The scope's view is asked for once, however many (i) of that scope the page has.
      const scopes = asked.filter((u) => u.startsWith('/api/guides/scopes/'));
      expect(new Set(scopes).size, scopes.join(', ')).toBe(scopes.length);
    });
  }

  test('the deck page: kind, certainty, text, sources with links, a quotation, the badge and the guide', async ({
    page,
  }) => {
    await openApp(page, ROUTES.deck[0]);
    await open(page);
    const e = entry(page, 'deck-origin');
    await expect(e.getByRole('heading', { level: 3, name: TEXT.deckTitle })).toBeVisible();
    await expect(e.locator('.kind')).toHaveText('Provenance');
    // Certainty and review are words with an icon, never colour alone.
    const certainty = e.locator('.badge', { hasText: 'Disputed' });
    await expect(certainty).toBeVisible();
    await expect(certainty.locator('svg')).toHaveCount(1);
    const draft = e.locator('.badge', { hasText: 'Draft, not yet reviewed' });
    await expect(draft).toBeVisible();
    await expect(draft.locator('svg')).toHaveCount(1);
    await expect(e.locator('.body em')).toHaveText('printed');
    await expect(e.locator('.body li')).toHaveCount(2);

    await sourcesSummary(e).click();
    const sources = e.getByRole('list', { name: 'Sources' });
    await expect(sources.getByRole('listitem')).toHaveCount(3);
    await expect(sources).toContainText('Fixture book, p. 5');
    const link = sources.getByRole('link', { name: 'https://example.org/fixture-page' });
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(sources).toContainText('(accessed 2026-11-05)');
    const quote = sources.locator('blockquote');
    await expect(quote).toContainText('a short fixture quotation');
    await expect(quote).toContainText('Quotation (licence: public-domain)');
    await expect(e).toContainText('From the guide: Tarot history.');

    // The entry about the word "suit" is on a deck that has suits; it is a term entry and says what it is about in its own title.
    await expect(entry(page, 'suit-word').getByRole('heading', { level: 3 })).toHaveText(
      TEXT.suitTitle,
    );
    await expect(
      entry(page, 'suit-word').locator('.badge', { hasText: 'Well documented' }),
    ).toBeVisible();
  });

  test('the card page: the card’s own entry, the reviewed badge, and the group term only for a card of that group', async ({
    page,
  }) => {
    await openApp(page, ROUTES.card[0]);
    await open(page);
    const e = entry(page, 'card-picture');
    await expect(e.locator('.kind')).toHaveText('Iconography');
    await expect(e.locator('.badge', { hasText: 'Traditional account' })).toBeVisible();
    await expect(e.locator('.badge', { hasText: 'Reviewed by Fixture owner' })).toBeVisible();
    await sourcesSummary(e).click();
    await expect(e.getByRole('list', { name: 'Sources' })).toContainText('Fixture book, plate 18');
    await expect(entry(page, 'suit-word')).toHaveCount(0); // a major arcana card has no suit
    await expect(entry(page, 'deck-origin')).toHaveCount(0); // the deck's entry is on the deck page

    // A card of a suit: the entry about the word "suit", and not the other card's.
    await openApp(page, `/cards/${encodeURIComponent('tarot:cups:03')}?deck=${RWS}`);
    await open(page);
    await expect(entry(page, 'suit-word')).toBeVisible();
    await expect(entry(page, 'card-picture')).toHaveCount(0);
  });

  test('the spread page: the spread’s entry and a position’s entry, named by the position', async ({
    page,
  }) => {
    await openApp(page, ROUTES.spread[0]);
    await open(page);
    await expect(
      entry(page, 'layout').locator('.badge', { hasText: 'Well documented' }),
    ).toBeVisible();
    const present = entry(page, 'present');
    await expect(present.locator('.where')).toHaveText('Position: Present');
    await expect(present.locator('.badge', { hasText: 'Origin unknown' })).toBeVisible();
    await expect(present.locator('.badge', { hasText: 'Reviewed by Fixture owner' })).toBeVisible();
    // The order is the guide's: the spread, then its positions.
    await expect(page.locator('[data-background-entry]')).toHaveCount(2);
    await expect(page.locator('[data-background-entry]').first()).toHaveAttribute(
      'data-background-entry',
      'layout',
    );
  });

  test('the method page: a guide in another language than the interface marks its text', async ({
    page,
  }) => {
    await openApp(page, ROUTES.method[0]);
    await open(page);
    const e = entry(page, 'texts');
    await expect(e.getByRole('heading', { level: 3 })).toHaveAttribute('lang', 'zh-CN');
    await expect(e.locator('.body')).toHaveAttribute('lang', 'zh-CN');
    await expect(e.locator('.badge', { hasText: 'Well documented' })).toBeVisible();
    // The page's own table is still there under it.
    await expect(page.getByRole('searchbox').or(page.getByRole('textbox')).first()).toBeVisible();
  });

  test('the wizard’s card panel carries a compact, closed Background under its controls', async ({
    page,
  }) => {
    await placeCard(page);
    const panel = page.locator('section.current');
    await expect(section(page)).toHaveCount(1);
    await expect(panel.locator('[data-background]')).toHaveCount(1);
    await expect(
      panel.locator('[data-background]').getByRole('heading', { level: 3, name: 'Background' }),
    ).toBeVisible();
    await expect(disclosure(page)).not.toHaveAttribute('open', '');
    await open(page);
    await expect(entry(page, 'card-picture').getByRole('heading', { level: 4 })).toHaveText(
      TEXT.cardTitle,
    );
    // The controls of the card are still where they were, and the Meaning panel has no Background in it.
    await expect(panel.getByRole('switch', { name: 'Face down' })).toBeVisible();
    await expect(
      page.locator(
        '[aria-label*="Meaning" i] [data-background], [aria-labelledby*="meaning" i] [data-background]',
      ),
    ).toHaveCount(0);
  });

  test('the chart tab: below the chart, closed, and it says it is not a reading of the chart', async ({
    page,
    diary,
  }) => {
    const born = await person(diary, 'Background Chart');
    const charts = await openChart(page, born.id, 'ziwei');
    const bg = charts.locator('[data-background]');
    await expect(bg).toHaveCount(1);
    await expect(bg.getByRole('heading', { level: 3, name: 'Background' })).toBeVisible();
    await expect(bg.locator('summary').first()).toHaveText(
      'History and sources. Not a reading of your chart.',
    );
    await expect(bg.locator('details').first()).not.toHaveAttribute('open', '');
    // Below the picture.
    const figure = await charts.locator('figure').first().boundingBox();
    const below = await bg.boundingBox();
    expect(below?.y ?? 0).toBeGreaterThan((figure?.y ?? 0) + (figure?.height ?? 0) - 1);
    await bg.locator('summary').first().focus();
    await page.keyboard.press('Enter');
    await expect(entry(page, 'school').getByRole('heading', { level: 4 })).toHaveText(
      TEXT.chartTitle,
    );
    // Another tab shows the entries of ITS method only (the built-in 八字 guide has some), never the 紫微 ones.
    await charts.getByRole('tab', { name: /八字/ }).click();
    await expect(charts.locator('[data-background]')).toHaveCount(1);
    await expect(entry(page, 'school')).toHaveCount(0);
  });

  test('the Meaning panel of the card page is the same with the mode on and off, and holds no Background', async ({
    page,
    diary,
  }) => {
    const meaning = (p: Page) =>
      p.locator('section[aria-labelledby="meaning-h"]').evaluate((el) => {
        const copy = el.cloneNode(true) as HTMLElement;
        for (const hint of copy.querySelectorAll('.hint')) hint.remove(); // the (i) of Beginner mode are theirs, not the Meaning's
        return copy.textContent;
      });
    await openApp(page, ROUTES.card[0]);
    await expect(section(page)).toBeVisible();
    await expect(
      page.locator('section[aria-labelledby="meaning-h"] [data-background]'),
    ).toHaveCount(0);
    const on = await meaning(page);
    await diary.updateSettings({ beginner_mode: false });
    await openApp(page, ROUTES.card[0]);
    await expect(page.locator('section[aria-labelledby="meaning-h"]')).toBeVisible();
    expect(await meaning(page)).toBe(on);
  });
});

test.describe('with the mode off', () => {
  test('no Background on any page, the wizard and the charts, and no guide is requested', async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    await installBackgroundGuides(diary, false);
    const asked = guideRequests(page);
    for (const [path] of Object.values(ROUTES)) {
      await openApp(page, path);
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await section(page).count(), path).toBe(0);
    }
    await placeCard(page);
    await page.waitForLoadState('networkidle');
    expect(await section(page).count(), 'wizard').toBe(0);
    const born = await person(diary, 'Background Off');
    await openChart(page, born.id, 'ziwei');
    await page.waitForLoadState('networkidle');
    expect(await section(page).count(), 'chart').toBe(0);
    expect(asked, 'no guide was requested').toEqual([]);
  });

  test('the header switch shows and removes the Background without a reload', async ({
    page,
    diary,
  }) => {
    await installBackgroundGuides(diary, false);
    await openApp(page, ROUTES.deck[0]);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(section(page)).toHaveCount(0);
    await header(page).click();
    await expect(section(page)).toHaveCount(1);
    await header(page).click();
    await expect(section(page)).toHaveCount(0);
  });
});

for (const [locale, words] of [
  [
    'zh-CN',
    {
      html: 'zh-CN',
      region: '背景',
      lead: '历史与出处，不是对你的牌的解读。',
      certainty: '有争议',
      draft: '草稿，尚未审核',
      from: '来源：指南',
      titleLang: null,
    },
  ],
  [
    'zh-TW',
    {
      html: 'zh-TW',
      region: '背景',
      lead: '歷史與出處，不是對你的牌的解讀。',
      certainty: '有爭議',
      draft: '草稿，尚未稽核',
      from: '來源：指南',
      titleLang: 'zh-Hant',
    },
  ],
] as const) {
  test(`in ${locale} the words, the guide's text and the lang attributes are right`, async ({
    page,
    diary,
  }) => {
    await installBackgroundGuides(diary);
    await diary.updateSettings({ ui_locale: locale });
    await openApp(page, ROUTES.deck[0]);
    await expect(page.locator('html')).toHaveAttribute('lang', words.html);
    const bg = page.getByRole('region', { name: words.region, exact: true });
    await expect(bg.getByRole('heading', { level: 2, name: words.region })).toBeVisible();
    await expect(bg.locator('summary').first()).toHaveText(words.lead);
    await open(page);
    const e = entry(page, 'deck-origin');
    await expect(e.locator('.badge', { hasText: words.certainty })).toBeVisible();
    await expect(e.locator('.badge', { hasText: words.draft })).toBeVisible();
    await expect(e).toContainText(words.from);
    // The guide's own text: in the interface language it has no `lang` of its own; a Traditional reader gets the converted text, marked.
    const title = e.getByRole('heading', { level: 3 });
    if (words.titleLang) await expect(title).toHaveAttribute('lang', words.titleLang);
    else await expect(title).not.toHaveAttribute('lang', /.+/);
    await expect(title).toContainText(locale === 'zh-TW' ? '牌組' : '牌组');
    // An entry the guide wrote only in English is marked as English.
    await expect(entry(page, 'suit-word').getByRole('heading', { level: 3 })).toHaveAttribute(
      'lang',
      'en',
    );
  });
}

// Axe on each page with the Background closed and open, in light, in dark, on a phone (also: it fits the width) and in forced colours.
for (const mode of ['light', 'dark', 'phone', 'forced'] as const) {
  test(`axe is clean with the Background closed and open, ${mode}`, async ({ page, diary }) => {
    test.setTimeout(300_000);
    await installBackgroundGuides(diary);
    const born = await person(diary, 'Background Axe');
    if (mode === 'dark') await page.emulateMedia({ colorScheme: 'dark' });
    if (mode === 'forced')
      await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    if (mode === 'phone') await page.setViewportSize({ width: 390, height: 844 });

    const check = async (label: string) => {
      await expect(section(page)).toHaveCount(1);
      for (const state of ['closed', 'open'] as const) {
        if (state === 'open') {
          await open(page);
          // Each entry's Sources too: an open list is a state of its own.
          const sources = section(page).locator('details details > summary');
          for (let i = 0; i < (await sources.count()); i++) await sources.nth(i).click();
        }
        await animationsDone(page);
        // Forced colours replace every colour with a system one, which axe cannot measure: the rule is judged in light and dark.
        const found = await serious(page, mode === 'forced' ? ['color-contrast'] : []);
        expect.soft(found, `${label} ${state}, ${mode}`).toEqual([]);
        // The section itself stays inside the screen. (The spread page and, with the mode on, the hexagram table already scroll the
        // whole page sideways at 390 px without any Background: that is those pages', see the status file.)
        if (mode === 'phone')
          expect
            .soft(
              await section(page).evaluate((el) => {
                const r = el.getBoundingClientRect();
                return (
                  r.left >= 0 && r.right <= window.innerWidth && el.scrollWidth <= el.clientWidth
                );
              }),
              `${label} ${state}: the section fits 390px`,
            )
            .toBe(true);
      }
    };
    for (const [name, [path]] of Object.entries(ROUTES)) {
      await openApp(page, path);
      await page.waitForLoadState('networkidle');
      await check(name);
    }
    await placeCard(page);
    await check('wizard');
    await openChart(page, born.id, 'ziwei');
    await page.waitForLoadState('networkidle');
    await check('chart');
  });
}
