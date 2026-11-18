// A different person signing in on this browser (MU.3, ADR-0116 decision 13): what the previous person left is gone
// before the new session is shown and before its first request, and the same person keeps their drafts.
import type { SessionInfo } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeApi } from '../../test/fake-api.js';
import { bindUser, readJson, unbindUser, writeJson } from '../storage.js';
import { call, logIn, session } from './client.svelte.js';

const as = (id: string): SessionInfo => ({
  state: 'logged_in',
  csrf_token: 'csrf-test-token-0123456789',
  user: { id, name: id, ui_locale: 'en' },
});

let events: string[];
let stateAtClear: string[];
let worker: { postMessage: ReturnType<typeof vi.fn> };

beforeEach(() => {
  localStorage.clear();
  unbindUser();
  session.reset();
  events = [];
  stateAtClear = [];
  worker = {
    postMessage: vi.fn((_m: unknown, [port]: MessagePort[]) => {
      events.push('worker: clear');
      stateAtClear.push(session.state);
      setTimeout(() => port?.postMessage('cleared'), 20);
    }),
  };
  vi.stubGlobal('navigator', { ...navigator, serviceWorker: { controller: worker } });
  vi.stubGlobal('caches', {
    delete: vi.fn(async (name: string) => {
      await new Promise((r) => setTimeout(r, 5));
      events.push(`delete ${name}`);
      return true;
    }),
  });
  // Ada was here last, and left a draft behind.
  bindUser('ada');
  writeJson('draft:new:reading', { question: "Ada's" });
  unbindUser();
});
afterEach(() => {
  vi.unstubAllGlobals();
  session.reset();
  unbindUser();
});

describe('a different account signs in', () => {
  it('empties the drafts and both caches, and only then shows the session, so the first request is not served from the last person', async () => {
    const api = installFakeApi({
      'POST /api/login': () => {
        events.push('login');
        return as('bea');
      },
      'GET /api/readings': () => {
        events.push('first personal request');
        return { items: [], next_cursor: null };
      },
    });
    await logIn('a long passphrase', 'bea');
    expect(events).toEqual([
      'login',
      'worker: clear',
      'delete seshatlas-api-v1',
      'delete seshatlas-images-v1',
    ]);
    expect(stateAtClear).toEqual(['loading']); // the screens had not seen the new session yet
    expect(session.user?.id).toBe('bea');
    expect(readJson('draft:new:reading')).toBeUndefined();
    await call('GET /api/readings');
    expect(events.at(-1)).toBe('first personal request');
    expect(api.callsTo('GET /api/readings')).toHaveLength(1);
  });

  it('does the same when the page opens with the cookie of another person (GET /api/session)', async () => {
    installFakeApi({ 'GET /api/session': () => as('bea') });
    await session.refresh();
    expect(worker.postMessage).toHaveBeenCalledOnce();
    expect(session.user?.id).toBe('bea');
    expect(readJson('draft:new:reading')).toBeUndefined();
  });
});

describe('the same account signs in again (an expired session)', () => {
  it('keeps the drafts and asks the worker for nothing', async () => {
    installFakeApi({ 'GET /api/session': () => as('ada') });
    await session.refresh();
    expect(session.user?.id).toBe('ada');
    expect(readJson('draft:new:reading')).toEqual({ question: "Ada's" });
    expect(worker.postMessage).not.toHaveBeenCalled();
  });
});

describe('a session with no account id (an older server)', () => {
  it('changes nothing', async () => {
    installFakeApi({
      'GET /api/session': () => ({
        state: 'logged_in',
        csrf_token: 'csrf-test-token-0123456789',
        user: { name: 'Mei', ui_locale: 'en' },
      }),
    });
    await session.refresh();
    expect(session.user?.name).toBe('Mei');
    expect(worker.postMessage).not.toHaveBeenCalled();
  });
});
