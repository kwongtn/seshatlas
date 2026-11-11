import { AppError, type Measure } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import CaveatNote from './CaveatNote.svelte';
import Meter from './Meter.svelte';
import SavedStatus from './SavedStatus.svelte';

beforeAll(async () => {
  await loadArea('rectify');
});
afterEach(() => {
  i18n.locale = 'en';
});

const HOUR = 3_600_000;
const measure = (windows: number, days: number, hours: number): Measure => ({
  total_ms: days * hours * HOUR,
  windows,
  days,
  hours_per_day: hours,
});

describe('SavedStatus', () => {
  it('says nothing while idle, and only "Saved" in its status region', async () => {
    const { container, rerender } = render(SavedStatus, { status: 'idle' });
    const region = screen.getByRole('status');
    expect(region).toHaveTextContent('');

    await rerender({ status: 'saved' });
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('draws "Saving…" while an edit waits or is out, without announcing it', async () => {
    const { container, rerender } = render(SavedStatus, { status: 'dirty' });
    expect(screen.getByText('Saving…')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByText('Saving…').closest('[aria-hidden="true"]')).not.toBeNull();
    await rerender({ status: 'saving' });
    expect(screen.getByText('Saving…')).toBeVisible();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('a failure is an alert that keeps the typed value and offers Try again', async () => {
    const onretry = vi.fn();
    const { container } = render(SavedStatus, {
      status: 'failed',
      error: new AppError('NETWORK_ERROR'),
      onretry,
    });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Not saved. What you typed is still on this page.');
    expect(await axeViolations(container)).toEqual([]);
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(onretry).toHaveBeenCalledTimes(1);
  });

  it('has Chinese text in zh-CN', async () => {
    i18n.locale = 'zh-CN';
    render(SavedStatus, { status: 'saved' });
    expect(screen.getByRole('status')).toHaveTextContent('已保存');
  });
});

describe('Meter', () => {
  it('says nothing has been computed before a first result', async () => {
    const { container } = render(Meter, { before: null });
    expect(screen.getByRole('group', { name: 'Feasible time' })).toHaveTextContent(
      'Nothing has been computed yet.',
    );
    expect(await axeViolations(container)).toEqual([]);
  });

  it('shows the figures of "before" alone while the new measure is not computed', () => {
    render(Meter, { before: measure(4320, 52, 24) });
    expect(screen.getByRole('group').textContent).toContain('4,320 windows · 52 days · 24 h a day');
  });

  it('gives a screen reader one sentence with the numbers, and hides the picture', async () => {
    const { container } = render(Meter, {
      before: measure(4320, 52, 24),
      after: measure(180, 9, 6),
    });
    const group = screen.getByRole('group', { name: 'Feasible time' });
    const spoken = group.querySelector('.visually-hidden');
    expect(spoken?.textContent).toBe(
      'From 4,320 windows, 52 days, 24 h a day, to 180 windows, 9 days, 6 h a day. About 4% of the time is left.',
    );
    const figures = group.querySelector('[aria-hidden="true"]');
    expect(figures?.textContent).toContain('180 windows · 9 days · 6 h a day');
    expect(group.querySelector<HTMLElement>('.fill')?.style.inlineSize).toBe('4.3%');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('names an empty result, and a sliver that rounds to zero', () => {
    const { unmount } = render(Meter, {
      before: measure(100, 10, 24),
      after: { total_ms: 0, windows: 0, days: 0, hours_per_day: 0 },
    });
    expect(screen.getByRole('group').textContent).toContain(
      'No time is left that fits all these answers.',
    );
    expect(screen.getByRole('group').querySelector<HTMLElement>('.fill')?.style.inlineSize).toBe(
      '0%',
    );
    unmount();

    render(Meter, {
      before: measure(100000, 365, 24),
      after: { total_ms: HOUR, windows: 1, days: 1, hours_per_day: 1 },
    });
    expect(screen.getByRole('group').textContent).toContain('Less than 1% of the time is left.');
    expect(screen.getByRole('group').querySelector<HTMLElement>('.fill')?.style.inlineSize).toBe(
      '2%',
    );
  });

  it('rounds the hours to one decimal and has Chinese text in zh-CN', () => {
    i18n.locale = 'zh-CN';
    render(Meter, { before: measure(2, 3, 5.25), after: measure(1, 1, 2) });
    const text = screen.getByRole('group').textContent ?? '';
    expect(text).toContain('每天 5.3 小时');
    expect(text).toContain('1 个时间窗');
  });
});

describe('CaveatNote', () => {
  it('states the limits: windows, place, memory and clock rules', async () => {
    const { container } = render(CaveatNote);
    const note = screen.getByRole('note', { name: 'What this can and cannot do' });
    expect(note).toHaveTextContent('lists windows of time, never one certain minute');
    expect(note).toHaveTextContent('It cannot find where someone was born');
    expect(note).toHaveTextContent('A wrong answer can remove the true time');
    expect(note).toHaveTextContent('Clock rules of the past differ by place and year');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('keeps the long part closed until asked', async () => {
    render(CaveatNote);
    const details = screen.getByText('More about the limits').closest('details');
    expect(details).not.toBeNull();
    expect(details?.open).toBe(false);
    await userEvent.click(screen.getByText('More about the limits'));
    expect(details?.open).toBe(true);
  });

  it('has Chinese text in zh-CN', () => {
    i18n.locale = 'zh-CN';
    render(CaveatNote);
    expect(screen.getByRole('note')).toHaveTextContent('绝不是唯一确定的某一分钟');
  });
});
