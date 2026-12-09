// What a request gets while the database is busy or cannot be reached (ADR-0148): one 503 in one wire form with
// Retry-After, the same answer from /readyz, a bug in the caller still a 500, and the server answering again the moment
// the database does. The database is made to fail by rejecting the facade's methods, so the same cases run on both backends.
import { PROBLEM_CONTENT_TYPE, Problem } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DbError, type DbErrorKind } from '../db/exec.js';
import { createLogger } from '../log.js';
import { type TestServer, testServer } from '../test/harness.js';

const MARK = 'M4RK-ec2a-never-in-a-body';
// a DbError's message is fixed text by construction; a marker travels in the message of an error nobody classified
const failure = (kind: DbErrorKind, code: string) =>
  new DbError({ kind, code, backend: 'pg', message: 'the database failed' });

const lines: Record<string, unknown>[] = [];
let s: TestServer;
beforeEach(async () => {
  lines.length = 0;
  const log = createLogger('info', {
    write: (m: string) => void lines.push(JSON.parse(m) as Record<string, unknown>),
  });
  s = await testServer({}, { log });
  await s.client.setup();
});
afterEach(() => s.close());

/** Every way the facade runs a statement fails with `error` until the returned function is called. */
function failing(error: unknown): () => void {
  const db = s.ctx.db as unknown as Record<string, (...args: unknown[]) => unknown>;
  const spies = ['row', 'rows', 'exec', 'rawRow', 'rawRows', 'rawExec', 'tx'].map((method) =>
    vi.spyOn(db, method).mockRejectedValue(error),
  );
  return () => {
    for (const spy of spies) spy.mockRestore();
  };
}

async function problem(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
  const text = await res.text();
  expect(text).not.toContain(MARK); // what an error said never reaches a body
  const body = Problem.parse(JSON.parse(text));
  expect(body.code).toBe(code);
  return body;
}

describe('a request while the database cannot be reached', () => {
  it('is a 503 SERVICE_UNAVAILABLE with a STORAGE_UNAVAILABLE finding and Retry-After', async () => {
    const restore = failing(failure('unavailable', 'ECONNREFUSED'));
    const res = await s.client.get('/api/settings');
    restore();
    const body = await problem(res, 503, 'SERVICE_UNAVAILABLE');
    expect(body.errors).toEqual([expect.objectContaining({ code: 'STORAGE_UNAVAILABLE' })]);
    expect(res.headers.get('retry-after')).toBe('5');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('is the same 503 for contention, asking for a retry sooner', async () => {
    const restore = failing(failure('busy', 'SQLITE_BUSY'));
    const res = await s.client.get('/api/settings');
    restore();
    const body = await problem(res, 503, 'SERVICE_UNAVAILABLE');
    expect(body.errors?.[0]?.code).toBe('STORAGE_UNAVAILABLE');
    expect(res.headers.get('retry-after')).toBe('1');
  });

  it('is answered on a write too, and the server serves again as soon as the database does', async () => {
    const restore = failing(failure('unavailable', '57P01'));
    await problem(await s.client.put('/api/settings', { name: 'Ada' }), 503, 'SERVICE_UNAVAILABLE');
    restore();
    expect((await s.client.get('/api/settings')).status).toBe(200);
  });

  it('keeps the error in the log, once per five seconds of outage, without a body', async () => {
    const restore = failing(failure('unavailable', 'ECONNREFUSED'));
    for (let n = 0; n < 4; n++) await s.client.get('/api/settings');
    const warned = () => lines.filter((l) => /cannot be reached/.test(String(l.msg)));
    expect(warned()).toHaveLength(1);
    expect(warned()[0]).toMatchObject({ err: { kind: 'unavailable', code: 'ECONNREFUSED' } });
    s.advance(6000);
    await s.client.get('/api/settings');
    restore();
    expect(warned()).toHaveLength(2);
  });
});

describe('a bug is not an outage', () => {
  it.each([
    ['a misuse of the facade', failure('misuse', 'DB_CLOSED')],
    ['a constraint no handler caught', failure('unique', '23505')],
    ['an error nobody classified', new Error(`broken ${MARK}`)],
  ])('is a 500 INTERNAL for %s, with no Retry-After', async (_name, error) => {
    const restore = failing(error);
    const res = await s.client.get('/api/settings');
    restore();
    await problem(res, 500, 'INTERNAL');
    expect(res.headers.get('retry-after')).toBeNull();
  });
});

describe('/readyz', () => {
  it('answers 200 when the database does', async () => {
    const res = await s.app.request('/readyz');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ready' });
  });

  it('answers 503 with the same problem and Retry-After when the ping fails', async () => {
    const ping = vi
      .spyOn(s.ctx.db, 'ping')
      .mockRejectedValue(failure('unavailable', 'ECONNREFUSED'));
    const res = await s.app.request('/readyz');
    ping.mockRestore();
    const body = await problem(res, 503, 'SERVICE_UNAVAILABLE');
    expect(body.errors?.[0]?.code).toBe('STORAGE_UNAVAILABLE');
    expect(res.headers.get('retry-after')).toBe('5');
    expect((await s.app.request('/readyz')).status).toBe(200); // and recovers
  });

  it('keeps its short answer for a server that is not ready for another reason', async () => {
    const ping = vi.spyOn(s.ctx.db, 'ping').mockRejectedValue(new Error(`broken ${MARK}`));
    const res = await s.app.request('/readyz');
    ping.mockRestore();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: 'not_ready' });
    expect(res.headers.get('retry-after')).toBeNull();
  });
});
