// Authorization requests, codes, grants and tokens (OAuth 2.1 draft-17, RFC 9700, RFC 7009, RFC 8707).
// Everything secret is stored as a SHA-256 hash. Codes are single use and expire in 60 s; access
// tokens in 1 hour; refresh tokens rotate on every use and a replayed one revokes the whole grant.
// Revoking a client, a grant or a token is checked on every call, so it takes effect at once.
import type { GrantableScope, McpScope } from '@seshatlas/core';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import { safeEqual, sha256Hex } from '../auth/crypto.js';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/open.js';
import { oauthClients, oauthCodes, oauthGrants, oauthRequests, oauthTokens } from '../db/schema.js';
import { serverNow } from '../time.js';
import { recordAudit } from './audit.js';
import type { ClientRow } from './clients.js';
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

export function createRequest(
  app: AppContext,
  r: Omit<RequestRow, 'id' | 'created_ms' | 'expires_ms' | 'status'>,
): string {
  const id = newSecret('request');
  const now = app.clock();
  app.db.transaction((tx) => {
    // Nothing else sweeps between registrations and visits to Connected apps: an app that asks again and again must not
    // grow the table without end (K9). An hour after a request ended it is of no use to anyone.
    tx.delete(oauthRequests)
      .where(lt(oauthRequests.expires_ms, now - 3_600_000))
      .run();
    tx.insert(oauthRequests)
      .values({ ...r, id, created_ms: now, expires_ms: now + REQUEST_TTL_MS, status: 'open' })
      .run();
    // Defaults are the server's choice, not something the app asked for.
    if (!r.scope_defaulted) noteRequested(tx, r.client_id, r.scopes);
  });
  return id;
}

/** An open, unexpired request, or undefined. */
export function openRequest(app: AppContext, id: string): RequestRow | undefined {
  const r = app.db.select().from(oauthRequests).where(eq(oauthRequests.id, id)).get();
  return r && r.status === 'open' && r.expires_ms > app.clock() ? r : undefined;
}

/** Claims an open request exactly once (a double click or a replay finds it closed). */
function claimRequest(db: Exec, id: string, status: 'approved' | 'denied', now: number): boolean {
  return (
    db
      .update(oauthRequests)
      .set({ status })
      .where(
        and(
          eq(oauthRequests.id, id),
          eq(oauthRequests.status, 'open'),
          gt(oauthRequests.expires_ms, now),
        ),
      )
      .run().changes === 1
  );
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
export function approveRequest(
  app: AppContext,
  userId: string,
  request: RequestRow,
  a: Approval,
): string | undefined {
  const now = app.clock();
  return app.db.transaction((tx) => {
    // scope: single-user assumption, MU.4: approval takes the client by id, whoever registered it
    const client = tx
      .select()
      .from(oauthClients)
      .where(eq(oauthClients.id, request.client_id))
      .get();
    if (!client || client.status === 'revoked') return undefined;
    const first = client.status === 'pending';
    // An unapproved registration past its 24 h is gone, even if the sweep has not run yet.
    if (first && (client.expires_ms ?? 0) <= now) return undefined;
    if (!claimRequest(tx, request.id, 'approved', now)) return undefined;
    // scope: single-user assumption, MU.4: every approval rewrites user_id, scopes and redaction of the client (T8)
    tx.update(oauthClients)
      .set({
        status: 'approved',
        user_id: userId,
        approved_at: client.approved_at ?? serverNow(app),
        expires_ms: null,
        redaction_profile: a.redaction_profile,
        can_see_clients: a.can_see_clients,
      })
      .where(eq(oauthClients.id, client.id))
      .run();
    setClientScopes(app, tx, client.id, a.scopes);
    const grantId = newGrantId();
    tx.insert(oauthGrants)
      .values({
        id: grantId,
        client_id: client.id,
        user_id: userId,
        scopes: a.scopes,
        resource: request.resource,
        created_ms: now,
        revoked_ms: null,
      })
      .run();
    const code = newSecret('code');
    tx.insert(oauthCodes)
      .values({
        code_hash: sha256Hex(code),
        grant_id: grantId,
        client_id: client.id,
        redirect_uri: request.redirect_uri,
        code_challenge: request.code_challenge,
        resource: request.resource,
        scopes: a.scopes,
        expires_ms: now + CODE_TTL_MS,
        used_ms: null,
      })
      .run();
    recordAudit(app, tx, {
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

export function denyRequest(app: AppContext, userId: string, request: RequestRow): boolean {
  return app.db.transaction((tx) => {
    if (!claimRequest(tx, request.id, 'denied', app.clock())) return false;
    recordAudit(app, tx, {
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

function issuePair(
  app: AppContext,
  db: Exec,
  grant: GrantRow,
  client: ClientRow,
  scopes: readonly string[],
): TokenResponse {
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
  db.insert(oauthTokens)
    .values([
      { ...base, token_hash: sha256Hex(access), kind: 'access', expires_ms: now + ACCESS_TTL_MS },
      {
        ...base,
        token_hash: sha256Hex(refresh),
        kind: 'refresh',
        expires_ms: now + REFRESH_TTL_MS,
      },
    ])
    .run();
  return {
    access_token: access,
    token_type: 'Bearer',
    expires_in: ACCESS_TTL_MS / 1000,
    refresh_token: refresh,
    scope: scopes.join(' '),
  };
}

export function revokeGrant(app: AppContext, db: Exec, grantId: string): void {
  const now = app.clock();
  // scope: by grant id taken from a presented code or refresh token
  db.update(oauthGrants)
    .set({ revoked_ms: now })
    .where(and(eq(oauthGrants.id, grantId), isNull(oauthGrants.revoked_ms)))
    .run();
  // scope: tokens of the grant id taken from a presented code or refresh token
  db.update(oauthTokens)
    .set({ revoked_ms: now })
    .where(and(eq(oauthTokens.grant_id, grantId), isNull(oauthTokens.revoked_ms)))
    .run();
}

/** Revokes a client and everything it holds; later calls with its tokens fail at once. */
export function revokeClientTokens(app: AppContext, db: Exec, clientId: string): void {
  const now = app.clock();
  // scope: by client id after own(clientById, userId) in the revoke and delete routes
  db.update(oauthGrants)
    .set({ revoked_ms: now })
    .where(and(eq(oauthGrants.client_id, clientId), isNull(oauthGrants.revoked_ms)))
    .run();
  // scope: by client id after own(clientById, userId) in the revoke and delete routes
  db.update(oauthTokens)
    .set({ revoked_ms: now })
    .where(and(eq(oauthTokens.client_id, clientId), isNull(oauthTokens.revoked_ms)))
    .run();
}

// ---- authorization_code grant ----

export interface CodeExchange {
  client: ClientRow;
  code: string;
  redirectUri: string | undefined;
  verifier: string | undefined;
  resource: string | undefined;
}

export function exchangeCode(app: AppContext, x: CodeExchange): TokenResponse {
  if (x.client.status !== 'approved')
    throw new OAuthFailure('invalid_client', 'The client is not approved.');
  const now = app.clock();
  const bad = () =>
    new OAuthFailure('invalid_grant', 'The authorization code is invalid or expired.');
  const hash = sha256Hex(x.code);
  const row = app.db.select().from(oauthCodes).where(eq(oauthCodes.code_hash, hash)).get();
  if (!row || row.client_id !== x.client.id) throw bad();
  // Claim the code first, in its own statement: a replay or a wrong verifier burns it for good.
  const claimed =
    app.db
      .update(oauthCodes)
      .set({ used_ms: now })
      .where(and(eq(oauthCodes.code_hash, hash), isNull(oauthCodes.used_ms)))
      .run().changes === 1;
  if (!claimed) {
    // RFC 6749 section 4.1.2 / RFC 9700 section 4.5: a reused code revokes what it produced.
    app.db.transaction((tx) => {
      revokeGrant(app, tx, row.grant_id);
      recordAudit(app, tx, {
        userId: null,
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
  return app.db.transaction((tx) => {
    // scope: grant of the authorization code being exchanged; the code row is bound to its user
    const grant = tx.select().from(oauthGrants).where(eq(oauthGrants.id, row.grant_id)).get();
    if (!grant || grant.revoked_ms !== null) throw bad();
    const scopes = intersect(row.scopes, x.client.scopes);
    if (scopes.length === 0) throw new OAuthFailure('invalid_scope', 'No scope is granted.');
    const pair = issuePair(app, tx, grant, x.client, scopes);
    recordAudit(app, tx, {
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

export function refreshTokens(app: AppContext, x: RefreshExchange): TokenResponse {
  if (x.client.status !== 'approved')
    throw new OAuthFailure('invalid_client', 'The client is not approved.');
  const now = app.clock();
  const invalid = () =>
    new OAuthFailure('invalid_grant', 'The refresh token is invalid or expired.');
  const hash = sha256Hex(x.refreshToken);
  // scope: refresh-token lookup by hash before the user is known; the client is compared next
  const row = app.db
    .select()
    .from(oauthTokens)
    .where(and(eq(oauthTokens.token_hash, hash), eq(oauthTokens.kind, 'refresh')))
    .get();
  if (!row || row.client_id !== x.client.id || !row.grant_id) throw invalid();
  const grantId = row.grant_id;
  // scope: grant of the refresh token just found
  const grant = app.db.select().from(oauthGrants).where(eq(oauthGrants.id, grantId)).get();
  if (!grant || grant.revoked_ms !== null || row.revoked_ms !== null) throw invalid();
  // OAuth 2.1 section 4.3.1 / RFC 9700 section 4.14: a rotated token came back, so one copy is stolen.
  const reuse = () => {
    app.db.transaction((tx) => {
      revokeGrant(app, tx, grantId);
      recordAudit(app, tx, {
        userId: grant.user_id,
        actor: `oauth:${x.client.id}`,
        action: 'oauth.refresh_reuse',
        targetType: 'oauth_client',
        targetId: x.client.id,
        details: { revoked: 'grant' },
      });
    });
    return invalid();
  };
  if (row.used_ms !== null) throw reuse();
  if (row.expires_ms <= now) throw invalid();
  if (x.resource !== undefined && !sameResource(x.resource, grant.resource))
    throw new OAuthFailure('invalid_target', 'resource does not match the grant.');
  let scopes: string[] = knownScopes(row.scopes);
  if (x.scope !== undefined) {
    // A refresh may narrow, never widen (RFC 6749 section 6).
    if (x.scope.length === 0 || x.scope.some((s) => !row.scopes.includes(s)))
      throw new OAuthFailure('invalid_scope', 'The scope exceeds the original grant.');
    scopes = x.scope;
  }
  scopes = intersect(scopes, x.client.scopes);
  if (scopes.length === 0) throw new OAuthFailure('invalid_scope', 'No scope is granted.');
  // Rotate: claim the old token and issue the new pair together, or not at all.
  const pair = app.db.transaction((tx) => {
    // scope: rotates the refresh token found by its hash above
    const claimed =
      tx
        .update(oauthTokens)
        .set({ used_ms: now })
        .where(and(eq(oauthTokens.token_hash, hash), isNull(oauthTokens.used_ms)))
        .run().changes === 1;
    return claimed ? issuePair(app, tx, grant, x.client, scopes) : undefined;
  });
  if (!pair) throw reuse();
  return pair;
}

// ---- RFC 7009 revocation ----

/** Revokes a token the client owns; unknown tokens and other clients' tokens are ignored (RFC 7009 section 2.2). */
export function revokeToken(app: AppContext, client: ClientRow, token: string): void {
  app.db.transaction((tx) => {
    // scope: token lookup by hash (RFC 7009); the client is compared next
    const row = tx
      .select()
      .from(oauthTokens)
      .where(eq(oauthTokens.token_hash, sha256Hex(token)))
      .get();
    if (!row || row.client_id !== client.id || row.kind === 'pat') return;
    // A refresh token revokes the whole grant; an access token only itself.
    // scope: revokes the token found by its hash above
    if (row.kind === 'refresh' && row.grant_id) revokeGrant(app, tx, row.grant_id);
    else
      tx.update(oauthTokens)
        .set({ revoked_ms: app.clock() })
        .where(eq(oauthTokens.token_hash, row.token_hash))
        .run();
    recordAudit(app, tx, {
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

/**
 * The principal behind a bearer token, or undefined. Checked on every call: token known, not revoked,
 * not expired, audience equals this server's resource, grant and client still live.
 */
export function verifyBearer(
  app: AppContext,
  token: string,
  resource: string | null,
): Principal | undefined {
  if (token.length > 256) return undefined;
  const now = app.clock();
  // scope: bearer lookup by token hash before the user is known
  const t = app.db
    .select()
    .from(oauthTokens)
    .where(eq(oauthTokens.token_hash, sha256Hex(token)))
    .get();
  if (!t || t.kind === 'refresh' || t.revoked_ms !== null || t.expires_ms <= now) return undefined;
  if (t.kind === 'access') {
    // RFC 8707 / MCP authorization: only tokens issued for this resource.
    if (!resource || !t.resource || !sameResource(t.resource, resource)) return undefined;
  }
  // scope: client of the token just found
  const client = app.db.select().from(oauthClients).where(eq(oauthClients.id, t.client_id)).get();
  if (client?.status !== 'approved') return undefined;
  if (t.grant_id) {
    // scope: grant of the token just found
    const g = app.db.select().from(oauthGrants).where(eq(oauthGrants.id, t.grant_id)).get();
    if (!g || g.revoked_ms !== null) return undefined;
  }
  const scopes = intersect(t.scopes, client.scopes);
  if (scopes.length === 0) return undefined;
  if (client.last_used_ms === null || now - client.last_used_ms >= LAST_USED_EVERY_MS)
    // scope: client of the token just found: stamps last use
    app.db
      .update(oauthClients)
      .set({ last_used_ms: now, last_used_at: serverNow(app) })
      .where(eq(oauthClients.id, client.id))
      .run();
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
export function createLocalToken(
  app: AppContext,
  userId: string,
  clientId: string,
  input: LocalTokenInput,
): string {
  const now = app.clock();
  const token = newSecret('pat');
  app.db.transaction((tx) => {
    tx.insert(oauthClients)
      .values({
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
        created_at: serverNow(app),
        created_ms: now,
        expires_ms: null,
        approved_at: serverNow(app),
        revoked_at: null,
        last_used_at: null,
        last_used_ms: null,
      })
      .run();
    tx.insert(oauthTokens)
      .values({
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
      })
      .run();
    recordAudit(app, tx, {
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
