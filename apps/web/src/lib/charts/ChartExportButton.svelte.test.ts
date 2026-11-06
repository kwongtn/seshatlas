// "Save as a picture" (M7.5b, ADR-0073): the dialog on the Charts section, against the real route table (the fake validates every
// request exactly as the server will). The promises under test: the preview is the route with `preview: true` and writes no
// record; Download is the only call with `preview: false`; a choice the gates forbid is greyed out WITH its reason; every refusal
// is plain words with its fix and is never retried with something weaker; nothing but bounded choices is sent; the options are the
// live pictures'; object URLs are let go; focus comes back; en, zh-CN and zh-TW; axe.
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
const revoked: string[] = [];
const clicked: { download: string; href: string }[] = [];
let n = 0;

beforeEach(() => {
  localStorage.clear();
  made.length = revoked.length = clicked.length = 0;
  n = 0;
  URL.createObjectURL = vi.fn(() => {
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
  handler?: (body: { preview?: boolean | undefined }) => Response | Promise<Response>;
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
        : answer(
            body.preview
              ? 'seshatlas-western-wheel-2026-11-05-preview.svg'
              : 'seshatlas-western-wheel-2026-11-05-a1b2c3.svg',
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
  preview?: boolean;
  as_of?: string;
  language?: string;
  options: Record<string, unknown>;
  format: string;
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
    // Focus moved into the dialog, onto its first choice.
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    expect(document.activeElement).toBe(within(dialog).getByRole('radio', { name: /^Minimal/ }));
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
