// OAuth clients (RFC 7591 dynamic registration and local stdio tokens): validation, the registration
// abuse limits (ADR-0021), the owner-facing view. A client name is attacker-controlled text.
import {
  type ConnectedApp,
  DEFAULT_RATE_LIMIT_PER_MIN,
  type RedactionProfile,
  toOffsetTimestamp,
  wellFormed,
} from '@seshatlas/core';
import { and, count, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { sha256Hex } from '../auth/crypto.js';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { jsonAt } from '../db/fragments.js';
import {
  interpretations,
  oauthClients,
  oauthCodes,
  oauthRequests,
  oauthTokens,
} from '../db/schema.js';
import { serverNow, userTz } from '../time.js';
import { newClientId, newSecret } from './crypto.js';
import { appPermissions } from './permissions.js';
import { hostOf } from './provenance.js';
import { parseRedirect, redirectAllowed } from './redirect.js';
import { knownScopes } from './scopes.js';

export type ClientRow = typeof oauthClients.$inferSelect;

export const PENDING_TTL_MS = 24 * 3_600_000;
/** Unapproved registrations waiting at once (abuse cap, ADR-0021). */
export const MAX_PENDING_CLIENTS = 20;
export const REGISTER_PER_HOUR = 10;
export const MAX_REDIRECT_URIS = 5;
export const REGISTER_BODY_BYTES = 8 * 1024;

// Format characters (bidi controls, zero-width, tags, soft hyphen) and the letters that draw nothing (Hangul fillers, braille
// blank), variation selectors and the combining grapheme joiner: none may pad, hide or reorder an app's name (J3).
const BIDI_AND_INVISIBLE =
  // biome-ignore lint/suspicious/noMisleadingCharacterClass: the combining joiner is one of the characters to strip
  /[\p{Cf}\u034F\u115F\u1160\u17B4\u17B5\u2800\u3164\uFE00-\uFE0F\uFFA0]/gu;
// biome-ignore lint/suspicious/noControlCharactersInRegex: stripping control characters is the point
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;

/**
 * Untrusted display name: NFC, no unpaired surrogate (PostgreSQL's jsonb refuses the author document that holds one, for every
 * account), no control, bidi or zero-width characters, one line, at most 80 code points.
 */
export function cleanName(raw: unknown, fallback = 'Unnamed app'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = wellFormed(raw.normalize('NFC').replace(CONTROL, ' '))
    .replace(BIDI_AND_INVISIBLE, '')
    .replace(/\s+/g, ' ')
    .trim();
  const chars = [...cleaned];
  return chars.length === 0 ? fallback : chars.slice(0, 80).join('');
}

/** An https URL shown as text next to a client; anything else is dropped. */
export function cleanUri(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !u.username && !u.password && u.href === raw ? raw : null;
  } catch {
    return null;
  }
}

const AUTH_METHODS = ['none', 'client_secret_basic', 'client_secret_post'] as const;

/** RFC 7591 section 2. Unknown members are ignored (never stored, never fetched). */
export const RegistrationBody = z.object({
  redirect_uris: z.array(z.string()).min(1).max(MAX_REDIRECT_URIS),
  client_name: z.string().max(400).optional(),
  client_uri: z.string().max(400).optional(),
  token_endpoint_auth_method: z.enum(AUTH_METHODS).optional(),
  grant_types: z.array(z.string().max(100)).max(10).optional(),
  response_types: z.array(z.string().max(100)).max(10).optional(),
  scope: z.string().max(500).optional(),
});

export type Registration =
  | {
      ok: true;
      client: ClientRow;
      secret: string | null;
    }
  | { ok: false; error: 'invalid_redirect_uri' | 'invalid_client_metadata'; description: string };

/**
 * Housekeeping, called when a client registers or the list is read: deletes registrations nobody approved
 * in time (their requests go with them), and old requests, codes and tokens, so the tables stay small.
 */
export async function sweepClients(app: AppContext, db: Exec = app.db): Promise<number> {
  const now = app.clock();
  const hour = 3_600_000;
  // scope: global expiry prune of requests that ended an hour ago, every account's
  await db.exec(db.delete(oauthRequests).where(lt(oauthRequests.expires_ms, now - hour)));
  await db.exec(db.delete(oauthCodes).where(lt(oauthCodes.expires_ms, now - hour)));
  // scope: global expiry prune of spent OAuth tokens, every user's
  await db.exec(db.delete(oauthTokens).where(lt(oauthTokens.expires_ms, now - 7 * 24 * hour)));
  // scope: global expiry prune of unapproved registrations (they have no user yet)
  return (
    await db.exec(
      db
        .delete(oauthClients)
        .where(and(eq(oauthClients.status, 'pending'), lt(oauthClients.expires_ms, now))),
    )
  ).changes;
}

/**
 * Registrations waiting for THIS account: an anonymous registration has no owner, so it is counted for the account that opened
 * its (still open) authorization request, and for nobody else.
 */
export async function pendingClientCount(app: AppContext, userId: string): Promise<number> {
  const rows = await app.db.rows(
    app.db
      .select({ client: oauthRequests.client_id })
      .from(oauthRequests)
      .innerJoin(oauthClients, eq(oauthClients.id, oauthRequests.client_id))
      .where(
        and(
          eq(oauthRequests.user_id, userId),
          eq(oauthRequests.status, 'open'),
          gt(oauthRequests.expires_ms, app.clock()),
          eq(oauthClients.status, 'pending'),
          eq(oauthClients.kind, 'oauth'),
        ),
      ),
  );
  return new Set(rows.map((r) => r.client)).size;
}

/** Every registration nobody has approved yet: the abuse cap of anonymous dynamic registration is one for the whole server. */
export async function pendingClientTotal(app: AppContext): Promise<number> {
  // scope: the cap on anonymous registrations (ADR-0021) counts every pending client, whoever may decide it
  return (
    (
      await app.db.row(
        app.db
          .select({ n: count() })
          .from(oauthClients)
          .where(and(eq(oauthClients.status, 'pending'), eq(oauthClients.kind, 'oauth'))),
      )
    )?.n ?? 0
  );
}

export async function registerClient(
  app: AppContext,
  body: z.output<typeof RegistrationBody>,
  /** `coarsenIp` of the (proxy-aware) caller address: a network, never an address (ADR-0035). Null when unknown. */
  registeredFrom: string | null = null,
): Promise<Registration> {
  const grants = body.grant_types ?? ['authorization_code'];
  if (
    !grants.includes('authorization_code') ||
    grants.some((g) => !['authorization_code', 'refresh_token'].includes(g))
  )
    return {
      ok: false,
      error: 'invalid_client_metadata',
      description: 'Only the authorization_code and refresh_token grants are supported.',
    };
  if ((body.response_types ?? ['code']).some((r) => r !== 'code'))
    return {
      ok: false,
      error: 'invalid_client_metadata',
      description: 'Only response_type code is supported.',
    };
  const uris: string[] = [];
  for (const raw of body.redirect_uris) {
    const parsed = parseRedirect(raw);
    if (!parsed || !redirectAllowed(parsed.uri, app.config.mcp.redirectAllow))
      return {
        ok: false,
        error: 'invalid_redirect_uri',
        description:
          'This redirect URI is not on the list this server accepts (https callbacks of known connectors, or http loopback).',
      };
    if (!uris.includes(raw)) uris.push(raw);
  }
  const method = body.token_endpoint_auth_method ?? 'none';
  const secret = method === 'none' ? null : newSecret('client_secret');
  const now = app.clock();
  const row: ClientRow = {
    id: newClientId(),
    user_id: null,
    kind: 'oauth',
    status: 'pending',
    name: cleanName(body.client_name),
    redirect_uris: uris,
    auth_method: method,
    secret_hash: secret ? sha256Hex(secret) : null,
    client_uri: cleanUri(body.client_uri),
    registered_from: registeredFrom,
    scopes: [],
    requested_scopes: [],
    redaction_profile: 'pseudonymize',
    can_see_clients: false,
    rate_limit_per_min: DEFAULT_RATE_LIMIT_PER_MIN,
    created_at: await serverNow(app),
    created_ms: now,
    expires_ms: now + PENDING_TTL_MS,
    approved_at: null,
    revoked_at: null,
    last_used_at: null,
    last_used_ms: null,
  };
  // scope: anonymous dynamic registration: user_id stays null until the first approval (RFC 7591)
  await app.db.exec(app.db.insert(oauthClients).values(row));
  return { ok: true, client: row, secret };
}

export async function clientById(db: Exec, id: string): Promise<ClientRow | undefined> {
  // scope: lookup by the public client_id; callers compare the owner (own(), assertClientUsable) or are the OAuth endpoints
  return await db.row(db.select().from(oauthClients).where(eq(oauthClients.id, id)));
}

/** An unexpired registration, or an approved client. */
export async function usableClient(
  app: AppContext,
  id: string,
  db: Exec = app.db,
): Promise<ClientRow | undefined> {
  const c = await clientById(db, id);
  if (!c || c.status === 'revoked') return undefined;
  if (c.status === 'pending' && (c.expires_ms ?? 0) < app.clock()) return undefined;
  return c;
}

export async function appView(app: AppContext, c: ClientRow): Promise<ConnectedApp> {
  const now = app.clock();
  const at = async (ms: number) => toOffsetTimestamp(ms, await userTz(app, c.user_id));
  // scope: tokens of the one client c being shown; which clients are listed is MU.4's (see GET /api/connected-apps)
  const tokens = (
    await app.db.rows(
      app.db
        .select({ expires_ms: oauthTokens.expires_ms, kind: oauthTokens.kind })
        .from(oauthTokens)
        // a rotated refresh token (used) is spent: it is not an active token
        .where(
          and(
            eq(oauthTokens.client_id, c.id),
            isNull(oauthTokens.revoked_ms),
            isNull(oauthTokens.used_ms),
          ),
        ),
    )
  ).filter((t) => t.expires_ms > now);
  const waiting =
    (
      await app.db.row(
        app.db
          .select({ n: count() })
          .from(interpretations)
          .where(
            and(
              eq(interpretations.status, 'pending'),
              isNull(interpretations.deleted_at),
              sql`${jsonAt(interpretations.author, 'client_id')} = ${c.id}`,
            ),
          ),
      )
    )?.n ?? 0;
  const pat = tokens.find((t) => t.kind === 'pat');
  return {
    id: c.id,
    kind: c.kind,
    status: c.status,
    name: c.name,
    redirect_uris: c.redirect_uris,
    redirect_hosts: [...new Set(c.redirect_uris.map(hostOf))],
    client_uri: c.client_uri,
    registered_from: c.registered_from,
    confidential: c.auth_method !== 'none',
    scopes: knownScopes(c.scopes),
    redaction_profile: c.redaction_profile as RedactionProfile,
    can_see_clients: c.can_see_clients,
    rate_limit_per_min: c.rate_limit_per_min,
    created_at: c.created_at,
    approved_at: c.approved_at,
    revoked_at: c.revoked_at,
    last_used_at: c.last_used_at,
    pending_expires_at: c.status === 'pending' && c.expires_ms ? await at(c.expires_ms) : null,
    active_tokens: tokens.length,
    pending_interpretations: waiting,
    token_expires_at: pat ? await at(pat.expires_ms) : null,
    permissions: await appPermissions(app, c),
  };
}
