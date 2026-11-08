// M8.3b Tradition hints (ADR-0084): the (i) of the built-in guides' terms on the screens where a newcomer meets the word, in a real
// browser against the real server and the built-in guides (nothing is imported or chosen). Three journeys in en, zh-CN and zh-TW (the
// reading wizard; the library with a card and a spread; a method panel), each opening real (i) and reading the guide's own text with its
// footer and the Glossary link. With the mode off none of it renders and no guide is requested; the density budget holds over every route
// that carries a tradition term, wide and narrow; axe with an (i) open (light, dark, a phone). Pack fields in Beginner mode: the
// "About this spread" and "About this deck" disclosures of the wizard.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { horseshoeBody, RWS } from '../harness/data.js';
import {
  GRAND_TABLEAU,
  ichingBody,
  lenormandBody,
  playingBody,
  runesBody,
  serious,
} from '../harness/m5.js';
import { checkBudget, type Route, reveal } from '../harness/m82.js';
import { WEB_BUILD } from '../harness/paths.js';
import { animationsDone } from '../harness/ui.js';

const enc = encodeURIComponent;
type Locale = 'en' | 'zh-CN' | 'zh-TW';
const LOCALES: readonly Locale[] = ['en', 'zh-CN', 'zh-TW'];

/** The footer, the "from" line and the Glossary link as each interface language writes them. */
const WORDS = {
  en: {
    footer: 'Explains a term, not a reading of your cards.',
    from: (guide: string) => `From the guide: ${guide}.`,
    glossary: 'Glossary',
  },
  'zh-CN': {
    footer: '这里只解释词语，不解读你的牌。',
    from: (guide: string) => `来源：指南“${guide}”。`,
    glossary: '术语表',
  },
  // Traditional is converted from Simplified, name and all: the guide's name is checked by its shape.
  'zh-TW': { footer: '這裡只解釋詞語，不解讀你的牌。', from: null, glossary: '術語表' },
} as const;

/** The built-in guide of each namespace, by locale (en and zh-CN; zh-TW is converted from zh-CN). */
const GUIDE: Record<string, [en: string, zh: string]> = {
  tarot: ['Tarot glossary', '塔罗术语'],
  spreads: ['Spreads glossary', '牌阵术语'],
  iching: ['I Ching glossary', '易经术语'],
  lenormand: ['Lenormand glossary', '雷诺曼术语'],
  runes: ['Runes glossary', '符文术语'],
  'playing-cards': ['Playing-card glossary', '扑克牌术语'],
};

/** A phrase of each term's `short` text in the built-in guide, in en and zh-CN: what proves the words are the guide's. */
const TEXT: Record<string, [en: string, zh: string]> = {
  'spreads:spread': ['A plan for laying cards out for a reading', '占卜时摆牌的方案'],
  'spreads:position': ['A numbered place in a spread', '牌阵里放一张牌、带编号的位置'],
  'spreads:horseshoe': [
    'A spread of seven cards laid along an arch',
    '七张牌沿一道弧线从左到右摆开的牌阵',
  ],
  'tarot:clarifier': ['An extra card drawn after a spread is laid', '牌阵摆好之后加抽的一张牌'],
  'tarot:significator': [
    'A card chosen to stand for the querent',
    '选出来代表问卜者或所问之事的一张牌',
  ],
  'tarot:major-arcana': [
    'The 22 named cards of a tarot pack',
    '塔罗牌里不属于任何花色的 22 张有名称的牌',
  ],
  'tarot:suit': ['One of the four groups of 14 cards', '小阿卡纳里的四组牌'],
  'tarot:keywords': ['Short words or phrases listed for a card', '为一张牌列出的简短词语'],
  'tarot:upright': ['A card laid the way up it is printed', '牌按印刷的方向朝上摆放'],
  'iching:hexagram': ['A figure of six stacked lines', '由六条爻自下而上叠成的图形'],
  'iching:trigram': ['A figure of three lines', '由三条爻叠成的图形'],
  'iching:primary-hexagram': [
    'The hexagram drawn from the six cast values',
    '按起卦的六个数值原样画出的卦',
  ],
  'iching:relating-hexagram': [
    'The hexagram obtained by turning every changing line',
    '把本卦的每条变爻换成相反的爻之后得到的卦',
  ],
  'iching:changing-line': [
    'A line cast as 6 (old yin) or 9 (old yang)',
    '起卦数值为 6（老阴）或 9（老阳）的爻',
  ],
  'lenormand:house': ['A place in the Grand Tableau', '大牌阵里的一格'],
  'lenormand:own-house': [
    'A card whose number equals the number of the house',
    '牌的编号与它所在宫位的编号相同',
  ],
  'runes:aett': ['One of the three groups of eight runes', '古弗萨克的 24 个符文分成的三组之一'],
  'runes:merkstave': [
    'The label this app uses for a rune laid reversed',
    'Seshatlas 对倒置符文的称呼',
  ],
  'playing-cards:suit': ['One of the four sets of 13 cards', '标准扑克牌里的四组牌'],
};

const hint = (page: Page, term: string) => page.locator(`[data-hint="${term}"]`);

/** Opens whatever closed step or disclosure holds the (i), the way a person would. */
async function revealAll(button: Locator) {
  await reveal(button);
  const closed = button.locator('xpath=ancestor::details[not(@open)][1]/summary');
  while (await closed.count()) await closed.first().click();
}

/** Presses the (i) of a term and returns its popover. */
async function openHint(page: Page, term: string) {
  const button = hint(page, term).first();
  await expect(button, `${term} is on the screen`).toBeAttached();
  await revealAll(button);
  await button.scrollIntoViewIfNeeded();
  await button.click();
  const pop = page.locator(`#${await button.getAttribute('aria-controls')}`);
  await expect(pop, `${term} opens`).toBeVisible();
  return pop;
}

/** The (i) opens with the built-in guide's own words, its name and footer, and a link to the Glossary entry; Esc closes it. */
async function readHint(page: Page, locale: Locale, term: string) {
  const pop = await openHint(page, term);
  const ns = term.slice(0, term.indexOf(':'));
  const guide = GUIDE[ns] as [string, string];
  const words = WORDS[locale];
  if (locale === 'zh-TW') {
    await expect(pop, `${term}: the guide's name`).toContainText(/來源：指南「.+」。/);
    await expect(pop.locator('p.short'), `${term}: marked as Traditional`).toHaveAttribute(
      'lang',
      'zh-Hant',
    );
    expect(await pop.locator('p.short').textContent(), `${term}: in Chinese`).toMatch(/[一-鿿]/);
  } else {
    const phrase = (TEXT[term] as [string, string])[locale === 'en' ? 0 : 1];
    await expect(pop, `${term}: the guide's text`).toContainText(phrase);
    await expect(pop, `${term}: the guide named`).toContainText(
      (words.from as (guide: string) => string)(guide[locale === 'en' ? 0 : 1]),
    );
  }
  await expect(pop, `${term}: the footer`).toContainText(words.footer);
  await expect(pop.locator('[lang="en"]'), `${term}: no English left in it`).toHaveCount(0);
  const link = pop.getByRole('link', { name: words.glossary });
  await expect(link, `${term}: Glossary link`).toHaveAttribute(
    'href',
    new RegExp(`/library/glossary#${term}$`),
  );
  await page.keyboard.press('Escape');
  await expect(pop, `${term} closes`).toBeHidden();
  return pop;
}

async function seed(diary: Diary) {
  const make = async (body: Record<string, unknown>) =>
    (await diary.createReading(body)).reading.id;
  return {
    tarot: await make(horseshoeBody()),
    lenormand: await make(lenormandBody(9, 'grand-tableau-9x4', GRAND_TABLEAU, {}, 28)),
    iching: await make(ichingBody([7, 8, 9, 7, 7, 6])),
    runes: await make(runesBody()),
    playing: await make(playingBody()),
  };
}
type Seeded = Awaited<ReturnType<typeof seed>>;

/** Every route that carries a tradition term, with data behind it. */
const routes = (s: Seeded): Route[] => [
  ['new reading', '/readings/new'],
  ['edit tarot', `/readings/${s.tarot}/edit`],
  ['edit iching', `/readings/${s.iching}/edit`],
  ['edit lenormand', `/readings/${s.lenormand}/edit`],
  ['reading tarot', `/readings/${s.tarot}`],
  ['reading lenormand', `/readings/${s.lenormand}`],
  ['reading iching', `/readings/${s.iching}`],
  ['reading runes', `/readings/${s.runes}`],
  ['reading playing cards', `/readings/${s.playing}`],
  ['deck tarot', `/library/decks/${enc(RWS)}`],
  ['deck runes', `/library/decks/${enc('elder-futhark@1.0.0')}`],
  ['deck lenormand', `/library/decks/${enc('petit-lenormand-36@1.0.0')}`],
  ['deck playing cards', `/library/decks/${enc('playing-cards-52@1.0.0')}`],
  ['card', `/cards/${enc('tarot:major:18')}?deck=${enc(RWS)}`],
  ['spread horseshoe', `/library/spreads/${enc('horseshoe-7@1.0.0')}`],
  ['spread celtic cross', `/library/spreads/${enc('celtic-cross-10@1.0.0')}`],
  ['spread three cards', `/library/spreads/${enc('three-card@1.0.0')}`],
  ['spread grand tableau', `/library/spreads/${enc('grand-tableau-9x4@1.0.0')}`],
  ['hexagram table', '/library/methods/iching'],
];

/** The built files that hold a lazy catalog area (a key of it), so that a test can see whether one was fetched. */
function chunks(needle: string): string[] {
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

for (const locale of LOCALES) {
  test.describe(`tradition hints in ${locale}`, () => {
    test.beforeEach(async ({ diary }) => {
      await diary.updateSettings({ beginner_mode: true, ui_locale: locale });
    });

    // Journey 1: the reading wizard. A tarot reading: the Spread field, a card placed (the orientation control carries its own app term),
    // the extra-card buttons. Then an I Ching cast: the changing line and both hexagrams of the live preview.
    test('journey 1: the reading wizard', async ({ page }) => {
      test.setTimeout(120_000);
      await openApp(page, '/readings/new');
      await page.waitForLoadState('networkidle');
      await readHint(page, locale, 'spreads:spread');

      // Place the card numbered 18 (a code works in every language) in the first position.
      const chooser = page.locator('input[role="combobox"]').first();
      await chooser.fill('18');
      await chooser.press('Enter');
      await expect(hint(page, 'app:orientation')).toBeAttached();

      await readHint(page, locale, 'tarot:clarifier');
      await readHint(page, locale, 'tarot:significator');
      // The budget with the card placed: the most (i) this screen can carry in a tarot reading.
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
          await page.locator('[data-hint]').count(),
          `wizard at ${width}px`,
        ).toBeLessThanOrEqual(width === 1280 ? 8 : 6);
      }

      // An I Ching cast.
      await openApp(page, '/readings/new');
      await page.locator('select:has(option[value="iching"])').selectOption('iching');
      await expect(hint(page, 'iching:changing-line')).toHaveCount(0); // nothing until the six lines are set
      await page.locator('input[name^="line-"]').first().focus();
      await page.keyboard.type('789776'); // each key sets a line and moves up to the next
      await readHint(page, locale, 'iching:changing-line');
      await readHint(page, locale, 'iching:primary-hexagram');
      await readHint(page, locale, 'iching:relating-hexagram');
    });

    // Journey 2: the library: a deck, a card, a spread and the other decks' own words.
    test('journey 2: the library, a card and a spread', async ({ page }) => {
      test.setTimeout(120_000);
      await openApp(page, `/library/decks/${enc(RWS)}`);
      await readHint(page, locale, 'tarot:major-arcana');
      await readHint(page, locale, 'tarot:suit');

      await openApp(page, `/cards/${enc('tarot:major:18')}?deck=${enc(RWS)}`);
      await readHint(page, locale, 'tarot:keywords');
      await readHint(page, locale, 'tarot:upright');

      await openApp(page, `/library/spreads/${enc('horseshoe-7@1.0.0')}`);
      await readHint(page, locale, 'spreads:horseshoe');
      await readHint(page, locale, 'spreads:position');

      await openApp(page, `/library/decks/${enc('elder-futhark@1.0.0')}`);
      await readHint(page, locale, 'runes:aett');
      await readHint(page, locale, 'runes:merkstave');
    });

    // Journey 3: the method panels of a reading and the hexagram table.
    test('journey 3: a method panel', async ({ page, diary }) => {
      test.setTimeout(120_000);
      const s = await seed(diary);
      await openApp(page, `/readings/${s.iching}`);
      await readHint(page, locale, 'iching:primary-hexagram');
      await readHint(page, locale, 'iching:changing-line');

      await openApp(page, '/library/methods/iching');
      await readHint(page, locale, 'iching:hexagram');
      await readHint(page, locale, 'iching:trigram');

      await openApp(page, `/readings/${s.lenormand}`);
      await readHint(page, locale, 'lenormand:house');
      await readHint(page, locale, 'lenormand:own-house');

      await openApp(page, `/readings/${s.runes}`);
      await readHint(page, locale, 'runes:aett');
      await readHint(page, locale, 'runes:merkstave');

      await openApp(page, `/readings/${s.playing}`);
      await readHint(page, locale, 'playing-cards:suit');
    });
  });
}

test.describe('the pack author’s words in Beginner mode', () => {
  test('the wizard shows a spread’s description and a deck’s notes, named as the pack’s, and only with the mode on', async ({
    page,
    diary,
  }) => {
    test.setTimeout(90_000);
    const note = (kind: 'spread' | 'deck') => page.locator(`[data-pack-note="${kind}"]`);
    const pick = (value: string) => page.locator(`select:has(option[value="${value}"])`);

    // Off: nothing of it, and the spread's instructions (a form hint, shown to everyone) are as they were.
    await openApp(page, '/readings/new');
    await pick('three-card@1.0.0').selectOption('three-card@1.0.0');
    await page.waitForLoadState('networkidle');
    await expect(note('spread')).toHaveCount(0);

    await diary.updateSettings({ beginner_mode: true });
    await openApp(page, '/readings/new');
    await pick('three-card@1.0.0').selectOption('three-card@1.0.0');
    await expect(note('spread')).toBeVisible();
    await expect(note('spread')).toHaveJSProperty('open', false); // collapsed
    await note('spread').locator('summary').click();
    await expect(note('spread')).toContainText('From the pack: Three cards');
    await expect(note('spread')).toContainText('Default labels are Past / Present / Future');
    await expect(note('spread')).toContainText(
      'Written by the pack’s author and shown as written, not by Seshatlas.',
    );
    // A spread with no description has nothing to add.
    await pick('three-card@1.0.0').selectOption('horseshoe-7@1.0.0');
    await expect(note('spread')).toHaveCount(0);

    // The deck's notes (the runes deck has them; the tarot deck does not).
    await expect(note('deck')).toHaveCount(0);
    await pick('runes').selectOption('runes');
    await expect(note('deck')).toBeVisible();
    await note('deck').locator('summary').click();
    await expect(note('deck')).toContainText('From the pack: Elder Futhark');
    await expect(note('deck')).toContainText('Nine runes are symmetric and cannot be reversed');

    // Chinese: the disclosure's words are the interface's.
    await diary.updateSettings({ ui_locale: 'zh-CN' });
    await openApp(page, '/readings/new');
    await pick('three-card@1.0.0').selectOption('three-card@1.0.0');
    await expect(note('spread').locator('summary')).toHaveText('关于这个牌阵');
    await diary.updateSettings({ ui_locale: 'zh-TW' });
    await openApp(page, '/readings/new');
    await pick('three-card@1.0.0').selectOption('three-card@1.0.0');
    await expect(note('spread').locator('summary')).toHaveText('關於這個牌陣');
  });
});

test.describe('with the mode off', () => {
  test('no tradition (i), no pack note, and no guide or help text is requested on any of these routes', async ({
    page,
    diary,
  }) => {
    test.setTimeout(240_000);
    const s = await seed(diary);
    const wanted = [...chunks('help.app.bundle.short'), ...chunks('glossary.empty.title')];
    expect(wanted.length, 'the build holds the help and guides catalogs').toBeGreaterThanOrEqual(4);
    const requested: string[] = [];
    page.on('request', (r) => {
      if (
        wanted.some((c) => r.url().endsWith(c)) ||
        new URL(r.url()).pathname.startsWith('/api/guides')
      )
        requested.push(r.url());
    });
    for (const [name, path] of routes(s)) {
      await openApp(page, path);
      await page.waitForLoadState('networkidle');
      expect(
        await page.locator('[data-hint], [data-background]').count(),
        `${name}: no (i), no Background`,
      ).toBe(0);
      expect(await page.locator('[data-pack-note]').count(), `${name}: no pack note`).toBe(0);
    }
    expect(requested, 'nothing of the help catalog or the guides was fetched').toEqual([]);
  });
});

test.describe('density and accessibility', () => {
  test('the density budget holds on every route with a tradition term, wide and narrow', async ({
    page,
    diary,
  }, testInfo) => {
    test.setTimeout(240_000);
    const s = await seed(diary);
    await diary.updateSettings({ beginner_mode: true });
    await checkBudget(page, routes(s), testInfo);
  });

  // The first tradition (i) of each journey's screen, open, in light, in dark and on a phone.
  const AXE: [route: string, term: string][] = [
    ['new reading', 'spreads:spread'],
    ['deck tarot', 'tarot:major-arcana'],
    ['card', 'tarot:keywords'],
    ['spread horseshoe', 'spreads:position'],
    ['reading iching', 'iching:primary-hexagram'],
    ['reading lenormand', 'lenormand:house'],
    ['reading runes', 'runes:aett'],
    ['hexagram table', 'iching:hexagram'],
  ];
  for (const mode of ['light', 'dark', 'phone'] as const) {
    test(`axe is clean with a tradition (i) open, ${mode}`, async ({ page, diary }) => {
      test.setTimeout(240_000);
      const s = await seed(diary);
      await diary.updateSettings({ beginner_mode: true });
      if (mode === 'dark') await page.emulateMedia({ colorScheme: 'dark' });
      if (mode === 'phone') await page.setViewportSize({ width: 390, height: 844 });
      const table = new Map(routes(s).map(([name, path]) => [name, path]));
      for (const [name, term] of AXE) {
        await openApp(page, table.get(name) as string);
        await page.waitForLoadState('networkidle');
        await openHint(page, term);
        await expect(page.locator('[popover]:popover-open[data-placed]')).toHaveCount(1);
        await animationsDone(page);
        // On a phone the page has scrolled to clear the sheet, and the sticky top bar can half cover ANOTHER (i) that sits at the top of the
        // screen: axe then calls it too small. That is the scroll position, not the (i) that is open, so only the open one is judged for it.
        const found = (await serious(page)).filter(
          (v) =>
            !(v.startsWith('target-size') && v.includes('data-hint=') && !v.includes(`"${term}"`)),
        );
        expect.soft(found, `${name}: ${term} open, ${mode}`).toEqual([]);
        await page.keyboard.press('Escape');
      }
    });
  }
});
