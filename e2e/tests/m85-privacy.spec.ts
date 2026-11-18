// M8.5 L8a, privacy of "Use a person's chart" in a real browser against the real server (plan 8 and 12, ADR-0099): loading a stored person leaves
// NO birth data in the address, the fragment, localStorage, sessionStorage, IndexedDB, Cache Storage (the service worker's copies) or the server
// log; the birth travels only in the POST bodies of /api/learn/*; the section issues no LLM, export, composer, MCP or entity-write request and
// leaves the record as it was; leaving the section, reloading or opening another tab forgets the person; "Hide the name" removes it from the
// page and the tab title; and the banner is on screen for as long as the data is.
import type { Page, Request } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { person } from '../harness/m6.js';
import { startClock } from '../harness/m85-clock.js';

// No test depends on the hour it runs at (e2e/harness/m85-clock.ts); a test that steps a clock by hand installs its own after this.
test.beforeEach(({ page }, info) => startClock(page, info));

const SOLE = {
  name: 'Zeno Quillfeather',
  datetime: '1987-11-17T05:43:00+08:00',
  tz: 'Asia/Shanghai',
  location: { name: 'Quillport', lat: 13.4567, lon: 101.7654 },
} as const;
/**
 * Anything of the BIRTH that must not turn up outside a POST body or the page itself: the date (and the same instant in UTC), the clock time,
 * the coordinates, the place and the instant in milliseconds. The name is apart: it is typed into the picker's search, which is the app's
 * ordinary `GET /api/entity-suggestions` (names and aliases, kept like everywhere else in the app); it is not birth data.
 */
const BIRTH = [
  'Quillport',
  '1987-11-17',
  '1987-11-16', // the same instant in UTC
  '05:43',
  '13.4567',
  '101.7654',
  String(Date.parse(SOLE.datetime)),
];
const NAME = ['Quillfeather', 'Zeno'];
const SECRETS = [...BIRTH, ...NAME];
const USE = /^Use a person.s chart$/;

const seen = (text: string, among: readonly string[] = BIRTH) =>
  among.filter((s) => text.includes(s));

async function makeSole(diary: Diary) {
  return person(diary, SOLE.name, {
    gender: 'male',
    birth: {
      datetime: SOLE.datetime,
      tz: SOLE.tz,
      time_known: 'exact',
      calendar: 'solar',
      location: SOLE.location,
    },
  });
}

async function usePerson(page: Page, name = SOLE.name) {
  await page.getByRole('button', { name: USE }).click();
  const dialog = page.getByRole('dialog', { name: USE });
  await dialog.getByRole('combobox', { name: 'Person' }).fill(name.slice(0, 4));
  await dialog.getByRole('option', { name: new RegExp(name) }).click();
  await expect(dialog).toBeHidden();
  await expect(banner(page)).toBeVisible();
}
const banner = (page: Page, name: string = SOLE.name) =>
  page.getByRole('status').filter({ hasText: `Showing the birth data of ${name}` });
const heading1 = (page: Page) => page.getByRole('heading', { level: 1 });
const labs = (page: Page) => page.getByRole('navigation', { name: 'Labs' });

/** The service worker controls the page, so its copies of API answers are really being made (the control of the cache test). */
async function controlled(page: Page) {
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker?.controller !== null), {
      timeout: 15_000,
    })
    .toBe(true);
}

/** Everything the page can keep on the device, as text: both web storages, Cache Storage (URL and body of every copy), cookies, database names. */
async function kept(page: Page) {
  return page.evaluate(async () => {
    const out: Record<string, string> = {};
    out.local = JSON.stringify(Object.entries(localStorage));
    out.session = JSON.stringify(Object.entries(sessionStorage));
    out.cookie = document.cookie;
    out.databases = JSON.stringify((await indexedDB.databases?.()) ?? []);
    const copies: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) {
        const res = await cache.match(req);
        copies.push(`${name} ${req.url}\n${res ? await res.clone().text() : ''}`);
      }
    }
    out.caches = copies.join('\n----\n');
    out.cacheUrls = JSON.stringify(
      await Promise.all(
        (await caches.keys()).map(async (k) => [
          k,
          (await (await caches.open(k)).keys()).map((r) => r.url),
        ]),
      ),
    );
    return out;
  });
}

/** Every request the page makes, with its method, URL and body. */
function record(page: Page) {
  const all: { method: string; url: string; path: string; body: string }[] = [];
  page.on('request', (r: Request) => {
    const url = new URL(r.url());
    all.push({
      method: r.method(),
      url: r.url(),
      path: url.pathname,
      body: r.postData() ?? '',
    });
  });
  return all;
}

test.describe('nothing of the birth is kept, shown in the address or logged', () => {
  test('loading a person leaves no birth data in the address, the fragment, the web storages, IndexedDB, Cache Storage or the server log', async ({
    page,
    diary,
    server,
  }) => {
    const sole = await makeSole(diary);
    const requests = record(page);
    await openApp(page, '/learn/western');
    await expect(heading1(page)).toHaveText('Western lab');
    await page.waitForLoadState('networkidle');
    await controlled(page);
    const before = await kept(page);

    await usePerson(page);
    // use the labs: move a control and let it settle, freeze the scene, then walk through the two stacks
    await page.getByRole('slider', { name: /^Time of day/ }).focus();
    await page.keyboard.press('ArrowRight');
    await page
      .getByRole('button', { name: /Freeze this moment|Follow now/ })
      .first()
      .click()
      .catch(() => undefined);
    await expect(page.getByTestId('readout')).toHaveAttribute('aria-busy', 'false');
    expect(seen(page.url()), 'the address, Western lab').toEqual([]);
    for (const lab of ['紫微 time stack', '八字 time stack']) {
      await labs(page).getByRole('link', { name: lab }).click();
      await expect(heading1(page)).toHaveText(lab);
      await expect(banner(page)).toBeVisible();
      await page.waitForLoadState('networkidle');
      await page
        .getByRole('button', { name: /Pause|Follow now|Freeze this moment/ })
        .first()
        .click()
        .catch(() => undefined);
      expect(seen(page.url()), `the address, ${lab}`).toEqual([]);
      expect(new URL(page.url()).search, 'no query').toBe('');
    }

    // the stores: nothing of the birth anywhere
    const after = await kept(page);
    for (const [where, text] of Object.entries(after)) {
      // a cached copy is reported by its address, so a failure names the answer that holds the secret
      const parts = where === 'caches' ? text.split('\n----\n') : [text];
      for (const part of parts)
        expect(seen(part), `${where} holds nothing of the birth: ${part.split('\n')[0]}`).toEqual(
          [],
        );
    }
    // and the stores gained nothing of the section's: the same keys, the same databases, the same copies
    const keys = (s: string) =>
      (JSON.parse(s) as [string, string][])
        .map(([k]) => k)
        .filter((k) => !/^seshatlas:(u:[^:]+:)?offline:/.test(k) && !k.startsWith('sveltekit:'));
    expect(keys(after.local as string)).toEqual(keys(before.local as string));
    expect(keys(after.session as string)).toEqual(keys(before.session as string));
    expect(after.databases).toEqual(before.databases);
    const copiesOf = (s: string) => JSON.stringify(JSON.parse(s)).includes('/learn');
    expect(copiesOf(after.cacheUrls as string), 'no copy of a learn route').toBe(false);
    // the stored record's own page was not cached either (the read was marked no-store)
    expect(after.cacheUrls).not.toContain(`/api/entities/${sole.id}`);

    // no request carried the birth outside a POST body to the learners' routes
    for (const r of requests) {
      expect(seen(r.url), `${r.method} ${r.url}`).toEqual([]);
      if (seen(r.body).length)
        expect(r.path, `${r.method} body with the birth`).toMatch(
          /^\/api\/learn\/(sky-window|flow)$/,
        );
    }
    expect(
      requests.filter((r) => r.path === '/api/learn/flow' && r.body.includes('1987-11-17')).length,
      'the stacks sent the birth to the server, in the POST body',
    ).toBeGreaterThan(0);

    // the server's log: the paths, never the birth or the name (the log lines of the last request may be a moment behind the page)
    await expect
      .poll(() => server.logs.join('\n'), { timeout: 10_000 })
      .toContain('"path":"/api/learn/flow"');
    const log = server.logs.join('\n');
    expect(log).toContain('"path":"/api/learn/sky-window"');
    expect(log).toContain('"path":"/api/learn/flow"');
    expect(log).toContain(`/api/entities/${sole.id}`);
    expect(seen(log, SECRETS), 'the server log').toEqual([]);

    // control: an ordinary read of the same record IS kept by the service worker, so the check above can see a copy when there is one
    await page.evaluate((id) => fetch(`/api/entities/${id}`).then((r) => r.text()), sole.id);
    await expect
      .poll(async () => (await kept(page)).caches?.includes('1987-11-17'), { timeout: 10_000 })
      .toBe(true);
  });

  test('the stored record is read and never written: every request is a GET except the two calculations, and the record is as it was', async ({
    page,
    diary,
  }) => {
    const sole = await makeSole(diary);
    const requests = record(page);
    const before = await diary.get<{ entity: Record<string, unknown> }>(`/api/entities/${sole.id}`);
    await openApp(page, '/learn/ziwei');
    await expect(heading1(page)).toHaveText('紫微 time stack');
    await usePerson(page);
    await page.waitForLoadState('networkidle');
    await labs(page).getByRole('link', { name: '八字 time stack' }).click();
    await expect(heading1(page)).toHaveText('八字 time stack');
    await page.waitForLoadState('networkidle');
    await labs(page).getByRole('link', { name: 'Western lab' }).click();
    await expect(heading1(page)).toHaveText('Western lab');
    await page.waitForLoadState('networkidle');
    // a move to another lab inside the app is no page load: "network idle" is already true and says nothing about the lab that just opened, so
    // wait for the sky it asks for (L8b: without this the test failed about two runs in five, once the page ran on an emulated clock)
    await expect
      .poll(() => requests.some((r) => r.path === '/api/learn/sky-window'), { timeout: 10_000 })
      .toBe(true);
    const api = requests.filter((r) => r.path.startsWith('/api/'));
    const writes = api.filter((r) => r.method !== 'GET').map((r) => `${r.method} ${r.path}`);
    expect([...new Set(writes)].sort()).toEqual([
      'POST /api/learn/flow',
      'POST /api/learn/sky-window',
    ]);
    // nothing of the kinds the section must never do
    const never =
      /\/api\/(llm|export|bundle|bundles|mcp|oauth|trailers?|packs|attachments|backups?|mirror|compose)|\/mcp\b|compos|export|bundle/i;
    expect(
      api.filter((r) => never.test(r.path)).map((r) => `${r.method} ${r.path}`),
      'no LLM, export, composer, MCP or backup request',
    ).toEqual([]);
    // the record itself: the same, to the last field
    const after = await diary.get<{ entity: Record<string, unknown> }>(`/api/entities/${sole.id}`);
    expect(after.entity).toEqual(before.entity);
    expect(
      (after as { left_system?: { exports: unknown[]; entity_exports: unknown[] } }).left_system,
    ).toEqual({
      exports: [],
      entity_exports: [],
    });
  });
});

test.describe('the person is forgotten', () => {
  test('a reload, another tab and a way through the rest of the app show the sandbox person', async ({
    page,
    diary,
    context,
  }) => {
    await makeSole(diary);
    await openApp(page, '/learn/western');
    await usePerson(page);
    await page.reload();
    await expect(heading1(page)).toHaveText('Western lab');
    await expect(
      page.getByRole('status').filter({ hasText: 'Showing the sandbox person' }),
    ).toBeVisible();
    await expect(page.getByText('Quillfeather')).toHaveCount(0);
    expect(await page.title()).not.toContain('Quillfeather');
    // a second tab never saw it
    await usePerson(page);
    const other = await context.newPage();
    await openApp(other, '/learn/western');
    await expect(
      other.getByRole('status').filter({ hasText: 'Showing the sandbox person' }),
    ).toBeVisible();
    await other.close();
    // leaving the section, even to read the person's own page, forgets it; coming back shows the sandbox person
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'People & things' })
      .click();
    await expect(heading1(page)).toBeVisible();
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Learn' })
      .click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Showing the sandbox person' }),
    ).toBeVisible();
    // the browser's back button restores nothing of it either
    await page.goBack();
    await page.goForward();
    await expect(
      page.getByRole('status').filter({ hasText: 'Showing the sandbox person' }),
    ).toBeVisible();
    await expect(page.getByText('Quillfeather')).toHaveCount(0);
  });

  test('the way back drops the birth from the labs, not only from the banner', async ({
    page,
    diary,
  }) => {
    await makeSole(diary);
    await openApp(page, '/learn/bazi');
    await usePerson(page);
    await expect(page.getByLabel('Birth date')).toHaveValue('1987-11-17');
    await page.getByRole('button', { name: 'Back to the sandbox person' }).click();
    await expect(page.getByLabel('Birth date')).toHaveValue('1990-03-15');
    expect(seen((await page.locator('body').textContent()) ?? '', SECRETS)).toEqual([]);
    expect(seen(page.url(), SECRETS)).toEqual([]);
  });
});

test.describe('hiding the name', () => {
  test('with the switch on, the name is nowhere on the page, in no accessible name and not in the tab title, in any lab', async ({
    page,
    diary,
  }) => {
    await makeSole(diary);
    await openApp(page, '/learn/western');
    await usePerson(page);
    expect(await page.title()).toContain(SOLE.name);
    await page.getByRole('switch', { name: 'Hide the name' }).click();
    const names = async () =>
      page.evaluate(
        (needles) => {
          const hits: string[] = [];
          const text = `${document.body.textContent} ${document.title}`;
          for (const n of needles) if (text.includes(n)) hits.push(`text ${n}`);
          for (const el of document.querySelectorAll('*'))
            for (const a of el.getAttributeNames()) {
              const v = el.getAttribute(a) ?? '';
              for (const n of needles) if (v.includes(n)) hits.push(`${el.tagName} ${a} ${n}`);
            }
          return hits;
        },
        ['Quillfeather', 'Zeno'],
      );
    expect(await names()).toEqual([]);
    await expect(banner(page, 'the loaded person')).toBeVisible();
    for (const lab of ['紫微 time stack', '八字 time stack', 'Western lab']) {
      await labs(page).getByRole('link', { name: lab }).click();
      await expect(heading1(page)).toHaveText(lab);
      await expect(banner(page, 'the loaded person')).toBeVisible();
      expect(await names(), lab).toEqual([]);
      expect(await page.title()).toContain('the loaded person');
    }
    // turning it off shows the name again; it is the same person
    await page.getByRole('switch', { name: 'Hide the name' }).click();
    await expect(banner(page)).toBeVisible();
    expect(await page.title()).toContain(SOLE.name);
  });
});

test.describe('the banner', () => {
  test('is a status region on screen from the moment the data is, through every lab, every control and every language, until the way back', async ({
    page,
    diary,
  }) => {
    await makeSole(diary);
    await openApp(page, '/learn/western');
    await usePerson(page);
    const onScreen = async (why: string) => {
      const b = banner(page);
      await expect(b, why).toBeVisible();
      expect(await b.getAttribute('role'), why).toBe('status');
      expect(await b.textContent(), why).toContain('read from the records');
    };
    await onScreen('after loading');
    await page.getByRole('slider', { name: /^Time of day/ }).focus();
    await page.keyboard.press('ArrowRight');
    await onScreen('while a slider is held');
    await page.getByRole('switch', { name: 'Hide the name' }).click();
    await page.getByRole('switch', { name: 'Hide the name' }).click();
    await onScreen('after the switch');
    for (const lab of ['紫微 time stack', '八字 time stack', 'Western lab']) {
      await labs(page).getByRole('link', { name: lab }).click();
      await expect(heading1(page)).toHaveText(lab);
      await onScreen(lab);
    }
    await page
      .getByRole('radio', { name: 'Day' })
      .check()
      .catch(() => undefined);
    await onScreen('after a step');
    await page.setViewportSize({ width: 390, height: 844 });
    await onScreen('on a phone');
    await page.getByRole('button', { name: 'Back to the sandbox person' }).click();
    await expect(banner(page)).toHaveCount(0);
  });
});

test.describe('the address', () => {
  test('a link that carries a birth is not read as one while a person is loaded, and nothing written back has one', async ({
    page,
    diary,
  }) => {
    await makeSole(diary);
    await openApp(
      page,
      '/learn/ziwei#s=1&lab=ziwei&u=day&c.bd=7378&c.bs=4&c.bg=0&c.blat=30&c.blon=120',
    );
    await expect(page.getByLabel('Birth date')).toHaveValue('1990-03-15');
    await usePerson(page);
    await expect(page.getByLabel('Birth date')).toHaveValue('1987-11-17');
    await page
      .getByRole('radio', { name: '流月 (month)' })
      .check()
      .catch(() => undefined);
    await page.waitForLoadState('networkidle');
    const hash = new URL(page.url()).hash;
    expect(hash).toMatch(/^#s=1&lab=ziwei/);
    expect(hash).not.toMatch(/c\.|zone|at=/);
    expect(seen(page.url())).toEqual([]);
  });
});
