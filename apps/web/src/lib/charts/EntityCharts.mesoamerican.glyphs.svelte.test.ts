// The day-sign glyphs of the Mesoamerican tab: a glyph beside every Maya day sign (the Tzolk'in sign, the one in the Calendar Round,
// the first sign of the thirteen-day group, the year bearer) and never beside the Aztec day; the set comes from the settings (the
// built-in set, none, or one of the person's own that the server lists); the set's credit line sits under the Tzolk'in table; with
// `glyph_set: 'none'` the tab is the markup it was before glyphs existed (`__snapshots__/mesoamerican-no-glyphs.html`).
import { join } from 'node:path';
import {
  type ChartState,
  type GlyphSetView,
  mesoamericanProvider,
  type ProviderOptions,
  parsePack,
} from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import EntityCharts from './EntityCharts.svelte';
import { glyphSets } from './glyph-sets.svelte.js';
import { ASOF, ok } from './test-fixtures.js';

polyfillDialog();

const PACK = join(
  import.meta.dirname,
  '../../../../../packages/packs/methods/mesoamerican-default',
);

let chartData: ProviderOptions['chart_data'];
let chartPack: string;
beforeAll(async () => {
  const parsed = parsePack(await readPackDir(PACK));
  if (!parsed.ok) throw new Error('the built-in Mesoamerican pack did not load');
  const m = parsed.packs.find((p) => p.kind === 'method');
  if (m?.kind !== 'method') throw new Error('no method pack');
  chartData = m.data;
  chartPack = `${m.manifest.id}@${m.manifest.version}`;
});

type Entry = Awaited<ReturnType<typeof entry>>;
async function entry() {
  const payload = await mesoamericanProvider.compute(
    {
      occurred_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      birth: {
        datetime: '2012-12-21T12:00:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
        time_known: 'date_only',
        calendar: 'solar',
      },
    },
    { chart_data: chartData, chart_pack: chartPack },
  );
  return {
    ...ok('mesoamerican'),
    provider_version: '1',
    input_hash: 'hash',
    payload: JSON.parse(JSON.stringify(payload)),
    rendered_text: Object.fromEntries(
      (['zh-CN', 'zh-TW', 'en'] as const).map((l) => [l, mesoamericanProvider.render(payload, l)]),
    ),
  };
}

/** The tab with the given `charts.mesoamerican.glyph_set` stored (undefined: never set). */
async function mount(
  glyphSet?: string | null,
  extra: Parameters<typeof installFakeApi>[0] = {},
  over: { edit?: (e: Entry) => void; locale?: 'en' | 'zh-CN' } = {},
) {
  settingsStore.reset();
  const e0 = await entry();
  over.edit?.(e0);
  const charts = [e0];
  const e = entityView();
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({
        ui_locale: over.locale ?? 'en',
        ...(glyphSet === undefined ? {} : { charts: { mesoamerican: { glyph_set: glyphSet } } }),
      }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts,
    }),
    'GET /api/methods': () => ({ items: [] }),
    ...extra,
  });
  await settingsStore.load();
  const view = render(EntityCharts, {
    entity: e,
    consent: entityDetail(e).consent,
    states: [ok('mesoamerican') as ChartState],
  });
  await screen.findByRole('tablist');
  await waitFor(() => expect(panel().querySelector('[data-section=long_count]')).not.toBeNull());
  return { api, view };
}

const panel = () => screen.getByRole('tabpanel');
/** The tab's markup without what changes between runs: the generated ids, the scoped class hashes and Svelte's empty block anchors. */
const markup = () =>
  panel()
    .innerHTML.replace(/mm-[^-"\s]+-([a-z_]+)/g, 'mm-ID-$1')
    .replace(/\s*svelte-[a-z0-9]+/g, '')
    .replace(/ class=""/g, '')
    .replace(/<!---->/g, '')
    .replace(/></g, '>\n<');

beforeEach(() => {
  localStorage.clear();
  glyphSets.reset();
});
afterEach(async () => {
  await setUiLocale('en');
});

describe('the Mesoamerican tab with no glyphs', () => {
  it("is, with glyph_set 'none', the markup it was before glyphs existed", async () => {
    await mount('none');
    await expect(markup()).toMatchFileSnapshot('./__snapshots__/mesoamerican-no-glyphs.html');
  });
});

const SIGNS = "Tzolk'in|Calendar Round|Thirteen-day group|Year bearer";
const BUILTIN_CREDIT =
  'Glyphs: Maya day signs (Wikimedia Commons, public domain). Public domain. Drawings by Ekwoman on Wikimedia Commons.';
const block = (name: string) => within(screen.getByRole('region', { name }));
const imgsIn = (name: string) => [...screen.getByRole('region', { name }).querySelectorAll('img')];
const srcs = (name: string) => imgsIn(name).map((i) => i.getAttribute('src'));
const BUILTIN = '/glyphs/mesoamerican-daysign';

const own = (over: Partial<GlyphSetView> = {}): GlyphSetView => ({
  id: 'mine',
  name: 'My sprites',
  licence: 'CC0-1.0',
  attribution: 'Drawn by me.',
  source: null,
  monochrome: false,
  files: 20,
  ...over,
});
const listing = (...items: GlyphSetView[]) => ({ 'GET /api/glyph-sets': () => ({ items }) });

describe('the glyphs of the built-in set', () => {
  it("stand beside every Maya day sign and beside no other value, and the credit line sits under the Tzolk'in table", async () => {
    await mount();
    const names = SIGNS.split('|');
    expect(srcs("Tzolk'in")).toEqual([`${BUILTIN}/tzolkin-ajaw.svg`]);
    expect(srcs('Calendar Round')).toEqual([`${BUILTIN}/tzolkin-ajaw.svg`]);
    expect(srcs('Thirteen-day group')).toEqual([`${BUILTIN}/tzolkin-kaban.svg`]);
    expect(srcs('Year bearer')).toEqual([`${BUILTIN}/tzolkin-kaban.svg`]);
    for (const n of names) expect(imgsIn(n)).toHaveLength(1);
    // Nothing else of the tab has a picture: not the Aztec day (it has other glyphs), not the counts.
    for (const n of ['Long Count', 'Haab', 'Lord of the Night', 'Aztec day'])
      expect(imgsIn(n)).toEqual([]);
    expect(panel().querySelectorAll('img')).toHaveLength(4);
    // The glyph is beside the sign's name, in the same cell, and the name is still the text.
    const sign = block("Tzolk'in").getByRole('row', { name: /^Sign/ });
    expect(sign.querySelector('td img')).not.toBeNull();
    expect(sign).toHaveTextContent('Ajaw');
    expect(block('Calendar Round').getByRole('row', { name: /^Tzolk'in/ })).toHaveTextContent(
      '4 Ajaw',
    );
    // Every one is decoration with a fixed size.
    for (const i of panel().querySelectorAll('img')) {
      expect(i).toHaveAttribute('alt', '');
      expect(i).toHaveAttribute('aria-hidden', 'true');
      expect(i).toHaveAttribute('width', '32');
      expect(i).toHaveClass('mono');
    }
    // The credit, once, under the Tzolk'in table (the Tzolk'in block's last note), as the manifest wrote it.
    const credits = screen.getAllByText(BUILTIN_CREDIT);
    expect(credits).toHaveLength(1);
    expect(credits[0]?.closest('section')).toHaveAttribute('data-section', 'tzolkin');
    expect(credits[0]?.previousElementSibling?.tagName).toBe('TABLE');
    expect(await axeViolations()).toEqual([]);
  });

  it('is the same when the setting is null, and needs no request for a list', async () => {
    const { api } = await mount(null);
    expect(panel().querySelectorAll('img')).toHaveLength(4);
    expect(api.callsTo('GET /api/glyph-sets')).toHaveLength(0);
  });

  it("shows the K'iche' name and the glyph together, the glyph first", async () => {
    await mount(
      undefined,
      {},
      {
        edit: (e) => {
          e.payload.options.show_kiche = true;
        },
      },
    );
    const row = block("Tzolk'in").getByRole('row', { name: /^Sign/ });
    expect(row).toHaveTextContent("Ajaw (K'iche': Ajpu')");
    expect(row.querySelector('td')?.firstElementChild?.firstElementChild?.tagName).toBe('IMG');
  });

  it('hides a picture that does not load, and the name stays', async () => {
    await mount();
    const first = imgsIn("Tzolk'in")[0] as Element;
    await fireEvent.error(first);
    expect(imgsIn("Tzolk'in")).toEqual([]);
    expect(block("Tzolk'in").getByRole('row', { name: /^Sign/ })).toHaveTextContent('Ajaw');
    expect(panel().querySelectorAll('img')).toHaveLength(3);
  });

  it('shows no picture and no credit for a sign whose label has no glyph key, and the names stay', async () => {
    await mount(
      undefined,
      {},
      {
        edit: (e) => {
          for (const l of Object.values(
            (e.payload as { labels: { maya: Record<string, { glyph?: string }> } }).labels.maya,
          ))
            delete l.glyph;
        },
      },
    );
    expect(panel().querySelectorAll('img')).toHaveLength(0);
    expect(screen.queryByText(/^Glyphs:/)).toBeNull();
    expect(block("Tzolk'in").getByRole('row', { name: /^Sign/ })).toHaveTextContent('Ajaw');
  });

  it('draws nothing from a glyph key that is not a plain key (a pack label is untrusted text)', async () => {
    await mount(
      undefined,
      {},
      {
        edit: (e) => {
          (e.payload as { labels: { maya: Record<string, { glyph?: string }> } }).labels.maya.ajaw =
            {
              ...(e.payload as { labels: { maya: Record<string, object> } }).labels.maya.ajaw,
              glyph: '../../api/settings',
            };
        },
      },
    );
    expect(imgsIn("Tzolk'in")).toEqual([]);
    expect(imgsIn('Thirteen-day group')).toHaveLength(1);
  });

  it('is written in the chart language: the credit line of zh-CN', async () => {
    await mount(undefined, {}, { locale: 'zh-CN' });
    await setUiLocale('zh-CN');
    await screen.findByRole('region', { name: '长计历' });
    expect(
      screen.getByText(
        '日符图形：Maya day signs (Wikimedia Commons, public domain)。Public domain。Drawings by Ekwoman on Wikimedia Commons.',
      ),
    ).toBeInTheDocument();
    expect(panel().querySelectorAll('img')).toHaveLength(4);
  });
});

describe("a person's own set", () => {
  it('is read once from the server, and its pictures and credit replace the built-in ones', async () => {
    const { api } = await mount('mine', listing(own()));
    await waitFor(() => expect(panel().querySelectorAll('img')).toHaveLength(4));
    expect(srcs("Tzolk'in")).toEqual(['/api/glyph-sets/mine/tzolkin-ajaw']);
    expect(srcs('Year bearer')).toEqual(['/api/glyph-sets/mine/tzolkin-kaban']);
    expect(imgsIn('Aztec day')).toEqual([]);
    expect(screen.getByText('Glyphs: My sprites. CC0-1.0. Drawn by me.')).toBeInTheDocument();
    expect(screen.queryByText(/Ekwoman/)).toBeNull();
    // A coloured set is shown as it is: the dark theme does not invert it.
    for (const i of panel().querySelectorAll('img')) expect(i).not.toHaveClass('mono');
    expect(api.callsTo('GET /api/glyph-sets')).toHaveLength(1);
    expect(await axeViolations()).toEqual([]);
  });

  it('is inverted in the dark theme when its manifest says one colour', async () => {
    await mount('mine', listing(own({ monochrome: true })));
    await waitFor(() => expect(panel().querySelectorAll('img')).toHaveLength(4));
    for (const i of panel().querySelectorAll('img')) expect(i).toHaveClass('mono');
  });

  it('has a credit line without the credit when the manifest gives none', async () => {
    await mount('mine', listing(own({ attribution: null, name: 'Mine.', licence: 'All mine.' })));
    expect(await screen.findByText('Glyphs: Mine. All mine.')).toBeInTheDocument();
  });

  it('shows nothing while the list is not read, and nothing (no error) when the list does not hold the id', async () => {
    await mount('gone', listing(own()));
    await waitFor(() => expect(glyphSets.items).not.toBeNull());
    expect(panel().querySelectorAll('img')).toHaveLength(0);
    expect(screen.queryByText(/^Glyphs:/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(block("Tzolk'in").getByRole('row', { name: /^Sign/ })).toHaveTextContent('Ajaw');
  });

  it('shows nothing when the list cannot be read', async () => {
    const { api } = await mount('mine');
    await waitFor(() => expect(api.callsTo('GET /api/glyph-sets')).toHaveLength(1));
    expect(panel().querySelectorAll('img')).toHaveLength(0);
    expect(screen.queryByText(/^Glyphs:/)).toBeNull();
  });
});

describe('no glyphs', () => {
  it("with 'none' shows no picture, no credit and makes no request for a list", async () => {
    const { api } = await mount('none');
    expect(panel().querySelectorAll('img')).toHaveLength(0);
    expect(screen.queryByText(/^Glyphs:/)).toBeNull();
    expect(api.callsTo('GET /api/glyph-sets')).toHaveLength(0);
  });
});
