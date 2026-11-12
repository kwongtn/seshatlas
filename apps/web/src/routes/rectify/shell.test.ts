import { AppError, type CaseView } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n, loadArea } from '#lib/i18n/index.svelte.js';
import { type CaseClient, CaseStore } from '#lib/rectify/case/store.svelte.js';
import { caps, caseView, estimateOf, ID, PACK, resultOf } from '#lib/rectify/run/run.fixtures.js';
import { readJson } from '#lib/storage.js';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import RectifyCaseHarness from '../../test/RectifyCaseHarness.svelte';
import Layout from './[id]/+layout.svelte';
import Case from './[id]/+page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), beforeNavigate: vi.fn() }));
vi.mock('$app/paths', () => ({
  resolve: (route: string, params: Record<string, string> = {}) =>
    route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? ''),
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/'), params: {} } }));

const children = createRawSnippet(() => ({ render: () => '<h1>The step</h1>' }));

function at(screenName: string) {
  page.url = new URL(`http://localhost/rectify/${ID}/${screenName}`);
  page.params = { id: ID };
}

/** The server a small case needs: no worker in jsdom, so the search goes to the server runner. */
function api(over: { open?: () => CaseView } = {}) {
  return installFakeApi({
    'GET /api/rectify/cases/:id': () => (over.open ?? (() => caseView()))(),
    'GET /api/rectify/pack': () => ({ pack: PACK, installed: [{ ref: PACK.ref, active: true }] }),
    'GET /api/rectify/capabilities': () => caps(),
    'GET /api/rectify/cases/:id/estimate': () => estimateOf('auto'),
    'POST /api/rectify/cases/:id/derive': () => ({ mode: 'inline', result: resultOf() }),
    'PATCH /api/rectify/cases/:id': ({ body }) =>
      caseView({ settings: { ...caseView().settings, ...(body.settings ?? {}) } }),
    'POST /api/rectify/cases/:id/revisions': () =>
      new Response(null, { status: 201, headers: { 'content-type': 'application/json' } }),
  });
}

beforeAll(async () => {
  await loadArea('rectify');
});
beforeEach(() => {
  localStorage.clear();
  vi.mocked(goto).mockClear();
  at('questions');
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('the frame of a case', () => {
  it('shows the way back, the name, the five steps with the current one marked, and the note on limits', async () => {
    api();
    const { container } = render(Layout, { children });
    expect(screen.getByRole('link', { name: 'All cases' })).toHaveAttribute('href', '/rectify');
    const steps = screen.getByRole('navigation', { name: 'Steps of this case' });
    const links = within(steps).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      'Set-up',
      'Questions',
      'Life events',
      'Candidates',
      'Review',
    ]);
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      `/rectify/${ID}/setup`,
      `/rectify/${ID}/questions`,
      `/rectify/${ID}/events`,
      `/rectify/${ID}/candidates`,
      `/rectify/${ID}/review`,
    ]);
    expect(within(steps).getByRole('link', { name: 'Questions' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(steps).getByRole('link', { name: 'Set-up' })).not.toHaveAttribute('aria-current');
    expect(await screen.findByText('A case')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'The step' })).toBeVisible();
    expect(screen.getByRole('note')).toHaveTextContent('What this can and cannot do');
    expect(container.querySelector('[data-run-panel]')).not.toBeNull();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('remembers the step in this browser only, under a key that sign-out clears', async () => {
    api();
    at('candidates');
    render(Layout, { children });
    await waitFor(() => expect(readJson(`recent:rectify-screen:${ID}`)).toBe('candidates'));
  });

  it('estimates the saved case and runs a small search by itself, through the contract routes', async () => {
    const fake = api();
    render(Layout, { children });
    await waitFor(
      () => expect(fake.calls.map((c) => c.key)).toContain('POST /api/rectify/cases/:id/derive'),
      { timeout: 4000 },
    );
    const keys = fake.calls.map((c) => c.key);
    expect(keys.indexOf('GET /api/rectify/cases/:id')).toBeLessThan(
      keys.indexOf('GET /api/rectify/cases/:id/estimate'),
    );
    expect(keys).toContain('GET /api/rectify/pack');
    expect(keys).toContain('GET /api/rectify/capabilities');
    // the server writes its own summary: the browser sends none
    expect(keys).not.toContain('PUT /api/rectify/cases/:id/summary');
  });

  it('a case that cannot be opened shows why, without the steps', async () => {
    installFakeApi({
      'GET /api/rectify/cases/:id': () => {
        throw new AppError('NOT_FOUND');
      },
    });
    render(Layout, { children });
    expect(await screen.findByText('This case could not be opened.')).toBeVisible();
    expect(screen.queryByRole('navigation', { name: 'Steps of this case' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'The step' })).toBeNull();
  });

  it.each(['en', 'zh-CN'] as const)('has no accessibility violations (%s)', async (locale) => {
    api();
    i18n.locale = locale;
    const { container } = render(Layout, { children });
    await screen.findByRole('navigation');
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('the address of a case', () => {
  function opened(c: CaseView) {
    const client: CaseClient = {
      get: vi.fn(async () => c),
      patch: vi.fn(async () => c),
      undo: vi.fn(async () => c),
      saveVersion: vi.fn(async () => {}),
    };
    return new CaseStore(client, ID).load().then(() => new CaseStore(client, ID));
  }
  async function mount(c: CaseView) {
    const store = await opened(c);
    await store.load();
    return render(RectifyCaseHarness, { store, screen: Case });
  }

  it('goes to Set-up when the case has no answer, and to Questions when it has one', async () => {
    await mount(caseView());
    await waitFor(() =>
      expect(goto).toHaveBeenCalledWith(`/rectify/${ID}/setup`, { replaceState: true }),
    );
    vi.mocked(goto).mockClear();
    await mount(
      caseView({
        answer_count: 1,
        answers: {
          born: {
            state: 'answered',
            value: { kind: 'year_range', from_year: 1980, to_year: 1985 },
            answered_at: '2026-11-12T10:00:00+08:00',
            history: [],
          },
        },
      }),
    );
    await waitFor(() =>
      expect(goto).toHaveBeenCalledWith(`/rectify/${ID}/questions`, { replaceState: true }),
    );
  });

  it('prefers the step this browser had open last', async () => {
    localStorage.setItem(`seshatlas:recent:rectify-screen:${ID}`, '"review"');
    await mount(caseView());
    await waitFor(() =>
      expect(goto).toHaveBeenCalledWith(`/rectify/${ID}/review`, { replaceState: true }),
    );
  });

  it('works when storage is blocked', async () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await mount(caseView());
    await waitFor(() =>
      expect(goto).toHaveBeenCalledWith(`/rectify/${ID}/setup`, { replaceState: true }),
    );
    get.mockRestore();
  });

  it('does not move while the case is still loading', async () => {
    const client: CaseClient = {
      get: () => new Promise(() => {}),
      patch: vi.fn(),
      undo: vi.fn(),
      saveVersion: vi.fn(),
    };
    const store = new CaseStore(client, ID);
    void store.load();
    const { container } = render(RectifyCaseHarness, { store, screen: Case });
    expect(container.querySelector('[data-screen="case"]')).not.toBeNull();
    expect(goto).not.toHaveBeenCalled();
  });
});
