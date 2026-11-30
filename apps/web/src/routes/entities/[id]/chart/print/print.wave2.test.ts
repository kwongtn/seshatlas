// The print view of the four pictures of MM.D wave 2: `?kind=vedic` with `layout=dasha|nakshatra` (the Vedic words of the squares stay),
// `?kind=numerology` and `?kind=hebrew` are words of the closed list (made from the kinds registry): the picture is always above the
// tables with nothing to switch and no (i), any other layout word is North and is never echoed, the browser-only cycles panel of the
// Numerology tab is not on paper, and nothing is recorded. `print.test.ts` and `print.cycles.test.ts` keep the other kinds.
import type { ChartState, EntityView } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hebrewEntryOf, hebrewPayloadOf, vedicRingPayload } from '#lib/charts/cycles-fixtures.js';
import { ASOF, numerologyEntry, ok, vedicEntry } from '#lib/charts/test-fixtures.js';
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

type Tab = 'vedic' | 'numerology' | 'hebrew';
async function setup(
  query: string,
  props: { tab: Tab; locale?: 'en' | 'zh-CN'; entity?: EntityView } = { tab: 'vedic' },
) {
  settingsStore.reset();
  const entry =
    props.tab === 'vedic'
      ? vedicEntry(vedicRingPayload())
      : props.tab === 'numerology'
        ? numerologyEntry()
        : hebrewEntryOf(await hebrewPayloadOf('2026-04-14'));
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
const marks = () => Array.from(main().querySelectorAll('svg.scene [data-mark]'));

beforeEach(() => {
  localStorage.clear();
  window.print = vi.fn();
});
afterEach(async () => {
  await setUiLocale('en');
});

describe('the Vedic print view names the picture', () => {
  it.each([
    ['dasha', /^Vedic dasha periods: /, 9],
    ['nakshatra', /^Vedic nakshatra ring: /, 36],
  ] as const)(
    'layout=%s draws that picture above the tables, with no switch and no (i), and records nothing',
    async (layout, caption, count) => {
      const { api } = await setup(`?kind=vedic&layout=${layout}`);
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Mira Chart' }),
      ).toBeInTheDocument();
      await waitFor(() => expect(scenes()).toHaveLength(1));
      expect(within(main()).getByText(caption, { selector: 'figcaption' })).toBeInTheDocument();
      expect(marks()).toHaveLength(count);
      expect(within(main()).queryByRole('radio')).toBeNull();
      expect(main().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
      // Above the tables: the picture comes first, and the tables are its twin.
      const picture = main().querySelector('figure') as HTMLElement;
      const grahas = within(main()).getByRole('table', { name: 'Grahas' });
      expect(
        picture.compareDocumentPosition(grahas) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(api.calls.every((c) => c.key.startsWith('GET '))).toBe(true);
    },
  );

  it('draws North for any other word, and never echoes it', async () => {
    await setup('?kind=vedic&layout=%3Cb%3Eeast%3C%2Fb%3E');
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(
      within(main()).getByText(/^North Indian chart: /, { selector: 'figcaption' }),
    ).toBeInTheDocument();
    expect(main().innerHTML).not.toContain('east');
  });
});

describe('the Numerology print view', () => {
  it('draws the pinnacles above the tables with nothing to switch, and no personal-cycles panel on paper', async () => {
    const { entity } = await setup('?kind=numerology', {
      tab: 'numerology',
      entity: entityView({ name: 'Mira Chart', type: 'person' }),
    });
    expect(entity.birth).toBeTruthy();
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(within(main()).getByText('Chart type').nextElementSibling).toHaveTextContent(
      'Numerology',
    );
    expect(marks()).toHaveLength(9);
    expect(within(main()).queryByRole('radio')).toBeNull();
    expect(main().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    expect(within(main()).queryByText('Personal year, month and day')).toBeNull();
    const picture = main().querySelector('figure') as HTMLElement;
    const table = within(main()).getByRole('table', { name: 'Pinnacles' });
    expect(picture.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.title).toBe('Mira Chart · Numerology · Seshatlas');
  });
});

describe('the Hebrew print view', () => {
  it('draws the year and the count above the tables with nothing to switch, and the tables of the picture beneath', async () => {
    const { api } = await setup('?kind=hebrew', { tab: 'hebrew' });
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(within(main()).getByText('Chart type').nextElementSibling).toHaveTextContent(
      'Hebrew date',
    );
    expect(marks()).toHaveLength(12 + 49);
    expect(within(main()).queryByRole('radio')).toBeNull();
    expect(main().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    expect(within(main()).getByRole('table', { name: 'Months in the year' })).toBeInTheDocument();
    expect(api.calls.every((c) => c.key.startsWith('GET '))).toBe(true);
  });
});

describe('words and accessibility', () => {
  it.each([
    ['vedic&layout=dasha', 'vedic'],
    ['vedic&layout=nakshatra', 'vedic'],
    ['numerology', 'numerology'],
    ['hebrew', 'hebrew'],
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
