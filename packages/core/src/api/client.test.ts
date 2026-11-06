import { describe, expect, it } from 'vitest';
import { AppError, PROBLEM_CONTENT_TYPE } from '../errors.js';
import { createApiClient } from './client.js';
import { CSRF_HEADER } from './spec.js';

const ID = '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e';

interface Sent {
  url: string;
  init: RequestInit;
}

function fakeFetch(respond: (sent: Sent) => Response | Promise<Response>) {
  const sent: Sent[] = [];
  const fetch = async (url: string, init: RequestInit) => {
    sent.push({ url, init });
    return respond({ url, init });
  };
  return { sent, fetch };
}
const jsonResponse = (body: unknown, status = 200, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': type } });
const header = (s: Sent | undefined, name: string) => new Headers(s?.init.headers).get(name);

async function rejection(p: Promise<unknown>): Promise<AppError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof AppError) return e;
    throw e;
  }
  throw new Error('expected a rejection');
}

describe('createApiClient', () => {
  it('parses a successful response with the route schema', async () => {
    const f = fakeFetch(() =>
      jsonResponse([{ name: 'work', color: null, description: null, count: 3, extra: 'x' }]),
    );
    const api = createApiClient({ baseUrl: 'http://localhost:8787', fetch: f.fetch });
    const tags = await api.call('GET /api/tags');
    expect(tags).toEqual([{ name: 'work', color: null, description: null, count: 3 }]); // unknown keys stripped
    expect(f.sent[0]?.url).toBe('http://localhost:8787/api/tags');
    expect(f.sent[0]?.init.method).toBe('GET');
    expect(header(f.sent[0], CSRF_HEADER)).toBeNull();
  });

  it('sends JSON bodies with the CSRF token, and encodes path and query', async () => {
    const f = fakeFetch(() => jsonResponse({ state: 'logged_out', csrf_token: 'next' }));
    const api = createApiClient({ fetch: f.fetch, getCsrfToken: async () => 'tok-123' });
    const session = await api.call('POST /api/login', {
      body: { passphrase: 'correct horse battery' },
    });
    expect(session.state).toBe('logged_out');
    expect(header(f.sent[0], CSRF_HEADER)).toBe('tok-123');
    expect(header(f.sent[0], 'content-type')).toBe('application/json');
    expect(f.sent[0]?.init.body).toBe('{"passphrase":"correct horse battery"}');

    const g = fakeFetch(() => new Response('', { status: 404 }));
    const api2 = createApiClient({ fetch: g.fetch });
    await rejection(
      api2.call('GET /api/readings', { query: { tags: ['a', 'b'], has_photo: true, limit: 5 } }),
    );
    await rejection(
      api2.call('GET /api/decks/:ref', { params: { ref: 'kwongtn/rws-personal@0.3.0' } }),
    );
    expect(g.sent.map((s) => s.url)).toEqual([
      '/api/readings?tags=a&tags=b&has_photo=true&limit=5',
      '/api/decks/kwongtn%2Frws-personal%400.3.0',
    ]);
  });

  it('throws AppError from a problem+json body', async () => {
    const problem = {
      type: 'https://seshatlas.local/problems/revision-conflict',
      title: 'The reading changed since you loaded it.',
      status: 409,
      code: 'REVISION_CONFLICT',
      detail: 'Reading is at revision 3',
      errors: [{ code: 'STALE', detail: 'expected 2', pointer: '/body/expected_revision' }],
    };
    const f = fakeFetch(() => jsonResponse(problem, 409, PROBLEM_CONTENT_TYPE));
    const api = createApiClient({ fetch: f.fetch, getCsrfToken: () => 't' });
    const e = await rejection(
      api.call('PATCH /api/readings/:id', {
        params: { id: ID },
        body: { expected_revision: 2, tags: ['x'] },
      }),
    );
    expect([e.code, e.status, e.detail]).toEqual([
      'REVISION_CONFLICT',
      409,
      'Reading is at revision 3',
    ]);
    expect(e.errors).toEqual(problem.errors);
  });

  it('throws RESPONSE_INVALID when the server breaks the contract', async () => {
    const wrongShape = createApiClient({
      fetch: fakeFetch(() => jsonResponse({ state: 'confused' })).fetch,
    });
    const e = await rejection(wrongShape.call('GET /api/session'));
    expect(e.code).toBe('RESPONSE_INVALID');
    expect(e.errors[0]?.pointer).toBe('/response/state');

    const html = createApiClient({
      fetch: fakeFetch(
        () =>
          new Response('<h1>Bad gateway</h1>', {
            status: 502,
            headers: { 'content-type': 'text/html' },
          }),
      ).fetch,
    });
    expect((await rejection(html.call('GET /api/session'))).code).toBe('RESPONSE_INVALID');

    const notJson = createApiClient({
      fetch: fakeFetch(() => new Response('ok', { status: 200 })).fetch,
    });
    expect((await rejection(notJson.call('GET /api/session'))).code).toBe('RESPONSE_INVALID');
  });

  it('reports network failures as NETWORK_ERROR but lets aborts through', async () => {
    const down = createApiClient({ fetch: () => Promise.reject(new TypeError('fetch failed')) });
    expect((await rejection(down.call('GET /api/session'))).code).toBe('NETWORK_ERROR');

    const controller = new AbortController();
    const aborting = createApiClient({
      fetch: () => {
        controller.abort();
        return Promise.reject(new DOMException('aborted', 'AbortError'));
      },
    });
    await expect(
      aborting.call('GET /api/session', { signal: controller.signal }),
    ).rejects.toBeInstanceOf(DOMException);
  });

  it('sends multipart bodies as FormData and leaves the boundary to fetch', async () => {
    const f = fakeFetch(() => new Response('', { status: 500 }));
    const api = createApiClient({ fetch: f.fetch, getCsrfToken: () => 't' });
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'spread.jpg', {
      type: 'image/jpeg',
    });
    await rejection(
      api.call('POST /api/readings/:id/attachments', {
        params: { id: ID },
        body: { file, caption: 'Horseshoe', keep_metadata: true },
      }),
    );
    const body = f.sent[0]?.init.body;
    expect(body).toBeInstanceOf(FormData);
    if (!(body instanceof FormData)) return;
    expect((body.get('file') as File).name).toBe('spread.jpg');
    expect(body.get('caption')).toBe('Horseshoe');
    expect(body.get('keep_metadata')).toBe('true');
    expect(header(f.sent[0], 'content-type')).toBeNull();
    expect(header(f.sent[0], CSRF_HEADER)).toBe('t');
  });

  it('builds URLs for binary and text routes', () => {
    const api = createApiClient();
    expect(api.url('GET /api/attachments/:id/thumb', { params: { id: ID } })).toBe(
      `/api/attachments/${ID}/thumb`,
    );
    expect(
      api.url('GET /api/decks/:ref/cards/:card_key/image', {
        params: { ref: 'rws-1909@1.0.0', card_key: 'major-00' },
        query: { size: 'thumb' },
      }),
    ).toBe('/api/decks/rws-1909%401.0.0/cards/major-00/image?size=thumb');
    expect(api.url('GET /api/feeds/checkins.ics', { query: { token: 'a'.repeat(32) } })).toBe(
      `/api/feeds/checkins.ics?token=${'a'.repeat(32)}`,
    );
  });

  it('infers arguments from the route table (compile-time)', () => {
    const api = createApiClient({ fetch: async () => jsonResponse({}) });
    const unused = () => {
      // @ts-expect-error params are required for a route with :id
      void api.call('GET /api/readings/:id');
      // @ts-expect-error binary routes are fetched by URL, not call()
      void api.call('GET /api/attachments/:id', { params: { id: ID } });
      // @ts-expect-error the body must match CreateReading
      void api.call('POST /api/readings', { body: { kind: 'reading' } });
      // @ts-expect-error routes without a body take none
      void api.call('POST /api/logout', { body: {} });
      void api.call('POST /api/readings/:id/bundle-preview', { params: { id: ID } }); // all-optional body
    };
    expect(typeof unused).toBe('function');
  });
});
