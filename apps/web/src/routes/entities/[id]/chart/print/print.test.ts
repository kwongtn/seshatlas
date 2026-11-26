// The print view of a chart (M7.4, ADR-0072): `/entities/:id/chart/print?kind=...&as_of=...`. The header, the picture in the
// print palette, the tables and the footer; the options of the page are not offered (details and picture are always there);
// the states explain themselves; nothing is recorded (it is the owner's own screen, not an export).
import { AppError, type ChartState, type EntityView } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ASOF,
  allOk,
  blocked,
  chartsFixture,
  ok,
  vedicEntry,
  vedicPayloadFixture,
  westernWithHouses,
} from '#lib/charts/test-fixtures.js';
import { eid, entityDetail, entityView } from '#lib/entities/test-fixtures.js';
import { setUiLocale } from '#lib/i18n/index.svelte.js';
import { setPage } from '#lib/llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '#lib/settings.svelte.js';
import { axeViolations } from '../../../../../test/axe.js';
import { installFakeApi } from '../../../../../test/fake-api.js';
import { settings } from '../../../../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));

const TZ = 'Asia/Kuala_Lumpur';

async function setup(
  query = '?kind=western',
  props: {
    states?: ChartState[];
    entity?: EntityView;
    locale?: 'en' | 'zh-CN';
    houses?: boolean;
    missing?: boolean;
    /** The Vedic tab is on: its chart (a payload other than the probe chart's when one is given) is among the charts. */
    vedic?: true | unknown;
  } = {},
) {
  settingsStore.reset();
  const charts = structuredClone(await chartsFixture('zh-CN'));
  if (props.houses) {
    const w = charts.find((c) => c.provider_id === 'western-astrology');
    if (w) w.payload = (await westernWithHouses()) as never;
  }
  if (props.vedic !== undefined) {
    const entry = vedicEntry();
    charts.push(props.vedic === true ? entry : { ...entry, payload: props.vedic as never });
  }
  const entity = props.entity ?? entityView({ name: 'Mira Chart', type: 'person' });
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: props.locale ?? 'en' }),
    'GET /api/entities/:id': () => ({
      ...entityDetail(entity),
      chart_states:
        props.states ?? (props.vedic === undefined ? allOk() : [...allOk(), ok('vedic')]),
    }),
    'GET /api/entities/:id/charts': ({ params, query: q }) => ({
      entity_id: params.id,
      as_of: q.as_of ?? ASOF,
      as_of_at: `${q.as_of ?? ASOF}T12:00:00+08:00`,
      tz: TZ,
      charts,
    }),
    'GET /api/methods': () => ({ items: [] }),
  });
  setPage(`/entities/${entity.id}/chart/print${query}`, { id: entity.id });
  await settingsStore.load();
  const view = render(Page);
  return { api, entity, ...view };
}
const chartCalls = (api: Awaited<ReturnType<typeof setup>>['api']) =>
  api.calls.filter((c) => c.key === 'GET /api/entities/:id/charts');

beforeEach(() => {
  localStorage.clear();
  window.print = vi.fn();
});
afterEach(async () => {
  await setUiLocale('en');
});

describe('one chart on one page', () => {
  it('Western: the header, the wheel with its grid, every table and the footer; nothing to switch', async () => {
    await setup('?kind=western', { houses: true });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mira Chart' }),
    ).toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(within(main).getByText('Chart type').nextElementSibling).toHaveTextContent(
      'Western natal',
    );
    expect((await within(main).findByText('Read as of')).nextElementSibling).toHaveTextContent(
      ASOF,
    );
    await waitFor(() =>
      expect(main.querySelector('svg [data-key="western.body.sun"]')).not.toBeNull(),
    );
    // The tables are the text twin, always there (no "Show written details" switch), and so is the aspect grid.
    expect(within(main).getByRole('table', { name: /Natal planets/ })).toBeInTheDocument();
    expect(within(main).getByRole('table', { name: /Houses/ })).toBeInTheDocument();
    expect(within(main).getByRole('table', { name: /Aspects/ })).toBeInTheDocument();
    expect(within(main).queryByRole('switch')).toBeNull();
    expect(within(main).queryByText('Show written details')).toBeNull();
    expect(
      within(main).getByText(/This is a calculation, not an interpretation\.$/),
    ).toBeInTheDocument();
    // No navigation inside the page; a Back link to the Charts section and the Print button.
    expect(within(main).queryByRole('navigation')).toBeNull();
    expect(within(main).getByRole('link', { name: 'Back to the person' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/entities\/[^/]+#birth-charts$/),
    );
    expect(document.title).toBe('Mira Chart · Western natal · Seshatlas');
  });

  it('wears the print palette: black ink on white, greys for the hues of the screen', async () => {
    await setup();
    const paper = (await screen.findByRole('heading', { level: 1 })).closest(
      '.paper',
    ) as HTMLElement;
    await waitFor(() => expect(paper.style.getPropertyValue('--c-ink')).toBe('#000000'));
    // The palette of core's print column, whatever the theme: no hue for a trine or a square.
    expect(paper.style.getPropertyValue('--c-paper')).toBe('#ffffff');
    expect(paper.style.getPropertyValue('--c-success')).toBe('#000000');
    expect(paper.style.getPropertyValue('--c-accent')).toBe('#262626');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('puts the app back as it was when the page is left', async () => {
    document.documentElement.dataset.theme = 'dark';
    const { unmount } = await setup();
    await screen.findByRole('heading', { level: 1 });
    expect(document.documentElement.dataset.theme).toBe('light');
    unmount();
    expect(document.documentElement.dataset.theme).toBe('dark');
    delete document.documentElement.dataset.theme;
    const again = await setup();
    await screen.findByRole('heading', { level: 1 });
    again.unmount();
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('紫微: the palace picture is always above the table (no Table / Picture choice)', async () => {
    await setup('?kind=ziwei');
    const main = screen.getByRole('main');
    expect(
      await within(main).findByRole('table', { name: '十二宫 · the twelve palaces' }),
    ).toBeInTheDocument();
    expect(within(main).getByRole('group', { name: 'Zi Wei Dou Shu chart' })).toBeInTheDocument();
    expect(within(main).queryByRole('radio', { name: 'Picture and table' })).toBeNull();
    expect(within(main).getByText('Chart type').nextElementSibling).toHaveTextContent('紫微斗数');
  });

  it('八字: the pillars picture and the tables', async () => {
    await setup('?kind=bazi');
    const main = screen.getByRole('main');
    await waitFor(() => expect(main.querySelector('svg [data-key^="bazi.pillar"]')).not.toBeNull());
    expect(within(main).getByText('Chart type').nextElementSibling).toHaveTextContent('八字');
  });

  it('opens on the date asked for in the address; a date outside 1900-2100 is ignored (today)', async () => {
    const { api } = await setup('?kind=western&as_of=2030-01-02');
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => expect(chartCalls(api)).toHaveLength(1));
    expect(chartCalls(api)[0]?.input).toMatchObject({ query: { as_of: '2030-01-02' } });
    expect((await screen.findByText('Read as of')).nextElementSibling).toHaveTextContent(
      '2030-01-02',
    );
  });

  it('ignores a date that is not one', async () => {
    const { api } = await setup('?kind=western&as_of=1899-01-01');
    await waitFor(() => expect(chartCalls(api)).toHaveLength(1));
    expect(chartCalls(api)[0]?.input).toMatchObject({ query: {} });
  });

  it('an unknown kind falls back to the chart last looked at, else Western', async () => {
    localStorage.setItem('seshatlas.charts.last', 'bazi');
    await setup('?kind=tarot');
    expect(await screen.findByText('八字 · Four Pillars')).toBeInTheDocument();
  });

  it('Vedic (MM.5f): the North Indian picture above the tables, with nothing to switch', async () => {
    await setup('?kind=vedic', { vedic: true });
    const main = screen.getByRole('main');
    expect(await within(main).findByRole('table', { name: 'Grahas' })).toBeInTheDocument();
    expect(
      within(main).getByRole('group', { name: 'Vedic chart, North Indian layout' }),
    ).toBeInTheDocument();
    expect(within(main).getAllByRole('button', { name: /^House \d+,/ })).toHaveLength(12);
    // The picture is always there on paper: no Table / Picture choice, no layout or detail choice, no (i), no layer boxes.
    expect(within(main).queryByRole('radio')).toBeNull();
    expect(within(main).queryByRole('checkbox')).toBeNull();
    expect(within(main).getByText('Chart type').nextElementSibling).toHaveTextContent('Vedic');
  });

  it('Vedic: the layout word picks South; an unknown word is ignored (North) and never echoed', async () => {
    const south = await setup('?kind=vedic&layout=south', { vedic: true });
    const main = screen.getByRole('main');
    expect(
      await within(main).findByRole('group', { name: 'Vedic chart, South Indian layout' }),
    ).toBeInTheDocument();
    expect(within(main).getAllByRole('button', { name: /^Sign \d+,/ })).toHaveLength(12);
    south.unmount();
    await setup('?kind=vedic&layout=%3Cb%3Eeast%3C%2Fb%3E', { vedic: true });
    expect(
      await within(screen.getByRole('main')).findByRole('group', {
        name: 'Vedic chart, North Indian layout',
      }),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('east');
    expect(document.body.innerHTML).not.toContain('<b>east');
  });

  it('Vedic without a birth place: North says it needs the place (and offers no link on paper), South is drawn', async () => {
    const p = vedicPayloadFixture() as unknown as Record<string, unknown>;
    const gone = { status: 'unavailable', reason: 'location_required' };
    const placeless = { ...p, lagna: gone, houses: gone };
    const north = await setup('?kind=vedic', { vedic: placeless });
    await screen.findByRole('table', { name: 'Grahas' });
    const main = screen.getByRole('main');
    expect(
      within(main).getByText(/^The North Indian chart is drawn from the Ascendant/),
    ).toBeInTheDocument();
    expect(within(main).queryByRole('link', { name: 'Edit the birth place' })).toBeNull();
    expect(within(main).queryAllByRole('button', { name: /^House \d+,/ })).toHaveLength(0);
    north.unmount();
    await setup('?kind=vedic&layout=south', { vedic: placeless });
    expect(
      await within(screen.getByRole('main')).findAllByRole('button', { name: /^Sign \d+,/ }),
    ).toHaveLength(12);
  });

  it('the fallback for an unknown kind is never Vedic, even when Vedic was the tab looked at last', async () => {
    localStorage.setItem('seshatlas.charts.last', 'vedic');
    await setup('?kind=tarot', { vedic: true });
    expect((await screen.findByText('Chart type')).nextElementSibling).toHaveTextContent(
      'Western natal',
    );
  });

  it('Print or save as PDF asks the browser to print, and nothing is recorded', async () => {
    const { api } = await setup('?kind=western');
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('button', { name: 'Print or save as PDF' }));
    expect(window.print).toHaveBeenCalledTimes(1);
    // Only reads: no copy, no export, no record (it is the owner's own screen).
    expect(api.calls.every((c) => c.key.startsWith('GET '))).toBe(true);
    expect(screen.getByText(/not an export: nothing is recorded/)).toBeInTheDocument();
  });
});

describe('the states', () => {
  it('a chart that cannot be had: the reason and the exact fix, no picture, nothing asked', async () => {
    const entity = entityView({ name: 'Mira Chart', birth: null });
    const { api } = await setup('?kind=ziwei', {
      entity,
      states: [
        blocked('ziwei', 'gender_missing'),
        blocked('bazi', 'gender_missing'),
        ok('western-astrology'),
      ],
    });
    const main = screen.getByRole('main');
    expect(
      await within(main).findByText('This chart needs the gender. Add it to see this chart.'),
    ).toBeInTheDocument();
    expect(within(main).getByRole('link', { name: 'Edit the gender' })).toHaveAttribute(
      'href',
      `/entities/${entity.id}/edit`,
    );
    expect(main.querySelector('svg')).toBeNull();
    expect(chartCalls(api)).toHaveLength(0);
  });

  it('a trashed person: the explanation only, nothing asked', async () => {
    const { api } = await setup('?kind=western', {
      entity: entityView({ name: 'Gone', deleted_at: '2026-11-01T00:00:00+08:00' }),
    });
    expect(
      await screen.findByText(
        'This person is in the trash. The charts are shown again after you restore them.',
      ),
    ).toBeInTheDocument();
    expect(chartCalls(api)).toHaveLength(0);
  });

  it('a person who is not found says so', async () => {
    installFakeApi({
      'GET /api/settings': () => settings(),
      'GET /api/entities/:id': () => {
        throw new AppError('NOT_FOUND');
      },
    });
    setPage(`/entities/${eid(9)}/chart/print?kind=western`, { id: eid(9) });
    render(Page);
    expect(
      await screen.findByText('This entry could not be found. It may have been deleted forever.'),
    ).toBeInTheDocument();
  });
});

describe('words and accessibility', () => {
  it('is axe clean in English', async () => {
    await setup('?kind=western', { houses: true });
    await waitFor(() =>
      expect(document.querySelector('svg [data-key="western.body.sun"]')).not.toBeNull(),
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('is axe clean in Chinese, for each kind', async () => {
    await setUiLocale('zh-CN');
    for (const kind of ['western', 'ziwei', 'bazi', 'vedic']) {
      const { unmount } = await setup(`?kind=${kind}`, {
        locale: 'zh-CN',
        ...(kind === 'vedic' ? { vedic: true } : {}),
      });
      await screen.findByRole('heading', { level: 1 });
      await waitFor(() => expect(document.querySelector('main svg')).not.toBeNull());
      expect(screen.getByRole('button', { name: '打印或存为 PDF' })).toBeInTheDocument();
      expect(await axeViolations(), kind).toEqual([]);
      unmount();
    }
  });
});
