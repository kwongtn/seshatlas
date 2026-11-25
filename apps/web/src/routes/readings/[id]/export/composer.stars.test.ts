// The prompt composer's variable list and the fixed-star block (MM.4b): `{{western.fixed_stars}}` is described as a calculation of the birth data
// only while the block's own option is on; while it is off the server treats the name as a plain unknown one, so it gets no description, and the
// server's reason `block_off` is said in words. The other Western variables are as they were.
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

const NAMES = ['natal', 'lots', 'fixed_stars', 'footer'].map((n) => `western.${n}`);

function setup(
  charts?: ChartSettingsInput,
  locale: 'en' | 'zh-CN' = 'en',
  missing: Record<string, string> = {},
) {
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
        variables: NAMES.map((name) =>
          missing[name] ? { name, missing: true, reason: missing[name] } : { name, missing: false },
        ),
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

const rowOf = async (name: string) => {
  await screen.findByText(name);
  await vi.waitFor(() => expect(appSettings.current).not.toBeNull());
  const vars = screen.getByRole('region', { name: 'Variables' });
  return within(vars).getByText(name).closest('li') as HTMLElement;
};

describe('Prompt composer: {{western.fixed_stars}}', () => {
  it('describes it as a calculation of the birth data while its option is on, with no meaning in the words', async () => {
    setup({ western: { fixed_stars: true } });
    await vi.waitFor(async () =>
      expect(await rowOf('western.fixed_stars')).toHaveTextContent(
        /The fixed stars in conjunction with a natal body: each star’s position and magnitude, the body and the orb, with the star set and the orbs used\./,
      ),
    );
    expect(await rowOf('western.fixed_stars')).toHaveTextContent(
      '(needs the querent’s birth data)',
    );
    // The other blocks stay unannounced while their own options are off.
    expect(await rowOf('western.lots')).not.toHaveTextContent(/Arabic lots of the natal chart/);
    expect(await axeViolations()).toEqual([]);
  });

  it('describes it beside the other blocks that are on', async () => {
    setup({ western: { lots: true, fixed_stars: true } });
    await vi.waitFor(async () =>
      expect(await rowOf('western.fixed_stars')).toHaveTextContent(/fixed stars in conjunction/),
    );
    expect(await rowOf('western.lots')).toHaveTextContent(/Arabic lots of the natal chart/);
  });

  it('gives it no description while the option is off or set to false: a plain unknown name', async () => {
    setup({ western: { fixed_stars: false } });
    const row = await rowOf('western.fixed_stars');
    expect(row).not.toHaveTextContent(/fixed stars in conjunction/);
    expect(row).not.toHaveTextContent('needs the querent');
  });

  it('leaves the old Western variables as they were, whatever the option', async () => {
    setup({ western: { fixed_stars: true } });
    expect(await rowOf('western.natal')).toHaveTextContent(
      /western natal planets, houses and angles/,
    );
    expect(await rowOf('western.footer')).toHaveTextContent('calculation, not an interpretation');
  });

  it('is written in zh-CN, without 会', async () => {
    setup({ western: { fixed_stars: true } }, 'zh-CN');
    await screen.findByText('western.fixed_stars');
    const vars = screen.getByRole('region', { name: '变量' });
    await vi.waitFor(() =>
      expect(within(vars).getByText('western.fixed_stars').closest('li')).toHaveTextContent(
        '与本命天体合相的恒星：每颗恒星的位置和星等、天体和容许度，以及所用的恒星组和容许度。',
      ),
    );
    expect(within(vars).getByText('western.fixed_stars').closest('li')?.textContent).not.toContain(
      '会',
    );
  });

  it('says in words that the block is switched off, not that the chart is unavailable (reason block_off)', async () => {
    setup(undefined, 'en', { 'western.fixed_stars': 'block_off' });
    const row = await rowOf('western.fixed_stars');
    await vi.waitFor(() =>
      expect(row).toHaveTextContent(
        'Left out: this block is switched off in Settings, Charts, Western chart.',
      ),
    );
    expect(row).not.toHaveTextContent('the chart is not available');
  });

  it('says it in zh-CN too', async () => {
    setup(undefined, 'zh-CN', { 'western.fixed_stars': 'block_off' });
    await screen.findByText('western.fixed_stars');
    const vars = screen.getByRole('region', { name: '变量' });
    await vi.waitFor(() =>
      expect(within(vars).getByText('western.fixed_stars').closest('li')).toHaveTextContent(
        '已略去：这一块在“设置”→“排盘”→“西方星盘”里是关闭的。',
      ),
    );
  });
});
