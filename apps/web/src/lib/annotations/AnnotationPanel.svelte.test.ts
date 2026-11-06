import { type AnnotationView, AppError } from '@seshatlas/core';
import { render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import { loggedIn } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import ToastHost from '../components/ToastHost.svelte';
import { i18n } from '../i18n/index.svelte.js';
import { toasts } from '../toast.svelte.js';
import AnnotationPanel from './AnnotationPanel.svelte';

const NOW = '2026-11-05T10:00:00+08:00';
let store: AnnotationView[];
let seq: number;

function view(o: Partial<AnnotationView> = {}): AnnotationView {
  seq += 1;
  return {
    id: `0190a000-0000-7000-8000-${String(seq).padStart(12, '0')}`,
    kind: 'card',
    pack_id: 'rws-1909',
    ref: 'major-00',
    locale: 'zh-CN',
    name: null,
    note: null,
    review: 'none',
    review_note: null,
    label: 'The Fool',
    created_at: NOW,
    updated_at: NOW,
    deleted_at: null,
    ...o,
  };
}

function api(extra: Handlers = {}) {
  return installFakeApi({
    'GET /api/annotations': ({ query }) => ({
      items: store.filter(
        (a) =>
          !a.deleted_at &&
          (!query.pack_id || a.pack_id === query.pack_id) &&
          (!query.kind || a.kind === query.kind) &&
          (!query.ref || a.ref === query.ref),
      ),
    }),
    'PUT /api/annotations': ({ body }) => {
      const i = store.findIndex(
        (a) =>
          a.kind === body.kind &&
          a.pack_id === body.pack_id &&
          a.ref === body.ref &&
          a.locale === body.locale,
      );
      const next = view({ ...(store[i] ?? {}), ...body, deleted_at: null, updated_at: NOW });
      if (i >= 0) store[i] = next;
      else store.push(next);
      return next;
    },
    'DELETE /api/annotations/:id': ({ params }) => {
      const a = store.find((x) => x.id === params.id);
      if (a) a.deleted_at = NOW;
      return { id: params.id, deleted_at: NOW };
    },
    'POST /api/annotations/:id/restore': ({ params }) => {
      const a = store.find((x) => x.id === params.id) as AnnotationView;
      a.deleted_at = null;
      return a;
    },
    ...extra,
  });
}

function mount(props: Partial<ComponentProps<typeof AnnotationPanel>> = {}) {
  return render(AnnotationPanel, {
    kind: 'card',
    packId: 'rws-1909',
    refKey: 'major-00',
    label: 'The Fool',
    locales: ['en', 'zh-CN'],
    contentLocale: 'zh-CN',
    ...props,
  });
}

const toggle = () =>
  screen.getByRole('button', { name: 'Edit wording, add a note or flag for review' });
const nameBox = () => screen.getByRole('textbox', { name: 'Your wording' });
const noteBox = () => screen.getByRole('textbox', { name: 'Your note' });
const save = () => screen.getByRole('button', { name: 'Save' });
async function open() {
  await userEvent.click(toggle());
  await screen.findByRole('textbox', { name: 'Your wording' });
}

beforeEach(() => {
  store = [];
  seq = 0;
  session.set(loggedIn);
});
afterEach(() => {
  i18n.locale = 'en';
  toasts.clear();
});

describe('AnnotationPanel', () => {
  it('is collapsed, opens with the keyboard and loads only then', async () => {
    const fake = api();
    mount();
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('textbox', { name: 'Your wording' })).not.toBeInTheDocument();
    expect(fake.callsTo('GET /api/annotations')).toHaveLength(0);

    toggle().focus();
    await userEvent.keyboard('{Enter}');
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    await screen.findByRole('textbox', { name: 'Your wording' });
    expect(fake.callsTo('GET /api/annotations')).toHaveLength(1);
    expect(fake.callsTo('GET /api/annotations')[0]?.input).toMatchObject({
      query: { pack_id: 'rws-1909', kind: 'card', ref: 'major-00' },
    });
    expect(save()).toHaveAttribute('disabled');
    expect(await axeViolations()).toEqual([]);

    await userEvent.keyboard('{Enter}');
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows what is stored for the content language, with the pack’s own wording as context', async () => {
    store = [
      view({
        name: '愚者',
        note: 'Check against the book.',
        review: 'needs_review',
        review_note: 'Too literal?',
        label: 'The Fool',
      }),
    ];
    api();
    mount({ label: '愚者' });
    await open();
    expect(screen.getByText('Pack wording: The Fool')).toBeInTheDocument();
    expect(nameBox()).toHaveValue('愚者');
    expect(nameBox()).toHaveAttribute('lang', 'zh-CN');
    expect(noteBox()).toHaveValue('Check against the book.');
    expect(screen.getByRole('combobox', { name: 'Review' })).toHaveValue('needs_review');
    expect(screen.getByRole('textbox', { name: 'Review note' })).toHaveValue('Too literal?');
    expect(screen.getByRole('button', { name: 'Remove my wording and note' })).toBeInTheDocument();
  });

  it('saves with PUT and the right body, then tells the page', async () => {
    const onchange = vi.fn();
    const fake = api();
    mount({ onchange });
    await open();
    await userEvent.type(nameBox(), '傻瓜');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Review' }), 'needs_review');
    await userEvent.type(screen.getByRole('textbox', { name: 'Review note' }), 'Check');
    await userEvent.click(save());
    expect(await screen.findByText('Saved. Your wording shows from now on.')).toBeInTheDocument();
    expect(fake.callsTo('PUT /api/annotations')[0]?.input).toMatchObject({
      body: {
        kind: 'card',
        pack_id: 'rws-1909',
        ref: 'major-00',
        locale: 'zh-CN',
        name: '傻瓜',
        note: null,
        review: 'needs_review',
        review_note: 'Check',
      },
    });
    expect(onchange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Remove my wording and note' })).toBeInTheDocument();
  });

  it('counts the characters left and announces the count politely once typing pauses', async () => {
    api();
    mount();
    await open();
    await userEvent.type(noteBox(), 'abc');
    expect(screen.getByText(/^3,?997 characters left$/)).toBeInTheDocument();
    const live = document.querySelector('[aria-live="polite"][aria-atomic="true"]');
    await waitFor(() => expect(live).toHaveTextContent(/^3,?997 characters left$/), {
      timeout: 2000,
    });
  });

  it('removes when everything is cleared on an existing one, and Undo brings it back', async () => {
    store = [view({ name: '愚者', note: 'n' })];
    const onchange = vi.fn();
    const fake = api();
    mount({ onchange });
    render(ToastHost);
    await open();
    await userEvent.clear(nameBox());
    await userEvent.clear(noteBox());
    await userEvent.click(save());
    await waitFor(() => expect(fake.callsTo('DELETE /api/annotations/:id')).toHaveLength(1));
    expect(fake.callsTo('PUT /api/annotations')).toHaveLength(0);
    expect(await screen.findByText('Removed. The pack’s own wording is back.')).toBeInTheDocument();
    expect(nameBox()).toHaveValue('');
    expect(
      screen.queryByRole('button', { name: 'Remove my wording and note' }),
    ).not.toBeInTheDocument();
    expect(save()).toHaveAttribute('disabled');
    expect(nameBox()).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(fake.callsTo('POST /api/annotations/:id/restore')).toHaveLength(1));
    await waitFor(() => expect(nameBox()).toHaveValue('愚者'));
    expect(noteBox()).toHaveValue('n');
    expect(onchange).toHaveBeenCalledTimes(2);
  });

  it('removes with its own button', async () => {
    store = [view({ name: '愚者' })];
    const fake = api();
    mount();
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Remove my wording and note' }));
    await waitFor(() => expect(fake.callsTo('DELETE /api/annotations/:id')).toHaveLength(1));
    expect(store[0]?.deleted_at).not.toBeNull();
  });

  it('shows an API error as an alert and keeps what was typed', async () => {
    api({
      'PUT /api/annotations': () => {
        throw new AppError('NOT_FOUND');
      },
    });
    mount();
    await open();
    await userEvent.type(nameBox(), '傻瓜');
    await userEvent.click(save());
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(nameBox()).toHaveValue('傻瓜');
  });

  it('shows a load error with a retry', async () => {
    let fail = true;
    api({
      'GET /api/annotations': () => {
        if (fail) throw new AppError('INTERNAL');
        return { items: [] };
      },
    });
    mount();
    await userEvent.click(toggle());
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('textbox', { name: 'Your wording' });
  });

  it('keeps one annotation per language: the select changes the target', async () => {
    store = [view({ name: '愚者' }), view({ locale: null, name: 'Everywhere' })];
    const fake = api();
    mount();
    await open();
    expect(nameBox()).toHaveValue('愚者');

    const language = screen.getByRole('combobox', { name: 'Language' });
    expect([...(language as HTMLSelectElement).options].map((o) => o.value)).toEqual([
      'zh-CN',
      'en',
      '',
    ]);
    await userEvent.selectOptions(language, '');
    expect(nameBox()).toHaveValue('Everywhere');
    expect(nameBox()).not.toHaveAttribute('lang');
    expect(screen.getByText('Your wording applies in every language.')).toBeInTheDocument();

    await userEvent.selectOptions(language, 'en');
    expect(nameBox()).toHaveValue('');
    expect(nameBox()).toHaveAttribute('lang', 'en');
    await userEvent.type(nameBox(), 'Fool');
    await userEvent.click(save());
    await waitFor(() => expect(fake.callsTo('PUT /api/annotations')).toHaveLength(1));
    expect(fake.callsTo('PUT /api/annotations')[0]?.input).toMatchObject({
      body: { locale: 'en', name: 'Fool' },
    });
  });

  it('names the item on a compact toggle and speaks Chinese', async () => {
    i18n.locale = 'zh-CN';
    api();
    mount({ compact: true, label: '愚者' });
    expect(screen.getByRole('button', { name: '修改用词或标记待复核：愚者' })).toBeInTheDocument();
  });
});
