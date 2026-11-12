import { CaseSettings, DeriveResult, QuestionPack, TimeWindow } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import SoftPanel from './SoftPanel.svelte';
import SoftToggle from './SoftToggle.svelte';

beforeAll(async () => {
  await loadArea('rectifySoft');
});
afterEach(() => {
  i18n.locale = 'en';
});

const technique = (id: string, kind: string, tradition: string, rules: number) => ({
  id,
  kind,
  tradition,
  name: { en: `Technique ${id}`, 'zh-CN': `技法 ${id}` },
  enabled_default: false,
  requires: ['kernel.angles', 'ephemeris.swiss'],
  orb_by_precision: { day: 1, month: 1.5, year: 2 },
  rules: Array.from({ length: rules }, (_, i) => ({
    id: `r${i}`,
    event: 'marriage',
    significators: ['planet:venus'],
    label: { en: `Rule ${i}` },
  })),
  source: `Source text of ${id}, named from memory.`,
});

const pack = (techniques: unknown[]) =>
  QuestionPack.parse({
    ref: 'soft-test@1.0.0',
    hash: '0123456789abcdef',
    name: { en: 'Soft test pack', 'zh-CN': '软性测试包' },
    questions: [],
    techniques,
    schools: [],
    default_school: null,
    margins: {},
    warnings: [],
  });

const WITH = pack([
  technique('a_transit', 'western.transit_to_angle', 'western', 10),
  technique('b_ziwei', 'ziwei.liunian_sihua', 'ziwei', 1),
]);
const WITHOUT = pack([]);

const settings = (soft: { enabled: boolean; techniques: string[] }, max_charts = 240) =>
  CaseSettings.parse({ soft, max_charts });

describe('SoftToggle', () => {
  it('is off by default, lists the techniques only once it is on', () => {
    render(SoftToggle, {
      settings: settings({ enabled: false, techniques: [] }),
      pack: WITH,
      onchange: vi.fn(),
    });
    const sw = screen.getByRole('switch', { name: 'Rank windows with life events' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toBeEnabled();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('turning it on with nothing ticked ticks every technique of the pack, as the automatic rule does', async () => {
    const onchange = vi.fn();
    render(SoftToggle, {
      settings: settings({ enabled: false, techniques: [] }),
      pack: WITH,
      onchange,
    });
    await userEvent.click(screen.getByRole('switch'));
    expect(onchange).toHaveBeenCalledWith({ enabled: true, techniques: ['a_transit', 'b_ziwei'] });
  });

  it('says the ranking is on by itself once dated events exist, that it can be switched off, and counts the events', () => {
    render(SoftToggle, {
      settings: settings({ enabled: true, techniques: ['a_transit'] }),
      pack: WITH,
      dated: 3,
      onchange: vi.fn(),
    });
    const sw = screen.getByRole('switch', { name: 'Rank windows with life events' });
    expect(sw).toHaveAccessibleDescription(
      /switches on by itself once a dated life event is entered/,
    );
    expect(sw).toHaveAccessibleDescription(/can be switched off here/);
    expect(screen.getByText('3 dated events')).toBeVisible();
  });

  it('shows no count when the caller does not know it', () => {
    render(SoftToggle, {
      settings: settings({ enabled: false, techniques: [] }),
      pack: WITH,
      onchange: vi.fn(),
    });
    expect(screen.queryByTestId('dated-events')).toBeNull();
  });

  it('turning it on ticks the techniques the pack marks as default', async () => {
    const onchange = vi.fn();
    const withDefault = pack([
      {
        ...technique('a_transit', 'western.transit_to_angle', 'western', 2),
        enabled_default: true,
      },
    ]);
    render(SoftToggle, {
      settings: settings({ enabled: false, techniques: [] }),
      pack: withDefault,
      onchange,
    });
    await userEvent.click(screen.getByRole('switch'));
    expect(onchange).toHaveBeenCalledWith({ enabled: true, techniques: ['a_transit'] });
  });

  it('ticks and unticks a technique and keeps the others', async () => {
    const onchange = vi.fn();
    render(SoftToggle, {
      settings: settings({ enabled: true, techniques: ['a_transit'] }),
      pack: WITH,
      onchange,
    });
    const a = screen.getByRole('checkbox', { name: /Technique a_transit/ });
    const b = screen.getByRole('checkbox', { name: /Technique b_ziwei/ });
    expect(a).toBeChecked();
    expect(b).not.toBeChecked();
    expect(a).toHaveAccessibleDescription('10 rules');
    expect(b).toHaveAccessibleDescription('1 rule');
    await userEvent.click(b);
    expect(onchange).toHaveBeenLastCalledWith({
      enabled: true,
      techniques: ['a_transit', 'b_ziwei'],
    });
    await userEvent.click(a);
    expect(onchange).toHaveBeenLastCalledWith({ enabled: true, techniques: [] });
  });

  it('says nothing is counted while no technique is ticked', () => {
    render(SoftToggle, {
      settings: settings({ enabled: true, techniques: [] }),
      pack: WITH,
      onchange: vi.fn(),
    });
    expect(screen.getByText('No technique is ticked, so nothing is counted.')).toBeVisible();
  });

  it('cannot be turned on when the pack has no techniques, and says so neutrally', async () => {
    const onchange = vi.fn();
    const { container } = render(SoftToggle, {
      settings: settings({ enabled: false, techniques: [] }),
      pack: WITHOUT,
      onchange,
    });
    const sw = screen.getByRole('switch');
    expect(sw).toBeDisabled();
    const note = screen.getByText('This pack lists no techniques.');
    expect(note).not.toHaveTextContent('rectification-soft');
    expect(within(note).queryByRole('link')).toBeNull();
    await userEvent.click(sw);
    expect(onchange).not.toHaveBeenCalled();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('can still be turned off when it is on and the pack lost its techniques', async () => {
    const onchange = vi.fn();
    render(SoftToggle, {
      settings: settings({ enabled: true, techniques: ['gone'] }),
      pack: WITHOUT,
      onchange,
    });
    const sw = screen.getByRole('switch');
    expect(sw).toBeEnabled();
    expect(
      screen.getByText('1 ticked technique is not in the pack in use and is ignored.'),
    ).toBeVisible();
    await userEvent.click(sw);
    expect(onchange).toHaveBeenCalledWith({ enabled: false, techniques: ['gone'] });
  });

  it('says the pack is not loaded instead of listing nothing', () => {
    render(SoftToggle, {
      settings: settings({ enabled: false, techniques: [] }),
      pack: null,
      onchange: vi.fn(),
    });
    expect(screen.getByText(/question pack is not loaded/)).toBeVisible();
    expect(screen.getByRole('switch')).toBeDisabled();
  });

  it('stops at twenty ticked techniques', () => {
    const many = pack(
      Array.from({ length: 22 }, (_, i) =>
        technique(`t${String(i).padStart(2, '0')}`, 'bazi.dayun_liunian', 'bazi', 1),
      ),
    );
    const ids = many.techniques.slice(0, 20).map((x) => x.id);
    render(SoftToggle, {
      settings: settings({ enabled: true, techniques: ids }),
      pack: many,
      onchange: vi.fn(),
    });
    expect(screen.getByRole('checkbox', { name: /Technique t21/ })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /Technique t00/ })).toBeEnabled();
    expect(screen.getByText('At most 20 techniques can be ticked.')).toBeVisible();
  });

  it('has Chinese text in zh-CN and no axe violation when on', async () => {
    i18n.locale = 'zh-CN';
    const { container } = render(SoftToggle, {
      settings: settings({ enabled: true, techniques: ['a_transit'] }),
      pack: WITH,
      onchange: vi.fn(),
    });
    expect(screen.getByRole('switch', { name: '用人生事件为时间窗排序' })).toBeVisible();
    expect(screen.getByRole('checkbox', { name: /技法 a_transit/ })).toBeChecked();
    expect(await axeViolations(container)).toEqual([]);
  });
});

// ------------------------------------------------------------------------------------------------ SoftPanel

const HOUR = 3_600_000;
function win(
  start: number,
  held: number,
  tried: number,
  control: [number, number][] = [],
  stable: boolean | null = null,
  counted = true,
): TimeWindow {
  return TimeWindow.parse({
    id: `${start}-${start + HOUR}`,
    start,
    end: start + HOUR,
    variants: [{ civil: 'tz', school: 'common', gender: 'female', place: null }],
    local: [
      {
        civil: 'tz',
        place: null,
        from: `1990-05-${String(start).padStart(2, '0')}T08:00:00`,
        to: `1990-05-${String(start).padStart(2, '0')}T09:00:00`,
        offset_s: 28_800,
      },
    ],
    supported_by: [],
    ...(counted
      ? {
          support: {
            held,
            tried,
            control: control.map(([h, t], i) => ({ shift_min: -120 + i * 20, held: h, tried: t })),
            holdout_stable: stable,
          },
        }
      : {}),
  });
}

const MEASURE = { total_ms: 1, windows: 1, days: 1, hours_per_day: 1 };
const result = (windows: TimeWindow[], over: Record<string, unknown> = {}) =>
  DeriveResult.parse({
    stage: 'soft',
    engine_version: 'test',
    input_hash: '0'.repeat(64),
    capabilities_used: [],
    measure_before: MEASURE,
    measure_after: MEASURE,
    windows,
    windows_total: windows.length,
    audit: [],
    conflicts: [],
    next_questions: [],
    settle: [],
    unavailable: [],
    low_input: {
      state: 'ok',
      missing: [],
      bounding_questions: [],
      axes: { date_days: 1, time_of_day_minutes: 60 },
      offer_whole_span: false,
    },
    charts: { made: 0, skipped: 0 },
    ...over,
  });

const ON = settings({ enabled: true, techniques: ['a_transit', 'b_ziwei'] });

describe('SoftPanel', () => {
  it('always opens with the caveat, even before anything was counted', async () => {
    const { container } = render(SoftPanel, {
      result: result([win(1, 0, 0, [], null, false)], { stage: 'hard' }),
      settings: ON,
      pack: WITH,
    });
    expect(screen.getByText(/Soft techniques are not validated/)).toBeVisible();
    expect(
      screen.getByText('No count yet: the soft stage has not run for these windows.'),
    ).toBeVisible();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('says why nothing was counted in each empty state', () => {
    const off = render(SoftPanel, {
      result: result([win(1, 1, 1)]),
      settings: settings({ enabled: false, techniques: [] }),
      pack: WITH,
    });
    expect(screen.getByText('Soft techniques are off for this case.')).toBeVisible();
    expect(screen.getByText(/Soft techniques are not validated/)).toBeVisible();
    off.unmount();

    const none = render(SoftPanel, {
      result: result([win(1, 1, 1)]),
      settings: settings({ enabled: true, techniques: [] }),
      pack: WITH,
    });
    expect(screen.getByText('No technique is ticked, so nothing was counted.')).toBeVisible();
    none.unmount();

    const empty = render(SoftPanel, { result: result([]), settings: ON, pack: WITH });
    expect(screen.getByText('There are no windows left to count.')).toBeVisible();
    empty.unmount();

    render(SoftPanel, {
      result: result([win(1, 0, 0, [], null, false)]),
      settings: ON,
      pack: WITH,
    });
    expect(screen.getByText(/Nothing was counted\. Either no dated life event/)).toBeVisible();
  });

  it('names the pack and the source of every rule in use, and says the techniques are not validated', async () => {
    render(SoftPanel, { result: result([win(1, 1, 2)]), settings: ON, pack: WITH });
    expect(
      screen.getByText('Rule of pack “Soft test pack”. Techniques not validated.'),
    ).toBeVisible();
    expect(screen.getByText('Technique a_transit')).toBeVisible();
    expect(screen.getByText('10 rules')).toBeVisible();
    const summary = screen.getByText('Source of Technique b_ziwei');
    await userEvent.click(summary);
    expect(screen.getByText('Source text of b_ziwei, named from memory.')).toBeVisible();
  });

  it("shows the shifted-copy control as a sentence and a table, never a percentage, and leaves the window's own count to the list", () => {
    const { container } = render(SoftPanel, {
      result: result([
        win(1, 3, 4, [
          [0, 4],
          [1, 4],
          [3, 4],
        ]),
      ]),
      settings: ON,
      pack: WITH,
    });
    expect(screen.queryByText(/Rules held/)).toBeNull();
    expect(
      screen.getByText(
        'Shifted copies of this window: the same rules held at least as often in 1 of 3.',
      ),
    ).toBeVisible();
    expect(container.textContent).not.toContain('%');
    // The table twin lists each copy.
    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(within(rows[1] as HTMLElement).getByRole('rowheader')).toHaveTextContent(
      '120 min earlier',
    );
    expect(within(rows[3] as HTMLElement).getByRole('cell')).toHaveTextContent('3 of 4');
  });

  it('leaves the hold-out check to the Candidates list, which names it once for the best window', () => {
    render(SoftPanel, {
      result: result([win(1, 1, 1, [], true), win(2, 0, 1, [], false), win(3, 0, 1, [], null)]),
      settings: ON,
      pack: WITH,
    });
    expect(screen.queryByText(/Hold-out check/)).toBeNull();
    expect(screen.queryByText(/whether this window is at the front/)).toBeNull();
    expect(screen.queryByText(/Not tested: too few dated events/)).toBeNull();
  });

  it('lists the windows in time order, not ranked again, and shows the first ten with a way to show all', async () => {
    const windows = Array.from({ length: 12 }, (_, i) => win(i + 1, i === 11 ? 4 : 1, 4));
    render(SoftPanel, { result: result(windows), settings: ON, pack: WITH });
    const first = screen.getAllByRole('listitem').filter((li) => li.hasAttribute('data-window'));
    expect(first).toHaveLength(10);
    // Window 12 has the best share, but the order by support is the Candidates list's: here the windows keep their time order.
    expect(first.map((li) => li.getAttribute('data-window'))).toEqual(
      windows.slice(0, 10).map((w) => w.id),
    );
    expect(screen.getByText('Showing 10 of 12 windows with a count.')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Show all 12' }));
    expect(
      screen.getAllByRole('listitem').filter((li) => li.hasAttribute('data-window')),
    ).toHaveLength(12);
    expect(screen.getByRole('button', { name: 'Show the first 10 only' })).toBeVisible();
  });

  it('says only some windows were counted when the list is cut', () => {
    render(SoftPanel, {
      result: result([win(1, 1, 1)], { windows_total: 900 }),
      settings: ON,
      pack: WITH,
    });
    expect(screen.getByText('Only the first 1 of 900 windows were counted.')).toBeVisible();
  });

  it('lists a technique that cannot run with the plain reason and what it needs', () => {
    render(SoftPanel, {
      result: result([win(1, 1, 1)], {
        unavailable: [
          {
            what: 'technique',
            id: 'a_transit',
            requires: 'ephemeris.swiss',
            reason: 'server_disabled_by_person',
          },
          {
            what: 'question',
            id: 'q_asc',
            requires: 'kernel.angles',
            reason: 'no_runner_provides',
          },
        ],
      }),
      settings: ON,
      pack: WITH,
    });
    const item = screen.getByText(
      /Technique a_transit: Server compute is switched off in Settings/,
    );
    expect(item).toHaveTextContent('It needs the Swiss Ephemeris, which only the server has.');
    expect(screen.queryByText(/q_asc/)).toBeNull(); // a question is the run panel's, not this panel's
  });

  it('asks for more answers when the chart limit was reached', () => {
    render(SoftPanel, {
      result: result([win(1, 0, 0)], { charts: { made: 240, skipped: 7 } }),
      settings: ON,
      pack: WITH,
    });
    const note = screen.getByText(/Too many windows to chart: answer more questions first/);
    expect(note).toHaveTextContent('limit of 240');
    expect(note).toHaveTextContent('7 charts were not made');
  });

  it('is complete in zh-CN, with the pack in Chinese', async () => {
    i18n.locale = 'zh-CN';
    const { container } = render(SoftPanel, {
      result: result([win(1, 2, 3, [[0, 3]], true)], { charts: { made: 1, skipped: 1 } }),
      settings: ON,
      pack: WITH,
    });
    expect(screen.getByText('关于软性证据')).toBeVisible();
    expect(screen.getByText('规则来自包“软性测试包”。技法未经验证。')).toBeVisible();
    expect(screen.getByText('各时间窗的平移副本')).toBeVisible();
    expect(screen.getByText(/时间窗太多，无法逐一排盘/)).toBeVisible();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('has no axe violation with counts, a table and a disclosure open', async () => {
    const { container } = render(SoftPanel, {
      result: result(
        [
          win(
            1,
            3,
            4,
            [
              [0, 4],
              [1, 4],
            ],
            false,
          ),
          win(2, 1, 4, [], null),
        ],
        {
          unavailable: [
            {
              what: 'technique',
              id: 'b_ziwei',
              requires: 'chart.ziwei',
              reason: 'no_runner_provides',
            },
          ],
          charts: { made: 2, skipped: 3 },
        },
      ),
      settings: ON,
      pack: WITH,
    });
    for (const d of container.querySelectorAll('details')) d.open = true;
    expect(await axeViolations(container)).toEqual([]);
  });
});
