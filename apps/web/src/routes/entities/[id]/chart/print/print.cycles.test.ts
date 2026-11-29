// The print view of the Mesoamerican and Feng Shui pictures (MM.D, wave 1): `?kind=mesoamerican` and `?kind=fengshui` are words of the
// closed list (made from the kinds registry), the picture is always above the tables with nothing to switch and no (i), the Feng Shui view
// takes the closed words `orientation=south_up|north_up` and `plate=natal|annual|monthly` (any other word is ignored and never echoed), and
// nothing is recorded. `print.test.ts` keeps the other kinds.
import type { ChartState, EntityView } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mesoamericanEntryOf, mesoamericanPayloadOf } from '#lib/charts/cycles-fixtures.js';
import { ASOF, fengShuiEntry, fengShuiPayloadFixture, ok } from '#lib/charts/test-fixtures.js';
import { entityDetail, entityView } from '#lib/entities/test-fixtures.js';
import { setUiLocale } from '#lib/i18n/index.svelte.js';
import { setPage } from '#lib/llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '#lib/settings.svelte.js';
import { axeViolations } from '../../../../../test/axe.js';
import { installFakeApi } from '../../../../../test/fake-api.js';
import { settings } from '../../../../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));

async function setup(
  query: string,
  props: { tab: 'mesoamerican' | 'feng-shui'; locale?: 'en' | 'zh-CN'; entity?: EntityView } = {
    tab: 'mesoamerican',
  },
) {
  settingsStore.reset();
  const entry =
    props.tab === 'mesoamerican'
      ? mesoamericanEntryOf(await mesoamericanPayloadOf('2012-12-21'))
      : fengShuiEntry(fengShuiPayloadFixture());
  const states: ChartState[] = [ok(props.tab)];
  const entity = props.entity ?? entityView({ name: 'Mira Chart', type: 'person' });
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: props.locale ?? 'en' }),
    'GET /api/entities/:id': () => ({ ...entityDetail(entity), chart_states: states }),
    'GET /api/entities/:id/charts': ({ params, query: q }) => ({
      entity_id: params.id,
      as_of: q.as_of ?? ASOF,
      as_of_at: `${q.as_of ?? ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts: [entry],
    }),
    'GET /api/methods': () => ({ items: [] }),
  });
  setPage(`/entities/${entity.id}/chart/print${query}`, { id: entity.id });
  await settingsStore.load();
  const view = render(Page);
  return { api, entity, ...view };
}
const main = () => screen.getByRole('main');
const scenes = () => Array.from(main().querySelectorAll('svg.scene'));
const at = (key: string) => {
  const el = main().querySelector(`[data-key="${key}"]`);
  return { x: Number(el?.getAttribute('x')), y: Number(el?.getAttribute('y')) };
};

beforeEach(() => {
  localStorage.clear();
  window.print = vi.fn();
});
afterEach(async () => {
  await setUiLocale('en');
});

describe('the Mesoamerican print view', () => {
  it('draws the birth-day picture above the tables, with nothing to switch and no (i), and records nothing', async () => {
    const { api } = await setup('?kind=mesoamerican');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mira Chart' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(within(main()).getByText('Chart type').nextElementSibling).toHaveTextContent(
      'Mesoamerican calendars',
    );
    // The picture is always there on paper: no Table / Picture choice, no detail choice, no (i), no legend.
    expect(within(main()).queryByRole('radio')).toBeNull();
    expect(main().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    // Above the tables: the picture comes first in the page, and the tables are its twin.
    const picture = main().querySelector('figure') as HTMLElement;
    const longCount = within(main()).getByRole('region', { name: 'Long Count' });
    expect(
      picture.compareDocumentPosition(longCount) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(scenes()[0]?.querySelectorAll('[data-mark]')).toHaveLength(17);
    expect(document.title).toBe('Mira Chart · Mesoamerican calendars · Seshatlas');
    // Only reads: nothing is exported or recorded.
    expect(api.calls.every((c) => c.key.startsWith('GET '))).toBe(true);
  });
});

describe('the Feng Shui print view', () => {
  it('draws the compass and the plate above the tables, South at the top and the flying stars by default', async () => {
    await setup('?kind=fengshui', { tab: 'feng-shui' });
    await waitFor(() => expect(scenes()).toHaveLength(2));
    expect(within(main()).getByText('Chart type').nextElementSibling).toHaveTextContent(
      'Feng Shui',
    );
    expect(within(main()).queryByRole('radio')).toBeNull();
    expect(main().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    expect(at('fengshui.mansions.rim.N.name').y).toBeGreaterThan(
      at('fengshui.mansions.rim.S.name').y,
    );
    expect(
      within(main()).getByText(/^Feng Shui Flying Stars plate: /, { selector: 'figcaption' }),
    ).toBeInTheDocument();
    expect(main().textContent).toContain('South at the top');
  });

  it('takes the words orientation=north_up and plate=annual, and plate=monthly', async () => {
    const north = await setup('?kind=fengshui&orientation=north_up&plate=annual', {
      tab: 'feng-shui',
    });
    await waitFor(() => expect(scenes()).toHaveLength(2));
    expect(at('fengshui.mansions.rim.N.name').y).toBeLessThan(at('fengshui.mansions.rim.S.name').y);
    expect(
      within(main()).getByText(/^Feng Shui annual stars plate: /, { selector: 'figcaption' }),
    ).toBeInTheDocument();
    expect(main().textContent).toContain('North at the top');
    north.unmount();
    await setup('?kind=fengshui&plate=monthly', { tab: 'feng-shui' });
    expect(
      await within(main()).findByText(/^Feng Shui monthly stars plate: /, {
        selector: 'figcaption',
      }),
    ).toBeInTheDocument();
  });

  it('ignores any other word and never echoes it: South at the top and the flying stars', async () => {
    await setup('?kind=fengshui&orientation=%3Cb%3Eeast%3C%2Fb%3E&plate=__proto__&layout=south', {
      tab: 'feng-shui',
    });
    await waitFor(() => expect(scenes()).toHaveLength(2));
    expect(at('fengshui.mansions.rim.N.name').y).toBeGreaterThan(
      at('fengshui.mansions.rim.S.name').y,
    );
    expect(
      within(main()).getByText(/^Feng Shui Flying Stars plate: /, { selector: 'figcaption' }),
    ).toBeInTheDocument();
    expect(main().innerHTML).not.toContain('east');
    expect(main().innerHTML).not.toContain('__proto__');
  });
});

describe('words and accessibility', () => {
  it.each([
    ['mesoamerican', 'mesoamerican'],
    ['fengshui', 'feng-shui'],
  ] as const)('is axe clean in English and in Chinese for ?kind=%s', async (kind, tab) => {
    const en = await setup(`?kind=${kind}`, { tab });
    await waitFor(() => expect(scenes().length).toBeGreaterThan(0));
    expect(await axeViolations(), 'en').toEqual([]);
    en.unmount();
    await setUiLocale('zh-CN');
    await setup(`?kind=${kind}`, { tab, locale: 'zh-CN' });
    await waitFor(() => expect(scenes().length).toBeGreaterThan(0));
    expect(screen.getByRole('button', { name: '打印或存为 PDF' })).toBeInTheDocument();
    expect(await axeViolations(), 'zh-CN').toEqual([]);
  });
});
