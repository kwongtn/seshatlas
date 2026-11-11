// MRE.2b T1b: the two runners seen from the page. Where a search runs, what the person is told before it starts, what Cancel and a
// lost worker leave behind, what the operator's switch removes, and that the browser and the server give the same windows.
// Real server (production mode, `tsx src/main.ts`), real built web app, a real module Web Worker, the real `rectification-default` pack.
// The estimate level of each case is a margin, not a point: auto is a few days, run is twenty years with one answer, confirm is the
// whole 1900-2030 span (the engine forces the strong confirmation above 60 years, whatever the estimate says), so a busy machine does
// not move a case across a level. Chromium always; `E2E_WEBKIT=1` adds WebKit. No clock rule (contracts 11.12): nothing here reads
// "now", and the run timers and the 10 s silence of the watchdog run at real pace.

import type { Page } from '@playwright/test';
import type { DeriveResponse } from '../../packages/core/src/rectify/api.js';
import { type CaseSettingsInput, PARITY } from '../../packages/core/src/rectify/types.js';
import type { Diary } from '../fixtures.js';
import { expect, test } from '../fixtures.js';
import {
  COMPUTE_SERVER_OFF,
  capabilities,
  createCase,
  GOLDEN,
  KL,
  readCase,
} from '../harness/mre.js';

declare global {
  interface Window {
    __mreWorkers: Worker[];
  }
}

const range = (from: string, to: string) => ({ from, to, entered_as: 'solar' as const });
/** A few days: the estimate is `auto` and a search starts by itself. */
const SHORT = {
  places: [KL],
  gender: 'female',
  range: range('1990-06-01', '1990-06-10'),
} satisfies CaseSettingsInput;
/** Twenty years: `run` (the warning, then Run). */
const TWENTY = {
  places: [KL],
  gender: 'female',
  range: range('1990-01-01', '2009-12-31'),
} satisfies CaseSettingsInput;
/** January 1990 with the sun-state answer: small now, and the whole span a few clicks away on Set-up. */
const JANUARY = {
  places: [KL],
  gender: 'female',
  range: range('1990-01-01', '1990-01-31'),
} satisfies CaseSettingsInput;
/** The whole span: `confirm`, and a search of several seconds in the sun phase. */
const WHOLE = {
  places: [KL],
  gender: 'female',
  range: range('1900-01-01', '2030-12-31'),
} satisfies CaseSettingsInput;

const CLOCK = { doc_birth_clock: GOLDEN.dateAndClock.doc_birth_clock };

const panel = (page: Page) => page.locator('[data-run-panel]');
const status = (page: Page, s: string, timeout = 30_000) =>
  expect(panel(page)).toHaveAttribute('data-status', s, { timeout });
const progress = (page: Page) => page.getByTestId('run-progress');
const windowIds = (page: Page) =>
  page
    .locator('[data-window]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-window') ?? ''));

/**
 * Waits for the result of a search that may or may not start by itself: a small case is `auto` on an idle machine, `run` on a busy one
 * (the estimate is the device's own benchmark times a band), so a Run button is pressed when the warning shows. For the checks that are
 * about the result, not about the level.
 */
async function untilDone(page: Page) {
  const run = panel(page).getByRole('button', { name: /^(Run the search|Try again)$/ });
  await expect(async () => {
    if (await run.isVisible()) await run.click();
    await expect(panel(page)).toHaveAttribute('data-status', 'done', { timeout: 2_000 });
  }).toPass({ timeout: 45_000 });
}

async function openCase(page: Page, id: string, step = 'candidates') {
  await page.goto(`/rectify/${id}/${step}`);
  await expect(panel(page)).toBeVisible();
}

const step = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Steps of this case' }).getByRole('link', { name });

/** Waits for a search to be under way (the bar is up), so that Cancel or a kill lands in the middle of it. */
async function untilRunning(page: Page) {
  await status(page, 'running');
  await expect(progress(page).getByRole('progressbar')).toBeVisible({ timeout: 30_000 });
}

/** Every Web Worker the page makes is kept, so that a test can kill the one the search runs in. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const Real = window.Worker;
    const made: Worker[] = [];
    window.__mreWorkers = made;
    window.Worker = class extends Real {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        made.push(this);
      }
    };
  });
});

test.describe('before a search', () => {
  test('a short search shows its estimate and starts by itself', async ({ page, diary }) => {
    const made = await createCase(diary, { title: 'Short', settings: SHORT, answers: CLOCK });
    await openCase(page, made.id);
    // Nothing is pressed: the result arrives, and the estimate stays in view. On a machine so busy that its own benchmark puts a ten-day
    // case above one second the level is `run`, not `auto`: that is said and skipped, never reported as passed.
    const warned = panel(page).getByRole('note', { name: 'Before this search starts' });
    await expect(warned.or(page.locator('[data-run-panel][data-status="done"]'))).toBeVisible({
      timeout: 30_000,
    });
    test.skip(
      await warned.isVisible(),
      'the browser benchmark put this small case above the auto level (the machine is busy)',
    );
    await status(page, 'done');
    await expect(
      panel(page).getByText(/^Estimated time in this browser: (under a second|about .+)\.$/),
    ).toBeVisible();
    await expect(
      panel(page).getByText('The result is up to date (in this browser).'),
    ).toBeVisible();
    await expect(panel(page).getByRole('note', { name: 'Before this search starts' })).toHaveCount(
      0,
    );
    await expect(page.locator('[data-window]').first()).toBeVisible();
    // The browser wrote the small summary back, so the case list is not empty-handed.
    await expect.poll(async () => (await readCase(diary, made.id)).summary).not.toBeNull();
  });

  test('a longer search shows the warning with the estimate and waits for the button', async ({
    page,
    diary,
  }) => {
    const made = await createCase(diary, {
      title: 'Twenty years',
      settings: TWENTY,
      answers: { year_pillar: GOLDEN.yearPillar.year_pillar },
    });
    const derives: string[] = [];
    page.on('request', (r) => {
      if (/\/api\/rectify\/cases\/[^/]+\/(derive|summary)/.test(r.url()))
        derives.push(`${r.method()} ${r.url()}`);
    });
    await openCase(page, made.id);

    const warning = panel(page).getByRole('note', { name: 'Before this search starts' });
    await expect(warning).toBeVisible();
    await expect(warning.getByText('It runs in this browser, on this device.')).toBeVisible();
    await expect(warning.getByText(/may run warm and the charge may drop faster/)).toBeVisible();
    await expect(warning.getByText(/Stopping it loses nothing/)).toBeVisible();
    await expect(
      panel(page).getByText(/^Estimated time in this browser: (under a second|about .+)\.$/),
    ).toBeVisible();
    // Nothing has started: no bar, no result, nothing written, not a request to a compute route.
    await status(page, 'ready');
    await expect(progress(page)).toHaveCount(0);
    expect((await readCase(diary, made.id)).summary).toBeNull();
    expect(derives).toEqual([]);
    await step(page, 'Candidates').click();
    await expect(page.getByText('No search result yet')).toBeVisible();

    await panel(page).getByRole('button', { name: 'Run the search' }).click();
    await status(page, 'done');
    await expect(
      panel(page).getByText('The result is up to date (in this browser).'),
    ).toBeVisible();
    await expect(page.locator('[data-window]').first()).toBeVisible();
    expect(derives.filter((d) => d.startsWith('POST') && d.includes('/derive'))).toEqual([]);
  });

  test('over 60 years the warning is the strong one and the server is offered', async ({
    page,
    diary,
  }) => {
    const made = await createCase(diary, {
      title: 'Whole span',
      settings: WHOLE,
      answers: GOLDEN.darkOrLight,
    });
    await openCase(page, made.id);

    const strong = panel(page).getByRole('note', { name: 'This search is large' });
    await expect(strong).toBeVisible();
    await expect(strong.getByText('It runs in this browser, on this device.')).toBeVisible();
    await expect(strong.getByRole('link', { name: /Shorten the date range/ })).toBeVisible();
    await expect(
      strong.getByRole('link', { name: /Answer a question that bounds the dates/ }),
    ).toBeVisible();
    // The button names the estimate that sits next to it.
    const go = strong.getByRole('button', { name: 'Run it anyway' });
    await expect(go).toHaveAccessibleDescription(/^Estimated time in this browser: /);
    await status(page, 'ready');
    await expect(progress(page)).toHaveCount(0);

    // The server is on, so it is offered; choosing it moves the estimate and the warning there.
    await strong.getByRole('button', { name: 'Run it on the server instead' }).click();
    await expect(
      panel(page)
        .getByText(/^Estimated time on the server: /)
        .first(),
    ).toBeVisible();
    await expect(
      panel(page)
        .getByRole('note', { name: 'This search is large' })
        .getByText('It runs on the server.'),
    ).toBeVisible();
    await expect(panel(page).getByText(/may run warm/)).toHaveCount(0);
    await expect(
      panel(page).getByRole('button', { name: 'Run it on the server instead' }),
    ).toHaveCount(0);
  });
});

test.describe('the whole span', () => {
  test('the offer on Set-up runs to the end on the server’s zone data, 400 days past both edges (T2 finding 3)', async ({
    page,
    diary,
  }) => {
    test.setTimeout(120_000);
    const made = await createCase(diary, {
      title: 'Whole span offer',
      settings: JANUARY,
      answers: GOLDEN.darkOrLight,
    });
    const zone: string[] = [];
    page.on('response', (r) => {
      if (r.url().includes('/api/rectify/tz-segments')) {
        const q = new URL(r.url()).searchParams;
        zone.push(`${r.status()} ${q.get('from')} ${q.get('to')}`);
      }
    });
    await openCase(page, made.id, 'setup');
    await page
      .getByRole('button', { name: 'Use the whole span, 1900-01-01 to 2030-12-31' })
      .click();
    await panel(page).getByRole('button', { name: 'Run it anyway' }).click();
    await status(page, 'done', 90_000);

    // The search range reaches 14 h before and 12 h after the span, and the data is asked for 400 days beyond that: the last dates
    // the route serves. A 422 here used to send the browser to its own ICU (a "browser" source) for the very search it was offered.
    expect(zone).toContain('200 1898-11-26 2032-02-05');
    expect(zone.filter((z) => !z.startsWith('200 '))).toEqual([]);
    await expect
      .poll(async () => (await readCase(diary, made.id)).settings.tz_source?.kind)
      .toBe('server');
    await expect(
      panel(page).getByText('The result is up to date (in this browser).'),
    ).toBeVisible();
  });
});

test.describe('while a search runs', () => {
  test('Cancel stops it, the earlier result stays and nothing is written', async ({
    page,
    diary,
  }) => {
    const made = await createCase(diary, {
      title: 'Cancel',
      settings: JANUARY,
      answers: GOLDEN.darkOrLight,
    });
    await openCase(page, made.id);
    await untilDone(page);
    const before = await windowIds(page);
    expect(before.length).toBeGreaterThan(0);

    // A new range, inside the app, so that the run store keeps the result it has: the whole span, which is a search of seconds.
    await step(page, 'Set-up').click();
    await page
      .getByRole('button', { name: 'Use the whole span, 1900-01-01 to 2030-12-31' })
      .click();
    await expect(panel(page).getByRole('note', { name: 'This search is large' })).toBeVisible();
    await expect(
      panel(page).getByText(/^The result shown is from earlier answers or settings\./),
    ).toBeVisible();
    await panel(page).getByRole('button', { name: 'Run it anyway' }).click();

    await untilRunning(page);
    await progress(page).getByRole('button', { name: 'Cancel the search' }).click();

    await status(page, 'ready');
    await expect(progress(page)).toHaveCount(0);
    await expect(panel(page).getByRole('alert')).toHaveCount(0);
    await expect(page.locator('[data-run-live]')).toHaveText('Search stopped.');
    await expect(
      panel(page).getByText(/^The result shown is from earlier answers or settings\./),
    ).toBeVisible();
    // The button is back and works: the next search starts in a fresh worker.
    await panel(page).getByRole('button', { name: 'Run it anyway' }).click();
    await untilRunning(page);
    await progress(page).getByRole('button', { name: 'Cancel the search' }).click();
    await status(page, 'ready');

    // The earlier windows are still the ones on screen, marked as earlier.
    await step(page, 'Candidates').click();
    await expect(
      page.getByText(/^These windows come from earlier answers or settings\./),
    ).toBeVisible();
    expect(await windowIds(page)).toEqual(before);
    // The server holds the answers as they were and nothing from the stopped search.
    const saved = await readCase(diary, made.id);
    expect(saved.answers.dark_or_light?.state).toBe('answered');
    expect(saved.settings.range).toEqual(range('1900-01-01', '2030-12-31'));
    expect(saved.summary).toBeNull();
    expect(saved.input_hash).toBeNull();
  });

  test('a worker killed in the middle shows the lost message and keeps the answers', async ({
    page,
    diary,
  }) => {
    test.setTimeout(90_000);
    const made = await createCase(diary, {
      title: 'Killed',
      settings: WHOLE,
      answers: GOLDEN.darkOrLight,
    });
    await openCase(page, made.id);
    await panel(page).getByRole('button', { name: 'Run it anyway' }).click();
    await untilRunning(page);

    const killed = await page.evaluate(() => {
      for (const w of window.__mreWorkers) w.terminate();
      return window.__mreWorkers.length;
    });
    expect(killed).toBeGreaterThan(0);

    // The watchdog waits RUNNER_TIMING.silence_ms (10 s) for a message that never comes.
    const alert = panel(page).getByRole('alert');
    await expect(alert).toBeVisible({ timeout: 30_000 });
    await expect(alert.getByText('The search did not finish')).toBeVisible();
    await expect(
      alert.getByText(
        'The browser stopped answering for too long while the search ran, so the search was stopped.',
      ),
    ).toBeVisible();
    await expect(alert.getByText('The answers are saved and can still be changed.')).toBeVisible();
    await status(page, 'failed');
    await expect(progress(page)).toHaveCount(0);
    // The other runner is offered, and choosing it moves the estimate there without starting anything.
    await alert.getByRole('button', { name: 'Run on the server' }).click();
    await expect(
      panel(page)
        .getByText(/^Estimated time on the server: /)
        .first(),
    ).toBeVisible();
    expect((await readCase(diary, made.id)).answers.dark_or_light?.state).toBe('answered');
  });
});

test.describe('with server-side compute switched off by the operator', () => {
  test.use({ serverEnv: COMPUTE_SERVER_OFF });

  test('the server runner is gone from the capabilities and its routes refuse', async ({
    diary,
  }) => {
    const caps = await capabilities(diary);
    expect(caps.compute.server).toMatchObject({ available: false, operator_enabled: false });
    expect(caps.runners['browser-worker']?.length).toBeGreaterThan(0);
    expect(caps.runners.server).toBeUndefined();

    const made = await createCase(diary, { title: 'Off', settings: SHORT, answers: CLOCK });
    for (const [method, path, body] of [
      ['GET', `/api/rectify/cases/${made.id}/estimate?stage=hard`, undefined],
      ['POST', `/api/rectify/cases/${made.id}/derive`, { stage: 'hard' }],
    ] as const) {
      const r = await diary.raw(method, path, body);
      expect(r.status(), path).toBe(403);
      const e = (await r.json()) as { code: string; errors?: { code: string }[] };
      expect(e.code).toBe('COMPUTE_DISABLED');
      expect(e.errors?.[0]?.code).toBe('OPERATOR_DISABLED');
    }
  });

  test('a case that asks for the server first still derives in the browser', async ({
    page,
    diary,
  }) => {
    const made = await createCase(diary, {
      title: 'Server first, server off',
      settings: { ...TWENTY, runner_order: ['server', 'browser-worker'] },
      answers: { year_pillar: GOLDEN.yearPillar.year_pillar },
    });
    const compute: string[] = [];
    page.on('request', (r) => {
      if (/\/api\/rectify\/cases\/[^/]+\/(estimate|derive)/.test(r.url()))
        compute.push(`${r.method()} ${r.url()}`);
    });
    await openCase(page, made.id);

    const warning = panel(page).getByRole('note', { name: 'Before this search starts' });
    await expect(warning.getByText('It runs in this browser, on this device.')).toBeVisible();
    await expect(warning.getByText('It runs on the server.')).toHaveCount(0);
    await warning.getByRole('button', { name: 'Run the search' }).click();
    await status(page, 'done');
    await expect(
      panel(page).getByText('The result is up to date (in this browser).'),
    ).toBeVisible();
    await expect(page.locator('[data-window]').first()).toBeVisible();

    // The strong confirmation has no server button either.
    await step(page, 'Set-up').click();
    await page
      .getByRole('button', { name: 'Use the whole span, 1900-01-01 to 2030-12-31' })
      .click();
    const strong = panel(page).getByRole('note', { name: 'This search is large' });
    await expect(strong).toBeVisible();
    await expect(strong.getByRole('button', { name: 'Run it anyway' })).toBeVisible();
    await expect(strong.getByRole('button', { name: 'Run it on the server instead' })).toHaveCount(
      0,
    );
    expect(compute).toEqual([]);
  });
});

/** The id of a window is `<start>-<end>` in epoch ms. */
const edges = (id: string) => {
  const m = /^(-?\d+)-(-?\d+)$/.exec(id);
  if (!m) throw new Error(`not a window id: ${id}`);
  return [Number(m[1]), Number(m[2])] as const;
};

/** Same count; every edge within `tolerance` ms (0 = the ids are equal). */
function sameWindows(got: string[], want: string[], tolerance: number, label: string) {
  expect(got, label).toHaveLength(want.length);
  if (tolerance === 0) expect(got, label).toEqual(want);
  want.forEach((id, i) => {
    const [a0, a1] = edges(id);
    const [b0, b1] = edges(got[i] ?? '0-0');
    expect(Math.abs(a0 - b0), `${label}: start of window ${i}`).toBeLessThanOrEqual(tolerance);
    expect(Math.abs(a1 - b1), `${label}: end of window ${i}`).toBeLessThanOrEqual(tolerance);
  });
}

async function apiWindows(diary: Diary, id: string): Promise<string[]> {
  const r = await diary.send<DeriveResponse>('POST', `/api/rectify/cases/${id}/derive`, {
    stage: 'hard',
  });
  if (r.mode !== 'inline') throw new Error('the reference case was expected to answer inline');
  return r.result.windows.map((w) => w.id);
}

test.describe('the same case on both runners', () => {
  // Whole-second boundaries (a written clock span) must match exactly; root-found edges (the sun's) within PARITY.root_found_tolerance_ms.
  const sets = [
    {
      name: 'whole-second boundaries are identical',
      tolerance: 0,
      settings: { ...SHORT, range: range('1990-03-01', '1990-03-08') },
      answers: CLOCK,
    },
    {
      name: 'root-found edges agree within the parity tolerance',
      tolerance: PARITY.root_found_tolerance_ms,
      settings: { ...SHORT, range: range('1990-03-01', '1990-03-04') },
      answers: GOLDEN.darkOrLight,
    },
  ];

  for (const set of sets) {
    test(`browser first and server first: ${set.name}`, async ({ page, diary }) => {
      const caps = await capabilities(diary);
      expect(caps.compute.server.available, 'this test needs server compute on').toBe(true);

      const derives: string[] = [];
      page.on('request', (r) => {
        if (r.method() === 'POST' && /\/api\/rectify\/cases\/[^/]+\/derive$/.test(r.url()))
          derives.push(r.url());
      });

      const browserFirst = await createCase(diary, {
        title: 'Browser first',
        settings: { ...set.settings, runner_order: ['browser-worker', 'server'] },
        answers: set.answers,
      });
      await openCase(page, browserFirst.id);
      await untilDone(page);
      await expect(
        panel(page).getByText('The result is up to date (in this browser).'),
      ).toBeVisible();
      const inBrowser = await windowIds(page);
      expect(derives, 'the browser run asks the server for nothing but the summary').toEqual([]);

      // The run store records where the civil-time data came from (an autosave of `tz_source`). The server case starts with the same
      // record, so no such save lands while its search runs: the server leaves the summary out when the settings changed under it.
      await expect
        .poll(async () => (await readCase(diary, browserFirst.id)).settings.tz_source)
        .not.toBeNull();
      const tzSource = (await readCase(diary, browserFirst.id)).settings.tz_source;
      const serverFirst = await createCase(diary, {
        title: 'Server first',
        settings: {
          ...set.settings,
          runner_order: ['server', 'browser-worker'],
          tz_source: tzSource,
        },
        answers: set.answers,
      });
      await openCase(page, serverFirst.id);
      await untilDone(page);
      await expect(
        panel(page).getByText('The result is up to date (on the server).'),
      ).toBeVisible();
      const onServer = await windowIds(page);
      expect(derives).toHaveLength(1);

      expect(inBrowser.length, 'the case has windows to compare').toBeGreaterThan(0);
      // Not every window of the list is shown at once, so the sets must fit the first page.
      expect(inBrowser.length).toBeLessThan(20);
      sameWindows(onServer, inBrowser, set.tolerance, 'server vs browser');

      // Both runs hashed one input: the browser sends the civil-time data it resolved, so the server hashes the same (R2b, decision 5).
      await expect
        .poll(async () => (await readCase(diary, serverFirst.id)).input_hash)
        .not.toBeNull();
      const [a, b] = await Promise.all([
        readCase(diary, browserFirst.id),
        readCase(diary, serverFirst.id),
      ]);
      expect(a.input_hash).not.toBeNull();
      expect(b.input_hash).toBe(a.input_hash);
      expect(a.summary?.runner).toBe('browser-worker');
      expect(b.summary?.runner).toBe('server');

      // A third witness, the server asked directly. It resolves its own civil-time data, so it writes another hash; the windows are the same.
      const direct = await apiWindows(diary, browserFirst.id);
      sameWindows(direct, inBrowser, set.tolerance, 'direct vs browser');
    });
  }
});
