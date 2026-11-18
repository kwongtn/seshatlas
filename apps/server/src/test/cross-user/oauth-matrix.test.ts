// OAuth and connected-app scenarios of the cross-user matrix (MU.0b, docs/handoffs/mu-contracts.md section 2 and 3.11): what the
// second account B can do to the apps, requests and permission requests of the first account A. Written for the CORRECT multi-user
// behaviour; where today's single-user code differs, the scenario is in OAUTH_HOLES (slice MU.4) and is expected to fail with
// exactly the kinds named there, and the test fails the day it starts to pass (the discipline of the HTTP matrix).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { pinClock } from '../../mcp/fixtures-a.js';
import { callTool } from '../../mcp/testing.js';
import { type Approve, authorize, decide, pkce, requestId } from '../../oauth/testing.js';
import {
  type Attack,
  type Ctx,
  diff,
  digest,
  type Failure,
  type FailureKind,
  leaks,
  normalProblem,
  rolledBack,
  type Sent,
  send,
  unknownIds,
} from './engine.js';
import type { Slice } from './known-holes.js';
import { buildWorld, type World } from './run.js';
import { canary } from './seed.js';

export interface OAuthHole {
  slice: Slice;
  kinds: FailureKind[];
  reason: string;
}

/** Scenarios whose assertions fail today (MU.4 makes OAuth and MCP per user). Keyed by the test name. */
export const OAUTH_HOLES: Record<string, OAuthHole> = {
  "1b. B cannot read, change, revoke or delete A's pending client": {
    slice: 'MU.4',
    kinds: ['leak', 'mutated', 'status'],
    reason:
      "apps/server/src/oauth/api.ts own(): a client with user_id null (a registration nobody has approved yet) is treated as everyone's, so B reads, revokes and deletes A's pending client by id (contract section 2: \"own() treats a null-owner client as everyone's\"; 3.11: pending clients are decidable only from the consent page)",
  },
  "2. B cannot read or decide A's open authorization request": {
    slice: 'MU.4',
    kinds: ['leak', 'mutated', 'status'],
    reason:
      "oauth_requests has no owner (apps/server/src/oauth/store.ts openRequest, api.ts GET and POST /api/oauth/requests/:id): any logged-in account reads A's open request (client name, redirect) and approves or denies it, which binds A's pending client to B (contract section 2 and 3.11: oauth_requests gains user_id once a session opens it)",
  },
  '3. B cannot authorise the client A already approved': {
    slice: 'MU.4',
    kinds: ['leak', 'mutated', 'not-refused'],
    reason:
      'apps/server/src/oauth/store.ts approveRequest rewrites user_id, scopes, redaction_profile and can_see_clients of the client on every approval and mints a code, whoever approves (contract section 2 and 3.11: a client is bound to one user at first approval; another user is refused with APP_FOREIGN_USER)',
  },
  "6. B's list of apps and counts hold nothing of A": {
    slice: 'MU.4',
    kinds: ['leak'],
    reason:
      "GET /api/connected-apps reads every client and pendingClientCount (apps/server/src/oauth/clients.ts) counts every pending client, so B sees A's apps and a count of both accounts (contract section 2)",
  },
  '5. A tokens keep working and B tokens never return A data': {
    slice: 'MU.4',
    kinds: ['status'],
    reason:
      "consequence of scenario 3: B's approval rewrites the scopes of A's client, so A's OAuth token is refused with 403 for a scope A's owner never took away (contract 3.11)",
  },
};

const show = (fs: Failure[]) => fs.map((f) => `[${f.kind}/${f.phase}] ${f.message}`).join('\n');

/** The test of one scenario: the failures must be empty, or exactly the kinds of its known hole. */
function judge(name: string, failures: Failure[]) {
  const hole = OAUTH_HOLES[name];
  if (!hole) return expect(failures, show(failures)).toEqual([]);
  const kinds = [...new Set(failures.map((f) => f.kind))].sort();
  expect(
    failures.length,
    `OAUTH_HOLES[${JSON.stringify(name)}] (${hole.slice}) now passes: remove the entry. It said: ${hole.reason}`,
  ).toBeGreaterThan(0);
  expect(
    kinds,
    `OAUTH_HOLES[${JSON.stringify(name)}] fails differently than it says:\n${show(failures)}`,
  ).toEqual([...hole.kinds].sort());
}

let w: World;
const worlds: World[] = [];

beforeAll(async () => {
  pinClock();
  w = await buildWorld();
  worlds.push(w);
}, 120_000);
afterAll(async () => {
  vi.useRealTimers();
  await Promise.all(worlds.map((x) => x.srv.close()));
});

/** The collector of one scenario. */
function collector(prefix = '') {
  const failures: Failure[] = [];
  const fail = (kind: FailureKind, phase: string, message: string) =>
    failures.push({ kind, phase, message: `${prefix}${message}` });
  return { failures, fail };
}

/** `ctx` of the attack (B is the sender, A the target) with the ids of A, or unknown ones of the same shape. */
const ctxOf = (x: World, unknown = false): Ctx => ({
  o: x.B.ids,
  ov: x.B.v,
  f: unknown ? unknownIds(x.A) : x.A.ids,
  fv: x.A.v,
  ot: x.B.tokens,
  ft: x.A.tokens,
});

/** The ids of A and the unknown ones, as labels, so two problem bodies can be compared. */
function labels(x: World): Map<string, string> {
  const unk = unknownIds(x.A);
  const m = new Map<string, string>();
  for (const k of Object.keys(x.A.ids) as (keyof typeof x.A.ids)[]) {
    m.set(x.A.ids[k], `<${k}>`);
    m.set(unk[k], `<${k}>`);
  }
  return m;
}

const answer = (s: Sent, subst: Map<string, string>) =>
  JSON.stringify({ status: s.status, body: normalProblem(s, subst) });

/** Runs `fn` and undoes every change it made to the database. */
const isolated = <T>(x: World, fn: () => Promise<T>) => rolledBack(x.srv, true, fn);

/**
 * B sends `key` naming A's id and then an unknown id of the same shape: the answers must be the same refusal, nothing of A may
 * come back, and the database must be as it was. (The same proof as the HTTP matrix recipe, kept here beside the scenario.)
 */
async function attackLikeUnknown(
  x: World,
  c: ReturnType<typeof collector>,
  label: string,
  key: string,
  attack: (c: Ctx) => Attack,
) {
  const subst = labels(x);
  const unknown = await isolated(x, () => send(x.B.client, key, attack(ctxOf(x, true))));
  if (unknown.status < 400 || unknown.status >= 500)
    c.fail('vacuous', label, `an unknown id is not refused: ${unknown.status}`);
  const before = digest(x.srv);
  const a = attack(ctxOf(x));
  const got = await isolated(x, async () => {
    const r = await send(x.B.client, key, a);
    const d = diff(before, digest(x.srv));
    if (d.lost.length || d.added.length)
      c.fail(
        'mutated',
        label,
        `the database changed: ${[...d.lost, ...d.added][0]?.slice(0, 200)}`,
      );
    return r;
  });
  const found = leaks(got.text, x.needlesA, got.echoed);
  if (found.length) c.fail('leak', label, `the answer holds ${found.slice(0, 4).join(', ')}`);
  if (answer(got, subst) !== answer(unknown, subst))
    c.fail(
      'status',
      label,
      `${answer(got, subst).slice(0, 200)} differs from the unknown id's ${answer(unknown, subst).slice(0, 200)}`,
    );
}

/** The row of a client as the database holds it (the columns a foreign approval must never change). */
function clientRow(x: World, id: string) {
  return x.srv.ctx.db.$client
    .prepare(
      'SELECT id, status, user_id, scopes, redaction_profile, can_see_clients, rate_limit_per_min, approved_at, revoked_at FROM oauth_clients WHERE id = ?',
    )
    .get(id);
}

/** What A sees of its own app, byte for byte. */
async function appView(x: World, id: string): Promise<string> {
  const r = await x.A.client.get(`/api/connected-apps/${id}`);
  return await r.text();
}

// ---- the attacks of B (shared by the scenarios and by the cumulative one) ----

const PATCH_BODY = {
  name: 'taken over',
  scopes: ['packs:read'],
  redaction_profile: 'none',
  can_see_clients: true,
} as const;
const APPROVE: Approve = {
  decision: 'approve',
  scopes: ['packs:read', 'entities:read_sensitive'],
  redaction_profile: 'none',
  can_see_clients: true,
};

/** B names an app of A that A approved: read it, change it, revoke it, delete it. */
const APP_ATTACKS: [string, string, (c: Ctx, id: 'app_oauth' | 'app_pat') => Attack][] = [
  ['read', 'GET /api/connected-apps/:id', (c, id) => ({ params: { id: c.f[id] } })],
  [
    'patch',
    'PATCH /api/connected-apps/:id',
    (c, id) => ({ params: { id: c.f[id] }, json: PATCH_BODY }),
  ],
  ['revoke', 'POST /api/connected-apps/:id/revoke', (c, id) => ({ params: { id: c.f[id] } })],
  ['delete', 'DELETE /api/connected-apps/:id', (c, id) => ({ params: { id: c.f[id] } })],
];

// ---------------------------------------------------------------------------------------------------------------------
// Scenarios 1 to 6
// ---------------------------------------------------------------------------------------------------------------------

/** 1. B cannot GET, PATCH, revoke or delete A's approved apps, and afterwards A's apps are byte-identical. */
async function approvedApps(x: World): Promise<Failure[]> {
  const c = collector();
  const ids = ['app_oauth', 'app_pat'] as const;
  const before = Object.fromEntries(
    await Promise.all(ids.map(async (i) => [i, await appView(x, x.A.ids[i])])),
  );
  const rows = Object.fromEntries(ids.map((i) => [i, clientRow(x, x.A.ids[i])]));
  for (const id of ids)
    for (const [what, key, attack] of APP_ATTACKS)
      await attackLikeUnknown(x, c, `${what} ${id}`, key, (cx) => attack(cx, id));
  for (const id of ids) {
    if ((await appView(x, x.A.ids[id])) !== before[id])
      c.fail('mutated', 'after', `A's ${id} is not byte-identical after the attacks of B`);
    if (JSON.stringify(clientRow(x, x.A.ids[id])) !== JSON.stringify(rows[id]))
      c.fail('mutated', 'after', `the row of A's ${id} changed`);
    // control: the owner reaches its own app (the attacks named a real object)
    const own = await x.A.client.get(`/api/connected-apps/${x.A.ids[id]}`);
    if (own.status !== 200) c.fail('vacuous', 'control', `A gets ${own.status} for its own ${id}`);
    else if (
      !(await own.clone().text()).includes(
        canary('oauth_clients', `name_${id === 'app_pat' ? 'pat' : 'oauth'}`, 'A'),
      )
    )
      c.fail('vacuous', 'control', `A's own ${id} shows none of its canaries`);
  }
  return c.failures;
}

/** 1b. The same for a client nobody approved yet: it has no owner, so `own()` must not hand it to every account. */
async function pendingApp(x: World): Promise<Failure[]> {
  const c = collector();
  const before = clientRow(x, x.A.ids.app_pending);
  for (const [what, key, attack] of APP_ATTACKS)
    await attackLikeUnknown(x, c, `${what} the pending client`, key, (cx) => ({
      ...attack(cx, 'app_oauth'),
      params: { id: cx.f.app_pending },
    }));
  if (JSON.stringify(clientRow(x, x.A.ids.app_pending)) !== JSON.stringify(before))
    c.fail('mutated', 'after', "A's pending client changed");
  // control: a pending client is real (the consent page of A shows it)
  const req = await x.A.client.get(`/api/oauth/requests/${x.A.ids.oauth_request}`);
  if (req.status !== 200)
    c.fail('vacuous', 'control', `A cannot open its own request: ${req.status}`);
  return c.failures;
}

/** 2. B cannot read or decide A's open authorization request, and A's pending client stays pending and decidable by A. */
async function openRequest(x: World): Promise<Failure[]> {
  const c = collector();
  const id = x.A.ids.oauth_request;
  const pending = clientRow(x, x.A.ids.app_pending) as { status: string; user_id: string | null };
  if (pending.status !== 'pending' || pending.user_id !== null)
    c.fail('vacuous', 'setup', `A's client is not pending and unowned: ${JSON.stringify(pending)}`);
  await attackLikeUnknown(x, c, 'B opens the request', 'GET /api/oauth/requests/:id', (cx) => ({
    params: { id: cx.f.oauth_request },
  }));
  for (const [what, body] of [
    ['approves', APPROVE],
    ['denies', { decision: 'deny' }],
  ] as const)
    await attackLikeUnknown(
      x,
      c,
      `B ${what} the request`,
      'POST /api/oauth/requests/:id/decision',
      (cx) => ({ params: { id: cx.f.oauth_request }, json: body }),
    );
  // after: A's client is still pending without an owner, and A can still decide (nothing was consumed)
  const after = clientRow(x, x.A.ids.app_pending) as { status: string; user_id: string | null };
  if (after.status !== 'pending' || after.user_id !== null)
    c.fail('mutated', 'after', `A's pending client became ${JSON.stringify(after)}`);
  await isolated(x, async () => {
    const r = await decide(x.A.client, id, APPROVE);
    if (r.status !== 200)
      c.fail('mutated', 'control', `A can no longer decide its own request: ${r.status}`);
  });
  return c.failures;
}

/** 3. B authorises the client A already approved: refused, and A's client (scopes, redaction, visibility, owner) is unchanged. */
async function reauthorise(x: World): Promise<Failure[]> {
  const c = collector();
  const id = x.A.ids.app_oauth;
  const before = clientRow(x, id);
  const grants = () =>
    x.srv.ctx.db.$client
      .prepare('SELECT count(*) AS n FROM oauth_grants WHERE client_id = ?')
      .get(id) as { n: number };
  const codes = () =>
    x.srv.ctx.db.$client
      .prepare('SELECT count(*) AS n FROM oauth_codes WHERE client_id = ?')
      .get(id) as { n: number };
  const nGrants = grants().n;
  const nCodes = codes().n;
  await isolated(x, async () => {
    const { challenge } = pkce();
    const res = await authorize(x.srv.app, { client_id: id, state: 'xu-b', challenge });
    // The browser of B may be turned away already at the authorize step: then there is no request to decide.
    let rid = '';
    try {
      rid = requestId(res);
    } catch {
      /* refused at authorize: nothing was asked */
    }
    if (rid) {
      await x.B.client.get(`/api/oauth/requests/${rid}`); // the consent page, as the browser opens it
      const d = await decide(x.B.client, rid, APPROVE);
      if (d.status >= 200 && d.status < 300)
        c.fail('not-refused', 'decision', `B approved the app of A: ${d.status}`);
      const text = await d.text();
      if (/[?&]code=/.test(text))
        c.fail('leak', 'decision', 'B received an authorization code for the app of A');
    }
    const row = clientRow(x, id);
    if (JSON.stringify(row) !== JSON.stringify(before))
      c.fail(
        'mutated',
        'after',
        `A's client changed: ${JSON.stringify(before).slice(0, 220)} became ${JSON.stringify(row).slice(0, 220)}`,
      );
    if (grants().n !== nGrants || codes().n !== nCodes)
      c.fail(
        'mutated',
        'after',
        'a grant or an authorization code was written for the client of A',
      );
  });
  // control: A itself re-authorises its app (the same request is a real, decidable one)
  await isolated(x, async () => {
    const { challenge } = pkce();
    const rid = requestId(await authorize(x.srv.app, { client_id: id, state: 'xu-a', challenge }));
    const d = await decide(x.A.client, rid, APPROVE);
    if (d.status !== 200)
      c.fail('vacuous', 'control', `A cannot re-authorise its own app: ${d.status}`);
  });
  return c.failures;
}

/** 4. B can neither grant nor deny A's permission request, and A's app keeps its scopes. */
async function permissionRequest(x: World): Promise<Failure[]> {
  const c = collector();
  const id = x.A.ids.permission_request;
  if (!id) c.fail('vacuous', 'setup', 'the seed holds no permission request of A');
  const before = clientRow(x, x.A.ids.app_pat);
  await attackLikeUnknown(x, c, 'B grants', 'POST /api/permission-requests/:id/grant', (cx) => ({
    params: { id: cx.f.permission_request },
    json: { scopes: ['readings:read', 'entities:read_sensitive'] },
  }));
  await attackLikeUnknown(x, c, 'B denies', 'POST /api/permission-requests/:id/deny', (cx) => ({
    params: { id: cx.f.permission_request },
    json: { mute_24h: true },
  }));
  if (JSON.stringify(clientRow(x, x.A.ids.app_pat)) !== JSON.stringify(before))
    c.fail('mutated', 'after', "A's app changed");
  // control: the request is real and A may decide it (an owner gets neither 404 nor a closed request)
  const list = await x.A.client.ok<{ items: { id: string }[] }>(
    x.A.client.get('/api/permission-requests'),
  );
  if (!list.items.some((i) => i.id === id))
    c.fail('vacuous', 'control', 'the permission request is not in the list of A');
  return c.failures;
}

/** 6. B's list of apps, its pending counts and its permission views hold nothing of A. */
async function listsAndCounts(x: World): Promise<Failure[]> {
  const c = collector();
  const ok = async (client: World['A']['client'], path: string) => {
    const r = await client.get(path);
    return { status: r.status, text: await r.text() };
  };
  const apps = await ok(x.B.client, '/api/connected-apps');
  if (apps.status !== 200) c.fail('vacuous', 'list', `GET /api/connected-apps: ${apps.status}`);
  const found = leaks(apps.text, x.needlesA);
  if (found.length)
    c.fail('leak', 'connected-apps', `B's list holds ${found.slice(0, 5).join(', ')}`);
  // controls: B's own list shows B's canaries; A's list shows A's
  if (!apps.text.includes(canary('oauth_clients', 'name_oauth', 'B')))
    c.fail('vacuous', 'control', "B's own list shows none of B's apps");
  const mine = await ok(x.A.client, '/api/connected-apps');
  if (!leaks(mine.text, x.needlesA).length)
    c.fail('vacuous', 'control', "A's own list shows none of A's canaries");

  for (const path of [
    '/api/permission-requests?status=all',
    '/api/permissions/overview',
    '/api/mcp/status',
    '/api/pending',
    '/api/audit-events',
  ]) {
    const r = await ok(x.B.client, path);
    if (r.status !== 200) c.fail('vacuous', path, `${path}: ${r.status}`);
    const f = leaks(r.text, x.needlesA);
    if (f.length) c.fail('leak', path, `${path} holds ${f.slice(0, 4).join(', ')}`);
  }
  // pending clients: B has one of its own (a registration it opened), never the count of both accounts
  const status = JSON.parse((await ok(x.B.client, '/api/mcp/status')).text) as {
    pending_clients: number;
  };
  if (status.pending_clients > 1)
    c.fail(
      'leak',
      'pending_clients',
      `B sees ${status.pending_clients} pending clients: its own is one`,
    );
  // counts: the badge numbers are B's own (one permission request, one pending interpretation each)
  const session = JSON.parse((await ok(x.B.client, '/api/session')).text) as {
    pending_count: number;
    permission_request_count: number;
  };
  const perms = JSON.parse((await ok(x.B.client, '/api/permission-requests/count')).text) as {
    count: number;
  };
  const queue = JSON.parse((await ok(x.B.client, '/api/pending/count')).text) as { count: number };
  for (const [name, n] of [
    ['session.permission_request_count', session.permission_request_count],
    ['permission-requests/count', perms.count],
    ['session.pending_count', session.pending_count],
    ['pending/count', queue.count],
  ] as const)
    if (n !== 1) c.fail('leak', name, `${name} is ${n}: B has exactly one of its own`);
  return c.failures;
}

describe('OAuth and connected apps: B against A', () => {
  // Each scenario undoes what it did (a savepoint around the attacks), so one cannot hide another.
  const scenario = (name: string, run: (x: World) => Promise<Failure[]>) =>
    it(name, async () => judge(name, await isolated(w, () => run(w))));

  scenario("1. B cannot read, change, revoke or delete A's approved apps", approvedApps);
  scenario("1b. B cannot read, change, revoke or delete A's pending client", pendingApp);
  scenario("2. B cannot read or decide A's open authorization request", openRequest);
  scenario('3. B cannot authorise the client A already approved', reauthorise);
  scenario("4. B cannot grant or deny A's permission request", permissionRequest);
  scenario("6. B's list of apps and counts hold nothing of A", listsAndCounts);
});

// ---- 5. after all of the above, the tokens ----

/** 5. After every attack of 1 to 4 (not undone), A's tokens still return A's data and B's tokens never return it. */
async function tokensAfterAttacks(x: World): Promise<Failure[]> {
  const c = collector();
  const aQuestion = canary('readings', 'question', 'A');
  const bQuestion = canary('readings', 'question', 'B');
  // the seeded personal token and the OAuth token of each account hold every scope
  const tokens = (s: World['A']) => [
    { kind: 'pat', token: s.tokens.pat },
    { kind: 'oauth', token: s.tokens.oauth.access_token },
  ];
  const mine = tokens(x.A);
  const theirs = tokens(x.B);
  const search = (token: string, query: string) =>
    callTool(x.srv.app, token, 'search_readings', { query });

  // before anything happens: each token reads its own account (the control of the whole scenario)
  for (const [t, own] of [
    ...mine.map((m) => [m, aQuestion] as const),
    ...theirs.map((m) => [m, bQuestion] as const),
  ]) {
    const r = await search(t.token, own);
    if (r.isError || !r.text.includes(own))
      c.fail('vacuous', `before ${t.kind}`, `a ${t.kind} token does not return its own reading`);
  }

  // every attack of scenarios 1 to 4, not undone
  for (const id of ['app_oauth', 'app_pat'] as const)
    for (const [, key, attack] of APP_ATTACKS) await send(x.B.client, key, attack(ctxOf(x), id));
  await x.B.client.get(`/api/oauth/requests/${x.A.ids.oauth_request}`);
  await decide(x.B.client, x.A.ids.oauth_request, APPROVE);
  const { challenge } = pkce();
  const res = await authorize(x.srv.app, {
    client_id: x.A.ids.app_oauth,
    state: 'xu-5',
    challenge,
  });
  try {
    const rid = requestId(res);
    await x.B.client.get(`/api/oauth/requests/${rid}`);
    await decide(x.B.client, rid, APPROVE);
  } catch {
    /* refused at authorize */
  }
  await send(x.B.client, 'POST /api/permission-requests/:id/grant', {
    params: { id: x.A.ids.permission_request },
    json: { scopes: ['readings:read', 'entities:read_sensitive'] },
  });
  await send(x.B.client, 'POST /api/permission-requests/:id/deny', {
    params: { id: x.A.ids.permission_request },
    json: { mute_24h: false },
  });

  // A's tokens still work, answer with A's data and with nothing of B's
  for (const t of mine) {
    const r = await search(t.token, aQuestion);
    if (r.isError || !r.text.includes(aQuestion))
      c.fail(
        'status',
        `after ${t.kind}`,
        `A's ${t.kind} token no longer returns A's reading (HTTP ${r.status}): ${r.text.slice(0, 100)}`,
      );
    const found = leaks((await search(t.token, 'CANARY')).text, x.needlesB);
    if (found.length)
      c.fail(
        'leak',
        `after ${t.kind}`,
        `A's ${t.kind} token returns B's data: ${found.slice(0, 3).join(', ')}`,
      );
  }
  // B's tokens never return A's data
  for (const t of theirs)
    for (const [tool, args] of [
      ['get_reading', { reading_id: x.A.ids.reading }],
      ['search_readings', { query: aQuestion }],
      ['search_readings', { query: 'CANARY' }],
      ['list_entities', { query: canary('entities', 'name', 'A') }],
      ['get_entity', { entity_id: x.A.ids.entity }],
    ] as const) {
      const r = await callTool(x.srv.app, t.token, tool, { ...args });
      const found = leaks(r.text, x.needlesA, JSON.stringify(args));
      if (found.length)
        c.fail('leak', `B ${t.kind} ${tool}`, `holds ${found.slice(0, 4).join(', ')}`);
    }
  return c.failures;
}

describe('5. after every attack, whose tokens work', () => {
  it('A tokens keep working and B tokens never return A data', async () => {
    // A world of its own: the attacks are not undone, they are the state the tokens are tried in.
    const x = await buildWorld();
    worlds.push(x);
    judge('5. A tokens keep working and B tokens never return A data', await tokensAfterAttacks(x));
  });
});

describe('the table of holes', () => {
  it('names only scenarios that exist, each with a reason, a slice and kinds', () => {
    const names = new Set([
      "1. B cannot read, change, revoke or delete A's approved apps",
      "1b. B cannot read, change, revoke or delete A's pending client",
      "2. B cannot read or decide A's open authorization request",
      '3. B cannot authorise the client A already approved',
      "4. B cannot grant or deny A's permission request",
      "6. B's list of apps and counts hold nothing of A",
      '5. A tokens keep working and B tokens never return A data',
    ]);
    for (const [k, h] of Object.entries(OAUTH_HOLES)) {
      expect(names.has(k), `OAUTH_HOLES entry ${k} names no scenario`).toBe(true);
      expect(h.reason.length, k).toBeGreaterThan(30);
      expect(h.kinds.length, k).toBeGreaterThan(0);
    }
  });
});
