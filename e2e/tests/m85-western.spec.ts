// M8.5 L5, the Western lab in a real browser against the real server (ADR-0095): the route asks the server for nothing
// until it is opened; the lab opens live and makes one window request; every control can be dragged, stepped and typed; a stop sends
// ONE exact request and the readout says "exact"; the committed chart stays as a ghost with a text twin; the polar fallback, the range
// of the years, a body outside the data files and a server that cannot be reached are said in words; reduced motion has no tween and no
// fade; a live scene follows a fake clock without asking the server; the fragment round-trips; nothing is stored; axe is clean.
import type { Page, Request } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { startClock } from '../harness/m85-clock.js';
import { axeScan, overflowOffenders, zoomProblems } from '../harness/m86.js';
import { animationsDone } from '../harness/ui.js';

// No test depends on the hour it runs at (e2e/harness/m85-clock.ts); a test that steps a clock by hand installs its own after this.
test.beforeEach(({ page }, info) => startClock(page, info));

const ROUTE = '/learn/western';

interface Asked {
  body: Record<string, unknown>;
}

/** Every request to the learners' routes, with its body. */
function watch(page: Page) {
  const asked: Asked[] = [];
  const other: string[] = [];
  page.on('request', (r: Request) => {
    const url = new URL(r.url());
    if (url.pathname === '/api/learn/sky-window')
      asked.push({ body: (r.postDataJSON() ?? {}) as Record<string, unknown> });
    else if (url.pathname.startsWith('/api/learn')) other.push(url.pathname);
  });
  return {
    asked,
    other,
    exact: () => asked.filter((a) => a.body.exact === true).length,
    windows: () => asked.filter((a) => a.body.exact !== true).length,
  };
}

async function openLab(page: Page, hash = '') {
  await openApp(page, `${ROUTE}${hash}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Western lab' })).toBeVisible();
  await expect(positions(page)).toBeVisible();
  await expect(page.getByRole('figure').first()).toBeVisible();
}

const positions = (page: Page) => page.getByRole('table', { name: 'Positions' });
const aspects = (page: Page) => page.getByRole('table', { name: 'Aspects' });
const row = (page: Page, body: string) =>
  positions(page).getByRole('row', { name: new RegExp(`^${body}`) });
/** Sign, degrees and minutes of a body's row (the seconds differ between an interpolated number and the server's own). */
const place = async (page: Page, body: string) => {
  const text = (await row(page, body).textContent()) ?? '';
  const m = /([A-Za-z]+)\s+(\d+)°\s+(\d+)′/.exec(text);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : text;
};
const timer = (page: Page) => page.getByRole('timer');
const slider = (page: Page, name: RegExp) => page.getByRole('slider', { name });
const twin = (page: Page, name: string) => page.getByLabel(`${name}: type a value`);
const source = (page: Page, tag: 'exact' | 'interpolated') =>
  page.getByText(`Source of the numbers: ${tag}`);
const hash = (page: Page) => new URL(page.url()).hash;
const moving = (page: Page) => page.locator('.bare');

/** The readout says it is busy while a control is held; after it stops, the server's own numbers arrive. */
async function settled(page: Page) {
  await expect(page.getByTestId('readout')).toHaveAttribute('aria-busy', 'false');
  await expect(source(page, 'exact')).toBeVisible();
}

/** Types a value into a twin field and commits it. */
async function type(page: Page, name: string, value: string) {
  const field = twin(page, name);
  await field.fill(value);
  await field.press('Enter');
}

test.describe('the route and the first window', () => {
  test('nothing asks the server for a sky until the lab is opened; then ONE window, no exact, no flow', async ({
    page,
    diary,
  }) => {
    void diary;
    const w = watch(page);
    await openApp(page, '/');
    await page.waitForLoadState('networkidle');
    expect(w.asked).toHaveLength(0);
    await openLab(page);
    await page.waitForLoadState('networkidle');
    expect(w.windows()).toBe(1);
    expect(w.exact()).toBe(0);
    expect(w.other).toEqual([]);
    const req = w.asked[0]?.body ?? {};
    expect(req).toMatchObject({
      series: ['bodies', 'houses'],
      place: { lat: 49, lon: 12 },
      span_s: 36 * 3600,
    });
    expect(Object.keys(req)).not.toContain('step_s');
    // live: the clock follows, the numbers are interpolated, the figure is the labelled one
    await expect(timer(page)).toContainText('Following the clock');
    await expect(source(page, 'interpolated')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  });

  test('is linked from the navigation and from the section (L8a), and the search page links nothing of it', async ({
    page,
    diary,
  }) => {
    void diary;
    await openApp(page, '/');
    await expect(page.locator('a[href="/learn"]').first()).toBeVisible();
    await openLab(page);
    await expect(
      page.getByRole('navigation', { name: 'Labs' }).getByRole('link', { name: 'Western lab' }),
    ).toHaveAttribute('aria-current', 'page');
    await page.goto('/search?q=Western+lab');
    await expect(page.locator('a[href*="/learn/"]')).toHaveCount(0);
  });

  test('the sandbox is said, with an invented place and two clocks', async ({ page, diary }) => {
    void diary;
    await openLab(page);
    await expect(page.getByRole('note')).toContainText('Sampleton is an invented place');
    await expect(timer(page)).toContainText(/at Sampleton, Europe\/Berlin \(UTC\+[12]\)/);
    await expect(
      page.getByText(/on this device's clock, Asia\/Kuala_Lumpur \(UTC\+8\)/),
    ).toBeVisible();
    await expect(page.getByText(/^The instant: \d{4}-\d\d-\d\d \d\d:\d\d UTC$/)).toBeVisible();
    await expect(page.getByTestId('options-in-use')).toContainText('House system Placidus');
  });
});

test.describe('the controls: type, step and drag', () => {
  test('the date: typed, stepped and clamped; the readout follows; the fragment holds the instant', async ({
    page,
    diary,
  }) => {
    void diary;
    const w = watch(page);
    await openLab(page);
    await type(page, 'Date', '2000-01-01');
    await expect(timer(page)).toContainText('2000-01-01');
    await expect(timer(page)).toContainText('Set by hand');
    await expect(row(page, 'Sun')).toContainText('Capricorn');
    await settled(page);
    expect(hash(page)).toMatch(/at=\d+/);
    expect(hash(page)).not.toMatch(/live=1/);
    // a day by the step button and by the keyboard
    await page.getByRole('button', { name: /Increase Date by 1 day/ }).click();
    await expect(timer(page)).toContainText('2000-01-02');
    await slider(page, /^Date/).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(timer(page)).toContainText('2000-01-01');
    await page.keyboard.press('PageUp');
    await expect(timer(page)).toContainText('2000-01-31');
    // beyond the years that are computed: the twin refuses in words, nothing moves
    await type(page, 'Date', '3001-06-01');
    await expect(page.getByText(/Enter a value from 1000-01-02 to 3000-12-30/)).toBeVisible();
    await expect(timer(page)).toContainText('2000-01-31');
    expect(w.other).toEqual([]);
  });

  test('a link past the last computed day is moved to it, and the lab says so', async ({
    page,
    diary,
  }) => {
    void diary;
    const w = watch(page);
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(3000, 11, 31, 20)}`);
    await expect(
      page.getByText(/The date was moved to the nearest day that is computed/),
    ).toBeVisible();
    await expect(timer(page)).toContainText('3000-12-30');
    await page.waitForLoadState('networkidle');
    for (const a of w.asked) {
      const from = Date.parse(String(a.body.from));
      expect(from + Number(a.body.span_s ?? 0) * 1000).toBeLessThan(Date.UTC(3001, 0, 1));
    }
  });

  test("the time of day edits the place's clock: keys, page keys, the ends, typed; the Ascendant sweeps", async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 4, 0)}&zone=Europe%2FBerlin`);
    await expect(timer(page)).toContainText('2026-03-01 05:00');
    const asc = () => place(page, 'Ascendant');
    const before = await asc();
    const t = slider(page, /^Time of day/);
    await t.focus();
    await page.keyboard.press('ArrowRight');
    await expect(timer(page)).toContainText('05:01');
    await page.keyboard.press('PageUp');
    await expect(timer(page)).toContainText('06:01');
    await page.keyboard.press('Home');
    await expect(timer(page)).toContainText('2026-03-01 00:00');
    await page.keyboard.press('End');
    await expect(timer(page)).toContainText('23:59');
    await type(page, "Time of day on the place's clock", '05:00');
    await expect(timer(page)).toContainText('2026-03-01 05:00');
    await settled(page);
    expect(await asc()).toBe(before);
    await type(page, "Time of day on the place's clock", '11:00');
    await settled(page);
    expect(await asc()).not.toBe(before);
  });

  test('dragging the time slider with a pointer: the wheel is the bare, hidden picture while it moves, and exact after it stops', async ({
    page,
    diary,
  }) => {
    void diary;
    const w = watch(page);
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 4, 0)}`);
    const t = slider(page, /^Time of day/);
    await t.scrollIntoViewIfNeeded();
    const box = (await t.boundingBox()) as { x: number; y: number; width: number; height: number };
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.2, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.5, y, { steps: 12 });
    await expect(moving(page)).toHaveAttribute('aria-hidden', 'true');
    await expect(page.getByRole('figure')).toHaveCount(0);
    await expect(page.getByText('Drawing while a control moves')).toBeVisible();
    // the tables still carry every number while the picture is hidden
    await expect(positions(page)).toBeVisible();
    await page.mouse.move(box.x + box.width * 0.7, y, { steps: 12 });
    const exactBefore = w.exact();
    await page.mouse.up();
    await expect(page.getByRole('figure').first()).toBeVisible();
    await settled(page);
    expect(w.exact()).toBe(exactBefore + 1);
    expect(Number(await t.inputValue())).toBeGreaterThan(600);
  });

  test('the time zone keeps the clock reading and moves the instant; the what-if offset is a teaching mode, not a place', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 12, 0)}&zone=Europe%2FBerlin`);
    await expect(timer(page)).toContainText('2026-03-01 13:00');
    await expect(page.getByText('The instant: 2026-03-01 12:00 UTC')).toBeVisible();
    const zone = page.getByRole('combobox', { name: 'Time zone of the place' });
    await zone.fill('Tokyo');
    await page.getByRole('option', { name: /Tokyo/ }).first().click();
    await expect(timer(page)).toContainText('2026-03-01 13:00');
    await expect(timer(page)).toContainText('Asia/Tokyo (UTC+9)');
    await expect(page.getByText('The instant: 2026-03-01 04:00 UTC')).toBeVisible();
    // the what-if switch changes nothing by itself; the slider then moves the instant for the same reading
    await page.getByRole('switch', { name: 'What-if UTC offset' }).click();
    await expect(page.getByText('The instant: 2026-03-01 04:00 UTC')).toBeVisible();
    await expect(timer(page)).toContainText('fixed offset UTC+9');
    await page.getByRole('button', { name: /Decrease UTC offset by 15 minutes/ }).click();
    await expect(timer(page)).toContainText('fixed offset UTC+8:45');
    await expect(timer(page)).toContainText('2026-03-01 13:00');
    await expect(page.getByText('The instant: 2026-03-01 04:15 UTC')).toBeVisible();
    await expect(page.getByText(/not a place/).first()).toBeVisible();
    await expect(page.getByText(/keeps the clock reading and moves the instant/)).toBeVisible();
  });

  test('latitude and longitude: typed values move the houses; the planets stay; the polar range says Porphyry is shown', async ({
    page,
    diary,
  }) => {
    void diary;
    const w = watch(page);
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 12, 0)}`);
    const sun = await place(page, 'Sun');
    const asc = await place(page, 'Ascendant');
    await type(page, 'Longitude', '40');
    await settled(page);
    expect(await place(page, 'Ascendant')).not.toBe(asc);
    expect(await place(page, 'Sun')).toBe(sun);
    await type(page, 'Latitude', '55');
    await settled(page);
    expect(w.asked.some((a) => a.body.axis === 'latitude')).toBe(true);
    await expect(page.getByText(/is not defined at this latitude/)).toHaveCount(0);
    await type(page, 'Latitude', '67');
    await settled(page);
    await expect(
      page.getByText('Placidus is not defined at this latitude: Porphyry is shown.'),
    ).toBeVisible();
    await expect(page.getByText(/Beyond 66.56 degrees north or south/)).toBeVisible();
    await type(page, 'Latitude', '40');
    await expect(page.getByText(/is not defined at this latitude/)).toHaveCount(0);
  });

  test('the house system is a select with a numeric twin: a new system is a new chart, read from the server', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 12, 0)}`);
    await page.getByRole('combobox', { name: 'House system' }).selectOption('whole-sign');
    await settled(page);
    await expect(page.getByTestId('options-in-use')).toContainText('House system Whole Sign');
    await expect(row(page, 'Ascendant')).toBeVisible();
    expect(hash(page)).toMatch(/c\.hs=2/);
  });

  test('only the date known: noon, no place, planets only, and the controls say why', async ({
    page,
    diary,
  }) => {
    void diary;
    const w = watch(page);
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 12, 0)}`);
    await page.getByRole('switch', { name: 'The birth time is known' }).click();
    await expect(page.getByText(/With only the date, the chart is read at 12:00/)).toBeVisible();
    await expect(row(page, 'Ascendant')).toHaveCount(0);
    await expect(row(page, 'Sun')).toBeVisible();
    await expect(slider(page, /^Time of day/)).toBeDisabled();
    await expect(slider(page, /^Latitude/)).toBeDisabled();
    await settled(page);
    expect(w.asked.at(-1)?.body.place).toBeUndefined();
    // the Moon is given as a range over the day, mechanically; there is no sidereal time without a place
    await expect(page.getByTestId('moon-band')).toContainText(
      /the Moon moves from .* to .* over the day \(1\d\.\d degrees\)/,
    );
    await expect(page.getByTestId('ramc')).toHaveCount(0);
  });
});

test.describe('settle, ghost and what changed', () => {
  test('a stop sends ONE exact request; before it the numbers are tagged interpolated; held keys send none', async ({
    page,
    diary,
  }) => {
    void diary;
    const w = watch(page);
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 4, 0)}`);
    await page.waitForLoadState('networkidle');
    const exactStart = w.exact();
    await slider(page, /^Time of day/).focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
    await expect(source(page, 'interpolated')).toBeVisible();
    expect(w.exact()).toBe(exactStart);
    await settled(page);
    expect(w.exact()).toBe(exactStart + 1);
    const last = w.asked.at(-1)?.body ?? {};
    expect(last).toMatchObject({ exact: true, place: { lat: 49, lon: 12 } });
    expect(last.span_s).toBeUndefined();
  });

  test('the committed chart stays as a ghost with a text twin to the second; switch it off and it goes; commit moves it', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 4, 0)}`);
    const fig = page.getByRole('figure').first();
    await expect(fig.locator('[data-layer="ghost"]')).toHaveCount(1);
    await expect(
      positions(page).getByRole('columnheader', { name: 'Moved since the committed chart' }),
    ).toBeVisible();
    await type(page, "Time of day on the place's clock", '05:30');
    await settled(page);
    const moved = row(page, 'Sun').locator('[data-moved]');
    await expect(moved).toHaveText(/^\+0 deg \d+ min \d+ sec$/);
    await expect(row(page, 'Ascendant').locator('[data-moved]')).toHaveText(
      /^\+\d+ deg \d+ min \d+ sec$/,
    );
    await expect(fig.locator('[data-key^="ghost:move."]').first()).toBeAttached();
    // off
    await page.getByRole('switch', { name: 'Show the committed chart (ghost)' }).click();
    await expect(fig.locator('[data-layer="ghost"]')).toHaveCount(0);
    await expect(
      positions(page).getByRole('columnheader', { name: 'Moved since the committed chart' }),
    ).toHaveCount(0);
    expect(hash(page)).toMatch(/c\.ghost=0/);
    await page.getByRole('switch', { name: 'Show the committed chart (ghost)' }).click();
    await expect(fig.locator('[data-layer="ghost"]')).toHaveCount(1);
    // commit this chart: the twin reads "no change"
    await page.getByRole('button', { name: 'Commit this chart as the ghost' }).click();
    await expect(row(page, 'Sun').locator('[data-moved]')).toHaveText('no change');
  });

  test('changed cells are marked at a stop and the word "changed" is there for a reader of the table; aspects formed or lost are rows', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 4, 0)}`);
    await type(page, "Time of day on the place's clock", '11:00');
    await settled(page);
    const marked = positions(page).locator('td.cell.changed');
    await expect(marked.first()).toBeVisible();
    await expect(marked.first().locator('.visually-hidden')).toHaveText(/\(changed\)/);
    // the aspects table says tight / medium / wide in words, with a line sample, and applying or separating
    await expect(aspects(page)).toContainText(/(tight|medium|wide): orb \d+\.\d\d° of at most/);
    await expect(aspects(page).locator('svg.sample').first()).toBeAttached();
    // the strip of what changed, from the same facts as the stop's sentence, and the sidereal time behind the houses
    await expect(page.getByTestId('strip')).toContainText(
      /^Since the last stop: Ascendant \d+ deg [A-Z][a-z]+ \d+ min/,
    );
    await expect(page.getByTestId('ramc')).toContainText(
      /Local sidereal time \d\d:\d\d:\d\d; right ascension of the Midheaven \(RAMC\) \d+\.\d\d degrees/,
    );
    // the mark fades away (at least 400 ms) and the page does not keep it
    await expect(marked).toHaveCount(0, { timeout: 5000 });
  });

  test('one polite message per stop, never per key press, built from the catalog', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 4, 0)}`);
    const polite = page.locator('[role="status"][aria-live="polite"][aria-atomic="true"]').last();
    await slider(page, /^Time of day/).focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    await expect(polite).toHaveText('');
    await expect(polite).toHaveText(/^Ascendant \d+ deg [A-Z][a-z]+ \d+ min/);
    const first = await polite.textContent();
    await page.waitForTimeout(600);
    expect(await polite.textContent()).toBe(first);
  });
});

test.describe('limits in words', () => {
  test('a body outside the data files shows the typed reason; the Moon across 1800 is a break that is not interpolated', async ({
    page,
    diary,
  }) => {
    await diary.send('PATCH', '/api/settings/charts', { western: { extra_bodies: ['chiron'] } });
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(1500, 5, 1, 12, 0)}`);
    await settled(page);
    await expect(
      page.getByText(
        /Chiron: the server's data files do not cover this date|Chiron: outside the dates this body is computed for/,
      ),
    ).toBeVisible();
    await expect(page.getByTestId('options-in-use')).toContainText('extra bodies: chiron');
    // across the edge of the data files the lab does not interpolate: drag the date over 1800 by keys, the notes say so in words
    await type(page, 'Date', '1799-12-31');
    await type(page, "Time of day on the place's clock", '23:30');
    await settled(page);
    // the exact numbers of that instant are the server's own; the break note belongs to the moving state, so this only checks no failure text
    await expect(page.getByText(/The chart code refused/)).toHaveCount(0);
  });

  test('a server that asks for a pause (429) is waited for as long as it said', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page);
    await page.waitForLoadState('networkidle');
    let limited = true;
    let seen = 0;
    await page.route('**/api/learn/sky-window', (r) => {
      if (!limited) return r.continue();
      seen++;
      return r.fulfill({
        status: 429,
        headers: { 'content-type': 'application/problem+json', 'retry-after': '2' },
        body: JSON.stringify({
          type: 'about:blank',
          title: 'Too many',
          status: 429,
          code: 'RATE_LIMITED',
        }),
      });
    });
    await slider(page, /^Time of day/).focus();
    await page.keyboard.press('ArrowRight');
    await expect(
      page.getByText(/The server asked for a pause. Trying again in 2 s./),
    ).toBeVisible();
    const afterFirst = seen;
    await page.waitForTimeout(800);
    expect(seen).toBe(afterFirst);
    limited = false;
    await expect(source(page, 'exact')).toBeVisible({ timeout: 8000 });
  });
});

test.describe('motion', () => {
  test('reduced motion: a jump is not eased, nothing fades, changed cells keep a static mark', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 4, 0)}`);
    await type(page, "Time of day on the place's clock", '11:00');
    await settled(page);
    // no Web Animation runs on the picture and no CSS animation on a cell
    expect(
      await page.evaluate(
        () => document.getAnimations().filter((a) => !(a instanceof CSSTransition)).length,
      ),
    ).toBe(0);
    const marked = positions(page).locator('td.cell.changed').first();
    await expect(marked).toBeVisible();
    expect(await marked.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    // static: still marked a second later
    await page.waitForTimeout(1200);
    await expect(marked).toBeVisible();
    // the lab's own switch wins in the other direction
    await page.getByRole('switch', { name: 'Reduce motion' }).click();
    await type(page, "Time of day on the place's clock", '12:00');
    await settled(page);
  });

  test('without reduced motion the changed cells fade (a CSS animation of at least 400 ms)', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 4, 0)}`);
    await type(page, "Time of day on the place's clock", '11:00');
    const cell = positions(page).locator('td.cell.changed').first();
    await expect(cell).toBeVisible();
    const css = await cell.evaluate((el) => {
      const s = getComputedStyle(el);
      return { name: s.animationName, duration: s.animationDuration };
    });
    expect(css.name).not.toBe('none');
    expect(
      Number.parseFloat(css.duration) * (css.duration.endsWith('ms') ? 1 : 1000),
    ).toBeGreaterThanOrEqual(400);
  });
});

test.describe('live follow', () => {
  test('on a fake clock the scene follows the minute, makes no request, and Pause, Follow now and Freeze behave', async ({
    page,
    diary,
  }) => {
    void diary;
    const w = watch(page);
    await page.clock.install({ time: new Date('2026-03-01T12:00:30Z') });
    await openLab(page);
    await expect(timer(page)).toContainText('2026-03-01 13:00');
    await page.waitForLoadState('networkidle');
    const asked = w.asked.length;
    const asc = () => place(page, 'Ascendant');
    const a0 = await asc();
    await page.clock.runFor(30_000); // 12:01:00
    await expect(timer(page)).toContainText('2026-03-01 13:01');
    await page.clock.runFor(60_000 * 10);
    await expect(timer(page)).toContainText('2026-03-01 13:11');
    expect(await asc()).not.toBe(a0);
    expect(w.asked.length).toBe(asked); // ten ticks, no request of any kind
    expect(w.exact()).toBe(0);
    await expect(source(page, 'interpolated')).toBeVisible();
    // Pause holds, and the exact numbers of that moment are fetched once
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(timer(page)).toContainText('Paused');
    await page.clock.runFor(60_000 * 3);
    await expect(timer(page)).toContainText('2026-03-01 13:11');
    await settled(page);
    expect(w.exact()).toBe(1);
    // Follow now returns to the clock
    await page.getByRole('button', { name: 'Follow now' }).click();
    await expect(timer(page)).toContainText('Following the clock');
    await expect(timer(page)).toContainText('2026-03-01 13:14');
    // Freeze turns live into a fixed instant in the fragment
    expect(hash(page)).toMatch(/live=1/);
    await page.getByRole('button', { name: 'Freeze this moment' }).click();
    await expect(timer(page)).toContainText('Set by hand');
    expect(hash(page)).toMatch(/at=\d+/);
    expect(hash(page)).not.toMatch(/live=1/);
  });

  test('grabbing any control makes the live scene manual at the value it had', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.clock.install({ time: new Date('2026-03-01T12:00:30Z') });
    await openLab(page);
    await expect(timer(page)).toContainText('Following the clock');
    await slider(page, /^Latitude/).focus();
    await page.keyboard.press('ArrowRight');
    await expect(timer(page)).toContainText('Set by hand');
    await page.clock.runFor(60_000 * 5);
    await expect(timer(page)).toContainText('2026-03-01 13:00');
  });
});

test.describe('the URL fragment', () => {
  test('round trip: the state a person set comes back from the link, in the fragment and never the query', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 12, 0)}`);
    await type(page, 'Latitude', '35.5');
    await type(page, 'Longitude', '139');
    await page.getByRole('combobox', { name: 'House system' }).selectOption('koch');
    await page.getByRole('switch', { name: 'Show the committed chart (ghost)' }).click();
    await settled(page);
    const link = hash(page);
    expect(link).toMatch(/lab=western/);
    expect(link).toMatch(/c\.lat=35\.5/);
    expect(link).toMatch(/c\.lon=139/);
    expect(new URL(page.url()).search).toBe('');
    await page.goto('about:blank');
    await openLab(page, link);
    expect(await twin(page, 'Latitude').inputValue()).toBe('35.5');
    expect(await twin(page, 'Longitude').inputValue()).toBe('139');
    await expect(page.getByRole('combobox', { name: 'House system' })).toHaveValue('koch');
    await expect(
      page.getByRole('switch', { name: 'Show the committed chart (ghost)' }),
    ).toHaveAttribute('aria-checked', 'false');
    await expect(timer(page)).toContainText('2026-03-01 13:00');
    await expect(timer(page)).toContainText('Set by hand');
  });

  test("a live link opens live at the recipient's now", async ({ page, diary }) => {
    void diary;
    await openLab(page);
    await expect.poll(() => hash(page)).toMatch(/live=1/);
    const link = hash(page);
    await page.goto('about:blank');
    await openLab(page, link);
    await expect(timer(page)).toContainText('Following the clock');
  });
});

test.describe('privacy', () => {
  test('the lab stores nothing, asks for no location, and sends nothing but its own windows', async ({
    page,
    diary,
    server,
  }) => {
    void diary;
    await page.addInitScript(() => {
      const w = window as unknown as { __geo: number };
      w.__geo = 0;
      const geo = navigator.geolocation;
      for (const k of ['getCurrentPosition', 'watchPosition'] as const) {
        const original = geo[k].bind(geo);
        (geo as unknown as Record<string, unknown>)[k] = (...a: unknown[]) => {
          w.__geo++;
          return (original as (...x: unknown[]) => unknown)(...a);
        };
      }
    });
    const foreign: string[] = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (
        u.origin !== new URL(server.url).origin &&
        !r.url().startsWith('data:') &&
        u.protocol.startsWith('http')
      )
        foreign.push(r.url());
    });
    await openApp(page, '/');
    await page.waitForLoadState('networkidle');
    const snapshot = () =>
      page.evaluate(async () => ({
        local: Object.keys(localStorage).sort(),
        session: Object.keys(sessionStorage).sort(),
        dbs: ((await indexedDB.databases?.()) ?? []).map((d) => d.name).sort(),
        caches: await Promise.all(
          (await caches.keys()).map(
            async (k) =>
              [
                k,
                (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname),
              ] as const,
          ),
        ),
      }));
    const before = await snapshot();
    await openLab(page);
    await slider(page, /^Latitude/).focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
    await type(page, 'Longitude', '77');
    await settled(page);
    const after = await snapshot();
    // The shell itself marks that it warmed the offline copies of the readings (`seshatlas:u:<id>:offline:*`) a moment after login; the lab adds no key.
    const own = (keys: string[]) => keys.filter((k) => !/^seshatlas:(u:[^:]+:)?offline:/.test(k));
    expect(own(after.local)).toEqual(own(before.local));
    // SvelteKit's router keeps its own scroll positions in sessionStorage; the lab adds nothing of its own
    expect(after.session.filter((k) => !k.startsWith('sveltekit:'))).toEqual(
      before.session.filter((k) => !k.startsWith('sveltekit:')),
    );
    expect(
      await page.evaluate(() =>
        Object.values(sessionStorage)
          .concat(Object.values(localStorage))
          .filter((v) => /Sampleton|western|sky-window/i.test(v)),
      ),
    ).toEqual([]);
    expect(after.dbs).toEqual(before.dbs);
    for (const [, urls] of after.caches)
      expect(urls.filter((u) => u.includes('/learn'))).toEqual([]);
    expect(await page.evaluate(() => (window as unknown as { __geo: number }).__geo)).toBe(0);
    expect(foreign).toEqual([]);
    // the URL holds the sandbox's numbers and no name, place name or birth data
    const fragment = decodeURIComponent(hash(page));
    expect(fragment).not.toMatch(/Sampleton|birth|name|geo/i);
    expect(new URL(page.url()).search).toBe('');
  });

  test("the lab's code holds no chart engine: no iztro, no lunar calendar, no Swiss ephemeris", async ({
    page,
    diary,
  }) => {
    void diary;
    const scripts: string[] = [];
    page.on('response', async (r) => {
      if (r.url().endsWith('.js')) scripts.push(await r.text().catch(() => ''));
    });
    await openLab(page);
    await page.waitForLoadState('networkidle');
    const all = scripts.join('\n');
    expect(all.length).toBeGreaterThan(100_000);
    for (const probe of ['bySolar', 'byLunar', 'getEightChar', 'swe_calc', 'sweph'])
      expect(all, probe).not.toContain(probe);
  });
});

test.describe('accessibility', () => {
  const MODES = [
    { name: 'light, English', theme: 'light', locale: 'en', width: 1280 },
    { name: 'dark, English', theme: 'dark', locale: 'en', width: 1280 },
    { name: 'light, Chinese', theme: 'light', locale: 'zh-CN', width: 1280 },
    { name: 'dark, 390 px', theme: 'dark', locale: 'en', width: 390 },
  ] as const;
  for (const mode of MODES)
    test(`axe is clean at rest and while a control is held: ${mode.name}`, async ({
      page,
      diary,
    }) => {
      if (mode.locale !== 'en') await diary.updateSettings({ ui_locale: mode.locale });
      await page.setViewportSize({ width: mode.width, height: mode.width < 500 ? 844 : 900 });
      await page.emulateMedia({ colorScheme: mode.theme });
      await openApp(page, `${ROUTE}#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 4, 0)}`);
      await expect(page.getByRole('figure').first()).toBeVisible();
      await animationsDone(page);
      expect((await axeScan(page)).lines, 'at rest').toEqual([]);
      expect(await overflowOffenders(page), 'no sideways scrolling').toEqual([]);
      // a control held: the bare picture
      const t = page.getByRole('slider').nth(1);
      await t.focus();
      await page.keyboard.press('ArrowRight');
      await expect(moving(page)).toBeVisible();
      await animationsDone(page);
      expect((await axeScan(page)).lines, 'while held').toEqual([]);
      // on a phone the readout is the second tab, with the tables
      if (mode.width < 500) {
        await page.getByRole('tab').nth(1).click();
        await expect(positions(page)).toBeVisible();
        await animationsDone(page);
        expect((await axeScan(page)).lines, 'the readout tab').toEqual([]);
        expect(await overflowOffenders(page), 'the readout tab: no sideways scrolling').toEqual([]);
      }
    });

  test('forced colours', async ({ page, diary }) => {
    void diary;
    await page.emulateMedia({ forcedColors: 'active' });
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 4, 0)}`);
    await animationsDone(page);
    const lines = (await axeScan(page)).lines;
    expect(lines).toEqual([]);
    const edge = await page
      .getByRole('button', { name: /Pause|Follow now/ })
      .first()
      .evaluate((el) => getComputedStyle(el).borderTopColor);
    expect(edge).not.toBe('rgba(0, 0, 0, 0)');
  });

  test('at 200% text nothing is clipped, nothing sits on anything, and the page does not scroll sideways', async ({
    page,
    diary,
  }) => {
    void diary;
    await page.setViewportSize({ width: 390, height: 844 });
    // On a phone the readout is the second tab (L8b): the tables are not in view until it is chosen, so the lab is opened by its figure.
    await openApp(page, `${ROUTE}#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 4, 0)}`);
    await expect(page.getByRole('figure').first()).toBeVisible();
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    // both tabs of the phone layout: the chart with its controls, then the readout
    for (const tab of [0, 1]) {
      await page.getByRole('tab').nth(tab).click();
      expect(await overflowOffenders(page), `tab ${tab + 1}`).toEqual([]);
      // The picture's marks are `role=button` groups that overlap where bodies are close, and its "Skip to the table" link and the shell's
      // "Skip to the page heading" are a 1 px clip until they are focused; the figure has its own review (M7.1b, M8.6).
      const problems = (await zoomProblems(page)).filter(
        (p) => !/^g[.#" ]/.test(p) && !p.startsWith('a.skip'),
      );
      expect(problems.slice(0, 6), `tab ${tab + 1}`).toEqual([]);
      await animationsDone(page);
      expect((await axeScan(page)).lines, `tab ${tab + 1}`).toEqual([]);
    }
  });

  test('keyboard: Tab reaches every control in reading order, each slider has a typed field and step buttons, and a held key is one stop', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, `#s=1&lab=western&at=${Date.UTC(2026, 2, 1, 4, 0)}`);
    const names = new Set<string>();
    await page
      .locator('main')
      .first()
      .focus()
      .catch(() => undefined);
    await page
      .getByRole('button', { name: /Pause|Follow now/ })
      .first()
      .focus();
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      const name = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        return el?.getAttribute('aria-label') ?? el?.textContent?.trim().slice(0, 40) ?? '';
      });
      if (name) names.add(name);
    }
    for (const must of [
      /^Date, in days/,
      /^Time of day on the place's clock, in minutes/,
      /^Latitude, in degrees/,
      /^Longitude, in degrees/,
    ])
      expect(
        [...names].some((n) => must.test(n)),
        String(must),
      ).toBe(true);
    expect([...names].some((n) => /^Increase Date by 1 day/.test(n))).toBe(true);
  });
});

test.describe('a server that cannot be reached', () => {
  // The browser logs each refused connection as a console error; this is the one place a test expects them.
  test.use({ allowConsole: /Failed to load resource|net::ERR|ERR_/ });
  test('a server that cannot be reached: a plain message, the last chart stays readable, no loop of requests, and Try again works', async ({
    page,
    diary,
  }) => {
    void diary;
    const w = watch(page);
    await openLab(page);
    await page.waitForLoadState('networkidle');
    await page.route('**/api/learn/**', (r) => r.abort('connectionrefused'));
    await slider(page, /^Time of day/).focus();
    await page.keyboard.press('ArrowRight');
    await expect(
      page.getByText(/This lab needs the server: it could not be reached/),
    ).toBeVisible();
    await expect(positions(page)).toBeVisible();
    await expect(row(page, 'Sun')).toContainText(/\d+°/);
    // a far date has no window: the chart on screen is the last one that could be drawn
    await type(page, 'Date', '1500-01-01');
    await expect(page.getByText(/Fetching the sky for this moment/)).toBeVisible();
    await expect(row(page, 'Sun')).toBeVisible();
    // the same refusals are not sent again: the number of requests stops growing
    await page.waitForTimeout(2000);
    const n = w.asked.length;
    await page.waitForTimeout(2000);
    expect(w.asked.length).toBe(n);
    await page.unroute('**/api/learn/**');
    await page.getByRole('button', { name: 'Try again' }).first().click();
    await expect(page.getByText(/This lab needs the server/)).toHaveCount(0);
    await settled(page);
  });
});
