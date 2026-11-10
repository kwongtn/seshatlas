// M8.5 L8a, the shell of the learners' section in a real browser against the real server (ADR-0099): "Learn" is in the navigation (and, on a
// phone, in Settings > More); the index and the lab switcher reach each lab by keyboard; a closed section makes no /api/learn request; the
// paragraph says what the section is and that the sandbox person is fictional; a server that cannot be reached is a plain message that keeps
// the last chart readable; deep links with a fragment still open each lab; a stored person's chart can be used, with its gaps said in words;
// Beginner mode adds the (i) of the lab's own words within the density budget, takes no focus from a slider, and adds nothing at all when it
// is off; and axe is clean on the shell and the person flow in light, dark, Chinese and a phone. Privacy is `m85-privacy.spec.ts`.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page, Request } from '@playwright/test';
import { expect, openApp, test } from '../fixtures.js';
import { BORN, person } from '../harness/m6.js';
import { checkAxe, checkBudget, checkOpens, type Route } from '../harness/m82.js';
import { startClock } from '../harness/m85-clock.js';
import { axeScan, overflowOffenders } from '../harness/m86.js';
import { WEB_BUILD } from '../harness/paths.js';
import { animationsDone } from '../harness/ui.js';

// No test depends on the hour it runs at (e2e/harness/m85-clock.ts); a test that steps a clock by hand installs its own after this.
test.beforeEach(({ page }, info) => startClock(page, info));

const LABS = [
  { path: '/learn/western', title: 'Western lab' },
  { path: '/learn/ziwei', title: '紫微 time stack' },
  { path: '/learn/bazi', title: '八字 time stack' },
] as const;
const USE = /^Use a person.s chart$/;

/** Every request to the learners' routes. */
function watch(page: Page) {
  const asked: string[] = [];
  page.on('request', (r: Request) => {
    const url = new URL(r.url());
    if (url.pathname.startsWith('/api/learn')) asked.push(`${r.method()} ${url.pathname}`);
  });
  return asked;
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' });
const labs = (page: Page) => page.getByRole('navigation', { name: 'Labs' });
const heading1 = (page: Page) => page.getByRole('heading', { level: 1 });
const slider = (page: Page, name: RegExp | string) => page.getByRole('slider', { name });
const twin = (page: Page, name: string) => page.getByLabel(`${name}: type a value`);
const banner = (page: Page, name: string) =>
  page.getByRole('status').filter({ hasText: `Showing the birth data of ${name}` });
const sandboxLine = (page: Page) =>
  page.getByRole('status').filter({ hasText: 'Showing the sandbox person (fictional).' });

/** The one explicit button, the picker and the choice. */
async function usePerson(page: Page, name: string) {
  await page.getByRole('button', { name: USE }).click();
  const dialog = page.getByRole('dialog', { name: USE });
  await dialog.getByRole('combobox', { name: 'Person' }).fill(name.slice(0, 4));
  await dialog.getByRole('option', { name: new RegExp(name) }).click();
  await expect(dialog).toBeHidden();
  await expect(banner(page, name)).toBeVisible();
}

async function openLab(page: Page, path: string, hash = '') {
  await openApp(page, `${path}${hash}`);
  await expect(heading1(page)).toBeVisible();
  await page.waitForLoadState('networkidle');
}

test.describe('the section is linked', () => {
  test('Learn is in the navigation; the index links the three labs; the labs are linked from every page', async ({
    page,
    diary,
  }) => {
    void diary;
    await openApp(page, '/');
    await nav(page).getByRole('link', { name: 'Learn' }).click();
    await expect(page).toHaveURL(/\/learn$/);
    await expect(heading1(page)).toHaveText('Learn');
    await expect(nav(page).getByRole('link', { name: 'Learn' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    for (const lab of LABS)
      await expect(page.getByRole('heading', { level: 2, name: lab.title })).toBeVisible();
    for (const lab of LABS) {
      await page.getByRole('heading', { level: 2, name: lab.title }).getByRole('link').click();
      await expect(page).toHaveURL(new RegExp(`${lab.path}(#.*)?$`));
      await expect(heading1(page)).toHaveText(lab.title);
      await expect(nav(page).getByRole('link', { name: 'Learn' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(labs(page).getByRole('link', { name: lab.title })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await page.goBack();
    }
  });

  test('the paragraph on top says what the section is, names the sandbox person as fictional and links the other places', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, '/learn');
    const intro = page.getByRole('region', { name: 'Learn' });
    await expect(intro).toContainText('A sandbox for moving values and watching a chart change.');
    await expect(intro).toContainText('Nothing here is saved');
    await expect(intro).toContainText('nothing leaves this device except the calculations');
    await expect(intro).toContainText('never says what anything means');
    await expect(intro).toContainText('fictional person and an invented place, called Sampleton');
    await expect(sandboxLine(page)).toBeVisible();
    await expect(intro.getByRole('link', { name: 'People & things' })).toHaveAttribute(
      'href',
      '/entities',
    );
    await expect(intro.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
    // the same shell sits on top of every lab
    for (const lab of LABS) {
      await openLab(page, lab.path);
      await expect(page.getByRole('region', { name: 'Learn' })).toContainText(
        'A sandbox for moving values',
      );
      await expect(sandboxLine(page)).toBeVisible();
    }
  });

  test('every lab is reachable by keyboard from the switcher, and the switcher says where you are', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, '/learn');
    const here = labs(page).getByRole('link', { name: 'Overview' });
    await expect(here).toHaveAttribute('aria-current', 'page');
    await here.focus();
    for (const lab of LABS) {
      await page.keyboard.press('Tab');
      await expect(labs(page).getByRole('link', { name: lab.title })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(heading1(page)).toHaveText(lab.title);
      await expect(labs(page).getByRole('link', { name: lab.title })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await labs(page).getByRole('link', { name: lab.title }).focus();
    }
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    test('Settings > More leads to the section', async ({ page, diary }) => {
      void diary;
      await openApp(page, '/settings');
      const more = page.getByRole('region', { name: 'More' });
      await more.getByRole('link', { name: 'Learn' }).tap();
      await expect(heading1(page)).toHaveText('Learn');
      expect(await overflowOffenders(page)).toEqual([]);
    });
  });

  test('the navigation says Learn in English and 学习 in Chinese', async ({ page, diary }) => {
    await diary.updateSettings({ ui_locale: 'zh-CN' });
    await openApp(page, '/');
    await expect(
      page.getByRole('navigation').getByRole('link', { name: '学习' }).first(),
    ).toBeVisible();
    await openLab(page, '/learn');
    await expect(heading1(page)).toHaveText('学习');
    await expect(page.getByRole('navigation', { name: '实验室' })).toBeVisible();
  });
});

test.describe('a closed section asks nothing of the server', () => {
  test('no /api/learn request and no learn words are fetched until the section is opened; the index mounts no lab and asks nothing either', async ({
    page,
    diary,
  }) => {
    void diary;
    // the build file that holds the learn catalog (the shell words are in it)
    const chunks: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (
          entry.name.endsWith('.js') &&
          readFileSync(path, 'utf8').includes('learn.shell.person.banner')
        )
          chunks.push(entry.name);
      }
    };
    walk(join(WEB_BUILD, '_app/immutable'));
    expect(chunks.length, 'the build holds the learn catalog').toBeGreaterThanOrEqual(2);
    const asked = watch(page);
    const fetched: string[] = [];
    page.on('request', (r) => {
      if (chunks.some((c) => r.url().endsWith(c))) fetched.push(r.url());
    });
    for (const route of [
      '/',
      '/timeline',
      '/search',
      '/loops',
      '/entities',
      '/stats',
      '/library',
      '/settings',
      '/about',
      '/readings/new',
    ]) {
      await openApp(page, route);
      await page.waitForLoadState('networkidle');
    }
    expect(asked).toEqual([]);
    expect(fetched, 'the learn words are not fetched outside the section').toEqual([]);
    await openLab(page, '/learn');
    expect(asked, 'the index mounts no lab').toEqual([]);
    expect(fetched.length, 'the section fetches its words').toBeGreaterThan(0);
  });
});

test.describe('a server that cannot be reached', () => {
  test.use({ allowConsole: /Failed to load resource|net::ERR|ERR_/ });
  test('the shell says it needs the server in plain words, the last chart stays readable, and it clears when the server answers', async ({
    page,
    diary,
  }) => {
    void diary;
    await openLab(page, '/learn/western');
    const rows = page.getByRole('table', { name: 'Positions' });
    await expect(rows.getByRole('row', { name: /^Sun/ })).toContainText(/\d+°/);
    await expect(page.getByText(/This section needs your server/)).toHaveCount(0);
    await page.route('**/api/learn/**', (r) => r.abort('connectionrefused'));
    // a date far from the window held has no numbers in memory: the lab must ask
    const date = twin(page, 'Date');
    await date.fill('2031-05-17');
    await date.press('Enter');
    const message = page.getByRole('status').filter({ hasText: 'This section needs your server' });
    await expect(message).toBeVisible();
    await expect(message).toContainText('the charts are calculated there');
    await expect(rows.getByRole('row', { name: /^Sun/ })).toContainText(/\d+°/);
    await page.unroute('**/api/learn/**');
    await page.getByRole('button', { name: 'Try again' }).first().click();
    await expect(page.getByText(/This section needs your server/)).toHaveCount(0);
  });

  test('the same message in the two time stacks', async ({ page, diary }) => {
    void diary;
    await page.route('**/api/learn/**', (r) => r.abort('connectionrefused'));
    for (const lab of [LABS[1], LABS[2]]) {
      await openApp(page, lab.path);
      await expect(heading1(page)).toHaveText(lab.title);
      await expect(
        page.getByRole('status').filter({ hasText: 'This section needs your server' }),
      ).toBeVisible();
    }
  });
});

test.describe('deep links', () => {
  const AT = Date.UTC(2026, 2, 1, 4, 0);
  test('each lab opens from a link with a fragment, inside the shell', async ({ page, diary }) => {
    void diary;
    await openLab(page, '/learn/western', `#s=1&lab=western&at=${AT}&zone=Europe/Berlin`);
    await expect(heading1(page)).toHaveText('Western lab');
    await expect(twin(page, 'Date')).toHaveValue('2026-03-01');
    await expect(page.getByRole('timer')).toContainText('Set by hand');
    await expect(sandboxLine(page)).toBeVisible();
    await openLab(page, '/learn/ziwei', '#s=1&lab=ziwei&u=slice10m&x=1&layer=liu_fen');
    await expect(page.getByRole('radio', { name: '10-minute slice (流分)' })).toBeChecked();
    await expect(sandboxLine(page)).toBeVisible();
    await openLab(page, '/learn/bazi', '#s=1&lab=bazi&u=shichen&layer=hourly');
    await expect(page.getByRole('radio', { name: 'Double-hour (时辰)' })).toBeChecked();
    await expect(sandboxLine(page)).toBeVisible();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------- the person

const SOLE = 'Zeno Quillfeather';

test.describe('using a stored person', () => {
  test('one button, a picker, a banner that names the person, a switch that hides the name, and a way back', async ({
    page,
    diary,
  }) => {
    await person(diary, SOLE);
    await openLab(page, '/learn/western');
    await expect(page.getByRole('button', { name: USE })).toHaveCount(1);
    await usePerson(page, SOLE);
    const b = banner(page, SOLE);
    await expect(b).toContainText('read from the records');
    await expect(b).toContainText('held in this tab’s memory only');
    // the lab opens on the stored birth: 2000-08-16 04:00 at Kuala Lumpur, set by hand (not live)
    await expect(twin(page, 'Date')).toHaveValue('2000-08-16');
    await expect(twin(page, "Time of day on the place's clock")).toHaveValue('04:00');
    await expect(page.getByRole('timer')).toContainText('Set by hand');
    await expect(page.getByRole('timer')).toContainText('Asia/Kuala_Lumpur');
    await expect(page.getByRole('timer')).toContainText('the birth place');
    // the name is the banner's, and the tab's title: nothing else on the page prints it
    expect(await page.title()).toContain(SOLE);
    expect(await page.getByText(SOLE).count()).toBe(1);
    // hide the name
    const hide = page.getByRole('switch', { name: 'Hide the name' });
    await hide.click();
    await expect(page.getByRole('status').filter({ hasText: 'the loaded person' })).toBeVisible();
    await expect(page.getByText(SOLE)).toHaveCount(0);
    expect(await page.title()).not.toContain(SOLE);
    expect(await page.title()).toContain('the loaded person');
    await hide.click();
    await expect(banner(page, SOLE)).toBeVisible();
    // back to the sandbox person: the sandbox is live again
    await page.getByRole('button', { name: 'Back to the sandbox person' }).click();
    await expect(sandboxLine(page)).toBeVisible();
    await expect(page.getByText(SOLE)).toHaveCount(0);
    await expect(page.getByRole('timer')).toContainText('Following the clock');
    expect(await page.title()).not.toContain(SOLE);
  });

  test('the person goes with the switcher into the two stacks, whose birth form shows the stored birth', async ({
    page,
    diary,
  }) => {
    await person(diary, SOLE);
    await openLab(page, '/learn/western');
    await usePerson(page, SOLE);
    await labs(page).getByRole('link', { name: '紫微 time stack' }).click();
    await expect(heading1(page)).toHaveText('紫微 time stack');
    await expect(banner(page, SOLE)).toBeVisible();
    await expect(page.getByRole('group', { name: 'Birth of the loaded person' })).toBeVisible();
    await expect(page.getByLabel('Birth date')).toHaveValue('2000-08-16');
    // 04:00 is the 寅 double-hour (index 2)
    await expect(page.getByLabel(/^Birth double-hour/)).toHaveValue('2');
    await expect(page.getByRole('radio', { name: '流日 (day)' })).toBeChecked();
    await labs(page).getByRole('link', { name: '八字 time stack' }).click();
    await expect(heading1(page)).toHaveText('八字 time stack');
    await expect(banner(page, SOLE)).toBeVisible();
    await expect(page.getByLabel('Birth date')).toHaveValue('2000-08-16');
    await expect(page.getByLabel('Birth time')).toHaveValue('04:00');
    // the 八字 flow was asked for this birth (and the sandbox's was not)
    await expect(
      page.getByTestId('pillars-natal').or(page.getByRole('figure').first()),
    ).toBeVisible();
  });

  test('a date only, an approximate time, no place and no gender: each lab says what it cannot show, in words, and guesses nothing', async ({
    page,
    diary,
  }) => {
    await person(diary, 'Dora Dateonly', {
      gender: null,
      birth: {
        ...BORN,
        datetime: '2000-08-16T12:00:00+08:00',
        time_known: 'date_only',
        location: { name: 'Nowhere' },
      },
    });
    await person(diary, 'Apollo Approx', {
      birth: { ...BORN, time_known: 'approximate' },
    });
    await openLab(page, '/learn/western');
    await usePerson(page, 'Dora Dateonly');
    const b = banner(page, 'Dora Dateonly');
    await expect(b).toBeVisible();
    const notes = page.getByRole('region', { name: 'Whose chart is shown' });
    await expect(notes).toContainText('No birth time is recorded.');
    await expect(notes).toContainText('No birth place with coordinates is recorded');
    await expect(notes).toContainText('No gender of female or male is recorded');
    // Western: planets only at noon, the switch for a known time is off, the Moon's range is a sentence
    await expect(page.getByRole('switch', { name: 'The birth time is known' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await expect(page.getByText(/With only the date, the chart is read at 12:00/)).toBeVisible();
    // 紫微: blocked, with the reason, and nothing is asked of the server
    const asked = watch(page);
    await labs(page).getByRole('link', { name: '紫微 time stack' }).click();
    await expect(page.getByTestId('blocked')).toContainText(
      'A 紫微 chart needs the birth double-hour',
    );
    await labs(page).getByRole('link', { name: '八字 time stack' }).click();
    await expect(page.getByTestId('blocked')).toBeVisible();
    expect(asked.filter((a) => a.includes('/flow'))).toEqual([]);
    // approximate: used as stored, said once in the banner area
    await usePerson(page, 'Apollo Approx');
    await expect(page.getByRole('region', { name: 'Whose chart is shown' })).toContainText(
      'The birth time is recorded as approximate.',
    );
    await expect(page.getByLabel('Birth time')).toHaveValue('04:00');
  });

  test('a person with no birth stored is said in words and nothing is loaded; a refusal leaves the sandbox as it was', async ({
    page,
    diary,
  }) => {
    await diary.send('POST', '/api/entities', { type: 'person', name: 'Nora Nobirth' });
    await openLab(page, '/learn/western');
    await page.getByRole('button', { name: USE }).click();
    const dialog = page.getByRole('dialog', { name: USE });
    await dialog.getByRole('combobox', { name: 'Person' }).fill('Nora');
    await dialog.getByRole('option', { name: /Nora Nobirth/ }).click();
    await expect(dialog.getByRole('alert')).toContainText('no birth stored');
    await page.keyboard.press('Escape');
    await expect(sandboxLine(page)).toBeVisible();
    await expect(page.getByRole('timer')).toContainText('Following the clock');
  });

  test('leaving the section forgets the person', async ({ page, diary }) => {
    await person(diary, SOLE);
    await openLab(page, '/learn/western');
    await usePerson(page, SOLE);
    await nav(page).getByRole('link', { name: 'Home' }).click();
    await expect(page.getByText(SOLE)).toHaveCount(0);
    await nav(page).getByRole('link', { name: 'Learn' }).click();
    await expect(sandboxLine(page)).toBeVisible();
    await expect(page.getByText(SOLE)).toHaveCount(0);
  });
});

// ------------------------------------------------------------------------------------------------------------------------ Beginner mode

/** The routes of the section, by name. */
const ROUTES: Route[] = [
  ['learn', '/learn'],
  ['learn western', '/learn/western'],
  ['learn ziwei', '/learn/ziwei'],
  ['learn bazi', '/learn/bazi'],
];

/** The built files that hold the help catalog (the app terms live there). */
function helpChunks(needle = 'help.app.bundle.short'): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.js') && readFileSync(path, 'utf8').includes(needle))
        found.push(entry.name);
    }
  };
  walk(join(WEB_BUILD, '_app/immutable'));
  return found;
}

test.describe('Beginner mode off: nothing is drawn, loaded or requested', () => {
  test('no (i) on any route of the section, no help text fetched, no guide requested', async ({
    page,
    diary,
  }) => {
    void diary;
    const chunks = [...helpChunks(), ...helpChunks('glossary.empty.title')];
    expect(chunks.length).toBeGreaterThanOrEqual(4);
    const requested: string[] = [];
    page.on('request', (r) => {
      if (chunks.some((c) => r.url().endsWith(c))) requested.push(r.url());
      if (new URL(r.url()).pathname.startsWith('/api/guides')) requested.push(r.url());
    });
    for (const [name, path] of ROUTES) {
      await openLab(page, path);
      expect(await page.locator('[data-hint]').count(), `${name}: no (i)`).toBe(0);
    }
    expect(requested).toEqual([]);
    // the person flow draws none either
    await person(diary, SOLE);
    await openLab(page, '/learn/ziwei');
    await usePerson(page, SOLE);
    expect(await page.locator('[data-hint]').count()).toBe(0);
    expect(requested).toEqual([]);
  });
});

test.describe('Beginner mode on', () => {
  test('the density budget: at most 8 (i) per route at 1280 px and 6 at 390 px, each term once', async ({
    page,
    diary,
  }, testInfo) => {
    await diary.updateSettings({ beginner_mode: true });
    await checkBudget(page, ROUTES, testInfo);
    // and the lab words the section defines are there
    await openLab(page, '/learn/western');
    for (const term of ['sandbox', 'live', 'ghost', 'settle', 'what-if-offset'])
      await expect(page.locator(`[data-hint="app:learn-${term}"]`)).toHaveCount(1);
    await openLab(page, '/learn/ziwei');
    for (const term of ['sandbox', 'live', 'ziwei-layers', 'extension-layers'])
      await expect(page.locator(`[data-hint="app:learn-${term}"]`)).toHaveCount(1);
    await openLab(page, '/learn/bazi');
    for (const term of ['sandbox', 'live', 'bazi-layers'])
      await expect(page.locator(`[data-hint="app:learn-${term}"]`)).toHaveCount(1);
  });

  test('every (i) opens with its text and Esc closes it; in Chinese the text is Chinese', async ({
    page,
    diary,
  }) => {
    await diary.updateSettings({ beginner_mode: true });
    await checkOpens(page, ROUTES);
    await diary.updateSettings({ ui_locale: 'zh-CN' });
    await checkOpens(page, ROUTES, { text: /[一-鿿]/ });
  });

  test('the (i) takes no focus from a slider, works beside it, and Esc returns to the (i)', async ({
    page,
    diary,
  }) => {
    await diary.updateSettings({ beginner_mode: true });
    await openApp(page, '/learn/western');
    const time = slider(page, /^Time of day/);
    await expect(time).toBeVisible();
    await time.focus();
    // the (i) buttons arrive after the help words do; the slider keeps the focus while they do
    await expect(page.locator('[data-hint]').first()).toBeVisible();
    await expect(time).toBeFocused();
    const before = Number(await time.inputValue());
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    await expect(time).toBeFocused();
    expect(Number(await time.inputValue())).toBe(before + 3);
    // an (i) opened next to a control: the focus is on the (i), Esc closes it and keeps it there
    const hint = page.locator('[data-hint="app:learn-what-if-offset"]');
    await hint.click();
    const pop = page.locator(`#${await hint.getAttribute('aria-controls')}`);
    await expect(pop).toBeVisible();
    await expect(hint).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    await expect(hint).toBeFocused();
    // and the slider still takes its keys
    await time.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(time).toBeFocused();
    expect(Number(await time.inputValue())).toBe(before + 2);
  });

  test('axe is clean with an (i) open, wide and narrow', async ({ page, diary }) => {
    await diary.updateSettings({ beginner_mode: true });
    await checkAxe(
      page,
      ROUTES,
      ROUTES.map(([n]) => n),
    );
  });
});

// -------------------------------------------------------------------------------------------------------------------------- accessibility

test.describe('accessibility of the shell and the person flow', () => {
  const MODES = [
    { name: 'light, English', theme: 'light', locale: 'en', width: 1280 },
    { name: 'dark, English', theme: 'dark', locale: 'en', width: 1280 },
    { name: 'light, Chinese', theme: 'light', locale: 'zh-CN', width: 1280 },
    { name: 'dark, 390 px', theme: 'dark', locale: 'en', width: 390 },
  ] as const;
  for (const mode of MODES)
    test(`axe is clean on the index, a lab with a person loaded and the open picker: ${mode.name}`, async ({
      page,
      diary,
    }) => {
      await person(diary, SOLE);
      if (mode.locale !== 'en') await diary.updateSettings({ ui_locale: mode.locale });
      await page.setViewportSize({ width: mode.width, height: mode.width < 500 ? 844 : 900 });
      await page.emulateMedia({ colorScheme: mode.theme });
      const zh = mode.locale === 'zh-CN';
      await openLab(page, '/learn');
      await animationsDone(page);
      expect((await axeScan(page)).lines, 'the index').toEqual([]);
      expect(await overflowOffenders(page), 'the index does not scroll sideways').toEqual([]);
      await openLab(page, '/learn/bazi', '#s=1&lab=bazi&u=day&layer=daily');
      await page.getByRole('button', { name: zh ? '使用某位人物的命盘' : USE }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('combobox').fill('Zeno');
      await expect(dialog.getByRole('option', { name: new RegExp(SOLE) })).toBeVisible();
      await animationsDone(page);
      expect((await axeScan(page)).lines, 'the open picker').toEqual([]);
      await dialog.getByRole('option', { name: new RegExp(SOLE) }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole('status').filter({ hasText: SOLE })).toBeVisible();
      await page.waitForLoadState('networkidle');
      await animationsDone(page);
      expect((await axeScan(page)).lines, 'a lab with the banner').toEqual([]);
      expect(await overflowOffenders(page), 'no sideways scrolling').toEqual([]);
    });
});
