// The prompt composer's variable list and the Hebrew date (MM.3b): `{{hebrew.*}}` is described as a calculation of the birth date only
// while the switch is on; while it is off the server treats the names as plain unknown ones, so they get no description.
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

const NAMES = ['date', 'omer', 'angel', 'footer'];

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
        variables: NAMES.map((n) => ({ name: `hebrew.${n}`, missing: false })),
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

describe('Prompt composer: {{hebrew.*}}', () => {
  it('describes each variable as a calculation of the birth date while the switch is on', async () => {
    setup({ hebrew: { enabled: true } });
    await screen.findByText('hebrew.date');
    const vars = screen.getByRole('region', { name: 'Variables' });
    const row = (n: string) => within(vars).getByText(`hebrew.${n}`).closest('li') as HTMLElement;
    await vi.waitFor(() =>
      expect(row('date')).toHaveTextContent(
        /Hebrew date of the birth date .* where the day begins/,
      ),
    );
    expect(row('date')).toHaveTextContent('(needs the querent’s birth data)');
    expect(row('omer')).toHaveTextContent(/day of the Omer count, 1 to 49/);
    expect(row('angel')).toHaveTextContent(/One of the 72 names for the birth/);
    for (const n of NAMES) expect(row(n)).toHaveTextContent(/\S/);
    // The footer is fixed text: no birth-data hint.
    expect(row('footer')).toHaveTextContent('calculation, not an interpretation');
    expect(row('footer')).not.toHaveTextContent('needs the querent');
    expect(await axeViolations()).toEqual([]);
  });

  it('gives them no description while the switch is off: they are plain unknown names', async () => {
    setup();
    await screen.findByText('hebrew.date');
    const vars = screen.getByRole('region', { name: 'Variables' });
    await vi.waitFor(() => expect(appSettings.current).not.toBeNull());
    const row = within(vars).getByText('hebrew.date').closest('li') as HTMLElement;
    expect(row).not.toHaveTextContent(/Hebrew date of the birth date/);
    expect(row).not.toHaveTextContent('needs the querent');
  });

  it('does not describe the Hebrew names because another system is on', async () => {
    setup({ mesoamerican: { enabled: true } });
    await screen.findByText('hebrew.date');
    await vi.waitFor(() => expect(appSettings.current).not.toBeNull());
    const vars = screen.getByRole('region', { name: 'Variables' });
    expect(within(vars).getByText('hebrew.date').closest('li')).not.toHaveTextContent(
      /Hebrew date of the birth date/,
    );
  });

  it('is written in zh-CN', async () => {
    setup({ hebrew: { enabled: true } }, 'zh-CN');
    await screen.findByText('hebrew.omer');
    const vars = screen.getByRole('region', { name: '变量' });
    await vi.waitFor(() =>
      expect(within(vars).getByText('hebrew.omer').closest('li')).toHaveTextContent(
        '俄梅珥计数的第几天（1 至 49）及当天的配对，或说明此日期不在计数之内。',
      ),
    );
  });
});
