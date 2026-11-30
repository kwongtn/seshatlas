// MM.D, the two screen-only sky pictures of "Calendar and sky" (docs/handoffs/mm-diagrams-status.md 3.6): the moon phase ring in the
// moon block and the ring of the 24 solar terms (节气) in the lunar block, on the reading page and on the person's page (Derived charts).
// Moon and lunar are context snapshots, not chart providers, so there is no Save, no export request and no print view. Each picture is
// one labelled image; the lists beside it are its twin (the eight phases with the current one named, the 24 terms with the current and
// the next named). Nothing in either picture takes the keyboard focus; the only (i) is the 节气 term of the built-in 八字 guide (the
// moon ring has no term in any guide). Ink, muted and line tokens only: the current phase and term differ by stroke and word, not hue.
//
// Expected values are never written here: the phase, the lit percentage, the angle and the terms are "computed, not a published value",
// read back through the API (the reading's `context_snapshots`, the person's `derived_charts`) and compared with what the page draws.
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { fitsWidth, serious } from '../harness/m5.js';
import { person, shotsDir } from '../harness/m6.js';

type Snap = { provider_id: string; payload: Record<string, unknown> };
type Moon = { phase: string; phase_angle: number; illumination: number };
type Lunar = {
  ganzhi: Record<'year' | 'month' | 'day' | 'hour', string>;
  solar_term: { current: { name: string }; next: { name: string } };
};

const PHASE = {
  en: {
    new: 'New moon',
    waxing_crescent: 'Waxing crescent',
    first_quarter: 'First quarter',
    waxing_gibbous: 'Waxing gibbous',
    full: 'Full moon',
    waning_gibbous: 'Waning gibbous',
    last_quarter: 'Last quarter',
    waning_crescent: 'Waning crescent',
  },
  'zh-CN': {
    new: '新月',
    waxing_crescent: '蛾眉月',
    first_quarter: '上弦月',
    waxing_gibbous: '盈凸月',
    full: '满月',
    waning_gibbous: '亏凸月',
    last_quarter: '下弦月',
    waning_crescent: '残月',
  },
} as const;
const WORDS = {
  en: {
    ring: /^The eight phases of the moon in a ring/,
    moonList: 'The eight phases, from the new moon',
    terms: /^The 24 solar terms in a ring/,
    termList: 'The 24 solar terms in order, from 立春',
    current: 'current',
    next: 'next',
    sky: 'Calendar and sky',
    charts: 'Derived charts',
  },
  'zh-CN': {
    ring: /^八个月相排成一圈/,
    moonList: '八个月相，自新月起',
    terms: /^二十四节气排成一圈/,
    termList: '二十四节气，自立春起依次',
    current: '当前',
    next: '下一个',
    sky: '历法与天象',
    charts: '推算命盘',
  },
} as const;
type Locale = keyof typeof WORDS;

const save = /Save|Export|Print|另存|导出|打印/;
const TERM_I = /^About Jieqi/;

/** The person page and the reading, both of the 2000-08-16 birth (m6's person) and the reading at 2026-10-31 17:48 KL. */
async function world(diary: Diary) {
  const p = await person(diary, 'Mira Sky');
  const { reading } = await diary.createReading(
    readingBody({ question: 'Which way now?', querent: { type: 'entity', id: p.id } }),
  );
  return { p, readingId: reading.id };
}
const pick = <T>(snaps: Snap[], id: string) =>
  snaps.find((s) => s.provider_id === id)?.payload as T;
async function readingSky(diary: Diary, id: string) {
  const { reading } = await diary.get<{ reading: { context_snapshots: Snap[] } }>(
    `/api/readings/${id}`,
  );
  return {
    moon: pick<Moon>(reading.context_snapshots, 'moon'),
    lunar: pick<Lunar>(reading.context_snapshots, 'lunar'),
  };
}
async function personSky(diary: Diary, id: string) {
  const { derived_charts } = await diary.get<{ derived_charts: Snap[] }>(`/api/entities/${id}`);
  return { moon: pick<Moon>(derived_charts, 'moon'), lunar: pick<Lunar>(derived_charts, 'lunar') };
}

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

/** What the two pictures and their lists must say for these payloads (read from the page, compared with the payload's numbers). */
async function expectSky(sky: Locator, locale: Locale, moon: Moon, lunar: Lunar) {
  const w = WORDS[locale];
  const phase = PHASE[locale === 'en' ? 'en' : 'zh-CN'][moon.phase as keyof (typeof PHASE)['en']];
  const pct = Math.round(moon.illumination * 100);

  // The moon ring: one image saying the payload's phase, percentage and angle; the percentage in its middle; one heavy arc.
  const ring = sky.getByRole('img', { name: w.ring });
  await expect(ring).toBeVisible();
  const label = (await ring.getAttribute('aria-label')) ?? '';
  expect(label).toContain(phase);
  expect(label).toContain(`${pct}%`);
  expect(label).toContain(String(Math.round(moon.phase_angle)));
  await expect(ring.locator('text.pct')).toContainText(`${pct}%`);
  await expect(ring.locator('path.arc')).toHaveCount(8);
  await expect(ring.locator('path.arc.now')).toHaveCount(1);
  // The marker stands at the phase angle (clockwise from the top) on the ring of radius 84.
  const marker = ring.locator('circle.marker');
  const [cx, cy] = [
    Number(await marker.getAttribute('cx')),
    Number(await marker.getAttribute('cy')),
  ];
  const a = (moon.phase_angle * Math.PI) / 180;
  expect(cx).toBeCloseTo(84 * Math.sin(a), 1);
  expect(cy).toBeCloseTo(-84 * Math.cos(a), 1);
  // The twin: eight phases, the current one named.
  const phases = sky.getByRole('list', { name: w.moonList }).getByRole('listitem');
  await expect(phases).toHaveCount(8);
  await expect(phases.filter({ hasText: ` · ${w.current}` })).toHaveText([
    `${phase} · ${w.current}`,
  ]);

  // The 24 solar terms ring: the current and the next term of the payload, in words and on discs.
  const c = lunar.solar_term.current.name;
  const n = lunar.solar_term.next.name;
  const terms = sky.getByRole('img', { name: w.terms });
  await expect(terms).toBeVisible();
  expect(await terms.getAttribute('aria-label')).toContain(c);
  await expect(terms.locator('text.name')).toHaveCount(24);
  await expect(terms.locator('circle.disc.current')).toHaveCount(1);
  await expect(terms.locator('circle.disc.next')).toHaveCount(1);
  await expect(terms.locator('text.name.current')).toHaveText(c);
  await expect(terms.locator('text.name.next')).toHaveText(n);
  await expect(terms.locator('text.now')).toHaveText(c);
  const items = sky.getByRole('list', { name: w.termList }).getByRole('listitem');
  await expect(items).toHaveCount(24);
  await expect(items.filter({ hasText: ` · ${w.current}` })).toContainText([c]);
  await expect(items.filter({ hasText: ` · ${w.next}` })).toContainText([n]);
  // The ganzhi, a line of words beside the ring, are the payload's own.
  const words = await sky.locator('ul.gz li').allTextContents();
  expect(words.map((x) => x.split(' ').pop())).toEqual([
    lunar.ganzhi.year,
    lunar.ganzhi.month,
    lunar.ganzhi.day,
    lunar.ganzhi.hour,
  ]);
  // No Save, export or print: the panel's one button is Recompute.
  await expect(sky.getByRole('button', { name: save })).toHaveCount(0);
  await expect(sky.getByRole('link', { name: save })).toHaveCount(0);
}

/** Every request the page makes to the chart export route from now on (there must be none: these are not chart providers). */
function exportRequests(page: Page) {
  const seen: string[] = [];
  page.on('request', (r) => {
    if (/\/charts\/export|\/charts\/[^/]*\/export/.test(new URL(r.url()).pathname))
      seen.push(r.url());
  });
  return seen;
}

test('the reading page draws both pictures from its snapshots, and nothing is saved, exported or asked of the export route', async ({
  page,
  diary,
}) => {
  const { readingId } = await world(diary);
  const { moon, lunar } = await readingSky(diary, readingId);
  const asked = exportRequests(page);
  await openApp(page, `/readings/${readingId}`);
  const sky = region(page, WORDS.en.sky);
  await expectSky(sky, 'en', moon, lunar);
  // The four dates of the ring are named in the block's own list.
  for (const name of ['Previous new moon', 'Previous full moon', 'Next full moon', 'Next new moon'])
    await expect(sky.locator('dt', { hasText: name })).toHaveCount(1);
  expect(await serious(page)).toEqual([]);
  const shots = shotsDir('sky');
  if (shots) await sky.screenshot({ path: `${shots}/reading-en-light.png` });
  expect(asked).toEqual([]);
});

test('the person page draws both pictures in Derived charts', async ({ page, diary }) => {
  const { p } = await world(diary);
  const { moon, lunar } = await personSky(diary, p.id);
  const asked = exportRequests(page);
  await openApp(page, `/entities/${p.id}`);
  await expectSky(region(page, WORDS.en.charts), 'en', moon, lunar);
  expect(await serious(page)).toEqual([]);
  expect(asked).toEqual([]);
});

test('at 390 px in the dark theme: no sideways scroll, both pictures fit, axe is clean', async ({
  page,
  diary,
}) => {
  const { p, readingId } = await world(diary);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const [path, name] of [
    [`/readings/${readingId}`, WORDS.en.sky],
    [`/entities/${p.id}`, WORDS.en.charts],
  ] as const) {
    await openApp(page, path);
    const sky = region(page, name);
    // Axe first, at the top of the page: scrolled down, the shell's sticky header covers the Recompute button and axe calls that
    // button partly obscured (the shell's, not the pictures').
    expect(await serious(page), path).toEqual([]);
    for (const w of [WORDS.en.ring, WORDS.en.terms]) {
      const fig = sky.getByRole('img', { name: w });
      await fig.scrollIntoViewIfNeeded();
      const box = await fig.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThan(150);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390);
    }
    expect(await fitsWidth(page), path).toBe(true);
    const shots = shotsDir('sky');
    if (shots) await sky.screenshot({ path: `${shots}/${name.split(' ')[0]}-390-dark.png` });
  }
});

test('in 简体中文 the pictures, their lists and the numbers are Chinese and match the payload', async ({
  page,
  diary,
}) => {
  const { readingId } = await world(diary);
  await diary.updateSettings({ ui_locale: 'zh-CN' });
  const { moon, lunar } = await readingSky(diary, readingId);
  await openApp(page, `/readings/${readingId}`);
  const sky = region(page, WORDS['zh-CN'].sky);
  await expectSky(sky, 'zh-CN', moon, lunar);
  // The characters carry their language; the term words are the calculation's own, with no English gloss.
  await expect(
    sky.getByRole('img', { name: WORDS['zh-CN'].terms }).locator('text.name').first(),
  ).toHaveAttribute('lang', 'zh-CN');
  await expect(sky.getByRole('list', { name: WORDS['zh-CN'].termList })).not.toContainText(
    /[A-Za-z]/,
  );
  expect(await serious(page)).toEqual([]);
  const shots = shotsDir('sky');
  if (shots) await sky.screenshot({ path: `${shots}/reading-zh-light.png` });
});

test('keyboard and Beginner mode: nothing in a picture takes focus, and the one (i) is the 节气 term of the built-in 八字 guide', async ({
  page,
  diary,
}) => {
  const { readingId } = await world(diary);
  await diary.updateSettings({ beginner_mode: true });
  await openApp(page, `/readings/${readingId}`);
  const sky = region(page, WORDS.en.sky);
  const i = sky.getByRole('button', { name: TERM_I });
  await expect(i).toHaveCount(1); // the octants have no term in any guide: no (i) on the moon ring
  await expect(i).toHaveAttribute('data-hint', 'bazi-concept:节气');
  // Tab from Recompute: the (i) first; then past the pictures, never inside one.
  await sky.getByRole('button', { name: 'Recompute' }).focus();
  await page.keyboard.press('Tab');
  await expect(i).toBeFocused();
  for (let k = 0; k < 6; k++) {
    await page.keyboard.press('Tab');
    expect(
      await page.evaluate(() => document.activeElement?.closest('svg[role="img"]') ?? null),
    ).toBeNull();
  }
  await i.focus();
  await page.keyboard.press('Enter');
  await expect(i).toHaveAttribute('aria-expanded', 'true');
  const pop = page.locator(`#${await i.getAttribute('aria-controls')}`);
  await expect(pop).toBeVisible();
  await expect(pop).toContainText('Jieqi');
  await expect(pop).toContainText('Explains a term, not a reading of your chart');
  expect(await serious(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(pop).toBeHidden();
  // With the mode off the (i) is gone and the pictures stay.
  await diary.updateSettings({ beginner_mode: false });
  await openApp(page, `/readings/${readingId}`);
  await expect(region(page, WORDS.en.sky).getByRole('button', { name: TERM_I })).toHaveCount(0);
  await expect(region(page, WORDS.en.sky).getByRole('img', { name: WORDS.en.terms })).toBeVisible();
});

test('a snapshot without a moon payload (the operator lists only the calendar) draws the term ring and no moon ring', async ({
  page,
  diary,
}) => {
  const { readingId } = await world(diary);
  // The reading's own stored snapshots are served as they are; the moon is dropped from the response, as if it was never computed.
  await page.route(`**/api/readings/${readingId}`, async (route) => {
    const r = await route.fetch();
    const body = await r.json();
    body.reading.context_snapshots = body.reading.context_snapshots.filter(
      (s: Snap) => s.provider_id !== 'moon',
    );
    await route.fulfill({ response: r, json: body });
  });
  await openApp(page, `/readings/${readingId}`);
  const sky = region(page, WORDS.en.sky);
  await expect(sky.getByRole('img', { name: WORDS.en.terms })).toBeVisible();
  await expect(sky.getByRole('img', { name: WORDS.en.ring })).toHaveCount(0);
  await expect(sky.getByRole('list', { name: WORDS.en.moonList })).toHaveCount(0);
});
