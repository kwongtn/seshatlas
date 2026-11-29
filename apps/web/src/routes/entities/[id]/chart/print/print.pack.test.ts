// The print view of the picture of an imported diagram pack (CP phase 3, ADR-0134 item 5): `?kind=pack:<pack id>/<name>` with `&density=` and
// `&opt=<option>:<word>`, drawn from the installed pack above nothing else, with no controls, no Save and no (i), and with the label that the
// picture is the pack's and the credit line and the credits ON THE PAGE (they are on paper too). A word the pack does not declare is ignored and
// never echoed; a pack that is not there is a calm note, never a skeleton that stays; only reads are made. `print.test.ts` and
// `print.cycles.test.ts` keep the built-in kinds.
import type { ChartState, DiagramPackFiles } from '@seshatlas/core';
import { diagramCreditLine } from '@seshatlas/core/chartviz';
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { diagramPacks } from '#lib/charts/diagram-packs.svelte.js';
import {
  diagramHandlers,
  type ExampleName,
  kindOfPack,
  packFiles,
} from '#lib/charts/diagram-test-fixtures.js';
import { entryOf, type Tab } from '#lib/charts/diagram-test-mount.js';
import { ASOF, ok } from '#lib/charts/test-fixtures.js';
import { entityDetail, entityView } from '#lib/entities/test-fixtures.js';
import { setUiLocale } from '#lib/i18n/index.svelte.js';
import { setPage } from '#lib/llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '#lib/settings.svelte.js';
import { installFakeApi } from '../../../../../test/fake-api.js';
import { settings } from '../../../../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));

async function setup(
  query: (p: DiagramPackFiles) => string,
  o: { name: ExampleName; tab: Tab; installed?: boolean } = {
    name: 'feng-shui-compass',
    tab: 'feng-shui',
  },
) {
  settingsStore.reset();
  diagramPacks.reset();
  const p = packFiles(o.name);
  const entry = await entryOf(o.tab);
  const states: ChartState[] = [ok(o.tab)];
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
    ...diagramHandlers(o.installed === false ? [] : [p]),
  });
  setPage(`/entities/${entity.id}/chart/print${query(p)}`, { id: entity.id });
  await settingsStore.load();
  const view = render(Page);
  return { api, entity, entry, p, ...view };
}
const main = () => screen.getByRole('main');
/** The drawn picture without the ids its instance made (`c23-title`). */
const picture = () =>
  main()
    .querySelector('svg.scene')
    ?.innerHTML.replace(/\bc\d+-/g, '');
const q = (p: DiagramPackFiles, rest = '') => `?kind=${encodeURIComponent(kindOfPack(p))}${rest}`;

beforeEach(() => {
  localStorage.clear();
  window.print = vi.fn();
});
afterEach(async () => {
  cleanup();
  await setUiLocale('en');
});

describe('the print view of a pack picture', () => {
  it('draws the pack from the installed pack, with the label and the credit line on the page, no control, no Save, no (i), and writes nothing', async () => {
    const { api, p } = await setup((p) => q(p, '&density=full'), {
      name: 'human-design-centres',
      tab: 'human-design',
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mira Chart' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(main().querySelectorAll('svg.scene')).toHaveLength(1));
    expect(within(main()).getByText('Chart type').nextElementSibling).toHaveTextContent(
      'Human Design',
    );
    expect(main()).toHaveTextContent(
      `Drawn by pack ${p.summary.id} 1.0.0, imported by an administrator.`,
    );
    expect(main().querySelector('[data-credit-line]')?.textContent).toBe(
      diagramCreditLine({ id: p.summary.id, version: p.summary.version }, p.summary.credits),
    );
    expect(within(main()).queryByRole('radio')).toBeNull();
    expect(within(main()).queryByRole('combobox')).toBeNull();
    expect(within(main()).queryByRole('button', { name: 'Save as a picture' })).toBeNull();
    expect(main().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    // The tab's own tables are not printed under a picture of a pack: the figure and its twin are the page.
    expect(within(main()).queryByRole('heading', { name: 'Design moment' })).toBeNull();
    expect(api.calls.every((c) => c.key.startsWith('GET '))).toBe(true);
    expect(document.title).toBe('Mira Chart · Human Design · Seshatlas');
  });

  it('takes the detail and the pack’s option words of the address, and ignores a word the pack does not declare (never echoed)', async () => {
    await setup((p) => q(p, '&opt=orientation:north_up&density=glyphs'));
    await waitFor(() => expect(main().querySelectorAll('svg.scene')).toHaveLength(1));
    const northSvg = picture();
    cleanup();
    await setup((p) => q(p, '&opt=orientation:south_up&density=glyphs'));
    await waitFor(() => expect(main().querySelectorAll('svg.scene')).toHaveLength(1));
    expect(picture()).not.toBe(northSvg);
    cleanup();
    // A word that is not the pack's, an option it lacks and a detail that is not one: the pack's defaults, and nothing of the address on the page.
    await setup((p) =>
      q(
        p,
        '&opt=orientation:sideways&opt=bogus:x&opt=orientation%3Anorth_up%3Bdrop&density=enormous',
      ),
    );
    await waitFor(() => expect(main().querySelectorAll('svg.scene')).toHaveLength(1));
    const defaultSvg = picture();
    expect(main()).not.toHaveTextContent(/sideways|bogus|enormous|drop/);
    cleanup();
    await setup((p) => q(p));
    await waitFor(() => expect(main().querySelectorAll('svg.scene')).toHaveLength(1));
    // No address choice at all draws the same picture as one made only of words it ignores.
    expect(picture()).toBe(defaultSvg);
  });

  it('says a pack that is not installed any more calmly, and never stays on a skeleton', async () => {
    await setup((p) => q(p), { name: 'feng-shui-compass', tab: 'feng-shui', installed: false });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mira Chart' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(main()).toHaveTextContent('This pack is not available any more.'));
    expect(main().querySelector('svg.scene')).toBeNull();
    expect(main().querySelector('[aria-busy="true"]')).toBeNull();
    expect(within(main()).queryByText('Not shown')).toBeNull();
  });
});
