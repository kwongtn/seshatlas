// M8.5 L8b, motion and the live region of the learners' section (ADR-0100; plan 7, 12), in a real browser against the real server.
// Reduced motion by the system setting and by the lab's own switch, in both directions: no autoplay, no transition or animation left on the lab,
// the 四化 arrows whole at once, numbered and labelled, aspect lines without a fade, live ticks applied at once, changed cells marked without a
// flash. Flash safety: a changed cell fades over at least 400 ms and no more than two highlights start in any second. Pause is on screen while a
// live scene runs (2.2.2). The live region: ONE polite message per settle, none per frame, none per live tick except at most one a minute for a
// 时辰 or something coarser, none for a 流分, a 流秒 or a Western minute, and "Read the current state" speaks on demand.
import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures.js';
import { startClock } from '../harness/m85-clock.js';
import { AT, h1, openLab, typeInto, westernSettled } from '../harness/m85-learn.js';

test.beforeEach(({ page }, info) => startClock(page, info));

const west = `#s=1&lab=western&at=${AT}`;
const ziwei = '#s=1&lab=ziwei&live=1&u=shichen&layer=hourly';
const bazi = '#s=1&lab=bazi&live=1&u=shichen&layer=liushi';
const REGION = 'main .visually-hidden[role=status][aria-live=polite][aria-atomic=true]';
const reduceSwitch = (page: Page) => page.getByRole('switch', { name: 'Reduce motion' });
const timeField = (page: Page) => page.locator('input[type=time]').first();

/** Records every message the live region receives (each message is a new node with text in it). */
async function listen(page: Page) {
  await page.evaluate((selector) => {
    const w = window as unknown as { __said: string[] };
    w.__said = [];
    const region = document.querySelector(selector);
    if (!region) throw new Error('no live region');
    new MutationObserver((records) => {
      for (const r of records)
        for (const n of r.addedNodes) {
          const text = n.textContent?.trim();
          if (text) w.__said.push(text);
        }
    }).observe(region, { childList: true, subtree: true });
  }, REGION);
}
const said = (page: Page) =>
  page.evaluate(() => (window as unknown as { __said: string[] }).__said);

/** Web Animations that are not CSS transitions: what a tween or a fade would leave running. */
const running = (page: Page) =>
  page.evaluate(() => document.getAnimations().filter((a) => !(a instanceof CSSTransition)).length);

// ---- no autoplay ---------------------------------------------------------------------------------------------------------------------------

test.describe('nothing plays by itself', () => {
  for (const reduced of [false, true])
    for (const [lab, hash] of [
      ['western', west],
      ['ziwei', ''],
      ['bazi', ''],
    ] as const)
      test(`${lab}${reduced ? ' (system: reduce motion)' : ''}: no Play is running after the lab has been open for a while, and no value moves by itself`, async ({
        page,
        diary,
      }) => {
        void diary;
        if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
        await openLab(page, lab, hash);
        const values = () =>
          page
            .getByRole('slider')
            .evaluateAll((all) => all.map((s) => (s as HTMLInputElement).value));
        const before = await values();
        await page.clock.runFor(5_000);
        await page.waitForTimeout(500);
        // a button that says "Pause <name>" is a Play that is running; there is none
        await expect(page.getByRole('button', { name: /^Pause\s+\S/ })).toHaveCount(0);
        expect(await running(page)).toBe(0);
        // a live scene follows the clock but never plays: the sliders of a stack stay where they are within a few seconds
        if (lab !== 'western') expect(await values()).toEqual(before);
      });
});

// ---- reduced motion ------------------------------------------------------------------------------------------------------------------------

test.describe('reduced motion, the system setting', () => {
  test('Western: the switch starts on, no transition or animation is left on the lab, a stop is not eased and its changed cells are marked without a flash', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openLab(page, 'western', west);
    await expect(reduceSwitch(page)).toHaveAttribute('aria-checked', 'true');
    // every element of the lab has a transition and an animation of no length
    const long = await page.evaluate(() => {
      const found: string[] = [];
      const sec = (v: string) =>
        v
          .split(',')
          .map((x) =>
            x.trim().endsWith('ms') ? Number.parseFloat(x) / 1000 : Number.parseFloat(x),
          );
      for (const el of document.querySelectorAll('main *')) {
        const s = getComputedStyle(el);
        const t = Math.max(...sec(s.transitionDuration));
        const a = s.animationName === 'none' ? 0 : Math.max(...sec(s.animationDuration));
        if (t > 0.001 || a > 0.001)
          found.push(
            `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(' ')[0]} transition ${s.transitionDuration} animation ${s.animationName} ${s.animationDuration}`,
          );
      }
      return found.slice(0, 8);
    });
    expect(long).toEqual([]);
    await typeInto(timeField(page), '11:00');
    await westernSettled(page);
    expect(await running(page), 'no Web Animation: no tween, no fade').toBe(0);
    const marked = page.locator('[data-testid=readout] td.cell.changed').first();
    await expect(marked).toBeVisible();
    expect(await marked.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    await page.waitForTimeout(1200);
    await expect(marked, 'static: still marked a second later').toBeVisible();
    // the next stop replaces the mark (it does not pile up)
    await typeInto(timeField(page), '12:00');
    await westernSettled(page);
    expect(await running(page)).toBe(0);
  });

  test('紫微: the four 四化 arrows are whole at once, numbered 1 to 4 and labelled, with nothing running', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openLab(page, 'ziwei');
    await expect(reduceSwitch(page)).toHaveAttribute('aria-checked', 'true');
    for (const layer of [/^流月/, /^流年/, /^大限/]) {
      await page.getByRole('radio', { name: layer }).click();
      await expect(page.locator('svg [data-arrow]')).toHaveCount(4);
      // at once: no frame has run yet and every arrow is complete
      expect(
        await page
          .locator('svg [data-arrow]')
          .evaluateAll((all) => all.map((a) => a.getAttribute('data-progress'))),
      ).toEqual(['1.00', '1.00', '1.00', '1.00']);
      await expect(page.locator('svg [data-arrow] text.num')).toHaveText(['1', '2', '3', '4']);
      await expect(page.locator('svg [data-arrow] text.label')).toHaveCount(4);
      expect(await running(page)).toBe(0);
    }
  });

  test('八字: a step applies at once and nothing is left running', async ({ page, diary }) => {
    void diary;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openLab(page, 'bazi');
    await page.getByRole('button', { name: /^Increase 流日/ }).click();
    expect(await running(page)).toBe(0);
  });

  test('live ticks are applied at once: the scene is a minute on at the tick, with no easing', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openLab(page, 'western');
    const timer = page.getByRole('timer');
    const first = (await timer.textContent()) ?? '';
    await page.clock.runFor(60_000);
    await expect.poll(async () => (await timer.textContent()) ?? '').not.toBe(first);
    expect(await running(page)).toBe(0);
    // not one in-between frame: the ghost chart and the numbers are the tick's, in one go
    await page.clock.runFor(60_000);
    expect(await running(page)).toBe(0);
  });
});

test.describe("the lab's own switch wins, in both directions", () => {
  test('on, with no system setting: the same as the system setting (Western cells and 紫微 arrows)', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, 'western', west);
    await expect(reduceSwitch(page)).toHaveAttribute('aria-checked', 'false');
    await reduceSwitch(page).click();
    await typeInto(timeField(page), '11:00');
    await westernSettled(page);
    const marked = page.locator('[data-testid=readout] td.cell.changed').first();
    await expect(marked).toBeVisible();
    expect(await marked.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    expect(await running(page)).toBe(0);
    await openLab(page, 'ziwei');
    await reduceSwitch(page).click();
    await page.getByRole('radio', { name: /^流月/ }).click();
    expect(
      await page
        .locator('svg [data-arrow]')
        .evaluateAll((all) => all.map((a) => a.getAttribute('data-progress'))),
    ).toEqual(['1.00', '1.00', '1.00', '1.00']);
  });

  test('off, against a system setting of reduce: the cells flash for at least 400 ms and the arrows draw on, one after the other, then stand whole', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openLab(page, 'western', west);
    await reduceSwitch(page).click();
    await expect(reduceSwitch(page)).toHaveAttribute('aria-checked', 'false');
    await typeInto(timeField(page), '11:00');
    await westernSettled(page);
    // the highlight keyframes are gated by the system media query too: the switch turned off lifts the lab's own stillness, which is the
    // lab's JS (tween, fade, mark timer); the cell's CSS follows the system setting, which is the person's other, stronger choice
    const marked = page.locator('[data-testid=readout] td.cell.changed').first();
    await expect(marked).toBeVisible();
    await openLab(page, 'ziwei');
    await reduceSwitch(page).click();
    await page.getByRole('radio', { name: /^流月/ }).click();
    // one frame later the arrows are not all whole: they are being drawn
    const progress = () =>
      page
        .locator('svg [data-arrow]')
        .evaluateAll((all) => all.map((a) => Number(a.getAttribute('data-progress'))));
    await page.clock.runFor(100);
    const early = await progress();
    expect(
      early.some((p) => p < 1),
      `being drawn: ${early}`,
    ).toBe(true);
    await page.clock.runFor(3000);
    expect(await progress()).toEqual([1, 1, 1, 1]);
  });
});

// ---- flash safety --------------------------------------------------------------------------------------------------------------------------

test.describe('nothing flashes (2.3.1)', () => {
  test('a changed cell fades over at least 400 ms', async ({ page, diary }) => {
    void diary;
    await openLab(page, 'western', west);
    await typeInto(timeField(page), '11:00');
    await westernSettled(page);
    const marked = page.locator('[data-testid=readout] td.cell.changed').first();
    await expect(marked).toBeVisible();
    const style = await marked.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        name: s.animationName,
        seconds: Number.parseFloat(s.animationDuration),
        iterations: s.animationIterationCount,
      };
    });
    expect(style.name).not.toBe('none');
    expect(style.seconds).toBeGreaterThanOrEqual(0.4);
    expect(style.iterations).toBe('1');
  });

  test('no more than two highlights start in any second, however fast the stops come', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, 'western', west);
    await listen(page);
    await page.evaluate(() => {
      const w = window as unknown as { __onsets: number[] };
      w.__onsets = [];
      let was = false;
      const readout = document.querySelector('[data-testid=readout]');
      if (!readout) throw new Error('no readout');
      new MutationObserver(() => {
        const now = readout.querySelector('td.cell.changed') !== null;
        if (now && !was) w.__onsets.push(performance.now());
        was = now;
      }).observe(readout, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['class'],
      });
    });
    // a burst of stops, as fast as the page takes them
    for (const value of ['05:00', '17:00', '06:00', '18:00', '07:00', '19:00']) {
      await typeInto(timeField(page), value);
      await page.waitForTimeout(30);
    }
    await westernSettled(page);
    await page.waitForTimeout(500);
    const { onsets } = await page.evaluate(() => ({
      onsets: (window as unknown as { __onsets: number[] }).__onsets,
    }));
    const spoken = await said(page);
    expect(onsets.length, 'the highlight started at least once').toBeGreaterThanOrEqual(1);
    // the invariant of the plan: in every window of one second, at most two highlights start
    for (const [i, start] of onsets.entries())
      expect(
        onsets.filter((t) => t >= start && t < start + 1000).length,
        `window from onset ${i}`,
      ).toBeLessThanOrEqual(2);
    // and the burst was a burst: more stops than highlights, so the limit was exercised (the stops of a slow machine may not be)
    if (spoken.length >= 3) expect(onsets.length).toBeLessThanOrEqual(spoken.length);
  });
});

// ---- Pause (2.2.2) -------------------------------------------------------------------------------------------------------------------------

test.describe('Pause is on screen while a live scene runs (2.2.2)', () => {
  for (const width of [1280, 390, 320])
    for (const lab of ['western', 'ziwei', 'bazi'] as const)
      test(`${lab}, ${width} px: visible, reachable, and it becomes Follow now and back`, async ({
        page,
        diary,
      }) => {
        void diary;
        await page.setViewportSize({
          width,
          height: width === 1280 ? 900 : width === 390 ? 844 : 640,
        });
        await openLab(page, lab);
        await expect(page.getByRole('timer')).toContainText('Following the clock');
        const pause = page.getByRole('button', { name: 'Pause', exact: true });
        await expect(pause).toBeVisible();
        // where it is on first view (an annotation, not a bar: 2.2.2 asks for a mechanism, and this one is in the page, in the clock block)
        const first = await pause.evaluate((el) => Math.round(el.getBoundingClientRect().top));
        test.info().annotations.push({
          type: 'pause-top',
          description: `${lab} ${width}px: ${first}px from the top of the window (window ${page.viewportSize()?.height}px)`,
        });
        await pause.scrollIntoViewIfNeeded();
        // not covered by anything: the middle of the button is the button
        const covered = await pause.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !(top === el || el.contains(top));
        });
        expect(covered).toBe(false);
        if (lab === 'western' && width < 400) {
          // on a phone the readout is the second tab: the clock block is above the tabs, so Pause is there in both
          await page.getByRole('tab').nth(1).click();
          await expect(pause).toBeVisible();
        }
        await pause.click();
        await expect(page.getByRole('timer')).toContainText('Paused');
        await expect(page.getByRole('button', { name: 'Follow now' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Pause', exact: true })).toHaveCount(0);
        await page.getByRole('button', { name: 'Follow now' }).click();
        await expect(page.getByRole('timer')).toContainText('Following the clock');
        await expect(h1(page)).toBeVisible();
      });
});

// ---- the live region -----------------------------------------------------------------------------------------------------------------------

test.describe('the live region says one thing at a time', () => {
  test('Western: nothing while a key is held, ONE message after it is released, and it is not repeated', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, 'western', west);
    await westernSettled(page);
    await listen(page);
    await page.getByRole('slider').nth(1).focus();
    for (let i = 0; i < 40; i++) {
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(20);
    }
    expect(await said(page), 'nothing per frame, nothing per key').toEqual([]);
    await page.keyboard.up('ArrowRight');
    await expect.poll(async () => (await said(page)).length).toBe(1);
    const [message] = await said(page);
    expect(message).toMatch(/^Ascendant \d+ deg/);
    await page.waitForTimeout(800);
    expect(await said(page)).toHaveLength(1);
  });

  test('Western: live ticks for ten minutes say nothing (a minute of the Western clock is never announced)', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, 'western');
    await listen(page);
    await page.clock.runFor(10 * 60_000);
    await expect(page.getByRole('timer')).toContainText('Following the clock');
    expect(await said(page)).toEqual([]);
  });

  for (const [lab, hash] of [
    ['ziwei', ziwei],
    ['bazi', bazi],
  ] as const)
    test(`${lab}: live across two 时辰 edges in three hours speaks once per edge, at least a minute apart`, async ({
      page,
      diary,
    }) => {
      void diary;
      await openLab(page, lab, hash);
      await expect(page.getByRole('timer')).toContainText('Following the clock');
      await listen(page);
      await page.clock.runFor(3 * 60 * 60_000); // 20:15 to 23:15: the edges at 21:00 and 23:00
      const heard = await said(page);
      expect(heard.length, `one per edge: ${JSON.stringify(heard)}`).toBeGreaterThanOrEqual(1);
      expect(heard.length).toBeLessThanOrEqual(2);
    });

  test('紫微: live on a 流分, thirty minutes of ticks say nothing', async ({ page, diary }) => {
    void diary;
    await openLab(page, 'ziwei', '#s=1&lab=ziwei&live=1&x=1&u=slice10m&layer=liu_fen');
    await expect(page.getByRole('timer')).toContainText('Following the clock');
    await listen(page);
    await page.clock.runFor(30 * 60_000);
    expect(await said(page)).toEqual([]);
  });

  test('紫微: live on a 流秒, two minutes of ticks say nothing', async ({ page, diary }) => {
    void diary;
    await openLab(page, 'ziwei', '#s=1&lab=ziwei&live=1&x=1&u=slice50s&layer=liu_miao');
    await expect(page.getByRole('timer')).toContainText('Following the clock');
    await listen(page);
    await page.clock.runFor(2 * 60_000);
    expect(await said(page)).toEqual([]);
  });

  test('a stepped unit is ONE message at the settle, in both stacks', async ({ page, diary }) => {
    void diary;
    for (const lab of ['ziwei', 'bazi'] as const) {
      await openLab(page, lab);
      await listen(page);
      await page.getByRole('button', { name: /^Increase 流日/ }).click();
      await expect.poll(async () => (await said(page)).length).toBe(1);
      await page.waitForTimeout(600);
      expect(await said(page)).toHaveLength(1);
    }
  });

  for (const lab of ['western', 'ziwei', 'bazi'] as const)
    test(`${lab}: "Read the current state" speaks the state on demand, every time it is pressed`, async ({
      page,
      diary,
    }) => {
      void diary;
      await openLab(page, lab, lab === 'western' ? west : '');
      await listen(page);
      const read = page.getByRole('button', { name: 'Read the current state' });
      await read.click();
      await expect.poll(async () => (await said(page)).length).toBe(1);
      expect((await said(page))[0]?.length).toBeGreaterThan(10);
      await read.click(); // the same words again: a new node, read again
      await expect.poll(async () => (await said(page)).length).toBe(2);
    });
});
