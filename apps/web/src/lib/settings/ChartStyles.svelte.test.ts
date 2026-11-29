// Settings > Charts > Appearance (ADR-0075): a style per picture family from the installed chart-style packs, saved at once,
// a sample chart in light and dark that follows the choice, the notice when a chosen style is gone, and the words in every language.
import type { MethodSummary } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import ToastHost from '../components/ToastHost.svelte';
import { i18n, setUiLocale } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import ChartStyles from './ChartStyles.svelte';

afterEach(async () => {
  await setUiLocale('en');
  i18n.locale = 'en';
});

const style = (id: string, name: string, over: Partial<MethodSummary> = {}): MethodSummary => ({
  id,
  name,
  version: '1.0.0',
  ref: `${id}@1.0.0`,
  adapter: 'chart-style',
  input_kind: 'chart',
  source: 'builtin',
  description: null,
  license_spdx: 'CC0-1.0',
  publisher: 'builtin',
  active: false,
  default: false,
  ...over,
});
const DEFAULT = style('chart-style-default', 'Parchment', {
  default: true,
  active: true,
  description: 'The look the pictures have always had.',
});
const PRINT = style('chart-style-print', 'Print (black and white)');
const MINE = style('my-style', 'My own look', {
  source: 'import',
  publisher: 'A. Author',
  license_spdx: 'MIT',
  version: '2.1.0',
  ref: 'my-style@2.1.0',
});
const METHODS = [
  PRINT,
  DEFAULT,
  MINE,
  style('iching', 'I Ching', { adapter: 'iching', input_kind: 'cast' }),
];

async function open(
  stored: Record<string, string> | undefined = undefined,
  methods = METHODS,
  fail = false,
) {
  let doc = fx.settings(stored ? { chart_styles: stored } : {});
  const api = installFakeApi({
    'GET /api/settings': () => doc,
    'PUT /api/settings': ({ body }) => {
      if (fail) throw Object.assign(new Error('x'), { code: 'INTERNAL' });
      doc = { ...doc, ...(body as object) } as typeof doc;
      return doc;
    },
  });
  settings.reset();
  await settings.load(true);
  const view = render(ChartStyles, { methods });
  return { api, ...view };
}
const region = () => within(screen.getByRole('region', { name: 'Appearance' }));
const group = (name: string) => within(screen.getByRole('group', { name }));
const saved = (api: Awaited<ReturnType<typeof open>>['api']) =>
  (api.callsTo('PUT /api/settings')[0]?.input as { body: { chart_styles: unknown } } | undefined)
    ?.body.chart_styles;
const src = (img: HTMLElement) => new URL((img as HTMLImageElement).src, 'http://localhost');

describe('the Appearance part', () => {
  it('offers, for each family, the installed chart styles (the default first), and nothing that is not a chart style', async () => {
    await open();
    for (const family of [
      'Western chart',
      '紫微斗数 · Zi Wei Dou Shu',
      '八字 · Four Pillars',
      'Vedic chart',
      'Calendar and cycle diagrams', // the fifth family (MM.D)
    ]) {
      const select = group(family).getByRole('combobox', { name: 'Style' });
      const labels = within(select)
        .getAllByRole('option')
        .map((o) => o.textContent);
      expect(labels).toEqual(['Parchment (default)', 'My own look', 'Print (black and white)']);
      expect((select as HTMLSelectElement).value).toBe('chart-style-default');
    }
  });

  it('names the style in use: version, publisher, licence and what it is', async () => {
    await open({ ziwei: 'my-style' });
    const zw = group('紫微斗数 · Zi Wei Dou Shu');
    expect(zw.getByText('Version 2.1.0')).toBeInTheDocument();
    expect(zw.getByText('Publisher: A. Author')).toBeInTheDocument();
    expect(zw.getByText('Licence: MIT')).toBeInTheDocument();
    const we = group('Western chart');
    expect(we.getByText('Publisher: builtin')).toBeInTheDocument();
    expect(we.getByText('The look the pictures have always had.')).toBeInTheDocument();
  });

  it('choosing a style saves it for that family only, and the preview follows', async () => {
    const user = userEvent.setup();
    const { api } = await open();
    render(ToastHost);
    const we = group('Western chart');
    const before = we.getAllByRole('img').map((i) => src(i).searchParams.get('style'));
    expect(before).toEqual(['chart-style-default@1.0.0', 'chart-style-default@1.0.0']);
    await user.selectOptions(we.getByRole('combobox', { name: 'Style' }), 'chart-style-print');
    await waitFor(() => expect(api.callsTo('PUT /api/settings')).toHaveLength(1));
    expect(saved(api)).toEqual({ western: 'chart-style-print' });
    await waitFor(() =>
      expect(we.getAllByRole('img').map((i) => src(i).searchParams.get('style'))).toEqual([
        'chart-style-print@1.0.0',
        'chart-style-print@1.0.0',
      ]),
    );
    const [light, dark] = we.getAllByRole('img') as HTMLImageElement[];
    expect(src(light as HTMLElement).searchParams.get('family')).toBe('western');
    expect(src(light as HTMLElement).searchParams.get('theme')).toBe('light');
    expect(src(dark as HTMLElement).searchParams.get('theme')).toBe('dark');
    expect(light?.alt).toBe(
      'Made-up sample Western chart in the style Print (black and white), Light theme.',
    );
    expect(await screen.findByText(/Style for the Western chart: Print/)).toBeInTheDocument();
    // The other families still show the default.
    expect(group('八字 · Four Pillars').getAllByRole('img')[0]).toHaveAttribute(
      'src',
      expect.stringContaining('style=chart-style-default'),
    );
  });

  it('has five rows, the fifth for the calendar and cycle diagrams (MM.D): a sample in light and dark in both languages, saving its choice for that family only', async () => {
    const user = userEvent.setup();
    const { api } = await open();
    render(ToastHost);
    expect(
      within(screen.getByRole('region', { name: 'Appearance' }))
        .getAllByRole('group', { name: /./ })
        .filter((g) => g.tagName === 'FIELDSET'),
    ).toHaveLength(5);
    const cy = group('Calendar and cycle diagrams');
    const [light, dark] = cy.getAllByRole('img') as HTMLImageElement[];
    expect(src(light as HTMLElement).searchParams.get('family')).toBe('cycles');
    expect(src(light as HTMLElement).searchParams.get('theme')).toBe('light');
    expect(src(dark as HTMLElement).searchParams.get('theme')).toBe('dark');
    expect(light?.alt).toBe(
      'Made-up sample Calendar and cycle diagrams in the style Parchment, Light theme.',
    );
    await user.selectOptions(cy.getByRole('combobox', { name: 'Style' }), 'chart-style-print');
    await waitFor(() => expect(api.callsTo('PUT /api/settings')).toHaveLength(1));
    expect(saved(api)).toEqual({ cycles: 'chart-style-print' });
    await waitFor(() =>
      expect(cy.getAllByRole('img').map((i) => src(i).searchParams.get('style'))).toEqual([
        'chart-style-print@1.0.0',
        'chart-style-print@1.0.0',
      ]),
    );
    expect(group('Vedic chart').getAllByRole('img')[0]).toHaveAttribute(
      'src',
      expect.stringContaining('style=chart-style-default'),
    );
  });

  it('has a row for the Vedic squares, with a sample in light and dark, and saves its choice for that family only (MM.5f)', async () => {
    const user = userEvent.setup();
    const { api } = await open();
    render(ToastHost);
    const vd = group('Vedic chart');
    const [light, dark] = vd.getAllByRole('img') as HTMLImageElement[];
    expect(src(light as HTMLElement).searchParams.get('family')).toBe('vedic');
    expect(src(light as HTMLElement).searchParams.get('theme')).toBe('light');
    expect(src(dark as HTMLElement).searchParams.get('theme')).toBe('dark');
    expect(light?.alt).toBe('Made-up sample Vedic chart in the style Parchment, Light theme.');
    await user.selectOptions(vd.getByRole('combobox', { name: 'Style' }), 'chart-style-print');
    await waitFor(() => expect(api.callsTo('PUT /api/settings')).toHaveLength(1));
    expect(saved(api)).toEqual({ vedic: 'chart-style-print' });
    await waitFor(() =>
      expect(vd.getAllByRole('img').map((i) => src(i).searchParams.get('style'))).toEqual([
        'chart-style-print@1.0.0',
        'chart-style-print@1.0.0',
      ]),
    );
    expect(await screen.findByText(/Style for the Vedic chart: Print/)).toBeInTheDocument();
    expect(group('Western chart').getAllByRole('img')[0]).toHaveAttribute(
      'src',
      expect.stringContaining('style=chart-style-default'),
    );
  });

  it('choosing the default again removes the choice', async () => {
    const user = userEvent.setup();
    const { api } = await open({ western: 'chart-style-print', bazi: 'my-style' });
    await user.selectOptions(
      group('Western chart').getByRole('combobox', { name: 'Style' }),
      'chart-style-default',
    );
    await waitFor(() => expect(api.callsTo('PUT /api/settings')).toHaveLength(1));
    expect(saved(api)).toEqual({ bazi: 'my-style' });
  });

  it('says so when the chosen style is no longer installed, and shows the default', async () => {
    await open({ western: 'vanished' });
    const we = group('Western chart');
    expect(we.getByRole('note')).toHaveTextContent(
      /“vanished”, is not installed any more, so the default style is used/,
    );
    expect((we.getByRole('combobox', { name: 'Style' }) as HTMLSelectElement).value).toBe(
      'chart-style-default',
    );
    expect(src(we.getAllByRole('img')[0] as HTMLElement).searchParams.get('style')).toBe(
      'chart-style-default@1.0.0',
    );
    expect(group('八字 · Four Pillars').queryByRole('note')).toBeNull();
  });

  it('a failed save keeps the old style on the control and says why', async () => {
    const user = userEvent.setup();
    await open(undefined, METHODS, true);
    const select = group('Western chart').getByRole('combobox', {
      name: 'Style',
    }) as HTMLSelectElement;
    await user.selectOptions(select, 'chart-style-print');
    await waitFor(() => expect(select.value).toBe('chart-style-default'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('a preview that cannot be drawn says so in words', async () => {
    await open();
    const img = group('Western chart').getAllByRole('img')[0] as HTMLElement;
    img.dispatchEvent(new Event('error'));
    expect(
      await within(screen.getByRole('group', { name: 'Preview of the Western chart' })).findByText(
        'The preview could not be drawn.',
      ),
    ).toBeInTheDocument();
  });

  it('is not shown when no chart style is installed', async () => {
    await open(undefined, [METHODS[3] as MethodSummary]);
    expect(screen.queryByRole('region', { name: 'Appearance' })).toBeNull();
  });

  it('has no axe violations, and every word is in the catalog in each language', async () => {
    await open({ ziwei: 'vanished' });
    expect(await axeViolations()).toEqual([]);
    expect(
      region().getByText('A made-up sample chart, not anyone’s birth data.', { exact: false }),
    ).toBeInTheDocument();
    for (const locale of ['zh-CN', 'zh-TW'] as const) {
      await setUiLocale(locale);
      i18n.locale = locale;
      await waitFor(() =>
        expect(screen.getByRole('region', { name: /外观|外觀/ })).toBeInTheDocument(),
      );
      const text = document.body.textContent ?? '';
      expect(text).not.toMatch(/charts\.style\./);
      expect(await axeViolations()).toEqual([]);
    }
  });
});
