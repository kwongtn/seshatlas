// Authorization requests, codes, grants and tokens (OAuth 2.1 draft-17, RFC 9700, RFC 7009, RFC 8707).
// Everything secret is stored as a SHA-256 hash. Codes are single use and expire in 60 s; access
// tokens in 1 hour; refresh tokens rotate on every use and a replayed one revokes the whole grant.
// Revoking a client, a grant or a token is checked on every call, so it takes effect at once.
import { AppError, type GrantableScope, type McpScope } from '@seshatlas/core';
import { and, eq, gt, isNull, lt, or } from 'drizzle-orm';
import { safeEqual, sha256Hex } from '../auth/crypto.js';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import {
  oauthClients,
  oauthCodes,
  oauthGrants,
  oauthRequests,
  oauthTokens,
  users,
} from '../db/schema.js';
import { userNow } from '../time.js';
import { recordAudit } from './audit.js';
import { type ClientRow, usableClient } from './clients.js';
import { newGrantId, newSecret, s256, VERIFIER_RE } from './crypto.js';
import { sameResource } from './issuer.js';
import { noteRequested, setClientScopes } from './permissions.js';
import { intersect, knownScopes } from './scopes.js';

export const ACCESS_TTL_MS = 3_600_000;
export const REFRESH_TTL_MS = 30 * 24 * 3_600_000;
export const CODE_TTL_MS = 60_000;
export const REQUEST_TTL_MS = 10 * 60_000;

export type RequestRow = typeof oauthRequests.$inferSelect;
export type GrantRow = typeof oauthGrants.$inferSelect;
export type TokenRow = typeof oauthTokens.$inferSelect;

export type OAuthErrorCode =
  | 'invalid_request'
  | 'invalid_client'
  | 'invalid_grant'
  | 'invalid_scope'
  | 'invalid_target'
  | 'unauthorized_client'
  | 'unsupported_grant_type';

export class OAuthFailure extends Error {
  constructor(
    readonly code: OAuthErrorCode,
    readonly description: string,
  ) {
    super(description);
  }
}

export interface TokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  scope: string;
}

// ---- authorization requests (the consent screen) ----

/** The new request's id, or undefined when the app is not usable any more (deleted, swept or revoked since the caller looked). */
export async function createRequest(
  app: AppContext,
  r: Omit<RequestRow, 'id' | 'created_ms' | 'expires_ms' | 'status' | 'user_id'>,
): Promise<string | undefined> {
  const id = newSecret('request');
  const now = app.clock();
  return await app.db.tx(async (tx) => {
    // The caller read the app before this transaction; an app that went away since must be the answer a later authorize
    // gets, not a foreign-key error from the insert below.
    if (!(await usableClient(app, r.client_id, tx))) return undefined;
    // Nothing else sweeps between registrations and visits to Connected apps: an app that asks again and again must not
    // grow the table without end (K9). An hour after a request ended it is of no use to anyone.
    // scope: global expiry prune of requests that ended an hour ago, every account's
    await tx.exec(tx.delete(oauthRequests).where(lt(oauthRequests.expires_ms, now - 3_600_000)));
    // scope: a new request has no account until a session opens it (claimRequest, MU.4)
    await tx.exec(
      tx.insert(oauthRequests).values({
        ...r,
        id,
        created_ms: now,
        expires_ms: now + REQUEST_TTL_MS,
        status: 'open',
        user_id: null,
      }),
    );
    // Defaults are the server's choice, not something the app asked for.
    if (!r.scope_defaulted) await noteRequested(tx, r.client_id, r.scopes);
    return id;
  });
}

/**
 * The request this account opened: the first session to open a request claims it (`user_id` set once, atomically), and from then
 * on nobody else can read or decide it. A foreign request and an unknown id are the same answer (undefined), so a request id
 * proves nothing to another account. Any state of the request is returned (open, decided or expired).
 */
export async function claimRequest(
  app: AppContext,
  id: string,
  userId: string,
): Promise<RequestRow | undefined> {
  return await app.db.tx(async (tx) => {
    await tx.exec(
      tx
        .update(oauthRequests)
        .set({ user_id: userId })
        .where(and(eq(oauthRequests.id, id), isNull(oauthRequests.user_id))),
    );
    return await tx.row(
      tx
        .select()
        .from(oauthRequests)
        .where(and(eq(oauthRequests.id, id), eq(oauthRequests.user_id, userId))),
    );
  });
}

/** The account that opened a request gives it up (the person switches account); only an open request, only by its holder. */
export async function releaseRequest(
  app: AppContext,
  id: string,
  userId: string,
): Promise<boolean> {
  return (
    (
      await app.db.exec(
        app.db
          .update(oauthRequests)
          .set({ user_id: null })
          .where(
            and(
              eq(oauthRequests.id, id),
              eq(oauthRequests.user_id, userId),
              eq(oauthRequests.status, 'open'),
            ),
          ),
      )
    ).changes === 1
  );
}

/** An open, unexpired request, or undefined. `request` comes from `claimRequest`, so it is this account's own. */
export function liveRequest(app: AppContext, request: RequestRow): RequestRow | undefined {
  return request.status === 'open' && request.expires_ms > app.clock() ? request : undefined;
}

/** Decides an open request once, for the account that opened it (a double click or a replay finds it closed). */
async function decideRequest(
  db: Exec,
  id: string,
  userId: string,
  status: 'approved' | 'denied',
  now: number,
): Promise<boolean> {
  return (
    (
      await db.exec(
        db
          .update(oauthRequests)
          .set({ status })
          .where(
            and(
              eq(oauthRequests.id, id),
              eq(oauthRequests.user_id, userId),
              eq(oauthRequests.status, 'open'),
              gt(oauthRequests.expires_ms, now),
            ),
          ),
      )
    ).changes === 1
  );
}

/** The client of a request belongs to another account: only its first approver can authorise it again (T8). */
export function assertClientUsable(client: ClientRow, userId: string): void {
  if (client.user_id !== null && client.user_id !== userId) throw new AppError('APP_FOREIGN_USER');
}

export interface Approval {
  scopes: GrantableScope[];
  redaction_profile: ClientRow['redaction_profile'];
  can_see_clients: boolean;
}

/**
 * The owner approved. Approves a pending client (SPEC §11.1 admin approval), applies the chosen
 * settings, creates the grant and a 60 s code. Returns the code, or undefined when the request was
 * already decided or expired.
 */
export async function approveRequest(
  app: AppContext,
  userId: string,
  request: RequestRow,
  a: Approval,
): Promise<string | undefined> {
  const now = app.clock();
  return await app.db.tx(async (tx) => {
    // scope: the client the request names; it is bound to its first approver below, and a foreign one is refused (T8)
    const client = await tx.row(
      tx.select().from(oauthClients).where(eq(oauthClients.id, request.client_id)),
    );
    if (!client || client.status === 'revoked') return undefined;
    // Before anything is claimed or written: an app set up by another account keeps its owner, scopes and redaction.
    assertClientUsable(client, userId);
    const first = client.status === 'pending';
    // An unapproved registration past its 24 h is gone, even if the sweep has not run yet.
    if (first && (client.expires_ms ?? 0) <= now) return undefined;
    if (!(await decideRequest(tx, request.id, userId, 'approved', now))) return undefined;
    // The first approver binds the client; the same account approving again keeps today's behaviour. The owner test is in
    // the statement as well, so a client bound between the read above and here is still not taken over.
    const bound = await tx.exec(
      tx
        .update(oauthClients)
        .set({
          status: 'approved',
          user_id: userId,
          approved_at: client.approved_at ?? (await userNow(app, userId)),
          expires_ms: null,
          redaction_profile: a.redaction_profile,
          can_see_clients: a.can_see_clients,
        })
        .where(
          and(
            eq(oauthClients.id, client.id),
            or(isNull(oauthClients.user_id), eq(oauthClients.user_id, userId)),
          ),
        ),
    );
    if (bound.changes !== 1) throw new AppError('APP_FOREIGN_USER');
    await setClientScopes(app, tx, client.id, a.scopes);
    const grantId = newGrantId();
    await tx.exec(
      tx.insert(oauthGrants).values({
        id: grantId,
        client_id: client.id,
        user_id: userId,
        scopes: a.scopes,
        resource: request.resource,
        created_ms: now,
        revoked_ms: null,
      }),
    );
    const code = newSecret('code');
    await tx.exec(
      tx.insert(oauthCodes).values({
        code_hash: sha256Hex(code),
        grant_id: grantId,
        client_id: client.id,
        redirect_uri: request.redirect_uri,
        code_challenge: request.code_challenge,
        resource: request.resource,
        scopes: a.scopes,
        expires_ms: now + CODE_TTL_MS,
        used_ms: null,
      }),
    );
    await recordAudit(app, tx, {
      userId,
      actor: 'user',
      action: first ? 'oauth.client_approved' : 'oauth.authorized',
      targetType: 'oauth_client',
      targetId: client.id,
      details: {
        scopes: a.scopes,
        // Scopes the owner ticked that the app did not ask for ("grant more").
        added_by_owner: a.scopes.filter((x) => !request.scopes.includes(x)),
        // Asked for and not ticked: the token response tells the app what it got (RFC 6749 section 3.3).
        left_out_by_owner: request.scopes.filter(
          (x) => !(a.scopes as readonly string[]).includes(x),
        ),
        redaction_profile: a.redaction_profile,
        can_see_clients: a.can_see_clients,
      },
    });
    return code;
  });
}

export async function denyRequest(
  app: AppContext,
  userId: string,
  request: RequestRow,
): Promise<boolean> {
  return await app.db.tx(async (tx) => {
    if (!(await decideRequest(tx, request.id, userId, 'denied', app.clock()))) return false;
    await recordAudit(app, tx, {
      userId,
      actor: 'user',
      action: 'oauth.denied',
      targetType: 'oauth_client',
      targetId: request.client_id,
    });
    return true;
  });
}

// ---- token issue ----

async function issuePair(
  app: AppContext,
  db: Exec,
  grant: GrantRow,
  client: ClientRow,
  scopes: readonly string[],
): Promise<TokenResponse> {
  const now = app.clock();
  const access = newSecret('access');
  const refresh = newSecret('refresh');
  const base = {
    grant_id: grant.id,
    client_id: client.id,
    user_id: grant.user_id,
    scopes: [...scopes],
    resource: grant.resource,
    created_ms: now,
    used_ms: null,
    revoked_ms: null,
  };
  // scope: base is built above with user_id: grant.user_id
  await db.exec(
    db.insert(oauthTokens).values([
      { ...base, token_hash: sha256Hex(access), kind: 'access', expires_ms: now + ACCESS_TTL_MS },
      {
        ...base,
        token_hash: sha256Hex(refresh),
        kind: 'refresh',
        expires_ms: now + REFRESH_TTL_MS,
      },
    ]),
  );
  return {
    access_token: access,
    token_type: 'Bearer',
    expires_in: ACCESS_TTL_MS / 1000,
    refresh_token: refresh,
    scope: scopes.join(' '),
  };
}

export async function revokeGrant(app: AppContext, db: Exec, grantId: string): Promise<void> {
  const now = app.clock();
  // scope: by grant id taken from a presented code or refresh token
  await db.exec(
    db
      .update(oauthGrants)
      .set({ revoked_ms: now })
      .where(and(eq(oauthGrants.id, grantId), isNull(oauthGrants.revoked_ms))),
  );
  // scope: tokens of the grant id taken from a presented code or refresh token
  await db.exec(
    db
      .update(oauthTokens)
      .set({ revoked_ms: now })
      .where(and(eq(oauthTokens.grant_id, grantId), isNull(oauthTokens.revoked_ms))),
  );
}

/** Revokes a client and everything it holds; later calls with its tokens fail at once. */
export async function revokeClientTokens(
  app: AppContext,
  db: Exec,
  clientId: string,
): Promise<void> {
  const now = app.clock();
  // scope: by client id after own(clientById, userId) in the revoke and delete routes
  await db.exec(
    db
      .update(oauthGrants)
      .set({ revoked_ms: now })
      .where(and(eq(oauthGrants.client_id, clientId), isNull(oauthGrants.revoked_ms))),
  );
  // scope: by client id after own(clientById, userId) in the revoke and delete routes
  await db.exec(
    db
      .update(oauthTokens)
      .set({ revoked_ms: now })
      .where(and(eq(oauthTokens.client_id, clientId), isNull(oauthTokens.revoked_ms))),
  );
}

// ---- authorization_code grant ----

export interface CodeExchange {
  client: ClientRow;
  code: string;
  redirectUri: string | undefined;
  verifier: string | undefined;
  resource: string | undefined;
}

export async function exchangeCode(app: AppContext, x: CodeExchange): Promise<TokenResponse> {
  if (x.client.status !== 'approved')
    throw new OAuthFailure('invalid_client', 'The client is not approved.');
  const now = app.clock();
  const bad = () =>
    new OAuthFailure('invalid_grant', 'The authorization code is invalid or expired.');
  const hash = sha256Hex(x.code);
  const row = await app.db.row(
    app.db.select().from(oauthCodes).where(eq(oauthCodes.code_hash, hash)),
  );
  if (!row || row.client_id !== x.client.id) throw bad();
  // Claim the code first, in its own statement: a replay or a wrong verifier burns it for good.
  const claimed =
    (
      await app.db.exec(
        app.db
          .update(oauthCodes)
          .set({ used_ms: now })
          .where(and(eq(oauthCodes.code_hash, hash), isNull(oauthCodes.used_ms))),
      )
    ).changes === 1;
  if (!claimed) {
    // RFC 6749 section 4.1.2 / RFC 9700 section 4.5: a reused code revokes what it produced.
    await app.db.tx(async (tx) => {
      // The claim also changes nothing when the code row is gone (its app was deleted or swept since the read above):
      // nobody replayed anything, so there is nothing to revoke and no alarm to raise.
      if (!(await tx.row(tx.select().from(oauthCodes).where(eq(oauthCodes.code_hash, hash)))))
        return;
      await revokeGrant(app, tx, row.grant_id);
      // The account whose grant this is sees the event on its own audit page (MU.6): a row with no account is on nobody's.
      // scope: grant of the authorization code being replayed; the code row is bound to it
      const owner = await tx.row(
        tx
          .select({ user_id: oauthGrants.user_id })
          .from(oauthGrants)
          .where(eq(oauthGrants.id, row.grant_id)),
      );
      await recordAudit(app, tx, {
        userId: owner?.user_id ?? null,
        actor: `oauth:${x.client.id}`,
        action: 'oauth.code_reuse',
        targetType: 'oauth_client',
        targetId: x.client.id,
      });
    });
    throw bad();
  }
  if (row.expires_ms <= now) throw bad();
  if (x.redirectUri === undefined) {
    if (x.client.redirect_uris.length !== 1 || x.client.redirect_uris[0] !== row.redirect_uri)
      throw new OAuthFailure('invalid_request', 'redirect_uri is required.');
  } else if (x.redirectUri !== row.redirect_uri)
    throw new OAuthFailure(
      'invalid_grant',
      'redirect_uri does not match the authorization request.',
    );
  if (!x.verifier || !VERIFIER_RE.test(x.verifier))
    throw new OAuthFailure('invalid_grant', 'The code_verifier is missing or malformed.');
  if (!safeEqual(s256(x.verifier), row.code_challenge))
    throw new OAuthFailure('invalid_grant', 'The code_verifier does not match the code_challenge.');
  if (x.resource !== undefined && !sameResource(x.resource, row.resource))
    throw new OAuthFailure('invalid_target', 'resource does not match the authorization request.');
  return await app.db.tx(async (tx) => {
    // scope: grant of the authorization code being exchanged; the code row is bound to its user
    const grant = await tx.row(
      tx.select().from(oauthGrants).where(eq(oauthGrants.id, row.grant_id)),
    );
    if (!grant || grant.revoked_ms !== null) throw bad();
    const scopes = intersect(row.scopes, x.client.scopes);
    if (scopes.length === 0) throw new OAuthFailure('invalid_scope', 'No scope is granted.');
    const pair = await issuePair(app, tx, grant, x.client, scopes);
    await recordAudit(app, tx, {
      userId: grant.user_id,
      actor: `oauth:${x.client.id}`,
      action: 'oauth.token_issued',
      targetType: 'oauth_client',
      targetId: x.client.id,
      details: { grant: 'authorization_code', scopes },
    });
    return pair;
  });
}

// ---- refresh_token grant ----

export interface RefreshExchange {
  client: ClientRow;
  refreshToken: string;
  scope: string[] | undefined;
  resource: string | undefined;
}

export async function refreshTokens(app: AppContext, x: RefreshExchange): Promise<TokenResponse> {
  if (x.client.status !== 'approved')
    throw new OAuthFailure('invalid_client', 'The client is not approved.');
  const now = app.clock();
  const invalid = () =>
    new OAuthFailure('invalid_grant', 'The refresh token is invalid or expired.');
  const hash = sha256Hex(x.refreshToken);
  // Every check reads inside the rotation transaction: a revoke, a scope change or another refresh that commits while
  // this request waits is seen here. Undefined means reuse (revoked and recorded in this transaction, so it commits).
  const pair = await app.db.tx(async (tx) => {
    // scope: refresh-token lookup by hash before the user is known; the client is compared next
    const row = await tx.row(
      tx
        .select()
        .from(oauthTokens)
        .where(and(eq(oauthTokens.token_hash, hash), eq(oauthTokens.kind, 'refresh'))),
    );
    if (!row || row.client_id !== x.client.id || !row.grant_id) throw invalid();
    const grantId = row.grant_id;
    // scope: grant of the refresh token just found
    const grant = await tx.row(tx.select().from(oauthGrants).where(eq(oauthGrants.id, grantId)));
    if (!grant || grant.revoked_ms !== null || row.revoked_ms !== null) throw invalid();
    // A disabled or removed account cannot mint new tokens from an old refresh token.
    if (!(await accountActive(tx, grant.user_id))) throw invalid();
    // OAuth 2.1 section 4.3.1 / RFC 9700 section 4.14: a rotated token came back, so one copy is stolen.
    const reuse = async () => {
      await revokeGrant(app, tx, grantId);
      await recordAudit(app, tx, {
        userId: grant.user_id,
        actor: `oauth:${x.client.id}`,
        action: 'oauth.refresh_reuse',
        targetType: 'oauth_client',
        targetId: x.client.id,
        details: { revoked: 'grant' },
      });
      return undefined;
    };
    if (row.used_ms !== null) return await reuse();
    if (row.expires_ms <= now) throw invalid();
    if (x.resource !== undefined && !sameResource(x.resource, grant.resource))
      throw new OAuthFailure('invalid_target', 'resource does not match the grant.');
    // scope: client of the refresh token just found: its current scopes cap the new pair
    const client = await tx.row(
      tx.select().from(oauthClients).where(eq(oauthClients.id, x.client.id)),
    );
    if (client?.status !== 'approved')
      throw new OAuthFailure('invalid_client', 'The client is not approved.');
    let scopes: string[] = knownScopes(row.scopes);
    if (x.scope !== undefined) {
      // A refresh may narrow, never widen (RFC 6749 section 6).
      if (x.scope.length === 0 || x.scope.some((s) => !row.scopes.includes(s)))
        throw new OAuthFailure('invalid_scope', 'The scope exceeds the original grant.');
      scopes = x.scope;
    }
    scopes = intersect(scopes, client.scopes);
    if (scopes.length === 0) throw new OAuthFailure('invalid_scope', 'No scope is granted.');
    // Rotate: claim the old token and issue the new pair together, or not at all.
    // scope: rotates the refresh token found by its hash above
    const claimed =
      (
        await tx.exec(
          tx
            .update(oauthTokens)
            .set({ used_ms: now })
            .where(
              and(
                eq(oauthTokens.token_hash, hash),
                isNull(oauthTokens.used_ms),
                isNull(oauthTokens.revoked_ms),
              ),
            ),
        )
      ).changes === 1;
    return claimed ? await issuePair(app, tx, grant, client, scopes) : await reuse();
  });
  if (!pair) throw invalid();
  return pair;
}

// ---- RFC 7009 revocation ----

/** Revokes a token the client owns; unknown tokens and other clients' tokens are ignored (RFC 7009 section 2.2). */
export async function revokeToken(
  app: AppContext,
  client: ClientRow,
  token: string,
): Promise<void> {
  await app.db.tx(async (tx) => {
    // scope: token lookup by hash (RFC 7009); the client is compared next
    const row = await tx.row(
      tx
        .select()
        .from(oauthTokens)
        .where(eq(oauthTokens.token_hash, sha256Hex(token))),
    );
    if (!row || row.client_id !== client.id || row.kind === 'pat') return;
    // A refresh token revokes the whole grant; an access token only itself.
    // scope: revokes the token found by its hash above
    if (row.kind === 'refresh' && row.grant_id) await revokeGrant(app, tx, row.grant_id);
    else
      await tx.exec(
        tx
          .update(oauthTokens)
          .set({ revoked_ms: app.clock() })
          .where(eq(oauthTokens.token_hash, row.token_hash)),
      );
    await recordAudit(app, tx, {
      userId: row.user_id,
      actor: `oauth:${client.id}`,
      action: 'oauth.token_revoked',
      targetType: 'oauth_client',
      targetId: client.id,
      details: { kind: row.kind },
    });
  });
}

// ---- verification at /mcp ----

export interface Principal {
  clientId: string;
  clientName: string;
  userId: string;
  kind: 'oauth' | 'local';
  /** Token scopes capped by the client's current scopes. */
  scopes: McpScope[];
  redaction: ClientRow['redaction_profile'];
  canSeeClients: boolean;
  rateLimitPerMin: number;
  expiresAt: number;
}

const LAST_USED_EVERY_MS = 60_000;

/** The account exists and is active (a disabled account keeps its rows, and none of them works). */
async function accountActive(db: Exec, userId: string): Promise<boolean> {
  return (
    (await db.row(db.select({ status: users.status }).from(users).where(eq(users.id, userId))))
      ?.status === 'active'
  );
}

/**
 * The principal behind a bearer token, or undefined. Checked on every call: token known, not revoked,
 * not expired, audience equals this server's resource, grant and client still live.
 */
export async function verifyBearer(
  app: AppContext,
  token: string,
  resource: string | null,
): Promise<Principal | undefined> {
  if (token.length > 256) return undefined;
  const now = app.clock();
  // scope: bearer lookup by token hash before the user is known
  const t = await app.db.row(
    app.db
      .select()
      .from(oauthTokens)
      .where(eq(oauthTokens.token_hash, sha256Hex(token))),
  );
  if (!t || t.kind === 'refresh' || t.revoked_ms !== null || t.expires_ms <= now) return undefined;
  if (t.kind === 'access') {
    // RFC 8707 / MCP authorization: only tokens issued for this resource.
    if (!resource || !t.resource || !sameResource(t.resource, resource)) return undefined;
  }
  // scope: client of the token just found
  const client = await app.db.row(
    app.db.select().from(oauthClients).where(eq(oauthClients.id, t.client_id)),
  );
  if (client?.status !== 'approved') return undefined;
  // A disabled or removed account has no live token, even while its rows are still valid (revoking them is the account's
  // disable, reset and delete; this check is the backstop that makes it hold at once).
  if (!(await accountActive(app.db, t.user_id))) return undefined;
  if (t.grant_id) {
    // scope: grant of the token just found
    const g = await app.db.row(
      app.db.select().from(oauthGrants).where(eq(oauthGrants.id, t.grant_id)),
    );
    if (!g || g.revoked_ms !== null) return undefined;
  }
  const scopes = intersect(t.scopes, client.scopes);
  if (scopes.length === 0) return undefined;
  if (client.last_used_ms === null || now - client.last_used_ms >= LAST_USED_EVERY_MS)
    // scope: client of the token just found: stamps last use
    await app.db.exec(
      app.db
        .update(oauthClients)
        .set({ last_used_ms: now, last_used_at: await userNow(app, t.user_id) })
        .where(eq(oauthClients.id, client.id)),
    );
  return {
    clientId: client.id,
    clientName: client.name,
    userId: t.user_id,
    kind: client.kind,
    scopes,
    redaction: client.redaction_profile,
    canSeeClients: client.can_see_clients,
    rateLimitPerMin: client.rate_limit_per_min,
    expiresAt: t.expires_ms,
  };
}

// ---- local stdio tokens ----

export interface LocalTokenInput {
  name: string;
  scopes: GrantableScope[];
  redaction_profile: ClientRow['redaction_profile'];
  can_see_clients: boolean;
  expires_in_days: number;
}

/** A personal access token bound to its own approved client record; returned once, stored hashed. */
export async function createLocalToken(
  app: AppContext,
  userId: string,
  clientId: string,
  input: LocalTokenInput,
): Promise<string> {
  const now = app.clock();
  const token = newSecret('pat');
  await app.db.tx(async (tx) => {
    await tx.exec(
      tx.insert(oauthClients).values({
        id: clientId,
        user_id: userId,
        kind: 'local',
        status: 'approved',
        name: input.name,
        redirect_uris: [],
        auth_method: 'none',
        secret_hash: null,
        client_uri: null,
        registered_from: null,
        scopes: input.scopes,
        requested_scopes: input.scopes,
        redaction_profile: input.redaction_profile,
        can_see_clients: input.can_see_clients,
        rate_limit_per_min: 60,
        created_at: await userNow(app, userId),
        created_ms: now,
        expires_ms: null,
        approved_at: await userNow(app, userId),
        revoked_at: null,
        last_used_at: null,
        last_used_ms: null,
      }),
    );
    await tx.exec(
      tx.insert(oauthTokens).values({
        token_hash: sha256Hex(token),
        kind: 'pat',
        grant_id: null,
        client_id: clientId,
        user_id: userId,
        scopes: input.scopes,
        resource: null,
        created_ms: now,
        expires_ms: now + input.expires_in_days * 86_400_000,
        used_ms: null,
        revoked_ms: null,
      }),
    );
    await recordAudit(app, tx, {
      userId,
      actor: 'user',
      action: 'mcp.local_token_created',
      targetType: 'oauth_client',
      targetId: clientId,
      details: { scopes: input.scopes, expires_in_days: input.expires_in_days },
    });
  });
  return token;
}
