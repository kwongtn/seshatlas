// M8.6 Reflow and accessibility sweep of the Beginner-mode surfaces (ADR-0087): with the mode ON and the built-in guides (installed at
// boot, no fixture), every route that carries M8 UI at 320x640 and 390x844, in en and zh-CN, light and dark. Per route: the page does
// not scroll sideways (WCAG 1.4.10; the widest offender is named), one (i) and one Background are opened and stay inside the window,
// and axe (WCAG 2.2 AA tags: target-size, color-contrast, label-content-name-mismatch among them) is clean with them closed and open.
// Then 200% text on the Glossary and Settings > Packs > Guides (nothing clipped, nothing on top of anything), keyboard focus that
// stays clear of the sticky top bar and the tab bar (2.4.11), and the phone top bar's Pending link (2.5.3).
import type { Locator, Page, TestInfo } from '@playwright/test';
import { type Diary, expect, test } from '../fixtures.js';
import { horseshoeBody, RWS } from '../harness/data.js';
import { seedStatsReadings } from '../harness/m3.js';
import { callTool, register, reply } from '../harness/m4.js';
import { GRAND_TABLEAU, ichingBody, lenormandBody, playingBody, runesBody } from '../harness/m5.js';
import { person } from '../harness/m6.js';
import { answerCallback, authorize, mcpCall } from '../harness/m41.js';
import { open, reveal } from '../harness/m82.js';
import { type ChartTab, charts } from '../harness/m84.js';
import {
  axeLines,
  axeScan,
  finiteAnimationsDone,
  focusObscured,
  outside,
  outsideSides,
  overflowOffenders,
  zoomProblems,
} from '../harness/m86.js';

const enc = encodeURIComponent;
type Locale = 'en' | 'zh-CN';
type Group = 'library' | 'readings' | 'people';

interface Route {
  name: string;
  path: string;
  group: Group;
  /** Brings the screen into the state that shows the M8 UI (a card placed, a legend open). */
  act?: (page: Page) => Promise<void>;
}

interface Seeded {
  tarot: string;
  lenormand: string;
  iching: string;
  runes: string;
  playing: string;
  mira: string;
}

async function seed(diary: Diary): Promise<Seeded> {
  const make = async (body: Record<string, unknown>) =>
    (await diary.createReading(body)).reading.id;
  const s = {
    tarot: await make(horseshoeBody()),
    lenormand: await make(lenormandBody(9, 'grand-tableau-9x4', GRAND_TABLEAU, {}, 28)),
    iching: await make(ichingBody([7, 8, 9, 7, 7, 6])),
    runes: await make(runesBody()),
    playing: await make(playingBody()),
    mira: (await person(diary, 'Mira Chart')).id,
  };
  await seedStatsReadings(diary);
  return s;
}

const LEGEND = /What do these symbols mean\?|这些符号是什么意思？/;

/**
 * A person's page on a chart tab, with every legend of terms open (the 八字 tab has two pictures, each with one). m84's `openChart`
 * names the 紫微 "Picture and table" choice in English only; here it is chosen in both languages.
 */
const chartTab = (tab: ChartTab) => async (page: Page) => {
  const section = charts(page);
  await section
    .getByRole('tab', {
      name: { western: /Western natal|西方本命盘/, ziwei: /紫微/, bazi: /八字/ }[tab],
    })
    .click();
  if (tab === 'ziwei') {
    const picture = section.getByRole('radio', { name: /Picture and table|图和表格/ });
    if (await picture.count()) await picture.check();
  }
  await expect(section.locator('figure [data-mark]').first()).toBeAttached();
  const legends = section.locator('figure').getByRole('button', { name: LEGEND });
  for (const button of await legends.all()) {
    await button.click();
    await expect(page.locator(`#${await button.getAttribute('aria-controls')}`)).toBeVisible();
  }
};

const allRoutes = (s: Seeded): Route[] => [
  { name: 'settings', path: '/settings', group: 'library' },
  { name: 'settings packs', path: '/settings/packs', group: 'library' },
  { name: 'glossary', path: '/library/glossary', group: 'library' },
  { name: 'library', path: '/library', group: 'library' },
  { name: 'library methods', path: '/library?tab=methods', group: 'library' },
  { name: 'deck tarot', path: `/library/decks/${enc(RWS)}`, group: 'library' },
  { name: 'deck runes', path: `/library/decks/${enc('elder-futhark@1.0.0')}`, group: 'library' },
  {
    name: 'deck lenormand',
    path: `/library/decks/${enc('petit-lenormand-36@1.0.0')}`,
    group: 'library',
  },
  {
    name: 'deck playing cards',
    path: `/library/decks/${enc('playing-cards-52@1.0.0')}`,
    group: 'library',
  },
  {
    name: 'card',
    path: `/cards/${enc('tarot:major:18')}?deck=${enc(RWS)}`,
    group: 'library',
  },
  {
    name: 'spread horseshoe',
    path: `/library/spreads/${enc('horseshoe-7@1.0.0')}`,
    group: 'library',
  },
  {
    name: 'spread celtic cross',
    path: `/library/spreads/${enc('celtic-cross-10@1.0.0')}`,
    group: 'library',
  },
  {
    name: 'spread grand tableau',
    path: `/library/spreads/${enc('grand-tableau-9x4@1.0.0')}`,
    group: 'library',
  },
  { name: 'hexagram table', path: '/library/methods/iching', group: 'library' },

  { name: 'new reading', path: '/readings/new', group: 'readings' },
  {
    name: 'wizard with a card placed',
    path: '/readings/new',
    group: 'readings',
    // Place the card numbered 18 (a code works in every language) in the first position.
    act: async (page) => {
      const chooser = page.locator('input[role="combobox"]').first();
      await chooser.fill('18');
      await chooser.press('Enter');
      await expect(page.locator('[data-hint="app:orientation"]')).toBeAttached();
    },
  },
  {
    name: 'wizard I Ching',
    path: '/readings/new',
    group: 'readings',
    act: async (page) => {
      // The method select sits in the Deck step, which the wizard folds when the person's recent choices already fill it.
      const method = page.locator('select:has(option[value="iching"])');
      await reveal(method);
      await method.selectOption('iching');
      await page.locator('input[name^="line-"]').first().focus();
      await page.keyboard.type('789776'); // each key sets a line and moves up to the next
      await expect(page.locator('[data-hint="iching:changing-line"]')).toBeAttached();
    },
  },
  { name: 'edit tarot', path: `/readings/${s.tarot}/edit`, group: 'readings' },
  { name: 'reading tarot', path: `/readings/${s.tarot}`, group: 'readings' },
  { name: 'reading lenormand', path: `/readings/${s.lenormand}`, group: 'readings' },
  { name: 'reading iching', path: `/readings/${s.iching}`, group: 'readings' },
  { name: 'reading runes', path: `/readings/${s.runes}`, group: 'readings' },
  { name: 'reading playing cards', path: `/readings/${s.playing}`, group: 'readings' },
  { name: 'export', path: `/readings/${s.tarot}/export`, group: 'readings' },
  { name: 'paste', path: `/readings/${s.tarot}/paste`, group: 'readings' },

  { name: 'home', path: '/', group: 'people' },
  { name: 'timeline', path: '/timeline', group: 'people' },
  { name: 'statistics', path: '/stats', group: 'people' },
  { name: 'open loops', path: '/loops', group: 'people' },
  { name: 'person', path: `/entities/${s.mira}`, group: 'people' },
  { name: 'chart western', path: `/entities/${s.mira}`, group: 'people', act: chartTab('western') },
  { name: 'chart ziwei', path: `/entities/${s.mira}`, group: 'people', act: chartTab('ziwei') },
  { name: 'chart bazi', path: `/entities/${s.mira}`, group: 'people', act: chartTab('bazi') },
];

/** M86_ONLY=\"reading lenormand,card\": just those routes, to chase one finding. */
const routes = (s: Seeded): Route[] => {
  const only = process.env.M86_ONLY?.split(',');
  return allRoutes(s).filter((r) => !only || only.includes(r.name));
};

/** Two frames have been drawn (bounded), so the scroll that the key press caused has been laid out. */
const frames = (page: Page) =>
  page.evaluate(async () => {
    await Promise.race([
      new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      new Promise((done) => setTimeout(done, 500)),
    ]);
  });

/**
 * The pictures are decoded and two frames have been drawn: the layout has stopped moving (a busy machine loads images late).
 * Bounded: a picture that never loads, or a frame that a busy window never draws, must not hang the walk.
 */
const settle = (page: Page) =>
  page.evaluate(async () => {
    const limit = new Promise((done) => setTimeout(done, 1500));
    const settled = (async () => {
      await Promise.all([...document.images].map((i) => i.decode().catch(() => undefined)));
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    })();
    await Promise.race([settled, limit]);
  });

/** Opens a route and brings it into the state that shows the M8 UI. */
const visit = (page: Page, r: Route) =>
  open(page, r.act ? [r.name, r.path, r.act] : [r.name, r.path]);

/** Opens whatever closed step or disclosure holds the (i), the way a person would. */
async function revealAll(button: Locator) {
  await reveal(button);
  const closed = button.locator('xpath=ancestor::details[not(@open)][1]/summary');
  while (await closed.count()) await closed.first().click();
}

/**
 * One route: the document fits; one (i) opens inside the window; one Background opens inside the window; axe is clean closed and
 * with each open. Returns the problems, each starting with the route and the state.
 */
async function sweep(page: Page, r: Route, testInfo: TestInfo): Promise<string[]> {
  const found: string[] = [];
  const t0 = Date.now();
  const note = (state: string, lines: (string | null)[]) => {
    for (const line of lines) if (line) found.push(`${r.name}, ${state}: ${line}`);
  };
  // axe's target-size reads what is on screen at this scroll position, and cannot know that the page scrolls: a control that the
  // page's own sticky or fixed chrome (top bar, tab bar, save bar) or the open sheet covers is left out of THAT scan, and listed in
  // the test's annotations. The keyboard-focus test below judges that such controls scroll clear (2.4.11).
  const scan = async (state: string) => {
    const { lines, skipped } = await axeScan(page, true);
    note(state, lines);
    if (skipped.length)
      testInfo.annotations.push({
        type: 'under-chrome',
        description: `${r.name}, ${state}: ${skipped.join(', ')}`,
      });
  };
  // A draft kept on this device by the previous route would reopen the wizard on another step.
  await page.evaluate(() => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {
      // no page yet (the first route)
    }
  });
  await visit(page, r);
  await page.waitForLoadState('networkidle');
  await finiteAnimationsDone(page);

  // One report of a page that scrolls sideways is enough: the same lines would repeat in every state below.
  const sideways = await overflowOffenders(page);
  note('closed', sideways);
  const reflow = async () => (sideways.length ? [] : await overflowOffenders(page));
  await scan('closed');

  // An (i): the first one on the screen, and the last one (the one a phone scrolls the page for).
  const hints = page.locator('[data-hint]');
  const count = await hints.count();
  for (const which of count > 1
    ? (['first', 'last'] as const)
    : count
      ? (['first'] as const)
      : []) {
    const button = which === 'first' ? hints.first() : hints.last();
    await revealAll(button);
    await button.scrollIntoViewIfNeeded();
    await button.click();
    const id = (await button.getAttribute('aria-controls')) as string;
    await expect(page.locator(`#${id}[data-placed]`)).toBeVisible();
    await finiteAnimationsDone(page);
    note(`(i) ${which} open`, [await outside(page, `#${id}`), ...(await reflow())]);
    if (which === 'first') {
      // "More": the longer text inside the same sheet (it scrolls inside itself and is reachable by keyboard).
      const more = page.locator(`#${id} button[aria-controls$="-body"]`);
      if (await more.count()) {
        await more.click();
        await expect(page.locator(`#${id}-body`)).toBeVisible();
        await finiteAnimationsDone(page);
        note('(i) with More open', [await outside(page, `#${id}`), ...(await reflow())]);
        await scan('(i) with More open');
        await more.click(); // back to the short text
      }
      await scan('(i) open');
    }
    await page.keyboard.press('Escape');
    await expect(page.locator(`#${id}`)).toBeHidden();
  }

  // The Background of a deck, card, spread or method, where the route has one.
  const bg = page.locator('[data-background] summary');
  if (await bg.count()) {
    await bg.first().scrollIntoViewIfNeeded();
    await bg.first().click();
    await expect(page.locator('[data-background] details[open]').first()).toBeVisible();
    await finiteAnimationsDone(page);
    note('Background open', [
      await outsideSides(page, '[data-background] details'),
      ...(await reflow()),
    ]);
    await scan('Background open');
  }
  // M86_TRACE=1: where the time goes, route by route.
  if (process.env.M86_TRACE)
    console.log(`${r.name}: ${Date.now() - t0} ms, ${found.length} findings`);
  return found;
}

for (const locale of ['en', 'zh-CN'] as const satisfies readonly Locale[]) {
  for (const [width, height] of [
    [320, 640],
    [390, 844],
  ] as const) {
    for (const group of ['library', 'readings', 'people'] as const) {
      test(`${group} at ${width}px in ${locale}: no sideways scroll, (i) and Background inside the window, axe clean`, async ({
        page,
        diary,
      }, testInfo) => {
        test.setTimeout(360_000);
        await diary.updateSettings({ beginner_mode: true, ui_locale: locale });
        const s = await seed(diary);
        await page.setViewportSize({ width, height });
        const problems: string[] = [];
        for (const r of routes(s).filter((x) => x.group === group))
          problems.push(...(await sweep(page, r, testInfo)));
        expect(problems).toEqual([]);
      });
    }
  }
}

// Dark, at the narrowest width: the colours of the (i), the badges and the legend (axe color-contrast).
for (const group of ['library', 'readings', 'people'] as const) {
  test(`${group} at 320px in dark: axe clean`, async ({ page, diary }, testInfo) => {
    test.setTimeout(360_000);
    await diary.updateSettings({ beginner_mode: true });
    const s = await seed(diary);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.emulateMedia({ colorScheme: 'dark' });
    const problems: string[] = [];
    for (const r of routes(s).filter((x) => x.group === group))
      problems.push(...(await sweep(page, r, testInfo)));
    expect(problems).toEqual([]);
  });
}

// 200% text. The root font size doubles (CSSOM, which the page's CSP allows); the layout has to take it.
for (const locale of ['en', 'zh-CN'] as const) {
  test(`200% text in ${locale}: nothing clipped or on top of anything on the Glossary and Settings > Packs > Guides`, async ({
    page,
    diary,
  }) => {
    test.setTimeout(180_000);
    await diary.updateSettings({ beginner_mode: true, ui_locale: locale });
    const problems: string[] = [];
    for (const [width, height] of [
      [390, 844],
      [1280, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      for (const [name, path] of [
        ['glossary', '/library/glossary'],
        ['settings packs', '/settings/packs'],
      ] as const) {
        await open(page, [name, path]);
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => {
          document.documentElement.style.fontSize = '200%';
        });
        await expect(page.locator('main')).toBeVisible();
        for (const line of await overflowOffenders(page))
          problems.push(`${name} at ${width}px: ${line}`);
        for (const line of await zoomProblems(page))
          problems.push(`${name} at ${width}px: ${line}`);
      }
    }
    expect(problems).toEqual([]);
  });
}

// Keyboard focus is never hidden under the sticky top bar, the tab bar or the wizard's save bar (2.4.11), going down the page and
// back up it: the pages that are long, and the wizard, whose save bar is sticky.
for (const locale of ['en', 'zh-CN'] as const) {
  for (const [width, height] of [
    [320, 640],
    [390, 844],
  ] as const) {
    test(`focus stays clear of the bars at ${width}px in ${locale}`, async ({ page, diary }) => {
      test.setTimeout(300_000);
      await diary.updateSettings({ beginner_mode: true, ui_locale: locale });
      const s = await seed(diary);
      await page.setViewportSize({ width, height });
      const hidden: string[] = [];
      const wanted = [
        'settings',
        'glossary',
        'deck tarot',
        'reading tarot',
        'spread horseshoe',
        'export',
        'new reading',
        'person',
      ];
      for (const r of routes(s).filter((x) => wanted.includes(x.name))) {
        await visit(page, r);
        await page.waitForLoadState('networkidle');
        await settle(page);
        for (const key of ['Tab', 'Shift+Tab']) {
          if (key === 'Shift+Tab')
            await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          for (let i = 0; i < 45; i++) {
            await page.keyboard.press(key);
            await frames(page);
            const line = await focusObscured(page);
            if (line) hidden.push(`${r.name}, ${key} ${i + 1}: ${line}`);
          }
        }
      }
      expect(hidden).toEqual([]);
    });
  }
}

// The phone top bar's Pending link (2.5.3 label in name): its name has to contain what it shows. Something has to be pending, so an
// app connects, proposes text and is refused once (as in m82-app-help-mcp.spec.ts).
test.describe('the Pending link on a phone', () => {
  test.use({ oauth: true });

  for (const locale of ['en', 'zh-CN'] as const) {
    test(`says its count in its name, axe clean (${locale})`, async ({ page, diary, server }) => {
      test.setTimeout(180_000);
      await answerCallback(page);
      const { reading } = await diary.createReading(horseshoeBody());
      const clientId = await register(server.url, 'Probe App');
      const tokens = await authorize(page, server.url, clientId, {
        scope: 'readings:read interpretations:write',
        decide: async (p) => {
          await p.getByRole('checkbox', { name: 'Propose interpretations' }).check();
          await p.getByRole('button', { name: 'Approve' }).click();
          await p
            .getByRole('dialog', { name: /powerful access/ })
            .getByRole('button', { name: 'Yes, give it this' })
            .click();
        },
      });
      const proposed = await callTool(server.url, tokens.access_token, 'add_interpretation', {
        reading_id: reading.id,
        body_markdown: reply('Patience.', 'Something to check.'),
        author: { provider: 'anthropic', model: 'claude-e2e-1', name: 'Claude E2E' },
      });
      expect(proposed.isError, proposed.text).toBe(false);
      await diary.updateSettings({ beginner_mode: true, ui_locale: locale });

      const problems: string[] = [];
      // 1 waiting; then also an app asking for more access (a refused call); then the second app waiting at consent is not needed.
      for (const stage of ['one waiting', 'one waiting and one asking'] as const) {
        if (stage !== 'one waiting')
          expect((await mcpCall(server.url, tokens.access_token, 'get_statistics')).status).toBe(
            403,
          );
        for (const width of [320, 390]) {
          await page.setViewportSize({ width, height: 800 });
          for (const path of ['/', '/pending', '/settings/apps']) {
            await open(page, [path, path]);
            const link = page.locator('.pending-link');
            await expect(link).toBeVisible();
            // What the link shows is its counts: they have to be in its name (WCAG 2.5.3).
            const shown = await link.evaluate((el) =>
              [...(el.parentElement?.querySelectorAll('.count') ?? [])].map((c) =>
                (c.textContent ?? '').trim(),
              ),
            );
            const name = (await link.getAttribute('aria-label')) ?? '';
            for (const n of shown)
              if (!name.includes(n))
                problems.push(`${stage}, ${width}px ${path}: name "${name}" lacks "${n}"`);
            for (const line of await axeLines(page))
              problems.push(`${stage}, ${width}px ${path}: ${line}`);
          }
        }
      }
      expect(problems).toEqual([]);
    });
  }
});
