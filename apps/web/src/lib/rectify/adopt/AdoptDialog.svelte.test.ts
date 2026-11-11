// The Adopt dialog (MRE.5, U7): the exact write, a time inside the window, the zone and place ticks, the typed code for a documented
// value, the result with Restore. Requests go through the real route table (fake API), so a body the contract refuses fails here.
import {
  type AdoptResult,
  AppError,
  CaseSettings,
  type CaseView,
  type EntityBirth,
  type Place,
  shortId,
} from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { type Handlers, installFakeApi } from '../../../test/fake-api.js';
import { settings } from '../../../test/fixtures.js';
import { eid, entityDetail, entityView } from '../../entities/test-fixtures.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import { polyfillDialog } from '../../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../../settings.svelte.js';
import AdoptDialog from './AdoptDialog.svelte';

polyfillDialog();
beforeAll(async () => {
  await loadArea('rectifyAdopt');
});
beforeEach(() => settingsStore.reset());
afterEach(() => {
  i18n.locale = 'en';
});

const CASE = eid(7, 'c');
const PERSON = eid(1);
// 10:00 to 12:00 in Kuala Lumpur (UTC+8) on 2020-03-10.
const WINDOW = { start: Date.UTC(2020, 2, 10, 2, 0), end: Date.UTC(2020, 2, 10, 4, 0) };
const KL: Place = {
  id: 'p1',
  name: 'Kuala Lumpur',
  lat: 3.139,
  lon: 101.6869,
  tz: 'Asia/Kuala_Lumpur',
};
const MUMBAI: Place = { id: 'p2', name: 'Mumbai', lat: 19.076, lon: 72.8777, tz: 'Asia/Kolkata' };

const approx: EntityBirth = {
  datetime: '1990-05-01T08:00:00+08:00',
  tz: 'Asia/Singapore',
  time_known: 'approximate',
  calendar: 'solar',
};
const exact: EntityBirth = { ...approx, time_known: 'exact', source: 'birth certificate' };

function caseView(): CaseView {
  return {
    id: CASE,
    title: 'Case',
    status: 'adopted',
    entity_id: PERSON,
    answer_count: 0,
    summary: null,
    stale: [],
    created_at: '2026-11-12T10:00:00+08:00',
    updated_at: '2026-11-12T10:00:00+08:00',
    deleted_at: null,
    answers: {},
    settings: CaseSettings.parse({}),
    packs: { rectification: null },
    engine_version: '1.0.0',
    selection: null,
    notes: '',
    revision: 1,
    input_hash: null,
  };
}

function api(birth: EntityBirth | null, overrides: Handlers = {}) {
  return installFakeApi({
    'GET /api/settings': () => settings(),
    'GET /api/entities/:id': () =>
      entityDetail(entityView({ birth, birth_lunar: null, name: 'Alex Tan' })),
    'POST /api/rectify/cases/:id/adopt': ({ body }): AdoptResult => ({
      case: caseView(),
      entity_id: PERSON,
      birth: {
        datetime: body.birth_time,
        tz: 'Asia/Kuala_Lumpur',
        time_known: 'approximate',
        calendar: 'solar',
        source: 'rectified (MRE case c, window 1-2, 2026-11-12)',
        reliability: 'C',
      },
      restore_revision: 1,
    }),
    'POST /api/rectify/cases/:id/adopt/undo': () => ({
      case: { ...caseView(), status: 'open' as const },
      entity_id: PERSON,
      birth,
    }),
    ...overrides,
  });
}

function open(places: Place[] = [], entityId: string | null = PERSON) {
  return render(AdoptDialog, { open: true, caseId: CASE, entityId, window: WINDOW, places });
}
const dialog = () => screen.getByRole('dialog');
const field = (name: string) => within(dialog()).getByLabelText(name);

describe('AdoptDialog', () => {
  it('states the write, defaults to the middle of the window and sends exactly that', async () => {
    const user = userEvent.setup();
    const fake = api(null);
    open();
    await waitFor(() => expect(field('Time')).toHaveValue('11:00'));
    expect(field('Date')).toHaveValue('2020-03-10');
    expect(field('Date')).toHaveFocus();
    const writes = within(dialog()).getByRole('region', { name: 'What is written' });
    expect(writes).toHaveTextContent('Birth time: 2020-03-10T11:00:00+08:00');
    expect(writes).toHaveTextContent('the zone set in Settings');
    expect(writes).toHaveTextContent('approximate (never exact)');
    expect(writes).toHaveTextContent('Reliability grade: C');
    expect(writes).toHaveTextContent(
      `rectified (MRE case ${CASE}, window ${WINDOW.start}-${WINDOW.end},`,
    );
    expect(dialog()).toHaveTextContent('A time inside the window, not a measured time.');
    expect(dialog()).toHaveTextContent('The person has no birth data. Nothing is replaced.');

    await user.click(within(dialog()).getByRole('button', { name: 'Adopt this time' }));
    await waitFor(() => expect(fake.callsTo('POST /api/rectify/cases/:id/adopt')).toHaveLength(1));
    expect(fake.callsTo('POST /api/rectify/cases/:id/adopt')[0]?.input).toMatchObject({
      params: { id: CASE },
      body: {
        window: WINDOW,
        birth_time: '2020-03-10T11:00:00+08:00',
        write_tz: false,
        write_location: false,
        place_id: null,
      },
    });
    expect(await within(dialog()).findByText(/^Adopted\./)).toHaveTextContent(
      'Alex Tan is now March 10, 2020 at 11:00:00 AM (Asia/Kuala_Lumpur), approximate, grade C',
    );
    expect(
      within(dialog()).getByRole('button', { name: 'Restore the previous value' }),
    ).toBeEnabled();
  });

  it('keeps the person’s zone and place unless ticked, and moves the fields when a zone is ticked', async () => {
    const user = userEvent.setup();
    const fake = api({ ...approx, location: { name: 'Singapore', lat: 1.35, lon: 103.82 } });
    open([KL, MUMBAI]);
    await waitFor(() => expect(field('Time')).toHaveValue('11:00'));
    const writes = () => within(dialog()).getByRole('region', { name: 'What is written' });
    expect(writes()).toHaveTextContent(
      'Time zone: Asia/Singapore (the one the person already has)',
    );
    expect(writes()).toHaveTextContent('Place: unchanged (Singapore (1.35, 103.82))');

    await user.selectOptions(field('Place of this case'), 'p2');
    await user.click(field('Also write the time zone Asia/Kolkata'));
    // The same instant, shown in the zone that will be written.
    await waitFor(() => expect(field('Time')).toHaveValue('08:30'));
    expect(writes()).toHaveTextContent('Birth time: 2020-03-10T08:30:00+05:30');
    expect(writes()).toHaveTextContent('Time zone: Asia/Kolkata (from the ticked place)');
    await user.click(within(dialog()).getByLabelText(/Also write the place/));
    expect(writes()).toHaveTextContent('Place: Mumbai (19.076, 72.8777)');

    await user.click(within(dialog()).getByRole('button', { name: 'Adopt this time' }));
    await waitFor(() => expect(fake.callsTo('POST /api/rectify/cases/:id/adopt')).toHaveLength(1));
    expect(fake.callsTo('POST /api/rectify/cases/:id/adopt')[0]?.input).toMatchObject({
      body: {
        birth_time: '2020-03-10T08:30:00+05:30',
        write_tz: true,
        write_location: true,
        place_id: 'p2',
      },
    });
  });

  it('refuses a time outside the window, the end included, before sending anything', async () => {
    const user = userEvent.setup();
    const fake = api(approx);
    open();
    await waitFor(() => expect(field('Time')).toHaveValue('11:00'));
    const submit = () => within(dialog()).getByRole('button', { name: 'Adopt this time' });
    // The window is [10:00, 12:00): 12:00 is outside.
    await user.clear(field('Time'));
    await user.type(field('Time'), '12:00');
    expect(field('Time')).toHaveAccessibleDescription(/Pick a time inside the window/);
    expect(submit()).toHaveAttribute('disabled');
    await user.clear(field('Time'));
    await user.type(field('Time'), '10:00');
    await waitFor(() => expect(submit()).not.toHaveAttribute('disabled'));
    expect(fake.callsTo('POST /api/rectify/cases/:id/adopt')).toHaveLength(0);
  });

  it('asks for the code before it replaces a documented value, and says what is replaced', async () => {
    const user = userEvent.setup();
    const fake = api(exact);
    open();
    await waitFor(() => expect(field('Time')).toHaveValue('11:00'));
    expect(dialog()).toHaveTextContent('replaces a documented value');
    expect(dialog()).toHaveTextContent('The time is marked exact.');
    expect(dialog()).toHaveTextContent('Source: birth certificate');
    expect(dialog()).toHaveTextContent(shortId(PERSON));
    const submit = () =>
      within(dialog()).getByRole('button', { name: 'Replace the documented value' });
    expect(submit()).toHaveAttribute('disabled');
    await user.type(field('Type the code to replace the documented value'), shortId(PERSON));
    await user.click(submit());
    await waitFor(() => expect(fake.callsTo('POST /api/rectify/cases/:id/adopt')).toHaveLength(1));
    expect(fake.callsTo('POST /api/rectify/cases/:id/adopt')[0]?.input).toMatchObject({
      body: { confirm_replace: shortId(PERSON) },
    });
  });

  it('puts the server’s refusal of the code at the code field', async () => {
    const user = userEvent.setup();
    api(exact, {
      'POST /api/rectify/cases/:id/adopt': () => {
        throw new AppError('VALIDATION_FAILED', {
          errors: [{ code: 'CONFIRM_MISMATCH', detail: 'no', pointer: '/confirm_replace' }],
        });
      },
    });
    open();
    await waitFor(() => expect(field('Time')).toHaveValue('11:00'));
    await user.type(field('Type the code to replace the documented value'), shortId(PERSON));
    await user.click(
      within(dialog()).getByRole('button', { name: 'Replace the documented value' }),
    );
    expect(await within(dialog()).findByText('That is not the code.')).toBeInTheDocument();
  });

  it('says so when the case has no person, and offers nothing to press', async () => {
    api(null);
    open([], null);
    expect(await within(dialog()).findByText(/not linked to a person/)).toBeInTheDocument();
    expect(within(dialog()).queryByRole('button', { name: 'Adopt this time' })).toBeNull();
  });

  it('restores only after a second, explicit step', async () => {
    const user = userEvent.setup();
    const fake = api(approx);
    open();
    await waitFor(() => expect(field('Time')).toHaveValue('11:00'));
    await user.click(within(dialog()).getByRole('button', { name: 'Adopt this time' }));
    await user.click(
      await within(dialog()).findByRole('button', { name: 'Restore the previous value' }),
    );
    expect(dialog()).toHaveTextContent('overwrites any change made to the birth data since');
    expect(fake.callsTo('POST /api/rectify/cases/:id/adopt/undo')).toHaveLength(0);
    // Keep goes back without a request.
    await user.click(within(dialog()).getByRole('button', { name: 'Keep the adopted time' }));
    expect(fake.callsTo('POST /api/rectify/cases/:id/adopt/undo')).toHaveLength(0);

    await user.click(within(dialog()).getByRole('button', { name: 'Restore the previous value' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Restore' }));
    expect(await within(dialog()).findByText(/^Restored\./)).toBeInTheDocument();
    expect(dialog()).toHaveTextContent('Birth data now: May 1, 1990');
    expect(fake.callsTo('POST /api/rectify/cases/:id/adopt/undo')).toHaveLength(1);
  });

  it('keeps the result and the typed code when the case props are set again (a case reload)', async () => {
    const user = userEvent.setup();
    const fake = api(exact);
    const { rerender } = open();
    await waitFor(() => expect(field('Time')).toHaveValue('11:00'));
    const box = field('Type the code to replace the documented value');
    await user.type(box, shortId(PERSON).slice(0, 4));
    // The case store hands over a new view: the same id, read again.
    await rerender({ entityId: PERSON });
    expect(field('Type the code to replace the documented value')).toHaveValue(
      shortId(PERSON).slice(0, 4),
    );
    await user.type(box, shortId(PERSON).slice(4));
    await user.click(
      within(dialog()).getByRole('button', { name: 'Replace the documented value' }),
    );
    expect(await within(dialog()).findByText(/^Adopted\./)).toBeInTheDocument();
    await rerender({ entityId: PERSON });
    await rerender({ entityId: PERSON, places: [KL] });
    expect(within(dialog()).getByText(/^Adopted\./)).toBeInTheDocument();
    expect(within(dialog()).queryByLabelText('Date')).toBeNull();
    expect(fake.callsTo('GET /api/entities/:id')).toHaveLength(1);
  });

  it('says when nothing is left to restore', async () => {
    const user = userEvent.setup();
    api(null, {
      'POST /api/rectify/cases/:id/adopt/undo': () => {
        throw new AppError('VALIDATION_FAILED', {
          errors: [{ code: 'NOTHING_TO_UNDO', detail: 'none' }],
        });
      },
    });
    open();
    await waitFor(() => expect(field('Time')).toHaveValue('11:00'));
    await user.click(within(dialog()).getByRole('button', { name: 'Adopt this time' }));
    await user.click(
      await within(dialog()).findByRole('button', { name: 'Restore the previous value' }),
    );
    await user.click(within(dialog()).getByRole('button', { name: 'Restore' }));
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'There is no adoption to restore.',
    );
  });

  it('has no axe violations in the form, in the result and in Chinese', async () => {
    const user = userEvent.setup();
    api(exact);
    const { container } = open([KL, MUMBAI]);
    await waitFor(() => expect(field('Time')).toHaveValue('11:00'));
    expect(await axeViolations(container)).toEqual([]);
    i18n.locale = 'zh-CN';
    await waitFor(() => expect(dialog()).toHaveTextContent('采用这个时间段'));
    expect(await axeViolations(container)).toEqual([]);
    expect(dialog()).toHaveTextContent('这个人的出生资料有凭据');

    i18n.locale = 'en';
    await waitFor(() => expect(dialog()).toHaveTextContent('Adopt this window'));
    await user.type(field('Type the code to replace the documented value'), shortId(PERSON));
    await user.click(
      within(dialog()).getByRole('button', { name: 'Replace the documented value' }),
    );
    await within(dialog()).findByText(/^Adopted\./);
    expect(await axeViolations(container)).toEqual([]);
  }, 20_000);
});
