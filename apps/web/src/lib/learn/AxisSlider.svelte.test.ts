// AxisSlider: keyboard (Arrow, Page Up and Page Down, Home and End, never the browser's 10% jump), the typed twin and its
// refusals, the step buttons, play, aria-valuetext, ticks, and axe. Dragging is not needed for anything here.
import { fireEvent, render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { i18n, loadArea } from '../i18n/index.svelte.js';
import AxisSlider from './AxisSlider.svelte';
import {
  dayNumber,
  formatIsoDate,
  formatTimeOfDay,
  parseIsoDate,
  parseTimeOfDay,
} from './axis-format.js';

beforeAll(() => loadArea('learn'));
afterEach(() => {
  i18n.locale = 'en';
});

const LAT = {
  name: 'Latitude',
  unit: 'degrees',
  value: 51.5,
  min: -90,
  max: 90,
  step: 0.1,
  pageStep: 1,
} as const;
const range = () => screen.getByRole('slider') as HTMLInputElement;
const twin = () => screen.getByRole('textbox') as HTMLInputElement;

describe('names, values and help', () => {
  it('names the slider from the catalog with the unit and the bounds, and says the value in words', () => {
    render(AxisSlider, { ...LAT, valueText: (v: number) => `${v} degrees north` });
    expect(range()).toHaveAccessibleName('Latitude, in degrees, from -90 to 90');
    expect(range()).toHaveAttribute('aria-valuetext', '51.5 degrees north');
    expect(range()).toHaveAttribute('min', '-90');
    expect(range()).toHaveAttribute('max', '90');
    expect(range()).toHaveAttribute('step', '0.1');
    expect(range().value).toBe('51.5');
  });

  it('without a unit the name still carries the bounds', () => {
    const { unit: _unit, ...plain } = LAT;
    render(AxisSlider, plain);
    expect(range()).toHaveAccessibleName('Latitude, from -90 to 90');
  });

  it('states the keys in visible help linked to the slider', () => {
    render(AxisSlider, { ...LAT, stepText: '0.1 degree', pageText: '1 degree' });
    const help = screen.getByText(/Arrow keys change the value by 0.1 degree/);
    expect(help).toBeVisible();
    expect(help).toHaveTextContent(
      'Page Up and Page Down change it by 1 degree. Home and End go to the ends of the range.',
    );
    expect(range()).toHaveAccessibleDescription(help.textContent ?? '');
  });

  it('the help can be left to the lab, which then passes the id of its own', () => {
    render(AxisSlider, { ...LAT, help: false, describedby: 'lab-keys' });
    expect(screen.queryByText(/Arrow keys/)).toBeNull();
    expect(range()).toHaveAttribute('aria-describedby', 'lab-keys');
  });

  it('is written in zh-CN', () => {
    i18n.locale = 'zh-CN';
    render(AxisSlider, { ...LAT, name: '纬度', unit: '度' });
    expect(range()).toHaveAccessibleName('纬度，单位度，范围 -90 至 90');
    expect(screen.getByText(/方向键每次改变/)).toBeVisible();
  });
});

describe('the keyboard', () => {
  async function pressed(keys: string, props: Record<string, unknown> = {}) {
    const onchange = vi.fn();
    const ongrab = vi.fn();
    render(AxisSlider, { ...LAT, onchange, ongrab, ...props });
    range().focus();
    await userEvent.keyboard(keys);
    return { onchange, ongrab };
  }

  it('Arrow keys move one unit, in both directions', async () => {
    const { onchange } = await pressed(
      '{ArrowRight}{ArrowUp}{ArrowUp}{ArrowLeft}{ArrowDown}{ArrowDown}',
    );
    expect(onchange.mock.calls.map((c) => c[0])).toEqual([51.6, 51.7, 51.8, 51.7, 51.6, 51.5]);
    expect(range().value).toBe('51.5');
  });

  it('a step of 0.1 does not drift (0.1 + 0.2 is 0.3)', async () => {
    const { onchange } = await pressed('{ArrowRight}{ArrowRight}{ArrowRight}', { value: 0 });
    expect(onchange.mock.calls.map((c) => c[0])).toEqual([0.1, 0.2, 0.3]);
  });

  it('Page Up and Page Down move the next larger unit', async () => {
    const { onchange } = await pressed('{PageUp}{PageUp}{PageDown}');
    expect(onchange.mock.calls.map((c) => c[0])).toEqual([52.5, 53.5, 52.5]);
  });

  it('Home and End go to the ends of the range', async () => {
    const { onchange } = await pressed('{End}{Home}');
    expect(onchange.mock.calls.map((c) => c[0])).toEqual([90, -90]);
  });

  it('stops at the ends and says nothing when nothing moved', async () => {
    const { onchange } = await pressed('{End}{ArrowRight}{PageUp}{End}', { value: 89.9 });
    expect(onchange.mock.calls.map((c) => c[0])).toEqual([90]);
    expect(range().value).toBe('90');
  });

  /** Dispatches a key and says whether the browser may still act on it (false: the handler consumed it). */
  const key = (init: KeyboardEventInit & { key: string }) =>
    range().dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }),
    );

  it("replaces the browser's own jump: the keys are consumed", () => {
    render(AxisSlider, LAT);
    for (const name of [
      'ArrowRight',
      'ArrowLeft',
      'ArrowUp',
      'ArrowDown',
      'PageUp',
      'PageDown',
      'Home',
      'End',
    ])
      expect(key({ key: name }), name).toBe(false);
    expect(key({ key: 'a' })).toBe(true);
    expect(key({ key: 'Tab' })).toBe(true);
  });

  it('leaves Ctrl, Alt and Meta combinations to the browser', () => {
    const onchange = vi.fn();
    render(AxisSlider, { ...LAT, onchange });
    for (const mod of ['ctrlKey', 'altKey', 'metaKey'] as const)
      for (const name of ['ArrowRight', 'Home', 'End', 'PageUp'])
        expect(key({ key: name, [mod]: true }), `${mod} ${name}`).toBe(true);
    expect(onchange).not.toHaveBeenCalled();
  });

  it('every key counts as taking hold of the control, even at the end of the range', async () => {
    const { ongrab } = await pressed('{ArrowRight}{End}{End}');
    expect(ongrab).toHaveBeenCalledTimes(3);
  });

  it("a held key repeats one unit each time (no acceleration to the browser's 10%)", async () => {
    const { onchange } = await pressed('{ArrowRight>5/}');
    expect(onchange.mock.calls.at(-1)?.[0]).toBeCloseTo(52.0, 5);
  });

  it('the native input event (a drag or a touch) is a change too', async () => {
    const onchange = vi.fn();
    const ongrab = vi.fn();
    render(AxisSlider, { ...LAT, onchange, ongrab });
    await fireEvent.input(range(), { target: { value: '40.2' } });
    expect(onchange).toHaveBeenCalledExactlyOnceWith(40.2);
    expect(ongrab).toHaveBeenCalledTimes(1);
  });
});

describe('the step buttons', () => {
  it('are named with the step, move one unit, and keep focus at the ends', async () => {
    const onchange = vi.fn();
    render(AxisSlider, { ...LAT, value: -89.9, onchange, stepText: '0.1 degree' });
    const minus = screen.getByRole('button', { name: 'Decrease Latitude by 0.1 degree' });
    const plus = screen.getByRole('button', { name: 'Increase Latitude by 0.1 degree' });
    await userEvent.click(plus);
    expect(onchange).toHaveBeenLastCalledWith(-89.8);
    await userEvent.click(minus);
    await userEvent.click(minus);
    expect(onchange).toHaveBeenLastCalledWith(-90);
    expect(minus).toHaveAttribute('aria-disabled', 'true');
    minus.focus();
    await userEvent.click(minus); // aria-disabled, not disabled: nothing moves and the focus stays
    expect(minus).toHaveFocus();
    expect(onchange).toHaveBeenCalledTimes(3);
  });

  it('can be reached and used with the keyboard alone', async () => {
    const onchange = vi.fn();
    render(AxisSlider, { ...LAT, onchange });
    await userEvent.tab();
    expect(screen.getByRole('button', { name: /^Decrease Latitude/ })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onchange).toHaveBeenLastCalledWith(51.4);
    await userEvent.tab();
    expect(range()).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: /^Increase Latitude/ })).toHaveFocus();
    await userEvent.keyboard(' ');
    expect(onchange).toHaveBeenLastCalledWith(51.5);
  });

  it('count as taking hold of the control', async () => {
    const ongrab = vi.fn();
    render(AxisSlider, { ...LAT, ongrab });
    await userEvent.click(screen.getByRole('button', { name: /^Increase Latitude/ }));
    expect(ongrab).toHaveBeenCalledTimes(1);
  });
});

describe('the typed twin', () => {
  it('shows the value and takes a typed one on Enter', async () => {
    const onchange = vi.fn();
    const ongrab = vi.fn();
    render(AxisSlider, { ...LAT, onchange, ongrab });
    expect(twin()).toHaveValue('51.5');
    expect(twin()).toHaveAccessibleName('Latitude: type a value');
    await userEvent.clear(twin());
    await userEvent.type(twin(), '12.25{Enter}');
    expect(onchange).toHaveBeenLastCalledWith(12.25);
    expect(range().value).toBe('12.25');
    expect(ongrab).toHaveBeenCalled();
  });

  it('takes a typed value on change (leaving the field) and reads a comma and a Unicode minus', async () => {
    const onchange = vi.fn();
    render(AxisSlider, { ...LAT, onchange });
    await userEvent.clear(twin());
    await userEvent.type(twin(), '−33,5');
    await userEvent.tab();
    expect(onchange).toHaveBeenLastCalledWith(-33.5);
  });

  it('a value outside the range is refused in words, and nothing moves', async () => {
    const onchange = vi.fn();
    render(AxisSlider, { ...LAT, onchange });
    await userEvent.clear(twin());
    await userEvent.type(twin(), '95{Enter}');
    expect(onchange).not.toHaveBeenCalled();
    expect(range().value).toBe('51.5');
    expect(twin()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Enter a value from -90 to 90.')).toBeVisible();
    expect(twin()).toHaveAccessibleDescription('Enter a value from -90 to 90.');
    expect(twin()).toHaveValue('95'); // the text stays to be fixed
  });

  it.each(['abc', '', '1e3', '51.5N', '--1'])(
    '%j cannot be read: refused in words, nothing moves',
    async (bad) => {
      const onchange = vi.fn();
      render(AxisSlider, { ...LAT, onchange });
      await userEvent.clear(twin());
      if (bad) await userEvent.type(twin(), `${bad}{Enter}`);
      else await userEvent.type(twin(), '{Enter}');
      expect(onchange).not.toHaveBeenCalled();
      expect(twin()).toHaveAttribute('aria-invalid', 'true');
      expect(
        screen.getByText('That could not be read. Enter a value from -90 to 90.'),
      ).toBeVisible();
    },
  );

  it('the refusal goes away with a good value, and the edges are allowed', async () => {
    const onchange = vi.fn();
    render(AxisSlider, { ...LAT, onchange });
    await userEvent.clear(twin());
    await userEvent.type(twin(), '91{Enter}');
    expect(twin()).toHaveAttribute('aria-invalid', 'true');
    await userEvent.clear(twin());
    await userEvent.type(twin(), '90{Enter}');
    expect(twin()).not.toHaveAttribute('aria-invalid');
    expect(onchange).toHaveBeenLastCalledWith(90);
    await userEvent.clear(twin());
    await userEvent.type(twin(), '-90{Enter}');
    expect(onchange).toHaveBeenLastCalledWith(-90);
  });

  it('typing the value it already has clears an old refusal', async () => {
    render(AxisSlider, LAT);
    await userEvent.clear(twin());
    await userEvent.type(twin(), 'x{Enter}');
    expect(twin()).toHaveAttribute('aria-invalid', 'true');
    await userEvent.clear(twin());
    await userEvent.type(twin(), '51.5{Enter}');
    expect(twin()).not.toHaveAttribute('aria-invalid');
    expect(twin()).toHaveValue('51.5');
  });

  it('follows the slider: the text and the refusal are reset when the value moves', async () => {
    render(AxisSlider, LAT);
    await userEvent.clear(twin());
    await userEvent.type(twin(), 'zzz{Enter}');
    expect(twin()).toHaveAttribute('aria-invalid', 'true');
    range().focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(twin()).toHaveValue('51.6');
    expect(twin()).not.toHaveAttribute('aria-invalid');
  });

  it('keeps the typed precision the unit grid would round away', async () => {
    const onchange = vi.fn();
    render(AxisSlider, { ...LAT, onchange });
    await userEvent.clear(twin());
    await userEvent.type(twin(), '51.5074{Enter}');
    expect(onchange).toHaveBeenLastCalledWith(51.5074);
  });

  it('asks a phone for a keyboard that has a minus sign where the range is negative', () => {
    const { unmount } = render(AxisSlider, LAT);
    expect(twin()).toHaveAttribute('inputmode', 'text');
    unmount();
    render(AxisSlider, { ...LAT, min: 0, value: 5 });
    expect(twin()).toHaveAttribute('inputmode', 'decimal');
  });
});

describe('date and time twins', () => {
  it('a date twin is a native date field in ISO form', async () => {
    const onchange = vi.fn();
    const day = dayNumber(1995, 3, 2);
    const { container } = render(AxisSlider, {
      name: 'Date',
      value: day,
      min: dayNumber(1800, 1, 1),
      max: dayNumber(2399, 12, 31),
      step: 1,
      pageStep: 30,
      unit: 'days',
      stepText: '1 day',
      pageText: '30 days',
      twin: 'date',
      format: formatIsoDate,
      parse: parseIsoDate,
      valueText: (v: number) => `${formatIsoDate(v)}, a date`,
      onchange,
    });
    const field = container.querySelector('input[type="date"]') as HTMLInputElement;
    expect(field).toHaveValue('1995-03-02');
    expect(field).toHaveAttribute('min', '1800-01-01');
    expect(field).toHaveAttribute('max', '2399-12-31');
    expect(range()).toHaveAttribute('aria-valuetext', '1995-03-02, a date');
    await fireEvent.input(field, { target: { value: '2024-02-29' } });
    await fireEvent.change(field);
    expect(onchange).toHaveBeenLastCalledWith(dayNumber(2024, 2, 29));
    range().focus();
    await userEvent.keyboard('{PageDown}');
    expect(onchange).toHaveBeenLastCalledWith(dayNumber(2024, 2, 29) - 30);
    await userEvent.keyboard('{ArrowRight}');
    expect(field).toHaveValue('2024-01-31');
  });

  it('a date outside the range is refused', async () => {
    const onchange = vi.fn();
    const { container } = render(AxisSlider, {
      name: 'Date',
      value: dayNumber(2000, 1, 1),
      min: dayNumber(1800, 1, 1),
      max: dayNumber(2399, 12, 31),
      step: 1,
      pageStep: 30,
      twin: 'date',
      format: formatIsoDate,
      parse: parseIsoDate,
      onchange,
    });
    const field = container.querySelector('input[type="date"]') as HTMLInputElement;
    await fireEvent.input(field, { target: { value: '2500-01-01' } });
    await fireEvent.change(field);
    expect(onchange).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a value from 1800-01-01 to 2399-12-31.')).toBeVisible();
  });

  it('a time twin counts minutes, with Page Up as an hour', async () => {
    const onchange = vi.fn();
    const { container } = render(AxisSlider, {
      name: 'Time of day',
      value: 14 * 60 + 35,
      min: 0,
      max: 24 * 60 - 1,
      step: 1,
      pageStep: 60,
      twin: 'time',
      format: (v: number) => formatTimeOfDay(v),
      parse: (s: string) => parseTimeOfDay(s),
      onchange,
    });
    const field = container.querySelector('input[type="time"]') as HTMLInputElement;
    expect(field).toHaveValue('14:35');
    range().focus();
    await userEvent.keyboard('{PageUp}');
    expect(field).toHaveValue('15:35');
    await userEvent.keyboard('{End}');
    expect(field).toHaveValue('23:59');
  });
});

describe('play', () => {
  it('is a text button that turns into Pause, and says so when pressed', async () => {
    const onplaychange = vi.fn();
    const ongrab = vi.fn();
    render(AxisSlider, { ...LAT, playable: true, onplaychange, ongrab });
    const play = screen.getByRole('button', { name: 'Play Latitude' });
    expect(play).toHaveTextContent('Play');
    await userEvent.click(play);
    expect(onplaychange).toHaveBeenLastCalledWith(true);
    expect(ongrab).toHaveBeenCalledTimes(1);
    const pause = screen.getByRole('button', { name: 'Pause Latitude' });
    expect(pause).toHaveTextContent('Pause');
    await userEvent.click(pause);
    expect(onplaychange).toHaveBeenLastCalledWith(false);
  });

  it('is not shown unless asked for', () => {
    render(AxisSlider, LAT);
    expect(screen.queryByRole('button', { name: /^Play/ })).toBeNull();
  });

  it('does not start at the end of the range, and stops by itself on reaching it', async () => {
    const onplaychange = vi.fn();
    render(AxisSlider, { ...LAT, value: 89.9, playable: true, playing: true, onplaychange });
    range().focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onplaychange).toHaveBeenLastCalledWith(false);
    const play = screen.getByRole('button', { name: 'Play Latitude' });
    expect(play).toHaveAttribute('aria-disabled', 'true');
    onplaychange.mockClear();
    await userEvent.click(play);
    expect(onplaychange).not.toHaveBeenCalled();
  });
});

describe('ticks and a disabled slider', () => {
  it('ticks go in a datalist', () => {
    const { container } = render(AxisSlider, {
      ...LAT,
      ticks: [
        { value: -90, label: '90 S' },
        { value: 0, label: 'Equator' },
        { value: 90, label: '90 N' },
      ],
    });
    const list = container.querySelector('datalist') as HTMLDataListElement;
    expect(range()).toHaveAttribute('list', list.id);
    expect([...list.options].map((o) => [o.value, o.label])).toEqual([
      ['-90', '90 S'],
      ['0', 'Equator'],
      ['90', '90 N'],
    ]);
  });

  it('no ticks, no list', () => {
    const { container } = render(AxisSlider, LAT);
    expect(container.querySelector('datalist')).toBeNull();
    expect(range()).not.toHaveAttribute('list');
  });

  it('disabled: nothing moves', async () => {
    const onchange = vi.fn();
    render(AxisSlider, { ...LAT, disabled: true, onchange });
    expect(range()).toBeDisabled();
    expect(twin()).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: /^Increase Latitude/ }));
    expect(onchange).not.toHaveBeenCalled();
  });
});

describe('accessibility', () => {
  it('has no axe findings, in English and in Chinese, with every part switched on', async () => {
    const { unmount } = render(AxisSlider, {
      ...LAT,
      playable: true,
      ticks: [{ value: 0, label: 'Equator' }],
    });
    expect(await axeViolations()).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    render(AxisSlider, { ...LAT, name: '纬度', unit: '度', playable: true });
    expect(await axeViolations()).toEqual([]);
  });

  it('has none with a refusal showing', async () => {
    render(AxisSlider, LAT);
    await userEvent.clear(twin());
    await userEvent.type(twin(), '999{Enter}');
    expect(await axeViolations()).toEqual([]);
  });
});
