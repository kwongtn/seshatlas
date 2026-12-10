// "Save as a picture" (M7.5b, ADR-0073): the dialog on the Charts section, against the real route table (the fake validates every
// request exactly as the server will). The promises under test: the preview is the route with `preview: true` and writes no
// record; Download is the only call with `preview: false`; a choice the gates forbid is greyed out WITH its reason; every refusal
// is plain words with its fix and is never retried with something weaker; nothing but bounded choices is sent; the options are the
// live pictures'; object URLs are let go; focus comes back; en, zh-CN and zh-TW; axe. M7.6b (ADR-0074): SVG or PNG, text drawn as
// shapes or editable, the PNG size and background, remembered choices, and the two ways out of a character that cannot be drawn.
import { AppError, type ChartState, type EntityConsentState, type Settings } from '@seshatlas/core';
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
import { toasts } from '../toast.svelte.js';
import EntityCharts from './EntityCharts.svelte';
import { ASOF, allOk, chartsFixture, ok } from './test-fixtures.js';

polyfillDialog();

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>t</title><rect width="10" height="10" fill="#ffffff"/></svg>';
const EXPORT = 'POST /api/entities/:id/charts/export' as const;
const NAME = 'Ada Nobody';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const pngAnswer = (name: string) =>
  new Response(PNG_BYTES, {
    status: 200,
    headers: {
      'content-type': 'image/png',
      'content-disposition': `attachment; filename="${name}"`,
    },
  });
const answer = (name: string) =>
  new Response(SVG, {
    status: 200,
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'content-disposition': `attachment; filename="${name}"`,
    },
  });
const refusal = (code: ConstructorParameters<typeof AppError>[0], finding: string) =>
  new AppError(code, { detail: 'x', errors: [{ code: finding, detail: 'x' }] });

const made: string[] = [];
const blobs: Blob[] = [];
const revoked: string[] = [];
const clicked: { download: string; href: string }[] = [];
let n = 0;

beforeEach(() => {
  localStorage.clear();
  made.length = blobs.length = revoked.length = clicked.length = 0;
  n = 0;
  URL.createObjectURL = vi.fn((blob: Blob) => {
    blobs.push(blob);
    const url = `blob:test/${++n}`;
    made.push(url);
    return url;
  });
  URL.revokeObjectURL = vi.fn((url: string) => void revoked.push(url));
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push({ download: this.download, href: this.href });
  });
  session.set(loggedIn);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await setUiLocale('en');
  session.reset();
});

interface Setup {
  states?: ChartState[];
  consent?: Partial<EntityConsentState>;
  settings?: Partial<Settings>;
  handler?: (body: ExportBody) => Response | Promise<Response>;
  locale?: 'en' | 'zh-CN' | 'zh-TW';
  onrecorded?: () => void;
}
async function setup(props: Setup = {}) {
  settingsStore.reset();
  const charts = structuredClone(await chartsFixture('en'));
  const entity = entityView({ name: NAME });
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({ ui_locale: props.locale ?? 'en', ...(props.settings ?? {}) }),
    'GET /api/entities/:id/charts': ({ params, query }) => ({
      entity_id: params.id,
      as_of: query.as_of ?? ASOF,
      as_of_at: `${query.as_of ?? ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts,
    }),
    'GET /api/methods': () => ({ items: [] }),
    [EXPORT]: ({ body }) =>
      props.handler
        ? props.handler(body)
        : (body.format === 'png' ? pngAnswer : answer)(
            `seshatlas-western-wheel-2026-11-05-${body.preview ? 'preview' : 'a1b2c3'}.${body.format}`,
          ),
  });
  await settingsStore.load();
  render(EntityCharts, {
    entity,
    consent: { ...entityDetail(entity).consent, ...props.consent },
    states: props.states ?? allOk(),
    readonly: false,
    ...(props.onrecorded ? { onrecorded: props.onrecorded } : {}),
  });
  return { api, exports: () => api.callsTo(EXPORT).map((c) => c.input as { body: ExportBody }) };
}
type ExportBody = {
  chart: string;
  header: string;
  theme: string;
  preview?: boolean | undefined;
  as_of?: string | undefined;
  language?: string | undefined;
  options: Record<string, unknown>;
  format: string;
  text_mode?: string | undefined;
  png_size?: number | undefined;
  background?: string | undefined;
};

const westernTab = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('tab', { name: 'Western natal' }));
};
const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  const trigger = await screen.findByRole('button', { name: 'Save as a picture' });
  await user.click(trigger);
  return {
    trigger,
    dialog: await screen.findByRole('dialog', { name: 'Save this chart as a picture' }),
  };
};
const PLACE_HOME: Partial<Settings> = {
  redaction_defaults: { clipboard: 'none', file: 'pseudonymize' },
  redaction_options: { keep_birth_data: true, keep_locations: false, coarsen_dates: null },
};

describe('the preview', () => {
  it('is the route with preview:true, the exact bytes in an img blob URL, and no record', async () => {
    const user = userEvent.setup();
    const { exports } = await setup();
    await westernTab(user);
    const { dialog } = await openDialog(user);
    // Focus moved into the dialog, onto its first choice. The Western dialog has two pictures since MM.D wave 3 (the wheel and the grid of
    // elements and modalities), so its first group is the choice of the picture and not the header (approved flip: it was "Minimal").
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    expect(document.activeElement).toBe(
      within(dialog).getByRole('radio', { name: 'Western wheel' }),
    );
    const img = await within(dialog).findByRole('img');
    expect(img).toHaveAttribute('src', made[0]);
    expect(img.getAttribute('src')).toMatch(/^blob:/);
    // The alt text is the dialog's plain description, never a name.
    expect(img).toHaveAttribute(
      'alt',
      'Preview of the picture to be saved: Western wheel, Light colours, Minimal header.',
    );
    expect(img.getAttribute('alt')).not.toContain(NAME);
    const sent = exports();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toMatchObject({
      chart: 'western',
      format: 'svg',
      theme: 'light',
      header: 'minimal',
      as_of: ASOF,
      language: 'en',
      preview: true,
    });
    expect(within(dialog).getByRole('status')).toHaveTextContent('Preview updated.');
    expect(clicked).toHaveLength(0);
  });

  it('is asked for again after every change (once for a burst) and the old address is let go', async () => {
    const user = userEvent.setup();
    const { exports } = await setup();
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    await user.click(within(dialog).getByRole('radio', { name: /^With label/ }));
    await user.click(within(dialog).getByRole('radio', { name: /^Dark/ }));
    await waitFor(() => expect(exports()).toHaveLength(2));
    // Both changes were one burst: one more request, with both choices, and still only previews.
    expect(exports()[1]?.body).toMatchObject({ header: 'label', theme: 'dark', preview: true });
    await waitFor(() => expect(made).toHaveLength(2));
    expect(revoked).toEqual([made[0]]);
    expect(exports().every((c) => c.body.preview === true)).toBe(true);
  });

  it('is let go when the dialog closes, and focus returns to the button that opened it', async () => {
    const user = userEvent.setup();
    await setup();
    await westernTab(user);
    const { trigger, dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(revoked).toContain(made[0]);
    expect(trigger).toHaveFocus();
  });

  it('shows a calm loading line, then waits and tries again after Retry-After when another picture is being made', async () => {
    const user = userEvent.setup();
    let calls = 0;
    const { exports } = await setup({
      handler: () => {
        calls += 1;
        if (calls === 1)
          return new Response(JSON.stringify(refusal('RATE_LIMITED', 'EXPORT_BUSY').toProblem()), {
            status: 429,
            headers: { 'content-type': 'application/problem+json', 'retry-after': '0.05' },
          });
        return answer('seshatlas-western-wheel-2026-11-05-preview.svg');
      },
    });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    expect(await within(dialog).findByText(/Another picture is being made/)).toBeInTheDocument();
    expect(await within(dialog).findByRole('img')).toBeInTheDocument();
    expect(exports()).toHaveLength(2);
    expect(exports().every((c) => c.body.preview === true)).toBe(true);
  });

  it('can stop waiting, and then asks nothing more', async () => {
    const user = userEvent.setup();
    const { exports } = await setup({
      handler: () =>
        new Response(JSON.stringify(refusal('RATE_LIMITED', 'EXPORT_BUSY').toProblem()), {
          status: 429,
          headers: { 'content-type': 'application/problem+json', 'retry-after': '30' },
        }),
    });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await user.click(await within(dialog).findByRole('button', { name: 'Stop waiting' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'The picture could not be made.',
    );
    expect(within(dialog).getByRole('button', { name: 'Download SVG' })).toBeDisabled();
    expect(exports()).toHaveLength(1);
  });

  it('keeps focus inside the dialog when "Stop waiting" and "Try again" go away (review P2)', async () => {
    const user = userEvent.setup();
    let calls = 0;
    await setup({
      handler: () => {
        calls += 1;
        if (calls === 1)
          return new Response(JSON.stringify(refusal('RATE_LIMITED', 'EXPORT_BUSY').toProblem()), {
            status: 429,
            headers: { 'content-type': 'application/problem+json', 'retry-after': '30' },
          });
        return answer('seshatlas-western-wheel-2026-11-05-preview.svg');
      },
    });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    // The button the user pressed is removed: focus must not fall to the page behind the dialog.
    await user.click(await within(dialog).findByRole('button', { name: 'Stop waiting' }));
    const retry = await within(dialog).findByRole('button', { name: 'Try again' });
    await waitFor(() => expect(retry).toHaveFocus());
    await user.click(retry);
    await within(dialog).findByRole('img');
    expect(document.activeElement).not.toBe(document.body);
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });
});

describe('Download', () => {
  it('is the only call with preview:false, takes the name from the answer, toasts, closes and returns focus', async () => {
    const user = userEvent.setup();
    const toast = vi.spyOn(toasts, 'show');
    const recorded = vi.fn();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { exports } = await setup({ onrecorded: recorded });
      await westernTab(user);
      const { trigger, dialog } = await openDialog(user);
      await within(dialog).findByRole('img');
      await user.click(within(dialog).getByRole('radio', { name: /^With label/ }));
      const download = within(dialog).getByRole('button', { name: 'Download SVG' });
      await waitFor(() => expect(download).toBeEnabled());
      await user.click(download);
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      const sent = exports();
      expect(sent.filter((c) => c.body.preview === false)).toHaveLength(1);
      expect(sent.at(-1)?.body).toMatchObject({ header: 'label', preview: false });
      expect(clicked).toHaveLength(1);
      expect(clicked[0]?.download).toBe('seshatlas-western-wheel-2026-11-05-a1b2c3.svg');
      expect(toast).toHaveBeenCalledWith(
        expect.stringContaining('Saved seshatlas-western-wheel-2026-11-05-a1b2c3.svg.'),
        { tone: 'success' },
      );
      expect(trigger).toHaveFocus();
      // The page reads its record list again, because a record was written.
      expect(recorded).toHaveBeenCalledTimes(1);
      // The address given to the browser for the file is let go after a while, not at once.
      const fileUrl = made.at(-1) as string;
      expect(clicked[0]?.href).toBe(fileUrl);
      expect(revoked).not.toContain(fileUrl);
      vi.advanceTimersByTime(60_000);
      expect(revoked).toContain(fileUrl);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a download whose save may have happened says to look first, not that nothing was saved', async () => {
    const user = userEvent.setup();
    const recorded = vi.fn();
    await setup({
      onrecorded: recorded,
      handler: (body) =>
        body.preview === true
          ? answer('x-preview.svg')
          : Promise.reject(new AppError('OUTCOME_UNKNOWN')),
    });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    await user.click(within(dialog).getByRole('button', { name: 'Download SVG' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('may or may not have been saved: check before you try again');
    expect(alert).not.toHaveTextContent('Nothing was saved');
    expect(alert).not.toHaveTextContent('in a moment');
    expect(clicked).toHaveLength(0);
    expect(recorded).not.toHaveBeenCalled();
  });

  it.each([
    ['CONSENT_REQUIRED', 'CHARTS_WITHHELD', /A chart carries them|pseudonym|month only|stripped/],
    ['VALIDATION_FAILED', 'EXPORT_TOO_LARGE', /too detailed to save/],
  ] as const)(
    'a refused download (%s %s) stays in the dialog, says so, and saves nothing',
    async (code, finding, words) => {
      const user = userEvent.setup();
      const recorded = vi.fn();
      await setup({
        onrecorded: recorded,
        handler: (body) =>
          body.preview === true ? answer('x-preview.svg') : Promise.reject(refusal(code, finding)),
      });
      await westernTab(user);
      const { dialog } = await openDialog(user);
      await within(dialog).findByRole('img');
      await user.click(within(dialog).getByRole('button', { name: 'Download SVG' }));
      const alert = await within(dialog).findByRole('alert');
      expect(alert).toHaveTextContent(words);
      expect(alert).toHaveTextContent('Nothing was saved, and nothing was recorded.');
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(clicked).toHaveLength(0);
      expect(recorded).not.toHaveBeenCalled();
    },
  );
});

describe('what the gates forbid is greyed out with the reason', () => {
  it('the full header, when the birth place may not leave; the wheel is planets only and says why', async () => {
    const user = userEvent.setup();
    const { exports } = await setup({
      settings: PLACE_HOME,
      states: [
        ok('ziwei'),
        ok('bazi'),
        ok('western-astrology', {
          houses: { status: 'ok', system: 'placidus', used: 'placidus', fallback: null },
        }),
      ],
    });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    const full = within(dialog).getByRole('radio', { name: /^Full/ });
    expect(full).toBeDisabled();
    const why = within(dialog).getByText(/The full header writes the birth place/);
    expect(full.getAttribute('aria-describedby')).toContain(why.id);
    expect(within(dialog).getByRole('link', { name: 'Privacy settings' })).toHaveAttribute(
      'href',
      expect.stringContaining('/settings#privacy'),
    );
    expect(within(dialog).getByRole('link', { name: 'Redaction for files' })).toHaveAttribute(
      'href',
      expect.stringContaining('/settings#defaults'),
    );
    expect(
      within(dialog).getByText(/the file shows the planets only: no houses/),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByText(/The Ascendant and the Midheaven are in the picture/),
    ).toBeNull();
    // Nothing downgraded it quietly: the request still says minimal.
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body.header).toBe('minimal');
  });

  it('where the place may leave: the full header can be chosen, and the Ascendant and Midheaven are named in the list', async () => {
    const user = userEvent.setup();
    const { exports } = await setup({
      settings: {
        ...PLACE_HOME,
        redaction_options: { keep_birth_data: true, keep_locations: true, coarsen_dates: null },
      },
      states: [
        ok('ziwei'),
        ok('bazi'),
        ok('western-astrology', {
          houses: { status: 'ok', system: 'placidus', used: 'placidus', fallback: null },
        }),
      ],
    });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    const full = within(dialog).getByRole('radio', { name: /^Full/ });
    expect(full).toBeEnabled();
    expect(within(dialog).queryByText(/the file shows the planets only/)).toBeNull();
    expect(
      within(dialog).getByText(/The Ascendant and the Midheaven are in the picture/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/to within about a kilometre/)).toBeInTheDocument();
    await user.click(full);
    await waitFor(() => expect(exports().at(-1)?.body.header).toBe('full'));
    expect(
      within(dialog).getByText(/The header writes the birth date and time in words/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/The file holds no name, no alias and no latitude or longitude/),
    ).toBeInTheDocument();
  });

  it('says what the file shows: the birth date and time, anyone can read it, the record, and no hidden data', async () => {
    const user = userEvent.setup();
    await setup();
    await westernTab(user);
    const { dialog } = await openDialog(user);
    const list = within(dialog).getByRole('list');
    const text = list.textContent ?? '';
    expect(text).toContain('This picture shows the birth date and time of this person');
    expect(text).toContain('Anyone who gets the file can read all of this.');
    expect(text).toContain('“What has left the system about this entry”');
    expect(text).toContain('The preview records nothing.');
    expect(text).toContain(
      'The file holds no name, no alias, no place name and no latitude or longitude.',
    );
    expect(text).toContain('no script, no links, no hidden data fields and no metadata');
    expect(text).not.toContain(NAME);
    // The one line that is always in sight, next to the button that saves.
    expect(
      within(dialog).getByText(
        /Anyone who gets this file can read the birth date and time it shows/,
      ),
    ).toBeInTheDocument();
  });
});

describe('a refusal is plain words with its fix, believed, and never retried with something weaker', () => {
  it.each([
    [
      refusal('CONSENT_REQUIRED', 'CONSENT_REQUIRED'),
      /Ada Nobody has not allowed exports/,
      ['Open the consent form'],
    ],
    [
      refusal('CONSENT_REQUIRED', 'CHARTS_WITHHELD'),
      /A chart carries them/,
      ['In exports', 'Privacy settings', 'Redaction for files'],
    ],
    [
      refusal('CONSENT_REQUIRED', 'HEADER_WITHHELD'),
      /The full header writes the birth place/,
      ['Privacy settings', 'Redaction for files'],
    ],
    [refusal('VALIDATION_FAILED', 'EXPORT_TOO_MANY_NODES'), /too detailed to save/, []],
    [refusal('SERVICE_UNAVAILABLE', 'EXPORT_TIMEOUT'), /took too long/, []],
    [refusal('VALIDATION_FAILED', 'EXPORT_SCENE_REFUSED'), /cannot carry safely/, []],
    [refusal('VALIDATION_FAILED', 'CHART_NOT_COMPUTABLE'), /cannot be calculated right now/, []],
  ] as const)('%#', async (error, words, links) => {
    const user = userEvent.setup();
    const { exports } = await setup({ handler: () => Promise.reject(error) });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(words);
    for (const name of links) expect(within(alert).getByRole('link', { name })).toBeInTheDocument();
    // A refusal shows no picture, offers no download, and was asked exactly once.
    expect(within(dialog).queryByRole('img')).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Download SVG' })).toBeDisabled();
    expect(exports()).toHaveLength(1);
    // The server's English detail is never shown.
    expect(alert).not.toHaveTextContent(/^x$/);
  });

  it('a link to the fix closes the dialog so the page behind it can be seen', async () => {
    const user = userEvent.setup();
    await setup({ handler: () => Promise.reject(refusal('CONSENT_REQUIRED', 'CONSENT_REQUIRED')) });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await user.click(await within(dialog).findByRole('link', { name: 'Open the consent form' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('what is sent', () => {
  it('is only bounded choices: every string is one of a closed set, and the file name and the person are never sent', async () => {
    const user = userEvent.setup();
    const { exports } = await setup();
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    await user.click(within(dialog).getByRole('radio', { name: /^Print/ }));
    await user.click(within(dialog).getByRole('radio', { name: /^With label/ }));
    const download = within(dialog).getByRole('button', { name: 'Download SVG' });
    await waitFor(() => expect(download).toBeEnabled());
    await user.click(download);
    await waitFor(() => expect(exports().some((c) => c.body.preview === false)).toBe(true));
    const closed = new Set([
      'western',
      'ziwei',
      'bazi-pillars',
      'bazi-sky',
      'vedic-north',
      'vedic-south',
      'svg',
      'light',
      'dark',
      'print',
      'minimal',
      'label',
      'full',
      'en',
      'zh-CN',
      'zh-TW',
      'glyphs',
      'labelled',
      'horizontal',
      'vertical',
      'ltr',
      'rtl',
      'natal',
      'decadal',
      'age',
      'yearly',
      'monthly',
      'daily',
      'hourly',
    ]);
    const strings = (v: unknown): string[] =>
      typeof v === 'string'
        ? [v]
        : v && typeof v === 'object'
          ? Object.values(v).flatMap(strings)
          : [];
    for (const call of exports()) {
      const sent = JSON.stringify(call.body);
      expect(sent).not.toContain(NAME);
      for (const s of strings(call.body))
        expect(closed.has(s) || /^\d{4}-\d{2}-\d{2}$/.test(s), s).toBe(true);
    }
  });

  it('carries the CSRF token and the page language and date', async () => {
    const user = userEvent.setup();
    const { api } = await setup({ settings: { charts: { language: 'zh-CN' } } });
    await westernTab(user);
    await openDialog(user);
    await waitFor(() => expect(api.callsTo(EXPORT)).toHaveLength(1));
    const call = api.callsTo(EXPORT)[0];
    expect(call?.headers.get('x-csrf-token')).toBe(loggedIn.csrf_token);
    expect(call?.input).toMatchObject({ body: { language: 'zh-CN', as_of: ASOF } });
  });

  it('the options are what the picture on the page shows now: its layers and its detail', async () => {
    const user = userEvent.setup();
    const { exports } = await setup();
    await westernTab(user);
    await user.click(await screen.findByRole('checkbox', { name: 'Aspect grid' }));
    await user.click(screen.getByRole('switch', { name: 'Show written details' }));
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    const options = exports()[0]?.body.options as {
      density: string;
      layers: Record<string, boolean>;
    };
    expect(options.density).toBe('glyphs');
    expect(options.layers['aspect-grid']).toBe(false);
    expect(options.layers['aspects-major']).toBe(true);
    expect(Object.keys(options.layers)).toHaveLength(9);
  });

  it('a 八字 chart offers both pictures and sends the pillar order shown', async () => {
    const user = userEvent.setup();
    const { exports } = await setup();
    await user.click(await screen.findByRole('tab', { name: /八字/ }));
    await user.click(await screen.findByRole('radio', { name: /时日月年/ }));
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body).toMatchObject({ chart: 'bazi-pillars', options: { order: 'rtl' } });
    await user.click(within(dialog).getByRole('radio', { name: '八字 sky at birth' }));
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('bazi-sky'));
    // The sky ring has no options: the pillar order is not sent for it.
    expect(exports().at(-1)?.body.options).toEqual({});
  });

  it('a 紫微 chart sends its period, layout and 神煞 rows', async () => {
    const user = userEvent.setup();
    const { exports } = await setup();
    await user.click(await screen.findByRole('tab', { name: /紫微/ }));
    const view = await screen.findByRole('radio', { name: 'Picture and table' });
    await user.click(view);
    await user.click(await screen.findByRole('radio', { name: /大限/ }));
    await user.click(screen.getByRole('radio', { name: 'Vertical' }));
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body).toMatchObject({
      chart: 'ziwei',
      options: { period: 'decadal', layout: 'vertical', gods: false },
    });
  });
});

const fileType = (dialog: HTMLElement, name: 'SVG' | 'PNG') =>
  within(dialog).getByRole('radio', { name });
const missingGlyph = (pointer: string) =>
  new AppError('VALIDATION_FAILED', {
    detail: 'x',
    errors: [{ code: 'OUTLINE_MISSING_GLYPH', detail: 'x', pointer }],
  });
const PLACE_OUT: Partial<Settings> = {
  ...PLACE_HOME,
  redaction_options: { keep_birth_data: true, keep_locations: true, coarsen_dates: null },
};

describe('SVG or PNG, and how the text is drawn', () => {
  it('opens on an SVG with text drawn as shapes: no PNG option shows, and the request carries no text_mode and no PNG field', async () => {
    const user = userEvent.setup();
    const { exports } = await setup();
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    expect(fileType(dialog, 'SVG')).toBeChecked();
    expect(within(dialog).getByRole('radio', { name: /^Text drawn as shapes/ })).toBeChecked();
    expect(within(dialog).getByRole('radio', { name: /^Editable text/ })).not.toBeChecked();
    expect(within(dialog).queryByRole('radio', { name: /1200 px|Transparent/ })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Download SVG' })).toBeEnabled();
    const sent = exports()[0]?.body as ExportBody;
    expect(sent).toMatchObject({ format: 'svg', preview: true });
    for (const key of ['text_mode', 'png_size', 'background']) expect(sent).not.toHaveProperty(key);
    const list = within(dialog).getByRole('list').textContent ?? '';
    expect(list).toContain(
      'The letters are drawn as shapes, so they cannot be selected or searched.',
    );
    expect(list).toContain(
      'Only the title and description, which screen readers use, are plain text.',
    );
    expect(list).not.toContain('EXIF');
  });

  it('editable text is the only thing that sends text_mode, and says what it costs', async () => {
    const user = userEvent.setup();
    const { exports } = await setup();
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    await user.click(within(dialog).getByRole('radio', { name: /^Editable text/ }));
    await waitFor(() => expect(exports().at(-1)?.body.text_mode).toBe('live'));
    const sent = exports().at(-1)?.body as ExportBody;
    expect(sent).toMatchObject({ format: 'svg', text_mode: 'live', preview: true });
    for (const key of ['png_size', 'background']) expect(sent).not.toHaveProperty(key);
    const list = within(dialog).getByRole('list').textContent ?? '';
    expect(list).toContain('another program may show it in a different font');
    expect(list).toContain('it can be selected and searched');
    expect(list).not.toContain('cannot be selected or searched');
    // Back to shapes: the field goes away again.
    await user.click(within(dialog).getByRole('radio', { name: /^Text drawn as shapes/ }));
    await waitFor(() => expect(exports().at(-1)?.body).not.toHaveProperty('text_mode'));
  });

  it('a PNG offers a size and a background, never a text choice, and sends exactly those', async () => {
    const user = userEvent.setup();
    const { exports } = await setup();
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    // Editable text was picked for the SVG first: it must not travel with a PNG, which refuses it.
    await user.click(within(dialog).getByRole('radio', { name: /^Editable text/ }));
    await user.click(fileType(dialog, 'PNG'));
    await waitFor(() => expect(exports().at(-1)?.body.format).toBe('png'));
    const first = exports().at(-1)?.body as ExportBody;
    expect(first).toMatchObject({
      format: 'png',
      png_size: 2400,
      background: 'paper',
      preview: true,
    });
    expect(first).not.toHaveProperty('text_mode');
    expect(
      within(dialog).queryByRole('radio', { name: /Editable text|Text drawn as shapes/ }),
    ).toBeNull();
    expect(
      within(dialog).getByText(/A PNG always has its text drawn as shapes/),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: 'Small, 1200 px' })).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: 'Medium, 2400 px' })).toBeChecked();
    expect(within(dialog).getByRole('radio', { name: 'Large, 4096 px' })).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: 'Paper colour' })).toBeChecked();
    expect(within(dialog).getByRole('button', { name: 'Download PNG' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Download SVG' })).toBeNull();

    await user.click(within(dialog).getByRole('radio', { name: 'Large, 4096 px' }));
    await user.click(within(dialog).getByRole('radio', { name: 'Transparent' }));
    await waitFor(() => expect(exports().at(-1)?.body.png_size).toBe(4096));
    expect(exports().at(-1)?.body).toMatchObject({
      format: 'png',
      png_size: 4096,
      background: 'transparent',
    });
    expect(exports().at(-1)?.body).not.toHaveProperty('text_mode');

    // What the PNG promises: pixels, no embedded metadata, text that is part of the picture.
    const list = within(dialog).getByRole('list').textContent ?? '';
    expect(list).toContain(
      'It is only pixels, with no embedded metadata: no EXIF, no XMP, no colour profile and no text chunks.',
    );
    expect(list).toContain(
      'The letters are part of the picture, so they cannot be selected or searched.',
    );
    expect(list).toContain(
      'The file holds no name, no alias, no place name and no latitude or longitude.',
    );
    expect(list).not.toContain('no script');
    // And back to an SVG: the editable choice is still there, the PNG fields are gone.
    await user.click(fileType(dialog, 'SVG'));
    await waitFor(() => expect(exports().at(-1)?.body.format).toBe('svg'));
    expect(exports().at(-1)?.body).toMatchObject({ text_mode: 'live' });
    for (const key of ['png_size', 'background'])
      expect(exports().at(-1)?.body).not.toHaveProperty(key);
  });

  it('shows a PNG preview as the exact bytes in an img blob URL, and downloads it under the server name', async () => {
    const user = userEvent.setup();
    const toast = vi.spyOn(toasts, 'show');
    const { exports } = await setup();
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    await user.click(fileType(dialog, 'PNG'));
    await waitFor(() => expect(made).toHaveLength(2));
    const img = await within(dialog).findByRole('img');
    expect(img).toHaveAttribute('src', made[1]);
    expect(blobs[1]?.type).toBe('image/png');
    expect(new Uint8Array(await (blobs[1] as Blob).arrayBuffer())).toEqual(PNG_BYTES);
    // The SVG preview before it was let go.
    expect(revoked).toContain(made[0]);
    const download = within(dialog).getByRole('button', { name: 'Download PNG' });
    await waitFor(() => expect(download).toBeEnabled());
    await user.click(download);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const sent = exports().filter((c) => c.body.preview === false);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toMatchObject({ format: 'png', png_size: 2400, background: 'paper' });
    expect(clicked[0]?.download).toBe('seshatlas-western-wheel-2026-11-05-a1b2c3.png');
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('a1b2c3.png'), { tone: 'success' });
  });

  it('remembers the last file choices on this device, and still works when storage is blocked', async () => {
    const user = userEvent.setup();
    await setup();
    await westernTab(user);
    let { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    await user.click(fileType(dialog, 'PNG'));
    await user.click(within(dialog).getByRole('radio', { name: 'Small, 1200 px' }));
    await user.click(within(dialog).getByRole('radio', { name: 'Transparent' }));
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    ({ dialog } = await openDialog(user));
    expect(fileType(dialog, 'PNG')).toBeChecked();
    expect(within(dialog).getByRole('radio', { name: 'Small, 1200 px' })).toBeChecked();
    expect(within(dialog).getByRole('radio', { name: 'Transparent' })).toBeChecked();
    // The SVG's text choice is remembered too.
    await user.click(fileType(dialog, 'SVG'));
    await user.click(within(dialog).getByRole('radio', { name: /^Editable text/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    ({ dialog } = await openDialog(user));
    expect(fileType(dialog, 'SVG')).toBeChecked();
    expect(within(dialog).getByRole('radio', { name: /^Editable text/ })).toBeChecked();
    expect(
      JSON.parse(localStorage.getItem('seshatlas.charts.export.file') ?? 'null'),
    ).toMatchObject({
      format: 'svg',
      editable: true,
      size: 1200,
      background: 'transparent',
    });
    // Blocked storage: the choice still works for this picture.
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await user.click(fileType(dialog, 'PNG'));
    expect(await within(dialog).findByRole('button', { name: 'Download PNG' })).toBeInTheDocument();
  });

  it('a different viewer gets the defaults (nothing is remembered on the server)', async () => {
    const user = userEvent.setup();
    localStorage.setItem('seshatlas.charts.export.file', '{"format":"gif","size":7}');
    await setup();
    await westernTab(user);
    const { dialog } = await openDialog(user);
    expect(fileType(dialog, 'SVG')).toBeChecked();
  });
});

describe('a character that cannot be drawn as shapes: the reason, and two ways out, never taken for you', () => {
  // The route refuses unless the header is minimal or the text is editable (ADR-0074).
  const refuseUnless = (pointer: string) => (body: ExportBody) =>
    body.header !== 'minimal' && body.text_mode !== 'live'
      ? Promise.reject(missingGlyph(pointer))
      : Promise.resolve((body.format === 'png' ? pngAnswer : answer)(`x-preview.${body.format}`));

  it('brings the refusal into view (on a phone it sits under the controls)', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    try {
      const user = userEvent.setup();
      await setup({ handler: refuseUnless('/body/header') });
      await westernTab(user);
      const { dialog } = await openDialog(user);
      await within(dialog).findByRole('img');
      await user.click(within(dialog).getByRole('radio', { name: /^With label/ }));
      const alert = await within(dialog).findByRole('alert');
      await waitFor(() => expect(scroll.mock.contexts).toContain(alert));
    } finally {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView'); // jsdom has none: leave it as it was found
    }
  });

  it('names the label, offers both buttons, and Use the short header changes the choice and shows a new preview', async () => {
    const user = userEvent.setup();
    const { exports } = await setup({ handler: refuseUnless('/body/header') });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    await user.click(within(dialog).getByRole('radio', { name: /^With label/ }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(
      'The label in the header has a character that cannot be drawn as shapes. No picture was made.',
    );
    expect(within(alert).getByRole('button', { name: 'Use editable text' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('img')).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Download SVG' })).toBeDisabled();
    // Never automatic: it was asked once for this choice and nothing weaker was tried.
    const asked = exports().length;
    expect(exports().at(-1)?.body.header).toBe('label');
    await user.click(within(alert).getByRole('button', { name: 'Use the short header' }));
    await waitFor(() => expect(exports()).toHaveLength(asked + 1));
    expect(exports().at(-1)?.body).toMatchObject({ header: 'minimal', preview: true });
    expect(exports().at(-1)?.body).not.toHaveProperty('text_mode');
    expect(await within(dialog).findByRole('img')).toBeInTheDocument();
    const minimal = within(dialog).getByRole('radio', { name: /^Minimal/ });
    expect(minimal).toBeChecked();
    expect(minimal).toHaveFocus();
    expect(within(dialog).queryByRole('alert')).toBeNull();
  });

  it('Use editable text keeps the header, asks for live text, and is not remembered', async () => {
    const user = userEvent.setup();
    const { exports } = await setup({ handler: refuseUnless('/body/header') });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    await user.click(within(dialog).getByRole('radio', { name: /^With label/ }));
    await user.click(await within(dialog).findByRole('button', { name: 'Use editable text' }));
    await waitFor(() => expect(exports().at(-1)?.body.text_mode).toBe('live'));
    expect(exports().at(-1)?.body).toMatchObject({ header: 'label', format: 'svg', preview: true });
    expect(await within(dialog).findByRole('img')).toBeInTheDocument();
    const live = within(dialog).getByRole('radio', { name: /^Editable text/ });
    expect(live).toBeChecked();
    expect(live).toHaveFocus();
    // It was a way out of this picture, not a new habit.
    expect(localStorage.getItem('seshatlas.charts.export.file')).toBeNull();
  });

  it('for a PNG only the short header is offered (live text is SVG only)', async () => {
    const user = userEvent.setup();
    const { exports } = await setup({ handler: refuseUnless('/body/header') });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    await user.click(fileType(dialog, 'PNG'));
    await user.click(within(dialog).getByRole('radio', { name: /^With label/ }));
    const alert = await within(dialog).findByRole('alert');
    expect(within(alert).getByRole('button', { name: 'Use the short header' })).toBeInTheDocument();
    expect(within(alert).queryByRole('button', { name: 'Use editable text' })).toBeNull();
    await user.click(within(alert).getByRole('button', { name: 'Use the short header' }));
    await waitFor(() => expect(exports().at(-1)?.body.header).toBe('minimal'));
    expect(exports().at(-1)?.body).toMatchObject({ format: 'png', header: 'minimal' });
    expect(await within(dialog).findByRole('img')).toBeInTheDocument();
  });

  it('with the full header it says the label or the birth place line', async () => {
    const user = userEvent.setup();
    await setup({
      settings: PLACE_OUT,
      states: [
        ok('ziwei'),
        ok('bazi'),
        ok('western-astrology', {
          houses: { status: 'ok', system: 'placidus', used: 'placidus', fallback: null },
        }),
      ],
      handler: refuseUnless('/body/header'),
    });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    await user.click(within(dialog).getByRole('radio', { name: /^Full/ }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'The label or the birth place line in the header has a character that cannot be drawn as shapes',
    );
  });

  it('a chart data pack name is the cause when the route points at the text: only editable text can help', async () => {
    const user = userEvent.setup();
    await setup({
      handler: (body) =>
        body.text_mode === 'live'
          ? answer('x-preview.svg')
          : Promise.reject(missingGlyph('/body/text_mode')),
    });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(
      'A name from a chart data pack has a character that cannot be drawn as shapes.',
    );
    expect(within(alert).queryByRole('button', { name: 'Use the short header' })).toBeNull();
    await user.click(within(alert).getByRole('button', { name: 'Use editable text' }));
    expect(await within(dialog).findByRole('img')).toBeInTheDocument();
  });

  it('has no axe violations in that state', async () => {
    const user = userEvent.setup();
    await setup({ handler: refuseUnless('/body/header') });
    await westernTab(user);
    const { dialog } = await openDialog(user);
    await within(dialog).findByRole('img');
    await user.click(within(dialog).getByRole('radio', { name: /^With label/ }));
    await within(dialog).findByRole('alert');
    expect(await axeViolations(dialog)).toEqual([]);
  });
});

describe('the pages around it', () => {
  it('has no button for a trashed entity', async () => {
    settingsStore.reset();
    installFakeApi({ 'GET /api/settings': () => settings() });
    await settingsStore.load();
    const entity = entityView();
    render(EntityCharts, {
      entity,
      consent: entityDetail(entity).consent,
      states: allOk(),
      readonly: true,
    });
    expect(screen.queryByRole('button', { name: 'Save as a picture' })).toBeNull();
  });

  it.each([
    ['en', 'light'],
    ['en', 'dark'],
    ['zh-CN', 'light'],
    ['zh-CN', 'dark'],
  ] as const)('has no axe violations with the PNG options open (%s, %s)', async (locale, theme) => {
    document.documentElement.dataset.theme = theme;
    try {
      await setUiLocale(locale);
      const user = userEvent.setup();
      await setup({ locale });
      await user.click(await screen.findByRole('tab', { name: /Western|西方/ }));
      await user.click(await screen.findByRole('button', { name: /Save as a picture|另存为图片/ }));
      const dialog = await screen.findByRole('dialog');
      await within(dialog).findByRole('img');
      expect(await axeViolations(dialog)).toEqual([]);
      await user.click(within(dialog).getByRole('radio', { name: 'PNG' }));
      await waitFor(() =>
        expect(within(dialog).getByRole('button', { name: /PNG/ })).toBeEnabled(),
      );
      expect(await axeViolations(dialog)).toEqual([]);
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });

  it.each(['en', 'zh-CN', 'zh-TW'] as const)(
    'has no axe violations open, in %s',
    async (locale) => {
      await setUiLocale(locale);
      const user = userEvent.setup();
      await setup({ locale });
      await user.click(await screen.findByRole('tab', { name: /Western|西方/ }));
      await user.click(
        await screen.findByRole('button', { name: /Save as a picture|另存为图片|另存為圖片/ }),
      );
      const dialog = await screen.findByRole('dialog');
      await within(dialog).findByRole('img');
      expect(await axeViolations(dialog)).toEqual([]);
    },
  );
});
