// The personal year, month and day panel of the Numerology tab (MM.3c, SPEC 12.15): worked out on the page by core's pure
// `numerologyCycles` from the birth month and day of the entity (in the birth's own zone) and a date the person types. The field starts
// empty with no default, no placeholder, no "today" button and no date picker; a valid date shows three numbers, a bad one an error and
// no number; nothing is sent, stored or kept when the person leaves the entity.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type EntityView, numerologyCycles } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { entityView } from '../entities/test-fixtures.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import NumerologyCyclesPanel from './NumerologyCyclesPanel.svelte';

const born = (datetime: string, tz: string): EntityView =>
  entityView({ birth: { datetime, tz, time_known: 'exact' } });
const field = () => screen.getByRole('textbox', { name: 'Date' });
const numbers = () =>
  Array.from(document.querySelectorAll('table[data-table="cycles"] tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent?.trim()),
  );

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(async () => {
  await setUiLocale('en');
});

describe('the personal year, month and day panel', () => {
  it('starts with an empty field that has no placeholder, no default, no "today" button and no date picker, and shows no number', async () => {
    const api = installFakeApi({});
    render(NumerologyCyclesPanel, { entity: entityView(), masters: [] });
    expect(field()).toHaveValue('');
    expect(field()).not.toHaveAttribute('placeholder');
    expect(field()).not.toHaveAttribute('type', 'date');
    expect(field()).toHaveAccessibleDescription(/Type a date as YYYY-MM-DD\. There is no default/);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    expect(
      screen.getByRole('heading', { name: 'Personal year, month and day' }),
    ).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the three numbers, one to a cell, for a date typed (born 2025-07-25, read for 2026-06-15: 7 + 7 + 1 = 15 = 6; 6 + 6 = 12 = 3; 3 + 6 = 9: computed, not a published value)', async () => {
    const api = installFakeApi({});
    render(NumerologyCyclesPanel, { entity: entityView(), masters: [] });
    await userEvent.setup({ delay: null }).type(field(), '2026-06-15');
    await screen.findByRole('table', { name: 'Personal year, month and day' });
    expect(numbers()).toEqual([
      ['Personal year', '6'],
      ['Personal month', '3'],
      ['Personal day', '9'],
    ]);
    // The same numbers as core's function gives for the month and the day of the birth.
    expect(numerologyCycles(7, 25, { y: 2026, m: 6, d: 15 })).toEqual({
      year: 6,
      month: 3,
      day: 9,
    });
    // Nothing was asked of the server, and nothing was stored.
    expect(api.calls).toHaveLength(0);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(await axeViolations()).toEqual([]);
  });

  it('keeps a master number only when the school keeps one for the cycles (the payload lists them): born 4 February, read for 2021-03-01, 2 + 4 + 5 = 11 (computed, not a published value)', async () => {
    expect(numerologyCycles(2, 4, { y: 2021, m: 3, d: 1 }, [11, 22])).toMatchObject({ year: 11 });
    expect(numerologyCycles(2, 4, { y: 2021, m: 3, d: 1 }, [])).toMatchObject({ year: 2 });
    installFakeApi({});
    const entity = born('1990-02-04T09:00:00+08:00', 'Asia/Kuala_Lumpur');
    const user = userEvent.setup({ delay: null });
    const on = render(NumerologyCyclesPanel, { entity, masters: [11, 22] });
    await user.type(field(), '2021-03-01');
    await screen.findByRole('table');
    expect(numbers()[0]).toEqual(['Personal year', '11']);
    on.unmount();
    render(NumerologyCyclesPanel, { entity, masters: [] });
    await user.type(field(), '2021-03-01');
    await screen.findByRole('table');
    expect(numbers()[0]).toEqual(['Personal year', '2']);
  });

  it.each([
    ['2026-02-30', 'a date that is not on the calendar'],
    ['2026-6-1', 'a date without its zeros'],
    ['26-06-15', 'a year of two digits'],
    ['tomorrow', 'a word'],
  ])('says what to type for %s (%s), shows no number and sends nothing', async (typed) => {
    const api = installFakeApi({});
    render(NumerologyCyclesPanel, { entity: entityView(), masters: [] });
    const user = userEvent.setup({ delay: null });
    await user.type(field(), typed);
    await user.tab();
    expect(await screen.findByText('Type a real date as YYYY-MM-DD.')).toBeInTheDocument();
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('table')).toBeNull();
    expect(api.calls).toHaveLength(0);
    expect(await axeViolations()).toEqual([]);
  });

  it('does not call a half-typed date an error until the field is left or it has the length of a date', async () => {
    installFakeApi({});
    render(NumerologyCyclesPanel, { entity: entityView(), masters: [] });
    const user = userEvent.setup({ delay: null });
    await user.type(field(), '2026-06');
    expect(screen.queryByText('Type a real date as YYYY-MM-DD.')).toBeNull();
    await user.type(field(), '-1');
    await user.tab();
    expect(screen.getByText('Type a real date as YYYY-MM-DD.')).toBeInTheDocument();
    await user.clear(field());
    expect(screen.queryByText('Type a real date as YYYY-MM-DD.')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it("reads the month and day of the birth in the birth's own zone, one zone east and one west of UTC (computed, not a published value)", async () => {
    installFakeApi({});
    const user = userEvent.setup({ delay: null });
    // East: 1990-04-01 00:30 in Tokyo is 1990-03-31 15:30 in UTC. The birth month and day are 4 and 1: 4 + 1 + 1 (2026) = 6.
    const east = born('1990-04-01T00:30:00+09:00', 'Asia/Tokyo');
    const a = render(NumerologyCyclesPanel, { entity: east, masters: [] });
    await user.type(field(), '2026-06-15');
    await screen.findByRole('table');
    expect(numbers()[0]).toEqual(['Personal year', '6']);
    a.unmount();
    // West: 1990-03-31 23:30 in Los Angeles is 1990-04-01 07:30 in UTC. The birth month and day are 3 and 31: 3 + 4 + 1 = 8.
    const west = born('1990-03-31T23:30:00-08:00', 'America/Los_Angeles');
    render(NumerologyCyclesPanel, { entity: west, masters: [] });
    await user.type(field(), '2026-06-15');
    await screen.findByRole('table');
    expect(numbers()[0]).toEqual(['Personal year', '8']);
  });

  it('is cleared when the person leaves the entity: another entity gets an empty field and no number', async () => {
    installFakeApi({});
    const first = entityView();
    const second = born('1988-12-02T10:00:00+08:00', 'Asia/Kuala_Lumpur');
    const view = render(NumerologyCyclesPanel, { entity: first, masters: [] });
    const user = userEvent.setup({ delay: null });
    await user.type(field(), '2026-06-15');
    await screen.findByRole('table');
    await view.rerender({
      entity: { ...second, id: '0192f3b2-7c1e-7e00-8000-000000000002' },
      masters: [],
    });
    expect(field()).toHaveValue('');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('is written in zh-CN', async () => {
    installFakeApi({});
    await setUiLocale('zh-CN');
    render(NumerologyCyclesPanel, { entity: entityView(), masters: [] });
    const date = screen.getByRole('textbox', { name: '日期' });
    expect(date).toHaveAccessibleDescription(/按 YYYY-MM-DD 输入日期。没有默认值/);
    await userEvent.setup({ delay: null }).type(date, '2026-06-15');
    const table = await screen.findByRole('table', { name: '个人年、个人月和个人日' });
    expect(within(table).getByRole('rowheader', { name: '个人年' })).toBeInTheDocument();
    expect(table.textContent).not.toContain('会');
  });

  it('has no clock, no storage, no network, no placeholder and no date input in its code', () => {
    const src = readFileSync(join(import.meta.dirname, 'NumerologyCyclesPanel.svelte'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    expect(src).not.toMatch(
      /new Date|Date\.now|Math\.random|localStorage|sessionStorage|indexedDB|fetch\(|call\(|placeholder|type="date"|goto\(|history\./,
    );
  });
});
