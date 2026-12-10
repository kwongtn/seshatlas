import { describe, expect, it, vi } from 'vitest';
import { CLEAR_CACHES, isCachedApi, onClearMessage } from './sw-shared.js';

describe('which API answers the service worker keeps', () => {
  it('keeps the ordinary GET /api JSON', () => {
    for (const p of ['/api/readings', '/api/entities/abc', '/api/settings', '/api/learn/charts'])
      expect(isCachedApi(p), p).toBe(true);
  });

  it('never keeps the feeds or a full-size attachment', () => {
    expect(isCachedApi('/api/feeds/daily.ics')).toBe(false);
    expect(isCachedApi('/api/attachments/abc')).toBe(false);
  });

  it('never keeps anything of Reverse engineer (MRE D-OFFLINE): cases hold life events and birth data', () => {
    for (const p of [
      '/api/rectify/cases',
      '/api/rectify/cases/abc',
      '/api/rectify/cases/abc/revisions/3',
      '/api/rectify/capabilities',
      '/api/rectify/pack',
      '/api/rectify/tz-segments',
    ])
      expect(isCachedApi(p), p).toBe(false);
  });

  it('never keeps what is made for a client (M9, security review G4): reports, retention, audit, subject zip, consent texts', () => {
    for (const p of [
      '/api/reports/abc',
      '/api/readings/abc/reports',
      '/api/clients/retention',
      '/api/entities/abc/audit',
      '/api/entities/abc/subject-export',
      '/api/entities/abc/transfer/related',
      '/api/consent-texts',
    ])
      expect(isCachedApi(p), p).toBe(false);
  });

  it('keeps the neighbours of those paths: the person and the reading pages follow the diary rule', () => {
    for (const p of [
      '/api/entities/abc',
      '/api/entities/abc/export',
      '/api/entities/abc/consent',
      '/api/readings/abc',
      '/api/readings/abc/exports',
      '/api/readings/abc/interpretations',
    ])
      expect(isCachedApi(p), p).toBe(true);
  });

  it('never keeps instance or account data (MU): instance settings, the storage block, backups, people and invitations, the own export and account routes', () => {
    for (const p of [
      '/api/instance-settings',
      '/api/settings/storage',
      '/api/instance',
      '/api/backups',
      '/api/people',
      '/api/people/abc',
      '/api/people/invites',
      '/api/people/invites/abc',
      '/api/me',
      '/api/me/export',
      '/api/me/mcp',
      '/api/mcp/status',
    ])
      expect(isCachedApi(p), p).toBe(false);
  });

  it('keeps the neighbours of those paths by name: /api/methods and /api/mcp/* (but the status) are not /api/me', () => {
    for (const p of [
      '/api/methods',
      '/api/methods/abc/data',
      '/api/mcp/clients',
      '/api/peoples',
      '/api/settings/charts', // a neighbour of /api/settings/storage
    ])
      expect(isCachedApi(p), p).toBe(true);
  });

  it("never keeps a person's own glyph sets: the list and every picture", () => {
    for (const p of [
      '/api/glyph-sets',
      '/api/glyph-sets/mine',
      '/api/glyph-sets/mine/tzolkin-imix',
      '/api/glyph-sets/mayankin/tzolkin-ajaw',
    ])
      expect(isCachedApi(p), p).toBe(false);
  });

  it('keeps the neighbours of the glyph-set paths by name', () => {
    for (const p of ['/api/glyph-sets-old', '/api/glyphs', '/api/methods/glyph-sets'])
      expect(isCachedApi(p), p).toBe(true);
  });

  it('never keeps the Western timing view (MM.4a): what is computed on request is not kept offline', () => {
    expect(isCachedApi('/api/entities/abc/charts/timing')).toBe(false);
  });

  it('keeps the neighbours of the timing path by name: the entity charts and their copy route are the old rule', () => {
    for (const p of [
      '/api/entities/abc/charts',
      '/api/entities/abc/charts/copy',
      '/api/entities/abc/charts/timing-old',
    ])
      expect(isCachedApi(p), p).toBe(true);
  });

  it('does not touch a path outside /api/', () => {
    expect(isCachedApi('/rectify')).toBe(false);
  });
});

describe('the worker answers CLEAR_CACHES only when the caches are gone (MU.3)', () => {
  const event = (data: unknown) => {
    const port = { postMessage: vi.fn() };
    const waited: Promise<unknown>[] = [];
    return {
      data,
      ports: [port],
      port,
      waited,
      waitUntil: (p: Promise<unknown>) => waited.push(p),
    };
  };

  it('forgets, then answers on the port the page sent, and holds the worker alive meanwhile', async () => {
    const e = event(CLEAR_CACHES);
    let release: () => void = () => {};
    const forget = vi.fn(() => new Promise<void>((r) => (release = r)));
    onClearMessage(e, forget);
    expect(forget).toHaveBeenCalledOnce();
    expect(e.waited).toHaveLength(1);
    await Promise.resolve();
    expect(e.port.postMessage).not.toHaveBeenCalled();
    release();
    await e.waited[0];
    expect(e.port.postMessage).toHaveBeenCalledWith('cleared');
  });

  it('answers even when forgetting failed, so a sign-in is never stuck', async () => {
    const e = event(CLEAR_CACHES);
    onClearMessage(e, () => Promise.reject(new Error('no cache storage')));
    await e.waited[0]?.catch(() => {});
    expect(e.port.postMessage).toHaveBeenCalledWith('cleared');
  });

  it('ignores any other message', () => {
    const e = event('hello');
    const forget = vi.fn(async () => {});
    onClearMessage(e, forget);
    expect(forget).not.toHaveBeenCalled();
    expect(e.waited).toHaveLength(0);
  });
});
