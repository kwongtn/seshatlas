import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { i18n } from '../i18n/index.svelte.js';
import { ichingData } from './iching-fixture.js';
import RegroupPanel from './RegroupPanel.svelte';

const panel = (lines: number[]) =>
  render(RegroupPanel, { lines, methodData: ichingData, chain: ['en'] });
const open = () => userEvent.click(screen.getByText('Regrouped halves (半相重组)'));
const numbers = () =>
  screen
    .getAllByRole('listitem')
    .map((li) => [li.querySelector('.pair')?.textContent, li.querySelector('strong')?.textContent]);

afterEach(() => {
  i18n.locale = 'en';
  delete document.documentElement.dataset.theme;
});

describe('RegroupPanel', () => {
  it('shows six hexagrams for the changing half, with no choice, closed until opened', async () => {
    const { container } = panel([7, 7, 8, 7, 7, 6]);
    const details = container.querySelector('details');
    expect(details).not.toHaveAttribute('open');
    await open();
    expect(details).toHaveAttribute('open');
    expect(screen.getByRole('region', { name: 'Regrouped halves (半相重组)' })).toBeVisible();
    expect(numbers()).toEqual(
      [
        ['12', 28],
        ['21', 61],
        ['13', 43],
        ['31', 10],
        ['23', 9],
        ['32', 44],
      ].map(([p, n]) => [p, `Hexagram ${n}`]),
    );
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('asks for the half when both change, and picks none itself', async () => {
    panel([7, 9, 8, 7, 6, 8]);
    await open();
    expect(screen.getByText(/choose the half to regroup/)).toBeInTheDocument();
    expect(screen.queryAllByRole('listitem')).toEqual([]);
    for (const r of screen.getAllByRole('radio')) expect(r).not.toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Upper half' }));
    expect(numbers()).toHaveLength(6);
    expect(screen.getByRole('radio', { name: 'Upper half' })).toBeChecked();
    expect(screen.queryByText(/choose the half to regroup/)).toBeNull();
  });

  it('is absent without a changing line', () => {
    const { container } = panel([7, 7, 8, 7, 7, 8]);
    expect(container.textContent).toBe('');
  });

  // Colour contrast is checked in tokens.test.ts; jsdom cannot.
  for (const locale of ['en', 'zh-CN'] as const)
    for (const theme of ['light', 'dark'])
      it(`is axe clean in ${locale}, ${theme}`, async () => {
        i18n.locale = locale;
        document.documentElement.dataset.theme = theme;
        const { container } = panel([7, 7, 8, 7, 7, 6]);
        expect(await axeViolations(container)).toEqual([]);
        const both = panel([7, 9, 8, 7, 6, 8]);
        expect(await axeViolations(both.container)).toEqual([]);
        for (const d of document.querySelectorAll('details')) d.open = true;
        expect(await axeViolations(both.container)).toEqual([]);
        expect(await axeViolations(container)).toEqual([]);
      });
});
