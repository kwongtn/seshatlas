// M8.5 L4, the learners' controls kit in a real browser (ADR-0092). The kit has no route yet, so it is mounted on a harness page
// (apps/web/src/lib/learn/harness) that this spec builds on its own into a temp folder and serves from a tiny static server. The
// harness is never part of the app's build; the first test proves that by scanning the production build.
// Then: axe in light and dark, English and Chinese, 390 px, forced colours and 200% text; 44 px targets; the real keyboard on the
// native range (Page Up is a unit, not the browser's 10%); the live clock on Playwright's fake clock (cadence, Pause, a grabbed
// control, Follow now, a hidden tab); reduced motion in both directions; nothing leaves the page.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { startClock } from '../harness/m85-clock.js';
import { axeScan, overflowOffenders, zoomProblems } from '../harness/m86.js';
import { REPO, WEB_BUILD } from '../harness/paths.js';
import { animationsDone } from '../harness/ui.js';

// No test depends on the hour it runs at (e2e/harness/m85-clock.ts); a test that steps a clock by hand installs its own after this.
test.beforeEach(({ page }, info) => startClock(page, info));

const MARKER = 'LEARN-HARNESS-ONLY';
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

let dir = '';
let server: Server;
let origin = '';

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'learn-harness-'));
  execFileSync(
    'corepack',
    [
      'pnpm',
      '--filter',
      '@seshatlas/web',
      'exec',
      'vite',
      'build',
      '--config',
      'src/lib/learn/harness/vite.config.ts',
      '--outDir',
      dir,
      '--emptyOutDir',
    ],
    { cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'] },
  );
  server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    const file = join(dir, path === '/' ? 'index.html' : path.replace(/\.\.+/g, ''));
    try {
      if (!statSync(file).isFile()) throw new Error('not a file');
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      res.end(readFileSync(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  origin = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => server?.close(() => resolve()));
  if (dir) rmSync(dir, { recursive: true, force: true });
});

function filesUnder(root: string): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filesUnder(join(root, e.name)) : [join(root, e.name)],
  );
}

/** Opens the harness and watches the page: any console error, uncaught error, foreign request or API call fails the test. */
async function open(page: Page, query = '') {
  const problems: string[] = [];
  const requests: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`error: ${e.message}`));
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(`${origin}/${query}`);
  await expect(page.getByRole('heading', { name: 'Axes' })).toBeVisible();
  return {
    done() {
      expect(problems).toEqual([]);
      // P7: only the harness's own files were fetched; nothing went to /api or anywhere else.
      expect(requests.filter((u) => !u.startsWith(origin) && !u.startsWith('data:'))).toEqual([]);
      expect(requests.filter((u) => new URL(u).pathname.startsWith('/api'))).toEqual([]);
    },
  };
}

const out = (page: Page, id: string) => page.locator(`#${id}`);
const value = async (page: Page, id: string) => Number(await out(page, id).textContent());
const latitude = (page: Page) => page.getByRole('slider', { name: /^Latitude/ });

async function clean(page: Page, label: string) {
  await animationsDone(page);
  expect.soft((await axeScan(page)).lines, label).toEqual([]);
}

test('the harness is not part of the production build', () => {
  // Nothing in the app imports it, so the build cannot hold it: the marker text, the page title and the file name are absent.
  const files = filesUnder(WEB_BUILD);
  expect(files.length).toBeGreaterThan(20);
  const found = files
    .filter((f) => /\.(?:js|css|html|json|webmanifest)$/.test(f))
    .filter((f) => {
      const text = readFileSync(f, 'utf8');
      return text.includes(MARKER) || text.includes('Controls kit harness');
    });
  expect(found).toEqual([]);
  expect(files.filter((f) => /harness/i.test(f.slice(WEB_BUILD.length)))).toEqual([]);
});

const MODES = [
  { name: 'light, English, desktop', query: '?theme=light', width: 1280 },
  { name: 'dark, English, desktop', query: '?theme=dark', width: 1280 },
  { name: 'light, Chinese', query: '?theme=light&lang=zh-CN', width: 1280 },
  { name: 'dark, Chinese', query: '?theme=dark&lang=zh-CN', width: 1280 },
  { name: 'light, 390 px', query: '?theme=light', width: 390 },
  { name: 'dark, 390 px', query: '?theme=dark&lang=zh-CN', width: 390 },
] as const;

for (const mode of MODES) {
  test(`axe is clean, also with a refusal and the finer layers showing: ${mode.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: mode.width, height: mode.width < 500 ? 844 : 900 });
    const watch = await open(page, mode.query);
    await clean(page, 'at rest');
    // The finer layers on (the note and two more units) and a refused typed value.
    await page.getByRole('switch').first().click();
    const twin = page.getByRole('textbox').first();
    await twin.fill('999');
    await twin.press('Enter');
    await expect(twin).toHaveAttribute('aria-invalid', 'true');
    await clean(page, 'extension on, refusal showing');
    expect(await overflowOffenders(page), 'no sideways scrolling').toEqual([]);
    watch.done();
  });
}

test('axe is clean in forced colours, and the controls keep a visible edge', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  const watch = await open(page, '?theme=light');
  await clean(page, 'forced colours');
  const edge = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).borderTopColor);
  expect(await edge('input[type="text"]'), 'the twin field keeps a border').not.toBe(
    'rgba(0, 0, 0, 0)',
  );
  expect(await edge('button'), 'a button keeps a border').not.toBe('rgba(0, 0, 0, 0)');
  watch.done();
});

test('at 200% text nothing is clipped, nothing sits on anything, and the page does not scroll sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const watch = await open(page, '?theme=light');
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  expect(await overflowOffenders(page)).toEqual([]);
  expect(await zoomProblems(page)).toEqual([]);
  await clean(page, '200% text');
  watch.done();
});

for (const width of [1280, 390]) {
  test(`every control is at least 44 px (${width} px wide)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const watch = await open(page, '?theme=light');
    const small = await page.evaluate(() => {
      const found: string[] = [];
      const targets = document.querySelectorAll<HTMLElement>(
        'main button, main input:not([type=radio]), main label:has(input[type=radio]), main select',
      );
      for (const el of targets) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const name =
          el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30) ?? el.tagName;
        // A switch is a 44 px tall row; the track inside it is only the picture.
        if (r.height < 43.5) found.push(`${name}: ${Math.round(r.width)}x${Math.round(r.height)}`);
        if (el.tagName === 'BUTTON' && r.width < 43.5)
          found.push(`${name}: ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      return found;
    });
    expect(small).toEqual([]);
    watch.done();
  });
}

test.describe('the real keyboard', () => {
  test("Arrow is one unit, Page Up and Page Down the next larger unit, Home and End the ends; never the browser's 10%", async ({
    page,
  }) => {
    const watch = await open(page);
    await latitude(page).focus();
    await page.keyboard.press('ArrowRight');
    expect(await value(page, 'lat-out')).toBe(51.6);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    expect(await value(page, 'lat-out')).toBe(51.4);
    // 10% of a 180-degree range is 18; the page step is 1.
    await page.keyboard.press('PageUp');
    expect(await value(page, 'lat-out')).toBe(52.4);
    await page.keyboard.press('PageDown');
    await page.keyboard.press('PageDown');
    expect(await value(page, 'lat-out')).toBe(50.4);
    await page.keyboard.press('Home');
    expect(await value(page, 'lat-out')).toBe(-90);
    await page.keyboard.press('End');
    expect(await value(page, 'lat-out')).toBe(90);
    await page.keyboard.press('ArrowRight');
    expect(await value(page, 'lat-out')).toBe(90);
    await expect(latitude(page)).toHaveAttribute('aria-valuetext', '90 degrees north');
    expect(await value(page, 'grabs')).toBe(9);
    watch.done();
  });

  test('a held key repeats one unit at a time', async ({ page }) => {
    const watch = await open(page);
    await latitude(page).focus();
    await page.keyboard.down('ArrowRight');
    for (let i = 0; i < 4; i++) await page.keyboard.down('ArrowRight'); // auto-repeat
    await page.keyboard.up('ArrowRight');
    expect(await value(page, 'lat-out')).toBeCloseTo(52, 5);
    watch.done();
  });

  test('every way to move a value works without dragging: buttons, typing, the date and time fields', async ({
    page,
  }) => {
    const watch = await open(page);
    await page.getByRole('button', { name: /^Increase Latitude/ }).click();
    expect(await value(page, 'lat-out')).toBe(51.6);
    await page.getByRole('button', { name: /^Decrease Latitude/ }).click();
    await page.getByRole('button', { name: /^Decrease Latitude/ }).click();
    expect(await value(page, 'lat-out')).toBe(51.4);
    const twin = page.getByRole('textbox', { name: 'Latitude: type a value' });
    await twin.fill('-33,9');
    await twin.press('Enter');
    expect(await value(page, 'lat-out')).toBe(-33.9);
    await twin.fill('120');
    await twin.press('Enter');
    await expect(page.getByText('Enter a value from -90 to 90.')).toBeVisible();
    expect(await value(page, 'lat-out')).toBe(-33.9);
    const date = page.locator('input[type="date"]');
    await date.fill('2024-02-29');
    expect(await value(page, 'day-out')).toBe(19782);
    const time = page.locator('input[type="time"]');
    await time.fill('09:30');
    expect(await value(page, 'min-out')).toBe(570);
    watch.done();
  });

  test('Tab order follows the picture: minus, slider, plus, typed value, play', async ({
    page,
    browserName,
  }) => {
    // Safari does not Tab to buttons unless the OS setting for full keyboard access is on (as on every page).
    test.skip(browserName === 'webkit', 'WebKit skips buttons when Tabbing by default');
    const watch = await open(page);
    await page.getByRole('button', { name: /^Decrease Latitude/ }).focus();
    const names: string[] = [];
    for (let i = 0; i < 5; i++) {
      names.push(
        await page.evaluate(() => {
          const el = document.activeElement as HTMLInputElement | null;
          return el?.getAttribute('aria-label') ?? el?.labels?.[0]?.textContent?.trim() ?? '';
        }),
      );
      await page.keyboard.press('Tab');
    }
    expect(names).toEqual([
      'Decrease Latitude by 0.1 degree',
      'Latitude, in degrees, from -90 to 90',
      'Increase Latitude by 0.1 degree',
      'Latitude: type a value',
      'Play Latitude',
    ]);
    watch.done();
  });

  test('Play is a button, becomes Pause, and the play stops at the end of the range', async ({
    page,
  }) => {
    const watch = await open(page);
    await page.getByRole('slider', { name: /^Latitude/ }).focus();
    await page.keyboard.press('End');
    const play = page.getByRole('button', { name: 'Play Latitude' });
    await expect(play).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Home');
    await play.click();
    await expect(page.getByRole('button', { name: 'Pause Latitude' })).toHaveText('Pause');
    await page.getByRole('button', { name: 'Pause Latitude' }).click();
    await expect(page.getByRole('button', { name: 'Play Latitude' })).toHaveText('Play');
    watch.done();
  });
});

test.describe('granularity', () => {
  test('the finer layers are off by default, say what they are, and fall back to 时辰 when switched off', async ({
    page,
  }) => {
    const watch = await open(page);
    const toggle = page.getByRole('switch', { name: 'Show 流分 and 流秒' });
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(
      page.getByText(
        'Not in common use: an extension by analogy, with no classical source. It shows how the rule repeats; it is not a claim that it is valid or invalid.',
      ),
    ).toBeVisible();
    await expect(page.getByRole('radio', { name: /流分/ })).toHaveCount(0);
    await toggle.click();
    await page.getByRole('radio', { name: '50-second slice (流秒)' }).check();
    await expect(out(page, 'unit-out')).toHaveText('slice50s');
    await toggle.click();
    await expect(out(page, 'unit-out')).toHaveText('shichen');
    await expect(page.getByRole('radio', { name: /流秒/ })).toHaveCount(0);
    // The group is one tab stop; the arrows move through it.
    await page.getByRole('radio', { name: 'Day' }).check();
    await page.getByRole('radio', { name: 'Day' }).focus(); // Safari does not focus a radio on click
    await page.keyboard.press('ArrowLeft');
    await expect(out(page, 'unit-out')).toHaveText('month');
    watch.done();
  });
});

test.describe('live follow on a fake clock', () => {
  const START = new Date('2027-01-15T08:00:07.500Z');
  /** The page's clock stands still at `at` until the test runs it (`runFor`): no real time leaks into the values. */
  async function frozenAt(page: Page, at: Date) {
    await page.clock.install({ time: at.getTime() - 5_000 });
    await page.clock.pauseAt(at);
  }

  test('ticks on the minute, Pause stops it, Follow now resumes, a grabbed control makes it manual', async ({
    page,
  }) => {
    await frozenAt(page, START);
    const watch = await open(page);
    expect(await value(page, 'ticks')).toBe(0);
    await expect(out(page, 'mode')).toHaveText('live');
    await page.clock.runFor(52_500); // to 08:01:00
    expect(await value(page, 'ticks')).toBe(1);
    await page.clock.runFor(4 * 60_000);
    expect(await value(page, 'ticks')).toBe(5);
    expect(await value(page, 'scene-value')).toBe(Date.parse('2027-01-15T08:05:00.000Z'));
    // Pause is on screen and a text button.
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(out(page, 'mode')).toHaveText('paused');
    await page.clock.runFor(10 * 60_000);
    expect(await value(page, 'ticks')).toBe(5);
    await page.getByRole('button', { name: 'Follow now' }).click();
    await expect(out(page, 'mode')).toHaveText('live');
    expect(await value(page, 'scene-value')).toBe(Date.parse('2027-01-15T08:15:00.000Z'));
    await page.clock.runFor(2 * 60_000);
    expect(await value(page, 'ticks')).toBe(8); // the jump back, then 08:16 and 08:17
    // Grabbing the time-of-day control: manual, no more ticks.
    const before = await value(page, 'ticks');
    await page.getByRole('slider', { name: /^Time of day/ }).press('ArrowRight');
    await expect(out(page, 'mode')).toHaveText('manual');
    await page.clock.runFor(10 * 60_000);
    expect(await value(page, 'ticks')).toBe(before);
    await expect(page.getByRole('timer', { name: 'Scene time' })).toContainText('Set by hand');
    watch.done();
  });

  test('a hidden tab gives no ticks and one jump back on return', async ({ page }) => {
    await frozenAt(page, START);
    const watch = await open(page);
    await page.clock.runFor(3 * 60_000);
    const before = await value(page, 'ticks');
    const hide = (hidden: boolean) =>
      page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    await hide(true);
    await page.clock.runFor(30 * 60_000);
    expect(await value(page, 'ticks')).toBe(before);
    await hide(false);
    expect(await value(page, 'ticks')).toBe(before + 1);
    expect(await value(page, 'scene-value')).toBe(START.getTime() + 33 * 60_000);
    await page.clock.runFor(60_000);
    expect(await value(page, 'ticks')).toBe(before + 2);
    watch.done();
  });

  test('the clock is a timer that is not announced, and the live region speaks only when asked', async ({
    page,
  }) => {
    await frozenAt(page, START);
    const watch = await open(page);
    const timer = page.getByRole('timer', { name: 'Scene time' });
    await expect(timer).toHaveAttribute('aria-live', 'off');
    const region = page.locator('div[role="status"]'); // the harness's own <output> readouts are implicit statuses too
    await page.clock.runFor(10 * 60_000);
    await expect(region).toHaveText('');
    await page.getByRole('button', { name: 'Read the current state' }).click();
    await expect(region).toHaveText('Summary of the scene');
    watch.done();
  });
});

test.describe('reduced motion', () => {
  test('follows the system setting', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const watch = await open(page);
    await expect(out(page, 'reduced')).toHaveText('yes');
    await expect(page.getByRole('switch', { name: 'Reduce motion' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    watch.done();
  });

  test("the lab's switch wins when the system asks for less: motion can be turned back on", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const watch = await open(page);
    await page.getByRole('switch', { name: 'Reduce motion' }).click();
    await expect(out(page, 'reduced')).toHaveText('no');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(out(page, 'reduced')).toHaveText('no');
    watch.done();
  });

  test("the lab's switch wins when the system allows motion: it can be turned off", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const watch = await open(page);
    await expect(out(page, 'reduced')).toHaveText('no');
    await page.getByRole('switch', { name: 'Reduce motion' }).click();
    await expect(out(page, 'reduced')).toHaveText('yes');
    watch.done();
  });
});
