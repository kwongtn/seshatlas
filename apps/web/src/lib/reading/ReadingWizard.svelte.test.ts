import {
  type DeckDetail,
  type DeckSummary,
  lunarFacts,
  moonFacts,
  type SpreadDetail,
  type SpreadSummary,
} from '@seshatlas/core';
import { render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { readingDetail, readingSummary, rwsDeck, settings, spread } from '../../test/fixtures.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import ReadingWizard from './ReadingWizard.svelte';

const goto = vi.hoisted(() => vi.fn());
vi.mock('$app/navigation', () => ({ goto }));
vi.mock('$app/paths', () => ({
  resolve: (route: string, params: Record<string, string> = {}) =>
    route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? ''),
}));

const summary = ({
  cards: _c,
  orientation_model: _o,
  orientation_labels: _l,
  suit_names: _s,
  default_locale: _d,
  reading_conventions: _r,
  ...rest
}: DeckDetail): DeckSummary => rest;
const spreadSummary = ({
  instructions: _i,
  layout: _l,
  positions: _p,
  ...rest
}: SpreadDetail): SpreadSummary => rest;

function api(overrides: Parameters<typeof installFakeApi>[0] = {}) {
  const deck = rwsDeck();
  const spreads = ['horseshoe-7', 'single-card', 'three-card'].map((id) => spread(id));
  return installFakeApi({
    'GET /api/settings': () => settings(),
    'GET /api/decks': () => [summary(deck)],
    'GET /api/decks/:ref': () => deck,
    'GET /api/spreads': () => spreads.map(spreadSummary),
    'GET /api/spreads/:ref': ({ params }) =>
      spreads.find((s) => s.ref === params.ref || s.id === params.ref) ??
      (spreads[0] as SpreadDetail),
    'GET /api/readings': () => ({ items: [], next_cursor: null }),
    'POST /api/readings': () => readingDetail(),
    ...overrides,
  });
}

beforeEach(() => {
  localStorage.clear();
  settingsStore.reset();
  goto.mockReset();
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('ReadingWizard', () => {
  it('records a 7-card horseshoe by keyboard and saves it', async () => {
    const fake = api();
    render(ReadingWizard, { mode: 'new' });
    const user = userEvent.setup({ delay: null });
    const chooser = await screen.findByRole('combobox', { name: 'Card for Past (1 of 7)' });
    await waitFor(() => expect(chooser).toHaveFocus());

    const started = performance.now();
    await user.keyboard(
      '8p{Enter}2s{Shift>}{Enter}{/Shift}moon{Enter}5w{Enter}qs{Enter}temperance{Enter}3c{Enter}',
    );
    // The chooser is gone once every position has a card; focus is not dropped on the page.
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Add a jumper' })[0]).toHaveFocus(),
    );
    await user.click(screen.getByRole('textbox', { name: 'The question you asked' }));
    await user.keyboard('Beta now or later?');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const elapsed = performance.now() - started;

    await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
    const body = fake.callsTo('POST /api/readings')[0]?.input as { body: Record<string, unknown> };
    expect(body.body).toMatchObject({
      kind: 'reading',
      status: 'complete',
      method: 'tarot',
      tz: 'Asia/Kuala_Lumpur',
      question: 'Beta now or later?',
      deck_ref: 'rws-1909@1.0.0',
      spread_ref: 'horseshoe-7@1.0.0',
    });
    expect(String(body.body.occurred_at)).toMatch(/\+08:00$/);
    const placements = body.body.placements as {
      position_key: string;
      card_ref: string;
      rotation_deg: number;
      sequence: number;
    }[];
    expect(placements.map((p) => [p.sequence, p.position_key, p.card_ref, p.rotation_deg])).toEqual(
      [
        [1, 'past', 'rws-1909/pentacles-08', 0],
        [2, 'present', 'rws-1909/swords-02', 180],
        [3, 'hidden', 'rws-1909/major-18', 0],
        [4, 'obstacle', 'rws-1909/wands-05', 0],
        [5, 'environment', 'rws-1909/swords-queen', 0],
        [6, 'advice', 'rws-1909/major-14', 0],
        [7, 'outcome', 'rws-1909/cups-03', 0],
      ],
    );
    // Nothing in orientation_key: the server derives it (P3).
    expect(placements.every((p) => !('orientation_key' in p))).toBe(true);
    await waitFor(() =>
      expect(goto).toHaveBeenCalledWith(`/readings/${readingDetail().reading.id}`),
    );
    // The interface is never what makes entry slow: the whole scripted flow takes well under 60 s.
    expect(elapsed).toBeLessThan(5000);
  });

  it('records an entity querent and an @mention, previews the 农历 date and saves with Ctrl+Enter', async () => {
    const alex = {
      id: '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b',
      type: 'person' as const,
      name: 'Alex Tan',
      aliases: ['Alex'],
    };
    const snap = (provider_id: string, payload: unknown, at: string) => ({
      provider_id,
      provider_version: '1.0',
      input_hash: `sha256:${provider_id}`,
      as_of: at,
      location: null,
      payload: payload as never,
      rendered_text: { en: provider_id },
      created_at: at,
    });
    const fake = api({
      'GET /api/entity-suggestions': () => [alex],
      'GET /api/context': ({ query }) => {
        const input = { occurred_at: query.datetime, tz: query.tz };
        return {
          providers: ['lunar', 'moon'],
          snapshots: [
            snap('lunar', lunarFacts(input), query.datetime),
            snap('moon', moonFacts(input), query.datetime),
          ],
        };
      },
    });
    render(ReadingWizard, { mode: 'new' });
    const user = userEvent.setup({ delay: null });
    const chooser = await screen.findByRole('combobox', { name: /Card for Past/ });
    await waitFor(() => expect(chooser).toHaveFocus());
    await user.keyboard('moon{Enter}');
    expect((await screen.findAllByText(/^农历/)).length).toBeGreaterThan(0);

    await user.click(await screen.findByRole('radio', { name: 'Alex Tan' }));
    await user.click(screen.getByRole('textbox', { name: 'The question you asked' }));
    await user.keyboard('Will @al');
    await screen.findByRole('option', { name: /Alex Tan/ });
    await user.keyboard('{Enter}say yes?{Control>}{Enter}{/Control}');

    await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
    const posted = fake.callsTo('POST /api/readings')[0]?.input as
      | { body: Record<string, unknown> }
      | undefined;
    const body = posted?.body;
    expect(body).toMatchObject({
      querent: { type: 'entity', id: alex.id },
      reader: { type: 'self' },
      mentions: [alex.id],
      question: 'Will @Alex Tan say yes?',
      status: 'incomplete',
    });
    expect(fake.callsTo('GET /api/context').at(-1)?.input).toMatchObject({
      query: { tz: 'Asia/Kuala_Lumpur' },
    });
    expect(localStorage.getItem('seshatlas:recent:querents')).toContain(alex.id);
  });

  it('starts with the spread of the previous reading of the method, not the settings default', async () => {
    const previous = readingSummary();
    const three = spread('three-card');
    const fake = api({
      'GET /api/settings': () => settings({ default_spread_id: 'single-card' }),
      'GET /api/readings': () => ({
        items: [
          {
            ...previous,
            spread: { ref: three.ref, name: three.name, installed: true },
          },
        ],
        next_cursor: null,
      }),
    });
    render(ReadingWizard, { mode: 'new' });
    // Three positions, so the three-card spread was chosen; nothing is filled in.
    expect(
      await screen.findByRole('combobox', { name: 'Card for Past (1 of 3)' }),
    ).toBeInTheDocument();
    expect(fake.callsTo('GET /api/readings')[0]?.input).toMatchObject({
      query: { method: 'tarot', kind: ['reading'], limit: 1 },
    });
    expect(fake.callsTo('POST /api/readings')).toHaveLength(0);
  });

  it('falls back to the settings default spread when there is no previous reading', async () => {
    api({ 'GET /api/settings': () => settings({ default_spread_id: 'three-card' }) });
    render(ReadingWizard, { mode: 'new' });
    expect(
      await screen.findByRole('combobox', { name: 'Card for Past (1 of 3)' }),
    ).toBeInTheDocument();
  });

  it('asks for the question at the field instead of saving', async () => {
    const fake = api();
    render(ReadingWizard, { mode: 'new' });
    const chooser = await screen.findByRole('combobox', { name: /Card for Past/ });
    await userEvent.type(chooser, 'moon{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const question = screen.getByRole('textbox', { name: 'The question you asked' });
    await waitFor(() => expect(question).toHaveAttribute('aria-invalid', 'true'));
    expect(question).toHaveFocus();
    expect(question).toHaveAccessibleDescription(/Write the question you asked/);
    expect(fake.callsTo('POST /api/readings')).toHaveLength(0);
  });

  it('keeps an unsaved entry on the device and restores it', async () => {
    api();
    const first = render(ReadingWizard, { mode: 'new' });
    const chooser = await screen.findByRole('combobox', { name: /Card for Past/ });
    await userEvent.type(chooser, 'moon{Enter}');
    await waitFor(() =>
      expect(localStorage.getItem('seshatlas:draft:new:reading')).toContain('major-18'),
    );
    first.unmount();
    render(ReadingWizard, { mode: 'new' });
    expect(await screen.findByText('Your unsaved entry is back.')).toBeInTheDocument();
    expect(await screen.findByRole('combobox', { name: /Card for Present/ })).toBeInTheDocument();
  });

  it('shows server field errors at the card that caused them', async () => {
    api({
      'POST /api/readings': () =>
        new Response(
          JSON.stringify({
            type: 'about:blank',
            title: 'The reading does not fit its method, deck or spread.',
            status: 422,
            code: 'READING_INVALID',
            errors: [
              {
                code: 'CARD_NOT_IN_DECK',
                detail: 'That card is not in the pinned deck.',
                pointer: '/body/placements/0/card_ref',
              },
            ],
          }),
          { status: 422, headers: { 'content-type': 'application/problem+json' } },
        ),
    });
    render(ReadingWizard, { mode: 'new' });
    const chooser = await screen.findByRole('combobox', { name: /Card for Past/ });
    await userEvent.type(chooser, 'moon{Enter}');
    await userEvent.type(screen.getByRole('textbox', { name: 'The question you asked' }), 'Why?');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('That card is not in the pinned deck.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Some of the reading does not fit the deck or spread.',
    );
  });

  it('daily card: single card, optional intention, saves as daily_draw', async () => {
    const fake = api({
      'POST /api/readings': () => readingDetail(['major-17'], { kind: 'daily_draw' }),
    });
    render(ReadingWizard, { mode: 'new', kind: 'daily_draw' });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Today’s card' }),
    ).toBeInTheDocument();
    const chooser = await screen.findByRole('combobox', { name: /Card for/ });
    await userEvent.type(chooser, 'star{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
    const call = fake.callsTo('POST /api/readings')[0];
    const body = (call?.input as { body: Record<string, unknown> } | undefined)?.body;
    expect(body).toMatchObject({
      kind: 'daily_draw',
      spread_ref: 'single-card@1.0.0',
      question: '',
    });
  });

  describe('location (off by default, no geocoding)', () => {
    const position = (latitude: number, longitude: number) => ({
      coords: { latitude, longitude },
    });
    let geo: { getCurrentPosition: ReturnType<typeof vi.fn> };
    beforeEach(() => {
      geo = { getCurrentPosition: vi.fn() };
      Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true });
    });
    afterEach(() => {
      Reflect.deleteProperty(navigator, 'geolocation');
    });

    async function openContext() {
      render(ReadingWizard, { mode: 'new' });
      await screen.findByRole('combobox', { name: /Card for Past/ });
      await userEvent.click(screen.getByRole('button', { name: /Notes, photos and time/ }));
    }
    const created = (fake: ReturnType<typeof api>) =>
      ((fake.callsTo('POST /api/readings')[0]?.input ?? {}) as { body?: Record<string, unknown> })
        .body;
    async function answerAndSave() {
      const chooser = screen.getByRole('combobox', { name: /Card for Past/ });
      await userEvent.type(chooser, 'moon{Enter}');
      await userEvent.type(screen.getByRole('textbox', { name: 'The question you asked' }), 'Why?');
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    }

    it('is off by default, saves null and never asks the browser for a position', async () => {
      const fake = api();
      await openContext();
      const toggle = screen.getByRole('switch', { name: 'Add location' });
      expect(toggle).toHaveAttribute('aria-checked', 'false');
      expect(screen.queryByRole('textbox', { name: /Latitude/ })).not.toBeInTheDocument();
      await answerAndSave();
      await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
      expect(created(fake)?.location).toBeNull();
      expect(geo.getCurrentPosition).not.toHaveBeenCalled();
    });

    it('saves a typed name and coordinates', async () => {
      const fake = api();
      await openContext();
      await userEvent.click(screen.getByRole('switch', { name: 'Add location' }));
      await userEvent.type(screen.getByRole('textbox', { name: /Place name/ }), 'Kuala Lumpur');
      await userEvent.type(screen.getByRole('textbox', { name: /Latitude/ }), '3.139');
      await userEvent.type(screen.getByRole('textbox', { name: /Longitude/ }), '101.6869');
      await answerAndSave();
      await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
      expect(created(fake)?.location).toEqual({ name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 });
    });

    it('blocks saving on a bad coordinate and says where', async () => {
      const fake = api();
      await openContext();
      await userEvent.click(screen.getByRole('switch', { name: 'Add location' }));
      await userEvent.type(screen.getByRole('textbox', { name: /Latitude/ }), '95');
      await userEvent.type(screen.getByRole('textbox', { name: /Longitude/ }), '10');
      await answerAndSave();
      const lat = screen.getByRole('textbox', { name: /Latitude/ });
      expect(await screen.findByText('Latitude is between -90 and 90.')).toBeInTheDocument();
      await waitFor(() => expect(lat).toHaveAttribute('aria-invalid', 'true'));
      expect(fake.callsTo('POST /api/readings')).toHaveLength(0);
    });

    it('asks for a name or coordinates when the switch is on and the fields are empty', async () => {
      const fake = api();
      await openContext();
      await userEvent.click(screen.getByRole('switch', { name: 'Add location' }));
      await answerAndSave();
      expect(
        await screen.findByText('Give a place name or coordinates, or turn the location off.'),
      ).toBeInTheDocument();
      expect(fake.callsTo('POST /api/readings')).toHaveLength(0);
      await userEvent.click(screen.getByRole('switch', { name: 'Add location' })); // off again
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
      expect(created(fake)?.location).toBeNull();
    });

    it('asks the browser only when the button is pressed, and keeps the position on the form', async () => {
      geo.getCurrentPosition.mockImplementation((ok: (p: unknown) => void) =>
        ok(position(3.13912345, 101.68698765)),
      );
      const fake = api();
      await openContext();
      await userEvent.click(screen.getByRole('switch', { name: 'Add location' }));
      expect(geo.getCurrentPosition).not.toHaveBeenCalled();
      expect(
        screen.getByText(/stays on this device and on your own Seshatlas server/),
      ).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Use my current position' }));
      expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('textbox', { name: /Latitude/ })).toHaveValue('3.1391');
      expect(screen.getByRole('textbox', { name: /Longitude/ })).toHaveValue('101.687');
      expect(await screen.findByText(/Position filled in/)).toBeInTheDocument();
      await answerAndSave();
      await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
      expect(created(fake)?.location).toEqual({ lat: 3.1391, lon: 101.687 });
    });

    it('explains a refusal and lets the person type instead', async () => {
      geo.getCurrentPosition.mockImplementation(
        (
          _ok: unknown,
          fail: (e: { code: number; PERMISSION_DENIED: number; TIMEOUT: number }) => void,
        ) => fail({ code: 1, PERMISSION_DENIED: 1, TIMEOUT: 3 }),
      );
      api();
      await openContext();
      await userEvent.click(screen.getByRole('switch', { name: 'Add location' }));
      await userEvent.click(screen.getByRole('button', { name: 'Use my current position' }));
      expect(await screen.findByText(/did not share the position/)).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: /Latitude/ })).toHaveValue('');
    });

    it('editing a reading shows its location, and turning it off clears it', async () => {
      const existing = readingDetail();
      existing.reading.location = { name: 'Home', lat: 3.1, lon: 101.7 };
      const fake = api({ 'PATCH /api/readings/:id': () => existing });
      render(ReadingWizard, { mode: 'edit', existing });
      await screen.findByRole('combobox', { name: /Card for|All cards/ }).catch(() => undefined);
      const toggle = await screen.findByRole('switch', { name: 'Add location' });
      expect(toggle).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByRole('textbox', { name: /Place name/ })).toHaveValue('Home');
      await userEvent.click(toggle);
      await userEvent.type(screen.getByRole('textbox', { name: /Why the correction/ }), 'no place');
      await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(fake.callsTo('PATCH /api/readings/:id')).toHaveLength(1));
      const sent = (fake.callsTo('PATCH /api/readings/:id')[0]?.input ?? {}) as {
        body?: { location?: unknown };
      };
      expect(sent.body?.location).toBeNull();
    });

    it('has no axe violations with the fields open, in English and Chinese', async () => {
      api();
      const view = render(ReadingWizard, { mode: 'new' });
      await screen.findByRole('combobox', { name: /Card for Past/ });
      await userEvent.click(screen.getByRole('button', { name: /Notes, photos and time/ }));
      await userEvent.click(screen.getByRole('switch', { name: 'Add location' }));
      expect(await axeViolations()).toEqual([]);
      view.unmount();
      i18n.locale = 'zh-CN';
      render(ReadingWizard, { mode: 'new' });
      await screen.findByRole('combobox', { name: /的牌（第 1 张/ });
      await userEvent.click(screen.getByRole('button', { name: /笔记、照片与时间/ }));
      await userEvent.click(screen.getByRole('switch', { name: '添加地点' }));
      expect(await axeViolations()).toEqual([]);
    });
  });

  it('has no axe violations in English and Chinese', async () => {
    api();
    const view = render(ReadingWizard, { mode: 'new' });
    await screen.findByRole('combobox', { name: /Card for Past/ });
    expect(await axeViolations()).toEqual([]);
    view.unmount();
    i18n.locale = 'zh-CN';
    render(ReadingWizard, { mode: 'new' });
    await screen.findByRole('combobox', { name: /的牌（第 1 张/ });
    expect(await axeViolations()).toEqual([]);
  });
});
