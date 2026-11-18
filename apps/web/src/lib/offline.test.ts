import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeApi } from '../test/fake-api.js';
import { readingDetail, readingSummary } from '../test/fixtures.js';
import { clearOfflineData, enterAccount, warmOfflineCache } from './offline.js';
import { bindUser, lastUser, readJson, unbindUser, writeJson } from './storage.js';

const NOW = Date.parse('2026-10-31T09:48:00Z');

/** A service worker that answers CLEAR_CACHES on the port it was sent, after `ms`. */
function worker(ms = 0, seen: string[] = []) {
  return {
    postMessage: vi.fn((m: unknown, [port]: MessagePort[]) => {
      seen.push(String(m));
      setTimeout(() => port?.postMessage('cleared'), ms);
    }),
  };
}

beforeEach(() => {
  localStorage.clear();
  unbindUser();
  vi.stubGlobal('navigator', {
    ...navigator,
    onLine: true,
    serviceWorker: { controller: worker() },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('offline cache', () => {
  it('fetches the last 90 days of readings once, then waits six hours', async () => {
    const fake = installFakeApi({
      'GET /api/readings': ({ query }) => {
        expect(query.from).toBe('2026-08-02T17:48:00+08:00');
        return { items: [readingSummary()], next_cursor: null };
      },
      'GET /api/readings/:id': () => readingDetail(),
    });
    expect(await warmOfflineCache({ tz: 'Asia/Kuala_Lumpur', now: NOW })).toBe(1);
    expect(fake.callsTo('GET /api/readings/:id')).toHaveLength(1);
    expect(await warmOfflineCache({ tz: 'Asia/Kuala_Lumpur', now: NOW + 60_000 })).toBe(0);
    expect(fake.callsTo('GET /api/readings')).toHaveLength(1);
  });

  it('stamps the warm-up only when every reading was fetched, so a failure retries on the next load', async () => {
    let fail = true;
    const fake = installFakeApi({
      'GET /api/readings': () => ({ items: [readingSummary()], next_cursor: null }),
      'GET /api/readings/:id': () => (fail ? new Response(null, { status: 503 }) : readingDetail()),
    });
    expect(await warmOfflineCache({ tz: 'Asia/Kuala_Lumpur', now: NOW })).toBe(0);
    expect(localStorage.getItem('seshatlas:offline:warmed')).toBeNull();
    fail = false;
    expect(await warmOfflineCache({ tz: 'Asia/Kuala_Lumpur', now: NOW + 60_000 })).toBe(1);
    expect(localStorage.getItem('seshatlas:offline:warmed')).not.toBeNull();
    expect(fake.callsTo('GET /api/readings')).toHaveLength(2);
  });

  it('does nothing without a controlling service worker', async () => {
    vi.stubGlobal('navigator', { ...navigator, onLine: true, serviceWorker: undefined });
    const fake = installFakeApi({});
    expect(await warmOfflineCache({ tz: 'UTC', now: NOW })).toBe(0);
    expect(fake.calls).toHaveLength(0);
  });

  it('clears cached answers, images and session leftovers; drafts only on explicit logout', async () => {
    const del = vi.fn().mockResolvedValue(true);
    const controller = worker();
    vi.stubGlobal('caches', { delete: del });
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { controller } });
    writeJson('draft:new:reading', { question: 'private' });
    writeJson('recent:rws-1909', ['rws-1909/major-18']);
    writeJson('offline:warmed', NOW);
    writeJson('theme', 'dark');
    await clearOfflineData();
    expect(localStorage.getItem('seshatlas:draft:new:reading')).not.toBeNull();
    expect(localStorage.getItem('seshatlas:recent:rws-1909')).toBeNull();
    expect(localStorage.getItem('seshatlas:offline:warmed')).toBeNull();
    expect(localStorage.getItem('seshatlas:theme')).toBe('"dark"');
    await clearOfflineData({ drafts: true });
    expect(localStorage.getItem('seshatlas:draft:new:reading')).toBeNull();
    expect(del).toHaveBeenCalledWith('seshatlas-api-v1');
    expect(del).toHaveBeenCalledWith('seshatlas-images-v1');
    expect(controller.postMessage).toHaveBeenCalledWith('clear-session-caches', [
      expect.anything(),
    ]);
  });

  it('on an explicit logout forgets every personal key, not only drafts and recent cards (llm:recent, chart choices, sort)', async () => {
    bindUser('u1');
    for (const k of ['llm:recent', 'rectify:candidates:sort', 'draft:write:r1']) writeJson(k, 1);
    localStorage.setItem('seshatlas.charts.last', 'bazi'); // a raw key a chart wrote before an account was bound
    await clearOfflineData({ drafts: true });
    expect(Object.keys(localStorage).sort()).toEqual(['seshatlas:last-user']);
  });

  it('an expired session keeps the drafts of the same person and drops the rest of what it left', async () => {
    bindUser('u1');
    writeJson('draft:new:reading', { question: 'unsaved' });
    writeJson('recent:method', 'tarot');
    await clearOfflineData();
    expect(readJson('draft:new:reading')).toEqual({ question: 'unsaved' });
    expect(readJson('recent:method')).toBeUndefined();
  });
});

describe('entering an account on a shared browser (MU.3)', () => {
  it('waits for the worker and the caches to be emptied before it resolves, then records the account', async () => {
    const order: string[] = [];
    const controller = worker(30, order);
    const del = vi.fn(async (name: string) => {
      await new Promise((r) => setTimeout(r, 10));
      order.push(`delete ${name}`);
      return true;
    });
    vi.stubGlobal('caches', { delete: del });
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { controller } });
    bindUser('ada');
    writeJson('draft:new:reading', { question: "Ada's" });
    writeJson('offline:warmed', NOW);
    await enterAccount('bea');
    order.push('resolved');
    expect(order).toEqual([
      'clear-session-caches',
      'delete seshatlas-api-v1',
      'delete seshatlas-images-v1',
      'resolved',
    ]);
    expect(lastUser()).toBe('bea');
    expect(readJson('draft:new:reading')).toBeUndefined();
    expect(readJson('offline:warmed')).toBeUndefined();
    expect(Object.keys(localStorage).filter((k) => k.includes('ada'))).toEqual([]);
  });

  it('a second call while the first is clearing waits for the same clear', async () => {
    const controller = worker(30);
    vi.stubGlobal('caches', { delete: vi.fn().mockResolvedValue(true) });
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { controller } });
    bindUser('ada');
    let first = false;
    const a = enterAccount('bea').then(() => {
      first = true;
    });
    await enterAccount('bea');
    expect(first).toBe(true);
    await a;
    expect(controller.postMessage).toHaveBeenCalledTimes(1);
  });

  it('does not wait for a worker that never answers', async () => {
    vi.useFakeTimers();
    try {
      const controller = { postMessage: vi.fn() };
      vi.stubGlobal('caches', { delete: vi.fn().mockResolvedValue(true) });
      vi.stubGlobal('navigator', { ...navigator, serviceWorker: { controller } });
      bindUser('ada');
      const done = enterAccount('bea');
      await vi.advanceTimersByTimeAsync(2500);
      await done;
      expect(lastUser()).toBe('bea');
    } finally {
      vi.useRealTimers();
    }
  });

  it('the same person signing in again keeps drafts, recent cards and the caches (an expired session)', async () => {
    const controller = worker();
    const del = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('caches', { delete: del });
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { controller } });
    await enterAccount('ada');
    writeJson('draft:new:reading', { question: 'unsaved' });
    unbindUser(); // a reload: the page forgets who it was, the device remembers
    await enterAccount('ada');
    expect(readJson('draft:new:reading')).toEqual({ question: 'unsaved' });
    expect(controller.postMessage).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
  });

  it('a one-person device keeps its drafts through the upgrade: the first sign-in moves the old keys under the person', async () => {
    localStorage.setItem('seshatlas:draft:new:reading', '{"question":"from before"}');
    localStorage.setItem('seshatlas.charts.last', 'ziwei');
    const controller = worker();
    vi.stubGlobal('caches', { delete: vi.fn().mockResolvedValue(true) });
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { controller } });
    await enterAccount('ada');
    expect(readJson<{ question: string }>('draft:new:reading')?.question).toBe('from before');
    expect(controller.postMessage).not.toHaveBeenCalled();
    // ... and another person signing in later does not see them
    await enterAccount('bea');
    expect(readJson('draft:new:reading')).toBeUndefined();
    expect(Object.keys(localStorage).sort()).toEqual(['seshatlas:last-user']);
  });

  it('drops old keys instead of moving them when another account was already recorded on the device', async () => {
    writeJson('last-user', 'ada');
    localStorage.setItem('seshatlas:draft:new:reading', '{"question":"stale"}');
    vi.stubGlobal('caches', { delete: vi.fn().mockResolvedValue(true) });
    await enterAccount('bea');
    expect(readJson('draft:new:reading')).toBeUndefined();
    expect(Object.keys(localStorage).sort()).toEqual(['seshatlas:last-user']);
  });
});
