// M8.5 L8b, the accessibility sweep of the learners' section (ADR-0100; plan 7, 11 row L8, 12), in a real browser against the real server.
// Part 1, the matrix: every state of the section (the shell, each lab at rest, held, after a stop with the ghost, polar, date only, a refused
// request, each layer of each stack, a sub-layer with the extension note, a live scene after ticks, and the Western readout as the second tab
// on a phone) under axe with the WCAG 2.2 AA tags in eleven modes: three languages, light and dark, forced colours, 320 and 390 px, 200% text.
// Part 2, what axe cannot judge: heading order and one h1, landmarks, the skip link past the shell, focus never under the sticky bar (2.4.11),
// target sizes (2.5.8), a typed or stepped twin for every drag (2.5.7), text spacing (1.4.12), the (i) toggletips (1.4.13), names, roles and values
// of the sliders, tabs, layer bars, live region and timer, and Chinese text marked as Chinese in an English page (3.1.2).
// Part 3, the states that need a person, Beginner mode, or no server: the person flow (picker open, a person loaded), the (i) open, offline.
import type { Page } from '@playwright/test';
import { type Diary, expect, test } from '../fixtures.js';
import { person } from '../harness/m6.js';
import { startClock } from '../harness/m85-clock.js';
import {
  AT,
  applyMode,
  h1,
  LABS,
  type LabId,
  MODES,
  type Mode,
  openLab,
  sweep,
  typeInto,
  westernSettled,
  zoomIn,
} from '../harness/m85-learn.js';
import { axeScan, focusObscured, overflowOffenders, zoomProblems } from '../harness/m86.js';
import { animationsDone } from '../harness/ui.js';

test.beforeEach(({ page }, info) => startClock(page, info));

const layer = (page: Page, name: RegExp | string) => page.getByRole('radio', { name });
// below 64rem the app has its tab bar and sticky top bar, and a page must reflow (1.4.10); below 40rem the Western readout is the second tab
const narrowOf = (mode: Mode) => mode.width < 1024;
const hasTabs = (mode: Mode) => mode.width < 640;

/** One mode, one lab: opens the page the way the mode wants and scans every state it is given; the whole list of problems is the assertion. */
async function walk(
  page: Page,
  diary: Diary,
  mode: Mode,
  states: (scan: (label: string) => Promise<void>) => Promise<void>,
) {
  test.setTimeout(180_000);
  await applyMode(page, diary, mode);
  const found: string[] = [];
  const scan = async (label: string) => {
    if (mode.zoom) await zoomIn(page);
    found.push(...(await sweep(page, label, { narrow: narrowOf(mode), zoom: !!mode.zoom })));
  };
  await states(scan);
  expect(found, `${mode.name}`).toEqual([]);
}

// ---- Part 1, the matrix ------------------------------------------------------------------------------------------------------------------

for (const mode of MODES)
  test.describe(`every state: ${mode.name}`, () => {
    test('the index', async ({ page, diary }) => {
      await walk(page, diary, mode, async (scan) => {
        await openLab(page, 'index');
        await scan('index');
      });
    });

    test('the Western lab', async ({ page, diary }) => {
      await walk(page, diary, mode, async (scan) => {
        const west = (hash: string) => openLab(page, 'western', `#s=1&lab=western&at=${AT}${hash}`);
        await west('');
        await westernSettled(page);
        await scan('at rest, ghost on');
        if (hasTabs(mode)) {
          // on a phone the readout is the second tab: scan it too, and the chart again after the way back
          await page.getByRole('tab').nth(1).click();
          await expect(page.getByTestId('readout')).toBeVisible();
          await scan('the readout tab');
          await page.getByRole('tab').nth(0).click();
        }
        // a stop: the ghost stays, the Moved column and the changed cells show
        await typeInto(page.locator('input[type=time]').first(), '11:00');
        await westernSettled(page);
        await scan('after a stop, ghost, moved column, changed cells');
        // a control held: the bare picture, the readout busy
        await page.getByRole('slider').nth(1).focus();
        await page.keyboard.down('ArrowRight');
        await expect(page.locator('.bare')).toBeVisible();
        await scan('a control held');
        await page.keyboard.up('ArrowRight');
        await westernSettled(page);
        await west('&c.lat=67');
        await westernSettled(page);
        await expect(page.locator('.notes li').first()).toBeVisible();
        await scan('polar: the house system falls back');
        await west('&c.known=0');
        await westernSettled(page);
        await scan('only the date known');
        await west('&c.ghost=0');
        await westernSettled(page);
        await scan('ghost off');
        await west('&c.off=32');
        await westernSettled(page);
        await scan('what-if UTC offset');
        // a request the server refuses with a typed error (a date outside the computed years): said in words, with a way to try again
        await west('');
        await westernSettled(page);
        await page.route('**/api/learn/sky-window', (r) =>
          r.fulfill({
            status: 400,
            headers: { 'content-type': 'application/problem+json' },
            body: JSON.stringify({
              type: 'about:blank',
              title: 'Out of range',
              status: 400,
              code: 'DATE_OUT_OF_RANGE',
            }),
          }),
        );
        await page.getByRole('slider').nth(1).focus();
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('.notes [role=status]').first()).toBeVisible();
        await scan('the refusal: date out of range');
        await page.unroute('**/api/learn/sky-window');
      });
    });

    test('the Western lab, live and ticking', async ({ page, diary }) => {
      await walk(page, diary, mode, async (scan) => {
        await openLab(page, 'western');
        await scan('live, at rest');
        await page.clock.runFor(3 * 60_000);
        await expect(page.getByRole('timer')).toBeVisible();
        await scan('live, after three ticks');
      });
    });

    test('the 紫微 stack', async ({ page, diary }) => {
      await walk(page, diary, mode, async (scan) => {
        await openLab(page, 'ziwei');
        await scan('live, at rest');
        for (const name of ['大限', '小限', '流年', '流月', '流日', '流[时時]']) {
          await layer(page, new RegExp(`^${name}`)).click();
          await expect(layer(page, new RegExp(`^${name}`))).toHaveAttribute('aria-checked', 'true');
          await scan(`layer ${name}`);
        }
        // the finer layers: the toggle on, a sub-layer with the note that it is not in common use
        await page.getByRole('switch').filter({ hasText: /流分/ }).click();
        for (const name of ['流分', '流秒']) {
          await layer(page, new RegExp(`^${name}`)).click();
          await expect(layer(page, new RegExp(`^${name}`))).toHaveAttribute('aria-checked', 'true');
          await scan(`sub-layer ${name} with the extension note`);
        }
        await openLab(page, 'ziwei');
        await layer(page, /^流[时時]/).click();
        await page.clock.runFor(50 * 60_000); // across the 21:00 edge of a 时辰
        await scan('live 流时, after a 时辰 edge');
        // no birth double-hour: said in words, nothing guessed
        await page.locator('fieldset.birth select').first().selectOption('');
        await expect(page.getByTestId('blocked')).toBeVisible();
        await scan('no 时辰, the message');
      });
    });

    test('the 八字 stack', async ({ page, diary }) => {
      await walk(page, diary, mode, async (scan) => {
        await openLab(page, 'bazi');
        await scan('live, at rest');
        for (const name of ['大[运運]', '小[运運]', '流年', '流月', '流日', '流[时時]']) {
          await layer(page, new RegExp(`^${name}`)).click();
          await expect(layer(page, new RegExp(`^${name}`))).toHaveAttribute('aria-checked', 'true');
          await scan(`layer ${name}`);
        }
        await page.clock.runFor(50 * 60_000);
        await scan('live 流时, after a 时辰 edge');
        await page.locator('fieldset.birth input[type=time]').fill('');
        await page.locator('fieldset.birth input[type=time]').blur();
        await expect(page.getByTestId('no-hour')).toBeVisible();
        await scan('no birth time: three pillars');
        await page.locator('fieldset.birth select').first().selectOption('');
        await expect(page.getByTestId('blocked')).toBeVisible();
        await scan('no gender, the message');
      });
    });
  });

// ---- Part 2, what axe cannot judge --------------------------------------------------------------------------------------------------------

const ALL: LabId[] = ['index', 'western', 'ziwei', 'bazi'];
const west = `#s=1&lab=western&at=${AT}`;
const hashOf = (lab: LabId) => (lab === 'western' ? west : '');

test.describe('headings, landmarks and the way past the shell', () => {
  for (const lab of ALL)
    test(`${lab}: one h1, no skipped level, named landmarks, one main`, async ({ page, diary }) => {
      void diary;
      await openLab(page, lab, hashOf(lab));
      const shape = await page.evaluate(() => {
        const levels = [
          ...document.querySelectorAll('main h1, main h2, main h3, main h4, main h5, main h6'),
        ]
          .filter(
            (h) =>
              (h as HTMLElement).offsetParent !== null || getComputedStyle(h).position === 'fixed',
          )
          .map((h) => Number(h.tagName.slice(1)));
        const landmarks = [
          ...document.querySelectorAll(
            'main :is(section, nav, aside, [role=region], [role=navigation])',
          ),
        ]
          .filter(
            (el) =>
              el.matches('nav, [role=navigation], [role=region]') ||
              el.hasAttribute('aria-label') ||
              el.hasAttribute('aria-labelledby'),
          )
          .map((el) => ({
            role: el.getAttribute('role') ?? el.tagName.toLowerCase(),
            named: !!(el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')),
          }));
        return {
          levels,
          mains: document.querySelectorAll('main, [role=main]').length,
          h1s: document.querySelectorAll('h1').length,
          landmarks,
        };
      });
      expect(shape.h1s, 'one h1 in the page').toBe(1);
      expect(shape.levels[0], 'the first heading is the h1').toBe(1);
      for (let i = 1; i < shape.levels.length; i++)
        expect(
          (shape.levels[i] as number) - (shape.levels[i - 1] as number),
          `heading ${i} (levels ${shape.levels.join(',')})`,
        ).toBeLessThanOrEqual(1);
      expect(shape.mains, 'one main').toBe(1);
      expect(
        shape.landmarks.filter((l) => !l.named),
        'every region and navigation in the page has a name',
      ).toEqual([]);
      // the shell is three named landmarks above the h1: the section, the labs, whose chart is shown
      const names = await page.evaluate(() =>
        [...document.querySelectorAll('main > div.top > *')].map(
          (el) => el.getAttribute('aria-label') ?? el.tagName.toLowerCase(),
        ),
      );
      expect(names.length).toBeGreaterThanOrEqual(3);
    });

  for (const lab of ALL)
    test(`${lab}: the first Tab stop is a link past the shell, and it puts the focus on the h1`, async ({
      page,
      diary,
    }) => {
      void diary;
      await openLab(page, lab, hashOf(lab));
      // start from the top of the main area: the app's own skip link, then the shell's
      await page.locator('main').evaluate((m) => (m as HTMLElement).focus());
      await page.keyboard.press('Tab');
      const skip = page.locator('main a.skip');
      await expect(skip).toBeFocused();
      await expect(skip).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(h1(page)).toBeFocused();
      // and the next Tab goes into the page, past everything the shell holds
      await page.keyboard.press('Tab');
      const inShell = await page.evaluate(() => !!document.activeElement?.closest('div.top'));
      expect(inShell).toBe(false);
    });
});

// The picture's marks are role=button groups whose invisible hit areas overlap where two bodies are close (M7.1b): one mark's hit rectangle
// over another is not chrome covering the focus (the focus ring is drawn by the mark), so only that case is left out here.
const MARK_OVERLAP = /^g ".*by rect\.hit$/;

test.describe('focus is never hidden under the sticky bar (2.4.11)', () => {
  for (const width of [320, 390])
    for (const lab of ALL)
      test(`${lab}, ${width} px, forwards and backwards`, async ({ page, diary }) => {
        test.setTimeout(150_000);
        void diary;
        await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
        await openLab(page, lab, hashOf(lab));
        const hidden: string[] = [];
        await page.locator('main').evaluate((m) => (m as HTMLElement).focus());
        for (let i = 0; i < 70; i++) {
          await page.keyboard.press('Tab');
          const line = await focusObscured(page);
          if (line && !MARK_OVERLAP.test(line)) hidden.push(`Tab ${i + 1}: ${line}`);
        }
        for (let i = 0; i < 70; i++) {
          await page.keyboard.press('Shift+Tab');
          const line = await focusObscured(page);
          if (line && !MARK_OVERLAP.test(line)) hidden.push(`Shift+Tab ${i + 1}: ${line}`);
        }
        expect(hidden).toEqual([]);
      });
});

test.describe('forced colours: text on a filled accent is judged by the colour it is painted with', () => {
  for (const theme of ['light', 'dark'] as const)
    test(`the pressed 1x zoom button of every figure and the New reading link: ${theme}`, async ({
      page,
      diary,
    }) => {
      void diary;
      await page.emulateMedia({ forcedColors: 'active', colorScheme: theme });
      await openLab(page, 'western', west);
      // Chromium paints the system colour but reports the author's -webkit-text-fill-color to axe: the token is a system colour in forced colours
      const filled = page.locator('.btn.primary .label, a.new');
      expect(
        await filled.count(),
        'a primary button and the New reading link are on the page',
      ).toBeGreaterThanOrEqual(2);
      for (const el of await filled.all()) {
        const [fill, color] = await el.evaluate((n) => {
          const s = getComputedStyle(n);
          return [s.webkitTextFillColor, s.color];
        });
        expect(fill).toBe(color);
      }
      const contrast = (await axeScan(page)).lines.filter((l) => l.startsWith('color-contrast'));
      expect(contrast).toEqual([]);
    });
});

test.describe('reflow while cells are marked as changed (1.4.10)', () => {
  // The hidden "(changed)" of a marked cell is absolutely positioned: with the table wider than the window it lay outside the scrolling table and
  // made the page scroll sideways. Under reduced motion the marks stay until the next stop, so the state can be held and measured.
  for (const width of [640, 390, 320])
    test(`${width} px: marked cells in the readout do not widen the page`, async ({
      page,
      diary,
    }) => {
      void diary;
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 800 });
      await openLab(page, 'western', west);
      await typeInto(page.locator('input[type=time]').first(), '11:00');
      await westernSettled(page);
      if (width < 640) await page.getByRole('tab').nth(1).click();
      const marked = page.locator('[data-testid=readout] td.cell.changed');
      await expect(marked.first()).toBeVisible();
      expect(await marked.count(), 'several cells are marked').toBeGreaterThan(3);
      expect(await overflowOffenders(page)).toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });
});

test.describe('target sizes (2.5.8): 24 px for every control, 44 px for the controls of the kit', () => {
  for (const width of [390, 1280])
    for (const lab of ALL)
      test(`${lab}, ${width} px`, async ({ page, diary }) => {
        void diary;
        await page.setViewportSize({ width, height: 900 });
        await openLab(page, lab, hashOf(lab));
        const small = await page.evaluate(() => {
          const under24: string[] = [];
          const under44: string[] = [];
          const targets = document.querySelectorAll<HTMLElement>(
            'main button, main [role=radio], main [role=tab], main input:not([type=hidden]), main select, main textarea, main summary, main a[href]',
          );
          for (const el of targets) {
            // a switch is a label around a hidden input: the label is the target
            const box = el.matches('input[type=checkbox], input[type=radio]')
              ? (el.closest('label') ?? el)
              : el;
            const r = box.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            const style = getComputedStyle(box);
            if (style.visibility === 'hidden' || (style.position === 'absolute' && r.width <= 1))
              continue;
            const name = `${box.tagName.toLowerCase()}.${box.className} "${(el.getAttribute('aria-label') ?? box.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 28)}" ${Math.round(r.width)}x${Math.round(r.height)}`;
            // an inline link in a sentence is exempt (2.5.8); the figure's marks and zoom have their own review (M7)
            const inline = el.matches('a[href]') && !!el.closest('p, li, .head, .lead');
            if (inline) continue;
            if (r.width < 24 - 0.5 || r.height < 24 - 0.5) under24.push(name);
            const kit = !el.closest('figure, .hint, .skip, .skip-link, table, .head');
            if (kit && (r.height < 43.5 || (el.tagName === 'BUTTON' && r.width < 43.5)))
              under44.push(name);
          }
          return { under24, under44 };
        });
        expect(small.under24, 'under 24 px').toEqual([]);
        expect(small.under44, 'the kit under 44 px').toEqual([]);
      });
});

test.describe('a typed or stepped alternative for every drag (2.5.7)', () => {
  for (const lab of ['western', 'ziwei', 'bazi'] as const)
    test(`${lab}: each slider has a typed twin and minus and plus buttons, and nothing needs a drag`, async ({
      page,
      diary,
    }) => {
      void diary;
      await openLab(page, lab, hashOf(lab));
      const report = await page.evaluate(() => {
        const out: string[] = [];
        const ranges = document.querySelectorAll<HTMLInputElement>('main input[type=range]');
        for (const range of ranges) {
          const axis = range.closest('.axis');
          const name = range.getAttribute('aria-label') ?? '(no name)';
          if (!axis) {
            out.push(`${name}: not in an axis`);
            continue;
          }
          const twin = axis.querySelector('input:not([type=range])');
          if (!twin) out.push(`${name}: no typed twin`);
          const steps = [...axis.querySelectorAll('button')].filter((b) =>
            b.getAttribute('aria-label'),
          );
          if (steps.length < 2) out.push(`${name}: fewer than two step buttons`);
        }
        for (const el of document.querySelectorAll('main [draggable=true]'))
          out.push(`draggable: ${el.tagName}`);
        return { out, count: ranges.length };
      });
      expect(report.count, 'the lab has sliders').toBeGreaterThan(0);
      expect(report.out).toEqual([]);
      // and the stepped alternative works with a plain click: the plus button moves the slider
      const axis = page.locator('main .axis:has(input[type=range]:not([disabled]))').first();
      const range = axis.locator('input[type=range]');
      const before = await range.inputValue();
      await axis.locator('button').nth(1).click();
      await expect.poll(() => range.inputValue()).not.toBe(before);
    });
});

test.describe('text spacing (1.4.12)', () => {
  for (const [locale, width] of [
    ['en', 390],
    ['en', 1280],
    ['zh-CN', 390],
  ] as const)
    for (const lab of ['western', 'ziwei', 'bazi'] as const)
      test(`${lab}, ${locale}, ${width} px: nothing is cut off or covered, nothing scrolls sideways`, async ({
        page,
        diary,
      }) => {
        if (locale !== 'en') await diary.updateSettings({ ui_locale: locale });
        await page.setViewportSize({ width, height: 900 });
        await openLab(page, lab, hashOf(lab));
        await page.evaluate(() => {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(
            '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important } p { margin-bottom: 2em !important }',
          );
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
        });
        expect(await overflowOffenders(page), 'no sideways scrolling').toEqual([]);
        const problems = (await zoomProblems(page)).filter(
          (p) => !/^g[.#" ]/.test(p) && !p.startsWith('a.skip'),
        );
        expect(problems.slice(0, 6)).toEqual([]);
        expect((await axeScan(page)).lines).toEqual([]);
      });
});

test.describe('names, roles and values', () => {
  test('the sliders: a name with the unit, a value in words, a typed twin', async ({
    page,
    diary,
  }) => {
    void diary;
    for (const lab of ['western', 'ziwei', 'bazi'] as const) {
      await openLab(page, lab, hashOf(lab));
      const sliders = await page.getByRole('slider').evaluateAll((all) =>
        all.map((el) => ({
          name: el.getAttribute('aria-label') ?? '',
          text: el.getAttribute('aria-valuetext') ?? '',
          min: (el as HTMLInputElement).min,
          max: (el as HTMLInputElement).max,
          native: el.tagName === 'INPUT' && el.getAttribute('type') === 'range',
        })),
      );
      expect(sliders.length, `${lab}: sliders`).toBeGreaterThan(1);
      for (const s of sliders) {
        expect(s.native, `${lab} ${s.name}: a native range`).toBe(true);
        expect(s.name.length, `${lab}: a name`).toBeGreaterThan(3);
        expect(s.text.length, `${lab} ${s.name}: a value in words`).toBeGreaterThan(0);
        expect(s.min, `${lab} ${s.name}: a minimum`).not.toBe('');
        expect(s.max, `${lab} ${s.name}: a maximum`).not.toBe('');
      }
    }
  });

  test('the phone tabs of the Western lab: tablist, two tabs, one tab stop, the panels point back, the keys move and choose', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.setViewportSize({ width: 390, height: 844 });
    await openLab(page, 'western', west);
    const list = page.getByRole('tablist');
    await expect(list).toHaveAccessibleName(/.+/);
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(2);
    await expect(page.locator('[role=tab][tabindex="0"]')).toHaveCount(1);
    await expect(page.locator('[role=tab][aria-selected="true"]')).toHaveCount(1);
    for (const tab of await tabs.all()) {
      const panelId = await tab.getAttribute('aria-controls');
      const panel = page.locator(`#${panelId}`);
      await expect(panel).toHaveAttribute('role', 'tabpanel');
      await expect(panel).toHaveAttribute(
        'aria-labelledby',
        (await tab.getAttribute('id')) as string,
      );
    }
    // the chosen panel is shown and the other is hidden (but in the page: the figure's description points into it)
    await expect(page.getByRole('table', { name: /./ }).first()).toBeHidden();
    await expect(page.getByTestId('readout')).toBeAttached();
    await tabs.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('readout')).toBeVisible();
    await page.keyboard.press('ArrowRight'); // wraps
    await expect(tabs.nth(0)).toBeFocused();
    await page.keyboard.press('End');
    await expect(tabs.nth(1)).toBeFocused();
    await page.keyboard.press('Home');
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
    // the skip link opens the readout tab and lands on the tables
    await page.getByRole('link', { name: /^Skip to the table/ }).focus();
    await page.keyboard.press('Enter');
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('readout')).toBeFocused();
    // the figure still describes itself by the tables (the description reaches into the hidden panel)
    // a wide window has no tabs and no tab roles at all
    await page.setViewportSize({ width: 1000, height: 844 });
    await expect(page.getByRole('tab')).toHaveCount(0);
    await expect(page.getByRole('tabpanel')).toHaveCount(0);
    await expect(page.getByTestId('readout')).toBeVisible();
  });

  for (const lab of ['ziwei', 'bazi'] as const)
    test(`${lab}: the layer bar is one radio group with a name, one tab stop and the chosen layer checked`, async ({
      page,
      diary,
    }) => {
      void diary;
      await openLab(page, lab);
      const bar = page.getByRole('radiogroup').first();
      await expect(bar).toHaveAccessibleName(/.+/);
      const radios = bar.getByRole('radio');
      expect(await radios.count()).toBeGreaterThanOrEqual(5);
      await expect(bar.locator('[role=radio][tabindex="0"]')).toHaveCount(1);
      await expect(bar.locator('[role=radio][aria-checked="true"]')).toHaveCount(1);
      for (const r of await radios.all()) await expect(r).toHaveAccessibleName(/.+/);
      // Right chooses the next layer and moves the focus with it
      const checked = bar.locator('[role=radio][aria-checked="true"]');
      const before = await checked.getAttribute('data-layer');
      await checked.focus();
      await page.keyboard.press('ArrowRight');
      const after = await bar
        .locator('[role=radio][aria-checked="true"]')
        .getAttribute('data-layer');
      expect(after).not.toBe(before);
      await expect(bar.locator('[role=radio][aria-checked="true"]')).toBeFocused();
    });

  test('the live region and the timer: one polite atomic region per lab, the timer is silent and named', async ({
    page,
    diary,
  }) => {
    void diary;
    for (const lab of ['western', 'ziwei', 'bazi'] as const) {
      await openLab(page, lab, hashOf(lab));
      const regions = await page.evaluate(() => ({
        announcer: document.querySelectorAll(
          'main .visually-hidden[role=status][aria-live=polite][aria-atomic=true]',
        ).length,
        assertive: document.querySelectorAll('main [aria-live=assertive], main [role=alert]')
          .length,
        timer: [...document.querySelectorAll('main [role=timer]')].map((t) => ({
          live: t.getAttribute('aria-live'),
          name: t.getAttribute('aria-label') ?? '',
        })),
      }));
      expect(regions.announcer, `${lab}: one announcer`).toBe(1);
      expect(regions.assertive, `${lab}: nothing assertive`).toBe(0);
      expect(regions.timer.length, `${lab}: one timer`).toBe(1);
      expect(regions.timer[0]?.live, `${lab}: the timer is silent`).toBe('off');
      expect(regions.timer[0]?.name.length, `${lab}: the timer has a name`).toBeGreaterThan(0);
    }
  });
});

test.describe('hover and focus content can be dismissed, hovered and persists (1.4.13)', () => {
  test('the (i) is a toggletip: hover and focus open nothing, a press opens, the pointer may rest on it, Esc closes and the focus stays', async ({
    page,
    diary,
  }) => {
    await diary.updateSettings({ beginner_mode: true });
    await openLab(page, 'western', west);
    const hint = page.locator('button[data-hint]').first();
    await expect(hint).toBeVisible();
    const pop = page.locator(`#${await hint.getAttribute('aria-controls')}`);
    const isOpen = () => pop.evaluate((el) => el.matches(':popover-open'));
    await hint.hover();
    await page.waitForTimeout(400);
    expect(await isOpen(), 'hover alone opens nothing').toBe(false);
    await hint.focus();
    await page.waitForTimeout(400);
    expect(await isOpen(), 'focus alone opens nothing').toBe(false);
    await hint.click();
    await expect(pop).toBeVisible();
    // the pointer can go onto the content and away from the button and the content stays (dismissed only by the person)
    const box = (await pop.boundingBox()) as {
      x: number;
      y: number;
      width: number;
      height: number;
    };
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(500);
    expect(await isOpen(), 'the pointer on the content keeps it').toBe(true);
    await page.mouse.move(2, 2);
    await page.waitForTimeout(500);
    expect(await isOpen(), 'the pointer away keeps it').toBe(true);
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    await expect(hint).toBeFocused();
  });

  test('the chart tooltip on a mark goes with Esc and does not wait for the pointer to leave', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, 'western', west);
    const mark = page.locator('figure [role=button][data-mark], figure g[role=button]').first();
    await mark.focus();
    const tip = page.locator('figure .tip');
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
  });
});

test.describe('Chinese text is marked as Chinese in an English page (3.1.2)', () => {
  for (const lab of ALL)
    test(`${lab}`, async ({ page, diary }) => {
      void diary;
      await openLab(page, lab, hashOf(lab));
      const unmarked = await page.evaluate(() => {
        const out = new Set<string>();
        const walker = document.createTreeWalker(
          document.querySelector('main') as Node,
          NodeFilter.SHOW_TEXT,
        );
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const text = n.textContent ?? '';
          // a term (紫微, 八字, 流日) is a technical term or a name and is exempt (3.1.2); a passage of six Han characters or more is not
          if (!/[㐀-鿿]{6,}/.test(text)) continue;
          const el = n.parentElement;
          if (!el || el.closest('svg, [aria-hidden=true]')) continue;
          const holder = el.closest('[lang]');
          if (!holder?.getAttribute('lang')?.toLowerCase().startsWith('zh'))
            out.add(`${el.tagName.toLowerCase()}: ${text.trim().slice(0, 40)}`);
        }
        return [...out];
      });
      expect(unmarked).toEqual([]);
    });
});

// ---- Part 3, the states that need a person, Beginner mode or no server ---------------------------------------------------------------------

const named = (name: string) => MODES.find((m) => m.name === name) as Mode;
const PERSON_MODES = [named('en light 1280'), named('zh-CN dark 390'), named('zh-TW light 390')];

for (const mode of PERSON_MODES)
  test(`the person flow: the picker open, a person loaded in each lab, hidden name: ${mode.name}`, async ({
    page,
    diary,
  }) => {
    await person(diary, 'Mira Chart');
    await walk(page, diary, mode, async (scan) => {
      await openLab(page, 'index');
      await page.locator('section.person .actions button').first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await scan('the picker open');
      await page.getByRole('dialog').getByRole('combobox').fill('Mira');
      await expect(page.getByRole('dialog').getByRole('option').first()).toBeVisible();
      await scan('the picker with a match');
      // choosing the match loads the person and closes the dialog
      await page.getByRole('dialog').getByRole('option').first().click();
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(page.locator('section.person .status.loaded')).toBeVisible();
      await scan('index, a person loaded');
      for (const lab of ['western', 'ziwei', 'bazi'] as const) {
        await page.locator(`nav a[href="${LABS[lab].path}"]`).first().click();
        await LABS[lab].ready(page);
        await page.waitForLoadState('networkidle');
        await scan(`${lab} with the person loaded`);
      }
      // the name hidden
      await page
        .locator('section.person [role=switch], section.person input[type=checkbox]')
        .first()
        .click({ force: true });
      await scan('the name hidden');
    });
  });

for (const mode of [named('en light 1280'), named('zh-CN dark 390')])
  test(`Beginner mode on: every (i) of each page opened in turn, axe clean with it open: ${mode.name}`, async ({
    page,
    diary,
  }) => {
    await diary.updateSettings({ beginner_mode: true });
    await walk(page, diary, mode, async (scan) => {
      for (const lab of ALL) {
        await openLab(page, lab, hashOf(lab));
        // on a phone the Western readout is the second tab: its (i) is only there once the tab is chosen
        for (const tab of lab === 'western' && hasTabs(mode) ? [0, 1] : [-1]) {
          if (tab >= 0) await page.getByRole('tab').nth(tab).click();
          const hints = page.locator('main button[data-hint]:visible');
          const count = await hints.count();
          expect(count, `${lab}: hints`).toBeGreaterThan(0);
          for (let i = 0; i < count; i++) {
            const hint = hints.nth(i);
            await hint.scrollIntoViewIfNeeded();
            await hint.click();
            const pop = page.locator(`#${await hint.getAttribute('aria-controls')}`);
            await expect(pop).toBeVisible();
            await animationsDone(page);
            await scan(`${lab} tab ${tab} (i) ${i + 1} of ${count}`);
            await page.keyboard.press('Escape');
            await expect(pop).toBeHidden();
          }
        }
      }
    });
  });

test.describe('no server', () => {
  // The browser logs each refused connection as a console error; these are the places a test expects them.
  test.use({ allowConsole: /Failed to load resource|net::ERR|ERR_/ });
  for (const mode of [named('en light 1280'), named('zh-CN dark 390')])
    test(`the offline message and the last chart: ${mode.name}`, async ({ page, diary }) => {
      await walk(page, diary, mode, async (scan) => {
        await openLab(page, 'western', west);
        await page.route('**/api/learn/**', (r) => r.abort('connectionrefused'));
        await page.getByRole('slider').nth(1).focus();
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('p.offline')).toBeVisible();
        await scan('Western, offline');
        for (const lab of ['ziwei', 'bazi'] as const) {
          await page.unroute('**/api/learn/**');
          await openLab(page, lab);
          await page.route('**/api/learn/**', (r) => r.abort('connectionrefused'));
          await typeInto(page.locator('fieldset.birth input[type=date]'), '1985-07-20');
          await page.locator('fieldset.birth input[type=date]').blur();
          await expect(page.locator('p.offline')).toBeVisible();
          await scan(`${lab}, offline`);
        }
      });
    });
});
