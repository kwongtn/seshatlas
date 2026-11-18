// Sessions in the reading form (M9): the choice shows only while Professional is on, the picker offers clients only, the request
// carries exactly the session fields, a refusal reads in plain words at its field, and old drafts and old sessions still work.
import {
  AppError,
  type DeckDetail,
  type DeckSummary,
  type EntitySummary,
  type SpreadDetail,
  type SpreadSummary,
} from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { readingDetail, rwsDeck, settings, spread } from '../../test/fixtures.js';
import { eid, entitySummary } from '../entities/test-fixtures.js';
import { i18n, loadArea } from '../i18n/index.svelte.js';
import { entityNames } from '../mentions/names.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import { writeJson } from '../storage.js';
import { emptyDraft, emptySession } from './draft.js';
import ReadingWizard from './ReadingWizard.svelte';

const goto = vi.hoisted(() => vi.fn());
vi.mock('$app/navigation', () => ({ goto }));
vi.mock('$app/paths', () => ({
  resolve: (route: string, params: Record<string, string> = {}) =>
    route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? ''),
}));

const PRO = { enabled: true, practitioner_name: null, disclaimers: [] };
const MEI: EntitySummary = entitySummary({
  id: eid(1),
  name: 'Mei Lin',
  aliases: [],
  is_client: true,
});
const STORED = {
  duration_min: 60,
  mode: 'email' as const,
  fee: 120,
  currency: 'MYR',
  booking_ref: 'ref-9',
  client_visible_summary: 'Take your time.',
};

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

function api(
  overrides: Parameters<typeof installFakeApi>[0] = {},
  opts: { pro?: boolean; clients?: EntitySummary[] } = {},
) {
  const deck = rwsDeck();
  const spreads = ['horseshoe-7', 'single-card', 'three-card'].map((id) => spread(id));
  return installFakeApi({
    'GET /api/settings': () =>
      settings({
        ui_locale: i18n.locale as 'en' | 'zh-CN',
        ...(opts.pro === false ? {} : { professional: PRO }),
      }),
    'GET /api/decks': () => [summary(deck)],
    'GET /api/decks/:ref': () => deck,
    'GET /api/spreads': () => spreads.map(spreadSummary),
    'GET /api/spreads/:ref': ({ params }) =>
      spreads.find((s) => s.ref === params.ref || s.id === params.ref) ??
      (spreads[0] as SpreadDetail),
    'GET /api/readings': () => ({ items: [], next_cursor: null }),
    'GET /api/entities': () => ({ items: opts.clients ?? [MEI], next_cursor: null }),
    'GET /api/entity-names': () => [
      { id: MEI.id, type: 'person' as const, name: MEI.name, aliases: [], deleted: false },
    ],
    'POST /api/readings': () => readingDetail(),
    ...overrides,
  });
}

// The card chooser takes focus once the deck is in; typing before that would lose its first keys (the form's own behaviour).
const ready = () =>
  waitFor(() =>
    expect(screen.getByRole('combobox', { name: /Card for Past|的牌（第 1 张/ })).toHaveFocus(),
  );
const choose = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('radio', { name: 'Session' }));
};
const pickClient = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('combobox', { name: 'Find a client' }));
  await user.click(await screen.findByRole('option', { name: /Mei Lin/ }));
};
/** The body of the first request of a kind that the form sent. */
const sentBody = (
  fake: {
    callsTo: (key: 'POST /api/readings' | 'PATCH /api/readings/:id') => { input: unknown }[];
  },
  key: 'POST /api/readings' | 'PATCH /api/readings/:id',
): Record<string, unknown> =>
  ((fake.callsTo(key)[0]?.input ?? {}) as { body?: Record<string, unknown> }).body ?? {};
// A label reads "Fee optional": the word is a separate span.
const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}`));

beforeAll(() => loadArea('professionalSession'));
beforeEach(() => {
  localStorage.clear();
  settingsStore.reset();
  entityNames.clear();
  goto.mockReset();
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('the session choice', () => {
  it('is not there while Professional is off, and the form is the one it always was', async () => {
    api({}, { pro: false });
    render(ReadingWizard, { mode: 'new' });
    expect(await screen.findByRole('group', { name: 'Who is it for' })).toBeVisible();
    await screen.findByRole('combobox', { name: /Card for Past/ });
    expect(screen.queryByRole('group', { name: 'Kind of entry' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Session' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Session details' })).toBeNull();
  });

  it('is there while Professional is on, and choosing it swaps the querent for the session block', async () => {
    const user = userEvent.setup({ delay: null });
    api();
    render(ReadingWizard, { mode: 'new' });
    expect(await screen.findByRole('radio', { name: 'Reading' })).toBeChecked();
    expect(screen.getByRole('group', { name: 'Who is it for' })).toBeVisible();
    await choose(user);
    expect(screen.getByRole('radio', { name: 'Session' })).toBeChecked();
    expect(screen.getByRole('group', { name: 'Session details' })).toBeVisible();
    expect(screen.queryByRole('group', { name: 'Who is it for' })).toBeNull();
    expect(screen.getByText(/nothing is sent anywhere/)).toBeVisible();
    // Back to a reading: the querent choice returns.
    await user.click(screen.getByRole('radio', { name: 'Reading' }));
    expect(screen.getByRole('group', { name: 'Who is it for' })).toBeVisible();
  });

  it('is not offered on a daily card', async () => {
    api();
    render(ReadingWizard, { mode: 'new', kind: 'daily_draw' });
    await screen.findByRole('heading', { name: 'Today’s card' });
    await waitFor(() => expect(screen.queryByRole('radio', { name: 'Session' })).toBeNull());
  });
});

describe('saving a session', () => {
  it('sends kind session, the client as querent and exactly the session fields', async () => {
    const user = userEvent.setup({ delay: null });
    const fake = api();
    render(ReadingWizard, { mode: 'new' });
    await ready();
    await choose(user);
    await pickClient(user);
    await user.type(field('Length in minutes'), '45');
    await user.selectOptions(field('How it was held'), 'Online');
    await user.type(field('Fee'), '80,50');
    await user.type(field('Currency'), 'eur');
    await user.type(field('Booking reference or link'), 'https://cal.example/b/1');
    await user.type(field('Summary for the client'), 'Be patient.');
    await user.type(screen.getByRole('textbox', { name: 'The question you asked' }), 'Her move');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
    const body = sentBody(fake, 'POST /api/readings');
    expect(body).toMatchObject({
      kind: 'session',
      querent: { type: 'entity', id: MEI.id },
      question: 'Her move',
    });
    expect(body.session).toEqual({
      duration_min: 45,
      mode: 'online',
      fee: 80.5,
      currency: 'EUR',
      booking_ref: 'https://cal.example/b/1',
      client_visible_summary: 'Be patient.',
    });
    await waitFor(() => expect(goto).toHaveBeenCalled());
  });

  it('a reading made while Professional is on carries no session', async () => {
    const user = userEvent.setup({ delay: null });
    const fake = api();
    render(ReadingWizard, { mode: 'new' });
    await ready();
    await screen.findByRole('radio', { name: 'Reading' });
    await user.type(screen.getByRole('textbox', { name: 'The question you asked' }), 'Mine');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
    const body = sentBody(fake, 'POST /api/readings');
    expect(body.kind).toBe('reading');
    // The route table fills the default; the form sent none.
    expect(body.session).toBeNull();
  });

  it('asks for a client before sending anything', async () => {
    const user = userEvent.setup({ delay: null });
    const fake = api();
    render(ReadingWizard, { mode: 'new' });
    await ready();
    await choose(user);
    await user.type(screen.getByRole('textbox', { name: 'The question you asked' }), 'Her move');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const box = await screen.findByRole('combobox', { name: 'Find a client' });
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAccessibleDescription(/Choose the client this session is for\./);
    expect(fake.callsTo('POST /api/readings')).toHaveLength(0);
    await waitFor(() => expect(box).toHaveFocus());
  });

  it('refuses a fee with three decimals at its field, in plain words, and sends nothing', async () => {
    const user = userEvent.setup({ delay: null });
    const fake = api();
    render(ReadingWizard, { mode: 'new' });
    await ready();
    await choose(user);
    await pickClient(user);
    await user.type(field('Fee'), '12.345');
    await user.type(screen.getByRole('textbox', { name: 'The question you asked' }), 'Her move');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(/Enter an amount of 0 or more with at most two decimals/),
    ).toBeVisible();
    expect(field('Fee')).toHaveAttribute('aria-invalid', 'true');
    expect(fake.callsTo('POST /api/readings')).toHaveLength(0);
  });

  it('SESSION_CLIENT_REQUIRED from the server is said next to the client, and in the save bar', async () => {
    const user = userEvent.setup({ delay: null });
    api({
      'POST /api/readings': () => {
        throw new AppError('SESSION_CLIENT_REQUIRED', {
          errors: [
            {
              code: 'SESSION_CLIENT_REQUIRED',
              detail: 'The querent is not a client',
              pointer: '/body/querent',
            },
          ],
        });
      },
    });
    render(ReadingWizard, { mode: 'new' });
    await ready();
    await choose(user);
    await pickClient(user);
    await user.type(screen.getByRole('textbox', { name: 'The question you asked' }), 'Her move');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const box = await screen.findByRole('combobox', { name: 'Find a client' });
    expect(box).toHaveAccessibleDescription(/not marked as a client/);
    expect(box).toHaveAttribute('aria-invalid', 'true');
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('This person is not marked as a client');
    expect(alert).not.toHaveTextContent('That did not work');
    // Choosing a client again answers the refusal: the message at the picker goes.
    await user.click(box);
    await user.click(await screen.findByRole('option', { name: /Mei Lin/ }));
    await waitFor(() =>
      expect(screen.queryByRole('combobox', { name: 'Find a client' })).toBeNull(),
    );
    expect(
      within(screen.getByRole('group', { name: 'Client' })).queryByText(/not marked as a client/),
    ).toBeNull();
  });

  it('a refusal reopens a collapsed question step and puts focus on the field', async () => {
    const user = userEvent.setup({ delay: null });
    const fake = api();
    render(ReadingWizard, { mode: 'new' });
    await ready();
    await choose(user);
    const step = screen.getByRole('button', { name: /^Question/ });
    await user.click(step);
    expect(step).toHaveAttribute('aria-expanded', 'false');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const box = await screen.findByRole('combobox', { name: 'Find a client' });
    expect(step).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(box).toHaveFocus());
    expect(fake.callsTo('POST /api/readings')).toHaveLength(0);
  });

  it('a client who is gone (the reference check) is said at the client field', async () => {
    const user = userEvent.setup({ delay: null });
    api({
      'POST /api/readings': () => {
        throw new AppError('REFERENCE_INVALID', {
          errors: [
            { code: 'REFERENCE_INVALID', detail: 'No such entity', pointer: '/body/querent/id' },
          ],
        });
      },
    });
    render(ReadingWizard, { mode: 'new' });
    await ready();
    await choose(user);
    await pickClient(user);
    await user.type(screen.getByRole('textbox', { name: 'The question you asked' }), 'Her move');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const box = await screen.findByRole('combobox', { name: 'Find a client' });
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAccessibleDescription(/No such entity/);
  });

  it('shows a server finding on a session field in our words', async () => {
    const user = userEvent.setup({ delay: null });
    api({
      'POST /api/readings': () => {
        throw new AppError('VALIDATION_FAILED', {
          errors: [
            { code: 'FEE_PRECISION', detail: 'At most 2 decimals', pointer: '/body/session/fee' },
          ],
        });
      },
    });
    render(ReadingWizard, { mode: 'new' });
    await ready();
    await choose(user);
    await pickClient(user);
    await user.type(field('Fee'), '5');
    await user.type(screen.getByRole('textbox', { name: 'The question you asked' }), 'Her move');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Enter an amount of 0 or more/)).toBeVisible();
    expect(screen.queryByText('At most 2 decimals')).toBeNull();
  });
});

describe('editing', () => {
  const stored = (querent: { type: 'entity'; id: string } | { type: 'anonymous'; label: string }) =>
    readingDetail(undefined, { kind: 'session', querent, session: STORED });

  it('shows a stored session, and a PATCH of it is the same session', async () => {
    const user = userEvent.setup({ delay: null });
    const existing = stored({ type: 'entity', id: MEI.id });
    const fake = api({ 'PATCH /api/readings/:id': () => existing });
    render(ReadingWizard, { mode: 'edit', existing });
    expect(await screen.findByRole('radio', { name: 'Session' })).toBeChecked();
    expect(field('Length in minutes')).toHaveValue('60');
    expect(field('Fee')).toHaveValue('120');
    expect(field('How it was held')).toHaveValue('email');
    expect(await screen.findByText('Mei Lin')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/readings/:id')).toHaveLength(1));
    const body = sentBody(fake, 'PATCH /api/readings/:id');
    expect(body).toMatchObject({ kind: 'session', querent: { type: 'entity', id: MEI.id } });
    expect(body.session).toEqual(STORED);
  });

  it('a session whose client was purged (anonymous querent) can still be saved', async () => {
    const user = userEvent.setup({ delay: null });
    const existing = stored({ type: 'anonymous', label: 'anonymous' });
    const fake = api({ 'PATCH /api/readings/:id': () => existing });
    render(ReadingWizard, { mode: 'edit', existing });
    expect(await screen.findByText('For anonymous')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/readings/:id')).toHaveLength(1));
    expect(screen.queryByText('Choose the client this session is for.')).toBeNull();
  });

  it('turning a session back into a reading clears the stored session', async () => {
    const user = userEvent.setup({ delay: null });
    const existing = stored({ type: 'entity', id: MEI.id });
    const fake = api({ 'PATCH /api/readings/:id': () => existing });
    render(ReadingWizard, { mode: 'edit', existing });
    await user.click(await screen.findByRole('radio', { name: 'Reading' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/readings/:id')).toHaveLength(1));
    const body = sentBody(fake, 'PATCH /api/readings/:id');
    expect(body).toMatchObject({ kind: 'reading', session: null });
  });

  it('an edit of an ordinary reading still sends session null and no Session choice while off', async () => {
    const user = userEvent.setup({ delay: null });
    const existing = readingDetail();
    const fake = api({ 'PATCH /api/readings/:id': () => existing }, { pro: false });
    render(ReadingWizard, { mode: 'edit', existing });
    await screen.findByRole('group', { name: 'Who is it for' });
    expect(screen.queryByRole('radio', { name: 'Session' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/readings/:id')).toHaveLength(1));
    const body = sentBody(fake, 'PATCH /api/readings/:id');
    expect(body).toMatchObject({ kind: 'reading', session: null });
  });
});

describe('drafts kept on this device', () => {
  it('restores a draft saved before sessions existed', async () => {
    const { session: _s, ...old } = emptyDraft({
      tz: 'Asia/Kuala_Lumpur',
      deck_ref: 'rws-1909@1.0.0',
      spread_ref: 'horseshoe-7@1.0.0',
      now: Date.now(),
    });
    writeJson('draft:new:reading', { ...old, question: 'Saved before' });
    api();
    render(ReadingWizard, { mode: 'new' });
    expect(await screen.findByText('Your unsaved entry is back.')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'The question you asked' })).toHaveValue(
      'Saved before',
    );
    expect(await screen.findByRole('radio', { name: 'Reading' })).toBeChecked();
  });

  it('keeps a session draft with its fields and brings it back', async () => {
    const draft = {
      ...emptyDraft({
        tz: 'Asia/Kuala_Lumpur',
        deck_ref: 'rws-1909@1.0.0',
        spread_ref: 'horseshoe-7@1.0.0',
        now: Date.now(),
      }),
      kind: 'session',
      question: 'Her move',
      querent: { type: 'entity', id: MEI.id },
      session: { ...emptySession(), fee: '30', booking_ref: 'ref' },
    };
    writeJson('draft:new:reading', draft);
    api();
    render(ReadingWizard, { mode: 'new' });
    expect(await screen.findByRole('radio', { name: 'Session' })).toBeChecked();
    expect(field('Fee')).toHaveValue('30');
    expect(await screen.findByText('Mei Lin')).toBeVisible();
  });
});

describe('in Chinese, and for assistive technology', () => {
  it('names the choice and the fields in Chinese', async () => {
    const user = userEvent.setup({ delay: null });
    i18n.locale = 'zh-CN';
    api({}, { clients: [] });
    render(ReadingWizard, { mode: 'new' });
    await user.click(await screen.findByRole('radio', { name: '咨询' }));
    expect(screen.getByRole('group', { name: '记录类型' })).toBeVisible();
    expect(screen.getByRole('group', { name: '咨询详情' })).toBeVisible();
    expect(await screen.findByText(/你还没有添加客户/)).toBeVisible();
    expect(screen.getByRole('link', { name: '添加客户' })).toHaveAttribute(
      'href',
      '/entities/new?client=1',
    );
  });

  it('has no axe violations with a session open, in English and Chinese', async () => {
    const user = userEvent.setup({ delay: null });
    api();
    const view = render(ReadingWizard, { mode: 'new' });
    await ready();
    await choose(user);
    await pickClient(user);
    expect(await axeViolations()).toEqual([]);
    view.unmount();
    i18n.locale = 'zh-CN';
    render(ReadingWizard, { mode: 'new' });
    await user.click(await screen.findByRole('radio', { name: '咨询' }));
    expect(within(screen.getByRole('group', { name: '咨询详情' })).getByText('客户')).toBeVisible();
    expect(await axeViolations()).toEqual([]);
  });
});
