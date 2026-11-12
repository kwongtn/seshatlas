// MRE.6 SW: the soft stage in the Run flow. After a finished hard search the run store prices and runs the soft stage on the windows that
// search left, at the same three levels, and the Candidates screen shows the counts. The soft stage never prunes: the windows are the
// same ones with soft off and on. A technique no runner here can run is listed with its plain reason, never dropped.
// Real server (production mode, `tsx src/main.ts`), real built web app, a real module Web Worker, the real `rectification-soft` pack.
// The estimate level is the machine's own benchmark, so a Run button is pressed when it shows (a busy machine puts a small case at
// `run`); nothing here reads "now".
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type { AnswerInput, CaseSettingsInput } from '../../packages/core/src/rectify/types.js';
import { expect, test } from '../fixtures.js';
import { zipDir } from '../harness/data.js';
import { COMPUTE_SERVER_OFF, createCase, KL, readCase } from '../harness/mre.js';
import { API_ANSWERS, YEAR_1990 } from '../harness/mre-flow.js';
import { REPO } from '../harness/paths.js';

const SOFT_PACK = join(REPO, 'packages/packs/methods/rectification-soft');
const TECHNIQUES = ['western_transit_angles', 'bazi_dayun_liunian'];

/** Born in Kuala Lumpur in 1990; the month and day pillars leave one day, and one dated event is given for the soft stage. */
const BASE = {
  places: [KL],
  gender: 'female',
  range: { ...YEAR_1990, entered_as: 'solar' },
} satisfies CaseSettingsInput;
const MARRIAGE: AnswerInput = {
  state: 'answered',
  value: { kind: 'event', category: 'marriage', date: '2015-06' },
  precision: 'month',
  confidence: 'certain',
};
const ANSWERS = { ...API_ANSWERS, marriage: MARRIAGE };

const panel = (page: Page) => page.locator('[data-run-panel]');
const softPart = (page: Page) => page.locator('[data-soft-status]');
const softPanel = (page: Page) => page.getByTestId('soft-panel');

/** The windows of the hard list: the soft panel lists the same windows again, so it is left out. */
const hardWindows = (page: Page) =>
  page
    .locator('[data-window]')
    .evaluateAll((els) =>
      els
        .filter((e) => e.closest('[data-testid="soft-panel"]') === null)
        .map((e) => e.getAttribute('data-window') ?? ''),
    );

async function openCase(page: Page, id: string, step = 'candidates') {
  await page.goto(`/rectify/${id}/${step}`);
  await expect(panel(page)).toBeVisible();
}

/** Waits for the hard result of a search that may or may not start by itself, pressing Run when it waits for the person. */
async function untilHard(page: Page) {
  const run = panel(page).getByRole('button', { name: /^(Run the search|Try again)$/ });
  await expect(async () => {
    if (await run.isVisible()) await run.click();
    await expect(panel(page)).toHaveAttribute('data-status', 'done', { timeout: 2_000 });
  }).toPass({ timeout: 45_000 });
}

/** The same for the soft count: it starts by itself when short, else it waits behind its own button. */
async function untilSoft(page: Page) {
  const run = softPart(page).getByRole('button', {
    name: /^(Count the soft rules|Count anyway|Try again)$/,
  });
  await expect(async () => {
    if (await run.isVisible()) await run.click();
    await expect(softPart(page)).toHaveAttribute('data-soft-status', 'done', { timeout: 2_000 });
  }).toPass({ timeout: 45_000 });
}

test('counts the rules of the pack on the windows the search left, and moves none of them', async ({
  page,
  diary,
}) => {
  await diary.updateSettings({ method_packs: { active: { rectification: 'rectification-soft' } } });
  const off = await createCase(diary, { title: 'Soft off', settings: BASE, answers: ANSWERS });
  const on = await createCase(diary, {
    title: 'Soft on',
    settings: { ...BASE, soft: { enabled: true, techniques: TECHNIQUES } },
    answers: ANSWERS,
  });
  expect((await readCase(diary, on.id)).packs.rectification?.ref).toMatch(/^rectification-soft@/);
  const requests: string[] = [];
  page.on('request', (r) => {
    if (/\/api\/rectify\/cases\/[^/]+\/derive/.test(r.url())) requests.push(r.method());
  });

  // Soft off: the hard windows alone, and nothing of the soft stage anywhere.
  await openCase(page, off.id);
  await untilHard(page);
  const baseline = await hardWindows(page);
  expect(baseline.length).toBeGreaterThan(0);
  await expect(softPart(page)).toHaveCount(0);
  await expect(softPanel(page)).toHaveCount(0);

  // Soft on: the hard search first, then the count, in this browser.
  await openCase(page, on.id);
  await untilHard(page);
  await untilSoft(page);
  await expect(
    softPart(page).getByText(
      'The soft count is up to date (in this browser). It re-orders the windows and none was removed.',
    ),
  ).toBeVisible();
  expect(await hardWindows(page)).toEqual(baseline);

  const counts = softPanel(page);
  await expect(counts).toBeVisible();
  await expect(counts.getByText('About soft evidence')).toBeVisible();
  await expect(counts.getByText(/Soft techniques are not validated\./)).toBeVisible();
  await expect(
    counts.getByText(
      'Rule of pack “Reverse engineer: with soft techniques”. Techniques not validated.',
    ),
  ).toBeVisible();
  // Each rule names its source (a disclosure), and each window shows the rules held out of the rules tried.
  await counts.locator('summary', { hasText: 'Source of Transits to the angles' }).click();
  await expect(counts.getByText(/Robert Hand, Planets in Transit \(1976\)/)).toBeVisible();
  const held = counts.getByText(/^Rules held: \d+ of [1-9]\d* tried$/);
  await expect(held.first()).toBeVisible();
  // The soft panel scores the very windows of the hard list, and no other.
  const scored = await counts
    .locator('[data-window]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-window') ?? ''));
  expect(scored.sort()).toEqual([...baseline].sort());
  // The shifted copies are the control beside the count.
  await expect(counts.getByText(/Shifted copies of this window: /).first()).toBeVisible();
  // Browser compute: nothing went to the server's compute routes.
  expect(requests).toEqual([]);
});

test('turning soft on in Set-up counts the rules on the same windows without a new hard search', async ({
  page,
  diary,
}) => {
  await diary.updateSettings({ method_packs: { active: { rectification: 'rectification-soft' } } });
  const made = await createCase(diary, { title: 'Set-up', settings: BASE, answers: ANSWERS });
  await openCase(page, made.id);
  await untilHard(page);
  const baseline = await hardWindows(page);
  expect(baseline.length).toBeGreaterThan(0);

  await page
    .getByRole('navigation', { name: 'Steps of this case' })
    .getByRole('link', { name: 'Set-up' })
    .click();
  const toggle = page.getByRole('switch', { name: 'Rank windows with soft techniques' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('checkbox', { name: /^Transits to the angles/ }).check();
  await page
    .getByRole('navigation', { name: 'Steps of this case' })
    .getByRole('link', { name: 'Candidates' })
    .click();
  await untilSoft(page);
  expect(await hardWindows(page)).toEqual(baseline);
  await expect(
    softPanel(page)
      .getByText(/^Rules held: \d+ of [1-9]\d* tried$/)
      .first(),
  ).toBeVisible();

  // Switching it off again takes the counts away and leaves the hard windows as they were.
  await page
    .getByRole('navigation', { name: 'Steps of this case' })
    .getByRole('link', { name: 'Set-up' })
    .click();
  const off = page.getByRole('switch', { name: 'Rank windows with soft techniques' });
  await off.click();
  await expect(off).toHaveAttribute('aria-checked', 'false');
  await page
    .getByRole('navigation', { name: 'Steps of this case' })
    .getByRole('link', { name: 'Candidates' })
    .click();
  await expect(softPanel(page)).toHaveCount(0);
  await expect(softPart(page)).toHaveCount(0);
  expect(await hardWindows(page)).toEqual(baseline);
});

test('on the server the soft stage is a second request with the hard windows and the ticked techniques', async ({
  page,
  diary,
}) => {
  await diary.updateSettings({ method_packs: { active: { rectification: 'rectification-soft' } } });
  const made = await createCase(diary, {
    title: 'On the server',
    settings: {
      ...BASE,
      runner_order: ['server', 'browser-worker'],
      soft: { enabled: true, techniques: TECHNIQUES },
    },
    answers: ANSWERS,
  });
  const posts: { stage: string; windows?: { id: string }[]; technique_ids?: string[] }[] = [];
  const estimates: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/api\/rectify\/cases\/[^/]+\/derive$/.test(r.url()))
      posts.push(r.postDataJSON());
    if (/\/api\/rectify\/cases\/[^/]+\/estimate/.test(r.url()))
      estimates.push(new URL(r.url()).search);
  });
  await openCase(page, made.id);
  await untilHard(page);
  await untilSoft(page);
  const windows = await hardWindows(page);
  expect(windows.length).toBeGreaterThan(0);
  await expect(panel(page).getByText('The result is up to date (on the server).')).toBeVisible();
  await expect(
    softPart(page).getByText(/^The soft count is up to date \(on the server\)\./),
  ).toBeVisible();
  // Hard first, then soft over exactly the windows of the hard list and the ticked techniques.
  expect(posts.map((p) => p.stage)).toEqual(['hard', 'soft']);
  expect(posts[1]?.windows?.map((w) => w.id).sort()).toEqual([...windows].sort());
  expect(posts[1]?.technique_ids).toEqual([...TECHNIQUES].sort());
  expect(estimates).toEqual(['?stage=hard', `?stage=soft&windows=${windows.length}`]);
  await expect(
    softPanel(page)
      .getByText(/^Rules held: \d+ of [1-9]\d* tried$/)
      .first(),
  ).toBeVisible();
});

test.describe('with server compute switched off by the operator', () => {
  test.use({ serverEnv: COMPUTE_SERVER_OFF });

  test('a technique that needs the Swiss ephemeris is listed unavailable with its reason; the others still count', async ({
    page,
    diary,
  }) => {
    // The built-in soft pack runs everywhere, so a copy under another id asks the first technique for the Swiss ephemeris.
    const swiss = zipDir(SOFT_PACK, (path, text) => {
      if (path === 'method.yaml')
        return text
          .replace('id: rectification-soft\n', 'id: rectification-soft-swiss\n')
          .replace('publisher: builtin', 'publisher: e2e');
      if (path === 'techniques.yaml')
        return text.replace(
          'requires: [kernel.angles, ephemeris.astronomy]',
          'requires: [kernel.angles, ephemeris.swiss]',
        );
      return text;
    });
    const imported = await diary.importPack(swiss);
    expect(imported.ok(), await imported.text()).toBe(true);
    await diary.updateSettings({
      method_packs: { active: { rectification: 'rectification-soft-swiss' } },
    });
    const made = await createCase(diary, {
      title: 'Server off',
      settings: { ...BASE, soft: { enabled: true, techniques: TECHNIQUES } },
      answers: ANSWERS,
    });
    await openCase(page, made.id);
    await untilHard(page);
    await untilSoft(page);

    const reason =
      'The operator of this server has turned server compute off, and no other runner here provides it.';
    // Beside the search, on every step of the case ...
    await expect(
      page
        .getByTestId('unavailable-list')
        .getByText(
          `Technique “Transits to the angles”: ${reason} It needs the Swiss Ephemeris, which only the server has.`,
        ),
    ).toBeVisible();
    // ... and with the soft evidence, where it is told not to count.
    const counts = softPanel(page);
    await expect(counts.getByText('Techniques that cannot run here')).toBeVisible();
    await expect(
      counts.getByText(
        `Transits to the angles: ${reason} It needs the Swiss Ephemeris, which only the server has.`,
      ),
    ).toBeVisible();
    // The technique that can run did, and the one that cannot is not counted as if it had.
    await expect(counts.getByText(/^Rules held: \d+ of [1-9]\d* tried$/).first()).toBeVisible();
    await expect(
      counts.locator('summary', { hasText: 'Source of Luck-period and flow-year stems' }),
    ).toBeVisible();
  });
});
