// The Candidates list ordered by support (MRE.6 B3) on a real case store over a fake client and a plain stand-in for the run store:
// the sort control and its memory, the headline numbers, the badge, "not above the control", the "Rules for this window" lines, the
// notes when there is nothing to order by, and the same set of windows with soft on and off.
import {
  CaseSettings,
  type DeriveResult,
  type EventCategory,
  QuestionPack,
  type RuleRef,
  type TimeWindow,
  TimeWindow as TimeWindowSchema,
} from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { installFakeApi } from '../../../test/fake-api.js';
import { settings as settingsFixture } from '../../../test/fixtures.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import { polyfillDialog } from '../../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../../settings.svelte.js';
import { type CaseClient, CaseStore } from '../case/store.svelte.js';
import { at, caseView, ID, resultOf } from '../run/run.fixtures.js';
import CandidatesScreen from './CandidatesScreen.svelte';

polyfillDialog();
beforeAll(async () => {
  await Promise.all([
    loadArea('rectify'),
    loadArea('rectifyCandidates'),
    loadArea('rectifySoft'),
    loadArea('rectifyAdopt'),
  ]);
});
beforeEach(() => {
  settingsStore.reset();
  localStorage.clear();
  installFakeApi({ 'GET /api/settings': () => settingsFixture() });
});
afterEach(() => {
  i18n.locale = 'en';
  vi.restoreAllMocks();
});

const text = { en: 'x' };
const rule = (id: string, event: string) => ({
  id,
  event,
  significators: ['planet:venus'],
  label: { en: `Rule ${id}`, 'zh-CN': `规则 ${id}` },
});
const question = (id: string) => ({
  id,
  category: 'events',
  strength: 'soft',
  predicate: { kind: 'technique_rule', technique: 'ta' },
  repeat: 3,
  reliability: 0.6,
  effort: 3,
  text: { en: `Date of ${id}`, 'zh-CN': `${id} 的日期` },
  why: text,
});
const PACK = QuestionPack.parse({
  ref: 'support-test@1.0.0',
  hash: '0123456789abcdef',
  name: { en: 'Support pack', 'zh-CN': '支持度规则包' },
  questions: [question('marriage'), question('child_birth')],
  techniques: [
    {
      id: 'ta',
      kind: 'western.transit_to_angle',
      tradition: 'western',
      name: { en: 'Transits', 'zh-CN': '行运' },
      enabled_default: false,
      requires: ['kernel.angles'],
      orb_by_precision: { day: 1, month: 1.5, year: 2 },
      rules: [rule('m1', 'marriage'), rule('m2', 'marriage'), rule('c1', 'child_birth')],
      source: 'Source of the transits table',
    },
  ],
  schools: [],
  default_school: null,
  margins: {},
  warnings: [],
});

const EVENT = (category: EventCategory, date: string) => ({
  state: 'answered' as const,
  value: { kind: 'event' as const, category, date },
  answered_at: at,
  history: [],
});
const ANSWERS = {
  marriage: EVENT('marriage', '2015-06'),
  child_birth: EVENT('child_birth', '2018'),
};
const SOFT_ON = CaseSettings.parse({
  range: { from: '1990-05-01', to: '1990-05-09', entered_as: 'solar' },
  soft: { enabled: true, techniques: ['ta'] },
});
const SOFT_OFF = CaseSettings.parse({ range: SOFT_ON.range });

const MIN = 60_000;
const V = { civil: 'tz', school: 'common', gender: 'female' as const, place: null };
type Support = NonNullable<TimeWindow['support']>;
const copy = (shift_min: number, held: number) => ({ shift_min, held, tried: 3 });
/** A window on 1990-05-<day> from 10:00 for `minutes` (UTC clock written as the local one). */
function win(day: number, minutes: number, support?: Partial<Support>) {
  const start = Date.UTC(1990, 4, day, 10, 0);
  const end = start + minutes * MIN;
  const hhmm = (ms: number) => new Date(ms).toISOString().slice(0, 16);
  return TimeWindowSchema.parse({
    id: `${start}-${end}`,
    start,
    end,
    variants: [V],
    local: [{ civil: 'tz', place: null, from: hhmm(start), to: hhmm(end), offset_s: 0 }],
    supported_by: [],
    ...(support
      ? { support: { held: 0, tried: 3, control: [], holdout_stable: null, ...support } }
      : {}),
  });
}

// Time order W1..W4. Tried is 3 (two marriage rules, one child rule, one variant). By support: W2 3/3, W4 2/3, W1 1/3, W3 0/3.
const HARD = [win(1, 50), win(2, 120), win(3, 30), win(4, 60)];
const COUNTED = (over: Record<number, Partial<Support>> = {}) => [
  win(1, 50, { held: 1, ...over[0] }),
  win(2, 120, {
    held: 3,
    control: [copy(-20, 2), copy(20, 1), copy(-40, 0), copy(40, 2)],
    holdout_stable: true,
    ...over[1],
  }),
  win(3, 30, { held: 0, ...over[2] }),
  win(4, 60, { held: 2, ...over[3] }),
];

interface Options {
  settings?: CaseSettings;
  answers?: typeof ANSWERS | Record<string, never>;
  soft?: TimeWindow[] | null;
  /** The soft result's table of rules tried; absent like in a result made before it. */
  rules?: RuleRef[];
  hard?: TimeWindow[];
  softCurrent?: boolean;
}
async function opened(o: Options = {}) {
  const view = () =>
    caseView({
      settings: o.settings ?? SOFT_ON,
      answers: o.answers ?? ANSWERS,
      packs: { rectification: { ref: PACK.ref, hash: PACK.hash } },
    });
  const client = {
    get: vi.fn<CaseClient['get']>(async () => view()),
    patch: vi.fn<CaseClient['patch']>(async () => view()),
    undo: vi.fn<CaseClient['undo']>(async () => view()),
    saveVersion: vi.fn<CaseClient['saveVersion']>(async () => {}),
  };
  const store = new CaseStore(client, ID, { debounceMs: 0 });
  await store.load();
  const hard = o.hard ?? HARD;
  const soft = o.soft === undefined ? COUNTED() : o.soft;
  const run = {
    result: resultOf({ windows: hard, windows_total: hard.length }) as DeriveResult,
    resultCurrent: true,
    pack: PACK,
    plan: null,
    unavailable: [],
    softResult: soft
      ? (resultOf({
          stage: 'soft',
          windows: soft,
          windows_total: soft.length,
          ...(o.rules ? { rules: o.rules } : {}),
        }) as DeriveResult)
      : null,
    softCurrent: o.softCurrent ?? soft !== null,
  };
  return { store, ...render(CandidatesScreen, { store, run }) };
}

const rows = () => [...document.querySelectorAll<HTMLElement>('ol.rows > li[data-window]')];
const order = () =>
  rows().map((r) => new Date(Number(r.dataset.window?.split('-')[0])).getUTCDate());
const rowOf = (i: number) => within(rows()[i] as HTMLElement);
const headline = () => screen.getByTestId('support-headline');

describe('the order', () => {
  it('lists the windows by support, highest first, with a control to list them by time', async () => {
    const user = userEvent.setup();
    await opened();
    expect(order()).toEqual([2, 4, 1, 3]);
    const group = screen.getByRole('group', { name: 'Order of the windows' });
    expect(within(group).getByRole('radio', { name: 'By support' })).toBeChecked();

    await user.click(within(group).getByRole('radio', { name: 'By time' }));
    expect(order()).toEqual([1, 2, 3, 4]);
    await user.click(within(group).getByRole('radio', { name: 'By support' }));
    expect(order()).toEqual([2, 4, 1, 3]);
  });

  it('is operable from the keyboard', async () => {
    const user = userEvent.setup();
    await opened();
    const support = screen.getByRole('radio', { name: 'By support' });
    support.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'By time' })).toBeChecked();
    expect(order()).toEqual([1, 2, 3, 4]);
  });

  it('keeps the same windows in either order and with soft on and off: nothing is hidden', async () => {
    const user = userEvent.setup();
    const { unmount } = await opened();
    const bySupport = order().sort();
    await user.click(screen.getByRole('radio', { name: 'By time' }));
    expect(order().sort()).toEqual(bySupport);
    const withSoft = rows().map((r) => r.dataset.window);
    unmount();

    localStorage.clear();
    await opened({ settings: SOFT_OFF, soft: null });
    expect(rows().map((r) => r.dataset.window)).toEqual(withSoft);
    expect(screen.getByTestId('headline')).toHaveTextContent('4 windows;');
    expect(screen.queryByRole('group', { name: 'Order of the windows' })).toBeNull();
  });

  it('remembers the choice in this browser, and works when storage is blocked', async () => {
    const user = userEvent.setup();
    const { unmount } = await opened();
    await user.click(screen.getByRole('radio', { name: 'By time' }));
    unmount();
    await opened();
    expect(screen.getByRole('radio', { name: 'By time' })).toBeChecked();
    expect(order()).toEqual([1, 2, 3, 4]);

    document.body.innerHTML = '';
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await opened();
    expect(order()).toEqual([2, 4, 1, 3]);
    await user.click(screen.getByRole('radio', { name: 'By time' }));
    expect(order()).toEqual([1, 2, 3, 4]);
  });
});

describe('the headline', () => {
  it('names the window with the highest support, its rules held out of tried, and the shifted windows', async () => {
    await opened();
    expect(headline()).toHaveTextContent(
      '4 windows. Highest support: 1990-05-02 10:00 to 12:00, rules held 3 of 3 tried; windows of the same width shifted in steps of 20 minutes held between 0 of 3 and 2 of 3.',
    );
    expect(within(headline()).getByTestId('control-verdict')).toHaveTextContent(
      'Above the control: the shifted windows held a smaller share of the rules in all 4 cases.',
    );
  });

  it('badges the best window with a word, and no other', async () => {
    await opened();
    expect(screen.getAllByText('Highest support').filter((e) => e.closest('li'))).toHaveLength(1);
    expect(rowOf(0).getByText('Highest support')).toBeInTheDocument();
    expect(rowOf(0).getByText('Rules held: 3 of 3 tried')).toBeInTheDocument();
    expect(rowOf(3).getByText('Rules held: 0 of 3 tried')).toBeInTheDocument();
  });

  it('says plainly when the best window is not above its shifted windows', async () => {
    await opened({ soft: COUNTED({ 1: { control: [copy(-20, 3), copy(20, 1), copy(-40, 2)] } }) });
    expect(within(headline()).getByTestId('control-verdict')).toHaveTextContent(
      'Not above the control: the shifted windows held the same rules at least as often in 1 of 3 cases.',
    );
  });

  it('says the hold-out was not tested, or what it found', async () => {
    const { unmount } = await opened({ soft: COUNTED({ 1: { holdout_stable: null } }) });
    expect(headline()).toHaveTextContent('Hold-out check. Not tested:');
    unmount();
    await opened({ soft: COUNTED({ 1: { holdout_stable: false } }) });
    expect(headline()).toHaveTextContent(
      'Leaving out some two events changed whether this window is at the front.',
    );
  });

  it('always carries the caveat line with the pack named, and no probability', async () => {
    await opened();
    expect(
      within(headline()).getByText('Rule of pack “Support pack”. Techniques not validated.'),
    ).toBeVisible();
    expect(headline().textContent).not.toMatch(/%|probab|likel/i);
  });

  it('badges no window when every window held the same share, and says so', async () => {
    await opened({
      soft: COUNTED({ 0: { held: 2 }, 1: { held: 2 }, 2: { held: 2 }, 3: { held: 2 } }),
    });
    expect(headline()).toHaveTextContent('so no window has the highest support');
    expect(screen.queryByText('Highest support')).toBeNull();
    expect(order()).toEqual([1, 2, 3, 4]);
  });

  it('names windows tied for the top, and says when no shifted window could be counted', async () => {
    await opened({ soft: COUNTED({ 1: { held: 3, control: [] }, 3: { held: 3 } }) });
    expect(headline()).toHaveTextContent('no shifted window of the same width could be counted');
    expect(headline()).toHaveTextContent('1 other window held the same share.');
    expect(screen.getAllByText('Highest support').filter((e) => e.closest('li'))).toHaveLength(2);
  });

  it('says the counts are older when they were made for other settings', async () => {
    await opened({ softCurrent: false });
    expect(headline()).toHaveTextContent('the order can change after the next count');
  });
});

describe('Rules for this window', () => {
  it('lists, per dated event and rule, the pack, the source and held or not held where the count decides it', async () => {
    const user = userEvent.setup();
    await opened();
    // W2 held 3 of 3: every listed rule held.
    await user.click(rowOf(0).getByText('Rules for this window'));
    const lines = within(rowOf(0).getByTestId('rule-lines'));
    expect(
      lines.getByRole('heading', { level: 4, name: 'Date of marriage: 2015-06' }),
    ).toBeInTheDocument();
    expect(
      lines.getByRole('heading', { level: 4, name: 'Date of child_birth: 2018' }),
    ).toBeInTheDocument();
    expect(lines.getAllByText('Transits, Rule m1')).toHaveLength(1);
    const held = lines.getAllByText(
      'Rule of pack “Support pack” (source Source of the transits table): held',
    );
    expect(held).toHaveLength(3);

    // W3 held 0 of 3: not held.
    await user.click(rowOf(3).getByText('Rules for this window'));
    expect(
      within(rowOf(3).getByTestId('rule-lines')).getAllByText(
        /\(source Source of the transits table\): not held$/,
      ),
    ).toHaveLength(3);
  });

  it('says counted, and why, where the count does not say which rule held', async () => {
    const user = userEvent.setup();
    await opened();
    await user.click(rowOf(1).getByText('Rules for this window')); // W4, 2 of 3
    const lines = within(rowOf(1).getByTestId('rule-lines'));
    expect(lines.getByText(/holds one count for this window, 2 of 3/)).toBeInTheDocument();
    expect(lines.getAllByText(/\): counted$/)).toHaveLength(3);
    expect(lines.queryByText(/: held$/)).toBeNull();
  });

  it('is offered only for a window with a count', async () => {
    await opened({ settings: SOFT_OFF, soft: null });
    expect(screen.queryByText('Rules for this window')).toBeNull();
  });
});

describe('Rules for this window: the exact lines', () => {
  // The result names the rules: marriage m1 and m2, child_birth c1. Every window tried all three (one variant).
  const RULES: RuleRef[] = [
    { answer: 'marriage', technique: 'ta', rule: 'm1' },
    { answer: 'marriage', technique: 'ta', rule: 'm2' },
    { answer: 'child_birth', technique: 'ta', rule: 'c1' },
  ];
  const WITH_LISTS = (over: Record<number, Partial<Support>> = {}) =>
    COUNTED({
      0: { held_rules: [1], ...over[0] },
      1: { held_rules: [0, 1, 2], ...over[1] },
      2: { held_rules: [], ...over[2] },
      3: { held_rules: [0, 2], ...over[3] },
    });
  const LINE = 'Rule of pack “Support pack” (source Source of the transits table)';
  const lineOf = (row: ReturnType<typeof rowOf>, name: string) =>
    (row.getByText(name).closest('li') as HTMLElement).textContent ?? '';

  it('says held or not held for each rule, where the count alone (2 of 3) could not', async () => {
    const user = userEvent.setup();
    await opened({ soft: WITH_LISTS(), rules: RULES });
    await user.click(rowOf(1).getByText('Rules for this window')); // W4: m1 and c1 held, m2 did not
    const lines = within(rowOf(1).getByTestId('rule-lines'));
    expect(lines.queryByText(/holds one count|counted/)).toBeNull();
    expect(lineOf(lines, 'Transits, Rule m1')).toContain(`${LINE}: held`);
    expect(lineOf(lines, 'Transits, Rule m2')).toContain(`${LINE}: not held`);
    expect(lineOf(lines, 'Transits, Rule c1')).toContain(`${LINE}: held`);
    expect(lines.getAllByText(`${LINE}: held`)).toHaveLength(2);
    expect(lines.getAllByText(`${LINE}: not held`)).toHaveLength(1);
  });

  it('lists the lines of every window from its own lists: all held, none held', async () => {
    const user = userEvent.setup();
    await opened({ soft: WITH_LISTS(), rules: RULES });
    await user.click(rowOf(0).getByText('Rules for this window')); // W2: 3 of 3
    await user.click(rowOf(3).getByText('Rules for this window')); // W3: 0 of 3
    expect(within(rowOf(0).getByTestId('rule-lines')).getAllByText(`${LINE}: held`)).toHaveLength(
      3,
    );
    expect(
      within(rowOf(3).getByTestId('rule-lines')).getAllByText(`${LINE}: not held`),
    ).toHaveLength(3);
  });

  it('leaves out a rule that was not tried for the window', async () => {
    const user = userEvent.setup();
    await opened({
      soft: WITH_LISTS({ 0: { held_rules: [0], untried_rules: [2], tried: 2 } }),
      rules: RULES,
    });
    await user.click(rowOf(2).getByText('Rules for this window')); // W1
    const lines = within(rowOf(2).getByTestId('rule-lines'));
    expect(lines.getAllByText(/\): (held|not held)$/)).toHaveLength(2);
    expect(lines.queryByText('Transits, Rule c1')).toBeNull();
    expect(
      lines.queryByRole('heading', { level: 4, name: 'Date of child_birth: 2018' }),
    ).toBeNull();
  });

  it('falls back to counted for a result that has the counts but not the lists', async () => {
    const user = userEvent.setup();
    await opened({ soft: WITH_LISTS() });
    await user.click(rowOf(1).getByText('Rules for this window'));
    const lines = within(rowOf(1).getByTestId('rule-lines'));
    expect(lines.getByText(/made before it listed the rules that held/)).toBeInTheDocument();
    expect(lines.getAllByText(/\): counted$/)).toHaveLength(3);
  });

  it('keeps the strict wording: no second person, no prediction, no meaning', async () => {
    const user = userEvent.setup();
    const { container } = await opened({ soft: WITH_LISTS(), rules: RULES });
    await user.click(rowOf(1).getByText('Rules for this window'));
    const text = rowOf(1).getByTestId('rule-lines').textContent ?? '';
    expect(text).not.toMatch(/\b(you|your|will|means?|indicat|predict)/i);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('reads in zh-CN', async () => {
    i18n.locale = 'zh-CN';
    await opened({ soft: WITH_LISTS(), rules: RULES });
    await loadArea('rectifyCandidates');
    const lines = rowOf(1).getByTestId('rule-lines');
    expect(lines.textContent).toMatch(/的规则（出处：Source of the transits table）：成立/);
    expect(lines.textContent).toMatch(/的规则（出处：Source of the transits table）：不成立/);
  });
});

describe('when there is nothing to order by', () => {
  it('points to the Life events tab when no dated event was entered', async () => {
    await opened({ answers: {}, soft: null });
    const note = screen.getByTestId('no-events');
    expect(note).toHaveTextContent('Dated events let the windows be ordered by support');
    expect(within(note).getByRole('link', { name: 'Open Life events' })).toHaveAttribute(
      'href',
      `/rectify/${ID}/events`,
    );
    expect(order()).toEqual([1, 2, 3, 4]);
    expect(screen.queryByRole('group', { name: 'Order of the windows' })).toBeNull();
  });

  it('says soft techniques are off when events exist but the switch is off', async () => {
    await opened({ settings: SOFT_OFF, soft: null });
    const note = screen.getByTestId('soft-off');
    expect(within(note).getByRole('link', { name: 'Go to Set-up' })).toBeInTheDocument();
    expect(screen.queryByTestId('no-events')).toBeNull();
  });
});

describe('languages and accessibility', () => {
  it('has no axe violations: counted, rules open, and the notes', async () => {
    const user = userEvent.setup();
    const first = await opened();
    await user.click(rowOf(0).getByText('Rules for this window'));
    expect(await axeViolations(first.container)).toEqual([]);
    first.unmount();

    const none = await opened({ answers: {}, soft: null });
    expect(await axeViolations(none.container)).toEqual([]);
    none.unmount();

    const same = await opened({
      soft: COUNTED({ 0: { held: 2 }, 1: { held: 2 }, 2: { held: 2 }, 3: { held: 2 } }),
    });
    expect(await axeViolations(same.container)).toEqual([]);
  });

  it('reads in zh-CN, with the pack wording in that language', async () => {
    i18n.locale = 'zh-CN';
    const { container } = await opened();
    await loadArea('rectifyCandidates');
    expect(screen.getByRole('group', { name: '时间窗的顺序' })).toBeInTheDocument();
    expect(headline()).toHaveTextContent('支持度最高');
    expect(rowOf(0).getByText('支持度最高')).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });
});
