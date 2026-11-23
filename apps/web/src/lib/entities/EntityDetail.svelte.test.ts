import { type EntityDetail as Detail, shortId } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import { ids, readingSummary, settings } from '../../test/fixtures.js';
import { ASOF, allOk, chartsFixture } from '../charts/test-fixtures.js';
import { i18n } from '../i18n/index.svelte.js';
import { exportRecord, goto, polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import { toasts } from '../toast.svelte.js';
import EntityDetail from './EntityDetail.svelte';
import { AT, contextPreview, eid, entityDetail, entityView, TZ } from './test-fixtures.js';

vi.mock('$app/state', () => import('../llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('../llm/test-fixtures.svelte.js'));
polyfillDialog();

const ID = eid(1);

function api(detail: () => Detail, overrides: Handlers = {}, locale: 'en' | 'zh-CN' = 'en') {
  return installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: locale }),
    'GET /api/entities/:id': () => detail(),
    ...overrides,
  });
}

beforeEach(() => {
  settingsStore.reset();
  toasts.clear();
  goto.mockClear();
});
afterEach(() => {
  i18n.locale = 'en';
});

function fullDetail(): Detail {
  const snapshot = contextPreview('2025-07-25T09:30:00+08:00', TZ).snapshots[0];
  return entityDetail(entityView(), {
    stories: [
      {
        id: eid(1, 'f'),
        entity_id: ID,
        date: '2026-09-12',
        text: 'Offered a transfer to **Singapore**.',
        tags: ['career'],
        created_at: AT,
        updated_at: AT,
        deleted_at: null,
      },
    ],
    readings: {
      items: [{ ...readingSummary(), entity_roles: ['querent', 'mentioned'] }],
      next_cursor: 'c1',
    },
    reading_count: 2,
    related: [
      {
        entity: { id: eid(2), type: 'project', name: 'Lighthouse', aliases: [] },
        relation: 'works on',
        note: null,
        direction: 'outgoing',
      },
      {
        entity: { id: eid(3), type: 'person', name: 'Mei', aliases: [] },
        relation: 'manager of',
        note: null,
        direction: 'incoming',
      },
    ],
    derived_charts: snapshot
      ? [
          {
            ...snapshot,
            id: eid(1, 'd'),
            rendered_text: {
              en: '**农历** 2025年闰六月初一\nComputed by lunar v1.0. This is a calculation, not an interpretation.',
            },
          },
        ]
      : [],
    chart_states: [],
    left_system: {
      exports: [
        exportRecord({ entity_ids: [ID], redaction_profile: 'pseudonymize' }),
        // A copied birth chart (ADR-0050): no reading to open, no bundle variant, the chart and its date in words.
        exportRecord({
          id: '0192f3b2-7c1e-7e00-8000-0000000000e1',
          reading_id: null,
          reading_revision: null,
          entity_ids: [ID],
          prompt_ref: null,
          chart_ref: {
            kind: 'entity_chart',
            providers: ['bazi'],
            as_of: '2026-06-15',
            language: 'zh-TW',
          },
        }),
        // A picture saved as a file (ADR-0071, ADR-0073): worded by destination and format, with only what chart_ref holds.
        exportRecord({
          id: '0192f3b2-7c1e-7e00-8000-0000000000e2',
          reading_id: null,
          reading_revision: null,
          entity_ids: [ID],
          prompt_ref: null,
          destination: 'file',
          chart_ref: {
            kind: 'entity_chart',
            providers: ['western-astrology'],
            as_of: '2026-06-15',
            language: 'en',
            format: 'svg',
            view: 'western',
            theme: 'dark',
            header: 'label',
          },
        }),
      ],
      entity_exports: [
        { id: eid(1, 'c'), created_at: AT, readings: 3, attachments: 1, bytes: 24_000 },
        {
          id: eid(2, 'c'),
          created_at: AT,
          readings: 2,
          attachments: 0,
          bytes: 3000,
          kind: 'transfer',
        },
      ],
    },
  });
}

describe('EntityDetail', () => {
  it('shows who it is, both birth calendars, stories, readings with roles, charts and what left', async () => {
    const user = userEvent.setup();
    const second = {
      ...readingSummary(),
      id: ids.reading2,
      question: 'Second question',
      entity_roles: ['reader' as const],
    };
    installFakeApi({
      'GET /api/settings': () => settings(),
      'GET /api/entities/:id': ({ query }) =>
        query.cursor
          ? entityDetail(entityView(), {
              readings: { items: [second], next_cursor: null },
              reading_count: 2,
            })
          : fullDetail(),
      'POST /api/entities/:id/charts/recompute': () => ({ derived_charts: [], chart_states: [] }),
    });
    render(EntityDetail, { id: ID });
    expect(await screen.findByRole('heading', { level: 1, name: 'Alex Tan' })).toBeInTheDocument();
    expect(screen.getByText('Also: Alex, 小亚')).toBeInTheDocument();
    expect(screen.getByText('Appears as “Person A” in redacted exports.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Consent not needed' })).toHaveAttribute(
      'href',
      '#consent',
    );
    const about = screen.getByRole('region', { name: 'About' });
    expect(within(about).getByText('July 25, 2025 at 9:30 AM')).toBeInTheDocument();
    expect(within(about).getByText('2025年闰六月初一')).toBeInTheDocument();

    const stories = screen.getByRole('region', { name: 'Stories' });
    expect(within(stories).getByRole('heading', { name: 'Sep 12, 2026' })).toBeInTheDocument();
    expect(within(stories).getByText('Singapore').tagName).toBe('STRONG');

    const readings = screen.getByRole('region', { name: 'Readings · 2' });
    expect(within(readings).getByText('Querent')).toBeInTheDocument();
    expect(within(readings).getByText('Mentioned')).toBeInTheDocument();

    const charts = screen.getByRole('region', { name: 'Derived charts' });
    expect(charts).toHaveAttribute('id', 'charts');
    expect(
      within(charts).getByText(
        'Computed by lunar v1.0. This is a calculation, not an interpretation.',
      ),
    ).toBeInTheDocument();
    expect(within(charts).getAllByText(/Computed by/)).toHaveLength(1);

    const related = screen.getByRole('region', { name: 'Related' });
    expect(within(related).getByRole('link', { name: 'Lighthouse' })).toHaveAttribute(
      'href',
      `/entities/${eid(2)}`,
    );
    expect(within(related).getByText('links here as “manager of”')).toBeInTheDocument();

    const left = screen.getByRole('region', { name: 'What has left the system about this entry' });
    expect(within(left).getByText('Redaction: Pseudonyms for people')).toBeInTheDocument();
    const chartCopy = within(left).getByText(
      /Birth chart as Markdown: 八字 · Four Pillars, read as of/,
    );
    expect(chartCopy).toHaveTextContent(/Jun 15, 2026/);
    // The picture file: where it went and what it was (not “Copied”, not “as Markdown”), and nothing else about it.
    expect(within(left).getByText('Saved as an SVG file')).toBeInTheDocument();
    expect(
      within(left).getByText(
        'Western wheel, dark colours, header with label, read as of Jun 15, 2026',
      ),
    ).toBeInTheDocument();
    expect(within(left).getAllByText('Copied')).toHaveLength(2);
    expect(within(left).getAllByRole('link', { name: 'Open the reading' })).toHaveLength(1);
    expect(within(left).getByRole('link', { name: 'Open the reading' })).toHaveAttribute(
      'href',
      `/readings/${ids.reading}`,
    );
    expect(within(left).getByText('3 readings, 1 photo, 24 kB')).toBeInTheDocument();
    expect(
      within(left).getByText('For another instance: 2 readings, 0 photos, 3 kB'),
    ).toBeInTheDocument();
    const download = within(left).getByRole('link', {
      name: 'Download the full subject-access file for Alex Tan (.zip)',
    });
    expect(download).toHaveAttribute('href', `/api/entities/${ID}/export`);
    expect(download).toHaveAttribute('download');

    await user.click(within(readings).getByRole('button', { name: 'Load more' }));
    expect(await within(readings).findByText('Second question')).toBeInTheDocument();
    expect(within(readings).getByText('Reader')).toBeInTheDocument();

    await user.click(within(charts).getByRole('button', { name: 'Recompute' }));
    // Nothing came back: the panel gives way to the explanation of when charts exist.
    expect(
      await within(screen.getByRole('region', { name: 'Derived charts' })).findByText(
        /They are worked out from the birth data/,
      ),
    ).toBeInTheDocument();
  });

  it('records consent as the person’s statement; a client’s floor is pseudonyms', async () => {
    const user = userEvent.setup();
    let current = entityDetail(entityView({ is_client: true, privacy_class: 'client' }));
    const fake = api(() => current, {
      'POST /api/entities/:id/consent': ({ body }) => {
        const record = {
          id: eid(1, 'b'),
          llm_export: body.llm_export,
          redaction_min: body.redaction_min ?? null,
          recorded_at: body.recorded_at ?? AT,
          note: body.note ?? null,
          created_at: AT,
        };
        current = entityDetail(
          entityView({ is_client: true, consent: { llm_export: true, redaction_min: 'strip' } }),
          {
            consent: {
              status: 'granted',
              export_allowed: true,
              redaction_min: 'strip',
              history: [record],
            },
          },
        );
        return current.consent;
      },
    });
    render(EntityDetail, { id: ID });
    // One card (ADR-0062): the status, Change and History at the right, one line of what leaves; both closed at first.
    const consent = await screen.findByRole('group', { name: 'No consent recorded' });
    expect(consent.closest('#consent')).toBe(document.getElementById('consent'));
    expect(screen.queryByRole('region', { name: 'Consent' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'In exports' })).not.toBeInTheDocument();
    // The card comes right before the stories.
    expect(
      consent.compareDocumentPosition(screen.getByRole('region', { name: /^Stories/ })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(within(consent).getByText(/is a client and no consent is recorded/)).toBeInTheDocument();
    const change = within(consent).getByRole('button', { name: 'Change' });
    const historyButton = within(consent).getByRole('button', { name: 'History' });
    expect(change).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('combobox', { name: 'Minimum redaction' })).not.toBeInTheDocument();
    await user.click(change);
    expect(change).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('form', { name: 'Record what they said' });
    expect(document.getElementById(change.getAttribute('aria-controls') ?? '')).toContainElement(
      panel,
    );
    expect(within(panel).getByText(/This records Alex Tan’s own statement/)).toBeInTheDocument();

    const floor = within(panel).getByRole('combobox', { name: 'Minimum redaction' });
    expect([...floor.querySelectorAll('option')].map((o) => o.textContent)).toEqual([
      'Pseudonyms for people',
      'Remove people',
    ]);
    expect(floor).toHaveAccessibleDescription(/never sent as written/);
    await user.selectOptions(floor, 'strip');
    const when = within(panel).getByLabelText('When they said it');
    await user.clear(when);
    await user.type(when, '2026-10-30T10:15');
    await user.type(within(panel).getByRole('textbox', { name: /Note/ }), 'Agreed by email');
    await user.click(within(panel).getByRole('button', { name: 'Record consent' }));

    await waitFor(() => expect(fake.callsTo('POST /api/entities/:id/consent')).toHaveLength(1));
    expect(fake.callsTo('POST /api/entities/:id/consent')[0]?.input).toMatchObject({
      body: {
        llm_export: true,
        redaction_min: 'strip',
        recorded_at: '2026-10-30T10:15:00+08:00',
        note: 'Agreed by email',
      },
    });
    const agreed = await screen.findByRole('group', { name: 'Agreed to LLM export' });
    // Saving closes Change and gives focus back to the button that opened it.
    await waitFor(() => expect(change).toHaveAttribute('aria-expanded', 'false'));
    expect(change).toHaveFocus();
    await user.click(within(agreed).getByRole('button', { name: 'History' }));
    const history = screen.getByRole('list', { name: 'History' });
    expect(history).toHaveTextContent('Agreed');
    expect(history).toHaveTextContent('Agreed by email');
    expect(historyButton).toHaveAttribute('aria-expanded', 'true');

    // "Does not agree" sends no redaction; opening Change closes History.
    await user.click(within(agreed).getByRole('button', { name: 'Change' }));
    expect(historyButton).toHaveAttribute('aria-expanded', 'false');
    await user.click(screen.getByRole('radio', { name: 'Does not agree' }));
    expect(screen.queryByRole('combobox', { name: 'Minimum redaction' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Record consent' }));
    await waitFor(() => expect(fake.callsTo('POST /api/entities/:id/consent')).toHaveLength(2));
    expect(fake.callsTo('POST /api/entities/:id/consent')[1]?.input).toHaveProperty('body', {
      llm_export: false,
      recorded_at: expect.stringMatching(/\+08:00$/),
    });
  });

  it('adds a story dated today, and deletes one with Undo', async () => {
    const user = userEvent.setup();
    const story = {
      id: eid(1, 'f'),
      entity_id: ID,
      date: '2026-09-12',
      text: 'Old note',
      tags: [],
      created_at: AT,
      updated_at: AT,
      deleted_at: null,
    };
    const fake = api(() => entityDetail(entityView(), { stories: [story] }), {
      'POST /api/entities/:id/stories': ({ body }) => ({
        ...story,
        id: eid(2, 'f'),
        date: body.date,
        text: body.text,
        tags: body.tags,
      }),
      'DELETE /api/stories/:id': ({ params }) => ({ id: params.id, deleted_at: AT }),
      'POST /api/stories/:id/restore': ({ params }) => ({ id: params.id, deleted_at: null }),
    });
    render(EntityDetail, { id: ID });
    const stories = await screen.findByRole('region', { name: 'Stories' });
    await user.click(within(stories).getByRole('button', { name: 'Add a story' }));
    const date = within(stories).getByLabelText('Date') as HTMLInputElement;
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
    expect(date.value).toBe(today);
    await user.type(
      within(stories).getByRole('textbox', { name: 'Story' }),
      'Said yes to Singapore.',
    );
    await user.type(within(stories).getByRole('textbox', { name: 'Tags' }), 'Career{Enter}');
    await user.click(within(stories).getByRole('button', { name: 'Add story' }));
    await waitFor(() => expect(fake.callsTo('POST /api/entities/:id/stories')).toHaveLength(1));
    expect(fake.callsTo('POST /api/entities/:id/stories')[0]?.input).toMatchObject({
      body: { date: today, text: 'Said yes to Singapore.', tags: ['career'] },
    });

    await user.click(
      within(stories).getByRole('button', { name: 'Delete the story of Sep 12, 2026' }),
    );
    await waitFor(() => expect(fake.callsTo('DELETE /api/stories/:id')).toHaveLength(1));
    const undo = toasts.items.find((i) => i.action);
    expect(undo?.message).toBe('Story deleted.');
    await undo?.action?.run();
    expect(fake.callsTo('POST /api/stories/:id/restore')[0]?.input).toMatchObject({
      params: { id: story.id },
    });
  });

  it('edits outgoing links as a whole list, choosing entries from suggestions', async () => {
    const user = userEvent.setup();
    const detail = entityDetail(
      entityView({ links: [{ entity_id: eid(2), relation: 'works on', note: null }] }),
      {
        related: [
          {
            entity: { id: eid(2), type: 'project', name: 'Lighthouse', aliases: [] },
            relation: 'works on',
            note: null,
            direction: 'outgoing',
          },
        ],
      },
    );
    const fake = api(() => detail, {
      'GET /api/entity-suggestions': () => [
        { id: ID, type: 'person', name: 'Alex Tan', aliases: [] },
        { id: eid(3), type: 'person', name: 'Mei Lin', aliases: ['Mei'] },
      ],
      'PUT /api/entities/:id/links': () => detail.entity,
    });
    render(EntityDetail, { id: ID });
    const related = await screen.findByRole('region', { name: 'Related' });
    await user.click(within(related).getByRole('button', { name: 'Edit links' }));
    await user.type(within(related).getByRole('combobox', { name: 'Entry' }), 'me');
    await user.click(await within(related).findByRole('option', { name: /Mei Lin/ }));
    expect(within(related).queryByRole('option', { name: /Alex Tan/ })).not.toBeInTheDocument();
    await user.type(within(related).getByRole('textbox', { name: 'Relation' }), 'partner of');
    await user.click(within(related).getByRole('button', { name: 'Add link' }));
    await user.click(within(related).getByRole('button', { name: 'Save links' }));
    await waitFor(() => expect(fake.callsTo('PUT /api/entities/:id/links')).toHaveLength(1));
    expect(fake.callsTo('PUT /api/entities/:id/links')[0]?.input).toMatchObject({
      body: {
        links: [
          { entity_id: eid(2), relation: 'works on' },
          { entity_id: eid(3), relation: 'partner of' },
        ],
      },
    });
  });

  it('moves to the trash with Undo', async () => {
    const user = userEvent.setup();
    let deleted: string | null = null;
    const fake = api(() => entityDetail(entityView({ deleted_at: deleted })), {
      'DELETE /api/entities/:id': () => {
        deleted = AT;
        return { id: ID, deleted_at: AT };
      },
      'POST /api/entities/:id/restore': () => {
        deleted = null;
        return { id: ID, deleted_at: null };
      },
    });
    render(EntityDetail, { id: ID });
    await user.click(await screen.findByRole('button', { name: 'Move to trash' }));
    expect(await screen.findByText(/This entry is in the trash/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Record consent' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
    const undo = toasts.items.find((i) => i.action);
    expect(undo?.message).toBe('Moved Alex Tan to the trash.');
    await undo?.action?.run();
    expect(fake.callsTo('POST /api/entities/:id/restore')).toHaveLength(1);
    await waitFor(() =>
      expect(screen.queryByText(/This entry is in the trash/)).not.toBeInTheDocument(),
    );
  });

  it('keeps the zip download for an entry in the trash (the server opens trashed entries by id)', async () => {
    api(() => entityDetail(entityView({ deleted_at: AT })));
    render(EntityDetail, { id: ID });
    expect(await screen.findByText(/This entry is in the trash/)).toBeInTheDocument();
    const download = screen.getByRole('link', {
      name: 'Download the full subject-access file for Alex Tan (.zip)',
    });
    expect(download).toHaveAttribute('href', `/api/entities/${ID}/export`);
    expect(download).toHaveAttribute('download');
  });

  it('offers the transfer export beside the subject-access file, for a live entry and one in the trash', async () => {
    const user = userEvent.setup();
    for (const deleted_at of [null, AT]) {
      api(() => entityDetail(entityView({ deleted_at })), {
        'GET /api/entities/:id/transfer/related': () => ({
          entities: [],
          readings: 0,
          attachments: 0,
          sessions_excluded: 0,
        }),
      });
      const { unmount } = render(EntityDetail, { id: ID });
      const button = await screen.findByRole('button', { name: 'Export for another instance' });
      await user.click(button);
      const dialog = await screen.findByRole('dialog', { name: 'Export for another instance' });
      expect(await within(dialog).findByText(/nothing else needs a choice/)).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(button).toHaveFocus();
      unmount();
    }
  });

  it('purges after a choice, shows the dry-run counts, reports what was done and leaves the page', async () => {
    const user = userEvent.setup();
    const fake = api(() => entityDetail(entityView({ deleted_at: AT })), {
      'POST /api/entities/:id/purge-preview': () => ({
        id: ID,
        placeholder: 'a1b2c3d4',
        changes: {
          readings: 3,
          as_querent: 2,
          as_reader: 0,
          mentioned_in: 1,
          revisions: 1,
          interpretations: 0,
          predictions: 0,
          followups: 0,
          other_entities: 0,
          stories: 0,
          captions: 0,
          skipped_terms: 0,
        },
        removed: { stories: 2, links: 1, consent_records: 0, snapshots: 2, attachments: 0 },
      }),
      'POST /api/entities/:id/purge': () => ({
        id: ID,
        replaced_with: 'anonymous',
        purged: {
          stories: 2,
          links: 1,
          consent_records: 0,
          snapshots: 2,
          readings_unlinked: 3,
          attachments: 0,
        },
        changed: {
          readings: 3,
          as_querent: 2,
          as_reader: 0,
          mentioned_in: 3,
          revisions: 1,
          interpretations: 0,
          predictions: 0,
          followups: 0,
          other_entities: 0,
          stories: 0,
          captions: 0,
          skipped_terms: 0,
        },
      }),
    });
    render(EntityDetail, { id: ID });
    await user.click(await screen.findByRole('button', { name: 'Delete forever' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete forever' });
    expect(
      await within(dialog).findByText(/This will change 3 readings and 1 earlier revision/),
    ).toBeInTheDocument();
    const confirm = within(dialog).getByRole('button', { name: 'Delete forever' });
    expect(confirm).toBeDisabled();
    await user.click(within(dialog).getByRole('radio', { name: 'The word “anonymous”' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Short id' }), shortId(ID));
    await user.click(confirm);

    expect(await within(dialog).findByText('Deleted Alex Tan forever.')).toBeInTheDocument();
    expect(dialog).toHaveTextContent('2 stories');
    expect(dialog).toHaveTextContent('3 readings no longer linked');
    expect(fake.callsTo('POST /api/entities/:id/purge')[0]?.input).toMatchObject({
      body: { replace_with: 'anonymous', scrub: { mentions: true, plain_names: false } },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(goto).toHaveBeenCalledWith('/entities');
  });

  it('shows the reliability grade and where a rectified time came from, and nothing without a grade', async () => {
    const rectified = entityView({
      birth: {
        datetime: '2025-07-25T09:30:00+08:00',
        tz: TZ,
        time_known: 'approximate',
        calendar: 'solar',
        source: 'rectified (MRE case c1, window 1-2, 2026-11-12)',
        reliability: 'C',
      },
      birth_lunar: null,
    });
    api(() => entityDetail(rectified));
    const view = render(EntityDetail, { id: ID });
    const grade = (await screen.findByText('Reliability grade')).parentElement as HTMLElement;
    expect(grade).toHaveTextContent('C');
    expect(grade).toHaveTextContent('this is also the grade of a time found by Reverse engineer');
    expect(grade).toHaveTextContent('Written by Reverse engineer: a time chosen inside a window');
    expect(screen.getByText('rectified (MRE case c1, window 1-2, 2026-11-12)')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    view.unmount();

    api(() => fullDetail());
    render(EntityDetail, { id: ID });
    await screen.findAllByText('Alex Tan');
    expect(screen.queryByText('Reliability grade')).toBeNull();
  }, 20_000);

  it('adds the birth charts below the calendar, once the server lists the chart states', async () => {
    const charts = await chartsFixture('zh-CN');
    api(() => ({ ...fullDetail(), chart_states: allOk() }), {
      'GET /api/entities/:id/charts': ({ params }) => ({
        entity_id: params.id,
        as_of: ASOF,
        as_of_at: `${ASOF}T12:00:00+08:00`,
        tz: TZ,
        charts,
      }),
    });
    render(EntityDetail, { id: ID });
    const region = await screen.findByRole('region', { name: 'Birth charts' });
    expect(
      await within(region).findByRole('table', { name: /the twelve palaces/ }),
    ).toBeInTheDocument();
    // The calendar and the moon stay in "Derived charts"; the new charts are not dumped there as raw text.
    expect(
      within(screen.getByRole('region', { name: 'Derived charts' })).queryByText(/ziwei/),
    ).toBeNull();
    expect(await axeViolations()).toEqual([]);
  }, 20_000);

  it('has no axe violations, in English and Chinese, with Change and with History open', async () => {
    const user = userEvent.setup();
    api(fullDetail);
    const { unmount } = render(EntityDetail, { id: ID });
    await screen.findByRole('heading', { level: 1, name: 'Alex Tan' });
    expect(await axeViolations()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Change' }));
    expect(await axeViolations()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'History' }));
    expect(await axeViolations()).toEqual([]);
    unmount();
    settingsStore.reset();
    api(fullDetail, {}, 'zh-CN');
    render(EntityDetail, { id: ID });
    await user.click(await screen.findByRole('button', { name: '更改' }));
    expect(await axeViolations()).toEqual([]);
    await user.click(screen.getByRole('button', { name: '历史' }));
    expect(await axeViolations()).toEqual([]);
  }, 20_000);
});
