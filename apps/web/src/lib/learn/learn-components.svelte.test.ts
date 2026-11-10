// The granularity selector, the clock readout, the live controls, the live region and the Reduce motion switch.
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { i18n, loadArea } from '../i18n/index.svelte.js';
import { Announcer } from './announcer.svelte.js';
import ClockReadout from './ClockReadout.svelte';
import { FakeClock } from './fake-clock.js';
import GranularitySelector from './GranularitySelector.svelte';
import { type Known, planView, type Unit } from './granularity.js';
import LiveControls from './LiveControls.svelte';
import LiveRegion from './LiveRegion.svelte';
import { createMotion } from './motion.svelte.js';
import ReduceMotionSwitch from './ReduceMotionSwitch.svelte';
import { SceneTime } from './scene-time.svelte.js';
import { manualVisibility } from './visibility.js';

beforeAll(() => loadArea('learn'));
afterEach(() => {
  i18n.locale = 'en';
});

const ALL: Known = { date: true, time: true, place: true, zone: true, gender: true, shichen: true };
const NOTE =
  'Not in common use: an extension by analogy, with no classical source. It shows how the rule repeats; it is not a claim that it is valid or invalid.';

describe('GranularitySelector', () => {
  it('lists the units a view can use as one radio group, 时辰 last until the extension is on', () => {
    render(GranularitySelector, { plan: planView('ziwei-hour', ALL), value: 'day' as Unit });
    const group = screen.getByRole('group', { name: 'Step size' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => r.closest('label')?.textContent?.trim())).toEqual([
      'Decade',
      'Year',
      'Month',
      'Day',
      'Double-hour (时辰)',
    ]);
    expect(screen.getByRole('radio', { name: 'Day' })).toBeChecked();
  });

  it('the finer layers are off by default, with the required note in plain sight', () => {
    render(GranularitySelector, {
      plan: planView('ziwei-hour', ALL, false),
      value: 'shichen' as Unit,
    });
    const toggle = screen.getByRole('switch', { name: 'Show 流分 and 流秒' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText(NOTE)).toBeVisible();
    expect(toggle).toHaveAccessibleDescription(NOTE);
    expect(screen.queryByRole('radio', { name: /流分/ })).toBeNull();
    expect(screen.queryByRole('radio', { name: /流秒/ })).toBeNull();
  });

  it('the toggle adds the two slices, and the note stays', async () => {
    const onextensionchange = vi.fn();
    let plan = planView('ziwei-fine', ALL, false);
    const { rerender } = render(GranularitySelector, {
      plan,
      value: 'shichen' as Unit,
      extension: false,
      onextensionchange,
    });
    await userEvent.click(screen.getByRole('switch', { name: 'Show 流分 and 流秒' }));
    expect(onextensionchange).toHaveBeenCalledWith(true);
    plan = planView('ziwei-fine', ALL, true);
    await rerender({ plan, value: 'shichen' as Unit, extension: true, onextensionchange });
    expect(screen.getByRole('radio', { name: '10-minute slice (流分)' })).toBeEnabled();
    expect(screen.getByRole('radio', { name: '50-second slice (流秒)' })).toBeEnabled();
    expect(screen.getByText(NOTE)).toBeVisible();
  });

  it('turning it off while a slice is selected falls back to 时辰', async () => {
    const onchange = vi.fn();
    const onextensionchange = vi.fn();
    render(GranularitySelector, {
      plan: planView('ziwei-fine', ALL, true),
      value: 'slice50s' as Unit,
      extension: true,
      onchange,
      onextensionchange,
    });
    expect(screen.getByRole('radio', { name: '50-second slice (流秒)' })).toBeChecked();
    await userEvent.click(screen.getByRole('switch', { name: 'Show 流分 and 流秒' }));
    expect(onextensionchange).toHaveBeenCalledWith(false);
    expect(onchange).toHaveBeenCalledExactlyOnceWith('shichen');
  });

  it('turning it off while another unit is selected changes nothing else', async () => {
    const onchange = vi.fn();
    render(GranularitySelector, {
      plan: planView('ziwei-fine', ALL, true),
      value: 'month' as Unit,
      extension: true,
      onchange,
    });
    await userEvent.click(screen.getByRole('switch', { name: 'Show 流分 and 流秒' }));
    expect(onchange).not.toHaveBeenCalled();
  });

  it('choosing a unit reports it, and the arrow keys move through the group', async () => {
    const onchange = vi.fn();
    render(GranularitySelector, {
      plan: planView('ziwei-hour', ALL),
      value: 'day' as Unit,
      onchange,
    });
    await userEvent.click(screen.getByRole('radio', { name: 'Month' }));
    expect(onchange).toHaveBeenLastCalledWith('month');
    screen.getByRole('radio', { name: 'Month' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onchange).toHaveBeenLastCalledWith('day');
  });

  it('a 紫微 chart without a 时辰 says so and offers no unit; it does not guess', () => {
    render(GranularitySelector, {
      plan: planView('ziwei-hour', { date: true, gender: true }),
      value: 'day' as Unit,
    });
    expect(
      screen.getByText(
        'A 紫微 chart needs the birth double-hour (时辰). None is guessed: enter a birth time or choose a double-hour.',
      ),
    ).toBeVisible();
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
  });

  it('a view missing other facts names them', () => {
    render(GranularitySelector, {
      plan: planView('bazi-flow', { date: true }),
      value: 'day' as Unit,
    });
    expect(screen.getByText('This view needs: a gender.')).toBeVisible();
  });

  it('八字 ends at 时辰 and says why, also with the extension on', () => {
    render(GranularitySelector, {
      plan: planView('bazi-flow', ALL, true),
      value: 'shichen' as Unit,
      extension: true,
    });
    expect(screen.getByRole('radio', { name: '10-minute slice (流分)' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: '50-second slice (流秒)' })).toBeDisabled();
    expect(
      screen.getByText(
        '10-minute slice (流分): 八字 stops at the hour pillar: this app defines nothing finer for it.',
      ),
    ).toBeVisible();
  });

  it('a natal view has no ladder and no toggle', () => {
    render(GranularitySelector, { plan: planView('ziwei-natal', ALL), value: 'day' as Unit });
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('is written in zh-CN, with the note', () => {
    i18n.locale = 'zh-CN';
    render(GranularitySelector, {
      plan: planView('ziwei-fine', ALL, true),
      value: 'shichen' as Unit,
      extension: true,
    });
    expect(screen.getByRole('group', { name: '步长' })).toBeVisible();
    expect(screen.getByRole('switch', { name: '显示流分和流秒' })).toBeVisible();
    expect(
      screen.getByText(
        '并非通行做法：这是按类比做出的延伸，没有古典出处。它只演示这条规则如何重复，并不表示它成立或不成立。',
      ),
    ).toBeVisible();
  });

  it('has no axe findings: default, extension on, blocked, 八字', async () => {
    for (const [plan, extension] of [
      [planView('ziwei-fine', ALL, false), false],
      [planView('ziwei-fine', ALL, true), true],
      [planView('ziwei-hour', { date: true }), false],
      [planView('bazi-flow', ALL, true), true],
    ] as const) {
      const { unmount } = render(GranularitySelector, { plan, value: 'day' as Unit, extension });
      expect(await axeViolations()).toEqual([]);
      unmount();
    }
  });
});

describe('ClockReadout', () => {
  it('is a timer that is not announced, and writes the state out in words', async () => {
    const { rerender } = render(ClockReadout, { text: '14:35:09 Asia/Kuala_Lumpur', mode: 'live' });
    const timer = screen.getByRole('timer', { name: 'Scene time' });
    expect(timer).toHaveAttribute('aria-live', 'off');
    expect(timer).toHaveTextContent('14:35:09 Asia/Kuala_Lumpur');
    expect(timer).toHaveTextContent('Following the clock');
    await rerender({ text: '14:35', mode: 'manual' });
    expect(timer).toHaveTextContent('Set by hand');
    await rerender({ text: '14:35', mode: 'paused' });
    expect(timer).toHaveTextContent('Paused');
  });

  it('has no axe findings', async () => {
    render(ClockReadout, { text: '14:35:09', mode: 'live' });
    expect(await axeViolations()).toEqual([]);
  });
});

describe('LiveControls', () => {
  const make = () => {
    const clock = new FakeClock(1_800_000_000_000);
    const scene = new SceneTime({
      clock,
      visibility: manualVisibility(),
      layers: { unit: 'shichen' },
    });
    return { clock, scene };
  };

  it('Pause is on screen while live; the same place then offers Follow now', async () => {
    const { scene } = make();
    render(LiveControls, { scene });
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(scene.mode).toBe('paused');
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Follow now' }));
    expect(scene.mode).toBe('live');
    expect(screen.getByRole('button', { name: 'Pause' })).toBeVisible();
  });

  it('a manual scene offers Follow now', async () => {
    const { scene } = make();
    scene.grab();
    render(LiveControls, { scene });
    await userEvent.click(screen.getByRole('button', { name: 'Follow now' }));
    expect(scene.mode).toBe('live');
  });

  it('Freeze this moment fixes the scene and hands over the instant, and explains itself', async () => {
    const { clock, scene } = make();
    clock.advance(90_000);
    const onfreeze = vi.fn();
    render(LiveControls, { scene, onfreeze });
    const freeze = screen.getByRole('button', { name: 'Freeze this moment' });
    expect(freeze).toHaveAccessibleDescription(
      'Turns the live time into a fixed time, so a shared link opens at this moment.',
    );
    await userEvent.click(freeze);
    expect(scene.mode).toBe('manual');
    expect(onfreeze).toHaveBeenCalledExactlyOnceWith(scene.value);
  });

  it('the read-the-state button exists only when the lab hooks it up, and calls the hook', async () => {
    const { scene } = make();
    const { unmount } = render(LiveControls, { scene });
    expect(screen.queryByRole('button', { name: 'Read the current state' })).toBeNull();
    unmount();
    const onread = vi.fn();
    render(LiveControls, { scene, onread });
    await userEvent.click(screen.getByRole('button', { name: 'Read the current state' }));
    expect(onread).toHaveBeenCalledTimes(1);
  });

  it('has no axe findings', async () => {
    const { scene } = make();
    render(LiveControls, { scene, onread: () => {} });
    expect(await axeViolations()).toEqual([]);
  });
});

describe('LiveRegion', () => {
  it('is one polite status that says what the announcer hands it, and nothing else', async () => {
    const announcer = new Announcer(new FakeClock(1_800_000_000_000));
    render(LiveRegion, { announcer });
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toHaveAttribute('aria-atomic', 'true');
    expect(region).toHaveTextContent('');
    announcer.settled('Ascendant 12 degrees Cancer 34 minutes');
    expect(await screen.findByText('Ascendant 12 degrees Cancer 34 minutes')).toBeInTheDocument();
  });

  it('puts the same sentence in a new node when it is asked for again', async () => {
    const announcer = new Announcer(new FakeClock(1_800_000_000_000));
    render(LiveRegion, { announcer });
    announcer.read('Summary');
    const first = await screen.findByText('Summary');
    announcer.read('Summary');
    await vi.waitFor(() => expect(screen.getByText('Summary')).not.toBe(first));
  });

  it('has no axe findings', async () => {
    const announcer = new Announcer(new FakeClock(1_800_000_000_000));
    render(LiveRegion, { announcer });
    announcer.settled('Hello');
    expect(await axeViolations()).toEqual([]);
  });
});

describe('ReduceMotionSwitch', () => {
  function motionWith(os: boolean) {
    return createMotion(
      () =>
        ({
          matches: os,
          addEventListener() {},
          removeEventListener() {},
        }) as unknown as MediaQueryList,
    );
  }

  it('starts where the system setting is and the lab switch wins in either direction', async () => {
    const motion = motionWith(true);
    render(ReduceMotionSwitch, { motion });
    const sw = screen.getByRole('switch', { name: 'Reduce motion' });
    expect(sw).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(sw);
    expect(motion.reduced).toBe(false);
    expect(motion.lab).toBe(false);
    expect(sw).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(sw);
    expect(motion.reduced).toBe(true);
  });

  it('turns motion reduction on when the system allows motion', async () => {
    const motion = motionWith(false);
    render(ReduceMotionSwitch, { motion });
    await userEvent.click(screen.getByRole('switch', { name: 'Reduce motion' }));
    expect(motion.reduced).toBe(true);
  });

  it('explains itself and has no axe findings', async () => {
    render(ReduceMotionSwitch, { motion: motionWith(false) });
    expect(
      screen.getByText(
        'Changes apply at once, with no sweeps or fades. This switch overrides the system setting in either direction.',
      ),
    ).toBeVisible();
    expect(await axeViolations()).toEqual([]);
  });
});
