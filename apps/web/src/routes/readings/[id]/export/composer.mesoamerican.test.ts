// The prompt composer's variable list and the Mesoamerican calendars (MM.3a): `{{mesoamerican.*}}` is described as a calculation of the
// birth date only while the switch is on; while it is off the server treats the names as plain unknown ones, so they get no description.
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
  'long_count',
  'tzolkin',
  'haab',
  'calendar_round',
  'thirteen_day_group',
  'lord_of_night',
  'year_bearer',
  'aztec',
  'dreamspell',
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
        variables: NAMES.map((n) => ({ name: `mesoamerican.${n}`, missing: false })),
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

describe('Prompt composer: {{mesoamerican.*}}', () => {
  it('describes each variable as a calculation of the birth date while the switch is on', async () => {
    setup({ mesoamerican: { enabled: true } });
    await screen.findByText('mesoamerican.long_count');
    const vars = screen.getByRole('region', { name: 'Variables' });
    const row = (n: string) =>
      within(vars).getByText(`mesoamerican.${n}`).closest('li') as HTMLElement;
    await vi.waitFor(() =>
      expect(row('long_count')).toHaveTextContent(/Long Count of the birth date/),
    );
    expect(row('long_count')).toHaveTextContent('(needs the querent’s birth data)');
    expect(row('lord_of_night')).toHaveTextContent(/designation, G1 to G9/);
    for (const n of NAMES) expect(row(n)).toHaveTextContent(/\S/);
    // The footer is fixed text: no birth-data hint.
    expect(row('footer')).toHaveTextContent('calculation, not an interpretation');
    expect(row('footer')).not.toHaveTextContent('needs the querent');
    expect(await axeViolations()).toEqual([]);
  });

  it('gives them no description while the switch is off: they are plain unknown names', async () => {
    setup();
    await screen.findByText('mesoamerican.long_count');
    const vars = screen.getByRole('region', { name: 'Variables' });
    // Let the settings load, then check no description was added.
    await vi.waitFor(() => expect(appSettings.current).not.toBeNull());
    const row = within(vars).getByText('mesoamerican.long_count').closest('li') as HTMLElement;
    expect(row).not.toHaveTextContent(/Long Count of the birth date/);
    expect(row).not.toHaveTextContent('needs the querent');
  });

  it('is written in zh-CN', async () => {
    setup({ mesoamerican: { enabled: true } }, 'zh-CN');
    await screen.findByText('mesoamerican.tzolkin');
    const vars = screen.getByRole('region', { name: '变量' });
    await vi.waitFor(() =>
      expect(within(vars).getByText('mesoamerican.tzolkin').closest('li')).toHaveTextContent(
        '卓尔金历日：1 至 13 的数字和一个日符。',
      ),
    );
  });
});
