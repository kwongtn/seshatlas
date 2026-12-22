// Settings > Packs > Method packs (ADR-0045): the person chooses which pack new readings use.
import type { MethodSummary } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { i18n, setUiLocale } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import MethodPacks from './MethodPacks.svelte';

const builtin: MethodSummary = {
  id: 'iching',
  name: 'I Ching',
  version: '1.0.0',
  ref: 'iching@1.0.0',
  adapter: 'iching',
  input_kind: 'cast',
  source: 'builtin',
  license_spdx: 'CC0-1.0',
  locales: ['en', 'zh-CN'],
  default: true,
};
const wilhelm: MethodSummary = {
  id: 'kwongtn/iching-wilhelm',
  name: 'I Ching (Wilhelm)',
  version: '1.2.0',
  ref: 'kwongtn/iching-wilhelm@1.2.0',
  adapter: 'iching',
  input_kind: 'cast',
  source: 'import',
  license_spdx: 'CC-BY-4.0',
  locales: ['en'],
};

/** The server: `active` follows the saved setting, the built-in when none. */
async function server(packs: MethodSummary[], failPut?: Response) {
  let stored = fx.settings();
  const api = installFakeApi({
    'GET /api/settings': () => stored,
    'PUT /api/settings': ({ body }) => {
      if (failPut) return failPut;
      stored = { ...stored, ...body, updated_at: '2026-10-31T17:48:00+08:00' };
      return stored;
    },
    'GET /api/methods': () => {
      const id = stored.method_packs?.active?.iching;
      const chosen = packs.find((p) => p.id === id) ?? packs.find((p) => p.default);
      return { items: packs.map((p) => ({ ...p, active: p === chosen })) };
    },
  });
  await settings.load(true);
  return api;
}

beforeEach(() => settings.reset());
afterEach(async () => {
  await setUiLocale('en');
  i18n.locale = 'en';
});

describe('MethodPacks', () => {
  it('reads the list again after a pack was installed on the same page', async () => {
    const packs = [builtin];
    await server(packs);
    const { rerender } = render(MethodPacks, { refresh: 0 });
    const region = within(await screen.findByRole('region', { name: 'Method packs' }));
    expect(region.queryByRole('heading', { level: 4, name: 'I Ching (Wilhelm)' })).toBeNull();
    packs.push(wilhelm);
    await rerender({ refresh: 1 });
    expect(
      await region.findByRole('heading', { level: 4, name: 'I Ching (Wilhelm)' }),
    ).toBeInTheDocument();
  });

  it('gives a rules pack no choice and no "In use"', async () => {
    const rules: MethodSummary = {
      ...wilhelm,
      id: 'mine',
      name: 'Mine',
      ref: 'mine@1.0.0',
      adapter: 'rules',
      input_kind: 'none',
    };
    await server([rules, { ...rules, id: 'other', name: 'Other', ref: 'other@1.0.0' }]);
    render(MethodPacks);
    const region = within(await screen.findByRole('region', { name: 'Method packs' }));
    expect(region.getByRole('heading', { level: 3, name: 'Rules' })).toBeInTheDocument();
    expect(region.getByText(/there is nothing to choose/)).toBeInTheDocument();
    expect(region.queryByRole('button', { name: /Use this one/ })).toBeNull();
    expect(region.queryByText('In use for new readings')).toBeNull();
  });

  it('lists the packs of a method, marks the one in use and switches on request', async () => {
    const api = await server([builtin, wilhelm]);
    render(MethodPacks);
    const region = within(await screen.findByRole('region', { name: 'Method packs' }));
    expect(
      region.getByText(/Readings you already saved keep the pack they were saved with/),
    ).toBeInTheDocument();
    expect(region.getByRole('heading', { level: 3, name: 'I Ching' })).toBeInTheDocument();
    const rows = region.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('In use for new readings'); // sorted by name: the built-in first
    expect(rows[1]).toHaveTextContent('I Ching (Wilhelm)');
    expect(rows[1]).toHaveTextContent('1.2.0');
    expect(rows[1]).toHaveTextContent('Imported');
    expect(rows[1]).toHaveTextContent('Licence: CC-BY-4.0');
    expect(rows[1]).toHaveTextContent('Languages: English');
    expect(region.getAllByText('In use for new readings')).toHaveLength(1);
    expect(region.queryByRole('button', { name: /I Ching$/ })).toBeNull(); // the pack in use has no button

    await userEvent.click(region.getByRole('button', { name: 'Use this one: I Ching (Wilhelm)' }));
    await waitFor(() =>
      expect(api.callsTo('PUT /api/settings').at(-1)?.input).toMatchObject({
        body: { method_packs: { active: { iching: 'kwongtn/iching-wilhelm' } } },
      }),
    );
    // The list is refreshed: the badge moved, the other pack now offers the button, focus is on the new row.
    const after = within(await screen.findByRole('region', { name: 'Method packs' }));
    await waitFor(() =>
      expect(after.getByRole('button', { name: 'Use this one: I Ching' })).toBeInTheDocument(),
    );
    expect(after.queryByRole('button', { name: /Wilhelm/ })).toBeNull();
    expect(after.getAllByRole('listitem')[1]).toHaveTextContent('In use for new readings');
    await waitFor(() =>
      expect(after.getByRole('heading', { level: 4, name: 'I Ching (Wilhelm)' })).toHaveFocus(),
    );
    expect(settings.current?.method_packs?.active).toEqual({ iching: 'kwongtn/iching-wilhelm' });
  });

  it('shows a single pack with its badge and no button', async () => {
    await server([builtin]);
    render(MethodPacks);
    const region = within(await screen.findByRole('region', { name: 'Method packs' }));
    expect(region.getByText('In use for new readings')).toBeInTheDocument();
    expect(region.queryByRole('button')).toBeNull();
  });

  it('renders nothing when no method pack is installed', async () => {
    await server([]);
    const { container } = render(MethodPacks);
    await waitFor(() => expect(container.querySelector('section')).toBeNull());
    expect(screen.queryByRole('region')).toBeNull();
  });

  it("shows the server's finding and keeps the list as it was", async () => {
    await server(
      [builtin, wilhelm],
      new Response(
        JSON.stringify({
          type: 'about:blank',
          title: 'Unknown method pack.',
          status: 422,
          code: 'VALIDATION_FAILED',
          errors: [
            {
              code: 'METHOD_PACK_UNKNOWN',
              detail: 'No such pack.',
              pointer: '/body/method_packs/active/iching',
            },
          ],
        }),
        { status: 422, headers: { 'content-type': 'application/problem+json' } },
      ),
    );
    render(MethodPacks);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Use this one: I Ching (Wilhelm)' }),
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Use this one: I Ching (Wilhelm)' }),
    ).toBeInTheDocument();
  });

  it('has no axe violations, in English and Chinese', async () => {
    await server([builtin, wilhelm]);
    const { unmount } = render(MethodPacks);
    await screen.findByRole('region', { name: 'Method packs' });
    expect(await axeViolations()).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    render(MethodPacks);
    const region = within(await screen.findByRole('region', { name: '方法包' }));
    expect(region.getByRole('button', { name: '用这个：I Ching (Wilhelm)' })).toBeInTheDocument();
    expect(region.getByText('新读数使用中')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

// Chart-data packs (ADR-0052, ADR-0054): the same list, grouped by adapter, with the schools and presets they offer.
describe('MethodPacks: chart-data packs', () => {
  const chart = (
    over: Partial<MethodSummary> & Pick<MethodSummary, 'id' | 'adapter' | 'name'>,
  ): MethodSummary => ({
    version: '1.0.0',
    ref: `${over.id}@1.0.0`,
    input_kind: 'chart',
    source: 'builtin',
    license_spdx: 'CC0-1.0',
    locales: ['en', 'zh-CN', 'zh-TW'],
    ...over,
  });
  const ziweiDefault = chart({
    id: 'ziwei-default',
    adapter: 'ziwei',
    name: '紫微斗数 (default)',
    default: true,
    schools: [
      { id: 'default', name: 'Common school', description: null, source: null },
      { id: 'zhongzhou', name: 'Zhongzhou school', description: null, source: null },
    ],
    default_school: 'default',
  });
  const ziweiMine = chart({
    id: 'me/ziwei-mine',
    adapter: 'ziwei',
    name: '紫微斗数 (mine)',
    source: 'import',
    locales: ['zh-CN'],
    schools: [{ id: 'mine', name: 'My school', description: null, source: null }],
    default_school: 'mine',
  });
  const west = chart({
    id: 'western-astrology',
    adapter: 'western-astrology',
    name: 'Western astrology',
    default: true,
    presets: [
      { id: 'modern', name: 'Modern', description: null, source: null },
      { id: 'tight', name: 'Tight', description: null, source: null },
    ],
    default_preset: 'modern',
  });

  async function chartServer(packs: MethodSummary[]) {
    let stored = fx.settings();
    const api = installFakeApi({
      'GET /api/settings': () => stored,
      'PUT /api/settings': ({ body }) => {
        stored = { ...stored, ...body, updated_at: '2026-11-06T09:00:00+08:00' };
        return stored;
      },
      'GET /api/methods': () => {
        const chosen = stored.method_packs?.active ?? {};
        return {
          items: packs.map((p) => ({
            ...p,
            active: chosen[p.adapter] ? chosen[p.adapter] === p.id : p.default === true,
          })),
        };
      },
    });
    await settings.load(true);
    return api;
  }

  it('groups the packs by adapter, lists their schools and presets, and says what a chart-data pack is', async () => {
    await chartServer([ziweiDefault, ziweiMine, west]);
    render(MethodPacks);
    const region = within(await screen.findByRole('region', { name: 'Method packs' }));
    expect(region.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Western astrology',
      '紫微斗数 (default)',
    ]);
    const rows = region.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Orb presets: Modern, Tight');
    expect(rows[1]).toHaveTextContent('Schools: Common school, Zhongzhou school');
    expect(rows[2]).toHaveTextContent('Schools: My school');
    // Readable language names, not codes.
    expect(rows[1]).toHaveTextContent(/Languages: English, .*Chinese.*, .*Chinese/);
    expect(rows[1]).not.toHaveTextContent('zh-CN');
    expect(
      region.getByText(
        /Chart data packs let you replace star tables, schools, aspects and orbs with your own YAML/,
      ),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('uses another chart-data pack for new charts with “Use this one”, by keyboard', async () => {
    const api = await chartServer([ziweiDefault, ziweiMine, west]);
    render(MethodPacks);
    const region = within(await screen.findByRole('region', { name: 'Method packs' }));
    const button = region.getByRole('button', { name: 'Use this one: 紫微斗数 (mine)' });
    button.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(api.callsTo('PUT /api/settings').at(-1)?.input).toMatchObject({
        body: { method_packs: { active: { ziwei: 'me/ziwei-mine' } } },
      }),
    );
    const after = within(await screen.findByRole('region', { name: 'Method packs' }));
    await waitFor(() =>
      expect(
        after.getByRole('button', { name: 'Use this one: 紫微斗数 (default)' }),
      ).toBeInTheDocument(),
    );
  });

  it.each(['zh-CN', 'zh-TW'] as const)(
    '%s: no axe violations and language names in Chinese',
    async (locale) => {
      await chartServer([ziweiDefault, west]);
      await setUiLocale(locale);
      render(MethodPacks);
      const region = within(await screen.findByRole('region', { name: /^(方法包|方法包)$/ }));
      expect(region.getAllByRole('listitem')[0]).toHaveTextContent(/(语言|語言)：英[文语語].*中文/);
      expect(await axeViolations()).toEqual([]);
    },
  );

  it('lists chart styles under Appearance, with no "Use this one" (they are chosen per family in Settings > Charts)', async () => {
    const style = (id: string, name: string, over: Partial<MethodSummary> = {}): MethodSummary => ({
      id,
      name,
      version: '1.0.0',
      ref: `${id}@1.0.0`,
      adapter: 'chart-style',
      input_kind: 'chart',
      source: 'builtin',
      license_spdx: 'CC0-1.0',
      ...over,
    });
    await server([
      builtin,
      style('chart-style-default', 'Parchment', { default: true, active: true }),
      style('chart-style-print', 'Print'),
    ]);
    render(MethodPacks);
    const region = within(await screen.findByRole('region', { name: 'Method packs' }));
    expect(region.getByRole('heading', { level: 3, name: 'Appearance' })).toBeInTheDocument();
    expect(region.getByRole('heading', { level: 4, name: 'Print' })).toBeInTheDocument();
    expect(region.queryByRole('button', { name: /Use this one: (Print|Parchment)/ })).toBeNull();
    expect(
      region.getByText('Chart styles are chosen in Settings, Charts, Appearance.'),
    ).toBeInTheDocument();
  });
  it('lists diagram packs under their own heading, with no "Use this one" and no "In use" (their pictures are ticked in Settings > Charts)', async () => {
    const diagram = (id: string, name: string): MethodSummary => ({
      id,
      name,
      version: '1.0.0',
      ref: `${id}@1.0.0`,
      adapter: 'chart-diagram',
      input_kind: 'chart',
      source: 'import',
      license_spdx: 'CC0-1.0',
    });
    await server([builtin, diagram('diagram-a', 'Numerals A'), diagram('diagram-b', 'Numerals B')]);
    render(MethodPacks);
    const region = within(await screen.findByRole('region', { name: 'Method packs' }));
    expect(
      region.getByRole('heading', { level: 3, name: 'Pictures from imported packs' }),
    ).toBeInTheDocument();
    expect(region.getByRole('heading', { level: 4, name: 'Numerals B' })).toBeInTheDocument();
    expect(region.queryByRole('button', { name: /Use this one: Numerals/ })).toBeNull();
    expect(region.getAllByText('In use for new readings')).toHaveLength(1); // the I Ching only
    expect(
      region.getByText(/Diagram pack pictures are ticked in Settings, Charts/),
    ).toBeInTheDocument();
  });
});
