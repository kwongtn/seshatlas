// The "Day-sign glyphs" choice of the Mesoamerican row of the Charts form: shown only while the system is on; offers the built-in set,
// no glyphs and each of the person's own sets the server lists (never an id it does not list); a stored id the server no longer lists is
// named as lost and kept until the person picks another; a save sends the choice only when it changed (`null` is the built-in set).
import {
  type ChartSettingsInput,
  type ChartSettingsView,
  explicitChartKeys,
  type GlyphSetView,
  resolveChartSettings,
} from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { glyphSets } from '../charts/glyph-sets.svelte.js';
import { i18n, setUiLocale } from '../i18n/index.svelte.js';
import { resetMethodCache } from '../methods/api.js';
import { settings } from '../settings.svelte.js';
import ChartsSection from './ChartsSection.svelte';

afterEach(async () => {
  await setUiLocale('en');
  i18n.locale = 'en';
});
beforeEach(() => {
  resetMethodCache();
  glyphSets.reset();
});

const SWITCH = 'Show the Mesoamerican calendars';
const GLYPHS = 'Day-sign glyphs';
const BUILTIN = 'Built-in set (Wikimedia Commons, public domain)';
const NONE = 'No glyphs';
const GONE = 'Not found (the set was removed)';

const own = (id: string, name: string, licence: string): GlyphSetView => ({
  id,
  name,
  licence,
  attribution: null,
  source: null,
  monochrome: true,
  files: 20,
});
const SETS = [own('mine', 'My sprites', 'CC0-1.0'), own('other', 'Other art', 'CC-BY-4.0')];

interface World {
  stored?: ChartSettingsInput;
  /** The server's list; `'fails'` answers an error. */
  sets?: GlyphSetView[] | 'fails';
}
async function world(w: World = {}) {
  let stored = w.stored;
  const sets = w.sets ?? SETS;
  const view = (): ChartSettingsView => ({
    ...resolveChartSettings(stored),
    explicit: explicitChartKeys(stored),
    packs: [],
  });
  const api = installFakeApi({
    'GET /api/settings': () =>
      fx.settings({ ui_locale: 'en', ...(stored ? { charts: stored } : {}) }),
    'GET /api/settings/charts': view,
    'PATCH /api/settings/charts': ({ body }) => {
      const mm: Record<string, unknown> = { ...stored?.mesoamerican };
      for (const [k, v] of Object.entries(body.mesoamerican ?? {})) {
        if (v === null) delete mm[k];
        else mm[k] = v;
      }
      stored = { ...stored, mesoamerican: mm } as ChartSettingsInput;
      return view();
    },
    'GET /api/ephemeris': () => {
      throw new Error('no ephemeris here');
    },
    'GET /api/methods': () => ({ items: [] }),
    ...(sets === 'fails' ? {} : { 'GET /api/glyph-sets': () => ({ items: sets }) }),
  });
  settings.reset();
  await settings.load(true);
  return api;
}

const region = async () => {
  await screen.findByRole('button', { name: /^Save/ });
  return within(screen.getByRole('region', { name: 'Charts' }));
};
const sent = (api: Awaited<ReturnType<typeof world>>, n = 0) =>
  (api.callsTo('PATCH /api/settings/charts')[n]?.input as { body: ChartSettingsInput } | undefined)
    ?.body.mesoamerican ?? {};
const save = () => screen.getByRole('button', { name: /Save.*Charts/ });
const optionTexts = (el: HTMLElement) =>
  within(el)
    .getAllByRole('option')
    .map((o) => o.textContent);

describe('the day-sign glyph choice of the Charts form', () => {
  it('is shown only while the Mesoamerican system is on', async () => {
    await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.queryByRole('combobox', { name: GLYPHS })).toBeNull();
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.getByRole('combobox', { name: GLYPHS })).toBeInTheDocument();
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.queryByRole('combobox', { name: GLYPHS })).toBeNull();
  });

  it("offers the built-in set, no glyphs and the person's own sets, starts on the built-in set, and says where own sets go (no link)", async () => {
    await world({ stored: { mesoamerican: { enabled: true } } });
    render(ChartsSection);
    const r = await region();
    const select = r.getByRole('combobox', { name: GLYPHS });
    await waitFor(() => expect(within(select).getAllByRole('option')).toHaveLength(4));
    expect(optionTexts(select)).toEqual([
      BUILTIN,
      NONE,
      'My sprites (CC0-1.0)',
      'Other art (CC-BY-4.0)',
    ]);
    expect(select).toHaveValue('');
    expect(select).toHaveAccessibleDescription(
      'Your own sets go in the data folder, in a folder named glyph-sets: see the Glyph sets guide. Display only: it changes no calculation.',
    );
    // The guide is not in the app: the sentence names the folder and carries no link.
    const hint = document.getElementById(
      select.getAttribute('aria-describedby') ?? '',
    ) as HTMLElement;
    expect(within(hint).queryByRole('link')).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('sends nothing about the glyphs when the choice did not change', async () => {
    const api = await world({ stored: { mesoamerican: { enabled: true } } });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    await region();
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(api)).not.toHaveProperty('glyph_set');
    // The list is read once for the form, not again and again when it arrives.
    await waitFor(() => expect(glyphSets.items).not.toBeNull());
    await new Promise((r) => setTimeout(r, 100));
    expect(api.callsTo('GET /api/glyph-sets')).toHaveLength(1);
  });

  it("saves 'none', an id, and null (the built-in set) when the person goes back, each only when it changed", async () => {
    const api = await world({ stored: { mesoamerican: { enabled: true } } });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const select = r.getByRole('combobox', { name: GLYPHS });
    await waitFor(() => expect(within(select).getAllByRole('option')).toHaveLength(4));
    await user.selectOptions(select, NONE);
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(api, 0).glyph_set).toBe('none');
    await waitFor(() => expect(save()).not.toHaveAttribute('aria-busy'));
    await user.selectOptions(select, 'My sprites (CC0-1.0)');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(2));
    expect(sent(api, 1).glyph_set).toBe('mine');
    await waitFor(() => expect(save()).not.toHaveAttribute('aria-busy'));
    await user.selectOptions(select, BUILTIN);
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(3));
    expect(sent(api, 2)).toHaveProperty('glyph_set', null);
    // Saved as it is: a fourth save with the same choice sends nothing about it.
    await waitFor(() => expect(save()).not.toHaveAttribute('aria-busy'));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(4));
    expect(sent(api, 3)).not.toHaveProperty('glyph_set');
  });

  it('starts from a stored set and from a stored none', async () => {
    await world({ stored: { mesoamerican: { enabled: true, glyph_set: 'other' } } });
    const a = render(ChartsSection);
    const r = await region();
    await waitFor(() => expect(r.getByRole('combobox', { name: GLYPHS })).toHaveValue('other'));
    expect(
      within(r.getByRole('combobox', { name: GLYPHS })).getByRole('option', { selected: true }),
    ).toHaveTextContent('Other art (CC-BY-4.0)');
    a.unmount();
    await world({ stored: { mesoamerican: { enabled: true, glyph_set: 'none' } } });
    render(ChartsSection);
    const r2 = await region();
    expect(r2.getByRole('combobox', { name: GLYPHS })).toHaveValue('none');
  });

  it('names a stored id the server does not list as lost, keeps it until another is picked, and never offers an unlisted id otherwise', async () => {
    const api = await world({ stored: { mesoamerican: { enabled: true, glyph_set: 'gone' } } });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const select = r.getByRole('combobox', { name: GLYPHS });
    await waitFor(() => expect(optionTexts(select)).toContain(GONE));
    expect(optionTexts(select)).toEqual([
      BUILTIN,
      NONE,
      'My sprites (CC0-1.0)',
      'Other art (CC-BY-4.0)',
      GONE,
    ]);
    expect(select).toHaveValue('gone');
    expect(within(select).getByRole('option', { selected: true })).toHaveTextContent(GONE);
    expect(await axeViolations()).toEqual([]);
    // Saved untouched: the stored id is not rewritten.
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(api, 0)).not.toHaveProperty('glyph_set');
    // The person picks another set: that is saved.
    await user.selectOptions(select, 'My sprites (CC0-1.0)');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(2));
    expect(sent(api, 1).glyph_set).toBe('mine');
  });

  it('offers only the two fixed choices, and calls the stored id by its id, when the list cannot be read', async () => {
    await world({
      stored: { mesoamerican: { enabled: true, glyph_set: 'mine' } },
      sets: 'fails',
    });
    render(ChartsSection);
    const r = await region();
    const select = r.getByRole('combobox', { name: GLYPHS });
    await waitFor(() => expect(optionTexts(select)).toEqual([BUILTIN, NONE, 'mine']));
    expect(select).toHaveValue('mine');
    expect(screen.queryByText(GONE)).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it("is complete by keyboard: it comes after the K'iche' checkbox in the tab order and is operated like any select", async () => {
    const api = await world({ stored: { mesoamerican: { enabled: true } } });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const select = r.getByRole('combobox', { name: GLYPHS });
    await waitFor(() => expect(within(select).getAllByRole('option')).toHaveLength(4));
    r.getByRole('checkbox', { name: /K'iche'/ }).focus();
    await user.tab();
    expect(select).toHaveFocus();
    await user.selectOptions(select, NONE);
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(api).glyph_set).toBe('none');
  });

  it('is written in zh-CN', async () => {
    await world({ stored: { mesoamerican: { enabled: true } } });
    await setUiLocale('zh-CN');
    render(ChartsSection);
    await screen.findByRole('button', { name: /^保存/ });
    const r = within(screen.getByRole('region', { name: '排盘' }));
    const select = r.getByRole('combobox', { name: '日符图形' });
    await waitFor(() => expect(within(select).getAllByRole('option')).toHaveLength(4));
    expect(optionTexts(select)).toEqual([
      '内置图集（维基共享资源，公有领域）',
      '不显示图形',
      'My sprites（CC0-1.0）',
      'Other art（CC-BY-4.0）',
    ]);
    expect(select).toHaveAccessibleDescription(/glyph-sets/);
    expect(await axeViolations()).toEqual([]);
  });
});
