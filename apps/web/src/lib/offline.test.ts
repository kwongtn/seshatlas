import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeApi } from '../test/fake-api.js';
import { readingDetail, readingSummary } from '../test/fixtures.js';
import { clearOfflineData, warmOfflineCache } from './offline.js';
import { writeJson } from './storage.js';

const NOW = Date.parse('2026-10-31T09:48:00Z');

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('navigator', { ...navigator, onLine: true, serviceWorker: { controller: {} } });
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
    const postMessage = vi.fn();
    vi.stubGlobal('caches', { delete: del });
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { controller: { postMessage } } });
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
    expect(postMessage).toHaveBeenCalledWith('clear-session-caches');
  });
});
