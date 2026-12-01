// The print view of the Human Design centres and channels picture (MM.D, wave 4): `?kind=human-design` (a word of the closed list, made from the
// kinds registry). The picture is always above the tables with nothing to switch and no (i); a word of another tab (`layout`, `table`,
// `orientation`) means nothing here and is never echoed; a chart of another chart-data pack is one calm sentence above the tables; nothing is
// recorded. The other print views are kept by `print.test.ts`, `print.cycles.test.ts`, `print.wave2.test.ts` and `print.wave3.test.ts`.
import type { ChartState } from '@seshatlas/core';
import { humanDesignCentresWords } from '@seshatlas/core/chartviz';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ASOF,
  humanDesignEntry,
  humanDesignPayloadFixture,
  ok,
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

async function setup(
  query: string,
  over: {
    payload?: ReturnType<typeof humanDesignPayloadFixture>;
    locale?: 'en' | 'zh-CN';
    beginner?: boolean;
  } = {},
) {
  settingsStore.reset();
  const entry = humanDesignEntry(over.payload);
  const states: ChartState[] = [ok('human-design')];
  const entity = entityView({ name: 'Mira Chart', type: 'person' });
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({ ui_locale: over.locale ?? 'en', beginner_mode: over.beginner ?? false }),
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
const above = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  localStorage.clear();
  window.print = vi.fn();
});
afterEach(async () => {
  await setUiLocale('en');
});

describe('the Human Design print view', () => {
  it('kind=human-design draws the nine centres and the 36 channels above the tables, with no switch, no detail choice, no (i) and nothing recorded', async () => {
    const { api } = await setup('?kind=human-design');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mira Chart' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).toBe(humanDesignCentresWords('en').desc);
    expect(marks()).toHaveLength(45);
    expect(within(main()).queryByRole('radio')).toBeNull();
    expect(within(main()).queryByRole('combobox')).toBeNull();
    expect(main().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    const picture = main().querySelector('figure') as HTMLElement;
    expect(above(picture, within(main()).getByRole('table', { name: 'Centres' }))).toBe(true);
    expect(
      above(
        within(main()).getByRole('table', { name: 'Channels' }),
        main().querySelector('[data-section=moment]') as Element,
      ),
    ).toBe(true);
    expect(
      within(main()).getByRole('table', { name: 'Channels' }).querySelectorAll('tbody tr'),
    ).toHaveLength(36);
    expect(api.calls.every((c) => c.key.startsWith('GET '))).toBe(true);
    expect(await axeViolations()).toEqual([]);
  });

  it('draws the same picture for a word of another tab, and never echoes it', async () => {
    await setup(
      '?kind=human-design&layout=ashtakavarga&table=jupiter&orientation=north_up&x=%3Cb%3Eoops%3C%2Fb%3E',
    );
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(marks()).toHaveLength(45);
    expect(main().innerHTML).not.toContain('oops');
  });

  it('is one sentence above the tables for a chart of another pack, and no picture', async () => {
    const p = humanDesignPayloadFixture();
    await setup('?kind=human-design', {
      payload: { ...p, pack: { ...p.pack, pack: 'mine@1.0.0' } },
    });
    expect(await screen.findByText(humanDesignCentresWords('en').standardOnly)).toBeInTheDocument();
    expect(scenes()).toHaveLength(0);
    expect(within(main()).getAllByRole('table').length).toBeGreaterThan(0);
  });

  it('keeps a pinned mark without an (i) even in Beginner mode: nothing of the guides is asked for', async () => {
    const { api } = await setup('?kind=human-design', { beginner: true });
    await waitFor(() => expect(scenes()).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(main().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    expect(api.calls.filter((c) => c.key.includes('guides'))).toHaveLength(0);
  });

  it('is written in Chinese with the words of core', async () => {
    await setup('?kind=human-design', { locale: 'zh-CN' });
    await waitFor(() => expect(scenes()).toHaveLength(1));
    expect(caption()).toBe(humanDesignCentresWords('zh-CN').desc);
    // The picture and its twin (the page's own print note has the word).
    expect(main().querySelector('figure')?.textContent).not.toContain('会');
    expect(within(main()).getByRole('table', { name: '中心' }).textContent).not.toContain('会');
  });
});
