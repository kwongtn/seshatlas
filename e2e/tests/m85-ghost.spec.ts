// M8.5 A1, the reference ("ghost") layer of the Western wheel in a real browser (ADR-0093). The learners' lab does not exist yet, so the wheel
// is mounted on a harness page (apps/web/src/lib/charts/ghost-harness) that this spec builds on its own into a temp folder and serves from a
// tiny static server. The harness is never part of the app's build; the first test proves that by scanning the production build.
// Then: the ghost is shown and hidden (and follows a moving live chart, with ticks of length zero left out), the picture keeps ONE tab stop and
// the ghost is in no accessible name, the ghost tone keeps 3:1 against the wheel in light, dark and forced colours, axe in light, dark, forced
// colours and at 390 px, reduced motion, and nothing leaves the page.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { startClock } from '../harness/m85-clock.js';
import { axeScan, overflowOffenders } from '../harness/m86.js';
import { REPO, WEB_BUILD } from '../harness/paths.js';
import { animationsDone } from '../harness/ui.js';

// No test depends on the hour it runs at (e2e/harness/m85-clock.ts); a test that steps a clock by hand installs its own after this.
test.beforeEach(({ page }, info) => startClock(page, info));

const MARKER = 'GHOST-HARNESS-ONLY';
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
  dir = mkdtempSync(join(tmpdir(), 'ghost-harness-'));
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
      'src/lib/charts/ghost-harness/vite.config.ts',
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
  await expect(page.locator('svg.scene')).toBeVisible();
  return {
    done() {
      expect(problems).toEqual([]);
      // P7: only the harness's own files were fetched; nothing went to /api or anywhere else.
      expect(requests.filter((u) => !u.startsWith(origin) && !u.startsWith('data:'))).toEqual([]);
      expect(requests.filter((u) => new URL(u).pathname.startsWith('/api'))).toEqual([]);
    },
  };
}

const ghost = (page: Page) => page.locator('svg.scene g[data-layer="ghost"]');
const showGhost = (page: Page) =>
  page.getByRole('checkbox', { name: 'Show the committed chart (ghost)' });
const passReference = (page: Page) =>
  page.getByRole('checkbox', { name: 'Pass a reference chart' });
const sunSlider = (page: Page) => page.getByRole('slider', { name: /Move the Sun/ });
const keys = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) => els.map((e) => e.getAttribute('data-key')));
const liveKeys = async (page: Page) =>
  (await keys(page, 'svg.scene [data-key]')).filter((k) => !k?.startsWith('ghost:'));

/** Contrast of every ghost stroke against `ground` ("face": the wheel's own face; "canvas": the page, for forced colours). */
async function ghostContrast(
  page: Page,
  ground: 'face' | 'canvas',
): Promise<{ n: number; min: number }> {
  return page.evaluate((g) => {
    const rgb = (c: string) =>
      (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number) as [number, number, number];
    const lum = ([r, gr, b]: [number, number, number]) => {
      const f = (v: number) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(gr) + 0.0722 * f(b);
    };
    const ground =
      g === 'face'
        ? getComputedStyle(document.querySelector('[data-key="western.face"]') as Element).fill
        : getComputedStyle(document.body).backgroundColor;
    const lg = lum(rgb(ground));
    const ratios = [
      ...document.querySelectorAll('g[data-layer="ghost"] :is(line, path, circle)'),
    ].map((el) => {
      const l = lum(rgb(getComputedStyle(el).stroke));
      const [hi, lo] = l > lg ? [l, lg] : [lg, l];
      return (hi + 0.05) / (lo + 0.05);
    });
    return { n: ratios.length, min: Math.min(...ratios) };
  }, ground);
}

async function clean(page: Page, label: string) {
  await animationsDone(page);
  expect.soft((await axeScan(page)).lines, label).toEqual([]);
}

test('the harness is not part of the production build', () => {
  // Nothing in the app imports it, so the build cannot hold it: the marker text, the page title and the folder name are absent.
  const files = filesUnder(WEB_BUILD);
  expect(files.length).toBeGreaterThan(20);
  const found = files
    .filter((f) => /\.(?:js|css|html|json|webmanifest)$/.test(f))
    .filter((f) => {
      const text = readFileSync(f, 'utf8');
      return text.includes(MARKER) || text.includes('Ghost layer harness');
    });
  expect(found).toEqual([]);
  expect(files.filter((f) => /harness/i.test(f.slice(WEB_BUILD.length)))).toEqual([]);
});

test('the ghost is shown by default, hidden by the switch, and absent without a reference', async ({
  page,
}) => {
  const watch = await open(page, '?theme=light');
  await expect(ghost(page)).toHaveCount(1);
  await expect(ghost(page)).toHaveAttribute('aria-hidden', 'true');
  expect(
    (await keys(page, 'svg.scene g[data-layer="ghost"] [data-key^="ghost:body."]')).length,
  ).toBeGreaterThan(10);
  const before = await liveKeys(page);

  await showGhost(page).uncheck();
  await expect(ghost(page)).toHaveCount(0);
  expect(await liveKeys(page)).toEqual(before); // only the ghost went

  await showGhost(page).check();
  await expect(ghost(page)).toHaveCount(1);

  await passReference(page).uncheck();
  await expect(ghost(page)).toHaveCount(0);
  expect(await liveKeys(page)).toEqual(before);
  watch.done();

  // Opened without a reference: the wheel of before, no ghost element and no ghost key anywhere.
  const plain = await page.context().newPage();
  const w2 = await open(plain, '?theme=light&ref=0');
  await expect(ghost(plain)).toHaveCount(0);
  expect((await keys(plain, '[data-key]')).some((k) => k?.startsWith('ghost'))).toBe(false);
  expect(await liveKeys(plain)).toEqual(before);
  w2.done();
});

test('the ghost stays where the committed chart was while the live chart moves; a tick of length zero is left out', async ({
  page,
}) => {
  const watch = await open(page, '?theme=light&sun=0');
  const arcs = () => keys(page, 'svg.scene [data-key^="ghost:move."]');
  const at = (key: string) =>
    page
      .locator(`svg.scene [data-key="${key}"]`)
      .evaluate((el) => [el.getAttribute('x1'), el.getAttribute('y1')]);
  // The live chart equals the committed one: the ghost is under it and no arc has any length.
  expect(await arcs()).toEqual([]);
  await expect(page.locator('#twin li')).toHaveCount(0);
  const sunGhost = await at('ghost:body.sun.tick');
  const sunLive = await at('western.body.sun.tick');
  expect(sunGhost).toEqual(sunLive);

  await sunSlider(page).fill('10');
  await expect(page.locator('#sun-out')).toHaveText('10');
  expect((await arcs()).sort()).toEqual(['ghost:move.moon', 'ghost:move.sun']);
  expect(await at('ghost:body.sun.tick')).toEqual(sunGhost); // the ghost did not move
  expect(await at('western.body.sun.tick')).not.toEqual(sunLive); // the live Sun did
  await expect(page.locator('#twin li[data-body="sun"]')).toHaveText('sun: +10 deg 0 min');
  await expect(page.locator('#twin li[data-body="moon"]')).toHaveText('moon: -5 deg 0 min');

  // Backwards across 0 Aries the short way: the twin says so in words, and the arc is still the small one.
  await sunSlider(page).fill('-10');
  await expect(page.locator('#twin li[data-body="sun"]')).toHaveText('sun: -10 deg 0 min');
  const d = await page.locator('svg.scene [data-key="ghost:move.sun"]').getAttribute('d');
  expect(d).toMatch(/ 0 0 1 /); // not the large arc, clockwise (backwards)
  watch.done();
});

test('the picture keeps one tab stop, and the ghost has none and is in no accessible name', async ({
  page,
}) => {
  const watch = await open(page, '?theme=light');
  expect(await page.locator('svg.scene [tabindex="0"]').count()).toBe(1);
  expect(
    await page
      .locator('svg.scene g[data-layer="ghost"] :is([tabindex], [role], a, button)')
      .count(),
  ).toBe(0);
  expect(await page.locator('svg.scene [data-mark^="ghost"]').count()).toBe(0);

  // The real Tab order: walk forward through the whole page; the picture is entered once, and never on the ghost.
  await page.getByRole('link', { name: 'Skip to the table' }).focus();
  const landed: string[] = [];
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    landed.push(
      await page.evaluate(() => {
        const el = document.activeElement;
        if (el?.closest('g[data-layer="ghost"]')) return 'IN-GHOST';
        return el?.closest('svg.scene') ? `picture:${el.getAttribute('data-mark')}` : '';
      }),
    );
  }
  expect(landed).not.toContain('IN-GHOST');
  expect(landed.filter((x) => x.startsWith('picture:'))).toHaveLength(1);

  // The accessibility tree of the figure is the same with and without the reference, and says nothing of a ghost.
  const withGhost = await page.locator('figure').ariaSnapshot();
  await passReference(page).uncheck();
  await expect(ghost(page)).toHaveCount(0);
  const without = await page.locator('figure').ariaSnapshot();
  expect(withGhost).toBe(without);
  expect(withGhost.toLowerCase()).not.toContain('ghost');
  watch.done();
});

for (const theme of ['light', 'dark'] as const)
  test(`the ghost keeps 3:1 against the face of the wheel (${theme})`, async ({ page }) => {
    const watch = await open(page, `?theme=${theme}&sun=10`);
    const { n, min } = await ghostContrast(page, 'face');
    expect(n).toBeGreaterThan(40);
    expect(min).toBeGreaterThanOrEqual(3);
    watch.done();
  });

test('in forced colours the ghost is drawn in a system colour at full contrast, dashed, and the arcs are still there', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  const watch = await open(page, '?sun=10');
  const { n, min } = await ghostContrast(page, 'canvas');
  expect(n).toBeGreaterThan(40);
  expect(min).toBeGreaterThanOrEqual(3);
  // Colour is not the cue: the dash survives, and so do the arcs.
  const dashed = await page
    .locator('svg.scene g[data-layer="ghost"] line')
    .evaluateAll((els) => els.every((e) => getComputedStyle(e).strokeDasharray !== 'none'));
  expect(dashed).toBe(true);
  expect(await page.locator('svg.scene [data-key^="ghost:move."]').count()).toBe(2);
  // Axe in forced colours reads the zoom button's pressed state as a contrast finding (the 1x button, with or without a reference); the
  // ghost must add nothing to what the wheel alone has.
  await animationsDone(page);
  const withGhost = (await axeScan(page)).lines;
  await passReference(page).uncheck();
  await expect(ghost(page)).toHaveCount(0);
  await animationsDone(page);
  expect(withGhost).toEqual((await axeScan(page)).lines);
  watch.done();
});

const MODES = [
  { name: 'light, English, desktop', query: '?theme=light&sun=10', width: 1280 },
  { name: 'dark, English, desktop', query: '?theme=dark&sun=10', width: 1280 },
  { name: 'light, Chinese', query: '?theme=light&lang=zh-CN&sun=10', width: 1280 },
  { name: 'light, 390 px', query: '?theme=light&sun=10', width: 390 },
  { name: 'dark, 390 px', query: '?theme=dark&lang=zh-CN&sun=10', width: 390 },
] as const;

for (const mode of MODES)
  test(`axe is clean with the ghost showing: ${mode.name}`, async ({ page }) => {
    await page.setViewportSize({ width: mode.width, height: mode.width < 500 ? 844 : 900 });
    const watch = await open(page, mode.query);
    await expect(ghost(page)).toHaveCount(1);
    await clean(page, 'at rest');
    // Pinning a body lights and dims the live chart; the ghost is not part of that, and axe is still clean.
    await page.locator('.chips button').first().click();
    await clean(page, 'a body pinned');
    for (const el of await page.locator('svg.scene g[data-layer="ghost"] [data-key]').all())
      await expect(el).not.toHaveClass(/\b(dim|lit)\b/);
    if (mode.width < 500)
      expect(await overflowOffenders(page), 'no sideways scrolling').toEqual([]);
    watch.done();
  });

test('no animation is added: the ghost never animates, and under reduced motion nothing eases', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const watch = await open(page, '?theme=light&sun=10');
  const running = () =>
    page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) =>
            (a.effect as KeyframeEffect | null)?.target?.closest?.('g[data-layer="ghost"]'),
          ).length,
    );
  expect(await running()).toBe(0);
  await sunSlider(page).fill('-30');
  expect(await running()).toBe(0);
  const eases = await page
    .locator('svg.scene g[data-layer="ghost"] :is(line, path, circle)')
    .evaluateAll((els) =>
      els.some((e) => Number.parseFloat(getComputedStyle(e).transitionDuration) > 0.001),
    );
  expect(eases).toBe(false);
  // With motion allowed the layer still has no animation of its own (the 120 ms opacity change is for lit and dim, which the ghost never takes).
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await sunSlider(page).fill('20');
  await page.locator('.chips button').first().click();
  expect(await running()).toBe(0);
  watch.done();
});
