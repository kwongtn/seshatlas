// The print view of the Vedic squares takes the division of its address (MM.D V-3): `?kind=vedic&layout=south&division=d9` draws D9 above the
// tables with nothing to switch and nothing recorded; any other word (a division not in the list, markup) is the birth chart and is never
// echoed; a division the payload does not hold (the block is off) is a sentence, never the birth chart in its place.
import type { ChartState, VedicPayload } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASOF, ok, vedicEntry, vedicPayloadFixture } from '#lib/charts/test-fixtures.js';
import { entityDetail, entityView } from '#lib/entities/test-fixtures.js';
import { setUiLocale } from '#lib/i18n/index.svelte.js';
import { setPage } from '#lib/llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '#lib/settings.svelte.js';
import { installFakeApi } from '../../../../../test/fake-api.js';
import { settings } from '../../../../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));

const SIGNS = [
  'mesha',
  'vrishabha',
  'mithuna',
  'karka',
  'simha',
  'kanya',
  'tula',
  'vrischika',
  'dhanu',
  'makara',
  'kumbha',
  'meena',
];
const NINE = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'];
/** The probe payload with a made-up block (D1 and D9), or without it. */
const payload = (block: boolean) => {
  const p = vedicPayloadFixture() as unknown as Record<string, unknown>;
  return {
    ...p,
    labels: { ...(p.labels as object), vargas: { '1': 'Rashi', '9': 'Navamsa' } },
    ...(block
      ? {
          vargas: {
            status: 'ok',
            set: 'dashavarga',
            rules: 'bphs',
            lagna: { status: 'ok' },
            rows: [1, 9].map((varga, r) => ({
              varga,
              lagna: SIGNS[r * 3],
              grahas: Object.fromEntries(NINE.map((g, i) => [g, SIGNS[(i + r * 2) % 12]])),
            })),
          },
        }
      : {}),
  } as unknown as VedicPayload;
};

async function setup(query: string, block = true) {
  settingsStore.reset();
  const entry = vedicEntry(payload(block));
  const states: ChartState[] = [ok('vedic')];
  const entity = entityView({ name: 'Mira Chart', type: 'person' });
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: 'en' }),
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
  return { api, ...view };
}
const main = () => screen.getByRole('main');
const scenes = () => Array.from(main().querySelectorAll('svg.scene'));
const caption = () => main().querySelector('figcaption')?.textContent ?? '';

beforeEach(() => {
  localStorage.clear();
  window.print = vi.fn();
});
afterEach(async () => {
  await setUiLocale('en');
});

describe('the Vedic print view takes the division of its address', () => {
  it.each(['north', 'south'] as const)(
    'layout=%s&division=d9 draws D9 above the tables with nothing to switch, and records nothing',
    async (layout) => {
      const { api } = await setup(`?kind=vedic&layout=${layout}&division=d9`);
      await waitFor(() => expect(scenes()).toHaveLength(1));
      expect(caption()).toMatch(/^Division D9, Navamsa\. /);
      expect(
        within(main()).getByRole('table', { name: 'Division D9, Navamsa' }),
      ).toBeInTheDocument();
      expect(within(main()).queryByRole('radio')).toBeNull();
      expect(within(main()).queryByRole('combobox')).toBeNull();
      const picture = main().querySelector('figure') as HTMLElement;
      const grahas = within(main()).getByRole('table', { name: 'Grahas' });
      expect(
        picture.compareDocumentPosition(grahas) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(api.calls.every((c) => c.key.startsWith('GET '))).toBe(true);
    },
  );

  it.each([
    ['no word', ''],
    ['d1', '&division=d1'],
    ['a held-back division', '&division=d5'],
    ['markup', '&division=%3Cb%3Ed9%3C%2Fb%3E'],
    ['capitals', '&division=D9'],
  ])('%s: the birth chart, and the word is never echoed', async (_name, extra) => {
    await setup(`?kind=vedic&layout=south${extra}`);
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).not.toMatch(/Division/);
    expect(caption()).toMatch(/^South Indian chart: /);
    // The picture and its twin say nothing of a division (the block's own table, further down, is the tab's and is not the picture).
    expect(main().querySelector('figure')?.textContent).not.toMatch(/Division|Navamsa/);
    expect(main().querySelector('[data-section="division"]')).toBeNull();
    expect(main().querySelector('b')).toBeNull();
  });

  it('a division the payload does not hold (the block is off) is a sentence and no picture', async () => {
    await setup('?kind=vedic&layout=south&division=d9', false);
    await screen.findByText(/^The divisional charts are switched off/);
    expect(scenes()).toHaveLength(0);
    expect(within(main()).queryByRole('table', { name: /^Division/ })).toBeNull();
  });
});
