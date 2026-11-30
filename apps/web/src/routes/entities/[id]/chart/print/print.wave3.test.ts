// The print view of the pictures of MM.D wave 3: `?kind=vedic&layout=ashtakavarga[&table=jupiter]`, `?kind=kp` (the first picture of the KP
// tab: a word of the closed list, made from the kinds registry), `?kind=western&layout=counts` and `?kind=mesoamerican&layout=cycles`. The
// picture is always above the tables with nothing to switch and no (i); a layout or table word that is not one of the closed list is
// ignored and never echoed (the first picture of the tab is drawn); a word of another tab's closed list means nothing here; nothing is
// recorded. `print.test.ts`, `print.cycles.test.ts` and `print.wave2.test.ts` keep the other kinds.
import type { ChartState, EntityView, VedicPayload } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  mesoamericanEntryOf,
  mesoamericanPayloadOf,
  vedicRingPayload,
} from '#lib/charts/cycles-fixtures.js';
import { facingPayload } from '#lib/charts/facing-fixtures.js';
import { kpSublordsPayload } from '#lib/charts/kp-sublords-fixtures.js';
import {
  ASOF,
  chartsFixture,
  fengShuiEntry,
  kpEntry,
  ok,
  vedicEntry,
} from '#lib/charts/test-fixtures.js';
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

/** The western chart of the shared person (ziwei, 八字 and western are the three charts of that fixture). */
async function westernEntry() {
  const found = (await chartsFixture('en')).find((c) => c.provider_id === 'western-astrology');
  if (!found) throw new Error('the western chart of the fixture is missing');
  return found;
}

// The block as the provider writes it (a computed fixture, not a published value): the seven grahas', the Ascendant's and the seven added.
const ASHTAKAVARGA: NonNullable<VedicPayload['ashtakavarga']> = {
  status: 'ok',
  table: 'pvr-form',
  hash: 'abcd',
  contributors: ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'lagna'],
  bav: (['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'] as const).map(
    (target, t) => ({ target, points: Array.from({ length: 12 }, (_, i) => (i + t) % 9) }),
  ),
  lagna: { points: Array.from({ length: 12 }, (_, i) => (i * 3) % 9) },
  sav: Array.from({ length: 12 }, (_, i) => 20 + i),
};

type Tab = 'vedic' | 'kp' | 'western-astrology' | 'mesoamerican' | 'feng-shui';
async function setup(
  query: string,
  props: { tab: Tab; locale?: 'en' | 'zh-CN'; entity?: EntityView } = {
    tab: 'vedic',
  },
) {
  settingsStore.reset();
  const entry =
    props.tab === 'vedic'
      ? vedicEntry({ ...vedicRingPayload(), ashtakavarga: ASHTAKAVARGA })
      : props.tab === 'kp'
        ? kpEntry(kpSublordsPayload())
        : props.tab === 'western-astrology'
          ? await westernEntry()
          : props.tab === 'feng-shui'
            ? fengShuiEntry(facingPayload())
            : mesoamericanEntryOf(await mesoamericanPayloadOf('2012-12-21'));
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
const caption = () => main().querySelector('figcaption')?.textContent ?? '';
const before = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  localStorage.clear();
  window.print = vi.fn();
});
afterEach(async () => {
  await setUiLocale('en');
});

describe('the Vedic print view names the Ashtakavarga picture', () => {
  it('layout=ashtakavarga draws the twelve boxes above the tables, with no switch, no (i) and nothing recorded', async () => {
    const { api } = await setup('?kind=vedic&layout=ashtakavarga');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mira Chart' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).toMatch(/^Vedic Ashtakavarga points/);
    expect(marks()).toHaveLength(12);
    expect(within(main()).queryByRole('radio')).toBeNull();
    expect(within(main()).queryByRole('combobox')).toBeNull();
    expect(main().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    const picture = main().querySelector('figure') as HTMLElement;
    expect(before(picture, within(main()).getByRole('table', { name: 'Grahas' }))).toBe(true);
    expect(api.calls.every((c) => c.key.startsWith('GET '))).toBe(true);
  });

  it('table=<graha> draws that table (its name in the middle), and any other word is the seven added and is never echoed', async () => {
    const first = await setup('?kind=vedic&layout=ashtakavarga&table=jupiter');
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).toContain('Jupiter');
    expect(scenes()[0]?.textContent).toContain('Jupiter');
    first.unmount();
    await setup('?kind=vedic&layout=ashtakavarga&table=%3Cb%3Eoops%3C%2Fb%3E');
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).toContain('Seven added');
    expect(main().innerHTML).not.toContain('oops');
  });

  it('keeps the other layouts: North for a word of another tab, and the squares and the dasha as before', async () => {
    const first = await setup('?kind=vedic&layout=counts');
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(
      within(main()).getByText(/^North Indian chart: /, { selector: 'figcaption' }),
    ).toBeInTheDocument();
    first.unmount();
    await setup('?kind=vedic&layout=dasha');
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).toMatch(/^Vedic dasha periods: /);
  });
});

describe('the KP print view', () => {
  it('draws the sub lord rows above the tables, with nothing to switch and no (i)', async () => {
    const { api } = await setup('?kind=kp', { tab: 'kp' });
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(within(main()).getByText('Chart type').nextElementSibling).toHaveTextContent(/^KP/);
    // The nine planets, then the twelve cusps.
    expect(marks()).toHaveLength(9 + 12);
    expect(within(main()).queryByRole('radio')).toBeNull();
    expect(main().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    const picture = main().querySelector('figure') as HTMLElement;
    expect(before(picture, within(main()).getByRole('table', { name: 'Planets' }))).toBe(true);
    expect(api.calls.every((c) => c.key.startsWith('GET '))).toBe(true);
  });

  it('is drawn for a layout word that is not its own, which is ignored', async () => {
    await setup('?kind=kp&layout=ashtakavarga', { tab: 'kp' });
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).toMatch(/^KP sub lord table/);
  });
});

describe('the Western print view names the grid', () => {
  it('layout=counts draws the grid of the twelve cells above the tables instead of the wheel, with no switch and no (i)', async () => {
    const { api } = await setup('?kind=western&layout=counts', { tab: 'western-astrology' });
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).toMatch(/^Elements and modalities of the natal bodies/);
    expect(marks()).toHaveLength(12);
    expect(within(main()).queryByRole('radio')).toBeNull();
    expect(main().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    const picture = main().querySelector('figure') as HTMLElement;
    const twin = within(main()).getByRole('table', {
      name: /^Elements and modalities of the natal bodies$/,
    });
    expect(before(picture, twin)).toBe(true);
    expect(api.calls.every((c) => c.key.startsWith('GET '))).toBe(true);
  });

  it('draws the wheel for no layout word, and for any other word, which is never echoed', async () => {
    const first = await setup('?kind=western', { tab: 'western-astrology' });
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).not.toMatch(/^Elements and modalities/);
    first.unmount();
    await setup('?kind=western&layout=%3Cb%3Ezzgrid%3C%2Fb%3E', { tab: 'western-astrology' });
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).not.toMatch(/^Elements and modalities/);
    expect(main().innerHTML).not.toContain('zzgrid');
  });
});

describe('the Mesoamerican print view names the cycles', () => {
  it('layout=cycles draws the table of the 260 positions, the Haab ring and the Calendar Round above the tables', async () => {
    const { api } = await setup('?kind=mesoamerican&layout=cycles', { tab: 'mesoamerican' });
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).toMatch(/^The Tzolk'in as a table of its 260 positions/);
    expect(marks()).toHaveLength(260 + 19 + 2);
    expect(within(main()).queryByRole('radio')).toBeNull();
    expect(main().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    const picture = main().querySelector('figure') as HTMLElement;
    expect(before(picture, within(main()).getByRole('table', { name: 'Long Count' }))).toBe(true);
    expect(api.calls.every((c) => c.key.startsWith('GET '))).toBe(true);
  });

  it('draws the birth day for no layout word and for any other word, which is never echoed', async () => {
    const first = await setup('?kind=mesoamerican', { tab: 'mesoamerican' });
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).not.toMatch(/^The Tzolk'in as a table/);
    first.unmount();
    await setup('?kind=mesoamerican&layout=%3Cb%3Ezzcycle%3C%2Fb%3E', { tab: 'mesoamerican' });
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).not.toMatch(/^The Tzolk'in as a table/);
    expect(main().innerHTML).not.toContain('zzcycle');
  });
});

describe('the Feng Shui print view draws the ring of the 24 mountains as its third figure', () => {
  it('draws the compass, the plate and the ring above the tables, with no switch, no (i) and nothing recorded', async () => {
    const { api } = await setup('?kind=fengshui&orientation=north_up', { tab: 'feng-shui' });
    await waitFor(() => expect(scenes()).toHaveLength(3));
    const captions = Array.from(main().querySelectorAll('figcaption')).map(
      (c) => c.textContent ?? '',
    );
    expect(captions.at(-1)).toMatch(/^Feng Shui facing: a ring of the twenty-four mountains/);
    expect(
      Array.from(main().querySelectorAll('svg.scene [data-mark^="fengshui.facing.mountain."]')),
    ).toHaveLength(24);
    expect(within(main()).queryByRole('radio')).toBeNull();
    expect(main().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    // The ring has its own table twin beneath it.
    const ring = main().querySelectorAll('figure')[2] as HTMLElement;
    expect(before(ring, within(main()).getByRole('table', { name: 'Mountains from North' }))).toBe(
      true,
    );
    expect(api.calls.every((c) => c.key.startsWith('GET '))).toBe(true);
  });
});

describe('words and accessibility', () => {
  it.each([
    ['vedic&layout=ashtakavarga', 'vedic'],
    ['kp', 'kp'],
    ['western&layout=counts', 'western-astrology'],
    ['mesoamerican&layout=cycles', 'mesoamerican'],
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
