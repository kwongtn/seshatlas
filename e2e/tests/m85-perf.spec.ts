// M8.5 L5, the frame budget of the Western lab (plan 12, ADR-0089 section 4, ADR-0095): CPU throttle 4x through CDP, 120 frames of a
// keyboard-held slider, and the bar of the plan: a median of at least 50 frames per second, no frame over 50 ms, one request in flight.
// The frames are the page's own `requestAnimationFrame` timestamps. A machine under load adds noise: a failing run is repeated alone
// before it is believed (`--repeat-each` and `--workers=1`), and the numbers of every run are attached. The bar is not weakened here:
// if it is missed, the lab cuts cost in a fixed order (ghost off while held, bare picture while held, fewer overlay marks while held).
import type { Page } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';

const FRAMES = 120;
const AT = Date.UTC(2026, 2, 1, 4, 0);

interface Measure {
  fps: number;
  worst: number;
  over50: number;
  frames: number;
  flightMax: number;
  windows: number;
  exact: number;
}

/** Holds the right arrow on the focused slider for FRAMES frames at 1x or 4x and returns what the page's frames did. */
async function hold(page: Page, label: RegExp, rate: number): Promise<Measure> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  let flight = 0;
  let flightMax = 0;
  let windows = 0;
  let exact = 0;
  page.on('request', (r) => {
    if (!r.url().includes('/api/learn/')) return;
    flight++;
    flightMax = Math.max(flightMax, flight);
    if (r.postDataJSON()?.exact === true) exact++;
    else windows++;
  });
  const done = () => {
    flight = Math.max(0, flight - 1);
  };
  page.on('requestfinished', (r) => r.url().includes('/api/learn/') && done());
  page.on('requestfailed', (r) => r.url().includes('/api/learn/') && done());

  const slider = page.getByRole('slider', { name: label });
  await slider.focus();
  await page.evaluate(() => {
    const w = window as unknown as { __d: number[]; __go: boolean };
    w.__d = [];
    w.__go = true;
    let last: number | undefined;
    const tick = (ts: number) => {
      if (last !== undefined) w.__d.push(ts - last);
      last = ts;
      if (w.__go) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  // A held key repeats at the rate of the keyboard; one press per frame keeps the wheel changing in every frame.
  for (let i = 0; i < FRAMES; i++) {
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(15);
  }
  const d = await page.evaluate(() => {
    const w = window as unknown as { __d: number[]; __go: boolean };
    w.__go = false;
    return w.__d;
  });
  await page.keyboard.up('ArrowRight');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const sorted = [...d].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 1000;
  return {
    fps: Math.round((1000 / median) * 10) / 10,
    worst: Math.round(Math.max(...d) * 10) / 10,
    over50: d.filter((x) => x > 50).length,
    frames: d.length,
    flightMax,
    windows,
    exact,
  };
}

for (const [name, ghost] of [
  ['with the ghost drawn while the control is held', true],
  ['with the ghost off', false],
] as const)
  test(`4x CPU: ${FRAMES} frames of a held key, ${name}: median at least 50 fps, no frame over 50 ms, one request in flight`, async ({
    page,
    diary,
  }, testInfo) => {
    void diary;
    await openApp(page, `/learn/western#s=1&lab=western&at=${AT}${ghost ? '' : '&c.ghost=0'}`);
    await expect(page.getByRole('figure').first()).toBeVisible();
    await expect(page.getByText('Source of the numbers: exact')).toBeVisible();
    const m = await hold(page, /^Time of day/, 4);
    await testInfo.attach('frames.json', {
      body: JSON.stringify({ name, ...m }, null, 2),
      contentType: 'application/json',
    });
    console.log(`PERF ${name}: ${JSON.stringify(m)}`);
    expect(m.frames, 'the page drew frames').toBeGreaterThan(FRAMES / 2);
    expect(m.fps, `median frame rate ${JSON.stringify(m)}`).toBeGreaterThanOrEqual(50);
    expect(m.worst, `worst frame ${JSON.stringify(m)}`).toBeLessThanOrEqual(50);
    expect(m.flightMax, 'one request in flight').toBeLessThanOrEqual(1);
  });

test('4x CPU: 120 days of a held key on the date slider: the window of the date axis is asked for once, never two requests at a time, and the bar holds', async ({
  page,
  diary,
}, testInfo) => {
  void diary;
  await openApp(page, `/learn/western#s=1&lab=western&at=${AT}`);
  await expect(page.getByRole('figure').first()).toBeVisible();
  await expect(page.getByText('Source of the numbers: exact')).toBeVisible();
  const m = await hold(page, /^Date/, 4);
  await testInfo.attach('frames-date.json', {
    body: JSON.stringify(m, null, 2),
    contentType: 'application/json',
  });
  console.log(`PERF date: ${JSON.stringify(m)}`);
  expect(m.fps, JSON.stringify(m)).toBeGreaterThanOrEqual(50);
  expect(m.worst, JSON.stringify(m)).toBeLessThanOrEqual(50);
  expect(m.flightMax, 'one request in flight').toBeLessThanOrEqual(1);
  // 120 days move 120 times across a window of half a year: one window, at most one more at an edge, and no exact request while held
  expect(m.windows).toBeLessThanOrEqual(3);
  expect(m.exact).toBe(0);
});

test('1x: the same hold, for the record (the budget is the 4x one)', async ({
  page,
  diary,
}, testInfo) => {
  void diary;
  await openApp(page, `/learn/western#s=1&lab=western&at=${AT}`);
  await expect(page.getByRole('figure').first()).toBeVisible();
  await expect(page.getByText('Source of the numbers: exact')).toBeVisible();
  const m = await hold(page, /^Time of day/, 1);
  await testInfo.attach('frames-1x.json', {
    body: JSON.stringify(m, null, 2),
    contentType: 'application/json',
  });
  console.log(`PERF 1x: ${JSON.stringify(m)}`);
  expect(m.fps).toBeGreaterThanOrEqual(50);
});
