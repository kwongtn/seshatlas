import { AppError, CaseSettings, type CaseView } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type CaseClient, CaseStore } from './store.svelte.js';

const ID = 'c'.repeat(26);
const DEBOUNCE = 600;

/** A server copy with the answers given; `rev` makes two copies tell apart. */
function caseView(rev = 0, answers: CaseView['answers'] = {}): CaseView {
  return {
    id: ID,
    title: `Case ${rev}`,
    status: 'open',
    entity_id: null,
    answer_count: Object.keys(answers).length,
    summary: null,
    stale: [],
    created_at: '2026-11-12T10:00:00+08:00',
    updated_at: '2026-11-12T10:00:00+08:00',
    deleted_at: null,
    answers,
    settings: CaseSettings.parse({}),
    packs: { rectification: null },
    engine_version: '1.0.0',
    selection: null,
    notes: '',
    revision: 0,
    input_hash: null,
  };
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function fakeClient(initial = caseView()) {
  const client = {
    get: vi.fn<CaseClient['get']>(async () => initial),
    patch: vi.fn<CaseClient['patch']>(async () => initial),
    undo: vi.fn<CaseClient['undo']>(async () => initial),
    saveVersion: vi.fn<CaseClient['saveVersion']>(async () => {}),
  };
  return client;
}

async function opened(client = fakeClient()) {
  const store = new CaseStore(client, ID, { debounceMs: DEBOUNCE });
  await store.load();
  return { store, client };
}

const choice = (option: string) =>
  ({ state: 'answered', value: { kind: 'choice', option } }) as const;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('load', () => {
  it('holds the case, and the error when it cannot be read', async () => {
    const { store } = await opened();
    expect(store.loading).toBe(false);
    expect(store.case?.id).toBe(ID);
    expect(store.status).toBe('idle');

    const broken = fakeClient();
    broken.get.mockRejectedValue(new AppError('NOT_FOUND'));
    const other = new CaseStore(broken, ID);
    await other.load();
    expect(other.case).toBeNull();
    expect(other.loadError).toBeInstanceOf(AppError);
    expect(other.loading).toBe(false);
  });
});

describe('autosave', () => {
  it('waits for a pause, then sends the edits of that pause as one patch (last value per key)', async () => {
    const { store, client } = await opened();
    store.setAnswer('dark_or_light', choice('dark'));
    await vi.advanceTimersByTimeAsync(DEBOUNCE - 100);
    store.setAnswer('dark_or_light', choice('light'));
    store.setAnswer('weekday', { state: 'skipped' });
    await vi.advanceTimersByTimeAsync(DEBOUNCE - 100);
    expect(client.patch).not.toHaveBeenCalled(); // each edit restarted the pause
    expect(store.status).toBe('dirty');

    await vi.advanceTimersByTimeAsync(200);
    expect(client.patch).toHaveBeenCalledTimes(1);
    expect(client.patch).toHaveBeenCalledWith(ID, {
      answers: { dark_or_light: choice('light'), weekday: { state: 'skipped' } },
    });
    expect(store.status).toBe('saved');
    expect(store.unsaved).toBe(false);
  });

  it('shows an edit at once, before and while it is saved', async () => {
    const reply = deferred<CaseView>();
    const { store, client } = await opened();
    client.patch.mockReturnValue(reply.promise);
    store.setAnswer('weekday', choice('x'));
    expect(store.answerOf('weekday')).toEqual(choice('x'));
    await vi.advanceTimersByTimeAsync(DEBOUNCE);
    expect(store.status).toBe('saving');
    expect(store.answerOf('weekday')).toEqual(choice('x'));
    reply.resolve(caseView(1, { weekday: { ...choice('x'), answered_at: 'now', history: [] } }));
    await vi.advanceTimersByTimeAsync(0);
    expect(store.status).toBe('saved');
    expect(store.answerOf('weekday')).toEqual(choice('x'));
  });

  it('sends saves one at a time, in order; the last edit of a key wins', async () => {
    const first = deferred<CaseView>();
    const second = deferred<CaseView>();
    const { store, client } = await opened();
    client.patch.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    store.setAnswer('k', choice('1'));
    await vi.advanceTimersByTimeAsync(DEBOUNCE);
    expect(client.patch).toHaveBeenCalledTimes(1);

    store.setAnswer('k', choice('2'));
    store.setAnswer('k', choice('3'));
    await vi.advanceTimersByTimeAsync(DEBOUNCE * 3);
    expect(client.patch).toHaveBeenCalledTimes(1); // the first request is still out: nothing overtakes it
    expect(store.answerOf('k')).toEqual(choice('3'));

    first.resolve(caseView(1));
    await vi.advanceTimersByTimeAsync(0);
    expect(client.patch).toHaveBeenCalledTimes(2);
    expect(client.patch.mock.calls[0]?.[1]).toEqual({ answers: { k: choice('1') } });
    expect(client.patch.mock.calls[1]?.[1]).toEqual({ answers: { k: choice('3') } });
    // The older response does not wipe the newer edit from the screen.
    expect(store.answerOf('k')).toEqual(choice('3'));

    second.resolve(caseView(2, { k: { ...choice('3'), answered_at: 'now', history: [] } }));
    await vi.advanceTimersByTimeAsync(0);
    expect(store.status).toBe('saved');
    expect(store.case?.title).toBe('Case 2');
    expect(store.answerOf('k')).toEqual(choice('3'));
  });

  it('flush() sends now and resolves true when nothing is left', async () => {
    const { store, client } = await opened();
    store.setAnswer('k', choice('1'));
    expect(await store.flush()).toBe(true);
    expect(client.patch).toHaveBeenCalledTimes(1);
    expect(await store.flush()).toBe(true);
    expect(client.patch).toHaveBeenCalledTimes(1); // nothing new, nothing sent
    await vi.advanceTimersByTimeAsync(DEBOUNCE * 2);
    expect(client.patch).toHaveBeenCalledTimes(1); // the old timer is gone
  });

  it('does nothing before the case is loaded', async () => {
    const client = fakeClient();
    const store = new CaseStore(client, ID, { debounceMs: DEBOUNCE });
    store.setAnswer('k', choice('1'));
    await vi.advanceTimersByTimeAsync(DEBOUNCE);
    expect(client.patch).not.toHaveBeenCalled();
  });
});

describe('a failed save', () => {
  it('keeps the typed value, says so, and sends it again on flush()', async () => {
    const { store, client } = await opened();
    const down = new AppError('NETWORK_ERROR');
    client.patch.mockRejectedValueOnce(down);
    store.setAnswer('k', choice('typed'));
    await vi.advanceTimersByTimeAsync(DEBOUNCE);

    expect(store.status).toBe('failed');
    expect(store.error).toBe(down);
    expect(store.unsaved).toBe(true);
    expect(store.answerOf('k')).toEqual(choice('typed'));

    expect(await store.flush()).toBe(true);
    expect(client.patch).toHaveBeenCalledTimes(2);
    expect(client.patch.mock.calls[1]?.[1]).toEqual({ answers: { k: choice('typed') } });
    expect(store.status).toBe('saved');
  });

  it('does not retry by itself', async () => {
    const { store, client } = await opened();
    client.patch.mockRejectedValue(new AppError('NETWORK_ERROR'));
    store.setAnswer('k', choice('typed'));
    await vi.advanceTimersByTimeAsync(DEBOUNCE * 10);
    expect(client.patch).toHaveBeenCalledTimes(1);
    expect(store.status).toBe('failed');
  });

  it('merges a newer edit over the failed one, key by key', async () => {
    const { store, client } = await opened();
    const reply = deferred<CaseView>();
    client.patch.mockReturnValueOnce(reply.promise);
    store.setAnswer('a', choice('a1'));
    store.setAnswer('b', choice('b1'));
    await vi.advanceTimersByTimeAsync(DEBOUNCE);
    store.setAnswer('b', choice('b2')); // typed while the request is out
    reply.reject(new AppError('SERVICE_UNAVAILABLE'));
    await vi.advanceTimersByTimeAsync(0);

    expect(store.status).toBe('failed');
    expect(store.answerOf('a')).toEqual(choice('a1'));
    expect(store.answerOf('b')).toEqual(choice('b2'));
    await store.flush();
    expect(client.patch.mock.calls[1]?.[1]).toEqual({
      answers: { a: choice('a1'), b: choice('b2') },
    });
  });

  it('a new edit after a failure tries again after the pause', async () => {
    const { store, client } = await opened();
    client.patch.mockRejectedValueOnce(new AppError('NETWORK_ERROR'));
    store.setAnswer('k', choice('1'));
    await vi.advanceTimersByTimeAsync(DEBOUNCE);
    expect(store.status).toBe('failed');
    store.setAnswer('k', choice('2'));
    expect(store.status).toBe('dirty');
    await vi.advanceTimersByTimeAsync(DEBOUNCE);
    expect(store.status).toBe('saved');
    expect(client.patch.mock.calls[1]?.[1]).toEqual({ answers: { k: choice('2') } });
  });
});

describe('undo', () => {
  it('saves what waits first, then asks the server and takes its copy', async () => {
    const { store, client } = await opened();
    const order: string[] = [];
    client.patch.mockImplementation(async () => {
      order.push('patch');
      return caseView(1);
    });
    client.undo.mockImplementation(async () => {
      order.push('undo');
      return caseView(2);
    });
    store.setAnswer('events#1', choice('x'));
    expect(await store.undo('events#1')).toBe(true);
    expect(order).toEqual(['patch', 'undo']);
    expect(client.undo).toHaveBeenCalledWith(ID, 'events#1');
    expect(store.case?.title).toBe('Case 2');
    expect(store.status).toBe('saved');
  });

  it('does not undo behind a draft it cannot save', async () => {
    const { store, client } = await opened();
    client.patch.mockRejectedValue(new AppError('NETWORK_ERROR'));
    store.setAnswer('k', choice('1'));
    expect(await store.undo('k')).toBe(false);
    expect(client.undo).not.toHaveBeenCalled();
    expect(store.answerOf('k')).toEqual(choice('1'));
  });

  it('a failed undo is reported in the status and leaves the case as it was', async () => {
    const { store, client } = await opened();
    client.undo.mockRejectedValue(new AppError('NOT_FOUND'));
    expect(await store.undo('k')).toBe(false);
    expect(store.status).toBe('failed');
    expect(store.case?.title).toBe('Case 0');
    expect(await store.flush()).toBe(true); // Try again clears it; there is nothing to resend
    expect(store.status).toBe('idle');
  });
});

describe('ignore and settings', () => {
  it('ignoring and un-ignoring patches the whole settings group', async () => {
    const { store, client } = await opened();
    // A server that keeps the settings it is sent.
    client.patch.mockImplementation(async (_id, body) => ({
      ...caseView(1),
      settings: CaseSettings.parse(body.settings ?? {}),
    }));
    store.setIgnored('weekday', true);
    expect(store.isIgnored('weekday')).toBe(true);
    store.setIgnored('weekday', true); // already so: no second edit
    store.setIgnored('clock', true);
    await store.flush();
    expect(client.patch).toHaveBeenCalledTimes(1);
    const sent = client.patch.mock.calls[0]?.[1];
    expect(sent?.settings?.ignored_answers).toEqual(['weekday', 'clock']);
    expect(sent?.settings?.runner_order).toEqual(['browser-worker', 'server']); // the rest of the group travels along

    store.setIgnored('weekday', false);
    expect(store.isIgnored('weekday')).toBe(false);
    await store.flush();
    expect(client.patch.mock.calls[1]?.[1].settings?.ignored_answers).toEqual(['clock']);
  });

  it('patchSettings changes the named fields and shows them in the view at once', async () => {
    const { store, client } = await opened();
    store.patchSettings({ gender: 'female', max_charts: 10 });
    expect(store.view?.settings.gender).toBe('female');
    expect(store.settings?.max_charts).toBe(10);
    expect(store.case?.settings.gender).toBe('unknown'); // the server's copy is unchanged until it answers
    await store.flush();
    expect(client.patch.mock.calls[0]?.[1].settings?.gender).toBe('female');
  });

  it('title, notes and the chosen window go through the same save', async () => {
    const { store, client } = await opened();
    store.edit({ title: 'Renamed' });
    store.edit({
      selection: { start: 1, end: 2, variant: null, selected_at: '2026-11-12T10:00:00+08:00' },
    });
    expect(store.view?.title).toBe('Renamed');
    expect(store.view?.selection?.start).toBe(1);
    await store.flush();
    expect(client.patch).toHaveBeenCalledTimes(1);
    expect(client.patch.mock.calls[0]?.[1]).toMatchObject({
      title: 'Renamed',
      selection: { start: 1 },
    });
  });
});

describe('leave', () => {
  it('saves, then writes one leave revision when this visit saved something', async () => {
    const { store, client } = await opened();
    store.setAnswer('k', choice('1'));
    await store.leave();
    expect(client.patch).toHaveBeenCalledTimes(1);
    expect(client.saveVersion).toHaveBeenCalledWith(ID, 'leave');
    await store.leave();
    expect(client.saveVersion).toHaveBeenCalledTimes(1); // nothing new since
  });

  it('writes no revision for a visit that changed nothing', async () => {
    const { store, client } = await opened();
    await store.leave();
    expect(client.saveVersion).not.toHaveBeenCalled();
  });

  it('a revision that cannot be written does not throw', async () => {
    const { store, client } = await opened();
    client.saveVersion.mockRejectedValue(new AppError('NETWORK_ERROR'));
    store.setAnswer('k', choice('1'));
    await expect(store.leave()).resolves.toBeUndefined();
  });
});
