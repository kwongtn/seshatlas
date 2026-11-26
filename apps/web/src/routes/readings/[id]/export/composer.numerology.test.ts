// The prompt composer's variable list and Numerology / Gematria (MM.3c): `{{numerology.*}}` and `{{gematria.*}}` are described as a calculation
// of numbers (from the birth date and the spelling typed on the entry) only while the switch is on; while it is off the server treats the
// names as plain unknown ones, so they get no description. The general hint "needs the querent's birth data" is not added: each description
// says what it needs itself.
import {
  type ChartSettingsInput,
  GEMATRIA_VARIABLE_KEYS,
  NUMEROLOGY_VARIABLE_KEYS,
} from '@seshatlas/core';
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

const NUMEROLOGY = [...NUMEROLOGY_VARIABLE_KEYS, 'footer'].map((k) => `numerology.${k}`);
const GEMATRIA = [...GEMATRIA_VARIABLE_KEYS, 'footer'].map((k) => `gematria.${k}`);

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
        variables: [...NUMEROLOGY, ...GEMATRIA].map((name) => ({ name, missing: false })),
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

describe('Prompt composer: {{numerology.*}} and {{gematria.*}}', () => {
  it('lists the variables core lists (the eleven numbers and the footer; the values and the footer)', () => {
    expect(NUMEROLOGY).toHaveLength(12);
    expect(GEMATRIA).toEqual(['gematria.values', 'gematria.footer']);
  });

  it('describes each numerology variable as a calculation of numbers while its switch is on, with no "needs the birth data" hint', async () => {
    setup({ numerology: { enabled: true } });
    await screen.findByText('numerology.life_path');
    const vars = screen.getByRole('region', { name: 'Variables' });
    const row = (n: string) => within(vars).getByText(n).closest('li') as HTMLElement;
    await vi.waitFor(() =>
      expect(row('numerology.life_path')).toHaveTextContent(
        'The life path number with its compound, from the date of birth',
      ),
    );
    expect(row('numerology.expression')).toHaveTextContent('from the spelling typed on the entry');
    expect(row('numerology.pinnacles')).toHaveTextContent('the ages each runs from and to');
    for (const n of NUMEROLOGY) {
      expect(row(n), n).toHaveTextContent(/\S/);
      expect(row(n), n).not.toHaveTextContent('needs the querent');
    }
    expect(row('numerology.footer')).toHaveTextContent('calculation, not an interpretation');
    // Gematria is off: its names stay plain unknown ones.
    expect(row('gematria.values')).not.toHaveTextContent(/The value of the spelling/);
    expect(await axeViolations()).toEqual([]);
  });

  it('describes the gematria variables while its switch is on', async () => {
    setup({ gematria: { enabled: true } });
    await screen.findByText('gematria.values');
    const vars = screen.getByRole('region', { name: 'Variables' });
    const row = (n: string) => within(vars).getByText(n).closest('li') as HTMLElement;
    await vi.waitFor(() =>
      expect(row('gematria.values')).toHaveTextContent(
        'The value of the spelling in Hebrew letters typed on the entry, in each cipher of the school',
      ),
    );
    expect(row('gematria.values')).not.toHaveTextContent('needs the querent');
    expect(row('gematria.footer')).toHaveTextContent('calculation, not an interpretation');
    expect(row('numerology.life_path')).not.toHaveTextContent(/life path number/);
  });

  it('gives them no description while the switches are off: they are plain unknown names', async () => {
    setup();
    await screen.findByText('numerology.life_path');
    await vi.waitFor(() => expect(appSettings.current).not.toBeNull());
    const vars = screen.getByRole('region', { name: 'Variables' });
    for (const n of ['numerology.life_path', 'gematria.values']) {
      const row = within(vars).getByText(n).closest('li') as HTMLElement;
      expect(row).not.toHaveTextContent(
        /from the (date of birth|spelling)|The value of the spelling/,
      );
      expect(row).not.toHaveTextContent('needs the querent');
    }
  });

  it('does not describe them because another system is on', async () => {
    setup({ vedic: { enabled: true } });
    await screen.findByText('numerology.life_path');
    await vi.waitFor(() => expect(appSettings.current).not.toBeNull());
    const vars = screen.getByRole('region', { name: 'Variables' });
    expect(within(vars).getByText('numerology.life_path').closest('li')).not.toHaveTextContent(
      /life path number/,
    );
  });

  it('is written in zh-CN', async () => {
    setup({ numerology: { enabled: true }, gematria: { enabled: true } }, 'zh-CN');
    await screen.findByText('numerology.life_path');
    const vars = screen.getByRole('region', { name: '变量' });
    await vi.waitFor(() =>
      expect(within(vars).getByText('numerology.life_path').closest('li')).toHaveTextContent(
        '由出生日期算出的生命路径数及其复合数；或它没有列出的原因。',
      ),
    );
    expect(within(vars).getByText('gematria.values').closest('li')).toHaveTextContent(
      '由条目上输入的希伯来字母拼写，在流派的每种计算方式下的数值',
    );
  });
});
