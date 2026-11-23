import { describe, expect, it } from 'vitest';
import { AppError } from '../errors.js';
import {
  allowedMethods,
  buildPath,
  decodeQuery,
  encodeQuery,
  matchPath,
  matchRoute,
  parseRequest,
  routeEntries,
} from './path.js';
import { ReadingListQuery } from './views/readings.js';

const ID = '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e';
const pathNames = (path: string) =>
  path
    .split('/')
    .filter((s) => s.startsWith(':'))
    .map((s) => s.slice(1));

const FILE_FROM_BODY = new Set([
  'POST /api/entities/:id/charts/export',
  'POST /api/entities/:id/transfer/export', // ET.1 (ADR-0117): the transfer zip is made from the person's choices
]);

describe('route table', () => {
  it('keys parse and params schemas name exactly the path parameters', () => {
    for (const { key, path, spec } of routeEntries) {
      expect(path, key).toMatch(/^\/api\//);
      expect(Object.keys(spec.params?.shape ?? {}).sort(), key).toEqual(pathNames(path).sort());
    }
  });

  it('protects every state-changing route with CSRF and a session', () => {
    for (const { key, method, spec } of routeEntries) {
      expect(spec.csrf, key).toBe(method !== 'GET');
      if (spec.auth === 'public')
        expect(key).toMatch(
          /^(GET \/api\/(session|about)|POST \/api\/(setup|login|invites\/accept|reset\/accept))$/,
        );
      if (spec.auth === 'feed_token') expect(key).toBe('GET /api/feeds/checkins.ics');
      // Binary and text routes are fetched by URL, so GET; one POST makes a file from a body (ADR-0071).
      if (spec.responseType && spec.responseType !== 'json' && !FILE_FROM_BODY.has(key))
        expect(method, key).toBe('GET');
      if (spec.bodyType === 'multipart') expect(spec.body, key).toBeDefined();
      if (spec.status === 201) expect(method, key).toBe('POST');
      if (method === 'GET') expect(spec.body, key).toBeUndefined();
    }
  });

  it('has no two routes that match the same request', () => {
    for (const a of routeEntries)
      for (const b of routeEntries) {
        if (a === b || a.method !== b.method) continue;
        const sa = a.path.split('/');
        const sb = b.path.split('/');
        if (sa.length !== sb.length) continue;
        const distinct = sa.some(
          (s, i) => !s.startsWith(':') && !sb[i]?.startsWith(':') && s !== sb[i],
        );
        expect(distinct, `${a.key} vs ${b.key}`).toBe(true);
      }
  });

  it('has no draw route and keeps the protocol endpoints out of the contract (M4)', () => {
    // `/mcp`, `/oauth/*` and `/.well-known/*` are protocol endpoints served outside `/api` (ADR-0021).
    for (const { path } of routeEntries) {
      expect(path).toMatch(/^\/api(\/|$)/);
      expect(path).not.toMatch(/draw|shuffle|random|pick/i);
    }
    expect(routeEntries.map((r) => r.key)).toContain('GET /api/stats');
  });
});

describe('paths', () => {
  it('sends a namespaced pack ref as one encoded segment and decodes it back', () => {
    const path = buildPath('/api/decks/:ref', { ref: 'kwongtn/rws-personal@0.3.0' });
    expect(path).toBe('/api/decks/kwongtn%2Frws-personal%400.3.0');
    expect(new URL(path, 'https://seshatlas.example').pathname).toBe(path); // URL parsing keeps %2F
    const m = matchRoute('GET', path);
    expect(m?.key).toBe('GET /api/decks/:ref');
    expect(m?.params).toEqual({ ref: 'kwongtn/rws-personal@0.3.0' });
  });

  it('matches multi-parameter and canonical-key paths', () => {
    const meaning = buildPath('/api/decks/:ref/meanings/:card_key', {
      ref: 'rws-1909@1.0.0',
      card_key: 'cups-03',
    });
    expect(matchRoute('GET', meaning)?.params).toEqual({
      ref: 'rws-1909@1.0.0',
      card_key: 'cups-03',
    });
    const card = buildPath('/api/cards/:card', { card: 'tarot:major:00' });
    expect(card).toBe('/api/cards/tarot%3Amajor%3A00');
    expect(matchRoute('GET', card)?.params).toEqual({ card: 'tarot:major:00' });
    expect(
      matchRoute('GET', buildPath('/api/cards/:card', { card: 'kwongtn/scans/cups-03' }))?.params,
    ).toEqual({
      card: 'kwongtn/scans/cups-03',
    });
  });

  it('tells 404 from 405 and rejects malformed input', () => {
    expect(matchRoute('GET', '/api/readings/')).toBeUndefined();
    expect(matchRoute('GET', '/api/nothing')).toBeUndefined();
    expect(matchRoute('PUT', `/api/readings/${ID}`)).toBeUndefined();
    expect(allowedMethods(`/api/readings/${ID}`).sort()).toEqual(['DELETE', 'GET', 'PATCH']);
    expect(() => matchPath('/api/readings/:id', '/api/readings/%E0%A4%A')).toThrow(AppError);
    expect(() => buildPath('/api/readings/:id', {})).toThrow(TypeError);
  });
});

describe('query strings', () => {
  it('encodes lists as repeated keys and drops empty values', () => {
    expect(
      encodeQuery({ tags: ['a b', 'c'], has_photo: true, limit: 10, q: undefined, x: null }),
    ).toBe('?tags=a+b&tags=c&has_photo=true&limit=10');
    expect(encodeQuery({})).toBe('');
  });

  it('round-trips a reading filter through the URL', () => {
    const input = {
      q: '工作',
      tags: ['timing', 'project-lighthouse'],
      canonical: ['tarot:major:18'],
      has_photo: false,
      limit: 50,
      from: '2026-10-01T00:00:00+08:00',
    };
    const sp = new URLSearchParams(encodeQuery(input).slice(1));
    expect(ReadingListQuery.parse(decodeQuery(sp))).toEqual(ReadingListQuery.parse(input));
    expect(ReadingListQuery.parse(decodeQuery(new URLSearchParams('tags=one'))).tags).toEqual([
      'one',
    ]);
  });

  it('decodes into a null-prototype object', () => {
    const q = decodeQuery(new URLSearchParams('__proto__=x&__proto__=y'));
    expect(Object.getPrototypeOf(q)).toBeNull();
    expect(Object.entries(q)).toEqual([['__proto__', ['x', 'y']]]);
    expect(ReadingListQuery.safeParse(q).success).toBe(false); // strict: unknown key
  });
});

describe('parseRequest', () => {
  it('returns validated, defaulted parts', () => {
    const input = parseRequest('GET /api/readings', {
      params: {},
      query: new URLSearchParams('tags=Work'),
    });
    expect(input.query.tags).toEqual(['work']);
    expect(input.query.limit).toBe(30);
    expect(input.params).toBeUndefined();
  });

  it('reports each failing part with a pointer', () => {
    const fail = (f: () => unknown) => {
      try {
        f();
      } catch (e) {
        if (e instanceof AppError) return [e.code, e.errors.map((x) => x.pointer)];
      }
      return undefined;
    };
    expect(
      fail(() =>
        parseRequest('GET /api/readings/:id', {
          params: { id: 'x' },
          query: new URLSearchParams(),
        }),
      ),
    ).toEqual(['VALIDATION_FAILED', ['/params/id']]);
    expect(
      fail(() =>
        parseRequest('GET /api/tags', { params: {}, query: new URLSearchParams('a~/b=1') }),
      ),
    ).toEqual(['VALIDATION_FAILED', ['/query/a~0~1b']]);
    const body = {
      expected_revision: 1,
      placements: [{ role: 'position', card_ref: 'rws-1909/cups-03', sequence: 1 }],
    };
    expect(
      fail(() =>
        parseRequest('PATCH /api/readings/:id', {
          params: { id: ID },
          query: new URLSearchParams(),
          body,
        }),
      ),
    ).toEqual(['VALIDATION_FAILED', ['/body/placements/0/position_key']]);
  });
});
