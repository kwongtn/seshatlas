// The prompt composer's variable list and KP (MM.5c): `{{kp.*}}` is described as a calculation of names and numbers from the birth data
// only while the switch is on; while it is off the server treats the names as plain unknown ones, so they get no description.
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

const NAMES = ['planets', 'cusps', 'footer'];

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
        variables: NAMES.map((n) => ({ name: `kp.${n}`, missing: false })),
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

describe('Prompt composer: {{kp.*}}', () => {
  it('describes each variable as a calculation of names and numbers while the switch is on', async () => {
    setup({ kp: { enabled: true } });
    await screen.findByText('kp.planets');
    const vars = screen.getByRole('region', { name: 'Variables' });
    const row = (n: string) => within(vars).getByText(`kp.${n}`).closest('li') as HTMLElement;
    await vi.waitFor(() =>
      expect(row('planets')).toHaveTextContent(
        /The nine bodies in the sidereal zodiac: longitude, sign, degree, nakshatra and the sign, star, sub and sub-sub lords of each/,
      ),
    );
    expect(row('planets')).toHaveTextContent('(needs the querent’s birth data)');
    expect(row('cusps')).toHaveTextContent(
      /The twelve house cusps with the same columns, or the reason they are not shown/,
    );
    for (const n of NAMES) expect(row(n)).toHaveTextContent(/\S/);
    // The footer is fixed text: no birth-data hint.
    expect(row('footer')).toHaveTextContent('calculation, not an interpretation');
    expect(row('footer')).not.toHaveTextContent('needs the querent');
    expect(await axeViolations()).toEqual([]);
  });

  it('gives them no description while the switch is off: they are plain unknown names', async () => {
    setup();
    await screen.findByText('kp.planets');
    const vars = screen.getByRole('region', { name: 'Variables' });
    await vi.waitFor(() => expect(appSettings.current).not.toBeNull());
    const row = within(vars).getByText('kp.planets').closest('li') as HTMLElement;
    expect(row).not.toHaveTextContent(/The nine bodies/);
    expect(row).not.toHaveTextContent('needs the querent');
  });

  it('does not describe the KP names because another system is on', async () => {
    setup({ vedic: { enabled: true } });
    await screen.findByText('kp.planets');
    await vi.waitFor(() => expect(appSettings.current).not.toBeNull());
    const vars = screen.getByRole('region', { name: 'Variables' });
    expect(within(vars).getByText('kp.planets').closest('li')).not.toHaveTextContent(
      /The nine bodies/,
    );
  });

  it('is written in zh-CN', async () => {
    setup({ kp: { enabled: true } }, 'zh-CN');
    await screen.findByText('kp.planets');
    const vars = screen.getByRole('region', { name: '变量' });
    await vi.waitFor(() =>
      expect(within(vars).getByText('kp.planets').closest('li')).toHaveTextContent(
        '九个天体在恒星黄道中的位置：黄经、星座、度数、Nakshatra，以及各自的星座守护星、Nakshatra 守护星、细分守护星和再细分守护星。',
      ),
    );
    expect(within(vars).getByText('kp.cusps').closest('li')).toHaveTextContent(
      '十二个宫头，列同上；或它们没有列出的原因。',
    );
  });
});
