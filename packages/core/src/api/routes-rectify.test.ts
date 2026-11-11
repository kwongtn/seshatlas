// The MRE route table (docs/handoffs/mre-contracts.md section 6): the 22 routes, their auth and CSRF, their extra error codes.
import { describe, expect, it } from 'vitest';
import { ERRORS } from '../errors.js';
import { routeEntries } from './path.js';
import { mcpRoutes } from './routes-mcp.js';
import { rectifyRoutes } from './routes-rectify.js';

/** key -> [extra error codes, success status]. The order is the contract's table. */
const TABLE = {
  'GET /api/rectify/capabilities': [[], 200],
  'GET /api/rectify/cases': [[], 200],
  'POST /api/rectify/cases': [['REFERENCE_INVALID'], 201],
  'GET /api/rectify/cases/:id': [[], 200],
  'PATCH /api/rectify/cases/:id': [['REFERENCE_INVALID'], 200],
  'POST /api/rectify/cases/:id/answers/:key/undo': [[], 200],
  'DELETE /api/rectify/cases/:id': [[], 200],
  'POST /api/rectify/cases/:id/restore': [[], 200],
  'POST /api/rectify/cases/:id/purge': [['PURGE_CONFIRMATION_MISMATCH'], 200],
  'GET /api/rectify/cases/:id/revisions': [[], 200],
  'POST /api/rectify/cases/:id/revisions': [[], 201],
  'GET /api/rectify/cases/:id/revisions/:revision': [[], 200],
  'POST /api/rectify/cases/:id/revisions/:revision/restore': [[], 200],
  'PUT /api/rectify/cases/:id/summary': [[], 200],
  'GET /api/rectify/pack': [[], 200],
  'GET /api/rectify/tz-segments': [[], 200],
  'GET /api/rectify/cases/:id/estimate': [['COMPUTE_DISABLED'], 200],
  'POST /api/rectify/cases/:id/derive': [
    ['COMPUTE_DISABLED', 'COMPUTE_TOO_LARGE', 'COMPUTE_BUSY'],
    200,
  ],
  'GET /api/rectify/cases/:id/derive/:job': [[], 200],
  'DELETE /api/rectify/cases/:id/derive/:job': [[], 200],
  'POST /api/rectify/cases/:id/adopt': [['ADOPT_REPLACES_DOCUMENTED', 'REFERENCE_INVALID'], 200],
  'POST /api/rectify/cases/:id/adopt/undo': [[], 200],
} as const;

describe('rectifyRoutes', () => {
  it('has the 22 routes of the contract and no other', () => {
    expect(Object.keys(rectifyRoutes).sort()).toEqual(Object.keys(TABLE).sort());
    expect(Object.keys(TABLE)).toHaveLength(22);
  });

  it('is in the route table (so it has handlers, a client and an OpenAPI row)', () => {
    const keys = new Set(routeEntries.map((e) => e.key));
    for (const key of Object.keys(TABLE)) expect(keys.has(key as never), key).toBe(true);
  });

  it('is cookie-session only; reads need no CSRF, every write does', () => {
    for (const [key, spec] of Object.entries(rectifyRoutes)) {
      expect(spec.auth, key).toBe('session');
      expect(spec.csrf, key).toBe(!key.startsWith('GET '));
    }
  });

  it('lists the extra error codes and the success status of the contract', () => {
    for (const [key, [errors, status]] of Object.entries(TABLE)) {
      const spec = rectifyRoutes[key as keyof typeof rectifyRoutes] as {
        errors?: readonly string[];
        status?: number;
      };
      expect([...(spec.errors ?? [])].sort(), key).toEqual([...errors].sort());
      expect(spec.status ?? 200, key).toBe(status);
    }
  });

  it('is not part of the MCP routes (no agent path to a case, P10)', () => {
    for (const key of Object.keys(rectifyRoutes)) expect(key in mcpRoutes, key).toBe(false);
  });
});

describe('the four MRE error codes', () => {
  it('exist with the contract statuses', () => {
    expect(ERRORS.COMPUTE_DISABLED[0]).toBe(403);
    expect(ERRORS.COMPUTE_TOO_LARGE[0]).toBe(422);
    expect(ERRORS.COMPUTE_BUSY[0]).toBe(429);
    expect(ERRORS.ADOPT_REPLACES_DOCUMENTED[0]).toBe(409);
  });
});
