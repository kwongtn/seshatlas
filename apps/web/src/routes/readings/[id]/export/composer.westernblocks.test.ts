// The prompt composer's variable list and the Western blocks (MM.4b): `{{western.lots}}`, `{{western.patterns}}` and
// `{{western.parallels}}` are described as calculations of the birth data only while the block's own option is on; while it is off
// the server treats the names as plain unknown ones, so they get no description. The other Western variables are as they were.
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

const NAMES = ['natal', 'lots', 'patterns', 'parallels', 'footer'].map((n) => `western.${n}`);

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

describe('Prompt composer: {{western.lots}}, {{western.patterns}}, {{western.parallels}}', () => {
  it('describes each as a calculation of the birth data while its option is on', async () => {
    setup({ western: { lots: true, patterns: true, parallels: true } });
    await vi.waitFor(async () =>
      expect(await rowOf('western.lots')).toHaveTextContent(/Arabic lots of the natal chart/),
    );
    const lots = await rowOf('western.lots');
    expect(lots).toHaveTextContent('(needs the querent’s birth data)');
    expect(await rowOf('western.patterns')).toHaveTextContent(
      /aspect patterns found among the natal bodies/,
    );
    expect(await rowOf('western.parallels')).toHaveTextContent(/declination of each natal planet/);
    expect(await axeViolations()).toEqual([]);
  });

  it('describes only the block whose option is on', async () => {
    setup({ western: { patterns: true } });
    await vi.waitFor(async () =>
      expect(await rowOf('western.patterns')).toHaveTextContent(/aspect patterns found/),
    );
    expect(await rowOf('western.lots')).not.toHaveTextContent(/Arabic lots of the natal chart/);
    expect(await rowOf('western.parallels')).not.toHaveTextContent(
      /declination of each natal planet/,
    );
  });

  it('gives them no description while the options are off or set to false: they are plain unknown names', async () => {
    setup({ western: { lots: false } });
    for (const n of ['lots', 'patterns', 'parallels']) {
      const row = await rowOf(`western.${n}`);
      expect(row).not.toHaveTextContent(/Arabic lots|aspect patterns found|declination of each/);
      expect(row).not.toHaveTextContent('needs the querent');
    }
  });

  it('leaves the old Western variables as they were, whatever the options', async () => {
    setup();
    expect(await rowOf('western.natal')).toHaveTextContent(
      /western natal planets, houses and angles/,
    );
    expect(await rowOf('western.footer')).toHaveTextContent('calculation, not an interpretation');
  });

  it('is written in zh-CN', async () => {
    setup({ western: { lots: true } }, 'zh-CN');
    await screen.findByText('western.lots');
    const vars = screen.getByRole('region', { name: '变量' });
    await vi.waitFor(() =>
      expect(within(vars).getByText('western.lots').closest('li')).toHaveTextContent(
        '本命盘的阿拉伯点：每个点的公式、星座、度数和宫位，以及所用的点组和日夜判定规则。',
      ),
    );
  });

  it('says in words that a block is switched off, not that the chart is unavailable (reason block_off)', async () => {
    const off = Object.fromEntries(
      ['lots', 'patterns', 'parallels'].map((n) => [`western.${n}`, 'block_off']),
    );
    setup(undefined, 'en', off);
    for (const n of ['lots', 'patterns', 'parallels']) {
      const row = await rowOf(`western.${n}`);
      await vi.waitFor(() =>
        expect(row).toHaveTextContent(
          'Left out: this block is switched off in Settings, Charts, Western chart.',
        ),
      );
      expect(row).not.toHaveTextContent('the chart is not available');
    }
  });

  it('says it in zh-CN too', async () => {
    setup(undefined, 'zh-CN', { 'western.lots': 'block_off' });
    await screen.findByText('western.lots');
    const vars = screen.getByRole('region', { name: '变量' });
    await vi.waitFor(() =>
      expect(within(vars).getByText('western.lots').closest('li')).toHaveTextContent(
        '已略去：这一块在“设置”→“排盘”→“西方星盘”里是关闭的。',
      ),
    );
  });
});
