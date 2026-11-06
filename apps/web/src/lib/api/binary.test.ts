// The raw fetch for the picture export (ADR-0071): the same CSRF header, stale-token retry and problem handling as `call()`, a file
// name only when it is plain, and aborts left alone.
import { AppError } from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loggedIn } from '../../test/fixtures.js';
import { isBusy, postChartFile } from './binary.js';
import { session } from './client.svelte.js';

const BODY = { chart: 'western', format: 'svg', theme: 'light', header: 'minimal' } as const;
const svg = (name: string | null, type = 'image/svg+xml; charset=utf-8') =>
  new Response('<svg xmlns="http://www.w3.org/2000/svg"/>', {
    headers: {
      'content-type': type,
      ...(name === null ? {} : { 'content-disposition': `attachment; filename="${name}"` }),
    },
  });
const problem = (
  code: ConstructorParameters<typeof AppError>[0],
  headers: Record<string, string> = {},
  finding?: string,
) =>
  new Response(
    JSON.stringify(
      new AppError(code, finding ? { errors: [{ code: finding, detail: 'd' }] } : {}).toProblem(),
    ),
    {
      status: new AppError(code).status,
      headers: { 'content-type': 'application/problem+json', ...headers },
    },
  );

beforeEach(() => session.set(loggedIn));
afterEach(() => {
  vi.unstubAllGlobals();
  session.reset();
});

describe('postChartFile', () => {
  it('posts the JSON body with the CSRF token and answers the blob and the plain file name', async () => {
    const fetch = vi.fn(async () => svg('seshatlas-western-wheel-2026-11-05-a1b2c3.svg'));
    vi.stubGlobal('fetch', fetch);
    const file = await postChartFile('e1', BODY);
    expect(file.filename).toBe('seshatlas-western-wheel-2026-11-05-a1b2c3.svg');
    expect(await file.blob.text()).toContain('<svg');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/entities/e1/charts/export');
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('x-csrf-token')).toBe(loggedIn.csrf_token);
    expect(JSON.parse(init.body as string)).toEqual(BODY);
  });

  it('takes no file name that is not plain (a path, a space, a leading dot)', async () => {
    for (const bad of ['../x.svg', 'a b.svg', '.hidden', '']) {
      vi.stubGlobal('fetch', async () => svg(bad));
      expect((await postChartFile('e1', BODY)).filename, bad).toBeNull();
    }
  });

  it('turns a problem+json answer into the AppError call() would throw, and keeps Retry-After', async () => {
    vi.stubGlobal('fetch', async () =>
      problem('RATE_LIMITED', { 'retry-after': '2' }, 'EXPORT_BUSY'),
    );
    const e = await postChartFile('e1', BODY).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(AppError);
    expect((e as AppError).code).toBe('RATE_LIMITED');
    expect(isBusy(e)).toBe(true);
    expect((e as { retryAfterS?: number }).retryAfterS).toBe(2);
  });

  it('takes a PNG when a PNG was asked for, and only then (an SVG for a PNG is not saved under the wrong name)', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const fetch = vi.fn(
      async () =>
        new Response(png, {
          headers: {
            'content-type': 'image/png',
            'content-disposition':
              'attachment; filename="seshatlas-western-wheel-2026-11-05-a1b2c3.png"',
          },
        }),
    );
    vi.stubGlobal('fetch', fetch);
    const asked = { ...BODY, format: 'png', png_size: 1200, background: 'transparent' } as const;
    const file = await postChartFile('e1', asked);
    expect(file.filename).toBe('seshatlas-western-wheel-2026-11-05-a1b2c3.png');
    expect(file.blob.type).toBe('image/png');
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).get('accept')).toContain('image/png');
    expect(JSON.parse(init.body as string)).toEqual(asked);
    // The other way round: a PNG where an SVG was asked for.
    await expect(postChartFile('e1', BODY)).rejects.toMatchObject({ code: 'RESPONSE_INVALID' });
    vi.stubGlobal('fetch', async () => svg('x.svg'));
    await expect(postChartFile('e1', asked)).rejects.toMatchObject({ code: 'RESPONSE_INVALID' });
  });

  it('an answer that is neither a file nor a problem is RESPONSE_INVALID', async () => {
    vi.stubGlobal('fetch', async () => new Response('oops', { status: 502 }));
    await expect(postChartFile('e1', BODY)).rejects.toMatchObject({ code: 'RESPONSE_INVALID' });
    vi.stubGlobal('fetch', async () => svg('x.svg', 'text/html'));
    await expect(postChartFile('e1', BODY)).rejects.toMatchObject({ code: 'RESPONSE_INVALID' });
  });

  it('a stale CSRF token is refreshed and the request sent once more', async () => {
    let calls = 0;
    const fetch = vi.fn(async (url: string) => {
      if (url === '/api/session')
        return new Response(
          JSON.stringify({ ...loggedIn, csrf_token: 'fresh-token-0123456789abcdef' }),
          { headers: { 'content-type': 'application/json' } },
        );
      calls += 1;
      return calls === 1 ? problem('CSRF_FAILED') : svg('x.svg');
    });
    vi.stubGlobal('fetch', fetch);
    expect((await postChartFile('e1', BODY)).filename).toBe('x.svg');
    expect(calls).toBe(2);
  });

  it('a network failure is NETWORK_ERROR; an abort is left as it is', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('down');
    });
    await expect(postChartFile('e1', BODY)).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    const ctl = new AbortController();
    vi.stubGlobal('fetch', async () => {
      ctl.abort();
      throw new DOMException('aborted', 'AbortError');
    });
    await expect(postChartFile('e1', BODY, ctl.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});
