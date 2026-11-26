// The prompt composer's variable list and Human Design (MM.6): `{{human_design.*}}` is described as a calculation of ids and numbers
// from the birth data only while the switch is on; while it is off the server treats the names as plain unknown ones, so they get no
// description. The prefix has an underscore (the engine accepts it).
import type { ChartSettingsInput } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastHost from '#lib/components/ToastHost.svelte';
import { i18n } from '#lib/i18n/index.svelte.js';
import {
  bundleRender,
  polyfillDialog,
  promptCatalog,
  setPage,
} from '#lib/llm/test-fixtures.svelte.js';
import { settings as appSettings } from '#lib/settings.svelte.js';
import { toasts } from '#lib/toast.svelte.js';
import { axeViolations } from '../../../../test/axe.js';
import { installFakeApi } from '../../../../test/fake-api.js';
import { ids, readingDetail, settings } from '../../../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));

const NAMES = [
  'design_instant',
  'birth',
  'design',
  'centres',
  'channels',
  'type_id',
  'authority_id',
  'profile',
  'definition_id',
  'cross',
  'footer',
];

function setup(charts?: ChartSettingsInput, locale: 'en' | 'zh-CN' = 'en') {
  appSettings.reset();
  installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: locale, ...(charts ? { charts } : {}) }),
    'GET /api/readings/:id': () => readingDetail(),
    'GET /api/prompts': () => promptCatalog(),
    'GET /api/prompts/personal': () => ({ blocks: [], templates: [] }),
    'GET /api/readings/:id/exports': () => [],
    'POST /api/readings/:id/bundle-preview': () =>
      bundleRender('# Preview', {
        token_estimate: 100,
        token_budget: 8000,
        variables: NAMES.map((n) => ({ name: `human_design.${n}`, missing: false })),
      }),
  });
  setPage(`/readings/${ids.reading}/export`, { id: ids.reading });
  render(ToastHost);
  render(Page);
}

beforeEach(() => {
  i18n.locale = 'en';
  polyfillDialog();
});
afterEach(() => toasts.clear());

describe('Prompt composer: {{human_design.*}}', () => {
  it('describes each variable as a calculation of ids and numbers from the birth data while the switch is on', async () => {
    setup({ human_design: { enabled: true } });
    await screen.findByText('human_design.design_instant');
    const vars = screen.getByRole('region', { name: 'Variables' });
    const row = (n: string) =>
      within(vars).getByText(`human_design.${n}`).closest('li') as HTMLElement;
    await vi.waitFor(() =>
      expect(row('design_instant')).toHaveTextContent(
        /The design moment \(UTC\): the instant at which the Sun stood 88 degrees/,
      ),
    );
    expect(row('design_instant')).toHaveTextContent('(needs the querent’s birth data)');
    expect(row('birth')).toHaveTextContent(
      /13 bodies at birth, one cell each: gate\.line\.colour\.tone\.base/,
    );
    expect(row('centres')).toHaveTextContent('The ids of the defined centres.');
    expect(row('cross')).toHaveTextContent(/four gate numbers/);
    for (const n of NAMES) expect(row(n)).toHaveTextContent(/\S/);
    // The footer is fixed text: no birth-data hint.
    expect(row('footer')).toHaveTextContent('calculation, not an interpretation');
    expect(row('footer')).not.toHaveTextContent('needs the querent');
    expect(await axeViolations()).toEqual([]);
  });

  it('gives them no description while the switch is off: they are plain unknown names', async () => {
    setup();
    await screen.findByText('human_design.design_instant');
    const vars = screen.getByRole('region', { name: 'Variables' });
    await vi.waitFor(() => expect(appSettings.current).not.toBeNull());
    const row = within(vars).getByText('human_design.design_instant').closest('li') as HTMLElement;
    expect(row).not.toHaveTextContent(/The design moment \(UTC\)/);
    expect(row).not.toHaveTextContent('needs the querent');
  });

  it('does not describe the Human Design names because another system is on', async () => {
    setup({ hebrew: { enabled: true } });
    await screen.findByText('human_design.design_instant');
    await vi.waitFor(() => expect(appSettings.current).not.toBeNull());
    const vars = screen.getByRole('region', { name: 'Variables' });
    expect(
      within(vars).getByText('human_design.design_instant').closest('li'),
    ).not.toHaveTextContent(/The design moment \(UTC\)/);
  });

  it('is written in zh-CN', async () => {
    setup({ human_design: { enabled: true } }, 'zh-CN');
    await screen.findByText('human_design.centres');
    const vars = screen.getByRole('region', { name: '变量' });
    await vi.waitFor(() =>
      expect(within(vars).getByText('human_design.centres').closest('li')).toHaveTextContent(
        '已定义的中心的编号。',
      ),
    );
  });
});
