// The element and modality counts (ADR-0066, ADR-0069): a table with the numbers, a pip per body as the bar, counts only.
import type { WesternPayload } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import CountsTable from './CountsTable.svelte';
import { westernWithHouses } from './test-fixtures.js';

let payload: WesternPayload;
beforeAll(async () => {
  payload = await westernWithHouses();
});
beforeEach(() => setUiLocale('en'));

const SIGNS = [
  'aries',
  'taurus',
  'gemini',
  'cancer',
  'leo',
  'virgo',
  'libra',
  'scorpio',
  'sagittarius',
  'capricorn',
  'aquarius',
  'pisces',
];
const ELEMENTS = ['Fire', 'Earth', 'Air', 'Water'];
const MODES = ['Cardinal', 'Fixed', 'Mutable'];
const count = (name: string) => {
  const row = screen.getByRole('rowheader', { name }).closest('tr') as HTMLElement;
  return {
    n: Number(within(row).getByRole('cell').textContent?.trim().split(/\s/)[0]),
    pips: row.querySelectorAll('.pip').length,
  };
};

describe('CountsTable', () => {
  it('counts each natal body once by the element and the modality of its sign, hand-checked', () => {
    render(CountsTable, { payload });
    const bodies = (payload.natal as { bodies: { sign: string }[] }).bodies;
    const total = bodies.length;
    for (const [i, e] of ELEMENTS.entries())
      expect(count(e).n).toBe(bodies.filter((b) => SIGNS.indexOf(b.sign) % 4 === i).length);
    for (const [i, m] of MODES.entries())
      expect(count(m).n).toBe(bodies.filter((b) => SIGNS.indexOf(b.sign) % 3 === i).length);
    // Both groups add up to the bodies counted, and the caption says how many that is.
    expect(ELEMENTS.reduce((s, e) => s + count(e).n, 0)).toBe(total);
    expect(MODES.reduce((s, m) => s + count(m).n, 0)).toBe(total);
    expect(screen.getByRole('table')).toHaveAccessibleName(
      `Elements and modalities of the natal bodies (${total} counted)`,
    );
  });

  it('draws one pip per body as the bar, hidden from assistive technology; the number is its text twin', () => {
    const { container } = render(CountsTable, { payload });
    for (const name of [...ELEMENTS, ...MODES]) {
      const { n, pips } = count(name);
      expect(pips).toBe(n);
    }
    for (const bar of container.querySelectorAll('.bar'))
      expect(bar).toHaveAttribute('aria-hidden', 'true');
  });

  it('is counts only: no reading, no strong or weak', () => {
    const { container } = render(CountsTable, { payload });
    expect(container.textContent).not.toMatch(/strong|weak|dominant|lack|missing|balance/i);
  });

  it('draws nothing without a natal chart', () => {
    const none = { ...payload, natal: null } as WesternPayload;
    const { container } = render(CountsTable, { payload: none });
    expect(container.querySelector('table')).toBeNull();
  });

  it.each(['en', 'zh-CN', 'zh-TW'] as const)(
    'speaks %s and has no axe violations',
    async (locale) => {
      await setUiLocale(locale);
      render(CountsTable, { payload });
      if (locale === 'zh-CN') {
        expect(screen.getByRole('rowheader', { name: '火' })).toBeInTheDocument();
        expect(screen.getByRole('rowheader', { name: '本位' })).toBeInTheDocument();
      }
      expect(await axeViolations()).toEqual([]);
    },
  );
});
