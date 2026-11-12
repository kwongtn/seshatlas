// MRE Z2, part 2 of the accessibility sweep of Reverse engineer: what axe cannot judge (the method of m85-a11y, ADR-0100). Part 1, the axe
// matrix in five modes, is mre-a11y.spec.ts (T2). Here, in a real browser against the real server: one h1, one main and no skipped heading
// level; every control reachable by Tab and no positive tabindex; the focus never under the sticky bars at 320 and 390 px (2.4.11); target
// sizes (2.5.8, 24 px; the small buttons of the kit are 36 px by design); text spacing (1.4.12); and the live regions: the quiet "Saved", the search's one polite
// announcement and its named progress bar, and the sentence that stands for the feasible-time meter.
import type { Page } from '@playwright/test';
import enMain from '../../apps/web/src/lib/i18n/en/rectify.js';
import enRun from '../../apps/web/src/lib/i18n/en/rectify-run.js';
import enSetup from '../../apps/web/src/lib/i18n/en/rectify-setup.js';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { startClock } from '../harness/m85-clock.js';
import { axeScan, focusObscured, overflowOffenders, zoomProblems } from '../harness/m86.js';
import { KL } from '../harness/mre.js';
import { DOCUMENTED, makePerson, narrowCase, openCandidates } from '../harness/mre-t2.js';

test.beforeEach(({ page }, info) => startClock(page, info));

const SETTLED = /^(done|failed|blocked|ready)$/;

/** The screens of one case that has a person and a one-day range, and the list of cases. */
async function screens(diary: Diary) {
  const person = await makePerson(diary, 'Ada Documented', DOCUMENTED);
  const one = await narrowCase(diary, person.id, { title: 'One window' });
  const at = (s: string) => `/rectify/${one.id}/${s}`;
  return {
    one,
    paths: [
      { name: 'list', path: '/rectify' },
      { name: 'set-up', path: at('setup') },
      { name: 'questions', path: at('questions') },
      { name: 'candidates', path: at('candidates') },
      { name: 'review', path: at('review') },
    ],
  };
}

/** Opens a screen and waits until it has settled: its h1, and on a case screen the run panel's answer. */
async function show(page: Page, path: string) {
  await openApp(page, path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  if (/^\/rectify\/[^/]+\//.test(path))
    await expect(page.locator('[data-run-panel]')).toHaveAttribute('data-status', SETTLED, {
      timeout: 30_000,
    });
  await page.waitForLoadState('networkidle');
}

/** Tab (or Shift+Tab) `n` times from the top of `main`, calling `each` at every stop. */
async function tabbing(page: Page, key: 'Tab' | 'Shift+Tab', n: number, each: () => Promise<void>) {
  await page.locator('main').evaluate((m) => (m as HTMLElement).focus());
  for (let i = 0; i < n; i++) {
    await page.keyboard.press(key);
    await each();
  }
}

test.describe('headings and landmarks', () => {
  test('every screen has one h1, one main and no skipped heading level', async ({
    page,
    diary,
  }) => {
    const { paths } = await screens(diary);
    const bad: string[] = [];
    for (const { name, path } of paths) {
      await show(page, path);
      const shape = await page.evaluate(() => {
        const levels = [
          ...document.querySelectorAll('main h1, main h2, main h3, main h4, main h5, main h6'),
        ]
          .filter((h) => (h as HTMLElement).offsetParent !== null)
          .map((h) => Number(h.tagName.slice(1)));
        return {
          levels,
          mains: document.querySelectorAll('main').length,
          h1: document.querySelectorAll('h1').length,
        };
      });
      if (shape.mains !== 1) bad.push(`${name}: ${shape.mains} main landmarks`);
      if (shape.h1 !== 1) bad.push(`${name}: ${shape.h1} h1`);
      shape.levels.forEach((l, i) => {
        if (i > 0 && l > (shape.levels[i - 1] ?? 0) + 1)
          bad.push(`${name}: h${shape.levels[i - 1]} then h${l}`);
      });
    }
    expect(bad).toEqual([]);
  });
});

test.describe('the keyboard', () => {
  test('every visible control is reached by Tab, none has a positive tabindex', async ({
    page,
    diary,
    browserName,
  }) => {
    test.skip(
      browserName === 'webkit',
      'WebKit on macOS tabs to form fields only (Option+Tab reaches the rest)',
    );
    test.setTimeout(150_000);
    const { paths } = await screens(diary);
    const bad: string[] = [];
    for (const { name, path } of paths) {
      await show(page, path);
      await tabbing(page, 'Tab', 160, () =>
        page.evaluate(() => document.activeElement?.setAttribute('data-z2-seen', '')),
      );
      const lines = await page.evaluate(() => {
        const out: string[] = [];
        const label = (el: Element) =>
          `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 30)}"`;
        for (const el of document.querySelectorAll('[tabindex]'))
          if (Number(el.getAttribute('tabindex')) > 0)
            out.push(`positive tabindex on ${label(el)}`);
        // one stop per group of radios: the arrow keys move inside it
        const radios = new Set<string>();
        for (const r of document.querySelectorAll<HTMLInputElement>('main input[type=radio]'))
          if (r.hasAttribute('data-z2-seen')) radios.add(r.name);
        const all = document.querySelectorAll<HTMLElement>(
          'main a[href], main button, main input:not([type=hidden]), main select, main textarea, main summary',
        );
        for (const el of all) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === 'hidden')
            continue;
          if ((el as HTMLButtonElement).disabled || el.getAttribute('tabindex') === '-1') continue;
          if (el.closest('details:not([open])') && el.tagName !== 'SUMMARY') continue;
          if (el instanceof HTMLInputElement && el.type === 'radio' && radios.has(el.name))
            continue;
          if (!el.hasAttribute('data-z2-seen')) out.push(`not reached: ${label(el)}`);
        }
        return out;
      });
      bad.push(...lines.map((l) => `${name}: ${l}`));
    }
    expect(bad).toEqual([]);
  });

  for (const width of [320, 390])
    test(`the focus is never under a sticky bar, ${width} px, forwards and backwards (2.4.11)`, async ({
      page,
      diary,
      browserName,
    }) => {
      test.skip(
        browserName === 'webkit',
        'WebKit on macOS tabs to form fields only (Option+Tab reaches the rest)',
      );
      test.setTimeout(240_000);
      const { paths } = await screens(diary);
      await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
      const hidden: string[] = [];
      for (const { name, path } of paths) {
        await show(page, path);
        for (const key of ['Tab', 'Shift+Tab'] as const) {
          let stop = 0;
          await tabbing(page, key, 70, async () => {
            stop++;
            const line = await focusObscured(page);
            if (line) hidden.push(`${name}, ${key} ${stop}: ${line}`);
          });
        }
      }
      expect(hidden).toEqual([]);
    });
});

test.describe('sizes and spacing', () => {
  for (const width of [390, 1280])
    test(`target sizes, ${width} px: 24 px for every control (2.5.8)`, async ({ page, diary }) => {
      const { paths } = await screens(diary);
      await page.setViewportSize({ width, height: 900 });
      const small: string[] = [];
      for (const { name, path } of paths) {
        await show(page, path);
        const lines = await page.evaluate(() => {
          const out: string[] = [];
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
            const label = `${box.tagName.toLowerCase()}.${box.className} "${(el.getAttribute('aria-label') ?? box.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 28)}" ${Math.round(r.width)}x${Math.round(r.height)}`;
            // an inline link in a sentence is exempt (2.5.8)
            if (el.matches('a[href]') && el.closest('p, li, .head, .lead')) continue;
            if (r.width < 23.5 || r.height < 23.5) out.push(`under 24 px: ${label}`);
          }
          return out;
        });
        small.push(...lines.map((l) => `${name}: ${l}`));
      }
      expect(small).toEqual([]);
    });

  for (const width of [390, 1280])
    test(`text spacing, ${width} px: nothing is cut off or covered, nothing scrolls sideways (1.4.12)`, async ({
      page,
      diary,
    }) => {
      const { paths } = await screens(diary);
      await page.setViewportSize({ width, height: 900 });
      const found: string[] = [];
      for (const { name, path } of paths) {
        await show(page, path);
        await page.evaluate(() => {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(
            '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important } p { margin-bottom: 2em !important }',
          );
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
        });
        found.push(...(await overflowOffenders(page)).map((l) => `${name}: sideways ${l}`));
        found.push(
          ...(await zoomProblems(page))
            .filter((p) => !p.startsWith('a.skip'))
            .slice(0, 6)
            .map((l) => `${name}: ${l}`),
        );
        found.push(...(await axeScan(page)).lines.map((l) => `${name}: axe ${l}`));
      }
      expect(found).toEqual([]);
    });
});

test.describe('live regions', () => {
  test('"Saved" is one quiet status, there from the start, and says only that word', async ({
    page,
    diary,
  }) => {
    const { one } = await screens(diary);
    await show(page, `/rectify/${one.id}/setup`);
    const saved = page.locator('.saved [role=status]');
    await expect(saved).toBeAttached();
    await page
      .getByRole('radio', { name: enSetup['rectify.setup.gender.male'], exact: true })
      .check();
    await expect(saved).toHaveText(enMain['rectify.saved.saved']);
    // "Saving" is drawn, not spoken, and there is no other live region or alert in the frame while all is well
    await expect(page.locator('.saved .working')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('.saved [aria-live], .saved [role=alert]')).toHaveCount(0);
  });

  test('the search: one polite atomic announcement, a named progress bar, and a stop that is announced', async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    // 75 years, four clock rules, six conventions: a search long enough to be seen running, and one that asks first
    const big = await diary.send<{ id: string }>('POST', '/api/rectify/cases', {
      title: 'Long search',
      settings: {
        places: [KL],
        gender: 'unknown',
        range: { from: '1905-01-01', to: '1980-12-31', entered_as: 'solar' },
        civil: [
          { id: 'tz', kind: 'tz_rule' },
          { id: 'lmt', kind: 'lmt' },
          { id: 'u8', kind: 'manual_offset', minutes: 480 },
          { id: 'u7', kind: 'manual_offset', minutes: 450 },
        ],
        schools: [0, 1, 2, 3, 4, 5].map((n) => ({
          id: `s${n}`,
          late_zi_next_day: !!(n & 1),
          true_solar_time: !!(n & 2),
          year_divide: n & 4 ? 'lunar_new_year' : 'lichun',
        })),
      },
    });
    await openApp(page, `/rectify/${big.id}/candidates`);
    const panel = page.locator('[data-run-panel]');
    await expect(panel).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    const live = page.locator('[data-run-live]');
    await expect(live).toHaveAttribute('aria-live', 'polite');
    await expect(live).toHaveAttribute('aria-atomic', 'true');
    await expect(live).toHaveText('');
    await page.getByRole('button', { name: enRun['rectify.run.confirm.go'] }).click();
    await expect(panel).toHaveAttribute('data-status', 'running');
    await expect(
      page.getByRole('progressbar', { name: enRun['rectify.run.progress.label'] }),
    ).toBeVisible();
    await expect(live).toHaveText(enRun['rectify.run.live.running']);
    await page.getByRole('button', { name: enRun['rectify.run.cancel'] }).click();
    await expect(panel).toHaveAttribute('data-status', /^(ready|failed)$/);
    await expect(live).toHaveText(enRun['rectify.run.live.stopped']);
  });

  test('the meter: a named group whose one spoken sentence carries the numbers, the bar and figures hidden', async ({
    page,
    diary,
  }) => {
    const { one } = await screens(diary);
    await openCandidates(page, one.id);
    const meter = page.getByRole('group', { name: enMain['rectify.meter.title'] });
    await expect(meter).toBeVisible();
    const spoken = await meter.locator('.visually-hidden').first().textContent();
    expect(spoken ?? '', 'the sentence has the figures').toMatch(/\d/);
    await expect(meter.locator('.figures')).toHaveAttribute('aria-hidden', 'true');
  });
});
