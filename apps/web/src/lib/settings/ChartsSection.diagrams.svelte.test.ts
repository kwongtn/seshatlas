// The Charts page with the new group (CP phase 3): the picker of imported diagram packs sits under Appearance, its choice (`chart_diagrams`) is
// read from the settings as last saved and never from a copy taken when the form opened, so a save of the charts form, of the styles or of a
// second tick never undoes another; and the glyph upload sits in the Mesoamerican row for an administrator only, without submitting the form.
import {
  type ChartSettingsInput,
  type ChartSettingsView,
  explicitChartKeys,
  type MethodSummary,
  resolveChartSettings,
  type Settings,
} from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { diagramPacks } from '../charts/diagram-packs.svelte.js';
import { packFiles } from '../charts/diagram-test-fixtures.js';
import { glyphSets } from '../charts/glyph-sets.svelte.js';
import { i18n, setUiLocale } from '../i18n/index.svelte.js';
import { resetMethodCache } from '../methods/api.js';
import { settings } from '../settings.svelte.js';
import ChartsSection from './ChartsSection.svelte';

const MAYA = packFiles('maya-numerals').summary;
const COMPASS = packFiles('feng-shui-compass').summary;
const A = MAYA.kinds[0]?.kind as string;
const B = COMPASS.kinds[0]?.kind as string;
const STYLE: MethodSummary = {
  id: 'chart-style-default',
  name: 'Parchment',
  version: '1.0.0',
  ref: 'chart-style-default@1.0.0',
  adapter: 'chart-style',
  input_kind: 'chart',
  source: 'builtin',
  description: null,
  license_spdx: 'CC0-1.0',
  publisher: 'builtin',
  active: true,
  default: true,
};

beforeEach(() => {
  resetMethodCache();
  glyphSets.reset();
  diagramPacks.reset();
});
afterEach(async () => {
  session.reset();
  await setUiLocale('en');
  i18n.locale = 'en';
});

async function world(opts: { charts?: ChartSettingsInput } = {}) {
  let charts = opts.charts;
  let doc: Settings = fx.settings({ ui_locale: 'en' });
  const view = (): ChartSettingsView => ({
    ...resolveChartSettings(charts),
    explicit: explicitChartKeys(charts),
    packs: [],
  });
  const api = installFakeApi({
    'GET /api/settings': () => ({ ...doc, ...(charts ? { charts } : {}) }),
    'PUT /api/settings': ({ body }) => {
      doc = { ...doc, ...(body as object) } as Settings;
      return doc;
    },
    'GET /api/settings/charts': view,
    'PATCH /api/settings/charts': ({ body }) => {
      charts = { ...charts, ...body } as ChartSettingsInput;
      return view();
    },
    'GET /api/ephemeris': () => {
      throw new Error('no ephemeris here');
    },
    'GET /api/methods': () => ({ items: [STYLE] }),
    'GET /api/chart-diagrams': () => ({ items: [MAYA, COMPASS] }),
    'GET /api/glyph-sets': () => ({ items: [] }),
  });
  settings.reset();
  await settings.load(true);
  return { api, doc: () => doc };
}
/** The Charts form once it has loaded (before that, a placeholder section has the same name). */
const chartsRegion = async () => {
  await screen.findByRole('button', { name: /^Save/ });
  return screen.getByRole('region', { name: 'Charts' });
};
const picker = () => screen.findByRole('region', { name: 'Pictures from imported packs' });
const sentKinds = (api: Awaited<ReturnType<typeof world>>['api']) =>
  api
    .callsTo('PUT /api/settings')
    .map(
      (c) =>
        (c.input as { body: { chart_diagrams?: { kinds: string[] } } }).body.chart_diagrams?.kinds,
    );

describe('the picker on the Charts page', () => {
  it('comes after Appearance, and its choice survives a save of the charts form and a later save of another group', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = await world();
    render(ChartsSection);
    const region = within(await picker());
    expect(screen.getByRole('region', { name: 'Appearance' })).toBeInTheDocument();
    const names = (n: string) => region.findByRole('checkbox', { name: n });

    await user.click(await names('Long Count numerals (example)'));
    await waitFor(() => expect(sentKinds(api)).toEqual([[A]]));
    // the second tick is built from what the first saved, not from the page as it opened
    await user.click(await names('Eight sectors (example)'));
    await waitFor(() => expect(sentKinds(api)).toEqual([[A], [A, B]]));

    // the charts form saves its own group through PATCH and reloads the settings: the choice is still both
    await user.click(await screen.findByRole('button', { name: /Save.*Charts/ }));
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    const patch = (
      api.callsTo('PATCH /api/settings/charts')[0]?.input as { body: object } | undefined
    )?.body;
    expect(patch).not.toHaveProperty('chart_diagrams');
    await waitFor(() => expect(settings.current?.chart_diagrams?.kinds).toEqual([A, B]));
    expect(region.getByRole('checkbox', { name: 'Long Count numerals (example)' })).toBeChecked();
    expect(region.getByRole('checkbox', { name: 'Eight sectors (example)' })).toBeChecked();

    // a whole-document save of another section carries the group along, and un-ticking one keeps the other
    await user.click(region.getByRole('checkbox', { name: 'Long Count numerals (example)' }));
    await waitFor(() => expect(sentKinds(api)).toEqual([[A], [A, B], [B]]));
    const style = api.callsTo('PUT /api/settings').at(-1)?.input as { body: object };
    expect(style.body).toMatchObject({ chart_diagrams: { kinds: [B] } });
  });
});

describe('the glyph upload in the Mesoamerican row', () => {
  const stored: ChartSettingsInput = { mesoamerican: { enabled: true } };

  it('is there for an administrator, and its buttons do not submit the charts form', async () => {
    const user = userEvent.setup({ delay: null });
    session.set(fx.loggedInAs('ada', 'admin'));
    const { api } = await world({ charts: stored });
    render(ChartsSection);
    const form = await chartsRegion();
    await user.click(within(form).getByText('Add a set of your own pictures'));
    await user.upload(within(form).getByLabelText('Set file (.zip)'), new File(['PK'], 'set.zip'));
    await user.click(within(form).getByRole('button', { name: 'Review the set' }));
    await waitFor(() => expect(api.callsTo('POST /api/glyph-sets/validate')).toHaveLength(1));
    expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(0);
  });

  it('is not there for a member', async () => {
    session.set(fx.loggedInAs('bea', 'member'));
    await world({ charts: stored });
    render(ChartsSection);
    const form = await chartsRegion();
    await within(form).findByRole('combobox', { name: 'Day-sign glyphs' });
    expect(within(form).queryByText('Add a set of your own pictures')).toBeNull();
  });
});
