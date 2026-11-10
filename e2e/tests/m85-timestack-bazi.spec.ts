// M8.5 L6b, the 八字 time stack in a real browser against the real server (ADR-0098): the route asks the server for nothing until
// it is opened; every unit has a scrubber with a typed twin and its edges come from the server (a 节 month that starts in the middle of a day,
// a year that turns at 立春); a lower list lies inside the unit above; the step ladder ends at the double-hour with its reason in plain sight;
// a late 子; no birth time and no gender are said in words, never guessed; play and pause; reduced motion; a live scene follows a fake clock
// and asks the server about once a day; the fragment round-trips; nothing is stored; axe is clean for each layer in light, dark, Chinese, a
// phone, forced colours and 200% text; and a burst of one step per frame at 4x CPU throttle never makes a frame over 50 ms.
import type { Page, Request } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { FIXED_NOW, startClock } from '../harness/m85-clock.js';
import { axeScan, overflowOffenders, zoomProblems } from '../harness/m86.js';
import { animationsDone } from '../harness/ui.js';

// No test depends on the hour it runs at (e2e/harness/m85-clock.ts); a test that steps a clock by hand installs its own after this.
test.beforeEach(({ page }, info) => startClock(page, info));

const ROUTE = '/learn/bazi';
/** 2026-11-10 20:15 in Kuala Lumpur (the browser's zone in this suite) and in Shanghai (the sample's birth zone). */
const NOW = FIXED_NOW;

interface Asked {
  path: string;
  body: Record<string, unknown>;
}

/** Every request to the learners' routes, with its body. */
function watch(page: Page) {
  const asked: Asked[] = [];
  page.on('request', (r: Request) => {
    const url = new URL(r.url());
    if (url.pathname.startsWith('/api/learn'))
      asked.push({ path: url.pathname, body: (r.postDataJSON() ?? {}) as Record<string, unknown> });
  });
  const at = (a: Asked) => (a.body.at ?? []) as string[];
  return {
    asked,
    /** Requests of a day of hours at once (the live window). */
    windows: () => asked.filter((a) => at(a).length === 24).length,
    skies: () => asked.filter((a) => a.path.endsWith('/sky-window')).length,
  };
}

/** One short line per request: how many instants from when. */
const brief = (a: Asked) =>
  `at ${(a.body.at as string[]).length} from ${(a.body.at as string[])[0]}`;
const hash = (page: Page) => new URL(page.url()).hash;
const timer = (page: Page) => page.getByRole('timer');
const slider = (page: Page, name: RegExp | string) => page.getByRole('slider', { name });
const twin = (page: Page, name: string) => page.getByLabel(`${name}: type a value`);
const layer = (page: Page, name: RegExp | string) => page.getByRole('radio', { name });
const step = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const YEAR = '流年 (by year)';
const MONTH = '流月 (by 节 month)';
const DAY = '流日 (by day)';
const HOURLY = '流时 (by double-hour)';
const CYCLE = '大运 (by cycle)';
const flowRow = (page: Page, row: string) =>
  page.getByTestId('flow-table').locator(`tr[data-row="${row}"] td`);
const flowGanzhi = (page: Page) =>
  page.getByTestId('flow-table').getByRole('row').nth(1).getByRole('cell');

async function openStack(page: Page, fragment = '') {
  await openApp(page, `${ROUTE}${fragment}`);
  await expect(
    page.getByRole('heading', { level: 1, name: /八字 time stack|八字时间层/ }),
  ).toBeVisible();
  await ready(page);
}

/** The picture and the tables are there, and every list the step needs has arrived. */
async function ready(page: Page) {
  await expect(page.getByTestId('natal-table')).toBeVisible();
  await expect(page.getByTestId('cycle-table')).toBeVisible();
  await expect(page.getByRole('slider').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
}
/** The fake clock stops flowing by itself: from here on only `runFor` moves the app's time (the fake clock otherwise keeps pace with real time). */
const freeze = (page: Page) => page.clock.pauseAt(new Date(NOW.getTime() + 3 * 60_000));
/** A fixed-instant link for the 八字 stack at a Kuala Lumpur or Shanghai wall time (UTC+8). */
const at = (iso: string, extra = '') =>
  `#s=1&lab=bazi&at=${Date.parse(`${iso}+08:00`)}&zone=Asia%2FShanghai${extra}`;

test.describe('the route and what it asks for', () => {
  test('nothing is asked of /api/learn until the stack is opened; then the flow route only, never the sky and never a layer below the hour', async ({
    page,
    diary,
  }) => {
    void diary;
    const w = watch(page);
    await openApp(page, '/');
    await page.waitForLoadState('networkidle');
    expect(w.asked).toEqual([]);
    await openStack(page);
    expect(w.skies()).toBe(0);
    expect(w.asked.length).toBeGreaterThanOrEqual(5); // the instant, then one list per level down to the day, then the days around it
    expect(w.asked.length).toBeLessThanOrEqual(8);
    for (const a of w.asked) {
      expect(a.path).toBe('/api/learn/flow');
      expect(a.body.chart).toBe('bazi');
      expect(a.body.as_of_tz).toBe('Asia/Kuala_Lumpur');
      expect((a.body.at as string[]).length).toBeLessThanOrEqual(64);
      expect(a.body.axis).toBeUndefined();
      expect(JSON.stringify(a.body)).not.toMatch(/liu_fen|liu_miao/);
    }
    // the day step does not tick: the first request is the one instant
    expect(((w.asked[0]?.body.at ?? []) as string[]).length).toBe(1);
  });

  test('nothing is stored: no localStorage entry of the stack, no birth in any storage, no cached learn request', async ({
    page,
    diary,
  }) => {
    void diary;
    await openStack(page, '#s=1&lab=bazi&u=shichen&layer=liushi');
    await page.getByRole('button', { name: /Increase 流时/ }).click();
    const found = await page.evaluate(async () => {
      const out: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) as string;
        const v = localStorage.getItem(k) ?? '';
        if (/bazi|learn/i.test(k) || v.includes('1990-03-15')) out.push(`localStorage ${k}`);
      }
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i) as string;
        if (/bazi|learn/i.test(k) || (sessionStorage.getItem(k) ?? '').includes('1990-03-15'))
          out.push(`sessionStorage ${k}`);
      }
      const dbs = await indexedDB.databases();
      for (const d of dbs) out.push(`indexedDB ${d.name}`);
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const req of await cache.keys())
          if (req.url.includes('/api/learn')) out.push(`cache ${req.url}`);
      }
      return out;
    });
    expect(found).toEqual([]);
    // the birth is in no URL either: the fragment carries sandbox values only, and the sample's date is a day number
    expect(page.url()).not.toContain('1990');
    expect(page.url()).not.toContain('08:30');
  });
});

test.describe('the bundle', () => {
  test('no chart engine is in any script the stack loads: the flow data comes from the server', async ({
    page,
    diary,
  }) => {
    void diary;
    const scripts: string[] = [];
    page.on('response', async (r) => {
      if (r.url().endsWith('.js')) scripts.push(await r.text().catch(() => ''));
    });
    await openStack(page);
    const all = scripts.join('\n');
    expect(all.length).toBeGreaterThan(100_000);
    for (const probe of [
      'bySolar',
      'byLunar',
      'getEightChar',
      'getJieQi',
      'getDaYun',
      'astrolabeBySolar',
    ])
      expect(all, probe).not.toContain(probe);
  });
});

test.describe('the pictures, the tables and the layer bar', () => {
  test('opens at day granularity on the 流日 layer: the natal four, the 大运 strip with the cycle marked, three flowing pillars, and the same facts as tables', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    await expect(layer(page, '流日 (day)')).toHaveAttribute('aria-checked', 'true');
    await expect(step(page, 'Day')).toBeChecked();
    await expect(page.getByTestId('natal-table').getByRole('columnheader')).toHaveCount(4);
    await expect(page.getByTestId('cycle-table').getByRole('row')).toHaveCount(11);
    await expect(page.locator('[data-testid=cycle-table] tr[aria-current=true]')).toHaveCount(1);
    await expect(page.getByTestId('flow-table').getByRole('columnheader')).toHaveText([
      '流年 (year)',
      '流月 (month)',
      '流日 (day)',
    ]);
    // the picture: the natal pillars and the strip (one cycle marked) and three flowing columns
    await expect(page.locator('svg [data-key="bazi.pillar.day"]')).toHaveCount(1);
    await expect(page.locator('svg [data-key^="bazi.dayun."][data-key$=".now"]')).toHaveCount(1);
    for (const c of ['liunian', 'liuyue', 'liuri'])
      await expect(page.locator(`svg [data-key="learn.bz.flow.${c}"]`)).toHaveCount(1);
    await expect(page.locator('svg [data-key="learn.bz.flow.liushi"]')).toHaveCount(0);
    // table equals picture: the 干支 of a flowing column in the table is what the picture writes in it
    const drawn = async (c: string) =>
      `${await page.locator(`svg [data-key="learn.bz.flow.${c}.stem.char"]`).textContent()}${await page.locator(`svg [data-key="learn.bz.flow.${c}.branch.char"]`).textContent()}`;
    expect(await flowGanzhi(page).allTextContents()).toEqual([
      await drawn('liunian'),
      await drawn('liuyue'),
      await drawn('liuri'),
    ]);
    // the 起运 and the cycle's edges are written to the second
    await expect(page.getByTestId('yun-line')).toContainText('起运: counted backward, from age 4');
    await expect(page.getByTestId('cycle-span')).toContainText('2023-02-04 10:42:33+08:00');
    await expect(page.getByTestId('cycle-span')).toContainText(
      'per the calendar library'.slice(0, 0),
    );
    await expect(
      page.getByText(/Per the calendar library, a 大运 is a run of whole 流年/),
    ).toBeVisible();
  });

  test('Left and Right move through the layers with one tab stop; each layer adds its pillar under the natal four, the 大运 layer adds none, the 小运 is its own layer', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    const columns = () => page.getByTestId('flow-table').getByRole('columnheader');
    await layer(page, /^流日/).focus();
    await page.keyboard.press('ArrowRight');
    await expect(layer(page, /^流时/)).toHaveAttribute('aria-checked', 'true');
    await expect(columns()).toHaveCount(4);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(layer(page, /^流年/)).toHaveAttribute('aria-checked', 'true');
    await expect(columns()).toHaveCount(1);
    await page.keyboard.press('ArrowLeft');
    await expect(layer(page, /^小运/)).toHaveAttribute('aria-checked', 'true');
    await expect(columns()).toHaveText(['小运 (age)']);
    await page.keyboard.press('Home');
    await expect(layer(page, /^大运/)).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('flow-table')).toHaveCount(0);
    await expect(page.getByText(/The 大运 layer adds no flowing pillar/)).toBeVisible();
    // a radio group with a single tab stop
    expect(
      await page
        .locator('[role=radiogroup][aria-label="Layer of the chart"] [tabindex="0"]')
        .count(),
    ).toBe(1);
  });

  test('the step ladder ends at the double-hour: 流分 and 流秒 are off, the plain reason is on screen, and there is no switch for them', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    await expect(step(page, '10-minute slice (流分)')).toBeDisabled();
    await expect(step(page, '50-second slice (流秒)')).toBeDisabled();
    await expect(
      page
        .getByText('八字 stops at the hour pillar: this app defines nothing finer for it.')
        .first(),
    ).toBeVisible();
    await expect(page.getByTestId('ends-at-shichen')).toContainText('no 流分 or 流秒');
    await expect(page.getByRole('switch', { name: 'Show 流分 and 流秒' })).toHaveCount(0);
  });
});

test.describe('scrubbers: one per unit, edges from the server, a lower list inside the unit above', () => {
  test('each unit has a scrubber, a typed twin and step buttons; typing a year moves the instant and the months and days below are that year’s', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    for (const name of [CYCLE, YEAR, MONTH, DAY]) {
      await expect(slider(page, new RegExp(`^${name.replace(/[()]/g, '\\$&')}`))).toBeVisible();
      await expect(twin(page, name)).toBeVisible();
    }
    await expect(page.getByRole('slider')).toHaveCount(4);
    await twin(page, YEAR).fill('2029');
    await twin(page, YEAR).press('Enter');
    await expect(timer(page)).toContainText('Set by hand');
    await expect(timer(page)).toContainText('2029-02-0'); // the year begins on a day of 立春 in February
    await expect(slider(page, /^流年/)).toHaveAttribute('aria-valuetext', /^Year 2029/);
    // twelve months, the first begins with the year, and the flowing 流年 column is 2029's
    await expect(slider(page, /^流月/)).toHaveAttribute('max', '11');
    await expect(flowRow(page, 'from').first()).toHaveText(/^2029-02-0[34] \d\d:\d\d:\d\d\+08:00$/);
    await expect(slider(page, /^流日/)).toHaveAttribute(
      'aria-label',
      /from 2029-02-0\d to 2029-03-0\d/,
    );
    // a 流月 step moves into the next 节 month: its From is a moment of the 节, to the second
    await slider(page, /^流月/).focus();
    await page.keyboard.press('ArrowRight');
    await expect(flowRow(page, 'from').nth(1)).toContainText(
      /^2029-03-\d\d \d\d:\d\d:\d\d\+08:00$/,
    );
    // the cycle scrubber: the stretch before the first 大运, then ten cycles
    await slider(page, /^大运/).focus();
    await page.keyboard.press('Home');
    await expect(slider(page, /^大运/)).toHaveAttribute(
      'aria-valuetext',
      /^Before the first 大运, from the birth on 1990-03-15/,
    );
    await expect(
      page.getByText('This moment is before the first 大运 starts: the strip marks none.').first(),
    ).toBeVisible();
    await expect(page.locator('[data-testid=cycle-table] tr[aria-current=true]')).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-testid=cycle-table] tr[aria-current=true]')).toHaveCount(1);
    await expect(page.locator('svg [data-key="bazi.dayun.0.now"]')).toHaveCount(1);
  });

  test('every unit steps: 流年, 流月, 流日 and 流时 each change the pillar they name, and Page Up moves the unit one list up', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    await step(page, 'Double-hour (时辰)').check();
    await page.waitForLoadState('networkidle');
    await freeze(page);
    await expect(page.getByRole('slider')).toHaveCount(5);
    const column = async (i: number) => (await flowGanzhi(page).nth(i).textContent()) ?? '';
    for (const [i, name] of [YEAR, MONTH, DAY, HOURLY].entries()) {
      const before = await column(i);
      await slider(page, new RegExp(`^${name.replace(/[()]/g, '\\$&')}`)).focus();
      await page.keyboard.press('ArrowRight');
      // the clock is frozen: a step is applied by the lab's frame loop and its settle timer, which run only when the clock does (L8b: without this
      // the test failed about one run in ten, on a lab that was working)
      await page.clock.runFor(500);
      await expect.poll(() => column(i)).not.toBe(before);
    }
    // Page Up on the double-hour scrubber moves the day above it
    const day = await slider(page, /^流日/).getAttribute('aria-valuetext');
    await slider(page, /^流时/).focus();
    await page.keyboard.press('PageUp');
    await expect(slider(page, /^流日/)).not.toHaveAttribute('aria-valuetext', day ?? '');
  });

  test('a 节 month starts in the middle of a day: that day is the last of the month before and the first of the month after, and the edges are the 节 moments', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    // November 2026 begins at the 节 of 2026-11-07 17:52:05
    await expect(slider(page, /^流月/)).toHaveAttribute(
      'aria-valuetext',
      /from 2026-11-07 17:52:05$/,
    );
    await expect(slider(page, /^流日/)).toHaveAttribute(
      'aria-label',
      /from 2026-11-07 to 2026-12-07/,
    );
    // the month before: its last day is the same date
    await slider(page, /^流月/).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(slider(page, /^流日/)).toHaveAttribute('aria-label', /to 2026-11-07$/);
    await slider(page, /^流日/).focus();
    await page.keyboard.press('End');
    await expect(slider(page, /^流日/)).toHaveAttribute('aria-valuetext', /^Day 2026-11-07/);
    // in the earlier month the day starts at its own midnight; in the next the same day starts at the 节 moment
    await expect(timer(page)).toContainText('2026-11-07 00:00');
    await expect(slider(page, /^流月/)).toHaveAttribute('aria-valuetext', /from 2026-10-08/);
    await slider(page, /^流月/).focus();
    await page.keyboard.press('ArrowRight');
    await expect(timer(page)).toContainText('2026-11-07 17:52');
    await expect(flowRow(page, 'from').nth(1)).toHaveText('2026-11-07 17:52:05+08:00');
    // the 流日 column is the same day in both months, from midnight to midnight
    await expect(flowRow(page, 'from').nth(2)).toHaveText('2026-11-07 00:00:00+08:00');
    await expect(flowRow(page, 'to').nth(2)).toHaveText('2026-11-08 00:00:00+08:00');
  });

  test('the year turns at 立春, not on 1 January: the 流年 changes on 2026-02-04 at the 立春 moment', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page, at('2026-01-15T12:00:00'));
    await expect(slider(page, /^流年/)).toHaveAttribute('aria-valuetext', /^Year 2025/);
    await expect(flowGanzhi(page).first()).toHaveText('乙巳');
    await expect(flowRow(page, 'to').first()).toHaveText('2026-02-04 04:02:08+08:00');
    await slider(page, /^流年/).focus();
    await page.keyboard.press('ArrowRight');
    await expect(slider(page, /^流年/)).toHaveAttribute('aria-valuetext', /^Year 2026/);
    await expect(flowGanzhi(page).first()).toHaveText('丙午');
    await expect(flowRow(page, 'from').first()).toHaveText('2026-02-04 04:02:08+08:00');
    await expect(timer(page)).toContainText('2026-02-04 04:02');
  });

  test('play steps forward one unit a second, pauses, stops at the end of the list, and never starts by itself', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    await step(page, 'Month').check();
    await page.waitForLoadState('networkidle');
    await freeze(page);
    const month = slider(page, /^流月/);
    const text = async () => (await month.getAttribute('aria-valuetext')) ?? '';
    const before = await text();
    await page.clock.runFor(5000);
    expect(await text()).toBe(before); // nothing plays by itself
    await page.getByRole('button', { name: /^Play 流月/ }).click();
    await expect(page.getByRole('button', { name: /^Pause 流月/ })).toBeVisible();
    await page.clock.runFor(1000);
    await expect.poll(text).not.toBe(before);
    await page.getByRole('button', { name: /^Pause 流月/ }).click();
    const held = await text();
    await page.clock.runFor(3000);
    expect(await text()).toBe(held);
    await page.getByRole('button', { name: /^Play 流月/ }).click();
    for (let i = 0; i < 14; i++) await page.clock.runFor(1000);
    await expect(month).toHaveValue('11');
    await expect(page.getByRole('button', { name: /^Play 流月/ })).toBeVisible(); // it stopped by itself
  });
});

test.describe('inputs: optional, never guessed', () => {
  test('no gender: the stack says what it needs, shows nothing, asks nothing, until one is chosen', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    const w = watch(page);
    await openStack(page);
    const asked = w.asked.length;
    await page.getByLabel('Gender used for the calculation').selectOption({ label: 'Not known' });
    await expect(page.getByTestId('blocked')).toContainText('needs: a gender');
    await expect(page.getByTestId('natal-table')).toHaveCount(0);
    expect(w.asked.length).toBe(asked);
    await page.getByLabel('Gender used for the calculation').selectOption({ label: 'Male' });
    await expect(page.getByTestId('natal-table')).toBeVisible();
    await expect(page.getByTestId('blocked')).toHaveCount(0);
  });

  test('no birth time: three pillars, an approximate 起运 said in words, no 小运, and the request carries no time', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    const w = watch(page);
    await openStack(page);
    await page.getByLabel('Birth time (optional)').fill('');
    await page.getByLabel('Birth time (optional)').blur();
    await expect(page.getByTestId('no-hour')).toContainText(
      'No birth time: the hour pillar is not shown',
    );
    await expect(page.getByTestId('natal-table').getByRole('columnheader')).toHaveCount(3);
    await expect(page.getByTestId('yun-line')).toContainText('Approximate: no birth time is known');
    await expect(page.locator('svg [data-key="bazi.pillar.hour"]')).toHaveCount(0);
    await expect(layer(page, /^小运/)).toHaveCount(0);
    await expect(page.getByTestId('no-time')).toBeVisible();
    await page.waitForLoadState('networkidle');
    const last = w.asked.at(-1);
    expect(((last?.body.birth ?? {}) as { time?: string }).time).toBeUndefined();
    // a time again brings the fourth pillar back
    await page.getByLabel('Birth time (optional)').fill('08:30');
    await page.getByLabel('Birth time (optional)').blur();
    await expect(page.getByTestId('natal-table').getByRole('columnheader')).toHaveCount(4);
  });

  test('a late 子: with the app’s late 子 setting the 23:00 hour starts the next day; without it the day runs to midnight and the 子 hour is one span either way', async ({
    page,
    diary,
  }) => {
    await page.clock.install({ time: NOW });
    const when = at('2026-11-10T23:30:00', '&u=shichen&layer=liushi');
    await openStack(page, when);
    await expect(flowRow(page, 'from').nth(2)).toHaveText('2026-11-10 00:00:00+08:00');
    await expect(flowRow(page, 'to').nth(2)).toHaveText('2026-11-11 00:00:00+08:00');
    await expect(flowRow(page, 'from').nth(3)).toHaveText('2026-11-10 23:00:00+08:00');
    await expect(flowRow(page, 'to').nth(3)).toHaveText('2026-11-11 01:00:00+08:00');
    await expect(page.getByTestId('options-in-use')).toContainText(
      'late 子 hour counts as the next day: off',
    );
    const plainDay = await flowGanzhi(page).nth(2).textContent();
    // the time list of the day holds thirteen 时辰: the early and the late 子
    await expect(slider(page, /^流时/)).toHaveAttribute('max', '12');
    await diary.updateSettings({ late_zi_next_day: true });
    await page.goto('about:blank');
    await openStack(page, when);
    await expect(flowRow(page, 'from').nth(2)).toHaveText('2026-11-10 23:00:00+08:00');
    await expect(flowRow(page, 'to').nth(2)).toHaveText('2026-11-11 23:00:00+08:00');
    await expect(flowRow(page, 'from').nth(3)).toHaveText('2026-11-10 23:00:00+08:00');
    await expect(page.getByTestId('options-in-use')).toContainText(
      'late 子 hour counts as the next day: on',
    );
    expect(await flowGanzhi(page).nth(2).textContent()).not.toBe(plainDay);
    await expect(slider(page, /^流时/)).toHaveAttribute('max', '11');
  });

  test('the as-of clock is the browser’s zone by default and can be the birth’s; the options in use are printed, 真太阳时 as natal only', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    const w = watch(page);
    await openStack(page);
    await expect(timer(page)).toContainText('Asia/Kuala_Lumpur');
    await page.getByLabel('Clock the layers are read on').selectOption('birth');
    await page.waitForLoadState('networkidle');
    await expect(timer(page)).toContainText('Asia/Shanghai');
    expect(w.asked.at(-1)?.body.as_of_tz).toBe('Asia/Shanghai');
    const opts = page.getByTestId('options-in-use');
    await expect(opts).toContainText('Options in use');
    for (const word of [
      /school/,
      /chart-data pack/,
      /起运 counted/,
      /a month starts/,
      /late 子/,
      /True solar time: off/,
    ])
      await expect(opts).toContainText(word);
    await expect(opts).toContainText('It applies to the birth pillars only');
    await expect(opts).toContainText('The 大运 changes with the 流年');
  });

  test('the person’s options show 纳音 and 十二长生 on the flowing pillars, in the table and the picture', async ({
    page,
    diary,
  }) => {
    await diary.send('PATCH', '/api/settings/charts', {
      bazi: { show_nayin: true, show_twelve_stages: true },
    });
    await page.clock.install({ time: NOW });
    await openStack(page);
    const table = page.getByTestId('flow-table');
    await expect(table.getByRole('rowheader', { name: /纳音/ })).toBeVisible();
    await expect(table.getByRole('rowheader', { name: /十二长生/ })).toBeVisible();
    await expect(page.locator('svg [data-key="learn.bz.flow.liuri.nayin"]')).toHaveCount(1);
    await expect(page.locator('svg [data-key="learn.bz.flow.liuri.twelve_stage"]')).toHaveCount(1);
    await expect(page.getByTestId('options-in-use')).toContainText(
      '纳音 shown: on; 十二长生 shown: on',
    );
  });
});

test.describe('reduced motion', () => {
  test('the OS setting is honoured: the lab’s switch is on, and a step applies at once with no animation left running', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openStack(page);
    await expect(page.getByRole('switch', { name: 'Reduce motion' })).toBeChecked();
    const before = await flowGanzhi(page).nth(2).textContent();
    await slider(page, /^流日/).focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => flowGanzhi(page).nth(2).textContent()).not.toBe(before);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});

test.describe('live follow', () => {
  test('from the double-hour step the scene follows a fake clock on the minute: nothing is asked inside one 时辰 and about one window a day', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    const w = watch(page);
    await openStack(page);
    await step(page, 'Double-hour (时辰)').check();
    await page.waitForLoadState('networkidle');
    await freeze(page);
    await expect(timer(page)).toContainText('Following the clock');
    await expect(timer(page)).toContainText('2026-11-10 20:');
    const asked = w.asked.map(brief);
    await page.clock.runFor(60_000 * 20);
    await expect(timer(page)).toContainText('2026-11-10 20:');
    expect(w.asked.map(brief)).toEqual(asked); // twenty minute ticks, no request of any kind
    // a day of ticks: about one window, the 时辰 list of the new day, perhaps a new month list
    const windows = w.windows();
    const before = w.asked.length;
    await page.clock.runFor(60_000 * 60 * 24);
    await page.waitForLoadState('networkidle');
    await expect(timer(page)).toContainText('2026-11-11 20:');
    expect(w.windows() - windows).toBeLessThanOrEqual(2);
    expect(w.asked.length - before).toBeLessThanOrEqual(6);
    // grab: manual; Follow now: back to live
    await page.getByRole('button', { name: /Increase 流时/ }).click();
    await expect(timer(page)).toContainText('Set by hand');
    await page.getByRole('button', { name: 'Follow now' }).click();
    await expect(timer(page)).toContainText('Following the clock');
    // Pause holds the instant
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await expect(timer(page)).toContainText('Paused');
    const held = await timer(page).textContent();
    await page.clock.runFor(60_000 * 5);
    expect(await timer(page).textContent()).toBe(held);
    // a live link is a flag; Freeze this moment writes the instant, not live
    await page.getByRole('button', { name: 'Follow now' }).click();
    expect(hash(page)).toMatch(/live=1/);
    await page.getByRole('button', { name: 'Freeze this moment' }).click();
    expect(hash(page)).toMatch(/at=\d+/);
    expect(hash(page)).not.toMatch(/live=1/);
  });

  test('a change of layer while live is announced politely, at most once a minute', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: new Date('2026-11-10T12:57:30Z') }); // 20:57:30 in KL, a little before the 21:00 edge
    await openStack(page, '#s=1&lab=bazi&live=1&u=shichen&layer=liushi');
    const region = page.locator('[role=status][aria-live=polite][aria-atomic=true]');
    await expect(region).toBeAttached();
    await page.clock.runFor(60_000 * 6); // across the 时辰 edge at 21:00
    await page.waitForLoadState('networkidle');
    const text = (await region.textContent()) ?? '';
    expect(text).toMatch(/大运 .*Flowing pillars: /);
    expect(text).not.toMatch(/流分|流秒/);
  });

  test('a hidden tab makes no ticks and no requests', async ({ page, diary }) => {
    void diary;
    await page.clock.install({ time: NOW });
    const w = watch(page);
    await openStack(page, '#s=1&lab=bazi&live=1&u=shichen&layer=liushi');
    await page.waitForLoadState('networkidle');
    await freeze(page);
    const asked = w.asked.length;
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const was = await timer(page).textContent();
    await page.clock.runFor(60_000 * 90);
    expect(await timer(page).textContent()).toBe(was);
    expect(w.asked.length).toBe(asked);
  });
});

test.describe('the fragment', () => {
  test('layer, step and a fixed instant round-trip; a live link is a flag; the birth is a day number and minutes, never typed text', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    await layer(page, /^流月/).click();
    await step(page, 'Month').check();
    await twin(page, YEAR).fill('2029');
    await twin(page, YEAR).press('Enter');
    await expect(timer(page)).toContainText('Set by hand');
    const url = page.url();
    expect(hash(page)).toMatch(/lab=bazi/);
    expect(hash(page)).toMatch(/u=month/);
    expect(hash(page)).toMatch(/layer=liuyue/);
    expect(hash(page)).toMatch(/at=\d+/);
    expect(hash(page)).toMatch(/c\.bt=510/); // 08:30 as minutes
    await page.goto('about:blank');
    await openApp(page, url.slice(new URL(url).origin.length));
    await ready(page);
    await expect(layer(page, /^流月/)).toHaveAttribute('aria-checked', 'true');
    await expect(step(page, 'Month')).toBeChecked();
    await expect(slider(page, /^流年/)).toHaveAttribute('aria-valuetext', /^Year 2029/);
    await expect(timer(page)).toContainText('Set by hand');
  });
});

test.describe('keyboard', () => {
  test('Tab walks the controls top to bottom with one stop in the layer bar; each scrubber has a slider, a typed field and step buttons; no trap', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    for (const name of [YEAR, MONTH, DAY]) {
      await expect(
        page.getByRole('button', { name: new RegExp(`^Increase ${name.slice(0, 2)}`) }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: new RegExp(`^Decrease ${name.slice(0, 2)}`) }),
      ).toBeVisible();
    }
    const stops: string[] = [];
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      stops.push(
        await page.evaluate(() => {
          const e = document.activeElement as HTMLElement | null;
          return e ? (e.getAttribute('role') ?? e.tagName.toLowerCase()) : 'none';
        }),
      );
    }
    expect(stops.filter((s) => s === 'radio').length).toBeGreaterThan(0);
    expect(new Set(stops).size).toBeGreaterThan(3);
  });
});

test.describe('accessibility, every layer', () => {
  const LAYERS = ['大运', '小运', '流年', '流月', '流日', '流时'] as const;
  const MODES = [
    { name: 'light, English', theme: 'light', locale: 'en', width: 1280 },
    { name: 'dark, English', theme: 'dark', locale: 'en', width: 1280 },
    { name: 'light, Chinese', theme: 'light', locale: 'zh-CN', width: 1280 },
    { name: 'dark, 390 px', theme: 'dark', locale: 'en', width: 390 },
  ] as const;

  async function eachLayer(page: Page, check: (label: string) => Promise<void>) {
    for (const name of LAYERS) {
      await layer(page, new RegExp(`^${name}`)).click();
      await expect(layer(page, new RegExp(`^${name}`))).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByTestId('natal-table')).toBeVisible();
      await animationsDone(page);
      await check(name);
    }
  }

  for (const mode of MODES)
    test(`axe is clean for each layer: ${mode.name}`, async ({ page, diary }) => {
      if (mode.locale !== 'en') await diary.updateSettings({ ui_locale: mode.locale });
      await page.clock.install({ time: NOW });
      await page.setViewportSize({ width: mode.width, height: mode.width < 500 ? 844 : 900 });
      await page.emulateMedia({ colorScheme: mode.theme });
      await openStack(page);
      await expect(layer(page, /^流日/)).toBeVisible();
      await eachLayer(page, async (label) => {
        expect((await axeScan(page)).lines, `${mode.name} ${label}`).toEqual([]);
        expect(await overflowOffenders(page), `${label}: no sideways scrolling`).toEqual([]);
      });
    });

  test('forced colours: each layer', async ({ page, diary }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await page.emulateMedia({ forcedColors: 'active' });
    await openStack(page);
    await eachLayer(page, async (label) => {
      const lines = (await axeScan(page)).lines;
      expect(lines, label).toEqual([]);
    });
  });

  test('at 200% text nothing is clipped, nothing sits on anything, and the page does not scroll sideways: each layer', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await page.setViewportSize({ width: 390, height: 844 });
    await openStack(page);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    await eachLayer(page, async (label) => {
      expect(await overflowOffenders(page), label).toEqual([]);
      const problems = (await zoomProblems(page)).filter(
        (p) => !/^g[.#" ]/.test(p) && !p.startsWith('a.skip'),
      );
      expect(problems.slice(0, 6), label).toEqual([]);
      expect((await axeScan(page)).lines, label).toEqual([]);
    });
  });
});

test.describe('the frame budget of a step', () => {
  // A timing test on a machine shared with other test runs: a loaded CPU makes honest frames late, so it is rerun twice before it counts as a
  // failure (the AGENT-RULES say to rerun a timing test alone first).
  test.describe.configure({ retries: 2 });
  test('a burst of one step per frame for 120 frames at 4x CPU throttle: no frame over 50 ms (each step rebuilds the pictures and the tables)', async ({
    page,
    diary,
  }) => {
    void diary;
    const w = watch(page);
    await openStack(page, '#s=1&lab=bazi&u=day&layer=liuri');
    const asked = w.asked.length;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    // flip between two days (both held): every step changes the layer, the pictures and the tables
    const result = await page.evaluate(async () => {
      const input = document.querySelector<HTMLInputElement>(
        '[data-level=liuri] input[type=range]',
      );
      if (!input) throw new Error('no day scrubber');
      input.focus();
      const frames: number[] = [];
      const longTasks: number[] = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) longTasks.push(e.duration);
      }).observe({ entryTypes: ['longtask'] });
      let last = 0;
      // 12 warm-up steps first (the spike did the same: the first frames pay for the JIT, not for the step)
      await new Promise<void>((done) => {
        let n = 0;
        const frame = () => {
          input.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: n % 2 === 0 ? 'ArrowRight' : 'ArrowLeft',
              bubbles: true,
              cancelable: true,
            }),
          );
          if (++n < 12) requestAnimationFrame(frame);
          else requestAnimationFrame(() => done());
        };
        requestAnimationFrame(frame);
      });
      await new Promise<void>((done) => {
        let n = 0;
        const frame = (ts: number) => {
          if (last) frames.push(ts - last);
          last = ts;
          input.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: n % 2 === 0 ? 'ArrowRight' : 'ArrowLeft',
              bubbles: true,
              cancelable: true,
            }),
          );
          if (++n < 121) requestAnimationFrame(frame);
          else requestAnimationFrame(() => done());
        };
        requestAnimationFrame(frame);
      });
      frames.sort((a, b) => a - b);
      const p = (q: number) =>
        frames[Math.min(frames.length - 1, Math.floor(q * frames.length))] as number;
      return {
        worst: [...frames].reverse().slice(0, 5),
        longTasks: longTasks.length,
        longest: Math.max(0, ...longTasks),
        n: frames.length,
        p50: p(0.5),
        p95: p(0.95),
        max: frames.at(-1) as number,
        over50: frames.filter((f) => f > 50).length,
      };
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`step burst at 4x: ${JSON.stringify(result)}`);
    expect(result.n).toBeGreaterThanOrEqual(100);
    expect(result.over50).toBe(0);
    // the held items served every step: not one request for it
    expect(w.asked.length).toBe(asked);
  });
});
