// Cross-user recipes: MCP status, connected apps, OAuth requests, the pending queue, permission requests and the audit log.
// See engine.ts (Recipe), seed.ts (what exists) and matrix.test.ts (how it runs). The apps' own scenarios (a real consent flow,
// approving an app that another account set up) are in oauth-matrix.test.ts; the MCP tools themselves in mcp-matrix.test.ts.
import type { Attack, Ctx, Recipe } from './engine.js';
import type { Area, KnownHole } from './known-holes.js';

/** The apps A owns (an approved OAuth app, a personal token) and the one nobody approved yet (no owner row). */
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

const APP_HOLE = (what: string): KnownHole => ({
  slice: 'MU.4',
  attacks: [2], // the third attack names the pending app; the two approved apps must be refused already
  kinds: ['leak', 'status'],
  reason: `own() treats an app with no owner row (a dynamically registered client nobody approved yet) as everyone's (apps/server/src/oauth/api.ts own(), contract section 2): ${what} B can read the pending app of A`,
});

export const area: Area = {
  recipes: {
    'GET /api/mcp/status': {
      expect: 'no-canary',
      control: 'ok',
      note: 'Holds no canary (the endpoint, scopes, a count of pending clients): the count is the cross-account signal.',
      check: (res) => countIsOwn(res, 'pending_clients', 1),
    } satisfies Recipe,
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
      attack: (c) => apps(c),
    },
    'PATCH /api/connected-apps/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => withBody(apps(c), { redaction_profile: 'strip', rate_limit_per_min: 7 }),
    },
    'POST /api/connected-apps/:id/revoke': {
      expect: 'same-404-as-unknown',
      attack: (c) => apps(c),
    },
    'DELETE /api/connected-apps/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => apps(c),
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
  holes: {
    'GET /api/mcp/status': {
      slice: 'MU.4',
      kinds: ['leak'],
      reason:
        'pendingClientCount reads every client (contract section 2): the pending_clients badge of B counts the apps A has not decided yet',
    },
    'GET /api/connected-apps': {
      slice: 'MU.4',
      kinds: ['leak'],
      reason:
        "GET /api/connected-apps reads every client (contract section 2): B lists A's apps, tokens' names and ids",
    },
    'GET /api/connected-apps/:id': APP_HOLE('GET'),
    'PATCH /api/connected-apps/:id': { ...APP_HOLE('PATCH'), kinds: ['leak', 'mutated', 'status'] },
    'POST /api/connected-apps/:id/revoke': {
      ...APP_HOLE('revoke'),
      kinds: ['leak', 'mutated', 'status'],
    },
    'DELETE /api/connected-apps/:id': { ...APP_HOLE('delete'), kinds: ['mutated', 'status'] },
    'GET /api/oauth/requests/:id': {
      slice: 'MU.4',
      kinds: ['leak', 'status'],
      reason:
        "oauth_requests has no owner column (contract section 2; MU.4 adds user_id once a session opens a request): B opens A's consent request and reads the app's name and id",
    },
    'POST /api/oauth/requests/:id/decision': {
      slice: 'MU.4',
      kinds: ['mutated', 'status'],
      reason:
        "oauth_requests has no owner column (contract section 2): B decides A's authorization request (here a denial; an approval would also bind the app to B)",
    },
  },
};
