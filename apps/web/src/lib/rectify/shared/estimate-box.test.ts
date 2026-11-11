import type { Estimate } from '@seshatlas/core';
import { render, screen } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import { estimateOf } from '../run/run.fixtures.js';
import EstimateBox from './EstimateBox.svelte';

beforeAll(async () => {
  await loadArea('rectify');
});
afterEach(() => {
  i18n.locale = 'en';
});

const SECOND = 1000;
const of = (low_ms: number, high_ms: number, over: Partial<Estimate> = {}): Estimate => ({
  ...estimateOf('run', 'browser-worker'),
  low_ms,
  high_ms,
  ...over,
});

describe('EstimateBox', () => {
  it.each([
    [of(10, 400), 'Estimated time in this browser: under a second.'],
    [of(1500, 6200), 'Estimated time in this browser: about 1 to 7 seconds.'],
    [of(600, 1000), 'Estimated time in this browser: about 1 second.'],
    [of(90 * SECOND, 4 * 60 * SECOND), 'Estimated time in this browser: about 1 to 4 minutes.'],
    [
      of(3 * 3_600_000, 6 * 3_600_000, { runner: 'server' }),
      'Estimated time on the server: about 3 to 6 hours.',
    ],
  ])('words the range of %#', (estimate, line) => {
    render(EstimateBox, { estimate });
    expect(screen.getByText(line)).toBeVisible();
  });

  it('says so when nothing is estimated yet, and marks itself busy while it is made again', () => {
    const { container } = render(EstimateBox, { estimate: null, busy: true });
    expect(screen.getByText('No estimate yet.')).toBeVisible();
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('lists the notes that make a search larger, as plain facts', async () => {
    const { container } = render(EstimateBox, {
      estimate: of(1000, 2000, { notes: ['range_over_confirm', 'many_variants', 'no_range'] }),
    });
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toHaveLength(3);
    expect(items[0]).toContain('longer than 60 years');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('reads in Chinese', async () => {
    i18n.locale = 'zh-CN';
    const { container } = render(EstimateBox, { estimate: of(1500, 6200, { notes: ['soft_on'] }) });
    expect(screen.getByText('预计耗时（在此浏览器）：约 1 到 7 秒。')).toBeVisible();
    expect(await axeViolations(container)).toEqual([]);
  });
});
