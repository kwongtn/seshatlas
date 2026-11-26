// The prompt composer's variable list and the three Vedic blocks (MM.5b and MM.5d): `{{vedic.vargas}}`, `{{vedic.ashtakavarga}}` and
// `{{vedic.rule_held}}` are described as a calculation of the birth data only while the block's own option is on (and Vedic is on); while it is
// off the server treats the name as a plain unknown one, and its reason `block_off` is said in words that name the Vedic settings, not the
// Western chart. The other Vedic variables are as they were.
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

const NAMES = ['grahas', 'vargas', 'ashtakavarga', 'rule_held', 'footer'].map((n) => `vedic.${n}`);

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

// The machine can be loaded: wait longer than the default second for the page to render.
const SLOW = { timeout: 20_000 };
const waitFor = <T>(fn: () => T | Promise<T>) => vi.waitFor(fn, SLOW);
const rowOf = async (name: string) => {
  await screen.findByText(name, undefined, SLOW);
  await waitFor(() => expect(appSettings.current).not.toBeNull());
  const vars = screen.getByRole('region', { name: 'Variables' });
  return within(vars).getByText(name).closest('li') as HTMLElement;
};

describe('Prompt composer: {{vedic.vargas}}, {{vedic.ashtakavarga}} and {{vedic.rule_held}}', () => {
  it('describes each as a calculation of the birth data while its option is on, with no meaning in the words', async () => {
    setup({ vedic: { enabled: true, vargas: true, ashtakavarga: true, rule_held: true } });
    await waitFor(async () =>
      expect(await rowOf('vedic.vargas')).toHaveTextContent(
        /The divisional charts: the rashi of each graha and the Ascendant in each division of the set, with the set and the rules used\./,
      ),
    );
    expect(await rowOf('vedic.vargas')).toHaveTextContent('(needs the querent’s birth data)');
    expect(await rowOf('vedic.ashtakavarga')).toHaveTextContent(
      /The points in each rashi for each graha and the Ascendant, and the seven added/,
    );
    expect(await rowOf('vedic.rule_held')).toHaveTextContent(
      /The placements that a rule of the pack asks about and that hold, counted by whole signs/,
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('describes only the blocks that are on, and none while Vedic itself is off', async () => {
    setup({ vedic: { enabled: true, ashtakavarga: true } });
    await waitFor(async () =>
      expect(await rowOf('vedic.ashtakavarga')).toHaveTextContent(/points in each rashi/),
    );
    expect(await rowOf('vedic.vargas')).not.toHaveTextContent(/divisional charts/);
    expect(await rowOf('vedic.rule_held')).not.toHaveTextContent(/placements that a rule/);
  });

  it('gives no description while the option is off, false, or Vedic is not shown', async () => {
    setup({ vedic: { enabled: true, vargas: false } });
    expect(await rowOf('vedic.vargas')).not.toHaveTextContent(/divisional charts/);
  });

  it('leaves the old Vedic variables as they were', async () => {
    setup({ vedic: { enabled: true, vargas: true } });
    expect(await rowOf('vedic.grahas')).toHaveTextContent(/The nine grahas in the sidereal zodiac/);
    expect(await rowOf('vedic.footer')).toHaveTextContent('calculation, not an interpretation');
  });

  it('says in words that a block is switched off in the Vedic settings (reason block_off)', async () => {
    setup(undefined, 'en', { 'vedic.vargas': 'block_off', 'western.lots': 'block_off' });
    const row = await rowOf('vedic.vargas');
    await waitFor(() =>
      expect(row).toHaveTextContent(
        'Left out: this block is switched off in Settings, Charts, Vedic.',
      ),
    );
    expect(row).not.toHaveTextContent('Western chart');
    expect(row).not.toHaveTextContent('the chart is not available');
  });

  it('is written in zh-CN, without 会', async () => {
    setup({ vedic: { enabled: true, vargas: true } }, 'zh-CN', {
      'vedic.ashtakavarga': 'block_off',
    });
    await screen.findByText('vedic.vargas', undefined, SLOW);
    const vars = screen.getByRole('region', { name: '变量' });
    await waitFor(() =>
      expect(within(vars).getByText('vedic.vargas').closest('li')).toHaveTextContent(
        '分盘：所选分盘组的每个分盘中，各行星和上升点所在的 Rashi，并写明用的分盘组和规则。',
      ),
    );
    expect(within(vars).getByText('vedic.vargas').closest('li')?.textContent).not.toContain('会');
    await waitFor(() =>
      expect(within(vars).getByText('vedic.ashtakavarga').closest('li')).toHaveTextContent(
        '已略去：这一块在“设置”→“排盘”→“吠陀占星”里是关闭的。',
      ),
    );
  });
});
