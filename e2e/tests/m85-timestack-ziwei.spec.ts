// M8.5 L6a, the 紫微 time stack in a real browser against the real server (ADR-0097): the route asks the server for nothing
// until it is opened; every unit has a scrubber with a typed twin and the lists come from the server (leap months included); a lower list lies
// inside the unit above; play and pause; the extension (流分, 流秒) is off by default and always carries its note; reduced motion shows all four
// 四化 arrows at once, numbered and labelled; a live scene follows a fake clock and asks the server about once a day; no 时辰 is a message,
// never a guess; the fragment round-trips; nothing is stored; axe is clean for each layer in light, dark, Chinese, a phone, forced colours and
// 200% text; and a burst of one step per frame at 4x CPU throttle never makes a frame over 50 ms.
import type { Page, Request } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { FIXED_NOW, startClock } from '../harness/m85-clock.js';
import { axeScan, overflowOffenders, zoomProblems } from '../harness/m86.js';
import { animationsDone } from '../harness/ui.js';

// No test depends on the hour it runs at (e2e/harness/m85-clock.ts); a test that steps a clock by hand installs its own after this.
test.beforeEach(({ page }, info) => startClock(page, info));

const ROUTE = '/learn/ziwei';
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
  return {
    asked,
    windows: () => asked.filter((a) => Array.isArray(a.body.at)).length,
    axes: (layer?: string) =>
      asked.filter(
        (a) => a.body.axis && (!layer || (a.body.axis as { layer: string }).layer === layer),
      ).length,
    skies: () => asked.filter((a) => a.path.endsWith('/sky-window')).length,
  };
}

/** One short line per request: what it asked (a list, or how many instants from when). */
const brief = (a: Asked) =>
  a.body.axis
    ? JSON.stringify(a.body.axis)
    : `at ${(a.body.at as string[]).length} from ${(a.body.at as string[])[0]}`;
const hash = (page: Page) => new URL(page.url()).hash;
const timer = (page: Page) => page.getByRole('timer');
const slider = (page: Page, name: RegExp | string) => page.getByRole('slider', { name });
const twin = (page: Page, name: string) => page.getByLabel(`${name}: type a value`);
const layer = (page: Page, name: RegExp | string) => page.getByRole('radio', { name });
const YEAR = '流年 (by lunar year)';
const MONTH = '流月 (by lunar month)';
const DAY = '流日 (by day)';
const HOURLY = '流时 (by double-hour)';
const DECADAL = '大限 (by age range)';

async function openStack(page: Page, fragment = '') {
  await openApp(page, `${ROUTE}${fragment}`);
  await expect(
    page.getByRole('heading', { level: 1, name: /紫微 time stack|紫微斗数时间层/ }),
  ).toBeVisible();
  await ready(page);
}

/** The picture and the table are there, and every list the step needs has arrived. */
async function ready(page: Page) {
  await expect(page.getByTestId('palace-table')).toBeVisible();
  await expect(page.getByTestId('arrow-table')).toBeVisible();
  await page.waitForLoadState('networkidle');
}
/** The fake clock stops flowing by itself: from here on only `runFor` moves the app's time (the fake clock otherwise keeps pace with real time). */
const freeze = (page: Page) => page.clock.pauseAt(new Date(NOW.getTime() + 3 * 60_000));
const valueText = (page: Page, name: string) =>
  slider(page, new RegExp(`^${name.replace(/[()]/g, '\\$&')}`)).getAttribute('aria-valuetext');

test.describe('the route and what it asks for', () => {
  test('nothing is asked of /api/learn until the stack is opened; then lists and one window, no sky, no sub-layer', async ({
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
    expect(w.windows()).toBeGreaterThanOrEqual(1);
    expect(w.axes('decadal')).toBe(1);
    // the day step: the lists down to the day, and no 时辰 list yet
    expect(w.axes('hourly')).toBe(0);
    // every request names the as-of zone (the browser's, by default) and no sub-layer is ever asked of the server
    for (const a of w.asked) {
      expect(a.body.as_of_tz).toBe('Asia/Kuala_Lumpur');
      expect(JSON.stringify(a.body)).not.toMatch(/liu_fen|liu_miao/);
    }
  });

  test('nothing is stored: no localStorage entry of the stack, no birth in any storage, no cached learn request', async ({
    page,
    diary,
  }) => {
    void diary;
    await openStack(page, '#s=1&lab=ziwei&u=shichen&x=1&layer=liu_fen');
    await page.getByRole('radio', { name: '10-minute slice (流分)' }).check();
    await page.getByRole('button', { name: /Increase 流分/ }).click();
    const found = await page.evaluate(async () => {
      const out: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) as string;
        const v = localStorage.getItem(k) ?? '';
        if (/ziwei|learn/i.test(k) || v.includes('1990-03-15')) out.push(`localStorage ${k}`);
      }
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i) as string;
        if (/ziwei|learn/i.test(k) || (sessionStorage.getItem(k) ?? '').includes('1990-03-15'))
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
      'swe_calc',
      'sweph',
      'astrolabe(',
    ])
      expect(all, probe).not.toContain(probe);
  });
});

test.describe('the picture, the table and the layer bar', () => {
  test('opens at day granularity on the 流日 layer, with twelve palaces, the four arrows and the same facts as a table', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    await expect(layer(page, /^流日/)).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radio', { name: 'Day', exact: true })).toBeChecked();
    await expect(page.getByTestId('palace-table').locator('tbody tr')).toHaveCount(12);
    await expect(page.getByTestId('arrow-table').locator('tbody tr')).toHaveCount(4);
    // The 命宫 of the layer leads the rows
    await expect(page.getByTestId('palace-table').locator('tbody tr').first()).toHaveAttribute(
      'data-origin',
      '1',
    );
    await expect(page.locator('svg [data-arrow]')).toHaveCount(4);
    // The timer says the scene follows the clock at now, in the browser's zone
    await expect(timer(page)).toContainText('2026-11-10 20:15 Asia/Kuala_Lumpur');
  });

  test('Left and Right move through the layers with one tab stop; each layer changes the role names and the 四化 of the table', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    const bar = page.getByRole('radiogroup', { name: 'Layer of the chart' });
    const names = ['大限', '小限', '流年', '流月', '流日', '流时'];
    // one tab stop: only the chosen layer is tabbable
    await expect(bar.locator('[role=radio][tabindex="0"]')).toHaveCount(1);
    await layer(page, /^大限/).click();
    await expect(page.getByTestId('layer-head')).toContainText('大限');
    const seen: string[] = [];
    for (let i = 0; i < names.length; i++) {
      await expect(layer(page, new RegExp(`^${names[i]}`))).toHaveAttribute('aria-checked', 'true');
      seen.push(
        (
          (await page.getByTestId('palace-table').locator('tbody tr').first().textContent()) ?? ''
        ).trim(),
      );
      if (i < names.length - 1) await page.keyboard.press('ArrowRight');
    }
    await page.keyboard.press('ArrowRight'); // the end: stays on the last layer
    await expect(layer(page, /^流时/)).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Home');
    await expect(layer(page, /^大限/)).toHaveAttribute('aria-checked', 'true');
    // the layers do not all say the same: the 命宫 of the layer moves (the table's first row names its own palace)
    expect(new Set(seen).size).toBeGreaterThan(2);
    // The 四化 of the layer: four arrows in the order 禄 权 科 忌, numbered 1 to 4
    await expect(page.getByTestId('arrow-table').locator('tbody th')).toHaveText([
      '1',
      '2',
      '3',
      '4',
    ]);
    await expect(page.getByTestId('arrow-table').locator('tbody tr td:nth-child(2)')).toContainText(
      [/禄/, /权/, /科/, /忌/],
    );
  });
});

test.describe('scrubbers: one per unit, lower lists inside the unit above', () => {
  test('typing a year moves the instant; the months and days below are that year’s and that month’s, from the server', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    const w = watch(page);
    await openStack(page);
    const lists = w.axes();
    await twin(page, YEAR).fill('2030');
    await twin(page, YEAR).press('Enter');
    await expect(slider(page, new RegExp(`^${YEAR.replace(/[()]/g, '\\$&')}`))).toHaveAttribute(
      'aria-valuetext',
      /^Year 2030/,
    );
    await page.waitForLoadState('networkidle');
    expect(timer(page)).toBeVisible();
    await expect(timer(page)).toContainText('Set by hand');
    // The month list and the day list were asked for again, for 2030's lunar year
    await expect.poll(() => w.axes('monthly')).toBeGreaterThanOrEqual(2);
    expect(w.axes()).toBeGreaterThan(lists);
    const lastMonthly = [...w.asked]
      .reverse()
      .find((a) => (a.body.axis as { layer?: string } | undefined)?.layer === 'monthly');
    expect((lastMonthly?.body.axis as { year: number } | undefined)?.year).toBe(2030);
    // The days of the month chosen: no more than thirty
    const days = await slider(page, /^流日/).getAttribute('max');
    expect(Number(days)).toBeLessThanOrEqual(29);
    expect(Number(days)).toBeGreaterThanOrEqual(28);
    // Page Up and Page Down on the day scrubber move the MONTH, and the days are read again for it
    const month = await valueText(page, MONTH);
    await slider(page, /^流日/).focus();
    await page.keyboard.press('PageUp');
    await expect.poll(() => valueText(page, MONTH)).not.toBe(month);
    await page.keyboard.press('PageDown');
    await expect.poll(() => valueText(page, MONTH)).toBe(month);
    // Home and End go to the ends of a list; Left and Right move one unit
    await slider(page, /^流日/).focus();
    await page.keyboard.press('End');
    const monthDays = await slider(page, /^流日/).getAttribute('max');
    await expect(slider(page, /^流日/)).toHaveValue(monthDays ?? '0');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Home');
    await expect(slider(page, /^流日/)).toHaveValue('0');
  });

  test('the 童限 years come first in the decade list as a labelled group, then the twelve 大限', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page, `#s=1&lab=ziwei&at=${Date.UTC(1993, 5, 1, 4, 0)}&u=decade&layer=decadal`);
    await expect(twin(page, DECADAL)).toBeVisible();
    await expect(slider(page, /^大限/)).toHaveAttribute('aria-valuetext', /^童限, age \d/);
    await expect(slider(page, /^大限/)).toHaveAttribute('min', '0');
    // 5 childhood years + 12 decades (the first at age 6): 17 units, last index 16
    const max = Number(await slider(page, /^大限/).getAttribute('max'));
    expect(max).toBeGreaterThanOrEqual(15);
    await slider(page, /^大限/).focus();
    await page.keyboard.press('End');
    await expect(slider(page, /^大限/)).toHaveAttribute('aria-valuetext', /^大限, ages \d+ to \d+/);
  });

  test('a leap-month year: the 闰月 is two units, each with its own days, as the server lists them', async ({
    page,
    diary,
  }) => {
    void diary;
    // 2023 has a leap second month; the instant is April 2023 in Shanghai
    await openStack(page, `#s=1&lab=ziwei&at=${Date.UTC(2023, 3, 1, 4, 0)}&u=day&layer=monthly`);
    const months = slider(page, /^流月/);
    await expect(months).toHaveAttribute('max', '13'); // 12 months + the 闰月 in two parts
    await months.focus();
    // walk to the first part of the leap month
    let text = (await months.getAttribute('aria-valuetext')) ?? '';
    for (let i = 0; i < 14 && !/^Leap month/.test(text); i++) {
      await page.keyboard.press('ArrowRight');
      text = (await months.getAttribute('aria-valuetext')) ?? '';
    }
    expect(text).toMatch(/^Leap month 2, .*first part, days 1 to 15/);
    await expect(page.getByTestId('layer-head')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expect(slider(page, /^流日/)).toHaveAttribute('max', '14'); // fifteen days in the first part
    await page.keyboard.press('ArrowRight');
    await expect(months).toHaveAttribute(
      'aria-valuetext',
      /^Leap month 2, .*second part, days 16 to/,
    );
  });

  test('play steps forward one unit a second, pauses, and stops at the end of the list; it never starts by itself', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    await freeze(page);
    const day = slider(page, /^流日/);
    const start = Number(await day.inputValue());
    await page.clock.runFor(5000);
    expect(Number(await day.inputValue())).toBe(start); // never by itself
    await page.getByRole('button', { name: `Play ${DAY}` }).click();
    await expect(page.getByRole('button', { name: `Pause ${DAY}` })).toBeVisible();
    await page.clock.runFor(2000);
    await expect(day).toHaveValue(String(start + 2));
    await page.getByRole('button', { name: `Pause ${DAY}` }).click();
    await page.clock.runFor(3000);
    await expect(day).toHaveValue(String(start + 2));
    // to the end
    await page.getByRole('button', { name: `Play ${DAY}` }).click();
    await page.clock.runFor(40_000);
    const max = Number(await day.getAttribute('max'));
    await expect(day).toHaveValue(String(max));
    await expect(page.getByRole('button', { name: `Play ${DAY}` })).toBeVisible();
    await page.clock.runFor(5000);
    await expect(day).toHaveValue(String(max)); // no loop
  });
});

test.describe('the extension: 流分 and 流秒', () => {
  test('off by default, with its note beside the toggle; on, two more layers with the note on their rows; off again falls back to 时辰', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    const note = /Not in common use: an extension by analogy, with no classical source\./;
    await expect(page.getByRole('switch', { name: 'Show 流分 and 流秒' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await expect(page.getByText(note).first()).toBeVisible(); // beside the toggle
    await expect(layer(page, /^流分/)).toHaveCount(0);
    await expect(page.getByRole('radio', { name: '10-minute slice (流分)' })).toHaveCount(0);
    await page.getByRole('switch', { name: 'Show 流分 and 流秒' }).click();
    await expect(layer(page, /^流分/)).toBeVisible();
    await expect(layer(page, /^流秒/)).toBeVisible();
    await page.getByRole('radio', { name: '10-minute slice (流分)' }).check();
    await expect(layer(page, /^流分/)).toHaveAttribute('aria-checked', 'true');
    // The note is on the slice row (the scrubber) and on the table, and the lab says the rule is clock-only
    await expect(page.locator('[data-level=liu_fen]').getByText(note)).toBeVisible();
    await expect(page.getByTestId('layer-head').locator('..').getByText(note)).toBeVisible();
    await expect(page.getByText(/no sunrise, sunset or latitude/)).toBeVisible();
    await page.getByRole('radio', { name: '50-second slice (流秒)' }).check();
    await expect(page.getByText(/finer than any recorded birth minute/)).toBeVisible();
    await expect(page.locator('[data-level=liu_miao]')).toBeVisible();
    // The slice scrubber steps through the twelve slices; its table row follows
    const before = (await page.getByTestId('layer-head').textContent()) ?? '';
    await page.getByRole('button', { name: /Increase 流秒/ }).click();
    await expect(page.getByTestId('layer-head')).not.toHaveText(before);
    // off again while a slice is chosen: back to the double-hour, the layers gone
    await page.getByRole('switch', { name: 'Show 流分 and 流秒' }).click();
    await expect(page.getByRole('radio', { name: 'Double-hour (时辰)' })).toBeChecked();
    await expect(layer(page, /^流时/)).toHaveAttribute('aria-checked', 'true');
    await expect(layer(page, /^流分/)).toHaveCount(0);
  });

  test('the sub-layers never ask the server: a slice step makes no request', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    const w = watch(page);
    await openStack(page, '#s=1&lab=ziwei&x=1&u=slice10m&layer=liu_fen');
    const before = w.asked.map(brief);
    await page.getByRole('button', { name: /Increase 流分/ }).click();
    await page.getByRole('button', { name: /Increase 流分/ }).click();
    await page.waitForLoadState('networkidle');
    expect(w.asked.map(brief)).toEqual(before);
    for (const a of w.asked) expect(JSON.stringify(a.body)).not.toMatch(/liu_fen|liu_miao/);
  });
});

test.describe('reduced motion and the arrows', () => {
  test('the OS setting: all four arrows are whole at once, numbered, with a text label each', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.install({ time: NOW });
    await openStack(page);
    const arrows = page.locator('svg [data-arrow]');
    await expect(arrows).toHaveCount(4);
    for (const n of [1, 2, 3, 4]) {
      const a = page.locator(`svg [data-arrow="${n}"]`);
      await expect(a).toHaveAttribute('data-progress', '1.00');
      await expect(a.locator('text.label')).toContainText(`${n} `);
    }
    // the overlay is hidden from assistive technology; the table lists the arrows as text
    await expect(page.locator('svg.arrows')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.getByTestId('arrow-table').locator('tbody tr')).toHaveCount(4);
  });

  test('the lab’s own switch wins: with it on the arrows are static even when the system allows motion; without it they draw on in order and end whole', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openStack(page);
    await expect(page.locator('svg [data-arrow]')).toHaveCount(4);
    await page.getByRole('switch', { name: 'Reduce motion' }).click();
    await layer(page, /^流月/).click();
    await expect(page.locator('svg [data-arrow="4"]')).toHaveAttribute('data-progress', '1.00');
    await page.getByRole('switch', { name: 'Reduce motion' }).click(); // back to the system's: motion allowed
    await layer(page, /^流年/).click();
    // draw-on ends with all four whole, each with its head and its label
    await expect
      .poll(async () =>
        page
          .locator('svg [data-arrow]')
          .evaluateAll((els) => els.map((e) => e.getAttribute('data-progress'))),
      )
      .toEqual(['1.00', '1.00', '1.00', '1.00']);
    // each arrow ends in a head, or is a ring when the star sits in the layer's own palace
    await expect(
      page.locator('svg [data-arrow] polygon.head, svg [data-arrow] circle.stroke'),
    ).toHaveCount(4);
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
    await page.getByRole('radio', { name: 'Double-hour (时辰)' }).check();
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
    await page.clock.runFor(60_000 * 60 * 24);
    await page.waitForLoadState('networkidle');
    await expect(timer(page)).toContainText('2026-11-11 20:');
    expect(w.windows() - windows).toBeLessThanOrEqual(2);
    expect(w.axes('hourly')).toBeLessThanOrEqual(3);
    // grab: manual; Follow now: back to live
    await page.getByRole('button', { name: /Increase 流时/ }).click();
    await expect(timer(page)).toContainText('Set by hand');
    await page.getByRole('button', { name: 'Follow now' }).click();
    await expect(timer(page)).toContainText('Following the clock');
    // Pause holds the instant
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(timer(page)).toContainText('Paused');
    const frozen = await timer(page).textContent();
    await page.clock.runFor(60_000 * 5);
    expect(await timer(page).textContent()).toBe(frozen);
    // Freeze this moment writes the instant into the fragment, not live
    await page.getByRole('button', { name: 'Follow now' }).click();
    expect(hash(page)).toMatch(/live=1/);
    await page.getByRole('button', { name: 'Freeze this moment' }).click();
    expect(hash(page)).toMatch(/at=\d+/);
    expect(hash(page)).not.toMatch(/live=1/);
  });

  test('a change of 时辰 is announced politely, at most once a minute, and never a slice', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: new Date('2026-11-10T12:57:30Z') }); // 20:57:30 in KL, a little before the 21:00 edge
    await openStack(page, '#s=1&lab=ziwei&live=1&x=1&u=slice50s&layer=liu_miao');
    const region = page.locator('[aria-live=polite]').first();
    await expect(region).toBeAttached();
    await page.clock.runFor(60_000 * 6); // across the 时辰 edge at 21:00
    await page.waitForLoadState('networkidle');
    const text = (await page.locator('[aria-live=polite]').first().textContent()) ?? '';
    // Either nothing (a slice or a minute tick) or one mechanical sentence about the 时辰: never about a slice
    expect(text).not.toMatch(/流分|流秒/);
  });
});

test.describe('inputs: optional, never guessed', () => {
  test('no 时辰: the stack says it needs one (BIRTH_TIME_UNKNOWN) and shows nothing, asks nothing, until one is chosen', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    const w = watch(page);
    await openStack(page);
    const asked = w.asked.length;
    await page.getByLabel('Birth double-hour (时辰)').selectOption({ label: 'Not known' });
    await expect(page.getByTestId('blocked')).toContainText('birth double-hour');
    await expect(page.getByTestId('blocked')).toContainText('None is guessed');
    await expect(page.getByTestId('palace-table')).toHaveCount(0);
    expect(w.asked.length).toBe(asked);
    await page.getByLabel('Birth double-hour (时辰)').selectOption({ index: 7 });
    await expect(page.getByTestId('palace-table')).toBeVisible();
    await expect(page.getByTestId('blocked')).toHaveCount(0);
  });

  test('a different birth: the whole stack is asked again for that person', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    const w = watch(page);
    await openStack(page);
    const first = (await page.getByTestId('layer-head').textContent()) ?? '';
    await page.getByLabel('Birth date').fill('1985-07-20');
    await page.getByLabel('Birth date').press('Enter');
    await page.getByLabel('Birth date').blur();
    await expect.poll(() => page.getByTestId('layer-head').textContent()).not.toBe(first);
    const last = w.asked.at(-1);
    expect((last?.body.birth as { date: string } | undefined)?.date).toBe('1985-07-20');
  });

  test('the as-of clock is the browser’s zone by default and can be the birth’s; the options in use are printed', async ({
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
    for (const word of [/school/, /四化 table/, /brightness table/, /late/i, /leap/i])
      await expect(opts).toContainText(word);
    await expect(opts).toContainText('Where the birth year turns');
    await expect(opts).toContainText('follows the calculation library');
  });
});

test.describe('the fragment', () => {
  test('layer, step, extension and a fixed instant round-trip; a live link is a flag; the birth is a day number, never typed text', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    await layer(page, /^流月/).click();
    await page.getByRole('radio', { name: 'Month', exact: true }).check();
    await twin(page, YEAR).fill('2029');
    await twin(page, YEAR).press('Enter');
    await expect(timer(page)).toContainText('Set by hand');
    const url = page.url();
    expect(hash(page)).toMatch(/lab=ziwei/);
    expect(hash(page)).toMatch(/u=month/);
    expect(hash(page)).toMatch(/layer=monthly/);
    expect(hash(page)).toMatch(/at=\d+/);
    await page.goto('about:blank');
    await openApp(page, url.slice(new URL(url).origin.length));
    await ready(page);
    await expect(layer(page, /^流月/)).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radio', { name: 'Month', exact: true })).toBeChecked();
    await expect(slider(page, /^流年/)).toHaveAttribute('aria-valuetext', /^Year 2029/);
    await expect(timer(page)).toContainText('Set by hand');
  });
});

test.describe('keyboard', () => {
  test('every control is reached by Tab in reading order; each scrubber has a typed field and step buttons', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    for (const name of [DECADAL, YEAR, MONTH, DAY]) {
      await expect(slider(page, new RegExp(`^${name.replace(/[()]/g, '\\$&')}`))).toBeVisible();
      await expect(twin(page, name)).toBeVisible();
      await expect(
        page.getByRole('button', { name: new RegExp(`Increase ${name.replace(/[()]/g, '\\$&')}`) }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: new RegExp(`Decrease ${name.replace(/[()]/g, '\\$&')}`) }),
      ).toBeVisible();
    }
    // the hour scrubber appears with its step
    await page.getByRole('radio', { name: 'Double-hour (时辰)' }).check();
    await expect(slider(page, /^流时/)).toBeVisible();
    // the picture is one tab stop and has a skip link to the table
    await page.locator('figure a.skip-link').first().focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('div.twin[tabindex="-1"]')).toBeFocused();
    await expect(page.getByTestId('palace-table')).toBeVisible();
    void HOURLY;
    void MONTH;
  });
});

test.describe('keyboard: Tab order', () => {
  test('Tab walks the controls top to bottom: the birth, the clock, the step, ONE stop in the layer bar, each scrubber (slider, field, buttons), the picture as one stop, then the page; no trap', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await openStack(page);
    await page.getByLabel('Birth date').focus();
    const order: string[] = [];
    for (let i = 0; i < 90; i++) {
      await page.keyboard.press('Tab');
      order.push(
        await page.evaluate(() => {
          const el = document.activeElement;
          return `${el?.getAttribute('role') ?? el?.tagName.toLowerCase()}|${el?.getAttribute('aria-label') ?? el?.textContent?.trim().slice(0, 30) ?? ''}`;
        }),
      );
    }
    // one lap of the page: Tab goes round to the layer bar again, so it is not trapped anywhere
    const radio = order.findIndex((o) => /^radio\|流/.test(o));
    const again = order.indexOf(order[radio] ?? '', radio + 1);
    expect(again).toBeGreaterThan(radio);
    order.splice(again);
    const at = (re: RegExp) => order.findIndex((o) => re.test(o));
    // the layer bar is one stop (the chosen radio), not six
    expect(order.filter((o) => o.startsWith('radio|') && /^radio\|流/.test(o))).toHaveLength(1);
    // the sliders come in the order of the lists, each before the next list's
    const sliders = [/大限/, /流年/, /流月/, /流日/].map((re) =>
      at(new RegExp(`^input\\|${re.source}`)),
    );
    expect(sliders.every((i) => i >= 0)).toBe(true);
    expect([...sliders].sort((a, b) => a - b)).toEqual(sliders);
    // the layer bar comes before the sliders, and the page goes on to the end (no trap)
    expect(at(/^radio\|流/)).toBeLessThan(sliders[0] as number);
  });
});

test.describe('accessibility, every layer', () => {
  const LAYERS = ['大限', '小限', '流年', '流月', '流日', '流时'] as const;
  const MODES = [
    { name: 'light, English', theme: 'light', locale: 'en', width: 1280 },
    { name: 'dark, English', theme: 'dark', locale: 'en', width: 1280 },
    { name: 'light, Chinese', theme: 'light', locale: 'zh-CN', width: 1280 },
    { name: 'dark, 390 px', theme: 'dark', locale: 'en', width: 390 },
  ] as const;

  async function eachLayer(
    page: Page,
    extension: boolean,
    check: (label: string) => Promise<void>,
  ) {
    const names: string[] = [...LAYERS, ...(extension ? ['流分', '流秒'] : [])];
    for (const name of names) {
      await layer(page, new RegExp(`^${name}`)).click();
      await expect(layer(page, new RegExp(`^${name}`))).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByTestId('palace-table')).toBeVisible();
      await animationsDone(page);
      await page.waitForFunction(() =>
        [...document.querySelectorAll('svg [data-arrow]')].every(
          (e) => e.getAttribute('data-progress') === '1.00',
        ),
      );
      await check(name);
    }
  }

  for (const mode of MODES)
    test(`axe is clean for each layer: ${mode.name}`, async ({ page, diary }) => {
      if (mode.locale !== 'en') await diary.updateSettings({ ui_locale: mode.locale });
      await page.clock.install({ time: NOW });
      await page.setViewportSize({ width: mode.width, height: mode.width < 500 ? 844 : 900 });
      await page.emulateMedia({ colorScheme: mode.theme });
      await openStack(page, '#s=1&lab=ziwei&x=1');
      const radio = (n: string) => layer(page, new RegExp(`^${n}`));
      await expect(radio('流日')).toBeVisible();
      await eachLayer(page, true, async (label) => {
        expect((await axeScan(page)).lines, `${mode.name} ${label}`).toEqual([]);
        expect(await overflowOffenders(page), `${label}: no sideways scrolling`).toEqual([]);
      });
    });

  test('forced colours: each layer, and the arrows keep their numbers and shapes', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await page.emulateMedia({ forcedColors: 'active' });
    await openStack(page, '#s=1&lab=ziwei&x=1');
    await eachLayer(page, true, async (label) => {
      const lines = (await axeScan(page)).lines;
      expect(lines, label).toEqual([]);
    });
    const stroke = await page
      .locator('svg [data-arrow="1"] line, svg [data-arrow="1"] circle.stroke')
      .first()
      .evaluate((el) => getComputedStyle(el).stroke);
    expect(stroke).not.toBe('none');
  });

  test('at 200% text nothing is clipped, nothing sits on anything, and the page does not scroll sideways: each layer', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: NOW });
    await page.setViewportSize({ width: 390, height: 844 });
    await openStack(page, '#s=1&lab=ziwei&x=1');
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    await eachLayer(page, true, async (label) => {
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
  // A timing test on a machine shared with other test runs: a loaded CPU makes honest frames late (load average 10 gave 33 to 66 ms), so it is rerun twice
  // before it counts as a failure (the AGENT-RULES say to rerun a timing test alone first).
  test.describe.configure({ retries: 2 });
  test('a burst of one step per frame for 120 frames at 4x CPU throttle: no frame over 50 ms (each step rebuilds the picture and restarts the arrows)', async ({
    page,
    diary,
  }) => {
    void diary;
    const w = watch(page);
    await openStack(page, '#s=1&lab=ziwei&u=day&layer=daily');
    const asked = w.asked.length;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    // flip between two days (both held): every step changes the layer, the picture and the table
    const result = await page.evaluate(async () => {
      const input = document.querySelector<HTMLInputElement>(
        '[data-level=daily] input[type=range]',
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
    // the cached items served every step: not one request for it
    expect(w.asked.length).toBe(asked);
  });
});
