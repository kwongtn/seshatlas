// Cross-user recipes: MCP status, connected apps, OAuth requests, the pending queue, permission requests and the audit log.
// See engine.ts (Recipe), seed.ts (what exists) and matrix.test.ts (how it runs). The apps' own scenarios (a real consent flow,
// approving an app that another account set up) are in oauth-matrix.test.ts; the MCP tools themselves in mcp-matrix.test.ts.
import type { Attack, Ctx, Recipe } from './engine.js';
import type { Area } from './known-holes.js';

/**
 * The apps A owns (an approved OAuth app, a personal token); `all` adds the one nobody approved yet. That one has no owner, so
 * it is nobody's on these routes (not even A's: the owner control would be a 404): oauth-matrix.test.ts scenario 1b attacks it.
 */
const apps = (c: Ctx, kind: 'owned' | 'all' = 'all'): Attack[] =>
  (kind === 'owned'
    ? [c.f.app_oauth, c.f.app_pat]
    : [c.f.app_oauth, c.f.app_pat, c.f.app_pending]
  ).map((id) => ({
    params: { id },
  }));
const withBody = (as: Attack[], json: unknown): Attack[] => as.map((a) => ({ ...a, json }));

/** The sender's own count must not include the other account's rows. B seeds one waiting item of each kind, A two. */
const countIsOwn = (res: { json: unknown }, field: string, own: number): string[] => {
  const n = (res.json as Record<string, number> | null)?.[field];
  return n === own
    ? []
    : [`${field} is ${n}, the attacker's own is ${own}: the count mixes accounts`];
};

export const area: Area = {
  recipes: {
    'GET /api/mcp/status': {
      expect: 'no-canary',
      control: 'ok',
      note: 'Holds no canary (the endpoint, scopes, a count of pending clients): the count is the cross-account signal.',
      check: (res) => countIsOwn(res, 'pending_clients', 1),
    } satisfies Recipe,
    'PUT /api/me/mcp': {
      expect: 'no-canary',
      status: 409,
      control: 'none',
      attack: () => ({ json: { enabled: true } }),
      note: 'The matrix server is the operator-locked one (SESHATLAS_MCP_ENABLED=true), so the personal switch answers 409 MCP_LOCKED_BY_OPERATOR and changes nothing; the unlocked switch, two accounts, is oauth-user-switch.test.ts.',
    },
    'PUT /api/mcp/enabled': {
      expect: 'refused:403',
      code: 'ADMIN_ONLY',
      control: 'none',
      attack: () => ({ json: { enabled: true } }),
      note: 'the instance MCP switch: a member is refused before the handler runs',
    },
    'GET /api/connected-apps': { expect: 'no-canary' },
    'GET /api/connected-apps/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => apps(c, 'owned'),
    },
    'PATCH /api/connected-apps/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) =>
        withBody(apps(c, 'owned'), { redaction_profile: 'strip', rate_limit_per_min: 7 }),
    },
    'POST /api/connected-apps/:id/revoke': {
      expect: 'same-404-as-unknown',
      attack: (c) => apps(c, 'owned'),
    },
    'DELETE /api/connected-apps/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => apps(c, 'owned'),
    },
    'POST /api/connected-apps/local-tokens': {
      expect: 'no-canary',
      status: 201,
      control: 'ok',
      digest: 'foreign-only',
      note: 'The attacker mints a token for ITSELF (nothing in the request names another account); what is checked is that no row of the other account changes and that the answer shows nothing of it.',
      attack: () => ({ json: { name: 'B own token', scopes: ['packs:read'] } }),
    },
    'GET /api/oauth/requests/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.oauth_request } }),
    },
    'POST /api/oauth/requests/:id/decision': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.oauth_request }, json: { decision: 'deny' } }),
      // an unknown request is "closed", not "not found": that is the refusal the baseline gets
      refusals: ['OAUTH_REQUEST_CLOSED'],
    },
    'POST /api/oauth/requests/:id/release': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.oauth_request } }),
    },
    'GET /api/pending': { expect: 'no-canary' },
    'GET /api/pending/count': {
      expect: 'no-canary',
      control: 'ok',
      note: 'A count holds no canary: B has one waiting interpretation, A two.',
      check: (res) => countIsOwn(res, 'count', 1),
    },
    'POST /api/interpretations/:id/accept': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.interp_pending }, json: {} }),
    },
    'POST /api/interpretations/:id/reject': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.interp_pending } }),
    },
    'GET /api/permission-requests': {
      expect: 'no-canary',
      attack: () => ({ query: { status: 'all' } }),
    },
    'GET /api/permission-requests/count': {
      expect: 'no-canary',
      control: 'ok',
      note: 'A count holds no canary: B has one permission request, A two.',
      check: (res) => countIsOwn(res, 'count', 1),
    },
    'POST /api/permission-requests/:id/grant': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({
        params: { id: c.f.permission_request },
        json: { scopes: ['readings:read'] },
      }),
    },
    'POST /api/permission-requests/:id/deny': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.permission_request }, json: {} }),
    },
    'GET /api/permissions/overview': { expect: 'no-canary' },
    'GET /api/audit-events': { expect: 'no-canary' },
  },
  holes: {},
};
