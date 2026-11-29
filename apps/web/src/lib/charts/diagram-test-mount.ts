// The chart page with diagram packs, for the tests of CP phase 3: `EntityCharts` on one tab (Mesoamerican, Feng Shui or Human Design: payloads
// core's providers write, computed, not published values), the settings with the kinds a person chose, and the two diagram routes answered from
// the example packs. `diagram-test-fixtures.ts` has the packs.
import type { ChartState, DiagramPackFiles, EntityChart, Settings } from '@seshatlas/core';
import type { PackKindId } from '@seshatlas/core/chartviz';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import { expect } from 'vitest';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import { settings as settingsStore } from '../settings.svelte.js';
import { mesoamericanEntryOf, mesoamericanPayloadOf } from './cycles-fixtures.js';
import { diagramPacks } from './diagram-packs.svelte.js';
import { diagramHandlers } from './diagram-test-fixtures.js';
import EntityCharts from './EntityCharts.svelte';
import { ASOF, fengShuiEntry, humanDesignEntry, ok } from './test-fixtures.js';

export type Tab = 'mesoamerican' | 'feng-shui' | 'human-design';
export const LIST = 'GET /api/chart-diagrams' as const;
export const ONE = 'GET /api/chart-diagrams/:ref' as const;
export const TITLE = 'Pictures from imported packs';
export const EXPORT = 'POST /api/entities/:id/charts/export' as const;

export const entryOf = async (tab: Tab, day = '2026-11-05'): Promise<EntityChart> =>
  (tab === 'mesoamerican'
    ? mesoamericanEntryOf(await mesoamericanPayloadOf(day))
    : tab === 'feng-shui'
      ? fengShuiEntry()
      : humanDesignEntry()) as unknown as EntityChart;

/** What the tab itself shows once it is drawn, so "no section" is asserted after the page is there. */
const tabReady = async (tab: Tab, locale: string) => {
  if (locale !== 'en') await screen.findAllByRole('heading', { level: 4 });
  else if (tab === 'human-design') await screen.findByRole('heading', { name: 'Design moment' });
  else
    await screen.findByRole('region', {
      name: tab === 'mesoamerican' ? 'Long Count' : 'Flying Stars',
    });
};

export async function mount(o: {
  tab: Tab;
  chosen?: readonly PackKindId[];
  packs?: readonly DiagramPackFiles[];
  gone?: readonly string[];
  entry?: (e: EntityChart) => EntityChart;
  /** The birth day of the Mesoamerican payload (default 2026-11-05). */
  day?: string;
  locale?: 'en' | 'zh-CN';
  settings?: Partial<Settings>;
  /** More routes (the export route), over the ones above. */
  extra?: Handlers;
}) {
  settingsStore.reset();
  diagramPacks.reset();
  const entry = (o.entry ?? ((e) => e))(await entryOf(o.tab, o.day));
  const states: ChartState[] = [ok(o.tab)];
  const entity = entityView({ name: 'Ada Nobody' });
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({
        ui_locale: o.locale ?? 'en',
        ...(o.chosen && o.chosen.length > 0 ? { chart_diagrams: { kinds: [...o.chosen] } } : {}),
        ...o.settings,
      }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts: [entry],
    }),
    'GET /api/methods': () => ({ items: [] }),
    ...diagramHandlers(o.packs ?? [], o.gone ?? []),
    ...o.extra,
  });
  await settingsStore.load();
  const view = render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await tabReady(o.tab, o.locale ?? 'en');
  return { api, entry, entity, view };
}

export const panel = () => screen.getByRole('tabpanel');
export const section = (title = TITLE) =>
  within(panel()).getByRole('heading', { name: title }).closest('section') as HTMLElement;
/** The section once its picture is drawn (the pack's files come after the list). */
export const drawn = (title = TITLE) =>
  waitFor(() => {
    const s = section(title);
    expect(s.querySelector('svg.scene')).not.toBeNull();
    return s;
  });
export const figure = (s: HTMLElement) => s.querySelector('figure.fig') as HTMLElement;
export const marks = (s: HTMLElement) =>
  Array.from(s.querySelectorAll<SVGElement>('svg.scene [data-mark]'));
export const rows = (s: HTMLElement) =>
  Array.from(s.querySelectorAll<HTMLElement>('table.calc tbody tr'));
