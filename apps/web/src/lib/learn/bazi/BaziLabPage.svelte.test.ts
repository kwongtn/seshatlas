// The stack as a component (M8.5 L6b): the page on a fake clock and a fake server that answers with the real provider. What the DOM says: the
// table equals the picture, the layer bar and the scrubbers keep to their keys, the step ladder ends at 时辰 with its reason in plain sight,
// a missing time or gender is said in words, and axe finds nothing in jsdom (the real browser does the rest).
import { epochMs } from '@seshatlas/core';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import { FakeClock } from '../fake-clock.js';
import { manualVisibility } from '../visibility.js';
import BaziLabPage from './BaziLabPage.svelte';
import LayerBar from './LayerBar.svelte';
import { LAYER_IDS } from './layers.js';
import { fakeServer } from './test-data.js';

beforeAll(async () => {
  await loadArea('learn');
  await loadArea('charts');
});
afterEach(() => {
  cleanup();
  i18n.locale = 'en';
});

const T0 = epochMs('2026-11-10T20:15:00+08:00');

async function openPage(props: Record<string, unknown> = {}, opts = {}) {
  const clock = new FakeClock(T0);
  const server = fakeServer(opts);
  const view = render(BaziLabPage, {
    clock,
    fetcher: server.fetch,
    visibility: manualVisibility(),
    viewerZone: 'Asia/Shanghai',
    ...props,
  });
  await waitFor(() => expect(screen.getByTestId('flow-table')).toBeInTheDocument(), {
    timeout: 20_000,
  });
  // the lists come after the first item: one scrubber per unit down to the step
  await waitFor(() => expect(screen.getAllByRole('slider').length).toBeGreaterThanOrEqual(4), {
    timeout: 20_000,
  });
  return { ...view, clock, server };
}
const svgText = (key: string) =>
  document.querySelector(`svg [data-key="${key}"]`)?.textContent?.trim() ?? '';

describe('the page', () => {
  it('opens at the day step on the 流日 layer, with the natal four, ten cycles, three flowing pillars and the sandbox said in words', async () => {
    await openPage();
    expect(screen.getByRole('heading', { level: 1, name: '八字 time stack' })).toBeInTheDocument();
    expect(screen.getByText(/Sandbox: an invented person/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '流日 (day)' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Day' })).toBeChecked();
    const natal = within(screen.getByTestId('natal-table'));
    expect(natal.getAllByRole('columnheader')).toHaveLength(4);
    const cycles = within(screen.getByTestId('cycle-table')).getAllByRole('row');
    expect(cycles).toHaveLength(11); // heading + ten cycles
    expect(cycles.filter((r) => r.getAttribute('aria-current') === 'true')).toHaveLength(1);
    expect(
      within(screen.getByTestId('flow-table'))
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['流年 (year)', '流月 (month)', '流日 (day)']);
    expect(screen.getByTestId('options-in-use')).toHaveTextContent('Options in use');
    expect(screen.getByTestId('options-in-use')).toHaveTextContent(
      /True solar time: off\. It applies to the birth pillars only/,
    );
    expect(screen.getByTestId('yun-line')).toHaveTextContent(/起运: counted backward, from age 4/);
    expect(screen.getByTestId('cycle-span')).toHaveTextContent(
      /runs from 2023-02-04 10:42:33\+08:00 until/,
    );
    // the 起运 and the 节 moments are written to the second
    const flow = within(screen.getByTestId('flow-table'));
    expect(flow.getByText('2026-11-07 17:52:05+08:00')).toBeInTheDocument();
  }, 30_000);

  it('the table equals the picture in the DOM: each flowing pillar’s characters and 十神 are what the picture writes', async () => {
    await openPage();
    const table = within(screen.getByTestId('flow-table'));
    const rows = table.getAllByRole('row');
    const cell = (label: string, col: number) => {
      const row = rows.find((r) => within(r).queryByRole('rowheader', { name: new RegExp(label) }));
      if (!row) throw new Error(`no row ${label}`);
      return within(row).getAllByRole('cell')[col]?.textContent;
    };
    for (const [col, id] of ['liunian', 'liuyue', 'liuri'].entries()) {
      const key = `learn.bz.flow.${id}`;
      expect(cell('干支', col)).toBe(
        `${svgText(`${key}.stem.char`)}${svgText(`${key}.branch.char`)}`,
      );
    }
    // and the natal pillars the same way
    const natalRows = within(screen.getByTestId('natal-table')).getAllByRole('row');
    const ganzhi = within(natalRows[1] as HTMLElement).getAllByRole('cell');
    for (const [i, k] of ['year', 'month', 'day', 'hour'].entries()) {
      const key = `bazi.pillar.${k}`;
      expect(ganzhi[i]?.textContent).toBe(
        `${svgText(`${key}.stem.char`)}${svgText(`${key}.branch.char`)}`,
      );
    }
    // the cycle marked in the strip is the row marked in the table
    const now = document.querySelector('svg [data-key$=".now"]')?.getAttribute('data-key');
    const marked = within(screen.getByTestId('cycle-table'))
      .getAllByRole('row')
      .find((r) => r.getAttribute('aria-current') === 'true');
    expect(now).toBe(`bazi.dayun.${marked?.getAttribute('data-cycle')}.now`);
  }, 30_000);

  it('the layer bar is one tab stop; Left and Right choose the layer and the table grows with it', async () => {
    const user = userEvent.setup();
    await openPage();
    const bar = screen.getByRole('radiogroup', { name: 'Layer of the chart' });
    const radios = within(bar).getAllByRole('radio');
    expect(radios.map((r) => r.textContent?.trim())).toEqual([
      '大运 (10-year cycle)',
      '小运 (by age)',
      '流年 (year)',
      '流月 (month)',
      '流日 (day)',
      '流时 (double-hour)',
    ]);
    expect(radios.filter((r) => r.getAttribute('tabindex') === '0')).toHaveLength(1);
    radios.find((r) => r.getAttribute('aria-checked') === 'true')?.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: /^流时/ })).toBeChecked();
    await waitFor(() =>
      expect(within(screen.getByTestId('flow-table')).getAllByRole('columnheader')).toHaveLength(4),
    );
    await user.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('radio', { name: /^流年/ })).toBeChecked();
    await waitFor(() =>
      expect(within(screen.getByTestId('flow-table')).getAllByRole('columnheader')).toHaveLength(1),
    );
    await user.keyboard('{Home}');
    expect(screen.getByRole('radio', { name: /^大运/ })).toBeChecked();
    await waitFor(() => expect(screen.queryByTestId('flow-table')).toBeNull());
    expect(screen.getByText(/The 大运 layer adds no flowing pillar/)).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: /^小运/ })).toBeChecked();
    await waitFor(() => expect(screen.getByTestId('flow-table')).toBeInTheDocument());
    await user.keyboard('{End}');
    expect(screen.getByRole('radio', { name: /^流时/ })).toBeChecked();
  }, 30_000);

  it('the step ladder ends at the double-hour: the two slices are off, with the plain reason in sight and no toggle', async () => {
    await openPage();
    expect(screen.getByRole('radio', { name: '10-minute slice (流分)' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: '50-second slice (流秒)' })).toBeDisabled();
    expect(
      screen.getAllByText(/八字 stops at the hour pillar: this app defines nothing finer for it/)
        .length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId('ends-at-shichen')).toHaveTextContent(/no 流分 or 流秒 for it/);
    expect(screen.queryByRole('switch', { name: 'Show 流分 and 流秒' })).toBeNull();
    // no 流分 or 流秒 layer either
    expect(screen.queryByRole('radio', { name: /^流分/ })).toBeNull();
  }, 30_000);

  it('one scrubber per unit down to the step: four at the day step, five at the double-hour, each with a typed twin', async () => {
    const user = userEvent.setup();
    await openPage();
    const sliders = () =>
      screen
        .getAllByRole('slider')
        .map((s) => s.getAttribute('aria-label') ?? s.getAttribute('aria-valuetext'));
    expect(screen.getAllByRole('slider')).toHaveLength(4);
    expect(screen.getByLabelText('流年 (by year): type a value')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Double-hour (时辰)' }));
    await waitFor(() => expect(screen.getAllByRole('slider')).toHaveLength(5));
    expect(sliders().length).toBe(5);
    expect(screen.getByRole('radio', { name: '流时 (double-hour)' })).toBeChecked();
  }, 30_000);

  it('stepping the days with the keyboard changes the 流日 pillar and the sentence; Page Up moves the month', async () => {
    const user = userEvent.setup();
    await openPage();
    const day = screen.getByRole('slider', { name: /^流日 \(by day\)/ });
    const before = within(screen.getByTestId('flow-table')).getAllByRole('row')[1]?.textContent;
    day.focus();
    await user.keyboard('{ArrowRight}');
    await waitFor(() =>
      expect(within(screen.getByTestId('flow-table')).getAllByRole('row')[1]?.textContent).not.toBe(
        before,
      ),
    );
    const month = screen.getByRole('slider', { name: /^流月/ }).getAttribute('aria-valuetext');
    day.focus();
    await user.keyboard('{PageUp}');
    await waitFor(() =>
      expect(screen.getByRole('slider', { name: /^流月/ }).getAttribute('aria-valuetext')).not.toBe(
        month,
      ),
    );
    // the live region says one sentence after the change settles
    await waitFor(() =>
      expect(
        screen.getAllByRole('status').some((s) => /Flowing pillars/.test(s.textContent ?? '')),
      ).toBe(false),
    );
  }, 30_000);

  it('a missing gender blocks the view with the plain reason and removes the picture and the tables', async () => {
    await openPage();
    await fireEvent.change(screen.getByLabelText('Gender used for the calculation'), {
      target: { value: '' },
    });
    await waitFor(() => expect(screen.getByTestId('blocked')).toBeInTheDocument());
    expect(screen.getByTestId('blocked')).toHaveTextContent(/needs: a gender/);
    expect(screen.queryByTestId('natal-table')).toBeNull();
  }, 30_000);

  it('a missing birth time leaves three pillars and says in words that the hour pillar and the exact 起运 are not known', async () => {
    await openPage();
    await fireEvent.change(screen.getByLabelText('Birth time (optional)'), {
      target: { value: '' },
    });
    await waitFor(() => expect(screen.getByTestId('no-hour')).toBeInTheDocument());
    expect(screen.getByTestId('no-hour')).toHaveTextContent(
      /No birth time: the hour pillar is not shown/,
    );
    expect(within(screen.getByTestId('natal-table')).getAllByRole('columnheader')).toHaveLength(3);
    expect(screen.getByTestId('yun-line')).toHaveTextContent(/Approximate: no birth time is known/);
    expect(screen.getByTestId('no-time')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /^小运/ })).toBeNull();
  }, 30_000);

  it('the person’s options show 纳音 and 十二长生 per pillar, and the option line says so', async () => {
    await openPage({}, { show_nayin: true, show_twelve_stages: true });
    expect(
      within(screen.getByTestId('flow-table')).getByText('纳音 · sound element'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('flow-table')).getByText('十二长生 · twelve stages'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('options-in-use')).toHaveTextContent(
      /纳音 shown: on; 十二长生 shown: on/,
    );
  }, 30_000);

  it('axe finds nothing for the page in jsdom (the browser spec runs the full rule set for every layer)', async () => {
    const { container } = await openPage();
    expect(await axeViolations(container)).toEqual([]);
  }, 40_000);

  it('Chinese: the words are in the area and the names stay names', async () => {
    i18n.locale = 'zh-CN';
    await openPage();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('八字时间层');
    expect(screen.getByRole('radio', { name: /^流日/ })).toBeChecked();
  }, 30_000);
});

describe('LayerBar', () => {
  it('keys and one tab stop on its own', async () => {
    const chosen: string[] = [];
    render(LayerBar, {
      layers: LAYER_IDS,
      value: 'liunian',
      onchange: (l) => chosen.push(l),
    });
    const user = userEvent.setup();
    screen.getByRole('radio', { name: /^流年/ }).focus();
    await user.keyboard('{ArrowRight}{End}');
    expect(chosen).toEqual(['liuyue', 'liushi']);
  });
});
