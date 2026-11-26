// The prompt composer's variable list and Feng Shui (MM.7): `{{feng_shui.*}}` is described as a calculation of names and numbers from the
// birth data and the property facts only while the switch is on; while it is off the server treats the names as plain unknown ones, so they
// get no description. (The prompt prefix is `feng_shui`, with an underscore.)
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

const NAMES = ['kua', 'flying_stars', 'annual', 'footer'];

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
        variables: NAMES.map((n) => ({ name: `feng_shui.${n}`, missing: false })),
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

describe('Prompt composer: {{feng_shui.*}}', () => {
  it('describes each variable as a calculation of names and numbers while the switch is on', async () => {
    setup({ feng_shui: { enabled: true } });
    await screen.findByText('feng_shui.kua');
    const vars = screen.getByRole('region', { name: 'Variables' });
    const row = (n: string) =>
      within(vars).getByText(`feng_shui.${n}`).closest('li') as HTMLElement;
    await vi.waitFor(() =>
      expect(row('kua')).toHaveTextContent(
        /The Kua number of the birth year and the gender, its trigram and group, and the eight mansions by compass point/,
      ),
    );
    expect(row('kua')).toHaveTextContent('(needs the querent’s birth data)');
    expect(row('flying_stars')).toHaveTextContent(
      /The facing as measured, the sitting and facing mountains, the period/,
    );
    expect(row('annual')).toHaveTextContent(
      /The annual stars for the year or date typed in Settings/,
    );
    for (const n of NAMES) expect(row(n)).toHaveTextContent(/\S/);
    // The footer is fixed text: no birth-data hint.
    expect(row('footer')).toHaveTextContent('calculation, not an interpretation');
    expect(row('footer')).not.toHaveTextContent('needs the querent');
    expect(await axeViolations()).toEqual([]);
  });

  it('gives them no description while the switch is off: they are plain unknown names', async () => {
    setup();
    await screen.findByText('feng_shui.kua');
    const vars = screen.getByRole('region', { name: 'Variables' });
    await vi.waitFor(() => expect(appSettings.current).not.toBeNull());
    const row = within(vars).getByText('feng_shui.kua').closest('li') as HTMLElement;
    expect(row).not.toHaveTextContent(/The Kua number/);
    expect(row).not.toHaveTextContent('needs the querent');
  });

  it('does not describe the Feng Shui names because another system is on', async () => {
    setup({ vedic: { enabled: true } });
    await screen.findByText('feng_shui.kua');
    await vi.waitFor(() => expect(appSettings.current).not.toBeNull());
    const vars = screen.getByRole('region', { name: 'Variables' });
    expect(within(vars).getByText('feng_shui.kua').closest('li')).not.toHaveTextContent(
      /The Kua number/,
    );
  });

  it('is written in zh-CN', async () => {
    setup({ feng_shui: { enabled: true } }, 'zh-CN');
    await screen.findByText('feng_shui.kua');
    const vars = screen.getByRole('region', { name: '变量' });
    await vi.waitFor(() =>
      expect(within(vars).getByText('feng_shui.kua').closest('li')).toHaveTextContent(
        '出生年份和性别的命卦数、它的卦和组，以及按方位排列的八宅；或它没有列出的原因。',
      ),
    );
  });
});
