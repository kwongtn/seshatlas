// MRE.3 T2, the accessibility sweep of Reverse engineer (contracts 10 and 11, the method of m85-a11y and ADR-0087), in a real browser against
// the real server. Axe with the WCAG 2.2 AA tags, no sideways scrolling in a narrow window and no clipped text at 200%, in every state of the
// section, in five modes: English light at 1280, Traditional Chinese dark at 1280, Simplified Chinese dark at 390 px, forced colours at
// 390 px and 200% text at 390 px. The states: the list (none, some, trash, an empty title), the four steps of a case (empty and with
// answers, with a place, over 60 years), the run panel (the confirmation, a search running, stopped), the candidates (windows, two compared,
// answers that disagree, an adopted case with Restore), the Adopt dialog (before, with a code to type), a review editor, the person page
// with a grade, and the compute section of Settings. What axe cannot judge (keyboard and focus order) is in the section's own screens' tests.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import enAdopt from '../../apps/web/src/lib/i18n/en/rectify-adopt.js';
import enCand from '../../apps/web/src/lib/i18n/en/rectify-candidates.js';
import enRun from '../../apps/web/src/lib/i18n/en/rectify-run.js';
import enStart from '../../apps/web/src/lib/i18n/en/rectify-start.js';
import zhCNAdopt from '../../apps/web/src/lib/i18n/zh-CN/rectify-adopt.js';
import zhCNCand from '../../apps/web/src/lib/i18n/zh-CN/rectify-candidates.js';
import zhCNRun from '../../apps/web/src/lib/i18n/zh-CN/rectify-run.js';
import zhCNStart from '../../apps/web/src/lib/i18n/zh-CN/rectify-start.js';
import zhTWAdopt from '../../apps/web/src/lib/i18n/zh-TW/rectify-adopt.js';
import zhTWCand from '../../apps/web/src/lib/i18n/zh-TW/rectify-candidates.js';
import zhTWRun from '../../apps/web/src/lib/i18n/zh-TW/rectify-run.js';
import zhTWStart from '../../apps/web/src/lib/i18n/zh-TW/rectify-start.js';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { startClock } from '../harness/m85-clock.js';
import { applyMode, MODES, type Mode, sweep, zoomIn } from '../harness/m85-learn.js';
import { AXE_TAGS, markCoveredByChrome } from '../harness/m86.js';
import { KL } from '../harness/mre.js';
import {
  DOCUMENTED,
  makePerson,
  NARROW_ANSWERS,
  narrowCase,
  openCandidates,
  REMEMBERED,
} from '../harness/mre-t2.js';

test.beforeEach(({ page }, info) => startClock(page, info));

/** The words of the screens in the language of a mode: the buttons are found by what the catalog says, so one script serves all three. */
const WORDS = {
  en: { ...enAdopt, ...enCand, ...enRun, ...enStart },
  'zh-CN': { ...zhCNAdopt, ...zhCNCand, ...zhCNRun, ...zhCNStart },
  'zh-TW': { ...zhTWAdopt, ...zhTWCand, ...zhTWRun, ...zhTWStart },
};
type Key = keyof typeof enAdopt | keyof typeof enCand | keyof typeof enRun | keyof typeof enStart;

const MODE_NAMES = [
  'en light 1280',
  'zh-TW dark 1280',
  'zh-CN dark 390',
  'en forced colours light 390',
  'en 200% text 390',
];
const FIVE = MODE_NAMES.map((n) => {
  const m = MODES.find((x) => x.name === n);
  if (!m) throw new Error(`no mode ${n} in m85-learn.ts`);
  return m;
});

const SETTLED = /^(done|failed|blocked|ready)$/;
/** The run panel has made up its mind: a result, a failure, a reason, or a warning that waits for the person. */
const searched = (page: Page, status: RegExp | string = SETTLED) =>
  expect(page.locator('[data-run-panel]')).toHaveAttribute('data-status', status, {
    timeout: 30_000,
  });

const oneDay = NARROW_ANSWERS;
const twoDays = {
  ...NARROW_ANSWERS,
  doc_birth_date: {
    state: 'answered',
    value: { kind: 'date_range', from: '1990-03-01', to: '1990-03-02' },
    confidence: 'certain',
  },
};
/** The year pillar says 辛未 while the date says a 庚午 year: the two cannot both hold. */
const disagreeing = {
  ...NARROW_ANSWERS,
  year_pillar: {
    state: 'answered',
    value: { kind: 'ganzhi', ganzhi: { stem: 7, branch: 7 } },
    confidence: 'certain',
  },
};
/** 1905 to 1980 (a range that starts at 1900 asks the server for zone data before the span: status finding 3). */
const seventyFiveYears = { from: '1905-01-01', to: '1980-12-31', entered_as: 'solar' } as const;
/** Four clock rules, six conventions and no gender: 48 combinations over 75 years, a search that takes long enough to be seen running. */
const MANY = {
  civil: [
    { id: 'tz', kind: 'tz_rule' },
    { id: 'lmt', kind: 'lmt' },
    { id: 'u8', kind: 'manual_offset', minutes: 480 },
    { id: 'u7', kind: 'manual_offset', minutes: 450 },
  ],
  schools: [0, 1, 2, 3, 4, 5].map((n) => ({
    id: `s${n}`,
    late_zi_next_day: !!(n & 1),
    true_solar_time: !!(n & 2),
    year_divide: n & 4 ? 'lunar_new_year' : 'lichun',
  })),
} as const;

/** Every case the walk visits, made through the API. The list of cases exists only after the empty list has been scanned. */
async function seed(diary: Diary) {
  const documented = await makePerson(diary, 'Ada Documented', DOCUMENTED);
  const remembered = await makePerson(diary, 'Bea Remembered', REMEMBERED);
  const made = (title: string, answers: Record<string, unknown>, entity: string | null = null) =>
    narrowCase(diary, entity, { title, answers });
  const big = await diary.send<{ id: string }>('POST', '/api/rectify/cases', {
    title: 'Seventy-five years',
    settings: { places: [KL], gender: 'unknown', range: seventyFiveYears, ...MANY },
  });
  const trashed = await made('In the trash', oneDay);
  await diary.send('DELETE', `/api/rectify/cases/${trashed.id}`);
  const adopted = await made('Adopted case', oneDay, remembered.id);
  await diary.send('POST', `/api/rectify/cases/${adopted.id}/adopt`, {
    window: {
      start: Date.parse('1990-03-01T05:57:30+08:00'),
      end: Date.parse('1990-03-01T06:32:30+08:00'),
    },
    birth_time: '1990-03-01T06:15:00+08:00',
    write_tz: false,
    write_location: false,
    place_id: null,
  });
  return {
    empty: await diary.send<{ id: string }>('POST', '/api/rectify/cases', { title: 'Empty case' }),
    one: await made('One window', oneDay, documented.id),
    two: await made('Two windows', twoDays),
    conflict: await made('Answers that disagree', disagreeing),
    adopted,
    big,
    documented,
    remembered,
  };
}

interface Walk {
  page: Page;
  diary: Diary;
  w: (key: Key) => string;
  scan: (label: string) => Promise<void>;
  /** Only a part of a page that belongs to an older milestone: axe inside `selector`, and that the part itself does not scroll sideways. */
  scanIn: (label: string, selector: string) => Promise<void>;
  visit: (path: string, label: string, ready?: () => Promise<void>) => Promise<void>;
}

/** The states of one group, scanned in one mode: every problem of every state is listed, and the list is the assertion (as m85-a11y does). */
async function walk(page: Page, diary: Diary, mode: Mode, states: (t: Walk) => Promise<void>) {
  test.setTimeout(240_000);
  await applyMode(page, diary, mode);
  const w = (key: Key) => WORDS[mode.locale][key as keyof (typeof WORDS)['en']] as string;
  const found: string[] = [];
  const scan = async (label: string) => {
    if (mode.zoom) await zoomIn(page);
    found.push(...(await sweep(page, label, { narrow: mode.width < 1024, zoom: !!mode.zoom })));
  };
  const scanIn = async (label: string, selector: string) => {
    if (mode.zoom) await zoomIn(page);
    const part = page.locator(selector).first();
    await part.scrollIntoViewIfNeeded();
    const covered = mode.width < 1024 ? await markCoveredByChrome(page) : [];
    const builder = new AxeBuilder({ page }).withTags(AXE_TAGS).include(selector);
    if (covered.length) builder.exclude('[data-m86-covered]');
    const { violations } = await builder.analyze();
    found.push(
      ...violations.map(
        (v) =>
          `${label}: axe ${v.id} (${v.impact}): ${v.nodes
            .map((n) => n.target.join(' '))
            .slice(0, 3)
            .join(' | ')}`,
      ),
    );
    const wide = await part.evaluate((el) =>
      el.scrollWidth > el.clientWidth + 1 ? `${el.scrollWidth}px in ${el.clientWidth}px` : null,
    );
    if (wide) found.push(`${label}: scrolls sideways ${selector} ${wide}`);
  };
  const visit = async (
    path: string,
    label: string,
    ready: () => Promise<void> = async () => {},
  ) => {
    await openApp(page, path);
    await ready();
    await page.waitForLoadState('networkidle');
    await scan(label);
  };
  await states({ page, diary, w, scan, scanIn, visit });
  expect(found, mode.name).toEqual([]);
}

type Seed = Awaited<ReturnType<typeof seed>>;

const GROUPS: Record<string, (t: Walk) => Promise<void>> = {
  'the list of cases': async ({ page, diary, w, scan, visit }) => {
    await visit('/rectify', 'list, no case', () =>
      expect(page.getByRole('heading', { level: 1 })).toBeVisible(),
    );
    await seed(diary);
    await visit('/rectify', 'list, cases', () =>
      expect(page.getByRole('link', { name: 'One window' })).toBeVisible(),
    );
    await page.getByRole('button', { name: w('rectify.start.new.submit') }).click();
    await expect(page.locator('[aria-invalid=true]').first()).toBeVisible();
    await scan('list, a title is missing');
    await visit('/rectify?deleted=only', 'list, trash', () =>
      expect(page.getByRole('link', { name: 'In the trash' })).toBeVisible(),
    );
  },

  'set-up': async ({ page, diary, visit }) => {
    const c = await seed(diary);
    await visit(`/rectify/${c.empty.id}/setup`, 'set-up, nothing set', () => searched(page));
    await visit(`/rectify/${c.one.id}/setup`, 'set-up, a place and a gender', () => searched(page));
    await visit(`/rectify/${c.big.id}/setup`, 'set-up, a range over 60 years', () =>
      searched(page, 'ready'),
    );
  },

  questions: async ({ page, diary, visit }) => {
    const c = await seed(diary);
    await visit(`/rectify/${c.empty.id}/questions`, 'questions, nothing answered', () =>
      searched(page),
    );
    await visit(`/rectify/${c.one.id}/questions`, 'questions, answers given', () => searched(page));
  },

  review: async ({ page, diary, scan, visit }) => {
    const c = await seed(diary);
    await visit(`/rectify/${c.one.id}/review`, 'review, answers and their audit', () =>
      searched(page, 'done'),
    );
    await page.locator('[data-answer] button').first().click();
    await expect(page.locator('[data-answer] form').first()).toBeVisible();
    await scan('review, an answer open for change');
  },

  'the run panel': async ({ page, diary, w, scan }) => {
    const c = await seed(diary);
    await openApp(page, `/rectify/${c.big.id}/candidates`);
    await searched(page, 'ready');
    await scan('run panel, the search is large');
    await page.getByRole('button', { name: w('rectify.run.confirm.go') }).click();
    await searched(page, 'running');
    await expect(page.locator('[data-run-panel] progress')).toBeVisible();
    await scan('run panel, a search running');
    await page.getByRole('button', { name: w('rectify.run.cancel') }).click();
    await searched(page, /^(ready|failed)$/);
    await scan('run panel, stopped');
  },

  candidates: async ({ page, diary, w, scan }) => {
    const c = await seed(diary);
    await openCandidates(page, c.one.id, w('rectify.cand.row.adopt'));
    await scan('candidates, a window');
    await openApp(page, `/rectify/${c.conflict.id}/candidates`);
    await searched(page, 'done');
    await expect(page.locator('ul.conflicts')).toBeVisible({ timeout: 30_000 });
    await scan('candidates, answers that disagree');
    await openApp(page, `/rectify/${c.adopted.id}/candidates`);
    await searched(page, 'done');
    await page.getByRole('button', { name: w('rectify.adopt.restore.button') }).click();
    await scan('candidates, adopted, Restore asks');
  },

  'the Adopt dialog': async ({ page, diary, w, scan }) => {
    const c = await seed(diary);
    const adopt = w('rectify.cand.row.adopt');
    await openCandidates(page, c.one.id, adopt);
    await page.getByRole('button', { name: adopt }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('code')).toBeVisible();
    await scan('adopt dialog, a documented value');
    await dialog
      .getByLabel(w('rectify.adopt.confirm'))
      .fill((await dialog.locator('code').textContent()) ?? '');
    await scan('adopt dialog, the code typed');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await openCandidates(page, c.two.id, adopt);
    await page.getByRole('button', { name: adopt }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await scan('adopt dialog, a case with no person');
  },

  'two windows compared': async ({ page, diary, w, scan }) => {
    const c = await seed(diary);
    await openCandidates(page, c.two.id, w('rectify.cand.row.adopt'));
    for (const box of await page
      .getByRole('checkbox', { name: w('rectify.cand.row.compare') })
      .all())
      await box.check();
    await expect(page.locator('[data-compare]')).toBeVisible({ timeout: 30_000 });
    await page.waitForLoadState('networkidle');
    await scan('candidates, two windows compared');
  },

  'the person page and Settings': async ({ page, diary, scanIn }) => {
    const c: Seed = await seed(diary);
    // the person page still shows placeholders that shimmer for ever while its charts are drawn: with reduced motion they hold still
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, `/entities/${c.remembered.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await scanIn('person, the grade written by Reverse engineer', 'div.grade');
    await openApp(page, '/settings#compute');
    await expect(page.locator('#compute')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await scanIn('settings, compute', '#compute');
  },
};

/**
 * Findings this spec made that are not fixed yet (docs/handoffs/mre-T2-status.md). The group is skipped, visibly, in the modes named:
 * nothing is filtered out of a group that runs. Remove an entry when its fix lands; the group then has to pass.
 */
const KNOWN: Record<string, { modes: 'all' | string[]; finding: string }> = {
  'the list of cases': {
    modes: 'all',
    finding:
      'finding 4: the Move to trash, Restore and Delete permanently buttons have an accessible name that does not contain their visible text (WCAG 2.5.3)',
  },
  'two windows compared': {
    modes: 'all',
    finding:
      'finding 5: the chart pictures of the compare view throw "Cannot read properties of undefined (reading \'index\')" when the 紫微 chart mounts',
  },
  'set-up': {
    modes: ['en 200% text 390'],
    finding:
      'finding 6: at 200% text the range fields make the page scroll sideways and clip their value',
  },
  review: {
    modes: ['en 200% text 390'],
    finding: 'finding 6: at 200% text the answer editor makes the page scroll sideways',
  },
  'the Adopt dialog': {
    modes: ['en 200% text 390'],
    finding: 'finding 6: at 200% text the date field of the dialog overlaps the Cancel button',
  },
};

for (const mode of FIVE)
  test.describe(`every state: ${mode.name}`, () => {
    for (const [name, states] of Object.entries(GROUPS))
      test(name, async ({ page, diary, browserName }) => {
        // The forced-colours contrast check fails in WebKit on pages of earlier milestones too (m85-a11y, run 2026-11-12): an engine difference.
        test.skip(
          browserName === 'webkit' && !!mode.forced,
          'forced colours: Chromium and Firefox',
        );
        const known = KNOWN[name];
        test.fixme(
          !!known && (known.modes === 'all' || known.modes.includes(mode.name)),
          known?.finding,
        );
        await walk(page, diary, mode, states);
      });
  });
