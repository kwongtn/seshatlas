// "Save as a picture" on the Human Design centres and channels picture (MM.D, wave 4): one kind, so a dialog with no choice to make; it opens on
// that picture, says what leaves and sends the kind and the detail the tab shows, and no other option, through the one existing route and its
// gates (the picture is birth data and takes the chart gate; it reads no place). A chart calculated with another chart-data pack than the
// standard one has no picture to save: the one choice is greyed out with core's own sentence, nothing is asked of the server (whose one
// generic refusal, "cannot be calculated", would not be true of this case), nothing is listed as leaving, and nothing can be downloaded.
import { AppError, type ChartState } from '@seshatlas/core';
import { humanDesignCentresWords } from '@seshatlas/core/chartviz';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedIn, settings } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import EntityCharts from './EntityCharts.svelte';
import { ASOF, humanDesignEntry, humanDesignPayloadFixture, ok } from './test-fixtures.js';

polyfillDialog();

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>t</title><rect width="10" height="10" fill="#ffffff"/></svg>';
const EXPORT = 'POST /api/entities/:id/charts/export' as const;
type ExportBody = {
  chart: string;
  header: string;
  preview?: boolean | undefined;
  options: Record<string, unknown>;
};
const answer = () =>
  new Response(SVG, {
    status: 200,
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'content-disposition': 'attachment; filename="seshatlas-picture-2026-11-05-a1b2c3.svg"',
    },
  });
const refusal = (finding: string) =>
  new AppError('VALIDATION_FAILED', { detail: 'x', errors: [{ code: finding, detail: 'x' }] });

beforeEach(() => {
  localStorage.clear();
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:test/${++n}`);
  URL.revokeObjectURL = vi.fn();
  session.set(loggedIn);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await setUiLocale('en');
  session.reset();
});

/** The fixture chart as another chart-data pack calculated it. */
const otherPack = () => {
  const p = humanDesignPayloadFixture();
  return { ...p, pack: { ...p.pack, pack: 'my-own-tables@1.0.0' } };
};

async function setup(
  over: {
    payload?: ReturnType<typeof humanDesignPayloadFixture>;
    locale?: 'en' | 'zh-CN' | 'zh-TW';
    handler?: (body: ExportBody) => Response | Promise<Response>;
  } = {},
) {
  settingsStore.reset();
  const entry = humanDesignEntry(over.payload);
  const states: ChartState[] = [ok('human-design')];
  const entity = entityView({ name: 'Ada Nobody' });
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: over.locale ?? 'en' }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts: [entry],
    }),
    'GET /api/methods': () => ({ items: [] }),
    [EXPORT]: ({ body }) => (over.handler ? over.handler(body) : answer()),
  });
  await settingsStore.load();
  render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await screen.findByRole('tabpanel');
  await waitFor(() =>
    expect(within(screen.getByRole('tabpanel')).getAllByRole('table').length).toBeGreaterThan(0),
  );
  const user = userEvent.setup();
  return {
    user,
    exports: () => api.callsTo(EXPORT).map((c) => c.input as { body: ExportBody }),
    open: async (button = 'Save as a picture', title = 'Save this chart as a picture') => {
      await user.click(await screen.findByRole('button', { name: button }));
      return screen.findByRole('dialog', { name: title });
    },
  };
}
const panel = () => screen.getByRole('tabpanel');

describe('the dialog of a chart the picture is drawn for', () => {
  it('has one picture, so no choice to make; it says what leaves and sends the kind and the detail the tab shows, and no other option', async () => {
    const { user, open, exports } = await setup();
    await user.click(within(panel()).getByRole('radio', { name: 'Picture and table' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Every detail' }));
    const dialog = await open();
    expect(
      within(dialog).queryByRole('radio', { name: 'Human Design, centres and channels' }),
    ).toBeNull();
    await within(dialog).findByRole('img', { name: /Human Design, centres and channels/ });
    expect(exports()[0]?.body).toMatchObject({
      chart: 'human-design-centres',
      preview: true,
      options: { density: 'full' },
    });
    expect(Object.keys(exports()[0]?.body.options ?? {})).toEqual(['density']);
    expect(within(dialog).getByText(/^The nine centres and the 36 channels/)).toHaveTextContent(
      'No place name.',
    );
    expect(within(dialog).getByRole('button', { name: 'Download SVG' })).toBeEnabled();
    expect(await axeViolations()).toEqual([]);
  });

  it('sends the detail the person last chose even while the tab is a table', async () => {
    const { open, exports } = await setup();
    const dialog = await open();
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body).toMatchObject({
      chart: 'human-design-centres',
      options: { density: 'labelled' },
    });
  });

  it('answers a refusal of the route with its own plain words, and saves nothing', async () => {
    const { open } = await setup({
      handler: () => {
        throw refusal('CHART_NOT_COMPUTABLE');
      },
    });
    const dialog = await open();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /cannot be calculated right now/,
    );
    expect(within(dialog).getByRole('button', { name: 'Download SVG' })).toBeDisabled();
  });
});

describe('the dialog of a chart calculated with another chart-data pack', () => {
  it("greys the one picture out with core's sentence, asks the server for nothing, lists nothing as leaving and cannot download", async () => {
    const { open, exports } = await setup({ payload: otherPack() });
    const dialog = await open();
    const radio = within(dialog).getByRole('radio', {
      name: 'Human Design, centres and channels',
    });
    expect(radio).toBeDisabled();
    expect(radio).not.toBeChecked();
    const why = humanDesignCentresWords('en').standardOnly;
    expect(within(dialog).getByText(why)).toBeInTheDocument();
    expect(radio).toHaveAccessibleDescription(why);
    // Nothing was asked for, and nothing is shown as leaving or can be saved.
    await new Promise((r) => setTimeout(r, 400));
    expect(exports()).toHaveLength(0);
    expect(within(dialog).queryByRole('img')).toBeNull();
    expect(within(dialog).queryByRole('alert')).toBeNull();
    expect(within(dialog).queryByText('What this file shows')).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Download SVG' })).toBeDisabled();
    expect(screen.queryByText(/cannot be calculated right now/)).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it.each([
    ['zh-CN', '另存为图片', '把这张盘存成图片', '人类图·中心与通道'],
    ['zh-TW', '另存為圖片', '把這張盤存成圖片', '人類圖·中心與通道'],
  ] as const)('says the sentence of core in %s', async (locale, button, title, kind) => {
    const { open, exports } = await setup({ payload: otherPack(), locale });
    await setUiLocale(locale);
    const dialog = await open(button, title);
    expect(
      within(dialog).getByText(humanDesignCentresWords(locale).standardOnly),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: kind })).toBeDisabled();
    expect(exports()).toHaveLength(0);
  });
});
